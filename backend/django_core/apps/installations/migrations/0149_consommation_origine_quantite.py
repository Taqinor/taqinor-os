# ACHT1984 — d'où vient la quantité utilisée d'une ligne de consommation. Les
# lignes déjà en base ont été saisies. Additif ; réversible.
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('installations', '0148_jalon_cle_echeance'),
    ]

    operations = [
        migrations.AddField(
            model_name='consommationligne',
            name='origine_quantite',
            field=models.CharField(
                choices=[('saisie', 'Saisie'), ('series', 'Numéros de série relevés')],
                default='saisie', max_length=10),
        ),
    ]
