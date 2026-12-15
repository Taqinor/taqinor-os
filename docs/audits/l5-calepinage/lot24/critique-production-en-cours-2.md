# Contre-critique de `origin/lot24/production-en-cours` (tête c2ae92bb2) — reprise P1 + arrêt sur erreur, lot 24

Jugés : `ae16413dd` (P1, relecture clé par version de pose), `8d521fca2` (arrêt 401/403/404, espacement 5-10-20-40-60 s),
`c2ae92bb2` (tests de démontage). Lecture par `git show` (dépôt `suspicious-pasteur-9b857a`, rien modifié). Tests joués sur
des copies `git archive` dans le scratchpad (`prod` = tête de la branche, `main` = origin/main), jonction vers
`C:\dev\taqinor-nm-lot24\frontend\node_modules` (`.bin/vitest` présent, `npm-ci.log` → « added 741 packages »). Fichiers
JETABLES écrits dans la seule copie `prod` : `zzScratchSources.test.js`, `zzScratchE0.test.js`, `simulationFraiche_e0.js`
(code de e0bc8c7cf). Mutations temporaires (restaurées, vérifiées identiques par `diff --strip-trailing-cr` à la réf).

## Point 2 (décisif) — un 404 est-il un état normal pendant une simulation ? NON. Verdict : `8d521fca2` ok.
- Vue : `backend/django_core/apps/calepinage/views/electrique.py::ElectriqueActionsMixin.resultat` (`:84-140` sur la
  branche). Le seul 404 sans `?variante` est celui de `self.get_object()` (calepinage hors de
  `selectors.calepinages_visibles`). Sinon : `Response(avec_motifs_lisibles(resultat_calepinage(calepinage)))`, 200.
  `?variante` n'est jamais envoyé par la relecture (`calepinageApi.js:177` : `resultat: (id) => api.get(...resultat/)`).
- « En cours » est un CHAMP de la réponse 200, pas un statut HTTP : `services/electrique.py:2018`
  `'simulation_automatique': _simulation_auto.etat_simulation_automatique(calepinage, empreinte)`. Docstring de
  `resultat_calepinage` (`:1687`) : « ce qui n'a pas été calculé vaut null », toutes les clés toujours présentes.
- Archivé : toujours 200 (`views/calepinages.py::get_queryset` `:429`, `inclure_archives=… != 'list'`, commentaire ACAL119
  « lectures 200 avec mention archivé … jamais 404 »).
- Donc 404 = calepinage supprimé / plus visible (droit retiré, responsable changé en vue restreinte) : hors du parcours
  courant. L'arrêt sur 404 ne gèle PAS le cas courant.
- 401 : l'intercepteur `api/axios.js` (`:102-170`) rafraîchit la session et rejoue la requête ; la relecture ne voit un 401
  que si la session est réellement expirée (modale de reconnexion EN PLACE, l'écran n'est pas démonté). Après reconnexion,
  la relecture reste arrêtée : l'étape Panneaux / l'onglet Production gardent « Simulation en cours » jusqu'au prochain
  enregistrement ou au remontage. Sur e0bc8c7cf, la relecture aurait repris ; sur origin/main, elle s'arrêtait déjà sur TOUTE
  erreur (`git show origin/main:…/simulationFraiche.js` `:76-85` : `.catch(() => setEtat(null))`, plafond
  `RELECTURES_SIMULATION = 12`), et EtapePanneaux / PanneauProduction n'avaient aucune relecture (`git grep -n
  "RELECTURES_SIMULATION\|INTERVALLE_SIMULATION_MS\|relecture" origin/main -- …EtapePanneaux.jsx …PanneauProduction.jsx` →
  vide). Par rapport à la base déployée (main) : ÉGAL ou MIEUX. Aucun chiffre faux. → FACULTATIF (ne pas compter 401 parmi
  les erreurs définitives : l'intercepteur a déjà fait le travail, et la reconnexion en place mérite une reprise).
- Test de la lane : `useAtelierBoot.test.js` « une réponse %i arrête la relecture » (401/403/404) — vert dans la suite
  complète ci-dessous.

## Point 1 — `ae16413dd` (P1). Verdict : ok pour le P1 ; RÉGRESSION secondaire (deux clés pour la même pose).
- P1 corrigé. Exécuté sur `prod` : test de la lane « une relecture en vol pendant un enregistrement … » vert
  (`vitest run useAtelierBoot.test.js` → `Tests 36 passed (36)`). Chiffre d'une ancienne pose « un instant » : non.
  Scratch `SCRATCH-REENR` (enregistrement sans changer la pose, le serveur dit la simulation à jour) :
  `{"avant":27197,"instant":null,"apres":27197,"appels":2}` sur la branche, contre `{"avant":27197,"instant":27197,…}` sur
  le code de e0bc8c7cf : le P50 n'est plus présenté pour la nouvelle source avant d'être relu, puis il revient (pas de
  « en cours » pour toujours).
- Régression : les écrans montés ensemble NE donnent PAS la même version pour la même pose.
  - Total du constructeur : `pages/ventes/ToitureDesign.jsx:571` `useSimulationEtDuree(calepinageId, enregistreLe)` où
    `enregistreLe` = heure CLIENT de la réponse (`:921`, `:950` `heureReponse`, `:978` en-tête `Date`, `:1073`
    `new Date().toISOString()`) ; `null` à l'ouverture. Résumé « Avancé » : même valeur (`:1559` `rechargerLe={enregistreLe}`).
  - Étape Panneaux : `CoqueAtelier.jsx:405` `enregistreLe={derniereVersionLe || enregistreLe}`, `derniereVersionLe` =
    `versions.derniere_le` SERVEUR (`useDetailServi`, `:198`). Source = `${id}|${derniere_le}` (`EtapePanneaux.jsx:106`).
  - Les deux chaînes diffèrent dès que le détail est lu (horodatage serveur ISO vs `null` / en-tête `Date` / heure client).
    `relireResultatPartage` écrit `sourcesCourantes` à chaque appel (`simulationFraiche.js:111`) : les deux boucles se
    l'arrachent, chacune jette la réponse de l'autre (`:117`, `:178`, `EtapePanneaux.jsx:116`), et la mise en commun
    (« jamais deux requêtes en même temps ») ne joue plus.
  - Exécuté (`zzScratchSources.test.js` sur `prod` : `useSimulationEtDuree` réel + copie littérale de
    `EtapePanneaux.jsx:104-118`, réponse du serveur lente de 3 s, simulation finie à 60 s, 150 s simulées) :
    même source → `{"appels":9,"maxEnVol":1,"divergence":0}` ; sources différentes →
    `{"appels":18,"maxEnVol":2,"divergence":5}` (de 67 à 71 s : Total = 27 197 kWh, étape Panneaux = « Simulation en
    cours ») ; les deux finissent à 27 197. Même scénario sur le code de e0bc8c7cf (`zzScratchE0.test.js`) :
    `{"appels":9,"maxEnVol":1,"divergence":0}` dans les deux cas, chiffre affiché à 64 s au lieu de 67 s.
  - Portée : deux fois plus de lectures de `resultat/` (lecture lente, ACAL1905) tant que la simulation tourne, et quelques
    secondes (≤ un tour) où le Total montre le P50 pendant que la bande dit « en cours ». Aucun chiffre faux, aucun état
    figé (le Total écoute les publications ; la bande rattrape au tour suivant). Le test de la lane « deux écrans … une
    seule requête » ne le voit pas : il donne la même source aux deux écrans.
  - PanneauProduction (`:528-530`, sans source) suit `sourceCourante` : il subit le même arrachement s'il est monté avec
    l'étape Panneaux (lecture, non rejoué).
- Twin non traité (hors de ces commits, préexistant sur main) : `EtapeResultats.jsx:499` publie toute `data` de son
  `useResource` (clé `id` seule) et l'écouteur de `useSimulationEtDuree` (`:171-173`) l'estampille de la source COURANTE :
  une lecture d'EtapeResultats partie avant un enregistrement et revenue après serait acceptée comme fraîche. Lecture, non
  rejoué → FACULTATIF.

## Point 3 — tests existants réajustés. Verdict : légitime, pas d'affaiblissement.
- `EtapePanneaux.test.jsx` « un échec réseau puis un succès » : deux `mockRejectedValueOnce` puis succès. Nouvelle cadence :
  échec à 5 s, reprise +10 s (15 s, échec), reprise +20 s → succès à 35 s. `tours(1)` + `tours(8)` = 45 s ≥ 35 s ; l'ancien
  `tours(4)` (25 s) ne l'atteint plus. L'assertion finale (P50 du contrat affiché) est inchangée ; un code qui s'arrête sur
  échec reste rouge.
- `PanneauProduction.test.jsx` « relit l'état jusqu'à la fin » : 15 × 5 s = 75 s, un échec → un intervalle de 10 s →
  14 lectures exactement. `avant + 14` reste au-dessus de l'ancien plafond (12) : discriminant.
- `beforeEach` de PanneauProduction ajoute `resultat.mockReset()` : ôte la fuite d'ordre signalée au lot précédent, chaque
  test pose son mock après.

## Point 5 — tests de démontage. Verdict : ok, discriminants.
Mutation dans `prod` : `simulationFraiche.js:53` `return () => { vivant = false; … clearTimeout … }` → `return () => {}`,
chaque fichier joué seul `-t "démontage"` :
- `useAtelierBoot.test.js` → `× au démontage, la relecture s’arrête` `expected 7 to be 3`.
- `EtapePanneaux.test.jsx` → `× O-7 — démontage : plus aucun appel, plus aucun minuteur` `expected 9 to be 3`.
- `PanneauProduction.test.jsx` → `× au démontage, la relecture s'arrête` `expected 6 to be 3`.
Fichier restauré (`diff --strip-trailing-cr` vs `git show` : identique) ; `useAtelierBoot.test.js` complet sur `prod` :
`Tests 36 passed (36)`.

## Point 4 — tests instables sous charge, chacun joué SEUL (`-t`, `--testTimeout=60000`, `--reporter=verbose`)
Mesures avant le redémarrage (machine très chargée) puis après (machine libre). Temps = durée du test lui-même.

| Test | Branche (`prod`) | origin/main |
|---|---|---|
| useAtelierBoot ACAL1946 « créé, quitté, rouvert » | ✓ 10 396 ms (chargée) | ✓ 11 608 ms (chargée) |
| ToitureDesign.test.jsx « … beforeunload armé » | ✓ 5 839 ms (chargée) | ✓ 4 310 ms (chargée) |
| ToitureDesign.calepinage « la barre « Enregistrer » précède … » | ✓ 1 227 ms (chargée) | ✓ 827 ms (chargée) |
| ToitureDesign.calepinage T4-U4-015 | × 8 286 ms, × 14 130 ms (chargée) ; ✓ 5 342 ms, ✓ 9 204 ms (libre) | ✓ 8 672 ms (chargée) ; ✓ 6 687 ms (libre) |

- T4-U4-015 a échoué 2 fois sur 2 sur la branche sous charge : `TestingLibraryElementError: Unable to find role="button"
  and name /Enregistrer le calepinage/` — c'est le `findByRole(…, { timeout: 5000 })` écrit DANS le test
  (`ToitureDesign.calepinage.test.jsx:795`), pas le délai de vitest. Machine libre : vert 2 fois sur 2 (5,3 s et 9,2 s).
  Main : vert 2 fois sur 2 (8,7 s chargée, 6,7 s libre). Cause plausible : délai interne de 5 s dépassé par une machine
  saturée ; la branche n'y introduit pas d'attente réelle : ni ce fichier de test ni `ToitureDesign.jsx` ne changent
  (`git diff --stat origin/main origin/lot24/production-en-cours -- frontend` : ni l'un ni l'autre), et T4-U4-015 ne sert
  aucun `resultat` « en cours », donc la boucle `useRelectureTantQueSimulation` n'y démarre pas (`enCours` faux). Je ne
  peux pas exclure un écart de quelques centaines de ms (deux échecs côté branche, aucun côté main, échantillon minuscule) :
  NON PROUVÉ dans un sens ni dans l'autre. Le défaut de fond (délai de 5 s codé dans le test, à 5-9 s de durée sur une
  machine libre) est le même sur main → FACULTATIF, hors branche.
- ACAL1946 : aucune différence imputable à la branche (10,4 s vs 11,6 s chargée). La lane a vu 20 s : charge.
- Aucune minuterie réelle introduite par la branche dans ces tests : les tests neufs de la branche utilisent tous
  `vi.useFakeTimers` (diff `e0bc8c7cf..c2ae92bb2`, `useAtelierBoot.test.js:199-293`).
- Suites complètes de la branche, machine libre, un fichier à la fois (`prod`, `--testTimeout=60000`) :
  `PanneauProduction.test.jsx` → `Tests 114 passed (114)` (92,9 s) ; `EtapePanneaux.test.jsx` → `Tests 125 passed (125)`
  (40,8 s) ; `ToitureDesign.calepinage.test.jsx` → `Tests 94 passed (94)` (279,6 s, dont T4-U4-015) ;
  `useAtelierBoot.test.js` → `Tests 36 passed (36)`.

## Verdicts
- `ae16413dd` : ok pour le P1 (réponse d'une pose dépassée ni publiée ni rangée ; pas d'ancien chiffre présenté comme à jour ;
  pas d'« en cours » pour toujours après un enregistrement). Régression secondaire R1 ci-dessous.
- `8d521fca2` : ok. 404 n'est pas un état du parcours ; vis-à-vis de main, égal ou mieux.
- `c2ae92bb2` : ok, les trois tests de démontage rougissent sans le nettoyage.
- Tests réajustés : légitimes (conséquence arithmétique de l'espacement, assertions finales intactes).

### R1 — JUSTESSE (non bloquant) — deux versions pour la même pose : la mise en commun se défait
Voir Point 1 : `ToitureDesign.jsx:571` (heure client) et `CoqueAtelier.jsx:405` → `EtapePanneaux.jsx:106` (heure serveur
`derniere_le`) donnent deux `source` différentes pour la même pose ; `simulationFraiche.js:111` les fait alterner.
Mesuré : 2 × plus de lectures de `resultat/` (2 en vol), ≈ 5 s où le Total affiche le P50 et la bande « Simulation en
cours », chiffre final retardé d'un tour. Aucun chiffre faux, aucun état figé. Piste : une seule notion de version (par ex.
l'étape Panneaux passe à `relireResultatPartage` la même `enregistreLe` que le Total, ou la version devient un compteur
d'enregistrement publié par la coque), et la bande écoute `ecouterResultat` comme le Total ; test : deux écrans aux
`enregistreLe` différents → une seule requête en vol.

## Facultatif
- 401 : ne pas l'arrêter (l'intercepteur rafraîchit déjà ; après la modale de reconnexion EN PLACE, la relecture devrait
  reprendre) ; et dire en clair « la simulation n'est plus suivie, rouvrez l'atelier » au lieu de garder « Simulation en
  cours » après un arrêt sur 403/404.
- Un 400 (`_REFUS_DE_LECTURE`) est rejoué toutes les 60 s indéfiniment (non définitif selon `erreurDefinitive`) : rare.
- `EtapeResultats.jsx:499` publie une lecture sans version ; l'écouteur de `useSimulationEtDuree` l'estampille de la source
  courante (préexistant sur main, lecture non rejouée).
- `ToitureDesign.calepinage.test.jsx:795` (et `:226`, `:384`, `:1281`) : `findByRole(…, { timeout: 5000 })` interne, alors
  que le test dure 5-9 s sur machine libre → rouge intermittent sous charge, sur main comme sur la branche.

## Non couvert
- Aucun rendu dans un vrai navigateur ; R1 prouvé sur `useSimulationEtDuree` réel + copie littérale de la relecture de
  `EtapePanneaux.jsx:104-118`, pas sur l'écran monté. PanneauProduction monté avec l'étape Panneaux : lecture seule.
- Pas d'eslint joué. Backend de la branche non revu (seule la vue `resultat` et ses 404 ont été lus).
- `ToitureDesign.test.jsx` complet non joué (seul « beforeunload armé »).

LOT 24 : entre — le P1 est corrigé et prouvé, l'arrêt sur 404 ne touche pas le parcours courant (la vue `resultat` répond 200 pendant une simulation), les quatre suites touchées sont vertes ; R1 coûte des requêtes en double et ≈ 5 s de décalage, sans chiffre faux ni état figé, et la branche reste strictement meilleure que main.
A REPRENDRE: 1. frontend/src/features/calepinage/atelier/coque/etapes/EtapePanneaux.jsx:106 + frontend/src/features/calepinage/atelier/coque/CoqueAtelier.jsx:405 + frontend/src/features/calepinage/atelier/simulationFraiche.js:111 — une seule version de pose partagée par le Total (ToitureDesign.jsx:571) et l'étape Panneaux (aujourd'hui heure client vs derniere_le serveur), la bande écoute les publications, test « deux écrans aux enregistreLe différents → une requête en vol, aucun décalage » (non bloquant, lot 25).
