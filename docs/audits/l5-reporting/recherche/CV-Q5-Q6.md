# CV-Q5-Q6 — contre-vérification de T3-Q5 et T3-Q6

Date : 01/01/2027. Fichiers contrôlés : `T3-Q5-telephone-formats-excel.md`, `T3-Q6-ecrans-a-voir-et-valeurs.md`.
Lecture par `WebFetch` (les deux PDF, rendus illisibles par l'outil, ont été relus page à page dans le fichier qu'il a
enregistré). L'outil répond par un résumé : « mot pour mot » veut dire mot pour mot tel qu'il l'a rendu. Aucune image jugée.

| fichier | points « page lue » | autres points rouverts | total des lignes | chiffre | principal | échantillon |
|---|---|---|---|---|---|---|
| T3-Q5 | 31 | 15 de synthèse + 4 mesures Node | 50 | 20 | 30 | 0 |
| T3-Q6 | 40 | 18 (voix, synthèse, rapprochement) | 58 | 23 | 32 | 3 |

Q5 : les points sont les lignes des tableaux A, B, C (numéro de ligne « l. »). Q6 : R = écrans nommés, 1 à 25 = points de
donnée. Tous ont été rouverts. Le point « uxdesign.cc » de Q6 est « extrait seul » : compté, non rouvert.

## Tableau

| fichier | n° du point | type | verdict | ce que dit la page | URL rouverte | écart ou remarque |
|---|---|---|---|---|---|---|
| Q5 | A1 (l.72) cible Android | chiffre | CONFIRME | « at least 48x48dp, separated by 8dp of space or more » ; « about 9mm » | https://support.google.com/accessibility/android/answer/7101858?hl=en | La page recommande aussi « 7-10mm ». |
| Q5 | A2 (l.73) 1 cm, 2 mm | chiffre | CONFIRME | « its minimum size should be 1cm × 1cm (0.4in x 0.4in) » ; « about 2mm of spacing — the often-recommended minimum » | https://www.nngroup.com/articles/touch-target-size/ | NN/g attribue le 1 cm à Parhi, dont le résumé écrit 9,2 et 9,6 mm. |
| Q5 | A3 (l.74) pouce 9,2 / 9,6 mm | chiffre | CONFIRME | Résumé : 9,2 mm (gestes isolés), 9,6 mm (en série) ; aucun nombre de participants | https://www.microsoft.com/en-us/research/?p=155150 | Citation rendue en reformulation par l'outil, mêmes chiffres. |
| Q5 | A4 (l.75) échelle GOV.UK | chiffre | CONFIRME | Petit écran 53, 32, 27, 21, 21, 19, 16 px ; grand 80, 48, 36, 27, 24, 19, 16 | https://design-system.service.gov.uk/styles/type-scale/ | Aucun minimum écrit. |
| Q5 | A5 (l.76) police, âgés | chiffre | CONFIRME | « older adults preferred larger font sizes » ; 12 études ; 01/08/2022 | https://pmc.ncbi.nlm.nih.gov/articles/PMC9376262/ | La page parle aussi d'une taille critique (0,15° à 0,3°). 100 000 caractères sur 118 639 lus. |
| Q5 | A6 (l.77) montre | chiffre | CONFIRME | « <300 ms for the bar chart, <220 ms for the donut chart, and in <1780 ms » | https://www.microsoft.com/en-us/research/uploads/prod/2018/08/GlanceableVis-InfoVis2018.pdf | 28,73 x 28,73 mm, 7/12/24 valeurs : lus dans le PDF. Montre, pas téléphone. |
| Q5 | A7 (l.78) tablette | chiffre | CONFIRME | « total correct answers = 91/104 » ; 74/104 ; 76/104 ; « (8/13) », « (12/13) » | https://cs.au.dk/~elm/pdf/touchinsight.pdf | Le 76/104 est l'interface « classical » sur grand écran. |
| Q5 | B1 (l.86) fr-MA signes | principal | CONFIRME | decimal ",", group ".", list ";" ; version « 49.0.0 » | https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-numbers-full/main/fr-MA/numbers.json (+ package.json) |  |
| Q5 | B2 (l.87) point contributed | principal | CONFIRME | <group draft="contributed">.</group> | https://raw.githubusercontent.com/unicode-org/cldr/main/common/main/fr_MA.xml |  |
| Q5 | B3 (l.88) fr général | principal | CONFIRME | decimal ",", group espace (code non lisible) | https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-numbers-full/main/fr/numbers.json | Le U+202F « mesuré plus bas » n'est porté par aucune page (voir M2). |
| Q5 | B4 (l.89) monnaie | principal | CONFIRME | "#,##0.00 ¤" ; "#,##0.00 ¤;(#,##0.00 ¤)" | https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-numbers-full/main/fr-MA/numbers.json |  |
| Q5 | B5 (l.90) pourcentage | principal | CONFIRME | "#,##0 %" | https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-numbers-full/main/fr-MA/numbers.json |  |
| Q5 | B6 (l.91) nom MAD | principal | CONFIRME | "dirhams marocains" ; aucun champ symbol | https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-numbers-full/main/fr-MA/currencies.json et fr/currencies.json |  |
| Q5 | B7 (l.92) ar-MA | principal | CONFIRME | "latn" ; "," ; "." ; symbole "د.م." | https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-numbers-full/main/ar-MA/numbers.json et currencies.json |  |
| Q5 | B8 (l.93) ISO 4217 | chiffre | CONFIRME | MAD, 504, 2 décimales, MOROCCO et WESTERN SAHARA ; Pblshd 2026-09-17 | https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml |  |
| Q5 | B9 (l.94) dates fr-MA | principal | CONFIRME | "dd/MM/y", "d MMM y", "d MMMM y", "HH:mm" | https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-dates-full/main/fr-MA/ca-gregorian.json |  |
| Q5 | B10 (l.95) mois fr-MA | principal | CONFIRME | jan., fév., mar., avr., mai, jui., juil., août, sept., oct., nov., déc. | https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-dates-full/main/fr-MA/ca-gregorian.json |  |
| Q5 | B11 (l.96) mois ar-MA | principal | CONFIRME | يناير … ماي … يوليوز، غشت، شتنبر … دجنبر | https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-dates-full/main/ar-MA/ca-gregorian.json |  |
| Q5 | B12 (l.97) symbole avant/après | principal | CONFIRME | « might appear before or after the value » ; 2023-07-20 | https://learn.microsoft.com/en-us/globalization/locale/currency-formats |  |
| Q5 | B13 (l.98) Intl | principal | CONFIRME | « output may vary between implementations, even within the same locale » ; Nov 13, 2026 | https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat/format |  |
| Q5 | B14 (l.99) HCP | chiffre | CONFIRME | « s’est établi à 1 720,2 milliards de dirhams en 2025 » ; « 36 828 330 » ; « 31/12/2026 » | https://www.hcp.ma/ et la note a4377 | Le JJ/MM/AAAA vient de l'accueil ; la note écrit la date en lettres. |
| Q5 | B15 (l.100) Office des changes | chiffre | CONFIRME | « 895.635 MDH contre 752.183 MDH » ; « 2.000 dirhams » | https://www.oc.gov.ma/ |  |
| Q5 | C1 (l.111) séparateur CSV | principal | CONFIRME | « Excel utilise le caractère séparateur de liste Windows pour le délimiteur dans .csv fichiers » | https://learn.microsoft.com/fr-FR/office/troubleshoot/excel/formula-errors | Date 11/10/2026 confirmée. |
| Q5 | C2 (l.112) virgule par défaut | principal | CONFIRME | « le séparateur de liste (délimiteur) par défaut est une virgule » | https://support.microsoft.com/fr-fr/excel/get-started/import-or-export-text-txt-or-csv-files |  |
| Q5 | C3 (l.113) point-virgule | principal | CONFIRME | « envisagez de remplacer le séparateur décimal par défaut par une virgule. Cela oblige Excel à utiliser un point-virgule » | https://support.microsoft.com/fr-fr/excel/get-started/import-or-export-text-txt-or-csv-files | C'est une manipulation proposée (changer le décimal), pas un réglage observé. |
| Q5 | C4 (l.114) séparateurs système | principal | CONFIRME | « uses the system separators that are defined in the regional settings » | https://support.microsoft.com/en-us/office/change-the-character-used-to-separate-thousands-or-decimals-c093b545-71cb-4903-b205-aebb9837bd1e |  |
| Q5 | C5 (l.115) assistant d'import | principal | CONFIRME | « To convert a column of all number characters to the Excel Text format, select Text. » | https://support.microsoft.com/en-us/office/text-import-wizard-c5b02af6-fda1-4440-899f-f78bafe41857 | Délimiteur, encodage, date, Advanced : présents. |
| Q5 | C6 (l.116) précision | chiffre | CONFIRME | « Number precision \| 15 digits » | https://support.microsoft.com/en-us/office/excel-specifications-and-limits-1672b34d-7043-467e-8e27-269d656771c3 |  |
| Q5 | C7 (l.117) dates | principal | CONFIRME | « Unfortunately there is no way to turn this off. » ; CSV absent | https://support.microsoft.com/en-us/office/stop-automatically-changing-numbers-to-dates-452bd2db-cc96-47d1-81e4-72cec11c4ed8 |  |
| Q5 | C8 (l.118) BOM | principal | CONFIRME | « normalement s’il a été enregistré avec BOM (Byte Order Mark) » | https://support.microsoft.com/fr-fr/office/ouverture-correcte-des-fichiers-csv-utf-8-dans-excel-8a935af5-3416-4edd-ba7e-3dfd2bc4a032 | Adresse prise dans T2-Z7 (le point n'en porte pas lui-même). |
| Q5 | C9 (l.119) zéros | principal | CONFIRME | « Excel automatically removes leading zeros, and converts large numbers to scientific notation » | https://support.microsoft.com/en-us/office/keep-leading-zeros-and-large-numbers-1bf7b935-36e1-4985-842f-5dfa51f85fe7 | Idem, adresse de T2-Z7. |
| Q5 | M1 (l.103) Node fr-MA, jamais « DH » | chiffre | SANS-SOURCE | Aucune page ne porte la chaîne ni « jamais DH » | mesure Node de la lane | Les éléments (point, virgule, ¤ après) sont dans CLDR. |
| Q5 | M2 (l.104) Node fr-FR, U+202F/U+00A0 | chiffre | SANS-SOURCE | Aucune page ne porte ces codes | mesure Node de la lane |  |
| Q5 | M3 (l.105) Node ar-MA, U+200F | chiffre | SANS-SOURCE | Aucune page ne porte la chaîne | mesure Node de la lane | Marque invisible présente dans le motif CLDR, code non lisible. |
| Q5 | M4 (l.106) date courte fr-MA | chiffre | CONFIRME | "dd/MM/y" | https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-dates-full/main/fr-MA/ca-gregorian.json | La page porte le format, pas l'exemple 05/01/2027. |
| Q5 | S1 revient : 9 à 10 mm | chiffre | CONFIRME | Google 9 mm, NN/g 1 cm, Parhi 9,2-9,6 mm | https://support.google.com/accessibility/android/answer/7101858?hl=en ; N ; P (ci-dessus) | Réserve d'indépendance juste. |
| Q5 | S2 revient : fr-MA | principal | PARTIEL | ISO : « 2 » décimales seulement ; ni virgule ni ordre de date | six-group.com + CLDR + hcp.ma | ISO ne concorde ni sur la virgule ni sur la date. |
| Q5 | S3 revient : CSV selon le poste | principal | CONFIRME | séparateur de liste Windows ; « no way to turn this off » | pages Microsoft ci-dessus | XLSX bien annoncé comme déduction. |
| Q5 | K1 garder : 48 px / 8 px | chiffre | PARTIEL | « at least 48x48dp, separated by 8dp » | https://support.google.com/accessibility/android/answer/7101858?hl=en | La page écrit dp, pas px : transposition non lue. |
| Q5 | K2 garder : barres/anneau | principal | CONFIRME | « bar and donut charts should be preferred on smartwatch displays » | https://www.microsoft.com/en-us/research/uploads/prod/2018/08/GlanceableVis-InfoVis2018.pdf | Prudence « montre » déjà écrite. |
| Q5 | K3 garder : un seul formateur | principal | CONFIRME | fr-MA group "." | https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-numbers-full/main/fr-MA/numbers.json | Conseil de la lane ; le fait de base tient. |
| Q5 | K4 garder : XLSX typé | principal | CONFIRME | zéros supprimés, notation scientifique | https://support.microsoft.com/en-us/office/keep-leading-zeros-and-large-numbers-1bf7b935-36e1-4985-842f-5dfa51f85fe7 | Le choix XLSX reste une déduction. |
| Q5 | K5 garder : CSV « ; » + BOM | principal | PARTIEL | BOM confirmé ; défaut affiché par Microsoft : la virgule | https://support.microsoft.com/fr-fr/excel/get-started/import-or-export-text-txt-or-csv-files | Le « ; » n'est établi par aucune page pour un poste marocain (la lane le dit en « Non établi »). |
| Q5 | E1 éviter : barres radiales | chiffre | CONFIRME | <1780 ms contre <300 ms | https://www.microsoft.com/en-us/research/uploads/prod/2018/08/GlanceableVis-InfoVis2018.pdf | Mesuré sur montre. |
| Q5 | E2 éviter : chaîne figée | principal | CONFIRME | « You should not compare the results of format() to hardcoded constants. » | MDN (ci-dessus) |  |
| Q5 | E3 éviter : écrire « DH » via Intl | principal | SANS-SOURCE | Aucune page : repose sur la mesure Node | mesure Node de la lane |  |
| Q5 | E4 éviter : ICE en nombre | chiffre | PARTIEL | « 15 digits » ; zéros de tête supprimés | https://support.microsoft.com/en-us/office/excel-specifications… et keep-leading-zeros… | Aucune page lue ne donne la longueur de l'ICE ; 15 chiffres TIENNENT dans la limite de 15 : le risque porte sur les zéros et l'affichage. |
| Q5 | X1 contre : point ou espace | principal | CONFIRME | « 895.635 MDH » ; « 1 720,2 milliards » ; draft="contributed" | oc.gov.ma ; hcp.ma ; fr_MA.xml | CLDR définit le point, il n'écrit pas « 895.635 ». |
| Q5 | X2 contre : DH ou MAD | principal | CONFIRME | MAD (ISO) ; « dirhams » en lettres ; « MDH » | six-group ; hcp.ma ; oc.gov.ma | La page ne développe pas « MDH » en millions. |
| Q5 | X3 contre : tablette plus juste | chiffre | CONFIRME | 91/104 contre 76/104, 13 personnes | https://cs.au.dk/~elm/pdf/touchinsight.pdf |  |
| Q6 | R1 Mercury Insights | principal | CONFIRME | « Charts and tables update automatically as you slice and filter your data. » ; « Launch demo » | https://mercury.com/insights ; demo.mercury.com/dashboard | Billet du 11/03/2026 confirmé. La démo ne rend que « Mercury \| Banking for Startups ». |
| Q6 | R2 Plausible | principal | PARTIEL | « You just saw how Plausible tracks plausible.io » ; « Explore the live demo to see what it looks like. » | https://plausible.io/plausible.io ; /docs ; /docs/dashboard-appearance | La page « démo » ne rend qu'un texte commercial : ni tableau ni titre « Live Demo ». Citations de doc justes (10 et 22/12/2026). |
| Q6 | R3 shadcn | principal | CONFIRME | 4 cartes : titre, valeur, variation, phrase, pied | https://ui.shadcn.com/examples/dashboard |  |
| Q6 | R4 Tremor blocs | chiffre | CONFIRME | "grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3" ; « KPI Cards » | https://blocks.tremor.so/blocks/kpi-cards |  |
| Q6 | R5 Qonto | principal | CONFIRME | alt : « …Tableau de bord, Solde disponible, Mode sombre… » | https://qonto.com/fr/accounting/dashboard | Mode sombre : dans le texte alternatif seulement. |
| Q6 | R6 Pennylane | principal | CONFIRME | « l'état de votre trésorerie, votre chiffre d'affaires, les encours clients » ; 31/01/2024 | https://www.pennylane.com/fr/blog/produit/tableaux-de-bord-gestion | Légende « Tableau de bord entreprises ». |
| Q6 | R7 Ramp | principal | CONFIRME | « total budget, actuals, committed spend, monthly utilization, and budget owners » | https://support.ramp.com/budgets-overview-and-setup |  |
| Q6 | R8 Xero | chiffre | CONFIRME | « cash in and cash out projections for 30 and 90 days » ; © 2026 | https://www.xero.com/my/accounting-software/dashboard/ |  |
| Q6 | R9 Vercel | chiffre | CONFIRME | « export up to 250 entries » ; lastUpdated 2026-11-18 | https://vercel.com/docs/analytics |  |
| Q6 | R10 Linear | principal | CONFIRME | « highlight related data in the table below the graph » | https://linear.app/docs/insights |  |
| Q6 | R11 PostHog | principal | CONFIRME | « tiles are automatically stacked in a single column » | https://posthog.com/docs/product-analytics/dashboards | « clair » ne se lit pas dans le texte. |
| Q6 | R12 GitHub Traffic | principal | CONFIRME | « uses the UTC+0 timezone » ; « hover over a specific day » ; « update hourly » | https://docs.github.com/en/repositories/viewing-activity-and-data-for-your-repository/viewing-traffic-to-a-repository |  |
| Q6 | R13 cal.com | principal | CONFIRME | « Cal.com, Inc. is an Open Startup… updated every hour. » | https://cal.com/open | Growth, Team, Morale ; aucune valeur rendue. |
| Q6 | R14 Metabase | principal | CONFIRME | « real life examples built by real Metabase users » | https://www.metabase.com/examples |  |
| Q6 | R15 Stripe balance | principal | CONFIRME | « Balance summary report » ; « in PDF or CSV format » | https://docs.stripe.com/reports/balance.md | C'est la doc, pas l'écran (la lane le dit). |
| Q6 | 1 | chiffre | CONFIRME | « There are two dark themes: Gray 90 and Gray 100. » ; #262626, #161616 | https://carbondesignsystem.com/elements/color/overview/ | Sep 25, 2026. |
| Q6 | 2 | échantillon | CONFIRME | « layers become one step lighter with each added layer » | https://carbondesignsystem.com/elements/color/overview/ |  |
| Q6 | 3 | principal | CONFIRME | « In dark themes, the lightest color denotes the largest values. » | https://carbondesignsystem.com/data-visualization/color-palettes/ | Palettes monochromes. |
| Q6 | 4 | principal | CONFIRME | « raised surfaces are lighter to help differentiate elevations » ; aucun hex | https://atlassian.design/foundations/elevation |  |
| Q6 | 5 | chiffre | CONFIRME | « meet or exceed a 3:1 contrast ratio on a dark color.neutral.950 (#18171d) » | https://design.gitlab.com/data-visualization/color | 15/07/2026. |
| Q6 | 6 | chiffre | CONFIRME | « the `500` step has at least a 3:1 contrast ratio on both » ; échelle 500 vers 50 | https://design.gitlab.com/data-visualization/color |  |
| Q6 | 7 | chiffre | CONFIRME | « #121212 » ; 87 %, 60 %, 38 % | https://codelabs.developers.google.com/codelabs/design-material-darktheme/index.html |  |
| Q6 | 8 | principal | CONFIRME | « More saturated colors tend to visually "vibrate" against darker backgrounds » | https://codelabs.developers.google.com/codelabs/design-material-darktheme/index.html |  |
| Q6 | 9 | principal | PARTIEL | « changed to tonal color overlays in Material 3. The overlay color comes from the primary color slot. » | https://developer.android.com/develop/ui/compose/designsystems/material3 | « plus par un simple blanc » n'est pas écrit sur la page. |
| Q6 | 10 | chiffre | CONFIRME | .dark : oklch(0.145 0 0), --card 0.205, bordure 10 %, chart-1 à 5 | https://ui.shadcn.com/docs/theming |  |
| Q6 | 11 | chiffre | CONFIRME | dark-tremor DEFAULT "colors.gray[900]" ; « we use bg-slate-950 » | https://npm.tremor.so/docs/getting-started/installation |  |
| Q6 | 12 | chiffre | CONFIRME | « Avoid using highly contrasting colors or content in dark mode. » ; #141414 | https://ant.design/docs/spec/dark | #141414 = valeur du sélecteur. |
| Q6 | 13 | chiffre | PARTIEL | contentFontSize 24 ; titleFontSize 14 | https://ant.design/components/statistic/ | Aucune marge de carte sur la page ; le 16 n'est que le jeton global « padding », pas celui de la carte. |
| Q6 | 14 | chiffre | CONFIRME | "tremor-metric": ["1.875rem", { lineHeight: "2.25rem" }] ; font-semibold | https://npm.tremor.so/docs/getting-started/installation ; https://blocks.tremor.so/blocks/kpi-cards |  |
| Q6 | 15 | chiffre | CONFIRME | « relative w-full rounded-lg border p-6 » | https://www.tremor.so/docs/ui/card |  |
| Q6 | 16 | échantillon | CONFIRME | « To display the same metric over a period of time (use a chart instead). » | https://design.gitlab.com/data-visualization/single-stat |  |
| Q6 | 17 | principal | CONFIRME | « Acquisition needs attention » | https://ui.shadcn.com/examples/dashboard |  |
| Q6 | 18 | principal | CONFIRME | « Include trend indicators when historical comparison adds context. » | https://shopify.dev/docs/api/app-home/patterns/compositions/metrics-card |  |
| Q6 | 19 | chiffre | CONFIRME | « Limit the sum of modules to 5-9 » ; « One card, one topic. » | https://ant.design/docs/spec/visualization-page |  |
| Q6 | 20 | chiffre | PARTIEL | "gap-6" | https://blocks.tremor.so/blocks/kpi-cards | La page ne donne pas 24 px (déduction annoncée par la lane). |
| Q6 | 21 | chiffre | PARTIEL | « Short is 168 pixels, Standard is 320 pixels, and Tall is 512 pixels. » | https://grafana.com/docs/grafana/latest/dashboards/build-dashboards/create-dashboard/ | 168/320/512 justes (rangées d'une grille auto). « 50 à 2000 » est la hauteur MINIMALE en Auto fit (tableaux et texte) ; maximale : 50 à 10000. |
| Q6 | 22 | principal | CONFIRME | « Remember to set a `min-h-[VALUE]` on the `ChartContainer` component. » | https://ui.shadcn.com/docs/components/chart | Les exemples emploient 200 px, sans le recommander. |
| Q6 | 23 | principal | PARTIEL | « The Balance summary report works like a bank statement » | https://docs.stripe.com/reports/balance.md | La citation « It works like… » n'est pas mot pour mot (pas de « It »). |
| Q6 | 24 | échantillon | CONFIRME | « access financial reports for an accounting-grade view » | https://docs.stripe.com/dashboard/basics |  |
| Q6 | 25 | principal | CONFIRME | « circular visualizations require a lot of space to communicate little information » | https://www.nngroup.com/articles/dashboards-preattentive/ | 18/06/2017. |
| Q6 | V1 voix QuickBooks | chiffre | CONFIRME | « buried three layers deep » ; « USELESS with one data point » ; « messed up the UI » | quickbooks.intuit.com/community/…284013 | 10 auteurs utilisateurs distincts dans le fil ; les 5 « sur l'aspect » sont un tri de la lane. |
| Q6 | V2 voix Xero | chiffre | PARTIEL | « far too busy » ; « The graphs are too big » ; « 3 to 4 columns » | productideas.xero.com/…50098983…?page=21 | Sur cette page, les avis d'utilisateurs vont d'avril à juin 2026 (les dates de 2025 sont des réponses de Xero) ; 17 auteurs distincts sur la page, pas 7. Page 21 = une page de commentaires sur 22. |
| Q6 | V3 voix Q27 | chiffre | CONFIRME | « Suddenly everything has changed. » ; 20/11/2025 | quickbooks.intuit.com/community/…132089 | 1 auteur, plus une réponse de l'équipe. |
| Q6 | F1 revient : surfaces plus claires | principal | CONFIRME | « The more elevated the surface is, the stronger and brighter the overlay becomes. » | https://codelabs.developers.google.com/codelabs/design-material-darktheme/index.html (+ Carbon, Atlassian, shadcn) |  |
| Q6 | F2 revient : revalider les couleurs (3:1) | chiffre | PARTIEL | GitLab seul écrit 3:1 ; la page Google ne donne aucun ratio | https://design.gitlab.com/data-visualization/color ; https://codelabs.developers.google.com/codelabs/design-material-darktheme/index.html | shadcn donne des valeurs, sans consigne de revalider ; Carbon : ordre propre au sombre, pas de 3:1. |
| Q6 | F3 revient : valeur 24 à 30 px | chiffre | PARTIEL | Ant « 24 » ; Tremor « 1.875rem » | https://ant.design/components/statistic/ ; https://npm.tremor.so/docs/getting-started/installation | 30 px est une conversion (1 rem = 16 px), non lue. |
| Q6 | F4 revient : 320 / 170-180 px | chiffre | PARTIEL | Stripe : « 180 », « 320 » ; Grafana : hauteurs de rangée 168/320 | https://grafana.com/docs/grafana/latest/dashboards/build-dashboards/create-dashboard/ ; https://docs.stripe.com/stripe-apps/patterns/chart-layout | Grafana mesure des rangées de panneaux, pas des graphiques. |
| Q6 | F5 revient : une colonne | principal | CONFIRME | « stacked in a single column » ; « stacked layout on small screens » ; grid-cols-1 | PostHog, Shopify, Tremor (ci-dessus) |  |
| Q6 | F6 revient : peu de modules | principal | PARTIEL | Ant « 5-9 », « One card, one topic » ; NN/g : « single-page view » | https://www.nngroup.com/articles/dashboards-preattentive/ | NN/g, dans le passage lu, ne dit pas « un sujet par carte » ni « peu de modules ». |
| Q6 | G1 Mercury | principal | FAUX | « Mercury is a fintech company, not an FDIC-insured bank. » | https://mercury.com/insights | La lane écrit « c'est une banque américaine » : faux. Le reste (graphique et table filtrés ensemble) est juste. |
| Q6 | G2 Stripe | principal | CONFIRME | starting/ending balance, activity, payouts ; export par section | https://docs.stripe.com/reports/balance.md |  |
| Q6 | G3 Linear | principal | CONFIRME | table sous le graphique ; scatterplot ; repères « 25%, 50%, 75%, and 95% » | https://linear.app/docs/insights |  |
| Q6 | G4 Ramp | principal | CONFIRME | actuals, committed spend, monthly utilization | support.ramp.com (ci-dessus) |  |
| Q6 | G5 Xero, QuickBooks | principal | CONFIRME | « graphs are too big » ; « one data point » ; 3 ou 4 colonnes selon la fenêtre | fils ci-dessus |  |
| Q6 | G6 shadcn / Tremor | principal | CONFIRME | carte et couleurs sombres définies | https://ui.shadcn.com/docs/theming | Jugement de la lane. |
| Q6 | H1 contre « plus d'air » | principal | PARTIEL | « too much white space and padding… » ; « denser » (consulté chaque jour ou semaine) | https://databox.com/dashboard-design-mistakes ; https://dev.to/futhgar/… ; https://linear.app/now/dashboards-best-practices | La phrase Databox est d'un contributeur cité (John Li, Fig Loans), pas l'avis de Databox. Linear et dev.to confirmés. |
| Q6 | H2 grands graphiques | principal | CONFIRME | « The graphs are too big » | productideas.xero.com (ci-dessus) |  |
| Q6 | RP rapprochement (l.169-171) | chiffre | PARTIEL | Stripe 180/320 ; Grafana Standard 320 ; Genesys « Gutter 24px » bureau | stripe chart-layout ; grafana ; https://spark.genesys.com/latest/foundations/layout-grids/layout-grids-OfTrAuzR | Genesys 24 px confirmé (bureau seul). La « concordance à 320 pour un graphique principal » est forcée (voir F4). |

## Décompte

| fichier | type | CONFIRME | PARTIEL | FAUX | ILLISIBLE | SANS-SOURCE | total |
|---|---|---|---|---|---|---|---|
| T3-Q5 | chiffre | 15 | 2 | 0 | 0 | 3 | 20 |
| T3-Q5 | principal | 27 | 2 | 0 | 0 | 1 | 30 |
| T3-Q5 | **tous** | 42 | 4 | 0 | 0 | 4 | 50 |
| T3-Q6 | chiffre | 15 | 8 | 0 | 0 | 0 | 23 |
| T3-Q6 | principal | 26 | 5 | 1 | 0 | 0 | 32 |
| T3-Q6 | échantillon | 3 | 0 | 0 | 0 | 0 | 3 |
| T3-Q6 | **tous** | 44 | 13 | 1 | 0 | 0 | 58 |
| **les deux** | | 86 | 17 | 1 | 0 | 4 | 108 |

## Points à corriger dans la lane

**T3-Q6**
- FAUX, G1 : « c'est une banque américaine ». Juste : « Mercury est une société de technologie financière, pas une banque
  assurée FDIC ; les services bancaires passent par des banques partenaires ».
- Point 21 : « Grafana : rangées de 168, 320 ou 512 px, ou hauteur libre en pixels ; en Auto fit (tableaux et texte),
  minimum 50 à 2000 et maximum 50 à 10000 ».
- F4 et rapprochement : « Stripe Apps écrit 180 px (carte d'accueil) et 320 px (graphique de détail) ; Grafana a des
  rangées de panneaux de 168 et 320 px (pas une règle de hauteur de graphique) ».
- Point 13 : « Ant : titre 14, valeur 24 ; la marge de la carte n'est pas donnée ».
- V2 : « avis d'utilisateurs d'avril à juin 2026 sur la page 21 (une page de commentaires sur 22) ; au moins 7 auteurs sur
  l'aspect, 17 auteurs sur la page ».
- F2 : le 3:1 est écrit par GitLab seul. F3 : « 24 px (Ant), 1,875 rem (Tremor) ». F6 : la consigne « un sujet par carte,
  5 à 9 modules » est celle d'Ant seul.
- R2 : la « démo » Plausible ne rend aucun tableau à la lecture : à ouvrir à la main avant de la citer.
- Points 9, 20, 23 et H1 : voir la colonne « écart ».

**T3-Q5**
- K1 : écrire « au moins 48 x 48 dp, 8 dp d'écart (Android) » ; passer en px CSS est un choix à annoncer.
- E4 : « Excel garde 15 chiffres : un identifiant en nombre perd ses zéros de tête et peut s'afficher en notation
  scientifique ». La longueur de l'ICE reste à sourcer.
- S2 : ISO ne porte que les deux décimales ; virgule et ordre de la date viennent de CLDR et des sites officiels.
- K5 : le « ; » est à prouver sur le poste du comptable.
- M1, M2, M3, E3 : mesures faites en exécutant du code, à garder étiquetées « mesure », jamais comme source.

## Échantillon

Q5 : tous les points restants sont dans les tableaux « Valeurs lues » (types chiffre ou principal) : pas de reste à
échantillonner. Q6 : un sur cinq des points de donnée sans chiffre (points 2, 16, 24) : 3 sur 3 CONFIRME. Échantillon non
en échec. Les autres points sans chiffre ont aussi été rouverts.

## Sources refusées

Aucun 403 ni 429 dans cette session. Les adresses que les lanes déclarent refusées n'ont pas été retentées.
`developer.apple.com/design/human-interface-guidelines/accessibility` : titre seul, comme l'écrit Q5.
Écrans nommés : les 15 adresses répondent. Deux démos ne montrent rien à la lecture (Plausible : texte commercial ;
Mercury : titre seul). Les comptages « 39 pages » (Q5) et « 71 adresses » (Q6) n'ont pas été recontrôlés.

## Textes adressés aux agents

Ignorés, rien installé ni connecté : docs.stripe.com (rapport de solde, accueil du Dashboard, mise en page de graphiques :
installer la CLI et les skills) ; vercel.com/docs/analytics (commandes d'installation de plugin en tête) ;
linear.app/docs/insights (note « For agents » vers un serveur MCP).
