# Causes des rouges — specs de bout en bout du calepinage (pile fast, code HEAD du 15/12/2026)
Pile : front :4173, API :8001, base erp_fast. Chromium seul. Aucune spec du dépôt modifiée ; la base `.baseline.json` n'est pas écrite.
Copies jetables (non suivies) : `frontend/e2e/acceptation/zzcloud-{studio,probe,tactile,mesures}.spec.js`, recopiées dans `scripts/` ici.

## A. calepinage-studio.spec.js (l.26, l.59, l.95) — cause : MONTAGE ABSENT (spec), puis 1 cas encore rouge pour SPEC PÉRIMÉE
Commande : `E2E_ACCEPTATION=1 E2E_BASE_URL=http://localhost:4173 E2E_API_TARGET=http://127.0.0.1:8001 npx playwright test --project=acceptation --trace off e2e/acceptation/zzcloud-studio.spec.js` (copie + `carteRefusee` posé dans `ouvrirAtelier`, import `../helpers`)
Résultat : `1 failed, 4 passed` (le « setup » inclus). ACAL402 1440×900 OK, 390×844 OK, « Résultats masque la carte » OK : le montage seul les rend verts.
Reste rouge : « Coque : à 1 180 × 820 (tablette)… » l.71 de la copie (= l.59 d'origine) :
  `expect([rail.x, rail.y, rail.width].map(Math.round)).toEqual([16, 92, 68])` — reçu `[16, 160, 68]` (rail 68 px plus bas ; le panneau d'étape aussi, cf. capture).
Cause : SPEC PÉRIMÉE. Le lead créé par `createLead` n'a pas de coordonnées → l'atelier affiche le bandeau « Site non localisé — carte au niveau Maroc… » (`frontend/src/features/calepinage/atelier/contexteAtelier.js:439`, rendu par `coque/BandeauxCoque.jsx`), sur 2 lignes à 1180 px, ce qui décale rail et panneau de 68 px sous la barre (92 → 160). La spec chiffre une coque sans bandeau. Capture ouverte : `frontend/test-results/acceptation-zzcloud-studio-76f9d--carte-reste-pleine-hauteur-acceptation/test-failed-1.png` (bandeau beige de 2 lignes, rail à y≈160, panneau à y≈160).
Diff proposé (spec d'origine, ouvrirAtelier) : monter `carteRefusee` ET soit localiser le lead, soit mesurer la coque bandeau compris :
```
- expect([rail.x, rail.y, rail.width].map(Math.round)).toEqual([16, 92, 68])
+ const haut = 92 + Math.round((await page.getByTestId('cal-bandeaux')?.boundingBox().catch(() => null))?.height ?? 0) // ou donner au lead des coordonnées
+ expect([rail.x, rail.width].map(Math.round)).toEqual([16, 68]); expect(Math.round(rail.y)).toBeGreaterThanOrEqual(92)
```
(le sélecteur du bandeau est à confirmer dans BandeauxCoque.jsx ; non rejoué). Même ajustement pour `[820, 92, 344, 712]` du panneau l.72 d'origine : sa hauteur baisse aussi.
Rappel : la cause des 3 rouges d'origine = absence de `carteRefusee` (« Carte indisponible… »), vérifié : avec lui, 2 des 3 passent, le 3e tombe sur le bandeau.

## B. calepinage_tactile.spec.js
Commandes rejouées seules : `E2E_BASE_URL=http://localhost:4173 E2E_API_TARGET=http://127.0.0.1:8001 npx playwright test --project=chromium --trace on e2e/calepinage_tactile.spec.js:<350|432|517>` (traces dans `tr-B350/`, `tr-B432/`, `tr-B517/`).
### B1. l.350 matrice souris — résultat `1 failed, 1 passed` (setup) ; `TimeoutError: locator.click: Timeout 15000ms … getByTestId('cal-enregistrer-calepinage').getByRole('button', {name:/Enregistrer le calepinage/})` à `contourEnregistre` (l.236), étape « glisser un coin » (l.364-371). Les étapes « clic coin + double-clic » (8 s) ont réussi.
Cause : SPEC PÉRIMÉE (deux prémisses fausses depuis les lots du 06/12) :
 1. Après la fermeture du contour, l'atelier RECADRE la caméra sur le toit (ACAL1422, `apps/web/src/scripts/roofPro11/vueFermetureToit.ts:1-5,19-23` : « le toit occupe 80 % de la zone libre »). Le coin A n'est donc plus au pixel `base.coins[0]` (spec l.364-366) : le glissé attrape la carte vide. Preuve : sonde `zzcloud-probe.spec.js` « probe souris » → contour lu par l'API AVANT et APRÈS le glissé identique (`[[31.79279…,-7.09427…],…]`), barre = « Enregistré à 16:00 », 0 bouton Enregistrer ; capture `probe_souris_1.png` : sommets à (514,459), (707,668), (707,812) et non à (168,404), (288,404), (288,494).
 2. Le bouton n'existe que si la scène est modifiée (`atelier/BarreEnregistrement.jsx:7-12,44-52`, décision du 05/12) : un glissé sans effet ⇒ pas de bouton ⇒ timeout (symptôme).
 3. Aggravant : la vue de départ est « Maroc » (site non localisé), 120 px = ~290 km (« 500 669,2 m » sur la capture) ⇒ la surface est REFUSÉE (« le tracé dépasse 10 hectares », `apps/web/src/lib/roof.ts:134-182`, lot 22 du 06/12). Capture `tr-B350/.../test-failed-1.png` : polygone géant, « Surface : refusée ». Même avec 11 clics sur « + » avant de tracer (surface 5 565 m² valide), le glissé reste sans effet à cause du recadrage (point 1).
 Pas un défaut d'écran : le recadrage est voulu (ACAL1422) et l'écran dit lui-même « zoomez jusqu'au toit avant de le tracer ».
 Diff proposé (nécessite de retrouver le pixel du coin A APRÈS recadrage ; aucune projection n'est exposée : soit un crochet `window.__taqinorRoofMap` côté produit, soit lire le pixel de l'anneau doré sur le canvas) : (a) zoomer avant de tracer (`for 11× .maplibregl-ctrl-zoom-in`, attendre `attendreCarteImmobile`) dans `mesurerApres` ; (b) remplacer `const [a] = base.coins` par la position du sommet A relue après la fermeture. Non rejoué : dépend du crochet.
### B2. l.432 matrice doigt — `1 failed` ; 1re passe : `expect(#rp9-finish).toBeEnabled()` reçu `disabled` (l.225) ; rejeu : `expect(#rp9-undo-point).toBeVisible()` reçu `hidden` (l.222). Étape « clic coin (tap) ».
Cause : SPEC PÉRIMÉE (+ même 10 ha / recadrage que B1 plus loin). Sonde `probe_iphone844.json` : les coins sont choisis AVANT le tracé (`coinsLibres`, l.200-212) ; après le coin 2, la puce « Annuler le dernier point » apparaît SOUS le pixel du coin 3 (`prochainCoinSous: BUTTON#rp9-undo-point`) ; le 3e tap tombe sur « Annuler » : « Dernier point annulé — 1 coin(s) restant(s) », Terminer reste grisé. Même mécanisme sur 390×664 (`probe_tel664.json`), capture `probe_tel664_1.png`. Capture d'échec : `tr-B432/.../test-failed-1.png` (carte étroite, bandeau « Site non localisé » sur 6 lignes).
Diff : voir B3 (même correctif dans `tracerContour`) + celui de B1 pour la suite (enregistrement).
### B3. l.517 ACAL1272 téléphone 390×664 — `1 failed, 2 passed` (setup + tablette verte) ; `expect(#rp9-finish).toBeEnabled()` reçu `disabled` (l.528).
Cause : SPEC PÉRIMÉE (même mécanisme : puce « Annuler » sur le coin 3). Correctif ESSAYÉ ET VERT : `zzcloud-tactile.spec.js -g ACAL1272` → `3 passed` (setup, téléphone, tablette).
```
-      const coins = await coinsLibres(page)
-      for (const { x, y } of coins) {
-        await page.touchscreen.tap(x, y)
-        await expect(page.locator('#rp9-undo-point')).toBeVisible()
-        await page.waitForFunction(… 300 …)
-      }
+      const premier = (await coinsLibres(page))[0]
+      await page.touchscreen.tap(premier.x, premier.y)
+      await expect(page.locator('#rp9-undo-point')).toBeVisible()
+      const coins = (await coinsLibres(page)).slice(0, 2)   // zone libre recalculée, puces posées
+      for (const { x, y } of coins) {
+        await page.waitForFunction((depuis) => Date.now() - depuis >= 300, Date.now(), { polling: 50 }) // W77
+        await page.touchscreen.tap(x, y)
+      }
```
(même forme à appliquer à `tracerContour` l.218-226 pour B2.) Constat d'écran à noter, pas un défaut prouvé : sur 390×664 la carte visible ne fait qu'~170 px de haut (bandeau 5 lignes + tiroir) ; la puce « Annuler » recouvre une partie utile de la carte.
### B4. Sautés : l.32 CAL107 — `test.skip` si la config de carte n'a pas de clé (`calepinage_tactile.spec.js:46`) : ENVIRONNEMENT (pas de clé MapTiler réelle, internet fermé) ; ce cas ne monte pas `carteRefusee` (non jouable ici sans modifier la spec). l.580 WebKit : ENVIRONNEMENT (WebKit absent).
### ACAL1346 — « quatre scénarios tactiles » : aucun n'est vert ici. CAL107 : sauté (clé). Souris : rouge (B1). Doigt : rouge (B2). WebKit : sauté (absent). Hors les quatre : ACAL1272 tablette vert, ACAL1813 vert ; ACAL1272 téléphone rouge (B3, corrigeable par le diff).

## C. calepinage-mesures-ecran.spec.js
Rejeu via copie `zzcloud-mesures.spec.js -g ACAL385` (expect.soft + log, base lue au chemin du dépôt) : `1 failed`.
Mesures (viewport par défaut 1280×720, carte de repli) contre `calepinage-mesures-ecran.baseline.json` :
| clé | obtenu | base | écart |
| controles_visibles | 38 | 34 | +4 |
| tailles_texte_distinctes | 6 | 4 | +2 |
| cibles_sous_44px | 8 | 7 | +1 |
| gestes_lead_production | 7 | 7 | 0 |
Les 38 contrôles (liste relevée) : en-tête (5 + Guidé/Expert), bandeau « En savoir plus », rail (5 étapes + Avancé), CHAMP D'ADRESSE `rp9-address` + « Localiser », 9 boutons d'outils carte, longueur/largeur, « Créer le toit », « + Ajouter », 6 tuiles, « Poser les panneaux ». Sous 44 px : Guidé 32, Expert 32, Générer le devis 40, champs Longueur et Largeur 24 (2), Plan 38, 3D 38, « + Ajouter » 32.
Cause : DÉFAUT D'ÉCRAN vs maquette, pas une base périmée côté écran : l'étape Toit guidée montre encore l'adresse + Localiser et les outils de carte que ACAL1293 veut mettre derrière « Avancé » (≤ 33). L'écran a grossi par rapport à la base du 03/12 (34 → 38). Réécrire la base à 38 casserait l.701.
### l.701 ACAL1286+ACAL1293 — `Expected: <= 33, Received: 34` (`base : contrôles visibles à l'arrivée`), 7 ms, sans pile.
Cause : la BASE committée (34) est elle-même au-dessus du plafond de la maquette (33, `calepinage-mesures-ecran.spec.js:19`). Spec correcte ; elle ne passera que quand l'écran Toit sera ≤ 33 ET que l'orchestrateur réécrira la base (`CAL_MESURES_ECRIRE=1`). Les deux specs sont donc rouges ensemble tant que ACAL1293 n'est pas livré.
Série l.378-677 sautée : conséquence du rouge l.296 (série de cas enchaînés), pas une cause propre.

## D. calepinage-perf.spec.js l.151 ACAL440
1re passe (log) : `[ACAL440] … médiane de 3 (544 / 512 / 568) = 544 ms (plafond 200 ms, local = seuil bon de vitals.js)` ; ce n'est PAS un délai d'attente : les trois mesures sont au moins 2,5 fois le plafond ; les 5,4 min = 3 rechargements de l'atelier à 646 panneaux. Le cas l.164 (deviceMemory 4, sans plafond) mesure 496 ms, du même ordre : la mesure est stable, pas un pic de charge.
Rejeu seul (`tr-D/`, 6,1 min, charge machine ≈ 2,5) : rouge DIFFÉRENT : `Error: vue de dessus, carte immobile … Timeout 30000ms exceeded` (l.122, 2e mesure ; `barre de résumé : « — »` aux 2e et 3e chargements, capture : étape Électrique ouverte, carte grise). C'est là un délai d'attente, instable sous charge.
Classement : plafond dépassé (544 > 200) = chiffre reproductible, cause NON TRANCHÉE : rendu logiciel de Chromium sans GPU + fond de repli est le suspect, mais je ne l'ai pas démontré ; ne pas régler le plafond sans mesure sur une machine à GPU. Le rejeu a de plus une fragilité propre : après le 1er rechargement l'atelier peut s'ouvrir sur l'étape Électrique, `window.__carte440` n'est pas immobile en 30 s. l.173 (ACAL890) sauté : raison non vérifiée (non rejoué).
