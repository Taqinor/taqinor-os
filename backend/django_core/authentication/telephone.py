"""Le numéro de téléphone d'un compte : une seule règle de saisie.

Le Directeur le saisit sur le compte, l'employé dans « Mes préférences ». Les
séparateurs de lecture sont retirés ; rien n'est ajouté ni deviné (aucun
indicatif inventé)."""
import re

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers
from rest_framework.fields import empty

from core.champs_stricts import ChaineStricte

_SEPARATEURS = re.compile(r'[\s().-]')
_NUMERO = re.compile(r'\+?\d{8,14}')
# Ce que la saisie accepte, publié au schéma : exactement la règle ci-dessus.
MOTIF_SAISIE = r'^([\s().-]*\+?([\s().-]*\d){8,14}[\s().-]*)?$'
TELEPHONE_INVALIDE = (
    'Numéro de téléphone invalide : saisissez seulement des chiffres, avec ou '
    'sans indicatif, par exemple 06 12 34 56 78 ou +212 6 12 34 56 78.')


@extend_schema_field(
    {'type': 'string', 'nullable': True, 'pattern': MOTIF_SAISIE})
class TelephoneChamp(ChaineStricte):
    """Numéro nettoyé ; vide ou ``null`` efface (``None`` en base)."""

    def __init__(self, **kwargs):
        kwargs.setdefault('allow_blank', True)
        kwargs.setdefault('allow_null', True)
        super().__init__(**kwargs)

    def run_validation(self, data=empty):
        return super().run_validation(data) or None

    def to_internal_value(self, data):
        numero = _SEPARATEURS.sub('', super().to_internal_value(data))
        if numero and not _NUMERO.fullmatch(numero):
            raise serializers.ValidationError(TELEPHONE_INVALIDE)
        return numero


class TelephoneRequete(serializers.Serializer):
    phone_number = TelephoneChamp()


SCHEMA_PATCH_TELEPHONE = {'application/json': {
    'type': 'object', 'required': ['phone_number'],
    'properties': {'phone_number': {
        'type': 'string', 'nullable': True, 'pattern': MOTIF_SAISIE}}}}
