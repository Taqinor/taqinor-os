"""``GET chantiers/<pk>/changement-client/?client=<id>`` (D-CHL5-94 ; contrat
``contract_samples/chantier_changement_client.json``) : ce qui va suivre si le
client du chantier devient ``client``. Lecture seule ; mêmes droits et même
portée que la correction de la fiche ; autre société ou hors portée ⇒ 404."""
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.roles.permissions import DroitDeLaGrille
from authentication.permissions import IsResponsableOrAdmin
from core.texte_libre import EcritureSansMentionMixin

from ..changement_client import ce_qui_suit
from ..models import Installation
from ..permissions import FicheReserveeAuBureau, LectureDeLEtatSeulement
from . import _openapi as oa


class ChangementClientView(EcritureSansMentionMixin, APIView):
    """L'effet annoncé avant de corriger le client d'un chantier."""
    permission_classes = [LectureDeLEtatSeulement, IsResponsableOrAdmin,
                          DroitDeLaGrille('installation_gerer'), FicheReserveeAuBureau]

    def get_queryset(self):
        from ..selectors import scoper_chantiers
        return scoper_chantiers(
            Installation.objects.filter(company=self.request.user.company), self.request.user)

    @oa.extend_schema(
        parameters=[oa.qi('client', required=True)],
        responses={200: oa.OBJ, 400: oa.OBJ, 403: oa.OBJ, 404: oa.OBJ})
    def get(self, request, pk):
        from apps.crm.selectors import get_company_client
        chantier = (self.get_queryset().select_related('client').filter(pk=pk).first()
                    if pk <= oa.ID_MAX else None)
        if chantier is None:
            raise NotFound('Chantier introuvable.')
        nouveau = get_company_client(
            request.user.company, oa.id_requete(request, 'client', requis=True))
        if nouveau is None:
            raise NotFound('Client introuvable.')
        return Response(ce_qui_suit(chantier, nouveau))
