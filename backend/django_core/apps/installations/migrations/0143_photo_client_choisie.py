# ACHT1903 (D-CHL5-4) — photos du jour proposées pour le client par le
# technicien (au plus 3 par intervention), relues par le bureau. Table neuve,
# additive ; réversible (la marche arrière retire la table).
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('authentication', '__first__'),
        ('records', '__first__'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ('installations', '0142_confirmation_date_pose'),
    ]

    operations = [
        migrations.CreateModel(
            name='PhotoClient',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('etat', models.CharField(choices=[('choisie', 'Choisie par le technicien'), ('acceptee', 'Acceptée par le bureau'), ('retiree', 'Retirée par le bureau')], default='choisie', max_length=10)),
                ('relue_le', models.DateTimeField(blank=True, null=True)),
                ('token', models.CharField(editable=False, max_length=64, unique=True)),
                ('attachment', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='+', to='records.attachment')),
                ('choisie_par', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='+', to=settings.AUTH_USER_MODEL)),
                ('company', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='%(app_label)s_%(class)s_set', to='authentication.company', verbose_name='Société')),
                ('installation', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='photos_client', to='installations.installation')),
                ('intervention', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='photos_client', to='installations.intervention')),
                ('relue_par', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='+', to=settings.AUTH_USER_MODEL)),
            ],
            options={
                'verbose_name': 'Photo pour le client',
                'verbose_name_plural': 'Photos pour le client',
                'ordering': ['-created_at', '-id'],
                'constraints': [models.UniqueConstraint(fields=('intervention', 'attachment'), name='uniq_photo_client_piece')],
            },
        ),
    ]
