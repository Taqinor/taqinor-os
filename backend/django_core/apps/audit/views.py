"""API de lecture du Journal d'activité (Feature G).

Deux endpoints, tous deux réservés à la permission « Voir le Journal
d'activité » (Directeur par défaut) :

* ``stats`` — comptes d'actions bucketés à l'heure (Jour), au jour (Semaine /
  Mois), en Africa/Casablanca, avec filtres (utilisateurs, type d'action,
  module/modèle, plage de dates) ;
* la liste paginée filtrable (plus récent d'abord, mêmes filtres + recherche),
  reliant chaque ligne à l'objet sous-jacent quand il existe.

Tout est company-scopé côté serveur. Les horodatages sont stockés en UTC ; le
bucketing et l'affichage se font en Africa/Casablanca.
"""
import re
from datetime import datetime, timedelta, date as date_cls
from zoneinfo import ZoneInfo

from django.contrib.contenttypes.models import ContentType
from django.utils.dateparse import parse_datetime
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, viewsets, filters
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import BasePermission
from rest_framework.response import Response

from authentication.permissions import IsAdminRole, IsAuthenticatedInterne
from core.champs_stricts import entier_ou_400
from core.exemple_ouverture import journal_sans_exemple

from .models import AuditLog
from .selectors import reconstruct_as_of
from .serializers import (
    AuditLogSerializer, VALEUR_RESERVEE, ligne_entierement_cachee, valeur_masquee)
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema_view
from rest_framework import serializers as drf_serializers

CASABLANCA = ZoneInfo('Africa/Casablanca')


class CanViewActivityLog(BasePermission):
    """Permission « journal_activite_voir » (Directeur par défaut)."""
    message = "Accès au Journal d'activité non autorisé."

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user and user.is_authenticated
            and getattr(user, 'can_view_activity_log', False)
        )


FILTRES_AUDIT = [
    OpenApiParameter('user', OpenApiTypes.STR, required=False),
    OpenApiParameter('action', OpenApiTypes.STR, required=False),
    OpenApiParameter('module', OpenApiTypes.STR, required=False),
    OpenApiParameter('model', OpenApiTypes.STR, required=False),
    OpenApiParameter('object_id', OpenApiTypes.STR, required=False),
    OpenApiParameter('from', OpenApiTypes.STR, required=False),
    OpenApiParameter('to', OpenApiTypes.STR, required=False),
    OpenApiParameter('search', OpenApiTypes.STR, required=False),
]
LIMITE = OpenApiParameter(
    'limit', {'type': 'integer', 'minimum': 1}, required=False,
    description='1 à 500 (défaut 100) ; au-delà de 500, plafonné à 500.')


def _limite(params):
    """``limit`` STRICT (``LIMITE``) : absent → 100 ; vide, répété ou
    illisible → 400 (``?limit=`` retombait en silence sur le défaut, et la
    dernière occurrence d'un ``limit`` répété était lue)."""
    valeurs = params.getlist('limit')
    if len(valeurs) > 1 or (valeurs and not valeurs[0].strip()):
        raise serializers.ValidationError(
            {'limit': ['Un seul entier attendu.']})
    return entier_ou_400(valeurs[0] if valeurs else None, 'limit', 100, 1, 500)


def _company_qs(request):
    qs = AuditLog.objects.select_related('user', 'content_type')
    user = request.user
    if user.company_id:
        return qs.filter(company=user.company)
    if user.is_superuser:
        return qs
    return qs.none()


def _ids_utilisateurs(valeurs):
    """Identifiants d'utilisateur lisibles d'un filtre ``?user=`` : chiffres
    ASCII seulement et dans l'entier 32 bits (api-fuzz-full 24/10 : « ² » passe
    ``str.isdigit`` mais pas ``int()`` -> 400 ; un entier géant déborde la
    colonne). Une valeur illisible est ignorée, comme avant."""
    return [int(v) for v in valeurs
            if re.fullmatch(r'[0-9]{1,10}', str(v)) and int(v) <= 2147483647]


def _apply_filters(qs, params):
    """Filtres communs au graphe et à la liste."""
    users = params.getlist('user') or params.getlist('user[]')
    if users:
        qs = qs.filter(user_id__in=_ids_utilisateurs(users))
    actions = params.getlist('action') or params.getlist('action[]')
    if actions:
        qs = qs.filter(action__in=actions)
    module = params.get('module')
    if module:
        qs = qs.filter(content_type__app_label=module)
    model = params.get('model')
    if model:
        qs = qs.filter(content_type__model=model)
    # VX98 — deep-link « Historique » depuis une fiche : pré-filtre sur CET
    # objet (index (content_type, object_id)). object_id est un CharField.
    object_id = params.get('object_id')
    if object_id:
        qs = qs.filter(object_id=str(object_id))
    date_from = _parse_date(params.get('from'))
    date_to = _parse_date(params.get('to'))
    if date_from:
        start = datetime.combine(date_from, datetime.min.time(), CASABLANCA)
        qs = qs.filter(timestamp__gte=start)
    if date_to:
        end = datetime.combine(
            date_to, datetime.min.time(), CASABLANCA) + timedelta(days=1)
        qs = qs.filter(timestamp__lt=end)
    search = (params.get('search') or '').strip()
    if chr(0) in search:
        # api-fuzz full 24/10 — même règle que ``SearchFilter`` (core) : un
        # terme porteur d'un caractère nul ne désigne AUCUNE ligne (aucun texte
        # stocké n'en contient) → liste vide ; il levait PostgreSQL (500).
        return qs.none()
    if search:
        from django.db.models import Q
        qs = qs.filter(
            Q(object_repr__icontains=search)
            | Q(detail__icontains=search)
            | Q(actor_username__icontains=search)
        )
    return qs


def _parse_date(value):
    if not value:
        return None
    try:
        return date_cls.fromisoformat(value)
    except (ValueError, TypeError):
        return None


def _period_bounds(period, anchor):
    """(start_local, end_local, granularity, bucket_keys) pour Jour/Semaine/Mois."""
    if period == 'semaine':
        monday = anchor - timedelta(days=anchor.weekday())
        start = datetime.combine(monday, datetime.min.time(), CASABLANCA)
        end = start + timedelta(days=7)
        keys = [(monday + timedelta(days=i)) for i in range(7)]
        return start, end, 'day', [d.isoformat() for d in keys]
    if period == 'mois':
        first = anchor.replace(day=1)
        if first.month == 12:
            nxt = first.replace(year=first.year + 1, month=1)
        else:
            nxt = first.replace(month=first.month + 1)
        start = datetime.combine(first, datetime.min.time(), CASABLANCA)
        end = datetime.combine(nxt, datetime.min.time(), CASABLANCA)
        ndays = (nxt - first).days
        keys = [(first + timedelta(days=i)).isoformat() for i in range(ndays)]
        return start, end, 'day', keys
    # Jour (défaut) : 24 buckets horaires.
    start = datetime.combine(anchor, datetime.min.time(), CASABLANCA)
    end = start + timedelta(days=1)
    keys = [f'{h:02d}' for h in range(24)]
    return start, end, 'hour', keys


_VIEWS_STATS_REPONSE = inline_serializer('ViewsStatsReponse', {
    'period': drf_serializers.JSONField(allow_null=True),
    'date': drf_serializers.JSONField(allow_null=True),
    'granularity': drf_serializers.JSONField(allow_null=True),
    'total': drf_serializers.JSONField(allow_null=True),
    'buckets': drf_serializers.JSONField(allow_null=True),
})


@extend_schema(
    parameters=FILTRES_AUDIT + [
        OpenApiParameter('period', OpenApiTypes.STR, required=False),
        OpenApiParameter('date', OpenApiTypes.STR, required=False),
    ],
    responses=_VIEWS_STATS_REPONSE)
@api_view(['GET'])
@permission_classes([CanViewActivityLog])
def stats(request):
    params = request.query_params
    period = (params.get('period') or 'jour').lower()
    anchor = _parse_date(params.get('date')) or datetime.now(CASABLANCA).date()
    start, end, granularity, keys = _period_bounds(period, anchor)

    qs = journal_sans_exemple(_company_qs(request)).filter(
        timestamp__gte=start, timestamp__lt=end)
    # Filtres optionnels (user/action/module/model/search) — pas la plage 'from/to'
    # qui est gérée par la période ici.
    qs = _apply_filters_no_range(qs, params)

    counts = {k: 0 for k in keys}
    by_action = {k: {} for k in keys}
    total = 0
    for ts, action in qs.values_list('timestamp', 'action'):
        local = ts.astimezone(CASABLANCA)
        key = f'{local.hour:02d}' if granularity == 'hour' \
            else local.date().isoformat()
        if key not in counts:
            continue
        counts[key] += 1
        by_action[key][action] = by_action[key].get(action, 0) + 1
        total += 1

    buckets = [
        {'key': k, 'count': counts[k], 'by_action': by_action[k]}
        for k in keys
    ]
    return Response({
        'period': period,
        'date': anchor.isoformat(),
        'granularity': granularity,
        'total': total,
        'buckets': buckets,
    })


def _apply_filters_no_range(qs, params):
    """Comme _apply_filters mais sans la plage from/to (déjà bornée par la
    période du graphe)."""
    users = params.getlist('user') or params.getlist('user[]')
    if users:
        qs = qs.filter(user_id__in=_ids_utilisateurs(users))
    actions = params.getlist('action') or params.getlist('action[]')
    if actions:
        qs = qs.filter(action__in=actions)
    module = params.get('module')
    if module:
        qs = qs.filter(content_type__app_label=module)
    model = params.get('model')
    if model:
        qs = qs.filter(content_type__model=model)
    # VX98 — deep-link « Historique » depuis une fiche : pré-filtre sur CET objet.
    object_id = params.get('object_id')
    if object_id:
        qs = qs.filter(object_id=str(object_id))
    search = (params.get('search') or '').strip()
    if chr(0) in search:
        # api-fuzz full 24/10 — même règle que ``SearchFilter`` (core) : un
        # terme porteur d'un caractère nul ne désigne AUCUNE ligne (aucun texte
        # stocké n'en contient) → liste vide ; il levait PostgreSQL (500).
        return qs.none()
    if search:
        from django.db.models import Q
        qs = qs.filter(
            Q(object_repr__icontains=search)
            | Q(detail__icontains=search)
            | Q(actor_username__icontains=search)
        )
    return qs


_VIEWS_META_REPONSE = inline_serializer('ViewsMetaReponse', {
    'users': drf_serializers.JSONField(allow_null=True),
    'actions': drf_serializers.JSONField(allow_null=True),
    'modules': drf_serializers.JSONField(allow_null=True),
})


@extend_schema(responses=_VIEWS_META_REPONSE)
@api_view(['GET'])
@permission_classes([CanViewActivityLog])
def meta(request):
    """Données pour peindre la barre de filtres : utilisateurs de la société +
    types d'action + modules/objets disponibles."""
    from authentication.models import CustomUser
    user = request.user
    users_qs = CustomUser.objects.all()
    if user.company_id:
        users_qs = users_qs.filter(company=user.company)
    elif not user.is_superuser:
        users_qs = users_qs.none()
    return Response({
        'users': [
            {'id': u.id, 'username': u.username}
            for u in users_qs.order_by('username')
        ],
        'actions': [
            {'value': v, 'label': lbl}
            for v, lbl in AuditLog.Action.choices
        ],
        'modules': [
            {'value': 'crm', 'label': 'CRM'},
            {'value': 'ventes', 'label': 'Ventes'},
            {'value': 'installations', 'label': 'Chantiers'},
            {'value': 'sav', 'label': 'Après-vente'},
            {'value': 'stock', 'label': 'Stock'},
            {'value': 'parametres', 'label': 'Paramètres'},
            {'value': 'authentication', 'label': 'Utilisateurs'},
            {'value': 'roles', 'label': 'Rôles'},
        ],
    })


@extend_schema_view(list=extend_schema(parameters=FILTRES_AUDIT))
class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    """Liste paginée filtrable du Journal d'activité (plus récent d'abord)."""
    serializer_class = AuditLogSerializer
    permission_classes = [CanViewActivityLog]
    filter_backends = [filters.OrderingFilter]
    ordering_fields = ['timestamp', 'action']
    ordering = ['-timestamp']
    #: ENF11 — modèle déclaré pour le schéma (type de ``{id}``) ; la lecture
    #: réelle reste ``get_queryset`` (scopée société + filtres).
    queryset = AuditLog.objects.none()

    def get_queryset(self):
        return _apply_filters(_company_qs(self.request), self.request.query_params)


# FG23 — onglet « Sécurité » : réutilise le Journal d'activité, pré-filtré aux
# évènements de sécurité (connexion, échec de connexion, alerte). Le frontend
# peut aussi simplement passer ?action=... à AuditLogViewSet ; cet endpoint
# offre un raccourci nommé. Mêmes filtres (user/from/to/search) et même garde.
SECURITY_ACTIONS = [
    AuditLog.Action.LOGIN,
    AuditLog.Action.LOGIN_FAILED,
    AuditLog.Action.SECURITY_ALERT,
    AuditLog.Action.LOGOUT,
]


@extend_schema(
    parameters=FILTRES_AUDIT + [LIMITE],
    responses=inline_serializer('AuditSecurityEvents', {
        'count': serializers.IntegerField(),
        'results': AuditLogSerializer(many=True)}))
@api_view(['GET'])
@permission_classes([CanViewActivityLog])
def security_events(request):
    """Évènements de sécurité (company-scopés, plus récent d'abord).

    Filtres : ``?action=`` (restreint au sous-ensemble sécurité), ``?user=``,
    ``?from=``/``?to=``, ``?search=``, ``?limit=`` (défaut 100, max 500)."""
    qs = _apply_filters(_company_qs(request), request.query_params)
    requested = (request.query_params.getlist('action')
                 or request.query_params.getlist('action[]'))
    allowed = {a.value for a in SECURITY_ACTIONS}
    if requested:
        qs = qs.filter(action__in=[a for a in requested if a in allowed])
    else:
        qs = qs.filter(action__in=list(allowed))
    limit = _limite(request.query_params)
    data = AuditLogSerializer(qs[:limit], many=True).data
    return Response({'count': len(data), 'results': data})


# NTPRT7 — onglet « Accès portail » : réutilise le Journal d'activité EXISTANT,
# pré-filtré ``via_portail=True`` (même patron que ``security_events``
# ci-dessus) — jamais un 2e système d'audit. Gardé par la MÊME permission que
# tout le reste du Journal (``CanViewActivityLog``, Directeur/admin interne
# par défaut) : un compte portail externe n'atteint de toute façon jamais
# ``/api/django/audit/*`` (exclu en amont, cf. ``roles.permissions``).
PORTAL_ACCESS_EVENTS_RESPONSE = inline_serializer('AuditPortalAccessEvents', {
    'count': serializers.IntegerField(),
    'results': AuditLogSerializer(many=True),
})


@extend_schema(parameters=FILTRES_AUDIT + [LIMITE],
               responses=PORTAL_ACCESS_EVENTS_RESPONSE)
@api_view(['GET'])
@permission_classes([CanViewActivityLog])
def portal_access_events(request):
    """Accès portail (company-scopés, plus récent d'abord).

    Filtres : ``?action=``, ``?user=``, ``?from=``/``?to=``, ``?search=``,
    ``?limit=`` (défaut 100, max 500) — les mêmes que ``security_events``,
    sur le sous-ensemble ``via_portail=True`` au lieu du sous-ensemble
    sécurité."""
    qs = _apply_filters(_company_qs(request), request.query_params)
    qs = qs.filter(via_portail=True)
    limit = _limite(request.query_params)
    data = AuditLogSerializer(qs[:limit], many=True).data
    return Response({'count': len(data), 'results': data})


# VX243(b) — lecture record-scopée du Journal (« l'historique de MON dossier »).
# Le Journal global (stats / AuditLogViewSet) reste gaté `can_view_activity_log`
# tout-ou-rien : un commercial ne peut pas voir qui a modifié SON propre lead
# sans recevoir la visibilité sur TOUTE la boîte. Cet endpoint ajoute la 2e
# borne de confiance — l'historique d'UN objet précis, autorisé au propriétaire
# de l'objet même sans la permission Journal.
@extend_schema(
    parameters=[LIMITE],
    responses=inline_serializer('AuditObjectHistory', {
        'count': serializers.IntegerField(),
        'results': AuditLogSerializer(many=True)}))
@api_view(['GET'])
@permission_classes([IsAuthenticatedInterne])
def object_history(request, content_type, object_id):
    """Historique (AuditLog) d'UN objet, record-scopé.

    Deux bornes :
    * un utilisateur avec ``can_view_activity_log`` voit l'historique de
      n'importe quel objet de SA société (parité avec le Journal global) ;
    * un utilisateur SANS cette permission ne voit que l'historique d'un objet
      dont il est le PROPRIÉTAIRE (``owner``/``created_by``/``assigned_to``) —
      la traçabilité de SON lead, et rien d'autre de la boîte.

    L'objet cible est résolu de façon GÉNÉRIQUE via ContentType (framework
    Django — jamais un import des ``models`` d'une app métier). Company-scopé
    strict : un objet d'une autre société est un 404, jamais une fuite.
    """
    try:
        app_label, model = content_type.split('.', 1)
        ct = ContentType.objects.get(app_label=app_label, model=model)
    except (ValueError, ContentType.DoesNotExist):
        return Response({'detail': 'content_type invalide'}, status=404)

    user = request.user
    company = user.company if user.company_id else None
    if company is None and not user.is_superuser:
        return Response({'detail': 'Non autorisé.'}, status=404)

    model_cls = ct.model_class()
    if model_cls is None:
        return Response({'detail': 'content_type invalide'}, status=404)
    obj = model_cls._default_manager.filter(pk=object_id).first()
    if obj is None:
        return Response({'detail': 'Introuvable.'}, status=404)
    obj_company_id = getattr(obj, 'company_id', None)
    if company is not None and obj_company_id != company.id:
        # Scopage société — jamais l'historique d'un objet d'une autre société.
        return Response({'detail': 'Introuvable.'}, status=404)

    # Borne de permission : sans le Journal global, il faut être propriétaire.
    if not getattr(user, 'can_view_activity_log', False):
        owner_ids = {
            getattr(obj, 'owner_id', None),
            getattr(obj, 'created_by_id', None),
            getattr(obj, 'assigned_to_id', None),
        }
        if user.id not in owner_ids:
            return Response(
                {'detail': "Accès à l'historique de cet objet non autorisé."},
                status=403)

    qs = (_company_qs(request)
          .filter(content_type=ct, object_id=str(object_id))
          .order_by('-timestamp'))
    limit = _limite(request.query_params)
    # ALEC14 — marge / coût d'achat retirés pour un lecteur sans le droit.
    entrees = [e for e in qs[:limit] if not ligne_entierement_cachee(e, user)]
    data = AuditLogSerializer(entrees, many=True, context={'request': request}).data
    return Response({'count': len(data), 'results': data})


# YHARD3 — reconstruction as-of générique, lecture seule, admin/Directeur.
# ``objets/<app_label>.<model>/<id>/as-of/?date=`` (content type désigné par
# ``app_label.model`` dans l'URL, ex. ``crm.client``). Company-scopée : sans
# société sur l'utilisateur (ni superuser), renvoie 404 plutôt qu'une fuite.
_VIEWS_OBJECT_AS_OF_REPONSE = inline_serializer('ViewsObjectAsOfReponse', {
    'content_type': drf_serializers.JSONField(allow_null=True),
    'object_id': drf_serializers.JSONField(allow_null=True),
    'as_of': drf_serializers.JSONField(allow_null=True),
    'fields': drf_serializers.JSONField(allow_null=True),
    'covered_changes': drf_serializers.JSONField(allow_null=True),
})


@extend_schema(
    parameters=[OpenApiParameter('date', OpenApiTypes.STR, required=False)],
    responses=_VIEWS_OBJECT_AS_OF_REPONSE)
@api_view(['GET'])
@permission_classes([CanViewActivityLog])
def object_as_of(request, content_type, object_id):
    try:
        app_label, model = content_type.split('.', 1)
        ct = ContentType.objects.get(app_label=app_label, model=model)
    except (ValueError, ContentType.DoesNotExist):
        return Response({'detail': 'content_type invalide'}, status=404)

    date_param = request.query_params.get('date')
    dt = parse_datetime(date_param) if date_param else None
    if date_param and dt is None:
        # Accepte aussi une simple date ISO (YYYY-MM-DD) → minuit UTC.
        parsed_date = _parse_date(date_param)
        if parsed_date is None:
            return Response({'detail': 'date invalide (ISO 8601 attendu)'}, status=400)
        dt = datetime.combine(parsed_date, datetime.min.time(), CASABLANCA)

    user = request.user
    company = user.company if user.company_id else None
    if company is None and not user.is_superuser:
        return Response({'detail': 'Non autorisé.'}, status=404)

    result = reconstruct_as_of(ct, object_id, dt=dt, company=company)
    return Response({
        'content_type': content_type,
        'object_id': str(object_id),
        'as_of': result['as_of'],
        'fields': {champ: VALEUR_RESERVEE if valeur_masquee(ct, champ, user) else valeur
                   for champ, valeur in result['fields'].items()},
        'covered_changes': result['covered_changes'],
    })


def _date_heure_ou_none(brut):
    """``?from=`` / ``?to=`` : une date-heure bien formée mais impossible
    (« 2026-13-45T10:00:00 ») faisait lever ``parse_datetime`` (500) ; comme un
    texte illisible, elle ne borne rien."""
    try:
        return parse_datetime(brut or '')
    except ValueError:
        return None


# NTSEC15 — export CSV des évènements de sécurité (Directeur only, scopé société).
# Garde IsAdminRole (Directeur/Administrateur, y compris les comptes admin
# hérités) plutôt que CanViewActivityLog : ce dernier exige la permission fine
# ``journal_activite_voir`` et EXCLUT délibérément l'admin légacy sans rôle fin
# — or l'export est explicitement réservé au Directeur (cf. NTSEC19 accessreview,
# même palier IsAdminRole).
@extend_schema(
    parameters=[OpenApiParameter('from', OpenApiTypes.STR, required=False),
                OpenApiParameter('to', OpenApiTypes.STR, required=False),
                OpenApiParameter(
                    'user', OpenApiTypes.INT, required=False, many=True,
                    description="Identifiant(s) d'utilisateur à retenir."),
                OpenApiParameter(
                    'search', OpenApiTypes.STR, required=False,
                    description='Recherche texte (cible, détail, acteur).')],
    responses={(200, 'text/csv'): OpenApiTypes.STR})
@api_view(['GET'])
@permission_classes([IsAdminRole])
def security_events_export(request):
    """Export CSV des évènements de sécurité de la société sur une période.

    Filtres : ``?from=``/``?to=`` (ISO). Company-scopé strict via le sélecteur
    fondation ``selectors.security_events`` ; jamais d'autre société."""

    from django.http import HttpResponse

    from core.jetons import masquer_jetons

    from .selectors import security_events as _security_events

    user = request.user
    company = user.company if user.company_id else None
    if company is None:
        # Un superuser sans société active n'a pas de périmètre CSV défini.
        return Response({'detail': 'Aucune société active.'}, status=400)

    since = _date_heure_ou_none(request.query_params.get('from', ''))
    until = _date_heure_ou_none(request.query_params.get('to', ''))
    qs = _security_events(company, since=since, until=until)
    # Mêmes filtres user/search que l'onglet « Sécurité » (company déjà fixée).
    users = (request.query_params.getlist('user')
             or request.query_params.getlist('user[]'))
    if users:
        qs = qs.filter(user_id__in=_ids_utilisateurs(users))
    search = (request.query_params.get('search') or '').strip()
    if chr(0) in search:
        # Même règle que le journal (``_apply_filters``) : un terme porteur d'un
        # caractère nul ne désigne AUCUNE ligne et levait PostgreSQL (500) —
        # api-fuzz-full, 3e drainage 24/10 : CSV sans ligne.
        qs = qs.none()
    elif search:
        from django.db.models import Q
        qs = qs.filter(
            Q(object_repr__icontains=search)
            | Q(detail__icontains=search)
            | Q(actor_username__icontains=search))

    response = HttpResponse(content_type='text/csv')
    response['Content-Disposition'] = (
        'attachment; filename="security_events.csv"')
    from apps.records.xlsx import EcrivainCsvNeutralise
    writer = EcrivainCsvNeutralise(response)
    writer.writerow(['timestamp', 'action', 'utilisateur', 'ip', 'detail'])
    for entry in qs.iterator():
        writer.writerow([
            entry.timestamp.isoformat(),
            entry.action,
            entry.actor_username or (
                entry.user.username if entry.user_id else ''),
            '',
            masquer_jetons(entry.detail or '').replace('\n', ' '),
        ])
    return response
