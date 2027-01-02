"""Inventaire des permissions d'endpoint (YRBAC1).

Parcourt l'URLconf racine et, pour chaque vue/action DRF résolue, expose la
liste des ``permission_classes`` effectivement déclarées. Sert de source de
complétude :

* au test-inventaire YRBAC1 (``core/tests/test_endpoint_permission_inventory.py``),
  qui échoue si un endpoint résout à ``AllowAny`` seul hors allowlist ;
* à la matrice endpoint×rôle YRBAC2 (complétude des lignes) ;
* au durcissement des endpoints publics YRBAC9 (throttle/expiry).

``core`` reste FONDATION : ce module n'importe aucune app métier — il lit le
graphe d'URL déjà monté par Django et introspecte les attributs de classe.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from django.urls import URLPattern, URLResolver, get_resolver
from rest_framework.permissions import AllowAny, IsAuthenticated


@dataclass(frozen=True)
class EndpointPermissions:
    """Permissions déclarées pour un endpoint (préfixe URL + vue)."""
    pattern: str
    view_name: str
    permission_classes: tuple[str, ...]
    http_methods: tuple[str, ...] = field(default_factory=tuple)

    @property
    def is_allow_any(self) -> bool:
        return self.permission_classes == ("AllowAny",)

    @property
    def is_default_only(self) -> bool:
        """True si la seule permission est le défaut fourre-tout IsAuthenticated."""
        return self.permission_classes == ("IsAuthenticated",)


# Marqueur de segment : tout endpoint dont le chemin porte un segment
# ``public`` (…/public/…, …/public) est un lien tokenisé légitime — c'est la
# convention du repo (les blueprints publics vivent tous sous un segment
# ``public`` distinct des routeurs authentifiés).
_PUBLIC_SEGMENT = "public"

# Endpoints AllowAny légitimes qui n'ont PAS de segment ``public`` dans leur
# chemin (par nature publics/tokenisés). Toute NOUVELLE vue AllowAny hors de
# cette liste ET sans segment ``public`` fait échouer le test YRBAC1.
PUBLIC_ALLOWLIST_PREFIXES = (
    "api/django/token",                       # obtention/refresh/verify JWT
    "api/django/contact",                     # formulaire de contact (park-able)
    # N101b — demande d'inscription design-partner : parquée (TENANT_SIGNUP_ENABLED off → 404), throttlée + pot de miel,
    # ne crée JAMAIS de compte (approbation fondateur en console)
    "api/django/auth/signup-demande",
    "api/django/reporting/calendar",          # flux ICS calendrier tokenisé
    # NTDATA39 — rendu public d'un rapport via LIEN SIGNÉ expirant (7 j), throttlé, token opaque non énumérable ; jamais
    # la pièce jointe
    "api/django/reporting/rapports-partages",
    "api/django/rh/pointages/kiosque",        # guichet kiosque device-PIN throttlé
    "api/django/rh/promesses-embauche",       # promesse d'embauche tokenisée
    "api/django/gestion-projet/portail",      # portail avancement/CSAT tokenisé
    "api/django/notifications/push/vapid-public-key",  # clé VAPID (publique par nature)
    "api/django/identity/login-banner",       # NTSEC28 — bannière/mention légale pré-auth (AllowAny)
    # NTSEC5/6 — provisioning SCIM 2.0 (Users/Groups) : endpoints machine-à-
    # machine authentifiés par un jeton porteur ScimToken dédié (jamais le JWT
    # humain), scopés société via le company_slug de l'URL. AllowAny au niveau
    # DRF car l'auth Bearer SCIM + le scope tenant sont gérés dans la vue.
    "api/django/identity/scim",
    "api/django/health",                      # sondes liveness/readiness
    # Marketing PUBLIC (compta.urls) — tokenisés/webhooks, sans login, throttlés :
    "api/django/compta/webhooks/",            # webhooks entrants Brevo/SMS-STOP
    "api/django/compta/desinscription/",      # désinscription tokenisée (opt-out)
    "api/django/compta/double-optin/",        # confirmation double opt-in tokenisée
    "api/django/compta/r/",                   # redirection de lien tracké tokenisée
    "api/django/compta/enquetes-publiques/",  # enquête/NPS publique tokenisée
    "api/django/compta/reponses-enquete/",    # certificat PDF d'une réponse d'enquête
    "api/django/compta/evenements-marketing/",  # inscription publique à un événement
    "api/django/rh/carrieres",                # page carrières publique (flag-gated)
    # WIR64/FG206 — landing publique de capture de lead (FormulaireIntake) :
    # soumission AllowAny throttlée 30/min par IP, société résolue depuis le
    # slug du formulaire actif (jamais du corps), crée un lead crm via services.
    "api/django/marketing/intake/",
    # Auth publiques (JWT obtention/refresh, inscription société onboarding) :
    "api/django/auth/token",                  # obtention/refresh/verify JWT (auth.urls)
    # inscription société (onboarding) — ASEC13 : parquée (TENANT_SIGNUP_ENABLED off → 404)
    "api/django/auth/register-company",
    # TR-15 — mot de passe oublié : même réponse que le compte existe ou non,
    # débit limité, lien à usage unique qui expire ; le jeton voyage dans le corps.
    "api/django/auth/mot-de-passe-oublie",
    # Sondes/metrics montées sous core/ (déplacées depuis /health) :
    "api/django/core/health",                 # sondes liveness/readiness
    "api/django/core/metrics",                # métriques (probe monitoring)
    # Portail client compta tokenisé (relevé/factures via jeton, sans login) :
    "api/django/compta/portail",
    # Liens GED tokenisés (dépôt/signature électronique, sans login) :
    "api/django/ged/depot",
    "api/django/ged/signataire",
    "api/django/ged/signature",
    # Proposition de devis tokenisée (client, sans login — cf. RÈGLE #4 /proposal) :
    "api/django/ventes/proposal",
    # QX34 — suivi post-signature public en lecture seule, tokenisé (ShareLink),
    # alias sous le mount ventes/ (la même vue vit aussi sous public/). Sans login.
    "api/django/ventes/suivi",
    # Marketing PUBLIC (ODX10 — nouveau préfixe /marketing/, miroir de /compta/) :
    "api/django/marketing/webhooks/",         # webhooks entrants Brevo/SMS-STOP
    "api/django/marketing/desinscription/",   # désinscription tokenisée (opt-out)
    "api/django/marketing/double-optin/",     # confirmation double opt-in tokenisée
    "api/django/marketing/r/",                # redirection de lien tracké tokenisée
    "api/django/marketing/enquetes-publiques/",  # enquête/NPS publique tokenisée
    "api/django/marketing/reponses-enquete/",  # certificat PDF d'une réponse d'enquête
    "api/django/marketing/evenements-marketing/",  # inscription publique à un événement
    # NTPRT20 — candidature fournisseur publique (formulaire « devenir
    # fournisseur » de la page vitrine) : POST AllowAny DÉLIBÉRÉ (le candidat
    # n'a par définition pas encore de compte), société résolue depuis l'en-tête
    # Host (jamais du corps), champs strictement whitelistés, throttlé 10/h par
    # IP (CandidatureFournisseurThrottle) et dédupliqué côté service sur
    # (société, nom, statut en_attente). Ne crée qu'un fournisseur EN ATTENTE de
    # validation : aucun effet métier avant une validation authentifiée.
    "api/django/portail/fournisseurs/candidature",
    # NTMOB7 — décision d'approbation depuis une notification push : POST
    # AllowAny DÉLIBÉRÉ car un push est tapé sur un appareil dont la session JWT
    # a pu expirer. La preuve d'identité ET la décision sont scellées dans un
    # jeton signé HMAC (TimestampSigner, 24 h, une décision fixe par jeton) —
    # rien n'est lu du corps hormis ce jeton ; jeton invalide/expiré ⇒ 401 sans
    # fuite. Endpoint MUTANT, donc throttlé 60/h par IP (DecisionPushThrottle).
    "api/django/reporting/approbations-en-attente/decider-push",
    # Kiosque pointage : le motif routeur capture une ancre ^ dans le chemin :
    "api/django/rh/^pointages/kiosque",
    # NTCRM17/18 — salle de vente PUBLIQUE (deal room client) : GET AllowAny
    # DÉLIBÉRÉ, le client n'a par définition aucun compte. Le jeton
    # ``SalleVente.token`` (``secrets.token_urlsafe(32)``) est le SEUL secret ;
    # 404 générique pour un jeton inconnu/révoqué/expiré (aucune fuite
    # d'existence), 403 distinct si un mot de passe protège le lien, throttlé
    # 30/min par IP+jeton (PublicSalleVenteRateThrottle). Société scopée par la
    # salle, jamais par le corps ; aucun prix d'achat/marge n'est exposé.
    "api/django/crm/salle-vente/",
    # NTCRM21 — portail apporteur d'affaires : GET AllowAny DÉLIBÉRÉ (un
    # apporteur externe n'a pas de compte ERP). Le jeton
    # ``Apporteur.token_acces`` est le seul secret, l'apporteur inactif rend un
    # 404 générique, et la réponse est strictement limitée aux deals de CET
    # apporteur (portée société implicite via le tenant de l'apporteur).
    "api/django/crm/apporteur-portail/",
    # NTMKT22 — centre de préférences marketing self-service : GET/POST
    # AllowAny DÉLIBÉRÉ, même modèle de confiance que ``desinscription/<token>``
    # (XMKT3) — le jeton SIGNÉ porte la société ET le destinataire, rien n'est
    # lu de l'URL en clair, un jeton ne peut adresser aucun autre contact ;
    # jeton invalide/expiré ⇒ 400 propre sans fuite. Throttlé (intake public).
    "api/django/marketing/preferences/",
    # NTRET18/19 — webhooks « commande payée » Shopify / WooCommerce. AllowAny
    # DÉLIBÉRÉ : l'appelant est la PLATEFORME e-commerce, pas un humain — elle
    # n'a ni session ni JWT ERP. L'authentification réelle est la SIGNATURE
    # HMAC-SHA256 du corps brut, vérifiée AVANT tout traitement
    # (``shopify.connexion_signataire`` / ``woocommerce.connexion_signataire``
    # → ``common.connexion_par_signature`` → ``common.verify_hmac_base64``,
    # comparaison en temps constant via ``hmac.compare_digest``). Secret absent
    # ou signature fausse ⇒ aucune connexion signataire (JAMAIS d'acceptation
    # par défaut) ⇒ 401 sans effet de bord ; connecteur non configuré ⇒ 503
    # no-op. AUD212 — chaque ``ConnexionEcommerce`` porte son PROPRE secret et
    # la société est celle de la connexion qui a validé la signature, JAMAIS
    # déduite d'un en-tête de boutique fourni par l'appelant ni du corps ; le
    # traitement est idempotent (clé connexion+external_order_id : un rejeu
    # at-least-once ne crée pas deux factures). AUD202 — statut « payé » réel
    # et devise vérifiés avant tout effet de bord. Throttlés 60/min par IP
    # (``EcommerceWebhookThrottle``).
    "api/django/ecommerce-connect/shopify/webhook/commande/",
    "api/django/ecommerce-connect/woocommerce/webhook/commande/",
    # NTSRV2 — formulaire portail client -> ticket SAV : POST AllowAny
    # DÉLIBÉRÉ, le client est résolu CÔTÉ SERVEUR par le jeton d'accès de son
    # compte portail (``apps.portail.selectors.client_par_token_acces`` —
    # jamais un compte ERP, jamais une société lue du corps) ; jeton
    # inconnu/révoqué ⇒ 404 générique sans fuite d'existence. Honeypot
    # ``site_web`` (201 factice, rien créé) + throttle 30/min/IP
    # (SavPublicThrottle).
    "api/django/sav/portail/tickets/",
    # NTSRV3 — webhook WhatsApp Business entrant (canal SAV) : POST AllowAny
    # DÉLIBÉRÉ, l'appelant est la plateforme WhatsApp, pas un humain. GATED :
    # sans ``WHATSAPP_BUSINESS_API_KEY`` configurée, répond 404 comme s'il
    # n'existait pas, aucun appel sortant tenté. Tenant résolu CÔTÉ SERVEUR
    # (``SAV_WHATSAPP_COMPANY_ID``, jamais du corps), idempotent par
    # identifiant de message (``core.idempotency.dedupe_event`` — une
    # redélivrance Meta ne duplique rien), throttlé (SavPublicThrottle).
    "api/django/sav/webhooks/whatsapp-inbound/",
    # NTOBS — sondes/pages d'état publiques montées sous core/ : ZÉRO donnée
    # société (même politique que ``core/health`` déjà allowlisté juste
    # au-dessus). ``degraded-mode-status`` ne rend que l'état des dépendances
    # INFRA (lu par la page de statut publique NTOBS1 et le panneau admin) ;
    # ``trust-center`` ne rend que des entrées documentaires — le modèle
    # ``TrustCenterEntry`` ne porte AUCUN FK société.
    "api/django/core/degraded-mode-status",
    "api/django/core/trust-center",
    # NTDATA — téléchargement d'un export de réversibilité par LIEN SIGNÉ : le
    # jeton EST l'authentification (même modèle de confiance que
    # ``ged/depot``/``ventes/proposal`` ci-dessus), il est résolu par
    # ``core.signed_download.resoudre_lien`` et un jeton inconnu/expiré/révoqué
    # rend un 404 générique, sans fuite sur la raison. Le client n'a par
    # définition pas de session à ce moment-là (lien envoyé par e-mail).
    "api/django/core/export-reversibilite/telecharger/",
    # NTDOC10 — vérification PUBLIQUE d'un certificat de complétion : GET
    # AllowAny DÉLIBÉRÉ, l'empreinte SHA-256 imprimée sur le certificat (et
    # dans son QR) est l'UNIQUE clé, l'intégrité est RECALCULÉE à chaque appel
    # et la réponse ne contient JAMAIS le contenu ni le nom du document.
    # Throttlé 60/min par IP (``PublicVerificationCertificatThrottle``).
    "api/django/ged/verifier-certificat/",
    "api/schema",                             # OpenAPI (si activé plus tard)
    "api/docs",
    "api/redoc",
)


def _permission_class_names(view_class) -> tuple[str, ...]:
    """Noms des ``permission_classes`` déclarées sur une classe de vue.

    Lit l'attribut de classe (statique) — le plus fiable sans requête réelle.
    Un ``get_permissions`` par action reste résolu à l'exécution ; ce parcours
    statique remonte la garde DÉCLARÉE au niveau vue, ce qui suffit à détecter
    un ``AllowAny`` seul ou l'absence de garde métier.
    """
    perms = getattr(view_class, "permission_classes", None)
    if not perms:
        return tuple()
    return tuple(sorted(p.__name__ for p in perms))


def _iter_patterns(patterns, prefix=""):
    for entry in patterns:
        if isinstance(entry, URLResolver):
            new_prefix = prefix + str(entry.pattern)
            yield from _iter_patterns(entry.url_patterns, new_prefix)
        elif isinstance(entry, URLPattern):
            yield prefix + str(entry.pattern), entry


def build_inventory() -> list[EndpointPermissions]:
    """Recense chaque endpoint DRF résoluble et ses permissions déclarées."""
    inventory: list[EndpointPermissions] = []
    seen: set[tuple[str, str]] = set()
    resolver = get_resolver()
    for full_pattern, url_pattern in _iter_patterns(resolver.url_patterns):
        callback = url_pattern.callback
        view_class = getattr(callback, "cls", None) or getattr(
            callback, "view_class", None)
        if view_class is None:
            continue
        # Restreindre aux vues DRF (portent permission_classes / .as_view DRF).
        if not hasattr(view_class, "permission_classes"):
            continue
        perms = _permission_class_names(view_class)
        # Les vues sans permission_classes explicite héritent le défaut DRF
        # (IsAuthenticated) — on le matérialise pour la lisibilité.
        if not perms:
            perms = ("IsAuthenticated",)
        methods = tuple(sorted(getattr(callback, "actions", {}) or {}))
        key = (full_pattern, view_class.__name__)
        if key in seen:
            continue
        seen.add(key)
        inventory.append(EndpointPermissions(
            pattern=full_pattern,
            view_name=view_class.__name__,
            permission_classes=perms,
            http_methods=methods,
        ))
    inventory.sort(key=lambda e: (e.pattern, e.view_name))
    return inventory


def _is_allowlisted(pattern: str) -> bool:
    # Un segment ``public`` dans le chemin = lien tokenisé légitime (convention
    # du repo). Sinon, le préfixe doit figurer dans l'allowlist explicite.
    segments = pattern.strip("/").split("/")
    if _PUBLIC_SEGMENT in segments:
        return True
    # YAPIC7 — ``api/v1/`` monte la MÊME liste ``_APP_URLS`` que le préfixe
    # historique ``api/django/`` (mêmes vues, versioning littéral). Un endpoint
    # public déjà allowlisté sous ``api/django/<app>/…`` l'est donc à
    # l'identique sous son miroir ``api/v1/<app>/…`` : on normalise le préfixe
    # de version avant de comparer à l'allowlist (documentée pour ``api/django``).
    candidates = [pattern]
    if pattern.startswith("api/v1/"):
        candidates.append("api/django/" + pattern[len("api/v1/"):])
    return any(
        c.startswith(p)
        for c in candidates
        for p in PUBLIC_ALLOWLIST_PREFIXES
    )


def offending_allow_any(inventory=None) -> list[EndpointPermissions]:
    """Endpoints résolus à ``AllowAny`` seul HORS allowlist publique."""
    if inventory is None:
        inventory = build_inventory()
    return [
        e for e in inventory
        if e.is_allow_any and not _is_allowlisted(e.pattern)
    ]


def render_inventory_markdown(inventory=None) -> str:
    """Rend l'inventaire en Markdown (artefact ``docs/rbac-endpoint-inventory.md``)."""
    if inventory is None:
        inventory = build_inventory()
    lines = [
        "# Inventaire des permissions d'endpoint (YRBAC1)",
        "",
        "Régénéré par `core/tests/test_endpoint_permission_inventory.py`.",
        "Ne pas éditer à la main : lancer le test pour rafraîchir.",
        "",
        "| Endpoint | Vue | Permissions | Méthodes |",
        "| --- | --- | --- | --- |",
    ]
    for e in inventory:
        methods = ", ".join(e.http_methods) if e.http_methods else "—"
        perms = ", ".join(e.permission_classes)
        lines.append(f"| `{e.pattern}` | {e.view_name} | {perms} | {methods} |")
    lines.append("")
    return "\n".join(lines)


# Ré-exports pratiques.
__all__ = [
    "EndpointPermissions",
    "PUBLIC_ALLOWLIST_PREFIXES",
    "build_inventory",
    "offending_allow_any",
    "render_inventory_markdown",
    "AllowAny",
    "IsAuthenticated",
]
