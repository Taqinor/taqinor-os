# Mission commune « preuves par test » — sessions cloud, calepinage lot 25 (15/12/2026)

Orchestrateur unique : la session « Calepinage L5, suite (lot 24) » de Reda. Tu ne lui poses aucune question, ni à Reda.
Tu n'ouvres AUCUNE PR, ne fusionnes rien dans `main`, ne déploies rien, ne touches jamais la production, ne coches aucune tâche, ne modifies ni golden, ni `contract_samples`, ni liste d'exceptions, ni code du produit. Le dépôt est PUBLIC : numéros internes seulement, aucun nom de client ni montant.

## Pourquoi
Le code de ces tâches est livré (`[BLOCKED: code livré … preuve due]` ou `[ ]`), mais rien ne le prouve. Une tâche se coche sur le verdict « avec test nommé » : un test existant, vert en CI, qui joue la clause ENTIÈRE du texte (« fini quand », Given/When/Then, Persistance) et qui rougirait si le comportement disparaissait.

## Pour chaque tâche de ta liste
1. Texte entier : `git show origin/lot25/documents-2:docs/plans/PLAN_AUDIT_CALEPINAGE.md` (sinon `PLAN_AUDIT_TRANSVERSE.md`, `PLAN_AUDIT_DEVIS.md`, les autres `docs/plans/*`), et les décisions qui la citent dans `docs/audits/decisions.yml` de la même branche : une décision postérieure l'emporte sur la clause.
2. Trouve le code sur `origin/main` (19b2535bc, CI de la PR 1662 verte) puis le test. Lis les deux en entier ; un titre de test ne prouve rien.
3. Verdict, un seul :
   - `TEST NOMMÉ` : `chemin::nom` + la ligne d'assertion qui porte chaque clause + le mutant d'une ligne qui le ferait rougir. Mutant EXÉCUTÉ quand vitest, node ou un test Python sans base suffit ; sinon écris « raisonné ».
   - `TEST À ÉCRIRE` : une clause sans test. Écris-le (règles plus bas).
   - `ÉCRAN` : la clause ne se juge qu'à l'œil (fidélité à une maquette, lisibilité, recouvrement) ou sur une pile : donne le geste exact, la taille d'écran et les données voulues.
   - `DÉFAUT` : le code ne fait pas ce que la clause dit : fichier, ligne, entrée qui le montre. Tu ne corriges pas.
   - `TEXTE` : la clause est contredite par une décision : cite-la et propose la phrase corrigée.
   En cas de doute, jamais `TEST NOMMÉ`.
4. Une affirmation de test « adjacent » ne compte pas : il faut la clause elle-même.

## Tests à écrire
Branche `cloud/tests-<zone>` partie de `origin/dev-lot25`. Dans un module de test EXISTANT (jamais un fichier par tâche ; un fichier de plus de 2 000 lignes ne grossit pas : prends un module voisin). Assertion sur le comportement, jamais une lecture du code source par motif. Voir le rouge par mutant avant de rendre. Un commit par test, `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>` en dernière ligne. Frontend : `npm ci` dans `frontend` ou `apps/web`, `npx vitest run <fichier>`, eslint sur les fichiers changés. Django : si Postgres + pgvector s'installent (paquet `postgresql-16-pgvector`), une base créée par `migrate --run-syncdb` suffit à la plupart des tests ; ne passe pas une heure sur les migrations, dis « CI ».

## Organisation
Tu es l'orchestrateur de ta session : sous-agents `verificateur-leger` (modèle opus, effort high) pour juger par paquets de 8 à 10 tâches, `lane-legere` (sonnet, effort medium) pour écrire les tests ; jamais `general-purpose` ; modèle et effort explicites ; ~6 en parallèle. Donne à chacun ce fichier et sa liste. Bloc à copier tel quel dans chaque demande : « Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »
Contre-vérifie toi-même un verdict `TEST NOMMÉ` sur cinq, au hasard, en lisant le test ; si un est faux, refais juger tout son paquet.

## Sortie
`docs/audits/l5-calepinage/lot25/verdicts-cloud-<zone>.md` sur la branche `cloud/verdicts-<zone>` (partie de `origin/main`), poussée après CHAQUE paquet : une ligne de tableau par tâche (id, verdict, preuve ou geste ou défaut), les totaux en tête, les défauts à part avec leur gravité. Continue jusqu'au bout de ta liste sans attendre de réponse.
