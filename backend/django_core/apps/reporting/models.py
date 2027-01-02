# Le reporting agrège les modèles des autres apps — historiquement aucun modèle
# propre. N79 introduit SavedReport ; FG96 ajoute DashboardConfig (config de
# tableau de bord par utilisateur / palier de rôle).
from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

from core.models import TenantModel


class SavedReport(models.Model):
    """N79 — Rapport sauvegardé + planification d'envoi par email.

    Multi-tenant : `company` est posée CÔTÉ SERVEUR (jamais lue du corps de
    requête) ; toutes les requêtes sont bornées à la société de l'utilisateur.
    `definition` (JSON) porte les paramètres du rapport (période, filtres…) ;
    `target_kind` choisit quel rapport rendre. `schedule` décide de la cadence
    d'envoi automatique. ADDITIF : NULL/valeurs par défaut = inerte
    (`schedule='none'` → la tâche planifiée ne l'envoie jamais)."""

    class TargetKind(models.TextChoices):
        SALES = 'sales', 'Ventes'
        STOCK = 'stock', 'Stock'
        SERVICE = 'service', 'Service'
        # NTDATA38 — un abonnement peut viser ce que l'utilisateur a CONSTRUIT
        # lui-même, pas seulement les 3 rapports figés : un tableau de bord
        # (rendu PDF) ou une requête sauvegardée (rendue XLSX). La cible est
        # désignée par `cible_id` — un identifiant, jamais un FK dur : le
        # rapport survit à la suppression de sa cible (il devient simplement
        # inexécutable, et l'historique d'envoi le dit).
        DASHBOARD = 'dashboard', 'Tableau de bord'
        QUERY = 'query', 'Requête sauvegardée'
        # D16 — un rapport croisé du constructeur (``RapportDefinition``).
        RAPPORT = 'rapport', 'Rapport croisé'

    #: NTDATA37 — cibles qui exigent un `cible_id` (les 3 rapports figés n'en
    #: ont pas : ils sont définis par leur seul `target_kind`).
    KINDS_AVEC_CIBLE = ('dashboard', 'query', 'rapport')

    class Schedule(models.TextChoices):
        NONE = 'none', 'Aucune'
        DAILY = 'daily', 'Quotidien'
        WEEKLY = 'weekly', 'Hebdomadaire'
        # NTDATA38 — cadence mensuelle : part le `jour_du_mois` configuré,
        # à `heure_envoi` si elle est posée.
        MONTHLY = 'monthly', 'Mensuel'

    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True, blank=True, related_name='saved_reports')
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,  # on_delete: auteur informatif du rapport — le rapport reste partageable sans lui
        null=True, blank=True, related_name='saved_reports')
    name = models.CharField(max_length=255)
    # Paramètres du rapport (période/filtres). Forme libre, défaut objet vide.
    definition = models.JSONField(default=dict, blank=True)
    target_kind = models.CharField(
        max_length=20, choices=TargetKind.choices, default=TargetKind.SALES)
    # NTDATA37 — identifiant de la CIBLE quand `target_kind` en exige une
    # (`core.Dashboard` ou `core.SavedQuery`). NULL = les 3 rapports figés
    # historiques : aucun abonnement existant ne change. Identifiant NU et pas
    # FK : `reporting` est un satellite qui ne doit pas imposer une cascade de
    # suppression à `core`, et un rapport dont la cible a disparu doit survivre
    # pour que son historique d'envois reste lisible.
    cible_id = models.PositiveIntegerField(
        'Cible', null=True, blank=True,
        help_text='Identifiant du tableau de bord ou de la requête '
                  'sauvegardée visée. Vide pour les rapports Ventes / Stock / '
                  'Service.')
    schedule = models.CharField(
        max_length=10, choices=Schedule.choices, default=Schedule.NONE)
    # NTDATA38 — fenêtre d'envoi. `heure_envoi` NULL = comportement HISTORIQUE
    # (« à l'heure où le planificateur passe ») : les rapports existants ne
    # changent pas d'un iota. Renseignée (0-23, heure de Casablanca), elle
    # borne l'envoi à cette heure-là.
    heure_envoi = models.PositiveSmallIntegerField(
        'Heure d\'envoi', null=True, blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(23)],
        help_text='Heure locale (0-23) à laquelle envoyer. Vide = à l\'heure '
                  'de passage du planificateur (comportement historique).')
    # Jour du mois pour la cadence mensuelle. Borné à 28 pour qu'un rapport
    # mensuel tombe TOUS les mois (février compris) — jamais de mois sauté.
    jour_du_mois = models.PositiveSmallIntegerField(
        'Jour du mois', default=1,
        validators=[MinValueValidator(1), MaxValueValidator(28)],
        help_text='Jour d\'envoi de la cadence mensuelle (1-28).')
    # NTDATA39 — canal de diffusion. `email` = comportement historique (pièce
    # jointe .xlsx). `whatsapp` envoie un LIEN tokenisé (jamais la pièce
    # jointe) et reste un NO-OP total tant que le canal BSP n'est pas armé.
    CANAL_EMAIL = 'email'
    CANAL_WHATSAPP = 'whatsapp'
    CANAL_CHOICES = [
        (CANAL_EMAIL, 'Email'),
        (CANAL_WHATSAPP, 'WhatsApp'),
    ]
    canal = models.CharField(
        'Canal', max_length=10, choices=CANAL_CHOICES, default=CANAL_EMAIL)
    # Destinataires : une ou plusieurs adresses (séparées par virgule/point-virgule
    # ou retour à la ligne). Vide → aucun envoi (NO-OP).
    recipients = models.TextField(blank=True, default='')
    # Numéros WhatsApp du canal `whatsapp` (même séparateurs que `recipients`) :
    # ceux de comptes internes actifs de la société, contrôlés à l'envoi.
    # Séparés des emails : un numéro n'est pas une adresse, les mélanger dans
    # un seul champ enverrait n'importe quoi à n'importe qui.
    destinataires_whatsapp = models.TextField(
        'Numéros WhatsApp', blank=True, default='')
    # Dernier envoi réussi (anti-doublon léger / traçabilité). NULL = jamais.
    last_sent_at = models.DateTimeField(null=True, blank=True)
    # FG91 — épingle le rapport comme carte sur le tableau de bord. ADDITIF,
    # default False = aucun changement de comportement pour les rapports existants.
    pinned = models.BooleanField(default=False)
    # AUD803 — RÉVOCATION du lien public tokenisé. L'en-tête de
    # ``diffusion_views`` fonde tout le dispositif sur « un .xlsx qui circule ne
    # se révoque pas »… alors que le LIEN ne se révoquait pas davantage :
    # ``resolve_report_token`` ne faisait qu'un ``filter(pk=…).first()``, sans
    # aucun état révocable — seule l'expiration à 7 jours bornait l'exposition
    # d'un lien transféré (catalogue + stocks + funnel leads, en AllowAny).
    # ADDITIF, NULL = jamais révoqué : aucun lien existant ne change.
    partage_revoque_le = models.DateTimeField(
        'Partage révoqué le', null=True, blank=True,
        help_text='Renseigné, tout lien public de ce rapport cesse '
                  'immédiatement de servir (404), sans attendre son '
                  'expiration.')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Rapport sauvegardé'
        verbose_name_plural = 'Rapports sauvegardés'
        ordering = ['-created_at', '-id']
        indexes = [
            models.Index(fields=['company', 'schedule']),
        ]

    def __str__(self):
        return f'{self.name} ({self.get_target_kind_display()})'

    @staticmethod
    def _split_destinataires(raw):
        parts = []
        for chunk in (raw or '').replace(';', ',').replace('\n', ',').split(','):
            valeur = chunk.strip()
            if valeur:
                parts.append(valeur)
        return parts

    def recipient_list(self):
        """Adresses email destinataires, nettoyées. Liste vide si aucune."""
        return self._split_destinataires(self.recipients)

    def whatsapp_list(self):
        """NTDATA39 — numéros WhatsApp destinataires. Liste vide si aucun."""
        return self._split_destinataires(self.destinataires_whatsapp)

    @property
    def partage_actif(self):
        """AUD803 — vrai tant que le lien public de ce rapport n'est pas
        révoqué. Consulté par ``diffusion_views.resolve_report_token``."""
        return self.partage_revoque_le is None

    # ── NTDATA37 — cible construite par l'utilisateur (dashboard / requête) ──
    def clean(self):
        """Un abonnement dit CLAIREMENT ce qu'il envoie.

        Erreur portée par le CHAMP fautif : une cible ``dashboard``/``query``
        SANS ``cible_id`` n'a rien à rendre — l'accepter produirait un
        abonnement qui échoue silencieusement chaque semaine.
        """
        from django.core.exceptions import ValidationError

        if (self.target_kind in self.KINDS_AVEC_CIBLE
                and self.cible_id is None):
            raise ValidationError({
                'cible_id': 'Choisissez le %s à envoyer.'
                            % self.get_target_kind_display().lower()})

    def resoudre_cible(self):
        """Le tableau de bord, la requête ou le rapport croisé visé, DANS la société.

        Renvoie ``None`` quand le rapport ne vise pas de cible, quand la cible
        a été supprimée, ou quand elle appartient à une autre société — jamais
        d'exception : un abonnement dont la cible a disparu doit rester
        consultable (et son historique d'envois lisible) plutôt que de faire
        tomber l'écran.
        """
        from core.models import Dashboard, SavedQuery

        modeles = {self.TargetKind.RAPPORT: RapportDefinition,
                   self.TargetKind.DASHBOARD: Dashboard,
                   self.TargetKind.QUERY: SavedQuery}
        modele = modeles.get(self.target_kind)
        if modele is None or self.cible_id is None:
            return None
        return modele.objects.filter(pk=self.cible_id,
                                     company=self.company).first()


class AccesRapportPartage(TenantModel):
    """AUD803 — trace d'accès au LIEN PUBLIC d'un rapport partagé.

    Une ligne par résolution RÉUSSIE d'un jeton de partage
    (``/api/django/reporting/rapports-partages/<token>/``, ``AllowAny``). Sans
    elle, un lien transféré dans un groupe WhatsApp exposait catalogue, stocks
    et funnel leads pendant sept jours SANS AUCUNE trace côté serveur au-delà
    du throttle par IP : impossible de savoir qu'il fallait révoquer, ni depuis
    quand.

    Journal en LECTURE SEULE (aucun endpoint d'écriture) ; ``company`` est
    posée côté serveur depuis le rapport, jamais d'un corps de requête.
    """

    company = models.ForeignKey(
        'authentication.Company', on_delete=models.CASCADE,  # on_delete: tenant (societe)
        null=True, blank=True, related_name='acces_rapports_partages',
        verbose_name='Société')
    saved_report = models.ForeignKey(
        SavedReport, on_delete=models.CASCADE,  # on_delete: composition (parent-enfant)
        related_name='acces_partages', verbose_name='Rapport')
    ip = models.GenericIPAddressField('Adresse IP', null=True, blank=True)
    consulte_le = models.DateTimeField('Horodatage', auto_now_add=True)

    class Meta:
        verbose_name = 'Accès à un rapport partagé'
        verbose_name_plural = 'Accès aux rapports partagés'
        ordering = ['-consulte_le', '-id']
        indexes = [
            models.Index(fields=['company', 'saved_report'],
                         name='reporting_acces_co_rap_idx'),
            models.Index(fields=['saved_report', '-consulte_le'],
                         name='reporting_acces_rap_dt_idx'),
        ]

    def __str__(self):
        return f'{self.saved_report_id} · {self.ip or "?"} · {self.consulte_le}'


class EnvoiRapport(TenantModel):
    """NTDATA40 — journal de diffusion d'un rapport sauvegardé.

    UNE ligne par TENTATIVE d'envoi (email ou WhatsApp), réussie OU NON : sans
    ce journal, un rapport qui ne part plus est invisible — le destinataire ne
    sait pas qu'il n'a rien reçu, et l'admin n'a aucun motif à lire. Chaque
    échec porte donc son MOTIF en clair.

    Multi-tenant par le socle ``core.TenantModel`` (ARC1/SCA4) : `company` est
    posée CÔTÉ SERVEUR depuis le rapport source, jamais lue d'un corps de
    requête. Elle est REDÉCLARÉE ici pour rester NULLABLE comme celle de
    ``SavedReport`` — un rapport sans société doit quand même laisser une trace
    d'échec, sinon le seul cas où le journal compte est celui où il manque.
    Lecture seule côté API (un journal se consulte, il ne se corrige pas)."""

    class Canal(models.TextChoices):
        EMAIL = 'email', 'Email'
        WHATSAPP = 'whatsapp', 'WhatsApp'

    class Statut(models.TextChoices):
        ENVOYE = 'envoye', 'Envoyé'
        ECHEC = 'echec', 'Échec'
        NON_CONFIGURE = 'non_configure', 'Canal non configuré'
        SANS_DESTINATAIRE = 'sans_destinataire', 'Aucun destinataire'
        RIEN_A_ENVOYER = 'rien_a_envoyer', 'Rien à envoyer'

    company = models.ForeignKey(
        'authentication.Company', on_delete=models.CASCADE,  # on_delete: tenant (societe)
        null=True, blank=True, related_name='envois_rapports',
        verbose_name='Société')
    saved_report = models.ForeignKey(
        SavedReport, on_delete=models.CASCADE,  # on_delete: composition (parent-enfant)
        related_name='envois', verbose_name='Rapport')
    canal = models.CharField(
        'Canal', max_length=10, choices=Canal.choices, default=Canal.EMAIL)
    destinataires = models.TextField(
        'Destinataires', blank=True, default='',
        help_text='Adresses/numéros visés par cette tentative.')
    statut = models.CharField(
        'Statut', max_length=20, choices=Statut.choices,
        default=Statut.ENVOYE)
    erreur = models.TextField(
        'Motif', blank=True, default='',
        help_text="Motif lisible quand l'envoi n'a pas abouti.")
    envoye_le = models.DateTimeField('Horodatage', auto_now_add=True)
    # D16 — période couverte par cet envoi. ``periode_du`` vide : le rapport
    # est une situation « au » ``periode_au``.
    periode_du = models.DateField('Période du', null=True, blank=True)
    periode_au = models.DateField('Période au', null=True, blank=True)

    class Meta:
        verbose_name = 'Envoi de rapport'
        verbose_name_plural = 'Envois de rapport'
        ordering = ['-envoye_le', '-id']
        indexes = [
            models.Index(fields=['company', 'saved_report'],
                         name='reporting_envoi_co_rap_idx'),
            models.Index(fields=['company', 'statut'],
                         name='reporting_envoi_co_stat_idx'),
        ]

    def __str__(self):
        return f'{self.saved_report_id} · {self.canal} · {self.statut}'


# ── FG96 — Config tableau de bord par utilisateur / palier de rôle ───────────

# Ensemble complet des cartes disponibles sur le tableau de bord reporting.
# L'ordre ici est l'ordre d'affichage par défaut (clé = identifiant stable).
ALL_DASHBOARD_CARDS = [
    'kpis',
    'ca_mensuel',
    'top_produits',
    'statuts_factures',
    'conversion',
    'stock_alerte',
    'creances',
    'pipeline',
    'commercial',
    # WIR22 — badge du contrôle d'intégrité inter-documents (YSERV13) :
    # nombre d'anomalies détectées (GET /reporting/insights/integrite/).
    'integrite',
    # WIR100 — KPI fédérés (ARC40) : tuiles agrégées des providers
    # `kpi_providers` des modules actifs (GET /reporting/reports/kpi-federes/).
    'kpi_federes',
    # NTDATA21 — « Santé des données » : complétude globale, règles BLOQUANTES
    # en violation, doublons en attente de décision
    # (GET /dataquality/sante/). La carte se MASQUE d'elle-même tant que la
    # société n'a déclaré aucune règle de qualité (`disponible=false`) : trois
    # zéros ressembleraient à un bon bulletin.
    'sante_donnees',
]

# Ensembles de cartes par défaut selon le palier de rôle (menu_tier).
# Les clés correspondent aux valeurs de CustomUser.ROLE_*.
ROLE_DEFAULT_CARDS = {
    'admin': ALL_DASHBOARD_CARDS,
    'responsable': ALL_DASHBOARD_CARDS,
    'normal': [
        'kpis',
        'ca_mensuel',
        'conversion',
        'pipeline',
    ],
}

# Défaut global si le palier est inconnu ou absent.
GLOBAL_DEFAULT_CARDS = ALL_DASHBOARD_CARDS


class DashboardConfig(models.Model):
    """FG96 — Configuration de tableau de bord par utilisateur ou palier de rôle.

    Priorité de résolution (endpoint ``/dashboard-config/effective/``) :
      1. Config per-user (user == request.user, company scopée)
      2. Config palier-rôle (user IS NULL, menu_tier == user.menu_tier)
      3. Défaut global côté Python (ROLE_DEFAULT_CARDS / GLOBAL_DEFAULT_CARDS)

    ``cards`` : liste ordonnée de clés de cartes activées (sous-ensemble de
    ALL_DASHBOARD_CARDS). Un ``cards`` vide = toutes les cartes désactivées
    (cas valide). NULL n'est jamais stocké — on stocke toujours une liste.

    Multi-tenant strict : ``company`` est posée côté serveur ; le viewset
    borne TOUTES les requêtes à la société de l'utilisateur courant."""

    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        related_name='reporting_dashboard_configs',
    )
    # NULL → config de palier de rôle ; non-NULL → config per-user.
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,  # on_delete: donnée personnelle de l'utilisateur — sans objet sans lui
        null=True,
        blank=True,
        related_name='reporting_dashboard_configs',
    )
    # Palier de rôle : 'admin' | 'responsable' | 'normal' | '' pour per-user.
    # Vide pour les configs per-user (user IS NOT NULL).
    menu_tier = models.CharField(max_length=20, blank=True, default='')
    # Liste ordonnée de clés de cartes activées.
    cards = models.JSONField(default=list)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Configuration tableau de bord"
        verbose_name_plural = "Configurations tableau de bord"
        ordering = ['-updated_at', '-id']
        # Un seul enregistrement per-user par société.
        constraints = [
            models.UniqueConstraint(
                fields=['company', 'user'],
                condition=models.Q(user__isnull=False),
                name='rpt_dashcfg_co_user_uniq',
            ),
            # Un seul enregistrement de palier par (société, menu_tier).
            models.UniqueConstraint(
                fields=['company', 'menu_tier'],
                condition=models.Q(user__isnull=True),
                name='rpt_dashcfg_co_tier_uniq',
            ),
        ]
        indexes = [
            models.Index(
                fields=['company', 'user'],
                name='rpt_dashcfg_co_user_idx',
            ),
            models.Index(
                fields=['company', 'menu_tier'],
                name='rpt_dashcfg_co_tier_idx',
            ),
        ]

    def __str__(self):
        if self.user_id:
            return f"DashboardConfig user={self.user_id} co={self.company_id}"
        return f"DashboardConfig tier={self.menu_tier} co={self.company_id}"


# ── XPLT6 — alertes de seuil sur KPI agrégés ──────────────────────────────────

class KpiAlerte(models.Model):
    """XPLT6 — seuil configurable sur un KPI AGRÉGÉ (pas un objet unique).

    Distinct des alertes par OBJET (`STOCK_BELOW_THRESHOLD`/`FACTURE_OVERDUE`
    dans `automation`) : ici le seuil porte sur un agrégat calculé (ex.
    « Encours échu > 100 000 MAD »), évalué par un job Beat quotidien
    (``apps.reporting.kpi_alertes.evaluate_all_kpi_alertes``).

    ``kpi`` est un catalogue FERMÉ (``Kpi.choices``), chaque valeur branchée
    sur un selector reporting/stock EXISTANT — jamais d'expression
    libre. Dédup : ``deja_notifie`` empêche de re-notifier tant que le seuil
    reste franchi ; il repasse à False dès que l'agrégat repasse sous (ou
    au-dessus, selon l'opérateur) le seuil, permettant une RE-notification au
    prochain re-franchissement."""

    class Kpi(models.TextChoices):
        ENCOURS_ECHU_TOTAL = (
            'encours_echu_total',
            'Encours client en retard, dès le premier jour (MAD)')
        VALEUR_STOCK_TOTALE = 'valeur_stock_totale', 'Valeur de stock totale (MAD)'
        # NTI18N52 — KPI i18n (``apps.reporting.i18n_kpi``, sélecteur dédié
        # qui n'importe aucun modèle métier). `couverture_i18n_pct` lit le
        # dernier ``core.I18nCoverageSnapshot`` (job Beat hebdo NTI18N39) —
        # aucun recomptage, aucune lecture de devis, donc aucun N+1.
        # `documents_non_fr_pct` rend TOUJOURS ``None`` aujourd'hui : aucune
        # trace de la langue d'un PDF généré n'existe en base (`/proposal`
        # résout la langue au rendu sans la journaliser, `DevisActivity` n'a
        # pas d'évènement « document généré »). Le KPI est donc proposable
        # dans le picker mais non évaluable — jamais un chiffre approché sous
        # ce libellé. La moitié manquante (journaliser la langue à la
        # génération) vit dans `apps/ventes` ; voir `i18n_kpi.py`.
        COUVERTURE_I18N_PCT = (
            'couverture_i18n_pct', 'i18n — couverture de l\'interface (%)')
        DOCUMENTS_NON_FR_PCT = (
            'documents_non_fr_pct', 'i18n — documents générés hors FR (%)')
        # NTOBS31 — 3 KPI « Fiabilité » cross-module, calculés depuis des
        # données déjà bâties par le groupe NTOBS (``core.sla.SlaSnapshot``,
        # ``core.models.BackupRun``, ``core.usage_limits.usage_summary``) —
        # aucun nouveau moteur, aucun nouveau modèle. Voir
        # ``apps.reporting.kpi_alertes`` pour les trois calculateurs.
        UPTIME_MOYEN_12_MOIS = (
            'uptime_moyen_12_mois',
            'Fiabilité — disponibilité moyenne 12 mois (%)')
        JOURS_DEPUIS_DERNIER_DRILL_REUSSI = (
            'jours_depuis_dernier_drill_reussi',
            'Fiabilité — jours depuis le dernier drill de restauration réussi')
        QUOTA_LE_PLUS_CHARGE_PCT = (
            'quota_le_plus_charge_pct',
            'Fiabilité — quota le plus chargé (%)')

    class Operateur(models.TextChoices):
        SUP = 'sup', '>'
        SUP_EGAL = 'sup_egal', '>='
        INF = 'inf', '<'
        INF_EGAL = 'inf_egal', '<='

    class Source(models.TextChoices):
        """NTDATA13 — d'où vient le nombre comparé au seuil.

        ``CATALOGUE`` est le DÉFAUT et le comportement historique EXACT : le
        catalogue fermé ``Kpi`` ci-dessus, chaque valeur branchée sur un
        selector existant. ``METRIQUE`` ouvre le seuil à N'IMPORTE QUELLE
        ``semantic.MetricDefinition`` de la société — la couche sémantique
        NTDATA7/8 — sans que le catalogue fermé ait à grossir à chaque
        nouveau besoin.
        """

        CATALOGUE = 'catalogue', 'KPI du catalogue'
        METRIQUE = 'metrique', 'Métrique nommée (couche sémantique)'

    class ModeDetection(models.TextChoices):
        """NTDATA41 — CE QUI est comparé au seuil.

        ``SEUIL`` est le DÉFAUT et le comportement historique EXACT : la valeur
        courante du KPI. Les deux autres modes comparent une DÉRIVÉE de la
        métrique, ce qui n'a de sens que sur une trajectoire — ils exigent donc
        une métrique nommée (le catalogue fermé rend des agrégats
        instantanés, sans historique lisible).

        * ``VARIATION`` — le Δ % entre les DEUX DERNIÈRES PÉRIODES COMPLÈTES.
          « Une chute de MRR > 20 % » s'écrit alors : opérateur ``<``, seuil
          ``-20``. La période EN COURS est exclue : le 3 du mois elle contient
          trois jours et afficherait mécaniquement une chute de ~90 %.
        * ``ANOMALIE`` — l'écart standardisé (z-score, ``core.anomaly``) du
          DERNIER point face à sa propre série. Le ``seuil`` est alors le
          nombre d'écarts-types au-delà duquel on alerte.
        """

        SEUIL = 'seuil', 'Seuil sur la valeur'
        VARIATION = 'variation', 'Variation vs période précédente (%)'
        ANOMALIE = 'anomalie', "Écart à l'habitude (z-score)"

    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        related_name='reporting_kpi_alertes')
    nom = models.CharField(max_length=120, blank=True, default='')
    # NTJUR48 — élargi 30 → 40 : ``juridique_delai_moyen_resolution`` fait 32
    # caractères. ÉLARGISSEMENT pur (aucune valeur existante ne dépasse 30,
    # aucune troncature possible) — en PostgreSQL un varchar élargi est une
    # opération de métadonnées, sans réécriture de table.
    source = models.CharField(
        max_length=12, choices=Source.choices, default=Source.CATALOGUE,
        verbose_name='Source du chiffre')
    # NTDATA13 — `kpi` devient facultatif : une alerte de source `metrique`
    # n'en porte pas. Additif — toutes les alertes existantes gardent leur
    # valeur et leur source `catalogue`.
    kpi = models.CharField(
        max_length=40, choices=Kpi.choices, blank=True, default='')
    # FK STRING vers la couche sémantique (aucun import de `apps.semantic`
    # dans ce module). SET_NULL : supprimer une définition de métrique ne
    # détruit jamais l'alerte — elle devient simplement inévaluable, et le
    # journal le dit.
    metric_definition = models.ForeignKey(
        'semantic.MetricDefinition', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='alertes_kpi',
        verbose_name='Métrique nommée')
    # NTDATA41 — ce qui est comparé au seuil : la valeur (défaut, historique),
    # sa variation, ou son écart à l'habitude. ADDITIF : toutes les alertes
    # existantes restent en `seuil` et se comportent à l'identique.
    mode_detection = models.CharField(
        max_length=12, choices=ModeDetection.choices,
        default=ModeDetection.SEUIL, verbose_name='Mode de détection')
    operateur = models.CharField(
        max_length=10, choices=Operateur.choices, default=Operateur.SUP)
    seuil = models.DecimalField(max_digits=14, decimal_places=2)
    # Destinataires : rôle (legacy) OU utilisateurs précis (au moins un des
    # deux, validé côté service/serializer — jamais les deux vides en usage
    # normal, mais aucune contrainte DB pour rester additif).
    destinataire_role = models.CharField(max_length=20, blank=True, default='')
    destinataires_utilisateurs = models.ManyToManyField(
        settings.AUTH_USER_MODEL, blank=True,
        related_name='reporting_kpi_alertes_destinataire')
    actif = models.BooleanField(default=True)
    # Dédup : vrai tant que le seuil reste franchi SANS repasser sous (état de
    # la dernière évaluation). Remis à False dès que l'agrégat repasse du bon
    # côté du seuil, ce qui autorise une nouvelle notification au prochain
    # re-franchissement.
    deja_notifie = models.BooleanField(default=False)
    derniere_valeur = models.DecimalField(
        max_digits=14, decimal_places=2, null=True, blank=True)
    derniere_evaluation_le = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Alerte KPI'
        verbose_name_plural = 'Alertes KPI'
        ordering = ['-created_at', '-id']
        # Pas d'index composite déclaré ici : l'index implicite Django sur la
        # FK `company` suffit au volume attendu (peu d'alertes par société) et
        # évite un nom d'index hashé à répliquer à la main dans la migration
        # (précédent : divergence silencieuse de nom d'index, voir mémoire
        # "Migration index-name divergence").

    def __str__(self):
        return self.nom or f'{self.get_kpi_display()} {self.operateur} {self.seuil}'

    def clean(self):
        """NTDATA13 — une alerte dit CLAIREMENT ce qu'elle mesure.

        Erreurs portées par le CHAMP fautif (jamais un « non enregistré »
        générique) : source « catalogue » ⇒ ``kpi`` obligatoire ; source
        « métrique » ⇒ ``metric_definition`` obligatoire, et de la MÊME
        société (une alerte ne peut pas pointer la métrique d'un autre
        tenant).
        """
        from django.core.exceptions import ValidationError

        erreurs = {}
        if self.source == self.Source.METRIQUE:
            if self.metric_definition_id is None:
                erreurs['metric_definition'] = (
                    'Choisissez la métrique nommée à surveiller.')
            elif (self.company_id
                    and self.metric_definition.company_id != self.company_id):
                erreurs['metric_definition'] = (
                    "Cette métrique appartient à une autre société.")
        elif not self.kpi:
            erreurs['kpi'] = 'Choisissez le KPI à surveiller.'
        # NTDATA41 — variation et anomalie lisent une TRAJECTOIRE. Le catalogue
        # fermé rend des agrégats instantanés (le DSO d'aujourd'hui, l'encours
        # d'aujourd'hui) : il n'a pas d'historique à comparer. Refuser ici est
        # plus honnête que de laisser créer une alerte qui ne se déclenchera
        # jamais et que personne ne saura expliquer.
        if (self.mode_detection != self.ModeDetection.SEUIL
                and self.source != self.Source.METRIQUE):
            erreurs['mode_detection'] = (
                'La détection « %s » compare une trajectoire : elle exige une '
                'métrique nommée (les KPI du catalogue ne rendent que leur '
                'valeur du jour).'
                % self.get_mode_detection_display())
        if erreurs:
            raise ValidationError(erreurs)

    def est_franchi(self, valeur):
        """True si ``valeur`` franchit le seuil selon l'opérateur configuré."""
        if valeur is None:
            return False
        if self.operateur == self.Operateur.SUP:
            return valeur > self.seuil
        if self.operateur == self.Operateur.SUP_EGAL:
            return valeur >= self.seuil
        if self.operateur == self.Operateur.INF:
            return valeur < self.seuil
        return valeur <= self.seuil


# ── XPLT22 — classeur léger embarqué avec données live (mini-spreadsheet BI) ─

class Classeur(models.Model):
    """XPLT22 — feuille de calcul légère dont des plages référencent des
    datasets LIVE (différenciateur Odoo : aucun tableur in-app aujourd'hui).

    ``cellules`` (JSON) : ``{ "A1": {"formule": "=SOMME(B1:B3)"} | {"valeur":
    42}, …}`` — les formules sont évaluées par l'évaluateur AST-sûr de
    ``core.formula`` (jamais eval JS libre), exposé via un endpoint dédié.
    ``liens`` (JSON) : ``{ "B1:B3": {"saved_query_id": 7} }`` — une plage LIÉE
    à une ``core.SavedQuery`` (requête sauvegardée re-exécutée au CHARGEMENT).
    Les droits d'accès du LECTEUR sont respectés : une plage liée à une
    requête que le lecteur ne peut pas voir (visibilité perso/partagé de
    ``SavedQuery``, comme ``Dashboard``) reste VIDE, jamais une fuite.

    Le partage interne réutilise le pattern XPLT10
    (``core.DashboardPartageInterne``, mais scopé Classeur ici — voir
    ``ClasseurPartageInterne`` plus bas)."""

    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        related_name='reporting_classeurs')
    proprietaire = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,  # on_delete: donnée personnelle de l'utilisateur (Classeur) — sans objet sans lui
        null=True, blank=True, related_name='reporting_classeurs',
        help_text='Vide = classeur de société (non personnel).')
    titre = models.CharField(max_length=160, default='Classeur sans titre')
    # {cell_ref: {'formule': str} | {'valeur': scalar}} — opaque pour reporting
    # au niveau stockage ; interprété à l'évaluation (formule.py).
    cellules = models.JSONField(default=dict, blank=True)
    # {range_ref: {'saved_query_id': int}} — plages liées à des SavedQuery.
    liens = models.JSONField(default=dict, blank=True)
    # Partagé société-entière (même sémantique que Dashboard.partage) — le
    # partage FIN (utilisateur/rôle) vit dans ClasseurPartageInterne.
    partage = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Classeur'
        verbose_name_plural = 'Classeurs'
        ordering = ['titre', 'id']

    def __str__(self):
        return self.titre


# ── ZCTR9 — SLA d'approbation paramétrable par société (boîte XKB1) ──────────

class ApprobationSlaConfig(models.Model):
    """ZCTR9 — délai SLA (en jours OUVRÉS) au-delà duquel une demande en
    attente dans la boîte d'approbations centralisée (XKB1) est signalée
    « en retard » dans l'agrégateur ``apps/reporting/approbations.py``.

    Un seul enregistrement par société (``company`` unique) ; ADDITIF —
    aucune ligne pour une société = défaut ``DEFAULT_SLA_JOURS`` (3 jours
    ouvrés), comportement inchangé tant que le founder ne configure rien."""

    DEFAULT_SLA_JOURS = 3

    company = models.OneToOneField(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        related_name='approbation_sla_config')
    sla_jours = models.PositiveIntegerField(
        default=DEFAULT_SLA_JOURS,
        help_text=(
            "Nombre de jours ouvrés en attente au-delà duquel une demande "
            "d'approbation est signalée en retard."))
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Réglage SLA d'approbation"
        verbose_name_plural = "Réglages SLA d'approbation"

    def __str__(self):
        return f'SLA approbation [{self.company_id}] = {self.sla_jours}j ouvrés'

    @classmethod
    def sla_jours_pour(cls, company):
        """Renvoie le SLA (jours ouvrés) configuré pour ``company``, ou le
        défaut si aucune config n'existe (ADDITIF, jamais d'exception)."""
        if company is None:
            return cls.DEFAULT_SLA_JOURS
        cfg = cls.objects.filter(company=company).first()
        return cfg.sla_jours if cfg is not None else cls.DEFAULT_SLA_JOURS


class ClasseurPartageInterne(models.Model):
    """XPLT22 — partage interne fin d'un classeur (réutilise le pattern
    XPLT10 ``core.DashboardPartageInterne``, scopé Classeur)."""

    class Niveau(models.TextChoices):
        LECTURE = 'lecture', 'Lecture'
        EDITION = 'edition', 'Édition'

    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        related_name='reporting_classeur_partages_internes')
    classeur = models.ForeignKey(
        Classeur,
        on_delete=models.CASCADE,  # on_delete: ClasseurPartageInterne est le détail de Classeur — n'existe pas sans lui
        related_name='partages_internes')
    utilisateur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,  # on_delete: donnée personnelle de l'utilisateur — sans objet sans lui
        null=True, blank=True,
        related_name='reporting_classeur_partages_recus')
    role = models.CharField(max_length=20, blank=True, default='')
    niveau = models.CharField(
        max_length=10, choices=Niveau.choices, default=Niveau.LECTURE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Partage interne de classeur'
        verbose_name_plural = 'Partages internes de classeur'
        ordering = ['-created_at', '-id']
        constraints = [
            models.UniqueConstraint(
                fields=['classeur', 'utilisateur'],
                condition=models.Q(utilisateur__isnull=False),
                name='rpt_classeur_partage_user_uniq'),
            models.UniqueConstraint(
                fields=['classeur', 'role'],
                condition=~models.Q(role=''),
                name='rpt_classeur_partage_role_uniq'),
        ]

    def __str__(self):
        cible = self.utilisateur_id or self.role or '—'
        return f'Classeur {self.classeur_id} → {cible} ({self.niveau})'


class WebVitalMetric(TenantModel):
    """VX61 — une ligne par métrique Web Vitals RÉELLE mesurée sur le
    terrain (INP/LCP/CLS/TTFB), envoyée par `frontend/src/lib/vitals.js`
    (hand-roll `PerformanceObserver` — la lib `web-vitals` de Google reste
    une dépendance GATÉE) via `navigator.sendBeacon`. Croissance rapide (une
    ligne par métrique par navigation) — purgée par la politique de
    rétention `reporting_web_vitals` (voir `apps.py ready()` + YOPSB10)."""

    class Metric(models.TextChoices):
        LCP = 'LCP', 'Largest Contentful Paint'
        INP = 'INP', 'Interaction to Next Paint'
        CLS = 'CLS', 'Cumulative Layout Shift'
        TTFB = 'TTFB', 'Time to First Byte'

    class Rating(models.TextChoices):
        GOOD = 'good', 'Bon'
        NEEDS_IMPROVEMENT = 'needs-improvement', 'À améliorer'
        POOR = 'poor', 'Mauvais'

    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        related_name='reporting_web_vitals')
    utilisateur = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='reporting_web_vitals')
    route = models.CharField(max_length=255, blank=True, default='')
    metric = models.CharField(max_length=10, choices=Metric.choices)
    value = models.FloatField()
    rating = models.CharField(
        max_length=20, choices=Rating.choices, blank=True, default='')
    navigation_id = models.CharField(max_length=64, blank=True, default='')

    class Meta:
        verbose_name = 'Métrique Web Vitals'
        verbose_name_plural = 'Métriques Web Vitals'
        ordering = ['-created_at', '-id']
        indexes = [
            models.Index(
                fields=['company', 'route', 'metric', 'created_at'],
                name='rpt_vitals_p75_idx'),
        ]

    def __str__(self):
        return f'{self.metric}={self.value} [{self.route}] ({self.company_id})'


class ProblemeClient(TenantModel):
    """YJPB1 — JOURNAL DES PROBLÈMES VÉCUS PAR LES UTILISATEURS.

    Ce qui manquait (incident Meryem du 02/11/2026 : « problème de connexion,
    les prochaines étapes disparaissent, je dois me déconnecter/reconnecter »)
    : rien ne gardait trace d'un problème vécu DANS LE NAVIGATEUR. L'enquête
    n'a pu s'appuyer que sur le journal d'accès nginx (perdu au redéploiement)
    et le toast « La connexion a expiré… » (`frontend/src/api/axios.js`) ne
    laissait AUCUNE trace côté serveur. Sentry (VX72/QAH8,
    `core/monitoring.py`) est câblé mais sans DSN en production : no-op total.

    Une ligne = UN problème vécu par un utilisateur réel, posté par
    `frontend/src/lib/journalProblemes.js` (best-effort, jamais bloquant) :
    requête sans réponse (délai 20 s dépassé / réseau coupé), réponse 5xx,
    erreur JavaScript non interceptée, écran tombé. Lisible en une commande
    (`manage.py problemes_utilisateurs`), indépendamment de Sentry.

    SANS DONNÉE PERSONNELLE : la route API est NORMALISÉE côté navigateur
    (identifiants remplacés par `<id>`, chaîne de requête retirée), le
    `message` est tronqué et ne porte jamais de corps de réponse, et
    `navigateur` est la FAMILLE d'agent utilisateur recalculée CÔTÉ SERVEUR
    (jamais l'agent brut, qui identifie un appareil). `company`/`utilisateur`
    sont TOUJOURS posés côté serveur depuis `request.user`.

    Croissance bornée par la politique de rétention `reporting_problemes_client`
    (registre YOPSB10, `apps.py ready()` + `services.purge_problemes_client`).
    """

    class Genre(models.TextChoices):
        RESEAU = 'reseau', 'Requête sans réponse (délai dépassé ou réseau)'
        SERVEUR = 'serveur', 'Réponse serveur 5xx'
        SCRIPT = 'script', 'Erreur JavaScript non interceptée'
        ECRAN = 'ecran', 'Écran tombé (error boundary)'

    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        related_name='reporting_problemes_client')
    utilisateur = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='reporting_problemes_client')
    genre = models.CharField(max_length=10, choices=Genre.choices)
    #: Méthode HTTP de la requête fautive ('' pour une erreur de script).
    methode = models.CharField(max_length=8, blank=True, default='')
    #: Chemin API NORMALISÉ de la requête fautive (sans chaîne de requête,
    #: identifiants remplacés par `<id>`) — '' pour une erreur de script.
    route = models.CharField(max_length=255, blank=True, default='')
    #: Écran où l'utilisateur se trouvait (`window.location.pathname`).
    ecran = models.CharField(max_length=255, blank=True, default='')
    #: Code HTTP reçu ; NUL quand il n'y a eu AUCUNE réponse (c'est tout le
    #: sujet de l'incident Meryem : nginx 499, aucun code vu du navigateur).
    #: PAS `statut_http` : `check_money_monodevise` (YDATA22) traite tout nom
    #: contenant `_ht` comme un MONTANT, et ce journal technique serait entré
    #: dans `docs/currency-audit.md` comme « modèle argent ».
    statut_reponse = models.PositiveSmallIntegerField(null=True, blank=True)
    #: Code court et stable : 'ECONNABORTED', 'ERR_NETWORK', 'TypeError'…
    code = models.CharField(max_length=64, blank=True, default='')
    #: Message tronqué (jamais un corps de réponse, jamais une donnée client).
    message = models.CharField(max_length=255, blank=True, default='')
    #: Famille d'agent utilisateur, recalculée CÔTÉ SERVEUR ('Chrome Android',
    #: 'Safari iOS'…) — jamais l'agent brut.
    navigateur = models.CharField(max_length=40, blank=True, default='')
    #: ERR-JPB-REQUEST-ID-PERDU — `X-Request-Id` de la réponse (32 hex) : relie
    #: la ligne à sa trace serveur. NUL quand Django n'a pas répondu (502 nginx,
    #: requête sans réponse, erreur de script) : c'est lui-même une information.
    request_id = models.CharField(max_length=32, null=True, blank=True)

    class Meta:
        verbose_name = 'Problème vécu par un utilisateur'
        verbose_name_plural = 'Problèmes vécus par les utilisateurs'
        ordering = ['-created_at', '-id']
        indexes = [
            # Le regroupement de la commande de lecture : société + fenêtre,
            # puis route/statut.
            models.Index(
                fields=['company', 'created_at'],
                name='rpt_probcli_co_date_idx'),
            models.Index(
                fields=['company', 'route', 'statut_reponse'],
                name='rpt_probcli_route_idx'),
        ]

    def __str__(self):
        cible = self.route or self.ecran or '?'
        return f'{self.genre} {self.statut_reponse or "-"} [{cible}]'


class RapportDefinition(TenantModel):
    """NTEXT10 — définition de rapport croisé SAUVEGARDÉE (report builder).

    Un rapport est une SPEC, jamais un résultat figé : ``dataset`` désigne un
    dataset enregistré auprès de ``core.data_explorer`` (chaque app métier
    enregistre les siens, avec un ``queryset_provider`` DÉJÀ scopé société), et
    ``spec`` porte la requête au format ``data_explorer.run_query`` (``select``
    / ``filters`` / ``group_by`` / ``aggregates`` / ``formula_measures`` /
    ``order_by`` / ``limit``). ``pivot_spec`` est OPTIONNEL : quand il est
    renseigné, le résultat plat est croisé par ``core.pivot.build_pivot``
    (``rows`` / ``columns`` / ``measure`` / ``agg`` / ``formula`` /
    ``extra_measures``).

    Rejouable : le rapport se réexécute à la demande sur les données du jour
    (``POST …/rapport-definitions/<id>/executer/``).

    Aucune importation d'app métier ici : le lien au domaine est le NOM du
    dataset (chaîne), résolu par le noyau — même frontière que ``SavedQuery``.
    ``partage`` reproduit la visibilité personnelle/société existante : un
    rapport ``prive`` n'est visible que de son ``owner``, un rapport
    ``societe`` de toute la société (jamais au-delà).
    """

    class Partage(models.TextChoices):
        PRIVE = 'prive', 'Privé'
        SOCIETE = 'societe', 'Société'

    # même politique que core.SavedQuery (le sibling direct) — un rapport PERSONNEL disparaît avec son
    # propriétaire ; jamais SET_NULL (dé-scoperait silencieusement la ligne)
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,  # on_delete: même politique que core.SavedQuery — suit son propriétaire
        null=True, blank=True, related_name='rapport_definitions',
        verbose_name='Propriétaire',
        help_text='Vide = rapport de société (non personnel).')
    titre = models.CharField(max_length=255)
    dataset = models.CharField(
        max_length=80,
        help_text="Nom d'un dataset enregistré (core.data_explorer).")
    spec = models.JSONField(default=dict, blank=True)
    # Vide/absent = rapport PLAT (aucun croisement appliqué).
    pivot_spec = models.JSONField(default=dict, blank=True)
    partage = models.CharField(
        max_length=10, choices=Partage.choices, default=Partage.PRIVE)

    class Meta:
        verbose_name = 'Définition de rapport'
        verbose_name_plural = 'Définitions de rapport'
        ordering = ['-created_at', '-id']
        indexes = [
            models.Index(fields=['company', 'dataset'],
                         name='rpt_rapportdef_idx'),
        ]

    def __str__(self):
        return f'{self.titre} ({self.dataset})'


class RapportAbonnement(TenantModel):
    """NTEXT12 — abonnement d'envoi PLANIFIÉ d'une ``RapportDefinition``.

    « Lundi 8 h → le rapport pipeline à deux destinataires » : ``cron`` porte la
    planification, ``destinataires`` la liste (utilisateurs internes ET/OU
    adresses libres), ``format`` le rendu attaché.

    ``destinataires`` (JSON) accepte deux formes, jamais du texte libre exécuté :
      * ``{'users': [<id>, …], 'emails': ['a@b.com', …]}`` — la forme canonique ;
      * une liste plate d'adresses (tolérée, équivalente à ``{'emails': [...]}``).
    Les ``users`` sont résolus DANS la société de l'abonnement (jamais
    cross-tenant) ; une adresse d'un utilisateur d'un autre tenant n'est jamais
    atteinte.

    JOURNAL : comme ``core.ScheduledExport``, l'exécution est tracée SUR la
    ligne (``derniere_execution_le`` / ``dernier_statut`` / ``dernier_detail``)
    — pas de table de journal séparée. Sans canal email configuré, le run est
    un NO-OP propre journalisé ``non_configure`` (aucun envoi réseau).
    """

    class Format(models.TextChoices):
        CSV = 'csv', 'CSV'
        XLSX = 'xlsx', 'XLSX'

    class Statut(models.TextChoices):
        OK = 'ok', 'Envoyé'
        NON_CONFIGURE = 'non_configure', 'Canal email non configuré'
        SANS_DESTINATAIRE = 'sans_destinataire', 'Aucun destinataire'
        ERREUR = 'erreur', 'Erreur'

    # un abonnement n'existe QUE pour son rapport (composition) ; supprimer le rapport supprime ses
    # abonnements
    rapport_def = models.ForeignKey(
        'reporting.RapportDefinition',
        on_delete=models.CASCADE,  # on_delete: composition : abonnement propre à son rapport, part avec lui
        related_name='abonnements', verbose_name='Rapport')
    cron = models.CharField(
        'Planification (cron)', max_length=120, blank=True, default='',
        help_text="Expression cron 5 champs (ex. « 0 8 * * 1 » = lundi 8 h). "
                  "Vide = jamais planifié.")
    destinataires = models.JSONField(default=dict, blank=True)
    format = models.CharField(
        max_length=10, choices=Format.choices, default=Format.CSV)
    actif = models.BooleanField('Actif', default=True)

    derniere_execution_le = models.DateTimeField(
        'Dernière exécution', null=True, blank=True)
    dernier_statut = models.CharField(
        'Dernier statut', max_length=20, choices=Statut.choices,
        blank=True, default='')
    dernier_detail = models.JSONField('Dernier détail', default=dict, blank=True)

    class Meta:
        verbose_name = "Abonnement à un rapport"
        verbose_name_plural = 'Abonnements à un rapport'
        ordering = ['-created_at', '-id']
        indexes = [
            models.Index(fields=['company', 'actif'],
                         name='rpt_abonnement_idx'),
        ]

    def __str__(self):
        return f'{self.rapport_def_id} @ {self.cron or "—"}'


class JetonCalendrier(TenantModel):
    """ASEC45 — version du jeton de flux iCal d'un utilisateur.

    La version est incluse dans la signature du jeton (``calendar.py``) :
    « régénérer le lien » l'incrémente, ce qui révoque d'un coup tous les
    liens émis auparavant. Absente = version 0 (les liens émis avant ASEC45
    restent valides jusqu'à leur expiration, aucune coupure au déploiement).
    """
    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: la version de jeton n'a pas de sens hors de la société de l'utilisateur
        null=True, blank=True, related_name='jetons_calendrier',
        verbose_name='Société')  # SCA4 : TenantModel, company redéclarée (superutilisateur sans société)
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,  # on_delete: composition — la version appartient à l'utilisateur
        related_name='jeton_calendrier')
    version = models.PositiveIntegerField(default=0)

    class Meta:
        verbose_name = 'Version de jeton de calendrier'
        verbose_name_plural = 'Versions de jeton de calendrier'

    def __str__(self):
        return f'{self.user_id} v{self.version}'
