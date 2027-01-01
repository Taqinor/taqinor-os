"""DT-08 — la pièce jointe retirée d'une fiche lead ou client part à la corbeille.

La ligne et le fichier restent (``core.models.SoftDeleteModel``) : tous les
écrans lisent ``Attachment.objects``, qui masque les pièces retirées. Retour par
« Annuler » (``restaurer`` ci-dessous) ou par la corbeille commune pendant 30
jours ; au terme, ``apps.trash`` efface le fichier. Les autres fiches gardent
leur règle (chantier : ``installations.pieces_retirees``).
"""
from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework.decorators import action
from rest_framework.generics import get_object_or_404
from rest_framework.response import Response

from authentication.permissions import IsAdminRole
from core import montants_ecrits
from core.conflit_etat import ConflitEtat
from core.models import DeletionRecord
from core.texte_libre import MENTION

from .models import Attachment
from .serializers import AttachmentSerializer

#: Fiches dont une pièce retirée passe par la corbeille.
FICHES = {('crm', 'lead'), ('crm', 'client')}


def _nom_lisible(piece):
    """Le nom, lu dans la corbeille par d'autres comptes : sans montant écrit."""
    nom = piece.filename or 'fichier sans nom'
    lisible = nom.replace('_', ' ')
    if not montants_ecrits.portees(lisible):
        return nom
    return montants_ecrits.sans_montant(lisible, MENTION, expression=True)


def retirer(piece, user):
    """Met ``piece`` à la corbeille ; ``False`` si sa fiche n'en a pas."""
    cible = piece.content_type
    if (cible.app_label, cible.model) not in FICHES:
        return False
    with transaction.atomic():
        piece.soft_delete(
            user=user, type_libelle='Pièce jointe',
            libelle=f'{_nom_lisible(piece)} · {piece.content_object or "fiche"}')
    return True


def remettre(piece):
    """Rend la pièce à sa fiche ; 409 si son fichier est déjà effacé."""
    with transaction.atomic():
        piece = Attachment.all_objects.select_for_update().get(pk=piece.pk)
        if not piece.is_deleted:
            return piece
        ouverte = DeletionRecord.objects.filter(
            content_type__app_label='records', content_type__model='attachment',
            object_id=piece.pk, restored_at__isnull=True).exists()
        if not ouverte:
            raise ConflitEtat('Cette pièce a quitté la corbeille : son fichier '
                              'est effacé, elle ne peut plus être restaurée.')
        return piece.restore()


class RestaurationPieceMixin:
    """``AttachmentViewSet`` : le geste inverse de la suppression."""

    @extend_schema(request=None, responses=AttachmentSerializer)
    @action(detail=True, methods=['post'], url_path='restaurer',
            permission_classes=[IsAdminRole])
    def restaurer(self, request, pk=None):
        """Remet sur sa fiche une pièce retirée (même droit que la retirer)."""
        piece = get_object_or_404(Attachment.all_objects.filter(
            company_id=request.user.company_id, company__isnull=False), pk=pk)
        return Response(AttachmentSerializer(
            remettre(piece), context={'request': request}).data)
