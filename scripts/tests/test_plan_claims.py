"""ADCG85 — scripts/plan_claims.py : jamais un bail perdu en silence.

Nouveau fichier car : aucun module de test n'existait pour plan_claims.py.
Faux origin = dépôt nu local (`git init --bare`) ; un hook `pre-receive` qui
sort 1 simule un push refusé.

    python -m unittest scripts.tests.test_plan_claims -v
"""
import contextlib
import io
import os
import shutil
import subprocess
import sys
import tempfile
import json
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import plan_claims as pc  # noqa: E402 — après sys.path


def _git(cwd, *args):
    return subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True, check=True)


class ClaimTests(unittest.TestCase):
    def setUp(self):
        tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, tmp, ignore_errors=True)
        self.origin = tmp / "origin.git"
        _git(tmp, "init", "-q", "--bare", str(self.origin))
        self.travail = [tmp / "w1", tmp / "w2"]
        for w in self.travail:
            _git(tmp, "init", "-q", str(w))
            _git(w, "remote", "add", "origin", str(self.origin))
            _git(w, "config", "user.name", "test")
            _git(w, "config", "user.email", "test@example.invalid")
        avant = os.getcwd()
        self.addCleanup(os.chdir, avant)
        os.chdir(self.travail[0])

    def lancer(self, *args, travail=0):
        os.chdir(self.travail[travail])
        sortie = io.StringIO()
        with contextlib.redirect_stdout(sortie):
            rc = pc.main(list(args))
        return rc, sortie.getvalue()

    def baux(self):
        os.chdir(self.travail[0])
        return {s: d for s, (_sha, d) in pc.remote_claims().items()}

    def refuser_les_push(self):
        hook = self.origin / "hooks" / "pre-receive"
        hook.write_text("#!/bin/sh\nexit 1\n", encoding="utf-8", newline="\n")
        hook.chmod(0o755)

    def test_retour_arriere_garde_les_baux_deja_tenus(self):
        self.assertEqual(self.lancer("claim", "file:A", "--owner", "X/1")[0], 0)
        self.assertEqual(self.lancer("claim", "file:B", "--owner", "Y/2")[0], 0)
        rc, out = self.lancer("claim", "file:A", "file:C", "file:B", "--owner", "X/1")
        self.assertEqual(rc, 1, out)
        baux = self.baux()
        self.assertEqual(baux["file_A"]["owner"], "X/1")   # déjà tenu : gardé
        self.assertEqual(baux["file_B"]["owner"], "Y/2")
        self.assertNotIn("file_C", baux)                   # neuve : rendue

    def test_renew_refuse_sort_1(self):
        self.assertEqual(self.lancer("claim", "file:A", "--owner", "X/1")[0], 0)
        self.refuser_les_push()
        rc, out = self.lancer("renew", "file:A", "--owner", "X/1")
        self.assertEqual(rc, 1, out)
        self.assertIn("NON RENOUVELÉ file:A", out)

    def test_release_refuse_sort_1(self):
        self.assertEqual(self.lancer("claim", "file:A", "--owner", "X/1")[0], 0)
        self.refuser_les_push()
        rc, out = self.lancer("release", "file:A", "--owner", "X/1")
        self.assertEqual(rc, 1, out)
        self.assertIn("NON LIBÉRÉ file:A", out)
        self.assertIn("file_A", self.baux())

    def test_meme_owner_autre_session_refuse(self):
        """ADCG86 — même `--owner`, autre racine de travail = autre propriétaire."""
        self.assertEqual(self.lancer("claim", "file:A", "--owner", "P/dev-all")[0], 0)
        rc, out = self.lancer("claim", "file:A", "--owner", "P/dev-all", travail=1)
        self.assertEqual(rc, 1, out)
        self.assertIn("REFUSÉ file:A : tenu par P/dev-all (autre session)", out)
        self.assertEqual(self.lancer("renew", "file:A", "--owner", "P/dev-all", travail=1)[0], 1)
        self.assertEqual(self.lancer("renew", "file:A", "--owner", "P/dev-all")[0], 0)
        self.assertIn("session", self.baux()["file_A"])

    def test_bail_ancien_format_sans_session_lu_par_owner(self):
        msg = '{"key": "file:A", "owner": "P/dev-all", "branch": "", "ts": %d}' % int(pc.time.time())
        sha = _git(self.travail[0], "commit-tree", pc.EMPTY_TREE, "-m", msg).stdout.strip()
        _git(self.travail[0], "push", "-q", "origin", f"{sha}:{pc.NS}file_A")
        self.assertEqual(self.lancer("renew", "file:A", "--owner", "P/dev-all", travail=1)[0], 0)

    def test_bail_porte_un_message_json(self):
        self.lancer("claim", "app:crm", "--owner", "X/1", "--branch", "dev-all")
        self.assertEqual(self.baux()["app_crm"]["branch"], "dev-all")


# --- Autres outils des runs de plan : crochet de routage des agents, registre des verdicts ---
import garde_agents as garde  # noqa: E402 — après sys.path
import registre_verdicts as registre  # noqa: E402 — après sys.path


def _appel_agent(type_agent, modele=None, prompt='fais la lane'):
    entree = {'subagent_type': type_agent, 'prompt': prompt}
    if modele:
        entree['model'] = modele
    return {'tool_name': 'Agent', 'tool_input': entree}


def _appel_bash(commande, dans_agent=True, **plus):
    evenement = {'tool_name': 'Bash', 'tool_input': {'command': commande, **plus}}
    if dans_agent:
        evenement['agent_id'] = 'a1'
    return evenement


class RoutageDesModeles(unittest.TestCase):
    def test_lane_sur_opus_refusee(self):
        self.assertIn('Sonnet', garde.decision(_appel_agent('lane-legere', 'opus')))

    def test_lane_sur_fable_refusee(self):
        self.assertIsNotNone(garde.decision(_appel_agent('lane-legere', 'claude-fable-5-2')))

    def test_tri_sur_opus_refuse(self):
        self.assertIsNotNone(garde.decision(_appel_agent('trieur-leger', 'opus')))

    def test_lane_sur_sonnet_ou_sans_modele_passe(self):
        self.assertIsNone(garde.decision(_appel_agent('lane-legere', 'sonnet')))
        self.assertIsNone(garde.decision(_appel_agent('lane-legere')))

    def test_raison_ecrite_laisse_passer(self):
        prompt = 'MODEL-REASON: moteur de devis, règle 4\nfais la lane'
        self.assertIsNone(garde.decision(_appel_agent('lane-legere', 'opus', prompt)))

    def test_marque_sans_raison_ne_suffit_pas(self):
        self.assertIsNotNone(garde.decision(_appel_agent('lane-legere', 'opus', 'MODEL-REASON:   ')))

    def test_verificateur_et_relecteur_sur_opus_passent(self):
        self.assertIsNone(garde.decision(_appel_agent('verificateur-leger', 'opus')))
        self.assertIsNone(garde.decision(_appel_agent('relecteur-leger', 'opus')))

    def test_ancien_nom_de_l_outil(self):
        evenement = _appel_agent('lane-legere', 'opus')
        evenement['tool_name'] = 'Task'
        self.assertIsNotNone(garde.decision(evenement))


class AttentesDesSousAgents(unittest.TestCase):
    def test_boucle_d_attente_longue_refusee(self):
        commande = "timeout 590 bash -c 'until [ -f /opt/tq/DB_READY ]; do sleep 5; done'"
        self.assertIn('590', garde.decision(_appel_bash(commande)))

    def test_boucle_d_attente_courte_passe(self):
        commande = "timeout 240 bash -c 'until [ -f /opt/tq/DB_READY ]; do sleep 5; done'"
        self.assertIsNone(garde.decision(_appel_bash(commande)))

    def test_sleep_long_refuse_et_minutes_comprises(self):
        self.assertIsNotNone(garde.decision(_appel_bash('sleep 600; tail -5 log.txt')))
        self.assertIsNotNone(garde.decision(_appel_bash('sleep 10m')))
        self.assertIsNone(garde.decision(_appel_bash('sleep 30 && tail -5 log.txt')))

    def test_vraie_commande_longue_jamais_refusee(self):
        self.assertIsNone(garde.decision(_appel_bash('timeout 900 python manage.py test apps.ventes')))

    def test_arriere_plan_passe(self):
        self.assertIsNone(garde.decision(_appel_bash('sleep 600', run_in_background=True)))

    def test_orchestrateur_non_concerne(self):
        self.assertIsNone(garde.decision(_appel_bash('sleep 600', dans_agent=False)))

    def test_boucle_sans_timeout_passe(self):
        self.assertIsNone(garde.decision(_appel_bash('until curl -s localhost; do sleep 5; done')))


class SortieDuCrochet(unittest.TestCase):
    def _lancer(self, texte):
        sortie = io.StringIO()
        with mock.patch('sys.stdin', io.StringIO(texte)), mock.patch('sys.stdout', sortie):
            code = garde.main()
        return code, sortie.getvalue()

    def test_refus_au_format_documente(self):
        code, texte = self._lancer(json.dumps(_appel_agent('lane-legere', 'opus')))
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
        with open(ROOT / '.claude/settings.json', encoding='utf-8') as flux:
            crochets = json.load(flux)['hooks']['PreToolUse']
        self.assertEqual([c['matcher'] for c in crochets], ['Agent|Task|Bash'])
        self.assertIn('scripts/garde_agents.py', crochets[0]['hooks'][0]['command'])


class RaisonAJuger(unittest.TestCase):
    def test_jamais_jugee(self):
        self.assertEqual(registre.raison_a_juger(None), 'jamais jugée')

    def test_verdict_negatif_reutilise_si_code_inchange(self):
        entree = {'verdict': 'D', 'sha': 'abc', 'fichiers': ['a.py']}
        self.assertIsNone(registre.raison_a_juger(entree, changes=lambda sha, f: []))

    def test_code_change_rejuge(self):
        entree = {'verdict': 'D', 'sha': 'abc', 'fichiers': ['a.py', 'b.py']}
        raison = registre.raison_a_juger(entree, changes=lambda sha, f: ['b.py'])
        self.assertIn('b.py', raison)

    def test_verdict_positif_jamais_reutilise(self):
        entree = {'verdict': 'A', 'sha': 'abc', 'fichiers': ['a.py']}
        self.assertIn('preuve stricte', registre.raison_a_juger(entree, changes=lambda s, f: []))

    def test_sans_fichier_ou_commit_inconnu_rejuge(self):
        self.assertIsNotNone(registre.raison_a_juger({'verdict': 'C', 'sha': 'abc'}))
        entree = {'verdict': 'C', 'sha': 'abc', 'fichiers': ['a.py']}
        self.assertIn('inconnu', registre.raison_a_juger(entree, changes=lambda s, f: None))


class BoutEnBoutSurUnVraiDepot(unittest.TestCase):
    def setUp(self):
        self.dossier = tempfile.TemporaryDirectory()
        self.addCleanup(self.dossier.cleanup)
        self.addCleanup(os.chdir, os.getcwd())
        os.chdir(self.dossier.name)
        self._git('init', '-q')
        self._ecrire('a.py', 'x = 1\n')
        self._ecrire('b.py', 'y = 1\n')
        self._commit('depart')

    def _git(self, *args):
        subprocess.run(('git', '-c', 'user.name=t', '-c', 'user.email=t@t', '-c',
                        'commit.gpgsign=false') + args, check=True, capture_output=True)

    def _ecrire(self, nom, texte):
        with open(nom, 'w', encoding='utf-8') as flux:
            flux.write(texte)

    def _commit(self, message):
        self._git('add', '-A')
        self._git('commit', '-q', '-m', message)

    def _a_juger(self, *ids):
        sortie = io.StringIO()
        with contextlib.redirect_stdout(sortie):
            self.assertEqual(registre.main(['r.jsonl', 'a-juger', *ids]), 0)
        return [ligne.split('\t')[0] for ligne in sortie.getvalue().splitlines()]

    def test_cycle_noter_puis_a_juger(self):
        self.assertEqual(self._a_juger('T1', 'T2'), ['T1', 'T2'])
        registre.main(['r.jsonl', 'noter', 'T1', 'D', '--fichiers', 'a.py', '--preuve', 'p.md'])
        registre.main(['r.jsonl', 'noter', 'T2', 'C', '--fichiers', 'b.py'])
        self.assertEqual(self._a_juger('T1', 'T2'), [])
        self._ecrire('b.py', 'y = 2\n')
        self._commit('corrige b')
        self.assertEqual(self._a_juger('T1', 'T2'), ['T2'])
        registre.main(['r.jsonl', 'noter', 'T2', 'A', '--fichiers', 'b.py'])
        self.assertEqual(self._a_juger('T1', 'T2'), ['T2'])

    def test_ligne_illisible_ignoree(self):
        self._ecrire('r.jsonl', 'pas du json\n{"sans": "id"}\n')
        self.assertEqual(registre.lire('r.jsonl'), {})



class PoidsDuDemarrageDeSession(unittest.TestCase):
    """Ce que TOUTE session charge au démarrage ne regrossit pas (audit du coût, 23/12/2026)."""

    PLAFOND_CLAUDE_MD = 32_000   # octets ; 67 341 avant le déplacement vers le skill plan-run
    PLAFOND_LIGNE_INDEX = 300    # caractères par entrée de l'index de mémoire

    def test_claude_md_reste_sous_son_plafond(self):
        taille = (ROOT / 'CLAUDE.md').stat().st_size
        self.assertLessEqual(
            taille, self.PLAFOND_CLAUDE_MD,
            "CLAUDE.md est chargé par chaque session : une procédure va dans un skill "
            "(.claude/skills/), pas ici.")

    def test_la_procedure_des_plans_est_dans_le_skill(self):
        dossier = ROOT / '.claude/skills/plan-run'
        self.assertIn('### How a plan run works', (dossier / 'run.md').read_text(encoding='utf-8'))
        self.assertIn('### "clean the plans"', (dossier / 'commandes.md').read_text(encoding='utf-8'))
        self.assertIn('plan-run', (ROOT / 'CLAUDE.md').read_text(encoding='utf-8'))

    def test_index_de_memoire_une_ligne_courte_par_entree(self):
        index = (ROOT / 'docs/claude-memory/MEMORY.md').read_text(encoding='utf-8')
        longues = [ligne[:60] for ligne in index.splitlines()
                   if ligne.startswith('- [') and len(ligne) > self.PLAFOND_LIGNE_INDEX]
        self.assertEqual(longues, [], "Le détail va dans le fichier du sujet, pas dans l'index.")


if __name__ == "__main__":
    unittest.main()
