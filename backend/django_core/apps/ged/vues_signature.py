"""Ce que le bureau récupère d'une signature terminée : la page de preuve."""
import logging

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.generics import get_object_or_404
from rest_framework.response import Response

from authentication.permissions import LectureDuModule

from . import openapi as oa, selectors, services
from .corps_requete import nom_fichier_sur
from .models import SIGNATURE_SIGNE
from .reponses import reponse_fichier

logger = logging.getLogger(__name__)


def _preuve_rangee(demande):
    """Octets de la preuve classée à la signature, ou ``None``."""
    rangees = selectors.documents_par_source(
        demande.company, source_type='ged.demandesignaturedocument.certificat', source_id=demande.pk)
    version = selectors.latest_version(rangees[0]) if rangees else None
    if version is None:
        return None
    octets, erreur = services._fetch_version_bytes(version)
    return None if erreur else octets


@extend_schema(responses={(200, 'application/pdf'): OpenApiTypes.BINARY, 409: oa.REFUS_ETAT})
@api_view(['GET'])
@permission_classes([LectureDuModule])
def preuve_de_signature(request, pk):
    """La page qui dit qui a signé, quand, d'où et avec quelle empreinte. Rendue
    de nouveau si celle de la signature n'a pas pu être rangée. Mêmes personnes
    que le PDF signé : il faut voir le document."""
    demande = get_object_or_404(
        selectors.demandes_signature_for_company(request.user.company).filter(
            document_id__in=selectors.document_ids_visibles(request.user)), pk=pk)
    if demande.statut != SIGNATURE_SIGNE:
        return Response({'detail': "Cette demande n'est pas encore signée."}, status=status.HTTP_409_CONFLICT)
    octets = _preuve_rangee(demande)
    if octets is None:
        logger.warning('ged: preuve de la demande %s absente du stockage, rendue de nouveau', demande.pk)
        octets = services.generer_certificat_completion(demande)
    nom = nom_fichier_sur(demande.document.nom or 'document')
    return reponse_fichier(octets, 'application/pdf', 'attachment', f'{nom}-preuve-de-signature.pdf')
