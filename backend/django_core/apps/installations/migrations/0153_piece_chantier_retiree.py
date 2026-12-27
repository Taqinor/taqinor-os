# Une photo ou un fichier retiré de la fiche d'un chantier n'est plus détruit :
# une marque dit qui l'a retiré et quand, et part à la corbeille commune.
# Table neuve, additive ; réversible.
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('installations', '0152_serie_entrepot_statut_pose'),
        ('records', '0014_attachment_file_key_index'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name='PieceChantierRetiree',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('liens', models.JSONField(blank=True, default=dict)),
                ('restauree_le', models.DateTimeField(blank=True, null=True)),
                ('attachment', models.ForeignKey(
                    # on_delete: marque posée SUR cette pièce — sans objet sans elle
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='+', to='records.attachment')),
                ('company', models.ForeignKey(
                    # on_delete: ligne de la société (socle TenantModel)
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='%(app_label)s_%(class)s_set',
                    to='authentication.company', verbose_name='Société')),
                ('installation', models.ForeignKey(
                    # on_delete: retrait d'une pièce de CE chantier — n'existe pas sans lui
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name='pieces_retirees', to='installations.installation')),
                ('retiree_par', models.ForeignKey(
                    blank=True, null=True,
                    on_delete=django.db.models.deletion.SET_NULL,
                    related_name='+', to=settings.AUTH_USER_MODEL)),
            ],
            options={
                'verbose_name': 'Pièce retirée du chantier',
                'verbose_name_plural': 'Pièces retirées du chantier',
                'ordering': ['-created_at', '-id'],
                'constraints': [models.UniqueConstraint(
                    condition=models.Q(('restauree_le__isnull', True)),
                    fields=('attachment',), name='uniq_piece_chantier_retiree')],
            },
        ),
    ]
