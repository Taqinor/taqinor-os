"""L5S-214 — la liste à blanc avant de confier les fiches de plusieurs comptes.

LECTURE SEULE : la commande n'a pas d'option d'écriture et sa transaction est
ouverte en ``READ ONLY`` (Postgres refuse toute écriture). Elle dit, par compte,
ce que « Confier » (``delegation.deleguer_dossiers``) ferait : des nombres et des
identifiants, jamais un nom.

    python manage.py liste_a_blanc_delegation --par <id> --de <id> [--de <id>]
        --vers <id> [--company <slug|id>] [--ids]
"""
from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction

from apps.crm.delegation import (
    DelegationRefusee, liste_a_blanc, resoudre_delegation,
)
from apps.crm.management.commands.placer_anciens_leads import (
    _resoudre_company,
)

LIGNES = (
    ('dossiers', 'fiches à confier'),
    ('etapes_ouvertes', 'étapes ouvertes'),
    ('etapes_en_retard', 'dont en retard'),
    ('rappels_promis', 'dont rappels promis'),
    ('fiches_signees', 'fiches signées parmi elles'),
    ('fiches_restantes', 'fiches qui resteraient'),
    ('etapes_ouvertes_restantes', 'étapes ouvertes qui resteraient'),
)


class Command(BaseCommand):
    help = ('Liste à blanc, en lecture seule, des fiches que « Confier » '
            'ferait passer de plusieurs comptes à un autre.')

    def add_arguments(self, parser):
        parser.add_argument('--company', default=None)
        parser.add_argument('--par', type=int, required=True,
                            help='Id du compte qui ferait le geste.')
        parser.add_argument('--de', type=int, action='append', required=True,
                            help='Id du compte à vider (répétable).')
        parser.add_argument('--vers', type=int, required=True,
                            help='Id du compte qui recevrait les fiches.')
        parser.add_argument('--ids', action='store_true',
                            help="Ajoute les identifiants des fiches (la "
                                 "liste d'avant).")

    def handle(self, *args, **options):
        with transaction.atomic():
            with connection.cursor() as curseur:
                curseur.execute('SET TRANSACTION READ ONLY')
            self._lister(options)

    def _lister(self, options):
        from authentication.models import CustomUser

        company = _resoudre_company(options['company'])
        acteur = CustomUser.objects.filter(
            pk=options['par'], company=company).first()
        if acteur is None:
            raise CommandError('--par : compte introuvable dans la société.')
        totaux = dict.fromkeys((cle for cle, _nom in LIGNES), 0)
        for compte in dict.fromkeys(options['de']):
            try:
                de, _vers = resoudre_delegation(
                    acteur, {'de': compte, 'vers': options['vers']})
            except DelegationRefusee as refus:
                raise CommandError(
                    f'compte {compte} ({refus.champ}) : {refus.message}'
                ) from None
            liste = liste_a_blanc(acteur, de)
            for cle in totaux:
                totaux[cle] += liste[cle]
            self._ecrire(f'Compte {compte}', liste)
            if options['ids']:
                ids = ','.join(map(str, liste['lead_ids']))
                self.stdout.write(f'  identifiants : {ids or "aucun"}')
        self._ecrire('Total', totaux)
        self.stdout.write('Liste à blanc : rien n’a été écrit.')

    def _ecrire(self, titre, nombres):
        self.stdout.write(titre)
        for cle, nom in LIGNES:
            self.stdout.write(f'  {nom} : {nombres[cle]}')
