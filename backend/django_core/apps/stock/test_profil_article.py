"""Nom court, rangement, prix d'achat moyen, « ne plus prévenir » et filtre par
lieu (forme : ``contract_samples/article_stock.json``)."""
import json
from decimal import Decimal
from pathlib import Path

from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.installations.models_bin_location import BinAffectation, BinLocation
from apps.roles.models import Role
from apps.stock.models import EmplacementStock, Produit, StockEmplacement
from apps.stock.models_gestes import ProfilArticle
from apps.stock.profil_article import noms_courts
from apps.stock.services import ensure_emplacements, previsions_reappro, produits_a_reapprovisionner
from apps.stock.test_quantites_uniques import PRODUITS, Base, User
from authentication.models import Company


class ProfilBase(Base):
    def api_sans_prix(self):
        role = Role.objects.create(company=self.company, nom='pa-lecteur', permissions=['stock_voir'])
        user = User.objects.create_user(
            username='pa-lecteur', password='x', company=self.company, role=role,
            role_legacy='normal')
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def patch(self, produit, corps):
        return self.api.patch(f'{PRODUITS}{produit.pk}/', corps, format='json')

    def liste(self, **params):
        reponse = self.api.get(PRODUITS, params)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        data = reponse.json()
        lignes = data['results'] if isinstance(data, dict) else data
        return {li['id']: li for li in lignes}

    def depot(self):
        ensure_emplacements(self.company)
        return EmplacementStock.objects.get(company=self.company, is_principal=True)

    def casier(self, produit, quantite, code, allee=None, casier=None, emplacement=None):
        lieu = emplacement or self.depot()
        bac = BinLocation.objects.create(
            company=self.company, emplacement=lieu, code=code, allee=allee, casier=casier)
        BinAffectation.objects.create(company=self.company, bin=bac, produit=produit, quantite=quantite)

    def echantillon(self):
        chemin = Path(__file__).parent / 'contract_samples' / 'article_stock.json'
        return json.loads(chemin.read_text(encoding='utf-8'))


class NomCourtTests(ProfilBase):
    def test_nom_complet_a_defaut_puis_ecriture_et_effacement(self):
        produit = self.article('Onduleur réseau Huawei 6 kW', 5, 1)
        self.assertEqual(self.fiche(produit)['nom_court'], 'Onduleur réseau Huawei 6 kW')

        reponse = self.patch(produit, {'nom_court': '  Huawei 6 kW '})
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(reponse.data['nom_court'], 'Huawei 6 kW')
        self.assertEqual(ProfilArticle.objects.get(produit=produit).company, self.company)
        self.assertEqual(self.liste()[produit.pk]['nom_court'], 'Huawei 6 kW')

        self.assertEqual(self.patch(produit, {'nom_court': ''}).data['nom_court'], produit.nom)
        self.assertEqual(ProfilArticle.objects.get(produit=produit).nom_court, '')

    def test_refus(self):
        produit = self.article('Cable', 5, 1)
        for corps in ({'nom_court': 'x' * 61}, {'nom_court': 'a\nb'}, {'sans_seuil': 'true'}):
            reponse = self.patch(produit, corps)
            self.assertEqual(reponse.status_code, 400, corps)
            self.assertIn(next(iter(corps)), reponse.content.decode())
        refus = self.api_sans_prix().patch(f'{PRODUITS}{produit.pk}/', {'nom_court': 'x'}, format='json')
        self.assertEqual(refus.status_code, 403)
        self.assertFalse(ProfilArticle.objects.filter(produit=produit).exists())

    def test_noms_courts_en_une_requete_et_bornes_a_la_societe(self):
        a, b = self.article('Article A', 1, 1), self.article('Article B', 1, 1)
        self.patch(a, {'nom_court': 'A'})
        ailleurs = Company.objects.create(nom='pa-b', slug='pa-b')
        etranger = Produit.objects.create(company=ailleurs, nom='x', sku='x', prix_vente=1)
        with self.assertNumQueries(1):
            noms = noms_courts(self.company, [a.pk, b.pk, etranger.pk])
        self.assertEqual(noms, {a.pk: 'A', b.pk: 'Article B'})
        self.assertEqual(self.patch(etranger, {'nom_court': 'vol'}).status_code, 404)

    def test_un_profil_n_empeche_pas_de_supprimer_la_fiche(self):
        produit = Produit.objects.create(company=self.company, nom='Jamais utilisé', sku='JU', prix_vente=1)
        ProfilArticle.objects.create(company=self.company, produit=produit, nom_court='JU')
        admin = User.objects.create_user(
            username='pa-admin', password='x', company=self.company, role_legacy='admin')
        self.api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(admin)}')
        reponse = self.api.delete(f'{PRODUITS}{produit.pk}/')
        self.assertEqual(reponse.status_code, 204, reponse.content)
        self.assertFalse(Produit.objects.filter(pk=produit.pk).exists())


class RangementEtCoutTests(ProfilBase):
    def test_rangement_le_casier_le_plus_fourni_du_depot(self):
        produit, nu = self.article('Onduleur', 9, 1), self.article('Sans casier', 9, 1)
        self.depot()
        camion = EmplacementStock.objects.create(company=self.company, nom='Camion')
        self.casier(produit, 20, 'C-01', allee='C', casier='C1', emplacement=camion)
        self.casier(produit, 0, 'A-01', allee='A', casier='A1')
        self.casier(produit, 2, 'D-01', allee='D', casier='D1')
        self.casier(produit, 5, 'B-01', allee='B', casier='B1')
        self.assertEqual(self.fiche(produit)['rangement'], 'allée B, B1')
        lignes = self.liste()
        self.assertEqual((lignes[produit.pk]['rangement'], lignes[nu.pk]['rangement']),
                         ('allée B, B1', None))

    def test_les_cles_de_la_fiche_et_de_la_liste(self):
        produit = self.article('Onduleur', 9, 1)
        attendu = self.echantillon()
        fiche = self.fiche(produit)
        self.assertLessEqual(set(attendu['exemple']), set(fiche))
        ligne = self.liste()[produit.pk]
        self.assertLessEqual(set(attendu['liste']['cles_neuves']), set(ligne))
        for cle in attendu['liste']['cles_absentes']:
            self.assertNotIn(cle, ligne)

    def test_cout_moyen_sur_la_fiche_seule_et_avec_le_droit(self):
        produit = self.article('Onduleur', 9, 1)
        self.assertEqual(Decimal(self.fiche(produit)['cout_moyen']), Decimal('5'))
        self.assertNotIn('cout_moyen', self.patch(produit, {'nom_court': 'O'}).data)
        lecture = self.api_sans_prix().get(f'{PRODUITS}{produit.pk}/')
        self.assertEqual(lecture.status_code, 200)
        self.assertNotIn('cout_moyen', lecture.data)
        self.assertNotIn('prix_achat', lecture.data)

    def test_cout_inconnu_vaut_null(self):
        produit = Produit.objects.create(
            company=self.company, nom='Sans prix', sku='SP', prix_vente=1, prix_achat=0)
        self.assertIsNone(self.fiche(produit)['cout_moyen'])


class SansSeuilTests(ProfilBase):
    def test_ne_plus_prevenir(self):
        muet = self.article('Muet', 1, 10)
        temoin = self.article('Temoin', 1, 10)
        jamais = self.article('Jamais regle', 3, 0)
        reponse = self.patch(muet, {'sans_seuil': True})
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(self.patch(jamais, {'sans_seuil': True}).data['etat_stock'], 'bon')

        lignes = self.liste()
        ligne = lignes[muet.pk]
        self.assertEqual(
            (ligne['sans_seuil'], ligne['etat_stock'], ligne['is_low_stock'],
             ligne['is_low_stock_disponible'], ligne['quantite_suggeree']),
            (True, 'bon', False, False, 0))
        self.assertEqual(lignes[temoin.pk]['etat_stock'], 'a_commander')
        compteurs = self.api.get(f'{PRODUITS}compteurs/').json()
        self.assertEqual((compteurs['bon'], compteurs['a_commander'], compteurs['seuil_a_definir']), (2, 1, 0))
        self.assertEqual(set(self.liste(etat='bon')), {muet.pk, jamais.pk})
        self.assertEqual([b['produit_id'] for b in produits_a_reapprovisionner(self.company)], [temoin.pk])
        self.assertNotIn(muet.pk, [p.get('produit_id') for p in previsions_reappro(self.company)])

        self.assertEqual(self.patch(muet, {'sans_seuil': False}).data['etat_stock'], 'a_commander')

    def test_disponible_negatif_reste_a_commander(self):
        produit = self.article('Negatif', 0, 0, promis=2)
        self.assertEqual(self.patch(produit, {'sans_seuil': True}).data['etat_stock'], 'a_commander')


class FiltreParLieuTests(ProfilBase):
    def setUp(self):
        super().setUp()
        self.principal = self.depot()
        self.camion = EmplacementStock.objects.create(company=self.company, nom='Camion')
        self.au_depot = self.article('Au depot', 5, 1)
        self.au_camion = self.article('Au camion', 3, 10)
        self.partage = self.article('Partage', 8, 1)
        StockEmplacement.objects.create(
            company=self.company, produit=self.au_camion, emplacement=self.camion, quantite=3)
        StockEmplacement.objects.create(
            company=self.company, produit=self.partage, emplacement=self.camion, quantite=2)

    def test_par_lieu_depot_compris(self):
        self.assertEqual(set(self.liste(emplacement=self.principal.pk)), {self.au_depot.pk, self.partage.pk})
        self.assertEqual(set(self.liste(emplacement=self.camion.pk)), {self.au_camion.pk, self.partage.pk})

    def test_combine_avec_etat_et_recherche(self):
        self.assertEqual(set(self.liste(emplacement=self.camion.pk, etat='a_commander')), {self.au_camion.pk})
        self.assertEqual(set(self.liste(emplacement=self.camion.pk, search='Partage')), {self.partage.pk})

    def test_lieu_inconnu_ou_etranger(self):
        ailleurs = Company.objects.create(nom='pa-c', slug='pa-c')
        etranger = EmplacementStock.objects.create(company=ailleurs, nom='Ailleurs')
        for valeur in (etranger.pk, 999999, 'abc'):
            reponse = self.api.get(PRODUITS, {'emplacement': valeur})
            self.assertEqual(reponse.status_code, 400, valeur)
            self.assertIn('emplacement', reponse.json())
