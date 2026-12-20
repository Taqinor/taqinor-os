# Lot P5 — carte des rejeux (dalle en 3D, obstacle, pièces au téléphone)

Deux scripts, un module d'outils (`lotP5-outils.mjs`, importé, jamais lancé). Tous importent `./_commun.mjs` (connexion par l'écran,
journal `.jsonl`, captures, gardes). Lecture seule : aucun brouillon, aucune écriture, aucun envoi. La seule « action » est la caméra
de la carte (Plan / 3D / cap) et la navigation du rail d'étapes. Le texte de chaque tâche est celui de
`docs/plans/PLAN_AUDIT_CALEPINAGE.md` (ligne complète lue) ; chaque clause rejouée reprend sa phrase (Given / When / Then,
« Preuve en direct », notes datées).

Commandes (le compte, son mot de passe et l'adresse sont des variables d'environnement, jamais dans un fichier) :

```
COMPTE=… MOT_DE_PASSE=… BASE_FRONT=… SORTIE=… NAVIGATEUR=chromium node e2e/rejeux/lotP5-dalle-obstacle-3d.mjs
COMPTE=… MOT_DE_PASSE=… BASE_FRONT=… SORTIE=… NAVIGATEUR=chromium node e2e/rejeux/lotP5-telephone.mjs
COMPTE=… MOT_DE_PASSE=… BASE_FRONT=… SORTIE=… NAVIGATEUR=webkit   node e2e/rejeux/lotP5-telephone.mjs
```

## Script A — `lotP5-dalle-obstacle-3d.mjs` (bureau 1440 × 900, Chromium, WebGL requis ; thème clair puis sombre)

Dossiers : `CALEPINAGE_DALLE_1` (1980), `CALEPINAGE_DALLE_2` (2046), `CALEPINAGE_OBSTACLE_3D` (2046).

| Tâche | Clause rejouée | Mesure | Verdict automatique |
|---|---|---|---|
| ACAL2069 | « Given le calepinage … en vue Plan When on regarde le bord haut du toit Then aucune bande sombre sous le trait or », clair et sombre, sur 1980 et 2046 | bord haut = plus haute arête quasi horizontale des pans du document projetés par la carte ; 4 colonnes (20, 40, 60, 80 %) ; pixels de la capture décodée (PNG, `node:zlib`) : trait or repéré à sa teinte, dalle = 75e centile des lignes 9 à 20 sous le trait, « bande sombre » = ligne des 8 sous le trait à moins de 65 % de la dalle ; épaisseur et contraste dans `texte_lu` (le lot 47 notait 71 contre 182 en clair, 37 contre 128 en sombre) | PASS = trait or trouvé et 0 ligne sombre ; FAIL sinon ; NON_PROUVE si le bord est recouvert par une pièce de l'écran (moins de 2 colonnes libres) ou si le trait or n'est pas repéré |
| ACAL2069 | « la 3D garde ses ombres » | part de pixels sombres (< 60 % de la médiane) dans l'emprise du toit, 3D contre Plan | PASS seulement si la 3D compte au moins 2 points de plus que le Plan ; sinon NON_PROUVE avec les parts (mesure d'ordre, à juger sur la capture) |
| ACAL2143 | « on relève la position enregistrée de l'obstacle, son appartenance au contour » (obstacle « 1,3 × 1,3 m ») | `GET layout/` : centre de l'obstacle contre le pan qui le porte, les autres pans et `outline` | PASS = posé dans son pan ; FAIL = hors de son pan |
| ACAL2143 | « le nombre d'étiquettes, la source de chacune (calque de la carte ou `makeDimSprite`) », sous deux angles (cap puis cap + 90°) | sprites 3D : crochet `window.__rp9EtiquettesEcran()` ; cotes de la carte : calque `rp9-obs-label` (`queryRenderedFeatures`, visibilité, `text-opacity`) ; formes : calque `rp9-obs` | PASS = exactement une étiquette par obstacle ; FAIL = plus ou moins ; chaque source est dite dans `texte_lu` |
| ACAL2143 | « l'altitude de la boîte » | estimation indirecte (décalage écran de l'étiquette, échelle, inclinaison) | toujours NON_PROUVE (voir plus bas) |

## Script B — `lotP5-telephone.mjs` (390 × 664 tactile, puis 820 × 1180 pour ACAL2118 ; Chromium ET WebKit)

Dossiers : `CALEPINAGE_LEGENDE` (2030), `CALEPINAGE_PASTILLE_1` (1980), `CALEPINAGE_PASTILLE_2` (2197), `CALEPINAGE_RACCORDE` (2004),
`CALEPINAGE_COTE_CACHEE` (2204), `CALEPINAGE_PILE_1` (2206), `CALEPINAGE_PILE_2` (2161), `CALEPINAGE_BARRE` (2163).
Mesure : `getBoundingClientRect` de chaque pièce de la coque (rognée par les ancêtres qui coupent), paires dont les boîtes se coupent
(l'une ne contient pas l'autre) en px², `scrollWidth` / `clientWidth` / `title` pour les textes coupés, couverture du toit par les pans du
document projetés (aire et sommets). Principe du relevé du lot 49, au format des rejeux.

| Tâche | Dossier, taille, étape | Paires et valeurs lues |
|---|---|---|
| ACAL1982 | 2030, 390 × 664, Panneaux | légende (196 × 86) et note « Imagerie satellite indisponible » : aire et sommets du toit qu'elles couvrent |
| ACAL2114 | 1980 et 2197, 390 × 664, Toit / Panneaux / Électrique | pastille × barre d'outils ; sommets du toit couverts ; Panneaux : pastille × « Ensoleillement de chaque panneau », « Hiver », « Lire la journée », titre d'étape, bouton d'étape suivante ; Électrique : pastille entière (scrollWidth ≤ clientWidth ou title entier), pastille × actions de la carte, « Raccorder automatiquement », « Modifier une chaîne », titre, bouton d'étape suivante, zoom × actions |
| ACAL2138 | 1980, 390 × 664, Panneaux | pastille entière ou title entier ; carte résumé : ses valeurs chiffrées visibles (`elementFromPoint`), aucun recouvrement |
| ACAL2121 | 2030, 390 × 664, Panneaux ; 2204 en note | cote « 1,3 × 1,3 m » (crochet `__rp9EtiquettesEcran`) contre les contours des calques `rp9-obs*` projetés (points du trait dans la boîte, marge de la demi-largeur du trait) ; 2204 : pièces qui recouvrent la cote |
| ACAL2122 | 2206, 2161, 2030, 390, Toit puis Panneaux | zoom +, zoom −, plein écran, boussole × consigne, « Annuler », et « Été » à l'étape Panneaux |
| ACAL2118 | 2004 à 390 × 664 ; 1980 à 820 × 1180, Raccordement | à 390 : poignée du tiroir × « Voir les résultats », « 1 × 6 panneaux » × « 5 kW », zoom, « Couleurs des chaînes », « Chaîne 1 · entrée 1 », note satellite × actions de la carte ; à 820 : « Placer l'onduleur » × « Tension… forte chaleur », « Courant… » × « Voir les résultats », note satellite × « Raccorder automatiquement », « aucun cheminement tracé sur ce plan » × zoom + ; aux deux tailles : toutes les paires entre les pièces de l'étape, cote 1,3 m, textes coupés sans title |
| ACAL2142 | 2163, 390 × 664, Toit | `scrollLeft`, `scrollWidth`, `clientWidth` de la barre d'outils et position de « Rétablir », avant et après un glissement tactile (Chromium : CDP `Input.synthesizeScrollGesture`, source tactile) ; WebKit : molette (essayée, refusée en iPhone) et défilement par programme, jamais PASS |

Ordre : les 390 × 664 d'abord, puis le passage à 820 × 1180 (ACAL2118) en dernier ; le script rend la taille à 390 × 664 ensuite.

## Ce qui n'est pas automatisable (et pourquoi)

- ACAL2142, « un geste au doigt amène « Rétablir » dans l'écran » sous WebKit : Playwright WebKit n'a ni balayage tactile ni accès CDP ;
  le passage WebKit relève scrollLeft et la place de « Rétablir » après molette et défilement par programme, verdict NON_PROUVE. Le
  geste réel reste à faire sur un vrai iPhone (réserve déjà posée par le plan au lot 44). Sous Chromium le geste tactile est CDP, pas WebKit.
- ACAL2143, « l'altitude de la boîte » : aucun crochet n'expose la scène 3D (`scene3d.ts` n'est pas lisible depuis la page) ; l'altitude se juge sur les
  deux captures 3D ; l'estimation du script est grossière (sans perspective) et ne décide pas.
- ACAL2069, « la 3D garde ses ombres » : l'ombre des faces n'a pas de mesure exacte ; la part de pixels sombres est un indice, la capture tranche.
- ACAL2118 à 390 sur 2004 : « un calepinage raccordé » ; le raccordement doit déjà exister sur la copie de revue (le script n'écrit rien :
  sans « Chaîne n » lue, NON_PROUVE).
- ACAL2114 : les gestes de tracé de 2223 et 2224 (« Coin 2 placé… » sur la barre d'outils) demandent de tracer un contour : écriture, hors script.
- ACAL2121 : un repère rouge dessiné comme icône ponctuelle n'est pas mesuré (seuls les contours des calques `rp9-obs*` le sont).
- Jugement visuel (lisibilité, « se lit sans trait dessus ») : le script mesure des boîtes et des pixels ; la capture de chaque
  preuve est jointe pour la relecture.
