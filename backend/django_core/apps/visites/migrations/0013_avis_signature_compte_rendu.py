from django.db import migrations, models


class Migration(migrations.Migration):
    """AVIS29 (D-VIS-4) — signature facultative du client en fin de visite."""

    dependencies = [
        ('visites', '0012_visiteterrain_gps_arrivee'),
    ]

    operations = [
        migrations.AddField(
            model_name='visiteterrain',
            name='signature_client_key',
            field=models.CharField(
                blank=True, default='', max_length=500,
                verbose_name='Clé de stockage de la signature du client'),
        ),
        migrations.AddField(
            model_name='visiteterrain',
            name='signature_nom',
            field=models.CharField(
                blank=True, default='', max_length=120,
                verbose_name='Nom du signataire'),
        ),
        migrations.AddField(
            model_name='visiteterrain',
            name='signee_le',
            field=models.DateTimeField(
                blank=True, null=True, verbose_name='Signée le'),
        ),
    ]
