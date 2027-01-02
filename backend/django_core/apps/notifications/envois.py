"""NT-43 — chaque envoi garde, par canal, un état et un motif.

L'état vit sur la ligne (``Notification.envois``) ; le journal d'activité dit
la même chose pour les canaux que la personne a demandés.

NT-42 — un « à faire » qui devait sortir de l'application, que rien n'a porté
et que personne n'a vu dans la cloche, part par un autre canal. Vu, il ne part
pas une seconde fois ; un canal que la personne a coupé reste coupé. Les
comptes du portail n'ont pas de relais.
"""
import datetime
import logging

from django.utils import timezone

from authentication.selectors import active_companies

from . import services
from .models import (
    Notification, NotificationPreference, PushSubscription)
from .severity import ACTION_EVENT_TYPES

logger = logging.getLogger(__name__)

PARTI, ECHEC, NON_ENVOYE = 'parti', 'echec', 'non_envoye'
COUPE = 'coupé dans les réglages'
PAR_L_EMETTEUR = 'e-mail envoyé par ailleurs'

#: Le temps laissé à la personne pour voir la ligne dans la cloche.
DELAI_RELAIS = datetime.timedelta(minutes=15)
#: Au-delà (un week-end férié compris), la ligne n'est plus relayée.
RELAIS_MAX = datetime.timedelta(days=4)


def empechement(user, canal):
    """Ce qui empêche ``canal`` de joindre ``user``, ou ``''``."""
    if canal == 'email':
        if not (user.email or '').strip():
            return 'aucune adresse e-mail'
        return '' if services._is_email_configured() else 'canal non configuré'
    if canal == 'push':
        if not services._is_webpush_configured():
            return 'canal non configuré'
        return '' if PushSubscription.objects.filter(user=user).exists() \
            else 'aucun appareil activé'
    return 'canal non configuré'


def etat(user, canal, parti):
    """``(état, motif)`` d'un envoi qui vient d'être tenté."""
    if parti:
        return PARTI, ''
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


def _coupes(ligne):
    """Les canaux que la personne a elle-même coupés pour ce type."""
    choix = NotificationPreference.objects.filter(
        user=ligne.recipient, event_type=ligne.event_type).first()
    return {c for c in ('push', 'email') if choix and not getattr(choix, c)}


def _a_relayer(ligne):
    """Aucun canal n'a porté la ligne, et l'un d'eux aurait dû."""
    etats = [v for c, v in ligne.envois.items() if c in ('push', 'email')]
    return (all(v['etat'] != PARTI for v in etats)
            and any(v['motif'] != COUPE for v in etats))


def relayer(maintenant=None):
    """NT-42 — balayage ; rend le nombre de lignes relayées."""
    from .heures import fenetre_de
    maintenant = maintenant or timezone.now()
    lignes = Notification.objects.select_related(
        'recipient', 'company').filter(
        company__in=active_companies(),
        event_type__in=ACTION_EVENT_TYPES, envois__isnull=False,
        envois__relais__isnull=True, recipient__is_active=True,
        recipient__portee='interne',
        created_at__gte=maintenant - RELAIS_MAX,
        created_at__lte=maintenant - DELAI_RELAIS,
        read=False, vue_le__isnull=True, terminee_le__isnull=True,
        programmee_pour__isnull=True, archived=False)
    relayees = 0
    for ligne in lignes:
        user = ligne.recipient
        if not _a_relayer(ligne) or not fenetre_de(
                user, ligne.company, maintenant).ouverte:
            continue
        coupes = _coupes(ligne)
        for canal in ('push', 'email'):
            if canal in coupes or empechement(user, canal):
                continue
            resultat = etat(user, canal, services.envoyer_par(
                canal, user, ligne.event_type, ligne.title, ligne.body,
                ligne.link, ligne))
            noter(ligne, **{canal: resultat, 'relais': resultat})
            services._audit_notify(
                user, ligne.company, ligne.event_type, channel=canal,
                ok=resultat[0] == PARTI, instance=ligne,
                statut=statut_du_journal(*resultat))
            if resultat[0] == PARTI:
                relayees += 1
                break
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
