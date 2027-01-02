"""N84 — Calendrier / agenda (lecture seule + replanification ciblée).

Agrège sur une fenêtre de dates les évènements planifiés de l'app : poses
prévues et mises en service (chantiers), interventions terrain, visites de
maintenance préventive (calculées à la volée, cohérent T7) et activités de
suivi. Tout est borné à la société de l'utilisateur. La replanification
(« glisser pour reprogrammer ») n'agit que sur les dates réellement éditables
— jamais sur une visite de maintenance, qui est calculée.
"""
import hashlib
from datetime import date, datetime, timedelta, timezone

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core import signing
from django.http import HttpResponse
from rest_framework.decorators import (
    api_view, authentication_classes, permission_classes, throttle_classes,
)
from rest_framework.permissions import AllowAny, BasePermission
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle

from apps.installations.selectors_lot import chantiers_poses_entre
from authentication.permissions import IsAnyRole, IsResponsableOrAdmin, peut_lire_module
from core.conflit_etat import ConflitEtat
from core.texte_libre import sans_montant
from core.throttling import IdentIpPartageeMixin
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework import serializers as drf_serializers


class PeutReplanifierCalendrier(BasePermission):
    """ASEC11-revue (décision fondateur « rendre le calendrier seulement »).

    Glisser-déposer un évènement de l'agenda est un geste COURANT : depuis
    ASEC11, ``IsResponsableOrAdmin`` exigeait un code d'ÉCRITURE du module
    ``reporting`` pour ce POST, que Commercial et Technicien ne portent pas
    (lecture seule du reporting) → 403. La replanification se garde donc au
    niveau LECTURE du module : même règle qu'``IsResponsableOrAdmin`` (palier
    responsable requis, Viewer et Commercial terrain toujours refusés), mais
    un code ``reporting`` de lecture suffit. Rapports sauvegardés, config du
    tableau de bord et alertes KPI restent admin/responsable."""

    def has_permission(self, request, view):
        from types import SimpleNamespace
        lecture = SimpleNamespace(user=request.user, method='GET')
        return IsResponsableOrAdmin().has_permission(lecture, view)


# Types éditables (une date stockée) → replanifiables par glisser-déposer.
EDITABLE_TYPES = {'pose', 'mise_en_service', 'intervention', 'activite'}

# FG6 — jeton ICS par utilisateur. On signe l'id utilisateur avec la
# SECRET_KEY (django.core.signing, horodaté) sous un sel dédié : non
# devinable. ASEC45 — révocable et expirant : la VERSION de jeton de
# l'utilisateur (``JetonCalendrier``, incrémentée par « régénérer le lien »)
# est signée avec l'id, et un jeton plus vieux que ``ICS_TOKEN_MAX_AGE_DAYS``
# (180 jours par défaut, révisable) est refusé. Un jeton émis avant ASEC45
# (charge = id seul) vaut version 0. ASEC45-revue : il est EXEMPTÉ de
# l'expiration (sinon tout abonnement Google/Outlook vieux de plus de 180 jours
# mourait en silence au déploiement) mais reste RÉVOCABLE — « régénérer le
# lien » passe la version à 1 et le rejette.
_ICS_SALT = 'reporting.calendar.ics.v1'
_ICS_MAX_AGE_DAYS_DEFAUT = 180


def _ics_max_age_seconds():
    jours = getattr(settings, 'ICS_TOKEN_MAX_AGE_DAYS',
                    _ICS_MAX_AGE_DAYS_DEFAUT)
    try:
        jours = int(jours)
    except (TypeError, ValueError):
        jours = _ICS_MAX_AGE_DAYS_DEFAUT
    return max(jours, 1) * 86400


class CalendrierIcsThrottle(IdentIpPartageeMixin, SimpleRateThrottle):
    """ASEC45 — débit des deux vues de flux iCal : par IP (primitive
    partagée) et par jeton / utilisateur, pour qu'un agenda qui se
    synchronise ne consomme pas le budget d'un autre."""
    scope = 'reporting_calendar_ics'
    rate = '30/minute'

    def get_rate(self):
        return self.rate

    def get_cache_key(self, request, view):
        jeton = request.query_params.get('token') or ''
        user = getattr(request, 'user', None)
        if not jeton and getattr(user, 'is_authenticated', False):
            jeton = f'user-{user.pk}'
        empreinte = hashlib.sha256(jeton.encode('utf-8')).hexdigest()[:16]
        return self.cache_format % {
            'scope': self.scope,
            'ident': f'{self.get_ident(request)}:{empreinte}'}


def _co_filter(user):
    """kwargs de filtrage société, ou None si accès interdit."""
    if user.company_id:
        return {'company': user.company}
    if user.is_superuser:
        return {}
    return None


def _activites_visibles(user, co):
    """ACHT138 — la vue de ``ActivityViewSet.get_queryset`` : sans l'à-faire
    personnel d'autrui (XKB4) ni les leads hors portée (ACVI105)."""
    from django.db.models import Q

    from apps.records.models import Activity
    from apps.records.views import pieces_visibles, sans_cibles_archivees
    qs = Activity.objects.filter(**co).exclude(Q(personnelle=True) & ~Q(created_by=user))
    return sans_cibles_archivees(pieces_visibles(qs, user, Q(assigned_to=user) | Q(created_by=user)))  # ASUP45


def _portee_d_ecriture(type_key, user, co):
    """Les objets dont ``user`` change la date par l'agenda : lue par la route
    ``calendar_reschedule`` (hors portée = 404) ET par le drapeau ``editable``.
    Plus étroite que la lecture : un équipier voit le chantier de son équipe
    sans pouvoir le redater."""
    from apps.installations.models import Installation, Intervention
    # ACHT137 — même portée que les listes : hors portée = 404.
    from apps.installations.selectors import scoper_chantiers, scoper_interventions
    if type_key in ('pose', 'mise_en_service'):
        return scoper_chantiers(Installation.objects.filter(**co), user)
    if type_key == 'intervention':
        return scoper_interventions(Intervention.objects.filter(**co), user)
    return _activites_visibles(user, co)  # ACHT139 : hors de la vue des activités = 404


def _refuse_au_role(type_key, user):
    """ACHT1529 — planifier est un geste du bureau : le Technicien lit l'agenda
    mais n'y redate ni pose, ni mise en service, ni intervention (règle lue
    chez ``installations``, jamais recopiée)."""
    from apps.installations.droits_intervention import (
        TYPES_AGENDA_DU_BUREAU, peut_redater_par_l_agenda,
    )
    return type_key in TYPES_AGENDA_DU_BUREAU and not peut_redater_par_l_agenda(user)


def _dire_les_deplacables(events, user, co):
    """``editable`` de chaque évènement à date stockée : faux ⇔
    ``calendar_reschedule`` répondrait 403 ou 404 à ``user``. Une requête par
    type affiché, aucune quand le rôle est refusé ; l'état de l'objet (409) se
    juge au dépôt. Les types calculés et les visites gardent leur ``False``."""
    from apps.installations.permissions import la_route_accepte
    from core.scoping import portee_memorisee
    ids = {}
    for e in events:
        if e['type'] in EDITABLE_TYPES:
            ids.setdefault(e['type'], set()).add(e['obj_id'])
    accepte = bool(ids) and la_route_accepte(calendar_reschedule.cls, 'post', user)
    with portee_memorisee():
        ouverts = {
            t: set(_portee_d_ecriture(t, user, co).order_by()
                   .filter(pk__in=pks).values_list('pk', flat=True))
            for t, pks in ids.items() if accepte and not _refuse_au_role(t, user)}
    for e in events:
        if e['type'] in EDITABLE_TYPES:
            e['editable'] = e['obj_id'] in ouverts.get(e['type'], ())
    return events


def _parse_date(value, fallback):
    try:
        return date.fromisoformat((value or '').strip())
    except (ValueError, TypeError):
        return fallback


def _user_label(u):
    if u is None:
        return ''
    full = (getattr(u, 'get_full_name', lambda: '')() or '').strip()
    return full or getattr(u, 'username', '') or ''


def _evenements_visites(user, start, end, assignee_id=None):
    """AVIS18 — visites terrain au format d'évènement du calendrier.

    Source : ``apps.visites.selectors.visites_pour_calendrier(company, debut,
    fin, user)`` (forme ``calendrier_visite.json``). Import local ; fonction
    absente (L0 pas encore fusionnée) → aucune visite, jamais une 500.
    """
    from apps.visites import selectors as visites_selectors
    lire = getattr(visites_selectors, 'visites_pour_calendrier', None)
    if lire is None or not user.company_id:
        return []
    out = []
    for v in lire(user.company, start, end, user):
        tech = v.get('technicien')
        tech_id = tech.get('id') if isinstance(tech, dict) else None
        tech_nom = (tech.get('nom') if isinstance(tech, dict) else tech) or ''
        if assignee_id and tech_id != assignee_id:
            continue
        jour = str(v.get('debut') or '')[:10]
        if not jour:
            continue
        titre = v.get('titre') or ''
        out.append({
            'id': f"visite-terrain-{v['id']}", 'type': 'visite',
            'type_label': 'Visite',
            'title': titre if titre.startswith('Visite') else f"Visite — {titre}".strip(' —'),
            'date': jour,
            'debut': v.get('debut'), 'fin': v.get('fin'),
            'journee_entiere': v.get('journee_entiere', False),
            'statut': v.get('statut'), 'statut_libelle': v.get('statut_libelle'),
            'assignee_id': tech_id, 'assignee_nom': tech_nom,
            'editable': False, 'obj_id': v['id'],
            'link_type': 'visite_terrain', 'link_id': v['id'],
            'url': v.get('url') or f"/visites/{v['id']}",
        })
    return out


_CALENDAR_CALENDAR_EVENTS_REPONSE = inline_serializer('CalendarCalendarEventsReponse', {
    'from': drf_serializers.JSONField(allow_null=True),
    'to': drf_serializers.JSONField(allow_null=True),
    'events': drf_serializers.JSONField(allow_null=True),
})


@extend_schema(
    parameters=[
        OpenApiParameter('from', OpenApiTypes.STR, required=False),
        OpenApiParameter('to', OpenApiTypes.STR, required=False),
        OpenApiParameter('assignee', OpenApiTypes.STR, required=False),
        OpenApiParameter('types', OpenApiTypes.STR, required=False),
    ],
    responses={200: _CALENDAR_CALENDAR_EVENTS_REPONSE})
@api_view(['GET'])
@permission_classes([IsAnyRole])
def calendar_events(request):
    """Évènements du calendrier sur ``?from=&to=`` (défaut : mois courant ±).

    Filtres optionnels : ``?assignee=<user_id>`` et ``?types=pose,activite``.
    Réponse : ``{from, to, events:[{id,type,type_label,title,date,assignee_id,
    assignee_nom,editable,link_type,link_id}]}``.
    """
    co = _co_filter(request.user)
    if co is None:
        return Response({'detail': 'Accès refusé.'}, status=403)

    today = date.today()
    start = _parse_date(request.query_params.get('from'),
                        today - timedelta(days=31))
    end = _parse_date(request.query_params.get('to'),
                      today + timedelta(days=92))
    if end < start:
        start, end = end, start

    assignee = request.query_params.get('assignee')
    try:
        assignee_id = int(assignee) if assignee not in (None, '') else None
    except (TypeError, ValueError):
        assignee_id = None

    raw_types = (request.query_params.get('types') or '').split(',')
    wanted = {t.strip() for t in raw_types if t.strip()}

    def want(type_key):
        return not wanted or type_key in wanted

    events = []

    from apps.installations.models import Installation, Intervention
    # ACHT136 — même portée que les listes (D-ACHT-VER4-1).
    from apps.installations.selectors_portee import chantiers_du_compte, interventions_de_terrain

    # ── Poses prévues + mises en service (chantiers) ──────────────────────
    inst_qs = chantiers_du_compte(Installation.objects.filter(**co), request.user).select_related(
        'technicien_responsable', 'client')
    if want('pose'):
        qs = inst_qs
        if assignee_id:
            qs = qs.filter(technicien_responsable_id=assignee_id)
        for i, pose_le in chantiers_poses_entre(qs, start, end):
            events.append({
                'id': f'pose-{i.id}', 'type': 'pose',
                'type_label': 'Pose prévue',
                'title': f"Pose — {i.reference}",
                'date': pose_le.isoformat(),
                'assignee_id': i.technicien_responsable_id,
                'assignee_nom': _user_label(i.technicien_responsable),
                'obj_id': i.id,
                'link_type': 'chantier', 'link_id': i.id,
            })
    if want('mise_en_service'):
        qs = inst_qs.filter(date_mise_en_service__gte=start,
                            date_mise_en_service__lte=end)
        if assignee_id:
            qs = qs.filter(technicien_responsable_id=assignee_id)
        for i in qs:
            events.append({
                'id': f'mes-{i.id}', 'type': 'mise_en_service',
                'type_label': 'Mise en service',
                'title': f"Mise en service — {i.reference}",
                'date': i.date_mise_en_service.isoformat(),
                'assignee_id': i.technicien_responsable_id,
                'assignee_nom': _user_label(i.technicien_responsable),
                'obj_id': i.id,
                'link_type': 'chantier', 'link_id': i.id,
            })

    # ── Interventions terrain ─────────────────────────────────────────────
    if want('intervention'):
        qs = (interventions_de_terrain(Intervention.objects.filter(**co), request.user)
              .select_related('technicien')
              .filter(date_prevue__gte=start, date_prevue__lte=end))
        if assignee_id:
            qs = qs.filter(technicien_id=assignee_id)
        for iv in qs:
            events.append({
                'id': f'intervention-{iv.id}', 'type': 'intervention',
                'type_label': 'Intervention',
                'title': iv.get_type_intervention_display(),
                'date': iv.date_prevue.isoformat(),
                'assignee_id': iv.technicien_id,
                'assignee_nom': _user_label(iv.technicien),
                'obj_id': iv.id,
                'link_type': 'chantier', 'link_id': iv.installation_id,
            })

    # ── Visites de maintenance préventive (calculées) ─────────────────────
    # Les visites de maintenance n'ont pas de responsable assigné : un filtre
    # par responsable ne doit donc PAS les masquer en silence — on les garde
    # visibles (sans assignee) même quand ?assignee= est posé. Réservées à qui
    # lit le SAV, comme la liste des contrats (``ContratMaintenanceViewSet``).
    if want('visite_maintenance') and peut_lire_module(request.user, 'sav'):
        from apps.sav.models import ContratMaintenance
        contrats = (ContratMaintenance.objects.filter(**co, actif=True)
                    .select_related('client'))
        for ct in contrats:
            d = ct.prochaine_visite()
            if d and start <= d <= end:
                nom = getattr(ct.client, 'nom', '') or ''
                events.append({
                    'id': f'visite-{ct.id}', 'type': 'visite_maintenance',
                    'type_label': 'Visite de maintenance',
                    'title': f"Maintenance — {nom}".strip(' —'),
                    'date': d.isoformat(),
                    'assignee_id': None, 'assignee_nom': '',
                    'editable': False, 'obj_id': ct.id,
                    'link_type': 'contrat', 'link_id': ct.id,
                })

    # ── Visites terrain (AVIS18, D-VIS-2 : VisiteTerrain = seule source du RDV) ──
    # Lues via le sélecteur de l'app visites (portée de droits portée par ``user``).
    # Pas de doublon avec l'ancien ``crm.Appointment`` : ce calendrier ne lit PAS
    # les Appointment (dérivés de la visite) — rien à dé-doublonner ici.
    if want('visite'):
        events.extend(_evenements_visites(request.user, start, end, assignee_id))

    # ── Activités de suivi (records.Activity ouvertes) ────────────────────
    if want('activite'):
        qs = (_activites_visibles(request.user, co)
              .filter(done=False, due_date__gte=start, due_date__lte=end)
              .select_related('assigned_to'))
        if assignee_id:
            qs = qs.filter(assigned_to_id=assignee_id)
        for a in qs:
            events.append({
                'id': f'activite-{a.id}', 'type': 'activite',
                'type_label': 'Activité',
                'title': sans_montant(a.summary, request.user, a, 'summary') or 'Activité',
                'date': a.due_date.isoformat(),
                'assignee_id': a.assigned_to_id,
                'assignee_nom': _user_label(a.assigned_to),
                'obj_id': a.id,
                'link_type': 'activite', 'link_id': a.id,
            })

    events.sort(key=lambda e: e['date'])
    return Response({
        'from': start.isoformat(), 'to': end.isoformat(),
        'events': _dire_les_deplacables(events, request.user, co),
    })


class CalendarRescheduleSerializer(serializers.Serializer):
    type = serializers.ChoiceField(
        choices=sorted(EDITABLE_TYPES),
        error_messages={'invalid_choice': 'Type non replanifiable.'})
    # Bornes d'un entier PostgreSQL : un id hors plage ne doit pas atteindre
    # l'ORM (DataError -> 500, ENF11).
    id = serializers.IntegerField(min_value=1, max_value=2147483647)
    date = serializers.DateField(
        error_messages={'invalid': 'Date invalide (AAAA-MM-JJ).'})


_CALENDAR_CALENDAR_RESCHEDULE_REPONSE = inline_serializer('CalendarCalendarRescheduleReponse', {
    'ok': drf_serializers.JSONField(allow_null=True),
    'date': drf_serializers.JSONField(allow_null=True),
})


def _deplacer_pose(request, inst, new_date):
    """Le service de planification de la pose ; son refus sort avec le même
    corps et le même statut que ``chantiers/{id}/planifier-pose/``."""
    from apps.installations.garde_acompte import memoriser_requete
    from apps.installations.planification_pose import (
        PoseRefusee, deplacer_pose_par_l_agenda,
    )
    memoriser_requete(request)  # motif du passe-outre lisible par la garde
    try:
        deplacer_pose_par_l_agenda(inst, request.user, new_date)
    except PoseRefusee as refus:
        motif = refus.corps(request)  # gel de statut : marqué pour le Directeur
        raise (ConflitEtat(motif) if refus.statut_http == 409
               else serializers.ValidationError(motif)) from refus


@extend_schema(
    request=CalendarRescheduleSerializer,
    responses={200: _CALENDAR_CALENDAR_RESCHEDULE_REPONSE})
@api_view(['POST'])
@permission_classes([PeutReplanifierCalendrier])
def calendar_reschedule(request):
    """Replanifie un évènement à date éditable (glisser-déposer).

    Corps : ``{type, id, date}`` où ``id`` est l'identifiant de l'objet sous-
    jacent (pas l'id composite de l'évènement). Refuse les types calculés
    (visite de maintenance). Borné société, écriture journalisée par les
    modèles concernés via leurs patrons existants.
    """
    co = _co_filter(request.user)
    if co is None:
        return Response({'detail': 'Accès refusé.'}, status=403)
    entree = CalendarRescheduleSerializer(data=request.data)
    if not entree.is_valid():
        premier = next(iter(entree.errors.values()))
        detail = premier[0] if isinstance(premier, list) and premier else (
            'Requête invalide.')
        return Response({'detail': str(detail), **entree.errors}, status=400)
    type_key = entree.validated_data['type']
    obj_id = entree.validated_data['id']
    new_date = entree.validated_data['date']
    from apps.installations.droits_intervention import (
        MESSAGE_AGENDA_RESERVE_AU_BUREAU, refus_de_role,
    )
    if _refuse_au_role(type_key, request.user):
        return Response(refus_de_role(MESSAGE_AGENDA_RESERVE_AU_BUREAU), status=403)

    from apps.installations.models import Installation, Intervention
    from apps.records.models import Activity

    try:
        objet = _portee_d_ecriture(type_key, request.user, co).get(pk=obj_id)
        if type_key in ('pose', 'mise_en_service'):
            if type_key == 'pose':
                # L'agenda affiche la date de l'intervention de pose : le
                # glisser la déplace par le service du module Chantiers.
                _deplacer_pose(request, objet, new_date)
            else:
                objet.date_mise_en_service = new_date
                objet.save(update_fields=['date_mise_en_service'])
        elif type_key == 'intervention':
            # ACHT135 — un report d'agenda est un report (déconfirmé, compté,
            # tracé), par le service unique comme le PATCH de la fiche.
            from apps.installations.services import replanifier
            from apps.installations.garde_acompte import memoriser_requete
            memoriser_requete(request)  # motif du passe-outre lisible par la garde
            replanifier(objet, new_date, 'Agenda — glisser-déposer', request.user)
        else:  # activite
            objet.due_date = new_date
            objet.save(update_fields=['due_date'])
    except (Installation.DoesNotExist, Intervention.DoesNotExist,
            Activity.DoesNotExist):
        return Response({'detail': 'Introuvable.'}, status=404)
    except ValueError as exc:  # ACHT135 — date refusée par `replanifier`
        return Response({'detail': str(exc)}, status=400)

    return Response({'ok': True, 'date': new_date.isoformat()})


# ── FG6 — flux ICS / iCal par utilisateur ────────────────────────────────────

def _version_jeton(user):
    from .models import JetonCalendrier
    return (JetonCalendrier.objects.filter(user=user)
            .values_list('version', flat=True).first() or 0)


def regenerer_ics_token(user):
    """ASEC45 — « régénérer le lien » : incrémente la version de jeton de
    l'utilisateur (tous ses liens antérieurs deviennent invalides) et renvoie
    le nouveau jeton."""
    from django.db.models import F

    from .models import JetonCalendrier

    jeton, _ = JetonCalendrier.objects.get_or_create(
        user=user, defaults={'company_id': user.company_id})
    JetonCalendrier.objects.filter(pk=jeton.pk).update(
        version=F('version') + 1)
    return make_ics_token(user)


def make_ics_token(user):
    """Jeton signé (horodaté) portant l'id ET la version de jeton courante
    de l'utilisateur."""
    return signing.dumps([user.pk, _version_jeton(user)], salt=_ICS_SALT)


def resolve_ics_token(token):
    """Retourne l'utilisateur du jeton signé, ou None si invalide, expiré
    (``max_age``) ou révoqué (version périmée)."""
    if not token:
        return None
    try:
        charge = signing.loads(token, salt=_ICS_SALT,
                               max_age=_ics_max_age_seconds())
    except signing.SignatureExpired:
        # ASEC45-revue — signature VALIDE mais trop vieille : seul un jeton
        # d'avant ASEC45 (charge = id seul, sans version) est exempté de
        # l'expiration ; il reste soumis à la révocation (version 0).
        try:
            charge = signing.loads(token, salt=_ICS_SALT)
        except signing.BadSignature:
            return None
        if isinstance(charge, list):
            return None
    except signing.BadSignature:
        return None
    if isinstance(charge, list) and len(charge) == 2:
        user_id, version = charge
    else:  # jeton émis avant ASEC45 : id seul = version 0
        user_id, version = charge, 0
    if not isinstance(user_id, int) or not isinstance(version, int):
        return None
    User = get_user_model()
    try:
        user = User.objects.select_related('company').get(pk=user_id)
    except User.DoesNotExist:
        return None
    if not user.is_active:
        return None
    if user.company is not None and not user.company.est_operationnel:
        return None
    if version != _version_jeton(user):
        return None
    return user


def _user_calendar_events(user):
    """Évènements planifiés de l'utilisateur, bornés à sa société.

    Poses / mises en service / interventions qui lui sont assignées, ses
    activités de suivi ouvertes, et les visites de maintenance préventive de la
    société (calculées, sans responsable — pour qui lit le SAV, cohérent avec
    la vue JSON). Fenêtre large : passé proche → un an.
    """
    co = _co_filter(user)
    if co is None:
        return []

    today = date.today()
    start = today - timedelta(days=31)
    end = today + timedelta(days=366)
    events = []

    from apps.installations.models import Installation, Intervention

    inst_qs = Installation.objects.filter(
        **co, technicien_responsable_id=user.pk).select_related('client')
    for i, pose_le in chantiers_poses_entre(inst_qs, start, end):
        events.append({
            'uid': f'pose-{i.id}', 'date': pose_le,
            'summary': f"Pose — {i.reference}",
            'description': f"Pose prévue — {getattr(i.client, 'nom', '') or ''}".strip(' —'),
        })
    for i in inst_qs.filter(date_mise_en_service__gte=start,
                            date_mise_en_service__lte=end):
        events.append({
            'uid': f'mes-{i.id}', 'date': i.date_mise_en_service,
            'summary': f"Mise en service — {i.reference}",
            'description': f"Mise en service — {getattr(i.client, 'nom', '') or ''}".strip(' —'),
        })

    iv_qs = (Intervention.objects.filter(**co, technicien_id=user.pk)
             .filter(date_prevue__gte=start, date_prevue__lte=end))
    for iv in iv_qs:
        events.append({
            'uid': f'intervention-{iv.id}', 'date': iv.date_prevue,
            'summary': iv.get_type_intervention_display(),
            'description': 'Intervention terrain',
        })

    from apps.sav.models import ContratMaintenance
    contrats = (ContratMaintenance.objects.filter(**co, actif=True)
                .select_related('client'))
    if not peut_lire_module(user, 'sav'):
        contrats = contrats.none()
    for ct in contrats:
        d = ct.prochaine_visite()
        if d and start <= d <= end:
            nom = getattr(ct.client, 'nom', '') or ''
            events.append({
                'uid': f'visite-{ct.id}', 'date': d,
                'summary': f"Maintenance — {nom}".strip(' —'),
                'description': 'Visite de maintenance préventive',
            })

    from apps.records.models import Activity
    from apps.records.views import sans_cibles_archivees
    acts = sans_cibles_archivees(Activity.objects.filter(  # ASUP45
        **co, done=False, assigned_to_id=user.pk, due_date__gte=start, due_date__lte=end))
    for a in acts:
        events.append({
            'uid': f'activite-{a.id}', 'date': a.due_date,
            'summary': sans_montant(a.summary, user, a, 'summary') or 'Activité',
            'description': 'Activité de suivi',
        })

    return events


def _ics_escape(text):
    """Échappe une valeur de texte iCal (RFC 5545 §3.3.11)."""
    return (str(text or '')
            .replace('\\', '\\\\').replace(';', '\\;')
            .replace(',', '\\,').replace('\n', '\\n').replace('\r', ''))


def _fold(line):
    """Plie une ligne ICS à 75 octets (RFC 5545 §3.1)."""
    raw = line.encode('utf-8')
    if len(raw) <= 75:
        return line
    out, chunk = [], b''
    for ch in line:
        enc = ch.encode('utf-8')
        if len(chunk) + len(enc) > 75:
            out.append(chunk.decode('utf-8'))
            chunk = b' ' + enc
        else:
            chunk += enc
    out.append(chunk.decode('utf-8'))
    return '\r\n'.join(out)


def build_ics(user, events, *, calname=None):
    """Construit un VCALENDAR valide.

    VX245 — chaque `ev` supporte DEUX formes (jamais mélangées dans le
    même dict) :
      * journée entière (comportement HISTORIQUE, flux d'abonnement N84) —
        `ev['date']` (objet `date`) ;
      * évènement PONCTUEL horodaté (VX245, ex. un rendez-vous) —
        `ev['start_dt']`/`ev['end_dt']` (objets `datetime` AWARE, UTC ou
        convertis) : émet `DTSTART`/`DTEND` en heure précise au lieu de
        `VALUE=DATE`.
    `calname` : remplace le `X-WR-CALNAME` par défaut (utile pour un .ics
    à évènement unique — « Rendez-vous Taqinor » plutôt que le nom d'agenda
    complet de l'abonnement)."""
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Taqinor OS//Agenda//FR',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        f'X-WR-CALNAME:{_ics_escape(calname or f"Agenda Taqinor — {_user_label(user)}")}',
    ]
    for ev in events:
        lines.append('BEGIN:VEVENT')
        lines.append(f"UID:{ev['uid']}@taqinor")
        lines.append(f'DTSTAMP:{stamp}')
        if 'start_dt' in ev:
            start = ev['start_dt'].astimezone(timezone.utc)
            end = ev['end_dt'].astimezone(timezone.utc)
            lines.append(f"DTSTART:{start.strftime('%Y%m%dT%H%M%SZ')}")
            lines.append(f"DTEND:{end.strftime('%Y%m%dT%H%M%SZ')}")
        else:
            d = ev['date']
            dnext = d + timedelta(days=1)
            lines.append(f"DTSTART;VALUE=DATE:{d.strftime('%Y%m%d')}")
            lines.append(f"DTEND;VALUE=DATE:{dnext.strftime('%Y%m%d')}")
        lines.append(f"SUMMARY:{_ics_escape(ev['summary'])}")
        lines.append(f"DESCRIPTION:{_ics_escape(ev.get('description', ''))}")
        if ev.get('location'):
            lines.append(f"LOCATION:{_ics_escape(ev['location'])}")
        lines.append('END:VEVENT')
    lines.append('END:VCALENDAR')
    body = '\r\n'.join(_fold(ln) for ln in lines) + '\r\n'
    return body


_ERREUR_ICS = inline_serializer('ErreurCalendrierIcs', {
    'detail': serializers.CharField(required=False),
})


@extend_schema(
    parameters=[OpenApiParameter('token', OpenApiTypes.STR, required=True)],
    responses={(200, 'text/calendar'): OpenApiTypes.STR,
               (403, 'application/json'): _ERREUR_ICS,
               (404, 'text/plain'): OpenApiTypes.STR,
               (429, 'application/json'): _ERREUR_ICS})
@api_view(['GET'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([CalendrierIcsThrottle])
def calendar_ics(request):
    """Flux iCal du calendrier de l'utilisateur — ``?token=<jeton signé>``.

    Authentifié par le jeton signé (pas de session) pour que Google/Outlook
    puissent s'abonner. Borné à la société de l'utilisateur résolu du jeton ;
    jamais d'évènements d'une autre société/d'un autre utilisateur.
    """
    user = resolve_ics_token(request.query_params.get('token'))
    if user is None:
        # ASEC45 — réponse NEUTRE unique (absent, faux, expiré, révoqué ou
        # compte désactivé) : rien ne distingue un lien révoqué d'un lien
        # qui n'a jamais existé.
        return HttpResponse('Lien introuvable.', status=404,
                            content_type='text/plain; charset=utf-8')
    events = _user_calendar_events(user)
    body = build_ics(user, events)
    resp = HttpResponse(body, content_type='text/calendar; charset=utf-8')
    resp['Content-Disposition'] = 'inline; filename="taqinor-agenda.ics"'
    return resp


@extend_schema(
    request=None,
    responses=inline_serializer('CalendrierAbonnement', {
        'token': serializers.CharField(),
        'url': serializers.CharField()}))
@api_view(['GET', 'POST'])
@permission_classes([IsAnyRole])
@throttle_classes([CalendrierIcsThrottle])
def calendar_ics_subscription(request):
    """URL d'abonnement ICS de l'utilisateur courant (authentifié par session).

    Réponse : ``{token, url}`` — l'URL absolue ``…/calendar.ics?token=…`` à
    coller dans Google Agenda / Outlook (« S'abonner au calendrier »).
    ASEC45 — ``POST`` = « régénérer le lien » : tous les liens émis
    auparavant cessent de fonctionner, le nouveau est renvoyé.
    """
    if request.method == 'POST':
        token = regenerer_ics_token(request.user)
    else:
        token = make_ics_token(request.user)
    path = '/api/django/reporting/calendar.ics?token=' + token
    return Response({'token': token, 'url': request.build_absolute_uri(path)})
