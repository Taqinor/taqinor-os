"""Services de la gouvernance des accès (NTSEC19).

Génération des items d'une campagne (un par compte du périmètre) et
attestation/révocation. Une révocation retire le rôle via
``apps.roles.services`` — jamais d'import direct de ``roles.models``.
"""
from __future__ import annotations

import re

from django.utils import timezone


def users_in_scope(campaign):
    """Comptes de la société entrant dans le périmètre de la campagne."""
    from authentication.models import CustomUser
    qs = CustomUser.objects.filter(company=campaign.company, is_active=True)
    if campaign.perimetre == campaign.Perimetre.ROLE and campaign.perimetre_ref:
        # api-fuzz-full 24/10 : le schéma publie ``perimetre_ref`` comme un
        # texte libre ; un identifiant de rôle illisible (ou hors entier 32
        # bits) ne désigne aucun rôle -> périmètre vide, jamais un 400/500.
        ref = campaign.perimetre_ref
        if not re.fullmatch(r'[0-9]{1,10}', ref) or int(ref) > 2147483647:
            return qs.none()
        qs = qs.filter(role_id=int(ref))
    return qs


def generate_items(campaign):
    """Crée un ``AccessReviewItem`` par compte du périmètre (idempotent).

    Renvoie le nombre d'items créés. Chaque item fige un instantané du rôle
    courant (``role_snapshot``)."""
    from .models import AccessReviewItem
    created = 0
    existing = set(
        AccessReviewItem.objects.filter(campagne=campaign)
        .values_list('user_id', flat=True))
    for user in users_in_scope(campaign):
        if user.pk in existing:
            continue
        snapshot = {'role_id': user.role_id,
                    'role_nom': getattr(user.role, 'nom', '')
                    if user.role_id else ''}
        AccessReviewItem.objects.create(
            company=campaign.company, campagne=campaign, user=user,
            role_snapshot=snapshot)
        created += 1
    return created


def attester(item, *, decision, reviewer, commentaire=''):
    """Enregistre la décision d'un manager sur un item.

    ``decision=revoque`` retire le rôle de l'utilisateur via
    ``apps.roles.services`` (scopé société). Renvoie l'item mis à jour."""
    from .models import AccessReviewItem

    if decision == AccessReviewItem.Decision.REVOQUE:
        _exiger_revocation_permise(reviewer, item.user)
    item.decision = decision
    item.reviewer = reviewer
    item.commentaire = commentaire or ''
    item.decided_at = timezone.now()
    item.save(update_fields=[
        'decision', 'reviewer', 'commentaire', 'decided_at'])

    if decision == AccessReviewItem.Decision.REVOQUE:
        from apps.roles.services import remove_role_from_user
        role_id = (item.role_snapshot or {}).get('role_id') or item.user.role_id
        avant = item.user.role.nom if item.user.role else '—'
        if remove_role_from_user(item.user, role_id, acteur=reviewer):
            from authentication.journal_comptes import tracer
            tracer(reviewer, item.user, 'Rôle retiré à la revue des accès',
                   item.user.role.nom, champ='role', avant=avant)
    return item


def _exiger_revocation_permise(acteur, cible):
    """APUB4 — même garde que l'écran Comptes (``UserViewSet.update``) : rang
    de la cible (``peut_gerer``), compte protégé, dernier propriétaire."""
    from rest_framework.exceptions import PermissionDenied
    from apps.roles.services import role_utilisateur
    from authentication.role_tiers import (
        MESSAGES_REFUS_GESTION, exiger_retrait_directeur, peut_gerer)
    if cible.est_externe:
        raise PermissionDenied("Ce compte est celui d'un client, d'un fournisseur ou d'un "
                               "partenaire : désactivez-le, son rôle ne se retire pas.")
    ok, code = peut_gerer(acteur, cible)
    if not ok:
        raise PermissionDenied(MESSAGES_REFUS_GESTION[code])
    if cible.is_protected:
        raise PermissionDenied('Ce compte propriétaire est protégé : il ne '
                               'peut pas être rétrogradé ni désactivé.')
    if cible.est_dernier_proprietaire():
        raise PermissionDenied('Impossible de rétrograder le dernier propriétaire : '
                               "le système doit toujours garder un administrateur.")
    exiger_retrait_directeur(acteur, cible, role_utilisateur(cible.company))  # D-CHL5-89


_CHAMP_REVUE = 'constats:revus'


def noter_revue(acteur):
    """TR-74 — « Revu le, par » : une ligne au journal des changements."""
    from apps.parametres.models import SettingsAuditLog
    SettingsAuditLog.log_change(
        company=acteur.company, user=acteur, section='utilisateurs',
        field=_CHAMP_REVUE, field_label='Constats sur les comptes', old=None, new='revus')


def derniere_revue(company):
    from apps.parametres.journal_lisible import nom_de
    from apps.parametres.models import SettingsAuditLog
    ligne = (SettingsAuditLog.objects.filter(
        company=company, section='utilisateurs', field=_CHAMP_REVUE)
        .select_related('user').order_by('-timestamp').first())
    return {'revu_le': ligne.timestamp if ligne else None,
            'revu_par': nom_de(ligne.user) if ligne else None}
