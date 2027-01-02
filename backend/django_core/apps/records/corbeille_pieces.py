"""DT-08 — la pièce jointe retirée d'une fiche lead ou client part à la corbeille.

La ligne et le fichier restent (``core.models.SoftDeleteModel``) : tous les
écrans lisent ``Attachment.objects``, qui masque les pièces retirées. Retour par
« Annuler » (``restaurer`` ci-dessous) ou par la corbeille commune pendant 30
jours ; au terme, ``apps.trash`` efface le fichier. Les autres fiches gardent
leur règle (chantier : ``installations.pieces_retirees``).
"""
from django.contrib.contenttypes.models import ContentType
from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.generics import get_object_or_404
from rest_framework.response import Response

from authentication.permissions import IsAnyRole
from core import montants_ecrits
from core.conflit_etat import ConflitEtat
from core.models import DeletionRecord
from core.texte_libre import MENTION

from .models import Attachment
from .serializers import AttachmentSerializer

#: Fiches dont une pièce retirée passe par la corbeille.
FICHES = {('crm', 'lead'), ('crm', 'client')}
#: Fiches dont une pièce retirée peut revenir (chantier :
#: ``installations.pieces_retirees``). Ailleurs le retrait efface le fichier.
REVERSIBLES = FICHES | {('installations', 'installation')}


def peut_retirer(piece, user):
    """DT-29 — un administrateur retire toute pièce ; chacun retire celle qu'il
    a ajoutée, là où le retrait peut être annulé."""
    if getattr(user, 'is_admin_role', False):
        return True
    if not piece.content_type_id or piece.uploaded_by_id is None or piece.uploaded_by_id != getattr(user, 'pk', None):
        return False
    cible = ContentType.objects.get_for_id(piece.content_type_id)
    return (cible.app_label, cible.model) in REVERSIBLES


def exiger_retrait(piece, user):
    """403 expliqué si ``user`` ne peut ni retirer ni remettre ``piece``."""
    if not peut_retirer(piece, user):
        raise PermissionDenied('Seule la personne qui a ajouté cette pièce, ou un '
                               'administrateur, peut la retirer.')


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


def remettre(piece, user):
    """Rend la pièce à sa fiche ; 409 si son fichier est déjà effacé."""
    if piece.content_type.app_label == 'installations':
        from apps.installations.pieces_retirees import remettre as au_chantier
        return au_chantier(piece, user)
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
            permission_classes=[IsAnyRole])
    def restaurer(self, request, pk=None):
        """Remet sur sa fiche une pièce retirée (même droit que la retirer) ;
        404 si la fiche ne s'ouvre pas pour ce compte."""
        from .views import pieces_visibles
        piece = get_object_or_404(pieces_visibles(Attachment.all_objects.filter(
            company_id=request.user.company_id, company__isnull=False), request.user), pk=pk)
        exiger_retrait(piece, request.user)
        return Response(AttachmentSerializer(
            remettre(piece, request.user), context={'request': request}).data)
