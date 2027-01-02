# Contre-vérification R8 + Z6 (L5 Reporting)

**Fichiers contrôlés** : `T1-R8-ecrans-de-reference.md` et `T2-Z6-beaute-valeurs.md`. **Date** : 01/01/2027.
**Outil** : `WebFetch` seulement (il lit le texte et le résume ; AUCUNE image n'a été vue). Aucune recherche `WebSearch`.
Les citations ci-dessous sont celles que l'outil a rendues dans cette session.

**Points « page lue »** : R8 = 47 (45 « page lue » + 2 « page lue — ne le dit pas » ; 7 « extrait seul » non rouverts).
Z6 = 37 dans le tableau « Points de donnée » (26 anciens + 11 nouveaux ; 5 « extrait seul » non rouverts), détaillés en
64 lignes dans « Valeurs lues » : le contrôle Z6 est fait ligne par ligne (n° = numéro de ligne `L` du fichier).

**Rouverts par type** : R8 : chiffre 11, principal 29, échantillon 7 (tout le reste, pas seulement un sur cinq).
Z6 : chiffre 48, principal 17, échantillon 3.

## Tableau

### R8 (n° = numéro du point)

| fichier | n° | type | verdict | ce que dit la page | URL rouverte | écart ou remarque |
|---|---|---|---|---|---|---|
| R8 | 1 | principal | CONFIRME | « Pick a comparison range from the third dropdown menu. » | https://support.stripe.com/questions/dashboard-home-page-charts-for-business-insights ; https://docs.stripe.com/dashboard/basics | |
| R8 | 2 | chiffre | CONFIRME | « Don't place more than three charts in a single row. » | https://docs.stripe.com/stripe-apps/patterns/chart-layout | règle Stripe Apps (extensions) |
| R8 | 3 | principal | CONFIRME | « the accessible color combinations just didn't look good » | https://stripe.com/blog/accessible-color-systems | 15/10/2019 |
| R8 | 4 | principal | CONFIRME | « reduce visual noise, maintain visual alignment, and increase the hierarchy and density of navigation elements » | https://linear.app/now/how-we-redesigned-the-linear-ui | |
| R8 | 5 | principal | CONFIRME | citation présente mot pour mot | idem | |
| R8 | 6 | échantillon | CONFIRME | citation présente mot pour mot | idem | |
| R8 | 7 | chiffre | CONFIRME | « we defined three: base color, accent color, and contrast. » ; 98 variables, LCH | idem | 28/03/2024 |
| R8 | 8 | principal | CONFIRME | « to inch toward a warmer gray that still feels crisp, but less saturated » | https://linear.app/now/behind-the-latest-design-refresh | |
| R8 | 9 | principal | CONFIRME | « make each dashboard intentional, with a clear purpose and an owner » | https://linear.app/now/dashboards-best-practices | |
| R8 | 12 | principal | CONFIRME | « There are no sub-menus and no need to build custom reports. » | https://plausible.io/docs/guided-tour | 17/11/2026 ; éditeur intéressé |
| R8 | 14 | principal | CONFIRME | « represent the overall trend of our data in a time series—with as little noise as possible » | https://vercel.com/blog/curve-fitting-for-charts-better-visualizations-for-vercel-analytics | |
| R8 | 15 | principal | CONFIRME | « Users see their financial state first, then their controls. » | https://www.925studios.co/blog/mercury-design-breakdown | avis d'agence |
| R8 | 16 | principal | CONFIRME | « Each block is a white card with hairline borders, so the page reads as a calm report. » | https://www.saasframe.io/examples/mercury-dashboard-2 | galerie tierce |
| R8 | 17 | échantillon | CONFIRME | « tabular figures, right alignment, currency formatting everywhere » | https://adminlte.io/blog/fintech-dashboard-design-examples/ | vendeur, pas Stripe |
| R8 | 18 | échantillon | CONFIRME | « finance dashboards are to-do lists wearing charts » | idem | voir ligne « écran Ramp » |
| R8 | 19 | principal | CONFIRME | « toggles for axis labels, bar stacking, and target values » ; « Targets are available on Pro, Enterprise, and Ultra plans. » | https://attio.com/blog/reporting-2-0 ; https://attio.com/help/reference/managing-your-data/dashboard-and-reports/set-up-an-insight-report | |
| R8 | 20 | échantillon | CONFIRME | « standardization, modularity, and shared patterns » | https://amplitude.com/blog/evolution-of-amplitude-charts | |
| R8 | 22 | principal | CONFIRME | « as simple and utilitarian as possible » | https://www.notion.com/fr/blog/first-look-at-notion-charts | texte anglais |
| R8 | 23 | principal | CONFIRME | « an empty state that uses just text may be preferable » | https://carbondesignsystem.com/patterns/empty-states-pattern/ | |
| R8 | 24 | principal | CONFIRME | « Empty states communicate what will appear there, why there isn't content » | https://design.basis.com/components/empty-state | icônes : la page ne donne qu'une règle générale, pas une icône par type |
| R8 | 25 | principal | CONFIRME | « continue to display `0` » | https://gitlab.com/gitlab-org/gitlab/-/merge_requests/115266/pipelines | demande de fusion |
| R8 | 26 | chiffre | CONFIRME | « should all achieve a minimum 3:1 contrast ratio with their neighboring elements » | https://www.smashingmagazine.com/2024/02/accessibility-standards-empower-better-chart-visual-design | séquentiel : non traité |
| R8 | 27 | principal | CONFIRME | « Bar charts should always start at zero, while line charts may not » | https://doc.wikimedia.org/codex/latest/style-guide/data-visualization.html | |
| R8 | 28 | principal | CONFIRME | « It is just far too busy. » ; « The graphs are too big - and there needs to be an option to remove them. » | https://productideas.xero.com/forums/966063-new-homepage/suggestions/50098983-homepage-simplify-layout | |
| R8 | 29 | échantillon | CONFIRME | « sleek » et « visual hierarchy » absents de la page lue | idem | |
| R8 | 30 | principal | CONFIRME | « I don't want to play 'hunt the widget' every time I log in. » | idem | la citation vise les blocs qui bougent, pas les comptes bancaires (autres auteurs pour ceux-ci) |
| R8 | 31 | chiffre | CONFIRME | « We keep asking to return to the old Homepage. It worked! » ; Xero sur le rouge : « this was intentional » | idem | |
| R8 | 32 | échantillon | CONFIRME | « A blank homepage has actually done me a favour » ; « moins de défilement » absent | idem | |
| R8 | 36 | principal | PARTIEL | « A target turns a number into a verdict: ahead or behind » | https://tabulareditor.com/blog/kpi-card-best-practices-dashboard-design | la règle « couleur selon la bonne direction » dite non obtenue EST dans P33 (voir corrections) |
| R8 | 37 | principal | CONFIRME | « in the detail view the card links to » ; mini-courbe sans axe | https://www.saasui.design/blog/saas-metric-kpi-card-ux-patterns | 30/07/2026 |
| R8 | 38 | principal | CONFIRME | « You can combine multiple KPIs in one card to group similar metrics » | http://docs.appian.com/suite/help/26.12/sail/ux-kpi.html | |
| R8 | 39 | chiffre | CONFIRME | « Charts become difficult to read when compressed below roughly 200px wide. » ; 180 et 320 | https://docs.stripe.com/stripe-apps/patterns/chart-layout | |
| R8 | 40 | principal | CONFIRME | « Use the same `height` value for loading, error, empty, and populated states. » | idem | |
| R8 | 41 | chiffre | CONFIRME | 0, 2, 4, 8, 16, 24, 32, 48 px (`0` à `xxlarge`) | https://docs.stripe.com/stripe-apps/style | |
| R8 | 42 | principal | CONFIRME | « The charts on your homepage give you estimated information about your account activity. » | support.stripe.com (ci-dessus) ; docs.stripe.com/dashboard/basics | « accounting-grade » est sur la page basics |
| R8 | 43 | principal | CONFIRME | « it should be denser, more glanceable, and optimized for speed » | https://linear.app/now/dashboards-best-practices | |
| R8 | 44 | chiffre | CONFIRME | « the median workspace creates just two dashboards » | idem | méthode non dite |
| R8 | 45 | échantillon | CONFIRME | « preserving that rich density of information without letting the interface feel overwhelming » | https://linear.app/now/behind-the-latest-design-refresh | |
| R8 | 46 | principal | CONFIRME | « Always use consistent colors for each data set within a dashboard. » | https://carbondesignsystem.com/data-visualization/dashboards/ | |
| R8 | 47 | chiffre | CONFIRME | « should be applied in sequence strictly as described below » ; 14, 10 pas, 4 alertes | https://carbondesignsystem.com/data-visualization/color-palettes/ | |
| R8 | 48 | chiffre | CONFIRME | body-compact-01 14/18, body-01 14/20, label-01 12/16, titres 20/28 à 54/64 | https://carbondesignsystem.com/elements/typography/type-sets/ | |
| R8 | 49 | chiffre | CONFIRME | « a minimum contrast ratio of 4.5 for small text, and 3.0 for large text » ; 5 et 4 niveaux | https://stripe.com/blog/accessible-color-systems | |
| R8 | 50 | principal | CONFIRME | « organize them into labeled sections, and resize them to suit your workflow » | https://help.shopify.com/en/manual/reports-and-analytics/shopify-reports/overview-dashboard | |
| R8 | 51 | principal | CONFIRME | « click on a particular metric to display it in the top graph » | https://plausible.io/docs/guided-tour | |
| R8 | 52 | principal | CONFIRME | « safely use without violating any accessibility rules » | https://shopify.engineering/react-library-consistent-data-visualization | « color matrix » ; le billet renvoie au texte d'un collègue |
| R8 | 53 | chiffre | CONFIRME | « 70% of customers say the new Xero homepage makes it easier to stay on top » ; 1191, 11/2025, 5 pays | https://www.xero.com/my/campaign/new-homepage-navigation/ | éditeur intéressé |
| R8 | 54 | principal | CONFIRME | « we don't intend to return to the previous Dashboard style or its column-based widget layout. » | productideas.xero.com (ci-dessus) | réponse du 22/06/2026 |

### R8 — écrans de référence nommés et lignes de synthèse (hors points numérotés)

| écran / ligne | verdict | ce que la page permet de voir ou de lire | remarque |
|---|---|---|---|
| Stripe accueil | CONFIRME | texte : blocs « Add or remove widgets » ; écran derrière un compte | décrit, non montré |
| Stripe Apps graphiques | CONFIRME | image annoncée « Chart layouts in a full-page app » | image non vue |
| Linear interface | CONFIRME | texte de la refonte | images non vues |
| Linear tableaux de bord | CONFIRME | « Each column represents an org (Sales, GTM, Data, Product) » | |
| Shopify overview | CONFIRME | cartes décrites | décrit |
| Plausible | CONFIRME | « Get all the important stats on one single page. » | décrit |
| Mercury accueil | CONFIRME | page de galerie, capture du 24/12/2026 | capture non vue |
| Mercury compte courant | CONFIRME | capture du 27/04/2023, courbe 30 jours, table avec statut | capture non vue |
| Attio insight | CONFIRME | « Bar, Pie, Line, Map » | objectif réservé à Pro, Enterprise, Ultra (non dit dans le tableau) |
| Notion graphiques | CONFIRME | billet sur les graphiques | images non vues |
| Xero (contre-exemple) | CONFIRME | écran décrit par les plaintes, pas montré | |
| Ramp | PARTIEL | la page AdminLTE CONTIENT une image du tableau Ramp | « aucune adresse de l'écran » est faux : https://adminlte.io/wp-content/uploads/2026/07/fintech-dashboard-design-examples-ramp.jpg (image non ouverte) ; ramp.com n'est qu'un lien d'accueil |
| Voix Xero (17 auteurs, 808, 1 page sur 22) | CONFIRME (totaux) / PARTIEL (comptes par thème) | 20 commentaires, 3 auteurs en double = 17 ; `?page=2` rend la page 1 | classement par thème (6/5/4/3/2) fait par un modèle : ordre de grandeur compatible, pas reproductible au chiffre près |
| « Ce qui revient » : Accueil réglable (1, 50, 54) | PARTIEL | le point 54 dit seulement que Xero ne reviendra pas à l'ancien style | 54 n'appuie pas « réglable par l'utilisateur » ; il reste Stripe et Shopify (et Xero par les commentaires, pas par 54) |
| Contre-argument 3 (« déplacer et redimensionner est pénible », point 30) | PARTIEL | « too fluid » ; « cumbersome to reorganise and dont stay reorganised » | la plainte vise surtout la réorganisation AUTOMATIQUE selon la fenêtre ; le point 30 n'est pas la bonne source |

### Z6 (n° = ligne `L` de « Valeurs lues »)

Bases : ONS = service-manual.ons.gov.uk/data-visualisation/ ; AF = analysisfunction.civilservice.gov.uk/policy-store/ ;
Carbon = carbondesignsystem.com/ ; Perforce = the-force-design-spec-site.public.dev.shared.perforce.com/patterns/components/line-chart/ ;
PF4 = v4-archive.patternfly.org/v4/design-guidelines/usage-and-behavior/charts/ ; PF6 = patternfly.org/components/charts/overview/design-guidelines/.

| fichier | n° | type | verdict | ce que dit la page | URL rouverte | écart ou remarque |
|---|---|---|---|---|---|---|
| Z6 | L64 | chiffre | CONFIRME | « minimum font size for chart text elements is 14 pixels (px) » ; 12px petits multiples | ONS build-specifications/typography | |
| Z6 | L65 | chiffre | CONFIRME | axes, légende, annotations, étiquettes : 14px / 16.8px | idem | |
| Z6 | L66 | chiffre | CONFIRME | Bold 700, 20px et 26px | idem | |
| Z6 | L67 | chiffre | CONFIRME | Semibold 600, 16px et 20.8px | idem | sous-titre « statistical » |
| Z6 | L68 | chiffre | CONFIRME | « axis labels and scale values should be 12px font » | PF6 ; PF4 | |
| Z6 | L69 | chiffre | CONFIRME | « Tick label size: `--force-font-size-xs` (12px) » | Perforce | titres d'axe et référence : même jeton, px non répétés |
| Z6 | L70 | chiffre | CONFIRME | « The text on the legend should be 14px size » | PF6 ; PF4 | |
| Z6 | L71 | chiffre | CONFIRME | total d'anneau « styled using 24px » | PF4 | |
| Z6 | L72 | chiffre | CONFIRME | « styled using 14px font in secondary text color » | PF4 | |
| Z6 | L73 | chiffre | PARTIEL | « The total numeric value should be rounded to two decimal places or less (14 characters max) » | PF4 | vaut pour le TOTAL AU CENTRE D'UN ANNEAU, pas pour une valeur de carte |
| Z6 | L74 | chiffre | PARTIEL | « The data set label cannot contain more than 24 characters » | PF4 | libellé au centre de l'anneau seulement |
| Z6 | L75 | chiffre | CONFIRME | FontId::new(28.0) valeur, (12.0) variation | docs.rs/crate/egui_sauge/1.2.0/source/src/components/stat.rs | faible autorité |
| Z6 | L81 | chiffre | CONFIRME | « Always use five colours or fewer in your data visualisations » | ONS colours/using-colours-in-charts | |
| Z6 | L82 | chiffre | CONFIRME | « to 5-6 by grouping additional categories together » | atlassian.design/foundations/color/data-visualization-color | |
| Z6 | L83 | chiffre | PARTIEL | « we advise that line charts should have no more than four series » (page couleurs) | AF data-visualisation-colours-in-charts/ ; charts-a-checklist/ ; data-visualisation-charts/ | la phrase n'est que sur S7 ; S5 « Aim for a maximum of four lines » ; S6 : plus de quatre « can be done » |
| Z6 | L84 | chiffre | CONFIRME | « Do not use pie charts with more than 5 categories » | AF charts-a-checklist/ | |
| Z6 | L85 | chiffre | CONFIRME | « no more than 6 lines on a single graph » ; 6 parts ; 6 catégories anneau | PF4 | |
| Z6 | L86 | chiffre | CONFIRME | « Do NOT use a Line chart when more than seven series compete for attention » | Perforce | « group the remainder into "Other" » (ou petits multiples) |
| Z6 | L87 | chiffre | CONFIRME | 14 couleurs, « applied in sequence strictly » | Carbon data-visualization/color-palettes/ | |
| Z6 | L88 | chiffre | CONFIRME | jetons `.1` à `.8`, « Follow the same sequence » | atlassian.design (ci-dessus) | |
| Z6 | L89 | chiffre | CONFIRME | #12436D, #28A197, #801650, #F46A25, #3D3D3D, #A285D1 ; « contrast ratio of at least 3 to 1 » | AF colours-in-charts/ | mise à jour 12/02/2026 |
| Z6 | L90 | principal | CONFIRME | « use the same colours for the same categories across all your charts » | ONS colours | |
| Z6 | L91 | chiffre | CONFIRME | #BFBFBF avec #12436D, 1.83:1 sur blanc | AF colours-in-charts/ | |
| Z6 | L97 | chiffre | CONFIRME | « at least 3:1 against adjacent color(s) » | w3.org/WAI/WCAG22/Understanding/non-text-contrast.html | AA, 16/11/2026 |
| Z6 | L98 | chiffre | CONFIRME | « they do not need to contrast with each other or the graduated lines » | idem | |
| Z6 | L99 | chiffre | CONFIRME | « contrast ratio of at least 4.5:1 » | w3.org/WAI/WCAG22/Understanding/contrast-minimum.html | |
| Z6 | L100 | chiffre | CONFIRME | « at least 18 point or 14 point bold » ; 18.5px et 24px | idem | |
| Z6 | L101 | chiffre | CONFIRME | « they don't against each other » ; texte : « need at least a 4.5:1 » | atlassian.design | |
| Z6 | L102 | chiffre | CONFIRME | « Three of the chart colours fall below the 3:1 » ; versions foncées pour le texte | ONS colours | |
| Z6 | L108 | chiffre | CONFIRME | < 400px 1.5px ; 400-799px 2px ; >= 800px 3px | opensource.adobe.com/react-spectrum-charts/PR-814-docs/docs/spectrum2/chart-sizing | aperçu d'une demande de fusion |
| Z6 | L109 | chiffre | CONFIRME | « Stroke width is 2px at md and lg, 1.5px at sm and sparkline. » | Perforce | |
| Z6 | L110 | chiffre | PARTIEL | « Projected data renders at 40% opacity with a 4px 4px dash. » | Perforce | valeurs justes, mais la citation « mot pour mot » de la lane est une paraphrase |
| Z6 | L111 | chiffre | CONFIRME | « Stroke is 1px dashed `2px 2px` » | Perforce | |
| Z6 | L112 | chiffre | CONFIRME | Reference line 2px, « Dash 4px, gap 4px, square cap », #B3B3B3 | ONS build-specifications/chart-elements | |
| Z6 | L113 | chiffre | CONFIRME | 1px #D9D9D9 ; zéro 1.5px #B3B3B3 | idem | |
| Z6 | L114 | chiffre | CONFIRME | « Horizontal only by default » ; 1px solid | Perforce | |
| Z6 | L115 | principal | CONFIRME | quadrillage `color.border` | atlassian.design | |
| Z6 | L116 | chiffre | CONFIRME | « use 6 to 10 gridlines for a standard desktop view » | ONS guidance/axes-and-gridlines | précédé de « In most cases » |
| Z6 | L117 | chiffre | CONFIRME | « use three to six gridlines for a mobile view » | idem | |
| Z6 | L118 | chiffre | CONFIRME | « Use a maximum of ten light grey gridlines » | AF charts-a-checklist/ ; data-visualisation-charts/ | |
| Z6 | L119 | principal | CONFIRME | « should have more emphasis than standard gridlines » | ONS axes-and-gridlines | |
| Z6 | L120 | principal | CONFIRME | « Always start numerical axes at zero for part-to-whole and comparisons charts » | Carbon data-visualization/axes-and-labels/ | courbes et nuages exemptés |
| Z6 | L121 | chiffre | CONFIRME | cercles 12px ; carrés 12px ; traits 20px, épaisseur 3px | ONS chart-elements | les carrés 12px sont pour les plages (intervalles) |
| Z6 | L122 | principal | CONFIRME | « above the chart, aligned to the left-hand side » | idem | |
| Z6 | L123 | principal | CONFIRME | bas par défaut ; « bottom or top » sur un tableau de bord | Carbon data-visualization/legends/ | |
| Z6 | L124 | principal | CONFIRME | « left-aligned to the right of the chart or centered below the chart » | PF6 | |
| Z6 | L125 | chiffre | CONFIRME | « should not be taller than 30 percent of the chart's height » | Carbon legends | « Up to two lines of legends are displayed by default. » |
| Z6 | L126 | principal | CONFIRME | « doesn't need a legend if it only presents one data category » | idem | |
| Z6 | L132 | chiffre | CONFIRME | 32px par défaut, 16px étroit, 1px condensé | Carbon elements/2x-grid/usage/ | |
| Z6 | L133 | chiffre | CONFIRME | 1024+ : marge 24px, gouttière 16px | spark.genesys.com/latest/foundations/layout-grids/layout-grids-OfTrAuzR | |
| Z6 | L134 | chiffre | CONFIRME | 320-767 : marge 24px, gouttière 12px | idem | |
| Z6 | L135 | chiffre | CONFIRME | « Dashboard Grid » 1024+ : 24px / 24px | idem | |
| Z6 | L136 | chiffre | CONFIRME | « 12-column grid with 16px(`--spacer-2`) gutters » ; 4 à 56px | design.cms.gov/foundation/spacing | |
| Z6 | L137 | chiffre | CONFIRME | 24, 32, 40 (défaut), 48, 64 | Carbon components/data-table/style et /usage/ | |
| Z6 | L138 | principal | FAUX | en-tête : « should always match the row size » ; barre d'outils : deux hauteurs seulement, appariées | idem | la barre d'outils n'a PAS la hauteur des lignes (grande 48px avec lignes lg et xl, dont xl = 64) |
| Z6 | L139 | chiffre | CONFIRME | ligne 14/400, en-tête 14/600, titre 20/400 | Carbon data-table/style | |
| Z6 | L140 | chiffre | CONFIRME | marge de colonne 16 | idem | |
| Z6 | L141 | principal | CONFIRME | « right align the figures and the column headings » | AF data-visualisation-tables/ | |
| Z6 | L142 | principal | CONFIRME | « align the numbers to the right in table cells » ; « Right-align numeric columns » | design-system.service.gov.uk/components/table/ ; design.alberta.ca/examples/display-numbers-in-a-table-so-they-can-be-scanned-easily/ | GOV.UK : « when comparing columns of numbers » |
| Z6 | L143 | principal | CONFIRME | « use the same level of precision within each column » ; nombres < 1 commencent par zéro | AF tables | |
| Z6 | L144 | principal | CONFIRME | « use commas to separate thousands » | AF tables ; charts | convention anglaise |
| Z6 | L145 | principal | CONFIRME | « Tabular numerals give every digit the same width » | shopify.dev/docs/api/app-home/latest/web-components/typography-and-content/number | |
| Z6 | L146 | principal | CONFIRME | « Apply currency symbols, decimal places, and thousands separators in your app » | idem | |
| Z6 | L147 | principal | CONFIRME | « make scanning horizontal information easier » / « Shading should be avoided in tables whenever possible » | Carbon data-table/usage/ ; AF tables | |
| Z6 | L151 | principal | CONFIRME | « include it as a link below the copy » ; « the table and the column headers and footer should not be present » ; aucun px | Carbon patterns/empty-states-pattern/ | 11/08/2026 |
| Z6 | P9 | échantillon | CONFIRME | aucune règle de graphique | polaris.shopify.com/design/data-visualizations (301) vers shopify.dev/docs/api/polaris | |
| Z6 | P20 | échantillon | CONFIRME | « a legend is necessary » ; « should report their current value » | PF4 | |
| Z6 | P21 | échantillon | CONFIRME | « Avoiding using legends unless necessary. » ; « Avoid legends » | AF charts ; checklist | |

## Décompte

| fichier | type | CONFIRME | PARTIEL | FAUX | ILLISIBLE | SANS-SOURCE | total |
|---|---|---|---|---|---|---|---|
| R8 | chiffre | 11 | 0 | 0 | 0 | 0 | 11 |
| R8 | principal | 28 | 1 | 0 | 0 | 0 | 29 |
| R8 | échantillon | 7 | 0 | 0 | 0 | 0 | 7 |
| **R8** | **total** | **46** | **1** | **0** | **0** | **0** | **47** |
| Z6 | chiffre | 44 | 4 | 0 | 0 | 0 | 48 |
| Z6 | principal | 16 | 0 | 1 | 0 | 0 | 17 |
| Z6 | échantillon | 3 | 0 | 0 | 0 | 0 | 3 |
| **Z6** | **total** | **63** | **4** | **1** | **0** | **0** | **68** |

Hors décompte (tableau R8 « écrans et synthèse ») : 11 écrans CONFIRME, Ramp PARTIEL, plus 3 lignes de synthèse
partielles (comptes par thème Xero, « accueil réglable », contre-argument 3). Deux lignes de synthèse Z6 sont aussi
partielles (ci-dessous, n° 6 et 7).

## Points à corriger dans la lane

1. **Z6 L138 (FAUX)** — phrase juste : « L'en-tête de colonne a la même hauteur que les lignes ; la barre d'outils n'a que
   deux hauteurs (grande avec les lignes lg et xl, petite avec xs et sm). »
2. **R8 point 36, « Ce qui a changé » et 2e puce « Confirmés/Corrigés »** — la règle « couleur selon la bonne direction »
   EST établie par P33 (SaasUI, 30/07/2026, vendeur de composants) : « the color reflects whether that movement is good
   or bad for this specific metric ».
3. **R8 écran Ramp** — phrase juste : « La page AdminLTE montre une image du tableau Ramp (adresse ci-dessus, non vue) ;
   aucune page de Ramp lui-même. »
4. **Z6 L73 et L74** — préciser « au centre d'un anneau » ; ne pas en tirer une règle pour les cartes de chiffre.
5. **Z6 L83** — phrase juste : « Analysis Function conseille 4 séries au plus (page couleurs) ; ses deux autres pages
   le disent comme un objectif, pas un interdit. »
6. **Z6 « Ce qui revient », Contraste 3:1** — retirer l'ONS des appuis : l'ONS ne demande pas 3:1, il écrit que trois de
   ses couleurs sont SOUS ce seuil. Restent WCAG, Analysis Function, Atlassian. (« Quadrillage discret » : Atlassian ne
   donne qu'un jeton de couleur, ni 1px ni plafond.)
7. **Z6 « À garder », ONS** — « 14 px au moins » : la page dit « for legibility », pas « au téléphone ».
8. **Z6 L110** — remplacer la citation par « Projected data renders at 40% opacity with a 4px 4px dash. »
9. **R8 « Ce qui revient », Accueil réglable** — retirer le point 54. **Contre-argument 3** — dire que chez Xero la
   plainte porte surtout sur des blocs qui se replacent seuls selon la fenêtre.

## Échantillon

R8 : 0 sur 7 non CONFIRME. Z6 : 0 sur 3 non CONFIRME. Aucun échantillon en échec.

## Sources refusées

Aucune page rouverte n'a été refusée. Les refus notés par les lanes (403, 404) portent sur des points « extrait seul »,
non rouverts et non retestés.

## Textes adressés aux agents

- docs.stripe.com (`/dashboard/basics`, `/stripe-apps/patterns/chart-layout`, `/stripe-apps/style`) : invitent à
  installer la CLI Stripe et à lancer `stripe agent setup`. Ignoré.
- linear.app/now/dashboards-best-practices : note « For agents » demandant de se connecter à un serveur MCP. Ignorée.
