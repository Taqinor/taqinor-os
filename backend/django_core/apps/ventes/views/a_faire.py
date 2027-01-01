"""Ventes L5 — ``GET ventes/a-faire/`` : la page « À faire » en un appel."""
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from ..gardes_lecture import LectureVentes
from ..selectors_a_faire import GROUPES, a_faire
from ..serializers_a_faire import VentesAFaireSerializer


@extend_schema(
    parameters=[OpenApiParameter(
        'groupe', str, enum=GROUPES, description='Sert toutes les lignes de ce groupe.')],
    responses=VentesAFaireSerializer)
@api_view(['GET'])
@permission_classes([LectureVentes])
def ventes_a_faire(request):
    """Ce qu'il y a à régler aujourd'hui dans les ventes. Lecture pure, bornée à
    la société et à la portée de l'appelant."""
    groupe = request.query_params.get('groupe') or None
    if groupe is not None and groupe not in GROUPES:
        raise ValidationError({'groupe': 'Groupe inconnu.'})
    return Response(a_faire(request.user, groupe=groupe))
