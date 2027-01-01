"""Ventes L5 — ``GET ventes/a-faire/`` : la page « À faire » en un appel."""
from drf_spectacular.utils import extend_schema
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from ..gardes_lecture import LectureVentes
from ..selectors_a_faire import a_faire
from ..serializers_a_faire import VentesAFaireSerializer


@extend_schema(responses=VentesAFaireSerializer)
@api_view(['GET'])
@permission_classes([LectureVentes])
def ventes_a_faire(request):
    """Ce qu'il y a à régler aujourd'hui dans les ventes. Lecture pure, bornée à
    la société et à la portée de l'appelant."""
    return Response(a_faire(request.user))
