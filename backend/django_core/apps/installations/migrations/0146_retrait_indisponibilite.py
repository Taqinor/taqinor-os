# Critique du lot 3 — retrait MARQUÉ d'une indisponibilité de ressource : qui
# et quand. Rien n'est effacé. Additif, nullable ; réversible.
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ('installations', '0145_retrait_reserve'),
    ]

    operations = [
        migrations.AddField(
            model_name='indisponibiliteressource',
            name='retiree_le',
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name='indisponibiliteressource',
            name='retiree_par',
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='+', to=settings.AUTH_USER_MODEL),
        ),
    ]
