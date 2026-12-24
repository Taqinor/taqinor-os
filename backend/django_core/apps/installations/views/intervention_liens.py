"""APUB6 — coupure du lien public du compte-rendu d'intervention, sortie de
``intervention.py`` (fichier ≥ 2 000 lignes, C20). Porte aussi, hors du
fichier-mur, la garde « le lien du rapport reste au bureau » (ACHT1906)."""
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.roles.permissions import DroitDeLaGrille
from authentication.permissions import IsResponsableOrAdmin

from ..permissions import peut_modifier_la_fiche
from . import _openapi as oa

# ACHT1906 / D-CHL5-15 — le technicien écrit ses notes (``noter``) ; envoyer ou
# couper le lien du compte-rendu au client reste un geste du bureau.
ACTIONS_DU_LIEN_RAPPORT = ('lien_rapport', 'couper_lien_rapport')
MESSAGE_LIEN_RAPPORT_AU_BUREAU = (
    "Le lien du compte-rendu est envoyé au client par le bureau. "
    "Écrivez une note sur l'intervention : le bureau la lit.")


class LienRapportAuBureauMixin:
    """ACHT1906 — refuse au rôle Technicien les deux gestes du lien du
    compte-rendu, avant toute permission d'action (``check_permissions`` et
    non ``get_permissions`` : la permission déclarée de chaque ``@action``
    reste lisible par ``check_action_permission_override``). Même règle que la
    fiche du chantier (``peut_modifier_la_fiche``) : seul ce rôle est visé."""

    def check_permissions(self, request):
        if (getattr(self, 'action', None) in ACTIONS_DU_LIEN_RAPPORT
                and not peut_modifier_la_fiche(request.user)):
            self.permission_denied(request, message=MESSAGE_LIEN_RAPPORT_AU_BUREAU)
        super().check_permissions(request)


class CouperLienRapportMixin(LienRapportAuBureauMixin):
    @oa.extend_schema(request=None, responses=oa.OBJ)
    @action(detail=True, methods=['post'], url_path='couper-lien-rapport',
            permission_classes=[IsResponsableOrAdmin, DroitDeLaGrille('intervention_gerer')])  # ADRG79
    def couper_lien_rapport(self, request, pk=None):
        """APUB6 — coupe le lien public du compte-rendu : page, PDF et photos
        rendent 404 sur l'ancien jeton ; ``lien-rapport`` en pose un neuf."""
        interv = self.get_object()
        interv.couper_lien_rapport()
        return Response({'coupe': True})


def devis_de_reserve(reserve, interv, user):
    """XFSM18/ACNC34 — devis de réparation d'une réserve, garde jugée sur la
    réserve relue SOUS VERROU (deux clics croisés : un seul devis). Renvoie
    ``(réserve relue, devis neuf)`` ou ``(réserve relue, None)`` si elle porte
    déjà son devis ; le ``ValueError`` du service ventes remonte."""
    from django.db import transaction
    from apps.ventes.services import create_devis_from_reserve
    with transaction.atomic():
        reserve = type(reserve).objects.select_for_update().get(pk=reserve.pk, intervention=interv)
        if reserve.devis_repare_id:
            return reserve, None
        devis = create_devis_from_reserve(reserve=reserve, user=user)
        reserve.devis_repare_id = devis.id
        reserve.save(update_fields=['devis_repare_id'])
    return reserve, devis
