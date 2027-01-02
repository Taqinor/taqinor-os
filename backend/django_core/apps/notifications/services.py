"""N75 — Service d'émission de notifications.

`notify(user, event_type, title, body, link=None)` est le SEUL point d'entrée.
Il respecte les préférences de l'utilisateur :
  - crée TOUJOURS la ligne in-app quand le canal in-app est activé pour cet
    événement (défaut : activé) ;
  - diffuse vers WhatsApp / email / SMS via les intégrations EXISTANTES
    uniquement si le canal est activé ET réellement configuré.

La diffusion hors-app est best-effort : toute erreur est capturée et journalisée,
JAMAIS propagée à l'appelant — émettre une notification ne doit jamais casser le
flux métier qui la déclenche. Sans configuration, les canaux hors-app sont des
NO-OP silencieux (comportement actuel préservé).
"""
import logging

from django.db import transaction
from django.db.models import F, Q
from django.utils import timezone

from authentication.selectors import peut_se_connecter

from .models import (
    Channel,
    Notification,
    NotificationPreference,
    NotificationRoutingRule,
)
from .destinataires import (
    AUTEUR_COURANT, auteur_a_ecrire, destinataires_par_defaut, est_son_propre_geste,
)
from .gabarit import (
    accorde, au_format, champs_de_ligne, cle_d_approbation, pour_l_email,
    push_discret)
from .types_evenements import POUR_LE_PORTAIL, EventType

logger = logging.getLogger(__name__)


# Défauts sensibles, par événement. In-app activé partout ; les canaux hors-app
# restent désactivés par défaut (rien de spammeur). L'utilisateur peut les
# activer dans ses préférences. Ces défauts s'appliquent en l'ABSENCE de ligne
# NotificationPreference.
DEFAULT_PREFS = {
    'in_app': True,
    'whatsapp': False,
    'email': False,
    # NTMOB8 ; NT-25 — seulement pour ce qui attend un geste.
    'push': True,
}

# QW8 — Le founder a choisi « email gratuit maintenant » pour l'obligation de
# rappel (QW4) : le canal email est activé PAR DÉFAUT pour ces deux événements
# (override par événement) — un rappel demandé mérite mieux qu'une simple
# ligne in-app qui peut passer inaperçue. Reste surchargeable par une ligne
# ``NotificationPreference`` explicite (``resolve_prefs`` la préfère toujours).
EVENT_DEFAULT_OVERRIDES = {
    'lead_callback_requested': {'email': True},
    'lead_callback_sla_breach': {'email': True},
    # MRY3 — l'arrivée d'un lead est l'événement le plus périssable du CRM
    # (« rappelé en moins de 5 minutes ») : Meryem doit le recevoir aussi par
    # e-mail, pas seulement en in-app + push. Reste surchargeable par une
    # ligne `NotificationPreference` explicite.
    'lead_new': {'email': True},
    # MRY17 — les deux événements du travail quotidien de Meryem : elle
    # doit les recevoir aussi par e-mail, pas seulement en in-app.
    'relance_due': {'email': True},
    'premier_contact_depasse': {'email': True},
    # NTPRT18 — un compte portail (client/fournisseur/partenaire) ne vit pas
    # connecté à l'ERP toute la journée comme un collaborateur interne : la
    # cloche in-app seule passerait inaperçue. Email ON par défaut pour les
    # 4 événements portail (SendGrid/Brevo-gated : no-op sans clé, comme le
    # canal interne — voir `_is_email_configured`), surchargeable comme
    # toujours par une ligne `NotificationPreference` explicite.
    'portail_devis_pret': {'email': True},
    'portail_facture_echue': {'email': True},
    'portail_jalon_chantier_atteint': {'email': True},
    'portail_ticket_maj': {'email': True},
}

# ERR91 — Bornes cohérentes pour la ligne in-app. `title` (255) et `link` (512)
# sont déjà tronqués sur leur taille de colonne ; le corps (TextField, sans
# limite de colonne) l'était pas — un appelant pouvait écrire une notification
# arbitrairement grosse. On borne le corps de façon cohérente.
MAX_BODY_LEN = 2000
#: Un service d'envoi muet ne retient pas le geste de la personne au-delà de
#: ces secondes : l'envoi compte comme échoué et sera retenté (``envois.py``).
ATTENTE_RESEAU = 10


def default_prefs_for(event_type):
    """Retourne les toggles par défaut pour un événement (copie mutable).

    QW8 — applique un override par événement (``EVENT_DEFAULT_OVERRIDES``)
    quand il existe, sinon les défauts génériques ``DEFAULT_PREFS``."""
    from .severity import ACTION_EVENT_TYPES, INFO_QUI_SONNE
    prefs = dict(DEFAULT_PREFS)
    # NT-25 — une information attend dans la cloche, elle ne sonne pas.
    prefs['push'] = (
        event_type in ACTION_EVENT_TYPES or event_type in INFO_QUI_SONNE)
    prefs.update(EVENT_DEFAULT_OVERRIDES.get(event_type, {}))
    return prefs


def resolve_prefs(user, event_type, choix=None, poses=None):
    """Préférences effectives (ligne stockée sinon défauts). Best-effort.
    ``choix``, ``poses`` : lignes et réglages du rôle déjà lus, par type."""
    try:
        pref = choix.get(event_type) if choix is not None else (
            NotificationPreference.objects.filter(
                user=user, event_type=event_type).first())
    except Exception:  # pragma: no cover - défensif
        logger.warning("resolve prefs : échec ignoré, comportement dégradé", exc_info=True)
        pref = None
    if pref is None:
        from .defauts_role import defauts_de  # NT-45
        return defauts_de(user, event_type, poses)
    from .reglages import OBLIGATOIRES
    toujours = event_type in OBLIGATOIRES  # NT-30
    return {
        'in_app': toujours or pref.in_app,
        'whatsapp': pref.whatsapp,
        'email': pref.email,
        'push': toujours or pref.push,
    }


def _is_email_configured():
    """Réutilise l'helper de configuration email des ventes (Brevo/SMTP)."""
    try:
        from apps.ventes.email_service import is_email_configured
        return is_email_configured()
    except Exception:  # pragma: no cover - défensif
        logger.warning("is email configured : échec ignoré, comportement dégradé", exc_info=True)
        return False


def _branded_html(company, sujet, corps, **pied):
    """VX76 — wrapper HTML de marque (logo + en-tête navy + pied) autour du
    corps texte existant. Best-effort : jamais d'exception, jamais de
    changement du corps texte brut conservé en repli MIME."""
    try:
        from apps.parametres.selectors import company_identity
        from core.selectors import wrap_email_html
        identite = company_identity(company) if company is not None else {}
        return wrap_email_html(
            sujet, corps,
            company_nom=identite.get('nom', ''),
            company_adresse=identite.get('adresse', ''),
            company_telephone=identite.get('telephone', ''),
            company_email=identite.get('email', ''),
            couleur_principale=identite.get('couleur_principale', ''),
            **pied,
        )
    except Exception:  # noqa: BLE001 — un email ne casse jamais sur ce point (D-ENF22-BLE001)
        logger.warning("branded html : échec ignoré, comportement dégradé", exc_info=True)
        return ''


MOTIF_PORTAIL = 'Vous recevez cet e-mail parce que vous avez un espace client chez nous.'


def pied_de_l_email(event_type, link, instance=None):
    """NT-48 — le bouton, le motif et le réglage d'un e-mail. Sans adresse
    publique de l'ERP (``PUBLIC_BASE_URL``) ni bouton ni lien : un lien
    relatif ne s'ouvre pas dans une messagerie."""
    from django.conf import settings

    from .liens import lien_suivi
    base = (getattr(settings, 'PUBLIC_BASE_URL', '') or '').rstrip('/')
    if event_type in POUR_LE_PORTAIL:
        # TXT-1 — lu par un client : les réglages de l'ERP lui sont fermés.
        return {'motif': MOTIF_PORTAIL, **(
            {'bouton': ('Ouvrir votre espace client', f'{base}{link}')}
            if base and link and str(link).startswith('/') else {})}
    type_ = dict(EventType.choices).get(event_type, event_type)
    motif = instance.get_reason_display() if (
        instance is not None and instance.reason) else ''
    pied = {'motif': f'Vous recevez « {type_} »'
                     + (f' : {motif}.' if motif else '.')}
    if base:
        pied['reglage'] = f'{base}/parametres/notifications#{event_type}'
        if link and str(link).startswith('/'):
            pied['bouton'] = (
                'Ouvrir ma liste' if event_type == EventType.DIGEST
                else 'Ouvrir le dossier',
                base + lien_suivi(link, instance, 'email'))
    return pied


def _pied_en_texte(bouton=None, motif='', reglage=''):
    lignes = [f'{bouton[0]} : {bouton[1]}'] if bouton else []
    lignes += [' '.join(filter(None, (
        motif, reglage and f'Régler ou arrêter cet envoi : {reglage}')))] \
        if motif else []
    return ''.join(f'\n\n{ligne}' for ligne in lignes)


def _dispatch_email(user, title, body, **pied):
    """Diffuse une notification par email via le backend Django configuré.

    NO-OP silencieux si l'email n'est pas configuré ou si l'utilisateur n'a pas
    d'adresse. Best-effort : jamais d'exception remontée. ``None`` : la demande
    était transmise quand la réponse a manqué, l'e-mail a pu partir.

    VX76 — le corps texte reste le corps MIME principal (repli ``text/plain``
    inchangé) ; une alternative ``text/html`` brandée (wrapper logo/en-tête
    navy/pied) est ajoutée quand le rendu réussit — additif, jamais cassant."""
    dest = (getattr(user, 'email', '') or '').strip()
    from .silence import a_pu_partir, est_muet, noter_panne
    if not dest or not _is_email_configured() or est_muet('email'):
        return False
    try:
        from django.conf import settings
        from django.core.mail import EmailMultiAlternatives, get_connection
        from_email = getattr(settings, 'DEFAULT_FROM_EMAIL', '') or 'noreply@erp.local'
        connection = get_connection(
            fail_silently=False, timeout=ATTENTE_RESEAU)
        objet, corps = pour_l_email(title, body)
        msg = EmailMultiAlternatives(
            subject=objet, body=corps + _pied_en_texte(**pied),
            from_email=from_email, to=[dest], connection=connection,
        )
        html = _branded_html(
            getattr(user, 'company', None), objet, corps,
            apercu=body or '', **pied)
        if html:
            msg.attach_alternative(html, 'text/html')
        # APAR19 — le VRAI résultat du backend (nombre de messages remis ;
        # 0 quand l'envoi échoue en ``fail_silently``), plus un True d'office.
        return bool(msg.send())
    except Exception as exc:  # noqa: BLE001 — l'appelant lit le résultat (D-ENF22-BLE001)
        logger.warning('Notification email échouée (compte %s) : %s',
                       getattr(user, 'pk', None), type(exc).__name__)
        noter_panne('email', exc)
        return None if a_pu_partir(exc) else False


def _whatsapp_link(user, title, body):
    """Construit un lien wa.me PRÊT à envoyer (pas d'envoi automatique).

    Réutilise le builder d'URL WhatsApp existant. Renvoie l'URL ou None. La
    plateforme WhatsApp ne permet pas d'envoi serveur sans l'API payante : on se
    contente de préparer le lien (no-op fonctionnel), comme le reste de l'ERP."""
    phone = (getattr(user, 'phone_number', '') or '').strip()
    if not phone:
        return None
    try:
        from apps.ventes.utils.whatsapp import build_wa_url
        message = title if not body else f'{title}\n\n{body}'
        return build_wa_url(phone, message)
    except Exception as exc:  # pragma: no cover - défensif
        logger.warning('Lien WhatsApp de notification échoué : %s', exc)
        return None


def _dispatch_whatsapp(user, title, body):
    """Prépare le lien WhatsApp (no-op si numéro absent) — n'ENVOIE rien.

    APAR19 — renvoie toujours ``False`` : sans transport serveur, aucun
    message ne part ; le journal dit « non envoyé » au lieu de « envoyé »."""
    _whatsapp_link(user, title, body)
    return False


def resolve_vapid_keys():
    """Renvoie la paire VAPID effective `(public, private)`.

    Précédence (N109) :
      1. clés d'environnement (`settings.VAPID_PUBLIC_KEY/PRIVATE_KEY`) si TOUTES
         DEUX non vides → on les utilise telles quelles ;
      2. sinon, si l'auto-génération est désactivée (`VAPID_AUTOGENERATE` faux),
         on renvoie les valeurs d'env (possiblement vides) SANS toucher la base —
         ce qui préserve le contrat « clés vides => endpoint vide => no-op » des
         tests ;
      3. sinon, on assure le singleton `VapidKeyPair` (génère+persiste si besoin)
         et on renvoie sa paire ; en cas d'échec on retombe sur les valeurs d'env.

    Best-effort : jamais d'exception remontée."""
    try:
        from django.conf import settings
        env_pub = getattr(settings, 'VAPID_PUBLIC_KEY', '') or ''
        env_priv = getattr(settings, 'VAPID_PRIVATE_KEY', '') or ''
        if env_pub and env_priv:
            return (env_pub, env_priv)
        if not getattr(settings, 'VAPID_AUTOGENERATE', False):
            return (env_pub, env_priv)
        from .models import VapidKeyPair
        kp = VapidKeyPair.ensure()
        if kp is not None and kp.public_key and kp.private_key:
            return (kp.public_key, kp.private_key)
        return (env_pub, env_priv)
    except Exception as exc:  # pragma: no cover - défensif
        logger.warning('Résolution des clés VAPID échouée : %s', exc)
        return ('', '')


def _is_webpush_configured():
    """True si une paire VAPID est réellement disponible (les deux clés résolues).

    Sans clé privée, le push est un NO-OP total — aucune dépendance d'envoi n'est
    même chargée. C'est l'interrupteur qui préserve le comportement actuel."""
    try:
        public, private = resolve_vapid_keys()
        return bool(public and private)
    except Exception:  # pragma: no cover - défensif
        logger.warning("is webpush configured : échec ignoré, comportement dégradé", exc_info=True)
        return False


def _vapid_private_for_push(private_key):
    """Convertit la clé privée VAPID stockée vers une forme acceptée par
    ``pywebpush.webpush(vapid_private_key=...)``.

    pywebpush attend un CHEMIN de fichier PEM, une chaîne base64(DER), ou un objet
    ``Vapid``. Il N'accepte PAS le TEXTE d'un PEM passé directement (il le décode
    en base64 → « Could not deserialize key data / ASN.1 invalid length »). Le
    singleton auto-généré stocke la clé en PEM : on la charge donc en objet
    ``Vapid01``. Une clé d'environnement déjà en base64url brut est renvoyée telle
    quelle. Best-effort : en cas d'échec on renvoie la valeur d'origine."""
    if not private_key or 'BEGIN' not in private_key:
        return private_key
    try:
        from py_vapid import Vapid01
        return Vapid01.from_pem(private_key.encode())
    except Exception as exc:  # pragma: no cover - défensif
        logger.warning('Chargement de la clé VAPID (PEM) échoué : %s', exc)
        return private_key


def _dispatch_webpush(user, title, body, link=None, approval_action=None,
                      badge=None, notification=None, essai=None):
    """Best-effort : envoie un Web Push à TOUS les appareils de l'utilisateur.

    NO-OP silencieux si les clés VAPID sont absentes OU si l'utilisateur n'a
    aucun abonnement. Erreurs avalées+journalisées ; un abonnement expiré
    (HTTP 404/410) est SUPPRIMÉ. Renvoie le nombre d'envois réussis.

    `approval_action` (NTMOB7) : dict optionnel ``{'source': ..., 'id': ...}``
    quand cette notification correspond à un item d'approbation existant
    (source de ``reporting.approbations`` — ``automation``/``contrats``/
    ``ged``/``installations``/``workflow`` — ou ``'notes_frais'``, hors
    agrégateur mais couvert par la même décision côté serveur). Si fourni, le
    payload porte des actions natives « Approuver »/« Refuser » PLUS un jeton
    signé COURT-VÉCU par action (24 h, ``approval_tokens`` — jamais un jeton
    générique réutilisable pour une autre décision) : le service worker peut
    poster la décision directement depuis la notification, sans ouvrir l'app."""
    from .silence import (
        adresse_push, adresse_push_connue, est_muet, noter_panne)
    if not _is_webpush_configured():
        return 0
    try:
        from .models import PushSubscription
        subs = PushSubscription.objects.filter(user=user)
        if essai:  # NT-43 — l'essai ne vise que l'appareil qui le demande
            subs = subs.filter(endpoint=essai)
        subs = [s for s in subs if adresse_push_connue(s.endpoint)]
    except Exception as exc:  # pragma: no cover - défensif
        logger.warning('Chargement des abonnements push échoué : %s', exc)
        return 0
    if not subs:
        return 0

    try:
        import json

        from django.conf import settings
        from pywebpush import WebPushException, webpush
    except Exception as exc:  # pragma: no cover - lib absente / non installée
        logger.warning('pywebpush indisponible, push ignoré : %s', exc)
        return 0

    payload_dict = {
        'title': str(title), 'body': str(body or ''),
        'link': str(link or ''),
    }
    if notification is not None:  # NT-22 — pour la retirer de l'appareil
        payload_dict['id'] = notification.pk
    if essai:
        payload_dict['essai'] = True
    if badge is not None:  # TCH21 — pastille d'icône (Badging API), sinon aucun champ
        payload_dict['badge'] = int(badge)
    source = (approval_action or {}).get('source')
    obj_id = (approval_action or {}).get('id')
    if source and obj_id is not None:
        try:
            from .approval_tokens import make_approval_token
            payload_dict['actions'] = [
                {'action': 'approve', 'title': 'Approuver'},
                {'action': 'reject', 'title': 'Refuser'},
            ]
            payload_dict['approval'] = {
                'approveToken': make_approval_token(
                    user.pk, source, obj_id, 'approuver'),
                'rejectToken': make_approval_token(
                    user.pk, source, obj_id, 'refuser'),
            }
        except Exception as exc:  # pragma: no cover - défensif
            # Jamais bloquant : sans jeton, la notification part quand même,
            # simplement sans actions natives (repli ouverture d'app inchangé).
            logger.warning('Jeton d\'approbation push échoué : %s', exc)
    payload = json.dumps(payload_dict)
    # Sujet VAPID (contact du serveur applicatif). Apple Web Push REJETTE un
    # sujet non routable — ex. l'ancien défaut `mailto:admin@erp.local` — avec
    # `403 BadJwtToken` et abandonne SILENCIEUSEMENT chaque push iOS (FCM/Chrome
    # est laxiste, d'où « ça marche sur Windows mais pas sur iPhone »). À défaut
    # d'email configuré (`VAPID_ADMIN_EMAIL`), on retombe donc sur l'URL https: de
    # production — un sujet VAPID valide (RFC 8292) accepté par Apple — pour que le
    # push iPhone fonctionne sans configuration serveur supplémentaire.
    admin_email = (getattr(settings, 'VAPID_ADMIN_EMAIL', '') or '').strip()
    sub = f'mailto:{admin_email}' if admin_email else 'https://taqinor.ma'
    claims = {'sub': sub}
    # Clé privée résolue (env si fournie, sinon singleton auto-généré).
    _public, private_key = resolve_vapid_keys()
    # pywebpush n'accepte PAS le TEXTE d'un PEM passé en chaîne : il tente de le
    # décoder en base64 → « Could not deserialize key data / ASN.1 invalid
    # length », et CHAQUE push échoue (tous appareils). Le singleton stocke la clé
    # en PEM → on la charge ici en objet Vapid (forme acceptée). La paire ne
    # change pas : les abonnements existants restent valides.
    vapid_private = _vapid_private_for_push(private_key)

    sent = 0
    for sub in subs:
        service = adresse_push(sub.endpoint)
        if est_muet(service):
            continue
        try:
            webpush(
                subscription_info=sub.as_subscription_info(),
                data=payload,
                vapid_private_key=vapid_private,
                vapid_claims=dict(claims), timeout=ATTENTE_RESEAU,
            )
            sent += 1
        except WebPushException as exc:  # pragma: no cover - dépend du réseau
            # Abonnement périmé / désinscrit côté navigateur → on le retire.
            resp = getattr(exc, 'response', None)
            code = getattr(resp, 'status_code', None)
            if code in (404, 410):
                try:
                    sub.delete()
                except Exception:  # pragma: no cover - défensif
                    logger.warning("dispatch webpush : échec ignoré, comportement dégradé", exc_info=True)
            else:
                logger.warning('Web push échoué (sub %s) : %s', sub.pk, exc)
        except Exception as exc:  # noqa: BLE001 — un appareil n'arrête pas les autres (D-ENF22-BLE001)
            logger.warning('Web push échoué (sub %s) : %s', sub.pk, exc)
            noter_panne(service, exc)
    return sent


#: APAR21 — événements ROUTABLES : ceux dont l'émetteur résout ses
#: destinataires « managers » par ``resolve_recipients`` / ``sweeps._managers``
#: (une règle de routage y est donc LUE). Un événement notifié directement à
#: une personne (ex. ``lead_assigned`` → le propriétaire) n'est pas routable :
#: une règle sur lui serait sans effet. UNIQUE liste, lue par le serializer
#: des règles (400 « événement non routable ») ET servie à l'écran
#: (``merged_preferences`` → clé ``routable``).
EVENEMENTS_ROUTABLES = frozenset({
    EventType.APPROVAL_REQUESTED, EventType.APPROVAL_DECIDED,
    EventType.APPROVAL_REMINDER, EventType.APPROVAL_ESCALATED,
    EventType.WARRANTY_EXPIRING, EventType.MAINTENANCE_DUE,
    EventType.SAV_TICKET_BREACHING, EventType.SAV_TICKET_OPENED,
    EventType.SAV_TICKET_RESOLU, EventType.SAV_EQUIPEMENT_REMPLACE,
    EventType.SAV_ACTIVITE_DUE, EventType.CHANTIER_DUE,
    EventType.FACTURE_OVERDUE, EventType.DA_SOUMISE_STALE,
    EventType.STOCK_EXPIRATION_SOON, EventType.STOCK_LOW,
    EventType.HOT_LEAD_UNREAD, EventType.DIGEST,
    EventType.BON_COMMANDE_CREE, EventType.SECURITY_ALERT,
    EventType.TRANCHE_A_FACTURER, EventType.API_WEBHOOK_DESACTIVE,
    EventType.MONITORING_RAPPORT,
})
#: Choix (valeur, valeur) du sous-ensemble routable — nommé « EvenementRoutableEnum »
#: dans ENUM_NAME_OVERRIDES (collision de schéma avec l'enum complet `event_type`).
EVENEMENTS_ROUTABLES_CHOIX = [(v, v) for v in sorted(str(e.value) for e in EVENEMENTS_ROUTABLES)]


def palier_utilisateur(user):
    """APAR21 — palier FAISANT AUTORITÉ ('admin'/'responsable'/'normal'),
    dérivé du Role (``menu_tier``), ``role_legacy`` seulement en repli pour
    un compte sans rôle. Best-effort : ``None`` si illisible."""
    try:
        return user.menu_tier
    except Exception:  # pragma: no cover - défensif
        logger.warning("palier utilisateur : échec ignoré, comportement dégradé", exc_info=True)
        return getattr(user, 'role_legacy', None)


def est_manager(user):
    """APAR21 — manager = administrateur ou palier admin/responsable."""
    try:
        if getattr(user, 'is_admin_role', False):
            return True
    except Exception:  # pragma: no cover - défensif
        logger.warning("est manager : échec ignoré, comportement dégradé", exc_info=True)
    return palier_utilisateur(user) in ('admin', 'responsable')


def regle_de_routage_active(company, event_type):
    """APAR21 — True si une règle ACTIVE existe pour (société, événement)."""
    try:
        return NotificationRoutingRule.objects.filter(
            company=company, event_type=event_type, enabled=True).exists()
    except Exception:  # pragma: no cover - défensif
        logger.warning("regle de routage active : échec ignoré, comportement dégradé", exc_info=True)
        return False


def resolve_recipients_reason(company, event_type):
    """VX212(a) — la raison (`models.NotificationReason`) qu'appliquera
    `resolve_recipients` pour cet événement+société : `'regle_de_routage'`
    si une `NotificationRoutingRule` active existe, sinon `'manager'` (repli
    historique — managers actifs). Best-effort : toute erreur renvoie ''
    (raison non classée) plutôt qu'une exception."""
    try:
        from .models import NotificationReason
        exists = NotificationRoutingRule.objects.filter(
            company=company, event_type=event_type, enabled=True).exists()
        return (NotificationReason.ROUTING_RULE if exists
                else NotificationReason.MANAGER)
    except Exception:  # pragma: no cover - défensif
        logger.warning("resolve recipients reason : échec ignoré, comportement dégradé", exc_info=True)
        return ''


def _comptes_des_regles(rules, internes):
    """Le filtre des comptes visés par des règles de routage actives."""
    from django.db.models import Q
    personnes, metiers, niveaux = set(), set(), []
    for rule in rules:
        if rule.target_user_id:
            personnes.add(rule.target_user_id)
        elif rule.target_company_role_id:
            metiers.add(rule.target_company_role_id)
        elif rule.target_role:
            niveaux.append(rule.target_role)
    q = Q(pk__in=personnes) | Q(role_id__in=metiers)
    if niveaux:
        # APAR20/21 — un niveau vise les comptes internes, par PALIER (Role).
        q |= Q(pk__in=[
            u.pk for u in internes.select_related('role')
            if palier_utilisateur(u) in niveaux])
    return q


def resolve_recipients(company, event_type):
    """FG4 — Résout la liste des destinataires pour un événement et une société.

    Si des `NotificationRoutingRule` actives existent pour cet événement et
    cette société, on les consulte pour construire la liste des destinataires :
      - règle avec `target_user` → cet utilisateur directement ;
      - règle avec `target_company_role` → les porteurs de ce rôle ;
      - règle avec `target_role` → tous les utilisateurs INTERNES actifs de
        la société de ce PALIER (APAR21 : ``menu_tier`` dérivé du Role,
        ``role_legacy`` seulement en repli).

    Si AUCUNE règle n'est configurée (NT-06) : jamais « tous les
    responsables » par défaut — voir ``destinataires_par_defaut``. Un appelant
    qui connaît la personne liée à l'objet la prévient directement.

    Seuls les comptes internes qui peuvent se connecter sont retenus. Une
    personne ou un rôle nommé qui ne laisse personne ayant le droit de voir ce
    type rend la main au destinataire par défaut.

    Retourne un QuerySet d'utilisateurs (peut être vide). Best-effort :
    toute erreur renvoie un QuerySet vide plutôt que de propager l'exception."""
    try:
        from django.contrib.auth import get_user_model
        User = get_user_model()

        rules = list(NotificationRoutingRule.objects.filter(
            company=company, event_type=event_type, enabled=True))

        from .selectors import utilisateurs_internes_actifs
        internes = utilisateurs_internes_actifs(company)

        def par_defaut():
            return internes.filter(pk__in=[
                u.pk for u in destinataires_par_defaut(internes, event_type)])
        if not rules:
            return par_defaut()

        choisis = User.objects.filter(
            _comptes_des_regles(rules, internes), company=company)
        presents = internes.filter(pk__in=choisis.values('pk'))
        if any(r.target_user_id or r.target_company_role_id for r in rules):
            from .droits import peut_voir
            if not any(peut_voir(u, event_type) for u in presents):
                return par_defaut()
        # La seule personne visée n'a plus d'accès : le défaut reprend.
        return par_defaut() if choisis.exists() and not presents.exists() \
            else presents
    except Exception as exc:  # pragma: no cover - défensif
        logger.warning('resolve_recipients échoué : %s', exc)
        from django.contrib.auth import get_user_model
        return get_user_model().objects.none()


def notify_many(recipients, event_type, title, body='', link=None, company=None,
                reason='', **ligne):
    """Émet une notification vers une liste de destinataires.

    Appelle `notify()` pour chaque utilisateur. Best-effort par destinataire :
    une erreur sur l'un n'interrompt pas les suivants. `reason` (VX212(a)) —
    transmise telle quelle à chaque `notify()`, comme `objet`/`phrase`."""
    from .silence import en_nombre
    created = []
    with en_nombre():
        for user in recipients:
            try:
                n = notify(user, event_type, title, body=body, link=link,
                           company=company, reason=reason, **ligne)
                if n is not None:
                    created.append(n)
            except Exception as exc:  # pragma: no cover - défensif
                logger.warning('notify_many: notification échouée vers %s : %s', user, exc)
    return created


def _report_hors_fenetre(event_type, company, respect_quiet_hours, user=None,
                         maintenant=None):
    """N1 — l'instant où une notification émise MAINTENANT doit être livrée,
    ou ``None`` si elle part tout de suite.

    Décision fondateur du 25/09/2026 : « les notifications ne doivent pas être
    à minuit ni à 23 h — garde toutes les notifications importantes mais
    place-les aux heures de travail ». Hors de la fenêtre de messages de la
    société (``selectors.fenetre_notifications`` : jours ouvrés, fériés et
    Ramadan compris), la notification est REPORTÉE à la prochaine ouverture —
    jamais sautée (défaut de VX209 : hors fenêtre, e-mail/WhatsApp/push
    étaient perdus pour de bon).

    Part tout de suite (``None``) :
      * ``NOTIFICATIONS_QUIET_HOURS_ENABLED`` à 0 — interrupteur d'urgence /
        de débogage (ALLUMÉ par défaut en production) ;
      * ``respect_quiet_hours=False`` — l'appelant assume l'envoi à toute
        heure (alertes de SÉCURITÉ : connexion depuis un nouvel appareil,
        break-glass, anomalie d'identité, compte dormant désactivé) ;
      * un type listé dans ``NOTIFICATIONS_TOUJOURS_IMMEDIATES`` (VIDE par
        défaut — l'exception future se décide là, pas dans le code).
    AMSG78 — ``skip_email`` ne court-circuite plus le report : il survit dans
    ``Notification.sans_email`` et le réveil livre sans e-mail.
    La sévérité n'exempte PLUS rien : un événement « critique » attend lui
    aussi l'ouverture (décision fondateur, « aux heures de travail »).
    Best-effort : toute erreur retombe sur ``None`` (envoi immédiat) — une
    notification n'est jamais perdue pour une histoire d'horaires."""
    from django.conf import settings
    if not respect_quiet_hours or not getattr(
            settings, 'NOTIFICATIONS_QUIET_HOURS_ENABLED', False):
        return None
    immediates = getattr(settings, 'NOTIFICATIONS_TOUJOURS_IMMEDIATES', ())
    from .heures import SONNENT_A_L_OUVERTURE, fenetre_de  # NT-40
    if event_type in (immediates or ()) \
            and event_type not in SONNENT_A_L_OUVERTURE:
        return None
    try:
        fenetre = fenetre_de(user, company, maintenant or timezone.now())
    except Exception:  # pragma: no cover - défensif
        logger.warning("report hors fenetre : échec ignoré, comportement dégradé", exc_info=True)
        return None
    if fenetre.ouverte:
        return None
    return fenetre.prochaine_ouverture


def _diffuser_hors_app(user, company, event_type, title, body, link, prefs,
                       instance=None, skip_email=False, approval_action=None,
                       badge=None, discret=None, reservee=False):
    """Diffusions HORS-APP d'une notification (e-mail, WhatsApp, push).

    Partagé par ``notify()`` (envoi immédiat) et par la livraison différée
    (N1, ``livrer_notifications_differees``) : un seul chemin de diffusion,
    jamais deux qui dériveraient. Best-effort, chaque canal isolé.

    F4 — ``discret`` : (titre, texte) du push d'un groupe, déjà sans nom de
    client ; ``reservee`` : l'envoi a été pris par l'appelant. F8 — une ligne
    qui attend l'ouverture reste due : ``envois.relayer`` l'enverra."""
    from . import envois
    from .liens import lien_a_ouvrir
    from .regroupement import attend_l_ouverture, deja_sonne, email_de_trop
    if attend_l_ouverture(instance, user) or not (
            reservee or envois.reserver(instance, [
                c for c in ('push', 'email') if prefs.get(c)])):
        return {}
    link = lien_a_ouvrir(user, event_type, link) or None
    resultats = {}
    for canal in ('push', 'email', 'whatsapp'):
        if not prefs.get(canal):
            if canal != 'whatsapp':
                resultats[canal] = (envois.NON_ENVOYE, envois.COUPE)
            continue
        if canal == 'email' and skip_email:
            resultats[canal] = (envois.PARTI, envois.PAR_L_EMETTEUR)
            continue
        if deja_sonne(instance, canal):
            resultats[canal] = (envois.PARTI, envois.DEJA_SONNE)
            continue
        if canal == 'email' and email_de_trop(instance, resultats):
            resultats[canal] = (envois.PARTI, envois.TELEPHONE)
            continue
        resultats[canal] = resultat = envois.etat(user, canal, envoyer_par(
            canal, user, event_type, title, body, link, instance,
            approval_action=approval_action, badge=badge, discret=discret))
        _audit_notify(
            user, company, event_type, channel=canal,
            ok=resultat[0] == envois.PARTI, instance=instance,
            statut=envois.statut_du_journal(*resultat))
    envois.noter(instance, **resultats)
    return resultats


def ecrire_sans_sonner(ligne, motif=None):
    """Une ligne visible tout de suite dans la cloche, qui n'a pas à sonner :
    par défaut, une autre ligne du même dossier vient de prévenir la
    personne."""
    from . import envois
    motif = motif or envois.DEJA_SONNE
    ecrite = Notification.objects.create(**ligne, envois={})
    envois.noter(ecrite, push=(envois.PARTI, motif), email=(envois.PARTI, motif))
    _audit_notify(ligne['recipient'], ligne['company'], ligne['event_type'],
                  channel='in_app', ok=True, instance=ecrite)
    return ecrite


def _diffuser_sans_cloche(user, prefs, essais=0, **ligne):
    """La personne a coupé la cloche pour ce type : rien ne s'affiche, et un
    envoi raté est repris plus tard depuis une ligne masquée. Rend ce que
    chaque canal a donné."""
    from . import envois
    from .regroupement import rien_a_relancer
    if rien_a_relancer(ligne):
        return {}
    resultats = _diffuser_hors_app(
        user, ligne['company'], ligne['event_type'], ligne['title'],
        ligne['body'], ligne['link'] or None, prefs,
        skip_email=ligne['sans_email'])
    reprise = envois.reprise_masquee(resultats, essais)
    if reprise:
        Notification.objects.create(recipient=user, **ligne, **reprise)
    return resultats


def canaux_de(user, event_type):
    """Les canaux d'un envoi. Un changement de sécurité part partout, quels
    que soient les réglages (NTSEC30)."""
    if event_type == EventType.SECURITY_CHANGE:
        return {'in_app': True, 'email': True, 'push': True}
    return resolve_prefs(user, event_type)


def envoyer_par(canal, user, event_type, title, body, link, instance=None,
                approval_action=None, badge=None, discret=None):
    """Un envoi par UN canal, sans jamais d'exception ; vrai s'il est parti.

    Push (N92) : chaque appareil s'active à part ; sans clé ni appareil, rien
    ne part. Son texte ne montre ni nom de client ni montant (NT-15)."""
    try:
        title, body = accorde(event_type, title), accorde(event_type, body)
        if canal == 'email':
            return _dispatch_email(
                user, title, body,
                **pied_de_l_email(event_type, link, instance))
        if canal == 'whatsapp':
            return _dispatch_whatsapp(user, title, body)
        return bool(_dispatch_webpush(
            user, *(discret or push_discret(
                event_type, title, body,
                rappel=bool(getattr(instance, 'rappels', 0)))), link=link,
            approval_action=approval_action, badge=badge,
            notification=instance))
    except Exception as exc:  # pragma: no cover - défensif
        logger.warning('Envoi %s de notification échoué : %s', canal, exc)
        return False


def destinataire_actif(user, *, lead=None):
    """ASOC1 — ``user`` s'il peut se connecter, sinon le responsable ACTIF du lead
    (``lead.owner``), sinon None (l'appelant retombe sur les managers)."""
    for candidat in (user, getattr(lead, 'owner', None)):
        if peut_se_connecter(candidat):
            return candidat
    return None


def notify(user, event_type, title, body='', link=None, company=None,
           skip_email=False, reason='', respect_quiet_hours=True,
           approval_action=None, badge=None, auteur=AUTEUR_COURANT,
           objet='', phrase='', dossier=''):
    """Émet une notification pour `user` en respectant ses préférences.

    - Crée la ligne in-app si le canal in-app est activé (défaut : oui).
    - Diffuse vers email/WhatsApp/push si le canal est activé ET configuré
      (best-effort, jamais d'exception remontée).
    - N1 — hors de la fenêtre de travail de la société, la notification est
      créée mais DIFFÉRÉE à la prochaine ouverture (voir
      `respect_quiet_hours` ci-dessous) : jamais sautée.

    `approval_action` (NTMOB7) : dict optionnel ``{'source', 'id'}`` transmis
    tel quel à ``_dispatch_webpush`` — voir sa docstring. Ne change RIEN au
    canal in-app/email/WhatsApp ; n'affecte que le contenu du push.

    `event_type` doit appartenir à `EventType`. La société est déduite de
    l'utilisateur (jamais du corps de requête) sauf override explicite côté
    serveur. Renvoie la `Notification` créée, ou None si in-app désactivé.

    `skip_email` (ZCTR12) : permet à un appelant qui gère DÉJÀ sa propre
    diffusion email pour ce même événement (ex. le fan-out canal-aliasé
    e-mail du chat) d'éviter un double envoi — in-app/WhatsApp/push
    restent inchangés.

    `reason` (VX212(a)) : raison COURTE optionnelle (`models.
    NotificationReason`) — « pourquoi je reçois ça », posée par l'appelant
    QUAND il la connaît (ex. `_managers(company)` → `'manager'`). Une valeur
    hors énumération est silencieusement ignorée (jamais une exception) ;
    vide = raison non classée, comportement historique inchangé.

    `respect_quiet_hours` (N1, défaut `True`) : hors de la fenêtre de
    messages de `company` (nuit, jour non ouvré, férié, fenêtre du Ramadan —
    `selectors.fenetre_notifications`), la notification est CRÉÉE mais
    DIFFÉRÉE (`programmee_pour`) : ni la cloche, ni le compteur, ni l'e-mail,
    ni WhatsApp, ni le push ne la voient avant la prochaine ouverture, où le
    balayage `notifications.livrer_differees` la livre. Rien n'est jamais
    sauté, et un événement « critique » attend lui aussi l'ouverture. Passer
    `False` garde l'envoi immédiat à toute heure (réservé aux alertes de
    sécurité) — voir `_report_hors_fenetre`.

    `auteur` (NT-04) : celui qui a fait le geste ; par défaut, le compte de la
    requête en cours. Il n'est pas prévenu de ce qu'il vient de faire.
    `objet`/`phrase` (NT-11), `dossier` (NT-22) : voir `gabarit.py`.
    """
    if user is None or not getattr(user, 'pk', None):
        return None
    if event_type not in EventType.values:
        logger.warning('notify(): type d\'événement inconnu %r', event_type)
        return None
    if est_son_propre_geste(user, event_type, auteur):
        return None
    title, body, phrase = au_format(event_type, title, body, phrase)
    company = company if company is not None else getattr(user, 'company', None)

    # ODX23 — un événement d'un module ModuleToggle-OFF pour la société ne
    # notifie plus personne (no-op best-effort, même politique que
    # l'enforcement API ODX4). Whitelist fermée et partielle : voir
    # apps.notifications.module_gating.EVENT_MODULE.
    from .module_gating import event_module_disabled
    if event_module_disabled(event_type, company):
        return None
    from .droits import compte_dans, peut_voir
    user = compte_dans(user, company)
    if not peut_voir(user, event_type, link or ''):  # NT-07
        return None

    prefs = resolve_prefs(user, event_type)
    if not peut_se_connecter(user):
        # ASOC1 — compte désactivé ou accès terminé : jamais rien hors de l'app (patron de
        # ``_livrer_differee``).
        prefs = {'in_app': prefs.get('in_app')}
    from .models import NotificationReason
    reason = reason if reason in NotificationReason.values else ''
    from .resume_directeur import va_au_resume
    au_resume = va_au_resume(user, event_type, company, reason)
    from .heures import SONNENT_A_L_OUVERTURE
    visible = prefs.get('in_app') and event_type in SONNENT_A_L_OUVERTURE
    programmee_pour = timezone.now() if au_resume else None if visible \
        else _report_hors_fenetre(
            event_type, company, respect_quiet_hours, user)
    ligne_cloche = dict(
        company=company, recipient=user, event_type=event_type,
        title=str(title)[:255], body=str(body or '')[:MAX_BODY_LEN],
        link=str(link or '')[:512], reason=reason,
        **champs_de_ligne(
            objet, phrase, auteur_a_ecrire(auteur),
            dossier or cle_d_approbation(approval_action), link))

    from .regroupement import attendre, emise, en_masse, regrouper
    from .silence import passe_par_la_file
    if prefs.get('in_app'):
        lot = en_masse(ligne_cloche)
        if lot is not None:  # NT-49 — son envoi est déjà prévu
            return lot
    repetee = regrouper(ligne_cloche) if prefs.get('in_app') else None
    if repetee is not None:  # NT-24 — ni nouvelle ligne, ni second push
        attendre(repetee)
        return repetee

    if programmee_pour is not None:
        # N1 — hors fenêtre : la ligne est créée MAINTENANT (rien ne se perd)
        # mais porte son instant de livraison. Si l'in-app est coupé pour cet
        # événement, elle ne sert que de SUPPORT à la diffusion hors-app du
        # réveil, puis disparaît (`_livrer_differee`).
        hors_app = bool((prefs.get('email') and not skip_email)
                        or prefs.get('whatsapp') or prefs.get('push'))
        if not (prefs.get('in_app') or hors_app):
            return None
        try:
            # APAR48 — point de sauvegarde : un échec d'écriture n'interrompt
            # jamais la transaction de l'émetteur (encaissement, signature…).
            with transaction.atomic():
                ligne = Notification.objects.create(
                    **ligne_cloche, programmee_pour=programmee_pour,
                    sans_email=bool(skip_email), au_resume=au_resume,
                    retenue_le=None if au_resume else timezone.now())
        except Exception as exc:  # pragma: no cover - défensif
            logger.warning('Création notification différée échouée : %s', exc)
            return None
        return ligne if prefs.get('in_app') else None

    created = None
    if prefs.get('in_app'):
        try:
            # APAR48 — création in-app sous point de sauvegarde (cf. plus haut).
            with transaction.atomic():
                created = Notification.objects.create(
                    **ligne_cloche, sans_email=bool(skip_email), envois={})
        except Exception as exc:  # pragma: no cover - défensif
            logger.warning('Création notification in-app échouée : %s', exc)
            created = None
        else:
            _audit_notify(
                user, company, event_type, channel='in_app', ok=True,
                instance=created)

    emise(created, ligne_cloche)
    if attendre(created, not (approval_action or badge) and prefs):  # NT-28
        return created
    # Diffusions hors-app : best-effort, chacune isolée. APAR18 — DIFFÉRÉES
    # au commit de la transaction de l'émetteur : une notification émise dans
    # une transaction ensuite ANNULÉE (devis repassé en brouillon, paiement
    # annulé) ne part sur AUCUN canal externe, et aucun appel HTTP (Brevo,
    # web push) n'est fait pendant qu'un verrou de ligne est tenu. La ligne
    # in-app, elle, reste transactionnelle (créée/annulée avec l'émetteur).
    # Hors transaction (autocommit), ``on_commit`` exécute immédiatement :
    # comportement inchangé.
    if not prefs.get('in_app') and not approval_action:
        if not any(prefs.get(canal) for canal in ('push', 'whatsapp')) \
                and (skip_email or not prefs.get('email')):
            return None
        if respect_quiet_hours and passe_par_la_file():
            # Un geste qui prévient beaucoup de monde n'attend pas cet envoi :
            # le balayage de 5 min le prend depuis une ligne masquée.
            try:
                with transaction.atomic():
                    Notification.objects.create(
                        **ligne_cloche, sans_email=bool(skip_email),
                        programmee_pour=timezone.now())
            except Exception as exc:  # noqa: BLE001 — jamais chez l'émetteur (D-ENF22-BLE001)
                logger.warning('Envoi en file échoué : %s', exc)
            return None
        transaction.on_commit(lambda: _diffuser_sans_cloche(
            user, prefs, company=company, event_type=event_type,
            title=ligne_cloche['title'], body=ligne_cloche['body'],
            link=ligne_cloche['link'], sans_email=bool(skip_email)))
        return None
    transaction.on_commit(
        lambda: getattr(created, 'absorbee', False) or _diffuser_hors_app(
            user, company, event_type, title, body, link, prefs,
            instance=created, skip_email=skip_email,
            approval_action=approval_action, badge=badge))
    return created


def notifier_portail_client(company, client_id, event_type, title, body='',
                            link=None, skip_email=False):
    """ASOC27 — ``notify`` vers chaque compte portail ACTIF du client (accès
    révoqué ⇒ rien) ; rend le nombre de notifications créées."""
    from django.contrib.auth import get_user_model
    from apps.portail.selectors import compte_portail_client_actif
    User = get_user_model()
    if not (company and client_id) or compte_portail_client_actif(company.id, client_id) is False:
        return 0
    comptes = filter(peut_se_connecter, User.objects.filter(
        company=company, portail_client_id=client_id, portee=User.PORTEE_PORTAIL_CLIENT))
    return sum(1 for compte in comptes if notify(
        compte, event_type, title, body=body, link=link, company=company, skip_email=skip_email))


#: N1 — plafond de livraisons par passage du balayage (5 min). Une nuit
#: ordinaire en produit quelques dizaines ; le reste part au passage suivant.
LIVRAISON_LOT_MAX = 500


def _livrer_differee(pk, maintenant):
    """N1 — livre UNE notification différée arrivée à échéance.

    RÉCLAMATION ATOMIQUE d'abord (``UPDATE … WHERE programmee_pour IS NOT
    NULL``) : deux balayages concurrents ne livrent jamais la même ligne — au
    plus une diffusion hors-app. ``created_at`` prend l'instant de livraison :
    c'est l'heure à laquelle l'utilisateur la reçoit, et une notification
    affichée « 23:10 » dans la cloche serait précisément la notification de
    nuit que le fondateur a proscrite.

    Les préférences sont relues AU RÉVEIL (un canal coupé dans la nuit n'est
    pas utilisé). Si l'in-app est coupé pour cet événement, la ligne n'était
    qu'un support : elle est supprimée après la diffusion. Un module désactivé
    entre-temps annule la notification (même règle que ``notify``, ODX23).
    Limite assumée : les jetons d'approbation push (NTMOB7) ne survivent pas
    au report — le push du réveil ouvre l'application au lieu d'offrir les
    boutons natifs « Approuver/Refuser »."""
    ligne = (Notification.objects.select_related('recipient', 'company')
             .filter(pk=pk, programmee_pour__isnull=False).first())
    if ligne is None:
        return False
    from .droits import compte_dans, peut_voir
    from .envois import A_TOUTE_HEURE
    company, event_type = ligne.company, ligne.event_type
    user = compte_dans(ligne.recipient, company)
    from .module_gating import event_module_disabled
    if event_module_disabled(event_type, company) or not peut_voir(
            user, event_type, ligne.link):  # le droit a pu être retiré entre-temps
        ligne.delete()
        return False
    prefs = resolve_prefs(user, event_type)
    if not peut_se_connecter(user):
        # Compte désactivé ou accès terminé pendant la nuit : rien ne part hors de l'app.
        prefs = {'in_app': prefs.get('in_app')}
    en_attente = Notification.objects.filter(
        pk=pk, programmee_pour__isnull=False)
    from .gestes import a_l_heure_demandee
    plus_tard = not a_l_heure_demandee(ligne, maintenant) \
        and _report_hors_fenetre(
            event_type, company, event_type not in A_TOUTE_HEURE, user,
            maintenant)
    if plus_tard:
        # Un férié annoncé la veille (l'Aïd), des heures changées dans la nuit
        # ou un balayage en retard : l'heure notée le soir ne vaut plus.
        en_attente.update(programmee_pour=plus_tard)
        return False
    if not prefs.get('in_app'):
        # Le support disparaît avant l'envoi : il ne s'affiche jamais, et un
        # second passage ne trouve plus rien à envoyer.
        from .regroupement import alerte_deja_sonnee, deja_sonne
        muette = event_type == EventType.LEAD_NON_CONTACTE \
            and deja_sonne(ligne)
        if not en_attente.delete()[0]:
            return False
        if muette:  # l'arrivée du même prospect suffit (F3, F8)
            return True
        resultats = _diffuser_sans_cloche(
            user, prefs,
            essais=(ligne.envois or {}).get('relais', {}).get('essais', 0),
            company=company, event_type=event_type, title=ligne.title,
            body=ligne.body, link=ligne.link, sans_email=ligne.sans_email)
        alerte_deja_sonnee(ligne, resultats, maintenant)
        return True
    if not en_attente.update(
            programmee_pour=None, created_at=maintenant, envois={}):
        return False
    _audit_notify(user, company, event_type, channel='in_app', ok=True,
                  instance=ligne)
    from .regroupement import attendre_ensemble
    if attendre_ensemble(ligne):  # F4, F7 — un envoi pour toutes
        return True
    _diffuser_hors_app(
        user, company, event_type, ligne.title, ligne.body,
        ligne.link or None, prefs, instance=ligne,
        skip_email=ligne.sans_email)
    return True


def livrer_notifications_differees(now=None, limite=LIVRAISON_LOT_MAX):
    """N1 — livre les notifications différées ÉCHUES (``programmee_pour <=
    now``), les plus anciennes d'abord. Idempotent : une ligne livrée a
    ``programmee_pour`` NULL et ne peut plus être re-sélectionnée ; rejouer le
    balayage ne livre rien de plus. Best-effort par ligne. Renvoie le nombre
    de notifications livrées."""
    maintenant = now or timezone.now()
    ids = list(
        Notification.objects.filter(
            programmee_pour__isnull=False, programmee_pour__lte=maintenant,
            au_resume=False,  # D-PP-7 : le résumé de 7 h 30 s'en charge
        ).order_by('programmee_pour', 'id').values_list('pk', flat=True)[
            :limite])
    livrees = 0
    for pk in ids:
        try:
            if _livrer_differee(pk, maintenant):
                livrees += 1
        except Exception:  # pragma: no cover - une ligne n'arrête pas le lot
            logger.warning('livraison différée échouée (notification %s)',
                           pk, exc_info=True)
    return livrees


# YEVNT5 — mapping canal → Action d'audit. 'in_app' n'a pas de valeur EMAIL/
# WHATSAPP dédiée dans AuditLog.Action → NOTIFY générique (ajoutée pour ce
# ticket). email/whatsapp réutilisent les actions EMAIL/WHATSAPP existantes,
# déjà utilisées ailleurs (PDF/génération de devis) pour rester cohérent.
_AUDIT_CHANNEL_ACTION = {
    'in_app': 'notify',
    'email': 'email',
    'whatsapp': 'whatsapp',
}


def _audit_notify(user, company, event_type, *, channel, ok, instance=None,
                  statut=None):
    """Écrit une ligne d'audit best-effort pour UN canal d'un envoi `notify()`.

    APAR19 — ``statut`` force le libellé (ex. « non envoyé : canal non
    configuré ») ; par défaut « envoyé » / « échec » selon ``ok``.

    Ne bloque JAMAIS l'envoi : toute erreur d'écriture d'audit est absorbée
    par `audit.recorder.record` lui-même (best-effort), et on l'entoure ici
    d'une couche supplémentaire par prudence.

    ENF20 — passe par `core.audit_registry` (rempli par apps.audit ready()) :
    notifications n'importe plus apps.audit (contrat
    ventes-does-not-import-audit, chemin transitif ventes→notifications)."""
    try:
        from core import audit_registry as recorder
        action = _AUDIT_CHANNEL_ACTION.get(channel, 'notify')
        if statut is None:
            statut = 'envoyé' if ok else 'échec'
        detail = (
            f'Notification {event_type} → {channel} ({statut}) '
            f'destinataire={getattr(user, "username", user)}'
        )
        recorder.record(
            action, instance=instance, company=company,
            user=None,  # action système : le déclencheur n'est pas l'acteur HTTP.
            object_repr=str(instance) if instance is not None else str(event_type),
            detail=detail,
        )
    except Exception as exc:  # pragma: no cover - défensif
        logger.debug('audit_notify (canal %s) échoué : %s', channel, exc)


def merged_preferences(user, choix=None):
    """Liste des préférences effectives pour TOUS les événements (UI).

    Combine les défauts avec les lignes stockées de l'utilisateur. Ne crée
    aucune ligne en base.

    SOL14 — AFFICHAGE : les événements d'un module que la société n'a pas
    (désactivé, hors plan de licence, ou vertical parqué) ne sont plus
    proposés. Régler des canaux pour une notification qui ne partira jamais
    n'a aucun sens, et allongeait la grille sans raison. Les LIGNES déjà
    enregistrées restent en base intactes : réactiver le module rend le
    réglage tel quel. Un événement dont le module est incertain n'est jamais
    masqué (cf. `module_map`)."""
    stored = {} if choix is None else choix
    try:
        for p in (NotificationPreference.objects.filter(user=user)
                  if choix is None else ()):
            stored[p.event_type] = p
    except Exception:  # pragma: no cover - défensif
        logger.warning("merged preferences : échec ignoré, comportement dégradé", exc_info=True)
        stored = {}
    try:
        from .module_map import event_types_masques
        masques = event_types_masques(getattr(user, 'company', None))
    except Exception:  # pragma: no cover - jamais priver d'un réglage
        logger.warning("merged preferences : échec ignoré, comportement dégradé", exc_info=True)
        masques = frozenset()
    from .chiffres import jamais_ouvertes, recues_par_type
    from .defauts_role import du_role
    from .reglages import FAMILLE_DE, OBLIGATOIRES, types_reglables
    out = []
    poses = du_role(getattr(user, 'role_id', None))
    recues = recues_par_type(user) if user.pk else {}
    ignores = jamais_ouvertes(user) if user.pk else ()
    for type_ in types_reglables(user):
        value = type_.value
        if value in masques:
            continue
        canaux = resolve_prefs(user, value, stored, poses)
        conseil = default_prefs_for(value)
        out.append({
            'event_type': value, 'event_label': type_.label, **canaux,
            # APAR21 — l'écran des règles de routage ne propose que ceux-ci.
            'routable': value in EVENEMENTS_ROUTABLES,
            # NT-30
            'famille': FAMILLE_DE[value],
            'push_conseille': conseil['push'],
            'email_conseille': conseil['email'],
            'obligatoire': value in OBLIGATOIRES,
            'personnel': value in stored,
            # NT-45 — posé par l'administrateur pour ce rôle, suivi ici.
            'du_role': value in poses and value not in stored,
            # NT-47
            'recues_7_jours': recues.get(value, 0),
            # NT-55 — proposé une fois : garder est aussi un choix personnel.
            'jamais_ouverte': (
                value in ignores and value not in stored
                and value not in OBLIGATOIRES
                and (canaux['push'] or canaux['email'])),
        })
    return out


# Réexport pratique des libellés de canaux (UI).
CHANNELS = [
    {'key': Channel.IN_APP, 'label': 'In-app'},
    {'key': Channel.WHATSAPP, 'label': 'WhatsApp'},
    {'key': Channel.EMAIL, 'label': 'Email'},
    # NTMOB8 — préférence PUSH par catégorie (au-delà de l'opt-in device N92).
    {'key': 'push', 'label': 'Push sur cet appareil'},
]


def mark_read_at():
    return timezone.now()


# =============================================================================
# XMKT25 — Cycle d'approbation Meta des gabarits WhatsApp BSP.
# =============================================================================

def approved_templates_for(company, *, event_key=None):
    """Gabarits WhatsApp SÉLECTIONNABLES pour une campagne (XMKT25).

    Seuls les gabarits `statut_approbation == APPROUVE` ET actifs sont
    proposables. `event_key` (optionnel) filtre par `groupe` — permet à un
    appelant de restreindre aux variantes fr/ar d'un même gabarit logique.
    Renvoie un QuerySet (peut être vide)."""
    from .models import WhatsAppTemplate
    qs = WhatsAppTemplate.objects.filter(
        company=company, active=True,
        statut_approbation=WhatsAppTemplate.StatutApprobation.APPROUVE,
    )
    if event_key:
        qs = qs.filter(groupe=event_key)
    return qs.order_by('name', 'language')


def submit_template_for_approval(template, *, user=None):
    """Soumet un gabarit à l'approbation Meta (XMKT25), GATED sur credentials BSP.

    Sans `WHATSAPP_BSP_ENABLED=1` + credentials complets (même gate que
    `whatsapp_bsp.get_whatsapp_provider`), c'est un NO-OP FONCTIONNEL : le
    gabarit passe simplement en statut `soumis` pour que le statut soit saisi
    manuellement par la suite (l'ERP ne peut pas encore parler à l'API Meta).
    Idempotent : un gabarit déjà `approuve`/`rejete` n'est pas re-soumis (il
    faut d'abord le repasser en brouillon). Jamais d'exception remontée."""
    from .models import WhatsAppTemplate
    if template is None:
        return template
    if template.statut_approbation in (
            WhatsAppTemplate.StatutApprobation.APPROUVE,
            WhatsAppTemplate.StatutApprobation.REJETE):
        return template
    try:
        import os
        bsp_ready = os.getenv('WHATSAPP_BSP_ENABLED', '0') == '1' and all([
            os.getenv('WHATSAPP_BSP_BASE_URL', '').strip(),
            os.getenv('WHATSAPP_BSP_TOKEN', '').strip(),
            os.getenv('WHATSAPP_BSP_PHONE_NUMBER_ID', '').strip(),
        ])
        if bsp_ready:
            # SEAM : l'appel réel à l'API Meta de soumission de gabarit n'est
            # PAS implémenté (nécessite le compte Meta Business Manager du
            # fondateur). On marque quand même `soumis` pour que le statut
            # réel (approuvé/rejeté) soit saisi manuellement en retour de
            # Meta — comportement identique au chemin non-gated.
            logger.info(
                'submit_template_for_approval: BSP prêt mais soumission API '
                'Meta non implémentée (gabarit %s) — statut posé à "soumis" '
                'pour saisie manuelle du retour.', template.pk)
        template.statut_approbation = WhatsAppTemplate.StatutApprobation.SOUMIS
        template.save(update_fields=['statut_approbation', 'updated_at'])
    except Exception as exc:  # pragma: no cover - défensif
        logger.warning('submit_template_for_approval échoué (tpl %s) : %s',
                       getattr(template, 'pk', None), exc)
    return template


def set_template_approval_status(template, statut, *, motif_rejet=''):
    """Saisie MANUELLE du statut d'approbation (retour Meta lu par un humain).

    C'est le chemin normal tant que la soumission API n'est pas branchée :
    l'admin consulte le Meta Business Manager et reporte le statut ici.
    `statut` doit appartenir à `WhatsAppTemplate.StatutApprobation`."""
    from .models import WhatsAppTemplate
    if template is None:
        return template
    if statut not in WhatsAppTemplate.StatutApprobation.values:
        logger.warning('set_template_approval_status: statut inconnu %r', statut)
        return template
    template.statut_approbation = statut
    template.motif_rejet = (
        motif_rejet or '') if statut == WhatsAppTemplate.StatutApprobation.REJETE else ''
    template.save(update_fields=['statut_approbation', 'motif_rejet', 'updated_at'])
    return template


# =============================================================================
# XMKT10 — Canal WhatsApp dans les campagnes (opt-in, gated).
# =============================================================================

def render_whatsapp_template(template, *, prenom='', ville=''):
    """Substitue ``{prenom}``/``{ville}`` dans l'aide-mémoire du gabarit BSP
    (même convention que ``crm.MessageTemplate.render``). ``template`` peut
    être ``None`` (renvoie une chaîne vide) — l'appelant retombe alors sur le
    corps libre de la campagne."""
    if template is None:
        return ''
    return (template.body_fr or '').replace(
        '{prenom}', prenom or '').replace('{ville}', ville or '')


def whatsapp_bsp_actif():
    """NTDATA39 — vrai UNIQUEMENT si le canal WhatsApp BSP est réellement ARMÉ.

    Point d'entrée de service pour les autres apps (elles n'importent jamais
    ``notifications.whatsapp_bsp`` directement) : sans
    ``WHATSAPP_BSP_ENABLED=1`` + les trois credentials Meta, le provider retenu
    est ``ManualWaMeProvider`` (lien wa.me, AUCUN appel réseau) et cette
    fonction renvoie ``False`` — un appelant gated doit alors rester en no-op
    au lieu de croire qu'il a envoyé quelque chose. Ne lève jamais."""
    from .whatsapp_bsp import BspProvider, get_whatsapp_provider
    try:
        return isinstance(get_whatsapp_provider(), BspProvider)
    except Exception:  # pragma: no cover - défensif
        logger.warning("whatsapp bsp actif : échec ignoré, comportement dégradé", exc_info=True)
        return False


def send_whatsapp_campaign_message(company, *, recipient, body, campagne_id=None,
                                   template=None):
    """XMKT10 — envoie (ou prépare) UN message WhatsApp de campagne et le
    journalise TOUJOURS dans ``WhatsAppMessageLog``, lié à la campagne par
    ``campagne_id`` (référence opaque — ``notifications`` n'importe jamais
    ``apps.marketing``).

    Réutilise ``notifications.whatsapp_bsp.get_whatsapp_provider()`` (QJ23/
    FG33) : sans jeton BSP configuré, ``ManualWaMeProvider`` construit un lien
    wa.me — AUCUN appel réseau, comportement manuel actuel préservé à 100 %.
    Avec ``WHATSAPP_BSP_ENABLED=1`` + credentials complets, ``BspProvider``
    est utilisé (scaffold : retombe encore sur le lien manuel tant que
    ``_send_via_api`` n'est pas branché par le fondateur — voir whatsapp_bsp.py).

    Renvoie un dict ``{'log': WhatsAppMessageLog, 'url': str|None,
    'provider': 'manual'|'bsp'}``. Ne lève jamais d'exception (best-effort,
    comme ``notify()``). Ne journalise jamais ``prix_achat``/marge (appelant
    responsable du corps du message)."""
    from .models import WhatsAppMessageLog
    from .whatsapp_bsp import get_whatsapp_provider

    recipient = (recipient or '').strip()
    result = {'log': None, 'url': None, 'provider': 'manual'}
    if not recipient:
        return result
    try:
        provider = get_whatsapp_provider()
        wa_result = provider.get_wa_url(recipient, body or '')
    except Exception as exc:  # pragma: no cover - défensif
        logger.warning('send_whatsapp_campaign_message: provider échoué : %s', exc)
        wa_result = {'url': None, 'provider': 'manual'}
    provider_name = wa_result.get('provider') or 'manual'
    url = wa_result.get('url')
    is_bsp = provider_name == 'bsp'
    if is_bsp:
        status = WhatsAppMessageLog.Status.SENT
        provider_choice = WhatsAppMessageLog.Provider.BSP
    else:
        status = WhatsAppMessageLog.Status.MANUAL
        provider_choice = WhatsAppMessageLog.Provider.MANUAL
    try:
        log = WhatsAppMessageLog.objects.create(
            company=company, recipient=recipient, body=body or '',
            template=template,
            status=status,
            provider=provider_choice,
            campagne_id=campagne_id,
        )
    except Exception as exc:  # pragma: no cover - défensif
        logger.warning('send_whatsapp_campaign_message: log échoué : %s', exc)
        log = None
    result['log'] = log
    result['url'] = url
    result['provider'] = provider_name
    return result


# =============================================================================
# XKB5 — Annonces internes ciblées et programmées.
# =============================================================================

def annonce_recipients(annonce):
    """Résout les destinataires d'une annonce selon son ciblage (XKB5).

    - TOUS : tous les utilisateurs actifs de la société.
    - ROLE : utilisateurs actifs portant un des `cible_roles` ; sans eux,
      ceux du `role_legacy` (anciennes annonces).
    - PERSONNES : les utilisateurs actifs nommés.
    - DEPARTEMENT : SOLMVP19 — l'app rh (source des départements) est sortie
      du produit ; ce ciblage ne résout plus personne (aucune donnée de
      département n'existe encore ailleurs). Le choix reste au schéma
      (`Annonce.Cible.DEPARTEMENT`), sans migration dans cette lane.

    Best-effort : renvoie toujours un QuerySet/liste (jamais d'exception)."""
    from .models import Annonce
    try:
        from .selectors import utilisateurs_internes_actifs
        # APAR20 — « Toute la société » = les comptes INTERNES actifs ; un
        # compte portail ne lit jamais une annonce interne (sinon le rapport
        # de conformité ne peut jamais atteindre 100 %).
        base = utilisateurs_internes_actifs(annonce.company)
        if annonce.cible_type == Annonce.Cible.PERSONNES:
            return base.filter(pk__in=annonce.cible_personnes.values('pk'))
        if annonce.cible_type == Annonce.Cible.ROLE:
            if annonce.cible_roles.exists():
                return base.filter(role__in=annonce.cible_roles.values('pk'))
            if not annonce.cible_role:
                return base.none()
            return base.filter(role_legacy=annonce.cible_role)
        if annonce.cible_type == Annonce.Cible.DEPARTEMENT:
            return base.none()
        return base
    except Exception as exc:  # pragma: no cover - défensif
        logger.warning('annonce_recipients échoué (annonce %s) : %s',
                       getattr(annonce, 'pk', None), exc)
        from django.contrib.auth import get_user_model
        return get_user_model().objects.none()


def annonces_adressees(annonces, user):
    """NT-52 — parmi ``annonces``, celles publiées que ``user`` reçoit : la
    même règle que ``annonce_recipients``, lue dans l'autre sens."""
    from .models import Annonce
    cible = Annonce.Cible
    if user.portee != user.PORTEE_INTERNE:
        return annonces.none()
    return annonces.filter(publiee=True).filter(
        Q(cible_type=cible.TOUS)
        | Q(cible_type=cible.PERSONNES,
            pk__in=Annonce.objects.filter(cible_personnes=user).values('pk'))
        | Q(cible_type=cible.ROLE, pk__in=Annonce.objects.filter(
            cible_roles=user.role_id or 0).values('pk'))
        | Q(cible_type=cible.ROLE, cible_roles__isnull=True,
            cible_role=user.role_legacy or '-'))


def cibles_d_annonce(company):
    """NT-53 — ce que l'administrateur peut viser : les rôles et les personnes
    qui recevraient vraiment l'annonce, avec leur nombre."""
    from .selectors import utilisateurs_internes_actifs
    comptes = utilisateurs_internes_actifs(company).select_related('role')
    roles, personnes = {}, []
    for compte in comptes.order_by('first_name', 'username'):
        personnes.append({
            'id': compte.pk,
            'nom': compte.get_full_name() or compte.username})
        if compte.role is not None:
            ligne = roles.setdefault(compte.role_id, {
                'id': compte.role_id, 'nom': compte.role.nom, 'nombre': 0})
            ligne['nombre'] += 1
    return {'roles': sorted(roles.values(), key=lambda r: r['nom'].lower()),
            'personnes': personnes}


def lien_annonce(annonce):
    """L'annonce dépliée sur l'écran de ses lecteurs."""
    return f'/annonces?annonce={annonce.pk}'


def classer_annonce(annonce):
    """Une annonce supprimée ne laisse dans la cloche ni ligne qui n'ouvrirait
    plus rien, ni envoi encore à venir."""
    from .traitees import terminer
    terminer(Notification.objects.filter(
        company=annonce.company, link=lien_annonce(annonce),
        terminee_le__isnull=True))


def lecteurs_attendus(annonce):
    """Ceux dont on attend la lecture : les destinataires, sans l'auteur."""
    return [u for u in annonce_recipients(annonce) if u.pk != annonce.auteur_id]


def publish_annonce(annonce, *, now=None):
    """Publie une annonce (idempotent) : notifie les destinataires ciblés,
    marque `publiee=True` + `date_publication_effective`.

    Sans effet si déjà publiée. Best-effort : notifier chaque destinataire est
    isolé (une erreur n'empêche pas les suivants ni la publication elle-même).
    Un double clic ne prévient qu'une fois ; une coupure en route annule tout,
    donc republier ne prévient personne deux fois. Aucun push ni e-mail n'est
    envoyé ici : ils passent par la file, et l'écran répond tout de suite."""
    from .silence import en_nombre
    now = now or timezone.now()
    with transaction.atomic(), en_nombre(0):
        if not type(annonce).objects.filter(
                pk=annonce.pk, publiee=False).update(
                publiee=True, date_publication_effective=now):
            return annonce
        _prevenir_de(annonce)
    annonce.publiee = True
    annonce.date_publication_effective = now
    return annonce


def _prevenir_de(annonce):
    recipients = annonce_recipients(annonce)
    # WIR177 — route REELLE de l'ecran destinataire : `/annonces` avec le
    # motif `?annonce=<pk>` que la page lit pour deplier l'annonce visee.
    # `/annonces/<pk>` n'a JAMAIS existe cote routeur (404 garanti).
    link = lien_annonce(annonce)
    for user in recipients:
        try:
            notify(
                user, EventType.ANNONCE_PUBLISHED, annonce.titre,
                body=annonce.corps, link=link, company=annonce.company)
        except Exception as exc:  # pragma: no cover - défensif
            logger.warning('publish_annonce: notify échoué (user %s) : %s',
                           getattr(user, 'pk', None), exc)


# =============================================================================
# XKB6 — Accusé de lecture obligatoire des annonces + rapport de conformité.
# =============================================================================

def acknowledge_annonce(annonce, user):
    """« J'ai lu et compris » : crée (idempotent) l'accusé de lecture de
    `user` pour `annonce`. Un second clic ne duplique rien (contrainte
    unique) et ne réinitialise pas `relances_envoyees`."""
    from .models import AnnonceLecture
    if annonce is None or user is None:
        return None
    lecture, _created = AnnonceLecture.objects.get_or_create(
        annonce=annonce, utilisateur=user,
        defaults={'company': annonce.company})
    from .traitees import classer_lien
    classer_lien(user, {EventType.ANNONCE_PUBLISHED,
                        EventType.ANNONCE_READ_REMINDER}, lien_annonce(annonce))
    return lecture


def annonce_compliance_report(annonce):
    """Rapport de conformité : qui a confirmé, quand, qui manque (XKB6).

    Ne s'applique qu'aux annonces `lecture_obligatoire=True` ET publiées —
    sinon la notion de « manquant » n'a pas de sens (renvoie des listes
    vides). `destinataires` = ceux ciblés par l'annonce au moment de l'appel
    (recalculé — le ciblage peut avoir changé depuis la publication)."""
    from .models import AnnonceLecture
    if not annonce.lecture_obligatoire or not annonce.publiee:
        return {'lus': [], 'manquants': [], 'total_cibles': 0}

    destinataires = lecteurs_attendus(annonce)
    lectures = {
        lc.utilisateur_id: lc
        for lc in AnnonceLecture.objects.filter(
            annonce=annonce).select_related('utilisateur')
    }
    lus = []
    manquants = []
    for user in destinataires:
        lecture = lectures.get(user.pk)
        ligne = {
            'user_id': user.pk,
            'username': user.username,
            'nom': user.get_full_name() or user.username,
        }
        if lecture is not None:
            lus.append({**ligne, 'date_lecture': lecture.date_lecture})
        else:
            manquants.append(ligne)
    return {
        'lus': lus, 'manquants': manquants,
        'total_cibles': len(destinataires),
    }


# Paliers de relance (jours ouvrés depuis la publication). Le premier palier
# relance le destinataire ; le second escalade vers les managers (mécanisme
# partagé avec YEVNT9, mais ici les « manquants » sont par LECTURE, pas par
# approbation).
ANNONCE_REMINDER_DELAY_DAYS = 2


def sweep_annonce_reminders(company, *, delay_days=None, today=None):
    """Relance les destinataires n'ayant pas confirmé une lecture obligatoire
    (XKB6), au-delà de `delay_days` jours ouvrés depuis la publication.

    Suit l'état de relance dans `AnnonceRelance` — JAMAIS dans
    `AnnonceLecture`, qui ne doit exister que pour une lecture réellement
    confirmée. Idempotent : au plus une relance par jour de balayage pour un
    même destinataire (`derniere_relance_le` comparée à `today`)."""
    from .calendar_utils import ajouter_jours_ouvres
    from .models import Annonce, AnnonceLecture, AnnonceRelance
    delay = delay_days if delay_days is not None else ANNONCE_REMINDER_DELAY_DAYS
    today = today or timezone.now().date()

    try:
        qs = Annonce.objects.filter(
            company=company, publiee=True, lecture_obligatoire=True)
    except Exception as exc:  # pragma: no cover - défensif
        logger.warning('sweep_annonce_reminders: chargement annonces échoué : %s', exc)
        return 0

    count = 0
    for annonce in qs:
        try:
            if not annonce.date_publication_effective:
                continue
            due_date = ajouter_jours_ouvres(
                annonce.date_publication_effective.date(), delay, company)
            if due_date > today:
                continue
            destinataires = lecteurs_attendus(annonce)
            lu_ids = set(AnnonceLecture.objects.filter(
                annonce=annonce).values_list('utilisateur_id', flat=True))
            # WIR177 — meme route reelle que la publication ci-dessus.
            link = lien_annonce(annonce)
            for user in destinataires:
                if user.pk in lu_ids:
                    continue  # déjà lu → aucune relance.
                relance, _created = AnnonceRelance.objects.get_or_create(
                    annonce=annonce, utilisateur=user,
                    defaults={'company': company})
                if (relance.derniere_relance_le
                        and relance.derniere_relance_le.date() == today):
                    continue  # déjà relancé aujourd'hui → idempotent.
                notify(
                    user, EventType.ANNONCE_READ_REMINDER,
                    f"À lire et à confirmer : {annonce.titre}",
                    body=annonce.corps, link=link, company=company)
                # ENF28 — incrément atomique (F) : pas de lecture-modif-écriture.
                AnnonceRelance.objects.filter(pk=relance.pk).update(
                    relances_envoyees=F('relances_envoyees') + 1,
                    derniere_relance_le=timezone.now())
                count += 1
        except Exception:  # pragma: no cover - défensif
            logger.warning('sweep_annonce_reminders: annonce %s échouée',
                           getattr(annonce, 'pk', None), exc_info=True)
    return count


# =============================================================================
# YEVNT9 — Relance/escalade des approbations en attente (moteur
# automation.AutomationApproval ; le second moteur historique, compta, est
# sorti du produit avec l'app compta, SOLMVP19).
# =============================================================================

def approval_reminder_thresholds(company):
    """Seuils effectifs (relance_days, escalade_days) pour une société
    (config stockée, sinon défauts de classe). Best-effort."""
    from .models import ApprovalReminderConfig
    try:
        cfg = ApprovalReminderConfig.objects.filter(company=company).first()
        if cfg is not None:
            return (cfg.relance_days, cfg.escalade_days)
    except Exception as exc:  # pragma: no cover - défensif
        logger.warning('approval_reminder_thresholds échoué : %s', exc)
    return (
        ApprovalReminderConfig.DEFAULT_RELANCE_DAYS,
        ApprovalReminderConfig.DEFAULT_ESCALADE_DAYS,
    )


def _approval_reminder_state(company, instance):
    """État de relance (créé si besoin) pour UNE approbation en attente,
    générique via content-type."""
    from django.contrib.contenttypes.models import ContentType

    from .models import ApprovalReminderState
    ct = ContentType.objects.get_for_model(instance.__class__)
    state, _created = ApprovalReminderState.objects.get_or_create(
        content_type=ct, object_id=instance.pk,
        defaults={'company': company})
    return state


def _sweep_one_pending_approval(company, instance, *, approver, requester,
                                link, description, relance_days,
                                escalade_days, today, approval_action=None):
    """Traite UNE approbation en attente : relance au palier 1, escalade au
    palier 2 — jamais deux fois pour le même palier (état persisté).

    `approval_action` (NTWFL15) : dict optionnel ``{'source', 'id'}``
    transmis tel quel à ``notify()`` — quand fourni, le push mobile porte le
    deep-link « un clic » ``/approbations/:source/:id`` vers la carte de
    décision (au lieu de rouvrir la liste générique) et les actions
    Approuver/Refuser natives (NTMOB7).

    Renvoie 1 si une notification a été émise, 0 sinon."""
    from .calendar_utils import ajouter_jours_ouvres

    date_creation = getattr(instance, 'date_creation', None)
    if date_creation is None:
        return 0
    base_date = (
        date_creation.date() if hasattr(date_creation, 'date')
        else date_creation)
    relance_due = ajouter_jours_ouvres(base_date, relance_days, company)
    escalade_due = ajouter_jours_ouvres(base_date, escalade_days, company)

    state = _approval_reminder_state(company, instance)

    if state.palier < 2 and today >= escalade_due:
        from .droits import a_prevenir
        title = 'Approbation sans réponse'
        body = (f'{description} attend une décision depuis au moins '
                f'{escalade_days} jours ouvrés.')
        for admin in a_prevenir('automation', instance, company,
                                EventType.APPROVAL_ESCALATED):
            notify(admin, EventType.APPROVAL_ESCALATED, title, body=body,
                   link=link, company=company, approval_action=approval_action)
        state.palier = 2
        state.derniere_action_le = timezone.now()
        state.save(update_fields=['palier', 'derniere_action_le'])
        return 1

    if state.palier < 1 and today >= relance_due:
        if approver is not None:
            title = "Relance d'approbation"
            body = f'{description} attend toujours votre validation.'
            notify(approver, EventType.APPROVAL_REMINDER, title, body=body,
                   link=link, company=company, approval_action=approval_action)
        state.palier = 1
        state.derniere_action_le = timezone.now()
        state.save(update_fields=['palier', 'derniere_action_le'])
        return 1

    return 0


def sweep_approval_reminders(company, *, today=None):
    """Relance/escalade les approbations en attente au-delà des seuils
    (YEVNT9), pour le moteur automation (le second moteur historique, compta,
    est sorti du produit avec l'app compta, SOLMVP19). Idempotent (un palier
    n'est jamais re-signalé) ; best-effort par approbation."""
    today = today or timezone.now().date()
    relance_days, escalade_days = approval_reminder_thresholds(company)
    count = 0

    try:
        from apps.automation.models import AutomationApproval
        pending = AutomationApproval.objects.filter(
            company=company, status=AutomationApproval.Status.PENDING
        ).select_related('rule', 'requested_by')
        for approval in pending:
            try:
                from .droits import a_prevenir
                approvers = a_prevenir('automation', approval, company,
                                       EventType.APPROVAL_REMINDER)
                approver = approvers[0] if approvers else None
                count += _sweep_one_pending_approval(
                    company, approval, approver=approver,
                    requester=approval.requested_by,
                    link='/approbations?source=automation',
                    description=approval.description or 'Une action',
                    relance_days=relance_days, escalade_days=escalade_days,
                    today=today,
                    approval_action={'source': 'automation', 'id': approval.pk})
            except Exception:  # pragma: no cover - défensif
                logger.warning(
                    'sweep_approval_reminders: automation approval %s échouée',
                    approval.pk, exc_info=True)
    except Exception as exc:  # pragma: no cover - défensif
        logger.warning('sweep_approval_reminders: automation échoué : %s', exc)

    return count


# =============================================================================
# NTWFL5 — Relance à mi-SLA des étapes BPM (core.WorkflowStepInstance, FG366).
# Distinct de YEVNT9 ci-dessus (seuils en JOURS depuis la création) : ici le
# rappel se calcule au POURCENTAGE du SLA propre à l'étape (started_le de
# l'instance -> sla_echeance de l'étape), avec son propre marqueur anti-
# double-envoi (``dernier_rappel_le``, jamais ``ApprovalReminderState``).
# =============================================================================

def sweep_workflow_step_reminders(company, *, now=None):
    """Relance UNE FOIS les étapes BPM en attente ayant dépassé 50% de leur
    délai SLA (NTWFL5). Idempotent (``core.workflow.marquer_rappel_envoye``
    empêche tout second rappel) ; best-effort par étape. Renvoie le nombre
    de rappels effectivement émis."""
    from core import workflow as core_workflow
    moment = now or timezone.now()
    count = 0
    try:
        etapes = core_workflow.etapes_a_mi_sla(company, moment)
    except Exception as exc:  # pragma: no cover - défensif
        logger.warning('sweep_workflow_step_reminders: sélecteur échoué : %s', exc)
        return 0

    for step in etapes:
        try:
            from .droits import a_prevenir
            title = "Relance d'approbation"
            body = (f'L\'étape « {step.step_def.nom} » attend toujours une '
                    'décision : plus de la moitié du délai est passée.')
            # NT-08 — la boîte filtrée sur la source : l'écran « une
            # approbation » (/approbations/:source/:id) n'existe pas.
            link = '/approbations?source=workflow'
            for approver in a_prevenir('workflow', step, company,
                                       EventType.APPROVAL_REMINDER):
                notify(
                    approver, EventType.APPROVAL_REMINDER, title, body=body,
                    link=link, company=company,
                    reason=resolve_recipients_reason(
                        company, EventType.APPROVAL_REMINDER),
                    approval_action={'source': 'workflow', 'id': step.pk})
            core_workflow.marquer_rappel_envoye(step, now=moment)
            count += 1
        except Exception:  # pragma: no cover - défensif
            logger.warning(
                'sweep_workflow_step_reminders: étape %s échouée',
                step.pk, exc_info=True)
    return count


# =============================================================================
# VX210(b) — snooze GÉNÉRIQUE d'un item d'approbation (SnoozedItem).
# Écriture EXCLUSIVEMENT via ces deux fonctions — jamais un import direct de
# `SnoozedItem` par un appelant cross-app (ex. `apps.records.views`).
# =============================================================================

def snooze_approbation_item(company, user, source, object_id, snoozed_until):
    """Snooze/upsert un item d'approbation hétérogène (5 sources de
    ``reporting.approbations``) jusqu'à ``snoozed_until`` pour ``user``.
    Idempotent (une ligne existante est mise à jour, pas dupliquée)."""
    from .models import SnoozedItem
    obj, _created = SnoozedItem.objects.update_or_create(
        user=user, source=source, object_id=object_id,
        defaults={'company': company, 'snoozed_until': snoozed_until})
    return obj


def unsnooze_approbation_item(user, source, object_id):
    """Annule le snooze d'un item d'approbation (redevient visible dans « Ma
    file » immédiatement). No-op silencieux si rien n'était snoozé."""
    from .models import SnoozedItem
    SnoozedItem.objects.filter(
        user=user, source=source, object_id=object_id).delete()


def notify_security_change(user, title, body='', *, link=None, company=None):
    """NTSEC30 — notification OBLIGATOIRE de changement de sécurité.

    Au changement d'un facteur de sécurité (mot de passe, MFA activée/désactivée,
    passkey ajouté/retiré, nouvelle session inconnue), l'utilisateur concerné est
    TOUJOURS averti : la ligne in-app ET l'email sont émis en CONTOURNANT les
    préférences de notification (exigence de sécurité — non désactivable). Best-
    effort et jamais bloquant : toute erreur est avalée. Scopé société.
    """
    if user is None or not getattr(user, 'pk', None):
        return None
    company = company if company is not None else getattr(user, 'company', None)
    event_type = EventType.SECURITY_CHANGE
    created = None
    try:
        with transaction.atomic():  # ASOC31 — point de sauvegarde
            created = Notification.objects.create(
                company=company, recipient=user, event_type=event_type,
                title=str(title)[:255], body=str(body or '')[:MAX_BODY_LEN],
                link=str(link or '')[:512], envois={})
        _audit_notify(user, company, event_type, channel='in_app', ok=True,
                      instance=created)
    except Exception as exc:  # pragma: no cover - défensif
        logger.warning('Notification sécurité in-app échouée : %s', exc)

    # Toujours tenté, indépendamment des préférences — ASOC31 : au COMMIT
    # seulement (un changement annulé n'envoie rien). Le chemin commun : état
    # sur la ligne, journal, et reprise si l'envoi échoue.
    transaction.on_commit(lambda: _diffuser_hors_app(
        user, company, event_type, title, body, link,
        canaux_de(user, event_type), instance=created))
    return created


# =============================================================================
# NTAPI41 — alertes de santé d'intégration à seuils configurables (quota
# proche de sa limite, pic de taux d'erreur). Le troisième cas de la même
# famille — un webhook auto-désactivé après trop d'échecs consécutifs — est
# DÉJÀ couvert de bout en bout par NTAPI11 (`apps.publicapi.webhook_health`,
# `EventType.API_WEBHOOK_DESACTIVE`) : rien à reconstruire ici.
# =============================================================================

def notify_integration_health(company, recipients, *, title, valeur, paliers,
                              dernier_palier=None, body='', link='',
                              event_type=EventType.API_TAUX_ERREUR_ELEVE,
                              reason=''):
    """Notifie `recipients` quand `valeur` franchit un nouveau palier.

    Réutilise `core.rules.palier_franchi` (FG367-adjacent, motif générique
    « une notification par palier franchi, jamais deux fois, ré-armement
    sous le plus bas palier ») pour la décision, et `notify_many()` pour
    l'émission — cette fonction ne fait AUCUNE requête métier : l'appelant
    (ex. un job `apps.publicapi` calculant le taux d'erreur 5xx d'un webhook
    sur une fenêtre glissante, ou une vérification de quota) fournit
    `valeur` déjà calculée et `dernier_palier` (persisté où il veut — cache,
    champ modèle — cette fonction ne persiste rien elle-même).

    `paliers` : seuils numériques (ex. ``(80, 100)`` pour un quota en %,
    ``(10,)`` pour un taux d'erreur simple en %). `event_type` par défaut
    `API_TAUX_ERREUR_ELEVE` ; passer `EventType.USAGE_QUOTA_SEUIL_FRANCHI`
    pour une alerte de quota.

    Renvoie le nouveau palier notifié (à persister par l'appelant), ou
    `None` si rien de neuf à notifier."""
    from core.rules import palier_franchi
    palier = palier_franchi(valeur, paliers, dernier_palier)
    if palier is None:
        return None
    notify_many(recipients, event_type, title, body=body, link=link,
                company=company, reason=reason)
    return palier


def supprimer_abonnement_push(user, endpoint):
    """APAR57 — supprime l'abonnement push d'un APPAREIL (par endpoint).

    Même règle que la vue ``push_unsubscribe`` : bornée à ``user`` (on ne
    supprime jamais l'abonnement d'autrui). Appelée par ``LogoutView`` pour
    qu'un navigateur déconnecté ne reçoive plus de push porteur de jetons
    « Approuver/Refuser ». Rend le nombre de lignes supprimées (0 si endpoint
    vide/inconnu)."""
    if not isinstance(endpoint, str) or user is None:
        return 0
    endpoint = endpoint.strip()
    if not endpoint:
        return 0
    from .models import PushSubscription
    deleted, _ = PushSubscription.objects.filter(
        user=user, endpoint=endpoint).delete()
    return deleted


def appareil_connu(user, endpoint):
    """NT-29 — cet appareil recevrait-il un push ? Comme à l'envoi : par
    personne, quelle que soit la société ouverte."""
    from .models import PushSubscription
    from .silence import adresse_push_connue
    return adresse_push_connue(endpoint) and PushSubscription.objects.filter(
        user=user, endpoint=endpoint).exists()


def supprimer_notifications_du_compte(user, company_id, event_types):
    """Supprime (dur) les notifications in-app de ``user`` dans la société
    ``company_id`` pour ces types d'événement — différées comprises — et rend
    le nombre de lignes supprimées. Pour le « Tout effacer » d'un module (ex.
    `taches` : une ligne de la cloche peut porter le titre d'une tâche) ;
    bornée au couple (société, compte) : jamais la notification d'autrui."""
    if user is None or company_id is None or not event_types:
        return 0
    supprimees, _ = Notification.objects.filter(
        company_id=company_id, recipient=user, event_type__in=list(event_types)).delete()
    return supprimees
