"""NT-45 — réglages de notification de départ, par rôle. Une table nouvelle,
rien d'existant n'est touché."""
import django.db.models.deletion
from django.db import migrations, models

from apps.notifications.types_evenements import EventType


class Migration(migrations.Migration):

    dependencies = [
        ('authentication', '0036_apfs66_appartenance_role'),
        ('notifications', '0091_eventtype_chantier_lien_demande'),
        ('roles', '0018_role_magasinier'),
    ]

    operations = [
        migrations.CreateModel(
            name='DefautNotification',
            fields=[
                ('id', models.BigAutoField(
                    auto_created=True, primary_key=True, serialize=False,
                    verbose_name='ID')),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('event_type', models.CharField(
                    choices=EventType.choices, max_length=40)),
                ('push', models.BooleanField()),
                ('email', models.BooleanField()),
                ('company', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='%(app_label)s_%(class)s_set',
                    to='authentication.company', verbose_name='Société')),
                ('role', models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='defauts_notification', to='roles.role')),
            ],
            options={
                'verbose_name': 'Réglage de notification par rôle',
                'verbose_name_plural': 'Réglages de notification par rôle',
                'unique_together': {('role', 'event_type')},
            },
        ),
    ]
