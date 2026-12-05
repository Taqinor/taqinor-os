"""AVIS44 — couche d'annotation d'une photo de visite (JSON vectoriel).

Additive : une colonne JSON nullable sur la table physique
``crm_visitemedia`` ; aucune donnée existante touchée, l'original de la photo
reste la pièce jointe d'origine.
"""
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('visites', '0014_avis41_reprise_heure_rdv'),
    ]

    operations = [
        migrations.AddField(
            model_name='visitemedia',
            name='annotation',
            field=models.JSONField(
                blank=True, default=None, null=True,
                verbose_name='Annotation de la photo'),
        ),
    ]
