"""Sortir du stock est réservé au magasin (fondateur, 26/12/2026).

Le Magasinier sort, déplace et transfère. Le Technicien ne sort plus librement :
il charge et rend SON chantier. Ses pièces de dépannage, elles, sortent comme avant.
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.exceptions import PermissionDenied
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.installations.models import Equipe, Installation, Intervention
from apps.roles.models import Role
from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
from apps.sav.models import Ticket
from apps.stock.agent_actions import AJUSTER_STOCK
from apps.stock.droits_magasin import (
    REFUS_HORS_DE_SON_CHANTIER, REFUS_SORTIE_LIBRE, est_son_chantier,
    exiger_son_chantier,
)
from apps.stock.models import (
    EmplacementStock, LotEntrepot, MouvementStock, Produit, TransfertStock,
)
from authentication.models import Company

User = get_user_model()
STOCK = '/api/django/stock'


class DroitsDuMagasinBase(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Dépôt', slug='droits-magasin')
        self.youssef = self._compte('youssef', 'Technicien')
        self.karim = self._compte('karim', 'Technicien')
        self.omar = self._compte('omar', 'Magasinier')
        self.produit = Produit.objects.create(
            company=self.company, nom='Rail', sku='RAIL-1', quantite_stock=20,
            prix_vente=Decimal('100'), prix_achat=Decimal('60'))
        self.depot = EmplacementStock.objects.create(
            company=self.company, nom='Dépôt', is_principal=True)
        self.camionnette = EmplacementStock.objects.create(
            company=self.company, nom='Camionnette')

    def _compte(self, nom, role):
        role, _ = Role.objects.get_or_create(
            company=self.company, nom=role, est_systeme=True,
            defaults={'permissions': list(dict(CANONICAL_SYSTEM_ROLES)[role])})
        return User.objects.create_user(
            f'{nom}-magasin', password='x', company=self.company, role=role)

    def _post(self, compte, chemin, corps):
        api = APIClient()
        api.force_authenticate(compte)
        return api.post(f'{STOCK}/{chemin}/', corps, format='json')

    def _stock(self):
        self.produit.refresh_from_db()
        return self.produit.quantite_stock


class EcrituresPhysiquesTests(DroitsDuMagasinBase):
    def test_rebut_decoupe_et_entrepot_reserves_au_magasin(self):
        # Le Technicien porte `stock_mouvement` : il ne doit plus suffire.
        api = APIClient()
        api.force_authenticate(self.youssef)
        p = self.produit.pk
        for chemin in (f'produits/{p}/rebuter', 'produits/decoupes', 'mouvements-rebut',
                       'vagues-picking', 'consignations', 'taches-reappro-interne',
                       'casiers-a-reapprovisionner', 'retours-client', 'transferts/demander'):
            with self.subTest(chemin=chemin):
                reponse = self._post(self.youssef, chemin, {})
                self.assertEqual(reponse.status_code, 403, reponse.content)
                self.assertIn('réservé au magasin', str(reponse.data['detail']))
        self.assertEqual(
            api.get(f'{STOCK}/produits/{p}/emplacements/').status_code, 403)
        self.assertEqual(self._stock(), 20)


class SortieLibreTests(DroitsDuMagasinBase):
    def _gestes(self):
        lot = LotEntrepot.objects.create(
            company=self.company, produit=self.produit, numero_lot='L-1',
            quantite_recue=20, quantite_restante=20)
        transfert = TransfertStock.objects.create(
            company=self.company, produit=self.produit, source=self.depot,
            destination=self.camionnette, quantite=1, statut='demande')
        mouvement = {'produit': self.produit.pk, 'type_mouvement': 'sortie',
                     'quantite': 2}
        return (
            ('mouvements', mouvement, 201),
            ('scanner/mouvement', mouvement, 201),
            (f'lots-entrepot/{lot.pk}/sortir', {'quantite': 2}, 200),
            ('transferts', {
                'produit': self.produit.pk, 'source': self.depot.pk,
                'destination': self.camionnette.pk, 'quantite': 1}, 201),
            (f'transferts/{transfert.pk}/expedier', {}, 200),
            (f'transferts/{transfert.pk}/receptionner', {}, 200),
        )

    def test_le_technicien_ne_sort_plus_librement(self):
        for chemin, corps, _statut in self._gestes():
            with self.subTest(geste=chemin):
                reponse = self._post(self.youssef, chemin, corps)
                self.assertEqual(reponse.status_code, 403, reponse.content)
                self.assertEqual(reponse.data['detail'], REFUS_SORTIE_LIBRE)
                self.assertEqual(reponse.data['code'], 'droit_manquant')
        self.assertEqual(self._stock(), 20)
        self.assertFalse(MouvementStock.objects.exists())

    def test_le_magasinier_sort_et_deplace(self):
        for chemin, corps, statut in self._gestes():
            with self.subTest(geste=chemin):
                reponse = self._post(self.omar, chemin, corps)
                self.assertEqual(reponse.status_code, statut, reponse.content)
        self.assertEqual(self._stock(), 14)

    def test_deplacer_un_colis_est_un_geste_du_magasin(self):
        chemin = 'unites-logistiques/0/deplacer'
        self.assertEqual(self._post(self.youssef, chemin, {}).status_code, 403)
        self.assertEqual(self._post(self.omar, chemin, {}).status_code, 404)

    def test_l_assistant_demande_le_meme_droit_que_l_ecran(self):
        self.assertEqual(AJUSTER_STOCK.required_permission, 'stock_magasin')

    def test_les_pieces_de_depannage_du_technicien_sortent_comme_avant(self):
        ticket = Ticket.objects.create(
            company=self.company, reference='SAV-MAG-1', technicien_responsable=self.youssef,
            client=Client.objects.create(company=self.company, nom='Idrissi'),
            created_by=self.youssef)
        api = APIClient()
        api.force_authenticate(self.youssef)
        reponse = api.post(
            f'/api/django/sav/tickets/{ticket.pk}/pieces/',
            {'produit': self.produit.pk, 'quantite': 1, 'decrement': True}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertEqual(self._stock(), 19)


class PorteeDuTechnicienTests(DroitsDuMagasinBase):
    def _chantier(self, reference, technicien):
        chantier = Installation.objects.create(
            company=self.company, reference=reference, created_by=self.omar)
        equipe = Equipe.objects.create(company=self.company, nom=f'Équipe {reference}')
        equipe.membres.add(technicien)
        Intervention.objects.create(
            company=self.company, installation=chantier, type_intervention='pose',
            equipe_ref=equipe)
        return chantier

    def test_le_technicien_son_chantier_et_celui_d_un_autre(self):
        villa_idrissi = self._chantier('CH-IDRISSI', self.youssef)
        riad_fassi = self._chantier('CH-FASSI', self.karim)
        exiger_son_chantier(self.youssef, villa_idrissi)
        with self.assertRaises(PermissionDenied) as refus:
            exiger_son_chantier(self.youssef, riad_fassi)
        self.assertEqual(refus.exception.detail['detail'], REFUS_HORS_DE_SON_CHANTIER)
        self.assertTrue(est_son_chantier(self.karim, riad_fassi))
        for chantier in (villa_idrissi, riad_fassi):
            exiger_son_chantier(self.omar, chantier)

    def test_jamais_le_chantier_d_une_autre_societe(self):
        ailleurs = Installation.objects.create(
            company=Company.objects.create(nom='Autre', slug='droits-magasin-autre'),
            reference='CH-AILLEURS')
        for compte in (self.omar, self.youssef):
            with self.assertRaises(PermissionDenied):
                exiger_son_chantier(compte, ailleurs)
