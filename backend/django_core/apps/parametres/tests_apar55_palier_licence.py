"""APAR55 — modifier un palier ``PlanLicence`` dans l'admin laisse une trace
``licence`` pour chaque société du palier, ``modules_inclus`` est validé contre
les manifestes, et un palier inactif ou vide ne verrouille plus en silence les
modules (repli « pas de plan ») — C-APAR-052."""
from django.contrib import admin as django_admin
from django.contrib.auth import get_user_model
from django.test import RequestFactory, TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.adminops.admin import PlanLicenceAdmin, PlanLicenceAdminForm
from apps.adminops.models import PlanLicence
from apps.parametres import feature_flags as plan_flags
from apps.parametres.models import CompanyProfile, SettingsAuditLog
from authentication.models import Company

User = get_user_model()


class PalierLicenceTests(TestCase):
    def setUp(self):
        # `adminops/0003` sème starter/pro/enterprise : mise à jour, jamais
        # `create` (contrainte unique sur `code`).
        self.plan, _ = PlanLicence.objects.update_or_create(
            code=PlanLicence.Code.ENTERPRISE,
            defaults={'nom': 'probe', 'actif': True,
                      'modules_inclus': ['crm', 'ventes']})
        self.co1 = Company.objects.create(nom='APAR55 A', slug='apar55-a')
        self.co2 = Company.objects.create(nom='APAR55 B', slug='apar55-b')
        for co in (self.co1, self.co2):
            CompanyProfile.objects.create(company=co, nom=co.nom, plan=self.plan)
        self.root = User.objects.create_superuser(
            username='apar55_root', password='x', email='root@apar55.test')
        self.admin = User.objects.create_user(
            username='apar55_admin', password='x', role_legacy='admin',
            company=self.co1)

    def _admin_save(self, **champs):
        obj = PlanLicence.objects.get(pk=self.plan.pk)
        for k, v in champs.items():
            setattr(obj, k, v)
        req = RequestFactory().post('/admin/')
        req.user = self.root
        PlanLicenceAdmin(PlanLicence, django_admin.site).save_model(
            req, obj, form=None, change=True)
        return obj

    def _journal(self, co):
        return SettingsAuditLog.objects.filter(company=co, section='licence')

    def test_edition_palier_journalisee_par_societe(self):
        self._admin_save(modules_inclus=['crm'])
        for co in (self.co1, self.co2):
            ligne = self._journal(co).get(field='palier.modules_inclus')
            self.assertEqual(ligne.user_id, self.root.pk)
            self.assertIn('ventes', ligne.old_value)
            self.assertNotIn('ventes', ligne.new_value)

    def test_desactivation_journalisee(self):
        self._admin_save(actif=False)
        self.assertTrue(self._journal(self.co1).filter(
            field='palier.actif', old_value='True', new_value='False').exists())

    def test_cle_inconnue_refusee_dans_l_admin(self):
        form = PlanLicenceAdminForm(data={
            'code': self.plan.code, 'nom': 'probe', 'actif': True,
            'modules_inclus': '["inconnu"]'}, instance=self.plan)
        self.assertFalse(form.is_valid())
        self.assertIn('modules_inclus', form.errors)
        self.assertIn('inconnu', str(form.errors['modules_inclus']))

    def test_cles_installables_acceptees(self):
        form = PlanLicenceAdminForm(data={
            'code': self.plan.code, 'nom': 'probe', 'actif': True,
            'modules_inclus': '["crm"]'}, instance=self.plan)
        self.assertTrue(form.is_valid(), form.errors)

    def test_palier_inactif_ou_vide_ne_verrouille_plus(self):
        self.assertFalse(plan_flags.has_feature(self.co1, 'stock'))
        PlanLicence.objects.filter(pk=self.plan.pk).update(actif=False)
        self.assertTrue(plan_flags.has_feature(self.co1, 'stock'))
        self.assertEqual(plan_flags.modules_hors_plan(self.co1), set())
        PlanLicence.objects.filter(pk=self.plan.pk).update(
            actif=True, modules_inclus=[])
        self.assertTrue(plan_flags.has_feature(self.co1, 'ventes'))
        self.assertEqual(plan_flags.modules_hors_plan(self.co1), set())

    def test_jwt_palier_inactif_ne_renvoie_plus_404(self):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.admin)}')
        PlanLicence.objects.filter(pk=self.plan.pk).update(
            modules_inclus=['crm'])
        self.assertEqual(api.get('/api/django/ventes/devis/').status_code, 404)
        PlanLicence.objects.filter(pk=self.plan.pk).update(actif=False)
        self.assertNotEqual(
            api.get('/api/django/ventes/devis/').status_code, 404)


class CodeDuPalierAfficheTests(TestCase):
    """TP-14 (ERR125) — les deux écrans du fondateur montrent le VRAI palier.

    Les deux vues importaient ``plan_code_for_company``, qui n'existait pas :
    l'``ImportError`` était avalée et le palier restait vide partout."""

    def setUp(self):
        self.plan, _ = PlanLicence.objects.update_or_create(
            code=PlanLicence.Code.PRO,
            defaults={'nom': 'Pro', 'actif': True, 'modules_inclus': ['crm']})
        self.abonnee = Company.objects.create(nom='TP14 A', slug='tp14-a')
        CompanyProfile.objects.create(
            company=self.abonnee, nom='TP14 A', plan=self.plan)
        self.sans_plan = Company.objects.create(nom='TP14 B', slug='tp14-b')
        CompanyProfile.objects.create(company=self.sans_plan, nom='TP14 B')
        self.sans_profil = Company.objects.create(nom='TP14 C', slug='tp14-c')
        CompanyProfile.objects.filter(company=self.sans_profil).delete()
        self.root = User.objects.create_superuser(
            username='tp14_root', password='x', email='root@tp14.test')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.root)}')

    def _console(self, company):
        r = self.api.get('/api/django/auth/console/tenants/')
        self.assertEqual(r.status_code, 200, r.data)
        return next(t for t in r.data if t['id'] == company.pk)

    def _facture(self, company):
        r = self.api.post('/api/django/adminops/facturation-licences/', {
            'company': company.pk, 'periode': '2026-10'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        return r.data['plan_code']

    def test_les_deux_vues_donnent_le_vrai_palier(self):
        self.assertEqual(self._facture(self.abonnee), 'pro')
        self.assertEqual(self._console(self.abonnee).get('plan_code'), 'pro')

    def test_sans_palier_chaine_vide_et_aucune_ecriture(self):
        for co in (self.sans_plan, self.sans_profil):
            self.assertEqual(self._facture(co), '')
            self.assertEqual(self._console(co).get('plan_code'), '')
            self.assertEqual(plan_flags.plan_code_for_company(co), '')
        self.assertEqual(plan_flags.plan_code_for_company(None), '')
        # Lecture pure : demander le palier ne crée jamais de profil.
        plan_flags.plan_code_for_company(self.sans_profil)
        self.assertFalse(CompanyProfile.objects.filter(
            company=self.sans_profil).exists())

    def test_palier_inactif_ou_vide_reste_celui_de_l_abonnement(self):
        """Un palier retiré de la vente ne borne plus les modules, mais la
        société y est toujours abonnée : son code reste affiché et facturé."""
        PlanLicence.objects.filter(pk=self.plan.pk).update(
            actif=False, modules_inclus=[])
        self.assertTrue(plan_flags.has_feature(self.abonnee, 'stock'))
        self.assertEqual(self._facture(self.abonnee), 'pro')
        self.assertEqual(self._console(self.abonnee).get('plan_code'), 'pro')

    def test_une_panne_de_lecture_n_est_plus_avalee(self):
        """La facture ne part plus sans palier quand la lecture casse."""
        from unittest import mock
        self.api.raise_request_exception = False
        with mock.patch.object(plan_flags, 'plan_code_for_company',
                               side_effect=RuntimeError('panne')):
            r = self.api.post('/api/django/adminops/facturation-licences/', {
                'company': self.abonnee.pk, 'periode': '2026-10'},
                format='json')
        self.assertEqual(r.status_code, 500)
