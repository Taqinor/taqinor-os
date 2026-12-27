# B2 — Règles de dessin d'une interface dense et belle, et feuille de style proposée pour la file

Lecture du 27/12/2026. 4 recherches sur 25, 39 pages lues sur 40. Seul ce fichier est écrit dans le dépôt.
R6, R7 et Z5 ne sont pas refaits.

## 0. En bref : pourquoi la maquette n'est « pas assez jolie »

Mesuré dans `maquette/maquette-suivi.html`, et vu sur deux captures (clair et sombre, 1440×900) faites pour ce rapport.

| Constat | Mesure | Cible |
|---|---|---|
| Des boîtes partout | environ 40 boutons encadrés visibles d'un coup (8 lignes × 5) | 1 bordure au plus par ligne (B2) |
| Trop de tailles de texte | 16 tailles, de 11 à 22 px | 5 (T1) |
| Trop de graisses | 400, 500, 600, 650, 700 | 3 (T3) |
| Rayons disparates | 2, 4, 6, 7, 8, 9, 10, 12, 16, 20, 28, 99 px | 4 (P3) |
| Trois polices | Hanken Grotesk, Archivo, Noto Sans Arabic | 2 (T9) |
| Beaucoup de traits | 30 déclarations de bordure 1 px | moins de traits, plus d'espace (E4) |
| En sombre, les boutons crient | les cadres des boutons ont la même force (`#5a6488`) que les traits de la liste | bordure sur un seul bouton (B2) |

À l'œil aussi : trois lignes de texte (contrôle, équipe, ordre) passent avant la liste, et les colonnes de boutons à largeur
fixe font de grandes cases vides. Les bandeaux bleu nuit en haut et en bas sont l'outillage de la maquette, pas l'ERP ; ils
pèsent peut-être dans le jugement du fondateur (hypothèse, non vérifiée).

Déjà bon, à garder : un seul bouton plein (la ligne choisie), aucune action cachée au survol, chiffres alignés, contraste.

## 1. Comment lire les preuves

- **lue** : texte de la page reçu et relu dans cette session (HTML, JSON ou fichier source officiel).
- **R7 / Z5** : page lue par ces rapports, non rouverte ici.
- **extrait** : résultat de recherche seulement ; ne fonde rien seul.
- **n** : nombre d'organisations indépendantes qui portent la règle. Vercel et Geist comptent pour une. **n < 3 est signalé
  par « faible »**. **goût** : choix d'esthétique, non prouvé.
- Tout est reformulé. « Crénage » (ajustement de paires de lettres) reste celui de la police ; les chiffres publiés portent
  sur l'interlettrage.

| Code | Source | État |
|---|---|---|
| LIN24 | https://linear.app/now/how-we-redesigned-the-linear-ui (28/03/2024) | lue |
| LIN26 | https://linear.app/now/behind-the-latest-design-refresh (12/03/2026) | lue |
| VER | https://vercel.com/design/guidelines | lue |
| GEI | https://vercel.com/geist/colors · https://vercel.com/geist/typography (Vercel) | lues |
| STR | https://stripe.com/blog/accessible-color-systems | lue |
| PRI | https://primer.style/product/getting-started/foundations/typography/ · …/color-usage/ · https://primer.style/product/components/button/guidelines/ | lues |
| POL | https://raw.githubusercontent.com/Shopify/polaris/main/polaris-tokens/src/themes/base/font.ts · …/shadow.ts · …/src/size.ts | lues (jetons) |
| ATL | https://atlassian.design/foundations/elevation · …/typography · …/radius | lues |
| CAR | dépôt officiel carbon-website : `data-table/style`, `button/usage`, `elements/color`, `elements/motion` (raw.githubusercontent.com/carbon-design-system/carbon-website/main/src/pages/…) | lues |
| APP | https://developer.apple.com/design/human-interface-guidelines/ typography, dark-mode, color, buttons (lues par leurs données JSON `…/tutorials/data/design/…`) | lues |
| MAT | material-components-android : `docs/theming/Motion.md`, `Color.md`, `docs/components/List.md` | lues |
| RAD | dépôt officiel radix-ui/website : `understanding-the-scale.mdx`, `composing-a-palette.mdx` | lues |
| RUI | https://refactoringui.com/ (page de vente : une astuce en clair et la table des chapitres) | lue (partielle) |
| RUIm | article « 7 practical tips… » (Medium) : le site refuse les lecteurs automatiques (403), non contourné | extrait |
| INT | https://rsms.me/inter/ | lue |
| IBM | https://www.ibm.com/design/language/typography/typeface | lue |
| DUB | https://designsystem.dubai.ae/foundations/typography | lue |
| W3C | …/WAI/WCAG22/Understanding/contrast-minimum.html · non-text-contrast.html (lues) ; use-of-color, animation-from-interactions, bidi (R7/Z5) | lues / R7 |
| APCA | https://github.com/Myndex/SAPC-APCA « APCA in a Nutshell » et https://github.com/Myndex/apca-w3 (constantes) | lues |
| NNG | https://www.nngroup.com/articles/animation-duration/ (lue) ; data-tables (R7/Z5) | lue / R7 |
| CF | https://cloudfour.com/thinks/the-math-behind-nesting-rounded-corners/ (26/10/2022) | lue |
| MDN | https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion | lue |
| MES | mesure faite dans cette session sur nos fichiers | mesure |

## 2. Les règles (45)

### 2.1 Typographie

| N° | Règle | Valeur | Pourquoi | Sources (n) |
|---|---|---|---|---|
| T1 | Une échelle fermée de tailles | 5 : 12, 13, 15, 17, 22 px | 16 tailles ne font plus de niveaux, seulement du bruit | APP, ATL, GEI, RUI (4) ; le nombre 5 = goût |
| T2 | Hiérarchiser par graisse et couleur avant la taille | nom 15/600 texte fort ; phrase 13/400 texte 2 | deux lignes restent dans 56 px et l'œil trie sans grossir | APP, RAD (deux niveaux de texte), RUI, RUIm (3) |
| T3 | Trois graisses, rien sous 400 | 400, 500, 600 | les graisses fines se lisent mal en petit ; le gras partout n'accentue plus rien | APP, ATL (3 graisses, gras avec parcimonie), RUIm (3) |
| T4 | Tailles planchers | texte utile ≥ 13 px sur ordinateur ; 12 px pour l'accessoire ; champs ≥ 16 px au téléphone | repères publiés : macOS 13 par défaut et 10 mini ; iOS 17 et 11 ; Atlassian 14, 12 rarement ; Carbon 14 | APP, ATL, CAR, VER (4) |
| T5 | Interligne serré pour une ligne, aéré pour un paragraphe, calé sur 4 px | 12/16, 13/20, 15/20, 17/24, 22/28 ; ≥ 1,5 pour le script à lire | alignements réguliers d'une ligne à l'autre | PRI, ATL, APP, DUB (4) |
| T6 | Chiffres à largeur fixe pour heures, comptes, montants | `font-variant-numeric: tabular-nums` | les colonnes ne dansent pas | VER, INT (2, faible). Hanken les a déjà tous à 560/1000, de 400 à 650 (MES) |
| T7 | Pas d'interlettrage ajouté au corps ; resserrer seulement les titres | 0 de 12 à 17 px ; −0,01 em à 22 px | les tables publiées dépendent de chaque police : SF resserre dès 13 px, Dubaï écarte de 1 à 2 % les petits corps | APP, POL (2, faible) ; DUB dit le contraire pour les petits |
| T8 | Juger la taille par la hauteur d'x, pas par le nombre | Hanken : x = 0,493 em, sous la référence APCA de 0,52 | à 13 px, Hanken paraît environ 5 % plus petit que la police de référence : ne pas descendre | APCA + MES (1, faible) |
| T9 | Deux polices au plus : une d'interface, une pour l'arabe | Hanken Grotesk + Noto Sans Arabic ; Archivo retirée de cet écran | trop de familles brouillent la hiérarchie | APP (1, faible) ; le nombre 2 et le retrait d'Archivo = goût |
| T10 | L'arabe à côté du latin : lié, isolé, non rétréci | interlettrage 0 ; `dir="auto"` ou `bdi` ; interligne ≥ 1,5 en paragraphe ; taille à vérifier à l'œil (l'arabe paraîtrait plus petit : extrait seulement) | les lettres se lient et la ponctuation se réordonne | W3C, DS des Émirats (R7, confirmé Z5, qui relève un conseil de 16 px mini) (2, faible) |
| T11 | Longueur de ligne bornée | phrase ≤ 80 caractères | au-delà l'œil perd le retour | PRI, DUB (2, faible) |

Pourquoi ces polices existent : **Inter** a une grande hauteur d'x, des détails qui renforcent le contraste en petit et des
chiffres tabulaires (INT) ; **SF** ajuste dessin et interlettrage selon la taille (APP) ; **IBM Plex** est la police de marque
d'IBM et couvre l'arabe (IBM). **Geist** : sa page de présentation n'a pas pu être lue (nom non résolu). Aucune de ces raisons
n'impose de quitter Hanken.

### 2.2 Couleur

| N° | Règle | Valeur | Pourquoi | Sources (n) |
|---|---|---|---|---|
| C1 | Neutres teintés, jamais un gris pur | une seule teinte (le bleu nuit, ≈ 270°), faible saturation | les gris teintés vers la marque unissent l'écran ; trop saturés en sombre, ils jurent avec les couleurs d'état | RAD, RUI, VER, LIN26 (gris plus chaud et moins saturé) (4) |
| C2 | Chaque niveau de la palette a un seul métier | fonds, survol et appui, traits, textes (2) | on ne choisit plus une couleur « à l'œil » | RAD (12 niveaux), GEI, PRI (3) |
| C3 | En sombre, plus haut = plus clair ; pas de noir pur | page < carte < flottant < survol < sélection | l'ombre se voit mal sur fond sombre | ATL, CAR, APP, MAT (tons de surface 4, 6, 10, 12, 17, 22) (4) ; noir pur écarté : Superhuman (R7) |
| C4 | Ce qui flotte garde une ombre, même en sombre | menu, feuille, bandeau : surface plus claire **et** ombre | l'un sans l'autre détache mal. Corrige l'idée « pas d'ombre en sombre » | ATL (1, faible) |
| C5 | Un seul accent, avec un budget | l'or : le bouton plein et la marque de la ligne choisie, rien d'autre | un accent partout n'attire plus | APP, CAR, LIN24 (bleu d'habillage réduit) (3) |
| C6 | Une couleur, un sens | l'or ne dit jamais « attention » | sinon action et alerte se confondent (défaut déjà vu, R7-36) | APP, PRI, RAD (3) |
| C7 | Trois couleurs d'état, en texte et icône | retard rouge, fait vert, « le client attend » bleu ; **pas d'ambre** | évite le sapin de Noël et l'ambre trop proche de l'or ; jamais la couleur seule | VER, W3C 1.4.1, RUI (3) ; le nombre et l'abandon de l'ambre = goût |
| C8 | Ce qui n'est pas urgent recule | navigation et repères plus pâles ; une seule zone forte, la file | tout ne mérite pas le même poids | LIN26, APP, Few (R7) (3) |
| C9 | Contraste des textes | ≥ 4,5:1 ; ≥ 3:1 dès 24 px, ou 18,5 px gras ; sans arrondir | norme exigible | W3C, APP (4,5 mini, 7 visé en petit), STR (3) |
| C10 | Texte secondaire : un seul niveau pâle, et pas trop | APCA Lc ≥ 60 ; 75 visé à 15 px ; APCA n'est pas une norme | WCAG 2 juge mal les couples sombres | APCA, RAD (textes à Lc 60 et 90), VER (3) |
| C11 | 3:1 seulement pour le trait qui est le seul indice ; un bouton avec texte peut n'avoir aucune bordure | champ, case : 3:1 ; séparateur décoratif : APCA Lc ≥ 15 | libère le dessin des boîtes | W3C 1.4.11 (norme) ; Lc 15 : APCA (1 chacune) |
| C12 | Composer la palette dans un espace perceptif | LCH ou OKLCH | à clarté égale, les teintes paraissent égales et le contraste est prévisible | STR, LIN24 (2, faible). Nos jetons sont déjà en OKLCH |

### 2.3 Espace et rythme

| N° | Règle | Valeur | Pourquoi | Sources (n) |
|---|---|---|---|---|
| E1 | Une grille de 4 px | 4, 8, 12, 16, 24, 32 | un rythme se voit, même sans le savoir | POL, PRI, ATL (R7) (3) |
| E2 | Hauteur de ligne fixe | 56 px : 8 + 20 + 20 + 8 | entre les paliers publiés 48 et 64 (Carbon réserve 64 à deux lignes de contenu) | CAR (1, faible) ; 56 = goût. Le module Tâches fait 52 (`--tch-ligne-h`) |
| E3 | Plus proche = même groupe | 0-2 px entre nom et phrase ; 4 px entre boutons ; 16-24 px entre groupes | l'espace range sans trait | RUI (titre de chapitre) (1, faible) |
| E4 | Moins de traits : espace, fond ou ombre d'abord | un séparateur entre lignes, pas de cadre autour de chaque élément | les bordures s'accumulent sans qu'on le décide | RUI, LIN26, ATL (3) |
| E5 | Aligner tout sur quelque chose, puis corriger à l'œil | ± 1 px ; icône et texte au même poids visuel | la géométrie exacte paraît parfois fausse | VER, LIN24 (2, faible) |

### 2.4 Boutons d'une ligne

| N° | Règle | Valeur | Pourquoi | Sources (n) |
|---|---|---|---|---|
| B1 | Un seul bouton plein par écran | la ligne choisie, et elle seule | l'œil sait où commencer | PRI, CAR, APP (« un ou deux ») (3) |
| B2 | Les autres gestes sont « fantômes » | au repos : texte sans fond ni bordure (au plus le geste du canal avec 1 px) ; survol : fond neutre léger ; appui : un cran plus soutenu | 4 boîtes par ligne font une grille ; 4 mots se lisent | RAD (transparent au repos, niveau 3 au survol), CAR (fantôme = le moins appuyé, conseillé au-delà de 3 actions), VER (le survol augmente le contraste), W3C 1.4.11 (4) |
| B3 | Fantôme ne veut pas dire caché | visibles sans survol ni menu | le survol n'existe pas au doigt et se découvre mal | NNG (R7), forum Front (R7) (2, faible) |
| B4 | Icône + mot pour les gestes fréquents ; icône seule = nom accessible | icône 16 px, trait 1,75 | le mot lève le doute | VER, APP, NNG (R6) (3) |
| B5 | Distinguer par le style, pas par la taille | tous 32 px de haut (44 au doigt) | des tailles différentes font désordre | APP (1, faible) |
| B6 | Cibles | ≥ 44 px au doigt ; ≥ 24 px à la souris | moins d'erreurs de visée | APP, VER, W3C 2.5.8 (R6/Z5) (3) |
| B7 | Jamais un geste qui détruit en bouton principal | « Classer » reste discret et confirmé | on clique le bouton fort sans lire | APP (1, faible) |

**Nuance sur la demande « pleins au survol »** : les sources disent *fond neutre léger* au survol, pas le remplissage d'accent.
Remplir d'or au survol donnerait un deuxième bouton plein qui se déplace avec la souris.

### 2.5 Profondeur

| N° | Règle | Valeur | Pourquoi | Sources (n) |
|---|---|---|---|---|
| P1 | Au repos : bordure 1 px faible, pas d'ombre | carte de liste seulement | l'ombre signale ce qui flotte | ATL (1, faible) ; déjà notre règle F122 dans `tokens.css` |
| P2 | Ombres en couches, translucides, teintées | 2 couches au moins, teinte du bleu nuit | une ombre noire et dure salit | VER/GEI, RUI (chapitre « deux parties ») (2, faible) |
| P3 | Peu de rayons, un par rôle | contrôle 6, bloc 10, feuille 14, pastille 999 | la famille se reconnaît | ATL (6 contrôles, 8 cartes, 12 modales) (1, faible) ; valeurs = les nôtres |
| P4 | Rayons imbriqués | intérieur = extérieur − écart (menu 10, marge 4, élément 6) | les courbes restent parallèles | CF, VER, ATL (anneau de focus +2) (3) |
| P5 | Chaque bord une seule fois | pas de cadre de ligne dans un cadre de carte | les doubles traits se voient aux jonctions | GEI (1, faible) |

### 2.6 Mouvement

| N° | Règle | Valeur | Pourquoi | Sources (n) |
|---|---|---|---|---|
| M1 | Retour d'un geste simple | 100-120 ms | paraît immédiat | NNG (≈ 100), CAR (70 et 110), MAT (50-100) (3) |
| M2 | Ligne qui part | 180 ms, courbe qui accélère | la sortie est plus courte que l'entrée | NNG, CAR (150 ; sortie `0.2,0,1,0.9`), MAT (200 ; `0.3,0,0.8,0.15`) (3) |
| M3 | Bandeau qui arrive | 260 ms, courbe qui freine ; départ 180 | arriver en douceur, partir vite | NNG (200-300), CAR (240 pour un message), MAT (250 ; `0.05,0.7,0.1,1`) (3) |
| M4 | « Réduire les animations » | durée 0, ou simple fondu ; aucun glissement ni zoom | le mouvement gêne certaines personnes | MDN, VER, W3C 2.3.3 (R7) (3) |
| M5 | N'animer que ce qui explique la cause | `opacity`, `transform` ; jamais `transition: all` ; rien au clavier | fluide, et sans retard pour qui enchaîne | VER, CAR (mouvement « productif » discret) (2, faible) |

## 3. Les fautes de goût d'une interface « de développeur »

| Faute | Dans notre maquette ? | Correction |
|---|---|---|
| Une bordure autour de tout | oui, environ 40 boutons encadrés | B2, E4 |
| Boutons tous pareils | oui hors ligne choisie : même bordure, même graisse 600 | geste du canal : 1 px, 500 ; les autres : texte, 500, couleur texte 2 |
| Tout en gras | en partie : boutons 600, titres 650-700, noms 650 | T3 : boutons 500 |
| Trop de tailles | oui, 16 | T1 |
| Trop de couleurs, sapin de Noël | non (or, rouge, vert, bleu de lien) | C5, C7 : retirer le bleu des liens et de la sélection |
| Gris pur | non (gris teintés) | garder |
| Ombres dures | non (deux couches teintées) | garder |
| Rayons au hasard | oui, 12 valeurs | P3, P4 |
| Traits doubles ou trop forts en sombre | oui : cadres de boutons plus voyants que nécessaire | P5, B2 |
| Cases de largeur fixe presque vides | oui, « Pas joint » sur 152 px | boutons à la largeur du texte, colonnes alignées à gauche (goût) |
| Explications avant le contenu | oui, trois lignes | une ligne de synthèse ; l'ordre en infobulle ou « ? » (goût) |

## 4. Feuille de style proposée pour la file

Jetons à portée de l'écran (`--suivi-*`), comme le module Tâches le fait avec `--tch-*`. Aucun jeton global n'est modifié.
« Existe » renvoie à `frontend/src/design/tokens.css`.

### 4.1 Texte

| Jeton | Valeur | Existe ? |
|---|---|---|
| police | `'Noto Sans Arabic','Hanken Grotesk', …` | oui : `--font-brand` |
| taille-xs | 12 px / 16 | oui : `--text-caption` |
| taille-s (phrase, méta, boutons) | 13 px / 20 | taille oui : `--tch-chiffre` |
| taille-m (nom, texte) | 15 px / 20 | oui : `--ui-text` |
| taille-l (groupe en tête, script à dire) | 17 px / 24 | oui : `--tch-section` |
| taille-titre | 22 px / 28, −0,01 em | oui : `--text-h3` (−0,015 em aujourd'hui) |
| graisses | 400, 500, 600 | classes Tailwind ; pas de jeton dans `tokens.css` |
| interlettrage 12-17 px | 0 | **change** : `--text-small-ls` 0,005 em et `--text-caption-ls` 0,02 em ne s'appliquent pas ici |

### 4.2 Palette neutre (11 niveaux par thème)

| Niveau | Métier | Clair | Existe ? | Sombre | Existe ? |
|---|---|---|---|---|---|
| 1 page | fond | `#f6f8fc` | oui `--background` | `#080c19` | oui `--background` |
| 2 carte | liste | `#ffffff` | oui `--card` | `#0f1421` | oui `--card` |
| 3 flottant | menu, feuille | `#ffffff` | oui `--popover` | `#181c2a` | oui `--popover` |
| 4 survol | ligne survolée | `#eef1f8` | oui `--muted` | `#1e2333` | nouveau |
| 5 sélection | ligne choisie, survol d'un bouton | `#e6eaf4` | nouveau | `#262c3e` | nouveau |
| 6 trait de carte | contour décoratif | `#dde3f0` | oui `--border` | `#2f3545` | oui `--border` |
| 7 séparateur | entre lignes | `#d2d9ea` | oui `--input` | `#4d556b` | nouveau |
| 8 trait de bouton | geste du canal | `#c4cde3` | nouveau | `#5a6488` | oui `--color-encre-faint` |
| 9 trait de champ | champ, case (3:1) | `#7a82a0` | nouveau | `#737b93` | nouveau |
| 10 texte 2 | phrase, heure | `#5a6488` | oui `--muted-foreground` | `#b9c0d6` | nouveau (`#adb5cd` passe aussi WCAG) |
| 11 texte | nom, titres, focus | `#0c1335` | oui `--foreground` | `#e7ecf6` | oui `--foreground` |

### 4.3 Accent et états

| Jeton | Clair | Existe ? | Sombre | Existe ? |
|---|---|---|---|---|
| accent (remplissage) | `#e8b54a` | oui `--primary` | `#eace86` | oui `--primary` |
| sur accent | `#1a1505` | oui `--primary-foreground` | `#1a1505` | oui |
| accent en texte, barre de sélection | `#6f520b` | oui `--color-brass-700` | `#eace86` | oui `--primary-text` |
| retard | `#b3402a` | oui `--destructive` | `#ffa693` | nouveau (actuel `#e06a52`) |
| fait | `#256b34` | oui `--success-text` | `#84d89c` | nouveau (actuel `#4caf6a`) |
| le client attend | `#2342b5` | oui `--info` | `#b0c6fa` | nouveau (actuel `#7fa0ef`) |

Fonds doux (bandeaux seulement) : la couleur d'état à 8 % sur la carte.

Pourquoi trois valeurs sombres nouvelles : les actuelles passent WCAG mais restent à Lc 41, 48 et 51 (APCA), sous les 60 du
texte utile. **À noter** : `--primary-text` clair actuel (`#8f6a0e`) tombe à 4,38:1 sur `--muted` et 4,12:1 sur la sélection,
sous 4,5 (calcul de cette session) ; d'où `--color-brass-700` ici.

### 4.4 Formes, espace, mouvement

| Jeton | Valeur | Existe ? |
|---|---|---|
| rayon contrôle | 6 px | oui `--radius-sm` |
| rayon bloc | 10 px (lignes d'extrémité : 9) | oui `--radius` |
| rayon feuille | 14 px | oui `--radius-xl` |
| rayon pastille | 999 px | oui `--tch-rayon-puce` |
| bordures | 1 px ; focus 2 px décalé de 2, couleur texte | oui `--ring-width`, `--ring-offset` ; couleur **change** (`--ring` est or en sombre) |
| carte au repos | `0 0 0 1px` trait de carte | oui `--elevation-card` |
| menu / feuille et bandeau | deux couches teintées | oui `--shadow-md` / `--shadow-lg` (clair et sombre) |
| espacements | 4, 8, 12, 16, 24, 32 | échelle Tailwind ; pas de jeton |
| ligne | 56 px + 1 px de séparateur | nouveau (`--tch-ligne-h` = 52) |
| bouton | 32 px ; 44 au doigt ; marge 12 ; écart icône-mot 6 ; écart entre boutons 4 | oui `--control-h-sm`, `--control-h-lg`, `--tch-cible` |
| colonne | 1120 px au plus, phrase ≤ 80 car. | nouveau (1120 = goût ; la maquette permet 1320) |
| survol / ligne qui part / bandeau | 120 / 180 / 260 ms | oui `--motion-fast`, `--motion-base`, `--motion-slow` |
| courbes : standard / entrée / sortie | `0.4,0,0.2,1` / `0.05,0.7,0.1,1` / `0.3,0,0.8,0.15` | oui `--ease-standard`, `--tch-ease-entree`, `--tch-ease-sortie` |
| animations réduites | 0 ms | oui, déjà dans `tokens.css` |

### 4.5 La ligne, assemblée (goût, dérivé des règles)

- Carte blanche, un trait de carte, rayon 10 ; lignes séparées par le seul niveau 7.
- Gauche : icône du canal 16 px en texte 2 ; nom 15/600 ; phrase 13/400 en texte 2.
- Heure ou âge : 13 px tabulaire ; rouge et 600 seulement en retard, avec ses mots.
- Geste du canal (Appeler ou WhatsApp) : 13/500, bordure de niveau 8. Les autres : 13/500 en texte 2, sans bordure.
  Survol d'un bouton : niveau 5 ; sur la ligne choisie (déjà au niveau 5) : niveau 2.
- Ligne choisie : fond niveau 5, barre de 3 px en « accent en texte », geste du canal plein or.
- Plus de bleu pour la sélection ni les liens : les liens sont en texte fort souligné ; le bleu dit « le client attend ».

## 5. Contraste calculé

Formule WCAG 2 ; APCA 0.0.98G avec les constantes du dépôt officiel, trois valeurs témoins retrouvées (106,0 ; 107,9 ; 63,1).
Calcul sur les hexadécimaux, pas sur l'écran rendu. **Aucune paire sous 4,5 pour le texte ni sous 3 pour les traits utiles.**

**Clair** (ratio WCAG, puis Lc APCA entre parenthèses)

| Texte | page | carte | survol | sélection |
|---|---|---|---|---|
| texte `#0c1335` | 17,02 (100) | 18,10 (105) | 16,01 (96) | 15,03 (92) |
| texte 2 `#5a6488` | 5,47 (75) | 5,81 (79) | 5,14 (71) | 4,83 (67) |
| accent en texte `#6f520b` | 6,84 (81) | 7,27 (85) | 6,43 (77) | 6,04 (73) |
| retard `#b3402a` | 5,36 (73) | 5,70 (78) | 5,04 (69) | 4,73 (65) |
| fait `#256b34` | 6,11 (78) | 6,50 (82) | 5,75 (74) | 5,40 (69) |
| attend `#2342b5` | 7,84 (84) | 8,34 (88) | 7,38 (80) | 6,93 (76) |

**Sombre**

| Texte | page | carte | flottant | survol | sélection |
|---|---|---|---|---|---|
| texte `#e7ecf6` | 16,46 (95) | 15,52 (95) | 14,31 (94) | 13,20 (93) | 11,72 (91) |
| texte 2 `#b9c0d6` | 10,75 (69) | 10,13 (68) | 9,35 (67) | 8,62 (66) | 7,65 (64) |
| accent en texte `#eace86` | 12,69 (78) | 11,97 (78) | 11,04 (77) | 10,18 (76) | 9,04 (74) |
| retard `#ffa693` | 10,33 (67) | 9,74 (66) | 8,99 (65) | 8,28 (64) | 7,36 (63) |
| fait `#84d89c` | 11,41 (72) | 10,75 (71) | 9,92 (71) | 9,14 (70) | 8,12 (68) |
| attend `#b0c6fa` | 11,42 (72) | 10,77 (71) | 9,94 (71) | 9,16 (70) | 8,14 (68) |

**Bouton plein** : clair 9,66 (Lc 67) ; sombre 11,85 (Lc 78).
**Fonds doux** (texte d'état / texte fort) : clair retard 5,08 / 16,14, fait 5,79 / 16,12, attend 7,32 / 15,89 ; sombre retard
8,51 / 13,55, fait 9,26 / 13,37, attend 9,29 / 13,39.

**Traits utiles** (≥ 3, sur page / carte / survol / sélection)

| Trait | Clair | Sombre |
|---|---|---|
| champ | 3,34 / 3,80 / 3,36 / 3,15 | 4,63 / 4,36 / 3,71 / 3,30 |
| barre de sélection | 6,84 / 7,27 / 6,43 / 6,04 | 12,69 / 11,97 / 10,18 / 9,04 |
| anneau de focus | 17,02 / 18,10 / 16,01 / 15,03 | 16,46 / 15,52 / 13,20 / 11,72 |

**Sous 3:1, voulu** (décor ou doublé par un mot) : séparateur 1,41 (Lc 20) en clair, 2,47 (Lc 15) en sombre ; trait de carte
1,29 et 1,50 ; trait de bouton 1,59 et 3,16 ; or plein sur blanc 1,89 (le bouton se reconnaît à son texte, C11) ; carte sur
page 1,06.

**Limite** : en sombre, texte 2 et retard restent sous Lc 75. APCA demande ce niveau au petit texte : essayer à 13 px sur un
vrai écran, et passer les mots de retard en 600.

## 6. Ce qui se contredit, ce qui reste faible

- **Calme contre gris** : Linear adoucit ; des utilisateurs de Front regrettent contraste et couleur (R7-20). Règle tenue :
  adoucir le décor, jamais le texte ni les actions.
- **Fantômes** : des gestes sans cadre peuvent ne pas être pris pour des boutons. La norme l'admet, aucune étude lue ne le
  mesure chez des utilisateurs peu techniques. À essayer avec la commerciale.
- **Interlettrage des petites tailles** : Apple resserre, Dubaï écarte (T7).
- **Thème** : Apple déconseille un réglage propre à l'application ; Z5 conclut « laisser le choix ». Notre ERP a déjà le choix.
- **Règles faibles (moins de 3 sources)** : T6 à T11, C4, C11, C12, E2, E3, E5, B3, B5, B7, P1, P2, P3, P5, M5.
- **Non lu** : radix-ui.com et la page de la police Geist (nom non résolu ; Radix lu par son dépôt officiel), article Medium de
  Refactoring UI (refusé), article sur les ombres de joshwcomeau.com (nom non résolu), le livre Refactoring UI, Material 3 sur
  le web (sa documentation Android a été lue : elle ne publie pas les hauteurs de ligne 56/72).
- **Non vérifié** : rendu réel de la feuille proposée (aucune maquette modifiée), vrai téléphone, lisibilité de l'arabe à
  côté de Hanken.
- **Texte adressé à des agents IA, traité comme une donnée et non suivi** : la page VER propose aux agents de code d'installer
  une « skill » (commande `npx`) ; les pages PRI et DUB renvoient les modèles vers un fichier `llms.txt`. La page Linear de
  2024, signalée par R7, n'a montré aucune consigne de ce genre dans le texte reçu ici.
