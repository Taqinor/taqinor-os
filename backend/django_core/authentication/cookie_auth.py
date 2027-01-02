"""
Authentification JWT via httpOnly cookie.
Remplace la lecture du token dans l'en-tete Authorization.
"""
import re
import logging

from django.contrib.auth import get_user_model
from drf_spectacular.extensions import OpenApiAuthenticationExtension
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.tokens import AccessToken
from rest_framework_simplejwt.exceptions import TokenError, InvalidToken

logger = logging.getLogger(__name__)


# AUD404 — nom du claim de session d'impersonation, MIROIR de
# `apps.adminops.impersonation_service.CLAIM_SESSION`. Il est redéclaré ici — et
# pas importé — parce que `authentication` est une app de FONDATION : importer
# `impersonation_service` fait remonter, par
# `adminops → notifications.services → {ventes, sav, stock, crm, reporting}`, une
# chaîne qui casse le contrat import-linter « the core foundation app imports
# downward only » (mesuré : 5 contrats rouges). Le registre d'applications Django
# donne le modèle sans créer la moindre arête d'import. La divergence des deux
# constantes est interdite par un test dédié dans `apps/adminops/tests/`.
_IMPERSONATION_CLAIM = 'imp'


def _impersonation_revoquee(validated_token):
    """True si le jeton porte un claim de session d'impersonation qui n'est
    PLUS active (terminée, refusée, expirée, consentement retiré).

    FAIL-CLOSED : un claim présent dont la ligne de session est introuvable est
    traité comme révoqué — un jeton d'impersonation sans session vivante ne doit
    jamais authentifier. Aucune requête pour un jeton ordinaire (sans claim).
    """
    session_id = validated_token.get(_IMPERSONATION_CLAIM) \
        if validated_token else None
    if not session_id:
        return False
    from django.apps import apps as django_apps
    session_model = django_apps.get_model('adminops', 'SessionImpersonation')
    demande = session_model.objects.select_related('initiee_par').filter(pk=session_id).first()
    if demande is None or not demande.est_active():
        return True
    # Le support qui l'a ouverte doit encore pouvoir se connecter, et l'être.
    from .selectors import peut_se_connecter
    support = demande.initiee_par
    return support is None or not peut_se_connecter(support) or not (
        support.is_superuser or support.is_taqinor_support)


#: Gestes qui ouvriraient, depuis une session d'assistance, un accès qui lui
#: survit (nouveaux jetons sans la marque, compte, rôle, secret, clé).
_DURABLES = tuple(f'/api/django/{chemin}/' for chemin in (
    'auth/switch-company', 'auth/2fa', 'auth/change-password', 'register',
    'users', 'roles', 'identity', 'publicapi', 'adminops/impersonation'))


def refuser_geste_durable_en_assistance(request, validated):
    """403 : une session d'assistance regarde et répare, elle ne laisse aucun
    accès derrière elle."""
    chemin = getattr(request, 'path', '') or ''
    if (validated.get(_IMPERSONATION_CLAIM)
            and request.method not in ('GET', 'HEAD', 'OPTIONS')
            and chemin.startswith(_DURABLES) and not chemin.endswith('/terminer/')):
        from rest_framework.exceptions import PermissionDenied
        raise PermissionDenied({
            'code': 'session_assistance',
            'detail': "Une session d'assistance ne change ni les comptes, ni les "
                      "rôles, ni les clés, ni la société : demandez-le à la personne."})


def _comptes():
    """Le compte, sa société, son rôle et la fin de son accès d'urgence le plus
    ancien encore ouvert, en UNE requête."""
    from django.apps import apps as django_apps
    from django.db.models import OuterRef, Subquery
    octrois = django_apps.get_model('identity', 'BreakGlassGrant').objects.filter(
        user_id=OuterRef('pk'), revoque_le__isnull=True).order_by('active_jusqu_a')
    return get_user_model().objects.select_related('company', 'role').annotate(
        fin_acces_urgence=Subquery(octrois.values('active_jusqu_a')[:1]))


def _sans_acces_urgence_echu(user):
    """L'accès d'urgence finit à l'heure dite, sans attendre la tâche planifiée :
    le rôle d'avant est rendu AVANT de répondre. S'il ne peut pas l'être, 401."""
    from django.utils import timezone
    if user.fin_acces_urgence is None or user.fin_acces_urgence > timezone.now():
        return user
    from importlib import import_module
    import_module('apps.identity.breakglass').revoke_expired(user=user)
    user = _comptes().get(pk=user.pk)
    if user.fin_acces_urgence is not None and user.fin_acces_urgence <= timezone.now():
        raise AuthenticationFailed("L'accès d'urgence est terminé.")
    return user


#: Nocturne 24/10/2026 (api-fuzz-full : 304 constats « accepted schema-violating »,
#: en-tête Authorization au format violé mais réponse 200 par le cookie) — la
#: seule forme admise d'un en-tête Authorization PRÉSENT : « Bearer <token68> ».
_BEARER_BIEN_FORME = re.compile(r'^Bearer [A-Za-z0-9\-._~+/]+=*$')


def refuser_societe_suspendue(user):
    """SCA18 — 403 si la société EFFECTIVE de ``user`` n'est pas active. Le code
    stable laisse l'écran s'arrêter une fois, au lieu d'un avis par appel."""
    from rest_framework.exceptions import PermissionDenied
    company = getattr(user, 'company', None)
    if (company is not None and not user.is_superuser
            and not getattr(company, 'est_operationnel', True)):
        raise PermissionDenied({
            'code': 'societe_suspendue',
            'detail': "L'accès de votre société est suspendu."})


class CookieJWTAuthentication(BaseAuthentication):
    """
    Lit le JWT depuis le cookie httpOnly 'access_token'.
    Fallback sur l'en-tete Authorization: Bearer pour la compatibilite
    avec les clients qui n'utilisent pas les cookies (ex: scripts, tests).
    """

    def authenticate(self, request):
        # 1. Cookie httpOnly (prioritaire — inaccessible au JavaScript)
        cookie_present = 'access_token' in request.COOKIES
        token = (request.COOKIES.get('access_token') or '').strip()
        auth_header = request.META.get('HTTP_AUTHORIZATION', '')

        # Nocturne 24/10/2026 — un en-tête Authorization PRÉSENT qui n'est pas
        # « Bearer <jeton> » est un justificatif MAL FORMÉ : 401, jamais ignoré
        # au profit du cookie (fermé par défaut ; le front n'envoie jamais
        # d'en-tête Authorization, l'API publique a ses propres classes).
        # api-fuzz-full 41825184761 (PUT sav/tickets/{id}/, 200) : un en-tête
        # PRÉSENT mais VIDE (« Authorization: ») passait — présence, pas valeur.
        if 'HTTP_AUTHORIZATION' in request.META \
                and not _BEARER_BIEN_FORME.match(auth_header):
            raise AuthenticationFailed(
                'En-tête Authorization mal formé : « Bearer <jeton> » attendu.')

        # ENF2 (C4) — un cookie `access_token` PRÉSENT MAIS VIDE est un
        # justificatif invalide, pas une absence : il ne doit JAMAIS être
        # remplacé en silence par l'en-tête Bearer de la même requête (le fuzz
        # du 07/10 : « API accepts invalid authentication », ~800 cas — un
        # cookie forgé vide + un Bearer valide passait). Seul, sans autre
        # justificatif, il équivaut à aucun cookie (anonyme, inchangé : un
        # navigateur qui vient de recevoir `delete_cookie` ne casse pas les
        # routes publiques) ; c'est le REPLI qui est refusé.
        if cookie_present and not token and auth_header.startswith('Bearer '):
            raise AuthenticationFailed(
                'Cookie access_token vide : justificatif invalide.')

        # 2. Fallback Bearer token (backward compat) — seulement sans cookie.
        if not token and not cookie_present:
            if auth_header.startswith('Bearer '):
                token = auth_header.split(' ', 1)[1].strip()

        if not token:
            return None

        # Mémo PAR REQUÊTE : trois middlewares (modules, contexte tenant,
        # politique réseau) puis DRF ré-authentifient la MÊME requête — sans
        # mémo, chacun relisait l'utilisateur (un SELECT de plus à chaque
        # fois). Seul un succès complet (toutes les gardes ci-dessous passées)
        # est mémorisé, pour CE jeton et CETTE requête uniquement.
        porteur = getattr(request, '_request', request)
        memo = getattr(porteur, '_taqinor_jwt_auth', None)
        from .permissions import exiger_mot_de_passe_change_hors_sortie

        if memo is not None and memo[0] == token:
            user, validated = memo[1]
            from authentication.active_company import set_active_company_id
            set_active_company_id(user.company_id)
            exiger_mot_de_passe_change_hors_sortie(request, user)  # APFS3
            return memo[1]

        try:
            validated = AccessToken(token)
        except (TokenError, InvalidToken):
            raise AuthenticationFailed('Token invalide ou expire.')

        User = get_user_model()
        try:
            user = _sans_acces_urgence_echu(_comptes().get(pk=validated['user_id']))
        except User.DoesNotExist:
            raise AuthenticationFailed('Utilisateur introuvable.')

        from .selectors import peut_se_connecter
        if not peut_se_connecter(user):
            raise AuthenticationFailed("L'accès de ce compte est terminé."
                                       if user.is_active else 'Compte desactive.')

        # AUD408 — révocation EFFECTIVE du jeton d'accès. Jusqu'ici logout,
        # révocation d'une session distante, éviction concurrente et changement
        # de mot de passe ne blacklistaient que le REFRESH : le jeton d'accès
        # déjà émis continuait d'authentifier jusqu'à 30 min après une
        # révocation pourtant affichée comme effective — y compris pour un
        # appareil distant qui ne reçoit littéralement aucune réponse. On
        # consulte l'état de la session portée par le claim ``sid``.
        from .session_policy import access_session_revoked
        if access_session_revoked(validated):
            raise AuthenticationFailed(
                'Session révoquée. Reconnectez-vous.')

        # AUD404 — coupe-circuit RÉEL des sessions d'impersonation (NTADM22).
        # `terminer()` ne posait que `terminee_le` en base : le jeton d'accès
        # déjà émis pour le support restait valable jusqu'à 30 min, avec accès
        # complet à toute la société, alors que le bandeau affichait « session
        # terminée ». Le lookup existait depuis toujours dans
        # `impersonation_service.session_depuis_requete()`, mais SEULEMENT pour
        # l'audit et l'affichage — jamais comme garde d'authentification.
        # Ne coûte une requête que pour un jeton PORTANT le claim (jamais sur le
        # chemin d'un utilisateur ordinaire).
        if _impersonation_revoquee(validated):
            raise AuthenticationFailed(
                "Session d'assistance terminée ou expirée.")
        refuser_geste_durable_en_assistance(request, validated)

        # XPLT19 — société ACTIVE : si le jeton porte un claim
        # ``active_company_id`` et que l'utilisateur est bien membre de cette
        # société, on borne CETTE requête à la société choisie en posant
        # ``user.company`` sur l'instance fraîche de la requête (jamais un
        # ``save()`` : le FK d'attache n'est pas modifié). Sans claim ou pour un
        # compte mono-société, ``user.company`` reste sa société d'attache —
        # comportement byte-identique. Toute revendication non autorisée est
        # ignorée (repli sur la société d'attache) : aucune fuite cross-société.
        from authentication.active_company import (
            ACTIVE_COMPANY_CLAIM, resolve_active_company,
            set_active_company_id,
        )
        claimed = None
        try:
            claimed = validated.get(ACTIVE_COMPANY_CLAIM)
        except Exception:  # noqa: BLE001 — jeton sans le claim (legacy/for_user) (D-ENF22-BLE001)
            logger.debug("cookie_auth : claim de société active illisible", exc_info=True)
            claimed = None
        if claimed is not None and claimed != user.company_id:
            active = resolve_active_company(user, claimed)
            if active is not None:
                # APFS61 — la société d'ATTACHE reste lisible (prédicat
                # ``est_operateur_plateforme``) après la bascule.
                user._company_id_attache = user.company_id
                user.company = active
        set_active_company_id(user.company_id)

        # SCA18 — statut tenant appliqué ICI (et non dans un middleware) : la
        # société est déjà jointe (select_related) donc le contrôle coûte ZÉRO
        # requête, là où un middleware devait ré-authentifier (double SELECT
        # utilisateur par requête — le budget YOPSB13 l'a attrapé). On borne
        # la société EFFECTIVE (post-switch XPLT19) ; superuser exempté ; les
        # chemins /auth/ et /token/ restent joignables (cycle de vie du jeton
        # — le refresh porte sa propre garde SCA18 côté vue).
        path = getattr(request, 'path', '') or ''
        if not path.startswith(('/api/django/auth/', '/api/django/token/')):
            refuser_societe_suspendue(user)

        try:
            porteur._taqinor_jwt_auth = (token, (user, validated))
        except AttributeError:  # pragma: no cover - requête sans __dict__
            pass
        exiger_mot_de_passe_change_hors_sortie(request, user)  # APFS3
        return (user, validated)

    def authenticate_header(self, request):
        return 'Bearer realm="api"'


class CookieJWTAuthenticationScheme(OpenApiAuthenticationExtension):
    """YAPIC6 — décrit `CookieJWTAuthentication` dans le schéma OpenAPI.

    Sans cette extension, drf-spectacular émettait « could not resolve
    authenticator » sur CHAQUE vue (1244 avertissements uniques, ~66 % du
    bruit du schéma) et le document ne portait AUCUN `securitySchemes` — donc
    ni Swagger ni un client généré ne savaient comment s'authentifier.

    Elle est définie ici (et non dans un module `schema.py` séparé) parce que
    drf-spectacular n'enregistre une extension que si son module est importé :
    la poser à côté de la classe cible garantit l'enregistrement dès que
    l'authenticator lui-même est chargé.
    """

    target_class = 'authentication.cookie_auth.CookieJWTAuthentication'
    # ENF2 (C4) — DEUX schémas, en alternative (OU) : le cookie httpOnly
    # `access_token` (porteur primaire du navigateur) ET l'en-tête
    # `Authorization: Bearer <jwt>` (scripts, intégrations, CI api-fuzz), tous
    # deux acceptés par `authenticate()`. Ne déclarer que le cookie laissait le
    # Bearer hors contrat : un outil de contrôle (Schemathesis) ne savait pas
    # que l'en-tête ÉTAIT un justificatif et concluait « accepte les requêtes
    # sans authentification » sur chaque route protégée.
    name = ['cookieJWT', 'bearerJWT']

    def get_security_requirement(self, auto_schema):
        # Liste de requirements = alternative OU (un dict à deux clés serait un
        # ET : « cookie ET Bearer exigés », faux).
        return [{'cookieJWT': []}, {'bearerJWT': []}]

    def get_security_definition(self, auto_schema):
        return [
            {
                'type': 'apiKey',
                'in': 'cookie',
                'name': 'access_token',
                'description': (
                    "JWT d'accès porté par le cookie httpOnly `access_token` "
                    "(prioritaire). Un cookie présent mais vide accompagné "
                    "d'un Bearer est refusé (401) — jamais de repli silencieux."
                ),
            },
            {
                'type': 'http',
                'scheme': 'bearer',
                'bearerFormat': 'JWT',
                'description': (
                    "Même JWT d'accès dans l'en-tête "
                    "`Authorization: Bearer <jwt>` (scripts, intégrations), "
                    "lu seulement en l'absence de cookie `access_token`."
                ),
            },
        ]
