# Lot 26 — zone outil-toit (calepinage L5)

Session cloud, 15/12/2026. Branche `cloud/lot26-outil-toit`, partie de `origin/lot25/pli-2` (7a54110870). Aucune PR, aucune fusion, aucune coche, aucun golden, `contract_samples` ni liste d'exceptions modifié. Rien n'a été vu à l'écran : cette session n'a ni navigateur piloté ni pile ERP.

## En bref

Les neuf tâches étaient déjà corrigées dans le code de la base, à une exception près trouvée par le relecteur : ACAL2072. Le travail a donc été d'écrire les tests manquants (six commits de test), puis de corriger ACAL2072.

| Tâche | État du code | Ce qui est ajouté | Commit | Verdict du relecteur neuf |
|---|---|---|---|---|
| ACAL2068 | Déjà fait (plafond de zoom à 24, carte et fermeture) | Cas à 30° et 34° N dans `cadrageToit.test.ts` | 5540fa733d | TENU ET PROUVÉ. Le plafond de la carte elle-même n'est prouvé que par une lecture du source. |
| ACAL1966 | Déjà fait | Deux tests dans `motifPanVide.test.ts` : les deux appelants de production disent les retraits d'arête et la largeur réelle du pan (la clause manquante du 15/12) | 94e472d627 | TENU ET PROUVÉ |
| ACAL1719 | Déjà fait (flèche foncée à liseré, « + » et « − », légende à 9 pt). Le blocage noté au plan ne tient plus : ACAL1712 est faite. | Test côté plan de pose dans `test_cal211_plan_pose.py` | fdac7bfb11 | TENU ET PROUVÉ sur le SVG. Le PDF imprimé n'est pas vu. |
| ACAL2069 | Déjà fait (correctif de `lot24/ombre-toit` présent) | Test « la 3D garde ses ombres » dans `scene3d.test.ts` | 68fbe3b6cc | TENU, PREUVE FAIBLE : le test lit des drapeaux d'ombre, pas le rendu. Risque D2 ci-dessous. |
| ACAL1907 | Déjà fait pour (a), (b), (c) | Deux tests dans `themeAtelier.test.mjs` | 139642af51 | TENU, PREUVE FAIBLE : lecture de règles de style. Point (d) « barre sombre » : cause non trouvée. |
| ACAL1982 | Déjà fait | Rien (tests existants) | — | TENU, PREUVE FAIBLE : boîtes simulées et règles de style. |
| ACAL1813 | Déjà fait | Rien (tests existants) | — | TENU, PREUVE FAIBLE : lecture de règles de style ; le cas e2e existe, non joué. |
| ACAL1815 | Déjà fait | Rien (tests existants) | — | TENU, PREUVE FAIBLE : lecture de classes ; la règle de la pastille « Caler le fond » n'a aucun test. |
| ACAL2072 | DÉFAUT trouvé par le relecteur | Test de caractérisation (43ab95180c), puis correctif | 43ab95180c (test), 910a22588a (correctif) | Voir « ACAL2072 » ci-dessous. |

Passage sur la branche : outil de toit 62 fichiers, 2 102 tests verts (tête 910a22588a) ; `themeAtelier.test.mjs` et `langageVisuel.test.mjs` 43 verts ; `test_cal211_plan_pose` et `test_calx310_plan_cablage` 120 verts (lancés par la lane et par le relecteur) ; `tsc` : aucune erreur dans `alignementRangees.ts`. Seul fichier de produit modifié : `apps/web/src/scripts/roofPro11/alignementRangees.ts`.

Mutants : chaque lane a vu ses mutants rouges ; le relecteur en a rejoué au moins un par tâche, tous rouges (lignes d'échec dans son tableau, plus bas). Le mutant de la fiche ACAL2069 (« réactiver l'ombre reçue ») ne convient pas : la dalle doit rester receveuse pour les ombres 3D ; le bon mutant est « le bâtiment projette de nouveau ».

## ACAL2072

La lane n'avait pas reproduit le constat et avait conclu « déjà fait ». Le relecteur a trouvé le cas : en « Pleine rive », un obstacle logé entre deux blocs de modules d'une même rangée (trou plus étroit qu'un module). Centre et Droite répondaient « Rangées déjà alignées : rien n'a bougé », alors que c'est l'obstacle qui retient la rangée.

- Cause : `alignementRangees.ts::alignerRangees` calculait la cible sur la course du tronçon entier (quelques millimètres) et ne déclarait aucune rangée retenue.
- Correctif (910a22588a) : si la place libre au-delà du module de bout dépasse la course du tronçon de plus de 5 mm, la rangée est déclarée retenue. La note dit : « rangée N : ne peut pas atteindre sa place — obstacle entre ses modules » (ou « contour »). Les positions sont calculées comme avant.
- Test : `alignementRangees.test.ts`, par `monterAlignementRangees` (le chemin de l'écran), sur le cas exact. Rouge avant : `centre: expected 'Rangées déjà alignées (Centre) : rien…' not to contain 'déjà alignées'`. Vert après.
- Second relecteur neuf, sur ce commit : CORRECT AVEC RÉSERVES. Mutant qui ne casse que Droite : rouge. Aucune fausse alerte sur les cas joués (rangée déjà centrée, pleine largeur, obstacle au bout, contour, trapèze, deux rangées dont une retenue). Sur 846 cas tirés au hasard et 13 construits, les poses sont identiques à celles du commit parent dans les trois modes.
- Réserves : (1) aucun test ne protège contre une fausse alerte — retirer la comparaison « à 5 mm près » laisse les 30 tests verts ; il manque le test « rangée centrée avec un obstacle entre ses blocs, Centre ⇒ déjà alignées ». (2) « sa place » ne dit pas laquelle (centrée ou à droite). (3) Non joués : pan tourné, modules inclinés, pose issue d'un vrai pavage, relecture du document.

## Risque signalé, non traité

D2 — ACAL2069 : la jupe d'un pan incliné et celle de la zone nue (`scene3d.ts`, vers les lignes 1964-2007 et 2326-2330) projettent une ombre jusqu'au bord du plateau, sans l'écart de 10 cm donné aux murs. C'est la même famille que la bande sombre d'origine. Rien n'est prouvé : à regarder à l'écran sur un pan incliné avant de coder quoi que ce soit.

## À voir à l'écran (rien n'est prouvé en pixels)

- ACAL2069 : calepinages 254 et 671, étape Toit, vue Plan, clair puis sombre : aucune bande sombre sous le trait or ; puis 3D : ombres des murs et d'un obstacle. Regarder aussi un pan incliné (risque D2).
- ACAL2068 : toit de 9 × 7 m à Marrakech, 1440 × 900 : au moins 40 % de la largeur.
- ACAL2072 : Pleine rive, un obstacle entre deux blocs d'une même rangée, puis Centre et Droite.
- ACAL1966 : calepinage 2048 (3 × 1,5 m) à 0,8 m de retrait.
- ACAL1907 : 1974, 1997, 2043 et un calepinage neuf à 1440 × 900, clair et sombre ; mesurer la barre sombre (d).
- ACAL1982 : calepinage 2030, WebKit 390 × 664, étape Panneaux.
- ACAL1813 : WebKit iPhone 13, atelier sans geste, opacité du voile à 3 s, puis un doigt ; même chose dans la vue client.
- ACAL1815 : 390 × 664, `?onglet=horizon&mode=expert`, 10 visées puis « Enregistrer le profil ».
- ACAL1719 : PDF des plans 1936 et 1934, zoom sur une chaîne.

## Rapport du relecteur neuf (avant la correction d'ACAL2072)

Copie relue : wt/l26, branche cloud/lot26-outil-toit, base origin/lot25/pli-2.
Le diff ne touche que 6 fichiers de test (+98/-6) et aucun fichier produit. Le code relu est donc celui de la base.
Chaque mutant a été rétabli avec `git checkout -- <fichier>`. À la fin, `git status --short` est vide.

### Tableau

| tâche | verdict | preuve exécutée | reste |
|---|---|---|---|
| ACAL2072 | **DÉFAUT** | alignementRangees.test.ts : 29/29 verts. Mutant l.350 `if (true)` (on force « déjà alignées ») : le test 43ab95180c est ROUGE (« centre: expected [ Array(13) ] to not deeply equal [ Array(13) ] »). Mutant « retrait toujours lateralM » (la cause R93) : le test 43ab95180c reste VERT, seuls R93 et « Pleine rive 9×1,13 » rougissent. | Un cas réel donne « déjà alignées » à tort (voir D1). À l'écran : Pleine rive, un obstacle entre deux blocs d'une même rangée, puis Centre et Droite. |
| ACAL2068 | TENU ET PROUVÉ | cadrageToit.test.ts : 34/34 verts. Mutant `ZOOM_MAX_CARTE_ATELIER = 22` (vueFermetureToit.ts:16) : 3 rouges (« expected 0.229… ≥ 0.4 », « expected 22 to be 24 »). Mutant `ZOOM_MAX_FERMETURE_ATELIER = 22` : 2 rouges. | Le maxZoom de la carte (roof-tool-pro11.ts:1330) n'est prouvé que par une lecture du source (test l.418-423). Les cas 30° et 34° N ajoutés sont redondants : la boucle rougit déjà sur Tanger. À l'écran : un toit de 9 × 7 m à Marrakech, en 1440 × 900, doit occuper au moins 40 % de la largeur. |
| ACAL2069 | TENU, PREUVE FAIBLE | scene3d.test.ts : 139/139 verts. Mutant `sun.castShadow=false` (l.1600) : 1 rouge (« expected false to be true »). Mutant `building.castShadow=true` (l.1662) : 2 rouges (« expected true to be false »). | Le test lit des drapeaux de mesh, pas le rendu : l'absence de barre sombre ne se juge qu'à l'écran. Le mutant de la fiche (couper l'ombre reçue) contredit « la 3D garde ses ombres » : le bon mutant est celui du bâtiment. Risque de la jupe : voir D2. |
| ACAL1966 | TENU ET PROUVÉ | motifPanVide + optimizer : 160/160 verts. Mutant optimizer.ts:629 (on retire le contour et les retraits) : rouge (« expected '0 posés / 6 à poser — seuls 0 tiennen…' to contain 'les retraits saisis sur 2 arêtes…' »). Mutant `contour = pack.ringENU` : 4 rouges. | Les deux appelants de production passent le contour (optimizer.ts:629 et statutPanVide.ts:21). À l'écran : calepinage 2048 (3 × 1,5 m) avec un retrait de 0,8 m. |
| ACAL1719 | TENU ET PROUVÉ (SVG) | test_cal211_plan_pose + test_calx310_plan_cablage : « Ran 120 … OK ». Mutant légende A4 3.2→2.5 : rouge (« 2.5 not greater than or equal to 3.18 »). Mutant fill `_NOIR`→`_LISERE` (plan_cablage.py:410) : 2 rouges (« ['#ffffff', '#ffffff'] != ['#ffffff', '#111111'] »). Mutant signes inversés (l.401) : rouge (« 244.22 != 194.61 »). | Le PDF imprimé (1936/1934) n'a pas été vu : la lisibilité réelle se juge à l'impression A3 et A4. |
| ACAL1907 | TENU, PREUVE FAIBLE | themeAtelier.test.mjs : 34/34 verts. Mutant 56-coque-responsive.css:45 (on retire `+ var(--cal-alertes-h, 0px)`) : rouge (« not ok 33 - ACAL1907 : la pile de zoom suit le bandeau… »). | Les deux tests ajoutés ne font que lire des règles CSS. Seule la publication de --cal-alertes-h est testée par comportement (EtapeToit.test.jsx, déjà présent en base). Point (d) « barre sombre » : aucune cause trouvée dans le CSS (voir « non vérifié »). À l'écran, en 1440 × 900 : la pile de zoom sous le bandeau d'alertes, la barre sombre, et Expert > Résultats. |
| ACAL1982 | TENU, PREUVE FAIBLE | themeAtelier : mutant statut `max-width calc(100% - 80px)` → `calc(100% - 24px)` (56-coque-responsive.css:345) : rouge (« not ok 32 - ACAL1982… »). EtapeToit.test.jsx -t ACAL1982 : 3/3 verts. Mutant `piecesDuTelephone` muet (cadrageZoneLibre.js:43, `return`) : 2 rouges (« expected { haut: +0, … } to deeply equal { haut: 139, bas: 236, … } »). | Le test de cadrage est bien comportemental, mais avec des boîtes simulées (getBoundingClientRect forcé). Les tests de la pastille et de la légende ne lisent que du CSS. Le non-chevauchement réel ne se juge qu'à l'écran : WebKit 390 × 664, étape Panneaux, calepinage 2030. |
| ACAL1813 | TENU, PREUVE FAIBLE | themeAtelier : mutant roofbuilder.css:157 `opacity: 0`→`1` : rouge (« not ok 31 - ACAL1813…, expected '0', actual '1' »). | Le test ne lit que du CSS. L'e2e calepinage_tactile.spec.js (voile invisible à 3 s, puis visible au glisser) n'a pas été joué. Le jumeau de la vue client hérite de la règle par lecture (VueClient charge ToitureDesign, `rp9-host` en ToitureDesign.jsx:1266/1588), mais ce n'est pas exécuté. À l'écran : WebKit iPhone 13, atelier sans geste, opacité à 3 s, puis un doigt. |
| ACAL1815 | TENU, PREUVE FAIBLE | HorizonPanel.test.jsx : 10/10 verts. Mutant HorizonPanel.jsx:402 sans `flex-col` : rouge (« expect(element).toHaveClass("flex-col") »). EtapeResultats.test.jsx -t ACAL1815 : 2/2 verts. | Le test lit des classes (flex-col, w-full, min-h-11), pas des boîtes. La règle de la pastille « Caler le fond » (roofbuilder.css:656) n'a AUCUN test (grep de `rp9-trace-chips` vide dans les tests) : un mutant sur cette règle resterait vert. L'e2e calepinage-horizon-telephone.spec.js n'a pas été joué. À l'écran : 390 × 664, `?onglet=horizon&mode=expert`, 10 visées puis « Enregistrer le profil ». |

Règles du lot : chaque test ajouté vit dans un module existant. Aucun fichier de test ne dépasse 2 000 lignes (le plus gros est scene3d.test.ts, 1 827 lignes). Aucun golden, contract_samples ou liste d'exceptions n'est modifié. Les ajouts ne contiennent aucun nom de client ni aucun montant.

### Défauts

**D1 — ACAL2072, gravité moyenne : un message trompeur, sans perte de données.**
Le code dit « Rangées déjà alignées : rien n'a bougé » alors que c'est un obstacle qui bloque.

Entrée qui le montre :
- Mode Pleine rive (retrait 0), anneau de 20 m (-10 à 10).
- Un obstacle (type 'other', 0,6 × 0,6 m, dégagement 0,3 m) à l'origine.
- L'obstacle est dans un trou plus étroit qu'un module, entre un bloc de 4 modules et un bloc de 3 modules de la même rangée, avec 2 mm de jeu de chaque côté.
- Il reste 1,398 m de place libre à gauche et 3,398 m à droite.

Résultat, via monterAlignementRangees :
- Centre donne « Rangées déjà alignées (Centre) : rien n'a bougé. »
- Droite donne « Rangées déjà alignées (Droite) : rien n'a bougé. »
- Le déplacement est de 0,0000.
- Seul Justifié dit « rangée 1 : ne peut pas bouger — obstacle ».

Cause : alignementRangees.ts::alignerRangees fait bouger le tronçon d'un bloc, sur une course égale au jeu (1,5 à 3 mm). La fonction renvoie `immobiles=[]`. Ensuite, le sélecteur (l.350-356) voit `memesPositions` (moins de 5 mm) et aucun refus, et il conclut « déjà alignées ».

En plus, le test 43ab95180c ne garde pas la cause d'origine (R93) : le mutant « retrait toujours lateralM » le laisse vert. C'est le test R93, déjà présent, qui la garde.

**D2 — ACAL2069, gravité faible à moyenne : un risque à confirmer à l'écran.**
Deux pièces projettent une ombre jusqu'au bord du plateau, à 0 cm :
- la jupe du pan incliné (scene3d.ts:1964-2007, `castShadow=true`) ;
- la jupe de la zone nue (l.2326-2330).

C'est la même famille que la cause de la barre sombre. poserOmbreDesMurs ne les couvre pas, et aucun test non plus. À vérifier sur un pan incliné : vue Plan, thèmes clair et sombre, puis 3D.

### Non vérifié

- Aucun navigateur, aucune pile ERP, aucun e2e joué (1813, 1815, 1982, 1907) : tout ce qui se mesure en boîtes ou en pixels n'est pas prouvé.
- ACAL1907 (d) « barre sombre » : aucune cause trouvée. J'ai écarté ou relu :
  - la bande d'alertes `.cal-coque-alertes` (50-coque-atelier.css:367-382, padding 4 px plus une bordure). Elle reste candidate si un enfant non `sr-only` se rend vide ;
  - les règles de 12 px de 51-etape-toit.css ;
  - les décalages négatifs.
  Il faut la mesurer au navigateur.
- Les PDF du plan de câblage et du plan de pose (1719) : seul le SVG est testé.
- La vue client (jumeau de 1813) : vérifiée par lecture seulement.

Remarque facultative : le mode « Gauche » répond « c'est déjà le pavage d'origine ». C'est voulu, mais cela peut surprendre.

## Fusion de `origin/dev-lot26` (c95b309f8a)

Fusionnée dans `cloud/lot26-outil-toit`. Un conflit, `apps/web/src/scripts/roofPro11/motifPanVide.test.ts` : les deux côtés sont gardés (deux tests côte à côte, même attendu). Après fusion : outil de toit 62 fichiers, 2 118 tests verts ; `themeAtelier.test.mjs` et `langageVisuel.test.mjs` 43 verts.

## Liste finale, tâche par tâche

- ACAL2072 — corrigée : 910a22588a, test `apps/web/src/scripts/roofPro11/alignementRangees.test.ts` (cas ACAL2072 par `monterAlignementRangees`). Réserve : pas de test contre une fausse alerte.
- ACAL2068 — déjà faite avec test nommé : `apps/web/src/scripts/roofPro11/cadrageToit.test.ts` (boucle « ≥ 40 % », cas 30° et 34° N ajoutés, 5540fa733d).
- ACAL1966 — déjà faite avec test nommé : `apps/web/src/scripts/roofPro11/motifPanVide.test.ts` (`statutSurfaceTropPetite` et note de `motifPanActif`, 94e472d627).
- ACAL1719 — déjà faite avec test nommé : `test_calx310_plan_cablage.py::test_la_fleche_n_a_pas_la_couleur_des_modules_plus_et_moins` et `test_cal211_plan_pose.py::FeuilleDePanTest::test_la_fleche_du_plan_de_pose_est_foncee_et_la_legende_lisible` (fdac7bfb11). PDF non vu.
- ACAL2069 — déjà faite avec test nommé : `apps/web/src/scripts/roofPro11/scene3d.test.ts::ACAL2069 — vue 3D comme vue Plan…` (68fbe3b6cc) et les tests « ombre-murs » existants. Preuve faible (drapeaux d'ombre) : écran dû.
- ACAL1907 — déjà faite avec test nommé pour (a), (b), (c) : `frontend/src/features/calepinage/themeAtelier.test.mjs` (deux cas ACAL1907, 139642af51). Preuve faible (règles de style). Point (d) « barre sombre » : ni cause ni test, écran dû.
- ACAL1982 — déjà faite avec test nommé : `themeAtelier.test.mjs` (deux cas ACAL1982) et `EtapeToit.test.jsx` (cas ACAL1982). Preuve faible : écran dû à 390 × 664.
- ACAL1813 — déjà faite avec test nommé : `themeAtelier.test.mjs` (cas ACAL1813). Preuve faible ; cas e2e présent dans `calepinage_tactile.spec.js`, non joué.
- ACAL1815 — déjà faite avec test nommé : `frontend/src/features/calepinage/HorizonPanel.test.jsx` et `EtapeResultats.test.jsx` (cas ACAL1815). Preuve faible ; la règle de la pastille « Caler le fond » n'a aucun test ; e2e non joué.

Aucune tâche bloquée.

PAQUET FINI
