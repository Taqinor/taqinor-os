PRÊT À JUGER 789c08823d

# Rapport cloud8 — preuves en direct du calepinage

Branche `lot69/cloud8-preuves`, tête du code `789c08823d`. Produit joué : `origin/main` `f0d34ca399` (lots 82 et 83 fusionnés
dans la branche, sans conflit). Aucune tâche cochée, aucun fichier du produit modifié, aucune PR. PVGIS bouchonné (réponse
figée) : aucun chiffre de production n'est prouvé, seulement des écrans, phrases, états et égalités. Données de démonstration
seulement.

Enregistrement : `docs/audits/acceptation/ACAL/2026-12-25-f0d34ca39.md` (`couvre:` = les 27 tâches « PROUVÉE » ci-dessous).
Sorties brutes : `docs/audits/acceptation/ACAL/traces/2026-12-23-cloud8/sorties-f0d34ca39/` (rejeu complet de 13 specs,
144 étapes ; puis rejeux partiels `rejeu-b` specs coupées, `rejeu-c` six specs corrigées, `rejeu-f` acal13). Traces Playwright
des étapes rouges : `…/playwright-f0d34ca39/`.

## Verdict par tâche (sha joué f0d34ca399 pour toutes)

### Proposées « cochable » (toutes les étapes vertes au dernier rejeu de chaque spec)
ACAL792, ACAL813, ACAL1253, ACAL1298, ACAL1311, ACAL1314, ACAL1641, ACAL1713, ACAL1917, ACAL2052, ACAL2150, ACAL2152,
ACAL2153, ACAL2154, ACAL2161, ACAL2162, ACAL2163, ACAL2165, ACAL2167, ACAL2170, ACAL2171, ACAL2172, ACAL2173, ACAL2174,
ACAL2175, ACAL2176, ACAL2177.

Huit d'entre elles étaient rouges ou instables au rejeu complet et sont vertes après correction du PARCOURS (cause lue dans
la trace par un relecteur, produit inchangé). À relire avant de cocher :
- ACAL2173 : l'étape bureau retirait une clé d'un dossier sans la remettre, l'étape téléphone relisait 49 lignes sur 50.
- ACAL2167 : l'oracle comparait aussi la phrase d'aide sous le champ, hors promesse. Elle n'est plus comparée, l'écart est
  imprimé. C'est une comparaison rétrécie : à valider par l'orchestrateur. Le parcours à toutes clauses (`acal21`) était vert.
- ACAL1917 : l'expression exigeait l'ordre panneaux, kWc, % ; la carte écrit le % en premier.
- ACAL1641 et ACAL2165 : « − » puis « + » ramenait la pose à l'état enregistré, le bouton « Enregistrer » disparaissait (voulu).
- ACAL2052 : capture lancée pendant la navigation vers la copie.
- ACAL1253 : la pose d'essai (17 panneaux, 9 raccordés) faisait écarter l'onduleur par la règle D-ACAL-217 ; pose de 16
  raccordée en entier. La phrase de la tâche ne porte pas la réserve « s'il convient » : à trancher.
- ACAL1713 : première lecture du schéma prise pendant le recalcul (mention « Provisoire »).
- ACAL2170 : la page restait ouverte pendant la suppression du dossier d'essai (404 relevé par l'oracle dur).
Dossiers équivalents (les calepinages cités par les tâches n'existent pas en démonstration) : ACAL1917, ACAL1641.

### Défaut du produit (rouge, fichier et symbole)
- ACAL2158 : « 1.1 KW » à l'écran, virgule française absente — `frontend/src/features/calepinage/PompagePanel.jsx` (~l.776).
- ACAL2159 : étude horaire à 20° « supposée » au lieu des 25° saisis — `apps/ventes/domain/inclinaison_residentielle.py::plan_du_devis`.
- ACAL2166 : la consigne du tracé bouge de 6,4 px au téléphone — `BandeauxCoque.jsx`. Les autres clauses sont vertes.
- ACAL2146 : la confirmation de l'assistant dit « corrigé en place » — `agent_actions.py` (`PUBLIER_DEVIS.confirm_summary`). Écran et variante verts.
- ACAL2164 : « 1 posés », « 1 panneaux » — `affichageErp.ts`, `chiffresVariante.ts`, `constructeur.js::accorderNote`. Les autres clauses sont vertes.
- ACAL2178 (nouveau, établi à ce tour) : après la mise à jour du devis, l'atelier pose encore « Quel matériel garder ? »
  jusqu'à « J'ai lu » ou un rechargement, alors que le serveur compte 0 écart —
  `frontend/src/features/calepinage/BoutonDevis.jsx::syncConfirmee` et `commun/EcartsDevis.jsx::EcartsDevis` (pas de relecture
  des écarts après `sync-devis`). Le parcours `acal21` est vert parce qu'il rouvre l'atelier avant de regarder.
- ACAL2088 : le toit occupe 29 % de la carte au cadrage — `cadrageToit.ts::cadrerALaFermeture`. Huit autres rejeux verts.
- ACAL1312, ACAL1835 : 28 commandes visibles à la tablette pour 22 au plus.
- ACAL700 : « Renseigner » donne le focus à « Nom » — `ResultatIncomplet.jsx::ficheDuPanneau`, `lienManque.js`, `StockList.jsx` (~l.1071).

### À arbitrer (rouge par le libellé, comportement voulu dans le code)
- ACAL2160 : le refus en mode Expert omet « (mode Expert) » — `PanneauOptimiser.jsx` (~l.295).
- ACAL935 : cadre « 5 points » pour 3 attendus (commit 02b77c0646).
- ACAL2035 (et ACAL1956, ACAL1755 portées par la même étape) : la tâche met `/proposal` hors champ.

### Partielles ou non jouées
- ACAL815 (valeur d'exemple dépendante de PVGIS) et ACAL1280 (`Tuile` sans consommateur) : étapes vertes, clauses incomplètes, hors `couvre:`.
- ACAL2144, ACAL2155 : attendent PVGIS réel. WebKit, téléphone réel, imagerie satellite, page publique : non jouables ici.
- Les tâches ouvertes sans parcours n'ont pas été commencées.

## Contrôles lancés sur e8aecb8598 (789c08823d n'y ajoute que des images ; sorties complètes : `…/sorties-f0d34ca39/controles/`)
```
$ python scripts/check_forme_code.py … : check_forme_code : OK — forme du code conforme (C20).
$ python scripts/check_test_placement.py … : check_test_placement : ÉCHEC — 15 fichier(s) de test mal placé(s)
$ python scripts/check_test_determinism.py … : Test-determinism guard: no sleeps / unfrozen live-clock assertions found.
$ python scripts/check_acceptation.py … : OK — toute tâche cochée à preuve est couverte ou en dette gelée.
$ python scripts/codemap_fingerprint.py … : docs/CODEMAP.md structure fingerprint OK (888952ab0068e0b2d30a3e6be74e5c05e87fa6d0d5a3ce45f05b565aa4b0db5b).
$ npx eslint e2e/acceptation/ : rc=0, aucune sortie
```
- `check_test_placement.py --base origin/main` refuse (rc=1) : 15 fichiers de test neufs, aucune tâche cochée ne les cite. Attendu :
  cette session ne coche rien. Il passe dès qu'une tâche cochée porte « Nouveau dossier car : » avec un chemin de `frontend/e2e/acceptation/` (essayé localement).
- `check_forme_code.py` passe depuis la coupe d'`acal21` et `acal22` en `acal24` et `acal25` (aucune ligne de parcours changée ; mêmes rouges avant et après).
- Lancés sur 8774adf521 (fusion du lot 83), non relancés depuis : `node --test "src/**/*.test.mjs"` rc=0 (4 767 tests, 0 échec, 1 sauté) et `node --test src/features/calepinage/budget.test.mjs` rc=0.
- `garde_rendu.py` non lancé : il garde le rendu du rapport, que la branche ne touche pas.

## Réserves
- Les parcours CAL221 et CALX1 changés au lot 83 ne sont pas repris dans mes specs ; le tableau est identique du lot 81 au lot 83 à deux étapes près, aucun alignement n'a été nécessaire.
- 17 images de trace citées par l'enregistrement manquent ou sont vides (étapes au téléphone, 1641, 2052, 2165) et ne sont pas commitées ; les captures par tâche sont dans `docs/audits/acceptation/ACAL/captures/`.
- Traces Playwright absentes pour 11 étapes rouges du rejeu complet (nom de dossier tronqué).
- `power.larc.nasa.gov` est refusé par le réseau de la session et n'est pas bouchonné.

## Étapes par tâche (dernier résultat de chaque étape)

### ACAL700 — 0 verte(s), 2 rouge(s)
- `acal19` · P76.resultat-incomplet · ROUGE · « Renseigner » donne le focus au coefficient de température Pmax
- `acal23` · P81.resultat-incomplet · ROUGE · expect(received).toEqual(expected) // deep equality

### ACAL792 — 2 verte(s), 0 rouge(s)
- `acal19` · P76.fenetres-batterie · vert
- `acal23` · P81.fenetres-batterie · vert

### ACAL813 — 2 verte(s), 0 rouge(s)
- `acal19` · P76.optimiser-mois · vert
- `acal23` · P81.optimiser-mois · vert

### ACAL815 — 2 verte(s), 0 rouge(s)
- `acal19` · P76.pompage-reservoir · vert
- `acal23` · P81.pompage-reservoir · vert

### ACAL935 — 0 verte(s), 3 rouge(s)
- `acal19` · P76.a-completer · ROUGE · résumé vs cadre « À compléter : 5 points (toutes les étapes) »
- `acal23` · P81.a-completer-sans-materiel · ROUGE · sans matériel, « Générer le devis » rend le cadre du devis
- `acal23` · P81.a-completer · ROUGE · expect(received).toEqual(expected) // deep equality

### ACAL1253 — 1 verte(s), 0 rouge(s)
- `acal20` · P76.copie-onduleur · vert

### ACAL1280 — 2 verte(s), 0 rouge(s)
- `acal20` · P76.pieces-coque · vert
- `acal23` · P81.pieces-coque · vert

### ACAL1298 — 1 verte(s), 0 rouge(s)
- `acal18` · P75.panneaux-bureau · vert

### ACAL1311 — 1 verte(s), 0 rouge(s)
- `acal20` · P76.demarrage-rapide · vert

### ACAL1312 — 0 verte(s), 1 rouge(s)
- `acal18` · P75.panneaux-tablette · ROUGE

### ACAL1314 — 2 verte(s), 0 rouge(s)
- `acal20` · P76.montrer-client · vert
- `acal23` · P81.montrer-client · vert

### ACAL1641 — 4 verte(s), 0 rouge(s)
- `acal17` · C7.1641-passage1 · vert
- `acal17` · C7.1641-passage2 · vert
- `acal22` · P81.ACAL1641-survol-passage1 · vert
- `acal22` · P81.ACAL1641-survol-passage2 · vert

### ACAL1713 — 1 verte(s), 0 rouge(s)
- `acal20` · P76.schema-sans-norme · vert

### ACAL1755 — 0 verte(s), 1 rouge(s)
- `acal22` · P81.ACAL2035-rapport · ROUGE

### ACAL1835 — 0 verte(s), 1 rouge(s)
- `acal18` · P75.panneaux-tablette · ROUGE

### ACAL1917 — 2 verte(s), 0 rouge(s)
- `acal15` · C7.1917 · vert
- `acal22` · P81.ACAL1917-cartes · vert

### ACAL1956 — 0 verte(s), 1 rouge(s)
- `acal22` · P81.ACAL2035-rapport · ROUGE

### ACAL2035 — 0 verte(s), 2 rouge(s)
- `acal17` · C7.2035 · ROUGE · expect(received).toEqual(expected) // deep equality
- `acal22` · P81.ACAL2035-rapport · ROUGE

### ACAL2052 — 1 verte(s), 0 rouge(s)
- `acal17` · C7.2052 · vert

### ACAL2088 — 8 verte(s), 2 rouge(s)
- `acal18` · P75.rejeu-retraits · vert
- `acal18` · P75.rejeu-report · vert
- `acal18` · P75.rejeu-soleil · vert
- `acal18` · P75.rejeu-cadrage · ROUGE · expect(received).toEqual(expected) // deep equality
- `acal18` · P75.rejeu-toit-sombre · vert
- `acal25` · P81.ACAL2088-retraits · vert
- `acal25` · P81.ACAL2088-report · vert
- `acal25` · P81.ACAL2088-soleil · vert
- `acal25` · P81.ACAL2088-cadrage · ROUGE
- `acal25` · P81.ACAL2088-toit-sombre · vert

### ACAL2146 — 5 verte(s), 2 rouge(s)
- `acal15` · C7.2146 · vert
- `acal15` · C7.2146-assistant · ROUGE · le résumé de confirmation ne dit pas le contraire du geste
- `acal15` · C7.2146-V3 · vert
- `acal22` · P81.ACAL2146-ecran · vert
- `acal22` · P81.ACAL2146-variante · vert
- `acal22` · P81.ACAL2146-assistant · ROUGE
- `acal22` · P81.ACAL2146-version3 · vert

### ACAL2150 — 2 verte(s), 0 rouge(s)
- `acal15` · C7.2150 · vert
- `acal24` · P81.ACAL2150-ecart-arrondi-zero · vert

### ACAL2152 — 1 verte(s), 0 rouge(s)
- `acal15` · C7.2152 · vert

### ACAL2153 — 1 verte(s), 0 rouge(s)
- `acal13` · L73.2153 · vert

### ACAL2154 — 2 verte(s), 0 rouge(s)
- `acal11` · L73.2154-SANS · vert
- `acal11` · L73.2154-AVEC · vert

### ACAL2158 — 0 verte(s), 2 rouge(s)
- `acal13` · L73.2158 · ROUGE · virgule française à l’écran
- `acal24` · P81.ACAL2158-phrases-pompage · ROUGE

### ACAL2159 — 0 verte(s), 2 rouge(s)
- `acal12` · L73.2159-CHAMP-AU-SOL · ROUGE · étude horaire : l’inclinaison saisie du champ au sol, jamais une supposée
- `acal21` · P81.ACAL2159-devis-champ-au-sol · ROUGE

### ACAL2160 — 4 verte(s), 2 rouge(s)
- `acal12` · L73.2160-DEVIS · vert
- `acal12` · L73.2160-OPTIMISER · vert
- `acal12` · L73.2160-OPTIMISER-EXPERT · ROUGE · le refus nomme le mode
- `acal21` · P81.ACAL2160-refus-devis · vert
- `acal21` · P81.ACAL2160-refus-optimiser · vert
- `acal21` · P81.ACAL2160-refus-optimiser-expert · ROUGE

### ACAL2161 — 1 verte(s), 0 rouge(s)
- `acal11` · L73.2161 · vert

### ACAL2162 — 1 verte(s), 0 rouge(s)
- `acal11` · L73.2162 · vert

### ACAL2163 — 1 verte(s), 0 rouge(s)
- `acal15` · C7.2163 · vert

### ACAL2164 — 12 verte(s), 2 rouge(s)
- `acal17` · C7.2164-LISTE · vert
- `acal17` · C7.2164-RELEVE · vert
- `acal17` · C7.2164-TRACE-BUREAU · vert
- `acal17` · C7.2164-TRACE-TEL · vert
- `acal17` · C7.2164-FIXATION · vert
- `acal17` · C7.2164-ACCORDS · ROUGE · un pan qui ne tient qu’un panneau
- `acal17` · C7.2164-KWC · vert
- `acal22` · P81.ACAL2164-liste · vert
- `acal22` · P81.ACAL2164-releve · vert
- `acal22` · P81.ACAL2164-trace-bureau · vert
- `acal22` · P81.ACAL2164-trace-tel · vert
- `acal22` · P81.ACAL2164-fixation · vert
- `acal22` · P81.ACAL2164-accords · ROUGE
- `acal22` · P81.ACAL2164-kwc · vert

### ACAL2165 — 10 verte(s), 0 rouge(s)
- `acal17` · C7.1641-passage1 · vert
- `acal17` · C7.1641-passage2 · vert
- `acal17` · C7.2165-OBSTACLES · vert
- `acal17` · C7.2165-ESTOUEST · vert
- `acal17` · C7.2165-MONTRER · vert
- `acal22` · P81.ACAL1641-survol-passage1 · vert
- `acal22` · P81.ACAL1641-survol-passage2 · vert
- `acal22` · P81.ACAL2165-obstacles · vert
- `acal22` · P81.ACAL2165-estouest · vert
- `acal22` · P81.ACAL2165-montrer · vert

### ACAL2166 — 10 verte(s), 2 rouge(s)
- `acal14` · L73.2166-PHOTO · vert
- `acal14` · L73.2166-MONTANTS · vert
- `acal14` · L73.2166-SOLEIL · vert
- `acal14` · L73.2166-TITRE · vert
- `acal14` · L73.2166-TRACE · ROUGE · la consigne n’a pas bougé à l’écran (haut)
- `acal14` · L73.2166-TRACE-BUREAU · vert
- `acal21` · P81.ACAL2166-photo-hors-ligne · vert
- `acal21` · P81.ACAL2166-montants-vue-client · vert
- `acal21` · P81.ACAL2166-piste-soleil · vert
- `acal21` · P81.ACAL2166-titre-1100 · vert
- `acal21` · P81.ACAL2166-consigne-trace-telephone · ROUGE
- `acal21` · P81.ACAL2166-consigne-trace-bureau · vert

### ACAL2167 — 6 verte(s), 0 rouge(s)
- `acal14` · L73.2167-AUTO · vert
- `acal14` · L73.2167-NEUF · vert
- `acal14` · L73.2167-MAIN · vert
- `acal21` · P81.ACAL2167-voir-pan-auto · vert
- `acal21` · P81.ACAL2167-pan-neuf · vert
- `acal21` · P81.ACAL2167-voir-pan-a-la-main · vert

### ACAL2170 — 2 verte(s), 0 rouge(s)
- `acal13` · L73.2170 · vert
- `acal18` · P75.resultats-mois · vert

### ACAL2171 — 3 verte(s), 0 rouge(s)
- `acal13` · L73.2171-BUREAU · vert
- `acal13` · L73.2171-TEL · vert
- `acal13` · L73.2171-ZERO · vert

### ACAL2172 — 2 verte(s), 0 rouge(s)
- `acal11` · L73.2172-BUREAU · vert
- `acal11` · L73.2172-TEL · vert

### ACAL2173 — 7 verte(s), 0 rouge(s)
- `acal13` · L73.2173-BUREAU · vert
- `acal13` · L73.2173-TEL · vert
- `acal18` · P75.liste-BUREAU · vert
- `acal18` · P75.liste-TEL · vert
- `acal18` · P75.ancienne-simulation · vert
- `acal24` · P81.ACAL2173-liste-bureau · vert
- `acal24` · P81.ACAL2173-liste-telephone · vert

### ACAL2174 — 2 verte(s), 0 rouge(s)
- `acal11` · L73.2174-BUREAU · vert
- `acal11` · L73.2174-TEL · vert

### ACAL2175 — 2 verte(s), 0 rouge(s)
- `acal12` · L73.2175-BUREAU · vert
- `acal12` · L73.2175-TEL · vert

### ACAL2176 — 2 verte(s), 0 rouge(s)
- `acal14` · L73.2176-TEL · vert
- `acal14` · L73.2176-BUREAU · vert

### ACAL2177 — 2 verte(s), 0 rouge(s)
- `acal12` · L73.2177-BUREAU · vert
- `acal12` · L73.2177-TEL · vert

### ACAL2178 — 6 verte(s), 2 rouge(s)
- `acal12` · L73.2178-GARDER-DEVIS · vert
- `acal12` · L73.2178-GARDER-CALEPINAGE · vert
- `acal12` · L73.2178-OUVERTURE · vert
- `acal16` · L74.2178-ONDULEUR-DEVIS-BATTERIE-CALEPINAGE · ROUGE
- `acal16` · L74.2178-ONDULEUR-CALEPINAGE-BATTERIE-DEVIS · ROUGE
- `acal21` · P81.ACAL2178-garder-devis · vert
- `acal21` · P81.ACAL2178-garder-calepinage · vert
- `acal21` · P81.ACAL2178-ouverture · vert

### P102-01 — 5 verte(s), 0 rouge(s)
- `acal16` · L74.P102-01-SUPERPOSES · vert
- `acal16` · L74.P102-01-DEVIS-APPROBATEUR · vert
- `acal16` · L74.P102-01-DEVIS-NON-APPROBATEUR · vert
- `acal16` · L74.P102-01-CORRIGE · vert
- `acal16` · L74.P102-01-COTE-A-COTE · vert

### P102-12 — 2 verte(s), 0 rouge(s)
- `acal16` · L74.P102-12-SIGNE-RESEAU · vert
- `acal16` · L74.P102-12-SIGNE-HYBRIDE · vert

### R104-9 — 2 verte(s), 0 rouge(s)
- `acal16` · L74.R104-9-POSE-NON-ENREGISTREE · vert
- `acal16` · L74.R104-9-APRES-ENREGISTREMENT · vert

### R105-7 — 2 verte(s), 0 rouge(s)
- `acal16` · L74.R105-7-MEME-CHAMP · vert
- `acal16` · L74.R105-7-CHAMPS-DIFFERENTS · vert

