"""Qui a le droit de quoi au magasin (L5 Stock, D4, D5, D12, D13).

* ``stock_magasin`` : tout le magasin (charger, rendre, sortir, déplacer, régler) ;
* le technicien : charger et rendre SON chantier seulement
  (portée : ``installations.selectors_portee``).
"""
from rest_framework.exceptions import PermissionDenied

from apps.roles.permissions import CODE_DROIT_MANQUANT
from authentication.permissions import HasPermissionOrLegacy
from core.permissions import _user_has_or_legacy

GERER_LE_MAGASIN = 'stock_magasin'
REFUS_HORS_DE_SON_CHANTIER = 'Ce chantier n’est pas le vôtre : demandez au magasinier ou au bureau.'
REFUS_SORTIE_LIBRE = ('Sortir du stock est réservé au magasin. '
                      'Chargez votre chantier ou demandez au bureau.')


def gere_le_magasin(user):
    """Droit entier sur le magasin (compte hérité sans rôle fin : inchangé)."""
    return _user_has_or_legacy(user, GERER_LE_MAGASIN)


class PeutSortirDuStock(HasPermissionOrLegacy(GERER_LE_MAGASIN)):
    """Garde des sorties et déplacements LIBRES (sans chantier nommé)."""

    message = {'detail': REFUS_SORTIE_LIBRE, 'code': CODE_DROIT_MANQUANT}


def est_son_chantier(user, chantier):
    """Le compte peut-il charger et rendre ``chantier`` ? Le magasin : tous ceux
    de sa société ; les autres : ceux que ``chantiers_du_compte`` leur montre."""
    from apps.installations.selectors_portee import chantiers_du_compte
    qs = type(chantier)._default_manager.filter(
        pk=chantier.pk, company_id=user.company_id)
    return (qs if gere_le_magasin(user) else chantiers_du_compte(qs, user)).exists()


def exiger_son_chantier(user, chantier):
    """403 en clair quand le chantier n'est pas le sien."""
    if not est_son_chantier(user, chantier):
        raise PermissionDenied(
            {'detail': REFUS_HORS_DE_SON_CHANTIER, 'code': CODE_DROIT_MANQUANT})
