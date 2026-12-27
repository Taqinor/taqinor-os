"""Permissions & enforcement transverses de la couche fondation ``core``.

ODX4 — Enforcement API des modules désactivés
----------------------------------------------

``DisabledModuleMiddleware`` renvoie **404** sur les endpoints d'un module
EXPLICITEMENT désactivé pour la société de l'appelant. Le mapping préfixe
d'URL → clé de module est dérivé des manifests ODX2 (``core.modules``) : le
2ᵉ segment de ``/api/django/<segment>/…`` désigne le module.

Invariants (règle #4 et frontières intactes) :

* **Défaut = actif** : sans ligne ``ModuleToggle`` désactivée, le comportement
  est BYTE-IDENTIQUE à aujourd'hui (aucun 404 nouveau).
* **Exemptions** : les couches fondation (``authentication``, ``roles``,
  ``parametres``, ``core``, ``records``, ``customfields``, ``audit``,
  ``reporting`` global, ``imports``) ne se coupent jamais ; ``publicapi`` est
  géré par ses propres clés API ; les endpoints PUBLICS tokenisés
  (``/api/django/public/…``, ``/proposal``, webhooks) ne sont JAMAIS bloqués.
* **Multi-tenant** : seule la société qui a désactivé le module voit le 404 ;
  les autres sociétés ne sont pas affectées.

``core`` reste une couche de base : le middleware lit la clé de module par
attribut sur les ``AppConfig`` (via ``core.modules``) — aucune importation d'app
domaine.
"""
from __future__ import annotations

from django.http import JsonResponse
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import SAFE_METHODS, BasePermission

import logging

logger = logging.getLogger(__name__)

# ─────────────────────────────────────────────────────────────────────────────
# YRBAC6/YRBAC7 — Registre central des champs sensibles
# ─────────────────────────────────────────────────────────────────────────────
# Noms de champs qui ne doivent JAMAIS apparaître dans un payload sérialisé /
# export / PDF rendu pour un rôle non autorisé. Chaque champ est associé au
# codename de permission qui SEUL autorise à le voir. Source unique de vérité
# réutilisée par le sweep anti-fuite (YRBAC6) et le mixin de masquage (YRBAC7).
SENSITIVE_FIELDS = {
    # Prix d'achat / coût fournisseur — jamais client-facing (règle produit).
    'prix_achat': 'prix_achat_voir',
    'prix_achat_unitaire': 'prix_achat_voir',
    'date_dernier_achat': 'prix_achat_voir',
    # Indicateurs de marge dérivés du coût d'achat.
    'marge': 'marge_voir',
    'marge_pct': 'marge_voir',
    'marge_brute': 'marge_voir',
    # Conditions revendeur / achat.
    'prix_revendeur': 'prix_achat_voir',
    # Rémunérations / données RH sensibles.
    'salaire': 'salaires_voir',
    'salaire_base': 'salaires_voir',
    'remuneration': 'salaires_voir',
    'salaire_net': 'salaires_voir',
    'salaire_brut': 'salaires_voir',
}


# Préfixes d'URL (2ᵉ segment de /api/django/<seg>/) TOUJOURS exemptés :
# couches fondation/techniques + surfaces publiques tokenisées. Un module
# absent de ce set ET absent des manifests installables reste, par prudence,
# non bloqué (défaut = actif).
EXEMPT_PREFIXES = frozenset({
    '',            # /api/django/token…, /auth… (authentication)
    'token',
    'admin',
    'auth',
    'roles',
    'parametres',
    'core',
    'records',
    'imports',       # dataimport
    'custom-fields',  # customfields
    'audit',
    'reporting',     # agrégat transverse — jamais coupé
    'contact',
    'publicapi',     # géré par ses propres clés API
    'public',        # endpoints publics tokenisés (jamais bloqués)
    'static',
})

# Préfixe d'URL → clé de module quand ils DIFFÈRENT du 2ᵉ segment brut.
# (Ex. l'URL est « gestion-projet » mais la clé de manifest est
# « gestion_projet ».) Les préfixes identiques à leur clé n'ont pas besoin
# d'entrée ici.
PREFIX_TO_MODULE = {
    'gestion-projet': 'gestion_projet',
    # Groupe NTAI — les copilotes IA sont montés sous `api/django/ai/` mais
    # appartiennent au module `ai_governance` : sans cette entrée, désactiver
    # le module ne couperait PAS ses endpoints (le manifeste annoncerait un
    # gating qui n'existe pas).
    'ai': 'ai_governance',
    # NTRET18/19 — monté sous `api/django/ecommerce-connect/` (tiret) alors que
    # la clé du module est `ecommerce_connect` (souligné) : sans cette entrée,
    # désactiver le module ne couperait PAS ses endpoints.
    'ecommerce-connect': 'ecommerce_connect',
}

# Racine HISTORIQUE des routes de l'API Django (conservée : plusieurs modules
# et tests s'y réfèrent).
_API_ROOT = 'api/django/'

# SOL7 — LES DEUX RACINES INTERNES. `erp_agentique/urls.py` monte la MÊME liste
# `_APP_URLS` sous `api/django/` (préfixe historique) ET sous `api/v1/`
# (YAPIC7) : mêmes vues, mêmes ViewSets, mêmes données. Le gating ne matchait
# que la première — un tenant dont le module `pos` était désactivé recevait bien
# un 404 sur `/api/django/pos/…` mais était SERVI NORMALEMENT sur
# `/api/v1/pos/…`. Le miroir doit être gardé exactement comme l'original : même
# extraction du 2ᵉ segment, MÊMES `EXEMPT_PREFIXES`, même `PREFIX_TO_MODULE`.
#
# Audit des exemptions `public` / `publicapi` (demandé par SOL7) :
#   * `public` — les routes publiques tokenisées (`api/django/public/…`,
#     `api/django/public/sav/…`, `…/pos/…`, `…/contrats/…`, `…/education/…`)
#     sont montées à la RACINE de l'urlconf, HORS de `_APP_URLS` : elles n'ont
#     donc AUCUN jumeau `api/v1/public/…`. L'exemption reste juste et son
#     élargissement au second préfixe n'ouvre rien (le chemin n'existe pas).
#     Elle doit rester : un lien PDF client envoyé par WhatsApp ne porte pas de
#     société résolue et ne doit jamais dépendre d'un ModuleToggle.
#   * `publicapi` — `apps.publicapi.urls` EST dans `_APP_URLS`, donc servi sous
#     les deux préfixes ; c'est l'écran d'administration des clés API, gardé par
#     l'authentification interne. Son manifeste porte `installable=False`, donc
#     `_installable()` ne l'aurait de toute façon jamais bloqué : l'exemption
#     est redondante mais exacte, on la garde pour l'intention. L'API publique
#     PAR CLÉ vit ailleurs (`api/public/…`) et ne matche aucune des deux
#     racines — elle reste hors périmètre, gardée par ses propres clés.
_API_ROOTS = (_API_ROOT, 'api/v1/')


def _module_key_for_path(path):
    """Renvoie la clé de module gérant ``path``, ou ``None`` si exempté.

    ``path`` est le chemin de la requête (``request.path``). On extrait le 2ᵉ
    segment après ``api/django/`` **ou** ``api/v1/`` (les deux montages de la
    même liste de routes internes — SOL7). Toute route hors de ces racines, ou
    dans les préfixes exemptés, renvoie ``None`` (jamais bloquée).
    """
    p = path.lstrip('/')
    for racine in _API_ROOTS:
        if p.startswith(racine):
            reste = p[len(racine):]
            break
    else:
        return None
    segment = reste.split('/', 1)[0]
    if segment in EXEMPT_PREFIXES:
        return None
    return PREFIX_TO_MODULE.get(segment, segment)


class DisabledModuleMiddleware:
    """Renvoie 404 sur les endpoints d'un module désactivé pour la société.

    Se place APRÈS l'authentification (pour lire ``request.user.company``).
    Sans utilisateur authentifié ou sans société, aucune action (défaut actif).
    """

    def __init__(self, get_response):
        self.get_response = get_response
        # Ensemble des clés de modules réellement installables (issu des
        # manifests). Une clé absente de cet ensemble n'est jamais bloquée.
        self._installable_keys = None

    def _installable(self):
        if self._installable_keys is None:
            from . import modules as modules_infra
            try:
                manifests = modules_infra.collect_manifests()
            except Exception:  # noqa: BLE001 — jamais casser le pipeline HTTP (D-ENF22-BLE001)
                logger.warning("installable : échec ignoré, comportement dégradé", exc_info=True)
                manifests = {}
            self._installable_keys = {
                k for k, m in manifests.items() if m.get('installable')
            }
        return self._installable_keys

    def _company(self, request):
        """Résout la société de l'appelant, best-effort (jamais d'exception).

        L'authentification de l'API est portée par DRF (JWT via cookie/Bearer)
        et n'est PAS encore résolue au niveau middleware pour les requêtes API.
        On réutilise donc ``CookieJWTAuthentication`` ici — silencieusement : un
        jeton absent/invalide ⇒ pas de société ⇒ aucun blocage (défaut actif).
        """
        # Session Django déjà résolue (admin, tests) ?
        user = getattr(request, 'user', None)
        company = getattr(user, 'company', None)
        if company is not None:
            return company
        try:
            from authentication.cookie_auth import CookieJWTAuthentication
            from rest_framework.exceptions import AuthenticationFailed
            from rest_framework_simplejwt.exceptions import TokenError
            try:
                result = CookieJWTAuthentication().authenticate(request)
            except (AuthenticationFailed, TokenError):
                # Jeton périmé/invalide = cas normal (ERR-JPB-BRUIT-DEGRADE-90-TRACES).
                logger.debug("company : jeton invalide, aucune société")
                return None
        except Exception:  # noqa: BLE001 — jeton invalide ⇒ pas de blocage (D-ENF22-BLE001)
            logger.warning("company : échec ignoré, comportement dégradé", exc_info=True)
            return None
        if result is None:
            return None
        return getattr(result[0], 'company', None)

    def __call__(self, request):
        key = _module_key_for_path(request.path)
        if key is not None and key in self._installable():
            company = self._company(request)
            if company is not None:
                from . import feature_flags
                if not feature_flags.module_actif(company, key):
                    return JsonResponse(
                        {'detail': 'Introuvable.'}, status=404)
        return self.get_response(request)


# ─────────────────────────────────────────────────────────────────────────────
# YRBAC5 — Permission scindée lecture/écriture par méthode HTTP
# ─────────────────────────────────────────────────────────────────────────────


def _user_has_or_legacy(user, code) -> bool:
    """Vrai si l'utilisateur porte la permission ERP ``code``.

    Repli HISTORIQUE (comme ``authentication.permissions.HasPermissionOrLegacy``)
    pour les comptes SANS rôle fin : un compte hérité (aucun ``role`` fin, ou
    palier Responsable/Admin) conserve l'accès qu'il avait avant l'introduction
    des permissions granulaires — on ne retire jamais un accès existant.
    """
    if not (user and user.is_authenticated):
        return False
    if getattr(user, 'is_superuser', False):
        return True
    role = getattr(user, 'role', None)
    if role is None:
        # Compte légacy sans rôle fin : repli sur le comportement historique
        # (le palier Responsable/Admin conserve l'écriture ; les autres restent
        # gardés par le code appelant côté lecture).
        return bool(getattr(user, 'is_responsable', False))
    return user.has_erp_permission(code)


#: Le RIB d'un fournisseur ou d'un sous-traitant sert à commander et à payer.
DROITS_COORDONNEES_BANCAIRES = ('achats_commander', 'achats_payer')


def lit_les_coordonnees_bancaires(user) -> bool:
    """Vrai si ``user`` lit le RIB d'un fournisseur ou d'un sous-traitant.
    La règle UNIQUE : fournisseurs, articles, sous-traitants et tiers."""
    return any(_user_has_or_legacy(user, code) for code in DROITS_COORDONNEES_BANCAIRES)


REFUS_ECRIRE_RIB = (
    'Des coordonnées bancaires ne s\'écrivent que par qui commande ou paie.')


def garder_le_rib(user, valeurs, cles=('rib',), instance=None):
    """Qui ne lit pas un RIB ne l'écrit pas : vide, il est ignoré ; non vide
    et différent de l'enregistré, l'écriture est refusée (403)."""
    if lit_les_coordonnees_bancaires(user):
        return
    garder_le_non_lu(valeurs, cles)
    for cle in cles:
        if cle in valeurs and valeurs[cle] != getattr(instance, cle, None):
            raise PermissionDenied(REFUS_ECRIRE_RIB)


def garder_le_non_lu(valeurs, cles) -> None:
    """Retire de ``valeurs`` les ``cles`` vides : un écran renvoie vide ce qui
    ne lui a pas été servi, et cela n'efface rien."""
    for cle in cles:
        if cle in valeurs and not valeurs[cle]:
            del valeurs[cle]


class ScopedPermission(BasePermission):
    """Permission « lecture ≠ écriture » pilotée par un mixin de viewset.

    Le viewset (via ``WriteScopedPermissionMixin``) expose ``read_permission``
    et ``write_permission`` ; cette classe route la vérification selon la
    méthode HTTP (méthode sûre → lecture, sinon → écriture). Un code de
    permission ``None`` signifie « aucune permission spécifique requise » pour
    ce côté (tout utilisateur authentifié passe), ce qui préserve le
    comportement historique quand seul le côté écriture est gardé.
    """

    def has_permission(self, request, view):
        user = getattr(request, 'user', None)
        if not (user and user.is_authenticated):
            return False
        # NTPRT5 — un compte PORTAIL externe (``portee != interne``) n'accède
        # JAMAIS à une route INTERNE gardée par ScopedPermission, même côté
        # lecture sans ``read_permission`` (où « authentifié suffisait »).
        # Les endpoints portail portent leur propre garde
        # (``roles.IsPortalScopedUser``) ; les endpoints communs essentiels
        # (auth/me, logout, token) restent sur IsAuthenticated/AllowAny, non
        # affectés. Littéral ``interne`` — pas d'import cross-app depuis core.
        if getattr(user, 'portee', 'interne') != 'interne':
            return False
        if request.method in SAFE_METHODS:
            code = getattr(view, 'read_permission', None)
        else:
            code = getattr(view, 'write_permission', None)
        if code is None:
            # Aucun code requis de ce côté → authentifié suffit.
            return True
        return _user_has_or_legacy(user, code)


def declared_action_permissions(view):
    """Permissions DÉCLARÉES sur l'``@action`` en cours de service, ou ``None``.

    Brique unique du repo pour écrire un ``get_permissions()`` par action SANS
    jeter en silence la garde qu'une ``@action`` déclare elle-même. Le patron
    correct est::

        def get_permissions(self):
            declared = declared_action_permissions(self)
            if declared is not None:
                return declared          # la garde de l'@action PRIME
            if self.action in READ_ACTIONS:
                return [IsAnyRole()]
            return [IsResponsableOrAdmin()]

    Sans cette première ligne, une surcharge qui branche uniquement sur
    ``self.action`` (``if self.action in {...}: … else: …``) rend le kwarg
    ``permission_classes=`` du décorateur COMPLÈTEMENT inopérant : l'endpoint
    est gardé par le tiering de la classe, pas par ce que son décorateur
    annonce. Selon le sens de l'écart c'est soit une sur-restriction (bénigne
    mais trompeuse), soit un endpoint SOUS-protégé (trou RBAC réel — cf. le bug
    ``contrats``/``campagne-revision`` documenté sous
    ``WriteScopedPermissionMixin``, et le cas ``ventes``/``paiement`` où trois
    ``@action`` d'écriture déclarées ``IsResponsableOrAdmin`` retombaient sur
    ``IsAnyRole``).

    Deux sources, dans cet ordre :

    1. ``action.kwargs['permission_classes']`` — la déclaration EXPLICITE du
       décorateur DRF (``@action`` pose ``func.kwargs``). Source d'autorité :
       elle reste juste même quand la valeur déclarée est ÉGALE au défaut de la
       classe.
    2. Repli — un ``permission_classes`` posé sur l'INSTANCE de vue et
       différent du défaut de classe (DRF applique les ``initkwargs`` de
       ``as_view()`` avant ``get_permissions()``), ce qui couvre aussi un
       ``as_view(permission_classes=…)`` écrit à la main dans un ``urls.py``.

    Renvoie une liste d'INSTANCES de permission (comme ``get_permissions()``),
    ou ``None`` quand l'action ne déclare rien — l'appelant applique alors son
    propre tiering.
    """
    action = getattr(view, 'action', None)
    handler = getattr(view, action, None) if action else None
    kwargs = getattr(handler, 'kwargs', None)
    if isinstance(kwargs, dict) and kwargs.get('permission_classes'):
        return [permission() for permission in kwargs['permission_classes']]
    instance_classes = getattr(view, 'permission_classes', None)
    if instance_classes and instance_classes != type(view).permission_classes:
        return [permission() for permission in instance_classes]
    return None


class PeutExecuterEditionMasse(BasePermission):
    """NTUX31 — ``ux.edition_masse.executer`` (souligné : ``ux_edition_masse_executer``).

    Garde FINE sur le repli PAR DÉFAUT de ``BulkEditViewSet.appliquer``
    (``core/views.py``) — s'ajoute EN PLUS du palier grossier hérité
    ``IsAdminOrResponsableTier`` déjà posé là (AUD816), jamais à sa place :
    une cible qui déclare ses PROPRES permissions (``register_bulk_target``)
    continue de primer et n'est pas concernée par ce code. Repli légacy
    conservé via ``_user_has_or_legacy`` — un compte hérité sans rôle fin garde
    exactement son accès actuel ; un rôle fin doit désormais porter le code
    pour que la case correspondante soit administrable dans l'éditeur de rôles.
    """

    message = (
        "Permission « ux.edition_masse.executer » requise pour exécuter une "
        "édition en masse.")

    def has_permission(self, request, view):
        user = getattr(request, 'user', None)
        if not (user and user.is_authenticated):
            return False
        if getattr(user, 'portee', 'interne') != 'interne':
            return False
        return _user_has_or_legacy(user, 'ux_edition_masse_executer')


class WriteScopedPermissionMixin:
    """Mixin de viewset : gate lecture/écriture par méthode HTTP (YRBAC5).

    Usage::

        class ProduitViewSet(WriteScopedPermissionMixin, TenantMixin,
                             viewsets.ModelViewSet):
            read_permission = 'stock_voir'
            write_permission = 'stock_gerer'

    Les méthodes sûres (GET/HEAD/OPTIONS) exigent ``read_permission`` ; les
    méthodes non-sûres (POST/PUT/PATCH/DELETE) exigent ``write_permission``.
    Un côté à ``None`` = « authentifié suffit » (préserve l'historique). Le
    repli légacy des comptes sans rôle fin est conservé (cf.
    ``_user_has_or_legacy``).

    NB : ce mixin pose ``ScopedPermission`` comme unique ``permission_classes``
    par défaut ; un viewset qui a besoin d'un ``get_permissions`` par action
    (ex. destroy admin-only) peut surcharger ``get_permissions`` en appelant
    ``super().get_permissions()`` puis en ajustant l'action ciblée.

    BUG réel corrigé : ``get_permissions()`` renvoyait INCONDITIONNELLEMENT
    ``[ScopedPermission()]``, ignorant tout ``permission_classes=`` déclaré
    directement sur une ``@action`` (ex. ``campagne-revision`` réservée
    ``IsAdminRole`` dans ``contrats.views.ContratViewSet``) — DRF applique un
    tel override en posant ``self.permission_classes`` sur l'instance de vue
    AVANT l'appel à ``get_permissions()`` (voir ``ViewSetMixin.as_view()`` /
    ``action.kwargs``), mais l'ancienne implémentation ne le lisait jamais.
    Conséquence concrète : un Responsable (repli légacy ``is_responsable`` via
    ``contrat_gerer``) passait la garde ``ScopedPermission`` en écriture sur
    ``campagne-revision``, alors que l'action est censée être STRICTEMENT
    réservée aux Administrateurs — un contournement RBAC réel, pas juste un
    test caduc. On respecte maintenant un override d'instance (différent du
    défaut de la classe) en retombant sur le comportement standard DRF —
    logique factorisée dans ``declared_action_permissions`` ci-dessus.
    """

    read_permission = None
    write_permission = None
    permission_classes = [ScopedPermission]

    def get_permissions(self):
        # Une garde déclarée par CETTE @action (ex.
        # `@action(permission_classes=[IsAdminRole])`) PRIME : on la respecte
        # au lieu de l'écraser par ScopedPermission.
        declared = declared_action_permissions(self)
        if declared is not None:
            return declared
        return [ScopedPermission()]
