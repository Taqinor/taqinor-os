"""Vues d'administration de la fondation Identité & accès.

NTSEC11 — CRUD de la politique réseau (allowlist IP/CIDR), réservé au
Directeur (rôle Administrateur). Tout est scopé société côté serveur : la
société n'est jamais lue du corps de requête.
"""
import logging
from drf_spectacular.openapi import AutoSchema
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    OpenApiParameter, extend_schema, inline_serializer,
)
from rest_framework import mixins, permissions, serializers, viewsets
from rest_framework.exceptions import APIException
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.parsers import JSONParser
from rest_framework.response import Response
from rest_framework.views import APIView

from authentication.journal_comptes import tracer
from authentication.permissions import IsAdminRole
from core.champs_stricts import ChaineStricte
from core.conflit_etat import ConflitEtat
from core.mixins import TenantMixin
from core.pagination import StandardPagination
from core.throttling import LoginBannerThrottle
from core.viewsets import CompanyScopedModelViewSet

from .models import IdentityProvider, IpAllowRule, NetworkPolicy, TrustedDevice
from .serializers import (
    IdentityProviderSerializer,
    IpAllowRuleSerializer,
    NetworkPolicySerializer,
    TrustedDeviceSerializer,
)
from rest_framework import serializers as drf_serializers

logger = logging.getLogger(__name__)


class PolitiqueReseauExistante(APIException):
    """ENF10 — conflit d'état (une politique par société) : 409, pas 400."""
    status_code = 409
    default_detail = 'Une politique réseau existe déjà pour cette société.'
    default_code = 'unique_conflict'


class BreakGlassSerializer(serializers.Serializer):
    user_id = serializers.IntegerField()
    motif = ChaineStricte()
    duree_minutes = serializers.IntegerField(
        required=False, min_value=1, max_value=1440, default=60)


class LoginBannerAckSerializer(serializers.Serializer):
    username = ChaineStricte(
        required=False, allow_blank=True, allow_null=True)


class NetworkPolicyViewSet(CompanyScopedModelViewSet):
    """Politique réseau de la société (une seule par société)."""

    queryset = NetworkPolicy.objects.all().prefetch_related('rules')
    serializer_class = NetworkPolicySerializer
    permission_classes = [IsAdminRole]
    parser_classes = [JSONParser]

    def perform_create(self, serializer):
        company = self.request.user.company
        if NetworkPolicy.objects.filter(company=company).exists():
            raise PolitiqueReseauExistante()
        serializer.save(company=company)


class IpAllowRuleViewSet(CompanyScopedModelViewSet):
    """Plages CIDR autorisées, rattachées à la politique de la société."""

    queryset = IpAllowRule.objects.all()
    serializer_class = IpAllowRuleSerializer
    permission_classes = [IsAdminRole]
    parser_classes = [JSONParser]

    def _company_apres_controle_policy(self, serializer):
        """AUD406 — la politique référencée doit appartenir à la société de
        l'appelant (jamais rattacher une règle à la politique d'un autre
        tenant). Renvoie la société à forcer, ou lève une 400.

        Sur une mise à jour PARTIELLE qui ne touche pas ``policy``, on retombe
        sur la politique actuelle de la règle : le contrôle reste donc exact
        sans transformer un PATCH légitime de ``cidr`` en 400.
        """
        company = self.request.user.company
        policy = serializer.validated_data.get('policy')
        if policy is None:
            policy = getattr(serializer.instance, 'policy', None)
        if policy is None or company is None \
                or policy.company_id != company.id:
            raise DRFValidationError(
                {'policy': 'Politique inconnue pour votre société.'})
        return company

    def perform_create(self, serializer):
        serializer.save(company=self._company_apres_controle_policy(serializer))

    def perform_update(self, serializer):
        """AUD406 — le MÊME contrôle qu'à la création, qui n'existait qu'là.

        Sans lui, ``TenantMixin.perform_update`` se contentait de
        ``serializer.save(company=…)`` sans revalider ``policy`` (champ non
        ``read_only``), et ``IpAllowRule.save()`` exclut explicitement ``policy``
        de son ``full_clean()`` : un Administrateur de A créait sa règle (POST
        validé) puis la PATCHait vers la politique de B avec ``0.0.0.0/0`` — la
        règle lui appartenait toujours, donc rien ne s'y opposait, mais en mode
        ``enforce`` elle autorisait N'IMPORTE QUELLE IP pour B (contournement
        total de son allowlist réseau).
        """
        serializer.save(company=self._company_apres_controle_policy(serializer))


class TrustedDeviceViewSet(TenantMixin,
                           mixins.ListModelMixin,
                           mixins.DestroyModelMixin,
                           viewsets.GenericViewSet):
    """NTSEC14 — appareils de confiance de l'utilisateur connecté (list + révoquer).

    Chaque utilisateur ne voit et ne révoque QUE ses propres appareils (jamais
    ceux d'un autre compte), en plus du scope société hérité de ``TenantMixin``.
    La révocation est une révocation DOUCE (``revoque_le``) qui reforce
    immédiatement la MFA sur cet appareil — la trace reste en base.
    """

    queryset = TrustedDevice.objects.all()
    serializer_class = TrustedDeviceSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        # Scope société (TenantMixin) PUIS restriction au compte appelant.
        return (
            super().get_queryset()
            .filter(user=self.request.user, revoque_le__isnull=True)
        )

    def perform_destroy(self, instance):
        from django.utils import timezone
        instance.revoque_le = timezone.now()
        instance.save(update_fields=['revoque_le'])
        tracer(self.request.user, instance.user, 'Appareil retenu oublié', '1', champ='appareils')


def _client_ip(request):
    """IP de l'appelant — ASEC15 : LA primitive ``ip_de_requete`` (saut de
    confiance), jamais le premier saut choisi par l'appelant."""
    from core.throttling import ip_de_requete
    return ip_de_requete(request)


def _banner_profile(request):
    """ASEC14 — profil société de la bannière, résolu par l'HÔTE de la requête
    (``TenantTheme.domaine``, même règle que le portail), JAMAIS par le
    ``username`` reçu (qui énumérait l'appartenance d'un compte à une société)
    ni par ``CompanyProfile pk=1``. Hôte non rattaché → ``None`` : bannière
    plateforme neutre (vide). Best-effort, jamais d'exception."""
    try:
        from apps.portail.branding import company_pour_hote
        company = company_pour_hote(request.get_host())
    except Exception:  # noqa: BLE001 — hôte refusé/illisible → neutre (D-ENF22-BLE001)
        logger.warning("views._banner_profile : erreur ignorée (mode dégradé)", exc_info=True)
        company = None
    if company is None:
        return None
    from apps.parametres.models_company import CompanyProfile
    return CompanyProfile.objects.filter(company=company).first()


class _SchemaCorpsObligatoire(AutoSchema):
    """api-fuzz full 24/10 — le POST refuse (400) une requête SANS corps,
    mais drf-spectacular ne publie un corps ``required`` que si son composant
    porte un champ requis (``username`` est facultatif) : un POST vide était
    « conforme ». Le schéma le dit désormais (``{}`` reste accepté)."""

    def _get_request_body(self, direction='request'):
        corps = super()._get_request_body(direction)
        if corps:
            corps['required'] = True
        return corps


class LoginBannerView(APIView):
    """NTSEC28 — bannière/mention légale de connexion (pré-auth, AllowAny).

    * ``GET`` — renvoie le texte de bannière de la société résolue par l'HÔTE
      (ASEC14 : le ``username`` éventuel est ignoré ; hôte non rattaché →
      bannière neutre vide). Toujours 200 ; texte vide = aucun
      bandeau (écran de login inchangé). Le texte de bannière est une mention
      légale destinée à être affichée à tout visiteur — rien de sensible.
    * ``POST {username}`` — journalise l'accusé (AuditLog best-effort, IP/UA),
      scopé à la société résolue, UNIQUEMENT si un texte de bannière est
      configuré. Sans bannière : no-op.
    """

    permission_classes = [permissions.AllowAny]
    # ASEC17 — plafond anonyme par IP (GET + POST) : au-delà, 429.
    throttle_classes = [LoginBannerThrottle]
    parser_classes = [JSONParser]
    schema = _SchemaCorpsObligatoire()

    @extend_schema(
        parameters=[OpenApiParameter('username', OpenApiTypes.STR, required=False)],
        responses=inline_serializer('LoginBannerTexte', {
            'login_banner_text': serializers.CharField(allow_blank=True)}))
    def get(self, request):
        profile = _banner_profile(request)
        text = getattr(profile, 'login_banner_text', '') if profile else ''
        return Response({'login_banner_text': text or ''})

    @extend_schema(request=LoginBannerAckSerializer,
                   responses=inline_serializer('LoginBannerAck', {
                       'acknowledged': serializers.BooleanField()}))
    def post(self, request):
        # ENF11 nocturne — le schéma déclare le corps REQUIS (le client envoie
        # toujours au moins ``{}``) : un POST sans aucun corps était accepté
        # (200). Déclaration = comportement : 400 quand le corps est absent.
        if not request.body:
            raise DRFValidationError(
                {'detail': 'Le corps de la requête (objet JSON) est requis.'})
        entree = LoginBannerAckSerializer(data=request.data)
        entree.is_valid(raise_exception=True)
        username = entree.validated_data.get('username') or ''
        profile = _banner_profile(request)
        text = getattr(profile, 'login_banner_text', '') if profile else ''
        if not text:
            # Aucune bannière configurée → rien à acquitter (inchangé).
            return Response({'acknowledged': False})
        company = getattr(profile, 'company', None)
        # ASEC17 — UNE alerte SECURITY_ALERT agrégée par IP et par heure : un
        # POST anonyme répété n'inonde plus le journal d'audit. ``cache.add``
        # est atomique ; ``False`` = déjà alertée cette heure (``None`` = cache
        # en panne → on journalise, un audit manquant est pire qu'un doublon).
        from django.core.cache import cache
        from django.utils import timezone
        cle = (f'login_banner_ack:{company.pk if company else 0}:'
               f'{_client_ip(request)}:'
               f'{timezone.now().strftime("%Y%m%d%H")}')
        try:
            premiere = cache.add(cle, 1, timeout=3600)
        except Exception:  # noqa: BLE001 — cache indisponible (D-ENF22-BLE001)
            logger.warning("views.LoginBannerView.post : erreur ignorée (mode dégradé)", exc_info=True)
            premiere = None
        if premiere is False:
            return Response({'acknowledged': True})
        try:
            from apps.audit.models import AuditLog
            from apps.audit.recorder import record
            ua = (request.META.get('HTTP_USER_AGENT', '') or '')[:300]
            record(
                AuditLog.Action.SECURITY_ALERT,
                user=None,
                company=company,
                actor_username=(username or None),
                detail=('Bannière de connexion acquittée depuis '
                        f'{_client_ip(request)} (UA: {ua}).'),
            )
        except Exception:  # noqa: BLE001 — journalisation best-effort (D-ENF22-BLE001)
            logger.warning("views.LoginBannerView.post : erreur ignorée (mode dégradé)", exc_info=True)
        return Response({'acknowledged': True})


class IdentityProviderViewSet(CompanyScopedModelViewSet):
    """CRUD des fournisseurs d'identité SSO de la société (NTSEC1).

    Réservé au Directeur (rôle Administrateur). La société est forcée côté
    serveur ; l'activation d'un second IdP du même protocole est refusée (400)
    plutôt que de laisser remonter une IntegrityError.
    """

    queryset = IdentityProvider.objects.all()
    serializer_class = IdentityProviderSerializer
    permission_classes = [IsAdminRole]
    parser_classes = [JSONParser]

    def _reject_double_active(self, company, protocol, actif, exclude_pk=None):
        if not actif:
            return
        qs = IdentityProvider.objects.filter(
            company=company, protocol=protocol, actif=True)
        if exclude_pk is not None:
            qs = qs.exclude(pk=exclude_pk)
        if qs.exists():
            # CI #997 (3) — corps conforme, ÉTAT contraire : 409, pas 400.
            raise ConflitEtat(
                {'actif': ['Un fournisseur %s actif existe déjà pour cette '
                           'société.' % protocol]})

    def perform_create(self, serializer):
        company = self.request.user.company
        self._reject_double_active(
            company,
            serializer.validated_data.get('protocol'),
            serializer.validated_data.get('actif', False),
        )
        serializer.save(company=company)

    def perform_update(self, serializer):
        company = self.request.user.company
        instance = serializer.instance
        self._reject_double_active(
            company,
            serializer.validated_data.get('protocol', instance.protocol),
            serializer.validated_data.get('actif', instance.actif),
            exclude_pk=instance.pk,
        )
        serializer.save(company=company)


def _exiger_double_verification(acteur):
    """Exige une MFA active côté Directeur agissant (proxy NTSEC9)."""
    from rest_framework.exceptions import PermissionDenied

    from .breakglass import acting_user_has_mfa
    if not acting_user_has_mfa(acteur):
        raise PermissionDenied({
            'detail': "Activez d'abord votre double vérification, dans « Mon compte » : elle "
                      "est demandée pour donner ou arrêter un accès d'urgence."})


class BreakGlassView(APIView):
    """NTSEC22 — octroi/liste des accès break-glass (Directeur only).

    POST ``{user_id, motif, duree_minutes}`` élève temporairement un compte de
    la société ; GET liste les octrois de la société (scopé société)."""

    permission_classes = [IsAdminRole]
    parser_classes = [JSONParser]

    @extend_schema(parameters=[
        OpenApiParameter('page', {'type': 'integer', 'minimum': 1}, required=False),
        OpenApiParameter('page_size', OpenApiTypes.INT, required=False),
    ], responses=inline_serializer('BreakGlassListe', {
        'count': serializers.IntegerField(),
        'next': serializers.CharField(allow_null=True),
        'previous': serializers.CharField(allow_null=True),
        'results': inline_serializer('BreakGlassOctroi', {
            'id': serializers.IntegerField(),
            'user': serializers.IntegerField(),
            'motif': serializers.CharField(),
            'accorde_par': serializers.IntegerField(allow_null=True),
            'active_jusqu_a': serializers.DateTimeField(),
            'revoque_le': serializers.DateTimeField(allow_null=True),
            'actif': serializers.BooleanField(),
        }, many=True)}))
    def get(self, request):
        from .models import BreakGlassGrant
        grants = BreakGlassGrant.objects.filter(
            company=request.user.company).order_by('-created_at', '-pk')
        pages = StandardPagination()
        data = [{
            'id': g.id, 'user': g.user_id, 'motif': g.motif,
            'accorde_par': g.accorde_par_id,
            'active_jusqu_a': g.active_jusqu_a,
            'revoque_le': g.revoque_le, 'actif': g.est_actif,
        } for g in pages.paginate_queryset(grants, request, view=self)]
        return pages.get_paginated_response(data)

    @extend_schema(request=BreakGlassSerializer, responses={
        201: inline_serializer('BreakGlassCree', {
            'id': serializers.IntegerField(),
            'active_jusqu_a': serializers.DateTimeField()})})
    def post(self, request):
        from authentication.models import CustomUser

        from .breakglass import grant_break_glass

        entree = BreakGlassSerializer(data=request.data)
        entree.is_valid(raise_exception=True)
        motif = entree.validated_data['motif'].strip()
        if not motif:
            raise DRFValidationError({'motif': 'Le motif est obligatoire.'})
        _exiger_double_verification(request.user)
        duree = entree.validated_data['duree_minutes']
        # Cible STRICTEMENT dans la société de l'appelant (jamais cross-tenant).
        target = CustomUser.objects.filter(
            pk=entree.validated_data['user_id'],
            company=request.user.company, portee='interne').first()
        if target is None:
            raise DRFValidationError({'user_id': 'Compte inconnu.'})
        grant = grant_break_glass(
            target=target, motif=motif, duree_minutes=duree,
            accorde_par=request.user)
        return Response({'id': grant.id, 'active_jusqu_a': grant.active_jusqu_a},
                        status=201)


class ArreterBreakGlassView(APIView):
    """Arrête un accès d'urgence tout de suite : mêmes personnes que pour le
    donner (rôle administrateur, double vérification active)."""

    permission_classes = [IsAdminRole]

    @extend_schema(request=None, responses={200: inline_serializer('BreakGlassArrete', {
        'id': serializers.IntegerField(),
        'revoque_le': serializers.DateTimeField()})})
    def post(self, request, pk):
        from .breakglass import arreter
        _exiger_double_verification(request.user)
        grant = arreter(request.user.company, pk, request.user)
        return Response({'id': grant.id, 'revoque_le': grant.revoque_le})


_VIEWS_SECURITY_POSTURE_VIEW_GET_REPONSE = inline_serializer('ViewsSecurityPostureViewGetReponse', {
    'mfa_pct': drf_serializers.JSONField(required=False, allow_null=True),
    'sso_configured': drf_serializers.JSONField(required=False, allow_null=True),
    'active_sessions': drf_serializers.JSONField(required=False, allow_null=True),
    'dormant_accounts': drf_serializers.JSONField(required=False, allow_null=True),
    'sod_open_violations': drf_serializers.JSONField(required=False, allow_null=True),
    'overdue_review_campaigns': drf_serializers.JSONField(required=False, allow_null=True),
    'expired_secrets': drf_serializers.JSONField(required=False, allow_null=True),
    'ip_allowlist_active': drf_serializers.JSONField(required=False, allow_null=True),
    'score': drf_serializers.JSONField(required=False, allow_null=True),
    'soc2_iso27001_ready': drf_serializers.JSONField(required=False, allow_null=True),
    'items_faibles': drf_serializers.JSONField(required=False, allow_null=True),
})


class SecurityPostureView(APIView):
    """NTSEC27 — posture de sécurité consolidée de la société (Directeur only)."""

    permission_classes = [IsAdminRole]

    @extend_schema(responses=_VIEWS_SECURITY_POSTURE_VIEW_GET_REPONSE)
    def get(self, request):
        from .posture import security_posture
        return Response(security_posture(request.user.company))
