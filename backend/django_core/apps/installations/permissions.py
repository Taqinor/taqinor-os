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

import copy
from types import SimpleNamespace

from django.core.exceptions import EmptyResultSet
from rest_framework.exceptions import NotAuthenticated, PermissionDenied
from rest_framework.permissions import BasePermission

from core.permissions import _user_has_or_legacy

#: Code fin NTP2P36 — inscrit au catalogue ``roles.ALL_PERMISSIONS``.
PERM_APPROUVER_DEMANDE_ACHAT = 'approuver_demande_achat'


class VoitLeCout(BasePermission):
    """Coût, prix d'achat et marge d'un chantier : le Directeur seul (décision du
    fondateur, 25/12/2026) — la règle du bloc « Coût prévu · dépensé »."""

    message = 'Coût et marge du chantier : réservés au Directeur.'

    def has_permission(self, request, view):
        from .argent_chantier import voit_le_cout
        return voit_le_cout(request.user)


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
    'reception_definitive', 'planifier_pose', 'deplacer_pose',
    # Écrire au client du chantier est un geste du bureau (``peut_ecrire_au_client``).
    'lien_whatsapp',
})


#: Critique tour 3 — gestes du bureau gardés AVANT toute permission d'action
#: (leur permission déclarée, propre à chacun, reste telle quelle) : créer la
#: chaîne d'interventions standard, commander le besoin, supprimer le chantier.
ACTIONS_DU_BUREAU_AVANT_TOUT = frozenset({
    'creer_interventions_standard', 'commander_besoin', 'destroy'})


def peut_modifier_la_fiche(user):
    """LA règle unique (garde de l'écriture ET drapeau servi ``peut_modifier``
    des cartes de liste / planning) : ne dépend que du compte, jamais d'un
    chantier — aucune requête par ligne. Faux pour le seul rôle Technicien."""
    if getattr(user, 'is_superuser', False):
        return True
    role = getattr(user, 'role', None) if getattr(user, 'role_id', None) else None
    return getattr(role, 'nom', None) != ROLE_TECHNICIEN


def peut_ecrire_au_client(user):
    """Le compte peut-il écrire au client depuis la fiche (geste « Envoyer le
    rappel par WhatsApp ») ? La règle de la route ``lien-whatsapp`` : palier
    Responsable, ``installation_gerer``, et le bureau (jamais le Technicien).
    Un bouton n'est donc servi qu'à qui la route répond. Sans compte : non."""
    if not getattr(user, 'is_authenticated', False):
        return False
    return bool(getattr(user, 'is_responsable', False) and peut_modifier_la_fiche(user)
                and _user_has_or_legacy(user, 'installation_gerer'))


class FicheReserveeAuBureau(BasePermission):
    """Refuse au rôle Technicien les écritures de la fiche du chantier.

    Seul ce rôle est visé (nom du rôle fin) ; aucun autre rôle, ni compte
    hérité sans rôle fin, ni superutilisateur n'est touché — le Directeur
    n'est donc jamais bloqué (``core/passe_outre.py`` inchangé)."""

    # Le code machine que la grille des rôles attend de tout refus de droit.
    message = {'detail': 'Seul le bureau modifie la fiche du chantier.',
               'code': 'droit_manquant'}

    def has_permission(self, request, view):
        return peut_modifier_la_fiche(getattr(request, 'user', None))


# ── ACHT1427 — décision fondateur du 19/12/2026 ────────────────────────────
# « Oui, ouvre la lecture des chantiers au commercial, mais restreinte juste
# l'état. » Le Commercial (et le Commercial responsable) entrent dans
# ``InstallationViewSet`` par l'octroi de lecture ``ventes_voir``
# (``roles.permissions_registre.OCTROIS_LECTURE``, APFS28) — aucun code
# ``installations`` ne leur est donné. Ce lecteur ne lit que l'ÉTAT du
# chantier : liste et détail, forme réduite (``serializers_etat``) ; toute
# autre route du module et toute écriture lui répondent 403.

#: La phrase de l'écran et du refus : une seule source.
PHRASE_VUE_ETAT = "Vous voyez l'état du chantier. Le détail est suivi par le bureau."

#: Le corps du 403 servi au lecteur de l'état, partout (code machine compris).
REFUS_VUE_ETAT = {'detail': PHRASE_VUE_ETAT, 'code': 'droit_manquant'}

#: Seules lectures ouvertes au lecteur de l'état (actions de ``InstallationViewSet``).
ACTIONS_DE_L_ETAT = frozenset({'list', 'retrieve'})

#: Seule écriture GARDÉE (décision ASEC11) : le commercial lance le chantier
#: depuis SON devis accepté (DevisList / DevisTab) ; la réponse est servie dans
#: la forme de l'état. Aucune autre écriture.
ECRITURES_DE_L_ETAT = frozenset({'creer_depuis_devis'})

#: Outil de facturation des ventes, servi avant ACHT1427 : même réponse, même portée.
#: ``materiel`` — D-CHL5-10 (décision du 23/12/2026) : « à charger » seulement,
#: sur les chantiers de SES ventes (``materiel_chantiers.materiel_tous_chantiers``).
LECTURES_VENTES_CONSERVEES = frozenset({'a_facturer', 'materiel'})


def lit_seulement_l_etat(user):
    """Vrai pour un rôle fin non administrateur qui ne porte AUCUN code du
    module ``installations`` mais un code d'octroi de lecture des chantiers
    (``ventes_voir``). Ne dépend que du compte : aucune requête par ligne.
    Technicien, Responsable, Directeur, comptes hérités et superutilisateur :
    faux (comportement inchangé)."""
    if (user is None or getattr(user, 'is_superuser', False)
            or getattr(user, 'is_admin_role', False)
            or not getattr(user, 'role_id', None)):
        return False
    from authentication.permissions import codes_du_module
    from apps.roles.permissions_registre import (
        OCTROIS_LECTURE, PERIMETRE_VENTES, perimetre_de)
    # Décision fondateur 19/12/2026 : « Admin Ventes garde tous ses accès ».
    # Il se distingue du Commercial par le PÉRIMÈTRE de son rôle (``ventes``,
    # NTADM20), clé du registre plus sûre que le nom : il retrouve la lecture
    # complète du module qu'il avait avant ACHT1427.
    if perimetre_de(user) == PERIMETRE_VENTES:
        return False
    perms = set(getattr(user.role, 'permissions', None) or [])
    if codes_du_module('installations') & perms:
        return False
    octroi = OCTROIS_LECTURE.get(('installations', 'InstallationViewSet'), ())
    return bool(set(octroi) & perms)


class LectureDeLEtatSeulement(BasePermission):
    """Ne fait que RESTREINDRE (jamais n'ouvre) : pour le lecteur de l'état,
    seules les lectures ``list`` / ``retrieve`` de la vue qui les déclare
    (``actions_de_l_etat``) et la création depuis un devis (ASEC11,
    ``ecritures_de_l_etat``) passent ; tout le reste (autres lectures,
    écritures, autres routes du module) → 403. Tout autre compte : sans effet."""

    message = REFUS_VUE_ETAT

    def has_permission(self, request, view):
        if not lit_seulement_l_etat(getattr(request, 'user', None)):
            return True
        action = getattr(view, 'action', None)
        if request.method == 'POST':
            return action in getattr(view, 'ecritures_de_l_etat', ())
        return (request.method in ('GET', 'HEAD', 'OPTIONS')
                and action in (tuple(getattr(view, 'actions_de_l_etat', ()))
                               + tuple(getattr(view, 'lectures_ventes_conservees', ()))))


class GardesDEntree(BasePermission):
    """Les refus servis AVANT toute permission d'action de la vue chantier :
    le lecteur de l'état (``LectureDeLEtatSeulement``), puis le rôle
    Technicien sur ``ACTIONS_DU_BUREAU_AVANT_TOUT`` (403 ``droit_manquant``).
    ``message`` porte le refus de la garde qui a parlé."""

    def has_permission(self, request, view):
        etat = LectureDeLEtatSeulement()
        if not etat.has_permission(request, view):
            self.message = etat.message
            return False
        if (getattr(view, 'action', None) in ACTIONS_DU_BUREAU_AVANT_TOUT
                and not peut_modifier_la_fiche(getattr(request, 'user', None))):
            self.message = FicheReserveeAuBureau.message
            return False
        return True


def _route_d_ecriture(vue, action, user, methode, corps):
    """La vue d'écriture telle que ``user`` l'appellerait. ``vue`` : la vue en
    cours, ou la CLASSE de celle qui porte la route."""
    route = vue() if isinstance(vue, type) else copy.copy(vue)
    route.action = action
    route.request = SimpleNamespace(
        user=user, method=methode, data=corps or {}, query_params={}, authenticators=())
    return route


def _gardes_passees(garde, *args):
    try:
        garde(*args)
    except (PermissionDenied, NotAuthenticated):
        return False
    return True


def la_route_accepte(vue, action, user, *, methode='POST', corps=None):
    """P411 — ``user`` passe-t-il les gardes de l'ÉCRITURE ``action`` (POST) de
    ``vue`` ? Les gardes de la route elle-même (son ``check_permissions``),
    jamais une copie de leur liste : le drapeau qu'un écran lit pour offrir un
    bouton et le 403 de la route ne peuvent pas diverger. Jugé comme un POST :
    la lecture en cours (GET) passerait pour tout lecteur du module. Ne dit
    rien de l'objet ni de son état : voir ``la_route_ouvre``."""
    route = _route_d_ecriture(vue, action, user, methode, corps)
    return _gardes_passees(route.check_permissions, route.request)


def les_objets_ouverts(vue, action, user, pks, *, methode='POST', corps=None, lues=None):
    """Parmi ``pks``, ceux que l'écriture ``action`` de ``vue`` accepte de
    ``user`` : ses gardes (403) ET sa portée (404), lue dans le
    ``get_queryset`` de la route. UNE requête de portée pour toute une page,
    aucune si les gardes refusent ; ``lues`` (dict) garde les portées déjà
    lues, pour juger plusieurs actions des mêmes ``pks``. L'état de l'objet
    (409) n'est pas jugé."""
    pks = {pk for pk in pks if pk is not None}
    route = _route_d_ecriture(vue, action, user, methode, corps)
    if not pks or not _gardes_passees(route.check_permissions, route.request):
        return set()
    portee = (route.get_queryset().prefetch_related(None).order_by()
              .filter(pk__in=pks).values_list('pk', flat=True))
    lues = {} if lues is None else lues
    try:
        cle = str(portee.query)
    except EmptyResultSet:
        return set()
    if cle not in lues:
        lues[cle] = frozenset(portee)
    return set(lues[cle])


def la_route_ouvre(vue, action, user, objet, *, methode='POST', corps=None, lues=None):
    """Le même jugement pour UN objet, garde d'objet de la route comprise
    (``check_object_permissions``) : faux ⇔ la route répond 403 ou 404."""
    return objet.pk in les_objets_ouverts(
        vue, action, user, [objet.pk], methode=methode, corps=corps, lues=lues,
    ) and garde_d_objet_passee(vue, action, user, objet, methode=methode, corps=corps)


def garde_d_objet_passee(vue, action, user, objet, *, methode='POST', corps=None):
    route = _route_d_ecriture(vue, action, user, methode, corps)
    return _gardes_passees(route.check_object_permissions, route.request, objet)
