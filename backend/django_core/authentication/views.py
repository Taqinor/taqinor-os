from django.conf import settings
from django.http import HttpResponse
from django.utils.text import slugify
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    OpenApiParameter, extend_schema, extend_schema_view, inline_serializer,
)
from rest_framework import generics, permissions, serializers as drf_serializers, viewsets, status
from rest_framework.decorators import action
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.renderers import (
    BrowsableAPIRenderer, JSONRenderer, StaticHTMLRenderer,
)
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.exceptions import TokenError
from .corps_requetes import (
    CalendrierHegirienRequete, LangueInterfaceRequete, MobileHomeRouteRequete,
    REPONSES_AVATAR_REFUS, REPONSES_REINIT, REQUETE_AVATAR, REQUETE_REINIT,
    mot_de_passe_du_corps, statut_refus_avatar, statut_refus_mot_de_passe,
    ID_COMPTE, REPONSE_400_COMPTE, SCHEMA_PATCH_HEGIRIEN, SCHEMA_PATCH_LANGUE, SwitchCompanyRequete,
    TwoFactorDisableRequete, TwoFactorEnableRequete, nom_requetable, role_demande,
)
from .models import CustomUser, Company, UserSession
from .serializers import (
    MeSerializer,
    RegisterSerializer,
    UserCreationSerializer,
    UserModificationSerializer,
    UserSerializer,
    CompanySerializer,
    CustomTokenObtainPairSerializer,
    UserSessionSerializer,
)
from rest_framework.settings import api_settings
from .services import (
    exiger_compte_conserve, exiger_identifiant, exiger_sortie_directeur,
)
from .throttles import (
    ChangementMotDePasseThrottle,
    Desactivation2FAThrottle,
    LoginRateThrottle,
    RegisterRateThrottle,
)
from authentication.permissions import IsAdminRole, IsAdminOrResponsableTier, est_operateur_plateforme  # noqa: E501
from core.throttling import CookieRefreshThrottle

# ── Stratégie CSRF des cookies d'authentification (ERR45) ────────────────────
# Les jetons JWT sont posés en cookies ``httpOnly`` (jamais lisibles par JS, ce
# qui neutralise le vol de jeton par XSS). La protection CSRF des mutations
# authentifiées par cookie repose sur DEUX barrières complémentaires :
#   1. ``SameSite=Lax`` — le navigateur n'attache PAS ces cookies aux requêtes
#      cross-site qui changent l'état (POST/PUT/PATCH/DELETE déclenchés depuis un
#      autre site), ce qui bloque les CSRF classiques. Notre API n'expose AUCUNE
#      mutation en GET, donc Lax offre la même barrière anti-CSRF que Strict pour
#      les écritures, tout en envoyant le cookie sur les navigations top-level.
#      MOTIF DU PASSAGE STRICT→LAX (bug iOS connu) : WebKit n'attache PAS les
#      cookies ``SameSite=Strict`` à la requête de DÉMARRAGE quand on lance la PWA
#      depuis l'écran d'accueil (cold-launch). Conséquence avec Strict : l'app
#      s'ouvrait déconnectée ET le refresh silencieux (cookie ``refresh_token``)
#      ne partait pas non plus → re-login forcé à chaque ouverture sur iPhone.
#      Lax corrige ce comportement (le cookie part sur la navigation de lancement)
#      sans rouvrir de fenêtre CSRF sur les écritures. NE PAS repasser à 'None'
#      sans un flux de jeton CSRF explicite (double-submit / X-CSRFToken).
#   2. ``Secure`` en production (cookies HTTPS uniquement) — posé via
#      ``_cookie_secure(request)`` ci-dessous (ASEC52), renforcé par ``SESSION/CSRF_COOKIE_SECURE``
#      et ``SECURE_SSL_REDIRECT`` dans settings/prod.py.
# Le frontend est servi depuis le même site eTLD+1 que l'API en production. Le
# test ``tests_hardening.test_auth_cookies_are_samesite_lax_and_httponly``
# verrouille cette valeur pour qu'un relâchement silencieux casse la CI.
_COOKIE_SAMESITE = 'Lax'


def _cookie_secure(request=None):
    """ASEC52 — attribut ``Secure`` des cookies d'authentification, décidé PAR
    REQUÊTE (avant : ``not settings.DEBUG`` figé au chargement — or la prod
    tourne en ``DEBUG=True`` sur ``settings.dev``, donc ses cookies JWT
    partaient SANS ``Secure``).

    1. ``AUTH_COOKIE_SECURE`` posé (env ``1``/``0``) ⇒ il décide, toujours ;
    2. sinon la requête arrivée en HTTPS au bord (``request.is_secure()``, via
       ``SECURE_PROXY_SSL_HEADER`` + ``X-Forwarded-Proto`` relayé par nginx
       depuis Caddy) ⇒ ``Secure`` ;
    3. sinon ``not DEBUG`` (comportement historique : ``settings.prod`` reste
       toujours ``Secure``, le développement HTTP local reste fonctionnel).
    """
    explicite = getattr(settings, 'AUTH_COOKIE_SECURE', None)
    if explicite is not None:
        return bool(explicite)
    if request is not None:
        try:
            if request.is_secure():
                return True
        except Exception:
            pass
    return not settings.DEBUG


_ACCESS_MAX_AGE = int(
    settings.SIMPLE_JWT['ACCESS_TOKEN_LIFETIME'].total_seconds()
)
_REFRESH_MAX_AGE = int(
    settings.SIMPLE_JWT['REFRESH_TOKEN_LIFETIME'].total_seconds()
)


def _set_auth_cookies(response, access, refresh=None, request=None):
    """Positionne les cookies httpOnly sur la reponse Django."""
    secure = _cookie_secure(request)
    response.set_cookie(
        'access_token', access,
        max_age=_ACCESS_MAX_AGE,
        httponly=True,
        secure=secure,
        samesite=_COOKIE_SAMESITE,
        path='/',
    )
    if refresh:
        response.set_cookie(
            'refresh_token', refresh,
            max_age=_REFRESH_MAX_AGE,
            httponly=True,
            secure=secure,
            samesite=_COOKIE_SAMESITE,
            path='/',
        )


def _clear_auth_cookies(response):
    """Supprime les cookies d'authentification."""
    response.delete_cookie('access_token', path='/')
    response.delete_cookie('refresh_token', path='/')


# NTSEC14 — durée par défaut de confiance d'un appareil (« se souvenir 30 j »).
_DEVICE_TRUST_DAYS = 30


def _maybe_trust_device(user, request, response):
    """NTSEC14 — si la connexion demande « faire confiance à cet appareil » et
    que la société l'autorise (``CompanyProfile.allow_device_trust``), enregistre
    un ``TrustedDevice`` (jeton opaque tiré au sort) et pose le cookie httpOnly
    ``device_trust_id``. Best-effort : n'échoue jamais le login. Inerte tant que
    la société n'a pas activé l'option (défaut) ou que rien n'est demandé."""
    try:
        if user is None:
            return
        data = getattr(request, 'data', {}) or {}
        if not data.get('trust_device'):
            return
        company = getattr(user, 'company', None)
        if company is None:
            return
        from apps.parametres.models_company import CompanyProfile
        profile = (
            CompanyProfile.objects
            .filter(company=company)
            .only('allow_device_trust')
            .first()
        )
        if not (profile and profile.allow_device_trust):
            return
        import secrets
        from datetime import timedelta
        from django.utils import timezone as _tz
        from apps.identity.models import TrustedDevice

        token = secrets.token_urlsafe(48)
        now = _tz.now()
        max_age = _DEVICE_TRUST_DAYS * 24 * 3600
        TrustedDevice.objects.create(
            user=user,
            company=company,
            device_fingerprint=token,
            approuve_le=now,
            expire_le=now + timedelta(days=_DEVICE_TRUST_DAYS),
            approuve_par=user,
            label=(request.META.get('HTTP_USER_AGENT', '') or '')[:200],
        )
        response.set_cookie(
            'device_trust_id', token,
            max_age=max_age,
            httponly=True,
            secure=_cookie_secure(request),
            samesite=_COOKIE_SAMESITE,
            path='/',
        )
    except Exception:
        pass


def _client_ip(request):
    """Adresse IP du client — ASEC15 : LA primitive ``ip_de_requete`` (saut
    de confiance de X-Forwarded-For), jamais le premier saut choisi par
    l'appelant. ``None`` quand illisible (champ ``UserSession.ip`` nullable)."""
    from core.throttling import ip_de_requete
    return ip_de_requete(request) or None


def _refresh_jti(refresh_raw):
    """Clé de la ligne ``UserSession`` d'un refresh brut (ou None).

    ASEC49 — le refresh TOURNE à chaque rafraîchissement (nouveau ``jti``) ;
    l'identifiant STABLE de la session est le claim ``sid`` (= ``jti`` de la
    connexion), repli sur ``jti`` pour un jeton jamais tourné."""
    if not refresh_raw:
        return None
    try:
        token = RefreshToken(refresh_raw)
    except TokenError:
        return None
    from .session_policy import SESSION_CLAIM
    return token.get(SESSION_CLAIM) or token.get('jti')


def _record_session(user, refresh_raw, request):
    """Crée (best-effort) une ligne ``UserSession`` pour une connexion réussie.

    Tracée par le ``jti`` du jeton de rafraîchissement, scopée à l'utilisateur et
    à sa société (jamais depuis le corps de la requête). N'échoue jamais la
    connexion : toute erreur est avalée."""
    try:
        jti = _refresh_jti(refresh_raw)
        if not jti or user is None:
            return
        # NTSEC9 — si la connexion a franchi un second facteur (2FA TOTP actif),
        # la MFA vient d'être vérifiée : on horodate la session pour le step-up.
        from django.utils import timezone as _tz
        mfa_at = _tz.now() if getattr(user, 'totp_enabled', False) else None
        session = UserSession.objects.create(
            user=user,
            company=getattr(user, 'company', None),
            jti=jti,
            user_agent=(request.META.get('HTTP_USER_AGENT', '') or '')[:400],
            ip_address=_client_ip(request),
            last_mfa_at=mfa_at,
        )
        # NTSEC13 — empreinte d'appareil + alerte « appareil inconnu » à la
        # première apparition (best-effort, jamais bloquant).
        try:
            from .device import note_login_device
            note_login_device(user, session, request)
        except Exception:
            pass
        # NTSEC10 — limite de sessions concurrentes : au-delà du plafond
        # société, évincer la (les) session(s) la (les) plus ancienne(s).
        try:
            from .session_policy import enforce_concurrent_limit
            enforce_concurrent_limit(user)
        except Exception:
            pass
    except Exception:
        pass


def _blacklist_refresh_jti(jti):
    """Blackliste le jeton de rafraîchissement portant ``jti`` (best-effort).

    S'appuie sur l'app ``token_blacklist`` (présente dans INSTALLED_APPS) : on
    retrouve l'``OutstandingToken`` émis pour ce jti et on crée son entrée
    blacklistée. Sans correspondance (jeton jamais sorti via la voie standard),
    la révocation repose alors uniquement sur la suppression de la session."""
    try:
        from rest_framework_simplejwt.token_blacklist.models import (
            OutstandingToken, BlacklistedToken,
        )
        outstanding = OutstandingToken.objects.filter(jti=jti).first()
        if outstanding is not None:
            BlacklistedToken.objects.get_or_create(token=outstanding)
    except Exception:
        pass


# ── Login ──────────────────────────────────────────────────────
_ERREUR_AUTH = inline_serializer('ErreurAuthentification', {
    'detail': drf_serializers.CharField(required=False),
    'code': drf_serializers.CharField(required=False),
})


@extend_schema_view(post=extend_schema(
    responses={
        200: CustomTokenObtainPairSerializer,
        401: _ERREUR_AUTH, 403: _ERREUR_AUTH,
    }))
class CustomTokenObtainPairView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer
    throttle_classes = [LoginRateThrottle]

    @staticmethod
    def _refus_apres_mot_de_passe(user, ip=None):
        """ASEC14 — 403 ``sso_required`` (NTSEC4 : IdP actif avec
        ``enforce_sso`` ; super-admin et break-glass exemptés par le
        sélecteur) — appelé UNIQUEMENT après un mot de passe correct. None
        sinon. ``compte_verrouille`` ne subsiste ici que pour une course
        (verrou posé pendant la requête) : un compte déjà verrouillé reçoit le
        401 générique AVANT toute vérification (ASEC14-revue)."""
        from .password_policy import is_locked
        if user is None:
            return None
        if is_locked(user, ip):
            return Response(
                {'detail': 'Compte temporairement verrouillé après trop de '
                           'tentatives. Réessayez plus tard.',
                 'code': 'compte_verrouille'},
                status=status.HTTP_403_FORBIDDEN,
            )
        try:
            from apps.identity.selectors import local_password_login_blocked
            if local_password_login_blocked(user):
                return Response(
                    {'detail': 'Connexion via SSO obligatoire pour cette '
                               'société.', 'sso_required': True,
                     'code': 'sso_required'},
                    status=status.HTTP_403_FORBIDDEN,
                )
        except Exception:
            pass
        return None

    def post(self, request, *args, **kwargs):
        from rest_framework.exceptions import ValidationError
        from .password_policy import (
            register_failed_login, reset_failed_login,
        )
        # FG22 — compte résolu par username (insensible à la casse) pour le
        # compteur d'échecs. ASEC14 — le VERROU et le SSO OBLIGATOIRE ne sont
        # plus annoncés AVANT le mot de passe (ils révélaient l'existence et
        # l'état du compte) : sans le bon mot de passe, inconnu / faux / SSO
        # donnent le même 401 ; avec le bon mot de passe,
        # ``_refus_apres_mot_de_passe`` répond 403 ``sso_required``. Un compte
        # VERROUILLÉ reçoit le même 401, bon mot de passe ou non (ASEC14-revue).
        raw_uname0 = str((request.data.get('username') if hasattr(request.data, 'get') else '')
                         or '').strip()  # ERR fuzz : liste/nul → 400, pas 500
        locked_user = CustomUser.objects.filter(  # NUL : jamais en base (500) → 400 DRF
            username__iexact=raw_uname0).first() if nom_requetable(raw_uname0) else None
        # ASEC4-revue — le plancher plateforme verrouille le couple
        # (compte, IP) : IP lue par LA primitive (ADOC79).
        from core.throttling import ip_de_requete
        ip = ip_de_requete(request)
        # Double authentification (2FA, N96) : si le mot de passe est bon mais
        # qu'un code TOTP est requis/invalide, on renvoie une réponse 401 au
        # contour stable (`otp_required: true`) que le frontend sait gérer —
        # sans divulguer l'état 2FA d'un compte avant que le mot de passe soit
        # validé.
        from rest_framework.exceptions import AuthenticationFailed
        # ASEC14-revue (décision fondateur « même réponse que faux ») : compte
        # verrouillé (société, ou couple compte+IP) → le mot de passe n'est
        # PAS vérifié ; on rend EXACTEMENT le 401 d'un mauvais mot de passe
        # et la tentative est comptée.
        from .password_policy import is_locked
        if locked_user is not None and is_locked(locked_user, ip):
            register_failed_login(locked_user, ip)
            raise AuthenticationFailed(
                self.get_serializer().error_messages['no_active_account'],
                'no_active_account')
        try:
            response = super().post(request, *args, **kwargs)
        except AuthenticationFailed:
            # ASEC4 — mauvais mot de passe : simplejwt lève AuthenticationFailed
            # (401), jamais ValidationError — ce chemin n'était PAS compté, le
            # verrou FG22 restait mort. Compté ici (compte connu uniquement ;
            # identifiant inconnu → même 401, même corps).
            if locked_user is not None:
                register_failed_login(locked_user, ip)
            raise
        except ValidationError as exc:
            detail = exc.detail if isinstance(exc.detail, dict) else {}
            if detail.get('otp_required'):
                # ASEC14 — ``otp_required`` = mot de passe PROUVÉ : le verrou
                # et le SSO obligatoire peuvent être annoncés maintenant.
                refus = self._refus_apres_mot_de_passe(locked_user, ip)
                if refus is not None:
                    return refus
                # ASEC4 — un code OTP FAUX (présenté après un bon mot de passe)
                # est un échec compté ; l'absence de code (premier aller du
                # formulaire 2FA) ne l'est pas.
                if locked_user is not None \
                        and str(request.data.get('otp') or '').strip():
                    register_failed_login(locked_user, ip)
                msg = detail.get('detail')
                if isinstance(msg, (list, tuple)):
                    msg = msg[0] if msg else None
                msg = str(msg) if msg else 'Double authentification requise.'
                corps = {'otp_required': True, 'detail': msg}
                code_err = detail.get('code')
                if isinstance(code_err, (list, tuple)):
                    code_err = code_err[0] if code_err else None
                if code_err:
                    corps['code'] = str(code_err)  # ASEC5 — otp_deja_utilise
                return Response(corps, status=status.HTTP_401_UNAUTHORIZED)
            # FG22 — échec d'identifiants : compte le tentative ratée et
            # verrouille au seuil société. No-op si le verrouillage est off.
            if locked_user is not None:
                register_failed_login(locked_user, ip)
            raise
        if response.status_code == 200:
            access = response.data.pop('access', None)
            refresh = response.data.pop('refresh', None)
            # ASEC14 — mot de passe (et OTP) prouvés : verrou / SSO obligatoire
            # annoncés ici ; les jetons émis ne sont jamais remis (refresh
            # blacklisté best-effort).
            refus = self._refus_apres_mot_de_passe(locked_user, ip)
            if refus is not None:
                try:
                    RefreshToken(refresh).blacklist()
                except Exception:
                    pass
                return refus
            _set_auth_cookies(response, access, refresh, request=request)
            # ERR92 — sur un login RÉUSSI, résoudre l'objet utilisateur depuis
            # le username (insensible à la casse), source d'autorité.
            raw_uname = str(request.data.get('username') or '').strip()
            u = CustomUser.objects.filter(username__iexact=raw_uname).first()
            # FG22 — connexion réussie : remet à zéro le compteur d'échecs et
            # lève tout verrou éventuel. No-op si rien n'était posé.
            reset_failed_login(u, ip)
            # FG22 — expiration du mot de passe : si dépassée (société l'a
            # activée), on arme la rotation forcée à cette session (le frontend
            # lit must_change_password dans /auth/me/). Inerte si expiry=0.
            try:
                from .password_policy import password_expired
                if u is not None and not u.must_change_password \
                        and password_expired(u):
                    u.must_change_password = True
                    u.save(update_fields=['must_change_password'])
            except Exception:
                pass
            # Sessions actives (N96) — tracer cette connexion par le jti du
            # jeton de rafraîchissement. Best-effort, ne bloque jamais le login.
            _record_session(u, refresh, request)
            # NTSEC14 — device trust (« se souvenir de cet appareil »), opt-in
            # société. Best-effort ; inerte sans demande ni opt-in.
            _maybe_trust_device(u, request, response)
            # Journal d'activité (Feature G) — connexion réussie. Best-effort.
            try:
                from apps.audit.recorder import record
                from apps.audit.models import AuditLog
                actor = u.username if u is not None else raw_uname
                # AUDIT-LOGIN-PORTAIL — ce même endpoint sert aussi le login
                # des comptes PORTAIL externes (client/fournisseur/partenaire,
                # `portee != 'interne'`) : sans ce drapeau, leurs connexions
                # étaient journalisées indistinctement des connexions internes,
                # invisibles au filtre `via_portail=True` (NTPRT7, réservé
                # Directeur — `apps/audit/views.py`). Même littéral que
                # `core.permissions.ScopedPermission`/`_user_has_or_legacy`.
                record(AuditLog.Action.LOGIN, user=u, actor_username=actor,
                       company=getattr(u, 'company', None), detail='Connexion',
                       via_portail=getattr(u, 'portee', 'interne') != 'interne')
            except Exception:
                pass
            # NTSEC12 — détection « impossible travel » (best-effort, jamais
            # bloquant ; inerte sans base géo GeoLite2).
            try:
                from apps.identity.anomaly import detect_impossible_travel
                detect_impossible_travel(u, _client_ip(request))
            except Exception:
                pass
        return response


# ── Refresh cookie ──────────────────────────────────────────────
class CookieTokenRefreshView(APIView):
    """
    Renouvelle le access_token depuis le cookie refresh_token.
    Le client n'a pas besoin d'envoyer quoi que ce soit dans le body.
    """
    permission_classes = [permissions.AllowAny]
    # ASEC17 — plafond anonyme par IP sur le rafraîchissement par cookie.
    throttle_classes = [CookieRefreshThrottle]
    # AUD408 — cette vue ne lit QUE le cookie refresh (jamais ``request.user``).
    # Sans cette ligne, le cookie d'accès d'une session révoquée ferait échouer
    # l'authentification par défaut AVANT le corps de la vue, et le client
    # recevrait « Session révoquée » au lieu du 401 « refresh invalide » qui
    # décrit sa vraie situation. Le contrôle de révocation reste porté par le
    # refresh (blacklist) et par ``session_policy``.
    authentication_classes = []

    @extend_schema(request=None, responses={
        200: inline_serializer('TokenRafraichi', {
            'detail': drf_serializers.CharField()}),
        401: _ERREUR_AUTH, 403: _ERREUR_AUTH,
    })
    def post(self, request):
        refresh_raw = request.COOKIES.get('refresh_token')
        if not refresh_raw:
            return Response(
                {'detail': 'Refresh token manquant.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        access, new_refresh, refus = _rafraichir(refresh_raw)
        if refus is not None:
            # ASEC49 — un refresh DÉJÀ TOURNÉ (liste noire) rejoué ne doit pas
            # effacer les cookies : dans une course entre deux onglets, le
            # navigateur porte déjà le NOUVEAU couple posé par l'onglet gagnant
            # — l'effacer déconnecterait tous les onglets. Le 401 suffit.
            if not _refresh_deja_tourne(refresh_raw):
                _clear_auth_cookies(refus)
            return refus
        response = Response({'detail': 'Token rafraichi.'})
        _set_auth_cookies(response, access, new_refresh, request=request)
        return response


def _refresh_deja_tourne(refresh_raw):
    """Vrai si ce refresh est en liste noire (déjà tourné / révoqué).

    Décodage SANS vérification : ne sert qu'à décider de NE PAS effacer les
    cookies (geste d'ergonomie), jamais à autoriser quoi que ce soit."""
    try:
        from rest_framework_simplejwt.token_blacklist.models import (
            BlacklistedToken,
        )
        jti = RefreshToken(refresh_raw, verify=False).get('jti')
        return bool(jti) and BlacklistedToken.objects.filter(
            token__jti=jti).exists()
    except Exception:
        return False


def _rafraichir(refresh_raw):
    """ASEC49 — LA politique de rafraîchissement, commune aux deux routes
    (cookie ``/auth/token/refresh/`` et corps ``/token/refresh/``) : jamais
    deux politiques.

    Renvoie ``(access, nouveau_refresh, None)`` ou ``(None, None, réponse de
    refus)``. Contrôles, dans l'ordre : jeton valide et non blacklisté ;
    compte désactivé (TR-02, 401) ;
    société suspendue (SCA18, 403) ; politique de session société (NTSEC10 :
    durée absolue / inactivité, session révoquée → 401). Puis ROTATION
    (``ROTATE_REFRESH_TOKENS``) : l'ancien refresh est mis en liste noire, un
    NOUVEAU refresh (nouveau ``jti``, MÊME ``exp`` — la borne de 7 jours depuis
    la connexion reste) est émis ; un rejeu de l'ancien lève ``TokenError`` →
    401. Le claim ``sid`` (AUD408) — l'identifiant STABLE de la ligne
    ``UserSession`` — est conservé d'une rotation à l'autre (posé depuis le
    ``jti`` d'origine s'il manquait), si bien que révocation, durée absolue et
    step-up retrouvent toujours la session.
    """
    try:
        token = RefreshToken(refresh_raw)
    except TokenError:
        return None, None, Response(
            {'detail': 'Refresh token invalide ou expire.'},
            status=status.HTTP_401_UNAUTHORIZED,
        )
    u = None
    # SCA18 — un tenant suspendu/en fermeture ne peut plus rafraîchir un
    # jeton émis avant sa suspension : on rejette au refresh (message FR).
    # Superuser (support) exempté. Tenant actif inchangé.
    try:
        uid = token.get('user_id')
        u = CustomUser.objects.select_related('company').filter(
            pk=uid).first() if uid else None
        if u is not None and not u.is_active:
            # TR-02 — vaut aussi pour un jeton sans ligne ``UserSession``, que
            # la révocation des séances ne peut pas atteindre.
            return None, None, Response(
                {'detail': 'Ce compte est désactivé.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        if (u is not None and not u.is_superuser
                and u.company is not None
                and not u.company.est_operationnel):
            return None, None, Response(
                {'detail': 'Ce compte société est suspendu.'},
                status=status.HTTP_403_FORBIDDEN,
            )
    except Exception:
        pass
    # NTSEC10 — politique de session : refuser le refresh au-delà de la
    # durée absolue / d'inactivité configurée par la société (inerte si
    # non configurée). La session dépassée est révoquée côté serveur.
    try:
        from .session_policy import refresh_allowed
        if not refresh_allowed(refresh_raw, u):
            return None, None, Response(
                {'detail': 'Session expirée par la politique de '
                           'sécurité. Reconnectez-vous.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )
    except Exception:
        pass
    from .session_policy import SESSION_CLAIM
    rotation = settings.SIMPLE_JWT.get('ROTATE_REFRESH_TOKENS', False)
    if rotation and not token.get(SESSION_CLAIM):
        # Jeton émis hors de ``get_token`` (2FA, SSO…) : on ancre la session
        # sur son ``jti`` d'origine AVANT d'en changer.
        token[SESSION_CLAIM] = token.get('jti')
    access_token = token.access_token
    # XPLT19 — le claim ``active_company_id`` du refresh n'est PAS recopié
    # d'office sur l'access dérivé (simplejwt ne propage que les claims
    # enregistrés). On le reporte explicitement pour que la société active
    # choisie survive au rafraîchissement transparent (sinon elle
    # retomberait sur la société d'attache toutes les 30 min).
    from authentication.active_company import ACTIVE_COMPANY_CLAIM
    active = token.get(ACTIVE_COMPANY_CLAIM)
    if active is not None:
        access_token[ACTIVE_COMPANY_CLAIM] = active
    access = str(access_token)
    if not rotation:
        return access, None, None
    if settings.SIMPLE_JWT.get('BLACKLIST_AFTER_ROTATION', False):
        try:
            token.blacklist()
        except AttributeError:  # app token_blacklist absente
            pass
    token.set_jti()
    token.set_iat()
    return access, str(token), None


@extend_schema_view(post=extend_schema(
    responses={
        200: inline_serializer('TokenRafraichiCorps', {
            'access': drf_serializers.CharField(),
            'refresh': drf_serializers.CharField(required=False),
        }),
        401: _ERREUR_AUTH, 403: _ERREUR_AUTH,
    }))
class BodyTokenRefreshView(TokenRefreshView):
    """ASEC49 — route historique ``/api/django/token/refresh/`` (refresh dans
    le CORPS). Gardée (contrat OpenAPI publié) mais soumise à la MÊME politique
    que la route cookie via ``_rafraichir`` : rotation + liste noire, société
    suspendue, durée absolue / inactivité de session. Réponse simplejwt
    inchangée : ``{"access": …, "refresh": …}``."""

    throttle_classes = [CookieRefreshThrottle]

    def post(self, request, *args, **kwargs):
        data = request.data if isinstance(request.data, dict) else {}
        refresh_raw = data.get('refresh')
        if not refresh_raw or not isinstance(refresh_raw, str):
            return Response(
                {'detail': 'Refresh token manquant.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        access, new_refresh, refus = _rafraichir(refresh_raw)
        if refus is not None:
            return refus
        corps = {'access': access}
        if new_refresh:
            corps['refresh'] = new_refresh
        return Response(corps)


# ── XPLT19 — Bascule de société active (accès multi-sociétés) ──────
class SwitchCompanyView(APIView):
    """POST /api/django/auth/switch-company/ — change la société ACTIVE.

    Corps : ``{"company_id": <id>}``. Autorisé UNIQUEMENT si l'utilisateur est
    membre de la société cible (société d'attache OU ``societes_autorisees``).
    Un compte mono-société ne peut donc PAS switcher (403). Sur succès, on
    réémet des jetons (access + refresh) portant le claim ``active_company_id``
    de la société choisie, et on journalise la bascule dans l'audit. Toutes les
    requêtes ultérieures sont alors bornées à la nouvelle société active."""
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [JSONParser]

    @extend_schema(
        request=SwitchCompanyRequete,
        responses=inline_serializer('SwitchCompanyReponse', {
            'detail': drf_serializers.CharField(),
            'company_id': drf_serializers.IntegerField(),
            'company_nom': drf_serializers.CharField(),
        }))
    def post(self, request):
        user = request.user
        entree = SwitchCompanyRequete(data=request.data)
        entree.is_valid(raise_exception=True)
        company_id = entree.validated_data['company_id']
        # Garde d'appartenance STRICTE : jamais de switch vers une société non
        # autorisée (défense contre l'escalade cross-tenant).
        if not user.peut_basculer_vers(company_id):  # APFS66 — membre ET un rôle dans la cible
            return Response(
                {'detail': "Vous n'êtes pas membre de cette société ou n'y avez aucun rôle."},
                status=status.HTTP_403_FORBIDDEN,
            )
        cible = Company.objects.filter(pk=company_id).first()
        if cible is None:
            return Response(
                {'detail': 'Société introuvable.'},
                status=status.HTTP_404_NOT_FOUND,
            )
        # Réémet des jetons portant le claim de société active choisie. On passe
        # par le même ``get_token`` que le login (mêmes claims), puis on écrase
        # le claim de société active sur le refresh ET l'access (l'access dérivé
        # ne recopie pas les claims personnalisés tout seul).
        from authentication.active_company import ACTIVE_COMPANY_CLAIM
        refresh = CustomTokenObtainPairSerializer.get_token(user)
        refresh[ACTIVE_COMPANY_CLAIM] = company_id
        access = refresh.access_token
        access[ACTIVE_COMPANY_CLAIM] = company_id
        response = Response({
            'detail': 'Société active changée.',
            'company_id': company_id,
            'company_nom': cible.nom,
        })
        _set_auth_cookies(response, str(access), str(refresh), request=request)
        # Sessions actives (N96) — le nouveau refresh est tracé/révocable comme
        # une connexion. Best-effort, ne bloque jamais le switch.
        _record_session(user, str(refresh), request)
        # Journal d'activité — bascule de société active (best-effort).
        try:
            from apps.audit.recorder import record
            from apps.audit.models import AuditLog
            record(
                AuditLog.Action.SWITCH_COMPANY, user=user,
                company=cible,
                detail=f'Société active → {cible.nom} (#{company_id}).',
            )
        except Exception:
            pass
        return response


# ── Inscription d'un utilisateur dans une entreprise existante ─
@extend_schema(request=RegisterSerializer, responses={201: RegisterSerializer, 400: REPONSE_400_COMPTE})
class RegisterView(APIView):  # ENF15 : création pure, ni queryset ni liste — pas une vue « générique »
    """Admin cree un utilisateur dans sa propre entreprise."""
    permission_classes = [IsAdminRole]
    throttle_classes = [RegisterRateThrottle]

    def post(self, request):
        from apps.roles.models import Role
        ctx = {'request': request, 'format': self.format_kwarg, 'view': self,
               'company': request.user.company}
        role_id = getattr(request.data, 'get', lambda k: None)('role')
        if role_id and request.user.company:
            try:
                ctx['role'] = Role.objects.get(
                    pk=role_id,
                    company=request.user.company,
                )
            except (Role.DoesNotExist, ValueError, TypeError):  # 400 via sérialiseur
                ctx['role'] = None
        serializer = RegisterSerializer(data=request.data, context=ctx)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_201_CREATED)


def _create_system_roles(company):
    """Create the canonical system roles for a newly created company (Feature D).

    Seeds the seven roles + the two legacy ones; returns {nom: Role}.

    Idempotent ET auto-réparateur (N103) : si une ligne du même nom préexiste
    avec ``est_systeme=False`` (rôle personnalisé qui a heurté le nom canonique),
    on la promeut en rôle système. Sans cela, un « Directeur »/« Administrateur »
    laissé ``est_systeme=False`` résoudrait à tort au palier limité et perdrait
    l'accès aux écrans Utilisateurs/Rôles. Additif : ne supprime jamais une ligne
    et ne touche pas aux permissions déjà posées."""
    from apps.roles.models import Role
    from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
    roles = {}
    for nom, perms in CANONICAL_SYSTEM_ROLES:
        role, created = Role.objects.get_or_create(
            company=company,
            nom=nom,
            defaults={'permissions': list(perms), 'est_systeme': True},
        )
        if not created and not role.est_systeme:
            role.est_systeme = True
            role.save(update_fields=['est_systeme'])
        roles[nom] = role
    return roles


# ── Creation d'une nouvelle entreprise (onboarding SaaS) ───────
class RegisterCompanyView(APIView):  # ENF15 : endpoint d'action, aucun queryset
    """
    POST /api/django/auth/register-company/
    Cree une nouvelle entreprise + un administrateur.
    Endpoint public pour l'onboarding SaaS.
    """
    permission_classes = [permissions.AllowAny]
    throttle_classes = [RegisterRateThrottle]

    @extend_schema(request=RegisterSerializer,
                   responses={201: RegisterSerializer})
    def post(self, request):
        # ASEC13 / D-ASEC-2 — inscription libre PARQUÉE par défaut : éteinte,
        # l'endpoint répond 404 et ne crée rien (même drapeau que la demande
        # d'inscription N101, ``apps/adminops/views_signup.py``).
        if not getattr(settings, 'TENANT_SIGNUP_ENABLED', False):
            return Response({'detail': 'Introuvable.'},
                            status=status.HTTP_404_NOT_FOUND)
        company_nom = request.data.get('company_nom', '').strip()
        username = request.data.get('username', '').strip()
        password = request.data.get('password', '')
        email = request.data.get('email', '').strip()

        errors = {}
        if not company_nom:
            errors['company_nom'] = ["Ce champ est requis."]
        if not username:
            errors['username'] = ["Ce champ est requis."]
        if not password:
            errors['password'] = ["Ce champ est requis."]
        # ASEC13 — e-mail obligatoire et valide (propriétaire joignable).
        if not email:
            errors['email'] = ["Ce champ est requis."]
        else:
            from django.core.exceptions import ValidationError as DjValidationError
            from django.core.validators import validate_email
            try:
                validate_email(email)
            except DjValidationError:
                errors['email'] = ["Adresse e-mail invalide."]
        if errors:
            return Response(errors, status=status.HTTP_400_BAD_REQUEST)

        if CustomUser.objects.filter(username=username).exists():
            return Response(
                {'username': ["Ce nom d'utilisateur est deja utilise."]},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # AUD402 — force de mot de passe à la CRÉATION (jusqu'ici seul
        # ``ChangePasswordView`` câblait AUTH_PASSWORD_VALIDATORS : un signup
        # public passait avec « 1 »). Validé AVANT de créer la société, pour
        # qu'un refus ne laisse aucune Company orpheline. La société n'existe
        # pas encore → pas de politique FG22 applicable, seuls les validateurs
        # Django (dont la longueur minimale) s'appliquent ici.
        from .password_policy import validate_new_password
        password_errors = validate_new_password(
            password, None,
            user=CustomUser(username=username, email=email),
        )
        if password_errors:
            return Response(
                {'password': password_errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        slug_base = slugify(company_nom) or 'company'
        slug = slug_base
        i = 1
        while Company.objects.filter(slug=slug).exists():
            slug = f"{slug_base}-{i}"
            i += 1

        # ASEC13 — création ATOMIQUE du noyau (société, profil, rôles,
        # propriétaire) : une erreur après la société ne laisse rien derrière.
        # Le gabarit et les hooks (best-effort, isolés) suivent hors du bloc.
        from django.db import transaction
        from apps.parametres.models import CompanyProfile
        with transaction.atomic():
            company = Company.objects.create(nom=company_nom, slug=slug)
            CompanyProfile.objects.get_or_create(
                company=company,
                defaults={'nom': company_nom},
            )

            roles = _create_system_roles(company)
            # Le propriétaire fondateur de la nouvelle société est Directeur
            # (accès total + Journal d'activité), pour qu'il y ait au moins un
            # Directeur.
            admin_role = roles['Directeur']

            user = CustomUser.objects.create_user(
                username=username,
                email=email,
                password=password,
                role_legacy=CustomUser.ROLE_ADMIN,
                role=admin_role,
                company=company,
            )
            # XPLT19 — la société d'attache est aussi la première société
            # autorisée (membre). Un compte mono-société démarre donc avec
            # {sa société}.
            user.societes_autorisees.add(company, through_defaults={'role': admin_role})  # APFS66

        # SOL10 — gabarit de tenant « Solaire » : compose l'existant (modules
        # rares éteints SOL8, plan de licence Solaire SOL9, rôles types,
        # STRUCTURE de catalogue solaire, cartes de tableau de bord solaires).
        # Appelé APRÈS le CompanyProfile (le gabarit y pose le plan) et sur le
        # chemin de CRÉATION uniquement — jamais via `core.signup_hooks`, que
        # `seed_company` rejoue sur une société EXISTANTE (backfill interdit).
        # Léger : aucun produit n'est seedé ici (catalogue produit = opt-in).
        from .tenant_templates import appliquer_gabarit_solaire
        appliquer_gabarit_solaire(company, user=user)

        # SCA20 — seeds « à la création d'une société » migrés en HOOKS
        # idempotents (types d'activité + niveaux de relance historiques, PLUS
        # le catalogue produit désormais seedé). Chaque app enregistre son hook
        # dans son apps.py ready() ; la vue ne les connaît pas. Best-effort : un
        # hook KO n'empêche jamais la création de la société.
        from core.signup_hooks import run_signup_hooks
        run_signup_hooks(company, user=user)

        return Response({
            'detail': 'Entreprise creee avec succes.',
            'company_id': company.id,
            'company_nom': company.nom,
            'username': user.username,
        }, status=status.HTTP_201_CREATED)


# ── Profil courant ─────────────────────────────────────────────
class MeView(APIView):  # ENF15 : toujours LA ligne de l'appelant, aucun queryset
    permission_classes = [permissions.IsAuthenticated]

    # ALEA31 — MeSerializer = UserSerializer + la route d'accueil mobile
    # suggérée par le serveur (seule table, `default_mobile_home_route`).
    @extend_schema(responses=MeSerializer)
    def get(self, request):
        return Response(MeSerializer(
            request.user, context={'request': request, 'view': self}).data)


class MobileHomeRouteView(APIView):
    """POST /api/django/auth/mobile-home-route/ — NTMOB6.

    Persiste le réglage d'accueil mobile CHOISI par l'utilisateur COURANT
    UNIQUEMENT (jamais un autre compte, jamais lu du corps que via ce champ).
    Corps : ``{"route": <string|null>}``.
      * ``null`` → remet l'état « pas encore décidé » (recalculé au prochain
        atterrissage mobile — utilisé par « Automatique selon mon rôle »).
      * une chaîne de la whitelist (``selectors.MOBILE_HOME_ALLOWED_ROUTES``,
        `''` = dashboard classique inclus) → mémorisée telle quelle.
    Toute autre valeur est rejetée (défense en profondeur : jamais une route
    arbitraire écrite en base)."""
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [JSONParser]

    @extend_schema(
        request=MobileHomeRouteRequete,
        responses=inline_serializer('MobileHomeRouteReponse', {
            'mobile_home_route': drf_serializers.CharField(
                allow_null=True, allow_blank=True)}))
    def post(self, request):
        from authentication.selectors import MOBILE_HOME_ALLOWED_ROUTES
        entree = MobileHomeRouteRequete(data=request.data)
        entree.is_valid(raise_exception=True)
        route = entree.validated_data.get('route', '')
        if route is not None:
            if route not in MOBILE_HOME_ALLOWED_ROUTES:
                return Response(
                    {'detail': 'Route inconnue.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        request.user.mobile_home_route = route
        request.user.save(update_fields=['mobile_home_route'])
        return Response({'mobile_home_route': request.user.mobile_home_route})


class LangueInterfaceView(APIView):
    """PATCH /api/django/auth/me/langue/ — NTI18N3.

    Persiste la langue d'INTERFACE de l'utilisateur COURANT uniquement (jamais
    un autre compte, jamais lu du corps que via ce champ — même patron que
    ``MobileHomeRouteView`` ci-dessus). Corps : ``{"langue_interface":
    "fr"|"en"|"ar"}``. Valeur hors whitelist → 400 clair (jamais une langue
    arbitraire écrite en base). Verrouillage société (NTI18N35, hors périmètre
    de cette tâche) : si un jour posé, cet endpoint devra le vérifier ici."""
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [JSONParser]

    @extend_schema(
        request=SCHEMA_PATCH_LANGUE,
        responses=inline_serializer('LangueInterfaceReponse', {
            'langue_interface': drf_serializers.CharField(),
        }))
    def patch(self, request):
        from authentication.models import CustomUser
        entree = LangueInterfaceRequete(data=request.data)
        entree.is_valid(raise_exception=True)
        langue = entree.validated_data['langue_interface']
        valides = dict(CustomUser.LangueInterface.choices)
        if langue not in valides:
            return Response(
                {'detail': f"Langue invalide. Attendu : {', '.join(valides)}."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        request.user.langue_interface = langue
        request.user.save(update_fields=['langue_interface'])
        return Response({'langue_interface': request.user.langue_interface})


class CalendrierHegirienView(APIView):
    """PATCH /api/django/auth/me/calendrier-hegirien/ — NTI18N12.

    Self-service : persiste la préférence d'affichage « calendrier hégirien »
    de l'utilisateur COURANT uniquement — même patron que
    ``LangueInterfaceView``/``MobileHomeRouteView`` ci-dessus, ouvert à
    ``IsAuthenticated`` (pas ``IsAdminOrResponsableTier``) car un rôle limité
    sans accès à Équipe & rôles doit pouvoir régler SA PROPRE préférence
    depuis « profil utilisateur ». Le même champ reste aussi éditable via le
    PATCH générique du profil (``UserViewSet``, Équipe & rôles — un
    admin/responsable prépare le réglage d'un membre). Corps :
    ``{"calendrier_hegirien": true|false}``. AFFICHAGE SEUL : ce réglage ne
    calcule ni ne stocke aucune date hégirienne — la conversion vit
    entièrement côté client (frontend/src/lib/hijriDate.js)."""
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [JSONParser]

    @extend_schema(
        request=SCHEMA_PATCH_HEGIRIEN,
        responses=inline_serializer('CalendrierHegirienReponse', {
            'calendrier_hegirien': drf_serializers.BooleanField(),
        }))
    def patch(self, request):
        entree = CalendrierHegirienRequete(data=request.data)
        entree.is_valid(raise_exception=True)
        valeur = entree.validated_data['calendrier_hegirien']
        request.user.calendrier_hegirien = valeur
        request.user.save(update_fields=['calendrier_hegirien'])
        return Response({'calendrier_hegirien': request.user.calendrier_hegirien})


# ── Logout securise ────────────────────────────────────────────
# ENF11 — schéma OpenAPI (corps optionnel, réponse {detail}) : SCHEMA_LOGOUT,
# posé sur la route dans urls.py (ce fichier-mur ne grossit pas, C20).
class LogoutView(APIView):  # ENF15 : ni queryset ni sérialiseur — pas une vue « générique »
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        refresh_raw = (
            request.COOKIES.get('refresh_token')
            or request.data.get('refresh')
        )
        if refresh_raw:
            # AUD408 — le ``jti`` est lu AVANT la mise en liste noire, et c'est
            # L'ORDRE QUI COMPTE : une fois le jeton blacklisté,
            # ``RefreshToken(refresh_raw)`` REFUSE de se reconstruire
            # (``BlacklistMixin.verify`` appelle ``check_blacklist`` et lève
            # ``TokenError``), donc ``_refresh_jti`` rendait None, la ligne de
            # session n'était JAMAIS marquée révoquée, et le jeton d'ACCÈS déjà
            # émis continuait d'authentifier jusqu'à 30 min après une
            # déconnexion pourtant affichée comme effective.
            jti = _refresh_jti(refresh_raw)
            try:
                token = RefreshToken(refresh_raw)
                token.blacklist()
            except TokenError:
                pass
            # La déconnexion marque AUSSI la ligne de session comme révoquée :
            # c'est ce drapeau que ``CookieJWTAuthentication`` oppose au claim
            # ``sid`` du jeton d'accès (cf. session_policy). Best-effort : ne
            # fait jamais échouer la déconnexion.
            try:
                if jti:
                    UserSession.objects.filter(
                        user=request.user, jti=jti, revoked=False,
                    ).update(revoked=True)
            except Exception:
                pass
        # APAR57 — désabonne CET appareil du push : le corps peut porter
        # ``push_endpoint`` (additif, optionnel). Sans cela, un poste partagé
        # continuait de recevoir des push porteurs de jetons « Approuver/
        # Refuser » après déconnexion. Borné à l'utilisateur courant ;
        # best-effort (ne fait jamais échouer la déconnexion).
        try:
            push_endpoint = (request.data or {}).get('push_endpoint')
            if push_endpoint:
                from apps.notifications.services import (
                    supprimer_abonnement_push,
                )
                supprimer_abonnement_push(request.user, push_endpoint)
        except Exception:
            pass
        # Journal d'activité (Feature G) — déconnexion. Best-effort.
        try:
            from apps.audit.recorder import record
            from apps.audit.models import AuditLog
            record(AuditLog.Action.LOGOUT, user=request.user,
                   detail='Déconnexion')
        except Exception:
            pass
        response = Response({'detail': 'Deconnexion reussie.'})
        _clear_auth_cookies(response)
        return response


# ── Gestion utilisateurs (admin) ───────────────────────────────
class PeutGererComptes(permissions.BasePermission):
    """ASEC10 / D-ASEC-4 — toute ÉCRITURE de compte (création, modification,
    désactivation, suppression, photo, réinitialisation du mot de passe) exige
    le code ``users_gerer`` (ou le palier administrateur). Les comptes hérités
    sans rôle fin gardent le comportement du palier (repli légacy). La garde de
    RANG d'ASEC2 s'applique ensuite, dans la vue."""
    message = {
        'detail': "Droit « Gérer les utilisateurs » manquant.",
        'code': 'droit_manquant',
    }

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated):
            return False
        if user.is_superuser or getattr(user, 'is_admin_role', False):
            return True
        if getattr(user, 'role_id', None):
            return user.has_erp_permission('users_gerer')
        return True  # légacy sans rôle fin : IsAdminOrResponsableTier tranche


_ACTIONS_ECRITURE_COMPTES = frozenset({
    'create', 'update', 'partial_update', 'destroy', 'avatar',
    'reinitialiser_mot_de_passe',
})


@extend_schema_view(create=extend_schema(
    request=UserCreationSerializer,
    responses={201: UserSerializer, 400: REPONSE_400_COMPTE}),
    **{action_detail: extend_schema(parameters=ID_COMPTE) for action_detail in (
        'retrieve', 'destroy')},
    # CI #997 : le corps d'une modification ne promet pas ``password`` (ASEC3).
    **{action_detail: extend_schema(
        parameters=ID_COMPTE, request=UserModificationSerializer)
       for action_detail in ('update', 'partial_update')})
class UserViewSet(viewsets.ModelViewSet):
    """Gestion des utilisateurs — Administrateur et Responsable, scoped company."""
    serializer_class = UserSerializer
    parser_classes = [JSONParser]

    def get_permissions(self):
        # Le proxy de lecture des photos de profil (avatar_image) est consommé
        # par un <img> de N'IMPORTE quel écran (sélecteur de responsable côté
        # Commerciale, cartes kanban, entête…), pas seulement l'écran admin :
        # il suffit d'être authentifié. Tout le RESTE de l'écran Utilisateurs
        # reste réservé à l'Administrateur/Responsable promu.
        if getattr(self, 'action', None) == 'avatar_image':
            return [permissions.IsAuthenticated()]
        if getattr(self, 'action', None) in _ACTIONS_ECRITURE_COMPTES:
            return [IsAdminOrResponsableTier(), PeutGererComptes()]
        return [IsAdminOrResponsableTier()]

    def get_queryset(self):
        user = self.request.user
        if user.company_id:
            return (
                CustomUser.objects.filter(CustomUser.portee_membres(  # APFS66 — + membres (lecture)
                    company=user.company, ecriture=getattr(self, 'action', None) in _ACTIONS_ECRITURE_COMPTES))
                .select_related('role', 'fonction__departement')
                .order_by('date_joined')
            )
        if user.is_superuser:
            return CustomUser.objects.all().order_by('date_joined')
        return CustomUser.objects.none()

    def _audit_user(self, field, label, old, new):
        """FG18 — écrit une ligne au Journal d'audit des paramètres
        (section='utilisateurs') pour un changement de gestion d'utilisateur.

        Best-effort : ne casse jamais l'écriture utilisateur. Réutilise le
        mécanisme ``SettingsAuditLog`` existant des Paramètres (acteur + société
        posés côté serveur)."""
        try:
            from apps.parametres.models import SettingsAuditLog
            actor = self.request.user
            SettingsAuditLog.log_change(
                company=getattr(actor, 'company', None), user=actor,
                section='utilisateurs', field=field, field_label=label,
                old=old, new=new,
            )
        except Exception:
            pass

    def _role_label(self, role_id):
        """Libellé lisible d'un rôle (nom) à partir de son id, ou son id brut."""
        if role_id in (None, '', 'null'):
            return '—'
        try:
            from apps.roles.models import Role
            role = Role.objects.filter(pk=role_id).first()
            return role.nom if role else str(role_id)
        except Exception:
            return str(role_id)

    def _refus_rang(self, target):
        """ASEC2 — 403 ``rang_cible`` si l'acteur ne peut pas gérer ``target``
        (palier supérieur, protégé, dernier propriétaire). None sinon."""
        from .role_tiers import MESSAGES_REFUS_GESTION, peut_gerer
        ok, code = peut_gerer(self.request.user, target)
        if ok:
            return None
        return Response(
            {'detail': MESSAGES_REFUS_GESTION[code], 'code': code},
            status=status.HTTP_403_FORBIDDEN,
        )

    def _garde_role_plus_large(self, serializer):
        """ASEC2 — 403 ``role_plus_large`` si un acteur non administrateur
        attribue un rôle portant des codes qu'il n'a pas lui-même. Appelée
        APRÈS la validation du serializer (``validate_role`` répond d'abord 400
        sur un rôle étranger ou un rôle administrateur)."""
        actor = self.request.user
        role = serializer.validated_data.get('role')
        if role is None or getattr(actor, 'is_admin_role', False):
            return
        instance = getattr(serializer, 'instance', None)
        if instance is not None and instance.role_id == role.pk:
            return  # rôle inchangé (PUT complet) : rien n'est attribué
        from .role_tiers import exiger_role_pas_plus_large
        exiger_role_pas_plus_large(actor, role.permissions)

    def perform_create(self, serializer):
        self._garde_role_plus_large(serializer)
        instance = serializer.save(company=self.request.user.company)
        self._audit_user(
            field=f'user:{instance.username}', label='Utilisateur créé',
            old=None,
            new=f'{instance.username} (rôle {self._role_label(instance.role_id)})',
        )

    def perform_update(self, serializer):
        # FG18 — journaliser les changements de rôle / activation / superviseur.
        target = serializer.instance
        old_role_id = target.role_id
        old_active = target.is_active
        old_sup_id = target.supervisor_id
        self._garde_role_plus_large(serializer)
        instance = serializer.save()
        uname = instance.username
        if instance.role_id != old_role_id:
            self._audit_user(
                field=f'user:{uname}:role', label='Rôle de l\'utilisateur',
                old=self._role_label(old_role_id),
                new=self._role_label(instance.role_id))
        if instance.is_active != old_active:
            self._audit_user(
                field=f'user:{uname}:actif', label='Compte actif',
                old='actif' if old_active else 'désactivé',
                new='actif' if instance.is_active else 'désactivé')
        if instance.supervisor_id != old_sup_id:
            self._audit_user(
                field=f'user:{uname}:superviseur', label='Superviseur',
                old=old_sup_id, new=instance.supervisor_id)

    def perform_destroy(self, instance):
        uname = instance.username
        super().perform_destroy(instance)
        self._audit_user(
            field=f'user:{uname}', label='Utilisateur supprimé',
            old=uname, new=None)

    @extend_schema(
        request=REQUETE_AVATAR, parameters=ID_COMPTE,
        responses={200: UserSerializer, **REPONSES_AVATAR_REFUS})
    @action(detail=True, methods=['post'], url_path='avatar',
            parser_classes=[MultiPartParser])
    def avatar(self, request, pk=None):
        """Téléverse/remplace la photo de profil d'un employé (admin).

        Stockée dans MinIO (bucket erp-uploads) via boto3, comme le logo
        d'entreprise. La photo appartient à l'employé : elle apparaît ensuite
        sur tous ses leads (responsable)."""
        from .avatars import store_avatar
        target = self.get_object()
        refus = self._refus_rang(target)
        if refus is not None:
            return refus
        file = request.FILES.get('file')
        if not file:
            return Response({'detail': 'Aucun fichier fourni.'},
                            status=status.HTTP_400_BAD_REQUEST)
        # SCA42 — clé préfixée par société pour le NOUVEL objet
        # (avatars/{company_id}/…). L'ancienne clé (supprimée) garde sa forme.
        key, err = store_avatar(file, target.avatar_key, company=target.company)
        if err:
            # ENF11 : 413 / 415 déclarés (corps_requetes), jamais un 400.
            return Response({'detail': err}, status=statut_refus_avatar(err))
        target.avatar_key = key
        target.save(update_fields=['avatar_key'])
        return Response(
            UserSerializer(target, context={'request': request}).data)

    @extend_schema(
        request=REQUETE_REINIT, parameters=ID_COMPTE, responses=REPONSES_REINIT)
    @action(detail=True, methods=['post'],
            url_path='reinitialiser-mot-de-passe')
    def reinitialiser_mot_de_passe(self, request, pk=None):
        """ASEC3 — réinitialisation du mot de passe d'un compte par un gérant
        de rang égal ou supérieur : politique de mot de passe, révocation des
        sessions de la cible, rotation forcée, journal (jamais la valeur)."""
        from .services import reinitialiser_mot_de_passe
        target = self.get_object()
        refus = self._refus_rang(target)
        if refus is not None:
            return refus
        brut = mot_de_passe_du_corps(request)  # corps non objet → 400, jamais 500
        if errors := reinitialiser_mot_de_passe(request.user, target, brut):
            # ENF11 : forme publiée → 400 ; politique → 409 (corps_requetes).
            return Response({'password': errors},
                            status=statut_refus_mot_de_passe(brut))
        return Response({'detail': 'Mot de passe réinitialisé.'})

    @extend_schema(
        parameters=[OpenApiParameter('key', OpenApiTypes.STR, required=True)],
        responses={(200, 'image/*'): OpenApiTypes.BINARY})
    @action(detail=False, methods=['get'], url_path='avatar-image',
            permission_classes=[permissions.IsAuthenticated])
    def avatar_image(self, request):
        """T-U13 — relaie la photo de profil via Django (MÊME ORIGINE).

        ``presign_avatar`` renvoyait jadis une URL présignée pointant sur l'hôte
        INTERNE MinIO (``minio:9000``), injoignable depuis le navigateur → la
        photo ne s'affichait jamais (seules les initiales). On streame ici les
        octets côté serveur, comme le proxy des pièces jointes
        (apps.records.views.AttachmentViewSet.download).

        Authentifié par le cookie ; la clé est bornée au préfixe ``avatars/``
        (``is_avatar_key``) pour ne jamais relayer un objet arbitraire du
        bucket. TR-09 — et à la photo d'un compte que l'appelant peut lire
        (``get_queryset`` : sa société) : celle d'une autre société répond 404,
        comme une photo absente. Servi en ligne (inline) pour s'afficher dans
        un ``<img>``."""
        from .avatars import avatar_mime_for_key, fetch_avatar, is_avatar_key
        key = request.query_params.get('key', '')
        if not is_avatar_key(key) \
                or not self.get_queryset().filter(avatar_key=key).exists():
            return Response({'detail': 'Photo introuvable.'},
                            status=status.HTTP_404_NOT_FOUND)
        data = fetch_avatar(key)
        if data is None:
            return Response({'detail': 'Photo introuvable.'},
                            status=status.HTTP_404_NOT_FOUND)
        resp = HttpResponse(data, content_type=avatar_mime_for_key(key))
        resp['Content-Disposition'] = 'inline'
        resp['X-Content-Type-Options'] = 'nosniff'
        # Photo immuable (clé = uuid) → cache navigateur privé court.
        resp['Cache-Control'] = 'private, max-age=300'
        return resp

    def _role_grants_admin(self, target, role_id):
        """L'utilisateur serait-il admin avec ce nouveau rôle ?"""
        if target.is_superuser:
            return True
        if role_id in (None, '', 'null'):
            # Rôle vidé → on retombe sur le legacy.
            return target.role_legacy == CustomUser.ROLE_ADMIN
        role = role_demande(self.get_serializer().fields['role'], role_id)
        return role is None or 'roles_gerer' in (role.permissions or [])

    def update(self, request, *args, **kwargs):
        target = self.get_object()
        data = request.data if hasattr(request.data, 'get') else {}  # liste : 400 DRF, pas 500
        # Rétrogradation (perte du rôle admin) ou désactivation : la garde passe
        # AVANT le rang, pour dire la vraie raison. ``validate_is_active`` la
        # rejoue sur la valeur lue par DRF.
        desactive = target.is_active and 'is_active' in data and \
            str(data.get('is_active')).lower() in ('false', '0', '')
        perd_role = 'role' in data and target.is_admin_role \
            and not self._role_grants_admin(target, data.get('role'))
        if desactive or perd_role:
            exiger_compte_conserve(
                request.user, target, desactive=desactive,
                role_apres=role_demande(
                    self.get_serializer().fields['role'], data.get('role')))
        if 'username' in data:
            exiger_identifiant(request.user, target, data.get('username'))
        # ASEC2 — l'autorisation (rang de la cible) passe AVANT la validation
        # du corps : un acteur qui ne peut pas gérer la cible reçoit 403
        # ``rang_cible`` quel que soit le champ envoyé, mot de passe compris.
        refus = self._refus_rang(target)
        if refus is not None:
            return refus
        # ASEC3 — le mot de passe ne passe JAMAIS par l'update générique.
        if 'password' in data:
            return Response(
                {'password': ["Le mot de passe se réinitialise par l'action "
                              "dédiée « Réinitialiser le mot de passe »."],
                 'code': 'password_via_reinitialisation'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return super().update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        target = self.get_object()
        if target == request.user:
            return Response(
                {'detail': 'Vous ne pouvez pas supprimer votre propre compte.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if target.is_protected:
            return Response(
                {'detail': 'Ce compte propriétaire est protégé : il ne peut '
                           'pas être supprimé.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        if target.is_superuser:
            return Response(
                {'detail': 'Ce compte ne peut pas être supprimé via l\'ERP.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        exiger_sortie_directeur(request.user, target)  # D-CHL5-95 : 403 ou 409
        if target.est_dernier_proprietaire():
            return Response(
                {'detail': 'Impossible de supprimer le dernier propriétaire : '
                           'le système doit toujours garder un administrateur.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        refus = self._refus_rang(target)
        if refus is not None:
            return refus
        traces = _traces_du_compte(target)  # ASUP5 (D-ASUP-2) : désactiver seulement
        if traces:
            return Response(
                {'detail': f'Ce compte a laissé des traces ({traces}) : '
                           'désactivez-le au lieu de le supprimer.',
                 'code': 'compte_avec_traces'},
                status=status.HTTP_409_CONFLICT)
        return super().destroy(request, *args, **kwargs)


def _traces_du_compte(compte):
    """ASUP5 — objets liés au compte en SET_NULL, PROTECT ou CASCADE (collecteur
    ``NestedObjects``, patron ASTK81), hors relations un-à-un propres au compte ;
    rend « auteur de 1 paiement, propriétaire de 1 lead », '' si vierge."""
    from collections import Counter

    from django.contrib.admin.utils import NestedObjects
    from django.db import router
    from django.db.models import QuerySet
    exclus = {type(compte)} | {r.related_model for r in type(compte)._meta.related_objects if r.one_to_one}
    collecteur = NestedObjects(using=router.db_for_write(type(compte)))
    collecteur.collect([compte])
    comptes = Counter({('lié à', m): len(o) for m, o in collecteur.model_objs.items()})
    comptes.update(('lié à', type(o)) for o in collecteur.protected)
    for (champ, _valeur), lots in collecteur.field_updates.items():
        role = {'owner': 'propriétaire de', 'created_by': 'auteur de'}.get(champ.name, 'lié à')
        for lot in lots:
            comptes[(role, champ.model)] += lot.count() if isinstance(lot, QuerySet) else len(lot)
    return ', '.join(
        f'{role} {n} {(m._meta.verbose_name if n == 1 else m._meta.verbose_name_plural)}'.lower()
        for (role, m), n in sorted(comptes.items(), key=lambda e: (e[0][0], e[0][1]._meta.label))
        # TCH18 : les données de `taches` suivent le compte (CASCADE), jamais des traces.
        if n and m not in exclus and m._meta.app_label != 'taches')


# ── Gestion des entreprises (superuser uniquement) ─────────────
def _run_demo_reset(slug):
    """NTDMO7/ACEL18 — lance ``reset_demo_company`` en SYNCHRONE, dans la
    requête : la suite de ``reset_demo`` écrit le chatter de la société
    recréée, la réponse ne part donc qu'après le reset (aucune tâche Celery)."""
    from django.core.management import call_command
    call_command('reset_demo_company', slug=slug, force=True, verbosity=0)


class EstSaPropreSocieteOuOperateurPlateforme(permissions.BasePermission):
    """AUD186 — cloisonnement multi-tenant du registre des sociétés.

    ``CompanyViewSet`` servait ``Company.objects.all()`` sous le seul garde
    ``IsAdminUser`` (donc ``is_staff``) : tout compte ``is_staff`` — y compris
    le PROPRIÉTAIRE d'une société cliente, que ``recover_owner`` promouvait
    lui-même — lisait ET écrivait les métadonnées de TOUTES les sociétés de la
    plateforme. Un administrateur métier n'atteint désormais que la SIENNE ;
    seul l'opérateur plateforme (``is_superuser``) voit le registre entier.

    403 et non 404 : c'est la réponse attendue par le contrat de ce endpoint
    (déjà verrouillée par les tests NTDMO7/NTDMO22 qui visent une société
    autre que celle du compte agissant), et la surface est de toute façon
    fermée aux non-``is_staff`` en amont — elle n'énumère donc rien.
    """

    message = "Cette société n'est pas la vôtre."

    def has_object_permission(self, request, view, obj):
        user = request.user
        if est_operateur_plateforme(user):  # APFS61
            return True
        return obj.pk == getattr(user, 'company_id', None)


class EstOperateurPlateforme(permissions.BasePermission):
    """AUD186 — créer ou supprimer une SOCIÉTÉ est une opération de
    plateforme, jamais une action d'administrateur métier : ``is_staff`` seul
    ne suffit plus (aucun appelant applicatif ne le faisait — ni le frontend,
    ni un test : vérifié par grep avant le resserrage)."""

    message = "Réservé à l'opérateur de la plateforme."

    def has_permission(self, request, view):
        return est_operateur_plateforme(request.user)  # APFS61


class CompanyViewSet(viewsets.ModelViewSet):
    queryset = Company.objects.all().order_by('date_creation')
    serializer_class = CompanySerializer
    parser_classes = [JSONParser]
    # NTDMO33 — ``IsAdminUser`` (``request.user.is_staff``) est déjà le SEUL
    # portail vers ce PATCH : ``mode_presentation_actif``/``tours_actifs``
    # (Paramètres → Démo & Onboarding, NTDMO27) et reset-demo/demo-kit en
    # dépendent tous. Un rôle Technicien/Terrain n'a JAMAIS ``is_staff=True``
    # (seul un compte admin/démo explicitement promu, ex.
    # ``seed_demo_company``, le porte) — pas de permission fine dédiée à
    # ajouter ici (« jamais une nouvelle permission redondante », NTDMO33).
    # Verrouillé par test de régression (voir
    # test_ntdmo33_technicien_ne_peut_pas.py).
    # AUD186 — ``is_staff`` reste la porte d'entrée, mais il ne donne plus
    # accès qu'à SA PROPRE société (cf. les deux classes ci-dessus).
    permission_classes = [permissions.IsAdminUser,
                          EstSaPropreSocieteOuOperateurPlateforme]

    def get_permissions(self):
        # AUD186 — création/suppression d'une société = opérateur plateforme.
        # Aucune @action de ce ViewSet ne déclare ses propres
        # ``permission_classes`` (vérifié) : cette surcharge n'en neutralise
        # donc aucune.
        if self.action in ('create', 'destroy'):
            return [permissions.IsAdminUser(), EstOperateurPlateforme()]
        if self.action == 'reset_demo':
            # NTDMO32 — ``is_staff`` (comportement historique) OU la
            # permission fine ``peut_reinitialiser_demo`` du rôle ; le
            # cloisonnement de société (403) reste appliqué.
            from .permissions import PeutReinitialiserDemo
            return [PeutReinitialiserDemo(),
                    EstSaPropreSocieteOuOperateurPlateforme()]
        return super().get_permissions()

    def get_queryset(self):
        """AUD186 — la LISTE ne montre que la société du compte connecté.

        Le détail et les écritures sont bornés par
        ``EstSaPropreSocieteOuOperateurPlateforme`` (403), qui s'applique
        APRÈS la résolution de l'objet — d'où un queryset non filtré hors
        ``list`` : sans lui, une société étrangère répondrait 404 et
        contredirait le contrat 403 déjà testé (NTDMO7/NTDMO22)."""
        qs = super().get_queryset()
        user = getattr(self.request, 'user', None)
        if est_operateur_plateforme(user):  # APFS61
            return qs
        if self.action == 'list':
            company_id = getattr(user, 'company_id', None)
            return qs.filter(pk=company_id) if company_id else qs.none()
        return qs

    def perform_update(self, serializer):
        # NTDMO10 — le mode présentation ne peut être activé/modifié QUE sur une
        # société de démonstration (jamais sur une société réelle, même par un
        # admin). ``est_demo`` reste read-only côté sérialiseur (NTDMO8).
        company = self.get_object()
        if ('mode_presentation_actif' in serializer.validated_data
                and not company.est_demo):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied(
                "Le mode présentation n'est disponible que sur une société de "
                "démonstration.")
        # NTDMO39 — capture AVANT sauvegarde : le chatter (ci-dessous) doit
        # journaliser un vrai basculement (ON→OFF ou OFF→ON), jamais une
        # écriture sans changement réel.
        ancien_mode_presentation = company.mode_presentation_actif
        serializer.save()
        if ('mode_presentation_actif' in serializer.validated_data
                and serializer.instance.mode_presentation_actif
                != ancien_mode_presentation):
            self._log_activity_mode_presentation(
                serializer.instance, self.request.user)
            # NTDMO40 — trace aussi dans le journal d'audit plateforme
            # (``audit.AuditLog``, jamais un nouveau journal), IP/user-agent
            # déjà capturés par le middleware d'audit en place ailleurs.
            self._log_audit_mode_presentation(
                serializer.instance, self.request.user)

    def _log_activity_mode_presentation(self, company, user):
        """NTDMO39 — entrée de chatter (``records.Activity``, jamais un
        journal parallèle) sur la bascule du mode présentation (NTDMO10),
        visible dans l'historique déjà affiché ailleurs dans l'ERP pour tout
        objet suivi. Best-effort : ne bloque jamais la requête PATCH."""
        try:
            from apps.records.services import log_note
            etat = 'activé' if company.mode_presentation_actif else 'désactivé'
            actor = getattr(user, 'username', '') or 'système'
            # ``company=`` EXPLICITE et obligatoire : la cible EST la société.
            # ``log_activity`` déduit la société via ``getattr(target,
            # 'company')``, or une ``Company`` ne porte pas ce champ — sans cet
            # argument la ligne de chatter part avec ``company=NULL``, donc
            # invisible dans l'historique de la société (``chatter_qs`` filtre
            # sur ``company``) et hors de tout cloisonnement multi-tenant.
            log_note(
                company, user if getattr(user, 'pk', None) else None,
                f'Mode présentation {etat} par {actor}.',
                company=company)
        except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
            pass

    def _log_audit_mode_presentation(self, company, user):
        """NTDMO40 — ``audit.AuditLog`` (journal plateforme), en plus du
        chatter ci-dessus (deux surfaces distinctes déjà utilisées ailleurs
        dans l'ERP : le chatter est l'historique métier lisible sur la fiche,
        l'audit log est le registre de sécurité/conformité)."""
        try:
            from apps.audit import recorder
            etat = 'activé' if company.mode_presentation_actif else 'désactivé'
            # NOTE : code court à dessein — ``AuditLog.action`` est un
            # CharField(max_length=20) (cf. audit/migrations/
            # 0005_alter_auditlog_action.py) ; même convention que
            # 'demo_company_reset'/'demo_company_purge' ci-dessous et dans
            # ``authentication/tasks.py`` (codes démo bespoke, tous ≤20 car.).
            recorder.record(
                'demo_mode_toggle', instance=company,
                company=company, user=user,
                detail=f'Mode présentation {etat}.')
        except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
            pass

    @extend_schema(request=None, responses=inline_serializer(
        'ResetDemoReponse', {
            'detail': drf_serializers.CharField(),
            'slug': drf_serializers.CharField()}))
    @action(detail=True, methods=['post'], url_path='reset-demo')
    def reset_demo(self, request, pk=None):
        """NTDMO7 — réinitialise les données de démonstration d'une société.

        403 si la société n'est pas une société de DÉMONSTRATION
        (``est_demo=False``). Invoque ``reset_demo_company`` (best-effort en
        tâche Celery, sinon synchrone) puis notifie l'utilisateur in-app.
        """
        company = self.get_object()
        if not company.est_demo:
            return Response(
                {'detail': "Cette société n'est pas une société de "
                           "démonstration."},
                status=status.HTTP_403_FORBIDDEN)

        slug = company.slug
        # Le reset purge la société démo ET ses utilisateurs — dont l'admin
        # agissant (``request.user``) et sa société. Après la purge,
        # ``request.user`` est un objet FANTÔME (PK supprimée) : tout code du
        # cycle de requête qui lit ``request.user.company`` (ex. le middleware
        # d'observabilité côté réponse : ``getattr(user, 'company', None)`` — qui
        # NE rattrape PAS ``Company.DoesNotExist``) lèverait → 500.
        #   1) On efface l'acteur d'audit AVANT la purge : sinon les signaux CRUD
        #      déclenchés pendant le reset écriraient un journal avec une FK
        #      acteur supprimée.
        #   2) On repasse ``request.user`` en ANONYME APRÈS : le reste de la pile
        #      (middlewares de réponse) ne touche alors jamais l'utilisateur
        #      supprimé. Pas de notification in-app : sa cible n'existe plus.
        from apps.audit import recorder
        from django.contrib.auth.models import AnonymousUser
        # NTDMO39 — capturé AVANT la purge : ``request.user`` devient un
        # fantôme juste après (voir la note ci-dessus), donc son ``username``
        # ne peut plus être lu une fois le reset lancé.
        actor_username = getattr(request.user, 'username', '') or 'système'
        # NTDMO40 — journal d'audit plateforme, AVANT la purge (``audit.
        # AuditLog.company`` est SET_NULL — contrairement au chatter NTDMO39
        # ci-dessous, cette ligne survit intacte même si `company` disparaît).
        try:
            recorder.record(
                'demo_company_reset', instance=company, company=company,
                user=request.user,
                detail=f'Société démo "{slug}" réinitialisée par '
                       f'{actor_username}.')
        except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
            pass
        recorder.end_request()
        _run_demo_reset(slug)
        request.user = AnonymousUser()
        # NTDMO39 — entrée de chatter APRÈS la purge, contre la société
        # FRAÎCHEMENT recréée (même slug, nouveau PK) : logguer AVANT aurait
        # visé l'ancienne ligne, elle-même supprimée par la cascade du reset
        # (``records.Activity.company`` est CASCADE, contrairement à
        # ``audit.AuditLog.company`` qui est SET_NULL — voir NTDMO30/40).
        self._log_activity_reset_demo(slug, actor_username)
        return Response({'detail': 'Données de démonstration réinitialisées.',
                         'slug': slug})

    def _log_activity_reset_demo(self, slug, actor_username):
        """NTDMO39 — entrée de chatter (``records.Activity``) sur le reset
        démo (NTDMO7), visible dans l'historique de la société. Best-effort :
        ne fait jamais échouer la réponse déjà envoyée à l'appelant."""
        try:
            from apps.records.services import log_note
            fraiche = Company.objects.filter(slug=slug).first()
            if fraiche is None:
                return
            # ``company=fraiche`` EXPLICITE : même trou que la bascule du mode
            # présentation ci-dessus — la cible est une ``Company``, qui ne
            # porte pas de champ ``company``, donc sans cet argument la note
            # part avec ``company=NULL`` (hors cloisonnement, invisible dans
            # l'historique de la société recréée).
            log_note(
                fraiche, None,
                f'Données de démonstration réinitialisées par '
                f'{actor_username}.',
                company=fraiche)
        except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
            pass

    # ── NTDMO22/23/24 — kit de démonstration (scénario, pas un devis client) ─
    def _demo_kit_contexte(self, company):
        """Construit le contexte du kit de démo : les 6 écrans money-path
        (NTDMO14) + un enregistrement/chiffre parlant par écran, tirés des
        VRAIES données démo de ``company`` (jamais de valeur inventée)."""
        from apps.onboarding.selectors import catalogue_ecrans_money_path
        from apps.crm.models import Lead
        from apps.ventes.models import Devis, Facture
        from apps.installations.models import Installation
        from apps.stock.models import Produit

        ecrans = catalogue_ecrans_money_path()
        lignes = []
        for ecran in ecrans:
            key = ecran['tour_key']
            compte = 'demo_admin_full'
            exemples, chiffre = [], ''
            if key == 'devis':
                qs = Devis.objects.filter(
                    company=company, statut=Devis.Statut.ACCEPTE
                ).order_by('-date_creation')[:2]
                exemples = [f'{d.reference} — {d.client}' for d in qs]
                chiffre = f'{qs.count()} devis signés'
            elif key == 'leads':
                qs = Lead.objects.filter(company=company, perdu=False)[:2]
                exemples = [f'{ld.prenom} {ld.nom} ({ld.ville})' for ld in qs]
                chiffre = (
                    f'{Lead.objects.filter(company=company).count()} leads '
                    'au total')
            elif key == 'factures':
                qs = Facture.objects.filter(
                    company=company, statut='emise').order_by(
                    'date_echeance')[:2]
                exemples = [f.reference for f in qs]
                chiffre = f'{qs.count()} factures en retard à relancer'
            elif key == 'chantiers':
                qs = Installation.objects.filter(company=company)[:2]
                exemples = [str(c) for c in qs]
                chiffre = f'{qs.count()} chantiers en cours'
            elif key == 'stock':
                qs = Produit.objects.filter(company=company)[:2]
                exemples = [p.nom for p in qs]
                chiffre = f'{Produit.objects.filter(company=company).count()} produits au catalogue'
            elif key == 'dashboard':
                exemples = ['Vue synthétique du mois en cours']
                chiffre = 'KPI ventes/chantiers/factures du tableau de bord'
            lignes.append({
                'tour_key': key, 'ecran_cible': ecran['ecran_cible'],
                'titre': ecran['titre'], 'compte': compte,
                'exemples': exemples, 'chiffre': chiffre,
            })
        return lignes

    def _demo_kit_html(self, company, lignes):
        from html import escape
        rows = ''.join(
            '<tr><td>{titre}</td><td>{ecran}</td><td>{compte}</td>'
            '<td>{exemples}</td><td>{chiffre}</td></tr>'.format(
                titre=escape(li['titre']), ecran=escape(li['ecran_cible']),
                compte=escape(li['compte']),
                exemples=escape(' ; '.join(li['exemples']) or '—'),
                chiffre=escape(li['chiffre'] or '—'))
            for li in lignes)
        return (
            '<html><head><meta charset="utf-8">'
            '<title>Scénario de démo — {nom}</title>'
            '<style>body{{font-family:sans-serif;font-size:13px}}'
            'table{{width:100%;border-collapse:collapse}}'
            'td,th{{border:1px solid #ccc;padding:6px;text-align:left}}'
            '@media print{{@page{{size:A4;margin:14mm}}}}</style></head>'
            '<body><h1>Scénario de démonstration — {nom}</h1>'
            '<p>Un tableau par écran money-path (compte à utiliser, '
            'enregistrements les plus parlants, chiffre clé à l\'oral).</p>'
            '<table><thead><tr><th>Écran</th><th>Route</th><th>Compte</th>'
            '<th>Enregistrements</th><th>Chiffre clé</th></tr></thead>'
            '<tbody>{rows}</tbody></table>'
            '<script>window.onload=function(){{}};</script>'
            '</body></html>'
        ).format(nom=escape(company.nom), rows=rows)

    @extend_schema(
        parameters=[OpenApiParameter(
            'format', OpenApiTypes.STR, required=False)],
        responses={(200, 'application/pdf'): OpenApiTypes.BINARY,
                   (200, 'text/html'): OpenApiTypes.STR})
    @action(detail=True, methods=['get'], url_path='demo-kit',
            renderer_classes=[JSONRenderer, BrowsableAPIRenderer,
                              StaticHTMLRenderer])
    def demo_kit(self, request, pk=None):
        """NTDMO22/23 — guide du scénario de démo pour préparer une démo
        prospect sans improviser. ``?format=html`` (NTDMO23) rend une page
        HTML imprimable (moteur de templates interne — jamais WeasyPrint,
        jamais `/proposal`, rule #4) ; par défaut un PDF léger (NTDMO22, via
        le service PDF interne PARTAGÉ ``core.pdf`` — jamais le moteur
        premium de devis). Réservé aux sociétés de démonstration.

        ``renderer_classes`` déclare explicitement ``StaticHTMLRenderer``
        (format ``html``) : sans lui, la négociation de contenu DRF lève un
        Http404 dès que ``?format=html`` est présent (aucun renderer par
        défaut n'a ce format), AVANT même que ce corps de vue ne s'exécute.
        La vue continue de construire sa réponse elle-même via
        ``HttpResponse`` — ce renderer ne fait que satisfaire la
        négociation, il ne rend rien."""
        company = self.get_object()
        if not company.est_demo:
            return Response(
                {'detail': "Le kit de démonstration n'est disponible que sur "
                           'une société de démonstration.'},
                status=status.HTTP_403_FORBIDDEN)
        lignes = self._demo_kit_contexte(company)
        if request.query_params.get('format') == 'html':
            html = self._demo_kit_html(company, lignes)
            return HttpResponse(html, content_type='text/html; charset=utf-8')
        from core.pdf import render_pdf
        pdf_bytes = render_pdf(html=self._demo_kit_html(company, lignes))
        response = HttpResponse(pdf_bytes, content_type='application/pdf')
        response['Content-Disposition'] = (
            'inline; filename="kit-demo.pdf"')
        return response

    @extend_schema(responses={
        (200, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'): OpenApiTypes.BINARY,
    })
    def demo_kit_export_xlsx(self, request, pk=None):
        """NTDMO24 — journal des 12 mois de démo en 4 onglets (Leads, Devis,
        Chantiers, Factures), pour vérification hors-ligne avant un
        rendez-vous. Réservé aux sociétés de démonstration.

        PAS de ``@action`` : le routeur DRF ajoute TOUJOURS un slash final
        après ``url_path`` (même un ``url_path`` contenant lui-même un
        ``/``), donc ``.../export.xlsx`` (sans slash, l'URL attendue côté
        client) aurait toujours répondu 301 (APPEND_SLASH) vers
        ``.../export.xlsx/``. Montée en ``path()`` explicite dans
        ``urls.py`` à la place, avec la barre oblique EXACTE attendue."""
        from openpyxl import Workbook
        from openpyxl.styles import Font
        from apps.records.xlsx import XLSX_CONTENT_TYPE, coerce_cell
        from apps.crm.models import Lead
        from apps.ventes.models import Devis, Facture
        from apps.installations.models import Installation

        company = self.get_object()
        if not company.est_demo:
            return Response(
                {'detail': "Le kit de démonstration n'est disponible que sur "
                           'une société de démonstration.'},
                status=status.HTTP_403_FORBIDDEN)

        feuilles = [
            ('Leads', ('Nom', 'Prénom', 'Ville', 'Étape', 'Créé le'), [
                (ld.nom, ld.prenom, ld.ville, ld.stage, ld.date_creation)
                for ld in Lead.objects.filter(company=company)]),
            ('Devis', ('Référence', 'Client', 'Statut', 'Créé le'), [
                (d.reference, str(d.client), d.statut, d.date_creation)
                for d in Devis.objects.filter(company=company)]),
            ('Chantiers', ('Référence', 'Statut', 'Créé le'), [
                (getattr(c, 'reference', c.pk), c.statut, c.date_creation)
                for c in Installation.objects.filter(company=company)]),
            ('Factures', ('Référence', 'Statut', 'Échéance'), [
                (f.reference, f.statut, f.date_echeance)
                for f in Facture.objects.filter(company=company)]),
        ]
        wb = Workbook()
        wb.remove(wb.active)
        bold = Font(bold=True)
        for titre, headers, rows in feuilles:
            ws = wb.create_sheet(title=titre[:31])
            ws.append(list(headers))
            for cell in ws[1]:
                cell.font = bold
            for row in rows:
                ws.append([coerce_cell(v) for v in row])
        response = HttpResponse(content_type=XLSX_CONTENT_TYPE)
        response['Content-Disposition'] = (
            'attachment; filename="journal-demo-12-mois.xlsx"')
        wb.save(response)
        return response


# ── Double authentification (2FA TOTP) — opt-in par utilisateur (N96) ──────
_TOTP_ISSUER = 'TAQINOR OS'


def _generate_recovery_codes(n=8):
    """Génère ``n`` codes de secours en clair (8 caractères base32 lisibles).

    Retourne (codes_en_clair, codes_hachés). On ne montre les codes en clair
    qu'UNE seule fois, à l'activation ; en base on ne garde que les hachages."""
    import secrets
    from django.contrib.auth.hashers import make_password
    alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    plain = [
        ''.join(secrets.choice(alphabet) for _ in range(8))
        for _ in range(n)
    ]
    hashed = [make_password(c) for c in plain]
    return plain, hashed


class TwoFactorSetupView(APIView):
    """POST — démarre la configuration 2FA pour l'utilisateur connecté.

    Génère un nouveau secret TOTP et l'URI otpauth (pour le QR code), persiste
    le secret SANS activer le 2FA (``totp_enabled`` reste False). Tant que le
    secret n'est pas vérifié, la connexion n'est jamais bloquée."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        import pyotp
        # VX120 — le QR est rendu ICI, côté serveur (SVG inline, réutilise le
        # générateur QR maison déjà vendored pour les étiquettes stock), au lieu
        # d'envoyer l'URI otpauth:// (qui CONTIENT la graine TOTP en clair) à un
        # service tiers non contrôlé (api.qrserver.com). `otpauth_uri` reste dans
        # la réponse pour compat (saisie manuelle/anciens clients) mais n'est
        # plus utilisé pour le QR par le frontend.
        from apps.stock.labels import qr_svg
        user = request.user
        if user.totp_enabled:
            return Response(
                {'detail': 'La double authentification est déjà activée.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        secret = pyotp.random_base32()
        user.totp_secret = secret
        user.totp_enabled = False
        user.save(update_fields=['totp_secret', 'totp_enabled'])
        label = user.email or user.username
        uri = pyotp.TOTP(secret).provisioning_uri(
            name=label, issuer_name=_TOTP_ISSUER,
        )
        return Response({
            'secret': secret,
            'otpauth_uri': uri,
            'qr_svg': qr_svg(uri),
            'issuer': _TOTP_ISSUER,
            'label': label,
        })


class TwoFactorEnableView(APIView):
    """POST — vérifie un premier code et active le 2FA.

    Corps : ``{"code": "123456"}``. Sur succès : ``totp_enabled=True`` et
    renvoie une liste de codes de secours à usage unique (montrés une seule
    fois)."""
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [JSONParser]

    @extend_schema(
        request=TwoFactorEnableRequete,
        responses=inline_serializer('TwoFactorEnableReponse', {
            'detail': drf_serializers.CharField(),
            'recovery_codes': drf_serializers.ListField(
                child=drf_serializers.CharField()),
        }))
    def post(self, request):
        user = request.user
        if user.totp_enabled:
            return Response(
                {'detail': 'La double authentification est déjà activée.'},
                status=status.HTTP_409_CONFLICT,
            )
        if not user.totp_secret:
            return Response(
                {'detail': "Aucune configuration en cours. Démarrez d'abord "
                           "la configuration de la double authentification."},
                status=status.HTTP_409_CONFLICT,
            )
        entree = TwoFactorEnableRequete(data=request.data)
        entree.is_valid(raise_exception=True)
        code = entree.validated_data.get('code', '').strip().replace(' ', '')
        # ASEC5 — même vérification que la connexion : le pas est consommé
        # (le code d'activation ne resservira pas à se connecter).
        if not code or not user.verify_totp(code):
            return Response(
                {'detail': 'Code invalide. Vérifiez le code à 6 chiffres de '
                           'votre application d\'authentification.'},
                status=status.HTTP_409_CONFLICT,
            )
        plain, hashed = _generate_recovery_codes()
        user.totp_enabled = True
        user.totp_recovery_codes = hashed
        user.save(update_fields=['totp_enabled', 'totp_recovery_codes'])
        # NTSEC30 — notification obligatoire de changement de sécurité.
        try:
            from apps.notifications.services import notify_security_change
            notify_security_change(
                user, 'Double authentification activée',
                'La double authentification (2FA) a été activée sur votre '
                'compte.')
        except Exception:
            pass
        return Response({
            'detail': 'Double authentification activée.',
            'recovery_codes': plain,
        })


class TwoFactorDisableView(APIView):
    """POST — désactive le 2FA. Exige un code TOTP/secours valide OU le mot de
    passe du compte. Efface le secret et les codes de secours."""
    permission_classes = [permissions.IsAuthenticated]
    # ASEC5 — 5 désactivations/heure par UTILISATEUR (en plus du défaut).
    throttle_classes = list(api_settings.DEFAULT_THROTTLE_CLASSES) + [
        Desactivation2FAThrottle]
    parser_classes = [JSONParser]

    @extend_schema(
        request=TwoFactorDisableRequete,
        responses=inline_serializer('TwoFactorDisableReponse', {
            'detail': drf_serializers.CharField()}))
    def post(self, request):
        user = request.user
        if not user.totp_enabled:
            return Response(
                {'detail': 'La double authentification n\'est pas activée.'},
                status=status.HTTP_409_CONFLICT,
            )
        entree = TwoFactorDisableRequete(data=request.data)
        entree.is_valid(raise_exception=True)
        code = entree.validated_data.get('code', '')
        password = entree.validated_data.get('password', '')
        ok = False
        if code and user.verify_totp(code):
            ok = True
        elif password and user.check_password(password):
            ok = True
        if not ok:
            return Response(
                {'detail': 'Vérification requise : fournissez un code valide '
                           'ou votre mot de passe pour désactiver la double '
                           'authentification.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user.totp_enabled = False
        user.totp_secret = None
        user.totp_recovery_codes = []
        user.save(update_fields=[
            'totp_enabled', 'totp_secret', 'totp_recovery_codes'])
        # NTSEC30 — notification obligatoire de changement de sécurité.
        try:
            from apps.notifications.services import notify_security_change
            notify_security_change(
                user, 'Double authentification désactivée',
                'La double authentification (2FA) a été désactivée sur votre '
                'compte.')
        except Exception:
            pass
        return Response({'detail': 'Double authentification désactivée.'})


class TwoFactorStatusView(APIView):
    """GET — état du 2FA pour l'utilisateur connecté (affichage Paramètres)."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = request.user
        return Response({
            'enabled': bool(user.totp_enabled),
            'recovery_codes_remaining': len(user.totp_recovery_codes or []),
        })


# ── Sessions actives & révocation (N96) ────────────────────────────────────
class SessionListView(generics.ListAPIView):
    """GET — liste les sessions actives (non révoquées) de l'utilisateur
    connecté, scopées à sa société. La session courante (déduite du cookie
    refresh) est marquée ``is_current`` pour l'affichage « cet appareil »."""
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = UserSessionSerializer
    pagination_class = None

    def get_queryset(self):
        user = self.request.user
        qs = UserSession.objects.filter(user=user, revoked=False)
        # Garde multi-tenant : ne jamais sortir de la société de l'utilisateur.
        if user.company_id:
            qs = qs.filter(company=user.company)
        return qs

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx['current_jti'] = _refresh_jti(
            self.request.COOKIES.get('refresh_token'))
        return ctx


class SessionRevokeView(APIView):
    """POST /auth/sessions/<pk>/revoke/ — révoque une session de l'utilisateur
    connecté : marque la ligne ``revoked`` ET blackliste son jeton de
    rafraîchissement pour qu'il ne puisse plus rafraîchir d'accès."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        user = request.user
        session = UserSession.objects.filter(
            pk=pk, user=user, revoked=False).first()
        # Scope multi-tenant supplémentaire.
        if session is not None and user.company_id \
                and session.company_id != user.company_id:
            session = None
        if session is None:
            return Response(
                {'detail': 'Session introuvable.'},
                status=status.HTTP_404_NOT_FOUND,
            )
        # AUD408 — le ``jti`` courant est lu AVANT le blacklistage : après lui,
        # ``RefreshToken(raw)`` lève (jeton blacklisté) et ``_refresh_jti``
        # renvoyait None, donc la branche « c'est ma propre session » ne se
        # déclenchait JAMAIS et les cookies de l'appareil n'étaient pas effacés.
        current_jti = _refresh_jti(request.COOKIES.get('refresh_token'))
        _blacklist_refresh_jti(session.jti)
        session.revoked = True
        session.save(update_fields=['revoked'])
        # Si l'utilisateur révoque SA session courante, on efface ses cookies
        # pour le déconnecter immédiatement de cet appareil.
        response = Response({'detail': 'Session révoquée.'})
        if current_jti and current_jti == session.jti:
            _clear_auth_cookies(response)
        return response


# ── Changement / rotation du mot de passe (N96) ────────────────────────────
class ChangePasswordView(APIView):
    """POST — change le mot de passe de l'utilisateur connecté.

    Corps : ``{"current_password": "...", "new_password": "..."}``. Vérifie le
    mot de passe courant, applique les validateurs Django, pose le nouveau,
    horodate ``password_changed_at`` et efface le drapeau de rotation forcée
    ``must_change_password``. Sert aussi bien au changement volontaire qu'au
    flux de rotation forcée déclenché par un administrateur."""
    permission_classes = [permissions.IsAuthenticated]
    # ASEC5 — 5 changements/heure par UTILISATEUR (en plus du défaut).
    throttle_classes = list(api_settings.DEFAULT_THROTTLE_CLASSES) + [
        ChangementMotDePasseThrottle]

    def post(self, request):
        from django.utils import timezone
        user = request.user
        current = request.data.get('current_password', '')
        new = request.data.get('new_password')
        if not user.check_password(current):
            return Response(
                {'detail': 'Mot de passe actuel incorrect.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not new:
            return Response(
                {'detail': 'Le nouveau mot de passe est requis.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        # AUD402 — validateurs Django + politique société FG22 via l'entrée
        # UNIQUE ``validate_new_password`` (le même helper garde désormais les
        # deux chemins de CRÉATION de compte). Messages et statut inchangés.
        from .password_policy import validate_new_password
        password_errors = validate_new_password(
            new, getattr(user, 'company', None), user=user)
        if password_errors:
            return Response(
                {'detail': ' '.join(password_errors)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user.set_password(new)
        user.must_change_password = False
        user.password_changed_at = timezone.now()
        user.save(update_fields=[
            'password', 'must_change_password', 'password_changed_at'])
        # NTSEC30 — notification obligatoire de changement de sécurité.
        try:
            from apps.notifications.services import notify_security_change
            notify_security_change(
                user, 'Mot de passe modifié',
                'Le mot de passe de votre compte vient d\'être modifié. Si '
                'vous n\'êtes pas à l\'origine de ce changement, contactez '
                'immédiatement votre administrateur.')
        except Exception:
            pass
        # VX242 — un changement de mot de passe doit révoquer toute AUTRE
        # session active (blackliste son jeton de rafraîchissement) : sans
        # cela, un attaquant qui a compromis le compte garde son refresh
        # jusqu'à expiration (jusqu'à 7 j) alors que la machinerie de
        # révocation existe déjà (SessionRevokeView / _blacklist_refresh_jti),
        # simplement jamais invoquée depuis ce chemin. La session COURANTE
        # (celle qui vient de changer le mot de passe) reste active.
        current_jti = _refresh_jti(request.COOKIES.get('refresh_token'))
        other_sessions = UserSession.objects.filter(user=user, revoked=False)
        if current_jti:
            other_sessions = other_sessions.exclude(jti=current_jti)
        sessions_revoked = 0
        for session in other_sessions:
            _blacklist_refresh_jti(session.jti)
            session.revoked = True
            session.save(update_fields=['revoked'])
            sessions_revoked += 1
        detail = 'Mot de passe mis à jour.'
        if sessions_revoked:
            detail += (
                f' {sessions_revoked} autre'
                f'{"s" if sessions_revoked > 1 else ""} session'
                f'{"s" if sessions_revoked > 1 else ""} déconnectée'
                f'{"s" if sessions_revoked > 1 else ""}.'
            )
        return Response({
            'detail': detail,
            'sessions_revoked': sessions_revoked,
        })
