"""« À vérifier » (L5 Stock, D10 et D12) : ce qui est passé quand même, et son règlement.

Contrat : ``contract_samples/points_a_verifier.json``. Aucun prix.

Droits : lire, qui ouvre le stock (un technicien à portée restreinte ne lit que
ses points) ; régler, qui gère le magasin.
"""
from django.http import Http404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from authentication.permissions import HasPermissionOrLegacy, LectureDuModule
from core.champs_stricts import ChaineStricte, drapeau_ou_400
from core.idempotency import IdempotentCreateMixin
from core.pagination import StandardPagination

from .. import services_a_verifier
from ..droits_magasin import GERER_LE_MAGASIN
from ..models import PointAVerifier
from ..openapi_helpers import P, corps, detail_reponse
from ..utils.params import choix_ou_400

DECISIONS = ('garder', 'rendre')


class PointPersonne(serializers.Serializer):
    id = serializers.IntegerField()
    nom = serializers.CharField(allow_null=True)


class PointAVerifierReponse(serializers.Serializer):
    """Déclaration d'un point ; la forme est construite par ``points_servis``."""

    id = serializers.IntegerField()
    type = serializers.ChoiceField(choices=PointAVerifier.Type.values)
    message = serializers.CharField()
    produit = corps('StockPointProduit', id=serializers.IntegerField(), nom=serializers.CharField(),
                    nom_court=serializers.CharField(),
                    sku=serializers.CharField(allow_null=True))
    quantite = serializers.IntegerField()
    emplacement = corps('StockPointLieu', id=serializers.IntegerField(), nom=serializers.CharField(),
                        est_camionnette=serializers.BooleanField())
    installation = corps(
        'StockPointChantier', id=serializers.IntegerField(), reference=serializers.CharField(),
        nom=serializers.CharField(), ville=serializers.CharField(allow_null=True),
        date_pose=serializers.DateField(allow_null=True))
    geste_id = serializers.IntegerField(allow_null=True)
    mouvement_id = serializers.IntegerField(allow_null=True)
    reception_id = serializers.IntegerField(allow_null=True)
    par = PointPersonne()
    cree_le = serializers.DateTimeField()
    ouvert = serializers.BooleanField()
    regle_par = PointPersonne()
    regle_le = serializers.DateTimeField(allow_null=True)
    note_reglement = serializers.CharField(allow_blank=True)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for cle in ('emplacement', 'installation', 'par', 'regle_par'):
            self.fields[cle].allow_null = True


class ReglerPointCorps(serializers.Serializer):
    note = ChaineStricte(required=False, allow_blank=True, max_length=300, default='')
    decision = serializers.ChoiceField(choices=DECISIONS, required=False, allow_null=True, default=None)


_PAGE = corps('StockPointsAVerifierPage', count=serializers.IntegerField(),
              next=serializers.URLField(allow_null=True), previous=serializers.URLField(allow_null=True),
              results=PointAVerifierReponse(many=True))


# headless: écran du Stock L5 construit dans la PR des écrans (ASTK310 à 327)
class PointsAVerifierView(APIView):
    """``GET stock/a-verifier/`` : les points, ouverts d'abord."""

    permission_classes = [LectureDuModule]
    permission_module = 'stock'
    http_method_names = ['get', 'head', 'options']

    @extend_schema(
        parameters=[P('ouvert', enum=['1'], desc='1 : seulement ce qui reste à régler'),
                    P('type', enum=PointAVerifier.Type.values),
                    P('page', int, mini=1), P('page_size', int)],
        responses={200: _PAGE, 400: detail_reponse(), 404: detail_reponse()})
    def get(self, request):
        points = services_a_verifier.points_visibles(request.user)
        if drapeau_ou_400(request.query_params.get('ouvert'), 'ouvert'):
            points = points.filter(regle_le__isnull=True)
        type_voulu = choix_ou_400(request.query_params.get('type'), 'type', PointAVerifier.Type.values)
        if type_voulu:
            points = points.filter(type=type_voulu)
        pagination = StandardPagination()
        page = pagination.paginate_queryset(points, request, view=self)
        return pagination.get_paginated_response(services_a_verifier.points_servis(page))


class ReglerPointView(IdempotentCreateMixin, APIView):
    """``POST stock/a-verifier/<id>/regler/`` : vu et réglé, une seule fois."""

    permission_classes = [HasPermissionOrLegacy(GERER_LE_MAGASIN)]
    permission_module = 'stock'
    http_method_names = ['post', 'options']

    @extend_schema(request=ReglerPointCorps, responses={
        200: PointAVerifierReponse, 400: detail_reponse(), 404: detail_reponse(), 409: detail_reponse()})
    def post(self, request, pk):
        return self._avec_idempotence(request, lambda: self._regler(request, pk), suffixe=str(pk))

    def _regler(self, request, pk):
        saisie = ReglerPointCorps(data=request.data)
        saisie.is_valid(raise_exception=True)
        point = services_a_verifier.regler_point(
            company=request.user.company, pk=pk, user=request.user, **saisie.validated_data)
        if point is None:
            raise Http404
        return Response(services_a_verifier.points_servis([point])[0])
