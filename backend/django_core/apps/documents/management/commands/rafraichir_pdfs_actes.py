"""Refait les PDF rangés des actes émis ou signés dont le rendu a changé.

Un acte émis ou signé garde son contenu figé ; son PDF, lui, est rangé une
fois en GED (et partagé sur l'espace du client). Quand le RENDU change
(``contrats.rendu.NIVEAU_RENDU``), le PDF rangé est celui d'avant : cette
commande le refait depuis le contenu figé, sans toucher à ce contenu ni à sa
preuve. Lancée à chaque déploiement (``scripts/auto-deploy.sh``), en
best-effort ; idempotente (un PDF déjà au niveau n'est pas refait).

Exemple :
  python manage.py rafraichir_pdfs_actes
  python manage.py rafraichir_pdfs_actes --company 3
"""
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = ("Refait les PDF rangés des actes émis ou signés du dossier "
            "contractuel dont le rendu a changé.")

    def add_arguments(self, parser):
        parser.add_argument('--company', type=int, default=None,
                            help='Limiter à une société (id).')

    def handle(self, *args, **options):
        from apps.documents.contrats import services
        from apps.documents.contrats import types as T
        from apps.documents.models import ActeContractuel
        actes = (ActeContractuel.objects
                 .filter(statut__in=(T.EMIS, T.SIGNE))
                 .select_related('chantier', 'company').order_by('id'))
        if options['company']:
            actes = actes.filter(company_id=options['company'])
        refaits, en_echec = services.rafraichir_pdfs_ranges(actes.iterator())
        self.stdout.write('%d PDF refait(s), %d en échec.' % (refaits, en_echec))
