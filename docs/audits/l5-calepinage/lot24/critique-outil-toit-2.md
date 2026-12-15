# Critique — `origin/lot23/outil-toit-2` (tête 4ac867b88), lecture seule, 15/12/2026

Méthode : `git fetch -q origin` ; `git log origin/main..origin/lot23/outil-toit-2` ; `git show <sha>` des 4 commits jugés ;
fichiers de la tête relus par `git show origin/lot23/outil-toit-2:<chemin>`. ACAL1330 (baf6e93fe) N'EST PAS jugée (une autre lane la reprend).
Aucun test joué : `apps/web/node_modules` du dossier suspicious-pasteur existe mais est VIDE (`ls | wc -l` → 0), et les commits ne sont pas dans la
tête locale (`git merge-base --is-ancestor` : « NOT in HEAD » pour les 4). Tout « rouge sans le correctif » ci-dessous est établi PAR LECTURE du test et du diff.

## 87fca22c9 — ACAL1504 (script) : cause écrite quand 0 module tient, sans besoin

- Ce qui change : `optimizer.ts::motifPanActif` (l. 621-627) mesure la cause dès que `placed === 0 && (neededPanels > 0 || grid.count === 0)` ;
  elle n'est notée au document (`noterMotifPanVide`) qu'avec un besoin (contrat `motifsPansVides` inchangé). `syncNeedControl`, branche `!active`,
  écrit `noteSansBesoin(consigne, capacite, motif)` (`optimizer.ts:658`) ; `motifPanVide.ts::causeDuPanVide` perd « aucun anneau posable ».
- Appelant de production : `optimizer.ts:919` (rendu vivant, retrait transmis) et `:742` (ligne du tableau, retrait `null`) → `syncNeedControl` → `#rp9-need-note`.
  Le nœud est rendu par `frontend/src/features/calepinage/atelier/InspecteurBuilder.jsx:35` (groupe `pose`, `CoqueAtelier.jsx:443`) et par la page
  `apps/web/src/pages/preview/toiture-3d-pro-11.astro:671`. En Guidé ERP, ce groupe est masqué (`52-etape-panneaux.css:223`,
  `.cal-coque[data-avance='0'] .cal-coque-groupe[data-groupe='pose'] { display: none; }`) : la phrase se voit en Expert et sur la page publique ;
  en Guidé, la cause était déjà dite par la barre d'état à la fermeture (`roof-tool-pro11.ts:2351-2352`, `statutSurfaceTropPetite`, ACAL1966) et par
  `EtapePanneaux.jsx:279` seulement quand une cible existe.
- D-ACAL-228 : toutes les phrases que `noteSansBesoin` peut afficher sont celles de `causeDuPanVide` (l. 80-128) : en clair, sans code
  (`retrait_rive`, `seuil_acces_solaire`… restent dans `code`/`mesures`, jamais affichés) ; `git grep "aucun anneau posable"` hors docs → 0 résultat.
  Les phrases sont sans point final, `noteSansBesoin` en ajoute un : pas de double point.
- Test : `motifPanVide.test.ts` « ACAL1504 — note sans besoin » teste `noteSansBesoin` seule (rouge sans le correctif : export absent) et les
  nouvelles phrases. MAIS le câblage n'est pas couvert : `git grep "motifPanActif\|noteSansBesoin\|Indiquez votre facture"` dans les tests →
  seulement `motifPanVide.test.ts` (et `EtapePanneaux.test.jsx`, sans rapport). Retirer `|| grid.count === 0` de `optimizer.ts:623` ou l'appel
  `noteSansBesoin` de `:658` laisse tout vert : le chemin que l'écran emprunte n'est pas tenu par un test (règle 3 du brief).
- Écart au texte de la clause (antérieur à ce commit, à trancher) : la clause attend « Aucun module : le retrait de rive de 0,80 m ne laisse
  que 1,40 × 0,00 m » ; le code dit « … le retrait de rive (0,80 m de chaque côté) ne laisse aucune surface posable sur ce pan de 1,50 m de large »
  (ou « les retraits saisis sur 4 arêtes … » si la table société pose `retraitM` par arête). La phrase du code est plus claire : amender la clause.
- Non couvert (dit par la lane) : toit en pente sans besoin (`motifPenteNord` exige un besoin > 0).
- **Verdict : partiel** — correctif juste et visible en Expert / page publique ; test du câblage de production manquant.

## 32e7258b5 — ACAL1515 / ACAL1408 : sRGB → linéaire avant le gain

- Chemin de rendu réel, lu bout à bout : `shadingUi.ts:1130` (`couleurAccesActive(a)`, rampe sRGB 0-1 `RAMPE_ATELIER` de `shadingEngine.ts`,
  la même que la légende `legendeAcces.ts:21`) → `setHeatmap` (`shadingUi.ts:1384`) → `applyHeatmap` (`roof-tool-pro11.ts:1536`) →
  `scene3d.setSolarAccessHeatmap` (`scene3d.ts:2708`) → canal (`:2675`) → `ecrireTeintesPanneaux` (`:1033-1045`, `srgbVersLineaire` par canal, puis × 14)
  → `instanceColor` (attribut brut : Three.js ne le convertit jamais) → shader (texture en `SRGBColorSpace`, décodée en linéaire, `:794/1677/1741`)
  → sortie `outputColorSpace = SRGBColorSpace` + ACES (`threeShared.ts:29-31`, posé sur le rendu de la scène par `scene3d.ts:1500`, et sur le rendu
  hors écran `:2759`). **Une seule conversion sRGB → linéaire, un seul ré-encodage en sortie : juste.** Avant : jamais convertie (crème).
- Même canal : teinte par chaîne (`lireCouleurServie`, `rgb(...)` servi = sRGB) et gris non affecté (`AFFECTATION_UNASSIGNED` 0,55) — désormais
  convertis aussi, cohérent avec leurs légendes DOM. Visionneuse client (`viewerSoleil.ts:55`, palette atelier) passe par le même
  `setSolarAccessHeatmap` : même correction, aucune double conversion.
- Autres teintes du fichier : `TINT_SELECTED/HOVER/REFUSED` (`scene3d.ts:2606-2608`, via `setTint`) restent brutes : ce ne sont pas des couleurs
  de légende (réglées à l'œil, « AVANT gain, lisibles telles quelles ») ; ne pas les convertir est cohérent, aucun écart.
- Test (`scene3d.test.ts`, nouveau cas + cas ACAL1408 réécrit) : il inverse la conversion (`versSrgb(v / GAIN)`) et exige la couleur de la légende ;
  rouge si la conversion manque (0,953 → 250 ≠ 243) OU si elle est faite deux fois. La réécriture du cas ACAL1408 n'affaiblit rien (elle suit le
  nouveau contrat ; « effective > 0,3 » est gardé). Limite : l'écart ≥ 20 entre 72,5 % et 80,3 % se lit sur la rampe sRGB, pas après texture + ACES.
- Hors de ce commit : la pastille en haut à gauche et Hiver/Été de la clause ACAL1515 (non touchés, non jugés ici).
- **Verdict : ok** (sur le défaut R85 « teintes identiques ») ; preuve à l'écran due.

## d52b98bbc — ACAL1552 : « 42 est le vrai maximum »

- `git show --stat d52b98bbc` → 1 fichier, `docs/audits/l5-calepinage/lot23/outil-toit-2.md`, 8 insertions : **aucun code tordu pour atteindre 60.**
- Arithmétique relue : 2,384 × cos 5° = 2,375 ; 4 × 2,375 + 3 × 0,60 = 11,30 m (≤ 12 − 2 × 0,35) ; 15 × 1,303 = 19,545 m (latéral ≤ 0,23) ;
  retraits 0,50 ⇒ 3 rangées × 14 = 42. Cohérent.
- **Aucun test ne nomme 42** : `git grep ACAL1552` dans les tests → `cablageLot2.test.ts:430` (60 servis ⇒ 60, autre clause) et
  `prefill.test.ts:870` (ordre des clés). Le rejeu du DP est un « script hors dépôt », non rejouable. La décision du 15/12 (« garder 42 ») n'a
  aucune garde : un changement de `politique_par_defaut` (allée 0,60) ou des retraits ferait varier le chiffre sans qu'un test le dise.
- Le texte de `PLAN_AUDIT_CALEPINAGE.md` ACAL1552 (l. 1897 sur `dev-lot24`) n'est pas amendé : il parle de 60 rouverts à 5 (calepinage 1970,
  28 × 12 m) ; la note de la lane parle de « Remplir » à 42 sur 20 × 12 m (calepinage 645) — deux cas distincts à séparer dans le texte.
- **Verdict : partiel** (instruction juste, code intact ; preuve non rejouable, aucun test, texte non amendé).

## 4ac867b88 — ACAL1904 : focus après « Adresse »

- `mapDraw.ts::selectSuggestion` (l. 1612-1620) appelle `rendreLaMainALaCarte()` (l. 1627-1632) : seulement si le focus est dans `#rp9-address`,
  focus sur `map.getCanvas()` (`preventScroll`), à défaut `blur()`. Appelants de production : `mousedown` d'une suggestion (`:1655`, `preventDefault`
  garde le focus dans le champ, d'où le besoin), Entrée (`:1798`), envoi du formulaire / coordonnées collées (`:1814`, `:1675`/`:1722` en
  sélection automatique) ; `createMapDraw` ← `roof-tool-pro11.ts:1545` (atelier ERP via `BuilderCarte.jsx`, page publique) et `captureBoot.ts:362`.
- La tâche demande que la carte d'adresse, une fois l'adresse posée, tienne la hauteur d'un champ et laisse passer le clic de tracé. La règle qui
  la déplie est `50-coque-atelier.css:310-312` (`:has(#rp9-address:focus)`) : quitter le focus la replie → la demande est servie ; le focus va à la
  carte, là où le geste suivant (le tracé) a lieu. Correct.
- Test (`mapDraw.test.ts`, « position posée depuis le champ ») : passe par le vrai gestionnaire `submit` de `createMapDraw` ; sans le correctif,
  `document.activeElement` reste le champ → `not.toBe(adresse)` rouge. La toile du test reçoit `tabIndex = 0` à la main ; en production, si la toile
  MapLibre n'était pas focalisable, le repli `blur()` suffit (non vérifié dans MapLibre : `node_modules` absent).
- **Verdict : ok** ; repli réel de la carte et premier clic : écran seulement.

## Comptes
ok 2 (ACAL1515/1408, ACAL1904) · partiel 2 (ACAL1504, ACAL1552) · non-fait 0 · faux 0 · régression 0 · non jugé 1 (ACAL1330, hors mission).

## À VOIR À L'ÉCRAN (1440 × 900)
1. ACAL1504 — lead SANS facture, Expert : tracer un plat 3 × 1,5 m, retrait 0,80 m, fermer ; lire la note sous « Panneaux à poser » :
   « Aucun module : le retrait de rive (0,80 m de chaque côté) ne laisse aucune surface posable sur ce pan de 1,50 m de large. » (et non « Indiquez
   votre facture… »). Même pan en Guidé : la barre d'état dit la cause.
2. ACAL1515 — calepinage avec cheminée, étape Panneaux, cliquer le titre de la légende « Ensoleillement de chaque panneau » : les panneaux prennent
   bleu nuit → or comme la légende (plus de crème), le panneau ombré nettement plus sombre ; capture à côté de la légende. Puis étape Électrique :
   chaque chaîne a la couleur de sa pastille de légende.
3. ACAL1904 — calepinage d'un lead sans toit, Guidé : taper « 33.5731, -7.5898 » dans « Adresse », Entrée ; la carte d'adresse se replie à 44 px
   (plus de « Date de la photo »), puis poser 3 points de tracé en haut de la carte (y < 332) : 3 sommets posés au premier essai.
   Même geste en choisissant une suggestion à la souris.

## FACULTATIF
- `optimizer.ts:742` passe `retraitM = null` à `motifPanActif` : sur un pan vidé par un retrait uniforme, la cause tomberait sur « obstacles »
  (`causeDuPanVide` l. 107) ; avant ce commit ce chemin n'était lu qu'avec un besoin, il l'est maintenant aussi sans besoin (si une ligne à 0 existe).
- Sans besoin, un pan dont TOUS les emplacements sont écartés par le seuil (`grid.count > 0`, `capacite = 0`) garde la consigne (mesure non faite).
- « les retraits saisis sur N arêtes » quand ces retraits viennent de la table société (`retraitOrigine: 'societe'`) : « saisis » est inexact.
- `teinteAllees.ts::TEINTE_ALLEE` écrit le même tampon sans conversion : simple convention de dessin, sans légende, cohérent.
- Le test ACAL1515 ne fige pas `outputColorSpace` : passer la sortie en linéaire laisserait le test vert.

A REPRENDRE: 1. apps/web/src/scripts/roofPro11/optimizer.ts:623 et :658 — ajouter, dans un test existant de l'optimiseur, un cas qui monte l'optimiseur sans besoin sur un pan où 0 module tient et lit `#rp9-need-note` (cause attendue, pas « Indiquez votre facture… ») ; il doit rougir si `|| grid.count === 0` ou l'appel `noteSansBesoin` est retiré. 2. ACAL1552 — figer le 42 par un test pur du moteur (`core/calepinage`, rectangle 20 × 12 m, module 2,384 × 1,303 portrait 5°, allée 0,60, retraits 0,50 ⇒ 42 ; retraits 0,20 ⇒ 60) qui nomme la raison (allée fixe + retraits), et amender `docs/plans/PLAN_AUDIT_CALEPINAGE.md:1897` (séparer le cas « Remplir = 42 » du cas « 60 rouverts à 60 »).
