# Vérification indépendante des preuves R3 (lot 17-e)

Date : 2026-12-05. Vérificateur en lecture seule : aucun fichier produit modifié, aucun enregistrement fait sur la pile.

Sources :
- `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R3.md`
- `C:/dev/taqinor-pile-revue/tmp/preuves/R3/` (fichiers `.out`, `.mjs` et captures relus)
- `docs/plans/PLAN_AUDIT_CALEPINAGE.md` (texte complet de chaque tâche, « Preuve en direct » comprise)
- Code de `apps/web/src/scripts/roofPro11/**`, `apps/web/src/scripts/roof-tool-pro11.ts` et `frontend/src/features/calepinage/**`

Deux sondes en lecture seule (sans enregistrement), qui réutilisent `lib.mjs` de R3 :
- `C:/Users/kasri/AppData/Local/Temp/claude/s/764214623776/scratchpad/v/v1.mjs`
- `C:/Users/kasri/AppData/Local/Temp/claude/s/764214623776/scratchpad/v/v2.mjs`

## Verdicts sur les tâches que R3 dit PROUVÉES

### ACAL520 : NON COCHABLE (geste de rejeu manquant)

Prouvé à l'écran, sur le calepinage 405 (a520c.out, captures a520_3 et a520_5 relues) :
- Le glisser d'un sommet est refusé. Le statut vient de `obstaclesUi.ts::doVertexMove`, ce qui prouve qu'un sommet a bien été saisi.
- La suppression est refusée.
- « Pivoter le pan » et « Appliquer les cotes » sont refusés, avec le texte rouge sous le champ et dans le statut.
- La Zone 2 reste modifiable.
- Après déverrouillage, le pivot repasse.
- Le cadenas mesure 75 x 44 px et porte `aria-pressed`.

Manquant :
- La clause « le verrou survit à l'enregistrement » n'a pas été jouée. a520a n'enregistre pas, et le pan de a520c est chargé non verrouillé puis verrouillé par clic.
- La clause « un pan sans drapeau reste identique octet pour octet » n'est pas montrée.

Geste à rejouer :
1. Ouvrir le 405, étape Toit, verrouiller la Zone 1.
2. Cliquer « Enregistrer le calepinage », puis recharger.
3. Attendus : le cadenas porte `aria-pressed=true` ; dans le GET, `zones[0].verrouille` vaut true ; un glisser de sommet est toujours refusé.

Le code de persistance existe déjà : `prefill.ts` émet `verrouille` (lignes ~935 et ~1436), et la clé figure dans `CLES_PAN_ATELIER` (ligne ~1234).

Sur le nom affiché « Zone 1 » au lieu de « Pan 1 » : il est conforme à ACAL1430 (plan, ligne 1654), qui impose « Zone N ». Ce n'est pas un écart.

### ACAL510 : NON COCHABLE (la « Preuve en direct » elle-même n'est pas jouée)

Prouvé (a510b.out) :
- La case et l'année 2019 persistent côté API et à la réouverture.
- « abc », « 2.5 » et « 0 » sont refusés avec « un nombre entier » ; « 3000 » avec « au plus 2026 ».
- Une année vide affiche « année non saisie ».

Manquant : la preuve demande « tenter de glisser un module, constater le refus ». R3 n'a vu le refus que sur le bouton désactivé.

Chemin dans le code :
- `layoutEditor.ts::beginLayoutDrag` exige `ctx.layoutMode`. Son refus « pan existant » (vers la ligne 2234, `motifPanExistant`) écrit dans `#rp9-layout-note`.
- `roof-tool-pro11.ts::loadArea` remet `layoutMode = false`.
- `zones.ts::syncBoutonDisposition` désactive le bouton sans fermer un mode déjà ouvert.

Geste à rejouer :
1. Prendre la Zone 1 décochée, aller à l'étape Panneaux et ouvrir « Déplacer les panneaux ».
2. Sans changer de pan, cocher « Pan existant ».
3. Glisser un module : le motif doit apparaître dans `#rp9-layout-note`.

Non vérifié : si un changement d'étape ferme le mode glisser. Si c'est le cas, ce geste est impossible à l'écran, et seul un test unitaire de `beginLayoutDrag` pourra prouver le refus.

### ACAL511 : COCHABLE AVEC ÉCART

Prouvé (capture a511_2_vue2d.png relue, a511b.out) :
- Le bouton « Vue 2D — plan » affiche les modules du pan existant hachurés (2 motifs SVG).
- Le texte « Modules déjà en place » est présent.
- La liste et les statistiques affichent « Zone 1 · Existant 2019 ».

Écarts, qu'aucune décision de `docs/audits/decisions.yml` ne couvre :
- (a) La légende est du texte seul, sans pastille de hachure.
- (b) Le cas « pan sans drapeau inchangé » n'est pas montré.
- (c) La maquette n'a pas été comparée par R3. Je l'ai cherchée : un grep de `Panneaux.dc.html` sur « Vue 2D|plan 2D|hachur|existant|déjà en place|liste des pans » ne renvoie rien. La maquette n'a donc pas d'élément correspondant ; c'est un constat, pas un écart produit.

### ACAL728 : NON COCHABLE

- Sur le 404, les trois pans sont « non calculé » : le tri n'est pas discriminant.
- Sur le 390, un seul pan est calculé (97 %), et le second clic n'y a pas été rejoué.
- L'ordre décroissant entre deux pans calculés n'a jamais été vu.
- La preuve en direct PA2.3 (« visiter un autre pan puis revenir… le pan quitté garde sa valeur ») n'a pas été faite.

Geste à rejouer : un calepinage où au moins deux pans ont un accès solaire calculé. Trier, vérifier l'ordre décroissant, puis faire « Voir » sur un autre pan et revenir.

## Défauts et observations : confirmés ou réfutés

### ACAL515 : le défaut de R3 est en partie FAUX, en partie CONFIRMÉ

**FAUX : « rien sous le champ ».** R3 a regardé `#rp9-pan-geometry-erreur`, mais le refus de pivot du site va dans `#rp9-site-erreur` (role=alert, gabarit de `zones.ts`, vers la ligne 756). Le chemin est `zones.ts::pivoterSiteActif`, qui appelle `direRefusGeometrie(verdict.motif, 'rp9-site-erreur')`. La propre capture de R3, a515_4, montre le texte rouge sous « Pivoter le site ».

**CONFIRMÉ : l'arbre ne tourne pas à l'écran.**
- Après le pivot, la pastille reste en (800,600) (capture a515_8).
- Après rechargement, elle est en (540,808) (capture a515_9), et l'API montre la rotation (a515e.out). L'état est donc juste ; seul l'affichage est en retard.
- Cause : `zones.ts::pivoterSiteActif` ne redessine que `redrawTrace`, `redrawObstacles`, `recalc` et `renderAreasPanel`. `ZonesDeps` n'a pas de `redrawEnvironment`, et `obstaclesUi.ts::redrawObstacles` ne met à jour que la source `rp9-obs`. La fonction `obstaclesUi.ts::redrawEnvironment` existe pourtant (ligne ~574).
- Correctif minimal :
  1. Ajouter `redrawEnvironment?: () => void` à `ZonesDeps`.
  2. Le brancher dans `roof-tool-pro11.ts` (appel de `createZones`, ligne ~1163) vers `obstaclesUi.redrawEnvironment`.
  3. L'appeler dans `pivoterSiteActif` après la rotation.

**À vérifier : l'azimut affiché.** Après le pivot, `#rp9-facing-value` affiche toujours « Sud · 180° » (a515d.out). `pivoterSiteActif` met à jour `ctx.facingAzimuthDeg` sans resynchroniser le curseur ni son libellé. La clause « azimut vivant du pan actif » n'est donc pas montrée à l'écran.

**Prouvé : la clause 2.** Un seul « Annuler » rend l'état d'avant (a515d.out, `annulerUnSeul: true`).

À noter : une pose automatique de 15 modules survient après le pivot, via `deps.recalc`. Elle est liée à la décision sur la pose d'un calepinage vierge (decisions.yml, vers la ligne 5476). Je ne la classe pas en défaut.

### ACAL574 : DÉFAUT CONFIRMÉ, deux points

**(a) Le sélecteur de module affiche le module refusé.**
- Dans `zones.ts::choisirModuleDuPanActif`, la branche pan existant (`if (existant) { direRefusModule(existant); return false; }`) ne remet pas le `<select>` à sa valeur.
- Les autres branches de refus appellent `syncModulePicker`, mais sa garde `document.activeElement !== moduleSelectEl` empêche la remise, car l'événement `change` survient pendant que le select a le focus.
- Preuves : a574.out (`selApres` = l'autre module, alors que le pan garde son module) et la capture a574_3.
- Correctif : dans chaque branche de refus, écrire `moduleSelectEl.value = a.moduleId ?? ''` (sans passer par la garde de focus).

**(b) L'inclinaison et l'azimut sont acceptés et écrits sur un pan existant.**
- Dans `roof-tool-pro11.ts`, les gestionnaires `input` de `pitchRangeEl` (ligne ~3672) et `facingRangeEl` (ligne ~3707) écrivent `pitchDeg` et `facingAzimuthDeg` sans garde « existant ».
- `zones.ts::snapshotActiveAreaGeometry` recopie ensuite ces valeurs dans le pan.
- `optimizer.ts::pitchedRecompute` appelle `liveResolvePitched`, qui refuse via `refusPanExistant`, puis écrase aussitôt ce refus par `setStatus('Mode pente : …')` (ligne ~1612).
- Résultat : la tâche exige un refus « SANS rien écrire » qui nomme le pan ; on observe une valeur écrite (30 et 150), le bouton Enregistrer qui réapparaît et aucun motif visible (a574c.out, a574.out). Les modules restent à 45.
- Correctif : en tête des deux gestionnaires (ou de `pitchedRecompute`), si `refusPanExistant(true)` refuse, remettre le curseur à la valeur du pan, puis sortir sans muter l'état ni écraser le statut.
- Non vérifié : si la production estimée change sous ce geste.

Le refus du pivot, des cotes et du bouton « Déplacer les panneaux » est prouvé.

### Sélecteur d'alignement (553, 584, 551) : DÉFAUT CONFIRMÉ, et gestes de rejeu

`alignementRangees.ts::monterAlignementRangees` évalue `wrap.hidden = !modeExpertActif()` une seule fois, au montage. Sonde v1.mjs :
- Chargement sans `?mode=expert`, puis clic sur « Expert » : `body.dataset.modeExpert` passe à `'1'`, mais `#rp9-alignement-rangees` reste caché (`hidden=true`).
- Avec `?mode=expert` dans l'URL : le bloc n'est pas caché.

Sonde v2.mjs : après « Voir » sur la Zone 3, `#rp9-alignement-select` est visible.

Correctif : réévaluer `hidden` quand le mode expert change (un MutationObserver sur `body[data-mode-expert]`, ou le rafraîchissement déjà utilisé par `consumption.ts` et `shadingUi.ts`).

Gestes de rejeu :
- **584.** Ouvrir `/calepinage/404?mode=expert`, aller à l'étape Panneaux, faire « Voir » sur le pan, puis utiliser `#rp9-alignement-select`. En mode Guidé, passer par le bloc « Personnaliser la disposition » (`cal-panneaux-disposition`, `EtapePanneaux.jsx::PersonnaliserDisposition`).
- **553.**
  1. Ouvrir « Déplacer les panneaux », puis « ✥ Placement libre » (`#rp9-layout-mode-free`).
  2. Sélectionner des panneaux (clic, « Sélection multiple » ou lasso), puis Ctrl+C. La note doit afficher « Copié — N panneaux en mémoire. »
  3. Faire « Voir » sur le pan B. Cela ferme le mode glisser (`loadArea`) : rouvrir « Déplacer les panneaux » puis « Placement libre ».
  4. Survoler la cible, puis Ctrl+V. Le gestionnaire `keydown` de `layoutEditor.ts` exige `ctx.layoutMode`.
- **551.** En Placement libre, glisser un panneau libre sur une cheminée et observer la silhouette rouge.

### Observation « Modifications non enregistrées » : RÉFUTÉE telle qu'énoncée

Sonde v2.mjs, réouverture du 404 : `dirty=false` au chargement et toujours `false` à l'étape Panneaux. `dirty=true` n'apparaît qu'après un clic sur « Voir » (sélection d'un pan, `loadArea`, puis `pitchedRecompute`).

Le déclencheur est donc la sélection d'un pan, pas la réouverture. Cela reste un faux « modifié » (un simple changement de pan marque le calepinage comme modifié), mais le champ fautif n'a pas été isolé.

### Observation « deux 403 par chargement » : environnement, pas un défaut produit

Sonde v1.mjs : les deux réponses 403 sont `GET /maps/hybrid/style.json?key=factice-l5t` et `GET /fonts/...pbf?key=factice-l5t`. Elles viennent de la clé de carte factice de la pile d'essai, et l'application se replie sur « Imagerie satellite indisponible ».

### Observation « Mode pente » persistant : CONFIRMÉE

Le message est posé à chaque recalcul par `optimizer.ts::pitchedRecompute` (ligne ~1612). Il couvre aussi le cas 574 (b) ci-dessus.

## Non couvert

- ACAL554 : non jouée, aucune analyse.
- Effet de 574 (b) sur la production estimée.
- Champ exact qui passe à « modifié » sur « Voir ».
- Fermeture éventuelle du mode glisser lors d'un changement d'étape.
- 553 et 551 non jouées à l'écran ; seuls les gestes sont fournis.

## Remarques OPTIONNELLES (hors correction)

- `zones.ts::renderAreasPanel` (lignes ~636 et ~656) : sur un pan non posé, la ligne affiche « — panneaux · non calculé · non calculé ». Le premier « non calculé » est la puissance, le second l'accès solaire, et c'est conforme à la lettre d'ACAL728. Proposition : écrire « accès solaire non calculé » dans `triPans.ts::mentionAcces`.
- `panVerrouille.ts::motifPanVerrouille` : « Zone 1 verrouillé » (accord au masculin avec un nom féminin).
- Sur le 390, le sous-total du bâtiment diffère légèrement de la ligne de sa Zone 2 (a728b.out). Non instruit.
