# Rôles et connexion — recontrôle indépendant (01/01/2027)

Huit agents neufs (`sonnet`), qui n'avaient pas fait la recherche, ont ROUVERT la page (ou retéléchargé et regardé l'image)
derrière chaque affirmation citée comme preuve d'une exigence retenue ou différenciante, plus un identifiant sur cinq du
reste. Verdicts : TENUE · TENUE, citation approximative · DÉFORMÉE · INTROUVABLE · NON ROUVERTE (page refusée au recontrôle).

## Bilan d'ensemble

| lot | lanes | changeaient l'écran | tenues | citation approx. | déformées | introuvables | non rouvertes | échantillon 20 % | dont tenues | déformées | non rouvertes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A | T1F, T2F, voix T1 à T4 | 74 | 66 | 0 | 3 | 0 | 5 | 33 | 32 | 0 | 1 |
| B | T3F, T4F | 58 | 54 | 1 | 3 | 0 | 0 | 10 | 9 | 1 | 0 |
| C | T1S, T2S | 49 | 47 | 0 | 2 | 0 | 0 | 11 | 11 | 0 | 0 |
| D | T3S, T4S | 59 | 53 | 1 | 2 | 0 | 3 | 6 | 6 | 0 | 0 |
| F | tour 5 | 60 | 58 | 0 | 2 | 0 | 0 | 7 | 6 | 0 | 1 |
| G | tour 6 | 57 | 51 | 0 | 6 | 0 | 0 | 7 | 7 | 0 | 0 |
| H | tour 7 | 59 | 54 | 1 | 4 | 0 | 0 | 7 | 7 | 0 | 0 |
| **total** | | **416** | **383** | **3** | **22** | **0** | **8** | **81** | **78** | **1** | **2** |

- Affirmations qui changent l'écran : 386 sur 416 tiennent (92,8 %), 22 étaient déformées (5,3 %), 8 n'ont pas pu être rouvertes
  (forum `www.odoo.com` : 403 ; GitLab : 429). Aucune citation inventée n'a été trouvée (0 introuvable).
- Échantillon du reste : un seul échec (lot B, T4F-10). Règle du brief appliquée : les deux lanes concernées (fonctions des tours
  3 et 4) ont été renvoyées en entier — lot E, 39 affirmations de plus : 38 tenues, 1 déformée (T4F-40).
- Les 22 + 2 affirmations déformées sont corrigées ci-dessous (« À corriger » de chaque lot) et ces corrections sont
  appliquées dans `roles-SYNTHESE.md` : preuve retirée ou reformulée, exigence affaiblie quand elle en dépendait.
- Limites dites par les contrôleurs : contrôle par recherche du passage et lecture autour, pas de la page entière ; le rôle de
  l'auteur, quand il n'est pas écrit, reste une déduction ; les mesures en px lues sur capture sont des estimations.


---

# Lot A


Contrôle du 01/01/2027. 107 identifiants : 74 « changent l'écran » (tous) et 33 de « Reste » (1 sur 5, ordre du fichier brouillon).
Pages rouvertes une par une avec `ouvrir.sh` (boucle séquentielle sur les adresses citées, arrêt sur un domaine qui refuse). Aucune recherche web.

Attention : `ouvrir.sh` laisse en place l'ancien fichier texte d'une page qui refuse maintenant ; ces textes périmés n'ont pas servi aux verdicts NON ROUVERTE.

| id | changeait l'écran | URL | verdict | mots exacts de la page ou ce qui manque |
|---|---|---|---|---|
| T1F-2 | oui | https://www.odoo.com/documentation/19.0/applications/general/users/access_rights.html | TENUE | « select what level of permission this user should have. The options vary for each section, yet the most common are: Blank/None, User: Own Documents, User: All Documents, or Administrator » (« les plus courantes », pas les seules) |
| T1F-4 | oui | https://www.odoo.com/documentation/19.0/applications/general/users/access_rights.html ; https://www.odoo.com/documentation/18.0/applications/general/users/access_rights.html | TENUE | « impotent admin, which means that no user in the database can make changes to the access rights […] recommends contacting an Odoo Business Analyst, or our Support Team » (v18 et v19) |
| T1F-6 | oui | https://www.odoo.com/documentation/18.0/applications/general/users.html ; https://www.odoo.com/documentation/19.0/applications/general/users.html | TENUE | « The user must click on the link included in the email to accept the invitation, and to create a database login » ; « Otherwise, a Re-send Invitation Email button appears » |
| T1F-7 | oui | https://www.odoo.com/documentation/18.0/applications/general/users.html ; https://www.odoo.com/documentation/19.0/applications/general/users.html | TENUE | « The device disappears from the Security tab… » est la v19 ; la v18 dit « Devices tab » et le bouton « Revoke » (v19 : « Log out »). Pastille verte et mot de passe demandé : présents dans les deux |
| T1F-8 | oui | https://www.odoo.com/documentation/18.0/applications/general/users/2fa.html ; https://www.odoo.com/documentation/19.0/applications/general/users/2fa.html | TENUE | « an administrator must deactivate 2FA on the account before the user can log in » ; « Employees only or All users ». Aucun code de secours sur les deux pages |
| T1F-9 | oui | https://www.odoo.com/documentation/18.0/applications/general/users.html ; https://www.odoo.com/documentation/19.0/applications/general/users.html | TENUE | v19 : « install the Password Policy (auth_password_policy) module […] By default, the value is 8 » ; « Send Password Reset Instructions », « Change Password » |
| T1F-10 | oui | https://www.odoo.com/documentation/18.0/applications/general/users.html ; https://www.odoo.com/documentation/19.0/applications/general/users.html | TENUE | « To deactivate (i.e. archive) a user » |
| T1F-11 | oui | https://help.getjobber.com/hc/en-us/articles/115009568687 | TENUE | « Field crew […] Senior field crew: Includes everything Field crew can do, plus… » ; « check the box for Make administrator » |
| T1F-12 | oui | https://help.getjobber.com/hc/en-us/articles/115009568687 | TENUE | « When their permissions no longer match a preset, the permission level switches to Custom on its own » |
| T1F-13 | oui | https://help.getjobber.com/hc/en-us/articles/115009568687 | TENUE | « it's likely because they were assigned one of the preset levels before Jobber updated the preset definitions. Their actual permissions haven't changed » (la page dit « likely ») |
| T1F-14 | oui | https://help.getjobber.com/hc/en-us/articles/115009568687 | TENUE | « Turning the payments permission toggle on will automatically give that user the permission settings listed above. If any of these permissions are removed, this user will no longer have payment permission enabled » (documenté pour Payments seulement) |
| T1F-16 | oui | https://help.getjobber.com/hc/en-us/articles/115009568647 | TENUE | « New team members start with the Field crew permission level, the most limited preset » (10/12/2026) |
| T1F-17 | oui | https://help.getjobber.com/hc/en-us/articles/115009568647 | TENUE | « an invitation will be sent via email and text message […] click Accept the Invitation […] create a password » ; « each email address can only be used on one Jobber account » |
| T1F-18 | oui | https://help.getjobber.com/hc/en-us/articles/115009568647 | TENUE | « Jobber also removes them from any incomplete visits and tasks, so reassign that work before you unassign their seat. Completed work keeps their name » ; suppression : « including their timesheet records » |
| T1F-19 | oui | https://help.getjobber.com/hc/en-us/articles/115009378607-Security-Passwords | TENUE | « An admin user can send a password reset link to any user on the account » (04/12/2026) |
| T1F-24 | oui | https://www.zoho.com/books/help/settings/users.html | TENUE | « The default roles in Zoho Books cannot be edited or deleted. However, you can modify their access control. You can also create custom roles » |
| T1F-25 | oui | https://www.zoho.com/books/help/settings/users.html | TENUE | « There can be only one Super Admin » ; « he decides to make Patricia, an active admin, the new Super Admin » ; « Admins cannot edit the segmented access control of their own role » |
| T1F-27 | oui | https://www.zoho.com/books/help/settings/users.html | TENUE | Invitation avec « Select the Role for the user » ; « Mark as Inactive » distinct de « Delete User » |
| T1F-29 | oui | https://www.zoho.com/in/invoice/help/settings/multi-factor-authentication.md | TENUE | Passkey, OTP, Security Key, « Backup verification codes are single-use » ; « trust duration […] is 180 days » ; « Org-Enforced MFA » |
| T1F-30 | oui | https://support.servicem8.com/help-center/advanced-setup/advanced-setup/security-roles-overview.md | TENUE | Rôles avec listes « Access to… / No access to… / Cannot… » ; choix dans « the Security Role dropdown » |
| T1F-31 | oui | https://support.servicem8.com/help-center/advanced-setup/advanced-setup/security-roles-overview.md | TENUE | « Staff (No Material Creation) », « Staff (No Pricing) », « (No Pricing, No Attachments) […] not available in new accounts » |
| T1F-32 | oui | https://blog.servicem8.com/2019/05/new-two-step-authentication/ | TENUE | 12/05/2019 : « can be enabled for all staff in your ServiceM8 account, or only the Account Owner » ; connexions, exports, gestion des comptes |
| T1F-36 | oui | https://help.servicetitan.com/docs/enforce-multi-factor-authentication-mfa-employees-sensitive-permissions | DÉFORMÉE | Conditionnel : « In upcoming releases, MFA will be automatically enforced for employees who have access to sensitive permissions » et « before enforcement starts ». Le corps décrit au présent les 25 droits et « Administrators can't disable MFA while the employee retains that permission » ; la colonne « Privileged » existe |
| T1F-39 | oui | https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/sudo-mode | TENUE | « changing team roles » ; « two-hour session timeout period before prompting you for authentication again » |
| T1F-40 | oui | https://docs.github.com/en/authentication/securing-your-account-with-two-factor-authentication-2fa/recovering-your-account-if-you-lose-your-2fa-credentials | TENUE | « recovery codes », passkey, « fallback number » ; « you have permanently lost access to your account » |
| T1F-44 | oui | https://www.odoo.com/forum/help-1/access-rights-260143 | TENUE | « I need to give all of them access rights for " but" every user has different access » ; John, Ahmad, Andy ; réponse : Groups, Access Control Lists, Record Rules |
| T1V-1 | oui | https://discuss.frappe.io/t/the-design-of-user-permissions-is-dangerous/109103 | TENUE | 08/2023 : « There is one massive flaw: User Permissions work backwards. » ; un employé voyait tous les bulletins de salaire |
| T1V-6 | oui | https://discuss.frappe.io/t/employee-role-default-permission-can-see-modules-they-should-not/68385 | TENUE | « Only thing I can say for sure is that this is not very user friendly » ; accès restant « through the search bar » (04-05/2021) |
| T1V-13 | oui | https://communityhub.sage.com/us/sage_construction_and_real_estate/f/sage-300-construction-and-real-estate/135251/best-practices-for-user-permissions-within-an-organization | TENUE | « it is very handy to have more than one or two administrators » ; « holding up a billing, a check, or an audit process » (> 7 ans) |
| T1V-33 | oui | https://productideas.xero.com/forums/967121-users-setup/suggestions/45844729-login-remember-trust-this-device-setting-for-m | TENUE | 02/12/2026 : « I frequently log into XERO from home in the mornings on an iPad » |
| T1V-34 | oui | https://productideas.xero.com/forums/967121-users-setup/suggestions/45844729-login-remember-trust-this-device-setting-for-m | TENUE | 29/10/2026 : « I would switch to that solution in a heartbeat, regardless of almost any other features » ; « 30 days. Like Myob » ; « Cin7 only required authentication every 30 days » (05/02/2026) |
| T1V-35 | oui | https://techcommunity.microsoft.com/discussions/microsoft-365/sole-microsoft-365-admin-locked-out-after-phone-replacement--lost-mfa-device/4522775 | TENUE | 25/05/2026 : « I am the sole admin for a Microsoft 365 tenant and I am currently locked out after replacing my phone » |
| T2F-1 | oui | https://support.pipedrive.com/en/article/why-does-pipedrive-log-me-out | TENUE | 19/10/2026 : « sessions last for thirty days if » Remember me, Google, SSO ; « Otherwise, login sessions last for twelve hours » ; prolongée si actif |
| T2F-2 | oui | https://support.pipedrive.com/en/article/how-can-i-log-myself-out-of-pipedrive-on-my-connected-devices | TENUE | « Each user can have up to four devices » ; « click the "Log out" button next to that specific device's name » ; « Device history » |
| T2F-3 | oui | https://support.pipedrive.com/en/article/security-dashboard | TENUE | « Use the filter to see devices for a specific user […] force log out all filtered devices » ; « You can also log a device out manually » ; sections Ultimate |
| T2F-4 | oui | https://support.pipedrive.com/en/article/security-dashboard | TENUE | « every security-related change made in your account over the past two months » ; export ; résumé mensuel. Condition non dite par la phrase : ces sections de détail sont « only available on the Ultimate plan » |
| T2F-5 | oui | https://support.pipedrive.com/en/article/security-dashboard | TENUE | « Each suggestion links you directly to where you can act on it » ; « high-risk, low-risk » |
| T2F-6 | oui | https://support.pipedrive.com/en/article/how-can-i-deactivate-or-reactivate-a-user | TENUE | 21/12/2026 : « you'll also see the data that is currently owned by that user so that you can reassign the items » ; sinon « remain owned by that deactivated user » |
| T2F-8 | oui | https://support.pipedrive.com/en/article/permission-sets ; https://support.pipedrive.com/en/article/visibility-and-permissions-overview | TENUE | « visibility groups […] dictate what users in your account can see, permission sets dictate what users in your account can do » ; « the number of users under each set » |
| T2F-11 | oui | https://learn.microsoft.com/en-us/microsoft-365/admin/add-users/remove-former-employee-step-1 | TENUE | « Sign out of all sessions » ; « Within an hour » ; « Blocking an account can take up to 24 hours to take effect » (15/12/2026) |
| T2F-16 | oui | https://www.notion.com/help/log-in-and-out | TENUE | « You may receive an email alert […] select This was not me […] This will log out of the device » |
| T2F-20 | oui | https://slack.com/help/articles/360060363633-Manage-pending-invitations-and-invite-links-for-your-workspace | TENUE | « Invitations and invite links will expire after 30 days » ; onglet « Pending » : « Extend Invitation, Resend Invitation, or Delete Invitation » |
| T2F-23 | oui | https://help.pennylane.com/fr/articles/18598-ajouter-ou-supprimer-des-utilisateurs | TENUE | « Si la personne invitée met plus de 6 semaines […] le lien expire » ; « Relancer » sur la pastille ; « lien valable six semaines » |
| T2F-24 | oui | https://help.pennylane.com/fr/articles/18598-ajouter-ou-supprimer-des-utilisateurs | TENUE | « La suppression d'un utilisateur est réversible » ; « Cochez la ou les cases correspondant aux accès que vous souhaitez retirer » (Compte Pro seul) |
| T2F-27 | oui | https://help.pennylane.com/fr/articles/843249-ajouter-un-collaborateur-et-gerer-ses-droits | TENUE | « il ne peut pas modifier son propre rôle » ; « Bloquer un collaborateur ne le retire pas du cabinet » |
| T2F-28 | oui | https://knowledge.hubspot.com/user-management/view-user-permissions-history | TENUE | 06/11/2026 : « which permissions were added or removed, who made each change, and when » ; « last 90 days » ; Super Admin |
| T2F-29 | oui | https://support.atlassian.com/jira-cloud-administration/docs/check-a-users-access-from-a-work-item/ | TENUE | « Permission helper […] you'll see why this user can't perform the selected actions » |
| T2F-30 | oui | https://help.smartsuite.com/en/articles/10697648-view-as-a-user | TENUE | Barre bleue « Viewing as: » ; « View As changes only what you see. A record you create or edit […] is saved under your own account » |
| T2F-32 | oui | https://docs.frappe.io/erpnext/user/manual/en/user-permissions | TENUE | « Permitted Documents for User report […] view which documents a particular user can access » |
| T2F-39 | oui | https://www.wafeq.com/ar-sa/wafeq-help/account-settings/inviting-users-and-managing-users-permissions | TENUE | 08/12/2025 : onglet « الدعوات », état « مرسل » puis « مقبول » ; rôles المالك، المدير، المحاسب، المشاهد، الموظف décrits en une phrase ; « لا يمكن حذف الدور… » présent |
| T2F-41 | oui | https://solarplus.zendesk.com/hc/en-us/articles/10915982796559-User-Roles | TENUE | 20/12/2026 : tableau « Manage users, Inventory, Quotes, Installs, Export » ; « Sees only jobs assigned to them, with no quote pricing ». La même page dit aussi « Sales users can export Line Pricing as a CSV (July 2026) » |
| T2F-42 | oui | https://www.solargraf.com/help-center/article/roles-permissions | TENUE | 03/07/2024 : « four default roles […] These permissions are locked in » ; interrupteurs |
| T2F-43 | oui | https://knowledge.workspace.google.com/admin/users/security-best-practices-for-administrator-accounts | TENUE | « more than one super administrator account, each managed by a separate individual » ; « a separate account for daily activities » ; codes de secours (17/12/2026) |
| T2F-44 | oui | https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/security-emergency-access | TENUE | « two or more emergency access accounts » ; « Don't associate […] with any individual user » (la page admet aussi des comptes de secours individuels : « Alternatively… ») ; « different from your normal admin accounts » ; test « at least every 90 days » |
| T2F-45 | oui | https://wiki.dolibarr.org/index.php/Module_Two-Factor_Authentication_(2FA) | TENUE | « 2FA optional or mandatory for everyone, with one checkbox » ; « 10 single-use codes […] so a lost phone never locks anyone out » ; appareils révocables ; journal (vendeur, page du 14/10/2026) |
| T2V-10 | oui | https://news.ycombinator.com/item?id=41417659 | TENUE | « Joe leaves and only he gets notifications, now someone still has to reconfigure CRM […] removing access from Joe is easy » (parle des notifications) |
| T2V-24 | oui | https://www.odoo.com/forum/help-1/reset-password-link-wont-send-226844 | NON ROUVERTE | HTTP 403 : fil du forum Odoo non rouvert |
| T2V-25 | oui | https://www.odoo.com/forum/help-1/reset-password-link-wont-send-226844 | NON ROUVERTE | HTTP 403 (même page que T2V-24) |
| T2V-27 | oui | https://www.odoo.com/fr_FR/forum/aide-1/access-rights-conflict-for-admin-users-in-odoo-267474 | NON ROUVERTE | Non retenté : domaine www.odoo.com refusé en 403 sur le forum pendant ce contrôle |
| T3V-19 | oui | https://www.odoo.com/ar/forum/%D8%A7%D9%84%D9%85%D8%B3%D8%A7%D8%B9%D8%AF%D8%A9-1/how-to-hide-cost-price-170237 | NON ROUVERTE | Non retenté : forum Odoo refusé (403) |
| T3V-21 | oui | https://www.odoo.com/forum/help-1/odoo-17-community-restrict-users-from-seeing-cost-price-294940 | NON ROUVERTE | Non retenté : forum Odoo refusé (403) |
| T3V-22 | oui | https://www.qoyod.com/knowledge-base/%d9%87%d9%84-%d8%a3%d9%82%d8%af%d8%b1-%d8%a3%d8%ae%d9%81%d9%8a-%d8%b3%d8%b9%d8%b1-%d8%a7%d9%84%d8%b4%d8%b1%d8%a7%d8%a1-%d8%b9%d9%86-%d8%a8%d8%b9%d8%b6/ | TENUE | « ما تقدر تخفي “سعر الشراء” لحاله، لكن تقدر تمنع المستخدم يشوف كل تفاصيل المنتج، ومنها السعر » |
| T3V-34 | oui | https://community.atlassian.com/forums/Jira-articles/Worst-Jira-Admin-Contest-A-Hundred-Admins/ba-p/2553200 ; https://community.atlassian.com/forums/Jira-Cloud-Admins-discussions/How-Many-Administrators/td-p/954718 | TENUE | « no excuse for not having at least two people with admin access (except in the case that it is a single user system). And although two is ok, you absolutely need three » (12/2023) |
| T4V-1 | oui | https://productideas.xero.com/forums/967121-users-setup/suggestions/44960581-login-don-t-log-me-out-extend-log-out-time-more | TENUE | 12/05/2026 : « I find myself logging in tens of times per day […] I work from home and alone » |
| T4V-20 | oui | https://productideas.xero.com/forums/967121-users-setup/suggestions/48289520-mfa-role-that-can-enable-another-user-to-reset-m | TENUE | « toggle off multi factor authentication » par une personne désignée (abonné ou conseiller vérifié) ; « operators which are not tech savy » ; 23 votes ; « it takes days » |
| T4V-21 | oui | https://productideas.xero.com/forums/967142-security-support/suggestions/51661858-security-multi-factor-authentication-mfa-audit | TENUE | 02/09/2026 : « I need to contact every user individually » ; 7 votes ; « cyber security audit » |
| T4V-22 | oui | https://productideas.xero.com/forums/967142-security-support/suggestions/51568508-users-automated-email-notifications-for-inactive | TENUE | « configurable period (e.g. 3, 6, or 12 months) » ; « Access often persists long after someone has left our organisation » ; 7 votes (08/2026) |
| T4V-23 | oui | https://community.zendesk.com/ideas/product-feedback-automated-downgrading-suspension-of-inactive-users-5554 | DÉFORMÉE | Plus étroit : la demande vise « specifically end users and Light Agents » (comptes à licence limitée), pas tous les comptes ; « confirmation prompt », « auditable », « one by one » présents (18/02/2026) |
| T4V-24 | oui | https://productideas.xero.com/forums/967121-users-setup/suggestions/45318067-user-permissions-history-recorded-of-role-change | TENUE | 62 votes ; « A start and End date would allow for Temporary access arrangements. » (2022-2026) |
| T4V-25 | oui | https://productideas.xero.com/forums/967121-users-setup/suggestions/45318067-user-permissions-history-recorded-of-role-change | DÉFORMÉE | Le commentaire est du 26/03/2024 (pas « 2026 env. ») : « an admin team member has magically been set on a much higher user level than I originally set […] salary payments to other staff members ». « Personne ne sait quand ni par qui » n'y est pas : « when and by whom » vient d'un autre commentaire (28/11/2026) |
| T4V-26 | oui | https://community.atlassian.com/forums/Jira-Service-Management/temporary-agent-access-or-automatically-disable-an-agent-account/qaq-p/2368110 | TENUE | « We have student workers and interns […] managers forget to tell me when they've left » ; « is just temporary » |
| T4V-27 | oui | https://community.airtable.com/other-questions-13/adding-a-temporary-collaborator-on-annual-plan-without-paying-for-a-full-additional-annual-seat-48000 | TENUE | 07/05/2026 : « I'm a small business owner […] contractor […] such as one month […] do not want to accidentally commit to paying […] for the rest of the annual term » |
| T4V-28 | oui | https://productideas.xero.com/forums/967142-security-support/suggestions/51617822-security-subscriber-ability-to-log-users-out | TENUE | 20/08/2026 : « kick out all logged in users in case of intrusion » ; 10 votes |
| T4V-38 | oui | https://productideas.xero.com/forums/967121-users-setup/suggestions/48212075-xero-login-enable-passkeys-as-a-replacement-to-p?page=1 | TENUE | 109 votes, « In development » ; « supporting multiple passkeys, as they are easily lost if a phone/computer is damaged » (dernier commentaire vu : 30/12/2026, pas 01/2027) |
| T1F-1 | non | https://www.odoo.com/documentation/19.0/applications/general/users/access_rights.html | TENUE | « The four available roles are: Administrator, User, Portal, Public » ; « Roles provide a predefined set of permissions, while groups define the specific access rights » |
| T1F-21 | non | https://help.getjobber.com/hc/en-us/articles/1500001226241-Two-Step-Verification | TENUE | « only account owners can set it up » ; appareil non reconnu ou action sensible ; changement de numéro : « up to 3 business days » |
| T1F-33 | non | https://help.housecallpro.com/en/articles/1073431-employee-roles-permissions-explained | TENUE | « Admin/Owner, Office Staff, or Field Tech » ; « We recommend limiting this permission to only the owner(s) or main Admin » |
| T1F-41 | non | https://axonaut.com/guide-demarrage | TENUE | « L'Administrateur, qui a accès à tout l'outil » ; « le Directeur Commercial » ; « mot de passe temporaire » ; « tableau récapitulatif » |
| T1V-3 | non | https://discuss.frappe.io/t/the-design-of-user-permissions-is-dangerous/109103 | TENUE | « it is certainly scary every time that I have to give permissions to a user » (09/2023) |
| T1V-9 | non | https://www.dolibarr.fr/forum/t/nouvel-utilisateur-ne-voit-pas-les-factures/29417 | TENUE | 16/03/2019 : « aucune facture n'est visible » ; réponse : « Il a les droits sur tous les tiers ? » |
| T1V-15 | non | https://communityhub.sage.com/fr/sage-100/f/discussion-generale/259870/probleme-acces-l-acces-au-prix-de-user1-est-automatiquement-supprime | TENUE | « normalement chaque user dois un profil son nom pas personnalisé » présent |
| T1V-20 | non | https://www.odoo.com/forum/help-1/restrict-user-access-to-their-own-invoices-in-odoo-273257 | NON ROUVERTE | Non retenté : forum Odoo refusé (403) |
| T1V-25 | non | https://community.infor.com/discussion/3135/role-based-permissions | TENUE | « the "copy user" method seems to get messy as people move around the company, roles evolve » |
| T1V-30 | non | https://productideas.xero.com/forums/967121-users-setup/suggestions/51389608-customisable-user-roles-in-xero | TENUE | 18/03/2026 : « I am going down API rabbit holes just to pull the specific accounts and reports certain staff need » |
| T1V-38 | non | https://mostaql.com/project/65554-%D8%A8%D8%B1%D9%86%D8%A7%D9%85%D8%AC-%D9%85%D8%A8%D9%8A%D8%B9%D8%A7%D8%AA-php | TENUE | « تسجيل الموظفين من هذه الصفحة وإمكانية تحديد الصلاحيات لهم » (منذ 9 سنوات) |
| T2F-9 | non | https://knowledge.workspace.google.com/admin/security/set-session-length-for-google-services | TENUE | « by default, the web session length for Google services is 14 days » ; console : une heure fixe ; applis natives sans expiration |
| T2F-15 | non | https://www.notion.com/help/log-in-and-out | TENUE | « Log out of all devices will keep your current session active » ; « click Log out next to it » |
| T2F-22 | non | https://www.zoho.com/expense/kb/admin/general/invitation-expiry | TENUE | « the invitation link will expire in 7 days […] a new link can be generated » |
| T2F-34 | non | https://discuss.frappe.io/t/question-on-role-vs-user-permissions-do-i-always-need-to-delete-old-user-permissions/149439 | TENUE | 06/07/2025 : « it doesn't seem to take effect if that user already has a User Permission set » ; réponse : « dangerous » |
| T2F-40 | non | https://www.qoyod.com/knowledge-base/إضافة-مستخدم-جديد/ | TENUE | « وحدد له منصبه ومواقعه وحسابات الدفع والحد الأعلى لنسبة الخصم » ; bouton « عرض » du poste |
| T2V-5 | non | https://news.ycombinator.com/item?id=6507679 | TENUE | 08/10/2013 : « you will have to change the password safe's password, and almost nobody does that » |
| T2V-11 | non | https://news.ycombinator.com/item?id=15314418 | TENUE | 22/09/2017 : « we have a single document that everyone has access to » ; 10 personnes |
| T2V-16 | non | https://www.dolibarr.fr/forum/t/desactivation-utilisateur-et-contact-sur-nos-offres/31630 | TENUE | 16/01/2020 : « après la désactivation d'un utilisateur, je retrouve tout de même son Nom et Prénom sur les PDF des propals » |
| T2V-21 | non | https://community.squareup.com/t5/Square-Staff-and-Payroll/Solved-Rehired-employee-doesn-t-have-access-to-phone-number-or/m-p/739198 | TENUE | 08/07/2024 : « Rehired employee doesn't have access to phone number or email » ; « I had to get on the phone with customer support » |
| T2V-29 | non | https://www.passwordmanager.com/47-of-workers-admit-to-hacking-accounts-with-former-employers-passwords/ | TENUE | 28/03/2023 : « 47% say they have used at least one of these passwords » ; « 58% say the passwords had not changed » ; 44 % |
| T3V-1 | non | https://www.techrepublic.com/forums/discussions/users-with-administrator-privilege/ | TENUE | 23/08/2006 : « all the employees where I work have had administrator privileges » ; la direction « still not convinced » |
| T3V-6 | non | https://community.atlassian.com/forums/Jira-articles/Worst-Jira-Admin-Contest-A-Hundred-Admins/ba-p/2553200 | TENUE | 12/2023 : « there were 132! […] Anyone who asked for admin privileges got them » |
| T3V-11 | non | https://community.atlassian.com/forums/Jira-Cloud-Admins-discussions/Scalable-User-Role-management/td-p/726025 | TENUE | 02/2018 : « specific but reusable role names - user, developer or worker, admin, owner, viewer » |
| T3V-16 | non | https://community.atlassian.com/forums/discussion/3044550/beta-simplify-space-access-in-confluence-with-roles | TENUE | « some permissions require others […] Probably makes sense » (Rebekka Heilmann, viadee ; 2025) |
| T3V-24 | non | https://discuss.frappe.io/t/the-user-can-see-all-projects-he-should-only-see-the-projects-assigned-to-him/63828 | TENUE | 16/07/2020 : « when I login with any user […] I can see all the projects » |
| T3V-29 | non | https://mostaql.com/project/1297313-%D8%B3%D9%8A%D8%B3%D8%AA%D9%85-%D8%A5%D8%AF%D8%A7%D8%B1%D8%A9-%D8%B4%D8%B1%D9%83%D8%A9-%D8%A8%D9%8A%D8%B9-%D9%88-%D8%B4%D8%B1%D8%A7%D8%A1-%D9%88%D8%A7%D9%8A%D8%AC%D8%A7%D8%B1 | TENUE | « دون موافقة المدير » ; deux comptes, gérant et comptable. « Gérant » comme auteur : le porteur du projet, rôle non déclaré |
| T4V-2 | non | https://productideas.xero.com/forums/967121-users-setup/suggestions/44960581-login-don-t-log-me-out-extend-log-out-time-more | TENUE | Citation exacte (« none of our team ever receives the inactivity prompt you mention. We just get logged out. ») mais commentaire du 24/02/2025, pas 2026 |
| T4V-7 | non | https://discuss.frappe.io/t/pos-exit-management/67507 | TENUE | « Session closes at midnight » ; « the managing director […] complain about session expiry » ; « warning PopUp » (10/2020-01/2021) |
| T4V-12 | non | https://productideas.xero.com/forums/967121-users-setup/category/524054-login | TENUE | « have the option just to logout […] you actually have to login just to be able to log out » ; 12 votes |
| T4V-17 | non | https://community.shopify.com/t/is-two-step-authentication-a-must-for-all-pos-platform-users/224208 | TENUE | 13/06/2023 : « requires that ALL Associates have two-factor authentication » ; « Unresolved » |
| T4V-31 | non | https://productideas.xero.com/forums/967121-users-setup/suggestions/49688420-login-ability-to-set-a-password-expiry | TENUE | 01/04/2025 : « password expiry […] (eg 6 months) » ; 8 votes (« contraire aux recommandations » est le jugement de la lane, hors page) |
| T4V-36 | non | https://forum.invoiceninja.com/t/permissions-conflict-view-client-permissions-allows-users-to-see-financial-data/12423 | TENUE | 19/01/2023 : « essentially all of the business GROSS revenue » |

## Bilan

| verdict | changeait l'écran | échantillon 20 % | total |
|---|---|---|---|
| TENUE | 66 | 32 | 98 |
| TENUE, citation approximative | 0 | 0 | 0 |
| DÉFORMÉE | 3 | 0 | 3 |
| INTROUVABLE | 0 | 0 | 0 |
| NON ROUVERTE | 5 | 1 | 6 |
| **total** | 74 | 33 | 107 |

Aucune page de l'éditeur n'a refusé ; les 6 NON ROUVERTE sont des fils du forum `www.odoo.com` (403 sur le premier tenté après T1F-44, les autres non retentés). Ces affirmations ne sont ni confirmées ni infirmées.

## À corriger

- **T1F-36** (DÉFORMÉE) : « ServiceTitan annonce (page mise à jour le 16/10/2026) que, dans de prochaines versions, 25 droits « high risk » imposeront automatiquement le MFA ; l'administrateur ne pourra pas le couper tant que le droit est détenu ; colonne « Privileged » sur l'écran MFA. »
- **T4V-23** (DÉFORMÉE) : « Des administrateurs Zendesk demandent, pour les utilisateurs finaux et les « Light Agents » inactifs (3 mois ou plus), une rétrogradation ou suspension automatique, avec confirmation et trace ; aujourd'hui revue à la main un par un. »
- **T4V-25** (DÉFORMÉE) : « Un commentaire (26/03/2024) : une personne de l'équipe administrative s'est retrouvée à un niveau bien plus élevé que celui réglé et a vu des paiements de salaires ; il réclame un journal. » Le « quand et par qui » vient d'un autre commentaire (28/11/2026), à citer à part.

Corrections de date ou de portée sur des lignes TENUES :

- **T4V-2** : le commentaire date du 24/02/2025, pas de 2026.
- **T4V-38** : le dernier commentaire vu est du 30/12/2026 (la ligne dit « 2024-01/2027 »).
- **T2F-4** : le journal détaillé est réservé à la formule Ultimate.
- **T1F-7** : la citation vient de la v19 ; les libellés diffèrent en v18.
- **T2F-44** : Microsoft admet aussi des comptes de secours individuels, en alternative.

---

# Lot B


Pages rouvertes une à une le 01/01/2027 (HTTP 200 pour toutes les pages utilisées). Aucun identifiant NON ROUVERTE.
Échantillon : 10 des 49 identifiants T3F et T4F de la section « Reste » (le 1er, le 6e, le 11e...).

| id | changeait l'écran (oui/non) | URL | verdict | mots exacts de la page ou ce qui manque |
|---|---|---|---|---|
| T3F-1 | oui | https://help.fergus.com/en/articles/10518769-user-permissions | TENUE | « "Copy Permissions From" option » : « Default Permission Profiles » ou « Copy an Existing User's Profile ». |
| T3F-2 | non | https://help.fergus.com/en/articles/10518769-user-permissions | TENUE | « Only Master Admin users can view or edit the Permissions tab [...] will appear greyed out ». |
| T3F-3 | oui | https://help.fergus.com/en/articles/10518769-user-permissions | TENUE | « view and edit cost and markup information across Fergus » (droit « User can see and edit cost and markup »). |
| T3F-5 | oui | https://v2.support.procore.com/product-manuals/permissions-company/tutorials/duplicate-a-project-permissions-template | TENUE | « click the duplicate icon. Enter a name [...] Click Confirm and Duplicate Template. » |
| T3F-7 | oui | https://knowledge.hubspot.com/user-management/create-permission-sets | TENUE | « Up to 100 permission sets can be created. » ; « Start with a template: copy another user's permissions or use a suggested set [...] common roles. » Maj 09/12/2026. Remarque : offres Enterprise seulement. |
| T3F-9 | oui | https://knowledge.hubspot.com/user-management/create-permission-sets | TENUE | « Users with add and edit users permissions can only assign permission sets that include permissions that they themselves have. » |
| T3F-10 | oui | https://kubernetes.io/docs/reference/access-authn-authz/rbac/ | TENUE | « The RBAC API prevents users from escalating privileges by editing roles or role bindings. » Modifiée le 26/08/2026. |
| T3F-11 | oui | https://help.companycam.com/en/articles/14010242-user-permission-roles-explained | TENUE | « Only Admins and Managers can edit User permission roles. [...] but they cannot assign a role higher than their own. » |
| T3F-12 | oui | https://help.companycam.com/en/articles/14010242-user-permission-roles-explained | TENUE | « 4 permission roles: Admin, Manager, Standard, and Restricted », « Best for: ... » pour chacun, tableaux Yes/No. Maj 01/12/2026. |
| T3F-13 | oui | https://doc.toasttab.com/doc/platformguide/adminPermissions.html | TENUE | « you must yourself have an access permission in order to include it in a job or assign it to an employee. » |
| T3F-15 | non | https://support.toasttab.com/en/article/Find-or-Edit-an-Employee-s-POS-Access-Code | TENUE | « You must also have at minimum the same user permissions as the employee whose code you want to view or edit. » (avec le droit 4.9 Employee Info). Maj 30/09/2026. |
| T3F-18 | oui | https://support.google.com/a/answer/9807615?hl=en | TENUE | « You can require more than one admin to review and approve changes to your organization's role assignments » (multi-party approval, activé par un super admin). Maj 17/12/2026. |
| T3F-19 | oui | https://knowledge.workspace.google.com/admin/users/administrator-privilege-definitions?authuser=0 | TENUE | Privilège Users : « Only super admins can change another admin's settings. » Maj 18/12/2026. |
| T3F-20 | oui | https://squareup.com/help/us/en/article/5822-team-permissions | TENUE, citation approximative | Mots exacts : « Any changes made apply to all team members assigned to the permission set. » ; « Remove all active team members from the permission set before deleting it. If a team member is assigned to an inactive permission set, they lose access to Square. » La page dit « inactive », pas « supprimé ». |
| T3F-22 | oui | https://help.salla.sa/article/%D8%A7%D9%84%D8%A3%D8%AF%D9%88%D8%A7%D8%B1-%D8%A7%D9%84%D9%88%D8%B8%D9%8A%D9%81%D9%8A%D8%A9-%D9%81%D9%8A-%D8%A7%D9%84%D9%85%D8%AA%D8%AC%D8%B1/coeeauxerzqwcip9u5x4crri.md | TENUE | « يتم تعيين دور وظيفي واحد لكل موظف » ; « لا يتم حذف الموظفين مباشرة، لكن يجب إعادة تعيين دور » ; « سيتم حذف حسابه بعد 15 يوم ». Maj 29/12/2026. |
| T3F-24 | non | https://www.jibble.io/ar/المساعدة/الأدوار-والأذونات-في-جبِل/ ; https://basecamp.com/2/ownership | TENUE | Jibble : « مالك واحد فقط لكل منشأة، ولا يمكن إزالته أبدًا » ; Basecamp 2 : « An account can only have one user listed as the account owner [...] No one can remove you », transfert par lui-même ou support sur preuve. Basecamp daté 03/01/2024. |
| T3F-25 | oui | https://help.glpi-project.org/faq/fr/glpi/profile_habilitation | DÉFORMÉE | « Définition : ensemble de droits. », « Par défaut 8 profils », « il ne pourra plus se connecter » : exacts. Mais « Pensez à vérifier la liste des utilisateurs concernés » est écrit sous « Cette solution touche tous les utilisateurs du profils », à propos du passage d'un profil en interface standard ou simplifiée, et non de toute modification. |
| T3F-27 | oui | https://community.acumatica.com/low-code-no-code-customizations-or-integrations-291/user-roles-create-import-merge-clean-up-33508?postid=135003 | TENUE | « company size 80 employees [...] 171 User Roles [...] between 8-24 overlapping roles [...] down to 32 roles [...] about 8 weeks [...] ERP admin. » 01/12/2025. |
| T3F-28 | oui | https://documentation.n-able.com/N-central/userguide/Content/User_Management/Role%20Based%20Permissions/role_based_permissions_role_merge.htm | TENUE | « combines all permissions into the new Role [...] No permissions are removed. » ; case « Delete Merged Roles ». |
| T3F-29 | oui | https://corpgovrisk.freshdesk.com/support/solutions/articles/9000259494-merging-roles | TENUE | « The merge is irreversible » ; « If a Role is simply redundant and its data does not need to move to another Role, disable it instead of merging. » 02/09/2026. |
| T3F-30 | oui | https://cnil.fr/fr/securite-gerer-les-habilitations | TENUE | « Réaliser une revue régulière, a minima annuelle, des habilitations afin d’identifier et de supprimer les comptes non utilisés et de réaligner les droits accordés ». 13 mars 2024. |
| T3F-31 | oui | https://cnil.fr/fr/securite-gerer-les-habilitations | TENUE | Sous « Ce qu’il ne faut pas faire » : « Créer ou utiliser des comptes partagés par plusieurs personnes sans tracer ces exceptions aux règles de sécurité, sans les faire valider [...] et sans les revoir régulièrement. » |
| T3F-33 | oui | https://www.ncsc.gov.uk/collection/small-organisations-guide-to-cyber-security/secure-your-important-online-accounts | TENUE | « Make it a habit to review who has access to important accounts every few months, and remove anyone who no longer needs it. » Revue le 21/07/2026. |
| T3F-35 | oui | https://support.atlassian.com/trello/docs/what-is-an-inactive-user/ | TENUE | « We'll label users as inactive if they haven't logged in to Trello for 90 days. » |
| T3F-36 | oui | https://www.techtarget.com/it-strategy/news/366650992/ERP-access-control-debt-can-turn-old-roles-into-current-risk | TENUE | Arjun Jaggi, « applied AI researcher and industry executive » : « It's wrong within about 18 months » ; l'article : éviter « excessive one-off roles ». 23/09/2026. |
| T3F-37 | oui | https://knowledge.hubspot.com/user-management/log-in-as-another-hubspot-user | TENUE | « Super Admins in accounts with two-factor authentication or a passkey » ; « only remain active for 30 minutes » ; courriel à la personne ; journal. Maj 08/11/2026. Remarque : offres Enterprise seulement. |
| T3F-38 | oui | https://knowledge.hubspot.com/user-management/log-in-as-another-hubspot-user | TENUE | « not possible to log in as another user who has Super Admin or Modify billing [...] » ; « it's not possible to edit user permissions » ; « who has not accepted their invite ». |
| T3F-39 | oui | https://forum.gitlab.com/t/user-alert-when-admin-is-impersonating/8704 | TENUE | « impersonating others as a shortcut to asking them to perform the tasks themselves [...] should be informed immediately ». eibhear, 03/07/2017. |
| T3F-40 | oui | https://help.nextcloud.com/t/feature-suggestion-for-impersonate-app-notify-user-provide-reason-notify-execs-etc/93129 | TENUE | « Require “Reason” », « activity log for impersonating admin and impersonated user », « Email user when impersonated ». 24/09/2020. |
| T3F-42 | non | https://info.praxedo.fr/hubfs/Product%20Marketing/Guide%20de%20Param%C3%A9trage%20Praxedo%20Mobile%202026.pdf?hsLang=fr | TENUE | « clique sur l’option “Première connexion ?” » ; « code de vérification vers son adresse email ou numéro de téléphone » ; « Cliquez sur "Réinitialiser le mot de passe" ». |
| T3F-47 | non | https://help.connecteam.com/en/articles/8635332-how-can-i-make-sure-employees-don-t-log-in-as-each-other-on-the-kiosk-app | TENUE | « requiring employees to take a selfie when logging in » ; « selfie security is available on the Expert Plan ». |
| T3F-50 | oui | https://linear.app/docs/security-and-access.md | TENUE | « Security & Access » ; « your current session » ; « Revoke all » ; « Inactive sessions will be automatically expired after 30 days. » ; « Passkeys ». |
| T3F-51 | oui | https://linear.app/docs/security-and-access.md | TENUE | Capture retéléchargée (HTTP 200, 1848x1264) et regardée : colonne centrale étroite, titre et sous-titre gris, Sessions puis Passkeys en cartes, 5 lignes puis « Show all », environ 3 tailles. Le point et aussi le texte « Current session » sont verts. |
| T3F-54 | non | https://help.shopify.com/ar/manual/your-account/users/groups | TENUE | « المجموعات » portent des rôles ; « الإجراءات > تكرار » ; « تعيين مجموعة للمستخدمين بشكل مجمّع ». Remarque : « المجموعات متاحة فقط [...] Shopify Plus », non dit par la lane. |
| T4F-1 | oui | https://help.simplyprint.io/en/article/give-a-member-temporary-access-58a6an/ | TENUE | « Set an end date or a number of days » ; Permanent, 1 year, Until a date, For a number of days. Remarque : offres School et Enterprise seulement. |
| T4F-2 | oui | https://help.simplyprint.io/en/article/give-a-member-temporary-access-58a6an/ | TENUE | « Suspend & keep (the default) » ; « Re-enable access » en un clic ; rappels à 30, 7 et 1 jour ; « The account owner is never affected ». |
| T4F-3 | oui | https://help.simplyprint.io/en/article/give-a-member-temporary-access-58a6an/ | TENUE | « the Access expires column [...] and a red Access expired badge ». |
| T4F-6 | oui | https://help.simplyprint.io/en/article/cleaning-up-and-removing-users-from-your-account-1e2a42y/ | TENUE | « inactive for 3, 6, 12, or 24 months, or a custom number of days » ; « never logged in » ; aperçu ; « at least one substantive filter ». Maj 26/06/2026. |
| T4F-9 | oui | https://learn.microsoft.com/en-us/entra/id-governance/privileged-identity-management/pim-how-to-add-role-to-user | TENUE | « Use this option with temporary or contract workers » ; la dernière affectation active de Global Administrator « will remain ». |
| T4F-10 | non | https://support.microsoft.com/en-us/sharepoint/admin/manage-guest-expiration-for-a-site | DÉFORMÉE | Bandeau « 2 to 3 weeks before », courriel « once per week » aux « Site collection admins » : exacts. La prolongation n'est pas « en un geste » : Settings > Site permissions > Manage > choisir la personne > Extend > « Yes, extend ». |
| T4F-14 | oui | https://docs.reonic.com/docs/en/settings-company-user-teams | TENUE | « Use External user for partners or sub-contractors who should see only assigned projects. » ; « marks external users with an External tag ». Maj 28/12/2026. |
| T4F-15 | oui | https://docs.reonic.com/docs/en/settings-company-user-teams | TENUE | « A locked row explains why it cannot be enabled ». |
| T4F-16 | oui | https://docs.reonic.com/docs/en/settings-company-user-teams | TENUE | « filter by Role, Permissions, Rights, External user or Archived ». |
| T4F-17 | oui | https://docs.reonic.com/docs/en/settings-company-user-teams | TENUE | « Both actions sign the user out immediately. » |
| T4F-18 | oui | https://docs.reonic.com/docs/en/settings-company-user-teams | TENUE | « words such as contact, info, sales, request or planning can show a warning that the account should belong to a person. » |
| T4F-19 | oui | https://docs.reonic.com/docs/en/settings-company-user-teams | TENUE | « create a user under their own email address [...] before archiving the leaver » ; « The email field on Profile is locked ». |
| T4F-20 | oui | https://help.gosolo.io/administration-adding-and-deleting-deactivating-users | TENUE | « DO NOT replace one user's name with another [...] would make the new user appear to have been responsible ». 09/12/2024. |
| T4F-21 | oui | https://www.nocrm.io/help/manage-users | TENUE | « Changing the email address is not the recommended way. » |
| T4F-22 | oui | https://www.nocrm.io/help/manage-users | TENUE | « Resetting a password signs the user out of all their desktop and mobile devices and clears their current password. » |
| T4F-23 | oui | https://www.nocrm.io/help/manage-users ; https://www.nocrm.io/help/two-factor-authentication | TENUE | « Deactivate two-factor authentication » ; page 6 : « contact an admin [...] They can deactivate it for you », 18/12/2026. |
| T4F-24 | oui | https://www.nocrm.io/help/manage-users | TENUE | « Choose what happens to their leads: assign them to another user, move them to Unassigned leads, or decide later. » |
| T4F-25 | oui | https://support.circleci.com/en/articles/15427514-what-happens-to-my-active-sessions-when-i-reset-my-password | TENUE | OAuth : « will remain active until they expire or are explicitly revoked » ; « Review your active API tokens ». 17/11/2026. |
| T4F-26 | oui | https://linear.app/docs/invite-members.md | TENUE | « suspended or converted to a guest? The API tokens will be revoked and invalidated. » |
| T4F-27 | oui | https://jira.atlassian.com/browse/ACCESS-1816 | DÉFORMÉE | Faits exacts (jetons non révoqués, 401, option demandée, 3 votes, 30/04/2024 au 14/08/2026 ; la page s'affiche sous la clé AX-684). Le rôle affirmé ne tient pas : le texte parle des administrateurs à la troisième personne (« some Org administrators can be concerned ») et cite des journaux « in Atlassian backend logs » ; rien ne dit que le rapporteur est un administrateur. |
| T4F-29 | oui | https://support.ramp.com/new-sign-in-notifications | TENUE | Appareil, IP, ville, heure ; « valid for 48 hours » ; « cannot be disabled » ; non envoyé pour « SAML SSO, passkey, or email OTP » (envoyé pour Google OAuth). |
| T4F-30 | oui | https://support.ramp.com/new-sign-in-notifications | TENUE | « Select Sign out and reset password (recommended) » ; navigation privée, VPN. |
| T4F-31 | non | https://support.payfit.com/en/articles/73141 | TENUE | « only available once you've enabled SMS or OTP authentication » ; « Remind me later ». |
| T4F-33 | oui | https://help.lexware.de/de-form/articles/548445-die-anmeldung-in-zwei-schritten-zwei-faktor-authentifizierung | TENUE | « Für die nächsten 90 Tage in diesem Browser nicht mehr nachfragen. » ; « ... aller gemerkten Geräte und Browser widerrufen » ; « EINEN NEUEN ERSATZCODE GENERIEREN ». 01/09/2026. |
| T4F-34 | oui | https://help.lexware.de/de-form/articles/880193-haufige-fragen-zum-steuerberater-zugang | TENUE | « Individuelle Benutzerrechte lassen sich für den Steuerberater-Zugang nicht vergeben. » 27/10/2026. |
| T4F-35 | oui | https://help.lexware.de/de-form/articles/880193-haufige-fragen-zum-steuerberater-zugang | TENUE | « alle Anmeldungen und Aktivitäten » journalisées ; paie « separat frei » ; « Zusammenarbeit beenden » ; « kann nur die Steuerkanzlei selbst löschen ». |
| T4F-36 | oui | https://help.lexware.de/de-form/articles/548789-benutzer-und-berechtigungen-verwalten | TENUE | « Jeder Benutzer kann eine oder mehrere [...] Berechtigungen haben » (cinq décrites) ; « kurz unter jeder Berechtigung erläutert » ; section « Noch nicht bestätigte Benutzer ». 01/09/2026. |
| T4F-37 | oui | https://www.holded.com/users-roles | DÉFORMÉE | La citation « No purchase prices, margins or financial data. » (Warehouse) est exacte. « Chacun avec ce qu'il ne voit pas » est faux : Admin (« Full access »), Accountant et Team member n'ont pas de phrase « No ... » ; seuls Sales (« No view of accounting or the bank ») et Warehouse en ont une (Team member : « only their own information »). |
| T4F-38 | oui | https://www.holded.com/users-roles | TENUE | Initiales, nom, « Active » / « Invitation sent », rôle ; « Module / View / Create / Edit / Delete / Export ». |
| T4F-39 | oui | https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N292157.html | TENUE | « Base Role », « Compare To », « Only Show Differences », export .CSV/.XLSX (droit « Bulk Manage Roles » requis). |
| T4F-43 | non | https://attio.com/help/reference/workspace-settings-billing/manage-members-and-admins.md | TENUE | « one of two access levels » (Admin, Member), équipes ; « The Usage tab shows where a team is referenced [...] Review it before changing ». |
| T4F-44 | oui | https://attio.com/help/reference/workspace-settings-billing/manage-members-and-admins.md | TENUE | « If you are not an admin [...] see who the admins are [...] This helps you know who to contact ». |
| T4F-49 | non | https://www.qoyod.com/knowledge-base/%d8%a7%d9%84%d8%aa%d8%ad%d9%83%d9%85-%d8%a8%d8%b5%d9%84%d8%a7%d8%ad%d9%8a%d8%a7%d8%aa-%d8%a7%d9%84%d9%85%d8%b3%d8%aa%d8%ae%d8%af%d9%85%d9%8a%d9%86-%d9%88%d8%a5%d8%af/ | TENUE | « هناك صلاحيات مرتبطة بـ المستخدم نفسه » ; القراءة، الإنشاء، الحذف، الموافقة ; المواقع، حسابات الدفع، « الحد الأعلى لنسبة الخصم ». L'adresse du fichier était tronquée : article retrouvé par 2 recherches limitées à retrouver la page. |
| T4F-50 | oui | https://doc.weclapp.com/knowledgebase/wie-funktioniert-die-berechtigungsverwaltung | TENUE | « wenn du direkt die Löschen Berechtigung vergibst, wird automatisch Lesen und Anlegen/Bearbeiten mit vergeben » ; rôle et licence, « Warnungs-Icons ». |

## Bilan

| verdict | changeait l'écran | échantillon 20 % | total |
|---|---|---|---|
| TENUE | 54 | 9 | 63 |
| TENUE, citation approximative | 1 | 0 | 1 |
| DÉFORMÉE | 3 | 1 | 4 |
| INTROUVABLE | 0 | 0 | 0 |
| NON ROUVERTE | 0 | 0 | 0 |
| Total | 58 | 10 | 68 |

Les dates que les pages affichaient et qui ont été contrôlées concordent ; les dates « non datée / n.r. / n.d. » n'ont pas été cherchées plus loin. Aucun point du lot n'était marqué « (résumé) ».

## À corriger

- **T3F-25** (GLPI). Formulation juste : « Profil = ensemble de droits ; 8 profils par défaut ; avant de changer le type d'interface d'un profil (ce qui touche tous ses utilisateurs), vérifier l'onglet Utilisateurs ; un compte à qui on retire son seul profil ne pourra plus se connecter. »
- **T4F-10** (SharePoint). Formulation juste : « Accès invité qui expire ; bandeau 2 à 3 semaines avant, courriel hebdomadaire aux administrateurs du site ; la prolongation se fait depuis Site permissions > Guest Expiration (sélectionner, Extend, confirmer). » Retirer « en un geste ».
- **T4F-27** (Atlassian). Formulation juste : même contenu, rôle de l'auteur « non dit (demande publique) » et non « utilisateur (administrateur) ».
- **T4F-37** (Holded). Formulation juste : « Rôles prêts par métier (Admin, comptable, commercial, magasin, membre) ; les descriptions du commercial et du magasin disent ce qu'ils ne voient pas. »

Remarques facultatives (verdict inchangé) : fonctions réservées à certaines offres non signalées par les lanes (T3F-7, T3F-37 et T3F-38 : HubSpot Enterprise ; T3F-54 : Shopify Plus ; T4F-1 à T4F-3 : SimplyPrint School et Enterprise pour l'accès temporaire).

---

# Lot C


Contrôle du 01/01/2027. Chaque page a été retéléchargée avec `ouvrir.sh` dans cette session (toutes en HTTP 200) et lue en texte ; aucune recherche web, aucune image regardée (les lanes S n'ont aucun point « capture vue »). « non » dans la 2e colonne = échantillon de 20 % (1er, 6e, 11e… de chaque fichier de lane dans « Reste »).

| id | changeait l'écran | URL | verdict | mots exacts de la page ou ce qui manque |
|---|---|---|---|---|
|T1S-01|oui|https://pages.nist.gov/800-63-4/sp800-63b.html|TENUE|§3.1.1.2 Password Verifiers : « SHALL require passwords that are used as a single-factor authentication mechanism to be a minimum of 15 characters in length » ; 8 si partie d'un MFA (même alinéa).|
|T1S-02|oui|https://pages.nist.gov/800-63-4/sp800-63b.html|TENUE|§3.1.1.2, al. 6 : « SHALL NOT require subscribers to change passwords periodically. However, verifiers SHALL force a change if there is evidence that the authenticator has been compromised. » Al. 5 : pas de règle de composition.|
|T1S-03|oui|https://pages.nist.gov/800-63-4/sp800-63b.html|TENUE|§3.1.1.2 : « Verifiers SHALL allow the use of password managers and autofill functionality. » Le collage est seulement « SHOULD ».|
|T1S-04|oui|https://pages.nist.gov/800-63-4/sp800-63b.html|TENUE|Mot pour mot : « Offer the option to display text during entry, as masked text entry is error-prone. » Réserve : section 8 (usability), déclarée informative par le document ; ce n'est pas une obligation.|
|T1S-08|oui|https://pages.nist.gov/800-63-4/sp800-63b.html|TENUE|« Prompt users to save their work before a fixed reauthentication timeout occurs, regardless of user activity. » Même réserve : section 8, informative.|
|T1S-09|oui|https://pages.nist.gov/800-63-4/sp800-63b.html|TENUE|§3.1.1.2 : motif du refus obligatoire (« SHALL provide the reason for rejection »), « Verifiers SHALL offer guidance to the subscriber », pas de questions secrètes (al. 8).|
|T1S-10|oui|https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html|TENUE|Section « Authentication Responses » : « an application must respond with a generic error message regardless of whether » mot de passe faux, compte absent, compte verrouillé ou désactivé. La même section ajoute que la décision peut dépendre de la criticité de l'application.|
|T1S-12|oui|https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html|TENUE|« Return a consistent message for both existent and non-existent accounts. » ; « Single use and expire » ; « Don't automatically log the user in » ; « Ask the user if they want to invalidate all of their existing sessions, or invalidate the sessions automatically » ; courriel d'information.|
|T1S-15|oui|https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html|TENUE|« Solutions that work for a corporate application where all the staff know each other… » ; « single-use recovery codes » est une des méthodes proposées. La page dit « application d'entreprise », pas « petite structure ».|
|T1S-18|oui|https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html|TENUE|« periodically review permissions in the system for "privilege creep" » ; section « Deny by Default ».|
|T1S-19|oui|https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html|TENUE|Les deux citations sont exactes. Réserve : « role explosion » figure sous le point « Speed » (en-têtes HTTP trop gros, latence), pas comme un défaut d'administration ou d'ergonomie.|
|T1S-20|oui|https://www.w3.org/WAI/WCAG22/Understanding/accessible-authentication-minimum.html|TENUE|Page : si le remplissage ou le copier-coller est bloqué, « the page would fail this criterion unless an alternative is provided » ; figure 3 : six champs où le collage ne remplit que le premier.|
|T1S-21|oui|https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html|TENUE|2.5.8 : « at least 24 by 24 CSS pixels », avec exceptions dont l'espacement (cercle de 24 px). « Grille de cases serrées » est une application de la lane.|
|T1S-22|oui|https://www.w3.org/WAI/tutorials/tables/two-headers/|TENUE|« the relationship between the headers and data cells becomes quickly ambiguous. For such tables, use the <th> element… and the scope attribute ».|
|T1S-23|oui|https://www.w3.org/WAI/ARIA/apg/patterns/checkbox/|TENUE|« tri-state checkboxes… third state known as partially checked » ; aria-checked « mixed ».|
|T1S-26|oui|https://www.ncsc.gov.uk/collection/passwords/updating-your-approach|TENUE|« Throttling is preferred » ; « If using lockout, allow users between 5 and 10 login attempts before locking out accounts. » ; « Don't enforce regular password expiry » ; MFA pour les comptes à privilèges. Page relue le 19 November 2018.|
|T1S-27|oui|https://www.nngroup.com/articles/checklist-registration-login/|TENUE|04/06/2017 : « almost twice as much time than on the desktop » ; « we recommend masking the password by default and presenting users with a Show password checkbox » ; ne pas faire taper deux fois.|
|T1S-33|oui|https://design-system.service.gov.uk/patterns/passwords/|TENUE|gc : « Always allow users to copy and paste in password fields. », autocomplete current-password / new-password. gp : « set a minimum length of at least 8 characters », « do not set a maximum length ». URL gc : https://design-system.service.gov.uk/components/password-input/|
|T1S-34|oui|https://design-system.service.gov.uk/components/password-input/|TENUE|Bouton « Show » avec aria-label="Show password".|
|T1S-36|oui|https://carbondesignsystem.com/patterns/login-pattern/|TENUE|« When the password input appears in place of the username input, all of the spatial relationships remain the same… prevents an awkward resizing or jumping » ; « Do not put alternate login buttons between the username input and the primary button. »|
|T1S-41|oui|https://docs.stripe.com/get-started/account/teams/roles|TENUE|« Be cautious of conflicts and unintended authority. » ; IAM Administrator : rien hors gestion des accès, ne peut pas attribuer Administrator / Super Administrator. Réserve importante, omise : « They can also remove any user, including Administrators and Super Administrators. »|
|T1S-43|oui|https://support.google.com/a/answer/2406043?hl=en|TENUE|« Check if the role already exists. » ; « Review the privileges and click Create Role. » ; « a user with a custom admin role can never make changes to your or any other administrator account. »|
|T1S-44|oui|https://docs.github.com/en/organizations/managing-peoples-access-to-your-organization-with-roles/about-custom-organization-roles|DÉFORMÉE|« You can create a role that includes permissions for organization settings, a base role for repository access, or both. » Le rôle de base est facultatif (obligatoire seulement pour ajouter des droits de dépôt) ; c'est un rôle prédéfini de dépôt, pas la copie d'un rôle. La 2e phrase est exacte (« only choose an additional permission if it's not already included in the base repository role »).|
|T1S-47|oui|https://linear.app/docs/login-methods|TENUE|Lien ou code par courriel, Google, clé d'accès ; « can login through any method to ensure they have access to these settings and prevent lockouts for other users ». Les restrictions de méthodes sont réservées aux offres Business et Enterprise.|
|T1S-51|oui|https://www.nngroup.com/articles/data-tables/|TENUE|03/04/2022 : « Freeze header rows and header columns (if the table is larger than the screen). » ; « Borders, zebra striping, and hover-triggered highlighting ».|
|T1S-53|oui|https://www.nngroup.com/articles/confirmation-dialog/|TENUE|« if you warn people too much, they stop paying attention » ; boutons qui résument l'action ; « do try your best to offer undo ». 2018, relu 07/08/2026.|
|T2S-13|oui|https://cdn.nca.gov.sa/ar/identity_and_access_management_policy_template_v1.0-ar.pdf|TENUE|Tableau : 5 essais, 30 minutes, déblocage manuel par l'administrateur ; 7-1-1 session 15 min au plus (recommandé) ; 8-1-1 comptes inutilisés désactivés sous 90 jours (recommandé) ; 6-1-1 comptes partagés interdits ; revue trimestrielle des identités sur systèmes sensibles. Le même modèle impose aussi un changement de mot de passe tous les 45 jours.|
|T2S-16|oui|https://www.patternfly.org/components/login-page/design-guidelines|TENUE|Liste numérotée : titre, langue (facultatif), champs, Show/Hide, case, « Log in », réseaux sociaux, inscription, mot de passe oublié ; « Try to limit the total number of additional fields to three or less ».|
|T2S-17|oui|https://www.patternfly.org/components/login-page/design-guidelines|TENUE|« logging back in should bring the user back to the page they were on prior to being logged out. » Rien sur la conservation d'une saisie non enregistrée.|
|T2S-18|oui|https://www.patternfly.org/components/login-page/design-guidelines|TENUE|Popover « Caps lock is on » au clic ; erreurs sous le champ ; section « Server-side errors » : « the password field should be cleared » ; « form doesn't jump ».|
|T2S-19|oui|https://www.patternfly.org/components/login-page/design-guidelines|TENUE|« Your account is now locked. Contact your administrator for access. » ; « If your application doesn't require this level of security, additional messages can be used. »|
|T2S-21|oui|https://learn.microsoft.com/en-us/entra/identity/authentication/howto-password-smart-lockout|TENUE|« Smart lockout tracks the last three bad password hashes… » ; un administrateur peut déverrouiller sans attendre. Mis à jour le 2026-06-05.|
|T2S-22|oui|https://learn.microsoft.com/en-us/entra/identity/authentication/concepts-azure-multi-factor-authentication-prompts-session-lifetime|TENUE|« it can backfire » ; « rolling window of 90 days » ; « any violation of IT policies revokes the session ». 2025-03-04.|
|T2S-24|oui|https://faculty.cc.gatech.edu/~mbailey/publications/usesec20_2fa.pdf|TENUE|« eliminating 70% of 2FA events » ; « UCB users spend about 32% less time on 2FA per year » (coupures après 15-30 min). Le 32 % compare deux universités, pas un avant/après.|
|T2S-25|oui|https://faculty.cc.gatech.edu/~mbailey/publications/usesec20_2fa.pdf|TENUE|« more than one in twenty 2FA ceremonies did not end successfully » ; Setup/Enrollment 34.40% des tickets 2FA codés ; « telephony-2FA is the most error-prone » ; Locked Out 0.31% (UIUC) / 0.06% (UCB).|
|T2S-30|oui|https://fidoalliance.org/wp-content/uploads/2026/10/Passkey-Index-October-2026.pdf|TENUE|10/2026 : « Passkey sign-ins succeed more often than traditional MFA sign-ins (93% vs 78%) » ; « 15 consumer relying parties », données déclarées et confidentielles.|
|T2S-31|oui|https://www.usenix.org/node/311985|TENUE|Résumé du poster (page lue, pas le PDF) : « the passkey user experience varies significantly » ; « problematic, consistent design patterns ».|
|T2S-32|oui|https://web.dev/articles/sms-otp-form|TENUE|type="text", inputmode="numeric", autocomplete="one-time-code". La page ne traite que le code reçu par SMS ; la suggestion automatique du clavier ne vaut pas pour un code TOTP d'application. Dernière mise à jour 2020-12-09.|
|T2S-35|oui|https://gitlab.com/gitlab-org/gitlab/-/issues/434080|TENUE|Ticket citant Pajamas : « A feature is hidden when the user shouldn't have access to it due to a lack of permissions. » Confirmé aussi sur https://design.gitlab.com/usability/feature-management.|
|T2S-36|oui|https://design.gitlab.com/usability/feature-management|TENUE|« Exposing a message to explain why a feature is not available is preferable to disabling the feature. » Nuance : la page préfère remplacer le bouton par un message plutôt que le griser.|
|T2S-37|oui|https://smashingmagazine.com/2024/05/hidden-vs-disabled-ux/|TENUE|21/05/2024 : « E.g., due to permissions, access controls, safety, and security » sous « Hide it » ; « never hide buttons or key filters by default ».|
|T2S-38|oui|https://design-histories.education.gov.uk/connect-families-to-support/designing-no-access|TENUE|30/05/2023 : deux pages (401, 403), chacune « suggests who they should contact » ; « do not make it very easy for users to find out how they get access ».|
|T2S-39|oui|https://support.atlassian.com/jira-cloud-administration/docs/use-the-jira-admin-helper|TENUE|« can help you figure out why a user can or can't see a certain work item » ; saisie utilisateur + ticket + droit.|
|T2S-40|oui|https://help.smartsuite.com/en/articles/10697648-view-as-a-user|TENUE|Barre bleue « Viewing as: », croix de sortie, liste des membres avec rôle ; « saved under your own account, not theirs ». Vérifié le 31 Oct 2026.|
|T2S-41|oui|https://help.quickbase.com/docs/testing-as-a-role-or-a-user.md|TENUE|29/04/2026 : message en en-tête et au menu ; en mode rôle les changements sont appliqués, en mode utilisateur interdits ; « Mobile web preview ».|
|T2S-42|oui|https://wordpress.org/plugins/view-admin-as/|TENUE|« Temporarily change your own capabilities (non-destructively) » ; vue par rôle ou utilisateur ; lien de retour sur une page 403. Pas une lecture seule (préférences modifiables ; module « Role manager » permanent).|
|T2S-43|oui|https://docs.uipress.co/role-editor/features|TENUE|Liste latérale avec « User count », droits en « Collapsible sections » avec « Capability count » et « Select All », recherche, « Sticky footer bar ».|
|T2S-44|oui|https://docs.uipress.co/role-editor/features|TENUE|« Red background… Always visible for Administrator » ; confirmation avec « Explains lockout risk ».|
|T2S-48|oui|https://meta.discourse.org/t/can-users-see-which-permissions-they-have/104145|DÉFORMÉE|Aucune explication au survol dans le fil : « it's grayed and when I mouse-over you get a [:no_entry_sign:] cursor » puis « Yes, it does have the “disabled” style, which I recognize as such. Using a tablet, I have no “mouseover”. » La vue des droits côté groupes est bien confirmée (25/10/2021).|
|T1S-05|non|https://pages.nist.gov/800-63-4/sp800-63b.html|TENUE|« Provide clear, meaningful feedback on the number of remaining allowed attempts. For rate limiting…, inform users how long they have to wait until the next attempt. » (section 8, informative).|
|T1S-14|non|https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html|TENUE|« 15-30 minutes for low risk applications » ; « between 4 and 8 hours » pour un employé de bureau ; « enforce both timeouts server-side ».|
|T1S-29|non|https://www.nngroup.com/articles/passwordless-accounts/|TENUE|25/06/2023 : « 76% of the respondents said they save their passwords on their phones », « 17% use a third-party password manager » ; progrès avec la biométrie.|
|T1S-35|non|https://carbondesignsystem.com/patterns/login-pattern/|TENUE|Bouton « Continue », SSO ou mot de passe ; « Incorrect IBMid or password. Try again. » ; « Clarify what is being remembered ».|
|T1S-42|non|https://knowledge.hubspot.com/user-management/create-permission-sets|TENUE|09/12/2026 : modèle ou copie, onglet « Review », « only assign permission sets that include permissions that they themselves have », « will override an individual's permissions ».|
|T1S-50|non|https://www.csd.cmu.edu/sites/default/files/phd-thesis/CMU-CS-08-143.pdf|TENUE|2008, 36 participants : « a 100% accuracy rate versus a 6% accuracy rate » ; « 70% reduction in time-to-task-completion » ; droits de fichiers Windows.|
|T2S-01|non|https://messervices.cyber.gouv.fr/documents-guides/anssi-guide-authentification_multifacteur_et_mots_de_passe.pdf|TENUE|R21, tableau 3 (jeu de 90 caractères) : « Entre 9 et 11 », « Entre 12 et 14 », « Au moins 15 ». v2.0 du 08/10/2021, date lue dans le PDF.|
|T2S-06|non|https://messervices.cyber.gouv.fr/documents-guides/anssi-guide-authentification_multifacteur_et_mots_de_passe.pdf|TENUE|R12 et le paragraphe qui précède : « quelques minutes tout au plus » (bancaire), « plusieurs heures » (Kerberos, réseau interne) ; aucun chiffre général.|
|T2S-11|non|https://www.cndp.ma/wp-content/uploads/2023/01/fiche_CNDP_NET_PC_fr.pdf|TENUE|« au moins huit caractères » (majuscules, minuscules, chiffres, signes), « Changez périodiquement vos mots de passe », fermer ou verrouiller les sessions non utilisées. La fiche déconseille aussi la mémorisation des mots de passe par le navigateur.|
|T2S-23|non|https://learn.microsoft.com/en-us/entra/identity/authentication/concepts-azure-multi-factor-authentication-prompts-session-lifetime|TENUE|« 1 to 365 days » ; préférer Sign-in frequency (P1/P2) ou « remain signed in » (Free / 365 Apps). La partie CIS reste « (résumé) », non vérifiée.|
|T2S-33|non|https://www.zuko.io/blog/should-you-use-confirm-password-on-your-forms-and-websites-case-study|TENUE|« 56.3% increase in form conversions » ; réinitialisations « steady at 10% » ; d'autres changements de page dans le même essai.|

## Bilan

| verdict | changeait l'écran | échantillon 20 % |
|---|---|---|
|TENUE|47|11|
|TENUE, citation approximative|0|0|
|DÉFORMÉE|2|0|
|INTROUVABLE|0|0|
|NON ROUVERTE|0|0|
|Total|49|11|

## À corriger

- **T1S-44** (GitHub). Formulation juste : « Un rôle d'organisation personnalisé réunit des droits sur les réglages de l'organisation, un rôle de base d'accès aux dépôts, ou les deux ; pour ajouter des droits de dépôt il faut un rôle de base, et un droit déjà compris dans la base n'est pas reproposé. » N'appuie pas « un nouveau rôle part toujours d'une copie » (R-51) : ce n'est ni obligatoire ni une copie.
- **T2S-48** (Discourse). Formulation juste : « Sur tablette il n'y a pas de survol : le curseur « interdit » censé signaler le bouton grisé n'apparaît pas ; l'utilisateur reconnaît le style grisé et propose plutôt de ne pas montrer un bouton inopérant, ou d'afficher au clic qu'il faut demander à rejoindre le groupe ; une vue des droits a été ajoutée ensuite côté groupes. » Aucune explication au survol n'est en cause (R-67 s'appuie sur ce point).

### Réserves (verdict TENUE, mais à ne pas surinterpréter dans les exigences)

- **T1S-41** : le même rôle Stripe « IAM Administrator » peut retirer tout utilisateur, administrateurs et super-administrateurs compris. Stripe n'appuie donc pas « on ne touche pas un compte plus puissant que soi » (R-76, ligne ASEC10) ; il appuie seulement « on n'attribue pas un rôle supérieur ».
- **T1S-19** : « role explosion » est, chez OWASP, un argument de performance (taille des en-têtes), pas d'ergonomie d'administration (R-52).
- **T1S-04, T1S-05, T1S-08** : section 8 de NIST 800-63B-4, informative ; ne pas écrire « NIST exige ». Cela touche aussi la ligne ASEC14 du brouillon (« NIST demande de dire l'attente et les essais restants » : c'est un conseil d'ergonomie, pas une obligation, donc « Écart avec NIST » est trop fort).
- **T2S-32** : web.dev parle du code par SMS seulement (R-19 vise le TOTP) ; `inputmode="numeric"` reste utile, la proposition automatique du code n'est pas établie pour une application TOTP.
- **T2S-36** : Pajamas préfère un message à la place du bouton plutôt qu'un bouton grisé avec explication (R-67).

---

# Lot D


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

---

# Lot E


Tous les identifiants T3F-* et T4F-* absents du tableau du lot B. Pages rouvertes le 01/01/2027 avec `ouvrir.sh`, toutes en HTTP 200. Aucun identifiant NON ROUVERTE. Aucun point marqué « (résumé) » dans ce lot.

| id | changeait l'écran (oui/non) | URL | verdict | mots exacts de la page ou ce qui manque |
|---|---|---|---|---|
| T3F-4 | non | https://help.fergus.com/en/articles/10518769-user-permissions | TENUE | « ask them to refresh the page on web, or fully close and reopen the Fergus Go app. If they still don't see the change, ask them to log out and log back in. » La déconnexion est le second recours. |
| T3F-6 | non | https://support.procore.com/products/online/user-guide/company-level/permissions/tutorials/create-a-project-permissions-template | TENUE | « 'None', 'Read Only', 'Standard', or 'Admin' access to each project level tool » ; modèles « quickly assign permissions to users ». |
| T3F-8 | non | https://knowledge.hubspot.com/user-management/create-permission-sets | TENUE | « Assigning a permission set will override an individual's permissions. » Maj 09/12/2026. (Offres Enterprise, voir lot B.) |
| T3F-14 | non | https://doc.toasttab.com/doc/platformguide/adminPermissions.html | TENUE | « Typically, you do not assign access permissions to individual employees. Instead, you group a set of access permissions into a job ». |
| T3F-16 | non | https://support.toasttab.com/en/article/Find-or-Edit-an-Employee-s-POS-Access-Code | TENUE | « unique three-to-eight digit number » ; « no two employees at the same location can share the same code » ; pointage et ouverture du terminal. Maj 30/09/2026. |
| T3F-17 | non | https://support.airtable.com/docs/workspace-permissions | TENUE | « Invite users at the same or below your permission level » ; « Only Owners can grant owner permissions » ; « We recommend having 2 workspace Owners when managing a larger team ». Portée : espace de travail. |
| T3F-21 | non | https://squareup.com/help/us/en/article/5822-team-permissions | TENUE | « Team passcode does not support the ability to track sales, time, or activity by a team member. » |
| T3F-23 | non | https://www.jibble.io/ar/المساعدة/الأدوار-والأذونات-في-جبِل/ | TENUE | « تنطبق الصلاحيات الفردية فقط على أدوار المسؤول والمدير وتكون متاحة فقط في الخطة الاحترافية » ; rôles المالك، المسؤول، المدير، العضو. |
| T3F-26 | non | https://help.servicetitan.com/commercial/docs/understanding-employee-and-technician-permission-roles.md | TENUE | « By default, ... CAN / CANNOT » ; « Role Actions > Reset to ServiceTitan defaults ». Maj 13/11/2026, page marquée « stale: true ». |
| T3F-32 | non | https://cnil.fr/fr/securite-gerer-les-habilitations | TENUE | « Faire valider toute demande d’habilitation par un responsable (ex. : supérieur hiérarchique, chef de projet). » 13 mars 2024. |
| T3F-34 | non | https://learn.microsoft.com/en-us/entra/id-governance/access-reviews-overview | TENUE | « weekly, monthly, quarterly or annually » ; « requires Microsoft Entra ID Governance or Microsoft Entra Suite subscriptions » (certaines capacités avec P2). 12/03/2026. |
| T3F-41 | non | https://meta.discourse.org/t/the-impersonated-user-should-be-notified-that-they-are-being-impersonated/116933 | TENUE | Mikitos (« basic user ») demande avis et journal ; sam : « This would provide a false sense of security. » 06/05/2019. La page du fil ne dit pas son rôle ; https://www.discourse.org/team (ouverte, HTTP 200) : « Sam Saffron, Co-founder, CEO ». |
| T3F-43 | non | https://info.praxedo.fr/hubfs/Product%20Marketing/Guide%20de%20Param%C3%A9trage%20Praxedo%20Mobile%202026.pdf?hsLang=fr | TENUE | « vous pouvez définir l’email de l’administrateur du compte » ; colonne « À ÉVITER ABSOLUMENT » : « Email de l'administrateur partagé entre plusieurs techniciens ». La contradiction ne joue que si l'adresse sert à plusieurs techniciens. |
| T3F-44 | non | https://info.praxedo.fr/hubfs/Product%20Marketing/Guide%20de%20Param%C3%A9trage%20Praxedo%20Mobile%202026.pdf?hsLang=fr | TENUE | « Vous pouvez associer un profil à plusieurs techniciens » ; « Associer à tous les techniciens » ; « Le technicien doit actualiser son profil pour récupérer les nouveaux droits » (bouton « Actualiser mon profil »). |
| T3F-45 | non | https://support.organilog.com/en/articles/6444790-user-roles-and-permissions-in-organilog-mobile-app | TENUE | « The accounting and non-access roles do not allow logging on to the mobile application. » 29/01/2023. |
| T3F-46 | non | https://help.connecteam.com/en/articles/6135619-the-kiosk-app ; https://help.connecteam.com/en/articles/8635332-how-can-i-make-sure-employees-don-t-log-in-as-each-other-on-the-kiosk-app | TENUE | « personal Kiosk Code (a 4-digit PIN) » ; « Yes, keep me logged in within 15 seconds ». Maj 03/11/2026. (Déconnexion automatique : offre Advanced.) |
| T3F-48 | non | https://intercom.help/1place/en/articles/18149512-pin-and-shared-device-faq | TENUE | « It locks after 3 minutes » ; « PINs are set separately on each device » ; effacé après trois erreurs (aussi à la déconnexion complète et à l'expiration) ; « Can I switch users when we're offline? No. » 17/11/2026. |
| T3F-49 | non | https://apps.odoo.com/apps/modules/20.0/mdx_shared_login | TENUE | « Everybody works with the access rights of the shared user, so it does not give each employee their own rights ». |
| T3F-52 | non | https://linear.app/docs/members-roles.md | TENUE | « Suspended users lose all access immediately » ; web, mobile et clés personnelles rejetés, applications OAuth révoquées (les intégrations installées au niveau de l'espace continuent). |
| T3F-53 | non | https://infos.ebp.com/hubfs/Fiches%20produits/Fiche%20Produits%20Maroc/FP-GC-ELITE-MA-0625.pdf | TENUE | « Gestion des droits : par utilisateur, groupe d’utilisateur, colonne et valeur » (fiche édition Maroc). |
| T4F-4 | non | https://help.simplyprint.io/en/article/workgroups-layering-extra-access-on-top-of-a-members-role-qjypld/ | TENUE | « exactly one user group » ; « any number of workgroups » ; « Workgroups only ever add » ; dates de début et de fin ; ne peuvent pas gérer les utilisateurs. (Offres School et Enterprise.) |
| T4F-5 | non | https://help.simplyprint.io/en/article/workgroups-layering-extra-access-on-top-of-a-members-role-qjypld/ | TENUE | « groups called "Teacher (with laser)" and "Student - robotics + design lab", which multiply every time a new combination appears. » |
| T4F-7 | non | https://help.simplyprint.io/en/article/cleaning-up-and-removing-users-from-your-account-1e2a42y/ | TENUE | « (minimum 30) » ; « the account owner gets a summary email [...] so cleanups never happen silently. » Maj 26/06/2026. |
| T4F-8 | non | https://help.simplyprint.io/en/article/managing-your-users-the-users-page-15hfca/ | TENUE | « a bulk-action bar appears with options like Set group, Set temporary access, Export and remove. » Maj 11/11/2026. |
| T4F-11 | non | https://developers.luccasoftware.com/api-reference/legacy/directory/guides/delegation.md | TENUE | « only during manager's holidays, this is the default strategy » ; « permanently » ; « from date to date » ; porte sur la validation des demandes. API « legacy ». |
| T4F-12 | non | https://discuss.frappe.io/t/is-there-a-delegation-of-authority-feature-available-in-frappe-erpnext/165773 | TENUE | « There’s nothing like this out of the box, and it would be complex to implement ». 13/11/2026. |
| T4F-13 | non | https://www.odoo.com/forum/help-1/how-can-i-create-a-temporary-user-that-loses-access-automatically-on-a-specific-date-183371 | TENUE | « you can make that with simple customization [...] date field [...] automation action » pour rendre le compte inactif. Les métadonnées de la page datent la question du 17/02/2021 (la lane dit n.r.). |
| T4F-28 | non | https://support.jobnimbus.com/invite-your-team | TENUE | « The next time the deactivated user tries to load a new page [...] or the page refreshes, they will automatically be logged out. This applies to both the mobile app and the web app. » |
| T4F-32 | non | https://support.google.com/a/answer/13529161 | TENUE | « you need to turn on skip passwords [...] Your users then need to turn on skip passwords and add a passkey » ; « doesn't deactivate or remove the user's existing password ». La page est datée du 17/12/2026 (la lane dit n.r.). |
| T4F-40 | non | https://community.atlassian.com/forums/discussion/3170853/how-to-remove-roles-that-are-confirmed-to-be-unused-in-jira-cloud | DÉFORMÉE | Les rôles peuvent servir à plusieurs endroits (réponse Trudy P Claspill) et Petru Simion (vendeur d'un module) écrit « Native Jira Cloud doesn’t give you an easy, global way to see ». Mais la même page dit le contraire dans une autre réponse (Karan Sachdev) : « Site Optimiser [...] There’s a separate report for space role usage », avec recommandations de nettoyage. La lane l'omet. |
| T4F-41 | non | https://help.close.com/docs/roles-permissions | TENUE | « You can assign them to any user, but you can’t edit them. » ; « Creating and editing custom roles is only available on the Scale plan. » (duplication comprise). |
| T4F-42 | non | https://close.com/changelog/new-and-updated-security-features | TENUE | « The new Security page puts every access control in one place. » SSO, double facteur imposable aux connexions par mot de passe, accès du support. 13/10/2026. |
| T4F-45 | non | https://attio.com/help/reference/account-settings/signing-into-attio.md | TENUE | « Google account or with your email address and a temporary password » (« valid for one hour ») ; « Each session shows its country, IP address, client [...] and when it was last active ». SSO aussi, sur offres payantes. |
| T4F-46 | non | https://support.copper.com/en/articles/8823472-invite-a-new-user | TENUE | « By default any user can invite a new user to Copper if a seat is available. » ; case réservée aux admins et propriétaires. 01/04/2026. |
| T4F-47 | non | https://linear.app/docs/invite-members.md | TENUE | « All members of a workspace on the Free plan are considered an Admin, thus anyone can send invitations ». |
| T4F-48 | non | https://support.copper.com/en/articles/8823473-remove-a-user | TENUE | « any records they own will become unassigned. We recommend using a bulk edits to re-assign » avant de supprimer. 07/02/2024. |
| T4F-51 | non | https://support.jobnimbus.com/why-can-my-team-members-with-limited-access-see-contacts-and-jobs-they-are-not-assigned-to | TENUE | « If the Workflow's Access is set to Everyone [...] any member of the team will have access to view those records, regardless of their individually assigned profile. » |
| T4F-52 | non | https://support.focus.teamleader.eu/hc/en-150/articles/25696084959377-Strengthen-your-Teamleader-Focus-security | TENUE | « Set a period for automatic logout after inactivity » ; « You can also enforce MFA » ; « Only grant them to users who truly need them. » |
| T4F-53 | non | https://www.odoo.com/documentation/20.0/ar/applications/general/users.html | TENUE | Cases cochées puis « أرشفة » ; « يظهر زر إرسال تعليمات إعادة تعيين كلمة المرور فقط إذا كان المستخدم قد أكد [...] وإلا، يظهر زر إعادة إرسال بريد الدعوة » ; « إلغاء الأجهزة ». Page /20.0/ar. |

## Bilan

Aucun point du lot ne changeait l'écran ; il ne s'agit pas d'un échantillon mais de tout le reste des deux lanes (39 identifiants).

| verdict | changeait l'écran | reste des lanes | total |
|---|---|---|---|
| TENUE | 0 | 38 | 38 |
| TENUE, citation approximative | 0 | 0 | 0 |
| DÉFORMÉE | 0 | 1 | 1 |
| INTROUVABLE | 0 | 0 | 0 |
| NON ROUVERTE | 0 | 0 | 0 |
| Total | 0 | 39 | 39 |

## À corriger

- **T4F-40** (forum Atlassian). Formulation juste : « Avant de supprimer un rôle, vérifier où il est référencé (la suppression est irréversible). Sur l'existence d'une vue globale native, le fil se contredit : une réponse signale un rapport d'usage des rôles d'espace (Site Optimiser), un vendeur de module dit qu'il n'y a pas de vue globale simple. »

Remarques facultatives (verdict inchangé) : T3F-4, la déconnexion n'est que le second recours ; T3F-43, la contradiction est limitée à l'adresse partagée entre plusieurs techniciens ; T4F-13, question de 2021 ; T4F-4, T3F-46 et T3F-8, fonctions réservées à certaines offres.

---

# Lot F


Contrôle du 01/01/2027. Pages rouvertes par `ouvrir.sh` ; captures retéléchargées et regardées. Aucune recherche web. Lot : les 60 identifiants T5F/T5S/T5V de « Affirmations qui changent l'écran (tours 5 à 7) » et 7 identifiants du « Reste » (un sur cinq des 31 du lot : 1er, 6e, 11e, 16e, 21e, 26e, 31e).

| id | changeait l'écran (oui/non) | URL | verdict | mots exacts de la page ou ce qui manque |
|---|---|---|---|---|
| T5F-1 | oui | https://help.loyverse.com/help/how-manage-access-rights-employees | TENUE | "The owner has all the possible rights, which cannot be changed." ; "four preset roles: Owner, Administrator, Manager, and Cashier" ; "+ Add role". |
| T5F-2 | non (20 %) | https://help.loyverse.com/help/how-manage-access-rights-employees | TENUE | "a one-time access is granted to the employee who does not have access to the function." |
| T5F-3 | oui | https://help.loyverse.com/help/how-manage-access-rights-employees | TENUE | Deux blocs POS / Back office ; "View cost of items" présent des deux côtés, avec une phrase. |
| T5F-5 | oui | https://docs.helpscout.com/article/15-user-roles-and-settings | TENUE | "4 different user roles" ; "A red link to Reset to defaults will appear..." ; "Plus and Pro plan Account Owners can use custom permissions". Mise à jour le 04/12/2026. |
| T5F-6 | oui | https://docs.helpscout.com/article/17-create-and-manage-user-accounts | TENUE | "Send an invite email? defaults to on ... you can toggle it off" ; "Invite expired", "Invite email not yet sent", "at least ten times". 05/12/2026. |
| T5F-7 | oui | https://docs.helpscout.com/article/17-create-and-manage-user-accounts | TENUE | "Administrators in Help Scout are unable to manually reset user passwords." ; "Active Sessions Shows all active login sessions". |
| T5F-8 | oui | https://docs.helpscout.com/article/907-- | TENUE | "Administrators can require 2FA" ; "Recovery Codes" ; "Enter a backup number to text" ; "Help Scout support cannot make changes to your authorization settings." 05/12/2026. |
| T5F-9 | oui | https://docs.helpscout.com/article/15-user-roles-and-settings | TENUE | "initiate a password reset to the Account Owner's email address ... then log in ... and transfer ownership" (accès à la boîte à demander à l'informatique). |
| T5F-10 | oui | https://www.kimai.org/documentation/permissions.html | TENUE | "create new ones" ; "access is granted as soon as one of these roles own the permission" ; "A few permissions for system-admins cannot be changed ... appear in a warning color". Version 2.79.0. |
| T5F-11 | oui | https://kimai.org/documentation/users.html | TENUE | "changing the email address and then using 'password forgotten' allows to take over the account." précédé de "SECURITY ALERT". |
| T5F-12 | oui | https://kimai.org/documentation/users.html | TENUE | "can only be changed by users who hold an equal or higher role." ; "The logged-in user cannot deactivate his own profile." |
| T5F-13 | oui | https://kimai.org/documentation/users.html | TENUE | "all other logged-in browser sessions ... are logged out, including Remember me logins" ; "A password change does not revoke API tokens" ; "Request new password". |
| T5F-15 | oui | https://admin-docs.zammad.org/en/latest/settings/security/two-factor.html | TENUE | "they will not be able to do any work before they set up at least one two-factor method." ; codes de secours ; "reset one 2FA method or reset all". |
| T5F-17 | oui | https://docs.tryton.org/7.6/server/modules/res/design.html | TENUE | "cannot be deleted, only deactivated" ; "limit login attempts from IP addresses and networks" ; "device cookie ... trusted and untrusted devices". |
| T5F-18 | oui | https://help.skello.io/en/articles/3322800-how-to-access-my-skello-account-or-reset-my-password | TENUE | "at least 8 characters ... 1 uppercase ..." ; "a maximum of one email per minute" ; "ten requests in 24 hours" ; "Check that the employee is not archived". Date affichée "Updated yesterday". |
| T5F-19 | oui | https://guide.combohr.com/en/articles/12840282-how-to-invite-an-employee-to-join-combo | TENUE | "Le lien d'invitation est valable 48h." ; "Chaque nouvel envoi annule l'e-mail précédent" ; prérequis « Le salarié peut accéder à son compte Combo ». 10 novembre 2026. |
| T5F-20 | oui | https://guide.combohr.com/en/articles/12840282-how-to-invite-an-employee-to-join-combo | TENUE | "Ne créez pas un nouveau profil pour ce salarié : cela génèrerait un doublon." (cas : compte Combo déjà actif, par exemple dans une autre structure). |
| T5F-21 | oui | https://helpdesk.bitrix24.com/open/24127540/ | TENUE | "the role with more permissions will apply" ; Clone role ; Show/hide roles ; recherche ; "User's items / User department's items / All items" ; choisir un employé montre ses rôles. 05/10/2026. |
| T5F-22 | oui | https://learn.microsoft.com/en-us/dynamics365/business-central/ui-define-granular-permissions | TENUE | "only through another related object that the user has full access to" ; exemple Sales-Post modifiant Sales Line. |
| T5F-24 | oui | https://learn.microsoft.com/en-us/dynamics365/business-central/ui-define-granular-permissions | TENUE | "you might want to be notified if the name or content of the original permission set changes in a future version" (option, jeux "System"). |
| T5F-25 | non (20 %) | https://learn.microsoft.com/en-us/dynamics365/business-central/ui-define-granular-permissions | TENUE | "If a permission is in both an included and excluded permission set, the permission is excluded." ; profils réglés à part. |
| T5F-27 | oui | https://learn.microsoft.com/en-us/dynamics365/business-central/ui-how-users-permissions | TENUE | "the user can't sign in and active sessions for the user are stopped." ; "After a user signs in to Business Central online, you can't delete the user." 02/11/2026. |
| T5F-28 | oui | https://www.openproject.org/docs/system-admin-guide/users-permissions/users/ | TENUE | Filtre Status (Active, Registered, Locked, Invited) ; les comptes par statut sont sur la capture du filtre (openproject_system_guide_users_filter_status, revue : "active (52)...") ; "Reset failed logins" ; "Send invitation", "Delete user invitations" ; "Enforce password change on next login". |
| T5F-29 | oui | https://www.infomaniak.com/fr/support/faq/1440/comprendre-role-et-droits-des-utilisateurs-dune-organisation | TENUE | Trois rôles (Représentant légal, Administrateur, Utilisateur) en puces "Peut gérer..." ; autorisation des "rappels de facturation". 10/12/2026. |
| T5F-30 | oui | https://help.crisp.chat/en/article/how-do-i-invite-other-agents-to-my-inbox-1rsgzkh | TENUE | "connects a teammate's personal Crisp account to your workspace" ; "pending invitations count toward ... operator limit" ; "Keep the invitation link private." 28/12/2026. |
| T5F-31 | oui | https://help.crisp.chat/en/article/how-to-enable-two-factor-authentication-13jtmw6 | TENUE | "Crisp can enforce 2FA only once all current operators have enabled it." ; "green padlock" ; SMS de secours ; "Send a photo of your ID". |
| T5F-33 | oui | https://help.front.com/en/articles/2082 | TENUE | "Block ... reversible" / "Delete ... cannot be reversed" ; "automatically logged out" ; conversations des boîtes partagées "unassigned". 28/08/2026. (La suppression détruit aussi les données de la boîte individuelle.) |
| T5F-35 | oui | https://clockify.me/help/users/inviting-users | TENUE | "Resend an invite email" ; "Revoke invite" ; "log in and accept the invite via the bell notification". |
| T5F-36 | oui | https://snipe-it.readme.io/docs/two-factor-authentication | TENUE | "Disabled / Selective / Required" ; "reset the two-factor secret ... new QR configuration the next time they login". |
| T5F-37 | oui | https://help.glpi-project.org/documentation/modules/configuration/general/security.md | TENUE | "Password expiration notice time" ; "Delay before account deactivation" ; "Validity period of the password initialization token". |
| T5F-38 | oui | https://help.salla.sa/article/إدارة-حساب-المتجر/a170hu8mccsvrs2k54w12cn2 | TENUE | "سيصلك رمز التحقق على رقم الجوال المسجل في المتجر." ; "بما في ذلك الجهاز الحالي" ; "يتطلب تأكيد تسجيل الخروج من جميع الأجهزة إدخال كلمة المرور". La page porte une date : 15 septembre 2026 (la lane dit « n.d. »). |
| T5F-39 | oui | https://docs.suitecrm.com/8.x/user/getting-started/two-factor-authentication/ | TENUE | "must be enabled by your system administrator" ; "ten recovery codes" à usage unique ; "System administrators can also disable Two-Factor Authentication on behalf of a user." |
| T5F-41 | oui | https://support.toggl.com/access-rights-and-privileges | TENUE | "six user access levels" ; "Granular permissions for viewing billable rates & labor costs can also be given to individual users with the \"Member\" role." |
| T5F-42 | non (20 %) | https://x-series-support.lightspeedhq.com/hc/en-us/articles/25534180030619-User-switching-permissions-and-user-barcodes | NON ROUVERTE | HTTP 403. Marqué « (résumé) » par la lane : ne fonde rien. |
| T5S-1 | oui | https://www.openproject.org/docs/system-admin-guide/users-permissions/roles-permissions/ | TENUE | "click the info icon (i) next to the name of a role" ; "grouped by module. Each module shows the number of permissions and can be expanded or collapsed." Capture "preview" revue : "Project 16", "Edit role permissions". |
| T5S-2 | oui | https://www.openproject.org/docs/system-admin-guide/users-permissions/roles-permissions/ | TENUE | "All other users can preview the permissions of the roles they have themselves." |
| T5S-3 | oui | https://www.openproject.org/docs/system-admin-guide/users-permissions/roles-permissions/ | TENUE | Capture revue : "This role is still attributed to 2 members:", deux noms, Cancel / Delete. Page : "After you confirm, the role is removed from all members". |
| T5S-4 | oui | https://docs.mautic.org/en/latest/users_roles/managing_roles.html | TENUE | Capture mautic-roles.png revue : domaines à gauche avec "(0 / 14)" etc., cases à droite. |
| T5S-5 | oui | https://docs.helpscout.com/article/15-user-roles-and-settings | TENUE | "A red link to Reset to defaults will appear below the list of permissions if any permission is not on its default setting." |
| T5S-6 | oui | https://docs.helpscout.com/article/15-user-roles-and-settings | TENUE | Capture revue (image référencée par la page) : cartes Docs / General / Inbox, colonnes Admin / User / Light user, points gris, barre avec "Save" grisé. |
| T5S-7 | oui | https://designsystem.digital.gov/templates/authentication-pages/sign-in/ | TENUE | "Keep the submit action available while users complete the form." |
| T5S-8 | oui | https://reitermk.github.io/papers/2009/CHI.pdf | TENUE | "policy management systems could require users to document a policy change ... before the change was accepted". 2009. |
| T5S-9 | oui | https://reitermk.github.io/papers/2009/CHI.pdf | TENUE | "the system automatically sends out updates when the policy changes and implementers can indicate that they want to receive updates" (recommandation des auteurs, pour les « policy implementers » interrogés). |
| T5S-10 | oui | https://reitermk.github.io/papers/2009/CHI.pdf | TENUE | "All four implementers who mentioned it felt that it was a bad idea." (deux groupes responsables) ; "None of the implementers like exceptions and four of them attempt to ban exceptions". Personnel universitaire et de laboratoire, pas de PME. |
| T5S-11 | oui | https://cups.cs.cmu.edu/soups/2005/2005posters/20-reeder.pdf | TENUE | "Salmon vastly outperformed XP in accuracy" ; "24 participants". 2005 d'après l'adresse. |
| T5S-12 | oui | https://www.usenix.org/system/files/conference/usenixsecurity12/sec12-final209.pdf | TENUE | "Only passwords created in the presence of the two stringent meters with visual bars were cracked at a significantly lower rate" ; "None of the conditions approximating meters we observed in the wild significantly increased cracking resistance" ; "annoying". Lire « de façon significative » (la lane l'omet dans la première moitié). |
| T5S-13 | oui | https://docs.superoffice.com/en/learn/getting-started/login.html | TENUE | Capture revue : compte en champ grisé, deux champs, cinq segments verts sans mot. (Le texte de la page dit que SuperOffice indique si le mot de passe est fort ou faible.) |
| T5S-14 | oui | https://www.kimai.org/documentation/users.html | TENUE | "The old password keeps working until the user has set the new one." |
| T5S-15 | oui | https://www.kimai.org/documentation/permissions.html | TENUE | "SECURITY ALERT - ..." suivi du risque. |
| T5S-18 | oui | https://www.metabase.com/learn/metabase-basics/administration/permissions/collection-permissions | TENUE | Capture revue : Administrators grisé "Curate" ; All Users "No access" (rouge) ; Canoes "Curate" (vert) ; Sailboats "View" (jaune). |
| T5S-19 | oui | https://www.metabase.com/learn/metabase-basics/administration/permissions/collection-permissions | TENUE | Capture revue : tuile remplacée par une icône de clés, sans texte. |
| T5S-20 | oui | https://cloudscape.design/patterns/general/disabled-and-read-only-states/ | TENUE | "Use one sentence to describe what is disabled and the reason." ; seconde phrase pour la suite. Publié le 11 juillet 2024. |
| T5S-21 | oui | https://admin-docs.zammad.org/en/latest/manage/roles/index.html | TENUE | "Roles can't be deleted, only set to inactive." ; "This note is used as explanation in the add/edit user dialog." |
| T5S-22 | oui | https://support.kommo.com/docs/set-permissions.md | DÉFORMÉE | Le texte donne bien "Red / Orange / Blue / Green" et "Save as role" (mis à jour le 29/12/2026), et la capture montre les curseurs et la légende. Mais « chaque case est un curseur à quatre crans » est faux : la colonne CREATE n'a que deux positions (Denied / Allowed). |
| T5S-23 | oui | https://docs.espocrm.com/administration/roles-management/ | TENUE | "a more permissive rule will have a higher priority over a less permissive" ; "By default, Users have minimal access levels restricting almost everything." |
| T5S-24 | oui | https://support.hubstaff.com/password-reset-and-change-password/ | TENUE | "Requesting a new reset email will expire the previous request." |
| T5S-25 | oui | https://docs.mautic.org/en/latest/users_roles/managing_users.html | TENUE | "Select a Role" + e-mail ; "The link expires after 48 hours. If you invite the same Email address again, any earlier invitation ... stops working." Et (managing_roles) "By default, Mautic creates new Users with the Administrator Role with full system access. You can change that when manually creating a User". |
| T5V-1 | oui | https://play.google.com/store/apps/details?id=com.servicetitan.mobile&hl=en&gl=US | TENUE | "It logs me out randomly and then won't allow me to log back in." ; patron, 3 heures de support. December 17, 2026. |
| T5V-2 | oui | https://play.google.com/store/apps/details?id=com.servicetitan.mobile&hl=en&gl=US | TENUE | "it's extremely easy to get locked into a loop of not being able to sign in" ; "we use this app/service for work". November 13, 2026. |
| T5V-5 | non (20 %) | https://apps.apple.com/ca/app/odoo/id1272543640?see-all=reviews | TENUE | "Keeps telling me HTTP error 303" (2022-11-08) ; réinscription redemandée sur le site web. |
| T5V-6 | oui | https://apps.apple.com/ca/app/odoo/id1272543640?see-all=reviews | TENUE | Alan Wu 2020-12-10 : "users should be able to log in with all allowed methods" ; second auteur 2022-04-06 : "Is it possible to login with Google ?". |
| T5V-11 | non (20 %) | https://www.askamanager.org/2018/10/my-boss-took-away-the-tools-i-need-for-my-job-coworkers-on-speakerphone-and-more.html | TENUE | "a co-worker punishes them by removing their access to our system (disabling their user accounts)." ; "I manage three interns". 25/10/2018. |
| T5V-16 | non (20 %) | https://askamanager.org/2017/07/update-telling-my-company-to-revoke-my-it-access-during-our-legal-dispute.html | TENUE | Introduction : "on unpaid leave ... had discovered that they hadn't revoked her high-level IT access". 21 juillet 2017. |
| T5V-20 | oui | https://www.accountingweb.co.uk/node/190583 | TENUE | "We have never needed to root through to identify a person's actions other than asking everyone, who was responsible for x." Le même auteur : "only had one team e-mail". 09/03/2021. |
| T5V-21 | oui | https://www.accountingweb.co.uk/node/190583 | DÉFORMÉE | La phrase existe ("I see the merit in having generic logins, you don't always want the client ... to know who has or hasn't been working on their books"), mais son auteur venait de recommander un identifiant par personne ("its much simpler to each have your own login") et elle se termine par "As if anyone would farm it out to a junior ....." : concession ironique, pas une défense de l'identifiant générique. |
| T5V-22 | oui | https://techcommunity.microsoft.com/discussions/access/i-demand-urgent-help-with-locked-business-account/4569047 | TENUE | "The Authenticator app connected to my company's administrator account stopped working." ; "THE AUTHENTICATOR REQUIRES THE AUTHENTICATOR TO LOG IN." Oct 30, 2026. |
| T5V-24 | non (20 %) | https://apps.apple.com/us/app/deputy-shift-schedules/id477070330?see-all=reviews | TENUE | "Now I have no way to delete the calendar it left behind" (10/21/2019, emploi saisonnier). La suite du même avis dit que le support Deputy va fournir la marche à suivre. |

## Bilan

| verdict | changeait l'écran | échantillon 20 % |
|---|---|---|
| TENUE | 58 | 6 |
| TENUE, citation approximative | 0 | 0 |
| DÉFORMÉE | 2 | 0 |
| INTROUVABLE | 0 | 0 |
| NON ROUVERTE | 0 | 1 |
| total | 60 | 7 |

## À corriger

- **T5S-22** (DÉFORMÉE, détail) : « Kommo : un curseur vertical par case ; quatre crans (refusé, si responsable, équipe, autorisé) pour voir, modifier, supprimer, exporter, deux seulement pour créer ; légende en mots en fin de ligne ; le texte annonce rouge, orange, bleu, vert ; lien « Save as role ». » L'usage fait en R-55 (le niveau ne se lit pas qu'au cran ou à la couleur) reste fondé.
- **T5V-21** (DÉFORMÉE) : à retirer comme défense de l'identifiant générique. Formulation juste : « un membre du forum, qui recommande un identifiant par personne, concède avec ironie qu'un identifiant générique cacherait au client qui a fait le travail ». La contradiction de R-18 ne repose plus que sur T5V-20 ; la ligne « Identifiant commun défendu par des praticiens (T5V-20, T5V-21) » et le contre-argument de la lane voix sont à réduire à un seul praticien.

Précisions mineures (sans changement de verdict) : T5F-38, la page Salla est datée du 15 septembre 2026 et non « n.d. » ; T5S-12, écrire « de façon significative » ; T5V-24, le même avis indique qu'une solution du support est attendue.

---

# Lot G


Fait le 01/01/2027 (date UTC de la session). Listes : `roles-exigences-complement.md`, « Affirmations qui changent l'écran (tours 5 à 7) » (tout le lot) et « Reste » (1er, 6e, 11e… du lot dans l'ordre du fichier).
Chaque page a été rouverte par `ouvrir.sh` : toutes ont répondu HTTP 200. Les deux points « capture vue » (T6S-19, T6S-21) ont eu leur image retéléchargée et regardée. Aucune recherche web.

| id | changeait l'écran | URL | verdict | mots exacts de la page ou ce qui manque |
|---|---|---|---|---|
| T6F-1 | oui | https://help.fleetio.com/en_US/user-roles-permissions | TENUE | « Full - The user will have every permission available for the selected module and any permission we add for that module in the future. » Date 03/12/2026 confirmée. |
| T6F-2 | oui | https://help.fleetio.com/en_US/user-roles-permissions | TENUE | Colonne Users, dates de création et de dernière modification, copie, rôle par défaut présélectionné ; « A Role can only be deleted if there are no Users assigned to it. » |
| T6F-3 | oui | https://help.fleetio.com/en_US/invite-users-or-resend-invitations | TENUE | « delay it until a later time » ; états Unconfirmed puis Invited ; « invitations expire after 14 days » ; renvoi en lot. Date 30/10/2026. |
| T6F-4 | oui | https://help.fleetio.com/en_US/user-management-overview | TENUE | « An Administrator can only grant another Administrator access to the settings they themselves have permission to access. » (la règle vise les administrateurs entre eux) ; Record Sets distincts des rôles. Date 29/04/2026. |
| T6F-5 | oui | https://docs.retool.com/permissions/guides/manage-users | TENUE | « Pending status until they accept », lien 7 jours, « Revoke invite », « can notify admins about users who might need access ». |
| T6F-6 | oui | https://docs.retool.com/permissions/guides/manage-users | TENUE | « Copy reset password link », « Disable user », onglet « Object permissions » en lecture seule avec la source (droits sur les objets : applications, ressources, workflows, agents). |
| T6F-7 | oui | https://docs.retool.com/org-users/guides/two-factor-authentication | TENUE | 2FA OTP ou FIDO2 imposable, à la connexion suivante ; réinitialisation par un admin ; « FIDO 2FA is not supported in Retool mobile apps. » |
| T6F-8 | oui | https://sevdesk.de/addons-benutzer/ | TENUE | « Die Berechtigungen sind überwiegend in die Navigationspunkte unterteilt. Entferne einen Haken und der Menüpunkt erscheint beim jeweiligen Benutzer nicht im System. » (utilisateurs : module payant). |
| T6F-9 | oui | https://support.doorloop.com/en/articles/6505776-users-and-user-roles | TENUE | Rôles par défaut modifiables ; « If you're asked to confirm it's you, enter the verification code you receive » (conditionnel, la lane dit bien « peut être demandé »). |
| T6F-10 | non (20 %) | https://help.sesamehr.com/en_US/manage-access-to-employee-data | TENUE | « Settings are applied per role, not per individual. » Voir et modifier réglés par donnée. © 2024. |
| T6F-11 | oui | https://help.salla.sa/article/%D8%A5%D8%AF%D8%A7%D8%B1%D8%A9-%D9%85%D9%88%D8%B8%D9%81%D9%8A-%D8%A7%D9%84%D9%85%D8%AA%D8%AC%D8%B1/rv0afs2hf4d4y935vf1vmbpp.md | TENUE | Courriel ou lien à copier (SMS, WhatsApp) ; « الرابط يعمل خلال 7 أيام فقط ». Date 29/12/2026. |
| T6F-12 | oui | https://help.salla.sa/article/%D8%A5%D8%AF%D8%A7%D8%B1%D8%A9-%D9%85%D9%88%D8%B8%D9%81%D9%8A-%D8%A7%D9%84%D9%85%D8%AA%D8%AC%D8%B1/rv0afs2hf4d4y935vf1vmbpp.md | TENUE | « الموظف سجل دخول وينتظر موافقتك للدخول إلى حسابه » ; accepter ou refuser. La page dit aussi, plus haut, que tout inscrit par lien apparaît non activé et doit être passé à « مفعل » : l'accord ne vise pas seulement le tiers. |
| T6F-16 | oui | https://docs.softr.io/add-and-manage-users/users-menu.md | TENUE | « Not invited, Invited, Activated or Deactivated », « last seen », « Invite later », « You can't create, see or reset a user's password for them. » Date 28/12/2026. |
| T6F-17 | oui | https://docs.softr.io/apps/access-overview | TENUE | Vue unique par audience et groupe ; « Use Preview as » ; « Do it again after every change to permissions ». |
| T6F-19 | oui | https://directus.io/docs/guides/auth/access-control | TENUE | « Applying policies is additive » ; « All public permissions are off by default » ; statut Invited ; liste d'IP par politique ; « You need at least one user in an administrator role. » |
| T6F-20 | non (20 %) | https://docs.budibase.com/docs/user-roles | TENUE | Rôle personnalisé : « Set its inherited role and base permissions. » ; les rangs supérieurs voient les inférieurs. |
| T6F-22 | oui | https://www.sumup.com/en-gb/running-business/management/managing-teams-pos-access-effectively/ | TENUE | « Explain what they can do, what requires approval and who to contact when something unusual happens. » DATE À CORRIGER : la page dit « Published • 19/12/2025 | Updated • 08/10/2026 » en format britannique, soit le 8 octobre 2026 (et non « 10/08/2026 », lu en français comme le 10 août). |
| T6F-24 | oui | https://www.rippling.com/platform/permissions | TENUE | « Permission profiles are attached to attributes, not people. When someone's permissions are about to change, you'll see what they're gaining—and losing—access to. » (page commerciale). |
| T6F-25 | oui | https://www.zoho.com/en-ng/inventory/help/settings/users.html | TENUE | Rôles prêts et personnalisés, restriction par lieu, « Mark as Inactive », « At least one active admin must remain in the organization. », Super Admin unique et transférable. |
| T6F-28 | non (20 %) | https://academy.creatio.com/documents?id=2452 | TENUE | IP par utilisateur ou rôle, permission d'exemption ; « Set up the IP ranges for roles and users first, then turn on the setting. This way, a half-finished setup doesn't lock anyone out. » |
| T6F-29 | oui | https://community.acumatica.com/manufacturing-89/restricting-login-access-strictly-to-company-ip-on-premises-network-saas-hosted-37453 | TENUE | Réponse de Steve Milner (consultant) : « On 2026 R1 it's per user only. There's no company-wide or role-level setting » ; « keep one admin account unrestricted until it works ». Question du 23/10/2026. |
| T6F-31 | oui | https://supportcenter.mycase.com/en/articles/9369841-multi-factor-authentication | TENUE | « the firm admin should confirm that the person they are speaking to is an actual employee » ; deux admins recommandés ; « Remember this device for 30 days ». Date 21/10/2025. |
| T6F-32 | oui | https://help.simplybook.me/index.php/Adding_other_users_to_the_system | DÉFORMÉE | La page ne décrit pas « quatre niveaux » mais sept : Admin, Senior Employee, Junior Employee, Viewer, Operator POS, Doorman, Lab tester. Le reste tient : « we do not allow to delete the default administrator » ; « it will not be possible to reuse the same login for another user » ; « set first password » puis envoi optionnel. |
| T6F-33 | oui | https://intercom.help/appointmed/de/articles/2635048-benutzer-anlegen-und-verwalten | TENUE | Invitation pour fixer le mot de passe, « Passwort zurücksetzen » par le Praxis Manager, suppression « kann nicht rückgängig gemacht werden » ; restent « Rechnungen und Belege » et « Patienten und Dokumentationseinträge ». |
| T6F-34 | oui | https://jumpcloud.com/support/users-access-requests | TENUE | « Why do you need access to this resource? » ; durée pour certaines ressources ; approbateur ; décision par courriel. |
| T6F-35 | oui | https://ideas.gohighlevel.com/users-permissions/p/roles-permissions-changing-automatically-with-new-features-creating-a-management | TENUE | « permissions are automatically being enabled across existing roles without the account owner being notified » (23/08/2025) ; confirmation d'un second auteur (27/08/2025). |
| T6F-36 | oui | https://community-forums.domo.com/main/discussion/70872/new-grants-for-custom-roles-default-to-disabled | TENUE | « would NOT be automatically applied to users in a custom role ». |
| T6F-37 | oui | https://community.theforeman.org/t/how-to-add-a-permission-to-existing-role/4146 | TENUE | « We do not want to add permissions back when roles are modified by administrators. Therefore users need to add the permissions themselves. » 22/06/2015. |
| T6F-38 | oui | https://bugzilla.redhat.com/show_bug.cgi?id=1435007 | TENUE | « we don't plan to add new permission to roles created by users ». Le verrouillage des rôles fournis est annoncé au futur (« will be locked ») en 2017 ; le ticket est clos par erratum en 2018. |
| T6F-39 | oui | https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_1522333898.html | DÉFORMÉE | La citation est coupée avant sa limite : « Custom roles created in your NetSuite account aren't automatically updated with the employee permissions introduced by Advanced Employee Permissions. » Elle vaut pour cette fonction précise, pas pour tout droit nouveau. |
| T6F-40 | oui | https://grafana.com/whats-new/2026-10-02-role-managers-can-revoke-access-they-do-not-hold/ | TENUE | « you can revoke access without holding the permissions being removed » ; « Assigning a new role still requires you to hold its permissions. » Date 02/10/2026 (via les API de contrôle d'accès). |
| T6S-1 | oui | https://www.csd.cmu.edu/sites/default/files/phd-thesis/CMU-CS-12-141.pdf | TENUE | « …proximity displays with comprehensive permission information that could be easily glanced at were better able to identify access-control policy errors. » (site de partage de photos, 2012). |
| T6S-2 | oui | https://www.csd.cmu.edu/sites/default/files/phd-thesis/CMU-CS-12-141.pdf | TENUE | « …showed no improvement over those who saw permission settings only on a secondary interface. » (résumé de la thèse ; visés : icônes seules ou trop grossier, sur le côté, historique des visites). |
| T6S-3 | oui | https://www.csd.cmu.edu/sites/default/files/phd-thesis/CMU-CS-12-141.pdf | TENUE | « The researcher also observed that trying to comprehend the implemented policy by quickly glancing at the grid was challenging. » La liste retenue garde des icônes, avec des phrases. |
| T6S-4 | oui | https://cups.cs.cmu.edu/courses/ups-sp16/26-access-control.pdf | TENUE | 36 participants, 20 tâches ; petite politique : « Change complex » 61 % contre 0 % ; « Change simple » 89 % contre 94 % ; le cours demande si l'effet vient de la grille, de la règle de conflit ou des deux. |
| T6S-5 | oui | https://cups.cs.cmu.edu/soups/2012/proceedings/a14_Krishnan.pdf | DÉFORMÉE | 87/95 contre 68/95 ne portent que sur les tâches 1 à 5 (19 étudiants par interface). La tâche 6, écartée de ce total, donne l'inverse : « users of get/setfacl are significantly more accurate than those of askfacl » (cas d'un réglage par défaut pour tous, que l'interface « résultat voulu » ne sait pas dire d'un mot). |
| T6S-6 | oui | https://www.pdl.cmu.edu/ftp/Storage/CHI2010.pdf | TENUE | « a-priori policy specification is often insufficient » ; 33 personnes, 15 foyers ; création de règles à la demande proposée. 2010. |
| T6S-7 | oui | https://www.usenix.org/conference/usenixsecurity23/presentation/shen-bingyu-logging | DÉFORMÉE | Il s'agit de messages de JOURNAL pour administrateurs système (« log messages … to guide sysadmins »), pas de messages de refus à l'écran. Citation exacte : « SECLOG can reduce the number of insecure fixes from 27 to 1 » (n=32, six problèmes). |
| T6S-8 | oui | https://www.cyber.gc.ca/en/guidance/implement-access-control-and-authorization | TENUE | « provide users with a unique individual account. Avoid using shared accounts. » Page « Small and Medium Organizations », 2019-09-06. |
| T6S-9 | non (20 %) | https://cyber.gc.ca/en/guidance/securing-access-controls-volunteer-based-organization-itsm30010 | TENUE | « Restrict logon hours for users' accounts based on volunteers' schedules » (2022-01-17). |
| T6S-10 | oui | https://cyber.gc.ca/en/guidance/securing-access-controls-volunteer-based-organization-itsm30010 | TENUE | « Lock accounts after 3 to 5 attempts. » « Enable ability to unlock accounts only by administration. » |
| T6S-11 | oui | https://cyber.gc.ca/en/guidance/securing-access-controls-volunteer-based-organization-itsm30010 | TENUE | « account creation templates », dates d'expiration, « Review accounts periodically and acquire manager approval ». |
| T6S-12 | oui | https://www.cisecurity.org/controls/access-control-management | TENUE | « create, assign, manage, and revoke access credentials and privileges for user, administrator, and service accounts » (page du contrôle 6 ; non datée). |
| T6S-13 | oui | https://design-system.service.gov.uk/patterns/confirm-a-phone-number/ | TENUE | Titre « Check your phone », un champ, « Not received a text message? », « Give a time limit of 15 minutes ». |
| T6S-14 | oui | https://design-system.service.gov.uk/patterns/confirm-a-phone-number/ | DÉFORMÉE | La vérification et le changement de numéro par ce lien valent à la CRÉATION du compte. À la connexion : « Do not allow the user to change the number when they're signing in. » et « Do not reveal the mobile number you sent it to. » |
| T6S-15 | oui | https://design.visa.com/patterns/one-time-passcode/ | TENUE | Libellé, champ, bouton et renvoi « required » ; « Don't Mask the OTP digits » ; ne pas exposer numéro ou courriel ; « limit new code requests to three attempts ». |
| T6S-16 | oui | https://www.saasframe.io/patterns/code-input | TENUE | 26 exemples, mise à jour de septembre 2026 ; destination dite et modifiable ; cases ou champ unique ; collage, remplissage, clavier numérique ; « Screenshots … cannot show autofill or paste behavior ». |
| T6S-17 | oui | https://cloudfour.com/thinks/simple-one-time-passcode-inputs/ | TENUE | « A single <input> element », inputmode="numeric", autocomplete="one-time-code" ; 11/11/2025. |
| T6S-18 | oui | https://support.claude.com/fr/articles/18927075-utiliser-la-verification-en-deux-etapes-par-sms | DÉFORMÉE | « Utiliser un numéro différent » figure dans l'ACTIVATION de la vérification (« vérifiez le numéro affiché au-dessus de la zone de code »). À la connexion, la page dit que l'écran affiche les deux derniers chiffres et ne propose pas de changer de numéro (seulement « Utiliser un e-mail différent » ou « Recommencer »). |
| T6S-19 | oui | https://developer.android.com/design/ui/mobile/guides/patterns/passkeys | TENUE | « Don't list all sign-up options together as the default. » (il s'agit de l'inscription). Image 09b-trouble-signing-in.png retéléchargée et vue : un champ, lien « Trouble signing in? », deux cartes (clé d'accès perdue, « Forgot password? »). |
| T6S-20 | oui | https://fidoalliance.org/ux-guidelines-for-passkey-creation-and-sign-ins/ | TENUE | « The FIDO Alliance Design Guidelines are for consumer use cases of passkeys. » recherche annuelle par entretiens. |
| T6S-21 | oui | https://telegram.org/blog/admin-revolution | TENUE | Image file/811140764 retéléchargée et vue : « Add Admin », « WHAT CAN THIS ADMIN DO? », interrupteurs vert coche ou rouge croix, « This Admin will not be able to add new admins. » Billet du 30/06/2017. |
| T6S-23 | oui | https://relayfi.com/hc/en-us/articles/360056166492-Editing-permission-levels/ | TENUE | Mobile : Settings, Team, personne, « User information », rôle, « Save » ; « An administrator cannot be removed or downgraded if they are the only one with that role on the account. » |
| T6S-24 | oui | https://www.jibble.io/fr/aide/roles-et-autorisations-mobile | TENUE | Autorisations individuelles (Administrateur et Manager seulement) par boutons puis « Enregistrer » ; droits par défaut « via l'application web ». |
| T6V-1 | oui | https://forum.asana.com/t/prevent-users-from-deleting-tasks/22122 | TENUE | « I want my users to have full access when it comes to creating, editing, assigning tasks - I just don't want them to delete… » 16/05/2018. |
| T6V-5 | oui | https://forum.asana.com/t/how-do-you-control-restrict-your-employees | TENUE | « it is either way too restricted or way too open » (06/08/2021, reprend un autre membre, Vítek, à propos du rôle « can comment »). |
| T6V-6 | oui | https://communityhub.sage.com/es/sage-200/f/contabilidad-y-finanzas/269827/como-desactivar-el-boton-de-eliminar-facturas-de-compra | TENUE | « sin darnos cuenta alguien borra una factura de compra » ; inactiver « excepto para el Administrador ». « 6 months ago ». |
| T6V-7 | oui | https://communityhub.sage.com/es/sage-200/f/discusion-general/270191/permisos-cartera | TENUE | « cualquier error que cometen, tengan que avisarme para que yo les borre los efectos o los asientos desde la factura » ; l'autrice a elle-même réglé les permissions. |
| T6V-8 | oui | https://community.atlassian.com/forums/Trello-questions/All-boards-and-cards-have-been-deleted-by-our-member/qaq-p/2460963 | TENUE | « i cant tell you how much frustrated the entire team is » ; « premium license » ; la page ne dit pas le rôle (déduit) ; des répondants pensent que les tableaux sont peut-être seulement fermés. |
| T6V-9 | non (20 %) | https://community.atlassian.com/forums/Trello-questions/A-former-member-limited-to-1-2-boards-became-the-workspace-owner/qaa-p/3160271 | TENUE | « All members in a free workspace are admins. » (réponse d'un membre). |
| T6V-14 | non (20 %) | https://forum.figma.com/suggest-a-feature-11/anyone-can-add-edit-permission-limit-to-admins-across-all-plans-35570 | TENUE | « when a user click on share the default is ‘Edit’ access is a dark pattern » (04/07/2024). |
| T6V-19 | non (20 %) | https://administrator.de/forum/geschaeftsleitung-will-adminrechte-einschraenken-58896.html | TENUE | « mein Chef will meine Rechte als Admin einschränken … Buchaltung, GL » (13/05/2007). |
| T6V-21 | oui | https://administrator.de/forum/mehrere-admins-in-einer-firma-25516.html | TENUE | Former un second administrateur pour un congé « anruffrei » ; plusieurs répondent n'avoir aucun niveau de droits différent ; un autre dit que son second n'est pas administrateur complet. 2006. |
| T6V-24 | oui | https://feedback.clickup.com/feature-requests/p/ability-to-see-what-members-have-access-to | TENUE | « As a business owner, I'd appreciate being able to switch to one of my employees' views to check what they're seeing » (02/11/2025). |

## Bilan

| verdict | changeait l'écran | échantillon de 20 % |
|---|---|---|
| TENUE | 51 | 7 |
| TENUE, citation approximative | 0 | 0 |
| DÉFORMÉE | 6 | 0 |
| INTROUVABLE | 0 | 0 |
| NON ROUVERTE | 0 | 0 |
| total | 57 | 7 |

Hors verdict : la date de T6F-22 est fausse (voir sa ligne ; même date à corriger dans le tableau des sources, S17 de `roles-T6-fonctions.md`).

## À corriger

- **T6F-32** : « Sept niveaux (Admin, Senior, Junior, Viewer, Operator POS, Doorman, Lab tester) ; l'admin d'origine ne se supprime pas ; un identifiant supprimé n'est jamais réutilisable ; premier mot de passe fixé par l'admin, envoi au choix. »
- **T6F-39** : « NetSuite : les rôles personnalisés ne reçoivent pas d'office les droits employé introduits par la fonction Advanced Employee Permissions ; ajout manuel. » Ne pas en tirer une règle générale.
- **T6S-5** : « Sur cinq tâches, l'interface qui montre le résultat voulu : 87 réussites sur 95 contre 68 ; sur une sixième (réglage par défaut pour tous), elle fait significativement moins bien. 38 étudiants, ligne de commande. »
- **T6S-7** : « Des journaux de refus plus informatifs, lus par des administrateurs système, font passer les corrections risquées de 27 à 1 (n=32). » Rien n'est mesuré sur un message de refus affiché à l'utilisateur.
- **T6S-14** : « À la création du compte, le lien permet de vérifier et changer le numéro ; à la connexion, ni changement ni affichage du numéro. »
- **T6S-18** : « Pendant l'activation, le numéro est affiché et modifiable (« Utiliser un numéro différent ») ; à la connexion, seuls les deux derniers chiffres sont montrés, sans changement de numéro. »
- **T6F-22 (date)** : mise à jour le 08/10/2026 (8 octobre).

---

# Lot H


Date : 01/01/2027. Toutes les pages citées pour ce lot ont répondu HTTP 200 à la réouverture ; les images ont été retéléchargées et regardées. Aucune recherche web. Lot : 59 identifiants qui changent l'écran, 7 de l'échantillon (1 sur 5 des 32 du « Reste » : T7F-7, T7F-23, T7S-7, T7S-24, T7V-2, T7V-12, T7V-21).

## Verdicts

| id | changeait l'écran | URL | verdict | mots exacts de la page ou ce qui manque |
|---|---|---|---|---|
| T7F-1 | oui | https://www.intacct.com/ia/docs/en_US/releasenotes/2026/2026_Release_1/Company_and_Administration/2026-R1-permission-changes.htm | TENUE | « All new permissions are automatically off by default, unless otherwise noted. » ; droits ajoutés listés un par un. |
| T7F-2 | oui | https://forum.asana.com/t/new-granular-rbac-permissions/1147024 | TENUE | « No migration required. Existing roles retain their current behavior. » ; défauts « true » pour member, admin, super_admin ; 2 juillet 2026. |
| T7F-3 | oui | https://blog.xero.com/uk/product-updates/user-permissions/ | TENUE | « Existing users keep the access they have today. » (31/10/2026). |
| T7F-4 | oui | https://blog.xero.com/uk/product-updates/user-permissions/ | TENUE | « Advisor is now Administrator […] Your access is unchanged. » ; section « What's coming soon ». |
| T7F-5 | oui | https://help.glpi-project.org/documentation/fr/modules/administration/profiles/profiles | TENUE, citation approximative | Page : « et doit ensuite être affinée si nécessaire » (pas « qui doit »). L'éclatement en Lecture, Mise à jour, Création, Suppression, Purge vaut « pour la plupart des objets ». |
| T7F-6 | oui | https://docs.newrelic.com/whats-new/2025/02/whats-new-02-18-new-access-management.md | TENUE | « Admins should review and audit grants if you want to limit access to new capabilities. » ; rôle attribué aux groupes User et Admin par défaut, droits sensibles à Organization Manager. |
| T7F-7 | non (20 %) | https://support.knowledgeowl.com/help/updates-to-editor-permissions-framework | TENUE | « This change may require updates to existing custom role permissions. » ; l'édition des catégories personnalisées dépend désormais du seul droit « edit category » (25/09/2026). |
| T7F-8 | oui | https://jira.atlassian.com/browse/JIRAALIGN-8268 | TENUE | « toggled off by default » et journal d'audit attendus ; 6 votes ; créé le 02/06/2025, maj 08/01/2026. Instance bac à sable. |
| T7F-9 | oui | https://www.odoo.com/forum/help-1/how-to-prevent-rewriting-groups-to-access-rights-for-menu-items-after-base-upgrade-via-gui-201839 | TENUE | « this group is rewritten into the access rights on that root-menu » (v13). |
| T7F-11 | oui | https://android-developers.googleblog.com/2021/09/improved-google-play-console-user.html?m=1 | DÉFORMÉE | Bouton et explication obligatoire, refus définitif : exacts. Mais la page limite : « next to each action that is supported but not enabled » et « Currently, this function is only supported for app permissions. » Pas « chaque action non permise ». |
| T7F-12 | oui | https://docs.datadoghq.com/account_management/rbac/request_access/ | TENUE | « Request Access is enabled by default » ; demande depuis la page de blocage, justification, file, Audit Trail ; désactivable. |
| T7F-13 | oui | https://docs.datadoghq.com/account_management/rbac/request_access/ | DÉFORMÉE | Les durées sont exactes mais sous le titre « Temporary access (Preview) » : « An auto-approval configuration can grant a role for a limited time ». Fonction en préversion, la lane l'omet. |
| T7F-14 | oui | https://rootly.com/changelog/2023-04-27-request-for-permission-upgrade.md | TENUE | « Generic errors are unclear and give no directions » ; demande depuis Slack, niveau calculé. |
| T7F-15 | oui | https://community.atlassian.com/forums/Jira-questions/New-Jira-Cloud-Update-Request-Access-for-Work-Items-A-Small/qaa-p/3147710 | TENUE | « being bombarded by requests from people asking for access » (la page double « being »). Un auteur anonyme, la lane écrit « des administrateurs » ; d'autres auteurs du fil vont dans le même sens. |
| T7F-16 | oui | https://community.atlassian.com/forums/Jira-questions/New-Jira-Cloud-Update-Request-Access-for-Work-Items-A-Small/qaa-p/3147710 | TENUE | « its an accident waiting to happen that could be very costly » ; l'auteur administre le projet. |
| T7F-17 | oui | https://community.atlassian.com/forums/Jira-questions/New-Jira-Cloud-Update-Request-Access-for-Work-Items-A-Small/qaa-p/3147710 | TENUE | « Or at least it's a feature we should be able to disable. » Dans le même fil, un interrupteur est ensuite confirmé en production. |
| T7F-18 | oui | https://feedback.clickup.com/feature-requests/p/request-access-feature-admin-level-control-of-user-requests-access-to-task-email | DÉFORMÉE | « 3400 emails to staff for 44 requests » est exact, mais seulement pour une demande venant de quelqu'un HORS de l'espace de travail : « When someone outside a workspace request access […] it sends a notice to all users who have access » ; « If the user is in the workspace, then it works as advertized, only notifying the Owner ». |
| T7F-19 | oui | https://community.atlassian.com/forums/Questions/Are-We-Able-To-Disable-Users-From-Requesting-Access-Through-The/qaq-p/1183143 | TENUE | « Currently, it's not possible to disable this feature. » puis interrupteur en bêta annoncé (10/01/2023). |
| T7F-23 | non (20 %) | https://support.lawruler.com/hc/en-us/articles/4409327044499-Restricting-Access-to-Your-System-via-IP-Addresses | TENUE | « then you will in effect lock yourself and all your users out of the system ». |
| T7F-25 | oui | https://www.isdecisions.com/en/userlock/docs/reference/access-policies/time-restriction.md | TENUE | « do nothing, force logoff, or lock the session. Forced logoff is disruptive (unsaved work lost), while lock is less intrusive. » (maj 03/12/2026). |
| T7F-26 | oui | https://community.safetyculture.com/changelog/post/fine-grained-schedule-access-control-G44tciyeQ0ed2sl | TENUE | « users receive email and in-app notifications » ; « Creators are backfilled as owners » ; « Thu, Jul 23 ». |
| T7F-27 | oui | https://www.float.com/whats-new/changes-to-manager-access-rights | TENUE | « Coming soon » (27/04/2022) ; « Project managers will no longer be able to schedule time off for everyone ». |
| T7F-29 | oui | https://help.sortly.com/manage-team | TENUE | Owner, Admin, Team Member ; dossiers en « View Only » ou « View and Edit » ; « Pending Invitation » puis « Accepted ». |
| T7F-30 | oui | https://www.boxhero.io/docs/faq/team-management/roles-and-permissions.md | TENUE | Admin, Member, Viewer + rôles personnalisés (masquer les prix) ; lieux, articles et historique non restreignables. |
| T7S-2 | oui | https://developers.cloudflare.com/changelog/post/2026-05-12-access-login-page-refresh/ | TENUE | Image revue : tout y est ; il y a en plus un bloc gris « Company Login Server », et le logo Cloudflare Access reste au-dessus de la carte. Citation « improves visual consistency, user trust, and mobile responsiveness » dans la page. |
| T7S-4 | oui | https://aws.amazon.com/blogs/security/updates-to-your-aws-sign-in-experience/ | TENUE | Image revue : carte centrée, dégradé, « Sign in to AWS », bouton noir, « OR », cinq boutons à contour, aide repliée, logo en coin, langue (et « Sign up ») en haut à droite. |
| T7S-5 | oui | https://aws.amazon.com/blogs/security/updates-to-your-aws-sign-in-experience/ | TENUE | Image revue : conforme (« Choose AWS sessions », trois rangées, « Add session »). |
| T7S-6 | oui | https://aws.amazon.com/blogs/security/updates-to-your-aws-sign-in-experience/ | TENUE | « AWS will display a banner on the existing sign-in page inviting you to try it ». |
| T7S-7 | non (20 %) | https://cibtp-grandouest.fr/fileadmin/user_upload/sel_go_tutoriel-cibtp-et-moi.pdf | TENUE | PDF p. 23 revue : conforme ; « quatre langues : français, anglais, portugais et roumain ». |
| T7S-9 | oui | https://cibtp-grandouest.fr/fileadmin/user_upload/sel_go_tutoriel-cibtp-et-moi.pdf | TENUE | PDF p. 20 revue : trois champs, règle en petit gris clair peu lisible, « Continuer » en bas (maquette dans un tutoriel). |
| T7S-10 | oui | https://login.gov/new-user-interface/ | TENUE | Image revue : conforme. |
| T7S-12 | oui | https://www.saasframe.io/patterns/login | TENUE | Image revue : conforme. |
| T7S-13 | oui | https://www.saasframe.io/patterns/login | TENUE | Image revue : conforme. |
| T7S-14 | oui | https://www.saasframe.io/patterns/login | TENUE | Image revue : conforme (deux boutons pleins, conditions très pâles, fenêtre Google). |
| T7S-15 | oui | https://www.saasframe.io/examples/unkey-login | TENUE | Image revue : conforme ; la fiche dit « intentionally muted in gray ». |
| T7S-16 | oui | https://www.saasframe.io/examples/huly-login | TENUE | Image revue : conforme. |
| T7S-18 | oui | https://developers.cloudflare.com/changelog/post/2025-10-30-member-management-improvements/ | TENUE | Image revue : conforme (aussi un bouton de documentation). |
| T7S-19 | oui | https://www.netlify.com/changelog/2026-04-14-members-page-sorting-filter-controls/ | TENUE | Image revue : conforme (« 154 Team members », filtres en clair). |
| T7S-20 | oui | https://ideas.gohighlevel.com/changelog/a-refreshed-user-management-experience | TENUE | Image revue : conforme. |
| T7S-21 | oui | https://ideas.gohighlevel.com/changelog/a-refreshed-user-management-experience | TENUE | Image revue : conforme ; texte « collapsed by default ». |
| T7S-23 | oui | https://rize.io/changelog/teams-members-and-permissions | TENUE | Image revue : conforme (« Included with the Admin role » ; « team Admin role » pour les équipes, où la phrase est au niveau du groupe). |
| T7S-24 | non (20 %) | https://rize.io/changelog/teams-members-and-permissions | TENUE | Image revue : conforme. |
| T7S-25 | oui | https://www.saasframe.io/examples/langdock-roles | TENUE | Image revue : conforme (« Always has every permission », « Editing a custom role updates everyone who has it »). |
| T7S-26 | oui | https://www.saasframe.io/examples/mercury-team-members | TENUE | Image revue : conforme (le tableau a aussi des colonnes poste, dépenses, paie). |
| T7S-28 | oui | https://www.saasframe.io/patterns/roles-permissions | TENUE | Image revue : conforme. |
| T7S-29 | oui | https://www.saasframe.io/patterns/roles-permissions | TENUE | Image revue : conforme ; nom « Prelude » donné par la galerie. |
| T7S-31 | oui | https://community.teamviewer.com/French/discussion/141768/la-gestion-des-roles-change-dendroit | TENUE | Image revue : conforme ; billet daté 12/08/2025. |
| T7S-32 | oui | https://carbondesignsystem.com/components/data-table/style | TENUE | 14 px 600 / 14 px 400 / titre 20 px 400 ; 24 à 64 px ; phrase citée (la page ajoute « in a single row »). |
| T7S-33 | oui | https://cloudscape.design/foundation/visual-foundation/content-density/ | TENUE | « active by default » ; compact « not fully applied » aux alertes et messages de validation ; « users need to focus on reading ». |
| T7S-34 | oui | https://atlassian.design/foundations/typography | TENUE | Body 14/20, grand 16/24, petit 12/16 « used sparingly » ; titres 12 à 32 px gras ; « Use this weight sparingly ». |
| T7S-35 | oui | https://design-system.canada.ca/en/components/error-message/design | TENUE | « Only provide one reason » ; « Avoid using the word error or any negative words. » La page porte la date 2026-02-24 (la lane dit « non datée »). |
| T7S-36 | oui | https://www.screenly.io/releases/2026-08-12/sign-in-rebuilt/ | TENUE | « which used to go unreported » ; 12/08/2026. |
| T7V-2 | non (20 %) | https://www.gov.uk/government/statistics/cyber-security-breaches-survey-20252026/cyber-security-breaches-survey-20252026 | TENUE | « two-factor authentication (47% businesses…) » ; micro « 43% up from 35% » ; mots de passe 74 % ; base 2 112 entreprises. Nuance : les 47 % sont « Any 2FA » en place ; « exigé » n'est écrit que pour les micro. |
| T7V-6 | oui | https://par.nsf.gov/servlets/purl/10285056 | TENUE | Phrase exacte ; 98 (MTurk, 04/2018) puis 288 répondants, résidents des États-Unis. |
| T7V-7 | oui | https://par.nsf.gov/servlets/purl/10285056 | TENUE | Motifs (moins d'identifiants, absence, voir les dépenses) et gênes (« kicked out », qui a fait quoi, rotation du personnel) présents ; citation d'une organisation de 2 à 5. |
| T7V-9 | oui | https://www.accountingweb.co.uk/any-answers/xero-for-junior-admin-staff | TENUE | « He doesn't want her to be able to see the balance on the bank account » ; 9 réponses (saisie possible depuis les factures, pas par le rapprochement). |
| T7V-10 | oui | https://www.accountingweb.co.uk/any-answers/xero-for-junior-admin-staff | TENUE | « the one area that the two biggest players (Xero & QBO) have yet to tackle properly » ; le rôle « comptable » de l'auteur n'est pas écrit sur la page. |
| T7V-11 | oui | https://community.blackbaud.com/discussion/comment/278207 | TENUE | « Best practice is to limit admin access to 1-2 people » ; le rôle de l'auteur n'est pas écrit. |
| T7V-12 | non (20 %) | https://community.blackbaud.com/discussion/comment/278207 | TENUE | « why does your president have to be an admin ». |
| T7V-13 | oui | https://community.blackbaud.com/discussion/comment/278207 | DÉFORMÉE | Retrait des suppressions globales : exact. Mais pas « des partenaires qui se croyaient toujours administrateurs » : « To this day, I don't know that they even know their access was changed. » L'auteur ignore ce qu'ils croient. |
| T7V-18 | oui | https://community.atlassian.com/forums/Confluence-Cloud-Admins-articles/Coming-soon-Role-based-access-control-in-Confluence-GA/ba-p/3248592 ; https://community.atlassian.com/forums/Confluence-Cloud-Admins-articles/Introducing-more-flexibility-to-the-Confluence-roles-system/ba-p/3248645 | TENUE | « I am a big fan of the Roles feature » ; « I'm glad this is finally hitting GA ». |
| T7V-19 | oui | https://community.atlassian.com/forums/Confluence-articles/Role-based-access-in-Confluence-enters-its-next-phase/ba-p/3148537 | TENUE | « ordered by most commonly used ». |
| T7V-20 | oui | https://community.atlassian.com/forums/Confluence-Cloud-Admins-articles/Coming-soon-Role-based-access-control-in-Confluence-GA/ba-p/3248592 | TENUE | « Custom access », « intelligent role recommendations », « an audit trail for every action ». |
| T7V-21 | non (20 %) | https://community.atlassian.com/forums/Confluence-articles/Role-based-access-in-Confluence-enters-its-next-phase/ba-p/3148537 | TENUE | « Do we know why there is a limit on how many custom roles we can create? » ; plafond de 10. |
| T7V-22 | oui | https://community.atlassian.com/forums/Confluence-Cloud-Admins-articles/Coming-soon-Role-based-access-control-in-Confluence-GA/ba-p/3248592 | TENUE | « woke up to have all my spaces changed to Roles without any warning ». Une réponse précise qu'aucun droit n'a changé. |
| T7V-23 | oui | https://www.lilachbullock.com/best-crm-login-setup-small-team/ | TENUE | « two or three roles maximum », équipe de 3 à 5, comptes individuels, 2FA, note de départ. |

## Bilan

- Changeait l'écran (59) — TENUE : 54 ; TENUE, citation approximative : 1 ; DÉFORMÉE : 4 ; INTROUVABLE : 0 ; NON ROUVERTE : 0.
- Échantillon de 20 % (7) — TENUE : 7 ; TENUE, citation approximative : 0 ; DÉFORMÉE : 0 ; INTROUVABLE : 0 ; NON ROUVERTE : 0.

## Ce qui revient sur les écrans les plus soignés — revue des images

Images retéléchargées et regardées dans cette passe (les dix écrans « soignés », plus les contre-exemples). « Visible » = sur les écrans pour lesquels le trait est dit.

### Connexion (Login.gov, Evervault, Dust, Cloudflare après, AWS après)

| trait | verdict | ce qu'on voit |
|---|---|---|
| 1. Colonne étroite centrée | visible sur les cinq | La carte AWS est la plus large, mais reste unique et centrée. Les deux avant/après vont bien dans ce sens. |
| 2. Logo, titre court, au plus une phrase ; ni photo ni illustration | en partie | Exact pour Login.gov, Evervault, Dust. Cloudflare après : DEUX logos (Cloudflare Access hors carte et entreprise) plus un bloc « Company Login Server ». AWS après : logo dans le coin de la page, pas au-dessus du formulaire. Aucune photo ni illustration : vrai. |
| 3. Un seul bouton plein, pleine largeur ; les autres à contour | visible | Login.gov : le second bouton est à fond gris pâle, pas à contour. Popwork (deux pleins) et Unkey (principal qui paraît éteint) confirmés. |
| 4. Environ 3 tailles et 2 graisses ; champs et boutons hauts ; grand écart entre blocs | en partie | AWS après a des champs et des boutons fins (surtout les cinq petits). Login.gov et Evervault ont le libellé dans ou sur le champ : l'écart libellé/champ ne s'y compare pas. |
| 5. Une couleur d'accent sur le bouton et les liens | PAS pour AWS après | Bouton noir et liens noirs soulignés ; la couleur est dans le fond et les logos. Vrai pour Dust (bleu), Evervault (violet), Login.gov (bleus), Cloudflare (bouton bleu, aucun lien visible). |
| 6. Aucun état d'erreur sur les 29 écrans | aucune erreur vue, à nuancer | Dans six images tirées de l'animation WorkOS (sur 164), une bulle « At least 10 characters » apparaît à côté du mot de passe : c'est une aide de validation en direct, que T7S-17 dit ne pas avoir vue. L'écran est « Create your account » (création de compte, pas connexion). |
| 7. Clair dans les cinq ; les trois sombres plus décoratifs, gris moins lisibles | visible | Jugement à l'œil pour la lisibilité. |

### Membres et rôles (Mercury, Langdock, Rize panneau, Prelude, Cloudflare Members)

| trait | verdict | ce qu'on voit |
|---|---|---|
| 1. Grand titre, une phrase, UN bouton ; recherche ou filtres à côté | PAS visible tel quel | Complet seulement sur Cloudflare Members (qui a aussi un bouton de documentation). Mercury : aucune phrase, plusieurs boutons (Roles, Invite, Export, « Invite and set up card »). Langdock : ni phrase de page ni recherche. Rize : panneau sans recherche. Prelude : fenêtre d'invitation ; seule la page derrière correspond en partie. |
| 2. Rangées à deux niveaux, filets horizontaux seuls | en partie | Mercury, Rize, Langdock, Prelude : oui. Cloudflare Members : UNE ligne par rangée (T7S-18 le dit lui-même). La grille complète de HighLevel est bien la plus chargée (jugement). |
| 3. Rôle en texte ou liste ; pastille pour l'état ou l'administrateur | en partie | Mercury : oui. Rize : « Member » est aussi en pastille dans la liste. Prelude : rôle en deux cartes. |
| 4. Le sensible dit par des mots | visible | « Always has every permission », « No access to bank accounts or numbers », colonne « Super admin role ». « Included with the Admin role » dit l'héritage plutôt que la sensibilité. |
| 5. Groupes annoncés par surtitre ou titre + phrase | visible | Rize, Langdock ; cartes à compteur chez HighLevel. |
| 6. Actions en pied ; destructrice à l'écart en rouge (Rize) | visible sur Rize ; pas un trait commun | Pied d'actions : Rize, la fenêtre Prelude (et HighLevel). Ni Mercury ni Langdock. Le rouge à l'écart : Rize seul. |

Même réserve pour le tableau « Ce qui revient le plus » de la lane (ligne « Liste de membres : deux niveaux de texte ») : Cloudflare et Dust ont des rangées d'UNE ligne.

## À corriger

- **T7F-11** — « Google Play Console (2021) : bouton Request access à côté des actions prises en charge mais non permises, pour les seuls droits sur les applications ; explication obligatoire ; accorder, refuser une fois ou définitivement. »
- **T7F-13** — « Datadog : approbation automatique possible ; en PRÉVERSION, le rôle peut être accordé pour 1 heure, 1 jour, 1 semaine, 30 jours ou de façon permanente. »
- **T7F-18** — « ClickUp : quand une personne HORS de l'espace de travail demande l'accès, l'avis part à tous ceux qui ont accès (un utilisateur : 3400 courriels pour 44 demandes en un mois) ; pour une personne de l'espace, seul le propriétaire est prévenu. » Pour des employés d'une même société, ce point ne montre donc pas de bombardement ; le thème « les demandes d'accès gênent » garde T7F-15 à 17 (externes, nombreux administrateurs).
- **T7V-13** — « Un administrateur a retiré à des partenaires les droits de suppression et de modification globales ; il dit ne pas savoir s'ils s'en sont aperçus. »
- Hors identifiants, section « Ce qui revient sur les écrans les plus soignés » : ne pas écrire comme traits communs « un titre, une phrase, un bouton, la recherche » (rôles), ni « une couleur d'accent » sans excepter AWS ; « deux niveaux de texte » ne vaut pas pour Cloudflare Members.
