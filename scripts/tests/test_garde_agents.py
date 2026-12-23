"""Tests du crochet PreToolUse `scripts/garde_agents.py` (pilote d'économie de tokens L5)."""
import io
import json
import unittest
from unittest import mock

from scripts import garde_agents as garde


def agent(type_agent, modele=None, prompt='fais la lane'):
    entree = {'subagent_type': type_agent, 'prompt': prompt}
    if modele:
        entree['model'] = modele
    return {'tool_name': 'Agent', 'tool_input': entree}


def bash(commande, dans_agent=True, **plus):
    evenement = {'tool_name': 'Bash', 'tool_input': {'command': commande, **plus}}
    if dans_agent:
        evenement['agent_id'] = 'a1'
    return evenement


class RoutageDesModeles(unittest.TestCase):
    def test_lane_sur_opus_refusee(self):
        self.assertIn('Sonnet', garde.decision(agent('lane-legere', 'opus')))

    def test_lane_sur_fable_refusee(self):
        self.assertIsNotNone(garde.decision(agent('lane-legere', 'claude-fable-5-2')))

    def test_tri_sur_opus_refuse(self):
        self.assertIsNotNone(garde.decision(agent('trieur-leger', 'opus')))

    def test_lane_sur_sonnet_ou_sans_modele_passe(self):
        self.assertIsNone(garde.decision(agent('lane-legere', 'sonnet')))
        self.assertIsNone(garde.decision(agent('lane-legere')))

    def test_raison_ecrite_laisse_passer(self):
        prompt = 'MODEL-REASON: moteur de devis, règle 4\nfais la lane'
        self.assertIsNone(garde.decision(agent('lane-legere', 'opus', prompt)))

    def test_marque_sans_raison_ne_suffit_pas(self):
        self.assertIsNotNone(garde.decision(agent('lane-legere', 'opus', 'MODEL-REASON:   ')))

    def test_verificateur_et_relecteur_sur_opus_passent(self):
        self.assertIsNone(garde.decision(agent('verificateur-leger', 'opus')))
        self.assertIsNone(garde.decision(agent('relecteur-leger', 'opus')))

    def test_ancien_nom_de_l_outil(self):
        evenement = agent('lane-legere', 'opus')
        evenement['tool_name'] = 'Task'
        self.assertIsNotNone(garde.decision(evenement))


class AttentesDesSousAgents(unittest.TestCase):
    def test_boucle_d_attente_longue_refusee(self):
        commande = "timeout 590 bash -c 'until [ -f /opt/tq/DB_READY ]; do sleep 5; done'"
        self.assertIn('590', garde.decision(bash(commande)))

    def test_boucle_d_attente_courte_passe(self):
        commande = "timeout 240 bash -c 'until [ -f /opt/tq/DB_READY ]; do sleep 5; done'"
        self.assertIsNone(garde.decision(bash(commande)))

    def test_sleep_long_refuse_et_minutes_comprises(self):
        self.assertIsNotNone(garde.decision(bash('sleep 600; tail -5 log.txt')))
        self.assertIsNotNone(garde.decision(bash('sleep 10m')))
        self.assertIsNone(garde.decision(bash('sleep 30 && tail -5 log.txt')))

    def test_vraie_commande_longue_jamais_refusee(self):
        self.assertIsNone(garde.decision(bash('timeout 900 python manage.py test apps.ventes')))

    def test_arriere_plan_passe(self):
        self.assertIsNone(garde.decision(bash('sleep 600', run_in_background=True)))

    def test_orchestrateur_non_concerne(self):
        self.assertIsNone(garde.decision(bash('sleep 600', dans_agent=False)))

    def test_boucle_sans_timeout_passe(self):
        self.assertIsNone(garde.decision(bash('until curl -s localhost; do sleep 5; done')))


class SortieDuCrochet(unittest.TestCase):
    def _lancer(self, texte):
        sortie = io.StringIO()
        with mock.patch('sys.stdin', io.StringIO(texte)), mock.patch('sys.stdout', sortie):
            code = garde.main()
        return code, sortie.getvalue()

    def test_refus_au_format_documente(self):
        code, texte = self._lancer(json.dumps(agent('lane-legere', 'opus')))
        self.assertEqual(code, 0)
        reponse = json.loads(texte)['hookSpecificOutput']
        self.assertEqual(reponse['hookEventName'], 'PreToolUse')
        self.assertEqual(reponse['permissionDecision'], 'deny')
        self.assertTrue(reponse['permissionDecisionReason'])

    def test_entree_illisible_ou_inattendue_laisse_passer(self):
        for texte in ('', 'pas du json', '[]', '{"tool_name": "Bash", "tool_input": null}',
                      '{"tool_name": "Read", "tool_input": {"file_path": "x"}}'):
            self.assertEqual(self._lancer(texte), (0, ''), texte)

    def test_reglage_du_depot_branche_le_crochet(self):
        with open('.claude/settings.json', encoding='utf-8') as flux:
            crochets = json.load(flux)['hooks']['PreToolUse']
        self.assertEqual([c['matcher'] for c in crochets], ['Agent|Task|Bash'])
        self.assertIn('scripts/garde_agents.py', crochets[0]['hooks'][0]['command'])


if __name__ == '__main__':
    unittest.main()
