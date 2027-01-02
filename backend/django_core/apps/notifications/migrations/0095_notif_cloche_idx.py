"""Index PARTIEL des lignes que la cloche lit, posé EN CONCURRENT.

Le compteur des non-lues passait par toutes les non-lues de la personne,
archivées comprises : 40 000 lignes relues pour 300 utiles sur la base de
mesure. ``notifications_notification`` est écrite à chaque ``notify()`` : même
opération bornée que la migration 0066, qui ne bloque pas les écritures.
"""
from django.db import migrations, models

from core.migrations_utils import _AddIndexConcurrentlyBorne


class Migration(migrations.Migration):

    # CREATE INDEX CONCURRENTLY est interdit dans une transaction.
    atomic = False

    dependencies = [
        ('notifications', '0094_libelles_types'),
    ]

    operations = [
        _AddIndexConcurrentlyBorne(
            model_name='notification',
            index=models.Index(
                condition=models.Q(
                    ('archived', False), ('terminee_le__isnull', True)),
                fields=['recipient', 'read', 'created_at'],
                name='notif_cloche_idx'),
        ),
    ]
