"""ADCG73 — scénarios Locust (`load/locustfile.py`) : aucune requête vouée au 4xx.

Faux client HTTP (aucun serveur, Locust non requis : le fichier porte ses shims).
    python -m unittest scripts.tests.test_locustfile -v
"""
from __future__ import annotations

import importlib.util
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def _module():
    spec = importlib.util.spec_from_file_location("locustfile_adcg73", ROOT / "load" / "locustfile.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class _Reponse:
    def __init__(self, status_code=200, corps=None):
        self.status_code = status_code
        self._corps = corps or {}

    def json(self):
        return self._corps


class _FauxClient:
    def __init__(self, count):
        self.count = count
        self.appels = []

    def get(self, url, name=None):
        self.appels.append(("GET", url, None))
        if "/stock/produits/" in url:  # ADCG117 — catalogue semé : deux produits
            return _Reponse(200, {"count": 2, "results": [{"id": 11}, {"id": 12}]})
        return _Reponse(200, {"count": self.count, "results": []})

    def post(self, url, json=None, name=None):
        self.appels.append(("POST", url, json))
        return _Reponse(201, {"id": 7})


class ScenarioTests(unittest.TestCase):
    def setUp(self):
        self.mod = _module()

    def _utilisateur(self, count):
        user = self.mod.ErpUser.__new__(self.mod.ErpUser)  # sans environnement Locust
        user.client = _FauxClient(count)
        return user

    def test_page_tiree_dans_les_bornes_du_compte(self):
        user = self._utilisateur(60)  # 60 leads, pages de 50 => {1, 2}
        for _ in range(200):
            user.liste_leads()
        pages = {int(url.rsplit("page=", 1)[1]) for _, url, _ in user.client.appels}
        self.assertEqual(pages, {1, 2})

    def test_base_vide_reste_sur_la_page_1(self):
        user = self._utilisateur(0)
        for _ in range(20):
            user.liste_leads()
        self.assertEqual({url for _, url, _ in user.client.appels}, {"/api/django/crm/leads/?page=1"})

    def test_client_cree_avec_un_email_unique_puis_devis_sur_ce_client(self):
        user = self._utilisateur(0)
        user.on_start()
        creation = [c for c in user.client.appels if c[1] == "/api/django/crm/clients/"]
        self.assertEqual(len(creation), 1)
        self.assertTrue(creation[0][2]["email"].endswith("@taqinor.local"))
        user.creation_devis()
        self.assertEqual(user.client.appels[-1][2]["client"], 7)

    def test_sans_client_aucun_devis_voue_au_400(self):
        user = self._utilisateur(0)
        user.client_id = None
        user.creation_devis()
        self.assertEqual(user.client.appels, [])

    def test_proposal_rend_le_devis_rendable_du_scenario(self):
        # ADCG117 — le devis VIDE de `creation_devis` vaut 409 nommé sur /proposal (voulu) :
        # le scénario rend le devis chiffré (onduleur + panneaux) qu'il a lui-même créé.
        user = self._utilisateur(0)
        user.on_start()
        lignes = [c[2] for c in user.client.appels if c[1] == "/api/django/ventes/devis-lignes/"]
        self.assertEqual([ligne["designation"] for ligne in lignes], ["Onduleur réseau 5 kW", "Panneau 550 Wc"])
        self.assertTrue(all(ligne["devis"] == 7 and ligne["quantite"] and ligne["prix_unitaire"] for ligne in lignes))
        # Une ligne produit sans `produit` vaut 400 (LigneDevisSerializer.validate) : chaque ligne en porte un.
        self.assertEqual([ligne["produit"] for ligne in lignes], [11, 12])
        # Les décimaux partent en chaîne (DecimalStricte refuse un nombre JSON en 400).
        self.assertTrue(all(isinstance(ligne[c], str) for ligne in lignes for c in ("quantite", "prix_unitaire")))
        user.rendu_proposal()
        self.assertEqual(user.client.appels[-1][:2], ("GET", "/api/django/ventes/devis/7/proposal/"))
        refuse = self._utilisateur(0)
        refuse.client.post = lambda url, json=None, name=None: _Reponse(400, {})
        refuse.on_start()
        refuse.rendu_proposal()
        self.assertFalse([c for c in refuse.client.appels if c[1].endswith("/proposal/")])


def _commande_seed_scale(workflow: Path) -> str:
    """La commande `seed_scale` du workflow, lignes continuées (barre oblique inverse) recollées."""
    texte = re.sub(r"\\\n\s*", " ", workflow.read_text(encoding="utf-8"))
    lignes = [ligne for ligne in texte.splitlines() if "manage.py seed_scale" in ligne]
    assert len(lignes) == 1, (workflow, lignes)
    return lignes[0]


class WorkflowSeedTests(unittest.TestCase):
    """ADCG105 — le seed des workflows de charge peuple la société du compte `charge`."""

    def test_seed_des_workflows_de_charge_peuple_la_societe_du_compte(self):
        seed_py = (ROOT / "backend/django_core/core/management/commands/seed_scale.py").read_text(encoding="utf-8")
        tag_defaut = re.search(r"'--tag', default='([^']+)'", seed_py).group(1)
        compte = (ROOT / "scripts/load/creer_compte_charge.py").read_text(encoding="utf-8")
        societe = re.search(r"get_or_create\(nom='([^']+)'\)", compte).group(1)
        for nom in ("load-smoke.yml", "loadtest.yml"):
            with self.subTest(workflow=nom):
                commande = _commande_seed_scale(ROOT / ".github/workflows" / nom)
                tag = re.search(r"--tag\s+(\S+)", commande)
                tag = tag.group(1) if tag else tag_defaut
                self.assertTrue(societe.startswith(f"[{tag}]"), (nom, tag, societe))
                self.assertRegex(commande, r"--companies\s+1(\s|$)")

    def test_les_workflows_de_charge_servent_avec_la_commande_de_production(self):
        """04/12/2026 — `manage.py runserver` (UN processus) donnait p95 = 4,19 s sous 20 utilisateurs
        (run 47357767719) : le nocturne mesurait le serveur de développement, pas l'application.
        Les deux workflows lancent la commande de docker-compose.prod.yml, mêmes workers et threads."""
        prod = (ROOT / "docker-compose.prod.yml").read_text(encoding="utf-8")
        workers = re.search(r"--workers \$\{GUNICORN_WORKERS:-(\d+)\}", prod).group(1)
        threads = re.search(r"--threads \$\{GUNICORN_THREADS:-(\d+)\}", prod).group(1)
        for nom in ("load-smoke.yml", "loadtest.yml"):
            with self.subTest(workflow=nom):
                texte = re.sub(r"\\\n\s*", " ", (ROOT / ".github/workflows" / nom).read_text(encoding="utf-8"))
                code = [ligne for ligne in texte.splitlines() if not ligne.lstrip().startswith("#")]
                lancements = [ligne for ligne in code if "gunicorn erp_agentique.wsgi" in ligne]
                self.assertEqual(len(lancements), 1, (nom, lancements))
                self.assertRegex(lancements[0], rf"--workers {workers}\b.*--threads {threads}\b.*--preload")
                self.assertFalse([ligne for ligne in code if "manage.py runserver" in ligne], nom)


if __name__ == "__main__":
    unittest.main()
