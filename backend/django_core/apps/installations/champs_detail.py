"""Champ des compléments du DÉTAIL d'un chantier : sa valeur est la clé de même
nom de ``entete_chantier.complements_detail``, calculée une fois par fiche
(``InstallationSerializer._complements``). Une méthode par clé n'est plus
nécessaire."""
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers


@extend_schema_field(serializers.DictField())
class ComplementDetail(serializers.SerializerMethodField):
    def to_representation(self, instance):
        return self.parent._complements(instance)[self.field_name]
