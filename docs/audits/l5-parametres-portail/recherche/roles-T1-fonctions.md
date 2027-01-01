# Rôles et connexion — lane `R-fonctions`, tour 1 (préfixe T1F-)

Question : comment les meilleurs logiciels de gestion pour petites équipes présentent les rôles, les droits,
l'invitation, la connexion, le double facteur, les sessions et la récupération de compte.

Étudiés en profondeur (4), et pourquoi : **Odoo** (ERP généraliste à rôles par application, le plus proche d'un
ERP à modules), **Jobber** (métier terrain, très petites équipes, préréglages), **Zoho Books**
(comptabilité/facturation, rôles standard et sur mesure, restriction par enregistrement), **ServiceM8**
(métier terrain, rôles nommés décrits en clair ; étude plus courte, peu de pages lisibles).
Survolés : Housecall Pro, ServiceTitan, Slack, GitHub, Axonaut, Dolibarr.

## Sources ouvertes

| n° | URL | date | langue | type |
|---|---|---|---|---|
| 1 | https://www.odoo.com/documentation/18.0/applications/general/users/access_rights.html | non datée (v18) | en | doc produit |
| 2 | https://www.odoo.com/documentation/18.0/applications/general/users.html | non datée (v18) | en | doc produit |
| 3 | https://www.odoo.com/documentation/18.0/applications/general/users/2fa.html | non datée (v18) | en | doc produit |
| 4 | https://www.odoo.com/documentation/19.0/applications/general/users/access_rights.html | non datée (v19) | en | doc produit |
| 5 | https://www.odoo.com/documentation/19.0/applications/general/users.html | non datée (v19) | en | doc produit |
| 6 | https://www.odoo.com/documentation/19.0/applications/general/users/2fa.html | non datée (v19) | en | doc produit |
| 7 | https://help.getjobber.com/hc/en-us/articles/115009568687 | 09/12/2026 | en | doc produit |
| 8 | https://help.getjobber.com/hc/en-us/articles/115009568647 | 10/12/2026 | en | doc produit |
| 9 | https://help.getjobber.com/hc/en-us/articles/115009378607-Security-Passwords | 04/12/2026 | en | doc produit |
| 10 | https://help.getjobber.com/hc/en-us/articles/1500001226241-Two-Step-Verification | 04/12/2026 | en | doc produit |
| 11 | https://help.getjobber.com/hc/en-us/articles/4402653046679-How-to-Update-your-Jobber-Account-for-a-New-Owner | 04/12/2026 | en | doc produit |
| 12 | https://help.getjobber.com/hc/en-us/articles/7296979846679 | 01/12/2026 | en | doc produit |
| 13 | https://help.getjobber.com/hc/en-us/articles/6025819267991 | 01/12/2026 | en | doc produit |
| 14 | https://www.zoho.com/books/help/settings/users.html | non datée | en | doc produit |
| 15 | https://www.zoho.com/us/books/kb/users-and-roles/custom-role.md | non datée | en | doc produit |
| 16 | https://www.zoho.com/in/invoice/help/settings/multi-factor-authentication.md | non datée | en | doc produit |
| 17 | https://support.servicem8.com/help-center/advanced-setup/advanced-setup/security-roles-overview.md | non datée (captures de 2023 à 2025) | en | doc produit |
| 18 | https://support.servicem8.com/help-center/topics/staff-and-security.md | non datée | en | doc produit (index seul) |
| 19 | https://blog.servicem8.com/2019/05/new-two-step-authentication/ | 12/05/2019 | en | blog éditeur |
| 20 | https://help.housecallpro.com/en/articles/1073431-employee-roles-permissions-explained | 14/09/2026 | en | doc produit |
| 21 | https://help.housecallpro.com/en/articles/8536911-protect-your-account-with-two-factor-authentication | 16/07/2026 | en | doc produit |
| 22 | https://help.servicetitan.com/docs/enforce-multi-factor-authentication-mfa-employees-sensitive-permissions | 16/10/2026 | en | doc produit |
| 23 | https://slack.com/intl/en-gb/help/articles/360041717053-Sign-members-out-of-Slack | non datée | en | doc produit |
| 24 | https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/viewing-and-managing-your-sessions | non datée | en | doc produit |
| 25 | https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/sudo-mode | non datée | en | doc produit |
| 26 | https://docs.github.com/en/authentication/securing-your-account-with-two-factor-authentication-2fa/recovering-your-account-if-you-lose-your-2fa-credentials | non datée | en | doc produit |
| 27 | https://axonaut.com/guide-demarrage | non datée | fr | guide éditeur |
| 28 | https://wiki.dolibarr.org/index.php/Module_Users | modifiée le 04/07/2023 | en | doc produit (wiki) |
| 29 | https://www.dolibarr.org/forum/t/all-employees-see-salaries-of-everybody-help/19313 | juillet 2020 | en | forum |
| 30 | https://www.odoo.com/forum/help-1/access-rights-260143 | non relevée | en | forum |
| 31 | https://www.odoo.com/forum/help-1/why-sales-team-members-cant-see-each-others-leads-quoations-18383 | non relevée | en | forum |
| 32 | https://www.tenfold-security.com/?p=34665 | non relevée | en | blog éditeur (vend un outil de droits) |
| 33 | https://community.wrike.com/discussion/1554/user-individualized-custom-access | non relevée | en | forum éditeur |

## Sources refusées

| URL | ce qui est revenu |
|---|---|
| https://help.zoho.com/portal/en/kb/accounts/manage-your-zoho-account/articles/sessions-zohoaccounts | page vide (1 octet) |
| https://central.xero.com/s/article/User-roles-in-Xero | page vide (1 octet) |
| https://community.getjobber.com/discussions/team-management/how-can-teams-manage-user-permissions-and-admin-access-in-jobber/7631 | HTTP 403 |
| https://help.pennylane.com/fr/collections/3597540-utilisateurs | HTTP 404 |
| https://knowledge.workspace.google.com/admin/security/avoid-account-lockouts | HTTP 404 |
| https://www.odoo.com/documentation/19.0/applications/general/users/user_portals/portal.html | HTTP 404 |
| https://www.odoo.com/documentation/19.0/applications/general/users/session_timeouts.html | HTTP 404 |
| https://help.getjobber.com/hc/en-us/articles/115009533128 | HTTP 404 |
| https://help.housecallpro.com/en/articles/1073535-what-do-office-staff-employee-permissions-mean | HTTP 404 |
| https://quickbooks.intuit.com/learn-support/en-us/manage-users/add-and-manage-custom-roles-in-quickbooks-online-advanced/00/186731 | pas de réponse (code 000) |

Ouvertes mais inexploitables (menu seul ou contenu absent) : support.google.com/a/answer/33382, support.google.com/a/answer/9176657,
support.atlassian.com (politiques d'authentification), support.servicem8.com (création des accès du personnel),
odoo.com/forum/help-1/access-rights-too-complicated-158930 (renvoie un fil sans rapport).

## Points de donnée

| n° | axe | produit ou source | ce qui est dit | rôle | URL | date | lu |
|---|---|---|---|---|---|---|---|
| T1F-1 | F | Odoo 19 | Quatre rôles (Administrator, User, Portal, Public) ; les droits détaillés viennent de groupes. « Roles provide a predefined set of permissions, while groups define the specific access rights granted to users. » | éditeur | source 4 | v19 | page lue |
| T1F-2 | F | Odoo 19 | Par application, un menu déroulant de niveau : « Blank/None, User: Own Documents, User: All Documents, or Administrator. » | éditeur | source 4 | v19 | page lue |
| T1F-3 | S | Odoo 19 | Le réglage fin exige un mode développeur : « To manage specific permissions, developer mode must be enabled. » | éditeur | source 4 | v19 | page lue |
| T1F-4 | S | Odoo 18/19 | L'éditeur avertit qu'on peut se retrouver sans aucun administrateur capable de changer les droits (« impotent admin ») et conseille de contacter un analyste ou le support avant de modifier. | éditeur | sources 1, 4 | v18, v19 | page lue |
| T1F-5 | F | Odoo | L'onglet des groupes montre les membres et l'héritage : « users added to this group are automatically added to the groups listed on this tab » ; les « Record Rules » sont une seconde couche. | éditeur | source 1 | v18 | page lue |
| T1F-6 | F | Odoo | Invitation par courriel : « The user must click on the link included in the email to accept the invitation, and to create a database login. » Avant acceptation, le bouton de réinitialisation est remplacé par « Re-send Invitation Email ». | éditeur | sources 2, 5 | v18, v19 | page lue |
| T1F-7 | F | Odoo | L'utilisateur voit ses appareils connectés (point vert pour ceux en ligne) et peut en déconnecter un après avoir retapé son mot de passe. « The device disappears from the Security tab and can no longer be used to log into the database. » | éditeur | sources 2, 5 | v18, v19 | page lue |
| T1F-8 | S | Odoo | 2FA par application d'authentification, activable par chacun et imposable (« Employees only » ou tous). En cas de perte : « an administrator must deactivate 2FA on the account before the user can log in. » La page ne parle pas de codes de secours. | éditeur | sources 3, 6 | v18, v19 | page lue |
| T1F-9 | S | Odoo | Mot de passe minimal de 8 caractères par défaut (en v19, via le module Password Policy) ; l'administrateur peut envoyer un lien de réinitialisation ou fixer lui-même un mot de passe. | éditeur | sources 2, 5 | v18, v19 | page lue |
| T1F-10 | F | Odoo | Les comptes se désactivent par archivage (« deactivate (i.e. archive) a user »). | éditeur | sources 2, 5 | v18, v19 | page lue |
| T1F-11 | F | Jobber | Quatre préréglages par métier (Field crew, Senior field crew, Crew lead, Manager), chacun décrit par ce qu'il peut et ne peut pas, plus une case « administrateur ». Chacun « Includes everything » le précédent. | éditeur | source 7 | 09/12/2026 | page lue |
| T1F-12 | F | Jobber | Les droits se règlent par personne, sans rôle à créer : « When their permissions no longer match a preset, the permission level switches to Custom on its own. » | éditeur | source 7 | 09/12/2026 | page lue |
| T1F-13 | B/F | Jobber | Si l'éditeur change un préréglage, les droits existants ne bougent pas et la fiche affiche « Custom » ; « Their actual permissions haven't changed. » | éditeur | source 7 | 09/12/2026 | page lue |
| T1F-14 | F | Jobber | Dépendances entre droits appliquées par l'écran : activer « Payments » active les droits requis ; retirer l'un d'eux retire « Payments ». | éditeur | source 7 | 09/12/2026 | page lue |
| T1F-15 | S | Jobber | La doc ajoute une table « quels droits pour faire telle action » (ex. facturer = jobs + factures + voir les prix), signe que les combinaisons ne se devinent pas (interprétation de ma part). | éditeur | source 7 | 09/12/2026 | page lue |
| T1F-16 | F | Jobber | Un nouvel invité démarre au plus bas : « New team members start with the Field crew permission level, the most limited preset. » | éditeur | source 8 | 10/12/2026 | page lue |
| T1F-17 | F | Jobber | Invitation par courriel et SMS ; l'invité clique « Accept the Invitation » puis crée son mot de passe. Un courriel = un seul compte Jobber. | éditeur | source 8 | 10/12/2026 | page lue |
| T1F-18 | F | Jobber | Retirer l'accès (libérer le siège) est distinct de supprimer : l'historique garde le nom, mais le travail non terminé est désassigné (« reassign that work before you unassign their seat »). La suppression efface aussi les feuilles de temps. | éditeur | source 8 | 10/12/2026 | page lue |
| T1F-19 | S | Jobber | L'administrateur envoie un lien de réinitialisation depuis la fiche de la personne, sans connaître le mot de passe. | éditeur | source 9 | 04/12/2026 | page lue |
| T1F-20 | S | Jobber | Après plusieurs échecs : verrou temporaire et courriel contenant un lien de déverrouillage ; un mot de passe apparu dans une fuite bloque la connexion jusqu'à changement. | éditeur | source 9 | 04/12/2026 | page lue |
| T1F-21 | S | Jobber | Double facteur par SMS, sur appareil inconnu ou action sensible ; « only account owners can set it up » ; changer le numéro sans accès à l'ancien passe par le support (jusqu'à 3 jours ouvrés). | éditeur | source 10 | 04/12/2026 | page lue |
| T1F-22 | S | Jobber | Recommande un accès par personne, pour les droits et pour la trace : « It is also easier to tell who did what in the account. » | éditeur | source 9 | 04/12/2026 | page lue |
| T1F-23 | F | Jobber | Un seul propriétaire de compte ; seul lui peut transférer la propriété, à un administrateur qui doit accepter par courriel. | éditeur | source 11 | 04/12/2026 | page lue |
| T1F-24 | F | Zoho Books | Rôles standard Admin, Staff, Timesheet Staff, Staff (clients assignés) : « The default roles in Zoho Books cannot be edited or deleted. » Des rôles sur mesure s'ajoutent, avec description et niveau par module. | éditeur | source 14 | non datée | page lue |
| T1F-25 | S | Zoho Books | Un « Super Admin » unique, attribué au créateur, transférable à un autre admin avant son départ. Les admins ne peuvent pas changer la restriction d'accès de leur propre rôle. « Admins cannot edit the segmented access control of their own role. » | éditeur | source 14 | non datée | page lue |
| T1F-26 | F | Zoho Books | La restriction par enregistrement (lieu, étiquette, compte bancaire) se définit sur le rôle et la valeur sur l'utilisateur : un rôle « commercial » sert plusieurs personnes aux périmètres différents. | éditeur | source 14 | non datée | page lue |
| T1F-27 | F | Zoho Books | Invitation par courriel avec choix du rôle ; « Mark as Inactive » (réversible) distinct de « Delete ». | éditeur | source 14 | non datée | page lue |
| T1F-28 | F | Zoho Books | La création de rôles sur mesure n'est proposée que sur les formules Professional et au-dessus. | éditeur | source 15 | non datée | page lue |
| T1F-29 | S | Zoho (compte) | Le double facteur se règle au niveau du compte Zoho : clé d'accès, application, clé physique, codes de secours à usage unique ; navigateur de confiance « 180 days » par défaut ; l'admin peut l'imposer. | éditeur | source 16 | non datée | page lue |
| T1F-30 | F | ServiceM8 | Rôles nommés décrits en clair par listes « peut / ne peut pas » : Business Owner, Finance, Staff et variantes sans tarifs, Contractor, Strict Contractor. Un par membre, choisi dans un menu « Security Role ». | éditeur | source 17 | non datée | page lue |
| T1F-31 | S | ServiceM8 | Les variantes multiplient les rôles voisins (Staff, Staff sans création d'articles, sans prix, sans prix ni pièces jointes ; ce dernier « not available in new accounts »). | éditeur | source 17 | non datée | page lue |
| T1F-32 | S | ServiceM8 | 2FA par SMS « for all staff in your ServiceM8 account, or only the Account Owner » ; redemandé à chaque connexion, et aussi pour les exports et la gestion des comptes. | éditeur | source 19 | 12/05/2019 | page lue |
| T1F-33 | F | Housecall Pro | Trois types (Admin/Owner, Office Staff, Field Tech) puis cases à cocher par personne. « We recommend limiting this permission to only the owner(s) or main Admin. » | éditeur | source 20 | 14/09/2026 | page lue |
| T1F-34 | S | Housecall Pro | Contournement documenté : un technicien qui doit voir le planning de l'équipe est créé en « Office staff » sans droits, ce qui lui donne aussi « see and edit all jobs and pricing on invoices/estimates ». | éditeur | source 20 | 14/09/2026 | page lue |
| T1F-35 | S | Housecall Pro | 2FA par SMS activé par un interrupteur dans l'écran équipe ; demandé à chaque connexion ; un technicien bloqué s'adresse à un admin de son entreprise. | éditeur | source 21 | 16/07/2026 | page lue |
| T1F-36 | S | ServiceTitan | 25 droits « high risk » (dont gérer les comptes, exporter, données financières) imposent automatiquement le MFA. « Administrators can't disable MFA while the employee retains that permission. » L'écran MFA a une colonne « Privileged ». | éditeur | source 22 | 16/10/2026 | page lue |
| T1F-37 | F | Slack | La déconnexion à distance d'un membre (appareil perdu ou volé) par un administrateur est « Available on Enterprise subscriptions » sur cette page. | éditeur | source 23 | non datée | page lue |
| T1F-38 | F | GitHub | Page « Sessions » : sessions web et appareils mobiles, bouton « Revoke » par ligne. | éditeur | source 24 | non datée | page lue |
| T1F-39 | S | GitHub | Les actions à fort impact redemandent l'identité même connecté (dont changer les rôles d'équipe), puis « two-hour session timeout period before prompting you for authentication again ». | éditeur | source 25 | non datée | page lue |
| T1F-40 | S | GitHub | Récupération par codes de secours, clé d'accès, numéro de repli ; sans aucun, « you have permanently lost access to your account ». | éditeur | source 26 | non datée | page lue |
| T1F-41 | F | Axonaut | Droits par menu métier cochés à l'ajout (Commercial, RH, Projets, Dépenses…), un « Administrateur » qui a tout, un Directeur commercial ; invitation avec « mot de passe temporaire » ; tableau récapitulatif dans le guide. | éditeur | source 27 | non datée | page lue |
| T1F-42 | F | Dolibarr | Droits posés sur l'utilisateur et sur des groupes, qui se cumulent : « a user owns permission of himself and all permissions of groups the user is part of. » | éditeur (wiki) | source 28 | 04/07/2023 | page lue |
| T1F-43 | S | Dolibarr | Un utilisateur constate que tous voient les salaires de tous ; donner « lire les paiements de salaires » montre ceux des autres. « if i uncheck it, the user see neither his salaries not the ones of other users » | employé ou admin, non dit | source 29 | 07/2020 | page lue |
| T1F-44 | S | Odoo (forum) | Problème : trois personnes, même application, droits différents (tout sauf supprimer ; lecture seule). La réponse proposée passe par groupes, listes de contrôle d'accès et règles d'enregistrement. « I need to give all of them access rights for \" but\" every user has different access » | non dit | source 30 | non relevée | page lue |
| T1F-45 | S | Odoo (forum) | Des membres d'une équipe ayant tous les droits « manager » ne voient pas les devis les uns des autres ; seul « admin » les voit. La personne reçoit « Access Denied » sans savoir pourquoi ; la réponse suggère des modules ajoutés ou le multi-société. | intégrateur ou client, non dit | source 31 | non relevée | page lue |

## Ce qui revient le plus

Les pages d'éditeur sont une offre, pas un avis d'utilisateur : les comptes ci-dessous sont des produits distincts.

1. **Peu de rôles prêts à l'emploi, nommés par métier, puis un ajustement** : Jobber, ServiceM8, Housecall Pro,
   Zoho Books, Odoo, Axonaut (6 produits ; en, fr ; 2026 pour les pages datées). Deux formes d'ajustement :
   par personne (Jobber, Housecall, Odoo, Dolibarr) ou par nouveau rôle (Zoho).
2. **Invitation par lien ou courriel, la personne choisit son mot de passe ; réinitialisation déclenchée par
   l'admin** : Odoo, Jobber, Zoho (3 produits ; Axonaut envoie au contraire un mot de passe temporaire).
3. **Désactiver plutôt que supprimer** : Odoo, Jobber, Zoho (3 produits).
4. **Un administrateur protégé, unique ou limité** : Jobber (propriétaire unique, transfert accepté), Zoho
   (Super Admin unique), Housecall (conseil de limiter), Odoo (avertissement « impotent admin ») (4 produits).
5. **Double facteur : très inégal.** Imposable à tous (Odoo, Zoho, ServiceM8), par personne (Housecall), lié aux
   droits sensibles (ServiceTitan), réservé au propriétaire (Jobber). SMS chez Jobber, ServiceM8, Housecall ;
   application ou clé d'accès chez Odoo, Zoho, GitHub (7 produits).
6. **Liste des appareils connectés avec révocation** : Odoo, GitHub (2 produits) ; Slack l'offre à l'admin en
   offre Enterprise. Non trouvée dans les pages Jobber, Housecall, ServiceM8, Zoho Books lues.
7. **Savoir pourquoi un droit manque ou déborde** (côté utilisateurs) : sources 29, 30, 31 (3 fils, 2 produits,
   anglais) — tout juste au seuil, à renforcer par une lane forums.

## À garder / à éviter

### Odoo
À garder
- Niveau par module dans un seul menu déroulant (rien / mes documents / tous / administrateur) : répond à
  « que voit cette personne ? » ; adapté à moins de dix personnes.
- Liste « mes appareils » avec déconnexion après mot de passe (téléphone perdu) ; adapté.
- 2FA imposable par un seul réglage (salariés seuls ou tous) ; adapté.
- Renvoyer l'invitation tant qu'elle n'est pas acceptée (comptes jamais connectés) ; adapté.

À éviter
- Réglages fins derrière un « mode développeur », couches groupes + listes d'accès + règles : personne dans une
  petite équipe ne peut expliquer un refus (T1F-3, 44, 45).
- Pouvoir se retrouver sans administrateur (T1F-4).
- Récupération du 2FA seulement par un administrateur : impasse si c'est lui qui perd son téléphone.

### Jobber
À garder
- Préréglages décrits par « peut / ne peut pas » et nouvel invité au niveau le plus bas ; adapté.
- Mention « personnalisé » dès qu'une personne s'écarte du préréglage : évite de créer un rôle par cas ; adapté.
- Dépendances appliquées par l'écran (T1F-14) : évite des combinaisons qui ne marchent pas ; adapté.
- Retirer l'accès sans effacer l'historique, avec avertissement sur le travail à réaffecter ; adapté.

À éviter
- Une quinzaine de sections à plusieurs niveaux chacune, au point qu'il faut une table « quels droits pour
  quelle action » : trop pour moins de dix personnes si tout est exposé d'emblée.
- 2FA réservé au propriétaire, par SMS : les autres comptes restent au seul mot de passe.

### Zoho Books
À garder
- Rôles standard non modifiables : un point de retour sûr ; adapté.
- Personne ne restreint ou n'élargit le périmètre de son propre rôle ; adapté.
- Périmètre (quelles données) posé sur la personne, capacité (quelles actions) sur le rôle : évite de
  dupliquer un rôle par commercial ou par agence ; adapté si l'ERP a un tel besoin.
- Codes de secours et navigateur de confiance (180 jours) : 2FA supportable au quotidien ; adapté.

À éviter
- Réglages de sécurité dispersés entre le produit et le compte Zoho.
- Rôles sur mesure réservés aux formules hautes (sans objet pour un ERP maison).

### ServiceM8
À garder
- Une page unique qui décrit chaque rôle en listes lisibles, « no access to » compris ; très adapté.
- 2FA redemandé pour les exports et la modification des comptes ; adapté.

À éviter
- Rôles presque identiques qui ne diffèrent que d'une case (T1F-31) : c'est le mécanisme qui mène à des dizaines
  de rôles.
- SMS à chaque connexion pour des gens qui se connectent toute la journée (source 2019, à revérifier).

## Contre-argument

- Contre « peu de rôles fixes » : un utilisateur de Wrike (six rôles fixes) signale qu'une personne qui a besoin
  d'une seule fonction reçoit un rôle trop large : « a user needs access to a single feature but must be granted
  a broader role » (source 33, un seul auteur : anecdote). Le contournement documenté par Housecall (T1F-34) va
  dans le même sens.
- Contre « un rôle par cas » : un éditeur d'outil de droits (intéressé) écrit que la faute fréquente est de
  « creating bespoke roles for every unique combination of privileges » et que « when the number of roles
  continues to grow even as staff sizes stay the same, you have a problem » (source 32).
- Contre « l'identité par personne avec 2FA partout » : aucune source lue ne le conteste. Requête essayée
  pour un argument en faveur des droits par personne : « small business software permissions per user instead of
  roles "role explosion" small team argument » ; rien de spécifique aux très petites équipes n'a été lu.

## Zones minces

- Sessions : pas de page lue pour Zoho (vide), Jobber (une recherche, rien trouvé), Housecall, ServiceM8. Durée
  de session et déconnexion par l'administrateur : à chercher au tour suivant (Odoo « session timeouts »,
  Google Workspace, Microsoft 365).
- Expiration du lien d'invitation : aucune page lue ne donne de durée.
- Journal « qui a changé quel droit » et vue « que peut faire X » / « qui peut faire Y » : non établis ici.
- Pennylane, Xero, QuickBooks, Google, Atlassian : non lus (refus ou menu seul).
- Outils français et marocains : seul Axonaut lu ; rien en arabe. Sellsy : résumé seulement.
- ServiceM8 : les pages 2FA et personnel renvoient des composants sans texte ; le 2FA repose sur un billet de 2019.
- Écarts internes : Jobber dit le 2FA « required for all account owners using Jobber Payments » tandis que la page
  mots de passe le présente comme réglable par le propriétaire ; Odoo 18 et 19 diffèrent sur le mot de passe minimal.
- Beauté des écrans : non évaluée (texte seul, captures non vues).

## Compte

- Recherches : 13 sur 40.
- Pages lues : 33 (tableau des sources).
- Pages refusées : 10, plus 5 ouvertes mais inexploitables.
