# Critique en lecture seule : plis d'écran du lot 22 (SHA figé c1ac88ed8)

Méthode : `git show <sha>` et `git show c1ac88ed8:<chemin>`, aucun fichier produit modifié. Tests ciblés lancés depuis
`agent-a44f1d839f81ff327` après avoir vérifié que les fichiers testés y sont identiques à c1ac88ed8 (même hash d'objet) :
`shadingUi.test.ts -t "Effacer les ombres"` : 2 passed ; `AffectationChaines.test.jsx -t "lot 22"` : 7 passed ;
`node e2eHooks.test.mjs` : 3 pass. Le build web inspecté est `agent-a44f1d839f81ff327/apps/web/dist`, produit à 11:18
avec le correctif (son nom de chunk `maplibre-gl.BgFZFM-j.js` est celui que cite le commit).

## Pli ci-ecrans

### eaa79669c : sans réserve
1. Le correctif est dans la configuration de build : `apps/web/astro.config.mjs:137-147` ajoute un groupe `codeSplitting`
   `maplibre-gl`. Aucun import n'est passé en dynamique et le test n'est pas touché (`tunnelCarte.test.ts:247-259`
   inchangé). C'est légitime : le nom du chunk dépendait du hasard des regroupements Rolldown (cause : `prefill.ts` importe `roofToolShared`).
2. Le chargement ne change pas de nature. `dist/client/index.html` ne référence que V2Enhance, InstantEstimator,
   VideoChantier, Layout et HeroVideoScript, et aucun de ces modules n'importe le chunk MapLibre (grep des `from"./…"`).
   Le chunk MapLibre n'est tiré que par les scripts des outils (`roof-tool*`, `captureBoot`, `viewerFullBoot`,
   `freeMode`). Les pages `mon-toit` et `toiture*` le reçoivent par `__vite__mapDeps`, donc par un import dynamique
   (à la demande). Aucune page HTML ne le précharge. `roofToolShared.B1PQV8L3.js` (4,8 ko) ne contient plus MapLibre.

### b9a1cf43b : sans réserve
1. `shadingUi.ts::reset` (l. 1524-1538) recalcule les facteurs, puis appelle `renderList`, qui refait la note « −x % »
   (l. 1442-1458). Il remet aussi `cleAccesPublie` à zéro puis appelle `refreshHeatmap`, qui refait la courbe « direct
   perdu », l'accès solaire, la lecture par module et la teinte si elle est active. Le bouton relance la teinte après
   `recalcDisplays` (l. 1545).
2. « Obstacle ajouté » n'est retiré que si le statut l'affiche encore (l. 1536). L'autre appelant de `reset`
   (`roof-tool-pro11.ts:2568`, « Effacer » global) pose sa consigne avant d'appeler `reset`. Cette consigne ne vaut pas
   le message d'obstacle, donc elle reste affichée.
3. Le jumeau ERP utilise le même module (`BuilderToit.jsx:178` porte le même `#rp9-shade-clear`) et le même
   `#rp9-status` (`BuilderPose.jsx:236`). Le correctif le couvre donc aussi.
4. Le test exerce le vrai DOM : les textes « non renseigné » et le statut sont vérifiés avant et après le clic.

### 1ee376b05 : sans réserve
1. `AffectationChaines.jsx:229` : la rangée est en `flex-wrap min-w-0` et les boutons ont `whitespace-normal h-auto
   max-w-full`. Il n'y a pas de jumeau dans `apps/web` (grep « Teinter par »).
2. Le test lit les classes du DOM rendu, après le `twMerge` de `Button`. C'est le seul moyen sous jsdom. Rien n'y mesure
   le débordement réel (facultatif).

### 3b358939a : sans réserve
1. L'attente est alignée sur cb2d70d30 (`PretAEnvoyer.helpers.js::ETAPE_DU_CODE` : `ombrage_chiffre` passe à
   `resultats`, comme le serveur). `ombrage_chiffre` figure bien dans la fixture (`CODES`). Le test n'est pas affaibli :
   l'égalité reste stricte.

## Pli golden-ordre

### d98df27b5 : sans réserve
1. Ce n'est pas un `serializeLayout` de plus : le journal du mode devis en compte toujours trois. Seule la place de
   `setReferenceContourVisible` change (`toitureDesign.devis.boot.json:129-141`).
2. Aucun effet pour l'utilisateur :
   - Le builder démarre avec `referenceContourVisible = true` (`roof-tool-pro11.ts:1681`, couches posées à
     `'visible'` l. 1747/1754). L'appel `(true)` du boot (`ToitureDesign.jsx:563-565`, effet sur `builderReady`) ne fait
     que confirmer l'état : le contour ne s'affiche pas plus tard.
   - `serializeLayout` ne lit pas cette visibilité : grep de `referenceContourVisible`, aucune occurrence dans la
     sérialisation.
   - En mode devis, `estCalepinage` est faux (`ToitureDesign.jsx:147`), donc aucun brouillon ne part
     (`ToitureDesign.jsx:478`). Les autres lectures au boot (`hacherScene` l. 375-382, `usePoseVivante`) sont locales,
     sans écriture au serveur. Seul « Enregistrer » sérialise avec `engagerNumeros`.

## Pli restes-e

### 61649b302 : sans réserve
1. La provenance et les versions sont dites en mots, avec les mêmes mots que `services/rapport/site.py:73-74`. Les deux
   seuls codes servis sont ceux de `selectors.py:1166-1167`, et un code inconnu donne une phrase générique.
2. Il reste une clé brute, hors du périmètre du commit : `FicheCalepinage.jsx:857` (`libellesChamps[cle] ?? cle`). Un
   champ personnalisé sans définition active montre son code. C'est un choix documenté (ACAL406, l. 188-189), donc pas
   un défaut de ce commit. Le hachage `layout_hash` (l. 768-771) est montré exprès, comme empreinte.

### f9b0abd51 : sans réserve (une vérification manque)
1. Le bureau est inchangé. Au-delà de `sm:`, l'en-tête garde `flex-row items-end justify-between gap-8 px-7 pt-3.5`,
   soit les classes d'avant (`DemarrageRapide.jsx:329`), et les boutons ne gagnent que des classes `max-sm:`.
2. Le fil d'Ariane de `DemarrageRapidePage.jsx` n'a pas été touché : `nav` sans `flex-wrap`, `h-14`, `mx-4`. Une
   estimation (texte 14 px, environ 7 px par caractère) donne environ 308 px de largeur minimale pour environ 319 px
   disponibles à 375 px. Le fil ne déborderait pas, mais « Démarrage rapide » passerait sur deux lignes. Ce n'est pas
   vérifié dans un navigateur : le soupçon de la lane n'est ni confirmé ni levé.
3. Le test ne contrôle que la présence de classes (jsdom).

### 15fb8c839 : sans réserve
1. La fixture reprend le modèle servi (`thermique.py:115-116`, sans « (D-ACAL-84) ») et les mots de `MOTS_POSE`
   (« champ au sol sur châssis », « Pose libre », que `test_calx163_etape_thermique.py:336` attend aussi). L'assertion
   n'a pas changé.

### cdbb79b61 : sans réserve (dépassé depuis)
1. Le texte était juste à son SHA : il est égal à `batterie.py::MOTIF_SANS_DECLARATION` à cdbb79b61. Depuis,
   eec8df8ce a séparé le constat de la consigne, et l'exemple vaut à c1ac88ed8 le constat seul
   (`calepinage_simulation.json:1482`). Cela correspond à la constante d'aujourd'hui.

## Pli integration-front

### f2f3dd630 : à reprendre (documentation seulement)
1. Les dix repères existent tous dans un composant à c1ac88ed8 : `EtapeToit.jsx:90`, `EtapeToit.jsx:183`,
   `PoseReelle.jsx:219`, `BoutonDevis.jsx:812`, `BoutonDevis.jsx:908`, `CarteDevisCree.jsx:19`,
   `GroupesPretAEnvoyer.jsx:82`, `EtapeElectrique.jsx:359`, `BandeauProvenanceProduction.jsx:102`,
   `ResultatIncomplet.jsx:272` et `ResultatIncomplet.jsx:127`.
2. La ligne `cal-sur-non-raccordes` de `E2E_HOOKS.md:1160` est fausse sur deux points :
   - Le nombre n'est pas servi : il est compté à l'écran sur la table servie (`ResultatIncomplet.jsx:77-82`
     `panneauxHorsChaine`, jumeau de `chaines.py:1608`).
   - Le repère n'est pas propre au « résultat incomplet » : `CeQuiEstSur` est aussi monté par
     `ResultatAvantSimulation.jsx:85`.
3. Facultatif : la ligne `cal-compte-reessayer` ne cite que « Prêt à envoyer ? », alors que le bouton est aussi dans le
   rail (`RailGuide.jsx:68`). La ligne `cal-devis-etat` dit « jamais calculé » alors que le repli ancien compte
   `manquantes.length` (`BoutonDevis.jsx:96`). Les autres lignes sont vraies.

A REPRENDRE: f2f3dd630
