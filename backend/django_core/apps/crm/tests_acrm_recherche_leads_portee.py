"""ACRM30 (C-ACRM-025) — la recherche minimale de leads
(``crm.selectors.rechercher_leads_minimal``) est bornée aux leads VISIBLES
de l'appelant.

Sonde V_VA LSEL-5 : depuis Visites, un Commercial responsable (portée
sous-arbre) trouvait le lead PROBE d'un collègue hors de son sous-arbre —
id, nom et téléphone. Désormais : absent ; un lead de son sous-arbre est
trouvé ; un admin trouve tout.

Rôles réels ; aucun mock.
"""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from apps.crm.models import Lead
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    COMMERCIAL_PERMISSIONS, COMMERCIAL_RESP_PERMISSIONS, DIRECTEUR_PERMISSIONS,
    SCOPE_SUBTREE)

User = get_user_model()
URL = '/api/django/visites/leads-recherche/'


class RechercheLeadsPorteeTests(TestCase):

    def setUp(self):
        self.company = Company.objects.create(
            nom='ACRM30 Solaire', slug='acrm30-recherche')
        # 19/11/2026 — « Commercial responsable » voit tout ; portée sous-arbre posée ici exprès.
        resp = Role.objects.create(
            company=self.company, nom='Commercial responsable',
            permissions=[*COMMERCIAL_RESP_PERMISSIONS, SCOPE_SUBTREE],
            est_systeme=True)
        directeur = Role.objects.create(
            company=self.company, nom='Directeur',
            permissions=list(DIRECTEUR_PERMISSIONS), est_systeme=True)
        self.moi = User.objects.create_user(
            username='acrm30-moi', password='x', company=self.company,
            role=resp)
        self.collegue = User.objects.create_user(
            username='acrm30-collegue', password='x', company=self.company,
            role=resp)
        self.admin = User.objects.create_user(
            username='acrm30-admin', password='x', company=self.company,
            role=directeur)
        self.sonde = Lead.objects.create(
            company=self.company, nom='PROBE Collegue', owner=self.collegue,
            telephone='+212661303030')
        self.mien = Lead.objects.create(
            company=self.company, nom='PROBE Moi', owner=self.moi)

    def _ids(self, user):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=(
            f'Bearer {AccessToken.for_user(user)}'))
        resp = api.get(URL, {'q': 'PROBE'})
        self.assertEqual(resp.status_code, 200, resp.content)
        return {ligne['id'] for ligne in resp.data['results']}

    def test_hors_portee_absent(self):
        self.assertNotIn(self.sonde.pk, self._ids(self.moi))

    def test_en_portee_trouve(self):
        self.assertIn(self.mien.pk, self._ids(self.moi))

    def test_admin_tout(self):
        self.assertEqual(self._ids(self.admin), {self.sonde.pk, self.mien.pk})


class RechercheListeLeadsTests(TestCase):
    """Lot S19 (L5F-061 à L5F-063) — ``GET /crm/leads/?search=`` trouve le lead
    sans accents, par ses 9 derniers chiffres (téléphone ET WhatsApp), sans
    ouvrir les coordonnées à un rôle privé de ``client_pii_voir`` ni sortir de
    la portée ou de la société. Noms et numéros inventés."""

    LISTE = '/api/django/crm/leads/'

    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='S19 Solaire', slug='s19-recherche')
        cls.autre_societe = Company.objects.create(nom='S19 Voisine', slug='s19-voisine')
        cls.directeur = cls._compte('directeur', DIRECTEUR_PERMISSIONS)
        # Tous les droits SAUF les coordonnées : 0 lead = le masquage, pas la portée.
        cls.masque = cls._compte('masque', [
            p for p in DIRECTEUR_PERMISSIONS if p != 'client_pii_voir'])
        cls.commercial = cls._compte('commercial', COMMERCIAL_PERMISSIONS)
        cls.kenitra = cls._lead(nom='Zéroual', prenom='Édith', ville='Kénitra')
        cls.tel = cls._lead(nom='Numero Fixe', telephone='06 12 34 56 78',
                            email='fixe.s19@example.test')
        cls.wa = cls._lead(nom='Numero Mobile', whatsapp='+212 698-76-54-32')

    @classmethod
    def _compte(cls, nom, permissions):
        role = Role.objects.create(company=cls.company, nom=f'S19 {nom}',
                                   permissions=list(permissions))
        return User.objects.create_user(username=f's19-{nom}', password='x',
                                        company=cls.company, role=role)

    @classmethod
    def _lead(cls, **attrs):
        attrs.setdefault('company', cls.company)
        attrs.setdefault('owner', cls.directeur)
        return Lead.objects.create(**attrs)

    def _trouves(self, terme, user=None):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=(
            f'Bearer {AccessToken.for_user(user or self.directeur)}'))
        resp = api.get(self.LISTE, {'search': terme})
        self.assertEqual(resp.status_code, 200, resp.content)
        return {ligne['id'] for ligne in resp.data['results']}

    def _attendre(self, attendus, termes, user=None):
        for terme in termes:
            with self.subTest(terme=terme):
                self.assertEqual(self._trouves(terme, user), {x.pk for x in attendus})

    # ── L5F-061 : accents, majuscules, ordre du nom ────────────────────────
    def test_sans_accents_ni_majuscules(self):
        self._attendre([self.kenitra], [
            'kenitra', 'KENITRA', 'Kénitra', 'KÉNITRA', 'zeroual', 'edith'])

    def test_accent_tape_en_trop(self):
        sans = self._lead(nom='Berrada', ville='Sale')
        self._attendre([sans], ['Salé', 'bérrada'])

    def test_les_deux_ordres_du_nom(self):
        self._attendre([self.kenitra], [
            'edith zeroual', 'zeroual edith', 'Édith Zéroual', 'ZEROUAL Edith',
            'zeroual kenitra'])
        self._attendre([], ['edith berrada'])
