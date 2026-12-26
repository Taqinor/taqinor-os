"""ASTK290 — les deux gestes du magasin sur la promesse d'UN article."""
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.stock.droits_magasin import gere_le_magasin
from apps.stock.selectors import valid_produit_ids
from authentication.permissions import IsAnyRole
from core.idempotency import IdempotentCreateMixin

from .. import promesses
from ..models import Installation
from . import _openapi as oa


class GereLeMagasin(BasePermission):
    message = "Libérer ou réserver un article est réservé à qui gère le magasin."

    def has_permission(self, request, view):
        return gere_le_magasin(request.user)


class ReservationSerializer(serializers.Serializer):
    produit = serializers.IntegerField(min_value=1, max_value=oa.ID_MAX)


class LiberationSerializer(ReservationSerializer):
    motif = serializers.CharField(required=False, allow_blank=True, max_length=500)


REPONSE = inline_serializer('PromesseArticle', fields={
    cle: serializers.IntegerField()
    for cle in ('installation_id', 'produit_id', 'quantite', 'promis', 'disponible')
})


class _GesteSurUnArticle(oa.JsonOnlyMixin, IdempotentCreateMixin, APIView):
    permission_classes = [IsAnyRole, GereLeMagasin]

    def _lire(self, request, pk, forme):
        """Le chantier de la société et le corps validé (404 / 400)."""
        company = request.user.company
        chantier = get_object_or_404(Installation, pk=pk, company=company)
        corps = forme(data=request.data)
        corps.is_valid(raise_exception=True)
        if corps.validated_data['produit'] not in valid_produit_ids(
                company, [corps.validated_data['produit']]):
            raise ValidationError({'produit': ['Article inconnu.']})
        return chantier, corps.validated_data

    def _rejouable(self, request, chantier, geste):
        """``Idempotency-Key`` propre au chantier ; un refus (409) n'est pas mémorisé."""
        return self._avec_idempotence(
            request, lambda: Response(geste()), suffixe=str(chantier.pk))


class LibererPromesseView(_GesteSurUnArticle):
    """« Libérer » : la promesse d'un article de ce chantier est levée."""

    @extend_schema(request=LiberationSerializer, responses={200: REPONSE})
    def post(self, request, pk):
        chantier, corps = self._lire(request, pk, LiberationSerializer)
        return self._rejouable(request, chantier, lambda: promesses.liberer(
            chantier, corps['produit'], request.user, corps.get('motif', '')))


class ReserverPromesseView(_GesteSurUnArticle):
    """« Réserver » : ce qui manque de ce seul article est promis au chantier."""

    @extend_schema(request=ReservationSerializer, responses={200: REPONSE})
    def post(self, request, pk):
        chantier, corps = self._lire(request, pk, ReservationSerializer)
        return self._rejouable(request, chantier, lambda: promesses.reserver(
            chantier, corps['produit'], request.user))
