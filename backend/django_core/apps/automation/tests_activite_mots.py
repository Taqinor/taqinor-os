"""La note d'activité remplace les ``{mot}`` comme les autres messages, et un
texte qui n'en est pas un est refusé à l'enregistrement."""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.automation import actions, simulation
from apps.automation.models import (
    ActionType, AutomationRule, AutomationRun, TriggerType,
)
from apps.crm.models import Lead, LeadActivity
from authentication.models import Company

RULES = '/api/django/automation/rules/'
IMPORT = '/api/django/parametres/config-import/'


class ActiviteMotsTests(TestCase):
    def setUp(self):
        self.co, _ = Company.objects.get_or_create(
            slug='act-mots-co', defaults={'nom': 'Act Mots'})
        self.admin = get_user_model().objects.create_user(
            username='act-mots-admin', password='x', company=self.co,
            role_legacy='admin')
        self.api = APIClient()
        self.api.force_authenticate(self.admin)
        self.lead = Lead.objects.create(
            company=self.co, nom='Bennani', prenom='Sara', stage='NEW')

    def _jouer(self, body):
        rule = AutomationRule.objects.create(
            company=self.co, nom='Note', enabled=True,
            trigger_type=TriggerType.LEAD_STAGE_CHANGE,
            action_type=ActionType.CREATE_ACTIVITY,
            action_config={'body': body})
        statut, message = actions._create_activity(
            rule, self.lead, self.co, {}, self.admin)
        return rule, statut, message

    def _notes(self):
        return list(LeadActivity.objects.filter(
            lead=self.lead, kind=LeadActivity.Kind.NOTE,
        ).values_list('body', flat=True))

    def test_les_mots_sont_remplaces(self):
        _, statut, _ = self._jouer('Appeler {client_nom}')
        self.assertEqual(statut, AutomationRun.Status.SUCCESS)
        self.assertEqual(self._notes(), ['Appeler Sara Bennani'])

    def test_un_mot_inconnu_ne_perd_pas_la_note(self):
        rule, statut, message = self._jouer('{client_nom} : voir {nom} }')
        self.assertEqual(statut, AutomationRun.Status.SUCCESS)
        attendu = 'Sara Bennani : voir {nom} }'
        self.assertEqual(self._notes(), [attendu])
        rule, statut, message = self._jouer('Voir {nom}')
        self.assertIn('{nom}', message)
        effet = simulation.simuler_regle(rule, self.lead, self.co)[0]
        self.assertEqual(effet['statut_prevu'], 'success')
        self.assertEqual(effet['corps'], 'Voir {nom}')
        self.assertIn('{nom}', effet['effet'])

    def test_sans_texte_l_essai_annonce_la_note_ecrite(self):
        rule, _, _ = self._jouer('')
        effet = simulation.simuler_regle(rule, self.lead, self.co)[0]
        self.assertEqual([effet['corps']], self._notes())

    def test_texte_qui_n_en_est_pas_un(self):
        base = {'trigger_type': TriggerType.LEAD_STAGE_CHANGE,
                'action_type': ActionType.CREATE_ACTIVITY}
        for corps in (5, 0, True, ['a'], {'a': 'b'}):
            for cfg in ({'body': corps}, {'sous_actions': [
                    {'action_type': 'create_activity',
                     'action_config': {'body': corps}}]}):
                with self.subTest(cfg=cfg):
                    res = self.api.post(RULES, {
                        **base, 'nom': 'Refus', 'action_config': cfg},
                        format='json')
                    self.assertIn(res.status_code, (400, 409), res.data)
                    self.assertIn('doit être un texte', str(res.data))
        res = self.api.post(IMPORT, {'automation_rules': [
            {**base, 'nom': 'Importée', 'action_config': {'body': 5}}]},
            format='json')
        self.assertIn('doit être un texte', str(res.data))
        self.assertFalse(AutomationRule.objects.filter(company=self.co).exists())
