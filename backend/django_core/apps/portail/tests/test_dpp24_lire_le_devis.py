"""D-PP-24 (W) — lire son devis depuis « Votre dossier », sans lien de proposition ouvert."""
from unittest.mock import patch

from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.portail import lien_dossier
from apps.portail.models import LienDossierClient
from apps.portail.tests.test_ntprt11_mes_factures import make_client, make_company
from apps.ventes import selectors_portail as ventes
from apps.ventes.models import Devis, ShareLink


class LireLeDevisTests(TestCase):
    def setUp(self):
        cache.clear()
        self.company = make_company('w-co', 'W')
        self.client_ = make_client(self.company, 'Alpha')
        self.devis = self._devis(self.client_, 'DEV-W-1')
        self.page = f'/api/django/public/portail/dossier/{lien_dossier.ouvrir(self.company, self.client_, None).token}/'
        self.api = APIClient()
        # Ventes dit quel devis se lit (`pdf`) et rend son PDF officiel : ici, tout devis listé.
        lignes = ventes.devis_du_dossier_client
        for nom, faux in (('devis_du_dossier_client', lambda *a: [{**d, 'pdf': self.lisible} for d in lignes(*a)]),
                          ('pdf_devis_du_client', lambda *a: (b'%PDF-devis', 'Devis_DEV-W-1.pdf'))):
            double = patch.object(ventes, nom, side_effect=faux, create=True)
            setattr(self, nom, double.start())
            self.addCleanup(double.stop)
        self.lisible = True

    def _devis(self, client, reference, statut='envoye'):
        return Devis.objects.create(company=self.company, client=client, reference=reference, statut=statut)

    def _lire(self, devis=None):
        return self.api.get(f'{self.page}documents/devis/{(devis or self.devis).pk}/')

    def test_le_devis_envoye_se_lit_et_rien_ne_change(self):
        self.assertTrue(self.api.get(self.page).json()['devis'][0]['pdf'])
        for statut in ('envoye', 'accepte', 'refuse', 'expire'):
            with self.subTest(statut):
                Devis.objects.filter(pk=self.devis.pk).update(statut=statut)
                r = self._lire()
                self.assertEqual((r.status_code, r.content), (200, b'%PDF-devis'))
                self.assertEqual((r['Content-Type'], r['Cache-Control']), ('application/pdf', 'no-store'))
                self.devis.refresh_from_db()
                self.assertEqual(self.devis.statut, statut)
        self.assertFalse(ShareLink.objects.exists())

    def _refuse(self, devis=None):
        self.assertEqual(self._lire(devis).status_code, 404)
        self.pdf_devis_du_client.assert_not_called()

    def test_le_devis_d_un_autre_client_est_introuvable(self):
        self._refuse(self._devis(make_client(self.company, 'Beta'), 'DEV-W-2'))

    def test_un_brouillon_est_introuvable(self):
        self._refuse(self._devis(self.client_, 'DEV-W-3', 'brouillon'))

    def test_un_devis_protege_par_son_lien_est_introuvable(self):
        self.lisible = False
        self.assertFalse(self.api.get(self.page).json()['devis'][0]['pdf'])
        self._refuse()

    def test_un_client_anonymise_ne_lit_plus_rien(self):
        Client.objects.filter(pk=self.client_.pk).update(is_anonymized=True)
        self._refuse()

    def test_un_lien_coupe_ou_expire_ne_lit_plus_rien(self):
        for champ in ('revoque_le', 'expire_le'):
            with self.subTest(champ):
                LienDossierClient.objects.update(revoque_le=None, expire_le='2099-01-01T00:00:00Z')
                LienDossierClient.objects.update(**{champ: '2026-01-01T00:00:00Z'})
                self._refuse()

    def test_un_rendu_en_panne_se_dit_sans_detail(self):
        self.pdf_devis_du_client.side_effect = RuntimeError('hôte interne')
        r = self._lire()
        self.assertEqual(r.status_code, 503)
        self.assertNotIn('interne', r.content.decode())
