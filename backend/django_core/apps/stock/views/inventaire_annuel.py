from drf_spectacular.utils import extend_schema
from rest_framework.parsers import JSONParser
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from authentication.mixins import TenantMixin
from rest_framework import serializers
from ..openapi_helpers import BINARY, XLSX, corps
from ..erreurs_achats import EtatIncompatible
from ..models import InventaireAnnuel
from ..permissions import PeutVoirPrixAchat
from ..serializers import InventaireAnnuelSerializer
from authentication.permissions import IsAdminRole

# NOTE: ce module fait partie du découpage de l'ancien views.py monolithe
# (un module par ressource). Comportement et symboles inchangés : le
# package __init__ ré-exporte toutes les vues publiques.


class InventaireAnnuelViewSet(TenantMixin, viewsets.ReadOnlyModelViewSet):
    """XSTK13 — inventaire annuel légal FIGÉ (CGNC). LECTURE SEULE : un
    snapshot n'est créé QUE par l'action `figer`, jamais modifié ensuite.
    INTERNE (admin) — les coûts d'achat ne sont jamais client-facing."""
    queryset = InventaireAnnuel.objects.all()
    serializer_class = InventaireAnnuelSerializer
    # TR-61 — l'objet même est un coût d'achat : ni à l'écran ni à l'export sans le droit.
    permission_classes = [IsAdminRole, PeutVoirPrixAchat]
    ordering = ['-exercice']

    parser_classes = [JSONParser]

    @extend_schema(request=corps('InventaireAnnuelFigerCorps',
                                 exercice=serializers.IntegerField(min_value=1, max_value=9999)),
                   responses={201: InventaireAnnuelSerializer})
    @action(detail=False, methods=['post'], url_path='figer')
    def figer(self, request):
        """Fige l'inventaire de l'exercice donné (`{"exercice": 2026}`) —
        un exercice déjà figé (ou non clos) pour cette société renvoie 409
        (jamais ré-écrit)."""
        from ..services import figer_inventaire_annuel
        try:
            if not isinstance(request.data, dict):
                raise TypeError
            exercice = int(request.data.get('exercice'))
            if not 1 <= exercice <= 9999:
                raise ValueError
        except (TypeError, ValueError, OverflowError):
            return Response(
                {'detail': 'Exercice invalide (attendu une année).'},
                status=status.HTTP_400_BAD_REQUEST)
        try:
            inventaire = figer_inventaire_annuel(
                request.user.company, exercice, request.user)
        except EtatIncompatible as exc:  # déjà figé : état, pas saisie (409)
            return Response({'detail': str(exc)}, status=status.HTTP_409_CONFLICT)
        except ValueError as exc:
            return Response(
                {'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(
            self.get_serializer(inventaire).data,
            status=status.HTTP_201_CREATED)

    @extend_schema(responses={XLSX: BINARY})
    @action(detail=True, methods=['get'], url_path='export-xlsx')
    def export_xlsx(self, request, pk=None):
        """Export .xlsx du snapshot figé (relit `donnees`, jamais recalculé)."""
        from ..services import export_inventaire_annuel_xlsx
        inventaire = self.get_object()
        return export_inventaire_annuel_xlsx(inventaire)
