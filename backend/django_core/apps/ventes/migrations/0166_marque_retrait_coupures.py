# Lot 22 (fondateur 06/12/2026, réponse n° 2) — MIGRATION-MARQUE, sans aucune
# opération. Son seul effet est la ligne que Django écrit dans
# ``django_migrations`` en l'appliquant : la colonne ``applied`` de cette ligne
# est l'instant RÉEL du déploiement du retrait des coupures n° 4 (schéma
# électrique de l'annexe) et n° 7 (ATS, « Compteur SRM »), lu par
# ``apps.ventes.selectors_deploiement.instant_retrait_coupures``.
#
# Un devis envoyé avant ces coupures et SIGNÉ électroniquement avant cet instant
# garde le schéma qu'il a signé ; signé à partir de cet instant, il a signé le
# rendu neuf. Tant que la ligne n'existe pas, toute signature compte comme
# antérieure (rien ne change).
#
# Retour : rien à défaire en base ; Django efface la ligne, l'instant redevient
# « pas encore retiré ». Attention : ré-appliquée plus tard, la marque porterait
# un instant PLUS TARDIF — ne pas la rejouer sur une base où elle a servi.

from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ('ventes', '0165_regles_calcul_niveau_15'),
    ]

    operations = []
