"""NTOBS1 — endpoints publics de la page de statut.

Aucune authentification, aucune donnée société : ne renvoie QUE les
composants/incidents SYSTÈME (``company=None``) — un enregistrement
société-spécifique (si un jour construit) ne doit JAMAIS fuiter ici.
Throttlé par IP (best-effort, sans dépendance externe, même patron que
``apps.sav.public_views.SavPublicThrottle``).
"""
import logging
from datetime import timedelta

from django.core.cache import cache
from django.db import models
from django.http import Http404, HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import generics, serializers as drf_serializers, status
from rest_framework.decorators import authentication_classes, api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny, BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle

from .models import (
    ComponentStatus, ComponentStatusLog, IncidentPublic, StatusSubscriber,
    UptimeDayBucket,
)
from .serializers import (
    ComponentStatusLogSerializer, ComponentStatusPublicSerializer,
    IncidentPublicSerializer, UptimeDayBucketSerializer,
)

logger = logging.getLogger(__name__)

PUBLIC_STATUS_CACHE_KEY = 'statuspage:public:status'
PUBLIC_STATUS_CACHE_SECONDS = 60
UPTIME_HISTORY_DAYS = 90
# ACEL36 — 3 passages de `rafraichir_composants` (5 min) manqués = données périmées.
STATUT_PERIME_APRES = timedelta(minutes=15)


class StatuspagePublicThrottle(SimpleRateThrottle):
    """Limite le débit des endpoints publics par IP (sans dépendance externe)."""

    scope = 'statuspage_public'
    rate = '60/minute'

    def get_rate(self):
        return self.rate

    def get_cache_key(self, request, view):
        ident = self.get_ident(request)
        return self.cache_format % {'scope': self.scope, 'ident': ident}


def _statut_global(composants):
    """Agrège le pire statut des composants système visibles publiquement."""
    ordre = {
        ComponentStatus.Statut.MAJOR_OUTAGE: 3,
        ComponentStatus.Statut.PARTIAL_OUTAGE: 2,
        ComponentStatus.Statut.DEGRADED: 1,
        ComponentStatus.Statut.OPERATIONAL: 0,
    }
    pire = ComponentStatus.Statut.OPERATIONAL
    for comp in composants:
        if ordre.get(comp['statut'], 0) > ordre.get(pire, 0):
            pire = comp['statut']
    return pire


@extend_schema(responses=inline_serializer('PublicStatusReponse', {
    'overall_status': drf_serializers.CharField(),
    'composants': ComponentStatusPublicSerializer(many=True),
    'donnees_perimees': drf_serializers.BooleanField(),
    'generated_at': drf_serializers.DateTimeField(),
}))
@api_view(['GET'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([StatuspagePublicThrottle])
def public_status(request):
    """GET /api/django/statuspage/public/ — statut courant des composants système.

    Cache 60 s (mémoire partagée Django) : jamais plus d'une requête DB par
    minute pour ce endpoint, quel que soit le trafic public.
    """
    cached = cache.get(PUBLIC_STATUS_CACHE_KEY)
    if cached is not None:
        return Response(cached)

    composants_qs = ComponentStatus.objects.filter(company__isnull=True)
    composants = ComponentStatusPublicSerializer(composants_qs, many=True).data
    derniere = composants_qs.aggregate(m=models.Max('derniere_verification'))['m']
    perimees = derniere is None or timezone.now() - derniere > STATUT_PERIME_APRES
    payload = {
        'overall_status': 'inconnu' if perimees else _statut_global(composants),
        'composants': composants,
        'donnees_perimees': perimees,
        'generated_at': timezone.now().isoformat(),
    }
    cache.set(PUBLIC_STATUS_CACHE_KEY, payload, PUBLIC_STATUS_CACHE_SECONDS)
    return Response(payload)


class PublicIncidentsView(generics.ListAPIView):
    """GET /api/django/statuspage/public/incidents/ — historique 90 jours.

    Système uniquement (``company=None``), paginé (pagination DRF par défaut
    du projet), jamais un incident société-spécifique.
    """

    serializer_class = IncidentPublicSerializer
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [StatuspagePublicThrottle]

    def get_queryset(self):
        depuis = timezone.now() - timedelta(days=UPTIME_HISTORY_DAYS)
        return (
            IncidentPublic.objects
            .filter(company__isnull=True, debute_le__gte=depuis)
            .prefetch_related('updates', 'composants')
            .order_by('-debute_le')
        )


class PublicIncidentDetailView(generics.RetrieveAPIView):
    """NTOBS2 — GET /api/django/statuspage/public/incidents/<pk>/ : détail
    d'UN incident système (utilisé par la page de détail/post-mortem)."""

    serializer_class = IncidentPublicSerializer
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [StatuspagePublicThrottle]

    def get_queryset(self):
        return (
            IncidentPublic.objects
            .filter(company__isnull=True)
            .prefetch_related('updates', 'composants')
        )


class IsDirecteurOrAdmin(BasePermission):
    """NTOBS2 — action réservée Directeur/Administrateur (même patron que
    ``apps.credit.views.IsDirecteurOrAdmin``, dupliqué localement : chaque
    app définit sa propre garde, jamais un import cross-app d'une classe de
    permission d'une autre app satellite)."""

    def has_permission(self, request, view):
        u = request.user
        if not (u and u.is_authenticated):
            return False
        if getattr(u, 'is_superuser', False) or getattr(u, 'is_admin_role', False):
            return True
        role = getattr(u, 'role', None)
        return bool(role and not getattr(u, 'est_externe', False)
                    and role.nom in ('Directeur', 'Administrateur'))


@extend_schema(request=None, responses=IncidentPublicSerializer)
@api_view(['POST'])
@permission_classes([IsAuthenticated, IsDirecteurOrAdmin])
def publier_postmortem(request, pk):
    """NTOBS2 — POST statuspage/incidents/<pk>/publier-postmortem/.

    Publie le post-mortem d'un incident RÉSOLU (``statut=resolved``). Le
    texte (``postmortem_markdown``) est rédigé par le fondateur — texte libre,
    aucune génération automatique. Idempotent : republier ne fait
    qu'actualiser ``postmortem_publie_le``.
    """
    # Portée EXPLICITE (YRBAC11) : la page de statut ne publie que les
    # incidents SYSTÈME (``company=None``, cf. les vues publiques ci-dessus).
    # Sans ce filtre, un Directeur d'un tenant pouvait publier le post-mortem
    # d'un incident rattaché à une AUTRE société.
    #
    # ASEC44 — un incident PLATEFORME (``company=None``, affiché sur la page
    # de statut publique de TOUS les tenants) n'est publié que par la
    # plateforme (superuser) ; un Directeur/Administrateur de tenant ne
    # publie que les incidents de SA société (jamais ceux d'une autre : 404).
    user = request.user
    portee = models.Q(company__isnull=True)
    if getattr(user, 'company_id', None):
        portee |= models.Q(company_id=user.company_id)
    incident = get_object_or_404(IncidentPublic.objects.filter(portee), pk=pk)
    if incident.company_id is None and not user.is_superuser:
        return Response(
            {'detail': "Incident plateforme : publication réservée à "
                       "l'équipe plateforme."},
            status=status.HTTP_403_FORBIDDEN)
    if incident.statut != IncidentPublic.Statut.RESOLVED:
        return Response(
            {'detail': "L'incident doit être résolu avant de publier un post-mortem."},
            status=status.HTTP_400_BAD_REQUEST)
    if not incident.postmortem_markdown.strip():
        return Response(
            {'detail': 'Le contenu du post-mortem est vide.'},
            status=status.HTTP_400_BAD_REQUEST)
    incident.postmortem_publie_le = timezone.now()
    incident.save(update_fields=['postmortem_publie_le', 'updated_at'])
    # NTOBS30 — action Fiabilité sensible journalisée dans audit.AuditLog
    # (infra déjà existante). Ce module n'est PAS ``core`` : ``apps.statuspage``
    # n'est pas couvert par le contrat import-linter
    # ``core-foundation-is-a-base-layer`` (qui interdit UNIQUEMENT à ``core``
    # d'importer ``apps``) — même patron déjà utilisé par de nombreuses autres
    # apps satellites (crm, compta, contrats…), jamais un import depuis
    # ``core``. Jamais de donnée sensible en clair (pas le contenu du
    # post-mortem, juste un résumé).
    from apps.audit.recorder import record as audit_record
    from apps.audit.models import AuditLog

    audit_record(
        AuditLog.Action.STATUS, instance=incident,
        detail=f'Post-mortem publié pour l\'incident « {incident.titre} ».')
    return Response(IncidentPublicSerializer(incident).data)


# ── NTOBS33 — historique brut des changements de statut (admin interne) ────

_SEVERITE_SUGGEREE = {
    ComponentStatus.Statut.MAJOR_OUTAGE: IncidentPublic.Severite.CRITIQUE,
    ComponentStatus.Statut.PARTIAL_OUTAGE: IncidentPublic.Severite.MAJEURE,
    ComponentStatus.Statut.DEGRADED: IncidentPublic.Severite.MINEURE,
}


class HistoriqueStatutComponentView(generics.ListAPIView):
    """GET /api/django/statuspage/historique-statut/ — Directeur/
    Administrateur uniquement : les 30 derniers changements de statut
    RÉELLEMENT détectés (tous composants confondus), pour vérifier
    « ce composant a-t-il vraiment flanché » avant de publier un incident
    manuellement."""

    serializer_class = ComponentStatusLogSerializer
    permission_classes = [IsAuthenticated, IsDirecteurOrAdmin]
    pagination_class = None

    def get_queryset(self):
        # Cloisonnement société : les logs du tenant + les composants SYSTÈME
        # (company NULL, partagés par construction) — jamais ceux d'un autre
        # tenant (check_tenant_isolation).
        return ComponentStatusLog.objects.filter(
            models.Q(company=self.request.user.company)
            | models.Q(company__isnull=True)
        ).order_by('-created_at')[:30]


@extend_schema(responses=inline_serializer('PrefillIncidentDepuisLog', {
    'titre': drf_serializers.CharField(),
    'severite': drf_serializers.CharField(),
    'region': drf_serializers.CharField(),
    'composants': drf_serializers.ListField(child=drf_serializers.CharField()),
    'debute_le': drf_serializers.DateTimeField(),
}))
@api_view(['GET'])
@permission_classes([IsAuthenticated, IsDirecteurOrAdmin])
def prefill_incident_depuis_log(request, pk):
    """GET /api/django/statuspage/historique-statut/<pk>/prefill-incident/ —
    pré-remplit (sans RIEN créer — l'humain reste décisionnaire) les champs
    d'un nouvel ``IncidentPublic`` à partir d'un événement de l'historique
    brut. La sévérité est une SUGGESTION dérivée du nouveau statut, jamais un
    texte narratif généré automatiquement (le titre reste à écrire par le
    fondateur — cf. règle checked-facts-only du module)."""
    # YRBAC11/object-scope-sweep — scopé société OU système (même patron que
    # HistoriqueStatutComponentView ci-dessus) : sans ce filtre, un
    # Directeur/Administrateur d'un tenant pouvait préremplir depuis
    # l'historique brut d'un composant d'une AUTRE société.
    log = get_object_or_404(
        ComponentStatusLog.objects.filter(
            models.Q(company=request.user.company)
            | models.Q(company__isnull=True)),
        pk=pk)
    severite = _SEVERITE_SUGGEREE.get(
        log.nouveau_statut, IncidentPublic.Severite.MINEURE)
    return Response({
        'titre': '',
        'severite': severite,
        'region': log.region,
        'composants': [log.composant],
        'debute_le': log.created_at,
    })


@extend_schema(responses={200: {
    # ENF11 — un DictField de premier niveau n'est pas résoluble par
    # drf-spectacular (repli « objet libre ») : schéma brut. Clé = nom de
    # composant (dynamique) -> frise de {date, statut, pct}. ``pct`` est un
    # DecimalField du modèle, servi en chaîne (COERCE_DECIMAL_TO_STRING).
    'type': 'object',
    'additionalProperties': {'type': 'array', 'items': {
        'type': 'object',
        'properties': {
            'date': {'type': 'string', 'format': 'date'},
            'statut': {'type': 'string'},
            'pct': {'type': 'string', 'format': 'decimal', 'nullable': True},
        },
        'required': ['date', 'statut', 'pct'],
    }},
}})
@api_view(['GET'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([StatuspagePublicThrottle])
def public_uptime_90j(request):
    """GET /api/django/statuspage/public/uptime-90j/ — frise 90 jours.

    Système uniquement (``company=None``), agrégats PRÉ-CALCULÉS (jamais un
    recalcul depuis des logs bruts à chaque requête) : renvoie
    ``{composant: [{date, statut, pct}, ...]}``."""
    depuis = timezone.now().date() - timedelta(days=UPTIME_HISTORY_DAYS)
    buckets = (
        UptimeDayBucket.objects
        .filter(company__isnull=True, date__gte=depuis)
        .order_by('composant', 'date')
    )
    data = UptimeDayBucketSerializer(buckets, many=True).data
    par_composant = {}
    for row in data:
        par_composant.setdefault(row['composant'], []).append({
            'date': row['date'],
            'statut': row['statut_pire_du_jour'],
            'pct': row['pct_disponible_jour'],
        })
    return Response(par_composant)


# ── NTOBS15 — abonnement aux notifications d'incidents ──────────────────

class StatusSubscribeThrottle(SimpleRateThrottle):
    """Anti-abus dédié (distinct de ``StatuspagePublicThrottle`` — action
    d'ÉCRITURE, plus stricte que la simple lecture publique)."""

    scope = 'statuspage_abonner'
    rate = '5/hour'

    def get_rate(self):
        return self.rate

    def get_cache_key(self, request, view):
        ident = self.get_ident(request)
        return self.cache_format % {'scope': self.scope, 'ident': ident}


def _envoyer_email_confirmation(abonne, request):
    from django.conf import settings
    from django.core.mail import send_mail

    # AANA43 — lien ABSOLU. Le point de confirmation vit sur l'hôte de l'API
    # (derrière le proxy TLS, ``SECURE_PROXY_SSL_HEADER`` donne le bon schéma) ;
    # ``PUBLIC_SITE_URL`` est l'origine du SITE, où cette route n'existe pas.
    lien = request.build_absolute_uri(
        f'/api/django/statuspage/public/confirmer/'
        f'{abonne.token_desabonnement}/')
    try:
        send_mail(
            'Confirmez votre abonnement au statut Taqinor',
            f'Cliquez pour confirmer votre abonnement : {lien}\n\n'
            "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.",
            getattr(settings, 'DEFAULT_FROM_EMAIL', 'noreply@erp.local'),
            [abonne.email],
            fail_silently=True,
        )
    except Exception:  # noqa: BLE001 — no-op silencieux, jamais bloquant (D-ENF22-BLE001)
        logger.warning("views._envoyer_email_confirmation : erreur ignorée (mode dégradé)", exc_info=True)


@extend_schema(
    request=inline_serializer('PublicAbonnerRequete', {
        'email': drf_serializers.EmailField(),
        'region_filtre': drf_serializers.CharField(required=False),
    }),
    responses={202: inline_serializer('PublicAbonnerReponse', {
        'detail': drf_serializers.CharField(),
    })})
@api_view(['POST'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([StatusSubscribeThrottle])
def public_abonner(request):
    """POST /api/django/statuspage/public/abonner/ — double opt-in.

    Sans backend e-mail réel configuré (``SENDGRID_API_KEY`` absent),
    l'envoi retombe sur le backend console de Django — NO-OP réseau
    silencieux, jamais une exception."""
    email = (request.data.get('email') or '').strip().lower()
    if not email or '@' not in email:
        return Response(
            {'detail': 'Adresse e-mail invalide.'}, status=status.HTTP_400_BAD_REQUEST)
    region_filtre = (request.data.get('region_filtre') or '').strip()

    abonne, _created = StatusSubscriber.objects.get_or_create(
        email=email, defaults={'region_filtre': region_filtre})
    if not abonne.confirme:
        _envoyer_email_confirmation(abonne, request)
    return Response(
        {'detail': 'Un e-mail de confirmation a été envoyé.'},
        status=status.HTTP_202_ACCEPTED)


@extend_schema(responses=inline_serializer('PublicConfirmerAbonnementReponse', {
    'detail': drf_serializers.CharField(),
}))
@api_view(['GET'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([StatuspagePublicThrottle])
def public_confirmer_abonnement(request, token):
    """GET /api/django/statuspage/public/confirmer/<token>/ — le jeton EST
    l'authentification (comme un lien de désabonnement classique)."""
    abonne = StatusSubscriber.objects.filter(
        token_desabonnement=token).first()
    if abonne is None:
        raise Http404
    if not abonne.confirme:
        abonne.confirme = True
        abonne.save(update_fields=['confirme', 'updated_at'])
    return Response({'detail': 'Abonnement confirmé.'})


@extend_schema(methods=['GET'], request=None,
               responses={(200, 'text/html'): OpenApiTypes.STR})  # APUB49 — page sans effet
@extend_schema(methods=['POST'], request=None,
               responses=inline_serializer('PublicDesabonnerReponse', {
                   'detail': drf_serializers.CharField(),
               }))
@api_view(['GET', 'POST'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([StatuspagePublicThrottle])
def public_desabonner(request, token):
    """…/statuspage/public/desabonner/<token>/ — sans authentification (le
    jeton EST l'accès). APUB49 : GET = page de confirmation SANS effet (l'analyse
    de liens d'une messagerie suit les GET) ; POST = désabonnement."""
    abonnes = StatusSubscriber.objects.filter(token_desabonnement=token)
    if request.method == 'GET':
        if not abonnes.exists():
            raise Http404
        page = HttpResponse(_PAGE_DESABONNER, content_type='text/html; charset=utf-8')
        page['X-Robots-Tag'] = 'noindex'
        return page
    deleted, _ = abonnes.delete()
    if not deleted:
        raise Http404
    return Response({'detail': 'Désabonnement effectué.'})


_PAGE_DESABONNER = (
    '<!doctype html><html lang="fr"><head><meta charset="utf-8">'
    '<meta name="robots" content="noindex"><title>Se désabonner</title></head><body>'
    '<p>Ne plus recevoir les e-mails d’incident ?</p>'
    '<form method="post"><button type="submit">Me désabonner</button></form></body></html>')
