"""Référentiels du CRM (Paramètres → CRM) : étiquettes, motifs de perte et
canaux, avec leurs valeurs de départ et leurs fonctions de renommage (L5F-037)
et liste des employés assignables (L5F-040), venus de ``views.py``."""
from django.db.models import F
from drf_spectacular.utils import extend_schema
from rest_framework.decorators import api_view, permission_classes
from rest_framework.parsers import JSONParser
from rest_framework.response import Response

from core.viewsets import CompanyScopedModelViewSet
from apps.core.destroy_mixins import UsageGuardedDestroyMixin
from authentication.permissions import (
    IsAdminRole, IsResponsableOrAdmin, LectureDuModule,
)

from . import activity
from . import schema_docs as sd
from .actions_crud import READ_ACTIONS
from .models import Canal, Lead, LeadTag, MotifPerte
from .params_requete import PARAMETRES_MENU
from .serializers_referentiels import (
    CanalSerializer, LeadTagSerializer, MotifPerteSerializer, _motif_en_usage,
    _tag_en_usage,
)


class LeadTagViewSet(UsageGuardedDestroyMixin, CompanyScopedModelViewSet):
    """Étiquettes de lead gérées (Paramètres → CRM). Lecture tout rôle,
    écriture admin. Garde-fou (L780) : une étiquette référencée par des leads
    ne se supprime pas — l'admin l'archive plutôt (l'historique est préservé).
    VX241(b) — la suppression effective écrit désormais une ligne AuditLog
    (UsageGuardedDestroyMixin) : LeadTag n'est pas dans TRACKED_MODELS."""
    parser_classes = [JSONParser]  # ENF6 (D2) — aucun upload sur cette vue
    queryset = LeadTag.objects.all()
    serializer_class = LeadTagSerializer

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]
        return [IsAdminRole()]

    def list(self, request, *args, **kwargs):
        # MRY2 — amorçage paresseux des étiquettes standard. ACRM25 — UNE
        # fois par société, quand la liste est VIDE (patron ``seed_canaux``) :
        # à chaque GET, une étiquette standard supprimée ou renommée
        # ressuscitait.
        if (request.user.company_id and not LeadTag.objects.filter(
                company=request.user.company).exists()):
            seed_tags(request.user.company)
        return super().list(request, *args, **kwargs)

    def perform_update(self, serializer):
        """ACRM25 — renommer une étiquette EN USAGE renomme aussi le jeton
        dans ``Lead.tags`` (une ligne « en masse » au chatter de chaque
        lead) : sinon l'étiquette renommée comptait 0 lead et les fiches
        gardaient l'ancien libellé."""
        ancien = serializer.instance.nom
        tag = serializer.save()
        if tag.nom != ancien:
            _renommer_tag_sur_leads(tag.company, ancien, tag.nom,
                                    self.request.user)

    def destroy_guard_message(self, tag):
        if _tag_en_usage(tag.company, tag.nom) > 0:
            return ("Cette étiquette est utilisée par des leads — "
                    "archivez-la plutôt que de la supprimer.")
        return None


# PUB28 — motifs de perte standards, seedés au premier chargement (idempotent,
# additive-only — même patron que ``seed_canaux`` ci-dessous). ``est_junk=True``
# = le lead n'était jamais un vrai prospect ; ``False`` = perte commerciale
# réelle. Vocabulaire pris tel quel dans le texte de la tâche fondateur.
_DEFAULT_MOTIFS_PERTE = [
    ('Numéro invalide', True),
    ('Spam/bot', True),
    ('Hors zone', True),
    ('Jamais répondu', True),
    ('Prix', False),
    ('Concurrent', False),
    ('Reporté', False),
    # MRY2 — les cinq motifs que Meryem utilise réellement au téléphone et qui
    # manquaient : sans eux, « Autre » avalait les vraies raisons et le KPI
    # « perdus avec motif » (MRY21) ne disait plus rien. Aucun n'est « junk » :
    # ce sont des pertes commerciales réelles, pas des faux prospects.
    ('Locataire', False),
    ('Consommation trop faible', False),
    ('Déjà équipé', False),
    ('Ne plus contacter', False),
    ('Devis refusé', False),
    # AGR521 (05/10/2026) — pompage : un accord refusé (subvention FDA, DPA)
    # ou un forage trop faible finissait en « Autre » / « Reporté », et rien
    # n'était appris. Pertes commerciales réelles, jamais « junk ».
    ('Subvention non obtenue', False),
    ('Eau insuffisante / forage', False),
    # CIQ514 (06/10/2026) — pertes d'une affaire PRO (commerce, industrie) : la
    # banque a refusé, la direction a reporté, le bailleur des murs a dit non,
    # le budget passe à l'exercice suivant… Jusqu'ici tout finissait en
    # « Reporté » ou « Autre » et rien n'était appris. Pertes commerciales
    # réelles, jamais « junk » ; ajoutées SANS migration par
    # `completer_motifs_perte`. Libellés ✎ à valider par Reda.
    ('Financement refusé (banque / organisme)', False),
    ('Décision interne reportée', False),
    ('Refus du bailleur des murs', False),
    ("Budget reporté à l'exercice suivant", False),
    ('Contrainte de raccordement au réseau', False),
    ('Toiture ou structure inadaptée (visite)', False),
    ('Consultation : autre prestataire retenu', False),
]

# MRY2 — étiquettes standard. `Lead.tags` reste un TEXTE LIBRE : cette liste
# n'est qu'une source de suggestions et de couleurs, jamais une contrainte.
# Les deux dernières sont celles que `poser_tag_lead` écrit à la clôture d'une
# cadence (MRY11) : les seeder évite qu'elles arrivent sans couleur ni libellé
# dans l'écran Paramètres → CRM.
_DEFAULT_TAGS = [
    'Compare les devis',
    'Facilité de paiement',
    'Décision à plusieurs',
    "Client à l'étranger",
    'En construction',
    'Déjà équipé',
    'Attente facture',
    'Injoignable 6 appels',
    'Devis sans suite',
    # MRY30 — l'étiquette du dormant JAMAIS CHIFFRÉ, posée par
    # `services.placer_anciens_leads` : seedée pour la même raison que les
    # deux précédentes (arriver sans couleur ni libellé dans Paramètres → CRM
    # ferait croire à une saisie libre).
    'Jamais chiffré',
    # SUIVI E26 (30/09/2026) — l'étiquette de clôture de la cadence courte
    # « deuxième affaire » (`services._CLOTURE_TAG_DEUXIEME_AFFAIRE`), seedée
    # comme les autres étiquettes de clôture ; un test garde les deux libellés
    # identiques.
    'Deuxième affaire sans réponse',
    # AGR520 (05/10/2026) — l'étiquette posée par la réponse « En attente
    # d'un accord (DPA / banque) » (`services.TAG_ATTENTE_ACCORD`).
    'Attend un accord (DPA / banque)',
    # CIQ508 (06/10/2026) — une étiquette par RAISON de l'attente B2B
    # (`services.RAISONS_ATTENTE`) ; `administration` pose celle d'AGR520.
    'Attend la direction / le comité',
    "Attend la banque / l'organisme de financement",
    'Attend le bailleur des murs',
    "Budget de l'exercice suivant",
    'Consultation en cours',
]


def seed_tags(company):
    """MRY2 — pose les étiquettes standard manquantes (idempotent, ADDITIF).

    `LeadTag` n'avait aucun seeder : chaque société démarrait avec une liste
    vide. `get_or_create` par `(company, nom)` — jamais de doublon, jamais de
    modification d'une étiquette existante (couleur ou archivage compris),
    jamais de suppression."""
    if company is None:
        return
    for nom in _DEFAULT_TAGS:
        LeadTag.objects.get_or_create(company=company, nom=nom,
                                      defaults={'couleur': ''})


def completer_motifs_perte(company):
    """MRY2 — ajoute les motifs standard MANQUANTS d'une société.

    `seed_motifs_perte` ne seede QUE les sociétés qui n'ont AUCUN motif : une
    société déjà personnalisée n'a donc jamais reçu les cinq motifs de MRY2.
    Cette fonction complète, sans jamais toucher un motif existant (libellé,
    `est_junk`, archivage) ni en supprimer un.

    ACRM25 — chaque motif standard n'est proposé qu'UNE fois par société
    (``MotifPerteStandardPropose``) : un motif standard renommé ou supprimé
    par la société ne ressuscite jamais ; un motif standard ajouté plus tard
    au référentiel est proposé une fois."""
    from .models import MotifPerteStandardPropose

    if company is None:
        return
    deja = set(MotifPerteStandardPropose.objects.filter(
        company=company).values_list('nom', flat=True))
    for nom, est_junk in _DEFAULT_MOTIFS_PERTE:
        if nom in deja:
            continue
        MotifPerte.objects.get_or_create(
            company=company, nom=nom, defaults={'est_junk': est_junk})
        MotifPerteStandardPropose.objects.get_or_create(
            company=company, nom=nom)


def _renommer_motif_sur_leads(company, ancien, nouveau, user):
    """ACRM25 — ``Lead.motif_perte`` suit le renommage du motif, avec une
    ligne « modification en masse » au chatter de chaque lead."""
    for lead in Lead.objects.filter(company=company,
                                    motif_perte__iexact=ancien):
        activity.log_bulk_change(lead, user, 'motif_perte',
                                 lead.motif_perte, nouveau)
        Lead.objects.filter(pk=lead.pk).update(
            motif_perte=nouveau, lock_version=F('lock_version') + 1)


def _renommer_tag_sur_leads(company, ancien, nouveau, user):
    """ACRM25 — le JETON ``ancien`` de ``Lead.tags`` (texte libre séparé
    par des virgules, comparaison insensible à la casse) devient
    ``nouveau`` ; une ligne « modification en masse » au chatter de chaque
    lead touché."""
    cible = (ancien or '').strip().casefold()
    if not cible:
        return
    for lead in Lead.objects.filter(company=company, tags__icontains=ancien):
        jetons = [(t or '').strip() for t in (lead.tags or '').split(',')]
        if not any(j.casefold() == cible for j in jetons):
            continue
        nouveaux = [nouveau if j.casefold() == cible else j
                    for j in jetons if j]
        valeur = ', '.join(nouveaux)[:500]
        activity.log_bulk_change(lead, user, 'tags', lead.tags, valeur)
        Lead.objects.filter(pk=lead.pk).update(
            tags=valeur, lock_version=F('lock_version') + 1)


def seed_motifs_perte(company):
    """Crée les motifs de perte standards pour une société qui n'en a AUCUN
    (idempotent, additif) — mêmes garanties que ``seed_canaux`` : ne touche
    jamais une liste déjà personnalisée par le fondateur, jamais de doublon
    (``get_or_create`` par nom), jamais de modification d'un motif existant."""
    from .models import MotifPerteStandardPropose

    if company is None or MotifPerte.objects.filter(company=company).exists():
        return
    for nom, est_junk in _DEFAULT_MOTIFS_PERTE:
        MotifPerte.objects.get_or_create(
            company=company, nom=nom, defaults={'est_junk': est_junk})
        # ACRM25 — mémoire : proposé une fois, jamais ressuscité.
        MotifPerteStandardPropose.objects.get_or_create(
            company=company, nom=nom)


class MotifPerteViewSet(UsageGuardedDestroyMixin, CompanyScopedModelViewSet):
    """Motifs de perte gérés (Paramètres → CRM). Lecture tout rôle,
    écriture admin. Garde-fou (L779) : un motif utilisé par des leads ne se
    supprime pas — l'admin l'archive plutôt (comme pour les canaux).
    VX241(b) — la suppression effective écrit désormais une ligne AuditLog
    (UsageGuardedDestroyMixin) : MotifPerte n'est pas dans TRACKED_MODELS."""
    parser_classes = [JSONParser]  # ENF6 (D2) — aucun upload sur cette vue
    queryset = MotifPerte.objects.all()
    serializer_class = MotifPerteSerializer

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]
        return [IsAdminRole()]

    def list(self, request, *args, **kwargs):
        # PUB28 — amorçage paresseux : à la 1re consultation, on peuple les
        # motifs de perte standards de la société (même patron que
        # CanalViewSet.list — préserve le comportement existant : une société
        # ayant déjà des motifs n'est jamais touchée).
        if request.user.company_id:
            seed_motifs_perte(request.user.company)
            # MRY2 — `seed_motifs_perte` ne sert QUE les sociétés sans aucun
            # motif : une liste déjà personnalisée n'avait donc jamais reçu
            # les motifs standard ajoutés après coup. On COMPLÈTE ici, sans
            # jamais modifier ni supprimer un motif existant. ACRM25 — chaque
            # motif standard n'est proposé qu'UNE fois (mémoire
            # ``MotifPerteStandardPropose``) : renommé ou supprimé, il ne
            # ressuscite plus.
            completer_motifs_perte(request.user.company)
        return super().list(request, *args, **kwargs)

    def perform_update(self, serializer):
        """ACRM25 — renommer un motif EN USAGE renomme aussi
        ``Lead.motif_perte`` des leads qui le portent (une ligne « en masse »
        au chatter de chacun)."""
        ancien = serializer.instance.nom
        motif = serializer.save()
        if motif.nom != ancien:
            _renommer_motif_sur_leads(motif.company, ancien, motif.nom,
                                      self.request.user)

    def destroy_guard_message(self, motif):
        if _motif_en_usage(motif.company, motif.nom) > 0:
            return ("Ce motif est utilisé par des leads — archivez-le "
                    "plutôt que de le supprimer.")
        return None


# Canaux par défaut (clés = Lead.Canal) — 'site_web' est PROTÉGÉ (webhook site).
_DEFAULT_CANAUX = [
    ('meta_ads', 'Publicité Meta', False),
    ('whatsapp_ctwa', 'WhatsApp/CTWA', False),
    ('site_web', 'Site web', True),
    ('google_ads', 'Google Ads', False),
    ('reference', 'Référence', False),
    ('telephone', 'Téléphone', False),
    ('walk_in', 'Visite/Walk-in', False),
    ('autre', 'Autre', False),
]


def seed_canaux(company):
    """Crée les canaux par défaut pour une société qui n'en a aucun (idempotent,
    additif). 'site_web' est marqué protégé."""
    if company is None or Canal.objects.filter(company=company).exists():
        return
    for i, (cle, libelle, protege) in enumerate(_DEFAULT_CANAUX):
        Canal.objects.get_or_create(
            company=company, cle=cle,
            defaults={'libelle': libelle, 'ordre': i, 'protege': protege})


class CanalViewSet(UsageGuardedDestroyMixin, CompanyScopedModelViewSet):
    """Canaux / sources de lead gérés (Paramètres → CRM). Lecture tout rôle,
    écriture admin. Garde-fous : un canal protégé ('site_web') ne se supprime
    pas, et aucun canal utilisé par des leads ne se supprime.
    VX241(b) — la suppression effective écrit désormais une ligne AuditLog
    (UsageGuardedDestroyMixin) : Canal n'est pas dans TRACKED_MODELS."""
    parser_classes = [JSONParser]  # ENF6 (D2) — aucun upload sur cette vue
    queryset = Canal.objects.all()
    serializer_class = CanalSerializer

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]
        return [IsAdminRole()]

    def list(self, request, *args, **kwargs):
        # Amorçage paresseux : à la 1re consultation, on peuple les canaux par
        # défaut de la société (préserve le comportement existant).
        if request.user.company_id:
            seed_canaux(request.user.company)
        return super().list(request, *args, **kwargs)

    def destroy_guard_message(self, canal):
        if canal.protege:
            return ("Ce canal est protégé (utilisé par le site web) et "
                    "ne peut pas être supprimé.")
        if Lead.objects.filter(company=canal.company, canal=canal.cle).exists():
            return ("Ce canal est utilisé par des leads — archivez-le "
                    "plutôt que de le supprimer.")
        return None


@extend_schema(
    parameters=PARAMETRES_MENU,
    responses=sd.liste('CrmAssignableUser'))
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin])
def assignable_users(request):
    """Employés assignables comme responsable d'un lead (société courante).

    Léger et accessible à la Commerciale (le sélecteur de responsable doit
    fonctionner pour elle, pas seulement pour l'admin) — contrairement à
    /users/ réservé à l'admin. Avatar Odoo (initiales/photo), nom, prénom, poste.
    """
    from .collegues import collegues_assignables, filtrer_par_permission
    from .selectors import ligne_assignable
    qs = filtrer_par_permission(collegues_assignables(request.user).order_by('username'),
                                request.query_params.get('permission'), request.query_params.get('lead'), request.user)
    return Response([ligne_assignable(u) for u in qs])  # ACHT1504 — nom servi
