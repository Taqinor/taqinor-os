# Critique de la lane `lot23/etats-simulation` (lot 22, 06/12)

Jugés : `736f7c407` (O-2), `008abf4ae` (O-1), `2ea160838` (O-7), `b5787f2c7` (ACAL1829). Lu par `git show <sha>` et
`git show origin/lot23/etats-simulation:<chemin>` ; aucun checkout. Abrégé : `B` = `origin/lot23/etats-simulation`.

## Bloquant

### R1 — RÈGLE — `2ea160838` : hook `data-testid` neuf hors contrat, la garde des hooks passe au rouge
- `EtapePanneaux.jsx:643` (B) ajoute `data-testid="cal-puce-simulation-en-cours"`, absent d'`ALL_HOOKS`
  (`frontend/src/features/calepinage/e2eHooks.test.mjs`) et d'`E2E_HOOKS.md` (où `cal-puce-simulation-incomplete` est
  déclaré, `E2E_HOOKS.md:1139`).
- Preuve : `git archive B frontend/src/features/calepinage | tar -x -C <scratch>/es-arch` puis
  `node --test .../e2eHooks.test.mjs` → `✖ aucun data-testid="cal-*" hors contrat … hooks hors contrat :
  cal-puce-simulation-en-cours (atelier/coque/etapes/EtapePanneaux.jsx), cal-calage-calque-manquant (PlanImporteCalage.jsx)`,
  `pass 2 / fail 1`. Même commande sur `origin/dev-lot23` : `pass 3 / fail 0`. (Le second hook vient d'une autre lane.)
- Le message du commit (« 3 fichiers, 271 tests passés ») n'a pas lancé cette garde.
- Attendu : le hook déclaré dans `ALL_HOOKS` + `E2E_HOOKS.md`, même commit.

### J1 — JUSTESSE — `2ea160838` : la relecture s'arrête à 60 s, l'écran promet un chiffre qui ne viendra pas
- `simulationFraiche.js:10-11` (B) : `RELECTURES_SIMULATION = 12`, `INTERVALLE_SIMULATION_MS = 5000` → 12 × 5 s = 60 s
  couverts. La lane écrit elle-même que la simulation dure « ~2 min » (`lot23/etats-simulation.md`, titre O-7).
- `EtapePanneaux.jsx:98-108` (B, `useRelectureTantQueSimulation`) : à `n >= 12` l'effet ne pose plus de minuterie ;
  `simulationEnCours` reste celui de la dernière lecture (`en_cours: true`), donc `PuceResume` (`:622`) garde
  « Simulation en cours : la production simulée de la pose enregistrée s'affichera ici à sa fin. » SANS plus jamais relire
  `resultat/` (seul autre déclencheur : un nouvel `enregistreLe`, `:125`). Il ne retombe pas sur « à refaire », il reste figé.
- Même figement après UNE lecture en échec réseau : `useResource.refetch` (`hooks/useResource.js`, `catch` → `setError`)
  ne change pas `data`, l'effet (dépendance `resultat`) ne se relance pas.
- Geste : enregistrer une pose dont la simulation (chemin direct, `en_cours: true`) dure > 60 s ; rester sur l'étape
  Panneaux. Attendu : la production simulée apparaît à la fin (ou l'écran dit qu'il a cessé d'attendre et quoi faire).
  Obtenu (lecture du code) : « Simulation en cours … s'affichera ici à sa fin » indéfiniment. Non rejoué à l'écran.
- Le test `O-7 — la simulation finie est relue d'elle-même` ne couvre qu'UNE relecture (le mock passe au résultat frais
  avant la première minuterie) : ni la borne ni l'après-borne ne sont testées.

## Constats par question

1. O-2 (`736f7c407`) — ok.
   - P50 caché exactement quand `poseModifiee(id)` : `useSimulationEtDuree` (`simulationFraiche.js:113`) et la puce
     (`EtapePanneaux.jsx:723`, `publiee`/`incomplete` à `null`). Le drapeau : `CoqueAtelier.jsx:376` =
     `enregistrement.modifiee || ecartAuServi` ; `enregistrement.modifiee` vient de `ToitureDesign.jsx:1510`
     (`sceneModifiee`), sondé toutes les 1,5 s (`:509-513`) par `sceneEstModifiee` (`:383-392`) = empreinte
     `empreinteSansVue(serializeLayout())` ≠ empreinte de référence.
   - Annulation jusqu'à l'état enregistré : même document → même empreinte → `modifiee` faux → P50 rendu
     (`publierPoseModifiee(id,false)`). Clic de sélection / survol / vue : hors document (`empreinteSansVue`, commentaire
     « regarder le soleil, choisir un pan : pas une modification », `:378`) → pas de faux positif. Lecture de code ; non rejoué.
2. O-1 (`008abf4ae`) — ok, limites dites.
   - (a) 0 = 0 : `totalPose` rend `{panneaux:0}` (`surfacePose.js:320`), serveur 0 ou `None` → pas d'écart (`CoqueAtelier.jsx:367`),
     « Enregistré » s'affiche. Relecture en échec : `:201` → `lu:false` → `hydratee:false` (`:372`) → `BarreEnregistrement`
     montre le bouton « Enregistrer le calepinage » actif, sans « Enregistré » ni message. Pas bloqué (le geste existe), mais
     aucune phrase ne dit pourquoi l'état a disparu → FACULTATIF.
   - (b) même nombre, autre disposition : passe la garde (« Enregistré » + P50 d'une autre pose). La cause O-1 (`tailleAuto`)
     ne pose que sur un document à 0 → ne produit pas ce cas ; aucun cas courant reproduit → FACULTATIF (la lane l'écrit).
   - (c) refus de la garde : « Modifications non enregistrées » + bouton « Enregistrer le calepinage » — clair, actionnable.
3. O-7 (`2ea160838`) — partiel (J1, R1).
   - (a) La bande n'a aucun bouton ; le texte « Relancez-la » est tu pendant `en_cours`. « Générer le devis »
     (`CoqueAtelier.jsx:422`, `devisPossible`) n'est pas lié à `en_cours` : préexistant, hors lane, non creusé. Relance à
     l'étape Résultats (`EtapeResultats.jsx:546` `enCours`) : préexistant, non vérifié en détail.
   - (b) voir J1 : 60 s < ~120 s.
   - (c) pas de fuite : nettoyage `clearTimeout` (`EtapePanneaux.jsx:107`), réponse après démontage ignorée
     (`useResource.js`, `mountedRef`).
4. Tests : tous existent et passent par le vrai chemin (coque montée, `calepinageApi` simulé). Aucune assertion retirée :
   `git show <sha> -- '*.test.*' | grep '^-[^-]'` → rien pour `736f7c407`/`008abf4ae` ; pour `2ea160838` une seule ligne,
   remplacée par une assertion plus stricte (espaces normalisés). Hook neuf non déclaré : R1.
5. ACAL1829 (`b5787f2c7`) — la note tient : `git merge-base --is-ancestor 6b6a2624a origin/main` → vrai ; tests
   `R82 O7 …` à `EtapePanneaux.test.jsx:422` et `:431` (B).
6. `memoire.max` — défaut RÉEL, préexistant (pas introduit par la lane), JUSTESSE à ouvrir en tâche :
   - Où : `etapes/panneaux/constructeur.js:199` (`memoire.max` gardé de lecture en lecture, jamais invalidé) et
     `EtapePanneaux.jsx:365` (`figuresMax = max ? figures : (memoire.max ?? parTenue)`).
   - Geste : étape Panneaux, choisir « Le plus de panneaux » (ex. 20 panneaux · 8,00 kWc) ; choisir une autre carte ;
     changer de module (plus grand) ou de retrait.
   - Attendu : la carte « Le plus de panneaux » dit ce qui tient MAINTENANT (`besoin.tiennent` × `figures.watt`).
   - Obtenu (code) : l'ancien « 20 panneaux · 8,00 kWc » tant que l'étape reste montée. Non rejoué.

## Facultatif
- O-2 : jusqu'à 1,5 s (période du sondage) le P50 reste affiché après un geste.
- O-2/O-1 : `ecartAuServi` alimente aussi `sceneModifiee` ; si `totalPose` et `mesures_du_document` divergent un jour sur un
  document, le P50 serait caché en permanence. Règles alignées d'après `surfacePose.js:295` (ACAL1749) ; non prouvé.

A REPRENDRE: 2ea160838
