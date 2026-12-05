# Vérification des preuves P22 (relecteur d'écran) — 2026-12-05

Objet : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P22.md`. La pile servait 2a28c75b2. Le code est relu à la tête de `dev-lot13` (e37bdbdf4, la même que HEAD de ce worktree : `git rev-parse HEAD dev-lot13`). Captures et scripts : `C:/dev/taqinor-pile-revue/tmp/preuves/P22/`. Lecture seule : aucun fichier produit n'a été modifié.

## Constat transversal (il pèse sur 1501, 1515 et 1981)
Le relecteur a tout joué en mode **Expert** : sur toutes les captures, « Expert » est enfoncé et le panneau de droite est celui du constructeur (`rp9-*`). Or `frontend/src/features/calepinage/atelier/parcoursGuide.js::ecranCoque` fait `if (expert) return null` : l'écran guidé `EtapePanneaux.jsx` n'est **pas monté** en Expert. Il porte la puce en haut à gauche (`PuceResume`, `.cal-pan-puce { top: 16px; left: 16px }` dans `52-etape-panneaux.css`, commentaire « ACAL1515 ») et la légende titrée « Ensoleillement de chaque panneau » (`EtapePanneaux.jsx::LegendeSoleil`, ligne 592). Les clauses « étape Panneaux / pastille / titre de la légende » des tâches 1501, 1515 et 1981 n'ont donc pas été jouées sur le bon écran.

Autre point commun : les seuils et les poses n'ont **jamais été enregistrés puis rouverts** (la trace dit : « Le seuil 98 sur 307 n'a pas été enregistré »). Les clauses de persistance ne sont donc pas prouvées.

## Verdicts, clause par clause

### ACAL1526 — NON COCHABLE
| clause | preuve | tient ? |
|---|---|---|
| seuil 98 : la note dit la pose dessinée (« n posés / m cible ») | Texte DOM cité par la trace pour 307 : « 0 posés / 8 cible … Aucun module : le seuil … a écarté les 6 emplacements ». `s_307_apres98.png` ne montre pas la note : le panneau est défilé jusqu'au champ du seuil et seul le toast est visible. Aucun journal de `s.mjs` n'a été conservé. | partiel (texte seul, sans capture) |
| plus « il reste de la place sur le toit » | même texte | oui |
| « N emplacements écartés par le seuil » quand la pose n'est que **rognée** (le cas du plan : 3 sur 6) | Pas joué. Sur 307 le seuil écarte tout (le message vient de `motifPanVide.ts:99`, pas de la branche ACAL1526 de `optimizer.ts::syncNeedControl`). Sur 286 il n'écarte rien. | non joué |
| identique après enregistrement et réouverture | Pas joué | non |

Geste à rejouer : prendre un pan où le seuil écarte une **partie** des emplacements (cheminée plus basse, ou seuil 97), mettre « Accès solaire minimal » à 98, puis capturer la note en 1440 × 900 avec la note à l'écran. Ensuite « Enregistrer », recharger, rouvrir Expert > Panneaux et capturer de nouveau. Attention : l'observation (a) ci-dessous laisse prévoir un écart à la réouverture.

### ACAL1530 — NON COCHABLE
| clause | preuve | tient ? |
|---|---|---|
| Given seuil 98 **enregistré** | Non enregistré | non |
| le bloc « Personnaliser la disposition » est présent | `w_286_deplacer.png` montre bien le bloc, mais sur 286, où le seuil n'écarte rien : ce n'est pas le cas visé. Sur 307 (pose à 0), seule la regex `perso` de `s.mjs` le dit, sans capture du bloc. | non prouvé sur le cas |
| s'il ne peut pas servir, une phrase dit pourquoi | Non lu. Le code prévoit la phrase : `layoutEditor.ts:1266` (bloc gardé tant que `layoutPlan && closed`) et `direPoseIndisponible`. | non joué |
| même état à la réouverture | Non joué | non |

Geste à rejouer : sur 307, seuil 98, « Enregistrer », recharger, Expert > Panneaux, puis défiler jusqu'à « Personnaliser la disposition ». Capturer le bloc **et** sa phrase.

### ACAL1533 — NON COCHABLE
| clause | preuve | tient ? |
|---|---|---|
| on **clique** la ligne Portrait | Aucun clic : les lignes ont seulement été lues | non joué |
| nombre annoncé = nombre posé après le clic | — | non |
| la ligne marquée est la pose affichée | — | non |
| la marge de rive ne change pas | — | non |

Geste à rejouer : prendre un pan avec cheminée (relevé sur place) où **les deux** sens posent plus de 0 panneau. Capturer les deux lignes, cliquer « Portrait : n panneaux », puis relire le nombre posé, la ligne en gras et « Marge de rive ». Prendre les captures avant et après le clic. Défaut vu au passage, voir (b2).

### ACAL1501 — NON COCHABLE
| clause | preuve | tient ? |
|---|---|---|
| la pastille de l'étape Panneaux lit le même kWh/an avant, après rechargement et à +15 s | `o5.mjs` ne lit **aucune** pastille (il lit l'ombrage, l'accès, les estimations et la note). Le « — » vient de `r_291_t0.png` : c'est la case « PRODUCTION » de la carte Expert d'un autre calepinage (291), pas la puce de l'étape. | non prouvé |
| un obstacle haut garde son ombre au rechargement | `o5.log` (307, cheminée de 3 m) : « Ombrage … −4 % de production annuelle » et « moyenne du pan 97,1 % sur 6 module(s) » identiques avant enregistrement, après rechargement et à +15 s | oui (texte DOM) |
| deux estimations de nature différente ne portent pas la même étiquette | Non examiné | non |
| bande « Année 1 » capturée | Absente des captures | non |

Le critère d'ACAL1501 a vieilli. La puce ne montre plus l'estimation du navigateur : elle montre « Production · conception » (servie) ou la raison de son absence (`EtapePanneaux.jsx::PuceResume`, ACAL2022/M5). Après la pile, b99a5d2cc (absent de 2a28c75b2, `git merge-base --is-ancestor` → NOT) fait lire à la case Expert « Production » la simulation à jour. Le « ≈ 1 883 » du plan ne peut donc plus s'afficher tel quel.

Geste à rejouer : sur 307 en **Guidé**, étape Panneaux, lire la puce en haut à gauche avant d'enregistrer, après « Enregistrer » et rechargement, puis à +15 s. Capturer aussi la bande « Année 1 ».

### ACAL1515 — NON COCHABLE
| clause | preuve | tient ? |
|---|---|---|
| chaque panneau teinté par son accès (jaune → gris-bleu) | 286 : tous les panneaux passent du bleu au jaune de façon uniforme, pour des accès de 95 à 99 % (`l2_286_ete.png`), donc aucun écart de teinte n'est visible. 291 : panneaux crème avec et sans carte (`l2_291_1.png`). La teinte **par panneau** n'est pas montrée. | non prouvé |
| Hiver et Été gardent leur état | aria-pressed et date 20/12 ↔ 20/06, la carte reste active (`l2_286_0.png`, `l2_286_ete.png`) | oui |
| la pastille est en haut à gauche | Jouée en Expert, où elle n'existe pas (voir le constat transversal) | non joué sur le bon écran |
| la légende « Ensoleillement de chaque panneau » | idem : le titre est le bouton de `LegendeSoleil`, en Guidé | non joué sur le bon écran |

Geste à rejouer : en **Guidé**, étape Panneaux, sur un pan dont l'accès s'étale vraiment (cheminée de 3 m à 1 m des modules, pour que le moins bien placé passe sous 80 %). Cliquer le titre « Ensoleillement de chaque panneau », puis Hiver, puis Été. Capturer en 1440 × 900 à côté de `Panneaux.dc.html`.

### ACAL1981 — NON-JOUEE, montage minimal
Calepinage neuf, en **Guidé**, étape Panneaux, panneaux posés sans aucun obstacle à hauteur (aucun accès servi). Lire `[data-testid=cal-carte-soleil]` : ni dégradé ni bornes. Le titre-bouton reste par conception (test `EtapePanneaux.test.jsx:1097`), à juger contre le « pas de légende » du plan. Ajouter ensuite une cheminée avec une hauteur, cliquer le titre : le dégradé revient. Prendre deux captures.

### ACAL1519 — NON-JOUEE, montage minimal
Prendre 286 : il porte 2 zones + un champ au sol + une ombrière, donc le bloc « Total — toutes les zones » existe. Lancer d'abord une simulation à l'étape Résultats, sinon aucun « kWh/an » ni « MAD/an » ne s'affiche. Ensuite Expert > Panneaux, colonne forcée à **280 px** (la trace n'a vu que 384 px). Capturer les retraits, le bandeau des quatre chiffres de « Déplacer les panneaux » (bouton activé) et le bloc Total.

## Observations à confirmer

### (a) En-tête « 6 panneaux » pour 0 posés — CONFIRMÉ (307) ; « 49 panneaux » sur 286 — FAUX
- **307, défaut réel.** `scene3d.ts::renderScene` ne met à jour `ctx.layoutPlan`, `ctx.layoutOptimalCount` et `ctx.layoutState` que si `occupiedSet` est absent (lignes 2390-2397). Dès qu'un seuil écarte des emplacements, `poseSousSeuil` rend un `occupied` (`optimizer.ts:545-553`), passé à `renderScene` par `renderConfig` (l. 710) et par le chemin vivant (l. 860). `layoutOptimalCount` garde alors la pose d'avant le seuil (6). `prefill.ts::serializeLayout` exporte les `count` premières cellules de ce compte périmé (l. 963, 989-990). `constructeur.js::lirePoseDocument` → `surfacePose.js::totalPose` → `projet.js::sousTitrePose` affiche « 6 panneaux ».
  - Le même document sérialisé explique « 97,1 % sur 6 module(s), dont 6 sous le seuil » dans `s_307_carte.png`, avec 0 module dessiné.
  - Risque déduit du code, **non exécuté** : `hydratation.ts:293` enregistre ce même `serializeLayout`. Enregistrer avec le seuil écrirait donc 6 panneaux au document alors que 0 sont dessinés. Si c'est vrai, l'écart touche le chiffre du devis et la clause de persistance d'ACAL1526.
  - Correction la plus petite : dans `renderScene`, distinguer un rendu d'optimiseur **avec** occupation sous seuil d'un rendu de disposition personnalisée. Par exemple, le seuil passe un drapeau, et l'on pose `layoutPlan` et `layoutOptimalCount = occupied.size` avec `layoutState = createLayoutState(...)` sur les cellules retenues. Ajouter un test rouge dans `prefill.roundtrip.test.ts` ou `optimizer.test.ts` : « seuil qui écarte tout ⇒ `zones[].geometry.count === 0` ».
  - Couverture par un lot : aucune. `git log 2a28c75b2..dev-lot13` sur `optimizer.ts`, `scene3d.ts` et `prefill.ts` ne montre que abb4953c5, b99a5d2cc et 7acb9bf8f, qui ne touchent pas ce chemin. Aucune tâche du plan ne cite `layoutOptimalCount`.
- **286, pas un défaut.** D'après `lay_286.json`, la zone area-2 compte 5 panneaux (3,55 kWc), le champ au sol TERRAIN 28 × 710 Wc et l'ombrière OMBRIERE 16 × 710 Wc : 5 + 28 + 16 = 49 et 3,55 + 19,88 + 11,36 = 34,79 kWc. C'est le compte de tout le site voulu par T4-U4-016 (`surfacePose.js::totalPose`). Le chiffre est exact ; seule la carte ne dessine que le pan.

### (b) Paysage à 99 % proposerait 5 panneaux, la pose retenue est 0, le message ne le dit pas — CONFIRMÉ par lecture
- Cause : `optimizer.ts::liveResolveFlat` choisit le gagnant (ici portrait) **avant** le seuil. `poseSousSeuil(grid)` n'est appliqué qu'au gagnant (l. 858). `lignesSensDePose` chiffre bien l'autre sens sous seuil (5 en paysage). Le motif `motifPanVide.ts:99` (« Aucun module : le seuil … a écarté les N emplacements ») ne parle que des emplacements écartés. Résultat : la pose automatique tombe à 0 alors qu'un autre sens en tient 5.
- Correction la plus petite : quand le motif du pan vide est le seuil et que `lignesSensDePose` donne n > 0 pour l'autre sens, ajouter « — en Paysage, n tiennent au-dessus du seuil » (une ligne dans `syncNeedControl` ou `causeDuPanVide`). La correction de fond, faire que le solveur tienne compte du seuil, est plus large.
- Couverture par un lot : aucune tâche 12-13 ne la couvre. ACAL1533 porte seulement sur le chiffre obtenu après le clic.
- **(b2) Défaut voisin** : « Portrait : 0 panneaux, accès solaire moyen 0 % ». `orientationOmbre.ts::lignesSensDePose` fait `acces = vus.length ? … : 0`, et ce « 0 % » est une moyenne sur zéro module, une valeur inventée. L'en-tête du même fichier promet pourtant « aucune valeur par défaut ». Correction : `acces: null` quand `vus.length === 0`, et `afficherSensDePose` écrit « aucun module » au lieu du pourcentage.

### (c) ACAL1515 : titre et pastille absents — NI DÉFAUT NI REMPLACÉ
Les deux existent à la tête de `dev-lot13` dans l'écran guidé : `EtapePanneaux.jsx::LegendeSoleil` (titre-bouton « Ensoleillement de chaque panneau ») et `PuceResume` (`.cal-pan-puce`, haut gauche, `52-etape-panneaux.css`). Le relecteur les a cherchés en Expert, où `ecranCoque` ne monte pas cet écran. Il faut rejouer en Guidé (geste ci-dessus).

## Non couvert
- Aucune réexécution sur la pile : les verdicts reposent sur les captures, `o5.log`, `lay_286.json`, les scripts et le code.
- Le risque d'enregistrement de (a) est une déduction du code, sans test exécuté.
- Le nombre de panneaux en paysage (5) n'a pas été recalculé.
