"""Fondateur 05/12/2026 — range la comparaison « panneaux × inclinaison » d'UN devis.

    python manage.py comparer_pose DEV-202612-0012 --scenario 16:15 --scenario 15:20 [--company <id>]

Le scénario retenu est le devis lui-même (ses panneaux, l'inclinaison de sa pose) ; chaque
``--scenario PANNEAUX:INCLINAISON`` est une alternative montrée au client. Les rendements
viennent de la simulation à blanc du calepinage (~2 min par inclinaison). Seul le bloc
``etude_params.comparaison_pose`` est écrit (``domain/comparaison_pose``).
"""
import json

from django.core.management.base import BaseCommand, CommandError


def _scenario(texte):
    try:
        panneaux, inclinaison = texte.split(':')
        return int(panneaux), float(inclinaison)
    except ValueError as erreur:
        raise CommandError('Scénario « %s » : attendu PANNEAUX:INCLINAISON (ex. 15:20).' % texte) from erreur


class Command(BaseCommand):
    help = 'Range la comparaison panneaux × inclinaison montrée sur la page client.'

    def add_arguments(self, parser):
        parser.add_argument('reference', help='référence du devis (DEV-…)')
        parser.add_argument('--scenario', action='append', default=[], help='PANNEAUX:INCLINAISON')
        parser.add_argument('--company', type=int, default=None)

    def handle(self, *args, **options):
        from apps.ventes.domain.comparaison_pose import calculer_et_ranger
        from apps.ventes.models import Devis

        qs = Devis.objects.filter(reference=options['reference'])
        if options['company']:
            qs = qs.filter(company_id=options['company'])
        devis = list(qs[:2])
        if len(devis) != 1:
            raise CommandError('%d devis pour « %s ».' % (len(devis), options['reference']))
        bloc = calculer_et_ranger(devis[0], [_scenario(s) for s in options['scenario']])
        if isinstance(bloc, str):
            raise CommandError(bloc)
        self.stdout.write(json.dumps(bloc, ensure_ascii=False, indent=2))
