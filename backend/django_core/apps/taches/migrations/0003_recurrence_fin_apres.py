"""PT-14 — « 5 fois » : une répétition qui s'arrête après N occurrences.

Strictement additive et réversible : une colonne vide (`NULL` = pas de nombre), aucune règle existante n'est modifiée.
"""
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('taches', '0002_tache_clos_par_erp'),
    ]

    operations = [
        migrations.AddField(
            model_name='reglerecurrence',
            name='fin_apres',
            field=models.PositiveSmallIntegerField(blank=True, null=True),
        ),
    ]
