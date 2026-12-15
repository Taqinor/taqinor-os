# Verdicts du lot T2 (traces 2026-12-15-cloud), vérificateur neuf, lecture seule

Code jugé : `git diff --stat 3f2a0764 HEAD -- . ':!docs'` est vide, donc le code des traces (3f2a0764) est bien la HEAD 72e00e6d hors docs.
Tâches lues en entier dans taches.md (l. 32, 50, 80, 110, 131, 164, 167, 197).

## Tableau

| tâche | verdict | preuve (capture ouverte, valeur, code) | reste (clause manquante, geste, où) |
|---|---|---|---|
| ACAL1330 | **non** | Capture _2_Panneaux ouverte : en-tête « 60 panneaux · 43,20 kWc », « Panneaux 60 », « Puissance 43,20 kWc », « Pose actuelle : 60 panneaux · 43,20 kWc », 60 modules (6 × 10) sur une PARTIE du toit 22 × 30 seulement (un re-pavage remplirait le toit). Capture _3_rouvert ouverte : « 60 panneaux · 43,20 kWc » après rechargement. ACAL1330.json : `empreinte_document` 96ccdd7b… identique avant, après chargement et après rechargement ; n = 60 ; result 60 / 43,2. Chemin : `roof-tool-pro11.ts:2134-2138`, `close(Array.isArray(posed?.panels))` puis `layoutEditor.rejouerPoseEnregistree(posed, true)` (rejoue `geometry.panels` quel que soit `poseManuelle`). | La « preuve en direct » demande aussi : « puis un panneau retiré ⇒ "Enregistrer" écrit 59 ». Ce geste n'a pas été joué ; il est jouable ici. Geste : Panneaux, retirer un module, « Enregistrer le calepinage », puis GET layout ⇒ 59 panneaux et result 59. Voir le point (d) plus bas. |
| ACAL1925 | **non** | Captures _1 et _5 ouvertes : « Largeur (m) » au-dessus de « 30 », « Longueur (m) » au-dessus de « 22 », « Rotation (°) » et « Rotation du site (°) » au-dessus de leur champ, « Décalage de la copie (m) » au-dessus, « Module du pan » au-dessus du sélecteur, qui est contenu (le texte « CALX109 Module mxovghpp6 » est entier). ACAL1925.json : 5 × `auDessus: true`, `depasse: false`, select droite 1377 < panneau 1424, label `flex-col`. Script : il mesure seulement, il ne touche pas au DOM. | Toutes les clauses du « fini quand » sont vues. Manque la « preuve en direct » « 1440 × 900 clair **et sombre** » : aucune capture en thème sombre. Le thème sombre est jouable ici (`.dark` sur <html> : `frontend/src/styles/calepinage/49-jetons-v2.css:10`, bascule dans `frontend/src/design/theme.js`). Geste : passer en sombre, puis refaire les 5 captures. |
| ACAL1907 | **non** | Captures _1, _2, _3 et n_1 ouvertes. (a) zoom « Zoomer » y=157 et « Dézoomer » y=201, sous le bandeau (bas à 140) ; la pile est relative à la carte (`50-coque-atelier.css:618` `top:16px`), donc elle suit n'importe quel bandeau. (b) Expert > Résultats : panneau 108,156 · 1316 × 728, blanc, opacité 1, `nbDehors 0` ; sur la capture _3, ni « Recherche limitée », ni coin doré, ni barre d'outils. (c) « Localiser » 99 × 44, fond blanc, `bgImage none` (capture _2 conforme). (d) `sombres: []` ; rien de sombre au-dessus du bandeau sur _1 et n_1. | Les quatre points sont vus en clair. Manque « clair et sombre » (preuve en direct), jouable ici : même geste que pour ACAL1925. Le bandeau GPS ou C&I n'a pas été obtenu (le bandeau « Calcul de la conception… », 52 px, l'a remplacé) : admissible, puisque le décalage est structurel. |
| ACAL1665 | **non** | Capture _4_reco ouverte : carte RECOMMANDATION « Vous avez choisi le plus de panneaux possible : 198 posés. », alors que l'en-tête dit « 13 panneaux · 9,36 kWc » et la carte « 13 × 720 W » ; « PANNEAUX À POSER » = « — » ; aucun « 400 ». Capture _2 ouverte : aucun 400. ACAL1665.json (script livré) : même ligne « 198 posés » aux 4 étapes Expert. | **Chiffre faux visible par le client** : 198 au lieu de 13 (voir le point (a) et D-1665). La forme littérale « 13 posés — le plus possible » n'est pas atteignable sur ce chemin (voir le point (a)). La cible facture (4) n'est pas vue, faute de cible servie ici. Geste qui prouverait la tâche : ici, une fois le code corrigé, rouvrir le calepinage 85 et lire « … : 13 posés ». |
| ACAL1980 | **non** | Captures _2, _3 et _4 ouvertes. Guidé > Électrique (_3) : le message est dans une bande « À régler » pleine largeur AU-DESSUS de la carte, avec « Choisir un module » ; le panneau d'étape (« Le raccordement ») ne le porte pas. ACAL1980.json `guideElec.messageDansPanneau: false`. Code : la ligne est rendue par `BandeauxCoque.jsx::BandeauAlertes` → `LigneModule` (`cal-coque-alertes`), pas par le panneau d'étape. En Expert, `expertElec.messageDansPanneau: true` : c'est le texte rouge `#rp9-pan-module-erreur` près du sélecteur, hors champ sur la capture _4, sans ton « À régler » ni lien. | Clause « s'affiche dans le panneau de l'étape Électrique », avec « le panneau porte le message, ton À régler, avec le lien » : non tenue. Voir le point (b). La clause « non seulement la pilule grise » est tenue (aucune pilule du message sur _3). |
| ACAL1808 | **non** | Captures coin1, coin2, coin3, _4, _5, _7 et _8 ouvertes. Contour fermé hors plein écran : `plein: false`, `cadre: carte`, capture _5 « Contour tracé », « 32 panneaux · 23,04 kWc ». Persistance : `doc {zones:1, outline:4, sommets:4}` ; capture _7 rouverte : « 32 panneaux · 23,04 kWc ». Consigne « 2 · Touchez la carte pour poser chaque coin, puis « Terminer le tracé » » vue. | (1) Capture _8 : « Cliquez les coins de votre toit. Double-cliquez pour fermer et lancer le calcul. » sur écran tactile, après « Annuler le dernier point ». Cela contredit « aucune consigne ne dit cliquez ». (2) « Touchez le premier coin pour fermer » n'est jamais vu : l'écran dit « Touchez « Terminer le tracé » pour fermer le toit… » (JSON coin3, coin4). (3) « Au bureau (souris), les consignes de clic restent » n'est pas joué pour l'étape des coins (seule l'étape 1 « …puis cliquez le premier coin » apparaît, sur ACAL1907n_1 à 1440). Jouable ici en Chromium bureau. Voir le point (c). |
| ACAL1719 | « NON JOUABLE ICI » **contesté** | Capture _2 ouverte : après « Raccorder automatiquement », l'écran dit « Choisissez d'abord le module de ce toit… / Aucun onduleur n'est choisi : choisissez-le dans le menu « Onduleur »…, puis relancez « Raccorder automatiquement » » (`AffectationChaines.jsx:63` `causeSansChaine`, `:77-78` `AUCUN_ONDULEUR`). La cause dite est le matériel non désigné, pas PVGIS. Le module (probe2.json : produit-31 et produit-32) et l'onduleur (ACAL1719.json : Huawei 10 kW « En stock ») existent tous deux dans la démo. | Le geste demandé par l'écran n'a pas été tenté. Geste, ici : Panneaux, module Jinko 710W ; Électrique, onduleur Huawei 10 kW ; Enregistrer ; « Raccorder automatiquement » ; puis télécharger le plan de câblage et le plan de pose (chaîne de 9 et chaîne de 3). Que la chaîne se forme alors n'est PAS vérifié par moi. |
| ACAL1641 | « NON JOUABLE ICI » **contesté** | Même cause que ACAL1719. La trace admet elle-même que la moitié « · non raccordé » était testable sans chaîne et n'a pas été survolée. | Geste : « Déplacer les panneaux », survoler un module, lire « · non raccordé » ; puis, après le geste ACAL1719, « · chaîne 1 ». |

Comptes : sans réserve 0 · avec test nommé 0 · non 6 · NON JOUABLE contesté 2/2.

## Points tranchés

**(a) ACAL1665, « 198 posés »** : ce n'est PAS l'artefact `poseSurfaces`.
- Le script livré retire `poseSurfaces` (`scripts/ACAL1665.spec.js` l. 7 : `delete d.poseSurfaces`).
- L'en-tête lit 13 et non un total gonflé ; l'artefact de `panStats.ts:323-347` gonfle l'en-tête, pas cette note.
- 198 vient de `optimizer.ts:663` : `placed = motif ? 0 : poseDessineeDuPanActif(ctx) ?? Math.min(ctx.neededPanels, capacite)`. `poseDessineeDuPanActif` (`optimizer.ts:296-298`) rend `undefined` hors `layoutMode`.
- Le rejeu de la pose enregistrée (`rejouerPoseEnregistree` → `hydrateLayout`) ne met pas `layoutMode` : le seul `ctx.layoutMode = on` est dans `setLayoutMode`, `layoutEditor.ts:1815`. Donc placed = min(400, capacité 198) = 198 ; la ligne « Panneaux qui tiennent : 198 » est la capacité du toit.
- Conclusion : défaut d'ÉCRAN réel. C'est un jumeau de l'appelant du rejeu ACAL1330, non mis à jour. Réserve : l'état (13 posés, « le plus », toit de 198) a été construit par l'API ; le chemin utilisateur (« − » puis Enregistrer puis rouvrir) n'a pas été rejoué.
- Forme du texte : en ERP, `optimizer.ts:682` remplace toujours la note par `noteLePlus` quand `estLePlus` est vrai. La branche `texteSurDevis` « N posés — le plus possible » (`affichageErp.ts:126`) est donc masquée dans cette carte. La forme « le plus de panneaux possible : N posés » tient la règle « en mots, jamais 400 ». La clause n'est pas vue parce que N est faux, pas à cause de la formulation.

**(b) ACAL1980** : la tâche dit trois fois PANNEAU D'ÉTAPE :
- le titre « Dire dans le panneau d'étape » ;
- le « fini quand » « dans le panneau de l'étape Électrique » ;
- le Then « le panneau porte le message, ton À régler, avec le lien de réparation ».

La bande `cal-coque-alertes`, au-dessus de la carte, n'est pas le panneau d'étape (`cal-panneau-etape`). Le commentaire de `zones.ts:1173-1174` dit d'ailleurs « le dit dans le panneau de l'étape », ce que le rendu ne fait pas. La mention de `BandeauxCoque.jsx` dans « Emplacement » ne change pas le « fini quand ». Verdict : non. D1 est réel.

**(c) ACAL1808** : aucune clause n'exige Safari réel.
- La tâche fixe elle-même « Chromium iPhone 13 au toucher natif (CDP) ».
- Sous Chromium, `page.touchscreen.tap` envoie `Input.dispatchTouchEvent` (CDP) : vu dans `frontend/node_modules/playwright-core/lib/coreBundle.js`, `RawTouchscreenImpl.tap`. Le viewport 390 × 844 est celui de l'iPhone 13.
- La limite « pas CDP natif, WebKit absent » de la trace est donc sans objet.
- Le défaut « Cliquez… » est réel : `mapDraw.ts:1404-1410` `undoLastPoint` remet `t.clickCornersToClose` (texte souris, sans test du pointeur) quand il ne reste aucun sommet, alors qu'`etatVide.ts::consigneTrace('efface', tactile)` existe. Même texte à `mapDraw.ts:1596`.
- Le glissement de la carte est réel, mais pas tout à fait comme décrit. Sur la capture coin1, aucun décalage. Sur coin2, l'en-tête passe sur 2 lignes (« Modifications non enregistrées ») et tout descend : `#rp9-map` y 211 → 254 (+42,8 px), hauteur 568,8 → 526. Le contenu de la carte, lui, ne descend que d'environ 21 px : le 1er coin est vu en (90,461) au lieu de (90,440) sur _4, juste sous la pastille « Touchez « Terminer… » » (y ≈ 420-460). Le toucher de fermeture à (90,440) tombe donc sur la pastille.
- La puce « Annuler » (y 544-588) est bien dans la zone de tracé (carte 211-780) sur coin1 à coin4. En revanche, le point défait par erreur à (cx+60, 567) n'est pas dans le script livré : non établi.

**(d) ACAL1330** : la clause « non re-pavée » est prouvée par la relecture du document, pas seulement par un compte.
- `empreinte_document` = SHA-256 du JSON trié du document hors clés volatiles (`services/layout.py:143-154`). Elle est identique avant, après chargement et après rechargement, en plus de n = 60 et result 60 / 43,2.
- À l'écran, 60 modules sur une partie du toit seulement.
- Limite : l'empreinte prouve que le contenu n'a pas changé, pas qu'aucune requête d'écriture n'est partie. Le script n'écoute pas le réseau, et le 409 de la console n'est pas identifié (URL non journalisée).

## Défauts

| défaut | geste | attendu | vu | réel ? |
|---|---|---|---|---|
| 1665-D1 | ouvrir un calepinage posé à 13, choix « le plus », Expert | « 13 posés » | « 198 posés » (_4_reco) | RÉEL, défaut d'écran (`optimizer.ts:663/682`, `layoutMode` non posé au rejeu). Réserve : état créé par l'API. Rattaché à ACAL1665, jumeau d'ACAL1330 |
| 1980-D1 | Guidé > Électrique, module archivé | message dans le panneau d'étape | message dans la bande au-dessus de la carte, qui décale le rail de 44 px (y=200) | RÉEL, défaut d'écran, ACAL1980 |
| 1980-D2 | Guidé > Panneaux, module archivé | une seule lecture du module | « Aucun panneau choisi — 720 Wc », « Module posé : Panneau Jinko 710W », en-tête 9,23 kWc = 13 × 710 (_2) | RÉEL (vu), hors tâche ; vient de l'archivage provoqué au shell |
| 1808-D1 | toucher 1 coin puis « Annuler le dernier point » | consigne tactile | « Cliquez… Double-cliquez… » (_8) | RÉEL, défaut d'écran (`mapDraw.ts:1408`), ACAL1808 |
| 1808-D2 | 2 premiers touchers « avalés » par la pastille | — | ACAL1808.json : coin 1 posé dès le 1er toucher | NON ÉTABLI par les fichiers livrés (exécution antérieure non rendue) |
| 1808-D3 | coin 1 puis coin 2 | carte stable | +42,8 px pour le cadre, ≈21 px pour le contenu, 1er coin sous la pastille (coin1 vs coin2, _4) | RÉEL, défaut d'écran ; apparaît avec « Modifications non enregistrées », pas strictement « après le 1er coin » |
| 1808-D4 | puce « Annuler » dans la zone de tracé | hors zone | y 544-588 dans la carte | placement RÉEL ; annulation accidentelle NON ÉTABLIE |
| 1808-D5 | fin de tracé | lisible | « Calcul prêt… » chevauche la carte « Contour tracé » ; « 6,2 m » chevauche le zoom (_5) | RÉEL (vu), hors clause |
| 1330-D1 | `roof_layout` avec `poseSurfaces` de l'exemple | 60 | 204 | Artefact de la donnée de démo, établi par le vérificateur précédent ; ACAL1330iso.json lu, non rejoué |
| 1907 (remarque) | Expert > Résultats | — | « Aucune norme électrique n'est choisie… » listé 2 fois (_3) | RÉEL (vu), hors tâche |

## FACULTATIF
- ACAL1665.md cite une sonde `scripts/ACAL1665_pose_tenue_probe.spec.js` et des variantes 9×8 / 11×8 / 14×8 (ids 87-89) : aucun de ces fichiers n'est livré (absents de scripts/ et de frontend/e2e/acceptation). La capture _4_reco n'est pas produite par le script livré. Sa valeur est quand même recoupée par ACAL1665.json.
- ACAL1808 : « Tracé libre » n'est pas visible au téléphone (`libreCount 0`), donc le Given n'est pas joué à la lettre (l'outil polygone était actif par défaut).
- ACAL1925 _1 : « Largeur (m) 30 / Longueur (m) 22 » alors que la carte cote 22,0 m en largeur et 30,0 m en hauteur. Inversion possible, non vérifiée, hors tâche.

## Captures
OUVERTES (21) : ACAL1330_2_Panneaux, ACAL1330_3_rouvert, ACAL1665_2_expert_panneaux, ACAL1665_4_reco, ACAL1925_1_Largeur_m_, ACAL1925_5_Module_du_pan, ACAL1907_1_guide_toit, ACAL1907_2_expert_toit, ACAL1907_3_expert_resultats, ACAL1907n_1_guide_toit, ACAL1980_2_guide_panneaux, ACAL1980_3_guide_electrique, ACAL1980_4_expert_electrique, ACAL1808_3_coin1, ACAL1808_3_coin2, ACAL1808_3_coin3, ACAL1808_4_premier_coin, ACAL1808_5_premier_coin_precis, ACAL1808_7_rouvert, ACAL1808_8_apres_annuler, ACAL1719_2_apres_auto.
NON OUVERTES : ACAL1330_1_ouverture, ACAL1330_2_Résultats, ACAL1665_1_guide_panneaux, ACAL1665_3_expert_{Toit,Électrique,Résultats}, ACAL1925_2/3/4 (couvertes par les mesures JSON), ACAL1907n_2, ACAL1907n_3, ACAL1980_1, ACAL1808_1, ACAL1808_2, ACAL1808_3_coin4, ACAL1808_6, ACAL1719_1.
