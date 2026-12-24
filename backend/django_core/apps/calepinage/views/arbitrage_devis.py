"""ACAL2178 (D-ACAL-321) — ``ecarts-devis`` (GET) et ``arbitrer-devis`` (POST), rattachés à
``CalepinageViewSet`` (même patron que ``views/pret_a_envoyer.py``). Contrat ``calepinage_ecarts_devis.json``."""
from __future__ import annotations

from drf_spectacular.utils import extend_schema, extend_schema_field, inline_serializer
from rest_framework import serializers, status
from rest_framework.decorators import action
from rest_framework.response import Response

from core.parseurs import PARSEURS_JSON

from ..permissions import PeutGererCalepinage, PeutVoirCalepinage
from ..serializers import corps_obligatoire, corps_objet, forme_du_contrat
from ..services.arbitrage_devis import (
    GARDER_CALEPINAGE, GARDER_DEVIS, LIBELLES, ArbitrageRefuse, arbitrer, ecarts_avec_le_devis, erreur_de_forme,
)
from ..services.devis import lit_les_devis
from ..services.devis_apercu import MOTIF_LECTURE_VENTES
from ..services.electrique import EntreeInvalide
from .calepinages import CalepinageViewSet

_FORME = forme_du_contrat('CalepinageEcartsDevis', 'calepinage_ecarts_devis.json')


@extend_schema(responses=_FORME)
@action(detail=True, methods=['get'], url_path='ecarts-devis',
        permission_classes=[PeutVoirCalepinage])
def ecarts_devis(self, request, pk=None):
    """Ce qui diffère entre le devis en brouillon et le calepinage. Lecture pure, aucun prix."""
    return Response(ecarts_avec_le_devis(self.get_object(), request.user))


_COTE = {'type': 'string', 'enum': [GARDER_DEVIS, GARDER_CALEPINAGE]}


@extend_schema_field({
    'oneOf': [_COTE, {'type': 'object', 'additionalProperties': False, 'minProperties': 1,
                      'properties': {element: _COTE for element in LIBELLES}}],
    'description': ('« devis » ou « calepinage » pour tous les articles, ou un côté par article : '
                    '{"onduleur": "devis", "batterie": "calepinage"}.')})
class _ChoixGardeField(serializers.JSONField):
    """CI lot 74 (fuzz) — le schéma dit exactement ce que ``erreur_de_forme`` accepte : un côté, ou un côté par
    article parmi ``LIBELLES`` (au moins un). Un ``JSONField`` nu annonçait « n'importe quel JSON »."""


@extend_schema(
    request=inline_serializer('CalepinageArbitrerDevisCorps', {
        'garde': _ChoixGardeField(), 'jeton': serializers.CharField(allow_blank=True)}),
    responses=_FORME)
@corps_obligatoire
@action(detail=True, methods=['post'], url_path='arbitrer-devis',
        permission_classes=[PeutGererCalepinage], parser_classes=PARSEURS_JSON)
def arbitrer_devis(self, request, pk=None):
    """Le choix du vendeur, pour tous les articles ou article par article : le devis, ou le calepinage."""
    calepinage = self.get_object()
    corps = corps_objet(request)
    garde, jeton = corps.get('garde'), corps.get('jeton')
    mal_forme = erreur_de_forme(garde)
    if mal_forme:
        return Response({'garde': mal_forme}, status=status.HTTP_400_BAD_REQUEST)
    if not isinstance(jeton, str):
        return Response({'jeton': 'Le jeton des différences affichées est attendu.'},
                        status=status.HTTP_400_BAD_REQUEST)
    if not lit_les_devis(request.user):
        return Response({'detail': MOTIF_LECTURE_VENTES}, status=status.HTTP_403_FORBIDDEN)
    try:
        return Response(arbitrer(calepinage, garde, jeton, user=request.user))
    except ArbitrageRefuse as refus:
        return Response({refus.champ: str(refus)}, status=status.HTTP_409_CONFLICT)
    except EntreeInvalide as refus:
        return Response(refus.refus or {refus.champ or 'garde': str(refus)}, status=status.HTTP_409_CONFLICT)


CalepinageViewSet.ecarts_devis = ecarts_devis
CalepinageViewSet.arbitrer_devis = arbitrer_devis
