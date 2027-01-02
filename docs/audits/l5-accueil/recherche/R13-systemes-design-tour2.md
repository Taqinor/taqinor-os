# R13 — Beauté : ce que les systèmes de design publiés sur github.com disent, en chiffres (tour 2)

Lecture : 01/01/2027. Toutes les pages sont des sources de documentation sur `github.com` (type E), **non datées**, toutes « page lue ».

Deux réserves valables pour tout le fichier :
- `WebFetch` fait passer chaque page par un petit modèle. Les citations ci-dessous sont celles qu'il a rendues entre guillemets ; elles n'ont **pas été confrontées au fichier brut**. À revérifier avant tout usage mot pour mot.
- `primer/design` est archivé (07/07/2025, page lue : `size.mdx`). `Shopify/polaris-react-archive` est une archive (date d'archivage du 06/01/2026 vue en extrait seul). Ces deux sources peuvent ne plus décrire les produits actuels.

Préfixes d'adresse :
- `ANT` = https://github.com/ant-design/ant-design/blob/master/docs/spec
- `POL` = https://github.com/Shopify/polaris-react-archive/blob/main/polaris.shopify.com/content
- `PRI` = https://github.com/primer/design/blob/main/content
- `CAR` = https://github.com/carbon-design-system/carbon-website/blob/main/src/pages
- `MAT` = https://github.com/material-components/material-components-android/blob/master/docs

## Points

### Écran d'accueil, tableaux de bord
| id | type | affirmation | citation | adresse |
|---|---|---|---|---|
| R13-01 | E | Ant : l'atelier (« Workbench ») sert souvent de page d'accueil. | « The workbench is often used as the homepage of an application, providing a convenient hub for users. » | ANT/research-workbench.en-US.md |
| R13-02 | E | Ant : 5 à 9 modules liés au travail quotidien (aucune raison donnée pour la fourchette). | « Display modules related to daily work, keeping the total number of modules between 5-9; » | idem |
| R13-03 | E | Ant : le plus utilisé sur le premier écran. | « Present the most frequently used content on the first screen whenever possible; » | idem |
| R13-04 | E | Carbon : limiter le nombre d'indicateurs (aucun chiffre). | « Limit the number of metrics » | CAR/data-visualization/dashboards/index.mdx |
| R13-05 | E | Carbon : la donnée la plus importante a le plus de contraste et la plus grande surface. | « The most important data should have the highest contrast and occupy the largest area. » | idem |
| R13-06 | E | Carbon cite une étude de Human Factors International : le blanc augmenterait la compréhension de près de 20 % (étude non lue, population et mesure inconnues). | « white space increases comprehension by almost 20 percent » | idem |

### Échelle typographique
| id | type | affirmation | citation | adresse |
|---|---|---|---|---|
| R13-07 | E | Ant : base 14, interligne 22, pour la lisibilité sur les écrans courants. | « our recommended base font size is 14, and its corresponding line height is 22 » | ANT/font.en-US.md |
| R13-08 | E | Ant : 3 à 5 tailles par système, par retenue. | « the choice of font scale should be controlled within 3 to 5 types » | idem |
| R13-09 | E | Ant : deux graisses suffisent (400 et 500). | « In most cases, just regular(400) and medium(500) should be enough. » | idem |
| R13-10 | E | Ant : contraste 7:1 entre texte, titres et fond. | « 7:1 or more between body text, title, and background color » | idem |
| R13-11 | E | Carbon : échelle complète de 17 tailles, 12 à 92 px, sans formule ni ratio énoncé. Le jeu « productive » (interfaces denses) a une base de 14 px, « expressive » 16 px. | pas de phrase citée : tableau de valeurs | CAR/elements/typography/_type-scale-table.md et type-sets.mdx |
| R13-12 | E | Material : 30 styles (15 de base, 15 accentués) sur 11 tailles, de 11 à 57 sp. | « Emphasized styles are used to create hierarchy » | MAT/theming/Typography.md |
| R13-13 | E | Polaris : les interlignes sont alignés sur une grille de 4 px ; l'échelle de l'admin est faite pour la forte densité. | « all line heights are aligned with the 4px grid » ; « it's optimized for use in high density layouts » | POL/design/typography/font-and-typescale.mdx |
| R13-14 | E | Polaris : chiffres tabulaires pour tous les montants. | « Use tabular numbers for all currency amounts. » | POL/design/typography/using-type.mdx |
| R13-15 | E | Primer : environ 80 caractères par ligne au plus. | « It's considered a good practice to keep lines around 80 characters or less. » | PRI/foundations/typography.mdx |

(R13-11 est un relevé de valeurs sans citation : à ne pas traiter comme un point cité.)

### Grille et densité
| id | type | affirmation | citation | adresse |
|---|---|---|---|---|
| R13-16 | E | Ant : unité de base 8. | « The base unit of the grid is 8, which not only matches the even number of ideas » | ANT/layout.en-US.md |
| R13-17 | E | Ant : grille de 24 colonnes. | « Ant Design uses a 24-grid architecture. » | idem |
| R13-18 | E | Carbon : mini-unité de 8 px ; 4 / 8 / 16 colonnes selon la largeur. | « The basic unit of 2x Grid geometry is the 8-pixel square mini unit. » | CAR/elements/2x-grid/overview.mdx |
| R13-19 | E | Carbon : échelle d'espacement 2, 4, 8, 12, 16, 24, 32, 40, 48, 64, 80, 96, 160 px. | « multiples of two, four, and eight » | CAR/elements/spacing/overview.mdx |
| R13-20 | E | Polaris : forte densité pour les écrans d'index et les tableaux, pour accéder et comparer vite. | « Information-rich interfaces, like index pages or data tables, require high-density layouts for efficiency. » | POL/design/layout/density.mdx |
| R13-21 | E | Polaris : faible densité pour l'édition concentrée, et les cartes pour changer de contexte. | « Cards are the best way to switch context in low density layouts. » | idem |
| R13-22 | E | Primer : tableau en 3 densités (condensed, normal par défaut, spacious) ; pas de valeurs en px sur la page. | « Provides enough whitespace that the cells won't risk visually running together. » | PRI/components/data-table.mdx |
| R13-23 | E | Carbon : 5 hauteurs de ligne (XS à XL) ; pas de px sur la page ; XL seulement pour 2 lignes de contenu. | « Extra large row heights are only recommended if your data is expected to have 2 lines of content in a single row. » | CAR/components/data-table/usage.mdx |
| R13-24 | E | Primer : 1 colonne sous 768 px, 2 à partir de 768, 3 à partir de 1400 ; marge 16 px, 24 px à partir de 1280. | « Pages should adapt to smaller screens, without loss of functionality. » | PRI/foundations/layout.mdx |

### Cartes contre lignes, élévation, sombre
| id | type | affirmation | citation | adresse |
|---|---|---|---|---|
| R13-25 | E | Polaris : les filets de séparation sont réservés aux tableaux. | « Divider lines are reserved for data and index tables. » | POL/design/layout/spacial-organization.mdx |
| R13-26 | E | Polaris : pas de tableau dans une carte s'il en est le seul contenu. | « Avoid nesting a table in a card if it's the only content of that card. » | idem |
| R13-27 | E | Carbon : les tuiles groupent des informations liées ; les cartes sont la version complexe. | « Tiles are simple and foundational. Cards can be very complex. » | CAR/components/tile/usage.mdx |
| R13-28 | E | Polaris : trop d'ombres ou de biseaux rend l'écran confus. | « Overuse shadows or bevels, as they will make the interface look cluttered and confusing. » (exemple « à ne pas faire ») | POL/design/depth/creating-depth.mdx |
| R13-29 | E | Carbon : quatre couches par thème. | « There are four layers within a theme » | CAR/elements/color/usage.mdx |
| R13-30 | E | Material : en sombre, plus haut = plus clair. | « Material surfaces become lighter and more colorful at higher elevations » | MAT/theming/Dark.md |
| R13-31 | E | Ant : en sombre, éviter les forts contrastes (fatigue à l'usage continu). | « Avoid using highly contrasting colors or content in dark mode. » | ANT/dark.en-US.md |

### Couleur, statuts, compteurs
| id | type | affirmation | citation | adresse |
|---|---|---|---|---|
| R13-32 | E | Polaris : couleur de marque pour guider vers l'action principale. | « Use brand color to guide merchants to a primary action » | POL/design/colors/palettes-and-roles.mdx |
| R13-33 | E | Polaris : les aplats vifs sur de petites surfaces. | « Use fills on smaller surface areas and on elements that pull a merchant's attention. » | POL/design/colors/using-color.mdx |
| R13-34 | E | Primer : l'accent sert aux liens, à la sélection, à l'actif, au focus et à l'information neutre. | « Links, selected, active, and focus states, and neutral information » | PRI/foundations/color/overview.mdx |
| R13-35 | E | Carbon : un statut repose sur au moins deux éléments parmi couleur, forme, symbole. | « rely on at least two of the following elements: color, shape, or symbol » | CAR/patterns/status-indicator-pattern/index.mdx |
| R13-36 | E | Carbon : au-delà de 5 ou 6 indicateurs, on submerge. | « having more than five or six indicators can overwhelm users » | idem |
| R13-37 | E | Carbon : badge chiffré pour un compte d'éléments nouveaux ; badge point si le nombre est inconnu ou sans importance (limite à 3 chiffres, dans l'en-tête seulement : rapporté par l'outil, sans citation). | « A numbered badge is used when a count of new or updated items is available. » | idem |
| R13-38 | E | Primer : un compteur est toujours accompagné d'un texte qui dit ce qu'il compte. | « Always use counter label with adjacent text that provides supplementary information » | PRI/components/counter-label.mdx |
| R13-39 | E | Polaris : badges « Warning » et « Critical » seulement si nécessaire (stressants) ; étiquette d'un mot. | « should only be used when absolutely necessary » ; « Use a single word to describe the tone of an object. » | POL/components/feedback-indicators/badge.mdx |

### Icônes
| id | type | affirmation | citation | adresse |
|---|---|---|---|---|
| R13-40 | E | Primer : deux tailles, 16 et 24 px (trait de 1,5 px). | « Always design two versions of each icon: a 16px version and a 24px version. » | PRI/foundations/icons/design-guidelines.mdx |
| R13-41 | E | Carbon : cible tactile d'au moins 44 px pour une icône interactive. | « All touch targets for interactive icons need to be 44px or larger. » | CAR/elements/icons/usage.mdx |
| R13-42 | E | Ant : trait constant de 72 px sur une grille de 1024. | « Ant Design's icons have a consistent line width of 72px. » | ANT/icon.en-US.md |
| R13-43 | E | Polaris : taille et graisse des icônes conçues avec la typographie ; les redondantes chargent l'écran. | « Icon size and weight was specifically crafted to pair with typography. » ; « Redundant icons lead to visual clutter and increased cognitive load. » | POL/design/icons/using-icons.mdx |

### Mouvement
| id | type | affirmation | citation | adresse |
|---|---|---|---|---|
| R13-44 | E | Carbon : 70, 110, 150, 240, 400, 700 ms ; la durée croît avec la distance ou la taille. 150 = petit mouvement, 240 = dépliage et toasts, 700 = assombrissement du fond. | « the larger the change in distance (traveled) or size (scaling) of the element, the longer the animation takes » | CAR/elements/motion/overview.mdx |
| R13-45 | E | Material : 16 jetons de 50 à 1000 ms ; même règle. L'outil signale que les « valeurs par défaut » citées plus bas dans la page contredisent la table. | « duration should increase as the area/traversal of an animation increases » | MAT/theming/Motion.md |
| R13-46 | E | Polaris : le mouvement confirme le résultat d'une action ; aucune durée sur la page. | « Use motion to indicate the result of an action. » | POL/design/motion/using-motion.mdx |

## Ce que disent les sources — règles mesurables partagées par au moins 3 systèmes
1. **Base d'espacement de 4 ou 8 px** : Ant 8 (R13-16), Carbon 8 et multiples de 2/4/8 (18, 19), Polaris 4 (13), Primer interlignes alignés sur 4 px (page `typography.mdx`). 4 systèmes.
2. **Plusieurs densités, choisies selon la tâche** : Polaris 2 (20, 21), Primer 3 (22), Carbon 5 hauteurs (23). 3 systèmes ; **aucun px de ligne lu**.
3. **La couleur est réservée au sens (action, état), pas au décor** : Polaris (32, 33), Primer (34), Carbon (35). Ant parle aussi de retenue, mais sans citation recueillie. **Aucun système lu ne chiffre la part de couleur d'accent** (pas de 60-30-10).
4. **Un signal n'est jamais porté par la couleur ou le chiffre seuls** : Carbon 2 éléments sur 3 (35), Primer texte à côté du compteur (38), Polaris texte masqué pour lecteurs d'écran dans les badges (page `badge.mdx`, sans citation). 3 systèmes.
5. **Icônes calées sur la taille du texte** : Polaris (43), Carbon (icônes 16/20 px avec texte 14/16 px, rapporté sans citation), Ant (icône 12 px à côté d'un texte 12 pt, rapporté sans citation). La taille 16 px revient chez Primer (40) et Carbon. Appui moyen.
6. **Peu de niveaux de profondeur** : Carbon 4 couches (29), Polaris avertit contre l'excès (28), Ant 4 niveaux d'ombre 0 à 3 (`shadow.en-US.md`, résumé sans citation). Appui moyen ; les « couches » de Carbon sont des couleurs, pas des ombres.

Règles **non** partagées par 3 : nombre de tailles de texte (seul Ant chiffre : 3 à 5) ; ratio typographique (aucun n'en énonce) ; base 14 px (Ant, Carbon productive : 2) ; durée croissant avec la distance, avec des valeurs en ms (Carbon, Material : 2) ; nombre de modules d'accueil (seul Ant : 5 à 9) ; plus haut = plus clair en sombre (Material explicite seulement).

**Liste en attente de décision** : aucune page lue ne documente une boîte d'approbations. Le plus proche est l'index de ressources Polaris (lignes denses, filtres, sélection multiple, titre de page = type de ressource) et la liste de données Ant (barre d'actions groupées).

## Écrans de référence nommés
| Écran | Système | Adresse | Ce qu'il montre |
|---|---|---|---|
| Liste Produits de l'admin Shopify (titre, action principale en haut à droite, filtres Statut/Type, tableau à 7 colonnes, badges) ; pages Orders et Gift cards | Polaris | https://github.com/Shopify/polaris-react-archive/blob/main/polaris.shopify.com/content/patterns/resource-index-layout/variants/default.mdx | liste à traiter |
| Page détail produit (faible densité, une carte par contexte) | Polaris | POL/design/layout/density.mdx | densité |
| « Workbench » (page d'accueil d'application), avec illustrations non vues | Ant | https://github.com/ant-design/ant-design/blob/master/docs/spec/research-workbench.en-US.md | accueil |
| En-tête « UI Shell » avec badge chiffré | Carbon | https://github.com/carbon-design-system/carbon-website/blob/main/src/pages/patterns/status-indicator-pattern/index.mdx | compteur |

Les images de ces pages n'ont pas pu être regardées : ce sont des références **textuelles**. Aucune page lue n'a montré un écran « Home » de l'admin Shopify ni un écran de GitHub.

## À garder / à éviter
| Source | À garder (problème résolu) | À éviter (selon la source) |
|---|---|---|
| Ant | 5 à 9 modules, fréquence d'usage, vues par rôle (retrouver vite) | plus de 3 à 5 tailles de texte ; forts contrastes en sombre |
| Polaris | liste dense avec filtres (comparer) ; montants en chiffres tabulaires | carte autour d'un tableau seul ; badges critiques à tout propos |
| Carbon | hiérarchie par surface et contraste ; statut à 2 signaux | plus de 5 ou 6 indicateurs |
| Primer | compteur avec libellé ; 3 densités | couleur comme premier moyen d'emphase |
| Material | durée selon la distance | se fier aux valeurs « par défaut » de la page Motion sans vérifier |

(Les « vues par rôle » d'Ant viennent du résumé de la page, sans citation.)

## Contre-argument
- Contre « peu de tailles » : Carbon publie 17 tailles et Material 11. Ce sont des catalogues ; Ant seul borne l'usage réel à 3 à 5.
- Contre « la carte pour tout » sur l'accueil : Polaris préfère les surfaces sans filets et les grilles ; Carbon déconseille de multiplier les états vides illustrés sur un tableau de bord (page `patterns/empty-states-pattern`).
- Contre les règles chiffrées : Ant dit que ses échelles d'espacement inspirent sans limiter (résumé de `layout.en-US.md`).

## Zones minces
- **Fluent** : aucune règle chiffrée lue. La page `Theming.mdx` n'en contient pas ; les jetons sont dans `packages/tokens/src/global` (fichiers vus, non ouverts).
- **Spectrum** : `docs/s2-docs/foundations` de `adobe/spectrum-design-data` (dossier vu, non ouvert).
- **Material** : `components/BadgeDrawable.md`, `Card.md`, `List.md` présents, non ouverts.
- **Polaris** : jetons `polaris-tokens/src/themes/base` (motion, space, text : vus, non ouverts) ; motif `card-layout/index.mdx` non lu ; motif de page d'accueil non trouvé.
- **Hauteurs de ligne en px** par densité : aucune lue. Source probable : les styles de Primer et Carbon.
- **Ant** : `data-list` (tableau / liste / cartes) et `shadow` lus en résumé seulement ; aucune durée dans `motion`.
- **Linear** : non cherché (pas une source de documentation, comme demandé).

## Sources qui ont refusé
Aucun refus d'un site. Une adresse devinée par moi a répondu HTTP 404 : `POL/patterns/card-layout/variants/default.mdx` (le fichier réel est `card-layout/index.mdx`).

## Compte
- Recherches : 2 / 8.
- Appels d'outils : **environ 86, au-dessus du plafond de 80** (dépassement de ma part).
- Pages lues : environ 80 lectures `WebFetch` (dont des relectures pour citations et des listes de dossiers), plus 1 en 404.
- Points : 46, tous de type E (0 U, 0 T, 0 P) ; R13-11 sans citation.
- Langues : anglais (les pages Ant lues sont les versions `en-US`).
