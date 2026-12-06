# Lot 22 — complément au brief commun (06/12/2026)

À lire APRÈS `docs/audits/l5-calepinage/lot11/brief-commun.md`, qui reste la règle. Ce fichier ne dit que ce qui change.

## Base et branches
- Base de toute lane : `origin/dev-lot22` (= lot 21 + ce brief). Première commande de la lane :
  `git fetch origin dev-lot22 && git switch -c lot22/<nom-de-lane> origin/dev-lot22`.
- Un commit par tâche sur `lot22/<nom-de-lane>` ; `git push -u origin lot22/<nom-de-lane>` à la fin (et après chaque
  tâche si la lane est longue). Jamais de push sur `main`, `dev-lot21` ni `dev-lot22`. Jamais `--amend`, jamais de force-push.
- Le texte complet de chaque tâche est dans `docs/plans/PLAN_AUDIT_CALEPINAGE.md` (chercher `ACAL<n> —`). La ligne du plan
  n'est PAS modifiée par la lane (ni coche, ni reformulation) : l'orchestrateur coche, sur verdict d'un vérificateur.

## Règle 7 du brief commun : REMPLACÉE (D-ACAL-181 et D-ACAL-194, 05/12/2026)
- Plus aucune date de coupure nouvelle. Une correction de chiffre s'applique à tous les devis, envoyés compris.
- Seuls les devis SIGNÉS ÉLECTRONIQUEMENT restent intouchés (mécanisme existant du niveau de règles ; ne pas le contourner).
- Si une tâche change un chiffre vu par un client (PDF, page client), le dire EN TÊTE du rapport : quel chiffre, quel sens.
- `Produit.prix_achat` n'apparaît jamais côté client. Les noms d'étapes viennent de `STAGES.py`.

## Tâche à construire (et non défaut à corriger)
- Avant de construire : vérifier que ce n'est pas déjà présent (grep du symbole nommé). Déjà présent → le rapporter, ne rien refaire.
- Clauses calculées avant de coder (coller les greps dans le message de commit) : appelants du symbole touché (dont les
  lecteurs FRONT d'une clé servie), tests / goldens / `contract_samples` qui portent l'ancien littéral, jumeaux.
- Le test va dans le module de test EXISTANT du fichier touché. Test rouge d'abord, sortie collée dans le commit.
- Budgets, goldens et listes d'exceptions : jamais relevés ni régénérés par une lane (les goldens ne se refont que sous Linux,
  par la CI). Un besoin de ce genre est rapporté.
- Aucun Docker, aucune base de test locale, aucune pile : la CI est la porte.
- Sortie possible par tâche : **construite** / **déjà présente** / **contestée** (preuve) / **impossible** (pourquoi).

## Bloc d'ancrage (verbatim)
Before reporting progress, audit each claim against a tool result from this session. Only report work you can
point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.

## Rapport (≤ 15 lignes, dans le message final seulement)
Par tâche : sortie, fichier(s), test rouge puis vert (commande + résultat), SHA, jumeaux, chiffre client changé oui/non,
ce qui n'a PAS été vérifié. Aucun montant, aucun nom de client.

## Aucune taille n'est un critère (D-ACAL-244, fondateur, 06/12/2026)
« oublie la taille des fichier pour l'instant pour tout cette L5 calepinage, work only on quality » ; « je parlais de toute les
tailles de fichier de page et de tout lerp de touuuut » : toute phrase de ce brief, du brief commun ou de ton brief de lane qui
interdit de faire grossir un fichier, une fonction, ou le POIDS d'une page ou d'un module est LEVÉE, sur tout l'ERP. Mets le
correctif et son test là où ils sont le plus clairs ; ne déplace ni n'allège aucun code pour une taille. Ton seul critère est la
qualité : le défaut est corrigé à la source, le chiffre est juste, le message est en clair, le test exécute le vrai comportement.
Restent en vigueur : les façades interdites, les fichiers de référence (texte seul, D-ACAL-242), les tests jamais affaiblis.
