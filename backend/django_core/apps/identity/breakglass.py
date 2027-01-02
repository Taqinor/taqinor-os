"""NTSEC22 — Procédure break-glass auditée (accès d'urgence temporaire).

Élève un compte au rôle Administrateur pour une durée bornée (contourne
``enforce_sso``), journalise l'octroi, notifie tous les Directeurs, et
s'auto-révoque à l'échéance (tâche planifiée, et chaque requête de la personne :
``authentication.cookie_auth``).
"""
from __future__ import annotations

import logging
from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from authentication.journal_comptes import tracer
from apps.roles.services import (
    role_administrateur, role_for_company, role_utilisateur)
from core.conflit_etat import ConflitEtat
from authentication.role_tiers import est_directeur_en_fonction
from core.passe_outre import CODE_DROIT

logger = logging.getLogger(__name__)

#: D-CHL5-73 — refus dit à qui s'accorde l'accès d'urgence.
REFUS_SOI_MEME = (
    "Personne ne s'accorde l'accès d'urgence à soi-même : demandez à un autre "
    'Directeur ou Administrateur de vous l\'accorder.')
CODE_SOI_MEME = 'acces_urgence_soi_meme'
CODE_TERMINE = 'acces_urgence_termine'


def acting_user_has_mfa(user):
    """Vrai si le Directeur agissant a une MFA active (proxy NTSEC9).

    La « MFA récente » stricte relève de NTSEC9 (horodatage de vérification non
    encore tracé) ; on exige a minima que le 2FA (TOTP) soit activé."""
    return bool(getattr(user, 'totp_enabled', False)) or bool(
        getattr(user, 'is_superuser', False))


def grant_break_glass(*, target, motif, duree_minutes, accorde_par):
    """Crée un octroi break-glass et élève ``target`` au rôle Administrateur.

    Fige le rôle antérieur pour restauration. Journalise + notifie les
    Directeurs. Renvoie l'octroi créé. D-CHL5-73 : 403 quand la cible est
    celui qui accorde, Directeur compris."""
    if accorde_par is not None and accorde_par.pk == target.pk:
        from rest_framework.exceptions import PermissionDenied
        raise PermissionDenied({'detail': REFUS_SOI_MEME, 'code': CODE_SOI_MEME})
    from authentication.models import CustomUser

    from .models import BreakGlassGrant

    company = getattr(target, 'company', None)
    grant = BreakGlassGrant.objects.create(
        company=company, user=target, motif=motif,
        accorde_par=accorde_par,
        active_jusqu_a=timezone.now() + timedelta(minutes=duree_minutes),
        role_legacy_avant=target.role_legacy or '',
        role_id_avant=str(target.role_id or ''),
    )
    # D-CHL5-89 — le rôle « Administrateur », jamais « aucun rôle » (qui vaut
    # Directeur). Un Directeur dépanné garde le sien.
    role = None if est_directeur_en_fonction(target) else role_administrateur(company)
    if role is not None:
        target.role_legacy = CustomUser.ROLE_ADMIN
        target.role = role
        target.save(update_fields=['role_legacy', 'role'])

    _audit(company, target, accorde_par,
           f'BREAK_GLASS accordé : {motif[:180]}')
    tracer(accorde_par, target, "Accès d'urgence donné",
           f'{duree_minutes} minutes, motif : {motif}', champ='acces_urgence')
    _notify_directeurs(company, target, accorde_par)
    return grant


def _role_pose_par(grant, target):
    """Le compte porte-t-il encore le rôle posé par CET octroi ? Un Directeur
    n'en a pas reçu, et un rôle changé depuis à la main reste."""
    avant = role_for_company(grant.role_id_avant, target.company_id)
    if target.role_id is None:  # octroi d'avant D-CHL5-89, ou propriétaire hérité
        return bool(grant.role_id_avant) or grant.role_legacy_avant != 'admin'
    if avant is not None and CODE_DROIT in (avant.permissions or []):
        return False
    pose = role_administrateur(target.company)
    return pose is not None and target.role_id == pose.pk


def revoke_break_glass(grant, acteur=None):
    """Révoque un octroi : restaure le rôle antérieur s'il porte encore celui
    de l'octroi, puis horodate la révocation. ``acteur`` : la personne qui
    l'arrête avant l'heure, nommée dans l'historique."""
    if grant.revoque_le is not None:
        return grant
    target = grant.user
    if _role_pose_par(grant, target):
        target.role_legacy = grant.role_legacy_avant or target.role_legacy
        # Rôle d'avant supprimé entre-temps, ou APFS47 : « Utilisateur », jamais
        # « aucun rôle ».
        target.role = (role_for_company(grant.role_id_avant, target.company_id)
                       or role_utilisateur(target.company))
        target.save(update_fields=['role_legacy', 'role'])
    grant.revoque_le = timezone.now()
    grant.save(update_fields=['revoque_le'])
    _audit(grant.company, target, acteur, 'BREAK_GLASS révoqué')
    tracer(acteur, target, "Accès d'urgence terminé",
           "arrêté avant l'heure" if acteur else 'terminé', champ='acces_urgence')
    return grant


@transaction.atomic
def arreter(company, grant_id, acteur):
    """Décision du 02/01/2027 — arrête tout de suite un accès de ``company`` :
    404 s'il n'existe pas, 409 s'il est déjà terminé. La prochaine requête de la
    personne se lit avec son rôle d'avant."""
    from rest_framework.exceptions import NotFound

    from .models import BreakGlassGrant
    grant = BreakGlassGrant.objects.select_for_update().filter(
        company=company, pk=grant_id).first()
    if grant is None:
        raise NotFound("Cet accès d'urgence n'existe pas.")
    if grant.revoque_le is not None:
        raise ConflitEtat({'detail': "Cet accès d'urgence est déjà terminé.",
                           'code': CODE_TERMINE})
    return revoke_break_glass(grant, acteur)


def revoke_expired(company=None, user=None):
    """Révoque les octrois échus non encore révoqués (de ``company``, de
    ``user``). Idempotent, aussi entre deux requêtes simultanées."""
    from .models import BreakGlassGrant
    qs = BreakGlassGrant.objects.filter(
        revoque_le__isnull=True, active_jusqu_a__lte=timezone.now())
    if company is not None:
        qs = qs.filter(company=company)
    if user is not None:
        qs = qs.filter(user_id=user.pk)
    n = echecs = 0
    for grant in qs:
        try:  # ACEL16 — un octroi en échec n'arrête jamais les suivants
            with transaction.atomic():
                if not qs.select_for_update().filter(pk=grant.pk).exists():
                    continue  # une autre requête vient de le faire
                revoke_break_glass(grant)
            n += 1
        except Exception:  # noqa: BLE001 — journalisé et compté (D-ENF22-BLE001)
            echecs += 1
            logger.exception("break-glass : révocation de l'octroi %s en échec", grant.pk)
    if echecs:
        logger.error('break-glass : %d révocation(s) échue(s) en échec', echecs)
    return n


def _audit(company, target, actor, detail):
    try:
        from apps.audit.recorder import record
        from apps.audit.models import AuditLog
        record(AuditLog.Action.SECURITY_ALERT, user=actor, company=company,
               detail=f'{detail} (compte {getattr(target, "username", "?")})')
    except Exception:
        logger.warning("breakglass._audit : erreur ignorée (mode dégradé)", exc_info=True)


def _notify_directeurs(company, target, accorde_par):
    try:
        from apps.notifications.types_evenements import EventType
        from apps.notifications.services import notify, resolve_recipients
        body = ('Accès break-glass accordé à %s par %s.' % (
            getattr(target, 'username', '?'),
            getattr(accorde_par, 'username', 'système')))
        for recipient in resolve_recipients(
                company, EventType.SECURITY_ALERT):
            notify(recipient, EventType.SECURITY_ALERT,
                   'Accès break-glass accordé', body=body,
                   link='/admin/users',
                   company=company, respect_quiet_hours=False)
    except Exception:
        logger.warning("breakglass._notify_directeurs : erreur ignorée (mode dégradé)", exc_info=True)
