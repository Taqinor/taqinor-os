# Lot 11 — brief commun des relecteurs (preuves en direct du lot 10)

Tu joues des PREUVES EN DIRECT sur la pile privée de revue, jamais sur la production.

- Pile : `C:/dev/taqinor-pile-revue/` — lis `LISEZ-MOI.md` d'abord (comptes dans `comptes.txt`, compte `anon_admin`).
  Front http://localhost:5251 , API http://localhost:8041 . Elle sert le commit `89ca26be9` (branche dev-lot11 = main, lot 10 fusionné, + corrections du lot 11 ; rebâtie le 04/12 au soir)
  sur une copie ANONYMISÉE de la production. Ne la reconstruis pas, ne l'arrête pas, ne change pas son code.
- Dépôt (lecture seule) : `C:\dev\taqinor-os\.claude\worktrees\calepinage-l5-lot-11-22be67`.
  La liste des tâches : `docs/audits/l5-calepinage/lot11/preuves-a-jouer.md`. Le texte complet d'une tâche se lit par
  `grep -n "<ID>" docs/plans/PLAN_AUDIT_*.md` puis une lecture bornée autour : c'est sa clause « Preuve en direct »
  (ou, à défaut, son critère d'acceptation) qui dit quoi voir.
- Pour chaque tâche de ta liste : jouer le parcours réel (navigateur piloté par un script Playwright que tu écris
  dans `C:/dev/taqinor-pile-revue/tmp/lot11/<ton-lot>/`, ou appel HTTP pour une preuve API / PDF), observer, et
  rendre UN verdict :
  - `PROUVEE` — vu à l'écran / dans le PDF / dans la réponse, clause par clause ; cite ce que tu as vu (texte exact
    ou capture `tmp/lot11/<lot>/<ID>.png`).
  - `DEFAUT` — le produit ne fait pas ce que la tâche dit ; décris l'écart en une ligne, avec le parcours pour le rejouer.
  - `NON-JOUEE` — pas jouable sur cette pile (donnée absente, site public, appareil réel) ; dis ce qui manque.
  Une preuve partielle n'est pas `PROUVEE`. Lire le code ne prouve rien : seul le produit en marche compte.
  Un doute sur ton propre script (onglet non suivi, sélecteur faux) se lève avant de crier au défaut.
- Tu peux créer des brouillons, des leads et des conceptions d'essai sur la pile ; n'envoie aucun devis sauf si la
  tâche l'exige, et note-le. Tu ne modifies AUCUN fichier du dépôt sauf ton fichier de sortie.
- CONFIDENTIEL : aucun montant, aucun nom de client, aucun téléphone dans ton fichier de sortie ni ton rapport.
  Désigne un devis ou un lead par son identifiant.
- Sortie : `docs/audits/acceptation/ACAL/traces/2026-12-04/lot11-<ton-lot>.md` dans le dépôt ci-dessus — un tableau
  `| ID | verdict | ce qui a été vu (≤ 25 mots) | parcours / preuve |`, écrit AU FUR ET À MESURE (une ligne dès
  qu'une tâche est jouée), pour qu'un arrêt ne perde rien.
- Économie : lectures groupées, un script par groupe de tâches du même écran, sorties longues dans un fichier.

Before reporting progress, audit each claim against a tool result from this session. Only report work you can
point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.

Rapport final ≤ 12 lignes : compte par verdict, liste des `DEFAUT` (ID + une ligne), liste des `NON-JOUEE` et pourquoi.

## Leçons des premiers lots (04/12)
- La pile est petite : DEUX relecteurs au plus à la fois. Une page peut mettre 30 s ; un bandeau « Échec du chargement »
  ou « La connexion a expiré » passager se lève en rechargeant — attends avant de conclure.
- Une simulation peut prendre plusieurs minutes : lance-la tôt, préfère une fenêtre d'un an, et attends « Simulation à jour ».
- Le bandeau « Brouillon d'un autre poste » vient de TES propres scripts (chaque script compte comme un autre poste) :
  ce n'est pas un défaut.
- Avant d'écrire PROUVEE, RELIS ta capture ou la réponse et cite le texte exact vu. Une ligne générique
  (« comportement conforme ») ne vaut pas preuve et sera refusée. Une clause à plusieurs moitiés n'est PROUVEE que
  si toutes sont vues.
- Les identifiants cités dans les clauses (leads, devis, calepinages) sont ceux de la production : sur la pile ils
  diffèrent. Crée tes propres dossiers du bon type (résidentiel / commerce / agricole).
- Quand tu as rendu ton rapport, arrête tes surveillances et tes tâches de fond.
