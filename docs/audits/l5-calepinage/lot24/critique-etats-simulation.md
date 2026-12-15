# Critique de `origin/lot24/etats-simulation` (tête 94af1295e), lot 24

Jugés : `0dccb418d` (O-7, relecture sans plafond) et `94af1295e` (mémoire de « Le plus de panneaux »). Critique d'origine :
`origin/main:docs/audits/l5-calepinage/lot22/critique-lot23-etats-simulation.md` (J1, point 6). Lecture par `git show` ;
tests lancés sur une copie `git archive` de la branche dans le scratchpad (aucun checkout, aucun fichier produit modifié).
Abrégé : `B` = `origin/lot24/etats-simulation`. `S` = copie scratch.

## Bloquant

### J1 — JUSTESSE — le jumeau de la relecture garde le plafond de 60 s : deux chiffres de production sur l'atelier
- `B:frontend/src/features/calepinage/atelier/simulationFraiche.js::useSimulationEtDuree` (`:106`) : relit `resultat/`
  au plus `RELECTURES_SIMULATION` = 12 fois × 5 s = 60 s, et s'arrête net au premier échec réseau (`:109`, `catch` → état
  vide, aucun minuteur). C'est exactement J1 de la critique d'origine, non repris ici.
- Écrans qui en dépendent (`git grep useSimulationFraiche\|useSimulationEtDuree B -- frontend/src`, hors tests) :
  `pages/ventes/ToitureDesign.jsx:571` → `builderApi.majChiffrage(chiffrageAvecSimulation(...))` (case « Production » du
  Total du constructeur) et `atelier/ResumeAtelier.jsx:39` (résumé de la feuille « Avancé »).
- La relecture neuve de l'étape Panneaux ne publie rien : `grep -c publierResultat EtapePanneaux.jsx` (B) → `0` ; les seuls
  publieurs sont `CoqueAtelier.jsx:173` (lecture à l'enregistrement) et `EtapeResultats.jsx:499`. Donc après une simulation
  de plus de 60 s (la lane dit ~2 min), la bande de l'étape Panneaux affiche le P50 simulé (corrigé par 0dccb418d) pendant
  que le Total du constructeur et le résumé « Avancé » restent sur l'estimation, jusqu'au prochain enregistrement.
- Lecture de code, non rejoué à l'écran. Attendu : un seul chiffre. Piste : publier le résultat relu par
  `useRelectureTantQueSimulation` (`publierResultat`, que `useSimulationEtDuree` écoute déjà par `ecouterResultat`), ou
  retirer la borne de `simulationFraiche.js:106` avec la même boucle.

### J2 — JUSTESSE — `94af1295e` : la mémoire n'est invalidée que par le module ; un toit modifié garde l'ancien chiffre
- `B:.../panneaux/constructeur.js::lireConstructeur` (`:201-202`) : `memoireValable` compare seulement `module.valeur` et
  `figures.watt`. Le point 6 de la critique d'origine citait « changer de module (plus grand) OU DE RETRAIT » et attendait
  « ce qui tient MAINTENANT (`besoin.tiennent` × `figures.watt`) ».
- Preuve exécutée (test scratch ajouté à la copie `S`, retiré ensuite) : « Le plus de panneaux » posé (20 × 710 W, tiennent
  20), puis même module, toit agrandi : `data-tiennent` 30, pose 12 × 710 W.
  `npx vitest run EtapePanneaux.test.jsx -t SCRATCH` → `SCRATCH-MAX=Le plus de panneaux20 panneaux · 14,20 kWc · ≈ 105 %
  de la consommation`, `1 failed` (attendu « 30 panneaux · 21,30 kWc »). Même cause pour retraits, orientation, autre pan.
- Piste : la mémoire ne vaut que si `avant.memoire.max.panneaux === besoin.tiennent` (quand `tiennent` est connu), en plus
  du module.

## Constats par question

1. `0dccb418d` — ok sur son périmètre (hors J1 jumeau).
   - Tests : sur `S` (code de B) `-t "O-7|plus de panneaux"` → `Tests 14 passed | 109 skipped`. Sur `S` avec
     `EtapePanneaux.jsx` de `0dccb418d^` : `3 failed | 2 passed` — « toujours en cours » `expected 2 to be greater than or
     equal to 5` (`:1253`), « échec réseau » ne lit jamais l'état final (`:1270`). Rouges pour la bonne raison.
   - Boucle sans fin : le serveur ne borne PAS à 600 s sur le chemin direct. `simulation_auto.py` (branche
     `origin/lot24/simulation-en-cours`) : `DUREE_MARQUEUR_S = 24 * 3600` (`:57`), `en_cours` = job `BackgroundJob`
     QUEUED/RUNNING (`_job_du_marqueur`). Les 600 s sont ceux du marqueur de ventes (`ventes/conception/receivers.py:45`),
     donc du seul chemin moteur (`_travail_du_moteur_en_cours`). Un job RUNNING figé est passé en échec après
     10 × `CELERY_TASK_TIME_LIMIT` (180 s) = 30 min (`core/tasks.py:738-750`) ; un job resté QUEUED n'a aucun balai
     (aucun `statut=BackgroundJob.STATUT_QUEUED` hors tests) → jusqu'à 24 h d'appels toutes les 5 s tant que l'étape est
     montée. L'écran dit alors ce que dit le serveur (« en cours ») : aucun chiffre faux → FACULTATIF.
   - Appels empilés : non. Le tour suivant n'est planifié qu'après `await relireRef.current()` (`EtapePanneaux.jsx:108-109`
     sur B) ; `useResource.refetch` ne rejette jamais (son `catch` avale) et ignore les réponses périmées (`runIdRef`).
   - Mise à jour après démontage : non. `vivant=false` + `clearTimeout` au nettoyage ; une réponse en vol est ignorée par
     `useResource` (`mountedRef`).
   - Onglet en arrière-plan : aucune pause sur `visibilitychange` ; le navigateur ralentit les minuteurs mais les appels
     continuent → FACULTATIF.
   - Pourquoi le test de démontage échoue AUSSI sur l'ancien code : il n'échoue pas sur le démontage. Lancé seul sur
     l'ancien code (`-t "démontage"`) → `1 passed`. En suite, il casse à son PREMIER `waitFor('Simulation en cours')`
     (`:1279`, AVANT `unmount`) : le test précédent (« échec réseau ») empile deux `mockRejectedValueOnce` ; l'ancien code
     n'en consomme qu'un (il se fige après l'échec) ; `afterEach` fait `vi.clearAllMocks()` (efface les appels, pas la file
     des `Once`) ; le 1er `resultat()` du test suivant reçoit donc le second rejet → pas de données → pas de bande. Le
     test n'est pas faux ; il n'est simplement pas discriminant (l'ancien code nettoyait déjà son minuteur) et il dépend
     de l'ordre → FACULTATIF.
2. `94af1295e` — partiel (J2). Le cas module passe (inclus dans les 14 verts ci-dessus).
3. `simulationFraiche.js:106` — même défaut, non traité : J1.

## Facultatif
- Plafond de sécurité côté client (ex. arrêt + phrase « la simulation ne répond plus, relancez-la » après N minutes) pour le
  cas job QUEUED orphelin, et pause quand `document.hidden`.
- Test de démontage : `mockReset` (ou `resetAllMocks`) dans `afterEach` pour ôter la dépendance à l'ordre.
- `memoireValable` compare deux lectures successives : une lecture transitoire `watt = null` (« — ») efface la mémoire pour
  de bon (repli sur `parTenue`, pas de chiffre faux).

A REPRENDRE: 1. frontend/src/features/calepinage/atelier/simulationFraiche.js:106 (+ EtapePanneaux.jsx useRelectureTantQueSimulation) — le Total du constructeur et le résumé « Avancé » doivent recevoir le P50 final d'une simulation de plus de 60 s ou après un échec réseau (publier le résultat relu, ou même boucle sans borne) ; 2. frontend/src/features/calepinage/atelier/coque/etapes/panneaux/constructeur.js:201 — invalider memoire.max quand besoin.tiennent ne vaut plus memoire.max.panneaux (toit, retraits, orientation, pan), avec un test « même module, toit agrandi ».
