"""Lot 7 (D-VENTES-3) — ``Devis.range_le`` : le moment où un vieux brouillon a
été rangé hors de la liste. Ajout nullable, réversible ; aucune donnée existante
touchée (aucun devis n'est rangé d'office)."""
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('ventes', '0165_regles_calcul_niveau_15'),
    ]

    operations = [
        migrations.AddField(
            model_name='devis',
            name='range_le',
            field=models.DateTimeField(blank=True, editable=False, null=True),
        ),
    ]
