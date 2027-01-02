"""« Mes appareils » (D-PP-18) : où la personne connectée est-elle encore
ouverte, dans des mots qu'elle reconnaît, et de quoi fermer les AUTRES. Fermer
la séance courante passe par ``/auth/sessions/<id>/revoke/``, qui efface aussi
ses cookies."""
import re

from django.db.models import Q
from django.utils import timezone
from drf_spectacular.utils import extend_schema, extend_schema_field, inline_serializer
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.settings import api_settings

from .journal_comptes import tracer
from .permissions import IsAuthenticatedInterne
from .selectors import revoke_user_sessions
from .serializers import UserSessionSerializer
from .views import SessionListView, _refresh_jti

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


class FermerLesAutresView(APIView):
    """POST /auth/mes-appareils/fermer-les-autres/ (TR-65) — toutes mes séances
    sauf celle d'où part le geste ; les autres appareils retenus sont oubliés."""
    permission_classes = [IsAuthenticatedInterne]

    @extend_schema(request=None, responses=inline_serializer(
        'AutresAppareilsFermes', {'fermes': serializers.IntegerField()}))
    def post(self, request):
        courante = _refresh_jti(request.COOKIES.get('refresh_token'))
        if not courante:
            return Response({'detail': 'Cet appareil n\'est pas reconnu : '
                                       'reconnectez-vous, puis recommencez.'}, status=409)
        fermes = revoke_user_sessions(
            request.user, sauf_jti=courante,
            sauf_appareil=request.COOKIES.get('device_trust_id', ''))
        tracer(request.user, request.user, 'Autres appareils fermés', str(fermes), champ='appareils')
        return Response({'fermes': fermes})
