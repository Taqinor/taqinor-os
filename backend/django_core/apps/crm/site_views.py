"""Données venues du site et du terrain : rejeu des payloads de leads du site
et profils site/énergie des clients (L5F-038, venus de ``views.py``)."""
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.parsers import JSONParser
from rest_framework.response import Response

from core.mixins import TenantMixin
from core.viewsets import CompanyScopedModelViewSet
from authentication.permissions import IsResponsableOrAdmin, LectureDuModule

from . import schema_docs as sd
from .actions_crud import READ_ACTIONS, _PorteeEnfantsMixin
from .models import SiteProfile, WebsiteLeadPayload
from .serializers_referentiels import SiteProfileSerializer
from .serializers_referentiels import WebsiteLeadPayloadSerializer


# ── QX16 — Surface de rejeu des payloads leads site web ──────────────────────

@extend_schema_view(list=extend_schema(parameters=[sd.param('all',
                                                            description='Inclure aussi les payloads déjà rattachés.')]))
class WebsiteLeadPayloadViewSet(_PorteeEnfantsMixin, TenantMixin, viewsets.ReadOnlyModelViewSet):
    """QX16 — « Jamais perdre un lead » (webhooks.py) devient opérationnel :
    liste des payloads bruts, avec un filtre par défaut sur ceux qui méritent
    une action (mapping en erreur OU sans lead rattaché). ``?all=1`` renvoie
    la liste complète (comportement admin). LECTURE SEULE — la seule écriture
    possible est l'action ``replay``, qui rejoue EXACTEMENT le même mapping
    que le webhook (jamais une seconde implémentation)."""
    parser_classes = [JSONParser]  # ENF6 (D2) — aucun upload sur cette vue
    # ACRM52 — détail/rejeu désormais adressables hors filtre « à traiter » :
    # bornés à la portée du lead rattaché (sans lead : visible, comme avant).
    portee_leads = ('lead',)
    portee_clients = ()
    queryset = WebsiteLeadPayload.objects.select_related('lead').all()
    serializer_class = WebsiteLeadPayloadSerializer
    permission_classes = [IsResponsableOrAdmin]

    def get_queryset(self):
        qs = super().get_queryset()
        # AACQ30 — le filtre « à traiter » ne vaut que pour la LISTE : un
        # payload déjà rattaché reste adressable en détail et rejouable
        # (« Déjà rattaché au lead #… », jamais 404 ni second lead).
        if self.action != 'list' or self.request.query_params.get('all'):
            return qs
        # Défaut : ce qui mérite une action — erreur de mapping OU jamais
        # rattaché à un lead (payload traité mais orphelin, ex. ping
        # d'engagement QW7 sans lead correspondant — n'est pas une PERTE,
        # mais reste utile à voir).
        from django.db.models import Q
        return qs.filter(Q(error__gt='') | Q(lead__isnull=True))

    @extend_schema(request=None, responses={200: sd.OBJ, 422: sd.OBJ})
    @action(detail=True, methods=['post'], url_path='replay',
            permission_classes=[IsResponsableOrAdmin])
    def replay(self, request, pk=None):
        """QX16 — rejoue ce payload à travers le mapping webhook standard.

        CRX2 — le chemin de rejeu suit la SOURCE de la ligne : site web →
        ``replay_website_lead_payload``, Meta Lead Ads →
        ``replay_meta_lead_payload``. Chacun réutilise le mapping de SON
        webhook (jamais une seconde implémentation).

        Renvoie 200 avec le lead résultant en cas de succès, 422 si le rejeu
        échoue encore (le payload reste rejouable — jamais supprimé)."""
        from . import webhook_rejeu, webhooks

        payload = self.get_object()
        if payload.source == WebsiteLeadPayload.Source.META_LEAD_ADS:
            ok, detail, lead = webhooks.replay_meta_lead_payload(payload)
        else:
            ok, detail, lead = webhook_rejeu.replay_website_lead_payload(payload)
        payload.refresh_from_db()
        data = WebsiteLeadPayloadSerializer(payload).data
        if not ok:
            return Response({'detail': detail, 'payload': data}, status=422)
        return Response({'detail': detail, 'payload': data}, status=200)


# ── DC12 — Profil site/énergie réutilisable par client ───────────────────────

@extend_schema_view(list=extend_schema(parameters=[sd.param('client', OpenApiTypes.INT)]))
class SiteProfileViewSet(_PorteeEnfantsMixin, CompanyScopedModelViewSet):

    """DC12 — profil site/énergie réutilisable, attaché au client.

    Saisi une fois par client, le générateur de devis le pré-remplit ensuite
    (y compris pour les devis sans lead). Société ET créateur forcés côté
    serveur (jamais lus du corps de requête). Lecture tout rôle, écriture
    responsable/admin. Filtrable par ?client=<id>."""
    # ACRM9 — lectures bornées à la portée (leads : — ;

    # clients : client).

    parser_classes = [JSONParser]  # ENF6 (D2) — aucun upload sur cette vue
    portee_leads = ()

    portee_clients = ('client',)
    queryset = SiteProfile.objects.select_related('client').all()
    serializer_class = SiteProfileSerializer

    def get_permissions(self):
        if self.action in READ_ACTIONS:
            return [LectureDuModule()]
        return [IsResponsableOrAdmin()]

    def get_queryset(self):
        qs = super().get_queryset()
        client_id = self.request.query_params.get('client')
        if client_id:
            qs = qs.filter(client_id=client_id)
        return qs

    def perform_create(self, serializer):
        serializer.save(
            company=self.request.user.company,
            created_by=self.request.user,
        )
