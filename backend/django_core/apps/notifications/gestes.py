"""NT-20 — les gestes d'une personne sur SES lignes : terminer, rouvrir, reporter.

Une ligne terminée quitte la cloche sans être supprimée. Une ligne reportée
emprunte la remise différée (``programmee_pour``) : elle n'existe plus nulle
part jusqu'à l'heure dite, puis le balayage la livre comme neuve.
"""
from __future__ import annotations

import datetime

from django.utils import timezone

from .conservation import RETENTION
from .selectors import _CASABLANCA, fenetre_notifications
from .severity import ACTION_EVENT_TYPES

PLUS_TARD, DEMAIN, SEMAINE = 'plus_tard', 'demain', 'semaine'
CHOIX_REPORT = [PLUS_TARD, DEMAIN, SEMAINE]
_APRES_MIDI = datetime.time(14, 0)


def _a(jour, heure):
    return datetime.datetime.combine(jour, heure, tzinfo=_CASABLANCA)


def _ouverture(company, jour):
    """L'ouverture de la société ce jour-là, ou le premier jour ouvré après."""
    debut = _a(jour, datetime.time(0, 0))
    return fenetre_notifications(
        company, debut).prochaine_ouverture.astimezone(_CASABLANCA)


def choix_de_report(company, maintenant=None):
    """Les reports offerts maintenant : ``[(clé, libellé, instant)]``.

    « Plus tard aujourd'hui » vaut 14 h, ou deux heures pleines plus loin une
    fois l'après-midi venu ; il disparaît quand la société ferme avant."""
    ici = (maintenant or timezone.now()).astimezone(_CASABLANCA)
    jour = ici.date()
    offerts = []
    tard = _a(jour, _APRES_MIDI)
    if tard <= ici + datetime.timedelta(minutes=30):
        tard = (ici + datetime.timedelta(hours=2, minutes=59)).replace(
            minute=0, second=0, microsecond=0)
    if tard.date() == jour and fenetre_notifications(company, tard).ouverte:
        offerts.append((PLUS_TARD, "Plus tard aujourd'hui", tard))
    lendemain = jour + datetime.timedelta(days=1)
    demain = _ouverture(company, lendemain)
    offerts.append((
        DEMAIN, 'Demain' if demain.date() == lendemain
        else 'Prochain jour ouvré', demain))
    lundi = jour + datetime.timedelta(days=7 - jour.weekday())
    semaine = _ouverture(company, lundi)
    if semaine > demain:
        offerts.append((SEMAINE, 'La semaine prochaine', semaine))
    return offerts


def terminer(lignes, maintenant=None):
    """Classe ``lignes`` (un queryset déjà borné à la personne)."""
    maintenant = maintenant or timezone.now()
    lignes.filter(read=False).update(read=True, read_at=maintenant)
    return lignes.filter(terminee_le__isnull=True).update(
        terminee_le=maintenant)


def rouvrir(notif):
    """Annule « Terminé » ou « Reporter » : la ligne revient tout de suite.

    K1 — une information de plus de 60 jours repart d'aujourd'hui, comme une
    ligne qui revient d'un report : sinon elle ne s'afficherait nulle part et
    la nuit suivante la supprimerait."""
    maintenant = timezone.now()
    if notif.event_type not in ACTION_EVENT_TYPES \
            and notif.created_at < maintenant - RETENTION:
        notif.created_at = maintenant
    if notif.reportee_le:
        notif.programmee_pour = notif.reportee_le = None
    notif.terminee_le = None
    notif.save(update_fields=[
        'programmee_pour', 'reportee_le', 'terminee_le', 'created_at'])


def reporter(notif, choix, maintenant=None):
    """Reporte ``notif`` ; rend l'instant du retour, ou ``None`` si ce choix
    n'est pas offert maintenant."""
    quand = {c: q for c, _l, q in choix_de_report(
        notif.company, maintenant)}.get(choix)
    if quand is None:
        return None
    notif.programmee_pour = quand
    notif.read, notif.read_at, notif.vue_le = False, None, None
    notif.terminee_le = notif.retenue_le = None
    notif.reportee_le = maintenant or timezone.now()
    # Le retour sonne en cloche et en push ; l'e-mail est déjà parti.
    notif.sans_email = True
    notif.au_resume = False  # sinon le résumé la reprendrait, lue
    notif.save(update_fields=[
        'programmee_pour', 'read', 'read_at', 'vue_le', 'terminee_le',
        'retenue_le', 'reportee_le', 'sans_email', 'au_resume'])
    return quand
