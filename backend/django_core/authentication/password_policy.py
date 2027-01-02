"""FG22 — politique de mot de passe & verrouillage de compte, par société.

La politique vit sur ``parametres.CompanyProfile`` (longueur min., complexité,
verrouillage après N échecs, expiration). Tous les défauts sont INERTES :
``min_length=8`` (= Django ; l'équipe a son plancher, ``LONGUEUR_EQUIPE``),
``require_complexity=False``, ``lockout=0`` (off),
``expiry=0`` (jamais). Tant qu'une société n'édite rien, la connexion et le
changement de mot de passe se comportent EXACTEMENT comme avant.

Ces fonctions sont des helpers de fondation (``authentication``) ; elles lisent
le profil via un import paresseux pour ne créer aucun cycle au chargement.
"""
import hashlib
import logging
import re

from django.conf import settings
from django.utils import timezone

logger = logging.getLogger(__name__)


def get_policy(company):
    """Renvoie le ``CompanyProfile`` (politique) pour une société, ou None.

    Best-effort : ne lève jamais (un profil manquant → None → défauts inertes).
    """
    if company is None:
        return None
    try:
        from apps.parametres.models import CompanyProfile
        return CompanyProfile.objects.filter(company=company).first()
    except Exception:
        return None


def _trop_court(minimum):
    return f'Le mot de passe doit comporter au moins {minimum} caractères.'


#: Décidé le 02/01/2027 — plancher des comptes de l'équipe, aucun signe imposé.
#: Vaut au prochain changement : un mot de passe déjà posé continue de servir.
LONGUEUR_EQUIPE = 12


def longueur_minimale(company, user=None):
    """La plus longue des longueurs demandées : Django, la société et, sauf pour
    un client, un fournisseur ou un partenaire, le plancher de l'équipe."""
    from django.contrib.auth.password_validation import get_default_password_validators
    django = [getattr(v, 'min_length', 0) for v in get_default_password_validators()]
    equipe = 0 if getattr(user, 'est_externe', False) else LONGUEUR_EQUIPE
    return max([*django, equipe, getattr(get_policy(company), 'password_min_length', 0) or 0])


def validate_password_policy(password, company):
    """Valide ``password`` contre la politique de ``company``.

    Retourne une liste de messages d'erreur (vide si conforme). Sans profil ou
    avec les défauts inertes, ne renvoie aucune erreur supplémentaire au-delà
    des validateurs Django appelés ailleurs."""
    errors = []
    profile = get_policy(company)
    if profile is None:
        return errors
    min_len = profile.password_min_length or 0
    if min_len and len(password or '') < min_len:
        errors.append(_trop_court(min_len))
    if profile.password_require_complexity:
        checks = [
            (r'[a-z]', 'une minuscule'),
            (r'[A-Z]', 'une majuscule'),
            (r'[0-9]', 'un chiffre'),
            (r'[^A-Za-z0-9]', 'un caractère spécial'),
        ]
        missing = [label for pattern, label in checks
                   if not re.search(pattern, password or '')]
        if missing:
            errors.append(
                'Le mot de passe doit contenir ' + ', '.join(missing) + '.')
    return errors


def validate_new_password(password, company, user=None):
    """AUD402 — point d'entrée UNIQUE pour valider un mot de passe NEUF.

    Combine les validateurs Django (``AUTH_PASSWORD_VALIDATORS``, qui n'étaient
    câblés QUE dans ``ChangePasswordView`` — jamais à la création d'un compte)
    et la politique de société FG22 (``validate_password_policy``). Les trois
    points d'entrée d'un mot de passe neuf (``RegisterCompanyView``,
    ``RegisterSerializer``, ``ChangePasswordView``) passent par ici pour qu'une
    4e divergence ne puisse plus s'installer.

    ``company`` peut être ``None`` (signup public : la société n'existe pas
    encore) → seuls les validateurs Django et le plancher de l'équipe
    s'appliquent.

    Retourne une LISTE de messages (vide si conforme) ; ne lève jamais, pour
    que chaque appelant rende sa propre 400 dans son format.
    """
    from django.contrib.auth.password_validation import validate_password
    from django.core.exceptions import ValidationError as DjValidationError

    if not password:
        return ['Le mot de passe est requis.']
    if not isinstance(password, str):
        # api-fuzz-pr 30/10 — une liste JSON atteignait ``password.lower()``
        # des validateurs Django (AttributeError, 500) : « ne lève jamais ».
        return ['Le mot de passe doit être une chaîne de caractères.']
    # Trop court : une seule phrase, la même pour les deux règles de longueur ;
    # un mot de passe court est presque toujours aussi « trop courant ».
    minimum = longueur_minimale(company, user)
    if len(password) < minimum:
        return [_trop_court(minimum)]
    errors = []
    try:
        validate_password(password, user=user)
    except DjValidationError as exc:
        errors.extend(exc.messages)
    errors.extend(validate_password_policy(password, company))
    return errors


def _cle_plancher(user, ip, nature):
    """ASEC4-revue — clé de cache du plancher pour le couple (compte, IP).

    L'IP (lue par ``core.throttling.ip_de_requete`` chez l'appelant) n'est
    jamais écrite en clair dans le cache : empreinte SHA-256 tronquée. Une IP
    inconnue (appel hors requête) forme son propre seau ``inconnue``."""
    empreinte = hashlib.sha256(
        (ip or 'inconnue').encode('utf-8')).hexdigest()[:32]
    return f'asec4:{nature}:{user.pk}:{empreinte}'


def _plancher_verrouille(user, ip):
    from django.core.cache import cache
    try:
        return bool(cache.get(_cle_plancher(user, ip, 'verrou')))
    except Exception:  # noqa: BLE001 — cache en panne : pas de verrou (D-ENF22-BLE001)
        logger.warning("password_policy : cache indisponible, verrou plancher ignoré", exc_info=True)
        return False


def _cle_verrous(user):
    return f'asec4:verrous:{user.pk}'


def _verrous_plancher(user):
    """TR-36 — verrous plateforme encore posés sur le compte : ``{empreinte:
    fin}``. Registre à part, pour les montrer à un gérant et les lever sans
    connaître l'adresse : il ne décide jamais d'une connexion."""
    from django.core.cache import cache
    try:
        maintenant = timezone.now().timestamp()
        return {cle: fin for cle, fin in (cache.get(_cle_verrous(user)) or {}).items()
                if fin > maintenant}
    except Exception:  # noqa: BLE001 — cache en panne : rien à montrer (D-ENF22-BLE001)
        logger.warning("password_policy : cache indisponible, verrous non lus", exc_info=True)
        return {}


def bloque_jusqua(user):
    """TR-36 — fin du verrou le plus long posé sur ce compte, ou ``None``."""
    from datetime import datetime, timezone as fuseau
    fins = [datetime.fromtimestamp(fin, tz=fuseau.utc)
            for fin in _verrous_plancher(user).values()]
    if user.locked_until and user.locked_until > timezone.now():
        fins.append(user.locked_until)
    return max(fins, default=None)


def debloquer(user):
    """TR-36 — un gérant lève tous les verrous du compte. Ne change ni le seuil
    ni la durée (ASEC4) : les prochains échecs se comptent comme avant."""
    from django.core.cache import cache
    try:
        cache.delete_many([*_verrous_plancher(user), _cle_verrous(user)])
    except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning("password_policy : cache indisponible, verrous non levés", exc_info=True)
    reset_failed_login(user)


def is_locked(user, ip=None):
    """True si le compte est verrouillé pour cette connexion.

    * verrou SOCIÉTÉ (FG22, ``lockout_max_attempts`` > 0) : sur le COMPTE,
      quelle que soit l'IP (``locked_until``) ;
    * plancher PLATEFORME (ASEC4, décision fondateur « verrou par compte+IP »)
      : sur le couple (compte, ``ip``) seulement — le titulaire qui se
      connecte depuis une autre IP n'est pas gêné."""
    locked_until = getattr(user, 'locked_until', None)
    if locked_until and locked_until > timezone.now():
        return True
    if user is None or getattr(user, 'pk', None) is None:
        return False
    return _plancher_verrouille(user, ip)


def _plancher_echec(user, ip):
    """ASEC4-revue — compte un échec du couple (compte, IP) ; True si le
    plancher vient de verrouiller ce couple. Cache Django (Redis en prod,
    comme les throttles) ; panne du cache = pas de verrou (dégradé ouvert,
    comme les throttles)."""
    from django.core.cache import cache
    plancher = int(getattr(settings, 'LOGIN_PLANCHER_ECHECS', 10) or 0)
    if plancher <= 0:
        return False
    minutes = int(getattr(settings, 'LOGIN_PLANCHER_VERROU_MINUTES', 15) or 15)
    cle = _cle_plancher(user, ip, 'echecs')
    try:
        # Échecs CONSÉCUTIFS : remis à 0 au succès (``reset_failed_login``) ;
        # la fenêtre d'un jour borne seulement la durée de vie de la clé.
        if cache.add(cle, 1, timeout=86400):
            compte = 1
        else:
            compte = cache.incr(cle)
        if compte < plancher:
            return False
        verrou, duree = _cle_plancher(user, ip, 'verrou'), minutes * 60
        cache.set(verrou, 1, timeout=duree)
        cache.delete(cle)
        cache.set(_cle_verrous(user), {
            **_verrous_plancher(user), verrou: timezone.now().timestamp() + duree},
            timeout=duree)
        return True
    except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning("password_policy : cache indisponible, compteur plancher ignoré", exc_info=True)
        return False


def register_failed_login(user, ip=None):
    """Compte un échec de connexion.

    * verrou SOCIÉTÉ (FG22) — inchangé : au seuil ``lockout_max_attempts``
      (si > 0), le COMPTE est verrouillé ``lockout_duration_minutes`` ;
    * plancher PLATEFORME (ASEC4) — même quand la société n'a pas armé son
      verrou : ``LOGIN_PLANCHER_ECHECS`` échecs CONSÉCUTIFS depuis la MÊME IP
      verrouillent le couple (compte, IP) ``LOGIN_PLANCHER_VERROU_MINUTES``.
      Aucune exemption (superuser compris)."""
    if user is None:
        return
    profile = get_policy(getattr(user, 'company', None))
    societe = getattr(profile, 'lockout_max_attempts', 0) or 0
    user.failed_login_count = (user.failed_login_count or 0) + 1
    fields = ['failed_login_count']
    verrou_societe = societe > 0 and user.failed_login_count >= societe
    if verrou_societe:
        minutes = getattr(profile, 'lockout_duration_minutes', 15) or 15
        user.locked_until = timezone.now() + timezone.timedelta(
            minutes=minutes)
        user.failed_login_count = 0
        fields = ['failed_login_count', 'locked_until']
    try:
        user.save(update_fields=fields)
    except Exception:
        pass
    verrou_plancher = _plancher_echec(user, ip)
    # FG23 — alerte de sécurité quand un verrou vient d'être posé.
    # Best-effort : journalisée dans le Journal d'activité (action
    # SECURITY_ALERT), visible dans l'onglet « Sécurité » réservé au
    # Directeur. N'élève jamais.
    if verrou_societe or verrou_plancher:
        if verrou_societe:
            detail = (f'Compte verrouillé après {societe} échecs de '
                      'connexion consécutifs.')
        else:
            plancher = int(getattr(settings, 'LOGIN_PLANCHER_ECHECS', 10) or 0)
            detail = (f'Compte verrouillé pour une adresse IP après '
                      f'{plancher} échecs de connexion consécutifs.')
        from .journal_comptes import tracer
        tracer(None, user, 'Connexion bloquée', detail, champ='verrou')
        try:
            # Registre de ``core`` : ce module est atteint depuis ``ventes``,
            # qui n'importe jamais ``apps.audit``.
            from core.audit_registry import record
            record(
                'security_alert', user=user,
                actor_username=user.username,
                company=getattr(user, 'company', None), detail=detail)
        except Exception:
            pass


def reset_failed_login(user, ip=None):
    """Remet le compteur à 0 et lève le verrou (connexion réussie) ; efface
    aussi le compteur plancher du couple (compte, IP)."""
    if user is None:
        return
    try:
        from django.core.cache import cache
        cache.delete(_cle_plancher(user, ip, 'echecs'))
    except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning("password_policy : cache indisponible, compteur plancher non remis à zéro", exc_info=True)
    if (user.failed_login_count or 0) == 0 and user.locked_until is None:
        return
    user.failed_login_count = 0
    user.locked_until = None
    try:
        user.save(update_fields=['failed_login_count', 'locked_until'])
    except Exception:
        pass


def lever_verrou(user, ip=None):
    """TR-15 — la personne a prouvé son adresse et choisi un nouveau mot de
    passe : le verrou du compte et celui du couple (compte, IP) tombent."""
    try:
        from django.core.cache import cache
        verrou = _cle_plancher(user, ip, 'verrou')
        cache.delete(verrou)
        restants = {c: f for c, f in _verrous_plancher(user).items() if c != verrou}
        cache.set(_cle_verrous(user), restants, timeout=86400)
    except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning("password_policy : cache indisponible, verrou non levé", exc_info=True)
    reset_failed_login(user, ip)


def password_expired(user):
    """True si le mot de passe a dépassé la fenêtre d'expiration de la société.

    0 jour = jamais (défaut). Sans ``password_changed_at`` connu, on ne force
    rien (on ne verrouille jamais un compte historique par ancienneté)."""
    profile = get_policy(getattr(user, 'company', None))
    days = getattr(profile, 'password_expiry_days', 0) or 0
    if days <= 0:
        return False
    changed_at = getattr(user, 'password_changed_at', None)
    if changed_at is None:
        return False
    return changed_at < timezone.now() - timezone.timedelta(days=days)
