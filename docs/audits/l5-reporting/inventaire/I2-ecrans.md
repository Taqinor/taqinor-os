# I2 : les écrans du module Reporting (front)

Lecture seule. Rien n'a été exécuté (ni tests, ni navigateur) : tout vient du code lu.
Chemins relatifs à `frontend/src/`. Abréviations : PR = `pages/reporting/`, FR = `features/reporting/`.
« resp/admin » = rôles `['responsable','admin']`. « aucun droit » = la route n'a que `authLoader` (connexion).

## 1. Les écrans

Menu : section « ANALYSE » (`FR/module.config.jsx::config`). Presque toutes les entrées ont la même icône (BarChart3).
Titre d'onglet : `components/layout/routes.meta.js::titleFor` prend le plus long préfixe. `/reporting/commercial`,
`/reporting/cohortes` et `/reporting/dashboards` n'ont pas de titre propre et héritent de « Reporting & analytics ».

| Route | Composant | Entrée de menu ; droit | Appels au chargement |
|---|---|---|---|
| `/reporting` | `pages/Reporting.jsx::Component` | « Reporting » ; resp/admin | `reporting/dashboard/` (si droit tableau de bord), kpiFederes, getPipeline, kpiP2p |
| `/rapports` | `pages/Rapports.jsx::Component` | « Rapports » ; menu resp/admin, **route sans rôle** ; chaque carte a sa garde | rapports ventes, stock, service, insights, saved-reports |
| `/reporting/balance-agee` | `PR/BalanceAgeePage.jsx::BalanceAgeePage` | « Balance âgée » ; resp/admin + `ventes_voir` (repli palier) | `ventesApi.getBalanceAgee` |
| `/reporting/commercial` | `PR/CommercialDashboard.jsx::CommercialDashboard` | « Tableau commercial » ; resp/admin | commercialDashboard, funnelVelocity, winLossBySource |
| `/reporting/quote-to-cash` | `PR/QuoteToCashPage.jsx::QuoteToCashPage` | « Quote-to-Cash » ; resp/admin + `ventes_voir` | 3 appels `ventesApi` (dashboard, cash-flow, analyse facturation) ; aucun appel reporting |
| `/reporting/cohortes` | `PR/CohortsPage.jsx::CohortsPage` | « Cohortes » ; resp/admin | cohorts |
| `/reporting/classeurs` | `PR/ClasseursListPage.jsx` | « Classeurs » ; menu resp/admin, route sans rôle | listClasseurs |
| `/reporting/classeurs/:id` | `PR/ClasseurPage.jsx` | aucune : depuis la liste ; route sans rôle | getClasseur |
| `/reporting/sav-sla` | `PR/SavSlaPage.jsx::SavSlaPage` | « SLA SAV » ; resp/admin | savSlaInsight, savTauxAttache, savTicketsPivot, savTicketsCoutMoyen |
| `/reporting/field-service` | `PR/FieldServiceReportPage.jsx::FieldServiceReportPage` | « Analytics terrain » ; resp/admin | fieldServiceReport |
| `/reporting/scorecard-technicien` | `PR/TechnicienScorecardPage.jsx::TechnicienScorecardPage` | « Scorecard technicien » ; resp/admin | `/users/` (toutes pages), puis scorecard après choix |
| `/reporting/pilotage-chantiers` | `PR/PilotageChantiersPage.jsx::PilotageChantiersPage` | « Pilotage chantiers » ; resp/admin | `reporting/reports/chantier/`, `installations/chantiers/a-facturer/` |
| `/reporting/dashboards` | `PR/DashboardConfigPage.jsx` | « Tableaux de bord » ; resp/admin | dashboards (core), dashboard-config (liste + effective), `/users/` |
| `/dashboards-tv` | `PR/DashboardsTvPage.jsx` | « Dashboards TV » ; route sans rôle et sans cadre (`router/index.jsx`) | `coreApi.dashboardsTv.list` |
| `/reporting/dashboards/partage` | `PR/DashboardSharePage.jsx` | « Partage de dashboards » ; resp/admin | dashboards, liens, partages |
| `/reporting/rapport-builder` | `FR/RapportBuilderPage.jsx` | « Rapports croisés » ; resp/admin | listRapportDefinitions, datasetsExplorateur |
| `/reporting/envois-programmes` | `FR/EnvoisProgrammesPage.jsx` | « Envois programmés » ; resp/admin | listSavedReports, listEnvoisRapports (50) |
| `/reporting/archive/client/:id` | `PR/ArchiveClientPage.jsx` | aucune : bouton dans `pages/crm/ClientDetailPanel.jsx` ; route sans rôle | getArchiveClient |
| `/reporting/archive/chantier/:id` | `PR/ArchiveChantierPage.jsx` | aucune : bouton « Archive documentaire » dans `pages/installations/InstallationDetail.jsx` | getArchiveChantier |

Entrées du même menu hors périmètre : « Approbations » (`pages/approbations`) et « Journal d'activité » (`pages/Journal.jsx`, droit `journal_activite_voir`).

### Ce que chaque écran montre (libellés exacts)

**Reporting & Analytics** (`pages/Reporting.jsx::Component`)
- « Valeur du pipeline » : « Prévision pondérée : X DH · Gagnés : n (X DH) » ; tableaux « Par étape », « Devis par statut », « Pertes par motif », sans en-têtes de colonne.
- Tuiles : « CA encaissé » (« Factures payées »), « En attente de paiement » (« Émises + en retard »), « Clients actifs » (« Total base clients » : le libellé et l'aide se contredisent), « Valeur du stock » (« Prix vente × quantité », masquée si nulle). La tuile « En attente » mène à `?statut=en_retard` seul, alors que son aide dit émises + en retard.
- Graphiques : « CA mensuel » (série « CA HT »), « Top 5 produits vendus (quantité) », « Répartition des factures » (anneau).
- « Tunnel de conversion » (« Devis créés », « Devis acceptés », « Factures émises », « Devis acceptés / envoyés : x % »), « Stock sous seuil d'alerte », « KPI fédérés » (libellés du serveur), « Achats → paiement » (`FR/KpiP2pCard.jsx`), « Créances clients (factures impayées) » (Client, Nb factures, Montant total, Retard max).

**Rapports** (`pages/Rapports.jsx::Component`), 5 onglets
- « Ventes & pipeline » : entonnoir (Étape, Leads), « Devis par statut », « Par responsable » (Leads, Gagnés), « Pertes par motif » ; « Attribution des leads » par commercial (Leads, Signés, Taux, CA signé) et par source.
- « Stock » : « Valorisation (vente) : X DH · achat (interne) : Y DH » (achat seulement si servi), « Par catégorie » (« Valeur vente HT »), « Stock bas ».
- « Service » : « Tickets ouverts · résolus · garanties expirant ≤90 j », « Chantiers par statut » (codes de statut bruts dans le tableau), « Activité technicien ».
- « Insights » : « Revenu récurrent (contrats de maintenance) », « Journal d'activité (qui a fait quoi) », « Coût de revient par chantier » (Facturé HT, Coût estimé, Marge, Marge % ; la note dit « owner/responsable » mais la garde est admin seul), « Analytics (délais & kWc installés) », « Commissions commerciales », « Rentabilité par segment » (CA HT, Marge, Marge %), « Contrôle d'intégrité » (sans garde).
- « Mes rapports » : liste et formulaire de rapports sauvegardés ; aucune action pour ouvrir un rapport.

**Balance âgée** : Client, 0–30 j, 31–60 j, 61–90 j, 90+ j, Total dû ; pied « Total » ; par ligne « Relancer » et « Relevé ». Montants en MAD à 2 décimales.

**Tableau commercial** : « Total leads », « Leads signés », « Taux de victoire », « Vélocité moyenne ». Onglets « Entonnoir & vélocité » (« Entonnoir de conversion », « Temps moyen par étape (goulots d'étranglement) », « Vélocité de vente », « Vélocité par étape »), « Classement » (Commercial, CA HT signé, Devis signés, Deal moyen HT, Taux victoire, kWc), « Gains / Pertes » (par canal, « Top motifs de perte », par source technique).

**Quote-to-Cash** : « Taux d'acceptation », « Valeur pipeline », « DSO », « Cycle quote-to-cash », « Facturé », « Encaissé » (période non affichée) ; tableaux par commercial, par échéance (« Total en cours »), par mois et client (HT et TTC).

**Cohortes de leads** : graphique « Taux de signature par cohorte (%) » ; tableau Cohorte, Leads, Signés, Taux signature, Délai moyen.

**Classeurs** : liste Titre, Partagé. Classeur : grille fixe A à F × 12 ; le résultat d'une formule ne se voit qu'au survol ; aucun écran pour régler les liens de données ou le partage.

**SLA SAV** : « Total tickets », « Délai moyen 1ère réponse », « Délai moyen résolution », « % préventif », « Visites préventives à l'heure », « Réouvertures / 100 tickets », « Taux d'attache contrat » ; « Backlog vieilli (tickets ouverts) » ; conformité par priorité et par technicien ; « Tickets par technicien et statut » ; « Coût interne moyen par technicien » (sans devise).

**Analytics terrain** : « Interventions », « % First-time-fix », « MTTR moyen », « % ponctualité », « % récidive », « Trajet moyen », « Durée sur site moy. » ; tableau « Par technicien ».

**Scorecard technicien** : Indicateur, Technicien, Moyenne équipe.

**Pilotage chantiers** : « Taux de reprise post-MES », « Chantiers en retard », « Tranches à facturer en attente » ; tableaux « Cycle par étape (jours, chantier signé → réceptionné) », retards, tranches. Si un des deux appels échoue, sa liste devient vide sans message (affiche 0).

**Configuration des tableaux de bord** : « Ma configuration effective », « Filtres globaux d'un tableau de bord » (Du, Au, Commercial, Canal, Catégorie produit), bouton « Ajouter le widget « Répartition des clients par langue documentaire » », « Nouvelle configuration » (11 cartes), tableau Portée, Cible, Cartes activées. Constats :
- `effectiveDashboardConfig` n'est lu que par cette page (grep sur tout `frontend/src`) : les cartes choisies ne changent rien à `/reporting` ni à l'accueil. Côté serveur, le grep ne trouve `DashboardConfig` que dans son API et son modèle.
- Les filtres ne rafraîchissent aucun affichage visible (`onReload` vide) ; le commentaire de `FR/DashboardFilterBar.jsx` dit qu'aucun écran de widgets n'existe.
- L'écran ne crée pas de tableau de bord (il liste et met en page), contrairement au commentaire de `module.config.jsx`.
- Coquille « resterá » dans un message d'erreur.

**Partage de tableaux de bord** : liens publics (Dashboard, Lien public, Statut, Révoquer) et « Partage interne » (Dashboard, Destinataire, Niveau, Retirer).

**Générateur de rapports croisés** : « Définitions enregistrées » (Titre, Dataset, Forme, Visibilité, Propriétaire, Actions) puis formulaire avec les noms de champs bruts et une formule ; suppression sans confirmation ; HTML nu (aucun composant de la maison, classe `rapport-builder` sans règle CSS).

**Envois programmés** : formulaire (Nom, Rapport à envoyer, Cadence, Heure, Jour du mois, Canal Email/WhatsApp, destinataires ; la cible se saisit comme identifiant numérique) ; tableau des envois ; « Historique des envois » (Date, Rapport, Canal, Destinataires, Statut, Motif).

**Archive documentaire (client / chantier)** (`PR/DocumentsArchive.jsx`) : Type, Référence, Date, « Aperçu » / « Pas de PDF » / « Pas accessible avec votre compte ».

**Dashboards TV** : widgets en rotation (15 s), rafraîchis toutes les 60 s.

### L'accueil (`pages/Dashboard.jsx::Component`, « Tableau de bord », route `/dashboard`)
Hors périmètre des deux dossiers, mais il appelle `reportingApi.getDashboard()` (pour le seul `ca_mensuel`) et `ventesApi.getDashboardQuoteToCash` deux fois.
- Montre : « Mes chiffres », cartes par rôle, « Chiffre d'affaires · 6 mois », tuiles « Produits en stock », « Clients », « Devis acceptés », « Factures émises », « Factures en retard », graphiques « Chiffre d'affaires mensuel » (« Paiements reçus HT »), « Devis par statut », « Factures par statut », « Encours clients (balance âgée) », « Chantiers par statut », « Conversion devis → signé », « Activité récente ».
- **Constat** : « Devis acceptés » et « Factures émises » portent la période « 6 derniers mois », mais le nombre est `devisAcceptes.length` / `facturesEmises.length` sur toute la liste chargée, sans filtre de date (`Dashboard.jsx::Component`, tableau `kpis`). Seule la courbe miniature est sur 6 mois.
- **Constat** : « Encours clients (balance âgée) » est recalculé dans le navigateur avec les tranches a_venir / 0–30 / 31–60 / 60+ (`ageBalance`), différentes de l'écran « Balance âgée » (0–30 / 31–60 / 61–90 / 90+, servi par `ventes`).

## 2. Filtres, exports, états, téléphone

| Écran | Filtres (défaut) | Export | Vide / chargement / erreur |
|---|---|---|---|
| Reporting | « 6 mois / 12 mois / Tout » sur le CA (12 ; découpe locale, « Tout » = les 12 mois reçus) ; comparaison à 6 mois seulement ; ni période générale ni commercial | « Exporter Excel » (`reporting-dashboard.xlsx`), échec muet | squelettes ; « Données indisponibles » + « Réessayer » ; « Tableau réservé aux rôles des ventes » ; pipeline : « Valeur du pipeline indisponible », rien pendant le chargement ; créances : pas d'état vide |
| Rapports | « Du » / « Au » (vides = tout), « Effacer la période » ; restent visibles sur « Insights » où ils n'agissent pas ; journal : Utilisateur, type, « Depuis la date » | xlsx par carte (`rapport-<type>.xlsx`, `<slug>.xlsx`), échecs muets ; attribution : aucun | « Aucune donnée. » ; « Chargement… » ; « Rapport indisponible » + reprise ; « Mes rapports » : une erreur de lecture affiche une liste vide |
| Balance âgée | Tout / 0–30 / 31–60 / 61–90 / 90+ (Tout, dans l'URL `?bucket=`) | « Exporter » (`balance-agee.xlsx`), toutes les lignes, filtre ignoré ; « Export indisponible. Réessayez. » ; relevé PDF par client | « Aucun encours client » ; squelette ; « La balance âgée n'a pas pu être chargée (serveur indisponible ?). » + reprise |
| Tableau commercial | aucun, alors que les textes disent « sur cette période » | « Exporter » CSV du classement seul (fait dans le navigateur) | textes par bloc (« Aucune donnée d'entonnoir », « Aucun devis signé »…) ; « Impossible de charger le tableau de bord. », sans reprise |
| Quote-to-Cash | aucun | aucun | « Aucun devis actif », « Aucune facture ouverte » ; squelettes ; « … indisponible », sans reprise |
| Cohortes | « Par mois » (défaut) / « Par mois & canal » | aucun | « Aucune cohorte » ; chargement de page ; « Impossible de charger les cohortes » |
| Classeurs | aucun | aucun | « Aucun classeur » ; « Liste pas à jour — le serveur n'a pas répondu. » + « Réessayer » ; « Classeur introuvable. » + « Retour » vers `/reporting` |
| SLA SAV, terrain, scorecard, pilotage | aucun (scorecard : « Technicien », sans défaut) | aucun | vides et erreurs textuels (« Aucun ticket sur la période. », « Aucune intervention sur la période. », « Choisissez un technicien », « Impossible de charger … ») ; « période » citée mais jamais affichée |
| Config dashboards | Du, Au, Commercial, Canal, Catégorie (vides, saisie libre) | aucun | « Aucune configuration » ; « Configurations pas à jour — lecture impossible. » |
| Partage | aucun | aucun | « Aucun lien de partage », « Aucun partage interne » ; « … pas à jour » |
| TV | aucun | aucun | « Chargement… » ; « Lecture des dashboards impossible. » + « Réessayer » ; « Aucun dashboard partagé disponible pour le mode TV. » |
| Rapports croisés | choix du jeu de données | « Export CSV », « Export XLSX » par définition | « Aucune définition enregistrée. » ; pas d'état de chargement |
| Envois programmés | « Échecs seulement » (non coché) | aucun | « Aucun envoi programmé », « Aucun envoi enregistré. » ; « Chargement impossible » + « Réessayer » |
| Archive | aucun | « Tout exporter (.xlsx) » | « Aucun document » ; « Archive indisponible » |

**Téléphone (lu dans le code, non prouvé à l'écran)**
- Des grilles responsive existent sur Reporting (`sm:grid-cols-2 xl:grid-cols-4`), Tableau commercial (`grid-cols-2 lg:grid-cols-4`), TV et l'accueil.
- `PR/Table.jsx` pose `overflow-x-auto` (défilement horizontal). La classe `report-table` n'a aucune règle CSS et les `data-label` ne sont stylés que pour `.data-table` et `.lines-table` (`styles/deploy/12-progression-mobile.css`) : pas de vue en cartes.
- Classeur (résultat au survol) et Rapports croisés (HTML nu) paraissent impraticables au doigt.

**Graphiques** : kit maison `ui/charts` (BarArrondie, AreaSansAxe, CaCompareChart, KpiSpark) sur recharts. Recharts direct pour l'anneau de `Reporting.jsx` et pour `FR/RepartitionLangueWidget.jsx`.

## 3. Cohérence visuelle

- **Cartes de chiffre : au moins 6 formes** : `Stat` de `@/ui` (Reporting, Tableau commercial, `KpiP2pCard`), `PR/KpiCard.jsx` (Quote-to-Cash, SLA SAV, terrain, pilotage), `Dashboard.jsx::KpiCard` (accueil), la carte de `DashboardsTvPage.jsx`, `FR/SlaBadgeCard.jsx`, du texte en gras dans `Rapports.jsx`.
- **Tableaux : au moins 6 formes** : `PR/Table.jsx`, son adaptateur dans `Rapports.jsx`, `DataTable` de `@/ui` (cohortes, classeurs, config, partage), `TableauLignes` (scorecard), `TableauNu` (partage), `<table>` brut (envois, rapports croisés, classeur).
- **En-têtes : au moins 5 formes** : `ui/PageHeader` (Reporting, Rapports), `components/layout/PageHeader` (Quote-to-Cash, SLA, terrain, scorecard, pilotage, envois, classeur), `.page-header` + `h1.page-title` (cohortes, classeurs, config, partage), `h2` (balance âgée, tableau commercial, archive), `h3` (rapports croisés).
- **Couleurs** : aucun hex ni `rgb()` codé en dur et aucun `dark:` dans les `.jsx` de PR, FR, `Reporting.jsx`, `Rapports.jsx` (grep). L'anneau « Répartition des factures » prend la couleur envoyée par le serveur (`entry.color`, `Reporting.jsx::Component`), hors des jetons. `CommercialDashboard` passe des noms de ton (`'success'`, `'warning'`, `'info'`) comme couleurs : rendu non établi.
- **Tailles de texte** (mêmes fichiers) : `text-sm` 101, `text-xs` 42, `text-lg` 4, `text-2xl` 3, `text-base` 2, `text-6xl` 1 (TV), plus un `fontSize: 12` en dur (légende de l'anneau).
- **Écarts à `docs/ui-redesign/tokens.md`** :
  - `.ui-root` présent seulement sur Reporting, Rapports, Balance âgée, Tableau commercial et les deux archives.
  - Styles en ligne (`maxWidth` 1000 / 1100 / 1200) dans `Reporting.jsx`, `Rapports.jsx`, archives : trois largeurs différentes.
  - `<select>` / `<input>` natifs dans Rapports, partage, envois, barre de filtres, rapports croisés.
  - Pastilles de statut faites avec `Badge` (partage, stock sous seuil), alors que §10 demande `StatusPill` pour les statuts.
- **Devise** : « DH » (Reporting, Rapports, achats) contre « MAD » (Balance âgée à 2 décimales, Quote-to-Cash et Tableau commercial à 0).

## 4. Doublons, recouvrements, orphelins

| Même sujet | Où |
|---|---|
| CA par mois | Reporting « CA mensuel » et accueil « Chiffre d'affaires mensuel » (même `ca_mensuel` servi) |
| Valeur du pipeline | Reporting (`reporting/pipeline/`) et Quote-to-Cash « Valeur pipeline » (dashboard `ventes`) : deux sources ; égalité non établie |
| Devis par statut | Reporting, Rapports, accueil |
| Taux de conversion / signature | Reporting, Quote-to-Cash, accueil, Tableau commercial, Cohortes |
| Entonnoir des leads | Reporting « Par étape », Rapports, Tableau commercial |
| Pertes par motif | Reporting, Rapports, Tableau commercial |
| Performance par commercial | Rapports « Par responsable » et « Attribution des leads », Tableau commercial « Classement » |
| Délai lead → signature | Tableau commercial (2 libellés), Rapports « Analytics », Cohortes « Délai moyen » |
| Créances / balance âgée | Reporting (tableau), Balance âgée, accueil (graphique), Quote-to-Cash (échéances) |
| Stock sous seuil | Reporting, Rapports |
| Rapports sauvegardés | Rapports « Mes rapports » et « Envois programmés » éditent les mêmes objets avec des choix différents (pas de « Mensuel » ni de WhatsApp dans le premier) |
| Outils de rapport libre | « Rapports croisés », « Classeurs » |
| Noms proches | « Tableau de bord » (accueil), « Reporting », « Rapports », « Tableaux de bord » (configuration), « Dashboards TV » ; « SLA SAV » contre la carte SLA de l'accueil (`SlaBadgeCard`, disponibilité de la plateforme) |

**Orphelins** (route sans entrée de menu) : les deux archives (atteintes par un bouton) et le classeur `:id` (par la liste). Aucune route réellement inatteignable trouvée.

Dépendance à signaler : `PR/DocumentsArchive.jsx` importe `features/ventes/PdfPreviewSheet` (fichier d'une autre session).

## 5. Tests front existants (présence constatée, non exécutés)

| Écran ou pièce | Fichiers |
|---|---|
| Reporting | `pages/Dashboard.cockpit.test.jsx` (valeur du stock selon le droit), `pages/reporting-format.test.mjs` (source), `PR/reporting.layout.test.mjs` (source) |
| Rapports | `pages/rapports-droits.test.jsx`, `pages/rapports-attribution.test.mjs` (source), `pages/rapports-integrite.test.mjs` (source) |
| Balance âgée, classeurs (liste et détail), cohortes, tableau commercial, config, partage, TV, terrain, pilotage, Quote-to-Cash, SLA SAV, scorecard | `PR/<Nom>.test.jsx` pour chacun |
| Rapports croisés | `FR/RapportBuilderPage.test.jsx` |
| Envois programmés, KpiP2pCard | `FR/module.config.test.jsx` |
| Barre de filtres, carte SLA, menu | `FR/DashboardFilterBar.test.jsx`, `FR/dashboardFilters.test.mjs`, `FR/SlaBadgeCard.test.jsx`, `FR/module.config*.test.jsx` |
| Archives | `PR/archiveDocs.test.mjs`, `PR/reporting.layout.test.mjs` (source) ; aucun rendu des pages trouvé |
| `RepartitionLangueWidget` | aucun test ne le nomme |
| Accueil | `pages/Dashboard.{asav47,cockpit,kpi,ntmob6,vx219}.test.jsx` |
| Client API | `api/reportingApi.dashboardConfig.test.mjs` |

## 6. Non établi

- Définitions serveur des chiffres (HT ou TTC de « CA encaissé » et « En attente de paiement », périodes de Quote-to-Cash, pipeline, SLA) : lecture back-end, hors de cette mission.
- Rendu réel à l'écran et au téléphone, contrastes, mode sombre.
- Si la liste des devis et factures de l'accueil est complète ou paginée.
- Couleur réellement obtenue dans l'entonnoir du Tableau commercial.
- Ce que voit un compte « normal » sur les routes sans rôle (refus serveur ou écran vide).
- Usage réel de chaque écran (aucune mesure lue).
- Contenu des tests cités : seuls les noms et quelques titres ont été lus.
