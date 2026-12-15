# Relecture adverse — origin/cloud/corrections-mixte-b
Tête relue : f5a37bfe23 (relue avant : 49f18205b0) · base : origin/dev-lot25 bdcd40f2b9 (base commune = bdcd40f2b9, une seule) · 15/12/2026
Suite relue : f5a37bfe23 (seul commit propre de `49f18205b0..` hors dev-lot25) ; f1dad7d0b7 = fusion de origin/dev-lot25, non relue (contenu de la base).
Tâches visées : ACAL1404, 1411, 1412, 1421, 1504, 1505, 1509, 1515, 1534, 1548, 1619, 1661, 1721, 1741, 1754, 1928, 1956, 2015, 2023, 2037, 2047, 2086, 2088.

## Exécuté
- Relecture 49f18205b0 (26 commits, 27 mutants rouges, Python sans base 45 OK, vitest/eslint) : inchangée, voir l'historique de ce fichier.
- `git diff origin/dev-lot25 origin/cloud/corrections-mixte-b --stat` : 27 fichiers, comme avant ; aucun golden de données, contract_samples ni liste
  d'exceptions (seul `calepinageApi.golden.test.mjs`, fichier de test ACAL2047 déjà relu). D-ACAL-242 respecté.
- vitest `EtapeSchema.test.jsx` + `EtapeResultats.test.jsx` (arbre jetable à f5a37bfe23) : 2 fichiers, 163 passed. eslint des 2 fichiers touchés : exit 0.
- Mutant 1 (correction retirée : `{!uniqueChiffre && <DevisAnnonce …/>}`) : ROUGE, 1 échec « brouillon lié, même taille : … garde sa ligne
  « Le devis annonce » » (EtapeSchema.test.jsx, ACAL2015).
- Mutant 2 (`{true && <DevisAnnonce …/>}`) : reste vert (163 passed) — mutant équivalent : sans devis lié le serveur ne sert pas `ecart_devis`
  et `DevisAnnonce` rend `null`. Arbre remis propre (`git checkout`, `git status` vide).

## Bloquant
aucun.
- B1 (relecture 49f18205b0) — CORRIGÉ. `EtapeResultats.jsx::EtapeResultats` l. 611 :
  `(!uniqueChiffre || !!data?.conception?.devis_lie) && <DevisAnnonce …/>`. Brouillon lié à taille égale : la simulation ET, nommé,
  « Le devis annonce : … » ; sans devis : la simulation seule. Chemin de production : `devis_retenu.py::bloc_conception` sert `devis_lie`
  (`equipements.py::devis_lie_et_pose`) dès que `calepinage.devis_id` est posé et de la même société, mêmes gardes que
  `ecart_devis.py::_ecart_devis_et_motif` ⇒ `ecart_devis` servi implique `conception.devis_lie` servi : aucun cas où la ligne disparaît encore.
- Couverture : les tests du bloc ACAL1638 (`EtapeResultats.test.jsx`, fixture `COMPLET()`) n'ont toujours pas de `conception` ; le cas
  conception + brouillon lié est désormais gardé par le test ACAL2015 d'`EtapeSchema.test.jsx` (assertion `[P50, production_devis_kwh]` et
  texte « Le devis annonce »), rouge sous le mutant 1. Suffisant pour la régression visée.
- Second écart (« UN chiffre (la conception) » d'ACAL2015 contre simulation gardée) — TRANCHÉ dans le code, non dans le plan :
  le chiffre gardé reste la simulation P50, la production de la conception n'est plus redite à taille égale ; justifiable par D-ACAL-86
  (« un seul chiffre, le plus réaliste ») et D-ACAL-96 (« le calepinage montre le chiffre réaliste ») ; la seconde ligne est nommée,
  imposée par ACAL1638 / D-ACAL-203 (devis lié ⇒ une ligne le nomme), donc « jamais deux chiffres sans nom » tient.
  Le commit dit « arbitrage de l'orchestrateur » : pas une décision du fondateur ; le texte d'ACAL2015 (PLAN_AUDIT_CALEPINAGE.md l. 1931) n'est pas amendé.

## Facultatif
- Consigner l'arbitrage : amender ACAL2015 (« brouillon : la simulation, plus la ligne nommée du devis ; la conception si la simulation manque »)
  ou une décision, pour que la preuve en direct PA2.5 ne soit pas jugée sur l'ancien texte.
- Le test ACAL1638 lui-même pourrait porter une fixture avec `conception` (aujourd'hui gardé par le seul test ACAL2015 d'un autre fichier).
- Toujours vrais : `PanneauOptimiser.jsx` sert `socle_manquant` en codes ; ACAL1515 `toBeCloseTo(…, 0)` faible ; ACAL1619 ne monte pas
  `ResultatIncomplet` ; ACAL1661 garde « rien armé » non mutée ; ACAL1504 assertions de pose non prouvées ; ACAL1741 dépend de l'ordre ;
  ACAL1534 `textwrap` peut couper un trait d'union.

## Non vérifié
- Tests Django à base ; rendu PDF du plan de lestage ; aucun écran en direct (1440 × 900), ni sur brouillon lié à taille égale ;
  état brouillon avec simulation incomplète (ACAL2015) ; preuve en direct ACAL2047 ; contenu de la fusion f1dad7d0b7 (vient de dev-lot25).

PRÊTE
