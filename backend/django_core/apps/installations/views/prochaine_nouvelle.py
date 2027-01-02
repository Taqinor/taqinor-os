"""PT-12 — ``GET|POST chantiers/<id>/prochaine-nouvelle/`` (contrat
``contract_samples/chantier_prochaine_nouvelle.json``) : la date que le bureau
annonce au client. Mêmes gardes et même portée que la confirmation de la pose ;
corps ``{date}``, ``null`` retire la date."""
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from core.conflit_etat import ConflitEtat

from .. import prochaine_nouvelle
from ..permissions import la_route_ouvre
from . import _openapi as oa
from .confirmation_pose import ConfirmationDatePoseView


class ProchaineNouvelleRequete(serializers.Serializer):
    date = serializers.DateField(allow_null=True)


class ProchaineNouvelleView(ConfirmationDatePoseView):
    """La prochaine nouvelle promise au client par une personne du bureau."""

    @oa.extend_schema(responses=oa.OBJ)
    def get(self, request, pk):
        chantier = self._chantier(request, pk)
        return Response(prochaine_nouvelle.pour_le_bureau(
            chantier, not chantier.annule and la_route_ouvre(
                ProchaineNouvelleView, 'post', request.user, chantier)))

    @oa.extend_schema(request=ProchaineNouvelleRequete,
                      responses={200: oa.OBJ, 400: oa.OBJ, 409: oa.OBJ})
    def post(self, request, pk):
        chantier = self._chantier(request, pk)
        date = oa.corps_valide(ProchaineNouvelleRequete, request)['date']
        if chantier.annule:
            raise ConflitEtat({'detail': 'Chantier annulé : aucune date à annoncer au client.'})
        refus = prochaine_nouvelle.refus_de_date(date) if date else None
        if refus:
            raise ValidationError({'date': refus})
        prochaine_nouvelle.fixer(chantier, date, request.user)
        return Response(prochaine_nouvelle.pour_le_bureau(chantier, True))
