"""L5 Reporting — formes publiées du « regard du matin » et de « Mes chiffres »
(``contract_samples/regard_matin.json``, ``mes_chiffres.json``)."""
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, inline_serializer
from rest_framework import serializers as s

from .chiffres_periode import COMPARAISONS
from .query_params import DATE_OU_VIDE


def montant(**options):
    """Montant en texte décimal, MAD."""
    return s.DecimalField(max_digits=16, decimal_places=2, **options)


def resume_schema(nom, **options):
    return inline_serializer(nom, {
        'nombre': s.IntegerField(), 'montant': montant(allow_null=True),
    }, **options)


def periode_schema(nom, **options):
    return inline_serializer(
        nom, {'du': s.DateField(), 'au': s.DateField()}, **options)


def absents_schema(nom):
    return inline_serializer(
        nom, {'cle': s.CharField(), 'motif': s.CharField()}, many=True)


PARAMS_PERIODE = [
    OpenApiParameter('du', DATE_OU_VIDE, required=False,
                     description='Début (AAAA-MM-JJ), défaut : 1er du mois.'),
    OpenApiParameter('au', DATE_OU_VIDE, required=False,
                     description="Fin (AAAA-MM-JJ), défaut : aujourd'hui."),
    OpenApiParameter('comparer', OpenApiTypes.STR, required=False,
                     enum=list(COMPARAISONS), default='avant'),
]

ERREURS = {400: OpenApiTypes.OBJECT, 403: OpenApiTypes.OBJECT,
           409: OpenApiTypes.OBJECT}

DETAIL = inline_serializer('ChiffreDetail', {
    'chiffre': s.CharField(),
    'base': s.CharField(allow_null=True),
    'nombre': s.IntegerField(),
    'montant': montant(allow_null=True),
    'coupe': s.IntegerField(allow_null=True),
    'lignes': inline_serializer('ChiffreDetailLigne', {
        'id': s.IntegerField(), 'type': s.CharField(),
        'reference': s.CharField(), 'client': s.CharField(),
        'date': s.DateField(allow_null=True),
        'montant': montant(allow_null=True),
        'lien_id': s.IntegerField(allow_null=True),
    }, many=True),
})
