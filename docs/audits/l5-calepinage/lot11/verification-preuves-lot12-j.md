# Vérification indépendante — preuves du lot P3 (lot 12, relecteur j)

Trace relue : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P3.md`. Captures, scripts et JSON ouverts dans
`C:/dev/taqinor-pile-revue/tmp/preuves/P3/`. Lignes du plan : `docs/plans/PLAN_AUDIT_CALEPINAGE.md` (ACAL1922, 1924, 1446,
1612, 1904, 1827, 2030), lues en entier. Code : tête `dev-lot12` = 61a5889aa ; la pile sert 2a28c75b2.
`git diff 2a28c75b2 dev-lot12` sur les fichiers en cause (`50-coque-atelier.css`, `roofbuilder.css`, `affichageErp.ts`,
`optimizer.ts`, `mapDraw.ts`, `BuilderCarte.jsx`, `EtapeToit.jsx`, `projet.js`) : seuls le fond neutre de la carte
(ACAL1977) et la règle `#rp9-cons-panel dt` ont bougé. **Aucun commit postérieur ne corrige ACAL1904, ACAL2030 ni les
observations C.** (Seul 3ab4a6cb7 touche `#rp9-search`, sous 640 px, sans effet à 1440 × 900.)

## A. Tâches dites prouvées

### ACAL1922 — COCHABLE
| clause | preuve | tenu ? |
|---|---|---|
| Given toit plat jamais confirmé | `j3_layout171.json` : zone `roofType: flat`, aucune clé `pitchSource` | oui |
| When clic sur « Confirmer » (le bon bouton) | `j4.mjs` l.8 : `getByRole('button',{name:'Confirmer',exact:true})` | oui |
| Then la carte lit « Toit plat · confirmé », les deux boutons masqués, sans enregistrer | `j4_b_apres_clic.png` (relu) : pastille « · confirmé », texte « Toit plat confirmé sur le pan « Zone 1 » », plus de « Confirmer » ni de « Je ne la connais pas » ; capture prise AVANT le clic sur Enregistrer (`j4.mjs` l.12-13) | oui |
| Avant | `j4_a_avant_confirmer.png` : « À confirmer », les deux boutons | oui |
| Persistance relire / rouvrir | `j4_c_rechargee.png` : après rechargement, « Toit plat · confirmé », aucun bouton | oui (à l'écran) |

La réserve du relecteur est une erreur de lecture : l'en-tête passe de « Enregistré à 00:42 » (`j4_a`) à « 00:44 »
(`j4_b`) au clic. Le geste écrit lui-même au serveur pour un pan déjà enregistré
(`EtapeToit.jsx::CartePente.confirmer`, l.136 `enregistrerPentePan`) : le calepinage n'est pas « modifié non enregistré »,
il est enregistré. Note : `j4.json` n'existe pas. Le script plante à `l.j.roof_layout.areas[0]` alors que le document porte
`zones` (voir `j3_layout171.json`). La relecture du `pitchSource` par l'API après rechargement n'est donc pas enregistrée.
La persistance n'est prouvée qu'à l'écran, ce qui suffit, car la carte relit `zone.pitchSource` du document servi
(`EtapeToit.jsx::penteAffichee` l.97).

### ACAL1924 — COCHABLE AVEC RÉSERVE
| clause | preuve | tenu ? |
|---|---|---|
| Toit plat 12,4 × 8,1, vue Plan, outil Sélection | `j4_a_avant_confirmer.png` : flèche de sélection active, segment Plan actif | oui |
| Quatre cotes 12,4 / 8,1 / 12,4 / 8,1 lisibles, une seule fois par bord, au milieu des arêtes, sur le toit (pas sous le remplissage) | même capture : 4 pastilles blanches centrées sur chaque arête, au-dessus du remplissage | oui |
| Plus de « 4,3 m » en double ni de « m » orphelin | `j7d_reel.png` (2 pans 12,4 × 4,3) : « 4,3 m » une fois par bord de pan, aucun « m » isolé | oui |
| Bord haut non caché par la carte d'adresse | `j4_a` : rien sur le bord haut | oui |

Réserve : la ligne du plan est bloquée sur « planches jugées par un relecteur neuf **puis test utilisateur de la
partie 2** ». La capture vaut pour la planche. Le test utilisateur n'est pas une preuve d'écran et reste à rendre.

### ACAL1446 — COCHABLE AVEC RÉSERVE
| clause | preuve | tenu ? |
|---|---|---|
| Onglet Détection avec deux obstacles proposés | `j5.mjs` : `route()` sert un GET `disponible:true` et un POST avec 2 obstacles ; `j5_2_obstacles.png` : « Climatiseur / groupe de clim 1 » et « Cheminée 2 — proposé par l'IA » | oui (réponses substituées) |
| Zone cliquable de chaque case = 44 × 44 | `j5.json` : `zone [44,44]` pour les deux cases ; code `PanneauDetectionToit.jsx` l.171 `size-11` autour de l'`input` | oui |
| Dessin de la case inchangé | `j5.json` : `case [20,20]` (`size-5`) | oui |

La substitution est légitime : la ligne du plan dit elle-même en « Hors périmètre » : « la détection elle-même (API
simulée par le relecteur, aucune clé d'IA sur la pile) ». La clause porte sur la cible et non sur la détection, donc une
réponse substituée la prouve telle qu'écrite.

Réserves :
1. Le clic aux coins ne prouve rien de plus que la mesure, car les deux coins sont aussi dans le `label` de 306 × 44, qui
   coche de toute façon. La preuve discriminante est la mesure DOM de l'enveloppe.
2. L'écran a été atteint par l'URL `?onglet=detection-toit`. Le relecteur note que l'onglet est 0 × 0 dans la coque : le
   chemin de l'utilisateur jusqu'à l'onglet n'est pas montré. C'est hors de la clause, mais à signaler.

### ACAL1612 clause 1 — COCHABLE AVEC RÉSERVE
- `j9_duree.png` (relu), Expert, colonne droite : « Année 1 ~17770 kWh/an (simulation). Dans la durée : non estimée — la
  fiche du module ne porte pas sa dégradation. » Plus aucun « dégradation ~0,5 %/an ». Le texte est confirmé par
  `j8.json` (`has.degr`).
- Réserve, qui est un constat de justesse du « Then » : en ERP, la phrase est ajoutée **sans condition**.
  `apps/web/src/scripts/roofPro11/affichageErp.ts::texteBandeCarte` l.151, 152 et 157 ajoutent toujours `SANS_DEGRADATION`,
  alors qu'une fiche peut porter sa dégradation (`backend/django_core/apps/stock/models_fiche_technique.py`
  `degradation_annuelle_pct`, l.267). Pour une telle fiche, l'écran affirme une chose fausse. La branche « lit la
  dégradation de la fiche servie » du Then n'existe pas. Le relecteur n'a pas vérifié que la fiche du module du calepinage
  102 est bien sans dégradation.
- Correctif attendu : conditionner la phrase au refus servi (`services/etapes/vieillissement.py` l.152) ou à l'absence de
  `degradation_annuelle_pct` sur la fiche servie. Sinon, dire le taux de la fiche.
- Clause 2 (hors de ma demande) : `j9_total.png` ne montre que le titre « TOTAL — TOUTES LES ZONES », coupé en bas. Le
  texte cité par le relecteur vient du DOM (`j8.json` `has.zones` / `has.p50`), pas de la capture.

## B. Défauts

### ACAL1904 — CONFIRMÉ pour les clauses 2 et 3 ; INFIRMÉ pour la « boussole »
- **« + » du zoom** : tenu. `j6.json` (Zoomer 963,89 puis 963,157 : `cliquable: true`) et `j6b.json` (sous le centre :
  l'icône du zoom). La réponse du zoom (niveau avant / après) n'est pas mesurée.
- **Boussole** : la carte d'adresse ne la couvre plus. Le bord droit de la carte est à 952 et la boussole à 964
  (`j6.json`). Sous son centre, on trouve le canevas et non `#rp9-search` (`j6b.json`). `#rp9-compass` est un témoin
  décoratif depuis toujours : `BuilderCarte.jsx` l.84 `aria-hidden="true"`, `roofbuilder.css::.rp9-host .rp9-compass`
  `pointer-events: none`, aucun écouteur (`roof-tool-pro11.ts` l.304 ne fait que la faire tourner). Le test demandé par le
  plan vise le non-chevauchement. **Ce n'est pas un défaut d'ACAL1904.** Le sommet posé sous la boussole est réel
  (`j6b_b_apres_trois_clics.png`) mais préexistant : voir la remarque OPTIONNELLE.
- **Premier clic perdu après « Localiser »** : confirmé. `j6c.json` : après Localiser, la carte mesure 832 × 208. Le
  premier clic à (330, 250), DANS ce rectangle, laisse « Localisez le toit… » ; seuls les coins 1 et 2 sont posés
  (`j6c_apresLocaliser.png`), et la carte est revenue à 64 px à la fin.
  - Cause lue dans le code : `frontend/src/styles/calepinage/50-coque-atelier.css` l.310-312 déplie les champs de date sur
    `#rp9-search:focus-within`. Après « Localiser », le focus reste sur le bouton submit de la carte, qui garde donc
    208 px. La l.308 rend `label` cliquable (`pointer-events: auto`), or les champs de date sont des `<label>` en bloc
    pleine largeur (`apps/web/src/scripts/roofPro11/mapDraw.ts::ensureImageCaptureFields` l.525-538). Le clic tombe sur
    le libellé « Date de la photo », la carte perd le focus et se replie, et le clic n'atteint jamais la carte.
  - Mécanisme probable : l'élément sous (330, 250) à cet instant n'a pas été enregistré par le relecteur.
  - Correctif attendu : ne déplier les champs de date que pendant la saisie de l'adresse
    (`#rp9-search:has(#rp9-address:focus)`, ou le `<details>` replié que demande le plan). Limiter
    `pointer-events: auto` à `input, button, ul`, ou donner aux libellés `width: fit-content`.
- **Hauteur** : confirmé. Au repos, la carte mesure 64 px avec un champ de 50 px, et non un champ de 44 px. Après
  « Localiser », elle mesure 208 px (`j6.json`, `j6c.json`), alors que la clause dit « une fois l'adresse posée … la
  hauteur d'un champ de 44 px ». Même cause pour les 208 px. Pour les 50 px, le champ d'adresse doit prendre la hauteur de
  champ de 44 px (`--cal-*`).
- Test existant : `EtapeToit.test.jsx` l.1145 fige le dépliage au focus de l'adresse. Aucun cas « après Localiser ».

### ACAL1827 — DÉFAUT NON ÉTABLI ; preuve PAS COCHABLE (protocole incomplet)
Tri des 5 écarts et du point sur la liste d'obstacles :

| écart du relecteur | nature | justification |
|---|---|---|
| (1) pas de fond aérien | données / pile | dit par la ligne du plan : « la pile de revue n'a pas de photo aérienne » |
| (2) « Besoin d'après la facture » absent | données (état transitoire) | `j7d_reel.png` : bandeau « Conception du lead en cours de calcul ». Sur 171 (`j4_a`), la carte l'affiche. Conforme à « jamais fabriquée » |
| (3) cotes 12,4 / 4,3 par pan | hors périmètre | la ligne exclut « les cotes d'arêtes » |
| (4) Soleil « 20 décembre · 12 h » | données + hors périmètre | `scene.sunDay 355` du document ; bloc Soleil = ACAL1445 |
| (5) en-tête « Calepinages » écrit, « Modifications non enregistrées » | hors périmètre (coque ACAL1801-1805) / état non enregistré | — |
| liste d'obstacles : « Obstacle 2,4 × 3,2 m », sans nom ni hauteur | données | `EtapeToit.jsx::Obstacles` l.286-287 rend `o.nom` puis `cotes · hauteur` lus du document. Le relecteur a posé des obstacles SANS type, dont un hors du toit (`j7d_reel.png`, message « Obstacle posé hors du toit ») |
| liste sous le pli | surtout données | le bandeau transitoire de 68 px fait descendre le panneau ; s'y ajoute la ligne « Cotes du pan sélectionné » (voir ci-dessous) |

Vrais écarts d'écran restants :
1. Les champs Dimensions montrent la cote du PAN (12,4 × 4,3, avec la ligne « le toit en compte 2 ») là où la maquette
   montre la cote du TOIT (12,4 × 8,6). C'est un choix délibéré d'une autre tâche (`EtapeToit.jsx` l.81-82), à trancher et
   non à corriger ici.
2. La bulle « Contour tracé », dite « tenue », est absente de `j7d_reel.png`. Elle n'est visible que sur `j7c_0.png`.

Éléments propres à la ligne, tenus d'après `j7d_reel.png` : « Obstacles · 2 » ; carte pente (fond or pâle, cadran,
pastille « À confirmer », « Confirmer » et « Je ne la connais pas » côte à côte) ; champs de 44 px avec suffixe « m ».

PAS COCHABLE parce que :
- la planche à trois colonnes manque (`pl.mjs` existe, mais `j7_planche_v1_v2_reel.png` est absent du dossier) ;
- aucune mesure n'a été prise des deux côtés (boîtes, tailles, rayons, couleurs) ;
- le montage diffère de B2.

Geste à rejouer : un lead dont la conception est calculée (pas de bandeau), un toit 2 pans 12,4 × 8,6 enregistré, deux
obstacles TYPÉS sur le toit (Cheminée 0,6 × 0,6, h 1,2 ; Chauffe-eau 2,0 × 1,2, h 0,9), la pente 22° à confirmer, à
1440 × 900. Puis planche v1 | v2 | réel et mesures DOM de la carte pente, de la liste et des champs.

### ACAL2030 — DÉFAUT INFIRMÉ (clause 1 telle qu'écrite) ; COCHABLE AVEC RÉSERVE
- Clause 1 : « libellé visible + style de champ du Guidé, aucun champ vide nu ».
  - `j8_expert_panneaux.png` et `j9_rangs.png` (relus) : « Adresse », « Date de la photo (AAAA-MM-JJ) », « Source de cette
    date », « Rangs par châssis » et « Modules par rang » ont un libellé visible.
  - Chaque champ, vide compris, a un filet, un rayon et une hauteur d'environ 44 px.
  - Règle : `frontend/src/styles/roofbuilder.css` l.372-380 (`min-height: 44px`, `--cal-filet-fort`, `--cal-rayon-champ`,
    `--cal-surface`, les jetons du champ Guidé).
  - Les champs « tolérance » et « pas » de la barre ont une étiquette accessible (`mapDraw.ts` l.859 et l.971).
  - Le grief du relecteur (bloc d'adresse de 916 × 728 sans rayon ni ombre, libellé à gauche) porte sur le CONTENEUR, que
    la clause ne demande pas : remarque optionnelle.
- Clause 2 : rectangles disjoints. `j8.json` `rects` : Zoomer 963,402 ; Dézoomer 963,446 ; Pivoter 963,490 ; Me localiser
  963,544 (44 × 44 chacun, bords jointifs sans recouvrement) ; Plein écran 120,457. Tenu.
- Réserves : le cadre n'a été comparé qu'à l'œil. Il faut relever par `getComputedStyle` la bordure, le rayon et la
  hauteur de `#rp9-image-date` et de l'entrée « Rangs par châssis » contre `#cal-toit-longueur`. Le cas de 11 panneaux
  est remplacé par le 102, ce qui est sans effet sur la clause.

## C. Autres observations

- **Titres « qui se chevauchent » (Expert, colonne droite)** : pas de chevauchement au pixel. Recadrage de `j9_duree.png` :
  environ 8 px d'écart, et la première ligne est coupée par le défilement de la colonne. Il y a en revanche un **défaut
  réel de contenu** : la case chiffre « Production » affiche la phrase « production au prochain enregistrement » (3 lignes
  en gros caractères) sur un calepinage enregistré et simulé. La bande juste en dessous dit « Année 1 ~17770 kWh/an
  (simulation) », et le Guidé dit la même chose fausse (`j8_guide_panneaux.png`).
  - Cause : `apps/web/src/scripts/roofPro11/optimizer.ts` l.1142 (`rp9-reco-prod`) retombe sur `raisonSansValeur` sans
    lire `p50ADate`, que la bande lit (`affichageErp.ts::texteBandeCarte` l.150-151). C'est un jumeau non mis à jour.
- **Compteur de panneaux de l'en-tête (15 puis 12)** : pas un défaut. `frontend/src/features/calepinage/atelier/coque/projet.js::sousTitrePose`
  (l.41-50) affiche par conception la pose VIVANTE tant que rien n'est enregistré. Les deux obstacles posés entre
  `j7c_0.png` (15 panneaux, 10,73 kWc) et `j7d_reel.png` (12 panneaux, 8,58 kWc) retirent 3 modules, et les kWc restent
  cohérents.

## OPTIONNEL (hors correction)
- `#rp9-compass` ressemble à une commande ronde de 44 px mais laisse passer le clic, qui pose un sommet de tracé. Il
  faudrait en faire un vrai bouton « Remettre le nord », ou le sortir de la zone de clic du tracé.
- Le bloc d'adresse en Expert est une bande plate (rayon 0, sans ombre) à côté des cartes arrondies du Guidé.
- `j7c_0.png` : en vue « Plan », après « Reprendre le brouillon », la caméra est inclinée.
