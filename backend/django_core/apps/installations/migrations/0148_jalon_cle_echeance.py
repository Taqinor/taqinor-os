# ACHT1533 — clé de l'échéance du devis portée par un jalon de projet (texte
# court, vide autorisé). Additif ; réversible.
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('installations', '0147_reponse_date_pose_perimee'),
    ]

    operations = [
        migrations.AddField(
            model_name='jalonprojet',
            name='cle_echeance',
            field=models.CharField(blank=True, default='', max_length=40),
        ),
    ]
