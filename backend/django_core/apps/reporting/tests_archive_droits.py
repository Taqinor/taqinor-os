"""D4 — l'archive dit, pièce par pièce, ce que la route du document acceptera."""
from unittest import mock

from django.test import SimpleTestCase, TestCase
from django.urls import resolve
from rest_framework.request import Request
from rest_framework.test import APIClient, APIRequestFactory

from apps.reporting import archive, archive_droits
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    COMMERCIAL_RESP_PERMISSIONS, TECHNICIEN_PERMISSIONS)
from authentication.models import Company, CustomUser

V = '/api/django/ventes'


def _user(permissions):
    societe = Company(pk=1, nom='S')
    return CustomUser(pk=9, username='u', company=societe, role=Role(
        pk=5, nom='R', company=societe, permissions=list(permissions)))


def _pieces():
    return [archive._doc('devis', 'Devis', 'D-1', None, f'{V}/devis/1/proposal/'),
            archive._doc('facture', 'Facture', 'F-1', None,
                         f'{V}/factures/1/telecharger-pdf/'),
            archive._doc('avoir', 'Avoir', 'A-1', None,
                         f'{V}/avoirs/1/telecharger-pdf/'),
            archive._doc('bon_commande', 'Bon de commande', 'B-1', None, None),
            archive._doc('pv_reception', 'PV', 'C-1', None,
                         '/api/django/documents/chantiers/1/pv-reception/')]


def _requete(user):
    requete = Request(APIRequestFactory().get('/', {'type': 'devis'}))
    requete.user = user
    return requete


class DroitsParPieceSansBaseTest(SimpleTestCase):
    def _poser(self, permissions, portee=lambda vue, pks: pks):
        with mock.patch.object(archive_droits, '_dans_la_portee', side_effect=portee):
            docs = archive_droits.poser_les_droits(
                _pieces(), _requete(_user(permissions)))
        return {d['type']: d for d in docs}

    def test_le_technicien_n_ouvre_ni_devis_ni_facture_ni_avoir(self):
        docs = self._poser(TECHNICIEN_PERMISSIONS)
        self.assertEqual({t: d['pdf_permis'] for t, d in docs.items()}, {
            'devis': False, 'facture': False, 'avoir': False,
            'bon_commande': False, 'pv_reception': True})
        self.assertIsNone(docs['devis']['download_url'])
        self.assertTrue(docs['devis']['has_pdf'])
        self.assertFalse(docs['bon_commande']['has_pdf'])

    def test_le_commercial_responsable_ouvre_tout(self):
        docs = self._poser(COMMERCIAL_RESP_PERMISSIONS)
        self.assertEqual([t for t, d in docs.items() if not d['pdf_permis']],
                         ['bon_commande'])
        self.assertTrue(docs['facture']['download_url'])

    def test_une_piece_hors_portee_ne_s_offre_pas(self):
        docs = self._poser(COMMERCIAL_RESP_PERMISSIONS,
                           lambda vue, pks: set() if vue.action == 'proposal' else pks)
        self.assertFalse(docs['devis']['pdf_permis'])
        self.assertTrue(docs['facture']['pdf_permis'])

    def test_la_reponse_suit_la_garde_de_la_route(self):
        """Une seule source : fermer la route ferme la pièce."""
        vue = resolve(f'{V}/avoirs/1/telecharger-pdf/').func.cls
        ferme = mock.Mock(has_permission=mock.Mock(return_value=False))
        with mock.patch.object(vue, 'get_permissions', return_value=[ferme]):
            docs = self._poser(COMMERCIAL_RESP_PERMISSIONS)
        self.assertFalse(docs['avoir']['pdf_permis'])

    def test_tout_exporter_suit_son_droit(self):
        for permissions, attendu in ((TECHNICIEN_PERMISSIONS, False),
                                     (['ventes_voir', 'reporting_export'], True)):
            self.assertIs(archive._export_permis(_requete(_user(permissions))), attendu)


class DroitsArchiveTest(TestCase):
    """Le vrai parcours (joué par la CI) : la pièce annoncée = la route."""

    def setUp(self):
        from apps.crm.models import Client
        from apps.installations.models import Installation, Intervention
        from apps.ventes.models import Devis
        societe = Company.objects.create(nom='Droits', slug='arch-droits')
        client = Client.objects.create(nom='Bennani', company=societe)
        self.users = {}
        for nom, permissions in (('Technicien', TECHNICIEN_PERMISSIONS),
                                 ('Vendeur', COMMERCIAL_RESP_PERMISSIONS + ['installation_voir'])):
            role = Role.objects.create(company=societe, nom=nom, permissions=permissions)
            self.users[nom] = CustomUser.objects.create_user(
                username=nom, password='pw', company=societe, role=role)
        devis = Devis.objects.create(
            reference='DEV-DROITS-1', client=client, company=societe,
            statut='accepte', created_by=self.users['Vendeur'])
        self.chantier = Installation.objects.create(
            company=societe, reference='CH-DROITS', client=client, devis=devis,
            created_by=self.users['Vendeur'], statut=Installation.Statut.INSTALLE)
        Intervention.objects.create(company=societe, installation=self.chantier,
                                    technicien=self.users['Technicien'])

    def _docs(self, nom):
        self.api = APIClient()
        self.api.force_authenticate(self.users[nom])
        r = self.api.get(f'/api/django/reporting/archive/chantier/{self.chantier.pk}/')
        self.assertEqual(r.status_code, 200, r.data)
        return {d['type']: d for d in r.data['documents']}

    def test_technicien(self):
        docs = self._docs('Technicien')
        self.assertFalse(docs['devis']['pdf_permis'])
        self.assertIsNone(docs['devis']['download_url'])
        self.assertTrue(docs['pv_reception']['pdf_permis'])
        # Attestation : portée propriétaire, plus étroite que la fiche (ADOC202).
        self.assertFalse(docs['attestation']['pdf_permis'])
        base = f'/api/django/documents/chantiers/{self.chantier.pk}'
        self.assertEqual(self.api.get(f'{base}/attestation/').status_code, 403)

    def test_vendeur(self):
        docs = self._docs('Vendeur')
        self.assertTrue(docs['devis']['pdf_permis'])
        self.assertTrue(docs['devis']['download_url'])
