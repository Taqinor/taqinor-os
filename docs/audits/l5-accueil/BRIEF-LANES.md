# Brief commun des lanes de correction — L5 accueil + approbations, lot 1 (défauts prouvables par la CI)

Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.

Régime EXISTANT : corrige sans toucher au reste ; ne suppose jamais qu'une chose manque, cherche-la d'abord (grep).
Les constats d'origine sont dans `/home/user/taqinor-os/docs/audits/l5-accueil/inventaire/I1-accueil.md` § 10 et
`I2-approbations.md` § 9 (lecture permise hors de ton dossier ; lis la ligne de chacun de tes numéros et les sections
qu'elle cite, pas tout le fichier).

## Ton dossier
- Worktree isolé, à toi seul. Crée ta branche depuis `origin/main` : `git fetch origin main -q && git checkout -B <ta branche> origin/main`.
- Tu ne touches QUE les fichiers listés dans ta mission. Un besoin hors liste = tu t'arrêtes sur ce point et tu le dis.
- Front : si `frontend/node_modules` manque dans ton worktree : `ln -s /home/user/taqinor-os/frontend/node_modules frontend/node_modules` (jamais `npm install`, jamais commité).
- Serveur : ni Django ni base ici. Tes contrôles serveur sont `python -m py_compile` et `python -m flake8 --max-line-length=120` sur tes fichiers (`pip install flake8` si absent) ; le test que tu écris sera jugé par la CI : écris-le en lisant de près un test voisin du même fichier (fabriques, société, rôles), et relis-le deux fois.

## Corriger
1. Le test d'abord, dans le fichier de test EXISTANT nommé dans ta mission (aucun nouveau fichier de test ; un fichier de test de plus de 2 000 lignes ne grossit pas : dis-le et choisis le voisin existant).
2. Corrige à la racine, et les jumeaux du même défaut dans tes fichiers.
3. Contrôles, et seulement eux : `npx eslint <tes fichiers front>` ; LE fichier de test front que tu touches (`cd frontend && npx vitest run <fichier>` ou `node --test <fichier .mjs>`) ; py_compile + flake8 côté serveur. Pas de build, pas de suite entière, pas de Playwright.
4. Un commit par correction : « L5 accueil <id> — <ce que ça change pour l'utilisateur> », terminé par ces deux lignes :
   `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`
   `Claude-Session: https://claude.ai/code/session_01XrNECE89H8zzvvHJVFTQGF`
5. Ne pousse rien, n'ouvre pas de PR, ne coche rien. Textes visibles en français, sans jargon. Multi-société : toute lecture reste filtrée par la société de l'utilisateur ; jamais d'import des `models`/`views` d'une autre app métier (passer par `selectors.py`/`services.py`).
6. Sorties possibles par correction : **corrigé** (sha + test nommé + sortie du contrôle) / **contesté** (le constat est faux : preuve) / **impossible** (pas sans affaiblir autre chose : pourquoi).

Rapport final, 15 lignes au plus : ta branche, un sha par correction, le test nommé, ce qui a été lancé et son résultat, ce qui n'est PAS vérifié (les tests serveur ne tournent pas ici : dis-le).
