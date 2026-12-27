"""Numéros de série : les noms lisibles en plus de la forme d'aujourd'hui."""
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from .selectors_promesses import _nom_du_client
from .serializers import SerieEntrepotSerializer


class SerieNommeeSerializer(SerieEntrepotSerializer):
    """``installation_nom`` (client, sinon référence) et ``emplacement_nom``.
    La vue charge les relations : aucune requête par ligne. Un chantier que le
    lecteur ne lit pas (``chantier_lu`` faux, posé par la vue) est rendu nul :
    ni son nom ni son numéro."""
    installation_nom = serializers.SerializerMethodField()
    emplacement_nom = serializers.CharField(
        source='emplacement.nom', read_only=True, default=None, allow_null=True)

    class Meta(SerieEntrepotSerializer.Meta):
        fields = [
            nom
            for champ in SerieEntrepotSerializer.Meta.fields
            for nom in ([champ, f'{champ}_nom']
                        if champ in ('emplacement', 'installation') else [champ])
        ]

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_installation_nom(self, serie):
        chantier = serie.installation
        if chantier is None:
            return None
        return _nom_du_client(chantier) or chantier.reference

    def to_representation(self, serie):
        servie = super().to_representation(serie)
        if not getattr(serie, 'chantier_lu', True):
            servie.update(installation=None, installation_nom=None)
        return servie
