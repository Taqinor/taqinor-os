# Cause ACAL2042 — bande sombre sur le bord haut du toit (thème clair)

Pile http://127.0.0.1:5251, code servi b41ddcea3. Observation seule : aucun enregistrement, aucun clic sur « Reprendre le brouillon ».

## Conclusion
La bande est dessinée par le calque personnalisé `rp9-3d` (scène Three.js : dalle/bâtiment, ajoutée APRÈS le contour doré dans l'ordre), pas par `rp9-contour-choisi` ni `rp9-pts`.
Ordre des calques (`map.getLayersOrder()`, calepinage 254) : fond-sans-imagerie, rp9-ref-contour-fill, rp9-ref-contour-line, rp9-line, rp9-obs, rp9-obs-outline, rp9-obs-label, rp9-zones, rp9-zones-outline, rp9-zones-label, rp9-obs-preview, rp9-mesure-line, rp9-mesure-label, rp9-parcelle-line, **rp9-3d**, rp9-env-lignes, rp9-env, rp9-shade-lines, rp9-shade-lines-pts, rp9-reperes-cercle, rp9-reperes-point, **rp9-contour-choisi**, rp9-pts, rp9-cotes.
Donc le contour doré (rp9-contour-choisi) est bien AU-DESSUS de rp9-3d ; la bande sombre est une bande de la scène 3D visible juste sous le trait or (à l'intérieur de la dalle), et le trait or la recouvre en partie.

## Reproduction
- Calepinage 254 (toit plat 28 × 12 m), `/calepinage/254`, « Plus tard » sur la fenêtre de bienvenue, étape Toit, vue Plan, outil Sélection, 1440×900.
- Bande visible : OUI en thème clair (`c254-light-toit.png`, `planche-254-light-bord-haut.png`). Elle est AUSSI présente en thème sombre (`planche-254-dark-bord-haut.png`), mais peu lisible sur le fond marine ; le trait or reste continu sur les quatre bords dans les deux thèmes (sur ce toit les trois autres côtés n'ont pas de bande).
- Aussi vue sur le calepinage 671 (toit à plusieurs pans, bord haut de l'emprise) : bande sombre en haut, disparaît sans rp9-3d (`planche-671-light-base-vs-sans3d.png`). Calepinage 599 : aucun toit dessiné à l'écran, non exploitable.

## Accès à la carte
`window` n'expose aucune carte MapLibre (`window.maplibregl` absent). Instance atteinte par une interception locale du chunk `roof-tool-*.js` dans Playwright (`page.route`, ajout de `window.__m=J` après la création de la carte de l'outil de toit ; le chunk servi n'est pas modifié). Scripts : `C:/dev/taqinor-pile-revue/tmp/preuves/ACAL2042/{toit,bascule,bascule2}.cjs`.

## Relevés
`queryRenderedFeatures` sur le trait haut (566,378) : `rp9-cotes` (point) + `rp9-contour-choisi` (LineString). Aucun objet `rp9-3d` n'est listé (calque personnalisé, hors requête). Il n'est pas non plus dans `getStyle().layers`, mais bien dans `getLayersOrder()`.

Bascule calque par calque (`setLayoutProperty(id,'visibility','none')` puis `'visible'`, clip 350×40 px sur le bord haut, pixels sombres / pixels or comptés avec PIL, thème clair, calepinage 254) :
| calque masqué | pixels sombres | pixels or |
|---|---|---|
| aucun (base) | 793 | 452 |
| **rp9-3d** | **113** (la bande disparaît avec la dalle grise) | 453 |
| rp9-contour-choisi | 793 | 1 (l'or disparaît, la bande reste) |
| rp9-pts | 794 | 452 (les poignées disparaissent, la bande reste) |
| rp9-cotes | 869 | 580 |
| tous les autres rp9-* (ref-contour, line, obs, zones, mesure, parcelle, env, shade, reperes) | 793 | 452 (aucun effet) |
Tout a été remis en `visible` ; état final identique à la base (`-99-restored` = 793/452).

Captures : dossier `captures-ACAL2042/` (`b254-<thème>-*.png` bord haut par calque, `planche-*.png` comparatifs, `full-254-*.png`, `m671-light-*`).

## Reste à trancher (non établi à l'écran)
Quel maillage précis de `rp9-3d` fait la bande (mur du bâtiment vu en perspective, bandeau d'acrotère `construireAcrotere`, ou ombre portée de la dalle : soleil du 20 décembre à 12 h) : la scène Three.js n'a pas été ouverte. La bande reste du côté nord (haut) et suit l'orientation fixe de la scène.

## Suite — quel maillage

Pile 127.0.0.1:5251, code servi b41ddcea3, calepinage 254 (toit plat 28 × 12 m), thème clair, 1440×900, étape Toit, vue Plan. Observation seule : tout est changement d'affichage en mémoire dans mon onglet, tout remis après chaque essai (états `a3-restored` et `g-restored` = base : 811 pixels sombres).

### Accès à la scène
Même interception du morceau `roof-tool-*.js` (`page.route`, le chunk servi n'est pas modifié), deux ajouts : `window.__m=<carte>` (comme avant) et un lecteur `window.__t=()=>({scene,sun,r:renderer,cam,root})` posé devant `le=n.getCanvas()` dans `onAdd` du calque `rp9-3d` (variables minifiées : scène `f`, racine `p`, soleil `h`, rendu `d`, caméra `m`). Script : `C:/dev/taqinor-pile-revue/tmp/preuves/ACAL2042/suite.cjs` et `suite2.cjs` (+ `login.cjs` : le jeton de `state.json` avait expiré, reconnexion de l'onglet de lecture). Relevé complet : `captures-ACAL2042/suite-254-light-scene.json`.

### Les objets de la scène (18 nœuds, unités mètres, origine au centre du toit)
| # | objet | géométrie | boîte x / y / z | visible | cast | receive | matériau |
|---|---|---|---|---|---|---|---|
| 2 | bâtiment (murs) | ExtrudeGeometry | -14..14 / -6..6 / 0..6 | oui | OUI | OUI | Standard #e2e7f2 |
| 3 | dalle du pan | ShapeGeometry | -14..14 / -6..6 / 6,02 (plat) | oui | non | OUI | Standard #b9bfca |
| 4-7 | 4 traits de contour | Line | z = 6,08 | oui | non | non | LineBasic #c9cfe0 |
| 14-17 | 4 poignées sphères | Sphere (0,3 m) | aux 4 coins, z 5,7..6,3 | oui | non | non | MeshBasic #e8b54a |
| 8 | groupe « electrique » | — | — | non (au client) | | | |
Lumières : Ambient 0,5, Hemisphere 0,5, DirectionalLight « sun » intensité 2,5, castShadow = true, carte d'ombre 2048², bias -0,0005, normalBias 0,03, position (0 ; -75,5 ; 55,5) vers la cible (0 ; 0 ; 6,5), c'est-à-dire soleil au SUD, élévation ≈ 33° (cohérent avec le soleil du 20 décembre à midi). `renderer.shadowMap.enabled` = true.
Aucun maillage d'acrotère (`construireAcrotere`), aucune jupe, aucun sol récepteur : absents de la scène (pas de hauteur d'acrotère saisie). `hauteurAcrotereM` / `parapetM` : aucune clé de ce nom ni « acrotère/hauteur/bâtiment » dans la réponse API du calepinage 254 (non lisible, et le fait qu'aucun bandeau n'existe est cohérent avec « non saisi »).

### Bascules une par une (clip 350×40 px du bord haut ; sombre = r,g,b < 120 ; or = r>180, g>140, b<110 ; comptage PIL, rendu forcé par `map.triggerRepaint()` + 0,7 s)
| essai | sombres | lecture |
|---|---|---|
| base | 811 | bande présente |
| (a) `sun.castShadow=false` | 110 | bande disparue |
| (a) `renderer.shadowMap.enabled=false` + `needsUpdate` | 110 | bande disparue |
| (b) bâtiment #2 `visible=false` | 110 | disparue |
| (b) dalle #3 `visible=false` | 111* | *la bande reste, mais sur le dessus du bâtiment (cf. planche : trait sombre sur gris clair) ; mon seuil « sombre » rate cette nuance, la capture fait foi |
| (b) contours #4, #6 `visible=false` | 811 | aucun effet |
| (c) bâtiment #2 +0,5 m en z | 111* | la bande passe sur le dessus du bâtiment (même remarque) |
| (c) dalle #3 +0,5 m en z (plus de chevauchement à +0,02 m) | 110 | bande disparue |
| `castShadow=false` sur le bâtiment #2 seul | 110 | disparue |
| `castShadow=false` sur la dalle / traits | 811 | aucun effet (ils ne projettent déjà pas) |
| `receiveShadow=false` sur la dalle #3 | 110 | disparue |
| `receiveShadow=false` sur le bâtiment #2 | 811 | la bande reste (sur la dalle) |
Soleil déplacé à la main (`sun.position`, mémoire seulement) : de l'est (75;0;55) ou de l'ouest : bande sur le bord OUEST (côté opposé au soleil), comptage 156 ; soleil haut (0;-5;90) : plus de bande (109) ; soleil du nord : plus de bande (110) ; soleil bas au sud (0;-90;20) : TOUTE la dalle devient sombre (347 sur le clip, dalle entière bleu-gris, capture `suite2-254-light-f-sun-lowsouth.png`). Le champ « Heure solaire de l'image » existe dans le panneau (non manipulé).
Captures : `suite-254-light-planche-bascules.png` (base, sun.cast off, bâtiment caché, dalle cachée, bâtiment +0,5, dalle +0,5, bâtiment sans cast), `suite-254-light-planche-recv-soleil.png` (base, dalle sans receive, bâtiment sans receive, soleil est / haut / sud bas / nord, restauré) ; une capture par essai `suite-254-light-*.png`, `suite2-254-light-*.png`.

### Conclusion
La bande est l'ombre portée (carte d'ombre du soleil de la scène) du maillage « bâtiment » (extrusion des murs, #2, `castShadow=true`) sur la dalle du pan (#3, `receiveShadow=true`, posée à +0,02 m du dessus du bâtiment) : un artefact d'ombre propre (auto-ombre à 2 cm) sur le bord du toit opposé au soleil, pas un mur vu de dessus ni un scintillement de profondeur. Elle disparaît quand on coupe `sun.castShadow`, quand on coupe `castShadow` du bâtiment, quand on coupe `receiveShadow` de la dalle, ou quand on relève la dalle de +0,5 m ; masquer les murs la supprime aussi. Elle dépend de la position du soleil de la scène : bord nord pour un soleil au sud (élévation ≈ 33°), bord ouest pour un soleil à l'est, absente à un soleil haut ou du côté nord, toute la dalle sombre à un soleil bas. (La nature exacte : pas de vraie hauteur de mur à l'ombre ici — le bâtiment s'arrête à 6,00 m, la dalle est à 6,02 m — donc l'ombre n'est pas physique mais un défaut de réglage de la carte d'ombre : bias/normalBias 0,03 face à un écart de 2 cm ; correction hors de mon périmètre.)
Réserve : je n'ai pas testé de modifier bias/normalBias ni `ctx.sunHour` (curseur de l'interface) ; la dépendance à l'heure est inférée de `sun.position` déplacé à la main et de `poserSoleil` (code), pas observée avec le curseur.
