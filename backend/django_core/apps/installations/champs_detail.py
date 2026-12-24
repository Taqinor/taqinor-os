"""Champs en lecture seule partagés par les sérialiseurs du module.

``ComplementDetail`` : complément du DÉTAIL d'un chantier — sa valeur est la clé
de même nom de ``entete_chantier.complements_detail``, calculée une fois par
fiche (``InstallationSerializer._complements``). Une méthode par clé n'est plus
nécessaire.

``PeutSupprimerTexteLu`` : le droit d'effacer la ligne qui porte un texte libre.

``SonDuMemo`` : l'adresse du son d'un mémo vocal."""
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


@extend_schema_field(serializers.CharField(allow_null=True))
class SonDuMemo(serializers.ReadOnlyField):
    """P49-01 — l'adresse du son, servie à qui lit le mémo (``url_son_memo``)."""

    def __init__(self, **kwargs):
        super().__init__(source='*', **kwargs)

    def to_representation(self, memo):
        from .field_services import url_son_memo
        return url_son_memo(memo)
