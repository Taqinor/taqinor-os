# R1 — Écran d'arrivée des suites de gestion et CRM (axe : fonctions)

Lu le 01/01/2027.

## Avertissement : AUCUNE page n'a été lue

- Cinq tentatives `WebFetch`, sur quatre hôtes (learn.microsoft.com, help.getjobber.com, www.sap.com, www.odoo.com), ont échoué : `getaddrinfo ENOTFOUND`. Selon le message de l'outil, ces hôtes sont hors des domaines réseau autorisés de la session (ou n'existent pas) et il faut cesser d'essayer d'autres sites. Aucun autre essai n'a été fait, aucun miroir utilisé.
- **Tous les points ci-dessous sont « extrait seul »** : ils viennent du résumé rendu par `WebSearch`. Selon le brief, ils ne fondent rien tant que la page n'est pas ouverte.
- Les citations entre guillemets sont celles restituées par le moteur, **non vérifiées** contre la page. « — » = pas de citation restituée (l'affirmation est alors une paraphrase du résumé).
- La mission « 3 produits étudiés en profondeur sur documentation officielle » **n'est pas remplie**. Les trois produits les mieux couverts par extraits sont Business Central, SAP My Home et Jobber ; leur couverture reste partielle.
- Contre-contrôle requis avant toute décision d'écran : autoriser ces hôtes (et help.sap.com, help.salesforce.com, knowledge.hubspot.com, help.zoho.com, support.pipedrive.com, help.servicetitan.com, help.housecallpro.com) puis relire.

## Points

Toutes les lignes : « extrait seul », page « non datée » (aucune date lue). Type attribué d'après le domaine de l'adresse.

### Business Central

| id | type | affirmation | citation | adresse |
|---|---|---|---|---|
| R1-01 | E | L'écran d'arrivée est un « Role Center » propre au rôle, avec un bandeau de titres qui défilent et des « cues » (chiffres agrégés), dont des cues larges pour les montants. | — | https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-designing-role-centers |
| R1-02 | E | Le Role Center est aussi le point d'entrée sur mobile ; le bandeau de titres et la bannière d'accueil n'existent que sur ordinateur. | — | même adresse |
| R1-03 | E | Sur téléphone et tablette, les tuiles passent en deux ou trois colonnes et seules celles qui tiennent en hauteur s'affichent (restitution du moteur, page à confirmer). | — | https://learn.microsoft.com/ko-kr/dynamics365/business-central/dev-itpro/developer/devenv-role-center-behaviors |
| R1-04 | T | L'utilisateur ajoute ou retire des éléments de son propre Role Center (Réglages > Personalize), pour lui seul. | « The changes apply only to your own personal Role Center. » | https://www.digmatix.com/en/blogs/personalise-role-centre-business-central |
| R1-05 | T | L'administrateur personnalise le Role Center d'un profil entier via la page Profiles (Roles). | « Choose Customize pages on the Profiles (Roles) page » | https://www.solvingdynamics365.com/guides/role-centers-and-personalization-in-business-central/ (attribution entre les tiers listés non certaine) |
| R1-06 | E | Dans le Designer, les actions d'un Role Center ne peuvent pas être supprimées, seulement masquées. | — | https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-inclient-designer |
| R1-07 | T | L'utilisateur peut changer de rôle dans « My Settings > Role ». | — | https://daxly.io/blog/getting-started-business-central/ (attribution non certaine) |
| R1-08 | T | Un nouveau cue ou un nouveau Role Center demande un développement AL. | — | https://businesscentralconsultant.com/services/role-centers/ (attribution non certaine) |

### SAP S/4HANA « My Home »

| id | type | affirmation | citation | adresse |
|---|---|---|---|---|
| R1-09 | E | My Home réunit des sections : To-Dos, News, Pages, Apps, Insights Tiles, Insights Cards. | — | https://www.sap.com/design-system/fiori-design-web/v1-151/discover/sap-products/sap-s4hana-only/s4hana-product-home-page-my-home |
| R1-10 | E | To-Dos n'apparaît que si My Inbox, Task Center ou My Situations est attribuée à l'utilisateur, avec un onglet par source. | — | même famille de pages |
| R1-11 | E | L'utilisateur affiche, masque et réordonne les sections (glisser-déposer) via « My Home Settings ». | — | même famille de pages |
| R1-12 | E | Les tuiles d'indicateurs s'ajoutent depuis un catalogue d'applications, puis se trient, se retirent et se redimensionnent ; les cartes sont plafonnées à 10. | — | https://help.sap.com/docs/SAP_S4HANA_CLOUD/4fc8d03390c342da8a60f8ee387bca1a/8a60279e8d2041b5ad8d3455fab0f3ef.html (répartition entre les pages listées non certaine) |
| R1-13 | E | Des « key users » définissent des valeurs par défaut et l'utilisateur peut y revenir (source exacte non identifiée parmi les billets SAP Community). | — | https://community.sap.com/t5/technology-blog-posts-by-sap/my-home-in-sap-s-4hana-cloud-your-business-insights-at-a-glance/ba-p/13565769 |

### Jobber (métier : interventions chez le client)

| id | type | affirmation | citation | adresse |
|---|---|---|---|---|
| R1-14 | E | Sur le web, le tableau de bord propose des « actions recommandées » ; cliquer ouvre la liste filtrée correspondante. | « clicking this recommended action will take you to the jobs list filtered by "requires invoicing" » | https://help.getjobber.com/hc/en-us/articles/360033835353-Dashboard |
| R1-15 | E | Certaines actions recommandées n'apparaissent qu'au-delà d'un seuil (5 factures brouillon ou plus). | « you will need to have 5+ invoices draft status » | même adresse |
| R1-16 | E | Ce que chacun voit au tableau de bord suit ses droits. | — | même adresse |
| R1-17 | E | L'administrateur a une liste de choses à faire qui font avancer le flux ; les éléments urgents sont surlignés et remontés. | « When an item is considered urgent, it will be highlighted and moved to the top of the to do list. » | https://help.getjobber.com/hc/en-us/articles/360051851173-Home-in-the-Jobber-App |
| R1-18 | E | La liste compte les nouvelles demandes, les devis à modifier et les devis approuvés à convertir en chantier. | « Approved quotes: These are quotes that have been approved either by the client or internally. » | même adresse |
| R1-19 | E | L'accueil montre les rendez-vous du jour (carte), affichables par visite ou par employé. | « Today's appointments can be displayed by visit or by employee. » | https://help.getjobber.com/en/articles/home/ |
| R1-20 | E | Le non-administrateur voit carte et « Up next », limités par ses droits d'agenda ; les messages exigent le droit de communication client. | — | https://help.getjobber.com/hc/en-us/articles/360051851173-Home-in-the-Jobber-App |
| R1-21 | E | Un bouton de pointage « Clock In » est en haut de l'accueil mobile. | « you'll see a clock in button at the top of the home screen » | https://help.getjobber.com/hc/en-us/articles/7447924360855-Timers-and-Timesheets-in-the-Jobber-App |

### Survol des autres produits

| id | type | affirmation | citation | adresse |
|---|---|---|---|---|
| R1-22 | T | Odoo : un administrateur fixe la page d'arrivée de chaque utilisateur (champ « Home Action ») ; plusieurs utilisateurs ne trouvaient pas le champ selon leur version. | « I don't see a "Home Action" field » | https://www.odoo.com/forum/help-1/customize-opening-screen-for-all-users-218026 (attribution au fil précis non certaine ; forum de l'éditeur) |
| R1-23 | U | Odoo : demande de grouper et réordonner les icônes d'applications sur l'écran d'accueil (1 fil, auteur non relevé : anecdote). | « just like we can organize icons in the iphone » | https://github.com/odoo/odoo/issues/116979 |
| R1-24 | T | Salesforce Home : « Today's Tasks » (jusqu'à cinq tâches du jour), « Assistant » (pistes et affaires à traiter), « Top Deals », graphique de performance. | « See up to five tasks due today. » | https://trailhead.salesforce.com/content/learn/modules/lex_salesforce_basics/lex_salesforce_basics_getting_started (Trailhead = éditeur, à confirmer) |
| R1-25 | E | Salesforce : l'administrateur définit la page d'accueil par défaut, par application et par profil. | « Click Set Default Page and select a page. » | https://help.salesforce.com/s/articleView?id=xcloud.admin_home_lex_set_default.htm&language=en&type=5 |
| R1-26 | E | HubSpot : l'accueil couvre réunions, tâches, éléments récents ; la version bêta est une vue du jour dont on active les flux (« Customize Home »). | — | https://knowledge.hubspot.com/help-and-resources/use-your-home-page |
| R1-27 | T | HubSpot remplacerait l'accueil à widgets par un flux unique trié par importance. | « HubSpot replaced its widget-based Home with an impact-prioritized Feed. » | https://www.sidekickstrategies.com/hubspot-updates/hubspot-home-feed-daily-anchor-redesign |
| R1-28 | U | HubSpot : idée communautaire demandant une page d'accueil par défaut par rôle ou équipe (1 fil : anecdote) ; une réponse renvoie aux « Presets » (Pro/Enterprise). | — | https://community.hubspot.com/t5/HubSpot-Ideas/Allow-possibility-to-define-default-Hubspot-Home-page-by-role-or/idi-p/569487 |
| R1-29 | E | Zoho CRM : trois vues d'accueil ; par défaut liste de tâches, événements du jour et pipeline par étape ; l'admin partage une page par profil. | « Classic View, User's Home Page and Customized Home Page » | https://help.zoho.com/portal/en/kb/crm/customize-crm-account/customizing-home-tabs/articles/customize-home-tab (répartition entre les pages Zoho non certaine) |
| R1-30 | E | Pipedrive : chaque utilisateur choisit sa page d'arrivée (Deals ou Insights), réglage personnel. | « the window that opens first when you log in to your account » | https://support.pipedrive.com/en/article/pipedrive-settings |
| R1-31 | E | ServiceTitan mobile (technicien) : l'accueil montre l'intervention en cours, celles d'aujourd'hui, à venir, et un tableau d'indicateurs personnels. | — | https://help.servicetitan.com/how-to/overview-of-the-servicetitan-field-mobile-app-jobs-screen |
| R1-32 | E | Housecall Pro : trois rôles (Admin, Bureau, Technicien) ; le technicien n'a que l'application mobile. | « Field Tech users can only sign in through the Housecall Pro mobile app » | https://help.housecallpro.com/en/articles/1073431-team-member-roles-permissions |

## 1. Ce que disent les sources (indicatif, rien d'établi faute de page lue)

1. L'accueil suit le rôle ou les droits plutôt qu'une page unique (R1-01, R1-16, R1-20, R1-25, R1-29, R1-32).
2. Des chiffres ou actions cliquables mènent à la liste filtrée ; explicite chez Jobber seulement (R1-14).
3. Une liste « à faire » est présente chez Jobber, SAP, Salesforce, Zoho et HubSpot (R1-10, R1-17, R1-24, R1-26, R1-29).
4. Les « à faire » de Jobber suivent les étapes du flux commercial (demande, devis, chantier, facture) (R1-14, R1-18).
5. L'urgence est surlignée et remontée, ou la liste est triée par importance (R1-17, R1-27).
6. Deux niveaux de réglage reviennent : défaut posé par un administrateur ou key user, ajustement personnel (R1-04, R1-05, R1-11, R1-13, R1-25, R1-29).
7. Le choix de la page d'arrivée elle-même est parfois réglable (R1-22, R1-25, R1-30).
8. Le mobile technicien est centré sur la journée : intervention en cours, rendez-vous, carte, pointage (R1-19, R1-21, R1-31).
9. Le mobile n'est pas une simple réduction de l'ordinateur : éléments absents ou coupés (R1-02, R1-03).
10. Les plafonds existent : 10 cartes (SAP), 5 tâches du jour (Salesforce) (R1-12, R1-24).

## 2. Produits les mieux couverts : à garder / à éviter (provisoire)

**Business Central.** À garder : accueil par rôle modifiable par profil puis par personne (R1-04, R1-05) : répond à « chacun a un métier différent » sans repartir de zéro. À éviter : l'ajout d'un indicateur réservé au développeur (R1-08) ; des tuiles non affichées sur téléphone si elles dépassent (R1-03).

**SAP My Home.** À garder : sections masquables et réordonnables avec retour au défaut (R1-11, R1-13) : répond à « je veux mon ordre sans pouvoir tout casser » ; une section « à faire » qui agrège plusieurs sources (R1-10). À éviter : six sections et un catalogue à gérer (R1-09, R1-12), lourd pour moins de dix personnes (jugement de ma part, non sourcé).

**Jobber.** À garder : actions recommandées cliquables vers la liste filtrée (R1-14) : répond à « qu'est-ce que je fais maintenant » ; urgent en tête (R1-17) ; vue distincte pour le terrain (R1-20). À éviter : un seuil qui cache une action sous 5 éléments (R1-15) : un petit volume resterait invisible.

## 3. Contre-argument

- Pipedrive ouvre sur une liste de travail ou des analyses au choix, pas sur un accueil composé (R1-30).
- Odoo n'a, d'après les fils trouvés, qu'un écran d'icônes ou une page d'arrivée réglée à la main (R1-22, R1-23) ; non confirmé par la documentation.
- HubSpot abandonnerait les widgets pour un flux unique (R1-27, source tierce), contre le modèle « tuiles configurables ».

## 4. Zones minces

- Tout le détail élément par élément et clic par clic : exige la lecture des pages citées (domaines à autoriser).
- Version téléphone : SAP, HubSpot, Zoho, Pipedrive, Salesforce : rien d'établi (« Salesforce mobile home page cards » ; « SAP Fiori My Home mobile » ; help HubSpot « today view mobile »).
- Aucun contenu par rôle documenté pour Zoho, Pipedrive, SAP.
- Odoo : documentation officielle non trouvée (odoo.com/documentation : écran d'applications, app Dashboards).
- Dynamics 365 Sales / CE : non cherché (seul Business Central l'a été).
- Voix d'utilisateurs : hors mission ; les deux relevées sont des anecdotes.

## 5. Sources qui ont refusé (non atteintes : réseau de la session)

| adresse | message reçu |
|---|---|
| https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-designing-role-centers | `getaddrinfo ENOTFOUND learn.microsoft.com` |
| https://learn.microsoft.com/en-us/dynamics365/business-central/ui-personalization-user | idem |
| https://help.getjobber.com/hc/en-us/articles/360033835353 | `getaddrinfo ENOTFOUND help.getjobber.com` |
| https://www.sap.com/design-system/fiori-design-web/v1-145/discover/sap-products/sap-s4hana-only/s4hana-product-home-page-my-home | `getaddrinfo ENOTFOUND www.sap.com` |
| https://www.odoo.com/documentation/18.0/applications/essentials/activities.html | `getaddrinfo ENOTFOUND www.odoo.com` |

Ce ne sont pas des refus exprimés par les sites : l'hôte n'est pas résolu depuis la session.

## 6. Compte

- Recherches : 20 appels `WebSearch` / 25 (certains appels ont pu lancer plus d'une requête en interne).
- Pages lues : 0 (5 tentatives `WebFetch`, 5 échecs).
- Points : 32, dont E 23, U 2, T 7, P 0. Tous « extrait seul ».
- Langue des sources : anglais uniquement (aucune recherche en français ou en arabe).
