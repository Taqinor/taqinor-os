"""ASTK353 — les réceptions confirmées restées sans provision (GR/IR).

Avant ASTK347, deux confirmations au même instant pouvaient faire disparaître la
provision en silence. Cette commande COMPTE et LISTE : aucune écriture, aucune
file, aucun signal, aucun sélecteur ; des lectures directes dans une transaction
que PostgreSQL tient en lecture seule. Elle ne répare rien.

    python manage.py lister_receptions_sans_provision
"""
from collections import defaultdict
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import connection, transaction
from django.utils import timezone

from apps.installations.models_gr_ir import ReceptionNonFacturee


class Command(BaseCommand):
    help = 'Liste (lecture seule) les réceptions confirmées sans provision ; ne répare rien.'

    def handle(self, *args, **options):
        with transaction.atomic():
            with connection.cursor() as curseur:
                curseur.execute('SET TRANSACTION READ ONLY')
            self._lister()

    def _lister(self):
        receptions = ReceptionNonFacturee._meta.get_field('reception').related_model
        factures = ReceptionNonFacturee._meta.get_field('facture').related_model
        provisions = ReceptionNonFacturee.objects.filter(reception__isnull=False)
        # Par société : la provision automatique la plus ancienne. Avant elle, l'absence est normale.
        premieres = {}
        for company_id, le in provisions.order_by('date_creation').values_list(
                'company_id', 'date_creation'):
            premieres.setdefault(company_id, le)
        manquantes = list(
            receptions.objects.filter(statut='confirme', bon_commande__isnull=False)
            .exclude(pk__in=provisions.values('reception_id'))
            .select_related('bon_commande').prefetch_related('lignes__ligne_commande').order_by('company_id', 'pk'))
        facturees = set(factures.objects.filter(
            bon_commande_id__in={r.bon_commande_id for r in manquantes}).values_list('bon_commande_id', flat=True))
        total, vides, montants = 0, 0, defaultdict(Decimal)
        self.stdout.write('LECTURE SEULE : rien n’est écrit ni réparé.')
        self.stdout.write('société ; réception ; date ; commande ; provision HT manquante ; facturée ? ; période')
        for reception in manquantes:
            montant, entrees = self._montant(reception)
            if not entrees:
                vides += 1  # rien n'est entré : aucune provision n'était due
                continue
            premiere = premieres.get(reception.company_id)
            periode = 'à regarder' if premiere and reception.date_creation >= premiere else 'avant les provisions'
            facturee = 'facturée' if reception.bon_commande_id in facturees else 'non facturée'
            total += 1
            montants[periode, facturee] += montant
            jour = reception.date_reception or timezone.localdate(reception.date_creation)
            self.stdout.write(
                f'{reception.company_id} ; {reception.reference} ; {jour.isoformat()} ; '
                f'{reception.bon_commande.reference} ; {montant:.2f} ; {facturee} ; {periode}')
        self.stdout.write(f'Total : {total} réception(s) sans provision ; {vides} sans rien d’entré, non comptée(s).')
        for (periode, facturee), montant in sorted(montants.items()):
            self.stdout.write(f'  {periode}, {facturee} : {montant:.2f} HT')

    @staticmethod
    def _montant(reception):
        """La règle de ``provisionner_gr_ir_reception`` : quantité entrée × prix de la commande."""
        montant, entrees = Decimal('0'), 0
        for ligne in reception.lignes.all():
            entree = ligne.quantite if ligne.quantite_appliquee is None else ligne.quantite_appliquee
            if int(entree or 0) > 0:
                entrees += 1
                prix = ligne.ligne_commande.prix_achat_unitaire if ligne.ligne_commande else None
                montant += int(entree) * (prix or Decimal('0'))
        return montant, entrees
