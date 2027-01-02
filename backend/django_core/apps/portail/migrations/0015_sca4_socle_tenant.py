from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("portail", "0014_pt45_ouverture_liens"),
    ]

    operations = [
        migrations.AddField(
            model_name="avisvirementportail",
            name="created_at",
            field=models.DateTimeField(auto_now_add=True),
        ),
        migrations.AddField(
            model_name="avisvirementportail",
            name="updated_at",
            field=models.DateTimeField(auto_now=True),
        ),
        migrations.AddField(
            model_name="liendossierclient",
            name="created_at",
            field=models.DateTimeField(auto_now_add=True),
        ),
        migrations.AddField(
            model_name="liendossierclient",
            name="updated_at",
            field=models.DateTimeField(auto_now=True),
        ),
    ]
