"""PT-12 (D-PP-23) — « Prochaine nouvelle le … » sur la page du client.

Une date n'est dite que si une PERSONNE du bureau l'a saisie, et c'est elle qui
est rappelée ce jour-là. La date EST l'échéance de sa tâche
(``records.Activity``, visible dans ses tâches) : tâche cochée, supprimée ou
date passée, la ligne disparaît de la page ; tâche reportée, la page suit. Aucun
message ne part vers le client.
"""
import logging
from datetime import timedelta

from django.contrib.contenttypes.models import ContentType
from django.db import transaction
from django.utils import timezone

from core.dates import aujourd_hui_local

from .models import Installation

logger = logging.getLogger(__name__)

RESUME_TACHE = 'Donner une nouvelle au client'
NOTE_TACHE = ("Sur sa page de suivi, le client lit que vous lui donnez une nouvelle ce jour-là : "
              "appelez-le ou écrivez-lui, puis cochez cette tâche.")
#: Au-delà, ce n'est plus une nouvelle attendue.
JOURS_MAX = 60


def _taches(installation):
    from apps.records.models import Activity
    return Activity.objects.filter(
        company=installation.company, object_id=installation.pk,
        content_type=ContentType.objects.get_for_model(Installation),
        summary=RESUME_TACHE, done=False, assigned_to__isnull=False).order_by('-id')


def _tache_a_venir(installation):
    return (_taches(installation).filter(due_date__gte=aujourd_hui_local())
            .select_related('assigned_to').first())


def date_au_client(installation):
    """La date dite au client (``date``), ou ``None``."""
    tache = None if installation.annule else _tache_a_venir(installation)
    return tache.due_date if tache else None


def pour_le_bureau(installation, peut_fixer):
    tache = _tache_a_venir(installation)
    par = tache.assigned_to if tache else None
    return {'date': tache.due_date if tache else None,
            'par': (par.get_full_name() or par.username) if par else None,
            'peut_fixer': bool(peut_fixer)}


def refus_de_date(date):
    jour = aujourd_hui_local()
    if date <= jour:
        return 'Choisissez un jour à venir.'
    if date > jour + timedelta(days=JOURS_MAX):
        return f'Choisissez un jour dans les {JOURS_MAX} prochains jours.'
    return None


def fixer(installation, date, par):
    """La personne ``par`` promet une nouvelle le ``date`` (``None`` : plus de
    date dite). Une seule promesse vivante par chantier."""
    from apps.records.models import Activity

    from .activity import log_note
    with transaction.atomic():
        Installation.objects.select_for_update().filter(pk=installation.pk).values('pk').first()
        ouverte = _tache_a_venir(installation)
        if ouverte and ouverte.due_date == date and ouverte.assigned_to_id == par.pk:
            return
        retirees = _taches(installation).update(done=True, done_at=timezone.now())
        if date is not None:
            Activity.objects.create(
                company=installation.company, object_id=installation.pk,
                content_type=ContentType.objects.get_for_model(Installation),
                summary=RESUME_TACHE, note=NOTE_TACHE, due_date=date,
                assigned_to=par, created_by=par)
            log_note(installation, par, f'Prochaine nouvelle annoncée au client pour le {date:%d/%m/%Y}.')
        elif retirees:
            log_note(installation, par, 'La date de la prochaine nouvelle est retirée de la page du client.')


def rappeler(company, jour):
    """Le matin dit, une notification à qui a promis la nouvelle (une seule par
    chantier et par jour, même si la tâche planifiée repasse)."""
    from apps.notifications.models import Notification
    from apps.notifications.services import notify
    from apps.notifications.types_evenements import EventType
    from apps.records.models import Activity
    taches = Activity.objects.filter(
        company=company, content_type=ContentType.objects.get_for_model(Installation),
        summary=RESUME_TACHE, done=False, due_date=jour,
        assigned_to__is_active=True).select_related('assigned_to')
    chantiers = {c.pk: c for c in Installation.objects.filter(
        company=company, annule=False, pk__in=[t.object_id for t in taches])}
    rappels = 0
    for tache in taches:
        chantier = chantiers.get(tache.object_id)
        if chantier is None:
            continue
        titre = f'{RESUME_TACHE} aujourd\'hui ({jour:%d/%m/%Y}) — {chantier.reference}'
        if Notification.objects.filter(recipient=tache.assigned_to, title=titre).exists():
            continue
        notify(tache.assigned_to, EventType.CHANTIER_DUE, titre, body=tache.note,
               link=f'/chantiers?id={chantier.pk}', company=company)
        rappels += 1
    return rappels
