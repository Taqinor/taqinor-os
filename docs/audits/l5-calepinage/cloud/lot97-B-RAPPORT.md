# Lot 97, cloud B (écran) : rapport

Branche `lot97/cloud-b-ecran`, partie de `origin/lot96/fiches-relecteurs` (`125d416da5`), puis `origin/dev-lot96` fusionnée (`7574fe0eaf`). Aucune PR, aucune fusion vers `main`, aucune coche, rien dans `backend/`, base de mesures et images de référence non réécrites.

## À savoir avant d'assembler

1. **La garde `check_forme_code.py` est rouge sur trois fichiers de plus de 2 000 lignes**, tous pour des lignes demandées par ce lot. Il faut une « Exception C20 » (ou un budget) sur les lignes cochées :
   - `frontend/e2e/calepinage-mesures-ecran.spec.js` : + 51 lignes (le cas « bouton en trop » d'ACAL1286) ;
   - `frontend/e2e/calepinage-parcours.spec.js` : + 9 lignes (CALX130, CAL221) ;
   - `frontend/src/features/calepinage/production/PanneauProduction.test.jsx` : + 34 lignes (le test d'ACAL1833 ; c'est le fichier de test existant du composant).
2. **ACAL1720 : le serveur a deux changements à faire**, que je n'ai pas touchés (détail à la tâche 1).
3. **Plan de pose en Paysage (tâche 6) : non traité.** Les numéros et les repères + / − sont dessinés par le serveur.
4. **Rien n'est joué sous WebKit** (absent de ce conteneur) : la correction d'ACAL482 n'a pas été exécutée.
5. **La tâche 1 (ACAL1720) a deux commits** (la lane a ajouté un second commit pour la garde de forme, sans amender). La tâche 6, suite de la 5, partage son correctif CSS avec elle.

## Commits

| Tâche | Commit | Fichiers |
|---|---|---|
| 1. ACAL1720 | `3c4481d572`, `26cf39c06f` | `apps/web/src/scripts/roofPro11/{numerotation,prefill,survolModules,scene3d,context,types}.ts`, `roof-tool-pro11.ts`, `numerotation.test.ts`, `cablageHooks2.test.ts`, `frontend/…/atelier/useAtelierBoot.js`, `electrique/EtapeElectrique.jsx` |
| 2. ACAL1833 | `9e08524b7c` | `production/PanneauProduction.test.jsx` |
| 3. ACAL1286 | `0a770e0e7d` | `e2e/calepinage-mesures-ecran.spec.js`, `e2e/calepinage-parcours.spec.js`, `e2e/helpers.js` |
| 4. ACAL1312 | `e4ef485fb4` | `e2e/calepinage-atelier-telephone.spec.js` |
| 5. Défauts vus par H | `8a67558f69` | `roofPro11/obstaclesUi.ts` et son test, `styles/calepinage/50-coque-atelier.css`, `SelecteurRattachement.jsx` et son test, `e2e/calepinage-studio.spec.js` |
| 6. Défauts vus par G | `70b6d299c3` | `e2e/calepinage-studio.spec.js` |
| 7. L96F-1, L96F-6 | `3622bc3add` | `generator/hooks/useConceptionEcran.js`, `DevisGeneratorPaybackMoteur.test.jsx`, `commun/ecartsDevis.js`, `commun/EcartsDevis.jsx`, `atelier/coque/projet.js`, `atelier/coque/AtelierCoque.jsx`, `AtelierPanneaux.test.jsx` |
| Aperçu qui attend le lead (lot 96) | `0bcaa2b65d` | ré-application de `9393ac1c04` par-dessus son retrait `40f5c8fbf8` |

Gardes à la tête : eslint vert sur tous les fichiers changés ; `check_test_placement` OK ; `check_frontend_query_params` OK (1 146) ; `check_forme_code` rouge sur les trois fichiers du point 1, rien d'autre.

## Le commit du lot 96 sorti puis ré-appliqué (demande du 02/01)

`npx vitest run src/pages/ventes/DevisGeneratorPaybackMoteur.test.jsx`, en entier, sur ma pile (node_modules du lock de la branche) :

| État | Sortie |
|---|---|
| après la fusion de `origin/dev-lot96` (commit retiré) | `Test Files 1 passed (1) · Tests 35 passed (35)` |
| commit ré-appliqué (`0bcaa2b65d`) | `Test Files 1 passed (1) · Tests 36 passed (36)` |
| avec la tâche 7 | `Test Files 1 passed (1) · Tests 37 passed (37)` |

Aucun rouge sur « rejeu 25 » ici, avec ou sans le commit. Suite élargie après la tâche 7 (`src/pages/ventes`, `src/features/ventes`, `AtelierPanneaux.test.jsx`, `atelier/coque`, `commun`) : `Test Files 192 passed (192) · Tests 3014 passed (3014)`.

## 1. ACAL1720 (D-ACAL-426, D-ACAL-427) : numéros des panneaux

Construit par une lane, relu par moi, intégré par cherry-pick.

- « Câblé » = les lignes servies dont la source est « affectation manuelle », plus les lignes à la main devenues périmées (`affectation_obsolete`). Des chaînes automatiques ne protègent plus rien : un pan entièrement reposé repart de 1.
- Les numéros des places quittées d'un pan câblé à la main voyagent avec le document, dans une nouvelle clé racine `memoireNumerotation` (par pan, emplacement → numéro). Une place qui retrouve sa pose retrouve son numéro, même après enregistrement et réouverture.
- Tests (fichier existant `numerotation.test.ts`), rouge d'abord : `2 failed | 53 passed (55)` (13…18 au lieu de 1…6 ; 23…34 au lieu de 1…12). Vert après. Rejoués par moi après intégration : `numerotation`, `cablageHooks2`, `obstaclesUi`, `prefill` : `Test Files 4 passed · Tests 413 passed`. La lane rapporte tout `roofPro11` vert (61 fichiers, 2 777 tests) ; je ne l'ai pas rejoué en entier.

**Le serveur doit changer (non touché) :**
- `backend/django_core/apps/calepinage/contract_samples/roof_layout_v2.schema.json` : déclarer `memoireNumerotation`. La racine accepte déjà les clés inconnues (`additionalProperties: true`), donc l'enregistrement ne la refuse pas.
- `backend/django_core/apps/calepinage/services/layout.py` : la ranger avec `plafondsNumerotation` dans `CLES_VOLATILES`, et la conserver à la restauration d'une version ou d'une variante retenue (même fonction que les plafonds).

**Non vérifié :** rien à l'écran ; que le serveur rende la clé telle quelle après enregistrement ; que `resultat` serve bien `affectation_obsolete` dans tous les cas. Limite : un dossier déjà renuméroté (91…162, 163…252) ne retrouve pas ses anciens numéros, la mémoire commence avec ce code.

**À rejouer à l'écran (1440 × 900) :**
- Dossier aux chaînes automatiques (le 1378 du relecteur) : « Couvrir la facture », Enregistrer, deux fois ⇒ 1 à 6 au document et page 2 du plan de pose.
- Dossier NEUF câblé à la main, 90 panneaux : Paysage, Enregistrer, rouvrir ⇒ numéros après 90 ; Portrait, Enregistrer, rouvrir ⇒ 1 à 90 aux mêmes places, câblage juste.
- Retirer un panneau ⇒ son numéro reste vacant. Dossier sans chaîne ⇒ 1 à N.

## 2. ACAL1833 (D-ACAL-428)

Test ajouté dans `PanneauProduction.test.jsx` : état fabriqué (étape Électrique faite, un réglage de société à valeur publiée vide). Les couleurs sont lues sur les vraies feuilles : vert `--cal-ok` rgb(30 122 87), or `--cal-action` rgb(226 181 74).

Le produit tenait déjà les deux états : pas de rouge avant. Deux mutants, rouges : `ton="ok"` retiré ⇒ « expected 'rgb(12 19 53)' to be 'rgb(30 122 87)' » ; bouton passé en lien discret ⇒ « expected '' to be 'rgb(226 181 74)' ». Fichier entier : `Tests 131 passed (131)`.

Non vérifié : le thème sombre. Rien à rejouer à l'écran (c'est l'objet de la décision).

## 3. ACAL1286 : specs

| Point | Ce qui est fait | Joué ici |
|---|---|---|
| Cas « bouton en trop » | remis tel qu'au lot 96 | vert (1440 × 900) |
| `ouvrirAtelier` de `mesures-ecran` | passe par `allerSansInterruption`, déplacé dans `helpers.js` (un seul nouvel essai, pour une navigation coupée ; accepte aussi `ERR_ABORTED`, le message de Chromium) | « Lot 49 » à 390 × 664 vert ; 390 × 844 non rejoué |
| CALX130 | les trois points de l'obstacle sont placés sur le toit après son recadrage, autour de son centre | vert, mais seulement avec une carte de repli ajoutée pour la sonde (la spec se saute sans clé de carte) |
| CAL221 | part du toit seul (`simple`), sans champ au sol ni ombrière | vert |

À dire : l'échec de CALX130 du relecteur ne se reproduit pas ici, même avec l'ancienne spec (il dépend de la taille de sa fenêtre). Le refus de CAL221 non plus : ma pile accepte les 148 panneaux. Les deux corrections suivent la cause écrite par la fiche, sans preuve rouge ici.

ACAL385 a été rouge une fois pendant ce lot (« toit fermé dans la scène », machine chargée par la lane), puis vert deux fois sur deux rejoué seul.

À rejouer chez toi : `calepinage-parcours.spec.js` en entier, et les cinq cas de `mesures-ecran` restés sans vert chez le relecteur H.

## 4. ACAL1312 : « ACAL482 : liste, fiche et relevé »

Cause (fiche H) : le cas créait son lead par la page Leads, puis attendait le repos du réseau de cette page, qui lit tous les leads par pages de 50. Le lead se crée maintenant par l'API (délai 120 s). La liste, la fiche et le relevé restent joués à l'écran.

**Non exécuté** : la spec exige WebKit. À rejouer chez toi : `npx playwright test e2e/calepinage-atelier-telephone.spec.js -g "ACAL482 : liste, fiche"`. Les trois autres cas de ce fichier créent encore leur lead par la page (ACAL423, ACAL1745 et l'aide commune) ; non touchés.

## 5. Défauts vus par H

| Défaut | Correctif | Preuve |
|---|---|---|
| (a) sommet ajouté au contour en fermant un obstacle sur le bord du toit | `obstaclesUi.ts` : un double-clic qui vient de fermer un tracé (`defaultPrevented`) n'insère rien | rouge d'abord : « to have a length of 4 but got 5 » ; fichier entier `180 passed` |
| (b) « Réessayer » hors de l'écran | `50-coque-atelier.css`, `.cal-barre-messages` : `white-space: normal` et `overflow-wrap: anywhere` | trois cas ajoutés à `calepinage-studio.spec.js` ; rouges avant à 1440 (bouton jusqu'à x 1493) et 1180 (x 1225), verts après aux trois tailles |
| (c) recherche de lead relancée à chaque rendu | `SelecteurRattachement.jsx` lit la recherche du parent par une référence | rouge d'abord : « to be called 1 times, but got 2 times » ; quatre fichiers voisins `189 passed` |

À rejouer à l'écran : (a) tracer un toit, « Obstacle polygonal », troisième point sur le bord, double-clic ⇒ « Obstacle polygonal ajouté », le côté garde sa longueur. (b) couper `modules-disponibles` à 1440 × 900 et 1180 × 820 ⇒ message sur plusieurs lignes, « Réessayer » visible. (c) « Nouveau calepinage », ouvrir la liste des leads ⇒ pas de retour sur « Chargement… ».

`calepinage-studio.spec.js` en entier ici : 7 verts, 1 rouge, le cas tablette déjà rouge au lot 96 (`cal-refus-sans-toit` absent, pile sans clé de carte).

## 6. Défauts vus par G

- **Plan de pose en Paysage, 72 panneaux : non traité.** Les numéros et les repères + / − sont dessinés par le serveur (`apps/calepinage/services/planche.py`, `planche_pan.py`, `documents/plan_cablage.py`). À confier à cloud A.
- **Messages d'échec qui débordent de leur bulle au téléphone : non reproduit.** À 390 × 844 le message du catalogue tenait déjà avant le correctif. La bulle a maintenant le retour à la ligne forcé (commit de la tâche 5), et la spec vérifie aussi que la bulle reste dans l'écran. Il me manque le message exact vu par G pour le prouver.

## 7. L96F-1 et L96F-6

**L96F-1.** Quand l'option batterie échouait avant la réponse « sans », l'erreur était posée puis écrasée par l'arrivée de « sans », qui remettait « calcul en cours… ». L'écran attend maintenant « sans », l'affiche, puis dit l'échec avec « Réessayer ». Test rouge d'abord, vert après ; « Réessayer » ne redemande que l'option batterie.

**L96F-6.** La carte « Quel matériel garder ? » publie le devis en attente d'un choix ; le haut ne dit plus « Devis à jour » pour ce devis. Test dans `AtelierPanneaux.test.jsx`. J'ai écrit le code avant le test : la preuve est faite par deux mutants, rouges (garde retirée ⇒ « expected { id: 1, … } to be null » ; publication retirée ⇒ « expected null to be 1 »).

Limite : le haut ne l'apprend qu'une fois l'étape Documents ouverte. Avant, il suit `devis_lie.a_jour`, que le serveur sert à `true` alors qu'un écart de batterie existe. La correction complète est côté serveur (`a_jour` faux tant qu'un choix de matériel est attendu).

**Non vérifié à l'écran**, les deux. À rejouer : (L96F-1) devis à deux tailles, couper l'aperçu « avec batterie » (502) avant la réponse « sans » ⇒ colonne « sans » chiffrée, l'autre dit « Option avec batterie pas disponible pour l'instant » avec « Réessayer ». (L96F-6) le calepinage 1392 du relecteur, étape Documents ⇒ plus de « Devis à jour » en haut tant que la question est posée ; il revient après le choix.

## La pile

La même qu'au lot 96 (voir `lot96-B-RAPPORT.md`) : PostgreSQL, Redis, MinIO, Django en `runserver`, migrations de la branche appliquées, front construit et servi par `vite preview`, Chromium seul, pas de clé de carte, PVGIS et Overpass refusés par le réseau. Arrêtée en fin de lot.
