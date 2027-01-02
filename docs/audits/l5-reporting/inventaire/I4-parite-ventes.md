# I4 — Parité des chiffres Reporting / Ventes (devis, factures, paiements)

Lu sur la branche `l5-reporting/campagne` (HEAD 6376250d). Lecture de code seule : aucun test lancé, aucune donnée réelle
interrogée, aucun code modifié. Les exemples chiffrés sont **construits** à partir des formules lues, pas relevés en base.

Règle contrôlée : un chiffre que Reporting montre sur les devis, factures ou paiements est égal à celui des écrans Ventes
pour le même périmètre.

**Verdicts** : ÉGAL PAR CONSTRUCTION (même fonction) ; ÉGAL PAR DÉFINITION (deux calculs, même règle : risque de dérive) ;
DIVERGENT ; SANS ÉQUIVALENT côté Ventes ; NON ÉTABLI.

**Abréviations** (serveur sous `backend/django_core/apps/`, écrans sous `frontend/src/`)
- R/ = `reporting/` ; V/ = `ventes/` ; F/ = `facturation/` ; `selectors_facturation` = `ventes/selectors_facturation.py`.
- Q2C = `pages/reporting/QuoteToCashPage.jsx`, servi par `V/dashboard_view.py::dashboard_quote_to_cash`. L'écran est dans
  le périmètre Reporting, le calcul dans celui de Ventes.
- « en vigueur » = `V/selectors.py::devis_signes_en_vigueur` ; « en jeu » = `V/selectors.py::devis_en_jeu` (`is_active`).
- « portée » = part visible selon le rôle : `R/services.py::borner_portee` (devis : auteur OU responsable du lead ;
  factures : `created_by`).
- « dû » = `Facture.montant_du` (TTC + notes de débit − payé − retenues − avoirs − abandons, jamais négatif) ;
  « exigible » = `Facture.montant_exigible` (dû moins la retenue de garantie non libérée).
- Filtre société : présent dans chaque calcul ci-dessous (`company=` ou `_co`), donc non répété.

## 1. Tableau

### A. Argent : facturé, encaissé, dû

| n° | Chiffre et écran Reporting | Définition Reporting + ancre | Source | Équivalent Ventes + ancre | Verdict | Clause qui diverge + exemple |
|---|---|---|---|---|---|---|
| 1 | « CA encaissé » (indice « Factures payées ») — `pages/Reporting.jsx`, lien `/ventes/factures?statut=payee` | Σ part **HT** de `montant_paye`, factures émise / en retard / payée, **depuis toujours** — `R/views.py::dashboard` | local : `R/metriques_ca.py::ca_encaisse_ht` | « Encaissé ce mois » — `pages/ventes/FactureList.jsx`, `selectors_facturation::kpis_factures` : **TTC**, par `date_paiement`, mois en cours | DIVERGENT | HT/TTC, période, champ de date ; l'indice est faux. Facture émise 12 000 TTC, payée à moitié : la tuile compte 5 000 alors que la liste « payées » ouverte par le lien ne la contient pas |
| 2 | « En attente de paiement » (indice « Émises + en retard »), lien `?statut=en_retard` | Σ part **HT** du dû, reliquat des factures PAYÉES compris — `R/views.py::_ca_attente_ht` | local, sur `Facture.montant_du` | « Total dû » — `FactureList.jsx`, `kpis_factures.total_du` : **TTC**, sans les PAYÉES | DIVERGENT | HT/TTC surtout ; le reliquat des PAYÉES est nul en régime normal (`V/domain/encaissements.py::recalculer_statut_paiement`). Une facture de 12 000 TTC due : 10 000 ici, 12 000 là-bas. Le lien ouvre les seules factures en retard |
| 3 | « CA mensuel » (série « CA HT », 12 mois) — `Reporting.jsx` et accueil `pages/Dashboard.jsx` | part HT de l'**encaissé**, rangée au mois d'**émission** de la facture — `R/views.py::_ca_mensuel` | local | « Encaissé ce mois » (n° 1) et « Encaissé » de Q2C : par `date_paiement` | DIVERGENT | Champ de date + HT/TTC. Facture de novembre payée 12 000 TTC en décembre : Ventes +12 000 en décembre ; Reporting +10 000 en **novembre**, 0 en décembre. Le mois passé change donc après coup |
| 4 | « CA du mois » — `features/offlinesync/mobile/CockpitHome.jsx` | dernier point de la série n° 3 | `R/views.py::_ca_mensuel` | « Encaissé ce mois » (n° 1) ou « Facturé » Q2C | DIVERGENT | Comme le n° 3 ; en début de mois il affiche presque 0 même si de gros règlements arrivent |
| 5 | CA facturé HT / TTC, panier moyen — métriques des tableaux de bord | net d'avoirs, `date_emission`, émise / payée / en retard — `R/metriques_ca.py::ca_ht`, `::ca_ttc`, `::panier_moyen` | local ; libellés de `semantic/management/commands/seed_metriques.py::METRIQUES_COEUR` | « Facturé » — Q2C, `selectors_facturation::kpis_q2c_periode` : TTC **brut d'avoirs** | DIVERGENT | Avoirs : D-ASOC-5 = net d'avoirs « partout ». 11 000 TTC facturés, avoir 3 000 : 8 000 dans la métrique, 11 000 dans Q2C. **Reporting est conforme, Q2C non** |
| 6 | « Encaissé HT » — métrique | part HT du payé, par date d'**émission** — `R/metriques_ca.py::encaisse_ht` | local | « Encaissé » Q2C : TTC, par `date_paiement` | DIVERGENT | Comme le n° 3 |
| 7 | Signé / facturé / encaissé HT — carte de l'assistant | `R/views_assistant.py::ca_trois_chiffres` : HT, période obligatoire, portée | `R/metriques_ca.py::ca_signe_ht`, `::ca_facture_ht_periode`, `::encaisse_ht` | « Facturé » / « Encaissé » Q2C | DIVERGENT | Encaissé : comme le n° 6 ; facturé : comme le n° 5. HT est écrit, donc l'écart de taxe se lit |
| 8 | « Facturé » — Q2C | Σ `total_ttc` brut, émise / payée / en retard, `date_emission` — `kpis_q2c_periode` | sélecteur Ventes | liste Factures (`total_ttc` par facture) | DIVERGENT | Contre D-ASOC-5 (n° 5). La tuile ne dit ni TTC, ni brut, ni la période |
| 9 | « Encaissé », « DSO » — Q2C | paiements non rejetés + escompte, `date_paiement` ; DSO = encours ÷ facturé × jours — `kpis_q2c_periode` | sélecteur Ventes | « Encaissé ce mois » `kpis_factures` ; total de `PaiementsPage.jsx` | ÉGAL PAR DÉFINITION | Même mois, sans avance : égal. Une avance sans facture est comptée par Q2C (rôle « tout ») mais pas par `kpis_factures` (`facture__in`). Le DSO hérite du facturé brut (n° 8) |
| 10 | « Analyse de facturation » — Q2C | tout sauf ANNULÉE — `selectors_facturation::analyse_facturation` | sélecteur Ventes | « Facturé » de la **même page** | DIVERGENT | **Brouillons comptés** dans le total, brut d'avoirs, portée du rôle non appliquée (D-ALEC-2). Brouillon de 50 000 TTC : compté ici, pas dans la tuile « Facturé » au-dessus |
| 11 | « Prévision d'encaissement » — Q2C | dû > 0, émise + en retard, tranches sur `date_echeance` brute — `V/insights_view.py::cash_flow_forecast` | vue Ventes | « Total dû » `kpis_factures` | ÉGAL PAR DÉFINITION | Même population pour le total ; les tranches ignorent l'échéance de repli à 30 jours |
| 12 | « Créances » (10 premiers clients) — `Reporting.jsx` | Σ dû TTC, émise + en retard — `R/views.py::dashboard` | local | « Balance âgée » par client — `F/recouvrement.py::balance_agee` (`::factures_dues_qs`, `::_facture_due_rows`) | DIVERGENT | Reporting garde les factures contestées, exclues des relances, ou dues seulement par retenue de garantie. Client avec une facture contestée de 20 000 : 20 000 ici, absent de la balance âgée |
| 13 | « Retard max » des créances | aujourd'hui − `date_echeance` **brute**, calcul local — `R/views.py::dashboard` | local | `Facture.jours_retard` (repli à 30 jours, échéance exigible) | DIVERGENT | Facture sans échéance émise il y a 60 jours : aucun retard ici, 30 jours côté Ventes |
| 14 | Balance âgée, écran `BalanceAgeePage.jsx` | `/ventes/balance-agee/` — `F/recouvrement.py::balance_agee` | la vue Ventes elle-même | même route | ÉGAL PAR CONSTRUCTION | — |
| 15 | Balance âgée, export Excel | `R/balance_export.py::balance_agee_rows` | `_facture_due_rows`, puis tranches **recopiées** | n° 14 | ÉGAL PAR DÉFINITION | Dérive possible : tranches écrites deux fois, et import d'une fonction privée de `apps.ventes.recouvrement` au lieu d'un sélecteur |
| 16 | Alerte « encours échu » | tranches 31–60, 61–90 et 90+ de la balance âgée — `R/kpi_alertes.py::_compute_encours_echu_total` | `balance_agee` | « En retard » — `kpis_factures.total_en_retard` (exigible, dès le 1er jour) | DIVERGENT | Facture de 30 000 en retard de 10 jours : 30 000 « En retard » à l'écran, 0 dans l'alerte |
| 17 | Rapports sur mesure, classeur, envois planifiés — factures : « Montant payé », « Reste dû » | payé = seuls paiements ENCAISSÉ ; reste dû = `total_ttc` − payé — `V/bi_datasets.py::factures_queryset` | jeu de données Ventes lu par `R/rapport_builder.py`, `R/classeur.py`, `R/scheduled_reports.py` | « Total dû », dû de la fiche — `Facture.montant_du`, `montant_paye` | DIVERGENT | **Ignore** avoirs, notes de débit, retenues, abandons, escompte et avances ventilées ; brouillons et annulées compris ; peut être négatif. Facture ouverte de 12 000, avoir partiel de 3 000 : 9 000 dus à l'écran, **12 000 dans le rapport** ; soldée par un avoir total (donc PAYÉE) : 0 contre 12 000 |
| 18 | Mêmes outils — factures « Échue » | `date_echeance` brute < aujourd'hui, hors payée et annulée — `factures_queryset` (`echue_bool`) | idem | `Facture.jours_retard`, onglet « en retard » | DIVERGENT | Compte les brouillons ; ignore l'échéance de repli à 30 jours et la retenue de garantie |
| 19 | Mêmes outils — factures, totaux HT / TTC | tous statuts, brut d'avoirs — `factures_queryset` | idem | « Facturé » (n° 5, n° 8) | DIVERGENT | Sans filtre posé par l'utilisateur, brouillons et annulées s'ajoutent au total |
| 20 | Mêmes outils — paiements, Σ montant | **tous** les paiements, rejetés et saisies annulées compris — `V/bi_datasets.py::paiements_queryset` | idem | total de `PaiementsPage.jsx`, « Encaissé ce mois » (`Paiement.STATUTS_NON_COMPTES` exclus) | DIVERGENT | Chèque de 15 000 rejeté : 15 000 dans le rapport, 0 à l'écran. Pour un rôle restreint la portée diffère aussi : auteur du **paiement** (`core/data_explorer.py::_borne_portee`) contre auteur de la **facture** |
| 21 | « CA » par chantier, client, segment, et commissions — `Rapports.jsx` | HT des devis ou factures du dossier — `R/insights.py::job_costing`, `::profitability`, `::commissions` | local | aucun écran Ventes équivalent trouvé | SANS ÉQUIVALENT | Voir R7 : le tri de `profitability` est faux |
| 22 | Phrase du résumé, société de démonstration | `ca_ht`, mois en cours — `R/demo_resume.py::calculer_resume` | `R/metriques_ca.py::ca_ht` | « Facturé » Q2C | DIVERGENT | Comme le n° 5 ; société de démonstration seulement |

### B. Devis : nombre, statut, taux, valeur

| n° | Chiffre et écran Reporting | Définition Reporting + ancre | Source | Équivalent Ventes + ancre | Verdict | Clause qui diverge + exemple |
|---|---|---|---|---|---|---|
| 23 | « Devis acceptés / envoyés » — `Reporting.jsx` | acceptés ÷ envoyés par `date_envoi`, 365 jours, en vigueur, portée par auteur | `V/selectors.py::taux_acceptation_periode` | taux de Q2C : même fonction | ÉGAL PAR CONSTRUCTION | Seule la date du jour diffère (`date.today()` contre `timezone.now().date()`) : risque autour de minuit |
| 24 | « Devis créés » (`conversion.nb_devis`) | **toutes** les versions, remplacées comprises — `R/views.py::dashboard` | local | liste Devis et Q2C `devis.total` : en jeu | DIVERGENT | Devis révisé deux fois : 3 ici, 1 dans la liste |
| 25 | « Acceptés » (`conversion.nb_acceptes`) | en vigueur, depuis toujours | `devis_signes_en_vigueur` | Q2C `acceptes` : même sélecteur, sur une période | ÉGAL PAR CONSTRUCTION | À période égale |
| 26 | Le même, face à la carte « Acceptés » de la **liste Devis** | idem | idem | `V/selectors_listes.py::synthese_liste_devis` (`devisList/DevisListChrome.jsx`) : `is_active` seulement | DIVERGENT | V1 acceptée 100 000, V2 en brouillon : Reporting 1 vente, liste 0. **Reporting est conforme à D-ADEV-1, la carte non** |
| 27 | Devis par statut (nombre + valeur) — page Pipeline | en jeu, expiration à la volée, TTC canonique — `R/pipeline.py::pipeline` (`devis_par_statut`) | local, avec `V/utils/expiry.py::is_expired` | cartes de la liste Devis — `synthese_liste_devis` | ÉGAL PAR DÉFINITION | La liste somme un total **enregistré** (`total_affiche_range`) : écart tant que `totaux_en_attente` n'est pas vide |
| 28 | Devis par statut (nombre) — `Rapports.jsx` | en jeu, expiration à la volée, `date_creation`, portée — `R/reports.py::sales_report` | local | cartes de la liste Devis | ÉGAL PAR DÉFINITION | Le lien de la ligne ouvre la liste sans la période choisie |
| 29 | Envoyés, refusés, expirés — Q2C | statut **enregistré** — `dashboard_quote_to_cash` | vue Ventes | cartes de la liste Devis (expiration à la volée) | DIVERGENT | Devis envoyé dont la validité est passée hier : « Envoyé » dans Q2C, « Expiré » dans la liste et dans Reporting |
| 30 | « Valeur pipeline » — Q2C | TTC des envoyés créés sur la période, expirés à la volée compris | vue Ventes | carte « Envoyés » de la liste Devis | DIVERGENT | Même cas que le n° 29 : son montant reste dans la valeur ; la période et la taxe ne sont pas écrites |
| 31 | Valeur « Gagnés », par étape, perdus ; entonnoir commercial | TTC du devis **au plus grand id** du lead, quel que soit son statut — `R/pipeline.py::_lead_value`, repris par `R/commercial.py::commercial_dashboard` | local | vente signée : `devis_signes_en_vigueur` | DIVERGENT | V1 acceptée 100 000, V2 en brouillon 120 000 : « Gagnés » affiche **120 000**, la vente signée vaut 100 000 |
| 32 | « CA HT signé », « Devis signés » — tableau commercial, classement | HT (option effective), `date_acceptation`, en vigueur, portée — `R/services.py::build_leaderboard` | `devis_signes_en_vigueur` | aucun montant signé par commercial trouvé dans Ventes | SANS ÉQUIVALENT | À rapprocher du n° 33 |
| 33 | « CA signé » — « Attribution des leads », `Rapports.jsx` | **TTC**, filtré sur la date de création du **lead** — `crm/attribution_selectors.py::attribution_leads` | sélecteur CRM | « CA HT signé » (n° 32) | DIVERGENT (interne à Reporting) | Vente de 120 000 TTC : 120 000 ici, 100 000 au classement, sous presque le même nom |
| 34 | « kWc » du classement | kWc **installés** (chantiers) — `build_leaderboard` | installations | « kWc signés » — `V/reports.py::kpi_ventes` | DIVERGENT | Grandeurs différentes sous un libellé qui ne le dit pas ; `kpi_ventes` ne compte en plus que les devis qui ont un `roof_layout` |
| 35 | Tuiles Ventes du hub de KPI et du menu d'accueil | `R/reports.py::kpi_federes` | `V/reports.py::kpi_ventes` | la même fonction | ÉGAL PAR CONSTRUCTION | — |
| 36 | « Devis signés » calepinage — même hub | statut accepté brut — `R/calepinage_kpis.py::_statut_devis_accepte` | local | `devis_signes_en_vigueur` | DIVERGENT | V1 acceptée puis V2 acceptée : 2 ici si les deux ont un calepinage, 1 vente en vigueur |
| 37 | Rapports sur mesure — devis, nombre | toutes versions — `V/bi_datasets.py::devis_queryset` | jeu Ventes | liste Devis : en jeu | DIVERGENT | Comme le n° 24 (documenté dans le code du jeu de données) |

### C. Factures : nombre et état

| n° | Chiffre et écran Reporting | Définition Reporting + ancre | Source | Équivalent Ventes + ancre | Verdict | Clause qui diverge + exemple |
|---|---|---|---|---|---|---|
| 38 | Factures par statut — `Reporting.jsx` ; « Factures en retard » — `CockpitHome.jsx` ; compteurs Q2C | statut **enregistré** | local ; `dashboard_quote_to_cash` | onglet « en retard » — `FactureList.jsx`, `factureHelpers.js::isOverdue` (calculé à l'affichage) | DIVERGENT | Facture échue hier : en retard tout de suite dans la liste, ici seulement après le passage de `V/scheduled.py::check_overdue_factures` |
| 39 | Notification « factures impayées » | émise + en retard, 20 au plus — `R/search.py` (`factures_impayees`) | local | « impayées » — `kpis_factures.nb_impayees` (dû > 0) | DIVERGENT | 35 factures impayées : 20 annoncées ici, 35 côté Ventes. Le filtre dû > 0 manque aussi, mais une facture soldée passe PAYÉE (`recalculer_statut_paiement`) : effet limité aux factures jamais recalculées. « En retard » y est lu sur l'échéance brute |
| 40 | « Top produits » — `Reporting.jsx` | quantités des factures PAYÉES, depuis toujours — `R/views.py::dashboard` | local | aucun écran Ventes équivalent trouvé | SANS ÉQUIVALENT | — |
| 41 | `comparison` (`?compare=prev\|yoy`) | `R/views.py::dashboard` | local | — | SANS ÉQUIVALENT | Aucun appel trouvé côté écran. Défaut en attente : sans `from`/`to`, la valeur « actuelle » porte sur toute l’histoire, et la précédente sur quelques jours ou semaines (`_prior_period`) |

**Compte** : 41 lignes — 4 égales par construction (14, 23, 25, 35), 5 égales par définition (9, 11, 15, 27, 28),
28 divergentes, 4 sans équivalent (21, 32, 40, 41), 0 non établie.

## 2. Divergences classées par gravité

### 2.1 Constats à remettre à la session Ventes (leurs fichiers ne sont pas touchés)

- **V1 — n° 17, 18 (montant faux).** `V/bi_datasets.py::factures_queryset` : « Reste dû » et « Montant payé » refont le calcul
  sans avoirs, retenues, abandons, notes de débit, escompte ni avances ventilées. Un export remis au comptable peut montrer
  due une somme déjà couverte par un avoir. Attendu : les mêmes termes que `Facture.montant_du`, avec un test d'égalité.
- **V2 — n° 20 (montant faux).** `::paiements_queryset` : exclure `Paiement.STATUTS_NON_COMPTES`, ou offrir une mesure
  « encaissé » qui les exclut ; un chèque rejeté est additionné aujourd'hui.
- **V3 — n° 5, 8, 9, 10 (montant contraire à une décision).** `selectors_facturation::kpis_q2c_periode` et
  `::analyse_facturation` : bruts d'avoirs, contre D-ASOC-5. `analyse_facturation` compte aussi les brouillons et n'applique
  pas la portée du rôle (D-ALEC-2, D-CHL5-90).
- **V4 — n° 29, 30.** `V/dashboard_view.py::dashboard_quote_to_cash` : statuts enregistrés et valeur du pipeline avec des
  devis expirés ; la règle existe déjà (`V/utils/expiry.py::q_expire_a_la_volee`).
- **V5 — n° 26.** `V/selectors_listes.py::synthese_liste_devis` : la carte « Acceptés » perd une vente acceptée en cours de
  révision (D-ADEV-1).
- **V6 — n° 9.** `kpis_factures` et `kpis_q2c_periode` ne traitent pas pareil une avance sans facture : deux « Encaissé »
  pour le même mois.
- **V7 — n° 19, 37.** Jeux de données : brouillons, annulées et versions remplacées dans les totaux par défaut.

### 2.2 À corriger côté Reporting

- **R1 — n° 1, 3, 4, 6, 7 : l'encaissé.** Rangé au mois d'émission et en HT, sous des noms que Ventes emploie pour un encaissé
  TTC à la date du paiement.
  - Sans décision : libellés (« encaissé HT, factures émises le mois X »), indice « Factures payées » retiré, liens justes.
  - Avec décision : servir l'encaissé par date de paiement depuis `selectors_facturation`. Cela change la définition d'un
    chiffre servi : à prouver à l'écran par le bureau.
- **R2 — n° 31 : valeur « Gagnés ».** Pour un lead signé, prendre `devis_signes_en_vigueur(lead_ids=…)` ; pour les autres
  étapes, `devis_en_jeu`. Le sélecteur existe déjà ; Reporting s'en écarte.
- **R3 — n° 2 : « En attente de paiement ».** Aligner sur `kpis_factures.total_du`, ou écrire « HT » et corriger le lien.
- **R4 — n° 12, 13 : créances.** Lire `Facture.jours_retard` au lieu du calcul local. Choisir et écrire la population : toutes
  les créances, ou celles de la balance âgée.
- **R5 — n° 33 : deux « CA signé ».** Écrire TTC sur « Attribution des leads » dans `Rapports.jsx` (le sélecteur est au CRM).
- **R6 — n° 16 : alerte.** La renommer « échu depuis plus de 30 jours », ou la brancher sur `kpis_factures.total_en_retard`.
- **R7 — n° 21 : classement faux.** `R/insights.py::profitability` trie `revenue_ht` après l'avoir converti en texte :
  « 90000 » passe devant « 100000 ». Trier sur le nombre. Hors parité, mais visible dans `Rapports.jsx`.
- **R8 — n° 24 : « Devis créés ».** Compter `devis_en_jeu`.
- **R9 — n° 39 : notification d'impayés.** Compter avant de couper à 20 ; lire `Facture.jours_retard` pour le retard.
- **R10 — n° 38 : « Factures en retard » (téléphone).** Utiliser la règle calculée, ou `kpis_factures`.
- **R11 — n° 34, 36 : libellé « kWc installés » ; `devis_signes_en_vigueur` pour le calepinage.**
- **R12 — n° 15, 23, 41 : dérive possible.** Partager les tranches de la balance âgée par un sélecteur public ; une seule
  « date du jour » ; brancher ou retirer `comparison`.

### 2.3 Décisions lues

| Décision | Ce qu'elle fixe | Effet ici |
|---|---|---|
| D-ASOC-5 | CA = factures moins avoirs, « partout (métriques, tableau de bord, rapports) » | n° 5 conforme ; n° 8, 9, 10, 19 non |
| D-AANA-VER-1 | taux d'acceptation sur les devis envoyés dans la période | n° 23 conforme |
| D-ADEV-1 | une vente acceptée puis révisée reste une vente | n° 25, 32 conformes ; n° 26, 31, 36 non |
| D-ALEC-2, D-CHL5-90 | chacun voit les chiffres de sa portée | `analyse_facturation` non |

- **ADEV46** : code présent (`devis_signes_en_vigueur`), case non cochée dans `PLAN_AUDIT_TRANSVERSE.md` (rejeu P6.4 dû).
- **ADEV116** : code présent dans `V/dashboard_view.py` et `V/reports.py`, case non cochée dans `PLAN_AUDIT_DEVIS.md`.
- `decisions-audit-0810.md` : aucune ligne trouvée (recherche par mots) qui fixe la définition d'un CA ou d'un encaissé.

## 3. Non couvert, non établi

- Aucun écart n'a été mesuré sur des données : leur taille réelle reste à relever par le bureau (essai ou production).
- Combien de sociétés ont des rapports sauvegardés ou planifiés qui utilisent « Reste dû » : non établi.
- Accueil `pages/Dashboard.jsx` (hors périmètre Reporting) : « Encours clients (balance âgée) » est calculé à l'écran sur
  l'échéance brute, donc différent de la vraie balance âgée ; signalé, non détaillé.
- `R/archive.py` : les devis et factures de l'archive d'un chantier ne passent pas par `borner_portee`, contrairement à
  l'archive d'un client. Le contrôle d'accès au chantier lui-même n'a pas été vérifié.
