"""``GET /api/django/stock/aujourdhui/`` : l'écran « Aujourd'hui » (L5 Stock)."""
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.generics import GenericAPIView
from rest_framework.response import Response

from authentication.permissions import LectureDuModule

from ..openapi_helpers import corps
from ..selectors_aujourdhui import aujourdhui


def _objet():
    return serializers.DictField(allow_null=True)


def _liste():
    return serializers.ListField(child=serializers.DictField(), allow_null=True)


_REPONSE = corps(
    'StockAujourdhui', genere_le=serializers.CharField(), droits=serializers.DictField(),
    comptage_initial=_objet(), en_retard=_liste(), livraisons=_liste(), a_charger=_liste(),
    a_rendre=_liste(), a_commander=_objet(), comptages=_liste(), a_verifier=_objet(),
    demandes=_liste(), sans_chargement=_liste(),
    sections_en_erreur=serializers.ListField(child=serializers.CharField()))


class AujourdhuiStockView(GenericAPIView):
    """Une section interdite au compte vaut ``null``. Aucun prix."""

    permission_classes = [LectureDuModule]
    permission_module = 'stock'

    @extend_schema(request=None, responses=_REPONSE)
    def get(self, request):
        return Response(aujourdhui(request.user))
