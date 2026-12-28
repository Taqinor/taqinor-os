# D-CHL5-101 : le mémo vocal d'une intervention part à la corbeille commune, sa
# ligne, son enregistrement et sa transcription restent. Il adopte le mixin
# partagé ``core.SoftDeleteModel`` ; ``liens_retires`` retient ce qui le citait.
# Champs neufs, additive ; réversible. Aucun mémo existant ne change d'état.
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('installations', '0153_piece_chantier_retiree'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AddField(
            model_name='voicememo',
            name='is_deleted',
            field=models.BooleanField(db_index=True, default=False, verbose_name='Supprimé'),
        ),
        migrations.AddField(
            model_name='voicememo',
            name='deleted_at',
            field=models.DateTimeField(blank=True, null=True, verbose_name='Supprimé le'),
        ),
        migrations.AddField(
            model_name='voicememo',
            name='deleted_by',
            field=models.ForeignKey(
                blank=True, null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name='+', to=settings.AUTH_USER_MODEL,
                verbose_name='Supprimé par'),
        ),
        migrations.AddField(
            model_name='voicememo',
            name='liens_retires',
            field=models.JSONField(blank=True, default=dict, editable=False),
        ),
    ]
