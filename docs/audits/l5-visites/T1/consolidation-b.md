# Consolidation du tour 1 (partie b) — module Visites (go-deep L5)

Ancrage : chaque cause ci-dessous renvoie à du code lu dans cette session (`lue`) ou est marquée `probable` ; rien n'a été rejoué en direct ici.

Entrées : `registre/constats/T1-F2.jsonl` (24), `T1-S1.jsonl` (18), `T1-B1.jsonl` (11), `T1-B2.jsonl` (12) + rapports `T1/F2.md, S1.md, B1.md, B2.md` (corrections prises : capture de T1-S1-013 = `T1/S1/cap/s26-01-cheminement-optionnel.png` ; T1-F2-007 remplacé par T1-F2-008). Code lu : `origin/dev-visites-l5-t1@2e6c5d45e` (partie a incluse).
Sorties : `registre/evenements/T1-consolidation.jsonl` (+65 lignes), `registre/classes.jsonl` (+3), `classes/K-CONTRASTE-TERRAIN.md`, `K-STATUT-INDISTINCT.md`, `K-VISITE-NON-OUVRABLE.md` (neuves), section « Partie b » dans `K-CRENEAU-NON-SERVI.md`, `K-BARRE-BASSE-RECOUVERTE.md`, `K-PLANCHER-TACTILE-ECRASE.md` ; tâches AVIS320-AVIS339 (20) dans `PLAN_AUDIT_LEAD.md` (17) et `PLAN_AUDIT_DEPLOY.md` (3). Numérotation 320+ imposée par l'orchestrateur (AVIS63+ pris ailleurs).

## § 0. Classes de défaut
| Classe | Invariant | Constats | Endroits (grep) | Garde / tâche |
|---|---|---|---|---|
| K-CONTRASTE-TERRAIN (neuve) | texte ≥ 4,5:1 partout, ≥ 7:1 sur tactile ; jamais or/ambre en texte sur clair ; état actif par une forme | S1-017, B1-002, B1-003, B1-006, B2-007, B2-008, B2-012 | 65 occurrences / 55 fichiers (`#b8860b`, `#5a6488`, `text-warning'`, `text-primary underline`) | theme.test.mjs — AVIS337 (+324, 334, 336, 338) |
| K-STATUT-INDISTINCT (neuve) | un statut = même teinte, icône, texte partout | B1-009, B2-001, B2-004, F2-013, S1-002 | 7 fichiers visites/crm lisent les libellés de statut | tests de page — AVIS323 (+321, 331, 332) |
| K-VISITE-NON-OUVRABLE (neuve) | toute surface ouvre la visite en un geste ; la visite ouvre lead/client/devis | F2-008, F2-009, F2-021, F2-022 | SectionVisite, VisiteWizardPage, VisitesResumeBloc (3 lecteurs), CalendarPage | tests de surface — AVIS334 (+324, 335) |
| K-CRENEAU-NON-SERVI (partie b) | chaque surface de visite sert heure, durée, nom, url | F2-002, 003, 006, 019, S1-004 | 4 sélecteurs `ligne_*` | test_l5_gel — AVIS320 |
| K-BARRE-BASSE-RECOUVERTE (partie b) | — | S1-006, B1-001 (doublons de F1-009) | — | AVIS55 (partie a) |
| K-PLANCHER-TACTILE-ECRASE (partie b) | — | B1-007 (doublon de F1-019) | — | AVIS48 (partie a) |
Toutes ouvertes : cibles des relecteurs du tour 2.

## § 1. Corrections retenues (S2 d'abord ; aucun S1)
| Tâche | Constats | Grav. | Cause (statut) | Plan | Lane |
|---|---|---|---|---|---|
| AVIS320 | (servi pour F2-002, 006, S1-004) | S2 | `selectors.py::ligne_resume_visite`, `ligne_visite_terrain`, `ligne_visite_pour_lead`, `ligne_ma_journee` (lue) | LEAD | t1-l0 (queue) |
| AVIS321 | F2-012, 013, 014, 015, 016, 017 | S2 | `VisiteBureauEtudesPage.jsx` : erreur avalée en « Aucune visite à revoir », `DetailVisite` sans notes ni liens (lue) | LEAD | t1-l0 (queue) |
| AVIS327 | S1-007 | S2 | `VisiteMesuresForm.jsx::VisiteMesuresForm` n'enregistre qu'à l'envoi, aucune garde de sortie (lue) | LEAD | t1-saisie (queue) |
| AVIS332 | F2-002, B2-001 | S2/S3 | `VisitesListPage.jsx::PlanningSemaine` lit `resume/` sans nom ni ville (lue) | LEAD | t1b-liste |
| AVIS322 | B2-002, 003, 012 | S3/S4 | `PhotosParCategorie` 20 px alt=nom de fichier, `texteValeur` (lue) | LEAD | t1-l0 (queue) |
| AVIS323 | S1-002, 003, 004, B1-009, B1-007 (compl.) | S3 | `MaJourneePage.jsx::MaJourneePage` (lue) | LEAD | t1-terrain (queue) |
| AVIS324 | F2-021, S1-006 (compl.), 009, 014, B1-002, 005, 011 | S3/S4 | `VisiteWizardPage.jsx`, `VisiteClientDevisPanel.jsx` (lue / probable) | LEAD | t1-terrain (queue) |
| AVIS325 | S1-008, 013, B1-004, 008 | S3/S4 | `VisiteWizardPage.jsx::SlotTile` (lue) | LEAD | t1-terrain (queue) |
| AVIS326 | S1-011, 012 | S3 | fin de visite sans relecture, champs encore éditables → 400 (lue) | LEAD | t1-terrain (queue) |
| AVIS328 | S1-015, 016, 013 (compl.) | S3 | `visiteHelpers.js::schemaMesures` sans conditions (lue) | LEAD | t1-saisie (queue) |
| AVIS329 | B1-010 | S4 | `compte_rendu.py::_section_photos` (probable) | LEAD | t1-pdf (queue) |
| AVIS330 | S1-001, S1-018 (compl.) | S3 | `selectors.py::kpi_visites` compté sur la société (lue) | DEPLOY | t1-accueil (queue) |
| AVIS331 | F2-001, 003, B2-004, B2-010 (compl.) | S3 | `VisitesListPage.jsx::VisitesListPage`, `CarteCreneau` (lue) | LEAD | t1b-liste |
| AVIS333 | F2-004, 005, 024, B2-009 | S3/S4 | `PlanifierVisiteModal.jsx`, `PlanifierVisitePage.jsx` (lue) | LEAD | t1b-planif |
| AVIS334 | F2-006, 008, 009, B2-008 | S3 | `SectionVisite.jsx::SectionVisite` (lue) | LEAD | t1b-couture |
| AVIS335 | F2-020, 022, B2-011 | S3/S4 | `VisitesResumeBloc.jsx` (lue / probable) | LEAD | t1b-couture |
| AVIS336 | F2-019, B2-006, 007 | S3 | `CalendarPage.jsx`, `21-calendrier.css` (probable) | LEAD | t1b-couture |
| AVIS337 | S1-017, B1-003, B1-006 | S3 | `tokens.css`, `12-progression-mobile.css` (lue) | DEPLOY | t1b-chrome |
| AVIS338 | B2-005, 008, 010, 012 (parts), S1-005 | S3/S4 | `GlobalSearch`, `Badge`, `Header`, `Breadcrumbs`, `routes.meta.js` (probable / lue) | DEPLOY | t1b-chrome |
| AVIS339 | F2-023 | S3 | `crm/visites_rdv.py::deriver_rdv_de_visite` déplace le RDV sans note au journal (lue) | LEAD | t1b-serveur |
S2 sans S1 : aucun rejeu orchestrateur obligatoire (réservé aux S1) ; AVIS327 (perte de saisie) est le premier à rejouer en direct au tour 2.

## § 2. Écartés et doublons
| Constat | Verdict | Raison |
|---|---|---|
| T1-F2-007 | ecarte-faux | remplacé par T1-F2-008 (correction du relecteur) |
| T1-F2-010 | ecarte-artefact | graine : visite posée « terminée » sans `terminer` ; le chemin réel `deriver_rdv_de_visite` → `ecrire_retour_lead_visite` pose `visite_effectuee` (lu) |
| T1-F2-011 | ecarte-artefact | tzdata 2026d de l'hôte : Casablanca +00:00 en décembre ; ICU du Chromium de l'instrument +01:00 → 08:30 / 09:30. Les deux côtés convertissent vers Casablanca (lu). Risque sur vrais appareils non reproduit : à surveiller au tour 2 |
| T1-F2-018 | ecarte-artefact | `reporting/geo.py` exclut les leads à VisiteTerrain active (lu) ; la graine laisse `visite_effectuee` faux |
| T1-S1-010 | ecarte-hors-perimetre | vocabulaire « Timing » partagé avec le frein du lead crm (migration 0105) — propriétaire crm |
| T1-S1-006, T1-B1-001 | doublon de T1-F1-009 | AVIS55 ; complément d'en-tête dans AVIS324 |
| T1-S1-018 | doublon de T1-F1-018 | AVIS62 ; complément pastille dans AVIS330 |
| T1-B1-007 | doublon de T1-F1-019 | AVIS48 ; complément Ma journée dans AVIS323 |
Le 500 de `/visites/toutes` (F2-012) est en partie un artefact (motif de route de `s18.js` qui ne couvre pas `?mine=1&page=1`) ; l'erreur avalée en état vide est réelle et retenue.

## § 3. Choix de produit tranchés (règle : le plus simple pour l'utilisateur ; jamais des décisions de Reda)
| # | Choix | Retenu | Coût si faux | Réversible par |
|---|---|---|---|---|
| 1 | Liste : atterrissage d'un responsable | onglet « Toutes » | un clic de plus pour ses propres visites | défaut par rôle |
| 2 | Statut `brouillon` à l'écran | affiché « Prévue » / « En route depuis … » ; valeur du modèle inchangée (K10) | libellé à revoir | table de libellés |
| 3 | « Y aller » + « Google Maps » | une seule commande « Itinéraire » | un choix d'appli perdu | remettre le second bouton |
| 4 | Fin de visite | écran de fin + lecture seule ; pas de route « demander un renvoi » | un technicien ne corrige plus seul | rouvrir via bureau d'études |
| 5 | Champs manuels de visite sur le lead | gardés (repli VISCAD5) | double saisie possible | retirer les champs |
| 6 | Puissance pompe CV / kW, débit L/s | les deux gardés, conversion affichée, jamais calculée à la place de la saisie | lecture plus chargée | masquer une unité |
| 7 | Contraste tactile | jeton sous `@media (pointer: coarse)`, bureau et sombre inchangés | bureau reste à 5,14:1 (≥ 4,5) | étendre le jeton |
| 8 | Conflit de créneau | annoncé après enregistrement avec les heures ; pas de pré-contrôle, aucune route nouvelle | conflit vu après coup | ajouter un pré-contrôle |
| 9 | Badge Visites de l'accueil | visites du jour pour qui a une journée ; sinon compte de la société | un responsable technicien voit son seul jour | revenir au badge fédéré |

## § 4. Lanes
| Lane | Tâches | Fichiers principaux | Modèle | @after |
|---|---|---|---|---|
| avis/t1-l0 (queue partie a) | AVIS320, 321, 322 | visites/selectors.py, views.py, contract_samples, crm lead_visites.json, VisiteBureauEtudesPage.jsx | sonnet | AVIS47, AVIS302 |
| avis/t1-terrain (queue) | AVIS323-326 | MaJourneePage.jsx, VisiteWizardPage.jsx, VisiteClientDevisPanel.jsx | sonnet | AVIS55-59, AVIS320 |
| avis/t1-saisie (queue) | AVIS327, 328 | VisiteMesuresForm.jsx, visiteHelpers.js | opus / sonnet | AVIS301, 51, 53, AVIS320 |
| avis/t1-pdf (queue) | AVIS329 | visites/compte_rendu.py | sonnet | AVIS303 |
| avis/t1-accueil (queue) | AVIS330 | pages/home/HomeMenu.jsx | sonnet | AVIS62, AVIS320 |
| avis/t1b-liste | AVIS331, 332 | VisitesListPage.jsx | sonnet | AVIS320 |
| avis/t1b-planif | AVIS333 | PlanifierVisiteModal.jsx, PlanifierVisitePage.jsx | sonnet | AVIS320 |
| avis/t1b-couture | AVIS334-336 | SectionVisite.jsx, VisitesResumeBloc.jsx (+ test neuf), CalendarPage.jsx, 21-calendrier.css | sonnet | AVIS320 |
| avis/t1b-chrome | AVIS337, 338 | tokens.css, 12-progression-mobile.css, GlobalSearch, Badge, Header, 02-coquille.css, Breadcrumbs, routes.meta.js | sonnet | — |
| avis/t1b-serveur | AVIS339 | crm/visites_rdv.py, test_alea_planification_unique.py | sonnet | — |
Toutes les tâches front visites portent aussi `@after AVIS47, AVIS302` (PACT11 : moitiés backend du même run). Dépassements : t1-l0 (3+3), t1-terrain (5+4) et t1-saisie (4+2) dépassent 5 tâches → les queues partie b se lancent en lane propre une fois la tête partie a foldée. `plan_lanes.py --only AVIS320..339` : t1b-chrome et t1b-serveur planifiables tout de suite ; le reste refusé « attend AVIS47/302/… (pas encore cochée) » — voulu, la partie b attend le fold de la partie a. Planifier la partie a seule (`--only AVIS47,…,AVIS62`), puis la partie b.
Identifiant partagé : clés ajoutées par AVIS320 à `visite_resume.json`, `ma_journee.json`, `lead_visites.json`, ligne de liste → journal K10 de `contrat.md` (orchestrateur).

## § 5. Compte
Vus 65 (F2 24, S1 18, B1 11, B2 12) · retenus 56 (S1 0, S2 4, S3 42, S4 10) · doublons 4 · écartés 5 (1 faux, 3 artefacts, 1 hors périmètre) · classes neuves 3 (+3 sections partie b) · tâches 20 (AVIS320-339 : lead 17, deploy 3, transverse 0) · lanes 10 (5 queues partie a, 5 neuves).
