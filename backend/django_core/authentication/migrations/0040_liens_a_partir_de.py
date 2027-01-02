from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("authentication", "0039_acces_jusquau"),
    ]

    operations = [
        migrations.AddField(
            model_name="customuser",
            name="liens_a_partir_de",
            field=models.DateTimeField(
                blank=True, null=True,
                verbose_name="Liens de mot de passe à partir de"
            ),
        ),
    ]
