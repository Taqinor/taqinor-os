# Relecture adverse — le lot 25 réuni (dev-lot25, puis lot25/pli-2) contre origin/main

État PROVISOIRE : ce fichier est complété zone par zone. Verdict d'ensemble en dernière ligne.

## Zone outil de dessin du toit et jumeaux 2D / 3D / planche — tête dev-lot25 bdcd40f2b9
## Tête relue
origin/dev-lot25 bdcd40f2b9 contre origin/main 19b2535bc8 (base de fusion = main) · 15/12/2026 · 40 fichiers apps/web (+1906/−120). Arbre jetable wt-tout-toit (supprimé).
## Exécuté
- vitest apps/web ENTIER (365 fichiers, 10 805 tests) : 1er passage 194 rouges dans 7 fichiers, tous dus au poste : « Denied ID maplibre-gl.css?url » (node_modules en lien symbolique hors de l'arbre) et dist/ absent ou bâti en cours de route.
  Relancés avec node_modules réel : 5 fichiers verts (estimatorRuntimePro10Pro11, userJourneyPro11, tunnelExecution, captureBootW112, captureBootReverseW2) ; après `astro build` propre, seo-dist + seo-pages 147/147 verts sur la tête ET sur origin/main. Bilan : suite verte.
- `npx tsc -p tsconfig.check.json` : rc 0. Pas d'eslint configuré dans apps/web.
- Rejeu J1 sur la tête (scripts scratchpad/j1, sorties scratchpad/tout-toit/*-tete.json) : demandes régénérées par `useAtelierBoot.js::demanderPlanSurfaceDepuis` de la tête = demandes de champ-trace-3d au bit près (4/4) ; vrai moteur Python (venv) sur la tête = réponses identiques à la mesure j1 (10/10).
- Sonde (remise propre) : `retourCarte` restreint aux champs avec `vertices` → rectangle 0/68 hors emprise et poseSurfaces.test.ts reste 81/81 : aucun test ne fige le cas du rectangle.
- `git show --cc` de toutes les fusions de origin/main..dev-lot25 limité à apps/web : aucune résolution de conflit à la main (fusions textuelles propres).
## Mesure J1 sur la tête (coins de tables hors contour ; champ tracé 40 m E × 12 m N ; rectangle 20 × 10 m)
| Cas | 2D frontend (vueDuChamp) | 3D apps/web (construireChampSolPose) | Planche PDF (_surfaces_de_pose) |
|---|---|---|---|
| Ancien plan tracé, 90° | 192/272 | 192/272, axe table (0,1) | 0/136 (juste) |
| Ancien plan tracé, 135° / 270° | 152/272 / 192/272 | 152/272 / 192/272 | 0/136 |
| Plan neuf tracé, 90° | 0/252 | 0/252 | 90/126, cotes 40 × 39,2 m au lieu de 40 × 12 |
| Plan neuf tracé, 135° | 0/180 | 0/180 | 50/90, étendue y −12,3..14,7 |
| Rectangle non tracé, 90° | non tourné (juste) | 68/68 hors emprise | non tourné (juste) |
| Tout cas à 180° | 0 | 0 | 0 |
Règles de repère : 2D tourne si `estSurfaceTracee` (kind sol + vertices ≥ 3) ; 3D `poseSurfaces.ts::retourCarte` si kind sol + azimut ≠ 180, SANS tester `vertices` ; planche et `export_dxf.py::_surfaces_de_pose` (lit `geometrie["surfaces_de_pose"]`, la sortie de `planche.py::_surfaces_de_pose`, aucune rotation) ne tournent jamais. Aucun marqueur de repère sur `engine`. Trois règles différentes.
## Bloquants anciens
| Origine | Verdict sur la tête | Preuve |
|---|---|---|
| champ-trace-3d B1 (3D tourne les anciens plans) | TOUJOURS LÀ | 3d-tete.json « ANCIEN az=90 : 192/272 » ; `retourCarte` inchangé depuis dd5d4f37b0 (git diff vide) |
| champ-trace-3d B2 (3D tourne le rectangle non tracé) | TOUJOURS LÀ | rect3d-tete.json « 90 : 68/68 hors emprise » ; atelier ERP et page client (même `construireMaillagesPose`) |
| champ-trace B2 / champ-trace-3d B3 (planche PDF, DXF) | TOUJOURS LÀ | planche.py sur la tête : « NOUVEAU az=90 tables=63 coins_hors_contour=90/126 etendue=(-20.0,-19.6,20.0,19.6) » ; seuls commits planche depuis : ACAL1003 (serveur-pans), sans rotation |
| champ-trace B3 / champ-trace-3d B4 (2D relit l'ancien plan tourné) | TOUJOURS LÀ | 2d-tete.json « ANCIEN az=90 : 192/272 », pas de marqueur (`cles: []`) |
| reprises-o B1 (contour et tables dans deux repères) | TOUJOURS LÀ pour planche/DXF ; 3D juste seulement pour un plan neuf tracé | mêmes mesures |
| mot-cible B1 (`layoutEditor.ts` « Posés ÷ cible ») | TOUJOURS LÀ | layoutEditor.ts l. 266 libellé fixe « Posés ÷ cible » ; l. 1346 divise par `affichageErp.ts::cibleOuABesoin` = `cibleDeLAtelier(...)?.panneaux ?? ctx.neededPanels` ; même écran, `panExistant.ts::direEcartALaPose` dit « à poser » sans cible |
## Bloquants nouveaux
- N1 (texte contradictoire né du pli de mot-cible) : le même nombre (nombre à poser, sans cible servie) s'appelle « cible » dans l'en-tête du ratio et « à poser » dans la note d'écart, sur la fenêtre de pose de l'atelier ERP. C'est le même défaut que mot-cible B1, vu comme un tout.
- Aucun défaut de fusion trouvé dans apps/web (pas de résolution manuelle, tsc rc 0, suite verte).
## Facultatif
- Un correctif existe, NON replié : origin/cloud/champ-trace-serveur 76a2546ce8 (marqueur `engine.repereTables`, planche/DXF tournés, 3D limitée au tracé marqué). Non relu ici. Il modifie `contract_samples/roof_layout_v2.schema.json` (+7) : à trancher sous D-ACAL-242 avant le pli.
- D-ACAL-242 sur dev-lot25 : aucun golden ni liste d'exceptions touché dans apps/web ; hors zone, `contract_samples/calepinage_detail.json` (+`"signe": false`) par 601c778de2 (ACAL2056), commit présent sur de nombreuses branches cloud/* : lane ou orchestrateur non établi.
- Tests modifiés de la zone relus : chassisPavage.test.ts (nouvelle phrase 914e6cd811), calageFondUi.test.ts (`modeClavierEffectif`, 4dd9d196c6), layoutEditorHydratePV27.test.ts (« à poser », mot-cible) : réalignements de libellés, pas d'affaiblissement.
## Non vérifié
- Ombrière et façade tracées (rangées toujours le long de x) ; rendu navigateur réel ; DXF mesuré par lecture seulement (pas de fichier DXF produit).
- Devis envoyé lié à un champ recalculé ; frontend vitest/eslint hors des 2 sondes (zone d'un autre relecteur).

A REPRENDRE:
- (provisoire) champ au sol : la 3D tourne les anciens plans et les rectangles non tracés hors du champ ; planche PDF et DXF ne tournent jamais ; 2D, 3D et planche suivent trois règles. Correctif candidat non replié dans dev-lot25 : cloud/champ-trace-serveur (en relecture).
- (provisoire) `layoutEditor.ts` « Posés ÷ cible ».
