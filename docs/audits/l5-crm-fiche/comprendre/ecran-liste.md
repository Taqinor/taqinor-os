# Lane « ecran-liste » — la liste des leads telle qu'elle est

Base : worktree `loving-mclaren-fe7288`, lecture seule du produit. Chemins relatifs à `frontend/src/` sauf mention.

Niveaux de preuve : **[exécuté]** script lancé sur le code réel ; **[lu]** lu dans le code, non exécuté ; **[non vérifié]**. Aucun écran réel n'a été regardé et aucun test du dépôt n'a été lancé. Le worktree n'a pas de `node_modules` : les scripts utilisent ceux du checkout principal (`@dnd-kit/core` 6.3.1, même version que `frontend/package-lock.json`). Scripts : `C:\Users\kasri\AppData\Local\Temp\claude\s\890549829445\scratchpad\liste\` (`run.mjs`, `dnd2.cjs`, `conv.mjs`).

## 0. Constats, du plus grave au moins grave

### C1. Kanban et Prévision : le capteur clavier confisque Entrée et Espace de toute la carte **[exécuté, en banc isolé]**

`pages/crm/leads/views/KanbanView.jsx` (composant `DraggableCard`) pose `{...listeners} {...attributes}` sur le `div[data-lead-id]` qui entoure `LeadCard`, sans `setActivatorNodeRef`. `ForecastView.jsx::DraggableCard` fait pareil. Dans `@dnd-kit/core` (`KeyboardSensor.activators`), sans nœud activateur, tout `keydown` Entrée/Espace venant d'un descendant, portails React compris, reçoit `preventDefault()` et démarre un glisser.

Preuve (`node dnd2.cjs`, même structure avec le vrai `Popover` Radix) :

```
cb Space        defaultPrevented= true dragDemarre= true
tel Enter       defaultPrevented= true dragDemarre= true
btn Enter       defaultPrevented= true dragDemarre= true
txt Space       defaultPrevented= true dragDemarre= true
portaltxt Space defaultPrevented= true dragDemarre= true
```

Conséquences attendues, à confirmer à l'écran (souris et clavier physique) :
- « Marquer perdu » depuis une carte : `PerduPopover` est rendu dans l'arbre de la carte (`LeadCard.jsx`, `<PerduPopover … idPrefix="kb-motifs">`), son champ motif ne recevrait pas d'espace.
- Au clavier : la case à cocher, les liens tel/WhatsApp et le bouton Devis auto de la carte ne s'activent pas ; Entrée sur la carte lance un glisser au lieu d'ouvrir la fiche (`<article onClick>` n'a pas de `onKeyDown`).
- Le menu ••• reste utilisable (son déclencheur Radix pose déjà `preventDefault`) **[lu, non exécuté]**.

### C2. Un rafraîchissement tronque la liste à 50 **[exécuté]**

`features/crm/store/crmSlice.js`, réducteur `leadsChunkReceived` : la première page **remplace** `state.leads`. `fetchLeads.rejected` ne restaure rien.

```
liste chargee: 100
rafraichissement, apres page 1: 50
page 2 en echec: 50 leadsError= true
```

La règle « une liste ne se vide jamais sur un rafraîchissement en échec » n'est donc tenue que si la **première** page échoue. Si une page suivante échoue, il reste 50 leads (ou un multiple) et le bandeau « Liste pas à jour ». Même en succès, chaque rafraîchissement fait passer compteurs, `PipelineTotal`, colonnes et sélection visible par les seuls 50 premiers. `crmSliceEditionPendantFetch.test.js` utilise `leadsChunkReceived` mais n'a pas de cas « page 2 en échec après une liste complète » (grep `rejected|page 2|tronqu`).

### C3. Graphique « Taux de conversion par étape » : les leads Froid comptent comme ayant atteint Signé **[exécuté]**

`views/ChartsView.jsx::conversionData` cumule à rebours l'ordre de `PIPELINE_STAGES`, où `COLD` vient **après** `SIGNED`. Jeu de 10 leads (5 NEW, 3 SIGNED, 2 COLD) : `SIGNED 50 %` alors que 30 % sont signés ; `COLD 20 %`. Le titre dit « Part des leads ayant atteint chaque étape ». Les perdus sont aussi comptés dans le cumul **[lu]** (filtrés par défaut par `perdus: 'sans'`).

### C4. Vue Liste « Par étape » : « Tout sélectionner » coche des lignes non affichées **[lu]**

`views/ListView.jsx` : `rendus = sorted.slice(0, limiteRendu)` et `visibleIds = rendus.map(...)`, alors que le mode groupé affiche `filter(stage).slice(0, limiteRendu)` par groupe et cache les groupes repliés (`!collapsedGroups.has(g.key) && g.leads.map(renderRow)`). Des leads d'un groupe replié sont cochés, et une action en masse (archiver, perdu, supprimer) les touche. Au-delà de 200 leads, des lignes affichées ne sont pas cochées. Le commentaire dit l'inverse (« on ne coche jamais ce qui n'est pas à l'écran »).

### C5. Recherche : « Prénom Nom » ne trouve rien, les accents comptent **[exécuté]**

`features/crm/stages.js::filterLeads` compare chaque champ séparément, en `toLowerCase()`.

```
"Testnom" -> 1        "Testnom Testprenom" -> 0    "Testprenom Testnom" -> 0
"kenitra" -> 0        "kénitra" -> 1
"0600000001" -> 1     "06000" -> 0   (téléphone stocké au format +212…)
```

La liste affiche pourtant « prénom nom » (`ListView.jsx::nomLead`) et la carte « nom prénom » (`LeadCard.jsx::nomComplet`).

### C6. « Un geste ne relit jamais toute la liste » n'est pas tenu **[lu]**

`LeadsPage.jsx` appelle `refetch()` (tous les leads, toutes les pages) après : planification d'une relance sur un lead (`onLogged`), fermeture de `SigneDialog` **même sur Annuler** (`onClose`), acceptation et refus (`onAccepted`, `onFailed`), création express d'un seul lead (`onSaved`), toute action de masse sauf WhatsApp (et son annulation), fusion de doublons, import, `onSaved` de la fiche sans `id`. `ListView.jsx` appelle `onRefetch` après suppression d'un lead **et** après son annulation. Combiné à C2, chacun de ces gestes replie temporairement la liste à 50.

### C7. Échap en plein écran n'est pas gardé **[lu]**

`LeadsPage.jsx`, effet `boardFullscreen` : l'écouteur `window` ne teste ni `defaultPrevented` ni un dialogue ouvert. Fermer par Échap la fiche, un dialogue ou un menu sort aussi du plein écran, et l'état est écrit en `localStorage`. L'écouteur voisin (vider la sélection) est gardé, lui : les deux règles d'Échap divergent.

### C8. La vue Liste revient à 200 lignes à chaque modification **[lu]**

`ListView.jsx` : `useEffect(() => setLimiteRendu(200), [sort, tri, listGroup, leads])`. Toute édition en ligne change l'identité de `leads` ; les lignes au-delà de 200 disparaissent sous le curseur.

### C9. Canal en masse : liste figée **[lu]**

`BulkActionBar.jsx` propose `CANAL_LABELS` (constante), alors que `useCanaux.js` se dit source unique et sert les canaux ajoutés en Paramètres (utilisé par `FilterBar`, `LeadExpressModal`, `ChartsView`, `LeadsPage`).

## (a) Inventaire (lignes hors tests), les 10 plus gros d'abord

| Lignes | Fichier | Rôle |
|---|---|---|
| 1392 | `pages/crm/leads/LeadsPage.jsx` | Page : chargement, filtres, URL, vues enregistrées, gestes, dialogues, en-tête, fiche en surimpression |
| 1156 | `pages/crm/leads/views/ListView.jsx` | Vue tableau : colonnes, tri, groupes, édition en ligne, actions de ligne |
| 843 | `.../views/LeadCard.jsx` | Carte kanban/prévision : signaux, prochaine action, gestes |
| 842 | `.../LeadDevisPanel.jsx` | Panneau devis de la **fiche** |
| 562 | `.../views/KanbanView.jsx` | Board par étape, glisser-déposer, repli de colonnes |
| 464 | `.../SigneDialog.jsx` | Passage en Signé (liste, page fiche, fiche) |
| 423 | `.../views/ForecastView.jsx` | Board par mois de clôture prévue |
| 385 | `features/crm/stages.js` | Étapes, libellés, filtres, tris, recherche, groupes |
| 374 | `.../CrmInsightsPanel.jsx` | Analyses (ChartsView, CrmCockpit, Dashboard) |
| 358 | `.../FilterBar.jsx` | Recherche + popover Filtres |
| 334 | `.../LeadExpressModal.jsx` | Création express (aussi via `QuickCreateModalHost`) |
| 333 | `.../AppointmentBooker.jsx` | RDV, importé par `SectionVisite` (fiche) |
| 325 | `.../BulkActionBar.jsx` | Actions en masse |
| 321 | `features/crm/store/crmSlice.js` | Store des leads |
| 281 | `.../views/ChartsView.jsx` | Graphiques |
| 223 | `.../DoublonsPanel.jsx` | Détection et fusion |
| 194 | `.../views/CalendarView.jsx` | Calendrier relances et visites |
| 162 | `.../views/CarteView.jsx` | Carte GPS |
| 155 | `.../LeadDetailPage.jsx` | Route `/crm/leads/:id` |
| 151 | `.../PerduPopover.jsx` | Motif de perte (carte et liste) |
| 140 / 124 / 16 / 3 | `PlanActiviteDialog`, `ConvertirClientDialog`, `ModaleLead`, `nomLeadModale` | Dialogues de la **fiche** |
| 127 | `LeadInsightsDialog.jsx` | « Parcours » depuis la liste |
| 96 / 89 / 56 / 32 / 19 / 19 | `LeadViewPicker`, `QuickFilterChips`, `ViewSwitcher`, `PipelineTotal`, `FacetteFiltre`, `ArchivedSearchHint` | En-tête et filtres |
| 85 / 58 / 51 / 49 / 28 | `PlaybookChecklistPanel`, `signeOptions`, `AlertesDevisAuto`, `SalleVenteAnalyticsBadge`, `gesteHorsPanneau` | Fiche, SigneDialog ou générateur de devis |
| 68 / 36 / 36 / 32 / 21 | `urlFilters`, `useDeepLinkedLead`, `leadFacets`, `useProbabilitesEtape`, `signeIntercept` | Utilitaires |
| 29 / 9 | `views/EtatVideVueLeads`, `views/BoutonChargerPlus` | États vides, pagination visuelle |
| 96 / 76 / 52 / 45 | `features/crm/workspace/leadPrefetch.js`, `features/crm/bulk.js`, `features/crm/useCanaux.js`, `features/crm/workspace/rotting.js` | Préchargement J/K (**fiche** seulement), sélection et bilan, canaux, ancienneté |

Bibliothèques partagées : `features/kanban/{kanbanA11y,collapsedColumns,usePanScroll}` (Kanban, Prévision). `features/queue` n'est **pas** consommé par la liste (grep sur `pages/crm/leads` : aucun import).

## (b) Vues, colonnes, filtres, gestes

**Routes** (`features/crm/module.config.jsx`) : `/crm/leads` → `LeadsPage` (garde `LECTURE_CRM`) ; `/crm/leads/:id` → `LeadDetailPage`. **`/crm` n'est pas la liste des leads : c'est `ClientList`** (nav « Clients »). Le périmètre « `/crm` » du brief est à corriger.

**Vues** (`urlFilters.js::VALID_VIEWS`) : kanban (défaut, import statique), liste, calendrier, graphique, carte, prévision (lazy).

**Colonnes du tableau, dans l'ordre** (`ListView.jsx::LIST_COLUMNS`) : case, Lead, Stade, score, téléphone, ville, facture, canal, Responsable, priorité, relance, Prochaine activité, tags, actions. Colonnes au choix (`useColumnPrefs('leads.columns')`), mode Plat / Par étape en `localStorage`.

**Tri** : par en-tête sur lead, stade, score, téléphone, ville, canal, responsable, priorité, relance (non triables : facture, prochaine activité, tags, actions). Non persisté, absent de l'URL. Sinon tri global `tri` : récent (défaut), ancien, priorité, score.

**Recherche** : champ « Rechercher nom, téléphone, email… », entièrement côté client, délai 250 ms + `useDeferredValue`. Champs : nom, prénom, société, email, téléphone, WhatsApp (9 derniers chiffres), ville, références `TQ-`. Voir C5.

**Filtres** (`stages.js::EMPTY_FILTERS`) : canal, responsable, priorité, tag, étape, marché, relance, perdus (défaut `sans`, masque aussi les « ne plus contacter »), archivés (**seul filtre serveur**), préférence de contact, mes leads, chauds, touche, tentatives. Puces rapides : Mes leads, Rappels, Dû aujourd'hui, En retard, Chauds, Touche due, ≥ 7 tentatives. Aussi `?owner=<id>` et `?equipe=`.

**Persistance** : URL (prioritaire, réécrite avec `replace`, 300 ms) > `sessionStorage` (`taqinor.leads.filters`, `taqinor.leads.view`) > défauts. Plein écran en `localStorage`. « Mes leads » activé par défaut au premier chargement pour le palier `normal`. Des commentaires parlent de `localStorage` pour les filtres : périmés.

**Vues enregistrées** : oui, côté compte (`hooks/useAccountViews.js` → `crm.SavedView`) ; rang 1 = vue de connexion ; appliquer, monter, descendre, supprimer, copier le lien (`LeadViewPicker.jsx`). Un échec de lecture ou d'écriture n'affiche rien dans le hook (`.catch` → `loaded`, `return false`).

**Pagination** : aucune côté utilisateur. Tout est chargé (pages de 50, 3 en parallèle), puis rendu borné : liste 200 + « Charger plus », kanban 40 par colonne (tout au doigt), prévision 40.

**Sélection et masse** (liste et kanban ; « tout » en liste, voir C4) : Responsable, Étape (jamais en arrière, raison exigée vers Froid), Archiver, Exporter Excel ; menu Plus : Canal, Priorité, Tag (ajout/retrait), Relance (définir/effacer), Planifier activité, Perdu/Annuler, WhatsApp en masse (liens, aucun envoi), Restaurer, Supprimer (admin, nombre à retaper). Droits `crm_reassign`, `crm_modifier`, `crm_export`. « + Nouveau lead », Express, Importer et Doublons ne sont gardés par aucun de ces droits dans `LeadsPage` (garde serveur **[non vérifié]**).

**Édition en ligne** (liste, désactivée sans `crm_modifier`) : stade, facture d'hiver, priorité, date de relance, tags, responsable. Annulation pour stade, priorité, tags, relance ; jamais pour la facture. Le changement de responsable a une annulation en kanban, pas en liste.

**Un clic sur une ligne ou une carte** : ouvrir la fiche, appeler, WhatsApp (masqué si « ne plus contacter »), marquer perdu, Devis auto, parcours, archiver/restaurer, supprimer (admin, corbeille 30 min), planifier une relance (carte), changer d'étape (glisser ou sélecteur en liste). La colonne téléphone fabrique son propre `href="tel:${lead.telephone}"` à côté de l'icône de la cellule Lead qui passe par `telHref`.

**Création rapide** : « + Nouveau lead » ouvre `LeadWorkspace` (`lead=null`, aussi `?new=1`, raccourci `c l`) ; « Express » ouvre `LeadExpressModal` : nom requis, société, téléphone (avertissement doublon dès 8 chiffres, non bloquant), e-mail, canal (dernier mémorisé), scan de carte ; `crmApi.createLead` puis relecture complète.

## Données et qui les écrit

| Donnée / geste | Lecture | Écriture depuis la liste |
|---|---|---|
| Leads (avec `devis[]`, `score`, `sla`, `prochaine_touche_at`…) | `crmSlice::fetchLeads` | `updateLead` (PATCH), `crmApi.bulkLeads`, `archiveLead`/`restoreLead`, `deleteLead`, `crmApi.createLead`, `crmApi.mergeLeads` |
| Étape Signé | — | `SigneDialog` → `ventesApi.accepterDevis` (le serveur avance le lead) |
| Montants | `stages.js::latestDevisTotal` = `total_ttc` de `lead.devis[0]`, trié serveur (`crm/lead_devis_payload.py::lignes_devis_du_lead`) | aucune |
| Probabilités d'étape | `useProbabilitesEtape` (API reporting) | aucune |
| Canaux, responsables, motifs, modèles, doublons, SLA | `useCanaux`, `getAssignableUsers`, `getMotifsPerte`, `getMessageTemplates`, `getDoublons`, `getSlaBreach` | Paramètres |
| Vues enregistrées | `listSavedViews` | create / delete / reorder |

À trancher : `latestDevisTotal` prend le devis le plus récent quel que soit son statut (refusé, remplacé) et lit `total_ttc`, alors que `SigneDialog` lit `total_affiche ?? total_ttc`. L'écart avec le total montré au client sur un devis à deux options est **[non vérifié]**. Ces montants sont internes (pipeline).

## (c) Chargement et rafraîchissement

`LeadsPage` → `fetchLeads(archivedParam)` au montage et au changement du filtre archivés (annulation au démontage). `utils/fetchAllPages` : première page poussée tout de suite, 8 requêtes en vol au plus, 2 reprises sur 429/503, toute autre erreur rejette l'ensemble. `dedupeInFlight` évite le double GET. Les éditions et créations faites pendant une lecture sont préservées (`surLesLocaux`, `avecLesCreesLocaux`). Une édition unitaire remplace un seul lead (`fusionnerLead`) sans relecture. Règles maison : voir C2 et C6. Autre effet **[lu]** : si la bascule vers « Archivés seuls » échoue, l'ancienne liste des actifs reste sous ce filtre, avec le seul bandeau.

## (d) Clavier, états, téléphone

- Raccourcis : `g l` (aller aux leads), `c l` (créer), Échap (sélection ; plein écran, C7), Entrée/Espace sur une ligne du tableau (`ListView::onRowKeyDown`, ignore les contrôles internes), glisser au clavier en kanban et prévision (C1, masquant). Aucun raccourci destructif à une touche trouvé dans ce périmètre ; les raccourcis de la fiche (J/K…) relèvent de l'autre lane.
- Chargement : rien avant 300 ms, roue jusqu'à 500 ms, puis squelette (`LeadsViewSkeleton`). Erreur sans données : `RefusDeDroit` (403) ou `StateBlock` + Réessayer. Erreur avec données : bandeau `leads-pas-a-jour`.
- Vide : deux paliers en kanban et graphiques (`EtatVideVueLeads`) ; liste, carte et prévision n'ont qu'un message « aucun lead ne correspond à ces filtres », même sans aucun lead. La prévision dit « Aucun lead » quand tous sont signés ou perdus.
- `?lead=<id>` invalide : rien ne s'ouvre, sans message (`useDeepLinkedLead` avale l'erreur).
- Téléphone : titre-sélecteur, recherche, Filtres, menu ⋯, bouton flottant « + Nouveau lead », puces dans le panneau, mode « Réorganiser par glisser » (non persisté) ; en liste un menu ⋯ par ligne et la relance d'après-appel. Prévision glisse au doigt par appui long sans ce mode.

## (e) Logique métier dans les composants

- `LeadCard` : `signalFor` (priorité des alertes), `prochaineAction` par étape, montant (devis sinon `montant_estime` préfixé « est. »), minutes SLA, `isEnRetard`.
- `ListView` : `enRetard`, règles d'activation Devis auto, champs annulables, gardes d'étape.
- `KanbanView::handleDragEnd` : recul avec confirmation, sortie de Signé, raison de Froid.
- `ForecastView` : déposer dans un mois écrit `date_cloture_prevue = AAAA-MM-01` (le jour saisi est perdu).
- `ChartsView` : conversion (C3). `SigneDialog::preselectDevis`/`selectableDevis`. `LeadsPage` : annulation d'étape, « Mes leads » par palier.
- `features/crm/stages.js::isStageMoveAllowed` se déclare miroir de `apps/crm/services.py::_bulk_stage_allowed` (parité **[non vérifié]** ici).

## (f) Géants, doublons, code mort

**Géants** : `LeadsPage`, `ListView` (un seul composant de ligne porte 13 colonnes et toutes les actions), `LeadCard`.

**Doublons**
- « Relance en retard » ×4 : `stages.js::filterLeads`, `ListView` (`enRetard`, n'exclut pas les perdus), `LeadCard::isEnRetard`, `CalendarView::isRelanceEnRetard`. Date locale du navigateur, alors que `LeadCard` a aussi `estAujourdhuiCasa` (fuseau Casablanca).
- Nom d'un lead ×5 avec deux ordres : `ListView::nomLead`, `LeadCard::nomComplet`, `CalendarView::leadName`, libellé de `CarteView`, `nomLeadModale.js`.
- Canaux : constante contre `useCanaux` (C9).
- Aujourd'hui local ×2+ : `stages.js::todayLocalISO`, `SigneDialog::todayLocalStr`.

**Mort**
- `LeadCard` prop `onArchive` : `grep -rn "onArchive" pages/crm/leads` → définition et usage dans `LeadCard`, et le `onArchive` propre à `ListView` ; ni `KanbanView` ni `ForecastView` ne la passent. L'item « Archiver » de la carte n'apparaît jamais.
- Commentaires « StageMover » (`KanbanView.jsx`, `signeIntercept.js`, `stages.js`, `ForecastView.jsx`, `LeadsPage.jsx`) : le composant a été supprimé (`grep -rn StageMover` : commentaires seulement).
- Aucun fichier sans importeur dans `pages/crm/leads` (boucle `git grep` par nom de module sur `src`, hors tests : aucune sortie).

**Mal placé** : `pages/crm/leads/` contient des composants de la fiche (`LeadDevisPanel`, `AppointmentBooker`, `PlaybookChecklistPanel`, `SalleVenteAnalyticsBadge`, `PlanActiviteDialog`, `ConvertirClientDialog`, `gesteHorsPanneau`), un composant partagé avec le générateur (`AlertesDevisAuto`) et un panneau du tableau de bord (`CrmInsightsPanel`).

## Risques pour une restructuration à comportement figé

- **47 des 75 fichiers de tests** de `pages/crm/leads` (+`views`) lisent le code source (`grep -l readFileSync`) : déplacer ou découper `LeadsPage`, `ListView`, `LeadCard`, `KanbanView` casse des assertions de texte sans changement de comportement.
- D'autres tests hors dossier visent ces chemins : suites `features/crm/workspace/*`, `features/uxviews/quickcreate/*`, `lib/mutateWithUndo.adoption.test.mjs`, `hooks/usePasteCleanWiring.test.mjs`, `hooks/useDuplicateCheckWiring.test.mjs`, `ui/DictationSurfaces.ez15.test.mjs`, `api/ventesApi.pdfTimeout.test.mjs`.
- Couplages cachés : clé `sessionStorage` `taqinor.leadform.pendingFocus` (`LeadCard::requestFocusSection` → `features/crm/workspace/SectionsPane.jsx`) ; sentinelle `SIGNE_INTERCEPT` ; `router/prefetchMap.js` importe `LeadsPage` par chemin ; `test/panneauDevis.jsx` importe `LeadDevisPanel`.
- Gardes : `check_forme_code` (mur de fichier 2000 lignes, aucun fichier ici ne le dépasse ; le mur de fonction ne juge que Python), `check_test_placement` (nom de test sans identifiant de tâche : beaucoup de noms existants en portent, les tests neufs ne le doivent pas). Import-linter et empreinte CODEMAP : côté backend, non concernés par un découpage frontend **[non vérifié]** pour l'empreinte.

## (g) Tests et hooks DOM

**Unitaires** : 75 fichiers dans `pages/crm/leads` (+`views`), plus `features/crm/{bulk,stages,stagesTagColor}.test.mjs`, `module.config.test.jsx`, `store/crmSliceEditionPendantFetch.test.js`, `workspace/{leadPrefetch,rotting}.test.mjs`, `features/kanban/*.test.mjs`.

**e2e** (`frontend/e2e`) : `leads.spec.js` (7), `leads-board.spec.js` (1), `leads-density.spec.js` (6), `lead-pro-capture.spec.js` (5), `ux-saved-views.spec.js`, `ux-bulk-edit-undo.spec.js`, `doublons.spec.js` (1 chacun), `datatable-breakpoint.spec.js` (2) ; `helpers.js::gotoLeads`, `setLeadsView` ; `mobile`, `tablet`, `rtl-layout`, `visual`, `zoom`, `parcours-budget` passent par `/crm/leads`.

**Hooks contractuels** : rôle `radio` « Vue kanban » / « Vue liste » ; `.kb-board` (« Board du pipeline »), `section.kb-col` (« Étape X — N lead(s) »), `[data-lead-id]`, `article.kb-card`, `.kb-card-name`, `.kb-col-empty` ; `table.data-table.lv-table`, `tr.lv-row`, `.lv-lead-name`, `.lv-group`, `.ie-cell`, `select.ie-input`, `.lv-charger-plus` ; `.bulk-bar` (« Actions en masse ») ; `data-testid="leads-pas-a-jour"`.

**Trous constatés** : pas de test du clavier sur carte kanban avec contrôles internes (C1 ; `KanbanViewFocusRestore` et `LeadCardMenu` n'ont pas été lus en détail) ; pas de « page 2 en échec » (C2) ; C3, C4, C5 non couverts **[non vérifié exhaustivement]** : les tests n'ont pas été lus un à un.

## Hors périmètre (frontière, non analysé)

`CallLogPopover` (planification de relance, nudge d'après-appel), champs de cadence (`prochaine_touche_at`, `touche_en_retard`, `nb_tentatives`), cockpit, visites, backend.
