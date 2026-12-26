"""ASTK207 (C-ASTK-053, MVT-21) — UNE quantité suggérée pour trois lectures.

Reproduction MVT-21 : produit stock 2, seuil 8, quantite_reappro_cible 20, un
BCF ouvert de 5. AVANT : a-reapprovisionner = 13, previsions-reappro = 20
(cible brute), catalogue « ~5 » (seuil × 2 − stock, calcul front). APRÈS :
les trois lisent `quantite_suggeree_nette` → 13.

Run :
    python manage.py test apps.stock.test_astk_qte_suggeree -v 2
"""
import datetime
import json
from decimal import Decimal
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from authentication.models import Company
from apps.crm.models import Client
from apps.installations.models import Installation, StockReservation
from apps.stock.models import (
    BonCommandeFournisseur, ConditionnementProduit, Fournisseur,
    LigneBonCommandeFournisseur, MouvementStock, Produit,
)
from apps.stock.services import quantite_suggeree_nette

User = get_user_model()
ECHANTILLONS = Path(__file__).resolve().parent / 'contract_samples'


class QteSuggereeTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='astk207', slug='astk207')
        self.admin = User.objects.create_user(
            username='astk207-admin', password='x', company=self.company,
            role_legacy='admin')
        self.api = APIClient()
        self.api.force_authenticate(self.admin)
        self.fournisseur = Fournisseur.objects.create(
            company=self.company, nom='Fournisseur ASTK207')
        self.produit = Produit.objects.create(
            company=self.company, nom='Onduleur ASTK207', sku='ASTK207-OND',
            prix_vente=Decimal('3000'), prix_achat=Decimal('1500'),
            quantite_stock=2, seuil_alerte=8, quantite_reappro_cible=20)
        bc = BonCommandeFournisseur.objects.create(
            company=self.company, reference='BCF-ASTK207-1',
            fournisseur=self.fournisseur,
            statut=BonCommandeFournisseur.Statut.ENVOYE)
        LigneBonCommandeFournisseur.objects.create(
            bon_commande=bc, produit=self.produit, quantite=5,
            prix_achat_unitaire=Decimal('1500'), quantite_recue=0)
        # Une sortie récente : le produit entre dans previsions-reappro.
        mvt = MouvementStock.objects.create(
            company=self.company, produit=self.produit,
            type_mouvement=MouvementStock.TypeMouvement.SORTIE,
            quantite=4, quantite_avant=6, quantite_apres=2,
            reference='SORTIE-ASTK207')
        MouvementStock.objects.filter(pk=mvt.pk).update(
            date=timezone.now() - datetime.timedelta(days=10))

    def _reappro(self):
        resp = self.api.get('/api/django/stock/produits/a-reapprovisionner/')
        self.assertEqual(resp.status_code, 200, resp.content)
        return next(i for i in resp.json()
                    if i['produit_id'] == self.produit.id)

    def _previsions(self):
        resp = self.api.get('/api/django/stock/produits/previsions-reappro/')
        self.assertEqual(resp.status_code, 200, resp.content)
        return next(i for i in resp.json()
                    if i['produit_id'] == self.produit.id)

    def _catalogue(self):
        resp = self.api.get(f'/api/django/stock/produits/{self.produit.id}/')
        self.assertEqual(resp.status_code, 200, resp.content)
        return resp.json()

    def test_trois_lectures_meme_valeur(self):
        self.assertEqual(self._reappro()['quantite_suggere'], 13)
        self.assertEqual(self._reappro()['quantite_suggeree'], 13)
        self.assertEqual(self._previsions()['quantite_suggeree'], 13)
        self.assertEqual(self._catalogue()['quantite_suggeree'], 13)
        self.assertEqual(
            quantite_suggeree_nette(self.company, self.produit), 13)

    def test_previsions_retranche_disponible_et_en_commande(self):
        item = self._previsions()
        self.assertEqual(item['cible'], 20)
        self.assertEqual(item['disponible'], 2)
        self.assertEqual(item['en_commande'], 5)

    def test_sans_cible_repli_seuil_double(self):
        Produit.objects.filter(pk=self.produit.pk).update(
            quantite_reappro_cible=0)
        self.produit.refresh_from_db()
        # 8 × 2 − 2 − 5 = 9
        self.assertEqual(self._reappro()['quantite_suggere'], 9)
        self.assertEqual(self._catalogue()['quantite_suggeree'], 9)
        self.assertEqual(
            quantite_suggeree_nette(self.company, self.produit), 9)

    def test_en_route_qui_couvre_le_seuil_rien_n_est_propose(self):
        # D18 : 2 disponibles + 5 en route couvrent le seuil 6.
        Produit.objects.filter(pk=self.produit.pk).update(seuil_alerte=6)
        proposes = self.api.get('/api/django/stock/produits/a-reapprovisionner/').json()
        self.assertEqual(proposes, [])
        fiche = self._catalogue()
        self.assertEqual((fiche['etat_stock'], fiche['quantite_suggeree']), ('bas_en_route', 0))
        refus = self.api.post('/api/django/stock/produits/generer-bcf-reappro/', {}, format='json')
        self.assertEqual(refus.status_code, 409, refus.content)

    def test_jamais_negative(self):
        Produit.objects.filter(pk=self.produit.pk).update(quantite_stock=40)
        self.assertEqual(self._catalogue()['quantite_suggeree'], 0)

    def test_liste_sans_requete_par_produit(self):
        for n in range(5):
            Produit.objects.create(
                company=self.company, nom=f'P{n}', sku=f'ASTK207-P{n}',
                prix_vente=Decimal('10'), prix_achat=Decimal('5'),
                quantite_stock=1, seuil_alerte=3)
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        with CaptureQueriesContext(connection) as avec_6:
            self.api.get('/api/django/stock/produits/?page_size=200')
        for n in range(5, 15):
            Produit.objects.create(
                company=self.company, nom=f'P{n}', sku=f'ASTK207-P{n}',
                prix_vente=Decimal('10'), prix_achat=Decimal('5'),
                quantite_stock=1, seuil_alerte=3)
        with CaptureQueriesContext(connection) as avec_16:
            self.api.get('/api/django/stock/produits/?page_size=200')
        # Le champ quantite_suggeree n'ajoute aucune requête PAR produit.
        requetes_profil = [
            q for q in avec_16.captured_queries
            if 'profilsaisonnier' in q['sql'].lower()]
        self.assertLessEqual(len(requetes_profil), 1)
        self.assertGreater(len(avec_6.captured_queries), 0)


class ArrondiEtPasCetteFoisTests(TestCase):
    """La planche : 160 m disponibles, seuil 300, rouleau de 500 m."""

    PHRASE = 'il manque 440 m, vendu par rouleau de 500 m'

    def setUp(self):
        self.company = Company.objects.create(nom='arrondi', slug='arrondi')
        self.admin = User.objects.create_user(
            username='arrondi-admin', password='x', company=self.company, role_legacy='admin')
        self.api = APIClient()
        self.api.force_authenticate(self.admin)
        self.cable = Produit.objects.create(
            company=self.company, nom='Câble solaire 6 mm² noir', sku='CAB-6N', unite_stock='m',
            prix_vente=Decimal('12'), prix_achat=Decimal('8.50'),
            quantite_stock=160, seuil_alerte=300)
        ConditionnementProduit.objects.create(
            company=self.company, produit=self.cable, nom='Rouleau de 500 m', facteur=Decimal('500'))

    def _section(self):
        resp = self.api.get('/api/django/stock/aujourdhui/')
        self.assertEqual(resp.status_code, 200, resp.content)
        return resp.json()['a_commander']

    def _ecarter(self, produit_id=None, **entetes):
        return self.api.post(
            f'/api/django/stock/propositions/{produit_id or self.cable.pk}/pas-cette-fois/', **entetes)

    def test_arrondi_au_rouleau_explique(self):
        article = self._section()['sans_fournisseur'][0]
        self.assertEqual((article['quantite'], article['arrondi']), (500, self.PHRASE))
        self.assertEqual(article['conditionnement'],
                         {'nom': 'Rouleau de 500 m', 'contenance': 500, 'nombre': 1})
        fiche = self.api.get(f'/api/django/stock/produits/{self.cable.pk}/').json()
        self.assertEqual(fiche['quantite_suggeree'], 500)

    def test_compte_juste_sans_phrase(self):
        Produit.objects.filter(pk=self.cable.pk).update(quantite_stock=100)
        article = self._section()['sans_fournisseur'][0]
        self.assertEqual((article['quantite'], article['arrondi']), (500, None))

    def test_plusieurs_conditionnements_le_moins_de_surplus(self):
        for stock, seuil, contenances, attendu in (
                (0, 20, ('10', '25'), (25, 25, 1)),
                (0, 20, ('7', '3.333'), (21, 7, 3)),
                (0, 25, ('25', '5'), (25, 25, 1))):
            Produit.objects.filter(pk=self.cable.pk).update(
                quantite_stock=stock, seuil_alerte=seuil,
                quantite_reappro_cible=21 if attendu[0] == 21 else 25)
            self.cable.conditionnements.all().delete()
            for contenance in contenances:
                ConditionnementProduit.objects.create(
                    company=self.company, produit=self.cable, nom=f'Lot de {contenance}',
                    facteur=Decimal(contenance))
            article = self._section()['sans_fournisseur'][0]
            lot = article['conditionnement']
            self.assertEqual((article['quantite'], lot['contenance'], lot['nombre']), attendu)

    def test_ecartee_relue_puis_revient_a_la_baisse(self):
        resp = self._ecarter()
        self.assertEqual(resp.status_code, 201, resp.content)
        exemple = json.loads((ECHANTILLONS / 'pas_cette_fois.json').read_text(encoding='utf-8'))['exemple']
        self.assertEqual(set(resp.json()), set(exemple))
        section = self._section()
        self.assertEqual((section['total'], section['sans_fournisseur']), (0, []))
        self.assertEqual(section['ecartees'], [{**resp.json(), 'nom_court': self.cable.nom}])
        self.assertEqual(self._ecarter().status_code, 409)
        # Une remontée du stock n'est pas une baisse.
        Produit.objects.filter(pk=self.cable.pk).update(quantite_stock=200)
        self.assertEqual(self._section()['total'], 0)
        Produit.objects.filter(pk=self.cable.pk).update(quantite_stock=150)
        section = self._section()
        self.assertEqual((section['total'], section['ecartees']), (1, []))

    def test_une_sortie_ecrite_ensuite_est_une_baisse(self):
        self._ecarter()
        MouvementStock.objects.create(
            company=self.company, produit=self.cable,
            type_mouvement=MouvementStock.TypeMouvement.SORTIE,
            quantite=1, quantite_avant=161, quantite_apres=160, reference='SORTIE-APRES')
        self.assertEqual(self._section()['total'], 1)

    def _promettre(self, quantite):
        client = Client.objects.create(company=self.company, nom='Client')
        chantier = Installation.objects.create(
            company=self.company, client=client, reference=f'CHT-{quantite}')
        return StockReservation.objects.create(
            company=self.company, installation=chantier, produit=self.cable, quantite=quantite)

    def _bouger(self, type_mouvement, quantite, avant, apres):
        Produit.objects.filter(pk=self.cable.pk).update(quantite_stock=apres)
        MouvementStock.objects.create(
            company=self.company, produit=self.cable, type_mouvement=type_mouvement,
            quantite=quantite, quantite_avant=avant, quantite_apres=apres, reference='SUITE')

    def test_repasse_au_dessus_du_besoin_puis_promis(self):
        self._ecarter()
        self._bouger(MouvementStock.TypeMouvement.ENTREE, 600, 160, 760)
        self.assertEqual(self._section()['ecartees'], [])
        self._promettre(595)
        section = self._section()
        self.assertEqual((section['total'], section['ecartees']), (1, []))

    def test_promesse_levee_ne_ranime_pas_l_ecart(self):
        self._ecarter()
        promesse = self._promettre(20)
        self.assertEqual(self._section()['total'], 1)
        promesse.active = False
        promesse.save()
        section = self._section()
        self.assertEqual((section['total'], section['ecartees']), (1, []))

    def test_ajustement_a_la_baisse_consomme(self):
        self._ecarter()
        self._bouger(MouvementStock.TypeMouvement.AJUSTEMENT, 150, 160, 150)
        self._bouger(MouvementStock.TypeMouvement.ENTREE, 20, 150, 170)
        self.assertEqual(self._section()['total'], 1)

    def test_defaire_rend_la_proposition(self):
        url = f'/api/django/stock/propositions/{self.cable.pk}/pas-cette-fois/'
        self.assertEqual(self.api.delete(url).status_code, 404)
        self._ecarter()
        voisin = User.objects.create_user(
            username='arrondi-voisin', password='x', role_legacy='admin',
            company=Company.objects.create(nom='arrondi-c', slug='arrondi-c'))
        lecteur = User.objects.create_user(
            username='arrondi-lit', password='x', company=self.company, role_legacy='normal')
        for compte, attendu in ((voisin, 404), (lecteur, 403)):
            self.api.force_authenticate(compte)
            self.assertEqual(self.api.delete(url).status_code, attendu)
        self.api.force_authenticate(self.admin)
        self.assertEqual(self._section()['total'], 0)
        resp = self.api.delete(url)
        self.assertEqual((resp.status_code, resp.content), (204, b''))
        section = self._section()
        self.assertEqual((section['total'], section['ecartees']), (1, []))
        self.assertEqual(self.api.delete(url).status_code, 404)

    def test_societe_droit_et_rejeu(self):
        autre = Company.objects.create(nom='arrondi-b', slug='arrondi-b')
        voisin = Produit.objects.create(
            company=autre, nom='Voisin', sku='VOISIN', prix_vente=Decimal('1'), seuil_alerte=5)
        self.assertEqual(self._ecarter(voisin.pk).status_code, 404)
        premier = self._ecarter(HTTP_IDEMPOTENCY_KEY='ecart-1')
        rejeu = self._ecarter(HTTP_IDEMPOTENCY_KEY='ecart-1')
        self.assertEqual((premier.status_code, rejeu.status_code), (201, 201))
        self.assertEqual(premier.json(), rejeu.json())
        lecteur = User.objects.create_user(
            username='arrondi-lecteur', password='x', company=self.company, role_legacy='normal')
        self.api.force_authenticate(lecteur)
        self.assertEqual(self._ecarter().status_code, 403)
