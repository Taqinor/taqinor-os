# R6 : voix d'utilisateurs en anglais (accueil et approbations)

Date de lecture : 01/01/2027.

## Limite majeure, à lire avant tout

**Aucune page n'a été lue. Tous les points sont « extrait seul ».** Les deux premiers `WebFetch` (community.hubspot.com,
trailhead.salesforce.com) ont échoué (`getaddrinfo ENOTFOUND`) et l'outil a demandé de ne plus essayer d'autres sites.
Selon le brief, un extrait non ouvert **ne fonde rien** : ce fichier donne des pistes, pas des preuves.

- Les citations viennent du résumé rendu par `WebSearch`, non vérifiées sur la page. L'attribution d'une phrase à une
  adresse précise est parfois déduite du résumé (marquée « adresse probable »).
- Pseudonymes et dates de page : non obtenus. « Auteur inconnu », « non datée » partout.
- Les comptes par thème sont des **fils distincts**, pas des auteurs distincts vérifiés.

## Points

Toutes les lignes : extrait seul, auteur inconnu, anglais, non datée (sauf mention).

### Accueil

| id | type | affirmation | citation | adresse | fil |
|---|---|---|---|---|---|
| R6-01 | U | L'accueil ajoute un clic à qui veut sa liste de tâches ; on demande qu'elle soit la page par défaut. | « This homepage is redundant and requires an extra click for 95% of the people who use Asana » | https://forum.asana.com/t/homepage-ui-improvements/31385 (probable) | Asana, Homepage UI improvements |
| R6-02 | U | On veut choisir où l'on atterrit à la connexion. | « Provide a switch for the user to choose whether to land on the Home Page or the My Tasks page. » | idem (probable) | idem |
| R6-03 | U | Le nouvel accueil aurait écrasé le réglage « ouvrir sur mes tâches » ; contournement proposé par un modérateur : un favori. | « create a bookmark to your "My Tasks" or "Inbox" » | https://forum.asana.com/t/new-homepage/31781 | Asana, New Homepage |
| R6-04 | U | On veut pouvoir désactiver un bloc d'accueil (« Jump back in »). | « really love to have the ability to turn the feature off » | https://forum.asana.com/t/remove-jump-back-in-section-on-app-or-make-optional/757584 | Asana |
| R6-05 | U | Un accueil surchargé est ressenti comme lent et finit abandonné. | « The new Home menu has become way, way way, way too cluttered and messy. It's so overwhelming and slow to use » | https://feedback.clickup.com/tabs-new-layout/p/the-sidebar-and-home-are-cluttered-with-things-i-dont-use (probable) | ClickUp |
| R6-06 | U | Des utilisateurs demandent un accueil ouvert au lancement, sans perdre le menu latéral (pas de citation). | — | https://feedback.clickup.com/feature-requests/p/add-more-options-to-customise-home-30 (probable) | ClickUp |
| R6-07 | U | Des commerciaux verraient un accueil jugé inutile (actualisation manuelle, composant impossible à imposer). | « the home page my sales people see is completely useless » | https://trailhead.salesforce.com/de/trailblazer-community/feed/0D53000001K8Ek8CAF | Salesforce Trailblazer |
| R6-08 | U | Un utilisateur d'Odoo Community veut la grille d'applications après connexion au lieu de la messagerie. | « I want to show apps home page as seen on Odoo enterprise after login. » | https://www.odoo.com/forum/help-1/homepage-page-after-login-196131 | Odoo |
| R6-09 | U | Un tableau de bord mis en page d'arrivée réapparaît en ouvrant d'autres modules (pas de citation). | — | https://www.odoo.com/forum/help-1/configuring-dashboard-as-initial-landing-page-in-odoo-17-without-affecting-other-modules-258813 | Odoo |
| R6-10 | U | Sur matériel modeste, les blocs du tableau de bord ralentissent la connexion ; demande d'un réglage pour ne pas l'afficher. Contournement : favori vers une autre page. (produit non ERP : pfSense) | « Every widget has to gather a lot of information » | https://forum.netgate.com/post/1239104 (probable) | Netgate |
| R6-11 | U | Un seul bloc peut rendre l'accueil très lent ; le retirer règle le problème. | — | https://www.servicenow.com/community/employee-center-forum/widget-quot-relevant-for-you-quot-is-slowing-down-the/m-p/249933 | ServiceNow |
| R6-12 | U | Des chiffres qui bougent peu n'ont pas leur place sur l'écran consulté souvent (tableau de bord personnel). | « don't need to see my financials on the same screen » | https://news.ycombinator.com/item?id=22344099 | Hacker News, Ask HN Personal Dashboard |
| R6-13 | U | Besoin d'une vue unique « quoi faire aujourd'hui » à travers plusieurs outils (auteur qui présente son propre produit : intéressé). | « just to figure out what I need to do today » | https://news.ycombinator.com/item?id=47225444 | Hacker News |
| R6-14 | P | Une interface d'accueil trop chargée est citée comme défaut (Nutshell). | « The home interface is a bit overwhelming. » | https://www.capterra.com/p/144340/Nutshell/reviews/ (page exacte non établie) | Capterra |
| R6-15 | P | Éléments trop serrés, difficiles à atteindre pour des collègues âgés (monday CRM). | « Its a bit cluttered, things are very close together » | https://www.capterra.com/p/245800/Monday-CRM/reviews/ (page non établie) | Capterra |
| R6-16 | P | Pour une très petite équipe, trop d'options (HubSpot). | « Too many options for a solo or small, less than 10 employee, biz like mine. » | https://www.capterra.com/p/152373/HubSpot-CRM/reviews/ (page non établie) | Capterra |

### Approbations

| id | type | affirmation | citation | adresse | fil |
|---|---|---|---|---|---|
| R6-17 | U | La délégation qu'il faut penser à activer avant de partir est souvent oubliée ; demande d'un suppléant permanent. | « fully reliant of users remember to set the delegation prior to leaving » | https://experienceleaguecommunities.adobe.com/t5/workfront-ideas/backup-approvers-for-requests-or-any-approval/idi-p/520776 | Adobe Workfront |
| R6-18 | U | Sans règle posée avant un long congé, les demandes en attente restent bloquées jusqu'à réaffectation par un admin. | « When employees goes on a long vacation and they forget to set the delegation rule. » | https://community.oracle.com/CustomerConnect/discussion/772653/auto-delegate-pending-notification | Oracle |
| R6-19 | U | Pendant les congés, beaucoup de demandes attendent la même personne. | « when any user went for vacation too many requests are pending their approvals. » | https://community.atlassian.com/t5/Jira-Service-Management/Delegate-approval-privilege-in-Jira-service-desk/qaq-p/2822776 | Atlassian |
| R6-20 | U | L'absent ne peut pas déléguer depuis l'extérieur ; le circuit reste bloqué. | « The workflow is "stuck" with that approver until they get back in the office. » | https://community.nintex.com/archive-25/solution-for-out-of-office-delegation-56875 | Nintex |
| R6-21 | U | On veut des dates d'absence et un suppléant qui reçoit automatiquement ; contournement : colonne « délégué » et automatisation séparée. | « update the dates they are out of office and provide a delegate » | https://community.smartsheet.com/discussion/73012/is-there-a-simple-way-to-manage-workflow-approvals-when-the-approver-is-out-of-office | Smartsheet |
| R6-22 | U | Le délégué ne reçoit ni notification ni courriel (pas de citation). | — | https://experienceleaguecommunities-beta.adobe.com/workfront-23/delegated-approvals-or-tasks-should-send-real-time-emails-notifications-to-the-delegated-assignee-138819 | Adobe |
| R6-23 | U | Le décideur ne peut pas voir la pièce jointe depuis la notification avant d'approuver. | « does not have the option for the Manager to view or download the attachment before approving it » | https://community.oracle.com/CustomerConnect/discussion/705058/manager-is-unable-to-view-attachment-uploaded-by-employees-when-approving-license-and-certification | Oracle |
| R6-24 | U | Sur mobile, impossible d'ouvrir la fiche liée pour voir le détail. | « In the mobile app it is not possible. » | https://community.creatio.com/questions/display-more-info-approval-right-sidebar | Creatio |
| R6-25 | U | Mobile jugé lourd pour certaines approbations ; contournement : navigateur mobile (pas de citation). | — | https://community.concur.com/t5/Concur-Expense/Printed-Detail-Report-Cost-Object-Approver/td-p/6433 (adresse probable) | Concur |
| R6-26 | U | Idée ouverte : approuver un devis depuis l'application mobile ; statut « Idea Submitted ». | — | https://community.hubspot.com/t/approve-quotes-on-mobile/133228 | HubSpot |
| R6-27 | U | Un courriel par demande noie le décideur ; demande d'un récapitulatif jour ou semaine. | « an option to receive a single email that summarizes all the pending manual approvals » | https://devforum.zoom.us/t/option-to-digest-all-registrant-approval-notifications-for-the-day-or-week/72248 | Zoom |
| R6-28 | U | Même gêne chez un modérateur (demande de 2015). | « triggered by the single emails being sent through for each comment approved » | https://support.zendesk.com/hc/en-us/community/posts/204140316-Batch-or-Digest-of-activity-on-Subscribed-Forums-posts (probable) | Zendesk |
| R6-29 | U | Décideurs submergés qui veulent approuver par lot. | « approvers are swamped with the amount of approvals they get through, We want to be able to bulk approve » | https://powerusers.microsoft.com/t5/Building-Flows/Multiple-Approvals-in-one-email/m-p/1596614 | Power Automate |
| R6-30 | U | Le demandeur ne voit pas qui doit décider. | « the UI does not show who the approver(s) is\are » | https://www.oneidentity.com/community/safeguard/f/forum/32033/view-approvals-in-request/77983 | One Identity (réponse de forum) |
| R6-31 | U | Un libellé générique à la place du nom du décideur déroute. | « throws our employees off » | https://experienceleaguecommunities.adobe.com/adobe-workfront-23/show-name-of-approver-when-approval-stage-routes-to-primary-contact-manager-141137 | Adobe Workfront |
| R6-32 | U | Ticket demandant une relance automatique du décideur après un délai (pas de citation). | — | https://jira.atlassian.com/browse/JSDSERVER-5941 | Atlassian |
| R6-33 | U | Approbation donnée par erreur : revenir en arrière dans le circuit ne l'efface pas. | « is there a way to remove an approval that was granted by mistake ? » | https://community.atlassian.com/t5/Jira-questions/remove-approval-by-mistake/qaq-p/1531416 | Atlassian |
| R6-34 | U | Double appui sur « approuver » validant plusieurs éléments ; des participants préfèrent une annulation à une confirmation (pas de citation). | — | https://meta.discourse.org/t/accidental-double-tap-on-post-approval-deleted-the-post/28733 (le titre parle d'une suppression : détail à lire) | Discourse (modération) |
| R6-35 | P | Un refus oblige à recommencer le circuit depuis le premier décideur (ApprovalMax). | « if one person does not approve - we often have to start again from the first approver » | https://g2.com/products/approvalmax/reviews?page=5 (probable) | G2 |
| R6-36 | E | HubSpot permet au demandeur de relancer le décideur (notification et courriel) ; pour les transactions, abonnement Sales Hub Enterprise requis. | — | https://knowledge.hubspot.com/account-management/send-approval-reminders | documentation |
| R6-37 | E | Zoho CRM : liste « My Jobs » sur mobile pour approuver, refuser, déléguer. | — | https://help.zoho.com/portal/en/kb/crm/crm-mobile/iphone/articles/my-jobs | documentation |

## Thèmes (en fils distincts, auteurs non vérifiés)

| Problème derrière la demande | Fils | Produits | Ids | Statut |
|---|---|---|---|---|
| « L'écran d'arrivée n'est pas celui où je travaille » (choisir ou changer la page d'arrivée) | 5 | Asana (2), ClickUp, Odoo (2) | 01-03, 06, 08, 09 | piste récurrente |
| « Trop de choses, je ne trouve plus » | 4 + 3 avis P | ClickUp, Asana, Salesforce | 04, 05, 07, 14-16 | piste récurrente |
| « L'accueil me fait attendre » | 3 | ClickUp, pfSense, ServiceNow | 05, 10, 11 | piste (2 sur 3 hors ERP/CRM) |
| « Le décideur absent bloque tout » | 5 | Adobe, Oracle, Atlassian, Nintex, Smartsheet | 17-21 (et 22) | thème le plus net |
| « Je ne peux pas juger sans quitter l'écran (pièce, détail, mobile) » | 4 | Oracle, Creatio, Concur, HubSpot | 23-26 | piste récurrente |
| « Trop de messages, je veux traiter en une fois » | 3 | Zoom, Zendesk, Power Automate | 27-29 | piste (contextes de modération surtout) |
| « Où en est ma demande, qui relancer » | 3 | One Identity, Adobe, Atlassian | 30-32 | piste récurrente |
| « J'ai approuvé par erreur » | 2 | Atlassian, Discourse | 33, 34 | anecdote |

Contournements relevés : favori navigateur vers la page voulue (03, 10) ; réglage Odoo « Home Action » par utilisateur
(réponse de forum, fil 185321, extrait seul) ; réaffectation manuelle par un admin (18) ; colonne « délégué » plus
automatisation (21) ; navigateur mobile au lieu de l'application (25) ; seconde relance construite dans un workflow
(HubSpot, https://community.hubspot.com/t/can-you-create-email-reminders-in-workflow/166898, extrait seul).

Raisons de départ : **aucune voix d'utilisateur trouvée** disant avoir quitté un outil pour son accueil ou ses
approbations. Seuls des récits d'éditeurs (ApprovalMax, procurement) sur la sortie du courriel : non retenus.

## Ce que disent les sources (indices, à confirmer par lecture)

1. Des utilisateurs quotidiens veulent arriver sur leur liste de travail, pas sur une page de synthèse (R6-01, 02, 13).
2. Quand l'accueil change sans choix laissé, le contournement est le favori (R6-03, 10).
3. La surcharge et la lenteur de l'accueil sont reprochées ensemble (R6-05, 10, 11).
4. La possibilité de masquer un bloc est demandée (R6-04, 06).
5. La délégation activée à la main avant le départ échoue parce qu'on l'oublie (R6-17, 18, 21).
6. Les demandes déjà en file doivent pouvoir passer au suppléant, pas seulement les nouvelles (R6-18, 20).
7. Le décideur veut les pièces et le détail au point de décision, téléphone compris (R6-23, 24).
8. Un message par demande lasse ; récapitulatif et traitement par lot sont demandés (R6-27, 28, 29).
9. Le demandeur veut le nom de la personne attendue et un moyen de relancer (R6-30, 31, 32, 36).
10. Le retour arrière après une approbation par erreur n'est pas évident dans certains outils (R6-33, 34).

## À garder / à éviter

Aucun produit n'a été étudié en profondeur (aucune page lue). Rien à rendre ici sans l'inventer.

## Contre-argument

- Contre « l'accueil de synthèse est inutile » : des avis Capterra louent des tableaux de bord (HubSpot « very clean &
  minimal », Pipedrive non chargé ; extraits seuls, type P). Des utilisateurs ClickUp demandent au contraire que l'accueil
  devienne la page par défaut (résumé de la recherche ClickUp, extrait seul).
- Buttondown (éditeur, https://buttondown.com/blog/2025-08-20, extrait seul) dit qu'une liste brute est un mauvais
  accueil pour qui revient après deux semaines : l'avis dépend probablement de la fréquence d'usage.
- Contre le lot d'approbations : un risque d'approuver sans lire est plausible, mais aucun fil d'utilisateur trouvé sur
  ce point (requête Hacker News « click approve without reading » : rien de pertinent).

## Zones minces

- Toutes les citations, dates, auteurs : à établir en ouvrant les adresses ci-dessus dans une session dont le réseau
  autorise ces domaines.
- « Ce dont personne ne se plaint » : non établi (un corpus de recherche ne permet pas de conclure à une absence).
- Petites équipes (moins de dix) et techniciens de terrain : presque aucune voix ciblée.
- IdeaExchange Salesforce, Notion, Linear, Spiceworks, Stack Exchange UX : rien d'exploitable trouvé. Requêtes
  suivantes : recherche limitée à ux.stackexchange.com, spiceworks.com, forum Notion.
- Accepter ou refuser depuis le courriel, motif de refus obligatoire, historique des décisions : non couverts.

## Sources qui ont refusé

- https://community.hubspot.com/t/send-approval-requests-through-slack/81111/5.md : `getaddrinfo ENOTFOUND`.
- https://trailhead.salesforce.com/de/trailblazer-community/feed/0D53000001K8Ek8CAF : `getaddrinfo ENOTFOUND`.

Il s'agit d'un blocage du réseau de la session (domaines non autorisés, d'après le message de l'outil), pas d'un refus du
site. Ces deux hôtes sont à autoriser dans les réglages réseau de l'environnement. Aucun contournement tenté.
Reddit, Quora, Facebook : non essayés, donc pas de refus à signaler.

## Compte

- Recherches : 25 / 25.
- Pages lues : 0 (2 tentatives échouées).
- Points : 37, dont U 31, P 4, E 2, T 0.
- Langue : anglais seulement.
