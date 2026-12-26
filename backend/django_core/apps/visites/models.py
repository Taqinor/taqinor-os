"""Modèles du module « Visites terrain » (``apps.visites``) — VTA2.

VT1 — VISITE TECHNIQUE TERRAIN
------------------------------
Le commercial se déplace, capture des photos par SLOT NOMMÉ (checklist code :
``apps/visites/visite_checklist.py``) et relève des mesures ; le bureau
d'études donne — ou refuse — le FEU VERT au calepinage. Deux invariants du
groupe VT, inchangés par le move :

  * ``statut`` est un layer DOCUMENT INTERNE (comme ``Devis.statut``) : il
    n'entre JAMAIS en contact avec le funnel commercial de ``STAGES.py``, qui
    reste la seule échelle du pipeline lead ;
  * le modèle STOCKE des mesures et des photos, il n'émet AUCUN verdict :
    aucun seuil « dégagement suffisant » n'est codé nulle part — c'est un
    humain qui juge à la validation.

Les photos ne créent PAS un second magasin de fichiers : chaque média pointe
une ``records.Attachment`` (MinIO ``erp-uploads``) rattachée au LEAD, donc
visible dans l'AttachmentsPanel existant.

VTA2 — LE MOVE, STATE-ONLY
--------------------------
Ces deux modèles vivaient dans ``apps.crm.models``. Ils sont relogés ici SANS
toucher une seule donnée (``SeparateDatabaseAndState``, zéro SQL) :

  * ``db_table`` est FIGÉ sur les noms physiques historiques
    (``crm_visiteterrain`` / ``crm_visitemedia``) — sans cette ligne, Django
    chercherait ``visites_visiteterrain`` et la migration d'état mentirait sur
    la base réelle ;
  * la FK ``lead`` devient une référence **STRING** (``'crm.Lead'``) : elle
    était une référence de classe, ce qui rendrait
    ``apps.visites.models -> apps.crm.models`` statique et casserait le contrat
    ``independence`` d'import-linter que ce move existe pour honorer ;
  * les noms d'index sont conservés à l'identique (``crm_vterr_*`` /
    ``crm_vmedia_*``) : ils existent déjà en base, les renommer produirait du
    SQL, donc un move qui n'en serait plus un.
"""
from django.conf import settings
from django.db import models

from core.exemple_ouverture import lead_ouvert
from core.models import TenantModel


class VisiteManager(models.Manager):
    """PEM24 — la visite d'une fiche d'exemple ne compte nulle part (liste,
    agenda, carte, tuile, recherche). Elle n'est rendue qu'à la requête qui a
    ouvert CETTE fiche. Sous-requête, jamais une jointure :
    ``select_for_update`` ne verrouille que la visite."""

    def get_queryset(self):
        lead = self.model._meta.get_field('lead').related_model
        exemples = lead._base_manager.filter(
            pk=models.OuterRef('lead_id'), exemple=True)
        ouvert = lead_ouvert()
        if ouvert:
            exemples = exemples.exclude(pk=ouvert)
        return super().get_queryset().filter(~models.Exists(exemples))


class VisiteTerrain(TenantModel):
    """Une visite technique terrain sur un lead (VT1)."""

    objects = VisiteManager()

    class Statut(models.TextChoices):
        BROUILLON = 'brouillon', 'Brouillon'
        EN_COURS = 'en_cours', 'En cours'
        TERMINEE = 'terminee', 'Terminée'
        VALIDEE = 'validee', 'Validée (feu vert)'
        A_REFAIRE = 'a_refaire', 'À refaire'
        ANNULEE = 'annulee', 'Annulée'

    class Assemblage(models.TextChoices):
        AUCUN = 'aucun', 'Aucun'
        EN_COURS = 'en_cours', 'En cours'
        OK = 'ok', 'Terminé'
        ECHEC = 'echec', 'Échec'

    #: Référence STRING (jamais la classe) : ``apps.visites.models`` n'importe
    #: AUCUN modèle de domaine — contrat ``independence`` d'import-linter (M3).
    lead = models.ForeignKey(
        'crm.Lead',
        # on_delete: composant du lead — une visite technique n'a aucun sens
        # sans le lead qu'elle documente (miroir de LeadActivity).
        on_delete=models.CASCADE,
        related_name='visites_terrain',
        verbose_name='Lead',
    )
    commercial = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True, blank=True,
        related_name='visites_terrain',
        verbose_name='Commercial terrain',
    )

    class Gabarit(models.TextChoices):
        TOITURE = 'toiture', 'Toiture'
        POINT_EAU = 'point_eau', "Relevé du point d'eau"
        #: CIQ600 (D-CIQ-5) — relevé d'un site professionnel (commercial ou
        #: industriel) : socle commun + BT, zones de toiture répétables.
        CI = 'ci', 'Relevé commerce / industrie'

    statut = models.CharField(
        max_length=12, choices=Statut.choices, default=Statut.BROUILLON,
        verbose_name='Statut de la visite')
    #: AGR412 (D-AGR-4) — la checklist de LA visite : ``toiture`` (historique)
    #: ou ``point_eau`` (relevé du point d'eau d'un lead agricole, qui
    #: REMPLACE la checklist toiture). Fixé par ``services.planifier_visite``
    #: d'après le type du lead, recalculé tant que la visite est brouillon.
    gabarit = models.CharField(
        max_length=12, choices=Gabarit.choices, default=Gabarit.TOITURE,
        verbose_name='Gabarit de visite')
    date_prevue = models.DateField(
        null=True, blank=True, verbose_name='Date prévue')
    #: AVIS1 (D-VIS-1) — le CRÉNEAU du rendez-vous : heure de début (heure
    #: locale du projet) et durée en minutes. NULL = visite « sans heure »
    #: (journée entière au calendrier). La durée par défaut d'un gabarit vit
    #: dans ``services.DUREE_PAR_DEFAUT_MIN``, jamais recopiée ailleurs.
    heure_debut = models.TimeField(
        null=True, blank=True, verbose_name='Heure de début')
    duree_minutes = models.PositiveSmallIntegerField(
        null=True, blank=True, verbose_name='Durée prévue (minutes)')
    date_realisee = models.DateTimeField(
        null=True, blank=True, verbose_name='Date de réalisation')
    notes = models.TextField(
        blank=True, default='', verbose_name='Notes de visite')
    #: ACVI55 — le texte libre du TERRAIN (wizard), seul lu par ``retour_visite`` ;
    #: ``notes`` reste la planification et le journal des lignes système.
    retour_terrain = models.TextField(
        blank=True, default='', verbose_name='Retour terrain')
    #: Mesures saisies, par catégorie de la checklist :
    #: ``{'toiture': {'longueur_m': 12.5, …}, 'tableau': {…}}``.
    mesures = models.JSONField(
        default=dict, blank=True, verbose_name='Mesures relevées')
    #: Clé MinIO de l'image de toit ASSEMBLÉE (VT9), vide tant qu'absente.
    photo_toit_key = models.CharField(
        max_length=500, blank=True, default='',
        verbose_name='Clé MinIO du toit assemblé')
    assemblage_etat = models.CharField(
        max_length=10, choices=Assemblage.choices, default=Assemblage.AUCUN,
        verbose_name="État de l'assemblage")
    assemblage_erreur = models.TextField(
        blank=True, default='', verbose_name="Erreur d'assemblage")
    #: ACEL77 — horodatage de la dernière demande d'assemblage (posé par
    #: l'action) ; sert à passer « en cours » → « échec » si la tâche est tuée.
    assemblage_demande_le = models.DateTimeField(
        null=True, blank=True, verbose_name="Assemblage demandé le")
    #: VT11 — drapage de l'image assemblée sur le contour du toit :
    #: ``{'coins': [[lat, lng] × 4]}``. NULL tant que non calé.
    texture_calage = models.JSONField(
        null=True, blank=True, verbose_name='Calage de la texture')
    # ── VTA6 — PROGRESSION TERRAIN (horodatages SERVEUR) ────────────────
    #
    # Deux jalons au pouce, posés par les actions ``demarrer-route`` et
    # ``arriver``. L'heure vient TOUJOURS du serveur : un téléphone dont
    # l'horloge dérive (ou qu'on avance exprès) ne doit pas pouvoir écrire
    # une heure d'arrivée. NULL tant que le jalon n'est pas franchi — jamais
    # une valeur par défaut qui ferait croire à un passage.
    en_route_le = models.DateTimeField(
        null=True, blank=True, verbose_name='Départ vers le site')
    arrivee_le = models.DateTimeField(
        null=True, blank=True, verbose_name='Arrivée sur le site')
    #: AVIS7 — position FACULTATIVE envoyée par le téléphone au pointage de
    #: l'arrivée (jamais exigée ; NULL = non envoyée). Même précision que
    #: ``VisiteMedia.gps_lat/gps_lng``.
    arrivee_lat = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True,
        verbose_name="Latitude à l'arrivée")
    arrivee_lng = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True,
        verbose_name="Longitude à l'arrivée")
    arrivee_precision_m = models.PositiveIntegerField(
        null=True, blank=True, verbose_name="Précision GPS à l'arrivée (m)")
    # ── VISITE-CADENCE — LA QUALIFICATION DE FIN DE VISITE ──────────────────
    #
    # Ordre fondateur du 15/09/2026 : le commercial terrain QUALIFIE le client
    # avant de repartir, et cette lecture remonte dans l'historique du lead.
    # C'est le seul moment où quelqu'un a vu le client chez lui : « il est
    # chaud », « il décide avec sa femme », « il compare deux devis » ne
    # s'écrivent nulle part ailleurs, et c'est précisément ce que le
    # responsable doit savoir avant de rappeler.
    #
    # JSON à VOCABULAIRE FERMÉ (whitelist serveur dans
    # ``visites.qualification`` : chaque valeur inconnue est refusée en
    # nommant son champ). Un JSONField plutôt que huit colonnes : c'est une
    # FICHE de lecture commerciale qui évoluera avec le discours du fondateur,
    # pas un référentiel sur lequel on requête. NULL tant que le terrain n'a
    # rien saisi — jamais un dict de valeurs par défaut qui ferait croire à
    # une qualification faite.
    qualification = models.JSONField(
        null=True, blank=True, verbose_name='Qualification de fin de visite')
    # ── CIQ604 — LE FEU VERT HORODATÉ (posé SERVEUR par ``valider_visite``) ──
    #
    # NULL tant que la visite n'est pas validée, et pour toute visite validée
    # AVANT cette tâche (D-CIQ-21 : aucune reprise des anciennes — jamais une
    # date inventée à la place).
    validee_le = models.DateTimeField(
        null=True, blank=True, verbose_name='Validée le')
    validee_par = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        # on_delete: l'auteur du feu vert peut quitter la société ; la visite
        # et sa date restent (la trace « validée le … » ne disparaît pas).
        on_delete=models.SET_NULL,
        null=True, blank=True,
        related_name='visites_validees',
        verbose_name='Validée par',
    )
    # ── AVIS29 (D-VIS-4) — LA SIGNATURE FACULTATIVE DU CLIENT ────────────────
    #
    # Rangée comme l'image de toit (``records.storage``, proxy Django en
    # lecture) ; ``signee_le`` est posé par le SERVEUR. Vide / NULL tant que le
    # client n'a pas signé — jamais une signature supposée.
    signature_client_key = models.CharField(
        max_length=500, blank=True, default='',
        verbose_name='Clé de stockage de la signature du client')
    signature_nom = models.CharField(
        max_length=120, blank=True, default='',
        verbose_name='Nom du signataire')
    signee_le = models.DateTimeField(
        null=True, blank=True, verbose_name='Signée le')

    class Meta:
        # Table PHYSIQUE historique — le move ne déplace AUCUNE donnée.
        db_table = 'crm_visiteterrain'
        verbose_name = 'Visite technique terrain'
        verbose_name_plural = 'Visites techniques terrain'
        ordering = ['-date_prevue', '-id']
        indexes = [
            models.Index(fields=['company', 'statut'],
                         name='crm_vterr_comp_statut_idx'),
            models.Index(fields=['company', 'commercial'],
                         name='crm_vterr_comp_com_idx'),
        ]

    def __str__(self):
        return f'Visite {self.pk} — {self.lead_id} ({self.statut})'

    @property
    def modifiable(self):
        """Une visite VALIDÉE (feu vert, VT3) ou ANNULÉE (ACVI66) est gelée."""
        return self.statut not in (self.Statut.VALIDEE, self.Statut.ANNULEE)

    @property
    def raison_lecture_seule(self):
        """Phrase FR expliquant le gel, ou chaîne vide si modifiable."""
        if self.modifiable:
            return ''
        if self.statut == self.Statut.ANNULEE:
            return ('Visite annulée : elle est en lecture seule. Planifier une '
                    'nouvelle visite si le client revient.')
        return ("Visite validée par le bureau d'études : elle est en lecture "
                'seule. Demander un renvoi pour la rouvrir.')


class VisiteMedia(TenantModel):
    """Une photo rattachée à un SLOT de la checklist d'une visite (VT1)."""

    visite = models.ForeignKey(
        VisiteTerrain,
        on_delete=models.CASCADE,  # on_delete: composant du parent (la visite)
        related_name='medias',
        verbose_name='Visite',
    )
    attachment = models.ForeignKey(
        'records.Attachment',
        # on_delete: le média EST le fichier — sans sa pièce jointe il ne
        # resterait qu'une tuile vide qui ferait mentir la complétude.
        on_delete=models.CASCADE,
        related_name='visite_medias',
        verbose_name='Pièce jointe',
    )
    slot_code = models.CharField(
        max_length=60, verbose_name='Slot de checklist')
    commentaire = models.TextField(
        blank=True, default='', verbose_name='Commentaire')
    a_refaire = models.BooleanField(
        default=False, verbose_name='À refaire')
    motif_refaire = models.TextField(
        blank=True, default='', verbose_name='Motif du renvoi')
    gps_lat = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True,
        verbose_name='Latitude de la prise de vue')
    gps_lng = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True,
        verbose_name='Longitude de la prise de vue')
    #: AVIS150 — qui a pris la photo : le terrain (technicien, commercial) ou
    #: le CLIENT lui-même par le lien de pré-visite. Une photo du client est
    #: montrée au terrain et en revue, mais ne remplit JAMAIS un emplacement
    #: (la complétude ne compte que les photos du terrain).
    PROVENANCE_TERRAIN = 'terrain'
    PROVENANCE_CLIENT = 'client'
    provenance = models.CharField(
        max_length=10, default=PROVENANCE_TERRAIN,
        choices=[(PROVENANCE_TERRAIN, 'Terrain'),
                 (PROVENANCE_CLIENT, 'Client (pré-visite)')],
        verbose_name='Provenance de la photo')
    # AVIS44 — annotation (flèches, cercles, traits, texte) : une COUCHE
    # vectorielle à part, coordonnées en fractions de l'image (forme validée
    # par ``annotation.valider``). La pièce jointe d'origine n'est JAMAIS
    # retouchée ; ``None`` = photo sans annotation.
    annotation = models.JSONField(
        null=True, blank=True, default=None,
        verbose_name='Annotation de la photo')

    class Meta:
        # Table PHYSIQUE historique — le move ne déplace AUCUNE donnée.
        db_table = 'crm_visitemedia'
        verbose_name = 'Photo de visite'
        verbose_name_plural = 'Photos de visite'
        ordering = ['id']
        indexes = [
            models.Index(fields=['visite', 'slot_code'],
                         name='crm_vmedia_visite_slot_idx'),
        ]

    def __str__(self):
        return f'{self.slot_code} — visite {self.visite_id}'


def _jeton_pre_visite():
    import secrets

    return secrets.token_urlsafe(32)


def _expiration_pre_visite():
    from datetime import timedelta

    from django.utils import timezone

    return timezone.now() + timedelta(days=PreVisiteLien.DUREE_JOURS)


class PreVisiteLien(TenantModel):
    """AVIS150 — lien PUBLIC de pré-visite à distance (pratique Arka 360 /
    Tesla / SunPower / SiteCapture) : le client photographie son compteur, son
    tableau électrique et son toit, et répond à quelques questions, avant le
    passage du technicien.

    Même mécanisme sûr que ``ventes.ShareLink`` : jeton long et imprévisible
    (``secrets.token_urlsafe(32)``, 256 bits), expirant, révocable ; le jeton
    ne donne accès qu'à CETTE visite, jamais à un identifiant devinable ni à
    une autre fiche. Un seul lien actif par visite (``pre_visite.py``)."""

    DUREE_JOURS = 14

    visite = models.ForeignKey(
        VisiteTerrain,
        on_delete=models.CASCADE,  # on_delete: le lien n'a pas de sens sans sa visite
        related_name='pre_visite_liens',
        verbose_name='Visite')
    token = models.CharField(
        max_length=64, unique=True, default=_jeton_pre_visite,
        editable=False, verbose_name='Jeton')
    expires_at = models.DateTimeField(
        default=_expiration_pre_visite, verbose_name='Expire le')
    revoque_le = models.DateTimeField(
        null=True, blank=True, verbose_name='Révoqué le')
    cree_par = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,  # on_delete: garder le lien si l'auteur part
        null=True, blank=True, related_name='+',
        verbose_name='Créé par')
    reponses = models.JSONField(
        default=dict, blank=True, verbose_name='Réponses du client')
    reponses_le = models.DateTimeField(
        null=True, blank=True, verbose_name='Réponses reçues le')
    ouvert_le = models.DateTimeField(
        null=True, blank=True, verbose_name='Première ouverture')

    class Meta:
        verbose_name = 'Lien de pré-visite'
        verbose_name_plural = 'Liens de pré-visite'
        ordering = ['-id']

    def __str__(self):
        return f'Pré-visite — visite {self.visite_id}'

    @property
    def is_valid(self):
        """Non révoqué et non expiré (contrat d'expiry YRBAC9)."""
        from django.utils import timezone

        return self.revoque_le is None and self.expires_at > timezone.now()
