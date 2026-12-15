# Critique de `origin/lot24/production-en-cours` (tête e0bc8c7cf) et `origin/lot24/releve-cotes` (tête cdb7a1c50), lot 24

Lecture par `git show` ; tests lancés sur des copies `git archive` dans le scratchpad (`prod` = tête de production-en-cours,
`base` = même tête avec `PanneauProduction.jsx` de `82f918ccb^`, `simulationFraiche.js` et `EtapePanneaux.jsx` de
`db0bccdad^`, `constructeur.js` de `cfc623c89^` ; `main` = origin/main ; `releve` = tête de releve-cotes), jonction vers
`C:\dev\taqinor-nm-lot24\frontend\node_modules` (installation terminée : `npm-ci.log` → « added 741 packages in 18m »),
retirée ensuite par `cmd /c rmdir`. Aucun fichier du produit modifié. Deux fichiers de test JETABLES écrits dans les seules
copies scratch : `zzScratchRace.test.js`, `zzScratchReleve.test.js`.

## A — production-en-cours

### Bloquant

#### P1 — JUSTESSE — `relireResultatPartage` reprend une lecture partie AVANT l'enregistrement : le P50 de l'ancienne pose reste affiché, la relecture s'arrête
- `prod:frontend/src/features/calepinage/atelier/simulationFraiche.js::relireResultatPartage` (`:83-92`) met en commun la
  lecture en vol par calepinage SEUL (`lecturesEnVol` clé = `String(calepinageId)`), sans tenir compte de l'enregistrement.
  `useSimulationEtDuree::lire` (`:142-147`) range ce qu'elle reçoit sans regarder si la source a changé (`setEtat` avec
  `cle: calepinageId`) ; l'ancien code avait `if (annule) return` (diff `db0bccdad`, ligne retirée `-      if (annule) return`).
- Appelant de production : `pages/ventes/ToitureDesign.jsx:571` (`useSimulationEtDuree(calepinageId, enregistreLe)` →
  `builderApi.majChiffrage(chiffrageAvecSimulation(...))`, case « Production » du Total du constructeur).
- Preuve exécutée (`prod`, `vitest run .../zzScratchRace.test.js`) : lecture 1 « en cours » ; relecture 2 en vol (lente) ;
  `rerender` avec un nouvel `enregistreLe` (enregistrement 2) ; la relecture 2 répond le P50 frais du document 1 (11 111).
  Sortie : `SCRATCH-RACE appels avant S2 = 2 ; apres rerender S2 = 2 ; apres 4 tours = 2 ; p50 affiche = 11111` →
  `AssertionError: expected 11111 to be null`. Donc : aucune lecture n'est partie après l'enregistrement 2, le Total montre
  « simulation à jour » avec le P50 de la pose précédente, et la relecture s'arrête (enCours faux pour la nouvelle source)
  alors que la simulation de la pose 2 tourne. Même lecture périmée PUBLIÉE (`publierResultat`) à `CoqueAtelier`
  (`useResultatServi`, `:181` → « Simulation à jour · HH:MM ») et au résumé « Avancé ».
- Fenêtre : la relecture doit être en vol pendant l'enregistrement ET la simulation 1 finir juste avant (rare, mais
  `resultat/` peut être lent : ACAL1905). Régression de ce lot : avant `db0bccdad`, chaque source lisait de son côté et la
  réponse d'une source quittée était jetée.
- Piste : une lecture en vol n'est reprise que pour la MÊME source (clé `calepinage|enregistreLe`, ou numéro de génération
  bumpé à chaque enregistrement) ; `lire` ignore une réponse dont la source n'est plus la courante ; ne publier que ce qui a
  été lu après le dernier enregistrement. Test : celui du scratch ci-dessus (rouge aujourd'hui).

### Constats par question

1. Relecture sans plafond — s'arrête-t-elle toujours ? Cadence 5 s (`INTERVALLE_SIMULATION_MS`), un tour planifié après la
   fin du précédent (jamais deux en vol).
   - Finie / échouée : oui. Serveur : `en_cours` = job QUEUED/RUNNING ou travail du moteur en cours
     (`simulation_auto.py::etat_simulation_automatique`, branche) ; un job FAILED n'est plus « en cours ». Exécuté : le test
     « plus de 12 relectures … le P50 arrive à la fin » vérifie l'arrêt (`lues` inchangé après 3 tours) — vert sur `prod`.
   - Périmée (nouvel enregistrement) : nouvelle source, nouvelle boucle ; mais voir P1.
   - Démontage : oui (`vivant=false` + `clearTimeout`) ; trois tests verts sur `prod`.
   - 404 (calepinage supprimé), 403, 500 persistants : NON. Le `catch` avale tout, `enCours` ne change pas : un appel toutes
     les 5 s tant que l'écran est monté, et la phrase « Simulation en cours » reste. Exécuté (scratch `SCRATCH-404`) :
     `appels apres 150 s = 31`. Aucun chiffre faux → FACULTATIF.
   - 401 (session expirée) : `api/axios.js` ouvre la fenêtre de reconnexion sans démonter l'écran ; chaque tour refait un
     GET 401 + une tentative de rafraîchissement (promesse partagée) jusqu'à reconnexion. Pas de boucle serrée → FACULTATIF.
   - Onglet en arrière-plan : aucune pause `visibilitychange` ; seul le ralentissement des minuteurs du navigateur joue →
     FACULTATIF (déjà dit au lot précédent).
   - Job resté QUEUED sans balai : jusqu'à 24 h (`DUREE_MARQUEUR_S`), déjà dit dans `critique-etats-simulation.md`.
2. `relireResultatPartage`, état de module : clé par calepinage → pas de fuite d'un calepinage à l'autre ; la promesse en
   vol est libérée dans un `finally` (`:89`) y compris sur échec (test « un échec réseau … la lecture suivante repart » vert,
   rouge sur `base`) ; deux écrans montés ensemble reçoivent le même résultat (test « deux écrans … une seule requête » vert ;
   chacun `await` la même promesse + `publierResultat`). Entre tests : les entrées se vident à la résolution ; ids distincts
   (3001-3005, 7) → pas de fuite observée. Le défaut est l'absence de notion d'enregistrement : P1.
   - Note : l'écouteur de `useSimulationEtDuree` (`:137`) met à jour `etat` mais pas `enCours` : quand un autre écran publie
     la fin, ce hook fait encore UNE relecture avant de s'arrêter (sans effet visible).
3. `cfc623c89` — ok pour panneaux et kWc. Toit agrandi : test vert sur `prod`, rouge sur `base` (`× … ne garde pas l'ancien
   plafond quand le toit change (même module) 4137ms`). Toit rétréci, même module : `tiennent` 15 ≠ mémoire 20 → mémoire
   invalidée → `parTenue` (15 × watt) (`EtapePanneaux.jsx:354-358`) ; si la pose suit le plafond, `max` vrai → chiffres
   vivants. Autre module : invalidé par `module.valeur` / `watt` (test « changement de module » vert). Résidu (lecture,
   non rejoué) : même nombre qui tient mais orientation ou pan changés → la mémoire garde la part « ≈ x % de la
   consommation » (`part(fig)` lit `fig.couverture`, `:302`) de l'ancienne pose. Voir FACULTATIF (à trancher).
4. Les nouveaux tests rougissent-ils sans le correctif ? Exécuté sur `base`, `-t "Lot 24 / O-7|PUBLIÉE|toit change|démontage"` :
   `Tests 9 failed | 3 passed`. Rouges : useAtelierBoot « plus de 12 relectures », « le résultat relu … publié »,
   « deux écrans … », « un échec réseau de la relecture partagée » ; EtapePanneaux « relecture … PUBLIÉE », « toit change » ;
   PanneauProduction « dit Simulation en cours … », « relit l'état jusqu'à la fin ». Non discriminants (verts sans le
   correctif) : useAtelierBoot « au démontage, la relecture s'arrête » (vert sur `base`), EtapePanneaux « O-7 — démontage »
   (vert sur `base`), PanneauProduction « au démontage, la relecture s'arrête » : rouge en suite sur `base` mais pour une
   autre raison (le `mockRejectedValueOnce` du test précédent fuit : « Production indisponible ») ; lancé SEUL sur `base` :
   `Tests 1 passed`. Ce test dépend donc de l'ordre (le correctif `e0bc8c7cf` n'a traité qu'`EtapePanneaux.test.jsx`) →
   FACULTATIF. Aucun test affaibli : `e0bc8c7cf` ajoute un `mockReset()` dans `servir()`, tous les tests qui posent un
   mock de `resultat` le font après `servir()` (grep des lignes 98-1320).
   Tête : `prod`, mêmes fichiers `-t "O-7|plus de panneaux"` → `Tests 19 passed | 220 skipped` ; useAtelierBoot
   `-t "O-7|T4-X2-006|ACAL1946|…"` → 12 passed.
5. ACAL1946 (« créé, quitté, rouvert ») : VERT partout. `main` : `vitest run useAtelierBoot.test.js` → `Tests 23 passed (23)`.
   `prod` : `✓ … créé, quitté, rouvert … 6830ms`. CI : le push sur main (run 49435416909) a SAUTÉ `frontend-vitest-shard` ;
   en revanche la file de fusion 49447251008 (main b41ddcea3 + PR 1660, sans changement sous `features/calepinage`) l'a
   joué : shard 4 `✓ src/features/calepinage/atelier/useAtelierBoot.test.js (23 tests) 1082ms`. Le dépassement de 20 s de
   la lane est un effet de la machine chargée (ou des modules endommagés), pas du code.

## B — releve-cotes

Exécuté sur `releve` : `vitest run ReleveVisite.test.jsx zzScratchReleve.test.js -t "ACAL1836|SCRATCH"` → `Tests 12 passed`,
dont les trois tests neufs (jour 5/10/11 cm, aucun pan rectangulaire, « vues de dessus » — celui de la tâche 3 tourne et
passe). Appelant unique : `ReleveVisite.jsx:238` (`cotesDuToit`).
- Discriminant (lecture) : sans `a50268404`, le cas 10 cm donne 8,7 (8,6 + 0,1) et `enLongueur(0.1)` 12,5 → le test rougit.
- Cas contestés, exécutés (`releveTelephone.js::cotesDuToit`) :
  `{"troisPans9cm":"12.9 x 12.4","decale10cm":"12.5 x 8.6","decale50cm":"null x null","jour10_05":"12.4 x 8.6",
  "jour10_1":"12.4 x 8.6","jour10_2":"12.4 x 8.7","jour15":"12.4 x 8.7","grille2x2":"12.4 x 8.6"}`.
  - 3 pans séparés de 9 cm : chaque jour est ignoré (18 cm cumulés non comptés) — conforme à la lettre de la décision
    (« un jour … entre deux pans ») ; le cumul n'y est pas traité → à confirmer par le fondateur (FACULTATIF).
  - Jour ignoré sur un axe, pans décalés sur l'autre : 10 cm de décalage → l'étendue garde le décalage (12,5), comme avant ;
    50 cm → plus de rectangle d'ensemble (`null`, contrôle d'aire à 2 % inchangé). Pas de régression.
  - Marge de 1 mm : 10,1 cm est traité comme ≤ 10 cm (`jour10_1` → 8,6) ; 10,2 cm compté. Écart de 1 mm à la lettre de
    la décision, sans effet mesurable (cotes au décimètre, dessin bien moins précis) → FACULTATIF.
- Message « aucun pan rectangulaire » : dit ce qui ne va pas (aucun pan dessiné n'est un rectangle), quoi faire (« Mesurez
  sur place »), sans nom technique ni numéro → conforme D-ACAL-228. Affiché seulement si `cotesDuToit` rend `null` et qu'au
  moins un pan a des sommets (un toit vide ne le dit pas : testé).
- « vues de dessus » : présent aux trois endroits (testé).

## Facultatif
- Relecture : arrêter (et le dire en clair) sur 404/403, et sur un 5xx répété ; pause quand `document.hidden`.
- `PanneauProduction.test.jsx` « au démontage » : non discriminant et dépendant de l'ordre (même remède que `e0bc8c7cf` :
  `mockReset` du mock `resultat` avant de le servir). Les deux autres tests « démontage » ne sont pas discriminants non plus.
- `cfc623c89` : la mémoire garde la part de consommation de l'ancienne pose quand seuls l'orientation ou le pan changent à
  nombre égal (lecture ; à trancher : la part servie dépend de la production).
- Relevé : 3 pans et plus — dire si les jours cumulés doivent être plafonnés ; la phrase « Aucune cote reprise … Mesurez sur
  place » reste affichée après une saisie ; un toit de pans rectangles qui ne forment pas un rectangle (en L) laisse
  Longueur et Largeur vides sans phrase (hors tâche).

## Non couvert
- Aucun rendu dans un vrai navigateur ; ToitureDesign.jsx et ResumeAtelier.jsx non montés (P1 prouvé sur le hook qu'ils
  appellent). Pas d'eslint joué. Backend de la branche (5 fichiers sous `backend/`) non revu.

A REPRENDRE: 1. frontend/src/features/calepinage/atelier/simulationFraiche.js:83 (relireResultatPartage) et :142 (useSimulationEtDuree.lire) — une lecture en vol partie avant un enregistrement ne doit pas servir la nouvelle source : clé de mise en commun par calepinage ET enregistrement (ou génération), réponse ignorée si la source a changé, pas de publication d'une lecture périmée ; ajouter le test « relecture en vol pendant un enregistrement » (aujourd'hui : p50 de l'ancienne pose affiché, plus aucune relecture).
