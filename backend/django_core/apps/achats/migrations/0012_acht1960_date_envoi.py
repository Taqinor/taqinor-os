# ACHT1960 — jour d'envoi du bon de commande fournisseur : colonne additive et
# vide, aucune ligne existante réécrite. Réversible.
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('achats', '0011_bcf_lock_version'),
    ]

    operations = [
        migrations.AddField(
            model_name='boncommandefournisseur',
            name='date_envoi',
            field=models.DateField(
                blank=True, editable=False, null=True,
                verbose_name='Envoyé le'),
        ),
    ]
