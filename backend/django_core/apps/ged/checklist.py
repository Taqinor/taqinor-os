"""XGED8 — l'état des pièces attendues d'un dossier, tel que l'écran le lit."""
from rest_framework import status
from rest_framework.response import Response

from . import selectors, services
from .corps_requete import _pk
from .models import Folder
from .serializers import DemandeDocumentSerializer, ExigenceDossierSerializer


def reponse_checklist(request, context):
    folder_id = request.query_params.get('folder')
    if not folder_id:
        return Response({'folder': 'Le dossier est requis.'}, status=status.HTTP_400_BAD_REQUEST)
    folder = Folder.objects.filter(company=request.user.company, pk=_pk(folder_id, 'folder')).first()
    if folder is None or not selectors.folder_lisible(folder, request.user):
        return Response({'folder': 'Dossier inconnu.'}, status=status.HTTP_404_NOT_FOUND)
    return Response([{
        'exigence': ExigenceDossierSerializer(ligne['exigence'], context=context).data,
        'statut': ligne['statut'],
        'demande': ligne['demande'] and DemandeDocumentSerializer(ligne['demande'], context=context).data,
    } for ligne in services.checklist_dossier(folder)])
