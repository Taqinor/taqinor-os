"""D3 (vérification du lot 4) — l'archive documentaire d'un chantier s'ouvre à
qui ouvre la fiche : même portée (``chantiers_du_compte``), même société."""
from types import SimpleNamespace
from unittest import mock

from django.http import QueryDict
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from authentication.models import Company
from apps.installations.models import Installation, Intervention
from apps.roles.permissions_registre import TECHNICIEN_PERMISSIONS


class PorteeSansBaseTest(SimpleTestCase):
    """La portée est demandée à la source de la fiche, jamais recopiée."""

    def test_l_archive_demande_la_portee_de_la_fiche(self):
        from apps.reporting import archive
        chantier = Installation(pk=70, reference='CHT-70',
                                statut=Installation.Statut.EN_COURS)
        servi = mock.Mock()
        servi.get.return_value = chantier
        user = SimpleNamespace(company_id=1, company=Company(pk=1), is_superuser=False,
                               role_id=None, role=None, is_responsable=True, is_authenticated=True)
        requete = SimpleNamespace(user=user, query_params=QueryDict())
        with mock.patch('apps.installations.selectors_portee.chantiers_du_compte',
                        return_value=servi) as portee:
            reponse = archive.archive_chantier.cls.get(
                SimpleNamespace(), requete, pk=70)
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data['chantier']['reference'], 'CHT-70')
        self.assertIs(portee.call_args.args[1], user)
        servi.get.assert_called_once_with(pk=70, company=user.company)


class PorteeArchiveTest(TestCase):
    """Le vrai parcours (joué par la CI)."""

    def setUp(self):
        from django.contrib.auth import get_user_model
        from apps.crm.models import Client
        from apps.roles.models import Role
        self.societe = Company.objects.create(nom='Portee', slug='arch-portee')
        role = Role.objects.create(company=self.societe, nom='Technicien',
                                   permissions=TECHNICIEN_PERMISSIONS)
        creer = get_user_model().objects.create_user
        self.tech = creer(username='arch_tech', password='pw',
                          company=self.societe, role=role)
        self.autre = creer(username='arch_autre', password='pw', company=self.societe)
        client = Client.objects.create(nom='Bennani', company=self.societe)

        def chantier(ref, societe=self.societe, client=client):
            return Installation.objects.create(
                company=societe, reference=ref, client=client,
                created_by=self.autre, statut=Installation.Statut.INSTALLE)
        self.sien, self.etranger = chantier('CH-SIEN'), chantier('CH-ETRANGER')
        ailleurs = Company.objects.create(nom='Ailleurs', slug='arch-ailleurs')
        self.dehors = chantier('CH-DEHORS', ailleurs, Client.objects.create(
            nom='Alami', company=ailleurs))
        for cible in (self.sien, self.dehors):
            Intervention.objects.create(
                company=cible.company, installation=cible, technicien=self.tech)
        self.api = APIClient()
        self.api.force_authenticate(self.tech)

    def _statuts(self, chantier):
        return [self.api.get(f'/api/django/{base}/{chantier.pk}/').status_code
                for base in ('installations/chantiers', 'reporting/archive/chantier')]

    def test_la_fiche_et_l_archive_repondent_pareil(self):
        self.assertEqual(self._statuts(self.sien), [200, 200])
        self.assertEqual(self._statuts(self.etranger), [404, 404])
        self.assertEqual(self._statuts(self.dehors), [404, 404])

    def test_l_export_garde_son_droit(self):
        r = self.api.get(f'/api/django/reporting/archive/chantier/{self.sien.pk}/',
                         {'export': 'xlsx'})
        self.assertEqual(r.status_code, 403)
