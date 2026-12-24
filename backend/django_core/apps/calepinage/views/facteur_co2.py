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

from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.parametres.selectors import facteur_co2_reseau_saisi
from apps.parametres.services import enregistrer_facteur_co2
from apps.parametres.validateurs_co2 import (
    DATE_FUTURE, MAXI_G, MINI_G, SOURCE_MANQUANTE, refus_facteur_co2,
)
from core.champs_stricts import ChaineStricte
from core.parseurs import PARSEURS_JSON
from core.permissions import ScopedPermission

from ..permissions import CAL_GERER, CAL_VOIR, exiger_droit_reglages_societe
from ..serializers import _SchemaCorpsObligatoire

__all__ = ['FacteurCo2View']

#: Les bornes de ``apps.parametres``, en kg CO₂ par kWh (publiées au schéma) :
#: au-dessus, la saisie est presque sûrement en grammes.
MINI_KG = MINI_G / 1000
MAXI_KG = MAXI_G / 1000

_HORS_BORNES = ('Le facteur se saisit en kg de CO₂ par kWh, entre 0,01 et 2 '
                '(une valeur en grammes se divise par 1000).')
_ILLISIBLE = 'Saisissez un nombre, avec au plus 5 décimales.'
_MANQUE = {
    'valeur_kg_kwh': 'Indiquez la valeur du facteur (kg CO₂ par kWh).',
    'date': 'Indiquez la date de la valeur.',
    'source': SOURCE_MANQUANTE,
}
#: Champ du profil société → champ de cette route, et son message ici.
_CHAMP = {
    'facteur_co2_reseau_g_kwh': ('valeur_kg_kwh', _HORS_BORNES),
    'facteur_co2_reseau_date': ('date', DATE_FUTURE),
    'facteur_co2_reseau_source': ('source', SOURCE_MANQUANTE),
}


#: Les chaînes décimales acceptées (0,01 à 2, au plus 5 décimales), telles
#: que le schéma les publie : un « minimum » OpenAPI ne borne pas une chaîne.
_MOTIF_KG = (r'^(0\.([1-9][0-9]{0,4}|0[1-9][0-9]{0,3})'
             r'|1(\.[0-9]{1,5})?|2(\.0{1,5})?)$')
_SOURCE = {'type': 'string', 'maxLength': 200}
_VIDE = {'type': 'string', 'nullable': True, 'enum': [None]}


def _trois(valeur, date, source):
    return {'type': 'object',
            'required': ['valeur_kg_kwh', 'date', 'source'],
            'properties': {'valeur_kg_kwh': valeur, 'date': date,
                           'source': source}}


#: Le corps du ``PUT`` tel que la validation l'exige : les trois renseignés, ou
#: les trois vides. La date future reste refusée par le serveur seul (OpenAPI
#: ne sait pas dire « pas après aujourd'hui »).
_CORPS = {'oneOf': [
    _trois({'type': 'string', 'pattern': _MOTIF_KG},
           {'type': 'string', 'format': 'date'},
           dict(_SOURCE, pattern=r'^[^\u0000]*[^\s\u0000][^\u0000]*$')),
    _trois(_VIDE, _VIDE, dict(_SOURCE, pattern=r'^\s*$')),
]}


class _KgEnChaine(serializers.DecimalField):
    """La valeur voyage en CHAÎNE décimale (contrat) : un nombre JSON est
    refusé, comme le schéma le dit."""

    def to_internal_value(self, data):
        if not isinstance(data, str):
            self.fail('invalid')
        return super().to_internal_value(data)


class FacteurCo2Serializer(serializers.Serializer):
    """Les trois vont ensemble : tous renseignés, ou tous vides (retrait)."""

    valeur_kg_kwh = _KgEnChaine(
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
    source = ChaineStricte(
        max_length=200, allow_blank=True,
        error_messages={
            'invalid': 'Saisissez la source en texte.',
            'max_length': 'La source tient en 200 caractères.'})

    def validate(self, donnees):
        kg = donnees.get('valeur_kg_kwh')
        refus = {
            _CHAMP[champ][0]: [_CHAMP[champ][1]]
            for champ in refus_facteur_co2(
                None if kg is None else kg * 1000,
                donnees.get('date'), donnees.get('source'))}
        vides = [champ for champ in _MANQUE
                 if donnees.get(champ) in (None, '')]
        if len(vides) < len(_MANQUE):
            refus.update({champ: [_MANQUE[champ]] for champ in vides})
        if refus:
            raise serializers.ValidationError(refus)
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

    @extend_schema(request={'application/json': _CORPS},
                   responses={200: _FORME})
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
