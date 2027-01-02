"""« Celle-ci seulement » pour l'heure d'une tâche répétée : l'heure que gardent les suivantes.

Strictement additive et réversible : une colonne vide (`NULL` = la règle d'avant), aucune règle existante n'est modifiée.
"""
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('taches', '0003_recurrence_fin_apres'),
    ]

    operations = [
        migrations.AddField(
            model_name='reglerecurrence',
            name='heure_serie',
            field=models.CharField(blank=True, max_length=5, null=True),
        ),
    ]
