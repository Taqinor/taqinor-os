"""Lot 7 — les formes de la liste des devis par onglets : champs ajoutés à la
ligne légère, réponse de ``GET devis/onglets/``, corps et réponse de
``POST devis/ranger-brouillons/``. Contrats : ``contract_samples/
devis_onglets.json`` et ``devis_ranger_brouillons.json``."""
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from core.champs_stricts import BooleenStrict, EntierStrict

from .selectors_onglets_devis import ONGLETS, drapeaux_de_la_ligne

#: Un lot : la plus grande page cochée, et de la marge.
BROUILLONS_PAR_LOT = 500
_PK_MAX = 9223372036854775807


class ChampsOngletsMixin(serializers.Serializer):
    """Ce que la ligne de liste dit en plus ; les drapeaux viennent des mêmes
    prédicats que les onglets, annotés avec la page."""

    ville = serializers.SerializerMethodField()
    date_modification = serializers.DateTimeField(source='updated_at', read_only=True)
    vieux_brouillon = serializers.SerializerMethodField()
    range_le = serializers.SerializerMethodField()
    corrige_non_relu = serializers.SerializerMethodField()
    a_facturer = serializers.SerializerMethodField()
    expire_bientot = serializers.SerializerMethodField()

    def get_ville(self, obj) -> str:
        from apps.crm.selectors import ville_effective
        return ville_effective(obj.lead)

    def get_vieux_brouillon(self, obj) -> bool:
        return drapeaux_de_la_ligne(obj)['vieux_brouillon']

    @extend_schema_field(serializers.DateTimeField(allow_null=True))
    def get_range_le(self, obj):
        if obj.range_le is None or not drapeaux_de_la_ligne(obj)['brouillon_range']:
            return None  # jamais rangé, ou retouché depuis : revenu dans la liste
        return serializers.DateTimeField().to_representation(obj.range_le)

    def get_corrige_non_relu(self, obj) -> bool:
        return drapeaux_de_la_ligne(obj)['corrige_non_relu']

    def get_a_facturer(self, obj) -> bool:
        return drapeaux_de_la_ligne(obj)['a_facturer']

    def get_expire_bientot(self, obj) -> bool:
        return drapeaux_de_la_ligne(obj)['expire_bientot']


class DevisOngletSerializer(serializers.Serializer):
    cle = serializers.ChoiceField(choices=('tous', *ONGLETS))
    nombre = serializers.IntegerField()


class DevisOngletsVueSerializer(serializers.Serializer):
    nombre = serializers.IntegerField()
    total_ttc = serializers.FloatField()
    totaux_a_jour = serializers.BooleanField()
    totaux_en_attente = serializers.IntegerField()


class DevisOngletsClientSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    nom = serializers.CharField()


class DevisOngletsSerializer(serializers.Serializer):
    onglets = DevisOngletSerializer(many=True)
    vue = DevisOngletsVueSerializer()
    vieux_brouillons = serializers.IntegerField()
    brouillons_ranges = serializers.IntegerField()
    corriges_non_relus = serializers.IntegerField()
    client = DevisOngletsClientSerializer(allow_null=True)


class DevisRangerBrouillonsCorpsSerializer(serializers.Serializer):
    ids = serializers.ListField(
        child=EntierStrict(min_value=1, max_value=_PK_MAX),
        min_length=1, max_length=BROUILLONS_PAR_LOT)
    ranger = BooleenStrict()


class DevisRangementIgnoreSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    reference = serializers.CharField(allow_blank=True)
    raison = serializers.CharField()


class DevisRangerBrouillonsSerializer(serializers.Serializer):
    ranges = serializers.IntegerField()
    ids = serializers.ListField(child=serializers.IntegerField())
    ignores = DevisRangementIgnoreSerializer(many=True)
