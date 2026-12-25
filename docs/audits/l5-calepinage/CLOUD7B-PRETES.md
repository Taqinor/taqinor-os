# Cloud 7b — tâches prêtes à juger (24/12/2026)

Branche `lot69/cloud7b-suite`, ouverte depuis `origin/lot69/base-73b` (b8fbad3093). Rien n'est coché dans le plan.
Lettres rendues par des juges neufs (Opus) : A = toutes les clauses tenues par un test nommé, exécuté, qui mord ;
B = il reste un écran ou la CI ; D = défaut ; F = impossible à juger d'ici.

## Prêtes à juger

| Tâche | Lettre | Commit(s) | Test qui mord | Ce qui reste |
|---|---|---|---|---|
| ACAL2150 | A | 2ff1dcaf99, 2187be2277 | `test_acal_ecart_devis`, `EtapeSchema.test.jsx`, cartes du Copilote ; 5 mutations rouges | rien |
| ACAL2153 | A | 4ab953be3e | `test_calx145_parametres_simulation` | rien |
| ACAL2154 | A | 75584e4cea | `test_cal178_dxf` | rien |
| ACAL2155 | A | f291e2d91e | `test_pret_a_envoyer`, `PretAEnvoyer.test.jsx` | le mot « provisoire » était « à arbitrer » |
| ACAL2156 | A | 307570faf7 | `test_cal175_sorties` | rien |
| ACAL2160 | A | 540bbefb1d | `PanneauOptimiser.test.jsx` | rien |
| ACAL2161 | A | 2e355b9762 | `test_calx317_rapport_ombrage` | le texte de la tâche cite un test disparu |
| ACAL2171 | A | 0cbf96c09c | `EtapeSchema.test.jsx` | rien |
| ACAL2172 | A | aeef41e8d6 | `test_cal211_plan_pose` | rien |
| ACAL2162 | B | 30852ae14f, e43edad6c0, e803b377da | `test_cal211_plan_pose` (109 tests) ; 7 mutations rouges sur 7 | impression d'un vrai plan de pose, CI |
| ACAL2164 | B | 242f8a45f3 | `allerRetourDocument.test.ts` | trois points d'écran (anneau Largeur, « Terminer le tracé », colonne Règle) |
| ACAL2165 | B | b66c4d4201 | `obstaclesUi.test.ts` | cadrage téléphone 390 × 844 à l'écran |
| ACAL2169 | B | eb98f77d1f | `BandeauxCoque.test.jsx`, spec e2e cas (b) | CI |
| ACAL2170 | B | 2b7c61e28a | `frontend/e2e/calepinage-mesures-hauteurs.spec.js` (4 passés, rouge à 12 px et 120 px) | CI (job e2e non joué sur cette tête) |
| ACAL1828 | B | 2fa69b23fd | `barreActionsBureau.test.mjs` | planche v1 / v2 / réel à l'écran |

Tests seuls (déjà construites dans la base, jugées A sans commit ici) : ACAL1641, 1917, 2144, 2146, 2152, 2158, 2159, 2163, 2167,
2174, 2175, 2176, 2177. ACAL1831 : B (planche 1440 × 900 ; « 343 V par temps froid » absent de l'écran).

## Pas prêtes

- ACAL2149 — F : la liste en lecture seule est prouvée (`52cfc7e792`) ; la montrer au fondateur est un geste humain.
- ACAL2173 — F : « 50 lignes en moins de 5 s sur la pile de revue » non prouvé d'ici (banc : 0,11 à 0,14 s, 11 requêtes).
  Les deux écarts au corps du texte sont tranchés par D-ACAL-365 (prise par l'orchestrateur, à confirmer) : la liste répète le
  verdict de l'ouverture du dossier ; un devis à blanc par ligne coûterait 2 250 requêtes pour 50 lignes (plafond 12).
- ACAL1286, ACAL1346 : attendent le lot 80 (commits sur `lot69/cloud7-taches`) ; WebKit absent du banc.
- ACAL1347 : aucune mesure hors charge possible ici (médiane relevée 216 ms pour un plafond de 200).
- Non prises : tâches GATED (ACAL464, 487, 765, 2147, 2148), acceptations en direct, ACAL2166 (cloud 2), ACAL2178 (pompe), ACAL1426 (geste CI).

## Ce qui est exécuté, ce qui est raisonné

Exécuté par l'orchestrateur à chaque repli : les `check_*` demandés, `check_forme_code`, `check_test_placement`,
`check_duplicats_litteraux`, flake8, `lint-imports` (22 contrats tenus), les modules Django touchés sur vraie base, vitest et
node:test des fichiers touchés, `garde_rendu.py`.
Jamais exécuté : la suite Django entière, le job e2e de la CI, WebKit, un écran sur la pile de revue.

## À savoir à l'assemblage

- `VERSION_RENDU` passe de 5 à 6 ici (ACAL2150, ACAL2162 ; empreinte 6f99fa3b…f000). Cinq autres branches `lot69/*` portent un
  autre 6 : l'assemblage devra sans doute prendre 7 et regeler.
- `test_acal_liste_forme::test_tri_titre_suit_le_nom_affiche_sans_casse_ni_accents` est rouge sur le banc, y compris sur la base
  non modifiée (piste : base C.UTF-8, sans migrations). À vérifier en CI.

## Défauts vus hors des tâches (à inscrire)

- Plan de pose : 45 chevauchements entre une valeur de cote et un texte de repère de chantier (les repères sont dessinés après
  les cotes ; 49 avant). Un trait de rappel couché sur la rive est invisible : 2 cas sur 24 000, dont un trompeur.
- 501 valeurs sur 12 000 sortent du cadre sans trait de rappel mais à moins de 4 mm de leur cote : lu comme « contre sa cote » ;
  à trancher si la clause exige un trait pour toute valeur hors cadre.
- L'écart avec PVGIS (autre grandeur) peut encore s'écrire « 0,0 % » (`TuilesResultat.jsx`, `rapport/synthese.py`).
- En Expert, après le premier coin, la rangée « Longueur / Largeur / Créer le toit » reste affichée environ une seconde.
- La remise du rapport (`remettre-document`) reste synchrone, hors promesse d'ACAL2174.
