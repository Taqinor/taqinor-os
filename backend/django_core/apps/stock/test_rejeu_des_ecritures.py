"""Rejeu : même ``Idempotency-Key`` et même corps = un seul effet, même réponse.

La sortie de plusieurs articles, l'annulation d'un geste et la réception ont
leur test à côté de leur route."""
from apps.stock.models import BonCommandeFournisseur, Fournisseur, MouvementStock, PointAVerifier
from apps.stock.models_gestes import GesteStock, PreparationChargement
from apps.stock.services import record_stock_movement
from apps.stock.services_a_verifier import inscrire_point
from apps.stock.test_gestes_camionnette import BaseGestes

STOCK = '/api/django/stock/'


class RejeuDesEcrituresTests(BaseGestes):
    def setUp(self):
        super().setUp()
        self.chef = self.compte('chef', [
            'stock_voir', 'stock_magasin', 'stock_modifier', 'stock_mouvement', 'achats_commander'])
        self.chef.role_legacy = 'admin'
        self.chef.save(update_fields=['role_legacy'])

    def deux_fois(self, route, corps, methode='post'):
        envoyer = getattr(self.api(self.chef), methode)
        premiere, rejouee = [
            envoyer(STOCK + route, corps, format='json', HTTP_IDEMPOTENCY_KEY='rejeu-1') for _ in range(2)]
        self.assertLess(premiere.status_code, 300, premiere.data)
        self.assertEqual((rejouee.status_code, rejouee.data), (premiere.status_code, premiere.data))

    def stock(self):
        self.panneau.refresh_from_db()
        return self.panneau.quantite_stock

    def test_charger_puis_rendre(self):
        lignes = [{'produit': self.panneau.pk, 'quantite': 2}]
        self.deux_fois('gestes/charger/', {'destination': self.van.pk, 'lignes': lignes})
        self.deux_fois('gestes/rendre/', {'source': self.van.pk, 'destination': self.depot.pk, 'lignes': lignes})
        self.assertEqual(GesteStock.objects.count(), 2)

    def test_annuler_un_mouvement(self):
        mouvement = record_stock_movement(
            company=self.co, produit=self.panneau, type_mouvement='entree', quantite=3,
            quantite_avant=148, quantite_apres=151, reference='', note='', created_by=self.chef)
        self.deux_fois(f'mouvements/{mouvement.pk}/annuler/', {})
        self.assertEqual(MouvementStock.objects.count(), 2)

    def test_preparer(self):
        self.villa.bom = [{'produit_id': self.panneau.pk, 'designation': 'Panneau', 'quantite': 2.0}]
        self.villa.save(update_fields=['bom'])
        self.deux_fois('gestes/preparer/', {
            'installation': self.villa.pk, 'produit': self.panneau.pk, 'pret': True})
        self.assertEqual(PreparationChargement.objects.count(), 1)

    def test_regler_un_point(self):
        point = inscrire_point(company=self.co, type='sortie_au_dela', message='À voir', produit=self.panneau,
                               quantite=1, user=self.chef)
        self.deux_fois(f'a-verifier/{point.pk}/regler/', {'note': 'vu'})
        self.assertFalse(PointAVerifier.objects.filter(regle_le=None).exists())

    def test_regler_un_lieu(self):
        self.deux_fois(f'lieux/{self.atelier.pk}/', {}, 'patch')

    def test_confirmer_un_envoi(self):
        fournisseur = Fournisseur.objects.create(company=self.co, nom='Grossiste')
        bon = BonCommandeFournisseur.objects.create(
            company=self.co, reference='BCF-REJEU', fournisseur=fournisseur)
        bon.lignes.create(produit=self.panneau, quantite=1, prix_achat_unitaire=1)
        self.deux_fois(f'bons-commande-fournisseur/{bon.pk}/confirmer-envoi/', {'canal': 'telephone'})

    def test_un_seul_rebut_par_article(self):
        self.deux_fois(f'produits/{self.panneau.pk}/rebuter/', {'quantite': 1, 'motif': 'casse'})
        self.assertEqual(self.stock(), 147)

    def test_un_seul_mouvement_de_rebut(self):
        self.deux_fois('mouvements-rebut/', {'produit': self.panneau.pk, 'quantite': 1, 'motif': 'casse'})
        self.assertEqual(self.stock(), 147)
