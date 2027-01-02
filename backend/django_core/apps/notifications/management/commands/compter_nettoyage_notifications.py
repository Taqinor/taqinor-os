"""Compte ce que le ménage de la nuit ferait, société par société. Lecture
seule : cette commande n'a pas d'option pour écrire.

    python manage.py compter_nettoyage_notifications
    python manage.py compter_nettoyage_notifications --le 2029-01-02
"""
import datetime

from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from apps.notifications.conservation import echues
from authentication.models import Company


class Command(BaseCommand):
    help = 'Compte ce que le ménage de la nuit ferait, sans rien écrire.'

    def add_arguments(self, parser):
        parser.add_argument('--le', help='Une autre nuit, ex. 2029-01-02')

    def handle(self, *args, **options):
        maintenant = timezone.now()
        if options['le']:
            try:
                jour = datetime.date.fromisoformat(options['le'])
            except ValueError as exc:
                raise CommandError(
                    '--le attend une date, ex. 2029-01-02') from exc
            maintenant = timezone.make_aware(
                datetime.datetime.combine(jour, datetime.time(3)))
        self.stdout.write(f'Essai à blanc au {maintenant:%d/%m/%Y}')
        for company in Company.objects.filter(actif=True).order_by('pk'):
            lues, a_archiver, archives = (
                lignes.count() for lignes in echues(company, maintenant))
            self.stdout.write(
                f'Société {company.pk} : {lues} lue(s) ou terminée(s) à '
                f'supprimer, {a_archiver} à archiver, {archives} archive(s) '
                'de plus de 24 mois à supprimer')
