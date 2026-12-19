"""ACHT1300 — la liste des chantiers sert ``equipe_nom``, ``equipe_initiale``
et ``materiel_resume`` (contrat ``chantiers_liste_carte.json``) sans requête de
plus par chantier. Nouveau fichier car : module neuf ``carte_chantier.py``.

Run :
    python manage.py test apps.installations.tests_carte_chantier -v2
"""
import itertools
import json
from pathlib import Path

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.installations.models import (
    Equipe, Installation, Intervention, StockReservation)
from apps.stock.models import Produit

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/installations/chantiers/'
CLES = ('equipe_nom', 'equipe_initiale', 'materiel_resume')
CONTRAT = json.loads((Path(__file__).resolve().parent / 'contract_samples'
                      / 'chantiers_liste_carte.json').read_text(encoding='utf-8'))


def _societe(prefixe):
    from authentication.models import Company
    n = next(_seq)
    return Company.objects.create(slug=f'{prefixe}-{n}', nom=f'{prefixe} {n}')


class CarteChantierTests(TestCase):
    def setUp(self):
        self.company = _societe('acht1300')
        self.user = User.objects.create_user(
            username=f'acht1300-{next(_seq)}', password='x',
            company=self.company, role_legacy='responsable')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        self.produit = Produit.objects.create(
            company=self.company, nom='Panneau', sku=f'P-1300-{next(_seq)}',
            quantite_stock=5)

    def _chantier(self, requis=3, statut=Installation.Statut.PLANIFIE,
                  company=None, bom=True):
        company = company or self.company
        return Installation.objects.create(
            company=company, reference=f'ACHT1300-{next(_seq)}', statut=statut,
            bom=[{'produit_id': self.produit.id, 'designation': 'Panneau',
                  'quantite': requis}] if bom else [])

    def _liste(self):
        r = self.api.get(BASE)
        self.assertEqual(r.status_code, 200)
        rows = r.data['results'] if isinstance(r.data, dict) else r.data
        return {row['id']: row for row in rows}

    def test_les_trois_cles_suivent_le_contrat(self):
        inst = self._chantier()
        ligne = self._liste()[inst.pk]
        attendu = CONTRAT['exemple']
        for cle in CLES:
            self.assertIn(cle, ligne)
        self.assertEqual(set(ligne['materiel_resume']),
                         set(attendu['materiel_resume']))
        self.assertEqual(ligne['retard'].keys(), attendu['retard'].keys())

    def test_materiel_complet_manque_et_a_commander(self):
        complet = self._chantier(requis=3)
        manque = self._chantier(requis=8)
        lignes = self._liste()
        self.assertEqual(lignes[complet.pk]['materiel_resume']['etat'], 'complet')
        self.assertEqual(lignes[complet.pk]['materiel_resume']['libelle'], '1 / 1')
        resume = lignes[manque.pk]['materiel_resume']
        self.assertEqual((resume['etat'], resume['manques'], resume['lignes_ok']),
                         ('a_commander', 1, 0))

    def test_nomenclature_vide_est_null_et_installe_est_pose(self):
        vide = self._chantier(bom=False)
        pose = self._chantier(statut=Installation.Statut.INSTALLE)
        lignes = self._liste()
        self.assertIsNone(lignes[vide.pk]['materiel_resume'])
        self.assertEqual(lignes[pose.pk]['materiel_resume']['etat'], 'pose')

    def test_reservation_anterieure_d_un_autre_chantier_cree_un_manque(self):
        premier = self._chantier(requis=4)
        second = self._chantier(requis=4)
        StockReservation.objects.create(
            company=self.company, installation=premier, produit=self.produit,
            quantite=4)
        lignes = self._liste()
        self.assertEqual(lignes[premier.pk]['materiel_resume']['etat'], 'complet')
        self.assertEqual(lignes[second.pk]['materiel_resume']['manques'], 1)

    def test_equipe_nom_et_initiale_ou_null(self):
        avec = self._chantier()
        sans = self._chantier()
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Hamza')
        Intervention.objects.create(
            company=self.company, installation=avec, type_intervention='pose',
            equipe_ref=equipe)
        lignes = self._liste()
        self.assertEqual(lignes[avec.pk]['equipe_nom'], 'Équipe Hamza')
        self.assertEqual(lignes[avec.pk]['equipe_initiale'], 'H')
        self.assertIsNone(lignes[sans.pk]['equipe_nom'])
        self.assertIsNone(lignes[sans.pk]['equipe_initiale'])

    def test_initiale_sans_le_mot_equipe_et_nom_vide(self):
        from apps.installations.carte_chantier import initiale_equipe
        self.assertEqual(initiale_equipe('Équipe Hamza'), 'H')
        self.assertEqual(initiale_equipe('equipe  karim'), 'K')
        self.assertEqual(initiale_equipe('Youssef'), 'Y')
        self.assertEqual(initiale_equipe('Équipe'), 'É')
        for vide in ('', '   ', None):
            self.assertIsNone(initiale_equipe(vide))

    def test_autre_societe_jamais_servie(self):
        autre = _societe('acht1300-autre')
        etranger = self._chantier(company=autre)
        self.assertNotIn(etranger.pk, self._liste())

    def test_le_detail_ne_porte_pas_les_cles_de_la_liste(self):
        inst = self._chantier()
        r = self.api.get(f'{BASE}{inst.pk}/')
        self.assertEqual(r.status_code, 200)
        for cle in CLES:
            self.assertNotIn(cle, r.data)

    def test_requetes_constantes_quel_que_soit_le_nombre_de_chantiers(self):
        """Mutant : une requête de stock ou de réservation par ligne ⇒ échec."""
        tables = (Produit._meta.db_table, StockReservation._meta.db_table,
                  'stock_ligneboncommandefournisseur')

        def compter():
            with CaptureQueriesContext(connection) as ctx:
                self.assertEqual(self.api.get(BASE).status_code, 200)
            return len([q for q in ctx.captured_queries
                        if any(t in q['sql'] for t in tables)])

        for _ in range(3):
            self._chantier()
        avec_3 = compter()
        for _ in range(7):
            self._chantier()
        self.assertEqual(avec_3, compter())
