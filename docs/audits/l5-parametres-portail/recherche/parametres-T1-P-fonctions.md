# Paramètres — tour 1 — lane `P-fonctions`

Question : que contiennent les espaces de réglages et d'administration des meilleurs logiciels de gestion, et comment
sont-ils rangés ? Recherche faite le 01/01/2027.

**Limites à connaître avant de s'en servir**
- « page lue » = page ouverte avec WebFetch, qui rend un **résumé fait par un petit modèle**, pas le texte brut. Les
  citations entre guillemets sont celles que l'outil a données comme mots de la page ; le tour de recontrôle doit les
  rouvrir.
- La plupart des pages d'aide ne portent pas de date : « n.d. » = non datée (lue le 01/01/2027).
- Les pages d'éditeur disent ce que le produit fait, pas si cela marche bien pour l'utilisateur.

## Étude en profondeur (4 produits)

### Jobber (métier : artisans, services à domicile)
Rangement : roue dentée → Settings. La rubrique d'aide « Settings » regroupe 18 articles en trois familles : gestion de
l'entreprise (9), organisation de l'équipe (5), Client Hub (4) (points 1 à 9).

| À garder | Problème résolu |
|---|---|
| Fiche société courte : coordonnées, horaires, taxes, région | les informations imprimées sur les PDF sont au même endroit |
| Quatre profils de droits prêts (équipier, équipier confirmé, chef d'équipe, responsable), détail ajustable dessous, passage automatique à « Custom » | donner des droits sans cocher des dizaines de cases |
| Droits dépendants annoncés ; alerte si retirer un droit coupe la réception des réponses clients | éviter un rôle incohérent ou un courriel perdu |
| « Se connecter en tant que client » depuis la fiche (paiement et demandes désactivés) | vérifier un réglage du portail avant que le client le voie |
| Réglages du portail à côté de ce qu'ils changent (signature à l'approbation, heure affichée, parrainage) | savoir ce que le client verra |

| À éviter | Pourquoi |
|---|---|
| Modèle de titre de visite qui réécrit **toutes** les visites, passées comprises, sans retour en masse | un réglage ne doit pas réécrire l'historique sans le dire à l'écran |
| Société répartie entre « Company Settings » et « Business Profile » (logo, documents) | on ne sait pas où changer le logo |
| Relances réglables à deux endroits (Automations, sinon Emails and Text Messages) | deux portes pour un même réglage |

### ServiceTitan (métier : installateurs, terrain, gros comptes)
Rangement : panneau latéral à catégories dépliables, recherche, favoris (« My Bookmarks ») (points 10 à 14). Familles :
comptes, personnes, permissions, tableau de répartition, opérations, marketing, alertes.

| À garder | Problème résolu |
|---|---|
| Recherche qui filtre le panneau latéral lui-même | retrouver un réglage sans connaître sa famille |
| Favoris sur n'importe quelle page de réglages | l'administrateur revient toujours aux mêmes trois pages |
| Historique des rôles avec avant / après, filtrable par date, type, auteur, action | « qui a retiré ce droit ? » |

| À éviter | Pourquoi |
|---|---|
| Historique qui demande d'appeler le support pour être activé, et qui ne couvre (d'après la page) que rôles et droits | le jour de l'incident, il n'y a rien |
| « Settings » invisible sans le droit, sans explication à l'écran (un article d'aide entier y répond) | l'utilisateur croit à une panne |

### Odoo (généraliste)
Rangement : application « Settings » : applications, utilisateurs, sociétés, e-mail, intégrations, outils développeur
(points 15 à 22).

| À garder | Problème résolu |
|---|---|
| Modules activables un par un | ne pas montrer ce qu'on n'utilise pas |
| Bouton « Test » avant tout import ; modèles d'export nommés et partagés | reprise de données sans casse |
| Mise en page des documents configurée à un seul endroit pour la société | cohérence des PDF |
| Avertissements écrits sur la désinstallation et les droits | actions à effets cachés |

| À éviter | Pourquoi |
|---|---|
| Menu technique caché derrière un « mode développeur » | deux fils de forum « où est passé le menu ? » |
| Désinstaller une application **supprime ses données** et peut en entraîner d'autres | perte irréversible depuis un écran de réglages |
| Droits modifiables jusqu'à l'« administrateur impuissant » (plus personne ne peut les changer) | la doc conseille d'appeler le support avant de toucher |
| Import définitif, sans annulation | une erreur de colonne se répare à la main |

### Zoho CRM (généraliste)
Rangement : page « Setup » en familles (General, Security Control, Channels, Customization, Automation, Process
Management, Experience Center, Data Administration, Marketplace, Developer Hub), réorganisée fin 2023 (points 23 à 27).

| À garder | Problème résolu |
|---|---|
| Une famille « Data Administration » : corbeille (60 jours), bac à sable, copie de personnalisation | tout ce qui touche aux données et au risque est ensemble |
| Bac à sable avec liste des changements avant déploiement | essayer une règle sans casser la production |
| Journal d'audit rangé dans « Security Control » | on le cherche avec la sécurité |

| À éviter | Pourquoi |
|---|---|
| Une dizaine de familles dont plusieurs quasi synonymes (Customization / Automation / Process Management / Experience Center) | des éléments déplacés de l'une à l'autre à la refonte |
| Bac à sable surdimensionné pour moins de dix personnes | coût d'apprentissage sans usage |

## Survol

| Produit | À garder (problème résolu) | À éviter |
|---|---|---|
| Pipedrive | deux blocs nets : réglages d'entreprise (tous) / préférences personnelles (moi) | — |
| HubSpot | journal central filtrable (catégorie, action, auteur, dates) | 30 jours seulement dans les vues générales ; détail réservé aux offres hautes |
| Google Workspace | journal : nom du réglage, ancienne valeur, nouvelle valeur, auteur, date, IP | — |
| Jira | journal des changements de configuration, export CSV, rétention réglable | pas de tri dans l'écran |
| Microsoft 365 | vue « simplifiée » pour petites structures, vue complète à un clic ; recherche ; cartes d'accueil choisies | plusieurs centres d'administration séparés |
| GitHub | « Danger Zone » isolée, confirmation en plusieurs étapes avec conséquences écrites | — |
| Shopify | recherche globale (Ctrl+K) avec récents | la page lue ne décrit aucune recherche propre aux réglages |
| Linear | la recherche de réglages classe la page avant le sous-réglage ; erreurs de formulaire annoncées aux lecteurs d'écran ; modifications en masse des membres | — |
| Daftra (arabe) | liste plate de 12 articles : taxes, paiement, numérotation, SMTP, applications, SMS, succursales, modèles | — |
| ServiceM8 (métier) | modèles de documents = fichiers Word à champs de fusion ; extensions activées à la demande | modèle à éditer hors du logiciel |
| OpenSolar (métier solaire) | rôles sur mesure (voir, créer, modifier, supprimer) par zone « Control » / « Projects » | centre d'aide non ouvert (voir plus bas) |

## Sources ouvertes
Toutes en « page lue » (résumé d'outil), lues le 01/01/2027.

1. https://help.getjobber.com/hc/en-us/articles/115009733208
2. https://help.getjobber.com/en/topics/settings/
3. https://help.getjobber.com/hc/en-us/articles/115009737088
4. https://help.getjobber.com/en/articles/work-settings/ (même article que 3)
5. https://help.getjobber.com/hc/en-us/articles/115009568687
6. https://help.getjobber.com/hc/en-us/articles/115009571307
7. https://help.getjobber.com/hc/en-us/articles/360045644734
8. https://help.getjobber.com/en/articles/automations/
9. https://help.servicetitan.com/docs/settings.md
10. https://help.servicetitan.com/docs/introduction-to-settings.md
11. https://help.servicetitan.com/docs/manage-audit-trail-in-servicetitan.md (marquée périmée par le site, selon l'outil)
12. https://help.servicetitan.com/docs/why-cant-i-see-the-settings-in-servicetitan.md
13. https://help.servicetitan.com/llms.txt (index, lu en partie : environ 100 000 caractères sur 2,9 millions)
14. https://www.odoo.com/documentation/19.0/applications/general.html (100 000 premiers caractères)
15. https://www.odoo.com/documentation/19.0/applications/general/users/access_rights.html (100 000 premiers)
16. https://www.odoo.com/documentation/19.0/applications/general/apps_modules.html
17. https://www.odoo.com/documentation/19.0/applications/general/developer_mode.html
18. https://www.odoo.com/documentation/19.0/applications/general/companies.html
19. https://www.odoo.com/documentation/19.0/applications/essentials/export_import_data.html (100 000 premiers)
20. https://www.odoo.com/forum/help-1/92286 (Odoo v9, ancien)
21. https://www.odoo.com/forum/help-1/disable-of-technical-settings-201837
22. https://help.zoho.com/portal/en/community/topic/coming-soon-in-dec-a-revamped-setup-page-in-zoho-crm (28/12/2023)
23. La même, `?page=2` (aucun commentaire visible : ne fonde rien)
24. https://help.zoho.com/portal/en/kb/crm/data-administration/sandbox/articles/creating-sandbox
25. https://help.zoho.com/portal/kb/articles/recycle-bin
26. https://support.pipedrive.com/en/article/pipedrive-settings
27. https://knowledge.hubspot.com/account-management/view-and-export-account-activity-history
28. https://knowledge.workspace.google.com/admin/reports/admin-log-events
29. https://support.atlassian.com/jira-cloud-administration/docs/audit-activities-in-jira-applications/
30. https://learn.microsoft.com/en-us/microsoft-365/admin/admin-overview/admin-center-overview (mise à jour 15/12/2026)
31. https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility
32. https://help.shopify.com/en/manual/shopify-admin/shopify-admin-overview
33. https://linear.app/changelog.md
34. https://docs.daftra.com/
35. https://docs.daftra.com/category/%D8%A7%D9%84%D8%A5%D8%B9%D8%AF%D8%A7%D8%AF%D8%A7%D8%AA/
36. https://developer.servicem8.com/docs/document-templates-overview
37. https://www.servicem8.com/addons
38. https://www.opensolar.com/rolesandpermissions/ (page commerciale)
39. https://communities.gainsight.com/ideas/consolidate-all-email-subscriptions-preferences-in-profile-settings-26476

Ouvertes sans contenu utile : `zoho.com/crm/developer/docs/`, `helpguide.simprogroup.com/Content/Releases/26.1.2.htm`
(page de connexion), `axonaut.com/guide-demarrage` (PDF en images, illisible sur ce poste).

## Sources refusées
Refus (403), non retentées, non contournées :
- `help.tradifyhq.com`
- `developer.salesforce.com`
- `community.hubspot.com`

Renvoi non suivi : `servicem8.zendesk.com` (vers une page de connexion), `community.servicetitan.com` (vers le site
commercial).

Injoignables depuis ce poste (erreur DNS `ENOTFOUND`, ce n'est pas un refus du site) : `support.opensolar.com`,
`support.servicem8.com`, `help.housecallpro.com`, `help.aurorasolar.com`, `docs.stripe.com`, `linear-web.pages.dev`,
la page `linear.app/changelog/2024-12-18-…` (`linear.app/changelog.md` s'est ouverte plus tard),
`www.salesforceben.com`, `help.smartmoving.com`, `productideas.xero.com`, `independant.io`.

Pages absentes (404) : catégorie « Settings » de Jobber, deux pages HubSpot, guide de transition Setup de Zoho, page
« numérotation » de Daftra.

## Points de donnée
Axe : F fonctions, S facilité, B beauté. « Source » = numéro ci-dessus. Toutes « page lue ».

| n° | axe | produit | ce qui est dit | rôle de l'auteur | URL (source) | date |
|---|---|---|---|---|---|---|
| 1 | F | Jobber | société : coordonnées, site, horaires, taxes (numéro, taux, groupes, défaut), pays, fuseau, formats, premier jour | éditeur | 1 | n.d. |
| 2 | S | Jobber | 18 articles en 3 familles : Business Management 9, Team Organization 5, Client Hub 4 | éditeur | 2 | n.d. |
| 3 | F | Jobber | réglages de travail : relance de devis, créneau d'arrivée, titre de visite, objet et échéance de facture, relevés | éditeur | 3 | n.d. |
| 4 | S | Jobber | un nouveau modèle « replaces the title of every visit », passées comprises, sans annulation en masse | éditeur | 3, 4 | n.d. |
| 5 | F | Jobber | 4 profils de droits, détail ajustable, passage à « Custom » ; « Only admin users can change permission settings. » | éditeur | 5 | n.d. |
| 6 | S | Jobber | droits dépendants (voir les prix avant de créer un devis) ; alerte avant de couper les réponses clients | éditeur | 5 | n.d. |
| 7 | F | Jobber | portail : menu devis/factures, signature, demande de modification, heure masquable, parrainage, « Log in as Client » | éditeur | 6 | n.d. |
| 8 | F | Jobber | clients en CSV aller-retour ; « A re-import can’t remove information from your clients » | éditeur | 7 | n.d. |
| 9 | F | Jobber | page Automations réservée aux admins : deux relances de devis, deux de facture, constructeur déclencheur-condition-action ; aperçu non décrit | éditeur | 8 | n.d. |
| 10 | S | ServiceTitan | panneau latéral, recherche, favoris « My Bookmarks » sans limite | éditeur | 10 | n.d. |
| 11 | S | ServiceTitan | familles : comptes, personnes, permissions, répartition, opérations, marketing, alertes | éditeur | 9 | n.d. |
| 12 | F | ServiceTitan | historique des rôles et droits : date, cible, auteur, action, avant / après ; filtres | éditeur | 11 | n.d. |
| 13 | S | ServiceTitan | cet historique demande une configuration faite avec le support | éditeur | 11 | n.d. |
| 14 | S | ServiceTitan | « Settings » caché sans le droit « Access settings » ; un article d'aide dédié | éditeur | 12 | n.d. |
| 15 | F | Odoo | réglages : applications, utilisateurs (2FA, délais de session, appareils), sociétés, e-mail, intégrations | éditeur | 14 | v19 |
| 16 | F | Odoo | 4 rôles (Administrator, User, Portal, Public) ; droits fins par groupes | éditeur | 15 | v19 |
| 17 | S | Odoo | modifier les droits peut rendre l'administrateur incapable de les changer | éditeur | 15 | v19 |
| 18 | S | Odoo | désinstaller une application supprime ses enregistrements : tester sur une copie | éditeur | 16 | v19 |
| 19 | S | Odoo | outils avancés derrière le mode développeur, avec avertissement | éditeur | 17 | v19 |
| 20 | S | Odoo | « où est passé le menu technique ? » : deux fils, réponse = activer le mode développeur | utilisateurs | 20, 21 | n.d. / v9 |
| 21 | F | Odoo | import : colonnes, « Test », puis import ; définitif ; modèles d'export partagés | éditeur | 19 | v19 |
| 22 | F | Odoo | fiche société et mise en page des documents au même endroit (Settings ‣ Companies) | éditeur | 18 | v19 |
| 23 | S | Zoho | refonte de Setup : familles renommées, une supprimée, nombreux déplacements | éditeur | 22 | 28/12/2023 |
| 24 | S | Zoho | journal d'audit déplacé dans « Security Control » | éditeur | 22 | 28/12/2023 |
| 25 | F | Zoho | bac à sable : « Change Set », déploiement avec droit dédié ; les données ne passent pas | éditeur | 24 | n.d. |
| 26 | F | Zoho | corbeille 60 jours sous Setup > Data Administration, restauration selon la hiérarchie | éditeur | 25 | n.d. |
| 27 | S | Pipedrive | entreprise (affecte tous, droit requis) / préférences personnelles (dont page d'accueil, raccourcis, menu) | éditeur | 26 | n.d. |
| 28 | F | HubSpot | journal : catégorie, action, auteur, dates ; vues à 30 jours ; détail selon l'offre | éditeur | 27 | n.d. |
| 29 | F | Google Workspace | journal : « Old value », « New value », nom du réglage, auteur, IP | éditeur | 28 | n.d. |
| 30 | F | Jira | journal de configuration, export CSV (100 000 lignes), rétention réglable, pas de tri | éditeur | 29 | n.d. |
| 31 | S | Microsoft 365 | vue simplifiée pour petites organisations, vue complète par un bouton ; « Show all » et recherche | éditeur | 30 | 15/12/2026 |
| 32 | S | GitHub | « Danger Zone » : choisir, confirmer le bon dépôt, reconnaître les conséquences, cliquer | éditeur | 31 | n.d. |
| 33 | S | Shopify | « Settings » = une des trois sections du menu ; recherche générale Ctrl+K, récents | éditeur | 32 | n.d. |
| 34 | S | Linear | « Settings search ranks top-level pages above nested settings with equal matches. » | éditeur | 33 | 2026 |
| 35 | F | Linear | membres modifiés en masse, exports CSV (membres, clés d'API, usage) | éditeur | 33 | 03/09/2026 |
| 36 | F | Daftra | 12 rubriques : taxes, paiements, numérotation, SMTP, applications (x2), raccourcis, SMS, succursales, modèles | éditeur | 34, 35 | n.d. |
| 37 | F | ServiceM8 | devis et factures = modèle Word à champs de fusion | éditeur | 36 | n.d. |
| 38 | F | ServiceM8 | extensions dans un annuaire unique, ajoutées au fil du temps | éditeur | 37 | n.d. |
| 39 | F | OpenSolar | rôles sur mesure (voir, créer, modifier, supprimer) sur « Control » et « Projects » | éditeur (commercial) | 38 | n.d. |
| 40 | S | Gainsight | réglages d'abonnement éclatés entre plusieurs pages ; demande d'une page unique ; statut ouvert | administrateurs | 39 | 12/2024 à 03/2026 |

## Ce qui revient le plus
Comptage par produits ou fils distincts. Presque tout vient d'éditeurs : ce sont des pratiques, pas des voix
d'utilisateurs (lane `P-voix`).

| Thème | Sources distinctes | Points |
|---|---|---|
| Journal des changements de réglages (auteur, date ; souvent avant / après), filtrable | 6 produits : ServiceTitan, HubSpot, Google, Jira, Zoho, Salesforce (ce dernier en résumé seulement) | 12, 24, 28-30 |
| Rangement en familles, séparation entreprise / personnel | 5 : Jobber, ServiceTitan, Zoho, Pipedrive, Microsoft 365 | 2, 11, 23, 27, 31 |
| Recherche de réglage (plus favoris ou récents chez certains) | 4 : ServiceTitan, Microsoft 365, Linear, Shopify (recherche générale) | 10, 31, 33, 34 |
| Rôles de base puis ajustement fin | 3 : Jobber, Odoo, OpenSolar (rôles prédéfinis vus en résumé seulement) | 5, 16, 39 |
| Effet caché ou irréversible d'un réglage (réécriture, suppression, verrouillage, import) | 3 : Jobber (2), Odoo (3) ; GitHub montre la parade | 4, 8, 17, 18, 21, 32 |
| Réglage introuvable ou caché sans explication | 3 : Odoo (2 fils), ServiceTitan, Gainsight | 14, 20, 40 |
| Récupération et essai sans risque (corbeille, bac à sable, test d'import) | 2 : Zoho, Odoo | 21, 25, 26 |

**Écarts probables avec notre inventaire** (à vérifier à l'écran, rien n'a été joué) : la recherche ouvre l'onglet et pas
le champ ; 33 onglets sans filtre par droit ; les comptes se créent hors de « Équipe & rôles » ; l'URL ne suit pas
l'onglet (donc pas de favori possible).

## Contre-argument
Les grands catalogues de réglages (familles nombreuses, favoris, bac à sable) répondent à de gros comptes. Pour moins de
dix personnes, Microsoft propose au contraire une **vue simplifiée** limitée aux tâches courantes (point 31), et Daftra
une liste plate de douze rubriques (point 36). La bonne réponse pour TAQINOR peut être de **retirer et regrouper** avant
d'ajouter favoris, bac à sable ou nouvelles familles. Aucune requête n'a été dédiée à chercher une source qui plaide
contre la recherche de réglages : ce contre-argument est tiré des sources lues.

## Zones minces
À chercher au tour 2, ailleurs :
1. **Métier solaire** (le plus mince) : OpenSolar et Aurora n'ont été vus qu'en résumé de moteur pour leur arbre
   « Control » / « Settings » (schémas de prix, modes de paiement, validité des propositions, défauts de financement qui
   ne changent pas les dessins existants) : à relire depuis un autre réseau ; essayer aussi Enerflo, Scoop, Reonic,
   Solargraf, PV*SOL.
2. **Métier français** : Obat, Tolteq, Batappli, Henrri, Axonaut, Sellsy ; chemin « Paramètres » d'Obat vu en résumé
   seulement. Arabe : Qoyod, guides Daftra article par article (la liste seule a été lue).
3. **Valeurs par défaut et rétroactivité** : quel produit dit à l'écran « ne s'applique qu'aux nouveaux documents » ?
   (Aurora et les PDF de Jobber le diraient, d'après des résumés de moteur seulement ; écran non vu.)
4. **Sauvegarde, export complet, corbeille** chez Jobber, ServiceTitan, Xero ; restauration d'un réglage antérieur.
5. **Aperçu et envoi d'essai** des modèles de messages et d'automatisations : aucune page lue ne le décrit.
6. **Assistant de mise en route / liste de contrôle** dans les réglages (vu seulement en titre chez ServiceTitan).
7. Salesforce (journal, « Quick Find ») en résumé seulement : 20 dernières lignes à l'écran, 180 jours.
8. Voix d'utilisateurs sur le rangement des réglages : très peu ici ; à laisser à `P-voix`.
