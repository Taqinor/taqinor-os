"""TP-28 — « Il reste à régler » : les réglages vides qui servent aux documents.

Lecture seule, rangée par société ; la société n'est jamais lue de la requête.
"""
import json
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.parametres.models_company import CompanyProfile
from authentication.models import Company

User = get_user_model()
URL = '/api/django/parametres/reste-a-regler/'
ECHANTILLON = (Path(__file__).parent / 'contract_samples'
               / 'reste_a_regler.json')
TOUT = {
    'nom': 'Société Essai', 'adresse': '1 rue Essai', 'telephone': '0600000000',
    'ice': '000000000000000', 'identifiant_fiscal': '00000000', 'rc': '1',
    'rib': '000000000000000000000000', 'logo_key': 'logos/essai.png',
}


class ResteAReglerTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='TP28', slug='tp28')
        self.autre = Company.objects.create(nom='TP28 autre', slug='tp28b')
        self.user = User.objects.create_user(
            username='tp28', password='x', company=self.company,
            role_legacy='responsable')
        CompanyProfile.get(company=self.company)

    def _regler(self, company, **valeurs):
        profil = CompanyProfile.get(company=company)
        for champ, valeur in valeurs.items():
            setattr(profil, champ, valeur)
        profil.save()

    def _manques(self):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION='Bearer %s' % AccessToken.for_user(self.user))
        reponse = api.get(URL)
        self.assertEqual(reponse.status_code, 200)
        return reponse.data['manques']

    def test_sans_ice_la_ligne_parait_puis_disparait(self):
        self._regler(self.company, **{**TOUT, 'ice': ''})
        manques = self._manques()
        self.assertEqual([m['cle'] for m in manques], ['ice'])
        exemple = json.loads(ECHANTILLON.read_text(encoding='utf-8'))
        self.assertEqual(manques, exemple['exemple']['manques'])
        self._regler(self.company, ice=TOUT['ice'])
        self.assertEqual(self._manques(), [])

    def test_profil_vide_liste_chaque_reglage_vide(self):
        self.assertEqual(
            [m['cle'] for m in self._manques()],
            ['ice', 'identifiant_fiscal', 'rc', 'adresse', 'telephone',
             'rib', 'logo'])

    def test_le_profil_d_une_autre_societe_ne_compte_pas(self):
        self._regler(self.autre, **TOUT)
        self.assertIn('ice', [m['cle'] for m in self._manques()])

    def test_anonyme_refuse(self):
        self.assertEqual(APIClient().get(URL).status_code, 401)
