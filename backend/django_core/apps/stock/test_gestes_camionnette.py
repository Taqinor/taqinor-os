"""Charger une camionnette, rendre au dépôt, dire ce qui reste à rendre.

Source réelle : routes, services et base réels ; aucun double.
"""
import json
from pathlib import Path

from django.contrib.auth import get_user_model
from django.db import IntegrityError, connection, transaction
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.installations.models import Installation, Intervention
from apps.roles.models import Role
from apps.roles.permissions_registre import SCOPE_SELF
from apps.stock.lieux import soldes_par_lieu
from apps.stock.models import (
    AchatsParametres, EmplacementStock, GesteStock, MouvementStock, PointAVerifier, Produit, StockEmplacement,
    TransfertStock,
)
from apps.stock.services import ensure_emplacements
from apps.stock.services_wms import mettre_en_quarantaine
from authentication.models import Company

ROUTE = '/api/django/stock/gestes/'
FORME = json.loads((Path(__file__).parent / 'contract_samples' / 'gestes_stock.json').read_text(encoding='utf-8'))


def cles(valeur):
    """Les clés, à toutes les profondeurs ; une liste se lit sur son premier élément."""
    if isinstance(valeur, dict):
        return {cle: cles(v) for cle, v in valeur.items()}
    if isinstance(valeur, list) and valeur:
        return [cles(valeur[0])]
    return None


class BaseGestes(TestCase):
    def setUp(self):
        self.co = Company.objects.create(nom='Atlas Solaire', slug='gestes-co')
        self.autre = Company.objects.create(nom='Voisine', slug='gestes-voisine')
        self.omar = self.compte('omar', ['stock_magasin', 'stock_voir'])
        self.hamza = self.compte('hamza', ['stock_voir', 'intervention_gerer', SCOPE_SELF])
        for societe in (self.co, self.autre):
            ensure_emplacements(societe)
        self.depot = EmplacementStock.objects.get(company=self.co, is_principal=True)
        self.van = EmplacementStock.objects.create(company=self.co, nom='Camionnette Youssef', ordre=50)
        self.atelier = EmplacementStock.objects.create(company=self.co, nom='Atelier', ordre=60)
        self.panneau = self.article('Panneau 710 Wc', 'PAN-710', 148)
        self.rail = self.article('Rail 4,20 m', 'RAIL-42', 60)
        StockEmplacement.objects.create(
            company=self.co, produit=self.panneau, emplacement=self.atelier, quantite=36)
        self.villa = self.chantier('CHT-1', 'Villa Idrissi', technicien_responsable=self.hamza)

    def compte(self, nom, droits, societe=None):
        societe = societe or self.co
        role = Role.objects.create(company=societe, nom=f'Rôle {nom}', permissions=droits)
        return get_user_model().objects.create_user(
            username=nom, password='x', company=societe, role=role, role_legacy='normal')

    def article(self, nom, sku, quantite, societe=None):
        return Produit.objects.create(company=societe or self.co, nom=nom, sku=sku, prix_achat=700,
                                      prix_vente=1000, quantite_stock=quantite)

    def chantier(self, reference, client, **champs):
        return Installation.objects.create(
            company=self.co, reference=reference, client=Client.objects.create(company=self.co, nom=client),
            site_ville='Mohammedia', **champs)

    def api(self, compte):
        client = APIClient()
        client.force_authenticate(compte)
        return client

    def poster(self, route, corps, compte=None, **entetes):
        return self.api(compte or self.omar).post(ROUTE + route, corps, format='json', **entetes)

    def charger(self, articles, compte=None, cle=None, **champs):
        corps = {'destination': self.van.pk, 'installation': self.villa.pk, 'lignes': [
            {'produit': produit.pk, 'quantite': q} for produit, q in articles], **champs}
        return self.poster('charger/', corps, compte, **({'HTTP_IDEMPOTENCY_KEY': cle} if cle else {}))

    def soldes(self, produit):
        produit.refresh_from_db()
        lieux = soldes_par_lieu(produit)
        return lieux[self.depot.pk], lieux[self.van.pk], produit.quantite_stock


class TablesDesGestesTests(BaseGestes):
    def test_les_tables_existent_et_sont_bornees_a_la_societe(self):
        self.assertEqual(self.charger([(self.panneau, 1)]).status_code, 201)
        geste = GesteStock.objects.get()
        self.assertEqual((geste.company, geste.lignes.count()), (self.co, 1))
        champs = {'type': 'chargement', 'source': self.depot, 'destination': self.van}
        with self.assertRaises(IntegrityError), transaction.atomic():
            GesteStock.objects.create(reference='SANS-SOCIETE', **champs)
        with self.assertRaises(IntegrityError), transaction.atomic():
            GesteStock.objects.create(company=self.co, reference=geste.reference, **champs)
        voisin = self.compte('voisin', ['stock_magasin', 'stock_voir'], self.autre)
        self.assertEqual(self.api(voisin).get(ROUTE).data['count'], 0)
        self.assertEqual(self.api(voisin).get(f'{ROUTE}{geste.pk}/').status_code, 404)


class ChargerTests(BaseGestes):
    def test_charger_deplace_sans_changer_le_total(self):
        reponse = self.charger([(self.panneau, 10), (self.rail, 8)], remis_a='Youssef')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.assertEqual(self.soldes(self.panneau), (102, 10, 148))
        self.assertEqual(self.soldes(self.rail), (52, 8, 60))
        self.assertFalse(MouvementStock.objects.exists())
        self.assertEqual(TransfertStock.objects.count(), 2)
        relu = self.api(self.omar).get(f'{ROUTE}{reponse.data["id"]}/').data
        self.assertEqual(relu, reponse.data)
        ligne = relu['lignes'][0]
        self.assertEqual((ligne['reste_source'], ligne['reste_destination'], ligne['en_tout']), (102, 10, 148))
        self.assertEqual((relu['par']['nom'], relu['installation']['nom']), ('omar', 'Villa Idrissi'))
        self.assertEqual(cles(relu), cles(FORME['exemple']))
        self.assertNotIn('prix', json.dumps(relu))

    def test_rejoue_une_seule_fois(self):
        premiere, seconde = (self.charger([(self.panneau, 10)], cle='cle-1') for _ in range(2))
        self.assertEqual((premiere.status_code, seconde.status_code), (201, 201))
        self.assertEqual(premiere.data, seconde.data)
        self.assertEqual(self.soldes(self.panneau), (102, 10, 148))
        self.assertEqual(GesteStock.objects.count(), 1)

    def test_tout_ou_rien(self):
        reponse = self.charger([(self.panneau, 10), (self.rail, 61)])
        self.assertEqual((reponse.status_code, reponse.data['code']), (409, 'depassement'))
        self.assertEqual(reponse.data['lignes'][0].keys(), FORME['exemple_409_depassement']['lignes'][0].keys())
        self.assertEqual(self.soldes(self.panneau), (112, 0, 148))
        etranger = self.article('Rail voisin', 'RV', 9, self.autre)
        self.assertEqual(self.charger([(self.panneau, 1), (etranger, 1)]).status_code, 400)
        self.assertFalse(GesteStock.objects.exists())

    def test_deux_lignes_du_meme_article_se_cumulent(self):
        self.assertEqual(self.charger([(self.rail, 40), (self.rail, 40)]).status_code, 409)

    def test_un_depassement_confirme_passe_et_se_verifie(self):
        reponse = self.charger([(self.panneau, 120)], accepter_depassement=True)
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.assertEqual(self.soldes(self.panneau), (0, 120, 148))
        self.assertTrue(reponse.data['lignes'][0]['a_verifier'])
        point = PointAVerifier.objects.get()
        self.assertEqual((point.type, point.quantite, point.installation), ('chargement_au_dela', 8, self.villa))
        depuis = self.charger([(self.panneau, 40)], source=self.atelier.pk, accepter_depassement=True)
        self.assertEqual(depuis.status_code, 201, depuis.data)
        self.assertEqual(soldes_par_lieu(self.panneau)[self.atelier.pk], 0)
        self.assertEqual(self.soldes(self.panneau)[1:], (160, 148))

    def test_le_mis_de_cote_ne_se_charge_jamais(self):
        mettre_en_quarantaine(company=self.co, produit=self.rail, quantite=5)
        reponse = self.charger([(self.rail, 56)], accepter_depassement=True)
        self.assertEqual(reponse.status_code, 409)
        self.assertNotIn('code', reponse.data)
        self.assertEqual(self.charger([(self.rail, 55)]).status_code, 201)

    def test_le_seuil_d_approbation_refuse_encore(self):
        parametres = AchatsParametres.for_company(self.co)
        parametres.seuil_approbation_transfert = 1000
        parametres.save()
        reponse = self.charger([(self.panneau, 1), (self.panneau, 1)], accepter_depassement=True)
        self.assertEqual(reponse.status_code, 409)
        self.assertIn('seuil', reponse.data['detail'])

    def test_les_refus_d_etat_et_de_forme(self):
        self.assertEqual(self.charger([(self.rail, 1)], destination=self.atelier.pk).status_code, 409)
        annule = self.chantier('CHT-2', 'Riad', annule=True)
        clos = self.chantier('CHT-3', 'Riad', statut='cloture')
        for chantier in (annule, clos):
            self.assertEqual(self.charger([(self.rail, 1)], installation=chantier.pk).status_code, 409)
        for champs in ({'destination': None}, {'installation': 999999}, {'source': 'x'}, {'lignes': []},
                       {'accepter_depassement': 'oui'}):
            self.assertEqual(self.charger([(self.rail, 1)], **champs).status_code, 400, champs)
        for q in (0, -1, 1.5, True, None):
            self.assertEqual(self.charger([(self.rail, q)]).status_code, 400, q)
        self.assertFalse(GesteStock.objects.exists())

    def test_l_intervention_donne_le_chantier(self):
        pose = Intervention.objects.create(company=self.co, installation=self.villa, type_intervention='pose')
        reponse = self.charger([(self.rail, 1)], installation=None, intervention=pose.pk)
        self.assertEqual(reponse.data['installation']['id'], self.villa.pk)
        riad = self.chantier('CHT-2', 'Riad')
        self.assertEqual(
            self.charger([(self.rail, 1)], installation=riad.pk, intervention=pose.pk).status_code, 400)

    def test_le_technicien_charge_et_lit_son_chantier_seulement(self):
        riad = self.chantier('CHT-2', 'Riad')
        self.assertEqual(self.charger([(self.rail, 1)], self.hamza).status_code, 201)
        for chantier in (riad.pk, None):
            refus = self.charger([(self.rail, 1)], self.hamza, installation=chantier)
            self.assertEqual(refus.status_code, 403)
            self.assertIn('pas le vôtre', refus.data['detail'])
            self.assertEqual(self.charger([(self.rail, 1)], installation=chantier).status_code, 201)
        vendeur = self.compte('vendeur', ['stock_voir'])
        self.assertEqual(self.charger([(self.rail, 1)], vendeur).status_code, 403)
        self.assertEqual(self.api(self.omar).get(ROUTE).data['count'], 3)
        self.assertEqual(self.api(self.hamza).get(ROUTE).data['count'], 1)

    def test_la_liste_se_filtre_sans_requete_par_geste(self):
        api = self.api(self.omar)
        self.charger([(self.rail, 1)])
        with CaptureQueriesContext(connection) as un_geste:
            api.get(ROUTE)
        for _ in range(3):
            self.charger([(self.rail, 1), (self.panneau, 1)])
        with CaptureQueriesContext(connection) as quatre:
            self.assertEqual(api.get(ROUTE).data['count'], 4)
        self.assertLessEqual(len(quatre), len(un_geste))
        for filtre, attendu in (
                (f'installation={self.villa.pk}', 4), ('type=retour', 0), (f'emplacement={self.van.pk}', 4),
                (f'emplacement={self.atelier.pk}', 0), ('date_min=2099-01-01', 0), ('date_max=2099-01-01', 4)):
            self.assertEqual(api.get(f'{ROUTE}?{filtre}').data['count'], attendu, filtre)
        self.assertEqual(api.get(f'{ROUTE}?type=vol').status_code, 400)
