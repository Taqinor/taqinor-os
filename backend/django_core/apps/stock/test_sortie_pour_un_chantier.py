"""Sortir du stock pour un chantier, depuis un lieu (``POST stock/mouvements/``).

La sortie solde la promesse du chantier et baisse le lieu ; sans clé neuve, la
réponse reste celle d'hier. Forme : ``contract_samples/sortie_pour_un_chantier.json``.
"""
import json
from pathlib import Path

from django.contrib.auth import get_user_model
from django.db import transaction
from django.test import TestCase
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.installations.models import Installation, StockReservation
from apps.installations.services import _apply_stock_statut_effects
from apps.stock.models import EmplacementStock, MouvementStock, Produit, StockEmplacement
from apps.stock.quantites import quantites
from authentication.models import Company

URL = '/api/django/stock/mouvements/'
FORME = json.loads((Path(__file__).parent / 'contract_samples' / 'sortie_pour_un_chantier.json')
                   .read_text(encoding='utf-8'))
CLES_NEUVES = {'installation', 'emplacement_source', 'annulable', 'a_verifier'}


class BaseSortie(TestCase):
    def setUp(self):
        self.company = Company.objects.create(slug='co-sortie', nom='Co Sortie')
        self.user = get_user_model().objects.create_user(
            username='magasin', first_name='Omar', password='x', company=self.company, role_legacy='responsable')
        self.api = APIClient()
        self.api.force_authenticate(self.user)
        self.onduleur = Produit.objects.create(
            company=self.company, nom='Onduleur', sku='OND-S', prix_vente=1000, prix_achat=800, quantite_stock=5)
        self.depot = EmplacementStock.objects.create(
            company=self.company, nom='Dépôt principal', is_principal=True)
        self.hamza = EmplacementStock.objects.create(company=self.company, nom='Camionnette Hamza')

    def _chantier(self, reference, promis=0, nom='Idrissi', company=None):
        company = company or self.company
        inst = Installation.objects.create(
            company=company, reference=reference, statut=Installation.Statut.EN_COURS,
            client=Client.objects.create(company=company, nom=nom), site_ville='Mohammedia')
        if promis:
            StockReservation.objects.create(
                company=company, installation=inst, produit=self.onduleur, quantite=promis)
        return inst

    def _range(self, quantite, lieu=None):
        return StockEmplacement.objects.create(
            company=self.company, produit=self.onduleur, emplacement=lieu or self.hamza, quantite=quantite)

    def _sortir(self, quantite, attendu=201, **corps):
        r = self.api.post(URL, {'produit': self.onduleur.pk, 'type_mouvement': 'sortie',
                                'quantite': quantite, **corps}, format='json')
        self.assertEqual(r.status_code, attendu, r.data)
        return r.json()

    def _stock(self):
        self.onduleur.refresh_from_db()
        return self.onduleur.quantite_stock

    def _au_lieu(self, lieu=None):
        return StockEmplacement.objects.get(produit=self.onduleur, emplacement=lieu or self.hamza).quantite


class SortiePourUnChantierTests(BaseSortie):
    def test_la_sortie_solde_la_promesse_et_baisse_le_lieu(self):
        inst = self._chantier('CHT-1', promis=2)
        self._range(3)
        rendu = self._sortir(2, installation=inst.pk, emplacement_source=self.hamza.pk)
        self.assertEqual((self._stock(), self._au_lieu()), (3, 1))
        resa = StockReservation.objects.get(installation=inst)
        self.assertEqual((resa.quantite, resa.consomme), (0, True))
        self.assertEqual((rendu['installation'], rendu['emplacement_source'], rendu['reference']),
                         (inst.pk, self.hamza.pk, 'CHT-1'))
        contexte = MouvementStock.objects.get(pk=rendu['id']).contexte
        self.assertEqual({s['nom']: s['quantite'] for s in contexte.soldes},
                         {'Dépôt principal': 2, 'Camionnette Hamza': 1})
        _apply_stock_statut_effects(inst, Installation.Statut.EN_COURS, Installation.Statut.INSTALLE, self.user)
        self.assertEqual(self._stock(), 3)

    def _annuler(self, sortie):
        r = self.api.post(f'{URL}{sortie["id"]}/annuler/', {}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        return r.json()['note']

    def _soldes(self):
        """(au dépôt, dans la camionnette, au total, promis)"""
        total = self._stock()
        return total - self._au_lieu(), self._au_lieu(), total, quantites(self.onduleur).promis

    def test_annuler_la_sortie_rouvre_la_promesse(self):
        """Entière ou en partie : lieu, total et promis reviennent d'où ils
        partaient, une seule fois, et « Installé » ressort tout."""
        self._range(3)
        for sorti, reste in ((2, 0), (1, 1)):
            with self.subTest(sorti=sorti), transaction.atomic():
                inst = self._chantier('CHT-1', promis=2)
                self.assertEqual(self._soldes(), (2, 3, 5, 2))
                sortie = self._sortir(sorti, installation=inst.pk, emplacement_source=self.hamza.pk)
                self.assertEqual(self._soldes(), (2, 3 - sorti, 5 - sorti, reste))
                note = self._annuler(sortie)
                self.assertIn('redevient promis' if sorti == 1 else '2 redeviennent promis', note)
                self.assertNotIn('pas rouverte', note)
                self.assertEqual(self._soldes(), (2, 3, 5, 2))
                r = self.api.post(f'{URL}{sortie["id"]}/annuler/', {}, format='json')
                self.assertEqual((r.status_code, self._soldes()), (409, (2, 3, 5, 2)))
                self.assertTrue(inst.activites.filter(body__contains='la sortie du magasin est annulée').exists())
                _apply_stock_statut_effects(
                    inst, Installation.Statut.EN_COURS, Installation.Statut.INSTALLE, self.user)
                self.assertEqual((self._stock(), quantites(self.onduleur).promis), (3, 0))
                transaction.set_rollback(True)

    def test_annuler_ne_promet_jamais_plus_que_le_besoin(self):
        """Promis 3, sortis 3 puis 2 de trop : annuler dans un sens ou dans
        l'autre finit à 3 promis ; un chantier annulé ne reprend rien."""
        self._range(0)
        for ordre, promis in (((1, 0), (0, 3)), ((0, 1), (1, 3))):
            with self.subTest(ordre=ordre), transaction.atomic():
                inst = self._chantier('CHT-1', promis=3)
                sorties = [self._sortir(3, installation=inst.pk), self._sortir(2, installation=inst.pk)]
                self.assertEqual(self._soldes(), (0, 0, 0, 0))
                self._annuler(sorties[ordre[0]])
                self.assertEqual(quantites(self.onduleur).promis, promis[0])
                self._annuler(sorties[ordre[1]])
                self.assertEqual(self._soldes(), (5, 0, 5, promis[1]))
                transaction.set_rollback(True)
        inst = self._chantier('CHT-1', promis=2)
        sortie = self._sortir(2, installation=inst.pk)
        Installation.objects.filter(pk=inst.pk).update(annule=True)
        self.assertIn('pas rouverte', self._annuler(sortie))
        self.assertEqual(self._soldes(), (5, 0, 5, 0))

    def test_la_reponse_suit_la_forme_promise(self):
        inst = self._chantier('CHT-1', promis=1)
        rendu = self._sortir(1, installation=inst.pk, note='')
        self.assertLessEqual(set(FORME['exemple']), set(rendu))
        self.assertEqual({cle: rendu[cle] for cle in FORME['exemple'] if cle not in ('id', 'produit')}, {
            **{cle: v for cle, v in FORME['exemple'].items() if cle not in ('id', 'produit')},
            'installation': inst.pk, 'emplacement_source': self.depot.pk})
        self.assertFalse([cle for cle in rendu if 'prix' in cle or 'cout' in cle])

    def test_sans_cle_neuve_la_reponse_est_celle_d_hier(self):
        inst = self._chantier('CHT-1', promis=1)
        rendu = self._sortir(1, reference='CHT-1')
        self.assertFalse(CLES_NEUVES & set(rendu))
        self.assertEqual(StockReservation.objects.get(installation=inst).quantite, 0)
        liste = self.api.get(URL).json()['results'][0]
        self.assertEqual(set(liste), set(rendu))

    def test_la_reference_est_celle_du_chantier_meme_si_une_autre_est_tapee(self):
        inst = self._chantier('CHT-1')
        self.assertEqual(self._sortir(1, installation=inst.pk, reference='LIBRE')['reference'], 'CHT-1')

    def test_chantier_ou_lieu_d_une_autre_societe_introuvable(self):
        autre = Company.objects.create(slug='co-voisine', nom='Voisine')
        ailleurs = self._chantier('CHT-V', company=autre)
        lieu = EmplacementStock.objects.create(company=autre, nom='Camionnette V')
        archive = EmplacementStock.objects.create(company=self.company, nom='Vieux', archived=True)
        for corps in ({'installation': ailleurs.pk}, {'emplacement_source': lieu.pk},
                      {'emplacement_source': archive.pk}, {'installation': 999999}):
            with self.subTest(corps=corps):
                self.assertIn(next(iter(corps)), self._sortir(1, attendu=404, **corps))
        self.assertEqual(self._stock(), 5)

    def test_une_entree_n_est_pas_pour_un_chantier(self):
        inst = self._chantier('CHT-1')
        for corps in ({'installation': inst.pk}, {'emplacement_source': self.hamza.pk}):
            r = self.api.post(URL, {'produit': self.onduleur.pk, 'type_mouvement': 'entree',
                                    'quantite': 1, **corps}, format='json')
            self.assertEqual(r.status_code, 400, r.data)
            self.assertIn(next(iter(corps)), r.json())
