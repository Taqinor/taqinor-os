"""Les réglages de notification hors la liste par type d'une personne : ses
heures, l'essai d'envoi, et côté administration les chiffres et les défauts par
rôle."""
from django.contrib.auth import get_user_model
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    OpenApiParameter, extend_schema, extend_schema_field, inline_serializer)
from django.db import transaction
from rest_framework import serializers, status
from rest_framework.decorators import (
    api_view, parser_classes, permission_classes)
from rest_framework.exceptions import NotFound
from rest_framework.parsers import JSONParser
from rest_framework.response import Response

from authentication.permissions import (
    IsAdminOrResponsableTier, IsAdminRole, IsAnyRole)

from . import chiffres, defauts_role, envois, heures, suivi
from .views import _PREFERENCE_LIGNE, _ReglagesSerializer

_HEURE = {'format': '%H:%M', 'input_formats': ['%H:%M']}


@extend_schema_field({'type': 'string', 'pattern': r'^\d{2}:\d{2}$'})
class _Heure(serializers.TimeField):
    """« HH:MM » en lecture comme en écriture, et publié comme tel."""


class MesHeuresSerializer(serializers.Serializer):
    """Sans heures : celles de la société."""
    debut = _Heure(required=False, allow_null=True, **_HEURE)
    fin = _Heure(required=False, allow_null=True, **_HEURE)
    personnelles = serializers.BooleanField(read_only=True)
    societe_debut = _Heure(read_only=True, **_HEURE)
    societe_fin = _Heure(read_only=True, **_HEURE)
    a_toute_heure = serializers.ListField(
        child=serializers.CharField(), read_only=True)


@extend_schema(
    methods=['GET'], responses=MesHeuresSerializer)
@extend_schema(
    methods=['PUT'], request=MesHeuresSerializer,
    responses={200: MesHeuresSerializer, 400: inline_serializer(
        'MesHeuresRefusees', {'detail': serializers.CharField()}),
        409: inline_serializer(
            'MesHeuresImpossibles', {'detail': serializers.CharField()})})
@api_view(['GET', 'PUT'])
@permission_classes([IsAnyRole])
@parser_classes([JSONParser])
def mes_heures(request):
    """NT-40 — les heures où la personne veut être prévenue."""
    user, company = request.user, request.user.company
    if request.method == 'PUT':
        corps = MesHeuresSerializer(data=request.data)
        if not corps.is_valid():
            # La forme publiée du refus porte toujours un ``detail``.
            return Response(
                {'detail': 'Saisissez les heures au format HH:MM.', **corps.errors},
                status=status.HTTP_400_BAD_REQUEST)
        refus = heures.regler(user, company, **corps.validated_data)
        if refus:
            # Des heures bien écrites mais impossibles (début = fin…) : 409,
            # comme tout refus d'état ; 400 reste la saisie mal formée.
            return Response(
                {'detail': refus}, status=status.HTTP_409_CONFLICT)
    return Response(MesHeuresSerializer(heures.lire(user, company)).data)


class EssaiSerializer(serializers.Serializer):
    canal = serializers.ChoiceField(choices=['push', 'email'])
    endpoint = serializers.CharField(
        required=False, allow_blank=True, max_length=1000, default='')


@extend_schema(request=EssaiSerializer, responses=inline_serializer(
    'EssaiResultat', {
        'etat': serializers.ChoiceField(
            choices=[envois.PARTI, envois.ECHEC, envois.NON_ENVOYE]),
        'motif': serializers.CharField(allow_blank=True)}))
@api_view(['POST'])
@permission_classes([IsAnyRole])
@parser_classes([JSONParser])
def essai(request):
    """NT-43 — « M'envoyer un essai » : à soi seul, et l'état réel de l'envoi.
    L'arrivée d'un push est confirmée par l'appareil lui-même (``sw.js``)."""
    corps = EssaiSerializer(data=request.data)
    corps.is_valid(raise_exception=True)
    etat, motif = envois.essayer(request.user, **corps.validated_data)
    return Response({'etat': etat, 'motif': motif})


@extend_schema(responses=inline_serializer(
    'ChiffresNotification', many=True, fields={
        'event_type': serializers.CharField(),
        'event_label': serializers.CharField(),
        'domaine': serializers.CharField(),
        'volume': serializers.IntegerField(),
        'suivies': serializers.IntegerField(allow_null=True),
        'coupees': serializers.IntegerField(allow_null=True)}))
@api_view(['GET'])
@permission_classes([IsAdminOrResponsableTier])
def chiffres_par_type(request):
    """NT-44 — les chiffres des 30 derniers jours, par type de notification."""
    return Response(chiffres.par_type(request.user.company))


class _SuiviSerializer(serializers.Serializer):
    filtre = serializers.ChoiceField(
        choices=list(suivi.FILTRES), default=suivi.TOUT)
    avant = serializers.IntegerField(
        required=False, min_value=1, max_value=9223372036854775807)
    personne = serializers.IntegerField(
        required=False, min_value=1, max_value=2147483647)


def _canal_suivi(nom, etats):
    return inline_serializer(nom, {
        'etat': serializers.CharField(help_text=', '.join(etats)),
        'le': serializers.DateTimeField(allow_null=True),
        'motif': serializers.CharField(allow_blank=True)})


@extend_schema(parameters=[_SuiviSerializer], responses=inline_serializer(
    'SuiviDesEnvois', {
        'suite': serializers.BooleanField(),
        'lignes': inline_serializer('EnvoiSuivi', many=True, fields={
            'id': serializers.IntegerField(),
            'event_label': serializers.CharField(),
            'personne': serializers.CharField(),
            'creee_le': serializers.DateTimeField(),
            'cloche': _canal_suivi('SuiviCloche', suivi.ETATS_CLOCHE),
            'push': _canal_suivi('SuiviPush', suivi.ETATS_ENVOI),
            'email': _canal_suivi('SuiviEmail', suivi.ETATS_ENVOI),
            'reprise': inline_serializer('SuiviReprise', allow_null=True, fields={
                'le': serializers.DateTimeField(),
                'canaux': serializers.ListField(child=serializers.CharField()),
                'essai': serializers.IntegerField(),
                'sur': serializers.IntegerField()})})}))
@api_view(['GET'])
@permission_classes([IsAdminRole])
def suivi_des_envois(request):
    """Qui a été prévenu, par quel canal, et ce qui sera retenté."""
    demande = _SuiviSerializer(data=request.query_params)
    demande.is_valid(raise_exception=True)
    # Inconnue ou d'une autre société : la même réponse.
    qui = demande.validated_data.get('personne')
    if qui and not get_user_model().objects.filter(
            pk=qui, company=request.user.company).exists():
        raise NotFound('Personne introuvable.')
    return Response(suivi.lire(request.user.company, **demande.validated_data))


class _DefautsRoleSerializer(_ReglagesSerializer):
    role = serializers.IntegerField(min_value=1, max_value=2147483647)


_DEFAUTS_ROLE = inline_serializer('DefautsNotificationRole', {
    'roles': inline_serializer('RoleReglable', many=True, fields={
        'id': serializers.IntegerField(), 'nom': serializers.CharField()}),
    'types': _PREFERENCE_LIGNE})
_ROLE_INCONNU = inline_serializer(
    'RoleInconnu', {'detail': serializers.CharField()})


@extend_schema(
    methods=['GET'], responses={200: _DEFAUTS_ROLE, 404: _ROLE_INCONNU},
    parameters=[OpenApiParameter(
        'role', OpenApiTypes.INT, description='Rôle dont on lit les réglages.')])
@extend_schema(
    methods=['POST'], request=_DefautsRoleSerializer,
    responses={200: _DEFAUTS_ROLE, 404: _ROLE_INCONNU})
@api_view(['GET', 'POST'])
@permission_classes([IsAdminRole])
@parser_classes([JSONParser])
def defauts_par_role(request):
    """NT-45 — les réglages de départ d'un rôle ; le choix d'une personne
    passe toujours avant."""
    company = request.user.company
    roles = list(company.roles.order_by('nom')) if company else []
    cle, reglages = request.query_params.get('role', ''), None
    if request.method == 'POST':
        corps = _DefautsRoleSerializer(data=request.data)
        corps.is_valid(raise_exception=True)
        cle, reglages = corps.validated_data['role'], corps.validated_data['reglages']
    role = next((r for r in roles if str(r.pk) == str(cle)), None)
    if cle and role is None:
        return Response({'detail': 'Ce rôle n’existe pas.'},
                        status=status.HTTP_404_NOT_FOUND)
    if reglages:
        with transaction.atomic():
            defauts_role.journaliser(request.user, role, defauts_role.regler(
                company, role, reglages))
    return Response({
        'roles': [{'id': r.pk, 'nom': r.nom} for r in roles],
        'types': defauts_role.lignes(company, role) if role else []})
