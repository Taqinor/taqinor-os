"""NTMOB21 — Météo terrain pour « Ma journée ».

Expose en LECTURE la prévision du jour au point GPS demandé, pour afficher une
alerte simple (« Pluie prévue cet après-midi ») sur l'écran terrain et aider un
technicien à replanifier une pose de panneaux. Purement informatif, JAMAIS
bloquant : toute panne réseau/API renvoie ``disponible: false`` et un message
de repli — jamais une erreur 5xx.

Source : Open-Meteo (https://open-meteo.com), gratuite et SANS clé — DÉJÀ
intégrée dans ce dépôt (``apps.installations.weather``, XFSM21/PUB79) : aucune
nouvelle dépendance externe n'est introduite ici, on ajoute seulement le cache
serveur d'une heure par (latitude, longitude, jour) demandé par NTMOB21.
"""
import math
from datetime import date

from django.core.cache import cache
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    OpenApiParameter, extend_schema, inline_serializer,
)
from rest_framework import serializers as drf_serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from authentication.permissions import IsAnyRole

from .permissions import LectureDeLEtatSeulement  # ACHT1427 — route du module fermée au lecteur de l'état

from . import weather

# Une heure, comme demandé : la météo du jour ne bouge pas assez vite pour
# justifier un appel externe par ouverture d'écran (et le service est gratuit
# mais poli — on ne le martèle pas).
CACHE_TTL_S = 3600
# Arrondi des coordonnées pour la clé de cache : ~1 km, largement suffisant
# pour une alerte « pluie sur le chantier » et évite une clé par mètre parcouru.
COORD_PRECISION = 2


def _float_fini(valeur):
    """ENF12 (semgrep nan-injection) — ``float`` FINI ou ``ValueError``.

    ``float('nan')`` / ``float('inf')`` passaient tels quels (clé de cache,
    appel d'API externe, comparaisons toujours fausses)."""
    nombre = float(valeur)
    if not math.isfinite(nombre):
        raise ValueError('valeur non finie')
    return nombre


def _coordonnee(request, nom):
    """ERR-ENF11-FUZZ-INSTALLATIONS — coordonnée ABSENTE → ``None`` (position
    inconnue, réponse de repli) ; PRÉSENTE mais illisible (``null``, vide,
    ``nan``) → 400 nommant le paramètre, comme le schéma ``number`` le dit."""
    brut = request.query_params.get(nom)
    if brut is None:
        return None
    try:
        return _float_fini(brut)
    except ValueError:
        raise ValidationError({nom: ['Nombre attendu.']})


def _cle_cache(lat, lon, jour):
    return (f"ntmob21:meteo:{round(lat, COORD_PRECISION)}:"
            f"{round(lon, COORD_PRECISION)}:{jour.isoformat()}")


def _message(forecast):
    """Phrase courte en français, ou None si rien à signaler."""
    if not forecast:
        return None
    pluie = forecast.get('precipitation_mm')
    vent = forecast.get('windgusts_kmh')
    causes = weather.causes_du_risque(forecast) or []   # ACHT1901 — seuils uniques
    if 'pluie' in causes:
        return f"Pluie prévue aujourd'hui ({pluie:g} mm) — pose à replanifier ?"
    if 'vent' in causes:
        return f"Vent fort prévu aujourd'hui (rafales {vent:g} km/h)."
    return None


# Forme DÉCLARÉE (pas devinée) — cf. `check_openapi_schema`.
@extend_schema(parameters=[
    OpenApiParameter('lat', OpenApiTypes.FLOAT, required=False,
                     description='Latitude du point (degrés décimaux).'),
    OpenApiParameter('lon', OpenApiTypes.FLOAT, required=False,
                     description='Longitude du point (degrés décimaux).'),
], responses=inline_serializer('MeteoTerrainReponse', {
    'disponible': drf_serializers.BooleanField(),
    'message': drf_serializers.CharField(required=False, allow_null=True),
    'precipitation_mm': drf_serializers.FloatField(required=False, allow_null=True),
    'windgusts_kmh': drf_serializers.FloatField(required=False, allow_null=True),
}))
@api_view(['GET'])
@permission_classes([IsAnyRole, LectureDeLEtatSeulement])
def meteo_terrain(request):
    """``GET installations/meteo/?lat=&lon=`` — prévision du jour au point.

    Réponse : ``{disponible, message, precipitation_mm, windgusts_kmh}``.
    ``disponible: false`` (+ ``message`` de repli) si les coordonnées sont
    absentes/invalides ou si l'API externe ne répond pas."""
    lat, lon = _coordonnee(request, 'lat'), _coordonnee(request, 'lon')
    if lat is None or lon is None:
        return Response({
            'disponible': False,
            'message': 'Météo indisponible (position inconnue).',
        })

    jour = date.today()
    cle = _cle_cache(lat, lon, jour)
    charge = cache.get(cle)
    if charge is None:
        forecast = weather.fetch_forecast(lat, lon, jour)
        charge = {
            'disponible': bool(forecast),
            'message': _message(forecast) if forecast
            else 'Météo indisponible pour le moment.',
            'precipitation_mm': (forecast or {}).get('precipitation_mm'),
            'windgusts_kmh': (forecast or {}).get('windgusts_kmh'),
        }
        # On met AUSSI en cache l'indisponibilité, mais brièvement : inutile de
        # retenter l'API à chaque rendu d'écran quand elle est en panne.
        cache.set(cle, charge, CACHE_TTL_S if charge['disponible'] else 300)
    return Response(charge)
