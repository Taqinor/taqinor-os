"""XGED8 — l'état des pièces attendues d'un dossier, tel que l'écran le lit."""
from . import services
from .serializers import DemandeDocumentSerializer, ExigenceDossierSerializer


def lignes_checklist(folder, context):
    return [{
        'exigence': ExigenceDossierSerializer(ligne['exigence'], context=context).data,
        'statut': ligne['statut'],
        'demande': ligne['demande'] and DemandeDocumentSerializer(ligne['demande'], context=context).data,
    } for ligne in services.checklist_dossier(folder)]
