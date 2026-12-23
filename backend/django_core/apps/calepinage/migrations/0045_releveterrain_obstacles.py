"""Lot 69 — les obstacles relevés sur le toit.

Additive et réversible : une colonne JSON neuve, liste vide pour tout
l'existant.
"""
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('calepinage', '0044_lot63_dernier_balayage'),
    ]

    operations = [
        migrations.AddField(
            model_name='releveterrain',
            name='obstacles',
            field=models.JSONField(
                blank=True, default=list,
                verbose_name='Obstacles relevés'),
        ),
    ]
