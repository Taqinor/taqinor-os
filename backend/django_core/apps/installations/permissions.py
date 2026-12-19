"""NTP2P36 — permission FINE sur la décision d'une étape d'approbation d'achat.

``DemandeAchatViewSet.approuver_etape`` (NTP2P2, action ``approuver-etape``)
n'était gardée QUE par le palier grossier hérité (``IsResponsableOrAdmin``) :
tout compte Responsable/Admin pouvait décider une étape du plan d'approbation,
même sans siéger dans le circuit de validation achats. Ce module ajoute le
code fin catalogué par NTP2P36 (``roles.ALL_PERMISSIONS``), EN PLUS de
``IsResponsableOrAdmin`` — jamais à sa place, même patron que
``apps/btp_chantier/permissions.py`` (NTCON26) et ``apps/uxviews/permissions.py``
(NTUX31).

Repli LÉGACY conservé via ``core.permissions._user_has_or_legacy`` : un compte
HÉRITÉ sans ``Role`` fin (palier Responsable/Admin via ``role_legacy``) garde
exactement son accès actuel ; un rôle FIN doit désormais porter le code pour
que la case correspondante soit administrable dans l'éditeur de rôles.
"""
from __future__ import annotations

from rest_framework.permissions import BasePermission

from core.permissions import _user_has_or_legacy

#: Code fin NTP2P36 — inscrit au catalogue ``roles.ALL_PERMISSIONS``.
PERM_APPROUVER_DEMANDE_ACHAT = 'approuver_demande_achat'


class PeutApprouverDemandeAchat(BasePermission):
    """``approuver_demande_achat`` — décider une étape du plan d'approbation
    d'une demande d'achat (NTP2P2, action ``approuver-etape``)."""

    message = (
        "Permission « approuver_demande_achat » requise pour décider une "
        "étape d'approbation d'achat.")

    def has_permission(self, request, view):
        user = getattr(request, 'user', None)
        if not (user and user.is_authenticated):
            return False
        # NTPRT5 — un compte PORTAIL externe n'atteint jamais une route interne.
        if getattr(user, 'portee', 'interne') != 'interne':
            return False
        return _user_has_or_legacy(user, PERM_APPROUVER_DEMANDE_ACHAT)


# ── ACHT1426 / ACHT1432 — décision fondateur du 19/12/2026 ─────────────────
# « Non pas annuler ni modifier, juste remplir les cases. » Le rôle système
# Technicien garde ``installation_gerer`` (il porte ses cases de terrain :
# check-list, photos, séries, réserves, recette, fin de journée, et les actes
# du chantier gardés par ce même code dans ``apps/documents``) ; seuls les
# gestes qui modifient, avancent ou annulent la FICHE lui sont fermés ici.

#: Nom du rôle système visé (``roles.permissions_registre.CANONICAL_SYSTEM_ROLES``).
ROLE_TECHNICIEN = 'Technicien'

#: Actions de ``InstallationViewSet`` qui écrivent la fiche du chantier
#: (champs, dates, équipe, statut/étape), l'annulent, la réactivent ou la
#: réceptionnent : réservées au bureau.
ACTIONS_FICHE_DU_BUREAU = frozenset({
    'create', 'update', 'partial_update', 'creer_depuis_devis',
    'annuler', 'reactiver', 'avancer_etape', 'mise_en_service',
    'reception_definitive', 'planifier_pose',
})


def peut_modifier_la_fiche(user):
    """LA règle unique (garde de l'écriture ET drapeau servi ``peut_modifier``
    des cartes de liste / planning) : ne dépend que du compte, jamais d'un
    chantier — aucune requête par ligne. Faux pour le seul rôle Technicien."""
    if getattr(user, 'is_superuser', False):
        return True
    role = getattr(user, 'role', None) if getattr(user, 'role_id', None) else None
    return getattr(role, 'nom', None) != ROLE_TECHNICIEN


class FicheReserveeAuBureau(BasePermission):
    """Refuse au rôle Technicien les écritures de la fiche du chantier.

    Seul ce rôle est visé (nom du rôle fin) ; aucun autre rôle, ni compte
    hérité sans rôle fin, ni superutilisateur n'est touché — le Directeur
    n'est donc jamais bloqué (``core/passe_outre.py`` inchangé)."""

    message = 'Seul le bureau modifie la fiche du chantier.'

    def has_permission(self, request, view):
        return peut_modifier_la_fiche(getattr(request, 'user', None))
