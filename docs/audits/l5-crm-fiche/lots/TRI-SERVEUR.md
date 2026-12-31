# Tri des tâches serveur ouvertes (31/12, lecture seule, code `main` 47fd109476)

Périmètre : 44 tâches ouvertes (B1 et fin du cahier). Exclues : L5F-298 à 302, 308, 311, 312, et les tâches d'écran.
Aucun test Django rejoué. Scripts rejoués et verts : `check_stages`, `check_fk_scoping`, `check_actions_atomiques`, `check_naive_datetime`, `check_liste_page1`.
Chemins relatifs à `backend/django_core/apps/crm/` sauf mention. `golden` = `tests_scission_golden.py`.

Comptes : A 5 · B 0 · C 1 · D 31 · E 4 · F 2 · G 1 · H 0 · I 0 · J 0.

| Tâche | Lot | Lettre | Preuve ou manque | Fichiers touchés (RANGEMENT : test qui fige) |
|---|---|---|---|---|
| L5F-002 | S01 | A | Six captures `ECR_modification_*` (200/409), comparées par `golden:1363`. Sabotage manuel non rejoué. | `golden`, `golden/scission_crm_http/` |
| L5F-248 | S25 | D | `jours_ouvres_retard` absent ; `cadence_selectors.py:1225 retard_max_par_lead` est livré, la dépendance au suivi est levée. | `serializers_lead.py`, `contract_samples/lead_workspace.json`, `tests_alea_retard_unique.py` |
| L5F-022 | S06 | D | Route `compteurs` absente (annulée) ; recouvre L5F-299, en cours ailleurs. | `leads_views.py`, `leads_selectors.py` |
| L5F-023 | S06 | D | `contract_samples/lead_compteurs.json` et budget absents. Suit 022. | contrat, `tests_yopsb13_lead_query_budget.py` |
| L5F-024 | S06 | D | Filtres des compteurs absents. Suit 022. | `leads_views.py`, `leads_selectors.py` |
| L5F-030 | S09 | A | `check_stages` vert ; `LITERAL_ALLOW` (l. 82-86) sans `leads_views.py`, aucun littéral NEW trouvé. Golden non rejoué. | aucun |
| L5F-031 | S09 | D | `deleguer` et `liste_froide` encore dans `leads_views.py:682-735`. SS05 livré (`cadence_lead_views.py` existe). | `leads_views.py`, `cadence_lead_views.py`, `urls.py` (fige : `golden:513,519` ; test du nombre d'étapes à écrire) |
| L5F-032 | S09 | D | Constante encore dans `tasks.py:177`, importée par `cadence_plan.py:69` et `cadence_reveil_saison.py:30`. | `tasks.py`, `cadence_config.py`, `cadence_plan.py`, `cadence_reveil_saison.py` (fige : `tests_alea_reveil_saisonnier_beat.py`) |
| L5F-033 | S10 | D | Quatre lignes encore dans `fk_scoping_allow.txt:49-52` ; `validate_*` manuels dans `serializers.py`. | `serializers.py`, `scripts/fk_scoping_allow.txt`, tests neufs |
| L5F-034 | S10 | D | Les quatre classes sont encore dans `serializers.py` (l. 45, 87, 134, 210). Après 033. | `serializers.py`, `serializers_referentiels.py`, `serializers_journal.py` (fige : `golden:538`) |
| L5F-035 | S11 | E | PR 1752 fusionnée ; captures écrites portent `exemple` : la comparaison avant/après n'a plus d'objet. Remplacé par golden HTTP vert sur `main` (non rejoué). | aucun |
| L5F-036 | S11 | E | « Prochaine migration 0168 » périmé : `0168_retire_territoirecommercial.py` existe, prochaine = 0169. Budgets non rejoués. | `TACHES.md` |
| L5F-044 | S13 | E | `geo_views.py` porte références, GPS, ville ; `locataire` reste volontairement dans `views.py` (en-tête `geo_views.py:5-7`). Amender le texte, cocher. | aucun |
| L5F-046 | S14 | D | `_annoter_prochaine_touche` reste (`liste_views.py:142`, appelé `views.py:253`). Nom livré : `cadence_selectors.annoter_prochaine_touche` (sans `nb_tentatives`). | `liste_views.py`, `views.py` (fige : `tests_aprf20_nb_tentatives_sous_requete.py`, `tests_cockpit_file.py:316,433`, à adapter) |
| L5F-047 | S14 | E | Les deux chemins appellent déjà le service du suivi `reporter_prochaine_touche` (`fiche_ecritures.py:553,674`). | aucun (fige : `tests_alea_patch_atomique.py`, `tests_mry10_journal_rappel.py:783`) |
| L5F-050 | S15 | D | Journal et ville extraits ; `resume_associe` (environ 70 lignes) reste entier dans `views.py:426-495`. | `views.py`, `fiche_selectors.py` (fige : `golden:513,519` ; test propre à `resume_associe` non cherché) |
| L5F-051 | S16 | A | `check_naive_datetime` vert ; seule clé CRM symbolique (l. 62, `models_clients.py::CommissionPartenaire.paye_le`). | aucun |
| L5F-052 | S16 | D | `models_validateurs.py` absent ; `models.py` = 3 017 lignes. Vague exclusive. | `models.py`, neuf (fige : `golden:547,554`) |
| L5F-053 | S16 | D | `models_referentiels.py` absent. | idem |
| L5F-054 | S16 | D | Aucun contrat `models_*` CRM vu dans `.importlinter`. Après 052-053. | `backend/django_core/.importlinter` |
| L5F-055 | S17 | D | `models_activite.py` absent. | `models.py`, neuf (fige : `golden:547,554`) |
| L5F-056 | S17 | D | `models_liens_publics.py` absent. | idem |
| L5F-057 | S17 | D | `models_satellites.py` absent. | idem + `tests_cad72_parrainage_catalogue_unique.py`, `parcours/PA1.json` |
| L5F-058 | S18 | D | `liste_views.py:92` et `masse_export_views.py:90` importent `ventes.models.Devis`. | ces deux fichiers, `ventes/selectors.py` (fige : `golden` GET_leads et budgets) |
| L5F-059 | S18 | D | `clients_selectors.py:171,228` importent `ventes.models.Facture`. | `clients_selectors.py`, `facturation/selectors.py` |
| L5F-060 | S18 | D | Aucun contrat `crm` vers `ventes.models`. La clause « rang d'étape » paraît sans objet (aucun rang lu par `recouvrement.py`). | `.importlinter`, `selectors.py` |
| L5F-064 | S19 | F | Aucune mesure sur 1 500 leads : à faire sur l'ERP d'essai. | `leads_selectors.py` |
| L5F-067 | S20 | D | Pas de service unique ni de test « écran, masse, assistant ». | `fiche_ecritures.py`, `serializers_lead.py` |
| L5F-068 | S21 | D | `chatter_views.py:175-221` ne lit que kind, body, outcome, rappel : ni étape ni relance. Montrer le corps au suivi. | `chatter_views.py`, `fiche_ecritures.py` |
| L5F-069 | S21 | D | « Discussion ouverte » absent du CRM (grep, serveur et `features/crm`). | `chatter_views.py`, `activity.py` |
| L5F-070 | S22 | D | `epingler`/`desepingler` restent dupliqués (`chatter_views.py:66-109`). Premier contact : déjà une seule pose (`leads_premier_contact.py:18`). | `chatter_views.py` (fige : `test_chatter_pin.py`, golden ECR) |
| L5F-071 | S22 | D | `fiche_bulk.py:603-640` écrit `perdu`/rouvert à sa façon ; test comparant les deux chemins non trouvé. | `fiche_bulk.py`, `fiche_ecritures.py` (fige : `tests_bulk.py`) |
| L5F-072 | S22 | F | La liste des noms morts (D4) n'est pas au cahier ; attend leur suppression chez le suivi. | `services.py`, `selectors.py`, `tests_services_split_golden.py` |
| L5F-073 | S22 | D | La docstring `masse_export_views.py:34` cite `services.apply_bulk_action` (importé de `fiche_bulk`) ; test des deux ordres de repli non trouvé. | `masse_export_views.py`, `devis_auto.py`, `devis_selectors.py` |
| L5F-074 | S23 | D | `scripts/codemap_fingerprint.py:117` ne lit que `models.py`/`urls.py`. | ce script, `docs/CODEMAP.md` |
| L5F-076 | S24 | D | `leads_views.py:603-613` appelle le KPI avec la société seule : aucune portée par rôle, pas de mention « vos leads ». | `leads_views.py`, `leads_selectors.py:346` (le cahier dit `kpis.py`), écran |
| L5F-277 | fin | A | Départage `-id` (`chatter_views.py:54-56`), tests forcés `test_lead_detail_chatter.py:165,189`. Les 20 passages ne sont pas rejoués. | aucun |
| L5F-284 | fin | G | Serveur prouvé (`devis_retenu.py`, `tests_lead_devis_versions.py:187-268`, `tests_refine.py:326`, `tests_ntcrm4_forecast_entry.py:49`). Filles : L5F-294 (écran), L5F-293 (totaux reporting). | aucun |
| L5F-288 | fin | A | Comptages groupés `serializers_referentiels.py:43,75,90` ; valeurs `tests_acrm_referentiels.py:177-271`, budget `:287-317`. | aucun |
| L5F-289 | fin | D | Aucune tâche `VerrouOptimisteMixin`/L5F-289 dans `docs/plans/PLAN_AUDIT_TRANSVERSE.md`. Doc seule. | ce plan |
| L5F-291 | fin | D | Serveur fait et testé (`tests_zsal3_equipe_crud.py:1204+`, `authentication/tests_me_modules_desactives.py:106`). Manque l'écran : aucune lecture des booléens dans `frontend/src`. | `features/crm/module.config.jsx` |
| L5F-292 | fin | D | `retirer_premier_contact_annule` testé (`tests_mry19_premier_contact.py:358-560`) mais aucun appelant produit : annuler « joint » ne change rien à l'écran. | `cadence_touche.py::annuler_touche_relance` (au suivi) |
| L5F-293 | fin | D | `reporting/pipeline.py::_lead_value` prend toujours `max(id)`. | `reporting/pipeline.py`, `commercial.py`, `crm/selectors.py` |
| L5F-295 | fin | C | `fiche_funnel.py::desaccepter_devis_du_lead` relit les ventes en vigueur jusqu'à épuisement (V1 comprise) ; aucun cas V2 puis V1 dans `tests_sortie_signe_desaccepte.py`. | ce fichier de test |

## Lots serveur lançables sans `leads_views.py`, `leads_selectors.py`, `scoring.py`, `serializers_lead.py`

1. Portée des sérialiseurs : 033 puis 034.
2. Frontière et prochaine touche : 046, 058, 059, 060 (`liste_views`, `masse_export_views`, `clients_selectors`, `.importlinter`).
3. Journal et fiche : 068, 069, 070, 071 (`chatter_views`, `fiche_ecritures`, `fiche_bulk`) ; corps de 068 à montrer au suivi.
4. Petits restes : 073, 074, 289, 295.
5. Couture suivi (accord du suivi requis, ses fichiers) : 032, 292.

S16/S17 (052 à 057) sont une vague exclusive : à lancer quand aucun autre lot CRM n'est ouvert.
