"""NT-40 — les heures où chacun veut être prévenu.

Par défaut celles de la société. Une personne peut les resserrer, jamais
sonner hors des heures de travail (décision fondateur du 25/09/2026) : ses
heures s'ajoutent à la fenêtre de la société (jours ouvrés, fériés, Ramadan).
"""
import datetime

from django.conf import settings
from django.utils import timezone

from . import selectors
from .models import HeuresNotification
from .selectors import (
    _CASABLANCA, CANAL_NOTIFICATIONS, REPLI_FERMETURE, REPLI_OUVERTURE,
    FenetreNotifications)
from .types_evenements import EventType

_MAX_ESSAIS = 15
#: F8 (fondateur, 02/01/2027, à la place de sa décision du 04/10/2026) — un
#: prospect du soir ou du week-end est tout de suite dans la cloche ; le
#: téléphone et l'e-mail attendent l'ouverture, même si la liste des
#: exceptions de la société le nomme encore. Un client qui demande un rappel
#: sonne toujours à toute heure.
SONNENT_A_L_OUVERTURE = frozenset({
    EventType.LEAD_NEW, EventType.LEAD_ASSIGNED})
#: Ce que la personne lit pour chaque type de
#: ``NOTIFICATIONS_TOUJOURS_IMMEDIATES`` ; les autres se lisent à leur libellé.
_EN_CLAIR = {
    'lead_callback_requested': 'un client qui demande un rappel',
    'taches_rappel': 'vos rappels de tâches',
}


def heures_de(user):
    """``(debut, fin)`` choisies par ``user``, ou ``None``."""
    return HeuresNotification.objects.filter(user=user).values_list(
        'debut', 'fin').first() if user is not None else None


def heures_de_la_societe(company):
    """``(debut, fin)`` du prochain jour ouvré."""
    from apps.crm import horaires
    jour = horaires.prochain_jour_ouvre(timezone.localdate(), company)
    fenetre = horaires.fenetre_du_jour(jour, company, canal=CANAL_NOTIFICATIONS)
    return fenetre[:2] if fenetre else (REPLI_OUVERTURE, REPLI_FERMETURE)


def fenetre_de(user, company, maintenant):
    """La fenêtre de ``user`` : ouverte quand la société l'est ET que l'heure
    est dans les siennes. Si les deux ne se croisent jamais (ses heures de
    l'après-midi pendant le Ramadan), celle de la société."""
    societe = selectors.fenetre_notifications(company, maintenant)
    heures = heures_de(user)
    if heures is None:
        return societe
    debut, fin = heures
    instant = maintenant
    for _ in range(_MAX_ESSAIS):
        instant = selectors.fenetre_notifications(
            company, instant).prochaine_ouverture
        ici = instant.astimezone(_CASABLANCA)
        if ici.time() < debut:
            instant = datetime.datetime.combine(
                ici.date(), debut, tzinfo=_CASABLANCA)
        elif ici.time() >= fin:
            instant = datetime.datetime.combine(
                ici.date() + datetime.timedelta(days=1), datetime.time(),
                tzinfo=_CASABLANCA)
        else:
            return FenetreNotifications(instant == maintenant, instant)
    return societe


def a_toute_heure(user):
    """Ce qui sonne même pendant les heures calmes de ``user`` : la sécurité,
    et parmi les exceptions de la société les types que son rôle reçoit."""
    from .droits import peut_voir
    types = [t for t in getattr(
        settings, 'NOTIFICATIONS_TOUJOURS_IMMEDIATES', ()) or ()
        if t in EventType.values and t not in SONNENT_A_L_OUVERTURE
        and peut_voir(user, t)]
    return ['une alerte de sécurité'] + [
        _EN_CLAIR.get(t) or f'« {EventType(t).label} »' for t in types]


def lire(user, company):
    """Ce que montre « Mes notifications »."""
    societe = heures_de_la_societe(company)
    siennes = heures_de(user)
    debut, fin = siennes or societe
    return {'debut': debut, 'fin': fin, 'personnelles': siennes is not None,
            'societe_debut': societe[0], 'societe_fin': societe[1],
            'a_toute_heure': a_toute_heure(user)}


def regler(user, company, debut=None, fin=None):
    """Enregistre les heures de ``user`` ; sans heures, reprend celles de la
    société. Rend un message si elles ne tiennent pas dans sa journée."""
    if debut is None or fin is None:
        HeuresNotification.objects.filter(user=user).delete()
        return ''
    ouvre, ferme = heures_de_la_societe(company)
    if not ouvre <= debut < fin <= ferme:
        return (f'Choisissez des heures entre {ouvre:%H:%M} et {ferme:%H:%M}, '
                'la fin après le début.')
    HeuresNotification.objects.update_or_create(
        user=user, defaults={'company': company, 'debut': debut, 'fin': fin})
    return ''
