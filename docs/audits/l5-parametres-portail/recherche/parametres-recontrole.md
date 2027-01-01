# Paramètres — recontrôle des points de donnée (01/01/2027)

Six agents neufs (sonnet), qui n'avaient fait aucune des recherches, ont rouvert les pages une à une et jugé chaque point :
la citation est-elle sur la page, et la phrase française dit-elle ce que la page dit, sans plus. Aucun refus contourné.

**Ce qui a été recontrôlé** : 635 points sur 1 349.
- 456 points « CLÉ » : tous ceux cités comme preuve d'une exigence du premier jet de la synthèse (ils changent l'écran).
- 179 points « échantillon » : 20 % des 893 autres, tirés au hasard (graine 20270101).

| classe | points | tenu | tenu, citation approchée | non tenu | invérifiable (page refusée à la réouverture) |
|---|---|---|---|---|---|
| CLÉ | 456 | 439 | 1 | 15 | 1 |
| échantillon | 179 | 168 | 1 | 9 | 1 |
| total | 635 | 607 | 2 | 24 | 2 |

**Lecture** : aucune citation inventée n'a été trouvée. Les 24 « non tenu » sont des phrases françaises qui vont
plus loin que la page (un mot en trop, une généralisation, deux auteurs fondus, une exception omise) ; dans un cas (T5S-16) la
page conclut le contraire. Taux sur l'échantillon : 9 sur 179, soit 5.0 % — à appliquer par prudence aux
714 points jamais rouverts.

**Suites données**
- Les points « non tenu » et « invérifiable » sont RETIRÉS des preuves du tableau des exigences de `parametres-SYNTHESE.md`.
  Aucune exigence ne perd toutes ses preuves.
- Chaque fichier de lane concerné porte en fin une section « Corrections après recontrôle » avec la rectification.
- La règle « un échantillon qui échoue renvoie la lane » n'a pas pu être appliquée par un nouveau tour : le plafond de sept
  tours était atteint. Elle est remplacée par la rectification écrite ci-dessus ; c'est un écart à la méthode, dit ici.
- Limites déclarées par les agents : les dates des points n'ont pas toutes été revérifiées ; les paraphrases ont été jugées
  sur les passages ciblés, pas sur une relecture intégrale de chaque page.

## Points non tenus, approchés ou invérifiables

| point | classe | verdict | ce que la page dit | URL rouverte | code |
|---|---|---|---|---|---|
| T1S-37 | CLÉ | TENU-CITATION-APPROX | "automatically detect and manage unsaved changes with save and discard actions." Confirmation facultative et garde de navigation confirmées. | https://shopify.dev/docs/api/app-bridge-library/apis/contextual-save-bar | 200 |
| T1S-81 | CLÉ | NON TENU | Réglages coupés, date inconnue. Aucun mot sur un historique des changements absent ; un responsable Adobe évoque une migration des préférences. | https://community.adobe.com/t5/after-effects-bugs/after-effects-update-not-preserving-auto-save-settings/idi-p/13757310 | 200 |
| T5F-06 | échantillon | NON TENU | "Classify data sensitivities for fields..." Ni traitement en masse ni feuille dédiée sur la page ; le reste tient. | https://learn.microsoft.com/en-us/dynamics365/business-central/admin-setup-and-administration | 200 |
| T5F-56 | CLÉ | NON TENU | Seule la devise : "changing currency after you've issued invoices doesn't retroactively recalculate". Rien de tel sur les taxes. | https://invoiceninja.github.io/docs/user-guide/basic-settings | 200 |
| T3V-09 | CLÉ | NON TENU | Valeurs revenues après enregistrement sur plusieurs pages ; personne ne dit "sans message". Le reste tient. | https://akaunting.com/forum/discussion/general/help-what-i-saved-in-the-settings-menu-is-gone | 200 |
| T3V-43 | CLÉ | NON TENU | Code en dur non "upgrade safe", mais réponse : "you could do this via CSS upgraded safe". Le CSS survit donc, selon la page. | https://forum.espocrm.com/forum/developer-help/76393-remove-links-from-administration | 200 |
| T2S-24 | CLÉ | NON TENU | Difficile à trouver, 13 pouces débordé : oui. Aucune mention de contraste ; on lit « blur of black lines » et icônes décolorées. | https://forum.ghost.org/t/the-settings-page-redesign/42063 | 200 |
| T1V-10 | échantillon | NON TENU | La phrase décrit la propre application sur mesure de peterg, pas ERPNext ; il n'y juge pas ce rangement à part. | https://discuss.frappe.io/t/overcomplicated-navigation-in-v16-and-a-user-experience-ux-disaster/165094 | 200 |
| T1V-37 | échantillon | NON TENU | Deux auteurs fondus : « every small change » vient d'avin01, qui n'a pas utilisé Odoo ; le développeur (bapetel) ne le dit pas. | https://news.ycombinator.com/item?id=46920322 | 200 |
| T6V-07 | CLÉ | NON TENU | Le code change seulement le libellé de taxe selon la date (« change the tax label »), il ne choisit pas le taux. | https://wordpress.org/support/topic/changed-tax-rate-but-old-orders-pdf-invoice-show-changed-rate/ | 200 |
| T7S-24 | CLÉ | NON TENU | Surfaces : base et small 6 px, MAIS medium et large 12 px ; menu et modale 12 px. « Surfaces rayon 6 px » est incomplet | https://vercel.com/geist/materials | 200 |
| T7S-49 | échantillon | NON TENU | « Other members can see the setting but not change it » est dit du seul réglage Events retention ; le point le généralise | https://posthog.com/docs/settings/organizations | 200 |
| T2V-32 | CLÉ | NON TENU | « Merci pour cette info, bien utile pour une association non soumise à la TVA » : info donnée par un partenaire, pas « découverte par hasard » | https://communityhub.sage.com/fr/sage-100/f/discussion-generale/263154/supprimer-le-champs-exemplaire-provisoire-dans-la-marge-gauche-de-mon-facture-lors-de-l-impression | 200 |
| T2V-35 | CLÉ | NON TENU | Simple question « Comment personnaliser sa facture et supprimer des caractéristiques… » ; ni « gérant » ni « bloqué » sur la page | https://communityhub.sage.com/fr/sage-active/f/discussion-generale/271604/sage-active-personnalisation-facture | 200 |
| T7F-10 | CLÉ | NON TENU | La page Home donne un « quick access » à quatre réglages ; rien ne dit qu'ils sont « les plus retouchés » (écart mineur) | https://help.front.com/en/articles/2033 | 200 |
| T7F-15 | CLÉ | NON TENU | La citation vise l'ajout de membres et la vue du temps ; aucune phrase ne dit que des actions n'existent QUE dans la console | https://docs.toggl.com/introduction-to-the-admin-console | 200 |
| T1F-15 | CLÉ | NON TENU | Langue, format, page d'accueil via la photo ; MAIS le fuseau se règle par l'engrenage (Users & Teams > Preferences > Working hours). « fuseau » faux. | https://knowledge.hubspot.com/user-management/profile-and-preferences | 200 |
| T1F-41 | échantillon | NON TENU | La page ajoute « except when the import updates or deletes leads » ; déclencheurs à date activables par import. Exception omise. | https://support.pipedrive.com/en/article/workflow-automation | 200 |
| T4V-10 | échantillon | NON TENU | « the existing ERP are not all adapted to [...] the Moroccan context, to the language used » : « pas tous », non le produit livré ne colle pas. | https://arxiv.org/pdf/2010.06989 | 200 |
| T5S-16 | CLÉ | NON TENU | Le fil finit sur la solution (NBSP tapé/collé) : « YES - this works! ». « Impossible de saisir » est le contraire. | https://www.odoo.com/fr_FR/forum/aide-1/non-breakable-space-as-a-thousands-separator-how-to-set-36774 | 200 |
| T4F-36 | échantillon | NON TENU | Automatisation = attribution aléatoire seulement ; la tournante est renvoyée à un autre article, non dite « par automatisation ». | https://www.nocrm.io/help/automatically-assign-leads-randomly | 200 |
| T4F-43 | CLÉ | NON TENU | Répétition et ajout aux nouveaux workflows sont des cases à cocher (« make sure “Auto-select” is enabled »), pas un comportement d’office. | https://help.close.com/docs/sequences | 200 |
| T4F-63 | échantillon | INVÉRIFIABLE | Page refusée à la réouverture (403) ; non contourné. | https://buildertrend.com/help-article/financial-management-settings/ | 403 |
| T4F-64 | CLÉ | INVÉRIFIABLE | Page refusée à la réouverture (403) ; non contourné. | https://buildertrend.com/help-article/financial-management-settings/ | 403 |
| T5V-35 | échantillon | NON TENU | Proposition à 2 panneaux et « empty state » présents ; le « problème : on perd la liste » n’est écrit nulle part. | https://community.home-assistant.io/t/why-the-heck-is-settings-so-confusing-to-navigate/467146?page=2 | 200 |
| T7V-15 | échantillon | TENU-CITATION-APPROX | Arabe lu : la plupart des dirigeants informatisent la comptabilité, surtout avec « الأمين » (Al-Ameen), et forment les salariés. « local » non dit. | https://journal.latakia-univ.edu.sy/index.php/econlaw/article/download/5771/5525/22298 | 200 |
| T6F-40 | CLÉ | NON TENU | Super admin requis ; IA, données CRM et conversations actifs d'office, MAIS « Files data: ... By default, this setting will be toggled off » (on seulement pour les comptes créés depuis janvier 2026). La phrase généralise trop. | https://knowledge.hubspot.com/account-management/manage-your-ai-settings | 200 |
| T6S-42 | échantillon | NON TENU | 39.48% contre 47.41% exact. Mais les 36.3% ne valent qu'après contrôle de la familiarité (nouveaux utilisateurs) ; écart global 193→172 s non significatif (p = 0.172). Condition omise ; méthode : discontinuité de régression. | https://arxiv.org/pdf/2611.37107 | 200 |

## Tous les verdicts

| point | classe | verdict | ce que la page dit | URL rouverte | code |
|---|---|---|---|---|---|
| T1F-05 | échantillon | TENU | « The list of applications shown is based on the applications installed on the database. » | https://www.odoo.com/documentation/18.0/applications/general/users.html | 200 |
| T1F-08 | échantillon | TENU | Mode développeur requis pour accéder aux Groups (tous, existants ou nouveaux, pas seulement personnalisés) ; nuance. | https://www.odoo.com/documentation/18.0/applications/general/users/access_rights.html | 200 |
| T1F-10 | CLÉ | TENU | « Imports are permanent and cannot be undone » ; filtres pour retrouver les enregistrements importés. | https://www.odoo.com/documentation/18.0/applications/essentials/export_import_data.html | 200 |
| T1F-14 | CLÉ | TENU | Préférences individuelles ; « other settings are account-wide and impact all users ». | https://knowledge.hubspot.com/get-started/set-up-your-account | 200 |
| T1F-15 | CLÉ | NON TENU | Langue, format, page d'accueil via la photo ; MAIS le fuseau se règle par l'engrenage (Users & Teams > Preferences > Working hours). « fuseau » faux. | https://knowledge.hubspot.com/user-management/profile-and-preferences | 200 |
| T1F-16 | CLÉ | TENU | Renvois : e-mail d'envoi, signature, e-mail de connexion/notifications. | https://knowledge.hubspot.com/user-management/profile-and-preferences | 200 |
| T1F-17 | CLÉ | TENU | Ctrl+K ; réglages cherchés par nom, description, mots-clés. | https://knowledge.hubspot.com/account-management/search-within-your-hubspot-account | 200 |
| T1F-18 | échantillon | TENU | View, Edit, Delete, Merge avec All / Their team's / Their / None. | https://knowledge.hubspot.com/user-management/hubspot-user-permissions-guide | 200 |
| T1F-22 | CLÉ | TENU | Changer le type « can invalidate current values stored in the property » ; export conseillé. | https://knowledge.hubspot.com/properties/create-and-edit-properties | 200 |
| T1F-26 | CLÉ | TENU | Saisir le nombre affiché avant Restore. | https://knowledge.hubspot.com/object-settings/restore-crm-changes | 200 |
| T1F-29 | CLÉ | TENU | « divided into two sections: Company settings and Personal preferences » ; Company touche tous. | https://support.pipedrive.com/en/article/pipedrive-settings | 200 |
| T1F-32 | échantillon | TENU | « go to Personal preferences > Data fields » ; gestion soumise à des droits globaux. | https://support.pipedrive.com/en/article/custom-fields | 200 |
| T1F-33 | CLÉ | TENU | « The custom field type can't be changed » ; suppression efface les données. | https://support.pipedrive.com/en/article/custom-fields | 200 |
| T1F-36 | échantillon | TENU | « Each suggestion links you directly to where you can act on it. » | https://support.pipedrive.com/en/article/security-dashboard | 200 |
| T1F-41 | échantillon | NON TENU | La page ajoute « except when the import updates or deletes leads » ; déclencheurs à date activables par import. Exception omise. | https://support.pipedrive.com/en/article/workflow-automation | 200 |
| T1F-45 | CLÉ | TENU | Nouveau gabarit remplace les titres passés ; « can't be undone in bulk ». | https://help.getjobber.com/en/articles/work-settings/ | 200 |
| T1F-47 | CLÉ | TENU | Aperçu mis à jour en direct ; PDF déjà créés non modifiés. | https://help.getjobber.com/en/articles/client-document-settings/ | 200 |
| T1F-57 | échantillon | TENU | Trigger, condition, action ; exemples ; « maximum of six conditions ». | https://help.getjobber.com/en/articles/custom-automation-builder/ | 200 |
| T1F-62 | échantillon | TENU | Rubrique « Configurer votre compte » : abonnement, utilisateurs et droits, sécurité, import et export. | https://support.axonaut.com/fr/ | 200 |
| T1F-67 | échantillon | TENU | Réglages > Utilisateurs et rôles ; marquer inactif pour restreindre temporairement. | https://www.zoho.com/ar-sa/payroll/help/employer/settings/users-and-roles.html | 200 |
| T1F-69 | échantillon | TENU | Rôles RH par défaut modifiables en permissions ; « مدير النظام » entièrement verrouillé. | https://www.qoyod.com/knowledge-base/أدوار-الموارد-البشرية/ | 200 |
| T1S-01 | CLÉ | TENU | « Si vous avez 15 paramètres ou plus, regroupez les paramètres associés dans un sous-écran. » lue ; paraphrase conforme. | https://developer.android.com/design/ui/mobile/guides/patterns/settings | 200 |
| T1S-02 | CLÉ | TENU | « Afficher plus de 10 à 15 articles peut être décourageant. » lue ; paraphrase conforme. | https://source.android.com/docs/core/settings/settings-guidelines | 200 |
| T1S-05 | CLÉ | TENU | « Inclure le paramètre à plusieurs endroits aidera les utilisateurs à le trouver. » lue ; paraphrase conforme. | https://source.android.com/docs/core/settings/settings-guidelines | 200 |
| T1S-06 | CLÉ | TENU | « en fournissant une brève explication » lue ; paraphrase conforme. | https://developer.android.com/design/ui/mobile/guides/patterns/settings | 200 |
| T1S-08 | CLÉ | TENU | « Use a scrollable layout with a constrained max width (around 1000–1100 px) » lue ; paraphrase conforme. | https://learn.microsoft.com/en-us/windows/apps/design/app-settings/guidelines-for-app-settings | 200 |
| T1S-10 | CLÉ | TENU | « Avoid nesting expanders deeper than one level. » lue ; paraphrase conforme. | https://learn.microsoft.com/en-us/windows/apps/design/app-settings/guidelines-for-app-settings | 200 |
| T1S-11 | CLÉ | TENU | « Add a descriptive message if one of the controls is disabled. » lue ; paraphrase conforme. | https://learn.microsoft.com/en-us/windows/apps/design/app-settings/guidelines-for-app-settings | 200 |
| T1S-12 | CLÉ | TENU | « Minimize the number of settings you offer. » lue ; paraphrase conforme. | https://developer.apple.com/design/human-interface-guidelines/settings.md | 200 |
| T1S-13 | CLÉ | TENU | « prefer letting people modify task-specific options without going to your settings area » lue ; paraphrase conforme. | https://developer.apple.com/design/human-interface-guidelines/settings.md | 200 |
| T1S-15 | CLÉ | TENU | « add links to relevant settings from the feature page » lue ; paraphrase conforme. | https://design.gitlab.com/patterns/settings-management/ | 200 |
| T1S-16 | CLÉ | TENU | « Settings has been a consistent issue in GitLab. » lue ; paraphrase conforme. | https://gitlab.com/gitlab-org/gitlab-design/-/issues/1363 | 200 |
| T1S-17 | CLÉ | TENU | « from the ground up » lue ; paraphrase conforme. | https://linear.app/changelog/2024-12-18-personalized-sidebar | 200 |
| T1S-20 | CLÉ | TENU | « the settings section has become a graveyard for random options » lue ; paraphrase conforme. | https://www.lessannoyingcrm.com/blog/redesign-settings | 200 |
| T1S-22 | échantillon | TENU | « Calendar settings » lue ; paraphrase conforme. | https://www.lessannoyingcrm.com/blog/redesign-settings | 200 |
| T1S-25 | CLÉ | TENU | « adding dedicated search within Shopify settings, on both desktop and in the Shopify app » lue ; paraphrase conforme. | https://changelog.shopify.com/posts/search-in-shopify-settings | 200 |
| T1S-26 | CLÉ | TENU | « Related settings are now grouped, profile rows are cleaner » lue ; paraphrase conforme. | https://changelog.shopify.com/posts/shipping-and-delivery-settings-are-now-easier-to-scan | 200 |
| T1S-27 | CLÉ | TENU | « You can now search within project settings » lue ; paraphrase conforme. | https://vercel.com/changelog/project-settings-are-now-searchable | 200 |
| T1S-28 | CLÉ | TENU | « Select a result. Notion will take you to the right settings page and briefly highlight the setting » lue ; paraphrase conforme. | https://www.notion.com/help/workspace-settings | 200 |
| T1S-29 | CLÉ | TENU | « Search matches the exact words in a setting's name, its description, or the page it's on. » lue ; paraphrase conforme. | https://www.notion.com/help/workspace-settings | 200 |
| T1S-31 | CLÉ | TENU | « never mix save patterns in a single form » lue ; paraphrase conforme. | https://primer.style/product/ui-patterns/saving/ | 200 |
| T1S-32 | CLÉ | TENU | "explicit saving": text inputs, checkbox groups, radio ; automatique pour ToggleSwitch et SegmentedControl. | https://primer.style/product/ui-patterns/saving/ | 200 |
| T1S-33 | CLÉ | TENU | « Do not disable or hide a form's save button even if the form is invalid or has not been changed. » lue ; paraphrase conforme. | https://primer.style/product/ui-patterns/saving/ | 200 |
| T1S-34 | CLÉ | TENU | Données préservées ; avertissement au départ présenté comme une option ("you have the option to warn them"). | https://primer.style/product/ui-patterns/saving/ | 200 |
| T1S-35 | CLÉ | TENU | « Change saved » lue ; paraphrase conforme. | https://design.gitlab.com/usability/saving-and-feedback | 200 |
| T1S-36 | CLÉ | TENU | Phrase placée sous "Saving drafts" (brouillons). Pour l'auto-enregistrement, citer : "Auto-saving shouldn't be applied to data that might have financial, security, or privacy impacts". | https://design.gitlab.com/usability/saving-and-feedback | 200 |
| T1S-37 | CLÉ | TENU-CITATION-APPROX | "automatically detect and manage unsaved changes with save and discard actions." Confirmation facultative et garde de navigation confirmées. | https://shopify.dev/docs/api/app-bridge-library/apis/contextual-save-bar | 200 |
| T1S-38 | CLÉ | TENU | « Make each group a section. » lue ; paraphrase conforme. | https://shopify.dev/docs/api/app-home/patterns/templates/settings | 200 |
| T1S-39 | CLÉ | TENU | « Toggle switches should take immediate effect and should not require the user to click Save or Submit » lue ; paraphrase conforme. | https://www.nngroup.com/articles/toggle-switch-guidelines/ | 200 |
| T1S-40 | CLÉ | TENU | « The lack of any Save Changes functionality on a form […] fails to match the pattern of interaction » lue ; paraphrase conforme. | https://www.nngroup.com/articles/efficiency-vs-expectations/ | 200 |
| T1S-41 | CLÉ | TENU | « they usually want to have some confirmation » lue ; paraphrase conforme. | https://baymard.com/blog/checkout-usability-apply-buttons | 200 |
| T1S-42 | échantillon | TENU | « use return to save and esc to cancel » lue ; paraphrase conforme. | https://atlassian.design/components/inline-edit/usage | 200 |
| T1S-43 | CLÉ | TENU | « Less than 5% of the users we surveyed had changed any settings at all. » lue ; paraphrase conforme. | https://archive.uie.com/brainsparks/2011/09/14/do-users-change-their-settings/ | 200 |
| T1S-44 | CLÉ | TENU | "assumed Microsoft had delivered it turned off for a reason" ; en fait fichier initialisé à zéro sans réflexion. | https://archive.uie.com/brainsparks/2011/09/14/do-users-change-their-settings/ | 200 |
| T1S-45 | CLÉ | TENU | « In forms and applications, pre-populate fields with the most common value » lue ; paraphrase conforme. | https://www.nngroup.com/articles/the-power-of-defaults/ | 200 |
| T1S-46 | CLÉ | TENU | « typically have low usability because users often get lost » lue ; paraphrase conforme. | https://www.nngroup.com/articles/progressive-disclosure/ | 200 |
| T1S-47 | CLÉ | TENU | « many people are not aware of smartphone privacy and security settings, their defaults » lue ; paraphrase conforme. | https://blues.cs.berkeley.edu/blog/2021/07/13/users-expectations-about-and-use-of-smartphone-privacy-and-security-settings-chi-22/ | 200 |
| T1S-48 | CLÉ | TENU | « 92% of participants prefer at least one of the privacy options to be more private than the default » lue ; paraphrase conforme. | https://petsymposium.org/popets/2025/popets-2025-0148.php | 200 |
| T1S-49 | CLÉ | TENU | « Match the amount of friction to the blast radius. » lue ; paraphrase conforme. | https://primer.style/product/scenario-patterns/delete/ | 200 |
| T1S-50 | CLÉ | TENU | « Place high-impact deletions in a danger zone within settings » lue ; paraphrase conforme. | https://primer.style/product/scenario-patterns/delete/ | 200 |
| T1S-51 | CLÉ | TENU | « Prefer reversibility over confirmation » lue ; paraphrase conforme. | https://primer.style/product/scenario-patterns/delete/ | 200 |
| T1S-52 | CLÉ | TENU | « type the name of the repository you want to delete » lue ; paraphrase conforme. | https://docs.github.com/en/repositories/creating-and-managing-repositories/deleting-a-repository | 200 |
| T1S-53 | CLÉ | TENU | « Do not ask Are you sure you want to do this? » lue ; paraphrase conforme. | https://www.nngroup.com/articles/confirmation-dialog/ | 200 |
| T1S-54 | CLÉ | TENU | « Do not only rely on the red colour of a warning button » lue ; paraphrase conforme. | https://design-system.service.gov.uk/components/button/ | 200 |
| T1S-55 | CLÉ | TENU | Modale, saisie du nom si ressources liées, aucune friction si annulable. La date de restauration ne figure que dans l'exemple de code. | https://design.gitlab.com/patterns/destructive-actions/ | 200 |
| T1S-56 | CLÉ | TENU | « who performed the action, what the action was, and when it was performed » lue ; paraphrase conforme. | https://docs.github.com/en/organizations/keeping-your-organization-secure/managing-security-settings-for-your-organization/reviewing-the-audit-log-for-your-organization | 200 |
| T1S-57 | CLÉ | TENU | "Old value", "New value" ; "with a specific configuration setting open displays changes to that setting only". | https://docs.oracle.com/en/cloud/saas/b2c-service/famug/c-Audit-log-config-settings-bi1131977.html | 200 |
| T1S-58 | CLÉ | TENU | « roll back a flag to a previous version » lue ; paraphrase conforme. | https://launchdarkly.com/docs/home/observability/change-history | 200 |
| T1S-59 | CLÉ | TENU | « Totally empty states cause confusion about how and whether the system is working. » lue ; paraphrase conforme. | https://www.nngroup.com/articles/empty-state-interface-design/ | 200 |
| T1S-60 | CLÉ | TENU | « particularly harmful » lue ; paraphrase conforme. | https://www.nngroup.com/articles/empty-state-interface-design/ | 200 |
| T1S-61 | CLÉ | TENU | « Less than 1 second: Don't show a loading state. » lue ; paraphrase conforme. | https://primer.style/product/ui-patterns/loading/ | 200 |
| T1S-62 | CLÉ | TENU | « We don't want users to think they've suffered data loss. » lue ; paraphrase conforme. | https://primer.style/product/ui-patterns/degraded-experiences/ | 200 |
| T1S-63 | CLÉ | TENU | « If you don't know the reason for an error, don't make one up » lue ; paraphrase conforme. | https://atlassian.design/foundations/content/designing-messages/error-messages | 200 |
| T1S-64 | CLÉ | TENU | « as soon as the field loses focus » lue ; paraphrase conforme. | https://carbondesignsystem.com/patterns/forms-pattern/ | 200 |
| T1S-66 | CLÉ | TENU | « view the component but not modify it » lue ; paraphrase conforme. | https://carbondesignsystem.com/patterns/read-only-states-pattern/ | 200 |
| T1S-67 | CLÉ | TENU | « Submissions are reversible. » lue ; paraphrase conforme. | https://www.w3.org/WAI/WCAG22/Understanding/error-prevention-legal-financial-data.html | 200 |
| T1S-81 | CLÉ | NON TENU | Réglages coupés, date inconnue. Aucun mot sur un historique des changements absent ; un responsable Adobe évoque une migration des préférences. | https://community.adobe.com/t5/after-effects-bugs/after-effects-update-not-preserving-auto-save-settings/idi-p/13757310 | 200 |
| T1V-01 | CLÉ | TENU | « "Settings" are thrown all over the place » ; auteur : 15 ans sur le produit ; 06/10/2026. | https://discuss.frappe.io/t/overcomplicated-navigation-in-v16-and-a-user-experience-ux-disaster/165094 | 200 |
| T1V-02 | CLÉ | TENU | « At some places the same screen has different menu names » ; deux chemins donnés en exemple. | https://discuss.frappe.io/t/overcomplicated-navigation-in-v16-and-a-user-experience-ux-disaster/165094 | 200 |
| T1V-05 | CLÉ | TENU | « I know CMD+K and the "awesome bar" exists, but that's not the point here ». | https://discuss.frappe.io/t/overcomplicated-navigation-in-v16-and-a-user-experience-ux-disaster/165094 | 200 |
| T1V-07 | échantillon | TENU | « some features that were working fine were moved around unnecessarily and are now hidden » (Saved Filters). | https://discuss.frappe.io/t/overcomplicated-navigation-in-v16-and-a-user-experience-ux-disaster/165094 | 200 |
| T1V-08 | échantillon | TENU | Un développeur, défendant la nouvelle fenêtre : les habitués connaissent ces réglages, « but a new user does not ». | https://discuss.frappe.io/t/overcomplicated-navigation-in-v16-and-a-user-experience-ux-disaster/165094 | 200 |
| T1V-09 | échantillon | TENU | peterg (« My organization ») : « I built that hierarchy into my own custom app ». | https://discuss.frappe.io/t/overcomplicated-navigation-in-v16-and-a-user-experience-ux-disaster/165094 | 200 |
| T1V-10 | échantillon | NON TENU | La phrase décrit la propre application sur mesure de peterg, pas ERPNext ; il n'y juge pas ce rangement à part. | https://discuss.frappe.io/t/overcomplicated-navigation-in-v16-and-a-user-experience-ux-disaster/165094 | 200 |
| T1V-11 | CLÉ | TENU | « a lot of things in forms must be moved into settings section » (page 3, 18/04/2022). | https://discuss.frappe.io/t/if-you-were-to-abandon-erpnext-what-would-be-the-reason/88513?page=3 | 200 |
| T1V-13 | CLÉ | TENU | « in the early stages, it's just overwhelming » (au sujet des modules et champs d'un ERP). | https://discuss.frappe.io/t/if-you-were-to-abandon-erpnext-what-would-be-the-reason/88513?page=3 | 200 |
| T1V-15 | CLÉ | TENU | « Going alone to implement erpnext is very risky » ; documentation insuffisante, pas de contrat de support adapté. | https://discuss.frappe.io/t/if-you-were-to-abandon-erpnext-what-would-be-the-reason/88513?page=3 | 200 |
| T1V-16 | CLÉ | TENU | « when first time login, setup failed. retry setup, stuck on wrapping up » (21/03/2020). | https://discuss.frappe.io/t/so-disappointed-with-setup-wizard/59497 | 200 |
| T1V-17 | CLÉ | TENU | « It feels like the product assumes users are already experts » (à propos du déploiement ; 14/03/2026). | https://discuss.frappe.io/t/the-onboarding-deployment-experience-of-frappe-erpnext-is-unnecessarily-confusing-for-new-users/161474 | 200 |
| T1V-18 | CLÉ | TENU | « follow a logical order, otherwise you end up redoing things later. There isn't a single official "blueprint" ». | https://discuss.frappe.io/t/why-doesnt-frappe-have-a-course-on-how-to-setup-erpnext-for-any-business-from-scratch/163302 | 200 |
| T1V-23 | échantillon | TENU | Rapports Odoo 15 modifiés (Studio), Odoo 16 : « many of the reports now return errors ». | https://www.odoo.com/forum/help-1/revert-reports-219214 | 200 |
| T1V-25 | CLÉ | TENU | « I don't see where to learn about my options » ; à l'aise en comptabilité ; 08/12/2019. | https://www.dolibarr.org/forum/t/clear-new-user-documentation/18222 | 200 |
| T1V-27 | CLÉ | TENU | « I'm a new small business owner and I dont understand the workflow » (29/08/2018). | https://dolibarr.org/forum/12-howto-help/28195-new-to-dolibarr-a-couple-questions | 200 |
| T1V-28 | échantillon | TENU | « besides the core settings, there are also hidden settings » (aljawaid, 30/08/2018). | https://dolibarr.org/forum/12-howto-help/28195-new-to-dolibarr-a-couple-questions | 200 |
| T1V-29 | CLÉ | TENU | Phrase exacte, 30/01/2024 ; « C'est super bien » ; utilisé par son ancienne entreprise. | https://www.free-work.com/fr/tech-it/forum/t/quel-logiciel-de-facturation-pour-debutant-ae | 200 |
| T1V-31 | CLÉ | TENU | « sur odoo, je n'ai pas trouvé comment personnaliser le modèle de facture » (13/01/2015). | https://linuxfr.org/forums/general-cherche-logiciel/posts/resolu-logiciel-pour-generer-des-devis-et-factures-mais-pas-un-crm | 200 |
| T1V-32 | CLÉ | TENU | « se faire accompagner » : « beaucoup de menus, de modules, de paramètres, de possibilités » (08/2020). | https://linuxfr.org/users/tisaac/journaux/comment-quitter-odoo-enterprise | 200 |
| T1V-37 | échantillon | NON TENU | Deux auteurs fondus : « every small change » vient d'avin01, qui n'a pas utilisé Odoo ; le développeur (bapetel) ne le dit pas. | https://news.ycombinator.com/item?id=46920322 | 200 |
| T1V-41 | CLÉ | TENU | « I still Google what functions are located where » ; menus changés entre mises à jour ; 05/11/2026 ; carte cadeau. | https://www.capterra.com/p/135618/Odoo/reviews/?rating=2 | 200 |
| T1V-42 | CLÉ | TENU | « understanding where to find certain options and features » ; repris de G2 ; 08/12/2026. | https://www.capterra.com/p/135618/Odoo/reviews/?rating=2 | 200 |
| T1V-43 | CLÉ | TENU | « Very difficult to set up » ; déconseillé aux micro-entreprises ; président ; 03/11/2026. | https://www.capterra.com/p/135618/Odoo/reviews/?rating=2 | 200 |
| T1V-44 | CLÉ | TENU | « Easy to set up for an experienced person » ; « Difficult for a Novice to set up » (11/11/2022). | https://www.capterra.com/p/159500/Dolibarr-ERP-CRM/reviews/ | 200 |
| T1V-45 | échantillon | TENU | « grande souplesse de paramétrage » ; UI/UX « un peu dépassées » ; directeur commercial ; 16/11/2026. | https://www.capterra.com/p/159500/Dolibarr-ERP-CRM/reviews/ | 200 |
| T1V-46 | échantillon | TENU | « The initial setup was easy » (13/11/2026) ; avis G2, invité par l'éditeur, carte cadeau. | https://www.capterra.com/p/127994/Jobber/reviews/ | 200 |
| T1V-47 | CLÉ | TENU | « It wasn't the most obvious that "Company Details" … referred to my own » (11/05/2023, auto-hébergé). | https://forum.invoiceninja.com/t/company-info-partially-replaced-by-clients-info-on-invoice/13282 | 200 |
| T1V-48 | CLÉ | TENU | Réglages et Edit mènent à des champs différents ; « Can this be changed for consistency » (hébergé). | https://forum.invoiceninja.com/t/lack-of-consistency-to-changing-client-email-in-the-software/12531 | 200 |
| T2F-02 | CLÉ | TENU | Familles Accounts, Technicians/employees, Permissions, Dispatch Board, Operations, Marketing, Alerts ; « Setup checklist » numérotée. | https://help.servicetitan.com/docs/settings.md | 200 |
| T2F-03 | CLÉ | TENU | « Once setup is complete » : « Your team can log in with the right access levels, dispatch and job workflows are configured ». | https://help.servicetitan.com/docs/settings.md | 200 |
| T2F-04 | CLÉ | TENU | Security > Audit Trails ; journal des changements de rôles ou permissions. Citation présente. | https://help.servicetitan.com/v1/docs/manage-audit-trail-in-servicetitan.md | 200 |
| T2F-05 | CLÉ | TENU | Date, Record Name, Type, Action by, Action, détail Before/After ; filtres et recherche. | https://help.servicetitan.com/v1/docs/manage-audit-trail-in-servicetitan.md | 200 |
| T2F-07 | CLÉ | TENU | Operations > Document Templates ; Published, Draft, Changed ; statut Active/Inactive. | https://help.servicetitan.com/docs/document-templates-overview.md | 200 |
| T2F-08 | CLÉ | TENU | « Pre-designed templates cannot be edited » ; on duplique. | https://help.servicetitan.com/docs/document-templates-overview.md | 200 |
| T2F-09 | CLÉ | TENU | Aperçu dans l'éditeur, « Save and Preview » télécharge un PDF ; avertissement composant obligatoire. | https://help.servicetitan.com/docs/document-templates-overview.md | 200 |
| T2F-10 | CLÉ | TENU | Archivage vers « Archived Templates », désarchivage possible. | https://help.servicetitan.com/docs/document-templates-overview.md | 200 |
| T2F-11 | CLÉ | TENU | Settings > Communications ; jetons glissés dans Body ; « Preview Edits » puis Save. | https://help.servicetitan.com/docs/customize-notification-message-templates.md | 200 |
| T2F-13 | CLÉ | TENU | Integrations > API Application Access ; « Allow Access » ; deux droits Generate / Manage. | https://help.servicetitan.com/docs/get-started-with-api-dev-portal-v2.md | 200 |
| T2F-14 | CLÉ | TENU | Environnement créé sur demande, « clone of your production system and production data ». | https://help.servicetitan.com/docs/get-started-with-api-dev-portal-v2.md | 200 |
| T2F-18 | CLÉ | TENU | Messages automatiques client et équipe, « including delivery method (text/email) and message templates ». | https://help.housecallpro.com/en/articles/7919484-settings-page-overview | 200 |
| T2F-21 | CLÉ | TENU | Pipeline : Automations et colonnes/statuts personnalisables dans la même entrée. | https://help.housecallpro.com/en/articles/7919484-settings-page-overview | 200 |
| T2F-22 | échantillon | TENU | « Configure estimate deposit payments, default expiration, approval options, and e-signature requirements. » | https://help.housecallpro.com/en/articles/7919484-settings-page-overview | 200 |
| T2F-25 | échantillon | TENU | Appliquer un modèle ensuite « will not delete any existing information on the job ». | https://help.housecallpro.com/en/articles/9101271-using-job-templates | 200 |
| T2F-26 | CLÉ | TENU | Valeur supprimée retirée des travaux et « no longer be available in reports ». | https://help.housecallpro.com/en/articles/5610489-get-started-with-job-fields | 200 |
| T2F-29 | CLÉ | TENU | « only Admin users can generate API Keys » ; nom, « Full access or Read-only ». | https://help.housecallpro.com/en/articles/8505035-api-overview | 200 |
| T2F-32 | échantillon | TENU | Avertit du nombre lié à factures/paiements/devis gagné ; trois choix ; 100 ou moins immédiat avec undo, sinon arrière-plan. | https://help.housecallpro.com/en/articles/16546312-delete-multiple-jobs-at-once | 200 |
| T2F-34 | CLÉ | TENU | Quatre groupes : général (ordre), client (portail, courriel), responsables, mapping External System ID. | https://intercom.help/enerflo/en/articles/12903597-admins-how-to-create-or-update-your-milestones | 200 |
| T2F-36 | CLÉ | TENU | « If no project manager is assigned, these replacements are left blank. » | https://intercom.help/enerflo/en/articles/12903597-admins-how-to-create-or-update-your-milestones | 200 |
| T2F-42 | CLÉ | TENU | Clé limitée, « limited scope », pour pousser des leads ; créée par un admin. | https://docs.enerflo.io/docs/api-key-limited-use.md | 200 |
| T2F-44 | CLÉ | TENU | Envois filtrés journalisés ; « view sent and filtered webhooks in Settings > Webhooks > Jobs ». | https://docs.enerflo.io/docs/enerflo-20-event-filtering.md | 200 |
| T2F-45 | CLÉ | TENU | Condition Tester : ID d'un job réel, Pass / Fail / Error. | https://docs.enerflo.io/docs/enerflo-20-event-filtering.md | 200 |
| T2F-46 | CLÉ | TENU | « does not offer a sandbox » ; leads d'essai en compte réel avec « test » dans le nom. | https://docs.enerflo.io/docs/testing-your-integration.md | 200 |
| T2F-47 | CLÉ | TENU | Nouveaux écrans webhooks ; déclenchement sur un jalon ; filtres avant envoi. | https://help.gosolo.io/2023-release-notes | 200 |
| T2F-52 | CLÉ | TENU | Plusieurs modèles de mails ; exemples par retard de 7 et 12 jours. | https://www.pennylane.com/fr/blog/produit/automatisez-gestion-ventes | 200 |
| T2F-53 | échantillon | TENU | Collection Ventes : « Configuration de la facturation » et « Envois et relances ». | https://help.pennylane.com/fr/collections/4141-ventes | 200 |
| T2F-54 | CLÉ | TENU | Settings > Notifications > Webhooks ; ligne : menu > Send test. | https://help.shopify.com/en/manual/fulfillment/setup/notifications/webhooks | 200 |
| T2F-57 | échantillon | TENU | Recherche sur mots exacts ; certains réglages pas encore dans la recherche. | https://www.notion.com/help/workspace-settings | 200 |
| T2F-61 | CLÉ | TENU | Journal réservé Enterprise, 365 jours ; délai de corbeille personnalisé « on Enterprise Plans » (seule « rétention » réglable lue ici). | https://www.notion.com/help/audit-log | 200 |
| T2F-62 | CLÉ | TENU | « Removed workspace users remain searchable and appear with a Removed label. » | https://www.notion.com/help/audit-log | 200 |
| T2F-63 | CLÉ | TENU | DocType, événement, conditions, en-têtes, Webhook Secret, case Enabled. | https://docs.frappe.io/framework/user/en/guides/integration/webhooks.md | 200 |
| T2F-64 | CLÉ | TENU | « A webhook request log is created for every successful request ». La parenthèse du point est un avis de la lane. | https://docs.frappe.io/framework/user/en/guides/integration/webhooks.md | 200 |
| T2F-65 | CLÉ | TENU | Charge, réponse, code ; « only view logs of last 24 hours ». | https://docs.frappe.io/cloud/webhook-attempt-logs.md | 200 |
| T2F-69 | CLÉ | TENU | Deux formats supprimés, toute la liste disparue ; corbeille n'en liste que deux ; contournement par historique puis import. | https://discuss.frappe.io/t/urgent-restore-print-formats/43601 | 200 |
| T2F-71 | CLÉ | TENU | Copie de production, déploiement partiel, vérification de dépendances, journal unifié des déploiements. | https://www.zoho.com/crm/sandbox.html | 200 |
| T2F-72 | échantillon | TENU | Export via Setup, hebdo ou mensuel selon édition ; zip supprimés après 48 heures. | https://trailhead.salesforce.com/content/learn/modules/lex_implementation_data_management/lex_implementation_data_export | 200 |
| T2F-73 | CLÉ | TENU | 180 jours ; l'écran montre les 20 entrées les plus récentes. | https://gearset.com/blog/salesforce-audit-trail/ | 200 |
| T2F-74 | CLÉ | TENU | Certains changements montrent X vers Y ; « most complex metadata changes don't ». | https://gearset.com/blog/salesforce-audit-trail/ | 200 |
| T2F-75 | CLÉ | TENU | Petite équipe d'admins ; réglages changés « most likely by an erroneous click ». | https://experienceleaguecommunities-beta.adobe.com/workfront-23/track-admin-global-setting-changes-135552 | 200 |
| T2F-76 | échantillon | TENU | Taxes, paiements, numérotation, SMTP, applications, SMS, agences (الفروع), modèles. | https://docs.daftra.com/category/%D8%A7%D9%84%D8%A5%D8%B9%D8%AF%D8%A7%D8%AF%D8%A7%D8%AA/ | 200 |
| T2F-79 | CLÉ | TENU | Filtres action, acteur, mot-clé, période ; « no log can be deleted or hidden ». | https://docs.daftra.com/en/tutorial/system-activity-log-report/ | 200 |
| T2F-81 | CLÉ | TENU | 22 novembre 2026 : six variables ajoutées à la liste « المنشأة » ; entrée voisine pour clients/fournisseurs. | https://www.qoyod.com/release_categories/improvement/ | 200 |
| T2S-01 | CLÉ | TENU | « command results are clicked 6.4 times as often as help documentation » ; un million d'utilisateurs échantillonnés. | https://www.dcs.gla.ac.uk/~horatiu/static/documents/search_in_office.pdf | 200 |
| T2S-02 | CLÉ | TENU | « Roughly 10% of query strings account for 80% of searches in our sample ». | https://www.dcs.gla.ac.uk/~horatiu/static/documents/search_in_office.pdf | 200 |
| T2S-03 | CLÉ | TENU | « more than 26% of queries are approximate repetitions of a previously issued query » (utilisateurs fréquents). | https://www.dcs.gla.ac.uk/~horatiu/static/documents/search_in_office.pdf | 200 |
| T2S-04 | CLÉ | TENU | Faible recouvrement des requêtes ; elles « vary widely ». Réserve : l'article avance aussi des commandes propres à chacun ; synonymes = déduction. | https://www.dcs.gla.ac.uk/~horatiu/static/documents/search_in_office.pdf | 200 |
| T2S-05 | CLÉ | TENU | Plus de 400 réglages, « many users having issues finding settings » ; tests avec mots alternatifs et fautes de frappe. | https://code.visualstudio.com/blogs/2018/04/25/bing-settings-search | 200 |
| T2S-06 | échantillon | TENU | 6,1 à 16,7 % réglés par la majorité ; jusqu'à 54,1 % rarement ; logiciels système (stockage, Apache, MySQL). | https://cseweb.ucsd.edu/~tixu/papers/fse15.pdf | 200 |
| T2S-08 | CLÉ | TENU | Résultats avec emplacement, surlignage, réglages accessibles seulement. Réserve : la page est datée (9 octobre 2026), pas « non datée ». | https://matthiasfrank.de/en/notion-updates/notion-settings-search-for-a-setting-instead-of-clicking-through-the-menu | 200 |
| T2S-09 | CLÉ | TENU | « search for settings by name or description » ; flèches, Entrée, Ctrl/Cmd-F. | https://obsidian.md/changelog/2026-07-30-desktop-v1.13.4/ | 200 |
| T2S-10 | CLÉ | TENU | 110 participants ; 64 % avec liens directs dans une condition ; moins de 25 % avec la disposition actuelle. | https://www.cylab.cmu.edu/news/2023/05/17-less-is-not-more.html | 200 |
| T2S-11 | CLÉ | TENU | 24 personnes ; « Almost all participants required assistance finding privacy choices ». | https://www.cylab.cmu.edu/news/2020/06/11-privacy-choices-websites.html | 200 |
| T2S-14 | CLÉ | TENU | « Grids are no good for this type of thing » ; liste à une colonne sur chaque page de réglages. | https://www.lessannoyingcrm.com/blog/redesign-settings | 200 |
| T2S-15 | CLÉ | TENU | L'ancienne page « Personal preferences » était « a graveyard » ; réglages du calendrier déplacés dans le calendrier. | https://www.lessannoyingcrm.com/blog/redesign-settings | 200 |
| T2S-16 | CLÉ | TENU | Page d'équipe : « a summary of what features have been enabled and basic details about the configuration », puis détail. | https://linear.app/changelog/2024-12-18-personalized-sidebar | 200 |
| T2S-17 | échantillon | TENU | Account, Features, Administration (admins only), Your teams ; tableaux filtrables ; notifications par canal. | https://linear.app/changelog/2024-12-18-personalized-sidebar | 200 |
| T2S-19 | CLÉ | TENU | Moins de bruit, alignement, contraste des textes renforcé, moins de « chrome » bleu, Inter Display pour les titres. | https://linear.app/now/how-we-redesigned-the-linear-ui | 200 |
| T2S-20 | CLÉ | TENU | Densité de la navigation augmentée ; thèmes clair et sombre ; variable de contraste. | https://linear.app/now/how-we-redesigned-the-linear-ui | 200 |
| T2S-22 | CLÉ | TENU | Retrait de la page « General » ; entretiens, tests, tri de cartes, données d'usage ; préférences inchangées. | https://blog.mozilla.org/en/firefox/firefox-settings/ | 200 |
| T2S-24 | CLÉ | NON TENU | Difficile à trouver, 13 pouces débordé : oui. Aucune mention de contraste ; on lit « blur of black lines » et icônes décolorées. | https://forum.ghost.org/t/the-settings-page-redesign/42063 | 200 |
| T2S-29 | CLÉ | TENU | Colonne unique ; taille selon la saisie attendue ; « Avoid Reset and Clear buttons ». | https://www.nngroup.com/articles/web-form-design/ | 200 |
| T2S-30 | CLÉ | TENU | Description et champs en colonnes, trois phrases au plus ; plus d'espace entre groupes. | https://eui.elastic.co/docs/components/forms/layouts/usage/ | 200 |
| T2S-31 | CLÉ | TENU | « reduced the overall number of fixations by nearly half ». Réserve : la page ne donne pas la taille de l'échantillon. | https://www.uxmatters.com/mt/archives/2006/07/label-placement-in-forms.php | 200 |
| T2S-32 | CLÉ | TENU | Baymard : au-dessus sur mobile ; Fluent : « top-aligned » par défaut ; web.dev (ar) : au-dessus du contrôle. | https://baymard.com/blog/mobile-form-usability-label-position ; https://fluent2.microsoft.design/components/web/react/core/field/usage ; https://web.dev/learn/forms/design-basics?hl=ar | 200 |
| T2S-33 | CLÉ | TENU | NN/g : effet immédiat, pas avec Enregistrer, case sinon ; Carbon « occur immediately » ; Atlassian « instantly ». | https://www.nngroup.com/articles/toggle-switch-guidelines/ ; https://carbondesignsystem.com/components/toggle/usage/ ; https://atlassian.design/components/toggle/usage | 200 |
| T2S-34 | CLÉ | TENU | Libellé court, non neutre, mot-clé en tête, pas de question ; décrit l'état activé. | https://www.nngroup.com/articles/toggle-switch-guidelines/ | 200 |
| T2S-35 | CLÉ | TENU | Même libellé quel que soit l'état ; interrupteur désactivé : expliquer pourquoi. | https://atlassian.design/components/toggle/usage | 200 |
| T2S-36 | CLÉ | TENU | Interrupteur pour mettre en valeur ou réglage principal ; cases pour une hiérarchie. | https://developer.apple.com/design/human-interface-guidelines/toggles.md | 200 |
| T2S-37 | CLÉ | TENU | 94,4 / 93,0 / 91,5 % ; 72+71+71 = 214 réponses ; « too close to call a true winner ». | https://sparkbox.com/foundry/switches_vs_radio_buttons_vs_check_boxes_which_are_best_binary_selections_first_click_test_usibility_ux_research | 200 |
| T2S-39 | CLÉ | TENU | Android (ar) : afficher l'état sous le titre ; Material 1 : « Show the setting's status instead ». | https://source.android.com/docs/core/settings/settings-guidelines?hl=ar ; https://m1.material.io/patterns/settings.html | 200 |
| T2S-40 | échantillon | TENU | Libellés clairs, explication si besoin, « provide a direct link or button ». | https://developer.apple.com/design/human-interface-guidelines/writing.md | 200 |
| T2S-41 | échantillon | TENU | Fluent et Elastic en casse phrase, SAP en casse de titre ; Elastic sans deux-points, SAP avec. | https://fluent2.microsoft.design/components/web/react/core/field/usage ; https://eui.elastic.co/docs/content/writing/guidelines ; https://www.sap.com/design-system/fiori-design-web/v1-96/foundations/writing-and-wording/ux-writing/ui-text-guidelines-for-sap-fiori | 200 |
| T2S-42 | CLÉ | TENU | « Don't use tooltips for information that is vital to task completion ». | https://www.nngroup.com/articles/tooltip-guidelines/ | 200 |
| T2S-43 | CLÉ | TENU | Le placeholder disparaît ; « Use helper text to explain accepted values or required formats », toujours visible. | https://fluent2.microsoft.design/components/web/react/core/field/usage | 200 |
| T2S-44 | CLÉ | TENU | « explain what went wrong and how to fix it » ; reprendre les mots de la question ; ne pas vider les champs. | https://design-system.service.gov.uk/components/error-message/ | 200 |
| T2S-45 | CLÉ | TENU | Erreur au plus tôt à la sortie d'un champ non vide ; champs vides validés à l'envoi. | https://www.smashingmagazine.com/2022/09/inline-validation-web-forms-ux/ | 200 |
| T2S-46 | CLÉ | TENU | 3.3.3 niveau AA : suggestions connues fournies à l'utilisateur, sauf risque pour la sécurité ou le but. | https://www.w3.org/WAI/WCAG22/Understanding/error-suggestion.html | 200 |
| T2S-47 | CLÉ | TENU | 24 x 24 px ou espacement ; « For important links/controls, consider aiming for the stricter 2.5.5 ». | https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html | 200 |
| T2S-48 | CLÉ | TENU | « sticky footers, sticky headers, and non-modal dialogs » peuvent masquer l'élément focalisé (AA). | https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html | 200 |
| T2S-49 | CLÉ | TENU | 3.2.2 : pas de changement de contexte sauf si l'utilisateur a été prévenu avant. | https://www.w3.org/WAI/WCAG22/Understanding/on-input.html | 200 |
| T2S-50 | CLÉ | TENU | 3.3.7 : information déjà saisie dans le processus auto-remplie ou proposée. | https://www.w3.org/WAI/WCAG22/Understanding/redundant-entry.html | 200 |
| T2S-51 | CLÉ | TENU | « tab groups: local scopes that "reset" the tab index within their region ». | https://zed.dev/blog/settings-ui | 200 |
| T2S-54 | CLÉ | TENU | Onglet historique sur tous les réglages : numéro, date, administrateur ; comparer côte à côte ; restaurer. | https://docs.omnissa.com/DEMAdminGuide-V2503/VersionHistory | 200 |
| T2S-55 | CLÉ | TENU | Date, utilisateur, description ; Restore, confirmer, Publish. | https://developers.cloudflare.com/zaraz/history/versions | 200 |
| T2S-56 | CLÉ | TENU | Version courante sauvée avant restauration ; versions nommables ; durée selon l'offre ; réglages du flux sans version. | https://docs.n8n.io/workflows/history/ | 200 |
| T2S-57 | CLÉ | TENU | Valeurs avant/après ; seuls les enregistrements supprimés depuis 3 jours sont restaurables. | https://www.zoho.com/creator/newhelp/app-settings/understand-audit-trail.html | 200 |
| T2S-58 | CLÉ | TENU | Filtres, export, All Logs 30 jours. Réserve : le langage courant passe par Claude/ChatGPT via connecteur, pas un assistant intégré. | https://knowledge.hubspot.com/account-management/view-and-export-account-activity-history | 200 |
| T2S-65 | CLÉ | TENU | 28 configurateurs ; 23 ne montrent pas l'état courant de la configuration. | https://ceur-ws.org/Vol-2068/wii1.pdf | 200 |
| T2V-03 | échantillon | TENU | « Business owners do not want everyone seeing their bank account balance » ; 16/07/2025 | https://productideas.xero.com/forums/967121-users-setup/suggestions/44960731-user-role-restrict-access-to-specific-settings | 200 |
| T2V-07 | échantillon | TENU | Texte publicitaire Control-C : « I hope they don't poke around the salaries or bank accounts » ; 19/09/2025 | https://productideas.xero.com/forums/967121-users-setup/suggestions/44960731-user-role-restrict-access-to-specific-settings | 200 |
| T2V-08 | CLÉ | TENU | « restrict the users who can make changes to the branding themes » ; 20/05/2025 | https://productideas.xero.com/forums/967121-users-setup/suggestions/44960731-user-role-restrict-access-to-specific-settings | 200 |
| T2V-10 | CLÉ | TENU | « Anyone with Xero access (excl read only) can go and adjust the bank account » ; 19/09/2022 | https://productideas.xero.com/forums/967121-users-setup/suggestions/45708967-user-roles-restrict-access-to-invoice-settings | 200 |
| T2V-11 | CLÉ | TENU | « users have edited bank details so that the money comes to them » ; 06/04/2024 | https://productideas.xero.com/forums/967121-users-setup/suggestions/45708967-user-roles-restrict-access-to-invoice-settings | 200 |
| T2V-12 | CLÉ | TENU | « risk of a non-authorised user adding their own payment links » ; 06/02/2026 | https://productideas.xero.com/forums/967121-users-setup/suggestions/45708967-user-roles-restrict-access-to-invoice-settings | 200 |
| T2V-14 | échantillon | TENU | « clients are going in and changing figures once the tax return has been completed » ; 19/09/2022 | https://productideas.xero.com/forums/967121-users-setup/suggestions/44961535-user-access-lock-dates-specify-user-access | 200 |
| T2V-22 | échantillon | TENU | Nouveaux journaux manuels ; « I have reverted back to the old system » ; ancien voué à être remplacé | https://productideas.xero.com/forums/939198-for-small-businesses/suggestions/45631876-history-record-changes-to-lock-dates | 200 |
| T2V-26 | échantillon | TENU | « Who turned an automation/integration on or off » ; « 8 months ago » | https://community.monday.com/feature-requests/post/activity-log-for-automations-integrations-iYyrCufwfzNKVq6 | 200 |
| T2V-28 | échantillon | TENU | Droit prix retiré à User2 : « l'accès au prix de User1 est automatiquement supprimé » | https://communityhub.sage.com/fr/sage-100/f/discussion-generale/259870/probleme-acces-l-acces-au-prix-de-user1-est-automatiquement-supprime | 200 |
| T2V-30 | CLÉ | TENU | « le modèle d'impression ne contient pas ce champs » | https://communityhub.sage.com/fr/sage-100/f/discussion-generale/263154/supprimer-le-champs-exemplaire-provisoire-dans-la-marge-gauche-de-mon-facture-lors-de-l-impression | 200 |
| T2V-31 | CLÉ | TENU | Case à la page « Loi Anti-Fraude TVA », Paramètres Société ; réponse d'un partenaire | https://communityhub.sage.com/fr/sage-100/f/discussion-generale/263154/supprimer-le-champs-exemplaire-provisoire-dans-la-marge-gauche-de-mon-facture-lors-de-l-impression | 200 |
| T2V-32 | CLÉ | NON TENU | « Merci pour cette info, bien utile pour une association non soumise à la TVA » : info donnée par un partenaire, pas « découverte par hasard » | https://communityhub.sage.com/fr/sage-100/f/discussion-generale/263154/supprimer-le-champs-exemplaire-provisoire-dans-la-marge-gauche-de-mon-facture-lors-de-l-impression | 200 |
| T2V-33 | CLÉ | TENU | « pour le transférer du compte d'exemple sur le compte officiel » | https://communityhub.sage.com/fr/sage-50/f/discussion-generale/274306/modeles-de-factures-devis/658939 | 200 |
| T2V-34 | CLÉ | TENU | « j'ai besoin d'un modèle avec le logo situé à gauche » ; retirer l'adresse de livraison | https://communityhub.sage.com/ca/sage_50/f/soutien-technique/248459/modification-au-modele-de-facture | 200 |
| T2V-35 | CLÉ | NON TENU | Simple question « Comment personnaliser sa facture et supprimer des caractéristiques… » ; ni « gérant » ni « bloqué » sur la page | https://communityhub.sage.com/fr/sage-active/f/discussion-generale/271604/sage-active-personnalisation-facture | 200 |
| T2V-36 | CLÉ | TENU | « comment modifier les paramètres par défaut du modèle de facture » | https://communityhub.sage.com/fr/sage-50/f/discussion-generale/247607/modifier-modele-de-facture-par-defaut | 200 |
| T2V-37 | CLÉ | TENU | « فإن التغيير سينعكس على جميع الفواتير القديمة » | https://www.qoyod.com/knowledge-base/%d8%aa%d8%a3%d8%ab%d9%8a%d8%b1-%d8%aa%d8%b9%d8%af%d9%8a%d9%84-%d8%a7%d8%b3%d9%85-%d8%a7%d9%84%d9%85%d9%86%d8%b4%d8%a3%d8%a9-%d9%85%d9%86-%d8%a7%d9%84%d8%a5/ | 200 |
| T2V-38 | CLÉ | TENU | Nom juste à l'aperçu, ancien dans le PDF ; un modèle par type de facture | https://www.qoyod.com/knowledge-base/%d8%aa%d8%a3%d8%ab%d9%8a%d8%b1-%d8%aa%d8%b9%d8%af%d9%8a%d9%84-%d8%a7%d8%b3%d9%85-%d8%a7%d9%84%d9%85%d9%86%d8%b4%d8%a3%d8%a9-%d9%85%d9%86-%d8%a7%d9%84%d8%a5/ | 200 |
| T2V-39 | CLÉ | TENU | Numéro fiscal sans effet sur les factures approuvées ou payées | https://www.qoyod.com/knowledge-base/%d8%aa%d8%a3%d8%ab%d9%8a%d8%b1-%d8%aa%d8%ad%d8%af%d9%8a%d8%ab-%d8%a7%d9%84%d8%b1%d9%82%d9%85-%d8%a7%d9%84%d8%b6%d8%b1%d9%8a%d8%a8%d9%8a-%d9%81%d9%8a-%d8%a7/ | 200 |
| T2V-40 | CLÉ | TENU | Réimpression Flavors : le nouveau numéro s'affiche | https://www.qoyod.com/knowledge-base/%d8%a7%d9%84%d8%b1%d9%82%d9%85-%d8%a7%d9%84%d8%b6%d8%b1%d9%8a%d8%a8%d9%8a-%d9%81%d9%8a-%d9%81%d9%84%d9%8a%d9%81%d8%b1%d8%b2/ | 200 |
| T2V-41 | échantillon | TENU | « النظام لا يتحقق من صحة الرقم ولا من عدد خاناته » | https://www.qoyod.com/knowledge-base/%d8%a7%d9%84%d8%b1%d9%82%d9%85-%d8%a7%d9%84%d8%b6%d8%b1%d9%8a%d8%a8%d9%8a-%d9%81%d9%8a-%d9%81%d9%84%d9%8a%d9%81%d8%b1%d8%b2/ | 200 |
| T2V-43 | CLÉ | TENU | Petite entreprise, un mois d'usage : « I find my modules messy and I want to start fresh » | https://www.odoo.com/fr_FR/forum/aide-1/odoo-set-up-help-286024 | 200 |
| T2V-44 | CLÉ | TENU | « I have accidentally deleted a lot of the views » ; ne sait pas les remettre | https://www.odoo.com/fr_FR/forum/aide-1/odoo-set-up-help-286024 | 200 |
| T2V-45 | CLÉ | TENU | Cybrosys : nouvelle base puis réimport des données | https://www.odoo.com/fr_FR/forum/aide-1/odoo-set-up-help-286024 | 200 |
| T2V-46 | CLÉ | TENU | Reset Report « only removes recent changes. It does not revert to the original » (Odoo 17) | https://www.odoo.com/forum/help-1/reset-sales-order-template-262417 | 200 |
| T2V-47 | CLÉ | TENU | « if i change some settings and want to undo them whats the process » ; 22534 vues ; Odoo 11 | https://www.odoo.com/forum/help-1/how-to-reset-to-default-settings-173260 | 200 |
| T2V-48 | CLÉ | TENU | Recherche par auteur : « Use the "Created by" filter. » | https://www.odoo.com/forum/help-1/how-to-reset-to-default-settings-173260 | 200 |
| T2V-49 | échantillon | TENU | Hypothèse : « someone had almost certainly been messing about with their sales invoice layout » | https://www.accountingweb.co.uk/node/205628 | 200 |
| T2V-54 | échantillon | TENU | « nobody had been introduced to recurring purchase lines » ; mars 2026 | https://www.hammer.net/what-a-support-partner-actually-sees-when-they-look-under-the-hood/ | 200 |
| T3F-03 | échantillon | TENU | Suppression programmée 48 h après code ; tous les admins prévenus par e-mail. | https://linear.app/docs/workspaces | 200 |
| T3F-13 | CLÉ | TENU | Le propriétaire principal est seul à pouvoir supprimer l'espace ou transférer la propriété. | https://slack.com/help/articles/360038161033 | 200 |
| T3F-14 | CLÉ | TENU | Mot de passe demandé ; « Le transfert aura lieu immédiatement. » | https://slack.com/help/articles/204401633 | 200 |
| T3F-15 | CLÉ | TENU | Slack peut aider si entreprise, institution ou entité juridique, sans garantie d'éligibilité. | https://slack.com/help/articles/204401633 | 200 |
| T3F-16 | CLÉ | TENU | Recommande d'ajouter le transfert de propriété au processus de départ. | https://slack.com/help/articles/360038161033 | 200 |
| T3F-18 | CLÉ | TENU | « We strongly encourage that all workspaces have multiple owners » ; « Last updated 4 months ago ». | https://support.airtable.com/docs/how-to-transfer-ownership-of-a-base-or-workspace | 200 |
| T3F-19 | CLÉ | TENU | La carte reste débitée après transfert complet de l'espace. | https://support.airtable.com/docs/how-to-transfer-ownership-of-a-base-or-workspace | 200 |
| T3F-20 | CLÉ | TENU | Si aucune option de récupération du compte ne marche, le support ne peut pas aider (question d'accès au compte, pas de transfert). | https://support.airtable.com/docs/how-to-transfer-ownership-of-a-base-or-workspace | 200 |
| T3F-21 | échantillon | TENU | Limite mensuelle atteinte : attendre le 1er du mois suivant ou monter d'offre. | https://support.airtable.com/docs/what-to-do-if-you-see-an-over-limits-warning | 200 |
| T3F-24 | échantillon | TENU | Après suppression GitHub ne restaure rien ; faire une copie avant. | https://docs.github.com/en/organizations/managing-organization-settings/deleting-an-organization-account | 200 |
| T3F-25 | CLÉ | TENU | Ajouter un propriétaire, vérifier son accès aux réglages, faire mettre à jour le paiement, se retirer. | https://docs.github.com/en/organizations/managing-organization-settings/transferring-organization-ownership | 200 |
| T3F-26 | échantillon | TENU | Rubriques « Changes that occur automatically » et « Changes that aren't automatic » (les « » français sont une traduction). | https://docs.github.com/en/organizations/managing-organization-settings/renaming-an-organization | 200 |
| T3F-29 | CLÉ | TENU | Champs importants laissés incomplets marqués à côté du crayon ; publié 10 Dec 2021. | https://www.solargraf.com/help-center/article/tailor-your-account | 200 |
| T3F-31 | échantillon | TENU | « If you're unable to edit any fields » : droits probablement insuffisants. La page ne parle pas d'aspect grisé (détail à ne pas reprendre). | https://www.solargraf.com/help-center/article/tailor-your-account | 200 |
| T3F-33 | échantillon | TENU | Project Settings : formats de noms par défaut, DocuSign, Webhooks ; January 16, 2026. | https://help.gosolo.io/solarnexus/administration-project-settings | 200 |
| T3F-39 | échantillon | TENU | La langue ne change pas plan comptable, modèles d'e-mail, modes de paiement, taxes par défaut. | https://www.zoho.com/books/help/settings/organization-profile.html | 200 |
| T3F-41 | échantillon | TENU | Format de date appliqué aux transactions créées et à leurs PDF. | https://www.zoho.com/books/help/settings/organization-profile.html | 200 |
| T3F-42 | échantillon | TENU | Locations non désactivable une fois activée (on peut supprimer ou inactiver un lieu). | https://www.zoho.com/books/help/locations/basic-functions.html | 200 |
| T3F-43 | CLÉ | TENU | Un « location » porte série de numérotation, liste de prix (type Business seulement) et accès utilisateurs. | https://www.zoho.com/books/help/locations/basic-functions.html | 200 |
| T3F-44 | échantillon | TENU | « Approvals must be configured separately for each module. » | https://www.zoho.com/books/help/transaction-approval-new-flow/configure-approvals.html | 200 |
| T3F-46 | CLÉ | TENU | Sans SPF/DKIM, Zoho remplace l'expéditeur par message-service@sender.zohobooks.com (page n°27). | https://www.zoho.com/books/kb/general/change-email-sender-address.html | 200 |
| T3F-47 | CLÉ | TENU | Gmail ou Yahoo non authentifiables, d'où l'adresse Zoho par défaut. | https://www.zoho.com/books/kb/general/change-email-sender-address.html | 200 |
| T3F-49 | CLÉ | TENU | Même numéro fiscal pour toutes les agences ; page du 16/12/2025. | https://www.wafeq.com/en/wafeq-help/branches/branches-overview | 200 |
| T3F-51 | CLÉ | TENU | Coche à côté de « Company details » si tous les champs recommandés sont remplis ; 11/11/2026. | https://support.focus.teamleader.eu/hc/en-150/articles/25694847994769-Filling-out-your-company-information-in-Teamleader-Focus | 200 |
| T3F-56 | CLÉ | TENU | Le réglage modifié porte l'étiquette « مخصص » pour la branche. | https://www.qoyod.com/knowledge-base/%D8%A5%D8%B9%D8%AF%D8%A7%D8%AF%D8%A7%D8%AA-%D8%A7%D9%84%D9%81%D8%B1%D9%88%D8%B9-%D9%88%D9%85%D8%B3%D8%AA%D8%AE%D8%AF%D9%85%D9%8A-%D9%86%D9%82%D8%A7%D8%B7-%D8%A7%D9%84%D8%A8%D9%8A%D8%B9/ | 200 |
| T3F-57 | CLÉ | TENU | Bouton « إعادة إلى الافتراضي » puis confirmation : la branche revient aux valeurs société. | https://www.qoyod.com/knowledge-base/%D8%A5%D8%B9%D8%AF%D8%A7%D8%AF%D8%A7%D8%AA-%D8%A7%D9%84%D9%81%D8%B1%D9%88%D8%B9-%D9%88%D9%85%D8%B3%D8%AA%D8%AE%D8%AF%D9%85%D9%8A-%D9%86%D9%82%D8%A7%D8%B7-%D8%A7%D9%84%D8%A8%D9%8A%D8%B9/ | 200 |
| T3F-59 | échantillon | TENU | Chemin exact présent ; un employé lié à un type d'activité ne voit que ce type ; 14/02/2023. | https://support.organilog.com/en/articles/1625305-separate-interfaces-by-types-of-activity | 200 |
| T3F-60 | CLÉ | TENU | Filtre par statut ; test, reconnexion, changement de propriétaire (Team/Enterprise), nombre de Zaps liés ; 21/12/2026. | https://help.zapier.com/hc/en-us/articles/8496290788109 | 200 |
| T3F-61 | CLÉ | TENU | Souhait d'être prévenu dès la déconnexion, pas après l'heure prévue ; 15/03/2022. | https://community.zapier.com/how-do-i-3/apps-keep-disconnecting-14603 | 200 |
| T3F-62 | CLÉ | TENU | Zap qui ne se déclenche plus, sans erreur ; deux fois un client a prévenu avant Zapier ; 2026. | https://community.zapier.com/how-do-i-3/how-do-you-catch-a-zap-that-silently-stopped-53782 | 200 |
| T3F-63 | CLÉ | TENU | Autre auteur : authentification expirée, aucun e-mail, des jours de silence ; Oct 6, 2026. | https://community.zapier.com/how-do-i-3/how-do-you-catch-a-zap-that-silently-stopped-53782 | 200 |
| T3F-64 | CLÉ | TENU | Admin parti, impossible de se connecter à sa place ; Oct 9, 2023. | https://community.zoom.com/billing-account-management-32/account-administrator-left-company-unexpectedly-69830 | 200 |
| T3F-65 | CLÉ | TENU | Créateur du compte parti, adresse fermée ; Oct 15, 2025. | https://community.adobe.com/t5/enterprise-teams-discussions/system-admin-and-contract-owner-left-company/m-p/15547500 | 200 |
| T3F-66 | CLÉ | TENU | Propriétaire et admin = même personne partie ; carte impossible à remplacer ; Jun 17, 2026. | https://forum.figma.com/report-a-problem-6/team-owner-and-admin-has-left-and-were-locked-out-54968 | 200 |
| T3F-67 | CLÉ | TENU | Un client conseille un compte par défaut partagé ; commentaire du April 15, 2025 (fil ouvert le 14). | https://help.wrike.com/hc/en-us/community/posts/31390504685463-Remove-Account-Admin-No-Longer-in-the-Business | 200 |
| T3F-68 | échantillon | TENU | 34 votes ; copier une société accélérerait la mise en place ; 5 juillet 2022. | https://productideas.xero.com/forums/967121-users-setup/suggestions/45386683-organisation-settings-copy-an-existing-company-t | 200 |
| T3S-01 | CLÉ | TENU | Lecture seule quand pas le droit de changer mais besoin de savoir ; publié July 11, 2024. | https://cloudscape.design/patterns/general/disabled-and-read-only-states/ | 200 |
| T3S-02 | CLÉ | TENU | Désactivé quand une action préalable est requise. | https://cloudscape.design/patterns/general/disabled-and-read-only-states/ | 200 |
| T3S-03 | CLÉ | TENU | Réglages système : voir ce qui est appliqué même sans droit (lecture seule). | https://designsystem.maersk.com/guidelines/disabled-and-readonly-states/ | 200 |
| T3S-04 | CLÉ | TENU | Désactivé : non focalisable, non lu par les lecteurs d'écran. | https://designsystem.maersk.com/guidelines/disabled-and-readonly-states/ | 200 |
| T3S-05 | CLÉ | TENU | Garder les champs actifs, avec aide et validation ; guidance ajoutée 2024-10-04. | https://designsystem.digital.gov/components/form/ | 200 |
| T3S-06 | échantillon | TENU | « Inherited » si hérité, « Locally applied » si remplacé. | https://support.google.com/chrome/a/answer/1375678?hl=en | 200 |
| T3S-07 | échantillon | TENU | Avertit d'une politique supérieure éventuelle ; rien sur l'affichage. | https://docs.github.com/en/organizations/managing-organization-settings/disabling-or-limiting-github-actions-for-your-organization | 200 |
| T3S-08 | CLÉ | TENU | Sélection puis Edit ; dialogue avec contrôle par colonne ; « < Keep Values > » si valeurs différentes. | https://www.sap.com/design-system/fiori-design-web/v1-154/foundations/best-practices/global-patterns/object-handling/mass-editing | 200 |
| T3S-09 | CLÉ | TENU | Nombre d'éléments affiché dans le bouton d'édition. | https://design.basis.com/patterns/bulk-editing | 200 |
| T3S-10 | CLÉ | TENU | Aperçu des changements pour les éditions complexes. | https://design.basis.com/patterns/bulk-editing | 200 |
| T3S-11 | CLÉ | TENU | La masse ne remplace pas l'unité ; barre d'action fixée en haut au défilement. | https://playbook.ebay.com/design-system/patterns/bulk-editing | 200 |
| T3S-12 | CLÉ | TENU | Icônes annuler/confirmer ; envoi à la confirmation. | https://cloudscape.design/patterns/resource-management/edit/inline-edit/ | 200 |
| T3S-13 | CLÉ | TENU | La colonne passe non triée ; idem précaution avec filtres et pagination ; January 10, 2023. | https://cloudscape.design/patterns/resource-management/edit/inline-edit/ | 200 |
| T3S-14 | CLÉ | TENU | Exemple W3C : commandes haut/bas à côté de l'élément d'une liste triable ; Updated 10 August 2026. | https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements | 200 |
| T3S-15 | CLÉ | TENU | Clavier et pointeur simple évalués séparément. | https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements | 200 |
| T3S-16 | CLÉ | TENU | Archiver une option ne touche pas les fiches qui la contiennent ; December 9, 2026. | https://knowledge.hubspot.com/properties/manage-enumeration-property-options | 200 |
| T3S-17 | CLÉ | TENU | Ne pas renommer ni réutiliser ; désactiver, créer, importer ou mise à jour de masse. | https://docs.oracle.com/cd/E93683_01/books/OnDemOLH/changepicklistvaluehelp.html | 200 |
| T3S-18 | CLÉ | TENU | Citation présente, plus de 6 auteurs. Note : les messages vont de 2019 (billet fusionné, December 9, 2019) à 2026, pas 2021-2026. | https://feedback.clickup.com/feature-requests/p/archive-custom-field-options-labels-dropdowns | 200 |
| T3S-19 | CLÉ | TENU | Onglet « Aperçu » montrant en direct les modifications du préréglage ; 4 novembre 2026. | https://knowledge.hubspot.com/fr/invoices/customize-invoice-presets | 200 |
| T3S-20 | CLÉ | TENU | Pas de prévisualisation : enregistrer et tester avec une pièce. | https://communityhub.sage.com/fr/sage-50/f/discussion-generale/251684/apercu-modele-de-facture-sage-50/603156 | 200 |
| T3S-21 | CLÉ | TENU | Ne pas valider la facture de test, sinon impossible à supprimer. | https://communityhub.sage.com/fr/sage-50/f/discussion-generale/251684/apercu-modele-de-facture-sage-50/603156 | 200 |
| T3S-22 | CLÉ | TENU | Modale dans la page pour liens et boutons ; modale native à la fermeture, texte non personnalisable. | https://cloudscape.design/patterns/general/unsaved-changes/ | 200 |
| T3S-23 | CLÉ | TENU | Inutile si aucun changement. | https://cloudscape.design/patterns/general/unsaved-changes/ | 200 |
| T3S-24 | CLÉ | TENU | Avertir si pas d'enregistrement automatique ni reprise possible. | https://design-system.agriculture.gov.au/patterns/warn-before-leaving | 200 |
| T3S-29 | CLÉ | TENU | 19.2% moyenne (n°51) ; médiane 10.1% sur 188 entreprises (n°50) ; December 21, 2026. | https://userpilot.com/saas-product-metrics/ ; https://userpilot.com/blog/saas-onboarding-benchmarks/ ; https://userpilot.com/saas-product-metrics/ | 200 |
| T3S-30 | CLÉ | TENU | Visites démarrées automatiquement : 16.7% contre 49.3% ; Updated November 10, 2026. | https://userguiding.com/blog/onboarding-statistics/ | 200 |
| T3S-31 | CLÉ | TENU | Exemple de code : « 0 out of 3 steps completed », boutons « Dismiss Guide » et repli. | https://shopify.dev/docs/api/app-home/patterns/compositions/setup-guide | 200 |
| T3S-32 | CLÉ | TENU | Commencer par le moins de statuts ; « Completed » sans fond pour faire ressortir le reste. | https://design-system.service.gov.uk/patterns/complete-multiple-tasks/ | 200 |
| T3S-33 | CLÉ | TENU | Petite fenêtre : un seul volet ; préférences citées comme cas liste/détail. | https://developer.android.com/develop/adaptive-apps/guides/list-detail | 200 |
| T3S-34 | CLÉ | TENU | Réglages admin « currently a part of the Web App only » ; 20 Jul 2017. | https://support.freshdesk.com/support/solutions/articles/225279-as-an-admin-why-can-t-i-see-the-admin-settings-on-the-mobile-app- | 200 |
| T3S-40 | CLÉ | TENU | Recherche ajoutée dans les réglages ; Feb 26, 2026. | https://www.chatwoot.com/blog/redesigned-settings | 200 |
| T3S-48 | échantillon | TENU | Message unique en haut si tous les champs sont obligatoires. | https://www.patternfly.org/components/forms/form/design-guidelines | 200 |
| T3S-52 | CLÉ | TENU | Liens profonds avec défilement jusqu'au réglage ; May 18, 2020. | https://blog.cloudflare.com/deeplinks-and-scrollanchor/ | 200 |
| T3S-53 | CLÉ | TENU | Ne pas mêler onglets à URL et onglets sans URL. | https://primer.style/product/ui-patterns/navigation | 200 |
| T3S-54 | CLÉ | TENU | Recherche « Summaries » sans résultat ; March 6, 2025. | https://sixcolors.com/post/2025/03/searching-for-settings-in-all-the-wrong-places/ | 200 |
| T3V-03 | échantillon | TENU | « I don’t even remember doing that » lue ; paraphrase conforme. | https://forum.invoiceninja.com/t/default-invoice-design-is-not-applied-to-new-invoices/12622 | 200 |
| T3V-07 | CLÉ | TENU | Identifiants réinitialisés via mobile/bureau ; l'auteur conclut que l'enregistrement par le web fonctionne. | https://forum.invoiceninja.com/t/cant-save-email-settings-anymore/21423 | 200 |
| T3V-08 | CLÉ | TENU | « after clicking the save button and refreshing, the results disappear and return to normal » lue ; paraphrase conforme. | https://akaunting.com/forum/discussion/general/help-what-i-saved-in-the-settings-menu-is-gone | 200 |
| T3V-09 | CLÉ | NON TENU | Valeurs revenues après enregistrement sur plusieurs pages ; personne ne dit "sans message". Le reste tient. | https://akaunting.com/forum/discussion/general/help-what-i-saved-in-the-settings-menu-is-gone | 200 |
| T3V-10 | CLÉ | TENU | "nothing gets saved" ; la cause montrée après activation du débogage (corrigé en 3.1.5). | https://akaunting.com/forum/discussion/installation-update/nothing-gets-saved-at-settings-invoice | 200 |
| T3V-11 | CLÉ | TENU | « Found missing Save button when I want to edit Company info and logo. » lue ; paraphrase conforme. | https://akaunting.com/forum/discussion/general/settings-company-missing-savecancel-buttons-on | 200 |
| T3V-12 | CLÉ | TENU | « vérifiez la mise à niveau et les droits » lue ; paraphrase conforme. | https://akaunting.com/forum/discussion/general/settings-company-missing-savecancel-buttons-on | 200 |
| T3V-13 | CLÉ | TENU | « Every companies that we created will give 500 Internal Server Error when we click "Settings - Company". » lue ; paraphrase conforme. | https://akaunting.com/forum/discussion/general/setting-new-company | 200 |
| T3V-14 | échantillon | TENU | « every time I change the account in the form Manager deletes the Tax Code. » lue ; paraphrase conforme. | https://forum.manager.io/t/add-ability-to-turn-off-defaults-for-autocomplete-purposes/35019 | 200 |
| T3V-17 | échantillon | TENU | « It is also more confusing since the order changes with the default language of the interface. » lue ; paraphrase conforme. | https://forum.manager.io/t/settings-tab-organization/35809 | 200 |
| T3V-21 | échantillon | TENU | « anyone can change the form defaults » lue ; paraphrase conforme. | https://forum.manager.io/t/removed-form-defaults-from-settings-tab/42707 | 200 |
| T3V-25 | échantillon | TENU | « all icons from the settings tab have disappeared for my subusers or restricted users » lue ; paraphrase conforme. | https://forum.manager.io/t/settings-icons-do-not-show-for-sub-restricted-users-after-update/42689 | 200 |
| T3V-30 | échantillon | TENU | « our businesses in Egypt now lack the built-in tax codes and country-specific financial reports. » lue ; paraphrase conforme. | https://forum.manager.io/t/retiring-localizations-in-manager/68200 | 200 |
| T3V-42 | CLÉ | TENU | « we dont use this at all, to make the admin more simplified » lue ; paraphrase conforme. | https://forum.espocrm.com/forum/developer-help/76393-remove-links-from-administration | 200 |
| T3V-43 | CLÉ | NON TENU | Code en dur non "upgrade safe", mais réponse : "you could do this via CSS upgraded safe". Le CSS survit donc, selon la page. | https://forum.espocrm.com/forum/developer-help/76393-remove-links-from-administration | 200 |
| T3V-48 | échantillon | TENU | « نظام صلاحيات الخاص في Odoo صعب جداً خصوصاً للمستخدم الذي ليس لدية خبرة كبيرة » lue ; paraphrase conforme. | https://mostaql.com/project/369455-%D9%86%D8%B8%D8%A7%D9%85-%D8%B5%D9%84%D8%A7%D8%AD%D9%8A%D8%A7%D8%AA-%D8%A7%D9%84%D9%85%D8%B3%D8%AA%D8%AE%D8%AF%D9%85%D9%8A%D9%86-odoo | 200 |
| T3V-52 | CLÉ | TENU | « أغلب شركات التسويق بتضيع أول أسبوعين في تفعيل موديولات أودو مش هتستخدمها » lue ; paraphrase conforme. | https://mostaql.com/project/1296458-%D8%AA%D9%87%D9%8A%D8%A6%D8%A9-%D8%A3%D9%88%D8%AF%D9%88-%D9%84%D8%B4%D8%B1%D9%83%D8%A9-%D8%AA%D8%B3%D9%88%D9%8A%D9%82-%D8%B1%D9%82%D9%85%D9%8A | 200 |
| T3V-53 | échantillon | TENU | « تنسيق الفواتير وعروض الأسعار وسندات القبض والصرف » lue ; paraphrase conforme. | https://mostaql.com/project/198123-%D8%AA%D9%87%D9%8A%D8%A6%D8%A9-%D8%A8%D8%B1%D9%86%D8%A7%D9%85%D8%AC-%D8%A7%D9%84%D9%85%D8%AD%D8%A7%D8%B3%D8%A8%D8%A9-%D9%81%D9%8A-%D8%A3%D9%88%D8%AF%D9%88 | 200 |
| T4F-03 | échantillon | TENU | Citation présente et sens conforme : « Don’t forget to update your Smart View search queries to match the new Lead Status! » | https://help.close.com/docs/lead-statuses | 200 |
| T4F-05 | CLÉ | TENU | Citation présente et sens conforme : « This Status cannot be removed. » | https://help.close.com/docs/opportunity-statuses | 200 |
| T4F-06 | CLÉ | TENU | Citation présente et sens conforme : « you can edit their names, but they will still stand for "Won" and "Lost" » | https://support.focus.teamleader.eu/hc/en-150/articles/25691597918737-Managing-deal-phases | 200 |
| T4F-10 | échantillon | TENU | Citation présente et sens conforme : « Deal stage customization is an admin-only capability. » | https://crmsupport.freshworks.com/support/solutions/articles/50000002392-how-to-customize-deal-stages- | 200 |
| T4F-11 | CLÉ | TENU | Citation présente et sens conforme : « At least a minimum of 3 stages is mandatory (inclusive of Won & Lost). » | https://crmsupport.freshworks.com/support/solutions/articles/50000002392-how-to-customize-deal-stages- | 200 |
| T4F-17 | échantillon | TENU | Citation présente et sens conforme : « Your Workflows are also your Types. » | https://support.jobnimbus.com/how-do-i-add-or-edit-a-workflow | 200 |
| T4F-18 | CLÉ | TENU | Citation présente et sens conforme : « No. The four standard job statuses are locked-in and cannot be customized. » | https://support.servicem8.com/help-center/tips-trick-more/more/can-the-standard-job-status-choices-be-customized | 200 |
| T4F-19 | CLÉ | TENU | Citation présente et sens conforme : « Select the default time to act » | https://support.servicem8.com/help-center/advanced-setup/advanced-setup/how-to-set-up-queues | 200 |
| T4F-20 | CLÉ | TENU | Citation présente et sens conforme : « To view, organise & run basic reports by different job types or characteristics » | https://support.servicem8.com/help-center/advanced-setup/faq/what-are-job-categories | 200 |
| T4F-21 | échantillon | TENU | Citation présente et sens conforme : « on a per-Milestone basis or even stop Opportunities going stale in the first place » | https://capsulecrm.com/support/sales/stages-of-an-opportunity/ | 200 |
| T4F-23 | échantillon | TENU | Citation présente et sens conforme : « Depending on how the Lost Reason is setup, the lost Opportunity will count towards your conversion … » | https://capsulecrm.com/support/sales/stages-of-an-opportunity/ | 200 |
| T4F-27 | échantillon | TENU | Citation présente et sens conforme : « Create, rename, merge, remove, and change types of Custom Fields from this page. » | https://help.close.com/docs/custom-fields | 200 |
| T4F-30 | échantillon | TENU | Citation présente et sens conforme : « only selected users (within certain roles) will be able to edit/delete those custom field values » | https://help.close.com/docs/custom-fields | 200 |
| T4F-36 | échantillon | NON TENU | Automatisation = attribution aléatoire seulement ; la tournante est renvoyée à un autre article, non dite « par automatisation ». | https://www.nocrm.io/help/automatically-assign-leads-randomly | 200 |
| T4F-40 | échantillon | TENU | Citation présente et sens conforme : « your new leads will be assigned to their creator if added individually » | https://support.nutshell.com/en/articles/8429044-assign-leads-to-your-sales-reps | 200 |
| T4F-42 | CLÉ | TENU | Citation présente et sens conforme : « Monday through Friday at a random time between 9AM - 4PM using the Contact’s timezone » | https://help.close.com/docs/sequences | 200 |
| T4F-43 | CLÉ | NON TENU | Répétition et ajout aux nouveaux workflows sont des cases à cocher (« make sure “Auto-select” is enabled »), pas un comportement d’office. | https://help.close.com/docs/sequences | 200 |
| T4F-44 | CLÉ | TENU | Citation présente et sens conforme : « the incoming email, SMS, call and meeting booked goals will be enabled by default » | https://help.close.com/docs/sequences | 200 |
| T4F-46 | CLÉ | TENU | Citation présente et sens conforme : « the paused Runs will immediately “fast forward” to the next step without any delay » | https://help.close.com/docs/sequences | 200 |
| T4F-48 | CLÉ | TENU | Citation présente et sens conforme : « The customer accepts the quote online » | https://support.servicem8.com/help-center/servicem8-add-ons/automation/quote-follow-up-automation | 200 |
| T4F-49 | CLÉ | TENU | Citation présente et sens conforme : « Responding to the customer or dismissing their reply will resume the automation. » | https://support.servicem8.com/help-center/servicem8-add-ons/automation/quote-follow-up-automation | 200 |
| T4F-52 | CLÉ | TENU | Citation présente et sens conforme : « a reminder set 12 hours before a 1 PM job will send at 1 AM » | https://help.fergus.com/en/articles/10203981-setting-up-automatic-reminders | 200 |
| T4F-54 | échantillon | TENU | Paliers listés, dont aussi « On the day after the approval » ; exclusion par client confirmée. | https://help.fergus.com/en/articles/1634555-invoice-reminders | 200 |
| T4F-63 | échantillon | INVÉRIFIABLE | Page refusée à la réouverture (403) ; non contourné. | https://buildertrend.com/help-article/financial-management-settings/ | 403 |
| T4F-64 | CLÉ | INVÉRIFIABLE | Page refusée à la réouverture (403) ; non contourné. | https://buildertrend.com/help-article/financial-management-settings/ | 403 |
| T4F-68 | échantillon | TENU | Citation présente et sens conforme : « a checklist item that has the word “photo” in it, ServiceM8 creates a photo task » | https://support.servicem8.com/help-center/desktop/faq/how-to-create-and-use-checklists | 200 |
| T4F-72 | CLÉ | TENU | Citation présente et sens conforme : « Template messages are the only type of message that can be sent to WhatsApp users outside … » | https://developers.facebook.com/docs/whatsapp/business-management-api/message-templates | 200 |
| T4F-73 | CLÉ | TENU | Citation présente et sens conforme : « It can take up to 24 hours for an approval decision to be made. » | https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-review | 200 |
| T4F-75 | CLÉ | TENU | Citation exacte ; la page lie la catégorie au prix (« for pricing purposes »). | https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-categorization | 200 |
| T4F-76 | CLÉ | TENU | Citation présente et sens conforme : « 3rd Instance: Disabled » | https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-pausing | 200 |
| T4F-77 | CLÉ | TENU | Citation présente et sens conforme : « you should halt any automated messaging campaigns that rely on that template » | https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-pausing | 200 |
| T4F-80 | CLÉ | TENU | Citation présente et sens conforme : « scheduled for deletion after 28 days » | https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-archival | 200 |
| T4F-82 | échantillon | TENU | Citation présente et sens conforme : « you have received opt-in permission from the recipient » | https://business.whatsapp.com/policy | 200 |
| T4F-85 | CLÉ | TENU | Citation présente et sens conforme : « The rejection reason is displayed below any rejected template. » | https://respond.io/help/whatsapp/whatsapp-message-templates | 200 |
| T4S-01 | CLÉ | TENU | 59 participants, 120 pages ; « websites with low VC and high PT were perceived as highly appealing ». | https://research.google.com/pubs/archive/38315.pdf | 200 |
| T4S-02 | échantillon | TENU | « even within 17ms, though the effect of PT is less pronounced ». | https://research.google.com/pubs/archive/38315.pdf | 200 |
| T4S-04 | CLÉ | TENU | 450 sites, 548 volontaires ; « approximately half of the variance » à 500 ms. | https://kgajos.seas.harvard.edu/papers/reinecke13aesthetics.pdf | 200 |
| T4S-05 | CLÉ | TENU | 430 sites, près de 40 000 participants, 2,4 M notes ; pic à 4,2 sur 10. | https://iis.seas.harvard.edu/papers/reinecke14visual.pdf | 200 |
| T4S-06 | CLÉ | TENU | Écart au pic : d = 0.6 (complexité faible), d = 2.0 (forte). | https://iis.seas.harvard.edu/papers/reinecke14visual.pdf | 200 |
| T4S-07 | CLÉ | TENU | Pics entre 2,5 et 4,8 ; effet de la couleur globalement moindre. | https://iis.seas.harvard.edu/papers/reinecke14visual.pdf | 200 |
| T4S-16 | CLÉ | TENU | Navigation verticale « can accommodate as many top-tier items as needed » ; catégories trop génériques nuisent. | https://www.nngroup.com/articles/vertical-nav/ | 200 |
| T4S-17 | CLÉ | TENU | Libellés à gauche, mot-clé en tête ; pas derrière des icônes ; moins importants en bas. | https://www.nngroup.com/articles/vertical-nav/ | 200 |
| T4S-19 | CLÉ | TENU | « a text label must be present alongside an icon » ; « Don't rely on hover ». | https://www.nngroup.com/articles/icon-usability/ | 200 |
| T4S-20 | CLÉ | TENU | Résumé : assis, sélection plus rapide avec texte+icône sur menu moyen ; 18 participants par expérience. | https://econpapers.repec.org/RePEc:taf:tbitxx:v:41:y:2022:i:1:p:32-50 | 200 |
| T4S-27 | CLÉ | TENU | « toasts are likely to fail a WCAG audit » ; messages en haut d'écran, fermés à volonté. | https://adrianroselli.com/2020/01/defining-toast-messages.html | 200 |
| T4S-28 | CLÉ | TENU | Zone d'état persistante pour retour constant ; « Don't make it disappear automatically ». | https://adamsilver.io/blog/the-problem-with-toast-messages-and-what-to-do-instead/ | 200 |
| T4S-29 | CLÉ | TENU | « Toasts pose significant accessibility concerns and are not recommended for use. » | https://primer.style/accessibility/toasts/ | 200 |
| T4S-30 | CLÉ | TENU | Succès évident : « should be self-evident », pas de toast. | https://primer.style/accessibility/toasts/ | 200 |
| T4S-31 | CLÉ | TENU | « without receiving focus » ; exemples « submitted successfully » et « 5 errors on page ». | https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html | 200 |
| T4S-32 | CLÉ | TENU | Message ajouté au formulaire et annoncé ; nombre d'erreurs en haut du formulaire. | https://a11y-guidelines.orange.com/en/articles/aria-status-messages/ | 200 |
| T4S-33 | CLÉ | TENU | Validation, notification, indicateur distingués ; toast « bad way to implement an error ». | https://www.nngroup.com/articles/indicators-validations-notifications/ | 200 |
| T4S-34 | CLÉ | TENU | « silent autosave is a trust trap » ; transition « Saving... / Saved ». | https://www.saasui.design/blog/saas-autosave-save-states-ux-patterns | 200 |
| T4S-36 | CLÉ | TENU | Exemple : « We saved it on December 2, 2022 at 5:25p.m. EST. » | https://design.va.gov/components/form/autosave | 200 |
| T4S-37 | CLÉ | TENU | Barre colorée à gauche des réglages modifiés. | https://code.visualstudio.com/docs/configure/settings | 200 |
| T4S-38 | CLÉ | TENU | Filtre @modified ; menu : remettre le défaut, copier l'ID, le JSON ou l'URL du réglage. | https://code.visualstudio.com/docs/configure/settings | 200 |
| T4S-43 | CLÉ | TENU | SC 2.5.7 : glisser remplaçable par un pointeur simple. | https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html | 200 |
| T4S-44 | CLÉ | TENU | Avec lecteur d'écran, les flèches ne déplaçaient pas l'élément ; role=application utilisé avec prudence. | https://github.blog/engineering/user-experience/exploring-the-challenges-in-creating-an-accessible-sortable-list-drag-and-drop/ | 200 |
| T4S-48 | CLÉ | TENU | Pas de « Access denied » nu ; dire pourquoi (« restricted to admins »), bouton « Request access » vers le bon responsable. | https://www.saasui.design/blog/saas-permissions-roles-ux-patterns | 200 |
| T4S-50 | échantillon | TENU | « does not guarantee that the resulting pair of colors will be accessible ». | https://webkit.org/blog/16929/contrast-color/ | 200 |
| T4S-52 | échantillon | TENU | Tableau e-mails, Checkout, portail, facture hébergée, PDF ; couleur de marque sur reçus ; aperçus. | https://docs.stripe.com/get-started/account/branding | 200 |
| T4S-54 | CLÉ | TENU | Jeux de données, valeur par défaut, « an error indicator is displayed ». | https://ckeditor.com/docs/ckeditor5/latest/features/merge-fields.html | 200 |
| T4S-55 | CLÉ | TENU | Préfixe/suffixe si « digits only » ; exemple « Weight, in pounds ». | https://designsystem.digital.gov/components/input-prefix-suffix/ | 200 |
| T4S-56 | CLÉ | TENU | Durée standard : « use the select component » ; plage : deux sélecteurs début et fin. | https://www.sap.com/design-system/fiori-design-web/v1-136/ui-elements/time-picker/usage | 200 |
| T4S-57 | CLÉ | TENU | Reconnaître les séparateurs variés ; écrire le nom du mois pour public international. | https://www.nngroup.com/articles/date-input/ | 200 |
| T4S-61 | échantillon | TENU | Frustration quand les erreurs s'enchaînent ; retirer l'erreur dès que la saisie est valide. | https://www.smashingmagazine.com/2022/09/inline-validation-web-forms-ux/ | 200 |
| T4S-63 | CLÉ | TENU | Account, Features, Administration (admins), Your teams ; résumé d'équipe ; tableaux triables. | https://linear.app/changelog/2024-12-18-personalized-sidebar | 200 |
| T4S-64 | CLÉ | TENU | Ancien menu project/organization à mémoriser ; produit d'abord, droit ensuite ; membres et rôles remontés. | https://www.statsig.com/blog/settings-page-design-2025 | 200 |
| T4V-09 | échantillon | TENU | « must be performed by people who understand the business » et la solution. | https://thesai.org/Downloads/Volume17No6/Paper_71-ERP_Implementation_Success_Factors_Across_Project_Phases.pdf | 200 |
| T4V-10 | échantillon | NON TENU | « the existing ERP are not all adapted to [...] the Moroccan context, to the language used » : « pas tous », non le produit livré ne colle pas. | https://arxiv.org/pdf/2010.06989 | 200 |
| T4V-11 | échantillon | TENU | Besoins spéciaux non identifiés tôt : « high reconfiguration cost » ou échec. | https://eprints.whiterose.ac.uk/id/eprint/79145/2/WRRO_79145.pdf | 200 |
| T4V-13 | échantillon | TENU | Un utilisateur : « getting users to test it properly when changes are made ». | https://arxiv.org/pdf/1701.08329 | 200 |
| T4V-14 | échantillon | TENU | 1 043 réponses, 1 640 mentions ; facilité/complexité 26,7 %, deuxième après capacités 30,9 %. | https://learn.g2.com/crm-migration | 200 |
| T4V-19 | échantillon | TENU | « When Salesforce pushes an update, your customisations can break ». | https://payaca.com/uk/blog/why-solar-companies-leave-salesforce | 200 |
| T4V-24 | échantillon | TENU | « Plus ton Odoo est personnalisé, plus chaque montée de version coûte » (en jours d'intégrateur). | https://hackceleration.com/fr/labs/changer/odoo | 200 |
| T4V-25 | échantillon | TENU | Dolibarr : « restent à votre charge ou à celle d'un prestataire » (fin omise par le point ; nuance). | https://www.ayautomate.com/fr/blog/erp-maroc-guide | 200 |
| T4V-26 | CLÉ | TENU | Demande de 2019, 1.6k votes (page en traduction française) ; commentaires jusqu'à novembre 2026. | https://feedback.clickup.com/feature-requests/p/set-notification-settings-for-users-as-an-admin | 200 |
| T4V-27 | CLÉ | TENU | Trop de notifications : « sera invité à tout désactiver » ou règle de messagerie. | https://feedback.clickup.com/feature-requests/p/set-notification-settings-for-users-as-an-admin | 200 |
| T4V-28 | CLÉ | TENU | Défauts admin applicables « aux utilisateurs existants, par équipe et par espace ou liste » (6 nov. 2026). | https://feedback.clickup.com/feature-requests/p/set-notification-settings-for-users-as-an-admin | 200 |
| T4V-29 | CLÉ | TENU | Tâches récurrentes non faites ; « imposer certains paramètres comme obligatoires » (17 juin 2026). | https://feedback.clickup.com/feature-requests/p/set-notification-settings-for-users-as-an-admin | 200 |
| T4V-30 | CLÉ | TENU | « la plupart ne donnent pas suite » ; demande d'ajuster à leur place (27 avril 2026). | https://feedback.clickup.com/feature-requests/p/set-notification-settings-for-users-as-an-admin | 200 |
| T4V-31 | CLÉ | TENU | 203 votes ; notifications obligatoires non désactivables ; usage de la boîte de réception réduit. | https://feedback.clickup.com/feature-requests/p/allow-required-notification-settings-to-be-turned-off | 200 |
| T4V-42 | échantillon | TENU | 300 votes, « prévue » ; 2FA e-mail « l'une des méthodes 2FA les moins sécurisées », demande TOTP. | https://highlevel.canny.io/users-permissions?sort=top | 200 |
| T4V-45 | échantillon | TENU | 276 votes, « Bug » ; « Votre propre personnel peut voler vos clichés ». | https://highlevel.canny.io/snapshots | 200 |
| T4V-48 | échantillon | TENU | 17 votes, « In Review » ; « allowing users to customise the main menu on the app ». | https://formitize.featurebase.app/ | 200 |
| T5F-01 | échantillon | TENU | « The changes you make only affect your workspace, not the workspaces of other users. » lue ; paraphrase conforme. | https://learn.microsoft.com/en-us/dynamics365/business-central/ui-change-basic-settings | 200 |
| T5F-02 | échantillon | TENU | « A reminder appears at the top of the page that tells you what the work date is set to. » lue ; paraphrase conforme. | https://learn.microsoft.com/en-us/dynamics365/business-central/ui-change-basic-settings | 200 |
| T5F-03 | échantillon | TENU | « Keeping the list of languages short and accurate makes it easier for people to choose a supported language. » lue ; paraphrase conforme. | https://learn.microsoft.com/en-us/dynamics365/business-central/ui-change-basic-settings | 200 |
| T5F-04 | CLÉ | TENU | « After you run an assisted setup guide, it's marked as Completed. » lue ; paraphrase conforme. | https://learn.microsoft.com/en-us/dynamics365/business-central/ui-get-ready-business | 200 |
| T5F-05 | CLÉ | TENU | « If an area isn't covered by an assisted setup » lue ; paraphrase conforme. | https://learn.microsoft.com/en-us/dynamics365/business-central/ui-get-ready-business | 200 |
| T5F-06 | échantillon | NON TENU | "Classify data sensitivities for fields..." Ni traitement en masse ni feuille dédiée sur la page ; le reste tient. | https://learn.microsoft.com/en-us/dynamics365/business-central/admin-setup-and-administration | 200 |
| T5F-08 | échantillon | TENU | « By default, the job queue entry applies the policy every day at 0200. » lue ; paraphrase conforme. | https://learn.microsoft.com/en-us/dynamics365/business-central/admin-data-retention-policies | 200 |
| T5F-19 | échantillon | TENU | « all scheduled tasks stop if the company is in an environment that's a copy » lue ; paraphrase conforme. | https://learn.microsoft.com/en-us/dynamics365/business-central/admin-job-queues-schedule-tasks | 200 |
| T5F-21 | échantillon | TENU | « les utilisateurs doivent se déconnecter, puis se reconnecter pour que les paramètres prennent effet » lue ; paraphrase conforme. | https://knowledge.workspace.google.com/admin/security/set-session-length-for-google-services | 200 |
| T5F-23 | échantillon | TENU | « a gray icon that you can click for a list of security recommendations » lue ; paraphrase conforme. | https://knowledge.workspace.google.com/admin/security/get-started-with-the-security-health-page?hl=en | 200 |
| T5F-24 | échantillon | TENU | « a second administrator must approve changes to sensitive settings » lue ; paraphrase conforme. | https://knowledge.workspace.google.com/admin/security/multi-party-approval-for-sensitive-actions?hl=en | 200 |
| T5F-25 | CLÉ | TENU | « La vue simplifiée permet aux petites organisations de gérer leurs tâches les plus courantes. » lue ; paraphrase conforme. | https://support.microsoft.com/office/1d204046-baef-4b21-b00e-f1cbd1c3883a | 200 |
| T5F-27 | CLÉ | TENU | Après modèles "created and activated", désactivation globale impossible, modèles désactivables. | https://learning.sap.com/courses/implementing-sap-business-one/implementing-the-approval-processes-in-sap-business-one | 200 |
| T5F-28 | échantillon | TENU | « Set up backup contacts to approve expenses, validate leaves, or approve time-tracking. » lue ; paraphrase conforme. | https://support.payfit.com/en/articles/77908-workflows-approvals-by-non-managers | 200 |
| T5F-30 | CLÉ | TENU | « what the values of the preference were before and after the changes » lue ; paraphrase conforme. | https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N250284.html | 200 |
| T5F-33 | échantillon | TENU | « A Plan defines how the Commission of an Agent is computed using a list of formula with criteria. » lue ; paraphrase conforme. | https://docs.tryton.org/modules-commission/design.html | 200 |
| T5F-38 | échantillon | TENU | « This prevents a scheduled reset from disrupting the connection. » lue ; paraphrase conforme. | https://www.intacct.com/ia/docs/en_US/help_action/Company/Company_setup/Company_Information/Security/company-sign-in-settings.htm | 200 |
| T5F-39 | CLÉ | TENU | Section "Danger Zone", confirmation par e-mail ; nom, logo, couleur, échelle confirmés. | https://docs.twenty.com/user-guide/settings/capabilities/workspace-settings | 200 |
| T5F-41 | échantillon | TENU | « New members are automatically assigned this role when they join. » lue ; paraphrase conforme. | https://docs.twenty.com/user-guide/settings/overview | 200 |
| T5F-43 | CLÉ | TENU | « Any admin can cancel during the 48-hour window from the same settings page. » lue ; paraphrase conforme. | https://linear.app/docs/workspaces | 200 |
| T5F-54 | échantillon | TENU | « Custom Labels let you rename any built-in term across your documents » lue ; paraphrase conforme. | https://invoiceninja.github.io/docs/user-guide/basic-settings | 200 |
| T5F-55 | échantillon | TENU | « Global Tag Inheritance is off by default. » lue ; paraphrase conforme. | https://invoiceninja.github.io/docs/user-guide/basic-settings | 200 |
| T5F-56 | CLÉ | NON TENU | Seule la devise : "changing currency after you've issued invoices doesn't retroactively recalculate". Rien de tel sur les taxes. | https://invoiceninja.github.io/docs/user-guide/basic-settings | 200 |
| T5F-59 | échantillon | TENU | Fonction "Signatur testen" : message d'essai à sa propre adresse (traduction fidèle). | https://help.lexware.de/de-form/articles/548135-wie-lege-ich-eine-signatur-fur-e-mails-an | 200 |
| T5F-60 | échantillon | TENU | « To change what customers see in Messenger, emails, and SMS without renaming your workspace » lue ; paraphrase conforme. | https://www.intercom.com/help/en/articles/15432088-your-workspace-settings | 200 |
| T5F-63 | CLÉ | TENU | « vous ne pouvez plus modifier le pays d’origine de l’entreprise » lue ; paraphrase conforme. | https://docs.stripe.com/get-started/account/activate | 200 |
| T5F-66 | échantillon | TENU | « This setting is not customizable. » lue ; paraphrase conforme. | https://www.intacct.com/ia/docs/en_US/help_action/Administration/Passwords/password-policy.htm | 200 |
| T5S-01 | CLÉ | TENU | Citation présente et sens conforme : « the form will not submit any data » | https://www.ctrl.blog/entry/html5-input-number-localization.html | 200 |
| T5S-02 | CLÉ | TENU | Citation présente et sens conforme : « Over half of the world uses a comma and the other half uses a period » | https://www.ctrl.blog/entry/html5-input-number-localization.html | 200 |
| T5S-03 | CLÉ | TENU | Safari : « interchangeable use of commas and periods in all locales » ; tableau Firefox 49, Edge 15, Safari 10. | https://www.ctrl.blog/entry/html5-input-number-localization.html | 200 |
| T5S-04 | CLÉ | TENU | Bogue « Open » : value vide à l’état intermédiaire « 12. » en Firefox russe. Réserve : saisie en cours, pas valeur finale. | https://bugzilla.mozilla.org/show_bug.cgi?id=1199665 | 200 |
| T5S-05 | CLÉ | TENU | Citation exacte. Réserve : le même commentaire juge ce risque « likely to be far less of a problem » que l’absence de repli. | https://bugzilla.mozilla.org/show_bug.cgi?id=1199665 | 200 |
| T5S-06 | CLÉ | TENU | Citation présente et sens conforme : « there's no explicit feedback about what they're doing wrong » | https://developer.mozilla.org/en-US/docs/Web/HTML/Element/input/number | 200 |
| T5S-09 | CLÉ | TENU | Réserve à écrire : « The web and Android versions of Chrome » seulement, pas tous les navigateurs. | https://technology.blog.gov.uk/2020/02/24/why-the-gov-uk-design-system-team-changed-the-input-type-for-numbers/ | 200 |
| T5S-10 | CLÉ | TENU | Citation présente et sens conforme : « set inputmode to decimal » | https://design-system.service.gov.uk/components/text-input/ | 200 |
| T5S-11 | échantillon | TENU | Citation présente et sens conforme : « Allow for this in your validation and do not show an error. » | https://design-system.service.gov.uk/components/text-input/ | 200 |
| T5S-13 | échantillon | TENU | Citation présente et sens conforme : « Size text fields according to the likely size of the content they will contain. » | https://developer.gnome.org/hig/patterns/controls/text-fields.html | 200 |
| T5S-14 | CLÉ | TENU | Citation présente et sens conforme : « séparateur décimal de la locale de l'utilisateur·ice (généralement . ou ,) » | https://developer.mozilla.org/fr/docs/Web/HTML/Reference/Global_attributes/inputmode | 200 |
| T5S-15 | CLÉ | TENU | Citation présente et sens conforme : « much of Europe and South America use a comma (e.g., 1.234,56) » | https://www.w3.org/International/questions/qa-number-format | 200 |
| T5S-16 | CLÉ | NON TENU | Le fil finit sur la solution (NBSP tapé/collé) : « YES - this works! ». « Impossible de saisir » est le contraire. | https://www.odoo.com/fr_FR/forum/aide-1/non-breakable-space-as-a-thousands-separator-how-to-set-36774 | 200 |
| T5S-17 | CLÉ | TENU | Citation présente et sens conforme : « rendent un traitement par javascript particulièrement hasardeux » | https://linuxfr.org/users/gilcot/liens/why-the-number-input-is-the-worst-input | 200 |
| T5S-19 | CLÉ | TENU | Citation présente et sens conforme : « light mode leads to better performance most of the time » | https://www.nngroup.com/articles/dark-mode/ | 200 |
| T5S-20 | CLÉ | TENU | Citation présente et sens conforme : « we don't recommend switching to dark mode by default » | https://www.nngroup.com/articles/dark-mode/ | 200 |
| T5S-21 | CLÉ | TENU | Citation présente et sens conforme : « Use system setting » | https://learn.microsoft.com/en-us/windows/apps/design/app-settings/guidelines-for-app-settings | 200 |
| T5S-22 | CLÉ | TENU | Citation présente et sens conforme : « Dark mode shouldn't be forced. Offer a toggle » | https://blog.logrocket.com/ux-design/dark-mode-ui-design-best-practices-and-examples/ | 200 |
| T5S-27 | CLÉ | TENU | Citation présente et sens conforme : « Always provide comfortable mode as default. » | https://cloudscape.design/patterns/general/density-settings/ | 200 |
| T5S-28 | CLÉ | TENU | Citation présente et sens conforme : « making a UI more dense in time is more impactful » | https://matthewstrom.com/writing/ui-density/ | 200 |
| T5S-29 | CLÉ | TENU | Citation présente et sens conforme : « Letting users adjust the density of the table is another powerful way » | https://www.pencilandpaper.io/articles/ux-pattern-analysis-enterprise-data-tables | 200 |
| T5S-30 | CLÉ | TENU | Citation présente et sens conforme : « Reduce Clutter Without Reducing Capability » | https://www.nngroup.com/articles/complex-application-design/ | 200 |
| T5S-35 | CLÉ | TENU | Citation présente et sens conforme : « more preferences means fewer real features, and more bugs » | https://ometer.com/preferences | 200 |
| T5S-36 | CLÉ | TENU | Citation présente et sens conforme : « it becomes unclear whether something can't be changed, or whether you simply missed the option » | https://ignorethecode.net/blog/2008/05/18/preferences-considered-harmful/ | 200 |
| T5S-37 | CLÉ | TENU | Citation présente et sens conforme : « Configurations aren't Preferences » | https://ignorethecode.net/blog/2008/05/18/preferences-considered-harmful/ | 200 |
| T5S-38 | CLÉ | TENU | Citation présente et sens conforme : « Preferences are a way to avoid making tough decisions » | https://basecamp.com/gettingreal/06.4-avoid-preferences | 200 |
| T5S-39 | CLÉ | TENU | Citation présente et sens conforme : « under 2 percent usage » | https://dev.to/tanya-donska/when-your-settings-page-becomes-the-product-1824 | 200 |
| T5S-44 | échantillon | TENU | Citation présente et sens conforme : « either because there is no safe default » | https://learn.microsoft.com/en-us/windows/win32/uxguide/exper-setup | 200 |
| T5S-45 | échantillon | TENU | Citation présente et sens conforme : « Never use a warning when you mean undo. » | https://alistapart.com/article/neveruseawarning/ | 200 |
| T5S-48 | échantillon | TENU | Citation présente et sens conforme : « Keep only truly critical actions there. » | https://smashingmagazine.com/2024/09/how-manage-dangerous-actions-user-interfaces | 200 |
| T5S-51 | CLÉ | TENU | Citation présente et sens conforme : « Late Validation Is Almost Always Better » | https://www.smashingmagazine.com/2022/09/inline-validation-web-forms-ux/ | 200 |
| T5S-52 | CLÉ | TENU | Citation exacte (validation de format) ; la phrase précédente préfère un retour positif à un retour négatif pendant la saisie. | https://developer.gnome.org/hig/patterns/controls/text-fields.html | 200 |
| T5S-53 | CLÉ | TENU | Citation présente et sens conforme : « when Return is pressed or when the field loses focus » | https://developer.gnome.org/hig/patterns/controls/text-fields.html | 200 |
| T5S-54 | CLÉ | TENU | Citation présente et sens conforme : « Do not disable or hide a form's save button even if the form is invalid or … » | https://primer.style/product/ui-patterns/saving/ | 200 |
| T5S-55 | CLÉ | TENU | Citation présente et sens conforme : « the user's data should be preserved in the form » | https://primer.style/product/ui-patterns/saving/ | 200 |
| T5S-56 | CLÉ | TENU | Réserve : la page dit « there’s a risk the system won’t save the change » (risque, pas certitude). | https://adamsilver.io/blog/why-toggle-switches-suck-and-what-to-do-instead/ | 200 |
| T5S-57 | CLÉ | TENU | Citation présente et sens conforme : « Use a Switch for "instant apply" controls » | https://develop.kde.org/hig/getting_input/ | 200 |
| T5S-60 | CLÉ | TENU | Icône orange = remplacé, grisée sinon ; « Annuler le remplacement » absent si non remplacé. | https://support.google.com/admanager/answer/9697602 | 200 |
| T5S-61 | CLÉ | TENU | Infobulle montrant la valeur « Global Default » ; « this can get confusing » ; mise à jour 27 Oct 2026. | https://support.optimizely.com/hc/en-us/articles/4413199993997-Restore-setting-defaults | 200 |
| T5S-68 | échantillon | TENU | Citation présente et sens conforme : « Use a scrollable layout with a constrained max width (around 1000–1100 px) » | https://learn.microsoft.com/en-us/windows/apps/design/app-settings/guidelines-for-app-settings | 200 |
| T5S-71 | échantillon | TENU | Citation présente et sens conforme : « Reckless defaults » | https://blog.logrocket.com/ux-design/designing-settings-screen-ui/ | 200 |
| T5V-13 | CLÉ | TENU | Citation exacte ; le même auteur dit avoir réglé en repartant d’une base neuve. | https://discuss.tryton.org/t/initial-setup-of-chart-of-accounts-account-account-type-access-error/663 | 200 |
| T5V-15 | CLÉ | TENU | Citation exacte ; porte sur les demandes d’administration perdues. Auteur éditeur d’une extension (FlowOps), à signaler. | https://community.atlassian.com/forums/discussion/3317264/admin-tasks-for-everyone-admin-rights-for-no-one | 200 |
| T5V-16 | échantillon | TENU | Citation présente et sens conforme : « Two admins create two similar fields or statuses » | https://community.atlassian.com/forums/discussion/3317264/admin-tasks-for-everyone-admin-rights-for-no-one | 200 |
| T5V-17 | échantillon | TENU | Citation présente et sens conforme : « Access granted for one incident is rarely removed » | https://community.atlassian.com/forums/discussion/3317264/admin-tasks-for-everyone-admin-rights-for-no-one | 200 |
| T5V-18 | échantillon | TENU | Citation présente et sens conforme : « any project admin can remove it at any time and you won't know until something breaks » | https://community.atlassian.com/forums/App-Central-discussions/Ever-lost-admin-access-to-a-Team-Managed-project/td-p/3249079 | 200 |
| T5V-20 | échantillon | TENU | Citation présente et sens conforme : « only had one admin who had gone AWOL for some reason » | https://community.atlassian.com/forums/Jira-articles/Worst-Jira-Admin-Contest-A-Hundred-Admins/ba-p/2553200 | 200 |
| T5V-21 | CLÉ | TENU | Citation présente et sens conforme : « documenting why a field or status exists » | https://community.atlassian.com/forums/Jira-Cloud-Admins-discussions/What-small-Jira-admin-habits-save-you-the-most-time/m-p/3254346 | 200 |
| T5V-22 | CLÉ | TENU | Citation présente et sens conforme : « use the description field! » | https://community.atlassian.com/forums/Jira-Cloud-Admins-discussions/What-small-Jira-admin-habits-save-you-the-most-time/m-p/3254346 | 200 |
| T5V-23 | échantillon | TENU | Citation présente et sens conforme : « testing permission changes with a non-admin user » | https://community.atlassian.com/forums/Jira-Cloud-Admins-discussions/What-small-Jira-admin-habits-save-you-the-most-time/m-p/3254346 | 200 |
| T5V-24 | échantillon | TENU | Citation présente et sens conforme : « Bookmarks to most importand settings in browser. » | https://community.atlassian.com/forums/Jira-Cloud-Admins-discussions/What-small-Jira-admin-habits-save-you-the-most-time/m-p/3254346 | 200 |
| T5V-26 | échantillon | TENU | Citation présente et sens conforme : « We spent more time configuring it than selling. » | https://dev.to/afzaal_a/how-a-saas-startup-fixed-their-broken-sales-with-crm-2dgn | 200 |
| T5V-27 | CLÉ | TENU | Citation présente et sens conforme : « I need to traverse nearly all the options to find what I’m looking for. » | https://community.home-assistant.io/t/why-the-heck-is-settings-so-confusing-to-navigate/467146 | 200 |
| T5V-29 | CLÉ | TENU | Citation présente et sens conforme : « I didn’t notice this ether and always restarted from Developer Tools » | https://community.home-assistant.io/t/why-the-heck-is-settings-so-confusing-to-navigate/467146 | 200 |
| T5V-30 | CLÉ | TENU | Citation présente et sens conforme : « searching for “Add device” does not give a result » | https://community.home-assistant.io/t/why-the-heck-is-settings-so-confusing-to-navigate/467146 | 200 |
| T5V-35 | échantillon | NON TENU | Proposition à 2 panneaux et « empty state » présents ; le « problème : on perd la liste » n’est écrit nulle part. | https://community.home-assistant.io/t/why-the-heck-is-settings-so-confusing-to-navigate/467146?page=2 | 200 |
| T5V-39 | CLÉ | TENU | Citation présente et sens conforme : « It is not usable in the phone for instance. » | https://help.nextcloud.com/t/admin-panel-small-criticism-and-job-offer/140710 | 200 |
| T5V-41 | CLÉ | TENU | SugarCRM seulement ; la citation ne dit rien d’Odoo (retirer « / Odoo » du produit). | https://linuxfr.org/forums/general-cherche-logiciel/posts/resolu-logiciel-pour-generer-des-devis-et-factures-mais-pas-un-crm | 200 |
| T5V-45 | échantillon | TENU | Citation présente et sens conforme : « Unless you have 10 or more employees and can dedicate one person » | https://www.capterra.com/p/135618/Odoo/reviews/ | 200 |
| T5V-47 | échantillon | TENU | Citation présente et sens conforme : « our database access was shut down/restricted » | https://www.capterra.com/p/135618/Odoo/reviews/ | 200 |
| T5V-48 | échantillon | TENU | Citation présente et sens conforme : « It took me three hours of trial-and-error to set up multiple currencies » | https://www.capterra.com/p/135618/Odoo/reviews/ | 200 |
| T5V-55 | CLÉ | TENU | Citation présente et sens conforme : « some note that it lacks certain administrative functions available on the desktop version » | https://www.getapp.com/operations-management-software/a/jobber/reviews/ | 200 |
| T5V-56 | CLÉ | TENU | Citation présente et sens conforme : « Le menu latéral s'allonge et mélange des fonctions très différentes » | https://www.impli.fr/avis/axonaut | 200 |
| T5V-57 | CLÉ | TENU | Citation présente et sens conforme : « Difficile de personnaliser l'affichage pour masquer ce qu'on n'utilise pas » | https://www.impli.fr/avis/axonaut | 200 |
| T5V-62 | échantillon | TENU | Citation présente et sens conforme : « عند استعراض التقارير المهمة جداً والتي تعرض الحالة العامة للمحل، يجب أن يطلب منك البرنامج إدخال … » | https://io.hsoub.com/exp/90261-%D8%AA%D8%AC%D8%B1%D8%A8%D8%AA%D9%8A-%D8%B4%D8%B1%D8%A7%D8%A1-%D8%A8%D8%B1%D9%86%D8%A7%D9%85%D8%AC-%D8%AD%D8%B3%D8%A7%D8%A8%D8%A7%D8%AA-%D9%84%D9%85%D8%AD%D9%84%D8%A7%D8%AA-%D8%A7%D9%84%D8%B0%D9%87%D8%A8 | 200 |
| T6F-03 | échantillon | TENU | Changer le prochain numéro n'affecte que les nouveaux documents ; October 23, 2026. | https://support.katanamrp.com/en/articles/17706441-document-numbering-account-wide-number-system | 200 |
| T6F-07 | échantillon | TENU | Liste inactive : prix des commandes existantes inchangés ; March 23, 2026. | https://support.katanamrp.com/en/articles/9172969-price-lists-setup-adding-items-and-connecting-customers | 200 |
| T6F-18 | échantillon | TENU | Devises verrouillées non modifiables, même par le support ; January 21, 2026. | https://help-unleashed.theaccessgroup.com/en/articles/11581828-using-the-setup-page | 200 |
| T6F-23 | échantillon | TENU | Restauration par import : base remplacée, tous déconnectés. | https://www.mrpeasy.com/resources/user-manual/database-maintenance/ | 200 |
| T6F-26 | CLÉ | TENU | Accès accordé dans Support > Settings ; retrait par ticket. | https://www.mrpeasy.com/resources/user-manual/support/ | 200 |
| T6F-27 | CLÉ | TENU | Données masquées : surtout codes, numéros, dates. | https://www.mrpeasy.com/resources/user-manual/support/ | 200 |
| T6F-28 | CLÉ | TENU | Avec l'accès aux données activé, l'assistant répond sur les données du compte. | https://www.mrpeasy.com/resources/user-manual/support/ | 200 |
| T6F-29 | CLÉ | TENU | Jeton, expiration 24 h par défaut (jusqu'à 90 j), sites au choix (Org Admins). | https://help.verkada.com/command/need-help/enable-support-access | 200 |
| T6F-30 | CLÉ | TENU | Toute action du support figure dans le journal d'audit. | https://help.verkada.com/command/need-help/enable-support-access | 200 |
| T6F-31 | CLÉ | TENU | Le jeton ne dépasse jamais les droits de son créateur. | https://help.verkada.com/command/need-help/enable-support-access | 200 |
| T6F-32 | CLÉ | TENU | Bandeau Approve/Deny ; 90 jours ; révocable dans la page Administrators (accès d'employés Cisco). | https://documentation.meraki.com/Platform_Management/Dashboard_Administration/Operate_and_Maintain/Managing_Dashboard_Access/Cisco_Administrator_Access | 200 |
| T6F-33 | CLÉ | TENU | Date d'expiration affichée, prolongeable, révocable ; 1 Jun 2026. | https://help.gohighlevel.com/support/solutions/articles/155000008037-how-to-enable-support-access-for-your-highlevel-account | 200 |
| T6F-34 | CLÉ | TENU | L'agent demande confirmation avant d'agir. | https://trailhead.salesforce.com/content/learn/modules/agentforce-for-setup-quick-look/get-to-know-setup-with-agentforce | 200 |
| T6F-35 | CLÉ | TENU | Limité aux droits de l'utilisateur ; changements dans Setup Audit Trail. | https://trailhead.salesforce.com/content/learn/modules/agentforce-for-setup-quick-look/get-to-know-setup-with-agentforce | 200 |
| T6F-36 | CLÉ | TENU | Exemple : « Why can't Candance Evans see the contact record for Jane Doe at TechGlobal Corp? ». | https://trailhead.salesforce.com/content/learn/modules/agentforce-for-setup-quick-look/get-to-know-setup-with-agentforce | 200 |
| T6F-38 | CLÉ | TENU | Toute écriture proposée par l'agent exige une confirmation. | https://learn.microsoft.com/en-gb/microsoft-365/copilot/copilot-ai-admin-agent | 200 |
| T6F-39 | CLÉ | TENU | Les réponses dépendent des droits de l'utilisateur connecté. | https://learn.microsoft.com/en-gb/microsoft-365/copilot/copilot-ai-admin-agent | 200 |
| T6F-40 | CLÉ | NON TENU | Super admin requis ; IA, données CRM et conversations actifs d'office, MAIS « Files data: ... By default, this setting will be toggled off » (on seulement pour les comptes créés depuis janvier 2026). La phrase généralise trop. | https://knowledge.hubspot.com/account-management/manage-your-ai-settings | 200 |
| T6F-41 | CLÉ | TENU | Nom en anglais (Primary Language) et en arabe (Secondary Language). | https://www.zoho.com/sa/books/help/settings/organization/organization-profile.md | 200 |
| T6F-42 | CLÉ | TENU | Choix « Update New Transactions » ou « Update All Transactions ». | https://www.zoho.com/sa/books/help/settings/organization/organization-profile.md | 200 |
| T6F-45 | CLÉ | TENU | Saisir les données client en deux langues (champs personnalisés), deux gabarits, CSS pour masquer des colonnes. | https://docs.daftra.com/en/user_manual/how-to-issue-an-invoice-in-arabic-and-another-in-english/ | 200 |
| T6F-46 | CLÉ | TENU | Libellés arabe et anglais ensemble, « البند Item ». | https://docs.enerpize.com/?p=4088 | 200 |
| T6F-47 | CLÉ | TENU | Langue principale non modifiable, seconde langue pour noms et adresses ; « Last updated 2 years ago ». | https://sadeedtech.gitbook.io/aks-syn-layt/alaadadat | 200 |
| T6F-54 | échantillon | TENU | Dates provisoires puis confirmation officielle pour l'Aïd ; 7 months ago. | https://support.remote.com/hc/en-us/articles/44385731627149-Understanding-Eid-how-we-manage-Eid-holidays | 200 |
| T6F-55 | CLÉ | TENU | E-mail de test général et par modèle avec données d'exemple (TEST-001). | https://raw.githubusercontent.com/mantrabrain/easy-invoice-docs/main/docs/email-settings.md | 200 |
| T6F-56 | CLÉ | TENU | Jusqu'à dix signatures, dans Préférences personnelles ; une par défaut. | https://support.pipedrive.com/fr/article/email-signature.md | 200 |
| T6S-02 | échantillon | TENU | 36.7% pour les règles à un seul déclencheur d'état ; étude 1, 60 répondants. | https://hcrlab.cs.washington.edu/assets/pdfs/2015/huang2015ubicomp.pdf | 200 |
| T6S-04 | échantillon | TENU | 9 (21%) sur 42 ; taux jugé « non-trivial problem » en déploiement réel. | https://hcrlab.cs.washington.edu/assets/pdfs/2015/huang2015ubicomp.pdf | 200 |
| T6S-07 | échantillon | TENU | 59.9% contre 46.1% ; 153 participants. | https://par.nsf.gov/servlets/purl/10106413 | 200 |
| T6S-13 | échantillon | TENU | 37% croient à tort le traçage COVID activé par défaut. | https://blues.cs.berkeley.edu/wp-content/uploads/2022/07/3491102.3517504.pdf | 200 |
| T6S-16 | CLÉ | TENU | 2 608 cas (5.2%) sur 49 672 « documents and folders » (dossiers inclus) ; systèmes en service depuis au moins 10 ans. | https://cups.cs.cmu.edu/soups/2009/proceedings/a15-smetters.pdf | 200 |
| T6S-19 | échantillon | TENU | Exceptions difficiles à gérer et à retenir ; propos d'un administrateur (Ralf). | https://reitermk.github.io/papers/2009/CHI.pdf | 200 |
| T6S-27 | échantillon | TENU | 55% adaptable, 30% adaptatif, 15% statique. | https://www.cs.ubc.ca/labs/edapt/papers/findlater2004.pdf | 200 |
| T6S-30 | échantillon | TENU | « might make users reluctant » : hypothèse des auteurs. | https://research.autodesk.com/app/uploads/2023/03/TrialAndError-CHI22-Paper.pdf_recFJPtlMJvl7s92I.pdf | 200 |
| T6S-40 | CLÉ | TENU | 77.6% options avancées désactivées, 34% tout par défaut ; version du 30 November 2026. | https://arxiv.org/pdf/2611.37107 | 200 |
| T6S-42 | échantillon | NON TENU | 39.48% contre 47.41% exact. Mais les 36.3% ne valent qu'après contrôle de la familiarité (nouveaux utilisateurs) ; écart global 193→172 s non significatif (p = 0.172). Condition omise ; méthode : discontinuité de régression. | https://arxiv.org/pdf/2611.37107 | 200 |
| T6S-47 | CLÉ | TENU | Westermann et al. : « only a small fraction (10%) » utilise des réglages avancés, p. ex. notifications par application. | https://arxiv.org/pdf/1612.02314 | 200 |
| T6V-01 | CLÉ | TENU | Factures récurrentes non mises à jour, ni taux ni prix (03/07/2021). | https://community.squareup.com/t5/Questions-How-To/Automatically-update-prices-on-recurring-invoices/m-p/284940 | 200 |
| T6V-02 | CLÉ | TENU | Community Manager : « We don't offer a way to bulk update invoices at this time ». | https://community.squareup.com/t5/Questions-How-To/Automatically-update-prices-on-recurring-invoices/m-p/284940 | 200 |
| T6V-03 | CLÉ | TENU | « I have to manually go into 132 different accounts to update the price? ». | https://community.squareup.com/t5/Questions-How-To/Automatically-update-prices-on-recurring-invoices/m-p/284940 | 200 |
| T6V-04 | CLÉ | TENU | Square Champion (vendeur) : « Sales tax rates should be automatic and immediate with Square, no exceptions ». | https://community.squareup.com/t5/Questions-How-To/Automatically-update-prices-on-recurring-invoices/m-p/284940 | 200 |
| T6V-05 | CLÉ | TENU | « Better to let us specify who is "locked in" and who is not » (à la création de la série). | https://community.squareup.com/t5/Questions-How-To/Automatically-update-prices-on-recurring-invoices/m-p/284940 | 200 |
| T6V-06 | CLÉ | TENU | PDF montre « GST (0%) ». Réserve : seul le libellé, issu d'un filtre ajouté par l'auteur ; la commande garde la taxe. | https://wordpress.org/support/topic/changed-tax-rate-but-old-orders-pdf-invoice-show-changed-rate/ | 200 |
| T6V-07 | CLÉ | NON TENU | Le code change seulement le libellé de taxe selon la date (« change the tax label »), il ne choisit pas le taux. | https://wordpress.org/support/topic/changed-tax-rate-but-old-orders-pdf-invoice-show-changed-rate/ | 200 |
| T6V-08 | CLÉ | TENU | « be ready to make the change at the deadline, typically at midnight ». | https://blog.whmcs.com/133628/an-untaxing-time-changing-vat-rates-in-whmcs | 200 |
| T6V-09 | CLÉ | TENU | Nouveau taux pour les factures générées après ; « existing invoices will keep the previous rate ». | https://blog.whmcs.com/133628/an-untaxing-time-changing-vat-rates-in-whmcs | 200 |
| T6V-10 | CLÉ | TENU | Pas de date d'effet ; taxe appliquée tout de suite à toutes les réservations futures (demande de fonction). | https://feedback.hospitable.com/p/add-effective-date-support-for-tax-rules | 200 |
| T6V-11 | échantillon | TENU | « Waiting until the effective date to manually add the tax rule ». | https://feedback.hospitable.com/p/add-effective-date-support-for-tax-rules | 200 |
| T6V-16 | échantillon | TENU | Panneaux PV : 10 % depuis LF 2022, « taux inchangé par la réforme 2024-2026 » (1 avril 2026). | https://upsilon-consulting.com/reforme-tva-maroc-2024-2026/ | 200 |
| T6V-20 | échantillon | TENU | Shopify renvoie à Intuit ; « keeps just telling me to call someone else » (21/04/2024). | https://community.shopify.com/t/all-customers-and-items-doubled-in-qb-when-shopify-was-set-up/316352 | 200 |
| T6V-22 | échantillon | TENU | Fiche perdante restée active dans QuickBooks ; à désactiver à la main. | https://support.jobnimbus.com/the-quickbooks-online-acc-sync-created-duplicates.-what-can-i-do | 200 |
| T6V-29 | échantillon | TENU | À documenter avant lancement d'un champ : « Which system wins if values conflict ». | https://resources.rework.com/libraries/revenue-operations/crm-field-governance | 200 |
| T6V-30 | CLÉ | TENU | Centaines de propriétés, doublons, « no one remembers which the automation actually depends on ». | https://insidea.com/guides/ultimate-guide-to-hubspot-audit | 200 |
| T6V-31 | CLÉ | TENU | « Property sprawl is the single most common complaint » ; exemple « 47 contact properties nobody can explain » ; non chiffré. | https://www.babelquest.co.uk/en/hubspot-hacks/the-hidden-cost-of-property-sprawl-how-to-safely-clean-up-your-hubspot-portal | 200 |
| T6V-32 | CLÉ | TENU | Champ « looks unused » supprimé, alimentait un rapport trimestriel. | https://www.babelquest.co.uk/en/hubspot-hacks/the-hidden-cost-of-property-sprawl-how-to-safely-clean-up-your-hubspot-portal | 200 |
| T6V-33 | CLÉ | TENU | Flux hérités : « automated emails to customers or change lead owners without you realizing it ». | https://www.revblack.com/guides/evaluate-inherited-hubspot-account | 200 |
| T6V-35 | échantillon | TENU | Fuseau et devise faux : « time-series reports will never align » avec comptabilité ou cycles de vente. | https://www.revblack.com/guides/evaluate-inherited-hubspot-account | 200 |
| T6V-36 | échantillon | TENU | « Remember that contractor from 2021 who still has super admin access? » (12/05/2025). | https://www.babelquest.co.uk/blog/an-actual-practical-guide-to-doing-a-hubspot-portal-audit | 200 |
| T6V-40 | CLÉ | TENU | Motif (« decision, workflow, report, or handoff reason ») et propriétaire du champ exigés. | https://resources.rework.com/libraries/revenue-operations/crm-field-governance | 200 |
| T6V-42 | CLÉ | TENU | Beaucoup de partenaires « click through screens » : marche en démo, échoue en production (TVA, multi-société). | https://www.penieltech.com/blog/odoo-mistakes-to-avoid-first-time-implementation | 200 |
| T6V-43 | CLÉ | TENU | Tester des scénarios métier complets avant mise en service. | https://www.ksolves.com/blog/odoo/why-odoo-implementations-fail | 200 |
| T6V-46 | échantillon | TENU | Numéro fiscal modifié : sans effet sur factures approuvées, partiellement ou totalement payées (Arabie saoudite). | https://www.qoyod.com/knowledge-base/%d8%aa%d8%a3%d8%ab%d9%8a%d8%b1-%d8%aa%d8%ad%d8%af%d9%8a%d8%ab-%d8%a7%d9%84%d8%b1%d9%82%d9%85-%d8%a7%d9%84%d8%b6%d8%b1%d9%8a%d8%a8%d9%8a-%d9%81%d9%8a-%d8%a7/ | 200 |
| T6V-48 | échantillon | TENU | Bêta AI Segmentation désactivée : les campagnes programmées touchent les mêmes destinataires (14/12/2026). | https://productupdates.getjobber.com/ | 200 |
| T7F-02 | CLÉ | TENU | « changing the company name does not change the company name on past invoices » | https://docs.helpscout.com/article/1408-manage-company-settings | 200 |
| T7F-04 | CLÉ | TENU | Authentification, permissions, fonctions, import, heures, filtrage ; Inboxes/Docs masquables | https://docs.helpscout.com/article/1408-manage-company-settings | 200 |
| T7F-05 | CLÉ | TENU | Onglets société et espace dans la barre latérale, plus onglet Me | https://help.front.com/en/articles/4646336 | 200 |
| T7F-06 | CLÉ | TENU | Société : 5 sous-titres ; espace : 3 de mêmes noms ; gérés séparément | https://help.front.com/en/articles/4646336 | 200 |
| T7F-10 | CLÉ | NON TENU | La page Home donne un « quick access » à quatre réglages ; rien ne dit qu'ils sont « les plus retouchés » (écart mineur) | https://help.front.com/en/articles/2033 | 200 |
| T7F-11 | échantillon | TENU | « use dynamic variables to customize them based on the teammate using them » | https://help.front.com/en/articles/4646336 | 200 |
| T7F-12 | CLÉ | TENU | « Locate the Admin section in the left sidebar. » | https://calendly.com/help/admin-center | 200 |
| T7F-13 | CLÉ | TENU | 7 sections ; Activity log sous Access | https://calendly.com/help/admin-center | 200 |
| T7F-14 | CLÉ | TENU | Tableau de bord : « Pending invites », « Users missing integrations » | https://calendly.com/help/admin-center | 200 |
| T7F-15 | CLÉ | NON TENU | La citation vise l'ajout de membres et la vue du temps ; aucune phrase ne dit que des actions n'existent QUE dans la console | https://docs.toggl.com/introduction-to-the-admin-console | 200 |
| T7F-16 | CLÉ | TENU | « are also in Admin settings → Organization → Overview » | https://docs.toggl.com/introduction-to-the-admin-console | 200 |
| T7F-17 | échantillon | TENU | Réservée aux administrateurs ; options selon la formule | https://support.toggl.com/en-us/article/managing-workspace-settings-1ikrlo4 | 200 |
| T7F-19 | échantillon | TENU | Pays, État/région, Added, Removed : « Each date shows where it came from » | https://docs.toggl.com/organizational-holiday-calendar | 200 |
| T7F-24 | CLÉ | TENU | Neuf sections, dont General Settings et Account Settings | https://support.freshservice.com/en/support/solutions/articles/232989-admin-settings | 200 |
| T7F-26 | échantillon | TENU | « Set the defaults that flow into everything else in Float » ; avant équipe et projets | https://support.float.com/en/articles/16603195-company-settings-configure-your-float-defaults | 200 |
| T7F-27 | CLÉ | TENU | Région par personne ; « Team holidays apply to your entire team » (Company settings > Time off) | https://support.float.com/en/articles/3281892-public-and-team-holidays | 200 |
| T7F-29 | échantillon | TENU | Import history par objet (admin) et dans Account settings (les siens) | https://attio.com/help/reference/imports-exports/csv-imports/view-and-manage-csv-imports.md | 200 |
| T7F-35 | CLÉ | TENU | « Test the footer by sending a message to an email address outside your domain. » | https://knowledge.workspace.google.com/admin/gmail/advanced/add-a-standard-footer-to-outgoing-emails?hl=en | 200 |
| T7F-36 | CLÉ | TENU | « Changes can take up to 24 hours but typically happen more quickly. » | https://knowledge.workspace.google.com/admin/gmail/advanced/add-a-standard-footer-to-outgoing-emails?hl=en | 200 |
| T7F-44 | échantillon | TENU | Account, POS & stores, Receipts, Employees, Payment types, Taxes, API, etc. | https://help.loyverse.com/help/settings | 200 |
| T7F-46 | CLÉ | TENU | Absente de barre, accueil, recherche, palette ; « The server refuses the settings actions behind the page » | https://cal.com/docs/features/settings-page-permissions.md | 200 |
| T7F-50 | échantillon | TENU | « Cal.com warns you if a color doesn't have enough contrast. » | https://cal.com/help/enterprise/organization-profile-and-general.md | 200 |
| T7F-56 | CLÉ | TENU | « does not update invoices that have already been issued » | https://helpcenter.spendesk.com/en/articles/4057515-edit-and-update-your-billing-details | 200 |
| T7F-57 | échantillon | TENU | ICE et IF « une fois dans votre profil » ; vérifiés avant l'émission | https://factura-ma.com/ | 200 |
| T7F-61 | échantillon | TENU | Fiduciaire invitée : « consulter vos factures en lecture seule » | https://factura-ma.com/logiciel-facturation-maroc | 200 |
| T7F-65 | échantillon | TENU | PDF Gestion Commerciale ELITE, édition Maroc : « Journal des évènements » | https://infos.ebp.com/hubfs/Fiches%20produits/Fiche%20Produits%20Maroc/FP-GC-ELITE-MA-0625.pdf | 200 |
| T7S-01 | échantillon | TENU | Navigation assombrie, contenu prioritaire ; « not every element of the interface should carry equal visual weight » | https://linear.app/now/behind-the-latest-design-refresh.md | 200 |
| T7S-04 | échantillon | TENU | Gris plus chaud « that still feels crisp, but less saturated » ; trop chaud paraît boueux | https://linear.app/now/behind-the-latest-design-refresh.md | 200 |
| T7S-07 | CLÉ | TENU | « Refrain from utilizing color as a primary method of emphasis » | https://primer.style/product/getting-started/foundations/typography/ | 200 |
| T7S-08 | CLÉ | TENU | « keep lines around 80 characters or less » | https://primer.style/product/getting-started/foundations/typography/ | 200 |
| T7S-09 | CLÉ | TENU | « Aim for an average line length of 45–90 characters » | https://practicaltypography.com/line-length.html | 200 |
| T7S-10 | CLÉ | TENU | « Use bold or italic as little as possible, and not together » ; interligne 120–145 % | https://practicaltypography.com/summary-of-key-rules.html | 200 |
| T7S-11 | CLÉ | TENU | « no longer than 75 characters » (anglais) ; interligne 1.6 | https://doc.wikimedia.org/codex/latest/style-guide/typography.html | 200 |
| T7S-12 | CLÉ | TENU | macOS 13 pt / 10 pt ; « In general, avoid light font weights » | https://developer.apple.com/design/human-interface-guidelines/typography.md | 200 |
| T7S-13 | CLÉ | TENU | « Minimize the number of typefaces you use » | https://developer.apple.com/design/human-interface-guidelines/typography.md | 200 |
| T7S-14 | CLÉ | TENU | « Avoid using the same color to mean different things » | https://developer.apple.com/design/human-interface-guidelines/color.md | 200 |
| T7S-15 | CLÉ | TENU | « Align elements to make them easier to scan, and use indentation to convey hierarchy » | https://developer.apple.com/design/human-interface-guidelines/layout.md | 200 |
| T7S-16 | CLÉ | TENU | Body 1 14/20, Caption 1 12/16, Subtitle 1 semi-gras 20/26 ; « Don't use all caps to get a user's attention » | https://fluent2.microsoft.design/typography | 200 |
| T7S-17 | CLÉ | TENU | font.body 14/20 ; Regular, Medium, Bold ; Bold « Use this weight sparingly » | https://atlassian.design/foundations/typography | 200 |
| T7S-18 | CLÉ | TENU | « base unit of 8 pixels » ; 0 à 80 px | https://atlassian.design/foundations/spacing | 200 |
| T7S-19 | CLÉ | TENU | « without having to use lines or other graphical elements as a divider » | https://carbondesignsystem.com/elements/spacing/overview/ | 200 |
| T7S-20 | échantillon | TENU | « Sections of a UI are allowed to be dense, but the whole page should not be crowded » | https://carbondesignsystem.com/elements/spacing/overview/ | 200 |
| T7S-21 | CLÉ | TENU | Contrôles 6 px, cartes 8 px, grands conteneurs 12 px ; focus +2 | https://atlassian.design/foundations/radius | 200 |
| T7S-22 | CLÉ | TENU | « Raised elevations can create visual noise » ; préférer bordure ou blanc | https://atlassian.design/foundations/elevation | 200 |
| T7S-23 | CLÉ | TENU | « Child radius ≤ parent radius & concentric » ; ombres « at least two layers » | https://vercel.com/design/guidelines | 200 |
| T7S-24 | CLÉ | NON TENU | Surfaces : base et small 6 px, MAIS medium et large 12 px ; menu et modale 12 px. « Surfaces rayon 6 px » est incomplet | https://vercel.com/geist/materials | 200 |
| T7S-25 | CLÉ | TENU | « Gray for text, icons, fills, borders, and dividers by default » ; dix paliers, 400 bordure, 900 texte secondaire | https://vercel.com/geist/colors | 200 |
| T7S-26 | CLÉ | TENU | « no single color appears to take priority over another » ; couleurs vives conservées | https://stripe.com/blog/accessible-color-systems | 200 |
| T7S-27 | CLÉ | TENU | « Only animate when it clarifies cause & effect or when it adds deliberate delight » | https://vercel.com/design/guidelines | 200 |
| T7S-28 | CLÉ | TENU | Case ou interrupteur « roughly 100 ms » ; modale 200–300 ms ; à 500 ms « real drag » | https://www.nngroup.com/articles/animation-duration/ | 200 |
| T7S-29 | CLÉ | TENU | 70 ms bouton/interrupteur, 150 ms petite expansion, 240 ms expansion et toast ; 12 août 2026 | https://carbondesignsystem.com/elements/motion/overview/ | 200 |
| T7S-30 | CLÉ | TENU | « you’ll want to stay under 500 milliseconds » | https://stripe.com/blog/connect-front-end-experience | 200 |
| T7S-31 | CLÉ | TENU | « I removed motion from core interactions and suddenly felt like I was moving much faster » | https://rauno.me/craft/interaction-design | 200 |
| T7S-34 | CLÉ | TENU | Listes resserrées, paragraphes aérés selon le voisin ; « Good tools get out of your way » | https://www.notion.com/blog/updating-the-design-of-notion-pages | 200 |
| T7S-35 | CLÉ | TENU | « always a full page … never a modal or drawer » ; catégories plates, ~200 px, colonne ~720 px | https://the-force-design-spec-site.public.dev.shared.perforce.com/patterns/compositions/settings-page/ | 200 |
| T7S-36 | CLÉ | TENU | « Each section card saves independently » ; zone de danger en dernier ; URL unique par catégorie | https://the-force-design-spec-site.public.dev.shared.perforce.com/patterns/compositions/settings-page/ | 200 |
| T7S-37 | CLÉ | TENU | Conteneur 940 px, sections séparées par Divider ; « settings is a full page, not a panel » | https://unpkg.com/@spark-web/design-system@5.1.21/patterns/vendor-admin/form-page.md | 200 |
| T7S-38 | CLÉ | TENU | small : « Settings, forms, and focused configuration » | https://supabase.com/design-system/docs/ui-patterns/layout | 200 |
| T7S-39 | CLÉ | TENU | Cartes, disposition horizontale ; « disable save buttons based on form.formState.isDirty » | https://supabase.com/design-system/docs/ui-patterns/forms | 200 |
| T7S-40 | CLÉ | TENU | Narrow : formulaires simples « where excessive white space is undesirable » | https://docs.appian.com/suite/help/25.3/sail/ux-page-width.html | 200 |
| T7S-41 | CLÉ | TENU | Deux tiers ; « no more than 75 characters per line » | https://design-system.service.gov.uk/styles/layout/ | 200 |
| T7S-44 | CLÉ | TENU | « redesigned with a cleaner layout » ; onglets ; ⌘F/Ctrl F mène au réglage | https://manual.raycast.com/settings.md | 200 |
| T7S-45 | CLÉ | TENU | « Settings now open in a new window » ; recherche par nom ou description ; flèches, Entrée | https://obsidian.md/changelog/2026-05-28-desktop-v1.13.0/ | 200 |
| T7S-48 | échantillon | TENU | Barre latérale et options à droite (légende conforme) ; bouton Aide | https://support.apple.com/guide/mac-help/change-system-settings-mh15217/mac | 200 |
| T7S-49 | échantillon | NON TENU | « Other members can see the setting but not change it » est dit du seul réglage Events retention ; le point le généralise | https://posthog.com/docs/settings/organizations | 200 |
| T7S-50 | CLÉ | TENU | Onglet « Access », choisir « Anyone in the workspace », « Click Save » ; daté 25/11/2025 | https://help.front.com/en/articles/2031 | 200 |
| T7S-52 | échantillon | TENU | « cleaner, more consistent, and easier to use » | https://wonderchat.featurebase.app/changelog/refreshed-interface-and-redesigned-settings | 200 |
| T7S-54 | CLÉ | TENU | « it used too much space to show too little. Generous padding, wrapped titles » | https://github.blog/changelog/2026-11-10-a-more-informative-github-dashboard/ | 200 |
| T7S-55 | CLÉ | TENU | Texte traduit identique ; 28/12/2022 | https://feedback.clickup.com/feature-requests/p/too-much-white-space | 200 |
| T7S-56 | CLÉ | TENU | Texte traduit identique ; 06/06/2024 | https://feedback.clickup.com/feature-requests/p/too-much-white-space | 200 |
| T7S-62 | échantillon | TENU | Message à un groupe basse vision : un seul fond, filets pâles ; « where one pane ends and another begins » | https://lists.w3.org/Archives/Public/public-low-vision/2023Aug/0001.html | 200 |
| T7V-06 | échantillon | TENU | Citation exacte ; la page précise « peu sont les employés » concernés. | https://toubkal.imist.ma/bitstreams/75608a94-ed3b-4895-9082-c12487facb8e/download | 200 |
| T7V-10 | échantillon | TENU | Citation présente et sens conforme : « aucune liberté d’action » | https://depot.univ-msila.dz/bitstreams/44429787-15d5-4df2-90a8-7cd8c664de73/download | 200 |
| T7V-12 | échantillon | TENU | Citation présente et sens conforme : « toujours appel à ces experts » | https://depot.univ-msila.dz/bitstreams/44429787-15d5-4df2-90a8-7cd8c664de73/download | 200 |
| T7V-14 | échantillon | TENU | Citation présente et sens conforme : « beaucoup de personnalisation peut freiner les mises à jour » | https://www.memoireonline.com/04/14/8816/Mise-en-place-d-un-nouveau-ERP--Enterprise-Resource-Planning--Cas-de-la-societe-Bouchamaoui-ind.html | 200 |
| T7V-15 | échantillon | TENU-CITATION-APPROX | Arabe lu : la plupart des dirigeants informatisent la comptabilité, surtout avec « الأمين » (Al-Ameen), et forment les salariés. « local » non dit. | https://journal.latakia-univ.edu.sy/index.php/econlaw/article/download/5771/5525/22298 | 200 |
| T7V-16 | échantillon | TENU | « ciel me demande 300 euro » (logiciel de 2012, TVA 7 %) ; des réponses indiquent qu’un code TVA peut être créé dans les paramètres. | https://www.compta-online.com/calcul-automatique-tva-errone-quoi-faire-t42932 | 200 |
| T7V-22 | échantillon | TENU | Citation présente et sens conforme : « ce qui multiplie le nombre de mouvement » | https://communityhub.sage.com/fr/sage-50/f/discussion-generale/110976/cpta-gescom--tva-intracommunautaire | 200 |
| T7V-40 | échantillon | TENU | Citation présente et sens conforme : « la prise en main et la possibilité de personnaliser la mise en page » | https://www.obat.fr/blog/temoignage-client-flavien/ | 200 |
| T7V-42 | échantillon | TENU | Citation présente et sens conforme : « Création de bibliothèque personnalisée facile, rapide » | https://www.obat.fr/temoignages/ | 200 |
| T7V-43 | échantillon | TENU | Citation présente et sens conforme : « volontairement limité pour que la main sur les devis reste centralisée » | https://www.sage.com/fr-fr/blog/roi-solaire-gestion-bourree-denergie-temoignage/ | 200 |
| T7V-46 | échantillon | TENU | Citation présente et sens conforme : « often leaves with them » | https://payaca.com/blog/why-solar-companies-leave-salesforce | 200 |
