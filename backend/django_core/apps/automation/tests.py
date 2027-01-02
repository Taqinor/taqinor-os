"""Tests du moteur d'automatisations (N72 / N73).

Couvre : correspondance des règles (déclencheur + config), journalisation de
CHAQUE exécution, gating par approbation (N73) avec relance à l'approbation,
caractère best-effort des signaux (jamais casser le save d'origine), isolation
par société, et la sécurité des écritures (champ protégé refusé).
"""
import json
from decimal import Decimal
from datetime import date, timedelta
from unittest import mock

from django.contrib.auth import get_user_model
from django.core import mail
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Client, Lead, LeadActivity
from apps.stock.models import Produit
from apps.ventes.models import Devis, Facture

from apps.automation import engine
from apps.automation.models import (
    ActionType, ApprovalDecision, ApprovalDelegation, ApprovalRequest,
    ApprovalRequestType, AutomationApproval, AutomationRule, AutomationRun,
    CanalMessage, IncomingWebhookTrigger, ModeleMessage, TriggerType,
)

User = get_user_model()


def make_company(slug, nom):
    company, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': nom})
    return company


def make_user(company, username, role='admin'):
    return User.objects.create_user(
        username=username, password='x', company=company, role_legacy=role)


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def _run_au_commit(test, rule, instance, company):
    """APAR10 — exécute ``run_action`` puis le COMMIT (les envois e-mail sont
    différés en ``on_commit``) ; rend le statut/message du run JOURNALISÉ."""
    with test.captureOnCommitCallbacks(execute=True):
        engine.run_action(rule, instance, company)
    run = AutomationRun.objects.filter(rule=rule).order_by('-id').first()
    return run.status, run.message


def rows(resp):
    data = resp.data
    if isinstance(data, dict) and 'results' in data:
        return data['results']
    return data


class RuleMatchingTests(TestCase):
    def setUp(self):
        self.co = make_company('auto-a', 'Auto A')
        self.user = make_user(self.co, 'auto-admin-a', 'admin')

    def test_lead_stage_change_runs_matching_rule_and_logs(self):
        AutomationRule.objects.create(
            company=self.co, nom='Note quand signé',
            trigger_type=TriggerType.LEAD_STAGE_CHANGE,
            trigger_config={'stage': 'SIGNED'},
            action_type=ActionType.CREATE_ACTIVITY,
            action_config={'body': 'Lead signé !'})
        lead = Lead.objects.create(company=self.co, nom='Test', stage='NEW')
        # Changement d'étape vers SIGNED → la règle correspond.
        lead.stage = 'SIGNED'
        lead.save()

        run = AutomationRun.objects.filter(company=self.co).first()
        self.assertIsNotNone(run)
        self.assertEqual(run.status, AutomationRun.Status.SUCCESS)
        self.assertTrue(
            LeadActivity.objects.filter(lead=lead, body='Lead signé !').exists())

    def test_rule_with_other_stage_does_not_match(self):
        AutomationRule.objects.create(
            company=self.co, nom='Seulement CONTACTED',
            trigger_type=TriggerType.LEAD_STAGE_CHANGE,
            trigger_config={'stage': 'CONTACTED'},
            action_type=ActionType.CREATE_ACTIVITY,
            action_config={'body': 'x'})
        lead = Lead.objects.create(company=self.co, nom='T', stage='NEW')
        lead.stage = 'SIGNED'
        lead.save()
        self.assertEqual(AutomationRun.objects.count(), 0)

    def test_disabled_rule_never_runs(self):
        AutomationRule.objects.create(
            company=self.co, nom='Désactivée', enabled=False,
            trigger_type=TriggerType.LEAD_STAGE_CHANGE, trigger_config={},
            action_type=ActionType.CREATE_ACTIVITY, action_config={'body': 'x'})
        lead = Lead.objects.create(company=self.co, nom='T', stage='NEW')
        lead.stage = 'SIGNED'
        lead.save()
        self.assertEqual(AutomationRun.objects.count(), 0)

    def test_no_rules_means_no_behaviour_change(self):
        lead = Lead.objects.create(company=self.co, nom='T', stage='NEW')
        lead.stage = 'SIGNED'
        lead.save()
        self.assertEqual(AutomationRun.objects.count(), 0)
        self.assertEqual(LeadActivity.objects.count(), 0)

    def test_devis_accepted_trigger(self):
        # AUD823 — le déclencheur écoute l'ÉVÉNEMENT MÉTIER `devis_accepted`
        # (bus M6), plus le `post_save` brut : on l'émet donc comme le fait le
        # chemin gardé d'acceptation (apps.ventes.domain.cycle_vie).
        from core.events import devis_accepted

        AutomationRule.objects.create(
            company=self.co, nom='Devis accepté',
            trigger_type=TriggerType.DEVIS_ACCEPTED, trigger_config={},
            action_type=ActionType.SEND_EMAIL, action_config={'body': 'merci'})
        client = Client.objects.create(company=self.co, nom='Client X')
        devis = Devis.objects.create(
            company=self.co, reference='DEV-1', statut='brouillon',
            client=client)
        devis.statut = 'accepte'
        devis.save()
        # APAR10 — l'e-mail part (et se journalise) au COMMIT.
        with self.captureOnCommitCallbacks(execute=True):
            devis_accepted.send(
                sender=Devis, devis=devis, user=None,
                ancien_statut='brouillon')
        run = AutomationRun.objects.filter(
            rule__trigger_type=TriggerType.DEVIS_ACCEPTED).first()
        self.assertIsNotNone(run)
        # Pas d'email cible sur le devis → no-op journalisé (sûr).
        self.assertIn(run.status, (
            AutomationRun.Status.NOOP, AutomationRun.Status.SUCCESS))

    def test_stock_below_threshold_trigger(self):
        AutomationRule.objects.create(
            company=self.co, nom='Stock bas',
            trigger_type=TriggerType.STOCK_BELOW_THRESHOLD, trigger_config={},
            action_type=ActionType.CREATE_ACTIVITY, action_config={'body': 'x'})
        # quantite_stock (2) <= seuil_alerte (5) à la création → déclenche.
        Produit.objects.create(
            company=self.co, nom='Vis', prix_vente=10,
            quantite_stock=2, seuil_alerte=5)
        self.assertTrue(AutomationRun.objects.filter(
            rule__trigger_type=TriggerType.STOCK_BELOW_THRESHOLD).exists())


class SetFieldActionTests(TestCase):
    def setUp(self):
        self.co = make_company('auto-sf', 'Auto SF')

    def test_set_field_updates_record(self):
        AutomationRule.objects.create(
            company=self.co, nom='Priorité haute si signé',
            trigger_type=TriggerType.LEAD_STAGE_CHANGE,
            trigger_config={'stage': 'SIGNED'},
            action_type=ActionType.SET_FIELD,
            action_config={'field': 'priorite', 'value': 'haute'})
        lead = Lead.objects.create(company=self.co, nom='T', stage='NEW')
        lead.stage = 'SIGNED'
        lead.save()
        lead.refresh_from_db()
        self.assertEqual(lead.priorite, 'haute')

    def test_set_field_refuses_protected_company(self):
        rule = AutomationRule.objects.create(
            company=self.co, nom='Tentative société',
            trigger_type=TriggerType.LEAD_STAGE_CHANGE, trigger_config={},
            action_type=ActionType.SET_FIELD,
            action_config={'field': 'company', 'value': 999})
        lead = Lead.objects.create(company=self.co, nom='T', stage='NEW')
        status, _ = engine.run_action(rule, lead, self.co)
        self.assertEqual(status, AutomationRun.Status.SKIPPED)
        lead.refresh_from_db()
        self.assertEqual(lead.company_id, self.co.id)


class ApprovalGatingTests(TestCase):
    def setUp(self):
        self.co = make_company('auto-ap', 'Auto AP')
        self.owner = make_user(self.co, 'auto-owner', 'admin')

    def test_action_requiring_approval_defers_and_creates_pending(self):
        AutomationRule.objects.create(
            company=self.co, nom='À approuver',
            trigger_type=TriggerType.LEAD_STAGE_CHANGE,
            trigger_config={'stage': 'SIGNED'},
            action_type=ActionType.CREATE_ACTIVITY,
            action_config={'body': 'différé'},
            requires_approval=True)
        lead = Lead.objects.create(company=self.co, nom='T', stage='NEW')
        lead.stage = 'SIGNED'
        lead.save()
        # L'action ne part PAS : approbation en attente + run pending.
        self.assertFalse(LeadActivity.objects.filter(body='différé').exists())
        approval = AutomationApproval.objects.get(company=self.co)
        self.assertEqual(approval.status, AutomationApproval.Status.PENDING)
        self.assertEqual(approval.target_id, lead.pk)
        run = AutomationRun.objects.filter(
            status=AutomationRun.Status.PENDING_APPROVAL).first()
        self.assertIsNotNone(run)

    def test_threshold_below_runs_immediately(self):
        rule = AutomationRule.objects.create(
            company=self.co, nom='Remise > 10',
            trigger_type=TriggerType.DEVIS_ACCEPTED, trigger_config={},
            action_type=ActionType.CREATE_ACTIVITY,
            action_config={'body': 'x'},
            requires_approval=True, approval_threshold=10)
        lead = Lead.objects.create(company=self.co, nom='T', stage='NEW')
        # amount 5 <= seuil 10 → pas d'approbation, exécution directe.
        engine.evaluate(TriggerType.DEVIS_ACCEPTED, lead, self.co,
                        context={'amount': 5})
        self.assertEqual(
            AutomationApproval.objects.filter(rule=rule).count(), 0)
        self.assertTrue(AutomationRun.objects.filter(
            rule=rule, status=AutomationRun.Status.SUCCESS).exists())

    def test_threshold_above_requires_approval(self):
        rule = AutomationRule.objects.create(
            company=self.co, nom='Remise > 10',
            trigger_type=TriggerType.DEVIS_ACCEPTED, trigger_config={},
            action_type=ActionType.CREATE_ACTIVITY,
            action_config={'body': 'x'},
            requires_approval=True, approval_threshold=10)
        lead = Lead.objects.create(company=self.co, nom='T', stage='NEW')
        engine.evaluate(TriggerType.DEVIS_ACCEPTED, lead, self.co,
                        context={'amount': 20})
        self.assertEqual(
            AutomationApproval.objects.filter(rule=rule).count(), 1)

    def test_approve_runs_deferred_action(self):
        rule = AutomationRule.objects.create(
            company=self.co, nom='À approuver',
            trigger_type=TriggerType.LEAD_STAGE_CHANGE, trigger_config={},
            action_type=ActionType.CREATE_ACTIVITY,
            action_config={'body': 'enfin lancé'},
            requires_approval=True)
        lead = Lead.objects.create(company=self.co, nom='T', stage='NEW')
        engine.evaluate(TriggerType.LEAD_STAGE_CHANGE, lead, self.co)
        approval = AutomationApproval.objects.get(rule=rule)

        api = auth(self.owner)
        # APAR17 — l'action différée part APRÈS le commit de la décision.
        with self.captureOnCommitCallbacks(execute=True):
            resp = api.post(
                f'/api/django/automation/approvals/{approval.pk}/approve/')
        self.assertEqual(resp.status_code, 200)
        approval.refresh_from_db()
        self.assertEqual(approval.status, AutomationApproval.Status.APPROVED)
        self.assertTrue(
            LeadActivity.objects.filter(body='enfin lancé').exists())

    def test_reject_never_runs_action(self):
        rule = AutomationRule.objects.create(
            company=self.co, nom='À rejeter',
            trigger_type=TriggerType.LEAD_STAGE_CHANGE, trigger_config={},
            action_type=ActionType.CREATE_ACTIVITY,
            action_config={'body': 'ne doit pas partir'},
            requires_approval=True)
        lead = Lead.objects.create(company=self.co, nom='T', stage='NEW')
        engine.evaluate(TriggerType.LEAD_STAGE_CHANGE, lead, self.co)
        approval = AutomationApproval.objects.get(rule=rule)

        api = auth(self.owner)
        resp = api.post(
            f'/api/django/automation/approvals/{approval.pk}/reject/')
        self.assertEqual(resp.status_code, 200)
        approval.refresh_from_db()
        self.assertEqual(approval.status, AutomationApproval.Status.REJECTED)
        self.assertFalse(
            LeadActivity.objects.filter(body='ne doit pas partir').exists())

    def test_non_owner_cannot_decide(self):
        rule = AutomationRule.objects.create(
            company=self.co, nom='À approuver',
            trigger_type=TriggerType.LEAD_STAGE_CHANGE, trigger_config={},
            action_type=ActionType.CREATE_ACTIVITY, action_config={'body': 'x'},
            requires_approval=True)
        lead = Lead.objects.create(company=self.co, nom='T', stage='NEW')
        engine.evaluate(TriggerType.LEAD_STAGE_CHANGE, lead, self.co)
        approval = AutomationApproval.objects.get(rule=rule)

        limited = make_user(self.co, 'auto-limited', 'normal')
        api = auth(limited)
        resp = api.post(
            f'/api/django/automation/approvals/{approval.pk}/approve/')
        self.assertEqual(resp.status_code, 403)


class SignalBestEffortTests(TestCase):
    """Un échec d'action ne doit JAMAIS casser le save d'origine."""

    def setUp(self):
        self.co = make_company('auto-be', 'Auto BE')

    def test_failing_action_does_not_break_save(self):
        # action_type inconnu via set_field sur un champ absent → noop/skip,
        # mais surtout : le save du lead réussit toujours.
        AutomationRule.objects.create(
            company=self.co, nom='Champ inexistant',
            trigger_type=TriggerType.LEAD_STAGE_CHANGE, trigger_config={},
            action_type=ActionType.SET_FIELD,
            action_config={'field': 'champ_qui_nexiste_pas', 'value': 'x'})
        lead = Lead.objects.create(company=self.co, nom='Survivant', stage='NEW')
        lead.stage = 'SIGNED'
        lead.save()  # ne doit pas lever
        lead.refresh_from_db()
        self.assertEqual(lead.stage, 'SIGNED')

    def test_exception_in_engine_is_swallowed(self):
        # Simule une action qui lève : evaluate journalise FAILED, ne lève pas.
        rule = AutomationRule.objects.create(
            company=self.co, nom='Boom',
            trigger_type=TriggerType.LEAD_STAGE_CHANGE, trigger_config={},
            action_type='inexistant', action_config={})
        lead = Lead.objects.create(company=self.co, nom='T', stage='NEW')
        # Ne doit pas lever.
        engine.evaluate(TriggerType.LEAD_STAGE_CHANGE, lead, self.co)
        self.assertTrue(AutomationRun.objects.filter(rule=rule).exists())


class CompanyScopingTests(TestCase):
    def setUp(self):
        self.co_a = make_company('auto-scope-a', 'Scope A')
        self.co_b = make_company('auto-scope-b', 'Scope B')
        self.admin_a = make_user(self.co_a, 'scope-admin-a', 'admin')
        self.admin_b = make_user(self.co_b, 'scope-admin-b', 'admin')

    def test_rule_of_other_company_never_runs(self):
        AutomationRule.objects.create(
            company=self.co_b, nom='Règle B',
            trigger_type=TriggerType.LEAD_STAGE_CHANGE, trigger_config={},
            action_type=ActionType.CREATE_ACTIVITY, action_config={'body': 'b'})
        # Lead de la société A change d'étape → la règle de B ne tourne pas.
        lead = Lead.objects.create(company=self.co_a, nom='A', stage='NEW')
        lead.stage = 'SIGNED'
        lead.save()
        self.assertEqual(AutomationRun.objects.count(), 0)

    def test_list_rules_scoped_to_company(self):
        AutomationRule.objects.create(
            company=self.co_a, nom='Règle A',
            trigger_type=TriggerType.LEAD_STAGE_CHANGE, trigger_config={},
            action_type=ActionType.CREATE_ACTIVITY, action_config={})
        AutomationRule.objects.create(
            company=self.co_b, nom='Règle B',
            trigger_type=TriggerType.LEAD_STAGE_CHANGE, trigger_config={},
            action_type=ActionType.CREATE_ACTIVITY, action_config={})
        api = auth(self.admin_a)
        resp = api.get('/api/django/automation/rules/')
        self.assertEqual(resp.status_code, 200)
        noms = {r['nom'] for r in rows(resp)}
        self.assertEqual(noms, {'Règle A'})

    def test_company_forced_server_side_on_create(self):
        api = auth(self.admin_a)
        resp = api.post('/api/django/automation/rules/', {
            'nom': 'Forcée', 'trigger_type': TriggerType.LEAD_STAGE_CHANGE,
            'trigger_config': {}, 'action_type': ActionType.CREATE_ACTIVITY,
            'action_config': {}, 'company': self.co_b.id,
        }, format='json')
        self.assertEqual(resp.status_code, 201)
        rule = AutomationRule.objects.get(nom='Forcée')
        self.assertEqual(rule.company_id, self.co_a.id)

    def test_non_admin_cannot_create_rule(self):
        limited = make_user(self.co_a, 'scope-limited', 'normal')
        api = auth(limited)
        resp = api.post('/api/django/automation/rules/', {
            'nom': 'X', 'trigger_type': TriggerType.LEAD_STAGE_CHANGE,
            'trigger_config': {}, 'action_type': ActionType.CREATE_ACTIVITY,
            'action_config': {},
        }, format='json')
        self.assertEqual(resp.status_code, 403)

    def test_toggle_endpoint_flips_enabled(self):
        rule = AutomationRule.objects.create(
            company=self.co_a, nom='À basculer', enabled=True,
            trigger_type=TriggerType.LEAD_STAGE_CHANGE, trigger_config={},
            action_type=ActionType.CREATE_ACTIVITY, action_config={})
        api = auth(self.admin_a)
        resp = api.post(f'/api/django/automation/rules/{rule.pk}/toggle/')
        self.assertEqual(resp.status_code, 200)
        rule.refresh_from_db()
        self.assertFalse(rule.enabled)


class RunLogTests(TestCase):
    def setUp(self):
        self.co = make_company('auto-log', 'Auto Log')
        self.admin = make_user(self.co, 'log-admin', 'admin')

    def test_runs_endpoint_lists_company_runs(self):
        rule = AutomationRule.objects.create(
            company=self.co, nom='R',
            trigger_type=TriggerType.LEAD_STAGE_CHANGE, trigger_config={},
            action_type=ActionType.CREATE_ACTIVITY, action_config={'body': 'x'})
        lead = Lead.objects.create(company=self.co, nom='T', stage='NEW')
        engine.evaluate(TriggerType.LEAD_STAGE_CHANGE, lead, self.co)
        api = auth(self.admin)
        resp = api.get('/api/django/automation/runs/')
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(len(rows(resp)) >= 1)
        self.assertEqual(rows(resp)[0]['rule'], rule.pk)


class RecursionGuardTests(TestCase):
    """ERR6 — une règle self-référentielle ne doit pas reboucler à l'infini."""

    def setUp(self):
        self.co = make_company('auto-rec', 'Auto Rec')

    def test_self_referential_rule_does_not_recurse(self):
        # La règle écoute le changement d'étape ET réécrit un champ de
        # l'enregistrement. Sans garde, le save de l'action ré-émet post_save →
        # RecursionError. Le champ réécrit est `priorite` (AUD821 : `stage` est
        # un champ de MACHINE À ÉTATS, plus jamais assignable par une
        # automatisation — voir le test suivant).
        AutomationRule.objects.create(
            company=self.co, nom='Boucle priorité',
            trigger_type=TriggerType.LEAD_STAGE_CHANGE, trigger_config={},
            action_type=ActionType.SET_FIELD,
            action_config={'field': 'priorite', 'value': 'haute'})
        lead = Lead.objects.create(company=self.co, nom='T', stage='NEW')
        lead.stage = 'SIGNED'
        lead.save()  # ne doit PAS lever RecursionError
        lead.refresh_from_db()
        # L'action s'est exécutée une fois (écrit la priorité) sans reboucler.
        self.assertEqual(lead.priorite, 'haute')
        # Exactement un run journalisé : pas de cascade d'évaluations.
        self.assertEqual(
            AutomationRun.objects.filter(company=self.co).count(), 1)

    def test_ecriture_dun_champ_machine_a_etats_est_refusee(self):
        """AUD821 — l'ancienne règle « réécrire stage » est désormais REFUSÉE.

        Le refus est défensif (à l'exécution) : une règle héritée, créée avant
        le registre ou hors API, ne peut plus contourner la machine à états.
        """
        AutomationRule.objects.create(
            company=self.co, nom='Boucle stage',
            trigger_type=TriggerType.LEAD_STAGE_CHANGE, trigger_config={},
            action_type=ActionType.SET_FIELD,
            action_config={'field': 'stage', 'value': 'CONTACTED'})
        lead = Lead.objects.create(company=self.co, nom='T', stage='NEW')
        lead.stage = 'SIGNED'
        lead.save()  # ne doit PAS lever RecursionError non plus
        lead.refresh_from_db()
        self.assertEqual(lead.stage, 'SIGNED')
        run = AutomationRun.objects.get(company=self.co)
        self.assertEqual(run.status, AutomationRun.Status.SKIPPED)

    def test_action_save_does_not_retrigger_other_rules(self):
        # Une seconde règle sur le même déclencheur ne doit pas être relancée
        # par le save interne de la première action.
        AutomationRule.objects.create(
            company=self.co, nom='Écrit priorite', ordre=1,
            trigger_type=TriggerType.LEAD_STAGE_CHANGE, trigger_config={},
            action_type=ActionType.SET_FIELD,
            action_config={'field': 'priorite', 'value': 'haute'})
        AutomationRule.objects.create(
            company=self.co, nom='Note', ordre=2,
            trigger_type=TriggerType.LEAD_STAGE_CHANGE, trigger_config={},
            action_type=ActionType.CREATE_ACTIVITY,
            action_config={'body': 'note'})
        lead = Lead.objects.create(company=self.co, nom='T', stage='NEW')
        lead.stage = 'SIGNED'
        lead.save()
        # Chaque règle s'exécute exactement une fois (2 runs), pas de re-déclenche.
        self.assertEqual(
            AutomationRun.objects.filter(company=self.co).count(), 2)
        self.assertEqual(
            LeadActivity.objects.filter(lead=lead, body='note').count(), 1)


class RunApprovedScopingTests(TestCase):
    """ERR48 — run_approved ne doit jamais résoudre une cible d'un autre tenant."""

    def setUp(self):
        self.co_a = make_company('auto-ra-a', 'RA A')
        self.co_b = make_company('auto-ra-b', 'RA B')

    def test_run_approved_does_not_cross_tenant(self):
        rule = AutomationRule.objects.create(
            company=self.co_a, nom='Diff', requires_approval=True,
            trigger_type=TriggerType.LEAD_STAGE_CHANGE, trigger_config={},
            action_type=ActionType.SET_FIELD,
            action_config={'field': 'priorite', 'value': 'haute'})
        # Lead appartenant à la société B, mais ciblé par une approbation A
        # (même PK croisé). La résolution doit échouer (filtre company).
        lead_b = Lead.objects.create(company=self.co_b, nom='B', stage='NEW')
        approval = AutomationApproval.objects.create(
            company=self.co_a, rule=rule,
            target_model='crm.lead', target_id=lead_b.pk,
            status=AutomationApproval.Status.APPROVED)
        engine.run_approved(approval)
        lead_b.refresh_from_db()
        # La cible cross-tenant n'a PAS été écrite.
        self.assertNotEqual(lead_b.priorite, 'haute')

    def test_run_approved_runs_for_same_tenant(self):
        rule = AutomationRule.objects.create(
            company=self.co_a, nom='Diff', requires_approval=True,
            trigger_type=TriggerType.LEAD_STAGE_CHANGE, trigger_config={},
            action_type=ActionType.SET_FIELD,
            action_config={'field': 'priorite', 'value': 'haute'})
        lead_a = Lead.objects.create(company=self.co_a, nom='A', stage='NEW')
        approval = AutomationApproval.objects.create(
            company=self.co_a, rule=rule,
            target_model='crm.lead', target_id=lead_a.pk,
            status=AutomationApproval.Status.APPROVED)
        engine.run_approved(approval)
        lead_a.refresh_from_db()
        self.assertEqual(lead_a.priorite, 'haute')


class SendEmailHonestyTests(TestCase):
    """ERR49 — un email perdu doit être journalisé FAILED, jamais SUCCESS."""

    def setUp(self):
        self.co = make_company('auto-mail', 'Auto Mail')

    def test_dropped_email_is_reported_failed(self):
        rule = AutomationRule.objects.create(
            company=self.co, nom='Mail',
            trigger_type=TriggerType.DEVIS_ACCEPTED, trigger_config={},
            action_type=ActionType.SEND_EMAIL, action_config={'body': 'salut'})
        client = Client.objects.create(
            company=self.co, nom='C', email='c@example.com')
        devis = Devis.objects.create(
            company=self.co, reference='DEV-MAIL', statut='brouillon',
            client=client)
        # send_mail renvoie 0 (aucun message remis) → FAILED honnête.
        with mock.patch('django.core.mail.EmailMessage.send', return_value=0):
            status, _ = _run_au_commit(self, rule, devis, self.co)
        self.assertEqual(status, AutomationRun.Status.FAILED)

    def test_send_error_is_reported_failed(self):
        rule = AutomationRule.objects.create(
            company=self.co, nom='Mail',
            trigger_type=TriggerType.DEVIS_ACCEPTED, trigger_config={},
            action_type=ActionType.SEND_EMAIL, action_config={'body': 'salut'})
        client = Client.objects.create(
            company=self.co, nom='C', email='c@example.com')
        devis = Devis.objects.create(
            company=self.co, reference='DEV-MAIL2', statut='brouillon',
            client=client)
        with mock.patch('django.core.mail.EmailMessage.send',
                        side_effect=RuntimeError('SMTP down')):
            status, msg = _run_au_commit(self, rule, devis, self.co)
        self.assertEqual(status, AutomationRun.Status.FAILED)
        self.assertIn('SMTP down', msg)

    def test_delivered_email_is_success(self):
        rule = AutomationRule.objects.create(
            company=self.co, nom='Mail',
            trigger_type=TriggerType.DEVIS_ACCEPTED, trigger_config={},
            action_type=ActionType.SEND_EMAIL, action_config={'body': 'salut'})
        client = Client.objects.create(
            company=self.co, nom='C', email='c@example.com')
        devis = Devis.objects.create(
            company=self.co, reference='DEV-MAIL3', statut='brouillon',
            client=client)
        mail.outbox = []
        status, _ = _run_au_commit(self, rule, devis, self.co)
        self.assertEqual(status, AutomationRun.Status.SUCCESS)


class FactureOverdueTimezoneTests(TestCase):
    """ERR90 — l'échéance se compare à la date LOCALE (Africa/Casablanca)."""

    def setUp(self):
        self.co = make_company('auto-tz', 'Auto TZ')
        self.client_obj = Client.objects.create(company=self.co, nom='C')
        AutomationRule.objects.create(
            company=self.co, nom='Retard',
            trigger_type=TriggerType.FACTURE_OVERDUE, trigger_config={},
            action_type=ActionType.CREATE_ACTIVITY, action_config={'body': 'r'})

    def _facture(self, echeance):
        return Facture.objects.create(
            company=self.co, reference='F-TZ', statut='emise',
            client=self.client_obj, date_echeance=echeance,
            montant_ttc=Decimal('1000'))  # APAR7 — reste dû > 0 : relançable

    def test_uses_localdate_not_utc(self):
        # localdate() = hier ; date UTC simulée = demain. La facture dont
        # l'échéance == localdate() n'est PAS en retard et ne doit PAS déclencher,
        # même si la date UTC (demain) la ferait paraître échue.
        local_today = date(2026, 6, 20)
        with mock.patch.object(
                timezone, 'localdate', return_value=local_today):
            self._facture(local_today)  # échéance = aujourd'hui local → pas due
        self.assertFalse(AutomationRun.objects.filter(
            rule__trigger_type=TriggerType.FACTURE_OVERDUE).exists())

    def test_overdue_facture_fires(self):
        local_today = date(2026, 6, 20)
        with mock.patch.object(
                timezone, 'localdate', return_value=local_today):
            self._facture(local_today - timedelta(days=1))  # échue hier
        self.assertTrue(AutomationRun.objects.filter(
            rule__trigger_type=TriggerType.FACTURE_OVERDUE).exists())


class ModeleMessageTests(TestCase):
    """DC18 — sujet/corps d'email résolus depuis un modèle stocké éditable,
    avec repli sur « Notification {entreprise} » (APAR6 — rendu à la raison
    sociale de LA société, plus « Notification Taqinor » pour tous)."""

    def setUp(self):
        self.co = make_company('auto-mm', 'Auto MM')
        self.co_b = make_company('auto-mm-b', 'Auto MM B')

    def _send_rule(self):
        return AutomationRule.objects.create(
            company=self.co, nom='Mail',
            trigger_type=TriggerType.DEVIS_ACCEPTED, trigger_config={},
            action_type=ActionType.SEND_EMAIL, action_config={'body': 'salut'})

    def _devis_with_email(self, ref='DEV-MM'):
        client = Client.objects.create(
            company=self.co, nom='C', email='c@example.com')
        return Devis.objects.create(
            company=self.co, reference=ref, statut='brouillon', client=client)

    # ── Résolution du modèle ────────────────────────────────────────────

    def test_resolve_falls_back_to_default_subject_when_absent(self):
        objet, corps = ModeleMessage.resolve(self.co, CanalMessage.EMAIL)
        self.assertEqual(objet, 'Notification {entreprise}')
        self.assertEqual(corps, '')

    def test_resolve_uses_stored_template(self):
        ModeleMessage.objects.create(
            company=self.co, canal=CanalMessage.EMAIL,
            objet='Bonjour de Taqinor', corps='Corps stocké')
        objet, corps = ModeleMessage.resolve(self.co, CanalMessage.EMAIL)
        self.assertEqual(objet, 'Bonjour de Taqinor')
        self.assertEqual(corps, 'Corps stocké')

    def test_resolve_empty_subject_falls_back_to_default(self):
        ModeleMessage.objects.create(
            company=self.co, canal=CanalMessage.EMAIL, objet='', corps='')
        objet, _ = ModeleMessage.resolve(self.co, CanalMessage.EMAIL)
        self.assertEqual(objet, 'Notification {entreprise}')

    def test_resolve_disabled_template_ignored(self):
        ModeleMessage.objects.create(
            company=self.co, canal=CanalMessage.EMAIL,
            objet='Désactivé', corps='x', enabled=False)
        objet, _ = ModeleMessage.resolve(self.co, CanalMessage.EMAIL)
        self.assertEqual(objet, 'Notification {entreprise}')

    def test_resolve_per_channel(self):
        ModeleMessage.objects.create(
            company=self.co, canal=CanalMessage.WHATSAPP,
            objet='WA', corps='wa body')
        # Le modèle WhatsApp ne fuit pas sur le canal email.
        objet_email, _ = ModeleMessage.resolve(self.co, CanalMessage.EMAIL)
        self.assertEqual(objet_email, 'Notification {entreprise}')
        objet_wa, corps_wa = ModeleMessage.resolve(
            self.co, CanalMessage.WHATSAPP)
        self.assertEqual(objet_wa, 'WA')
        self.assertEqual(corps_wa, 'wa body')

    def test_resolve_scoped_per_company(self):
        ModeleMessage.objects.create(
            company=self.co, canal=CanalMessage.EMAIL,
            objet='Modèle A', corps='a')
        # Une autre société ne voit pas le modèle de self.co → défaut.
        objet, _ = ModeleMessage.resolve(self.co_b, CanalMessage.EMAIL)
        self.assertEqual(objet, 'Notification {entreprise}')

    # ── Intégration avec actions._send_email ────────────────────────────

    def test_send_email_uses_default_subject_when_no_template(self):
        rule = self._send_rule()
        devis = self._devis_with_email('DEV-MM-DEF')
        mail.outbox = []
        status, _ = _run_au_commit(self, rule, devis, self.co)
        self.assertEqual(status, AutomationRun.Status.SUCCESS)
        self.assertEqual(mail.outbox[-1].subject, 'Notification Auto MM')

    def test_send_email_uses_stored_subject(self):
        ModeleMessage.objects.create(
            company=self.co, canal=CanalMessage.EMAIL,
            objet='Sujet personnalisé', corps='')
        rule = self._send_rule()
        devis = self._devis_with_email('DEV-MM-SUB')
        mail.outbox = []
        _run_au_commit(self, rule, devis, self.co)
        self.assertEqual(mail.outbox[-1].subject, 'Sujet personnalisé')

    def test_action_config_subject_overrides_template(self):
        ModeleMessage.objects.create(
            company=self.co, canal=CanalMessage.EMAIL,
            objet='Sujet modèle', corps='')
        rule = AutomationRule.objects.create(
            company=self.co, nom='Mail',
            trigger_type=TriggerType.DEVIS_ACCEPTED, trigger_config={},
            action_type=ActionType.SEND_EMAIL,
            action_config={'body': 'salut', 'subject': 'Sujet explicite'})
        devis = self._devis_with_email('DEV-MM-OVR')
        mail.outbox = []
        _run_au_commit(self, rule, devis, self.co)
        self.assertEqual(mail.outbox[-1].subject, 'Sujet explicite')

    def test_send_email_body_falls_back_to_template_corps(self):
        ModeleMessage.objects.create(
            company=self.co, canal=CanalMessage.EMAIL,
            objet='S', corps='Corps du modèle')
        # Règle SANS body ni template Paramètres → corps issu du modèle.
        rule = AutomationRule.objects.create(
            company=self.co, nom='Mail',
            trigger_type=TriggerType.DEVIS_ACCEPTED, trigger_config={},
            action_type=ActionType.SEND_EMAIL, action_config={})
        devis = self._devis_with_email('DEV-MM-BODY')
        mail.outbox = []
        _run_au_commit(self, rule, devis, self.co)
        self.assertEqual(mail.outbox[-1].body, 'Corps du modèle')


class BeatTaskTests(TestCase):
    """FG2 — Déclencheurs temporels de l'automation engine via Celery Beat."""

    def setUp(self):
        self.co = make_company('beat-co', 'Beat Co')
        self.user = make_user(self.co, 'beat-admin', 'admin')

    def _rule(self, trigger_type):
        """Crée une règle CREATE_ACTIVITY activée pour ce TriggerType."""
        return AutomationRule.objects.create(
            company=self.co, nom=f'Test {trigger_type}',
            trigger_type=trigger_type,
            action_type=ActionType.CREATE_ACTIVITY,
            action_config={'body': 'test'},
            enabled=True)

    def test_warranty_expiring_beat_triggers_rule(self):
        """WARRANTY_EXPIRING : un équipement en garantie expirante déclenche
        la règle configurée."""
        from apps.crm.models import Client
        from apps.installations.models import Installation
        from apps.sav.models import Equipement
        from apps.stock.models import Produit
        from apps.automation.beat_tasks import _trigger_warranty_expiring

        self._rule(TriggerType.WARRANTY_EXPIRING)
        client = Client.objects.create(company=self.co, nom='CliB')
        chantier = Installation.objects.create(
            company=self.co, client=client, reference='CH-BEAT')
        produit = Produit.objects.create(
            company=self.co, nom='Onduleur Beat', prix_vente=0)
        from datetime import date, timedelta
        Equipement.objects.create(
            company=self.co, produit=produit, installation=chantier,
            statut=Equipement.Statut.EN_SERVICE,
            date_fin_garantie=date.today() + timedelta(days=30))

        count = _trigger_warranty_expiring(self.co)
        self.assertEqual(count, 1)
        self.assertTrue(AutomationRun.objects.filter(
            company=self.co,
            rule__trigger_type=TriggerType.WARRANTY_EXPIRING).exists())

    def test_maintenance_due_beat_triggers_rule(self):
        """MAINTENANCE_DUE : un contrat en retard déclenche la règle."""
        from datetime import date, timedelta
        from apps.crm.models import Client
        from apps.sav.models import ContratMaintenance
        from apps.automation.beat_tasks import _trigger_maintenance_due

        self._rule(TriggerType.MAINTENANCE_DUE)
        client = Client.objects.create(company=self.co, nom='CliM')
        ContratMaintenance.objects.create(
            company=self.co, client=client, actif=True,
            date_debut=date.today() - timedelta(days=400),
            periodicite='annuel')

        count = _trigger_maintenance_due(self.co)
        self.assertEqual(count, 1)
        self.assertTrue(AutomationRun.objects.filter(
            company=self.co,
            rule__trigger_type=TriggerType.MAINTENANCE_DUE).exists())

    def test_facture_overdue_beat_triggers_rule(self):
        """FACTURE_OVERDUE : une facture échue non payée déclenche la règle."""
        from datetime import date, timedelta
        from apps.crm.models import Client
        from apps.ventes.models import Facture
        from apps.automation.beat_tasks import _trigger_facture_overdue

        client = Client.objects.create(company=self.co, nom='CliF')
        Facture.objects.create(
            company=self.co, client=client, reference='F-BEAT',
            statut='emise', montant_ttc=Decimal('1000'),  # APAR7 — relançable
            date_echeance=date.today() - timedelta(days=1))
        # APAR8 — règle créée APRÈS la facture : le signal de création partage
        # le marqueur d'occurrence et aurait sinon déjà consommé l'échéance.
        self._rule(TriggerType.FACTURE_OVERDUE)

        count = _trigger_facture_overdue(self.co)
        self.assertEqual(count, 1)
        self.assertTrue(AutomationRun.objects.filter(
            company=self.co,
            rule__trigger_type=TriggerType.FACTURE_OVERDUE).exists())

    def test_beat_noop_without_matching_rules(self):
        """Sans règle activée, la tâche ne fait rien."""
        from apps.automation.beat_tasks import time_triggers_daily
        result = time_triggers_daily()
        self.assertIsInstance(result, int)
        self.assertEqual(AutomationRun.objects.count(), 0)

    def test_beat_scoped_per_company(self):
        """Les évaluations ne traversent pas les frontières de société."""
        from datetime import date, timedelta
        from apps.crm.models import Client
        from apps.ventes.models import Facture
        from apps.automation.beat_tasks import _trigger_facture_overdue

        # Règle dans self.co uniquement.
        self._rule(TriggerType.FACTURE_OVERDUE)
        other_co = make_company('beat-other', 'Beat Other')
        other_client = Client.objects.create(company=other_co, nom='OtherC')
        # Facture de l'AUTRE société.
        Facture.objects.create(
            company=other_co, client=other_client, reference='F-OTHER',
            statut='emise', montant_ttc=Decimal('1000'),  # APAR7 — relançable
            date_echeance=date.today() - timedelta(days=1))

        count = _trigger_facture_overdue(other_co)
        # Aucune règle dans other_co → 0 run.
        self.assertEqual(count, 1)  # la facture existe (count = nb d'évaluations)
        # Mais aucun run enregistré pour other_co.
        self.assertEqual(
            AutomationRun.objects.filter(company=other_co).count(), 0)


# ─────────────────────────────────────────────────────────────────────────────
# XKB2 — Types de demandes d'approbation ad-hoc configurables.

class ApprovalRequestTests(TestCase):
    def setUp(self):
        self.co = make_company('xkb2-a', 'XKB2 A')
        self.admin = make_user(self.co, 'xkb2-admin', 'admin')
        self.employe = make_user(self.co, 'xkb2-emp', 'normal')

    def _type(self, **kwargs):
        defaults = dict(
            company=self.co, nom='Note de frais', enabled=True,
            champs_requis=['montant'], champs_optionnels=['reference'])
        defaults.update(kwargs)
        return ApprovalRequestType.objects.create(**defaults)

    def test_admin_creates_type_with_required_field(self):
        api = auth(self.admin)
        resp = api.post('/api/django/automation/approval-request-types/', {
            'nom': 'Note de frais > 1000 MAD',
            'champs_requis': ['montant'],
            'champs_optionnels': [],
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(
            ApprovalRequestType.objects.get(pk=resp.data['id']).company,
            self.co)

    def test_type_substituts_isoles_et_nul_ne_font_pas_500(self):
        # api-fuzz-full : un substitut isolé (nom, listes, clés de
        # ``champs_config``) ou un NUL dans ``champs_config`` -> 500 au stockage.
        api = auth(self.admin)
        resp = api.post('/api/django/automation/approval-request-types/', json.dumps({
            'nom': 'Type\ud826', 'champs_requis': ['m\ud800'],
            'champs_config': {'c\ud800': {'\u0000x': [1, 32589158477190044729]}},
        }), content_type='application/json')  # substituts isolés : JSON brut
        self.assertEqual(resp.status_code, 201, resp.content)
        obj = ApprovalRequestType.objects.get(pk=resp.data['id'])
        self.assertEqual(obj.nom, 'Type')
        self.assertEqual(obj.champs_requis, ['m'])
        self.assertEqual(
            obj.champs_config, {'c': {'x': [1, 32589158477190044729]}})
        resp = api.post('/api/django/automation/approval-request-types/', {
            'nom': 'Liste', 'champs_config': [1]}, format='json')
        self.assertEqual(resp.status_code, 400, resp.content)

    def test_employee_cannot_create_type(self):
        api = auth(self.employe)
        resp = api.post('/api/django/automation/approval-request-types/', {
            'nom': 'Hack', 'champs_requis': [],
        }, format='json')
        self.assertEqual(resp.status_code, 403)

    def test_fuzz_corps_liste_refuse_en_400(self):
        """ERR fuzz : un corps JSON non objet (``[null, null]``) = 400, pas 500."""
        api = auth(self.employe)
        resp = api.post('/api/django/automation/approval-requests/',
                        [None, None], format='json')
        self.assertEqual(resp.status_code, 400, resp.content)
        resp = api.post('/api/django/automation/approval-requests/', {
            'request_type': self._type().pk, 'payload': [1]}, format='json')
        self.assertEqual(resp.status_code, 400, resp.content)

    def test_fuzz_type_schema_champs_non_nuls(self):
        """ERR fuzz : le schéma ne propose plus ``null`` pour les colonnes
        non nulles ; omises, elles prennent leur défaut (liste/objet vides)."""
        api = auth(self.admin)
        resp = api.post('/api/django/automation/approval-request-types/',
                        {'nom': 'Sans champs'}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        obj = ApprovalRequestType.objects.get(pk=resp.data['id'])
        self.assertEqual(obj.champs_requis, [])
        self.assertEqual(obj.champs_config, {})
        from apps.automation.serializers import ApprovalRequestTypeSerializer
        champs = ApprovalRequestTypeSerializer().fields
        self.assertFalse(champs['champs_requis'].allow_null)
        self.assertFalse(champs['champs_config'].allow_null)
        # Booléen strict (ChampsStrictsMixin) : `0` n'est pas un booléen JSON.
        resp = api.post('/api/django/automation/approval-request-types/',
                        {'nom': 'Strict', 'piece_jointe_obligatoire': 0},
                        format='json')
        self.assertEqual(resp.status_code, 400, resp.data)

    def test_employee_submits_request_seen_by_approver(self):
        req_type = self._type()
        api = auth(self.employe)
        resp = api.post('/api/django/automation/approval-requests/', {
            'request_type': req_type.pk,
            'payload': {'montant': '1200'},
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        req = ApprovalRequest.objects.get(pk=resp.data['id'])
        self.assertEqual(req.demandeur, self.employe)
        self.assertEqual(req.status, ApprovalRequest.Status.PENDING)

        # L'approbateur (admin) le voit dans la boîte.
        admin_api = auth(self.admin)
        listing = admin_api.get('/api/django/automation/approval-requests/')
        ids = [r['id'] for r in rows(listing)]
        self.assertIn(req.pk, ids)

    def test_submission_rejects_missing_required_field(self):
        req_type = self._type()
        api = auth(self.employe)
        resp = api.post('/api/django/automation/approval-requests/', {
            'request_type': req_type.pk,
            'payload': {},
        }, format='json')
        self.assertEqual(resp.status_code, 400)
        self.assertEqual(ApprovalRequest.objects.count(), 0)

    def test_approver_approves_and_decision_is_visible(self):
        req_type = self._type()
        req = ApprovalRequest.objects.create(
            company=self.co, request_type=req_type, demandeur=self.employe,
            payload={'montant': '900'})
        api = auth(self.admin)
        resp = api.post(
            f'/api/django/automation/approval-requests/{req.pk}/approve/',
            {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        req.refresh_from_db()
        self.assertEqual(req.status, ApprovalRequest.Status.APPROVED)
        self.assertEqual(req.decided_by, self.admin)

    def test_employee_cannot_approve(self):
        req_type = self._type()
        req = ApprovalRequest.objects.create(
            company=self.co, request_type=req_type, demandeur=self.employe,
            payload={'montant': '900'})
        api = auth(self.employe)
        resp = api.post(
            f'/api/django/automation/approval-requests/{req.pk}/approve/',
            {}, format='json')
        self.assertEqual(resp.status_code, 403)

    def test_tenant_isolation_on_requests(self):
        req_type = self._type()
        req = ApprovalRequest.objects.create(
            company=self.co, request_type=req_type, demandeur=self.employe,
            payload={'montant': '900'})
        other_co = make_company('xkb2-b', 'XKB2 B')
        other_admin = make_user(other_co, 'xkb2-admin-b', 'admin')
        api = auth(other_admin)
        resp = api.get('/api/django/automation/approval-requests/')
        ids = [r['id'] for r in rows(resp)]
        self.assertNotIn(req.pk, ids)

    def test_disabled_type_cannot_be_used_for_submission(self):
        req_type = self._type(enabled=False)
        api = auth(self.employe)
        resp = api.post('/api/django/automation/approval-requests/', {
            'request_type': req_type.pk,
            'payload': {'montant': '100'},
        }, format='json')
        self.assertEqual(resp.status_code, 409)

    def test_chaque_geste_previent_qui_doit_agir(self):
        """ASOC21 — soumission ⇒ approbateurs ; complément ⇒ demandeur ;
        rang 1 approuvé ⇒ rang suivant. Mutant : retirer l'appel de
        ``submit_request`` ⇒ 0 notification aux approbateurs."""
        from apps.notifications.models import Notification
        ap1 = make_user(self.co, 'asoc21-ap1', 'admin')
        ap2 = make_user(self.co, 'asoc21-ap2', 'admin')
        req_type = self._type(
            champs_requis=[], min_approbations=2,
            sequence_approbateurs=(
                ApprovalRequestType.SequenceApprobateurs.SEQUENTIEL))

        def recus(user, evenement):
            return Notification.objects.filter(
                recipient=user, event_type=evenement).count()

        url = '/api/django/automation/approval-requests/'
        resp = auth(self.employe).post(url, {
            'request_type': req_type.pk, 'payload': {}}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        for approbateur in (ap1, ap2):
            self.assertEqual(recus(approbateur, 'approval_requested'), 1)
        self.assertEqual(recus(self.employe, 'approval_requested'), 0)

        req_id = resp.data['id']
        resp = auth(ap1).post(f'{url}{req_id}/demande-info/',
                              {'motif': 'Joindre le devis'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        complement = Notification.objects.filter(
            recipient=self.employe, event_type='approval_decided')
        self.assertEqual(complement.count(), 1)
        self.assertIn('Joindre le devis', complement.get().body)

        resp = auth(self.employe).post(f'{url}{req_id}/resoumettre/', {},
                                       format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        resp = auth(ap1).post(f'{url}{req_id}/approve/', {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        # L5 — la demande complétée attend de nouveau : un avis à chacun.
        self.assertEqual(recus(ap2, 'approval_requested'), 3)
        self.assertEqual(recus(ap1, 'approval_requested'), 2)

    def test_type_inconnu_404_et_type_illisible_400(self):
        # ENF11 — id bien formé mais inconnu : 404 ; id illisible : 400.
        api = auth(self.employe)
        url = '/api/django/automation/approval-requests/'
        resp = api.post(url, {'request_type': 999999, 'payload': {}},
                        format='json')
        self.assertEqual(resp.status_code, 404, resp.data)
        for mauvais in ('abc', None, [1], {}):
            resp = api.post(url, {'request_type': mauvais, 'payload': {}},
                            format='json')
            self.assertEqual(resp.status_code, 400, (mauvais, resp.data))
        self.assertEqual(ApprovalRequest.objects.count(), 0)


# ─────────────────────────────────────────────────────────────────────────────
# XKB3 — Délégation d'approbation (suppléant).

class ApprovalDelegationTests(TestCase):
    def setUp(self):
        self.co = make_company('xkb3-a', 'XKB3 A')
        self.delegant = make_user(self.co, 'xkb3-delegant', 'admin')
        self.suppleant = make_user(self.co, 'xkb3-suppleant', 'admin')
        self.employe = make_user(self.co, 'xkb3-emp', 'normal')
        self.req_type = ApprovalRequestType.objects.create(
            company=self.co, nom='Note de frais', enabled=True,
            champs_requis=[])

    def _pending_request(self, demandeur=None):
        return ApprovalRequest.objects.create(
            company=self.co, request_type=self.req_type,
            demandeur=demandeur or self.employe, payload={})

    def test_active_delegation_routes_request_to_substitute(self):
        now = timezone.now()
        ApprovalDelegation.objects.create(
            company=self.co, delegant=self.delegant,
            suppleant=self.suppleant,
            date_debut=now - timedelta(days=1),
            date_fin=now + timedelta(days=1))
        # Une demande dont le demandeur EST le délégant (ex. cas d'usage :
        # le délégant est lui-même approbateur habituel, remplacé pendant
        # son absence) — le suppléant doit la voir dans sa boîte.
        req = self._pending_request(demandeur=self.delegant)

        api = auth(self.suppleant)
        resp = api.get('/api/django/automation/approval-requests/')
        ids = [r['id'] for r in rows(resp)]
        self.assertIn(req.pk, ids)

    def test_substitute_decision_marks_on_behalf_of(self):
        """L5 (H5) — c'est l'APPROBATEUR absent qui délègue, jamais le
        demandeur : le suppléant décide la demande d'un employé au nom du
        délégant, et rien de ce que le délégant a lui-même demandé."""
        from apps.automation import services
        now = timezone.now()
        suppleant = make_user(self.co, 'xkb3-suppleant-simple', 'normal')
        ApprovalDelegation.objects.create(
            company=self.co, delegant=self.delegant, suppleant=suppleant,
            date_debut=now - timedelta(days=1),
            date_fin=now + timedelta(days=1))
        req = self._pending_request()
        services.decide_request(req, decider=suppleant, approve=True)
        req.refresh_from_db()
        self.assertEqual(req.status, ApprovalRequest.Status.APPROVED)
        self.assertEqual(req.decided_by, suppleant)
        self.assertEqual(req.decided_on_behalf_of, self.delegant)
        for demandeur in (self.delegant, suppleant):
            refusee = self._pending_request(demandeur=demandeur)
            with self.assertRaises(services.DecisionInterdite):
                services.decide_request(
                    refusee, decider=suppleant, approve=True)
            self.assertEqual(refusee.decisions.count(), 0)

    def test_outside_range_nothing_changes(self):
        """Hors plage de délégation, une décision prise par l'ex-suppléant ne
        porte AUCUNE mention de délégation (``decided_on_behalf_of`` reste
        vide) — le comportement XKB2 (approbateur ordinaire) est identique.

        NB : le suppléant/délégant ici sont palier admin, qui voit TOUJOURS
        toutes les demandes en attente de sa société (cf.
        ``test_employee_submits_request_seen_by_approver``) — la visibilité
        « spéciale » par délégation (queryset filtré) ne s'observe que pour
        le palier limité et est couverte par ``visible_demandeur_ids_for``
        directement ; ce test-ci porte sur la marque de décision."""
        past = timezone.now() - timedelta(days=30)
        ApprovalDelegation.objects.create(
            company=self.co, delegant=self.delegant,
            suppleant=self.suppleant,
            date_debut=past - timedelta(days=5), date_fin=past)
        req = self._pending_request(demandeur=self.delegant)

        api = auth(self.suppleant)
        resp = api.post(
            f'/api/django/automation/approval-requests/{req.pk}/approve/',
            {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        req.refresh_from_db()
        self.assertEqual(req.status, ApprovalRequest.Status.APPROVED)
        self.assertEqual(req.decided_by, self.suppleant)
        self.assertIsNone(req.decided_on_behalf_of)

    def test_limited_tier_queryset_respects_delegation_range(self):
        """Le filtrage de visibilité par délégation (branche palier limité de
        ``get_queryset``) s'applique bien dans la plage et pas hors plage —
        exercé directement pour un demandeur/suppléant de palier NORMAL, où
        cette branche a un effet observable (admin/responsable voient déjà
        tout, indépendamment de la délégation)."""
        normal_delegant = make_user(self.co, 'xkb3-delegant-normal', 'normal')
        normal_suppleant = make_user(
            self.co, 'xkb3-suppleant-normal', 'normal')
        req = self._pending_request(demandeur=normal_delegant)

        past = timezone.now() - timedelta(days=30)
        ApprovalDelegation.objects.create(
            company=self.co, delegant=normal_delegant,
            suppleant=normal_suppleant,
            date_debut=past - timedelta(days=5), date_fin=past)

        api = auth(normal_suppleant)
        resp = api.get('/api/django/automation/approval-requests/')
        ids = [r['id'] for r in rows(resp)]
        self.assertNotIn(req.pk, ids)

        ApprovalDelegation.objects.all().delete()
        now = timezone.now()
        ApprovalDelegation.objects.create(
            company=self.co, delegant=normal_delegant,
            suppleant=normal_suppleant,
            date_debut=now - timedelta(days=1), date_fin=now + timedelta(days=1))
        resp = api.get('/api/django/automation/approval-requests/')
        ids = [r['id'] for r in rows(resp)]
        self.assertIn(req.pk, ids)

    def test_delegation_fenetre_inversee_409_et_dates_en_utc(self):
        """ENF11 — fin avant début : 409 (règle croisée, nocturne 15/10) ; dates rendues en UTC (``Z``)."""
        api = auth(self.employe)
        now = timezone.now()
        resp = api.post('/api/django/automation/approval-delegations/', {
            'delegant': self.employe.pk, 'suppleant': self.suppleant.pk,
            'date_debut': (now + timedelta(days=2)).isoformat(),
            'date_fin': (now + timedelta(days=1)).isoformat(),
        }, format='json')
        self.assertEqual(resp.status_code, 409, resp.content)
        resp = api.post('/api/django/automation/approval-delegations/', {
            'delegant': self.employe.pk, 'suppleant': self.suppleant.pk,
            'date_debut': (now - timedelta(days=1)).isoformat(),
            'date_fin': (now + timedelta(days=1)).isoformat(),
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        self.assertTrue(resp.data['date_fin'].endswith('Z'), resp.data)

    def test_employee_can_only_delegate_self(self):
        api = auth(self.employe)
        now = timezone.now()
        resp = api.post('/api/django/automation/approval-delegations/', {
            'delegant': self.delegant.pk,  # tente d'usurper un tiers
            'suppleant': self.suppleant.pk,
            'date_debut': (now - timedelta(days=1)).isoformat(),
            'date_fin': (now + timedelta(days=1)).isoformat(),
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        deleg = ApprovalDelegation.objects.get(pk=resp.data['id'])
        # Le délégant est forcé côté serveur = l'employé lui-même.
        self.assertEqual(deleg.delegant, self.employe)

    def test_creation_sans_delegant_pose_l_appelant(self):
        """AERR153 — « Déléguer » n'envoie pas `delegant` : 201, délégant =
        l'appelant (employé comme administrateur) ; un administrateur qui en envoie
        un garde ce délégant, un employé reste ramené à lui-même."""
        now = timezone.now()
        corps = {
            'suppleant': self.suppleant.pk,
            'date_debut': (now - timedelta(days=1)).isoformat(),
            'date_fin': (now + timedelta(days=1)).isoformat(),
        }
        url = '/api/django/automation/approval-delegations/'
        for appelant in (self.employe, self.delegant):
            resp = auth(appelant).post(url, corps, format='json')
            self.assertEqual(resp.status_code, 201, resp.data)
            self.assertEqual(
                ApprovalDelegation.objects.get(pk=resp.data['id']).delegant,
                appelant)
        resp = auth(self.delegant).post(
            url, dict(corps, delegant=self.employe.pk), format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(
            ApprovalDelegation.objects.get(pk=resp.data['id']).delegant,
            self.employe)


# ─────────────────────────────────────────────────────────────────────────────
# XPLT3 — Déclencheur temporel générique (champ date ± N jours).

class DateEcheanceChampTriggerTests(TestCase):
    def setUp(self):
        self.co = make_company('xplt3-a', 'XPLT3 A')
        self.user = make_user(self.co, 'xplt3-admin', 'admin')

    def _rule(self, model, champ, offset_jours, **overrides):
        defaults = dict(
            company=self.co, nom='Relance devis',
            trigger_type=TriggerType.DATE_ECHEANCE_CHAMP,
            trigger_config={
                'model': model, 'champ': champ, 'offset_jours': offset_jours},
            action_type=ActionType.CREATE_ACTIVITY,
            action_config={'body': 'Échéance approche'},
            enabled=True)
        defaults.update(overrides)
        return AutomationRule.objects.create(**defaults)

    def test_fires_once_on_the_right_day(self):
        from apps.automation.beat_tasks import _trigger_date_echeance_champ

        self._rule('ventes.devis', 'date_validite', -3)
        client = Client.objects.create(company=self.co, nom='Cli Echeance')
        devis = Devis.objects.create(
            company=self.co, reference='DEV-XPLT3', statut='envoye',
            client=client,
            date_validite=date.today() + timedelta(days=3))

        count = _trigger_date_echeance_champ(self.co)
        self.assertEqual(count, 1)
        self.assertTrue(AutomationRun.objects.filter(
            company=self.co,
            rule__trigger_type=TriggerType.DATE_ECHEANCE_CHAMP,
            target_id=devis.pk).exists())

    def test_idempotent_never_fires_twice_for_same_deadline(self):
        from apps.automation.beat_tasks import _trigger_date_echeance_champ

        self._rule('ventes.devis', 'date_validite', -3)
        client = Client.objects.create(company=self.co, nom='Cli Idem')
        Devis.objects.create(
            company=self.co, reference='DEV-XPLT3B', statut='envoye',
            client=client,
            date_validite=date.today() + timedelta(days=3))

        first = _trigger_date_echeance_champ(self.co)
        second = _trigger_date_echeance_champ(self.co)
        self.assertEqual(first, 1)
        self.assertEqual(second, 0)  # re-lancer le même jour ne re-tire pas

    def test_disabled_rule_never_fires(self):
        from apps.automation.beat_tasks import _trigger_date_echeance_champ

        self._rule('ventes.devis', 'date_validite', -3, enabled=False)
        client = Client.objects.create(company=self.co, nom='Cli Off')
        Devis.objects.create(
            company=self.co, reference='DEV-XPLT3C', statut='envoye',
            client=client,
            date_validite=date.today() + timedelta(days=3))

        count = _trigger_date_echeance_champ(self.co)
        self.assertEqual(count, 0)

    def test_tenant_isolation(self):
        from apps.automation.beat_tasks import _trigger_date_echeance_champ

        self._rule('ventes.devis', 'date_validite', -3)
        other_co = make_company('xplt3-b', 'XPLT3 B')
        other_client = Client.objects.create(company=other_co, nom='OtherC')
        Devis.objects.create(
            company=other_co, reference='DEV-OTHER', statut='envoye',
            client=other_client,
            date_validite=date.today() + timedelta(days=3))

        count = _trigger_date_echeance_champ(other_co)
        self.assertEqual(count, 0)  # aucune règle activée dans other_co

    def test_wrong_offset_day_does_not_fire(self):
        from apps.automation.beat_tasks import _trigger_date_echeance_champ

        self._rule('ventes.devis', 'date_validite', -3)
        client = Client.objects.create(company=self.co, nom='Cli Wrong')
        Devis.objects.create(
            company=self.co, reference='DEV-XPLT3D', statut='envoye',
            date_validite=date.today() + timedelta(days=10), client=client)

        count = _trigger_date_echeance_champ(self.co)
        self.assertEqual(count, 0)

    def test_non_whitelisted_field_is_rejected(self):
        """Un champ hors whitelist (ex. faute de frappe) ne doit jamais être
        interprété — la règle est simplement ignorée."""
        from apps.automation.beat_tasks import _trigger_date_echeance_champ

        self._rule('ventes.devis', 'champ_inconnu', -3)
        client = Client.objects.create(company=self.co, nom='Cli Bad')
        Devis.objects.create(
            company=self.co, reference='DEV-XPLT3E', statut='envoye',
            client=client,
            date_validite=date.today() + timedelta(days=3))

        count = _trigger_date_echeance_champ(self.co)
        self.assertEqual(count, 0)


# ─────────────────────────────────────────────────────────────────────────────
# XPLT4 — Webhook ENTRANT générique alimentant une règle d'automatisation.

class IncomingWebhookTriggerTests(TestCase):
    def setUp(self):
        self.co = make_company('xplt4-a', 'XPLT4 A')
        self.admin = make_user(self.co, 'xplt4-admin', 'admin')
        self.rule = AutomationRule.objects.create(
            company=self.co, nom='Webhook -> activité',
            trigger_type=TriggerType.WEBHOOK_INBOUND, trigger_config={},
            action_type=ActionType.CREATE_ACTIVITY,
            action_config={'body': 'Webhook reçu'}, enabled=True)
        self.trigger = IncomingWebhookTrigger.objects.create(
            company=self.co, rule=self.rule)

    def _url(self, token):
        return f'/api/django/public/hooks/{token}/'

    def test_post_creates_run_scoped_to_company(self):
        resp = self.client.post(
            self._url(self.trigger.token),
            data=json.dumps({'foo': 'bar'}),
            content_type='application/json')
        self.assertEqual(resp.status_code, 202)
        run = AutomationRun.objects.filter(
            company=self.co, rule=self.rule,
            rule__trigger_type=TriggerType.WEBHOOK_INBOUND).first()
        self.assertIsNotNone(run)

    def test_meme_corps_livre_deux_fois_une_seule_execution(self):
        """ACNC47 — un même corps (avec ou sans ``event_id``) reçu deux fois
        n'exécute la règle qu'une fois ; deux ``event_id`` = deux exécutions."""
        def poster(corps):
            return self.client.post(
                self._url(self.trigger.token), data=json.dumps(corps),
                content_type='application/json')

        for corps in ({'event_id': 'evt-1', 'x': 1}, {'x': 2}):
            avant = AutomationRun.objects.filter(rule=self.rule).count()
            self.assertEqual(poster(corps).status_code, 202)
            self.assertEqual(poster(corps).status_code, 202)
            self.assertEqual(
                AutomationRun.objects.filter(rule=self.rule).count(), avant + 1)
        poster({'event_id': 'evt-2', 'x': 1})
        self.assertEqual(AutomationRun.objects.filter(rule=self.rule).count(), 3)

    def test_invalid_token_is_404(self):
        resp = self.client.post(
            self._url('does-not-exist-token'),
            data=json.dumps({}), content_type='application/json')
        self.assertEqual(resp.status_code, 404)

    def test_lecture_sans_secret_ni_jeton_en_clair(self):
        """ALEC38 (C-ALEC-034) — liste et détail : pas de `hmac_secret`,
        `token` et `url_path` masqués ; rotation (et création) : complets une
        fois ; la base garde secret et jeton."""
        from .services import masquer_secret
        self.trigger.hmac_secret = 'secret-hmac-alec38'
        self.trigger.save(update_fields=['hmac_secret'])
        api = auth(self.admin)
        base = '/api/django/automation/incoming-webhooks/'
        liste = api.get(base).data
        lignes = liste['results'] if isinstance(liste, dict) else liste
        detail = api.get(f'{base}{self.trigger.pk}/').data
        for ligne in (lignes[0], detail):
            self.assertNotIn('hmac_secret', ligne)
            self.assertEqual(ligne['token'], masquer_secret(self.trigger.token))
            self.assertTrue(ligne['url_path'].startswith('••••'))
            self.assertNotIn(self.trigger.token, ligne['url_path'])
        rot = api.post(f'{base}{self.trigger.pk}/rotate/', {}, format='json')
        self.trigger.refresh_from_db()
        self.assertEqual(rot.data['token'], self.trigger.token)
        self.assertIn(self.trigger.token, rot.data['url_path'])
        self.assertEqual(self.trigger.hmac_secret, 'secret-hmac-alec38')
        regle = AutomationRule.objects.create(
            company=self.co, nom='Autre webhook',
            trigger_type=TriggerType.WEBHOOK_INBOUND, trigger_config={},
            action_type=ActionType.CREATE_ACTIVITY, action_config={})
        cree = api.post(base, {'rule': regle.pk}, format='json')
        self.assertEqual(cree.status_code, 201, cree.data)
        jeton = IncomingWebhookTrigger.objects.get(rule=regle).token
        self.assertEqual(cree.data['token'], jeton)
        self.assertIn(jeton, cree.data['url_path'])

    def test_rotation_invalidates_old_token(self):
        old_token = self.trigger.token
        api = auth(self.admin)
        resp = api.post(
            f'/api/django/automation/incoming-webhooks/{self.trigger.pk}/rotate/',
            {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        new_token = resp.data['token']
        self.assertNotEqual(old_token, new_token)

        # L'ancien token répond 404.
        resp_old = self.client.post(
            self._url(old_token),
            data=json.dumps({}), content_type='application/json')
        self.assertEqual(resp_old.status_code, 404)

        # Le nouveau token fonctionne.
        resp_new = self.client.post(
            self._url(new_token),
            data=json.dumps({}), content_type='application/json')
        self.assertEqual(resp_new.status_code, 202)

    def test_disabled_trigger_is_404(self):
        self.trigger.enabled = False
        self.trigger.save(update_fields=['enabled'])
        resp = self.client.post(
            self._url(self.trigger.token),
            data=json.dumps({}), content_type='application/json')
        self.assertEqual(resp.status_code, 404)

    def test_hmac_signature_required_when_configured(self):
        self.trigger.hmac_secret = 'super-secret'
        self.trigger.save(update_fields=['hmac_secret'])
        resp = self.client.post(
            self._url(self.trigger.token),
            data=json.dumps({'x': 1}), content_type='application/json')
        self.assertEqual(resp.status_code, 401)

        import hmac as hmac_mod
        body = json.dumps({'x': 1}).encode('utf-8')
        sig = hmac_mod.new(
            b'super-secret', body, 'sha256').hexdigest()
        resp_ok = self.client.post(
            self._url(self.trigger.token), data=body,
            content_type='application/json',
            HTTP_X_SIGNATURE=sig)
        self.assertEqual(resp_ok.status_code, 202)

    def test_run_is_logged_in_automationrun(self):
        before = AutomationRun.objects.filter(company=self.co).count()
        self.client.post(
            self._url(self.trigger.token),
            data=json.dumps({'lead_id': 42}), content_type='application/json')
        after = AutomationRun.objects.filter(company=self.co).count()
        self.assertGreater(after, before)


# ─────────────────────────────────────────────────────────────────────────────
# YEVNT11 — Séparation des tâches (SOD) : demandeur ≠ approbateur.

class SodGuardTests(TestCase):
    def setUp(self):
        self.co = make_company('yevnt11-a', 'YEVNT11 A')
        self.responsable = make_user(
            self.co, 'yevnt11-resp', 'responsable')
        self.admin = make_user(self.co, 'yevnt11-admin', 'admin')
        self.employe = make_user(self.co, 'yevnt11-emp', 'normal')

    def test_automation_approval_self_approve_denied(self):
        rule = AutomationRule.objects.create(
            company=self.co, nom='Remise', requires_approval=True,
            trigger_type=TriggerType.LEAD_STAGE_CHANGE, trigger_config={},
            action_type=ActionType.SET_FIELD,
            action_config={'field': 'priorite', 'value': 'haute'})
        approval = AutomationApproval.objects.create(
            company=self.co, rule=rule, requested_by=self.responsable,
            status=AutomationApproval.Status.PENDING)
        api = auth(self.responsable)  # demandeur == approbateur
        resp = api.post(
            f'/api/django/automation/approvals/{approval.pk}/approve/',
            {}, format='json')
        self.assertEqual(resp.status_code, 403)
        approval.refresh_from_db()
        self.assertEqual(approval.status, AutomationApproval.Status.PENDING)

    def test_automation_approval_different_approver_allowed(self):
        rule = AutomationRule.objects.create(
            company=self.co, nom='Remise2', requires_approval=True,
            trigger_type=TriggerType.LEAD_STAGE_CHANGE, trigger_config={},
            action_type=ActionType.SET_FIELD,
            action_config={'field': 'priorite', 'value': 'haute'})
        approval = AutomationApproval.objects.create(
            company=self.co, rule=rule, requested_by=self.responsable,
            status=AutomationApproval.Status.PENDING)
        api = auth(self.admin)  # approbateur différent du demandeur
        resp = api.post(
            f'/api/django/automation/approvals/{approval.pk}/approve/',
            {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        approval.refresh_from_db()
        self.assertEqual(approval.status, AutomationApproval.Status.APPROVED)

    def test_approval_request_self_approve_denied(self):
        req_type = ApprovalRequestType.objects.create(
            company=self.co, nom='Note de frais', enabled=True)
        req = ApprovalRequest.objects.create(
            company=self.co, request_type=req_type,
            demandeur=self.admin, payload={})
        api = auth(self.admin)  # demandeur == approbateur, MÊME s'il est admin
        # L5 (H7) — un admin sans rôle fin est Directeur : sur SA demande, il
        # doit l'accord écrit, ici comme dans la boîte d'approbations.
        url = f'/api/django/automation/approval-requests/{req.pk}/approve/'
        self.assertEqual(api.post(url, {}, format='json').status_code, 409)
        resp = api.post(
            url, {'motif_passe_outre': 'Urgence'}, format='json',
            headers={'X-Taqinor-Passe-Outre': 'directeur'})
        # L'admin PEUT (override) mais l'action est journalisée distinctement.
        self.assertEqual(resp.status_code, 200, resp.data)
        from apps.audit.models import AuditLog
        self.assertTrue(AuditLog.objects.filter(
            company=self.co, action=AuditLog.Action.SECURITY_ALERT,
            detail__icontains='override').exists())

    def test_approval_request_non_admin_self_approve_denied_no_override(self):
        req_type = ApprovalRequestType.objects.create(
            company=self.co, nom='Note de frais', enabled=True,
            palier_approbateur='responsable')
        req = ApprovalRequest.objects.create(
            company=self.co, request_type=req_type,
            demandeur=self.responsable, payload={})
        api = auth(self.responsable)  # non-admin, demandeur == approbateur
        resp = api.post(
            f'/api/django/automation/approval-requests/{req.pk}/approve/',
            {}, format='json')
        self.assertEqual(resp.status_code, 403)
        req.refresh_from_db()
        self.assertEqual(req.status, ApprovalRequest.Status.PENDING)

    def test_approval_request_different_approver_allowed(self):
        req_type = ApprovalRequestType.objects.create(
            company=self.co, nom='Note de frais', enabled=True)
        req = ApprovalRequest.objects.create(
            company=self.co, request_type=req_type,
            demandeur=self.employe, payload={})
        api = auth(self.admin)
        resp = api.post(
            f'/api/django/automation/approval-requests/{req.pk}/approve/',
            {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        req.refresh_from_db()
        self.assertEqual(req.status, ApprovalRequest.Status.APPROVED)

    def test_sod_blocked_writes_audit_trail(self):
        from apps.audit.models import AuditLog
        req_type = ApprovalRequestType.objects.create(
            company=self.co, nom='Note de frais', enabled=True,
            palier_approbateur='responsable')
        req = ApprovalRequest.objects.create(
            company=self.co, request_type=req_type,
            demandeur=self.responsable, payload={})
        api = auth(self.responsable)
        api.post(
            f'/api/django/automation/approval-requests/{req.pk}/approve/',
            {}, format='json')
        self.assertTrue(AuditLog.objects.filter(
            company=self.co, action=AuditLog.Action.SECURITY_ALERT,
            detail__icontains='SOD').exists())


# ─────────────────────────────────────────────────────────────────────────────
# ZCTR7 — Options de catégorie d'approbation (min approbations / PJ
# obligatoire / champs requis granulaires).

class ZCtr7CategoryOptionsTests(TestCase):
    def setUp(self):
        self.co = make_company('zctr7-a', 'ZCTR7 A')
        self.employe = make_user(self.co, 'zctr7-emp', 'normal')
        self.admin1 = make_user(self.co, 'zctr7-admin1', 'admin')
        self.admin2 = make_user(self.co, 'zctr7-admin2', 'admin')

    def test_default_behaviour_unchanged_min_1_no_pj(self):
        """Rétrocompat : min=1, PJ non obligatoire, config vide = XKB2."""
        req_type = ApprovalRequestType.objects.create(
            company=self.co, nom='Note de frais', enabled=True)
        self.assertEqual(req_type.min_approbations, 1)
        self.assertFalse(req_type.piece_jointe_obligatoire)
        self.assertEqual(req_type.champs_config, {})

        req = ApprovalRequest.objects.create(
            company=self.co, request_type=req_type,
            demandeur=self.employe, payload={})
        api = auth(self.admin1)
        resp = api.post(
            f'/api/django/automation/approval-requests/{req.pk}/approve/',
            {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        req.refresh_from_db()
        self.assertEqual(req.status, ApprovalRequest.Status.APPROVED)

    def test_min_2_requires_two_distinct_approvers(self):
        req_type = ApprovalRequestType.objects.create(
            company=self.co, nom='Achat > 5000 MAD', enabled=True,
            min_approbations=2)
        req = ApprovalRequest.objects.create(
            company=self.co, request_type=req_type,
            demandeur=self.employe, payload={})

        api1 = auth(self.admin1)
        resp1 = api1.post(
            f'/api/django/automation/approval-requests/{req.pk}/approve/',
            {}, format='json')
        self.assertEqual(resp1.status_code, 200, resp1.data)
        req.refresh_from_db()
        # Une seule approbation favorable : toujours PENDING (seuil non atteint).
        self.assertEqual(req.status, ApprovalRequest.Status.PENDING)
        self.assertEqual(
            ApprovalDecision.objects.filter(
                request=req,
                decision=ApprovalDecision.Decision.APPROVE).count(), 1)

        api2 = auth(self.admin2)
        resp2 = api2.post(
            f'/api/django/automation/approval-requests/{req.pk}/approve/',
            {}, format='json')
        self.assertEqual(resp2.status_code, 200, resp2.data)
        req.refresh_from_db()
        self.assertEqual(req.status, ApprovalRequest.Status.APPROVED)

    def test_same_approver_cannot_decide_twice(self):
        req_type = ApprovalRequestType.objects.create(
            company=self.co, nom='Achat', enabled=True, min_approbations=2)
        req = ApprovalRequest.objects.create(
            company=self.co, request_type=req_type,
            demandeur=self.employe, payload={})
        api1 = auth(self.admin1)
        api1.post(
            f'/api/django/automation/approval-requests/{req.pk}/approve/',
            {}, format='json')
        resp_again = api1.post(
            f'/api/django/automation/approval-requests/{req.pk}/approve/',
            {}, format='json')
        self.assertEqual(resp_again.status_code, 400)

    def test_mandatory_attachment_blocks_submission_without_file(self):
        req_type = ApprovalRequestType.objects.create(
            company=self.co, nom='Note de frais avec justif', enabled=True,
            piece_jointe_obligatoire=True)
        api = auth(self.employe)
        resp = api.post('/api/django/automation/approval-requests/', {
            'request_type': req_type.pk, 'payload': {},
        }, format='json')
        self.assertEqual(resp.status_code, 400)
        self.assertEqual(ApprovalRequest.objects.count(), 0)

    def test_mandatory_attachment_allows_submission_with_file(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        req_type = ApprovalRequestType.objects.create(
            company=self.co, nom='Note de frais avec justif', enabled=True,
            piece_jointe_obligatoire=True)
        pdf_bytes = b'%PDF-1.4\n%mock pdf content\n'
        upload = SimpleUploadedFile(
            'justif.pdf', pdf_bytes, content_type='application/pdf')
        api = auth(self.employe)
        resp = api.post('/api/django/automation/approval-requests/', {
            'request_type': req_type.pk, 'file': upload,
        }, format='multipart')
        self.assertEqual(resp.status_code, 201, resp.data)

    def test_fichier_et_champs_ensemble(self):
        """L5 (H6) — l'écran envoie les champs en texte JSON à côté du
        fichier ; un fichier refusé ne laisse aucune demande derrière lui."""
        from unittest.mock import patch

        from django.core.files.uploadedfile import SimpleUploadedFile
        req_type = ApprovalRequestType.objects.create(
            company=self.co, nom='Note de frais', enabled=True,
            champs_requis=['montant'], piece_jointe_obligatoire=True)

        def envoyer(payload, rendu):
            with patch('apps.records.storage.store_attachment',
                       return_value=rendu):
                return auth(self.employe).post(
                    '/api/django/automation/approval-requests/', {
                        'request_type': req_type.pk, 'payload': payload,
                        'file': SimpleUploadedFile('r.pdf', b'%PDF-1.4')},
                    format='multipart')

        refuse = envoyer('{"montant": "250"}', (None, 'Fichier refusé.'))
        self.assertEqual(refuse.status_code, 400, refuse.data)
        self.assertEqual(ApprovalRequest.objects.count(), 0)
        for illisible in ('[1]', 'x'):
            self.assertEqual(envoyer(illisible, ({}, None)).status_code, 400)
        envoye = envoyer('{"montant": "250"}', ({
            'file_key': 'l5/r', 'filename': 'r.pdf', 'size': 8,
            'mime': 'application/pdf'}, None))
        self.assertEqual(envoye.status_code, 201, envoye.data)
        self.assertEqual(
            ApprovalRequest.objects.get().payload, {'montant': '250'})

    def test_champs_config_required_field_rejected_when_empty(self):
        req_type = ApprovalRequestType.objects.create(
            company=self.co, nom='Déplacement', enabled=True,
            champs_config={'montant': 'requis', 'reference': 'optionnel'})
        api = auth(self.employe)
        resp = api.post('/api/django/automation/approval-requests/', {
            'request_type': req_type.pk,
            'payload': {'reference': 'REF-1'},
        }, format='json')
        self.assertEqual(resp.status_code, 400)

    def test_champs_config_required_field_accepted_when_filled(self):
        req_type = ApprovalRequestType.objects.create(
            company=self.co, nom='Déplacement', enabled=True,
            champs_config={'montant': 'requis'})
        api = auth(self.employe)
        resp = api.post('/api/django/automation/approval-requests/', {
            'request_type': req_type.pk,
            'payload': {'montant': '250'},
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)


# ─────────────────────────────────────────────────────────────────────────────
# ZCTR8 — Demander un complément d'information + approbateurs
# séquentiels/parallèles.

class ZCtr8InfoRequestedTests(TestCase):
    def setUp(self):
        self.co = make_company('zctr8-a', 'ZCTR8 A')
        self.employe = make_user(self.co, 'zctr8-emp', 'normal')
        self.admin = make_user(self.co, 'zctr8-admin', 'admin')

    def test_demande_info_returns_to_submitter_not_rejected(self):
        req_type = ApprovalRequestType.objects.create(
            company=self.co, nom='Note de frais', enabled=True)
        req = ApprovalRequest.objects.create(
            company=self.co, request_type=req_type,
            demandeur=self.employe, payload={})
        api = auth(self.admin)
        resp = api.post(
            f'/api/django/automation/approval-requests/{req.pk}/demande-info/',
            {'motif': 'Merci de préciser le montant exact.'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        req.refresh_from_db()
        self.assertEqual(req.status, ApprovalRequest.Status.INFO_REQUESTED)
        self.assertIn('montant exact', req.decision_note)

    def test_demande_info_requires_motif(self):
        req_type = ApprovalRequestType.objects.create(
            company=self.co, nom='Note de frais', enabled=True)
        req = ApprovalRequest.objects.create(
            company=self.co, request_type=req_type,
            demandeur=self.employe, payload={})
        api = auth(self.admin)
        resp = api.post(
            f'/api/django/automation/approval-requests/{req.pk}/demande-info/',
            {'motif': '   '}, format='json')
        self.assertEqual(resp.status_code, 400)
        req.refresh_from_db()
        self.assertEqual(req.status, ApprovalRequest.Status.PENDING)

    def test_employee_cannot_request_info(self):
        req_type = ApprovalRequestType.objects.create(
            company=self.co, nom='Note de frais', enabled=True)
        req = ApprovalRequest.objects.create(
            company=self.co, request_type=req_type,
            demandeur=self.employe, payload={})
        other_employee = make_user(self.co, 'zctr8-emp2', 'normal')
        api = auth(other_employee)
        resp = api.post(
            f'/api/django/automation/approval-requests/{req.pk}/demande-info/',
            {'motif': 'x'}, format='json')
        self.assertEqual(resp.status_code, 403)

    def test_resubmit_reopens_cycle(self):
        req_type = ApprovalRequestType.objects.create(
            company=self.co, nom='Note de frais', enabled=True,
            champs_requis=['montant'])
        req = ApprovalRequest.objects.create(
            company=self.co, request_type=req_type,
            demandeur=self.employe, payload={'montant': '100'},
            status=ApprovalRequest.Status.INFO_REQUESTED,
            decision_note='Précisez le montant.')
        api = auth(self.employe)
        resp = api.post(
            f'/api/django/automation/approval-requests/{req.pk}/resoumettre/',
            {'payload': {'montant': '500'}}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        req.refresh_from_db()
        self.assertEqual(req.status, ApprovalRequest.Status.PENDING)
        self.assertEqual(req.payload['montant'], '500')
        # Celui qui attendait la réponse apprend qu'elle est là.
        from apps.notifications.models import Notification
        self.assertTrue(Notification.objects.filter(
            recipient=self.admin, title__startswith='Demande complétée').exists())
        self.assertFalse(Notification.objects.filter(
            recipient=self.employe, title__startswith='Demande complétée').exists())

    def test_resubmit_by_someone_else_denied(self):
        req_type = ApprovalRequestType.objects.create(
            company=self.co, nom='Note de frais', enabled=True)
        req = ApprovalRequest.objects.create(
            company=self.co, request_type=req_type,
            demandeur=self.employe, payload={},
            status=ApprovalRequest.Status.INFO_REQUESTED)
        api = auth(self.admin)
        resp = api.post(
            f'/api/django/automation/approval-requests/{req.pk}/resoumettre/',
            {}, format='json')
        self.assertEqual(resp.status_code, 400)

    def test_sequential_mode_default_is_parallele(self):
        req_type = ApprovalRequestType.objects.create(
            company=self.co, nom='Achat', enabled=True)
        self.assertEqual(
            req_type.sequence_approbateurs,
            ApprovalRequestType.SequenceApprobateurs.PARALLELE)

    def test_sequential_mode_does_not_change_parallel_behaviour(self):
        """Rétrocompat : mode parallèle (défaut) = comportement XKB1/XKB2 :
        une décision suffit pour clore (min_approbations=1 par défaut)."""
        req_type = ApprovalRequestType.objects.create(
            company=self.co, nom='Achat', enabled=True,
            sequence_approbateurs=(
                ApprovalRequestType.SequenceApprobateurs.PARALLELE))
        req = ApprovalRequest.objects.create(
            company=self.co, request_type=req_type,
            demandeur=self.employe, payload={})
        api = auth(self.admin)
        resp = api.post(
            f'/api/django/automation/approval-requests/{req.pk}/approve/',
            {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        req.refresh_from_db()
        self.assertEqual(req.status, ApprovalRequest.Status.APPROVED)

    def test_sequential_mode_notifies_next_rank_after_favorable_decision(self):
        from apps.automation import services
        req_type = ApprovalRequestType.objects.create(
            company=self.co, nom='Achat', enabled=True, min_approbations=2,
            sequence_approbateurs=(
                ApprovalRequestType.SequenceApprobateurs.SEQUENTIEL))
        req = ApprovalRequest.objects.create(
            company=self.co, request_type=req_type,
            demandeur=self.employe, payload={})
        self.assertEqual(services.rank_of_next_approver(req), 1)
        api = auth(self.admin)
        resp = api.post(
            f'/api/django/automation/approval-requests/{req.pk}/approve/',
            {}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        req.refresh_from_db()
        # Une seule décision favorable sur seuil=2 : toujours PENDING, le
        # rang suivant (2) est désormais celui attendu.
        self.assertEqual(req.status, ApprovalRequest.Status.PENDING)
        self.assertEqual(services.rank_of_next_approver(req), 2)


# ── NTWFL3 — délégation de vacances étendue aux étapes BPM (core.workflow) ──

class Ntwfl3DelegantsActifsPourTests(TestCase):
    """``ApprovalDelegation.delegants_actifs_pour`` — étend XKB3 aux étapes
    ``core.WorkflowStepInstance`` SANS nouvelle table (réutilise ce modèle)."""

    def setUp(self):
        self.co = make_company('ntwfl3-a', 'NTWFL3 A')
        self.autre = make_company('ntwfl3-b', 'NTWFL3 B')
        self.delegant = make_user(self.co, 'ntwfl3-delegant', 'admin')
        self.suppleant = make_user(self.co, 'ntwfl3-suppleant', 'admin')

    def test_delegation_active_renvoie_le_delegant(self):
        now = timezone.now()
        ApprovalDelegation.objects.create(
            company=self.co, delegant=self.delegant,
            suppleant=self.suppleant,
            date_debut=now - timedelta(days=1),
            date_fin=now + timedelta(days=1))
        ids = ApprovalDelegation.delegants_actifs_pour(
            self.suppleant, self.co, at=now)
        self.assertEqual(ids, [self.delegant.id])

    def test_hors_plage_liste_vide(self):
        past = timezone.now() - timedelta(days=30)
        ApprovalDelegation.objects.create(
            company=self.co, delegant=self.delegant,
            suppleant=self.suppleant,
            date_debut=past - timedelta(days=5), date_fin=past)
        ids = ApprovalDelegation.delegants_actifs_pour(
            self.suppleant, self.co, at=timezone.now())
        self.assertEqual(ids, [])

    def test_isolation_tenant(self):
        now = timezone.now()
        ApprovalDelegation.objects.create(
            company=self.co, delegant=self.delegant,
            suppleant=self.suppleant,
            date_debut=now - timedelta(days=1),
            date_fin=now + timedelta(days=1))
        ids = ApprovalDelegation.delegants_actifs_pour(
            self.suppleant, self.autre, at=now)
        self.assertEqual(ids, [])


# ENF10 — création de webhook entrant : corps invalide => 400, jamais 500.
WEBHOOKS_ENTRANTS_URL = '/api/django/automation/incoming-webhooks/'


class WebhookCorpsInvalideTests(TestCase):
    def setUp(self):
        self.co, _ = Company.objects.get_or_create(
            slug='enf10-co', defaults={'nom': 'ENF10'})
        admin = get_user_model().objects.create_user(
            username='enf10-admin', password='x', company=self.co,
            role_legacy='admin')
        self.api = APIClient()
        self.api.force_authenticate(admin)

    def test_rule_objet_400(self):
        res = self.api.post(WEBHOOKS_ENTRANTS_URL, {'rule': {}}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_rule_absente_400(self):
        res = self.api.post(WEBHOOKS_ENTRANTS_URL, {}, format='json')
        self.assertEqual(res.status_code, 400)


class ConfigRegleNormaliseeTests(TestCase):
    """ENF11 (nocturne 23/10, ``POST automation/rules/`` 500) — config en
    objet, caractère nul et substituts isolés retirés avant le ``jsonb``."""

    def setUp(self):
        self.co = make_company('enf11-cfg', 'ENF11 cfg')
        self.api = auth(make_user(self.co, 'enf11-cfg-admin'))

    def _corps(self, **extra):
        return {'nom': 'Cfg', 'trigger_type': TriggerType.LEAD_STAGE_CHANGE,
                'action_type': ActionType.CREATE_ACTIVITY, **extra}

    def test_nul_dans_les_cles_et_valeurs_est_retire(self):
        res = self.api.post('/api/django/automation/rules/', self._corps(
            trigger_config={}, action_config={
                'a\x00b': {'': 1.5, 'k': ['x\x00']}}),
            format='json')
        self.assertEqual(res.status_code, 201, res.content)
        regle = AutomationRule.objects.get(pk=res.data['id'])
        self.assertEqual(regle.action_config, {
            'ab': {'': 1.5, 'k': ['x']}})

    def test_seuil_chaine_vide_400_nomme_null_accepte(self):
        """Le motif publié du seuil exclut ``""`` : 400 (plus de 201 hors
        schéma) ; ``null`` reste le « non renseigné »."""
        res = self.api.post('/api/django/automation/rules/', self._corps(
            approval_threshold=''), format='json')
        self.assertEqual(res.status_code, 400, res.content)
        self.assertIn('approval_threshold', res.json())
        res = self.api.post('/api/django/automation/rules/', self._corps(
            approval_threshold=None), format='json')
        self.assertEqual(res.status_code, 201, res.content)

    def test_seuil_nombre_json_accepte_et_publie(self):
        """api-fuzz : un seuil NOMBRE (``0``, ``12.5``) est accepté — l'écran
        l'envoie ainsi — et le schéma le publie (``anyOf`` chaîne | nombre) ;
        un booléen reste un 400 nommé."""
        from apps.automation.serializers import SeuilDecimal
        for valeur, attendu in ((0, '0.00'), (12.5, '12.50'), ('7', '7.00')):
            res = self.api.post('/api/django/automation/rules/', self._corps(
                approval_threshold=valeur), format='json')
            self.assertEqual(res.status_code, 201, (valeur, res.content))
            regle = AutomationRule.objects.get(pk=res.data['id'])
            self.assertEqual(str(regle.approval_threshold), attendu)
        res = self.api.post('/api/django/automation/rules/', self._corps(
            approval_threshold=True), format='json')
        self.assertEqual(res.status_code, 400, res.content)
        self.assertIn('approval_threshold', res.json())
        self.assertEqual(
            SeuilDecimal(max_digits=12, decimal_places=2).run_validation(0),
            __import__('decimal').Decimal('0.00'))

    def test_config_non_objet_400_nomme(self):
        for champ in ('action_config', 'trigger_config'):
            for valeur in ([1], 'texte', 5, None):
                with self.subTest(champ=champ, valeur=valeur):
                    res = self.api.post(
                        '/api/django/automation/rules/',
                        self._corps(**{champ: valeur}), format='json')
                    self.assertEqual(res.status_code, 400, res.content)
                    self.assertIn(champ, res.json())

    def test_substituts_isoles_retires(self):
        from apps.automation.serializers import ConfigRegleJSON
        champ = ConfigRegleJSON()
        self.assertEqual(
            champ.to_internal_value({'a\ud800b': ['\udc00x', {'k\udfff': 1}]}),
            {'ab': ['x', {'k': 1}]})
