"""NTSEC13 — Détection nouvel appareil / navigateur inconnu.

À chaque connexion réussie, on calcule une empreinte d'appareil (hash du
``user_agent`` + plateforme) posée sur la ``UserSession``. À la PREMIÈRE
apparition d'une empreinte pour un utilisateur, une ``SECURITY_ALERT`` est
journalisée et l'utilisateur est notifié (« nouvelle connexion depuis un
appareil inconnu »). Best-effort : ne bloque jamais la connexion.
"""
from __future__ import annotations

import hashlib

#: Durée écrite à côté de la case « Ne plus demander de code » (TR-67).
DUREE_CONFIANCE_JOURS = 30


def confiance_ouverte(user):
    """La société de ``user`` laisse-t-elle un appareil ne plus demander le code ?"""
    from apps.parametres.models_company import CompanyProfile
    return CompanyProfile.objects.filter(
        company_id=user.company_id, company__isnull=False,
        allow_device_trust=True).exists()


def case_confiance(user):
    """TR-67 — la durée à écrire à côté de la case, si la société l'ouvre."""
    return {'confiance_jours': DUREE_CONFIANCE_JOURS} if confiance_ouverte(user) else {}


def compute_fingerprint(user_agent, platform=''):
    """Empreinte stable (SHA-256 hex) d'un appareil depuis son UA + plateforme."""
    basis = f'{(user_agent or "").strip()}|{(platform or "").strip()}'.lower()
    if not basis.strip('|'):
        return ''
    return hashlib.sha256(basis.encode('utf-8')).hexdigest()


def note_login_device(user, session, request=None):
    """Pose l'empreinte sur ``session`` et alerte si l'appareil est inconnu.

    Renvoie ``True`` si une alerte « appareil inconnu » a été levée. No-op si
    l'empreinte est vide ou déjà connue pour cet utilisateur.
    """
    try:
        if user is None or session is None:
            return False
        ua = getattr(session, 'user_agent', '') or ''
        platform = ''
        if request is not None:
            platform = request.META.get('HTTP_SEC_CH_UA_PLATFORM', '') or ''
        fp = compute_fingerprint(ua, platform)
        if not fp:
            return False
        from authentication.models import UserSession
        # Empreinte déjà vue sur une AUTRE session de cet utilisateur ?
        known = UserSession.objects.filter(
            user=user, device_fingerprint=fp,
        ).exclude(pk=session.pk).exists()
        session.device_fingerprint = fp
        try:
            session.save(update_fields=['device_fingerprint'])
        except Exception:
            pass
        if known:
            return False
        _alert_new_device(user, session)
        return True
    except Exception:
        return False


def _alert_new_device(user, session):
    company = getattr(user, 'company', None)
    detail = ('Nouvelle connexion depuis un appareil inconnu : %s'
              % (getattr(session, 'user_agent', '') or 'appareil inconnu')[:180])
    try:
        from apps.audit.recorder import record
        from apps.audit.models import AuditLog
        record(AuditLog.Action.SECURITY_ALERT, user=user, company=company,
               detail=detail)
    except Exception:
        pass
    try:
        from .appareils import nom_appareil
        from apps.notifications.types_evenements import EventType
        from apps.notifications.services import notify
        notify(user, EventType.SECURITY_ALERT,
               'Nouvelle connexion depuis un appareil inconnu',
               # NT-09, D-PP-18 — dire quoi faire, et ouvrir ses appareils.
               body=(f'{nom_appareil(session.user_agent)}. Si ce n\'était '
                     'pas vous, déconnectez cet appareil et prévenez tout de '
                     'suite votre Directeur.'),
               link=f'/mes-appareils?alerte={session.pk}',
               company=company, respect_quiet_hours=False)
    except Exception:
        pass
