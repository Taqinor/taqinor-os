from django.db import migrations, models


class Migration(migrations.Migration):
    """AVIS7 — position GPS facultative au pointage de l'arrivée (additive)."""

    dependencies = [
        ('visites', '0011_visiteterrain_creneau'),
    ]

    operations = [
        migrations.AddField(
            model_name='visiteterrain',
            name='arrivee_lat',
            field=models.DecimalField(
                blank=True, decimal_places=6, max_digits=9, null=True,
                verbose_name="Latitude à l'arrivée"),
        ),
        migrations.AddField(
            model_name='visiteterrain',
            name='arrivee_lng',
            field=models.DecimalField(
                blank=True, decimal_places=6, max_digits=9, null=True,
                verbose_name="Longitude à l'arrivée"),
        ),
        migrations.AddField(
            model_name='visiteterrain',
            name='arrivee_precision_m',
            field=models.PositiveIntegerField(
                blank=True, null=True,
                verbose_name="Précision GPS à l'arrivée (m)"),
        ),
    ]
