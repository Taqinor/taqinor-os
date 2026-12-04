"""VNT98 — gardes partagées par plusieurs groupes d'actions de
``FactureViewSet`` (encaissement et rectificatifs), déplacées telles quelles
depuis ``views/facture.py``.
"""
from apps.ventes.gardes_lecture import LectureFactures
from authentication.permissions import (
    HasPermissionOrLegacy, IsResponsableOrAdmin,
)

#: ASEC29 / D-ASEC-1 — LA garde des gestes d'argent : le code ``encaisser``
#: (Administrateur, Directeur, Commercial et Commercial responsable par
#: défaut ; JAMAIS Commercial terrain, Technicien ni Admin RH). Aucune liste
#: de rôles codée ici : le code est la seule source (compte hérité sans rôle
#: fin = palier responsable, comme ``HasPermissionOrLegacy``).
PeutEncaisser = HasPermissionOrLegacy('encaisser')

#: AARG9 (D-AARG-3) — refus d'une émission sans ``encaisser`` (même texte que
#: ``devis_facturation.refus_avant_facturer``).
MOTIF_SANS_ENCAISSER = ("Émettre ou encaisser une facture exige le droit "
                        "d'encaissement.")


class _SeulLeDirecteurAgit:
    """Suppression d'un paiement ou d'un avoir seul (passe-outre du directeur,
    03/12/2026). Ces routes n'existaient pas : la garde d'hier reste celle de
    TOUS (l'équipe reçoit ensuite, dans la vue, le 405 d'hier) ; le seul compte
    qui AGIT, le Directeur, doit en plus porter le droit des gestes d'argent
    (``encaisser`` — ADRG79 : jamais le palier seul)."""

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        from core import passe_outre
        if (passe_outre.est_directeur(request.user)
                and not PeutEncaisser().has_permission(request, view)):
            # Le 403 dit ce qui manque (instance par requête : sans effet sur
            # le message de la garde d'hier).
            self.message = MOTIF_SANS_ENCAISSER
            return False
        return True


class PeutSupprimerAvoir(_SeulLeDirecteurAgit, IsResponsableOrAdmin):
    """Hier : 403 sous le palier responsable, 405 au-dessus."""


class PeutSupprimerPaiement(_SeulLeDirecteurAgit, LectureFactures):
    """Hier : 403 sans la lecture des factures, 405 sinon."""
