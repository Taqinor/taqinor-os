# Lot 4 — actes : page publique, signature à distance, onglet Contrats (reprise)

Branche `lane/l5ch4-acte-public-3`, partie de `origin/dev-l5-chantiers-lot3` + `lane/l5ch4-reponses-2412`
+ `lane/l5ch4-acte-public-2` + `lane/l5ch4-contrats-onglet` (deux conflits résolus en gardant les deux côtés :
`apps/installations/tests_montants_reserves.py`, empreinte de `docs/CODEMAP.md` recalculée).
Ni PR, ni fusion, ni déploiement. **Django n'est pas installé ici : aucun test Django de ce rapport n'a tourné**
(écrits, relus contre le code). Les tests d'écran tournent (dépendances installées par `npm ci`).

## PREMIÈRE LIGNE — ARRÊT demandé (reprise par la session locale)

Session arrêtée sur demande de l'orchestrateur. Tout ce qui est propre est commité et poussé ; l'arbre est propre.

| Point | Commit | État |
|---|---|---|
| ACTR30 | `f7834f7df2` | FAIT — vitest 124/124, eslint 0 |
| ACTR1 | `7c01a8f63b` | FAIT — test Django non lancé |
| 1. Heure des documents + jour de l'écran | `65aa2b09fe` (+ `964e638612`, test déplacé ; lignes `signe_le`/`fige_le` de `builders.py` dans `f7a076a2d4`) | FAIT — 8 tests Django non lancés ; node 11/11 ; vitest 441/441 |
| 3. M2 portail, 4a, 4b | `f7a076a2d4` | FAIT — tests Django non lancés |
| ACTR66 | `ca661a8e1f` | FAIT — `NIVEAU_RENDU` 2 → 3 ; test non lancé sous Django |
| Plafond de `test_contrats_api.py` | `30ab17298a` | FAIT — `check_forme_code` OK |
| ACTR35, 36, 38 | `9007c7f879` (un commit : `services.py` et `test_contrats_signature.py` partagés) | FAIT — tests Django non lancés |
| ACTR47 | — | DÉJÀ FAIT (`e96f5b6198`, `ContratsChantier.jsx` l.196, 455-460 ; vitest 105/105) |
| ACTR32 | — | NON FAIT : Reda garde le refus (voir Q1) ; test contradictoire réaligné |
| ACTR2, 3, 4, 5, 7 (lot L5) | — | INACHEVÉ, sous-agent arrêté en cours : travail NON RELU dans `../reprise/l5-inacheve-ACTR2-5-7.patch` |

Derniers contrôles (sur `9007c7f879`) : `check_forme_code --base origin/main` OK, `check_ownership` OK ; sur l'état
d'avant : `check_api_shapes`, `check_api_contract`, `check_test_determinism`, `check_garde_contact`,
`check_ancres_taches` rc=0, `lint-imports` 22 kept / 0 broken. **Aucun test Django n'a tourné.**

À SAVOIR AVANT DE FUSIONNER
- ACTR66 monte `NIVEAU_RENDU` à 3 : au prochain déploiement `rafraichir_pdfs_actes` (`scripts/auto-deploy.sh:426`)
  refait le PDF de TOUS les actes émis ou signés (contenu figé et preuve inchangés). La tâche le demande ; c'est
  une écriture en production au déploiement.
- 4a : un PV émis non signé portant une ligne brute à montant change d'empreinte (page publique ouverte : recharger).
- Le correctif « jour de l'écran » (`lib/dateLocale.js::todayLocalIso`) touche tous les écrans qui lisent le jour.
- Le défaut « jour 3 / jour 2 » n'a PAS été reproduit : cause déduite du code.
- `docs/openapi-schema.yml` non régénéré (Django absent).
- À surveiller en CI : `PreuveDesigneLePdfSigneTests` (stockage GED, numéros de version exacts).
- Libellés arabes à faire relire : « التحفظات غير المرفوعة », « غير مُبيَّن ».

QUESTIONS FERMÉES POUR LE FONDATEUR
- Q1 — RÉPONDUE par Reda le 25/12/2026 : « Garder le refus ». L'envoi d'un acte par WhatsApp à un client opposé
  au contact reste REFUSÉ (409 `client_oppose`). Fait : `test_opposition_du_lead_du_chantier_seul_est_dite` réaligné
  sur le 409 (non lancé). `reprise/actr32-envoi-permis.patch` et `actr32-test-neuf.txt` sont donc CADUCS (ne pas
  appliquer). RESTE, non fait : D-ACTR-12 (`docs/audits/decisions.yml:9078`, réponse `permis_affiche`) et les tâches
  ACTR32 / ACTR47 du plan disent encore « permis » — à corriger par l'orchestrateur ; l'encadré d'avertissement de
  `ContratsChantier.jsx` (l.196, 455-460) ne sert plus que le cas ci-dessous. TROU : le refus ne lit que le lead du
  CHANTIER (`crm.portee_selectors.peut_contacter`) ; un lead opposé lié au seul DEVIS passe encore en 200 avec
  `client_oppose: true` (`test_whatsapp_dit_l_opposition_sans_refuser`).
- Q2 (lot 3) — Un poseur membre de l'équipe affectée lit-il la fiche avec les coordonnées du client et fait-il les
  gestes de terrain de son équipe ? (construit ainsi, isolé dans `selectors_portee._q_de_son_equipe`)
- Q3 (lot 3) — `lien-whatsapp` du chantier doit-il exiger `client_pii_voir` ?

RESTE À FAIRE (rien commencé hors L5) — tri complet : `../reprise/tri-actr.md` (51 tâches, lots à la suite) :
L5 = ACTR2, 3, 4, 5, 7 (groupe « bloquant-fondateur » : chercher la décision D-ACTR de chacune ; ACTR5 = abonné
`@abonne_best_effort` de `echeancier_vente_modifie`, retirer son entrée d'`ALLOWED_UNCONSUMED`) ;
L6 = 8, 9, 11, 12, 60 ; L7 = 10, 13, 14, 61, 64 ; L8 = 6, 63, 67, 44 ; L9 = 33, 34, 37, 39, 40 (ACTR34 = le serveur
lit enfin `version`, ACTR30 l'envoie déjà) ; L10 = 41, 42, 43, 62, 65.
ACTR36, reste : après changement de client, l'opposition de l'ancien client (lead du devis) déclenche encore l'avertissement.
ACTR38 : ~24 lignes nettes pour un budget de 18. ACTR66 : ACHT1448 gardée (« Livré le » = jour de signature).
Docstring de `apps/installations/whatsapp_client.py` : cite encore l'acte parmi les usagers de `refuser_envoi`.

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
État par tâche : voir le tableau en tête.
