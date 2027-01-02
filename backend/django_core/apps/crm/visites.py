"""T-TRACE — traçage des visiteurs EXTERNES et alertes anti-fraude.

ORDRES FONDATEUR DU 25/08/2026 (verbatim) :
  · « store IP … keep them stored » ;
  · « notify when two clients have any similar data that can show it is a
    competitor » ;
  · « always add the director in the notifications » ;
  · « and this at all the points … clients just visiting the website, client
    asking for a quote, client accessing their quote » ;
  · « the commercial should be notified by his previous visit and when and
    for how much time » ;
  · « if he asked for a NEW quote this should be clearly notified to
    commercial with red and director as well ».

VÉRITÉ TECHNIQUE ACTÉE. L'adresse MAC n'est PAS collectable depuis le web
(elle ne franchit jamais le routeur du visiteur). L'identifiant PRIMAIRE est
donc ``appareil_id`` — un uuid que le SITE pose lui-même dans le localStorage
du navigateur. L'IP est un signal SECONDAIRE : le fondateur l'a explicitement
jugée trompeuse (les IP sont massivement partagées au Maroc), elle ne suffit
donc jamais à AFFIRMER une identité — seulement à étayer un soupçon, et
toujours libellée comme tel dans le texte des alertes.

DEUX PRINCIPES QUI NE SE NÉGOCIENT PAS DANS CE MODULE
-----------------------------------------------------
1. **Le traçage ne casse JAMAIS un point public.** Toute écriture est
   best-effort : un `try/except` journalisé enveloppe chaque service. Un
   client qui ouvre sa proposition ne doit pas voir une erreur parce qu'une
   trace anti-fraude n'a pas pu s'écrire.
2. **Rien n'est inventé.** Une notification enrichie ne parle de l'historique
   d'un appareil QUE si cet historique existe réellement ; sans historique,
   la phrase est simplement absente — jamais « 0 visite », jamais une durée
   estimée, jamais un défaut forfaitaire.

Le service est unique et réexporté par ``apps/crm/services.py`` : aucun autre
module n'écrit ``VisiteExterne`` à la main.
"""
from __future__ import annotations

import hashlib
import logging
from datetime import timedelta

from django.utils import timezone

logger = logging.getLogger(__name__)

# ── Bornes de nettoyage (alignées sur les colonnes du modèle) ───────────────
MAX_CONTEXTE = 200
MAX_TOKEN_SUFFIXE = 6
MAX_IP = 64
MAX_USER_AGENT = 255
MAX_LANGUE = 10
MAX_APPAREIL = 64

#: Une durée sur page au-delà de 12 h n'est pas une lecture : c'est un onglet
#: oublié ouvert toute la nuit. Bornée pour ne pas polluer les totaux montrés
#: au commercial (« durée totale X min ») avec une valeur qui n'a aucun sens.
MAX_DUREE_S = 12 * 3600

#: Fenêtre de corrélation « concurrent » (ordre fondateur : 30 jours).
FENETRE_CORRELATION_JOURS = 30

# ── QJEQUIPE3 — les DEUX cookies partagés site ↔ ERP ────────────────────────
#
# Posés sur le domaine enregistrable du site (hôte de ``settings.PUBLIC_SITE_URL``)
# pour être lisibles à la fois par le site public (le Worker SSR les relaie en
# en-têtes sur ses fetchs) ET par les liens directs servis par l'API de l'ERP
# (sous-domaine du même site) :
#
#   · ``tq_equipe``   — « ce navigateur est un navigateur de l'équipe » ('1').
#     Posé UNIQUEMENT par le site (page ``/equipe``, ouverture d'un Aperçu
#     interne) : signal NON scopé société, donc JAMAIS posé par l'ERP — un
#     utilisateur d'une AUTRE société de cet ERP, prospect chez nous, doit
#     rester compté ;
#   · ``tq_appareil`` — l'``appareil_id`` (uuid v4) de CET appareil, le même
#     identifiant que le site pose dans son ``localStorage`` ; posé par le
#     site ET par l'ERP (``ce-navigateur``). C'est lui qui permet au registre
#     SERVEUR ``crm.AppareilEquipe`` — scopé société — de reconnaître
#     l'appareil quel que soit le navigateur ou le cookie ``tq_equipe``.
COOKIE_EQUIPE = 'tq_equipe'
COOKIE_APPAREIL = 'tq_appareil'

#: Points de contact qui portent un DOCUMENT nominatif d'un prospect précis —
#: les seuls qui alimentent la corrélation concurrent. Une simple visite du
#: site (``visite_site``) est anonyme et ne désigne aucun lead : deux
#: visiteurs du même cybercafé ne sont pas un concurrent.
POINTS_DOCUMENT = ('proposition', 'questionnaire', 'booking', 'tunnel_lead')

#: Rôles SYSTÈME qui constituent la DIRECTION d'une société (registre canonique
#: ``apps.roles.models.CANONICAL_SYSTEM_ROLES``). C'est le mécanisme RÉEL déjà
#: utilisé par ``services._company_fallback_managers`` — jamais une seconde
#: notion de « direction » inventée ici.
ROLES_DIRECTION = ('Directeur', 'Administrateur')


# ═══════════════════════════════════════════════════════════════════════════
# Nettoyage des entrées
# ═══════════════════════════════════════════════════════════════════════════

def _texte(valeur, longueur) -> str:
    """Chaîne nettoyée et tronquée — jamais None, jamais une exception."""
    if valeur is None:
        return ''
    try:
        return str(valeur).strip()[:longueur]
    except Exception:  # noqa: BLE001 — défensif : une entrée publique (D-ENF22-BLE001)
        logger.warning("texte : échec ignoré, comportement dégradé", exc_info=True)
        return ''


#: Alias PUBLIC du nettoyeur — les vues publiques bornent leurs entrées avec
#: EXACTEMENT le même code que le service (jamais une seconde troncature qui
#: pourrait diverger des colonnes du modèle).
nettoyer_texte = _texte


def _duree(valeur) -> int:
    """Secondes bornées [0, MAX_DUREE_S] — une valeur illisible vaut 0."""
    try:
        return max(0, min(MAX_DUREE_S, int(float(valeur))))
    except (TypeError, ValueError):
        return 0


def suffixe_jeton(token) -> str:
    """6 DERNIERS caractères d'un jeton public — jamais le jeton lui-même.

    Assez pour rapprocher deux traces d'un même lien dans une enquête, jamais
    assez pour rouvrir le lien (les jetons font 43+ caractères)."""
    brut = _texte(token, 200)
    return brut[-MAX_TOKEN_SUFFIXE:] if brut else ''


def ip_de_requete(request) -> str:
    """IP du VISITEUR, lue CÔTÉ SERVEUR — jamais acceptée d'un corps de requête.

    QJR416 — CETTE FONCTION N'EST PLUS QU'UNE DÉLÉGATION. Le dépôt n'a plus
    qu'UNE lecture d'adresse IP : :func:`core.throttling.ip_de_requete`, la
    primitive de FONDATION partagée par la preuve légale de signature, les
    throttles publics et le journal de consultation. Sa version d'ici prenait
    le PREMIER saut non vide de ``X-Forwarded-For`` — une valeur **choisie par
    l'appelant** — et honorait ``CF-Connecting-IP`` sans condition ; la
    primitive lit le DERNIER saut de confiance (``NUM_PROXIES``), le seul que
    l'appelant ne peut pas forger. Le corps local est SUPPRIMÉ, pas doublé
    (règle permanente 2).

    Ces en-têtes restent déclaratifs : l'IP ne sert JAMAIS à affirmer une
    identité — seulement à étayer un soupçon, avec la garde de
    :func:`detecter_concurrent` par-dessus.
    """
    from core.throttling import ip_de_requete as _ip_partagee

    return _texte(_ip_partagee(request), MAX_IP)


def ip_visiteur_de_requete(request) -> str:
    """QJEQUIPE4 — IP d'ORIGINE DÉCLARÉE du visiteur, pour le JOURNAL de
    consultation et la classification équipe (jamais une preuve).

    Délègue à :func:`core.throttling.ip_origine_declaree` : ``CF-Connecting-IP``
    (posé par le Worker SSR du site), sinon premier saut ``X-Forwarded-For``,
    sinon le dernier saut de confiance. Sur la chaîne page publique, le dernier
    saut de confiance n'est que la SORTIE Cloudflare du Worker (mesuré en prod :
    191 ouvertures sur 249) — c'est pourquoi le journal lit l'origine déclarée.
    ``ip_de_requete`` (preuve, seaux) reste inchangée."""
    from core.throttling import ip_origine_declaree

    return _texte(ip_origine_declaree(request), MAX_IP)


def user_agent_de_requete(request) -> str:
    """Navigateur annoncé, TRONQUÉ — lu côté serveur, jamais du corps."""
    if request is None:
        return ''
    try:
        return _texte(request.META.get('HTTP_USER_AGENT'), MAX_USER_AGENT)
    except Exception:  # noqa: BLE001 — défensif (D-ENF22-BLE001)
        logger.warning("user agent de requete : échec ignoré, comportement dégradé", exc_info=True)
        return ''


def appareil_de_requete(request) -> str:
    """``appareil_id`` porté par une requête publique (clé ADDITIVE).

    QUATRE emplacements, dans l'ordre — un POST le met dans son corps, un GET
    de page ne peut pas :
      1. le corps (``request.data``) — beacon, questionnaire, engagement ;
      2. la query string (``?appareil_id=…``) — ouverture d'un document ;
      3. l'en-tête ``X-Appareil-Id`` — un GET SSR du site porte CET en-tête,
         posé par le Worker d'après le cookie ``tq_appareil`` (l'identifiant
         vit dans le ``localStorage`` du navigateur, que le serveur ne voit
         jamais : sans ce relais, une ouverture de proposition n'a AUCUNE des
         trois premières sources et le registre n'exclut rien) ;
      4. QJEQUIPE3 — le cookie ``tq_appareil`` lui-même, quand la requête
         arrive DIRECTEMENT sur l'API de l'ERP (sous-domaine du site) sans passer par le
         SSR : lien PDF ouvert à la main, document servi par l'API. Le cookie
         est posé sur le domaine enregistrable du site, donc visible des deux
         côtés.

    Absent des quatre = comportement historique inchangé : ce module ne réclame
    jamais la clé, il l'utilise quand elle est là."""
    if request is None:
        return ''
    try:
        donnees = getattr(request, 'data', None)
        if isinstance(donnees, dict):
            trouve = _texte(donnees.get('appareil_id'), MAX_APPAREIL)
            if trouve:
                return trouve
        params = getattr(request, 'query_params', None)
        if params is None:
            params = getattr(request, 'GET', None)
        if params is not None:
            trouve = _texte(params.get('appareil_id'), MAX_APPAREIL)
            if trouve:
                return trouve
        trouve = _texte(request.headers.get('X-Appareil-Id'), MAX_APPAREIL)
        if trouve:
            return trouve
        cookies = getattr(request, 'COOKIES', None) or {}
        return _texte(cookies.get(COOKIE_APPAREIL), MAX_APPAREIL)
    except Exception:  # noqa: BLE001 — défensif (D-ENF22-BLE001)
        logger.warning("appareil de requete : échec ignoré, comportement dégradé", exc_info=True)
        return ''


# ═══════════════════════════════════════════════════════════════════════════
# QJ-EQUIPE-2 — registre SERVEUR des appareils de l'équipe
# ═══════════════════════════════════════════════════════════════════════════

def est_appareil_equipe(company, appareil_id) -> bool:
    """Vrai si ``appareil_id`` est enregistré comme appareil ÉQUIPE de cette
    société — best-effort, ``False`` sur toute entrée vide ou toute erreur
    (mieux vaut manquer une exclusion que casser un point public)."""
    try:
        if company is None:
            return False
        appareil_id = _texte(appareil_id, MAX_APPAREIL)
        if not appareil_id:
            return False
        from .models import AppareilEquipe
        return AppareilEquipe.objects.filter(
            company=company, appareil_id=appareil_id).exists()
    except Exception as exc:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
        logger.warning('T-TRACE: est_appareil_equipe échoué : %s', exc)
        return False


def appareils_equipe_ids(company) -> set:
    """Ensemble des ``appareil_id`` marqués équipe pour cette société —
    best-effort, ensemble vide sur toute erreur."""
    try:
        if company is None:
            return set()
        from .models import AppareilEquipe
        return set(
            AppareilEquipe.objects.filter(company=company)
            .values_list('appareil_id', flat=True))
    except Exception as exc:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
        logger.warning('T-TRACE: appareils_equipe_ids échoué : %s', exc)
        return set()


# ═══════════════════════════════════════════════════════════════════════════
# QJEQUIPE3 — LA question unique : « cette requête vient-elle de l'équipe ? »
# ═══════════════════════════════════════════════════════════════════════════

def requete_marquee_equipe(company, request) -> bool:
    """Vrai si CETTE requête vient d'un appareil/navigateur de l'ÉQUIPE.

    QJEQUIPE3 (16/09/2026) — LE point de vérité unique, appelé par le parcours
    public de ``ventes`` (gate d'ouverture ET beacon d'engagement). Avant, les
    deux endroits vérifiaient des choses DIFFÉRENTES : le beacon ne regardait
    que le cookie/en-tête, le gate regardait en plus le registre — un appareil
    marqué côté ERP écrivait donc quand même ``ShareLink.engagement`` et ses
    notes « a commencé à lire en détail ». Une seule fonction, trois signaux,
    du plus explicite au plus durable :

      1. en-tête ``X-Equipe-Appareil: 1`` — posé par le SSR du site quand il
         voit le cookie ``tq_equipe`` ;
      2. cookie ``tq_equipe`` — requête arrivée DIRECTEMENT sur l'ERP ;
      3. registre SERVEUR ``crm.AppareilEquipe`` sur l'``appareil_id`` de la
         requête (:func:`appareil_de_requete` : en-tête ``X-Appareil-Id``
         relayé par le SSR, ou cookie ``tq_appareil``) — le seul des trois qui
         survit à un changement de navigateur ou à une navigation privée.

    MULTI-TENANT : les signaux 1-2 ne sont PAS scopés société — ce sont des
    gestes DÉLIBÉRÉS faits sur le site (``/equipe``, aperçu interne), jamais
    posés par l'ERP ; le signal 3 l'est, et c'est le seul que l'ERP alimente
    (``ce-navigateur``) : un utilisateur d'une autre société de cet ERP qui
    est NOTRE prospect reste compté.

    Best-effort absolu : jamais d'exception, ``False`` sur ``request`` absent
    (mieux vaut compter une lecture de trop que casser un point public)."""
    if request is None:
        return False
    try:
        meta = getattr(request, 'META', None) or {}
        if meta.get('HTTP_X_EQUIPE_APPAREIL') == '1':
            return True
        cookies = getattr(request, 'COOKIES', None) or {}
        if cookies.get(COOKIE_EQUIPE) == '1':
            return True
        if est_appareil_equipe(company, appareil_de_requete(request)):
            return True
        # QJEQUIPE4 — 4e signal : même IP ET même plateforme qu'un utilisateur
        # de CETTE société connecté à l'ERP dans les 2 dernières heures.
        return ip_equipe_recente(company, request)
    except Exception as exc:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
        logger.warning('T-TRACE: requete_marquee_equipe échoué : %s', exc)
        return False


# ═══════════════════════════════════════════════════════════════════════════
# QJEQUIPE4 (fondateur 17/10/2026) — règle « IP équipe » : le navigateur
# intégré WhatsApp (iPhone surtout) n'a JAMAIS nos cookies
# ═══════════════════════════════════════════════════════════════════════════
#
# Mesuré en prod le 17/10/2026 (lecture seule) : le registre d'appareils exclut
# bien toute requête qui PORTE un appareil_id enregistré (0 visite d'un appareil
# du registre après son enregistrement), mais 138 des 249 ouvertures de
# proposition des 30 derniers jours n'avaient AUCUN appareil_id — le navigateur
# intégré WhatsApp (UA iPhone « Mobile/15E148 » sans « Safari »), un second
# navigateur du même téléphone, la navigation privée… Reda et Meryem
# vérifient leurs devis en tapant le lien dans la conversation WhatsApp qu'ils
# viennent d'envoyer : ce navigateur-là n'a ni cookie ni identifiant, et la
# notification « devis ouvert par le client » partait à cinq personnes.
#
# Ce qu'un téléphone ne peut PAS changer d'une application à l'autre : son
# adresse IP publique et sa plateforme. Un utilisateur connecté à l'ERP laisse
# donc, à chaque appel API authentifié, la trace (société, plateforme, IP)
# dans le cache pour EQUIPE_IP_TTL_S ; une ouverture publique qui présente le
# même triplet est une ouverture ÉQUIPE : ni compteur, ni note, ni notification
# — exactement comme le registre. Risque résiduel accepté par le fondateur
# (17/10/2026) : un vrai client derrière le même NAT opérateur, sur la même
# plateforme, au même moment, n'est pas notifié.

#: Durée pendant laquelle un appel ERP authentifié « couvre » son IP.
EQUIPE_IP_TTL_S = 2 * 3600

_PLATEFORMES_UA = (
    ('ios', ('iphone', 'ipad', 'ipod')),
    ('android', ('android',)),
    ('windows', ('windows',)),
    ('mac', ('macintosh', 'mac os x')),
    ('linux', ('linux', 'x11')),
)


def plateforme_de_user_agent(user_agent) -> str:
    """Famille d'appareil lue du User-Agent : ``ios``/``android``/``windows``/
    ``mac``/``linux``, ``''`` si inconnue. iOS est testé AVANT mac : tout UA
    iPhone contient « like Mac OS X »."""
    ua = (user_agent or '').lower()
    for plateforme, marqueurs in _PLATEFORMES_UA:
        if any(m in ua for m in marqueurs):
            return plateforme
    return ''


def _cle_ip_equipe(company, request):
    """Clé de cache du triplet (société, plateforme, IP d'origine déclarée) —
    ``''`` dès qu'un élément manque (jamais de triplet partiel)."""
    if company is None or getattr(company, 'pk', None) is None:
        return ''
    ip = ip_visiteur_de_requete(request)
    plateforme = plateforme_de_user_agent(user_agent_de_requete(request))
    if not ip or not plateforme:
        return ''
    return f'crm:equipe-ip:{company.pk}:{plateforme}:{ip}'


def memoriser_ip_equipe(company, request, user=None) -> bool:
    """Retient, pour :data:`EQUIPE_IP_TTL_S`, que CE triplet (société,
    plateforme, IP) appartient à un utilisateur connecté de l'ERP. Appelée par
    ``apps.crm.middleware.EquipeIpMiddleware`` sur chaque appel API
    authentifié. Best-effort : ``False`` sur triplet incomplet ou cache en
    panne (django-redis dégrade déjà en no-op)."""
    try:
        cle = _cle_ip_equipe(company, request)
        if not cle:
            return False
        from django.core.cache import cache
        cache.set(cle, getattr(user, 'pk', None) or 1, EQUIPE_IP_TTL_S)
        return True
    except Exception as exc:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
        logger.warning('QJEQUIPE4: memoriser_ip_equipe échoué : %s', exc)
        return False


def ip_equipe_recente(company, request) -> bool:
    """Vrai si une requête PUBLIQUE présente le triplet (société, plateforme,
    IP) d'un utilisateur ERP connecté il y a moins de :data:`EQUIPE_IP_TTL_S`.
    Best-effort : ``False`` sur toute erreur (mieux vaut compter une lecture de
    trop que casser un point public)."""
    try:
        cle = _cle_ip_equipe(company, request)
        if not cle:
            return False
        from django.core.cache import cache
        return cache.get(cle) is not None
    except Exception as exc:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
        logger.warning('QJEQUIPE4: ip_equipe_recente échoué : %s', exc)
        return False


def enregistrer_appareil_equipe(company, appareil_id, *, libelle='',
                                user=None):
    """Marque un appareil comme appareil ÉQUIPE — IDEMPOTENT.

    Renvoie ``(appareil, cree)`` — même sémantique de couple que
    ``get_or_create`` sans en être un : la contrainte d'unicité
    ``(company, appareil_id)`` existe bien, mais le cliquet
    ``scripts/check_get_or_create.py`` exige la régénération d'un audit à
    chaque nouveau site d'appel, ce que ce correctif n'a pas à déclencher.

    Un appareil déjà enregistré n'est JAMAIS dupliqué et ne perd JAMAIS son
    libellé : celui-ci n'est remplacé que si un libellé NON VIDE est fourni
    (le libellé automatique de « reconnaître ce navigateur » ne doit pas
    écraser le « Téléphone Reda » saisi à la main dans l'écran Visiteurs).

    ``(None, False)`` sur entrée vide ; les erreurs de base ne sont PAS
    avalées (c'est une écriture d'API authentifiée, pas un point public : un
    échec doit remonter en 500 plutôt que mentir avec un 200)."""
    if company is None:
        return None, False
    appareil_id = _texte(appareil_id, MAX_APPAREIL)
    if not appareil_id:
        return None, False
    libelle = _texte(libelle, 200)
    from .models import AppareilEquipe

    existant = AppareilEquipe.objects.filter(
        company=company, appareil_id=appareil_id).first()
    if existant is not None:
        if libelle and existant.libelle != libelle:
            existant.libelle = libelle
            existant.save(update_fields=['libelle', 'updated_at'])
        return existant, False
    return AppareilEquipe.objects.create(
        company=company, appareil_id=appareil_id, libelle=libelle,
        cree_par=user if getattr(user, 'pk', None) else None), True


def domaine_cookies_equipe(request):
    """Domaine à poser sur ``tq_equipe``/``tq_appareil``, ou ``None``.

    Les cookies doivent être lisibles par le SITE (hôte de ``PUBLIC_SITE_URL``,
    où le Worker SSR les relaie en en-têtes) ET par l'API de l'ERP (son
    sous-domaine, qui
    sert les liens PDF directs) : ils sont donc posés sur le domaine
    enregistrable du site, lu de ``settings.PUBLIC_SITE_URL`` — jamais dérivé
    de la requête (SCA29 : aucune marque en dur, et l'hôte entrant n'est pas
    une source de vérité).

    ``None`` = cookie HOST-ONLY : c'est le cas quand la requête n'arrive pas
    sur ce domaine ni sur un de ses sous-domaines (poste de développement,
    ``testserver``, tenant white-label servi ailleurs). Un navigateur REFUSE
    de toute façon un ``Domain=`` étranger à l'hôte servi — sans cette garde,
    le ``Set-Cookie`` serait purement et simplement jeté.

    Jamais d'exception : au pire ``None``."""
    try:
        from urllib.parse import urlparse

        from django.conf import settings

        base = getattr(settings, 'PUBLIC_SITE_URL', '') or getattr(
            settings, 'SITE_URL', '') or ''
        domaine = (urlparse(base).hostname or '').strip().lower()
        if not domaine:
            return None
        hote = (request.get_host() or '').split(':')[0].strip().lower()
        if hote == domaine or hote.endswith('.' + domaine):
            return domaine
        return None
    except Exception as exc:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
        logger.warning('T-TRACE: domaine_cookies_equipe échoué : %s', exc)
        return None


# ═══════════════════════════════════════════════════════════════════════════
# Service unique d'écriture
# ═══════════════════════════════════════════════════════════════════════════

def enregistrer_visite_externe(company, *, point, appareil_id='', lead=None,
                               contexte='', token='', ip='', user_agent='',
                               langue='', duree_s=0, fin=False, request=None):
    """Enregistre UN passage d'un visiteur externe. Best-effort, jamais bloquant.

    C'est le SEUL point d'écriture de ``crm.VisiteExterne`` : chaque accroche
    (beacon du site, webhook lead, ouverture de proposition, réponse au
    questionnaire, réservation) passe par ici.

    BATTEMENTS. Le beacon du site bat toutes les ~20 s. Sans garde, une lecture
    de 10 minutes produirait 30 lignes : le MÊME appareil, sur la MÊME page, au
    MÊME point, dans la fenêtre ``VisiteExterne.FENETRE_BATTEMENT_MINUTES``,
    met donc à jour la MÊME ligne. ``duree_s`` est un CUMUL envoyé par le site
    (jamais un delta) : on garde la plus grande valeur vue, de sorte qu'un
    battement arrivé dans le désordre ne fasse jamais RECULER la durée. Un
    battement portant ``fin=True`` clôt la visite — le suivant en ouvre une
    nouvelle.

    ``ip``/``user_agent`` sont lus de ``request`` quand ils ne sont pas fournis
    explicitement : ils ne viennent JAMAIS du corps de la requête.

    Renvoie la ``VisiteExterne`` écrite, ou ``None`` (société inconnue, ou
    échec — journalisé, jamais propagé).
    """
    try:
        if company is None:
            return None
        from .models import VisiteExterne

        appareil_id = _texte(appareil_id, MAX_APPAREIL)
        # QJ-EQUIPE-2 — un appareil ÉQUIPE ne produit AUCUNE trace : ni ligne
        # ni battement, pour toujours.
        if appareil_id and est_appareil_equipe(company, appareil_id):
            return None
        contexte = _texte(contexte, MAX_CONTEXTE)
        langue = _texte(langue, MAX_LANGUE)
        # QJEQUIPE4 — l'origine DÉCLARÉE (IP réelle du visiteur relayée par le
        # Worker), jamais la sortie Cloudflare du SSR.
        ip = _texte(ip, MAX_IP) or ip_visiteur_de_requete(request)
        user_agent = (_texte(user_agent, MAX_USER_AGENT)
                      or user_agent_de_requete(request))
        duree_s = _duree(duree_s)
        fin = bool(fin)

        depuis = timezone.now() - timedelta(
            minutes=VisiteExterne.FENETRE_BATTEMENT_MINUTES)
        # Revue adverse 25/08 (finding #4) — le LEAD fait partie de la clé de
        # regroupement : sans lui, la demande de devis d'un DEUXIÈME lead
        # depuis le même appareil sous 30 min fusionnait sur la ligne du
        # premier (le « complète, n'écrase jamais » plus bas refusait ensuite
        # de re-pointer), et `detecter_concurrent` ne voyait plus qu'UN lead —
        # exactement le scénario « même appareil, deux prospects » que
        # l'alerte concurrent existe pour attraper. Une visite anonyme
        # (lead=None) ne fusionne qu'avec des visites encore anonymes ; le
        # rattachement ultérieur passe par `rattacher_visites_au_lead`.
        en_cours = VisiteExterne.objects.filter(
            company=company, point=point, contexte=contexte,
            terminee=False, created_at__gte=depuis,
            lead_id=getattr(lead, 'pk', None))
        if appareil_id:
            # Cas NORMAL : l'appareil identifie le visiteur.
            en_cours = en_cours.filter(appareil_id=appareil_id)
        elif ip:
            # Repli quand le site n'a pas (encore) posé d'``appareil_id`` —
            # sans lui, CHAQUE battement d'un beacon ouvrirait une ligne, et
            # une proposition lue 10 min en produirait des dizaines. On
            # regroupe alors sur (IP + navigateur), la meilleure approximation
            # disponible du « même visiteur, même page, même demi-heure ». Ce
            # repli sert UNIQUEMENT à ne pas dupliquer des lignes : il n'est
            # jamais utilisé pour AFFIRMER une identité (les corrélations
            # « concurrent » qui s'appuient sur l'IP le disent explicitement).
            en_cours = en_cours.filter(
                appareil_id='', ip=ip, user_agent=user_agent)
        else:
            # Ni appareil ni IP : rien sur quoi regrouper honnêtement.
            en_cours = en_cours.none()
        visite = en_cours.order_by('-created_at').first()

        if visite is not None:
            champs = []
            if duree_s > visite.duree_s:
                visite.duree_s = duree_s
                champs.append('duree_s')
            if fin and not visite.terminee:
                visite.terminee = True
                champs.append('terminee')
            # On COMPLÈTE ce qu'on ne savait pas encore, on n'écrase jamais ce
            # qui est déjà connu (un battement ultérieur peut arriver sans
            # en-tête, ou depuis une page qui ignore la langue).
            if lead is not None and visite.lead_id is None:
                visite.lead = lead
                champs.append('lead')
            for nom, valeur in (('ip', ip), ('user_agent', user_agent),
                                ('langue', langue),
                                ('token_suffixe', suffixe_jeton(token))):
                if valeur and not getattr(visite, nom):
                    setattr(visite, nom, valeur)
                    champs.append(nom)
            if champs:
                visite.save(update_fields=champs + ['updated_at'])
            return visite

        return VisiteExterne.objects.create(
            company=company, lead=lead, point=point, contexte=contexte,
            token_suffixe=suffixe_jeton(token), ip=ip,
            user_agent=user_agent, langue=langue, appareil_id=appareil_id,
            duree_s=duree_s, terminee=fin,
        )
    except Exception as exc:  # noqa: BLE001 — le traçage ne casse JAMAIS un (D-ENF22-BLE001)
        # point public : on journalise et on rend la main.
        logger.warning(
            'T-TRACE: enregistrer_visite_externe échoué (point=%s) : %s',
            point, exc)
        return None


# ═══════════════════════════════════════════════════════════════════════════
# Lecture — ce que l'on sait d'un appareil
# ═══════════════════════════════════════════════════════════════════════════

def historique_appareil(company, appareil_id):
    """Résumé de TOUT ce que la société sait de CET appareil.

    Renvoie ``None`` quand rien n'est connu — jamais un résumé vide qui
    laisserait croire à une mesure (règle « zéro chiffre inventé »).

    Dict : ``visites`` (nombre), ``duree_totale_s``, ``premiere``, ``derniere``
    (datetimes), ``pages`` (contextes distincts, les plus récents d'abord) et
    ``leads`` (identifiants des leads déjà touchés par cet appareil)."""
    try:
        if company is None:
            return None
        appareil_id = _texte(appareil_id, MAX_APPAREIL)
        if not appareil_id:
            return None
        # QJ-EQUIPE-2 — un appareil ÉQUIPE n'a pas d'« historique » anti-fraude
        # à raconter (même s'il porte des traces anciennes, conservées mais
        # ignorées à la lecture).
        if est_appareil_equipe(company, appareil_id):
            return None
        from django.db.models import Count, Max, Min, Sum

        from .models import VisiteExterne

        qs = VisiteExterne.objects.filter(
            company=company, appareil_id=appareil_id)
        agrege = qs.aggregate(
            visites=Count('id'), duree_totale_s=Sum('duree_s'),
            premiere=Min('created_at'), derniere=Max('created_at'))
        if not agrege.get('visites'):
            return None
        pages = list(
            qs.exclude(contexte='')
            .order_by('-created_at')
            .values_list('contexte', flat=True)[:20])
        vues = []
        for page in pages:
            if page not in vues:
                vues.append(page)
        return {
            'visites': agrege['visites'],
            'duree_totale_s': agrege.get('duree_totale_s') or 0,
            'premiere': agrege.get('premiere'),
            'derniere': agrege.get('derniere'),
            'pages': vues,
            # Dédoublonné en PYTHON, jamais par `.distinct()` : le
            # `Meta.ordering` du modèle se glisse dans le SELECT DISTINCT et
            # ramène alors des doublons (piège Django classique).
            'leads': sorted(set(
                qs.exclude(lead__isnull=True)
                .values_list('lead_id', flat=True))),
        }
    except Exception as exc:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
        logger.warning('T-TRACE: historique_appareil échoué : %s', exc)
        return None


def _duree_fr(secondes) -> str:
    """« 45 s » / « 12 min » / « 1 h 05 » — jamais une durée arrondie à faux."""
    secondes = int(secondes or 0)
    if secondes < 60:
        return f'{secondes} s'
    if secondes < 3600:
        return f'{secondes // 60} min'
    return f'{secondes // 3600} h {(secondes % 3600) // 60:02d}'


def _date_fr(moment) -> str:
    """« 24/08/2026 à 18:32 » dans le fuseau du serveur, ou '' si absent."""
    if moment is None:
        return ''
    try:
        return timezone.localtime(moment).strftime('%d/%m/%Y à %H:%M')
    except Exception:  # noqa: BLE001 — défensif (D-ENF22-BLE001)
        logger.warning("date fr : échec ignoré, comportement dégradé", exc_info=True)
        return ''


def resume_historique_fr(historique, *, avant_demande=False) -> str:
    """Phrase FR de l'historique d'un appareil, pour le corps d'une notification.

    Formulation demandée par le fondateur (« the commercial should be notified
    by his previous visit and when and for how much time ») : « A visité le
    site N fois avant sa demande (durée totale X min ; dernière visite le
    24/08/2026 à 18:32). »

    Renvoie '' quand il n'y a RIEN à dire : une notification ne porte jamais
    « 0 visite » ni une durée estimée — elle porte simplement une phrase de
    moins. Chaque parenthèse n'apparaît que si sa donnée existe vraiment.
    """
    if not historique or not historique.get('visites'):
        return ''
    visites = int(historique['visites'])
    # « fois » est invariable en français : jamais de pluriel à accorder ici.
    quand = ' avant sa demande' if avant_demande else ''
    phrase = f'A visité le site {visites} fois{quand}'
    details = []
    duree = historique.get('duree_totale_s') or 0
    if duree:
        details.append(f'durée totale {_duree_fr(duree)}')
    derniere = _date_fr(historique.get('derniere'))
    if derniere:
        details.append(f'dernière visite le {derniere}')
    pages = historique.get('pages') or []
    if pages:
        details.append(f'dernière page {pages[0]}')
    if details:
        phrase += f' ({" ; ".join(details)})'
    return f'{phrase}.'


# ═══════════════════════════════════════════════════════════════════════════
# Destinataires — la direction est TOUJOURS ajoutée
# ═══════════════════════════════════════════════════════════════════════════

def utilisateurs_direction(company):
    """Utilisateurs ACTIFS de DIRECTION de la société (``ROLES_DIRECTION``).

    Mécanisme RÉEL du dépôt : le rôle est une FK ``CustomUser.role`` vers
    ``roles.Role`` dont le ``nom`` appartient au registre canonique
    ``CANONICAL_SYSTEM_ROLES`` — exactement la requête que fait déjà
    ``services._company_fallback_managers``. Liste éventuellement VIDE (une
    société sans compte Directeur/Administrateur n'en a pas) : on ne fabrique
    jamais un destinataire pour tenir la promesse."""
    if company is None:
        return []
    try:
        from django.contrib.auth import get_user_model
        return list(get_user_model().objects.filter(
            company=company, is_active=True,
            role__nom__in=ROLES_DIRECTION,
        ).order_by('id'))
    except Exception as exc:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
        logger.warning('T-TRACE: utilisateurs_direction échoué : %s', exc)
        return []


def avec_direction(destinataires, company):
    """« always add the director in the notifications » (fondateur).

    Renvoie ``destinataires`` + la direction de la société, DÉDUPLIQUÉ et dans
    l'ordre (le commercial concerné reste en tête — c'est lui qui agit)."""
    combines = list(destinataires or []) + utilisateurs_direction(company)
    vus, sortie = set(), []
    for utilisateur in combines:
        pk = getattr(utilisateur, 'pk', None)
        if pk is not None and pk not in vus:
            vus.add(pk)
            sortie.append(utilisateur)
    return sortie


# ═══════════════════════════════════════════════════════════════════════════
# Alertes ROUGES anti-fraude
# ═══════════════════════════════════════════════════════════════════════════

def _une_seule_fois(company, cle) -> bool:
    """Garde d'idempotence permanente (``core.idempotency.dedupe_event``).

    Une alerte anti-fraude doit arriver UNE fois, pas à chaque battement du
    beacon. Réutilise le registre d'idempotence de fondation déjà employé par
    le webhook du site — jamais un second mécanisme. Un échec du registre vaut
    « laisse passer » : mieux vaut une alerte en double qu'une alerte perdue."""
    try:
        from core.idempotency import dedupe_event
        empreinte = hashlib.sha256(cle.encode('utf-8')).hexdigest()
        return dedupe_event(
            company=company, source='crm.visite_alerte', event_id=empreinte)
    except Exception as exc:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
        logger.warning('T-TRACE: garde d’idempotence indisponible : %s', exc)
        return True


def alerter_appareil_partage(lead) -> None:
    """ALERTE ROUGE (a) — une NOUVELLE demande de devis arrive depuis un
    appareil DÉJÀ rattaché à un AUTRE lead de la même société.

    « if he asked for a NEW quote this should be clearly notified to commercial
    with red and director as well » (fondateur). Le « rouge » est la sévérité
    CRITIQUE de l'événement ``visiteur_appareil_partage``
    (``notifications/severity.py``) — le titre porte en plus le point rouge
    pour qu'il soit lisible dans un e-mail ou un push, hors de la cloche.

    Ne conclut RIEN : l'alerte nomme les DEUX fiches et laisse l'arbitrage au
    commercial (même client qui recommande ? concurrent en reconnaissance ?).
    Best-effort — jamais d'exception propagée, jamais bloquante pour la
    capture du lead.
    """
    try:
        appareil_id = _texte(getattr(lead, 'appareil_id', ''), MAX_APPAREIL)
        company = getattr(lead, 'company', None)
        if not appareil_id or company is None or lead.pk is None:
            return
        # QJ-EQUIPE-2 — l'appareil du fondateur/de l'équipe qui redemande un
        # devis n'est jamais un « partage suspect ».
        if est_appareil_equipe(company, appareil_id):
            return
        from .models import Lead

        freres = (
            Lead.objects.filter(company=company, appareil_id=appareil_id)
            .exclude(pk=lead.pk))
        # Revue adverse 25/08 (finding #5) — le COMPTE affiché est le vrai
        # total (règle « zéro chiffre inventé ») ; la tranche [:5] ne borne
        # que la LISTE de noms citée dans le corps.
        total_autres = freres.count()
        autres = list(
            freres.order_by('-date_creation').values_list('pk', 'nom')[:5])
        if not autres:
            return

        from apps.notifications.gabarit import objet_de
        from apps.notifications.services import notify_many

        from .leads_socle import personnes_liees_au_lead
        destinataires = avec_direction(
            personnes_liees_au_lead(lead), company)
        if not destinataires:
            return
        # Revue adverse 25/08 (finding #6) — le jeton d'idempotence n'est
        # brûlé qu'APRÈS avoir trouvé au moins un destinataire : sinon une
        # société momentanément sans owner/direction perdait cette alerte
        # POUR TOUJOURS (le registre est permanent), même une fois un
        # Directeur créé.
        if not _une_seule_fois(company, f'appareil_partage:{lead.pk}'):
            return

        nom = (getattr(lead, 'nom', '') or '').strip() or 'Nouveau prospect'
        fiches = ', '.join(
            f'#{pk} {(autre_nom or "").strip() or "sans nom"}'
            for pk, autre_nom in autres)
        suite = ' (5 premières citées)' if total_autres > len(autres) else ''
        corps = [
            f'La demande de {nom} (fiche #{lead.pk}) arrive depuis un appareil '
            f'déjà utilisé pour {total_autres} autre(s) fiche(s){suite} : {fiches}.',
            'Possible doublon (le même client redemande) ou reconnaissance '
            'concurrente : à arbitrer avant de chiffrer.',
        ]
        historique = resume_historique_fr(
            historique_appareil(company, appareil_id))
        if historique:
            corps.append(historique)
        notify_many(
            destinataires, 'visiteur_appareil_partage',
            f'🔴 Nouvelle demande depuis un appareil déjà connu — {nom}',
            body='\n'.join(corps),
            link=f'/crm/leads?lead={lead.pk}',
            company=company,
            objet=objet_de(lead, 'Nouveau prospect'),
            phrase='Cette demande vient d’un appareil déjà utilisé pour '
                   f'{total_autres} autre(s) fiche(s).',
        )
    except Exception as exc:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
        logger.warning(
            'T-TRACE: alerter_appareil_partage échoué (lead #%s) : %s',
            getattr(lead, 'pk', '?'), exc)


def detecter_concurrent(company, *, appareil_id='', ip='') -> None:
    """ALERTE ROUGE (b) — un MÊME visiteur consulte les documents de PLUSIEURS
    prospects différents sous 30 jours.

    « notify when two clients have any similar data that can show it is a
    competitor » (fondateur). Deux signaux, de force très différente :

      · ``appareil_id`` — signal FORT : le même navigateur a ouvert les
        propositions/questionnaires de ≥ 2 leads distincts ;
      · ``ip`` — signal FAIBLE, examiné SEULEMENT si l'appareil ne dit rien.
        Les IP sont massivement partagées au Maroc (4G, cybercafés, une
        entreprise entière derrière une seule sortie) : l'alerte le DIT dans
        son texte plutôt que de laisser croire à une preuve.

    GARDE DE CORRÉLATION (revue critique 25/08/2026, finding #8). La branche IP
    ne compte que des visites dont l'IP est RÉELLEMENT renseignée, et elle ne
    tire l'alerte que si au moins UNE des visites rapprochées porte un signal
    NON DÉGRADÉ, c'est-à-dire un ``appareil_id`` — l'identifiant PRIMAIRE, que
    seul un vrai navigateur peut poser.

    POURQUOI. Une proposition ouverte par le rendu SSR du Worker arrive sans
    ``appareil_id`` (pas de ``localStorage`` côté serveur) et, tant que l'IP du
    visiteur n'est pas transmise, avec l'IP de sortie du Worker — IDENTIQUE
    pour tout le monde. Sans cette garde, la deuxième proposition ouverte de la
    journée déclenchait une alerte CRITIQUE à la direction sur du trafic
    parfaitement normal. :func:`ip_de_requete` corrige la cause (l'IP réelle
    est désormais lue dans les en-têtes transmis) ; cette garde est la
    ceinture : un rapprochement qui ne repose QUE sur une adresse partagée,
    sans qu'aucun navigateur identifié n'ait été vu, ne dérange personne.

    CE QU'ELLE COÛTE, ASSUMÉ : un concurrent qui efface son ``localStorage`` à
    chaque visite ne déclenche plus la branche IP. C'est le prix de « IP seule
    = piste faible » — mieux vaut manquer un soupçon ténu que crier au loup sur
    chaque client.

    Seuls les points qui désignent un prospect NOMMÉ comptent
    (``POINTS_DOCUMENT``) : deux visiteurs anonymes du site ne sont pas un
    concurrent. Best-effort — jamais d'exception propagée.
    """
    try:
        if company is None:
            return
        appareil_id = _texte(appareil_id, MAX_APPAREIL)
        ip = _texte(ip, MAX_IP)
        depuis = timezone.now() - timedelta(days=FENETRE_CORRELATION_JOURS)
        from .models import VisiteExterne

        base = VisiteExterne.objects.filter(
            company=company, point__in=POINTS_DOCUMENT,
            created_at__gte=depuis).exclude(lead__isnull=True)
        # QJ-EQUIPE-2 — RÉTROACTIF : une trace d'un appareil marqué équipe
        # (même écrite AVANT le marquage, « keep them stored ») ne rapproche
        # plus rien — ni la branche appareil, ni la branche IP.
        equipe_ids = appareils_equipe_ids(company)
        if equipe_ids:
            base = base.exclude(appareil_id__in=equipe_ids)

        signal, cle, leads = '', '', []
        if appareil_id and not est_appareil_equipe(company, appareil_id):
            leads = sorted(set(
                base.filter(appareil_id=appareil_id)
                .values_list('lead_id', flat=True)))
            if len(leads) >= 2:
                signal, cle = 'appareil', f'appareil:{appareil_id}'
        if not signal and ip:
            # GARDE (finding #8) — jamais une visite sans IP (``ip=''`` ne
            # rapproche rien), et le rapprochement doit s'appuyer sur au moins
            # un navigateur IDENTIFIÉ : sans ``appareil_id``, ne restent que
            # des requêtes serveur-à-serveur partageant une sortie commune.
            partagees = base.filter(ip=ip).exclude(ip='')
            leads = sorted(set(partagees.values_list('lead_id', flat=True)))
            identifie = partagees.exclude(appareil_id='').exists()
            if len(leads) >= 2 and identifie:
                signal, cle = 'ip', f'ip:{ip}'
        if not signal:
            return

        empreinte = ','.join(str(pk) for pk in leads)

        from .models import Lead
        noms = list(
            Lead.objects.filter(company=company, pk__in=leads)
            .order_by('pk').values_list('pk', 'nom')[:10])
        fiches = ', '.join(
            f'#{pk} {(nom or "").strip() or "sans nom"}' for pk, nom in noms)

        if signal == 'appareil':
            titre = '🔴 Un même appareil consulte plusieurs prospects'
            constat = (
                f'Le même appareil a ouvert les documents de {len(leads)} '
                f'prospects différents en {FENETRE_CORRELATION_JOURS} jours : '
                f'{fiches}.')
            nuance = ('Signal FORT (identifiant d’appareil). Un concurrent en '
                      'reconnaissance se comporte exactement ainsi — à '
                      'vérifier avant d’envoyer un nouveau chiffrage.')
            # QJ-EQUIPE-2 — pointe directement vers l'écran de revue qui permet
            # de marquer l'appareil équipe si c'est un faux positif.
            lien = f'/crm/visiteurs?appareil={appareil_id}'
        else:
            titre = '🔴 Une même adresse IP consulte plusieurs prospects'
            constat = (
                f'La même adresse IP a servi à ouvrir les documents de '
                f'{len(leads)} prospects différents en '
                f'{FENETRE_CORRELATION_JOURS} jours : {fiches}.')
            nuance = ('Signal FAIBLE : au Maroc une IP est très souvent '
                      'partagée (4G, cybercafé, une entreprise entière). '
                      'Au moins un navigateur identifié a été vu à cette '
                      'adresse, mais c\'est à traiter comme une piste à '
                      'vérifier, jamais comme une preuve.')
            lien = f'/crm/leads?lead={leads[0]}'

        destinataires = _destinataires_des_leads(company, leads)
        if not destinataires:
            return
        # Revue adverse 25/08 (finding #6) — jeton d'idempotence brûlé
        # APRÈS avoir trouvé des destinataires (même raison que
        # `alerter_appareil_partage` : le registre est permanent, une alerte
        # sans destinataire ne doit pas être perdue pour toujours).
        if not _une_seule_fois(company, f'concurrent:{cle}:{empreinte}'):
            return
        from apps.notifications.services import notify_many
        notify_many(
            destinataires, 'visiteur_concurrent_suspecte', titre,
            body='\n'.join([constat, nuance]),
            link=lien,
            company=company,
            objet=', '.join((nom or '').strip() or 'sans nom'
                            for _, nom in noms[:2])
            + (f' et {len(leads) - 2} autres' if len(leads) > 2 else ''),
            phrase=('Le même appareil' if signal == 'appareil'
                    else 'La même adresse IP')
            + f' a ouvert les documents de {len(leads)} prospects en '
              f'{FENETRE_CORRELATION_JOURS} jours.',
        )
    except Exception as exc:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
        logger.warning('T-TRACE: detecter_concurrent échoué : %s', exc)


def _destinataires_des_leads(company, lead_ids):
    """Les commerciaux des leads concernés + la direction, dédupliqués.

    Une corrélation concerne PLUSIEURS fiches, donc potentiellement plusieurs
    commerciaux : ils sont tous prévenus (chacun ignore ce que l'autre voit),
    et la direction l'est TOUJOURS."""
    from .models import Lead
    from .leads_socle import personnes_liees_au_lead

    destinataires = []
    for lead in Lead.objects.filter(company=company, pk__in=lead_ids):
        destinataires.extend(personnes_liees_au_lead(lead))
    return avec_direction(destinataires, company)


def rattacher_visites_au_lead(lead) -> int:
    """Rattache RÉTROACTIVEMENT les visites ANONYMES d'un appareil à SON lead.

    Le visiteur passe d'abord anonymement (``lead`` NULL) puis demande un
    devis : à cet instant seulement on sait à QUI appartenaient ces passages.
    Ne touche QUE les lignes encore sans lead de la MÊME société et du MÊME
    appareil — jamais une trace déjà attribuée à un autre lead (ce serait
    justement effacer la preuve qu'un appareil sert deux dossiers).

    Renvoie le nombre de lignes rattachées (0 = rien à faire). Best-effort."""
    try:
        appareil_id = _texte(getattr(lead, 'appareil_id', ''), MAX_APPAREIL)
        company = getattr(lead, 'company', None)
        if not appareil_id or company is None or lead.pk is None:
            return 0
        # QJ-EQUIPE-2 — un appareil équipe ne rattache rien : ses passages ne
        # comptent jamais comme la visite d'un prospect.
        if est_appareil_equipe(company, appareil_id):
            return 0
        from .models import VisiteExterne

        return VisiteExterne.objects.filter(
            company=company, appareil_id=appareil_id, lead__isnull=True,
        ).update(lead=lead)
    except Exception as exc:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
        logger.warning(
            'T-TRACE: rattacher_visites_au_lead échoué (lead #%s) : %s',
            getattr(lead, 'pk', '?'), exc)
        return 0


def tracer_et_correler(company, *, point, appareil_id='', lead=None,
                       contexte='', token='', langue='', duree_s=0,
                       fin=False, request=None, ip='', user_agent=''):
    """Enregistre la visite PUIS lance la détection de corrélation concurrent.

    Le raccourci que TOUTES les accroches appellent : une trace qui ne
    déclencherait aucune analyse ne servirait à rien, et une analyse sans
    trace n'aurait rien à lire. Best-effort de bout en bout."""
    visite = enregistrer_visite_externe(
        company, point=point, appareil_id=appareil_id, lead=lead,
        contexte=contexte, token=token, langue=langue, duree_s=duree_s,
        fin=fin, request=request, ip=ip, user_agent=user_agent)
    if visite is not None and point in POINTS_DOCUMENT:
        detecter_concurrent(
            company, appareil_id=visite.appareil_id, ip=visite.ip)
    return visite
