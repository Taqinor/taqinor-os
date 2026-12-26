# ACHT1405 — étanchéité des passages de toit et production visible par le
# client : deux constats de la réception, vides sur les fiches déjà en base.
# Additif ; réversible.
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('installations', '0149_consommation_origine_quantite'),
    ]

    operations = [
        migrations.AddField(
            model_name='commissioningrecord',
            name='etancheite_toit_ok',
            field=models.BooleanField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name='commissioningrecord',
            name='production_vue_client_ok',
            field=models.BooleanField(blank=True, null=True),
        ),
    ]
