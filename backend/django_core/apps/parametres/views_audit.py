"""Vue du journal d'audit des paramètres (N55) — LECTURE SEULE.

Domaine « Avancé / Journal d'audit ». ALEC28 (D-ALEC-3) : la lecture exige
``journal_activite_voir`` (``CanViewActivityLog``, même code que le Journal
d'activité qui lit la même nature de données), en plus du palier
admin/responsable — jamais au palier limité."""
import re

from django.utils.dateparse import parse_date
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    OpenApiParameter, extend_schema, inline_serializer,
)
from rest_framework import serializers, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from apps.audit.views import CanViewActivityLog
from authentication.permissions import (
    HasPermissionOrLegacy, IsAdminOrResponsableTier, IsAdminRole,
)
from .journal_lisible import (
    FAMILLES, filtre_onglet, nom_section, sections_de_famille,
)
from .models import SettingsAuditLog
from .selectors import derniere_modification_par_onglet
from .serializers import SettingsAuditLogSerializer


#: ENF11 — borne haute d'un entier SQL (``offset``/``user``) : au-delà, la
#: requête levait une erreur de base (500) ; la borne est publiée au schéma.
ENTIER_MAX = 2147483647


def _entier(request, cle, defaut, mini=0):
    """APAR32 — paramètre entier ≥ ``mini`` ; illisible ⇒ ValueError (400)."""
    brut = request.GET.get(cle)
    if brut is None:
        return defaut
    try:
        # ENF11 — ``?user=`` (vide) contredit le schéma entier : 400 aussi ;
        # ``int()`` lisait aussi `` 5 `` ou ``+5`` : seuls les chiffres passent.
        if not brut.isascii() or not brut.isdigit():
            raise ValueError(cle)
        valeur = int(brut)
    except (TypeError, ValueError):
        raise ValueError(cle)
    if valeur < mini or valeur > ENTIER_MAX:
        raise ValueError(cle)
    return valeur


#: ENF11 — ``format: date`` du schéma = ``AAAA-MM-JJ`` seulement (``parse_date``
#: lit aussi ``20261014``) ; vide = « borne non posée », dit par le schéma.
_DATE_ISO = re.compile(r'^\d{4}-\d{2}-\d{2}\Z')
DATE_OU_VIDE = {'oneOf': [
    {'type': 'string', 'format': 'date'}, {'type': 'string', 'enum': ['']}]}


def _date(request, cle):
    brut = request.GET.get(cle)
    if not brut:
        return None
    if not _DATE_ISO.match(brut):
        raise ValueError(cle)
    try:
        valeur = parse_date(brut)
    except ValueError:
        raise ValueError(cle)
    if valeur is None:
        raise ValueError(cle)
    return valeur


def _q(nom, type_, description, **kw):
    return OpenApiParameter(
        nom, type_, OpenApiParameter.QUERY, required=False,
        description=description, **kw)


def _entier_borne(nom, description, mini):
    """Paramètre entier dont les bornes (``mini`` … ``ENTIER_MAX``) sont celles
    que la vue applique : un ``limit=0`` ou un ``offset=-1`` « conforme » au
    schéma sans bornes était refusé (400)."""
    return _q(nom, {'type': 'integer', 'minimum': mini,
                    'maximum': ENTIER_MAX}, description)


@extend_schema(
    parameters=[
        _q('section', OpenApiTypes.STR, 'Section du journal.'),
        _q('famille', OpenApiTypes.STR, 'Famille de réglages.',
           enum=list(FAMILLES)),
        _q('onglet', OpenApiTypes.STR, 'Écran des Paramètres.'),
        _q('field', OpenApiTypes.STR, 'Champ modifié.'),
        _entier_borne('user', "Identifiant de l'auteur.", 0),
        _q('date_debut', DATE_OU_VIDE, 'Date de début (incluse).'),
        _q('date_fin', DATE_OU_VIDE, 'Date de fin (incluse).'),
        _entier_borne('limit', 'Taille de page (1 à 500, défaut 100).', 1),
        _entier_borne('offset', 'Décalage (défaut 0).', 0),
    ],
    responses=inline_serializer('JournalAuditPage', {
        'count': serializers.IntegerField(),
        'results': SettingsAuditLogSerializer(many=True),
        'next': serializers.IntegerField(allow_null=True),
    }))
@api_view(['GET'])
@permission_classes([IsAdminOrResponsableTier, CanViewActivityLog])
def settings_audit_log(request):
    """Journal des changements de paramètres (qui, quoi, quand).

    Filtres : `?famille=...`, `?section=...`, `?user=<id>`, `?field=<champ>`,
    `?date_debut=AAAA-MM-JJ`, `?date_fin=AAAA-MM-JJ` (incluses).
    Pagination (APAR32) : `?limit=N` (défaut 100, max 500) + `?offset=N` ;
    `count` = total RÉEL filtré (plus la taille de la page), `next` = offset
    de la page suivante (``None`` en fin de journal). Un `user`/`limit`/
    `offset`/date illisible ⇒ 400, jamais 500.
    Company-scopé. Sections connues (FG18) :
    `profil`, `messages`, `roles`, `utilisateurs`, `automatisations`.
    L'endpoint `sections/` retourne la liste des sections présentes pour
    alimenter le filtre côté UI.
    """
    try:
        limit = min(_entier(request, 'limit', 100, mini=1), 500)
        offset = _entier(request, 'offset', 0)
        user_id = _entier(request, 'user', None)
        date_debut = _date(request, 'date_debut')
        date_fin = _date(request, 'date_fin')
    except (TypeError, ValueError) as exc:
        cle = exc.args[0] if exc.args and exc.args[0] in (
            'limit', 'offset', 'user', 'date_debut', 'date_fin') else None
        return Response(
            {'detail': 'Paramètre de filtre invalide'
                       + (f' : « {cle} ».' if cle else '.')},
            status=status.HTTP_400_BAD_REQUEST)
    famille = request.GET.get('famille')
    if famille is not None and famille not in FAMILLES:
        return Response(
            {'detail': 'Paramètre de filtre invalide : « famille ».'},
            status=status.HTTP_400_BAD_REQUEST)
    company = request.user.company if request.user.company_id else None
    qs = SettingsAuditLog.objects.filter(company=company)
    if famille == 'avance':
        # « Avancé » reçoit aussi toute section encore inconnue.
        qs = qs.exclude(section__in=[
            s for f in FAMILLES if f != 'avance'
            for s in sections_de_famille(f)])
    elif famille:
        qs = qs.filter(section__in=sections_de_famille(famille))
    section = request.GET.get('section')
    if section:
        qs = qs.filter(section=section)
    else:
        # Une automatisation s'écrit aussi en « plateforme » (NTEXT36) : sans
        # filtre, seule la ligne qui dit ce qui a changé paraît.
        qs = qs.exclude(section='plateforme', field__startswith='regle:')
    onglet = request.GET.get('onglet')
    if onglet:
        qs = qs.filter(filtre_onglet(onglet))
    if user_id is not None:
        qs = qs.filter(user_id=user_id)
    champ = request.GET.get('field')
    if champ:
        qs = qs.filter(field=champ)
    if date_debut:
        qs = qs.filter(timestamp__date__gte=date_debut)
    if date_fin:
        qs = qs.filter(timestamp__date__lte=date_fin)
    total = qs.count()
    page = qs.select_related('user').order_by(
        '-timestamp', '-id')[offset:offset + limit]
    data = SettingsAuditLogSerializer(
        page, many=True, context={'request': request}).data
    suivant = offset + limit if offset + limit < total else None
    return Response({'count': total, 'results': data, 'next': suivant})


# FG18 — sections connues du journal d'audit (pour alimenter le filtre UI).
# Toujours proposées, même vides ; complétées par celles réellement présentes
# en base pour la société, toutes nommées par ``journal_lisible``.
KNOWN_AUDIT_SECTIONS = (
    'profil', 'messages', 'roles', 'utilisateurs', 'automatisations',
    'tarification', 'relances',
)


def _choix(nom, type_valeur):
    return inline_serializer(nom, {
        'value': type_valeur, 'label': serializers.CharField(),
    }, many=True)


@extend_schema(responses=inline_serializer('JournalAuditSections', {
    'sections': _choix('JournalAuditSection', serializers.CharField()),
    'familles': _choix('JournalAuditFamille', serializers.CharField()),
    'personnes': _choix('JournalAuditPersonne', serializers.IntegerField()),
}))
@api_view(['GET'])
@permission_classes([IsAdminOrResponsableTier, CanViewActivityLog])
def settings_audit_sections(request):
    """Les listes des filtres du journal (sections, familles, personnes).
    Company-scopé ; ``personnes`` = les seuls auteurs présents au journal."""
    company = request.user.company if request.user.company_id else None
    journal = SettingsAuditLog.objects.filter(company=company)
    present = set(journal.values_list('section', flat=True).distinct())
    auteurs = journal.exclude(user=None).order_by('user__username').values_list(
        'user_id', 'user__first_name', 'user__last_name',
        'user__username').distinct()
    return Response({
        'sections': [
            {'value': code, 'label': nom_section(code)}
            for code in (*KNOWN_AUDIT_SECTIONS,
                         *sorted(present - set(KNOWN_AUDIT_SECTIONS)))],
        'familles': [{'value': v, 'label': n} for v, n in FAMILLES.items()],
        'personnes': [
            {'value': pk, 'label': f'{prenom} {nom}'.strip() or login}
            for pk, prenom, nom, login in auteurs],
    })


@extend_schema(responses=inline_serializer('JournalAuditDernieres', {
    'onglets': serializers.DictField(child=inline_serializer(
        'JournalAuditDerniere', {
            'qui': serializers.CharField(allow_null=True),
            'timestamp': serializers.DateTimeField(),
        })),
}))
@api_view(['GET'])
@permission_classes([IsAdminOrResponsableTier, CanViewActivityLog])
def settings_audit_dernieres(request):
    """TP-46 — dernière modification de chaque écran des Paramètres (qui,
    quand). Mêmes droits que le journal ; company-scopé."""
    company = request.user.company if request.user.company_id else None
    return Response({'onglets': derniere_modification_par_onglet(company)})


@extend_schema(request=None, responses=inline_serializer('PurgeAudit', {
    'audit_deleted': serializers.IntegerField(),
    'settings_deleted': serializers.IntegerField(),
}))
@api_view(['POST'])
# TP-16 — gérer les rôles ne suffit pas : la purge est un geste de réglage.
@permission_classes([IsAdminRole, HasPermissionOrLegacy('parametres_modifier')])
def purge_audit_retention(request):
    """FG26 — purge le journal d'audit de la société au-delà de sa fenêtre de
    rétention (``CompanyProfile.audit_retention_days``). Admin uniquement.

    No-op (0, 0) si la société n'a pas fixé de fenêtre (rétention illimitée).
    APAR3 : plancher légal 365 j, purge journalisée au nom de l'admin ; une
    erreur de suppression remonte (500 journalisé), jamais avalée."""
    from .retention import purge_company_audit
    company = request.user.company if request.user.company_id else None
    if company is None:
        return Response({'detail': 'Aucune société.'}, status=400)
    audit_deleted, settings_deleted = purge_company_audit(
        company, user=request.user)
    return Response({
        'audit_deleted': audit_deleted,
        'settings_deleted': settings_deleted,
    })
