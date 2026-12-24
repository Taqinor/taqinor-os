"""ACHT1902 — routes du bureau de la confirmation de la date de pose (contrat
``contract_samples/chantier_confirmation_date_pose.json``) :

* ``GET  chantiers/<id>/confirmation-date-pose/`` — l'état pour une fiche ;
* ``POST chantiers/<id>/confirmation-date-pose/`` — le bureau coche une
  confirmation reçue par téléphone (corps ``{date}``) ;
* ``GET  chantiers/confirmations-date-pose/`` — en lot (planning, listes).

Société et portée : ``selectors.chantiers_visibles`` (autre société ou hors
portée ⇒ 404). Le lecteur « état seulement » (Commercial) ⇒ 403 en clair.
Cocher = le droit de planifier la pose : écriture du module, « Gérer » les
chantiers, et la fiche réservée au bureau (le Technicien non).
"""
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.roles.permissions import DroitDeLaGrille
from authentication.permissions import IsResponsableOrAdmin, LectureDuModule
from core.champs_stricts import date_ou_400
from core.conflit_etat import ConflitEtat

from .. import confirmation_pose
from ..models import ReponseDatePose
from ..permissions import (
    FicheReserveeAuBureau, PHRASE_VUE_ETAT, lit_seulement_l_etat, peut_modifier_la_fiche,
)
from . import _openapi as oa


class _DroitDeCocher:
    """Le compte peut-il cocher la confirmation par téléphone ? Même palier
    que planifier la pose, lu une fois par requête."""

    def _peut_cocher(self, request):
        user = request.user
        if not peut_modifier_la_fiche(user) or not getattr(user, 'is_responsable', False):
            return False
        return DroitDeLaGrille('installation_gerer')().has_permission(request, self)

    def _refuser_le_lecteur_de_l_etat(self, request):
        if lit_seulement_l_etat(request.user):
            raise PermissionDenied(PHRASE_VUE_ETAT)


class ConfirmationDatePoseView(_DroitDeCocher, oa.JsonOnlyMixin, APIView):
    permission_classes = [LectureDuModule]

    def check_permissions(self, request):
        # Garde de l'écriture posée ici (AUD421), après la lecture du module :
        # cocher = le palier de « planifier la pose », la fiche au bureau.
        super().check_permissions(request)
        if request.method == 'POST':
            for garde in (IsResponsableOrAdmin(), DroitDeLaGrille('installation_gerer')(),
                          FicheReserveeAuBureau()):
                if not garde.has_permission(request, self):
                    self.permission_denied(request, message=getattr(garde, 'message', None))

    def _chantier(self, request, pk):
        from ..selectors import chantiers_visibles
        self._refuser_le_lecteur_de_l_etat(request)
        if not 1 <= int(pk) <= oa.ID_MAX:  # id hors borne : 404, jamais un 500 ORM
            raise NotFound('Chantier introuvable.')
        installation = chantiers_visibles(request.user).filter(pk=pk).first()
        if installation is None:
            raise NotFound('Chantier introuvable.')
        return installation

    @oa.extend_schema(responses=oa.OBJ)
    def get(self, request, pk):
        installation = self._chantier(request, pk)
        return Response(confirmation_pose.confirmation_date_pose(
            installation, peut_confirmer=self._peut_cocher(request)))

    @oa.extend_schema(request=oa.OBJ, responses={200: oa.OBJ, 400: oa.OBJ, 409: oa.OBJ})
    def post(self, request, pk):
        installation = self._chantier(request, pk)
        corps = oa.corps_objet(request)
        date = date_ou_400(corps.get('date'), 'date')
        if date is None:
            raise ValidationError({'date': ['La date de pose confirmée est obligatoire.']})
        try:
            confirmation_pose.enregistrer_reponse(
                installation, date, canal=ReponseDatePose.Canal.TELEPHONE, par=request.user)
        except confirmation_pose.DatePoseChangee as exc:
            raise ConflitEtat({'detail': str(exc)})
        return Response(confirmation_pose.confirmation_date_pose(
            installation, peut_confirmer=True))


class ConfirmationsDatePoseView(_DroitDeCocher, oa.JsonOnlyMixin, APIView):
    permission_classes = [LectureDuModule]

    @oa.extend_schema(responses=oa.OBJ)
    def get(self, request):
        from ..selectors import chantiers_visibles
        self._refuser_le_lecteur_de_l_etat(request)
        chantiers = chantiers_visibles(request.user).filter(annule=False)
        return Response({'confirmations': confirmation_pose.confirmations_date_pose(
            chantiers, peut_confirmer=self._peut_cocher(request))})
