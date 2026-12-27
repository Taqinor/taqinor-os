# Lane crm-generaux — fiche et liste dans les CRM généralistes

## Round 1 — 27/12/2026

**Cherché** : fiche, liste, téléphone et écrans de HubSpot, Pipedrive, Salesforce, Attio, Close, Odoo 19, Zoho, Folk,
Twenty, Copper, Linear (qualité de liste) ; Nielsen Norman Group pour les tableaux.
**Compte** : 25 recherches web (budget atteint), 48 pages lues (WebFetch), 11 captures regardées dans le navigateur.
**Neuf** : tout (premier round) — CG-1 à CG-48.

**Comment lire les sources.** Toutes lues le 27/12/2026. Les pages ont été lues par WebFetch, qui rend un extrait
produit par un petit modèle : les faits sont reformulés ici, sans citation mot à mot (chiffres et libellés d'écran
gardés). Les constats « capture » viennent d'images regardées à l'écran. Sauf mention, la source est la documentation
de l'éditeur (fiable sur ce que le produit propose, intéressée et muette sur les défauts). Aucune étude d'usage
chiffrée et solide n'a été trouvée.

Étiquettes : **F** fonctionnalité, **U** facilité d'usage, **B** beauté.

## 1. Fiche

### Zones, en-tête, ordre
- **CG-1 (F)** HubSpot : trois zones (colonne gauche identité et propriétés, centre à onglets dont le journal, colonne
  droite associations et pièces jointes). https://knowledge.hubspot.com/records/work-with-records — solide.
- **CG-2 (F)** HubSpot déploie en 2026 une nouvelle mise en page à en-tête + deux colonnes (détails à droite), avec au
  plus **5 propriétés** d'en-tête choisies par l'admin, navigation « 4 of 25 » entre fiches et fil d'Ariane. La page lue
  la dit soumise à une bêta privée ; d'autres pages HubSpot parlent d'un déploiement général — contradiction non levée.
  https://knowledge.hubspot.com/records/understand-the-default-record-layout
- **CG-3 (F)** Attio a refait sa fiche (changelog, 28/05/2026) : nom, infos clés et actions en haut à gauche, panneau de
  détails à gauche, sections redimensionnables par glissement, commentaires depuis l'en-tête.
  https://attio.com/changelog/2026/record-page-redesign — solide.
- **CG-4 (F)** Attio : jusqu'à **6** attributs « à la une » (widgets) en tête de l'onglet Overview ; sans réglage, le bloc
  de détails montre les **5** premiers attributs. https://attio.com/help/reference/managing-your-data/records/configure-record-pages
- **CG-5 (F)** Close : à gauche tâches ouvertes, opportunités, contacts, champs personnalisés ; à droite tout
  l'historique ; statut modifiable en haut. https://help.close.com/docs/leads — solide.
- **CG-6 (F)** Pipedrive : barre latérale à sections (Summary fixe en premier, puis sections réordonnables ou masquables,
  réglage **personnel**) ; à droite saisie (note, activité), bloc « Focus » (à venir, brouillons, notes épinglées) puis
  Historique filtrable avec journal des changements. https://support.pipedrive.com/en/article/contact-detail-view et
  https://support.pipedrive.com/en/article/detail-view-sidebar — solide.
- **CG-7 (F)** Salesforce : le « highlights panel » reprend les premiers champs du « compact layout » ; l'exemple officiel
  en montre 6. https://trailhead.salesforce.com/content/learn/modules/lex_customization/lex_customization_compact_layouts
  Un blog tiers annonce jusqu'à 12 avec « Dynamic Highlights » (non vérifié, page non lue).

### Champs vides, conditions, recherche de champ
- **CG-8 (F,U)** HubSpot : propriétés vides cachées par défaut dans la carte de titre, affichables par une option.
  https://knowledge.hubspot.com/object-settings/customize-records
- **CG-9 (U)** Pipedrive : un bouton en haut de la barre bascule « seulement les champs remplis » / « tous les champs ».
  https://support.pipedrive.com/en/article/detail-view-sidebar — très pertinent pour 228 champs.
- **CG-10 (U)** Attio : recherche par nom dans la liste complète des attributs, pour atteindre un champ sans défiler.
  https://attio.com/changelog/2026/record-page-redesign
- **CG-11 (F)** HubSpot : cartes et onglets à affichage conditionnel (selon une propriété) ; 50 cartes au plus, 5 onglets.
  https://knowledge.hubspot.com/object-settings/customize-records
- **CG-12 (F)** Twenty : champs montrés/masqués et ordonnés par widget ; visibilité = confort, pas sécurité.
  https://docs.twenty.com/user-guide/layout/capabilities/record-pages.md

### Journal et note
- **CG-13 (F,U)** Close : jusqu'à **5** notes épinglées en tête du journal ; filtre par type d'activité.
  https://help.close.com/docs/leads
- **CG-14 (U)** Attio : événements d'automatisation repliés par défaut pour faire ressortir l'humain.
  https://attio.com/changelog/2026/record-page-redesign — TAQINOR a 34 % de journal automatique.
- **CG-15 (F)** HubSpot : icônes de saisie (note, e-mail, appel, tâche, réunion) en tête ; onglet Activities avec filtres
  et recherche. https://knowledge.hubspot.com/records/work-with-records
- **CG-16 (F,U)** Odoo : « chatter » sur chaque fiche ; l'activité planifiée a type, résumé, échéance, responsable
  (moi par défaut). https://www.odoo.com/documentation/19.0/applications/essentials/activities.html

### Gestes, édition, navigation
- **CG-17 (F,U)** Édition au survol du champ (crayon, puis « Save » chez HubSpot ; crayon chez Pipedrive en liste).
  https://knowledge.hubspot.com/records/work-with-records ; https://support.pipedrive.com/en/article/list-view
- **CG-18 (U)** Close, au clavier sur une fiche : Ctrl+Maj+D appeler, +K SMS, +E e-mail, +O nouvelle note, Ctrl+F
  chercher dans le journal, **j/k** fiche suivante/précédente de la liste d'origine ; « ? » montre tous les raccourcis.
  https://help.close.com/docs/keyboard-shortcuts.md — solide.
- **CG-19 (F,U)** Attio : aperçu latéral depuis tableau ou kanban, redimensionnable, flèches haut/bas pour passer à la
  fiche voisine, bouton pour ouvrir en page pleine.
  https://attio.com/help/reference/managing-your-data/records/create-and-view-records — solide.
- **CG-20 (F)** HubSpot (survol, « Preview ») et Copper (grand panneau à côté de la liste, page marketing) font de même.
  https://knowledge.hubspot.com/records/view-and-filter-records-in-the-updated-index-page ;
  https://www.copper.com/resources/crm-productivity-features
- **CG-21 (U)** NN/g : pour voir ou modifier une ligne, un panneau non modal garde le tableau accessible ; la modale cache
  les voisines ; l'édition sur place ne tient que si le tableau est étroit.
  https://www.nngroup.com/articles/data-tables/ — source indépendante, la plus solide sur ce point.
- **CG-22 (F)** Odoo : « Lost » en haut de la fiche ouvre un petit dialogue motif + note, puis bandeau rouge.
  https://www.odoo.com/documentation/19.0/applications/sales/crm/pipeline/lost_opportunities.html

## 2. Liste et kanban

### Vues, filtres, recherche
- **CG-23 (F)** HubSpot : vues en onglets au-dessus du tableau, privées par défaut (Private / Team / Everyone / Custom) ;
  l'onglet le plus à gauche est la vue par défaut ; **5** onglets au plus.
  https://knowledge.hubspot.com/records/create-and-manage-saved-views — solide.
- **CG-24 (F)** Filtres ET/OU par groupes : HubSpot
  (https://knowledge.hubspot.com/records/view-and-filter-records-in-the-updated-index-page), Attio
  (https://attio.com/help/reference/managing-your-data/views/filter-and-sort-views), Odoo (règles imbriquées,
  https://www.odoo.com/documentation/19.0/applications/essentials/search.html), Linear
  (https://linear.app/docs/filters), Zoho (https://help.zoho.com/portal/en/kb/articles/list-view).
- **CG-25 (U)** Attio distingue filtrer « pour moi » (non enregistré, revient au rechargement) et enregistrer pour toute
  l'équipe ; filtre « utilisateur courant » sur le responsable. Risque : un enregistrement touche tous.
- **CG-26 (U)** Odoo : une seule barre qui propose la valeur tapée par champ, puis Filtres, Regrouper, Favoris (favori
  par défaut et partageable). https://www.odoo.com/documentation/19.0/applications/essentials/search.html
- **CG-27 (U)** Recherche au clavier : « / » HubSpot (capture), Ctrl+K palette chez Close, Odoo et Attio.
  https://www.odoo.com/documentation/19.0/applications/essentials/keyboard_shortcuts.html
- **CG-28 (F)** Close : « Smart Views » = filtres enregistrés, privés ou partagés, en un clic, et base du composeur
  d'appels. https://help.close.com/docs/smart-views

### Tableau
- **CG-29 (F,U)** Édition dans la cellule : Attio (clic, Entrée valide, flèches d'une cellule à l'autre), Pipedrive
  (crayon), Copper ; Salesforce (selon droits et type de liste, source lue indirectement, non vérifié).
  https://attio.com/help/reference/managing-your-data/views/create-and-manage-table-views
- **CG-30 (F)** Actions de masse : case à cocher puis panneau ou barre (Pipedrive : un champ à la fois, irréversible ;
  Zoho : « tout dans la vue » réservé à certaines éditions, jamais au-delà de 50 000).
  https://support.pipedrive.com/en/article/bulk-editing-and-filtering ; https://help.zoho.com/portal/en/kb/articles/list-view
- **CG-31 (U)** Zoho conseille moins de **10** colonnes pour éviter le défilement horizontal ; une colonne épinglable.
  https://help.zoho.com/portal/en/kb/articles/list-view
- **CG-32 (U,B)** NN/g : figer l'en-tête et la première colonne ; signaler clairement colonnes masquées et filtres
  actifs ; bordures légères ou zébrage. https://www.nngroup.com/articles/data-tables/
- **CG-33 (F)** Linear : un seul bouton « Display » règle liste/tableau, regroupement, tri, groupes vides et propriétés
  visibles ; réglage personnel ou par défaut pour l'équipe. https://linear.app/docs/display-options
- **CG-34 (U)** Close : j/k ou flèches, Entrée ouvre, Ctrl+Maj+D appelle la ligne sélectionnée sans ouvrir la fiche.
  https://help.close.com/docs/keyboard-shortcuts.md

### Kanban
- **CG-35 (F)** Attio : valeurs modifiables sur la carte, attributs choisis, calcul par colonne, colonnes repliables,
  déplacement de plusieurs cartes à la fois.
  https://attio.com/help/reference/managing-your-data/views/create-and-manage-kanban-views
- **CG-36 (F,U)** Pipedrive : l'état de la prochaine action gouverne la carte et le tri — flèche rouge (en retard),
  verte (aujourd'hui), triangle jaune (rien de prévu), grise (futur), dans cet ordre.
  https://support.pipedrive.com/en/article/how-are-deals-ordered-in-the-pipeline-view — solide.
- **CG-37 (U,B)** Pipedrive « rotting » : carte en rouge quand elle n'a pas bougé depuis N jours (N par étape) ; une
  activité future ne l'empêche pas. https://support.pipedrive.com/en/article/the-rotting-feature.md
- **CG-38 (F)** Salesforce : toute liste passe en kanban ou « split view » (liste à gauche avec **4** champs, fiche à
  droite) ; tri et filtre impossibles en split view (blog tiers de 2020 environ, peut être périmé).
  https://www.salesforceben.com/your-complete-guide-to-salesforce-split-view/

## 3. Téléphone
- **CG-39 (F,U)** Folk mobile : fiche = une page qui défile ; en haut boutons Call, Email, SMS, LinkedIn, **WhatsApp** ;
  quelques infos, puis « Details » ; dernière note visible, bouton « + » flottant ; « à venir » (5 au plus) caché si vide.
  Affaires absentes, champs du haut non réglables.
  https://help.folk.app/en/articles/15179426-people-company-profiles-on-mobile — solide.
- **CG-40 (U)** Pipedrive : après un appel sortant répondu, un résumé propose note et activité suivante. iOS : seulement
  les appels lancés depuis l'application ; Android : aussi entrants et hors application (réglage à activer).
  https://support.pipedrive.com/en/article/calling-and-logging-calls-in-the-mobile-app.md — solide.
- **CG-41 (F,U)** Attio mobile : toucher ou appui long sur un widget propose copier/appeler/écrire selon le champ
  (extrait de recherche, page non ouverte : non vérifié) ; enregistrements d'appels consultables (page lue,
  https://attio.com/changelog/2026/calls-on-mobile).
- **CG-42 (U)** HubSpot mobile : onglet d'ouverture par défaut réglable ; les filtres rapides réglés sur ordinateur ne
  suivent pas. https://knowledge.hubspot.com/records/work-with-records-in-the-hubspot-mobile-app
- **CG-43 (U)** Close mobile : pas de fiche suivante/précédente depuis une vue, il faut revenir à la liste — manque
  reconnu. https://help.close.com/docs/close-mobile-app

## 4. Beauté — écrans nommés (regardés à l'écran le 27/12/2026)

Captures d'éditeur, données de démonstration : elles montrent le produit à son avantage.

- **CG-44 (B)** **Attio, fiche entreprise, onglet Activity** (https://attio.com/changelog/2026/record-page-redesign).
  Gauche (environ 30 %) : nom + logo, une rangée de petits boutons, puis champs en lignes « icône, libellé gris, valeur
  noire » ; vide écrit en gris pâle ; « View all values » ; listes en mini-cartes. Droite : onglets avec compteurs, journal
  sous des intertitres temporels (« Upcoming » en orange, « This week »), cartes à filet vert, changements d'attributs et
  automatisations repliés en une ligne. Fond blanc, filets fins ; la couleur ne sert qu'aux étiquettes, à l'échéance et
  à un bouton bleu.
- **CG-45 (B)** **HubSpot, en-tête de fiche contact**
  (https://knowledge.hubspot.com/records/understand-the-default-record-layout) et **liste des contacts**
  (https://knowledge.hubspot.com/records/view-and-filter-records-in-the-updated-index-page). En-tête en trois rangées :
  fil d'Ariane + « 4 of 25 » ; avatar, grand nom et, à droite, « + », « Email » en contour, « Call » seul bouton plein ;
  bande de propriétés séparées par des points (type, poste, e-mail en lien, statut en pastille). Liste : vues en onglets,
  recherche affichant « / », bouton « Filter (2) », puces de filtres actifs avec croix, avatar à initiales, liens soulignés,
  vide « -- », valeurs tronquées, « 100 per page ». Beaucoup de vert-bleu de lien : la ligne est bavarde.
- **CG-46 (B)** **Pipedrive, pipeline des affaires** (image https://kb-cms.pipedriveassets.com/pv1.png, page
  https://support.pipedrive.com/en/article/pipeline-view). En-tête de colonne en chevron avec somme et nombre ; carte
  compacte : titre gras, contact gris, responsable, montant ; carte négligée à fond rose avec pastille rouge « 22d » ;
  triangle jaune quand rien n'est prévu. Un seul bouton vert (« + Deal »). Très lisible de loin.
  **Close, fiche lead** (https://help.close.com/docs/leads) : en-tête nom + statut en liste déroulante, actions Note,
  Email, SMS (grisé), Call, Activity à droite ; gauche en sections repliables à bandeau gris, compteur et « + » ; barre
  de filet coloré et pastilles (WON, LOST) sur les opportunités ; contacts avec trois icônes e-mail/SMS/appel par ligne ;
  droite : résumé sur une ligne, onglets All / Important / Conversations / Notes, recherche, journal à icônes rondes
  colorées où un changement d'étape se lit « ancienne pastille, flèche, nouvelle ».
- **CG-47 (B)** **Odoo, kanban et liste CRM** (images
  https://www.odoo.com/documentation/19.0/_images/schedule-kanban-activity.png et .../schedule-list-activity.png).
  Kanban : barre segmentée vert/orange/rouge/gris par colonne (état des activités) + somme ; carte avec montant, société,
  étiquette, 3 étoiles, icône d'activité colorée, avatar ; « Schedule an activity » sans ouvrir la fiche. Liste : colonne
  Activities = icône colorée + intitulé, horloge grise = rien.
- **CG-48 (B)** **Attio, kanban Deals** (page kanban citée en CG-35) : pastille de couleur + étape + nombre, cartes en
  lignes « icône + valeur », pied avec âge (« 3d ») — riche mais haute (2 cartes par écran). **Folk mobile, Details**
  (CG-39) : libellé gris au-dessus de la valeur, filets fins, étoile du numéro principal, bouton rond par e-mail.
  **Linear, menu Display** (CG-33) : sombre, interrupteurs, propriétés en puces pleines (affichée) ou nues (masquée).
  Linear dit avoir baissé l'intensité de la barre latérale, adouci les séparateurs, réduit les icônes et réchauffé les
  gris (https://linear.app/now/behind-the-latest-design-refresh.md), et travaillé densité et alignements
  (https://linear.app/now/how-we-redesigned-the-linear-ui).

## 5. Ce que TAQINOR devrait en retenir

1. En-tête court : nom, ville, pastille d'étape cliquable, responsable, prochaine action datée, puis Appeler et WhatsApp
   en boutons (un seul plein). CG-4, 7, 45, 46.
2. Deux zones : profil court à gauche, note et journal au centre, note saisissable sans changer d'onglet. CG-3, 5, 6, 44.
3. Une dizaine de champs « à la une » ; le reste replié, bascule « remplis / tous », blocs pompage et professionnel
   conditionnés au type, et recherche de champ. CG-8, 9, 10, 11.
4. Journal : notes humaines en avant, modifications automatiques repliées, note épinglable, changement d'étape affiché
   en deux pastilles. CG-13, 14, 46.
5. Liste par défaut triée par urgence de la prochaine action (retard, aujourd'hui, rien de prévu, futur), avec le même
   code couleur et icône partout. CG-36, 47. La cadence elle-même reste hors sujet.
6. Vues en onglets peu nombreux (Mes leads, Équipe, Froid, Archivés), défaut hors Froid et archivés ; filtre personnel
   non enregistré distinct du filtre partagé. CG-23, 25.
7. Aperçu latéral depuis la liste avec précédent/suivant ; page pleine sur demande. CG-19, 21.
8. Tableau de moins de 10 colonnes, nom et en-tête figés, édition dans la cellule pour étape, responsable, ville. CG-29,
   31, 32.
9. Clavier : « / » chercher, j/k parcourir, une touche pour la note ; aucune touche masquante (incident « a » déjà vécu
   chez TAQINOR). CG-18, 34.
10. Kanban : carte basse (nom, ville, prochaine action, responsable) et signal de fiche oubliée. CG-37, 46, 48.
11. Téléphone : une page qui défile, gros boutons Appeler/WhatsApp, dernière note visible, « + » flottant, et retour
    d'appel qui propose la note ; garder précédent/suivant. CG-39, 40, 43.

## 6. Ce qui n'a pas été lu

- Refusé ou introuvable : admin.salesforce.com (403) ; deux unités Trailhead, articles linear.app/docs/peek et
  Pipedrive « activity-icons » (404) ; help.folk.app/…/5007580 raccourcis (échec DNS dans WebFetch). Aucun contournement.
- Salesforce : aucune capture de produit vue (images du blog consultées = publicités ; script bloqué sur Trailhead) ;
  Path, Dynamic Forms et édition en liste non vérifiés sur une page officielle ; mobile non couvert.
- Zoho : aperçu rapide, édition en ligne, fiche Canvas non vérifiés. Odoo et Zoho mobile : non couverts.
- monday CRM, Streak, Affinity : rien de lu sur leur fiche. Copper : une page marketing seulement.
- Vitesse ressentie de la recherche, pagination contre défilement, réglage de densité : presque aucune source (seul
  « 100 per page » HubSpot vu en capture).
- Avis d'utilisateurs : rien de lu en direct. Des extraits de recherche rapportent des plaintes sur la nouvelle fiche
  HubSpot (contraste, filtrage plus long) issues de posts LinkedIn non ouverts : **non vérifié**, à creuser au round 2.
- La capture Pipedrive de la barre latérale était masquée (vidéo) : fiche Pipedrive non jugée sur la beauté.

**Zones à zoomer au round 2** : nombre de gestes réels (note, appel, changement d'étape) et plaintes d'utilisateurs ;
téléphone (Salesforce, Odoo, WhatsApp) ; écrans Salesforce et fiche Pipedrive ; densité et pagination.

## 7. Compte des constats par point

Un constat à double étiquette compte dans chaque point.
F : CG-1 à 8, 11, 12, 13, 15, 16, 17, 19, 20, 22, 23, 24, 28, 29, 30, 33, 35, 36, 38, 39, 41 = **28**.
U : CG-8, 9, 10, 13, 14, 16, 17, 18, 19, 21, 25, 26, 27, 29, 31, 32, 34, 36, 37, 39, 40, 41, 42, 43 = **24**.
B : CG-32, 37, 44, 45, 46, 47, 48 = **7** (10 écrans nommés).
