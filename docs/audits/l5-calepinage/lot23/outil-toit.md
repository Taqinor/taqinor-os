# Lot 23 — outil de toit : constats des tâches contestées

Branche `lot23/outil-toit`. Relevés vécus du 06/12 ; aucun rejeu d'écran possible depuis ce poste, seulement des tests unitaires.

## ACAL1828 — le pan reste gris (179, 179, 180) en thème clair et sombre — NON CORRIGÉ (symbole présumé hors de cause)

- `underlay.ts::specCoucheFond` suit déjà le thème : `peintureFondSelonTheme(sombre)` pose `raster-saturation` −0,15 et `raster-brightness-max` 0,94 en sombre, 0 et 1 en clair. Ce sont les peintures du FOND (photo ou plan), pas du pan.
- Le fond sans imagerie suit aussi le thème (`lib/roofConfig.ts` : `FOND_SANS_IMAGERIE_CLAIR` / `FOND_SANS_IMAGERIE_SOMBRE`).
- Recherche de (179, 179, 180) / `#b3b3b4` dans `apps/web/src/scripts/roofPro11/**` et `lib/roofConfig.ts` : aucune occurrence. Les seules peintures de remplissage 2D du dossier sont `GOLD` (`captureBoot.ts`), la silhouette de glissé (`silhouetteGlisse.ts`, jetons `constants.ts`) et le contour de référence (`zones.ts`).
- Hypothèse non vérifiée : le gris est une couleur de la 3D (`scene3d.ts`, pan / dalle du toit) qui n'a pas de variante par thème, ou une couleur issue de la couche imagerie. Un correctif à l'aveugle serait inventé : il faut identifier la couche qui peint le pan sur la capture du 06/12 (inspecteur de la couche), puis lui donner une variante claire / sombre par les jetons du thème existants (`mapDraw.ts` observe `html.dark`).

## ACAL1407 — « Effacer les ombres » : trois lectures qui divergent — NON REPRODUIT, garde posée

- Déjà relu par `b9a1cf43b` et le lot 22 : accès solaire, lecture par module, carte de chaleur, courbe « direct perdu ».
- La note de la liste (`renderList`), le chiffre publié `data-ombre-perte` (`publierOmbrePourEcran`) et le dérate de l'estimation Avancé (`optimizer.ts::shadeLabel`, `facteurDerateAnnuel`) lisent tous `ctx.shadeAnnualFactor`, que `reset()` recalcule par `recomputeFactors()` AVANT `renderList()` ; le gestionnaire du bouton rappelle ensuite `recalcDisplays()`. Test `ACAL1407 — après « Effacer », note, perte publiée, dérate annuel et accès disent la même ombre (cheminée gardée)` (`shadingUi.test.ts`) : vert, note « −10 % », `data-ombre-perte` = 10, dérate 0,905, accès moyen 92,6 % — mêmes sources, aucune lecture périmée.
- Les deux chiffres ne sont pas de même nature : la perte annuelle pèse la saisonnalité de production (matrice moyenne des modules posés, modèle `keptShareFactors`), l'accès solaire est une moyenne par module. Ils diffèrent donc de quelques points même sans péremption (ici 10 % contre 7,4 %). Si le 9,4 % / −6 % du 06/12 était cet écart, il vient du libellé, pas d'un calcul périmé ; à confirmer sur la capture.
- Valeur négative : le « −6 % » est le préfixe typographique d'une PERTE positive (`−${lossPct} %`, `optimizer.ts::shadeLabel`). `annualShadeFactor` borne le résultat à [0, 1] (`shadingEngine.ts`), `borneDerate` rejette tout facteur hors ]0, 1[ ; aucun chemin ne fabrique un facteur > 1. Seul garde-fou absent : `data-ombre-perte` (`shadingUi.ts` l.1245) n'est pas borné, mais sa source l'est.
- Si le désaccord réapparaît après un autre geste que le bouton « Effacer » (suppression d'une ombre, changement de pose), la piste est hors de ce périmètre (`roof-tool-pro11.ts`, hôte ERP) : joindre la séquence exacte des gestes.
