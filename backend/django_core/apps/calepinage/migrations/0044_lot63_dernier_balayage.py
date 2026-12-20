"""Lot 63 (R27-8) — le dernier balayage « Optimiser » rangé sur le calepinage.

Additive et réversible : une colonne JSON neuve, ``NULL`` (jamais balayé) pour
tout l'existant.
"""
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('calepinage', '0043_acal1333_dernier_verdict'),
    ]

    operations = [
        migrations.AddField(
            model_name='calepinage',
            name='dernier_balayage',
            field=models.JSONField(
                blank=True, null=True,
                verbose_name='Dernier balayage « Optimiser »'),
        ),
    ]
