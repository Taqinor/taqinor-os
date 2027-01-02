"""Rejoue, sur une base d'essai, le résumé de 7 h 30 d'un Directeur : une ligne
d'exemple « à faire » est retenue pour le résumé, puis le résumé part tout de
suite. On peut alors lire la cloche et reporter cette ligne (NT-20).

Refusée en production (``DEBUG`` éteint), sans option pour passer outre.
"""
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError

from apps.notifications import digests
from apps.notifications.resume_directeur import en_attente
from apps.notifications.services import notify
from apps.notifications.types_evenements import EventType


class Command(BaseCommand):
    help = "Base d'essai : rejoue le résumé de 7 h 30 d'un Directeur."

    def add_arguments(self, parser):
        parser.add_argument('compte', help='Nom de connexion du Directeur')

    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("Base d'essai seulement : refusé en production.")
        user = get_user_model().objects.filter(
            username=options['compte']).select_related('company').first()
        if user is None or user.company is None:
            raise CommandError('Compte introuvable.')
        company = user.company
        ligne = notify(
            user, EventType.STOCK_LOW, 'Essai : un article sous son seuil',
            body="Ligne d'exemple du résumé.", link='/stock', company=company)
        if ligne is None or not en_attente(user, company).filter(
                pk=ligne.pk).exists():
            raise CommandError(
                "Ce compte n'a pas de résumé : rôle Directeur, récapitulatif "
                'allumé et aucune règle de routage sur le stock bas.')
        digests._envoyer(
            user, company, 'Récapitulatif quotidien',
            digests.build_summary(company), 'quotidien', True)
        self.stdout.write(
            f'Résumé envoyé. Ligne à reporter : n° {ligne.pk}.')
