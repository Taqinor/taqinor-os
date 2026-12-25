# Lot 4, reprise `acte-public-2` — brief commun des lanes (25/12/2026)

Règle d'ancrage (mot pour mot) : « Before reporting progress, audit each claim against a tool result from this session.
Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say
so with the output. »

## Cadre
- Tu travailles dans TON arbre de travail, sur TA branche (nom dans ton message), partie du commit nommé dans ton
  message. Première commande : `git checkout -B <ta branche> <ce commit>` puis `git log --oneline -1` pour le prouver.
- Un commit par tâche, message en français qui commence par l'identifiant de la tâche. Fin de message :
  `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`. Aucun autre nom de modèle nulle part.
- Tu ne pousses RIEN, tu n'ouvres aucune PR, tu ne fusionnes rien, tu ne coches rien dans un plan, tu ne prends aucun
  claim. Jamais de rebase ni de push forcé. L'orchestrateur plie ta branche locale.
- INTERDIT : Docker, base de test, `manage.py test`, serveur, navigateur. Les tests Django que tu écris ne peuvent
  donc PAS être lancés ici : dis « non lancé » pour chacun, jamais « vert ». Contrôles permis et obligatoires sur tes
  fichiers : `python -m py_compile`, `flake8` (config du dépôt, depuis `backend/django_core`), `lint-imports` (dans
  `backend/django_core`, si installé ; sinon dis-le), et pour du frontend `npx vitest run <test>` + `npx eslint`.
  Comme les tests ne tournent pas, relis chaque test ligne à ligne contre le code : noms de fonctions, fabriques et
  aides réellement présents dans le module de test (lis-le avant d'écrire), statuts HTTP, clés.
- Le texte complet de chaque tâche fait foi : `grep -n "<ID> —" docs/plans/*.md` puis lis la ligne ENTIÈRE (clause
  « fini quand », Given/When/Then, Emplacement, Assertions existantes à réaligner, Test rouge d'abord, Hors
  périmètre). Vérifie d'abord que la tâche n'est pas déjà faite ; si oui, prouve-le et n'écris rien.
- Ne touche QUE les fichiers que la ligne `Files:` de tes tâches nomme. Aucune migration : si une tâche en exige une,
  ARRÊTE-la et dis-le. Si une tâche attend une décision du fondateur non tranchée, ne la construis pas : écris la
  question en une ligne.
- Ne modifie JAMAIS `apps/installations/test_gel_l5_chantiers.py` ni `test_regime.py`.
- Un contrat modifié (`contract_samples/*.json`) : ajout seul, et son test de forme dans le même commit.
  N'édite pas `docs/openapi-schema.yml` à la main.

## Règles de la page publique (à ne pas défaire)
- Tout refus qui tient au lien répond le MÊME 404 neutre (`_lien_mort`), sans rien révéler : jeton faux, expiré,
  d'une autre version, acte rouvert ou annulé, chantier annulé. Aucun prix, aucune donnée d'un autre client.
- Le client ne signe que ce qu'il a pu lire (empreinte du document lu). Un acte signé ne change plus.
- D-CHL5-18 : le jeton « sans montant » (`'s': 1`) reste servi sans montant partout (état, PDF, signature).
- Multi-société : toute lecture filtrée par la société ; frontières d'apps par `selectors.py` / `services.py`.
- Pièges : une garde d'accès se pose dans `check_permissions` ; un faux posé par `mock.patch(...).start()` a son
  `addCleanup` ; aucun `setTimeout(` ni `sleep` dans un test ; pas de requête par ligne dans une liste.

## Rendu
Rapport final de 10 à 20 lignes : par tâche FAIT (sha, fichiers, tests écrits et « non lancé », sortie de flake8 et
py_compile) / DÉJÀ FAIT (preuve) / ARRÊT (pourquoi) ; les lecteurs trouvés de chaque valeur changée ; ce que tu n'as
pas pu vérifier ; ta branche et son dernier sha.
