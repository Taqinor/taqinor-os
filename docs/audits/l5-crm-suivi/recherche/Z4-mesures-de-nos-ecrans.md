# Z4 — Nos écrans de suivi, mesurés (round 3)

Fait le 27/12/2026 par l'orchestrateur, dans le navigateur intégré, sur l'ERP d'essai (compte d'essai Directeur,
données anonymisées). Lecture seule : aucune action confirmée, aucun message envoyé. Mesures prises par
`getBoundingClientRect` et `getComputedStyle`, thème sombre.

**Ce que ce fichier n'est pas.** La comparaison « à l'œil » avec des écrans de référence nommés n'a PAS été faite :
l'agent relecteur lancé pour cela n'avait pas accès au navigateur, et ma tentative précédente sur trois sites n'avait
rien donné d'exploitable. La beauté repose donc sur les mesures publiées relues (R7, Z5) et sur les chiffres
ci-dessous, pas sur un jugement de captures côte à côte. À reprendre avec la maquette : un relecteur la jugera, elle,
à côté de nos écrans actuels.

## Mesures

| Mesure | `/crm/relances` à 1440 px | `/crm/relances` à 390 px | `/crm/cockpit` à 1440 px |
|---|---|---|---|
| Lignes de la file affichées d'un coup | 364 | 364 | 393 |
| Éléments dans la page | non relevé | 14 555 | 16 004 |
| Cibles cliquables dans la page | non relevé | 3 037 | 3 662 |
| Hauteur d'une ligne | 117 px | 211 à 370 px (40 premières lignes) | 117 px |
| Boutons et liens par ligne | 7 | 7 | 7 |
| Hauteur des boutons de la ligne | 32 px | non mesurée bouton par bouton (voir correction) | 32 px |
| Haut de la première ligne de la file | 952 px (sous l'écran de 900 px) | 1 545 px (deuxième écran) | 1 713 px (deuxième écran) |
| Débordement horizontal | 0 | 0 | 0 |
| Cibles de moins de 32 px de haut | non relevé | 0 | 158 |

Dans une ligne (1440 px) : 3 styles de texte (16 px normal, 12 px normal, 12 px demi-gras), 5 couleurs de texte,
5 fonds. Les 7 cibles : le nom du lead (lien de toute la largeur), Appeler, WhatsApp, Reporter, Pièce reçue, Sauter,
Fait.

Ordre des titres de `/crm/cockpit` à 1440 px (position du titre depuis le haut) : Contrôle du suivi 310 ; Objectifs,
ROI par source, SLA premier contact 552 ; Où en est la chaîne 1 120 ; À faire aujourd'hui 1 486 ; puis, après la file
entière, Premier contact & cadences 74 170 ; Liste froide 74 601 ; Portefeuille de comptes 78 841. La page mesure
donc environ 79 000 px de haut, dont environ 72 700 px pour la file.

À 390 px sur `/crm/cockpit`, la file n'était pas encore chargée 5 secondes après l'ouverture (0 ligne mesurée) : je
n'ai pas attendu plus, donc pas de mesure de ligne pour ce cas.

## Ce que ces chiffres disent, à côté des repères relus

| Repère (source relue) | Nous | Écart |
|---|---|---|
| Ligne de liste de 24 à 64 px (Carbon, R6 ; 64 px publié pour deux lignes de texte, Z5) | 117 px à 1440, 211 px et plus à 390 | presque le double sur ordinateur ; une seule ligne par écran de téléphone, deux au mieux |
| Notre propre module Tâches : ligne 52 px, cible 44 px (Z5) | ligne 117 px, boutons 32 px | le suivi ne suit pas le gabarit maison |
| Cible tactile de 44 pt ou 48 dp (R6) | 32 px sur ordinateur ; à 390 px, 5 cibles sur 3 037 sous 44 px | presque tenu au téléphone, pas sur ordinateur tactile |
| La file est ce qu'on vient faire (brief ; 2 313 gestes en 90 jours) | première ligne à 952, 1 545 ou 1 713 px | jamais visible à l'ouverture |
| 2 actions visibles (R6) ou 4 (R7), non tranché (Z5) | 6 boutons plus le nom | au-dessus des deux |
| Liste longue : ne pas tout dessiner | 364 à 393 lignes, 14 000 à 16 000 éléments | tout est dessiné d'un coup |

## Thèmes nouveaux par rapport à R6 et R7

Trois : (1) la file entière est dessinée d'un coup (poids de la page, et les blocs placés après elle sont à 74 000 px) ;
(2) la hauteur de ligne double au téléphone ; (3) la file n'est visible à l'ouverture sur aucun des trois cas mesurés.

## Correction du 27/12 (après relecture de la feuille de style par l'auteur de la synthèse)

J'avais écrit « boutons de 32 px, y compris à 390 px ». C'est faux : à 390 px, ma mesure dit seulement que la plus
petite cible fait 32 px et que 5 cibles sur 3 037 sont sous 44 px. Une règle générale de la feuille de style impose
déjà 44 px aux boutons sur écran tactile. Les boutons de la ligne font donc très probablement 44 px au téléphone ; je
ne les ai pas mesurés un par un. À refaire sur un vrai téléphone.
