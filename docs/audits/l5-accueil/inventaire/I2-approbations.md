# I2 — Boîte d'approbations (état des lieux, lecture seule)

Code lu sur la branche courante. Rien n'a été exécuté (aucun test, aucun écran) : tout vient de la lecture du code.

**Propriété (à noter avant de toucher).** `ApprobationsPage.jsx`, `automationApi.js`, `apps/automation/**` et `apps/notifications/**` sortent de la lane **`parametres`** ; `reporting/approbations.py` et `reportingApi.js` de **`analyse`**. Détail au §5.

## 1. Comment on arrive sur l'écran, et qui peut l'ouvrir

| Accès | Preuve | Remarque |
|---|---|---|
| Route `/approbations` | `features/reporting/module.config.jsx` (`routes`, composant paresseux) | aucune clé `roles` sur la route ; l'entrée de menu porte `['normal','responsable','admin']` |
| Menu Reporting « Approbations » | idem | pastille de compte : `layout/Sidebar.jsx` (`showApprobationsBadge`, `useApprobationsCount`) |
| Cloche, rangée « N approbations en attente » | `layout/NotificationBell.jsx` | comptée dans le badge de la cloche et le titre de l'onglet |
| Carte « Attend votre décision » (top 3 urgence) | `components/ApprobationsAttentionCard.jsx`, montée par `pages/Dashboard.jsx` | le top 3 n'est pas cliquable ; un seul bouton « Voir toutes » |
| Raccourci clavier `g a` | `providers/shortcuts.js` | |
| Cockpit mobile terrain « Mes approbations » | `features/offlinesync/mobile/CockpitHome.jsx` | ligne → `item.lien` ou `/approbations` |
| Accueil `pages/home` | grep « approbations » dans `pages/home` : aucun résultat | |
| Notifications `/approbations?source=…` | `notifications/signals.py` (workflow, automation, installations, ged), `installations/services.py` | préréglage du filtre : `ApprobationsFileTab` |
| Notifications `/approbations` | `records/views.py`, `notifications/sweeps.py`, `frontend/src/sw.js` | |
| Notifications `/approbations/automation/{pk}` et `/approbations/workflow/{pk}` | `notifications/services.py` (relances) | **aucune route front correspondante** (défaut 1) |
| Action de notification push approuver/refuser | `sw.js` → `decider-push` | sans session, jeton signé 24 h (`approval_tokens.py`) |

Lecture de la boîte : `IsAnyRole` (tout compte interne), liste **à l'échelle de la société**, identique pour tous les paliers (`approbations_en_attente`). `ger/` a un écran séparé (`features/ged/advanced/ApprobationPage.jsx`, non lu en détail) ; `/publicite/approbations` est une autre boîte, hors périmètre.

## 2. Ce qui peut être approuvé

### 2a. Les 4 sources de l'agrégateur (`_SOURCE_LOADERS`)

| Source | Objet | Qui peut décider côté serveur | Effet de la décision |
|---|---|---|---|
| `automation` | `AutomationApproval` pending (`automation/selectors.py::approvals_en_attente`) | `services.py::verifier_decideur_approval` : superuser ou palier `admin`/`responsable`, demandeur ≠ décideur (dérogation admin auditée) | `decider_approval` : verrou, statut ; approuver lance l'action différée après commit (`engine.run_approved`) ; refuser ne lance rien ; **le motif n'est pas transmis** au service |
| `ged` | `DemandeApprobation` en_attente | `ged/services.py::_assert_peut_decider` : jamais le demandeur (admin compris), approbateur désigné ou admin ; sans désigné, tout compte autre que le demandeur (aucun contrôle de palier lu) | approuver : `avancer_chaine_approbation_ged` (étape suivante ou `approve_demande`, document revue → approuvé) ; refuser : `reject_demande` (revue → brouillon) |
| `installations` | `DemandeAchat` soumise, hors plan multi-étapes | `is_responsable` (`_decider_approbation_core`) puis droit `approuver_demande_achat` et séparation des tâches (`installations/services.py::decider_demande_achat`) | approuvée (événement bus) ou refusée avec `motif_refus` |
| `workflow` | `core.WorkflowStepInstance` en attente | `core/workflow.py::verifier_decideur` : palier responsable/admin, demandeur ≠ décideur (hors admin) ; `on_behalf_of` jamais passé par l'agrégateur | `approuver_etape` / `rejeter_etape` ; en masse « approuver » : `approuver_en_masse` (même type d'objet et même palier, formulaire requis complété) |

Passe-outre du directeur (`core/passe_outre.py`) : non appelé par `reporting/approbations.py`, `apps/automation`, `ged/services.py` ni `core/workflow.py` (grep). La seule occurrence lue dans `installations/services.py` concerne un autre geste.

### Champs montrés par ligne

| Source | Libellé | Demandeur | Priorité | Montant | Lien | Relance |
|---|---|---|---|---|---|---|
| automation | description ou nom de règle | `requested_by` | — | — | — | relancée / escaladée |
| ged | « Document <nom> » | oui | — | — | — | — |
| installations | « Réquisition <réf> » | **toujours vide** | oui | `montant_estime`, retiré sans `prix_achat_voir` | `/chantiers?id=<chantier>` si chantier | — |
| workflow | nom de l'étape (pas l'objet concerné) | `step.assignee` (pas le demandeur) | — | — | — | — |

Toutes : ancienneté en jours ouvrés et « En retard » (SLA société, défaut 3 j, `_enrichir_urgence`).

### 2b. Demandes ad hoc (`apps/automation`), **hors de la boîte et du compteur**

| Objet / geste | Permission | Notes |
|---|---|---|
| Types (`approval-request-types`) : lecture | `IsAnyRole` | |
| Types : créer, modifier, supprimer | `IsAdminRole` | journalisé (`journaliser_config`) |
| Demande : créer | `IsAnyRole` (`ApprovalRequestViewSet.create`, `submit_request`) | pièce jointe possible côté API |
| Lire | palier limité : ses demandes et celles des délégants (`visible_demandeur_ids_for`) ; `responsable`/`admin` : toutes | |
| `approve` / `reject` | `IsAdminOrResponsableTier` + `decide_request` (pas sa propre demande ; type « admin » → admin ; `min_approbations` ; un seul vote par personne ; suppléant tracé « au nom de ») | API : note facultative |
| `demande-info` | `IsAdminOrResponsableTier` + `request_more_info` (motif obligatoire) | statut `info_requested` |
| `resoumettre` | `IsAnyRole`, demandeur seul | efface les décisions, repart en `pending` |
| Modifier / supprimer une demande | `IsAnyRole` sur son périmètre ; figée si décidée (`demande_figee`) | |

Aucun effet aval lu au-delà du statut et des notifications.

### 2c. Délégations (`approval-delegations`, `ApprovalDelegationViewSet`)

`IsAnyRole`. Palier limité : ne crée que pour lui-même ; voit (et peut modifier/supprimer) celles où il est délégant **ou suppléant**. `responsable`/`admin` : peuvent créer pour un tiers (l'écran ne propose pas de choisir le délégant). Fenêtre inversée → 409. Effet réel : visibilité des demandes ad hoc et mention « au nom de » ; **aucun effet sur l'onglet File** (défaut 3).

## 3. Gestes, onglet par onglet

| Onglet | Geste | Motif / confirmation | Après |
|---|---|---|---|
| File | Approuver une ligne | aucune confirmation, aucun motif, pas d'annulation | toast, ligne retirée, `reload()` |
| File | Refuser une ligne | dialogue maison `MotifDialog`, motif obligatoire | idem |
| File | Approuver la sélection | aucune confirmation ; `decider-en-masse` | toast « N traitée(s), M échec(s) » **sans les détails** servis ; sélection vidée, échecs compris |
| File | Refuser la sélection | dialogue : un motif par demande, « motif commun » + « Appliquer à tous » | N appels `decider/` en `Promise.all` (pas l'endpoint de masse) ; toast compté ; dialogue fermé même en cas d'échec (motifs perdus) |
| File | Filtre Source (4), Priorité (haute/normale/basse), Tri (défaut/urgence/ancienneté/montant ; `ia` serveur non proposé) | — | rechargement |
| File | Recherche, pages de 25 (`DataTable`) ; lien sur le libellé si `lien` | — | côté client |
| Ad hoc | Créer un type (nom, champs séparés par virgules, palier) — carte montrée à tous | — | rechargement |
| Ad hoc | Supprimer un type | `confirmDelete` | |
| Ad hoc | Soumettre (type + champs requis, en texte libre ; pas de champ pièce jointe) | — | |
| Ad hoc | Approuver | aucune confirmation | |
| Ad hoc | Refuser / Demander un complément | `MotifDialog`, motif obligatoire | |
| Ad hoc | Resoumettre (demandeur seul) | dialogue avec valeurs pré-remplies | |
| Délégations | Créer (suppléant, période ; fin à 23:59:59) | validation locale + erreur de champ serveur | |
| Délégations | Révoquer | `confirmDelete` | |

Échec d'une décision unitaire : toast `detail`, la ligne reste. Rafraîchissement : aucun sondage de la liste (seul le compteur sonde toutes les 30 s, `useApprobationsCount`) ; pas de bouton « Actualiser » hors « Réessayer ». L'onglet actif n'est pas dans l'URL (`Tabs defaultValue="file"`).

## 4. États, téléphone, clavier

| Point | Fait |
|---|---|
| Chargement | File : `ChargementPage` à **chaque** rechargement, y compris après décision (le `DataTable` est démonté) ; Ad hoc : `Spinner` plein onglet à chaque `load()` ; Délégations : ligne « Chargement… » |
| Vide | `EmptyState` sur les trois onglets |
| Erreur | File : bandeau « Liste pas à jour » + Réessayer ; Ad hoc et Délégations : toast puis état vide |
| Téléphone | sous 768 px (`dt-desktop`), `DataTable` passe en cartes : titre = **première colonne = badge Source** ; grande métrique = **Montant** (« — » hors réquisitions) ; le libellé, les champs et les boutons sont des lignes « étiquette : valeur » en `min-w-0 truncate` (les deux boutons sont dans une telle ligne sans étiquette : rognage possible, **à prouver à l'écran**) |
| Dialogues | `ResponsiveDialog` : tiroir bas sous 768 px. Les dialogues de confirmation : non lus |
| Cibles | `Button size="sm"` = 32 px, porté à 44 px minimum en `pointer: coarse` (`styles/deploy/01-base.css`) |
| Filtres | largeurs fixes `w-48`, `w-40`, `w-64` en `flex-wrap` |
| Clavier | `g a` pour arriver ; aucun raccourci dans l'écran ; contrôles natifs/Radix focusables ; case à cocher de carte libellée « Sélectionner la ligne N » |

## 5. Routes et propriété

Préfixe `/api/django/`. Débit : défaut global `core.throttling.TenantRateThrottle` sauf mention.

| Méthode, chemin | Vue | Permission | Réponse |
|---|---|---|---|
| GET `reporting/approbations-en-attente/` (`source`,`categorie`,`priorite`,`trier`) | `reporting/approbations.py::approbations_en_attente` | `IsAnyRole` | `{items,total}`, non paginé |
| POST `…/decider/` | `::decider_approbation` | `IsAnyRole` + règles par source | `{detail}` ; 400/403/404 |
| POST `…/decider-en-masse/` | `::decider_en_masse` | idem | `{resultats:[{source,id,ok,detail}]}` |
| POST `…/decider-push/` | `::decider_approbation_via_push` | `AllowAny` + jeton ; `DecisionPushThrottle` 60/h/IP | `{detail}` ; 401 |
| GET `notifications/attention-summary/` | `notifications/views.py::attention_summary` | `IsAnyRole` | `{approbations}` = taille des 4 sources de la société |
| GET/POST `automation/approval-request-types/`, DELETE `…/{id}/` | `ApprovalRequestTypeViewSet` | lecture `IsAnyRole`, écriture `IsAdminRole` | liste paginée / objet |
| GET/POST `automation/approval-requests/` (`status`,`mine`) | `ApprovalRequestViewSet` | `IsAnyRole` | liste paginée / 201 |
| POST `…/{id}/approve|reject|demande-info/` | idem | `IsAdminOrResponsableTier` | objet |
| POST `…/{id}/resoumettre/` | idem | `IsAnyRole` (demandeur) | objet |
| GET/POST/DELETE `automation/approval-delegations/` | `ApprovalDelegationViewSet` | `IsAnyRole` | liste paginée / objet |
| GET `users/` (sélecteur suppléant) | `authentication/views.py::UserViewSet` | `IsAdminOrResponsableTier` | liste paginée |
| (non appelées par l'écran) `automation/approvals/` + `approve|reject` | `AutomationApprovalViewSet` | lecture tous, décision palier | |

Toutes les listes lues sont filtrées par société (sélecteurs `company=`, `TenantMixin`).

| Lane (`check_ownership.py --owner-of`) | Fichiers |
|---|---|
| `parametres` | `pages/approbations/ApprobationsPage.jsx`, `api/automationApi.js`, `apps/automation/{views,services,selectors,serializers}.py`, `apps/notifications/{views,services,signals,approval_tokens}.py` |
| `analyse` | `reporting/approbations.py`, `reporting/urls.py` (append-only), `api/reportingApi.js`, `features/reporting/module.config.jsx` (append-only) |
| `deploy` | `ApprobationsAttentionCard.jsx`, `useApprobationsCount.js`, `NotificationBell.jsx`, `Sidebar.jsx`, `shortcuts.js` (append-only), `sw.js`, `ui/datatable/DataTable.jsx` |
| `securite` | `core/workflow.py`, `core/passe_outre.py`, `apps/records/views.py` |
| `documents` | `apps/ged/{services,selectors}.py` |
| `chantiers` | `apps/installations/{services,selectors}.py` |

## 6. Tests existants (listés, non exécutés)

### Front

| Fichier | Tests | Prouve |
|---|---|---|
| `ApprobationsPage.test.jsx` | 8 : charge toutes les sources ; badge En retard ; approuver → `deciderApprobation` ; AERR59 relecture rejetée ; AERR125 (fin de journée, 400 nommé) ; VX103 (liste, révocation) | |
| `ApprobationsPage.dialogueMaison.test.jsx` | 4 : APAR41 motif réel / annulation, ad hoc refus et complément | |
| `demandes-adhoc-wir261.test.mjs` | 5 : lecture du source (info_requested, complément, resoumettre, suppression de type) | |
| `demandes-adhoc-wir62.test.mjs` | 4 : lecture du source (API, onglet) | |
| `useApprobationsCount.test.jsx`, `features/pwa/serviceWorker.test.js` | compteur ; échec `decider-push` | |

Pas de test front lu pour : la décision en masse, les filtres/tris, la vue téléphone.

### Serveur

| Fichier | Prouve |
|---|---|
| `reporting/tests_approbations.py` | agrégation 4 sources, isolement société, décision/motif, GED chaîne, portes de rôle (VX101), facettes, montant masqué/lien, escalade, score `ia` |
| `reporting/tests_wfl16_inbox_masse.py` | masse workflow : cohorte, refus, introuvable |
| `reporting/tests_ntmob7_decider_push.py` | jeton : décision, 401, société, source |
| `automation/tests_apar17_decision_verrou.py`, `tests_apar46_decision_palier.py` | verrou ; palier et séparation sur tous les chemins ; type « admin » |
| `automation/tests_asec30_fk_approbations.py` | FK autre société, demande figée, délégation |
| `automation/tests.py` (`ApprovalGatingTests`, `ApprovalRequestTests`, `ApprovalDelegationTests`, SoD, min. 2, demande d'info) | cycle ad hoc et délégations |
| `core/tests/test_ntwfl3_delegation_workflow.py` | « au nom de » dans `core` (pas via la boîte) |
| `installations/tests_aud312_decider_demande_achat.py` | pas de contournement du plan d'achat, droit requis |
| `notifications/tests_vx207_attention_summary.py`, `tests_notif_liens_wir176.py`, `test_ntwfl15_approbation_deeplink.py` | compteur ; liens `?source=` ; le dernier **exige** les liens `/approbations/:source/:id` sans vérifier que le front les sert |

### e2e ouvrant la page

`acceptation/aerr4.spec.js` (relecture de la file), `acceptation/apar.spec.js` (refus ad hoc), `acceptation/aerr5.spec.js` (délégations, dont un diagnostic employé). API seule : `adoc.spec.js`, `acnc2.spec.js`, `asec4.spec.js`. (`aacq.spec.js` liste un `/approbations` parmi des écrans publicité : non vérifié.)

## 7. Décisions du fondateur (grep `docs/claude-memory/` et `decisions.yml`)

| Id / note | Une ligne |
|---|---|
| D-APAR-2 (`apar-decisions-fondateur.md`) | écran Paramètres › Approbations retiré ; `discount_approval_threshold` seul réglage du seuil de remise |
| D-COP-2 (`copilote-commercial.md`) | seuil d'approbation = marge de la commerciale ; une baisse de prix de ligne compte comme remise |
| `strategie-v2-2311.md`, décision 5 | au-delà de 5 % de remise, le devis attend son accord (garde synchrone, **pas** une source de la boîte) |
| D-ADEV-2 (`devis-parcours-modifiable-qjr5.md`) | accepter un brouillon applique les gels de l'envoi, dont l'approbation de remise |
| `directeur-peut-tout.md` | le Directeur passe outre les gels de statut, avec ligne au journal |
| D-TCH-1 (`taches-decisions-fondateur.md`) | « ni délégation » concerne l'espace privé des tâches, pas les approbations |
| D-ASUP-7 (docstring `attention_summary`, `decisions.yml`) | le résumé d'attention ne sert que le nombre d'approbations |
| `decisions.yml` (question « Les rôles porteurs de users_voir… ») | « palier + code du domaine » pour les approbations, entre autres (id non lu) |

Les autres occurrences (calepinage, publicité) portent sur d'autres boîtes. Aucune décision lue ne porte sur la forme de cet écran ni sur le périmètre des délégations.

## 8. Métier 3 — le directeur, sur téléphone, solde 6 approbations

Hypothèses : 6 lignes dans la File (4 à accepter, 1 à refuser, 1 à examiner puis accepter). Départ : accueil, appli déjà ouverte. Chemin le plus court lu : la cloche.

| # | Étape | Touchers | Caractères | Attentes réseau/page | Décision à l'œil |
|---|---|---|---|---|---|
| 1 | Cloche → rangée « N approbations » | 2 | 0 | 1 (page + liste) | trouver la rangée |
| 2 | 4 × « Approuver » | 4 | 0 | 4 POST + 4 relectures (écran de chargement à chaque fois, retour en haut) | retrouver la carte suivante 4 fois |
| 3 | « Refuser » → champ → texte → « Confirmer le refus » | 3 | longueur du motif (p. ex. 18 pour « Montant trop élevé ») | 1 POST + 1 relecture | retrouver la carte |
| 4 | Examiner : toucher le libellé (réquisition avec chantier seulement) | 1 | 0 | 1 page (`/chantiers?id=`) | retrouver la réquisition dans le chantier |
| 5 | Retour navigateur | 1 | 0 | 1 relecture (filtres non conservés) | retrouver la carte |
| 6 | « Approuver » | 1 | 0 | 1 POST + 1 relecture | |
| **Total** | | **12** | **motif** | **6 POST + 8 chargements/relectures** | **≥ 7** |

Variante en masse pour les 4 accords : 4 cases + 1 « Approuver la sélection » = 5 touchers (1 de plus), 1 POST + 1 relecture.

Ce qu'il **ne peut pas** faire depuis le téléphone (ni depuis l'écran en général) :
- voir l'objet d'une ligne automatisation, GED ou workflow (aucun lien, pas de fiche détail) ;
- voir les lignes d'une réquisition depuis la carte ; le lien mène au chantier, pas à la demande, et n'existe pas sans chantier ;
- voir qui demande une réquisition ;
- annuler une approbation touchée par erreur ;
- traiter les demandes ad hoc dans la même liste (autre onglet, sans leurs valeurs ni pièce jointe).

## 9. Défauts vus en lisant

| # | Où | Ce qui est faux | Couvert par un test ? |
|---|---|---|---|
| 1 | `notifications/services.py` (relances automation et workflow) / `features/reporting/module.config.jsx::routes` | liens `/approbations/<source>/<id>` sans route : ils tombent sur la page introuvable (`router/index.jsx`, `path: '*'`) | le test `test_ntwfl15_…` fige le lien, aucun ne vérifie la route |
| 2 | `ApprobationsPage.jsx::DemandesAdHocTab` | la ligne ne montre ni les valeurs saisies (`payload`), ni la pièce jointe, ni la date : on approuve sans voir ce qui est demandé | non |
| 3 | `ApprobationsPage.jsx::DelegationsTab` (texte et commentaire) / `reporting/approbations.py` | « votre suppléant voit et décide vos demandes » : la boîte n'appelle ni `visible_demandeur_ids_for` ni `delegants_actifs_pour` ; un suppléant de palier limité reçoit 403 (ad hoc compris) | non (les tests de délégation portent sur la liste ad hoc et sur `core`) |
| 4 | `reporting/approbations.py::_SOURCE_LOADERS` | les demandes ad hoc ne sont ni dans la File, ni dans le badge, ni dans la cloche, alors que la docstring de `ApprovalRequestViewSet` l'affirme | non |
| 5 | `approbations_en_attente`, `attention_summary` | tout compte interne voit toutes les lignes de la société, le compteur et les boutons, y compris celles qu'il ne peut pas décider (403 au toucher) ; les textes disent « votre décision » | le test `test_reading_stays_open_to_normal_role` fige la lecture ouverte |
| 6 | `ApprobationsPage.jsx::ApprobationsFileTab.reload` | après chaque décision la table est remplacée par le chargement : recherche, page, tri de table et position perdus | non |
| 7 | `::deciderEnMasse`, `::confirmRefuserMasse` | le motif d'échec par ligne (`detail`) n'est jamais montré ; sélection et motifs saisis effacés même pour les échecs | non |
| 8 | `::ApprobationsFileTab` (filtre Priorité) | « Urgente » absente alors que `DemandeAchat.Priorite` l'a | non |
| 9 | `_installations_items` | `demandeur` toujours `None` alors que `DemandeAchat.created_by` existe | non |
| 10 | `_core_workflow_items` | la colonne « Demandeur » affiche `step.assignee` (l'approbateur assigné) et le libellé ne nomme pas l'objet | non |
| 11 | `DelegationsTab.load` | `GET /users/` réservé responsable/admin : pour un palier limité tout le chargement échoue (liste et suppléants vides) | e2e `aerr5` « diagnostic … sous un employé » (résultat non lu) |
| 12 | `DemandesAdHocTab.load`, `DelegationsTab.load` | échec de chargement rendu comme « Aucune demande » / « Aucune délégation » | non |
| 13 | `::ApprobationsFileTab` (premier chargement en échec) | « datent du dernier chargement réussi » alors qu'il n'y en a jamais eu | non (AERR59 couvre la relecture) |
| 14 | `DemandesAdHocTab` | carte « Définir un type (admin) » et boutons de décision montrés à tous ; erreurs remplacées par « (séparation des tâches ?) », « (réservé admin ?) », le `detail` serveur est jeté | non |
| 15 | colonnes du `DataTable` en mode carte | titre = la source, métrique = montant souvent « — », demande et boutons en lignes tronquées (à prouver à l'écran) | non |
| 16 | `ApprovalDelegationViewSet.get_queryset` | le suppléant peut modifier ou supprimer la délégation reçue (y compris prolonger `date_fin`) | non lu de test qui le couvre |
| 17 | `components/ApprobationsAttentionCard.jsx::SOURCE_LABELS`, `reportingApi.js` (commentaire) | source `contrats` supprimée encore listée (sans effet visible) | non |
