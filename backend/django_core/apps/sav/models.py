"""
Après-vente — parc d'équipements (n° de série + horloges de garantie) et
tickets SAV (service après-vente).

Deux objets de première classe, queryables, accrochés au chantier
(Installation) :

  * Equipement : UNE ligne = UN appareil physique posé chez un client. Permet
    de répondre à « quels clients ont l'onduleur modèle X, et est-il encore
    sous garantie constructeur ». Les dates de fin de garantie sont CALCULÉES
    à partir de la durée structurée du produit (Produit.garantie_mois /
    garantie_production_mois) et de la date de pose — jamais inventées.

  * Ticket : une demande de SAV. Son cycle de vie est une liste FERMÉE, en
    ordre d'entonnoir, INDÉPENDANTE des étapes du lead (STAGES.py) et des
    statuts de document devis/facture. « Annulé » n'est PAS une étape : c'est
    un drapeau avec motif, comme « Perdu » sur un lead.

Le ticket sait si l'équipement qu'il concerne est sous garantie : quand un
équipement est lié, `sous_garantie_calcule` compare la date du jour à sa fin
de garantie ; sinon, la valeur manuelle (oui/non/à déterminer) est utilisée.

FG81 — SLA par ticket : horloge de première réponse + délai cible par société
(SavSlaSettings) + drapeaux sla_breach / sla_due_at calculés.
FG82 — Checklist de visite de maintenance (MaintenanceChecklistTemplate /
        Item) + TicketChecklistItem par ticket.
FG83 — Réclamation garantie fournisseur (WarrantyClaim, flux RMA).
FG85 — Jeton QR EQUIP:<id> sur Equipement + action étiquettes.
FG87 — Base de connaissances SAV (KbArticle).
FG90 — nb_tickets_12m (équipement « citron ») — computed, pas de colonne DB.
"""
import secrets

from django.conf import settings
from django.db import models
from django.utils import timezone

from core.champs_plateforme import RechercheFTSMixin, index_fts, index_fts_attente
from core.models import TenantModel

from .champs_decisions import (
    ChampsEquipementDecisions, ChampsReclamationDecisions, ChampsReglagesSav, ChampsTicketDecisions)
from .dateutils import add_months, legale_seule_au


# ── FG81 — Réglages SLA par société ──────────────────────────────────────────

class SavSlaSettings(ChampsReglagesSav, models.Model):
    """Délais SLA par société pour les tickets SAV (FG81).

    `sla_response_days` — délai de première réponse en jours calendaires
    (défaut 1). `sla_resolution_days` — délai de résolution cible (défaut 7).
    `sla_par_priorite` JSON optionnel : {"urgente": {"response": 0,
    "resolution": 1}, "haute": {...}} pour affiner par priorité.

    `sla_breach_enabled` : tant que False, aucune notification n'est émise —
    comportement d'aujourd'hui inchangé.
    """
    company = models.OneToOneField(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='sav_sla_settings')
    sla_response_days = models.PositiveIntegerField(default=1)
    sla_resolution_days = models.PositiveIntegerField(default=7)
    sla_par_priorite = models.JSONField(null=True, blank=True)
    sla_breach_enabled = models.BooleanField(default=False)
    # XSAV4 — notifications client aux transitions du ticket (reçu / planifié /
    # résolu). Défaut OFF : comportement actuel inchangé tant que la société ne
    # l'active pas explicitement.
    notifications_client_sav = models.BooleanField(default=False)
    # XSAV5 — échéance SLA calculée en JOURS OUVRÉS (via core/calendar.py :
    # jours ouvrés + fériés marocains) plutôt qu'en jours calendaires. Défaut
    # OFF : comportement actuel (calendaire) inchangé tant que la société ne
    # l'active pas explicitement.
    sla_jours_ouvres = models.BooleanField(default=False)
    # ── NTSRV11 — Fenêtre HORAIRE ouvrée (étend XSAV5) ──────────────────────
    # XSAV5 n'exclut que les JOURS non ouvrés ; une échéance pouvait donc
    # tomber à 21 h un vendredi. `horaires_ouvres` décrit la fenêtre
    # intra-journée ({'jours': [0..6], 'debut': 'HH:MM', 'fin': 'HH:MM'},
    # défaut lun-ven 8h-18h) et `sla_heures_ouvrees_actif` l'active. OFF par
    # défaut : comportement actuel strictement inchangé.
    horaires_ouvres = models.JSONField(
        null=True, blank=True,
        verbose_name='Horaires ouvrés',
        help_text="Fenêtre de travail : {'jours': [0=lundi … 6=dimanche], "
                  "'debut': 'HH:MM', 'fin': 'HH:MM'}. Vide = lun-ven 8h-18h.")
    sla_heures_ouvrees_actif = models.BooleanField(
        default=False,
        verbose_name='SLA en heures ouvrées',
        help_text="Exclut aussi les HEURES hors plage du décompte SLA (pas "
                  'seulement les jours). OFF = comportement actuel.')
    # ── XSAV6 — pré-alerte SLA (J-x) + escalade à la violation ──────────────
    # Nombre de jours AVANT sla_due_at où une pré-alerte est émise au
    # technicien assigné. 0 = pré-alerte désactivée (défaut : comportement
    # actuel inchangé, aucune pré-alerte n'a jamais existé).
    sla_warning_days = models.PositiveIntegerField(default=0)
    # Escalade au tier responsable/direction à la violation (en plus de la
    # notification technicien existante — FG81/scan_sla_breaches). OFF par
    # défaut : comportement actuel inchangé.
    escalade_activee = models.BooleanField(default=False)
    # XSAV9 — affectation automatique des tickets à la création (round-robin /
    # équilibrage de charge). Défaut OFF : comportement actuel inchangé (tout
    # ticket reste affecté à la main tant que la société ne l'active pas).
    affectation_auto_sav = models.BooleanField(default=False)
    # XSAV24 — auto-clôture des tickets RÉSOLU dormants (sans activité depuis
    # N jours). 0 (défaut) = OFF, comportement actuel inchangé : un ticket
    # résolu reste RÉSOLU indéfiniment tant que la société n'active pas ce
    # réglage explicitement.
    auto_cloture_jours = models.PositiveIntegerField(default=0)
    # XFSM15 — fenêtre (jours) dans laquelle une intervention TERMINÉE/VALIDÉE
    # sur le MÊME chantier suggère une récidive à la création d'un nouveau
    # ticket. Paramétrable, défaut 30.
    recidive_fenetre_jours = models.PositiveIntegerField(default=30)
    # ── YSERV5 — génération automatique planifiée des visites préventives ──
    # OFF par défaut : comportement actuel inchangé (génération manuelle via
    # le bouton `generer-dus` uniquement). ON → la tâche Celery quotidienne
    # matérialise les visites dues sous `visites_avance_jours` jours.
    generation_auto_visites = models.BooleanField(
        default=False,
        verbose_name='Génération automatique des visites',
        help_text='Génère chaque nuit les visites préventives dues (beat), '
                  'sans action manuelle.',
    )
    visites_avance_jours = models.PositiveIntegerField(
        default=7,
        verbose_name="Avance de génération (jours)",
        help_text='Nombre de jours avant échéance où une visite due est '
                  'matérialisée par la tâche automatique.',
    )
    # ── ZSAV9 — « Suivre tous les tickets » (abonnement global) ─────────────
    # Vide par défaut (comportement actuel inchangé) : chaque user listé ici
    # est automatiquement abonné (TicketFollower) à CHAQUE nouveau ticket de
    # la société, en plus des abonnements individuels explicites.
    suivre_tous_tickets_sav = models.ManyToManyField(
        settings.AUTH_USER_MODEL, blank=True,
        related_name='sav_suit_tous_tickets',
        verbose_name='Suivre tous les tickets (utilisateurs)',
    )
    # ── ZMFG6 — Feuilles de maintenance (worksheets) remplies par le
    # technicien. OFF par défaut : comportement actuel inchangé (aucun
    # ticket ne propose de feuille tant que la société ne l'active pas).
    worksheets_maintenance_actifs = models.BooleanField(
        default=False,
        verbose_name='Feuilles de maintenance (worksheets) actives',
        help_text='Active la feuille de maintenance remplie par le '
                  'technicien sur les tickets (parité Odoo « Custom '
                  'Maintenance Worksheets »).',
    )
    # ── NTSRV23 — Enquête CSAT enrichie (sous-notes rapidité/courtoisie/
    # résolution). OFF par défaut : le formulaire public reste STRICTEMENT
    # celui d'aujourd'hui (une seule note globale + commentaire) tant qu'une
    # société ne l'active pas.
    csat_detaille_actif = models.BooleanField(
        default=False,
        verbose_name='Enquête CSAT détaillée',
        help_text='Ajoute au formulaire public trois sous-notes optionnelles '
                  '(rapidité, courtoisie, résolution). OFF = formulaire '
                  'actuel inchangé.',
    )
    date_modification = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Réglage SLA SAV'
        verbose_name_plural = 'Réglages SLA SAV'

    def __str__(self):
        return f'SLA SAV (société {self.company_id})'

    @classmethod
    def get(cls, company):
        obj, _ = cls.objects.get_or_create(company=company)
        return obj

    @classmethod
    def par_company(cls, company_ids):
        """AUD521 — réglages SLA des sociétés données, en UNE requête.

        Renvoie ``{company_id: SavSlaSettings}`` (les sociétés sans réglage
        enregistré sont simplement absentes — l'appelant retombe sur
        ``get()``, qui fait le ``get_or_create``). Sert aux scans quotidiens
        qui parcourent des tickets multi-sociétés : avant AUD521, chacun
        appelait ``get()`` — donc un ``get_or_create`` — PAR TICKET."""
        ids = {cid for cid in company_ids if cid is not None}
        if not ids:
            return {}
        return {r.company_id: r for r in cls.objects.filter(company_id__in=ids)}

    def days_for(self, priorite):
        """Renvoie (response_days, resolution_days) pour une priorité donnée."""
        par = self.sla_par_priorite or {}
        p = par.get(priorite, {})
        return (
            p.get('response', self.sla_response_days),
            p.get('resolution', self.sla_resolution_days),
        )

    # ── NTSRV11 — Fenêtre horaire ouvrée ────────────────────────────────────

    #: Défaut reproduisant le calendrier ``core/calendar.py`` déjà utilisé
    #: (semaine ouvrée marocaine), côté HEURES : lun-ven 8h-18h.
    HORAIRES_OUVRES_DEFAUT = {
        'jours': [0, 1, 2, 3, 4],  # 0 = lundi … 6 = dimanche (datetime.weekday)
        'debut': '08:00',
        'fin': '18:00',
    }

    def horaires_effectifs(self):
        """NTSRV11 — fenêtre ouvrée NORMALISÉE de la société.

        Toute clé absente ou invalide retombe sur le défaut (lun-ven 8h-18h) :
        une configuration à moitié saisie ne casse jamais le calcul SLA."""
        brut = self.horaires_ouvres if isinstance(self.horaires_ouvres, dict) else {}
        defaut = self.HORAIRES_OUVRES_DEFAUT

        jours = brut.get('jours')
        if not isinstance(jours, (list, tuple)) or not jours:
            jours = defaut['jours']
        jours = sorted({int(j) for j in jours
                        if isinstance(j, int) or str(j).isdigit()
                        if 0 <= int(j) <= 6})
        if not jours:
            jours = list(defaut['jours'])

        def _heure(cle):
            valeur = brut.get(cle)
            if isinstance(valeur, str) and ':' in valeur:
                h, _, m = valeur.partition(':')
                if h.strip().isdigit() and m.strip().isdigit():
                    heures, minutes = int(h), int(m)
                    if 0 <= heures <= 23 and 0 <= minutes <= 59:
                        return f'{heures:02d}:{minutes:02d}'
            return defaut[cle]

        debut, fin = _heure('debut'), _heure('fin')
        if debut >= fin:  # fenêtre vide/inversée → défaut (jamais un blocage).
            debut, fin = defaut['debut'], defaut['fin']
        return {'jours': jours, 'debut': debut, 'fin': fin}

    def heures_for(self, priorite):
        """NTSRV11 — SLA de résolution exprimé en HEURES pour cette priorité,
        ou ``None`` (le SLA reste alors en JOURS — comportement actuel).

        Clé optionnelle ``resolution_heures`` de ``sla_par_priorite`` : aucune
        configuration existante ne la porte, donc rien ne change tant qu'une
        société ne l'ajoute pas explicitement."""
        par = self.sla_par_priorite or {}
        valeur = (par.get(priorite) or {}).get('resolution_heures')
        try:
            heures = float(valeur)
        except (TypeError, ValueError):
            return None
        return heures if heures > 0 else None


# ── FG82 — Checklist de visite de maintenance ─────────────────────────────────

class MaintenanceChecklistTemplate(models.Model):
    """Modèle de checklist pour les visites de maintenance préventive (FG82).

    Configurable dans Paramètres ; un modèle « Défaut » est semé
    automatiquement. Additif — aucune migration destructive.
    """
    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='maintenance_checklist_templates')
    nom = models.CharField(max_length=120)
    actif = models.BooleanField(default=True)
    protege = models.BooleanField(default=False)  # Template système protégé.

    class Meta:
        ordering = ['nom']
        verbose_name = 'Modèle de checklist maintenance'
        verbose_name_plural = 'Modèles de checklist maintenance'

    def __str__(self):
        return self.nom


class MaintenanceChecklistItem(models.Model):
    """Étape d'un modèle de checklist de maintenance (FG82)."""
    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='maintenance_checklist_items')
    template = models.ForeignKey(
        MaintenanceChecklistTemplate,
        on_delete=models.CASCADE,  # on_delete: étape/élément de MaintenanceChecklistTemplate — n'existe pas sans lui
        related_name='items')
    cle = models.CharField(max_length=60)
    libelle = models.CharField(max_length=180)
    ordre = models.PositiveIntegerField(default=0)
    actif = models.BooleanField(default=True)

    class Meta:
        ordering = ['ordre', 'libelle']
        unique_together = [('company', 'template', 'cle')]
        verbose_name = 'Étape de checklist maintenance'
        verbose_name_plural = 'Étapes de checklist maintenance'

    def __str__(self):
        return self.libelle


# ── Modèle Équipement ──────────────────────────────────────────────────────────

# ── ZMFG2 — Catégories d'équipement ──────────────────────────────────────────

class CategorieEquipement(models.Model):
    """ZMFG2 — Catégorie de parc d'équipement (Onduleurs, Pompes,
    Batteries…), parité Odoo « Equipment Categories ». Taxonomie de PARC,
    transverse aux produits — à ne pas confondre avec `stock.Produit`."""
    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='categories_equipement')
    nom = models.CharField(max_length=120)
    responsable = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,  # on_delete: responsable informatif — la catégorie survit à son départ
        null=True, blank=True, related_name='categories_equipement_dirigees')
    commentaire = models.TextField(blank=True, default='')
    # ── ZMFG7 — Alias e-mail → création auto de demande ─────────────────────
    # Vide par défaut (comportement actuel inchangé) : un e-mail entrant
    # (FG373) ne route vers un ticket pré-catégorisé QUE si une catégorie
    # renseigne cet alias. Unique PAR SOCIÉTÉ quand renseigné (deux
    # catégories ne peuvent pas partager le même alias).
    alias_email = models.CharField(
        max_length=254, blank=True, null=True,
        verbose_name='Alias e-mail',
        help_text='Adresse e-mail dédiée à cette catégorie — un message reçu '
                  'à cet alias crée un ticket correctif pré-catégorisé '
                  '(vide = pas de routage par alias).')
    # ZMFG7 — équipe responsable de la catégorie (si posée), affectée
    # automatiquement au ticket créé par alias. Optionnel : NULL = comme
    # aujourd'hui, aucune équipe déduite depuis la catégorie.
    equipe_responsable = models.ForeignKey(
        'sav.EquipeMaintenance', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='categories_equipement',
        verbose_name='Équipe responsable',
        help_text='Équipe de maintenance affectée automatiquement aux '
                  'tickets créés par alias e-mail pour cette catégorie.')

    class Meta:
        verbose_name = 'Catégorie d\'équipement'
        verbose_name_plural = 'Catégories d\'équipement'
        ordering = ['nom']
        unique_together = [('company', 'nom')]
        constraints = [
            models.UniqueConstraint(
                fields=['company', 'alias_email'],
                condition=models.Q(alias_email__isnull=False)
                & ~models.Q(alias_email=''),
                name='sav_categorieequipement_company_alias_uniq'),
        ]

    def __str__(self):
        return self.nom


class Equipement(ChampsEquipementDecisions, RechercheFTSMixin, models.Model):
    class Statut(models.TextChoices):
        EN_SERVICE = 'en_service', 'En service'
        REMPLACE = 'remplace', 'Remplacé'
        HORS_SERVICE = 'hors_service', 'Hors service'

    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='equipements',
    )
    # ── ZMFG2 — Catégorie de parc (optionnelle, taxonomie transverse aux
    # produits). SET_NULL : la suppression d'une catégorie ne casse pas le
    # parc déjà catégorisé.
    categorie = models.ForeignKey(
        'sav.CategorieEquipement', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='equipements',
    )
    # Le modèle catalogue dont c'est une unité. PROTECT : on ne supprime pas un
    # produit encore référencé par du matériel posé.
    produit = models.ForeignKey(
        'stock.Produit', on_delete=models.PROTECT, related_name='equipements',
    )
    numero_serie = models.CharField(max_length=120, blank=True, null=True)
    # FG85 — jeton QR stable encodé sur l'étiquette (EQUIP:<id>).
    # Calculé à la création, jamais modifié.
    equipement_token = models.CharField(
        max_length=30, blank=True, default='',
        help_text="Jeton QR pour le scan de l'équipement (EQUIP:<id>).")
    # XSAV19 — jeton public opaque pour la page « Signaler un problème » sans
    # login (`/e/<public_token>`). DISTINCT de `equipement_token` (EQUIP:<id>
    # est devinable — jamais exposé sur une page publique). Généré LAZILY
    # via `ensure_public_token()` — nullable/blank : NULL tant que l'étiquette
    # publique n'a jamais été demandée (comportement actuel inchangé).
    public_token = models.CharField(
        max_length=64, unique=True, null=True, blank=True, editable=False,
        help_text=('Jeton public (XSAV19) pour la page de signalement sans '
                   'login. Généré via ensure_public_token().'))
    # Le chantier auquel l'appareil appartient (objet pivot de l'après-vente).
    # XPOS9 — NULLABLE : un équipement vendu au comptoir (POS, sans chantier)
    # n'a pas d'Installation ; `client_vente` porte alors le lien client.
    installation = models.ForeignKey(
        'installations.Installation', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='equipements',
    )
    # XPOS9 — client direct (vente comptoir SANS chantier). Renseigné
    # UNIQUEMENT quand `installation` est vide ; sinon le client se dérive de
    # `installation.client` comme avant (comportement inchangé).
    client_vente = models.ForeignKey(
        'crm.Client', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='equipements_vente_directe',
        help_text=('Client direct pour un équipement vendu au comptoir '
                   '(sans chantier). Vide si `installation` est renseignée.'))
    date_pose = models.DateField(null=True, blank=True)

    # ── Horloges de garantie — CALCULÉES (date_pose + durée du produit). ──
    date_fin_garantie = models.DateField(null=True, blank=True)
    date_fin_garantie_production = models.DateField(null=True, blank=True)
    # ACSV55 - plancher de garantie D-ASAV-1 du NEUF pose en remplacement :
    # tout recalcul garde la fin au moins a ce plancher (jamais moins que ce
    # que le client avait). Pose par ``remplacer_equipement`` uniquement.
    garantie_plancher = models.DateField(null=True, blank=True)

    statut = models.CharField(
        max_length=15, choices=Statut.choices, default=Statut.EN_SERVICE)
    note = models.TextField(blank=True, null=True)
    # Quand statut = « remplacé », lien optionnel vers le ticket qui a remplacé
    # l'appareil. SET_NULL : la suppression d'un ticket ne casse pas le parc.
    remplace_par_ticket = models.ForeignKey(
        'sav.Ticket', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='equipements_remplaces',
    )

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, related_name='equipements_crees',
    )
    date_creation = models.DateTimeField(auto_now_add=True)
    date_modification = models.DateTimeField(auto_now=True)

    # ── XSAV17 — entretien conditionnel à l'usage (heures/kWh) ──────────────
    # Seuil d'usage (heures de pompage OU kWh produits, selon le type de
    # relevé courant de l'équipement) entre deux entretiens préventifs. NULL
    # (défaut) = comportement actuel inchangé : l'entretien reste déclenché
    # UNIQUEMENT par le temps (ContratMaintenance).
    entretien_toutes_les_heures = models.DecimalField(
        max_digits=12, decimal_places=2, null=True, blank=True,
        help_text=('Seuil de compteur (heures ou kWh) entre deux entretiens '
                   "préventifs. Vide = entretien déclenché par le temps "
                   "uniquement (comportement actuel)."))
    # Valeur du compteur au dernier entretien préventif généré par
    # franchissement de seuil (XSAV17) — sert de référence pour détecter le
    # PROCHAIN franchissement (anti-doublon, même esprit que
    # ContratMaintenance.derniere_visite / UnderperformanceFlag.is_open).
    dernier_entretien_compteur_valeur = models.DecimalField(
        max_digits=12, decimal_places=2, null=True, blank=True)

    # ── ZMFG12 — Mise au rebut (fin de vie) ──────────────────────────────────
    # False par défaut = comportement actuel inchangé (tout le parc existant
    # reste actif). Une fois au rebut : figé (voir `mettre-au-rebut`), exclu
    # du parc actif par défaut ET des générations de visites préventives
    # (XSAV17 — la contrat ne génère plus de ticket pour cet équipement).
    mis_au_rebut = models.BooleanField(default=False)
    date_rebut = models.DateField(null=True, blank=True)
    motif_rebut = models.CharField(max_length=255, blank=True, default='')

    class Meta:
        verbose_name = 'Équipement'
        verbose_name_plural = 'Équipements'
        ordering = ['-date_creation']
        indexes = [
            index_fts('sav_equipement_fts_gin'),  # NTPLT32 — plein-texte (GIN)
            index_fts_attente('sav_equipement_fts_null'),  # NTPLT33 — lignes non indexées
            models.Index(fields=['company', 'produit']),
            models.Index(fields=['company', 'date_fin_garantie']),
        ]
        constraints = [
            # L636 — un n° de série est unique par société. Conditionnel : les
            # séries vides/NULL sont permises (un appareil peut être saisi sans
            # série) et n'entrent pas dans la contrainte.
            models.UniqueConstraint(
                fields=['company', 'numero_serie'],
                condition=models.Q(numero_serie__isnull=False)
                & ~models.Q(numero_serie=''),
                name='uniq_equipement_serie_par_societe',
            ),
        ]

    def __str__(self):
        return f"{self.numero_serie or '—'} ({self.produit_id})"

    def recompute_garanties(self):
        """Recalcule les deux dates de fin de garantie depuis date_pose + la
        durée structurée du produit. Laisse à None si la donnée manque — d'où
        « garantie non renseignée » côté affichage."""
        produit = self.produit
        gm = getattr(produit, 'garantie_mois', None)
        gpm = getattr(produit, 'garantie_production_mois', None)
        self.date_fin_garantie = (
            add_months(self.date_pose, gm)
            if (self.date_pose and gm) else None
        )
        self.date_fin_garantie_production = (
            add_months(self.date_pose, gpm)
            if (self.date_pose and gpm) else None
        )
        plancher = self.garantie_plancher  # ACSV55
        if (plancher and self.date_pose and plancher > self.date_pose
                and (self.date_fin_garantie is None
                     or self.date_fin_garantie < plancher)):
            self.date_fin_garantie = plancher

    # ── XSAV13 — garantie légale de conformité (loi 31-08, biens meubles) ──
    # Durée légale marocaine, impérative et non négociable : 12 mois à
    # compter de la pose. CALCULÉE (comme les autres horloges), jamais
    # stockée — recalculée à la lecture depuis `date_pose`, cohérente avec
    # `recompute_garanties` pour la garantie commerciale.
    GARANTIE_LEGALE_MOIS = 12

    @property
    def date_fin_garantie_legale(self):
        """Fin de la garantie légale de conformité (loi 31-08) : date_pose +
        12 mois. None si `date_pose` n'est pas renseignée."""
        if not self.date_pose:
            return None
        return add_months(self.date_pose, self.GARANTIE_LEGALE_MOIS)

    @property
    def date_fin_garantie_effective(self):
        """XSAV13 — Fin de garantie EFFECTIVE = le MAX entre la garantie
        légale (loi 31-08) et la garantie commerciale constructeur — la plus
        favorable au client s'applique. None si aucune des deux n'est
        calculable (ni date_pose, ni durée constructeur renseignée)."""
        candidates = [
            d for d in (self.date_fin_garantie_legale, self.date_fin_garantie)
            if d is not None
        ]
        return max(candidates) if candidates else None

    @property
    def est_retire(self):
        """ACSV71 — appareil retiré du parc (remplacé ou mis au rebut) :
        fermé à tout NOUVEAU ticket (QR public, création staff)."""
        return self.statut == self.Statut.REMPLACE or bool(self.mis_au_rebut)

    @property
    def sous_garantie_legale_seule(self):
        """XSAV13 — True si SEULE la garantie légale (loi 31-08) couvre
        encore l'équipement — la garantie commerciale est absente ou déjà
        expirée. Sert à afficher la mention dédiée sur la fiche/PDF."""
        return legale_seule_au(self.date_fin_garantie_legale,
                               self.date_fin_garantie, timezone.localdate())

    def set_token(self):
        """FG85 — pose le jeton EQUIP:<id> après la première sauvegarde."""
        token = f'EQUIP:{self.pk}'
        if self.equipement_token != token:
            self.equipement_token = token
            self.save(update_fields=['equipement_token'])

    def ensure_public_token(self):
        """XSAV19 — Génère (lazily) et renvoie le jeton public opaque.

        Idempotent : si déjà présent, le renvoie tel quel sans écriture.
        ``secrets.token_urlsafe(32)`` — espace de collision négligeable
        (2^192), même patron que ``Ticket.ensure_share_token`` (FG86)."""
        if self.public_token:
            return self.public_token
        token = secrets.token_urlsafe(32)
        self.public_token = token
        self.save(update_fields=['public_token'])
        return self.public_token


# ── XSAV17 — Relevés compteur (heures / kWh) ──────────────────────────────────

class ReleveCompteurEquipement(models.Model):
    """XSAV17 — Relevé de compteur d'usage d'un équipement client, saisi
    manuellement (heures de pompage ou kWh produits — décisif pour pompes et
    onduleurs, contrairement au parc entreprise FG341 qui a son propre
    compteur horaire machine).

    La valeur est CROISSANTE (compteur cumulatif, jamais un delta) : un
    relevé inférieur au dernier relevé enregistré pour le même équipement
    est refusé (protection contre une saisie erronée qui ferait « reculer »
    le compteur et fausserait la détection de franchissement de seuil)."""
    class Type(models.TextChoices):
        HEURES = 'heures', 'Heures'
        KWH = 'kwh', 'kWh'
        # AGR615 — index du compteur d'eau d'une pompe (m³ cumulés).
        M3 = 'm3', 'm³'

    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='releves_compteur_equipement')
    equipement = models.ForeignKey(
        'sav.Equipement',
        on_delete=models.CASCADE,  # on_delete: détail de Equipement — n'existe pas sans lui
        related_name='releves_compteur')
    type = models.CharField(max_length=10, choices=Type.choices)
    valeur = models.DecimalField(max_digits=12, decimal_places=2)
    date = models.DateField()
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='+')
    date_creation = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Relevé compteur équipement'
        verbose_name_plural = 'Relevés compteur équipement'
        ordering = ['-date', '-date_creation']
        indexes = [
            models.Index(fields=['company', 'equipement'],
                         name='sav_releve_co_equip_idx'),
        ]

    def __str__(self):
        return f'{self.equipement_id} — {self.valeur} {self.type}'


# ── ZMFG1 — Équipes de maintenance ────────────────────────────────────────────

class EquipeMaintenance(models.Model):
    """ZMFG1 — Équipe de maintenance (Configuration > Maintenance Teams,
    parité Odoo). Odoo pilote les demandes par ÉQUIPE, pas seulement par
    technicien ; ce référentiel permet d'affecter/filtrer les tickets par
    équipe, en plus (jamais à la place) du `technicien_responsable` existant.

    Membres validés MÊME SOCIÉTÉ à l'écriture (côté serializer) — un membre
    d'une autre société est refusé."""
    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='equipes_maintenance')
    nom = models.CharField(max_length=120)
    membres = models.ManyToManyField(
        settings.AUTH_USER_MODEL, blank=True,
        related_name='equipes_maintenance')
    responsable = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,  # on_delete: chef d'équipe informatif — l'équipe survit à son départ
        null=True, blank=True, related_name='equipes_maintenance_dirigees')
    actif = models.BooleanField(default=True)
    # ── NTSRV8 — Capacité (nombre de tickets OUVERTS simultanés) ────────────
    # OPTIONNELLE : NULL = aucune capacité déclarée → aucun débordement n'est
    # jamais calculé pour cette équipe (comportement actuel inchangé). Au-delà
    # de la capacité, le système PROPOSE un transfert — il ne réaffecte
    # JAMAIS tout seul (critère d'acceptation NTSRV8).
    capacite_max_tickets_ouverts = models.PositiveIntegerField(
        null=True, blank=True,
        verbose_name='Capacité (tickets ouverts)',
        help_text='Nombre maximum de tickets ouverts simultanés pour cette '
                  'équipe. Vide = aucune limite (aucune proposition de '
                  'débordement).')
    date_creation = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Équipe de maintenance'
        verbose_name_plural = 'Équipes de maintenance'
        ordering = ['nom']
        unique_together = [('company', 'nom')]

    def __str__(self):
        return self.nom


# ── Modèle Ticket ─────────────────────────────────────────────────────────────

class Ticket(ChampsTicketDecisions, RechercheFTSMixin, models.Model):
    class Statut(models.TextChoices):
        NOUVEAU = 'nouveau', 'Nouveau'
        PLANIFIE = 'planifie', 'Planifié'
        EN_COURS = 'en_cours', 'En cours'
        RESOLU = 'resolu', 'Résolu'
        CLOTURE = 'cloture', 'Clôturé'

    # Ordre d'entonnoir (pour le tri des vues — JAMAIS alphabétique).
    STATUT_ORDER = [
        Statut.NOUVEAU,
        Statut.PLANIFIE,
        Statut.EN_COURS,
        Statut.RESOLU,
        Statut.CLOTURE,
    ]
    # Statuts considérés « ouverts » (file de service par défaut).
    OPEN_STATUTS = [Statut.NOUVEAU, Statut.PLANIFIE, Statut.EN_COURS]

    class Type(models.TextChoices):
        CORRECTIF = 'correctif', 'Correctif'
        PREVENTIF = 'preventif', 'Préventif'

    class Priorite(models.TextChoices):
        BASSE = 'basse', 'Basse'
        NORMALE = 'normale', 'Normale'
        HAUTE = 'haute', 'Haute'
        URGENTE = 'urgente', 'Urgente'

    class SousGarantie(models.TextChoices):
        OUI = 'oui', 'Oui'
        NON = 'non', 'Non'
        A_DETERMINER = 'a_determiner', 'À déterminer'

    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='tickets_sav',
    )
    reference = models.CharField(max_length=50)

    client = models.ForeignKey(
        'crm.Client', on_delete=models.PROTECT, related_name='tickets_sav',
    )
    # Le chantier concerné (optionnel : un ticket de maintenance préventive
    # peut être lié au seul client quand aucun chantier précis n'est ciblé).
    installation = models.ForeignKey(
        'installations.Installation', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='tickets',
    )
    # L'appareil précis, si connu. SET_NULL : pas de perte du ticket.
    equipement = models.ForeignKey(
        'sav.Equipement', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='tickets',
    )

    type = models.CharField(
        max_length=12, choices=Type.choices, default=Type.CORRECTIF)
    statut = models.CharField(
        max_length=12, choices=Statut.choices, default=Statut.NOUVEAU)
    priorite = models.CharField(
        max_length=10, choices=Priorite.choices, default=Priorite.NORMALE)
    description = models.TextField(blank=True, null=True)
    # ── ZMFG5 — Instructions structurées (mode opératoire de l'intervention) ─
    # Distinct de `description` (le problème signalé) et des notes chatter
    # `TicketActivity` : le MODE OPÉRATOIRE à suivre pour réaliser
    # l'intervention, éditable manuellement. Blank/null par défaut =
    # comportement actuel inchangé (aucune instruction requise).
    instructions = models.TextField(blank=True, default='')
    technicien_responsable = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='tickets_techniques',
    )
    date_ouverture = models.DateField(null=True, blank=True)
    date_resolution = models.DateField(null=True, blank=True)
    # FG88 — Date de tournée planifiée (jour de la visite préventive groupée).
    # Posée par l'action de planification de tournée (bulk-assign date +
    # technicien), distincte de date_ouverture qui reste la date d'ouverture du
    # ticket. NULL = visite non encore planifiée.
    date_tournee = models.DateField(null=True, blank=True)

    # Sous garantie : CALCULÉ depuis l'équipement lié quand il y en a un ;
    # sinon, valeur manuelle (oui/non/à déterminer) posée par l'utilisateur.
    sous_garantie = models.CharField(
        max_length=12, choices=SousGarantie.choices,
        default=SousGarantie.A_DETERMINER)
    # Coût interne (jamais affiché côté client).
    cout = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True)
    # CIQ642 — la panne met le site à l'ARRÊT. Sur un chantier industriel dont
    # le régime 82-21 est accord ou autorisation, le passage à vrai pose sur le
    # dossier l'action « notifier l'arrêt au distributeur » (décret 2.25.100
    # art. 28). Aucun envoi automatique, aucun délai : un simple fait déclaré.
    arret_installation = models.BooleanField(
        default=False,
        help_text="La panne met l'installation à l'arrêt (notification du "
                  "distributeur pour un site professionnel sous accord ou "
                  "autorisation, décret 2.25.100 art. 28).")

    # ── XSAV14 — taxonomie panne / cause / remède (codifiés à la résolution) ──
    # Optionnels : NULL tant qu'un technicien ne les a pas saisis (comportement
    # actuel inchangé). SET_NULL : la suppression d'un référentiel ne casse pas
    # l'historique des tickets déjà codifiés.
    cause = models.ForeignKey(
        'sav.CauseDefaillance', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='tickets')
    remede = models.ForeignKey(
        'sav.RemedeDefaillance', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='tickets')

    # ── ZSAV2 — Catégorie de ticket configurable (au-delà de correctif/
    # préventif) — optionnelle, n'affecte JAMAIS `type` (qui pilote le
    # préventif). SET_NULL : la suppression d'une catégorie ne casse pas
    # l'historique des tickets déjà catégorisés.
    categorie = models.ForeignKey(
        'sav.CategorieTicket', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='tickets')

    # ── ZMFG1 — Équipe de maintenance assignée (optionnelle) ────────────────
    # N'affecte JAMAIS `technicien_responsable` (lecture only, pas de
    # couplage dur) : l'affectation auto XSAV9 peut tirer ses candidats des
    # membres de l'équipe quand une équipe est posée. SET_NULL : la
    # suppression d'une équipe ne casse pas l'historique des tickets.
    equipe = models.ForeignKey(
        'sav.EquipeMaintenance', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='tickets')

    # ── ZMFG7 — Catégorie d'équipement d'origine (routage par alias e-mail) ──
    # Optionnel : NULL = comportement actuel (aucun ticket n'a jamais porté
    # de catégorie d'équipement). Posé automatiquement par le handler
    # d'e-mail entrant (ZMFG7) quand le message arrive sur l'alias d'une
    # catégorie ; peut aussi être posé manuellement. SET_NULL : la
    # suppression d'une catégorie ne casse pas l'historique.
    categorie_equipement = models.ForeignKey(
        'sav.CategorieEquipement', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='tickets')

    # ── Annulation : un DRAPEAU avec motif, pas une étape (comme « Perdu »). ──
    annule = models.BooleanField(default=False)
    motif_annulation = models.CharField(max_length=255, blank=True, null=True)

    # ── FG81 — SLA (horloge de première réponse + drapeaux) ──────────────────
    # date_premiere_reponse : posée manuellement (ou via action) quand
    # l'équipe contacte le client pour la première fois. NULL = pas encore.
    date_premiere_reponse = models.DateTimeField(null=True, blank=True)
    # Échéance cible pour la RÉSOLUTION (calculée à la création depuis le SLA
    # société). NULL quand le réglage SLA n'est pas activé.
    sla_due_at = models.DateField(null=True, blank=True)
    # ASAV19 — échéance cible de PREMIÈRE RÉPONSE (même service que la
    # résolution, premier terme de ``days_for``). NULL sans SLA activé.
    sla_reponse_due_at = models.DateField(null=True, blank=True)
    # ASAV21 — échéance HORODATÉE (aware) quand le SLA est en heures ouvrées ;
    # NULL sur le chemin en jours (``sla_due_at`` porte alors seul la date).
    sla_echeance_at = models.DateTimeField(null=True, blank=True)
    # True quand sla_due_at est dépassé et le ticket toujours ouvert.
    # Mis à jour par le scan journalier + à chaque changement de statut.
    sla_breach = models.BooleanField(default=False)

    # ── XSAV5 — pause « en attente client » (l'horloge SLA ignore ce temps) ──
    en_attente_client = models.BooleanField(default=False)
    attente_depuis = models.DateField(null=True, blank=True)
    # Cumul de jours déjà passés en pause (mis à jour à la REPRISE, pas en
    # continu) — sert à décaler l'échéance affichée sans perdre l'historique
    # des pauses précédentes.
    jours_pause = models.PositiveIntegerField(default=0)

    # ── XSAV6 — idempotence pré-alerte / escalade (un niveau notifié une
    # seule fois, jamais chaque jour au re-passage du sweep). Remis à False
    # quand sla_due_at est recalculée (nouvelle échéance = nouveau cycle).
    sla_pre_alert_notifiee = models.BooleanField(default=False)
    sla_escalade_notifiee = models.BooleanField(default=False)
    # NTSRV12 — idempotence des PALIERS d'escalade multi-niveaux : liste des
    # ids de `EscaladeSlaNiveau` déjà notifiés pour ce ticket. NULL/vide = le
    # ticket n'a encore franchi aucun palier (et, sans palier configuré, ce
    # champ reste NULL à vie — comportement XSAV6 binaire inchangé). Le
    # booléen `sla_escalade_notifiee` ci-dessus est CONSERVÉ tel quel : il
    # gouverne toujours le chemin XSAV6, jamais réinterprété.
    sla_escalade_paliers_notifies = models.JSONField(
        null=True, blank=True,
        verbose_name='Paliers d\'escalade déjà notifiés')

    # ── XSAV11 — suivi des réouvertures ──────────────────────────────────────
    # Incrémenté CÔTÉ SERVEUR à chaque transition résolu/clôturé → statut
    # ouvert (jamais décrémenté). 0 = jamais réouvert (comportement actuel).
    reopen_count = models.PositiveIntegerField(default=0)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, related_name='tickets_crees',
    )
    date_creation = models.DateTimeField(auto_now_add=True)
    date_modification = models.DateTimeField(auto_now=True)
    # FG100 — champs personnalisés (additif, jamais destructif).
    # Les définitions viennent de apps.customfields (module='ticket').
    custom_data = models.JSONField(null=True, blank=True)
    # FG86 — Jeton de partage public (lecture seule) pour le lien client.
    # Nullable + blank : jamais un seul default pour toutes les lignes existantes
    # (évite la violation d'unicité sur une DB peuplée). Généré lazily via
    # ensure_share_token(). Unique : chaque ticket a son propre jeton.
    share_token = models.CharField(
        max_length=64, unique=True, null=True, blank=True, editable=False,
        help_text="Jeton public du lien client (FG86). Généré via ensure_share_token().")

    # ── XSAV3 — Devis de réparation hors garantie créé depuis ce ticket ──────
    # Référence par ID externe (jamais un FK vers apps.ventes.Devis — règle de
    # modularité CLAUDE.md, cross-app write via ventes.services). Pattern
    # identique à WarrantyClaim.fournisseur_id_ext. NULL = aucun devis créé.
    devis_id_ext = models.IntegerField(
        null=True, blank=True,
        help_text='ID du Devis ventes créé depuis ce ticket (XSAV3).')

    # ── XFSM1 — Facturation SAV hors garantie depuis le ticket ───────────────
    # Temps passé saisi par le technicien (heures), sert de base à la ligne
    # main-d'œuvre de la facture générée par `generer-facture`. NULL/0 = pas
    # de ligne MO (comportement inchangé, aucune heure inventée).
    heures_main_oeuvre = models.DecimalField(
        max_digits=6, decimal_places=2, null=True, blank=True,
        help_text="Temps passé (heures) — base de la ligne main-d'œuvre "
                  'facturée (XFSM1).')
    # ID externe de la Facture ventes générée depuis ce ticket (même pattern
    # que devis_id_ext) — idempotence : un second appel réutilise la facture.
    facture_id_ext = models.IntegerField(
        null=True, blank=True,
        help_text='ID de la Facture ventes générée depuis ce ticket (XFSM1).')

    # ── AUD529 — Ancien lien de retour d'escalade en réclamation externe ────
    # LOOSE FK entier (même patron que ``facture_id_ext``/``lead_id`` : jamais
    # un import cross-app d'un modèle externe). Champ conservé pour
    # l'historique déjà écrit ; l'action d'escalade qui l'écrivait a été
    # retirée (module externe détaché) — NULL = ticket jamais escaladé.
    reclamation_id_ext = models.IntegerField(
        null=True, blank=True,
        help_text="ID d'une réclamation externe ouverte depuis ce ticket "
                  '(champ historique — action d\'escalade retirée).')

    # ── XFSM15 — Suivi des récidives (callbacks / retour sur panne) ─────────
    # Un ticket causé par une intervention ratée récente sur le MÊME chantier.
    # `intervention_origine_id` référence `installations.Intervention` en
    # LOOSE FK entier (résolu via `installations.selectors`, jamais un import
    # direct — règle de modularité). False/NULL par défaut = comportement
    # actuel inchangé.
    est_recidive = models.BooleanField(default=False)
    intervention_origine_id = models.IntegerField(
        null=True, blank=True,
        help_text="ID de l'installations.Intervention d'origine suspectée "
                  '(récidive), résolu via installations.selectors.')
    motif_recidive = models.CharField(max_length=255, blank=True, default='')
    # Un ticket récidive est non-facturable PAR DÉFAUT (bloque la ligne
    # correspondante côté XFSM1) — un responsable peut lever l'exclusion
    # explicitement (override).
    non_facturable = models.BooleanField(default=False)

    # ── ZSAV8 — Convertir un ticket en opportunité CRM ──────────────────────
    # Référence par ID externe (jamais un FK vers apps.crm.Lead — même patron
    # que devis_id_ext/facture_id_ext). NULL = aucun lead créé depuis ce
    # ticket.
    lead_id_ext = models.IntegerField(
        null=True, blank=True,
        help_text='ID du Lead crm créé/réutilisé depuis ce ticket (ZSAV8).')

    # ── XCTR4 — Routage de couverture (garantie / contrat O&M / facturable) ─
    # Décide qui paie l'intervention. Défaut `a_determiner` (comportement
    # historique inchangé pour tous les tickets existants — aucune valeur
    # n'est recalculée rétroactivement). `couverture_calculee` (propriété)
    # propose une valeur, mais le champ stocké reste la source de vérité une
    # fois posé explicitement (jamais réécrit en silence par la lecture).
    class Couverture(models.TextChoices):
        GARANTIE = 'garantie', 'Garantie'
        CONTRAT = 'contrat', 'Contrat O&M'
        FACTURABLE = 'facturable', 'Facturable'
        A_DETERMINER = 'a_determiner', 'À déterminer'

    couverture = models.CharField(
        max_length=12, choices=Couverture.choices,
        default=Couverture.A_DETERMINER,
        verbose_name='Couverture',
        help_text='Qui couvre cette intervention : garantie, contrat de '
                  'maintenance, ou facturable au client.',
    )

    # ── YSERV12 — Canal de résolution (à distance / sur site) ───────────────
    # NULL par défaut : jamais requis rétroactivement (tickets existants
    # tolérés NULL). Proposé automatiquement à la transition RESOLU (jamais
    # écrasé s'il a déjà été posé explicitement).
    class CanalResolution(models.TextChoices):
        A_DISTANCE = 'a_distance', 'À distance'
        SUR_SITE = 'sur_site', 'Sur site'

    canal_resolution = models.CharField(
        max_length=12, choices=CanalResolution.choices,
        null=True, blank=True,
        verbose_name='Canal de résolution',
        help_text='Résolu à distance (téléphone/redémarrage) ou sur site '
                  '(déplacement). Vide = non renseigné (tickets anciens).',
    )

    # ── NTSRV1 — Canal d'OUVERTURE du ticket (par où la demande est entrée) ──
    # Distinct de `canal_resolution` (YSERV12 — par où elle a été RÉSOLUE).
    # Défaut `manuel` : tous les tickets existants (saisis au back-office)
    # gardent exactement leur sémantique actuelle. Posé côté serveur par le
    # producteur (handler e-mail entrant, portail public, webhook WhatsApp),
    # jamais lu du corps d'une requête back-office.
    class CanalOuverture(models.TextChoices):
        MANUEL = 'manuel', 'Manuel (back-office)'
        EMAIL = 'email', 'E-mail'
        PORTAIL = 'portail', 'Portail client'
        # NTSRV3 — canal SAV uniquement (webhook WhatsApp Business entrant,
        # gated par clé). Ne remplace PAS le WhatsApp manuel wa.me utilisé
        # pour les devis/factures.
        WHATSAPP = 'whatsapp', 'WhatsApp'
        # NTSRV5 — demande arrivée par TÉLÉPHONE. Trace manuelle structurée :
        # aucune intégration PBX dans ce lot (elle exigerait un fournisseur
        # tiers — GATED).
        TELEPHONE = 'telephone', 'Téléphone'

    canal_ouverture = models.CharField(
        max_length=12, choices=CanalOuverture.choices,
        default=CanalOuverture.MANUEL,
        verbose_name="Canal d'ouverture",
        help_text="Par quel canal la demande est arrivée (manuel, e-mail, "
                  "portail client…).",
    )

    class Meta:
        verbose_name = 'Ticket SAV'
        verbose_name_plural = 'Tickets SAV'
        ordering = ['-date_creation']
        unique_together = [('company', 'reference')]
        indexes = [
            index_fts('sav_ticket_fts_gin'),  # NTPLT32 — plein-texte (GIN)
            index_fts_attente('sav_ticket_fts_null'),  # NTPLT33 — lignes non indexées
            models.Index(fields=['company', 'statut']),
            models.Index(fields=['company', 'sla_breach']),
        ]

    def __str__(self):
        return self.reference

    @property
    def date_reference_couverture(self):
        """ASAV4 (D-ASAV-6) — date à laquelle se juge la couverture d'un
        ticket (garantie ET contrat) : la date d'ouverture, à défaut la date
        de création, à défaut aujourd'hui (ticket pas encore enregistré)."""
        if self.date_ouverture:
            return self.date_ouverture
        if self.date_creation:
            return timezone.localtime(self.date_creation).date()
        return timezone.localdate()

    @property
    def sous_garantie_calcule(self):
        """Garantie effective du ticket.

        Si un équipement est lié et porte une date de fin de garantie, on
        compare à aujourd'hui ('oui'/'non'). Sinon, la valeur manuelle stockée
        ('oui'/'non'/'a_determiner') fait foi.

        XSAV13 — la comparaison utilise ``date_fin_garantie_effective``
        (MAX entre la garantie légale de conformité loi 31-08 et la garantie
        commerciale constructeur) : un équipement de 8 mois sans garantie
        constructeur reste sous garantie (légale, impérative)."""
        eq = self.equipement
        if eq is not None and eq.date_fin_garantie_effective:
            # ASAV4 (D-ASAV-6) — jugée à l'OUVERTURE du ticket, jamais au jour
            # de la lecture ou de la facturation.
            today = self.date_reference_couverture
            return (self.SousGarantie.OUI
                    if today < eq.date_fin_garantie_effective
                    else self.SousGarantie.NON)
        return self.sous_garantie

    def couverture_calculee(self, *, contrat_cache=None, registre_cache=None,
                            droits_cache=None):
        """XCTR4 — Propose une couverture (garantie / contrat / facturable)
        SANS écraser une valeur déjà posée manuellement.

        Ordre : garantie (si `sous_garantie_calcule=OUI`) → contrat (si un
        contrat de maintenance actif du client couvre l'équipement lié — ou
        n'a pas de registre — ET que son quota XCTR3 n'est pas épuisé pour ce
        type de ticket) → facturable sinon.

        ``contrat_cache`` (optionnel) — dict ``{client_id: ContratMaintenance
        | None}`` fourni par l'appelant (YOPSB13 : ``TicketSerializer``, qui
        le partage entre tous les tickets d'une même page) pour éviter une
        requête ``ContratMaintenance`` PAR TICKET quand plusieurs tickets de
        la liste partagent le même client — N+1 réel sur la liste SAV.
        ``None`` (défaut) préserve le comportement d'origine (requête directe)
        pour tout appel hors contexte de liste (fiche détail unique, etc.)."""
        if self.sous_garantie_calcule == self.SousGarantie.OUI:
            return self.Couverture.GARANTIE
        ref = self.date_reference_couverture
        if contrat_cache is not None:
            cle = (self.client_id, ref)
            if cle not in contrat_cache:
                contrat_cache[cle] = self._contrat_couvrant(ref)
            contrat = contrat_cache[cle]
        else:
            contrat = self._contrat_couvrant(ref)
        if contrat is not None and contrat.couvre_equipement(
                self.equipement, cache=registre_cache):
            from .droits_contrat import droits_restants
            annee = ref.year
            droits = droits_restants(contrat, annee, ticket=self, cache=droits_cache,
                                     registre_cache=registre_cache)  # ASAV122
            if self.type == self.Type.PREVENTIF:
                restant = droits['visites_restantes']
            else:
                restant = droits['deplacements_restants']
            if restant is None or restant > 0:
                return self.Couverture.CONTRAT
        if self.garantie_chantier_a_confirmer:
            return self.Couverture.A_DETERMINER
        return self.Couverture.FACTURABLE

    @property
    def garantie_chantier_a_confirmer(self):
        """ASAV11 (D-ASAV-2) — ticket SANS équipement daté dont le chantier
        est encore dans une garantie (légale : réception + 12 mois ; ou de
        pose : ``garantie_installation_mois``) à la date d'ouverture : la
        garantie est « à confirmer », jamais facturée d'office. Une valeur
        ``sous_garantie`` posée à la main, ou un équipement daté, prime."""
        eq = self.equipement
        if eq is not None and eq.date_fin_garantie_effective:
            return False
        if self.sous_garantie != self.SousGarantie.A_DETERMINER:
            return False
        chantier = self.installation
        reception = getattr(chantier, 'date_reception', None)
        if reception is None:  # ACSV50 — en pose ou posé, pas encore réceptionné
            statut = getattr(chantier, 'statut', None)
            return getattr(chantier, 'LEGACY_STATUT_MAP', {}).get(statut, statut) in ('en_cours', 'installe')
        fin = add_months(reception, Equipement.GARANTIE_LEGALE_MOIS)
        pose = getattr(chantier, 'garantie_installation_mois', None)
        if pose:
            fin = max(fin, add_months(reception, pose))
        return self.date_reference_couverture < fin

    def _contrat_couvrant(self, today=None):
        """AUD502 — contrat de maintenance du client qui COUVRE réellement à
        la date de référence (ASAV4 : l'ouverture du ticket ; défaut : jour) : le plus récent parmi les contrats
        actifs ET non expirés au-delà de la grâce (``ContratMaintenance.est_actif``).

        Avant AUD502, seul le drapeau ``actif`` était testé : un contrat mort
        depuis des mois (``duree_mois`` échu) continuait d'être sélectionné et
        le ticket sortait « couvert », donc facturé 0 DH. L'expiration se
        calcule en Python (date_debut + duree_mois) : on ordonne comme avant
        (le plus récemment créé gagne) et on retient le premier encore
        valide. Un contrat sans ``duree_mois`` n'expire jamais — comportement
        historique intégralement préservé."""
        today = today or timezone.localdate()
        for contrat in (ContratMaintenance.objects
                        .filter(client_id=self.client_id, actif=True)
                        .order_by('-date_creation')):
            if contrat.est_actif(today):
                return contrat
        return None

    def canal_resolution_propose(self):
        """YSERV2 — Propose ``sur_site`` si ≥1 intervention liée à ce ticket
        est TERMINEE/VALIDEE, sinon ``a_distance`` (aucun déplacement tracé).
        Purement une PROPOSITION : n'écrase jamais ``canal_resolution`` déjà
        posé explicitement (l'appelant décide s'il applique la valeur).

        N+1 réel corrigé (YOPSB13) : ``self.interventions.filter(...)``
        construit un NOUVEAU queryset qui ignore le cache
        ``prefetch_related('interventions')`` de ``TicketViewSet.queryset``
        — une requête par ticket sur la liste. Quand le prefetch est présent,
        on filtre en Python sur le cache déjà chargé ; sinon (objet chargé
        hors de la vue liste), on retombe sur le filtre DB d'origine."""
        termines = ('terminee', 'validee')
        if 'interventions' in getattr(self, '_prefetched_objects_cache', {}):
            a_un_terminee = any(
                i.statut in termines for i in self.interventions.all())
        else:
            a_un_terminee = self.interventions.filter(
                statut__in=termines).exists()
        return (self.CanalResolution.SUR_SITE if a_un_terminee
                else self.CanalResolution.A_DISTANCE)

    def recompute_sla_breach(self):
        """Recalcule sla_breach : True si sla_due_at dépassé + ticket ouvert.

        XSAV5 — l'échéance affichée (donc le calcul de dépassement) ignore le
        temps déjà passé en pause « en attente client » : on décale la
        comparaison de ``jours_pause`` jours (+ la pause EN COURS, si active,
        comptée jusqu'à aujourd'hui). Un ticket qui n'a jamais été mis en
        pause (jours_pause=0, en_attente_client=False) est comparé tel quel —
        byte-identique au comportement d'avant XSAV5.
        """
        if not self.sla_due_at:
            self.sla_breach = False
            return
        if self.statut not in self.OPEN_STATUTS or self.annule:
            self.sla_breach = False
            return
        if self.sla_echeance_at:
            # ASAV21 — SLA en heures : comparé à MAINTENANT, pas au lendemain.
            self.sla_breach = timezone.now() > self.sla_echeance_at_effectif()
            return
        today = timezone.localdate()
        due = self.sla_due_at_effectif(today=today)
        self.sla_breach = today > due

    def sla_echeance_at_effectif(self, today=None):
        """ASAV21 — échéance HORODATÉE décalée des pauses (jours entiers
        convertis en durée), ou None sans échéance horodatée."""
        if not self.sla_echeance_at:
            return None
        total_pause = self.jours_pause + self._pause_en_cours_jours(today=today)
        return self.sla_echeance_at + timezone.timedelta(days=total_pause)

    def _pause_en_cours_jours(self, today=None):
        """XSAV5 — jours déjà écoulés dans la pause EN COURS (0 si aucune)."""
        if not self.en_attente_client or not self.attente_depuis:
            return 0
        today = today or timezone.localdate()
        if self._sla_jours_ouvres():
            # ASAV16/ASOC105 — sous ``sla_jours_ouvres`` la pause compte les
            # jours OUVRÉS écoulés du calendrier de la SOCIÉTÉ (même calendrier
            # que ``ajouter_jours_ouvres`` de ``sla_due_at_effectif``).
            from apps.notifications.calendar_utils import jours_ouvres_entre
            veille = today - timezone.timedelta(days=1)  # bornes vides → 0
            return len(jours_ouvres_entre(
                self.company, self.attente_depuis, veille))
        return max(0, (today - self.attente_depuis).days)

    def _sla_jours_ouvres(self):
        """ASAV16 — le réglage société « SLA en jours ouvrés » est-il actif ?"""
        return bool(SavSlaSettings.get(self.company).sla_jours_ouvres)

    def sla_due_at_effectif(self, today=None):
        """XSAV5 — échéance SLA décalée du temps déjà passé en pause.

        ``sla_due_at`` reste la valeur brute posée à la création (jamais
        réécrite) ; cette méthode ajoute ``jours_pause`` (pauses déjà closes)
        + la pause en cours (si active) pour obtenir l'échéance EFFECTIVE.
        Sans jamais avoir été mis en pause, renvoie ``sla_due_at`` inchangé.
        """
        if not self.sla_due_at:
            return self.sla_due_at
        total_pause = self.jours_pause + self._pause_en_cours_jours(today=today)
        if total_pause <= 0:
            return self.sla_due_at
        if self._sla_jours_ouvres():  # ASOC80 — calendrier de la société
            from apps.notifications.calendar_utils import ajouter_jours_ouvres
            return ajouter_jours_ouvres(self.sla_due_at, total_pause, self.company)
        return self.sla_due_at + timezone.timedelta(days=total_pause)

    def mettre_en_attente_client(self, today=None):
        """XSAV5 — démarre la pause « en attente client » (idempotent)."""
        if self.en_attente_client:
            return
        self.en_attente_client = True
        self.attente_depuis = today or timezone.localdate()

    def reprendre_apres_attente(self, today=None):
        """XSAV5 — clôt la pause en cours et cumule sa durée dans
        ``jours_pause`` (idempotent : sans pause active, ne fait rien)."""
        if not self.en_attente_client:
            return
        self.jours_pause += self._pause_en_cours_jours(today=today)
        self.en_attente_client = False
        self.attente_depuis = None

    def ensure_share_token(self):
        """FG86 — Génère (lazily) et renvoie le jeton de partage public.

        Idempotent : si le jeton existe déjà, le retourne tel quel sans écriture.
        Si le jeton est absent, génère un secrets.token_urlsafe(32) (43 chars URL-safe),
        l'enregistre avec update_fields pour ne pas déclencher auto_now sur d'autres
        champs, et le renvoie.  La collision est théoriquement possible mais
        négligeable (espace de 2^192).
        """
        if self.share_token:
            return self.share_token
        token = secrets.token_urlsafe(32)
        self.share_token = token
        self.save(update_fields=['share_token'])
        return self.share_token


# ── FG82 — Checklist par ticket ───────────────────────────────────────────────

class TicketChecklistItem(models.Model):
    """Item de checklist de maintenance coché sur un ticket (FG82).

    Rendu dans le PDF de rapport d'intervention (maintenance). Miroir de
    l'Item du template, mais copié au niveau du ticket pour historisation."""
    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='ticket_checklist_items')
    ticket = models.ForeignKey(
        Ticket,
        on_delete=models.CASCADE,  # on_delete: étape/élément de Ticket — n'existe pas sans lui
        related_name='checklist_items')
    # Clé de l'étape (depuis le template, pour identification stable).
    cle = models.CharField(max_length=60)
    libelle = models.CharField(max_length=180)
    ordre = models.PositiveIntegerField(default=0)
    coche = models.BooleanField(default=False)
    note = models.TextField(blank=True, default='')
    coche_par = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='+')
    date_coche = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['ordre', 'cle']
        unique_together = [('ticket', 'cle')]
        verbose_name = 'Item checklist ticket'
        verbose_name_plural = 'Items checklist ticket'

    def __str__(self):
        return f'{self.libelle} (ticket {self.ticket_id})'


class TicketActivity(models.Model):
    """Historique « chatter » d'un ticket — même modèle que LeadActivity /
    InstallationActivity. Entrées automatiques (création + changements de
    champs suivis, dont le statut) et notes manuelles. Utilisateur et société
    posés côté serveur, jamais lus du corps de la requête."""
    class Kind(models.TextChoices):
        CREATION = 'creation', 'Création'
        MODIFICATION = 'modification', 'Modification'
        NOTE = 'note', 'Note'
        # NTSRV1 — un e-mail entrant/sortant rattaché au ticket est une
        # interaction typée, pas une note libre (même patron que
        # `crm.LeadActivity.Kind.EMAIL`).
        EMAIL = 'email', 'E-mail'
        # NTSRV3 — message WhatsApp entrant (canal SAV), même raison d'être.
        WHATSAPP = 'whatsapp', 'WhatsApp'
        # NTSRV5 — appel téléphonique loggé à la main (durée + issue).
        APPEL = 'appel', 'Appel'

    # NTSRV5 — issues d'un appel SAV. MÊME liste que
    # `crm.LeadActivity.OUTCOMES` (FG30) : recopiée à l'identique plutôt
    # qu'importée — `apps.sav.models` n'importe JAMAIS `apps.crm.models`
    # (contrat import-linter `core-domain-models-decoupled`). Toute évolution
    # de la liste CRM doit être répercutée ici volontairement.
    OUTCOMES = [
        ('', '—'),
        ('joint', 'Joint'),
        ('non_joint', 'Non joint'),
        ('rappel', 'À rappeler'),
        ('refuse', 'Refus'),
        ('interesse', 'Intéressé'),
    ]

    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='ticket_activities',
    )
    ticket = models.ForeignKey(
        Ticket,
        on_delete=models.CASCADE,  # on_delete: historique/chatter de Ticket — suit son objet
        related_name='activites')
    kind = models.CharField(max_length=15, choices=Kind.choices)
    field = models.CharField(max_length=100, blank=True, null=True)
    field_label = models.CharField(max_length=150, blank=True, null=True)
    old_value = models.TextField(blank=True, null=True)
    new_value = models.TextField(blank=True, null=True)
    body = models.TextField(blank=True, null=True)
    # ── NTSRV5 — trace structurée d'un appel SAV (jamais un PBX réel) ───────
    outcome = models.CharField(
        max_length=20, blank=True, default='', choices=OUTCOMES,
        verbose_name="Résultat de l'interaction")
    duree_minutes = models.PositiveIntegerField(
        null=True, blank=True, verbose_name='Durée (minutes)')
    # ── NTPRT12 — visibilité CLIENT d'une entrée du chatter ─────────────────
    # Le chatter d'un ticket est INTERNE par construction : `visible_client`
    # est donc à False par défaut, et TOUTE entrée existante (note technicien,
    # journal de changement, e-mail, WhatsApp, appel) reste invisible du
    # portail. Seule une note explicitement marquée visible client remonte
    # dans le fil de commentaires de « Mes tickets SAV » — jamais par défaut,
    # jamais par déduction sur le `kind`.
    visible_client = models.BooleanField(
        default=False, verbose_name='Visible par le client',
        help_text='Quand actif, cette entrée apparaît dans le fil du portail '
                  'client. Défaut : entrée INTERNE, jamais exposée.')
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='ticket_activities')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Activité ticket'
        verbose_name_plural = 'Activités ticket'
        ordering = ['-created_at']
        indexes = [models.Index(fields=['ticket', '-created_at'])]

    def __str__(self):
        return f"{self.ticket_id} {self.kind} {self.field or ''}".strip()


# ── ZSAV3 — Activités planifiées à échéance sur le ticket ─────────────────────

class TicketActiviteAFaire(models.Model):
    """ZSAV3 — Activité FUTURE datée sur un ticket (appel/email/visite/
    rappel), distincte du chatter `TicketActivity` qui ne journalise que le
    PASSÉ. Odoo « Schedule Activity »."""
    class Type(models.TextChoices):
        APPEL = 'appel', 'Appel'
        EMAIL = 'email', 'Email'
        VISITE = 'visite', 'Visite'
        RAPPEL = 'rappel', 'Rappel'

    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='ticket_activites_a_faire')
    ticket = models.ForeignKey(
        'sav.Ticket',
        on_delete=models.CASCADE,  # on_delete: historique/chatter de Ticket — suit son objet
        related_name='activites_a_faire')
    type = models.CharField(max_length=10, choices=Type.choices)
    titre = models.CharField(max_length=200)
    echeance = models.DateField()
    assigne = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='ticket_activites_a_faire')
    fait = models.BooleanField(default=False)
    fait_le = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='ticket_activites_a_faire_creees')
    date_creation = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Activité à faire (ticket)'
        verbose_name_plural = 'Activités à faire (ticket)'
        ordering = ['echeance', '-date_creation']
        indexes = [
            models.Index(
                fields=['company', 'echeance'],
                name='sav_taf_company_echeance_idx'),
            models.Index(
                fields=['ticket', 'fait'],
                name='sav_taf_ticket_fait_idx'),
        ]

    def __str__(self):
        return f'{self.get_type_display()} — {self.titre} ({self.echeance})'

    @property
    def en_retard(self):
        """True si l'échéance est dépassée et l'activité pas encore faite."""
        return not self.fait and self.echeance < timezone.localdate()


# ── ZSAV9 — Suiveurs de ticket (followers) ────────────────────────────────────

class TicketFollower(models.Model):
    """ZSAV9 — Abonnement d'un utilisateur aux notifications d'un ticket, EN
    PLUS du technicien assigné. Toute note chatter/transition notifie les
    suiveurs (via `notify()`, mute-aware)."""
    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='ticket_followers')
    ticket = models.ForeignKey(
        'sav.Ticket',
        on_delete=models.CASCADE,  # on_delete: TicketFollower est le détail de Ticket — n'existe pas sans lui
        related_name='followers')
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,  # on_delete: donnée personnelle de l'utilisateur — sans objet sans lui
        related_name='tickets_suivis')
    date_creation = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Suiveur de ticket'
        verbose_name_plural = 'Suiveurs de ticket'
        unique_together = [('ticket', 'user')]
        indexes = [
            models.Index(fields=['company', 'ticket'],
                         name='sav_follower_company_tkt_idx'),
        ]

    def __str__(self):
        return f'{self.user_id} suit {self.ticket_id}'


# ── FG83 — Réclamation garantie fournisseur (RMA) ─────────────────────────────

class WarrantyClaim(ChampsReclamationDecisions, models.Model):
    """Réclamation garantie fournisseur (flux RMA) pour un équipement défaillant
    sous garantie (FG83).

    Permet de tracer les échanges avec le fournisseur (Huawei / VEICHI /
    fabricant panneaux) depuis le signalement jusqu'à la résolution
    (remplacement ou avoir). Le fournisseur est lu via stock.selectors (jamais
    un import direct du modèle stock).
    """
    class Statut(models.TextChoices):
        OUVERT = 'ouvert', 'Ouvert'
        ENVOYE = 'envoye', 'Envoyé au fournisseur'
        EN_ATTENTE = 'en_attente', 'En attente de retour'
        RESOLU = 'resolu', 'Résolu'
        REFUSE = 'refuse', 'Refusé'

    class Resolution(models.TextChoices):
        REMPLACEMENT = 'remplacement', 'Remplacement'
        AVOIR = 'avoir', 'Avoir'
        REPARATION = 'reparation', 'Réparation'
        REFUSE = 'refuse', 'Refusé'

    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='warranty_claims')
    equipement = models.ForeignKey(
        Equipement, on_delete=models.PROTECT, related_name='warranty_claims')
    ticket = models.ForeignKey(
        Ticket, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='warranty_claims')
    # Fournisseur — référence par ID (stock.Fournisseur) lu via selectors.
    # Stocké comme IntegerField pour ne pas importer le modèle stock.
    fournisseur_id_ext = models.IntegerField(
        null=True, blank=True,
        help_text='ID du fournisseur stock (sav.selectors.get_fournisseur).')
    fournisseur_nom_cache = models.CharField(
        max_length=120, blank=True, default='',
        help_text='Nom du fournisseur mis en cache (dénormalisation lecture).')
    statut = models.CharField(
        max_length=15, choices=Statut.choices, default=Statut.OUVERT)
    # Référence RMA attribuée par le fournisseur.
    rma_ref = models.CharField(max_length=80, blank=True, default='')
    date_signalement = models.DateField(null=True, blank=True)
    date_envoi_fournisseur = models.DateField(null=True, blank=True)
    date_resolution = models.DateField(null=True, blank=True)
    resolution = models.CharField(
        max_length=15, choices=Resolution.choices, blank=True, default='')
    # Coût récupéré (avoir ou remplacement valorisé). Interne — jamais client.
    cout_recupere = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True)
    description = models.TextField(blank=True, default='')
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='+')
    date_creation = models.DateTimeField(auto_now_add=True)
    date_modification = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Réclamation garantie fournisseur'
        verbose_name_plural = 'Réclamations garantie fournisseur'
        ordering = ['-date_creation']
        indexes = [
            models.Index(fields=['company', 'statut']),
            models.Index(fields=['company', 'equipement']),
        ]

    def __str__(self):
        return f'RMA #{self.pk} — {self.equipement_id} ({self.statut})'


# ── FG87 — Base de connaissances SAV ─────────────────────────────────────────

class KbArticle(models.Model):
    """Article de la base de connaissances SAV (FG87).

    Les résolutions d'intervention évaporent comme du texte libre dans le
    chatter. KbArticle capitalise les playbooks de résolution : codes erreur
    onduleur, pannes de strings, problèmes terrain récurrents.

    Cherchable par texte libre + filtrable par produit/catégorie (aide à
    trouver le bon article depuis un ticket lié à un équipement précis).
    Aucun prix d'achat ni information sensible n'y figure.
    """
    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='kb_articles')
    titre = models.CharField(max_length=200)
    corps = models.TextField()
    # Tags libres (liste JSON) — ex. ["onduleur", "E07", "Huawei"].
    tags = models.JSONField(default=list, blank=True)
    # Produit optionnel (lien vers le catalogue pour filtrage depuis ticket).
    produit = models.ForeignKey(
        'stock.Produit', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='kb_articles')
    # Catégorie libre (ex. "Onduleur", "Câblage", "Pompage").
    categorie = models.CharField(max_length=80, blank=True, default='')
    actif = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='+')
    date_creation = models.DateTimeField(auto_now_add=True)
    date_modification = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Article KB SAV'
        verbose_name_plural = 'Articles KB SAV'
        ordering = ['-date_modification']
        indexes = [
            models.Index(fields=['company', 'actif']),
            models.Index(fields=['company', 'produit']),
        ]

    def __str__(self):
        return self.titre


class ContratMaintenance(models.Model):
    """T16 — contrat de maintenance préventive (abonnement de visites).

    Rattaché à un client (et optionnellement un chantier). La prochaine visite
    et le caractère « dû » sont calculés À LA LECTURE (pas de planificateur,
    cohérent avec l'expiration des devis T7). Quand une visite est due, un
    ticket SAV préventif est généré (idempotent) via le service dédié.
    """
    class Periodicite(models.TextChoices):
        MENSUEL = 'mensuel', 'Mensuel'
        TRIMESTRIEL = 'trimestriel', 'Trimestriel'
        SEMESTRIEL = 'semestriel', 'Semestriel'
        ANNUEL = 'annuel', 'Annuel'

    # Nombre de mois entre deux visites, par périodicité.
    MONTHS = {'mensuel': 1, 'trimestriel': 3, 'semestriel': 6, 'annuel': 12}

    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='contrats_maintenance')
    client = models.ForeignKey(
        'crm.Client', on_delete=models.PROTECT,
        related_name='contrats_maintenance')
    installation = models.ForeignKey(
        'installations.Installation', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='contrats_maintenance')
    periodicite = models.CharField(
        max_length=15, choices=Periodicite.choices,
        default=Periodicite.ANNUEL)
    date_debut = models.DateField()
    # Date de la dernière visite générée — avance à chaque génération.
    derniere_visite = models.DateField(null=True, blank=True)
    prix = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    actif = models.BooleanField(default=True)
    notes = models.TextField(blank=True, null=True)
    # N47 — durée du contrat (mois) + date de renouvellement explicite. Additif,
    # tout optionnel : NULL = comportement actuel (contrat sans échéance fixée).
    duree_mois = models.PositiveIntegerField(null=True, blank=True)
    date_renouvellement = models.DateField(null=True, blank=True)
    # ── Facturation récurrente (FG40) — additif, tout optionnel ──
    # `facturation_active` = False → le contrat génère des visites mais aucune
    # facture (comportement historique préservé — default False).
    # `derniere_facturation` = date du dernier cycle de facturation réussi.
    facturation_active = models.BooleanField(
        default=False,
        verbose_name='Facturation récurrente active',
        help_text='Si activé, `facturer` produit une Facture à chaque période.',
    )
    derniere_facturation = models.DateField(
        null=True, blank=True,
        verbose_name='Dernière facturation',
        help_text='Date du dernier cycle de facturation émis. Null = jamais facturé.',
    )
    # ── XSAV7 — SLA différencié par contrat (override optionnel) ────────────
    # NULL = pas d'override : le ticket retombe sur sla_par_priorite puis les
    # défauts société (comportement actuel inchangé). Un contrat premium peut
    # poser des délais plus stricts que le SLA société standard. On NE crée
    # PAS un second référentiel parallèle à `contrats.EngagementSLA` (qui
    # exprime un taux cible %, pas des délais en jours) — ce sont des overrides
    # simples, au même format que `SavSlaSettings`.
    sla_response_days = models.PositiveIntegerField(
        null=True, blank=True,
        verbose_name='SLA — délai de première réponse (jours, override)',
        help_text='Vide = pas de override contrat (SLA société standard).',
    )
    sla_resolution_days = models.PositiveIntegerField(
        null=True, blank=True,
        verbose_name='SLA — délai de résolution (jours, override)',
        help_text='Vide = pas de override contrat (SLA société standard).',
    )
    # ── XCTR2 — Registre des équipements couverts par le contrat ────────────
    # M2M additif (jamais posé jusqu'ici malgré la mention FG40) : liste les
    # équipements du parc couverts PAR ce contrat. Vide = comportement actuel
    # (aucune notion de couverture matérielle — un contrat « couvre » alors
    # tout le client, sans liste explicite).
    equipements = models.ManyToManyField(
        'sav.Equipement', blank=True, related_name='contrats_maintenance',
        verbose_name='Équipements couverts',
        help_text='Équipements du parc couverts par ce contrat (optionnel).',
    )
    # ── XCTR3 — Droits inclus (entitlements) du contrat ─────────────────────
    # Tous optionnels : NULL = illimité/indéfini (comportement actuel — aucun
    # contrat existant ne voit apparaître un quota qu'il n'avait pas).
    visites_incluses_an = models.PositiveIntegerField(
        null=True, blank=True,
        verbose_name='Visites incluses / an',
        help_text='Nombre de visites (tickets PREVENTIF) incluses par année '
                  'civile. Vide = illimité.',
    )
    deplacements_inclus_an = models.PositiveIntegerField(
        null=True, blank=True,
        verbose_name='Déplacements inclus / an',
        help_text='Nombre de déplacements (tickets CORRECTIF) inclus par '
                  'année civile. Vide = illimité.',
    )
    pieces_couvertes_pct = models.PositiveSmallIntegerField(
        null=True, blank=True,
        verbose_name='Pièces couvertes (%)',
        help_text='Pourcentage (0–100) du coût des pièces couvert par le '
                  'contrat. Vide = indéfini.',
    )
    date_creation = models.DateTimeField(auto_now_add=True)

    # ── XCTR16 — Facturation à l'usage depuis le monitoring ─────────────────
    # Tous optionnels : NULL/vide = comportement actuel inchangé (aucune ligne
    # d'usage sur un contrat qui ne renseigne pas ``tarif_usage``).
    class UniteUsage(models.TextChoices):
        KWH = 'kwh', 'kWh'
        M3 = 'm3', 'm³'

    tarif_usage = models.DecimalField(
        max_digits=10, decimal_places=4, null=True, blank=True,
        verbose_name='Tarif à l\'usage (MAD/unité)',
        help_text='Vide = pas de facturation à l\'usage (comportement actuel).')
    franchise_incluse = models.DecimalField(
        max_digits=12, decimal_places=2, null=True, blank=True,
        verbose_name='Franchise incluse (unités/période)',
        help_text='Quantité incluse par période avant facturation (0 si vide).')
    unite_usage = models.CharField(
        max_length=5, choices=UniteUsage.choices, null=True, blank=True,
        verbose_name='Unité d\'usage',
        help_text='kWh (monitoring PV) ou m³ (pompage). Vide = pas d\'usage.')

    # ── CIQ640 (Groupe CIQ, D-CIQ-12) — contrat O&M C&I ─────────────────────
    # Délai d'intervention ENGAGÉ en heures (repris du réglage société
    # ``delai_intervention_suivi_heures``, CIQ622) : NULL = non engagé. Jamais
    # un chiffre par défaut (contrat partagé ``contract_samples/contrat_om.json``).
    delai_intervention_heures = models.PositiveIntegerField(
        null=True, blank=True,
        verbose_name="Délai d'intervention (heures)",
        help_text='Vide = non engagé.')
    # Origine du contrat O&M : le devis accepté et sa ligne O&M (identifiants
    # simples, aucune FK cross-app — la création passe par l'évènement
    # ``devis_accepted``). NULL = contrat saisi à la main ou XCTR1.
    origine_devis_id = models.PositiveIntegerField(null=True, blank=True)
    origine_ligne_om_id = models.PositiveIntegerField(null=True, blank=True)

    class Meta:
        ordering = ['-date_creation']
        verbose_name = 'Contrat de maintenance'
        verbose_name_plural = 'Contrats de maintenance'

    def __str__(self):
        return f'Contrat #{self.pk} — {self.client_id}'

    @classmethod
    def actif_pour_client(cls, client):
        """XSAV7 — Contrat de maintenance ACTIF du client portant un override
        SLA, s'il en existe un. Renvoie None sinon (comportement actuel).

        Premier match gagne : le contrat le plus RÉCEMMENT créé parmi les
        actifs qui posent au moins un override (``sla_response_days`` ou
        ``sla_resolution_days`` non NULL)."""
        if client is None:
            return None
        # ASAV26 — « actif » = ``est_actif(date)`` (expiration + grâce), comme
        # la couverture : un contrat échu n'impose plus son SLA.
        for contrat in (cls.objects
                        .filter(client=client, actif=True)
                        .exclude(sla_response_days__isnull=True,
                                 sla_resolution_days__isnull=True)
                        .order_by('-date_creation')):
            if contrat.est_actif():
                return contrat
        return None

    @classmethod
    def valide_pour_client(cls, client_id, today=None):
        """ASAV26 — contrat le plus récent du client qui COUVRE encore
        (drapeau ``actif`` ET ``est_actif`` : expiration + grâce), sans
        condition d'override SLA. None sinon."""
        if not client_id:
            return None
        for contrat in (cls.objects
                        .filter(client_id=client_id, actif=True)
                        .order_by('-date_creation')):
            if contrat.est_actif(today):
                return contrat
        return None

    def prochaine_visite(self):
        """Date de la prochaine visite (dernière visite ou début + période).

        DC19 — la date calculée est reportée au prochain JOUR OUVRÉ de la
        société (week-end/férié → jour ouvré suivant) via le référentiel
        calendrier partagé : une visite de maintenance n'est jamais planifiée
        un jour non ouvré. Repli silencieux sur la date brute si le calendrier
        est indisponible.
        """
        base = self.derniere_visite or self.date_debut
        m = self.MONTHS.get(self.periodicite, 12)
        # Avance de m mois sans dépendance externe (jour recadré sur 28 ;
        # une base en fin de calendrier est recadrée sur ``date.max``).
        cible = add_months(base.replace(day=min(base.day, 28)), m)
        try:
            from apps.notifications.calendar_utils import prochain_jour_ouvre
            return prochain_jour_ouvre(cible, self.company)
        except ImportError:  # calendrier absent → date brute
            return cible

    # ── AUD502 / décision fondateur D13 (03/09/2026) — expiration réelle ────
    # `duree_mois` était un champ MORT (lu nulle part hors serializer/PDF) :
    # un contrat de maintenance n'expirait donc jamais — visites préventives
    # générées à vie et tickets facturés 0 DH « couvert » sur un contrat mort
    # depuis des mois. D13 : échéance = date_debut + duree_mois, avec une
    # GRÂCE de 30 jours (le renouvellement se signe souvent en retard) pendant
    # laquelle la couverture reste acquise ; au-delà, le ticket redevient
    # FACTURABLE et plus aucune visite n'est générée.
    # `duree_mois` vide = contrat sans échéance = comportement historique
    # intégralement préservé (aucune régression sur les contrats existants).
    GRACE_EXPIRATION_JOURS = 30

    def date_expiration(self):
        """AUD502/D13 — date d'échéance du contrat (date_debut + duree_mois).

        None si ``duree_mois`` (ou ``date_debut``) n'est pas renseigné :
        contrat sans échéance, jamais expiré."""
        if not self.duree_mois or not self.date_debut:
            return None
        return add_months(self.date_debut, int(self.duree_mois))

    def date_fin_grace(self):
        """AUD502/D13 — dernier jour de couverture (échéance + 30 jours)."""
        expiration = self.date_expiration()
        if expiration is None:
            return None
        try:
            return expiration + timezone.timedelta(
                days=self.GRACE_EXPIRATION_JOURS)
        except OverflowError:  # échéance recadrée sur date.max
            return expiration

    def est_expire(self, today=None):
        """True dès que l'échéance est dépassée (grâce NON comprise)."""
        expiration = self.date_expiration()
        if expiration is None:
            return False
        return (today or timezone.localdate()) > expiration

    def en_periode_grace(self, today=None):
        """True pendant les 30 jours de grâce qui suivent l'échéance : le
        contrat couvre encore, mais il doit être renouvelé (alerte)."""
        fin = self.date_fin_grace()
        if fin is None:
            return False
        return self.est_expire(today=today) and (
            today or timezone.localdate()) <= fin

    def est_actif(self, today=None):
        """AUD502/D13 — LE test de couverture central : le contrat est-il
        actif ET encore dans sa fenêtre de validité (grâce comprise) ?

        C'est cette méthode — et non le simple drapeau ``actif`` — que doivent
        interroger la génération de visites, le calcul de couverture d'un
        ticket et la facturation récurrente."""
        if not self.actif:
            return False
        ref = today or timezone.localdate()
        if self.date_debut and self.date_debut > ref:  # ASAV105 — pas avant son début
            return False
        fin = self.date_fin_grace()
        if fin is None:
            return True
        return ref <= fin

    def a_renouveler(self, today=None):
        """AUD502 — le contrat doit être renouvelé : soit la date de
        renouvellement explicite est atteinte (comportement historique
        ``renouvellement_du``), soit l'échéance duree_mois est dépassée
        (période de grâce comprise — c'est exactement la fenêtre pendant
        laquelle le renouvellement est encore rattrapable)."""
        return bool(self.renouvellement_du(today=today)
                    or (self.actif and self.est_expire(today=today)))

    def is_due(self, today=None):
        # Bucket « aujourd'hui » sur le fuseau de l'app (Africa/Casablanca) :
        # un date.today() naïf (UTC) décalait le « dû » d'un jour à minuit.
        # AUD502 — plus aucune visite générée après l'échéance + grâce.
        return self.est_actif(today) and (
            today or timezone.localdate()) >= self.prochaine_visite()

    def renouvellement_du(self, today=None):
        """True si la date de renouvellement est atteinte (contrat à renouveler)."""
        if not self.date_renouvellement:
            return False
        return self.actif and (
            today or timezone.localdate()) >= self.date_renouvellement

    def prochaine_facturation(self):
        """Date du prochain cycle de facturation (FG40).

        Basé sur `derniere_facturation` (si posé) ou `date_debut`.
        Utilise la même périodicité MONTHS que les visites.
        """
        base = self.derniere_facturation or self.date_debut
        m = self.MONTHS.get(self.periodicite, 12)
        return add_months(base.replace(day=min(base.day, 28)), m)

    def facturation_due(self, today=None):
        """True si la facturation récurrente est due aujourd'hui ou passée.

        AUD502 — un contrat expiré au-delà de la grâce n'est plus facturé :
        ``est_actif`` remplace le simple drapeau ``actif``."""
        if not self.facturation_active or not self.est_actif(today):
            return False
        return (today or timezone.localdate()) >= self.prochaine_facturation()

    def couvre_equipement(self, equipement, cache=None):
        """XCTR2 — True si `equipement` fait partie du registre couvert par ce
        contrat. Un contrat SANS équipement enregistré (M2M vide) est
        considéré comme couvrant tout le client (comportement historique,
        aucune régression pour les contrats existants sans registre posé).

        APRF31 — ``cache`` (``{contrat_id: (a_registre, {ids})}`` partagé par
        la liste) : le registre est lu UNE fois par contrat et par page."""
        if equipement is None:
            return True
        if cache is not None:
            if self.pk not in cache:
                ids = set(self.equipements.values_list('pk', flat=True))
                cache[self.pk] = (bool(ids), ids)
            a_registre, ids = cache[self.pk]
            return (not a_registre) or equipement.pk in ids
        if not self.equipements.exists():
            return True
        return self.equipements.filter(pk=equipement.pk).exists()


class PrestationContrat(TenantModel):
    """CIQ640 (Groupe CIQ, D-CIQ-12) — prestation NOMMÉE d'un contrat O&M.

    Forme du contrat partagé ``contract_samples/contrat_om.json`` :
    ``{id, type, libelle, incluse, frequence_an, prix_ht}``. AUCUN nombre par
    défaut : ``frequence_an`` NULL = « à renseigner », ``prix_ht`` NULL =
    « à renseigner ». ``company`` est posée côté serveur (celle du contrat).
    """
    class Type(models.TextChoices):
        NETTOYAGE = 'nettoyage', 'Nettoyage'
        INSPECTION = 'inspection', 'Inspection'
        THERMOGRAPHIE = 'thermographie', 'Thermographie'
        TEST_PROTECTIONS = 'test_protections', 'Test des protections'
        SUPERVISION = 'supervision', 'Supervision'
        AUTRE = 'autre', 'Autre'

    # ARC1/SCA4 — socle ``TenantModel`` (FK company + created_at/updated_at) ;
    # le champ est REDÉCLARÉ uniquement pour nommer l'accesseur inverse
    # (motif documenté dans la docstring de ``core.models.TenantModel``).
    company = models.ForeignKey(
        # on_delete: cascade de tenant standard — une prestation n'existe pas
        # hors de sa société.
        'authentication.Company', on_delete=models.CASCADE,
        related_name='prestations_contrat')
    contrat = models.ForeignKey(
        # on_delete: la prestation est une ligne du contrat O&M — elle n'a
        # aucun sens sans lui.
        ContratMaintenance, on_delete=models.CASCADE,
        related_name='prestations')
    type = models.CharField(max_length=20, choices=Type.choices)
    libelle = models.CharField(max_length=160)
    incluse = models.BooleanField(default=False)
    frequence_an = models.PositiveSmallIntegerField(null=True, blank=True)
    prix_ht = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True)

    class Meta:
        ordering = ['id']
        verbose_name = 'Prestation de contrat'
        verbose_name_plural = 'Prestations de contrat'

    def __str__(self):
        return f'{self.libelle} (contrat #{self.contrat_id})'


# ── FG280 — Alarmes / défauts onduleur ────────────────────────────────────────

class AlarmeOnduleur(models.Model):
    """FG280 — Alarme / défaut onduleur, DISTINCTE du ticket SAV.

    Un onduleur remonte des codes de défaut (E07, F12…) avec une gravité.
    Cet objet capture l'alarme telle qu'observée — code, gravité, équipement
    concerné — avec son propre cycle de vie d'acquittement/escalade, SÉPARÉ du
    cycle de vie du ticket SAV (`Ticket`). Acquitter = « j'ai vu » (utilisateur
    + horodatage côté serveur). Escalader = ouvrir/relier un ticket SAV pour
    traiter le défaut ; l'alarme reste l'enregistrement source.

    Multi-tenant : `company` posé côté serveur, jamais depuis le corps. Le lien
    `ticket` reste optionnel — une alarme peut vivre sans ticket (acquittée ou
    résolue sans intervention).
    """
    class Gravite(models.TextChoices):
        INFO = 'info', 'Information'
        WARNING = 'warning', 'Avertissement'
        CRITIQUE = 'critique', 'Critique'

    class Statut(models.TextChoices):
        ACTIVE = 'active', 'Active'
        ACQUITTEE = 'acquittee', 'Acquittée'
        RESOLUE = 'resolue', 'Résolue'
        ESCALADEE = 'escaladee', 'Escaladée'

    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='alarmes_onduleur')
    # L'appareil concerné, si connu. SET_NULL : pas de perte de l'alarme.
    equipement = models.ForeignKey(
        'sav.Equipement', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='alarmes_onduleur')
    # Code remonté par l'onduleur (ex. "E07", "F12").
    code = models.CharField(max_length=60)
    gravite = models.CharField(
        max_length=10, choices=Gravite.choices, default=Gravite.WARNING)
    libelle = models.CharField(max_length=180, blank=True, default='')
    description = models.TextField(blank=True, default='')
    date_detection = models.DateTimeField(null=True, blank=True)
    statut = models.CharField(
        max_length=12, choices=Statut.choices, default=Statut.ACTIVE)

    # ── Acquittement (« j'ai vu ») — utilisateur + date posés côté serveur. ──
    acquittee_par = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='alarmes_onduleur_acquittees')
    date_acquittement = models.DateTimeField(null=True, blank=True)

    # ── Escalade — lien optionnel vers le ticket SAV qui traite le défaut. ──
    # SET_NULL : la suppression d'un ticket ne casse pas l'historique d'alarmes.
    ticket = models.ForeignKey(
        'sav.Ticket', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='alarmes_onduleur')

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='+')
    date_creation = models.DateTimeField(auto_now_add=True)
    date_modification = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Alarme onduleur'
        verbose_name_plural = 'Alarmes onduleur'
        ordering = ['-date_creation']
        indexes = [
            models.Index(
                fields=['company', 'statut'], name='sav_alarme_co_statut'),
            models.Index(
                fields=['company', 'gravite'], name='sav_alarme_co_gravite'),
        ]

    def __str__(self):
        return f'{self.code} ({self.gravite}) — {self.statut}'


class TicketSatisfaction(models.Model):
    """XSAV10 — Enquête de satisfaction (CSAT) à la clôture du ticket SAV.

    Saisie sur la page publique du lien client (share_token, FG86) une fois le
    ticket résolu/clôturé. UNE seule réponse par ticket (OneToOne) — un second
    POST public est refusé. Aucune donnée interne (cout, chatter) n'est jamais
    exposée sur la page publique ; seule la note + le commentaire libre sont
    collectés côté client.
    """
    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='ticket_satisfactions')
    ticket = models.OneToOneField(
        Ticket,
        on_delete=models.CASCADE,  # on_delete: TicketSatisfaction est le détail de Ticket — n'existe pas sans lui
        related_name='satisfaction')
    note = models.PositiveSmallIntegerField(
        help_text='Note de satisfaction 1 (très insatisfait) à 5 (très satisfait).')
    commentaire = models.TextField(blank=True, default='')
    # ── NTSRV23 — Sous-notes détaillées (toutes OPTIONNELLES) ──────────────
    # ``{'rapidite': 1-5, 'courtoisie': 1-5, 'resolution': 1-5}`` — chaque clé
    # est facultative, et la note GLOBALE ci-dessus reste la seule obligatoire
    # (rétro-compatible : toutes les réponses déjà enregistrées gardent
    # ``None`` ici et aucun rapport existant ne change). Collectées seulement
    # quand ``SavSlaSettings.csat_detaille_actif`` est ON.
    sous_notes = models.JSONField(
        null=True, blank=True, verbose_name='Sous-notes détaillées',
        help_text="{'rapidite': 1-5, 'courtoisie': 1-5, 'resolution': 1-5} — "
                  'toutes optionnelles (NTSRV23).')
    date_creation = models.DateTimeField(auto_now_add=True)

    #: NTSRV23 — clés acceptées dans ``sous_notes`` (liste FERMÉE : une clé
    #: inconnue est refusée, jamais stockée en silence).
    SOUS_NOTES_CLES = ('rapidite', 'courtoisie', 'resolution')
    SOUS_NOTES_LIBELLES = {
        'rapidite': 'Rapidité',
        'courtoisie': 'Courtoisie',
        'resolution': 'Qualité de la résolution',
    }

    class Meta:
        verbose_name = 'Satisfaction ticket SAV (CSAT)'
        verbose_name_plural = 'Satisfactions ticket SAV (CSAT)'
        ordering = ['-date_creation']
        indexes = [
            models.Index(fields=['company', 'date_creation']),
        ]
        constraints = [
            models.CheckConstraint(
                check=models.Q(note__gte=1) & models.Q(note__lte=5),
                name='sav_ticketsatisfaction_note_1_5'),
        ]

    def __str__(self):
        return f'CSAT ticket {self.ticket_id} = {self.note}/5'


# ── XSAV14 — Taxonomie panne / cause / remède ────────────────────────────────

class CauseDefaillance(models.Model):
    """XSAV14 — Référentiel configurable des causes de panne (Paramètres SAV).

    Codifie la CAUSE d'une panne (ex. « Défaut composant », « Erreur
    d'installation », « Usure normale ») pour permettre l'analyse Pareto des
    modes de défaillance. Même patron que `crm.Canal`/`crm.MotifPerte` :
    liste plate, scopée société, éditable dans Paramètres, additive."""
    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='causes_defaillance')
    nom = models.CharField(max_length=150)
    ordre = models.PositiveIntegerField(default=0)
    archived = models.BooleanField(default=False)

    class Meta:
        ordering = ['ordre', 'nom']
        unique_together = [('company', 'nom')]
        verbose_name = 'Cause de défaillance'
        verbose_name_plural = 'Causes de défaillance'

    def __str__(self):
        return self.nom


class RemedeDefaillance(models.Model):
    """XSAV14 — Référentiel configurable des remèdes appliqués (Paramètres SAV).

    Codifie le REMÈDE apporté à la résolution (ex. « Remplacement pièce »,
    « Reparamétrage », « Nettoyage »). Même patron que `CauseDefaillance`."""
    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='remedes_defaillance')
    nom = models.CharField(max_length=150)
    ordre = models.PositiveIntegerField(default=0)
    archived = models.BooleanField(default=False)

    class Meta:
        ordering = ['ordre', 'nom']
        unique_together = [('company', 'nom')]
        verbose_name = 'Remède de défaillance'
        verbose_name_plural = 'Remèdes de défaillance'

    def __str__(self):
        return self.nom


# ── XSAV23 — Réponses types (macros) SAV ──────────────────────────────────────

class ReponseType(models.Model):
    """XSAV23 — Réponse type (macro) SAV, insérable en un clic dans une note
    de ticket (endpoint ``noter`` existant).

    ``corps`` contient des placeholders WHITELIST (défense en profondeur —
    jamais de f-string/format libre sur du texte utilisateur) :
    ``{client}``, ``{reference}``, ``{technicien}``, ``{date}``. Tout autre
    ``{...}`` non whitelisté est laissé TEL QUEL dans le rendu (jamais une
    KeyError qui casserait l'insertion). ``nouveau_statut`` optionnel :
    quand posé, l'insertion applique aussi ce changement de statut sur le
    ticket (aucun changement si vide — comportement actuel inchangé)."""
    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='reponses_type')
    titre = models.CharField(max_length=150)
    corps = models.TextField()
    # ASAV13 — limité aux choix de ``Ticket.Statut`` (vide = aucun
    # changement) ; appliqué par ``services.appliquer_transition_ticket``.
    nouveau_statut = models.CharField(
        max_length=12, blank=True, default='',
        choices=Ticket.Statut.choices,
        help_text='Statut optionnel appliqué au ticket à l\'insertion.')
    archived = models.BooleanField(default=False)
    # ── NTSRV34 — Canaux autorisés pour cette macro ─────────────────────────
    # Le plan décrit « un ManyToMany optionnel vers un choix simple » : il n'y
    # a PAS de modèle cible à référencer (les quatre canaux sont un ENUM figé,
    # pas des données de société), donc la liste est stockée telle quelle —
    # une table de jointure pour quatre codes constants serait du poids mort.
    # VIDE ou NULL = tous les canaux, EXACTEMENT le comportement d'aujourd'hui
    # (aucune macro existante n'est restreinte par cette migration).
    canaux_autorises = models.JSONField(
        null=True, blank=True,
        verbose_name='Canaux autorisés',
        help_text="Liste de canaux ('email', 'whatsapp', 'portail', "
                  "'interne'). Vide = macro proposée sur TOUS les canaux.")
    date_creation = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['titre']
        unique_together = [('company', 'titre')]
        verbose_name = 'Réponse type SAV'
        verbose_name_plural = 'Réponses types SAV'

    def __str__(self):
        return self.titre

    # Placeholders whitelistés — tout autre `{...}` reste tel quel.
    PLACEHOLDERS = ('client', 'reference', 'technicien', 'date')

    # ── NTSRV34 — canaux de réponse (whitelist figée) ───────────────────────
    #: Les quatre canaux sur lesquels une macro peut être proposée. `interne`
    #: couvre tout ce qui n'est pas une conversation client entrante
    #: (saisie back-office `manuel`, appel `telephone`).
    CANAUX = ('email', 'whatsapp', 'portail', 'interne')

    #: Canal d'OUVERTURE du ticket (``Ticket.CanalOuverture``) -> canal de
    #: réponse. Tout canal non listé retombe sur `interne`.
    CANAL_PAR_OUVERTURE = {
        'email': 'email',
        'whatsapp': 'whatsapp',
        'portail': 'portail',
        'manuel': 'interne',
        'telephone': 'interne',
    }

    @classmethod
    def canal_de_ticket(cls, ticket):
        """NTSRV34 — canal de RÉPONSE déduit du canal d'ouverture du ticket."""
        ouverture = getattr(ticket, 'canal_ouverture', '') or 'manuel'
        return cls.CANAL_PAR_OUVERTURE.get(ouverture, 'interne')

    def canaux_normalises(self):
        """Liste de canaux valides déclarée sur cette macro (jamais None).

        Tolère une valeur héritée mal formée (chaîne, dict, code inconnu) :
        elle se lit comme « aucune restriction », jamais comme une erreur qui
        ferait disparaître la macro de tous les sélecteurs."""
        valeur = self.canaux_autorises
        if not isinstance(valeur, (list, tuple)):
            return []
        return [c for c in valeur if c in self.CANAUX]

    def autorise_canal(self, canal):
        """True si la macro est proposable sur ``canal``.

        Une macro SANS restriction (liste vide/NULL) est autorisée partout —
        c'est le comportement historique, préservé tel quel."""
        canaux = self.canaux_normalises()
        return not canaux or canal in canaux

    def rendu(self, *, client='', reference='', technicien='', date=''):
        """Rend le corps avec les placeholders whitelistés substitués.

        Utilise un remplacement littéral (``str.replace``), jamais
        ``str.format``/f-string sur le corps utilisateur — un ``{quelque_chose}``
        non whitelisté (ou même un ``{`` isolé) ne lève jamais d'exception,
        contrairement à ``str.format`` qui exigerait TOUTES les clés."""
        valeurs = {
            'client': client or '', 'reference': reference or '',
            'technicien': technicien or '', 'date': date or '',
        }
        out = self.corps
        for cle in self.PLACEHOLDERS:
            out = out.replace('{' + cle + '}', str(valeurs.get(cle, '')))
        return out


class PieceConsommee(models.Model):
    """N46 — pièce consommée sur un ticket SAV.

    Affichée sur le rapport d'intervention (via `ticket.pieces`) avec
    seulement désignation/marque/quantité — JAMAIS de prix d'achat ni de marge
    côté client. Le stock peut être décrémenté à l'enregistrement
    (MouvementStock SORTIE) ; `stock_decremente` évite tout double mouvement.
    """
    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='pieces_sav')
    # pièces consommées d'un ticket SAV — suivent le ticket (mouvements de stock tracés à part)
    ticket = models.ForeignKey(
        Ticket,
        on_delete=models.CASCADE,  # on_delete: pièces du ticket SAV — suivent le ticket
        related_name='pieces')
    produit = models.ForeignKey(
        'stock.Produit', on_delete=models.PROTECT, related_name='pieces_sav')
    quantite = models.DecimalField(
        max_digits=10, decimal_places=2, default=1)
    stock_decremente = models.BooleanField(default=False)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='+')
    date_creation = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Pièce consommée'
        verbose_name_plural = 'Pièces consommées'
        ordering = ['id']

    def __str__(self):
        return f'{self.produit_id} ×{self.quantite} (ticket {self.ticket_id})'

    @property
    def operation(self):
        """ZMFG8 — une `PieceConsommee` est toujours un AJOUT (parité
        affichage unifié avec `PieceRetiree.operation` retrait/recyclage)."""
        return 'ajout'


# ── XSAV16 — Journal d'immobilisation (downtime) + disponibilité % ──────────

class EquipementDowntime(models.Model):
    """XSAV16 — Période d'immobilisation d'un équipement client.

    Ouverte depuis un ticket (panne bloquante) ou l'escalade d'une alarme
    onduleur critique (FG280) ; fermée à la résolution. ``fin`` NULL = encore
    en panne (immobilisation en cours). Le lien ``ticket`` est optionnel
    (SET_NULL) — l'historique de downtime survit à la suppression du ticket.

    Les fenêtres NE PEUVENT PAS se chevaucher pour un même équipement — la
    disponibilité % dérivée serait autrement faussée (double comptage). La
    garde anti-chevauchement est appliquée côté service (`services.py`), pas
    en contrainte DB (Django ne supporte pas nativement les contraintes
    d'exclusion de plage sans une extension Postgres dédiée)."""
    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='downtimes_equipement')
    equipement = models.ForeignKey(
        'sav.Equipement',
        on_delete=models.CASCADE,  # on_delete: EquipementDowntime est le détail de Equipement — n'existe pas sans lui
        related_name='downtimes')
    debut = models.DateTimeField()
    fin = models.DateTimeField(null=True, blank=True)
    ticket = models.ForeignKey(
        'sav.Ticket', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='downtimes')
    motif = models.CharField(max_length=255, blank=True, default='')
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='+')
    date_creation = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Immobilisation équipement'
        verbose_name_plural = 'Immobilisations équipement'
        ordering = ['-debut']
        indexes = [
            models.Index(fields=['company', 'equipement'],
                         name='sav_eqdown_co_equip_idx'),
            models.Index(fields=['equipement', 'fin'],
                         name='sav_eqdown_equip_fin_idx'),
        ]

    def __str__(self):
        etat = 'en cours' if self.fin is None else 'clos'
        return f'Downtime équipement {self.equipement_id} ({etat})'

    def clore(self, fin=None):
        """Ferme l'immobilisation (idempotent : ne réécrit pas si déjà close)."""
        if self.fin is not None:
            return
        self.fin = fin or timezone.now()
        self.save(update_fields=['fin'])


# ── XSAV25 — Catalogue de pièces compatibles par modèle d'équipement ────────

class CompatibilitePiece(models.Model):
    """XSAV25 — Mapping « pièce compatible » entre un modèle d'équipement
    catalogue (``produit_equipement``, ex. un onduleur) et une pièce
    catalogue (``piece``, ex. un fusible/une carte) — décide quelles pièces
    le picker du ticket propose EN PREMIER pour l'équipement lié.

    Les deux FK pointent vers ``stock.Produit`` en référence STRING (comme
    ``Equipement.produit``) — jamais un import direct de ``apps.stock.models``
    (contrat import-linter M1 : les 5 modèles core-domain restent
    mutuellement découplés). ``remplace_par`` optionnel permet une CHAÎNE de
    supersession (pièce A remplacée par B, elle-même par C…) quand un
    fournisseur discontinue une référence."""
    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='compatibilites_piece')
    produit_equipement = models.ForeignKey(
        'stock.Produit',
        on_delete=models.CASCADE,  # on_delete: CompatibilitePiece est le détail de Produit — n'existe pas sans lui
        related_name='pieces_compatibles')
    piece = models.ForeignKey(
        'stock.Produit',
        on_delete=models.CASCADE,  # on_delete: CompatibilitePiece est le détail de Produit — n'existe pas sans lui
        related_name='equipements_compatibles')
    note = models.CharField(max_length=255, blank=True, default='')
    # Chaîne de supersession : la pièce qui remplace CETTE pièce (référence
    # discontinuée par le fournisseur). SET_NULL : la suppression d'une pièce
    # de remplacement ne casse pas le mapping existant.
    remplace_par = models.ForeignKey(
        'stock.Produit', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='+')
    date_creation = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Compatibilité pièce'
        verbose_name_plural = 'Compatibilités pièce'
        ordering = ['produit_equipement_id', 'piece_id']
        unique_together = [('company', 'produit_equipement', 'piece')]
        indexes = [
            models.Index(fields=['company', 'produit_equipement'],
                         name='sav_compat_co_equip_idx'),
        ]

    def __str__(self):
        return f'{self.produit_equipement_id} <-> {self.piece_id}'


# ── XMFG10 — Pièces retirées / récupérées sur ticket SAV ─────────────────────

class PieceRetiree(models.Model):
    """XMFG10 — pièce défectueuse RETIRÉE sur un ticket SAV (onduleur
    remplacé, pompe HS…) — le pendant « retrait » de `PieceConsommee`
    (qui ne couvre que l'ajout).

    ``destination`` pilote ce qui arrive à la pièce retirée :
      * ``stock_occasion`` — remise en stock (MouvementStock ENTRÉE), une
        seule fois (`restockee` évite tout double mouvement) ;
      * ``retour_fournisseur`` — pièce destinée à un RMA fournisseur, lien
        `warranty_claim` proposé/créé (FG83) ;
      * ``rebut`` — mise au rebut, aucun mouvement de restock.

    Si `numero_serie` correspond à un `sav.Equipement` existant (même
    société), celui-ci est marqué REMPLACÉ (`statut=REMPLACE`,
    `remplace_par_ticket=ticket`)."""
    class Destination(models.TextChoices):
        REBUT = 'rebut', 'Rebut'
        RETOUR_FOURNISSEUR = 'retour_fournisseur', 'Retour fournisseur'
        STOCK_OCCASION = 'stock_occasion', 'Stock occasion'

    # ── ZMFG8 — Typage opérationnel explicite (parité Repair Parts Odoo) ────
    # `operation` distingue RETRAIT (rebut/retour_fournisseur) de RECYCLAGE
    # (remise en circulation via `stock_occasion`) — affichage unifié avec
    # PieceConsommee (AJOUT). Défaut RETRAIT : rétro-compatible avec toute
    # ligne existante (aucune n'était étiquetée recyclage jusqu'ici).
    class Operation(models.TextChoices):
        RETRAIT = 'retrait', 'Retrait'
        RECYCLAGE = 'recyclage', 'Recyclage'

    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='pieces_retirees_sav')
    ticket = models.ForeignKey(
        Ticket,
        on_delete=models.CASCADE,  # on_delete: PieceRetiree est le détail de Ticket — n'existe pas sans lui
        related_name='pieces_retirees')
    produit = models.ForeignKey(
        'stock.Produit', on_delete=models.PROTECT,
        related_name='pieces_retirees_sav')
    quantite = models.DecimalField(
        max_digits=10, decimal_places=2, default=1)
    numero_serie = models.CharField(max_length=120, blank=True, default='')
    destination = models.CharField(
        max_length=20, choices=Destination.choices, default=Destination.REBUT)
    operation = models.CharField(
        max_length=10, choices=Operation.choices, default=Operation.RETRAIT,
        help_text='Retrait (rebut/RMA) ou recyclage (remise en circulation '
                  '— exige destination=stock_occasion).')
    restockee = models.BooleanField(
        default=False,
        help_text=('True une fois le MouvementStock ENTRÉE (stock_occasion) '
                   'appliqué — évite tout double restock.'))
    # Lien optionnel vers la réclamation garantie créée/associée (FG83) quand
    # destination = retour_fournisseur. SET_NULL : la suppression du RMA ne
    # casse pas l'historique de la pièce retirée.
    warranty_claim = models.ForeignKey(
        'sav.WarrantyClaim', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='pieces_retirees')
    # Équipement client marqué REMPLACÉ par ce retrait (si numero_serie a
    # matché un Equipement de la société).
    equipement_remplace = models.ForeignKey(
        'sav.Equipement', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='retraits_pieces')
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='+')
    date_creation = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Pièce retirée'
        verbose_name_plural = 'Pièces retirées'
        ordering = ['-date_creation']
        indexes = [
            models.Index(fields=['company', 'ticket'],
                         name='sav_piece_ret_co_tick_idx'),
        ]

    def __str__(self):
        return f'{self.produit_id} ×{self.quantite} retirée (ticket {self.ticket_id})'


# ── XSAV27 — Prêt / échange anticipé d'équipement (loaner) ──────────────────

class PretEquipement(models.Model):
    """XSAV27 — unité de prêt (loaner) sortie du stock vers le client pendant
    qu'un onduleur/une pompe part en réparation fournisseur.

    Mouvement de stock SORTIE à l'émission (``sortir``) et réintégration
    ENTRÉE au retour (``retourner``), via ``apps.stock.services`` — jamais un
    accès direct au grand livre depuis un autre chemin. ``date_retour_prevue``
    pilote l'alerte de dépassement (``en_retard``)."""
    class Statut(models.TextChoices):
        EN_COURS = 'en_cours', 'En cours'
        RETOURNE = 'retourne', 'Retourné'

    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='prets_equipement')
    ticket = models.ForeignKey(
        Ticket,
        on_delete=models.CASCADE,  # on_delete: PretEquipement est le détail de Ticket — n'existe pas sans lui
        related_name='prets_equipement')
    produit = models.ForeignKey(
        'stock.Produit', on_delete=models.PROTECT,
        related_name='prets_equipement_sav')
    numero_serie = models.CharField(max_length=120, blank=True, default='')
    statut = models.CharField(
        max_length=15, choices=Statut.choices, default=Statut.EN_COURS)
    date_sortie = models.DateField(null=True, blank=True)
    date_retour_prevue = models.DateField(null=True, blank=True)
    date_retour_reelle = models.DateField(null=True, blank=True)
    # Idempotence des mouvements de stock (même patron que
    # PieceConsommee.stock_decremente / PieceRetiree.restockee).
    stock_sorti = models.BooleanField(default=False)
    stock_reintegre = models.BooleanField(default=False)
    # Alerte dépassement déjà notifiée (évite un rappel à chaque scan — même
    # patron d'idempotence que SLA XSAV6).
    alerte_depassement_notifiee = models.BooleanField(default=False)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='+')
    date_creation = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Prêt équipement'
        verbose_name_plural = 'Prêts équipement'
        ordering = ['-date_creation']
        indexes = [
            models.Index(fields=['company', 'ticket'],
                         name='sav_pret_equip_co_tick_idx'),
            models.Index(fields=['company', 'statut'],
                         name='sav_pret_equip_co_statut_idx'),
        ]

    def __str__(self):
        return f'Prêt {self.produit_id} (ticket {self.ticket_id}, {self.statut})'

    @property
    def en_retard(self):
        """True si le prêt est encore EN_COURS et la date de retour prévue
        est dépassée (aujourd'hui). Pas de date prévue = jamais en retard."""
        if self.statut != self.Statut.EN_COURS or not self.date_retour_prevue:
            return False
        return timezone.localdate() > self.date_retour_prevue


# ── ZSAV2 — Types de ticket configurables ────────────────────────────────────

class CategorieTicket(models.Model):
    """ZSAV2 — Référentiel configurable de catégorie de ticket (Question,
    Panne matérielle, Demande d'information, Réclamation…), AU-DELÀ du
    ``Ticket.type`` correctif/préventif figé (qui continue de piloter le
    préventif — inchangé). Même patron que ``CauseDefaillance``/
    ``RemedeDefaillance`` (XSAV14) : liste plate, scopée société, éditable
    dans Paramètres, additive."""
    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='categories_ticket')
    libelle = models.CharField(max_length=150)
    ordre = models.PositiveIntegerField(default=0)
    actif = models.BooleanField(default=True)

    class Meta:
        ordering = ['ordre', 'libelle']
        unique_together = [('company', 'libelle')]
        verbose_name = 'Catégorie de ticket'
        verbose_name_plural = 'Catégories de ticket'

    def __str__(self):
        return self.libelle


# ── ZMFG6 — Feuilles de maintenance (worksheets) ─────────────────────────────

class WorksheetMaintenanceModele(models.Model):
    """ZMFG6 — Modèle de feuille de maintenance (parité Odoo « Custom
    Maintenance Worksheets »), distinct de la checklist pass/fail (FG82) :
    ici le technicien REMPLIT des champs typés (texte/nombre/case/mesure),
    pas de simple coche.

    ``champs`` est une liste JSON de définitions
    ``[{"cle": "pression_bar", "libelle": "Pression (bar)", "type": "nombre",
    "requis": true}, ...]`` — types acceptés : ``texte``/``nombre``/
    ``case``/``mesure``. Gaté société par
    ``SavSlaSettings.worksheets_maintenance_actifs`` (défaut OFF)."""

    class TypeTicketApplicable(models.TextChoices):
        PREVENTIF = 'preventif', 'Préventif'
        CORRECTIF = 'correctif', 'Correctif'
        TOUS = 'tous', 'Tous types'

    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='worksheet_maintenance_modeles')
    nom = models.CharField(max_length=150)
    type_ticket_applicable = models.CharField(
        max_length=15, choices=TypeTicketApplicable.choices,
        default=TypeTicketApplicable.TOUS)
    champs = models.JSONField(
        default=list, blank=True,
        help_text='Liste de champs typés : '
                  '[{"cle", "libelle", "type": texte|nombre|case|mesure, '
                  '"requis"}].')
    actif = models.BooleanField(default=True)
    date_creation = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['nom']
        verbose_name = 'Modèle de feuille de maintenance'
        verbose_name_plural = 'Modèles de feuille de maintenance'

    def __str__(self):
        return self.nom


class TicketWorksheet(models.Model):
    """ZMFG6 — Feuille de maintenance remplie sur UN ticket, depuis un
    ``WorksheetMaintenanceModele``. ``valeurs`` est un dict JSON
    ``{cle: valeur}`` miroir des ``champs`` du modèle. ``complete`` passe à
    ``True`` seulement quand tous les champs ``requis`` du modèle ont une
    valeur non vide — imprimé dans le rapport de maintenance PDF (section
    conditionnelle, `apps/sav/pdf.py`)."""

    company = models.ForeignKey(
        # on_delete: cascade de tenant standard — une feuille de maintenance
        # n'existe pas hors de sa société.
        'authentication.Company', on_delete=models.CASCADE,
        null=True, blank=True, related_name='ticket_worksheets')
    ticket = models.OneToOneField(
        # on_delete: la feuille appartient au ticket (OneToOne) — elle n'a
        # aucun sens sans lui.
        Ticket, on_delete=models.CASCADE, related_name='worksheet')
    modele = models.ForeignKey(
        WorksheetMaintenanceModele, on_delete=models.PROTECT,
        related_name='ticket_worksheets')
    valeurs = models.JSONField(default=dict, blank=True)
    complete = models.BooleanField(default=False)
    complete_par = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='+')
    complete_le = models.DateTimeField(null=True, blank=True)
    date_creation = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Feuille de maintenance (ticket)'
        verbose_name_plural = 'Feuilles de maintenance (ticket)'

    def __str__(self):
        return f'Feuille {self.modele.nom} (ticket {self.ticket_id})'

    def champs_requis_manquants(self):
        """Liste des clés de champs REQUIS du modèle sans valeur (ou valeur
        vide/None) dans ``valeurs`` — sert de garde à la complétion."""
        manquants = []
        for champ in (self.modele.champs or []):
            if not champ.get('requis'):
                continue
            cle = champ.get('cle')
            valeur = self.valeurs.get(cle) if cle else None
            if valeur in (None, ''):
                manquants.append(cle)
        return manquants

    def marquer_complete(self, user):
        """Marque la feuille complétée si tous les champs requis sont
        renseignés ; lève ``ValueError`` sinon (garde bloquante, ZMFG6)."""
        manquants = self.champs_requis_manquants()
        if manquants:
            raise ValueError(
                'Champs requis manquants : ' + ', '.join(manquants))
        self.complete = True
        self.complete_par = user
        self.complete_le = timezone.now()
        self.save(update_fields=['complete', 'complete_par', 'complete_le'])


# ── NTSRV12 — Paliers d'escalade SLA configurables ──────────────────────────

class EscaladeSlaNiveau(TenantModel):
    """NTSRV12 — UN palier d'escalade SLA d'une société (ex. J+0 →
    responsable technicien, J+1 → directeur).

    XSAV6 ne savait faire qu'un BINAIRE : une pré-alerte, puis UNE escalade.
    Ce référentiel permet plusieurs paliers ordonnés, chacun avec son délai
    après l'échéance et son destinataire. **Aucun palier configuré = aucun
    changement** : le balayage garde exactement le comportement XSAV6.

    Destinataire : ``notifier_utilisateur`` (une personne précise) sinon
    ``notifier_role`` (tous les comptes actifs de ce palier de rôle) sinon les
    destinataires par défaut de l'événement (``resolve_recipients``).
    """
    # ARC1 — socle ``TenantModel`` (FK company + created_at/updated_at) ; le
    # champ est REDÉCLARÉ à l'identique uniquement pour nommer l'accesseur
    # inverse (motif documenté dans la docstring de ``core.models.TenantModel``).
    company = models.ForeignKey(
        # on_delete: cascade de tenant standard.
        'authentication.Company', on_delete=models.CASCADE,
        related_name='escalades_sla_sav', verbose_name='Société')
    libelle = models.CharField(
        max_length=120, blank=True, default='', verbose_name='Libellé')
    ordre = models.PositiveIntegerField(
        default=0, verbose_name='Ordre',
        help_text='Ordre de parcours des paliers (croissant).')
    seuil_jours_apres_echeance = models.PositiveIntegerField(
        default=0, verbose_name='Seuil (jours après échéance)',
        help_text='0 = le jour de l’échéance (J+0), 1 = le lendemain (J+1)…')
    notifier_role = models.CharField(
        max_length=30, blank=True, default='',
        verbose_name='Notifier le rôle',
        help_text="Palier de rôle à notifier (ex. « responsable », "
                  '« admin »). Ignoré si un utilisateur est désigné.')
    notifier_utilisateur = models.ForeignKey(
        # on_delete: SET_NULL — la suppression d'un compte ne casse pas la
        # configuration d'escalade (le palier retombe sur le rôle/défaut).
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='escalades_sla_sav',
        verbose_name='Notifier l’utilisateur')
    actif = models.BooleanField(default=True, verbose_name='Actif')
    # ``created_at`` / ``updated_at`` viennent du socle ``TenantModel``.

    class Meta:
        verbose_name = 'Palier d’escalade SLA'
        verbose_name_plural = 'Paliers d’escalade SLA'
        ordering = ['ordre', 'seuil_jours_apres_echeance', 'id']
        constraints = [
            models.UniqueConstraint(
                fields=['company', 'ordre'],
                name='sav_escaladeslaniveau_ordre_uniq'),
        ]

    def __str__(self):
        return (self.libelle
                or f'Palier J+{self.seuil_jours_apres_echeance}')


# ── NTSRV1 — Fil e-mail d'un ticket (threading RFC 5322) ─────────────────────

class TicketEmailThread(TenantModel):
    """NTSRV1 — UN message e-mail (entrant ou sortant) rattaché à un ticket.

    C'est la MÉMOIRE de threading : elle mémorise le ``message_id`` de chaque
    message vu et le ``thread_root`` du fil (1er ``References``, sinon
    ``In-Reply-To``, sinon le ``Message-ID`` lui-même — calculé par
    ``core.email_intake.InboundMessage.thread_root``). Une réponse du client
    retombe ainsi sur le MÊME ticket au lieu d'en créer un second.

    ⚠ Aucune connexion IMAP ne vit dans ``apps.sav`` : la récupération et le
    parsing sont faits par le REGISTRE générique ``core/email_intake.py``
    (FG373), auquel ``apps/sav/apps.py ready()`` abonne simplement un handler.

    ``message_id`` est unique PAR SOCIÉTÉ (deux tenants peuvent recevoir une
    copie du même message) et sert de garde d'IDEMPOTENCE : un re-poll IMAP
    ou une redélivrance ne crée jamais ni doublon de ligne ni second ticket.
    """
    class Direction(models.TextChoices):
        ENTRANT = 'entrant', 'Entrant'
        SORTANT = 'sortant', 'Sortant'

    # ARC1 — socle ``TenantModel`` (FK company + created_at/updated_at) ; le
    # champ est REDÉCLARÉ pour nommer l'accesseur inverse ET rester
    # NULLABLE comme ``Ticket.company`` (un fil ne peut pas être plus strict
    # que le ticket qu'il documente). Motif documenté dans la docstring de
    # ``core.models.TenantModel``.
    company = models.ForeignKey(
        # on_delete: cascade de tenant standard — un fil e-mail n'existe pas
        # hors de sa société.
        'authentication.Company', on_delete=models.CASCADE,
        null=True, blank=True, related_name='ticket_email_threads')
    ticket = models.ForeignKey(
        # on_delete: le fil appartient au ticket ; sans lui il ne dit plus
        # rien.
        Ticket, on_delete=models.CASCADE, related_name='emails')
    message_id = models.CharField(
        max_length=255, verbose_name='Message-ID')
    in_reply_to = models.CharField(
        max_length=255, blank=True, default='', verbose_name='In-Reply-To')
    thread_root = models.CharField(
        max_length=255, blank=True, default='', db_index=True,
        verbose_name='Racine du fil')
    expediteur = models.CharField(
        max_length=254, blank=True, default='', verbose_name='Expéditeur')
    destinataire = models.CharField(
        max_length=254, blank=True, default='', verbose_name='Destinataire')
    sujet = models.CharField(max_length=255, blank=True, default='')
    corps_brut = models.TextField(blank=True, default='')
    # Pièces jointes déposées dans le magasin MinIO existant
    # (``records.Attachment``) : on ne garde ici que la LISTE de leurs ids —
    # jamais un second magasin de fichiers.
    pieces_jointes = models.JSONField(null=True, blank=True)
    direction = models.CharField(
        max_length=8, choices=Direction.choices,
        default=Direction.ENTRANT)
    date_reception = models.DateTimeField(default=timezone.now)

    class Meta:
        verbose_name = 'Message e-mail de ticket'
        verbose_name_plural = 'Messages e-mail de ticket'
        ordering = ['date_reception', 'id']
        constraints = [
            models.UniqueConstraint(
                fields=['company', 'message_id'],
                name='sav_ticketemailthread_msgid_uniq'),
        ]
        indexes = [
            models.Index(fields=['company', 'thread_root'],
                         name='sav_email_thread_root_idx'),
        ]

    def __str__(self):
        return f'{self.direction} {self.message_id} (ticket {self.ticket_id})'


# ── NTSRV16 — Gestion Problème (Problem Management) ──────────────────────────

class Probleme(TenantModel):
    """NTSRV16 — UN problème de fond derrière PLUSIEURS tickets récurrents.

    Exemple : « l'onduleur X tombe en défaut au-delà de 45 °C » — 12 tickets
    distincts, une seule cause racine. Le problème porte l'ANALYSE (cause
    racine, statut d'investigation) ; les tickets gardent la leur.

    ⚠ DEUX MACHINES D'ÉTATS INDÉPENDANTES : résoudre un problème ne touche
    JAMAIS le statut des tickets liés (même règle que partout ailleurs dans
    ce dépôt). Chaque ticket reste clos par son propre technicien, à son
    propre rythme.

    La référence ``PRB-YYYYMM-NNNN`` est produite par la numérotation
    fondation (``core.numbering`` via ``apps.ventes.utils.references`` :
    plus-haut-utilisé+1 par société+mois, savepoint + retry) — JAMAIS un
    ``count()+1`` (il a collisionné en production).
    """
    class Statut(models.TextChoices):
        IDENTIFIE = 'identifie', 'Identifié'
        EN_ANALYSE = 'en_analyse', 'En analyse'
        RESOLU = 'resolu', 'Résolu'

    # ARC1 — socle ``TenantModel`` (FK company + created_at/updated_at) ; le
    # champ est REDÉCLARÉ à l'identique uniquement pour nommer l'accesseur
    # inverse (motif documenté dans la docstring de ``core.models.TenantModel``).
    company = models.ForeignKey(
        # on_delete: cascade de tenant standard — un problème n'existe pas
        # hors de sa société.
        'authentication.Company', on_delete=models.CASCADE,
        related_name='problemes_sav', verbose_name='Société')
    reference = models.CharField(max_length=50, verbose_name='Référence')
    titre = models.CharField(max_length=200, verbose_name='Titre')
    description = models.TextField(blank=True, default='')
    statut = models.CharField(
        max_length=12, choices=Statut.choices, default=Statut.IDENTIFIE,
        verbose_name='Statut')
    cause_racine = models.TextField(
        blank=True, default='', verbose_name='Cause racine')
    # Le lien vers les tickets passe par la table de liaison EXPLICITE
    # ``ProblemeIncident`` : ``probleme.tickets`` donne les tickets,
    # ``probleme.incidents`` les lignes de liaison elles-mêmes.
    tickets = models.ManyToManyField(
        Ticket, through='ProblemeIncident', related_name='problemes',
        blank=True, verbose_name='Tickets liés')

    class Meta:
        verbose_name = 'Problème SAV'
        verbose_name_plural = 'Problèmes SAV'
        ordering = ['-created_at', '-id']
        constraints = [
            models.UniqueConstraint(
                fields=['company', 'reference'],
                name='sav_probleme_reference_uniq'),
        ]
        indexes = [
            models.Index(fields=['company', 'statut'],
                         name='sav_probleme_statut_idx'),
        ]

    def __str__(self):
        return f'{self.reference} — {self.titre}'

    @property
    def est_resolu(self):
        return self.statut == self.Statut.RESOLU


class ProblemeIncident(TenantModel):
    """NTSRV16 — UN ticket rattaché à UN problème (table de liaison M2M).

    Table de liaison EXPLICITE (jamais une M2M auto-générée) : elle porte sa
    propre société et son horodatage, donc « depuis quand ce ticket est-il
    rattaché » reste traçable et le scoping multi-tenant reste lisible.
    """
    # ARC1 — socle ``TenantModel``, redéclaré pour nommer l'accesseur inverse.
    company = models.ForeignKey(
        # on_delete: cascade de tenant standard.
        'authentication.Company', on_delete=models.CASCADE,
        related_name='problemes_incidents_sav', verbose_name='Société')
    probleme = models.ForeignKey(
        # on_delete: la ligne de liaison n'a aucun sens sans son problème.
        Probleme, on_delete=models.CASCADE, related_name='incidents',
        verbose_name='Problème')
    ticket = models.ForeignKey(
        # on_delete: la ligne de liaison n'a aucun sens sans son ticket.
        # Délier supprime la LIGNE DE LIAISON, jamais le ticket lui-même.
        Ticket, on_delete=models.CASCADE, related_name='problemes_lies',
        verbose_name='Ticket')

    class Meta:
        verbose_name = 'Incident rattaché à un problème'
        verbose_name_plural = 'Incidents rattachés à un problème'
        ordering = ['-created_at', '-id']
        constraints = [
            models.UniqueConstraint(
                fields=['probleme', 'ticket'],
                name='sav_problemeincident_uniq'),
        ]

    def __str__(self):
        return f'{self.probleme_id} ← ticket {self.ticket_id}'
