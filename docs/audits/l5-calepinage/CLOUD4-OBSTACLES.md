# Cloud 4 — obstacles, ombres, marges de l'outil de toit

Branche `lot69/cloud4-obstacles`, partie de `origin/lot69/base-73b` (`92cf61fe84`), le 23/12/2026 ;
la base mise à jour (`ffbd2de254`) y est fusionnée (`fc3564b847`, garde de rendu refigée `5cac505003…`).
Un relecteur a joué les obstacles, les ombres et les marges sur le lot 72. Chaque constat a été
revérifié à cette tête par un test rouge avant sa correction, un commit par constat.
Aucune PR, aucune fusion, aucun déploiement, aucun accès à la production, aucun appel sortant
abouti (voir « Incidents »).

## Majeurs

### O106-6 — « Pleine rive » ne tenait pas après enregistrement puis réouverture

| Commit | Cause | Correction |
|---|---|---|
| `1dc1b69e17` | `roof-tool-pro11.ts::applyDevisHydration` et `loadArea` appelaient `recalc`, qui re-pavait par recherche libre selon la facture du moment ; `layoutEditor.ts::hydrateLayout` perdait ensuite les panneaux sans emplacement, sans rien dire ; le redessin d'ombrage faisait pareil. | Module neuf `roofPro11/poseRejouee.ts` : à la réouverture la pose enregistrée est tenue (sens, inclinaison, marge, taille) et jamais re-pavée. |
| `29b56a9264` | Toit plat : la marge épinglée était commune à tout le document. | Chaque pan garde la sienne (`orientationDocument.ts`). |
| `225e52d7ba` | Une facture tapée après réouverture, disposition fermée, re-pavait la pose. | La pose tenue le reste. |

Preuve exécutée : `allerRetourDocument.test.ts`, atelier réel sous jsdom, sérialiser → relire → mêmes
centres de panneaux, même géométrie, même puce, mêmes réglages. 17 échecs sur 30 avec les sources de la
base, 34 sur 34 ici. Cas couverts : pente et plat × marge non épinglée / « Pleine rive » / « Garder la
marge » × retraits par défaut ou saisis (les quatre retraits et les marges libres) ; deux pans, actif et
non actif ; pose retouchée à la main avec ombrage relu et facture tapée ; pose libre ; retraits ne
laissant aucune place ; un geste de marge re-pave toujours.
`optimizer.ts` touché à lignes nettes nulles (4 lignes : « Panneaux qui tiennent » annonce le maximum
du toit, pas la pose tenue).

### O106-3 — réduire un retrait faisait perdre des panneaux

| Commit | Cause | Correction |
|---|---|---|
| `ea62aca9a1` | Le balayage (`estimatorBrainV2.ts::packCells`, `estimatorBrainV3.ts::packFlushCells`) partait de la marge latérale à gauche mais ne vérifiait à droite que la distance à la rive : à 1,5 m demandés, un panneau pouvait finir à 0,5 m. | Marge tenue des deux côtés ; les deux balayages recopiés vivent dans `lib/phasePavage.ts`. |
| `8ee5a24164` | La grille était calée sur `uMin + retrait latéral` : changer la marge décalait toutes les colonnes. | Le départ des colonnes ne bouge que s'il en tient strictement plus. |
| `dde450ef42`, `f9166cfe30` | La pose mixte remplissait chaque rangée au plus pressé. | `lib/pavageMixte.ts`, `lib/bandesLibres.ts`. |
| `2f1e9d43ec`, `b89b2f9cd1` | Même mécanisme sur les rangées (`vStart = vMin + extrémité`). | La première rangée essaie des départs tous les 5 cm : extrémité, acrotère, joint, pose mixte comprise. |
| `b311e8c66e` | Test existant « rejeu 24 » : sur 6,6 m, cinq colonnes tiennent réellement (5 × 1,303 + 4 × 0,02 = 6,595 m), l'ancien pavage en refusait une. | Toit d'essai passé à 6,5 m, aucune assertion changée (vert sur la base comme ici). |

Preuve exécutée : test de propriété dans `apps/web/tests/setbacksPV63.test.ts` (rouge avant) : rectangle,
rectangle tourné de 4° et 17°, trapèze, L, L tourné de 9°, rectangle avec cheminée, rectangle tourné à
deux obstacles ; retraits 1,5 / 1,2 / 1,0 / 0,75 / 0,5 / 0,4 / 0,3 / 0,15 / 0 ; pente, plat plein sud,
plat est-ouest, portrait, paysage, mixte. Cas du relecteur (pan 7,30 × 7 m, portrait) : avant 8 à 1,5 m
puis 6 à 0,3 m (les 8 dépassaient la marge à droite) ; maintenant 6 puis 8.
Tirage hors dépôt, 100 toits × 8 marges : latéral 0 perte ; extrémité 78 à 94 toits perdants avant, 0
après ; joint 62 à 71 avant, 0 après.

À savoir :
- Le pavage vit dans `apps/web/src/lib/` (hors du dossier `roofPro11`), partagé avec l'estimateur du site
  public : les poses neuves du site changent aussi.
- Aux marges par défaut, 47 à 69 % des toits tirés au hasard (tournés, en L, avec obstacles) gagnent des
  panneaux s'ils sont re-pavés, aucun n'en perd ; rectangles droits sans obstacle : 0 sur 800. Une pose
  enregistrée n'est plus re-pavée à la réouverture (O106-6), elle ne bouge donc pas.
- Temps de pavage : grands toits 1,2 à 2,1 fois plus long, petits toits tournés jusqu'à 3 fois (1,0 →
  3,2 ms) ; trois zones à 30 obstacles : 3,7 → 6,9 s.
- La garantie vaut par pas de 5 cm : au centimètre, 1 perte d'un panneau sur 3 000 paires (652 avant).

## Moyens

| Constat | Commit | Ce qui change | Preuve |
|---|---|---|---|
| Valeurs absurdes d'obstacle remplacées sans phrase | `2b92f2da57` | Cote hors bornes refusée, valeur précédente gardée, phrase sous le champ (module `roofPro11/obstacleSaisie.ts`, bornes déjà dans le code). | `obstaclesUi.test.ts` rouge → vert |
| Obstacle plus grand que le toit accepté | `18c9167c95` | Refus si une cote saisie déborde des deux côtés du pan ; dessin, gabarit ou un seul côté : accepté avec une phrase. | idem |
| « Acrotère » sur toit en pente | `4ea1676e9d`, `3bfc29e6a5` | En pente : « Retrait au pourtour » ; relevé d'acrotère vide masqué, rempli expliqué. | idem + `edgesUi.test.ts` |
| Le Guidé ne dit pas « Pleine rive » | `f6805c26ab` | `ToitTerrasse.jsx` dit « Pleine rive … » ou « Marge gardée : … », à plat et en pente. | `EtapeToit.toitVide.test.jsx` |
| Plan de pose : obstacle sans nom ni cote | `90ee31444d` | Nom (libellés de l'atelier, sinon « Obstacle ») et cotes enregistrées, Ø d'un rond, hauteur si connue. | `test_cal171_planche` |
| Obstacle absent de la page du pan | `60df329ddf` | Dessiné sur la page de son pan (centre hors de tout pan : le pan qui l'a déclaré), nom et cotes écrits après les modules. | idem |
| Toit plat : hauteurs d'acrotère et d'étage effacées | `78718fb8b9`, `8d071653b3` | Champs « nombre » vidés par la virgule, devenus champs texte décimaux ; une hauteur sans provenance reste dans son champ avec une phrase. | `batiment.test.ts` (3 rouges → verts) |
| Ni fenêtre de toit ni chauffe-eau solaire | `a9da67aa98` | Deux types ajoutés partout (outil, `lib/obstacles.ts`, schéma du document, dégagements serveur, noms imprimés, `obstructionMath.js`), sans valeur de dégagement inventée. | `obstacleTypesPV61`, `test_degagements`, `test_calx85_obstacle_formes` |
| Dégagement ni réglable ni dessiné | `48464b280f`, `e2e5d5c3f4`, `4ef28d4f9b` | Champ « Dégagement (m) » dans la fiche, source dite dessous, contour pointillé, tu en mode présentation (`roofPro11/obstacleDegagement.ts`). | `obstaclesUi.test.ts`, `zones.test.ts` |
| « Ombres proches : à renseigner » avec une cheminée posée | `a2e4fb3d7a` | Clé `ombres_a_compter` servie par le parcours : l'écran dit « à compter », jamais « à renseigner », tant qu'aucun taux simulé n'est servi. | `test_parcours_guide_service`, test du bandeau |

## Mineurs

| Constat | Commit | Ce qui change |
|---|---|---|
| Pas de rotation d'obstacle | `3fa346e597` | Aucun angle n'existe au document : rien de construit, la fiche dit de tracer un obstacle de biais en polygone. |
| Textes contradictoires | `138a66ea26` | La page d'aperçu promettait 0,3 m pour tous alors que la cheminée a 0,50 m. |
| Obstacles superposés ou à cheval | `fad4975987` | Deux phrases d'information ; un obstacle à cheval est compté sur le seul pan de son centre (vérifié dans le code). |
| Mise en page | — | Non traité. |

## Rendu des documents

Le plan de pose, la planche A3 et les pages de pan changent quand il y a un obstacle. `VERSION_RENDU`
reste 4, garde refigée (`5cac505003…` après la fusion de la base). Aucun gel par date : un plan régénéré porte les nouveaux libellés.

## Contrôles lancés à la tête de la branche

- `apps/web` : `npm run check` sans dépassement (56 erreurs gelées connues, plafond 114) ; vitest de
  `roofPro11`, de `src/lib` et des rejeux (`userJourneyPro11*`, `setbacksPV63`, `obstacleTypesPV61`) :
  2 918 verts sur 2 918. Suite complète du site : seuls restent rouges des tests `seo-*` qui lisent un
  build du site, absent ici (mêmes échecs sur la base).
- `frontend` : vitest de `src/features/calepinage` 4 081 verts ; eslint propre sur les fichiers changés ;
  `vite build` puis `check_bundle_budget.mjs` : 4 337,9 Ko, budget respecté ; `budget.test.mjs` et
  `themeAtelier.test.mjs` verts ; `e2eHooks.test.mjs` 3 sur 3 (aucun `data-testid="cal-*"` neuf).
- Serveur, sur une vraie base Postgres locale : modules touchés (`test_cal171_planche`,
  `test_calx85_obstacle_formes`, `test_degagements`, `test_parcours_guide_service`) et voisins
  (`test_acal_degagements_societe_compte`, `test_acal_numeros_stables_livrables`) : 176 verts ;
  flake8 (120) propre ; `garde_rendu.py` égal à la valeur figée.
- `check_forme_code.py` et `check_test_placement.py` (`--base origin/main`) : OK. `obstaclesUi.ts` 1 987
  lignes, `prefill.ts` et `optimizer.ts` sans ligne nette, aucun fichier de test neuf.
- `check_duplicats_litteraux.py` : un doublon reste, déjà dans la base et hors de cette branche
  (`EtapeResultats.test.jsx` / `EtapeSchema.test.jsx`).

## Rejeu à l'écran (joué, pas raisonné)

Pile locale de l'ERP construite depuis cette branche (Django + base de démonstration + frontend bâti),
Chromium piloté par Playwright à 1440 × 900, toit tracé à la souris en mode expert, carte sans fond
(aucune requête hors de la machine). Lectures : `#rp9-reco-panels` et la puce `[data-margin]`.

- **O106-6, TIENT.** Rectangle 8 × 6 m, lu avant enregistrement, après rechargement, puis dans un onglet
  neuf au stockage local vidé. Pente : « Pleine rive » 12 → 12 → 12, « Garder la marge » 10 → 10 → 10, sans
  toucher 12 → 12 → 12. Plat : mêmes chiffres. 10 × 8 m, « Garder », retraits saisis 0,3 / 0,8 : 12 → 12,
  champs relus. Les dossiers d'origine (18 → 12, 15 → 5) n'ont pas été rejoués : ce sont d'autres dossiers.
- **O106-3, TIENT.** Pente, « Garder », retraits 1,5 / 1,0 / 0,8 / 0,5 / 0,3 / 0,2 / 0, besoin automatique.
  7,3 × 7 m : latéral 6, 8, 8, 8, 8, 8, 8 ; extrémité 6, 8, 8, 8, 8, 8, 8. 8 × 6 m : latéral 6, 8, 8, 10,
  10, 10, 10 ; extrémité 5, 6, 6, 10, 10, 10, 10. Jamais de baisse.
- Parcours Guidé non rejoué à l'écran. Captures gardées hors dépôt (session).

Défauts vus pendant ce rejeu :
- Après réouverture, le compte posé devenait un plafond (pente 10 × 8 m : « Pleine rive » donne 21 avant
  enregistrement, reste 12 après réouverture ; le champ du besoin passe de « — » à « 12 »). Suite d'O106-6,
  en cours de correction.
- Toit plat 8 × 6 m + « Garder » : le titre dit « Plein sud 0° · portrait » alors que le curseur
  d'inclinaison commence à 5°. En cours d'examen.
- Au premier coin posé, la carte passe de 547 à 495 px de haut : le sol glisse de 26 px sous le curseur.
  Non traité.

## Tour 2

Téléphone et restes du pavage : voir « Tour 3 » et les restes 2 et 3.

« Annuler » grisé après « Retirer un panneau » : la cause est `roof-tool-pro11.ts::setNeeded`, qui ne pousse
aucune photo d'historique ; la branche `lot69/cloud5-brouillon` le corrige déjà (R105-12, `gesteReglage.ts`),
prouvé par un essai joué sur les deux branches. Reste corrigé ici (`de8cd62791`) : le retrait du Guidé ne
disait que « input », deux retraits d'affilée ne faisaient qu'un pas d'« Annuler » ; il dit maintenant
« input » puis « change ». Non vérifié par un clic réel dans l'ERP.

Serveur : la suite complète du calepinage n'est pas concluante dans ce conteneur (pas de stockage MinIO,
limite de connexions, code fusionné pendant le run). Rejoués en série sur la vraie base : 12 modules
proches des changements, 344 verts sur 347, les 3 échecs sont des dépôts de fichier vers MinIO absent.

## Tour 3 (24/12)

Base `origin/lot69/base-73b` (`1e42e5cf2f`) fusionnée dans la branche (`813e1eb9c6`), un conflit dans
`BandeauxCoque.test.jsx` (les deux côtés gardés, 104 tests verts).

| Constat | Commit | Preuve exécutée |
|---|---|---|
| Le serveur ignorait le dégagement propre d'un obstacle (`traduction.py::_degagement`) | `254d3f9823` | rouge 5 échecs (`0.5 != 0.1`…), puis `test_traduction_layout` 45 verts sur la vraie base ; contrainte du projet et plancher de provenance restent des maximums ; `VERSION_RENDU` 4, empreinte inchangée |
| O106-6, suite : après réouverture, le compte de la pose devenait un plafond (« Pleine rive » restait à 12 au lieu de 21, besoin « 12 » au lieu de « — ») | `c675aa0baa` | cause `cible.ts::besoinAutoRelu` ; module `roofPro11/besoinRouvert.ts` ; essais pente et plat « même geste sur dossier neuf = après réouverture », rouges d'abord ; 2 940 verts |
| Guidé, Résultats : « Puissance : à renseigner » alors que l'étape Panneaux disait 18,72 kWc | `6ba6b78c9b` | rouge 1 échec, puis coque 703 verts ; même source que la bande Panneaux, au même compte seulement |
| En pente, les cartes de variantes du toit plat restaient (« 30 panneaux » pour une pose de 26) | `93b57f1726` | rouge `[false, 3]`, puis `variantCardsPV64` 42 verts |
| Toit en pente rouvert : le comparatif ne montrait plus qu'un sens de pose | `5ed05bd0ec` | rouge 1 ligne au lieu de 4, puis vert, pose inchangée ; `optimizer.ts` zéro ligne nette |
| Téléphone couché : feuille de réglages de 29 px | `e863bb2389` | essai sur la feuille de style ; à l'écran : voir rejeu |
| Téléphone : la raison de la production remplaçait la valeur | `4fde9695d4` | essai du tiroir (`cal-tiroir-resume`) |
| Téléphone : en-tête de ~280 px, bandeau coupé | `88c2ca0904`, `142bdb9079` | essais de `BandeauxCoque.test.jsx` |
| Téléphone : « Annuler / Rétablir » hors écran | `7ef6565122` | essai d'`EtapePanneaux` |
| Zones tactiles sous 44 px (liens des résultats, « ? ») | `d08fcfeca0` | essai sur la feuille de style |

Écart de périmètre à connaître : les corrections du téléphone touchent `frontend/src/styles/calepinage/56-coque-responsive.css`
(la feuille de style de la coque du calepinage, hors de `features/calepinage/**`) et ajoutent des cas à
`frontend/e2e/calepinage_tactile.spec.js` (fichier existant, non joué ici).

Contrôles à la tête : outil de toit + pavage + parcours 2 941 verts avant la fusion de la base (relancés après :
voir fin du rapport) ; `npm run check` sans dépassement ; `frontend` calepinage 4 148 verts, eslint propre,
`e2eHooks` 3/3, budgets 136/136, construction + budget de poids OK (659 morceaux) ; `check_forme_code` et
`check_test_placement` OK ; `garde_rendu.py` `VERSION_RENDU` 4. `check_duplicats_litteraux.py` est ROUGE sur
un bloc qui vient de la base elle-même (`PanneauMasseLestage.helpers.js:33-39` / `reglages/profilDepart.js:154-160`,
rouge aussi sur `origin/lot69/base-73b` seule) : pas de cette branche, non touché.

Confirmés, non corrigés ici :
- (Tour 4 : `lot69/cloud5-brouillon` est maintenant dans la base fusionnée ; à rejouer à l'écran.) « Annuler » après « Est-Ouest », « Paysage », « Pleine rive » ou un clic sur une carte : c'est le geste
  d'avant (l'obstacle) qui est défait, le choix reste, « Annuler » devient gris. Cause `roofPro11/layoutHistory.ts:129`
  (la photo d'historique ne porte ni le choix ni les verrous) : fichier de la lane `lot69/cloud5-brouillon`, dont
  `c2e2db58a6` (R105-12) apporte le mécanisme. À rejouer après la réunion des deux branches.
- Toit plat : le titre dit « Plein sud 0° » quand le curseur commence à 5° (`lib/estimatorBrainV6.ts:255` essaie 0°,
  `roof-tool-pro11.ts:3796` borne le curseur à 5°). À trancher : retirer 0° de la grille ou ouvrir le curseur.
- Puissance sans modèle choisi : 720 W est la valeur par défaut de l'outil ; l'atelier affiche 18,72 kWc quand le
  serveur (documents, devis) tient la puissance pour inconnue. Si ce chiffre ne doit pas s'afficher, les étapes
  Panneaux et Résultats sont à changer ensemble.
- Suite voisine du serveur : `test_acal_horizon_document…test_simulation_accepte_le_profil_du_document`
  (`KeyError: 'userhorizon'`) échoue par intermittence, avec ou sans cette branche ; cause non cherchée.

## Tour 4 (24/12)

Base `origin/lot69/base-73b` (`54d65502cb`, avec `lot69/cloud5-brouillon` et son historique d'annulation) fusionnée
(`1e45479798`) : deux conflits (`optimizer.ts` : notre version + la ligne de la base ; `constructeur.js` : version de
la base, même effet que `de8cd62791`). Après fusion : outil de toit + pavage + parcours 2 948 verts, `frontend`
calepinage 4 191 verts, `npm run check` sans dépassement, `VERSION_RENDU` 4.

| Constat | Commit | Preuve exécutée |
|---|---|---|
| Téléphone, Expert 390 × 844 : la page grandissait sans fin (jusqu'à 213 996 px), 340 px vides au-dessus de la carte | `97cae555cd`, `580e2a7a32` | rouge 533/970/1407/1844 px au lieu de 96 × 4, puis vert ; à l'écran par la lane : scène 42 817 → 207 865 px avant, stable après |
| Au doigt : Longueur / Largeur d'obstacle et « Réessayer » à 36 px | `abe0e6f85c`, `fa7e44e168` | essais sur les feuilles ; hauteur lue en style calculé |
| Avis d'obstacle 496 px sous le champ fautif | `ab1aefa4f4` | `gestesCarte.test.ts` rouge puis vert |
| « Touchez-le pour l'ajuster » ne montrait rien | `e337efa643` | la fiche remonte dans sa zone, la phrase dit vrai |
| Guidé : « Production : au prochain enregistrement » restait après enregistrement | `4a7256c0ea` | 2 rouges puis verts ; même source que les cartes (`etatDeLaSimulation`) |
| Deux phrases d'ombre contradictoires (« ≈ 1 % » et « non comptée ici ») | `309fb36516`, `800ec12cc4` | phrase du serveur : « pas encore comptée dans la production simulée », accordée ; 49 essais serveur verts |
| Une infobulle couvrait la cause d'un refus pendant un glissé (E110-13) | `39676af63c` | rouge 1 (« Module 1 » au lieu de vide), puis 179 verts |
| Deux pans : 15 panneaux perdus après l'étape Toit ; pan nord vide sans cause | `8c7a4eac69` | rouge puis vert ; une attente d'ACAL1945 changée dans `layoutEditor.test.ts` |
| Cartes de variantes comptées sous « Pleine rive » alors que l'écran montre « Garder » ; le clic changeait la marge | `68fa54de48` | rouge (20 pour 12) puis vert |
| Comparatif en pente sans facture : « 0 % » inventé | `5513f6f5d0` | rouge (quatre « 0 % ») puis vert, « — » |
| Après « Effacer », l'ancienne pose libre revenait sur le toit neuf (E110-11) | `8cff81673d` | rouge (mode libre resté actif, toit effacé rétabli) puis vert |
| En pose libre, « + » refusait toujours (E110-12) | `38c9a23c46` | place trouvée au ras du retrait puis arrondie au cm, donc refusée ; rouge puis vert ; refus dit |
| Acrotère / relevés du bâtiment arrondis ou effacés par une saisie voisine (E110-9) | `b7bc714137`, `7b3d356f62` | 0,25 → 0,3, 0,04 effacé, 6,25 → 6,3 ; relevé d'un autre bâtiment mis à zéro ; 6 + 1 rouges puis verts |

Contrôles à la tête `7b3d356f62` : outil de toit + pavage + parcours 2 974 verts, 4 dépassements du délai de 30 s dans
`allerRetourDocument.test.ts` sous charge, relancés seuls : 58/58 verts ; `npm run check` sans dépassement ;
`check_forme_code` et `check_test_placement` OK ; gros fichiers : `roof-tool-pro11.ts` 4 413 (= base),
`optimizer.ts` 2 046 (= base), `layoutEditor.ts` 3 037, `shadingUi.ts` 1 983.

Rejeu à l'écran du tour 3 (Playwright, 1440 × 900, pile locale) : réouverture TIENT (pente 10 × 8 : « Garder » 18 → 18,
« Pleine rive » 24 → 24 ; plat 15 → 15, 24 → 24 ; besoin « — ») ; comparatif rouvert TIENT (4 lignes, pose inchangée) ;
« Puissance » du guidé TIENT (15,84 kWc aux deux étapes). Les corrections du tour 4 ne sont PAS rejouées à l'écran.

Non repris, à trancher : `a7d267c4f1` (local) remplace le « — » de la production non calculée par la raison dans la
case ; il renverse T4-X9-007 (tiret en case, phrase une fois sous les cartes) et réécrit 11 attentes existantes.

Non confirmés : lasso large « Sélection vide » (6/6 sélectionnés en vue de dessus ; pente en vue inclinée non
vérifiable sans navigateur) ; cotes d'un pan « inversées » à la réouverture (la capture comparait deux pans ; les
deux pans listent longueur et largeur dans un ordre différent, non corrigé).

Demandés et absents : rangées décalées (aucun code) ; « retirer une rangée » (pas de bouton : double-clic puis
Suppr) ; copier une pose : Ctrl+C / Ctrl+V en pose libre seulement.

Restes du tour 4 : guidé au téléphone couché (toit de 10-20 px à l'étape Panneaux, carte couverte, refus rogné,
bandeau de brouillon) en cours ; « Annuler » juste après « Effacer », plan ≠ vue 3D (E110-10), panneau Bâtiment non
relu après rattachement : en cours ; « Annuler » ne défait pas une saisie de bâtiment ; gel d'environ 1,3 s au
changement de zone (non profilé) ; « En savoir plus » disparu de la bande d'alertes à 1440 × 900 (clic non
vérifié) ; en Expert au téléphone, « Annuler la dernière action » de l'outil reste hors écran ; cas ajoutés à
`frontend/e2e/calepinage_tactile.spec.js` jamais lancés.

## Tour 5 (24/12)

| Constat | Commit | Preuve exécutée |
|---|---|---|
| Téléphone couché, guidé : toit de 10-20 px, « Été » hors écran, carte couverte, refus rogné, bandeau de brouillon de 158 px | `17aa59f715`, `693c94dd61`, `05fbe7093c`, `2bb8c2c5e2`, `90e98e68ba`, `87ab9ca786`, `3d6e17ebe7` | mesures de la lane dans son navigateur ; au rejeu 5 le cadrage ne tient qu'en partie (voir plus bas) |
| « Annuler » juste après « Effacer » rendait un contour ouvert | `3497cb865a`, `3139cc7595` | rouge (« le contour est fermé ») puis vert ; rejeu 5 : TIENT (22 → « — » → 22, même obstacle, pose libre identique) |
| Le plan ne dessinait pas les mêmes panneaux que la 3D (E110-10) | `3604b8c632` | rouge au retrait du 3e panneau puis vert ; rejeu 5 : TIENT (trou au même endroit, aussi après réouverture) |
| Panneau Bâtiment non relu après rattachement | `c72fae2fee` | rouge ('0,5' au lieu de '0,4') puis vert ; rejeu 5 : TIENT |
| Provenance de la hauteur oubliée sans hauteur | `d8fa269564` | le contrat exige la hauteur : la phrase le dit sous le champ ; rejeu 5 : TIENT |
| Pointillé de dégagement dessiné sur la façade en vue inclinée | `31dad0e87d` | rejeu 5 : TIENT (1440 et 390) |
| « 6,3 » pour 6,25 ; « 0.5 » avec un point ; textes restés après « Effacer » ; « Est-Ouest » changeait la marge ; « optimisation.cible absente » | `5788536e5a`, `636670a879`, `8fd9625838`, `06f4004e58`, `e7beb9b6fd` | rouge puis vert chacun ; rejeu 5 : TIENNENT tous (« 0,3 » et « 0.3 » acceptés, aucun champ vidé) |
| Téléphone : toit 46 × 35 px couché, coins sous Adresse, fiche d'obstacle cachée au toucher, cibles de 16 px, bulle sur le zoom | `7edce42c49`, `1920d42c22`, `69f723f110`, `9fa8ce76a7`, `1286d34bdb` | mesures de la lane ; rejeu 5 : fiche au toucher TIENT aux deux tailles, coins TIENNENT, cadrage et zoom EN PARTIE |

Contrôles à la tête `1286d34bdb` : outil de toit + pavage + parcours 2 998 verts (avant les cinq derniers commits, qui ne
touchent que `frontend`) ; `frontend` calepinage 4 204 verts, eslint propre, `e2eHooks` 3/3, budgets 136/136,
construction dans le budget de poids ; serveur sur la vraie base : 12 modules proches des changements, 169 + 94
verts ; flake8 propre ; `VERSION_RENDU` 4, empreinte `21cff4ebba…` inchangée ; `check_forme_code` et
`check_test_placement` OK ; `check_duplicats_litteraux.py` toujours rouge sur le bloc venu de la base.

Rejeux à l'écran 4 et 5 (Playwright, pile locale bâtie de la branche, 1440 × 900, 390 × 844, 844 × 390) — TIENNENT :
« Annuler » après « Retirer un panneau » (22 → 21 → 22) et après « Est-Ouest » / « Paysage » / « Pleine rive » ;
cartes sous « Garder » ; deux pans (15 au sud après rechargement, cause dite au nord) ; comparatif sans facture
« — » ; pose libre après « Effacer », « + » ; relevés 0,25 et 6,25 ; bulle de refus lisible ; avis sous les champs ;
phrase d'ombre accordée ; plan de pose en PDF (obstacle nommé et coté) ; page stable en Expert à 390 × 844 ; champ et
refus lisibles ensemble ; à ne pas casser (30 → 25 panneaux et 18,00 kWc partout, ombres hiver/été, « hors du toit »,
4 réouvertures identiques).

Ne tiennent pas ou en partie, vus au rejeu 5 :
- MARGES (lane en cours) : retaper un retrait à 0,5 après 0,6 fait repasser la marge à « Pleine rive » (30 panneaux
  au bord) et l'écran dit à la fois « aucun retrait n'est appliqué » et « Retraits appliqués : latéral 0,5 m » ;
  « total rive+acrotère 1,6 m » annoncé quand le plan mesure 1,00 m.
- PLAN DE POSE (lane en cours) : en « Pleine rive », « Distances mesurées en plan » imprime Sud 0,00 m et Est 0,00 m
  quand le dessin laisse environ 0,43 m et 0,11 m ; aucun pointillé de dégagement sur le plan ; repères empilés dans
  les coins.
- Téléphone couché 844 × 390 : tiroir ouvert, le toit reste à 46 × 35 px ; replié à l'étape Toit, 178 × 134 mais
  visible à 49 % ; après un obstacle, 30 % visible sous « Surface du toit » ; la boussole et la barre d'outils couvrent
  encore le zoom. Non repris.
- « Vue 2D — plan » ne dessine pas l'obstacle (un trou sans explication) ; taper « Bâtiment 1 » crée un second
  bâtiment vide ; « simulation en attente » coupé au bord du bandeau au téléphone ; la légende « Ensoleillement de
  chaque panneau » a laissé place à un bouton « Soleil » à 390 × 844. Non repris.

Hors de ce sujet (brouillon, `lot69/cloud5-brouillon`), vu deux fois : enregistrer 1 à 3 s après une saisie puis
recharger affiche « modifié depuis une autre session » pour son propre travail et propose l'ancienne pose (30
panneaux pour 24 enregistrés) ; un brouillon proposé est remplacé sans avertir par un plus récent. À vérifier, vu une
fois : étages et acrotère tapés PENDANT « Enregistrement en cours… » perdus sans brouillon proposé.

## Tour 6 (24/12)

| Constat | Commit | Preuve exécutée |
|---|---|---|
| Plan de pose en « Pleine rive » : « Distances mesurées en plan » à 0,00 m alors que le dessin laisse une bande | `8422e14fe3` | cause `planche_pan.py::_portee_jusqu_au_contour` (rive presque parallèle seulement touchée, comptée comme traversée) ; rouge `0.0 != 0.950009`, puis vert |
| Plan de pose : aucun pointillé de dégagement autour de l'obstacle | `d5f8a664fb` | contour pointillé + « dégagement 0,50 m », règle de `traduction._degagement` ; rouge obtenu après coup (annotation neutralisée) |
| Plan de pose : flèche du nord posée sur un module | `798d80fdf0` | rouge puis vert |
| MARGES : retaper un retrait à 0,5 relâchait la marge vers « Pleine rive » ; deux phrases contradictoires | `8e27817cb4` | cause `lib/roofPro2.ts:132` (0,5 tenu pour « non saisi ») ; rouge 'remove' au lieu de 'keep', puis vert |
| MARGES : « total rive+acrotère 1,6 m » quand le bord est à 1,00 m | `ad2ead4c38` | le pavage de l'atelier applique le plus grand des deux (`lib/estimatorBrainV2.ts` ~1074-1105, mesuré) ; la phrase dit ce chiffre, pavage inchangé |
| Bulle « Hauteur non enregistrée » restée ; bulle « obstacle remis » après Effacer/Annuler ; « 0.3 » resté avec un point | `f55555a055`, `65c013cb47`, `206bddd85b` | rouge puis vert chacun |

Rendu : `VERSION_RENDU` 4 ; l'empreinte gelée passe de `21cff4ebba…` à `69562798d0…` (dégagement dessiné, flèche du
nord), refigée dans chaque commit. Contrôles à la tête `206bddd85b` : outil de toit + pavage + parcours 3 002 verts,
`npm run check` sans dépassement ; serveur sur la vraie base 296 verts (planche, plan de pose, dégagements,
traduction), flake8 propre ; `check_forme_code` et `check_test_placement` OK. Rien de ce tour n'est rejoué à l'écran.

Rejeux à l'écran 6 et 7 (Playwright, 1440 × 900, Expert). Le rejeu 6 a montré que le paquet de l'outil servi par
l'ERP local datait d'avant les correctifs de marges (sur ce paquet : 0,5 → 24 panneaux, « total 1,6 m », « 0.3 ») ; le
frontend a été rebâti de la tête, et le rejeu 7 a jugé le vrai paquet (`roof-tool-DTDF5Pel.js`, même empreinte que
`frontend/dist`) — TIENNENT : retrait 0,6 puis 0,5 → « Garder », 15 panneaux (pleine rive 24), jamais les deux phrases
ensemble, rouvert à l'identique ; retrait décroissant 1,5 → 0 : plat 8 × 6 6-8-10-10-10-10, pente 7,3 × 7 6-8-8-8-8-8 ;
« 0.3 » → « 0,3 » ; « toit rétabli » / « toit effacé » ; plan de pose en PDF (rejeu 6, serveur à jour) : distances =
dessin à l'échelle (bande sud 0,43 m en pleine rive ; « Garder » N 0,50, S 0,81, E 2,32, O 0,50), pointillé et
« dégagement 0,50 m », flèche du nord hors modules ; à ne pas casser : cheminée 24 → 20 et 17,28 → 14,40 kWc partout,
phrase d'ombre, « sortirait du toit », 0,6 / 0,8 rouvert à l'identique.

Corrigé après le rejeu 6 : `3b35c60fb7` — la phrase des retraits disait « soit 0,5 m en bout » à côté de « 1 m au
bord » ; le premier chiffre est nommé « extrémité et joint ensemble ». Rouge puis 144 verts ; rejeu 7 : TIENT.

Vus aux rejeux 6 et 7, non corrigés :
- PDF d'une pose est-ouest, page 1 : « versant Est : 10 panneaux, 7,2 kWc · versant Ouest : » coupé au bord de la
  feuille, chiffres de l'ouest absents.
- À la réouverture d'une pose « Garder », « Retraits appliqués » ne revient qu'après une nouvelle saisie.
- À vérifier (mesuré sur une capture) : pente 7,3 × 7, latéral 0, alignement « Gauche » : panneaux à environ 1,3 m du
  bord gauche pour 0,5 m annoncé.
- PDF page 2 : « S », « 0,15 m » et « O » tassés dans le coin ; l'étiquette de la cheminée passe sur le bord d'un module.
- Brouillon (hors sujet, `lot69/cloud5-brouillon`) : faux « modifié depuis une autre session » revu sur 3 dossiers
  sur 5, puis une fois au rejeu 7 ; piste non prouvée : quitter la page moins de 20 s après l'enregistrement (le
  brouillon n'est effacé que 18 à 20 s après).

**À TRANCHER (marges) — l'atelier et le moteur serveur ne posent pas à la même distance quand un retrait latéral ET
un retrait d'acrotère sont saisis.** L'atelier applique le PLUS GRAND des deux (`apps/web/src/lib/estimatorBrainV2.ts`) ;
le moteur serveur applique la SOMME (`backend/django_core/core/calepinage/types.py:442` `laterale_totale_m`, lu par
`surfaces/base.py:118`). L'ancienne phrase de l'écran (« total rive+acrotère ») disait la somme ; `ad2ead4c38` lui fait
dire ce que l'atelier pose réellement. Aucune décision écrite trouvée (`decisions.yml` sans « acrot »). Changer le
pavage de l'atelier modifierait le compte des nouvelles poses ; changer le serveur, celui du moteur serveur.

## Restes

1. **Numéros de modules avec des trous (« 26-43 », « 1, 2, 5…20 » après un retrait) : ARRÊTÉ, décision du
   fondateur nécessaire.** Défaut reproduit (20 modules, n° 3 et 4 retirés : planche, tableur, DXF et plan de
   câblage donnent tous 1, 2, 5…20, cohérents entre eux). Deux lanes se sont arrêtées au même endroit :
   - `docs/audits/decisions.yml` : D-ACAL-315 (22/12, fondateur) dit « sans trou » pour les CHAÎNES seulement ;
     D-ACAL-341 (23/12, prise par l'orchestrateur, à confirmer) dit l'inverse pour les MODULES (repères stables).
   - Garantie réelle en cause : les numéros de modules sont figés en base dans la check-list du chantier
     (`apps/installations/checklist_calepinage.py:69-73`, libellé de `apps/calepinage/selectors_chantier.py:100-122`,
     figé par `apps/installations/services.py:430-438`, D-ACHT-2) et relus par « Ma journée ». Compacter les
     numéros à l'affichage ferait dire « n°10-18 » au plan et « du n°12 au n°20 » à la check-list d'un chantier
     ouvert, sans avertissement : risque de câbler les mauvais modules.
   - Option A : garder les repères stables (aucun code). Option B : « sans trou » à l'affichage, calculé en un
     seul endroit (modèle : `services/numeros_chaines.py`), identifiants internes inchangés, ancienne
     numérotation gardée pour les chantiers ouverts et les plans livrés, `VERSION_RENDU` à trancher, import CSV
     d'affectation (`services/import_affectation.py`) à traduire, tests à réécrire (`numerotation.test.ts`,
     `test_acal_numeros_stables_livrables.py:38`, `test_calx83_numerotation.py:159`). Rien n'est construit.
2. Dernière rangée du toit plat et annonce ≠ pose : CORRIGÉS au tour 2 (`e5f4c5e831` l'annonce de chaque
   carte lit le pavage réel, module `roofPro11/poseAnnoncee.ts`, 60 cas de toits en L posaient moins
   qu'annoncé sur 288, 0 après ; `3340aafb6d` la dernière rangée est posée quand sa profondeur tient ;
   `abea221d7e` deux toits de test déplacés, preuve par les cotes, aucune assertion changée ; `f256631994`
   propriété étendue). Reste un cas (8 × 10,3 m, écart 0,3 m, cible 13 : 9 posés comme annoncé, 10 tiendraient) :
   `lib/estimatorBrainV7.ts` et V6 ignorent les écarts saisis entre panneaux et rangées.
3. **Coupures de pavage : défaut confirmé, non corrigé, décision nécessaire.** Avec des coupures, réduire le
   retrait latéral fait perdre des panneaux dans 170 cas sur 200 (exemple 12 × 9 m, 2 coupures, paysage :
   12 à 0,5 m, 8 à 0,4 m). L'origine « bord gauche + retrait latéral » est écrite dans le contrat
   (`roof_layout_v2.schema.json`, ACAL586) et appliquée par le serveur (`core/calepinage/ilots.py::zones_coupures`) :
   la changer dans l'atelier seul le ferait diverger du serveur. Il faut changer ensemble le schéma,
   `ilots.py`, `coupuresPavage.ts` et le passage de la coupure au pavage. Aucun test ne garde ce défaut.
4. Dégagement propre d'un obstacle : le serveur le lit depuis `254d3f9823` (0 à 5 m). Au-delà de 5 m (gabarit
   de société), l'atelier garde la valeur et le serveur revient à la règle du type ; l'atelier n'applique pas les
   planchers de provenance du serveur. L'écart de compte moteur levé n'a pas été remesuré après correctif.
5. Borne du champ « Dégagement » : 0 à 5 m, choisie faute de borne dans le code, à confirmer.
6. Rotation d'obstacle : chantier à part (types et schéma, géométrie, traduction serveur, 3D, ombre, plan).
7. Plan de pose : ronds et polygones dessinés à leur vraie forme (`0d542926bd`), libellés décalés quand ils
   recouvriraient un voisin ou un module (`b04ed80c0b`) ; s'il n'y a aucune place libre le libellé reste
   dessous. Positions lues dans le SVG, aucun PDF regardé à l'œil.
8. `releve_obstacles.py` et `corpsReleve.js` : liste fermée VOULUE des types du relevé de terrain (contrat
   `calepinage_releve.json`), rien n'y passe depuis l'atelier ; non étendue aux deux types neufs.
9. O106-6 : un trou connu (pavage vide et `kwc` absent du document : rien n'est complété ni dit) ;
   retraits ne laissant aucune place : le total du site s'affiche vide ; `appliquerSection('environment')`
   re-pave encore (aucun appelant trouvé dans `frontend`) ; la tenue ne vaut que dans l'ERP.
10. `apps/web/tests/obstacleCommitClampW81.test.ts` : son cas passe de « borné » à « refusé » (voulu).

## Incidents

- Des tests existants tentent de joindre le service d'ensoleillement (`re.jrc.ec.europa.eu`) : le proxy de
  la session a refusé chaque tentative, rien n'est passé. Les lancements suivants ont été faits toute
  sortie réseau coupée. Le test fautif n'a pas été identifié.
- La première construction de la base de test s'était arrêtée avant la fin : les premiers lancements
  serveur n'avaient joué que des tests sans base. Ils ont été rejoués sur la base complète (chiffres ci-dessus).
