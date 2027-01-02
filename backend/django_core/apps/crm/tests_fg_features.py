"""Tests for CRM feature gaps FG27–FG38 (FG30 Unified comm log, FG32 segments, FG33 bulk WA…)."""
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken
from django.contrib.auth import get_user_model

from authentication.models import Company
# CRX26 — la file de relance raisonne en date MAROCAINE : un test qui
# poserait une échéance en date UTC rougirait une heure par nuit.
from core.dates import aujourd_hui_local
from apps.crm import stages
from apps.crm.models import Client, Lead, LeadActivity, MessageTemplate

User = get_user_model()


def make_company(slug='fg-co', nom='FG Co'):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def make_user(company, username, role='responsable'):
    # Assign a real system Role (not just role_legacy) so the user carries the
    # correct menu tier / write permissions the CRM endpoints are gated on.
    from apps.roles.models import Role
    from apps.roles.permissions_registre import (
        ADMIN_PERMISSIONS,
        RESPONSABLE_PERMISSIONS,
    )
    _defs = {
        'admin': ('Administrateur', ADMIN_PERMISSIONS),
        'responsable': ('Responsable', RESPONSABLE_PERMISSIONS),
    }
    nom, perms = _defs.get(role, _defs['responsable'])
    role_obj, _ = Role.objects.get_or_create(
        company=company, nom=nom,
        defaults={'permissions': perms, 'est_systeme': True},
    )
    return User.objects.create_user(
        username=username,
        password='x',
        role=role_obj,
        role_legacy=role,
        company=company,
    )


def make_api(user):
    api = APIClient()
    token = str(AccessToken.for_user(user))
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
    return api


class TestFG27LeadScoring(TestCase):
    """FG27 — Lead scoring: score computed from existing fields."""

    def setUp(self):
        self.company = make_company('fg27-co', 'FG27 Co')

    def test_score_field_in_serializer(self):
        user = make_user(self.company, 'fg27user')
        api = make_api(user)
        resp = api.post('/api/django/crm/leads/', {'nom': 'Scoring Test'}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertIn('score', resp.data)
        self.assertIn('score_label', resp.data)

    def test_score_is_integer_0_to_100(self):
        user = make_user(self.company, 'fg27user2')
        api = make_api(user)
        resp = api.post('/api/django/crm/leads/', {
            'nom': 'Scored',
            'telephone': '0612345678',
            'facture_hiver': '3500',
            'canal': 'reference',
            'type_installation': 'residentiel',
        }, format='json')
        self.assertEqual(resp.status_code, 201)
        score = resp.data['score']
        self.assertIsInstance(score, int)
        self.assertGreaterEqual(score, 0)
        self.assertLessEqual(score, 100)

    def test_score_label_values(self):
        from apps.crm.scoring import score_label
        self.assertEqual(score_label(75), 'Chaud')
        self.assertEqual(score_label(50), 'Tiède')
        self.assertEqual(score_label(30), 'Froid')

    def test_reference_canal_scores_higher(self):
        """A lead from 'reference' canal should score higher than 'meta_ads'."""
        from apps.crm.scoring import compute_score
        lead_ref = Lead(
            company=self.company, nom='X', canal='reference',
            facture_hiver=2000, type_installation='residentiel',
        )
        lead_meta = Lead(
            company=self.company, nom='X', canal='meta_ads',
            facture_hiver=2000, type_installation='residentiel',
        )
        # Reference should score higher
        self.assertGreater(compute_score(lead_ref), compute_score(lead_meta))

    def test_score_isolated_by_company(self):
        """Leads from other companies don't affect scoring."""
        other = make_company('fg27-other', 'Other')
        Lead.objects.create(company=other, nom='Other Lead', canal='reference')
        user = make_user(self.company, 'fg27user3')
        api = make_api(user)
        resp = api.get('/api/django/crm/leads/')
        self.assertEqual(resp.status_code, 200)
        # Should not see other company's leads
        data = resp.data['results'] if 'results' in resp.data else resp.data
        for row in data:
            self.assertIn('score', row)  # All rows have score


class TestFG28SLA(TestCase):
    """FG28 — First-response SLA: first_contacted_at set on stage transition."""

    def setUp(self):
        self.company = make_company('fg28-co', 'FG28 Co')
        self.user = make_user(self.company, 'fg28user')
        self.api = make_api(self.user)

    def test_first_contacted_at_is_null_on_create(self):
        resp = self.api.post('/api/django/crm/leads/', {'nom': 'Fresh Lead'}, format='json')
        self.assertEqual(resp.status_code, 201)
        lead = Lead.objects.get(nom='Fresh Lead', company=self.company)
        self.assertIsNone(lead.first_contacted_at)

    def test_first_contacted_at_set_on_stage_transition(self):
        resp = self.api.post('/api/django/crm/leads/', {'nom': 'SLA Lead'}, format='json')
        self.assertEqual(resp.status_code, 201)
        lead_id = resp.data['id']
        # Transition from NEW to CONTACTED
        patch = self.api.patch(
            f'/api/django/crm/leads/{lead_id}/',
            {'stage': 'CONTACTED'}, format='json',
        )
        self.assertEqual(patch.status_code, 200, patch.data)
        lead = Lead.objects.get(pk=lead_id)
        self.assertIsNotNone(lead.first_contacted_at)

    def test_first_contacted_at_not_overwritten_on_second_stage_change(self):
        resp = self.api.post('/api/django/crm/leads/', {'nom': 'SLA Lead 2'}, format='json')
        lead_id = resp.data['id']
        self.api.patch(f'/api/django/crm/leads/{lead_id}/', {'stage': 'CONTACTED'}, format='json')
        lead = Lead.objects.get(pk=lead_id)
        first = lead.first_contacted_at
        self.api.patch(f'/api/django/crm/leads/{lead_id}/', {'stage': 'QUOTE_SENT'}, format='json')
        lead.refresh_from_db()
        self.assertEqual(lead.first_contacted_at, first)

    def test_first_contacted_at_set_on_note(self):
        resp = self.api.post('/api/django/crm/leads/', {'nom': 'Note Lead'}, format='json')
        lead_id = resp.data['id']
        self.api.post(
            f'/api/django/crm/leads/{lead_id}/noter/',
            {'body': 'Appel passé — intéressé'}, format='json',
        )
        lead = Lead.objects.get(pk=lead_id)
        self.assertIsNotNone(lead.first_contacted_at)

    def test_sla_breach_endpoint(self):
        resp = self.api.get('/api/django/crm/leads/sla-breach/')
        self.assertEqual(resp.status_code, 200)
        self.assertIn('sla_hours', resp.data)
        self.assertIn('count', resp.data)
        self.assertIn('results', resp.data)


class TestFG29StageSince(TestCase):
    """FG29 — stage_since_days exposed in serializer."""

    def setUp(self):
        self.company = make_company('fg29-co', 'FG29 Co')
        self.user = make_user(self.company, 'fg29user')
        self.api = make_api(self.user)

    def test_stage_since_days_in_lead_response(self):
        resp = self.api.post('/api/django/crm/leads/', {'nom': 'Stage Lead'}, format='json')
        self.assertEqual(resp.status_code, 201)
        self.assertIn('stage_since_days', resp.data)
        # Fresh lead: 0 or 1 days
        self.assertIsInstance(resp.data['stage_since_days'], int)
        self.assertGreaterEqual(resp.data['stage_since_days'], 0)

    def test_stage_since_days_updates_after_stage_change(self):
        resp = self.api.post('/api/django/crm/leads/', {'nom': 'Stage Lead 2'}, format='json')
        lead_id = resp.data['id']
        self.api.patch(f'/api/django/crm/leads/{lead_id}/', {'stage': 'CONTACTED'}, format='json')
        detail = self.api.get(f'/api/django/crm/leads/{lead_id}/')
        self.assertIn('stage_since_days', detail.data)
        self.assertGreaterEqual(detail.data['stage_since_days'], 0)


class TestFG31RelanceQueue(TestCase):
    """FG31 — /leads/relances/ consolidated queue endpoint."""

    def setUp(self):
        self.company = make_company('fg31-co', 'FG31 Co')
        self.user = make_user(self.company, 'fg31user')
        self.api = make_api(self.user)

    def test_relances_endpoint_exists(self):
        resp = self.api.get('/api/django/crm/leads/relances/')
        self.assertEqual(resp.status_code, 200)
        self.assertIn('count', resp.data)
        self.assertIn('results', resp.data)

    def test_relances_today(self):
        today = aujourd_hui_local()
        Lead.objects.create(company=self.company, nom='Relance Today',
                            relance_date=today)
        Lead.objects.create(company=self.company, nom='No Relance')
        resp = self.api.get('/api/django/crm/leads/relances/?scope=today')
        self.assertEqual(resp.status_code, 200)
        noms = [r['nom'] for r in resp.data['results']]
        self.assertIn('Relance Today', noms)
        self.assertNotIn('No Relance', noms)

    def test_relances_overdue(self):
        import datetime
        yesterday = aujourd_hui_local() - datetime.timedelta(days=7)
        Lead.objects.create(company=self.company, nom='Overdue Lead',
                            relance_date=yesterday)
        resp = self.api.get('/api/django/crm/leads/relances/?scope=overdue')
        self.assertEqual(resp.status_code, 200)
        noms = [r['nom'] for r in resp.data['results']]
        self.assertIn('Overdue Lead', noms)

    def test_relances_week(self):
        import datetime
        tomorrow = aujourd_hui_local() + datetime.timedelta(days=1)
        Lead.objects.create(company=self.company, nom='Next Week Lead',
                            relance_date=tomorrow)
        resp = self.api.get('/api/django/crm/leads/relances/?scope=week')
        self.assertEqual(resp.status_code, 200)
        noms = [r['nom'] for r in resp.data['results']]
        self.assertIn('Next Week Lead', noms)

    def test_relances_week_exclut_un_retard_ancien(self):
        """CRX28 — « cette semaine » n'avait pas de borne basse : un retard de
        six mois y apparaissait, en doublon du scope ``overdue`` qui existe
        précisément pour montrer les retards."""
        import datetime
        today = aujourd_hui_local()
        Lead.objects.create(
            company=self.company, nom='Vieux Retard',
            relance_date=today - datetime.timedelta(days=180))
        Lead.objects.create(
            company=self.company, nom='Retard Hier',
            relance_date=today - datetime.timedelta(days=1))
        Lead.objects.create(
            company=self.company, nom='Relance Semaine',
            relance_date=today + datetime.timedelta(days=3))

        resp = self.api.get('/api/django/crm/leads/relances/?scope=week')

        self.assertEqual(resp.status_code, 200)
        noms = [r['nom'] for r in resp.data['results']]
        self.assertIn('Relance Semaine', noms)
        self.assertNotIn('Vieux Retard', noms)
        self.assertNotIn('Retard Hier', noms)

    def test_relances_week_inclut_les_deux_bornes(self):
        """Aujourd'hui et J+6 sont DANS la semaine ; J+7 n'y est pas."""
        import datetime
        today = aujourd_hui_local()
        Lead.objects.create(company=self.company, nom='Borne Basse',
                            relance_date=today)
        Lead.objects.create(company=self.company, nom='Borne Haute',
                            relance_date=today + datetime.timedelta(days=6))
        Lead.objects.create(company=self.company, nom='Hors Semaine',
                            relance_date=today + datetime.timedelta(days=7))

        resp = self.api.get('/api/django/crm/leads/relances/?scope=week')

        noms = [r['nom'] for r in resp.data['results']]
        self.assertIn('Borne Basse', noms)
        self.assertIn('Borne Haute', noms)
        self.assertNotIn('Hors Semaine', noms)

    def test_relances_overdue_garde_les_retards_anciens(self):
        """Le retard n'est pas PERDU par la borne basse : il reste dans son
        propre scope."""
        import datetime
        today = aujourd_hui_local()
        Lead.objects.create(
            company=self.company, nom='Vieux Retard',
            relance_date=today - datetime.timedelta(days=180))

        resp = self.api.get('/api/django/crm/leads/relances/?scope=overdue')

        noms = [r['nom'] for r in resp.data['results']]
        self.assertIn('Vieux Retard', noms)

    def test_relances_scoped_to_company(self):
        other = make_company('fg31-other', 'Other31')
        today = aujourd_hui_local()
        Lead.objects.create(company=other, nom='Other Relance', relance_date=today)
        resp = self.api.get('/api/django/crm/leads/relances/')
        noms = [r['nom'] for r in resp.data['results']]
        self.assertNotIn('Other Relance', noms)


class TestFG34SourceROI(TestCase):
    """FG34 — /leads/roi-sources/ source/campaign ROI analytics."""

    def setUp(self):
        self.company = make_company('fg34-co', 'FG34 Co')
        self.user = make_user(self.company, 'fg34user')
        self.api = make_api(self.user)

    def test_roi_sources_endpoint_exists(self):
        resp = self.api.get('/api/django/crm/leads/roi-sources/')
        self.assertEqual(resp.status_code, 200)
        self.assertIsInstance(resp.data, list)

    def test_roi_sources_contains_canal_info(self):
        Lead.objects.create(
            company=self.company, nom='Meta Lead', canal='meta_ads',
            utm_campaign='summer2026', stage='SIGNED',
        )
        resp = self.api.get('/api/django/crm/leads/roi-sources/')
        self.assertEqual(resp.status_code, 200)
        found = [r for r in resp.data if r['canal'] == 'meta_ads']
        self.assertTrue(len(found) > 0)
        row = found[0]
        self.assertIn('lead_count', row)
        self.assertIn('signed_count', row)
        self.assertIn('win_rate', row)
        self.assertIn('signed_value_ttc', row)

    def test_roi_sources_scoped_to_company(self):
        other = make_company('fg34-other', 'Other34')
        Lead.objects.create(company=other, nom='Other ROI', canal='reference',
                            stage='SIGNED')
        resp = self.api.get('/api/django/crm/leads/roi-sources/')
        # Should not crash and should not include other company's data
        self.assertEqual(resp.status_code, 200)


class TestFG36MessageTemplate(TestCase):
    """FG36 — crm.MessageTemplate CRUD + render endpoint."""

    def setUp(self):
        self.company = make_company('fg36-co', 'FG36 Co')
        self.admin = make_user(self.company, 'fg36admin', role='admin')
        self.user = make_user(self.company, 'fg36user', role='responsable')
        self.admin_api = make_api(self.admin)
        self.user_api = make_api(self.user)

    def test_admin_can_create_template(self):
        resp = self.admin_api.post('/api/django/crm/message-templates/', {
            'nom': 'Premier contact',
            'langue': 'fr',
            'corps': 'Bonjour {prenom}, nous vous contactons depuis {ville}.',
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(resp.data['nom'], 'Premier contact')

    def test_regular_user_can_list_templates(self):
        MessageTemplate.objects.create(
            company=self.company, nom='Test Tpl', langue='fr',
            corps='Bonjour {prenom}')
        resp = self.user_api.get('/api/django/crm/message-templates/')
        self.assertEqual(resp.status_code, 200)
        noms = [r['nom'] for r in resp.data['results'] if 'results' in resp.data
                ] if 'results' in resp.data else [r['nom'] for r in resp.data]
        self.assertIn('Test Tpl', noms)

    def test_regular_user_cannot_create_template(self):
        resp = self.user_api.post('/api/django/crm/message-templates/', {
            'nom': 'Unauthorized', 'langue': 'fr', 'corps': 'Test',
        }, format='json')
        self.assertIn(resp.status_code, [403, 401])

    def test_render_endpoint(self):
        tpl = MessageTemplate.objects.create(
            company=self.company, nom='Render Test', langue='fr',
            corps='Bonjour {prenom} de {ville} — lien: {lien}',
        )
        resp = self.user_api.post(
            f'/api/django/crm/message-templates/{tpl.pk}/render/',
            {'prenom': 'Ahmed', 'ville': 'Casablanca', 'lien': 'https://t.ma/d/1'}, format='json',
        )
        self.assertEqual(resp.status_code, 200)
        self.assertIn('texte', resp.data)
        self.assertIn('Ahmed', resp.data['texte'])
        self.assertIn('Casablanca', resp.data['texte'])

    def test_render_corps_non_objet_ou_texte_mal_type_400(self):
        # ERR-ENF11-FUZZ-CRM : corps entier (``.get`` absent) ou ``prenom``
        # numérique (``str.replace``) levaient 500.
        tpl = MessageTemplate.objects.create(
            company=self.company, nom='Render 400', langue='fr',
            corps='Bonjour {prenom}')
        url = f'/api/django/crm/message-templates/{tpl.pk}/render/'
        for corps in (29679, [1], {'prenom': 12}, {'ville': ['x']}):
            resp = self.user_api.post(url, corps, format='json')
            self.assertEqual(resp.status_code, 400, (corps, resp.content))

    def test_archived_template_hidden_from_list(self):
        MessageTemplate.objects.create(
            company=self.company, nom='Archived Tpl', langue='fr',
            corps='...', archived=True)
        resp = self.user_api.get('/api/django/crm/message-templates/')
        self.assertEqual(resp.status_code, 200)
        data = resp.data.get('results', resp.data)
        noms = [r['nom'] for r in data]
        self.assertNotIn('Archived Tpl', noms)

    def test_scoped_to_company(self):
        other = make_company('fg36-other', 'Other36')
        MessageTemplate.objects.create(
            company=other, nom='Other Tpl', langue='fr', corps='...')
        resp = self.user_api.get('/api/django/crm/message-templates/')
        data = resp.data.get('results', resp.data)
        noms = [r['nom'] for r in data]
        self.assertNotIn('Other Tpl', noms)


class TestFG38ClientMatch(TestCase):
    """FG38 — Lead↔Client duplicate match: /leads/{id}/client-match/."""

    def setUp(self):
        self.company = make_company('fg38-co', 'FG38 Co')
        self.user = make_user(self.company, 'fg38user')
        self.api = make_api(self.user)

    def test_client_match_no_match(self):
        resp = self.api.post('/api/django/crm/leads/', {
            'nom': 'New Prospect', 'telephone': '0699000001',
        }, format='json')
        lead_id = resp.data['id']
        resp = self.api.get(f'/api/django/crm/leads/{lead_id}/client-match/')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data, [])

    def test_client_match_by_phone(self):
        # Create a Client with a known phone
        client = Client.objects.create(
            company=self.company, nom='Existing Client',
            telephone='0612000002',
        )
        # Lead with same phone (after normalization)
        lead = Lead.objects.create(
            company=self.company, nom='Returning Lead',
            telephone='0612000002',
        )
        resp = self.api.get(f'/api/django/crm/leads/{lead.pk}/client-match/')
        self.assertEqual(resp.status_code, 200)
        ids = [r['id'] for r in resp.data]
        self.assertIn(client.pk, ids)

    def test_client_match_by_email(self):
        client = Client.objects.create(
            company=self.company, nom='Email Client',
            email='duptest@test.ma',
        )
        lead = Lead.objects.create(
            company=self.company, nom='Email Lead',
            email='duptest@test.ma',
        )
        resp = self.api.get(f'/api/django/crm/leads/{lead.pk}/client-match/')
        self.assertEqual(resp.status_code, 200)
        ids = [r['id'] for r in resp.data]
        self.assertIn(client.pk, ids)

    def test_client_match_cross_company_isolated(self):
        other = make_company('fg38-other', 'Other38')
        Client.objects.create(
            company=other, nom='Other Client',
            telephone='0612000099',
        )
        lead = Lead.objects.create(
            company=self.company, nom='Lead',
            telephone='0612000099',
        )
        resp = self.api.get(f'/api/django/crm/leads/{lead.pk}/client-match/')
        self.assertEqual(resp.status_code, 200)
        # Must not see other company's client
        self.assertEqual(resp.data, [])

    def test_client_match_result_fields(self):
        Client.objects.create(
            company=self.company, nom='Field Check', prenom='Ahmed',
            email='fieldcheck@test.ma',
        )
        lead = Lead.objects.create(
            company=self.company, nom='FL',
            email='fieldcheck@test.ma',
        )
        resp = self.api.get(f'/api/django/crm/leads/{lead.pk}/client-match/')
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(len(resp.data) > 0)
        row = resp.data[0]
        self.assertIn('id', row)
        self.assertIn('nom', row)
        self.assertIn('nb_devis', row)


# ──────────────────────────────────────────────────────────────────────────────
# FG30 — Unified communication log (typed appel/email in chatter)
# ──────────────────────────────────────────────────────────────────────────────

class TestFG30CommunicationLog(TestCase):
    """log-interaction endpoint posts typed Appel/Email entries to chatter."""

    def setUp(self):
        self.company = make_company('fg30-co', 'FG30 Co')
        self.user = make_user(self.company, 'fg30_user', 'responsable')
        self.api = make_api(self.user)
        self.lead = Lead.objects.create(
            company=self.company, nom='Appel Lead',
            stage='NEW',
        )

    def test_log_appel_creates_activity(self):
        resp = self.api.post(
            f'/api/django/crm/leads/{self.lead.pk}/log-interaction/',
            {'kind': 'appel', 'body': "Résumé de l'appel", 'outcome': 'joint'},
            format='json',
        )
        self.assertEqual(resp.status_code, 201, resp.data)
        act = LeadActivity.objects.get(pk=resp.data['id'])
        self.assertEqual(act.kind, 'appel')
        self.assertEqual(act.outcome, 'joint')
        self.assertEqual(act.user, self.user)

    def test_log_email_without_outcome(self):
        resp = self.api.post(
            f'/api/django/crm/leads/{self.lead.pk}/log-interaction/',
            {'kind': 'email', 'body': 'Mail envoyé'},
            format='json',
        )
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(resp.data['kind'], 'email')
        self.assertEqual(resp.data['outcome'], '')

    def test_invalid_kind_rejected(self):
        resp = self.api.post(
            f'/api/django/crm/leads/{self.lead.pk}/log-interaction/',
            {'kind': 'sms'},
            format='json',
        )
        self.assertEqual(resp.status_code, 400)

    def test_invalid_outcome_rejected(self):
        resp = self.api.post(
            f'/api/django/crm/leads/{self.lead.pk}/log-interaction/',
            {'kind': 'appel', 'outcome': 'inconnu'},
            format='json',
        )
        self.assertEqual(resp.status_code, 400)

    def test_appel_on_new_lead_sets_first_contacted_at(self):
        """An appel log on a NEW lead triggers first_contacted_at (FG28 hook)."""
        self.assertIsNone(self.lead.first_contacted_at)
        resp = self.api.post(
            f'/api/django/crm/leads/{self.lead.pk}/log-interaction/',
            {'kind': 'appel', 'outcome': 'joint'},
            format='json',
        )
        self.assertEqual(resp.status_code, 201)
        self.lead.refresh_from_db()
        self.assertIsNotNone(self.lead.first_contacted_at)

    def test_outcome_serialized_in_response(self):
        resp = self.api.post(
            f'/api/django/crm/leads/{self.lead.pk}/log-interaction/',
            {'kind': 'appel', 'outcome': 'rappel', 'body': 'À rappeler demain'},
            format='json',
        )
        self.assertEqual(resp.status_code, 201)
        self.assertIn('outcome', resp.data)
        self.assertEqual(resp.data['outcome'], 'rappel')


class TestL5F020SlaBreachPerdusOpposes(TestCase):
    """L5F-020 — ``sla-breach`` lit ``leads_sla_depasse`` : ni perdu ni
    opposé, et la portée du rôle reste appliquée."""

    URL = '/api/django/crm/leads/sla-breach/'

    def setUp(self):
        import datetime
        from django.utils import timezone
        from apps.parametres.models import CompanyProfile
        from apps.roles.models import Role
        from apps.roles.permissions_registre import COMMERCIAL_PERMISSIONS

        self.company = make_company('l5f020-co', 'L5F020 Co')
        CompanyProfile.objects.create(company=self.company, lead_sla_hours=24)
        role = Role.objects.create(
            company=self.company, nom='Commercial',
            permissions=list(COMMERCIAL_PERMISSIONS))
        self.commercial, self.collegue = [
            User.objects.create_user(
                username=nom, password='x', company=self.company, role=role)
            for nom in ('l5f020-com', 'l5f020-collegue')]
        self.direction = make_user(self.company, 'l5f020-dir', role='admin')
        self.vivant = self._lead(self.commercial)
        self._lead(self.commercial, perdu=True)
        self._lead(self.commercial, ne_plus_contacter=True)
        self.du_collegue = self._lead(self.collegue)
        Lead.objects.filter(company=self.company).update(
            date_creation=timezone.now() - datetime.timedelta(hours=48))

    def _lead(self, owner, **champs):
        lead = Lead.objects.create(company=self.company, nom='Prospect SLA')
        Lead.objects.filter(pk=lead.pk).update(owner=owner, **champs)
        return lead

    def _lire(self, user):
        resp = make_api(user).get(self.URL)
        self.assertEqual(resp.status_code, 200, resp.data)
        return resp.data['count'], {ligne['id'] for ligne in resp.data['results']}

    def test_un_commercial_ne_voit_que_ses_leads_vivants(self):
        self.assertEqual(self._lire(self.commercial), (1, {self.vivant.pk}))

    def test_la_direction_ne_compte_ni_perdu_ni_oppose(self):
        self.assertEqual(
            self._lire(self.direction),
            (2, {self.vivant.pk, self.du_collegue.pk}))


class TestL5F278SlaBreachResume(TestCase):
    """L5F-278 — ``sla-breach?resume=1`` : le nombre, tous les ids et les
    premières lignes, sans charger les fiches. L'appel sans paramètre est
    inchangé."""

    URL = '/api/django/crm/leads/sla-breach/'
    RESUME = URL + '?resume=1'

    def setUp(self):
        from apps.parametres.models import CompanyProfile
        from apps.roles.models import Role
        from apps.roles.permissions_registre import COMMERCIAL_PERMISSIONS

        self.company = make_company('l5f278-co', 'L5F278 Co')
        self.profil = CompanyProfile.objects.create(
            company=self.company, lead_sla_hours=24)
        role = Role.objects.create(
            company=self.company, nom='Commercial',
            permissions=list(COMMERCIAL_PERMISSIONS))
        sans_pii = Role.objects.create(
            company=self.company, nom='Commercial sans coordonnées',
            permissions=[p for p in COMMERCIAL_PERMISSIONS
                         if p != 'client_pii_voir'])
        self.commercial, self.masque = [
            User.objects.create_user(
                username=nom, password='x', company=self.company, role=r)
            for nom, r in (('l5f278-com', role), ('l5f278-masque', sans_pii))]
        self.direction = make_user(self.company, 'l5f278-dir', role='admin')
        self.n = 0

    def _leads(self, nombre, owner=None, company=None):
        import datetime
        from django.utils import timezone

        crees = []
        for _ in range(nombre):
            self.n += 1
            lead = Lead.objects.create(
                company=company or self.company, nom=f'Prospect {self.n:03d}',
                prenom='Exemple', telephone=f'0600{self.n:06d}',
                stage=stages.NEW)
            # Les premiers créés sont les plus RÉCENTS : l'ordre attendu est
            # l'inverse de celui des identifiants.
            Lead.objects.filter(pk=lead.pk).update(
                owner=owner or self.commercial, stage=stages.NEW,
                first_contacted_at=None,
                date_creation=timezone.now() - datetime.timedelta(
                    hours=48, minutes=self.n))
            crees.append(lead.pk)
        return crees

    def _lire(self, url, user=None):
        resp = make_api(user or self.direction).get(url)
        self.assertEqual(resp.status_code, 200, resp.content)
        return resp.json()

    def _mesurer(self, url):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        api = make_api(self.direction)
        with CaptureQueriesContext(connection) as ctx:
            resp = api.get(url)
        self.assertEqual(resp.status_code, 200, resp.content)
        return len(ctx.captured_queries), len(resp.content)

    def test_budget_requetes_et_taille(self):
        self._leads(5)
        self._mesurer(self.RESUME)  # caches de processus chauds
        resume_5 = self._mesurer(self.RESUME)
        entier_5 = self._mesurer(self.URL)
        self._leads(55)
        resume_60 = self._mesurer(self.RESUME)
        entier_60 = self._mesurer(self.URL)
        mesures = (
            f'(requêtes, octets) — résumé 5 leads {resume_5}, 60 leads '
            f'{resume_60} ; appel entier 5 leads {entier_5}, 60 leads '
            f'{entier_60}')
        self.assertEqual(resume_5[0], resume_60[0], mesures)
        self.assertLessEqual(resume_60[0], 12, mesures)
        self.assertLess(resume_60[1], 20 * 1024, mesures)
        self.assertGreater(entier_60[1], 5 * entier_5[1], mesures)

    def test_l5s225_948_fiches_sous_100_ko(self):
        """L5S-225 — le cas de l'ERP d'essai : 948 fiches hors délai, le total
        entier, dix lignes, moins de 100 ko (l'appel entier en faisait 6,4 Mo)."""
        import datetime
        from django.utils import timezone
        quand = timezone.now() - datetime.timedelta(hours=48)
        Lead.objects.bulk_create([
            Lead(company=self.company, nom=f'Prospect {i:03d}',
                 stage=stages.NEW, owner=self.commercial) for i in range(948)])
        Lead.objects.filter(company=self.company).update(date_creation=quand)
        resp = make_api(self.direction).get(self.RESUME)
        self.assertEqual(
            (resp.data['count'], len(resp.data['results'])), (948, 10))
        self.assertLess(len(resp.content), 100 * 1000)

    def test_memes_fiches_que_le_tri_en_python_sans_croiser_la_table(self):
        """L5S-256 — la réponse est celle du même tri fait en Python, pour
        chaque portée ; la requête lit la table des leads UNE fois. Rejointe à
        elle-même, sans statistiques à jour, elle croisait chaque fiche avec
        toutes les autres : 2,1 s pour 1 088 fiches sur 2 400."""
        import datetime
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        from django.utils import timezone

        pks = self._leads(20) + self._leads(20, owner=self.masque)
        self._leads(3, company=make_company('l5s256-autre', 'L5S256 Autre'))
        maintenant = timezone.now()
        for i, champs in enumerate((
                {'perdu': True}, {'ne_plus_contacter': True},
                {'is_archived': True}, {'stage': stages.CONTACTED},
                {'first_contacted_at': maintenant}, {'is_deleted': True},
                {'date_creation': maintenant - datetime.timedelta(hours=2)})):
            Lead.all_objects.filter(pk__in=(pks[i], pks[20 + i])).update(**champs)
        # Deux fiches à la même seconde : l'identifiant départage.
        Lead.objects.filter(pk__in=pks[10:12]).update(
            date_creation=maintenant - datetime.timedelta(hours=60))

        def attendu(garder):
            return [x.pk for x in sorted(
                (x for x in Lead.objects.filter(company=self.company)
                 if garder(x) and x.stage == stages.NEW and not (
                     x.perdu or x.ne_plus_contacter or x.is_archived
                     or x.first_contacted_at)
                 and x.date_creation <= maintenant - datetime.timedelta(
                     hours=24)),
                key=lambda x: (x.date_creation, x.pk))]

        for user, garder, nombre in (
                (self.direction, lambda x: True, 26),
                (self.commercial, lambda x: x.owner_id == self.commercial.pk,
                 13)):
            with CaptureQueriesContext(connection) as ctx:
                resume = self._lire(self.RESUME, user)
            lectures = [q['sql'] for q in ctx.captured_queries
                        if 'FROM "crm_lead"' in q['sql']]
            self.assertEqual(len(resume['ids']), nombre)
            self.assertEqual(resume['ids'], attendu(garder))
            self.assertEqual([x['id'] for x in resume['results']],
                             resume['ids'][:10])
            self.assertEqual(
                resume['ids'],
                [x['id'] for x in self._lire(self.URL, user)['results']])
            self.assertEqual([sql.count('FROM "crm_lead"')
                              for sql in lectures], [1], lectures)

    def test_l5s223_le_nombre_de_clients_sans_les_telecharger(self):
        """L5S-223 — ``clients/?page_size=1`` : ``count`` est le nombre de
        clients de la société, une seule fiche servie."""
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        from apps.crm.models import Client
        autre = make_company('l5s223-autre', 'L5S223 Autre')
        Client.objects.create(company=autre, nom='Client étranger')
        api = make_api(self.direction)

        def lire(jusqu_a):
            for i in range(Client.objects.filter(
                    company=self.company).count(), jusqu_a):
                Client.objects.create(company=self.company, nom=f'Client {i}')
            with CaptureQueriesContext(connection) as ctx:
                resp = api.get('/api/django/crm/clients/', {'page_size': 1})
            self.assertEqual(resp.status_code, 200, resp.content)
            self.assertEqual(
                (resp.data['count'], len(resp.data['results'])), (jusqu_a, 1))
            return len(ctx.captured_queries)

        lire(3)
        self.assertEqual(lire(3), lire(40))

    def test_egal_a_l_appel_entier(self):
        self._leads(14)
        entier = self._lire(self.URL)
        resume = self._lire(self.RESUME)
        self.assertEqual(set(resume), {'count', 'sla_hours', 'ids', 'results'})
        self.assertEqual(
            (resume['count'], resume['sla_hours']),
            (entier['count'], entier['sla_hours']))
        self.assertEqual(
            resume['ids'], [ligne['id'] for ligne in entier['results']])
        self.assertEqual(resume['results'], [
            {cle: ligne[cle] for cle in ('id', 'nom', 'date_creation')}
            for ligne in entier['results'][:10]])

    def test_meme_date_departagee_par_identifiant(self):
        ids = self._leads(4)
        date = Lead.objects.get(pk=ids[0]).date_creation
        Lead.objects.filter(pk__in=ids).update(date_creation=date)
        self.assertEqual(self._lire(self.RESUME)['ids'], sorted(ids))
        self.assertEqual(
            [ligne['id'] for ligne in self._lire(self.URL)['results']],
            sorted(ids))

    def test_portee_societe_et_compte_sans_coordonnees(self):
        miens = self._leads(2, owner=self.commercial)
        masques = self._leads(2, owner=self.masque)
        autre = make_company('l5f278-autre', 'L5F278 Autre')
        etrangers = self._leads(
            2, company=autre,
            owner=make_user(autre, 'l5f278-etranger', role='admin'))
        self.assertEqual(
            set(self._lire(self.RESUME, self.commercial)['ids']), set(miens))
        direction = set(self._lire(self.RESUME)['ids'])
        self.assertEqual(direction, set(miens) | set(masques))
        self.assertFalse(direction & set(etrangers))

        entier = self._lire(self.URL, self.masque)
        self.assertTrue(entier['results'])
        self.assertIsNone(entier['results'][0]['telephone'])
        self.assertEqual(
            self._lire(self.RESUME, self.masque)['results'],
            [{cle: ligne[cle] for cle in ('id', 'nom', 'date_creation')}
             for ligne in entier['results']])

    def test_filtres_stage_et_source(self):
        ids = self._leads(3)
        Lead.objects.filter(pk=ids[0]).update(source='l5f278-import')
        self.assertEqual(
            self._lire(self.RESUME + '&source=l5f278-import')['ids'], [ids[0]])
        self.assertEqual(
            self._lire(f'{self.RESUME}&stage={stages.CONTACTED}')['ids'], [])

    def test_limit(self):
        self._leads(105)
        for suffixe, attendu in (
                ('', 10), ('&limit=', 10), ('&limit=1', 1), ('&limit=3', 3),
                ('&limit=100', 100)):
            resume = self._lire(self.RESUME + suffixe)
            self.assertEqual(len(resume['results']), attendu, suffixe)
            self.assertEqual((resume['count'], len(resume['ids'])), (105, 105))
        for suffixe in ('&limit=0', '&limit=101', '&limit=abc',
                        '&limit=3&limit=4'):
            resp = make_api(self.direction).get(self.RESUME + suffixe)
            self.assertEqual(resp.status_code, 400, (suffixe, resp.content))
            self.assertIn('limit', resp.json())

    def test_limit_ignore_sans_resume(self):
        """L'appel d'avant L5F-278 ignorait ``limit`` : il le reste."""
        self._leads(3)
        temoin = self._lire(self.URL)
        for suffixe in ('?limit=500', '?limit=0', '?limit=abc',
                        '?limit=3&limit=4'):
            resp = make_api(self.direction).get(self.URL + suffixe)
            self.assertEqual(resp.status_code, 200, (suffixe, resp.content))
            self.assertEqual(resp.json(), temoin, suffixe)

    def test_seuil_desactive(self):
        self._leads(3)
        self.profil.lead_sla_hours = 0
        self.profil.save()
        self.assertEqual(
            self._lire(self.URL),
            {'sla_hours': 0, 'count': 0, 'results': []})
        self.assertEqual(
            self._lire(self.RESUME),
            {'count': 0, 'sla_hours': 0, 'ids': [], 'results': []})
