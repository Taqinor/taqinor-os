"""Fiche chantier (L5 lot 1) — lectures greffées sur ``InstallationViewSet``
par ce mixin : même ``get_queryset`` (société + portée), même octroi de
lecture du module (``LectureDuModule``) ; aucune écriture.

* ``GET chantiers/{id}/argent/`` — ACHT1002, contrat
  ``contract_samples/chantier_argent.json``.
"""
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from authentication.permissions import LectureDuModule

from .. import argent_chantier
from ..prochaine_action import voit_montants_vente
from . import _openapi as oa

#: Lectures de la fiche : l'octroi de lecture du module, rien de plus.
ACTIONS_FICHE = ('argent',)


class ChantierFicheMixin:
    def get_permissions(self):
        if getattr(self, 'action', None) in ACTIONS_FICHE:
            return [LectureDuModule()]
        return super().get_permissions()

    @oa.extend_schema(responses=oa.OBJ)
    @action(detail=True, methods=['get'], url_path='argent')
    def argent(self, request, pk=None):
        """Vendu / encaissé / reste / prochaine échéance (``ventes_voir`` et
        ``prix_vente_voir``, sinon 403 en clair) ; ``cout`` au seul Directeur
        qui voit les prix d'achat. Autre société ou hors portée ⇒ 404."""
        installation = self.get_object()
        if not voit_montants_vente(request.user):
            raise PermissionDenied(argent_chantier.MESSAGE_REFUS)
        return Response(argent_chantier.argent_du_chantier(installation, request.user))
