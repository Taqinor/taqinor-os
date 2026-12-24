# Critique du lot 3 (ACHT1902) — une réponse à la date de pose devient
# PÉRIMÉE dès que la date change, même si elle revient ensuite à l'ancienne.
# Additif, nullable ; réversible.
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('installations', '0146_retrait_indisponibilite'),
    ]

    operations = [
        migrations.AddField(
            model_name='reponsedatepose',
            name='perimee_le',
            field=models.DateTimeField(blank=True, null=True),
        ),
    ]
