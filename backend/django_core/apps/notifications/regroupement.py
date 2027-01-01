"""NT-24 — ce qui se répète tient en UNE ligne, qui se met à jour.

Le client ouvre cinq fois son devis en une heure : une ligne qui compte
« ×5 » avec la dernière heure, et un seul push. Une ligne encore retenue par la
nuit absorbe toutes les répétitions de la nuit.
"""
from __future__ import annotations

import datetime

from django.db import transaction
from django.utils import timezone

from .models import Notification
from .types_evenements import EventType

FENETRE = datetime.timedelta(hours=1)
#: Les types dont chaque émission répète la précédente du même dossier.
REPETITIFS = frozenset({EventType.DEVIS_OPENED})


def regrouper(ligne, maintenant=None):
    """Met à jour la ligne déjà reçue dont ``ligne`` (les colonnes d'une
    notification à écrire) est la répétition, et la rend ; sinon ``None``."""
    if ligne['event_type'] not in REPETITIFS or not ligne['dossier']:
        return None
    maintenant = maintenant or timezone.now()
    with transaction.atomic():
        deja = Notification.objects.select_for_update().filter(
            recipient=ligne['recipient'], company=ligne['company'],
            event_type=ligne['event_type'], dossier=ligne['dossier'],
            terminee_le__isnull=True).order_by('-created_at', '-id').first()
        if deja is None:
            return None
        premiere = deja.premiere_le or deja.created_at
        if (deja.programmee_pour is None
                and maintenant - premiere > FENETRE):
            return None
        for champ in ('title', 'body', 'link', 'objet', 'phrase'):
            setattr(deja, champ, ligne[champ])
        deja.auteur_id = ligne['auteur_id']
        deja.occurrences += 1
        deja.premiere_le = premiere
        deja.created_at = maintenant
        deja.read, deja.read_at = False, None
        deja.save()
        return deja
