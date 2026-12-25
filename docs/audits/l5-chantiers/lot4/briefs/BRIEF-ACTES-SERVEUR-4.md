# Brief commun : tâches serveur restantes (lot 4, 25/12/2026)

1. **Départ.** Ton arbre de travail part de `main`. Première commande, à la racine de TON arbre :
   `git checkout -b <branche donnée> && git merge --ff-only <SHA donné>` (le SHA est local, aucun réseau). Si l'avance rapide
   est refusée : arrête-toi et dis-le.
2. **Tes tâches.** Le texte complet d'une tâche est la ligne qui commence par `- [ ] <ID> ` dans `docs/plans/PLAN_AUDIT_*.md` :
   `grep -hE "^- \[ \] ACTR2 " docs/plans/PLAN_AUDIT_*.md`. Le « Then » et le « Test rouge d'abord » font foi. Les numéros
   de ligne et les décomptes de lignes du texte datent : retrouve l'endroit par le nom. Les réponses de Reda sont dans
   `docs/audits/decisions.yml` (D-ACTR-1 à 14, D-APOD-1 à 4, toutes répondues). Si le code fait déjà ce que la tâche demande,
   ne le réécris pas : cite le commit et le test.
3. **Décisions plus récentes, qui priment sur le texte** : le motif du passe-outre du Directeur est FACULTATIF (25/12) ;
   le Commercial ne lit que l'état des actes et le Technicien ne remplit que des cases (19/12) ; un client opposé au contact
   reçoit quand même ses actes (« Garder les messages », 25/12) ; un gel par statut n'est jamais une impasse pour le Directeur
   (`core/passe_outre.py`) ; un profil sans droit des prix ne lit aucun montant, y compris dans un avertissement neuf.
4. **Interdits.** Ni Docker, ni base de test (`manage.py test` interdit), ni réseau git (aucun push, aucun fetch), ni PR, ni
   rebase, ni force. Ne coche rien au plan. Ne modifie JAMAIS `test_gel_l5_chantiers.py` ni `test_regime.py`. Aucune migration :
   si une tâche en exige une, ne la construis pas, dis-le. Rien sur les tâches marquées GATED ou les D-CHL5-40 à 62.
5. **Tests.** Python : `PY=/tmp/claude-0/s/260405156354/scratchpad/venv/bin/python`. Depuis `backend/django_core` :
   `DJANGO_SETTINGS_MODULE=erp_agentique.settings.dev $PY /tmp/claude-0/s/260405156354/scratchpad/un.py apps.x.tests.mod.Classe`
   joue des tests SANS base (`SimpleTestCase`). Chaque règle neuve est une fonction pure (ou prend des objets simples /
   `mock`) avec un test `SimpleTestCase` qui a été VU ROUGE avant (cite la sortie) et vert après. Écris AUSSI le test par la
   route ou par la base que la tâche demande (`TestCase`) : il ne tournera qu'en CI ; relis chaque nom d'usine, champ, clé
   et adresse (barre finale obligatoire) contre le code, et dis « écrit, non lancé ». Cherche par grep les assertions
   existantes que ton changement fait tomber et réaligne celles que la tâche change, en le disant.
6. **Murs.** Un fichier de 2 000 lignes ou plus est refusé, une fonction neuve dépasse rarement 60 lignes, une fonction de plus
   de 100 lignes ne grossit pas. `contrats/contenu.py` (1 934 l.), `tests/test_contrats_dossier.py` (1 999 l.) et
   `tests/test_contrats_rendu.py` (1 888 l.) sont au bord : la logique neuve va dans un module voisin nommé par son sujet
   (jamais par un numéro de tâche), les tests neufs dans `test_contrats_vente.py` ou un fichier voisin. Un fichier de test neuf
   porte dans le message de commit la ligne « Nouveau fichier car : … ».
7. **Contrats.** Clé de réponse ajoutée ou changée : l'échantillon `contract_samples/*.json` dans le même commit. Ne régénère
   ni `docs/api-contracts.md`, ni `docs/openapi-schema.yml`, ni `docs/CODEMAP.md` : l'intégrateur le fait.
8. **Commits.** Un par tâche, message en français clair (`ACTR2 : …`), terminé par une ligne vide puis :
   `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`
   `Claude-Session: https://claude.ai/code/session_01XrNECC4pHy9dUiMjxgjuNc`
   Aucun nom de modèle ailleurs. Commentaires et textes en français courant.
9. **Avant de rendre** : `flake8 --max-line-length 120` sur tes fichiers, `$PY -m py_compile`, tes tests sans base,
   `$PY scripts/check_forme_code.py --base <SHA donné>`, `(cd backend/django_core && /tmp/claude-0/s/260405156354/scratchpad/venv/bin/lint-imports)`.
10. **Compte rendu** (25 lignes au plus) : branche et SHA de tête ; par tâche : faite / déjà faite / non faite et pourquoi,
    SHA, test rouge puis vert (chiffres), tests écrits non lancés ; assertions réalignées ; défauts vus hors périmètre.

« Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »

## Ajouts après le premier tour
- **Contrats gelés** : `test_gel_l5_chantiers.py` fige le texte exact de cinq échantillons : `chantier_approvisionnement.json`,
  `calepinage_retenu.json`, `chantier_planifier_pose.json`, `etapes_chantier.json` et `documents/.../acte_public.json`. N'en
  change pas un caractère. Besoin d'une clé ou d'un corps de plus : un échantillon voisin neuf, ou dis-le.
- `apps/ventes/public_views.py` et les autres murs n'ont aucune ligne de budget.
- Un corps bien formé que l'état refuse répond 404 ou 409, jamais 400 : le contrôle api-fuzz échoue sinon. Le schéma déclare
  chaque statut rendu.
