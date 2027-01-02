# Lot Rôles 1, lane serveur — « Couper un accès » (brief de lane)

« Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »

MODEL-REASON : surface de sécurité (comptes, séances, rôles) ; lane opus, critique finale avant tout merge.

## Tâches (lis leur ligne entière dans `docs/audits/l5-parametres-portail/tri/roles.md`, et
`etape0/verification-code-roles.md` pour les preuves de code)
1. **TR-01** — désactiver son propre compte est refusé par le serveur, avec une raison claire, pour TOUS les rôles
   (décision fondateur D-PP-5, `DECISIONS.md` : interdit). Le test existant qui prouve l'inverse
   (`tests_asec2_rang_cible.py`, auto-désactivation d'un Directeur = 200) est corrigé en conséquence, pas supprimé.
   Le Directeur garde tous ses autres pouvoirs (`docs/claude-memory/directeur-peut-tout.md`) : il désactive n'importe qui
   d'autre ; « le dernier Directeur » reste refusé comme aujourd'hui.
2. **TR-02** — désactiver un compte (par tout chemin serveur qui pose `is_active=False` : PATCH de l'écran, action
   dédiée, service) ferme ses séances dans le même geste (`revoke_user_sessions`) ; son jeton est ensuite refusé.
3. **TR-03** — établir par un test si une séance d'avant la désactivation se rouvre après réactivation ; si oui, la fermer
   (c'est le même correctif que TR-02 s'il est bien fait) ; le test reste comme garde.
4. **TR-09** — établir par un test si la photo de profil d'une AUTRE société s'ouvre (`avatar_image?key=`) ; attendu 404 ;
   corriger si le test est rouge.
5. **TR-10** — établir par des tests si un Commercial responsable peut réduire ou supprimer un rôle personnalisé, sans
   personne dessus, plus large que le sien ; attendu 403 ; corriger si rouge, avec la même règle de rang que les écritures
   d'utilisateurs.

## Règles
- Un test par défaut, dans le fichier de tests existant du module (`apps/authentication/tests_*.py`, `apps/roles/tests*.py`),
  écrit AVANT le correctif et vu rouge quand c'est possible. Aucun nouveau modèle, aucune migration attendue ; s'il en faut
  une, arrête-toi et dis-le.
- Multi-société : toute lecture et écriture bornée à `request.user.company`. Aucun import de `models` d'une autre
  application métier (contrats import-linter, `backend/django_core/.importlinter`).
- Ne touche qu'à `backend/django_core/apps/authentication/` et `backend/django_core/apps/roles/`. Aucun écran, aucun
  plan, aucune doc. Rien sur le serveur, aucun déploiement.
- Messages d'erreur en français simple, sans jargon.
- Tests : `powershell -File scripts/test-backend.ps1 -Modules "apps.authentication apps.roles"` si Docker répond (garde à
  écrivain unique : s'il est occupé, n'attends pas plus de 10 minutes, dis-le et pousse : la CI jugera). Avant de pousser :
  `ruff check` sur tes fichiers et `lint-imports` depuis `backend/django_core` s'ils sont disponibles.
- Branche : `l5-pp/roles-lot1-serveur`, partie de `origin/main`. Commits en français, courts, un par tâche, terminés par
  `Co-Authored-By: Claude Opus <noreply@anthropic.com>`. Pousse la branche. **N'ouvre AUCUNE pull request.**

## Rapport final (12 lignes au plus)
Par tâche : verdict (corrigé / déjà correct, prouvé par le test X / non tranché), SHA du commit, nom du test, sortie de la
commande de test (réussite ou échec, avec le texte). Ce qui n'a pas été lancé est dit tel quel.
