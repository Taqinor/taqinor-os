"""ACHT1310 — ``GET chantiers/synthese/`` et ``GET chantiers/aujourdhui/``,
greffés sur ``InstallationViewSet`` (même ``get_queryset`` : société +
portée). Lecture seule ; calcul dans ``synthese_chantiers``."""
from rest_framework.decorators import action
from rest_framework.response import Response

from authentication.permissions import HasPermissionOrLegacy, LectureDuModule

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
