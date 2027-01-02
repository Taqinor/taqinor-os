"""TR-15 / TR-16 / TR-17 — « Mot de passe oublié » : lien à usage unique.

Règles tenues ici :

* la demande publique ne dit JAMAIS si un compte existe : même réponse, même
  travail dans la requête (tout le reste se fait dans la tâche d'envoi) ;
* le lien sert une fois, pendant ``DUREE`` ; seule son empreinte est gardée ;
* choisir un mot de passe suit la politique de la société, ferme toutes les
  séances, avertit la personne et laisse une trace ;
* un gérant envoie ce même lien à l'adresse du compte et ne le voit jamais :
  personne ne tape le mot de passe d'un autre (décidé le 02/01/2027).
"""
import hashlib
import logging
import secrets
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from django.utils.crypto import salted_hmac
from rest_framework.exceptions import APIException, Throttled

from .adresse_courriel import en_attente, lever_attente, moment
from .journal_comptes import tracer
from .models import CustomUser, LienMotDePasse

logger = logging.getLogger(__name__)

#: Durée écrite sur l'écran et dans le courriel (maquette Roles-TelOublie).
DUREE = timedelta(minutes=30)
#: TR-16 — délai entre deux envois et nombre d'envois par heure, comptés sur
#: l'identifiant SAISI (qu'il existe ou non) : la limite ne révèle rien.
PAUSE_SECONDES = 60
ENVOIS_PAR_HEURE = 3

VALIDE, EXPIRE, UTILISE, INCONNU = 'valide', 'expire', 'utilise', 'inconnu'


def _empreinte(jeton):
    return salted_hmac('authentication.lien_mot_de_passe', jeton,
                       algorithm='sha256').hexdigest()


class EnvoiIndisponible(APIException):
    """L'envoi ne répond pas ; en public, même réponse pour tout le monde."""
    status_code = 503
    default_detail = ("L'envoi du courriel ne marche pas pour le moment. "
                      'Réessayez dans quelques minutes.')
    default_code = 'envoi_indisponible'


# ── La demande ───────────────────────────────────────────────────────────────
def reserver_envoi(identifiant):
    """TR-16 — ``(accepte, secondes avant la prochaine demande possible)``.

    Cache en panne : rien n'est compté (comme les limites de débit)."""
    from django.core.cache import cache
    cle = 'tr16:%s' % hashlib.sha256(
        # Majuscules puis minuscules, comme la recherche du compte : « cıble » = « cible ».
        identifiant.strip().upper().lower().encode('utf-8')).hexdigest()
    maintenant = int(timezone.now().timestamp())
    try:
        fin_pause = maintenant + PAUSE_SECONDES
        if not cache.add(f'{cle}:pause', fin_pause, PAUSE_SECONDES):
            deja = cache.get(f'{cle}:pause') or fin_pause
            return False, _au_moins_une(deja - maintenant)
        cache.add(f'{cle}:fin', maintenant + 3600, 3600)
        fin_heure = cache.get(f'{cle}:fin') or maintenant + 3600
        reste = _au_moins_une(fin_heure - maintenant)
        cache.add(f'{cle}:envois', 0, reste)
        envois = cache.incr(f'{cle}:envois')
    except Exception:
        logger.warning('TR-16 : cache indisponible, envoi non compté',
                       exc_info=True)
        return True, PAUSE_SECONDES
    if envois > ENVOIS_PAR_HEURE:
        return False, reste
    return True, reste if envois == ENVOIS_PAR_HEURE else PAUSE_SECONDES


def _au_moins_une(secondes):
    return max(1, int(secondes))


def base_des_liens(request):
    """Racine des liens : l'adresse publique posée au déploiement, sinon celle
    de la requête (déjà contrôlée par ``ALLOWED_HOSTS``). ``''`` si tout hôte
    est admis : l'adresse serait alors choisie par l'appelant."""
    base = (getattr(settings, 'PUBLIC_BASE_URL', '') or '').strip().rstrip('/')
    if base or '*' in settings.ALLOWED_HOSTS:
        return base
    return request.build_absolute_uri('/')[:-1]


def compte_servi(user):
    """Ce compte peut-il choisir un mot de passe par un lien ?

    Jamais un compte désactivé, d'une société suspendue, sans adresse, ou
    dont la connexion passe par l'annuaire de la société. Un Directeur y a
    droit comme les autres (décidé le 02/01/2027) : le lien ne part qu'à
    l'adresse de son compte, que seul un Directeur change (D-CHL5-73)."""
    from apps.identity.selectors import local_password_login_blocked

    from .services import refus_de_rafraichir
    return bool(
        user is not None and (user.email or '').strip()
        and refus_de_rafraichir(user) is None
        and not local_password_login_blocked(user))


def creer_lien(user, nature=LienMotDePasse.OUBLI, duree=DUREE):
    """Crée un lien pour ``user`` et rend son jeton en clair (jamais gardé)."""
    jeton = secrets.token_urlsafe(32)
    LienMotDePasse.objects.create(
        company=user.company, user=user, token_hash=_empreinte(jeton),
        nature=nature, adresse=user.email, role=user.role,
        expire_le=timezone.now() + duree)
    return jeton


def courriel_possible():
    """Un envoi réel, ou un poste de développement (le courriel s'affiche dans
    la console). En production sans envoi configuré, on n'écrit pas un lien
    valable dans les journaux du serveur."""
    from apps.ventes.email_service import is_email_configured
    return settings.DEBUG or is_email_configured()


def _compte_de(saisi):
    """Le compte de cet identifiant, sinon celui de cette adresse e-mail. Une
    différence de majuscules est admise ; une saisie qui désigne plusieurs
    comptes n'en désigne aucun (décidé le 02/01/2027 pour l'adresse)."""
    comptes = CustomUser.objects.select_related('company', 'role')
    proches = list(comptes.filter(username__iexact=saisi))
    exact = [u for u in proches if u.username == saisi]
    if not proches and '@' in saisi:
        proches = list(comptes.filter(email__iexact=saisi)[:2])
    proches = exact or proches
    return proches[0] if len(proches) == 1 else None


def envoyer_lien(identifiant, base):
    """Envoie le lien si le compte existe et y a droit ; vrai si parti."""
    user = _compte_de(identifiant)
    if not base or not compte_servi(user):
        return False
    if not courriel_possible():
        logger.error("TR-15 : aucun envoi de courriel configuré, lien de mot "
                     "de passe non envoyé")
        return False
    if en_attente(user):
        return _dire_l_attente(user)
    return _envoyer(user, base, "Si vous n'avez rien demandé, ne faites rien : "
                                'votre mot de passe ne change pas.')


def _dire_l_attente(user):
    """REP-4 — pas de lien vers une adresse trop récente ; elle sait quand."""
    from django.core.mail import send_mail
    return bool(send_mail(
        subject='Votre mot de passe : revenez un peu plus tard',
        message=(
            f'Bonjour {user.get_full_name() or user.username},\n\n'
            "L'adresse e-mail de votre compte vient de changer. Par sécurité, vous "
            'pourrez demander un lien de mot de passe à partir du '
            f'{moment(user.liens_a_partir_de)}. Pour ne pas attendre, demandez à un '
            'Directeur de vous envoyer le lien.\n'),
        from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', None),
        recipient_list=[user.email.strip()]))


def _envoyer(user, base, fin, delai=None):
    from django.core.mail import get_connection, send_mail
    lien = f'{base}/nouveau-mot-de-passe#{creer_lien(user)}'
    minutes = int(DUREE.total_seconds() // 60)
    return bool(send_mail(
        subject='Choisissez un nouveau mot de passe',
        message=(
            f'Bonjour {user.get_full_name() or user.username},\n\n'
            'Ouvrez ce lien pour choisir un nouveau mot de passe :\n'
            f'{lien}\n\n'
            f'Il sert une seule fois, pendant {minutes} minutes.\n'
            f'Votre identifiant : {user.username}\n\n'
            f'{fin}\n'),
        from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', None),
        recipient_list=[user.email.strip()],
        connection=get_connection(timeout=delai) if delai else None))


def envoyer_par_un_gerant(acteur, cible, base):
    """TR-27 — le lien part à l'adresse du compte, dans la requête : le gérant
    sait s'il est parti, jamais ce qu'il contient. Le mot de passe actuel sert
    jusqu'au choix du nouveau."""
    from core.conflit_etat import ConflitEtat
    from core.passe_outre import est_directeur

    from .invitations import DELAI_ENVOI_S, est_en_attente
    if est_en_attente(cible):
        raise ConflitEtat({
            'detail': "Cette personne n'a pas encore choisi son premier mot de "
                      "passe : renvoyez-lui son invitation.",
            'code': 'invitation_en_attente'})
    if not (cible.email or '').strip():
        raise ConflitEtat({
            'detail': "Ce compte n'a pas d'adresse e-mail : ajoutez-la sur sa "
                      'fiche, puis envoyez le lien.',
            'code': 'sans_adresse'})
    if not compte_servi(cible):
        raise ConflitEtat({
            'detail': 'Ce compte est fermé, ou se connecte par l\'annuaire de '
                      "l'entreprise : aucun mot de passe à choisir.",
            'code': 'lien_sans_objet'})
    if en_attente(cible) and not est_directeur(acteur):
        raise ConflitEtat({
            'detail': "L'adresse de ce compte vient de changer : le lien pourra partir à "
                      f'partir du {moment(cible.liens_a_partir_de)}. Un Directeur peut '
                      "l'envoyer tout de suite.",
            'code': 'adresse_recente'})
    if not base or not courriel_possible():
        raise ConflitEtat({
            'detail': "L'envoi de courriels n'est pas réglé : aucun lien n'est "
                      'parti.',
            'code': 'courriel_non_regle'})
    # « \0 » ne se tape pas : compteur à part de celui des demandes publiques.
    accepte, attente = reserver_envoi(f'\0gerant:{cible.pk}')
    if not accepte:
        raise Throttled(wait=attente)
    qui = acteur.get_full_name() or acteur.username
    try:
        parti = _envoyer(cible, base, (
            f'{qui} vous envoie ce lien. Votre mot de passe actuel marche tant '
            "que vous n'en avez pas choisi un autre."), DELAI_ENVOI_S)
    except Exception as exc:
        logger.exception('TR-27 : lien de mot de passe non envoyé')
        raise EnvoiIndisponible() from exc
    if not parti:
        raise EnvoiIndisponible()
    lever_attente(acteur, cible)


# ── Le lien ouvert ───────────────────────────────────────────────────────────
def _compte_du_lien_servi(lien):
    """Un lien d'invitation copié ouvre aussi un compte sans adresse."""
    if lien.nature != LienMotDePasse.INVITATION:
        return compte_servi(lien.user)
    from apps.identity.selectors import local_password_login_blocked

    from .services import refus_de_rafraichir
    return (refus_de_rafraichir(lien.user) is None
            and not local_password_login_blocked(lien.user))


def _compte_change(lien):
    """L'adresse ou le rôle du compte n'est plus celui du lien : une personne
    devenue Directeur redemande le sien (un lien créé avant que l'adresse soit
    gardée n'en porte aucune, ni de rôle)."""
    if lien.role_id != lien.user.role_id and (
            lien.nature == LienMotDePasse.INVITATION or lien.adresse):
        return True
    return bool(lien.adresse) and lien.adresse != lien.user.email


def _etat(lien):
    if lien is None or not _compte_du_lien_servi(lien):
        return INCONNU
    if lien.utilise_le is not None:
        return UTILISE
    change_le = lien.user.password_changed_at
    if lien.expire_le <= timezone.now() or _compte_change(lien) or (
            lien.nature != LienMotDePasse.INVITATION and en_attente(lien.user)) or (
            change_le is not None and change_le >= lien.cree_le):
        # Un mot de passe changé depuis (par la personne ou un gérant) ferme
        # aussi les liens partis avant lui.
        return EXPIRE
    return VALIDE


def etat_du_lien(jeton):
    """TR-17 — ``(état, identifiant, invitation ou non, longueur minimale du mot
    de passe)`` ; l'identifiant n'est rendu qu'au porteur d'un vrai lien, pour lui en renvoyer un sans rien
    retaper."""
    from .password_policy import longueur_minimale
    lien = LienMotDePasse.objects.select_related('user__company').filter(
        token_hash=_empreinte(jeton)).first()
    etat = _etat(lien)
    if etat == INCONNU:
        return etat, '', False, 0
    return (etat, lien.user.username,
            lien.nature == LienMotDePasse.INVITATION,
            longueur_minimale(lien.user.company, lien.user))


def choisir_mot_de_passe(jeton, nouveau, ip=None):
    """Pose le mot de passe choisi. Rend ``(état du lien, erreurs)`` : réussi
    quand l'état est ``valide`` et la liste vide. Un mot de passe refusé par
    la politique laisse le lien utilisable."""
    from .password_policy import lever_verrou, validate_new_password
    from .selectors import revoke_user_sessions

    with transaction.atomic():
        lien = LienMotDePasse.objects.select_for_update(of=('self',)).filter(
            token_hash=_empreinte(jeton)).first()
        if lien is not None:
            # Deux liens du même compte ouverts ensemble : l'un après l'autre.
            lien.user = CustomUser.objects.select_for_update(
                of=('self',)).get(pk=lien.user_id)
        etat = _etat(lien)
        if etat != VALIDE:
            return etat, []
        user = lien.user
        erreurs = validate_new_password(nouveau, user.company, user=user)
        if erreurs:
            return etat, erreurs
        maintenant = timezone.now()
        user.set_password(nouveau)
        user.must_change_password = False
        user.password_changed_at = maintenant
        user.save(update_fields=[
            'password', 'must_change_password', 'password_changed_at'])
        lien.utilise_le = maintenant
        lien.save(update_fields=['utilise_le'])
        revoke_user_sessions(user)
    lever_verrou(user, ip)
    if lien.nature == LienMotDePasse.INVITATION:
        tracer(user, user, 'Invitation acceptée', 'acceptée')
    else:
        _avertir(user)
        tracer(user, user, 'Mot de passe choisi par un lien', 'modifié',
               champ='mot_de_passe')
    return VALIDE, []


def _avertir(user):
    try:
        from apps.notifications.services import notify_security_change
        notify_security_change(user, 'Mot de passe modifié', (
            "Un nouveau mot de passe vient d'être choisi pour votre compte "
            "avec un lien reçu par courriel. Vos autres appareils sont "
            "déconnectés. Si ce n'est pas vous, prévenez tout de suite la "
            "personne qui gère votre entreprise."))
    except Exception:
        logger.exception('TR-15 : avertissement de changement non émis')
