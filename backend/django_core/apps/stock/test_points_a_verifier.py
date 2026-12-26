"""Sortir plus que ce qui est libre : refusé une fois, confirmé il passe et reste à vérifier.

Formes : ``contract_samples/points_a_verifier.json`` et ``exemple_409_depassement``
de ``contract_samples/gestes_stock.json``.
"""
import json
import sys
import threading
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TransactionTestCase
from rest_framework.test import APIClient

from apps.installations.models import StockReservation
from apps.installations.tests_verrous_du_chantier import attendre_qu_on_me_bloque, ensemble
from apps.roles.models import Role
from apps.stock import selectors, services, services_gestes
from apps.stock.models import EmplacementStock, MouvementStock, PointAVerifier
from apps.stock.models_wms import BlocageQualite
from apps.stock.services_a_verifier import inscrire_point
from apps.stock.test_gestes_camionnette import BaseGestes
from apps.stock.test_sortie_pour_un_chantier import BaseSortie
from apps.stock.test_ystck6_annulation_reception_confirmee import Ystck6Base
from apps.stock.views import reception_fournisseur as vue_receptions
from authentication.models import Company
from testkit.time import frozen

POINTS = '/api/django/stock/a-verifier/'
_DOSSIER = Path(__file__).parent / 'contract_samples'


def _forme(nom):
    return json.loads((_DOSSIER / nom).read_text(encoding='utf-8'))


def cles(valeur):
    """Les clés, à toute profondeur."""
    if isinstance(valeur, dict):
        return {cle: cles(v) for cle, v in valeur.items()}
    return [cles(valeur[0])] if isinstance(valeur, list) and valeur else None


class DepassementTests(BaseSortie):
    def setUp(self):
        super().setUp()
        self.fassi = self._chantier('CHT-F', promis=4, nom='Riad Fassi')

    def test_sans_confirmer_refuse_et_nomme_les_chantiers_promis(self):
        rendu = self._sortir(3, attendu=409, emplacement_source=self.depot.pk)
        rendu.pop('error')  # l'enveloppe commune à toutes les erreurs
        self.assertEqual(cles(rendu), cles(_forme('gestes_stock.json')['exemple_409_depassement']))
        ligne = rendu['lignes'][0]
        self.assertEqual((rendu['code'], ligne['demande'], ligne['au_lieu'], ligne['disponible']),
                         ('depassement', 3, 5, 1))
        self.assertEqual([(p['nom'], p['quantite']) for p in ligne['promis_a']], [('Riad Fassi', 4)])
        self.assertEqual(self._stock(), 5)
        self.assertFalse(MouvementStock.objects.exists() or PointAVerifier.objects.exists())

    def test_confirme_passe_et_s_inscrit(self):
        rendu = self._sortir(3, emplacement_source=self.depot.pk, accepter_depassement=True)
        self.assertEqual((rendu['quantite_avant'], rendu['quantite_apres'], rendu['a_verifier']), (5, 2, True))
        point = PointAVerifier.objects.get()
        self.assertEqual((point.type, point.quantite, point.mouvement_id, point.created_by, point.regle_le),
                         ('sortie_au_dela', 2, rendu['id'], self.user, None))
        self.assertEqual(point.message, 'Sortie de 3 « Onduleur » : il n’en restait qu’un de libre.')

    def test_dans_le_libre_rien_a_verifier(self):
        self.assertFalse(self._sortir(1, accepter_depassement=True)['a_verifier'])
        self.assertFalse(PointAVerifier.objects.exists())

    def test_la_promesse_du_chantier_servi_est_libre_pour_lui(self):
        self._sortir(4, installation=self.fassi.pk)  # un seul libre : les 4 sont les siens
        self.assertEqual(self._stock(), 1)

    def test_la_quarantaine_reste_refusee_meme_confirmee(self):
        BlocageQualite.objects.create(company=self.company, produit=self.onduleur, quantite=2)
        rendu = self._sortir(4, attendu=409, accepter_depassement=True)
        self.assertIn('quarantaine', rendu['detail'])
        self.assertEqual(self._stock(), 5)

    def test_un_lieu_qui_en_contient_moins_s_arrete_a_zero(self):
        self._range(2)
        refus = self._sortir(3, attendu=409, installation=self.fassi.pk, emplacement_source=self.hamza.pk)
        self.assertEqual(refus['lignes'][0]['message'], '« Camionnette Hamza » en compte 2.')
        self._sortir(3, installation=self.fassi.pk, emplacement_source=self.hamza.pk, accepter_depassement=True)
        self.assertEqual((self._stock(), self._au_lieu()), (2, 0))
        self.assertEqual(PointAVerifier.objects.get().quantite, 1)

    def test_sans_lieu_le_depot_est_compare_pas_le_total(self):
        self._range(4)
        self.assertEqual(self._sortir(3, attendu=409, installation=self.fassi.pk)['lignes'][0]['au_lieu'], 1)

    def test_un_total_negatif_se_lit_partout(self):
        rendu = self._sortir(7, emplacement_source=self.depot.pk, accepter_depassement=True)
        self.assertEqual((rendu['quantite_avant'], rendu['quantite_apres'], self._stock()), (5, -2, -2))
        self.assertTrue(all(li['quantite'] >= 0 for li in services.stock_breakdown(self.onduleur)))
        self.assertTrue(all(li['quantite'] >= 0 for li in
                            services.stock_breakdown_map(self.company).get(self.onduleur.pk, [])))
        services.average_cost_with_source(self.onduleur)
        valeurs = services.stock_valuation_by_location(self.company)
        self.assertTrue(all(Decimal(str(li['valeur'])) >= 0 for li in valeurs['par_emplacement']))
        self.assertGreaterEqual(selectors.valeur_stock_par_produit(self.company).get(self.onduleur.pk, 0), 0)
        services.valorisation_a_date(self.company, date.today())
        for url in ('/api/django/stock/produits/', f'/api/django/stock/produits/{self.onduleur.pk}/'):
            self.assertEqual(self.api.get(url).status_code, 200)
        encore = self._sortir(1, attendu=409, emplacement_source=self.depot.pk)
        self.assertEqual(encore['lignes'][0]['au_lieu'], 0)
        self.assertIn('Stock insuffisant', self._sortir(1, attendu=409)['detail'])

    def test_sans_cle_neuve_la_garde_d_hier(self):
        self._sortir(3)
        self.assertFalse(PointAVerifier.objects.exists())


class PointsTests(BaseSortie):
    def _point(self, type='sortie_au_dela', user=None, **autres):
        return inscrire_point(company=self.company, type=type, message='À voir', produit=self.onduleur,
                              quantite=1, user=user or self.user, **autres)

    def _regler(self, point, attendu=200, api=None, **corps):
        r = (api or self.api).post(f'{POINTS}{point.pk}/regler/', corps, format='json')
        self.assertEqual(r.status_code, attendu, r.data)
        return r.json()

    def _lire(self, api=None, **params):
        r = (api or self.api).get(POINTS, params)
        self.assertEqual(r.status_code, 200, r.data)
        return r.json()

    def _technicien(self, *droits):
        role = Role.objects.create(company=self.company, nom='Technicien borné', permissions=['stock_voir', *droits])
        user = get_user_model().objects.create_user(
            username='tech', password='x', company=self.company, role=role, role_legacy='normal')
        api = APIClient()
        api.force_authenticate(user)
        return user, api

    def test_la_liste_suit_la_forme_promise(self):
        inst = self._chantier('CHT-1')
        self._sortir(7, installation=inst.pk, accepter_depassement=True)
        rendu, exemple = self._lire(), _forme('points_a_verifier.json')['exemple']
        attendu = cles(exemple)
        self.assertEqual(cles(rendu), attendu)
        ligne = rendu['results'][0]
        self.assertEqual((ligne['par']['nom'], ligne['installation']['nom'], ligne['emplacement']['nom'],
                          ligne['quantite'], ligne['ouvert']), ('Omar', 'Idrissi', 'Dépôt principal', 2, True))

    def test_regle_une_seule_fois_avec_nom_et_heure(self):
        point, autre = self._point(), self._point()
        rendu = self._regler(point, note='Vu, compté le soir.', decision=None)
        self.assertEqual((rendu['ouvert'], rendu['regle_par']['nom'], rendu['note_reglement']),
                         (False, 'Omar', 'Vu, compté le soir.'))
        self.assertIsNotNone(rendu['regle_le'])
        self._regler(point, attendu=409)
        self.assertEqual([li['id'] for li in self._lire()['results']], [autre.pk, point.pk])
        self.assertEqual([li['id'] for li in self._lire(ouvert='1')['results']], [autre.pk])

    def test_filtres_et_pages(self):
        self._point()
        controle = self._point(type='retour_a_controler')
        self.assertEqual([li['id'] for li in self._lire(type='retour_a_controler')['results']], [controle.pk])
        page = self._lire(page_size=1)
        self.assertEqual((page['count'], len(page['results']), page['next'] is None), (2, 1, False))
        for params in ({'ouvert': 'oui'}, {'type': 'autre'}, {'page': 'x'}):
            self.assertEqual(self.api.get(POINTS, params).status_code, 400)

    def test_le_nombre_de_requetes_ne_suit_pas_le_nombre_de_points(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        comptes = []
        for n in (1, 4):
            for i in range(n):
                self._point(installation=self._chantier(f'CHT-{n}-{i}'), emplacement=self.hamza)
            with CaptureQueriesContext(connection) as requetes:
                self._lire()
            comptes.append(len(requetes))
        self.assertLessEqual(comptes[1], comptes[0])

    def test_une_autre_societe_ne_voit_ni_ne_regle(self):
        point = self._point()
        voisine = Company.objects.create(slug='co-v', nom='Voisine')
        api = APIClient()
        api.force_authenticate(get_user_model().objects.create_user(
            username='voisin', password='x', company=voisine, role_legacy='responsable'))
        self.assertEqual(self._lire(api=api)['count'], 0)
        self._regler(point, attendu=404, api=api)

    def test_un_technicien_ne_lit_que_ses_points_et_ne_regle_pas(self):
        user, api = self._technicien()
        self._point()
        sien = self._point(user=user)
        with mock.patch('core.scoping.visible_user_ids', return_value={user.pk}):
            self.assertEqual([li['id'] for li in self._lire(api=api)['results']], [sien.pk])
        self._regler(sien, attendu=403, api=api)

    def test_qui_gere_le_magasin_lit_tout_et_regle(self):
        user, api = self._technicien('stock_magasin')
        point = self._point()
        with mock.patch('core.scoping.visible_user_ids', return_value={user.pk}):
            self.assertEqual(self._lire(api=api)['count'], 1)
        self._regler(point, api=api)

    def test_recu_en_trop_demande_une_decision(self):
        point = self._point(type='trop_recu')
        self.assertIn('decision', self._regler(point, attendu=400, note=''))
        self._regler(point, attendu=400, decision='jeter')
        trancher = mock.Mock()
        instant = datetime.fromisoformat('2026-06-01T10:00:00+00:00')
        with mock.patch.dict(sys.modules, {'apps.stock.trop_recu': SimpleNamespace(trancher=trancher)}), \
                frozen(instant):
            self._regler(point, decision='rendre')
        self.assertEqual(trancher.call_args.args[1:], ('rendre', self.user))
        point.refresh_from_db()
        self.assertEqual(point.decision, 'rendre')
        self.assertEqual(point.regle_le, instant)

    def test_un_lieu_sans_profil_se_nomme_camionnette(self):
        self._point(emplacement=EmplacementStock.objects.get(pk=self.hamza.pk))
        self.assertTrue(self._lire()['results'][0]['emplacement']['est_camionnette'])


class TrancherPendantUneAnnulationTests(TransactionTestCase):
    """Trancher un trop-reçu pendant que sa réception s'annule."""
    _bcf_et_reception_confirmee = Ystck6Base._bcf_et_reception_confirmee

    def setUp(self):
        Ystck6Base.setUp(self)
        self.user.role.permissions = [*self.user.role.permissions, 'stock_magasin']
        self.user.role.save()

    def test_personne_ne_reste_bloque(self):
        _bc, _ligne, reception = self._bcf_et_reception_confirmee()
        point = PointAVerifier.objects.create(
            company=self.company, type=PointAVerifier.Type.TROP_RECU, message='2 en trop.', produit=self.produit,
            quantite=2, reception=reception, created_by=self.user)
        tenu, vraie = threading.Event(), vue_receptions.cloturer_annulation

        def lente(*args):
            tenu.set()
            attendre_qu_on_me_bloque()
            return vraie(*args)

        def poster(url, corps):
            api = APIClient(raise_request_exception=False)
            api.force_authenticate(self.user)
            return api.post(url, corps, format='json').status_code

        def trancher():
            tenu.wait(30)
            return poster(f'{POINTS}{point.pk}/regler/', {'decision': 'garder'})

        def annuler():
            return poster(f'/api/django/stock/receptions-fournisseur/{reception.pk}/annuler/', {})

        with mock.patch.object(vue_receptions, 'cloturer_annulation', lente):
            rendus = ensemble(trancher, annuler)
        self.assertEqual(rendus, [409, 200])
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 0)


def _un_onduleur_au_besoin(self):
    BaseGestes.setUp(self)
    self.onduleur = self.article('Onduleur 6 kW', 'OND-6', 11)
    StockReservation.objects.create(
        company=self.co, installation=self.villa, produit=self.onduleur, quantite=1)


class ChargerDeuxFoisTests(BaseGestes):
    """Deux personnes sur le même chantier : un seul onduleur au besoin."""

    setUp = _un_onduleur_au_besoin

    def sortir(self, quantite, **champs):
        return self.poster('sortir/', {'installation': self.villa.pk, 'lignes': [
            {'produit': self.onduleur.pk, 'quantite': quantite}], **champs})

    def refus(self, reponse, message):
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertEqual(reponse.data['code'], 'depassement')
        self.assertEqual(reponse.data['detail'], '1 article dépasse ce que le chantier demande.')
        self.assertEqual(reponse.data['lignes'][0]['message'], message)
        exemple = _forme('gestes_stock.json')['exemple_409_depassement_du_besoin']
        self.assertEqual(cles(reponse.data['lignes']), cles(exemple['lignes']))

    def test_la_seconde_personne_est_prevenue_puis_peut_confirmer(self):
        self.assertEqual(self.charger([(self.onduleur, 1)], cle='omar').status_code, 201)
        deja = 'Déjà chargé pour ce chantier : 1 sur 1.'
        self.refus(self.charger([(self.onduleur, 1)], self.hamza, cle='hamza'), deja)
        self.assertEqual(self.soldes(self.onduleur), (10, 1, 11))
        self.refus(self.sortir(1), deja)
        passe = self.charger([(self.onduleur, 1)], self.hamza, cle='confirme', accepter_depassement=True)
        self.assertEqual(passe.status_code, 201, passe.data)
        point = PointAVerifier.objects.get(company=self.co)
        self.assertEqual((point.type, point.quantite), ('chargement_au_dela', 1))

    def test_une_sortie_soldee_compte_et_son_point_dit_pourquoi(self):
        self.assertEqual(self.sortir(1).status_code, 201)
        deja = 'Déjà chargé ou sorti pour ce chantier : 1 sur 1.'
        self.refus(self.charger([(self.onduleur, 1)]), deja)
        self.refus(self.sortir(1), deja)
        self.assertEqual(self.sortir(1, accepter_depassement=True).status_code, 201)
        point = PointAVerifier.objects.get(company=self.co)
        self.assertEqual((point.type, point.quantite), ('sortie_au_dela', 1))
        self.assertIn('Déjà chargé ou sorti pour ce chantier : 1 sur 1.', point.message)

    def test_sortir_de_la_camionnette_ce_qui_y_est_charge_passe(self):
        self.assertEqual(self.charger([(self.onduleur, 1)]).status_code, 201)
        self.assertEqual(self.sortir(1, source=self.van.pk).status_code, 201)

    def test_un_complement_hors_besoin_suit_la_regle_d_hier(self):
        for _ in range(2):
            self.assertEqual(self.charger([(self.rail, 5)]).status_code, 201)


class DeuxChargementsEnMemeTempsTests(TransactionTestCase):
    """Deux connexions, le même onduleur au besoin : une seule passe."""

    compte, article, chantier, api = BaseGestes.compte, BaseGestes.article, BaseGestes.chantier, BaseGestes.api
    poster, charger, soldes = BaseGestes.poster, BaseGestes.charger, BaseGestes.soldes

    setUp = _un_onduleur_au_besoin

    def test_une_seule_reponse_201(self):
        ecrire, retenu = services_gestes.ecrire_geste, []

        def lent(**kwargs):
            if not retenu:
                retenu.append(attendre_qu_on_me_bloque())
            return ecrire(**kwargs)

        with mock.patch.object(services_gestes, 'ecrire_geste', lent):
            statuts = ensemble(*(
                lambda cle=cle: self.charger([(self.onduleur, 1)], cle=cle).status_code for cle in ('a', 'b')))
        self.assertEqual(sorted(statuts, key=str), [201, 409])
        self.assertEqual(retenu, [True])
        self.assertEqual(self.soldes(self.onduleur), (10, 1, 11))
