# R22 — Beauté dans le détail, tour 3 (26/12/2026)

Complète R9-beaute.md et R13-beaute-tour2.md (Jira densité/icônes, Airtable palette, chiffres tabulaires, modes sombres d'éditeurs y sont déjà : ici seulement ce qui ajoute ou précise).

## Limites à lire avant tout

- 24 appels `WebSearch` (mode standard), 0 page ouverte, aucun `WebFetch`. Tout est `(résumé)` : ce que le moteur dit des pages, jamais une citation vérifiée.
- `*` après une URL = le résumé mêle plusieurs pages, le rattachement est déduit.
- Type : **U** = propos d'utilisateur ; **E** = éditeur/vendeur ; **T** = tiers (guide, norme, étude, blog). Seuls les U sont des avis d'utilisateurs.
- Axe : B = beauté, S = facilité, F = fonction. Dates et métiers des auteurs inconnus sauf mention.

## Recherches faites (requêtes exactes)

1. `data table design complaints users too much whitespace after redesign "less dense" inventory software reddit`
2. `Hacker News new redesign looks pretty but slower, lower information density, data table users hate`
3. `Nielsen Norman data tables design zebra striping frozen header column alignment research`
4. `IBM Carbon OR Shopify Polaris data table guidelines align numbers right tabular figures row height`
5. `users say Linear is beautiful software why "fast" "clean" review complaints too gray low contrast`
6. `Attio OR Mercury review "beautiful" UI users love design complaint`
7. `NetSuite interface ugly outdated users complain reddit OR capterra screens colors`
8. `Dolibarr avis interface moche vieillotte utilisateurs forum`
9. `new Jira OR Gmail OR Salesforce Lightning redesign users complain less information on screen, more scrolling, prettier but slower`
10. `Odoo 17 OR 18 new design complaints "too much white space" list view rows spacing users want compact`
11. `Shopify admin new design complaints inventory page compact view fewer products visible merchants 2025 2026`
12. `animations in work software annoying users "turn off animations" slows me down enterprise app`
13. `skeleton screens vs spinners research users perceived loading Nielsen Norman complaints skeleton loader`
14. `empty states design guidelines first use Atlassian Polaris Carbon illustration users annoying`
15. `long forms usability GOV.UK one thing per page vs single page expert users data entry complaint too many steps`
16. `dark mode users request inventory app OR warehouse app; dark mode readability research Nielsen Norman light mode better`
17. `status colors only red green badges color blind users complaint inventory low stock dashboard "can't tell"`
18. `icons without labels users complain redesign "can't tell what the icons mean" software toolbar monochrome icons harder to find`
19. `product thumbnails in inventory list user request "show images in list view" helps picking wrong item identify parts`
20. `tabular figures digits jumping misaligned numbers font complaint Inter tabular-nums slashed zero financial tables design`
21. `Sage OU SAP avis "interface" "vieillotte" OR "austère" OR "pas intuitive" gestion de stock utilisateur avis`
22. `Stripe dashboard OR Notion OR Airtable redesign users hate new look harder to scan 2025`
23. `frozen first column spreadsheet-like table request inventory users horizontal scroll lose item name sticky column feature request`
24. `Mercury banking dashboard design users say beautiful clean interface reviews Katana "visual" "color coded" love`

## Points de donnée

### Densité et refontes « jolies mais moins pratiques »

| n° | axe | type | produit | ce qui est dit (résumé) | source |
|---|---|---|---|---|---|
| R22-001 | B | T | panneau de contrôle d'entreprise | Étude de cas : blanc ajouté autour des en-têtes et des lignes ; refonte retirée en moins d'un mois, les utilisateurs voulant tout à portée comme avant. (résumé) | https://uxdesign.cc/how-white-space-killed-an-enterprise-app-and-why-data-density-matters-b3afad6a5f2a |
| R22-002 | S | T | tableaux | Trop de blanc force l'œil à peiner pour suivre une donnée d'un bout à l'autre de la ligne. (résumé) | https://balsamiq.com/blog/data-table-design/* |
| R22-003 | B | E | Smartsheet | Mise à jour (mars 2026) : marges horizontales et espacement des cellules réduits pour montrer plus de données. (résumé) | https://www.smartsheet.com/content-center/table-view-density-updates-now-generally-available |
| R22-004 | S | E | Dynatrace | Trois densités réglables (hauteur de ligne et marges), dont une compacte. (résumé) | https://developer.dynatrace.com/design/components/tables/DataTable/usage/ |
| R22-005 | S | T | outils d'usage fréquent | Le blanc convient à l'usage occasionnel ; les utilisateurs intensifs profitent d'écrans plus denses. (résumé) | https://pminterview--ft-io.netlify.com/blog/ui-density/ |
| R22-006 | S | T | outil cité par l'auteur | Espacement rendu réglable : aéré par défaut pour les nouveaux, dense pour les anciens. (résumé) | https://pminterview--ft-io.netlify.com/blog/ui-density/ |
| R22-007 | S | U | outil (demande) | Colonnes si « rembourrées » que les tableaux montrent trop peu de données (demande sur la feuille de route de Port). (résumé) | https://roadmap.port.io/ideas/p/tables-show-too-little-data-due-to-columns-padding* |
| R22-008 | B | U | client Hacker News tiers | Rafraîchir est une bonne idée mais la densité d'origine est dure à égaler ; le « moderne » ressemble à un site Bootstrap d'il y a dix ans. (résumé) | https://hn.svelte.dev/item/45632681* |
| R22-009 | S | U | flux HN redessiné | Sur un écran 16:9 on ne voit que 3 articles, contre une trentaine avant. (résumé) | https://news.ycombinator.com/item?id=8574198* |
| R22-010 | B | U | refonte (2014) | Encore une refonte qui rend plus joli plutôt que plus utilisable, avec un lien utile encore plus petit. (résumé) | https://news.ycombinator.com/item?id=8574198* |
| R22-011 | B | U | refonte (2014), avis contraire | Préfère nettement gros texte et blanc généreux à une liste entassée. (résumé) | https://news.ycombinator.com/item?id=8574198* |
| R22-012 | S | U | Jira (2025-26) | Sur portable 14-16", la disposition en « îlots » repousse sous la ligne de flottaison ce qui tenait à l'écran ; demande d'une densité compacte comme Gmail. (résumé) | https://community.atlassian.com/forums/discussion/3318237/severe-screen-space-loss-on-issue-view-due-to-islands-ui-layout-on-laptop-screens |
| R22-013 | S | U | Jira | Le blanc « donne des douleurs au poignet » à force de faire défiler. (résumé) | https://community.atlassian.com/forums/Navigation-Refresh-discussions/Feedback-about-degraded-user-experience-and-usability-of-Jira/td-p/3194776* |
| R22-014 | S | U | Jira | Filtres cachés dans un menu déroulant : organiser tableaux et arriérés devient bien plus lent. (résumé) | https://community.atlassian.com/forums/Navigation-Refresh-discussions/Feedback-about-degraded-user-experience-and-usability-of-Jira/td-p/3194776* |
| R22-015 | F | U | Jira / Confluence | Lenteurs, plantages ou rendu inefficace sur longues pages et tableaux complexes. (résumé) | https://community.atlassian.com/forums/Navigation-Refresh-discussions/Feedback-about-degraded-user-experience-and-usability-of-Jira/td-p/3194776* |
| R22-016 | S | E | Atlassian | Position de l'éditeur : moins de 3 % de retours à l'ancien, navigation plus rapide (chiffres internes, contredits par le forum). (résumé) | https://www.atlassian.com/de/blog/announcements/introducing-new-navigation |
| R22-017 | F | U | Shopify | « Disponible » remplacé par « En stock » dans l'édition groupée : il faut ouvrir chaque produit ; certains disent avoir survendu. (résumé) | https://community.shopify.com/t/anyone-else-frustrated-with-new-update-re-inventory-vs-on-hand-quantity/188102/4 |
| R22-018 | S | U | Shopify | Avec des variantes, la colonne affichée en premier coupe les noms de variantes quand on défile vers « Disponible ». (résumé) | https://community.shopify.com/t/anyone-else-frustrated-with-new-update-re-inventory-vs-on-hand-quantity/188102/4* |
| R22-019 | S | U | Shopify | Environ 100 variantes par produit : jusqu'à 10 pages à feuilleter au lieu de tout voir et cliquer. (résumé) | https://community.shopify.com/t/admin-ui-is-a-nightmare/599211* |
| R22-020 | B | U | Shopify | L'admin fait passer l'esthétique avant le fonctionnement et la vitesse ; la recherche est à un clic de plus. (résumé) | https://community.shopify.com/t/admin-panels-poor-design-updates-what-is-shopify-doing/182863* |
| R22-021 | S | U | Shopify (Collections) | Refonte « grand pas en arrière », pas de retour possible à l'ancienne (dit par un membre, pas par Shopify). (résumé) | https://community.shopify.com/t/new-collections-admin-is-a-huge-step-back-can-we-switch-back/654001 |
| R22-022 | B | U | Airtable (2025) | Refonte imposée, subite et irréversible : la soudaineté provoque autant de colère que le dessin. (résumé) | https://community.airtable.com/product-discussions-71/new-base-ui-45686* |
| R22-023 | B | U | Airtable (2025) | Un membre dit que ses nombreux utilisateurs en entreprise sont tous perdus et la jugent inutilisable. (résumé) | https://community.airtable.com/base-design-9/the-update-no-one-asked-for-31189* |
| R22-024 | S | U | Airtable (2025) | On ne peut pas redimensionner la barre latérale. (résumé) | https://community.airtable.com/base-design-9/feedback-on-the-new-airtable-design-less-comfortable-and-no-sidebar-resizing-45714* |

### Tableaux : zébrures, figé, alignement

| n° | axe | type | produit | ce qui est dit (résumé) | source |
|---|---|---|---|---|---|
| R22-025 | S | T | NN/g | En-tête et première colonne figés aident à savoir quelle ligne on lit, avec bordures légères et zébrures. (résumé) | https://nngroup.com/articles/data-tables |
| R22-026 | B | T | NN/g | Une ombre discrète fait comprendre que la partie figée passe au-dessus des données qui défilent. (résumé) | https://nngroup.com/articles/data-tables |
| R22-027 | S | T | étude Adobe (mobile) | En-têtes figés : tâches terminées plus vite. (résumé) | https://research.adobe.com/publication/web-table-formatting-affects-readability-on-mobile-devices |
| R22-028 | B | T | étude Adobe (mobile) | Zébrures : aucun gain de vitesse, mais préférées. (résumé) | https://research.adobe.com/publication/web-table-formatting-affects-readability-on-mobile-devices |
| R22-029 | B | T | A List Apart | Zébrures : pas de gain constant de précision ni de vitesse, les participants les préfèrent. (résumé) | https://alistapart.com/article/zebrastripingdoesithelp/ |
| R22-030 | B | T | Cisco (guide) | Zébrures conseillées sur les tableaux larges et denses, gênantes sur les simples. (résumé) | https://www.cisco.com/site/us/en/cisco-design/muse/patterns/table.html |
| R22-031 | B | T | Adobe Spectrum | Texte à gauche, nombres à droite, en-tête aligné comme sa colonne, jamais de centrage. (résumé) | https://spectrum.adobe.com/page/table |
| R22-032 | B | T | Shopify Polaris | Même règle : « numeric » à droite, « text » à gauche, pas de centrage. (résumé) | https://polaris.shopify.com/components/tables/data-table |
| R22-033 | B | T | IBM Carbon | Cinq hauteurs de ligne : 24, 32, 40, 48 et 64 px. (résumé) | https://carbondesignsystem.com/components/data-table/style |
| R22-034 | B | T | IBM Carbon | L'en-tête suit la hauteur des lignes, la pagination aussi. (résumé) | https://carbondesignsystem.com/components/data-table/usage/ |
| R22-035 | S | T | IBM Carbon | 64 px réservé aux lignes à deux lignes de texte. (résumé) | https://carbondesignsystem.com/components/data-table/usage/ |
| R22-036 | S | U | Glide | Sans première colonne figée, on perd le contexte : le nom ou l'ID disparaît au défilement. (résumé) | https://community.glideapps.com/t/column-and-row-freezing-in-data-grid/79441 |
| R22-037 | S | U | Qlik | La colonne « magasin » sort de l'écran : on ne sait plus à quel magasin est la ligne. (résumé) | https://community.qlik.com/t5/Visualization-and-Usability/Frozen-Columns-Support-in-Straight-Table/m-p/2550866 |
| R22-038 | F | U | HubSpot | Demande de figer le nom ; « sur le radar » sans date. (résumé) | https://community.hubspot.com/t/freeze-the-first-column-with-contact-or-company-name/24904 |
| R22-039 | F | U | Metabase | Figer des colonnes : demandé, pas pris en charge au moment de la réponse. (résumé) | https://discourse.metabase.com/t/is-it-possible-to-freeze-columns-rows-on-table-views/23972 |
| R22-040 | F | U | Confluence (bases) | Pas de première colonne figée en natif. (résumé) | https://community.atlassian.com/t5/Confluence-Databases-discussions/Feature-request-Freeze-first-column-like-in-excell/td-p/2839162 |
| R22-041 | F | U | Knack | En-tête figé demandé ; les bricolages en JavaScript cassent le tri. (résumé) | https://forums.knack.com/t/freeze-table-columns-and-rows/9840 |
| R22-042 | S | E | Odoo (module tiers 17) | Module payant : bouton confort / compact pour voir plus de lignes (indice de demande, non mesurée). (résumé) | https://apps.odoo.com/apps/modules/17.0/list_density_toggle_achie |
| R22-043 | S | E | Odoo (module tiers 19) | Module gratuit : trois densités, choix gardé par utilisateur. (résumé) | https://apps.odoo.com/apps/modules/19.0/no_list_density |
| R22-044 | B | E | Odoo (module 18) | Argumentaire : depuis la V17 le dessin est si épuré qu'on n'identifie plus les champs. (résumé) | https://apps.odoo.com/apps/themes/18.0/udoo_om_ux* |
| R22-045 | S | U | Odoo 16 | Sur la commande, distance entre champs bien plus grande ; veut la réduire. (résumé) | https://www.odoo.com/forum/help-1/odoo-16-screen-layout-issue-224021 |

### Couleurs d'état, icônes, chiffres

| n° | axe | type | produit | ce qui est dit (résumé) | source |
|---|---|---|---|---|---|
| R22-046 | S | T | daltonisme | Le rouge-vert est l'atteinte la plus courante : un état porté par la seule couleur devient illisible. (résumé) | https://www.umassp.edu/inclusive-by-design/creating-inclusive-experience/create-inclusive-content/do-not-use-color-only* |
| R22-047 | F | T | stock (chaîne mode) | Un responsable daltonien peut mal lire une alerte de rupture signalée par la couleur seule. (résumé) | https://www.style3d.com/blog/?p=16876 |
| R22-048 | S | T | badges | Doubler la couleur d'une forme, d'une icône et d'un mot ; une icône identique qui change seulement de teinte est l'erreur courante. (résumé) | https://ux.redhat.com/elements/badge/accessibility/* |
| R22-049 | S | U | GitLab | Icônes rouges et vertes : impossible de voir d'un coup d'œil ce qui a échoué (demande de mode daltonien). (résumé) | https://gitlab.com/gitlab-org/gitlab/-/issues/209836 |
| R22-050 | F | E | Meraki | Mode daltonien ajouté : bleu, orange et un autre rouge à la place du rouge et vert. (résumé) | https://community.meraki.com/t5/Feature-Announcements/Colorblind-Assist-Mode-Now-Available-Across-the-Dashboard-to/ba-p/217908 |
| R22-051 | B | T | guide de palette | Les couleurs d'état doivent différer en luminosité et contraste, pas seulement en teinte. (résumé) | https://www.turasdesignsystem.nhs.scot/design/data-visualisation/status-palette/* |
| R22-052 | S | T | UserTesting | Action devinée : 88 % avec libellé, 60 % sans, 34 % pour une icône propre à l'appli. (résumé) | https://www.usertesting.com/blog/user-friendly-ui-icons/ |
| R22-053 | S | T | NN/g | Le libellé d'une icône doit être visible en permanence, surtout en navigation. (résumé) | https://www.nngroup.com/articles/icon-usability/ |
| R22-054 | S | T | tests de barre d'outils (blog) | Les gens se repèrent à la place, pas au dessin : icônes déplacées, ils sont perdus. (résumé) | https://trevorcalabro.substack.com/p/every-icon-needs-a-label* |
| R22-055 | S | T | Blender (guide) | Icône seule acceptée si le contexte est clair, avec infobulle ; les libellés coûteraient beaucoup de place. (résumé) | https://developer.blender.org/docs/features/interface/human_interface_guidelines/icons/ |
| R22-056 | B | T | Material Design (critique 2015) | Un designer doute que les gens comprennent les icônes sans libellé. (résumé) | https://www.freecodecamp.org/news/material-design-and-the-mystery-meat-navigation-problem-65425fb5b52e/ |
| R22-057 | B | T | Inter / CSS | Par défaut les chiffres d'Inter sont proportionnels : ils bougent dans les colonnes et les valeurs qui se rafraîchissent ; activer `tabular-nums`. (résumé) | https://rsms.me/inter/* |
| R22-058 | B | T | polices | Certaines polices n'ont pas de chiffres tabulaires : vérifier avant de compter dessus. (résumé) | https://dev.to/alanwest/tabular-numbers-in-css-font-variant-numeric-vs-monospace-hacks-25cn* |
| R22-059 | B | T | tableaux financiers | Zéro barré avec les chiffres tabulaires pour ne pas confondre 0 et O. (résumé) | https://jianfengwu2022.github.io/blog/post/font-variant-numeric* |

### Photos de produit

| n° | axe | type | produit | ce qui est dit (résumé) | source |
|---|---|---|---|---|---|
| R22-060 | F | E | préparation de commandes (Magento) | L'image est présentée comme l'ajout le plus utile contre les erreurs d'article, à côté du SKU, de l'emplacement, de la quantité et du code-barres. (résumé) | https://moogento.com/blog/magento-picking-lists |
| R22-061 | F | E | catalogue qui grossit | Variantes, tailles et lots se ressemblent à la vitesse de travail : c'est là que la photo sert. (résumé) | https://unicommerce.com/everything-ecommerce/how-do-i-reduce-picking-mistakes-as-my-sku-count-increases.md |
| R22-062 | F | E | Linnworks / Cleverence | La photo n'est qu'une aide : c'est le scan qui attrape le mauvais article. (résumé) | https://www.linnworks.com/blog/picking-errors/* |
| R22-063 | F | E | ShipBob | Une liste de prélèvement numérique porte la photo plus facilement que le papier, comme contrôle. (résumé) | https://www.shipbob.com/blog/picking-list/ |
| R22-064 | F | U | NetSuite | Demande d'afficher la photo de l'article sur la commande client. (résumé) | https://community.oracle.com/netsuite/english/discussion/4224481/inventory-item-pictures-on-sales-order-form |
| R22-065 | B | U | NetSuite | Vignettes qui ne s'affichent pas correctement. (résumé) | https://community.oracle.com/netsuite/english/discussion/4233926/thumbnails-not-showing-up-correctly |
| R22-066 | F | U | Odoo | Demande de photo et description sur l'application de livraison / prélèvement. (résumé) | https://www.odoo.com/hi_IN/forum/help-1/show-product-image-and-sales-description-on-picking-delivery-app-279377 |

### États vides, formulaires longs

| n° | axe | type | produit | ce qui est dit (résumé) | source |
|---|---|---|---|---|---|
| R22-067 | B | T | IBM Carbon | Taille de l'image réglée sur l'espace ; peu de place : texte seul. (résumé) | https://carbondesignsystem.com/patterns/empty-states-pattern/ |
| R22-068 | B | T | eBay | Illustration seulement si elle aide à comprendre ; pas de décor. (résumé) | https://playbook.ebay.com/design-system/patterns/empty-states |
| R22-069 | S | T | SAP Fiori | Titre et description obligatoires ; illustration et bouton facultatifs. (résumé) | https://www.sap.com/design-system/fiori-design-web/v1-148/foundations/best-practices/global-patterns/designing-for-empty-states |
| R22-070 | B | T | Elastic | Plusieurs vides sur un écran : ni illustration ni icône, actions secondaires, pour limiter le bruit. (résumé) | https://eui.elastic.co/pr_8545/new-docs/docs/display/empty-prompt/guidelines/index.html |
| R22-071 | S | T | ServiceTitan | Premier usage : un bouton d'action clair (« Ajouter une intervention »). (résumé) | https://anvil.servicetitan.com/docs/kits/illustrations/empty-states |
| R22-072 | S | T | GOV.UK | Commencer par une chose par page ; accordéons déconseillés. (résumé) | https://www.gov.uk/service-manual/design/form-structure |
| R22-073 | S | T | GOV.UK Forms | Testeurs : une question par page rend le formulaire plus facile (public occasionnel). (résumé) | https://gds.blog.gov.uk/2024/01/12/how-were-making-it-easier-to-access-government-forms-online/ |
| R22-074 | S | T | gouvernement gallois | C'est la recherche utilisateur qui dit quand regrouper des pages. (résumé) | https://www.gov.wales/structuring-forms-govwales |
| R22-075 | F | T | Smashing Magazine | Longue page unique : une expiration peut faire perdre la saisie. (résumé) | https://smashingmagazine.com/2017/05/better-form-design-one-thing-per-page |
| R22-076 | S | T | Parlement britannique | Plusieurs champs par page : pas trop longue, sinon on en saute ; ou révéler les champs seulement s'ils servent. (résumé) | https://designsystem.parliament.uk/how-tos/designing-forms/ |

### Animations, chargement, mode sombre

| n° | axe | type | produit | ce qui est dit (résumé) | source |
|---|---|---|---|---|---|
| R22-077 | B | T | Microsoft (guide Windows) | Les animations gratuites peuvent distraire et agacer ; jamais bloquer ni obliger à regarder. (résumé) | https://learn.microsoft.com/en-us/windows/win32/uxguide/vis-animations |
| R22-078 | S | U | Excel | Pour couper les animations il faut les couper dans tout Windows. (résumé) | https://learn.microsoft.com/en-us/answers/questions/4884599/disable-cell-animation-in-excel-2016?page=2 |
| R22-079 | S | U | Opera | Qui bascule toute la journée entre espaces de travail n'a pas besoin de cette animation. (résumé) | https://forums.opera.com/post/320029 |
| R22-080 | S | U | monday.com | Demande d'un bouton « sans animation » : agaçant, coûte de la batterie, pénible pour des profils TDAH ou autistes. (résumé) | https://community.monday.com/t/button-to-turn-off-all-animations/64338 |
| R22-081 | S | U | Wiki.js | Une animation d'une seconde sur 100 clics par jour = une journée de travail perdue par an (calcul de l'auteur). (résumé) | https://github.com/requarks/wiki/discussions/3436 |
| R22-082 | B | T | Viget (2017) | Indicateur tournant : attente jugée plus courte et mieux vécue qu'avec l'écran squelette. (résumé) | https://viget.com/articles/a-bone-to-pick-with-skeleton-screens |
| R22-083 | B | T | étude ultérieure | Squelette perçu un peu plus court qu'un écran blanc ou un tourniquet ; balayage gauche-droite mieux que pulsation. (résumé) | https://uxdesign.cc/what-you-should-know-about-skeleton-screens-a820c45a571a* |
| R22-084 | S | T | NN/g | Sous 10 s, squelette ou tourniquet conviennent ; le tourniquet va à un seul bloc. (résumé) | https://nngroup.com/articles/skeleton-screens/ |
| R22-085 | B | T | NN/g (mode sombre) | Pas de recherche maison ; les études relues donnent le clair meilleur pour le petit texte, et NN/g ne recommande pas le sombre aux vues normales. (résumé) | https://www.nngroup.com/articles/dark-mode/ |
| R22-086 | B | T | étude étudiante (Aalborg) | Lecture d'actualités sur mobile : le sombre jugé meilleur en lisibilité et satisfaction. (résumé) | https://projekter.aau.dk/dark-mode-user-friendliness-in-mobile-news-reading-applications-d6109b46.html |
| R22-087 | B | T | Material (Google) | À graisse par défaut, pas d'écart notable de lisibilité entre clair et sombre. (résumé) | https://material.io/blog/readability-research |

### Produits cités comme beaux ou laids

| n° | axe | type | produit | ce qui est dit (résumé) | source |
|---|---|---|---|---|---|
| R22-088 | B | U | NetSuite | Encombré et dépassé, saisie pénible pour les moins techniques. (résumé) | https://www.capterra.com/p/135757/NetSuite/reviews/?rating=1* |
| R22-089 | B | U | NetSuite | Interface « extrêmement » datée, champs qui se comportent bizarrement. (résumé) | https://www.capterra.com/p/135757/NetSuite/reviews/* |
| R22-090 | B | U | NetSuite | Synthèse G2 : interface jugée datée ; « interface peu intuitive » comptée dans 227 avis. (résumé) | https://g2.com/products/netsuite/reviews* |
| R22-091 | B | U | NetSuite | Après un changement, tout est devenu lourd et peu intuitif (forum Oracle). (résumé) | https://community.oracle.com/netsuite/english/discussion/4469075/netsuite-interface-issues* |
| R22-092 | B | U | NetSuite (avis contraire) | Certains la trouvent propre ; d'autres disent qu'il faut du temps et de la formation. (résumé) | https://www.capterra.com/p/135757/NetSuite/reviews/* |
| R22-093 | B | T | Dolibarr | Comparatif : interface datée, peu intuitive, rebute les nouveaux. (résumé) | https://tool-advisor.fr/logiciel-erp/dolibarr/* |
| R22-094 | B | T | Dolibarr | « Dense, pleine de champs, un peu vieillotte », mais fait largement le travail pour un outil gratuit. (résumé) | https://digitiz.fr/dolibarr-logiciel-gestion/* |
| R22-095 | B | U | Dolibarr | Le style des modèles est ancien. (résumé) | https://www.capterra.com/p/159500/Dolibarr-ERP-CRM/reviews/* |
| R22-096 | S | U | Dolibarr (avis contraire) | Capterra : facilité d'usage notée 4,3/5. (résumé) | https://www.capterra.fr/software/159500/dolibarr-erp-crm* |
| R22-097 | B | U | Sage 100cloud | Avis agrégés (407, 4,1/5) : interface un peu datée, pas toujours intuitive. (résumé) | https://www.capterra.fr/reviews/156947/sage-100cloud |
| R22-098 | B | T | Sage | Comparatif : interface vieillissante face à QuickBooks ou Pennylane. (résumé) | https://www.lafabriquedunet.fr/logiciel/sage |
| R22-099 | B | U | SAP Business One | Interface « très perfectible », « pas très jolie ». (résumé) | https://softwareadvice.fr/software/2825/sap-business-one-psa* |
| R22-100 | B | U | SAP Business One | Un peu étrange et parfois lente, selon un avis ; conviviale selon un autre. (résumé) | https://www.capterra.fr/reviews/1010597/sap-business-one |
| R22-101 | B | U | Attio | Le dessin élégant, vu sur Twitter, a d'abord attiré (avis G2). (résumé) | https://g2.com/products/attio/reviews* |
| R22-102 | B | U | Attio | Belle, élégante, agréable à utiliser en équipe (Product Hunt). (résumé) | https://www.producthunt.com:443/products/attio/reviews* |
| R22-103 | B | U | Attio | Interface « un peu fade ». (résumé) | https://g2.com/products/attio/reviews* |
| R22-104 | B | U | Attio | Tout est trop petit pour être lu (Trustpilot). (résumé) | https://jp.trustpilot.com/review/attio.com* |
| R22-105 | S | U | Attio | Retrouver les fiches liées est difficile. (résumé) | https://g2.com/products/attio/reviews* |
| R22-106 | S | U | Attio | Les collègues non techniques ont besoin d'être accompagnés. (résumé) | https://g2.com/products/attio/reviews* |
| R22-107 | B | U | Mercury | Interface et parcours salués comme très réussis (Trustpilot, G2). (résumé) | https://www.trustpilot.com/review/mercury.com* |
| R22-108 | F | U | Mercury | Tableau de bord qui donne une vue claire de la trésorerie. (résumé) | https://capterra.com/p/10035709/Mercury/reviews* |
| R22-109 | F | U | Mercury | Beau et simple, mais moins d'outils qu'une banque classique ; liste par jour et filtre de dates mobile limité gênent la revue. (résumé) | https://capterra.com/p/10035709/Mercury/reviews* |
| R22-110 | B | T | Linear | Analyse : propre malgré la densité (espaces réguliers, couleurs sourdes, détails révélés au besoin), chargement sous 200 ms. (résumé) | https://www.925studios.co/blog/linear-design-breakdown-saas-ui-2026 |
| R22-111 | B | E | Linear | Contraste des thèmes clair et sombre augmenté, et un réglage de contraste pour l'accessibilité. (résumé) | https://linear.app/changelog/2024-03-20-new-linear-ui |

## Ce qui ressort

- La plainte la mieux établie après une refonte n'est pas « laid » mais « on voit moins, on clique plus » (001, 012-014, 017-019). La réponse répandue : une densité réglable (004, 006, 042-043).
- Le changement imposé compte autant que le dessin : pas de retour à l'ancien (021-022).
- Première colonne figée : demandée dans au moins six produits (036-041) ; c'est le détail de tableau le plus réclamé par des utilisateurs ici.
- Zébrures : question de goût, pas de vitesse ; en-têtes figés : gain mesuré (027-029).
- Nombres à droite, chiffres tabulaires : accord des guides ; aucune voix contraire trouvée.
- État = couleur + forme + mot (les utilisateurs de GitLab le réclament, Meraki l'a fait).
- Icônes sans mot : mauvais, sauf contexte évident avec infobulle.
- Animations : les seules voix d'utilisateurs trouvées demandent à les couper.
- « Beau » (Linear, Attio, Mercury) = retenue, régularité, vitesse ; le revers cité : fade, trop petit.
- « Laid » (NetSuite, Dolibarr, Sage, SAP B1) = daté et encombré, souvent excusé si l'outil fait le travail.
- Photo d'article : utile pour les articles qui se ressemblent, mais les preuves sont surtout des vendeurs ; le scan reste le vrai contrôle.

## Ce qui se contredit

- Dense ou aéré : la majorité des plaintes vise l'excès de blanc (001, 012-013), un commentateur préfère gros et aéré (011), Attio est jugé trop petit.
- Atlassian annonce moins de 3 % de retours à l'ancien ; son forum dit le contraire (016).
- Squelette contre tourniquet : Viget contre, une étude ultérieure légèrement pour.
- Mode sombre : NN/g préfère le clair, l'étude d'Aalborg le sombre, Material ne voit pas d'écart.
- Une question par page (GOV.UK, public occasionnel) contre densité pour les utilisateurs intensifs (005) : pour un magasinier qui saisit tous les jours, la première règle n'est pas démontrée.
- Dolibarr et SAP B1 : dits datés par les uns, faciles ou conviviaux par d'autres.

## Ce que je n'ai pas trouvé

- Aucune page ouverte ; aucun avis de magasinier, d'installateur solaire ni d'utilisateur marocain.
- Rien de neuf sur la beauté de Katana, Sortly, Fishbowl, Notion, Stripe (voir R9 et R13), ni de refonte Stripe ou Notion contestée.
- Aucune demande de mode sombre venant d'un logiciel de stock ou d'entrepôt ; rien sur Gmail ou Salesforce Lightning.
- Aucune plainte d'utilisateur sur les écrans squelettes ni sur les états vides illustrés (guides seulement).
- Rien sur les saisisseurs experts face aux longs formulaires.
- Aucune étude mesurant l'effet des photos sur les erreurs de prélèvement.
