"""APRF30 — `GET /sav/equipements/` coûte le même nombre de requêtes à 5 et à
30 lignes, avec des compteurs de tickets identiques à l'ancien `.count()`.

Run :
    python manage.py test apps.sav.tests_aprf30_equipements_liste -v2
"""
from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client
from apps.installations.models import Installation
from apps.monitoring.models import MonitoringConfig
from apps.roles.models import Role
from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
from apps.sav.models import CategorieEquipement, Equipement, Ticket
from apps.sav.serializers import EquipementSerializer
from apps.stock.models import Produit

User = get_user_model()
URL = '/api/django/sav/equipements/?rebut=tous&page_size=100'


class EquipementsListeTests(TestCase):

    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='aprf30-co', defaults={'nom': 'APRF30 Co'})
        self.user = User.objects.create_user(
            username='aprf30_admin', password='x', role_legacy='admin',
            company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='APRF30')
        self.inst = Installation.objects.create(
            company=self.company, reference='CHT-APRF30',
            client=self.client_obj)
        self.produit = Produit.objects.create(
            company=self.company, nom='Onduleur', sku='OND-APRF30',
            prix_achat=0, prix_vente=100)
        self.categorie = CategorieEquipement.objects.create(
            company=self.company, nom='Onduleurs')
        self.n = 0

    def _equipements(self, nb):
        crees = []
        for _ in range(nb):
            self.n += 1
            eq = Equipement.objects.create(
                company=self.company, produit=self.produit,
                installation=self.inst, numero_serie=f'APRF30-{self.n}',
                categorie=self.categorie, created_by=self.user)
            for statut, annule in (('nouveau', False), ('en_cours', False),
                                   ('nouveau', True), ('cloture', False)):
                Ticket.objects.create(
                    company=self.company, reference=f'SAV-A30-{self.n}-{statut}-{annule}',
                    client=self.client_obj, equipement=eq,
                    type=Ticket.Type.CORRECTIF, statut=statut, annule=annule)
            crees.append(eq)
        return crees

    def _requetes(self):
        with CaptureQueriesContext(connection) as ctx:
            r = self.api.get(URL)
            self.assertEqual(r.status_code, 200, r.content)
        data = r.data['results'] if isinstance(r.data, dict) else r.data
        return len(ctx), data

    def test_requetes_plates_et_compteurs_identiques(self):
        self._equipements(5)
        self._requetes()  # échauffement
        petit, _ = self._requetes()
        self._equipements(25)
        grand, data = self._requetes()
        self.assertEqual(petit, grand)
        self.assertEqual(len(data), 30)
        # Compteurs égaux à l'ancien calcul unitaire (repli ``.count()``).
        for ligne in data:
            eq = Equipement.objects.get(pk=ligne['id'])
            attendu = EquipementSerializer(eq).data
            self.assertEqual(ligne['nb_tickets_ouverts'],
                             attendu['nb_tickets_ouverts'])
            self.assertEqual(ligne['nb_tickets_12m'], attendu['nb_tickets_12m'])
        self.assertEqual(data[0]['nb_tickets_ouverts'], 2)

    def test_peut_supprimer_faux_ssi_la_route_refuse(self):
        lus = {}
        for i, (nom, codes) in enumerate(CANONICAL_SYSTEM_ROLES):
            role, _ = Role.objects.get_or_create(
                company=self.company, nom=nom, defaults={'permissions': list(codes)})
            compte = User.objects.create_user(
                username=f'aprf30-{i}', password='x', company=self.company, role=role)
            # Créé par ce compte : dans sa portée, quel que soit son profil.
            eq = Equipement.objects.create(
                company=self.company, produit=self.produit, created_by=compte)
            api, detail = APIClient(), f'/api/django/sav/equipements/{eq.pk}/'
            api.force_authenticate(compte)
            fiche, liste = api.get(detail), api.get(URL)
            code = api.delete(detail).status_code
            if fiche.status_code != 200:  # ne lit pas le parc : aucun bouton
                self.assertIn(code, (403, 404), nom)
                continue
            [ligne] = [x for x in liste.data['results'] if x['id'] == eq.pk]
            lus[nom] = fiche.data['peut_supprimer']
            self.assertIs(ligne['peut_supprimer'], lus[nom], nom)
            self.assertIs(lus[nom], code not in (403, 404), (nom, code))
        self.assertIs(lus['Directeur'], True)
        self.assertIs(lus['Technicien'], False)


class SupervisionFicheTests(TestCase):
    """XS-F26 — la fiche dit si l'installation est reliée à la supervision,
    sans jamais servir les identifiants."""

    setUp = EquipementsListeTests.setUp

    def _fiche(self, eq):
        r = self.api.get(f'/api/django/sav/equipements/{eq.pk}/')
        self.assertEqual(r.status_code, 200, r.content)
        return r

    def test_etats_sans_identifiants(self):
        eq = Equipement.objects.create(
            company=self.company, produit=self.produit,
            installation=self.inst, created_by=self.user)
        a_verifier = {'etat': 'a_verifier', 'fournisseur': None,
                      'derniere_synchro': None}
        self.assertEqual(self._fiche(eq).data['supervision'], a_verifier)
        config = MonitoringConfig.objects.create(
            company=self.company, installation=self.inst,
            credentials={'login': 'IDENTIFIANT-SECRET'})
        self.assertEqual(self._fiche(eq).data['supervision'], a_verifier)
        synchro = timezone.now()
        for actif, etat in ((False, 'eteinte'), (True, 'reliee')):
            MonitoringConfig.objects.filter(pk=config.pk).update(
                provider='huawei', enabled=actif, last_sync=synchro)
            r = self._fiche(eq)
            self.assertEqual(r.data['supervision'], {
                'etat': etat, 'fournisseur': 'huawei',
                'derniere_synchro': synchro.isoformat()})
            self.assertNotIn(b'IDENTIFIANT-SECRET', r.content)
            self.assertNotIn(b'credentials', r.content)
        liste = self.api.get(URL).data
        lignes = liste['results'] if isinstance(liste, dict) else liste
        self.assertIsNone(lignes[0]['supervision'])
