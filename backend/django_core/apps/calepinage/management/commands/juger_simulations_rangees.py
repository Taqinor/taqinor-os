"""ACAL2173 (D-ACAL-395) — juge UNE fois les simulations rangées avant que la liste ne dise elle-même « périmée ».

À blanc par défaut : une ligne CSV ``societe,calepinage,verdict_range,verdict_du_jour`` par simulation dont le
verdict changerait (numéros internes, jamais un nom), puis le total ; rien n'est écrit. ``--appliquer`` range ces
verdicts, sans toucher ni aux résultats ni aux devis. Rejouée, la commande ne trouve plus rien à changer.

    python manage.py juger_simulations_rangees --company-id <id> [--appliquer]
"""
from __future__ import annotations

from django.core.management.base import BaseCommand, CommandError

from apps.calepinage.services.jugement_simulation import juger, simulees


class Command(BaseCommand):
    help = "Juge les simulations de calepinage rangées (à blanc par défaut ; --appliquer range les verdicts)."

    def add_arguments(self, parser):
        parser.add_argument('--company-id', type=int, required=True)
        parser.add_argument('--appliquer', action='store_true', help='Range les verdicts (sinon : liste seule).')

    def handle(self, *args, **options):
        from authentication.models import Company

        company = Company.objects.filter(pk=options['company_id']).first()
        if company is None:
            raise CommandError('Société %s introuvable.' % options['company_id'])
        changees = juger(company, ranger=options['appliquer'])
        self.stdout.write('societe,calepinage,verdict_range,verdict_du_jour')
        for pk, ancienne, nature in changees:
            self.stdout.write('%s,%s,%s,%s' % (company.pk, pk, ancienne or 'jamais jugée', nature))
        self.stdout.write('total : %d simulation(s) lue(s), %d verdict(s) %s' % (
            simulees(company).count(), len(changees), 'rangé(s)' if options['appliquer'] else 'à ranger (rien écrit)'))
