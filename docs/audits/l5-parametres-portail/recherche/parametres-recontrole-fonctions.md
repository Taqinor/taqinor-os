# Paramètres — recontrôle de la lane `P-fonctions` (tours 1 à 4)

Fait le 01/01/2027 par un agent neuf, qui n'a fait aucune des recherches. Chaque page a été redemandée une fois avec
WebFetch ; aucun refus contourné, aucune copie archivée, 2 recherches web (pour retrouver deux articles Qoyod).

## Ce que vaut ce recontrôle

- WebFetch rend le plus souvent un résumé fait par un petit modèle ; quelques pages (Microsoft Learn, Android) sont
  revenues en texte complet. Les PDF Praxedo, EBP et Crésus ont été relus dans leur couche texte (`pdftotext`).
- Les passages entre guillemets sont des repères courts (14 mots au plus, un par point au plus) ; les autres lignes disent
  avec mes mots ce qui a été vu sur la page.
- INVÉRIFIABLE veut presque toujours dire ici `ENOTFOUND` depuis ce poste : ce n'est ni un refus du site ni un démenti.

## Compte

| Fichier | Points | Recontrôlés |
|---|---|---|
| parametres-T1-P-fonctions.md | 40 | 36 |
| parametres-T2-P-fonctions.md | 41 | 39 |
| parametres-T3-P-fonctions.md | 40 | 40 |
| parametres-T4-P-fonctions.md | 54 | 54 |
| **Total** | **175** | **169** |

Non recontrôlés (6) : points 1, 15, 20, 38, 112, 136. La consigne demandait les points qui changent
un écran ou une règle plus 20 % du reste ; presque tout a été repris.

## Total par verdict

| Verdict | T1 | T2 | T3 | T4 | Total |
|---|---|---|---|---|---|
| CONFIRMÉ | 27 | 27 | 30 | 48 | 132 |
| NUANCÉ | 5 | 5 | 8 | 4 | 22 |
| NON RETROUVÉ | 0 | 0 | 1 | 0 | 1 |
| INVÉRIFIABLE | 4 | 7 | 1 | 2 | 14 |

## À retirer ou à reformuler

**Règles et écrans : à corriger avant la synthèse**
1. **Jobber « relances réglables à deux endroits » (T1, tableau « à éviter ») : à retirer.** La page présente la voie par
   « Emails and Text Messages » comme le repli quand « Automations » n'est pas au menu, pas comme une seconde porte.
2. **« Annuler depuis le journal » : ne pas le présenter comme un standard.** Aucun des journaux d'activité relus
   (ServiceTitan, HubSpot, Jira, Business Central) ne décrit d'annulation. Le retour arrière vu ailleurs est propre à un
   objet (révisions d'un workflow HubSpot, 214 ; modèle remis à l'origine chez Cosmolex, 213) ou vient d'outils
   d'infrastructure (Azure, Cloudera).
3. **HubSpot 214-215 : à reformuler.** La limite de 14 jours et « annuler rétablit tout » portent sur les DONNÉES de fiches
   modifiées par un workflow, pas sur un réglage. L'historique des révisions du workflow est un autre mécanisme.
4. **Journal « avant / après » (T1, « 6 produits, souvent avant / après ») : à reformuler.** Vu pour des réglages chez
   ServiceTitan (rôles et droits, à faire activer) et Business Central (champs choisis un par un). Zoho Books compare des
   transactions ; HubSpot ne le décrit pas ; Google est invérifiable.
5. **GoHighLevel « canaux éteints au départ » (233) : à retirer.** Le thème « état de départ » ne repose plus que sur des
   cas OUVERTS (Kizeo ; Connecteam, coupure au 4e admin conditionnelle).
6. **Portée dans le temps.** Fergus (101) est invérifiable ; la règle tient par Buildertrend, Square, HubSpot, Zoho Books.
   Qoyod DIT la portée de la numérotation (nouvelles factures), contrairement à 123 et à la zone mince 8 du tour 2, alors
   que son masquage de champ touche aussi le passé (312) : la portée se dit réglage par réglage.
7. **HubSpot 310 :** « les devis existants gardent la leur » n'est pas écrit ; ne garder que « nouveaux devis ».
8. **Hérité ou propre :** Google (303) invérifiable ; le thème tient par Adobe (301) et Qoyod (305).
9. **Délai avant effet :** Google (304) invérifiable. Reste Dynamics (321), qui décrit un rechargement d'écran, pas un
   délai voulu : une seule source, ne rien en exiger.
10. **Corbeille :** JobNimbus (125, 126) invérifiable ; s'appuyer sur ERPNext (127) et Zoho (26).
11. **Copie de réglages (T4, « 10 sources ») :** entre sociétés, seuls Sage 50, Sage 100 et Business Central (première mise
    en place seulement). HubSpot et NetSuite sont des bacs à sable, Oracle, ESET et Deltek des transferts entre installations.
12. **Désinstallation destructrice :** toujours Odoo seul (18, 239), tenu.

**Précisions de moindre portée**
- 3 : la relance de devis Jobber est un rappel interne. 9 : compte des relances par défaut non retrouvé. 21 : « modèles
  partagés » non vu. 27 : liste des préférences Pipedrive différente. 34 : citation Linear à remplacer par le texte réel.
- 121 : « supprimer » reste décochable après « approuver » ; URL à remplacer par l'article, pas l'index.
- 131 : menu d'aide et non menu du produit. 135 : liste propre à ServiceTitan Max. 140 : commentaires et non personnes.
- 204 : adresse du portail. 207 : formulaires et non messages. 208 : « en direct » non écrit. 236 : valeur affichée
  facultative. 238 : « mise en route » non écrit.
- 342 : copie vers un bac à sable. 343 : disponibilité annoncée pour une version future. 346 : la recherche Payaca porte
  sur une liste des contenus, pas sur le texte des pages.

## Table des points

« src » = numéro de la source dans le fichier du tour.

| Fichier | n° | Affirmation | Source | Verdict | Passage ou raison |
|---|---|---|---|---|---|
| T1 | 2 | 18 articles d'aide en 3 familles (9, 5, 4) | Jobber, src 2 | CONFIRMÉ | « 18 guides across 3 article groups » |
| T1 | 3 | Réglages de travail, dont la relance de devis | Jobber, src 3 | NUANCÉ | La « relance » est un rappel interne sur l'agenda ; il ne contacte pas le client. Le reste est sur la page. |
| T1 | 4 | Un nouveau modèle de titre réécrit toutes les visites, sans retour en masse | Jobber, src 3 | CONFIRMÉ | « This can't be undone in bulk. » |
| T1 | 5 | 4 profils de droits, passage à Custom, admins seuls | Jobber, src 5 | CONFIRMÉ | « There are four preset permission levels to choose from. » |
| T1 | 6 | Droits dépendants et alerte avant de couper les réponses clients | Jobber, src 5 | CONFIRMÉ | Même page : voir les prix avant de créer un devis ; avertissement sur les réponses par courriel. |
| T1 | 7 | Réglages du portail et connexion en tant que client | Jobber, src 6 | CONFIRMÉ | « you cannot make a payment or submit a work request » |
| T1 | 8 | Un réimport ne peut pas effacer d'information client | Jobber, src 7 | CONFIRMÉ | « A re-import can't remove information from your clients » |
| T1 | 9 | Automations réservée aux admins, 2+2 relances, constructeur, aperçu non décrit | Jobber, src 8 | NUANCÉ | Admins, constructeur (offres Grow et Plus) et absence d'aperçu tenus ; le compte « deux et deux » n'a pas été rendu. |
| T1 | 10 | Panneau latéral, recherche, favoris sans limite | ServiceTitan, src 10 | INVÉRIFIABLE | help.servicetitan.com : ENOTFOUND sur cette page (d'autres pages du même hôte se sont ouvertes). Non retenté. |
| T1 | 11 | Familles de réglages | ServiceTitan, src 9 | CONFIRMÉ | Les sept rubriques sont listées dans le même ordre. |
| T1 | 12 | Historique des rôles et droits avec avant / après et filtres | ServiceTitan, src 11 | CONFIRMÉ | « Click the Before or After fields to view the specific changes. » |
| T1 | 13 | Historique à faire configurer par le support | ServiceTitan, src 11 | CONFIRMÉ | Même page : configuration de compte requise, support à contacter. Les métadonnées la marquent périmée. |
| T1 | 14 | Settings invisible sans le droit Access settings | ServiceTitan, src 12 | CONFIRMÉ | « You cannot see Settings » |
| T1 | 16 | Quatre rôles | Odoo, src 15 | CONFIRMÉ | Administrator, User, Portal, Public définis sur la page. |
| T1 | 17 | Modifier les droits peut bloquer l'administrateur | Odoo, src 15 | CONFIRMÉ | « no user in the database can make changes to the access rights » |
| T1 | 18 | Désinstaller supprime les enregistrements | Odoo, src 16 | CONFIRMÉ | « Uninstalling apps also deletes their database records. » |
| T1 | 19 | Outils avancés derrière le mode développeur, avec avertissement | Odoo, src 17 | CONFIRMÉ | « unlocks access to advanced tools and settings » |
| T1 | 21 | Bouton Test, import définitif, modèles d'export partagés | Odoo, src 19 | NUANCÉ | « Imports are permanent and cannot be undone. » Le partage des modèles n'est pas dans la partie lue (page tronquée). |
| T1 | 22 | Fiche société et mise en page des documents au même endroit | Odoo, src 18 | CONFIRMÉ | « Configure the default layout for all company documents. » |
| T1 | 23 | Refonte de Setup : renommages, une famille supprimée, déplacements | Zoho, src 22 | CONFIRMÉ | « The Users and Control group has been renamed as Security Control » |
| T1 | 24 | Journal d'audit déplacé dans Security Control | Zoho, src 22 | CONFIRMÉ | Même page : le déplacement depuis Data Administration est écrit. |
| T1 | 25 | Bac à sable : Change Set, droit de déploiement, données non transférées | Zoho, src 24 | CONFIRMÉ | « any changes made to data in the sandbox account cannot be deployed » |
| T1 | 26 | Corbeille 60 jours, Data Administration, selon la hiérarchie | Zoho, src 25 | CONFIRMÉ | « You can restore the records from the recycle bin within 60 days » |
| T1 | 27 | Réglages d'entreprise / préférences personnelles (accueil, raccourcis, menu) | Pipedrive, src 26 | NUANCÉ | La séparation tient. Les trois préférences citées entre parenthèses n'apparaissent pas (Account, Your companies, API). |
| T1 | 28 | Journal filtrable, 30 jours, détail selon l'offre | HubSpot, src 27 | CONFIRMÉ | « The log only records HubSpot-user based actions. » La page ne décrit ni avant / après ni annulation. |
| T1 | 29 | Journal avec ancienne et nouvelle valeur | Google Workspace, src 28 | INVÉRIFIABLE | knowledge.workspace.google.com : ENOTFOUND. |
| T1 | 30 | Journal, CSV 100 000 lignes, rétention, pas de tri | Jira, src 29 | CONFIRMÉ | « You can't sort the audit log. » |
| T1 | 31 | Vue simplifiée et vue complète, Show all et recherche | Microsoft 365, src 30 | CONFIRMÉ | « simplified view helps smaller organizations manage their most common tasks » La page dit aussi que la plupart voient la vue complète. |
| T1 | 32 | Danger Zone en plusieurs étapes | GitHub, src 31 | CONFIRMÉ | « Click I have read and understand these effects. » |
| T1 | 33 | Settings dans le menu, Ctrl+K, récents | Shopify, src 32 | CONFIRMÉ | « Settings applied to your Shopify store and account. » Aucune recherche propre aux réglages. |
| T1 | 34 | La recherche classe les pages avant les sous-réglages | Linear, src 33 | NUANCÉ | Le fait tient (24/09/2026) ; la citation du fichier n'est pas mot pour mot : « pages appear above nested settings with equal matches » |
| T1 | 35 | Membres en masse, exports CSV | Linear, src 33 | CONFIRMÉ | Entrées du 03/09/2026 retrouvées. |
| T1 | 36 | 12 rubriques de réglages | Daftra, src 35 | CONFIRMÉ | Douze cartes ; deux d'entre elles (agence et partenariat, à propos) ne sont pas des réglages. |
| T1 | 37 | Modèles Word à champs de fusion | ServiceM8, src 36 | INVÉRIFIABLE | developer.servicem8.com : ENOTFOUND. |
| T1 | 39 | Rôles sur mesure sur Control et Projects | OpenSolar, src 38 | CONFIRMÉ | « Create custom roles and choose who in your team can view, create, edit » |
| T1 | 40 | Demande d'une page unique d'abonnements | Gainsight, src 39 | INVÉRIFIABLE | communities.gainsight.com : ENOTFOUND. |
| T2 | 101 | Réglages de facture : nouvelles factures seulement | Fergus, src 1 | INVÉRIFIABLE | help.fergus.com : ENOTFOUND. |
| T2 | 102 | Réglages de devis | Fergus, src 2 | INVÉRIFIABLE | help.fergus.com : ENOTFOUND. |
| T2 | 103 | Défauts de marge : nouveaux chantiers seulement | Buildertrend, src 9 | CONFIRMÉ | « will only apply to new jobs, not existing jobs » |
| T2 | 104 | Option pour appliquer aussi aux chantiers en cours | Buildertrend, src 9 | CONFIRMÉ | Update existing jobs, sous le réglage du temps pointé (type de contrôle non dit). |
| T2 | 105 | Un champ ajouté apparaît partout | Buildertrend, src 10 | CONFIRMÉ | « Once added, they appear on all new and existing jobs. » |
| T2 | 106 | Rangement par objet métier | Buildertrend, src 9 | CONFIRMÉ | Les intertitres de la page le montrent (Estimates, Change Order, Bills, Invoices, Taxes, Catalog). |
| T2 | 107 | Filtres personnels ; supprimer un filtre partagé l'enlève à tous | Buildertrend, src 10 | CONFIRMÉ | Même page, les deux points écrits. |
| T2 | 108 | Rôles fournis réattribuables, non modifiables | Buildertrend, src 10 | CONFIRMÉ | Même page : on crée un rôle en copiant. |
| T2 | 109 | Réglages pour les nouvelles factures, modifiables par facture | Square, src 11 | CONFIRMÉ | « These settings can be overridden on individual invoices. » |
| T2 | 110 | Aperçu comme le client, pas d'essai décrit | Square, src 11 | CONFIRMÉ | Aperçu présent, aucun envoi d'essai sur la page. |
| T2 | 111 | Modifier un article ne met pas à jour les modèles | Square, src 11 | CONFIRMÉ | Même page, écrit tel quel. |
| T2 | 113 | Réglages EPC en 4 groupes | Enerflo, src 4 | INVÉRIFIABLE | intercom.help : ENOTFOUND. |
| T2 | 114 | Réglage manquant : message renvoyant à l'administrateur, chemin de correction | Enerflo, src 7 | CONFIRMÉ | « please contact your Enerflo Admin » |
| T2 | 115 | Défauts de prix : portée non dite | Enerflo, src 5 et 6 | INVÉRIFIABLE | intercom.help : ENOTFOUND (source 5 demandée). |
| T2 | 116 | 9 rôles métier, admin seul invite | SolarPlus, src 26 | CONFIRMÉ | « Only Business Admins can invite and manage users. » La page s'est ouverte (injoignable au tour 4). |
| T2 | 117 | Prix masqués au commercial et au poseur | SolarPlus, src 26 | CONFIRMÉ | Même page : pas de prix de ligne au commercial, pas de prix au poseur. |
| T2 | 118 | 5 rôles non modifiables, sur mesure, portée My / Team / All | Coperniq, src 15 | CONFIRMÉ | « Default roles cannot be modified. » |
| T2 | 119 | Ordre conseillé de configuration | Coperniq, src 15 | CONFIRMÉ | Même page, même enchaînement. |
| T2 | 120 | 5 rôles prédéfinis | Wafeq, src 8 | INVÉRIFIABLE | www.wafeq.com : ENOTFOUND. |
| T2 | 121 | Lire, créer, supprimer, approuver ; approuver active les trois | Qoyod, src 12 | NUANCÉ | Vu sur la page anglaise de l'éditeur (managing-user-permissions), pas à l'URL notée (un index). Supprimer peut ensuite être retiré : « Read, Create, and Delete must be set automatically » |
| T2 | 122 | Sites, caisses, remise maximale par utilisateur ; factures en attente | Qoyod, src 12 | CONFIRMÉ | Même page anglaise : les quatre éléments y sont. |
| T2 | 123 | Numérotation ; effet sur l'existant non dit | Qoyod, src 13 | NUANCÉ | Article noté non retrouvable par l'index. L'article anglais sur la numérotation DIT la portée : « the change will only apply to new invoices » |
| T2 | 124 | Rôles de l'entreprise plus partage d'une fiche | JobTread, src 14 | CONFIRMÉ | « access to the single record in addition to the access granted » |
| T2 | 125 | Restauration avec liens à refaire | JobNimbus, src 16 | INVÉRIFIABLE | support.jobnimbus.com : ENOTFOUND. |
| T2 | 126 | Suppression d'un document définitive | JobNimbus, src 16 | INVÉRIFIABLE | Même page injoignable. |
| T2 | 127 | Restauré en brouillon sous un nouveau numéro | ERPNext, src 18 | CONFIRMÉ | « restored in Draft State with a New Name according to the Naming Series » |
| T2 | 128 | Sauvegarde téléchargeable, toutes les 8 heures | ERPNext, src 19 | CONFIRMÉ | « is updated every eight hours » |
| T2 | 129 | Contenu des réglages système | ERPNext, src 17 | CONFIRMÉ | Les intertitres correspondent. |
| T2 | 130 | Sauvegarde chiffrée inutile sans sa clé | ERPNext, src 17 | CONFIRMÉ | « An encrypted backup without its key cannot serve as a recovery copy. » |
| T2 | 131 | Menu plat des réglages | Zoho Invoice, src 20 | NUANCÉ | Ce qui a été lu est la navigation du CENTRE D'AIDE, pas forcément le menu du produit. |
| T2 | 132 | Préférences : général, identité, modules, champs | Zoho Invoice, src 21 | CONFIRMÉ | « Module preferences » |
| T2 | 133 | Modèles d'e-mail, ni aperçu ni essai | Zoho Invoice, src 20 | CONFIRMÉ | « You can also Clone a pre-loaded email template » |
| T2 | 134 | Une préférence peut ne pas changer l'existant | Zoho, src 22 | CONFIRMÉ | « A preference change may not alter something you already created. » |
| T2 | 135 | Mise en route en 12 sections avec test des rôles | ServiceTitan, src 23 | NUANCÉ | Tenu, mais c'est la liste de l'offre ServiceTitan Max seulement : « Test role access » |
| T2 | 137 | Pas de trous de numéros par défaut, autorisables hors comptable | Business Central, src 29 | CONFIRMÉ | « By default, gaps aren't allowed in number series » |
| T2 | 138 | Entrées vers le réglage depuis l'écran concerné | GitLab, src 24 | CONFIRMÉ | « The lack of context is an anti-pattern. » |
| T2 | 139 | Options éparpillées, recherche en échec | Réglages Apple, src 28 | CONFIRMÉ | « only occasionally linked » |
| T2 | 140 | 3 favorables, 2 contre, jamais tranché | Firefox, src 27 | NUANCÉ | Ce sont des commentaires (2 personnes de chaque côté, 1 neutre) ; bogue clos INCOMPLETE à la migration vers GitHub. |
| T2 | 141 | Recherche contre parcours ; essentiels d'abord | Discourse, src 31 | CONFIRMÉ | « important bits at the top » Quatre auteurs, 30/11/2022. |
| T3 | 201 | Essai à sa propre adresse, variables et traductions | Okta, src 5 | CONFIRMÉ | « valider les attributs de macro et les traductions » |
| T3 | 202 | Essai à l'équipe ou une adresse, données factices ou réelles | AfterShip, src 22 | CONFIRMÉ | « Only one address or number can be used at a time. » |
| T3 | 203 | Send Test e-mail ou SMS, valeurs modifiables | AppDirect, src 31 | CONFIRMÉ | « Edit any of the parameter values to add relevant sample data » |
| T3 | 204 | Essai envoyé à l'adresse de l'administrateur, e-mail seulement | Thomson Reuters, src 30 | NUANCÉ | E-mail seulement : tenu. L'essai part à l'adresse du PORTAIL saisie dans l'administration : « the email address entered for your portal » |
| T3 | 205 | Essai SMTP puis par modèle | Easy Invoice, src 3 | CONFIRMÉ | « Sends a test using sample data » |
| T3 | 206 | Essai avant d'activer les envois automatiques | Easy Invoice, src 3 | CONFIRMÉ | Même page : conseil écrit pour la relance. |
| T3 | 207 | Aperçu du modèle rempli | Simpro, src 8 | NUANCÉ | Il s'agit du constructeur de FORMULAIRES, pas des messages : « with data populated in a new tab » |
| T3 | 208 | Aperçu en direct à droite, pas d'essai | GoHighLevel, src 23 | NUANCÉ | Aperçu à droite et pas d'essai : tenus. « En direct » n'est pas écrit. |
| T3 | 209 | Aucun envoi d'essai décrit | Pipedrive, Calendly, Axonaut, Connecteam, WorkGuru | CONFIRMÉ | Rouvertes : aucun envoi d'essai (WorkGuru, src 7, ne parle que d'un essai d'impression). |
| T3 | 210 | Chaque préréglage de facture dit sa portée | HubSpot, src 15 | CONFIRMÉ | « will not update existing invoices, even if they are currently in draft » |
| T3 | 211 | Champ supprimé : retiré des brouillons, gardé sur les finalisées | HubSpot, src 15 | CONFIRMÉ | Même page, écrit tel quel. |
| T3 | 212 | Changer le modèle change les anciennes factures ; dupliquer | Odoo forum, src 17 | CONFIRMÉ | « old invoices will follow the new templates » Un seul auteur l'affirme (l'autre pose la question). |
| T3 | 213 | Restore avec confirmation, écrase les personnalisations | Cosmolex, src 16 | CONFIRMÉ | « Restoring an invoice template overwrites all custom changes. » |
| T3 | 214 | Historique des révisions avec restauration ; 14 jours | HubSpot, src 14 | NUANCÉ | DEUX mécanismes : révisions du workflow (sans délai dit) et restauration des DONNÉES de fiches, seule limitée à « the last 14 days » |
| T3 | 215 | Annuler rétablit tout, éteindre avant | HubSpot, src 14 | NUANCÉ | Vrai pour les valeurs de fiches modifiées par un workflow, pas pour l'annulation d'un réglage. |
| T3 | 216 | Comparaison côte à côte, pays limités, pas de retour décrit | Zoho Books, src 28 | CONFIRMÉ | « The two versions are listed side by side. » |
| T3 | 217 | Modèles Word ; champ vide ou entre crochets | WorkGuru, src 6 et 7 | CONFIRMÉ | Source 7 rouverte (« Click Download Template ») ; source 6 : ENOTFOUND. |
| T3 | 218 | Devis en modèle Word à champs de fusion | SuperOffice, src 29 | CONFIRMÉ | « using merge fields in Microsoft Word » |
| T3 | 219 | Favoris sur les réglages réservés aux administrateurs | SmartSuite, src 1 | CONFIRMÉ | « Workspace Settings pages can be starred by Administrators only. » |
| T3 | 220 | Favoris et alertes | EBP Maroc, src 27 | CONFIRMÉ | « Gestion des favoris et des alertes » (PDF lu en couche texte, comme 221 à 223). |
| T3 | 221 | Droits fins, journal, champs obligatoires | EBP Maroc, src 27 | CONFIRMÉ | Les trois lignes sont dans le PDF. |
| T3 | 222 | Sauvegarde, restauration, modèles d'impression | EBP Maroc, src 27 | CONFIRMÉ | Présent dans le PDF. |
| T3 | 223 | Chorus Pro, Factur-X, DEB/DES ; ni ICE ni retenue à la source | EBP Maroc, src 27 | CONFIRMÉ | Recherche dans le texte extrait : les trois présents, les deux mentions locales absentes. |
| T3 | 224 | Vue simple / avancée pour les débutants | Janus, src 9 | CONFIRMÉ | « New users or those less familiar with software systems » |
| T3 | 225 | Vue basique / avancée mémorisée | Esper, src 10 | INVÉRIFIABLE | help.esper.io : ENOTFOUND. |
| T3 | 226 | Cartes repliables, recherche étendue, 6 raccourcis | MangoApps, src 2 | CONFIRMÉ | « Up to six common settings you can open » |
| T3 | 227 | Rouvre l'étape suivante puis liste les sautées | MangoApps, src 2 | CONFIRMÉ | Même page, écrit tel quel. |
| T3 | 228 | Mise en route sans ordre officiel | Axonaut, src 13 | CONFIRMÉ | Les quatre sujets sont listés, sans ordre imposé. |
| T3 | 229 | Pinceau qui masque les menus | Axonaut, src 13 | CONFIRMÉ | « masque les menus qui ne vous servent pas » |
| T3 | 230 | Modèles d'e-mail : ni aperçu, ni essai, ni variables | Axonaut, src 11 et 12 | CONFIRMÉ | Page des modèles (src 12) rouverte : rien de tel. |
| T3 | 231 | Tous les droits de saisie ouverts au départ | Kizeo, src 21 | CONFIRMÉ | « Give rights to all users by default » |
| T3 | 232 | Cases cochées ; décochées d'office dès le 4e admin | Connecteam, src 20 | NUANCÉ | « By default, all the boxes will be checked. » La coupure au 4e admin est CONDITIONNELLE (certaines exigences remplies). |
| T3 | 233 | Chaque canal est éteint au départ, par destinataire | GoHighLevel, src 23 | NON RETROUVÉ | La page ne dit aucun état par défaut ; seule une étape fait passer de « Disabled » à activé. |
| T3 | 234 | Notifications réglées fonction par fonction | Connecteam, src 19 | CONFIRMÉ | « notifications need to be set for each feature individually » |
| T3 | 235 | 3 blocs ; langue personnelle | Connecteam, src 18 | CONFIRMÉ | « your dashboard will be the only one affected » |
| T3 | 236 | Valeur actuelle sous le libellé ; 15 réglages et plus en sous-écrans | Android (guide), src 34 | NUANCÉ | Seuil de 15 tenu : « For 15 or more settings, group related settings under a subscreen. » La valeur sous le libellé est facultative. |
| T3 | 237 | Réglage indisponible avec explication | Android (guide), src 34 | CONFIRMÉ | Même page : placé sous son parent avec une courte raison. |
| T3 | 238 | Fréquents en haut, destructeurs en bas, défauts, mise en route réduite | WooCommerce (guide), src 24 | NUANCÉ | « place destructive or infrequently-used settings at the bottom » La page dit « réglages essentiels seulement », pas « mise en route ». |
| T3 | 239 | Désinstallation annoncée à l'ouverture, exécutée à l'enregistrement | Odoo forum, src 4 | CONFIRMÉ | « Disabling this option will also uninstall the following modules » La réponse dit que c'est voulu et évoque un code sur mesure. |
| T3 | 240 | Aperçu avant enregistrement | Square, src 33 | CONFIRMÉ | « how the invoice will look to your customers » |
| T4 | 301 | Case d'héritage après chaque champ, libellé selon la portée | Adobe Commerce, src 1 | CONFIRMÉ | « Use system value » |
| T4 | 302 | Sélecteur de portée et confirmation | Adobe Commerce, src 1 | CONFIRMÉ | Même page, coin supérieur gauche, confirmation par OK. |
| T4 | 303 | Overridden / Inherited et bouton Inherit | Google Workspace, src 2 | INVÉRIFIABLE | knowledge.workspace.google.com : ENOTFOUND (même hôte que 29). |
| T4 | 304 | Jusqu'à 24 heures avant effet | Google Workspace, src 2 | INVÉRIFIABLE | Même page injoignable. |
| T4 | 305 | Portée par agence, marque de valeur propre, retour à l'entreprise | Qoyod, src 10 | CONFIRMÉ | « إعادة إلى الافتراضي » |
| T4 | 306 | Lecture seule avec une phrase | Qoyod, src 10 | CONFIRMÉ | Même page : la phrase de consultation seule y est. |
| T4 | 307 | Compte de remise exigé avant d'activer | Qoyod, src 10 | CONFIRMÉ | Même page, champ obligatoire. |
| T4 | 308 | L'utilisateur peut passer outre les réglages de l'entreprise | Jibble, src 18 | CONFIRMÉ | « يمكن لأي مستخدم تجاوز إعدادات المنشأة في إعدادات حسابهم » |
| T4 | 309 | Remise au défaut pour tous ou pour ceux qui n'ont rien choisi | Zulip, src 19 | CONFIRMÉ | « only those who have not personally configured the setting » |
| T4 | 310 | Expiration : nouveaux devis ; les existants gardent la leur | HubSpot, src 17 | NUANCÉ | « Tous les nouveaux devis créés après l’activation » La seconde moitié n'est pas écrite. |
| T4 | 311 | Réglages de compte contre réglages par devis | HubSpot, src 17 | CONFIRMÉ | Même page, les deux catégories y sont. |
| T4 | 312 | Masquer un champ touche anciennes et nouvelles factures | Qoyod, src 37 | CONFIRMÉ | « الإخفاء يطبَّق على جميع الفواتير القديمة والجديدة بعد الحفظ » |
| T4 | 313 | Renommer l'entreprise change les anciennes factures ; créer une société | Qoyod, src 9 | CONFIRMÉ | « التعديل ستتأثر به الفواتير القديمة ايضاً » |
| T4 | 314 | Compte par défaut : futures transactions seulement | Zoho Books, src 35 | CONFIRMÉ | « Only future transactions will be recorded under the newly selected default account » |
| T4 | 315 | Deux préférences de codes définitives | Zoho Books, src 35 | CONFIRMÉ | Même page : les deux sont dites irréversibles. |
| T4 | 316 | Numérotation auto permanente, saut possible | Dynamics FS, src 29 | CONFIRMÉ | « Opting in to auto-numbering is permanent. » |
| T4 | 317 | Formats complexes non modifiables dans le dialogue | Dynamics FS, src 27 | CONFIRMÉ | « the Field Service dialog can only display and edit supported simple formats » |
| T4 | 318 | Causes d'un réglage absent ou en lecture seule | Dynamics FS, src 29 | CONFIRMÉ | Même page que 316 : rôle, autre réglage, formulaire, version. |
| T4 | 319 | Champ masqué et non grisé | Dynamics FS, src 29 | CONFIRMÉ | Même page : le champ est dit masqué quand Generate Actuals vaut No. |
| T4 | 320 | Réglages à revoir ensemble, erreurs fréquentes | Dynamics FS, src 30 | CONFIRMÉ | « which settings to review together » |
| T4 | 321 | Effet à la prochaine opération, écran à recharger | Dynamics FS, src 29 | CONFIRMÉ | Même page que 316 : écrit tel quel (pas un délai voulu). |
| T4 | 322 | La note nomme le prérequis | ServiceNow, src 7 | CONFIRMÉ | « You must enable Notify me of new tasks before adding them » |
| T4 | 323 | Champs visibles seulement si l'option est activée | ServiceNow, src 7 | CONFIRMÉ | Même page : les équipes doivent être activées pour voir le réglage. |
| T4 | 324 | Action bloquée : message et renvoi vers l'administrateur | Android pro, src 25 | CONFIRMÉ | « contact your administrator » |
| T4 | 325 | Les utilisateurs ne comprennent pas le grisé ; 6 participants | GitHub (fil), src 22 | CONFIRMÉ | « users do not understand when things are simply disabled » |
| T4 | 326 | Conflit tranché par fonction, aucun message décrit | GitHub Copilot, src 21 | CONFIRMÉ | « if any of the organizations has enabled a feature » |
| T4 | 327 | Historique d'une clé et retour sans toucher aux autres | Azure App Config, src 11 | CONFIRMÉ | « revert to a past value without updating any other key-value » |
| T4 | 328 | Tableau avant restauration avec cases | Azure App Config, src 11 | CONFIRMÉ | Même page : ajouts, suppressions, modifications, cases à cocher. |
| T4 | 329 | 7 ou 30 jours selon l'offre | Azure App Config, src 11 | CONFIRMÉ | Même page, écrit tel quel. |
| T4 | 330 | Bouton d'annulation d'un changement, redémarrage possible | Cloudera, src 12 | CONFIRMÉ | « Click the Revert Configuration Changes button to revert the configuration change. » |
| T4 | 331 | Ancienne et nouvelle valeur, à activer table par table | Business Central, src 31 | CONFIRMÉ | « You specify each table and field that you want the system to log » |
| T4 | 332 | E-mail quand un champ sensible change | Business Central, src 31 | CONFIRMÉ | Même page : exemple de l'IBAN de la société. |
| T4 | 333 | Un seul Default pour tous les modules, sans avertissement décrit | ESET, src 38 | CONFIRMÉ | « to revert all program settings, for all modules » |
| T4 | 334 | La remise à zéro ne défait pas les personnalisations | Dynamics NAV, src 39 | CONFIRMÉ | « does not cancel changes that you make in the Customize window » |
| T4 | 335 | Cases à cocher à la copie, paie décochée | Sage 50, src 33 | CONFIRMÉ | « This option is not selected by default » |
| T4 | 336 | Copie par module ; PDF non copiés | Sage 100, src 34 | CONFIRMÉ | « PDF documents created using Paperless Office are not copied » |
| T4 | 337 | Paquets pour la première mise en place seulement | Business Central, src 3 | CONFIRMÉ | « only when setting up a company for the first time » |
| T4 | 338 | Importer, valider, appliquer ; rien d'écrit à l'import | Business Central, src 3 | CONFIRMÉ | Même page, trois étapes distinctes. |
| T4 | 339 | Import JSON qui écrase sans retour | Oracle Retail Home, src 13 | CONFIRMÉ | « This import overrides the current configuration settings and cannot be undone. » |
| T4 | 340 | Export / import .xml | ESET, src 16 | CONFIRMÉ | « when you want to use your preferred configuration on multiple systems » |
| T4 | 341 | Bac à sable vers production : revue, conflits, dépendances, non annulable | HubSpot, src 15 | CONFIRMÉ | « Once a deployment has started, it can't be canceled. » |
| T4 | 342 | Liste de ce qui ne suit pas la copie | NetSuite OpenAir, src 26 | NUANCÉ | Copie production vers BAC À SABLE, et pas de liste unique : « Omission from the following table does not guarantee full availability » |
| T4 | 343 | Transfert par fichier des rôles, écrans, approbations | Deltek, src 14 | NUANCÉ | Éléments listés, mais la page annonce la disponibilité pour tous à une version future : « in a future release » |
| T4 | 344 | Script Python, technique avancée | Odoo forum, src 23 | CONFIRMÉ | « an advanced technique » |
| T4 | 345 | Icône des réglages propres à la société | Odoo, src 24 | CONFIRMÉ | « Company-specific settings are indicated with » |
| T4 | 346 | 13 onglets en 7 familles, redirections, recherche sur le contenu | Payaca, src 20 | NUANCÉ | Recherche sur une liste de ce que couvre chaque rubrique, pas sur le texte des pages : « what each section actually covers, not just its display name » |
| T4 | 347 | Bouton par page ; effet de fond seulement si l'adresse change | Payaca, src 20 | CONFIRMÉ | Même page, les deux faits écrits. |
| T4 | 348 | Comment savoir si l'on est administrateur | Praxedo, src 6 | CONFIRMÉ | « comment savoir si vous êtes Administrateur de votre compte » |
| T4 | 349 | Profils partagés, association à tous avec confirmation et avertissement | Praxedo, src 6 | CONFIRMÉ | PDF (couche texte) : les trois éléments y sont. |
| T4 | 350 | Trois déclenchements, cas non déclencheurs | Commusoft, src 28 | CONFIRMÉ | « Automatically send the job report when the job is marked as complete » |
| T4 | 351 | Modèles par objet, un par défaut, pas de retour décrit | Joblogic, src 8 | CONFIRMÉ | « pre-designed default template » |
| T4 | 352 | Défauts modifiables fiche par fiche, prochain numéro | Crésus, src 40 | CONFIRMÉ | « la durée de valabilité par défaut du devis » |
| T4 | 353 | Réglages pour les nouveaux projets, réafficher les messages | SMA, src 4 | CONFIRMÉ | « Display deactivated messages again » |
| T4 | 354 | Quatre groupes de défauts, retour non décrit | Hoymiles, src 5 | CONFIRMÉ | « Sets the baseline electrical grid specifications for the project. » |
