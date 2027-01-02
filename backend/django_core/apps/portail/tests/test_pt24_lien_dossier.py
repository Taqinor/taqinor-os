"""PT-24 (D-PP-24) — « Votre dossier » : le client lit SES factures par un lien
sans compte, que seul un responsable ouvre et ferme."""
import json
import pathlib
from datetime import date, timedelta
from unittest.mock import patch

from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.facturation.models import Facture, Paiement
from apps.portail import lien_dossier
from apps.portail.avis_virement import RESUME_TACHE
from apps.portail.models import LienDossierClient
from apps.portail.services import reactiver_acces_client, revoquer_acces_client
from apps.portail.tests.test_ntprt11_mes_factures import make_client, make_company, make_facture
from apps.records.models import Activity
from authentication.models import CustomUser
from core.chemins_sensibles import masquer

CONTRAT = json.loads((pathlib.Path(__file__).parents[1] / 'contract_samples'
                      / 'dossier_client.json').read_text(encoding='utf-8'))


class LienDossierTests(TestCase):
    def setUp(self):
        cache.clear()
        self.company = make_company('pt24-co', 'PT24')
        self.client_a = make_client(self.company, 'Alpha')
        self.facture = make_facture(self.company, self.client_a)
        self.autre = make_facture(self.company, make_client(self.company, 'Beta'))
        self.bureau = APIClient()
        self.bureau.force_authenticate(CustomUser.objects.create_user(
            username='pt24-chef', password='x', company=self.company, role_legacy='admin'))
        self.url_bureau = f'/api/django/portail/clients/{self.client_a.pk}/lien-dossier/'
        self.public = APIClient()

    def _ouvrir(self):
        r = self.bureau.post(self.url_bureau)
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(set(r.json()), set(CONTRAT['exemple_lien']))
        return '/api/django/public/portail/dossier/' + r.json()['url'].rsplit('/', 1)[1] + '/'

    def test_le_client_lit_ses_factures_et_annonce_son_virement(self):
        Paiement.objects.create(company=self.company, facture=self.facture,
                                montant='500.00', date_paiement=date.today())
        Paiement.objects.create(company=self.company, facture=self.facture, montant='10.00',
                                date_paiement=date.today(), statut=Paiement.Statut.REJETE)
        page = self._ouvrir()
        self.assertEqual(masquer(page), '/api/django/public/portail/dossier/<masqué>/')
        r = self.public.get(page)
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r['Cache-Control'], 'no-store')
        self.assertLessEqual(set(r.json()), set(CONTRAT['exemple']))
        ligne, = r.json()['factures']
        self.assertEqual(set(ligne), set(CONTRAT['exemple']['factures'][0]))
        self.assertEqual((ligne['montant_ttc'], ligne['montant_du'],
                          [x['montant'] for x in ligne['reglements']]),
                         ('1200.00', '700.00', ['500.00']))
        with patch('apps.ventes.selectors_portail.pdf_facture_portail',
                   return_value=(b'%PDF-1.7', 'Facture.pdf')):
            pdf = self.public.get(f'{page}factures/{self.facture.pk}/pdf/')
            self.assertEqual((pdf.status_code, pdf.content), (200, b'%PDF-1.7'))
            # La facture d'un autre client est introuvable, par le même lien.
            self.assertEqual(self.public.get(f'{page}factures/{self.autre.pk}/pdf/').status_code, 404)
        corps = {'date': date.today().isoformat(), 'montant': '700.00'}
        geste = f'{page}factures/{self.facture.pk}/virement-effectue/'
        self.assertEqual(self.public.post(geste, corps).status_code, 201)
        # RES-3 : la même annonce renvoyée est la même ; un autre montant est refusé.
        self.assertEqual(self.public.post(geste, corps).status_code, 201)
        self.assertEqual(self.public.post(geste, {**corps, 'montant': '600.00'}).status_code, 409)
        self.assertEqual(Activity.objects.filter(summary=RESUME_TACHE).count(), 1)
        self.assertEqual(Facture.objects.get(pk=self.facture.pk).montant_du, 700)

    def test_un_lien_ferme_ou_expire_n_ouvre_plus_rien(self):
        page = self._ouvrir()
        self.assertEqual(self._ouvrir(), page)  # un seul lien, prolongé
        LienDossierClient.objects.update(expire_le=timezone.now() - timedelta(minutes=1))
        self.assertEqual(self.public.get(page).status_code, 404)
        nouvelle = self._ouvrir()
        self.assertNotEqual(nouvelle, page)
        self.assertEqual(self.bureau.delete(self.url_bureau).status_code, 204)
        self.assertEqual(self.public.get(nouvelle).status_code, 404)
        self.assertIsNone(self.bureau.get(self.url_bureau).json()['url'])

    def test_retirer_l_acces_du_client_ferme_son_dossier_et_lui_seul(self):
        """VC-10 — le lien montrait encore les montants après la révocation."""
        page = self._ouvrir()
        voisin = lien_dossier.ouvrir(self.company, self.autre.client, None)
        revoquer_acces_client(self.company, self.client_a.pk)
        self.assertEqual(self.public.get(page).status_code, 404)
        self.assertIsNotNone(lien_dossier.resoudre(voisin.token))
        reactiver_acces_client(self.company, self.client_a.pk)
        self.assertEqual(self.public.get(page).status_code, 404)

    def test_un_client_anonymise_n_a_plus_de_dossier(self):
        page = self._ouvrir()
        type(self.client_a).objects.filter(pk=self.client_a.pk).update(is_anonymized=True)
        self.assertEqual(self.public.get(page).status_code, 404)

    def test_reserve_aux_responsables_de_la_societe(self):
        simple = APIClient()
        simple.force_authenticate(CustomUser.objects.create_user(
            username='pt24-simple', password='x', company=self.company))
        self.assertEqual(simple.post(self.url_bureau).status_code, 403)
        ailleurs = APIClient()
        ailleurs.force_authenticate(CustomUser.objects.create_user(
            username='pt24-ailleurs', password='x', role_legacy='admin',
            company=make_company('pt24-b', 'Autre')))
        self.assertEqual(ailleurs.post(self.url_bureau).status_code, 404)
        self.assertFalse(LienDossierClient.objects.exists())

    def test_pt40_la_page_dit_qui_l_envoie_et_rien_de_vide(self):
        from apps.parametres.models import CompanyProfile
        page = self._ouvrir()
        profil = CompanyProfile.get(self.company)
        CompanyProfile.objects.filter(pk=profil.pk).update(
            nom='', telephone='', adresse='12, rue des Exemples\nCasablanca ')
        self.assertEqual(self.public.get(page).json()['societe'], {
            'nom': self.company.nom, 'telephone': None, 'adresse': '12, rue des Exemples Casablanca'})
