"""Rejeu des chantiers L5, lot 4 : les défauts de l'intervention tenus au
serveur (P48-02, P48-04, P410-01, P410-03)."""
from datetime import date, timedelta
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from authentication.models import Company
from apps.crm.models import Client
from apps.installations import partage_rapport, public_views, whatsapp_client
from apps.installations.models import Installation, Intervention
from apps.roles.models import Role
from core.conflit_etat import ConflitEtat

User = get_user_model()
BASE = '/api/django/installations'
PROFILS = ('Directeur', 'Responsable', 'Technicien', 'Admin Ventes')
Statut = Intervention.Statut


def _interv(**champs):
    """Une intervention en mémoire, terminée aujourd'hui sauf mention."""
    return SimpleNamespace(**{**dict(
        annulee=False, installation=SimpleNamespace(annule=False),
        statut=Statut.TERMINEE, cloturee_notifiee_le=None,
        date_realisee=timezone.localdate(), date_creation=timezone.now(),
        ensure_lien_rapport_token=mock.Mock(return_value='jeton')), **champs})


class RapportPartageableTests(SimpleTestCase):
    """P48-02 — un lien donné est un lien qui s'ouvre."""

    REFUS = (
        ({'statut': Statut.EN_ROUTE}, partage_rapport.MOTIF_NON_TERMINEE),
        ({'annulee': True}, partage_rapport.MOTIF_ANNULEE),
        ({'installation': SimpleNamespace(annule=True)}, partage_rapport.MOTIF_ANNULEE),
        ({'date_realisee': timezone.localdate() - timedelta(days=91)},
         partage_rapport.MOTIF_EXPIRE),
    )

    def test_une_seule_regle_pour_le_lien_et_la_page(self):
        self.assertIs(public_views._rapport_publiable, partage_rapport.rapport_partageable)
        for statut in (Statut.TERMINEE, Statut.VALIDEE):
            self.assertTrue(partage_rapport.rapport_partageable(_interv(statut=statut)))
        for champs, motif in self.REFUS:
            self.assertEqual(
                partage_rapport.motif_non_partageable(_interv(**champs)), motif)

    def test_lien_refuse_sans_creer_de_jeton(self):
        """Mutant : créer le jeton avant de juger ⇒ échec."""
        for champs, motif in self.REFUS:
            interv = _interv(**champs)
            with self.assertRaises(ConflitEtat) as refus:
                whatsapp_client.corps_lien_rapport(interv, mock.Mock())
            self.assertEqual(str(refus.exception.detail), motif)
            interv.ensure_lien_rapport_token.assert_not_called()


class _Socle(TestCase):
    def setUp(self):
        self.company = Company.objects.create(slug='rejeu-l4b', nom='Rejeu L4B')
        call_command('init_roles', verbosity=0)
        self.comptes = {nom: User.objects.create_user(
            username=f'l4b-{nom}', password='x', company=self.company,
            role=Role.objects.get(company=self.company, nom=nom)) for nom in PROFILS}
        self.inst = Installation.objects.create(
            company=self.company, reference='CHT-L4B',
            client=Client.objects.create(company=self.company, nom='Berrada'),
            created_by=self.comptes['Directeur'],
            technicien_responsable=self.comptes['Technicien'])
        self.iv = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention=Intervention.Type.POSE, date_prevue=date.today(),
            technicien=self.comptes['Technicien'],
            created_by=self.comptes['Directeur'])
        self.url = f'{BASE}/interventions/{self.iv.pk}/'

    def _api(self, nom):
        api = APIClient()
        api.force_authenticate(self.comptes[nom])
        return api


class LienDuRapportTests(_Socle):
    def _servi(self):
        api = self._api('Directeur')
        fiche, liste = api.get(self.url), api.get(f'{BASE}/interventions/')
        self.assertEqual((fiche.status_code, liste.status_code), (200, 200))
        lignes = liste.data['results'] if isinstance(liste.data, dict) else liste.data
        ligne = next(x for x in lignes if x['id'] == self.iv.pk)
        self.assertIs(ligne['peut_partager_rapport'], True)
        self.assertIs(ligne['rapport_partageable'], fiche.data['rapport_partageable'])
        return fiche.data['rapport_partageable']

    def test_lien_refuse_avant_la_fin_puis_donne(self):
        api = self._api('Directeur')
        self.assertIs(self._servi(), False)
        r = api.get(f'{self.url}lien-rapport/')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('Terminez d', str(r.data['detail']))
        self.iv.refresh_from_db()
        self.assertFalse(self.iv.lien_rapport_token)
        Intervention.objects.filter(pk=self.iv.pk).update(statut=Statut.TERMINEE)
        self.assertIs(self._servi(), True)
        r = api.get(f'{self.url}lien-rapport/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(r.data['token'])

    def test_couper_un_lien_reste_possible_apres_annulation(self):
        self.iv.ensure_lien_rapport_token()
        Intervention.objects.filter(pk=self.iv.pk).update(annulee=True)
        r = self._api('Directeur').post(f'{self.url}couper-lien-rapport/')
        self.assertEqual(r.status_code, 200, r.data)
        self.iv.refresh_from_db()
        self.assertFalse(self.iv.lien_rapport_token)
