# Consolidation du tour 1 (partie a) — module Visites (go-deep L5)

Ancrage : chaque affirmation ci-dessous renvoie à une ligne de code lue dans cette session ou à une sortie d'outil ; ce qui n'est pas vérifié est dit (« probable »).

Entrées : `registre/constats/T1-F1.jsonl` (19), échecs de `T1/acceptation-avis.md` (AVIS3, 5, 12, 20, 22, 23, 31, notés `T1-acc-AVIS<n>`), contrat `contrat.md`. Code lu : `origin/dev-visites-l5-t1@ca90980e3` (= `main@51378db3c` + lane délais). Hors de cette partie : F2, S1, B1 (partie b).
Sorties : `registre/evenements/T1-consolidation.jsonl` (26 lignes), `registre/classes.jsonl` (7), `classes/K-*.md` (7), tâches AVIS47-62 (commit `2e6c5d45e` sur `dev-visites-l5-t1`).

## § 0. Classes de défaut
| Classe | Invariant | Constats | Endroits (grep) | Garde / tâche |
|---|---|---|---|---|
| K-CRENEAU-NON-SERVI | une journée de visites sert le créneau et trie par heure | T1-F1-001, acc-AVIS23 | `ligne_ma_journee`, `ma_journee` (selectors.py) | test_l5_gel — AVIS47 |
| K-PLANCHER-TACTILE-ECRASE | sur tactile, min-h-12/14 = 48/56 px | T1-F1-019, acc-AVIS31 (+ acc-AVIS22/23 en partie) | 45 `min-h-1[24]` dans visites ; 14 `min-h-(0..10)` à relire | structure.test.mjs — AVIS48 |
| K-BARRE-BASSE-RECOUVERTE | barre fixe jamais sous la barre d'onglets | T1-F1-009, acc-AVIS22 | 3 `fixed inset-x-0 bottom-0` (2 visites, 1 BulkActionBar) | VisiteWizardPage.test — AVIS55 |
| K-FILE-NON-VIDEE-A-FROID | une op en file part à l'ouverture en ligne et se relit | T1-F1-012, acc-AVIS20 | 6 `_moduleOutboxes.get(` | offlineOutbox.test.mjs — AVIS49 (+AVIS51) |
| K-DELAI-DEPASSE | délai / passerelle ⇒ file + un seul message | T1-F1-010, T1-F1-013 | 5 `queueIfOffline(` | erreurHttp.test.mjs — AVIS301 (+AVIS58) |
| K-MESSAGES-NON-BRANCHES | 4 messages client en un toucher partout | T1-F1-008, acc-AVIS12 | 3 appelants sans `visiteId`, 2 wa.me nus | VisiteTab/MaJournee/Wizard tests — AVIS54, AVIS56 |
| K-PHOTO-ILLISIBLE | toute photo servie est lisible par qui voit la visite | T1-F1-003, T1-F1-017 | `_visite_url_photo` + 2 contract samples | test_alea_photo_supprimee — AVIS302 |
Toutes ouvertes : cibles des relecteurs du tour 2.

## § 1. Corrections retenues (S1-S2 d'abord)
| Tâche | Constats | Grav. | Cause (statut) | Plan | Lane |
|---|---|---|---|---|---|
| AVIS49 | T1-F1-012, acc-AVIS20 | S1 | `offlineOutbox.js::flushModuleOutboxes` saute les files jamais ouvertes (lue) | TRANSVERSE | t1-file |
| AVIS51 | T1-F1-012 (relecture) | S1 | `VisiteMesuresForm.jsx::VisiteMesuresForm` ne relit pas la file (lue) | LEAD | t1-saisie |
| AVIS47 | T1-F1-001, acc-AVIS23 | S2 | `selectors.py::ligne_ma_journee` sans heure (lue) | LEAD | t1-l0 |
| AVIS302 | T1-F1-003, 017 | S2 | `selectors.py::_visite_url_photo` → `records::pieces_visibles` 404 (lue) | LEAD | t1-l0 |
| AVIS48 | T1-F1-019, acc-AVIS22/23/31 | S2/S3 | `01-base.css` plancher hors couche (lue) | DEPLOY | t1-l0 |
| AVIS301 | T1-F1-010, 013 | S2/S3 | `offlineOutbox.js::queueIfOffline` relance les 5xx de passerelle (probable pour 013, lue pour 010) | TRANSVERSE | t1-file |
| AVIS52 | T1-F1-011, 016 | S2/S3 | `VisiteQualificationForm.jsx::toForm` défauts (lue) | LEAD | t1-saisie |
| AVIS54 | acc-AVIS12 | S2 | `VisiteTab.jsx::CarteVisiteRiche` sans `visiteId` (lue) | LEAD | t1-saisie |
| AVIS55 | T1-F1-009, acc-AVIS22 | S2 | `VisiteWizardPage.jsx` barre posée sur la tabbar (probable) | LEAD | t1-terrain |
| AVIS56 | T1-F1-008 | S2 | wa.me nu, rien après En route (lue) | LEAD | t1-terrain |
| AVIS58 | T1-F1-015, 013 (écran) | S2/S4 | récapitulatif lit le texte tapé ; tracé jamais montré (probable) | LEAD | t1-terrain |
| AVIS53 | T1-F1-006, 007 | S3/S4 | `VisiteMesuresForm.jsx::ChampScalaire` (probable) | LEAD | t1-saisie |
| AVIS57 | T1-F1-004, 005, 019 (reste) | S3 | `VisiteWizardPage.jsx::SlotTile` ignore l'agrégat rendu (lue) | LEAD | t1-terrain |
| AVIS303 | T1-F1-014 | S3 | `compte_rendu.py::_valeur_mesure` (lue) | LEAD | t1-pdf |
| AVIS62 | T1-F1-018 | S3 | `prefs.js::resolveLandingPath` repli `/apps` (lue) | DEPLOY | t1-accueil |
| AVIS59 | T1-F1-002 | S4 | sous-titre ISO (lue) | LEAD | t1-terrain |
S1 : rejeu par l'orchestrateur dû avant correction (registre § 4) — T1-F1-012 non rejoué ici.
Tâches FAIL d'origine (AVIS12, 20, 22, 23, 31) non dupliquées : citées dans le Constat de leur correction.

## § 2. Écartés
| Constat | Verdict | Raison |
|---|---|---|
| T1-acc-AVIS3 | ecarte-faux | forme courte servie à `visites/visites/resume/`, seul chemin lu par ses 4 lecteurs ; `?bidon=1` → 200 = `API_QUERY_PARAMS_STRICT=0` de l'instrument (`settings/base.py`), refusé en CI ; l'heure absente d'AVIS23 vient de `ma_journee` (AVIS47) |
| T1-acc-AVIS5 | ecarte-faux | 409 `state_conflict` voulu (`crm/serializers.py::LeadSerializer.update`, CI api-fuzz PR #1601 : refus d'état comme `date_prevue` de la visite, ALEA10) ; la clause « 400 » est périmée |
Vérifiés avant de garder (consigne) : les 404 de vignettes sont réels (code, pas l'instrument) ; l'envoi expiré non filé est un trou du code pour une réponse de passerelle (probable), pas l'instrument. Seule la durée de 12-15 s des 404 tient en partie à l'instrument chargé.

## § 3. Choix de produit tranchés (règle : le plus simple pour l'utilisateur ; jamais des décisions de Reda)
| # | Choix | Retenu | Coût si faux | Réversible par |
|---|---|---|---|---|
| 1 | AVIS3 : `?forme=resume` sur la liste ou route `resume/` | route `resume/` (déjà lue partout) ; l'orchestrateur peut cocher AVIS3 avec cette note | un lecteur futur cherche `forme` | ajouter `forme` à la liste |
| 2 | AVIS5 : date passée sur la fiche lead = 400 ou 409 | 409 (règle de la maison) ; AVIS5 cochable avec cette note | aucun écran ne lit le code | changer le `raise ConflitEtat` |
| 3 | Plancher tactile : par écran (`!`) ou à la racine | racine (`@layer base`, AVIS48) : 14 boutons à relire | un petit bouton tactile descend sous 44 px | revenir hors couche |
| 4 | Photos : élargir `records::pieces_visibles` ou route de la visite | route de la visite (même patron que `signature-image`), vignette + original | double chemin vers un fichier | retirer la route |
| 5 | Reprendre en 1 geste : atterrissage ou carte sur `/apps` | carte « Reprendre la visite » sur `/apps` (AVIS62) | une lecture de plus à l'ouverture | retirer la carte |
| 6 | Bornes de plausibilité des mesures | lues dans la déclaration servie, jamais inventées à l'écran ; sans borne, aucune alerte | alerte éteinte | ajouter les bornes serveur (tâche à part) |

## § 4. Lanes (sortie de `plan_lanes.py` sur les trois plans, `--only AVIS47,…,AVIS62` : 0 refus, 0 fusion)
| Lane | Tâches | Fichiers principaux | Modèle |
|---|---|---|---|
| avis/t1-l0 (Lane 0, seule d'abord) | AVIS47, AVIS302, AVIS48 | visites/selectors.py, views_compte_rendu.py, contract_samples ma_journee/visite_terrain/visite_planifier, crm assistant_digest_matin.json, styles/deploy/01-base.css, VisiteBureauEtudesPage.jsx | sonnet |
| avis/t1-file | AVIS49, AVIS301 | lib/offlineOutbox.js, features/visites/visitesOffline.js, api/visitesApi.js (+ tests) | opus |
| avis/t1-saisie | AVIS51-54 | VisiteMesuresForm.jsx, VisiteQualificationForm.jsx, crm/workspace/VisiteTab.jsx (+ tests) | sonnet |
| avis/t1-terrain | AVIS55-59 | VisiteWizardPage.jsx, MaJourneePage.jsx, VisiteClientDevisPanel.jsx, SignatureClientBloc.jsx (+ tests) | sonnet (AVIS59 haiku) |
| avis/t1-pdf | AVIS303 | visites/compte_rendu.py, tests/test_compte_rendu_visite.py (nouveau : test_visite_terrain.py > 2 000 l.) | sonnet |
| avis/t1-accueil | AVIS62 | pages/home/HomeMenu.jsx (+ test) | sonnet |
Identifiants partagés : contrat `ma_journee.json` (Lane 0 ; lecteurs MaJourneePage, CartesVisites, digest crm, taches) ; `url`/`url_originale` des photos (Lane 0 ; lecteurs SlotTile, PhotosParCategorie, VisitesResumeBloc) ; interface `opsEnAttente(visiteId)` (t1-file → t1-saisie, `@after AVIS49`) ; plancher tactile (Lane 0, tous écrans tactiles). Le journal K10 de `contrat.md` reçoit AVIS47 et AVIS302 (corrections nommées).
Piège : sans `--only`, les tâches CADV ouvertes qui touchent `visites/selectors.py` rejoignent t1-l0 et PACT11 refuse les moitiés front (CADV124 compris).

## § 5. Compte
Vus 26 (19 F1 + 7 échecs d'acceptation) · retenus 24 (S1 1, S2 11, S3 9, S4 3) · doublons 0 · écartés 2 (ecarte-faux, acceptation) · classes 7 · corrections 16 · tâches de plan 16 (lead 12, deploy 2, transverse 2) · lanes 6 · vagues 1 (Lane 0 puis 5 lanes).
Par relecteur (script `registre.md` § 6) : F1 axe F 17/17 retenus, axe Be 2/2. Contre-vérification : n/a (tour 1). Demandes croisées ouvertes : 0.
