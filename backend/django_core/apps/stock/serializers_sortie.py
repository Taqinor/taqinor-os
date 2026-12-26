"""Saisir une sortie de stock pour un chantier, depuis un lieu (L5 Stock, D9).

Des clés FACULTATIVES de plus que le mouvement d'hier ; sans elles, corps et
réponse sont exactement ceux d'hier. Forme :
``contract_samples/sortie_pour_un_chantier.json``. Aucun prix.
"""
from rest_framework import serializers

from core.champs_stricts import BooleenStrict
from core.serializers import CompanyScopedPrimaryKeyRelatedField

from .erreurs_achats import ConflitEtat
from .models import ContexteMouvement, EmplacementStock, MouvementStock
from .serializers import MouvementStockSerializer
from .services_annulation import mouvement_manuel
from .services_sortie import CLES_DE_SORTIE


def _chantiers():
    return ContexteMouvement._meta.get_field('installation').remote_field.model.objects.all()


class MouvementSaisiSerializer(MouvementStockSerializer):
    """Le corps d'un mouvement saisi, clés de sortie comprises."""

    emplacement_source = CompanyScopedPrimaryKeyRelatedField(
        queryset=EmplacementStock.objects.filter(archived=False), required=False, allow_null=True)
    accepter_depassement = BooleenStrict(required=False)

    class Meta(MouvementStockSerializer.Meta):
        pass

    def get_fields(self):
        return {**super().get_fields(), 'installation': CompanyScopedPrimaryKeyRelatedField(
            queryset=_chantiers(), required=False, allow_null=True)}

    def validate(self, attrs):
        attrs = super().validate(attrs)
        if attrs['type_mouvement'] != MouvementStock.TypeMouvement.SORTIE:
            for cle in ('installation', 'emplacement_source'):
                if attrs.get(cle) is not None:
                    raise ConflitEtat('Seule une sortie part pour un chantier ou d’un lieu.')
        if attrs.get('installation') is not None:
            attrs['reference'] = attrs['installation'].reference
        return attrs

    def to_representation(self, instance):
        """Le mouvement tel qu'hier ; avec une clé de sortie dans le corps, ce
        que la sortie a retenu en plus."""
        rendu = MouvementStockSerializer(instance, context=self.context).data
        if (instance.type_mouvement != MouvementStock.TypeMouvement.SORTIE
                or not any(cle in self.initial_data for cle in CLES_DE_SORTIE)):
            return rendu
        return {**rendu, **_retenu(instance)}


def _retenu(mouvement):
    contexte = mouvement.contexte
    return {'installation': contexte.installation_id, 'emplacement_source': contexte.emplacement_id,
            'annulable': mouvement_manuel(mouvement), 'a_verifier': mouvement.points.exists()}


def sortie_servie(mouvement, context):
    """La forme d'une sortie pour un chantier (``sortie_pour_un_chantier.json``)."""
    return {**MouvementStockSerializer(mouvement, context=context).data, **_retenu(mouvement)}


class MouvementSaisiReponse(MouvementStockSerializer):
    """Déclaration de la réponse : les quatre clés n'y sont que si le corps
    portait une clé de sortie."""

    installation = serializers.IntegerField(required=False, allow_null=True)
    emplacement_source = serializers.IntegerField(required=False, allow_null=True)
    annulable = serializers.BooleanField(required=False)
    a_verifier = serializers.BooleanField(required=False)

    class Meta(MouvementStockSerializer.Meta):
        pass
