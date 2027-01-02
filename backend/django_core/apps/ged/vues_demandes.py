"""DT-50 — les pièces qu'une fiche attend : lire, demander, annuler."""
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import SAFE_METHODS
from rest_framework.response import Response
from rest_framework.views import APIView

from authentication.permissions import IsAdminOrResponsableTier, IsAnyRole
from core.conflit_etat import ConflitEtat

from . import openapi as oa
from .demandes_pieces import annuler_demande, demander_une_piece, demandes_de_la_fiche
from .garde_ecriture import gardes_d_un_lien_client
from .models import DEMANDE_DOC_EN_ATTENTE, DemandeDocument
from .serializers import voit_le_secret
from .vues_pieces import fiche_demandee, fiche_lisible


def _peut_annuler(request, demande):
    return demande.statut == DEMANDE_DOC_EN_ATTENTE and (
        demande.created_by_id == request.user.pk or IsAdminOrResponsableTier().has_permission(request, None))


def _ligne(request, demande):
    depot = demande.depot
    ouvert = depot is not None and depot.is_accessible and demande.statut == DEMANDE_DOC_EN_ATTENTE
    return oa.DemandeDePiece({
        'id': demande.pk, 'libelle': demande.libelle, 'echeance': demande.echeance,
        'recue': demande.statut != DEMANDE_DOC_EN_ATTENTE,
        'document': demande.document_id,
        'adresse': (f'/ged/depot/{depot.token}'
                    if ouvert and voit_le_secret({'request': request}, demande.created_by_id) else ''),
        'peut_annuler': _peut_annuler(request, demande),
    }).data


class DemandesDePieces(APIView):
    """Qui voit la fiche lit ce qu'elle attend ; un responsable ou la direction
    demande, puisque la demande ouvre un lien à une personne sans compte."""

    def get_permissions(self):
        if self.request.method in SAFE_METHODS:
            return [IsAnyRole()]
        return gardes_d_un_lien_client('create')

    @extend_schema(parameters=[oa.CibleObligatoire], responses=oa.DemandeDePiece(many=True))
    def get(self, request):
        _model, cible = fiche_demandee(request)
        return Response([_ligne(request, d) for d in demandes_de_la_fiche(request.user.company, *cible)])

    @extend_schema(request=oa.DemandeDePieceCorps, responses={
        201: oa.DemandeDePiece,
        409: inline_serializer('DemandeDePieceRefusee', {'detail': serializers.CharField()})})
    def post(self, request):
        corps = oa.DemandeDePieceCorps(data=request.data)
        corps.is_valid(raise_exception=True)
        voulu = corps.validated_data
        cible = fiche_lisible(request.user, voulu['model'], voulu['id'])
        if voulu.get('echeance') and voulu['echeance'] < timezone.localdate():
            # Bien formé mais refusé par le calendrier : 409, que le schéma déclare.
            raise ConflitEtat({'detail': "Choisissez aujourd'hui ou un jour à venir."})
        demande = demander_une_piece(
            user=request.user, cible=cible, libelle=voulu['libelle'], echeance=voulu.get('echeance'))
        return Response(_ligne(request, demande), status=201)


@extend_schema(request=None, responses=oa.DemandeDePiece)
@api_view(['POST'])
@permission_classes([IsAnyRole])
def annuler_demande_de_piece(request, pk):
    """La ligne quitte la fiche et son lien ne reçoit plus rien."""
    demande = get_object_or_404(DemandeDocument, pk=pk, company=request.user.company, content_type__isnull=False)
    if demande.statut != DEMANDE_DOC_EN_ATTENTE:
        raise ConflitEtat({'detail': "Cette demande n'est plus en attente."})
    if not _peut_annuler(request, demande):
        raise PermissionDenied("Seul l'auteur de la demande, un responsable ou le Directeur peut l'annuler.")
    annuler_demande(demande)
    return Response(_ligne(request, demande))
