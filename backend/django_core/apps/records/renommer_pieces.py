"""DT-56 — « IMG_1234.jpg » prend un nom parlant : le dépôt dit le nom de la
fiche, l'écran propose un nom court, et qui a ajouté la pièce peut le poser.
"""
import os

from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from authentication.permissions import IsAnyRole

from .selectors import creneau_du_nom
from .serializers import AttachmentSerializer


class PieceDeposeeSerializer(AttachmentSerializer):
    """La pièce qui vient d'arriver, avec le nom de sa fiche."""
    fiche_nom = serializers.SerializerMethodField()

    class Meta(AttachmentSerializer.Meta):
        fields = [*AttachmentSerializer.Meta.fields, 'fiche_nom']
        read_only_fields = [*AttachmentSerializer.Meta.read_only_fields, 'fiche_nom']

    def get_fiche_nom(self, piece) -> str:
        """Le client s'il se lit, sinon la référence ou le titre de la fiche."""
        fiche = piece.content_object
        personne = fiche if piece.content_type.app_label == 'crm' else getattr(fiche, 'client', None)
        if personne is not None and self.context['request'].user.can_view_client_pii:
            return ' '.join(filter(None, (getattr(personne, 'prenom', ''), getattr(personne, 'nom', ''))))
        return str(getattr(fiche, 'reference', '') or '')


class NomDePiece(serializers.Serializer):
    nom = serializers.CharField(max_length=200)


class RenommerPieceMixin:
    """``AttachmentViewSet`` : changer le nom lu, jamais le fichier."""

    @extend_schema(request=NomDePiece, responses=AttachmentSerializer)
    @action(detail=True, methods=['post'], url_path='renommer', permission_classes=[IsAnyRole])
    def renommer(self, request, pk=None):
        piece = self.get_object()
        if not (request.user.is_admin_role or piece.uploaded_by_id == request.user.pk):
            raise PermissionDenied('Seule la personne qui a ajouté cette pièce, ou un '
                                   'administrateur, peut la renommer.')
        lu = NomDePiece(data=request.data)
        lu.is_valid(raise_exception=True)
        # L'extension dit le type du fichier : elle ne change pas.
        extension = os.path.splitext(piece.filename)[1]
        nom = os.path.basename(lu.validated_data['nom'].replace('\\', '/'))
        if extension and nom.lower().endswith(extension.lower()):
            nom = nom[:-len(extension)]
        if not nom.strip(' .'):
            raise serializers.ValidationError({'nom': ['Donnez un nom au fichier.']})
        piece.filename = f'{creneau_du_nom(piece)}{nom.strip()}{extension}'
        piece.save(update_fields=['filename'])
        return Response(AttachmentSerializer(piece, context={'request': request}).data)
