"""D-CHL5-18 — l'acte en vigueur est-il la version sans montant ? Additive,
réversible (défaut False : les actes existants gardent leurs montants)."""
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('documents', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='actecontractuel',
            name='sans_montant',
            field=models.BooleanField(default=False),
        ),
    ]
