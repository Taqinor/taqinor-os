"""TT-74 (D-PP-29) — « Close par l'ERP » : la raison pour laquelle l'ERP a fermé une tâche qu'il avait proposée.

Strictement additive et revertable : une colonne, vide par défaut EN BASE (``db_default``) ; aucune tâche
existante n'est modifiée.
"""
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('taches', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='tache',
            name='clos_par_erp',
            field=models.CharField(
                blank=True,
                choices=[('devis_accepte', 'devis accepté'), ('devis_refuse', 'devis refusé'),
                         ('devis_expire', 'devis expiré'), ('chantier_annule', 'chantier annulé')],
                db_default='', default='', max_length=20),
        ),
    ]
