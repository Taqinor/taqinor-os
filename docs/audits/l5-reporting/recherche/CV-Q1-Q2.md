# CV-Q1-Q2 — contre-vérification, pages rouvertes (01/01/2027)

Fichiers : `T3-Q1-odoo-pipedrive-en-profondeur.md` (62 points « page lue » : O1-O33, P1-P29) et `T3-Q2-jobber-et-logiciels-solaires.md` (52 points : 1-52, dont le 28 en renvoi vers T1-R2).
Les 114 points ont tous été rouverts (les « en plus » dépassent l'échantillon demandé). Les 4 « extraits seuls » de Q1 ne sont pas rouverts.
Limite : `WebFetch` répond par un petit modèle ; les citations sont celles qu'il rend (coupées à 20 mots). Le PDF NREL a été lu directement, p. i à vii. Les dates « s.d. », les comptes de pages et les 403/404 déclarés n'ont pas été revérifiés.

- Q1 rouverts par type : chiffre 15, principal 29, échantillon 4, en plus 14.
- Q2 rouverts par type : chiffre 16, principal 20, échantillon 4, en plus 12.

## Tableau

| fichier | n° | type | verdict | ce que dit la page | URL rouverte | écart ou remarque |
|---|---|---|---|---|---|---|
| Q1 | O1 | échantillon | CONFIRME | « Depending on which apps are installed, a series of standard dashboards is available by default. » | https://www.odoo.com/documentation/19.0/applications/productivity/dashboards.html |  |
| Q1 | O2 | principal | CONFIRME | « Standard dashboards are reinstalled at each Odoo version upgrade » | https://www.odoo.com/documentation/19.0/applications/productivity/dashboards.html |  |
| Q1 | O3 | principal | CONFIRME | « click on the relevant value in a table or on a data point on a chart » | https://www.odoo.com/documentation/19.0/applications/productivity/dashboards.html |  |
| Q1 | O4 | principal | CONFIRME | « Only users who are part of a group that has been granted access to a specific dashboard » | https://www.odoo.com/documentation/19.0/applications/productivity/dashboards.html | phrase en fin de page (2e appel) |
| Q1 | O5 | principal | CONFIRME | « To share a frozen version of a dashboard with an internal user who does not have the appropriate access » | https://www.odoo.com/documentation/19.0/applications/productivity/dashboards.html |  |
| Q1 | O6 | en plus | CONFIRME | « Any user with access to an Odoo dashboard can apply global filters configured for that dashboard. » | https://www.odoo.com/documentation/19.0/applications/productivity/spreadsheet/work_with_data/global_filters.html |  |
| Q1 | O7 | principal | CONFIRME | « set a period offset for the second data source but not the first. » | https://www.odoo.com/documentation/19.0/applications/productivity/spreadsheet/work_with_data/global_filters.html |  |
| Q1 | O8 | en plus | CONFIRME | « To compare values across periods, click the Comparison menu and select the periods you want to compare. » | https://www.odoo.com/documentation/19.0/applications/finance/accounting/reporting.html |  |
| Q1 | O9 | principal | CONFIRME | « To expand the lines of a report and view its details, click the (right arrow) on the left. » | https://www.odoo.com/documentation/19.0/applications/finance/accounting/reporting.html |  |
| Q1 | O10 | principal | CONFIRME | « To export reports in PDF or XLSX format, click PDF at the top » | https://www.odoo.com/documentation/19.0/applications/finance/accounting/reporting.html | « pas d'envoi programmé » : 100 000 premiers caractères lus seulement |
| Q1 | O11 | principal | CONFIRME | « Download a .xlsx version of the pivot by clicking the download button » | https://www.odoo.com/documentation/19.0/applications/essentials/reporting.html |  |
| Q1 | O12 | en plus | CONFIRME | « By default, the Untaxed Amount measure is selected. » | https://www.odoo.com/documentation/19.0/applications/essentials/reporting.html |  |
| Q1 | O13 | principal | CONFIRME | « By default, the Pipeline Analysis page measures the total Count, or number of opportunities, for the current year. » | https://www.odoo.com/documentation/19.0/applications/sales/crm/performance/win_loss.html |  |
| Q1 | O14 | en plus | PARTIEL | « Measures the number of days it took an opportunity to be closed. Closed opportunities are marked as having been Won. » | https://www.odoo.com/documentation/19.0/applications/sales/crm/performance/win_loss.html | La lane coupe la 2e phrase : seules les opportunités GAGNÉES comptent. |
| Q1 | O15 | échantillon | CONFIRME | « Expected Revenue × Probability = Prorated Revenue » | https://www.odoo.com/documentation/19.0/applications/sales/crm/performance/forecast_report.html | la formule est bien sur la page : la réserve de la lane peut tomber |
| Q1 | O16 | chiffre | CONFIRME | « are expected to close within four months » | https://www.odoo.com/documentation/19.0/applications/sales/crm/performance/forecast_report.html | inclut aussi les fiches sans date prévue |
| Q1 | O17 | en plus | CONFIRME | « can be dragged-and-dropped to adjust the deadline. » | https://www.odoo.com/documentation/19.0/applications/sales/crm/performance/forecast_report.html |  |
| Q1 | O18 | en plus | CONFIRME | « Default filter: Sets the favorited search as the default filter for the view. » | https://www.odoo.com/documentation/19.0/applications/essentials/search.html |  |
| Q1 | O19 | principal | CONFIRME | « My Dashboard is empty until at least one view has been added. » | https://www.odoo.com/documentation/19.0/applications/productivity/dashboards/my_dashboard.html | les mesures, elles, restent modifiables |
| Q1 | O20 | en plus | CONFIRME | « Spreadsheets containing dynamic Odoo data cannot be accessed by external users. » | https://www.odoo.com/documentation/19.0/applications/productivity/spreadsheet/share_collaborate.html |  |
| Q1 | O21 | principal | CONFIRME | « the values are frozen at the moment of download. » | https://www.odoo.com/documentation/19.0/applications/productivity/spreadsheet/share_collaborate.html |  |
| Q1 | O22 | principal | CONFIRME | « Daily, Weekly, Monthly, or Quarterly » | https://www.odoo.com/documentation/19.0/applications/general/companies/digest_emails.html |  |
| Q1 | O23 | principal | CONFIRME | « except AccessError: # no access rights -> just skip that digest details from that user's digest email » | https://github.com/odoo/odoo/blob/19.0/addons/digest/models/digest.py | .with_user(user).with_company(company) vérifié aussi |
| Q1 | O24 | chiffre | CONFIRME | « (_('Last 24 hours'), ( ... 'Last 7 Days' ... 'Last 30 Days' » | https://github.com/odoo/odoo/blob/19.0/addons/digest/models/digest.py | fenêtre précédente de même pas |
| Q1 | O25 | chiffre | CONFIRME | « if (value != previous_value) and (value != 0.0 and previous_value != 0.0): » | https://github.com/odoo/odoo/blob/19.0/addons/digest/models/digest.py | déduction confirmée par le code ; rendu du courriel non vu |
| Q1 | O26 | principal | CONFIRME | « Record Rules overwrite, or refine, the group's access rights. » | https://www.odoo.com/documentation/19.0/applications/general/users/access_rights.html |  |
| Q1 | O27 | en plus | CONFIRME | « Using the PWA is recommended. » | https://www.odoo.com/documentation/19.0/administration/mobile.html |  |
| Q1 | O28 | chiffre | CONFIRME | « on mobile, two scorecards are displayed per row instead of one. » | https://github.com/odoo/odoo/pull/190623 | fusionnée le 20/12/2024 dans master |
| Q1 | O29 | chiffre | CONFIRME | « When we display more than one chart in the mobile view, the height of the elements is being adjusted » | https://github.com/odoo/odoo/pull/196523 | 18.0, fusionnée le 05/02/2025, hauteur minimale |
| Q1 | O30 | chiffre | CONFIRME | « I need to give an employee view access to the Sales Dashboard but cannot figure out how » | https://www.odoo.com/forum/help-1/dashboard-access-v16-235633 |  |
| Q1 | O31 | chiffre | CONFIRME | « We have two companies set up, and each company is supposed to receive its own separate digest email. » | https://www.odoo.com/forum/help-1/issue-with-digest-emails-showing-incorrect-data-for-one-company-268000 | réponse marquée « Best Answer », auteur toujours en doute |
| Q1 | O32 | chiffre | CONFIRME | « Odoo is providing one total value, but when we use the Sum formula for the same column, the totals do » | https://www.odoo.com/forum/help-1/spread-sheet-total-figure-issue-254962 |  |
| Q1 | O33 | chiffre | PARTIEL | « ['\|',('user_id','=',user.id),('user_id','=',False)] » | https://www.odoo.com/forum/help-1/private-crm-view-for-every-salesperson-163582 | La réponse précise que la règle ne s'applique pas aux pistes et opportunités en v11 (à corriger). Condition omise. |
| Q1 | P1 | échantillon | CONFIRME | « turning your data into reports, goals and dashboards. » | https://support.pipedrive.com/en/article/insights-feature |  |
| Q1 | P2 | en plus | CONFIRME | « "Deal performance"; "Deal conversion"; "Deal duration"; "Deal progress"; "Deal products" » | https://support.pipedrive.com/en/article/insights-report-types |  |
| Q1 | P3 | chiffre | CONFIRME | « There are five different chart types available in Insights: » | https://support.pipedrive.com/en/article/insights-reports-chart-types |  |
| Q1 | P4 | en plus | CONFIRME | « The scorecard chart shows the total for a chosen metric » | https://support.pipedrive.com/en/article/insights-reports-chart-types |  |
| Q1 | P5 | principal | CONFIRME | « Deal created > is > this year » | https://support.pipedrive.com/en/article/insights-reports-deal-performance | archivées incluses : confirmé |
| Q1 | P6 | principal | CONFIRME | « Deal created = this year Status = Won/Lost » | https://support.pipedrive.com/en/article/insights-reports-deal-conversion |  |
| Q1 | P7 | en plus | CONFIRME | « to reflect the date the deal was won. » | https://intercom.help/pipedrive/en/articles/14499820-how-can-i-troubleshoot-and-optimize-deal-reporting-in-pipedrive | 09/04/2026 |
| Q1 | P8 | principal | CONFIRME | « Date of entering stage > is > this year » | https://support.pipedrive.com/en/article/insights-reports-deal-progress | seul le filtre de date est verrouillé |
| Q1 | P9 | principal | CONFIRME | « Add time > is > this month » | https://support.pipedrive.com/en/article/insights-reports-activities-performance |  |
| Q1 | P10 | principal | CONFIRME | « The table underneath your chart gives a list view display of the data in your report. » | https://support.pipedrive.com/en/article/insights-reports-lead-performance |  |
| Q1 | P11 | principal | CONFIRME | « Detailed list of deals shown in the chart » | https://support.pipedrive.com/en/article/insights-reports-deal-conversion |  |
| Q1 | P12 | principal | CONFIRME | « Click the column to view which deals or activities are included. » | https://support.pipedrive.com/en/article/insights-goals |  |
| Q1 | P13 | principal | CONFIRME | « User – shows data linked to a specific user in your account. » | https://support.pipedrive.com/en/article/insights-dashboards |  |
| Q1 | P14 | principal | CONFIRME | « Dashboard filters can only adjust data in reports if the reports include compatible filters. » | https://intercom.help/pipedrive/en/articles/14221856-how-do-filters-work-in-pipedrive-dashboards-and-reports-and-how-can-i-troubleshoot-common-issues |  |
| Q1 | P15 | principal | PARTIEL | « The dashboard's Period filter does not override individual report settings. / Dashboard-level filters override individual report filters. » | https://intercom.help/pipedrive/en/articles/14221856-how-do-filters-work-in-pipedrive-dashboards-and-reports-and-how-can-i-troubleshoot-common-issues | Les deux phrases existent, mais l'une vise le seul filtre Période, l'autre les filtres en général, dans deux cas de dépannage différents ; la FAQ dit « can override ». Incohérence, à présenter comme notre lecture. |
| Q1 | P16 | chiffre | CONFIRME | « might be related to the quick filters that can be applied in the dashboard. » | https://intercom.help/pipedrive/en/articles/9374464-troubleshooting-guide-insights | « we load only 50 rows at a time » (tableaux) |
| Q1 | P17 | chiffre | CONFIRME | « You can have a maximum of 25 reports per dashboard. » | https://support.pipedrive.com/en/article/insights-dashboards | Premium : confirmé sur insights-feature |
| Q1 | P18 | chiffre | CONFIRME | « Insights reports (per user) \| 15 \| 50 \| 250 \| 500 » | https://support.pipedrive.com/en/article/usage-limits-in-pipedrive | anciennes offres : 15, 30, 150, 250, illimité |
| Q1 | P19 | principal | CONFIRME | « Assign goals to specific users, teams or the entire company. » | https://support.pipedrive.com/en/article/insights-goals |  |
| Q1 | P20 | chiffre | CONFIRME | « To view goals beyond their own, users need access to both company statistics and other users' statistics. » | https://support.pipedrive.com/en/article/insights-goals |  |
| Q1 | P21 | principal | CONFIRME | « With one or both permissions disabled users will only see their own data in Insights. » | https://support.pipedrive.com/en/article/insights-visibility-permissions |  |
| Q1 | P22 | principal | PARTIEL | « They'll still be able to see the charts and collective data, just not the specific items they don't own. » | https://support.pipedrive.com/en/article/insights-visibility-permissions | Citation coupée. La phrase est sous « Insights visibility » (visibilité des fiches), pas sous « Insights permissions » (P21) : deux réglages différents, pas une contradiction. |
| Q1 | P23 | principal | CONFIRME | « This action is only available for global admins and regular users with correct permissions enabled. » | https://support.pipedrive.com/en/article/exporting-data-from-insights |  |
| Q1 | P24 | chiffre | CONFIRME | « By default, dashboards update once per hour » | https://support.pipedrive.com/en/article/shareable-insights | la création du lien exige un droit |
| Q1 | P25 | en plus | CONFIRME | « Collaborative editor rights for dashboards are only available for individual users. » | https://support.pipedrive.com/en/article/insights-collaboration |  |
| Q1 | P26 | échantillon | CONFIRME | « The auto-refresh menu is not available on locked dashboards. » | https://support.pipedrive.com/en/article/insights-dashboards | pas d'envoi par courriel sur la page |
| Q1 | P27 | principal | CONFIRME | « You can tap any report column to see a breakdown of the data represented there. » | https://support.pipedrive.com/en/article/i |  |
| Q1 | P28 | en plus | CONFIRME | « Insights reports can't be edited or changed within the mobile app. » | https://support.pipedrive.com/en/article/i |  |
| Q1 | P29 | en plus | CONFIRME | « date range, time and time range fields are currently available only in table views. » | https://support.pipedrive.com/en/article/insights-feature |  |
| Q2 | 1 | chiffre | FAUX | « Reports are divided into three categories: financial reports, work reports, and client reports. » | https://help.getjobber.com/en/articles/reports-basics/ | TROIS familles, pas quatre. « Legacy Reports » = sous-sections repliables d'anciennes versions. |
| Q2 | 2 | principal | CONFIRME | « team members will only see reports related to the features they have access to » | https://help.getjobber.com/en/articles/reports-basics/ | quand le droit correspondant est activé |
| Q2 | 3 | principal | CONFIRME | « the emailed report will show the columns that are currently on your screen » | https://help.getjobber.com/en/articles/reports-basics/ |  |
| Q2 | 4 | chiffre | CONFIRME | « each CSV file holds up to 15,000 records. » | https://help.getjobber.com/en/articles/reports-basics/ |  |
| Q2 | 5 | échantillon | CONFIRME | « The Taxation, Waypoints, and Job Follow-ups reports are all in formats that cannot be exported. » | https://help.getjobber.com/en/articles/reports-basics/ |  |
| Q2 | 6 | principal | FAUX | « The trend indicator shows how the metric has changed compared to the previous year. » | https://help.getjobber.com/en/articles/insights-dashboard | « Chaque chiffre ouvre un rapport » est faux : aucun lien décrit pour délai de conversion, délai d'accord, entonnoir, valeur planifiée, carte de revenu, marge, moyens de paiement. Comparaison annuelle : confirmée. |
| Q2 | 7 | en plus | CONFIRME | « Revenue is calculated as the monthly value of sent invoices (after discounts and before tax). » | https://help.getjobber.com/en/articles/insights-dashboard |  |
| Q2 | 8 | chiffre | CONFIRME | « invoices due within the next 7 days (including today) » | https://help.getjobber.com/en/articles/insights-dashboard |  |
| Q2 | 9 | chiffre | CONFIRME | « how long, on average, it takes for invoices to be paid. » | https://help.getjobber.com/en/articles/insights-dashboard |  |
| Q2 | 10 | chiffre | CONFIRME | « average of (Client Conversion Date - Lead Creation Date) » | https://help.getjobber.com/en/articles/insights-dashboard |  |
| Q2 | 11 | chiffre | PARTIEL | « The total number of new leads created in the last 90 days. » | https://help.getjobber.com/en/articles/insights-dashboard | Fenêtres mêlées confirmées ; la citation « Covers the last 90 days » n'est pas celle de la page. Il y a aussi 14 jours, 4 semaines, 4 mois à venir. |
| Q2 | 12 | principal | PARTIEL | « The Jobber app doesn't have an insights dashboard screen. » | https://help.getjobber.com/en/articles/insights-dashboard | Fait confirmé ; citation de la lane (« has no ») paraphrasée. |
| Q2 | 13 | chiffre | CONFIRME | « the number of visits scheduled within the next 30 days (not including today) for all job types » | https://help.getjobber.com/en/articles/jobs-list-page-and-key-metrics/ |  |
| Q2 | 14 | principal | CONFIRME | « which clients owe a balance on their account and which have a credit. » | https://help.getjobber.com/en/articles/client-balance-summary-report |  |
| Q2 | 15 | principal | PARTIEL | « The cash report includes payments that have been collected within the timeframe chosen. » | https://help.getjobber.com/en/articles/taxation-report | Fait confirmé ; 2e citation paraphrasée. Règle marocaine : à confirmer par un professionnel. |
| Q2 | 16 | en plus | CONFIRME | « The hours column in this report always shows time in hours with decimal places. » | https://help.getjobber.com/en/articles/timesheets |  |
| Q2 | 17 | principal | CONFIRME | « The totals in the overview are only responsive to the “created date” filter plus your selected date range. » | https://help.getjobber.com/en/articles/invoices-report |  |
| Q2 | 18 | en plus | CONFIRME | « The requests report is an itemized list of your requests, so you can track their progress. » | https://help.getjobber.com/en/articles/requests-report | « Created within » / « Assessment within » |
| Q2 | 19 | en plus | CONFIRME | « The visits report lists the visits that fall within your selected date range. » | https://help.getjobber.com/en/articles/visits-report |  |
| Q2 | 20 | échantillon | CONFIRME | « The clients report shows where your clients come from. » | https://help.getjobber.com/en/articles/clients-report |  |
| Q2 | 21 | en plus | CONFIRME | « At this time, the team productivity report cannot be exported as a CSV. » | https://help.getjobber.com/en/articles/team-productivity-report |  |
| Q2 | 22 | principal | CONFIRME | « There's no exporting, no third-party tools, and no data leaving Jobber. » | https://help.getjobber.com/en/articles/create-a-custom-report-with-jobber-ai |  |
| Q2 | 23 | en plus | CONFIRME | « profit and loss, balance sheet, cash flow statement, and trial balance » | https://help.getjobber.com/en/articles/jobber-bookkeeping |  |
| Q2 | 24 | en plus | CONFIRME | « The amount deposited into your bank account after fees have been deducted. » | https://help.getjobber.com/en/articles/jobber-payments-reports |  |
| Q2 | 25 | chiffre | CONFIRME | « Job profit alerts currently apply to one-off jobs only. » | https://help.getjobber.com/hc/en-us/articles/14343244961175-Job-Costing | « 42% – 8pts below your 50% alert » confirmé |
| Q2 | 26 | en plus | CONFIRME | « The labor cost will apply to their future time sheet hours, not any past time sheets. » | https://help.getjobber.com/hc/en-us/articles/14343244961175-Job-Costing |  |
| Q2 | 27 | chiffre | CONFIRME | « There are four preset permission levels to choose from. » | https://help.getjobber.com/hc/en-us/articles/115009568687-User-Permissions |  |
| Q2 | 28 | chiffre | CONFIRME | « Not every Jobber report can be scheduled with the Report Scheduler app. » | https://help.getjobber.com/en/articles/report-scheduler-app/ | 9 rapports, dont « aged receivables » ; renvoi R2 sans URL dans la lane. Export appli, vendeur, objectif : confirmés (export-your-data, Salesperson-Performance, revenue-goals) |
| Q2 | 29 | principal | PARTIEL | « "Sales Funnel by Lead Source," "kW Sold by Month," "Current Projects by Milestone" » | https://help.gosolo.io/administration-how-to-build-a-report | La page les donne comme EXEMPLES de rapports, pas comme modèles fournis. |
| Q2 | 30 | principal | CONFIRME | « The sum total of all the rated PV system capacity for sold projects » | https://help.gosolo.io/administration-how-to-build-a-report | libellé « Total Sold Capacity (kWstc) » ; « sold » non défini |
| Q2 | 31 | principal | CONFIRME | « from project lead creation until the specified milestone is completed » | https://help.gosolo.io/administration-how-to-build-a-report |  |
| Q2 | 32 | échantillon | CONFIRME | « Stats on the prices for sold projects that meet the defined criteria » | https://help.gosolo.io/administration-how-to-build-a-report |  |
| Q2 | 33 | principal | CONFIRME | « Restrict CSV download to administrators » | https://help.gosolo.io/administration-how-to-build-a-report | seuls les administrateurs créent les rapports |
| Q2 | 34 | principal | CONFIRME | « All data related to Jobs that are flagged as Tests do not appear in ANY reports. » | https://help.gosolo.io/solarnexus/test-jobs |  |
| Q2 | 35 | principal | CONFIRME | « choose whether it should be shared with other company users or not » | https://help.enerflo.io/en/articles/12755094-how-to-pull-a-report-on-product-s-sold |  |
| Q2 | 36 | chiffre | CONFIRME | « Enerflo usually permits 1300-1500 lines in one report. » | https://help.enerflo.io/en/articles/12718307-report-is-not-exporting |  |
| Q2 | 37 | principal | CONFIRME | « completed_on, estimated_completion_date, start_date » | https://docs.enerflo.io/docs/project-milestone-update-example | pas de statut sur le jalon (status_id sur « install ») ; « terminé se déduit » = inférence |
| Q2 | 38 | principal | CONFIRME | « pop-up tables that appear when you click on any graph or chart. » | https://help.arka360.com/en/articles/9798878-exploring-the-dashboard-feature-of-our-crm-system |  |
| Q2 | 39 | chiffre | PARTIEL | « even though Ipsun Solar has 500 reports in its library, this is the one that we look at the most. » | https://sunvoy.com/blog/solar-crm-reports | Les 5 rapports sont ceux du tableau d'Ipsun Solar (installateur, HubSpot). Signé par le président de Sunvoy ; la page ne dit pas son lien avec Ipsun. |
| Q2 | 40 | chiffre | CONFIRME | « your backlog in jobs and kW before installation » | https://sunvoy.com/leadership | « Sample data » + « Waitlist » |
| Q2 | 41 | en plus | CONFIRME | « refreshes dashboard data on an hourly basis » | https://www.scoop.solar/software/looxy/ |  |
| Q2 | 42 | en plus | CONFIRME | « Download the data in any of the tables by clicking the three dots and selecting Download » | https://support.jobnimbus.com/what-is-insights |  |
| Q2 | 43 | chiffre | CONFIRME | « Beginning each new year, the charts will initially display no data. » | https://support.jobnimbus.com/how-do-i-understand-the-insights-business-overview | filtre de date non réglable : confirmé |
| Q2 | 44 | en plus | CONFIRME | « the percentage of leads collected in a given timeframe that moved to the "Sold" stage » | https://support.jobnimbus.com/how-do-i-understand-the-insights-business-overview | « during that same timeframe » |
| Q2 | 45 | principal | CONFIRME | « the average number of days a Job spends in each Stage » | https://support.jobnimbus.com/what-are-the-main-components-of-the-insights-workflow-dashboard |  |
| Q2 | 46 | principal | CONFIRME | « backdate the prior stages to the date the job entered the new stage » | https://support.jobnimbus.com/how-do-my-workflows-work-with-insights |  |
| Q2 | 47 | principal | PARTIEL | « This filter will apply to all charts within the section you selected it in. » | https://support.jobnimbus.com/how-do-i-use-insights-filters | Un clic filtre les graphiques de la MÊME section, pas les autres. |
| Q2 | 48 | principal | CONFIRME | « planned gross and actual gross profit margins excluding commissions » | https://support.jobnimbus.com/what-does-the-profit-tracker-dashboard-in-insights-show-me |  |
| Q2 | 49 | chiffre | PARTIEL | « not able to display Financial Documents for any Parent Record that was added to JobNimbus prior to January 2023. » | https://support.jobnimbus.com/what-are-the-essential-elements-in-accounts-receivable | Tranches et statut confirmés ; « rien avant 2023 » trop large : ce sont les pièces des fiches CRÉÉES avant janvier 2023. |
| Q2 | 50 | en plus | FAUX | « The records that display in the Completed Dashboard are Jobs that have reached a Status in the Completed Stage. » | https://support.jobnimbus.com/what-does-the-completed-dashboard-in-insights-show-me | « Terminés » = chantiers à un statut de l'étape Completed. « Closed Invoice » ne concerne qu'une vue mensuelle et les montants. |
| Q2 | 51 | chiffre | CONFIRME | « averaged 4.5–6 months from contract signing to PTO in 2023 » | https://docs.nlr.gov/docs/fy26osti/92539.pdf | p. v lue en PDF ; toits ≤ 20 kW, États-Unis ; 8–9 mois avec batterie |
| Q2 | 52 | échantillon | CONFIRME | « installation (permit approval to installation complete) » | https://docs.nlr.gov/docs/fy26osti/92539.pdf | p. v |

## Décompte

| fichier | type | CONFIRME | PARTIEL | FAUX | ILLISIBLE | SANS-SOURCE |
|---|---|---|---|---|---|---|
| Q1 | chiffre | 14 | 1 | 0 | 0 | 0 |
| Q1 | principal | 27 | 2 | 0 | 0 | 0 |
| Q1 | échantillon | 4 | 0 | 0 | 0 | 0 |
| Q1 | en plus | 13 | 1 | 0 | 0 | 0 |
| Q1 | total | 58 | 4 | 0 | 0 | 0 |
| Q2 | chiffre | 12 | 3 | 1 | 0 | 0 |
| Q2 | principal | 15 | 4 | 1 | 0 | 0 |
| Q2 | échantillon | 4 | 0 | 0 | 0 | 0 |
| Q2 | en plus | 11 | 0 | 1 | 0 | 0 |
| Q2 | total | 42 | 7 | 3 | 0 | 0 |
| Q1+Q2 | total | 100 | 11 | 3 | 0 | 0 |

## Points à corriger dans la lane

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

## Échantillon
Q1 : O1, O15, P1, P26 : 0 sur 4 non CONFIRME. Q2 : 5, 20, 32, 52 : 0 sur 4 non CONFIRME. Pas d'échec d'échantillon.
À savoir : les points rouverts « en plus » contiennent 1 PARTIEL en Q1 (O14) et 1 FAUX en Q2 (n° 50) ; tous ayant été rouverts, rien ne reste à relire.

## Sources refusées
Aucune des pages rouvertes n'a refusé la lecture. Solargraf et le forum Jobber (403 déclarés par la lane) n'ont pas été retentés ; ils ne fondent aucun point.

## Textes adressés aux agents
Aucun relevé dans les réponses de l'outil.
