"""Qui voit et qui change quoi dans Paramètres, rôle par rôle, section par section.

Le tableau ``contract_samples/tables/acces_par_role.json`` dit, pour chaque section, ce que
chaque rôle livré y peut (« modifie », « voit », « cache ») et quels rôles le
serveur laisse passer sur chacune de ses routes. Ce module joue les routes ;
``frontend/src/pages/parametres/accesParRole.test.jsx`` joue le menu, les
adresses et les écrans depuis le MÊME fichier."""
import json
import re
from pathlib import Path

from django.test import TestCase
from drf_spectacular.generators import EndpointEnumerator
from rest_framework.test import APIClient

from apps.roles import permissions_registre as registre
from apps.roles.models import Role
from authentication.models import Company, CustomUser

CHEMIN = Path(__file__).parent / 'contract_samples' / 'tables' / 'acces_par_role.json'
HORS_SECTIONS = CHEMIN.with_name('routes_hors_sections.json')
PERMISSIONS = {
    'Directeur': registre.DIRECTEUR_PERMISSIONS,
    'Commercial responsable': registre.COMMERCIAL_RESP_PERMISSIONS,
    'Technicien responsable': registre.TECHNICIEN_RESP_PERMISSIONS,
    'Commercial': registre.COMMERCIAL_PERMISSIONS,
    'Technicien': registre.TECHNICIEN_PERMISSIONS,
}


class AccesParRoleTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        societe = Company.objects.create(nom='Accès', slug='acces-par-role')
        cls.societe = societe
        cls.comptes = {}
        for i, (nom, codes) in enumerate(PERMISSIONS.items()):
            role = Role.objects.create(
                company=societe, nom=nom, permissions=list(codes), est_systeme=True)
            cls.comptes[nom] = CustomUser.objects.create_user(
                username=f'acces_{i}', password='x', company=societe, role=role,
                role_legacy=CustomUser.tier_for_role(role))

    def _statut(self, nom, methode, url):
        url = url.replace('{societe}', str(self.societe.pk))
        api = APIClient(raise_request_exception=False)
        api.force_authenticate(self.comptes[nom])
        if methode == 'get':
            return api.get(url).status_code
        return getattr(api, methode)(url, {}, format='json').status_code

    def test_chaque_route_laisse_passer_les_roles_du_tableau(self):
        for section in json.loads(CHEMIN.read_text(encoding='utf-8')):
            for route, permis in section['routes'].items():
                methode, url = route.split()
                for nom in PERMISSIONS:
                    with self.subTest(section=section['cle'], route=route, role=nom):
                        statut = self._statut(nom, methode, url)
                        self.assertNotIn(statut, (401, 405, 500))
                        self.assertEqual(statut != 403, nom in permis, statut)

    def test_une_section_cachee_ou_lue_est_refusee_par_le_serveur(self):
        """Cachée : rien ne passe ; en lecture : aucune écriture ne passe. Seule
        exception, une route dont un autre écran a besoin, raison écrite."""
        for section in json.loads(CHEMIN.read_text(encoding='utf-8')):
            ailleurs = section.get('ouvert_ailleurs', {})
            for route, permis in section['routes'].items():
                for nom, acces in section['acces'].items():
                    interdit = acces == 'cache' or (
                        acces == 'voit' and not route.startswith('get '))
                    with self.subTest(section=section['cle'], route=route, role=nom):
                        if interdit and nom in permis:
                            self.assertTrue(ailleurs.get(route), 'route ouverte sans raison écrite')
                        if acces == 'modifie' and not any(
                                nom in p for r, p in section['routes'].items() if not r.startswith('get ')):
                            self.fail('section dite modifiable, toute écriture refusée')
            self.assertLessEqual(set(ailleurs), set(section['routes']))

    def _hors_sections(self):
        return {route: groupe['roles']
                for groupe in json.loads(HORS_SECTIONS.read_text(encoding='utf-8'))
                for route in groupe['routes']}

    def test_les_routes_hors_sections_laissent_passer_leurs_roles(self):
        for route, permis in self._hors_sections().items():
            methode, url = route.split()
            for nom in PERMISSIONS:
                with self.subTest(route=route, role=nom):
                    statut = self._statut(nom, methode, url)
                    self.assertNotIn(statut, (401, 405, 500))
                    self.assertEqual(statut != 403, nom in permis, statut)

    def test_aucune_route_n_echappe_aux_deux_tableaux(self):
        """Une route neuve dit qui elle laisse passer, sinon ce test échoue."""
        def forme(route):
            return re.sub(r'(?<=/)(\d+|\{[^}]+\}|devis)(?=/)', '#', route)
        dites = {forme(r) for s in json.loads(CHEMIN.read_text(encoding='utf-8'))
                 for r in s['routes']} | {forme(r) for r in self._hors_sections()}
        servies = {
            forme(f'{methode.lower()} {url}')
            for url, _rx, methode, _vue in EndpointEnumerator().get_api_endpoints()
            if re.match(r'/api/django/(parametres|automation|notifications)/', url)
            and '{format}' not in url}
        self.assertGreater(len(servies), 200)
        self.assertEqual(servies - dites, set())
