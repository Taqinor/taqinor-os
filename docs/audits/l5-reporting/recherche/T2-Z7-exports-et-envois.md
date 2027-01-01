# T2-Z7 — Exports vers un tableur et envois programmés de rapports (axes F et S)

Second tour, zoom. 01/01/2027. **Aucune page n'a été ouverte** (lecture de page refusée dans cette session, non
réessayée) : tout est **« résumé seul »**. Aucun point ne fonde à lui seul une exigence ; chaque URL désigne la page à
lire. Les citations entre guillemets sont reprises des extraits rendus par le moteur, pas vérifiées sur la page.

**Limite sur les adresses** : le moteur rend un résumé puis une liste de liens, souvent sans dire quel lien porte quelle
phrase. Une partie des correspondances point ↔ URL est donc déduite du titre ou du site, surtout pour les fils de même
site (Sage S7-S11, Zoho S2 et S43-S46, Metabase S40-S42, NetSuite S35 et P37). L'URL désigne où chercher, pas une
preuve que la phrase y figure. Les adresses de P37 et P45 sont les plus incertaines.

## Recherches faites

| n° | requête (mot pour mot) | langue | ce qui en est sorti |
|---|---|---|---|
| R1 | export report to Excel complaints numbers stored as text dates not recognized totals rows merged cells forum | EN | Nombres et dates exportés en texte (QuickBooks, Zoho, Jira) |
| R2 | Odoo forum export Excel amounts as text dates not real date export filtered list columns total complaint | EN | Vieux bogue Odoo « nombres en texte » ; doc d'export Odoo |
| R3 | export CSV Excel français séparateur point-virgule virgule décimale accents UTF-8 problème forum logiciel de gestion | FR | Point-virgule, virgule décimale, UTF-8 avec BOM |
| R4 | Arabic text garbled in CSV export opened in Excel UTF-8 BOM fix question marks | EN | Arabe illisible sans BOM |
| R5 | Microsoft support import or export text csv files UTF-8 Excel opening CSV leading zeros large numbers converted to dates | EN | Zéros de tête perdus, conversions automatiques |
| R6 | accountant bookkeeper what makes a good export from client software one row per transaction no subtotals no blank rows tidy data spreadsheet | EN | Sous-totaux et lignes vides cassent filtres et tableaux croisés |
| R7 | export expert-comptable tableur factures une ligne par pièce journal des ventes colonnes HT TVA TTC exigences forum comptable | FR | Maigre : demande HT/TVA/TTC par facture (Sage) |
| R8 | Power BI email subscription not sending stopped without notification failed refresh blank report users complain | EN | Causes officielles d'arrêt d'abonnement ; fils de pannes |
| R9 | scheduled report email wrong date range previous day off by one timezone attachment missing forum Salesforce OR Zoho OR HubSpot | EN | Période décalée dans le courriel (NetSuite, Adobe, Fabric) |
| R10 | nobody reads automated reports email fatigue scheduled dashboards ignored study open rate | EN | Aucune étude dédiée ; taux d'ouverture peu fiable |
| R11 | export to Excel ignores filters exports all records instead of filtered view user complaint CRM report export | EN | Export qui ignore les filtres (plusieurs produits) |
| R12 | Salesforce help export report "Formatted Report" vs "Details Only" headers groupings filter details footer spreadsheet | EN | Deux formats : présentation ou données brutes |
| R13 | export Excel logiciel de facturation montants en texte impossible de faire la somme dates non reconnues forum utilisateur | FR | Fils Sage : montants en texte, virgules à remplacer |
| R14 | Metabase dashboard subscription email Slack problems stopped sending silently attachment missing rows limit github issue | EN | Limites de lignes ; abonnements qui s'arrêtent |
| R15 | Zoho Analytics OR Zoho CRM schedule report email not received attachment missing schedule disabled after failure | EN | Envois qui cessent, pièce jointe abîmée, graphique absent |
| R16 | Looker Studio schedule email delivery failed report not sent options PDF link auto disabled notification | EN | Historique d'envois, erreurs d'envoi |
| R17 | envoi automatique de rapport par e-mail logiciel de gestion ne part plus pièce jointe vide forum Odoo rapport programmé | FR | Maigre : rendu PDF différent depuis une tâche planifiée |
| R18 | Reddit analysts scheduled reports nobody opens we turned them off and nobody noticed dashboard usage | EN | Personne ne sait si les envois sont lus |
| R19 | WhatsApp daily sales report to business owner automated from ERP features problems | EN | Offres d'éditeurs surtout ; plafonds et coût par message |
| R20 | export file name include report name date range best practice CSV export UX period and filters at top of file versus clean header row | EN | Période dans le nom de fichier ; préambule contre en-tête propre |

## Sources

Toutes **résumé seul**. Date : non donnée par le moteur, sauf mention.

| n° | site | URL | type |
|---|---|---|---|
| S1 | QuickBooks Community | https://quickbooks.intuit.com/community/reports-accounting-69/fields-of-exported-reports-are-all-text-and-must-be-converted-for-the-calculated-fields-to-function-correctly-159852 | forum |
| S2 | Zoho Community | https://help.zoho.com/portal/en/community/topic/export-to-excel-stored-amounts-as-text-instead-of-numbers-or-accounting?page=3 | forum |
| S3 | Zoho Community | https://help.zoho.com/portal/ar/community/topic/export-reporting-to-excel-in-real-numbers-and-dates-and-not-text | forum |
| S4 | Atlassian Jira | https://jira.atlassian.com/browse/JRASERVER-7439 | signalement de bogue |
| S5 | Launchpad (Odoo/OpenERP) | https://launchpad.net/bugs/844569 | signalement de bogue (2011) |
| S6 | Odoo, documentation | https://www.odoo.com/documentation/saas-16.1/applications/general/export_import_data.html | doc officielle |
| S7 | Sage Community CA | https://communityhub.sage.com/ca/sage_50/f/soutien-technique/165163/ouvrir-dans-excel-un-document-de-taxes | forum (FR) |
| S8 | Sage Community CA | https://communityhub.sage.com/ca/sage_50/f/soutien-technique/250008/rapport-exporte-en-excel/602022 | forum (FR) |
| S9 | Sage Community FR | https://communityhub.sage.com/fr/sage-100/f/discussion-generale/252974/extraction-d-etat-avec-objet-calcule-en-format-excel | forum (FR) |
| S10 | Sage Community FR | https://communityhub.sage.com/fr/sage-50/f/discussion-generale/260911/edition-etat-excel-des-factures-ventes | forum (FR) |
| S11 | Sage Community FR | https://communityhub.sage.com/fr/sage-100/f/sage-100-i7-discussion-generale/255983/extration-des-facture-de-vente-par-un-format-imp-exp-paramettrable/613280 | forum (FR) |
| S12 | Pennylane | https://www.pennylane.com/fr/fiches-pratiques/comptabilite/comptabilite-sur-excel | article d'éditeur |
| S13 | WPS | https://www.wps.com/office-quick-solution/excel-data-problems/fix-arabic-characters-appearing-as-question-marks-in-excel-csv-files/ | article d'éditeur |
| S14 | Oracle NetSuite | https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N576068.html | doc officielle |
| S15 | Discourse Meta | https://meta.discourse.org/t/exported-csv-files-have-garbled-characters/277293 | forum |
| S16 | Folio (Atlassian) | https://folio-org.atlassian.net/browse/MODBULKOPS-412 | signalement |
| S17 | Microsoft Support | https://support.microsoft.com/en-us/office/keep-leading-zeros-and-large-numbers-1bf7b935-36e1-4985-842f-5dfa51f85fe7 | doc officielle |
| S18 | Microsoft Tech Community | https://techcommunity.microsoft.com/blog/microsoft365insiderblog/control-data-conversions-in-excel-for-windows-and-mac/4215336 | blog éditeur (commentaires) |
| S19 | QuickBooks Community | https://quickbooks.intuit.com/community/reports-accounting-69/quickbooks-gl-ledger-without-blank-rows-160210 | forum |
| S20 | Xero Product Ideas | https://productideas.xero.com/forums/939198-for-small-businesses/suggestions/47729426-reporting-option-to-extract-transaction-details | demande d'utilisateurs |
| S21 | MIP (FeatureUpvote) | https://mipideas.featureupvote.com/suggestions/155716/comment/741403 | demande d'utilisateurs |
| S22 | Sphere, doc | https://docs.getsphere.com/features/reports/transaction-export | doc officielle |
| S23 | SuiteCRM Community | https://community.suitecrm.com/t/a-bug-report-on-custom-module-ignore-conditions-when-exporting-to-csv-and-pdf/55024 | forum |
| S24 | SysAid Community | https://community.sysaid.com/help-desk-16/filter-to-export-to-excel-does-not-work-12244 | forum |
| S25 | Gainsight Community | https://communities.gainsight.com/ideas/5895 | demande d'utilisateurs |
| S26 | Tempo (Bitbucket) | https://bitbucket.org/tempo-io/cloudtimesheet/issues/756/excel-export-ignores-project-filter | signalement de bogue |
| S27 | Graphed | https://graphed.com/blog/how-to-export-salesforce-report-to-excel | blog d'éditeur |
| S28 | Sentry forum | https://forum.sentry.io/t/please-include-date-range-on-csv-exports/11619 | forum |
| S29 | Toggl Community | https://community.toggl.com/t/bug-the-export-as-csv-option-in-the-reports-page-should-generate-a-sortable-filename/4492 | forum |
| S30 | Red Hat Jira | https://issues.redhat.com/browse/COST-2102 | signalement |
| S31 | Sisense Community | https://community.sisense.com/t5/product-feedback-forum/exported-excel-file-to-include-date-range-the-dashboard-widget/idc-p/20684 | demande d'utilisateurs |
| S32 | Microsoft Learn (Power BI) | https://learn.microsoft.com/en-gb/power-bi/collaborate-share/service-troubleshoot-subscribe | doc officielle |
| S33 | Fabric Community | https://community.fabric.microsoft.com/t5/Service/Subscriptions-not-working-suddenly/m-p/351354 | forum |
| S34 | Fabric Community | https://community.fabric.microsoft.com/t5/Service/Avoid-failed-reports-send-out/m-p/1961780 | forum |
| S35 | Oracle NetSuite Community | https://community.oracle.com/netsuite/english/discussion/4509335/scheduled-report-date-filter-issue | forum (2025 d'après l'extrait) |
| S36 | Adobe Community | https://experienceleaguecommunities.adobe.com/adobe-analytics-3/excel-add-in-scheduled-hourly-report-time-zone-issue-88497 | forum |
| S37 | Fabric Community | https://community.fabric.microsoft.com/t5/Service/Email-Subscriptions-Time-Zone-issue/m-p/1466010 | forum |
| S38 | Broadcom KB | https://knowledge.broadcom.com/external/article/200533/scheduled-report-generates-unexpected-da.html | doc éditeur |
| S39 | Metabase, doc | https://www.metabase.com/docs/latest/dashboards/subscriptions | doc officielle |
| S40 | Metabase Discourse | https://discourse.metabase.com/t/dashboard-subscription-emails-not-sending/23110 | forum |
| S41 | Metabase Discourse | https://discourse.metabase.com/t/dashboard-subscription-not-sending-email/25219 | forum |
| S42 | Metabase Discourse | https://discourse.metabase.com/t/dashboard-subscription-not-sending-anything-to-slack/20869 | forum |
| S43 | Zoho Community | https://help.zoho.com/portal/en/community/topic/email-scheduler-not-working | forum |
| S44 | Zoho Community | https://help.zoho.com/portal/en/community/topic/zoho-reports-email-scheduler-stopped-working | forum |
| S45 | Zoho Community | https://help.zoho.com/portal/ja/community/topic/scheduled-reports-missing-charts?page=23 | forum |
| S46 | Zoho Community | https://help.zoho.com/portal/ja/community/topic/how-to-abort-a-report-email-schedule-if-query-is-empty?page=5 | forum |
| S47 | Google Cloud (Looker) | https://docs.cloud.google.com/looker/docs/best-practices/flows/email-delivery-failures-troubleshooting | doc officielle |
| S48 | Google Developer forum | https://discuss.google.dev/t/looker-studio-email-scheduling-issue-reports-not-being-sent/328191 | forum |
| S49 | Odoo forum FR | https://www.odoo.com/fr_FR/forum/aide-1/report-pdf-style-is-not-working-when-report-got-sent-by-mail-from-a-cron-284613 | forum |
| S50 | Adobe Community | https://experienceleaguecommunities.adobe.com/adobe-analytics-3/ability-to-understand-if-users-are-opening-up-the-many-scheduled-dashboards-that-we-send-by-email-4607 | forum |
| S51 | Databox | https://databox.com/dashboard-graveyard | article d'éditeur |
| S52 | Jobvite | https://help.jobvite.com/hc/en-us/articles/22866494046621 | doc éditeur (règle interne) |
| S53 | MailerLite | https://www.mailerlite.com/blog/email-marketing-reporting | blog d'éditeur |
| S54 | OneSignal | https://documentation.onesignal.com/docs/email-message-reports | doc officielle |
| S55 | Alibaba Cloud | https://alibabacloud.com/blog/automating-daily-erp-reports-seamless-delivery-via-qoderwork-im-channel-whatsapp_603441 | article d'éditeur (promotionnel) |
| S56 | Shopify App Store (Bizo) | https://apps.shopify.com/bizowhatsapp | fiche produit |

## Points de donnée

Tous « résumé seul », date non connue sauf mention.

| n° | axe | produit | ce qui est dit | qui parle | URL | date |
|---|---|---|---|---|---|---|
| P1 | F | QuickBooks | Les champs « Total » exportés valent 0 tant qu'on ne les convertit pas un à un | utilisateur | S1 | n.c. |
| P2 | F | Zoho | Montants en texte : impossible de faire la somme d'une colonne | utilisateur | S2 | n.c. |
| P3 | F | Zoho | Demande d'un export avec de vrais nombres et de vraies dates | utilisateur | S3 | n.c. |
| P4 | F | Jira | Cellules sur plusieurs lignes, puis tous nombres et dates lus comme texte | utilisateur | S4 | n.c. |
| P5 | F | OpenERP | Export Excel avec nombres en caractères ; corrigé côté serveur | utilisateur | S5 | 2011 |
| P6 | S | Odoo | L'export part de la vue liste (sélection, Action, Exporter) avec modèles d'export réutilisables | éditeur | S6 | v16.1 |
| P7 | F | Sage 50 | « Les montants ne sont pas en "nombre" et je dois les changer un à un » | utilisateur | S7 | n.c. |
| P8 | F | Sage 50 | Obligé de changer à la main les virgules des montants exportés | utilisateur | S8 | n.c. |
| P9 | F | Sage 100 | État personnalisé exporté : montants en texte au lieu de nombres | utilisateur | S9 | n.c. |
| P10 | F | Sage 50 | Besoin : un état Excel des factures de vente d'une période, HT, TVA et TTC par facture | utilisateur | S10 | n.c. |
| P11 | F | Sage 100 | Question posée avant d'aider : en-têtes de factures, détail des lignes, ou les deux ? | forum | S11 | n.c. |
| P12 | F | Pennylane | Un tableur ne produit pas de journal comptable normé | éditeur (intéressé) | S12 | n.c. |
| P13 | F | Excel (arabe) | Sans BOM, Excel lit un CSV UTF-8 avec la page de code locale : arabe illisible | éditeur | S13 | n.c. |
| P14 | F | NetSuite | La doc annonce que, sans BOM, les caractères non ASCII peuvent mal s'afficher dans Excel | éditeur | S14 | n.c. |
| P15 | F | Discourse | CSV exportés avec caractères illisibles (hébreu, japonais) : même cause signalée | utilisateurs | S15 | n.c. |
| P16 | F | Excel FR | Fichier à virgules ouvert en Excel français : tout dans une colonne ; le séparateur suit le réglage Windows | tutoriels / éditeurs | https://onlyoffice.com/blog/fr/2025/02/delimiteur-csv | 2025 |
| P17 | F | Excel | Supprime les zéros de tête et passe les grands nombres en notation scientifique | éditeur | S17 | n.c. |
| P18 | F | Excel | Des chaînes restent converties en dates à l'ouverture d'un CSV même options désactivées | utilisateur | S18 | n.c. |
| P19 | F | QuickBooks | Les sous-totaux créent des cellules vides : « very hard to manipulate in Excel » | utilisateur | S19 | n.c. |
| P20 | F | Xero | Demande d'un détail sans sous-totaux ni mise en forme, pour l'analyse croisée | utilisateur | S20 | n.c. |
| P21 | F | MIP | Une deuxième ligne vide sous l'en-tête bloque tri, tableau croisé et sous-totaux | utilisateur | S21 | n.c. |
| P22 | F | Sphere | Export à une ligne par article (pas par transaction) ; lignes de métadonnées ajoutées en tête quand on filtre | éditeur | S22 | n.c. |
| P23 | F | SuiteCRM | L'export sort tous les enregistrements, les filtres sont ignorés | utilisateur | S23 | n.c. |
| P24 | F | SysAid | Les filtres de la vue n'ont pas d'effet sur l'export | utilisateur | S24 | n.c. |
| P25 | F | Gainsight | Le compte à l'écran est juste mais l'export sort tout | utilisateur | S25 | n.c. |
| P26 | F | Tempo | L'Excel ignore le projet choisi et inclut tous les projets | utilisateur | S26 | n.c. |
| P27 | S | Salesforce | Deux exports au choix : « Formatted » (groupes, sous-totaux) ou « Details Only » (lignes brutes, une ligne d'en-tête, sans total) | éditeur tiers | S27 | n.c. |
| P28 | S | Sentry | Demande : début et fin de la période dans le nom du fichier, pas la date d'export | utilisateur | S28 | n.c. |
| P29 | S | Toggl | L'ancien nom avec deux dates ISO se triait ; le nouveau est jugé moins pratique | utilisateur | S29 | n.c. |
| P30 | S | Red Hat | Un fichier nommé d'après le mois courant laissait croire qu'il ne couvrait que ce mois (90 jours) | utilisateur | S30 | n.c. |
| P31 | S | Sisense | Demande de la période dans l'export : nom de fichier, note ou cellule | utilisateur | S31 | n.c. |
| P32 | F | Power BI | Un abonnement prend fin si la licence expire, ou si le rapport ou le compte créateur est supprimé | éditeur | S32 | n.c. |
| P33 | F | Power BI | Rafraîchissement mis en pause après environ 2 mois sans visite ; en connexion directe, pas d'envoi si rien ne change | éditeur | S32 | n.c. |
| P34 | F | Power BI | Des abonnements cessent soudain, « envoyer maintenant » échoue aussi | utilisateurs | S33 | n.c. |
| P35 | F | Power BI | Demande de ne pas envoyer quand l'actualisation a échoué ; pas de solution acceptée | utilisateur | S34 | n.c. |
| P36 | F | NetSuite | « Mois dernier » : 1er au 31 juillet à l'écran, 2 juillet au 1er août dans le courriel | administrateur | S35 | 2025 |
| P37 | F | NetSuite | Rapports « Aujourd'hui » envoyés avant minuit portant des dates de 2022 | utilisateur | https://community.oracle.com/netsuite/english/discussion/comment/16827594 | n.c. |
| P38 | F | Adobe Analytics | Le rapport envoyé bascule au mauvais jour à 18 h : données en UTC, champs en heure locale | utilisateur | S36 | n.c. |
| P39 | F | Fabric | Envoi après minuit : le courriel porte la mauvaise date | utilisateur | S37 | n.c. |
| P40 | F | Broadcom | Plage de dates parfois fausse dans un rapport programmé ; contournement : le lancer à la main | éditeur | S38 | n.c. |
| P41 | F | Metabase | Pièce jointe seulement pour les questions cochées ; plafond de lignes ; corps du courriel limité à 20 lignes avec « Showing 20 of … » | éditeur | S39 | n.c. |
| P42 | F | Metabase | Abonnements qui ne partent plus, même à la main ; ou arrêt après une mise à jour | utilisateurs | S40, S41 | n.c. |
| P43 | F | Metabase | Envoi Slack muet après réinstallation du robot | utilisateur | S42 | n.c. |
| P44 | F | Zoho | Courriels non reçus ou PDF mal joint | utilisateur | S43, S44 | n.c. |
| P45 | F | Zoho | Deux rapports hebdomadaires : un seul envoi reçu, plus rien ensuite | utilisateur | https://help.zoho.com/portal/en/community/topic/cannot-schedule-report-delivery?page=1 | n.c. |
| P46 | F | Zoho | Le PDF envoyé n'a pas le graphique visible à l'écran | utilisateur | S45 | n.c. |
| P47 | S | Zoho | Demande : ne rien envoyer quand le rapport est vide | utilisateur | S46 | n.c. |
| P48 | F | Looker | Vérifier que l'envoi n'est ni supprimé ni en pause ; un historique des envois montre les erreurs | éditeur / forum | S47, S48 | n.c. |
| P49 | F | Odoo | Un PDF envoyé par tâche planifiée perd sa mise en forme | développeur | S49 | n.c. |
| P50 | S | Adobe Analytics | Des dizaines de rapports envoyés, impossible de savoir lesquels sont lus ; peu de réactions après un changement | administrateur | S50 | n.c. |
| P51 | S | Databox | Propose : zéro ouverture par un non-auteur en 90 jours = candidat au retrait (avis d'éditeur) | éditeur | S51 | n.c. |
| P52 | S | Jobvite | Supprime les rapports ni programmés, ni consultés, ni lancés depuis 12 mois | éditeur | S52 | n.c. |
| P53 | S | courriel | Le taux d'ouverture est faussé (Apple Mail, préchargement ou blocage d'images) | éditeurs | S53, S54 | n.c. |
| P54 | F | WhatsApp | Rapport quotidien chaque matin, ou à la demande (requête datée, réponse en PDF ou Excel) ; offre promotionnelle | éditeur | S55 | n.c. |
| P55 | F | WhatsApp (Bizo) | Offre gratuite plafonnée à 15 messages par mois, payant au-delà | éditeur | S56 | n.c. |

## Ce qui revient le plus

Les auteurs sont rarement distinguables dans les résumés : on compte les **fils ou sources distincts**.

### Axe F
1. **Nombres et dates qui arrivent en texte, somme impossible** — P1 à P5, P7 à P9 : 8 sources, 5 produits, EN et FR.
   Le thème le plus net. Problème derrière : le destinataire doit retravailler le fichier avant de pouvoir s'en servir.
2. **Période fausse ou décalée dans l'envoi programmé** — P36 à P40 : 5 sources, 4 produits. Cause souvent supposée
   (fuseau, passage de minuit), pas toujours établie (P36 : le fuseau n'explique pas).
3. **Envoi qui s'arrête ou n'arrive pas, sans avertissement clair** — P34, P42 à P45 : 7 sources, 3 produits ; causes
   documentées P32, P33, P48.
4. **L'export ne respecte pas les filtres de l'écran** — P23 à P26 : 4 sources, 4 produits.
5. **Sous-totaux, lignes vides et préambules qui cassent l'analyse** — P19 à P22 : 4 sources.
6. **Encodage et séparateur (arabe, français)** — P13 à P16 : 4 sources ; Excel qui convertit seul (P17, P18).
7. **Pièce jointe incomplète ou différente de l'écran** — P41, P44, P46, P49 : 4 sources.

### Axe S
1. **Période et nom du rapport dans le nom du fichier** — P28 à P31 : 4 sources, 4 produits.
2. **On ne sait pas si les envois sont lus** — P50 à P53 : le constat vient d'un seul utilisateur (anecdote), le reste
   d'éditeurs. **Aucun chiffre de lecture de rapports internes n'a été trouvé.**
3. **Deux formats au choix (à lire / à travailler)** — P27 : une seule source (anecdote), mais répond aux thèmes F1/F5.
4. **Ne pas envoyer de rapport vide ou périmé** — P35, P47 : 2 sources (anecdote).
5. **« Trop de courriels ignorés »** : aucun point direct sur les rapports internes. Non établi.

## À garder / à éviter

### Sage (50 / 100) — problème servi : sortir les ventes d'une période pour la comptabilité
- Garder : état des factures par période, HT, TVA, TTC (P10) ; préciser le grain, pièces ou lignes (P11).
- Éviter : montants en texte et virgules à reprendre à la main (P7 à P9).

### Salesforce — problème servi : un même rapport pour lire et pour retravailler
- Garder : choix explicite entre version présentée et données brutes (P27).
- Éviter : un seul fichier mélangeant groupes, sous-totaux et lignes.

### Power BI — problème servi : recevoir le rapport sans ouvrir l'outil
- Garder : causes d'arrêt documentées et propriétaire prévenu pour certaines désactivations (P32, résumé du même
  document).
- Éviter : arrêts liés à des conditions invisibles pour le destinataire (pause d'actualisation, licence) (P32 à P35).

### Metabase — problème servi : abonnement courriel ou Slack à un tableau de bord
- Garder : dire dans le courriel qu'il est tronqué (« Showing 20 of … ») (P41).
- Éviter : pièce jointe absente faute d'avoir coché les questions (P41) ; envois muets (P42, P43).

## Contre-argument

- Contre « tout en vrais types et sans préambule » : la version présentée avec sous-totaux sert à imprimer et partager
  (P27). La bonne réponse peut être deux formats plutôt qu'un.
- Contre « ajouter le BOM partout » : le résumé de R3 signale qu'un BOM peut gêner un autre logiciel à l'import
  (cas Outlook : https://learn.microsoft.com/en-us/answers/a/1509455, résumé seul). Un vrai fichier .xlsx évite la
  question du séparateur et de l'encodage ; c'est une déduction, aucune source lue ne la teste.
- Contre « période en tête de fichier » : des lignes au-dessus de l'en-tête peuvent gêner l'import (P22, P21). Aucune
  source ne tranche (R20) ; pour un .xlsx, une feuille séparée « paramètres » serait une piste, non sourcée.
- Contre « personne ne lit les envois » : les PDF et CSV lus hors de l'outil ne laissent pas de trace, un rapport sans
  visite peut servir quand même (résumé de R18 : https://experienceleaguecommunities.adobe.com/t5/adobe-analytics-ideas/determine-process-for-deprecating-old-reports/idi-p/449917).
- Contre « l'heure explique le décalage de période » : P36, le décalage persiste à 7 h et à 19 h.

## 12 conséquences possibles pour un module Reporting de petite entreprise

Pistes à confirmer par lecture des pages et par l'inventaire du code (non lu ici).

1. Montants écrits comme nombres et dates comme dates dans tout export tableur, jamais en texte formaté (P1-P9).
2. Identifiants (ICE, téléphone, références, numéros de pièce) écrits comme texte pour garder les zéros (P17, P18).
3. Fournir du .xlsx natif ; si CSV : point-virgule, virgule décimale, UTF-8 avec BOM, testé avec un nom en arabe et
   des accents (P13-P16).
4. Un export « données » : une ligne d'en-tête, un grain annoncé, ni sous-totaux, ni lignes vides, ni cellules
   fusionnées (P4, P19-P22).
5. Pour le comptable : une ligne par pièce avec date, numéro, client, HT, TVA, TTC ; détail des lignes à part. Colonnes
   à confirmer avec le comptable lui-même (P10-P12).
6. L'export reprend exactement les filtres de l'écran, et le nombre de lignes exportées égale le nombre affiché
   (P23-P26) ; candidat à une garde de test.
7. Nom de fichier : rapport + début et fin de période en dates ISO (P28-P31). Rappel des filtres dans le fichier sans
   casser le tableau (feuille à part) (P22, P31).
8. Envoi programmé : période calculée au fuseau du Maroc, écrite en clair dans l'objet et dans la pièce jointe ; tests
   aux bascules de minuit, de mois et d'année (P36-P40).
9. Historique des envois visible (parti, échoué, pourquoi), « envoyer maintenant », et alerte au responsable quand un
   envoi échoue ou se désactive (P32-P34, P42-P48).
10. Ne pas envoyer un rapport vide ou calculé sur des données en échec ; le dire plutôt (P35, P47).
11. Le courriel ou message montre les chiffres clés, dit quand la liste est tronquée, et la pièce jointe est vérifiée
    présente et identique à l'écran (P41, P46, P49).
12. Peu d'envois par défaut, désactivables par chacun ; ne pas mesurer l'utilité par le seul taux d'ouverture
    (P50-P53). WhatsApp : prévoir coût et plafonds avant de promettre un envoi quotidien (P54, P55).

## Non couvert / refusé

- Lecture de page : non tentée (refus déjà mesuré dans la session). Rien n'a été lu en entier.
- Aucune voix d'expert-comptable marocain ou français décrivant son export idéal (R7). Rien sur le FEC ni sur les
  formats attendus au Maroc : non établi.
- Aucune donnée de lecture réelle des rapports envoyés en petite entreprise ; aucune étude sur la lassitude face aux
  rapports internes (R10, R18).
- WhatsApp : presque uniquement des pages promotionnelles, aucun retour d'échec indépendant (R19).
- Pas de cas trouvé de rapport programmé envoyé vide (R8, R17).
- Aucun fil en arabe trouvé ni cherché en requête arabe ; les requêtes étaient en anglais et en français.
- Totaux en bas d'export : point maigre, sources contradictoires selon l'usage (P27 contre P19-P20 ; une demande de
  totaux de colonnes chez Zoho vue en R1, non isolée à une URL sûre).
