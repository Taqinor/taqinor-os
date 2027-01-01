# R1 — Écran d'arrivée des suites de gestion et CRM (axe : fonctions)

Tour 1 bis, pages lues le 01/01/2027.

Méthode : pages ouvertes avec `WebFetch`, qui les rend à travers un petit modèle. Les citations sont celles rendues entre guillemets (ou lues dans le texte complet pour les pages Microsoft). « non datée » = aucune date affichée dans ce que l'outil a rendu.

Études en profondeur : Business Central, Jobber, HubSpot. HubSpot remplace SAP « My Home », dont la documentation principale a refusé la lecture (voir section 5).

## Points lus (« page lue »)

Adresses : les préfixes sont donnés sous chaque titre.

### Business Central
MS = https://learn.microsoft.com/en-us/dynamics365/business-central ; DEV = MS/dev-itpro/developer

| id | type | affirmation | citation | adresse | date |
|---|---|---|---|---|---|
| R1-01 | E | L'écran d'arrivée est un « Role Center » propre au profil ; il peut contenir un bandeau de titres, des « cues » larges (montants), des cues chiffrés, des tuiles d'action et des graphiques. | « The role center is the user's entry point and home page for Dynamics 365. » | DEV/devenv-designing-role-centers | 09/11/2026 |
| R1-02 | E | C'est aussi l'entrée sur mobile ; le bandeau de titres et la bannière d'accueil n'existent que sur ordinateur. | « Headline and welcome-banner parts are available only in the desktop layout. » | même | 09/11/2026 |
| R1-03 | E | Piste corrigée. Dans la barre de l'application (tablette), les tuiles qui ne tiennent pas en hauteur ne sont pas affichées du tout ; sur téléphone, elles sont en une ou deux colonnes et on peut faire défiler. | « Other tiles aren't shown and aren't available. » | DEV/devenv-role-center-behaviors | 02/09/2026 |
| R1-33 | E | Sur téléphone, cinq parties au maximum ; les parties qui contiennent des cues sont fondues en une. | « On the phone, a maximum of five parts can be displayed. » | même | 02/09/2026 |
| R1-34 | E | Un cue (chiffre) peut ouvrir le détail des enregistrements, une autre page, ou lancer un traitement, selon sa configuration. | « You can configure a cue to drill down to records, open another page, or run code. » | DEV/devenv-cues-action-tiles | 09/11/2026 |
| R1-35 | E | Ordre conseillé par l'éditeur : titres, puis chiffres, puis le reste. | « placing Headlines first, followed by cues, and then the remaining parts. » | DEV/devenv-designing-role-centers | 09/11/2026 |
| R1-36 | E | L'éditeur demande de limiter les liens de second niveau et de placer les autres dans le menu. | « Limit the number of second-level items. Place extra links in the top-level navigation. » | même | 09/11/2026 |
| R1-04 | E | Chacun réorganise ou masque les éléments de son écran, pour lui seul (source officielle à la place du billet tiers de la piste). | « Personalization affects only your workspace. It doesn't change how others work. » | MS/ui-personalization-user | 17/06/2026 |
| R1-37 | E | Un retour à la disposition d'origine existe, pour tout ou par catégorie, et il est irréversible. | « Clearing personalization can't be undone. » | même | 17/06/2026 |
| R1-05 | E | L'administrateur modifie la page pour tout un profil (page « Profiles (Roles) »). | « Administrators can customize page layouts for a specific profile, based on business roles or departments » | MS/ui-personalization-manage | 10/11/2026 |
| R1-38 | E | L'utilisateur peut encore ajuster par-dessus, sauf si l'administrateur l'interdit pour le profil. | « Users can further personalize the customized layout unless personalization is disabled for their profile. » | même | 10/11/2026 |
| R1-06 | E | Sur un Role Center, les actions ne se suppriment pas, elles se masquent (page du « Designer », outil de bac à sable). | « You can't remove actions on a Role Center page; you can only hide them. » | DEV/devenv-inclient-designer | 07/05/2025 |
| R1-07 | E | L'administrateur fixe le rôle par défaut ; l'utilisateur peut en choisir un autre dans « My Settings » (source officielle à la place du billet tiers). | « Your administrator determines the default role. You can select another available role » | MS/ui-change-basic-settings | 10/11/2026 |
| R1-39 | E | L'accueil sert à voir l'activité (entreprise, service ou tâches propres) et à trouver le travail qui vous est attribué. | « It also helps you go to your daily tasks and find work that's assigned to you. » | même | 10/11/2026 |
| R1-08 | P | Piste précisée (page de services d'un consultant) : un Role Center entièrement nouveau, avec ses cues, demande un développeur. | « A completely new role center with its own cues and structure is an AL page object and needs a developer. » | https://businesscentralconsultant.com/services/role-centers/ | 09/10/2026 |

Billets tiers ouverts, concordants, non comptés : digmatix.com (29/07/2020), solvingdynamics365.com (Emil Björk, 01/05/2026), daxly.io (Stein Sæstad, 15/01/2025). La phrase de l'extrait attribuée à digmatix n'a pas été retrouvée.

### SAP « My Home »
https://learning.sap.com/courses/technical-implementation-and-operation-i-of-sap-s-4hana-and-sap-business-suite/personalizing-sap-fiori_decea017-0eda-41c1-bea9-c83627443035 (cours officiel, non daté)

| id | type | affirmation | citation |
|---|---|---|---|
| R1-09 | E | Piste corrigée : ce cours décrit quatre sections (To-Dos, Pages, Apps, Insights), et non six. La version du produit n'est pas indiquée. | « My Home consists of four sections: » |
| R1-11 | E | L'utilisateur peut réordonner ou masquer les sections dans les réglages de mise en page. | « the four sections can be rearranged or hidden » |
| R1-40 | E | La section Apps ne se règle pas dans « My Home Settings » : elle se gère directement sur l'écran. | « The only section missing in the My Home Settings is Apps » |

### Jobber (métier : interventions chez le client)
J = https://help.getjobber.com/hc/en-us/articles

| id | type | affirmation | citation | adresse | date |
|---|---|---|---|---|---|
| R1-43 | E | Deux écrans d'arrivée sur le web : « Home » pour l'administrateur, « Dashboard » pour les autres. | « Non-admin users have a different landing page on Jobber.com called dashboard » | https://help.getjobber.com/en/articles/home/ | 01/12/2026 |
| R1-14 | E | Piste corrigée : les « actions recommandées » sont sur le Dashboard (arrivée des non-administrateurs) ; elles renvoient à la liste ou à l'agenda correspondant (retards, non assignés, demandes, devis à modifier ou approuvés, chantiers à facturer, brouillons de factures). | « this recommended action will take you to the list view of the schedule » | J/360033835353-Dashboard | 01/12/2026 |
| R1-15 | E | Deux actions n'apparaissent qu'à partir de 5 éléments : chantiers à facturer, factures en brouillon. | « you need to have 5+ jobs in “Requires Invoicing” status. » | même | 01/12/2026 |
| R1-16 | E | Le contenu du Dashboard dépend des droits. | « What appears on the dashboard is determined by the user’s permissions. » | même | 01/12/2026 |
| R1-48 | E | La carte des affectations du jour est plafonnée. | « This card shows a maximum of 100 assignments. » | même | 01/12/2026 |
| R1-49 | E | Dans l'application, les éléments sans responsable n'apparaissent pas. | « The app only shows items that are assigned to a user, so unassigned items won’t appear on the app. » | même | 01/12/2026 |
| R1-17 | E | Application, administrateur : une liste « à faire » ; ce qui est urgent est surligné et remonté (la définition d'« urgent » n'a pas été rendue). | « When an item is considered urgent, it will be highlighted and moved to the top of the to do list. » | J/360051851173-Home-in-the-Jobber-App | 16/12/2026 |
| R1-18 | E | Piste élargie : la liste suit tout le flux (nouvelles demandes, évaluations faites, devis à modifier ou approuvés, chantiers à traiter ou à facturer, factures en attente ou en retard, réglages de paiement) ; toucher une ligne ouvre la liste filtrée sur ce statut. | « will open a list of your quotes in "approved" status » | même | 16/12/2026 |
| R1-19 | E | Les rendez-vous du jour s'affichent par visite ou par employé. | « Today's appointments can be displayed by visit or by employee. » | https://help.getjobber.com/en/articles/home/ | 01/12/2026 |
| R1-45 | E | Ils sont comptés par état (total, en retard, actifs, restants, terminés), « en retard » étant défini par l'heure de fin. | « An appointment is considered overdue when the end time of the appointment has passed, but it has yet to be completed. » | même | 01/12/2026 |
| R1-44 | E | Les rappels sont des cartes avec lien rapide, et la section disparaît quand elle est vide. | « This section only appears when there’s something to show, so you can focus on the tasks that matter most. » | même | 01/12/2026 |
| R1-46 | E | Le Home web de l'administrateur montre aussi des montants : créances, revenu prévu de la semaine, factures envoyées du mois, paiements. | « Total amount owed across all clients » | même | 01/12/2026 |
| R1-20 | E | Application, non-administrateur : « Up Next » (carte et rendez-vous du jour, limités par le droit d'agenda) ; messages seulement avec le droit de communication client. | « the appointments that show are limited by their “schedule” user permissions. » | J/360051851173-Home-in-the-Jobber-App | 16/12/2026 |
| R1-47 | E | La carte s'ouvre sur le premier rendez-vous du jour. | « The map will be focused on the first appointment of the day. » | même | 16/12/2026 |
| R1-21 | E | Un bouton de pointage est en haut de l'accueil de l'application. | « you’ll see a clock in button at the top of the home screen. » | J/7447924360855-Timers-and-Timesheets-in-the-Jobber-App | 22/12/2026 |

### HubSpot
H = https://knowledge.hubspot.com/help-and-resources/use-your-home-page (11/09/2026)

| id | type | affirmation | citation |
|---|---|---|---|
| R1-26 | E | Le nouvel accueil (version bêta) montre les éléments urgents, les réunions à venir, les tâches, l'activité récente ; l'utilisateur active les flux de sa « Daily brief » par des interrupteurs. | « click to turn on the toggles on for each feed you want on the homepage. » |
| R1-53 | E | Un panneau « Your day at a glance » (réunions, tâches, affaires, indicateurs, activités, campagnes, tickets) ; ses outils se réordonnent par glisser et se masquent. | « click and drag the tools to reorder how they appear in the _Your day at a glance_ right panel. » |
| R1-54 | E | L'ancien accueil (aussi marqué bêta) a des widgets réordonnables, dont « Needs attention » (erreurs de flux, comptes déconnectés). | « review urgent tasks within your account, such as workflow errors, disconnected social accounts, and more. » |

La page ne dit rien du mobile ni d'un défaut posé par un administrateur.

### Autres produits

| id | type | affirmation | citation | adresse | date |
|---|---|---|---|---|---|
| R1-24 | E | Salesforce Home : tâches du jour (cinq au plus), assistant (pistes et affaires à traiter), plus grosses affaires, graphique de performance. | « See up to five tasks due today. » | https://trailhead.salesforce.com/content/learn/modules/lex_salesforce_basics/lex_salesforce_basics_getting_started | non datée |
| R1-51 | E | Même écran : les cinq prochaines réunions du jour. | « See the next five meetings on your calendar today. » | même | non datée |
| R1-52 | E | Salesforce : la page d'accueil par défaut se pose pour toute l'organisation, par application, ou par couple application et profil. | « assign it to one or more app and profile combinations » | https://trailhead.salesforce.com/content/learn/modules/lightning_app_builder/lightning_app_builder_homepage | non datée |
| R1-29 | E | Zoho CRM : une vue « Classic » fixe (liste de tâches, événements du jour, pipeline par étape), une page personnelle (glisser, redimensionner) et des pages partagées par rôle ou profil. | « The Classic View lists 3 standard components: Tasks List View, Today's Events and Pipeline by Stage. » | https://help.zoho.com/portal/en/kb/crm/customize-crm-account/customizing-home-tabs/articles/customize-home-tab | non datée |
| R1-55 | E | Zoho rouvre la dernière vue choisie ; jusqu'à 10 pages d'accueil par utilisateur (cinq par rôle, cinq par profil). | « The last accessed home page will be set as default for the user. » | même | non datée |
| R1-30 | E | Pipedrive : la page d'arrivée après connexion est un réglage de préférences d'interface (les choix proposés n'ont pas été rendus : « Deals ou Insights » non confirmé). | « the window that opens first when you log in to your account » | https://support.pipedrive.com/en/article/pipedrive-settings | non datée |
| R1-31 | E | Piste corrigée : l'accueil mobile du technicien ServiceTitan montre le programme du jour et l'intervention en cours ; la page ne décrit aucun tableau d'indicateurs. | « When you open the Field Mobile App, the Home screen is what you see first. It shows today's schedule and your current job. » | https://help.servicetitan.com/how-to/overview-of-the-servicetitan-field-mobile-app-jobs-screen | 28/10/2026 |
| R1-56 | E | L'ordre est chronologique et se met à jour quand une intervention commence ou finit (paraphrase) ; un bouton ouvre les onglets Today, Upcoming, Previous, Paused. | « View all » | même | 28/10/2026 |
| R1-32 | E | Housecall Pro : le technicien n'a que l'application mobile. | « Field techs can only access their accounts via the Housecall Pro mobile app and do not have access to the web portal. » | https://help.housecallpro.com/en/articles/1073431-team-member-roles-permissions | 14/09/2026 |
| R1-57 | E | Le bureau n'accède au tableau de bord qu'avec le droit « Access reporting ». | « visit the primary Housecall Pro dashboard and view or create reports. » | même | 14/09/2026 |
| R1-58 | E | Option : le technicien ne voit que sa prochaine intervention. | « Ensures your employee can only see the next job they are assigned to » | même | 14/09/2026 |
| R1-59 | E | Odoo 18 : une horloge en haut à droite porte un compteur rouge des activités, classées par application en retard, du jour, futures. La page ne dit pas quel est le premier écran. | « the number of activities appear in a red bubble on the (clock) icon. » | https://www.odoo.com/documentation/18.0/applications/essentials/activities.html | non datée |
| R1-27 | T | Piste précisée (billet de cabinet, signé George B. Thomas « with Quinn, his AI writing sidekick ») : l'accueil HubSpot à widgets fixes devient un fil priorisé. Poids faible. | « The old layout used static widgets. The new one is a Feed. » | https://www.sidekickstrategies.com/hubspot-updates/hubspot-home-feed-daily-anchor-redesign | 24/07/2026, mis à jour 27/11/2026 |

### Voix d'utilisateurs

| id | type | problème derrière la demande | citation | pseudonyme, langue, fil, date |
|---|---|---|---|---|
| R1-22 | U | Après connexion, l'utilisateur tombe sur la messagerie au lieu de ses outils, et régler cela personne par personne est lourd. | « can I set the homepage for group of people? Doing so one by one may be a cumbersome operation. » | Son TRAN, anglais, https://www.odoo.com/forum/help-1/customize-opening-screen-for-all-users-218026, non daté |
| R1-50 | U | Le réglage documenté n'est pas trouvé dans la version 16. | « However, in V16 I don't see a "Home Action" field. » | Gina Sonnier, anglais, même fil, non daté |
| R1-23 | U | Impossible d'ordonner ses applications pour soi ; l'ordre est le même pour tous (un employé d'Odoo répond que ce serait disponible en version 17 ; ticket fermé, « Wishlist »). | « But this is a system/global solution, eg, all users get the same "odoo desktop". » | monicampinheiro, anglais, https://github.com/odoo/odoo/issues/116979, 30/03/2023 |

Décompte : « arrivée réglable pour un groupe » : 2 auteurs, 1 fil ; « ordre des icônes par personne » : 1 auteur, 1 fil. Les deux sont des **anecdotes**.

## Pistes non lues (« extrait seul », ne fondent rien)

| id | affirmation de la piste | adresse | raison |
|---|---|---|---|
| R1-10 | SAP : To-Dos n'apparaît que si My Inbox, Task Center ou My Situations est attribuée. | pages « My Home » de www.sap.com/design-system | 403 |
| R1-12 | SAP : tuiles ajoutées depuis un catalogue, cartes plafonnées à 10. | help.sap.com/docs/SAP_S4HANA_CLOUD/…/8a60279e8d2041b5ad8d3455fab0f3ef.html | page vide (titre seul) |
| R1-13 | SAP : des « key users » posent des défauts réversibles. | community.sap.com (ba-p/13565769) | 403 |
| R1-25 | Salesforce Help : « Set Default Page » (le fond est couvert par R1-52). | help.salesforce.com/s/articleView?id=xcloud.admin_home_lex_set_default.htm | page vide (erreur de script) |
| R1-28 | HubSpot : idée communautaire demandant un accueil par défaut par rôle. | community.hubspot.com (idi-p/569487) | 403 |

## 1. Ce que disent les sources

1. L'écran d'arrivée varie selon le rôle ou les droits (R1-01, R1-07, R1-16, R1-43, R1-20, R1-32, R1-52, R1-29).
2. Deux niveaux de réglage : un défaut posé par un administrateur, un ajustement personnel par-dessus (R1-05, R1-38, R1-04, R1-07, R1-29). Microsoft permet de bloquer le second (R1-38).
3. Le personnel reste réversible ou masquable plutôt que destructif (R1-06, R1-11, R1-37) ; chez Microsoft la remise à zéro, elle, est définitive (R1-37).
4. Une liste ou des compteurs mènent au détail filtré : explicite chez Jobber (R1-14, R1-18), configurable chez Business Central (R1-34).
5. Chez Jobber, la liste « à faire » suit les étapes du flux commercial et remonte l'urgent (R1-17, R1-18).
6. Les tâches du jour ou en retard sont un bloc courant (R1-24, R1-26, R1-29, R1-45, R1-59).
7. Des éléments vides ou petits sont cachés : rappels vides (R1-44), actions sous 5 éléments (R1-15).
8. Des plafonds existent : 5 tâches et 5 réunions (R1-24, R1-51), 5 parties sur téléphone (R1-33), 100 affectations (R1-48).
9. L'accueil du technicien est centré sur la journée : intervention en cours, rendez-vous du jour, carte, pointage (R1-31, R1-20, R1-47, R1-21, R1-58).
10. Le téléphone n'est pas une réduction fidèle de l'ordinateur : éléments absents ou non affichés (R1-02, R1-03, R1-33).
11. Certains produits laissent choisir la page ou la vue d'arrivée (R1-30, R1-55).
12. L'administrateur et le reste de l'équipe n'ont pas le même besoin : Jobber ajoute pour l'administrateur des montants et des rappels (R1-46, R1-44), Housecall Pro réserve le tableau de bord à un droit (R1-57).

## 2. Les trois produits en profondeur : à garder / à éviter

Les « à garder / à éviter » sont mon interprétation des points cités.

**Business Central**
- À garder : défaut par profil puis ajustement personnel (R1-05, R1-38, R1-04) ; problème résolu : chacun a un métier différent sans repartir de zéro. Chiffre qui ouvre le détail (R1-34) : voir et agir au même endroit. Ordre titres, chiffres, reste (R1-35) : lire l'essentiel d'abord.
- À éviter : des tuiles qui disparaissent sans moyen de les atteindre faute de hauteur (R1-03) ; une structure nouvelle réservée au développeur (R1-08, source de poids faible) ; une remise à zéro sans retour (R1-37).

**Jobber**
- À garder : une ligne « à faire » par étape du flux, qui ouvre la liste filtrée (R1-18) : « qu'est-ce qui attend de moi ? ». Urgent en tête (R1-17). Section vide masquée (R1-44). Vue terrain distincte (R1-20). État du jour avec « en retard » défini (R1-45).
- À éviter : le seuil de 5 qui rend invisible une facturation en attente (R1-15), gênant à petit volume ; deux écrans différents selon administrateur ou non et selon web ou application (R1-43, R1-20), qui compliquent l'explication à une petite équipe ; les éléments sans responsable invisibles dans l'application (R1-49).

**HubSpot**
- À garder : un résumé de la journée dans un panneau séparé de la liste d'actions (R1-53) ; flux que l'on active ou coupe (R1-26) : moins de bruit.
- À éviter : beaucoup de réglages répartis en trois onglets (R1-26, R1-53) ; une refonte en bêta qui coexiste avec l'ancien écran (R1-26, R1-54), donc un comportement encore instable.

## 3. Contre-argument

- Contre « l'accueil est un tableau composé » : Pipedrive traite l'arrivée comme le choix d'une page de travail (R1-30) ; ServiceTitan réduit l'accueil du technicien au programme du jour (R1-31).
- Contre « les tuiles configurables » : HubSpot irait vers un fil priorisé (R1-27, source faible) ; la page officielle montre des flux à activer et un panneau latéral (R1-26, R1-53), ce qui ne confirme qu'en partie.
- Contre « la personnalisation est un plus » : aucune source lue ne mesure son usage réel. Aucune recherche dédiée faite.

## 4. Zones minces ou contradictoires

- SAP : tuiles, cartes, plafond, contenu des To-Dos, rôle des key users non établis. Source : pages « My Home » de www.sap.com ou help.sap.com, à lire par un humain.
- SAP : « quatre sections » (cours, R1-09) contre « six » (extrait du tour 1) : écart de version probable, non établi.
- Version téléphone : rien de lu pour SAP, HubSpot, Zoho, Pipedrive, Salesforce (quatre adresses Zoho mobile en 404). Source : aides mobiles de chaque éditeur.
- Odoo : le premier écran par défaut (grille d'applications ?) n'est pas établi par une page officielle lue. Source : documentation « Getting started » ou un essai sur une base neuve.
- Aucune étude d'usage ni mesure d'efficacité : ces pages décrivent des fonctions, pas leur utilité.
- Voix d'utilisateurs : deux anecdotes Odoo seulement ; aucune en français ni en arabe.
- Dynamics 365 Sales / CE : non cherché.

## 5. Sources qui ont refusé ou sont illisibles

| adresse | message reçu |
|---|---|
| https://www.sap.com/design-system/fiori-design-web/v1-151/discover/sap-products/sap-s4hana-only/s4hana-product-home-page-my-home | HTTP 403 Forbidden |
| https://www.sap.com/design-system/fiori-design-web/v1-145/discover/sap-products/sap-s4hana-only/s4hana-product-home-page-my-home | HTTP 403 Forbidden |
| https://www.sap.com/india/products/financial-management/s4hana-cloud-public-edition-smart-personalization-of-my-home-for-insights-cards.html | HTTP 403 Forbidden (troisième adresse de cet hôte, une de trop par rapport à la règle ; lancée dans le même lot) |
| https://community.sap.com/t5/technology-blog-posts-by-sap/my-home-in-sap-s-4hana-cloud-your-business-insights-at-a-glance/ba-p/13565769 | HTTP 403 Forbidden |
| https://community.sap.com/t5/technology-blog-posts-by-sap/my-home-in-sap-s-4hana-a-deep-dive-as-of-2408/ba-p/13944661 | HTTP 403 Forbidden |
| https://community.hubspot.com/t5/HubSpot-Ideas/Allow-possibility-to-define-default-Hubspot-Home-page-by-role-or/idi-p/569487 | HTTP 403 Forbidden |
| https://help.sap.com/docs/SAP_S4HANA_CLOUD/4fc8d03390c342da8a60f8ee387bca1a/8a60279e8d2041b5ad8d3455fab0f3ef.html | page vide (titre « SAP Help Portal » seul) |
| https://help.salesforce.com/s/articleView?id=xcloud.admin_home_lex_set_default.htm&language=en&type=5 | page vide (« Sorry to interrupt », « CSS Error ») |
| https://experience.sap.com/fiori-design-web/?p=276354 | 301 vers www.sap.com (hôte déjà refusé, non suivi) |

Adresses introuvables (404, pas des refus) : une page Microsoft sur les indicateurs colorés, une page HubSpot « daily brief » (adresse essayée sans qu'une recherche l'ait donnée : à ne pas refaire), trois adresses Zoho mobile.

## 5 bis. Textes adressés aux agents

Aucun relevé dans les pages lues.

## 6. Compte

- Recherches `WebSearch` : 5 / 8.
- Pages lues : 27 adresses distinctes, dont 3 billets tiers de corroboration non comptés en points.
- Points lus : 52, dont E 47, U 3, T 1, P 1.
- Pistes restées non lues : 5 (R1-10, R1-12, R1-13, R1-25, R1-28).
- Langue des sources : anglais uniquement.
