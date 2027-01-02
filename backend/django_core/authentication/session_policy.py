"""NTSEC10 — Politique de session par société (durée absolue / inactivité /
sessions concurrentes).

La CONFIGURATION vit sur ``parametres.CompanyProfile`` (champs additifs, tous à
0 par défaut = inerte). Ce module — dans ``authentication``, la couche qui LIT
ces champs — porte l'APPLICATION runtime : refus de rafraîchissement au-delà de
la durée absolue / d'inactivité, et éviction de la session la plus ancienne
au-delà de la limite concurrente.

Tout est best-effort et FAIL-OPEN : profil absent, valeurs à 0, ou erreur →
comportement historique strictement inchangé (aucune session existante affectée).
"""
from __future__ import annotations

from contextlib import contextmanager
from datetime import timedelta

from django.utils import timezone


# ── AUD408 — révocation effective du jeton d'ACCÈS ────────────────────────
# DÉCISION RETENUE (écrite ici et pas seulement dans ERR87) : plutôt que de
# raccourcir ``ACCESS_TOKEN_LIFETIME`` (qui ne fait que rétrécir une fenêtre
# d'impuissance sans jamais la fermer, et triple le trafic de rafraîchissement),
# chaque jeton d'ACCÈS émis par la voie de connexion porte un claim de SESSION
# (``sid`` = le ``jti`` du refresh, donc l'identifiant de la ligne
# ``UserSession``). ``CookieJWTAuthentication`` le compare à l'état de
# révocation de cette session : les 4 chemins de révocation VOLONTAIRE (logout,
# révocation d'un appareil distant, éviction concurrente, changement de mot de
# passe) posent déjà ``UserSession.revoked = True``, et coupent donc désormais
# l'accès IMMÉDIATEMENT au lieu d'attendre jusqu'à 30 min.
#
# Compatibilité : un jeton SANS ce claim (``AccessToken.for_user`` des scripts,
# tests et outils internes) se comporte exactement comme avant — le claim n'est
# posé que par ``CustomTokenObtainPairSerializer.get_token``. Coût : une seule
# lecture indexée (``UserSession.jti``) par requête portant le claim.
SESSION_CLAIM = 'sid'


def access_session_revoked(validated_token):
    """True si le jeton d'accès porte un claim de session RÉVOQUÉE (AUD408).

    Sans claim (jeton legacy/interne) ou sans ligne ``UserSession``
    correspondante → False : comportement historique inchangé. Une erreur de
    base ne doit PAS être avalée en « non révoqué » (ce serait fail-open sur le
    garde lui-même) : elle remonte et l'authentification échoue.
    """
    sid = validated_token.get(SESSION_CLAIM) if validated_token else None
    if not sid:
        return False
    from authentication.models import UserSession
    return UserSession.objects.filter(jti=sid, revoked=True).exists()


def _policy(company):
    if company is None:
        return None
    try:
        # Référence paresseuse par libellé (même patron que cookie_auth) :
        # aucune arête statique authentication -> apps.parametres (ENF20).
        from django.apps import apps as django_apps
        profile_model = django_apps.get_model('parametres', 'CompanyProfile')
        return profile_model.objects.filter(company=company).first()
    except Exception:
        return None


def _revoke(session):
    """Révoque une session (marque + blackliste son jeton). Best-effort."""
    try:
        from rest_framework_simplejwt.token_blacklist.models import (
            BlacklistedToken, OutstandingToken,
        )
        outstanding = OutstandingToken.objects.filter(jti=session.jti).first()
        if outstanding is not None:
            BlacklistedToken.objects.get_or_create(token=outstanding)
    except Exception:
        pass
    session.revoked = True
    try:
        session.save(update_fields=['revoked'])
    except Exception:
        pass


def refresh_allowed(refresh_raw, user=None):
    """Vrai si le rafraîchissement est autorisé par la politique de session.

    Applique la durée absolue (depuis ``created_at``) et l'inactivité (depuis
    ``last_seen_at``). En cas de dépassement, la session est révoquée et la
    fonction renvoie ``False``. FAIL-OPEN : sans session tracée, sans profil,
    ou avec des seuils à 0, renvoie toujours ``True``.
    """
    try:
        from rest_framework_simplejwt.tokens import RefreshToken

        from authentication.models import UserSession

        token = RefreshToken(refresh_raw)
        # ASEC49 — le refresh tourne (nouveau ``jti``) : la session se retrouve
        # par son claim STABLE ``sid`` (repli ``jti`` pour un jeton non tourné).
        jti = token.get(SESSION_CLAIM) or token.get('jti')
        if not jti:
            return True
        session = UserSession.objects.filter(
            jti=jti).select_related('company').first()
        if session is None:
            return True
        if session.revoked:
            # Session révoquée (logout, appareil, éviction, mot de passe) : un
            # refresh TOURNÉ après la révocation n'est pas dans la liste noire
            # (seul le jeton d'origine l'est) — il est refusé ici.
            return False
        company = session.company or getattr(user, 'company', None)
        profile = _policy(company)
        if profile is None:
            return True
        now = timezone.now()
        abs_hours = getattr(profile, 'session_absolute_hours', 0) or 0
        idle_min = getattr(profile, 'session_idle_minutes', 0) or 0
        if abs_hours and session.created_at and \
                now > session.created_at + timedelta(hours=abs_hours):
            _revoke(session)
            return False
        if idle_min and session.last_seen_at and \
                now > session.last_seen_at + timedelta(minutes=idle_min):
            _revoke(session)
            return False
        # Activité valide : rafraîchir l'horodatage d'inactivité (auto_now).
        try:
            session.save(update_fields=['last_seen_at'])
        except Exception:
            pass
        return True
    except Exception:
        # Tout imprévu → ne jamais casser le rafraîchissement (fail-open).
        return True


def enforce_concurrent_limit(user):
    """Éviction : au-delà de ``max_concurrent_sessions``, révoque les plus
    anciennes sessions actives de ``user`` (best-effort, no-op si 0).
    """
    try:
        if user is None or not getattr(user, 'pk', None):
            return
        profile = _policy(getattr(user, 'company', None))
        limit = getattr(profile, 'max_concurrent_sessions', 0) or 0
        if not limit:
            return
        from authentication.models import UserSession
        active = list(UserSession.objects.filter(
            user=user, revoked=False).order_by('created_at'))
        surplus = len(active) - limit
        for session in active[:max(surplus, 0)]:
            _revoke(session)
    except Exception:
        pass


@contextmanager
def suite_de_seance(jeton, jti):
    """La séance ouverte dans ce bloc (``jti``) CONTINUE celle de ``jeton`` :
    l'ancienne se ferme, la nouvelle garde son heure de début et son dernier
    code vérifié. Basculer de société ne remet aucun compteur à zéro."""
    from authentication.models import UserSession
    sid = jeton.get(SESSION_CLAIM) if jeton else None
    avant = UserSession.objects.filter(jti=sid, revoked=False).first() if sid else None
    if avant is not None:
        _revoke(avant)
    yield
    if avant is not None:
        UserSession.objects.filter(jti=jti).update(
            created_at=avant.created_at, last_mfa_at=avant.last_mfa_at)
