# Relecture adverse — lot25/reprises-l
Tête relue : 0bd2332425 · base : origin/dev-lot25 2909ce1b8b (a avancé d'un commit pendant la relecture : 52a0ba6958 ; pli sans conflit, `git merge-tree`) · 15/12/2026
Tâches visées : reprises de la critique L (L1, L2, L4 ; L3 et ACAL2078 non repris), ACAL2079, ACAL2075, ACAL2078, ACAL2076/2077, ACAL1630, ACAL1706, critique k B2.
Une seule base de fusion (2909ce1b8b) : diff à trois points utilisé, puis commit par commit (123dad718a, 0bd2332425, 155d1c5ce0 lus en entier).
## Exécuté
- vitest frontend, 10 fichiers de test touchés, un seul appel : `Test Files 1 failed | 9 passed`, `Tests 2 failed | 703 passed`. Rouges : 2 tests de `ToitureDesign.calepinage.test.jsx`.
- Même fichier sur la base (arbre neuf à 52a0ba6958) : `Tests 94 passed (94)`. Les 2 rouges viennent donc de la branche.
- vitest apps/web, 5 fichiers touchés : `Tests 326 passed (326)`.
- eslint frontend sur les .js/.jsx changés : aucune sortie, code 0. apps/web n'a pas de configuration eslint : `tsc -p tsconfig.check.json` lancé à la place, 0 erreur (branche et base).
- Mutant M1 (L2) : `CoqueAtelier.jsx` remis à son état en 44f1eac47a. Résultat : `ACAL2079 — … scène 14 non modifiée` ROUGE, et `ToitureDesign.calepinage.test.jsx` redevient VERT. Cela prouve que B1 vient de 123dad718a.
- Mutant M2 (L4) : `gestesObstacle` ignore `ecranMonte`. 4 rouges dans clavierEcran.test.ts (tué).
- Mutant M3 (L4) : `ecranDesRaccourcis` ne fait plus rien (`void monte`). `31 passed`, le mutant SURVIT.
- Mutant M4 (L4) : `annoncer=` retiré de `AtelierPanneaux.jsx`. Lancé sur les 10 tests qui montent AtelierPanneaux/RaccourcisAtelier : seuls les 2 rouges de B1 sont rouges, le mutant SURVIT.
- Pas de golden, de liste d'exceptions ni de `contract_samples` touchés (diffstat, 36 fichiers).
## Verdicts sur la critique L
- L1 (3 tests rouges dans EtapePanneaux.test.jsx) : ok. 155d1c5ce0 les réécrit selon ACAL2079, et EtapePanneaux.test.jsx passe.
- L2 (« non enregistré » décidé par un écart de compte) : RÉGRESSION. Le cas visé est fermé, M1 est tué, mais le correctif casse deux tests (B1).
- L3 (ACAL2075, `simulation.js::LECTURE_LENTE`) : NON-FAIT (B2).
- L4 (Suppr sur un hôte sans RaccourcisAtelier) : partiel. Le code est juste : `gestesObstacle` + `supprimerSelection`, et `RaccourcisAtelier` envoie le signal par un effet monté/démonté. Ctrl+Z annule bien hors pose (`annulerAtelier`, ACAL412), donc le texte « Ctrl+Z pour annuler » est vrai. Le test du câblage de production reste partiel : il ne lit que le texte de la source, et M3 et M4 survivent.
- ACAL2078, test du double clic (A REPRENDRE de la critique, point 3) : non-fait. Le fichier de test n'a pas changé depuis 92105a6a21. Ce n'est pas bloquant : le texte de la tâche n'exige pas ce test.
- Compte : ok 1 · partiel 1 · non-fait 2 · régression 1 · faux 0.
## Bloquant
B1. `CoqueAtelier.jsx::CoqueAtelier` (123dad718a, `poseVivante = sceneModifiee ? poseLue : null`).
  Le garde `poseLue.panneaux > 0 || modifiee` a disparu. `sceneModifiee` contient `ecartAuServi` (compte de la scène ≠ `layout_nb_panneaux`). Une scène qui lit 0 panneau, sans aucune modification, s'affiche donc comme un brouillon.
  Preuve : `vitest run src/pages/ventes/ToitureDesign.calepinage.test.jsx`, 2 tests rouges :
  - « T4-B4-009 » : attendu `12 panneaux · 8,64 kWc · 1 onduleur 10 kW`, reçu `… · non enregistré : aucun panneau` ;
  - « bandeau, rail, carte… » : attendu `/^Lead · facture 900 MAD \/ mois$/`, reçu `Aucun panneau posé`.
  Les deux tests passent sur la base et avec le CoqueAtelier d'avant 123dad718a (M1).
  Conséquence : l'en-tête affiche un texte faux, « non enregistré : aucun panneau », sur une pose enregistrée. La suite est rouge, c'est le même défaut que L1.
B2. ACAL2075 (L3) n'est toujours pas fait. La branche porte 27d99e036 (« ACAL2075 ») sans toucher à `frontend/src/api/calepinage/simulation.js`. `git log origin/dev-lot25..origin/lot25/* -- simulation.js` ne renvoie aucun commit, sur aucune branche lot25.
  Il n'y a ni route nommée ni test du délai lent. `PanneauEconomie.jsx`, `PanneauBatterie.jsx` et `AffectationChaines.jsx` ne sont pas touchés : ils lisent encore `resultat/` en direct.
## Facultatif
- L4 : tester le vrai câblage. Faire monter `AtelierPanneaux` avec un `builderApi` espion et attendre `ecranDesRaccourcis(true)` ; tester le compteur (M3).
- ACAL2078 : le second clic du test tombe toujours sur un bouton `disabled`, si bien que le mutant de la critique survit encore (raisonné, mutant non rejoué).
- 155d1c5ce0 garde des titres de test qui disent le contraire de ce qu'ils vérifient (« la pose vivante prime sur la servie », « suit la pose affichée »).
## Non vérifié
- Les commits hors critique L ne sont lus qu'en surface : une-version-de-pose (3835828b01 à fc93157df7), 9c00712218 (ACAL1630, un bloc), eff9e8df37, 914e6cd811, 15442007e7. Les tests de ces fichiers passent.
- Aucune preuve en direct (pas de pile). Tests Python : rien de touché.
A REPRENDRE:
- B1 `CoqueAtelier.jsx` : ne dire le brouillon que sur une modification réelle sans perdre le garde des 0 panneau (au minimum `poseLue.panneaux > 0 || modifiee === true`), puis remettre au vert `ToitureDesign.calepinage.test.jsx` (2 tests).
- B2 ACAL2075 : appliquer `LECTURE_LENTE` à la lecture qui lève le toast à l'ouverture d'Expert, nommer la route, écrire un test du délai lent (mutant « délai par défaut » qui doit rougir). Sinon, retirer la mention ACAL2075 et laisser la tâche ouverte.
