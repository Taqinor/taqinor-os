"""ACHT1310 — ``GET chantiers/synthese/`` et ``GET chantiers/aujourdhui/``,
greffés sur ``InstallationViewSet`` (même ``get_queryset`` : société +
portée). Lecture seule ; calcul dans ``synthese_chantiers``.

S7 (ACHT1904) — ``POST chantiers/<pk>/nouvelle-donnee/`` : « Donner des
nouvelles » enregistre le geste dans le journal du chantier ; la ligne
« client sans nouvelle » disparaît. Qui tient la fiche (bureau), jamais le
rôle Technicien ; société et portée du chantier, ailleurs 404."""
from django.http import Http404
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from authentication.permissions import (
    HasPermissionOrLegacy, IsResponsableOrAdmin, LectureDuModule,
)
from apps.roles.permissions import DroitDeLaGrille

from ..models import Installation
from ..permissions import FicheReserveeAuBureau

from .. import synthese_chantiers
from . import _openapi as oa

#: Lues par ``InstallationViewSet.get_permissions`` (liste unique ``LectureDuModule``) ;
#: garde explicite identique sur chaque ``@action`` (voir ``chantier_fiche``).
ACTIONS_SYNTHESE = ('synthese', 'aujourdhui')


class ChantierSyntheseMixin:
    @oa.extend_schema(responses=oa.OBJ)
    @action(detail=False, methods=['get'], url_path='synthese',
            permission_classes=[LectureDuModule])
    def synthese(self, request):
        """Compteurs par étape, retards, matériel manquant, prêts à poser et
        « à encaisser » sur TOUS les chantiers du périmètre (jamais une page)."""
        return Response(synthese_chantiers.synthese_publique(
            self.get_queryset(), request.user, request.user.company))

    @oa.extend_schema(responses=oa.OBJ)
    @action(detail=False, methods=['get'], url_path='aujourdhui',
            permission_classes=[LectureDuModule])
    def aujourdhui(self, request):
        """Écran du matin : synthèse, équipes sorties, à régler, terrain, 7 jours."""
        peut = HasPermissionOrLegacy('achats_commander')().has_permission(request, self)
        return Response(synthese_chantiers.aujourdhui(
            self.get_queryset(), request.user, request.user.company, peut))


class NouvelleDonneeView(oa.JsonOnlyMixin, APIView):
    """S7 (ACHT1904) — ``POST chantiers/<pk>/nouvelle-donnee/`` (sans corps) :
    note au journal du chantier que des nouvelles ont été données au client.
    201 ``{installation_id, derniere_nouvelle}``. Même garde que les écritures
    de la fiche (bureau, grille « Gérer »), jamais le Technicien."""
    permission_classes = [IsResponsableOrAdmin, DroitDeLaGrille('installation_gerer'),
                          FicheReserveeAuBureau]

    def get_queryset(self):
        """Les chantiers où ce compte note une nouvelle ; Aujourd'hui y lit
        aussi s'il offre le geste (``permissions.les_objets_ouverts``)."""
        from ..selectors import scoper_chantiers
        user = self.request.user
        return scoper_chantiers(
            Installation.objects.filter(company=user.company, annule=False), user)

    @oa.extend_schema(request=None, responses={201: oa.OBJ, 403: oa.OBJ, 404: oa.OBJ})
    def post(self, request, pk):
        chantier = self.get_queryset().filter(pk=pk).first() if pk <= oa.ID_MAX else None
        if chantier is None:
            raise Http404
        trace = synthese_chantiers.noter_nouvelle_donnee(chantier, request.user)
        return Response(
            {'installation_id': chantier.pk,
             'derniere_nouvelle': synthese_chantiers._jour_local(trace.created_at).isoformat()},
            status=status.HTTP_201_CREATED)
