"""Seuils à régler et « Pas cette fois » sur une proposition de commande."""
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from authentication.permissions import HasPermissionOrLegacy, LectureDuModule
from core.idempotency import IdempotentCreateMixin
from core.pagination import StandardPagination

from .. import propositions, seuils
from ..openapi_helpers import INT, P, corps, detail_reponse

_ECART = dict(
    produit_id=serializers.IntegerField(), nom=serializers.CharField(), sku=serializers.CharField(),
    unite=serializers.CharField(), quantite=serializers.IntegerField(),
    disponible=serializers.IntegerField(), ecartee_le=serializers.CharField())


class SeuilsView(APIView):
    """``GET seuils/`` : une ligne par article, seuil réglé ou proposé, paginé. Aucun prix."""

    permission_classes = [LectureDuModule]
    permission_module = 'stock'
    http_method_names = ['get', 'head', 'options']

    @extend_schema(
        request=None, parameters=[P('page', INT), P('page_size', INT)],
        responses={200: corps(
            'ReglagesDeSeuilPage', count=serializers.IntegerField(),
            next=serializers.CharField(allow_null=True), previous=serializers.CharField(allow_null=True),
            results=serializers.ListField(child=serializers.DictField())), 404: detail_reponse()})
    def get(self, request):
        company, page = request.user.company, StandardPagination()
        produits = page.paginate_queryset(seuils.articles_a_regler(company), request, view=self)
        return page.get_paginated_response(seuils.reglages_de_seuil(company, produits))


# headless: écran du Stock L5 construit dans la PR des écrans (ASTK310 à 327)
class PasCetteFoisView(IdempotentCreateMixin, APIView):
    """``propositions/{produit_id}/pas-cette-fois/`` : POST écarte jusqu'à la prochaine baisse, DELETE défait."""

    permission_classes = [HasPermissionOrLegacy('achats_commander')]
    http_method_names = ['post', 'delete', 'options']

    @extend_schema(request=None, responses={
        201: corps('PropositionEcarteeServie', **_ECART),
        403: detail_reponse(), 404: detail_reponse(), 409: detail_reponse()})
    def post(self, request, produit_id):
        return self._avec_idempotence(
            request, lambda: Response(propositions.ecarter(
                company=request.user.company, user=request.user, produit_id=produit_id),
                status=status.HTTP_201_CREATED),
            suffixe=str(produit_id))

    @extend_schema(request=None, responses={204: None, 403: detail_reponse(), 404: detail_reponse()})
    def delete(self, request, produit_id):
        propositions.defaire(company=request.user.company, produit_id=produit_id)
        return Response(status=status.HTTP_204_NO_CONTENT)
