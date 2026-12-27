"""PEM3 — les quatre tables de la prise en main (accord, avancement par geste,
ouvertures, réglages). Strictement additive : aucune table existante touchée,
le retour à 0010 ne fait que les retirer."""
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


def socle():
    """``TenantModel`` : clé, horodatage, société."""
    return [
        ('id', models.BigAutoField(
            auto_created=True, primary_key=True, serialize=False,
            verbose_name='ID')),
        ('created_at', models.DateTimeField(auto_now_add=True)),
        ('updated_at', models.DateTimeField(auto_now=True)),
        ('company', models.ForeignKey(
            on_delete=django.db.models.deletion.CASCADE,
            related_name='%(app_label)s_%(class)s_set',
            to='authentication.company', verbose_name='Société')),
    ]


def employe(related_name, champ=models.ForeignKey):
    return ('user', champ(
        on_delete=django.db.models.deletion.CASCADE,
        related_name=related_name, to=settings.AUTH_USER_MODEL))


def auteur(related_name='+'):
    return models.ForeignKey(
        blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL,
        related_name=related_name, to=settings.AUTH_USER_MODEL)


def date():
    return models.DateTimeField(blank=True, null=True)


def choix(*valeurs, default=''):
    return models.CharField(
        max_length=10, choices=list(valeurs), default=default,
        **({} if default else {'blank': True}))


class Migration(migrations.Migration):

    dependencies = [
        ('authentication', '0036_apfs66_appartenance_role'),
        ('onboarding', '0010_tourprogress_issue'),
    ]

    operations = [
        migrations.CreateModel(
            name='PriseEnMainAccord',
            fields=[
                *socle(),
                employe('prise_en_main', models.OneToOneField),
                ('accorde', models.BooleanField(default=False)),
                ('accorde_par', auteur()),
                ('accorde_le', date()),
                ('profil', choix(
                    ('debute', 'Débute dans le métier'),
                    ('metier', 'A déjà du métier'))),
                ('referent', auteur('prises_en_main_suivies')),
                ('mot', models.TextField(blank=True, default='')),
                ('mot_par', auteur()),
                ('mot_le', date()),
                ('plus_tard_le', date()),
                ('reponse_referent', choix(
                    ('vu_faire', "Je l'ai vu faire"),
                    ('pas_encore', 'Pas encore'))),
                ('reponse_referent_le', date()),
                ('pret_le', date()),
                ('pret_par', auteur()),
                ('valide_soi_meme', models.BooleanField(default=False)),
            ],
            options={'verbose_name': 'Prise en main',
                     'verbose_name_plural': 'Prises en main'},
        ),
        migrations.CreateModel(
            name='PriseEnMainAvancement',
            fields=[
                *socle(),
                employe('prise_en_main_gestes'),
                ('cle', models.SlugField(max_length=60)),
                ('version', models.PositiveSmallIntegerField(default=1)),
                ('etat', choix(
                    ('a_faire', 'À faire'), ('fait', 'Fait'),
                    ('sait_deja', 'Sait déjà'), ('nouveau', 'Nouveau'),
                    default='a_faire')),
                ('fait_le', date()),
                ('preuve', models.CharField(
                    blank=True, default='', max_length=255)),
                ('sait_deja_par', auteur()),
            ],
            options={'verbose_name': 'Geste de prise en main',
                     'verbose_name_plural': 'Gestes de prise en main',
                     'constraints': [models.UniqueConstraint(
                         fields=('user', 'cle'),
                         name='pem_un_geste_par_employe')]},
        ),
        migrations.CreateModel(
            name='PriseEnMainOuverture',
            fields=[
                *socle(),
                employe('prise_en_main_ouvertures'),
                ('cle', models.SlugField(max_length=60)),
                ('nombre', models.PositiveIntegerField(default=0)),
                ('premiere_le', date()),
                ('derniere_le', date()),
            ],
            options={'verbose_name': "Ouverture d'un geste",
                     'verbose_name_plural': "Ouvertures d'un geste",
                     'constraints': [models.UniqueConstraint(
                         fields=('user', 'cle'),
                         name='pem_une_ouverture_par_geste')]},
        ),
        migrations.CreateModel(
            name='PriseEnMainReglages',
            fields=[
                *socle(),
                ('gestes_masques', models.JSONField(
                    blank=True, default=list)),
                ('proposer_nouveaux_comptes', models.BooleanField(
                    default=False)),
            ],
            options={'verbose_name': 'Réglages de la prise en main',
                     'verbose_name_plural': 'Réglages de la prise en main',
                     'constraints': [models.UniqueConstraint(
                         fields=('company',),
                         name='pem_un_reglage_par_societe')]},
        ),
    ]
