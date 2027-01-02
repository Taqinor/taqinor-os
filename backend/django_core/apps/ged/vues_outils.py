"""``GET ged/outils/`` : ce qui est branché sur ce serveur. L'écran n'offre que ça."""
from drf_spectacular.utils import extend_schema
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from authentication.permissions import LectureDuModule

from . import openapi as oa
from . import services


@extend_schema(responses=oa.OutilsGed)
@api_view(['GET'])
@permission_classes([LectureDuModule])
def outils(request):
    return Response(oa.OutilsGed({
        'office': services.office_edit_active(),
        'ocr': services.ocr_enabled(),
        'assistant': services.embedding_enabled(),
    }).data)
