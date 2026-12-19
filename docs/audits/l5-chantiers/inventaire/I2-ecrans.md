# I2 — Inventaire des écrans du module Chantiers (19/12/2026)

Lane d'inventaire, lecture seule. Chaque affirmation porte une ancre `fichier::symbole` (chemins sous `frontend/src/`).
Règle d'ancrage : tout ce qui est écrit ici vient d'une lecture faite pendant cette session ; ce qui n'a pas été lu est
marqué « non lu ». Les comptes de boutons et de champs sont des comptes de balises dans le code (`<Button`, `<Input`,
`<Select`, `<Textarea`), pas des comptes d'écran rendu : un bouton conditionnel est compté une fois. Aucun test n'a été
lancé, aucun écran n'a été ouvert dans un navigateur.

## 0. Vue d'ensemble

### 0.1 Routes, rôles, appareil

Source des routes et de la navigation : `features/installations/module.config.jsx::config` (menu « CHANTIERS »,
13 entrées ; 20 routes dont 7 pour `/production/*`, hors périmètre de cette lane). Pages publiques :
`router/index.jsx` lignes 495, 523, 525.

| Route | Fichier (lignes) | Rôles (module.config) | Appareil pensé |
|---|---|---|---|
| `/chantiers` | `pages/installations/InstallationsPage.jsx` (600) | normal, responsable, admin | Bureau d'abord, kanban au pouce possible |
| `/chantiers?id=` (fiche) | `pages/installations/InstallationDetail.jsx` (2 104) | idem, édition si `installation_gerer` | Bureau (tiroir 64 rem) ; onglets `min-h-11` (44 px) donc tactile toléré |
| `/chantiers/demandes-achat` | `pages/installations/DemandesAchatList.jsx` (791) | normal, responsable, admin | Bureau |
| `/chantiers/approvisionnement` | `pages/installations/ApprovisionnementPage.jsx` (146) | responsable, admin | Bureau, consultation seule |
| `/chantiers/import` | `features/installations/SuiviImport.jsx` (385) | responsable, admin | Bureau |
| `/interventions` | `pages/interventions/InterventionsPage.jsx` (731) | normal, responsable, admin (`installation_voir`) | Bureau |
| `/planification` | `pages/installations/PlanificationPage.jsx` (959) | normal, responsable, admin (`installation_voir`) | Bureau ; mobile = lecture seule (APX28) |
| `/planification/suivi-gps` | `pages/installations/SuiviGpsPage.jsx` (687) | responsable, admin | Bureau |
| `/ma-journee` | `pages/interventions/MaJourneePage.jsx` (771) | normal, responsable, admin (`installation_voir`) | Téléphone (`max-w-2xl`, bottom-sheet < 768 px, pouce) |
| `/parc` | `pages/installations/ParcInstallePage.jsx` (489) | tous (aucun `roles`) | Bureau |
| `/atelier` | `pages/installations/AteliersPage.jsx` (1 248) | tous | Bureau (atelier) |
| `/atelier/kits` | `features/installations/ParametrageKits.jsx` (400) | responsable, admin | Bureau |
| `/intervention/:token` | `pages/installations/InterventionSuiviPublicPage.jsx` (82) | public, sans login | Téléphone du client |
| `/intervention-rapport/:token` | `pages/installations/InterventionRapportPublicPage.jsx` (138) | public | Téléphone / PDF |
| `/acte/:token` | `pages/installations/contrats/ActePublicPage.jsx` (250) | public | Téléphone du client (signature au doigt) |
| `/reporting/pilotage-chantiers` | `pages/reporting/PilotageChantiersPage.jsx` (142) | responsable, admin (`features/reporting/module.config.jsx` l.161) | Bureau |
| `/portail/client/chantiers` | `features/portail/client/PortailClientChantiers.jsx` (491) | client (portail) | Téléphone / bureau |

Fait notable : la route `/chantiers` n'a aucune entrée `roles` donc `authLoader` seul (`module.config.jsx::routes`) ; le
menu, lui, restreint par rôle. Quatre entrées du menu ont `permRepliPalier` : Ma journée, Interventions, Planification,
et leurs routes.

### 0.2 Taille du module (lignes lues par `wc -l`)

- `pages/installations/` : 19 408 lignes au total (tests compris). Plus gros fichiers non test : `InstallationDetail.jsx`
  2 104 · `AteliersPage.jsx` 1 248 · `ChantierGateTimeline.jsx` 1 113 · `PlanificationPage.jsx` 959 ·
  `DemandesAchatList.jsx` 791 · `SuiviGpsPage.jsx` 687 · `InstallationsPage.jsx` 600 · `ActeEditeur.jsx` 578 ·
  `ChantierPhotos.jsx` 533 · `ParcInstallePage.jsx` 489.
- `features/installations/` : 8 667 lignes (tests compris). Gros : `InterventionCapturePanels.jsx` 888 ·
  `InterventionFieldExecution.jsx` 811 · `statuses.js` 498 · `GpsTrackingToggle.jsx` 422.
- `pages/interventions/` : `InterventionsPage.jsx` 731 + `MaJourneePage.jsx` 771.
- `styles/chantiers/` : 3 feuilles, 748 lignes en tout (`contrats.css` 608, `25-kanban-chantier.css` 74,
  `36-avant-apres.css` 66), importées par `index.css` lignes 45, 56, 77.
- Appli `mobile/` : seulement un wrapper Capacitor de la PWA (`mobile/README.md` : « charge le même code que la PWA »,
  `webDir www` = copie de `frontend/dist`). Aucun écran chantier natif : tout ce qui suit sert aussi le téléphone.

### 0.3 Composants partagés dominants

`ui/` (159 fichiers, `ui/index.js` 79 lignes d'export) : `Button`, `Badge`, `StatusPill`, `StatusAccentCard`, `Card`,
`EmptyState`, `Segmented`, `SelecteurVue`, `Tabs*`, `Sheet*`, `Select*`, `DataTable` (`ui/datatable`),
`FloatingActionButton`, `NextActionBanner`, `SunlightToggle`, `ColonneStatut` (kanban), `CelluleCalendrier`.
Hors `ui` : `PageErreurChargement`, `PageHeader` (kits, import, GPS, approvisionnement), `ListeEtat` (`ListShell`),
`MaitreDetail` (kits), `TourneeStops` (carte des arrêts, partagée Ma journée / Planification),
`OfflineSyncIndicator`, `ApercuWhatsAppDialog` (contrats).

## 1. Langage visuel porté aujourd'hui

Lu dans `design/tokens.css` (1 203 lignes) et `styles/deploy/01-base.css`.

- **Couleurs de coque** (identiques à toute l'ERP, pas propres aux Chantiers) : fond `--background #f6f8fc`, texte
  `--foreground #0c1335` (le même bleu nuit que l'atelier Calepinage), surface `--card #ffffff`, accent `--accent #eef2fb`,
  **primaire `--primary #e8b54a` (or)**, succès `#2f7a3f`, avertissement `#c8870f`, destructif `#b3402a`, anneau de focus
  `--ring #2342b5` (azur).
- **Polices** : `--font-display` = Archivo pour `h1-h3` (`01-base.css` l.27), `--font-brand` = Hanken Grotesk pour le
  corps. Donc **mêmes deux polices que le Calepinage v2** (`maquettes-v2/LANGAGE.md` : Archivo + Hanken Grotesk).
- **Rayons** : `--radius 0.625rem` (10 px) ; ombres `--shadow-xs..lg` teintées `rgb(12 19 53 / …)` (même teinte bleu nuit
  que le Calepinage).
- **Spécifique Chantiers** : très peu. Les 3 feuilles `styles/chantiers/` font 748 lignes, dont 608 pour les contrats ;
  `25-kanban-chantier.css` n'ajoute que 5 `var(--…)` aux classes `.kb-*` héritées de `styles/lead/23-kanban.css`.
  Les couleurs d'état des chantiers sont **codées en dur en JS** : `features/installations/statuses.js::STATUS_COLORS`
  (`signe #64748b`, `materiel_commande #a855f7`, `planifie #3b82f6`, `en_cours #f59e0b`, `installe #8b5cf6`,
  `receptionne #16a34a`, `cloture #15803d`) et `INTERVENTION_STATUS_COLORS` (`a_preparer #64748b`, `prete #3b82f6`,
  `en_route #a855f7`, …). Ce sont des teintes Tailwind (slate / blue / purple / amber / green), **sans rapport avec la
  palette bleu nuit + or** de la coque ni avec les verts / ambre du langage Calepinage (`#1e7a57`, `#fbf6e6`, `#c2410c`).
- **Dominante visuelle** : cartes blanches à bordure grise (`border border-border`, `rounded-lg/xl`), puces rondes colorées,
  onglets Radix à fond uni, tiroir latéral. Peu d'ombre, pas de papier chaud, pas de pièces flottantes.

### Écart avec le langage Calepinage v2 (`LANGAGE.md`)

| Point du Calepinage v2 | Chantiers aujourd'hui | Preuve |
|---|---|---|
| Fond `#f5f4f0` papier chaud sur les écrans sans carte | Fond `#f6f8fc` (bleuté, global) | `tokens.css` l.72 |
| Bleu nuit = état actif, or = seule action suivante | Or = bouton primaire partout, plusieurs par écran possibles ; actif des onglets = fond uni | `Button` défaut, `01-base`, modes de `TabsTrigger` |
| Chiffres Archivo 600/700 tabulaires, unité en gris | `tabular-nums` seulement sur les pastilles du funnel ; chiffres en Hanken | `InstallationsPage.jsx` (`tabular-nums font-semibold`) |
| Profondeur par ombre teintée, plus de cadre gris | Cadres gris (`border-border`) sur chaque bloc | `Section`, `MiniTable` dans `InstallationDetail.jsx` l.114-127 |
| Pièces flottantes sur la carte | Aucune : la carte (`/parc`, `/planification/suivi-gps`) est un bloc de page | `ParcInstallePage.jsx` vue `carte` |
| Rayons 8-22 selon la pièce | 10 px quasi partout | `tokens.css` l.301 |
| « Ce qui est supposé se voit » (pastille dorée) | Un seul équivalent : « estimé / estimée » en texte dans le parc | `ParcInstallePage.jsx` l.286 |
| États : fait vert / à surveiller crème / à régler orange | Hérités Tailwind (succès vert, ambre, rouge destructif) + palettes `statuses.js` | `statuses.js` |

Conclusion : le module partage **les polices, le bleu nuit du texte et l'ombre teintée** du Calepinage (ce sont des jetons
globaux), mais **ni la structure (coque flottante, rail, panneau), ni la finition (papier chaud, or réservé à l'action
suivante, chiffres dessinés)**. Il porte le langage « ERP standard » de la coque, avec des couleurs d'état propres.

## 2. Écran par écran

### 2.1 Liste des chantiers — `/chantiers`

- **Fichier** : `pages/installations/InstallationsPage.jsx` (600 l.) + `FilterBar.jsx` (151) + `views/ListView.jsx` (314) +
  `views/KanbanView.jsx` (253) + `views/InstallationsSkeleton.jsx` (103). Redux `installationsSlice`.
- **Qui** : responsable / gérant au bureau ; commercial pour suivre. Pas de mode téléphone dédié.
- **Blocs de haut en bas** (`InstallationsPage::InstallationsPage`) : (1) bannière d'erreur si échec avec données déjà là ;
  (2) en-tête `<h2>Chantiers</h2>` + compteur + raccourci « N pose(s) à venir (≤ 7 j) » + raccourci « N nouveau(x) chantier(s) » ;
  (3) actions d'en-tête ; (4) barre de filtres ; (5) carte « chantier introuvable » si `?id=` mort ; (6) ligne de synthèse
  funnel (une pastille par statut + « N pose(s) en retard ») ; (7) ligne « Charge (≤ 14 j) » par installateur, seulement en
  kanban et calendrier ; (8) zone de vue ; (9) fiche chantier en tiroir.
- **Vues** : 3 — Liste, Kanban, Calendrier (`SelecteurVue`, choix gardé dans `localStorage taqinor.chantiers.view`).
  - Liste : `DataTable`, 7 colonnes (Référence, Client, Ville, Statut, Type, Technicien, Pose prévue), 1 action de ligne
    (« Voir »), 2 actions groupées (« Changer le statut », « Réassigner l'installateur »), 1 vue enregistrée « Entonnoir »
    (`ListView.jsx` l.240).
  - Kanban : 7 colonnes = `INSTALLATION_STATUSES` (Signé, Matériel commandé, Planifié, En cours, Installé, Réceptionné,
    Clôturé), glisser-déposer `@dnd-kit` (souris, tactile, clavier) limité à un pas à la fois ; carte avec statut, retard,
    ville, kWc, date de pose, % de checklist, sélecteur de technicien (`KanbanView.jsx`).
  - Calendrier : grille mensuelle lundi-dimanche, 3 puces par jour puis « plus », glisser une puce change
    `date_pose_prevue` avec annulation 6 s (`CalendarView`).
- **Commandes** (nommées) : « Copier le lien » (si fiche ouverte), « Exporter Excel » (si `installation_export`), sélecteur
  de vue (3 choix), 2 raccourcis de l'en-tête, pastilles de statut du funnel (7), « Effacer les filtres », « Réessayer ».
  Soit 4 boutons fixes + 7 pastilles + 3 vues. **Aucun bouton « Nouveau chantier »** : la création n'existe qu'ailleurs (§3.1).
- **Champs de saisie / filtres** : 1 recherche (« Rechercher référence, client, ville… »), 4 listes (statut, type, technicien,
  régime loi 82-21), 2 boutons-bascule (« Art. 33 », « Mes chantiers »), 1 contrôle à 3 positions (annulés : sans / avec /
  seuls) = 8 filtres. Recherche côté client (`filterInstallations`) ; « annulé » et « Mes chantiers » côté serveur.
- **États** : chargement différé (spinner puis squelette, `useDelayedLoading`) « Chargement des chantiers… » ; erreur pleine
  page `PageErreurChargement` « Impossible de charger les chantiers » ; vide du calendrier « Aucun chantier à planifier » /
  « Aucune pose planifiée ce mois. » ; vide du kanban « Aucun chantier » par colonne ; lien mort « Chantier introuvable ».
  Confirmation nommée avant `installe`, `receptionne`, `cloture` (`EFFETS_STATUT`) ; sinon toast avec « Annuler » 6 s.
- **Hors ligne** : rien ne marche sans réseau sur cet écran (aucun cache lu ; la liste vient de Redux au chargement).
- **Styles** : `lp-page`, `kb-*`, `kc-*`, `cal-*` ; couleurs d'état dures de `statuses.js`.

### 2.2 Fiche chantier — tiroir de `/chantiers?id=`

Voir §3 (la carte complète). Pied de tiroir : 5 boutons (`FormActions`) — « Supprimer » (Directeur, `SupprimerChantierDirecteur`),
« Annuler le chantier », « Marquer réceptionné » (si installé), « Fermer », « Mettre à jour ». Un seul bouton d'enregistrement
pour tous les champs de l'onglet Aperçu (`InstallationDetail.jsx::handleSave`), mais la mise en service, les équipements, les
interventions et les documents ont chacun leur propre enregistrement. Fermer avec des modifications non enregistrées demande
confirmation (`confirmLeaveIfDirty`).

### 2.3 Demandes d'achat — `/chantiers/demandes-achat`

- **Fichier** : `pages/installations/DemandesAchatList.jsx` (791 l.), `demandeAchatLigne.js`.
- **Qui** : commercial / chef de chantier qui demande du matériel ; responsable qui approuve. Bureau.
- **Blocs** : titre « Demandes d'achat » + bouton « Nouvelle demande » ; `DataTable` (7 colonnes lues : Référence, Objet,
  Chantier, Statut, Priorité, Montant estimé, Besoin le) ; fenêtre de création ; fenêtre de détail avec « Plan d'approbation ».
- **Commandes** : création (3 boutons : annuler, « enregistrer brouillon » `submitCreate(false)`, « soumettre »
  `submitCreate(true)`), détail (Soumettre, Approuver, Refuser puis Confirmer le refus, Générer le BCF, Fermer) : environ
  14 boutons. Paliers d'approbation par bouton « approuver » par étape.
- **Champs** : objet, chantier (liste « Aucun »), lignes (désignation libre, quantité, prix estimé, par ligne), précisions,
  motif de refus : au moins 6 champs fixes + 3 par ligne.
- **Vues / filtres** : tableau seul, recherche intégrée au `DataTable` (colonnes `searchable`). Pas de kanban.
- **États** : vide avec action « Nouvelle demande » ; erreurs par toast (non relu en détail).
- **Hors ligne** : aucun.

### 2.4 Approvisionnement avancé — `/chantiers/approvisionnement`

- **Fichier** : `ApprovisionnementPage.jsx` (146 l.). **Consultation seule** (commentaire d'en-tête : « lecture seule »).
- **Blocs** : `PageHeader` « Approvisionnement avancé » ; **6 onglets** : Seuils BCF, Approbations BCF, Contrats-cadre,
  Commandes d'appel, Contrats de prix, Réceptions non facturées ; un tableau par onglet (4 à 6 colonnes).
- **Commandes** : aucune écriture ; 0 champ de saisie ; seulement le rechargement (`ListShell`).
- **États** : texte vide par onglet (ex. « Aucun seuil… ») ; erreur avec « Réessayer ». Hors ligne : aucun.
- Observation : c'est le seul endroit où l'on voit les contrats-cadre et les réceptions non facturées, mais **rien n'y est
  filtré par chantier** et rien ne s'y modifie.

### 2.5 Import et douane — `/chantiers/import`

- **Fichier** : `features/installations/SuiviImport.jsx` (385 l.). Maître-détail : liste des dossiers d'import à gauche, dossier
  à droite avec **2 onglets** (Frais, Coût débarqué), bouton d'avancement d'étape, bouton « Calculer » (coût débarqué), création
  de dossier (icône « Nouveau dossier »), création de frais. Réservé responsable / admin. Hors ligne : aucun. Détail des champs :
  non lu au-delà des signatures de boutons (3 occurrences de `setShowCreate`).

### 2.6 Interventions — `/interventions`

- **Fichier** : `pages/interventions/InterventionsPage.jsx` (731 l.) + panneaux partagés de
  `features/installations/InterventionFieldExecution.jsx` et `InterventionCapturePanels.jsx`.
- **Qui** : gérant / chef d'équipe au bureau (dispatch, relecture, envoi du rapport).
- **Vues** : 2 — Liste, Kanban par statut d'intervention (`À préparer, Prête, En route, Sur site, Terminée, Validée`, 6 colonnes).
  Filtres : 2 listes (statut, type). **Pas de recherche texte** sur cet écran (aucun `type="search"` lu).
- **Fiche d'intervention** (tiroir) : **12 onglets** — Détail, Préparation, Trajet, Sécurité, Fiche, Photos, N° série, Consommé,
  Mémos, Réserves, Signature, Outils. L'onglet Détail porte : statut (liste), technicien (liste), note (champ + bouton « Ajouter »),
  bouton compte-rendu PDF. L'onglet **Outils (12ᵉ)** porte le bouton « Compte-rendu », **les deux liens publics**
  (`InterventionLiensPublicsPanel`) et le retour d'outillage + code.
- **États** : « Aucune intervention » ; `PageErreurChargement` « Impossible de charger les interventions » ; « Intervention
  introuvable » (lien `?id=`). Statut : toast avec annulation 6 s ; refus serveur affiché tel quel (`raisonRefusStatut`).
- **Hors ligne** : les panneaux de capture réutilisent la file hors ligne (§4).

### 2.7 Planification & logistique — `/planification`

- **Fichier** : `pages/installations/PlanificationPage.jsx` (959 l.). Titre « Planification & logistique ».
- **5 onglets** : Calendrier techniciens · Ma tournée · Plan de charge · Camionnettes · Outils chantier.
  - Calendrier techniciens : bascule Jour / Semaine, 1 champ date (jour) ou 2 (du / au), grille technicien × heure,
    **glisser-déposer** d'une carte d'intervention pour changer de technicien ou de créneau, badge « N en conflit »,
    annulation 6 s ; **sur mobile : lecture seule** (`useIsMobile`, APX28).
  - Ma tournée : 1 date, carte et liste des arrêts (`TourneeStops`), itinéraire.
  - Plan de charge : 2 dates + « h/jour ».
  - Camionnettes : 2 dates.
  - Outils chantier : (a) suggestion de régime loi 82-21 par kWc (1 champ + « Suggérer ») ; (b) choix d'un chantier + « Créer
    les interventions standard » ; (c) calcul de coût (tarif/jour + « Calculer »).
- **Commandes nommées** : « Jour », « Semaine », « Suggérer », « Créer les interventions standard », « Calculer » = 5 boutons
  + glisser-déposer. Champs : 8 (dates, h/jour, kWc, chantier, tarif).
- **États** : « Calendrier indisponible » / « Aucune intervention sur la période » ; « Tournée indisponible » / « Aucun arrêt ce
  jour » ; « Plan de charge indisponible » ; « Planning indisponible » / « Aucune camionnette avec intervention sur la période ».
- **Hors ligne** : aucun. **Redondance** : « Ma tournée » existe aussi dans « Ma journée ».

### 2.8 Suivi GPS — `/planification/suivi-gps`

- **Fichier** : `SuiviGpsPage.jsx` (687 l.), `PageHeader` « Suivi GPS terrain ». **4 onglets** : Consentements, Carte live,
  Alertes géofence, Historique de présence. Boutons nommés lus : « Enregistrer un consentement », révocation par ligne, filtres
  d'alerte (4 : Tous types, Entrées, Sorties, Suivi interrompu), sélection de jour, de chantier, de type de franchissement, tracé
  d'un technicien. Texte d'aide légal (loi 09-08) en tête. Carte `leaflet` en chargement différé (VX186). Hors ligne : aucun.
  Qui : responsable, bureau.

### 2.9 Ma journée — `/ma-journee`

- **Fichier** : `pages/interventions/MaJourneePage.jsx` (771 l.). C'est **l'écran téléphone du technicien**.
- **Blocs de haut en bas** : en-tête (« Ma journée », date, bascule « Plein soleil », « Actualiser ») ; aide de première
  utilisation (`OnboardingTerrain`) ; bandeau « données hors ligne » daté (`DonneesHorsLigneBanner`) ; puce « Suivi actif » si une
  session est en cours ; carte météo du premier chantier (`MeteoTerrainCard`) ; widget « À faire aujourd'hui » (autres modules) ;
  carte des arrêts numérotés (`TourneeStops`, 220 px) ; liste des interventions du jour (cartes avec bouton téléphone et bouton
  itinéraire directs) ; bouton flottant « Photo rapide » (FAB).
- **Tirer pour actualiser** (`IndicateurTirerPourActualiser`), actualisation au retour au premier plan.
- **Fiche d'intervention** (bottom-sheet < 768 px) : titre client ; type + statut + ville ; **liste « Statut »** (voisins ±1) ;
  bouton compte-rendu PDF ; bandeau « Prochaine action » avec « Y aller » ; **12 onglets** icône + libellé (Prépa, Trajet,
  Sécurité, Fiche, Plan, Photos, N° série, Conso, Mémos, Réserves, Signature, Outils) ; panneaux montés une fois et gardés
  (`forceMount`) pour ne pas perdre la saisie.
- **États** : « Aucune intervention aujourd'hui » ; « Tournée indisponible — vérifiez la connexion » + « Réessayer » ;
  chargement « Chargement de vos interventions… ».
- **Hors ligne** : **le plus complet du module** (§4). Accord GPS bloquant avant la tournée (`ConsentementGpsBloquant`).
- **Absent** : les liens publics (suivi / rapport client) ne sont **pas** dans Ma journée, seulement dans `/interventions`
  onglet Outils.

### 2.10 Parc installé — `/parc`

- **Fichier** : `ParcInstallePage.jsx` (489 l.). Titre `h1` ; **2 vues** (Liste, Carte `leaflet`) ; recherche (« Rechercher (réf,
  client, ville)… ») + **7 listes de filtre** (ville, marque, puissance, année, régime 82-21, statut de dossier, garantie) ;
  tableau 8 colonnes (Référence, Client, Ville, Puissance, Type, Année, Garantie, Installateur) + 1 colonne d'actions ; vue
  enregistrée « Récents » ; « Exporter » (si droit) ; bouton « Rapport de production (estimé) » par ligne ouvrant une fenêtre
  (période en mois, production, tarif).
- **États** : squelette ; « Aucun système installé — Un chantier rejoint le parc dès qu'il atteint « Réceptionné » » ;
  « Aucun système géolocalisé ». Clic ligne : ouvre `InstallationDetail`. Hors ligne : aucun.

### 2.11 Atelier — `/atelier`

- **Fichier** : `AteliersPage.jsx` (1 248 l.). Atelier d'assemblage de kits. **3 modes** (`Segmented`) : Assemblage, Démontage,
  Rebuts. Boutons d'en-tête : « Actualiser », « Nouvel ordre ». Filtre statut. Liste d'ordres ; fiche d'ordre avec : composants
  (quantité modifiable, ajouter un composant), gamme d'étapes (case faite + durée réelle), contrôle qualité, notes, démarrer /
  terminer / annuler / clôturer (avec motif de forçage), PDF bon d'assemblage ; rebuts avec motif (7 motifs : casse, défaut,
  erreur, obsolète, périmé, vol, autre). Au moins 25 boutons dans le fichier. Aucun prix d'achat affiché (commentaire d'en-tête).
- **États** : « Aucun ordre d'assemblage / de démontage » ; « Aucun rebut sur la période » ; toasts d'erreur précis
  (« Démarrage impossible. », « Contrôle non enregistré. », …). Hors ligne : aucun.

### 2.12 Paramétrage des kits — `/atelier/kits`

- **Fichier** : `ParametrageKits.jsx` (400 l.), `MaitreDetail`. Liste de kits à gauche (bouton « Nouveau kit »), kit à droite avec
  **3 onglets** : Nomenclature, Gamme d'étapes, Contrôle qualité ; boutons Activer / Désactiver / Réactiver, suppression de ligne.
  Vide : « Aucun kit — Créez le premier kit d'assemblage ». Responsable / admin. Hors ligne : aucun.

### 2.13 Pages publiques

| Page | Contenu (lu) | États |
|---|---|---|
| `/intervention/:token` (`InterventionSuiviPublicPage`, 82 l.) | « Suivi de votre intervention » : statut, technicien, site, heure d'arrivée estimée ; aucun prix | « Chargement… » ; « Ce lien de suivi est introuvable ou a expiré — contactez-nous… » |
| `/intervention-rapport/:token` (`InterventionRapportPublicPage`, 138 l.) | « Compte-rendu d'intervention » : date, équipe, photos par phase, « Matériel posé », « Réserves », signature, PDF | « Ce lien est introuvable ou a été révoqué — contactez-nous… » |
| `/acte/:token` (`ActePublicPage`, 250 l.) | Acte du dossier contractuel : lecture du PDF (`PDF.js`), téléchargement, signature (nom tapé, signature au doigt `SignaturePad`, case « j'ai lu »), langue du lien (arabe de droite à gauche), empreinte du document | chargement / prêt / introuvable / panne avec « recharger » |

Tous trois sans login, sans menu (`usePagePublique.js`, états `loading | ok | invalide`). Le rapport peut être **coupé**
(« Couper le lien »), pas le lien de suivi. Hors ligne : aucun.

### 2.14 Pilotage des chantiers (reporting) — `/reporting/pilotage-chantiers`

`PilotageChantiersPage.jsx` (142 l.) : en-tête « Pilotage chantiers » ; **3 cartes KPI** (Taux de reprise post-MES, Chantiers en
retard, Tranches à facturer en attente, `KpiCard`) ; 3 tableaux : « Cycle time chantier par étape », « Chantiers en retard vs
date de pose prévue », « Tranches à facturer en attente ». Erreur : « Impossible de charger le pilotage chantiers. » 0 filtre,
0 période, 0 export lu. Responsable / admin.

### 2.15 « Mes chantiers » du portail client — `/portail/client/chantiers`

`PortailClientChantiers.jsx` (491 l.) : titre « Mes chantiers » ; une carte par chantier (référence, ville, date de création,
badge de statut) ; bouton « Voir le suivi » (chargement à la demande) qui déroule : jalons publiés (« Aucun jalon publié pour ce
chantier pour le moment. »), photos (« Aucune photo pour ce chantier pour le moment. »), « Essai de mise en service »,
« Mise en service », et pour le pompage « Relevés de ma pompe » avec un formulaire de saisie (bouton `enregistrer`). Vide :
« Aucun chantier — Vous n'avez aucun chantier pour le moment. » ; erreur : « Chantiers indisponibles ». Aucun prix (commentaire).
Hors ligne : aucun.

## 3. Fiche chantier : la carte complète

Source : `InstallationDetail.jsx::InstallationDetail` (2 104 l., le plus gros fichier de l'application côté chantiers).
Tiroir `Sheet` de 64 rem de large. Les poids sont des comptes de balises dans la plage de lignes indiquée (les composants
enfants ne sont pas comptés, sauf mention).

**En tête (toujours visible)** : titre « Chantier — <référence> » + pastille « Annulé » ; **bandeau d'alertes unique**
(`ChantierAlerts`, la plus grave visible, les autres dans un « +N alertes ») : chantier annulé (avec « Réactiver »), action
impossible, devis modifié (écart de quantités), nomenclature absente, « Prochaine action » ; puis la barre de **7 onglets**.

| # | Onglet | Section (ordre d'apparition) | Lignes | Poids |
|---|---|---|---|---|
| 1 | **Aperçu** (`apercu`) | « Prêt à poser ? » (verdict serveur, `ResumeApprovisionnement`, bouton « Voir le matériel ») | 1038-1053 | 1 bouton |
| | | « Liens » : chaîne Lead → Devis → Chantier → SAV (`OwnerChain`) + 3 boutons (Voir le devis, Voir le client, Voir le lead) | 1054-1097 | 3 boutons |
| | | Carte du calepinage retenu (`CalepinageRetenuCard`) | — | composant |
| | | Visite validée du chantier (`VisiteChantierBloc`) | — | composant |
| | | « Autour de ce chantier » (lien dossier réglementaire, si lié) | 1098-1111 | 1 bouton |
| | | **« Chantier »** : 6 champs en lecture seule (référence, raccordement, type, client, devis, technicien), statut (liste), adresse, ville, pose prévue, pose réelle, kWc, jours-homme estimés / réels, contact sur site, téléphone (+ appel), horaires, consignes d'accès, notes ; blocs de motifs (dérogation, acompte, réouverture) | 1112-1255 | 19 champs `Input` + 1 liste + 2 zones de texte (≈ 22 champs dont 6 lecture seule), 0 bouton propre |
| | | **« Dossier réglementaire (loi 82-21) »** : niveau de tension, puissance souscrite, régime, raccordement, statut du dossier (5 valeurs), référence, opérateur, 2 dates, case, « Joignez les pièces… » | 1256-1382 | 5 champs + 4 listes + 1 case + 2 boutons |
| 2 | **Jalons & gates** | « Parcours & jalons » : `ChantierGateTimeline` (étapes du cycle, gate, « avancer », recette IEC 62446-1 / pompage IEC 62253, réserves, pack de remise) | 1393-1397 (composant : 1 113 l.) | le plus lourd après la fiche |
| | | « Checklist d'exécution » : « Imprimer la checklist », indicateur de synchro, `ChantierChecklist` (cases, photo par étape, photo obligatoire bloquante) | 1398-1415 (composant 258 l.) | 1 bouton + cases |
| | | **« Mise en service »** : date, production test, tension, notes / PV ; « Enregistrer la mise en service » ; si industriel : « Prononcer la réception définitive » / « PV de réception définitive » | 1416-1479 | 4 champs + 1 zone + 3 boutons |
| 3 | **Matériel & BC** | `ChantierApprovisionnement` : 4 blocs « Besoin matériel » (+ « Commander les manques (N) »), « Bons de commande fournisseur du chantier », « Demandes d'achat », « Réservations » | 1480-1490 (composant 357 l.) | 1 bouton d'action + « Réessayer » |
| | | **« Équipements »** : réconciliation nomenclature / séries (« Nomenclature vs séries capturées »), tableau des équipements, édition / suppression | 1491-1630 | 5 boutons + 3 champs + 1 liste |
| 4 | **Photos** | « Photos & fichiers » : `ChantierPhotos` (3 phases Avant / Pendant / Après, déplacer entre phases, comparaison avant-après, densité compact / confortable, visionneuse, suppression avec confirmation) | 1631-1637 (composant 533 l.) | composant |
| 5 | **Interventions** | « Interventions » : « Créer les interventions standard », « Ouvrir la planification », tableau (Type, Prévue, Réalisée, Technicien, Compte rendu) avec Éditer / Enregistrer / Annuler l'intervention, **formulaire d'ajout** (Type, Date prévue, Technicien, Compte rendu, « Ajouter ») | 1638-1768 | 7 boutons + 5 champs + 3 listes |
| | | « Interventions récurrentes » (`RecurrencesInterventionSection`, 97 l.) | 1769 | composant |
| | | « Tickets SAV » : liste + création (type, champ, listes) | 1771-1849 | 2 boutons + 1 champ + 2 listes |
| 6 | **Documents & historique** | « Documents après-vente » : 8 boutons de PDF (PV de réception, bon de livraison, dossier de remise, attestations, …) désactivés tant que le PV n'est pas prêt, bouton de signature de livraison | 1852-1895 | 8 boutons |
| | | « Historique » : journal + champ de note | 1896-1925 | 1 bouton + 1 champ |
| 7 | **Contrats** | `ContratsChantier` (400 l.) : 4 actes (contrat, livraison, réception, quitus et garanties), éditeur d'acte (578 l.), signature à distance par lien WhatsApp (`ApercuWhatsAppDialog`), régénérer, signature papier | 1926-1930 (+ aperçu PDF modal 1990-2019) | 4 boutons dans la fiche + composants |

Poids global (balises comptées dans `InstallationDetail.jsx` seul) : environ 45 boutons, 40 champs de saisie, 13 listes
déroulantes, 4 zones de texte. Chaque onglet a son propre mécanisme d'enregistrement (Aperçu = « Mettre à jour » ; MES,
équipements, interventions, SAV, note = boutons locaux ; jalons = « avancer » ; contrats = par acte).

Particularités à retenir pour la maquette :
- Les **champs en lecture seule** sont rendus comme des champs de formulaire grisés (référence, client, devis, technicien),
  pas comme du texte : 6 sur 22.
- **Le statut du chantier se change dans un champ de formulaire** (liste « Statut ») *et* dans le stepper de l'onglet Jalons
  (« avancer ») *et* par glisser-déposer dans le Kanban : trois voies, trois niveaux de confirmation différents (§5).
- Le verdict « Prêt à poser ? » et la « Prochaine action » sont en haut, mais **servis par deux sources différentes** (verdict
  d'approvisionnement serveur, action suivante calculée côté client `actionSuivante`).
- Aucune section n'affiche l'argent du chantier (marge, coût réel, acompte reçu) en dehors des tranches à facturer du pilotage.
  Non lu : si un onglet des finances existe côté ventes pour le chantier.

## 4. Hors ligne : ce qui marche sans réseau

Source : `features/installations/offline/fieldOutbox.js`, `outbox.js`, `idbStore.js`, `OfflineSyncIndicator.jsx`, `public/offline.html`.

- **Opérations filées hors ligne** (`FIELD_OPS`, 11) : départ dépôt, check-in, retour, cocher matériel, cocher outil, n° de série,
  ligne de consommation, réserve, cocher sécurité, **signature client**, **cocher la checklist du chantier**. Rejeu automatique
  au retour du réseau (`useFieldOutbox`), idempotence par `client_op_id`, conflit serveur gardé en file (ACHT33).
- **Photos** : file binaire séparée dans IndexedDB (`BINARY_OPS` : `intervention.photo`, `visite.photo`), même badge.
- **Lecture** : « Ma journée » met en cache la tournée (`DonneesHorsLigneBanner`, « donnée datée »), le plan de pose du
  calepinage « lu hors ligne » (onglet Plan).
- **Ne marche pas hors ligne** : tout le bureau (liste, kanban, calendrier, planification, demandes d'achat, parc, atelier,
  contrats, fiche chantier, changement de statut de chantier, mise en service, compte-rendu PDF, liens publics).
- **Un seul indicateur** (`OfflineSyncIndicator`) : posé dans l'onglet Checklist de la fiche et dans les panneaux de capture ;
  non lu s'il est visible en tête de « Ma journée ».

## 5. Gestes les plus fréquents et nombre de touches aujourd'hui

Un « tap » = un clic / toucher. Les saisies de texte et les photos sont comptées comme 1 chacune ; l'ouverture de l'application
n'est pas comptée. Comptes faits en lisant le code, pas en jouant l'écran : ce sont des **minimums**.

### 5.1 Créer un chantier — **4 à 5 taps, hors de l'écran Chantiers**
`/chantiers` n'a aucun bouton de création. La seule voie visible : **Ventes → Devis → ligne du devis accepté → « Créer le chantier »**
(`pages/ventes/DevisList.jsx::handleChantier`, `installationsApi.createFromDevis`) ou, depuis le CRM, l'onglet Devis du dossier
(`features/crm/workspace/DevisTab.jsx` « 🏗 Créer le chantier »). Étapes : menu Ventes (1) → liste des devis (1) → recherche /
filtre du devis (1-2) → bouton de la ligne (1-2 selon menu de ligne) → arrivée directe sur la fiche (`/chantiers?id=`, CHT21).
`installationsApi.createInstallation` (chantier sans devis) existe mais **aucun écran ne l'appelle** (grep de `createInstallation`
dans `src/` hors tests : définition seule). La bannière « Nomenclature absente : … créé sans devis » prouve que de tels chantiers
peuvent exister (créés autrement : non lu). Création automatique à l'acceptation d'un devis côté serveur : non vérifié dans cette
lane (voir inventaire backend).

### 5.2 Planifier une intervention
- **Voie A (formulaire de la fiche)** : ouvrir le chantier (1) → onglet Interventions (1) → liste Type (2) → date (1-2) →
  liste Technicien (2) → « Ajouter » (1) = **8 à 9 taps**. L'heure de début n'est pas saisie ici.
- **Voie B (chaîne standard)** : onglet Interventions (1) → « Créer les interventions standard » (1) + ouverture du chantier (1)
  = **3 taps**, mais **seulement sur un chantier vierge** (bouton désactivé dès qu'il existe une intervention). Les dates et
  techniciens se règlent ensuite un par un (Voie A en édition : « Éditer » + 2 champs + « Enregistrer » = 4 taps par intervention).
- **Voie C (grille)** : Planification (1) → Calendrier techniciens (par défaut) → **glisser** la carte sur le technicien et l'heure
  (1 geste, au bureau uniquement ; **lecture seule sur téléphone**). Une intervention n'est pas *créée* ici, seulement déplacée.
- Il n'existe pas de bouton « nouvelle intervention » dans la grille de planification (aucun `Button` de création lu).

### 5.3 Voir où en est un chantier
- Depuis la liste : **0 tap** pour la synthèse globale (pastilles du funnel et « N pose(s) en retard » en tête de `/chantiers`) ;
  **1 tap** pour la carte kanban (statut, retard, % de checklist).
- Fiche : ouvrir (1) → **bandeau « Prochaine action » + « Prêt à poser ? »** immédiatement visibles = **1 tap** ; stepper détaillé
  = onglet Jalons (1 de plus) = **2 taps**. Pas de vue « tout le chantier en une page » : l'état est réparti sur 4 onglets
  (Aperçu, Jalons, Matériel, Interventions).

### 5.4 Finir une intervention sur téléphone (Ma journée)
Ouvrir la carte (1) → à chaque étape le bandeau « Prochaine action » propose « Y aller » (1 par saut d'onglet).
Séquence minimale lue (`NEXT_ACTION`, `prochaineAction`) :
1. Onglet **Photos** : photos obligatoires (au moins 1 tap de capture + validation par photo ; nombre fixé par le modèle) ;
2. Onglet **Signature** : « faire signer le client » (1 onglet + tracé + enregistrement = 3) ;
3. Onglet **Trajet** : « enregistrer le retour dépôt » (1 onglet + 1 bouton = 2) ;
4. Le statut **bascule seul** vers « Terminée » par les horodatages (EZ6, `MaJourneePage` l.127 et 278-312) ; la liste « Statut »
   reste pour les cas manuels (1 + 1 choix = 2 si besoin) ;
5. Onglet **Outils** : « confirmer le retour d'outillage » (1 onglet + 1 case par outil + 1 bouton) ;
6. Compte-rendu PDF : 1 bouton.
Total : **≈ 12 taps minimum** hors photos (+ 2 taps par photo) et hors saisies optionnelles (n° de série, consommé, mémos,
réserves). Le chemin est bon mais passe par **5 onglets sur 12** ; les 7 autres sont facultatifs mais visibles en permanence.
Le statut automatique s'annonce par un toast « Statut : <libellé>. » avec annulation 6 s (`MaJourneePage.jsx` l.299).

### 5.5 Envoyer le rapport au client
Interventions (1) → ouvrir l'intervention (1) → **onglet Outils, le 12ᵉ** (1) → « Générer le lien du compte-rendu » (1) →
« Copier » (1) = **5 taps**, puis **coller dans WhatsApp à la main** (hors ERP). **Il n'y a aucun bouton « Envoyer par WhatsApp »**
pour le rapport d'intervention : `InterventionLiensPublicsPanel.jsx` ne propose que Copier et Couper (aucune occurrence de
`wa.me` ni d'aperçu WhatsApp dans `features/installations` ni `pages/installations/*.jsx` hors contrats). À l'inverse, les **actes**
du dossier contractuel ont leur aperçu WhatsApp (`ContratsChantier.jsx`, `ApercuWhatsAppDialog`). Les liens ne sont pas
disponibles depuis « Ma journée » : le technicien sur site ne peut pas envoyer le rapport au client.

### 5.6 Voir le matériel manquant
- **Un chantier** : ouvrir la fiche (1) → l'onglet Aperçu montre déjà « Prêt à poser ? » ; le détail du manque est dans l'onglet
  **Matériel & BC** (1 de plus) = **2 taps** ; « Commander les manques (N) » = 2-3 taps de plus (cocher, bouton).
- **Tous les chantiers** : **aucun écran n'agrège les manques** entre chantiers. `/chantiers/approvisionnement` est une consultation
  de contrats / seuils (6 onglets) sans notion de manque ; `/chantiers/demandes-achat` liste des demandes, pas des manques. Un
  gérant doit ouvrir les fiches une à une.

## 6. Ce qui se répète ou se contredit entre écrans

1. **Trois façons de changer le statut d'un chantier, trois niveaux de garde différents** : liste « Statut » de la fiche (garde
   serveur, raisons de blocage + motif Directeur), stepper « avancer » de l'onglet Jalons (gates + motif d'acompte), glisser-déposer
   du Kanban (un seul pas à la fois, confirmation nommée seulement pour `installe`, `receptionne`, `cloture`). Les messages de refus
   sont reformulés à trois endroits (`raisonRefus`, `RaisonsBlocageGate`, `kb-recul-msg`).
2. **Deux façons de lire la fiche d'intervention, mêmes 12 onglets, deux listes d'onglets différentes** : `/interventions` (Détail,
   Préparation, Trajet, Sécurité, Fiche, Photos, N° série, Consommé, Mémos, Réserves, Signature, Outils) vs `/ma-journee` (Prépa,
   Trajet, Sécurité, Fiche, **Plan**, Photos, N° série, Conso, Mémos, Réserves, Signature, Outils). Libellés différents (« Consommé » /
   « Conso », « Préparation » / « Prépa », « N° série » ↔ valeur `serie` / `serials`), onglet Plan seulement sur téléphone, onglet
   Détail seulement au bureau.
3. **« Ma tournée » existe deux fois** : onglet de `/planification` et carte des arrêts de `/ma-journee` (composant partagé
   `TourneeStops`, mais deux points d'entrée).
4. **Deux calendriers de chantier sans lien** : le calendrier mensuel de `/chantiers` (pose prévue par chantier, glisser pour
   replanifier) et la grille technicien × heure de `/planification` (interventions). Aucun lien de l'un à l'autre ; la fiche chantier
   a seulement « Ouvrir la planification » (sans filtre).
5. **Les approvisionnements sont éclatés en quatre endroits** : onglet Matériel & BC de la fiche, `/chantiers/demandes-achat`,
   `/chantiers/approvisionnement`, `/chantiers/import` ; les Demandes d'achat sont aussi visibles dans la fiche (bloc « Demandes
   d'achat »). Deux vocabulaires : « BCF » (bon de commande fournisseur) et « Bons de commande fournisseur ».
6. **Quatre palettes de couleurs d'état sans lien avec la marque** : statuts du chantier, statuts d'intervention, pastilles de
   garantie (`WARRANTY` `success / warning / danger / neutral`), puces de calendrier ; seul le bouton primaire porte l'or de la marque.
7. **Densité très inégale** : fiche chantier ≈ 45 boutons / 40 champs vs Pilotage 0 bouton ; Atelier ≥ 25 boutons dans un seul
   fichier de 1 248 lignes ; Approvisionnement 0 écriture. Les écrans `PageHeader` (GPS, kits, import, approvisionnement) et les
   écrans à `<h2>` / `<h1>` nu (chantiers, interventions, parc, atelier, planification) n'ont **pas le même en-tête** : `h2` pour
   Chantiers et Planification, `h1 page-title` pour Parc, Atelier, `h1 text-xl` pour Demandes d'achat, `h1 text-lg` pour Ma journée.
8. **Deux familles d'états vides** : `EmptyState` avec icône et action (Parc, Ma journée, Planification) vs texte brut (`Hint` dans
   la fiche, « Aucune intervention. », « Aucun fichier. »).
9. **Contradiction d'accès** : Parc installé, Atelier et Demandes d'achat n'ont aucune restriction de rôle dans `routes` mais le
   menu les liste pour les 3 rôles ; seules Approvisionnement, Import, Suivi GPS et Kits sont réservées responsable / admin.
   Tester ce que voit un technicien sur `/parc` et `/atelier` : non lu.
10. **Création de chantier hors du module** (Ventes / CRM) alors que tout le reste du cycle est dedans ; **envoi du rapport au client
    caché dans le 12ᵉ onglet du bureau** et absent du téléphone ; **le seul vrai « envoi WhatsApp » du module est dans Contrats**.
11. **Terminologie** : « Chantier » (fiche), « Installation » (code, `installationsSlice`, `InstallationDetail`), « Système installé »
    (Parc), « Dossier » (import, réglementaire, contractuel) — trois sens du mot « dossier ».
12. **Ce qui est déjà bien et à garder** : bandeau d'alerte unique avec « +N » ; « Prochaine action » (fiche et Ma journée) ;
    verdict serveur « Prêt à poser ? » ; annulation 6 s après chaque glissement ; refus affichés avec la raison ; panneaux de
    saisie gardés montés en terrain ; file hors ligne unique avec un seul badge ; pas de prix d'achat côté terrain ni client.

## 7. Limites de cette lane

Non lu en détail : le corps de `ActeEditeur.jsx`, `ContratsChantier.jsx` (hors noms de boutons), `RecettePompageDialog.jsx`,
`SuiviImport.jsx` (champs), `GpsTrackingToggle.jsx`, `ParametrageKits.jsx` (champs), le fond de `ChantierGateTimeline.jsx`
(recette, réserves), `ChantierPhotos.jsx` (hors constantes), `ReprendreValeursAttendues.jsx`, `SignatureLivraisonDialog.jsx`.
Non ouvert dans un navigateur : aucune capture, aucun contraste mesuré, aucun test lancé. Les comptes de boutons / champs sont des
comptes de balises par plages de lignes (script de comptage ad hoc), donc approximatifs à ± 10 %. Le backend (création automatique
du chantier, droits réels du technicien) relève des autres lanes d'inventaire.
