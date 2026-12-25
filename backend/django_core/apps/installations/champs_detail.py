"""Champs en lecture seule partagés par les sérialiseurs du module.

``ComplementDetail`` : complément du DÉTAIL d'un chantier — sa valeur est la clé
de même nom de ``entete_chantier.complements_detail``, calculée une fois par
fiche (``InstallationSerializer._complements``). Une méthode par clé n'est plus
nécessaire.

``PeutSupprimerTexteLu`` : le droit d'effacer la ligne qui porte un texte libre ;
``PeutSupprimerSerie`` : celui d'effacer un relevé de n° de série.

``SonDuMemo``, ``SonReserve`` : l'adresse du son d'un mémo vocal, ou le fait
qu'il est réservé au bureau ; ``SonDuMemoSerializer`` porte les deux."""
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers


@extend_schema_field(serializers.DictField())
class ComplementDetail(serializers.SerializerMethodField):
    def to_representation(self, instance):
        return self.parent._complements(instance)[self.field_name]


@extend_schema_field(serializers.BooleanField())
class PeutSupprimerTexteLu(serializers.ReadOnlyField):
    """P48-01 — qui peut modifier le texte ``champ`` peut supprimer sa ligne :
    la règle même du serveur (``core.texte_libre.reserve``), servie à l'écran.
    À poser sur un sérialiseur ``SansMontantMixin`` (il connaît le lecteur)."""

    def __init__(self, champ, **kwargs):
        self.champ = champ
        super().__init__(source='*', **kwargs)

    def to_representation(self, objet):
        from core import texte_libre
        return not texte_libre.reserve(objet, self.champ, self.parent._lecteur())


@extend_schema_field(serializers.BooleanField())
class PeutSupprimerSerie(serializers.ReadOnlyField):
    """Le verdict de la route ``supprimer-serial`` elle-même, servi à l'écran
    (``views.intervention_liens.serie_supprimable``)."""

    def __init__(self, **kwargs):
        super().__init__(source='*', **kwargs)

    def to_representation(self, serie):
        from .views.intervention_liens import serie_supprimable
        return serie_supprimable(serie, self.context)


@extend_schema_field(serializers.CharField(allow_null=True))
class SonDuMemo(serializers.ReadOnlyField):
    """P49-01 — l'adresse du son, servie à qui a le droit de l'entendre
    (``url_son_memo``) ; ``null`` sinon."""

    def __init__(self, **kwargs):
        super().__init__(source='*', **kwargs)

    def to_representation(self, memo):
        from .field_services import url_son_memo
        return url_son_memo(memo, self.parent._lecteur())


@extend_schema_field(serializers.BooleanField())
class SonReserve(serializers.ReadOnlyField):
    """Le mémo a un son que ce lecteur n'entend pas (``son_reserve``) : l'écran
    le dit, au lieu d'un lecteur mort."""

    def __init__(self, **kwargs):
        super().__init__(source='*', **kwargs)

    def to_representation(self, memo):
        from .field_services import son_reserve
        return son_reserve(memo, self.parent._lecteur())


class SonDuMemoSerializer(serializers.Serializer):
    """Les deux champs du son, à poser devant ``SansMontantMixin``."""
    audio_url = SonDuMemo()
    audio_reserve = SonReserve()


class SortiesPrevuesSerializer(serializers.Serializer):
    """``sorties_prevues`` d'une réconciliation : ce que la valider sortira du
    stock (``field_capture.sorties_prevues``), lu par la confirmation."""
    sorties_prevues = serializers.SerializerMethodField()

    @extend_schema_field(serializers.ListField(child=serializers.DictField()))
    def get_sorties_prevues(self, obj):
        from .field_capture import sorties_prevues
        return sorties_prevues(obj)
