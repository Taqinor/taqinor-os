# Vérification des preuves R6 (lot 17-f) — 2026-12-05

Vérificateur indépendant, en lecture seule. Ce rapport s'appuie sur trois sources :
- la trace `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R6.md` ;
- les captures et les fichiers `.out` de `C:/dev/taqinor-pile-revue/tmp/preuves/R6/` ;
- le texte entier de chaque tâche, « Preuve en direct » comprise (`docs/plans/PLAN_AUDIT_CALEPINAGE.md`).

Chaque point a été confronté au code réel de la branche. Objets d'essai : le lead 1682 et le calepinage 409 (copie). Ce rapport ne cite aucun montant ni aucun nom de client.

## Synthèse

| id | annonce R6 | verdict vérificateur |
|---|---|---|
| ACAL428 | PROUVEE | **NON COCHABLE** : l'onglet « Postes de pertes » (PanneauPertes) n'a jamais été ouvert. |
| ACAL429 | PROUVEE | **COCHABLE** |
| ACAL442 | PROUVEE | **COCHABLE AVEC ÉCART** : libellés Pompage collés, défaut antérieur ; aucune décision ne le couvre, il faut une tâche. |
| ACAL432 | partielle | **NON COCHABLE** : le refus 400 « Approbation » n'a pas été joué. |
| ACAL437 | partielle | **COCHABLE AVEC ÉCART** : la clause Rail est mal lue par R6 ; le squelette ne réserve pas la hauteur du contenu ; aucune décision ne couvre cet écart. |
| ACAL423 | DEFAUT | **DÉFAUT CONFIRMÉ**, NON COCHABLE |
| ACAL957 | DEFAUT a + b | **(a) CONFIRMÉ**, NON COCHABLE. **(b) RÉFUTÉ** : remplacé par ACAL1310. |
| Bandeau kWc | observation | **RÉFUTÉ** : deux valeurs légitimes et différentes. |
| Libellés Pompage | observation | **CONFIRMÉ**, mais antérieur à la migration (voir ACAL442). |

Le grep de `docs/audits/decisions.yml` ne trouve aucune entrée pour ACAL423, 428, 429, 432, 437, 442, 957, ni pour `cel-barre` ou la barre de filtres. D-ACAL-179 ne couvre que ACAL1727, 1958, 1803 et 1986 : elle ne s'applique à aucune tâche de ce lot.

## Tâches annoncées PROUVEE

### ACAL428 — NON COCHABLE

Ce qui est vu à l'écran :
- Relevé terrain, Séries et Versions sont lisibles en clair et en sombre, sans bloc blanc sur fond sombre.
- Captures relues : `ACAL428_dark_Relevterrain.png`, `ACAL428_dark_Sries.png`, `ACAL428_dark_Versions.png` et `ACAL428_light_Pertes.png`.

Pourquoi le clic de R6 ne prouve pas la clause Pertes :
- `atelier/onglets.js` lie l'onglet « Pertes » (clé `pertes`, l. 58) à `production/DiagrammePertes.jsx`.
- Ce fichier ne fait **pas** partie des 11 fichiers d'ACAL428.
- Le fichier de la tâche, `PanneauPertes.jsx`, est l'onglet « Postes de pertes » (clé `postes-pertes`, l. 62).
- Les captures et le `.out` « Pertes » de R6 (4 nœuds texte dans le tabpanel) montrent donc DiagrammePertes, RemplissageProuve et Allées, pas PanneauPertes.

Geste manquant : Expert, Résultats, onglet « Postes de pertes », en thème clair puis sombre, avec une capture de chaque.

Note : les contrastes « lowContrast » de 2,31 et 1,01 mesurés en sombre par `tour.mjs` sont un artefact. Le script prend le blanc par défaut quand aucun fond d'opacité supérieure à 0,5 n'est trouvé. Les captures montrent des titres et boutons dorés lisibles.

### ACAL429 — COCHABLE

Pente, Horizon lointain et Allées sont lisibles en clair et en sombre.

Captures relues :
- `ACAL429_dark_Pente.png`
- `ACAL429_dark_Horizonlointain.png`
- `ACAL429_light_Horizonlointain.png`
- les captures Pertes claire et sombre, où figure la section Allées

Pente en clair n'est attestée que par le `.out`, sans capture relue.

### ACAL442 — COCHABLE AVEC ÉCART

Ce qui est prouvé à l'écran :
- Pompage et Fiches incomplètes sont lisibles en sombre (`ACAL442_dark_Pompage.png`, `ACAL442_dark_fiches.png`). En clair, la lisibilité n'est attestée que par le `.out`.
- Bandeau `calx65-bandeau` : il est rendu par `production/BandeauProvenanceProduction.jsx` (export par défaut, l. 81) et se voit sur `ACAL442_light_bandeau.png`.
- `ACAL442_bandeau.out` : 12 px, couleurs `rgb(12,19,53)` en clair et `rgb(231,236,246)` en sombre.

Écart, confirmé sur capture : les libellés Pompage se touchent (« RABATTEMENTLONGUEUR », « REFOULEMENTPUITS »).
- Cause : `pompage/PompagePanel.jsx::PompagePanel`, l. 563, `grid grid-cols-1 gap-3 sm:grid-cols-3`. Le point de rupture `sm:` suit la largeur de la fenêtre, pas celle du panneau de 290 px.
- Défaut antérieur à la migration :
  - `sm:grid-cols-3` existe depuis f4148e235 (2026-09-20, CAL159 « écran pompage ») ;
  - la migration aac1c7855 n'a fait que substituer des classes ;
  - l'ancien `tech-label` (roofbuilder.css l. 67-73, espacement 0,2em, graisse 700) était encore plus large.
- Aucune décision ne le couvre : il faut ouvrir une tâche.
- Correctif minimal : rester à `grid-cols-1` dans le rail (ou utiliser une requête de conteneur), ou permettre aux libellés de passer à la ligne.

## Tâches annoncées partielles

### ACAL432 — NON COCHABLE

Ce qui est vu :
- La fiche et « Générer le devis » sont lisibles en clair et en sombre (`ACAL432_light_fiche.png`, `ACAL432_dark_fiche.png`, `ACAL432_dark_bloc_devis.png`).
- Le 409 du passage sombre n'est attesté que par les textes du `.out`, pas par une capture.
- Le passage clair n'a fait aucun POST (`ACAL432.out` : resp `[]` ; `ACAL432b` : noblock).

Pourquoi le 400 n'a pas été provoqué :
- Il n'apparaît que si le réglage société `presets.approbation_exigee` vaut vrai (`backend/django_core/apps/calepinage/services/approbation.py::approbation_exigee`, l. 153, `CLE_EXIGEE='approbation_exigee'`).
- Son affichage n'est couvert que par un test unitaire avec un 400 simulé (`BoutonDevis.test.jsx` l. 803-812 ; `BoutonDevis.jsx` l. 767 `LIBELLE_CHAMP[refus.champ]`).

Geste manquant :
1. Sur une société d'essai, activer le réglage `approbation_exigee`.
2. Sur un calepinage sans approbation à jour, cliquer « Générer le devis » (`cal-generer-devis`).
3. Capturer le bloc `cal-devis-refus` qui nomme « Approbation ».

### ACAL437 — COCHABLE AVEC ÉCART

Ce que demande la preuve en direct : « ouvrir Production : un squelette puis le contenu, sans saut ; captures ». Ce qui est vu :
- `ACAL437_prod_600.png` : le squelette s'affiche sous l'onglet Production.
- `ACAL437_prod_fin.png` : le contenu prend la même place et l'onglet ne change pas.
- `ACAL437.out` : 0 `animate-spin`, squelette de 192 px.

La clause « Rail » de R6 repose sur une mauvaise lecture :
- `Rail.jsx` l. 307 et `atelier/EtatEcranAtelier.jsx::EtatEcranAtelier` l. 33-36 rendent tous deux le même squelette, `role="status" aria-label="Chargement…"` avec SkeletonCard et SkeletonText.
- Le texte « Ouverture de l'onglet » a été retiré exprès ; R6 s'attendait à tort à le voir.
- Le repli du Rail est couvert par `Rail.test.jsx` l. 99 (« le repli du rail est un squelette, pas une roue seule »). La preuve en direct ne demande pas de le rejouer.

Écart : le squelette de 192 px ne réserve pas la hauteur du contenu. Le haut reste fixe, mais ce qui suit (Remplissage automatique) descend. Aucune décision ne couvre cet écart.

Non joué : l'écran Pertes cité dans le « Given ».

## Défauts annoncés

### ACAL423 — DÉFAUT CONFIRMÉ (barre d'actions Électrique)

La clause mesurée de la tâche passe :
- `scrollWidth` du document = 390 = `innerWidth` ;
- aucune cible sous 44 px (`ACAL423.out`, `nSmall` 0).

Mais deux exigences échouent :
- le titre de la tâche, « barre d'outils sans débordement » ;
- la preuve en direct, « toucher chaque puce sans erreur » : à 390 px, « Annuler » est inatteignable.

Mesures (`ACAL423c.out`) :
- Raccorder : x = -95 ;
- Placer l'onduleur : bord droit à 407 ;
- Annuler : x = 411 à 485.

La capture `ACAL423_06_guide_lectrique.png` montre la barre coupée.

D'où vient le défaut :
- La barre est rendue par `frontend/src/features/calepinage/plan/AffectationChaines.jsx::BarreRaccordement` (l. 106, `.cel-barre` l. 168), à laquelle `electrique/OutilsOnduleur.jsx` ajoute ses boutons.
- `53-etape-electrique.css` la place avec `.cel-barre { position:absolute; left:50%; transform:translateX(-50%) }`, et `.cel-barre-outils` mesure `height:56px` sans retour à la ligne.
- La seule règle qui la contient est C12 dans `frontend/src/styles/calepinage/56-coque-responsive.css` (l. 463-469). Elle ne vaut que pour `@media (min-width: 640px) and (max-width: 1279px)`.
- Sous 640 px, rien ne contient la barre (environ 590 px de large, centrée), et `.rp9-host.cal-coque` cache le débordement (scrollWidth 492).

Ce n'est pas le rail des étapes que la tâche exclut.

Correctif minimal : étendre C12 au téléphone dans le bloc `@media (max-width: 639px)` du même fichier, par exemple `.cal-coque .cel-barre{left:8px;right:8px;transform:none}` et `.cal-coque .cel-barre-outils{height:auto;flex-wrap:wrap}`, avec un `bottom` qui dégage le tiroir.

Pas un défaut : à l'étape Toit, un bouton (x = 390 à 434) déborde de la barre d'outils de carte, mais celle-ci défile par conception (`56-coque-responsive.css` l. 243-251, T4-X8-009 : `.cal-carte-flottante { max-width: calc(100vw - 24px); overflow-x: auto }`).

### ACAL957

**(a) CONFIRMÉ : sous 640 px, le bouton « Filtres » est recouvert par la 1re carte.**

Mesures :
- `ACAL957b.out` : `hitAtCenter: DIV.cliste-toit testid=cal-vignette-toit`, avec le bouton à y = 127-171 et la carte à y ≈ 149.
- `ACAL957_10_webkit.png` le confirme et montre aussi le « + » qui chevauche le titre.

Cause : `frontend/src/styles/calepinage/57-liste.css`, bloc `@media (max-width: 639px)` d'ACAL1819, l. 112-125.
- `.cliste-tete-titre { order:1; min-width:0 }` : le titre rétrécit, donc la recherche (`width: calc(100% - 100px)`) reste sur la 1re rangée, alors que le commentaire l. 110-111 veut « la recherche dessous ».
- La 2e rangée ne se forme jamais, alors que `.cliste-outils` est en `position:absolute; top:60px`.

Correctif minimal, l'un ou l'autre :
- `.cliste-tete-titre { flex: 1 1 calc(100% - 60px) }` dans ce bloc, pour que la recherche passe à la ligne ;
- ou remettre `.cliste-outils` dans le flux, sur la rangée de la recherche.

ACAL957 reste NON COCHABLE tant que (a) n'est pas corrigé et rejoué.

**(b) RÉFUTÉ : les filtres sont repliés à 768, 1024 et 1440 px.**
- `frontend/src/features/calepinage/CalepinageList.jsx::CalepinageList` : l. 365 `filtresVisibles = filtresOuverts || nbAvances > 0` ; l. 486 `${filtresVisibles ? 'grid' : 'hidden'}`, sans `md:grid`.
- Le repli à toute largeur est voulu : commentaire l. 286-287 et commit 9f5ff22c3 du 2026-11-22, « Fidélité aux maquettes ».
- Il suit la tâche ultérieure ACAL1310 (PLAN l. 1468, maquette v2 Liste) : « la barre de sept filtres passe derrière « Filtres » », et à 1440 × 900 « « Filtres » déplie la barre ».
- ACAL1310 l'emporte sur la clause d'ACAL957 « à 768 px et plus tout reste affiché » (la maquette v2 prime).
- Aucune entrée de `decisions.yml` ne l'écrit. Recommandation : ajouter une décision qui retire cette clause d'ACAL957.

## Observations

- **Bandeau kWc, RÉFUTÉ :** ce sont deux valeurs légitimes et différentes.
  - `production/BandeauProvenanceProduction.jsx::DevisAnnonce` (l. 150-189) affiche « Conception du lead (… kWc) » à partir de `chiffrage.kwc.valeur`, c'est-à-dire la cible du lead dimensionnée sur les factures (T4-X9-004). Il le fait exprès quand `tailleDifferente(kwcConception, kwcPose)` est vrai.
  - La fiche montre la même cible « 4,26 kWc CIBLE — PUISSANCE / Factures du lead », alors que la pose compte 16 panneaux et 11,36 kWc.
  - Ce n'est pas un même chiffre affiché de deux façons.
- **Libellés Pompage, CONFIRMÉ :** défaut antérieur, voir ACAL442.
- Pastille « 1 actif » au singulier : correct.

## Non couvert

- Captures en clair de Pente, Pompage et Fiches : vérifiées par le `.out` seulement.
- `ACAL423_04_guide_sans_brouillon.png` : non relue.
- ACAL437 : stabilité de l'URL non capturée ; écran Pertes non joué.
- Aucun test exécuté.

## Facultatif

- La même cible de 4,26 kWc s'appelle « Conception du lead » dans le bandeau et « Cible — puissance » sur la fiche. Un seul nom éviterait la confusion.
- `tour.mjs` : son repli sur le blanc fausse les contrastes en sombre ; il faudrait prendre le fond de `body` ou de la coque.
