"""Charger une camionnette, rendre au dépôt, dire ce qui reste à rendre.

Source réelle : routes, services et base réels ; aucun double.
"""
import json
import threading
from pathlib import Path
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import IntegrityError, connection, transaction
from django.test import TestCase, TransactionTestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.installations.models import (
    ComptageLigne, ConsommationLigne, Installation, Intervention, MaterielConsommation, SessionComptage,
    SerieEntrepot, StockReservation,
)
from apps.installations.tests_verrous_du_chantier import attendre_qu_on_me_bloque, ensemble
from apps.stock import services
from apps.roles.models import Role
from apps.roles.permissions_registre import SCOPE_SELF, TECHNICIEN_PERMISSIONS
from apps.stock.bilan_chantier import reste_charge, restes_charges
from apps.stock.lieux import soldes_par_lieu
from apps.stock.models import (
    AchatsParametres, ContexteMouvement, EmplacementStock, GesteStock, MouvementStock, PointAVerifier, Produit,
    StockEmplacement, TransfertStock,
)
from apps.stock.quantites import quantites
from apps.stock.services import ensure_emplacements, record_stock_movement
from apps.stock.models_wms import BlocageQualite
from apps.stock.services_wms import mettre_en_quarantaine, quantite_en_quarantaine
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


def _sans_cle_en_double(paires):
    doubles = sorted({cle for cle, _v in paires if sum(autre == cle for autre, _w in paires) > 1})
    if doubles:
        raise ValueError(f'clés en double : {doubles}')
    return dict(paires)


class EchantillonsDuStockTests(TestCase):
    def test_aucun_echantillon_du_stock_ne_porte_une_cle_en_double(self):
        fichiers = sorted((Path(__file__).parent / 'contract_samples').glob('*.json'))
        self.assertTrue(fichiers)
        for fichier in fichiers:
            with self.subTest(fichier=fichier.name):
                json.loads(fichier.read_text(encoding='utf-8'), object_pairs_hook=_sans_cle_en_double)


class LeRefusNommeLeNumeroTests(BaseGestes):
    """Un refus de numéro dit l'article et le numéro à côté de la phrase."""

    def corps(self, numeros, quantite=1, **champs):
        return {'destination': self.van.pk, 'installation': self.villa.pk, **champs,
                'lignes': [{'produit': self.panneau.pk, 'quantite': quantite, 'numeros_serie': numeros}]}

    def refus(self, statut, numero, corps, route='charger/', compte=None):
        reponse = self.poster(route, corps, compte)
        self.assertEqual(reponse.status_code, statut, reponse.data)
        self.assertEqual((reponse.data['produit'], reponse.data['numero']), (self.panneau.pk, numero))
        self.assertIsInstance(reponse.data['detail'], str)
        self.assertEqual(reponse.data['error']['message'], reponse.data['detail'])
        return reponse.data

    def test_deux_fois_le_meme_ou_plus_de_numeros_que_la_quantite(self):
        forme = FORME['refus_de_numero']
        double = self.refus(400, 'SN-1', self.corps(['SN-1', 'SN-1'], 2))
        trop = self.refus(400, 'SN-2', self.corps(['SN-1', 'SN-2']))
        for donnees in (double, trop):
            self.assertEqual(set(donnees) - {'error'}, set(forme['saisie_400']))
            self.assertEqual(list(donnees['error']['fields']), ['numeros_serie'])

    def test_pose_ailleurs_meme_sans_voir_le_chantier(self):
        autre = self.chantier('CHT-9', 'Riad Fassi', technicien_responsable=self.omar)
        SerieEntrepot.objects.create(company=self.co, produit=self.panneau, numero_serie='SN-1',
                                     statut=SerieEntrepot.Statut.POSE, installation=autre)
        karim = self.compte('karim', list(TECHNICIEN_PERMISSIONS))
        self.villa.technicien_responsable = karim
        self.villa.save(update_fields=['technicien_responsable'])
        donnees = self.refus(409, 'SN-1', self.corps(['SN-1']), compte=karim)
        self.assertEqual(set(donnees) - {'error'}, set(FORME['refus_de_numero']['etat_409']))
        self.assertNotIn('CHT-9', str(donnees))

    def test_deja_a_bord_d_une_autre_camionnette(self):
        self.assertEqual(self.poster('charger/', self.corps(['SN-1'])).status_code, 201)
        autre = EmplacementStock.objects.create(company=self.co, nom='Camionnette Karim', ordre=70)
        self.refus(409, 'SN-1', self.corps(['SN-1'], destination=autre.pk))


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

    def test_ce_qui_est_deja_charge_n_est_plus_libre(self):
        riad = self.chantier('CHT-2', 'Riad Fassi')
        vis = self.article('Coffret AC', 'COF-AC', 10)
        for chantier in (self.villa, riad):
            StockReservation.objects.create(
                company=self.co, installation=chantier, produit=vis, quantite=5, active=True)
        self.assertEqual(self.charger([(vis, 5)]).status_code, 201)
        encore = self.charger([(vis, 5)])
        self.assertEqual((encore.status_code, encore.data.get('code')), (409, 'depassement'))
        self.assertEqual(encore.data['lignes'][0]['disponible'], 0)
        self.assertIn('promis à Riad Fassi', encore.data['lignes'][0]['message'])
        self.assertEqual(self.charger([(vis, 5)], installation=riad.pk).status_code, 201)
        # Sa propre part ne lui est pas refusée quand elle change de camionnette.
        autre = EmplacementStock.objects.create(company=self.co, nom='Camionnette Karim', ordre=55)
        self.assertEqual(self.charger(
            [(vis, 5)], source=self.van.pk, destination=autre.pk).status_code, 201)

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


class CroisementAvecUnComptageTests(TransactionTestCase):
    """Terminer un comptage et charger les mêmes articles en même temps."""
    compte, article, chantier, soldes = BaseGestes.compte, BaseGestes.article, BaseGestes.chantier, BaseGestes.soldes
    api, poster, charger = BaseGestes.api, BaseGestes.poster, BaseGestes.charger

    def setUp(self):
        BaseGestes.setUp(self)

    def test_personne_ne_reste_bloque(self):
        """Les lignes du comptage sont dans l'ordre inverse des articles."""
        administrateur = get_user_model().objects.create_user(
            username='nadia', password='x', company=self.co, role_legacy='admin')
        session = SessionComptage.objects.create(
            company=self.co, reference='CYC-1', emplacement=self.depot, statut=SessionComptage.Statut.EN_COURS)
        for produit, theorique in ((self.rail, 60), (self.panneau, 112)):
            ComptageLigne.objects.create(
                session=session, produit=produit, designation=produit.nom,
                quantite_theorique=theorique, quantite_comptee=theorique - 1, compte=True)
        tenu, vrai = threading.Event(), services.appliquer_ecart_inventaire

        def lent(**kwargs):
            rendu = vrai(**kwargs)
            if not tenu.is_set():
                tenu.set()
                attendre_qu_on_me_bloque()
            return rendu

        def terminer():
            return self.api(administrateur).post(
                f'/api/django/installations/sessions-comptage/{session.pk}/terminer/').status_code

        def charger():
            tenu.wait(30)
            return self.charger([(self.panneau, 1), (self.rail, 1)]).status_code

        with mock.patch.object(services, 'appliquer_ecart_inventaire', lent):
            rendus = ensemble(terminer, charger)
        self.assertEqual(rendus, [200, 201])
        self.assertEqual((self.soldes(self.panneau), self.soldes(self.rail)), ((110, 1, 147), (58, 1, 59)))


class RendreTests(BaseGestes):
    """40 rails chargés, 34 posés : il en reste 6 à rendre."""

    def setUp(self):
        super().setUp()
        self.villa.statut = 'en_cours'
        self.villa.save(update_fields=['statut'])
        self.assertEqual(self.charger([(self.rail, 40)]).status_code, 201)

    def poser(self, quantite, chantier=None, produit=None):
        produit = produit or self.rail
        produit.refresh_from_db()
        avant = produit.quantite_stock
        mouvement = record_stock_movement(
            company=self.co, produit=produit, type_mouvement='sortie', quantite=quantite, quantite_avant=avant,
            quantite_apres=avant - quantite, reference='CHT-1', note='Consommation chantier CHT-1',
            created_by=self.omar, emplacement_source=self.van)
        ContexteMouvement.objects.create(
            company=self.co, mouvement=mouvement, installation=chantier or self.villa, emplacement=self.van)
        return mouvement

    def rendre(self, articles, compte=None, etat='bon', **champs):
        corps = {'source': self.van.pk, 'installation': self.villa.pk, 'lignes': [
            {'produit': p.pk, 'quantite': q, 'etat': etat} for p, q in articles], **champs}
        return self.poster('rendre/', corps, compte)

    def bilan(self, compte=None):
        return self.api(compte or self.omar).get(f'{ROUTE}bilan/?installation={self.villa.pk}').data

    def test_rendre_ne_change_pas_le_total(self):
        self.poser(34)
        self.assertEqual(self.soldes(self.rail), (20, 6, 26))
        mouvements = MouvementStock.objects.count()
        reponse = self.rendre([(self.rail, 6)], self.hamza)
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.assertEqual(self.soldes(self.rail), (26, 0, 26))
        self.assertEqual(MouvementStock.objects.count(), mouvements)
        self.assertEqual((reponse.data['type'], cles(reponse.data).keys()), ('retour', FORME['exemple'].keys()))
        point = PointAVerifier.objects.get()
        self.assertEqual((point.type, point.quantite), ('retour_a_controler', 6))
        ligne = self.bilan()['lignes'][0]
        self.assertEqual([ligne[c] for c in ('charge', 'pose', 'rendu', 'a_rendre')], [40, 34, 6, 0])
        self.assertEqual(self.bilan(), self.bilan())

    def test_le_bilan_a_sa_forme_et_dit_si_la_pose_est_dite(self):
        forme = FORME['autres_routes']['bilan']['reponse_200']
        self.assertEqual((self.bilan()['pose_dite'], self.bilan()['lignes'][0]['a_rendre']), (False, 40))
        self.poser(34)
        bilan = self.bilan()
        self.assertEqual(cles(bilan), cles(forme))
        self.assertEqual((bilan['pose_dite'], bilan['lignes'][0]['a_rendre']), (True, 6))
        self.assertNotIn('prix', json.dumps(bilan))
        riad = self.chantier('CHT-2', 'Riad')
        for compte, chantier, code in ((self.hamza, riad.pk, 404), (self.omar, 999999, 404), (self.omar, '', 400)):
            self.assertEqual(self.api(compte).get(f'{ROUTE}bilan/?installation={chantier}').status_code, code)

    def test_une_consommation_sans_lieu_compte_comme_posee(self):
        pose = Intervention.objects.create(company=self.co, installation=self.villa, type_intervention='pose')
        fiche = MaterielConsommation.objects.create(company=self.co, intervention=pose)
        ConsommationLigne.objects.create(
            company=self.co, consommation=fiche, produit=self.rail, quantite_utilisee=34, stock_applique=True)
        self.assertEqual(self.bilan()['lignes'][0]['pose'], 34)
        self.poser(30)
        self.assertEqual(self.bilan()['lignes'][0]['pose'], 34)

    def test_l_abime_est_mis_de_cote(self):
        reponse = self.rendre([(self.rail, 2)], etat='abime')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.assertEqual(self.soldes(self.rail), (22, 38, 60))
        self.assertEqual(quantite_en_quarantaine(self.co, produit=self.rail), 2)
        self.assertIn('Abîmé, rendu de Villa Idrissi', BlocageQualite.objects.get().motif)
        self.assertFalse(PointAVerifier.objects.exists())
        self.assertEqual(self.rendre([(self.rail, 1)], etat='casse').status_code, 400)

    def test_l_abime_au_dela_du_charge_ne_met_de_cote_que_le_deplace(self):
        reponse = self.rendre([(self.rail, 500)], etat='abime', accepter_depassement=True)
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.assertEqual(self.soldes(self.rail), (60, 0, 60))
        self.assertEqual(quantite_en_quarantaine(self.co, produit=self.rail), 40)
        self.assertEqual(quantites(self.rail).disponible, 20)
        self.assertEqual(PointAVerifier.objects.get(type='retour_au_dela').quantite, 460)
        # Plus rien à déplacer : rien de plus n'est mis de côté.
        self.assertEqual(self.rendre([(self.rail, 1)], etat='abime', accepter_depassement=True).status_code, 201)
        self.assertEqual(quantite_en_quarantaine(self.co, produit=self.rail), 40)
        annule = self.poster(f'{reponse.data["id"]}/annuler/', {})
        self.assertEqual(annule.status_code, 201, annule.data)
        self.assertEqual(self.soldes(self.rail), (20, 40, 60))
        self.assertEqual(quantite_en_quarantaine(self.co, produit=self.rail), 0)

    def test_l_abime_ne_se_rend_qu_au_depot_principal(self):
        refus = self.rendre([(self.rail, 2)], etat='abime', destination=self.atelier.pk)
        self.assertEqual(refus.status_code, 409)
        self.assertIn('dépôt principal', refus.data['detail'])
        self.assertEqual(self.soldes(self.rail), (20, 40, 60))
        self.assertEqual(quantite_en_quarantaine(self.co, produit=self.rail), 0)
        self.assertEqual(self.rendre([(self.rail, 2)], destination=self.atelier.pk).status_code, 201)

    def test_plus_que_le_reste_se_confirme_et_se_verifie(self):
        self.poser(34)
        refus = self.rendre([(self.rail, 9)])
        self.assertEqual((refus.status_code, refus.data['code']), (409, 'depassement'))
        self.assertEqual(refus.data['detail'], '1 article dépasse ce qui restait à rendre.')
        self.assertEqual(refus.data['lignes'][0].keys(), FORME['exemple_409_depassement']['lignes'][0].keys())
        self.assertEqual(self.soldes(self.rail), (20, 6, 26))
        self.assertEqual(self.rendre([(self.rail, 9)], accepter_depassement=True).status_code, 201)
        self.assertEqual(self.soldes(self.rail), (26, 0, 26))
        point = PointAVerifier.objects.get()
        self.assertEqual((point.type, point.quantite), ('retour_au_dela', 3))

    def test_un_retour_au_dela_ne_mange_pas_le_chargement_suivant(self):
        premier = GesteStock.objects.get()
        self.assertEqual(self.rendre([(self.rail, 45)], accepter_depassement=True).status_code, 201)
        second = self.charger([(self.rail, 5)])
        self.assertEqual(self.bilan()['lignes'][0]['a_rendre'], 5)
        self.assertEqual(reste_charge(self.co, self.villa), {(self.rail.pk, self.van.pk): 5})
        # Le premier chargement est déjà rendu, le second est intact.
        refus = self.poster(f'{premier.pk}/annuler/', {})
        self.assertEqual((refus.status_code, refus.data['detail']), (
            409, 'Impossible : 40 de ces 40 « Rail 4,20 m » sont déjà rendus.'))
        self.assertEqual(self.poster(f'{second.data["id"]}/annuler/', {}).status_code, 201)
        self.assertEqual(self.bilan()['lignes'][0]['a_rendre'], 0)
        self.assertEqual(self.charger([(self.rail, 5)]).status_code, 201)
        self.assertEqual(self.rendre([(self.rail, 5)]).status_code, 201)
        self.assertEqual((self.bilan()['lignes'][0]['a_rendre'], self.soldes(self.rail)), (0, (60, 0, 60)))

    def test_prendre_ce_qui_est_charge_pour_un_autre_chantier_est_un_depassement(self):
        riad = self.chantier('CHT-2', 'Riad Fassi')
        karim = EmplacementStock.objects.create(company=self.co, nom='Camionnette Karim', ordre=55)
        gestes = (
            ('charger', lambda **c: self.charger(
                [(self.rail, 6)], installation=riad.pk, source=self.van.pk, destination=karim.pk, **c), 34),
            ('sortir', lambda **c: self.poster('sortir/', {
                'source': self.van.pk, 'installation': riad.pk,
                'lignes': [{'produit': self.rail.pk, 'quantite': 6}], **c}), 28),
            ('rendre', lambda **c: self.rendre([(self.rail, 6)], installation=riad.pk, **c), 22))
        for points, (nom, geste, reste) in enumerate(gestes, start=1):
            avant = self.soldes(self.rail)
            refus = geste()
            self.assertEqual((refus.status_code, refus.data.get('code')), (409, 'depassement'), nom)
            ligne = refus.data['lignes'][0]
            self.assertEqual(ligne.keys(), FORME['exemple_409_depassement']['lignes'][0].keys())
            self.assertIn(f'« Camionnette Youssef » en compte {avant[1]}, dont {avant[1]} chargés pour Villa Idrissi.',
                          ligne['message'], nom)
            self.assertEqual((ligne['disponible'], self.soldes(self.rail)), (0, avant), nom)
            passe = geste(accepter_depassement=True)
            self.assertEqual(passe.status_code, 201, passe.data)
            self.assertEqual(PointAVerifier.objects.count(), points, nom)
            self.assertEqual(PointAVerifier.objects.latest('pk').quantite, 6, nom)
            # Villa ne doit plus ce qui lui a été pris.
            self.assertEqual(self.bilan()['lignes'][0]['a_rendre'], reste, nom)
        self.assertEqual(self.rendre([(self.rail, 22)]).status_code, 201)

    def test_un_retour_sans_chantier_compte_pour_le_seul_qui_a_charge(self):
        reponse = self.rendre([(self.rail, 6)], installation=None, note='Vu avec Omar')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.assertEqual(reponse.data['note'], 'Vu avec Omar\nCompté pour Villa Idrissi : 6 × Rail 4,20 m')
        ligne = self.bilan()['lignes'][0]
        self.assertEqual([ligne[c] for c in ('charge', 'rendu', 'a_rendre')], [40, 6, 34])
        self.assertEqual(self.poster(f'{reponse.data["id"]}/annuler/', {}).status_code, 201)
        self.assertEqual(self.bilan()['lignes'][0]['a_rendre'], 40)

    def test_un_retour_sans_chantier_ambigu_demande_lequel(self):
        riad = self.chantier('CHT-2', 'Riad Fassi', statut='en_cours')
        self.assertEqual(self.charger([(self.rail, 5)], installation=riad.pk).status_code, 201)
        avant = self.soldes(self.rail)
        for confirme in (False, True):
            refus = self.rendre([(self.rail, 5)], installation=None, accepter_depassement=confirme)
            refus.data.pop('error')  # l'enveloppe commune à tous les refus
            self.assertEqual((refus.status_code, refus.data), (409, {
                **FORME['exemple_409_chantier_requis'], 'chantiers': [
                    {'id': self.villa.pk, 'nom': 'Villa Idrissi'}, {'id': riad.pk, 'nom': 'Riad Fassi'}]}))
        self.assertEqual(self.soldes(self.rail), avant)
        self.assertEqual(self.rendre([(self.rail, 5)], installation=riad.pk).status_code, 201)
        self.assertEqual(self.bilan()['lignes'][0]['a_rendre'], 40)
        # Tout vider n'a rien d'ambigu : chacun a rendu sa part.
        self.assertEqual(self.charger([(self.rail, 5)], installation=riad.pk).status_code, 201)
        tout = self.rendre([(self.rail, 45)], installation=None)
        self.assertEqual(tout.status_code, 201, tout.data)
        self.assertEqual(tout.data['note'], 'Compté pour Villa Idrissi : 40 × Rail 4,20 m ; '
                                            'Compté pour Riad Fassi : 5 × Rail 4,20 m')
        self.assertEqual(reste_charge(self.co, riad), {})
        self.assertEqual(self.bilan()['lignes'][0]['a_rendre'], 0)

    def test_rendre_part_d_une_camionnette_et_de_son_chantier(self):
        self.assertEqual(self.rendre([(self.rail, 1)], source=self.atelier.pk).status_code, 409)
        self.assertEqual(self.rendre([(self.rail, 1)], source=None).status_code, 400)
        self.assertEqual(self.rendre([(self.rail, 1)], self.hamza, installation=None).status_code, 403)
        self.assertEqual(self.rendre([(self.rail, 1)], installation=None).status_code, 201)

    def test_a_rendre_ne_dit_que_les_poses_commencees_sans_requete_par_chantier(self):
        api = self.api(self.omar)
        with CaptureQueriesContext(connection) as un:
            self.assertEqual(len(api.get(f'{ROUTE}a-rendre/').data['results']), 1)
        ancien = self.chantier('CHT-2', 'Riad Fassi', statut='installe', date_pose_prevue='2020-01-01')
        rendu = self.chantier('CHT-3', 'Tout rendu', statut='en_cours')
        a_venir = self.chantier('CHT-4', 'À venir', statut='planifie')
        for chantier in (ancien, rendu, a_venir):
            self.assertEqual(self.charger([(self.panneau, 5)], installation=chantier.pk).status_code, 201)
        self.assertEqual(self.rendre([(self.panneau, 5)], installation=rendu.pk).status_code, 201)
        with CaptureQueriesContext(connection) as plusieurs:
            page = api.get(f'{ROUTE}a-rendre/').data
        liste = page['results']
        self.assertEqual(page.keys(), FORME['autres_routes']['bilans']['reponse_200'].keys())
        self.assertEqual([b['installation']['nom'] for b in liste], ['Riad Fassi', 'Villa Idrissi'])
        self.assertEqual(cles(liste[0]).keys(), FORME['autres_routes']['bilan']['reponse_200'].keys())
        self.assertLessEqual(len(plusieurs), len(un))
        self.assertEqual(len(self.api(self.hamza).get(f'{ROUTE}a-rendre/').data['results']), 1)
        suite = api.get(f'{ROUTE}a-rendre/?page=2&page_size=1').data
        self.assertEqual((suite['count'], suite['next'], len(suite['results'])), (2, None, 1))
        self.assertEqual(suite['results'][0]['installation']['nom'], 'Villa Idrissi')
        chantiers = [self.villa, ancien, rendu, a_venir]
        with CaptureQueriesContext(connection) as un:
            reste_charge(self.co, self.villa)
        with CaptureQueriesContext(connection) as plusieurs:
            restes = restes_charges(self.co, chantiers)
        self.assertLessEqual(len(plusieurs), len(un))
        self.assertEqual(restes, {c.pk: reste_charge(self.co, c) for c in chantiers})


class CasseEnCamionnetteTests(BaseGestes):
    """Ce qui est cassé dans la camionnette n'est plus à rendre par personne."""

    def setUp(self):
        super().setUp()
        self.riad = self.chantier('CHT-2', 'Riad Fassi')

    def casser(self, quantite, reference=None):
        self.rail.refresh_from_db()
        return services.rebuter_produit(
            company=self.co, produit=self.rail, quantite=quantite, motif='casse', user=self.omar,
            emplacement=self.van, reference_chantier=reference)['mouvement']

    def sortir(self, quantite, chantier):
        return self.poster('sortir/', {'source': self.van.pk, 'installation': chantier.pk, 'lignes': [
            {'produit': self.rail.pk, 'quantite': quantite}]})

    def a_rendre(self, chantier):
        return reste_charge(self.co, chantier).get((self.rail.pk, self.van.pk), 0)

    def test_le_casse_n_est_plus_a_rendre_et_son_annulation_retablit_la_dette(self):
        self.assertEqual(self.charger([(self.rail, 5)]).status_code, 201)
        casse = self.casser(2)
        self.assertEqual(self.a_rendre(self.villa), 3)
        self.assertEqual(self.sortir(3, self.villa).status_code, 201)
        bilan = self.api(self.omar).get(f'{ROUTE}bilan/?installation={self.villa.pk}').data['lignes'][0]
        self.assertEqual([bilan[c] for c in ('charge', 'pose', 'rendu', 'a_rendre')], [5, 3, 0, 0])
        annulee = self.api(self.omar).post(f'/api/django/stock/mouvements/{casse.pk}/annuler/', {}, format='json')
        self.assertEqual(annulee.status_code, 201, annulee.data)
        self.assertEqual((self.a_rendre(self.villa), self.soldes(self.rail)), (2, (55, 2, 57)))

    def test_ce_qu_un_chantier_a_casse_ne_retient_pas_le_materiel_du_suivant(self):
        self.assertEqual(self.charger([(self.rail, 5)]).status_code, 201)
        self.casser(5)
        self.assertEqual(self.charger([(self.rail, 5)], installation=self.riad.pk).status_code, 201)
        reponse = self.sortir(5, self.riad)
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.assertEqual((self.a_rendre(self.villa), self.a_rendre(self.riad)), (0, 0))

    def test_une_casse_dite_pour_un_chantier_baisse_sa_dette_a_lui(self):
        for chantier in (self.villa, self.riad):
            self.assertEqual(self.charger([(self.rail, 5)], installation=chantier.pk).status_code, 201)
        self.casser(2, reference='CHT-2')
        self.assertEqual((self.a_rendre(self.villa), self.a_rendre(self.riad)), (5, 3))
        # Plus que le contenu : la camionnette n'a perdu que ce qu'elle avait.
        self.casser(9)
        self.assertEqual((self.a_rendre(self.villa), self.a_rendre(self.riad)), (0, 0))
        self.assertEqual(self.soldes(self.rail)[1], 0)


class LibrePourLeSuivantTests(BaseGestes):
    """10 en stock, 5 promis à un troisième chantier, 5 chargés sans promesse :
    rien n'est libre, même si « En stock » compte encore les 5 chargés."""

    def setUp(self):
        super().setUp()
        self.riad = self.chantier('CHT-2', 'Riad Fassi')
        self.vis = self.article('Vis', 'VIS', 10)
        self.promettre(self.chantier('CHT-3', 'Dar Alami'), 5)
        self.assertEqual(self.charger([(self.vis, 5)]).status_code, 201)

    def promettre(self, chantier, quantite):
        return StockReservation.objects.create(
            company=self.co, installation=chantier, produit=self.vis, quantite=quantite, active=True)

    def sortir(self, chantier=None, source=None):
        return self.poster('sortir/', {
            'source': (source or self.depot).pk, 'installation': chantier and chantier.pk,
            'lignes': [{'produit': self.vis.pk, 'quantite': 5}]})

    def test_ce_qu_un_autre_a_charge_sans_promesse_n_est_plus_libre(self):
        for nom, geste in (('charger', lambda: self.charger([(self.vis, 5)], installation=self.riad.pk)),
                           ('sortir', lambda: self.sortir(self.riad)), ('sans chantier', self.sortir)):
            with self.subTest(geste=nom):
                refus = geste()
                self.assertEqual((refus.status_code, refus.data.get('code')), (409, 'depassement'), refus.data)
                self.assertEqual(refus.data['lignes'][0]['disponible'], 0)
        # Le chantier qui a chargé sort le sien.
        self.assertEqual(self.sortir(self.villa, self.van).status_code, 201)

    def test_une_promesse_servie_ne_se_deduit_pas_deux_fois(self):
        self.promettre(self.villa, 5)
        self.assertEqual(self.sortir(self.riad).status_code, 409)
        self.vis.refresh_from_db()
        record_stock_movement(
            company=self.co, produit=self.vis, type_mouvement='entree', quantite=5, quantite_avant=10,
            quantite_apres=15, reference='', note='', created_by=self.omar)
        self.assertEqual(self.sortir(self.riad).status_code, 201)


class RefusSansLeNomDesAutresTests(BaseGestes):
    """Un refus ne nomme au technicien que les chantiers qu'il lit."""

    def setUp(self):
        super().setUp()
        self.karim = self.compte('karim', list(TECHNICIEN_PERMISSIONS))
        self.sien = self.chantier('CHT-K', 'Ferme Amrani', technicien_responsable=self.karim)
        self.cache = self.chantier('CHT-9', 'Riad Fassi', technicien_responsable=self.omar)

    def refus(self, route, corps, compte):
        reponse = self.poster(route, corps, compte)
        self.assertEqual(reponse.status_code, 409, reponse.data)
        return reponse.data

    def test_un_numero_pose_ailleurs(self):
        SerieEntrepot.objects.create(company=self.co, produit=self.panneau, numero_serie='SN-1',
                                     statut=SerieEntrepot.Statut.POSE, installation=self.cache)
        corps = {'destination': self.van.pk, 'installation': self.sien.pk,
                 'lignes': [{'produit': self.panneau.pk, 'quantite': 1, 'numeros_serie': ['SN-1']}]}
        refus = self.refus('charger/', corps, self.karim)
        self.assertEqual(refus['detail'], 'Le numéro SN-1 est déjà posé sur un autre chantier.')
        refus = self.refus('charger/', corps, self.omar)
        self.assertEqual(refus['detail'], 'Le numéro SN-1 est déjà posé sur le chantier CHT-9.')

    def test_un_depassement_promis_ailleurs(self):
        StockReservation.objects.create(
            company=self.co, installation=self.cache, produit=self.panneau, quantite=148)
        corps = {'destination': self.van.pk, 'installation': self.sien.pk,
                 'lignes': [{'produit': self.panneau.pk, 'quantite': 1}]}
        refus = self.refus('charger/', corps, self.karim)
        self.assertNotIn('Riad Fassi', str(refus))
        self.assertIn('promis à un autre chantier.', refus['lignes'][0]['message'])
        self.assertEqual(refus['lignes'][0]['promis_a'][0]['nom'], 'un autre chantier')
        self.assertIn('Riad Fassi', str(self.refus('charger/', corps, self.omar)))

    def test_un_retour_qui_prendrait_ce_qu_un_autre_a_charge(self):
        self.charger([(self.panneau, 6)], installation=self.cache.pk)
        self.charger([(self.panneau, 1)], installation=self.sien.pk)
        corps = {'source': self.van.pk, 'installation': self.sien.pk,
                 'lignes': [{'produit': self.panneau.pk, 'quantite': 3}]}
        refus = self.refus('rendre/', corps, self.karim)
        self.assertNotIn('Riad Fassi', str(refus))
        self.assertIn('pour un autre chantier', refus['lignes'][0]['message'])
        self.assertIn('Riad Fassi', str(self.refus('rendre/', corps, self.omar)))


class SupprimerUnChantierChargeTests(BaseGestes):
    """Tant que du matériel est à bord pour lui, personne ne le supprime."""

    def test_refus_pour_tous_puis_suppression_une_fois_rendu(self):
        from apps.installations.tests_aud304_suppression_chantier import (
            BASE, ENTETE, MOTIF, auth, make_directeur,
        )

        self.assertEqual(self.charger([(self.panneau, 2)]).status_code, 201)
        directeur = make_directeur(self.co)
        url = f'{BASE}/{self.villa.pk}/'
        for statut in (Installation.Statut.PLANIFIE, Installation.Statut.EN_COURS):
            Installation.objects.filter(pk=self.villa.pk).update(statut=statut)
            refus = auth(directeur).delete(url, MOTIF, format='json', **ENTETE)
            self.assertEqual(refus.status_code, 409, refus.data)
            self.assertIn('2 × Panneau 710 Wc, Camionnette Youssef', refus.data['detail'])
            self.assertIn('rendez-le au dépôt', refus.data['detail'])
        self.assertTrue(Installation.objects.filter(pk=self.villa.pk).exists())
        rendu = self.poster('rendre/', {
            'source': self.van.pk, 'installation': self.villa.pk,
            'lignes': [{'produit': self.panneau.pk, 'quantite': 2}]})
        self.assertEqual(rendu.status_code, 201, rendu.data)
        reponse = auth(directeur).delete(url, MOTIF, format='json', **ENTETE)
        self.assertNotIn('camionnette', str(getattr(reponse, 'data', '')))
