"""L5F-075 — retire ``TerritoireCommercial`` (FG236), modèle sans lecteur.

Destructif : supprime la table ``compta_territoirecommercial``. Le retour
arrière la recrée VIDE (mêmes colonnes, clé étrangère et index) ; il ne rend
aucune ligne. À n'appliquer que si la table est vide en production.
"""
from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ("crm", "0167_fiche_exemple"),
    ]

    operations = [
        migrations.DeleteModel(
            name="TerritoireCommercial",
        ),
    ]
