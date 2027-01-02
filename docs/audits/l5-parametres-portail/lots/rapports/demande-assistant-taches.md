# Demande à la session de l'assistant (Copilote), de Tâches

Relecture de la vie privée de Tâches, 02/01/2027. **Lu dans le code, pas rejoué.** Tâches est privé, même pour un Administrateur (D-TCH-1).

**1. Grave : une question de suite laisse un titre de tâche lisible par un Administrateur.** `fastapi_ia/app/services/sql_agent_service.py::_tour_taches_prive` ne regarde que le tour en cours (ses outils, son écran).

Comment le lire chez quelqu'un d'autre :
1. Karim, sur l'écran Leads, demande « Quelles sont mes tâches ? » : un outil `taches.*` est appelé, le tour est masqué dans le journal.
2. Il enchaîne « Redis-moi la première en entier » : aucun outil, écran Leads. La question et le début de la réponse partent en clair dans le journal.
3. Un Administrateur lit `GET /api/django/agent/evenements/`, ou l'export.

**À faire.** Garder avec la conversation une marque « a lu Tâches », comme la marque `contenu_tiers` qui existe déjà, posée par tout outil `taches.*` ou tout écran `/taches`. Tant que l'historique relu contient un tel tour, masquer aussi le tour en cours par `_masquer_tour_taches`. Nouvelle conversation : marque à zéro.

**Essai à écrire (rouge aujourd'hui)** : `test_une_question_de_suite_apres_un_tour_taches_reste_privee` ; deux tours, le second sans outil et sur `/crm/leads`, puis vérifier que l'événement journalisé porte « [tâches — privé] » et une réponse vide.

**2. À vérifier en prod, par quelqu'un qui y a accès :** si des événements déjà gardés contiennent de telles suites, les masquer de la même façon.
