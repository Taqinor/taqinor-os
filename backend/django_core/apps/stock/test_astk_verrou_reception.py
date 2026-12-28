"""ASTK49 — double confirmation / double annulation d'une réception
fournisseur (et double validation d'un retour) : un seul effet.

Constat C-ASTK-010 (sondes BCF-6 et MVT-9) : ``confirm_reception_fournisseur``
et ``annuler_reception_confirmee`` testaient le statut sur l'instance PASSÉE.
Une 2e confirmation sur un objet périmé était acceptée (2 ENTREE, stock 8,
quantite_recue 8) ; une 2e annulation contre-passait encore (40→30→20).
Les instances périmées sont la simulation déterministe de la course.

Run :
    python manage.py test apps.stock.test_astk_verrou_reception -v 2
"""
import itertools
from datetime import timedelta
from decimal import Decimal
from io import StringIO
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.db import DatabaseError
from django.test import TestCase
from django.utils import timezone

from apps.stock.models import (
    BonCommandeFournisseur, Fournisseur, MouvementStock, Produit,
    ReceptionFournisseur, RetourFournisseur,
)
from apps.stock.services import (
    annuler_reception_confirmee, apply_retour_fournisseur,
    confirm_reception_fournisseur, facturer_reception,
)
from authentication.models import Company

User = get_user_model()
_seq = itertools.count(1)


class _Commandes(TestCase):
    """Une société, un article, des commandes et leurs réceptions."""

    def setUp(self):
        n = next(_seq)
        self.n = n
        self.company = Company.objects.create(
            slug=f'astk49-co-{n}', nom=f'ASTK49 Co {n}')
        self.user = User.objects.create_user(
            username=f'astk49-{n}', password='x', company=self.company,
            role_legacy='responsable')
        self.fournisseur = Fournisseur.objects.create(
            company=self.company, nom='Fournisseur ASTK49')
        self.produit = Produit.objects.create(
            company=self.company, nom='Onduleur ASTK49', sku=f'ASTK49-{n}',
            prix_vente=Decimal('2000'), prix_achat=Decimal('1200'),
            quantite_stock=0)

    def _bcf(self, quantite=10):
        bc = BonCommandeFournisseur.objects.create(
            company=self.company, reference=f'BCF-ASTK49-{next(_seq)}',
            fournisseur=self.fournisseur,
            statut=BonCommandeFournisseur.Statut.ENVOYE)
        ligne_cmd = bc.lignes.create(
            produit=self.produit, quantite=quantite,
            prix_achat_unitaire=Decimal('100'))
        return bc, ligne_cmd

    def _reception(self, bc, ligne_cmd, quantite):
        rec = ReceptionFournisseur.objects.create(
            company=self.company, reference=f'REC-ASTK49-{next(_seq)}',
            bon_commande=bc, statut=ReceptionFournisseur.Statut.BROUILLON,
            created_by=self.user)
        rec.lignes.create(
            ligne_commande=ligne_cmd, produit=self.produit, quantite=quantite)
        return rec


class VerrouReceptionTests(_Commandes):
    def test_annulation_brouillon_perimee_apres_confirmation_409(self):
        """AAPV11 — l'annulation de brouillon rejouée sur une instance lue
        AVANT la confirmation : refus (409), réception confirmée, stock 10 ;
        idem pour un retour validé entre-temps ; brouillon frais : annulé."""
        from apps.stock.erreurs_achats import EtatIncompatible
        from apps.stock.services import (
            annuler_reception_brouillon, annuler_receptions_brouillon_bcf,
            annuler_retour_brouillon,
        )
        bc, ligne_cmd = self._bcf(10)
        rec = self._reception(bc, ligne_cmd, 10)
        perimee = ReceptionFournisseur.objects.get(pk=rec.pk)
        confirm_reception_fournisseur(rec, self.user)
        with self.assertRaises(EtatIncompatible):
            annuler_reception_brouillon(perimee)
        rec.refresh_from_db()
        self.assertEqual(rec.statut, ReceptionFournisseur.Statut.CONFIRME)
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 10)
        self.assertEqual(annuler_receptions_brouillon_bcf(bc), 0)
        rec.refresh_from_db()
        self.assertEqual(rec.statut, ReceptionFournisseur.Statut.CONFIRME)

        retour = RetourFournisseur.objects.create(
            company=self.company, reference=f'RET-AAPV11-{self.n}',
            fournisseur=self.fournisseur, bon_commande=bc)
        retour.lignes.create(produit=self.produit, quantite=4)
        retour_perime = RetourFournisseur.objects.get(pk=retour.pk)
        apply_retour_fournisseur(retour, self.user)
        with self.assertRaises(EtatIncompatible):
            annuler_retour_brouillon(retour_perime)
        retour.refresh_from_db()
        self.assertEqual(retour.statut, RetourFournisseur.Statut.VALIDE)
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 6)

        frais = self._reception(bc, ligne_cmd, 1)
        annuler_reception_brouillon(frais)
        frais.refresh_from_db()
        self.assertEqual(frais.statut, ReceptionFournisseur.Statut.ANNULE)

    def test_double_confirmation(self):
        bc, ligne_cmd = self._bcf(10)
        rec = self._reception(bc, ligne_cmd, 4)
        a = ReceptionFournisseur.objects.get(pk=rec.pk)
        b = ReceptionFournisseur.objects.get(pk=rec.pk)  # instance périmée

        confirm_reception_fournisseur(a, self.user)
        with self.assertRaisesMessage(ValueError, 'déjà confirmée'):
            confirm_reception_fournisseur(b, self.user)

        self.produit.refresh_from_db()
        ligne_cmd.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 4)
        self.assertEqual(ligne_cmd.quantite_recue, 4)
        self.assertEqual(MouvementStock.objects.filter(
            produit=self.produit, reference=rec.reference,
            type_mouvement=MouvementStock.TypeMouvement.ENTREE).count(), 1)

    def test_double_annulation(self):
        Produit.objects.filter(pk=self.produit.pk).update(quantite_stock=30)
        bc, ligne_cmd = self._bcf(10)
        rec = self._reception(bc, ligne_cmd, 10)
        confirm_reception_fournisseur(rec, self.user)
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 40)
        a = ReceptionFournisseur.objects.get(pk=rec.pk)
        b = ReceptionFournisseur.objects.get(pk=rec.pk)  # instance périmée

        annuler_reception_confirmee(a, self.user)
        with self.assertRaisesMessage(ValueError, 'déjà annulée'):
            annuler_reception_confirmee(b, self.user)

        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 30)
        self.assertEqual(MouvementStock.objects.filter(
            produit=self.produit,
            reference=f'ANNUL-{rec.reference}').count(), 1)
        ligne_cmd.refresh_from_db()
        self.assertEqual(ligne_cmd.quantite_recue, 0)

    def test_double_validation_retour(self):
        Produit.objects.filter(pk=self.produit.pk).update(quantite_stock=10)
        retour = RetourFournisseur.objects.create(
            company=self.company, reference=f'RET-ASTK49-{self.n}',
            fournisseur=self.fournisseur)
        retour.lignes.create(produit=self.produit, quantite=3)
        a = RetourFournisseur.objects.get(pk=retour.pk)
        b = RetourFournisseur.objects.get(pk=retour.pk)  # instance périmée

        apply_retour_fournisseur(a, self.user)
        with self.assertRaisesMessage(ValueError, 'brouillon'):
            apply_retour_fournisseur(b, self.user)

        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 7)
        self.assertEqual(MouvementStock.objects.filter(
            produit=self.produit, reference=retour.reference).count(), 1)


class ReceptionsSansProvisionTests(_Commandes):
    """ASTK353 — la commande compte les provisions perdues, sans rien écrire."""

    def setUp(self):
        super().setUp()
        self.receptions = []
        for _ in range(3):
            bc, ligne = self._bcf(10)
            self.receptions.append(confirm_reception_fournisseur(self._reception(bc, ligne, 5), self.user))

    def _dire(self):
        sortie = StringIO()
        call_command('lister_receptions_sans_provision', stdout=sortie)
        return sortie.getvalue()

    def test_liste_la_provision_perdue_et_ne_repare_rien(self):
        self.assertIn('Total : 0 réception(s) sans provision', self._dire())
        perdue = self.receptions[1]
        perdue.installations_gr_ir.all().delete()
        for _ in range(2):  # relancée : la même liste, rien n'a été écrit
            dit = self._dire()
            self.assertIn(f'{self.company.pk} ; {perdue.reference} ; ', dit)
            self.assertIn(f'{perdue.bon_commande.reference} ; 500.00 ; non facturée ; à regarder', dit)
            self.assertIn('Total : 1 réception(s) sans provision', dit)
            self.assertNotIn(f'{self.receptions[0].reference} ;', dit)
            self.assertNotIn('Fournisseur ASTK49', dit)
        self.assertFalse(perdue.installations_gr_ir.exists())

    def test_une_reception_d_avant_les_provisions_est_dite_a_part(self):
        ancienne = self.receptions[0]
        ancienne.installations_gr_ir.all().delete()
        MouvementStock.objects.filter(reference=ancienne.reference).update(date=timezone.now() - timedelta(days=400))
        self.assertIn('avant la première provision connue', self._dire())

    def test_un_brouillon_ancien_confirme_depuis_reste_a_regarder(self):
        perdue = self.receptions[0]
        perdue.installations_gr_ir.all().delete()
        ReceptionFournisseur.objects.filter(pk=perdue.pk).update(date_creation=timezone.now() - timedelta(days=400))
        self.assertIn('à regarder', self._dire())

    def test_la_facture_se_juge_par_reception(self):
        bc, ligne = self._bcf(10)
        deux = [confirm_reception_fournisseur(self._reception(bc, ligne, q), self.user) for q in (4, 6)]
        facturer_reception(self.company, self.user, deux[0])
        for reception in deux:
            reception.installations_gr_ir.all().delete()
        dit = self._dire()
        self.assertIn(f'{bc.reference} ; 400.00 ; facturée ; ', dit)
        self.assertIn(f'{bc.reference} ; 600.00 ; non facturée ; ', dit)

    def test_la_base_refuse_toute_ecriture_pendant_la_commande(self):
        from apps.stock.management.commands import lister_receptions_sans_provision as module

        def ecrire(_commande):
            Fournisseur.objects.create(company=self.company, nom='Écrit')

        with mock.patch.object(module.Command, '_lister', ecrire), self.assertRaisesMessage(DatabaseError, 'read-only'):
            self._dire()
        self.assertFalse(Fournisseur.objects.filter(nom='Écrit').exists())
