"""Qui fait et qui lit un geste de stock (L5 Stock, D9 et D12).

Le magasin fait tout ; le technicien charge et rend SON chantier seulement.
"""
from django.db.models import Q
from rest_framework.exceptions import PermissionDenied

from authentication.permissions import IsAnyRole
from core.permissions import _user_has_or_legacy

from .droits_magasin import REFUS_HORS_DE_SON_CHANTIER, gere_le_magasin

GESTES_DU_TERRAIN = ('intervention_gerer', 'installation_gerer')


def chantiers_lisibles(company, user):
    """Les chantiers de la société que ce compte peut voir au magasin."""
    from apps.installations.selectors_portee import chantiers_du_compte

    from .models import GesteStock
    chantiers = GesteStock._meta.get_field('installation').related_model.objects.filter(company=company)
    return chantiers if gere_le_magasin(user) else chantiers_du_compte(chantiers, user)


def chantiers_lus(company, lecteur, ids):
    """Parmi ``ids``, ceux qu'un refus peut nommer à ``lecteur`` (sans lecteur : tous)."""
    if lecteur is None:
        return set(ids)
    return set(chantiers_lisibles(company, lecteur).filter(pk__in=list(ids)).values_list('pk', flat=True))


def exiger_le_droit(company, user, installation):
    """403 si ce compte ne peut ni gérer le magasin ni agir pour CE chantier."""
    if gere_le_magasin(user):
        return
    du_terrain = any(_user_has_or_legacy(user, code) for code in GESTES_DU_TERRAIN)
    if (not du_terrain or installation is None
            or not chantiers_lisibles(company, user).filter(pk=installation.pk).exists()):
        raise PermissionDenied(REFUS_HORS_DE_SON_CHANTIER)


class PeutEchangerUnNumero(IsAnyRole):
    """Le magasin ou le terrain ; SON chantier se juge sur le corps (``exiger_le_droit``)."""

    def has_permission(self, request, view):
        return super().has_permission(request, view) and (
            gere_le_magasin(request.user)
            or any(_user_has_or_legacy(request.user, code) for code in GESTES_DU_TERRAIN))


def gestes_lisibles(company, user):
    """Un compte borné lit les gestes de ses chantiers et ceux de ses mains."""
    from core.scoping import visible_user_ids

    from .models import GesteStock
    gestes = GesteStock.objects.filter(company=company)
    if gere_le_magasin(user) or visible_user_ids(user) is None:
        return gestes
    return gestes.filter(
        Q(created_by=user) | Q(installation__in=chantiers_lisibles(company, user).order_by().values('pk')))
