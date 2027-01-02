"""NT-43 — chaque envoi garde, par canal, un état et un motif.

L'état vit sur la ligne (``Notification.envois``) ; le journal d'activité dit
la même chose pour les canaux que la personne a demandés.

NT-42 — un « à faire » qui devait sortir de l'application, que rien n'a porté
et que personne n'a vu dans la cloche, part par un autre canal. Vu, il ne part
pas une seconde fois ; un canal que la personne a coupé reste coupé. Une
information et un compte du portail n'ont pas de relais : seul le canal qui a
échoué est retenté.

Une ligne naît avec ``envois`` vide (``{}``) : son envoi est dû. Il est réservé
d'un seul geste avant de partir, donc deux passages ne l'envoient jamais deux
fois, et un envoi dont le serveur s'est arrêté en route se reconnaît. Une ligne
d'avant cette règle porte ``None`` : rien n'est repris pour elle.
"""
import datetime
import logging

from django.db.models import Q
from django.utils import timezone

from authentication.selectors import active_companies, peut_se_connecter

from . import services
from .droits import compte_dans, peut_voir
from .gabarit import PUSH_TEXTE
from .heures import SONNENT_A_L_OUVERTURE
from .liens import lien_a_ouvrir
from .models import (
    Notification, NotificationPreference, PushSubscription)
from .severity import ACTION_EVENT_TYPES
from .silence import adresse_push_connue
from .types_evenements import EventType

logger = logging.getLogger(__name__)

PARTI, ECHEC, NON_ENVOYE = 'parti', 'echec', 'non_envoye'
COUPE = 'coupé dans les réglages'
PAR_L_EMETTEUR = 'e-mail envoyé par ailleurs'
TELEPHONE = 'le téléphone a reçu l’alerte'
DEJA_SONNE = 'déjà annoncé par une autre ligne du même prospect'
#: F4 — l'envoi « 3 devis à relancer » nomme aussi cette ligne.
EN_GROUPE = 'annoncé avec d’autres lignes, en un seul envoi'
RIEN_A_FAIRE = 'rien à faire ce jour-là'
#: Le message a pu partir : ce canal-là n'est pas retenté.
INTERROMPU = 'envoi interrompu, résultat inconnu'

#: Le temps laissé à la personne pour voir la ligne dans la cloche.
DELAI_RELAIS = datetime.timedelta(minutes=15)
#: Au-delà (un week-end férié compris), la ligne n'est plus relayée.
RELAIS_MAX = datetime.timedelta(days=4)
#: F8 — un prospect attend la réouverture, congés d'été compris.
FERMETURE_MAX = datetime.timedelta(days=60)
#: L'attente après chaque reprise ratée ; la dernière est définitive.
PAUSES = (datetime.timedelta(hours=1), datetime.timedelta(hours=4))
ESSAIS_MAX = len(PAUSES) + 1
#: Le compte de la personne : la reprise n'attend pas l'ouverture des bureaux.
A_TOUTE_HEURE = frozenset({
    EventType.SECURITY_ALERT, EventType.SECURITY_CHANGE})


def empechement(user, canal):
    """Ce qui empêche ``canal`` de joindre ``user``, ou ``''``."""
    if canal == 'email':
        if not (user.email or '').strip():
            return 'aucune adresse e-mail'
        return '' if services._is_email_configured() else 'canal non configuré'
    if canal == 'push':
        if not services._is_webpush_configured():
            return 'canal non configuré'
        return '' if any(map(adresse_push_connue, PushSubscription.objects.filter(
            user=user).values_list('endpoint', flat=True))) \
            else 'aucun appareil activé'
    return 'canal non configuré'


def etat(user, canal, parti):
    """``(état, motif)`` d'un envoi qui vient d'être tenté ; ``None`` : il a
    pu partir, sans réponse."""
    if parti:
        return PARTI, ''
    if parti is None:
        return ECHEC, INTERROMPU
    motif = empechement(user, canal)
    return (NON_ENVOYE, motif) if motif else (
        ECHEC, 'refusé par le service d\'envoi')


def statut_du_journal(etat_, motif):
    return {PARTI: 'envoyé', ECHEC: 'échec'}.get(
        etat_, f'non envoyé : {motif}')


def noter(ligne, **canaux):
    """``noter(ligne, push=(PARTI, ''))`` ; sans ligne (cloche coupée), seul le
    journal garde la trace."""
    if ligne is None:
        return
    le = timezone.now().isoformat()
    envois = {**(ligne.envois or {}), **{
        canal: {'etat': etat_, 'motif': motif, 'le': le}
        for canal, (etat_, motif) in canaux.items()}}
    Notification.objects.filter(pk=ligne.pk).update(envois=envois)
    ligne.envois = envois


def reserver(ligne, canaux):
    """Prend l'envoi dû de ``ligne`` ; faux s'il est déjà pris ou parti."""
    if ligne is None:
        return True
    pris = {c: {'etat': ECHEC, 'motif': INTERROMPU,
                'le': timezone.now().isoformat()} for c in canaux}
    return not canaux or bool(Notification.objects.filter(
        pk=ligne.pk, envois={}).update(envois=pris))


def reprise_masquee(resultats, essais=0):
    """Cloche coupée et aucun canal n'a porté la notification : les colonnes
    de la ligne masquée qui en garde la reprise ; ``None`` s'il n'y en a pas
    à prévoir."""
    etats = [v[0] for v in resultats.values()]
    if (PARTI in etats or ECHEC not in etats or essais >= len(PAUSES)
            or any(v[1] == INTERROMPU for v in resultats.values())):
        return None
    maintenant = timezone.now()
    return {
        'programmee_pour': maintenant + PAUSES[essais],
        'envois': {'relais': {
            'etat': ECHEC, 'motif': '', 'essais': essais + 1,
            'le': maintenant.isoformat()}}}


def _coupes(ligne):
    """Les canaux que la personne a elle-même coupés pour ce type."""
    choix = NotificationPreference.objects.filter(
        user=ligne.recipient, event_type=ligne.event_type).first()
    return {c for c in ('push', 'email') if choix and not getattr(choix, c)}


def _sans_email(ligne, ensemble=None):
    """Un envoi groupé garde son e-mail si une seule ligne en a besoin."""
    if ensemble is None:
        from . import groupe
        ensemble = groupe.ratees_ensemble(ligne)
    return all(une.sans_email for une in ensemble or [ligne])


def _canaux_a_reprendre(ligne, sans_email):
    """Par quoi retenter ``ligne``, dans l'ordre ; rien si un canal l'a portée.
    L'e-mail parti avant un report ne porte pas le retour de la ligne."""
    etats = {c: v for c, v in ligne.envois.items() if c in ('push', 'email')}
    if any(v['etat'] == PARTI and not (
            ligne.reportee_le and v['motif'] == PAR_L_EMETTEUR)
           for v in etats.values()):
        return []
    user = ligne.recipient
    if (ligne.event_type in ACTION_EVENT_TYPES
            and user.portee == user.PORTEE_INTERNE
            and any(v['motif'] not in (COUPE, EN_GROUPE)
                    for v in etats.values())):
        coupes = _coupes(ligne) | ({'email'} if sans_email else set())
        voulus = [c for c in ('push', 'email') if c not in coupes]
    else:
        voulus = [c for c, v in etats.items() if v['etat'] == ECHEC]
    return [c for c in voulus
            if etats.get(c, {}).get('motif') != INTERROMPU
            and not empechement(user, c)]


def _essais(ligne, maintenant):
    """Les reprises déjà faites, ou ``None`` s'il n'est pas temps d'une autre."""
    relais = ligne.envois.get('relais')
    if relais is None:
        return 0
    faits = relais.get('essais', ESSAIS_MAX)
    if relais['etat'] == PARTI or faits >= ESSAIS_MAX:
        return None
    dernier = datetime.datetime.fromisoformat(relais['le'])
    return faits if maintenant - dernier >= PAUSES[faits - 1] else None


def _sonne_le(ligne):
    """D'où compter ``RELAIS_MAX`` : l'arrivée, ou pour un prospect qui a
    attendu l'ouverture (F8) l'heure de son envoi."""
    if ligne.event_type not in SONNENT_A_L_OUVERTURE:
        return ligne.created_at
    return max([ligne.created_at, *(
        datetime.datetime.fromisoformat(v['le'])
        for c, v in ligne.envois.items() if c in ('push', 'email'))])


def prochaine_reprise(ligne):
    """``{'le', 'canaux', 'essai', 'sur'}`` de la prochaine reprise de
    ``ligne``, ou ``None`` : vue, portée par un canal, ou abandonnée. Elle
    attend encore les heures de la personne."""
    if (not ligne.envois or ligne.read or ligne.vue_le or ligne.terminee_le
            or ligne.programmee_pour or ligne.archived):
        return None
    relais = ligne.envois.get('relais') or {}
    faits = relais.get('essais', 0)
    if relais.get('etat') == PARTI or faits >= ESSAIS_MAX:
        return None
    le = ligne.created_at + DELAI_RELAIS if not faits else (
        datetime.datetime.fromisoformat(relais['le']) + PAUSES[faits - 1])
    canaux = [] if le > _sonne_le(ligne) + RELAIS_MAX \
        else _canaux_a_reprendre(ligne, _sans_email(ligne))
    return {'le': le, 'canaux': canaux, 'essai': faits + 1,
            'sur': ESSAIS_MAX} if canaux else None


def _reprendre(ligne, maintenant):
    """Une reprise de ``ligne`` ; vrai si un canal l'a portée."""
    from . import groupe
    user = compte_dans(ligne.recipient, ligne.company)
    essais = _essais(ligne, maintenant)
    if essais is None:
        return False
    ensemble = groupe.ratees_ensemble(ligne)
    canaux = _canaux_a_reprendre(ligne, _sans_email(ligne, ensemble))
    if not canaux:
        return False
    relais = {'etat': ECHEC, 'motif': INTERROMPU,
              'le': maintenant.isoformat(), 'essais': essais + 1}
    pris = {**ligne.envois, 'relais': relais}
    lignes = Notification.objects.filter(
        pk__in=[une.pk for une in ensemble] or [ligne.pk])
    if not lignes.filter(envois=ligne.envois, read=False,
                         vue_le__isnull=True).update(envois=pris):
        return False
    titre, texte, lien = groupe.message(ensemble) if ensemble else (
        ligne.title, ligne.body, ligne.link)
    discret = (titre, PUSH_TEXTE) if ensemble else None
    for canal in canaux:
        resultat = etat(user, canal, services.envoyer_par(
            canal, user, ligne.event_type, titre, texte,
            lien_a_ouvrir(user, ligne.event_type, lien) or None, ligne,
            discret=discret))
        relais = {**relais, 'etat': resultat[0], 'motif': resultat[1]}
        pris = {**pris, 'relais': relais, canal: {
            'etat': resultat[0], 'motif': resultat[1],
            'le': maintenant.isoformat()}}
        lignes.update(envois=pris)
        services._audit_notify(
            user, ligne.company, ligne.event_type, channel=canal,
            ok=resultat[0] == PARTI, instance=ligne,
            statut=statut_du_journal(*resultat))
        if resultat[0] == PARTI:
            return True
    return False


def _envoyer_le_du(ligne):
    """L'envoi prévu n'a jamais eu lieu (serveur arrêté, file perdue)."""
    from . import groupe, regroupement
    if groupe.cle(ligne) or regroupement.est_retouche(
            ligne.event_type, ligne.title, ligne.dossier):
        return regroupement.envoyer(ligne.pk, ligne.created_at.isoformat())
    user = compte_dans(ligne.recipient, ligne.company)
    services._diffuser_hors_app(
        user, ligne.company, ligne.event_type, ligne.title, ligne.body,
        ligne.link or None, services.canaux_de(user, ligne.event_type),
        instance=ligne, skip_email=ligne.sans_email)
    return True


def _a_reprendre(maintenant):
    """Les lignes que personne n'a vues et qu'aucun envoi n'a portées.

    F8 — un prospect arrivé portes closes n'attend pas le quart d'heure : il
    sonne dès l'ouverture, même s'il est arrivé juste avant."""
    from . import regroupement
    prospect = Q(event_type__in=SONNENT_A_L_OUVERTURE)
    recent = maintenant - RELAIS_MAX
    return Notification.objects.select_related(
        'recipient', 'company').filter(
        Q(event_type__in=ACTION_EVENT_TYPES, recipient__portee='interne')
        | Q(envois={}) | Q(envois__push__etat=ECHEC)
        | Q(envois__email__etat=ECHEC),
        Q(created_at__gte=recent) | prospect & (
            Q(envois={}) | Q(envois__push__le__gte=recent.isoformat())
            | Q(envois__email__le__gte=recent.isoformat())),
        Q(created_at__lte=maintenant - DELAI_RELAIS) | prospect & Q(
            envois={}, created_at__lte=maintenant - regroupement.ATTENTE),
        company__in=active_companies(), envois__isnull=False,
        created_at__gte=maintenant - FERMETURE_MAX,
        read=False, vue_le__isnull=True, terminee_le__isnull=True,
        programmee_pour__isnull=True, archived=False).order_by('pk')


def relayer(maintenant=None):
    """NT-42 — balayage ; rend le nombre de lignes relayées."""
    from .heures import fenetre_de
    maintenant = maintenant or timezone.now()
    relayees, ouvertes = 0, {}
    for ligne in _a_reprendre(maintenant):
        if not peut_se_connecter(ligne.recipient):
            continue
        if ligne.event_type not in A_TOUTE_HEURE:
            # Un week-end, chaque passage relit toutes les lignes en attente :
            # la fenêtre se calcule une fois par personne.
            cle = (ligne.recipient_id, ligne.company_id)
            if cle not in ouvertes:
                ouvertes[cle] = fenetre_de(
                    ligne.recipient, ligne.company, maintenant).ouverte
            if not ouvertes[cle] or (
                    ligne.created_at > maintenant - DELAI_RELAIS
                    and fenetre_de(ligne.recipient, ligne.company,
                                   ligne.created_at).ouverte):
                continue
        if not peut_voir(compte_dans(ligne.recipient, ligne.company),
                         ligne.event_type, ligne.link):
            continue  # le droit a été retiré depuis
        try:
            relayees += bool(
                _reprendre(ligne, maintenant) if ligne.envois
                else _envoyer_le_du(ligne))
        except Exception:  # noqa: BLE001 — une ligne n'arrête pas les autres (D-ENF22-BLE001)
            logger.warning('reprise de l\'envoi %s échouée', ligne.pk,
                           exc_info=True)
    return relayees


def essayer(user, canal, endpoint=''):
    """« M'envoyer un essai » : ``(état, motif)`` de cet envoi-là. Un push ne
    vise que l'appareil d'où part la demande."""
    titre = 'Essai de notification'
    texte = 'Cet essai est arrivé : vous serez prévenu ici.'
    if canal == 'email':
        return etat(user, canal, services._dispatch_email(user, titre, texte))
    if not services.appareil_connu(user, endpoint):
        return NON_ENVOYE, 'cet appareil n\'est pas activé'
    return etat(user, canal, services._dispatch_webpush(
        user, titre, texte, link='/parametres/notifications', essai=endpoint))
