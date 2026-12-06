# Lot 22 — brief des lanes « corriger d'abord » (06/12/2026)

À lire APRÈS `docs/audits/l5-calepinage/lot11/brief-commun.md` puis `docs/audits/l5-calepinage/lot22/brief-lot22.md`
(base, branches, règle 7 remplacée, format du rapport). Ce fichier ne dit que la méthode propre à ces lanes.

## D'où viennent tes tâches
Chaque tâche de ta liste a une preuve en direct qui a fini en DÉFAUT : un relecteur a utilisé l'écran et n'a pas vu ce
que la tâche promet. Aucun commit ultérieur ne nomme la tâche, mais cette détection est approximative : le défaut a pu
être corrigé depuis sous un autre nom. Donc TRI D'ABORD, jamais « tout corriger ».

## Méthode, par tâche (dans l'ordre de ta liste)
1. Texte de la tâche : `grep -n "ACAL<n> —" docs/plans/PLAN_AUDIT_CALEPINAGE.md` (ligne de plusieurs milliers de
   caractères : lis par tranches avec `cut -c`). Lis « fini quand » et le Given / When / Then.
2. Le défaut : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-<trace>.md` (la trace nommée dans ta liste) : cherche
   l'identifiant, lis ce qui a été fait, vu, et ce qui manque. Puis les verdicts de vérificateur :
   `grep -l "ACAL<n>" docs/audits/l5-calepinage/lot11/verification-preuves-*.md docs/audits/l5-calepinage/lot2*/*.md` :
   le plus récent dit souvent `fichier::symbole`, ce qui est attendu et ce qui est servi.
3. Tri, avec preuve lue dans le code à la tête de ta branche :
   - **RÉEL** : le défaut se lit encore dans le code → test rouge d'abord (module de test EXISTANT), correctif, vert.
   - **DÉJÀ CORRIGÉ** : cite le commit et le symbole ; ajoute seulement le test qui manque s'il n'y en a aucun.
   - **FAUX** : le relecteur s'est trompé (mauvais cas, mauvais compte, pile ancienne) : cite la preuve, ne touche à rien.
   - **DÉCISION** : corriger demande un choix que le texte ne tranche pas : ne devine pas, écris la question.
4. Un commit par tâche, sujet « lot22 (ACAL<n>) — … », test rouge puis vert collés dans le message. Pousse après chaque tâche.

## Limites
- Tu ne modifies pas le plan. Tu ne relèves ni budget, ni golden, ni liste d'exceptions, ni base de mesure.
- Ni Docker, ni pile, ni base de test. Django absent de l'hôte : un test serveur non lancé est dit « non lancé ».
- Vérifications de l'hôte sur ce que tu touches seulement : `eslint` + `vitest` du module touché (jonction possible vers
  `C:/dev/taqinor-os/frontend/node_modules` ou `C:/dev/taqinor-os/apps/web/node_modules`, jamais suivie par git) ;
  `flake8 --max-line-length=120` + `python -m py_compile` sur le Python.
- Un style ne se corrige que dans le fichier de styles qui porte déjà la règle (pas de nouveau fichier, pas de style en ligne).
- Un chiffre ou un texte vu par un client (PDF, page client) qui change : dis-le EN TÊTE du rapport.
- Reste dans ta surface : si le correctif demande un fichier d'une autre surface, écris-le dans le rapport au lieu de le faire.

## Bloc d'ancrage (verbatim)
Before reporting progress, audit each claim against a tool result from this session. Only report work you can
point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.

## Rapport (message final, ≤ 15 lignes)
Par tâche : tri (RÉEL / DÉJÀ CORRIGÉ / FAUX / DÉCISION), fichier(s), test rouge puis vert, SHA, ce qui n'a PAS été vérifié,
et le GESTE exact qu'un relecteur devra rejouer sur la pile pour prouver la tâche. Aucun montant, aucun nom de client.
