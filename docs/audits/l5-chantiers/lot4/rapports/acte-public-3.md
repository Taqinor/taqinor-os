# Lot 4 — actes : page publique, signature à distance, onglet Contrats (reprise)

Branche `lane/l5ch4-acte-public-3`, partie de `origin/dev-l5-chantiers-lot3` + `lane/l5ch4-reponses-2412`
+ `lane/l5ch4-acte-public-2` + `lane/l5ch4-contrats-onglet` (deux conflits résolus en gardant les deux côtés :
`apps/installations/tests_montants_reserves.py`, empreinte de `docs/CODEMAP.md` recalculée).
Ni PR, ni fusion, ni déploiement. **Django n'est pas installé ici : aucun test Django de ce rapport n'a tourné**
(écrits, relus contre le code). Les tests d'écran tournent (dépendances installées par `npm ci`).

## PREMIÈRE LIGNE — ce que l'orchestrateur doit savoir

- `scripts/check_forme_code.py --base origin/main` : rouge sur `apps/documents/tests/test_contrats_api.py`
  (2001 lignes, hérité de `l5ch4-contrats-onglet`) tant que le déplacement de tests du lot L4 n'est pas commité (voir bas).
- Le correctif « jour de l'écran » (`frontend/src/lib/dateLocale.js::todayLocalIso`) touche TOUS les écrans qui
  lisent le jour sans fuseau (ventes, stock…), pas seulement « Aujourd'hui ». 441 tests vitest des fichiers
  qui l'utilisent + 11 tests node passent.
- Le défaut « jour 3 / jour 2 » n'a PAS été reproduit : la cause est déduite du code (voir point 1).

## 1. L'heure d'avance des documents (commit « Heure d'avance des documents » + lignes de `builders.py`)

Corrigés (date ou heure prise en UTC ou sur l'horloge du système, maintenant heure du Maroc) :

| Fichier | Document | Défaut |
|---|---|---|
| `documents/builders.py` (`signe_le`, `fige_le`) | PV de réception fr et ar, « Signé le » / « Figé le » | instant UTC imprimé tel quel |
| `installations/energy_report.py` | Rapport de production, « Édité le » | `date.today()` |
| `installations/intervention_pdf.py` (`_heure_locale`) | Compte rendu d'intervention : arrivée, retour | instant UTC |
| `installations/views/chantier_fiche.py` | Semaine servie par défaut au planning | `date.today()` |
| `ged/services.py` (filigrane) | Filigrane | jour UTC |
| `ged/services.py` (certificat) | Certificat de signature, séquence des événements | instants UTC |
| `ged/services.py` (rappel) | Rappel des activités planifiées (non imprimé) | jour UTC |

Lus et justes : `erp_agentique/jinja2.py`, tout `documents/contrats/` (contenu, services, selectors, vues, rendu),
`builders._as_date` / `_aujourdhui`, `assembly_pdf.py`, `livraison_pdf.py`, gabarit d'ordre de sous-traitance.

NON corrigés (pas un document imprimé, ou fichier mur) — `date.today()` ou équivalent :
`installations/serializers.py:916`, `selectors.py:2364,2498`, `services.py:3437,7086`, `planification_lot.py:126`,
`planification_pose.py:329`, `selectors_assistant.py:277,379`, `models_chantier.py:378`,
`models_attestation_soustraitant.py:90`, `models_contrat_prix.py:75`, `views_meteo.py:112`.

« Jour 3 » à l'accueil contre « jour 2 » sur la fiche : au serveur les deux lisent `aujourd_hui_local()` et
`selectors_lot.jour_sur_total` — aucune divergence trouvée. Seule horloge différente : le navigateur
(`EnteteModule.jsx:30` → `lib/dateLocale.js::todayLocalIso`) ; avec une base de fuseaux périmée, la date du
lendemain s'affichait de 23 h à minuit. Corrigé : `timeZone = fuseauMaroc(maintenant)`. DÉDUCTION, non reproduite.

Restes signalés : `dateHeureSociete` / `jourEcheanceSociete` et une quinzaine d'écrans codent
`Africa/Casablanca` en dur (même risque) ; `client/SuiviClient.jsx:79-93` lit le fuseau du poste ;
`sav_fiche_ticket.html:202,221` imprime des heures, source `apps/sav/pdf.py` non vérifiée.

## 3. Point M2 — retrait d'un acte du portail

DÉJÀ FAIT pour les actes : `contrats/services.py::retirer_du_portail` (toutes langues, toutes versions) et
`ged/selectors.py::documents_par_source`. Test ajouté (`test_contrats_signature.py`). Même défaut trouvé et corrigé
pour le PV/BL du chantier : `builders._document_ged` lit `documents_par_source` (un vieux PV en corbeille cachait
le PV vivant). `find_document_by_source` inchangée ; ses appelants : `calepinage/services/pack_technique.py:397`,
`ged/services.py::deposit_document`, `ged/migrations/0048`, `installations/serializers_gel_cloture.py:64`,
`monitoring/report_carbon.py:286`.
Hors de mes fichiers, non corrigé : `serializers_gel_cloture.py:64` peut omettre un PV vivant caché par un ancien
en corbeille ; `aligner_partage_portail_chantier` ne retire pas le partage d'un PV/BL en corbeille.

## 4. Deux restes de la critique du lot 3

- (a) Ligne brute à montant d'une réserve levée ou corrigée : `faits_chantier.ecrites_relues` + `contenu_fige`
  (détail, PDF, dépôt GED, lien public, empreinte, signature) ; `montants_figes` contrôle les réserves tapées
  (409 `montant_fige`). Un acte SIGNÉ reste tel quel. Effets : un PV émis concerné change d'empreinte (page
  publique ouverte : le client recharge) ; « marquer signé » d'un ancien papier fige la version sans montant.
  5 tests par la route (`test_pv_reception_par_route.py`).
- (b) PV après-vente résidentiel : liste les réserves ouvertes (fr, ar) par `reserves_imprimees`, source
  partagée avec le PV du dossier ; l'industriel garde son tableau ; un PV signé garde les siennes
  (`custom_data.reserves_signees`). 2 tests (`test_adoc_documents_signes_figes.py`).
  Titre arabe « التحفظات غير المرفوعة » À FAIRE RELIRE.

## 2 et 5. Tâches ACTR ouvertes — tri (51 tâches)

Déjà faites à la lecture du code (14, à cocher par l'orchestrateur après CI) :
ACTR31, 45, 46, 48, 49, 70, 71, 72, 73, 74, 75, 76, 77, 90.
Aucune n'attend une décision du fondateur ; aucune n'exige de migration (à la lecture).

| Tâche | État |
|---|---|
| ACTR30 | FAIT — les deux dialogues envoient `version` (vitest 124/124, eslint 0). Le serveur l'ignore jusqu'à ACTR34. |
| ACTR1 | FAIT — événement `echeancier_vente_modifie(devis, user)`, émis dans `facturation_vente.modifier_echeancier_vente` ; sans abonné jusqu'à ACTR5 (son abonné devra être `@abonne_best_effort`). Test non lancé. |
