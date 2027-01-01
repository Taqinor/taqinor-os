# Paramètres — tour 1 — lane P-facilite-beaute

Question : qu'est-ce qui rend une page de réglages facile et belle ? Recherche du 01/01/2027 : 17 recherches web, 39 pages ouvertes.
Les pages ont été lues à travers l'outil WebFetch (un modèle lit la page et répond) : les citations sont celles qu'il rapporte et
sont à recontrôler au tour de vérification. « (résumé) » = vu seulement dans un résultat de moteur, ne fonde rien.

## Sources ouvertes

1. https://developer.android.com/design/ui/mobile/guides/patterns/settings
2. https://source.android.com/docs/core/settings/settings-guidelines
3. https://learn.microsoft.com/en-us/windows/apps/design/app-settings/guidelines-for-app-settings (mise à jour 16/12/2026)
4. https://primer.style/product/ui-patterns/saving
5. https://primer.style/product/scenario-patterns/delete
6. https://grafana.com/developers/saga/patterns/save/
7. https://eui.elastic.co/docs/patterns/save-buttons/ (lue en partie : 100 000 premiers caractères)
8. https://shopify.dev/docs/api/app-home/patterns/templates/settings
9. https://design-system.service.gov.uk/patterns/validation/
10. https://design-system.service.gov.uk/patterns/question-pages/
11. https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/
12. https://www.w3.org/WAI/WCAG22/Understanding/error-prevention-legal-financial-data.html
13. https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html
14. https://www.w3.org/WAI/WCAG22/Understanding/reflow.html
15. https://www.w3.org/WAI/ARIA/apg/patterns/tabs/
16. https://www.nngroup.com/articles/toggle-switch-guidelines/ (2018)
17. https://www.nngroup.com/articles/confirmation-dialog/ (2018, relu 2026)
18. https://www.nngroup.com/articles/skeleton-screens/
19. https://www.nngroup.com/articles/vertical-nav/ (2021)
20. https://www.nngroup.com/articles/empty-state-interface-design/ (2021)
21. https://www.nngroup.com/articles/progressive-disclosure/ (2006)
22. https://archive.uie.com/brainsparks/2011/09/14/do-users-change-their-settings/ (2011)
23. https://alistapart.com/article/inline-validation-in-web-forms/ (2009)
24. https://baymard.com/research-articles/inline-form-validation (2024)
25. https://www.smashingmagazine.com/2024/09/how-manage-dangerous-actions-user-interfaces/
26. https://code.visualstudio.com/docs/configure/settings
27. https://docs.stripe.com/dashboard/search (recherche de données, rien sur les réglages)
28. https://linear.app/docs/search (rien sur les réglages)
29. https://knowledge.hubspot.com/help-and-resources/a-guide-to-hubspots-navigation
30. https://www.odoo.com/documentation/18.0/fr/applications/general.html (sommaire seulement ; ni recherche ni enregistrement)
31. https://docs.github.com/en/organizations/keeping-your-organization-secure/managing-security-settings-for-your-organization/reviewing-the-audit-log-for-your-organization
32. https://knowledge.workspace.google.com/admin/reports/admin-log-event-changes
33. https://www.firefox.com/en-US/blog/firefox-settings/ (16/06/2026)
34. https://www.chatwoot.com/blog/redesigned-settings (26/02/2026)
35. https://buttondown.com/blog/2024-03-14
36. https://graphiste.com/blog/page-parametres-application (2022, maj 2026, français)
37. https://www.toptal.com/designers/ux/settings-ux (2025)
38. https://uxmovement.substack.com/p/optimal-page-layout-for-settings (2021, coupée par un mur payant)
39. https://forums.sketchup.com/t/i-dont-undestand-why-the-developers-team-still-have-autosave-on-in-the-web-base/146585 (2020)

## Sources refusées

- https://www.sap.com/design-system/fiori-design-web/ : HTTP 403. Non retentée, non contournée.
- Non jointes (nom de domaine non résolu depuis l'outil, pas un refus du site) : cloudscape.design, carbondesignsystem.com,
  www.lessannoyingcrm.com, setproduct.com, www.uxmatters.com.
- https://developer.apple.com/design/human-interface-guidelines/settings : la page ne rend que son titre ; rien n'en est tiré.

## Points de donnée

Date = date de la page quand elle est connue, sinon consultée le 01/01/2027. Toutes les lignes : page lue sauf mention.

| n° | axe | produit | ce qui est dit | rôle de l'auteur | URL | date | lu |
|---|---|---|---|---|---|---|---|
| 1 | S | Android (design) | À partir de 15 réglages, sous-écrans. « For 15 or more settings, group related settings under a subscreen. » | éditeur de plateforme | source 1 | 01/01/2027 | page lue |
| 2 | S | Android (AOSP) | « Showing more than 10-15 items can be overwhelming. » ; « Avancé » seulement s'il cache au moins 3 éléments | éditeur de plateforme | source 2 | 01/01/2027 | page lue |
| 3 | S | Android (AOSP) | La vue d'ensemble montre chaque réglage avec sa valeur actuelle | idem | source 2 | 01/01/2027 | page lue |
| 4 | S | Android (AOSP) | Un résultat de recherche montre titre, sous-texte et fil d'Ariane | idem | source 2 | 01/01/2027 | page lue |
| 5 | S | Android (design) | L'entrée d'un groupe et le titre du sous-écran portent le même nom ; libellés sans « Gérer », « Modifier », « Configurer » | idem | source 1 | 01/01/2027 | page lue |
| 6 | S | Android (design) | Un réglage dépendant se place sous son parent, grisé avec la raison | idem | source 1 | 01/01/2027 | page lue |
| 7 | B | Android (design) | Écran large : liste + détail, largeur maximale ; « Don't allow single pane settings items to stretch to full width » | idem | source 1 | 01/01/2027 | page lue |
| 8 | B | Windows | Une colonne, largeur 1000 à 1100 px ; une carte par réglage (titre, description, icône, contrôle à droite) | éditeur de plateforme | source 3 | 16/12/2026 | page lue |
| 9 | S | Windows | Pas plus d'un niveau de dépliage ; contrôle grisé toujours expliqué | idem | source 3 | 16/12/2026 | page lue |
| 10 | S | NN/g | Au-delà de 2 niveaux : « designs that go beyond 2 disclosure levels typically have low usability » | cabinet de recherche UX | source 21 | 2006 | page lue |
| 11 | S | NN/g | Navigation verticale à gauche (à droite en écriture RTL), visible sur ordinateur, libellés texte alignés, mots clés en tête | idem | source 19 | 16/05/2021 | page lue |
| 12 | S | Primer (GitHub) | Un seul mode d'enregistrement par formulaire ; un bouton Enregistrer par page ; « Always keep the save button enabled » | système de design | source 4 | 01/01/2027 | page lue |
| 13 | S | Primer | Enregistrement explicite pour champs texte, cases, radios, listes ; immédiat pour interrupteurs hors formulaire | idem | source 4 | 01/01/2027 | page lue |
| 14 | S | Primer | En cas d'échec, les saisies restent ; pas de toasts sur github.com pour des raisons d'accessibilité | idem | source 4 | 01/01/2027 | page lue |
| 15 | S | Grafana | Enregistrement automatique réservé au faible impact ; jamais mêlé à un autre mode ni pour un réglage qui touche d'autres personnes | système de design | source 6 | 01/01/2027 | page lue |
| 16 | S | Grafana | Bouton activé seulement après un changement (contredit le n° 12) ; alerte si on quitte sans enregistrer ; dialogue annonçant la portée (« combien d'utilisateurs ») | idem | source 6 | 01/01/2027 | page lue |
| 17 | S | Shopify | Barre « Enregistrer / Annuler » qui apparaît dès qu'il y a des changements ; sections avec sous-titre explicatif, emplacement d'état (« Non connecté ») | système de design | source 8 | 01/01/2027 | page lue |
| 18 | S | NN/g | « Toggle switches should take immediate effect » ; ne pas les mêler à un formulaire à bouton | cabinet de recherche UX | source 16 | 29/07/2018 | page lue |
| 19 | S | UIE | Sur plusieurs centaines de fichiers de réglages Word, moins de 5 % des utilisateurs avaient changé quoi que ce soit (étude ancienne, grand public) | cabinet de recherche UX | source 22 | 14/09/2011 | page lue |
| 20 | S | Android | La valeur initiale doit être celle que la plupart choisiraient et présenter peu de risque | éditeur de plateforme | source 1 | 01/01/2027 | page lue |
| 21 | S | VS Code | Réglage modifié marqué d'une barre colorée ; filtre « @modified » ; remise à la valeur par défaut par réglage ; lien profond vers un réglage | éditeur de logiciel | source 26 | 01/01/2027 | page lue |
| 22 | S | Primer | Zone de danger pour les suppressions à fort impact ; saisie de confirmation réservée à l'irréversible à large portée ; annulation préférée au blocage | système de design | source 5 | 01/01/2027 | page lue |
| 23 | S | Primer | Bouton nommé d'après l'action ; « Delete » seulement pour ce qui est détruit, « Remove » sinon ; option réversible (désactiver) | idem | source 5 | 01/01/2027 | page lue |
| 24 | S | NN/g | Confirmation rare et précise : « Without identifying details it's useless to ask users to confirm a request. » | cabinet de recherche UX | source 17 | 2018 / 2026 | page lue |
| 25 | S | Smashing | Dangereux = aussi droits, envois, signatures, pas seulement supprimer ; effort en plus (taper le nom, mot de passe, 2FA) ; 2e personne pour les enjeux élevés | presse métier | source 25 | 2024 | page lue |
| 26 | S | WCAG 3.3.4 (AA) | Modifier ou supprimer des données : réversible, vérifié ou confirmé ; pas de confirmation à chaque enregistrement | norme W3C | source 12 | 01/01/2027 | page lue |
| 27 | S | WCAG 4.1.3 (AA) | La confirmation d'enregistrement doit être annoncée au lecteur d'écran sans prendre le focus (role=status) | norme W3C | source 13 | 01/01/2027 | page lue |
| 28 | S | WCAG 1.4.10 (AA) | Aucun défilement horizontal à 320 px CSS (exceptions : tableaux de données, etc.) | norme W3C | source 14 | 01/01/2027 | page lue |
| 29 | S | WCAG 2.2 | Cible 24 x 24 px (2.5.8) ; focus jamais entièrement caché par une barre collante (2.4.11) ; glisser-déposer doublé d'un clic (2.5.7) ; pas de ressaisie (3.3.7) | norme W3C | source 11 | 01/01/2027 | page lue |
| 30 | S | WAI-ARIA | Onglets verticaux : flèches haut/bas, Début/Fin ; activation manuelle (Entrée/Espace) si le panneau met du temps à charger | norme W3C | source 15 | 01/01/2027 | page lue |
| 31 | S | A List Apart | 22 testeurs : validation en ligne = +22 % de réussite, -22 % d'erreurs, -42 % de temps, +31 % de satisfaction (formulaire d'inscription, pas de réglages) | étude publiée | source 23 | 01/09/2009 | page lue |
| 32 | S | Baymard | Valider à la sortie du champ, effacer l'erreur dès correction ; 31 % des sites testés sans validation en ligne (commerce) | cabinet de recherche UX | source 24 | 09/01/2024 | page lue |
| 33 | S | GOV.UK | Contredit 31/32 : ne pas valider à la sortie du champ ; résumé des erreurs en haut avec focus + message sous chaque champ ; saisies conservées | système de design public | source 9 | 01/01/2027 | page lue |
| 34 | S | GOV.UK | Marquer « (optional) », jamais d'astérisque ; indice en une seule phrase courte | idem | source 10 | 01/01/2027 | page lue |
| 35 | S | NN/g | Chargement : rien sous 1 s ; squelette pour page entière jusqu'à 10 s ; indicateur rond pour un bloc 2 à 10 s ; barre de progression au-delà | cabinet de recherche UX | source 18 | 01/01/2027 | page lue |
| 36 | S | NN/g | « Do not default to totally empty states. » Dire ce qui apparaîtra et donner l'action pour remplir | cabinet de recherche UX | source 20 | 19/09/2021 | page lue |
| 37 | S | GitHub | Journal : acteur, personne visée, action, date, pays ; filtres par qualificatifs ; 180 jours ; export JSON/CSV | éditeur de logiciel | source 31 | 01/01/2027 | page lue |
| 38 | S | Google Workspace | Le journal garde ancienne et nouvelle valeur ; un événement distinct pour modifier, surcharger, revenir à l'héritage | éditeur de logiciel | source 32 | 01/01/2027 | page lue |
| 39 | S | HubSpot | Tous les réglages en un seul lieu, menu à gauche ; la recherche globale trouve aussi les réglages ; ouvrir Réglages depuis un outil mène à ses réglages | éditeur de logiciel | source 29 | 01/01/2027 | page lue |
| 40 | S | Firefox | Refonte : page « Général » supprimée, regroupement, libellés plus clairs ; entretiens, tests, tri de cartes (aucun chiffre) | éditeur de logiciel | source 33 | 16/06/2026 | page lue |
| 41 | S | Chatwoot | Mise en page unique pour toutes les sections + recherche dans les réglages | éditeur de logiciel | source 34 | 26/02/2026 | page lue |
| 42 | S | Buttondown | Page unique devenue fourre-tout, lente et déroutante à la prise en main ; retour à de petites pages ciblées | éditeur de logiciel | source 35 | 14/03/2024 | page lue |
| 43 | S | Toptal | 4 à 5 catégories de premier niveau ; avancé replié ; retour visible d'enregistrement | cabinet de conseil | source 37 | 29/04/2025 | page lue |
| 44 | B | UX Movement | Titres de section nettement plus grands que les libellés (22 px contre 16), séparateurs ; aucune étude citée | blogueur UX | source 38 | 02/11/2021 | page lue (partielle) |
| 45 | S | Graphiste.com | En français : catégories triées par usage, recherche, langage clair, deux niveaux | presse métier | source 36 | 2022/2026 | page lue |

## Ce qui revient le plus

Compte de sources distinctes (guides, normes, éditeurs) ; ce ne sont pas des voix d'utilisateurs.

| thème | sources | points |
|---|---|---|
| Regrouper en peu de catégories, titres clairs, 2 niveaux au plus | 8 (Android x2, Windows, NN/g, Toptal, Firefox, Graphiste, UX Movement) | 1, 2, 10, 43, 44 |
| Un mode d'enregistrement lisible, jamais mêlé (immédiat pour interrupteur, bouton pour saisie) | 5 (Primer, Grafana, NN/g, Shopify, Windows en faveur de l'immédiat) | 12-18 |
| Friction proportionnée au risque, précise, annulation d'abord | 5 (Primer, NN/g, Smashing, WCAG, Grafana) | 22-26 |
| Recherche dans les réglages, qui mène à l'endroit précis | 6 (Android, VS Code, HubSpot, Chatwoot, Firefox, Graphiste) | 4, 21, 39-41 |
| Défauts sûrs, car presque personne ne les change ; montrer ce qui diffère | 4 (UIE, Android, Windows, VS Code) | 19-21 |
| Montrer la valeur actuelle / l'état sans ouvrir | 3 (Android x2, Shopify) | 3, 17 |
| Expliquer tout contrôle grisé | 2 (Android, Windows) | 6, 9 |
| Historique : qui, quand, ancienne et nouvelle valeur, filtres | 2 lues (GitHub, Google) | 37, 38 |

Écarts probables avec l'inventaire (lecture du code, non joués à l'écran) :
- 33 onglets en 6 familles : au-dessus des seuils des n° 2 et 43 ;
- la recherche ouvre l'onglet, pas le champ (à comparer aux n° 4 et 21) ;
- l'URL n'est pas mise à jour au clic d'onglet (n° 21) ;
- trois modes d'enregistrement P / S / I (n° 12 et 15) ;
- sur petit écran, la barre latérale passe entière au-dessus du contenu (n° 1 et 7).

## Écrans de référence nommés

Liens de documentation : aucun écran n'a été vu en image ni essayé, le « à regarder » vient du texte de la page.

| produit | écran | lien | à regarder |
|---|---|---|---|
| VS Code | Éditeur de réglages | https://code.visualstudio.com/docs/configure/settings | recherche filtrante, barre « modifié », remise par défaut, lien par réglage |
| Windows 11 / WinUI Gallery | Page Paramètres à cartes | https://github.com/microsoft/WinUI-Gallery/blob/main/WinUIGallery/Pages/SettingsPage.xaml (lien cité par la source 3, non ouvert) | carte icône + titre + description + contrôle, dépliants |
| Shopify | Gabarit « Settings » | https://shopify.dev/docs/api/app-home/patterns/templates/settings | sections à sous-titre, état par ligne, barre d'enregistrement |
| Android | Écran Paramètres | https://source.android.com/docs/core/settings/settings-guidelines | valeur actuelle sous chaque ligne, fil d'Ariane en recherche |
| GitHub | Zone de danger et journal d'audit | https://primer.style/product/scenario-patterns/delete | confirmation par saisie, bouton nommé |
| Google Workspace Admin | Journal d'administration | https://knowledge.workspace.google.com/admin/reports/admin-log-event-changes | ancienne / nouvelle valeur, héritage |
| HubSpot | Réglages du compte | https://knowledge.hubspot.com/help-and-resources/a-guide-to-hubspots-navigation | lieu unique, renvoi depuis l'outil courant |
| Firefox | Paramètres refondus (2026) | https://www.firefox.com/en-US/blog/firefox-settings/ | suppression du fourre-tout « Général » |

## Contre-argument

- Contre « un bouton Enregistrer » : Windows demande l'application immédiate, « don't require a confirmation button » (source 3), et VS Code n'a
  aucun bouton (source 26). La réponse dépend du type de réglage (n° 13 et 15) ; pour des réglages qui changent devis et messages de toute la
  société, Grafana déconseille l'automatique (n° 15).
- Contre la découpe en petites pages : Buttondown cite la confusion de sauter d'une page à l'autre quand on ne sait pas quel réglage est où
  (résumé du moteur ; la page lue dit avoir ensuite redécoupé en petites sections, n° 42).
- Contre la recherche : un échange de bogue Mozilla doute de son utilité si l'on ignore quels réglages existent (résumé,
  https://bugzilla.mozilla.org/show_bug.cgi?id=1164273).
- Contre la validation à la sortie du champ : GOV.UK la déconseille (n° 33), Baymard et A List Apart la recommandent (n° 31, 32).

## Zones minces

1. Aucune étude chiffrée propre aux PAGES DE RÉGLAGES (recherche contre navigation, nombre de catégories, enregistrement). Chercher : travaux
   CHI sur « settings findability », tests d'arborescence publiés, dépôt ux-research de GitLab (issue 1298, vue en résumé).
2. Téléphone pour un administrateur : peu de choses hors Android. Chercher : Shopify mobile, Slack mobile, Stripe Dashboard mobile, SAP Fiori par un autre chemin que le site refusé.
3. Arabe et écriture de droite à gauche : aucune source arabe ouverte. Chercher des guides en arabe, Workday « RTL and Bidi », Firefox RTL guidelines (vus en résumé).
4. Historique des changements côté écran (disposition, annulation depuis le journal) : chercher Notion, Vercel, Cloudflare, Odoo « tracking », WordPress activity log.
5. Beauté : presque rien de solide (hiérarchie, densité, icônes). Chercher des galeries publiées (Linear, Vercel, Stripe, Attio, Raycast) et des billets de refonte d'équipes design.
6. Droits : masquer ou griser les sections non permises ; non traité.
7. Systèmes de design non joints : Carbon, Cloudscape, Atlassian, Material 3, Polaris (redirigé), Apple HIG.
8. Logiciels du métier (installateurs, artisans) : aucun écran de réglages étudié sous l'angle facilité.
9. Première configuration et assistant de prise en main : non traité.
