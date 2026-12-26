"""``POST demandes-achat/demander/`` — « Demander au bureau » en un envoi."""
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.roles.permissions import CODE_DROIT_MANQUANT
from apps.stock.droits_magasin import (
    REFUS_HORS_DE_SON_CHANTIER, exiger_son_chantier, gere_le_magasin,
)
from apps.stock.selectors import valid_produit_ids
from authentication.permissions import IsAnyRole, IsResponsableOrAdmin
from core.conflit_etat import ConflitEtat
from core.idempotency import IdempotentCreateMixin

from .. import demande_au_bureau
from ..models import Installation
from . import _openapi as oa

ID_MAX = 2147483647


class LigneDemandeeSerializer(serializers.Serializer):
    produit = serializers.IntegerField(min_value=1, max_value=ID_MAX)
    quantite = serializers.IntegerField(min_value=1, max_value=1_000_000_000)


class DemandeAuBureauSerializer(serializers.Serializer):
    installation = serializers.IntegerField(
        min_value=1, max_value=ID_MAX, required=False, allow_null=True)
    note = serializers.CharField(required=False, allow_blank=True, max_length=2000)
    texte = serializers.CharField(required=False, allow_blank=True, max_length=255)
    lignes = LigneDemandeeSerializer(many=True, required=False)

    def validate(self, attrs):
        if not attrs.get('lignes') and not attrs.get('texte'):
            raise ConflitEtat('Indiquez au moins un article ou écrivez ce qu’il vous faut.')
        return attrs


class _LigneServie(serializers.Serializer):
    produit_id = serializers.IntegerField()
    nom = serializers.CharField()
    quantite = serializers.IntegerField()
    unite = serializers.CharField()


REPONSE = inline_serializer('DemandeAuBureauServie', fields={
    'id': serializers.IntegerField(),
    'installation_id': serializers.IntegerField(allow_null=True),
    'chantier': serializers.CharField(allow_null=True),
    'statut': serializers.CharField(),
    'statut_libelle': serializers.CharField(),
    'cree_le': serializers.DateTimeField(),
    'note': serializers.CharField(allow_blank=True),
    'texte': serializers.CharField(allow_blank=True),
    'lignes': _LigneServie(many=True),
})


class PeutDemander(BasePermission):
    """Qui crée déjà une demande d'achat, et le magasinier (qui gère le magasin
    sans écrire sur les chantiers)."""

    def has_permission(self, request, view):
        return (gere_le_magasin(request.user)
                or IsResponsableOrAdmin().has_permission(request, view))


class DemanderAuBureauView(oa.JsonOnlyMixin, IdempotentCreateMixin, APIView):
    """Créer, remplir et soumettre une demande d'achat en une fois."""
    permission_classes = [IsAnyRole, PeutDemander]

    @extend_schema(request=DemandeAuBureauSerializer, responses={201: REPONSE})
    def post(self, request):
        return self._avec_idempotence(request, lambda: self._demander(request))

    def _chantier(self, user, pk):
        """Le chantier demandé, borné à la société ; obligatoire et « le sien »
        pour qui ne gère pas le magasin."""
        if pk is None:
            if not gere_le_magasin(user):
                raise PermissionDenied(
                    {'detail': REFUS_HORS_DE_SON_CHANTIER, 'code': CODE_DROIT_MANQUANT})
            return None
        chantier = Installation.objects.filter(pk=pk, company=user.company).first()
        if chantier is None:
            raise ValidationError({'installation': ['Chantier inconnu.']})
        exiger_son_chantier(user, chantier)
        return chantier

    def _demander(self, request):
        corps = DemandeAuBureauSerializer(data=request.data)
        corps.is_valid(raise_exception=True)
        donnees = corps.validated_data
        chantier = self._chantier(request.user, donnees.get('installation'))
        lignes = donnees.get('lignes', [])
        ids = {ligne['produit'] for ligne in lignes}
        if ids - valid_produit_ids(request.user.company, ids):
            raise ValidationError({'lignes': ['Article inconnu.']})
        demande = demande_au_bureau.demander(
            request.user, chantier, note=donnees.get('note', ''),
            texte=donnees.get('texte', ''), lignes=lignes)
        return Response(demande_au_bureau.forme(demande), status=status.HTTP_201_CREATED)
