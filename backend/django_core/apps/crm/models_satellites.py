"""Autour d'un lead : rendez-vous, points de contact, profil de site, vues
enregistrées, liste d'opposition.

Move only (L5F-057) : corps inchangés, même ``app_label`` (``crm``), mêmes tables :
aucune migration. ``apps.crm.models`` les ré-exporte tout en bas du fichier ;
ce module n'est jamais importé avant lui.
"""
from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

from core.models import TenantModel

from .models import Client, Lead


class Appointment(models.Model):
    """QJ20 — Rendez-vous (visite commerciale/technique) planifié sur un lead.

    Modèle additif. Un lead peut avoir plusieurs rendez-vous ; le statut suit
    le cycle de vie (planifié → confirmé → effectué / annulé). Company scopé :
    un rendez-vous appartient à la société du lead. La date planifiée est
    stockée en UTC (convention Django) ; l'UI affiche l'heure locale marocaine
    (Africa/Casablanca).

    RAMADAN-AWARE PACING (``ramadan_pacing``): champ booléen sur la société
    (voir ``Appointment.RAMADAN_AVOID_HOURS``) — quand activé, les rappels
    ne sont PAS envoyés pendant la plage horaire iftar-sensible (défaut :
    18 h – 21 h Casablanca). Le service de rappel consulte ce drapeau avant
    d'envoyer. Aucune dépendance externe : le drapeau est simplement posé par
    l'utilisateur dans les réglages, et la logique est documentée ici.
    """

    # Heures (locales Casablanca) à éviter quand le drapeau Ramadan est actif.
    # Plage iftar-sensible (simplifié : 18h–21h). Documenté ici pour référence.
    RAMADAN_AVOID_START_H = 18
    RAMADAN_AVOID_END_H = 21

    class Statut(models.TextChoices):
        PLANIFIE = 'planifie', 'Planifié'
        CONFIRME = 'confirme', 'Confirmé'
        EFFECTUE = 'effectue', 'Effectué'
        ANNULE = 'annule', 'Annulé'
        # PUB37 — additif, DISTINCT d'ANNULE : le prospect ne s'est jamais
        # présenté (vs un RDV annulé À L'AVANCE). Une annonce qui génère des
        # RDV fantômes coûte cher avant que le coût-par-signature ne le
        # montre — signal qualité intermédiaire par variante (adsengine).
        NO_SHOW = 'no_show', 'Absent (no-show)'

    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True,
        blank=True,
        related_name='appointments',
    )
    lead = models.ForeignKey(
        'crm.Lead',
        on_delete=models.CASCADE,  # on_delete: Appointment est le détail de Lead — n'existe pas sans lui
        related_name='appointments',
        verbose_name='Lead',
    )
    scheduled_at = models.DateTimeField(
        verbose_name='Date et heure planifiées',
        help_text='Heure UTC ; affichée en Africa/Casablanca dans l\'UI.',
    )
    statut = models.CharField(
        max_length=10,
        choices=Statut.choices,
        default=Statut.PLANIFIE,
        verbose_name='Statut',
    )
    notes = models.TextField(
        blank=True, null=True,
        verbose_name='Notes de visite',
    )
    # Whether a reminder has already been dispatched (idempotency guard for
    # the beat job — prevents double-sending if the job fires twice).
    reminder_sent = models.BooleanField(
        default=False,
        verbose_name='Rappel envoyé',
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='appointments_crees',
        verbose_name='Créé par',
    )
    date_creation = models.DateTimeField(auto_now_add=True)
    date_modification = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Rendez-vous'
        verbose_name_plural = 'Rendez-vous'
        ordering = ['scheduled_at']
        indexes = [
            models.Index(fields=['company', 'scheduled_at'],
                         name='crm_appt_co_sched_idx'),
            models.Index(fields=['lead', 'statut'],
                         name='crm_appt_lead_stat_idx'),
        ]

    def __str__(self):
        return (
            f'RDV #{self.pk} — lead {self.lead_id} '
            f'le {self.scheduled_at:%Y-%m-%d %H:%M} ({self.statut})'
        )


class PointContact(models.Model):
    """FG204 — Tableau d'attribution multi-touch : journal des points de contact.

    Au-delà du first-touch (``Lead.canal``/``Lead.source``), on consigne CHAQUE
    point de contact du parcours d'un lead — publicité Meta → site web →
    WhatsApp → signature — pour une attribution multi-touch (qui a vraiment
    amené, puis converti, le lead).

    Additif et borné société : un enregistrement appartient à la société du lead
    (posée côté serveur, jamais lue du corps de requête — multi-tenant). Le
    ``canal`` réutilise le vocabulaire ``Lead.Canal`` (meta_ads/whatsapp_ctwa/
    site_web/reference/telephone/walk_in/autre), donc aucun nouveau jeu de
    valeurs n'est inventé. ``cout`` est optionnel (canaux payants : Meta Ads…).
    """

    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True,
        blank=True,
        related_name='points_contact',
    )
    lead = models.ForeignKey(
        'crm.Lead',
        on_delete=models.CASCADE,  # on_delete: PointContact est le détail de Lead — n'existe pas sans lui
        related_name='points_contact',
        verbose_name='Lead',
    )
    # Canal du point de contact — réutilise STRICTEMENT le vocabulaire
    # Lead.Canal (max_length=20 couvre la plus longue clé, 'whatsapp_ctwa').
    canal = models.CharField(
        max_length=20,
        choices=Lead.Canal.choices,
        verbose_name='Canal',
    )
    # Source/détail libre du canal (ex. nom de la campagne Meta, page web).
    source = models.CharField(
        max_length=200, blank=True, null=True,
        verbose_name='Source',
    )
    # Date/heure du point de contact (défaut : maintenant à la création).
    date_contact = models.DateTimeField(
        verbose_name='Date du contact',
    )
    # Rang explicite dans le parcours (1, 2, 3…) — pose l'ordre du journal
    # même quand deux contacts partagent la même date.
    ordre = models.PositiveIntegerField(
        default=0,
        verbose_name='Ordre / séquence',
    )
    # Note libre sur ce point de contact.
    detail = models.TextField(blank=True, null=True, verbose_name='Détail')
    # Coût du point de contact pour les canaux payants (Meta Ads…). Optionnel.
    cout = models.DecimalField(
        max_digits=12, decimal_places=2,
        null=True, blank=True,
        validators=[MinValueValidator(0)],
        verbose_name='Coût',
        help_text='Coût du point de contact (canaux payants). Vide si gratuit.',
    )
    # Traçabilité : qui a saisi le point de contact (forcé côté serveur) + quand.
    saisi_par = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True, blank=True,
        related_name='points_contact_saisis',
        verbose_name='Saisi par',
    )
    saisi_le = models.DateTimeField(auto_now_add=True)
    date_modification = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Point de contact'
        verbose_name_plural = 'Points de contact'
        # Journal chronologique : par ordre explicite puis date de contact.
        ordering = ['ordre', 'date_contact', 'id']
        indexes = [
            # Nom d'index ≤ 30 chars (règle CI-enforced).
            models.Index(fields=['company', 'lead'],
                         name='crm_ptcontact_co_lead_idx'),
        ]

    def __str__(self):
        return (
            f'Point de contact {self.get_canal_display()} '
            f'(lead {self.lead_id})'
        )


class SiteProfile(models.Model):
    """DC12 — profil site/énergie RÉUTILISABLE, attaché au client.

    Aujourd'hui le profil énergétique et toiture est re-saisi à chaque devis
    (surtout pour les devis SANS lead, qui n'ont nulle part où puiser ces
    valeurs). Ce modèle est la SOURCE UNIQUE par client : saisi une fois, le
    générateur de devis le pré-remplit ensuite (consommé via
    ``selectors.site_profile_for_client``).

    Les taxonomies (raccordement, type de toiture, orientation, ombrage…) sont
    RÉUTILISÉES depuis ``Lead`` — jamais redéclarées ici — pour éviter une
    seconde liste de choix divergente. Borné société ; un seul profil par
    client (OneToOne). Tous les champs sont optionnels et additifs.
    """
    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True,
        related_name='site_profiles',
    )
    client = models.OneToOneField(
        Client,
        on_delete=models.CASCADE,  # on_delete: profil de site du client — n'existe pas sans lui
        related_name='site_profile',
        verbose_name='Client',
    )

    # ── Profil énergétique (mêmes champs que Lead) ──
    facture_hiver = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True)
    facture_ete = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True)
    ete_differente = models.BooleanField(default=False)
    conso_mensuelle_kwh = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True)
    tranche_onee = models.CharField(max_length=100, blank=True, null=True)
    raccordement = models.CharField(
        max_length=12, choices=Lead.Raccordement.choices,
        blank=True, null=True)
    regularisation_8221 = models.BooleanField(default=False)
    # CAD145 (21/09/2026) — dupliqué AVEC INTENTION, pas une divergence : ce
    # champ vit au niveau CLIENT (réutilisable sur un futur devis SANS lead,
    # raison d'être de ce modèle — voir la docstring de la classe), tandis que
    # `Lead.type_installation` est le champ PRÉ-SALE que lisent seuls le
    # scoring, les playbooks et les textes de segment pendant la cadence.
    # Aucun code ne lit CE champ-ci pour ces trois usages (`grep -rn
    # SiteProfile backend/django_core/apps/crm/scoring.py
    # backend/django_core/apps/crm/services.py` = vide) ; il ne sert QUE le
    # pré-remplissage du générateur de devis (`selectors.site_profile_for_client`).
    type_installation = models.CharField(
        max_length=20, choices=Lead.TypeInstallation.choices,
        blank=True, null=True)

    # ── Pompage solaire (clients Agricole) ──
    # AGR401 — ancienne colonne CV, renommée : la pompe ACTUELLE (même copie que
    # ``Lead.pompe_actuelle_cv``).
    pompe_actuelle_cv = models.DecimalField(
        max_digits=6, decimal_places=2, null=True, blank=True,
        verbose_name='Pompe actuelle (CV)')
    pompe_hmt_m = models.DecimalField(
        max_digits=8, decimal_places=2, null=True, blank=True)
    pompe_debit_m3h = models.DecimalField(
        max_digits=8, decimal_places=2, null=True, blank=True)

    # ── Toiture & site ──
    type_toiture = models.CharField(
        max_length=20, choices=Lead.TypeToiture.choices,
        blank=True, null=True)
    surface_toiture_m2 = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True)
    orientation = models.CharField(
        max_length=12, choices=Lead.Orientation.choices,
        blank=True, null=True)
    inclinaison_deg = models.DecimalField(
        max_digits=5, decimal_places=2, null=True, blank=True)
    ombrage = models.CharField(
        max_length=12, choices=Lead.Ombrage.choices, blank=True, null=True)
    ombrage_notes = models.TextField(blank=True, null=True)

    # ── Localisation du site (pour devis sans lead) ──
    gps_lat = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True,
        validators=[MinValueValidator(-90), MaxValueValidator(90)])
    gps_lng = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True,
        validators=[MinValueValidator(-180), MaxValueValidator(180)])

    # Traçabilité (forcée côté serveur).
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='+')
    date_creation = models.DateTimeField(auto_now_add=True)
    date_modification = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Profil site'
        verbose_name_plural = 'Profils site'
        ordering = ['-date_modification']

    def __str__(self):
        return f'Profil site (client {self.client_id})'


class SavedView(TenantModel):
    """LB48 — vue enregistrée PERSONNELLE (un utilisateur, une page).

    Mémorise un jeu de filtres + une disposition de vue (ex. Kanban vs liste)
    pour une page donnée (``page`` = clé applicative libre, ex. ``crm.leads``),
    propre à l'utilisateur qui l'a créée — jamais partagée entre utilisateurs
    (contrairement à un futur « vues d'équipe »). Société ET utilisateur sont
    TOUJOURS posés côté serveur (jamais lus du corps de requête, cf.
    ``SavedViewViewSet``). ``rank`` ordonne les vues d'un utilisateur pour une
    page (0 = première/défaut) ; l'action ``reorder`` les réassigne en bloc.
    """
    # SCA4 — `company` + timestamps hérités de core.models.TenantModel
    # (accesseur inverse par défaut : company.crm_savedview_set).
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE,
        # on_delete: vue personnelle, sans objet sans son propriétaire
        related_name='crm_vues_enregistrees')
    page = models.CharField(
        max_length=64,
        help_text="Clé applicative de la page (ex. 'crm.leads').")
    name = models.CharField(max_length=80, verbose_name='Nom')
    rank = models.PositiveIntegerField(
        default=0, verbose_name='Rang',
        help_text='0 = première/vue par défaut.')
    payload = models.JSONField(
        default=dict, blank=True,
        help_text="Contenu de la vue : {filters, view}.")

    class Meta:
        verbose_name = 'Vue enregistrée'
        verbose_name_plural = 'Vues enregistrées'
        ordering = ['rank', 'id']
        constraints = [
            models.UniqueConstraint(
                fields=['user', 'page', 'name'],
                name='crm_sv_uniq_user_page_name',
            ),
        ]

    def __str__(self):
        return f'{self.page} — {self.name} ({self.user_id})'


# ── ACRM62 (D-ACRM-5 (2)=(a)) — LISTE D'OPPOSITION PAR EMPREINTE ─────────────
# À l'effacement (DSR ou rétention, chemin unique ``dsr_provider.anonymiser_lead``)
# d'un lead « ne plus contacter », SEULE une empreinte de son e-mail et de son
# téléphone survit : HMAC-SHA256 clé serveur de la valeur normalisée
# (``leads_doublons.empreintes_contact``) — aucune valeur en clair, aucune FK
# vers ``Lead``. Un lead qui naît plus tard avec l'une de ces empreintes naît
# « ne plus contacter » (``Lead.save``) : il n'entre dans aucune prospection
# automatique. Un lead NON opposé effacé ne laisse rien.
class EmpreinteOpposition(TenantModel):
    """Empreinte hachée d'un contact opposé puis effacé (par société)."""

    class Nature(models.TextChoices):
        EMAIL = 'email', 'E-mail'
        TELEPHONE = 'telephone', 'Téléphone'

    nature = models.CharField(max_length=10, choices=Nature.choices)
    empreinte = models.CharField(max_length=64)

    class Meta:
        verbose_name = "Empreinte d'opposition"
        verbose_name_plural = "Empreintes d'opposition"
        constraints = [
            models.UniqueConstraint(
                fields=['company', 'nature', 'empreinte'],
                name='crm_empreinte_opposition_uniq'),
        ]

    def __str__(self):
        return f'{self.nature}:{self.empreinte[:8]}…'
