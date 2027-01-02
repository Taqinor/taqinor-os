"""AUDV22 (DRAFT165-123/124) — endpoint `verifier-doublon` (ARC20).

`find_by_ice`/`find_by_email` existaient déjà (testés au niveau sélecteur par
`test_arc20_recoupement.py`) mais aucun endpoint ne les exposait AVANT la
création d'un Client/Fournisseur — seul le rapport `doublons/` (admin-only,
a posteriori) les consommait. Ce fichier couvre UNIQUEMENT le câblage HTTP
de la recherche EXACTE anti-doublon ; la logique des sélecteurs reste
couverte par `test_arc20_recoupement.py` (non dupliquée ici).

Run:
    python manage.py test apps.tiers.tests.test_audv22_verifier_doublon -v 2
"""
from testkit.base import TenantAPITestCase

from apps.tiers.models import Tiers


class VerifierDoublonEndpointTests(TenantAPITestCase):
    URL = '/api/django/tiers/tiers/verifier-doublon/'

    def test_ice_match_trouve(self):
        Tiers.objects.create(
            company=self.company, nom='Import Solaire SARL', ice='ICE-42',
            is_fournisseur=True)
        r = self.client_as().get(self.URL, {'ice': 'ice-42'})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(len(r.data['ice_matches']), 1)
        self.assertEqual(r.data['ice_matches'][0]['nom'], 'Import Solaire SARL')
        self.assertTrue(r.data['ice_matches'][0]['roles']['fournisseur'])
        self.assertEqual(r.data['email_matches'], [])

    def test_email_match_trouve(self):
        Tiers.objects.create(
            company=self.company, nom='Client X', email='x@example.ma',
            is_client=True)
        r = self.client_as().get(self.URL, {'email': 'X@Example.ma'})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(len(r.data['email_matches']), 1)
        self.assertTrue(r.data['email_matches'][0]['roles']['client'])

    def test_aucun_match_liste_vide(self):
        r = self.client_as().get(self.URL, {'ice': 'INCONNU'})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['ice_matches'], [])
        self.assertEqual(r.data['email_matches'], [])

    def test_sans_parametre_aucune_correspondance(self):
        # ENF10 — advisory, jamais bloquant : aucun paramètre => 200 vide.
        r = self.client_as().get(self.URL)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['ice_matches'], [])
        self.assertEqual(r.data['email_matches'], [])

    def test_company_scoped(self):
        Tiers.objects.create(
            company=self.other_company, nom='Autre société', ice='ICE-99')
        r = self.client_as().get(self.URL, {'ice': 'ICE-99'})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['ice_matches'], [])

    def _noms_trouves(self, *droits):
        from apps.roles.models import Role
        for nom, drapeau in (('Client', 'is_client'),
                             ('Fournisseur', 'is_fournisseur'),
                             ('Partenaire', 'is_partenaire')):
            Tiers.objects.create(company=self.company, nom=nom, ice='ICE-7',
                                 email='meme@taqinor.ma', **{drapeau: True})
        self.user.role = Role.objects.create(
            company=self.company, nom='Deux droits', permissions=list(droits))
        self.user.role_legacy = ''
        self.user.save()
        r = self.client_as().get(
            self.URL, {'ice': 'ICE-7', 'email': 'meme@taqinor.ma'})
        self.assertEqual(r.status_code, 200, r.content)
        noms = [sorted(t['nom'] for t in r.data[cle])
                for cle in ('ice_matches', 'email_matches')]
        self.assertEqual(noms[0], noms[1])
        return noms[0]

    def test_sans_droit_crm_ni_stock_aucun_client_ni_fournisseur(self):
        # TR-11 — mesuré avant : les trois noms, pour deux droits de documents.
        self.assertEqual(
            self._noms_trouves('ged_voir', 'ged_televerser'), ['Partenaire'])

    def test_le_commercial_est_prevenu_du_doublon_d_un_collegue(self):
        self.assertEqual(
            self._noms_trouves('crm_voir', 'records_scope_soi'),
            ['Client', 'Partenaire'])

    def test_l_acheteur_est_prevenu_du_doublon_d_un_fournisseur(self):
        self.assertEqual(
            self._noms_trouves('stock_voir'), ['Fournisseur', 'Partenaire'])
