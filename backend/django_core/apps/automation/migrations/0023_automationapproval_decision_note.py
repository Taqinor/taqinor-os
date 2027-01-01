from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('automation', '0022_alter_automationrule_trigger_type'),
    ]

    operations = [
        migrations.AddField(
            model_name='automationapproval',
            name='decision_note',
            field=models.TextField(
                blank=True, default='', db_default='',
                verbose_name='Motif de la décision'),
        ),
    ]
