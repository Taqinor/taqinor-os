# ACHT1902 (D-CHL5-16) — réponse du client à la date de pose annoncée :
# « je confirme » (lien de suivi ou coche au téléphone) ou « autre date ».
# Table neuve, additive ; réversible (la marche arrière retire la table).
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('authentication', '__first__'),
        ('records', '__first__'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ('installations', '0141_acel_jour_ancrage_recurrence'),
    ]

    operations = [
        migrations.CreateModel(
            name='ReponseDatePose',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('date_pose', models.DateField()),
                ('reponse', models.CharField(choices=[('confirmee', 'Date confirmée'), ('autre_date', 'Autre date proposée')], max_length=12)),
                ('canal', models.CharField(choices=[('lien_client', 'Lien de suivi du client'), ('telephone', 'Téléphone (coché par le bureau)')], max_length=12)),
                ('date_proposee', models.DateField(blank=True, null=True)),
                ('repondu_le', models.DateTimeField()),
                ('company', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='%(app_label)s_%(class)s_set', to='authentication.company', verbose_name='Société')),
                ('installation', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='reponses_date_pose', to='installations.installation')),
                ('par', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='+', to=settings.AUTH_USER_MODEL)),
                ('tache', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='+', to='records.activity')),
            ],
            options={
                'verbose_name': 'Réponse du client à la date de pose',
                'verbose_name_plural': 'Réponses du client à la date de pose',
                'ordering': ['-repondu_le', '-id'],
                'constraints': [models.UniqueConstraint(fields=('installation', 'date_pose'), name='uniq_reponse_date_pose')],
            },
        ),
    ]
