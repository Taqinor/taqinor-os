"""Modèles du module Portail self-service client (``apps.portail``).

Équivalent Odoo Portal. Ces modèles ont d'abord vécu dans le module compta
(FG228–233) ; ODX12 les a SORTIS de compta en préservant à l'IDENTIQUE les
tables physiques existantes (``db_table = 'compta_<model>'``) via des migrations
``SeparateDatabaseAndState`` (state-only, aucun SQL, aucune donnée déplacée).

Frontière cross-app (CLAUDE.md) : ``portail`` ne lit ventes/crm/sav QUE via
leurs ``selectors.py``/``services.py`` ou par référence opaque (id/texte) —
jamais d'import de leurs ``models``. Le compte portail se lie au client par une
STRING-FK ``'crm.Client'`` (référence textuelle, aucun import). Devis/factures/
chantiers/tickets/leads sont désormais désignés par de VRAIES ``ForeignKey``
STRING-référencées (``'ventes.Devis'``, ``'facturation.Facture'``,
``'crm.Client'``, ``'crm.Lead'``, ``'installations.Installation'``,
``'sav.Ticket'``) — WIR95 : même patron que ``pos.CommandeRetrait.devis``,
jamais un import direct des modèles cibles. ``db_constraint=False`` partout : la
contrainte FK n'est jamais posée au niveau base (ces cinq apps restent des
domaines mutuellement DÉCOUPLÉS ; un id déjà orphelin ne bloque donc rien) et
l'intégrité vit dans le collector Django/ORM, qui l'applique que la contrainte
base existe ou non. Politique : ``SET_NULL`` pour les références informatives,
``PROTECT`` pour ``devis``/``facture`` (preuve légale / argent réel — voir ces
deux champs). Tout est multi-société : chaque modèle porte un FK ``company``
posé côté serveur (jamais lu du corps de requête).

ATTENTION surface AUTH : les mécanismes d'authentification portail (tokens/
comptes clients) sont conservés À L'IDENTIQUE — aucun élargissement d'accès.

WIR94 — ``DocumentClientPortail`` route son upload vers la GED canonique : le
fichier téléversé est en plus déposé comme ``ged.Document`` et référencé par
``document_ged``. Le ``FileField`` historique (``fichier``) est CONSERVÉ pour
compatibilité ascendante (les enregistrements existants gardent leur fichier
local) ; toute future consommation (NTPRT13 « Mes documents ») peut désormais
parcourir le document via l'arbre GED (ACL/versions/cycle de vie) au lieu d'un
fichier isolé. L'ORCHESTRATION de ce dépôt ne vit PAS ici : un modèle
n'orchestre pas d'écriture cross-app — l'appel ``ged.services.deposit_document``
est un couple de récepteurs ``pre_save``/``post_save`` dans
``apps/portail/receivers.py`` (câblé par ``PortailConfig.ready``, même patron
que ``apps/crm/tiers_bridge.py``). Ce module ne garde donc que le champ
``document_ged`` — aucun import de ``apps.ged`` (contrat CI
``portail-models-decoupled``).
"""
from django.db import models
from django.utils import timezone

from core.models import TenantModel


# ── NTPRT34 — Préférence d'affichage du compte portail (langue) ─────────────

class PreferencePortail(TenantModel):
    """Préférences d'AFFICHAGE d'un compte portail (NTPRT34).

    Aujourd'hui : la LANGUE de l'interface portail (FR/AR). Le critère de la
    tâche est explicite — « le choix persiste par compte portail (préférence
    utilisateur, pas cookie volatile) » : la valeur vit donc côté serveur,
    rattachée au ``CustomUser`` du portail, et suit le compte d'un appareil à
    l'autre.

    Pourquoi ICI et pas sur ``CustomUser`` : ``authentication`` est une app de
    FONDATION partagée par tout l'ERP ; une colonne « langue du portail » y
    serait un champ de domaine posé dans le socle. Une ligne additive dans
    ``portail`` porte exactement la même information sans toucher au socle, et
    disparaît avec le compte (``CASCADE``).

    Portée : les trois portées portail (client / fournisseur / partenaire) —
    ``CustomUser`` porte déjà la portée, inutile de la recopier ici. Hérite de
    ``TenantModel`` (ARC1) : FK ``company`` + horodatage, comme tout nouveau
    modèle multi-société.
    """

    class Langue(models.TextChoices):
        """Langues réellement servies par le shell portail.

        Référentiel volontairement FERMÉ : une langue hors liste afficherait
        une interface à moitié traduite. ``fr`` reste le défaut — aucun compte
        existant ne change de langue du fait de cette tâche.
        """
        FR = 'fr', 'Français'
        AR = 'ar', 'العربية'

    utilisateur = models.OneToOneField(
        'authentication.CustomUser',
        # on_delete: pure préférence d'AFFICHAGE du compte — sans le compte,
        # elle ne désigne plus rien et n'a aucune valeur de preuve. Supprimée
        # avec lui.
        on_delete=models.CASCADE,
        related_name='preference_portail',
        verbose_name='Compte portail',
    )
    langue = models.CharField(
        max_length=2, choices=Langue.choices, default=Langue.FR,
        verbose_name='Langue du portail')

    class Meta:
        verbose_name = 'Préférence de portail'
        verbose_name_plural = 'Préférences de portail'
        ordering = ['-id']

    def __str__(self):
        return f'Portail {self.utilisateur_id} — {self.langue}'


# ── FG228 — Portail self-service client ────────────────────────────────────

class ComptePortailClient(models.Model):
    """Compte d'accès au portail self-service client (FG228).

    Le client consulte ses devis, factures, chantiers et tickets. Le compte se
    lie à ``crm.Client`` PAR FK (string-FK, aucun import cross-app) et réutilise
    l'email du client (pas de 2ᵉ copie d'identité, DC32). L'accès est tokenisé ;
    aucune donnée métier n'est dupliquée ici.
    """
    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        related_name='comptes_portail',
        verbose_name='Société',
    )
    client = models.ForeignKey(
        'crm.Client',
        on_delete=models.CASCADE,  # on_delete: compte portail du client — sans objet sans lui
        related_name='comptes_portail',
        verbose_name='Client',
    )
    token_acces = models.CharField(
        max_length=64, unique=True, db_index=True,
        verbose_name="Token d'accès")
    actif = models.BooleanField(default=True, verbose_name='Actif')
    derniere_connexion = models.DateTimeField(
        null=True, blank=True, verbose_name='Dernière connexion')
    date_creation = models.DateTimeField(
        auto_now_add=True, verbose_name='Créé le')

    class Meta:
        verbose_name = 'Compte portail client'
        verbose_name_plural = 'Comptes portail client'
        db_table = 'compta_compteportailclient'
        ordering = ['-date_creation']
        constraints = [
            models.UniqueConstraint(
                fields=['company', 'client'],
                name='uniq_compte_portail_client',
            ),
        ]

    @property
    def email(self):
        """DC32 — l'email vient du client (source unique), jamais stocké ici."""
        return getattr(self.client, 'email', None)

    def __str__(self):
        return f'Portail {self.email or self.client_id}'


# ── FG229 — Acceptation / e-signature de devis dans le portail ─────────────

class AcceptationDevisPortail(models.Model):
    """Acceptation en ligne d'un devis depuis le portail client (FG229).

    Le client choisit une option (variante chiffrée) puis signe en saisissant
    son nom ; on horodate et on capture l'IP comme preuve légère (loi 53-05 :
    une signature nominative suffit pour un devis solaire résidentiel/PME). Le
    devis est désigné par son id (jamais par import du modèle ``ventes`` —
    cross-app via service/string-id) ; cet enregistrement matérialise
    l'acceptation côté OS sans dupliquer le devis. Une e-signature certifiée
    (Yousign, gated G7) reste optionnelle et hors périmètre ici.
    """
    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        related_name='acceptations_devis_portail',
        verbose_name='Société',
    )
    # WIR95 — string-FK (jamais un import de ``apps.ventes.models``) ; attname
    # ``devis_id`` inchangé (patron ``pos.CommandeRetrait.devis``).
    # on_delete: PROTECT — cette ligne EST la preuve d'acceptation électronique
    # (signataire, IP, horodatage — loi 53-05) : détachée du devis elle ne
    # dirait plus QUEL devis a été signé. Supprimer le devis est REFUSÉ.
    devis = models.ForeignKey(
        'ventes.Devis',
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        db_constraint=False,
        related_name='acceptations_portail',
        verbose_name='Devis',
    )
    option_choisie = models.CharField(
        max_length=120, blank=True, default='',
        verbose_name='Option choisie')
    nom_signataire = models.CharField(
        max_length=200, verbose_name='Nom du signataire')
    signature_ip = models.GenericIPAddressField(
        null=True, blank=True, verbose_name='IP de signature')
    accepte = models.BooleanField(default=False, verbose_name='Accepté')
    signe_le = models.DateTimeField(
        null=True, blank=True, verbose_name='Signé le')
    date_creation = models.DateTimeField(
        auto_now_add=True, verbose_name='Créée le')

    class Meta:
        verbose_name = 'Acceptation de devis (portail)'
        verbose_name_plural = 'Acceptations de devis (portail)'
        db_table = 'compta_acceptationdevisportail'
        ordering = ['-date_creation']
        constraints = [
            # AUD145 — UNE seule preuve d'acceptation par devis et par société.
            # ``views_client.accepter`` la posait par ``get_or_create`` HORS
            # transaction et APRÈS ``accept_devis`` : le verrou anti-course
            # d'``accept_devis`` (``select_for_update`` sur le groupe de
            # variantes) protège le DEVIS, pas cette ligne — un double-clic du
            # client produisait DEUX preuves du même devis, avec deux
            # horodatages, soit une pièce juridique ambiguë. ``ComptePortailClient``
            # portait déjà l'équivalent (``uniq_compte_portail_client``).
            # ``devis`` est nullable : en PostgreSQL les NULL restent distincts,
            # une preuve non rattachée ne bloque donc rien.
            models.UniqueConstraint(
                fields=['company', 'devis'],
                name='uniq_acceptation_portail_devis',
            ),
        ]

    def __str__(self):
        return f'Acceptation devis #{self.devis_id} — {self.nom_signataire}'


# ── FG230 — Paiement en ligne des factures (portail) ───────────────────────

class PaiementFacturePortail(models.Model):
    """Intention de paiement en ligne d'une facture depuis le portail (FG230).

    Le client clique « payer » (CMI carte ou virement) ; on enregistre une
    intention de paiement scopée société, puis le rapprochement la passe de
    ``initie`` à ``paye`` (manuel pour le virement, automatique via webhook CMI
    quand l'intégration est branchée). Tant que la passerelle CMI est OFF
    (``CMI_ENABLED``, défaut), aucun appel réseau payant n'est émis : l'intention
    reste ``initie`` avec une référence locale. La facture est référencée par
    une string-FK WIR95 (jamais un import de ``apps.facturation.models``).
    """
    class Methode(models.TextChoices):
        CARTE = 'carte', 'Carte (CMI)'
        VIREMENT = 'virement', 'Virement'

    class Statut(models.TextChoices):
        INITIE = 'initie', 'Initié'
        PAYE = 'paye', 'Payé'
        ECHOUE = 'echoue', 'Échoué'

    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        related_name='paiements_facture_portail',
        verbose_name='Société',
    )
    # on_delete: PROTECT — ce paiement porte un montant MAD réel (et parfois un
    # statut ``paye``) : supprimer la facture référencée est REFUSÉ.
    facture = models.ForeignKey(
        'facturation.Facture',
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        db_constraint=False,
        related_name='paiements_portail',
        verbose_name='Facture',
    )
    montant = models.DecimalField(
        max_digits=14, decimal_places=2, default=0,
        verbose_name='Montant (MAD)')
    methode = models.CharField(
        max_length=8, choices=Methode.choices, default=Methode.CARTE,
        verbose_name='Méthode')
    statut = models.CharField(
        max_length=8, choices=Statut.choices, default=Statut.INITIE,
        verbose_name='Statut')
    reference = models.CharField(
        max_length=64, blank=True, default='',
        verbose_name='Référence de transaction')
    paye_le = models.DateTimeField(
        null=True, blank=True, verbose_name='Payé le')
    date_creation = models.DateTimeField(
        auto_now_add=True, verbose_name='Créé le')

    class Meta:
        verbose_name = 'Paiement de facture (portail)'
        verbose_name_plural = 'Paiements de facture (portail)'
        db_table = 'compta_paiementfactureportail'
        ordering = ['-date_creation']
        constraints = [
            # AUD137 — UNE seule intention `initie` par (société, facture) :
            # ``views_client.payer`` créait un ``PaiementFacturePortail``
            # INCONDITIONNEL à chaque appel, montant figé au clic — trois
            # clics sur « Payer » empilaient trois intentions du même client
            # pour la même facture, à des montants divergents. Le
            # ``get_or_create`` de la vue réutilise désormais l'intention
            # ``initie`` existante ; cette contrainte PARTIELLE (jamais
            # ``paye``/``echoue``, qui restent multiples dans le temps) le
            # rend sûr sous course. ``facture`` nullable : les NULL restent
            # distincts en PostgreSQL, une intention non rattachée ne bloque
            # donc rien.
            models.UniqueConstraint(
                fields=['company', 'facture'],
                condition=models.Q(statut='initie'),
                name='uniq_paiement_portail_facture_initie',
            ),
        ]

    def __str__(self):
        return f'Paiement facture #{self.facture_id} ({self.statut})'


class AvisVirementPortail(models.Model):
    """PT-25 — le client dit avoir viré le règlement d'une facture.

    Un AVIS, jamais un paiement : la facture reste due tant que le bureau n'a
    pas enregistré le règlement. « En vérification » se lit sur sa tâche."""
    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        related_name='avis_virement_portail', verbose_name='Société')
    facture = models.ForeignKey(
        'facturation.Facture',
        on_delete=models.PROTECT,  # on_delete: PROTECT — le client a dit avoir viré de l'argent
        db_constraint=False, related_name='avis_virement', verbose_name='Facture')
    date_virement = models.DateField(verbose_name='Date du virement')
    montant = models.DecimalField(
        max_digits=14, decimal_places=2, verbose_name='Montant annoncé (MAD)')
    # Baisse du reste dû depuis l'avis = le bureau a enregistré un règlement.
    reste_du_avant = models.DecimalField(
        max_digits=14, decimal_places=2, verbose_name="Reste dû à l'annonce (MAD)")
    recu = models.ForeignKey(
        'records.Attachment', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='+', verbose_name='Reçu')
    tache = models.ForeignKey(
        'records.Activity', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='+', verbose_name='Tâche du bureau')
    date_creation = models.DateTimeField(auto_now_add=True, verbose_name='Créé le')

    class Meta:
        verbose_name = 'Virement annoncé (portail)'
        verbose_name_plural = 'Virements annoncés (portail)'
        ordering = ['-date_creation']

    def __str__(self):
        return f'Virement annoncé {self.montant} ({self.date_virement})'


class LienDossierClient(models.Model):
    """PT-24 (D-PP-24) — le lien « Votre dossier » d'un client, sans compte.

    Le jeton EST l'autorisation : long, imprévisible, 30 jours, refermé par le
    bureau. Distinct du lien de suivi, qui ne montre aucun montant (D-CHL5-47)."""
    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        related_name='liens_dossier_client', verbose_name='Société')
    client = models.ForeignKey(
        'crm.Client',
        on_delete=models.CASCADE,  # on_delete: lien sans objet si la fiche du client disparaît
        db_constraint=False, related_name='liens_dossier', verbose_name='Client')
    token = models.CharField(max_length=64, unique=True, editable=False, verbose_name='Jeton')
    expire_le = models.DateTimeField(verbose_name='Expire le')
    revoque_le = models.DateTimeField(null=True, blank=True, verbose_name='Fermé le')
    # PT-45 — le client a-t-il vu sa page ? L'heure seulement.
    premiere_ouverture = models.DateTimeField(null=True, blank=True, verbose_name='Première ouverture')
    derniere_ouverture = models.DateTimeField(null=True, blank=True, verbose_name='Dernière ouverture')
    cree_par = models.ForeignKey(
        'authentication.CustomUser', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='+', verbose_name='Créé par')
    date_creation = models.DateTimeField(auto_now_add=True, verbose_name='Créé le')

    class Meta:
        verbose_name = 'Lien « Votre dossier »'
        verbose_name_plural = 'Liens « Votre dossier »'
        ordering = ['-date_creation']

    def __str__(self):
        return f'Votre dossier — client #{self.client_id}'


# ── FG231 — Dépôt de documents / factures ONEE par le client ───────────────

class DocumentClientPortail(models.Model):
    """Document téléversé par le client depuis le portail (FG231).

    Le client dépose ses factures ONEE (ou autre justificatif) pour affiner
    l'étude solaire — l'app y lit la consommation. Scopé société ; lié au
    client (et optionnellement au lead) par de VRAIES ``ForeignKey``
    string-référencées (WIR95 — jamais un import de ``apps.crm.models``). Le
    fichier va dans le stockage objet (MinIO/S3) ; aucun prix/marge ici.

    WIR94 — en plus du ``FileField`` historique (conservé pour compat
    ascendante), l'upload est déposé comme ``ged.Document`` réel (référentiel
    documentaire central, ACL/versions/cycle de vie) et référencé par
    ``document_ged`` — le dépôt lui-même est orchestré par les récepteurs de
    ``apps/portail/receivers.py``, jamais par ce modèle.
    """
    class TypeDoc(models.TextChoices):
        FACTURE_ONEE = 'facture_onee', 'Facture ONEE'
        PLAN = 'plan', 'Plan / schéma'
        AUTRE = 'autre', 'Autre'

    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        related_name='documents_client_portail',
        verbose_name='Société',
    )
    # WIR95 — string-FK (jamais un import de ``apps.crm.models``) ; SET_NULL +
    # db_constraint=False (voir docstring du module).
    client = models.ForeignKey(
        'crm.Client',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        db_constraint=False,
        related_name='documents_portail',
        verbose_name='Client',
    )
    lead = models.ForeignKey(
        'crm.Lead',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        db_constraint=False,
        related_name='documents_portail',
        verbose_name='Lead',
    )
    type_document = models.CharField(
        max_length=14, choices=TypeDoc.choices, default=TypeDoc.FACTURE_ONEE,
        verbose_name='Type de document')
    libelle = models.CharField(
        max_length=200, blank=True, default='', verbose_name='Libellé')
    # AUD835 — LEGACY, jamais réécrit : ce ``FileField`` écrivait sur le disque
    # du conteneur, sans ``MEDIA_URL``/``MEDIA_ROOT``, sans route ``/media/``,
    # sans ``location /media/`` nginx — irrécupérable. Le contenu vit désormais
    # dans MinIO (``records.storage``), désigné par ``fichier_key`` ; le dépôt
    # GED canonique (WIR94, ``receivers.py``) relit les octets depuis cette clé.
    fichier = models.FileField(
        upload_to='compta/portail_docs/', null=True, blank=True,
        verbose_name='Fichier (legacy, hors MinIO)')
    fichier_key = models.CharField(
        max_length=500, blank=True, default='', verbose_name='Clé de stockage')
    fichier_filename = models.CharField(
        max_length=255, blank=True, default='', verbose_name='Nom du fichier')
    fichier_size = models.PositiveIntegerField(
        default=0, verbose_name='Taille (octets)')
    fichier_mime = models.CharField(
        max_length=120, blank=True, default='', verbose_name='Type MIME')
    # WIR94 — dépôt GED canonique du même fichier (voir receivers.py). Pas de
    # cascade métier sur suppression du document GED — la ligne portail garde
    # simplement trace du dépôt (SET_NULL).
    document_ged = models.ForeignKey(
        'ged.Document',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='+',
        verbose_name='Document GED',
    )
    traite = models.BooleanField(
        default=False, verbose_name='Traité (intégré à l\'étude)')
    date_depot = models.DateTimeField(
        auto_now_add=True, verbose_name='Déposé le')

    class Meta:
        verbose_name = 'Document client (portail)'
        verbose_name_plural = 'Documents client (portail)'
        db_table = 'compta_documentclientportail'
        ordering = ['-date_depot']

    def __str__(self):
        return f'{self.get_type_document_display()} — client #{self.client_id}'


# ── FG232 — Suivi d'avancement du chantier côté client (timeline) ──────────

class JalonChantierPortail(models.Model):
    """Jalon d'avancement d'un chantier exposé au client dans le portail (FG232).

    Timeline lecture-seule côté client : étude → commande → livraison →
    installation → mise en service → réception. Chaque jalon porte un libellé,
    un ordre, un état atteint/non-atteint et une date. Le chantier est désigné
    par son id (cross-app — jamais d'import ``installations``). Scopé société ;
    aucune donnée financière n'est exposée ici.
    """
    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        related_name='jalons_chantier_portail',
        verbose_name='Société',
    )
    # WIR95 — string-FK (jamais un import de ``apps.installations.models``) ;
    # SET_NULL + db_constraint=False (voir docstring du module).
    chantier = models.ForeignKey(
        'installations.Installation',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        db_constraint=False,
        related_name='jalons_portail',
        verbose_name='Chantier',
    )
    libelle = models.CharField(max_length=120, verbose_name='Jalon')
    ordre = models.PositiveIntegerField(default=0, verbose_name='Ordre')
    atteint = models.BooleanField(default=False, verbose_name='Atteint')
    date_jalon = models.DateField(
        null=True, blank=True, verbose_name='Date du jalon')
    # CHT10 — clé stable identifiant la PHASE (ex. 'etude', 'installation'),
    # absente jusqu'ici : sans elle, aucune écriture idempotente n'est possible
    # (impossible de savoir si un jalon existe déjà pour une phase donnée).
    # NULL pour les jalons legacy créés à la main (écran admin, sans clé) —
    # exclus de la contrainte d'unicité ci-dessous.
    cle_phase = models.CharField(
        max_length=60, null=True, blank=True,
        verbose_name='Clé de phase (portail)')
    date_creation = models.DateTimeField(
        auto_now_add=True, verbose_name='Créé le')

    class Meta:
        verbose_name = 'Jalon de chantier (portail)'
        verbose_name_plural = 'Jalons de chantier (portail)'
        db_table = 'compta_jalonchantierportail'
        ordering = ['chantier_id', 'ordre', 'id']
        constraints = [
            # CHT10 — une seule ligne par (société, chantier, phase) quand la
            # phase est renseignée ; les jalons legacy (cle_phase NULL/vide)
            # ne sont jamais concernés.
            models.UniqueConstraint(
                fields=['company', 'chantier', 'cle_phase'],
                condition=~models.Q(cle_phase__isnull=True)
                & ~models.Q(cle_phase=''),
                name='uniq_jalon_chantier_portail_cle_phase'),
        ]

    def __str__(self):
        return f'Chantier #{self.chantier_id} — {self.libelle}'


# ── FG233 — Ouverture de ticket SAV depuis le portail ──────────────────────

class DemandeTicketPortail(models.Model):
    """Demande de ticket SAV/garantie ouverte par le client via le portail
    (FG233).

    Le client décrit un problème ; on enregistre la demande scopée société,
    puis le SAV la prend en charge en créant le vrai ticket (app ``sav``, via
    son service — jamais d'import de ses modèles ici). ``ticket_id`` référence
    le ticket SAV créé (cross-app par id). Le client suit l'état de sa demande
    en lecture depuis le portail.
    """
    class Statut(models.TextChoices):
        SOUMISE = 'soumise', 'Soumise'
        PRISE_EN_CHARGE = 'prise_en_charge', 'Prise en charge'
        RESOLUE = 'resolue', 'Résolue'
        REFUSEE = 'refusee', 'Refusée'

    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        related_name='demandes_ticket_portail',
        verbose_name='Société',
    )
    # WIR95 — string-FKs (jamais un import de ``apps.crm``/``installations``/
    # ``sav.models``) ; SET_NULL + db_constraint=False (voir docstring module).
    client = models.ForeignKey(
        'crm.Client',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        db_constraint=False,
        related_name='demandes_ticket_portail',
        verbose_name='Client',
    )
    chantier = models.ForeignKey(
        'installations.Installation',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        db_constraint=False,
        related_name='demandes_ticket_portail',
        verbose_name='Chantier',
    )
    sujet = models.CharField(max_length=200, verbose_name='Sujet')
    description = models.TextField(
        blank=True, default='', verbose_name='Description')
    statut = models.CharField(
        max_length=16, choices=Statut.choices, default=Statut.SOUMISE,
        verbose_name='Statut')
    ticket = models.ForeignKey(
        'sav.Ticket',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        db_constraint=False,
        related_name='demandes_portail',
        verbose_name='Ticket SAV créé',
    )
    # ASOC98 — motif du refus SAV, lu par le client (« Mes demandes »).
    motif_refus = models.TextField(
        blank=True, default='', verbose_name='Motif du refus')
    date_creation = models.DateTimeField(
        auto_now_add=True, verbose_name='Créée le')

    class Meta:
        verbose_name = 'Demande de ticket SAV (portail)'
        verbose_name_plural = 'Demandes de ticket SAV (portail)'
        db_table = 'compta_demandeticketportail'
        ordering = ['-date_creation']

    def __str__(self):
        return f'Demande SAV #{self.client_id} — {self.sujet}'


# ── NTPRT6 — Invitation & gestion de l'équipe du portail client ────────────

class InvitationPortail(TenantModel):
    """Invitation d'un collègue à rejoindre l'équipe du portail client
    (NTPRT6).

    L'admin client du portail (le PREMIER compte provisionné par NTPRT2 —
    aucune ligne ``InvitationPortail`` ne le concerne, ce qui EST sa marque
    d'admin par défaut) invite des collègues depuis ``/portail/client/equipe``
    avec un rôle ``lecture`` (consultation seule) ou ``ecriture`` (mêmes
    droits que l'admin). L'invité reçoit un email avec un lien tokenisé, pose
    son propre mot de passe, et devient un 2ᵉ ``CustomUser``
    ``portee=portail_client`` lié au MÊME ``client_id`` que l'admin. Le rôle
    accordé reste posé ICI (colonne additive côté ``portail`` — jamais un
    champ ajouté sur ``authentication.CustomUser``, une app de fondation) ;
    la garde d'écriture (``services.peut_ecrire_portail_client``) le relit via
    ``utilisateur_cree``.
    """

    class Role(models.TextChoices):
        LECTURE = 'lecture', 'Lecture seule'
        ECRITURE = 'ecriture', 'Lecture et écriture'

    class Statut(models.TextChoices):
        EN_ATTENTE = 'en_attente', 'En attente'
        ACCEPTEE = 'acceptee', 'Acceptée'
        REVOQUEE = 'revoquee', 'Révoquée'

    # STRING-FK interne à ``portail`` (pas de frontière cross-app ici) : le
    # compte portail cible de l'invitation.
    compte_portail_client = models.ForeignKey(
        'ComptePortailClient',
        # on_delete: l'invitation n'existe que pour rejoindre CE compte
        # portail — compte supprimé = invitation sans objet, elle suit.
        on_delete=models.CASCADE,
        related_name='invitations',
        verbose_name='Compte portail client',
    )
    email = models.EmailField(verbose_name='Email invité')
    role = models.CharField(
        max_length=10, choices=Role.choices, default=Role.LECTURE,
        verbose_name='Rôle portail')
    statut = models.CharField(
        max_length=12, choices=Statut.choices, default=Statut.EN_ATTENTE,
        verbose_name='Statut')
    token_invitation = models.CharField(
        max_length=64, unique=True, db_index=True,
        verbose_name="Token d'invitation")
    expire_le = models.DateTimeField(verbose_name='Expire le')
    # Posé UNIQUEMENT à l'acceptation : le compte utilisateur réel créé pour
    # l'invité. ``SET_NULL`` — supprimer le compte ne doit jamais faire
    # disparaître la trace de qui a été invité, quand, avec quel rôle.
    utilisateur_cree = models.OneToOneField(
        'authentication.CustomUser',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='invitation_portail_acceptee',
        verbose_name='Compte utilisateur créé',
    )
    date_acceptation = models.DateTimeField(
        null=True, blank=True, verbose_name='Acceptée le')

    class Meta:
        verbose_name = 'Invitation portail (équipe client)'
        verbose_name_plural = 'Invitations portail (équipe client)'
        ordering = ['-created_at']

    @property
    def expiree(self):
        return timezone.now() >= self.expire_le

    def __str__(self):
        return f'Invitation {self.email} ({self.get_statut_display()})'
