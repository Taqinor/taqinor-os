# T3-Q1 — Odoo et Pipedrive en profondeur (tableaux de bord et rapports)

Question : comment fonctionnent, de bout en bout, les tableaux de bord et rapports d'Odoo et de Pipedrive (écran par
défaut, définition des chiffres, période et filtres, chiffre vers fiches, comparaison, objectifs, export, envoi
programmé, téléphone, droits, limites écrites) ?
Date de lecture : 01/01/2027.

Décompte : **49 pages tentées / 43 lues / 0 refusée (403 ou 429) / 3 introuvables (404) / 3 illisibles** (forum
Pipedrive redirigé vers sa page d'accueil). Odoo : 23 lues. Pipedrive : 20 lues.
Réserve pour la contre-lecture : les citations viennent de l'outil de lecture, qui résume la page avec un petit modèle.
Les rouvrir avant de s'y appuyer. Plusieurs pages longues n'ont été lues qu'en partie.

## Requêtes (17 sur 20, toutes en anglais, mode standard)
1. Odoo 19 documentation CRM access rights "own documents only" sales reporting salesperson sees only own figures
2. Odoo documentation 19.0 mobile app Android iOS dashboards limitations spreadsheet mobile read-only
3. Odoo forum dashboard spreadsheet problem wrong numbers OR mobile OR access salesperson 2026
4. Odoo forum "dashboard" Odoo 18 OR 19 salesperson cannot see dashboard OR dashboard not working on mobile OR "my dashboard" disappeared
5. Odoo 19.0 documentation sales analysis report "Untaxed Total" salesperson pivot reporting quotations orders
6. Pipedrive support Insights dashboards create report default dashboard date filter period comparison
7. Pipedrive Insights visibility permissions who can see reports other users' data "visibility" scheduled email report limits
8. Pipedrive scheduled email Insights reports send dashboard by email automatically
9. Pipedrive community Insights reports complaint wrong numbers OR scheduled report email OR mobile app dashboard missing
10. Pipedrive Insights click on chart column to see list of deals below report list view
11. Pipedrive Insights quick filters dashboard custom period "previous period" scorecard arrow goals default dashboard new users
12. Odoo forum spreadsheet dashboard mobile phone not displayed properly Odoo 17 OR 18
13. Odoo 19.0 documentation invoice analysis report accounting "Invoice Analysis" OR sales analysis reporting quotations orders salesperson documentation
14. Odoo forum digest email wrong values OR KPI digest only shows data user has access salesperson all company revenue
15. Pipedrive Insights cannot compare to previous period OR "dashboard filter" wrong total user complaint community 2026
16. Odoo forum pipeline analysis salesperson sees only own opportunities report manager all salespersons Odoo 17 18
17. Odoo documentation 19.0 sales reporting "Sales Analysis" report Sales app "Reporting ‣ Sales" orders

## Pages lues

Préfixes : O = `https://www.odoo.com/documentation/19.0/applications/` ; P = `https://support.pipedrive.com/en/article/` ;
I = `https://intercom.help/pipedrive/en/articles/`. « s.d. » = aucune date vue sur la page.

| n° | site | URL | type | date | résultat |
|---|---|---|---|---|---|
| 1 | Odoo | O productivity/dashboards.html | doc officielle | v19.0, s.d. | lue (en deux fois) |
| 2 | Odoo | O essentials/reporting.html | doc officielle | v19.0 | lue |
| 3 | Odoo | O essentials/search.html | doc officielle | v19.0 | lue en partie |
| 4 | Odoo | O sales/crm/performance.html | doc officielle | v19.0 | lue |
| 5 | Odoo | O productivity/dashboards/build_and_customize_dashboards.html | doc officielle | v19.0 | lue |
| 6 | Odoo | O productivity/dashboards/my_dashboard.html | doc officielle | v19.0 | lue |
| 7 | Odoo | O sales/crm/performance/win_loss.html | doc officielle | v19.0 | lue |
| 8 | Odoo | O sales/crm/performance/forecast_report.html | doc officielle | v19.0 | lue |
| 9 | Odoo | O sales/crm/performance/expected_revenue_report.html | doc officielle | v19.0 | lue |
| 10 | Odoo | O sales/sales/invoicing/reporting.html | doc officielle | — | introuvable (404) |
| 11 | Odoo | O finance/accounting/reporting.html | doc officielle | v19.0 | lue en partie |
| 12 | Odoo | O productivity/spreadsheet/work_with_data/global_filters.html | doc officielle | v19.0 | lue (fin de page) |
| 13 | Odoo | O general/users/access_rights.html | doc officielle | v19.0 | lue |
| 14 | Odoo | https://www.odoo.com/documentation/19.0/administration/mobile.html | doc officielle | v19.0 | lue en partie |
| 15 | Odoo | O productivity/spreadsheet.html | doc officielle | v19.0 | lue |
| 16 | Odoo | https://www.odoo.com/forum/help-1/spread-sheet-total-figure-issue-254962 | forum éditeur (Odoo 16) | s.d. | lue |
| 17 | Odoo | O productivity/spreadsheet/share_collaborate.html | doc officielle | v19.0 | lue en partie |
| 18 | Odoo | https://github.com/odoo/odoo/pull/190623 | code officiel (demande de fusion) | 13 au 20/12/2024 | lue |
| 19 | Odoo | https://github.com/odoo/odoo/pull/196523 | code officiel (demande de fusion) | 04-05/02/2025 | lue |
| 20 | Odoo | https://www.odoo.com/forum/help-1/dashboard-access-v16-235633 | forum éditeur (Odoo 16) | s.d. | lue |
| 21 | Odoo | https://www.odoo.com/forum/help-1/issue-with-digest-emails-showing-incorrect-data-for-one-company-268000 | forum éditeur (Odoo 17) | s.d. | lue |
| 22 | Odoo | O general/companies/digest_emails.html | doc officielle | v19.0 | lue |
| 23 | Odoo | O productivity/spreadsheet/present_data/charts.html | doc officielle | — | introuvable (404) |
| 24 | Odoo | https://github.com/odoo/odoo/blob/19.0/addons/digest/models/digest.py | code officiel, branche 19.0 | s.d. | lue |
| 25 | Odoo | https://www.odoo.com/forum/help-1/private-crm-view-for-every-salesperson-163582 | forum éditeur (ancien, v11) | s.d. | lue |
| 26 | Pipedrive | P insights-feature | doc officielle | s.d. | lue |
| 27 | Pipedrive | P insights-dashboards | doc officielle | s.d. | lue |
| 28 | Pipedrive | P insights-visibility-permissions | doc officielle | s.d. | lue |
| 29 | Pipedrive | P insights-reports-deal-performance | doc officielle | s.d. | lue |
| 30 | Pipedrive | P insights-reports-deal-conversion | doc officielle | s.d. | lue (deux fois) |
| 31 | Pipedrive | P comparative-insights | doc officielle | s.d. | lue : ne traite que les campagnes courriel |
| 32 | Pipedrive | P usage-limits-in-pipedrive | doc officielle | s.d. | lue |
| 33 | Pipedrive | P insights-collaboration | doc officielle | s.d. | lue |
| 34 | Pipedrive | P insights-reports-chart-types | doc officielle | s.d. | lue |
| 35 | Pipedrive | P insights-report-types | doc officielle | s.d. | lue |
| 36 | Pipedrive | P dashboard | doc officielle | — | introuvable (404) |
| 37 | Pipedrive | I 9374464-troubleshooting-guide-insights | aide officielle | s.d. | lue |
| 38 | Pipedrive | https://community.pipedrive.com/discussion/13166/automatically-send-out-dashboard-reports-on-a-scheduled-basis | forum éditeur | — | illisible (301 vers l'accueil) |
| 39 | Pipedrive | https://community.pipedrive.com/discussion/10912/schedule-reports-to-automatically-send-to-users | forum éditeur | — | illisible (301) |
| 40 | Pipedrive | https://community.pipedrive.com/discussion/3615/anyone-else-having-issues-with-deals-not-showing-up-in-insight-reports | forum éditeur | — | illisible (301) |
| 41 | Pipedrive | P insights-reports-deal-progress | doc officielle | s.d. | lue |
| 42 | Pipedrive | P insights-reports-activities-performance | doc officielle | s.d. | lue |
| 43 | Pipedrive | P insights-reports-lead-performance | doc officielle | s.d. | lue |
| 44 | Pipedrive | I 14221856-how-do-filters-work-in-pipedrive-dashboards-and-reports-and-how-can-i-troubleshoot-common-issues | aide officielle | 25/03/2026 | lue |
| 45 | Pipedrive | I 14499820-how-can-i-troubleshoot-and-optimize-deal-reporting-in-pipedrive | aide officielle | 09/04/2026 | lue |
| 46 | Pipedrive | P i (mobile) | doc officielle | s.d. | lue |
| 47 | Pipedrive | P shareable-insights | doc officielle | s.d. | lue |
| 48 | Pipedrive | P exporting-data-from-insights | doc officielle | s.d. | lue |
| 49 | Pipedrive | P insights-goals | doc officielle | s.d. | lue |

## Points de donnée

Statut « page lue » partout, sauf mention. Qui parle : éditeur (doc, code) ou utilisateur (forum, métier inconnu).

### Odoo

| n° | axe | ce que dit la page | citation | n° page |
|---|---|---|---|---|
| O1 | F | Des tableaux de bord standard existent selon les applications installées. La page ne décrit pas leurs chiffres. | « Depending on which apps are installed, a series of standard dashboards is available by default. » | 1 |
| O2 | F | Les tableaux standard sont réinstallés à chaque montée de version ; les changements faits dessus sont perdus. | « Standard dashboards are reinstalled at each Odoo version upgrade » | 1, 5 |
| O3 | S | Cliquer une valeur ou un point ouvre le détail ; cliquer le titre ouvre la liste, le pivot ou le graphe. | « click on the relevant value in a table or on a data point on a chart » | 1 |
| O4 | F | L'accès à un tableau de bord est donné par groupe d'utilisateurs ; il peut être limité à une société. | « Only users who are part of a group that has been granted access to a specific dashboard see that dashboard » | 1 |
| O5 | F | Partage d'une copie figée avec un utilisateur interne qui n'a pas le droit. | « To share a frozen version of a dashboard with an internal user who does not have the appropriate access » | 1 |
| O6 | F | Tout lecteur d'un tableau de bord peut appliquer les filtres prévus ; seul un éditeur les configure. | « Any user with access to an Odoo dashboard can apply global filters configured for that dashboard. » | 12 |
| O7 | F | Comparer avec la période d'avant, dans un tableau de bord : « Period offset », et la doc conseille de dupliquer la liste ou le pivot. | « set a period offset for the second data source but not the first. » | 12 |
| O8 | F | Rapports comptables : un menu « Comparison » met des périodes côte à côte. | « To compare values across periods, click the Comparison menu and select the periods you want to compare. » | 11 |
| O9 | S | Rapports comptables : déplier une ligne jusqu'au compte, à l'écriture, au paiement ou à la facture. | « To expand the lines of a report and view its details, click the (right arrow) on the left. » | 11 |
| O10 | F | Rapports comptables : export PDF ou XLSX ; affichage en unités, milliers ou millions. La page ne parle pas d'envoi programmé. | « To export reports in PDF or XLSX format, click PDF at the top » | 11 |
| O11 | F | Vue pivot : téléchargement .xlsx. | « Download a .xlsx version of the pivot by clicking the download button » | 2 |
| O12 | F | Analyse des ventes : la mesure par défaut est le montant hors taxe. | « By default, the Untaxed Amount measure is selected. » | 2 |
| O13 | F | Analyse du pipeline (CRM) : par défaut un graphe du NOMBRE d'opportunités de l'année en cours. | « By default, the Pipeline Analysis page measures the total Count, or number of opportunities, for the current year. » | 7 |
| O14 | F | Définition écrite d'un délai : jours pour clore une opportunité. | « Measures the number of days it took an opportunity to be closed. » | 7 |
| O15 | F | Prévision : revenu attendu multiplié par la probabilité (« prorated revenue »). | « The prorated revenue is the Expected Revenue amount that is displayed at the top of the column for each month. » (la formule « attendu x probabilité » vient du résumé de la même page, citation mot pour mot non obtenue) | 8 |
| O16 | F | Prévision, filtres par défaut : le pipeline de la personne connectée, clôture prévue sous quatre mois, par mois. | « includes opportunities assigned to the current user's pipeline » | 8 |
| O17 | S | Dans la prévision, faire glisser une fiche change sa date prévue. | « can be dragged-and-dropped to adjust the deadline. » | 8 |
| O18 | S | Une recherche peut être enregistrée en favori et devenir le filtre par défaut de la vue. | « Default filter: Sets the favorited search as the default filter for the view. » | 3 |
| O19 | F | « My Dashboard » : écran composé de vues choisies par la personne ; vide au départ ; filtres et groupements non modifiables après ajout. | « My Dashboard is empty until at least one view has been added. » | 6 |
| O20 | F | Tableur lié aux données : pas d'accès pour les externes ; une copie figée convertit les formules en valeurs. | « Spreadsheets containing dynamic Odoo data cannot be accessed by external users. » | 17 |
| O21 | F | Téléchargement XLSX d'un tableur : les valeurs sont figées à cet instant. Un lecteur ne voit que ses données autorisées. | « the values are frozen at the moment of download. » | 17 |
| O22 | F | Récapitulatif par courriel : KPI à cocher (nouveaux leads, opportunités gagnées, toutes les ventes, revenu, banque et caisse, etc.) ; fréquence quotidienne, hebdomadaire, mensuelle ou trimestrielle. | « Daily, Weekly, Monthly, or Quarterly. » | 22 |
| O23 | F | Code : chaque courriel est calculé avec les droits du destinataire et de sa société ; un KPI interdit est retiré sans bloquer l'envoi. | « except AccessError: # no access rights -> just skip that digest details from that user's digest email » | 24 |
| O24 | F | Code : trois colonnes, 24 h, 7 jours, 30 jours, chacune comparée à la fenêtre précédente de même longueur. | « (_('Last 24 hours'), ( » / « Last 7 Days » / « Last 30 Days » | 24 |
| O25 | F | Code : l'écart en % reste à 0 sauf si les deux valeurs sont non nulles et différentes. Passer de 0 à un montant n'affiche donc aucun écart (déduction de notre lecture du code, à revérifier). | « margin = float_round((float(value-previous_value) / previous_value or 1) * 100, precision_digits=2) » | 24 |
| O26 | F | Droits : niveaux « ses propres documents » ou « tous les documents » ; des règles d'enregistrement affinent. La page ne dit pas leur effet sur les rapports. | « Record Rules overwrite, or refine, the group's access rights. » | 13 |
| O27 | S | Téléphone : la doc recommande l'application web installable (PWA) plutôt que celles des magasins. | « Using the PWA is recommended. » | 14 |
| O28 | B | Téléphone, tableaux de bord : deux cartes chiffre par ligne, les autres figures une par ligne (fusionné le 20/12/2024, branche master). | « on mobile, two scorecards are displayed per row instead of one. » | 18 |
| O29 | S | Téléphone, défaut corrigé en 18.0 (02/2025) : plusieurs graphes se tassaient dans l'écran ; hauteur minimale ajoutée. | « When we display more than one chart in the mobile view, the height of the elements is being adjusted to fill 100% » | 19 |
| O30 | F | Voix : donner à une employée le tableau Ventes sans la passer administratrice ; réponse : champ Group du tableau de bord. Problème : le droit de voir un écran est mêlé au droit de tout gérer. 1 auteur. | « give an employee view access to the Sales Dashboard but cannot figure out how » | 20 |
| O31 | F | Voix : deux sociétés, le courriel d'indicateurs de l'une est vide ou faux. Pas de solution confirmée. 1 auteur. | « We have two companies set up, and each company is supposed to receive its own separate digest email. » | 21 |
| O32 | F | Voix : dans un tableur exporté, la somme ne retombe pas sur le total d'Odoo ; cause proposée : montants au format texte. 1 auteur. | « Odoo is providing one total value, but when we use the Sum formula for the same column, the totals do not match. » | 16 |
| O33 | F | Voix : chaque commercial ne doit voir que ses pistes ; réponse : « Own Documents Only », qui montre aussi les fiches sans responsable. 1 auteur. | `['\|',('user_id','=',user.id),('user_id','=',False)]` (règle citée dans la réponse) | 25 |

### Pipedrive

| n° | axe | ce que dit la page | citation | n° page |
|---|---|---|---|---|
| P1 | F | Insights réunit rapports, objectifs et tableaux de bord. La page ne dit pas ce qu'on voit à la première ouverture. | « turning your data into reports, goals and dashboards. » | 26 |
| P2 | F | Rapports par famille : activités, courriels, contacts, pistes, affaires (performance, conversion, durée, progression, produits), prévision, projets. | « Deal performance », « Deal conversion », « Deal duration », « Deal progress » | 35 |
| P3 | S | Cinq types de graphe : colonnes, barres, camembert, carte chiffre, tableau. | « There are five different chart types available in Insights: » | 34 |
| P4 | S | La carte chiffre montre un total, avec un petit nombre et une flèche colorée pour l'évolution. | « shows the total for a chosen metric. » | 34 |
| P5 | F | Filtre par défaut « performance des affaires » : affaires CRÉÉES cette année, archivées incluses. | « Deal created > is > this year » | 29 |
| P6 | F | Conversion et gagné/perdu : la période par défaut porte sur la date de CRÉATION, pas de gain. | « deals created this year » | 30 |
| P7 | F | L'aide de dépannage dit de passer à la date de gain pour voir quand l'affaire a été gagnée. | « to reflect the date the deal was won. » | 45 |
| P8 | F | Progression : filtre « date d'entrée dans l'étape » verrouillé, sur le pipeline par défaut. | « Date of entering stage > is > this year » | 41 |
| P9 | F | Activités : période par défaut, date d'ajout ce mois-ci. La période par défaut change donc d'un rapport à l'autre. | « Add time > is > this month » | 42 |
| P10 | S | Sous le graphe, un tableau liste les données ; colonnes réglables. | « The table underneath your chart gives a list view display of the data in your report. » | 43 |
| P11 | S | Conversion : deux onglets, liste des affaires et synthèse. | « Deals: Detailed list of deals shown in the chart » | 30 |
| P12 | S | Objectifs : cliquer la colonne montre les affaires ou activités comptées. | « Click the column to view which deals or activities are included. » | 49 |
| P13 | F | Filtres d'un tableau de bord : seulement Période et Utilisateur. | « shows data linked to a specific user in your account. » | 27 |
| P14 | F | Le filtre du tableau de bord n'agit que si le rapport a un filtre compatible. | « Dashboard filters can only adjust data in reports if the reports include compatible filters. » | 44 |
| P15 | S | CONTRADICTION sur la même page d'aide : le filtre du tableau écrase ceux du rapport, et ne les écrase pas. | « Dashboard-level filters override individual report filters. » puis « The dashboard's Period filter does not override individual report settings. » | 44 |
| P16 | S | Autre cause d'écart entre tableau et rapport : les filtres rapides du tableau. Les tableaux chargent 50 lignes à la fois. | « might be related to the quick filters that can be applied in the dashboard. » | 37 |
| P17 | F | 25 rapports au plus par tableau de bord ; un 2e tableau de bord demande l'offre Premium ou plus. | « You can have a maximum of 25 reports per dashboard. » / « Only users of Premium and higher plans can create additional dashboards. » | 27, 26 |
| P18 | F | Rapports par utilisateur selon l'offre (nouvelles offres) : 15, 50, 250, 500. | « Insights reports (per user) » | 32 |
| P19 | F | Objectifs pour une personne, une équipe ou l'entreprise ; rythme semaine, mois, trimestre, année ; équipes en Premium. | « Assign goals to specific users, teams or the entire company. » | 49 |
| P20 | F | Un utilisateur ordinaire ne voit que ses propres objectifs ; voir plus demande deux droits. | « To view goals beyond their own, users need access to both company statistics and other users' statistics. » | 49 |
| P21 | F | Insights suit la visibilité des fiches ; avec un droit manquant on ne voit que ses données. | « With one or both permissions disabled users will only see their own data in Insights. » | 28 |
| P22 | F | Mais la même page dit qu'on peut voir des graphes et des cumuls alors que des éléments sont masqués : portée exacte à vérifier dans un compte. | « They'll still be able to see the charts and collective data » | 28 |
| P23 | F | Export : graphe en PDF ou PNG, tableau en XLSX ou CSV ; réservé aux administrateurs et aux droits accordés. Aucun plafond de lignes écrit. | « This action is only available for global admins and regular users with correct permissions enabled. » | 48, 34 |
| P24 | F | Lien public d'un tableau de bord : lisible sans compte, rafraîchi une fois par heure par défaut. Aucun mot de passe mentionné. | « By default, dashboards update once per hour. » | 47 |
| P25 | F | Partage interne par le bouton Share ; droits d'édition donnés à des personnes, pas à des groupes. | « Collaborative editor rights for dashboards are only available for individual users. » | 27, 33 |
| P26 | F | Auto-rafraîchissement réglable du tableau de bord. La page ne parle pas d'envoi par courriel. | « Refresh » (menu d'intervalle) | 27 |
| P27 | S | Téléphone : on change de tableau, on filtre par date et utilisateur, on revient aux réglages par défaut, on touche une colonne pour le détail. | « You can tap any report column to see a breakdown of the data represented there. » | 46 |
| P28 | S | Téléphone : rien ne se modifie, il faut la version web. | « Insights reports can’t be edited or changed within the mobile app. » | 46 |
| P29 | S | Limite écrite : les champs de date et d'heure ne servent que dans les tableaux, pas dans le constructeur de graphes. | « date range, time and time range fields are currently available only in table views. » | 26 |

### Extraits seuls (ne fondent rien)
- Demandes d'envoi programmé des rapports Pipedrive (forum, pages 38-39 illisibles).
- Montants en devises additionnés sans conversion dans un tableau Pipedrive (résumé de recherche, fil non ouvert).
- Demandes de comparaison à une période précédente chez Pipedrive (résumé de recherche, fils non ouverts).
- Rapports Pipedrive en retard sur les données en direct (résumé de recherche).

## Les douze sujets, côte à côte (points « page lue » seulement)

| sujet | Odoo | Pipedrive |
|---|---|---|
| Écran par défaut | tableaux standard selon les applications (O1) ; contenu non établi. « My Dashboard » vide au départ (O19) | non établi |
| Définition des chiffres | délais du pipeline (O14), pondéré (O15), HT par défaut (O12) | par le filtre de date propre à chaque rapport (P5-P9) ; taux de gain non défini en toutes lettres sur la page 30 |
| Période et filtres | filtres globaux (O6), favori par défaut (O18) | période + utilisateur (P13), interaction mal documentée (P14-P16) |
| Chiffre vers fiches | clic sur la valeur (O3), dépli comptable (O9) | tableau sous le graphe (P10, P11), clic sur la colonne dans les objectifs et sur téléphone (P12, P27) |
| Comparaison | menu en comptabilité (O8) ; à monter soi-même dans un tableau (O7) ; courriel 24 h / 7 j / 30 j (O24) | flèche sur la carte chiffre (P4) |
| Objectifs | non établi (aucune page lue) | personne, équipe, société (P19) |
| Export | XLSX pivot, PDF/XLSX comptable, tableur (O10, O11, O21) | PDF/PNG, XLSX/CSV, sous droit (P23) |
| Envoi programmé | courriel de KPI (O22) ; rapports comptables : la page n'en dit rien | non établi (aucune page officielle trouvée) ; lien public (P24) |
| Téléphone | PWA (O27), cartes par deux (O28) | lecture et filtres, pas de modification (P27, P28) |
| Droits | groupe par tableau (O4), droits du destinataire dans le courriel (O23) | visibilité des fiches + deux droits (P20-P22) |
| Limites écrites | tableaux standard écrasés (O2), My Dashboard figé (O19), externes exclus (O20) | 25 rapports, plafonds par offre, dates en tableau seulement (P17, P18, P29) |

## Ce qui revient le plus (points « page lue » seulement)

Fonctions
- Du chiffre à la liste des fiches : les deux produits (O3, O9, P10, P11, P12, P27).
- « Chacun voit ses chiffres » : les deux produits, par des droits (O4, O23, O26, P20, P21) ; 2 auteurs sur le forum Odoo
  (O30, O33), donc anecdote côté voix.
- Export tableur : les deux (O10, O11, O21, P23).

Facilité
- La période est le point fragile : défauts différents selon le rapport (P5, P6, P8, P9), filtre de tableau au
  comportement contradictoire (P14-P16), comparaison à monter à la main chez Odoo (O7). Pages 7, 8, 29, 30, 41, 42, 44.

Beauté
- Rien de solide : un seul point (O28, cartes par deux sur téléphone).

Voix : 4 fils Odoo, 4 auteurs, anglais, dates non affichées, versions 11 à 17 ; chaque problème n'a qu'un auteur.
Forum Pipedrive : 0 fil lu.

## À garder / à éviter

### Odoo
| | fonction | problème résolu ou créé | équipe de moins de dix personnes |
|---|---|---|---|
| Garder | clic sur la valeur vers la fiche ou la liste (O3) | « d'où vient ce chiffre ? » | oui, sans réglage |
| Garder | courriel de KPI à cocher, avec écart à la période d'avant (O22, O24) | regard du matin sans ouvrir l'ERP | oui ; à condition d'écrire « nouveau » quand la période d'avant vaut 0 (voir O25) |
| Garder | courriel calculé avec les droits du destinataire (O23) | ne pas envoyer le revenu à qui n'y a pas droit | oui ; un chiffre retiré sans le dire peut toutefois surprendre (notre avis) |
| Garder | copie figée à partager, valeurs gelées à l'export (O5, O21) | montrer des chiffres sans donner l'accès | oui, utile pour le comptable |
| Garder | dépli d'un rapport comptable jusqu'à la pièce (O9) | contrôle avant envoi au comptable | oui |
| Éviter | comparaison qui demande de dupliquer un pivot (O7) | trop technique | non |
| Éviter | réglages perdus à la montée de version (O2) | le fondateur refait son écran | non |
| Éviter | écran personnel qu'on ne peut plus filtrer après ajout (O19) | supprimer et recommencer | non |
| Éviter | pipeline ouvert par défaut sur le NOMBRE d'opportunités (O13) | un dirigeant cherche d'abord des montants (notre avis, non prouvé) | à décider |

### Pipedrive
| | fonction | problème résolu ou créé | équipe de moins de dix personnes |
|---|---|---|---|
| Garder | liste des fiches sous le graphe (P10, P11) | la commerciale vérifie son chiffre | oui |
| Garder | objectif cliquable par personne et société (P12, P19) | « où j'en suis, et avec quelles affaires ? » | oui ; l'offre par équipe importe peu à moins de dix |
| Garder | deux filtres seulement en haut du tableau, période et personne (P13) | réglage compris tout de suite | oui |
| Garder | téléphone : lire, filtrer, toucher pour le détail, « Back to default » (P27) | consulter sur le terrain sans casser les réglages | oui |
| Éviter | date par défaut différente selon le rapport, « gagnées » filtrées sur la création (P5-P9) | une affaire gagnée ce mois mais créée avant disparaît | non : une seule date par chiffre, écrite à côté |
| Éviter | deux niveaux de filtres qui s'écrasent ou non (P14-P16) | deux écrans, deux totaux | non |
| Éviter | lien public sans compte (P24) | toute personne ayant le lien voit les chiffres | non pour des montants |
| Éviter | droits de statistiques à deux étages avec cumuls visibles (P21, P22) | on ne sait pas ce que la collègue voit | non : une règle simple par rôle |

## Contre-argument

Au thème « ces deux produits sont le modèle à suivre pour passer du chiffre aux fiches et comparer » :
- Pipedrive : la doc elle-même reconnaît des écarts entre tableau et rapport (P16) et se contredit sur les filtres
  (P15) ; les pages performance des affaires (29) et progression (41) ne décrivent que le survol, pas le clic vers la
  liste.
- Odoo : la comparaison dans un tableau de bord se monte à la main (O7) ; un utilisateur rapporte une somme d'export qui
  ne retombe pas sur le total (O32, anecdote).
- Aucune page lue ne mesure si de petites équipes se servent de ces fonctions.

## Sources refusées
Aucun 403 ni 429. Illisibles : les trois fils de community.pipedrive.com (redirection 301 vers
https://www.pipedrive.com/en/community ; non suivie, la page d'accueil ne porte pas les messages). Aucun contournement.

## Textes adressés aux agents
Aucun repéré dans les réponses de l'outil de lecture. (Les résumés de recherche se terminent par une consigne de citer
les sources : elle vient de l'outil, pas d'une page.)

## Non établi
| manque | action qui trancherait |
|---|---|
| Contenu chiffre par chiffre des tableaux standard Odoo (Ventes, CRM, Comptabilité) | compte d'essai Odoo 19, ou lecture du code `spreadsheet_dashboard_*` sur GitHub |
| Écran d'accueil par défaut d'Insights (Pipedrive) | compte d'essai |
| Objectifs chez Odoo | lire la doc des équipes commerciales / essai |
| Envoi programmé de rapports Pipedrive | compte d'essai ou question à l'éditeur |
| Les rapports et tableaux Odoo respectent-ils « Own Documents Only » (prouvé seulement pour le courriel, O23) | essai avec un utilisateur commercial |
| Portée de « charts and collective data » avec fiches masquées (P22) | essai à deux comptes |
| Ce que devient l'écart affiché quand la période d'avant vaut 0 (O25) | essai, ou rendu du gabarit du courriel |
| Plafond de lignes des exports (les deux) | essai avec un gros volume |
| Rendu réel sur téléphone, beauté | captures (lane écrans de référence) |
| Voix d'utilisateurs en français ou en arabe sur ces deux produits | non cherché par cette lane |

## Corrections après contre-vérification

Un agent neuf a rouvert les sources de ce fichier (`CV-Q1-Q2.md`, 01/01/2027). Les points de données ci-dessus ne sont PAS réécrits : en cas de désaccord, c'est la correction ci-dessous qui fait foi (le fichier de contre-vérification peut couvrir deux lanes ; ne retenir que les lignes de celle-ci).


### Q2
- FAUX n° 6 (et « À garder » Jobber ligne 1, « Facilité » « Jobber (6) ») : seuls certains blocs d'Insights ouvrent un rapport (vue d'ensemble, revenu, créances, versements, revenu attendu, délai de paiement, quelques blocs chantiers). Les délais de conversion et d'accord et l'entonnoir n'en décrivent aucun.
- FAUX n° 1 : Jobber range ses rapports en trois familles (financiers, travail, clients), avec des sous-sections d'anciennes versions.
- FAUX n° 50 : le tableau « Completed » porte sur les chantiers parvenus à un statut de l'étape Completed ; la facture close ne concerne qu'une vue mensuelle et les montants.
- PARTIEL n° 39 (et « Contre-argument » 1) : « le rapport le plus regardé » est celui d'Ipsun Solar, installateur utilisant HubSpot, raconté dans un billet signé du président de Sunvoy.
- PARTIEL n° 47 : le filtre par clic ne vaut que dans la même section. N° 49 : la limite de 2023 vise les pièces des fiches créées avant. N° 29 : exemples, pas modèles.
- Synthèse « Argent à recevoir par ancienneté ou par étape » : les points 8 et 14 de Jobber ne montrent ni ancienneté ni étape. Le fait existe chez Jobber (rapport « aged receivables », page Report Scheduler) : citer celui-là.
- Synthèse « Durée par étape, 4 produits » : Enerflo ne montre que des champs de date dans un exemple d'API, aucun chiffre de durée ; Jobber mesure des délais commerciaux, pas des étapes de chantier.
- « À garder » Sunvoy « résumé mensuel écrit en questions simples » : ce sont les sections du tableau qui sont des questions ; le rapport mensuel est un exemple à données fictives.

### Q1
- PARTIEL P22 (et « Éviter : droits à deux étages avec cumuls visibles (P21, P22) ») : les cumuls visibles relèvent de la visibilité des FICHES ; les droits de statistiques, eux, limitent à ses propres données. Deux réglages différents.
- PARTIEL P15 : dire « la page se contredit en apparence : le filtre Période n'écrase pas les réglages du rapport ; ailleurs, les filtres du tableau écrasent ceux du rapport ». Les deux phrases sont mot pour mot ; la portée diffère.
- « À éviter » Pipedrive ligne 1 (pas un point numéroté) : FAUX tel qu'écrit. « Une affaire gagnée ce mois mais créée avant disparaît » : le défaut est « créée CETTE ANNÉE » ; elle ne disparaît que si elle a été créée avant l'année en cours (cas très visible un 1er janvier).
- PARTIEL O14 : « jours pour GAGNER une opportunité » (close = Won sur cette page).
- PARTIEL O33 : la réponse dit que la règle ne s'applique pas aux pistes et opportunités en v11.
- « Ce qui revient le plus » : O30 n'est pas une voix « chacun ne voit que ses chiffres » (il s'agit de DONNER un accès en lecture) ; il reste un seul auteur (O33) sur ce thème.

