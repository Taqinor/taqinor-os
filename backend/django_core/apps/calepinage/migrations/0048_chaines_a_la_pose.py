"""D-ACAL-414 (suite, fondateur, 28/12/2026 : « Aligner l'automatique ») — la règle de composition des chaînes.

Additive et réversible : une colonne neuve, ``NULL`` pour tout l'existant (il garde ses chaînes), ``True`` pour un
calepinage créé ensuite. La colonne se crée SANS valeur, le défaut vient après : aucune ligne d'avant n'est marquée.
"""
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('calepinage', '0047_acal2173_jugement_simulation'),
    ]

    operations = [
        migrations.AddField(
            model_name='calepinage',
            name='chaines_a_la_pose',
            field=models.BooleanField(
                blank=True, null=True, verbose_name='Chaînes composées à la température de la pose réelle'),
        ),
        migrations.AlterField(
            model_name='calepinage',
            name='chaines_a_la_pose',
            field=models.BooleanField(
                blank=True, null=True, default=True,
                verbose_name='Chaînes composées à la température de la pose réelle'),
        ),
    ]
