"""D-ACAL-374 — le facteur d'émission du réseau, saisissable avec les réglages
du calepinage.

``GET``/``PUT /api/django/calepinage/parametres/facteur-co2/`` (contrat
``contract_samples/calepinage_facteur_co2.json``). La valeur VIT sur le profil
société (``apps.parametres``) : lue par son sélecteur, écrite par son service.
Aucun défaut : les champs restent vides tant que personne ne les a saisis.
Écrire exige le même droit que les autres réglages de la société.
"""
from __future__ import annotations

from decimal import Decimal

from django.utils import timezone
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.parametres.selectors import facteur_co2_reseau_saisi
from apps.parametres.services import enregistrer_facteur_co2
from core.parseurs import PARSEURS_JSON
from core.permissions import ScopedPermission

from ..permissions import CAL_GERER, CAL_VOIR, exiger_droit_reglages_societe
from ..serializers import _SchemaCorpsObligatoire

__all__ = ['FacteurCo2View']

#: Bornes de PLAUSIBILITÉ en kg CO₂ par kWh (un refus, jamais une valeur
#: proposée) : au-dessus, la saisie est presque sûrement en grammes.
MINI_KG = Decimal('0.01')
MAXI_KG = Decimal('2')

_HORS_BORNES = ('Le facteur se saisit en kg de CO₂ par kWh, entre 0,01 et 2 '
                '(une valeur en grammes se divise par 1000).')
_ILLISIBLE = 'Saisissez un nombre, avec au plus 5 décimales.'
_MANQUE = {
    'valeur_kg_kwh': 'Indiquez la valeur du facteur (kg CO₂ par kWh).',
    'date': 'Indiquez la date de la valeur.',
    'source': 'Indiquez la source de la valeur.',
}


class FacteurCo2Serializer(serializers.Serializer):
    """Les trois vont ensemble : tous renseignés, ou tous vides (retrait)."""

    valeur_kg_kwh = serializers.DecimalField(
        max_digits=8, decimal_places=5, allow_null=True,
        min_value=MINI_KG, max_value=MAXI_KG,
        error_messages={
            'invalid': _ILLISIBLE, 'max_digits': _HORS_BORNES,
            'max_whole_digits': _HORS_BORNES,
            'max_decimal_places': _ILLISIBLE,
            'min_value': _HORS_BORNES, 'max_value': _HORS_BORNES})
    date = serializers.DateField(
        allow_null=True,
        error_messages={'invalid': 'Saisissez une date (jour, mois, année).'})
    source = serializers.CharField(
        max_length=200, allow_blank=True,
        error_messages={'max_length': 'La source tient en 200 caractères.'})

    def validate_date(self, valeur):
        if valeur and valeur > timezone.localdate():
            raise serializers.ValidationError(
                'La date de la valeur ne peut pas être dans le futur.')
        return valeur

    def validate(self, donnees):
        vides = [champ for champ in _MANQUE
                 if donnees.get(champ) in (None, '')]
        if vides and len(vides) < len(_MANQUE):
            raise serializers.ValidationError(
                {champ: [_MANQUE[champ]] for champ in vides})
        return donnees


_FORME = inline_serializer('CalepinageFacteurCo2', dict(
    valeur_kg_kwh=serializers.CharField(allow_null=True),
    date=serializers.DateField(allow_null=True),
    source=serializers.CharField(allow_blank=True),
    complet=serializers.BooleanField(),
))


def _reponse(company):
    saisi = facteur_co2_reseau_saisi(company)
    g_kwh, date = saisi['g_kwh'], saisi['date']
    source = saisi['source'].strip()
    return {
        'valeur_kg_kwh': (format((g_kwh / Decimal('1000')).normalize(), 'f')
                          if g_kwh is not None else None),
        'date': date.isoformat() if date else None,
        'source': source,
        'complet': bool(g_kwh and date and source),
    }


class FacteurCo2View(APIView):
    """Le facteur d'émission de la société de l'appelant."""

    parser_classes = PARSEURS_JSON
    permission_classes = [ScopedPermission]
    read_permission = CAL_VOIR
    write_permission = CAL_GERER
    schema = _SchemaCorpsObligatoire()

    @extend_schema(responses={200: _FORME})
    def get(self, request, *args, **kwargs):
        return Response(_reponse(getattr(request.user, 'company', None)))

    @extend_schema(request=FacteurCo2Serializer, responses={200: _FORME})
    def put(self, request, *args, **kwargs):
        exiger_droit_reglages_societe(request.user)  # D-ACAL-104
        company = getattr(request.user, 'company', None)
        if company is None:
            raise PermissionDenied('Aucune société.')
        saisie = FacteurCo2Serializer(data=request.data)
        saisie.is_valid(raise_exception=True)
        kg_kwh = saisie.validated_data['valeur_kg_kwh']
        enregistrer_facteur_co2(
            company, user=request.user,
            g_kwh=(None if kg_kwh is None
                   else (kg_kwh * 1000).quantize(Decimal('0.01'))),
            date=saisie.validated_data['date'],
            source=saisie.validated_data['source'])
        return Response(_reponse(company))
