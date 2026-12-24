# ACHT1528 (D-CHL5-29) — retrait MARQUÉ d'une réserve saisie par erreur : qui,
# quand, pourquoi. Rien n'est effacé. Additif, nullable ; réversible.
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ('installations', '0144_indisponibilite_equipe'),
    ]

    operations = [
        migrations.AddField(
            model_name='reserve',
            name='retiree_le',
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name='reserve',
            name='retiree_par',
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='+', to=settings.AUTH_USER_MODEL),
        ),
        migrations.AddField(
            model_name='reserve',
            name='motif_retrait',
            field=models.CharField(blank=True, max_length=200, null=True),
        ),
    ]
