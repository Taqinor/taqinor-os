"""Rend trouvables par leurs mots les PDF déjà dans la bibliothèque.

Sans option, COMPTE seulement et n'écrit rien :

    python manage.py lire_les_pdf_existants
    python manage.py lire_les_pdf_existants --appliquer

Relançable à volonté : un document déjà lu n'est pas repris. ``--apres``
reprend là où un passage s'est arrêté, sans rouvrir les scans déjà vus.
"""
from collections import Counter

from django.core.management.base import BaseCommand, CommandError

from apps.ged import pdf_existants

LIGNES = {
    'scan': 'sans texte (scans, photos en PDF)', 'protege': 'protégés par un mot de passe',
    'illisible': 'abîmés ou illisibles', 'introuvable': 'fichier absent du stockage',
    'change': 'changés pendant le passage, laissés tels quels', 'refuse': 'refusés par la base',
}


class Command(BaseCommand):
    help = 'Compte, ou lit avec --appliquer, les PDF arrivés avant la recherche par les mots.'

    def add_arguments(self, parser):
        parser.add_argument('--appliquer', action='store_true', help='Écrit. Sans elle, compte seulement.')
        parser.add_argument('--company', help='Une seule société (slug ou id).')
        parser.add_argument('--lot', type=int, default=50, help='Documents par lot (50).')
        parser.add_argument('--apres', type=int, default=0, help='Reprend après ce document (id).')
        parser.add_argument('--limite', type=int, help="S'arrête après tant de documents.")

    def handle(self, *args, appliquer, company, lot, apres, limite, **options):
        if lot < 1 or (limite is not None and limite < 1):
            raise CommandError('--lot et --limite commencent à 1.')
        societe = self._societe(company)
        reste = pdf_existants.a_lire(societe).filter(document_id__gt=apres).count()
        self.stdout.write(f'{reste} PDF sans texte à ouvrir.')
        total, dernier = Counter(), apres
        try:
            for dernier, bilan in pdf_existants.lire(
                    appliquer=appliquer, company=societe, apres=apres, lot=lot, limite=limite):
                total += bilan
                self.stdout.write(
                    f'  jusqu’au document {dernier} : {sum(total.values())} ouverts, {total["lu"]} avec du texte')
                self.stdout.flush()
        except pdf_existants.StockageInjoignable as erreur:
            self._bilan(total, appliquer)
            raise CommandError(f'Stockage injoignable, arrêt. Reprendre avec --apres {dernier}. ({erreur})') from erreur
        self._bilan(total, appliquer)

    def _societe(self, company):
        from authentication.models import Company
        if not company:
            return None
        societe = Company.objects.filter(**({'pk': company} if company.isdigit() else {'slug': company})).first()
        if societe is None:
            raise CommandError(f'Société introuvable : {company}')
        return societe

    def _bilan(self, total, appliquer):
        self.stdout.write(f'{total["lu"]} {"lus" if appliquer else "seraient lus"}')
        for cle, libelle in LIGNES.items():
            if total[cle]:
                self.stdout.write(f'{total[cle]} {libelle}')
        if not appliquer:
            self.stdout.write('Rien n’a été écrit. Ajouter --appliquer pour écrire.')
