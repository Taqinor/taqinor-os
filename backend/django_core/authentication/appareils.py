"""« Mes appareils » (D-PP-18) : où la personne connectée est-elle encore
ouverte, dans des mots qu'elle reconnaît, et de quoi fermer les AUTRES. Fermer
la séance courante passe par ``/auth/sessions/<id>/revoke/``, qui efface aussi
ses cookies."""
import re

from django.db.models import Q
from django.utils import timezone
from drf_spectacular.utils import (
    extend_schema, extend_schema_field, inline_serializer)
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.settings import api_settings

from .models import UserSession
from .permissions import IsAuthenticatedInterne
from .serializers import UserSessionSerializer
from .views import (
    SessionListView, _blacklist_refresh_jti, _refresh_jti)

#: L'ordre compte : Edge et Opera se disent aussi « Chrome », Chrome se dit
#: aussi « Safari ».
_NAVIGATEURS = (
    ('Edg', 'Edge'), ('OPR/', 'Opera'), ('SamsungBrowser', 'Samsung Internet'),
    ('Firefox', 'Firefox'), ('FxiOS', 'Firefox'), ('CriOS', 'Chrome'),
    ('Chrome', 'Chrome'), ('Safari', 'Safari'),
)
_SYSTEMES = (
    ('iPhone', 'iPhone'), ('iPad', 'iPad'), ('Android', 'Android'),
    ('Windows', 'Windows'), ('Macintosh', 'Mac'), ('Mac OS', 'Mac'),
    ('CrOS', 'Chromebook'), ('Linux', 'Linux'),
)


def nom_appareil(user_agent):
    """« Chrome sur Windows » ; ce qu'on sait, sinon « Appareil inconnu »."""
    texte = str(user_agent or '')
    navigateur = next((nom for cle, nom in _NAVIGATEURS if cle in texte), '')
    systeme = next((nom for cle, nom in _SYSTEMES if cle in texte), '')
    return ' sur '.join(filter(None, (navigateur, systeme))) or 'Appareil inconnu'


def sans_chaine_brute(texte):
    """Un ancien texte qui cite le navigateur tel quel (« Mozilla/5.0 … »)."""
    return re.sub(
        r'Mozilla/\d[^\n]*', lambda m: nom_appareil(m.group()), texte or '')


class MonAppareilSerializer(UserSessionSerializer):
    appareil = serializers.SerializerMethodField()

    class Meta(UserSessionSerializer.Meta):
        fields = ('id', 'appareil', 'ip_address', 'created_at',
                  'last_seen_at', 'is_current')
        read_only_fields = fields

    @extend_schema_field(serializers.CharField())
    def get_appareil(self, obj):
        return nom_appareil(obj.user_agent)


class MesAppareilsView(SessionListView):
    """GET /auth/mes-appareils/ — les séances ENCORE ouvertes de l'appelant.

    Un jeton vit ``REFRESH_TOKEN_LIFETIME`` après la connexion, sans
    prolongation : une séance plus ancienne est déjà fermée, même si personne
    ne l'a révoquée. Celle de l'appareil courant est toujours montrée."""
    serializer_class = MonAppareilSerializer
    #: Écran de l'application interne seulement : fermé au compte portail.
    permission_classes = [IsAuthenticatedInterne]

    def get_queryset(self):
        debut = timezone.now() - api_settings.REFRESH_TOKEN_LIFETIME
        courante = self.get_serializer_context()['current_jti']
        return super().get_queryset().filter(
            Q(created_at__gte=debut) | Q(jti=courante or ''))


class DeconnecterSerializer(serializers.Serializer):
    """Sans ``ids`` : tous les autres appareils."""
    ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1, max_value=2147483647),
        required=False, min_length=1, max_length=500)


class DeconnecterLesAutresView(APIView):
    """POST /auth/mes-appareils/deconnecter/ — ferme d'un geste les autres
    séances de l'appelant ; jamais celle d'où part la demande."""
    permission_classes = MesAppareilsView.permission_classes

    @extend_schema(request=DeconnecterSerializer, responses={
        200: inline_serializer('AppareilsDeconnectes', {
            'deconnectes': serializers.IntegerField()}),
        409: inline_serializer('SeanceCouranteInconnue', {
            'detail': serializers.CharField()})})
    def post(self, request):
        corps = DeconnecterSerializer(data=request.data)
        corps.is_valid(raise_exception=True)
        courante = _refresh_jti(request.COOKIES.get('refresh_token'))
        if not courante:
            return Response(
                {'detail': 'Reconnectez-vous, puis recommencez.'},
                status=status.HTTP_409_CONFLICT)
        autres = UserSession.objects.filter(
            user=request.user, revoked=False).exclude(jti=courante)
        if 'ids' in corps.validated_data:
            autres = autres.filter(pk__in=corps.validated_data['ids'])
        fermees = dict(autres.values_list('pk', 'jti'))
        for jti in fermees.values():
            _blacklist_refresh_jti(jti)
        UserSession.objects.filter(pk__in=fermees).update(revoked=True)
        return Response({'deconnectes': len(fermees)})
