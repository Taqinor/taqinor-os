# I3 - Analyse des trois tâches principales du module Reporting

> **Avertissement.** Personne n'a pu ouvrir l'écran dans cette session. Tout ce qui suit est lu dans le code (branche `l5-reporting/campagne`, base 6376250d). Aucun test ni serveur n'a été lancé. Les temps d'attente, la position réelle à l'écran et le défilement sont des estimations ou « non établi ».

## Conventions

- Poste de bureau sauf mention « téléphone ».
- « Clic » = clic ou toucher. « Appels » = appels API lus dans le composant au chargement, hors coque (cloche, pastilles) et hors pagination des listes.
- Connexion (commune aux trois tâches) : 2 champs, 1 clic, arrivée sur le portail `/apps` (`frontend/src/lib/apps/landing.js::resolveLandingFromAuth`), sauf préférence « dernier module » ou compte mono-app.
- Une tuile du portail ouvre la première entrée permise de l'app, ou la reprise si la préférence est « toujours » (`frontend/src/pages/home/HomeMenu.jsx::HomeMenu`).
- Changer d'app est compté 2 clics (retour au portail, puis tuile). Un éventuel sélecteur d'app plus court n'a pas été lu.

## Tâche 1 - Le regard du matin du fondateur : « où en est l'affaire ? »

### Pas (bureau)

| n° | Geste | Écran `fichier::symbole` | Coût et ce qu'il faut retenir |
|----|-------|--------------------------|-------------------------------|
| 0 | Se connecter | portail `/apps` | 2 champs, 1 clic |
| 1 | Tuile « Tableau de bord » | `frontend/src/pages/Dashboard.jsx::Component` | 1 clic. 11 appels (prise en main, 7 listes, quote-to-cash x2, reporting) + jusqu'à 9 widgets. Les listes (dont TOUS les devis) sont chargées page par page. |
| 2 | Lire le bandeau du jour, le CA 6 mois, les factures en retard, l'encours, les chantiers | idem | Défilement probable (plus de 10 blocs empilés). À retenir : « CA » = encaissé HT par mois d'ÉMISSION ; encours = TTC calculé dans le navigateur ; « chantiers en cours » = tous les non annulés. |
| 3 | Descendre à la carte « Conversion devis -> signé » | idem | Défilement. Devis envoyés et signés de la société sur 12 mois, période non écrite sur la carte. |
| 4 | Retour portail, tuile « Analyse » | `frontend/src/pages/Reporting.jsx::Component` | 2 clics. 4 appels. Prévision pondérée (tout l'historique), CA encaissé (tout l'historique, HT), En attente (HT), créances 10 premiers (TTC). |
| 5 | Menu « Balance âgée » | `frontend/src/pages/reporting/BalanceAgeePage.jsx::BalanceAgeePage` | 1 clic, 1 appel. Tranches 0-30/31-60/61-90/90+, différentes de celles du tableau de bord (à venir/0-30/31-60/60+). |
| 6 | Menu « Rapports », saisir « Du » et « Au » | `frontend/src/pages/Rapports.jsx::Component` | 1 clic, 2 dates (environ 16 frappes), environ 11 appels puis rechargement. Devis par statut de la période ; « CA signé » du mois dans « Attribution des leads » (total en pied, « DH » sans HT ni TTC). Défilement. |
| 7 | Retour portail, tuile « Ventes », menu « Encaissements », champ « Du » | `frontend/src/pages/ventes/PaiementsPage.jsx::PaiementsPage` | 3 clics, 1 date. Total encaissé du mois (paiements rejetés exclus). |
| 8 (option) | Détail chantiers : menu Analyse « Pilotage chantiers » | `frontend/src/pages/reporting/PilotageChantiersPage.jsx` | Changement d'app + 1 clic. Contenu non relu. |

**Total bureau (sans l'option)** : 5 écrans dans 3 apps, environ 11 clics, 5 champs (2 de connexion, 3 dates), environ 16 à 24 frappes hors mot de passe, au moins 28 appels API hors widgets et pagination.

### Téléphone

| n° | Geste | Écran | Coût |
|----|-------|-------|------|
| 1 | Connexion, tuile « Tableau de bord » | `Dashboard.jsx::Component` redirige vers `/mobile/cockpit` (`features/offlinesync/mobile/mobileHome.js::mobileHomeAction`, route par `backend/django_core/authentication/selectors.py::default_mobile_home_route`) | 2 clics en tout |
| 2 | Lire « Chiffres clés - Ce mois-ci » | `frontend/src/features/offlinesync/mobile/CockpitHome.jsx::CockpitHome` | 4 chiffres : CA du mois, pipeline pondéré, factures en retard (NOMBRE, toutes périodes), chantiers en cours (statut `en_cours` seulement) |

Absents du téléphone : devis envoyés et signés, montant impayé, encaissements, choix de période, lien depuis un chiffre vers sa liste.

### Définitions qui obligent à recouper

- **« CA du mois » / « CA 6 mois »** : part HT des paiements, rangée au mois d'émission de la facture, factures émises sur environ 12 mois (`backend/django_core/apps/reporting/views.py::_ca_mensuel`, `_ht_encaisse`). Ce n'est ni le facturé du mois ni l'encaissé du mois.
- **« Encaissé »** de Quote-to-cash : TTC, par date de paiement, 12 mois par défaut (`apps/ventes/selectors_facturation.py::kpis_q2c_periode`).
- **Impayés** : « En attente de paiement » de `/reporting` est HT ; la table « Créances » du même écran est TTC (10 clients) (`views.py::dashboard`).
- **Chantiers en cours** : tous les non annulés sur le bureau (`Dashboard.jsx::chantiersActifs`) ; statut `en_cours` sur le téléphone.

### Frictions

- **Bloquant** : aucun écran ne réunit CA, devis envoyés/signés, encaissements, impayés, pipeline, chantiers et alertes. Le fondateur garde de tête des chiffres aux définitions différentes.
- **Bloquant** : « devis envoyés et signés CE MOIS, société » n'existe sur aucune carte d'accueil (« Mes chiffres » = les siens ; « Conversion » = 12 mois). Il faut Rapports et deux dates, et le filtre porte sur les devis créés dans la période, classés par statut actuel (`apps/reporting/reports.py::sales_report`).
- **Bloquant (à mesurer)** : le tableau de bord charge tous les devis avant de les compter (`features/ventes/store/ventesSlice.js::fetchDevis` sans requête). Le commentaire voisin (`chargerPageDevis`) dit qu'en production cela pesait environ 48 Mo et que l'écran Devis ne s'ouvrait jamais. Poids et durée actuels non mesurés.
- **Pénible** : « CA encaissé » porte l'aide « Factures payées » alors qu'il inclut émises et en retard (`Reporting.jsx::Component`, `views.py::_STATUTS_CA`). Son lien filtre les factures payées seulement.
- **Pénible** : « Devis acceptés » et « Factures émises » sont libellés « 6 derniers mois » sans filtre de date (`Dashboard.jsx::Component`).
- **Pénible** : le tableau de bord ne montre pas le pipeline en montant ; il faut aller sur `/reporting`.
- **Mineur** : `/reporting` n'a aucun filtre de date en tête ; la prévision passe avant les chiffres clés.

## Tâche 2 - Une commerciale vérifie SES chiffres

### Droits

- Rôle système « Commercial » : `ventes_voir/creer/modifier/valider/pdf/export`, `reporting_voir` sans `reporting_export`, portée « soi », sans `users_voir` (`backend/django_core/apps/roles/permissions_registre.py::COMMERCIAL_PERMISSIONS`). Palier de menu « normal » (`authentication/role_tiers.py::tier_for_role_fields`).
- Son menu « Analyse » se réduit à **Balance âgée**, **Quote-to-Cash** et **Approbations** : les deux premières passent par la permission seule (`router/moduleGating.js::estAutoriseEntree`, `permRepliPalier`), les autres entrées exigent responsable ou admin (`features/reporting/module.config.jsx::config`).
- `/reporting`, `/reporting/commercial` : fermés. `/rapports` : absent de son menu, mais la route n'a aucune garde de rôle (adresse tapée à la main).

### Pas (bureau)

| n° | Geste | Écran `fichier::symbole` | Coût et ce qu'il faut retenir |
|----|-------|--------------------------|-------------------------------|
| 0 | Se connecter | `/apps` | 2 champs, 1 clic |
| 1 | Tuile « Tableau de bord » | `Dashboard.jsx::Component` | 1 clic, mêmes chargements que la tâche 1 |
| 2 | Lire la carte « Mes chiffres » | `frontend/src/pages/crm/leads/CrmInsightsPanel.jsx::MesChiffresCard` | Mois courant : devis envoyés, acceptés, taux, « CA signé », objectifs (nom et % seulement). Position sous le bandeau, les approbations et les tâches : défilement possible. |
| 3 | Pour une autre période : retour portail, tuile « Analyse » (arrive sur Balance âgée), menu « Quote-to-Cash » | `frontend/src/pages/reporting/QuoteToCashPage.jsx::QuoteToCashPage` | 3 clics, 4 appels. 12 derniers mois figés, aucun sélecteur de période. |
| 4 | Pour voir quels devis : tuile « Ventes », menu « Devis », filtre de statut | `frontend/src/pages/ventes/DevisList.jsx` | environ 4 clics. Aucun filtre par mois relevé dans les passages lus. |

**Total** : mois courant = 1 écran, 2 clics, 2 champs, environ 11 appels. Autre période = impossible avec une période choisie, par son menu.

### Téléphone

`/dashboard` la redirige vers `/mobile/commercial` (`default_mobile_home_route`, `Dashboard.jsx::Component`). Cet accueil montre relances, rendez-vous et boutons de création, **aucun chiffre à elle** (`features/offlinesync/mobile/CommercialHome.jsx`). « Mes chiffres » devient inaccessible au téléphone par le chemin normal ; il reste Quote-to-Cash (12 mois).

### Voit-elle seulement les siens ?

| Chiffre | Périmètre lu | Ancre |
|---------|--------------|-------|
| Devis envoyés/acceptés/taux (« Mes chiffres ») | les devis qu'elle a CRÉÉS (pas ceux de son lead créés par un autre) ; période sur `date_envoi` | `apps/ventes/selectors.py::devis_envoyes_periode` |
| « CA signé » | calcul navigateur : devis `accepte`, créés par elle, **datés de la création** et non de l'acceptation, montant TTC non écrit | `Dashboard.jsx::mesChiffresDuMois` |
| Quote-to-Cash, devis | sa portée (créés par elle ou sur ses leads) ; collègues nommés sans montant | `apps/ventes/dashboard_view.py::dashboard_quote_to_cash` |
| Quote-to-Cash, « Facturé » / « Encaissé » | factures CRÉÉES par elle : une facture émise par un autre sur son devis ne compte pas | `selectors_facturation.py::kpis_q2c_periode` |
| Prévision d'encaissement, Balance âgée | portée du rôle | `apps/ventes/insights_view.py::cash_flow_forecast`, `apps/facturation/recouvrement.py::factures_dues_qs` |
| **« Analyse de facturation » (même écran)** | **TOUTE la société** : mois x client x statut, HT et TTC, brouillons inclus | `apps/ventes/selectors_facturation.py::analyse_facturation` (aucun filtre de portée), `insights_view.py::analyse_facturation_view` (garde `IsResponsableOrAdmin`, qu'elle passe par ses codes d'écriture) |

La dernière ligne est un **constat de correction à transmettre à la session desk** (fichiers `ventes`) : un rôle à portée « soi » lit la facturation de tous les clients. Lu dans le code, non exécuté.

Commission : aucune voie pour elle (`apps/reporting/insights.py::commissions`, admin seul). Objectif : le pourcentage seul, sans cible ni réalisé ni période (`MesChiffresCard`).

### Frictions

- **Bloquant** : pas de « mois dernier » ni de période au choix sur ses chiffres.
- **Bloquant (téléphone)** : aucun chiffre personnel sur son accueil.
- **Bloquant (correction)** : « Analyse de facturation » non bornée à sa portée.
- **Pénible** : deux écrans, deux périodes (mois / 12 mois), deux définitions du « signé » ; elle ne peut pas les raccorder.
- **Pénible** : « CA signé » rangé à la date de création : un devis créé en décembre et signé en janvier manque en janvier.
- **Pénible** : objectif sans cible ni reste à faire ; commission invisible.
- **Pénible** : sa tuile « Analyse » ouvre sur la Balance âgée, pas sur ses résultats.
- **Mineur** : le bouton « Exporter » de la Balance âgée lui est proposé alors que le serveur exige `reporting_export` (`BalanceAgeePage.jsx::BalanceAgeePage`, `apps/reporting/balance_export.py`) : refus après le clic. Même cas, en silence, sur `/rapports` (`Rapports.jsx`, `.catch` vide).

## Tâche 3 - L'export pour le comptable (un mois)

Aucun rôle « Comptable » n'existe (`permissions_registre.py`) : c'est le directeur, l'administratrice ou le responsable qui exporte puis envoie.

### 3a. Ventes, factures, TVA

| n° | Geste | Écran `fichier::symbole` | Coût |
|----|-------|--------------------------|------|
| 1 | Connexion, tuile « Ventes », menu « Factures » | `frontend/src/pages/ventes/FactureList.jsx` | 3 clics ; toutes les factures chargées + KPI (au moins 2 appels) |
| 2 | « Exporter » puis « Journal comptable... » | idem, `factureList/ComptaDialogs.jsx` | 2 clics |
| 3 | Changer le mois (défaut : mois COURANT, donc à changer chaque fois pour clôturer le mois passé) | `factureList/useFactureCompta.js` | 1 champ, environ 6 frappes |
| 4 | « Télécharger » | `apps/ventes/journal_view.py::journal_ventes` | 1 clic, 1 fichier xlsx |

**Total** : 6 à 7 clics, 1 champ. Droit `ventes_export`.

Contenu (`apps/ventes/exports.py::export_journal_ventes`) : feuille « Journal des ventes » (Facture, Date, Type, Client, ICE client, Désignation, Qté, P.U. HT, Total HT, TVA %, Montant TVA, Total TTC ; une ligne par ligne de facture, avoirs en négatif) et feuille « Résumé TVA » (taux, base HT, TVA, TTC, total). Factures émises, payées, en retard, par `date_emission`.

Variante « Export comptable... » : deux dates (défaut : 1er du mois courant à aujourd'hui), xlsx + csv, mêmes colonnes. La présentation grand-livre existe au serveur (`export_comptable?layout=grand-livre`) mais l'écran ne l'envoie jamais.

### 3b. Encaissements

Aucun export des paiements dans `apps/ventes/exports.py` (aucune occurrence de « paiement »), aucun bouton sur `PaiementsPage.jsx`. Chemin : tuile « Ventes », menu « Encaissements », dates « Du » et « Au » (2 champs), puis **recopier chaque ligne à la main**.
Détour possible, admin seul : export générique de l'objet « Paiements » (`/parametres/export`, `apps/dataimport/export_registry.py`). Colonnes lisibles et filtre de période : non établis (aucun filtre de date vu dans le registre).

### 3c. Balance âgée

Tuile « Analyse », menu « Balance âgée », « Exporter » : 3 clics après connexion, 2 appels. Colonnes : Client, 0-30 j, 31-60 j, 61-90 j, 90+ j, Total dû (`apps/reporting/balance_export.py`). Ni date d'arrêté (ni dans le fichier ni dans son nom `balance-agee.xlsx`), ni choix de date, ni détail par facture, ni ICE ; la tranche 0-30 contient le non échu.

### 3d. Les autres boutons « Excel » (pièges)

| Bouton | Ce qu'il sort | Ancre |
|--------|---------------|-------|
| Factures > « Exporter Excel » | Référence, Client, Statut, Échéance, Émise le : **aucun montant** ; toutes les factures chargées, filtres de l'écran ignorés | `apps/dataimport/exports_view.py::_factures_rows`, `FactureList.jsx` (`factures.map(f => f.id)`) |
| Reporting > « Exporter Excel » | résumé de 3-4 indicateurs + 10 créances, sans période | `apps/reporting/views.py::dashboard` |
| Rapports > Ventes | étapes du tunnel et nombre de leads seulement | `apps/reporting/reports.py::sales_report` |

### Ce que le comptable marocain devrait ressaisir ou reconstituer

- Les encaissements (date, montant, mode, facture réglée, référence) : tout.
- L'échéance et l'état de règlement de chaque facture : absents du journal ; à raccorder par référence avec l'export sans montants.
- IF / RC du client : absents (seul l'ICE figure).
- TVA : le résumé est calculé à la **date d'émission**. Si la société déclare sur les encaissements (à confirmer avec le comptable, règle fiscale non vérifiée ici), il faut recalculer la TVA du mois à partir des paiements.
- TVA déductible sur achats : aucun export trouvé dans les routes lues, non établi.
- Envoi : les envois programmés ne couvrent que les rapports Ventes/Stock/Service, quotidiens ou hebdomadaires (`Rapports.jsx`), pas le journal mensuel.

### Frictions

- **Bloquant** : pas d'export des encaissements.
- **Bloquant** : TVA en base « émission » seulement (à confirmer selon le régime).
- **Pénible** : le mois par défaut est le mois courant ; les exports sont répartis entre deux apps et trois écrans.
- **Pénible** : trois boutons « Excel » au contenu inattendu.
- **Pénible** : balance âgée sans date d'arrêté ni détail.
- **Mineur** : grand-livre disponible au serveur mais pas à l'écran.

## Les 10 frictions les plus coûteuses (toutes tâches)

| Rang | Friction | Tâche | Ancre |
|------|----------|-------|-------|
| 1 | « Analyse de facturation » montre toute la société à un rôle borné à soi (correction, à transmettre au desk) | 2 | `apps/ventes/selectors_facturation.py::analyse_facturation` |
| 2 | Pas d'export des encaissements : ressaisie complète chaque mois | 3 | `apps/ventes/exports.py` |
| 3 | Regard du matin éclaté : 5 écrans, 3 apps, rien ne réunit l'essentiel | 1 | `Dashboard.jsx::Component`, `Reporting.jsx::Component` |
| 4 | Mêmes mots (CA, encaissé, impayés, chantiers en cours) avec des formules, des bases HT/TTC et des périodes différentes : recoupement de tête | 1, 2 | `views.py::_ca_mensuel`, `Dashboard.jsx::ageBalance`, `::chantiersActifs` |
| 5 | Devis envoyés/signés du mois de la société : aucune carte ; Rapports + deux dates | 1 | `Rapports.jsx::Component` |
| 6 | Tableau de bord qui charge tous les devis et toutes les listes avant de compter (durée à mesurer) | 1, 2 | `ventesSlice.js::fetchDevis` |
| 7 | Au téléphone : commerciale sans aucun chiffre ; fondateur sans devis, montant impayé ni encaissements | 1, 2 | `CommercialHome.jsx`, `CockpitHome.jsx::CockpitHome` |
| 8 | Commerciale : ni mois dernier ni période, objectif sans cible, pas de commission | 2 | `MesChiffresCard`, `QuoteToCashPage` |
| 9 | « Exporter Excel » des factures sans aucun montant et sans respecter les filtres | 3 | `exports_view.py::_factures_rows` |
| 10 | Libellés trompeurs sur la période ou le contenu (« 6 derniers mois », « Factures payées », conversion sans période) | 1 | `Dashboard.jsx::Component`, `Reporting.jsx::Component` |

## Non établi sans l'écran

- Position réelle des blocs, hauteur de défilement, ce qui est visible sans défiler (bureau et téléphone).
- Durée de chargement du tableau de bord et des listes ; nombre réel de requêtes avec pagination et widgets.
- Sélecteur d'app éventuel permettant de passer d'une app à l'autre en 1 clic.
- Si la redirection téléphone a lieu avant ou après le lancement des chargements du tableau de bord.
- Si l'utilisateur peut désactiver lui-même l'accueil mobile.
- Comportement réel du compte Commercial sur Quote-to-Cash (droits lus, non exécutés).
- Lisibilité des fichiers Excel produits (formats de nombres, largeurs, en-têtes).
- Champ de date sur lequel le filtre Du/Au de l'attribution porte (CRM non relu).
- Droits et réglages réels des comptes de la société (rôles personnalisés possibles).
