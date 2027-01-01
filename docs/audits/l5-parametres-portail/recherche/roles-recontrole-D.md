# Recontrôle indépendant — lot D (T3S, T4S)

Contrôleur neuf. Pages rouvertes et images retéléchargées pendant cette session (01/01/2027). 2 recherches web, uniquement pour retrouver deux adresses tronquées.

Règle de l’échantillon : les identifiants de « Reste » du lot (13 T3S puis 15 T4S), les 1er, 6e, 11e, 16e, 21e et 26e.

| id | changeait l’écran (oui/non) | URL | verdict | mots exacts de la page ou ce qui manque |
|---|---|---|---|---|
| T3S-1 | oui | https://help.getjobber.com/hc/en-us/articles/115009568687 | TENUE | « There are four preset permission levels » ; « Change any of them to customize the user’s access, and the permission level switches to Custom. » (et « switches to Custom on its own ») |
| T3S-2 | oui | https://help.getjobber.com/en/articles/manage-team-members-and-seats/ | TENUE | « New team members start with the Field crew permission level, the most limited preset. » ; page datée du 10/12/2026 |
| T3S-3 | oui | https://help.getjobber.com/hc/en-us/articles/115009568687 | TENUE | « This means that show pricing must be turned on first to give users permission to create and edit items such as quotes, invoices, and line items on jobs » |
| T3S-4 | non (20 %) | https://help.getjobber.com/hc/en-us/articles/115009568687 + image /_astro/22719477793559.BUezysxz_gu1VF.webp | TENUE | Image retéléchargée et regardée : deux téléphones, « With “Show Pricing” ON » (75,00 $) et « OFF » (aucun prix) |
| T3S-5 | oui | https://help.getjobber.com/hc/en-us/articles/115009568687 | TENUE | « it’s likely because they were assigned one of the preset levels before Jobber updated the preset definitions. Their actual permissions haven’t changed. » |
| T3S-8 | oui | https://help.getjobber.com/en/articles/manage-team-members-and-seats/ | TENUE | « In the Jobber app, tap the plus sign in the top right corner of the Manage team screen to start an invitation. » |
| T3S-10 | oui | https://linear.app/docs/members-roles | TENUE | « Suspended users lose all access immediately » ; « The suspension is recorded in the workspace audit log. » |
| T3S-11 | oui | https://support.pipedrive.com/en/article/permission-sets + images Permissions%204.jpg et 5.jpg | TENUE | « admin-level permission sets can’t be changed » ; « Regular-level permission sets can be edited ». Images vues : admin = « Duplicate » seul, standard = « Edit » et « Duplicate ». Page du 03/09/2026 |
| T3S-12 | oui | https://docs.strapi.io/cms/features/rbac | TENUE | « It isn’t possible to edit the permissions of the Super Admin role. » ; « If you are not a Super Admin, the new role only keeps the permissions you hold yourself. » |
| T3S-14 | oui | https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/privileged-roles-permissions + 2 images | TENUE | « look for the PRIVILEGED label » ; « When you create a custom role, you can see which permissions are privileged ». Étiquettes vues sur la liste et à l’écran « Review + create ». Page du 05/06/2026 |
| T3S-15 | oui | https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/privileged-roles-permissions + image privileged-roles-portal.png | TENUE | Image vue : « There are currently 12 privileged role assignments. It is recommended to not exceed 10. » |
| T3S-16 | oui | https://knowledge.hubspot.com/account-security/set-up-two-factor-authentication-for-your-hubspot-login + image | TENUE | Image vue : utilisateurs inactifs, 2 sans 2FA, 3 à droits critiques, 2 Super Admins, chacun avec « Manage » (la 5e ligne, partenaires, n’a pas de bouton) |
| T3S-17 | non (20 %) | https://www.redhat.com/en/blog/keycloak-ui-architecture + images 05 et 06 | TENUE | « Unfortunately, they didn’t understand the boxes or how to assign roles. » ; tableau, recherche et onglets. Images vues |
| T3S-19 | oui | https://gitlab.com/gitlab-org/gitlab/-/issues/452543 | NON ROUVERTE | HTTP 429 : ni confirmée ni infirmée (chiffres 100 % / 60 % non vérifiés) |
| T3S-21 | oui | https://gitlab.com/gitlab-org/gitlab/-/issues/464748 | NON ROUVERTE | HTTP 429 : ni confirmée ni infirmée (60 / 100 / 80 % non vérifiés ; captures non retéléchargées, même hôte) |
| T3S-22 | oui | https://gitlab.com/gitlab-org/gitlab/-/issues/464748 | NON ROUVERTE | HTTP 429 : ni confirmée ni infirmée (« 3 sur 15 » non vérifié) |
| T3S-23 | oui | https://design.gitlab.com/patterns/destructive-actions | TENUE | « Consider adding no friction at all » ; menu à deux clics ; saisie du nom en confirmation |
| T3S-24 | oui | https://atlassian.design/foundations/content/designing-messages/warning-messages | TENUE | « explain any reasons why they may not wish to proceed » ; « inform them whether any actions they take can be easily undone » |
| T3S-25 | oui | https://atlassian.design/foundations/content/designing-messages/error-messages | TENUE | « Limit titles to three to four words where possible » ; « Keep messages to 1 to 2 sentences » ; « don’t make one up » |
| T3S-26 | oui | https://design-system.service.gov.uk/components/error-message/ | TENUE | « Do not clear any form fields » ; « An error occurred », « valid », « invalid » à éviter ; « Do not use error messages to tell a user that they are not eligible or do not have permission ». L’année 2024 n’a pas été vérifiée sur la page |
| T3S-27 | oui | https://wstg.owasp.org/latest/07-Identity_Management/04-Account_Enumeration_and_Guessable_User_Account | TENUE | « Ensure the application returns consistent generic error messages in response to an invalid account name, password, or other user credentials » ; section « Analyzing Response Times » |
| T3S-29 | oui | https://wstg.owasp.org/latest/08-Authentication/02-Weak_Lock_Out_Mechanism | TENUE | « In order from lowest to highest assurance: 1. Time-based lockout […] 2. Self-service unlock […] 3. Manual administrator unlock. 4. […] with positive user identification. » ; « The administrator should also have a recovery method in case their account gets locked. » |
| T3S-30 | oui | https://raw.githubusercontent.com/OWASP/ASVS/master/5.0/en/0x15-V6-Authentication.md | TENUE | 6.4.6, niveau 3 : « this does not allow them to change or choose the user’s password » |
| T3S-31 | oui | https://raw.githubusercontent.com/OWASP/ASVS/master/5.0/en/0x15-V6-Authentication.md | TENUE | 6.3.8, niveau 3 : « error messages, HTTP response codes, or different response times » (vaut aussi pour l’inscription et le mot de passe oublié) |
| T3S-32 | oui | https://raw.githubusercontent.com/OWASP/ASVS/master/5.0/en/0x16-V7-Session-Management.md | TENUE | 7.4.2, niveau 1 : « terminates all active sessions when a user account is disabled or deleted » |
| T3S-33 | oui | https://raw.githubusercontent.com/OWASP/ASVS/master/5.0/en/0x16-V7-Session-Management.md | DÉFORMÉE | 7.5.2 : « users are able to view and (having authenticated again with at least one factor) terminate any or all currently active sessions. » La condition de ré-authentification manque. 7.4.5 (l’admin coupe les sessions d’un utilisateur ou de tous) est exact ; les deux sont de niveau 2 |
| T3S-35 | oui | https://www.dgssi.gov.ma/sites/default/files/publications/pdf/2023-02/directive_nationale_de_la_securite_si_vf_12012023-3.pdf | TENUE | ACC-UTILIS-REVUE : « Une revue périodique des droits attribués est nécessaire, au moins une fois par an » |
| T3S-36 | oui | https://www.dgssi.gov.ma/sites/default/files/publications/pdf/2023-02/directive_nationale_de_la_securite_si_vf_12012023-3.pdf | TENUE | « comptes nominatifs » ; « approuvés, documentés et inventoriés » ; « suppression ou le blocage immédiats » ; « limités (nombre et droits) et justifiés » (réparti sur 3 mesures ACC-UTILIS) |
| T3S-37 | non (20 %) | https://www.dgssi.gov.ma/sites/default/files/publications/pdf/2023-02/directive_nationale_de_la_securite_si_vf_12012023-3.pdf | TENUE | ACC-SYS/APP-MDP : politique formalisée définissant « la structure (complexité minimale) » et « le changement périodique » |
| T3S-39 | oui | https://developers.google.com/identity/passkeys/ux/user-interface-design + image | TENUE | « when and which ecosystem it was created on, when was it last used, and options for managing the passkey » ; chaque clé a sa carte. Image vue (dates, croix). Page du 16/09/2025 |
| T4S-03 | non (20 %) | https://cups.cs.cmu.edu/soups/2009/proceedings/a15-smetters.pdf | TENUE | « Only allow positive grants of access. » |
| T4S-04 | oui | https://cups.cs.cmu.edu/soups/2009/proceedings/a15-smetters.pdf | TENUE | « Limit the types of permissions that can be granted. » ; « Visualizations to enable users to see who has access […] and what content is impacted by a change in policy » ; outils pour « cleaning up » outdated users, groups and permissions |
| T4S-05 | oui | https://help.genesys.cloud/announcements/genesys-cloud/simplified-permissions-view-in-roles-and-permissions/ | TENUE | « Select All and Deselect All controls at the domain level » ; « Permission counters » ; « removal of automatic inclusion of future permissions ». Annonce du 25/05/2026, effet prévu le 03/08/2026 |
| T4S-07 | oui | https://help.housecallpro.com/en/articles/1073431-employee-roles-permissions-explained | TENUE | « Field Techs must have the Take payments & see prices permission enabled to be able to approve jobs and take signatures. » |
| T4S-08 | oui | https://squareup.com/help/us/en/article/5822-employee-permissions | TENUE | « Any changes made apply to all team members assigned to the permission set. » ; Standard / Enhanced / Full puis « Customize » |
| T4S-09 | oui | https://squareup.com/help/us/en/article/5822-employee-permissions | TENUE | « Remove all active team members from the permission set before deleting it. » |
| T4S-10 | oui | https://learn.microsoft.com/en-us/microsoft-365/admin/add-users/assign-admin-roles | TENUE | « compare permissions for up to three roles at a time so you can find the least permissive role » ; 15/12/2026 |
| T4S-12 | oui | https://www.nngroup.com/articles/toggle-switch-guidelines/ | TENUE | « Toggle switches should take immediate effect and should not require the user to click Save or Submit » |
| T4S-13 | oui | https://fluent2.microsoft.design/components/web/react/core/switch/usage | TENUE | « Don’t use “Turn on” or “Turn off” in switch labels. » ; « Never make a switch label a question. » ; avec envoi, « try a checkbox » |
| T4S-14 | oui | https://developer.android.com/design/ui/mobile/guides/patterns/settings | TENUE | Liste « Don’t write labels that » : « Use generic terms, such as: Set, Change, Edit, Modify, Manage, Use, Select, or Choose. » ; « Avoid negative terms » ; « show the setting status instead of describing the setting » |
| T4S-15 | oui | https://developer.apple.com/tutorials/data/design/human-interface-guidelines/alerts.json | TENUE | « Aim for a one- or two-word title that describes the result of selecting the button. » ; « Avoid using OK as the default button title unless the alert is purely informational. » |
| T4S-16 | oui | https://help.getjobber.com/en/articles/manage-teamhow-to-add-manage-and-deactivate-team-members/ | TENUE | « In the Jobber app, you can open a user’s profile, but changing permissions opens Jobber Online in your phone’s default browser. » |
| T4S-17 | oui | https://squareup.com/help/us/en/article/5822-employee-permissions | TENUE | « You can create, edit, and remove permission sets from your Square Dashboard. » |
| T4S-18 | oui | https://squareup.com/help/us/en/article/8356-add-and-manage-team-members | TENUE | « You can add, edit, and deactivate team members from Square Dashboard or the Square Team app. » ; « Tap Deactivate in the pop up that will appear from the bottom of your screen. » |
| T4S-21 | non (20 %) | https://slack.com/help/articles/212681477-sign-in-to-slack | TENUE | Clé d’accès, code par courriel ou SSO ; « you can use a QR code to sign in on a mobile device » |
| T4S-23 | oui | https://www.todoist.com/fr/help/account-and-billing/account/troubleshoot-login-code-issues-in-todoist-NFKje7lWy | TENUE | « only the code in the newest email works » ; 30 secondes ; « up to 5 codes an hour » ; 22/12/2026. Nuance : le message « This login has expired » vise la connexion en cours, pas le code. Adresse tronquée dans la lane, retrouvée par 1 recherche |
| T4S-24 | oui | https://help.getjobber.com/en/articles/password-reset-troubleshooting/ | TENUE | « Password reset links are valid for 24 hours » ; chaque envoi « will invalidate any previous reset emails » ; image du tour 4 vue : « try again using the most recent email in your inbox, or request a new link » |
| T4S-26 | oui | https://docs.github.com/en/organizations/managing-membership-in-your-organization/inviting-users-to-join-your-organization | TENUE | « Invitations expire after 7 days. You can retry or cancel expired invitations, either one by one or in bulk. » |
| T4S-27 | oui | https://design-system.service.gov.uk/patterns/confirm-an-email-address/ | TENUE | « You must set an expiry date on the email you send » ; « explain that it’s expired, and why » ; renvoi ; adresse visée affichée (sur la page « activate your account ») |
| T4S-30 | non (20 %) | https://support.microsoft.com/en-us/accounts-billing/security/how-to-use-two-step-verification-with-your-microsoft-account | TENUE | « it can take you 30 days to regain access » (cas : vérification en deux étapes activée) ; « three pieces of security info ». Adresse tronquée, retrouvée par 1 recherche |
| T4S-31 | oui | https://smashingmagazine.com/2022/08/authentication-ux-design-guidelines/ | TENUE | « Don’t Disable Copy-Paste For Passwords » ; lien magique, codes de secours, appel de vérification |
| T4S-32 | oui | https://meta.discourse.org/t/login-dialog-breaks-general-ux-concepts-and-password-managers/204138 | TENUE | « It’s suddenly required to hit the tab key twice to reach the password field » ; casse la saisie automatique de KeePass ; 21/09/2021 |
| T4S-34 | oui | https://design-system.dwp.gov.uk/patterns/manage-a-session-timeout/how-it-works | TENUE | « at least 2 minutes before the time runs out », « in a modal dialog » ; 4 August 2025 |
| T4S-35 | oui | https://www.w3.org/WAI/WCAG22/Understanding/re-authenticating.html | TENUE | SC 2.2.5 (Level AAA) : « Users do not lose information or context due to reauthentication. » ; 17/11/2025 |
| T4S-36 | oui | https://www.nngroup.com/articles/empty-state-interface-design/ | TENUE | « Inaccurate system-status messages for empty states are particularly harmful. » |
| T4S-37 | oui | https://carbondesignsystem.com/patterns/empty-states-pattern/ | DÉFORMÉE | Carbon préfère « Start by adding data assets », qui « feels more positive than “You don’t have any data assets.” » ; « You don’t have any data assets yet » n’est qu’une variante. Reste exact : « don’t lead the user into a dead end », dire comment demander le droit |
| T4S-38 | oui | https://www.patternfly.org/components/empty-state/design-guidelines | TENUE | « Access permissions needed » / pas « Access denied » ; « ask your administrator to adjust your permissions » ; bouton « Return to dashboard » |
| T4S-39 | oui | images keycloak.org (account-console-signing-in-webauthn-passwordless.png) et docs.strapi.io (end-user_roles.png) | TENUE | Images vues : « Passkey is not set up » + lien « Set up Passkey » ; « 0 user » sur les deux rôles (rôles d’utilisateurs finaux du plugin, pas d’administration) |
| T4S-41 | oui | https://changelog.shopify.com/posts/unified-pos-staff-management | TENUE | « Suspend or deactivate seasonal staff without deleting their accounts. » ; « everyone keeps their current access » ; June 11, 2026 |
| T4S-42 | oui | https://help.getjobber.com/en/articles/manage-teamhow-to-add-manage-and-deactivate-team-members/ | TENUE | « so reassign that work before you unassign their seat » ; « type delete, then select Delete » |
| T4S-43 | oui | https://www.odoo.com/documentation/18.0/applications/general/users.html | TENUE | « Otherwise, a Re-send Invitation Email button appears. » |
| T4S-44 | oui | https://download.microsoft.com/download/c/7/9/c7921dbd-4531-4a4e-8490-e4656d739f3d/fra-fra-StyleGuide.pdf | TENUE | « Se connecter/Se déconnecter » (pour Log in/Log out) ; « avoid using “on” and always use the masculine singular form of “vous.” ». DATE FAUSSE ou non établie : pas de « 2017 » dans le document ; métadonnées du PDF : créé le 29/10/2024 |
| T4S-45 | oui | https://doc.wikimedia.org/codex/v1.19.0/style-guide/bidirectionality.html | TENUE, citation approximative | « URLs and email addresses should remain unaltered. » ; « Align URLs and email addresses with the reading direction of each language. » |
| T4S-46 | oui | https://firefox-source-docs.mozilla.org/code-quality/coding-style/rtl_guidelines.html | TENUE | « Usernames & passwords (most sites on the web expect LTR usernames/passwords, but there may be exceptions) » |
| T4S-47 | oui | https://developer.apple.com/tutorials/data/design/human-interface-guidelines/right-to-left.json | TENUE | « Don’t reverse the order of numerals in a specific number » ; ne pas retourner logos ni coche ; « by about 2 points » |

## Bilan

| verdict | changeait l’écran | échantillon 20 % |
|---|---|---|
| TENUE | 53 | 6 |
| TENUE, citation approximative | 1 | 0 |
| DÉFORMÉE | 2 | 0 |
| INTROUVABLE | 0 | 0 |
| NON ROUVERTE | 3 | 0 |
| total | 59 | 6 |

Publications vérifiées mot à mot : WSTG (2 pages), ASVS 5.0 (6.3.8, 6.4.6, 7.4.2, 7.4.5, 7.5.2), DNSSI 2023, WCAG 2.2.5.

## À corriger

- **T3S-33** (cité par R-26 et R-27) : « Chacun voit ses sessions actives et peut en couper une ou toutes **après s’être de nouveau authentifié avec au moins un facteur** (ASVS 7.5.2, niveau 2) ; l’administrateur peut couper celles d’un utilisateur ou de tous (7.4.5, niveau 2). » R-26 doit dire si cette ré-authentification est demandée.
- **T4S-37** (cité par R-66 et R-80) : « Titre formulé positivement quand c’est possible (exemple préféré : « Start by adding data assets » ; « You don’t have any data assets yet » en variante) ; une action principale ; pas d’impasse ; pour un droit manquant, dire comment le demander. »

Autres remarques (sans changement de verdict) :

- **T4S-44** : remplacer « 2017 (résumé) » par « date non écrite dans le document ; PDF créé le 29/10/2024 ».
- **T3S-19, T3S-21, T3S-22** : GitLab a répondu 429, sans nouvel essai. Ils sont cités par R-55 et R-44 : ces exigences ne doivent pas reposer sur leurs pourcentages.
- **T4S-23** : écrire « message de connexion expirée », pas « de code expiré ».
