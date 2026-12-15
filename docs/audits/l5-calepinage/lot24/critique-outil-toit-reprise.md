# Critique de `origin/lot24/outil-toit-reprise` (tête 34cdae898), 15/12/2026

Lecture seule. Méthode : `git fetch -q origin` ; `git show <sha>` pour b9e3d5852, dd32b73fe, dedeaff95 et 34cdae898 ;
`git show origin/lot24/outil-toit-reprise:<fichier>` ; `git archive origin/lot24/outil-toit-reprise apps/web` extrait
dans le scratchpad (avec une jonction vers `frontend/node_modules` et une config vitest minimale sans Astro, car la
config du dépôt charge `astro/config`, absent de ces node_modules). Aucun fichier du produit n'a été modifié.

Exécuté sur la copie :
- `vitest run cadrageToit.test.ts layoutEditor.test.ts shadingUi.test.ts` : **3 fichiers, 204 tests réussis**.
- Trois mutants, joués ensemble puis annulés :
  - M1 : `cadrerALaFermeture` sans `part: PART_FERMETURE_ATELIER`.
  - M2 : la bulle bornée par `zoneVisibleDe` au lieu de `zoneLibreDe`.
  - M3 : `recomputeFactors()` retiré de `shadingUi.ts::reset`.

  Résultat : **4 échecs sur 204**. Pour M1, deux tests ACAL1422 échouent. Pour M2, le test ACAL551 « afficherCauseGlisse
  lit les marges retenues… » échoue. Pour M3, « « Effacer les ombres » recalcule sur les sources restantes : la cheminée
  garde son ombre » échoue. La garde de `reset()` existe donc toujours, même si la reprise d'ACAL1407 a retiré le test
  de 5a91a949c.
- Sonde `zzSonde.test.ts` (scratchpad seulement) : `apiCamera` réel, carte de 1440 × 900, toit de 9 × 7 m à 33,59° N.
  Voir le tableau d'ACAL1422.

## Bloquant

### 1. ACAL1422 (b9e3d5852) : **partiel**. Le seuil n'est atteint que dans le test, parce que le test lit `bas: 0`

**Texte de la tâche, clause par clause** (`PLAN_AUDIT_CALEPINAGE.md` l.1646) :
- « reste en Plan » : **ok**. `cadrerToit` garde la pente : `cadrageToit.ts::cadrerToit` ne pose que centre et zoom.
- « remplit la carte (≥ 40 % de sa largeur) » : **non atteint dans la mise en page réelle de l'étape Toit**. Voir plus bas.
- « le geste est le même par double-clic ou par le bouton » : **ok**. Le double-clic, le double-tap et « Terminer le
  tracé » mènent tous à `close()`. Ensuite `close()` appelle `go3DView()` (`roof-tool-pro11.ts:2454`), qui appelle
  `camera?.cadrerALaFermeture()` (`:2467`).
- « Toit créé : 12,4 × 8,6 m » : **déjà présent**. Il a été livré au lot 23 (`toitParCotes.ts:99`, `snap.test.ts:603`).

**Les deux entrées, et si les marges y arrivent :**
1. Le chemin réel (ERP) :
   - L'hôte mesure les pièces dans le DOM : `cadrageZoneLibre.js::margesCouvertes`. Il cadre par
     `cadrerDansZoneLibre` → `builder.cadrerToit({ zoomMax: 22, basPx, margesPx })`. Les appelants sont
     `CoqueAtelier.jsx:101` (minuteries de 0, 1 500, 4 000 et 8 000 ms à l'entrée de l'étape) et `useAtelierVues.js:76`
     (plein écran).
   - `apiCamera.cadrerToit` retient `dernier` (`cadrageToit.ts:166-169`).
   - À la fermeture, `go3DView` appelle `cadrerALaFermeture` (`roof-tool-pro11.ts:2467`), qui reprend
     `{ zoomMax: 22, ...dernier, part: 0.72 }` (`cadrageToit.ts:174`).
   - **Les marges arrivent.** `trace()` vaut `drawing` (`roof-tool-pro11.ts:4302`). Ce drapeau sert au tracé
     d'obstacle (`obstaclesUi.ts:1565-1597`), pas au contour du toit. Il est donc faux à la fermeture, et ce chemin est
     bien celui que prend l'écran.
2. Le repli : `cibleFermetureToit({ …, margesPx: camera?.margesZoneLibre() })` (`roof-tool-pro11.ts:2468`, `vueFermetureToit.ts:35`).
   **Les marges arrivent aussi.** En ERP, ce chemin ne sert que si `cadrerALaFermeture` rend faux (tracé d'obstacle en
   cours).

**Le défaut.** Le test ajouté (`cadrageToit.test.ts`, « écran 1440 × 900, rail 108 / panneau 416 / bandeau 88… »)
pose `marges = { haut: 88, gauche: 108, droite: 416, bas: 0 }`. Or c'est justement à l'étape Toit que la barre
d'outils est posée sur la carte :
- `EtapeToit.jsx:353-354` (`data-testid="cal-barre-outils-carte"`) ;
- 56 px de haut (`50-coque-atelier.css:550-551`), à 20 px du bas (`51-etape-toit.css:361-363`) ;
- comptée dans `bas` par `cadrageZoneLibre.js:28`.

Résultat : `bas` ≈ 76 px. Ce chiffre est lu dans le CSS, il n'a pas été mesuré dans un navigateur. Sonde exécutée,
toit de 9 × 7 m :

| marges (haut/gauche/droite/bas) | zoom | largeur du toit / largeur de la carte |
|---|---|---|
| 88/108/416/**0** (le test de la lane) | 22 (plafond) | **40,2 %** |
| 88/108/416/**76** (étape Toit réelle) | 21,872 | **36,8 %** (530 px ; 58 % de la largeur de la zone libre) |

La lane lit le seuil contre la carte entière, comme l'écrivent son message de commit et son test. Dans cette lecture,
le seuil n'est atteint que si l'on ignore la barre d'outils. Le constat du lot 23 (« seuil non atteint ») tient donc
encore dans la mise en page réelle.

**Est-ce que le test échouerait sans le correctif ?** Oui : M1 fait tomber deux tests. Le correctif est bien câblé.
C'est le chiffre du seuil qui n'est pas prouvé.

**À faire** : jouer le test avec `bas: 76`, puis choisir l'une de deux voies.
- (a) Relever la part pour la fermeture. Il faut une part ≥ 0,783 pour que 9 m fassent ≥ 576 px dans une zone de
  736 px de haut. Le zoom reste alors sous le plafond de 22 (environ 21,99).
- (b) Faire amender le critère de la tâche en « ≥ 40 % de la largeur de la zone libre » (58 %, atteint). C'est une
  question pour Reda.

## Vérifié

### 2. ACAL1407 (dd32b73fe) : **ok**
- Une seule perte d'ombrage par pan à l'écran. Le verdict (`shadingUi.ts:1286`) et la note (`shadingUi.ts:1451`)
  lisent `verdictOmbrage.ts::textePerteOmbrage(shadeAnnualFactor)`. Le chiffre publié (`shadingUi.ts:1245`, lu par
  `frontend/.../panneaux/constructeur.js:140`) prend le même arrondi, `pertePctOmbrageArrondie`.
- Plus aucune lecture « 100 × (1 − accès moyen) » présentée comme une perte. `git grep "nergie perdue"` dans
  apps/web/src et frontend/src ne trouve que l'écrêtage et le lexique.
- La note d'horizon (`shadingUi.ts:1067-1072`, « −X % ») est un autre poste. Le plan la déclare hors périmètre.
- Clause « identique dans la note, la ligne « Année 1 » et l'estimation d'Avancé » : la production affichée dérate par
  le même facteur (`optimizer.ts:301-302 facteurDerateAnnuel`, `:684`, `prodWindow.ts:155`). La matrice est la
  moyenne des panneaux posés (`shadingUi.ts:995-1026`), pas le seul centre du pan.
- Clause « cohérente avec l'accès solaire » : l'accès reste affiché comme une grandeur distincte (« Accès solaire
  (année entière) »), sans le mot « perte ». À voir à l'écran (ci-dessous).
- Tests : les deux nouveaux cas (pan ombragé, pan non ombragé) échoueraient avec l'ancienne formule : le relevé de la
  lane donnait 7,4 contre 10. C'est un raisonnement, le mutant n'a pas été joué. Le test de garde d'« Effacer » retiré
  n'affaiblit pas la garde de `reset()` : M3 tombe sur un autre test.
- Le paramètre `periode` du verdict a disparu (il n'avait pas d'autre appelant, `git grep phraseVerdictOmbrage`).
  Avec une carte mensuelle, le verdict dit désormais la perte ANNUELLE et le dit en toutes lettres.

### 3. ACAL551 (dedeaff95 + 34cdae898) : **ok** sur ordinateur ; limite atteignable sur tablette (non bloquante)
- **Bornage à la zone libre.** `silhouetteGlisse.ts::zoneLibreDe` prend la zone visible et en retire les marges, avec
  le même `borneMarge` que le cadrage. `afficherCauseGlisse` lit `margesCarte(map)`. Ces marges sont posées par
  `apiCamera.cadrerToit`, qui appelle `retenirMargesCarte(map, …)` (`cadrageToit.ts:168`).
- **Même objet carte.** `roof-tool-pro11.ts:1310` crée `map`. Ce même objet est passé à `createLayoutEditor`
  (`:1359`) et à `apiCamera` (`:4302`). La WeakMap est donc lue avec la bonne clé. L'appel de production de la bulle
  est `layoutEditor.ts:2369`.
- **Au-dessus de la carte.** `Z_CAUSE_GLISSE` = +12, au-dessus de `.cal-coque-sur-carte` (+10,
  `50-coque-atelier.css:326`). Aucun `z-index` ni `isolation` n'a été trouvé sur `#rp9-map`, `.rp9-map-wrap` hors
  plein écran ou `.cal-coque-scene` (grep des styles, statique). Le test ne vérifie que la chaîne de style : la preuve
  revient à l'écran.
- **Retrait au démontage.** `map.once('remove', …)`. MapLibre émet `remove` dans `Map.remove()`. Le test le simule.
- **Sans le correctif :** M2 fait échouer le test ACAL551 (reprise).
- **Limite avouée par la lane** (marges du dernier `cadrerToit`) :
  - **Ordinateur** (≥ 1280 px) : le panneau de droite ne se replie pas. Aucun repli n'a été trouvé dans la coque ;
    le seul repli est le tiroir, en dessous de 1280 px. La limite n'y est pas atteignable.
  - **Tablette** : elle est atteignable. La clé de recadrage est `${cleEtape}:${tiroir}` (`CoqueAtelier.jsx:341`) et
    ne contient pas `deplie`. Déplier le tiroir à la main après l'entrée de l'étape ne remesure donc pas `bas`, et la
    bulle peut se poser sous le tiroir déplié. Le défaut de R84 (ordinateur, 1440 × 900) est corrigé. Ce cas tablette
    va en FACULTATIF.

## À VOIR À L'ÉCRAN (seul un navigateur le prouve)
1. ACAL1422, à 1440 × 900 : sur un calepinage neuf, étape Toit, tracer un toit de 9 × 7 m, puis faire un double-clic
   sur le dernier sommet. Recommencer avec « Terminer le tracé ». Mesurer la largeur du toit et la comparer à 576 px
   (40 % de 1440) et à la largeur de la zone libre. Relever `bas` (le haut de `cal-barre-outils-carte` par rapport au
   bas de `#rp9-map`).
2. ACAL1422, ordre des cadrages : `useAtelierBoot.js:596` (`cadrerToitAtelier`, sans `margesPx`) arrive-t-il APRÈS la
   dernière minuterie de la coque, avant le premier clic du tracé ? Si oui, `dernier` perd ses marges. La sonde montre
   alors, pour un toit de 20 × 12 m, que le bord droit passe à x = 1044 alors que le panneau commence à 1024, et que
   la bulle revient au bornage par la fenêtre. Geste : ouvrir un calepinage neuf sur un poste lent, tracer avant 1,5 s.
3. ACAL1407 : calepinage avec une cheminée devant les modules, en mode Expert. Le verdict sous l'accès solaire et la
   note de la liste montrent la même « perte : X % ». Comparer avec la ligne « Année 1 » et l'estimation d'Avancé.
4. ACAL551, à 1440 × 900 : étape Panneaux, Expert, « Personnaliser la disposition ». Glisser un panneau libre sur la
   cheminée avec le pointeur près du bord du panneau de droite. La bulle reste entière à gauche du panneau et passe
   au-dessus des pièces flottantes. Quitter l'atelier : aucun `#rp9-glisse-cause` ne reste dans le DOM.
5. ACAL551, tablette (1024 px) : déplier le tiroir à la main, puis glisser près de son bord haut. La bulle est-elle
   cachée ?

## FACULTATIF
- `cadrerALaFermeture` pose une part de 0,72, mais `appliquerVue` (bascule Plan ↔ 3D) reprend `dernier` avec la part
  par défaut de 0,42 (`cadrageToit.ts:165`). Juste après la fermeture, une bascule de vue fait donc rétrécir le toit.
- Le titre du commit dit « 72 % de la zone libre ». Il s'agit en fait de 72 % de sa plus petite cote, c'est-à-dire de
  sa hauteur à 1440 × 900.
- ACAL551, tablette : ajouter `deplie` à la clé de `usePlanALEntreeDEtape` (`CoqueAtelier.jsx:341`), ou remesurer au
  changement de tiroir.
- Effet de bord du critique : un premier essai de vitest, raté, a créé le dossier vide `.vite-temp` dans
  `C:\dev\taqinor-os\apps\web\node_modules`. Ce n'est pas un fichier du produit.

NON VÉRIFIÉ : aucun rendu navigateur. Les 76 px de la barre d'outils sont lus dans le CSS. L'ordre réel entre
l'hydratation et les minuteries de la coque n'est pas connu. Le chemin « Créer le toit » (toitParCotes) vers `close()`
n'a pas été suivi.

A REPRENDRE: 1. apps/web/src/scripts/roofPro11/cadrageToit.test.ts (test « écran 1440 × 900… », `marges.bas: 0`) et vueFermetureToit.ts:18 (PART_FERMETURE_ATELIER) — jouer avec bas = 76 (barre d'outils de l'étape Toit : EtapeToit.jsx:353, cadrageZoneLibre.js:28) ; puis soit part ≥ 0,79 pour atteindre 40 % de 1440, soit amender le critère d'ACAL1422 en « 40 % de la zone libre » (décision de Reda)
