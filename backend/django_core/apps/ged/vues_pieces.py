"""DT-35 — ``GET ged/pieces/?model=crm.client&id=<pk>`` : les pièces d'une fiche ;
DT-39 — ``GET ged/pieces/recherche/?q=`` : la recherche dans toutes."""
from drf_spectacular.utils import extend_schema
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response

from apps.records.openapi import cible_requete_ou_400
from apps.records.serializers import resolve_target
from authentication.permissions import HasPermissionOrLegacy, IsAnyRole, IsResponsableOrAdmin

from . import openapi as oa
from .a_classer import a_classer, ne_concerne_aucune_fiche
from .deja_la import document_identique
from .garde_ecriture import exiger_ecriture
from .models import Document
from .pieces_attendues import pieces_attendues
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


@extend_schema(parameters=[oa.CibleObligatoire], responses=oa.PIECES)
@api_view(['GET'])
@permission_classes([IsAnyRole])
def pieces_fiche(request):
    """Pièces jointes et documents d'une fiche, en une liste, selon les droits."""
    model, (_type, objet) = fiche_demandee(request)
    return Response(oa.PieceFiche(pieces_de_la_fiche(request.user, model.lower(), objet), many=True).data)


@extend_schema(parameters=[oa.CibleObligatoire], responses=oa.PieceAttendue(many=True))
@api_view(['GET'])
@permission_classes([IsAnyRole])
def pieces_attendues_de_la_fiche(request):
    """DT-49 — ce que le chantier attend (liste tenue par le bureau), présent ou non."""
    model, (_type, objet) = fiche_demandee(request)
    return Response(pieces_attendues(request.user, model.lower(), objet))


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


@extend_schema(responses=oa.A_CLASSER)
@api_view(['GET'])
@permission_classes([IsResponsableOrAdmin])
def documents_a_classer(request):
    """DT-54 — les documents sans fiche, pour ceux qui peuvent les relier."""
    total, lignes = a_classer(request.user)
    return Response({'total': total, 'documents': oa.DocumentAClasser(lignes, many=True).data})


@extend_schema(methods=['POST', 'DELETE'], request=None, responses={204: None})
@api_view(['POST', 'DELETE'])
@permission_classes([IsResponsableOrAdmin, HasPermissionOrLegacy('ged_gerer')])
def aucune_fiche(request, pk):
    """« Ne concerne aucune fiche » : POST le dit, DELETE l'annule."""
    document = Document.objects.filter(pk=pk, company=request.user.company).first()
    if document is None:
        raise NotFound('Document inconnu.')
    exiger_ecriture(document, request.user, visible=True)
    ne_concerne_aucune_fiche(document, request.user, oui=request.method == 'POST')
    return Response(status=204)


@extend_schema(parameters=[oa.EmpreinteDeFichier], responses=oa.DOCUMENT_IDENTIQUE)
@api_view(['GET'])
@permission_classes([IsAnyRole])
def document_deja_la(request):
    """DT-55 — le document visible qui a déjà ce contenu, s'il y en a un."""
    lu = oa.EmpreinteDeFichier(data=request.query_params)
    lu.is_valid(raise_exception=True)
    return Response({'document': document_identique(request.user, lu.validated_data['empreinte'])})
