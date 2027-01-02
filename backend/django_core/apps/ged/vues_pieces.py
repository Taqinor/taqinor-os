"""DT-35 — ``GET ged/pieces/?model=crm.client&id=<pk>`` : les pièces d'une fiche ;
DT-39 — ``GET ged/pieces/recherche/?q=`` : la recherche dans toutes."""
from drf_spectacular.utils import extend_schema
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response

from apps.records.openapi import CibleQuerySerializer, cible_requete_ou_400
from apps.records.serializers import resolve_target
from authentication.permissions import IsAnyRole

from . import openapi as oa
from .pieces_fiche import pieces_de_la_fiche
from .recherche_pieces import rechercher


def fiche_lisible(user, model, oid):
    """(type, objet) de la fiche, ou 404 si ``user`` ne la voit pas."""
    try:
        return resolve_target(model, oid, user.company, user=user)
    except ValueError as exc:
        raise NotFound(str(exc)) from exc


def fiche_demandee(request):
    """La fiche nommée dans l'adresse (``model`` et ``id``)."""
    model, oid = cible_requete_ou_400(request)
    if not (model and oid):
        raise ValidationError({'detail': 'Précisez la fiche (model et id).'})
    return model, fiche_lisible(request.user, model, oid)


@extend_schema(parameters=[CibleQuerySerializer], responses=oa.PIECES)
@api_view(['GET'])
@permission_classes([IsAnyRole])
def pieces_fiche(request):
    """Pièces jointes et documents d'une fiche, en une liste, selon les droits."""
    model, (_type, objet) = fiche_demandee(request)
    return Response(oa.PieceFiche(pieces_de_la_fiche(request.user, model.lower(), objet), many=True).data)


@extend_schema(parameters=[oa.CriteresDeRecherche], responses=oa.RECHERCHE_PIECES)
@api_view(['GET'])
@permission_classes([IsAnyRole])
def recherche_pieces(request):
    """Documents et pièces jointes des fiches que l'utilisateur peut ouvrir."""
    lus = oa.CriteresDeRecherche(data=request.query_params)
    lus.is_valid(raise_exception=True)
    criteres = {cle: valeur for cle, valeur in lus.validated_data.items() if valeur}
    if 'client' in criteres:
        _type, criteres['client'] = fiche_lisible(request.user, 'crm.client', criteres['client'])
    total, lignes = rechercher(request.user, **criteres) if criteres else (0, [])
    return Response({'total': total, 'pieces': oa.PieceFiche(lignes, many=True).data})
