"""ACHT1902 — routes du bureau de la confirmation de la date de pose (contrat
``contract_samples/chantier_confirmation_date_pose.json``) :

* ``GET  chantiers/<id>/confirmation-date-pose/`` — l'état pour une fiche ;
* ``POST chantiers/<id>/confirmation-date-pose/`` — le bureau coche une
  confirmation reçue par téléphone (corps ``{date}``) ;
* ``GET  chantiers/confirmations-date-pose/`` — en lot (planning, listes).

Société et portée : ``selectors.chantiers_visibles`` (autre société ou hors
portée ⇒ 404). Le lecteur « état seulement » (Commercial) ⇒ 403 en clair.
Cocher = le droit de planifier la pose : écriture du module, « Gérer » les
chantiers, et la fiche réservée au bureau (le Technicien non). La lecture d'une
fiche est plus large que l'écriture (technicien affecté) : ``peut_confirmer``
interroge donc la route du POST elle-même, ses gardes et sa portée.
"""
from rest_framework import serializers
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.roles.permissions import DroitDeLaGrille
from authentication.permissions import IsResponsableOrAdmin, LectureDuModule
from core.conflit_etat import ConflitEtat

from .. import confirmation_pose
from ..models import ReponseDatePose
from ..permissions import (
    LectureDeLEtatSeulement,
    FicheReserveeAuBureau, REFUS_VUE_ETAT, la_route_accepte, la_route_ouvre,
    lit_seulement_l_etat,
)
from . import _openapi as oa


class ConfirmerDatePoseRequete(serializers.Serializer):
    """Corps de la confirmation par téléphone : la date de pose lue à l'écran."""
    date = serializers.DateField()


def _refuser_le_lecteur_de_l_etat(request):
    if lit_seulement_l_etat(request.user):
        raise PermissionDenied(REFUS_VUE_ETAT)


class ConfirmationDatePoseView(oa.JsonOnlyMixin, APIView):
    """L'état de la confirmation pour une fiche, et la case « confirmée par téléphone »."""
    permission_classes = [LectureDeLEtatSeulement, LectureDuModule]  # refus d'état codé d'abord

    def check_permissions(self, request):
        # Garde de l'écriture posée ici (AUD421), après la lecture du module :
        # cocher = le palier de « planifier la pose », la fiche au bureau.
        super().check_permissions(request)
        if request.method == 'POST':
            for garde in (IsResponsableOrAdmin(), DroitDeLaGrille('installation_gerer')(),
                          FicheReserveeAuBureau()):
                if not garde.has_permission(request, self):
                    self.permission_denied(request, message=getattr(garde, 'message', None))

    def get_queryset(self):
        # Portée de la requête en cours : large en lecture, stricte en écriture.
        return confirmation_pose.chantiers_lisibles(self.request)

    def _chantier(self, request, pk):
        _refuser_le_lecteur_de_l_etat(request)
        if not 1 <= int(pk) <= oa.ID_MAX:  # id hors borne : 404, jamais un 500 ORM
            raise NotFound('Chantier introuvable.')
        installation = self.get_queryset().filter(pk=pk).first()
        if installation is None:
            raise NotFound('Chantier introuvable.')
        return installation

    @oa.extend_schema(responses=oa.OBJ)
    def get(self, request, pk):
        installation = self._chantier(request, pk)
        return Response(confirmation_pose.confirmation_date_pose(
            installation, peut_confirmer=la_route_ouvre(
                ConfirmationDatePoseView, 'post', request.user, installation)))

    @oa.extend_schema(request=ConfirmerDatePoseRequete,
                      responses={200: oa.OBJ, 400: oa.OBJ, 409: oa.OBJ})
    def post(self, request, pk):
        installation = self._chantier(request, pk)
        date = oa.corps_valide(ConfirmerDatePoseRequete, request)['date']
        try:
            confirmation_pose.enregistrer_reponse(
                installation, date, canal=ReponseDatePose.Canal.TELEPHONE, par=request.user)
        except confirmation_pose.DatePoseChangee as exc:
            raise ConflitEtat({'detail': str(exc)})
        return Response(confirmation_pose.confirmation_date_pose(
            installation, peut_confirmer=True))


class ConfirmationsDatePoseView(oa.JsonOnlyMixin, APIView):
    """Les confirmations des chantiers de la portée, en lot."""
    permission_classes = [LectureDeLEtatSeulement, LectureDuModule]  # refus d'état codé d'abord

    @oa.extend_schema(responses=oa.OBJ)
    def get(self, request):
        from ..selectors import chantiers_visibles
        _refuser_le_lecteur_de_l_etat(request)
        # Déjà la portée du POST : seules ses gardes restent à juger, une fois pour le lot.
        chantiers = chantiers_visibles(request.user).filter(annule=False)
        return Response({'confirmations': confirmation_pose.confirmations_date_pose(
            chantiers, peut_confirmer=la_route_accepte(
                ConfirmationDatePoseView, 'post', request.user))})
