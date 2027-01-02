import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('notifications', '0095_notif_cloche_idx'),
        ('roles', '0018_role_magasinier'),
    ]

    operations = [
        migrations.AddField(
            model_name='notificationroutingrule',
            name='target_company_role',
            field=models.ForeignKey(
                blank=True, null=True,
                on_delete=django.db.models.deletion.CASCADE,
                related_name='notification_routing_rules',
                to='roles.role', verbose_name='Rôle de la société'),
        ),
    ]
