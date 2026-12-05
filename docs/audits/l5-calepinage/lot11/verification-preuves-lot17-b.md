# Vérification des preuves R2 — lot 17 (b)

Vérificateur indépendant, 2026-12-05. Trace jugée : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R2.md`.
Preuves relues : `C:/dev/taqinor-pile-revue/tmp/preuves/R2/` (sorties `.out` et captures `.png`).
Texte de référence : `docs/plans/PLAN_AUDIT_CALEPINAGE.md` (lignes 788, 790, 792, 802, 820, 1089-1091, 1214, 1226 ; décisions l.1506 ACAL1340 et l.1811 ACAL1821), mission R2 : `docs/audits/l5-calepinage/lot11/missions-P49-P64.md`.
Dépôt en lecture seule : je n'ai modifié aucun fichier produit. Aucun test unitaire n'a été lancé. Les tests cités ont été lus, pas exécutés.

## Tableau des verdicts

| Tâche | Annonce R2 | Verdict | Clause manquante ou motif |
|---|---|---|---|
| ACAL436 | PROUVÉE | **COCHABLE** | — (teinte bleu → or au lieu de rouge → vert : voir ACAL441 et la décision ACAL1340) |
| ACAL434 | PROUVÉE | **NON COCHABLE** | « Été » (changement de `sunDay`) non joué ; persistance non jouée (enregistrer, rouvrir, curseur revenu sur l'instant lu dans le document) |
| ACAL435 | PROUVÉE | **COCHABLE** (réserve) | Valeurs pitch et cap prouvées par le test lu, pas par l'écran (« Face » = « Sud » ici car le pan est à 180°) |
| ACAL717 | PROUVÉE | **NON COCHABLE** | « la courbe suit le mois » non montré ; creux de midi non capturé (R2 a lu un pic de perte comme un creux) |
| ACAL449 | PROUVÉE | **COCHABLE** (réserve) | Horizon lointain non saisi : nommé, non dessiné |
| ACAL502 | PROUVÉE | **COCHABLE** | — |
| ACAL441 | DÉFAUT | **ÉCART TEXTE/DÉCISION** | Texte : barre `solarAccessColorRGB` rouge/jaune/vert. Décisions ACAL1340 et ACAL1821, maquette Panneaux du 22/11 : rampe bleu → or dans l'atelier. Écran : rampe atelier, conforme à la décision |
| ACAL501 | DÉFAUT | **NON COCHABLE** (pas un défaut) | Ombre de la haie sur un toit bas jamais jouée : la saisie de 2,5 m de R2 a été refusée faute de provenance |
| ACAL500 | DÉFAUT | **DÉFAUT PRODUIT** | « l'ombrage annuel baisse » faux pour un poteau de 0,3 m : échantillonnage horaire. R2 donne la mauvaise cause |
| ACAL729 | non jouable | **NON COCHABLE** (erreur de R2, la fonction existe) | Mauvaise clause lue (`bandes` est ACAL721), mauvais sélecteur, mode disposition jamais allumé |

Décompte : 4 COCHABLE (436, 435, 449, 502) · 4 NON COCHABLE (434, 717, 501, 729) · 1 DÉFAUT PRODUIT (500) · 1 ÉCART TEXTE/DÉCISION (441).

## Détail par tâche

### ACAL436 — COCHABLE
- `c1.out` : `aria-pressed` passe de false à true puis à false. La note nomme la période. `#rp9-solar-access` publie la moyenne, le minimum et le maximum (97,8 % / 95,1 % / 99,3 %). La note est vide une fois éteint.
- Captures `c1_0avant_carte.png` et `c1_1allume_annee_ctrl.png` (vues) : les modules passent du bleu à l'ambre/or.
- La teinte suit la palette atelier : `legendeAcces.ts::couleurAccesActive`, avec `RAMPE_ATELIER` posée par `useAtelierBoot.js`. C'est conforme à ACAL1340.

### ACAL434 — NON COCHABLE
- Prouvé :
  - les contrôles existent (`b1.out`) ;
  - `rp9-sun-date` affiche la date ;
  - l'ombre change entre `d1_3d_12h.png` et `d1_3d_16h.png` (vues : à 16 h les modules s'assombrissent et l'ombre du bâtiment voisin apparaît) ;
  - « Lecture jour » passe `aria-pressed` à true puis à false (`f1.out`), et l'heure avance (`f1_402_2lecture_t1.png`).
- Manque :
  - le chip « Été » (changement de `sunDay`, date de juin lue dans `rp9-sun-date`) ;
  - la persistance de l'instant.
- Geste à rejouer : régler le curseur à 16 h puis cliquer « Été », lire `rp9-sun-date`. Enregistrer le calepinage, recharger la page, rouvrir l'onglet Course du soleil, et lire que le curseur est à 16 h et que la date est en juin.

### ACAL435 — COCHABLE (réserve)
- `b1.out` : 4 boutons. `e1_normal_4vues.png` (vue) : 3 cadrages distincts, et « Face aux panneaux » est identique à « Sud ». C'est attendu : le pan est à l'azimut 180, donc cap = 180 + 180 mod 360 = 0.
- Animation :
  - en mode normal (`e2_normal`), une image intermédiaire à 642 ms diffère de l'image finale ;
  - en mouvement réduit (`e2_reduit`, `e1_reduit`), `earlyEqualsFinal` vaut true partout.
- Les valeurs sont prouvées par `apps/web/src/scripts/roofPro11/scene3d.test.ts::ACAL435 : cibleVue` (lu, non exécuté) : dessus 0/0, sud 58/0, 3/4 58/45, face 58/(az+180) mod 360, `jumpTo` sous reduced-motion, `easeTo` 600 ms sinon.
- Réserve : un pan qui ne serait pas plein sud aurait montré une « Face » distincte à l'écran.

### ACAL717 — NON COCHABLE
- Prouvé :
  - la courbe en Hiver, avec la phrase « décembre (jour milieu de mois) » (`f1.out`, `f1_402_1hiver.png` vue) ;
  - sans source : « Direct perdu : aucune ombre saisie. » et 0 svg (`k1.out`, `k1_sans_ombre.png` vue).
- R2 lit mal sa courbe du poteau. Elle montre un pic de PERTE à midi, alors que la clause attend un creux de perte à midi pour un mur au sud.
- Un vrai creux existe dans `j1.out`, cas « 3_haie8m » (haie au sud plus haute que le toit) : 100 % à 7-8 h, 0 % à 10, 12 et 13 h, 60-100 % à partir de 14 h. R2 ne le cite pas et n'en a aucune capture.
- « Lecture jour » reste sur décembre, donc « la courbe suit le mois » n'est pas montré.
- Geste à rejouer :
  1. Mode Expert, avec un mur ou une haie au sud plus haut que le toit.
  2. Cliquer « Été », lire « juin (jour milieu de mois) » et capturer la courbe.
  3. Cliquer « Hiver », lire « décembre » et capturer le creux de midi.

### ACAL449 — COCHABLE (réserve)
- `g1_course.png` (vue) : cellules teintées vers le sud, vers 30°, sur les trois courses, et la Cheminée nommée.
- `g2.out` :
  - zone 1 : légende « de 0,8 à 1 » ;
  - zone 2 : « table d'ombrage absente : rouvrez et enregistrez l'atelier ».
- Réserve : l'horizon lointain n'est pas saisi, il est seulement nommé.

### ACAL502 — COCHABLE
- `h2.out` : 87,2 % → arbre supposé coupé 95,4 % → décoché 87,2 %.
- Après rechargement (`j1.out`, `j1_apres_rechargement.png` vue) : « dans 15 ans : 12,0 m » et « Supposer coupé » coché. L'API (`i1.out`) renvoie `hauteurFutureM` 12, `dansAns` 15, `supposeCoupe` true.
- Côté serveur : `apps/web/src/scripts/roofPro11/environment.test.ts::ACAL502 — hauteur future et « Supposer coupé »` (non exécuté).

### ACAL441 — ÉCART TEXTE/DÉCISION
- Ce que dit le texte (l.802) : une barre à 3 arrêts depuis `solarAccessColorRGB(0/0.5/1)` (rouge/jaune/vert), les bouts « à l'ombre (0 %) » et « plein soleil (100 %) », la période, disparition à l'extinction.
- Ce que disent les décisions :
  - ACAL1340 (C-ACAL-MQT-61, D-ACAL-78) : rampe bleu → or dans l'atelier ; le site public et le rapport d'ombrage restent en rouge → vert ;
  - ACAL1821 : la note nomme les couleurs de la palette active.
- Ce que fait l'écran (`c1.out`, captures `c1_1`, `c1_2`, `c1_3` vues) :
  - dégradé rgb(31,59,115) → rgb(94,196,182) → rgb(245,158,11), soit exactement `RAMPE_ATELIER` à 0, 0,5 et 1, lu par `legendeAcces.ts::htmlLegendeAcces` via `couleurAccesActive` ;
  - bouts nommés ;
  - période « année entière » puis « décembre » ;
  - légende absente une fois éteint (`legendeAcces.ts::poserLegendeAcces` retire `#rp9-heatmap-legend`).
- Ce n'est pas un défaut produit.

### ACAL501 — NON COCHABLE (pas un défaut produit)
- La physique est voulue :
  - `environment.ts::environmentShadeEntries` calcule eff = heightM − hauteur de toit et ignore l'objet si eff ≤ 0. Le plan dit lui-même « effHeightM = 3 − hauteur du toit » ;
  - la hauteur de 6 m est une hypothèse annoncée (`shadingEngine.ts::DEFAULT_ROOF_HEIGHT_M`, mention `rp9-shade-height-note`, « hauteur de toit supposée à 6 m (2 étages × 3 m), non mesurée » lue dans `g2_zone2.png`).
- La tentative de R2 à 2,5 m a échoué. `appliquerSaisieBatiment` refuse une hauteur sans provenance, et `hauteurToitPourOmbrageM` n'utilise la saisie que si `hauteurExtrusion(...).origine === 'saisie'`. Dans `j1.out`, « 1_toit2.5m » est identique au résultat à 6 m.
- Simulation avec le moteur réel (`node --experimental-strip-types`, scripts dans le scratchpad `.../scratchpad/sim/hook.mjs` et `sim.mjs`), haie de 20 m, 3 m de haut et 0,5 m d'épaisseur, à 2,05 m au sud :
  - toit à 6 m : 0 entrée d'ombre ;
  - toit à 2,5 m : 1 entrée, 2 heures masquées en décembre par module, et [3,2,2,8,8] heures masquées sur l'année.
- Persistance prouvée : `i1.out` montre `kind: 'ligne'`, un tracé à 2 points, heightM 3, epaisseurM 0,5 ; la capture `j1_apres_rechargement.png` montre « Haie ou mur 3,0 / 0,5 ».
- Geste à rejouer :
  1. Panneau Bâtiment : hauteur 2,5 avec la provenance « mesurée au télémètre », puis enregistrer.
  2. Lire `#rp9-solar-access` en décembre avant et après la haie.
  3. Variante : garder 6 m et tracer une haie de plus de 6 m.

### ACAL500 — DÉFAUT PRODUIT
- Prouvé :
  - persistance (`i1.out` : poteau heightM 8, diameterM 0,3 ; `j1_apres_rechargement.png` : « Poteau 8,0 / 0,3 ») ;
  - entrée d'ombre de demi-largeur 0,15 et de hauteur 8 − toit (`environment.test.ts::ACAL500 — poteau`, lu, non exécuté).
- Clause en défaut : « et l'ombrage annuel baisse ».
- Simulation avec le moteur réel, poteau placé au clic de `j2` (0 ; −3,1 m), toit à 6 m :

  | Poteau | Heures masquées en décembre (5 modules) | Heures masquées sur l'année (5 modules) |
  |---|---|---|
  | 0,3 m / 8 m | [0,0,0,0,0] | [0,0,0,0,0] |
  | 0,3 m / 30 m | — | [3,3,1,2,3] |
  | 3 m / 30 m | [3,3,3,5,5] | [22,17,22,33,33] |

- Avec le même `isSunBlocked` balayé minute par minute, l'ombre du poteau de 0,3 m / 8 m couvre 69 et 71 minutes sur les 12 jours types pour les deux modules de devant, et 10 pour un autre. L'ombre croise donc bien les centres des modules.
- Cause : `apps/web/src/lib/shadingEngine.ts::hourlyShadeFactors` ne prend qu'un échantillon binaire par heure (h + 0,5), soit environ 15° d'azimut ou plus entre deux échantillons, contre environ 3° de largeur angulaire pour le poteau.
  - L'objet est ignoré sans le dire.
  - Quand un échantillon tombe dessus, une heure entière est comptée comme masquée, ce qui surestime l'ombre.
  - L'explication de R2 (« ne touche aucun centre ») est inexacte : la cause est temporelle, pas spatiale.
- Correctif proposé (deux lignes) :
  1. Dans `hourlyShadeFactors`, échantillonner N sous-instants par heure (par exemple 12) et poser `row[h] = 1 − frac·(1 − DIFFUSE)`, où `frac` est la part de sous-instants bloqués.
  2. Réaligner les consommateurs qui comptent `f < 1` comme une heure masquée (courbe « direct perdu », `moduleShadeReadings`), et mesurer le coût, qui est multiplié par N.
- Test à écrire d'abord : poteau 0,3 m / 8 m au sud d'un module ⇒ accès annuel strictement inférieur à celui obtenu sans le poteau.

### ACAL729 — NON COCHABLE (erreur de R2, la fonction existe)
- R2 a lu la clause `bandes`, qui appartient à ACAL721. La clause l.1226 attend « Accès solaire 82 % (année entière) · chaîne 2 · ombrage : … » en mode disposition.
- L'info-bulle existe :
  - `apps/web/src/scripts/roof-tool-pro11.ts`, l.1612-1640 : elle n'apparaît que si `ctx.layoutMode && !ctx.obstacleMode && ctx.layoutState` et que `layoutEditor.layoutPanelAt` touche un module ;
  - le div est `#rp11-ombrage-bulle`, `role="status"` (`infoBulleOmbrage.ts`) ;
  - le texte vient de `shadingUi.ts::moduleShadeTooltip` et `shadingUi.ts::teteInfoBulleModule`, et la chaîne de `ctx.affectationColoration.labelByModule`.
- Pourquoi la sonde de R2 a échoué :
  - `m2.mjs` cherche `[role=tooltip]` et `[class*=tooltip]`, ce qui ne peut pas trouver `#rp11-ombrage-bulle` ;
  - R2 n'a jamais allumé « Déplacer les panneaux ». `m2_hover_m1.png` (vue) montre la carte de chaleur, mais aucune bulle.
- Test : `shadingUi.test.ts::ACAL729 — tête d'info-bulle d'un module` (l.767, lu par son en-tête, non exécuté).
- Geste à rejouer :
  1. Expert › Panneaux › « Déplacer les panneaux ».
  2. Survoler un module et lire `#rp11-ombrage-bulle`.
  3. Refaire sans table d'affectation servie (la chaîne doit disparaître), puis sans source d'ombre (pas de chiffre).

## Arbitrages proposés
1. **ACAL441** : cocher contre la décision ACAL1340 / ACAL1821 et amender le texte l.802 : « barre depuis `couleurAccesActive` (rampe atelier bleu → or ; `solarAccessColorRGB` sur le site public) ».
2. **ACAL501** : pas de défaut ; rejouer avec un toit bas dont la provenance est saisie. En option (hors spec), un message par objet, du type « sous le niveau du toit : sans effet », éviterait la confusion de R2. La note l.1418 de `shadingUi.ts` ne le dit que par champ.
3. **ACAL500** : ouvrir un correctif moteur (ci-dessus). C'est un chiffre faux visible par le client : un accès annuel qui ne baisse pas alors qu'une ombre réelle traverse les modules.
4. **ACAL717** : en option, `f1` montre l'hôte de la courbe vide jusqu'au premier geste soleil. `rafraichirCourbeDirectPerdu` n'est appelé que depuis `refreshHeatmap` et ne se rafraîchit pas au passage en Expert. À vérifier.

## Non couvert
- Aucun test exécuté ; scene3d, environment et shadingUi ont été lus seulement.
- Captures non ouvertes : `h2_arbre_saisi.png`, `j2_poteau_sud.png`.
- La simulation ACAL500/501 utilise une géométrie de modules reconstruite à partir de `j2` et d'`i1.out`, pas le document du serveur rejoué en navigateur.
