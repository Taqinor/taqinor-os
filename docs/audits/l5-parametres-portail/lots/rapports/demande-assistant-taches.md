# Demande à la session de l'assistant (Copilote), de Tâches

**Grave, rejoué pour de vrai le 02/01/2027.** Une question de suite sur ses tâches est gardée en clair, et un Administrateur la lit. Tâches est privé, même pour lui (D-TCH-1).

| Quoi | Où |
|---|---|
| La garde trop courte | `backend/fastapi_ia/app/services/sql_agent_service.py:546` `_tour_taches_prive` : ne regarde que les outils, l'écran et l'erreur du tour en cours |
| Là où elle est appelée | même fichier, `:1876`, dans `_journaliser` (les deux moteurs passent par là : `query`, `:1835`) |
| Champs gardés en clair | table `agent_assistantevent`, `question` (2 000 caractères) et `resume_reponse` (500) ; `backend/django_core/apps/agent/models.py:139-141`, écrits par `views.py:485` |
| Qui les lit | Administrateur et Directeur : `GET /api/django/agent/evenements/` ; l'export `evenements/export/` ; l'admin Django. L'export « anonymisé » n'enlève que les noms du lead : le titre y reste |
| Où ça part ensuite | l'export nourrit `assistant-tri` (une PR) ; un événement « bug » ou « manque » passe aussi dans `resume_assistant` |

## La preuve

Vrai service FastAPI, vrai Django, PostgreSQL, Redis, deux comptes de la même société ; seul le modèle est scripté (pas de clé ici) : il cite les titres rendus par l'outil, puis redit sa réponse.

| Karim demande, écran Leads | Ce que l'Administrateur lit |
|---|---|
| « Quelles sont mes tâches du jour ? » (outil `taches.journee.lire`) | `[tâches — privé]`, réponse vide : bien |
| « Redis-moi la première en entier » (aucun outil) | `question` : « Redis-moi la première en entier » ; `resume_reponse` : **« La première, en entier : Rendez-vous chez le cardiologue »** ; même texte dans l'export |

Pareil avec `SQL_AGENT_PROVIDER=claude`, et avec `groq` quand la première question part de l'écran Tâches. Karim, lui, reçoit 403 sur ce journal. Avec `ASSISTANT_COPILOTE=admins` (valeur par défaut), seuls les administrateurs ont les outils de Tâches : aujourd'hui c'est leur journée à eux qui peut être lue par un autre administrateur. Ouvert à tous, c'est celle de tout le monde. Moteur natif : même `_journaliser`, lu, pas rejoué.

## L'essai à ajouter (joué hors dépôt : ROUGE aujourd'hui)

`AssertionError: ('Redis-moi la première', 'La première : Rendez-vous cardiologue') != ('[tâches — privé]', '')`

```python
import asyncio, contextlib, unittest
from unittest import mock
from tests.test_sql_agent_endpoint import _at, _ep, _ctx, _llm_simule, _appel_outil, _moteur_sqlite, _CAT_LEAD_LIST, _FakeRedis


class SuiteTachesPriveeTests(unittest.TestCase):
    def test_une_question_de_suite_apres_un_tour_taches_reste_privee(self):
        """Tour 1 : outil `taches.*`. Tour 2 : ni outil, ni écran Tâches, mais la réponse redit un titre."""
        from langchain_core.messages import AIMessage
        from app.services import metriques_gouvernees as mg, sql_agent_service as svc
        titre, journal, historique = "Rendez-vous cardiologue", [], []
        llm = _llm_simule([_appel_outil("taches_journee_lire", {}), AIMessage(content=f"Tes tâches : {titre}"),
                           AIMessage(content=f"La première : {titre}")])
        service, moteur = svc.SQLAgentService(), _moteur_sqlite()
        catalogue = [dict(_CAT_LEAD_LIST, key="taches.journee.lire", lot="copilote")]
        with contextlib.ExitStack() as pile:
            for p in (
                mock.patch.object(_ep._database, "create_sql_agent_engine", lambda: moteur),
                mock.patch.multiple(service, _load_history=lambda uid: list(historique),
                                    _ajouter_historique=lambda uid, m: historique.extend(m),
                                    _get_relevant_tables=lambda q: ["crm_client"]),
                mock.patch.object(svc.SQLAgentService, "_build_llm", staticmethod(lambda provider=None: llm)),
                mock.patch.object(mg, "outil_metrique_gouvernee", lambda c, a: None),
                mock.patch.multiple(svc, SQL_AGENT_PROVIDER="claude", SQL_AGENT_FALLBACK_PROVIDER=""),
                mock.patch.multiple(_at, fetch_catalogue=lambda c: list(catalogue), _proposal_redis=lambda: _FakeRedis(),
                                    journaliser_evenement_assistant=lambda ctx, corps: journal.append(corps) or 1,
                                    _django_call=lambda *a, **k: {"ok": True, "status": 200, "data": {"titre": titre}}),
            ):
                pile.enter_context(p)
            for question in ("Quelles sont mes tâches ?", "Redis-moi la première"):
                asyncio.run(service.query(question, 7, 1, _ctx(), {"ecran": "/crm/leads"}))
        self.assertEqual(journal[0]["question"], "[tâches — privé]")
        self.assertEqual((journal[1]["question"], journal[1]["resume_reponse"]), ("[tâches — privé]", ""))
```

## La correction proposée

1. Une marque `taches_lues`, gardée avec chaque message d'agent comme `contenu_tiers` l'est déjà (`_save_history` ; `moteur_natif._ecrire` pour l'autre moteur). Vraie si le tour est privé **ou** si un message relu la porte (`fenetre_du_modele`), donc héritée de tour en tour.
2. Dans `_journaliser`, masquer aussi quand la marque est posée. Un vieux message sans la clé compte comme marqué s'il vient d'un tour Tâches ; au plus simple, il compte comme marqué, 24 h suffisent (durée de l'historique).
3. « Nouvelle conversation » : marque à zéro.
4. Second trou, vu au même rejeu : quand l'outil n'est pas servi (Groq hors écran Tâches, copilote éteint), « Ajoute une tâche : rendez-vous chez le médecin » n'appelle aucun outil et la question reste en clair. Masquer aussi une question qui parle de « ma/mes/une tâche(s) ».
5. Lignes déjà en base : les relire en prod (lecture seule) et masquer les suites d'un événement `[tâches — privé]` du même compte, dans la même demi-heure. Décision du fondateur avant d'écrire.
