# TP-48/50/51/52/53/54 (D-PP-39, D-PP-44, accord direct du fondateur le
# 02/01/2027) — les messages automatiques que la société a coupés : colonne
# additive, liste vide = tout part comme avant. Réversible.
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('parametres', '0151_acht1951_heure_depart_depot'),
    ]

    operations = [
        migrations.AddField(
            model_name='companyprofile',
            name='envois_client_coupes',
            field=models.JSONField(
                blank=True, default=list, db_default=[],
                verbose_name='Messages automatiques coupés',
                help_text='Clés des envois automatiques au client que la '
                          'société a coupés (vide = tout part).'),
        ),
    ]
