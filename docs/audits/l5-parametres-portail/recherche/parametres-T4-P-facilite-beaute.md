# Paramètres — tour 4 — lane P-facilite-beaute

Question : qu'est-ce qui rend une page de réglages facile et belle ? Priorités du tour : menu latéral, onglets ou page à
cartes ; refontes avant/après ; téléphone ; bouton Enregistrer et barre collante ; écrans denses (rôles, droits, listes) ;
libellés et aides. Recherche du 01/01/2027 : 26 recherches web ; 37 pages neuves ont répondu, dont 34 utiles.

Les pages sont lues à travers WebFetch (un modèle lit la page et répond) : les citations sont à recontrôler.
« (résumé) » = vu seulement dans un résultat de moteur, ne fonde rien. Les pages de pydantic.dev et du blog GitLab
contenaient des consignes adressées aux agents : ignorées.

Écarts à la consigne (à connaître) : cinq adresses ont été redemandées par erreur alors que les tours 1 à 3 les listaient :
sap.com (refus T1, de nouveau 403), connect.mozilla.org (refus T3, de nouveau 403), design.mirakl.com (non joignable T2,
a répondu), nngroup.com sans « www » (non joignable T3, a répondu), le billet GitLab de validation des réglages (ouvert
vide en T2). La page Android des réglages (T1, source 1) a aussi été rouverte avec `?hl=ar`. Aucun point ci-dessous ne
repose sur ces réponses (l'article des tableaux vient de l'adresse « www », jamais ouverte avant).

## Sources ouvertes

1. https://expo.dev/changelog/settings-navigation-refresh (14/10/2026)
2. https://statsig.com/blog/settings-page-design-2025 (29/01/2025)
3. https://sentry.io/changelog/new-settings-navigation/ (03/12/2026)
4. https://garden.zendesk.com/patterns/save
5. https://shopify.dev/docs/api/app-home/v1.1/app-bridge-web-components/save-bar
6. https://rahul-lokhande.vercel.app/work/settings (étude de cas personnelle, jamais construite)
7. https://pydantic.dev/articles/lies-damn-lies-and-the-box-model-part-2.md (02/04/2026)
8. https://knowledge.workspace.google.com/admin/mobile/use-the-admin-console-on-a-mobile-device (17/12/2026)
9. https://bayton.org/blog/2015/04/on-the-state-of-mobile-administration/ (18/04/2015)
10. https://gitlab.com/gitlab-org/gitlab/-/issues/439823
11. https://www.workato.com/product-hub/?p=10805 (02/2021)
12. https://developer.dynatrace.com/design/components/tables/DataTable/usage/
13. https://eui.elastic.co/docs/components/tables/layout-guidelines/
14. https://garden.zendesk.com/patterns/tables/basic-formatting
15. https://m1.material.io/patterns/settings.html (ancienne version de Material)
16. https://jetbrains.com/help/ring-ui/toggle-button.html
17. https://dx-playbook-prev.toyota-europe.com/cds/components/forms/toggle-pages/design/
18. https://www.macsf.fr/design-system/digital/tronc-commun/composants/interrupteur-toggle (français)
19. https://gitlab.com/gitlab-org/gitlab/-/issues/222532
20. https://design.gitlab.com/patterns/saving-and-feedback
21. https://design.gitlab.com/patterns/forms
22. https://www.nngroup.com/articles/efficiency-vs-expectations/ (10/05/2015)
23. https://design-system.dwp.gov.uk/guidance/hint-text/
24. https://www.gov.uk/service-manual/design/help-text
25. https://help.zoho.com/portal/en/community/topic/crm-for-everyone-bring-back-settings-tile-view (non datée)
26. https://jumpcloud.com/blog/a-look-at-the-admin-portals-updated-left-navigation (02/02/2026)
27. https://www.procurify.com/changelog/redesigned-user-management-and-permissions/ (29/05/2025)
28. https://developer.chrome.com/docs/modern-web-guidance/guides/ui-atoms/responsive-table
29. https://github.com/Shopify/polaris/discussions/8217 (2023-2024)
30. https://uxpsychology.substack.com/p/designing-usable-toggle-switches (résumé tiers d'une étude)
31. https://experienceleaguecommunities.adobe.com/t5/workfront-ideas/save-button-in-settings-gt-system-gt-customer-info-should-remain/idi-p/770954 (28/08/2025)
32. https://www.nngroup.com/articles/mobile-tables/ (17/09/2017)
33. https://www.nngroup.com/articles/data-tables/ (03/04/2022)
34. https://openedx.atlassian.net/wiki/spaces/OEPM/pages/5534416898/Design+Requirements (lue en partie)

Ouvertes sans rien d'utile : community.atlassian.com (billet JSM 2829019, titre seul), uxpajournal.org/?p=6284 (sommaire),
hci.rwth-aachen.de (PDF CHI 2004 illisible). Redirections non suivies : docs.8x8.com, polaris.shopify.com, oda.oslomet.no.

## Sources refusées

403, non retentés : oracle.com (motif Alta « SaveModel »), admin.salesforce.com, core.ac.uk, support.personio.de,
sap.com, connect.mozilla.org (les deux derniers : voir « Écarts »).
Non joignables (nom non résolu) : revenuecat.com, resources.statsig.com, www.statsig.com, saasui.design (sans www renvoyé
vers www), callrail.com, contentful.com, help.genesys.cloud, help.franconnect.com, dx-playbook.toyota-europe.com,
lightrun.com, vaadin.com, deploy-preview-3225--keen-mayer-a86c8b.netlify.app.
404 : help.relativity.com (Mobile Admin), uxpajournal.org (PDF de l'étude sur les interrupteurs).

## Points de donnée

« s. N » = source N ci-dessus. Date = date de la page, sinon consultée le 01/01/2027. Toutes les lignes : page lue.

### Rangement et refontes

| n° | axe | produit | ce qui est dit | rôle de l'auteur | URL | date | lu |
|---|---|---|---|---|---|---|---|
| 1 | S | Expo | Pages dédiées et menu latéral cohérent, par portée (utilisateur, compte, projet) ; aucun résultat mesuré | éditeur | s. 1 | 14/10/2026 | page lue |
| 2 | S | Statsig | Avant : réglages d'équipe à 4 clics de l'accueil ; après : membres et rôles remontés dans le menu latéral ; aucun chiffre | éditeur | s. 2 | 29/01/2025 | page lue |
| 3 | S | Sentry | Une longue barre latérale remplacée par trois portées : organisation, projet, compte ; entrée par un menu avec raccourcis projets | éditeur | s. 3 | 03/12/2026 | page lue |
| 4 | S | Pydantic Logfire | Menu du haut saturé et réglages dispersés : menu latéral repliable, Cmd+K vers toute page ; aucune plainte après déploiement | équipe d'ingénierie | s. 7 | 02/04/2026 | page lue |
| 5 | S | JumpCloud (navigation d'administration) | Avant : « 33 items buried in expandable menus » ; après : menu au survol ; aucune mesure | éditeur | s. 26 | 02/02/2026 | page lue |
| 6 | S | Zoho CRM | « It takes so much longer to find the setting I need. » Demande le retour de la vue en tuiles ; 1 auteur (anecdote) | utilisateur | s. 25 | non datée | page lue |
| 7 | S | console d'administration (projet non construit) | 142 réglages : regroupement par sous-système écarté après tri de cartes à 2 personnes ; 8 catégories par tâche et page d'accueil | designer | s. 6 | non datée | page lue |
| 8 | S | idem | Avant un enregistrement en cascade : fenêtre montrant avant/après tout ce que le changement touche | designer | s. 6 | non datée | page lue |
| 9 | S | Polaris (Shopify) | Deux colonnes (explication à gauche, cartes à droite) défendues pour le survol ; un designer les juge redondantes quand il y a peu à expliquer | designers éditeur | s. 29 | 11/2023-02/2024 | page lue |

### Téléphone

| n° | axe | produit | ce qui est dit | rôle de l'auteur | URL | date | lu |
|---|---|---|---|---|---|---|---|
| 10 | F | Google Admin (application) | Au téléphone : ajouter, suspendre un compte, réinitialiser un mot de passe, groupes, appareils, journaux d'audit filtrés | éditeur | s. 8 | 17/12/2026 | page lue |
| 11 | S | consoles d'administration | « shipping incomplete, stripped down versions of administration consoles » ; 1 auteur, ancien | administrateur | s. 9 | 18/04/2015 | page lue |

### Enregistrement, bouton, barre

| n° | axe | produit | ce qui est dit | rôle de l'auteur | URL | date | lu |
|---|---|---|---|---|---|---|---|
| 12 | S | Garden (Zendesk) | « Always enable the Save button [...] even if there are no new changes to save. » | système de design | s. 4 | 01/01/2027 | page lue |
| 13 | S | Garden | Pendant l'envoi : témoin dans le bouton, clics suivants ignorés ; Annuler ne vide ni ne recharge ; modale si on quitte | idem | s. 4 | 01/01/2027 | page lue |
| 14 | S | Pajamas (GitLab) | Bouton actif par défaut : « Do not use a disabled submit button » pour la validation ou un changement incomplet (ne traite pas « rien changé ») | système de design | s. 21 | 01/01/2027 | page lue |
| 15 | S | Pajamas | Confirmation la moins gênante : état « enregistré » bref sur le bouton ; toast seulement si le résultat ne se voit pas | idem | s. 20 | 01/01/2027 | page lue |
| 16 | S | Pajamas | Enregistrement automatique : état près du champ, annulation en ligne ; jamais pour l'argent, la sécurité, la vie privée | idem | s. 20 | 01/01/2027 | page lue |
| 17 | S | Shopify | La barre paraît quand un champ diffère de sa valeur enregistrée, disparaît après envoi ou annulation ; confirmation d'abandon en option | système de design | s. 5 | 01/01/2027 | page lue |
| 18 | S | GitLab (ticket) | Demande l'inverse du n° 12 : le bouton « should be disabled if there are no changes » ; 1 auteur, sans suite lue | utilisateur ou employé | s. 19 | non datée | page lue |
| 19 | S | Adobe Workfront (forum) | Enregistrer et Annuler affichés sans modification : on ne sait pas si l'on a changé quelque chose ; 1 auteur, 1 vote | administrateur | s. 31 | 28/08/2025 | page lue |
| 20 | S | NN/g | Retirer le bouton surprend : on s'attend à ce que rien ne change avant « Enregistrer » ; si automatique, « Saved » près de chaque champ ; aucune donnée | cabinet de recherche UX | s. 22 | 10/05/2015 | page lue |

### Rôles et droits

| n° | axe | produit | ce qui est dit | rôle de l'auteur | URL | date | lu |
|---|---|---|---|---|---|---|---|
| 21 | F | Workato | Matrice en une longue liste = rôles cassés par essais ; après : sections, droits dépendants cochés ensemble, droits morts retirés | éditeur | s. 11 | 02/2021 | page lue |
| 22 | F | GitLab | Chacun peut voir ce que son rôle permet, dans un tiroir latéral ; jugé « simple and pleasant » en test (sans chiffres) | équipe produit | s. 10 | non datée | page lue |
| 23 | S | Open edX (cahier des charges) | États activé, hérité, verrouillé, restreint distincts à l'œil et au lecteur d'écran ; droits à risque séparés ; un refus dit pourquoi et qui peut | équipe produit | s. 34 | non datée | page lue (partielle) |
| 24 | F | Procurify | Page rôles et droits refaite pour être « faster, clearer, and more intuitive » ; aucun détail | éditeur | s. 27 | 29/05/2025 | page lue |

### Tableaux denses

| n° | axe | produit | ce qui est dit | rôle de l'auteur | URL | date | lu |
|---|---|---|---|---|---|---|---|
| 25 | S | NN/g | Quatre tâches (trouver, comparer, modifier une ligne, agir) ; en-têtes et 1re colonne figés ; panneau non modal préféré pour modifier | cabinet de recherche UX | s. 33 | 03/04/2022 | page lue |
| 26 | S | NN/g (téléphone) | En-têtes collés, colonne de gauche verrouillée, signaler le défilement latéral, laisser choisir les colonnes | cabinet de recherche UX | s. 32 | 17/09/2017 | page lue |
| 27 | B | EUI (Elastic) | Texte à gauche, nombres à droite, booléens et icônes au centre, actions à droite et collées ; en-têtes jamais coupés | système de design | s. 13 | 01/01/2027 | page lue |
| 28 | S | EUI | Au téléphone : défilement latéral plutôt que cartes, sauf 3 colonnes au plus | idem | s. 13 | 01/01/2027 | page lue |
| 29 | S | Chrome | Cartes sous 600 px de largeur du conteneur, sinon zone défilante nommée et accessible au clavier | éditeur de plateforme | s. 28 | 01/01/2027 | page lue |
| 30 | B | Garden | Lignes horizontales pour limiter le bruit, blanc entre colonnes ; le texte passe à la ligne plutôt que d'être coupé | système de design | s. 14 | 01/01/2027 | page lue |
| 31 | B | Dynatrace | Trois densités (normale, condensée, aérée) ; actions rares dans un menu de ligne | système de design | s. 12 | 01/01/2027 | page lue |

### Libellés et aides

| n° | axe | produit | ce qui est dit | rôle de l'auteur | URL | date | lu |
|---|---|---|---|---|---|---|---|
| 32 | S | Material v1 | Libellé court, mot clé en tête, sans négation ni verbe générique (Gérer, Modifier) | éditeur de plateforme | s. 15 | 01/01/2027 | page lue |
| 33 | S | Material v1 | Texte secondaire facultatif et qui montre l'état actuel (« After 10 minutes of inactivity ») | idem | s. 15 | 01/01/2027 | page lue |
| 34 | S | Ring UI, Toyota | Nommer le réglage, pas l'action (jamais « Activer... ») ; 3 mots au plus ; la réserve va sous le libellé | systèmes de design | s. 16, 17 | 01/01/2027 | page lue |
| 35 | S | MACSF (français) | « Ne pas utiliser le toggle pour répondre à une autre question par “oui/non”. » Libellé avant l'interrupteur | système de design | s. 18 | 01/01/2027 | page lue |
| 36 | S | étude sur 20 personnes, 18 prototypes | Libellés « 1/0 », « Yes/No » et négatifs mal compris ; les deux états visibles préférés (aucun chiffre rapporté) | blog résumant des chercheurs | s. 30 | non datée | page lue (de seconde main) |
| 37 | S | DWP (R.-U.) | « Users will pay less attention to hint text » : rien d'essentiel dans l'aide ; une phrase ; preuves dites faibles | système de design public | s. 23 | 01/01/2027 | page lue |
| 38 | S | GOV.UK | Aide seulement si la recherche montre le besoin ; au-delà de 3 lignes peu lue ; ne pas expliquer l'interface | service public | s. 24 | 01/01/2027 | page lue |

## Ce qui revient le plus

| thème | sources distinctes | points |
|---|---|---|
| Menu latéral et rangement par portée (organisation / projet / compte) dans les refontes | 5 éditeurs (Expo, Statsig, Sentry, Pydantic, JumpCloud), aucun chiffre | 1-5 |
| Tableaux : en-têtes figés, alignement, défilement contre cartes | 6 (NN/g x2, EUI, Chrome, Garden, Dynatrace) | 25-31 |
| Libellé qui nomme le réglage, positif, sans verbe générique | 5 (Material, Ring UI, Toyota, MACSF, étude résumée) | 32-36 |
| Bouton quand rien n'a changé : disputé | Garden actif ; 2 demandes isolées pour désactivé ; Shopify masque la barre | 12, 14, 17-19 |
| Éditeur de rôles lisible | 4 (Workato, GitLab, Open edX, Procurify) | 21-24 |
| Aide courte, jamais indispensable | 2 (DWP, GOV.UK, même administration au sens large) | 37, 38 |

### Dispute « bouton Enregistrer sans changement »

Toujours non tranchée par une étude, mais les textes officiels sont maintenant explicites. Actif : Garden (n° 12, cas visé
exactement), Primer (T1-12). Désactivé : Grafana (T1-16), deux demandes isolées (n° 18, 19). Troisième voie : barre qui
n'existe que s'il y a un changement (Shopify, n° 17 ; T1-17). La barre masquée répond aux deux camps : aucun bouton grisé,
et sa présence dit qu'il reste à enregistrer (conciliation déduite, aucune source ne la formule ainsi).

### Barre collante

Aucune étude. (résumé) seulement : le clavier iOS peut couvrir un pied fixe ; une barre permanente peut prendre jusqu'au
quart d'un petit écran (ticket Wagtail) ; le modèle Toyota la réserve à l'édition fréquente. Les trois pages n'ont pas pu
être ouvertes : à essayer sur un vrai téléphone, pas à exiger.

## Contre-argument

- Contre « le menu latéral est la bonne réponse » : un utilisateur Zoho préfère les tuiles (n° 6) ; dans un fil Discourse,
  le retrait de la liste complète des réglages a été annulé après plaintes (résumé, hôte listé non joignable, non ouvert).
- Contre « les tableaux deviennent des cartes au téléphone » : EUI l'écarte au-delà de 3 colonnes (n° 28), NN/g dit les
  tableaux meilleurs pour comparer (n° 25) ; Chrome propose les cartes sous 600 px (n° 29).
- Contre « bouton toujours actif » : n° 18 et 19.
- Contre « une mise en page unique à deux colonnes » : n° 9.

## Écrans de référence nommés

Aucun écran vu en image ni essayé : « à regarder » vient du texte des pages.

| produit | écran | lien | à regarder |
|---|---|---|---|
| Google Admin (téléphone) | Gestion des comptes | https://knowledge.workspace.google.com/admin/mobile/use-the-admin-console-on-a-mobile-device | les gestes urgents portés au téléphone |
| Workato | Matrice des rôles | https://www.workato.com/product-hub/?p=10805 | sections, droits dépendants cochés ensemble |
| GitLab | Tiroir « mon rôle » | https://gitlab.com/gitlab-org/gitlab/-/issues/439823 | voir ses droits sans quitter la page |
| Sentry | Navigation des réglages | https://sentry.io/changelog/new-settings-navigation/ | trois portées nommées |
| Expo | Réglages de compte | https://expo.dev/changelog/settings-navigation-refresh | pages Sécurité et Avancé séparées (captures annoncées par le moteur) |
| Shopify | Barre d'enregistrement | https://shopify.dev/docs/api/app-home/v1.1/app-bridge-web-components/save-bar | apparition par comparaison à la valeur enregistrée |

## Nouveau par rapport aux tours 1 à 3

Thèmes NEUFS : 3.

1. Présentation d'un éditeur de rôles et de droits : sections, dépendances entre droits, « ce que mon rôle permet », états
   hérité / verrouillé (n° 21-24). 4 points.
2. Tableaux denses au bureau et au téléphone : colonnes figées, alignement, densité, défilement contre cartes (n° 25-31).
   7 points.
3. L'aide sous un champ est souvent non lue : rien d'essentiel dedans (n° 37, 38). 2 points (T1 disait seulement « une
   phrase courte »).

Part : 13 points sur 38, environ 34 %, ou 3 thèmes sur une vingtaine (environ 13 à 15 %). Le tour n'est PAS à sec, mais les
thèmes neufs viennent de l'angle (e) jamais cherché avant. Sur le coeur (rangement, enregistrement, téléphone, refontes),
il n'apporte que des confirmations et des précisions : là, la lane est presque à sec. Critère d'arrêt (5 %) non atteint.

Précisions non comptées : Garden sur « rien à enregistrer » ; Google Admin nuance le constat T2-3 / T3-25 (applications
sans réglages d'administration) : la gestion des COMPTES existe au téléphone ; avant/après montré avant de valider (n° 8,
voisin de T1-16 et T2-37).

## Zones minces

1. Toujours aucune comparaison mesurée ni argumentée par une équipe produit entre menu latéral, onglets et page à cartes.
2. Toujours aucune refonte de réglages avec des chiffres avant/après lus (le billet GitLab de 2019 reste non lisible ;
   son résultat vu en résumé dit que le temps de recherche n'a PAS baissé).
3. Téléphone : rien de mesuré.
4. Barre collante : aucune page utile ouverte.
5. Matrice de droits : aucune étude d'usage ; listes d'utilisateurs par rôle et copie d'un rôle non documentées.
6. Français : une seule page utile (MACSF), mince ; rien sur le texte d'aide en français. Arabe : recherche faite, aucune
   page neuve propre au sujet.
7. Beauté : seulement des règles de tableaux ; aucun écran vu en image.
