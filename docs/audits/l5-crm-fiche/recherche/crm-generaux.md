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

## Round 2 — 27/12/2026 (zoom)

**Cherché** : beauté (Attio, Twenty, Folk, Linear, Airtable), écrans Salesforce et Pipedrive, gestes pas à pas (HubSpot,
Pipedrive, Close, Attio), WhatsApp sur la fiche, listes longues, fiche suivante, contre-arguments.
**Compte** : 25 recherches (budget atteint), environ 40 pages avec contenu lues (WebFetch), 11 captures regardées dans le
navigateur. **Neuf** : CG-49 à CG-72. Les autres résultats confirment CG-3, 9, 17, 19, 21, 23, 29, 38.
**Part de thèmes nouveaux** (estimation à la main, pas une mesure) : environ **30 %** (F environ 20 %, U environ 25 %,
B environ 50 %). Au-dessus du seuil d'arrêt de 5 %.
**Lecture des sources** : « page lue » = WebFetch (reformulation d'un petit modèle) ; « capture » = image vue ;
« extrait » = résultat de recherche seul, qui ne fonde rien. Toutes les lectures datent du 27/12/2026.

### Beauté — écrans vus (les tailles et hauteurs sont estimées à l'œil, l'échelle des captures est inconnue)
- **CG-49 (B)** **Pipedrive, fiche affaire** (capture, https://kb-cms.pipedriveassets.com/deal%20detail%20view%20main.png).
  Environ 3 tailles (titre, corps, métadonnée), 2 graisses. 4 teintes : vert (étapes passées, « Won »), rouge (« Lost »),
  bleu (liens), gris. Barre d'étapes en chevrons pleine largeur avec **le nombre de jours dans chaque étape**. Gauche :
  sections repliables, libellés gris alignés à droite, valeurs à gauche, vide = « - ». Droite : onglets de saisie avec
  icônes, un champ unique « Click here to add… », puis « Focus » et « History » filtrable.
  Ambiance : clair, affirmé, commercial, guidé. **À éviter** : huit onglets sur deux rangées ; « Won » et « Lost » pleins
  et permanents à côté du nom ; lignes vides affichées.
- **CG-50 (B,F)** **Pipedrive, édition en liste** (capture,
  https://kb-cms.pipedriveassets.com/edit%20from%20list%20view.png) : contour bleu de la cellule, crayon avec infobulle
  « Edit », petite fenêtre avec Annuler / Enregistrer et corbeille ; total « 12 people » en haut à droite. L'état de focus
  est net. **À éviter** : deux clics et une fenêtre pour changer une valeur.
- **CG-51 (B)** **Salesforce Lightning, fiche affaire** (capture Trailhead,
  https://trailhead.salesforce.com/content/learn/modules/lex_customization/lex_customization_compact_layouts, image 1).
  Grand titre, bande de 3 champs clés (libellé gris au-dessus), chevrons d'étapes cochées, onglets Activity / Details /
  Chatter, aperçu au survol d'un compte lié. Bleu pour tous les liens, une couleur par type d'objet (icônes rondes).
  Environ 3 tailles. Détails en une colonne, filet sous chaque champ : environ une dizaine de champs par écran.
  Ambiance : administratif, bleu, arrondi, bavard. **À éviter** : haut, liens soulignés partout.
- **CG-52 (B)** **Salesforce, vue partagée** (capture 2017 dans un article de 2020, peut-être périmée,
  https://www.salesforceben.com/your-complete-guide-to-salesforce-split-view/) : liste étroite à deux lignes par élément
  à gauche, fiche à droite ; les champs vides de la bande d'en-tête restent comme des trous. **À éviter** : bandeau décoratif.
- **CG-53 (B)** **Twenty, liste « People »** (capture via la galerie tierce https://www.saasui.design/application/twenty).
  2 tailles, 2 graisses ; gris partout, un seul bouton bleu ; la couleur ne vient que des pastilles d'initiales et logos.
  Lignes d'environ 31 px (image de 1729 px), filets fins horizontaux et verticaux, en-têtes gris avec icône, e-mail et
  téléphone en puces à contour, **cellule vide laissée blanche**, ligne de calculs en pied, compteur à côté du nom de vue.
  Ambiance : calme, neutre, précis, tableur. **À éviter** : valeurs tronquées, puces partout.
- **CG-54 (B,F)** **Twenty, panneau latéral** (même galerie, fiche « Person ») : sections repliables (General, Work,
  Social, System) ; un champ vide montre son nom en gris pâle, cliquable ; boutons agrandir et fermer ; la liste reste
  visible à gauche.
- **CG-55 (B)** **Folk, fiche contact** (capture https://www.saasui.design/application/folk, date inconnue) : libellés en
  petites capitales avec icône, valeur dessous, « Add birthday / Add url » pour le vide, bouton « Visible fields » en bas,
  état vide illustré à droite. Ambiance : aéré, doux, noir et blanc, amical. **À éviter** : environ 80 px par champ.
- **CG-56 (B)** **Attio, réglages d'une vue kanban** (capture https://www.saasui.design/application/attio, date
  inconnue) : filtre et tri en boutons à contour avec compteur, menu blanc « Visible attributes » réordonnable, pastille
  de couleur par étape, fond blanc, filets discrets. Ambiance : net, léger, outillé, discret.
- **CG-57 (B)** Linear (pages lues, sans chiffres) : thème généré en LCH à partir de 3 variables au lieu de 98 ; gris plus
  chauds, barre latérale atténuée, moins d'icônes, séparateurs plus doux ; Inter Display pour les titres, Inter pour le
  reste. https://linear.app/now/how-we-redesigned-the-linear-ui ;
  https://linear.app/now/behind-the-latest-design-refresh
- **CG-58 (B,U)** Hauteurs de ligne publiées par IBM Carbon : 24, 32, **40 (défaut)**, 48, 64 px ; l'en-tête, la barre
  d'actions de masse et la pagination suivent la même hauteur.
  https://carbondesignsystem.com/components/data-table/usage/ (page lue). Airtable : 4 réglages (Short par défaut), sans
  pixels (https://support.airtable.com/docs/row-height). Un « environ 36 px » pour Attio vient d'un tiers (extrait).

### Gestes (comptés par moi sur la documentation, non chronométrés, fiche déjà ouverte)
- **CG-59 (U,F)** HubSpot, consigner un appel : icône « Log call », date/heure préremplies à vérifier, choisir le résultat
  (2 clics), bascule « Task follow up » facultative pour la relance, « Log activity » : **environ 4 clics** + texte. Note :
  icône, texte, « Save note » : **2 clics**. https://knowledge.hubspot.com/records/manually-log-activities-on-records
- **CG-60 (U)** Close, appel hors logiciel : flèche à côté de l'icône, « Log a Call », notes, contact, durée (le bouton
  final n'est pas décrit). Appel passé dans Close : une note d'appel s'ouvre seule, curseur dedans : **0 clic**.
  https://help.close.com/feature-guide/calling
- **CG-61 (U)** Attio : note = « New note » sous le nom (1 clic) ; aperçu depuis la liste puis onglet Notes ; changer
  d'étape = éventuellement « View all values », cliquer la valeur, choisir (2 à 3 clics, déduit : pas d'étapes propres à
  l'étape dans la page). https://attio.com/help/reference/managing-your-data/records/create-and-view-records
- **CG-62 (U)** Pipedrive : la zone de saisie (activité, note) est déjà ouverte à droite sur la fiche (capture CG-49) ;
  créer une activité depuis la navigation = « + Activity », type, titre, date, durée.
  https://support.pipedrive.com/en/article/activities. Le changement d'étape n'est décrit dans aucune page lue (**non
  vérifié**). Raccourcis : page 404.

### Fiche suivante, aperçu
- **CG-63 (U,F)** Attio affiche la position « 1 of 500 in Entire Pipeline » avec flèches précédent / suivant dans
  l'aperçu (précise CG-19). Airtable : même chose dans son panneau latéral, redimensionnable, largeur mémorisée par page.
  https://support.airtable.com/docs/airtable-interface-layout-record-detail

### WhatsApp sur la fiche (toutes les intégrations lues passent par un compte WhatsApp Business connecté)
- **CG-64 (F,U)** Pipedrive : onglet « WhatsApp » sur la fiche, fil en bulles, repère « Unread », **compte à rebours
  « Time left to reply: 2 hours 2 minutes »** (captures), puis bouton « Send template » après 24 h ; l'historique ne
  commence qu'à la connexion ; indicatif pays obligatoire ; fonction en bêta.
  https://support.pipedrive.com/en/article/whatsapp-integration (page lue + 2 captures)
- **CG-65 (F)** HubSpot : icône WhatsApp dans la colonne gauche ; message entrant rattaché par le numéro et journalisé ;
  deux contacts au même numéro = choix manuel ; compte personnel exclu (extrait) ; modèle obligatoire hors fenêtre de
  24 h. https://knowledge.hubspot.com/inbox/connect-whatsapp-to-the-conversations-inbox
- **CG-66 (F)** Zoho : module « Messages » à part (trois colonnes : conversations, fil avec réponses toutes prêtes, infos),
  repris en liste liée sur le lead.
  https://help.zoho.com/portal/en/kb/crm/connect-with-customers/business-messaging/articles/business-messaging-overview.
  respond.io : fil chronologique mêlant messages et commentaires internes, fiche à droite.
  https://respond.io/help/inbox/inbox-overview. Odoo : la réponse du client ouvre une fenêtre dans Discuss
  (https://www.odoo.com/documentation/19.0/applications/productivity/whatsapp.html) ; rendu sur le lead non trouvé.
  Kommo, Bitrix24 : extraits seulement, **non vérifié**.

### Listes longues et performance
- **CG-67 (U)** NN/g : le défilement infini convient mal pour retrouver un élément ou comparer ; au retour d'une fiche, il
  faut **rendre la position** dans la liste ; « Charger plus » est le compromis.
  https://www.nngroup.com/articles/infinite-scrolling-tips/ (page lue). Carbon : pagination en bas, avec nombre par page.
- **CG-68 (U)** Salesforce : au-delà de 2 000 enregistrements, une liste perd le saut à la fin ; le conseil est de scinder
  en vues plus étroites.
  https://trailhead.salesforce.com/trailblazer-community/feed/0D54S00000A8Oh6SAF (page lue, forum). Salesforce dit aussi
  que les pages à nombreux champs ou composants se chargent plus lentement
  (https://trailhead.salesforce.com/content/learn/modules/lightning-experience-performance-optimization/compare-lightning-experience-to-salesforce-classic).
- **CG-69 (U)** NN/g, états vides : dire l'état, ne pas afficher « aucun résultat » pendant le chargement, offrir l'action
  directe. https://www.nngroup.com/articles/empty-state-interface-design/

### Contre-arguments aux propositions du round 1
- **CG-70 (U)** **Panneau latéral** : fil HubSpot « vue plein écran des leads », 8 auteurs distincts d'avril à octobre 2026.
  Problème : impossible de travailler une fiche à long historique ou d'auditer dans un panneau étroit, surtout sur petit
  écran. Donc aperçu + page pleine toujours disponible.
  https://community.hubspot.com/t/full-screen-view-for-leads-and-audit-workflow-activity/148443.md (page lue ; solide)
- **CG-71 (U,F)** **Champs cachés** : aucune plainte contre le masquage des vides trouvée ; la demande va dans l'autre sens.
  Un fil HubSpot (juin 2025) décrit le problème « trop de champs vides visibles » et la limite de la carte conditionnelle
  (ingérable champ par champ) ; une réponse craint que des vues personnelles fassent diverger les méthodes (un auteur,
  anecdote). https://community.hubspot.com/t/managing-blank-property-fields/135160
- **CG-72 (U)** **Édition en ligne** : Cloudscape la réserve aux valeurs modifiées souvent ; validation au champ.
  https://cloudscape.design/patterns/resource-management/edit/inline-edit/ (page lue). Étude chiffrée sur les erreurs
  involontaires : aucune trouvée. **Palette de commandes** : la critique est la découvrabilité (extraits seulement, ne
  fonde rien) ; aucune étude NN/g trouvée.

### Ce que ce round ajoute aux propositions
- WhatsApp : sans compte Business connecté, ne pas promettre le fil dans la fiche ; bouton qui ouvre la discussion avec le
  numéro au format international + consignation en un geste (CG-64, 65). Déduction, pas un constat.
- Liste : position conservée au retour d'une fiche, total affiché, « charger plus » ou pages (CG-50, 67).
- Étape : barre d'étapes (noms tirés de `STAGES.py`) avec l'ancienneté dans l'étape (CG-49, 51).
- Beauté : lignes de 32 à 40 px, 2-3 tailles, gris + une couleur d'action + couleurs d'état ; vide = blanc en liste, nom
  du champ en gris sur la fiche (CG-53, 54, 58).

### Non lu au round 2
- Refusé : developer.salesforce.com (billet densité, 403), community.hubspot.com/t5 (idée panneau gauche, 403).
- Illisible : lightningdesignsystem.com (texte vide, capture grisée) : **aucune hauteur de ligne SLDS vérifiée**.
- Échec ou 404 : amocrm.com (DNS), raccourcis Pipedrive, quelques adresses devinées (HubSpot, Close, Attio).
- Non étudiés : Notion, Height, Superhuman ; aucune capture Linear ou Airtable nouvelle ; survol, focus et mouvement
  presque pas observables sur des images fixes (sauf CG-50) ; aucune source sur le mouvement.

### Compte du round 2 (un constat à double étiquette compte deux fois)
F : CG-50, 54, 59, 63, 64, 65, 66, 71 = **8**. U : CG-58, 59, 60, 61, 62, 63, 64, 67, 68, 69, 70, 71, 72 = **13**.
B : CG-49 à 58 = **10**. Chaque point sort au moins 3 constats neufs : la règle d'arrêt n'est pas atteinte.

## Round 3 — 27/12/2026 (zoom)

**Cherché** : Notion, Airtable, Height, Superhuman, Linear, Front, Missive, Intercom ; mouvement et micro-retours ;
création rapide et doublon ; changement d'étape ; contre-arguments (édition en ligne, palette, vues).
**Compte** (commun avec crm-solaire) : **32 recherches — budget de 30 dépassé de 2** ; environ 50 pages lues avec
contenu (WebFetch), 6 écrans regardés au navigateur (partie solaire). Toutes les lectures datent du 27/12/2026.
**Neuf** : CG-73 à CG-86. Confirment : CG-4, 6, 11, 14, 19, 22, 70, 72.
**Part de thèmes nouveaux** (comptage à la main : un thème = une question de conception ; neuf s'il n'est dans aucun
constat des rounds 1 et 2) : 9 sur 15, soit environ **60 %** (beaucoup viennent de sujets jamais cherchés avant).
La règle d'arrêt n'est pas atteinte.
**Lecture** : « page lue » = reformulation par WebFetch ; « extrait » = résultat de recherche seul, ne fonde rien.

### Ouverture, ligne, boîte partagée
- **CG-73 (F,U)** Notion : chaque vue choisit comment une ligne s'ouvre — panneau latéral (défaut des tableaux et
  listes), fenêtre centrée ou page pleine. Page lue : https://www.notion.com/help/views-filters-and-sorts
- **CG-74 (F,U,B)** Missive : l'état se lit sur la ligne (fond bleu non lu, orange rappel dû, trait coloré à gauche =
  partagé avec qui) ; un message reste dans la boîte d'équipe tant que personne ne le prend, puis passe chez lui. Page
  lue : https://missiveapp.com/docs/get-started/missive-interface. Contre-argument (jugement) : une couleur de fond par
  état entre en concurrence avec les couleurs de retard et d'étape.

### Mouvement et micro-retours
- **CG-75 (B,U)** Durées publiées : IBM Carbon 70 ms (bouton, interrupteur), 110 ms (fondu), 150 ms (petit dépliage),
  240 ms (panneau, toast), 400 ms (grand) ; mouvement « productif » discret pour les écrans de travail. Page lue :
  https://carbondesignsystem.com/elements/motion/overview/
- **CG-76 (B,U)** NN/g : environ 100 ms pour un retour simple, 200-300 ms pour un panneau, sortie plus courte que
  l'entrée, 500 ms « traîne » ; plus un geste est fréquent, plus l'animation est courte.
  https://www.nngroup.com/articles/animation-duration/
- **CG-77 (U,B)** WCAG 2.3.3 (niveau AAA, donc au-delà du AA visé) : le mouvement déclenché par un geste doit pouvoir
  être coupé, par exemple en respectant « réduire les animations ».
  https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html
- **CG-78 (U)** NN/g : réussite = message discret près de là où l'on regarde ; échec = message qui reste, à côté du
  champ fautif avec la correction ; pas de toast qui s'efface pour une erreur.
  https://www.nngroup.com/articles/indicators-validations-notifications/
- **CG-79 (U)** NN/g : préférer « annuler » à la demande de confirmation ; confirmer seulement l'irréversible, sinon on
  clique sans lire. https://www.nngroup.com/articles/confirmation-dialog/

### Création d'une fiche et doublons
- **CG-80 (F,U)** Le formulaire de création est court et réglable (HubSpot : champs et ordre choisis, obligatoires à
  partir d'une offre payante — https://knowledge.hubspot.com/object-settings/set-up-fields-seen-when-manually-creating-records) ;
  ServiceTitan n'exige qu'un nom unique et un téléphone OU un e-mail
  (https://help.servicetitan.com/v1/docs/manage-leads-in-crm). Pages lues.
- **CG-81 (F,U)** Trois modèles de doublon vus : avertir sans bloquer pendant la saisie (Reonic : bandeau si e-mail ou
  téléphone partagé, on peut quand même enregistrer — https://docs.reonic.com/docs/en/crm-contacts) ; signaler sur la
  fiche (Odoo, bouton « Similar Leads » sur e-mail et téléphone —
  https://www.odoo.com/documentation/19.0/applications/sales/crm/pipeline/merge_similar.html) ; détecter après coup
  (HubSpot, comparaison quotidienne — https://knowledge.hubspot.com/records/manage-duplicate-records). Zoho peut
  bloquer sur un champ unique (détail lu pour l'e-mail seulement). Aucune page lue ne décrit le collage d'un numéro.
- **CG-82 (F,U)** La fusion est irréversible chez Odoo, HubSpot et Pipedrive (« Merging is an irreversible action »,
  Odoo ; https://support.pipedrive.com/en/article/merge-duplicates). Conséquence : aperçu avant fusion.

### Changement d'étape
- **CG-83 (F,U)** Pipedrive (comble le « non vérifié » du round 2) : sur la fiche, clic sur l'étape courante sous la
  barre puis menu, sans confirmation décrite ; dans le pipeline, glisser la carte, avec zones Gagné / Perdu / Supprimer.
  https://support.pipedrive.com/en/article/how-can-i-move-a-deal-to-another-pipeline ;
  https://support.pipedrive.com/en/article/pipeline-view. « Perdu » demande un motif (libre ou liste), commentaire
  gardé en note : https://support.pipedrive.com/en/article/lost-reasons (caractère obligatoire non dit).
- **CG-84 (F)** HubSpot : règles de pipeline qui interdisent de sauter ou de reculer une étape ; la réouverture d'une
  fiche fermée reste permise ; les administrateurs peuvent passer outre.
  https://knowledge.hubspot.com/object-settings/set-up-pipeline-rules. Une étape peut demander des propriétés, et une
  propriété obligatoire bloque le mouvement.
  https://knowledge.hubspot.com/articles/kcs_article/deals/how-can-i-set-which-properties-display-when-moving-deals-between-deal-stages
  Contre-argument : champs obligatoires remplis de fictions (round 2 solaire, ligne 9 ; source faible).

### Contre-arguments restants
- **CG-85 (U)** **Vues enregistrées** : elles s'accumulent et se nettoient mal. Deux fils HubSpot, 7 et 8 auteurs
  (2020-2026), dont certains n'ajoutent qu'un soutien ; la suppression groupée est annoncée livrée en novembre 2026.
  https://community.hubspot.com/t/saved-views-manager/19079.md ;
  https://community.hubspot.com/t/managing-saved-views/120100.md. Pour deux commerciales : peu de vues fixes, et pouvoir
  en supprimer.
- **CG-86 (U)** **Palette de commandes** : un éditeur reconnaît qu'elle est elle-même mal découverte (une phrase, pas
  une étude ; https://binary.ninja/2024/02/15/command-palette.html). **Édition en ligne** : toujours aucune mesure des
  erreurs involontaires ; aucune étude trouvée.

### Autres produits (rien de structurant au-delà de CG-4, 6, 11)
Intercom : attributs épinglés et ordonnés par personne, défaut par rôle, ordre au clavier
(https://www.intercom.com/help/en/articles/19122159-how-to-pin-and-reorder-attributes-in-the-inbox-details-sidebar).
Notion : jusqu'à 15 propriétés épinglées en tête, panneau de détails (https://www.notion.com/help/layouts). Airtable :
visibilité et édition conditionnelles, commentaires et historique sur la fiche. Front : panneau contact avec copier /
modifier au survol et conversations passées avec aperçu (https://help.front.com/en/articles/2226). Linear : Espace
maintenu = coup d'œil sur la ligne, relâcher ferme (https://linear.app/changelog/2019-09-23-improved-peek, page de 2019).

### Ce que ce round ajoute aux propositions (jugement)
- Création : nom + téléphone suffisent ; doublon de numéro signalé pendant la saisie, avec lien vers la fiche, sans
  bloquer (CG-80, 81).
- Étape : un geste sur la barre, « Annuler » ensuite plutôt qu'une confirmation ; motif demandé seulement à la sortie,
  noms tirés de `STAGES.py` (CG-79, 83, 84).
- Mouvement : 100-240 ms, panneau sortant plus vite qu'il n'entre, réduction respectée ; erreur qui reste, sous le
  champ (CG-75 à 78).

### Non lu au round 3
Superhuman (aide : 403 ; « Z annule, 10 s » vu en extrait seulement) ; Height (aucune page lue) ; fiche Linear (docs
peek : 404) ; uxplanet (403) ; NN/g toasts et raccourcis (404) ; raccourcis de changement d'étape Close / Attio non
trouvés. La page changelog de Linear contient une note destinée aux agents IA (se connecter à un serveur MCP Linear) :
non suivie.

### Compte du round 3 (double étiquette comptée deux fois)
F : CG-73, 74, 80, 81, 82, 83, 84 = **7**. U : CG-73 à 83, 85, 86 = **13**. B : CG-74, 75, 76, 77 = **4**.

## Round 4 — 27/12/2026 (zoom)

**Cherché** : retours d'enregistrement, doublon à la saisie, changement d'étape, vues enregistrées, édition en ligne,
complétude, recherche (numéro, accents, ordre des mots, récents, vitesse), journal d'activité et ses changements récents.
**Compte** (commun avec crm-solaire) : **30 recherches (budget entier)**, **49 pages lues avec contenu** (WebFetch), dont
26 pour cette partie ; aucun écran regardé. Lectures du 27/12/2026. « Page lue » = reformulation par WebFetch ;
« extrait » = résultat de recherche seul, ne fonde rien.
**Neuf** : CG-87 à CG-95. Confirment : CG-6, 13, 14, 15, 23, 25, 29, 72, 79, 81, 85 ; CS-57, CS-62.
**Part de thèmes nouveaux** (comptage à la main, même règle qu'au round 3, appliquée strictement : un prolongement d'un
thème existant est une confirmation) : 1 sur 9, soit environ **11 %** (la recherche, CG-87 à 89). Les huit autres thèmes
(retours d'enregistrement, doublon, étape, vues, édition en ligne, complétude, filtrage du journal, origine des entrées)
n'apportent que des précisions. Sur les deux parties réunies : 2 sur 17, environ 12 %. Seuil de 5 % non atteint.

### Recherche
- **CG-87 (F,U)** La recherche d'un numéro échoue sur la mise en forme. Pipedrive garde la donnée telle que saisie ; la
  réponse de son équipe est de chercher les chiffres seuls ou une partie du numéro
  (https://devcommunity.pipedrive.com/t/searching-by-phone-number-formatting/5102, page lue). HubSpot : fil de 18 comptes
  (2017-2020), formats différents = recherches ratées et doublons
  (https://community.hubspot.com/t/automatic-phone-number-formatting/3640.md, page lue, première page seulement) ; son
  aide dit que la recherche compare des mots entiers et ne lit que les 10 premiers chiffres
  (https://knowledge.hubspot.com/records/search-your-crm). Déduction : comparer des chiffres normalisés (0…, +212…, fin du
  numéro), pas la chaîne saisie.
- **CG-88 (U)** Règles annoncées, produit par produit : Odoo = « contient »
  (https://www.odoo.com/documentation/19.0/applications/essentials/search.html) ; Close = « les mots commencent par » ou
  « contient la phrase » dans l'ordre (https://help.close.com/docs/searching-guide-single-queries) ; HubSpot = mots
  entiers. **Accents et vitesse : aucune des pages lues (HubSpot, Close, Odoo, Pipedrive) n'en dit rien.**
- **CG-89 (F,U)** Pipedrive : avant toute frappe, la boîte montre les derniers mots cherchés et les fiches vues, créées ou
  modifiées récemment ; téléphone cherchable
  (https://support.pipedrive.com/en/article/search-finding-what-you-need.md, page lue).

### Édition en ligne et enregistrement
- **CG-90 (U)** Trois systèmes de design donnent des règles. Atlassian : Entrée enregistre, Échap annule, boutons visibles ;
  l'enregistrement en quittant le champ n'est pas évident, garder ouvert les longs textes ; jamais dans un formulaire
  (https://atlassian.design/components/inline-edit/usage). PatternFly : en table seulement si les lignes sont
  indépendantes ; fenêtre à part si éditer est le but de l'écran
  (https://www.patternfly.org/components/inline-edit/design-guidelines). GitHub Primer : enregistrement explicite pour
  texte, cases, radios et listes natives ; automatique pour interrupteurs et listes à choix unique non natives ; en cas
  d'échec, garder la saisie (https://primer.style/ui-patterns/saving). Pages lues ; ce sont des règles, pas des mesures.
- **CG-91 (U)** SmartSuite a ajouté (26/03/2026) un réglage par vue qui **coupe** l'édition dans la cellule contre les
  changements accidentels (https://www.smartsuite.com/whats-new/grid-view-disable-inline-edit-toggle, page lue). Aucun
  produit ayant retiré la fonction n'a été trouvé, aucune étude chiffrée non plus (requêtes : « we removed inline editing »
  et « Baymard OR NN/g inline editing usability testing »). La page SAP Fiori a refusé (403).

### Vues enregistrées : comment la prolifération est contenue
- **CG-92 (F,U)** GitLab : en offre gratuite, 5 vues enregistrées à la fois, chacun choisit sa liste, « retirer de ma
  liste » ne supprime pas (https://docs.gitlab.com/user/work_items/saved_views/). Close (24/02/2025) : épingler ou
  détacher de la barre, page de toutes les vues triable par **dernière utilisation**, suppression groupée ; raison donnée :
  barre latérale encombrée (https://close.com/changelog/new-saved-views-page). HubSpot : 5 onglets, le 6e en ferme un
  (https://knowledge.hubspot.com/records/create-and-manage-saved-views). Pipedrive : un filtre privé est invisible même à
  l'admin, favoris ; un lien vers un filtre supprimé ouvre la vue par défaut en le disant
  (https://support.pipedrive.com/en/article/filtering) ; en février 2026, filtres épinglés affichables par utilisateur avec
  un défaut réglé par l'admin (https://www.pipedrive.com/en/product-updates). Linear : chaque vue a un propriétaire
  (https://linear.app/docs/custom-views). Pages lues.

### Journal d'activité, doublon, complétude
- **CG-93 (F)** Changements récents. Attio (29/06/2026) met les tâches (en retard, à venir, faites) dans le journal ;
  filtre par type mémorisé par objet (https://attio.com/changelog/2026/new-activity-timeline). HubSpot : filtre mémorisé
  par utilisateur, « Tout replier / Tout déplier »
  (https://knowledge.hubspot.com/records/filter-activities-on-a-record-timeline). Zoho (déployé 21/01/2025) : note
  attachée à une entrée du journal et filtre par source de changement ; raisons : notes coupées de leur contexte et
  longues listes de modifications illisibles
  (https://help.zoho.com/portal/en/community/topic/zoho-crms-revamped-timeline-view-will-extend-to-3-years-and-support-notes-filters-and-email-statuses).
  Pipedrive (août 2026) marque les activités créées par une automatisation
  (https://www.pipedrive.com/en/product-updates). ServiceTitan : note épinglée en tête
  (https://help.servicetitan.com/docs/use-the-follow-up-screen-to-find-and-view-captured-leads-1).
- **CG-94 (F,U)** Doublon pendant la saisie, variante : avertissement sous le champ avec la fiche existante et « Ouvrir » ;
  le bouton devient « Enregistrer sur la fiche existante » ; le téléphone prime sur l'e-mail
  (https://www.tablelistpro.com/changelog/crm-duplicate-phone-email-check, 26/08/2026 ; produit de réservation, pas un
  CRM). Le panneau en direct de Salesmate n'a été vu qu'en extrait (page : 403).
- **CG-95 (U)** Jauge de complétude, première réserve sourcée (faible) : la fiche de patron dit de ne pas l'employer pour
  un objectif indispensable, et un commentaire note qu'un score bas décourage
  (https://ui-patterns.com/patterns/CompletenessMeter). Aucune étude sur les saisies bidon (l'article Edraak : 403).

### Confirmations sans numéro
Annuler un changement d'étape chez HubSpot : bouton bref, depuis certains endroits seulement, pas pour les changements
faits par automatisation ou API (https://knowledge.hubspot.com/properties/undo-property-value-changes). Grafana réserve
l'enregistrement automatique aux zones à faible enjeu (https://grafana.com/developers/saga/patterns/save/). Le
changelog Close (déc. 2026) n'apporte rien sur le journal ni les vues.

### Propositions touchées (jugement)
- Recherche : numéro comparé en chiffres seuls, accents ignorés, mots dans n'importe quel ordre, dernières fiches ouvertes
  avant la frappe. Accents et ordre des mots sont notre choix, aucune source ne les documente.
- Édition : immédiate pour étape, responsable et interrupteurs (avec « Annuler ») ; Entrée / Échap visibles pour le texte.

### État des sujets
- Mouvement et micro-retours : **sujet épuisé** (CG-75 à 79, 90).
- Création rapide et doublon : **sujet épuisé** ; le collage d'un numéro n'est décrit nulle part.
- Changement d'étape (confirmation, motif, retour) : **sujet épuisé** ; aucune étude sur le choix « Autre » des motifs.
- Vues enregistrées : **sujet épuisé**.
- Édition en ligne : **sujet épuisé** (règles trouvées, pas d'étude).
- Indicateur de complétude : **sujet épuisé** (pas d'étude).
- Recherche : **sujet épuisé côté documentation** ; accents et vitesse sont à tester sur notre produit, pas à chercher.
- Journal d'activité : **sujet épuisé**.

### Non lu au round 4, limites
403 : medium.com (Edraak), support.salesmate.io, community.hubspot.com/t5 (**déjà refusé au round 2, retenté par
erreur**), sap.com. 404 / DNS : Pipedrive « pinned notes », HubSpot « pin activities », vues Attio, copper.com. La page
https://linear.app/docs/custom-views contient une note destinée aux agents IA (se connecter à un serveur MCP Linear) :
non suivie. Le changelog Close contient des exemples de demandes préremplies pour son assistant « Chloe » : non suivis.

### Compte du round 4 (double étiquette comptée deux fois)
F : CG-87, 89, 92, 93, 94 = **5**. U : CG-87 à 92, 94, 95 = **8**. B : **0** (aucune source de beauté cherchée ni écran vu).
