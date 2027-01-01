# Lot 3 serveur : tâches prouvées ou non

Vérificateur neuf, lecture seule, 01/01/2027. Branche `l5-crm-fiche/lot-3-serveur`.

- **Commit jugé : `b112370fd34b`.** La branche a bougé pendant la vérification : les tâches ont été lues à `6b5c841cfd`, puis l'écart (fusion de `main`, L5S-096, sept demandes du suivi) a été relu.
- **Aucun test Django n'a été joué par moi** (pas de base ici). « PROUVÉE » veut dire : le code et le test ont été lus et couvrent toute la clause, pas que je les ai vus verts.
- Aucune PR et aucun passage de la CI n'existent pour cette branche (`gh pr list` et `gh run list` rendent `[]`).
- La suite entière citée par le rapport (11 013 tests, 15 rouges aussi sur `main`) date de `8d1d2aef4d`, **avant** la fusion de `main` et avant le dernier commit. Je ne l'ai pas vérifiée.
- Chemins relatifs à `backend/django_core/apps/crm/` sauf mention contraire.

## Défauts à corriger avant la PR

### Bloquants

1. **Garde `check_raisons_froid.py` rouge (sortie 1, quatre écarts), sur la pointe comme sur la fusion d'essai avec le lot 2.**
   - Où : `models.py:119-126` face à `frontend/src/features/crm/raisonsFroid.js:6-11`. La garde est jouée par `scripts/ci_guards.py:228`.
   - Quoi : le dernier commit a changé quatre libellés côté serveur seulement.

   | Clé | Serveur | Écran |
   |---|---|---|
   | `injoignable` | Injoignable après plusieurs essais | Injoignable |
   | `pas_maintenant_sans_date` | Projet repoussé | Pas maintenant (sans date) |
   | `trop_cher` | Trop cher pour lui | Trop cher |
   | `achete_ailleurs` | Déjà équipé | Acheté ailleurs |

   - Effet : la CI sera rouge, et la commerciale lit deux noms pour la même raison (dialogue du Froid, `BulkActionBar.jsx:221`, `workspace/BadgeParcage.jsx:7-13`).
   - À faire : aligner `raisonsFroid.js`, `BadgeParcage.jsx` et `IdentityRail.test.jsx:143` dans la même PR.

2. **Deux autres gardes rouges sur la pointe seule, vertes une fois le lot 2 fusionné** (essai avec `8ea7a6df66`).
   - `check_version_en_vigueur.py`, sortie 1 : `fiche_funnel.py:160`, `desaccepter_devis_du_lead`. Vient du lot 2 (L5F-295, `7cd1ef0aad`) ; l'exception motivée est dans `ade4a679d6`. **Le rapport ne cite pas cette garde** : il dit « rouges ici, et rien d'autre ». Elle l'était déjà à `16215ee5e9`.
   - `check_routes_appelees.py`, sortie 1 : route `discussion-ouverte` sans appelant (L5F-069). Annoncée par le rapport.
   - À faire : fusionner le lot 2 avant d'ouvrir la PR. Conflits attendus : `docs/CODEMAP.md` et `docs/openapi-schema.yml`, à régénérer. `lint-imports` reste vert sur la fusion (24 contrats).

3. **L5F-267 change une décision automatique.**
   - Où : `scoring.py:552` (3 points « client joint »), `leads_score.py:28` et `:135` (`maybe_assign_mql`).
   - Quoi : la tâche exige qu'aucune décision automatique ne change. Un lead « visite acceptée » gagne 3 points et peut être attribué automatiquement plus tôt. Le rapport le dit sous « Effets à connaître », mais marque la tâche « fait ».
   - À faire : une décision explicite sur cet effet, ou garder l'attribution hors du changement. Mettre les nombres avant et après dans la PR.

4. **Rapport et preuves périmés sur la pointe.**
   - `docs/audits/l5-crm-fiche/lots/RAPPORT-LOT-3-SERVEUR.md` dit « aucune migration », alors que `0169_libelles_raisons_de_parcage.py` existe (un `AlterField` de choix, non destructif).
   - Il ne cite ni les sept demandes du suivi, ni les empreintes bougées par le dernier commit : `LeadViewSet.list`, `ReportToucheEchoue`, `Lead`, `MOTIF_BULK_CADENCE_ACTIVE`, `modele__Lead.json`. Le message du commit, lui, les nomme.
   - À faire : mettre à jour le rapport et rejouer la suite sur la pointe fusionnée.

### À corriger, non bloquants pour la CI

5. **L5F-293** : `backend/django_core/apps/reporting/pipeline.py:129` importe `apps.crm.devis_retenu` directement. La tâche dit « par un sélecteur du CRM ».
6. **L5F-198** : « facture hiver » reste écrit dans `devis_auto.py:335` et `leads_meta.py:523`, contre la décision du 27/12 (`TACHES.md`, l. 1059).
7. **L5F-284** : l'écran applique encore l'ancienne règle. `frontend/src/features/crm/stages.js:191` (`devisRetenu`) prend le premier devis ni refusé ni inactif, sans préférer l'accepté. Un lead signé avec un brouillon plus récent peut montrer un autre montant que les totaux du serveur.
8. **L5F-265** : test trop faible, voir le tableau.

## Verdict par tâche

| Tâche | Verdict | Preuve lue | Ce qui manque |
|---|---|---|---|
| 002 | PROUVÉE | six captures `ECR_modification_*`, `tests_scission_golden.py:1230` | sabotage seulement affirmé |
| 022 | PROUVÉE | `tests_yopsb13_lead_query_budget.py::LeadCompteursTests` (nombres, portée) | |
| 023 | PROUVÉE | même fichier, `LeadCompteursBudgetTests` (5 et 60 leads) ; `check_openapi_shapes.py` sortie 0 | |
| 024 | PROUVÉE | même fichier, `LeadCompteursFiltresTests` | |
| 030 | PROUVÉE | `check_stages.py` sortie 0 ; aucune entrée `leads_views` dans le script | |
| 031 | PROUVÉE | `cadence_lead_views.py` ; `tests_cad54_reattribution.py` | la route a changé ensuite (`lead_ids`, filtré par portée et société, testé l. 318, 341, 368) |
| 032 | PROUVÉE | `cadence_config.py`, importé par `tasks.py` | |
| 050 | PROUVÉE | `chatter_views.py`, gels inchangés | |
| 051 | PROUVÉE | `check_naive_datetime.py` sortie 0 ; aucune clé CRM à numéro de ligne | |
| 052, 053, 055, 056, 057 | PROUVÉES | 40 symboles identiques en AST (comparés par moi) ; `models.py` à 1975 lignes ; aucun gel de modèle bougé par les déplacements | `makemigrations --check` et base depuis zéro seulement affirmés ; recopier dans `TACHES.md` les quatre « Exception C20 : FACADE » de 052 et 057 |
| 054 | PROUVÉE | `lint-imports` : 24 tenus ; import croisé ajouté dans mon export : contrat L5F-054 « BROKEN » | |
| 071 | PROUVÉE | `tests_bulk.py::test_perdu_et_rouvert_memes_effets_fiche_et_lot` | |
| 264 | PROUVÉE | `tests_cockpit_file.py:347`, neuf copies dont `prochaines_touches` | |
| 289 | PROUVÉE | report au plan transverse (PR 1819) | |
| 292 | PROUVÉE | `tests_mry19_premier_contact.py:387` ; branchement `cadence_touche.py:852` | |
| 044 | PROUVÉE si le texte est corrigé | `geo_views.py` ; `check_actions_atomiques.py` sortie 0 | `locataire` reste dans `views.py` : le texte actuel n'est pas tenu à la lettre |
| 047 | PROUVÉE si le texte est corrigé | `reporter_prochaine_touche`, `tests_alea_patch_atomique.py`, `tests_mry10_journal_rappel.py` | nom du service à écrire |
| 067 | PARTIELLE | `enregistrer_geste`, `tests_bulk.py` (sept gestes) | « golden inchangé » non tenu (`services_split_scenario.json`, sept étapes, déclaré) ; `cadence_reponses.py:266` (`reattribuer_lead`, délégation et répartition) écrit le responsable hors de cette porte ; assistant prouvé seulement par l'adresse appelée |
| 069 | PARTIELLE | serveur en place | appel de l'écran : dans le lot 2 |
| 076 | PARTIELLE | `tests_mry19_premier_contact.py`, portée | mentions « toute l'équipe » et « vos leads » à l'écran |
| 198 | PARTIELLE | `tests_alea_chatter_champs_fiche.py`, journal | messages du devis automatique (défaut 6) |
| 248 | PARTIELLE | `tests_alea_retard_unique.py`, valeurs et requêtes | même nombre que le suivi non tenu pendant un congé personnel ; `contract_samples/lead_workspace.json` non mis à jour ; écran |
| 265 | PARTIELLE | `tests_cad49_relance_en_masse.py:103` | le test écarte les trois leads (`updated == 0`), pas « deux reportés, un écarté » ; rien ne vérifie que la date promise n'a pas bougé ; ligne pour la commerciale absente, faute de PR |
| 267 | PARTIELLE | `tests_cad133_score_comportement.py`, même définition | une décision automatique change (défaut 3) ; nombres avant et après à mettre dans la PR |
| 277 | PARTIELLE | `test_lead_detail_chatter.py:165` et `:189` | les 20 passages verts sont affirmés, sans trace |
| 284 | PARTIELLE | totaux du serveur sur la règle commune | l'écran (défaut 7) et 293 |
| 288 | PARTIELLE | `tests_acrm_referentiels.py:177-317`, valeurs et budget | durée de la route sur l'ERP d'essai |
| 291, 299 | PARTIELLES | serveur en place | écran |
| 293 | PARTIELLE | `tests_acrm_pipeline_pondere.py::test_les_montants_lisent_le_devis_retenu` | sélecteur du CRM (défaut 5) ; la liste à blanc est sans montant |
| 035, 036 | NON PROUVÉES | | texte à réécrire. Le rapport propose « prochaine migration = 0169 » pour 036 : faux désormais, 0169 est prise, la suivante est 0170 |
| 064, 072, 266 | NON PROUVÉES | | non faites, le rapport le dit |

## Contrôles prioritaires

- **Sociétés et droits** : aucun défaut trouvé. `deleguer` passe par `leads_visibles(user, user.company)` et rend 404 pour un lead étranger ; `?owner=` filtre après `get_queryset()` ; `annuler_passage_au_froid` filtre par `company_id`. `check_fk_scoping.py` sortie 0.
- **Entre applications** : `lint-imports`, 24 contrats tenus, 0 rompu. Seul écart : défaut 5.
- **Migrations** : une seule, 0169, non destructive.
- **Captures HTTP** (`16215ee5e9` à `6b5c841cfd`) : exactement 52 lignes `"jours_ouvres_retard": 0` et une `"portee": "equipe"`, conformes au rapport.
- **Tests** : aucun supprimé. Deux tests ont changé de cible (Froid vers Relance) pour suivre la règle « pas de Signé vers Froid depuis la fiche », couverte par `TestSigneVersFroidRefuse`.
- **Listes d'exceptions des gardes** : aucune entrée ajoutée par le lot 3.
- **Gardes à sortie 0 sur la pointe** : stages, choices_declares, openapi_shapes, api_shapes, actions_atomiques, fk_scoping, naive_datetime, services_appeles, portail_surfaces, empreinte de la carte du code.

## Non couvert

- Aucun test Django, aucun test d'écran, aucun essai sur l'ERP.
- `makemigrations --check`, base depuis zéro, sabotage de 002, 20 passages de 277, suite de 11 013 tests : affirmés par le rapport, non rejoués.
- `check_forme_code.py` : sans verdict, il lui faut `origin/main`, absent d'un export. Les autres gardes de `ci_guards.py` n'ont pas été jouées.
- Fusion avec le lot 2 : essayée sur un export, trois gardes et `lint-imports` seulement.

## OPTIONNEL

- `annuler_passage_au_froid` (`fiche_ecritures.py:307`) n'a pas encore d'appelant dans le produit ; il attend le suivi.
- `deleguer` avec `lead_ids: null` vise tous les dossiers (documenté).
- Signé vers Froid reste possible par l'action en masse et par l'API publique (choix écrit en commentaire).
- L'action en masse recalcule le score sans point de reprise et fait plus de requêtes par lead.
- Textes anciens : `clients_selectors.py:435` (« devis le plus récent »), `cadence_filet.py:392` (ancien libellé), « touche » dans des descriptions de l'assistant.
