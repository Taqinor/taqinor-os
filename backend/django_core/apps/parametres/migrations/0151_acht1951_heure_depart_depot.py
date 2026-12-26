# ACHT1951 — une heure de départ du dépôt par société : colonne additive et
# vide, aucune heure inventée pour les sociétés existantes. Réversible.
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('parametres', '0150_textes_apres_devis_visite'),
    ]

    operations = [
        migrations.AddField(
            model_name='companyprofile',
            name='heure_depart_depot',
            field=models.TimeField(
                blank=True, null=True, verbose_name='Heure de départ du dépôt'),
        ),
    ]
