# DT-08 — corbeille des pièces jointes : trois colonnes ajoutées, aucune donnée
# touchée (toute pièce existante reste en place).

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("records", "0014_attachment_file_key_index"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AddField(
            model_name="attachment",
            name="deleted_at",
            field=models.DateTimeField(
                blank=True, null=True, verbose_name="Supprimé le"
            ),
        ),
        migrations.AddField(
            model_name="attachment",
            name="deleted_by",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="+",
                to=settings.AUTH_USER_MODEL,
                verbose_name="Supprimé par",
            ),
        ),
        migrations.AddField(
            model_name="attachment",
            name="is_deleted",
            field=models.BooleanField(
                db_index=True, default=False, verbose_name="Supprimé"
            ),
        ),
        # Défaut EN BASE : le déploiement migre avant de servir le code neuf, et
        # un retour arrière ne défait pas le schéma — l'ancien code, qui ignore la
        # colonne, doit encore pouvoir enregistrer une pièce jointe. Le modèle
        # (SoftDeleteModel, partagé) garde son défaut Python : l'état ne bouge pas.
        migrations.RunSQL(
            'ALTER TABLE "records_attachment" ALTER COLUMN "is_deleted" SET DEFAULT false',
            reverse_sql=migrations.RunSQL.noop,
        ),
    ]
