# Lot 22 — brief commun des vérificateurs de preuves (06/12/2026)

Tu es vérificateur, en lecture seule. Tu ne modifies aucun fichier produit ni le plan ; tu n'écris QUE ton rapport.
Dépôt : le répertoire courant (branche `dev-lot22` = lot 21 assemblé + corrections du lot 22).

## But
Dire, tâche par tâche, si la preuve en direct DÉJÀ JOUÉE suffit pour cocher la tâche dans
`docs/plans/PLAN_AUDIT_CALEPINAGE.md`. Ton fichier de lot (`a-juger-NN.txt`) donne, par ligne : l'identifiant et les traces
connues avec le statut que le RELECTEUR leur a donné (PROUVEE, PARTIELLE, NON-JOUEE, DEFAUT). Ce statut est une
affirmation du relecteur, pas un verdict : c'est toi qui juges.

## Où sont les pièces
- Texte de la tâche : `grep -n "ACAL<n> —" docs/plans/PLAN_AUDIT_CALEPINAGE.md` (lignes de plusieurs milliers de
  caractères : lis par tranches avec `cut -c`, jamais le fichier entier). Lis surtout « fini quand », le Given / When / Then
  et « Preuve en direct ».
- Traces : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-<trace>.md` (ex. `preuves-P12.md`, `preuves-R6.md`) ;
  les captures et sorties citées sont sous `tmp/preuves/` de la pile si elles existent encore
  (`C:/dev/taqinor-pile-revue/` ou le chemin que la trace donne) : ouvre celles qui portent une clause.
- Verdicts antérieurs : AVANT de juger, cherche l'identifiant dans les rapports existants
  (`grep -l "ACAL<n>" docs/audits/l5-calepinage/lot11/verification-preuves-*.md docs/audits/l5-calepinage/lot22/*.md`).
  Si un rapport l'a déjà jugée « non cochable » et qu'aucune trace plus récente ne lève la réserve, ne refais pas le
  travail : reporte ce verdict, le rapport, et le geste qui manque.
- Décisions du fondateur : `docs/audits/decisions.yml` (cherche `ACAL<n>` et le sujet). Trois décisions du 06/12/2026 ne
  sont pas encore au fichier : (a) codes 409 d'ACAL790 / ACAL800 : le CODE fait foi, le texte des tâches sera amendé ;
  (b) ACAL497, ACAL692, ACAL883 : preuve « partie vue à l'écran + test automatique nommé » acceptée ; (c) ACAL700 : le
  titre voulu est « Production la première année » (correction en cours : non cochable tant qu'elle n'est pas servie).

## Méthode, par tâche
1. Découpe le « fini quand » en clauses.
2. Chaque clause est confrontée à la trace (geste fait, capture REGARDÉE, valeur relue), au code réel (`fichier::symbole`)
   et, si besoin, au test nommé (le test existe ET son assertion porte la clause : lis-la).
3. Attention au code servi : une trace jouée AVANT le commit qui corrige la tâche ne prouve pas la correction
   (compare la date / le code de la trace et `git log` du fichier touché).
4. Verdict fermé :
   - **sans réserve** : toutes les clauses vues en direct ;
   - **avec test nommé** (D-ACAL-183) : partie vue à l'écran + clause non rejouable couverte par un test automatique que tu
     nommes `fichier::test` et dont tu as lu l'assertion ;
   - **non cochable** : dis la clause qui manque et le GESTE exact à rejouer sur la pile, ou le défaut si c'en est un
     (`fichier::symbole`, ce qui est attendu, ce qui est servi) ;
   - **périmée / sans objet** : une décision ou une tâche plus récente la remplace (laquelle).
Sois sévère : une trace qui affirme sans montrer ne prouve rien ; une capture non ouverte ne compte pas pour la clause
qu'elle porte ; un test trouvé n'est pas un test vu vert (dis-le).

## Interdits
Ni Docker, ni pile, ni base de test, ni worktree. Aucun montant, aucun nom de client dans le rapport.

## Bloc d'ancrage (verbatim)
Before reporting progress, audit each claim against a tool result from this session. Only report work you can
point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.

## Rapport
Fichier : `docs/audits/l5-calepinage/lot22/verification-preuves-lot22-<lettre>.md`, écrit au fur et à mesure :
tableau `tâche | verdict | preuve (trace, capture, test) | reste (geste ou défaut)`, puis une dernière ligne
machine : `COCHABLES: ACALxxx=preuves-Pnn.md ACALyyy=preuves-Rnn.md …` (seulement « sans réserve » et « avec test nommé »,
chacune avec LA trace qui la prouve).
Message final ≤ 15 lignes : identifiants par verdict, défauts trouvés, ce que tu n'as PAS vérifié.
