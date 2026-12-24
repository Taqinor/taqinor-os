# ACHT1900 (D-CHL5-1) — une indisponibilité peut viser une ÉQUIPE (« véhicule
# au garage jusqu'à lundi ») : troisième cible du modèle FG302, à côté du
# technicien et de la camionnette. Additif, nullable ; réversible.
import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('installations', '0143_photo_client_choisie'),
    ]

    operations = [
        migrations.AddField(
            model_name='indisponibiliteressource',
            name='equipe',
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.CASCADE, related_name='indisponibilites', to='installations.equipe'),
        ),
    ]
