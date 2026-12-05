from django.db import migrations, models


class Migration(migrations.Migration):
    """AVIS1 (D-VIS-1) — créneau de visite : heure de début + durée."""

    dependencies = [
        ('visites', '0010_visiteterrain_assemblage_demande_le'),
    ]

    operations = [
        migrations.AddField(
            model_name='visiteterrain',
            name='heure_debut',
            field=models.TimeField(
                blank=True, null=True, verbose_name='Heure de début'),
        ),
        migrations.AddField(
            model_name='visiteterrain',
            name='duree_minutes',
            field=models.PositiveSmallIntegerField(
                blank=True, null=True, verbose_name='Durée prévue (minutes)'),
        ),
    ]
