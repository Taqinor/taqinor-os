"""Fondateur 03/12/2026 — « change all my ERP default tilt to 20 degrees
instead of 30 now » : l'« Inclinaison par défaut » de la Tarification & ROI
passe de 30° à 20° (``pvgis_profils.PVGIS_ANGLE_DEG``).

Deux gestes, réversibles :
  * le défaut du champ ``TariffSettings.inclinaison_defaut_deg`` : 30 → 20 ;
  * les lignes qui valent ENCORE l'ancien défaut (30) passent à 20. Une valeur
    réglée autrement par la société (25, 35…) n'est jamais touchée.

Marche arrière : le défaut revient à 30 et les lignes à 20 reviennent à 30 —
une société qui aurait réglé 20 elle-même après le 03/12 serait ramenée à 30
(on ne distingue plus les deux), le seul cas que le retour ne sait pas rendre.
``update`` direct : la version de la ligne (compteur d'éditions de l'écran)
ne bouge pas, rien d'autre n'est écrit.
"""
from django.db import migrations, models

ANCIEN_DEFAUT_DEG = 30
NOUVEAU_DEFAUT_DEG = 20


def _passer_a_20(apps, schema_editor):
    TariffSettings = apps.get_model('parametres', 'TariffSettings')
    TariffSettings.objects.filter(inclinaison_defaut_deg=ANCIEN_DEFAUT_DEG).update(
        inclinaison_defaut_deg=NOUVEAU_DEFAUT_DEG)


def _revenir_a_30(apps, schema_editor):
    TariffSettings = apps.get_model('parametres', 'TariffSettings')
    TariffSettings.objects.filter(inclinaison_defaut_deg=NOUVEAU_DEFAUT_DEG).update(
        inclinaison_defaut_deg=ANCIEN_DEFAUT_DEG)


class Migration(migrations.Migration):

    dependencies = [
        ('parametres', '0148_recette_isolement_min_mohm'),
    ]

    operations = [
        migrations.AlterField(
            model_name='tariffsettings',
            name='inclinaison_defaut_deg',
            field=models.PositiveIntegerField(default=20),
        ),
        migrations.RunPython(_passer_a_20, _revenir_a_30),
    ]
