# ACHT1984 — d'où vient la quantité d'une ligne « Consommé » : saisie, ou
# comptée sur les numéros de série. Les lignes existantes restent « saisie ».
# Additif ; réversible.
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('installations', '0148_jalon_cle_echeance'),
    ]

    operations = [
        migrations.AddField(
            model_name='consommationligne',
            name='quantite_source',
            field=models.CharField(
                choices=[('saisie', 'Saisie'), ('series', 'Numéros de série')],
                default='saisie', max_length=10),
        ),
    ]
