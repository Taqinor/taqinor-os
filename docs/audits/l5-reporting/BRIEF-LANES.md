# Brief commun des lanes de CORRECTION — L5 Reporting, lot 1 (01/01/2027)

« Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »

Régime : EXISTANT — corrige sans toucher au reste ; ne suppose jamais qu'une chose manque : cherche-la d'abord.

## 0. Ton dossier
- Worktree ISOLÉ, à toi seul (`git rev-parse --show-toplevel`). Chemins absolus SOUS ton dossier pour lire et écrire le
  code. Lecture permise au dehors : ce brief et les inventaires de `/home/user/taqinor-os/docs/audits/l5-reporting/`.
- Base : `git fetch origin l5-reporting/campagne` puis `git checkout -B <ta branche> origin/l5-reporting/campagne`.
- Avant CHAQUE commit : `git branch --show-current` et `git rev-parse --show-toplevel` rendent les tiens.
- À la fin : `git push -u origin <ta branche>` (rien d'autre : pas de PR, pas de merge, pas de coche dans un plan).

## 1. Périmètre — tu ne touches QUE
`backend/django_core/apps/reporting/**` (code et ses fichiers de tests EXISTANTS). Jamais `apps/ventes`, `apps/sav`,
`apps/crm`, `apps/parametres`, le front, les plans, `docs/`. Un changement nécessaire ailleurs = une ligne dans ton
rapport, jamais une édition. Les lectures inter-apps passent par `selectors.py` / `services.py` de l'app cible
(import-linter) : n'ajoute aucun import direct de `models` d'une autre app ; ceux qui existent déjà restent tels quels.

## 2. Méthode par constat (les constats viennent d'une LECTURE du code, ils peuvent être faux)
1. Lis le fichier touché en entier, ses appelants, et ses tests existants. Lis les décisions déjà prises qui concernent
   le constat (chemins donnés dans ta mission).
2. Écris d'abord le test ROUGE qui prouve le défaut, dans le fichier de tests EXISTANT du module touché (jamais un
   fichier de test neuf ; un fichier de test de plus de 2 000 lignes ne grossit pas : prends-en un autre existant).
3. Corrige à la racine, le plus petit changement. Un commit par constat : « <id> — <ce que ça change pour
   l'utilisateur> », terminé par les deux lignes
   `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>` et
   `Claude-Session: https://claude.ai/code/session_01XrNECFkSs2SUs18VMGFwEW`.
4. Trois sorties, jamais un « réglé » silencieux : **corrigé** (test rouge puis vert, ou « non exécuté » dit
   clairement) · **contesté** (le constat est faux : preuve `fichier::symbole`) · **impossible** (pas sans toucher un
   fichier hors périmètre ou sans une décision du fondateur : dire laquelle).
5. Un texte ou un code HTTP changé est cité par d'autres tests : `grep -rn` dans `backend/django_core/apps` avant de
   committer, et mets à jour ceux de `apps/reporting` seulement ; ceux d'ailleurs = ligne au rapport.
6. Aucune migration, aucun modèle changé, aucune route ajoutée ou retirée dans ce lot.

## 3. Contrôles
- Toujours : `flake8 --max-line-length=120 <tes fichiers>` et `python -m py_compile <tes fichiers>`.
- Lancer LE test que tu répares, seulement si le fichier `/tmp/claude-0/s/091843035762/scratchpad/db-ready` existe :
  `/tmp/claude-0/s/091843035762/scratchpad/t.sh apps.reporting.<module_de_test>.<Classe>.<test>` (base locale,
  `--keepdb`). S'il n'existe pas, NE lance aucun test (la base est en cours de construction par un autre processus :
  deux lancements la corrompraient) ; dis « test non exécuté » pour chaque test. Jamais Docker, jamais la suite entière.
- La CI jugera la branche.

## 4. Rapport (15 lignes au plus)
Par constat : sortie (corrigé / contesté / impossible), le SHA du commit, le nom du test, exécuté ou non avec sa
sortie, et ce que cela change pour un utilisateur (qui voit quoi de différent). Puis : fichiers touchés ; demandes pour
d'autres propriétaires ; ce qui reste.
