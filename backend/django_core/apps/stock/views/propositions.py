"""Seuils à régler et « Pas cette fois » sur une proposition de commande."""
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from authentication.permissions import HasPermissionOrLegacy, LectureDuModule
from core.idempotency import IdempotentCreateMixin

from .. import propositions, seuils
from ..openapi_helpers import corps, detail_reponse

_ECART = dict(
    produit_id=serializers.IntegerField(), nom=serializers.CharField(), sku=serializers.CharField(),
    unite=serializers.CharField(), quantite=serializers.IntegerField(),
    disponible=serializers.IntegerField(), ecartee_le=serializers.CharField())


class SeuilsView(APIView):
    """``GET seuils/`` : une ligne par article, seuil réglé ou proposé. Aucun prix."""

    permission_classes = [LectureDuModule]
    permission_module = 'stock'
    http_method_names = ['get', 'head', 'options']

    @extend_schema(request=None, responses=corps(
        'ReglagesDeSeuil', total=serializers.IntegerField(), a_definir=serializers.IntegerField(),
        articles=serializers.ListField(child=serializers.DictField())))
    def get(self, request):
        return Response(seuils.reglages_de_seuil(request.user.company))


class PasCetteFoisView(IdempotentCreateMixin, APIView):
    """``POST propositions/{produit_id}/pas-cette-fois/`` : jusqu'à la prochaine baisse."""

    permission_classes = [HasPermissionOrLegacy('achats_commander')]
    http_method_names = ['post', 'options']

    @extend_schema(request=None, responses={
        201: corps('PropositionEcarteeServie', **_ECART),
        403: detail_reponse(), 404: detail_reponse(), 409: detail_reponse()})
    def post(self, request, produit_id):
        return self._avec_idempotence(
            request, lambda: Response(propositions.ecarter(
                company=request.user.company, user=request.user, produit_id=produit_id),
                status=status.HTTP_201_CREATED),
            suffixe=str(produit_id))
