"""L5F-064 — mesure, au serveur, les lectures de la liste des leads.

LECTURE SEULE : des GET seulement, dans une transaction que PostgreSQL ouvre
en lecture seule et qui est annulée à la fin. Aucun nom de client à l'écran :
seulement les mots cherchés, des temps et des nombres.

    python manage.py mesurer_lectures_leads --utilisateur <compte>

Sortie 1 si un seuil est dépassé. 300 ms par recherche est le « fini quand » de
L5F-064 ; les seuils des autres lectures sont les nôtres. Le temps est celui du
serveur, sans le réseau : le meilleur des essais, le plus long à côté.
"""
import time

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction

LEADS = '/api/django/crm/leads/'
SEUIL_RECHERCHE_MS = 300
MOTS = ('CRL', 'Nou', '0661', 'casablanca', 'ben mohamed')
LEADS_ATTENDUS = 1500


def lectures(mots):
    """``[(nom, adresse, paramètres, seuil en ms)]``."""
    page = {'page_size': 50, 'ordering': 'urgence'}
    return [
        *((f'recherche « {mot} »', LEADS, {'page_size': 50, 'search': mot},
           SEUIL_RECHERCHE_MS) for mot in mots),
        ('liste, page 1', LEADS, page, 500),
        ('compteurs', f'{LEADS}compteurs/', {}, 300),
        ('doublons', f'{LEADS}doublons/', {}, 2000),
    ]


class Command(BaseCommand):
    help = 'L5F-064 — temps et requêtes des lectures de la liste (lecture seule).'

    def add_arguments(self, parser):
        parser.add_argument('--utilisateur', required=True,
                            help='Compte dont on joue les lectures.')
        parser.add_argument('--mots', nargs='+', default=list(MOTS),
                            help='Mots à chercher.')
        parser.add_argument('--essais', type=int, default=5)

    def _lire(self, api, adresse, parametres):
        requetes = []

        def compter(execute, sql, params, many, context):
            requetes.append(1)
            return execute(sql, params, many, context)

        with connection.execute_wrapper(compter):
            debut = time.perf_counter()
            reponse = api.get(adresse, parametres, secure=True)
            duree = (time.perf_counter() - debut) * 1000
        if reponse.status_code != 200:
            raise CommandError(f'{adresse} : réponse {reponse.status_code}.')
        return duree, len(requetes)

    def handle(self, *args, **options):
        from rest_framework.test import APIClient

        from apps.crm.selectors import leads_visibles

        user = get_user_model().objects.filter(
            username=options['utilisateur']).first()
        if user is None:
            raise CommandError('Compte introuvable.')
        hote = next((h.lstrip('.') for h in settings.ALLOWED_HOSTS
                     if h != '*'), 'localhost')
        api = APIClient(SERVER_NAME=hote)
        api.force_authenticate(user)
        essais = max(options['essais'], 1)
        depassements = []
        with transaction.atomic():
            if connection.vendor == 'postgresql' and len(connection.savepoint_ids) == 0:
                with connection.cursor() as curseur:
                    curseur.execute('SET TRANSACTION READ ONLY')
            nombre = leads_visibles(user, user.company).count()
            self.stdout.write(f'{nombre} leads visibles par ce compte')
            if nombre < LEADS_ATTENDUS:
                self.stdout.write(
                    f'Attention : moins de {LEADS_ATTENDUS} leads, la mesure '
                    'ne vaut pas pour L5F-064.')
            for nom, adresse, parametres, seuil in lectures(options['mots']):
                mesures = [self._lire(api, adresse, parametres)
                           for _ in range(essais)]
                meilleur = min(m[0] for m in mesures)
                if meilleur > seuil:
                    depassements.append(nom)
                self.stdout.write(
                    f'{"DÉPASSÉ" if meilleur > seuil else "tenu":8}'
                    f'{nom} : {meilleur:.0f} ms (le plus long '
                    f'{max(m[0] for m in mesures):.0f}, seuil {seuil}), '
                    f'{mesures[-1][1]} requêtes SQL')
            transaction.set_rollback(True)
        if depassements:
            raise CommandError('Seuil dépassé : ' + ', '.join(depassements))
        self.stdout.write('Tous les seuils sont tenus.')
