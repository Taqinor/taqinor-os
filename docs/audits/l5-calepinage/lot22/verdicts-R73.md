# Verdicts R73 — contre-vérification de `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R73.md`

Vérificateur neuf, lecture seule. Code servi : `702c2e3f5` (= main). Code lu avec `git show 702c2e3f5:<fichier>` ; corrections cherchées avec `git log --oneline origin/main..HEAD -- <fichier>` (worktree `dev-lot22`, 269 commits).
Preuves ouvertes : JSON et captures du dossier de traces R73 (j3b, j4, j5b, j6b, j7_dark, j7c, j8_dark, j9) et scripts de rejeu (`j4.mjs`, `lib.mjs`). Aucun test lancé (aucun verdict ne repose sur un test nommé).

## 1. Verdicts par tâche

| Tâche | Verdict | Preuve | Reste |
|---|---|---|---|
| ACAL1420 | SANS RÉSERVE | `j3b_site2.png` : Zone 2 « contour du pan non tracé » + « total partiel » ; `j3b.json` site1 : pan tracé à la main, surface affichée, pas de « non tracé » (coordonnées → ≈ 9,0 × 7,0 m, cohérent) ; `j3b_site3.png` : Zone 2 renseignée et total complet. | — |
| ACAL1423 | SANS RÉSERVE | `j4.mjs` l.11 recharge la page ; `j4.json` m2 = [] après rechargement ; après « Effacer » m3 `display:block`, `j4_4_efface.png` montre l'épingle + « 1 · Localisez le toit » ; L1 = L2 = L3 (même `layout_hash`, même `pin`) ; `j4_6_retrace.png` : marqueur masqué après nouveau tracé. Code : `roof-tool-pro11.ts::reset` l.2530-2534 (`reafficherEpingleApresEffacement` + `epingleAReposer`, règle ACAL1926 [x] « pin du document, sinon le lead »). | La clé `pinSource` citée par une clause n'existe pas (prémisse fausse déjà relevée dans `tri-corriger-dabord-b.md`) ; le document entier est inchangé, ce qui couvre l'intention. |
| ACAL1920 | SANS RÉSERVE | `j5b.json` : lectures du statut sur 16 s en Guidé puis Expert, seul le message d'imagerie ; `stPortrait` donne le motif du refus, en-tête inchangé à 15 panneaux ; `existant:true` et l'année présents dans le document ; captures `j5b_1/_2/_3` vues. | — |
| ACAL1438 | SANS RÉSERVE | `j6b.json` : `vis1` g et v vrais, marque 1, `memeChargement` ; `vis2` nG 0, marque 1 ; captures `j6b_1/_2/_3` vues. | — |
| ACAL1977 | SANS RÉSERVE — maquette : PROCHE | `j7_dark.json` : jeton `#0a0f2a`, fond `rgb(10,15,42)`, couche `fond-sans-imagerie` `#0a0f2a` sur Toit, Panneaux et Électrique ; `j7_dark_4_toit.png` comparé à `maq_ToitSombre.png`, `j7_dark_4_electrique.png` vu. | Écarts PROCHE : la dalle de toit 3D reste gris clair (hors clause « fond ») — observation esthétique, ne contredit aucune clause. |
| ACAL1441 | NON COCHABLE avant amendement | Toutes les clauses « Alors » vues en clair et sombre (`j7c.json`, captures `j7c_*_carte(_bas)`) : titre en premier, − et + à 44×44, Supprimer 104×44, phrase 14 px / 400 sur 1 ligne, sélecteur « Type » dans la carte (r 1385 < 1402). Mais « Preuve en direct » exige une comparaison à `Main.dc.html`, qui ne dessine ni carte « Obstacle sélectionné » ni panneau Expert (recherche Python dans la maquette : seul « Obstacles · 2 ») ; la trace écrit ABSENT ⇒ aucun verdict FIDÈLE/PROCHE possible. | Texte proposé : « Preuve en direct : PA2.3 — 1440 × 900 clair et sombre, carte obstacle mesurée (la maquette `Main.dc.html` ne dessine pas cette carte : aucune comparaison) ; verdict d'un relecteur neuf. » |
| ACAL1442 | NON COCHABLE | « Fini quand » contient « les totaux … ne se chevauchent plus » : totaux kWh / MAD NON JOUÉS (`j8_dark_3_liste.png` affiche « — »). Libellés au-dessus des champs, 4 boutons sur 2 rangées et boutons de liste vus. | Geste à rejouer quand une simulation est permise : toit 2 pans en Expert, simuler, `getBoundingClientRect` des deux totaux (aucun recouvrement). Comparaison maquette impossible aussi (même cas qu'ACAL1441) ⇒ amender la ligne « Preuve en direct » comme ci-dessus. |

Défaut R73-elec et preuves : aucune tâche PROUVÉE ci-dessus ne lit le nombre de panneaux de l'étape Électrique après un geste d'obstacle (ACAL1920 lit l'en-tête de l'outil toit, pas « proposé pour N ») ⇒ R73-elec n'a faussé aucune preuve retenue.

## 2. Tri des défauts et observations (gravité décroissante)

| Item | Tri | `fichier::symbole` | Gravité | Preuve / remarque |
|---|---|---|---|---|
| R73-elec (« proposé pour N » et ratio restent ceux d'avant l'obstacle) | RÉEL — non corrigé (`git log origin/main..HEAD -- …/EtapeElectrique.jsx` vide) | `frontend/src/features/calepinage/electrique/EtapeElectrique.jsx::ligneOnduleur` + clé `cle = { id, relecture, enregistreLe, lectureSaisie }` | Chiffre faux (et faux point bloquant) | L'étape lit `GET resultat/` = calcul serveur sur le `roof_layout` ENREGISTRÉ (`views/electrique.py::resultat` → `services/electrique.py::resultat_calepinage`) ; un geste d'obstacle ne modifie que le brouillon client et aucune clé de `cle`. **Réserve sur la trace** : « Inchangé après Enregistrer » NON PROUVÉ — `j9_5_elec_obs_enr.png` montre « Enregistrement en cours… », « Capture de la vue 3D… » et « Modifications non enregistrées » ; `o.save2` absent de `j9.json`. Rejouer : obstacle → Enregistrer → attendre la fin → relire « proposé pour N ». |
| « Aucune simulation » affirmé par la trace | FAUX (affirmation de la trace) | `backend/django_core/.../services/layout.py::simuler_apres_enregistrement` (l.806, appelé l.768) | Chiffre / message | ACAL1987 (D-ACAL-90 renversée) : chaque enregistrement du calepinage lance une simulation serveur via `transaction.on_commit`. Le garde de la trace n'annulait que les URL contenant simul/generer/devis ; le POST `layout/` passait. |
| Ligne « Simulation : P50 » | FAUX comme anomalie | `frontend/src/features/calepinage/production/BandeauProvenanceProduction.jsx` | — | Valeur = `production.total.p50_kwh` de `GET resultat/`, produite par la simulation automatique ci-dessus ; traçable. |
| ACAL1422 — double-clic ne recadre pas | RÉEL — non corrigé | `apps/web/src/scripts/roof-tool-pro11.ts` handler `map.on('dblclick')` (≈l.3002) → `close()` (l.2393) → `go3DView()` (l.2435) | Bloquant / confort | Cause non établie. L'hypothèse de la trace (le zoom double-clic de MapLibre annule l'animation) est contredite par `map.doubleClickZoom.disable()` l.1340 et `e.preventDefault()` dans le handler. |
| ACAL1422 — centrage sur tout le canevas | RÉEL — non corrigé (`vueFermetureToit.ts` : aucun commit lot22) | `apps/web/src/scripts/roofPro11/vueFermetureToit.ts::cibleFermetureToit` | Esthétique | Cadrage sur `clientWidth/clientHeight` du conteneur entier, panneau droit et rail non retranchés. |
| ACAL2042 — bande sombre en haut | RÉEL — non corrigé (`scene3d.ts` : aucun commit lot22) | cause non lue ; candidat `roofPro11/scene3d.ts` (couche `rp9-3d`, l.1519) | Esthétique (contredit la clause « aucun trait sombre sur le bord haut ») | Origine dans le code non établie. |
| Bandeau qui recouvre le « + » du zoom | DÉJÀ CORRIGÉ dans dev-lot22 | `f4b4f43b8` (R48 ACAL1830) — `53-etape-electrique.css`, `VerdictElectrique.test.jsx` | Confort | `f4b4f43b8` n'est pas ancêtre de `702c2e3f5` (code servi = avant correction). Rendu corrigé non vu. |
| « 0.5 » dans les champs de retrait | RÉEL — non corrigé | `apps/web/src/scripts/roof-tool-pro11.ts` champs retraits l.3439-3442 (`input.type='number'; input.value = String(setbacks[f.key])`) | Esthétique | Vu avec un contexte Playwright `locale:'fr-FR'` (`lib.mjs`). Affichage dans un vrai navigateur fr non vérifié. |
| Cotes répétées sur chaque pan | RÉEL — non corrigé (`cotesAretes.ts` : aucun commit lot22) | `apps/web/src/scripts/roofPro11/cotesAretes.ts::monterCotesAretes` (`contours().flatMap(cotesDesAretes).filter(unique)`) | Esthétique | Une cote par arête de chaque pan ; `unique` (ACAL1924) ne retire que les arêtes au milieu identique (1e-7). La maquette Main n'en montre que 2. |
| Étiquettes « Chaîne » sur le pan nord | DÉCISION | `apps/web/src/scripts/roofPro11/electrique3d.ts::etiquettesChaines` (ACAL1944, Lot 18) | Esthétique | Posées exprès au nord de TOUT le champ (+1,4 m), hors modules ; sur un toit 2 pans elles tombent sur le pan nord. Aucun commit lot22. |

## 3. Non vérifié
- Comportement de R73-elec après un enregistrement terminé (la trace ne le montre pas).
- Cause exacte de l'échec du double-clic (ACAL1422) et de la bande sombre (ACAL2042).
- Rendu réel de la correction `f4b4f43b8`.
- Affichage « 0.5 » vs « 0,5 » dans un navigateur réel en français.
- Aucun test front/serveur lancé ; aucun test apps/web ou serveur lancé (non requis).

## 4. Optionnel (hors constat)
- Un geste « Portrait » refusé marque quand même le brouillon « Modifications non enregistrées » (vu pendant ACAL1920).
- Dans la trace, la carte ACAL1441 est sous la ligne de flottaison tant que le panneau n'est pas défilé.
- La trace R73 a déclenché des simulations serveur malgré la consigne « aucune simulation » : élargir le garde aux POST `layout/` si la consigne doit tenir.

COCHABLES: ACAL1420=preuves-R73.md ACAL1423=preuves-R73.md ACAL1920=preuves-R73.md ACAL1438=preuves-R73.md ACAL1977=preuves-R73.md
