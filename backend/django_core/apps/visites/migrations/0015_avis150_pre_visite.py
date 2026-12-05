import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models

import apps.visites.models


class Migration(migrations.Migration):
    """AVIS150 — pré-visite à distance : provenance des photos (additif,
    défaut ``terrain`` pour toutes les photos existantes) et lien public de
    pré-visite à jeton."""

    dependencies = [
        ('authentication', '0030_aud704_identite_employeur'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ('visites', '0014_avis41_reprise_heure_rdv'),
    ]

    operations = [
        migrations.AddField(
            model_name='visitemedia',
            name='provenance',
            field=models.CharField(
                choices=[('terrain', 'Terrain'),
                         ('client', 'Client (pré-visite)')],
                default='terrain', max_length=10,
                verbose_name='Provenance de la photo'),
        ),
        migrations.CreateModel(
            name='PreVisiteLien',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True,
                                           serialize=False, verbose_name='ID')),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('token', models.CharField(
                    default=apps.visites.models._jeton_pre_visite,
                    editable=False, max_length=64, unique=True,
                    verbose_name='Jeton')),
                ('expires_at', models.DateTimeField(
                    default=apps.visites.models._expiration_pre_visite,
                    verbose_name='Expire le')),
                ('revoque_le', models.DateTimeField(
                    blank=True, null=True, verbose_name='Révoqué le')),
                ('reponses', models.JSONField(
                    blank=True, default=dict,
                    verbose_name='Réponses du client')),
                ('reponses_le', models.DateTimeField(
                    blank=True, null=True,
                    verbose_name='Réponses reçues le')),
                ('ouvert_le', models.DateTimeField(
                    blank=True, null=True,
                    verbose_name='Première ouverture')),
                ('company', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='%(app_label)s_%(class)s_set',
                    to='authentication.company', verbose_name='Société')),
                ('cree_par', models.ForeignKey(
                    blank=True, null=True,
                    on_delete=django.db.models.deletion.SET_NULL,
                    related_name='+', to=settings.AUTH_USER_MODEL,
                    verbose_name='Créé par')),
                ('visite', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='pre_visite_liens',
                    to='visites.visiteterrain', verbose_name='Visite')),
            ],
            options={
                'verbose_name': 'Lien de pré-visite',
                'verbose_name_plural': 'Liens de pré-visite',
                'ordering': ['-id'],
            },
        ),
    ]
