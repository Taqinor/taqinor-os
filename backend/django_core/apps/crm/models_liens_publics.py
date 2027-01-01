"""Ce qu'un visiteur ouvre ou envoie sans compte : demande du site, chat,
lien de rendez-vous, questionnaire.

Move only (L5F-056) : corps inchangés, même ``app_label`` (``crm``), mêmes tables :
aucune migration. ``apps.crm.models`` les ré-exporte tout en bas du fichier ;
ce module n'est jamais importé avant lui.
"""
import uuid

from django.conf import settings
from django.db import models

from core.models import TenantModel

from .models import Lead


class WebsiteLeadPayload(models.Model):
    """Charge utile BRUTE reçue d'une source d'intake — stockée AVANT tout
    mapping.

    Garantie « jamais perdre un lead » : même si le mapping vers Lead échoue
    (payload inattendu, bug, panne du Graph API), la donnée d'origine est
    conservée telle quelle et rejouable. Aucune logique métier ici.

    CRX2 — le modèle sert désormais LES DEUX intakes (le nom historique est
    conservé : renommer la table coûterait plus qu'il ne rapporte). ``source``
    dit lequel, et pilote le chemin de rejeu choisi par l'action ``replay``
    (``webhooks.replay_website_lead_payload`` / ``replay_meta_lead_payload``).
    """

    class Source(models.TextChoices):
        WEBSITE = 'website', 'Site web'
        META_LEAD_ADS = 'meta_lead_ads', 'Meta Lead Ads'

    #: Intake d'origine. Défaut ``website`` : toutes les lignes existantes
    #: viennent du webhook site (seul émetteur avant CRX2).
    source = models.CharField(
        max_length=32, choices=Source.choices, default=Source.WEBSITE,
        db_index=True)
    company = models.ForeignKey(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True,
        blank=True,
        related_name='website_lead_payloads',
    )
    payload = models.JSONField()
    remote_addr = models.CharField(max_length=64, blank=True, null=True)
    received_at = models.DateTimeField(auto_now_add=True)
    processed = models.BooleanField(default=False)
    error = models.TextField(blank=True, null=True)
    lead = models.ForeignKey(
        Lead, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='website_payloads')

    class Meta:
        verbose_name = 'Payload lead entrant'
        verbose_name_plural = 'Payloads leads entrants'
        ordering = ['-received_at']

    def __str__(self):
        return (f"payload #{self.pk} [{self.source}] "
                f"({'ok' if self.processed else 'brut'})")


def _default_chat_token():
    return uuid.uuid4().hex


class ChatSessionPublique(models.Model):
    """XMKT37 — Session de livechat d'un VISITEUR anonyme du site public.

    Même modèle de confiance que le webhook ``webhooks/website-leads/`` :
    la ``company`` est résolue CÔTÉ SERVEUR (le token identifie la SESSION,
    jamais la société — la société est posée à la création, jamais reçue du
    corps de requête). Le transcript est un JSON horodaté ; aucune donnée
    interne (prix_achat/marges) n'y transite jamais — la réponse IA passe
    par ``core.ai`` dont le prompt XMKT37 exclut ce type de donnée par
    construction (aucun accès aux modèles métier).
    """

    class Statut(models.TextChoices):
        ACTIVE = 'active', 'Active'
        QUALIFIEE = 'qualifiee', 'Qualifiée'
        FERMEE = 'fermee', 'Fermée'

    company = models.ForeignKey(
        # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        'authentication.Company', on_delete=models.CASCADE,
        related_name='chat_sessions_publiques')
    token = models.CharField(
        max_length=64, unique=True, default=_default_chat_token,
        editable=False)
    # Transcript horodaté : liste de {auteur: 'visiteur'|'assistant'|'system',
    # texte: str, date: iso8601}. Jamais de champ interne (prix_achat/marge).
    transcript = models.JSONField(default=list, blank=True)
    statut = models.CharField(
        max_length=10, choices=Statut.choices, default=Statut.ACTIVE)
    # Lead créé dès que nom + téléphone/email sont capturés (XMKT37).
    lead = models.ForeignKey(
        Lead, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='chat_sessions_publiques')
    created_at = models.DateTimeField(auto_now_add=True)
    last_message_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Session livechat publique'
        verbose_name_plural = 'Sessions livechat publiques'
        ordering = ['-last_message_at']

    def __str__(self):
        return f'Session livechat #{self.pk} ({self.statut})'


# XSAL17 — Lien de réservation de RDV, tokenisé par lead + expirant.
# Même patron que ``ventes.ShareLink`` (jeton long/imprévisible, expiration
# par défaut), gardé DANS crm (pas d'import de ventes.models) : le placeholder
# {lien_rdv} des messages/templates CRM résout vers un lien de CE type,
# jamais vers un ShareLink devis/facture (domaines distincts).
BOOKING_LINK_TTL_DAYS = 14


def _default_booking_token():
    import secrets
    return secrets.token_urlsafe(32)


def _default_booking_expiry():
    from datetime import timedelta

    from django.utils import timezone as _timezone
    return _timezone.now() + timedelta(days=BOOKING_LINK_TTL_DAYS)


class BookingLink(models.Model):
    """XSAL17 — Lien PUBLIC, tokenisé et expirant (14 j), permettant à un
    prospect de réserver un créneau de visite rattaché à SON lead sans
    login. Résolu au moment de l'ENVOI d'un message contenant le placeholder
    ``{lien_rdv}`` (voir ``services.resoudre_lien_rdv``) — jamais généré à
    l'avance/en masse. Une réservation via ce lien crée un ``Appointment``
    via le service ``book_appointment`` existant (même logique métier que la
    création interne)."""
    company = models.ForeignKey(
        # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        'authentication.Company', on_delete=models.CASCADE,
        related_name='booking_links')
    lead = models.ForeignKey('crm.Lead', on_delete=models.CASCADE, related_name='booking_links')
    # on_delete: BookingLink est le détail de Lead — n'existe pas sans lui
    token = models.CharField(
        max_length=64, unique=True, default=_default_booking_token,
        editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField(default=_default_booking_expiry)
    # Posé dès qu'un Appointment a été créé via ce lien — un lien déjà
    # utilisé reste résolvable (affiche « déjà réservé ») mais ne recrée
    # jamais un second rendez-vous (idempotence).
    used_at = models.DateTimeField(null=True, blank=True)
    appointment = models.ForeignKey(
        'crm.Appointment', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='booking_link_origine')

    class Meta:
        verbose_name = 'Lien de réservation RDV'
        verbose_name_plural = 'Liens de réservation RDV'
        ordering = ['-created_at']

    def __str__(self):
        return f'BookingLink lead#{self.lead_id} ({self.token[:8]}…)'

    @property
    def is_expired(self):
        from django.utils import timezone as _timezone
        return _timezone.now() >= self.expires_at

    @property
    def is_used(self):
        return self.used_at is not None


# ── L-QUEST (fondateur 25/08/2026) — « questionnaire envoyable au client » ──
#
# « Un client peut remplir chez lui, à son rythme ; le commercial choisit les
# questions ; DÉFAUT = les informations manquantes ; le GPS est une des
# questions. »
#
# Même patron que ``BookingLink`` (jeton long/imprévisible, lien expirant,
# résolution publique sans login) avec DEUX différences voulues :
#   · le lien se ROUVRE (magic-link) — il n'est jamais « consommé » : le
#     client répond section par section et revient plus tard ;
#   · il porte un SECOND jeton INTERNE, jamais montré au client, qui sert au
#     commercial à visiter la page en APERÇU sans rien déclencher (aucune
#     trace, aucune écriture — voir ``public_questionnaire_views``).
QUESTIONNAIRE_LIEN_TTL_DAYS = 30


def _default_questionnaire_token():
    import secrets
    return secrets.token_urlsafe(32)


def _default_questionnaire_expiry():
    from datetime import timedelta

    from django.utils import timezone as _timezone
    return _timezone.now() + timedelta(days=QUESTIONNAIRE_LIEN_TTL_DAYS)


class QuestionnaireLien(TenantModel):
    """L-QUEST — Lien PUBLIC, tokenisé et expirant (30 j), par lequel le
    CLIENT complète lui-même les informations manquantes de SON lead.

    Le contrat servi/consommé est figé dans
    ``apps/crm/contract_samples/questionnaire_lead.json`` (PACT10) —
    l'écran commercial et la page publique codent contre ce fichier."""

    #: Whitelist UNIQUE des sections (une clé hors de cette liste est refusée
    #: par un 400, jamais silencieusement ignorée). C'est AUSSI l'ordre
    #: d'affichage — source unique, jamais recopiée ailleurs.
    #:
    #: ORDRE (recherche 25/08/2026, ordre fondateur « the right order ») —
    #: engagement CROISSANT, données sensibles en dernier :
    #:   1-2. `occupation` puis `equipements` : une tape, zéro effort, et
    #:        l'occupation en journée est le premier levier du taux
    #:        d'autoconsommation → on commence par le plus facile ;
    #:   3.   `energie` : un chiffre à lire sur la facture ;
    #:   4-5. `toiture` puis `gps` : estimer une surface demande un vrai
    #:        effort, et partager sa position demande une PERMISSION — deux
    #:        marches au-dessus des précédentes ;
    #:   6-8. les trois photos : effort PHYSIQUE (aller au compteur) ;
    #:   9.   `contact` : données personnelles — TOUJOURS en dernier
    #:        (NN/g « Hierarchy of Trust » : ne jamais demander un engagement
    #:        de haut niveau avant d'avoir servi les paliers inférieurs).
    #: L'ancien ordre commençait par `contact` — exactement l'inverse.
    #: AGR411 — `pompage`, `photo_pompe` (plaque) et `photo_forage` (tête de
    #: forage) : sections du lead AGRICOLE seulement (filtre de segment dans
    #: ``crm.questionnaire.sections_du_lead``) — jamais servies à un autre.
    #: CIQ412 (contrat CIQ400) — `reseau`, `activite`, `site`, `societe`,
    #: `photo_factures` (12 factures) et `photo_poste` (compteur / poste de
    #: livraison) : sections du lead PRO (commercial/industriel) seulement.
    #: Même logique d'engagement : réseau et activité (des chiffres connus)
    #: d'abord, le site ensuite, les photos, puis l'identité légale juste
    #: avant les coordonnées.
    SECTIONS_CLES = (
        'occupation', 'equipements', 'energie', 'pompage',
        'reseau', 'activite',
        'toiture', 'site', 'gps',
        'photo_facture', 'photo_compteur', 'photo_tableau',
        'photo_pompe', 'photo_forage',
        'photo_factures', 'photo_poste',
        'societe',
        'contact',
    )

    # Socle multi-tenant ARC1 (``TenantModel`` : company + created_at/
    # updated_at). ``company`` est REdéclarée ici uniquement pour garder un
    # ``related_name`` parlant — le motif documenté dans la docstring de
    # ``core.models.TenantModel``, pas un hand-roll.
    company = models.ForeignKey(  # on_delete: lien interne au tenant — purgé avec sa société.
        'authentication.Company', on_delete=models.CASCADE,
        related_name='questionnaire_liens', verbose_name='Société')
    lead = models.ForeignKey(  # on_delete: lien sans objet si le lead disparaît.
        'crm.Lead', on_delete=models.CASCADE,
        related_name='questionnaire_liens')
    # Jeton CLIENT — c'est celui-là qu'on envoie (WhatsApp/e-mail).
    token = models.CharField(
        max_length=64, unique=True, default=_default_questionnaire_token,
        editable=False)
    # Jeton INTERNE — même page, JAMAIS montré au client : le commercial
    # ouvre l'aperçu sans déclencher la moindre écriture ni la moindre trace.
    token_interne = models.CharField(
        max_length=64, unique=True, default=_default_questionnaire_token,
        editable=False)
    created_by = models.ForeignKey(  # on_delete: on garde le lien si l'auteur quitte l'entreprise.
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='questionnaire_liens_crees')
    # ``created_at``/``updated_at`` viennent de TenantModel (ARC1).
    expires_at = models.DateTimeField(default=_default_questionnaire_expiry)

    # Sections DEMANDÉES — sémantique à TROIS états, identique à
    # ``ventes.ShareLink.sections`` :
    #   · clé ABSENTE → section ACTIVE (défaut) ;
    #   · clé à False → section RETIRÉE (le commercial ne la pose pas) ;
    #   · clé à True  → section posée.
    # Le mint SANS corps `questions` écrit la carte EXPLICITE des informations
    # manquantes (ordre fondateur « DÉFAUT = les informations manquantes »).
    questions = models.JSONField(
        default=dict, blank=True, verbose_name='Sections demandées')

    # Progression du CLIENT sur CE lien (jamais alimentée par l'aperçu
    # interne) : {section: True} — sert à lui réafficher où il s'est arrêté.
    sections_repondues = models.JSONField(
        default=dict, blank=True, verbose_name='Sections déjà répondues')
    derniere_reponse_at = models.DateTimeField(
        null=True, blank=True, verbose_name='Dernière réponse du client')

    class Meta:
        verbose_name = 'Lien questionnaire client'
        verbose_name_plural = 'Liens questionnaire client'
        ordering = ['-created_at']

    def __str__(self):
        return f'QuestionnaireLien lead#{self.lead_id} ({self.token[:8]}…)'

    @property
    def is_expired(self):
        from django.utils import timezone as _timezone
        return _timezone.now() >= self.expires_at

    def question_posee(self, cle):
        """La section ``cle`` est-elle demandée sur ce lien ?

        UNE seule décision, partagée par tous les flux (GET public, POST
        public, écran commercial) : clé absente → True (comportement par
        défaut), clé à False → False. Défensif (``getattr``/type) au cas où
        un test construit un lien à la main."""
        questions = getattr(self, 'questions', None)
        if not isinstance(questions, dict):
            return True
        return questions.get(cle) is not False

    def sections_actives(self):
        """Sections demandées, dans l'ordre de la whitelist."""
        return [cle for cle in self.SECTIONS_CLES if self.question_posee(cle)]
