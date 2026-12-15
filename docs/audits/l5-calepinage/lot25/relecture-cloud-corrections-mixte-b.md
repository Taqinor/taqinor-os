# Relecture adverse — origin/cloud/corrections-mixte-b
Tête relue : 49f18205b0 · base : origin/dev-lot25 52a0ba6958 (base commune 2909ce1b8b, une seule) · 15/12/2026
Tâches visées : ACAL1404, 1411, 1412, 1421, 1504, 1505, 1509, 1515, 1534, 1548, 1619, 1661, 1721, 1741, 1754, 1928, 1956, 2015, 2023, 2037, 2047, 2086, 2088.

## Exécuté
- 26 commits, tous relus (diff complet) : code produit 4 (6424ea61b5 ACAL1534, 189b4797d3 ACAL1928, 15f7178989 ACAL2015, 49f18205b0 ACAL1741) ; test seul 22 (02751f60d2, 46691b56bc, 34575ac8b3, 9b28f6d19b, 1f9fb41b1f, f421436032, 3a1a402584, 3a09092660, 61adf898fd, 8e8282da00, bed98e1080, f8ed454903, 31419382a0, 950a637016, 8744e62970, e59e41a56c, d4815193cd, 27a7914709, 83f109da13, 1dde1cf9f3, a46486b3ed, 2a680ec3cd) ; docs 0. Aucun commit non relu.
- D-ACAL-242 : `git diff --stat` 27 fichiers ; aucun golden, `contract_samples`, `__golden__`, liste d'exceptions touché. Respecté.
- py_compile (2 produit + 6 tests) : exit 0. eslint (EtapeResultats.jsx, ResultatHeros.jsx, tests touchés, golden .mjs) : exit 0.
- Python sans base (6 classes touchées) : « Ran 45 tests … OK ».
- vitest frontend (10 fichiers) : 497 passed, 3 failed, toutes dans ReglagesSimulation.test.jsx ACAL405 (délai sous charge) ; fichier seul : 88 passed sur la branche, 87 passed sur la base ⇒ instable, pas une régression.
- vitest apps/web (7 fichiers) : 423 passed. `node --test calepinageApi.golden.test.mjs` : 1 échec SPL291 (`silencieuxExpiration`), même échec sur la base 2909ce1b8b ⇒ préexistant ; le test ACAL2047 passe.
- Mutants exécutés (worktree jetable, remis propre, `git status` : seul `?? apps/web/node_modules`) : 27, tous ROUGES.
  Python : 1509 (`if False`), 1721 (`'MODULE'`), 2023 (motif « lancé »), 1411 (`motif=None`), 1534 ×2 (`==0` ; ancien texte), 1928 (`frozenset()`).
  apps/web : 1754, 1505 (`monthlyBill`), 1412 (`retire=false`), 1404 (`checked=false`), 2088 teinte (`true`), 1515 (`access[0]`), 1504 note (`{}`).
  frontend : 1548, 1421 (2e `imagery` retiré), 2037 (`+1`), 2086 (arrêt après 12 relectures), 1956 (`to="/"`), 2015 ×2 (DevisAnnonce toujours ; `!devis_lie` remis), 1741 (`? null`), 1619 (`champ`), 2088 deplie, 1661 (`nav`→`div`), 2047 (en-tête renommé ⇒ « not ok 17 - ACAL2047 »).
- Code produit : 1534 (`plan_lestage.py::_bandeau`, phrase unique « Valeurs saisies par … d'après …, non calculées. », pas de jumeau) ok ; 1928 (`rapport/champs_lisibles.py::_postes_lisibles`, `socle_manquant` traduit au GET, aucun écran ne teste le code) ok ; 1741 (`ResultatHeros.jsx::raison` → `Pourquoi motif`, seul lieu P75/P90/P95) ok ; 2015 voir B1.

## Bloquant
- B1 — `frontend/src/features/calepinage/atelier/coque/etapes/EtapeResultats.jsx::EtapeResultats` (`uniqueChiffre` sans `!devis_lie`, `{!uniqueChiffre && <DevisAnnonce …/>}`, l. 574) : avec un BROUILLON lié à taille égale, la ligne « Le devis annonce : … kWh/an (étude technique : …) » disparaît. ACAL1638 (`[ ]`, PLAN_AUDIT_CALEPINAGE.md l. 1727) exige « devis lié ⇒ une ligne dit ce que le devis imprime et l'écart avec le P50 » ; non amendée, aucune décision citée. En production `ecart_devis` est servi pour tout devis lié (`services/ecart_devis.py`) et `conception` pour toute conception complète (`devis_retenu.py::bloc_conception`) : c'est le cas courant. Preuve : le nouveau test ACAL2015 (EtapeSchema.test.jsx) affirme `[13000]` seul, 12600 du brouillon absent ; mutant « DevisAnnonce toujours » ⇒ rouge. Les tests ACAL1638 restent verts car leur fixture `COMPLET()` n'a pas de `conception`. Le vendeur ne voit plus que son brouillon imprimera un autre chiffre que l'écran. En plus, la clause ACAL2015 dit « UN chiffre (la conception) » ; le chiffre gardé est la simulation P50 (le commit le note « CHOIX À CONFIRMER »). Comment le voir : un calepinage simulé, conception complète, brouillon lié même taille, production du brouillon différente ; étape Résultats guidée : aucune ligne « Le devis annonce ». À trancher (amender ACAL1638 par décision, ou garder la ligne pour le brouillon).

## Facultatif
- `PanneauOptimiser.jsx` (balayage POST) sert encore `socle_manquant` en codes ; l'échantillon `calepinage_resultat.json` montre aussi des codes (non touché, à juste titre).
- ACAL1515 : couleur d'ombre comparée avec `toBeCloseTo(…, 0)`, faible si RVB dans 0..1 (le mutant a quand même rougi).
- ACAL1619 : le test appelle `lienManque` et monte l'écran Réglages, pas le rendu `ResultatIncomplet` (chemin écran réel non monté).
- ACAL1661 : le mutant qui rougit change la balise du rail (sélecteur) ; la garde « rien armé » elle-même n'a pas été mutée.
- ACAL1504 : les assertions de pose ne rougissent sous aucun mutant d'une ligne (3 sites gardés, optimizer.ts l. 843, 1038, 1446) ; seule la note est prouvée.
- ACAL1741 : `explications.garde.test.js` dépend de l'ordre (registre lu une fois par page).
- ACAL1534 : `textwrap` peut couper une source à trait d'union.

## Non vérifié
- Tests Django à base (pas de Postgres) ; rendu PDF du plan de lestage ; aucun écran en direct (1440 × 900) ; état brouillon avec simulation incomplète (ACAL2015) ; preuve en direct ACAL2047.

A REPRENDRE:
- B1 ACAL2015 : la ligne « Le devis annonce » (ACAL1638) disparaît pour un brouillon lié à taille égale, et le chiffre gardé n'est pas « la conception » ; trancher et réaligner.
