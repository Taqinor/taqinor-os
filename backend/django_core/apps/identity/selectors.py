"""Sélecteurs de FONDATION de l'app identité (lecture seule, sans app métier).

Exposés pour que ``authentication`` (app de fondation) puisse consulter l'état
SSO d'une société SANS importer les modèles ``apps.identity`` au niveau module
(import paresseux depuis les vues). Tout est best-effort et FAIL-OPEN : la
moindre incertitude renvoie « ne pas bloquer », pour ne jamais casser un login.
"""
from __future__ import annotations

import logging

logger = logging.getLogger(__name__)


def is_break_glass_active(user) -> bool:
    """Vrai si ``user`` bénéficie d'un accès break-glass en cours (NTSEC22).

    Contourne l'enforce-SSO. Tolère l'absence du modèle ``BreakGlassGrant``
    (livré par NTSEC22) : renvoie alors ``False`` sans jamais lever.
    """
    if user is None or not getattr(user, 'pk', None):
        return False
    # Drapeau simple éventuel (compat) — jamais requis.
    if getattr(user, 'is_break_glass', False):
        return True
    try:
        from django.utils import timezone

        from .models import BreakGlassGrant
    except Exception:
        logger.warning("selectors.is_break_glass_active : erreur ignorée (mode dégradé)", exc_info=True)
        return False
    try:
        now = timezone.now()
        return BreakGlassGrant.objects.filter(
            user_id=user.pk,
            company_id=getattr(user, 'company_id', None),
            revoque_le__isnull=True,
            active_jusqu_a__gt=now,
        ).exists()
    except Exception:
        logger.warning("selectors.is_break_glass_active : erreur ignorée (mode dégradé)", exc_info=True)
        return False


def retrouvera_role_directeur(user) -> bool:
    """D-CHL5-73 — un accès d'urgence non révoqué rendra-t-il à ``user`` un rôle
    de Directeur ? Lu par la réinitialisation du mot de passe : pendant l'accès,
    le compte ne porte plus ce rôle, mais il le retrouve à la révocation."""
    from core.passe_outre import CODE_DROIT

    from .models import BreakGlassGrant
    from apps.roles.services import role_for_company
    roles = BreakGlassGrant.objects.filter(
        user_id=user.pk, revoque_le__isnull=True,
    ).exclude(role_id_avant='').values_list('role_id_avant', 'company_id')
    return any(
        CODE_DROIT in (getattr(role_for_company(role_id, societe), 'permissions', None) or [])
        for role_id, societe in roles)


def local_password_login_blocked(user) -> bool:
    """Vrai si l'utilisateur DOIT passer par le SSO (login local interdit).

    Conditions pour BLOQUER (toutes requises) :
      * ``user`` résolu et NON super-admin ;
      * pas d'accès break-glass en cours ;
      * la société de l'utilisateur a un ``IdentityProvider`` actif avec
        ``enforce_sso=True``.

    FAIL-OPEN : utilisateur inconnu, société sans IdP, ou toute erreur →
    ``False`` (login local inchangé). Aucune société sans SSO n'est affectée.
    """
    if user is None or not getattr(user, 'pk', None):
        return False
    if getattr(user, 'is_superuser', False):
        return False
    if is_break_glass_active(user):
        return False
    company_id = getattr(user, 'company_id', None)
    if not company_id:
        return False
    try:
        from .models import IdentityProvider
        return IdentityProvider.objects.filter(
            company_id=company_id, actif=True, enforce_sso=True,
        ).exists()
    except Exception:
        logger.warning("selectors.local_password_login_blocked : erreur ignorée (mode dégradé)", exc_info=True)
        return False


def permissions_avant_urgence(user):
    """Les permissions que ``user`` portait avant l'accès d'urgence en cours, ou
    ``None`` hors accès d'urgence (et pour qui était déjà administrateur). Ce
    qu'il donne ou crée pendant l'accès lui survit : jamais plus que celles-ci."""
    if getattr(user, 'fin_acces_urgence', True) is None or not getattr(user, 'pk', None):
        return None  # lu avec le compte (``cookie_auth``) : aucun octroi ouvert
    from django.utils import timezone

    from .models import BreakGlassGrant
    from apps.roles.services import role_for_company
    octroi = BreakGlassGrant.objects.filter(
        user_id=user.pk, revoque_le__isnull=True,
        active_jusqu_a__gt=timezone.now()).order_by('created_at', 'pk').first()
    if octroi is None or user.is_superuser:
        return None
    role = role_for_company(octroi.role_id_avant, octroi.company_id)
    if role is None:
        return None if octroi.role_legacy_avant == 'admin' else []
    permissions = list(role.permissions or [])
    return None if 'roles_gerer' in permissions else permissions
