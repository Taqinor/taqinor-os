"""VC-11 — le client à plusieurs chantiers lit DE QUEL chantier parle sa page."""
from django.test import TestCase

from apps.crm.models import Client
from apps.installations.lieu_du_chantier import lieux_du_client
from apps.installations.models import Installation
from apps.installations.suivi_client import suivi_client
from authentication.models import Company


class LieuDuChantierTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='VC11', slug='vc11')
        self.client_a = Client.objects.create(company=self.company, nom='Atlas', email='a@example.invalid')

    def _chantier(self, ref, ville, adresse=None, **champs):
        return Installation.objects.create(
            company=self.company, client=self.client_a, reference=ref,
            site_ville=ville, site_adresse=adresse, **champs)

    def _lieux(self):
        return lieux_du_client(self.company.pk, self.client_a.pk)

    def test_un_seul_chantier_ne_dit_rien(self):
        seul = self._chantier('CHT-1', 'Casablanca')
        self._chantier('CHT-2', 'Tanger', annule=True)
        self.assertEqual(self._lieux(), {})
        self.assertIsNone(suivi_client(seul)['lieu'])

    def test_la_ville_puis_l_adresse_puis_la_reference(self):
        a = self._chantier('CHT-1', 'Tanger')
        b = self._chantier('CHT-2', 'Casablanca', '1 rue A')
        c = self._chantier('CHT-3', 'casablanca ', '2 rue B')
        d = self._chantier('CHT-4', None)
        self.assertEqual(self._lieux(), {a.pk: 'Tanger', b.pk: '1 rue A', c.pk: '2 rue B', d.pk: 'CHT-4'})
        self.assertEqual(suivi_client(a)['lieu'], 'Tanger')
