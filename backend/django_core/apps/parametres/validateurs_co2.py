"""D-ACAL-374 — LA validation du facteur d'émission du réseau, quel que soit le
chemin d'écriture (``PATCH /parametres/update/``, import de configuration,
réglage du calepinage). Valeurs en unité du modèle : g de CO₂ par kWh."""
from __future__ import annotations

from decimal import Decimal

from django.utils import timezone

#: Bornes de PLAUSIBILITÉ (un refus, jamais une valeur proposée).
MINI_G = Decimal('10')
MAXI_G = Decimal('2000')

CHAMPS = ('facteur_co2_reseau_g_kwh', 'facteur_co2_reseau_date',
          'facteur_co2_reseau_source')

HORS_BORNES = ('Le facteur d’émission doit être compris entre 10 et 2000 g de '
               'CO₂ par kWh, soit 0,01 à 2 kg.')
DATE_FUTURE = 'La date de la valeur ne peut pas être dans le futur.'
SOURCE_MANQUANTE = 'Indiquez la source de la valeur.'


def refus_facteur_co2(g_kwh, date, source) -> dict:
    """``{champ du modèle: message}`` — vide quand la saisie est acceptable."""
    refus = {}
    if g_kwh is not None:
        if not MINI_G <= g_kwh <= MAXI_G:
            refus['facteur_co2_reseau_g_kwh'] = HORS_BORNES
        if not str(source or '').strip():
            refus['facteur_co2_reseau_source'] = SOURCE_MANQUANTE
    if date is not None and date > timezone.localdate():
        refus['facteur_co2_reseau_date'] = DATE_FUTURE
    return refus
