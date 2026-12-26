"""XSTK10 — Flux de casse / mise au rebut du stock.

Couvre :
  * `rebuter_produit` décrémente le stock, journalise motif + auteur +
    valeur perdue (coût moyen) dans un MouvementStock REBUT ;
  * un motif manquant / invalide est refusé ;
  * l'action `produits/{id}/rebuter/` (motif obligatoire) crée le rebut et
    renvoie la valeur perdue ;
  * un rebut respecte le garde XSTK8 (stock négatif refusé par défaut) ;
  * un rebut décrémente aussi l'emplacement source (N15) quand fourni ;
  * le rapport « pertes de la période » agrège quantité ET valeur par motif ;
  * l'endpoint du rapport est réservé admin (403 sinon).

Run:
    python manage.py test apps.stock.test_xstk10_rebut -v 2
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.roles.models import Role
from apps.stock.models import (
    EmplacementStock, MouvementStock, Produit,
)
from apps.stock.services import (
    ensure_emplacements, rapport_pertes, rebuter_produit,
)

User = get_user_model()


def _company(slug):
    return Company.objects.create(nom=slug, slug=slug)


def _user(company, username, permissions=None, role_legacy='responsable'):
    # Un Role fin n'est créé QUE si des permissions explicites sont passées :
    # sinon `is_admin_role`/`is_responsable` retombent sur
    # `'roles_gerer' in role.permissions` (False pour un rôle vide) au lieu du
    # repli légitime par `role_legacy` (ERR4, authentication/models.py).
    role = None
    if permissions is not None:
        role = Role.objects.create(
            company=company, nom=f'r-{username}', permissions=permissions)
    return User.objects.create_user(
        username=username, password='x', company=company, role=role,
        role_legacy=role_legacy)


def _api(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class Xstk10Base(TestCase):
    def setUp(self):
        self.company = _company('xstk10-co')
        self.user = _user(
            self.company, 'xstk10-user',
            permissions=['stock_modifier', 'stock_voir',
                         'prix_achat_voir',  # la réponse dit alors ce que ça coûte
                         'stock_magasin',  # rebut/découpe = le magasin
                         # ASTK17-20 (D-ASTK-3) : l'acheteur porte les codes achats.
                         'achats_commander', 'achats_receptionner',
                         'achats_payer', 'catalogue_prix_modifier'])
        self.admin = _user(
            self.company, 'xstk10-admin', role_legacy='admin')
        self.api = _api(self.user)
        self.admin_api = _api(self.admin)
        self.produit = Produit.objects.create(
            company=self.company, nom='Panneau X10', sku='PAN-X10',
            prix_achat=Decimal('1000'), prix_vente=Decimal('1500'),
            quantite_stock=10)


class TestRebuterProduitService(Xstk10Base):
    def test_rebut_decremente_stock_et_journalise(self):
        result = rebuter_produit(
            company=self.company, produit=self.produit, quantite=3,
            motif='casse', user=self.user)
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 7)
        mvt = result['mouvement']
        self.assertEqual(mvt.type_mouvement, MouvementStock.TypeMouvement.REBUT)
        self.assertEqual(mvt.motif_rebut, 'casse')
        self.assertEqual(mvt.created_by_id, self.user.id)
        self.assertEqual(result['valeur_perdue'], Decimal('3000'))

    def test_motif_invalide_refuse(self):
        with self.assertRaises(ValueError):
            rebuter_produit(
                company=self.company, produit=self.produit, quantite=1,
                motif='inconnu', user=self.user)

    def test_quantite_invalide_refusee(self):
        with self.assertRaises(ValueError):
            rebuter_produit(
                company=self.company, produit=self.produit, quantite=0,
                motif='casse', user=self.user)

    def test_rebut_respecte_garde_stock_negatif(self):
        with self.assertRaises(ValueError):
            rebuter_produit(
                company=self.company, produit=self.produit, quantite=99,
                motif='casse', user=self.user)
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 10)  # inchangé

    def test_rebut_decremente_emplacement_source(self):
        ensure_emplacements(self.company)
        depot_b = EmplacementStock.objects.create(
            company=self.company, nom='Dépôt B X10', is_principal=False,
            ordre=20)
        from apps.stock.models import StockEmplacement
        StockEmplacement.objects.create(
            company=self.company, produit=self.produit,
            emplacement=depot_b, quantite=4)
        rebuter_produit(
            company=self.company, produit=self.produit, quantite=2,
            motif='vol', user=self.user, emplacement=depot_b)
        se = StockEmplacement.objects.get(
            produit=self.produit, emplacement=depot_b)
        self.assertEqual(se.quantite, 2)

    def test_rebut_ne_touche_que_la_ligne_de_la_societe(self):
        """ENF18 — la ligne est cherchée AVEC la société (unicité
        `(company, produit, emplacement)`) : une ligne d'une autre société sur
        le même couple n'est ni lue ni décrémentée."""
        from apps.stock.models import StockEmplacement
        voisine = _company('xstk10-voisine')
        depot_b = EmplacementStock.objects.create(
            company=self.company, nom='Dépôt C X10', is_principal=False,
            ordre=21)
        propre = StockEmplacement.objects.create(
            company=self.company, produit=self.produit,
            emplacement=depot_b, quantite=4)
        etrangere = StockEmplacement.objects.create(
            company=voisine, produit=self.produit,
            emplacement=depot_b, quantite=9)
        rebuter_produit(
            company=self.company, produit=self.produit, quantite=2,
            motif='vol', user=self.user, emplacement=depot_b)
        propre.refresh_from_db()
        etrangere.refresh_from_db()
        self.assertEqual(propre.quantite, 2)
        self.assertEqual(etrangere.quantite, 9)


class TestRapportPertes(Xstk10Base):
    def test_rapport_agrege_quantite_et_valeur_par_motif(self):
        rebuter_produit(
            company=self.company, produit=self.produit, quantite=2,
            motif='casse', user=self.user)
        rebuter_produit(
            company=self.company, produit=self.produit, quantite=1,
            motif='perime', user=self.user)
        rapport = rapport_pertes(self.company)
        self.assertEqual(len(rapport), 1)
        entry = rapport[0]
        self.assertEqual(entry['quantite_totale'], 3)
        self.assertEqual(entry['valeur_totale'], Decimal('3000'))
        self.assertEqual(entry['par_motif']['casse']['quantite'], 2)
        self.assertEqual(entry['par_motif']['perime']['quantite'], 1)


class TestEndpoints(Xstk10Base):
    def test_endpoint_rebuter_cree_et_renvoie_valeur(self):
        resp = self.api.post(
            f'/api/django/stock/produits/{self.produit.id}/rebuter/',
            {'quantite': 3, 'motif': 'obsolete'}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        # prix_achat porte 2 décimales (DecimalField) : le rendu str() suit la
        # même convention monétaire que le reste de l'API (ex. `solde_du`
        # facture fournisseur) — 1000.00 × 3 = 3000.00, pas '3000'.
        self.assertEqual(resp.data['valeur_perdue'], '3000.00')
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 7)

    def test_le_magasin_rebute_et_decoupe_pas_le_technicien(self):
        """Un rebut et une découpe sortent du stock : le magasin seul. Le
        Technicien livré et un rôle sans ``stock_magasin`` reçoivent 403,
        stock inchangé."""
        from apps.roles.permissions_registre import (
            CANONICAL_SYSTEM_ROLES, RESPONSABLE_PERMISSIONS, TECHNICIEN_PERMISSIONS)
        coupe = Produit.objects.create(
            company=self.company, nom='Coupe X10', sku='CPE-X10',
            prix_achat=Decimal('100'), prix_vente=Decimal('150'),
            quantite_stock=0)
        sans = _user(self.company, 'xstk10-sans-mvt', permissions=[
            p for p in RESPONSABLE_PERMISSIONS
            if p not in ('stock_mouvement', 'stock_magasin')])
        tech = _user(self.company, 'xstk10-tech', role_legacy='normal',
                     permissions=list(TECHNICIEN_PERMISSIONS))
        self.assertNotIn('stock_modifier', tech.role.permissions)
        rebut = f'/api/django/stock/produits/{self.produit.id}/rebuter/'
        decoupe = '/api/django/stock/produits/decoupes/'
        scan = '/api/django/stock/scanner/mouvement/'
        corps_decoupe = {'produit_source': self.produit.id,
                         'quantite_consommee': 1, 'produit_cible': coupe.id,
                         'quantite_produite': 2}
        corps_scan = {'produit': self.produit.id, 'type_mouvement': 'entree',
                      'quantite': 1}
        api = _api(sans)
        for url, corps in ((rebut, {'quantite': 1, 'motif': 'casse'}),
                           (decoupe, corps_decoupe), (scan, corps_scan)):
            with self.subTest(role='sans stock_mouvement', url=url):
                self.assertEqual(api.post(url, corps, format='json')
                                 .status_code, 403)
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 10)
        api = _api(tech)
        for url, corps in ((rebut, {'quantite': 1, 'motif': 'casse'}),
                           (decoupe, corps_decoupe)):
            with self.subTest(role='Technicien', url=url):
                self.assertEqual(api.post(url, corps, format='json')
                                 .status_code, 403)
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 10)
        api = _api(_user(self.company, 'xstk10-magasin', role_legacy='normal',
                         permissions=list(dict(CANONICAL_SYSTEM_ROLES)['Magasinier'])))
        resp = api.post(rebut, {'quantite': 1, 'motif': 'casse'},
                        format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 9)
        resp = api.post(decoupe, corps_decoupe, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        resp = _api(tech).post(scan, corps_scan, format='json')
        self.assertEqual(resp.status_code, 403, resp.data)

    def test_endpoint_rebuter_sans_motif_400(self):
        resp = self.api.post(
            f'/api/django/stock/produits/{self.produit.id}/rebuter/',
            {'quantite': 1}, format='json')
        self.assertEqual(resp.status_code, 400)

    def test_endpoint_rebuter_entrees_malformees_400_jamais_500(self):
        # ENF11 : corps non objet, motif non texte, emplacement illisible,
        # référence de plus de 100 caractères = 400 (avant : 500).
        url = f'/api/django/stock/produits/{self.produit.id}/rebuter/'
        for corps in (
                [1, 2], {'quantite': 1, 'motif': 123},
                {'quantite': 1, 'motif': 'casse', 'emplacement': 'abc'},
                {'quantite': 1, 'motif': 'casse', 'emplacement': [1]},
                {'quantite': 1, 'motif': 'casse',
                 'reference_chantier': 'x' * 101},
                {'quantite': 1, 'motif': 'casse', 'reference_chantier': 5}):
            resp = self.api.post(url, corps, format='json')
            self.assertEqual(resp.status_code, 400, (corps, resp.data))
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 10)

    def test_endpoint_rebuter_stock_insuffisant_409(self):
        url = f'/api/django/stock/produits/{self.produit.id}/rebuter/'
        resp = self.api.post(url, {'quantite': 999, 'motif': 'casse'}, format='json')
        self.assertEqual(resp.status_code, 409)  # ENF11 : état du stock
        resp = self.api.post(url, {'quantite': 1, 'motif': 'casse', 'emplacement': 99999999},
                             format='json')
        self.assertEqual(resp.status_code, 404)  # casier inconnu de la société
        resp = self.api.post(url, {'quantite': 1, 'motif': 'inconnu'}, format='json')
        self.assertEqual(resp.status_code, 400)  # hors énumération publiée

    def test_endpoint_rapport_pertes_admin_only(self):
        rebuter_produit(
            company=self.company, produit=self.produit, quantite=2,
            motif='casse', user=self.user)
        resp = self.admin_api.get(
            '/api/django/stock/produits/rapport-pertes/')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data[0]['quantite_totale'], 2)

    def test_endpoint_rapport_pertes_non_admin_403(self):
        resp = self.api.get('/api/django/stock/produits/rapport-pertes/')
        self.assertEqual(resp.status_code, 403)
