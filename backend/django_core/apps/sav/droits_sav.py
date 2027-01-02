"""D7 / D8 — droits SAV partagés (contrats, retours fabricant, suivi d'un
équipement). Le miroir écran est ``features/sav/useDroitBureau.js``."""
from authentication.permissions import (
    HasPermissionOrLegacy, IsAdminRole, IsResponsableOrAdmin, LectureDuModule,
)

#: D7 — relevés et immobilisations : qui gère les tickets OU les équipements.
PeutSaisirSuivi = (HasPermissionOrLegacy('sav_gerer')
                   | HasPermissionOrLegacy('equipement_gerer'))


def est_bureau(user):
    """Rôle historique, administrateur, ou rôle fin qui voit les prix de vente
    ou gère les équipements : tout sauf le Technicien (le
    Technicien responsable gère les équipements)."""
    return bool(
        user.is_superuser or user.is_admin_role
        or not getattr(user, 'role_id', None)
        or user.has_erp_permission('prix_vente_voir')
        or user.has_erp_permission('equipement_gerer'))


class EcritureBureauSav(IsResponsableOrAdmin):
    """D8 — écrire un contrat ou un retour fabricant : fermé au technicien.

    Les gardes actuelles, ET ``est_bureau``."""

    def has_permission(self, request, view):
        return (super().has_permission(request, view)
                and est_bureau(request.user))


def permissions_du_suivi(viewset):
    """Fin du ``get_permissions`` du parc : le suivi (D7), sinon l'admin."""
    if viewset.action in ('downtime', 'cloturer_downtime', 'releves_compteur'):
        return [PeutSaisirSuivi()]
    return [IsAdminRole()]


def permissions_bureau(viewset):
    """``get_permissions`` : le module LIT, le bureau écrit."""
    if viewset.action in ('list', 'retrieve'):
        return [LectureDuModule()]
    return [EcritureBureauSav()]
