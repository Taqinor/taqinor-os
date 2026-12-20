# Preuves en direct — coque, toit et 41-A (lot 64, session cloud, 20/12/2026)

Base rejouée : origin/lot64/assemblage. Une base de démonstration par voie, données inventées, météo de société préparée dans chaque base. Les verdicts de fidélité viennent d’un relecteur neuf (maquettes v2).

## ACAL1282 — Coque plein écran de l'atelier — SHA 0dd23ff31

SHA rejoué : 0dd23ff3141ff976e8466c8986e63b61fb24aed5 (worktree /home/user/wt/l64v1, branche lot64/preuves-coque-v1). Pile voie 1 : base pile64_1 (profil de départ société appliqué : 16 clés), API 8210, front 4210. Données inventées : calepinage 1 (banc « complet » : 12 panneaux, 8,52 kWc, pente 22° non confirmée) = passe 1 ; calepinage 2 (banc « relevé » : pente 24° mesurée, sans matériel) = passe 2. Mesures par `getBoundingClientRect` à 1440 × 900, thème clair, Guidé. Bandeau système « Le tri quotidien des problèmes n'a jamais tourné. » (Celery beat absent de la pile) masqué dans les captures seulement.

| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| C1 `/calepinage/:id` : aucun menu latéral ni en-tête de l'ERP | PASS : enfants de `#root` = `.cal-coque` seul (+ sr-only, bandeau système) ; seuls `nav` = « Étapes » (x16, 76 px) et le panneau | PASS : idem sur le calepinage 2 | mesure m2.mjs ; `/calepinage` (liste) garde le menu de 240 px, `/crm/leads/1` aussi |
| C2 carte « ≈ x 100 à 970 » | REMPLACÉE (D-ACAL-281) : `#rp9-studio-scene` x 108 → 1024 (largeur 916, y 156, h 728) | idem | le panneau de 384 px (D-ACAL-281) + marge 16 rend 970 impossible : 1440 − 16 − 384 = 1040, moins 16 d'écart = 1024 |
| C3 panneau d'étape 384 px à droite | PASS : `#rp9-studio-inspecteur` = `cal-panneau-etape` (1040, 156, 384 × 728) | PASS : identique | mesure |
| C4 bandeau (16, 16), haut de 56 px | PASS : (16, 16, 1408 × 56) | PASS : (16, 16, 1408 × 56) | mesure |
| C5 ids `#rp9-studio-scene` au centre, `#rp9-studio-inspecteur` à droite | PASS (valeurs C2, C3) | PASS | mesure |
| C6 mode lead rend son écran d'avant, à l'octet près | PASS par test : `ToitureDesign.golden.test.jsx::« mode lead : DOM + journal du builder »` (assertion lue : `figer('toitureDesign.lead.html', dom)` compare au golden commité) ; relancé : 2 fichiers, 4 passés | n/a | vitest du 20/12 ; ne se joue pas à l'écran (la fiche `/crm/leads/1` est la page du lead, pas le mode lead de l'atelier) |
| C7 conception d'un devis (`/ventes/devis/:id/design`) même coque | PASS : bandeau (16,16,1408×56), scène 108→1024, panneau 384 (devis DEV-DEMO-0001) | n/a | mesure m2.mjs sur `/ventes/devis/1/design` |
| C8 atteignable depuis la liste | PASS : clic sur la carte du calepinage 1 dans `/calepinage` → `/calepinage/1`, coque rendue (la carte-lien remplace le lien « Ouvrir » : aucun texte « Ouvrir » dans la liste, 0 lien trouvé) | n/a | liste2.mjs |
| C9 la carte remplit le centre (affichage de la carte elle-même) | non jouable ici : « Carte indisponible : la clé MapTiler n'est pas configurée » (pas de clé ni de tuiles) | idem | à jouer sur le poste |
| C10 test rouge + mutant « coque en mode lead » | test lu : `ToitureDesign.calepinage.test.jsx` « bandeau, rail, carte et panneau dans l'ordre de la maquette… » (`findByTestId('cal-coque')`) ; `module.config.test.jsx::ACAL1282` relancé : passé ; mutant non rejoué | n/a | assertions lues, mutant NON vérifié |

### À jouer sur le poste
C9 : carte réelle (clé MapTiler) remplissant le centre ; simulation (Celery absent : « queued » sans fin, voir ACAL1312/1285 pour l'étape Résultats).

### Amendements proposés
- 20/12/2026 (D-ACAL-281 consacré) : remplacer « la carte remplit le centre (≈ x 100 à 970) » par « la carte remplit le centre (x 108 à 1024, 916 px de large à 1440 × 900) » et « atteignable depuis la liste (lien « Ouvrir ») » par « atteignable depuis la liste (clic sur la carte du calepinage) ».

### Correction
Aucune.

### Planches à juger
- `captures/coque/ACAL1282-planche-p1.png` : gauche = maquettes-v2/Main.dc.html (1440 × 900) ; droite = écran réel `/calepinage/1?onglet=pente` Guidé, étape Toit (1440 × 900 ; étape lue dans le DOM : `cal-etape-toit` porte `aria-current="step"`, « Étape 1 sur 5 », « Le toit »). Planche entière 2892 × 920. Refaite le 20/12 : la première capture montrait l'étape 3 Électrique (l'atelier rouvre la dernière étape ouverte), relevé par le relecteur neuf ; la mention « étape Toit » était alors fausse.
- `captures/coque/ACAL1282-planche-p2.png` : idem avec `/calepinage/2?onglet=pente` (même lecture du DOM).
Carte vide dans l'écran réel (MapTiler absent) : écart d'environnement, à ne pas juger.

## ACAL1284 — Rail vertical d'étapes — SHA 0dd23ff31

SHA rejoué : 0dd23ff3141ff976e8466c8986e63b61fb24aed5. Pile voie 1 (pile64_1, API 8210, front 4210). Passe 1 = calepinage 1 (étape 3 « Électrique » en cours), passe 2 = calepinage 2 (étape 3 aussi, Panneaux « fait »). Mesures Playwright (script rail.mjs), 1440 × 900, Guidé, bandeau système masqué.

| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| C1 rail à gauche, 5 étapes empilées Toit, Panneaux, Électrique, Résultats, Documents + « Avancé » en bas | PASS : x 16, largeur 76 ; tuiles y 167, 255, 343, 431, 519 ; Avancé y 814 | PASS : même ordre, même géométrie | `cal-rail-etapes` boundingBox |
| C2 largeur 76 px (D-ACAL-190) | PASS : 76 | PASS : 76 | idem |
| C3 tuile active, clair : bleu nuit | PASS : fond rgb(12,19,53), texte blanc (Électrique) | PASS | getComputedStyle |
| C4 tuile active, sombre : or #e2b54a, texte bleu nuit (D-ACAL-281) | PASS : fond rgb(226,181,74), texte rgb(12,19,53) | non rejoué en sombre (même composant) | sombre.mjs, planche sombre |
| C5 clic « Panneaux » change le panneau et le bouton de pied sans recharger la carte | PASS : « Étape 3 sur 5 / Voir les résultats » devient « Étape 2 sur 5 / Raccorder les panneaux » ; `#rp9-map` et `#rp9-studio-scene` : même nœud DOM, 1 seule navigation | PASS : idem | evaluate avant/après |
| C6 Toit affiche « 1 à régler » | PASS : « Toit / en cours / 1 à régler » (Électrique 3, Résultats 1) | PASS : Toit en cours, chip présente (tuiles lues sur cal 2 : Panneaux « fait ») | texte de la tuile |
| C7 « Avancé » rouvre les blocs de l'ancienne carte | PASS : feuille `.cal-coque-avance` présente, onglets `cal-onglet-panneau`, `cal-onglet-fiches` | PASS | evaluate |
| C8 mode expert rouvre la bande `cal-onglet-*` | PASS : `?mode=expert` : data-expert=1, 5 onglets (fiches, affectation, masse-lestage, fixation, pompage) | PASS | evaluate |
| C9 persistance `?mode=expert` / `?onglet=` | PASS : `?mode=expert` gardé après rechargement ; clic Panneaux pose `?onglet=fiches` | PASS | reload |
| C10 clavier flèches haut/bas | non jouable en direct (non joué) : test nommé `Rail.clavier.test.jsx` « flèche bas / haut déplacent le focus d’une étape à l’autre, jusqu’à « Avancé », en bouclant » : assertions lues (focus boutons[1], retour [0], haut depuis 0 = Avancé, bas = [0]) | idem | vitest : Rail.test.jsx + Rail.clavier.test.jsx : 2 fichiers, 126 tests passés |

### À jouer sur le poste
Clavier en vrai navigateur (C10 couvert par test jsdom seulement) ; thème sombre en passe 2 ; carte réelle (clé MapTiler absente de la pile).

### Amendements proposés
Le plan dit « Avancé rouvre la bande d'onglets » : en Guidé « Avancé » ouvre une feuille contenant les onglets utiles (panneau, fiches) ; seule la bande complète (5 onglets) vient avec `?mode=expert`. Amendement daté 20/12/2026 : préciser « feuille Avancé (2 onglets) » vs « bande complète en mode expert ».

### Correction
Aucune.

### Planches à juger
- captures/coque/ACAL1284-planche-p1.png (maquette Main.dc.html | écran passe 1, clair, 1440×900, 106 Ko)
- captures/coque/ACAL1284-planche-p2.png (maquette Main | écran passe 2, 105 Ko)
- captures/coque/ACAL1284-sombre-p1.png (maquette ToitSombre | écran sombre passe 1, 107 Ko)

## ACAL1285 — Cadre du panneau d'étape et écran des cinq étapes — SHA 0dd23ff31

SHA rejoué : 0dd23ff3141ff976e8466c8986e63b61fb24aed5. Pile voie 1. Passe 1 = calepinage 1, passe 2 = calepinage 2 (données inventées différentes). Chaque étape ouverte par clic sur `cal-etape-<clé>`, 1440 × 900, mesures getComputedStyle (script cadre.mjs).

| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| C1 Toit : « Étape 1 sur 5 » 12 px + titre 24 px, pied « Poser les panneaux » | PASS : 12px, « Le toit » H2 24px, pied « Poser les panneaux » | PASS : identique | mesure |
| C2 Panneaux : écran propre (`cal-panneaux-module`, option facture/max, sens de pose), « Étape 2 sur 5 », titre 24 px, pied « Raccorder les panneaux » | PASS | PASS | mesure |
| C3 Électrique : « Étape 3 sur 5 », « Le raccordement » 24 px, pied « Voir les résultats » | PASS | PASS | mesure |
| C4 Résultats : écran `P_PanneauPertesUnifie`, titre « Les résultats » 24 px, pied « Préparer les documents » | PASS : H2 24px mais w 0 × h 0 (sr-only) ; pied « Préparer les documents » dans `.cal-coque-plein-pied` (cadre plein) | PASS : idem | pied.mjs ; écran avec « Lancer la simulation » (pas de simulation : Celery absent) |
| C5 Documents : dernière étape sans bouton de pied, « Générer le devis » dans l'écran | PASS : `.cal-coque-plein-pied` vide ; « Générer le devis » présent dans l'écran | PASS | pied.mjs |
| C6 étapes 4 et 5 : en-tête lu par lecteur d'écran, sans tête visible (amendement 06/12/2026, D-ACAL-190) | PASS : « Étape 4/5 sur 5 » et titre présents dans le DOM, largeur et hauteur 0, non visibles | PASS | mesure |
| C7 `cal-action-etape-suivante` | PASS sur Toit/Panneaux/Électrique (3 pieds) ; sur Résultats le pied vit dans le cadre plein (sans ce data-testid dans les mesures : `cal-action-etape-suivante` null) | idem | mesure |
| C8 « Avancé » montre les blocs de l'ancienne carte | PASS : feuille « Avancé » : estimation rapide, Comparer les variantes, Photos du site, Relevé de visite, Montrer au client, référence, nom, statut, responsable | PASS : idem (calepinage 2) | evaluate `.cal-coque-avance` |
| C9 tests | non jouable en direct pour l'ancienne carte dissoute : test nommé `AtelierPanneaux.test.jsx` (« ACAL1293 … l'étape Toit guidée de la VRAIE coque » : « Étape 1 sur 5 » dans `.cal-panneau-etape-rang`, ordre tête / corps / pied, lu l.672-675) ; fichier : 44 passés | idem | vitest : 1 fichier, 44 tests passés |

### À jouer sur le poste
Résultats avec une vraie simulation (Celery absent : « Lancer la simulation » reste en file) ; lecteur d'écran réel pour C6.

### Amendements proposés
C7 : le plan dit « bouton or de pied = ETAPES[].action » ; sur Résultats (cadre plein) le bouton est monté dans le pied plein et n'a pas le data-testid `cal-action-etape-suivante`. Amendement daté 20/12/2026 : le dire, ou donner le même data-testid. À examiner (non corrigé : hors périmètre de preuve).

### Correction
Aucune.

### Planches à juger
captures/coque/ACAL1285-panneaux-p1.png (maquette Panneaux | écran passe 1, 130 Ko) ; ACAL1285-panneaux-p2.png (passe 2, 129 Ko) ; ACAL1285-electrique-p1.png (119 Ko) ; ACAL1285-resultats-p1.png et -p2.png (refaites le 20/12 contre la maquette ResultatsIncomplet.dc.html — l'écran réel est l'état « Production pas encore calculée », d'abord comparé à tort à Resultats ; `/calepinage/1` et `/2?onglet=production`, « Étape 4 sur 5 » lue dans le DOM, 108 et 111 Ko) ; ACAL1285-documents-p1.png (143 Ko).

## ACAL1503 — un plat étroit qui reçoit les retraits de la société se rouvre fermé — SHA 0dd23ff31

Rejeu en navigateur réel (Chromium, 1440 × 900, atelier Expert) sur la pile de la voie 2 (base pile64_2, code 0dd23ff31). Table société posée par `PUT calepinage/parametres/` : rive 0,80 / égout 0,40 / faîtage 0,20 m. Fond de carte : repli neutre (clé de carte factice + 403 simulé sur api.maptiler.com, technique de `e2e/acceptation/acal10.spec.js::carteRefusee`). Passe 1 : plat 3 × 1,5 m (lead « Essai Plat 3x1.5 passe 1 », calepinage créé par l'API). Passe 2 : plat 2 × 1 m, autre lead et autre calepinage.

| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| 1. Le plat est créé, la note dit qu'aucun module ne tient (avant enregistrement) | PASS : « Toit créé : 3 × 1,5 m. », « Aucun module : les retraits saisis sur 4 arêtes (0,80 m, 0,80 m, 0,80 m et 0,80 m) ne laissent aucune surface posable sur ce pan de 1,50 m de large. » | PASS : « Toit créé : 2 × 1 m. », même phrase avec « 1,00 m de large » | captures/coque/ACAL1503-avant-p1.png, ACAL1503-avant-p2.png |
| 2. Après enregistrement puis rechargement, le toit est fermé | PASS : contour à 4 points, cotes 3,0 / 1,5 m, surface « ~5 m² » | PASS : surface « ~2 m² » | captures/coque/ACAL1503-apres-p1.png, ACAL1503-apres-p2.png |
| 3. Le tracé n'est plus « à terminer » | PASS : `#rp9-finish` (« Terminer le tracé ») désactivé et non visible | PASS : idem | sonde DOM, mêmes captures |
| 4. Console sans erreur | PASS : aucun `pageerror`, aucun « getPoint » ; seules 2 lignes « Failed to load resource … 403 » (les tuiles MapTiler refusées par mon routage de repli) | PASS : idem | sortie du script (liste `console.error`) |
| 5. Même phrase qu'avant l'enregistrement | PASS : phrase identique mot pour mot avant et après rechargement | PASS | sonde DOM |
| 5 bis. Libellé littéral « le retrait de rive ne laisse que … m » | REMPLACÉE : la note citée est celle du retrait uniforme ; pour des retraits PAR ARÊTE la note dit « les retraits saisis sur 4 arêtes (…) ne laissent aucune surface posable sur ce pan de … m de large » | REMPLACÉE | amendement du 15/12/2026 d'ACAL549 (suite d'ACAL1504 et ACAL1966, « à confirmer ») ; aucun D-ACAL trouvé pour ACAL1966 dans `decisions.yml` ; code `motifPanVide.ts` ligne 97 |
| 6. Le document n'est pas réécrit par l'ouverture | PASS : `layout_hash` 09c8005bde… et `modifie_le` 16:56:35.817641 identiques avant et après ouverture, `design-context.geometrie` identique | PASS : `c76aecb895…`, `modifie_le` 16:57:02.621538 identique | GET `calepinages/<id>/` et `design-context/` avant et après |
| 7. Test rouge / garde (D-ACAL-183) | `apps/web/src/scripts/roofPro11/zones.test.ts::ACAL1503 — un pan plus étroit que deux retraits se recharge fermé` : assertion lue (anneau posable `[]`, `formeDuContour(...)` `null`, pan normal inchangé) ; `scene3d.test.ts::ACAL1503 — anneau posable vidé…` : `rendre()` ne lève pas | idem | lecture du code, test non relancé ici |

Remarque : le rectangle créé par cotes porte 4 arêtes de type « rive » ; la table n'y applique donc que 0,80 m (égout et faîtage ne s'appliquent pas à un plat sans pente). Les calepinages D et G de la revue ne sont pas sur cette pile : remplacés par deux plats inventés.

### À jouer sur le poste
Rien de bloquant. Le rendu des tuiles réelles (clé MapTiler) n'est pas joué ici.

### Amendements proposés
Réécrire le Then d'ACAL1503 : « la note dit la cause mesurée de la pose vide (ACAL549 amendé, ACAL1966) : pour des retraits par arête, « les retraits saisis sur N arêtes (…) ne laissent aucune surface posable sur ce pan de … m de large » ». Daté du 20/12/2026 (à confirmer).

### Correction
Aucune (aucun défaut vu).

### Planches à juger
Aucune (tâche sans maquette comparée).

# ACAL1733 — « En savoir plus » déplie l'explication de la cible estimée — SHA 0dd23ff31

| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| « En savoir plus » déplie réellement quelque chose | PASS : bouton « En savoir plus » aria-expanded=false, bande 52 px ; clic : « Réduire », true, 88 px, 2 alertes cachées deviennent visibles (h 44 et 16) | PASS : même constat (bande 52 px puis 88 px, alertes cachées visibles) | captures/coque/ACAL1733-bande-p1.png, -deplie-p1.png, -bande-p2.png, -deplie-p2.png |
| absence de la bande « cible estimée » et de « (non vendue) » (facture 900 MAD, passe 1 ; 2500 industriel, passe 2) | PASS : « (non vendue) » absent, « Cible estimée » absent | PASS : idem | sorties p1733.js |
| texte « Estimation d'après… : N panneaux » (« (non vendue) » remplacé par « estimation ») | REMPLACÉE par ACAL1805 (coché, amendé 15/12/2026 ; id D-ACAL non trouvé) | idem | test lu : BandeauConceptionRapide.test.jsx::ACAL1733 (expect 'Estimation d’après les factures du lead : 4 panneaux') |
| cible estimée avec N panneaux servie par l'API | poste | poste | la cible servie reste `conception_en_cours` (pas de Celery) : aucun nombre de panneaux produit |

## À jouer sur le poste
- Cible estimée avec un nombre de panneaux : exige Celery (calcul de conception du lead) ; non jouée ici.

## Amendements proposés
- Aucun.

## Correction
- Aucune (pas de défaut vu).

## Planches à juger
- Aucune.

Non vérifié : tests vitest non relancés (assertions lues seulement) ; carte MapTiler simulée (clé factice, 403).

# ACAL1754 — l'atelier passe le fournisseur d'imagerie choisi par la société — SHA 0dd23ff31

| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| Given fournisseur_imagerie ≠ premier de la liste, Expert : la ligne « Image : » nomme le choisi | PASS : réglage {pays ma, choisi mapbox, autorisés [maptiler, mapbox]} → « Image : Mapbox Satellite (Maxar Vivid) — date et résolution non annoncées par le fournisseur » | PASS : {pays ma, choisi maptiler, autorisés [mapbox, maptiler]} → « Image : MapTiler — hybride satellite — date et résolution non annoncées par le fournisseur » | captures/coque/ACAL1754-image-p1.png, -p2.png (1440 × 900) |
| Persistance : rouvrir ⇒ identique, lu sur GET parametres/ | PASS : GET après PUT = les mêmes clés ; 2 ouvertures, même ligne | PASS : idem | sorties p1754.js |
| la carte utilise ses tuiles et son attribution | poste | poste | pas de vraie clé de carte ni de réseau : clés factices injectées (MapTiler et Mapbox), requêtes tuiles refusées 403 ; seule la ligne est vue |
| test rouge d'abord / mutant | lu, non relancé | | useAtelierBoot.test.js::« le fournisseur choisi, les fournisseurs admis et l’attribution passent ; la carte prend le choisi » : assertions lues (imageryDesReglages toEqual 4 clés ; resolveImageryProvider id 'mapbox') |

Écart observé (sans correction) : sans `imagerie.pays`, le choix du fournisseur est ignoré (ligne « Image : MapTiler » alors que mapbox est réglé, vu avant d'ajouter le pays). C'est voulu par le code (`contexteAtelier.js::imagerieReglee`, test « SANS pays : aucun contexte »), mais le Given du plan ne parle pas du pays.

## À jouer sur le poste
- Tuiles et attribution réelles à l'écran (clé de carte réelle).

## Amendements proposés
- ACAL1754, daté 20/12/2026 : « Given une société dont `imagerie.pays` ET `imagerie.fournisseur_imagerie` sont réglés (le fournisseur seul, sans pays, ne change pas le fond de carte) ».

## Correction
- Aucune.

## Planches à juger
- Aucune.

Non vérifié : vitest non relancé ; clés de carte factices.

# ACAL2088 — reprises de l'outil de toit nées des rejeux (549, 1504, 554, 574, 1408, 1515, 1422, 1828) — SHA 0dd23ff31

Rejeu partiel : seul le geste de 549 / 1504 a été joué à l'écran (même geste qu'ACAL1503, voir ACAL1503.md) ; les autres reprises sont couvertes par un test nommé dont l'assertion est lue (D-ACAL-183) et restent à jouer sur le poste.

| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| ACAL549 / 1504 : une ligne vidée par le retrait nomme le retrait, pas les obstacles | PASS : toit plat 3 × 1,5 m, retraits 0,80 : « Aucun module : les retraits saisis sur 4 arêtes (0,80 m, 0,80 m, 0,80 m et 0,80 m) ne laissent aucune surface posable sur ce pan de 1,50 m de large. » | PASS : toit 2 × 1 m, même note avec « 1,00 m » | ACAL1503.md, captures/coque/ACAL1503-apres-p1.png, -p2.png ; test lu optimizer.test.ts::ACAL549 — causeDuPanVide « le retrait passe AVANT les obstacles » |
| libellé « le retrait de rive … ne laisse que 0,00 m » (test optimizer.test.ts) | REMPLACÉE : phrase de l'écran amendée le 15/12/2026 (ACAL549, ACAL1504, ACAL1966) ; D-ACAL non trouvé | idem | l'assertion du test garde encore l'ancienne phrase de `causeDuPanVide.message` ; à réaligner si l'écran ne l'utilise plus |
| ACAL554 : report de réglages copie aussi le type de toit, annulable par ↶ | poste | poste | test lu zones.test.ts::ACAL1527 (expect roofType ['flat','flat','flat'] puis undo ['flat','pitched','pitched']) et ACAL554 « un seul pan ⇒ pas de bouton ; deux pans ⇒ le bouton » ; geste non joué |
| ACAL574 : pan existant refuse pente / azimut / type de toit avec le motif nommé | poste | poste | tests nommés : optimizer.test.ts::ACAL574 (liveResolveFlat/Pitched), zones.test.ts::D1 (ACAL574) ; assertions non lues en détail |
| ACAL1408 : la teinte d'accès change la couleur effective du panneau | poste | poste | scene3d.test.ts::ACAL1408 ; non lu en détail |
| ACAL1515 : une couleur par module, celle de la légende | poste | poste | shadingUi.test.ts::ACAL1515 ; non lu en détail ; la ligne 2761 du plan la garde ouverte |
| ACAL1422 : le plan se recadre quand le tiroir se replie / déplie | poste | poste | usePlanALEntreeDEtape.test.jsx::« déplier la poignée du tiroir rappelle cadrerDansZoneLibre » (assertion lue : nombre d'appels de cadrerDansZoneLibre augmente après le clic) ; le cadrage réel à l'écran n'est pas mesuré |
| ACAL1828 : la dalle suit le thème ; page publique inchangée | poste | poste | scene3d.test.ts::ACAL1828 (2 describe), mapDraw.test.ts::ACAL1828, underlay.test.ts::ACAL1828 ; non lus ; ligne 2761 : ouverte |

## À jouer sur le poste
- 554, 574, 1408, 1515, 1422, 1828 : le geste de chaque tâche sur la pile (teinte de légende, report, recadrage du tiroir, thème sombre) n'a pas été joué ici ; sans plan de pose ni simulation lancée (pas de Celery), l'état d'un résultat coloré n'est pas atteint.

## Amendements proposés
- ACAL2088, daté 20/12/2026 : préciser que le rejeu de 549 / 1504 vaut pour l'écran de la note (phrase des retraits saisis), non pour `causeDuPanVide.message`.

## Correction
- Aucune.

## Planches à juger
- Aucune.

## ACAL1188 — Raccordement : sixième contrôle « Limitation de l'injection » et champ « Dispositif qui limite l'injection » — SHA 0dd23ff31

Pile voie 3 (base pile64_3, API 8230, front 4230), 1440 × 900, Chromium. Profil de départ de la société appliqué (POST `profil-depart/`), `mode_meteo` = `tmy` posé par la société (le profil ne le porte pas : `sans_source`). Météo : fixture du dépôt `tests/fixtures_pvgis/seriescalc_casablanca_annee_2020_sud_15.json` (PVGIS-SARAH3, année 2020 complète, 8 784 h, couverture sans mois absent) téléversée par `meteo-fichier/` ; simulation lancée en direct (tâche exécutée à la main, pas de Celery) : statut `done`. Données inventées : produit « Micro-onduleur 800 W (revue lot 64) » créé dans la base de la pile (aucun micro-onduleur au catalogue de démonstration), calepinages « Revue Voie3 Micro A » (id 2, 8 modules, 22°) et « Micro B » (id 3, 6 modules, 18°, météo ouest 15°).

| clause | passe 1 (cal. 2) | passe 2 (cal. 3) | preuve |
|---|---|---|---|
| C1 le verdict `limitation_injection` est rendu avec intitulé, ton, libellé de statut, phrase ; sans plafond : omis | PASS : « Limitation de l'injection \| Non calculé \| aucun plafond d'injection n'est saisi… » | PASS : idem | log de jeu ; libellé `omis` vu = « Non calculé » (`LIBELLE_OMIS`), pas « Non vérifié » comme le Constat le recopie : écart de texte du plan, pas de l'écran |
| C2 micro-onduleurs + plafond 0 kW (p1) / 2,5 kW (p2), sans dispositif ⇒ « À surveiller » + phrase « Des micro-onduleurs ne limitent pas l'injection d'eux-mêmes : déclarez le dispositif… (champ « Le dispositif qui limite l'injection ») » | PASS | PASS | `captures/coque/ACAL1188-alerte-p1.png`, `ACAL1188-alerte-p2.png` |
| C3 le champ texte « Dispositif qui limite l'injection » existe, `id=calx244-champ-dispositif_limitation_injection`, après « Justification du plafond » | PASS, MAIS dans le pli « Limites imposées par le distributeur », REPLIÉ (`details.open === false`) alors que l'alerte demande déjà de le remplir | PASS, même constat | log de jeu ; voir « Amendements proposés » |
| C4 une erreur du serveur s'affiche sous le champ (`erreursParChamp`) : valeur de test = caractère NUL collé dans le champ | PASS : sous le champ, en rouge : « Le dispositif qui limite l'injection contient un caractère invisible… » (+ bandeau « Raccordement non enregistré — à corriger : Dispositif qui limite l'injection ») | PASS | `captures/coque/ACAL1188-erreur-p1.png`, `-p2.png` |
| C5 taper un dispositif puis enregistrer ⇒ « Conforme » | PASS : « Conforme \| un plafond d'injection est saisi sur des micro-onduleurs ; dispositif déclaré : Passerelle de limitation d'export Alpha (démo). » | PASS : « …dispositif déclaré : Pince de mesure + passerelle Beta (démo). » | `captures/coque/ACAL1188-conforme-p1.png`, `-p2.png` |
| C6 la section Raccordement reste repliée dans l'étape Électrique (EtapeElectrique) | PASS : `?etape=electrique` : formulaire `calx244-formulaire` non visible (sous « Réglages avancés ») | — | log de jeu (un seul passage, pas de donnée propre à la passe) |
| C7 test rouge d'abord / mutant (retirer l'entrée de `CHAMPS` ⇒ échec) | `Raccordement.test.jsx` : 45/45 verts sur la tête ; mutant (entrée `dispositif_limitation_injection` retirée de `Raccordement.helpers.js`, puis `git checkout`) : 8 tests rouges dont « ACAL1188 — le champ … suit « Plafond d'injection » » et « taper un dispositif … Conforme » | — | `npx vitest run …/Raccordement.test.jsx` |

### À jouer sur le poste
Rien : aucune clause n'exige PVGIS réel, Celery ni WebKit pour cette tâche.

### Amendements proposés
- Texte du Constat : remplacer « `omis` → « Non vérifié » » par « `omis` → « Non calculé » » (`LIBELLE_OMIS`). Amendement daté proposé : 2026-12-20.
- UX (non corrigé : le plan interdit de toucher `Raccordement.jsx`) : le pli « Limites imposées par le distributeur » reste fermé quand l'alerte `limitation_injection` est affichée, donc la phrase qui dit « déclarez le dispositif » désigne un champ caché ; il ne s'ouvre qu'après une erreur serveur sur ce champ. Proposition (nouvelle tâche, petite) : ouvrir le pli quand le verdict `limitation_injection` est `alerte` (`Raccordement.jsx`, prop `open` du `<details>` `acal830-limites`).

### Correction
Aucune (pas de défaut bloquant ; l'observation ci-dessus est proposée en amendement).

### Planches à juger
Aucune (tâche sans comparaison à une maquette).

# ACAL1543 — « Prêt à envoyer ? » ne s'écrase plus après « Générer le devis », une seule ligne « Régler » appuyée — SHA 0dd23ff31

Rejoué sur 0dd23ff3141ff976e8466c8986e63b61fb24aed5 (pile 3, 1440 × 900). Passe 1 : calepinage 1 (8 modules 22°) ; passe 2 : calepinage 3 (6 modules 18°). Données inventées.

| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| C1 avant : liste lisible, boîte non écrasée | PASS : carte 340 × 240 px, 3 lignes visibles (Dossier électrique, Chutes de tension, Terre et protections) | PASS : idem 340 × 240 | `captures/coque/ACAL1543-avant-p1.png`, `-p2.png` |
| C2 une seule ligne « Régler » appuyée, bleu nuit (D-ACAL-233) | PASS : 3 boutons, 1 seul `data-recommande=oui`, fond rgb(12,19,53) texte blanc (le premier, Dossier électrique) ; les 2 autres fond transparent, `data-recommande=non` | PASS : idem | script `p1543.js` (styles calculés) ; captures ci-dessus |
| C3 après « Générer le devis » puis retour à l'étape Électrique : lignes et groupes visibles, boîte non réduite à l'intertitre | PASS : retour par le rail « Électrique », carte 340 × 240, 3 lignes, 1 seule appuyée | PASS : idem | `captures/coque/ACAL1543-apres-p1.png`, `-p2.png` |
| C4 test rouge « une seule ligne dorée à la fois » + mutant | PASS (lu) : `commun/PretAEnvoyer.test.jsx::PretAEnvoyer … ::ACAL1543 : liste courte, une seule ligne « Régler » dorée (la première), les autres discrètes` : `boutons.length > 1`, exactement 1 `data-recommande === 'oui'`, et `boutons[0]` l'est ; vitest -t ACAL1543 : 1 passé. Un mutant « tous dorés » casse `toHaveLength(1)` (non exécuté) | | `PretAEnvoyer.test.jsx` l.93-103 |
| C5 maquette `Electrique.dc.html` (fidélité) | voir planche, non jugée | voir planche | `captures/coque/ACAL1543-planche-p1.png`, `-p2.png` |

## À jouer sur le poste
- « Générer le devis » n'a pas produit de devis dans la pile : l'infobulle « Outil non prêt — ajustez la conception puis réessayez » s'affiche, et la génération réelle (PDF, devis en base) n'est pas rejouée. Le retour à l'étape Électrique est joué après le clic (état d'une génération refusée), pas après un devis réellement créé.

## Observation hors clause
- Dans l'onglet Documents (panneau « Prêt à envoyer ? » non court), les six boutons « Régler dans … » sont tous bleu nuit (`captures/coque/ACAL1543-doc-p1.png`). La clause vise l'étape Électrique (mode `court`) ; la règle n'y est pas appliquée. Amendement proposé (à la décision du porteur) : dire dans D-ACAL-233 si la règle « une seule appuyée » vaut aussi dans Documents.

## Amendements proposés
Aucun pour la clause.

## Correction
Aucune.

## Planches à juger
- `captures/coque/ACAL1543-planche-p1.png` (79 KB) : gauche = maquette `docs/audits/l5-calepinage/maquettes-v2/Electrique.dc.html` rendue à 1440 × 900 ; droite = écran réel calepinage 1, étape Électrique après le retour. Point à juger : une seule ligne « Régler » appuyée, les autres discrètes, carte lisible.
- `captures/coque/ACAL1543-planche-p2.png` : (rangée à part, supprimée du dossier pour tenir le budget, rejouable avec `js/p1543.js 3 2`).

# ACAL1606 — Comparer à PVGIS à pertes comparables — SHA 0dd23ff31

Rejoué sur 0dd23ff3141ff976e8466c8986e63b61fb24aed5. Météo : fixture dépôt `seriescalc_casablanca_annee_2020_sud_15.json` (PVGIS-SARAH3, 2020, 8784 h, 12 mois, sans composantes directe/diffuse). PVGIS lui-même est bloqué par le proxy : la réponse « PVcalc » des passes est INJECTÉE (client enregistreur + réponse construite avec la perte envoyée) ; aucun chiffre PVGIS réel. Passe 1 : calepinage 1 (5,68 kWc, 22°) ; passe 2 : calepinage 3 (4,26 kWc, 18°).

| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| C1 la perte envoyée à PVcalc exclut les étapes modélisées par PVGIS | PASS : cascade `total_pct` 23,3 %, perte envoyée (`loss`) 12,1 %, étape retirée : thermique 12,715 % | PASS : 18,6 % cascade, 7,5 % envoyée, thermique 11,932 % retirée | `js/p1606.py` (via `simulation.reponse_pvcalculation` + client enregistreur) |
| C2 `pertes_totales` publie perte système + étapes exclues nommées | PASS : `chaine_pct` 12,1, `pvgis_pct` 12,1, `cascade_pct` 23,3, `etapes_exclues` = [thermique] | PASS : 7,5 / 7,5 / 18,6, [thermique] | idem |
| C3 « à pertes système égales » seulement si rien d'omis | PASS : `egales` = false car réflexion (iam) et faible éclairement omises (pas de composantes directe/diffuse, fiche sans courbe) ; la tuile dit « sans la réflexion sur le verre ni la perte par faible éclairement, que PVGIS compte », écart + 4,2 % « dans ±5 % » | `egales` false (même cause) ; tuile non recapturée (calepinage 3 à recalculer après mes désignations) | `captures/coque/ACAL1606-tuile-p1.png` (bloc validation injecté en base locale) |
| C4 `poste_principal` nomme l'étape quand l'écart dépasse la tolérance, à pertes égales | POSTE : impossible ici (IAM et faible éclairement exigent des composantes directe/diffuse et une courbe de fiche absentes de la pile ; avec `egales` faux, `poste_principal` reste null — vu : null, écart 4,17 %, tolérance 5) | idem (écart 20,92 %, null) | test : `tests/test_calx195_validation.py::EgaliteSurLaChaineCompleteTest::test_acal1606_le_poste_principal_est_nomme_par_l_appelant_et_le_bloc_se_range_tel_quel` (lu : écart < -5, verdict hors tolérance, `egales` vrai, exclues iam/niveau_irradiance/thermique, poste non nul, JSON identique, sans tolérance : None) ; passé |
| C5 test rouge « la perte envoyée exclut IAM et thermique » | PASS (lu) : `PerteSystemeTest::test_la_perte_envoyee_exclut_iam_et_thermique` : `loss` ≈ 6,8 (delta 0,05) sur une cascade à 20,3 % ; mutant `total_pct` renvoyé ⇒ 20,3 ≠ 6,8 donc échec | | 10 tests (PerteSystemeTest + EgaliteSurLaChaineCompleteTest) : OK |
| C6 persistance : bloc rangé porte perte envoyée et étapes exclues | PASS (lu) : même test, `json.loads(json.dumps(bloc)) == bloc` | | idem |

## À jouer sur le poste
- Le scénario du plan (calepinage 1898, IAM 3,4 % calculé, tuile « + 17,3 % » disparue) et la valeur réelle de PVcalc : exigent PVGIS réel (proxy 403) et une météo à composantes directe/diffuse. À rejouer avec le service PVGIS accessible.

## Amendements proposés
Aucun.

## Correction
Aucune.

## Planches à juger
Aucune (pas de maquette en jeu).

# ACAL1611 — Nommer l'écart entre la production de la carte et celle de l'onglet Économie — SHA 0dd23ff31

Rejoué sur 0dd23ff3141ff976e8466c8986e63b61fb24aed5 (pile 3, Expert › Économie, 1440 × 900). Devis de brouillon créés localement par `publier-devis` (jamais envoyés), données inventées. Météo : fixture `seriescalc_casablanca_annee_2020_sud_15.json` (année 2020 complète). Passe 1 : calepinage 1, devis DEV-202612-0001 ; passe 2 : calepinage 4 (10 modules, 7,10 kWc), devis DEV-202612-0002.

| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| C1 la ligne « Production année 1 » porte sa source « moteur du devis » | PASS : « 8 929 kWh — devis DEV-202612-0001 — production annuelle (moteur de devis) » | PASS : « 11 162 kWh — devis DEV-202612-0002 — production annuelle (moteur de devis) » | `captures/coque/ACAL1611-economie-p1.png`, `-p2.png` |
| C2 écart > 1 % : une phrase nomme les deux chiffres et l'écart | PASS : « Production année 1 : 8 929 kWh/an (méthode du devis). La simulation de l'atelier (P50) estime 9 572 kWh/an (écart +7,2 %, méthode du devis). » | PASS : « 11 162 … 11 965 kWh/an (écart +7,2 %) » | idem |
| C3 le pourcentage est `ecart_devis.ecart_pct` servi, jamais recalculé | PASS : API `resultat/` : `ecart_pct` 7,2, `production_devis_kwh` 8929,22, `p50_calepinage_kwh` 9572,1 ; l'écran dit +7,2 | PASS : 7,2 ; 11161,53 / 11965,1 | `js/r.js` |
| C4 à l'égalité (≤ 1 %) aucune phrase | POSTE : pas de devis à moins de 1 % du P50 dans la pile ; test lu : `economie/PanneauEconomie.test.jsx::ACAL1611 — l'écart entre …::à l'égalité (à 1 % près) : aucune phrase` (P50 10 050 vs devis 10 000 ⇒ `queryByTestId('acal1611-ecart-production')` null) ; vitest -t 1611 : 6 passés | | |
| C5 test rouge « production du devis ≠ P50 ⇒ écart nommé » + mutant | PASS (lu) : cas « devis 10 000 ≠ P50 13 000 » vérifie 10.000, 13.000, « écart +30,0 % », « méthode du devis » ; cas « Demande croisée » : `ecart_pct` 7,7 servi s'affiche tel quel, `ecart_devis` null ⇒ rien. Taire l'écart ⇒ ces `findByTestId` échouent | | `PanneauEconomie.test.jsx` l.252-322 |

## À jouer sur le poste
Rien de bloquant. Le rapprochement des deux moteurs est hors périmètre du plan.

## Observation hors clause
- Dans le tableau des hypothèses, la colonne « Valeur » touche la colonne « Source » (« 8929 kWhdevis DEV-… », « avecdevis … ») : pas de marge entre les deux (`captures/coque/ACAL1611-economie-p1.png`). Cosmétique, hors du fichier de la tâche à ma connaissance.
- La liste des omissions répète trois fois « non publié : non fourni : le taux d'actualisation » (même capture).

## Amendements proposés
Aucun.

## Correction
Aucune.

## Planches à juger
- `captures/coque/ACAL1611-planche-p1.png` : gauche = `maquettes-v2/Resultats.dc.html` (1440 × 900) ; droite = onglet Économie réel (calepinage 1, 1440 × 900). Note : la maquette dessine l'étape Résultats guidée, l'onglet Expert › Économie n'y figure peut-être pas ; au juge de dire si la comparaison s'applique.

# ACAL1612 — Retirer la dégradation inventée de la colonne de l'atelier et nommer l'écart avec le P50 — SHA 0dd23ff31

Rejoué sur 0dd23ff3141ff976e8466c8986e63b61fb24aed5. Données inventées : calepinage 1 (P50 9 572 kWh, 5,68 kWc) et calepinage 4 (P50 11 965 kWh, 7,10 kWc) ; météo : fixture `seriescalc_casablanca_annee_2020_sud_15.json` (2020, complète).

| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| C1 fiche sans dégradation : le serveur la dit | PASS : `resultat.production.duree_de_vie.motif_omission` = « La fiche du module ne porte pas sa dégradation : les années suivantes ne sont pas proj… », `horizon_annees` null, P50 9 572 | PASS : même motif servi, P50 11 965 | `js/r2.js` |
| C2 la colonne droite Expert (atelier) n'écrit plus « Dans la durée (dégradation ~0,5 %/an) » | POSTE : en Expert › Toit de la pile la colonne de l'atelier ne montre que des « — » (`rp9-reco-band` vide, `rp9-areas-total-*` = « — ») : aucune zone ne peut être tracée sans la carte (clé MapTiler absente du serveur) ; texte « Dans la durée » : 0 occurrence à l'écran, « dégradation » : 0. Preuve par test lu | idem (calepinage 4) | `captures/coque/ACAL1612-atelier-p1.png` ; test : `apps/web/src/scripts/roofPro11/zones.test.ts::ACAL1612 — bande sans taux inventé ; Total qui nomme la simulation::fiche sans dégradation (ERP)` (lu : `not.toMatch(/%\/an/)`, « Année 1 ~5 000 kWh/an », pas « Année 25 », « Dans la durée : non estimée dans l'atelier ») |
| C3 la durée lue est celle de la fiche servie ou se tait en disant pourquoi | POSTE (test) : `…::durée servie : fiche SANS dégradation (motif servi) → la raison ; fiche AVEC dégradation → les deux nombres, jamais un taux` (lu : « Production sur la durée : la fiche du module ne porte pas sa dégradation. », « dans 30 ans » avec horizon, autre motif ⇒ « la simulation ne l'a pas projetée », périmée ⇒ « non estimée dans l'atelier ») | | idem |
| C4 le Total nomme « estimation de l'atelier » + « simulation : 5 131 kWh/an (écart − 15 %) » | POSTE (test) : `affichageErp.ts::texteSimulation` = « · simulation : N kWh/an (écart ± X %) » avec (estimation − P50) / P50 ; le plan chiffre 4 362 vs 5 131 = − 15 % ; assertion du Total lue dans le test « T4-X2-006 … même chiffre que le Total » ; à l'écran de la pile seul le libellé « ÉCONOMIES (ESTIMATION DE L'ATELIER, PLAFONNÉE À LA FACTURE) » et la ligne « — Simulation : P50 9 572 kWh/an, chaîne de pertes du 20/12/2026 » sont visibles | | |
| C5 test rouge + mutant « remettre 0,5 » | PASS : `npx vitest run src/scripts/roofPro11/zones.test.ts -t ACAL1612` = 8 passés sur la tête ; mutant (retour ERP réécrit en « Dans la durée (dégradation ~0,5 %/an) ») = 2 échecs (fiche sans dégradation, durée servie) puis revert (`git status` propre) | | `node_modules` de `apps/web` lié temporairement à celui d'une autre pile pour lancer le test, lien retiré |
| C6 site public inchangé | PASS (lu) : `site public : le texte d'avant (taux du barème, inchangé)` : `bande(false)` contient « dégradation ~0,5 %/an » | | idem |

## À jouer sur le poste
- Colonne droite de l'atelier avec une zone tracée sur la carte (C2 à C4 à l'écran) : exige la clé MapTiler et une zone dessinée ; le serveur de la pile n'a pas la clé (« Carte indisponible (MapTiler) »). À rejouer sur le poste, calepinage simulé et zone tracée, fiche sans dégradation.

## Observation hors clause
- `texteSimulation` calcule l'écart (estimation − P50) / P50 à l'écran, tandis que le plan 1611 interdit de recalculer un écart affiché (valeur servie) : deux conventions de signe/sources dans l'application (ici l'estimation de l'atelier, là le devis). Je ne tranche pas.

## Amendements proposés
Aucun.

## Correction
Aucune.

## Planches à juger
Aucune (aucun écran de l'atelier jouable dans la pile).

# ACAL1617 — Onglets de résultats Expert en pleine largeur — SHA 0dd23ff31

| clause | passe 1 (cal 1, 8 pans) | passe 2 (cal 4, 10 panneaux) | preuve |
|---|---|---|---|
| C1 Expert 1440×900, Production / Pertes / Économie / Batterie prennent la pleine largeur | PASS : boîte 1440 px | PASS : boîte 1440 px | captures/coque/ACAL1617-{production,pertes,economie,batterie}-p{1,2}.png |
| C2 aucun défilement horizontal | PASS : docScrollX=false, aucun conteneur défilant en x | PASS idem | mesure `p1617.js` |
| C3 tuiles Production lues sans coupure | PASS (3 tuiles + P50, vues) | non revue à l'œil (mesures seules) | ACAL1617-production-p1.png |
| C4 tuiles VAN/TRI/LCOE de l'Économie lisibles | PASS (vue, p1) | PASS : 5 tuiles « non fourni : le taux d'actualisation », TRI 8,48 %, Retour 9 ans | ACAL1617-economie-p2.png |
| C5 tableau « Par pan » et graphe d'écrêtage sans coupure | poste partiel : hors vue des captures, aucun débordement mesuré | idem | test `PanneauProduction.test.jsx` « ACAL1617 — « Par pan » tient dans sa carte… » : 1 passé |
| C6 onglets des autres étapes gardent la carte | PASS : toiture boîte 916 px | PASS : 916 px | mesure |
| C7 test nommé par le plan « Expert + onglet production ⇒ cadre pleine largeur » dans EtapeResultats.test.jsx | REMPLACÉE | — | ce test n'existe pas ; livré autrement (voir amendement) |

Valeur du mutant : retirer `width:auto; flex:1 1 auto` de la règle `.cal-coque[data-expert='1'][data-etape='resultats'] .cal-panneau-etape` (56-coque-responsive.css) fait échouer `ToitureDesign.calepinage.test.jsx` « ACAL1617 : Expert, étape Résultats… » (1 échec), puis annulé (git status propre).

## À jouer sur le poste
Production et écrêtage au bas de l'onglet (défilement), avec une carte MapTiler réelle (ici « Carte indisponible »).

## Amendements proposés
Décision D-ACAL-à numéroter, 2026-12-20 : la ligne dit « `CoqueAtelier` utilise `ecranCoque(…).cadre` » ; le livré garde `cadre = carte` en Expert et élargit le panneau par CSS (`data-expert='1'` + `data-etape='resultats'`, carte montée mais cachée dessous). Le test de preuve est `ToitureDesign.calepinage.test.jsx › « ACAL1617 : Expert, étape Résultats — le panneau prend la largeur utile… »` (lu : attend flex `1 1 auto`, width `auto`, centre `absolute`, carte toujours montée) — 4 passés avec le filtre.

## Correction
Aucune.

## Planches à juger
`captures/coque/ACAL1617-planche-p1.png` (108 Ko) : maquette `Resultats.dc.html` (gauche) | onglet Économie réel Expert cal 1 (droite).
Notes : l'étiquette « Retour : 9 ans » du graphe d'économie chevauche les barres à 0 MAD (observation) ; `ToitureDesign.calepinage.test.jsx › ACAL1804 …` échoue seul sur la tête propre (`cal-barre-outils-carte` introuvable), hors périmètre.

## ACAL1312 — Coque à la tablette (1180 × 820) — SHA 0dd23ff31

SHA rejoué : 0dd23ff3141ff976e8466c8986e63b61fb24aed5. Pile voie 1. Viewport 1180 × 820, `hasTouch`, étape Panneaux, thème clair, bandeau système masqué. Passe 1 = calepinage 1, passe 2 = calepinage 2 (script tab.mjs, `getBoundingClientRect`).

| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| C1 rail réduit aux icônes | PASS : rail x 16, largeur 68 ; 5 tuiles de 52 px, libellés en 1 × 1 px (sr-only) | PASS | mesure |
| C2 panneau flottant à droite 344 px | PASS : x 820, y 160, 344 × 644 (bas à 804, marge 16) | PASS | mesure |
| C3 poignée sur le bord gauche 28 × 64 (ACAL2093) | PASS : x 792, y 440, 28 × 64, `data-bord=gauche`, collée au panneau (792 + 28 = 820) | PASS | mesure |
| C4 « Étape 2 sur 5 · Les panneaux », menu, deux cartes, alerte d'ombre | PASS en partie : « Étape 2 sur 5 » présent, cartes « Couvrir la facture » et « Le plus de panneaux » présentes ; menu et alerte d'ombre non vérifiés visuellement (voir planche) | idem | liste des contrôles |
| C5 bouton or « Raccorder les panneaux → » 56 px, rayon 15, 16 px | PASS : boîte 304 × 56, rayon 15px, police 16px | PASS | getComputedStyle ; `themeAtelier.test.mjs` « ACAL1835 : à la tablette le bouton du pied suit Tablette.dc.html » (assertion lue : height 56px, border-radius 15px, font-size 1rem, bloc `@media (min-width: 640px) and (max-width: 1279px)`) : 104 tests passés |
| C6 ≤ 22 contrôles visibles (D-ACAL-283) | FAIL en mesure brute : 29 (27 boutons, 1 lien, 1 champ), dont « Réessayer », « En savoir plus » (bandeaux de la pile), « Relevé », « Heure du soleil », Portrait/Paysage/Au mieux, « Aucun panneau choisi… » ; la décision D-ACAL-285 (18/12/2026) fixe le plafond au compte mesuré « sur un état propre », jamais mesuré à ce jour (lot 41) | idem : 29 | liste ctr.mjs |
| C7 toutes les `@media` de la coque dans `56-coque-responsive.css` | REMPLACÉE en partie : les feuilles 50 à 55 n'ont aucune règle `@media` (seulement le commentaire) ; mais `58-telephone.css` (8 blocs, dont `.cal-coque .cal-barre-entree`, `.cal-coque[data-presentation='1']`) et `roofbuilder.css` (4 blocs) portent des `@media` touchant des classes de la coque | idem | grep |
| C8 1440 × 900 inchangé | PASS : rail 76, panneau 384, bouton 340 × 52 rayon 14 police 15 (valeurs Main) | — | mesure |
| C9 `calepinage_tactile.spec.js` | non joué (carte MapTiler requise, absente) : à jouer sur le poste ; assertions lues l.849-900 : panneau 344, poignée [28, 64], collée au bord (≤ 1 px), zone de toucher ≥ 44 | — | lecture |

### À jouer sur le poste
`calepinage_tactile.spec.js` (ACAL2093, avec carte) ; compte des contrôles sur état propre (C6) ; WebKit (iPad).

### Amendements proposés
C6 : remplacer « ≤ 22 » par le compte mesuré sur état propre (D-ACAL-285), à fixer ; l'état de la pile ajoute des bandeaux. C7 : amender « toutes les `@media` de la coque » en « toutes celles de la mise en page de la coque ; le téléphone (`58-telephone.css`) et `roofbuilder.css` gardent les leurs », ou les déplacer.

### Correction
Aucune.

### Planches à juger
captures/coque/ACAL1312-tablette-p1.png (maquette Tablette.dc.html | écran passe 1, 1180 × 820, 131 Ko) ; captures/coque/ACAL1312-tablette-p2.png (passe 2, 130 Ko).

## ACAL1404 — Réouverture d'un calepinage avec « Pan existant » — SHA 0dd23ff31

SHA rejoué : 0dd23ff3141ff976e8466c8986e63b61fb24aed5. Le code est dans l'atelier de tracé (`apps/web/src/scripts/roofPro11/`), qui ne s'ouvre que sur une carte MapTiler : la clé est absente de la pile (« Carte indisponible »), donc ni le toit ni le pan existant ne se dessinent en direct. Toutes les clauses de réouverture sont « à jouer sur le poste » ; elles sont couvertes par un test nommé dont j'ai lu les assertions (D-ACAL-183).

| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| C1 toit dessiné fermé à la réouverture (pan `existant:true`, `anneeMiseEnService` 2019, 5 modules) | poste (carte absente) ; test : `apps/web/src/scripts/roofPro11/zones.test.ts` « ACAL1404 — document à pan existant : hydratation fermée, aucun refus à l'ouverture » : `opt.liveResolveFlat()` produit un plan de ≥ 5 panneaux (`toBeGreaterThanOrEqual(5)`), `hydrateLayout(...)` rend `true`, `occupiedCount` = 5 | idem : le test n'a qu'un jeu de données (carré 10 m, 5 panneaux) ; deuxième jeu non rejoué | vitest : zones.test.ts + obstaclesUi.test.ts : 2 fichiers, 283 tests passés ; `-t "ACAL1404|ACAL1406"` : 2 passés |
| C2 barre d'état sans refus à l'ouverture (ACAL1920) | poste ; test : `setStatus` jamais appelé avec `motifPanExistant(pan)` après hydratation ET après `redessinerSansReposer` (redessin appelé 1 fois) | — | assertions lues l.1630-1635 |
| C3 le document n'est pas modifié par le chargement | poste ; test : `JSON.stringify(pan)` identique avant/après | — | lu |
| C4 un geste ensuite reste refusé (ACAL574) | poste ; test : `liveResolveFlat()` après coup ⇒ `setStatus` appelé avec `motifPanExistant(pan)` | — | lu |
| C5 dimensions, compteur, liste des pans, case décochable | poste (non couvert par ce test : dimensions et liste ne sont pas assertées) | — | — |

### À jouer sur le poste
Enregistrer avec « Pan existant » + 2019, recharger en Guidé puis en Expert : toit fermé, dimensions, compteur, liste des pans, case décochable, barre d'état vide.

### Amendements proposés
Le plan renvoie au test `zones.test.ts` seul ; C5 (dimensions, liste, case) n'a aucun test nommé : ajouter une assertion ou un cas Playwright avec carte (amendement daté 20/12/2026). Le plan cite aussi ACAL1920 pour le message : la clause « barre d'état sans refus » est ainsi portée par ACAL1920.

### Correction
Aucune. Aucun mutant rejoué (non vérifié).

### Planches à juger
Aucune (pas de maquette pour cette tâche).

## ACAL1406 — Réouverture : poteau, arbre, haie et ombrage relus — SHA 0dd23ff31

SHA rejoué : 0dd23ff3141ff976e8466c8986e63b61fb24aed5. Même contrainte que ACAL1404 : l'atelier de tracé exige la carte (MapTiler absente), et l'ombrage (accès solaire 93,9 % avec arbre non coupé) demande une simulation (Celery absent, jobs « queued » sans fin). Clauses « à jouer sur le poste », couvertes par un test nommé lu (D-ACAL-183).

| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| C1 `#rp9-env-list` relue après hydratation : 3 lignes (poteau, arbre, haie) | poste ; test `apps/web/src/scripts/roofPro11/obstaclesUi.test.ts` « ACAL1406 — environnement relu à la réouverture » : 0 ligne avant, 3 lignes `[data-env-row]` après `appliquerHydratationAuCtx` + `relireEnvironment()` | une seule jeu de données (poteau 8 m, arbre 8 m, haie 3 m) ; deuxième jeu non rejoué | vitest : 2 fichiers, 283 tests passés ; `-t "ACAL1404|ACAL1406"` 2 passés |
| C2 valeurs relues | poste ; test : hauteur poteau `8,0`, diamètre `0,3`, couronne `4,0`, hauteur future `12,0`, case coupe cochée, épaisseur haie `0,5` | — | assertions lues |
| C3 ombrage recalculé après le boot | poste ; test : `recomputeShading` pas appelé avant le microtâche, appelé 1 fois ensuite | — | lu |
| C4 accès solaire 93,9 % minimum avec l'arbre non coupé | poste (simulation réelle requise : Celery + carte) ; non couvert par le test (qui n'assert pas le chiffre) | — | — |
| C5 Expert | poste | — | — |

### À jouer sur le poste
Réouvrir un calepinage à environnement en Expert : 3 lignes, mêmes valeurs, ombrage relancé, accès solaire ≥ 93,9 % avec l'arbre non coupé.

### Amendements proposés
Le chiffre 93,9 % n'est asserté par aucun test nommé : en ajouter un (rejouer `environmentShadeEntries` sur ce jeu) ou amender le plan en « ombrage recalculé » (amendement daté 20/12/2026).

### Correction
Aucune. Aucun mutant rejoué (non vérifié).

### Planches à juger
Aucune.

# ACAL1905 — « Calcul en cours… » au lieu de « connexion expirée » ; relecture de l'empreinte après écriture expirée — SHA 0dd23ff31

Ralentissement joué par Playwright (la réponse de `GET calepinages/<id>/resultat/` est retenue avant d'être rendue au navigateur), pile locale, 1440×900, Guidé, étape Résultats.

| clause | passe 1 (cal 1, 17 s) | passe 2 (cal 6, 17 s ; cal 6, 66 s) | preuve |
|---|---|---|---|
| (a1) réponse de 17 s : « Calcul en cours… » pendant l'attente | PASS : « Calcul en cours… » vu à 3, 6, 9, 12, 15 s | PASS : idem | captures/coque/ACAL1905-lent-p1.png, -p2.png |
| (a2) jamais « La connexion a expiré » | PASS : expire=false à chaque relevé | PASS (17 s et 66 s) | relevés |
| (a3) à la réponse (17 s), le résultat s'affiche | PASS : à ≈18 s, kWh et Production visibles, plus de « Calcul en cours » | PASS | captures/coque/ACAL1905-resultat-p1.png, -p2.png |
| (a4) « Réessayer » seulement au-delà du délai | PASS : absent à 17 s | PASS : réponse à 66 s ⇒ à ≈60 s « Calcul en cours… la lecture de la simulation prend plus de temps que prévu. Patientez un instant, puis cliquez sur « Réessayer ». » + bouton `cal-reessayer-lecture` ; absent avant 57 s | relevés |
| (b) enregistrement dont la réponse expire : relecture de l'empreinte, « Enregistré » | poste + test | poste + test | voir ci-dessous |

(b) non jouée en direct : le bouton « Enregistrer le calepinage » reste désactivé tant que le document n'est pas modifié, et sans carte (MapTiler indisponible) je n'ai trouvé aucun geste de l'atelier qui le modifie (essais : « Portrait » ; « Un de plus » et « Retirer un panneau » absents de l'écran guidé). Tests lus et passés : `frontend/src/features/calepinage/BoutonDevis.test.jsx::« ACAL1905 — écriture sans réponse… »` (délai dépassé + empreinte changée ⇒ réponse portant la NOUVELLE empreinte, une seule écriture ; document relu d'un autre ⇒ erreur relancée) et `::« ACAL1905 (S7-2) — « Enregistrer » dont la réponse arrive à 22 s »` (ECRITURE_LENTE 60 s ⇒ aboutit sans relecture ; à 20 s ⇒ relu, message sans le mot « connexion »). Résultat : 4 passés. Côté (a), tests `EtapeResultats.test.jsx`, `PanneauProduction.test.jsx` (-t ACAL1905) : 4 passés.
Mutant : `delaiReseau.js::ecrireOuRelire` sans retour de l'empreinte relue (`if (false && relue)`) ⇒ 1 échec (le test « le serveur porte mon document »), puis annulé (git status propre).

## À jouer sur le poste
(b) en réel : modifier un panneau sur la carte, « Enregistrer », réponse du PUT retenue > 20 s ; vérifier « Enregistré », barre et sous-titre à jour ; `GET calepinage/` = même empreinte. Réseau réellement chargé (12 h 00-12 h 15) pour retrouver la route qui expirait à 20 s : ici seule la lecture `resultat/` retenue a été jouée.

## Amendements proposés
Aucun. Remarque : le test nommé par le plan est dans `ToitureDesign.test.jsx`; il est livré dans `BoutonDevis.test.jsx`, `EtapeResultats.test.jsx`, `PanneauProduction.test.jsx`, `EtapeSchema.test.jsx` (amendement dated 2026-12-20 à ajouter au plan).

## Correction
Aucune.

## Planches à juger
Aucune (pas de maquette pour cet état).

# ACAL1806 — la spec des maquettes compare à la v2, 14 planches v1 | v2 | réel — SHA 0dd23ff31

Rejeu : `E2E_BASE_URL=http://localhost:4220 CAL_MAQUETTES_SORTIE=<dossier> node node_modules/@playwright/test/cli.js test e2e/calepinage-maquettes.spec.js --project=chromium` sur la pile 2 (code 0dd23ff31, avant la correction ACAL1941). Résultat lu : 14 passed, 2 failed (11,6 min) ; le décompte compte le projet setup et le test des quatorze écrans (16 tests) ; les 14 écrans ont chacun écrit leurs planches.

| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| la spec lit `maquettes-v2/` (14 écrans dont Presentation) | PASS : test « les quatorze écrans … sont tous comparés » vert ; Presentation-trio.png écrit | non rejouée (même spec, même pile) | maq-run.log |
| écrit `<Nom>-v1/-v2/-reel/-trio.png` à taille native | PASS : 99 fichiers dans le dossier de sortie ; trios de 4416 × 1119 (3 × 1440 + marges), Tablette 3636 × 1039, téléphones 1266 × 1084 | idem | identify sur les fichiers |
| libellé fixe de la v2 absent de l'écran réel fait échouer | PASS pour la mécanique : Main et ToitSombre échouent avec 15 libellés manquants (Retour aux calepinages, Enregistré à, Surface du toit, Pans, Besoin d'après la facture, Zoomer, Dézoomer, Outils de dessin, Tracer un pan, Plat, 2 pans, 4 pans, En L, En T, Tracé libre) | idem | Main-reel.txt : « Carte indisponible (clé MapTiler manquante côté serveur) » : la pile n'a pas de clé de carte, l'écran réel n'a donc pas ses outils de carte |
| Main et ToitSombre au vert | poste | poste | exige une clé MapTiler réelle sur la pile (hors de mon périmètre) |
| deux passes sur données différentes | une seule passe (11,6 min) : le banc est semé par la spec elle-même | | non fait |

## À jouer sur le poste
- Main et ToitSombre : clé de carte réelle (les 15 libellés des outils de carte dépendent de la carte).
- Second passage de la spec.
- Verdict fidèle / proche / éloigné : relecteur neuf.

## Amendements proposés
- Aucun.

## Correction
- Aucune dans la spec.

## Planches à juger
- captures/coque/ACAL1806-DemarrageRapide-trio.png : v1 | v2 | réel, 1440 × 900 par colonne (planche réduite pour tenir sous 150 Ko ; l'originale à taille native est dans le dossier de sortie de la spec, non versionnée) ; maquette docs/audits/l5-calepinage/maquettes-v2/DemarrageRapide.dc.html
- captures/coque/ACAL1806-Documents-trio.png : v1 | v2 | réel, 1440 × 900 par colonne (planche réduite pour tenir sous 150 Ko ; l'originale à taille native est dans le dossier de sortie de la spec, non versionnée) ; maquette docs/audits/l5-calepinage/maquettes-v2/Documents.dc.html
- captures/coque/ACAL1806-Electrique-trio.png : v1 | v2 | réel, 1440 × 900 par colonne (planche réduite pour tenir sous 150 Ko ; l'originale à taille native est dans le dossier de sortie de la spec, non versionnée) ; maquette docs/audits/l5-calepinage/maquettes-v2/Electrique.dc.html
- captures/coque/ACAL1806-Liste-trio.png : v1 | v2 | réel, 1440 × 900 par colonne (planche réduite pour tenir sous 150 Ko ; l'originale à taille native est dans le dossier de sortie de la spec, non versionnée) ; maquette docs/audits/l5-calepinage/maquettes-v2/Liste.dc.html
- captures/coque/ACAL1806-Main-trio.png : v1 | v2 | réel, 1440 × 900 par colonne (planche réduite pour tenir sous 150 Ko ; l'originale à taille native est dans le dossier de sortie de la spec, non versionnée) ; maquette docs/audits/l5-calepinage/maquettes-v2/Main.dc.html
- captures/coque/ACAL1806-Panneaux-trio.png : v1 | v2 | réel, 1440 × 900 par colonne (planche réduite pour tenir sous 150 Ko ; l'originale à taille native est dans le dossier de sortie de la spec, non versionnée) ; maquette docs/audits/l5-calepinage/maquettes-v2/Panneaux.dc.html
- captures/coque/ACAL1806-Presentation-trio.png : v1 | v2 | réel, 1440 × 900 par colonne (planche réduite pour tenir sous 150 Ko ; l'originale à taille native est dans le dossier de sortie de la spec, non versionnée) ; maquette docs/audits/l5-calepinage/maquettes-v2/Presentation.dc.html
- captures/coque/ACAL1806-Resultats-trio.png : v1 | v2 | réel, 1440 × 900 par colonne (planche réduite pour tenir sous 150 Ko ; l'originale à taille native est dans le dossier de sortie de la spec, non versionnée) ; maquette docs/audits/l5-calepinage/maquettes-v2/Resultats.dc.html
- captures/coque/ACAL1806-ResultatsIncomplet-trio.png : v1 | v2 | réel, 1440 × 900 par colonne (planche réduite pour tenir sous 150 Ko ; l'originale à taille native est dans le dossier de sortie de la spec, non versionnée) ; maquette docs/audits/l5-calepinage/maquettes-v2/ResultatsIncomplet.dc.html
- captures/coque/ACAL1806-Schema-trio.png : v1 | v2 | réel, 1440 × 900 par colonne (planche réduite pour tenir sous 150 Ko ; l'originale à taille native est dans le dossier de sortie de la spec, non versionnée) ; maquette docs/audits/l5-calepinage/maquettes-v2/Schema.dc.html
- captures/coque/ACAL1806-Tablette-trio.png : v1 | v2 | réel, 1180 × 820 par colonne (planche réduite pour tenir sous 150 Ko ; l'originale à taille native est dans le dossier de sortie de la spec, non versionnée) ; maquette docs/audits/l5-calepinage/maquettes-v2/Tablette.dc.html
- captures/coque/ACAL1806-Telephone-trio.png : v1 | v2 | réel, 390 × 844 par colonne (planche réduite pour tenir sous 150 Ko ; l'originale à taille native est dans le dossier de sortie de la spec, non versionnée) ; maquette docs/audits/l5-calepinage/maquettes-v2/Telephone.dc.html
- captures/coque/ACAL1806-TelephoneClient-trio.png : v1 | v2 | réel, 390 × 844 par colonne (planche réduite pour tenir sous 150 Ko ; l'originale à taille native est dans le dossier de sortie de la spec, non versionnée) ; maquette docs/audits/l5-calepinage/maquettes-v2/TelephoneClient.dc.html
- captures/coque/ACAL1806-ToitSombre-trio.png : v1 | v2 | réel, 1440 × 900 par colonne (planche réduite pour tenir sous 150 Ko ; l'originale à taille native est dans le dossier de sortie de la spec, non versionnée) ; maquette docs/audits/l5-calepinage/maquettes-v2/ToitSombre.dc.html

Non vérifié : états « NON ATTEINT » des planches (légendes) non lus un à un ; aucune simulation météo vérifiée ; planches faites avant la correction de police du téléphone (ACAL1941).

# ACAL1941 — Archivo en tête du titre, Hanken Grotesk en tête des boutons — SHA 0dd23ff31 (corrigé en baa0ecb4b8)

| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| titre de la coque : Archivo en tête, clair et sombre | PASS : `.cal-projet-titre` = Archivo, « Noto Sans Arabic » (h1 enveloppe `.cal-projet` : Noto en tête, ce n'est pas le titre) | PASS idem | t7.js ; p1941.js |
| boutons de la coque : Hanken en tête, clair et sombre | PASS : 6 boutons « Hanken Grotesk » | PASS | captures/coque/ACAL1941-coque-light-p1.png, -coque-dark-p1.png |
| `.cal-tel` (relevé, 390 × 844) : titre Archivo | PASS clair et sombre (`.cal-tel-projet-titre`) | PASS | captures/coque/ACAL1941-tel-light-p1.png, -tel-dark-p1.png |
| `.cal-tel` : boutons Hanken en tête | FAIL avant correction : « Noto Sans Arabic » en tête (Mesurer, Boussole, Terminer le relevé) ; PASS après baa0ecb4b8 : seule « Hanken Grotesk » en tête, clair et sombre | idem | sorties p1941.js avant / après |
| `.cal-client` | PASS par la coque : la vue client (/calepinage/<id>/client) se rend DANS `.cal-coque` (aucun nœud `.cal-client` racine), mêmes valeurs que la coque | idem | t7.js |

## À jouer sur le poste
- Rien d'impossible ici ; le téléphone a été joué en Chromium (émulation tactile), pas sur un vrai appareil ni WebKit.

## Amendements proposés
- ACAL1941 : la ligne parle de la portée `.cal-client` ; la vue client vit dans `.cal-coque` (présentation) : préciser « et la route /client » (daté 20/12/2026).

## Correction
- Défaut réel, petit : `58-telephone.css` posait `.cal-tel`, `.cal-tel-bouton`, `.cal-tel-pied-or`, `.cal-tel-provenance` avec `var(--font-brand)` (Noto d'abord). Remplacé par `var(--cal-police-texte)`. `.cal-tel-cote` (valeur mesurée) et `.cal-client-marine-*` (chiffres) laissés tels quels.
- Commits 730c7fe094 puis baa0ecb4b8 (test rouge d'abord : `themeAtelier.test.mjs::ACAL1941 : le texte et les boutons du téléphone lisent --cal-police-texte` 104 pass / 1 fail avant, 105 / 0 après ; mutant : remettre var(--font-brand) échoue). Guards check_forme_code et check_test_placement OK ; flake8 / eslint non concernés (CSS et test .mjs).

## Planches à juger
- Aucune.

## Verdicts de fidélité — relecteur neuf A (maquettes v2)

Relecteur neuf (n’a pas fait les captures), planches maquette v2 | écran réel. « Pile » = carte satellite absente et simulation en attente sur la base de démonstration : non jugé. Les planches d’ACAL1282 et d’ACAL1285 Résultats étaient mal appariées (écran réel à l’étape Électrique face à la maquette Toit ; état incomplet face à Resultats au lieu de ResultatsIncomplet) : elles sont refaites et jugées à part ci-dessous.

| planche | maquette | verdict | écarts chiffrés |
|---|---|---|---|
| ACAL1284-planche-p1 | Main.dc.html | PROCHE | Rail : x 16–91 contre 17–90 (≤1 px) ; tuile active x 24–83 (60 px), #0f1637, identique des deux côtés. La tuile active mesure 58 px dans la maquette et environ 78 px côté réel, parce que le réel ajoute un compteur « 1 à régler ». Le pas du rail passe de ≈62 à ≈78 px (la maquette Documents a aussi ce compteur, « Toit 1 à régler »). En-tête : « Générer le devis » x 1269–1411 (143×40) contre 1274–1411 (138×40) ; segment Guidé/Expert x 1120–1251 contre 1126–1256 (+5). « < Calepinages » (+44 px au titre) et deux boutons à la place du statut « Enregistré ». Le réel est à l'étape 2, la maquette au Toit. Décalage +68 px (pile). |
| ACAL1284-planche-p2 | Main.dc.html | PROCHE | Rail fidèle : tuile active de 58 px (y 240–297) des deux côtés, sans compteur, et coche sur Toit. Mêmes écarts d'en-tête qu'en p1 (+44 px au titre, deux boutons à la place de « ✓ Enregistré à 14:32 », « Générer le devis » plus étroit de 5 px). |
| ACAL1284-sombre-p1 | ToitSombre.dc.html | PROCHE | La tuile active et le bouton or sont identiques des deux côtés (≈223,198,140 mesuré, même teinte). Panneau (18,27,64) contre (18,26,63) : même teinte. Rail et en-tête : (26,33,60) dans la maquette contre (11,18,52) côté réel, soit environ 15 unités plus sombre. La maquette est translucide sur la carte : non jugeable (pile). Segment Guidé (85,95,101) contre (66,71,76). Le réel est à l'étape 3, la maquette au Toit. Mêmes écarts d'en-tête que 1284 p1. |
| ACAL1285-panneaux-p1 | Panneaux.dc.html | PROCHE | Panneau x 1040–1423 et bouton or 340×51 (x 1062–1401, y 815–865), identiques. Deux lignes d'aide en plus côté réel : « L'étude électrique utilise : Panneau Canadian Solar 710W. » et « Choisissez le panneau de ce toit dans la liste. » Elles descendent « Combien de panneaux ? » de +61 px et « Sens de pose » de +95 px. Le disclosure « ▸ Personnaliser la disposition » n'existe que côté réel. « Le plus de panneaux » affiche « Ce chiffre se connaît dès que cette carte est choisie. » à la place de « 22 panneaux 12,76 kWc · dépasse la consommation ». La barre de KPI de la carte (Panneaux 12 / Puissance 6,96 kWc / Production 11 480 kWh/an / De la facture 82 %) est absente côté réel, alors que le nombre de panneaux et la puissance sont connus. Contrôles de carte : la maquette a +/−/⛶ (x 964, y 88–220) et le nord (y 236) ; le réel n'a que ⛶ (y≈246–286) et le nord (y≈320). Barre du bas : même géométrie (lecture x 399–434, Hiver/Été x 722–770), mais le bouton lecture est gris (107,118,112) au lieu du navy ; la légende est un lien souligné sans dégradé « 60 % ombragé / plein soleil 100 % » ; l'heure lit « 6 h · 12 h · 18 h » au lieu de « 21 décembre · 15 h 30 ». Non jugeable (pile) : les chiffres « calcul en cours » de « Couvrir la facture » et la pastille Recommandé ; l'alerte « 2 panneaux à l'ombre de la cheminée » ; la ligne « Calcul en cours — cette page se met à jour toute seule. » Données : « Au mieux » est sélectionné côté réel, « Portrait » dans la maquette. |
| ACAL1285-panneaux-p2 | Panneaux.dc.html | PROCHE | Même coque et mêmes écarts qu'en p1. Après défilement, il n'y a qu'une carte « Ombres à compter », coupée, à la place de l'alerte d'ombre de la maquette (pile probable). |
| ACAL1285-electrique-p1 | Electrique.dc.html | PROCHE (tend vers ÉLOIGNÉ) | Panneau et bouton or identiques (340×51). « Prêt à envoyer ? » liste 3 lignes (« Dossier électrique », « Chutes de tension des câbles », « Terre et protections ») et « 3 points à régler » ; un seul « Régler » est navy, les autres sont blancs. La maquette n'a qu'une ligne : « Pente du toit à confirmer ». « Contrôles · 4 bons » et sa liste de 4 contrôles deviennent « Détail des contrôles ». La carte « Schéma électrique · Voir » n'est pas dans le panneau réel. Barre du bas : la maquette va de x 109 à 879 (légende « Chaîne 1 · entrée A / Chaîne 2 · entrée B » plus « Raccorder automatiquement », « Modifier une chaîne », « Déplacer l'onduleur ») ; le réel va de x≈374 à 764, sans légende des chaînes ni « Déplacer l'onduleur ». Données : onduleur « Deye 10kW Monophasé · choisi à la main » contre Huawei SUN2000-6KTL ; puce KPI « 2 × 6 panneaux · 10 kW · — ▸ non tracé » contre « 2 × 6 · 6 kW · 52 m ». Puce à y≈156–216 contre 88–150 (pile). |
| ACAL1285-documents-p1 | Documents.dc.html | PROCHE | Trois colonnes des deux côtés ; carte de gauche x≈107–685 contre 104–682 (≤3 px). « Générer le devis » x≈471–663, y 810–862 contre 480–668, y 818–870 (≈+8 px). Le réel replie les contrôles bons dans « › Autres contrôles — N bons · 1 pour information » et montre 5 boutons navy (« Régler dans Toit », 3× « Régler dans Électrique », « Régler dans Résultats ») ; la liste défile et la ligne « Simulation à jour » est coupée. Un bloc « Le devis portera : module Panneau Canadian Solar 710W · onduleur Onduleur hybride Deye 10kW Monophasé / Le devis passe en « avec batterie »… » est coincé à droite de la légende ; il n'existe que côté réel. Libellés différents : Schéma « Des panneaux au compteur, en un seul schéma. PDF. » contre « …avec la section de chaque câble. PDF. » ; DXF « avec son pan. » contre « avec son pan et sa chaîne. » Données : « 12 contrôles sur 19 sont bons / 6 points à régler » contre « 9 sur 10 / 1 point ». Non jugeable (pile) : « Il manque : Résultat de calcul enregistré (simulation) », « Pas encore prête », téléchargements grisés, « Conception enregistrée — il manque le … » tronqué. |
| ACAL1312-tablette-p1 | Tablette.dc.html (1180×820) | PROCHE | Rail en icônes seules : x 16–83 contre 17–82. Bouton or y 731–785 (≈55 px) des deux côtés ; « Générer le devis » x 1010–1154 contre 1015–1154 (5 px). Le réel affiche « Relevé » et « Enregistrer le calepinage » à la place de « ✓ Enregistré à 14:36 ». Le titre réel est tronqué (« K2 — Maquettes mxw31qyv2 … », jusqu'à x≈386) alors que « Relevé » ne commence qu'à x≈549 : environ 160 px restent vides, et la maquette affiche le titre en entier. La barre KPI de la carte et les +/− sont absents. La légende du bas n'a pas de dégradé « Ombragé / Plein soleil ». L'heure lit « 12 h » au lieu de « 21 décembre · 15 h 30 ». Décalage +68 px (pile). Chiffres « calcul en cours » et alerte d'ombre absente : pile. |
| ACAL1312-tablette-p2 | Tablette.dc.html | PROCHE | Même coque qu'en p1. Le chevron de repli du panneau est à x≈793–818, à la même place que dans la maquette mais 68 px plus bas (pile). |
| ACAL1543-planche-p1 | Electrique.dc.html | PROCHE | Réel : « Revue volets Alpha — Casablanca », 1 × 8 panneaux. Un bandeau système jaune « Le tri quotidien des problèmes n'a jamais tourné. » (y 0 à ≈35 en pleine échelle) recouvre environ 19 px du haut de l'en-tête (y 16–72) et coupe le titre. Le message vient de la pile ; le recouvrement vient de la mise en page, puisque l'en-tête n'est pas poussé vers le bas. L'infobulle « Outil non prêt — ajustez la conception puis réessayez. » est ouverte sous « Montrer au client ». « Prêt à envoyer ? » : 3 lignes, un seul « Régler » navy, contre 1 ligne dans la maquette. Le reste a les mêmes écarts que ACAL1285-electrique-p1. La planche p2 annoncée n'existe pas dans le dossier. |
| ACAL1611-planche-p1 | Resultats.dc.html (Guidé) contre écran réel Expert › Économie | ÉLOIGNÉ (maquette non applicable) | La maquette ne dessine pas Expert › Économie (la trace le reconnaît). Défauts visibles côté réel : l'en-tête du tableau est collé, « ValeurSource », et les valeurs touchent leur source sans espace (« avecdevis », « 78 700 MADdevis », « 8 929 kWhdevis », « 25 ansdevis… »). « non publié : non fourni : le taux d'actualisation » est répété dans 3 tuiles (VAN, LCOE, Retour actualisé) : ce double préfixe est illisible pour un humain. « Option retenue : avec » est ambigu. Même bandeau système sur l'en-tête que ACAL1543. |
| ACAL1617-planche-p1 | Resultats.dc.html contre écran réel Expert › Économie (haut) | ÉLOIGNÉ (maquette non applicable) | Le réel montre des tuiles VAN / TRI 9,08 % / LCOE / RETOUR 9 ans / RETOUR ACTUALISÉ, un graphique de cumul et un tableau, alors que la maquette Resultats est la vue Guidé. En Expert, l'en-tête affiche « Devis à jour DEV-202612-0001 ⟳ » à la place de « Générer le devis ». L'étiquette « Retour : 9 ans » est posée sur la ligne pointillée et touche la courbe (vu à l'échelle 0,778). Même bandeau système qui recouvre le titre. Comme en 1611, trois tuiles affichent « non publié : non fourni : le taux d'actualisation ». |

Bilan par tâche :

- ACAL1284 : PROCHE. Le rail est fidèle (≤1 px, tuile de 60 px, même navy, même or en sombre). Écarts : compteur « N à régler » qui allonge la tuile de 58 à ≈78 px, « < Calepinages » qui décale le titre de +44 px, deux boutons à la place de « ✓ Enregistré ». Teinte sombre du rail : non jugeable (pile).
- ACAL1285 : Panneaux et Documents PROCHE ; Électrique PROCHE tirant vers ÉLOIGNÉ (barre du bas réduite à 2 actions sans légende des chaînes, carte « Schéma électrique » absente, 3 points à régler contre 1) ; Résultats ÉLOIGNÉ parce que la planche compare à Resultats au lieu de ResultatsIncomplet. Absent côté réel sans excuse de pile : barre KPI de carte, boutons +/−, dégradé de légende d'ombre, heure « 21 décembre · 15 h 30 ».
- ACAL1312 : PROCHE. La tablette tient la géométrie (rail 66 px, bouton or 55 px, écarts ≤5 px). Écarts : titre tronqué avec ≈160 px libres à côté, KPI et +/− absents, légende sans dégradé.
- ACAL1543 : PROCHE pour Électrique, mais le bandeau système jaune recouvre ≈19 px de l'en-tête et coupe le titre (défaut de mise en page, visible aussi en 1611 et 1617). La planche p2 est absente.
- ACAL1611 : ÉLOIGNÉ, pas de maquette pour Expert › Économie. Défauts visibles : « ValeurSource » et valeurs collées à leur source, triple « non publié : non fourni : … », « Option retenue : avec ».
- ACAL1617 : ÉLOIGNÉ, pas de maquette applicable. L'onglet Expert › Économie s'affiche avec tuiles, graphique et tableau ; l'étiquette « Retour : 9 ans » touche la courbe ; même bandeau qui recouvre l'en-tête.

Limites :

- Les teintes sont approchées : les PNG sont en palette. La translucidité de la maquette sur la carte rend le fond du rail et de l'en-tête non jugeable (pile).
- ResultatsIncomplet.dc.html a été comparé sur son texte, sans rendu visuel.
- ACAL1543-planche-p2 n'existe pas dans le dossier.

## Verdicts de fidélité — relecteur neuf B (ACAL1806, quatorze planches v1 | v2 | réel, la v2 fait foi)


Source : les 14 planches `ACAL1806-<Nom>-trio.png` (docs/audits/acceptation/ACAL/traces/2026-12-20-cloud/captures/coque/).
Méthode : chaque planche lue en entier, puis les colonnes v2 et réel recadrées côte à côte et remises à l'échelle de l'écran (1440 / 1180 / 390 px) pour mesurer. Couleurs relevées au pixel.
Les positions sont en px d'écran, estimées depuis des colonnes réduites à 0,60 (0,45 pour Documents/ToitSombre) : précision environ ±5 px.
Les maquettes .dc.html originales n'ont PAS été ouvertes : les planches suffisaient à lire libellés et zones.

Écarts communs à tous les écrans de l'atelier (Main, Panneaux, Electrique, Schema, Resultats, ResultatsIncomplet, Documents, Tablette, ToitSombre). Ils ne sont pas répétés ligne par ligne :
- C1. Bandeau jaune « Le tri quotidien des problèmes n'a jamais tourné. » (y 0 à environ 33). Sa présence vient de la pile (tâche planifiée sans Celery) : non jugeable. Mais il RECOUVRE la barre du haut et coupe le titre du calepinage à mi-hauteur (« K2 — Maquettes mxw3hbfa2 — Casablanca » illisible, y≈40-50). C'est un écart de mise en page, visible chaque fois que ce bandeau s'affiche. Même recouvrement sur Telephone, TelephoneClient (titre « Relevé de visite » ou nom du client coupé), Presentation et DemarrageRapide (bord du fil d'Ariane).
- C2. Bandeau « Carte indisponible : la clé MapTiler… » (environ 45 px) et fond de carte vide : non jugeable (pile). Ensemble, C1 et C2 décalent tout le contenu de +68 px (panneau de droite : haut à y≈175 au lieu de ≈107 ; rail : y≈167 au lieu de ≈100).
- C3. Barre du haut. v2 : bouton retour rond seul + séparateur, et « ✓ Enregistré à 14:xx ». Réel : lien texte « ‹ Calepinages », deux boutons en plus « Montrer au client » et « Enregistrer le calepinage » (« Relevé » sur la tablette), et plus d'indicateur « Enregistré à… ». Guidé/Expert et « Générer le devis » sont au même endroit (y≈56).
- C4. Rail. v2 : coches vertes sur les étapes faites. Réel : sous-libellés orange « 1 à régler » / « 3 à régler » sous chaque étape, d'où un pas vertical d'environ 87 px au lieu d'environ 70 px. Le panneau de droite réel mesure ~370 px de large au lieu de ~382 (x 1040→1410 au lieu de 1040→1422).
- C5. Curseur Soleil. v2 : « 21 décembre · 15 h 30 » (ou « 21 juin · 14:30 »), graduation jusqu'à 19 h ou 21 h, lecture en marine. Réel : « 12 h » sans date, graduation jusqu'à 18 h, bouton lecture gris (désactivé). La légende « Ensoleillement de chaque panneau » est réduite à son titre, sans dégradé ni « 60 % ombragé / plein soleil 100 % » : ce dernier point est non jugeable (pile, pas de simulation).
- Teintes vérifiées identiques au pixel : fond du panneau clair #f6f7f8 = #f6f7f8 ; bouton jaune #e4b54a = #e4b54a ; panneau sombre #151d41 = #151d41.

| planche | verdict | écarts chiffrés |
|---|---|---|
| DemarrageRapide | PROCHE | Même structure : carte fil d'Ariane, titre à y≈103 des deux côtés, pastille « valeur publiée, non mesurée » à x≈1050-1240, tableau à 5 colonnes, barre de pied à 2 boutons. État non atteint : toutes les lignes sont « Posée par le profil (retirable) » au lieu de « Vide », 0 case cochée au lieu de 6, et le bouton principal est désactivé avec « Aucun réglage à remplir » au lieu de « Remplir les 6 réglages vides ». Libellé du pied différent : « …porte la mention « valeur publiée, non mesurée » » au lieu de « « estimation — valeurs publiées » ». Lien « Retirer le profil » présent seulement dans le réel (x≈1340, y≈730). Le tableau réel défile dans sa carte : la dernière ligne, « Arrêts de l'installation », est coupée à y≈690 ; la v2 montre tout le tableau, qui s'arrête à y≈745. Ordre et liste des réglages différents (Reflets du verre en tête, « Façon de calculer les reflets », « Qualité des panneaux à la sortie d'usine », « Perte des premières heures de soleil » en plus). Unité « W/m²K » ajoutée. C1 : le bandeau mord sur le haut de la carte fil d'Ariane. |
| Documents | PROCHE | Mêmes 3 zones : « Prêt à envoyer ? » x≈110-690, aperçu au centre, 5 cartes de documents à droite. Liste de contrôles : la v2 montre chaque contrôle bon sur sa ligne (9 lignes ✓). Le réel les replie en « › Autres contrôles — 4 bons · 1 pour information » (3 replis). Un texte sans cadre « Le devis portera : module Panneau Canadian Solar 710W… avec batterie… » flotte à x≈410-660, y≈700-815, PAR-DESSUS le bas de la liste. Il coupe la ligne « Simulation à jour » et son bouton « Régler dans Résultats » à moitié (y≈690). Aperçu « Plan de pose » : la v2 montre le toit coté 12,4 × 8,6 m, les 12 modules colorés par chaîne et une légende Chaîne 1/Chaîne 2 ; le réel montre une page presque blanche (à vérifier : banc sans pose). Description « Schéma électrique » différente : « Des panneaux au compteur, en un seul schéma. PDF. » au lieu de « …avec la section de chaque câble. PDF. ». Lignes en plus dans le réel, tronquées par « … » : « Plan de câblage », « Conception enregistrée — il manque le … ». Pastilles « Il manque : Résultat de calcul enregistré (simulation) » : non jugeable (pile). En-tête et décalage : C1 à C3. |
| Electrique | PROCHE | Mêmes zones : rail, puces en haut à gauche, panneau « Le raccordement », barre d'outils en bas. Libellé « Contrôles · 4 bons » remplacé par « Détail des contrôles ». La section « Onduleur » n'a plus son chevron de repli. La ligne « Schéma électrique — Voir » (v2 y≈740-790) est absente de la partie visible du panneau. Barre du bas : la puce de légende « Chaîne 1 · entrée A / Chaîne 2 · entrée B » (v2 x≈110-280) et l'outil « Déplacer l'onduleur » sont absents. La barre réelle est centrée à x≈380-755 au lieu de x≈290-880. « Prêt à envoyer ? » donne 3 points (Dossier électrique, Chutes de tension, Terre et protections) au lieu de 1, et la puce câble vaut « — / non tracé » : c'est l'état du banc (norme non choisie, pas de câble). Carte : non jugeable. |
| Liste | ÉLOIGNÉ | Zones différentes. Le réel ajoute la barre latérale de l'ERP (≈236 px, fond marine) et la barre du haut de l'ERP (« Calepinage — Calepinages », recherche leads, ⌘K, Clair/Système/Sombre, demo_admin) à la place du fil « ‹ Ventes / Calepinages ». La largeur utile passe de 1440 à ≈1204 px, et le titre passe de x≈44, y≈65 à x≈284, y≈85. Filtres différents : 3 libellés sur 5. v2 : « Brouillon · Prêt à envoyer · Devis envoyé · Signé » ; réel : « Brouillon · Validé · Périmé · Refusé ». Il n'y a pas d'indication « Ctrl K » dans la recherche. Deux icônes d'affichage grille/liste sont en plus (x≈1370-1430). Cartes : la v2 a une vignette aérienne illustrée ; le réel montre « Aucun aperçu », et la seule vignette dessinée (K2, 12 panneaux) est un rectangle beige SANS aucun module. Pied de carte : les initiales sont dans une pastille ronde à droite sur la v2, et en simple lettre « D » à gauche, sur une ligne à part, dans le réel. Pas d'une rangée de cartes : ≈378 px au lieu de ≈355. Sous-titre « Calepinage #13 » en plus. |
| Main | PROCHE | Panneau « Le toit » : la section « Forme » n'a AUCUN des 6 boutons (Plat, 2 pans, 4 pans, En L, En T, Tracé libre), seul le titre est affiché. Les champs Dimensions sont vides (12,4 / 8,6 sur la v2). « Obstacles · 2 » et sa liste (Cheminée, Chauffe-eau solaire) sont remplacés par « Obstacles » sans liste. Sur la carte, la puce « Surface du toit 107 m² · Pans 2 · Besoin ≈ 7 kWc » et la bulle « Contour tracé » sont absentes. Une barre « Adresse du client [Localiser] » (x≈110-930, y≈180) n'existe que dans le réel. Barre d'outils : l'outil actif est « tracer » et non « sélection », et la barre finit à x≈930 au lieu de ≈975 ; voir C5. Le reste du panneau est identique : carte « 22° · face sud / À confirmer », boutons Confirmer et « Je ne la connais pas », bouton du bas « Poser les panneaux » à y≈814-864 des deux côtés. La planche dit « état atteint », mais l'absence des boutons de forme peut dépendre de la carte absente : à vérifier. |
| Panneaux | PROCHE | Mêmes zones. La puce de chiffres en haut (Panneaux 12, Puissance 6,96 kWc, Production, De la facture) est absente du réel (v2 x≈100-480, y≈90-150). Pourtant la page Électrique affiche bien ses puces sur la même pile, et le nombre de panneaux et les kWc sont connus. Panneau : « Aucun panneau choisi sur ce toit / Module par défaut · 720 Wc » s'affiche au lieu de « Jinko Tiger Neo 580 Wc · En stock », avec 2 phrases en plus (« L'étude électrique utilise : Panneau Canadian Solar 710W. », « Choisissez le panneau de ce toit dans la liste. »). Les cartes « Couvrir la facture » et « Le plus de panneaux » sont sans chiffres et sans badge « Recommandé » : non jugeable (pile). Le sens de pose actif est « Au mieux » et non « Portrait ». Le lien « ▸ Personnaliser la disposition » n'existe que dans le réel. La carte « 2 panneaux à l'ombre de la cheminée » (Retirer / Garder) et l'étiquette sur la carte sont absentes, car le banc n'a pas de matrice d'ombrage : non jugeable. Voir C5. |
| Presentation | PROCHE | Pas de v1. Le cadre est au même endroit : carte titre en haut à gauche, « Retour à l'atelier » et « Envoyer le lien » en haut à droite, carte chiffres à droite (x≈900-1255, haut à y≈203 des deux côtés), barre Soleil en bas. Vue 3D remplacée par une maison grise et « La vue 3D se prépare… », chiffres « calcul en cours » : non jugeable (pile), d'où une carte chiffres de ≈230 px de haut au lieu de ≈445. Écarts : la puce « Glissez pour tourner autour » (x≈485-695, y≈50-82) est absente. Une note « Aucun devis n'est lié à ce calepinage… » s'ajoute (x≈1190-1435, y≈100-150), et « Envoyer le lien » est désactivé. Barre Soleil : « 12 h » au lieu de « 21 juin · 12 h », graduation 6-18 h (5 repères) au lieu de 6-21 h (6 repères), piste ≈20 px plus haut que sur la v2. La carte chiffres montre « 8,52 kWc de puissance », absent de la v2, mais pas « 82 % de votre facture » ni la note « Estimation pour une année moyenne à Casablanca… ». |
| Resultats | ÉLOIGNÉ (essentiel non jugeable, pile) | État non atteint : sans simulation, le réel affiche la même page que ResultatsIncomplet. Il n'y a ni carte « 11 480 kWh », ni anneau 82 %, ni « Pertes 18,6 % », ni « Écart avec PVGIS », ni « Mois par mois », ni « Du soleil au réseau ». Ce qui reste comparable : le bouton « Préparer les documents » est une grande tuile ≈330 × 100 px (x≈1095-1426, y≈780-883) sur la v2, et un bouton normal ≈340 × 47 px (y≈815-862) dans le réel. La bande « Ce que ce résultat suppose » et ses 3 pastilles (Poussière, Vieillissement initial, Écarts entre panneaux) est remplacée par une liste à puces sans cadre « Ce qui est supposé • Allée technique… », COUPÉE à mi-ligne par la barre du bas (y≈640). Pour le haut de page, voir C1 à C4. |
| ResultatsIncomplet | ÉLOIGNÉ | Grand cadre « Production… » à gauche : la v2 affiche « 12 950 kWh · Plafond », 19 étapes sur 22 et 3 pastilles. Le réel affiche « Production pas encore calculée » et « Lancer la simulation », ce qui est non jugeable (pile). Ce cadre est ≈540 px de large (x≈115-656) au lieu de ≈517. « Pour un résultat complet » : 2 lignes au lieu de 3, avec des libellés différents (« Choisir la norme électrique de votre société », « À compléter : le tracé des câbles » au lieu de Poussière, Vieillissement, Écarts entre panneaux). Le compteur « 3 réglages vides » est absent, et une ligne « Ce que le calcul dit de chaque ligne — Voir les valeurs » s'ajoute. La bande « Démarrage rapide — Voir les valeurs » est absente. « Ce qui est déjà sûr » : grille 2 × 2 dans la colonne gauche sur la v2 (Raccordement ✓ Conforme, Ombres −3,0 %) ; rangée de 4 colonnes sur toute la largeur dans le réel, avec « à renseigner ». Les cartes « Indice de performance » (jauge) et « Années basses » (histogramme hachuré) sont absentes, remplacées par une phrase. La liste « Ce qui est supposé » est coupée par la barre du bas (y≈640). Puissance 8,52 au lieu de 6,96 kWc : ce sont les données. La v2 n'a pas Guidé/Expert dans la barre du haut, le réel les a. |
| Schema | PROCHE | Le cadre est le même : carte schéma x≈100-1000, panneau « Le schéma électrique », boutons Télécharger (PDF) et DXF à y≈814-864 des deux côtés. Côté continu, le bloc « Coffret côté panneaux » (Parafoudre, Sectionneur) est ABSENT : les chaînes vont directement à l'onduleur. Les étiquettes « 6 mm² · 14 m » sont absentes, et « entrée A · 6 mm² / entrée B · 6 mm² » devient « entrée 1 / entrée 2 ». La couleur de la chaîne 2 est ORANGE (#e67c21) au lieu de violet (#965df3) ; celle de la chaîne 1 est #2583d6 au lieu de #2664ed. Les modules sont dessinés ≈30 × 37 px au lieu de ≈14 × 12. Côté réseau, les 3 blocs sont en pointillés avec « à calculer », et un lien bleu « Le côté réseau n'est pas encore dimensionné… » s'ajoute (état : norme non choisie). La légende a 3 entrées au lieu de 5 : « Côté réseau (courant alternatif) » et « mm² Section du câble » manquent. Une section « Câbles » s'ajoute. La note « Le schéma se redessine… » est coupée par la barre des boutons (y≈800). En-tête du schéma : « Schéma détaillé » et « ‹ Raccordement » en plus. |
| Tablette | PROCHE | Même structure que Panneaux en 1180 px : rail à icônes seules, panneau droit x≈1230-1437, barre Soleil en bas. La puce de chiffres en haut (Panneaux 12, Puissance, Production, De la facture ; v2 x≈100-550, y≈110-170) est absente. La carte « 2 panneaux à l'ombre de la cheminée » est absente : non jugeable, banc sans ombrage. « Sens de pose » est sans options visibles en bas du panneau (y≈655). Le haut du panneau est à y≈162 au lieu de ≈92 (+70 px, C1 + C2). Le titre est tronqué « K2 — Maquettes mxw3hbfa2 … » ET coupé par le bandeau C1. Bouton « Relevé » en plus, et plus de « ✓ Enregistré à 14:36 ». Panneau : mêmes écarts que Panneaux (« Aucun panneau choisi… », cartes sans chiffres : pile). Voir C5. |
| Telephone | PROCHE | Même structure : carte titre, aperçu du toit, feuille avec Photos, Mesures, Pente/orientation, 2 boutons en bas (y≈805-835 des deux côtés). Photos : « 0 sur 3 » avec Drone, Oblique (aérienne), Depuis le sol, sur 1 rangée de ≈65 px. La v2 affiche « 4 sur 6 » avec Toit entier, Compteur, Tableau, Obstacles, Passage des câbles, Vue vers le sud, sur 2 rangées. Toute la suite remonte d'≈70 px (« Mesures » à y≈397 au lieu de ≈467). L'état hors ligne n'est pas reproduit : la pastille « Hors ligne » et la note « 4 photos et 3 mesures gardées sur ce téléphone… » sont absentes. Un « ? » isolé flotte à droite entre Mesures et Pente (x≈372, y≈510). La zone « Notes de terrain » n'existe que dans le réel. « Le toit regarde vers » vaut « à relever » au lieu de « Sud-sud-est » (données). Le titre « Relevé de visite » est coupé par le bandeau C1. Police des boutons : non comptée (consigne). |
| TelephoneClient | PROCHE | Même structure : carte titre, vue 3D, barre Soleil, carte chiffres marine, 2 boutons. La maison 3D et le soleil sont absents (« La vue 3D se prépare… »), et la carte affiche « calcul en cours » : non jugeable (pile). La puce « Glissez un doigt pour tourner autour » (v2 y≈97-128) est absente. Le libellé du bouton est « Retour à l'atelier » au lieu de « Retour au relevé ». « Envoyer le lien » est désactivé, avec une note en plus « Aucun devis n'est lié à ce calepinage… » (y≈810-835). La note « Estimation pour une année moyenne à Casablanca… » est absente. La carte chiffres montre 2 lignes (12 panneaux, 8,52 kWc de puissance) au lieu de 11 480 kWh/an et 12 panneaux / 82 %. Barre Soleil : « 12 h » sans date, et c'est Hiver qui est actif et non Été. Le nom du client est coupé par le bandeau C1. |
| ToitSombre | PROCHE | Mêmes écarts que Main, en thème sombre : boutons de « Forme » absents, Dimensions vides, liste d'obstacles absente, puce surface/pans/besoin et bulle « Contour tracé » absentes, barre « Adresse du client » en plus, C1 à C5. Les teintes du thème sombre sont respectées : fond du panneau #151d41 des deux côtés, bouton « Confirmer » blanc, carte « 22° · face sud » brun-or avec pastille « À confirmer ». |

### Décompte
0 FIDÈLE / 11 PROCHE / 3 ÉLOIGNÉ (Liste, Resultats, ResultatsIncomplet). Pour Resultats, l'essentiel n'est pas jugeable : simulation absente sur la pile.

### À vérifier (non prouvé sur l'écran)
- Main et ToitSombre : les 6 boutons de « Forme » disparaissent-ils seulement parce que la carte est indisponible ? Il faut rejouer avec une clé de carte.
- Liste : la vignette de K2 montre un toit sans modules alors que le calepinage en compte 12. Est-ce la pile, ou le dessin de la vignette ?
- Documents : l'aperçu du plan de pose est presque blanc. Est-ce le banc (sans pose réelle), ou le rendu ?
- Schema : le « Coffret côté panneaux » est absent. Est-ce l'état (norme non choisie) ou la mise en page ?
- Les maquettes .dc.html originales n'ont pas été ouvertes. Les mesures sont faites sur des colonnes réduites (±5 px).

## Verdicts de fidélité — relecteur neuf C (planches refaites ACAL1282 étape Toit et ACAL1285 Résultats contre ResultatsIncomplet)


Méthode : les 4 planches lues en entier, puis recadrages à pleine résolution (moitié droite = x + 1452 px, bande blanche de 20 px en haut : y écran = y image − 20) et relevés de transitions de pixels par colonne/ligne (scripts `scan.py`, `crop.py`, `z.py` dans le même dossier). Maquettes : texte de `ResultatsIncomplet.dc.html` extrait, règles lues dans `LANGAGE.md` (mesures de la coque, règle « un seul aplat doré par écran », couleur « à régler » #c2410c). Je ne suis pas allé sur l'instrument : aucun geste, aucun défilement, je juge seulement les planches.

Mesures identiques des deux côtés (relevées) : bandeau projet y 16→72 (56 px), rail x 16→92 (76 px), panneau d'étape x 1040→1424 (384 px), barre d'outils y 816→871 (56 px), bouton doré du pied y 815→866 (52 px), boutons Confirmer / Je ne la connais pas 44 px de haut. Bleu nuit #0c1335 et or #e2b54a identiques. Fond des Résultats #f5f4f0 identique.

| planche | maquette | verdict | écarts chiffrés |
|---|---|---|---|
| ACAL1282-planche-p1 (calepinage 1, Guidé, Toit) | Main.dc.html | PROCHE | (1) **Section « Forme » vide** : le titre « Forme » est affiché mais la grille de 6 tuiles (Plat / 2 pans / 4 pans / En L / En T / Tracé libre, 2 rangées × 3, ≈128 px de haut) n'existe pas à droite. Tout le panneau remonte d'autant : carte « Pente et orientation » à y 427 au lieu de 487+68 = 555. À vérifier : est-ce que la grille est masquée faute de carte ? (2) **Bandeau projet** : à droite, il y a en plus « Calepinages » à côté du chevron, « Montrer au client » (x 742→908) et « Enregistrer le calepinage » (x 923→1109) ; le « ✓ Enregistré à 14:32 » de la maquette n'est pas là. Sous-titre « 12 panneaux · 8,52 kWc · 1 onduleur 10 kW » au lieu de « Lead · facture 900 MAD / mois » (dépend de l'état). (3) **Rail** : la ligne orange « n à régler » sous chaque étape n'existe que sur l'écran réel (Toit 1, Panneaux 1, Électrique 3, Résultats 1). La tuile active passe de 60 px de haut à ≈77 px (+17 ; LANGAGE.md demande 60 × 64). (4) **Barre d'outils** : décalée de +16 px en x (bord gauche 346 au lieu de 330), largeur identique (437 px). L'outil actif est « tracer » (x 402→445) au lieu de « sélection ». « Rétablir » n'est pas grisé à droite alors qu'il l'est sur la maquette. (5) **Soleil** : « 12 h » au lieu de « 21 juin · 14:30 », la carte fait 131 px de large au lieu de 192. (6) **Progression** : le 2e trait est gris moyen à droite, gris clair sur la maquette (seul le 1er est doré des deux côtés). (7) Adresse du client + « Localiser » (x≈116→945, y≈167→210) n'existe qu'à droite, à la place de la bulle « Contour tracé » et de la pilule « Surface du toit / Pans / Besoin ». (8) Champs Longueur/Largeur vides, aucune forme choisie, liste d'obstacles vide, Toit « 1 à régler », alors que ce calepinage est donné « complet » (12 panneaux) : à vérifier, c'est peut-être l'état des données. **Non jugeable (pile)** : fond de carte, contour du toit et cotes 12,4 m / 8,6 m, bulle de consigne, pilule de chiffres, zoom +/− (à droite il ne reste que plein écran + boussole), pastille « Chargement… », décalage vertical de +68 px de tout le contenu dû au bandeau « Carte indisponible… » (y 88→156). |
| ACAL1282-planche-p2 (calepinage 2, en cours de relevé) | Main.dc.html | PROCHE | Mêmes écarts (1) à (7) que p1. Le sous-titre « Lead · facture 900 MAD / mois » est identique à la maquette. Rail : Panneaux a une pastille cochée et pas de « à régler », Électrique « 4 à régler », Résultats « 1 à régler », Toit sans compteur (tuile active ≈64 px, conforme). Carte de pente « 24° · face sud » à l'état confirmé : pas de badge « À confirmer », pas de texte, pas de boutons Confirmer / Je ne la connais pas. C'est un état différent, pas un écart. La carte de pente se trouve à y 377→449 au lieu de 487. Mêmes non-jugeables (pile) que p1. |
| ACAL1285-resultats-p1 (Résultats, « Production pas encore calculée ») | ResultatsIncomplet.dc.html | ÉLOIGNÉ | **L'état comparé n'est pas celui de la maquette.** La maquette montre un résultat plafond (« 12 950 kWh », « 19 étapes sur 22 ») et l'écran réel un calcul pas encore lancé. La carte héros est donc **non jugeable (pile)** ; sa taille reste conforme (≈540 × 338 px contre 540 × 340). Écarts que l'on peut juger : (1) **Grille** : « Ce qui est déjà sûr » occupe toute la largeur (x 108→1424, 4 tuiles de ≈303 × 102 px, gouttière 18) au lieu de la colonne gauche (x 108→648, 2 × 2 tuiles de 241 × 100, gouttière 10). (2) **Absents à droite** : la carte « Indice de performance » (jauge + « À renseigner » + lien « Remplir les 3 réglages vides ») et la carte en pointillé « Années basses » (barres hachurées) sont remplacées par une phrase : « Les années basses (9 fois sur 10 au-dessus) et l'indice de performance s'affichent dès que le résultat est complet. » La carte dorée « Démarrage rapide » et son bouton « Voir les valeurs » manquent aussi, ainsi que le compteur « 3 réglages vides » en haut à droite de « Pour un résultat complet ». (3) **Présents seulement à droite** : pied de page avec un bouton doré « Préparer les documents » (x≈1049→1387, y 815→866). Avec « Lancer la simulation », l'écran a **deux aplats dorés**, ce qui va contre la règle 2 de LANGAGE.md (« Le seul aplat doré d'un écran est le bouton qui fait avancer »). La maquette n'en a qu'un. (4) Bloc « Ce qui est supposé », présent seulement à droite : liste à puces par défaut du navigateur, 11–12 px, sans carte, posé sur le fond. Sa 3e ligne (orange, « À vérifier : panneau Allée de l'atelier… ») est **coupée à mi-hauteur** par le filet du pied (y≈801). Je n'ai pas vérifié si la zone défile. (5) Lignes de « Pour un résultat complet » : « Choisir la norme électrique de votre société » et « À compléter : le tracé des câbles » au lieu de Poussière / Vieillissement / Écarts (dépend des données), plus une ligne grise « Ce que le calcul dit de chaque ligne » avec « Voir les valeurs ». La carte fait 340 px de haut au lieu de 475. (6) Bandeau : « Calepinages », « Montrer au client », « Enregistrer le calepinage » et le sélecteur Guidé/Expert existent à droite. La maquette n'a que « ✓ Enregistré à 14:40 » et « Générer le devis ». (7) Rail : « n à régler » sur les 4 premières étapes ; tuile active « Résultats » ≈80 px de haut contre ≈62 (+18). Les tuiles Raccordement et Ombres affichent « à renseigner » au lieu de valeurs (dépend des données ; conforme à la règle « dit qu'il manque »). **Non jugeable (pile)** : contenu du héros, « Lancer la simulation », bandeau « Carte indisponible… » affiché aussi sur cette étape sans carte (+68 px en y). |
| ACAL1285-resultats-p2 (Résultats, calepinage 2) | ResultatsIncomplet.dc.html | ÉLOIGNÉ | Mêmes écarts (1), (2), (3), (6) et (7) que p1. « Pour un résultat complet » a 3 lignes (norme électrique / « À compléter : le panneau et l'onduleur » avec bouton « Désigner » / tracé des câbles), puis une ligne **« et 4 autres » suivie du bouton « Voir les valeurs »**. Le libellé ne correspond pas à la ligne : on attend « Voir les 4 autres », et je n'ai pas vérifié ce que fait le bouton. La carte fait ≈387 px de haut (y 156→543) au lieu de 475. Tuiles : Puissance « à renseigner », Ombres proches **« à compter »** alors que p1 dit « à renseigner » pour la même tuile, deux libellés pour un même manque. Le bloc « Ce qui est supposé » est entièrement sous le pli, on ne voit que le haut de son titre, coupé à y≈801. Rail : Toit et Panneaux ont une pastille cochée, Électrique « 4 à régler », Résultats « 1 à régler ». Mêmes non-jugeables (pile). |

**Bilan ACAL1282 (Toit, Guidé)** : PROCHE. La coque est au pixel : bandeau 56, rail 76, panneau 384, barre d'outils 56, bouton doré 52, mêmes teintes. Seul écart franc dans le panneau : la section « Forme » est vide, il manque ses 6 tuiles (≈128 px). S'y ajoutent des écarts localisés : bandeau avec 2 boutons de plus et sans « Enregistré à », « n à régler » sous le rail (tuile +17 px), barre d'outils +16 px en x, Soleil « 12 h ». Ce qui tient à la carte reste non jugeable (pile).

**Bilan ACAL1285 Résultats** : ÉLOIGNÉ. L'état de la maquette (plafond calculé) ne peut pas être reproduit sans simulation (pile). Mais, hors carte héros, l'écran réel n'a pas la même grille : « Ce qui est sûr » en 4 × 1 sur toute la largeur au lieu de 2 × 2 à gauche, et les cartes Indice de performance, Années basses et Démarrage rapide sont absentes. Il ajoute un pied avec un 2e bouton doré, ce qui enfreint la règle « un seul aplat doré », et un bloc « Ce qui est supposé » sans style, coupé au pli. Les libellés « et 4 autres / Voir les valeurs » et « à compter / à renseigner » ne sont pas cohérents.
