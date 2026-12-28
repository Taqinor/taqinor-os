"""ACAL2173 — le verdict rendu sur la simulation, rangé pour que la liste le lise.

Additive et réversible : une colonne JSON neuve, ``NULL`` (jamais jugée) pour tout
l'existant. ``manage.py juger_simulations_rangees`` juge les simulations d'avant.
"""
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('calepinage', '0046_acal2152_textes_sans_insistance'),
    ]

    operations = [
        migrations.AddField(
            model_name='calepinage',
            name='jugement_simulation',
            field=models.JSONField(
                blank=True, null=True,
                verbose_name='Dernier verdict sur la simulation'),
        ),
    ]
