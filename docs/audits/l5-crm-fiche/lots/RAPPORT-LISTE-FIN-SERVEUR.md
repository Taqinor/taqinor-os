# Rapport de la session serveur — lot « finir la liste des leads »

Branche `l5-crm-fiche/liste-fin-serveur`, partie de `origin/main` (47fd109476). **Version 1, provisoire** : elle donne
les noms servis à la session écran. Les tâches L5F-311, L5F-312, L5F-308 et le point ouvert de L5F-300 suivent.

## Noms servis (pour la session écran)

### Compteurs — L5F-299

- Route : `GET /api/django/crm/leads/compteurs/` (aussi `/api/v1/crm/leads/compteurs/`). Droit : `crm_voir`.
  Non paginée : ni `page` ni `page_size` dans le schéma.
- Paramètres, tous facultatifs : `owner` (entier de 1 à 2^63-1), `entite` (même borne), `canal`,
  `type_installation`, `ville` (casse ignorée), `stage`, `source`, `archived` (`all`, `only`, sinon les actifs).
  Hors bornes ou non entier : 400 qui nomme le paramètre. Paramètre répété : 400.
- Réponse (contrat `backend/django_core/apps/crm/contract_samples/lead_compteurs.json`) :
  `total`, `par_etape` (un nombre par clé de `STAGES.py`), `archives`, `perdus`, `opposes`, `sans_responsable`,
  `en_retard`, `aujourdhui`.
- `archives` compte les archivés quel que soit `archived` ; les autres nombres portent sur les leads de `total`.
- `en_retard` et `aujourdhui` sont les portées `overdue` et `today` de `relances_du_jour` (rappel `relance_date`),
  pas les groupes de l'écran (`groupesUrgence.js`) : ne pas les afficher comme nombres des groupes.
- « N fiches masquées » : `perdus` et `opposes` sont les deux nombres servis pour cela.

### Dernier contact — L5F-298

- Champ `dernier_contact_le` sur chaque ligne de `GET /api/django/crm/leads/` (et de `relances/`, `sla-breach/`) :
  date et heure ISO du dernier contact réel (appel abouti, WhatsApp, e-mail du journal, visite réalisée), ou `null`
  pour un lead jamais contacté. Une note, une ligne système, un appel « non joint », une visite annulée ne comptent pas.
- Sur la fiche seule (`GET crm/leads/<id>/`) la clé est ABSENTE : ne pas y lire « jamais ».
- Le tri « Dernier contact » n'est pas servi par `?ordering=` : il reste à faire dans le navigateur sur ce champ.

### Ordre d'urgence — L5F-311 (à venir sur cette branche, nom déjà fixé)

- `GET /api/django/crm/leads/?ordering=urgence` : même ordre que `sectionsUrgence` de l'écran.

## État des tâches

| Tâche | Commit | État |
|---|---|---|
| L5F-300 | 28524b1a6c | poussée par la session précédente ; point ouvert (fiche créée ce matin) en cours |
| L5F-299 | 3c6e6d6bdd | poussée |
| L5F-301 | b0c9744a5e | poussée |
| L5F-302 | c187a668b4 | poussée |
| L5F-298 | 8ec2e819ca | poussée |
| L5F-311, L5F-312, L5F-308 | — | écrites, pas encore poussées |

## Vérifié avant cette poussée (Python 3.11, comme la CI)

- 174 tests verts : `apps.crm.tests_yopsb13_lead_query_budget`, `tests_mry20_tentatives`, `apps.crm.tests`,
  `tests_alea_garde_portee_actions`, `tests_cad133_score_comportement`, `tests_scission_golden`,
  `core.tests.test_action_permissions`.
- Rouge avant : avec les fichiers produit de `main`, `DernierContactListeTests` donne 8 erreurs sur 8 et
  `tests_yopsb13_lead_query_budget` 41 échecs.
- `apps.visites` + `core.tests.test_action_permissions` : 722 tests, 122 échecs, la MÊME liste sur `origin/main`
  et sur cette branche (comparaison ligne à ligne) ; aucun dans `test_action_permissions`.
- `flake8`, `lint-imports` (22 contrats tenus), `check_api_shapes`, `check_openapi_schema` : verts.

## Pas encore vérifié

- Ces tests ont tourné sur une base créée depuis les modèles, sans rejouer les migrations (la base migrée se
  construit encore sur ce poste) et sans MinIO : les 122 échecs des visites en viennent probablement, ce n'est pas
  prouvé. La CI de la PR fera foi.

## Gardes rouges attendues (pour l'orchestrateur)

- `check_routes_appelees` : `/api/django/crm/leads/compteurs` sans appelant, jusqu'au branchement par l'écran.
- `check_forme_code` (GARDE_NEUVE) : demande qu'une tâche cochée par la PR cite `scripts/check_raisons_froid.py`
  entre backticks.
- `check_test_placement` : demande qu'une tâche cochée par la PR cite `scripts/tests/test_check_raisons_froid.py`
  entre backticks, avec les mots « Nouveau fichier car : ».
