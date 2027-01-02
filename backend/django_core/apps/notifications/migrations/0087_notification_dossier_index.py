"""NT-22 — l'index des lignes ouvertes d'un dossier, posé sans bloquer les
écritures (hors de 0085, qui ajoute la colonne)."""
from django.db import models

from core.migrations_utils import concurrent_index_migration

Migration = concurrent_index_migration(
    'notifications',
    dependencies=[('notifications', '0086_notification_regroupement')],
    model_name='notification',
    fields=['company', 'dossier'],
    index_name='notif_dossier_ouvert_idx',
    condition=models.Q(terminee_le__isnull=True) & ~models.Q(dossier=''),
)
