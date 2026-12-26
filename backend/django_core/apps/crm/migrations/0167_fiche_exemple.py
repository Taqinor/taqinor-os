"""PEM20 — marqueur « fiche d'exemple » sur le lead et le client (contrat
« Prise en main » K7). Strictement additive et revertable : deux colonnes
booléennes, faux par défaut EN BASE (``db_default``), aucune ligne existante
n'est un exemple.
"""
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('crm', '0166_lead_puissance_max_appelee'),
    ]

    operations = [
        migrations.AddField(
            model_name=modele,
            name='exemple',
            field=models.BooleanField(
                db_default=False, default=False, editable=False,
                verbose_name="Fiche d'exemple"),
        )
        for modele in ('lead', 'client')
    ]
