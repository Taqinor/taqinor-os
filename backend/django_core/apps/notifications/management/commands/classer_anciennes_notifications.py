"""D-PP-33 — classe une seule fois les anciennes lignes, juste avant la mise en
ligne de la nouvelle cloche : chacun part d'un « À faire » vide, et tout reste
lisible dans « Terminées ».

Essai à blanc par défaut ; ``--appliquer`` écrit. Relancée avec la même date,
la commande ne trouve plus rien. Une ligne retenue (heures calmes, résumé du
matin, report) n'a pas encore été livrée : elle n'est pas touchée. Une ligne
archivée n'est déjà plus dans la cloche : la lire ici la ferait supprimer par
la purge de la nuit. Un « à faire » plus vieux que la purge rejoint ces
archives, pour la même raison.

Une ligne classée ici porte ``terminee_le = created_at``, ce qu'aucun geste ne
produit : les chiffres de suivi l'ignorent, et un retour en arrière reste
possible (``filter(terminee_le=F('created_at'))``).
"""
from datetime import timedelta

from django.core.management.base import BaseCommand, CommandError
from django.db.models import F
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from apps.notifications.models import Notification
from apps.notifications.sweeps import NOTIFICATION_RETENTION_DAYS

PAQUET = 1000


class Command(BaseCommand):
    help = ('Classe les notifications ouvertes créées avant --avant '
            '(essai à blanc sans --appliquer).')

    def add_arguments(self, parser):
        parser.add_argument(
            '--avant', required=True,
            help='Instant du déploiement, ex. 2027-01-03T08:00:00+01:00')
        parser.add_argument('--appliquer', action='store_true')

    def handle(self, *args, **options):
        try:
            avant = parse_datetime(options['avant'])
        except ValueError:
            avant = None
        if avant is None or timezone.is_naive(avant):
            raise CommandError(
                '--avant attend une date, une heure et un fuseau, '
                'ex. 2027-01-03T08:00:00+01:00')
        maintenant = timezone.now()
        if avant > maintenant:
            raise CommandError('--avant ne peut pas être dans le futur.')
        ouvertes = Notification.objects.filter(
            created_at__lt=avant, terminee_le__isnull=True)
        livrees = ouvertes.filter(programmee_pour__isnull=True, archived=False)
        vieilles = livrees.filter(created_at__lt=maintenant - timedelta(
            days=NOTIFICATION_RETENTION_DAYS))
        a_archiver = vieilles.count()
        cles = list(livrees.order_by('pk').values_list('pk', flat=True))
        non_lues = livrees.filter(read=False).count()
        retenues = ouvertes.filter(programmee_pour__isnull=False).count()
        classees = 0
        if options['appliquer']:
            for debut in range(0, len(cles), PAQUET):
                # Relue au moment d'écrire : une ligne retouchée ou terminée
                # depuis garde son état.
                paquet = livrees.filter(pk__in=cles[debut:debut + PAQUET])
                paquet.filter(read=False).update(read=True, read_at=maintenant)
                paquet.filter(vue_le__isnull=True).update(vue_le=maintenant)
                classees += vieilles.filter(
                    pk__in=cles[debut:debut + PAQUET]).update(
                    terminee_le=F('created_at'), archived=True)
                classees += paquet.update(terminee_le=F('created_at'))
        self.stdout.write(
            f'{classees} ligne(s) classée(s)' if options['appliquer'] else
            f'Essai à blanc : {len(cles)} ligne(s) seraient classées')
        self.stdout.write(
            f'dont {non_lues} non lue(s) ; {retenues} retenue(s), laissée(s).')
        self.stdout.write(
            f'{a_archiver} ont plus de {NOTIFICATION_RETENTION_DAYS} jours : '
            'gardées en base, hors de la liste.')
