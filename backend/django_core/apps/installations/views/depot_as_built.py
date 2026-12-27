"""``POST chantiers/<pk>/dossier-as-built/`` (multipart ``type_doc``, ``file`` ;
contrat ``contract_samples/chantier_dossier_as_built.json``) : le bureau dépose
le schéma unifilaire ou le plan des chaînes relevé après la pose. Droits et
portée de la mise à jour de la fiche ; autre société ou hors portée ⇒ 404."""
from rest_framework import serializers, status
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.roles.permissions import DroitDeLaGrille
from authentication.permissions import IsResponsableOrAdmin
from core import passe_outre

from ..depot_as_built import TYPES_AS_BUILT, condition_as_built, deposer_as_built
from ..models import Installation
from ..permissions import FicheReserveeAuBureau, LectureDeLEtatSeulement
from . import _openapi as oa


class DepotAsBuiltRequete(serializers.Serializer):
    """Le type du document et son fichier (PDF ou image)."""
    type_doc = serializers.ChoiceField(choices=[(t.value, t.label) for t in TYPES_AS_BUILT])
    file = serializers.FileField()


class DepotAsBuiltView(oa.JsonOnlyMixin, APIView):
    """Dépose le dossier as-built : une révision de plus, jamais un remplacement."""
    parser_classes = oa.UPLOAD_PARSERS
    permission_classes = [LectureDeLEtatSeulement, IsResponsableOrAdmin,
                          DroitDeLaGrille('installation_gerer'), FicheReserveeAuBureau]

    def get_queryset(self):
        from ..selectors import scoper_chantiers
        return scoper_chantiers(
            Installation.objects.filter(company=self.request.user.company), self.request.user)

    @oa.extend_schema(
        request={'multipart/form-data': DepotAsBuiltRequete},
        responses={201: oa.OBJ, 400: oa.OBJ, 403: oa.OBJ, 404: oa.OBJ, 409: oa.OBJ})
    def post(self, request, pk):
        from apps.records.storage import store_attachment

        from ..services import assemble_handover_pieces
        chantier = self.get_queryset().filter(pk=pk).first() if pk <= oa.ID_MAX else None
        if chantier is None:
            raise NotFound('Chantier introuvable.')
        corps = oa.corps_valide(DepotAsBuiltRequete, request)
        if chantier.annule:
            passe_outre.franchir(
                {'detail': 'Chantier annulé : le dossier as-built ne se dépose plus.'},
                request=request, objet=chantier,
                effet='Le document est ajouté à un chantier annulé.',
                geste=f'Dossier as-built déposé sur le chantier annulé {chantier.reference}')
        meta, erreur = store_attachment(corps['file'], company=chantier.company)
        if erreur:
            return Response({'detail': erreur}, status=status.HTTP_400_BAD_REQUEST)
        revision = deposer_as_built(chantier, corps['type_doc'], meta, request.user)
        piece = next(p for p in assemble_handover_pieces(chantier)['pieces']
                     if p['type'] == 'as_built')
        condition = None if piece['present'] else condition_as_built(chantier)
        return Response({
            'detail': ' '.join(filter(None, ['Document déposé.', condition])),
            'type_doc': revision.document.type_doc,
            'indice': revision.indice,
            'date_revision': revision.date_revision.isoformat(),
            'piece': piece,
        }, status=status.HTTP_201_CREATED)
