"""La liste de chargement d'un chantier et la marque « prêt »
(``contract_samples/a_charger.json``)."""
import json
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path

from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.installations.models import Equipe, Installation, Intervention
from apps.roles.models import Role
from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
from apps.stock import selectors_a_charger, services
from apps.stock.droits_magasin import REFUS_HORS_DE_SON_CHANTIER
from apps.stock.models import EmplacementStock, ProfilLieu, Produit
from apps.stock.models_gestes import GesteStock, LigneGeste, PreparationChargement
from authentication.models import Company, CustomUser

URL = '/api/django/stock/gestes/a-charger/'
PREPARER = '/api/django/stock/gestes/preparer/'
CONTRAT = json.loads((Path(__file__).resolve().parent / 'contract_samples'
                      / 'a_charger.json').read_text(encoding='utf-8'))['exemple']


def _api(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def _user(company, nom, role_nom):
    role, _ = Role.objects.get_or_create(company=company, nom=role_nom, defaults={
        'est_systeme': True, 'permissions': list(dict(CANONICAL_SYSTEM_ROLES)[role_nom])})
    return CustomUser.objects.create_user(username=nom, password='x', company=company, role=role)


def _cles(valeur):
    if isinstance(valeur, dict):
        return {k: _cles(v) for k, v in valeur.items()}
    if isinstance(valeur, list):
        return [_cles(valeur[0])] if valeur and isinstance(valeur[0], dict) else []
    return None


class ListeDeChargementTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Charger', slug='charger-273')
        self.depot = services.ensure_emplacements(self.company)
        self.camion = self.company.emplacements_stock.exclude(pk=self.depot.pk).get()
        self.admin = _user(self.company, 'admin-273', 'Administrateur')
        self.api = _api(self.admin)
        self.panneau = self._produit('PAN', 112)
        self.cable = self._produit('CAB', 3)
        self.chantier = self._chantier('CH-273', [(self.panneau, 10), (self.cable, 8)])

    def _produit(self, sku, stock):
        return Produit.objects.create(
            company=self.company, nom=f'Article {sku}', sku=sku, quantite_stock=stock,
            prix_vente=Decimal('10'), prix_achat=Decimal('5'))

    def _chantier(self, reference, besoins):
        return Installation.objects.create(
            company=self.company, reference=reference, statut=Installation.Statut.SIGNE,
            date_pose_prevue=date.today() + timedelta(days=2), site_ville='Fès',
            bom=[{'produit_id': p.pk, 'designation': p.nom, 'quantite': float(q)}
                 for p, q in besoins])

    def _lire(self, api=None, chantier=None):
        return (api or self.api).get(URL, {'installation': (chantier or self.chantier).pk})

    def _marquer(self, pret=True, api=None, **corps):
        return (api or self.api).post(PREPARER, {
            'installation': self.chantier.pk, 'produit': self.panneau.pk, 'pret': pret,
            **corps}, format='json')

    def _charger(self, produit, quantite):
        geste = GesteStock.objects.create(
            company=self.company, type=GesteStock.Type.CHARGEMENT, installation=self.chantier,
            reference=f'G-{produit.pk}',
            source=self.depot, destination=self.camion, created_by=self.admin)
        LigneGeste.objects.create(geste=geste, produit=produit, quantite=quantite)

    def _ligne(self, data, produit):
        return next(li for li in data['lignes'] if li['produit_id'] == produit.pk)

    def test_forme_quantites_et_aucun_prix(self):
        self._marquer()
        r = self._lire()
        self.assertEqual(r.status_code, 200, r.data)
        data = r.json()
        attendu = _cles(CONTRAT)
        attendu['camionnette'] = None  # aucune pose retenue : null
        self.assertEqual(_cles(data), attendu)
        self.assertNotIn('prix', json.dumps(data))
        panneau, cable = self._ligne(data, self.panneau), self._ligne(data, self.cable)
        self.assertEqual(
            [panneau[c] for c in ('besoin', 'quantite', 'au_depot', 'reste_au_depot_apres', 'manque')],
            [10, 10, 112, 102, 0])
        self.assertEqual((cable['quantite'], cable['au_depot'], cable['manque']), (8, 3, 5))
        self.assertTrue(panneau['pret'])
        self.assertEqual((data['articles_total'], data['articles_prets'], data['charge']), (2, 1, False))
        self.assertIsNotNone(data['commence_par'])

    def test_le_deja_charge_est_deduit_et_la_ligne_chargee_reste(self):
        self._charger(self.panneau, 12)
        data = self._lire().json()
        panneau = self._ligne(data, self.panneau)
        self.assertEqual((panneau['deja_charge'], panneau['quantite']), (12, 0))
        self.assertFalse(data['charge'])
        self._charger(self.cable, 8)
        data = self._lire().json()
        self.assertEqual((data['articles_total'], data['charge']), (2, True))

    def test_preparer_rejoue_retire_et_effacement_au_chargement(self):
        stock = Produit.objects.get(pk=self.panneau.pk).quantite_stock
        self._marquer()
        r = self._marquer()
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(PreparationChargement.objects.count(), 1)
        self.assertEqual(r.data['articles_prets'], 1)
        self.assertEqual(self._marquer(pret=False).data['articles_prets'], 0)
        self._marquer()
        selectors_a_charger.effacer_preparations(self.chantier, [self.panneau.pk])
        self.assertFalse(PreparationChargement.objects.exists())
        self.assertEqual(Produit.objects.get(pk=self.panneau.pk).quantite_stock, stock)

    def test_charger_efface_les_marques_pret_des_articles_charges(self):
        self._marquer()
        r = self.api.post('/api/django/stock/gestes/charger/', {
            'source': self.depot.pk, 'destination': self.camion.pk, 'installation': self.chantier.pk,
            'lignes': [{'produit': self.panneau.pk, 'quantite': 2}]}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertFalse(PreparationChargement.objects.exists())

    def test_refus_de_forme_et_d_etat(self):
        self.assertIn('installation', self.api.get(URL).data)
        self.assertIn('pret', self._marquer(pret='oui').data)
        self.assertEqual(self._marquer(produit=999999).status_code, 404)
        for champs in ({'annule': True}, {'annule': False, 'statut': Installation.Statut.CLOTURE}):
            Installation.objects.filter(pk=self.chantier.pk).update(**champs)
            self.assertEqual(self._marquer().status_code, 409, champs)
        self.assertFalse(PreparationChargement.objects.exists())

    def test_hors_de_son_chantier_et_autre_societe(self):
        technicien = _api(_user(self.company, 'tech-273', 'Technicien'))
        r = self._lire(api=technicien)
        self.assertEqual((r.status_code, r.data['detail']), (403, REFUS_HORS_DE_SON_CHANTIER))
        self.assertEqual(self._marquer(api=technicien).status_code, 403)
        Installation.objects.filter(pk=self.chantier.pk).update(
            technicien_responsable=CustomUser.objects.get(username='tech-273'))
        self.assertEqual(self._lire(api=technicien).status_code, 200)
        autre = Company.objects.create(nom='Autre', slug='autre-273')
        intrus = _api(_user(autre, 'intrus-273', 'Administrateur'))
        self.assertEqual(self._lire(api=intrus).status_code, 404)
        self.assertEqual(self._marquer(api=intrus).status_code, 404)

    def _camionnette_de(self, nom, equipe):
        lieu = EmplacementStock.objects.create(company=self.company, nom=nom)
        ProfilLieu.objects.create(
            company=self.company, emplacement=lieu, est_camionnette=True, equipe=equipe)
        return lieu

    def _equipe(self, nom, *membres):
        equipe = Equipe.objects.create(company=self.company, nom=nom)
        equipe.membres.add(*membres)
        return equipe

    def _camion_servi(self):
        lieu = self._lire().json()['camionnette']
        return lieu and lieu['nom']

    def _raison(self):
        return self._lire().json()['camionnette_raison']

    def test_la_camionnette_vient_de_l_equipe_de_la_pose_ou_du_technicien(self):
        technicien = _user(self.company, 'youssef-273', 'Technicien')
        pose = Intervention.objects.create(
            company=self.company, installation=self.chantier, technicien=technicien,
            type_intervention=Intervention.Type.POSE, date_prevue=date.today() + timedelta(days=2))
        self.assertIsNone(self._camion_servi())  # technicien sans équipe
        self.assertEqual(self._raison(), 'aucune')
        sienne = self._equipe('Youssef', technicien)
        self._camionnette_de('Camion Youssef', sienne)
        self.assertEqual(self._camion_servi(), 'Camion Youssef')
        self.assertIsNone(self._raison())
        # L'équipe de l'intervention passe d'abord ; sans camionnette, le technicien.
        autre = self._equipe('Karim')
        pose.equipe_ref = autre
        pose.save()
        self.assertEqual(self._camion_servi(), 'Camion Youssef')
        self._camionnette_de('Camion Karim', autre)
        self.assertEqual(self._camion_servi(), 'Camion Karim')
        self._camionnette_de('Camion Karim 2', autre)
        self.assertIsNone(self._camion_servi())  # deux possibles
        self.assertEqual(self._raison(), 'plusieurs')
        pose.equipe_ref = None
        pose.save()
        self._camionnette_de('Camion bis', self._equipe('Bis', technicien))
        self.assertIsNone(self._camion_servi())  # deux équipes, deux camionnettes

    def test_nombre_de_requetes_independant_du_nombre_d_articles(self):
        grand = self._chantier('CH-273-B', [(self._produit(f'X{i}', 5), 2) for i in range(8)])
        self._lire()  # premier passage : caches de session

        def compter(chantier):
            with CaptureQueriesContext(connection) as requetes:
                self.assertEqual(self._lire(chantier=chantier).status_code, 200)
            return len(requetes)

        self.assertEqual(compter(grand), compter(self.chantier))
