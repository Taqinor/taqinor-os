# Lot 24 — critique des branches `lot24/outil-toit-reprise` et `lot24/terrain-etapes`

Vérificateur en lecture seule, 15/12. Dépôt lu : `suspicious-pasteur-9b857a` (`git fetch -q origin`, `git show`, aucune écriture). Tests joués sur des copies `git archive` dans le scratchpad, avec une jonction vers `C:\dev\taqinor-nm-lot24\frontend\node_modules`, retirée ensuite par `cmd /c rmdir`. Je n'ai lancé ni navigateur, ni Django, ni la suite complète.

## Méthode et sorties exécutées

| Commande (copie scratch) | Sortie |
|---|---|
| A : `vitest run useAtelierBoot.test.js usePlanALEntreeDEtape.test.jsx` | 2 fichiers, 26 passed |
| A : `vitest run cadrageToit.test.ts` (apps/web, tsconfig minimal sur la copie seulement) | 32 passed |
| B : `vitest run ModeTerrain.test.jsx` | 16 passed |
| Sonde A : `apiCamera` réelle, `cadrerToit` puis `cadrerALaFermeture`, toit de 9 × 7 m, marges lues dans le CSS | voir le tableau ACAL1422 |
| Mutant A : `useAtelierBoot.js:590` remplacé par `cadrerToit({zoomMax:22, basPx:0})` | le test ACAL1422 du boot échoue (`expected … basPx: 84`), puis le fichier est restauré (`cmp` identique) |
| Cycle A : test qui charge `cadrageZoneLibre` AVANT `useAtelierBoot` | 1 passed |
| ACAL1946 : `useAtelierBoot.test.js` en verbose, version branche puis version `origin/main` | test 1946 : 10 308 ms (branche) contre 9 525 ms (main) ; total 23/23 dans les deux cas |

## Bloquant

### 1. ACAL1422 — le seuil de 40 % n'est pas tenu au sud de ~33° N, et le test l'entérine en silence

Le texte de la tâche (`PLAN_AUDIT_CALEPINAGE.md` l.1646) dit : « un toit de 9 × 7 m … remplit la carte (≥ 40 % de sa largeur) ». Il ne fixe ni latitude ni appareil.

La sonde, sur un écran de 1440 × 900 avec les marges 72/92/400/84, donne :
- Casablanca (33,59°) : 40,2 %.
- Marrakech (31,63°) : 39,3 %, zoom plafonné à 22.
- Agadir (30,42°) : 38,8 %.
- Tanger (35,77°) : 41,3 %.

Le test `cadrageToit.test.ts:360` (« à 31,6° N (Marrakech) … ~39 % ») affirme `> 0.38`. Il met donc dans le code une valeur sous le seuil, sans amendement de la tâche ni décision citée.

Le « plafond de zoom 22 de MapLibre » n'est pas une limite physique :
- C'est la valeur par défaut `defaultMaxZoom = 22` (`maplibre-gl/src/ui/map.ts:482`).
- La carte est créée sans `maxZoom` (`roof-tool-pro11.ts:1310`).
- `setMaxZoom` accepte toute valeur ≥ minZoom (`map.ts:1786-1790`).

La limite est donc un choix. Il faut soit relever le plafond de l'atelier (`ZOOM_MAX_FERMETURE_ATELIER` / `maxZoom` de la carte, en vérifiant le rendu d'une imagerie suréchantillonnée), soit faire amender ACAL1422 par Reda (seuil ou latitude).

Verdict ACAL1422 : **partiel**. Points OK :
- 84 est la bonne valeur de bas, 76 était faux (voir plus bas).
- Le toit reste dans la zone libre partout.
- Le seuil est tenu à Casablanca et au nord.

### 2. ACAL1425 — taux d'occupation sur deux géométries différentes, après un recalcul

`ModeTerrain.jsx:216-221` prend l'aire tracée en priorité : `aire = aireTracee ?? L×P` et `taux = tauxOccupation(plan.tables, aire)`.

Mais le moteur pose toujours les tables dans le rectangle L×P (`ModeTerrain.helpers.js:62` et `:282`, `contourTerrain(saisie.largeurM, saisie.profondeurM)`). Si l'utilisateur saisit L×P sur un champ tracé puis clique « Calculer », le plan vient donc du rectangle alors que le taux est divisé par l'aire tracée. Le client voit un chiffre faux.

Le premier test ajouté par la lane fait exactement ce cas : saisie au sol, puis contour de 400 m², et il attend EMPRISE/400. Il entérine donc le mélange.

L'écran dit que « Largeur et profondeur ne s'appliquent pas à un contour tracé » (`ModeTerrain.jsx`, l.~286), mais il laisse quand même calculer avec elles.

Le cas du plan rechargé depuis le résultat persisté du tracé (second test) est cohérent.

L'arrondi (166 m² affichés, aire non arrondie dans le calcul) est sans effet visible, car l'emprise n'est pas affichée.

Verdict ACAL1425 : **partiel**.

## Vérifié (ok)

- **Valeur de bas, 84 contre 76** : 84 est juste.
  - La barre d'outils fait 56 px de haut (`50-coque-atelier.css:550`).
  - `bottom: 28px` vient de `56-coque-responsive.css:107` (spécificité 0,3,0). Il l'emporte sur le `bottom: 20px` de `51-etape-toit.css:361` (0,2,0).
  - La carte est guidée en `inset: 0` ; on a donc 900 − 816 = 84.
  - La critique précédente (76) était **faux**. Ceci est lu dans le CSS, pas mesuré dans un navigateur.
- **Toit allongé ou compact sur tablette et téléphone** : il reste entièrement dans la zone libre dans tous les cas sondés (20×12, 40×4, 4×40, 60×8, 9×7 ; 1440×900, 1280×800, 1180×820, 820×1180, 390×844). Le calcul de `cadrageAnneaux` utilise `min(côté libre) / max(étendue)` avec part < 1, ce qui garantit le contenu.
- **216a73574 (boot → `cadrerDansZoneLibre`)** : ok.
  - Le nouveau test du boot vérifie les marges réellement mesurées (`basPx 84`, `margesPx` 72/92/400/84). Le mutant `basPx: 0` le fait échouer, donc la garantie « jamais sans marges » est mieux tenue qu'avant.
  - Le cycle `useAtelierBoot` ↔ `cadrageZoneLibre` ne sert qu'à l'appel. Il se charge dans les deux ordres (test d'ordre inverse : 1 passed).
  - Aucune règle `import/no-cycle` n'existe dans `frontend/eslint.config.js` (grep vide). Le lint ne peut donc pas casser sur ce cycle.
- **85404c5a3 (hook du tiroir dans `coque/`)** : ok.
  - La clé ajoute `deplie` seulement quand `tiroir` est vrai, ce qui ne crée aucun recadrage supplémentaire hors du tiroir. Un test couvre ce cas.
  - Le tiroir n'existe que sous 640 px (ACAL1835 : « Plus de tiroir sur tablette »). Le mot « tablette » dans le message de commit désigne donc le téléphone.
- **ACAL1946 (timeout)** : fragilité préexistante, **non aggravée** de façon mesurable.
  - Le test 1946 prend 10,3 s sur la branche contre 9,5 s sur main, dans le même environnement scratch.
  - Le seul test ajouté prend 98 ms.
  - L'écart de « environment » (18,9 s contre 7,0 s) est un coût de démarrage, pas un coût des tests.
- **ACAL701, clauses de fin** : ok.
  - Les 26 étapes sont présentes dans exactement une des deux listes, sans doublon, et `bandes` vaut `lid` avec url et date. J'ai reproduit la logique du test à la main ; le test Django n'a pas été lancé, Django est absent de l'hôte.
  - `pages_lues: []` respecte le contrat de cascade : aucune règle de `test_calx141_contrat_cascade.py` n'impose une liste non vide, et `_motif_absence` gère une liste vide.

## ACAL701 — partiel (pas bloquant pour un client)

- La clause de la tâche « la lane relit, étape par étape, la page publiée qui la concerne » n'est **pas faite** pour l'optimiseur : aucune page n'a été essayée.
- ACAL1625 (l.1714) demande que le motif « nomme chaque page essayée et pourquoi elle ne sert pas ». Le motif ne nomme aucune page.
- Le motif dit « ajouté à la cascade après la relecture des pages du 21/11 ». Or la relecture du 26/11 (ACAL1625) l'a aussi sauté. La parenthèse est donc incomplète.
- Le texte de `sans_bande[].motif` n'est jamais servi : `_motif_absence` ne compose que les URL. De plus, aucun fichier du frontend ne lit `cascade.plages` (grep sans résultat). L'entrée est honnête mais invisible, et elle ne change rien à la sortie servie.
- La preuve vécue (une seconde lane relit 100 % des URL) n'est toujours pas faite.

## NON VÉRIFIÉ

- Aucun navigateur : les marges viennent du CSS et du calcul, pas d'une mesure.
- Pas de suite frontend complète : je n'ai pas reproduit le dépassement de 20 s, seulement mesuré le fichier seul, branche contre main.
- Tests Django non lancés (`test_plages_usuelles_donnees.py`).
- Lint non lancé (seule l'absence de règle de cycle a été vérifiée).
- Rendu d'une imagerie au zoom 23 non évalué.

## FACULTATIF

- Tablette en portrait (820 × 1180) : 36,7 %. La part est calculée sur le plus petit côté libre ; c'est un choix de conception, hors du texte d'ACAL1422.
- `cadrageToit.ts::appliquerVue` rejoue `dernier` avec la part par défaut de 0,42 (déjà noté dans la critique précédente).
- La garde « constructeur absent » de `cadrerDansZoneLibre` n'est plus testée au niveau du boot. La garde existe toujours dans le code.

A REPRENDRE: 1. apps/web/src/scripts/roofPro11/cadrageToit.test.ts:360 + roof-tool-pro11.ts:1310 / vueFermetureToit.ts — relever le plafond de zoom de l'atelier (maxZoom de la carte et zoomMax de fermeture) pour tenir ≥ 40 % à 30-34° N, OU faire amender ACAL1422 par Reda (latitude ou seuil) ; dans tous les cas, ne plus affirmer `> 0.38` sans décision citée. 2. frontend/src/features/calepinage/ModeTerrain.jsx:216-221 (+ ModeTerrain.helpers.js:62) — le dénominateur du taux doit être la géométrie qui a produit le plan : aire tracée seulement si le plan vient du tracé ; sur un champ tracé, bloquer ou annoncer le calcul en L×P. Corriger le premier test ACAL1425, qui entérine EMPRISE/400 sur un plan calculé en L×P. 3. backend/django_core/apps/calepinage/data/plages_usuelles.json:266 (optimiseur) — essayer les pages publiées de l'optimiseur et les nommer dans le motif avec la raison du refus (ACAL1625), ou les relire ; corriger la parenthèse « après la relecture du 21/11 » (le 26/11 l'a aussi sauté).
