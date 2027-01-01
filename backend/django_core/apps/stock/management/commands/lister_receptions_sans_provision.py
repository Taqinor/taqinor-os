"""ASTK353 — les réceptions confirmées restées sans provision (GR/IR).

Avant ASTK347, deux confirmations au même instant pouvaient faire disparaître la
provision en silence. Cette commande COMPTE et LISTE : aucune écriture, aucune
file, aucun signal, aucun sélecteur ; des lectures directes dans une transaction
que PostgreSQL tient en lecture seule. Elle ne répare rien.

    python manage.py lister_receptions_sans_provision
"""
import re
from collections import defaultdict
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import connection, transaction
from django.db.models import Min
from django.utils import timezone

from apps.stock.models import FactureFournisseur, MouvementStock, ReceptionFournisseur


class Command(BaseCommand):
    help = 'Liste (lecture seule) les réceptions confirmées sans provision ; ne répare rien.'

    def handle(self, *args, **options):
        with transaction.atomic():
            with connection.cursor() as curseur:
                curseur.execute('SET TRANSACTION READ ONLY')
            self._lister()

    def _lister(self):
        # Avant la toute première provision connue, l'absence est normale. Une seule date pour
        # toutes les sociétés : la plus ancienne provision d'une société a pu être perdue.
        premiere = ReceptionFournisseur.objects.filter(
            installations_gr_ir__isnull=False).aggregate(le=Min('installations_gr_ir__date_creation'))['le']
        manquantes = list(
            ReceptionFournisseur.objects.filter(
                statut=ReceptionFournisseur.Statut.CONFIRME, bon_commande__isnull=False,
                installations_gr_ir__isnull=True)
            .select_related('bon_commande').prefetch_related('lignes__ligne_commande', 'factures_issues')
            .order_by('company_id', 'pk'))
        # La confirmation n'est pas datée sur la réception : l'entrée en stock l'est.
        entrees_le = {
            (company_id, reference): le for company_id, reference, le in MouvementStock.objects.filter(
                type_mouvement=MouvementStock.TypeMouvement.ENTREE,
                reference__in=[r.reference for r in manquantes]).order_by()
            .values_list('company_id', 'reference').annotate(Min('date'))}
        # Une facture d'avant le lien direct nomme sa réception dans sa note.
        anciennes = list(FactureFournisseur.objects.filter(
            reception__isnull=True, note__startswith='Facture réception ').values_list('company_id', 'note'))
        total, vides, montants = 0, 0, defaultdict(Decimal)
        self.stdout.write('LECTURE SEULE : rien n’est écrit ni réparé.')
        premier_jour = timezone.localdate(premiere) if premiere else None
        self.stdout.write(f'Première provision connue : {premier_jour or "aucune"}')
        self.stdout.write('société ; réception ; date ; commande ; provision HT manquante ; facturée ? ; période')
        for reception in manquantes:
            montant, entrees = self._montant(reception)
            if not entrees:
                vides += 1  # rien n'est entré : aucune provision n'était due
                continue
            confirmee = entrees_le.get((reception.company_id, reception.reference), reception.date_mise_a_jour)
            periode = ('à regarder' if premier_jour and timezone.localdate(confirmee) >= premier_jour
                       else 'avant la première provision connue')
            facturee = 'facturée' if reception.factures_issues.all() or any(
                company_id == reception.company_id
                and re.match(rf'Facture réception {re.escape(reception.reference)}(?!\w|-\w)', note)
                for company_id, note in anciennes) else 'non facturée'
            total += 1
            montants[periode, facturee] += montant
            jour = reception.date_reception or timezone.localdate(confirmee)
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
