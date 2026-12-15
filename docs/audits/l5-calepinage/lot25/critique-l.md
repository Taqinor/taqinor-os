# Critique L — lot 25 (lecture seule, 15/12/2026)
Base : `origin/dev-lot25` (elle a AVANCÉ pendant la critique : 3a9dea7de → 15df375c1, qui plie déjà `lot25/schema-chaines`
(bb9b689f7) et `lot25/clavier-carte` (15df375c1)). Tests rejoués sur un `git archive` de `origin/lot25/entete-devis` dans le
scratchpad (vitest, node_modules de `C:\dev\taqinor-nm-lot24`, jonction retirée par `cmd /c rmdir`). Aucun autre test joué.

## Pli sur origin/dev-lot25 (`git merge-tree --write-tree`)
- entete-devis, resultats-ecran, une-version-de-pose, forme-toit, groupe-a3 : pli propre (sur 15df375c1).
- clavier-carte, schema-chaines : déjà dans dev-lot25 (`merge-base --is-ancestor`).
- Sur l'ANCIENNE base 3a9dea7de, schema-chaines était en conflit : `CONFLICT (modify/delete) EtapeElectrique.carteOnduleur.test.jsx`
  (supprimé par a68de2f14) ; levé depuis par 974076d7a (annulation de a68de2f14).
- Empilement des 7 branches dans l'ordre une-version-de-pose, resultats-ecran, entete-devis, forme-toit, clavier-carte,
  groupe-a3, schema-chaines (`commit-tree` sans réf.) : aucun conflit textuel. Mais il y a un conflit de SENS, voir L1.

## Constats bloquants (justesse / texte de la tâche)
L1. entete-devis a01c5a7bb (ACAL2079) — RÉGRESSION : la suite est rouge, et elle le reste une fois pliée avec groupe-a3.
  `projet.js::sousTitrePose` ne rend plus la pose vivante : c'est voulu. Mais trois tests de `EtapePanneaux.test.jsx` disent
  encore l'inverse, et le commit l'avoue (« à reprendre par la voie qui possède ce fichier »).
  Commande : `vitest run src/features/calepinage/atelier/coque/etapes/EtapePanneaux.test.jsx -t "en-tête de pose"` →
  `Tests 3 failed | 1 passed`.
  - × « sousTitrePose : la pose vivante prime… » : Expected "5 panneaux · 3,60 kWc · 1 onduleur 5 kW", Received
    "16 panneaux · 11,36 kWc · 1 onduleur 5 kW · non enregistré : 5 panneaux".
  - × « R70 — l'en-tête d'un lead de pompage… ».
  - × « T4-U4-016 / T4-U4-024 — pan 12 + sol 28 + ombrière 16 = 56 panneaux · 39,76 kWc » : Received
    "54 panneaux · 38,34 kWc · non enregis…".
  Le texte de la tâche ne laissait pas de test rouge derrière (« Assertions existantes : BarreProjet.test.jsx reste vert »).
  La branche ne peut pas être pliée seule : ces assertions doivent être réécrites dans la même livraison.
L2. entete-devis a01c5a7bb (ACAL2079) — PROMESSE DE TEXTE FAUSSE possible : « non enregistré » est décidé par un écart de
  COMPTE, pas par l'état « modifiée ».
  `CoqueAtelier.jsx:360` : `poseVivante = poseLue && (poseLue.panneaux > 0 || enregistrement?.modifiee === true)`. La pose
  vivante passe donc même quand la scène est ENREGISTRÉE. `sousTitrePose` ajoute alors « · non enregistré : N panneaux » dès
  que `N ≠ pose.total_modules`. Cela arrive dans deux cas :
  - juste après un enregistrement, tant que `useResultatServi` n'a pas relu ;
  - quand le résultat servi ne compte pas toute la pose. Le test T4-U4-016 ci-dessus en donne la preuve : 56 au constructeur,
    54 servis, aucune modification.
  Dans ces deux cas, l'en-tête dit « non enregistré » d'une pose qui est enregistrée. À faire : ne montrer le brouillon que si
  `enregistrement?.modifiee === true`, et le tester.
L3. resultats-ecran 27d99e036 (ACAL2075) — NON-FAIT au sens du texte. La tâche demande trois choses :
  - allonger le délai de la lecture d'ouverture d'Expert et nommer la route (`simulation.js::LECTURE_LENTE`) ;
  - un test « lecture d'ouverture qui attend le délai lent » ;
  - qu'à l'ouverture d'Expert, aucun toast « La connexion a expiré » ne paraisse plus.
  Le commit fait autre chose : il fusionne trois GET `resultat/` en un seul. Or `calepinageApi.js:177`
  `resultat: … { silencieuxExpiration: true, timeout: 60000 }` porte déjà ce délai et ne lève déjà aucun toast (`axios.js:216`,
  depuis 14be1aaa3, 22/11). Le toast vient donc d'une AUTRE lecture, et celle-ci n'est ni trouvée ni corrigée.
  `simulation.js` n'est pas touché, aucune route n'est nommée.
  De plus, `PanneauEconomie.jsx:323`, `PanneauBatterie.jsx:601` et `AffectationChaines.jsx:274` lisent encore `resultat/` en
  direct. « Une requête pour tout l'Expert » n'est donc vrai que pour les trois composants du test `lectureUnique.test.jsx`.
L4. clavier-carte 63890ddd9 (déjà dans dev-lot25) — GESTE PERDU et PROMESSE FAUSSE sur un hôte ERP qui passe `onApiReady`
  sans monter `RaccourcisAtelier`.
  Le prédicat est armé dès que `typeof opts.onApiReady === 'function'` (`roof-tool-pro11.ts:1562`). Or `RaccourcisAtelier` n'est
  monté QUE par `AtelierPanneaux.jsx:366`, et `AtelierPanneaux` n'est monté QUE par `AtelierCoque`
  (`ToitureDesign.jsx:1502`, `if (estCalepinage)`). Le mode LEAD de `ToitureDesign` (`useAtelierBoot.js:397`, onApiReady avec
  `hydrate: { lead }`, golden `toitureDesign.lead.boot.json`) monte `BuilderDom`, `InspecteurBuilder` et `OutilsVue`, sans
  RaccourcisAtelier.
  Sur cet hôte, en outil obstacle ou zone :
  - un obstacle est sélectionné : le plan décline (`null`) et personne ne supprime. Suppr ne fait rien, en silence ; avant,
    l'écran disait au moins « pas disponible » ;
  - rien n'est sélectionné : l'écran dit « cliquez d'abord sur l'obstacle à retirer ». L'utilisateur le fait, et Suppr ne fait
    toujours rien.
  Même trou en mode calepinage tant que `contexte` est nul (`atelierPanneaux={contexte && …}`, ToitureDesign.jsx:1564).
  À faire : armer le prédicat sur la présence réelle de l'écran (ex. un drapeau posé par `RaccourcisAtelier` au montage, ou une
  option explicite de l'hôte), pas sur `onApiReady`.
  Test : MUTANT. Si l'on remet `gestesObstacle(obstaclesUi)` dans `roof-tool-pro11.ts:1565`, les tests C1 restent verts : ils
  fabriquent eux-mêmes `ecranSupprime` (`clavierEcran.test.ts:328`). Le câblage de production n'est pas testé. (Raisonné, non
  exécuté.)

## Verdicts par commit
- 92105a6a2 ACAL2078 : ok sur le chemin principal (le test échoue sans le correctif : avant, aucun `genererDevis` n'était
  appelé). Partiel sur le test du double clic. MUTANT EXÉCUTÉ : `if (lancementDevis.current.minuterie) return` retiré de
  `CoqueAtelier.jsx` → `vitest run src/pages/ventes/ToitureDesign.calepinage.test.jsx -t ACAL2078` = `1 passed`. Le second
  clic du test tombe sur un bouton déjà `disabled`, si bien que « deux clics pendant l'attente » n'est pas vérifié. Je n'ai
  pas trouvé de double génération réelle : le vrai bouton se désactive entre deux tâches, ce qui est probable mais non prouvé.
- a01c5a7bb ACAL2079 : régression (L1) + partiel (L2). Le cœur, « l'enregistré n'est jamais remplacé par le brouillon », est
  juste et testé dans BarreProjet.test.jsx.
- 27f6ac378 ACAL2076 : ok. `order:-1` agit, car le parent `.cal-panneau-etape-corps` est `display:flex; flex-direction:column`
  (50-coque-atelier.css:476-484). Écart au texte : l'emplacement visé était CoqueAtelier.jsx et le test lit la CSS dans jsdom.
- 23fac3c73 ACAL2077 : ok côté CSS. Écart au texte : la tâche demandait la mesure dans `calepinage-mesures-ecran.spec.js`
  (Playwright) ; le test lit les valeurs CSS calculées par jsdom, avec le bloc `@container` aplati à la main. La tenue
  réelle en 1440 × 900 n'est pas prouvée. NON VÉRIFIÉ.
- 44d3d1142 (A2, publierResultat versionné) : ok. Le test tue le mutant « lecture directe + publierResultat sur data » : 11111
  serait publié et 22222 jamais relu (raisonné). Fuite entre calepinages : non, car la clé `${id}|${version}` et le filtre
  `ecouterResultat` portent l'id. 401 / échec : la promesse partagée rejette pour tous, `finally` la retire, `refetch` relit.
  Réponse tardive : écartée par la version.
- 27d99e036 ACAL2075 : non-fait (L3). La fusion des trois lectures est juste en elle-même.
- 80841828e (A1, kwcFrais = pose.kwc ?? total.kwc) : ok. Il s'aligne sur `sources.js::productionPubliee` et le test couvre
  le cas « non raccordés ».
- 314b42cbd (B2, freeGeomFrom = anneauObstacle + degagementObstacle) : ok. Sans forme ni dégagement propre, on retombe sur
  `obstacleRing` et `clearanceForType` (types.ts:617, 631) : la page publique ne change pas. Les autres appelants
  (alignementRangees.ts:289-323, layoutEditor.ts:597, pose libre) suivent la même règle que le pavage, ce qui est voulu.
- 63890ddd9 (C1) : régression sur l'hôte lead (L4). Ok sur l'hôte calepinage : le plan écoute `document`, l'écran `window`,
  donc le plan lit la sélection AVANT la suppression.
- 5fb6e25a4 (D6, ligneCalculSansModele nomme la référence) : ok. `reference` = `onduleur.designation` (chaines.py:1574).
  NON VÉRIFIÉ : qu'un onduleur pris au moteur (provenance `moteur`) remplisse bien `entree.materiel.onduleur` ; sinon la phrase
  « n'est plus désigné » serait fausse pour un modèle jamais désigné.
- 910e71edf ACAL1917 : ok. La part n'est dite que si la conception a CE kWc (`couvertureServie`) ; « Couvrir la facture »
  garde déjà sa part servie (ACAL1613, EtapePanneaux.jsx:345).
Compte : ok 8 · partiel 1 (ACAL2078, test) · non-fait 1 (ACAL2075) · régression 2 (ACAL2079, C1) · faux 0.

## Non couvert
- Commits hors liste (3835828b0, b5696a967, e97cdb218, fc93157df, 2344e4c94, 68d2d36ff, 1de6b36c4, ac4f2c4e1) ; eslint ; vitest hors entete-devis ; preuve en direct.

## FACULTATIF
- ACAL2078 : passé 3 s (30 × 100 ms) sans que le vrai bouton soit actif, le clic devient un simple focus. Si le contexte
  met plus longtemps à se lire, le geste est perdu sans un mot.
- ACAL2076 : l'ordre visuel (`order:-1`) diffère de l'ordre du DOM et de la tabulation (WCAG 2.4.3).
- `isolerLesLectures` : ids 1 à 12 seulement ; Suppr en obstacle sous une boîte de dialogue : l'écran se tait, le plan décline.

A REPRENDRE:
- entete-devis : 1. `EtapePanneaux.test.jsx:1734-1763` (3 tests rouges, L1) : réécrire selon ACAL2079, dans la même livraison
  ou avant le pli. 2. `CoqueAtelier.jsx:360` : ne passer la pose vivante que si `enregistrement.modifiee === true` et le
  tester (L2). 3. `ToitureDesign.calepinage.test.jsx` (ACAL2078) : deux clics avant que le bouton soit prêt, puis attendre
  `genererDevis` × 1 (le mutant survit aujourd'hui).
- resultats-ecran : 1. ACAL2075 non fait : trouver la lecture qui lève le toast à l'ouverture d'Expert
  (`simulation.js::LECTURE_LENTE`), la passer en lecture lente avec la route nommée, test du délai (L3). Le reste : AUCUN.
- une-version-de-pose : AUCUN
- forme-toit : AUCUN
- clavier-carte (déjà dans dev-lot25) : 1. `roof-tool-pro11.ts:1562` : armer `ecranSupprimeAuClavier` sur la présence réelle
  de `RaccourcisAtelier`, pas sur `onApiReady` (hôte lead, L4). 2. Tester le câblage de production, pas un prédicat refait
  dans le test.
- schema-chaines (déjà dans dev-lot25) : AUCUN
- groupe-a3 : AUCUN (mais son `EtapePanneaux.test.jsx` devient rouge une fois plié avec entete-devis, voir L1)
