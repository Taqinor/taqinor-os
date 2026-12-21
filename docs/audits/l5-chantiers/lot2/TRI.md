# Tri du lot 2 Chantiers — avant construction

Base : branche `dev-l5-chantiers-lot2` (origin/main + une note). Lecture seule du code ; aucune exécution de test (tri par lecture et greps ciblés). Les verdicts « D » ci-dessous reposent sur la lecture du code ; aucun n'a été rejoué en rouge. La lane doit le faire en premier (test rouge d'abord).

Classes : A déjà prouvée par test · B à voir à l'écran · C construite, test serveur à écrire · D vrai défaut à construire · E texte périmé · F donnée manquante.

Résultat : 0 A, 1 B (ACHT1341), 0 C, 16 D (dont ACHT1410 en partie périmée), 0 F. Aucune tâche entièrement construite : le piège « déjà construit » ne s'est pas vérifié ici. Une clause périmée : ACHT1410 (page publique).

## Tâche par tâche

### ACHT1410 — D (+ E partiel) — moyenne
- Détail : `entete_chantier.py::client_site` écrit `'suivi_par': None` en dur (ligne ~205, docstring l.26-27). `tests_prochaine_action.py` l.330 attend `assertIsNone(site['suivi_par'])`. Aucun sélecteur « commercial du lead » dans `apps/crm/selectors.py` (grep `commercial|conseiller` : rien).
- E (clause périmée) : « la page publique ne sert aucun conseiller » est faux. `suivi_client.py::suivi_client` sert déjà `conseiller: {'prenom': …}` (l.115, l.136) et `tests_suivi_client.py` l.145 l'asserte (« Salma »). MAIS la source est `devis.created_by`, pas le commercial du lead. La clause exacte à construire : lire le commercial du lead, pas le créateur du devis.
- Champ CRM à confirmer par la lane : `crm/models.py` l.861-863, FK `owner` (related_name `leads_assignes`). La tâche dit « lu dans le modèle, jamais supposé » : c'est `owner`.
- Toucher : `crm/selectors.py` (fin de fichier, sélecteur neuf), `installations/entete_chantier.py::client_site`, `installations/suivi_client.py::suivi_client`, contrats `chantier_pret_a_poser.json` et `chantier_suivi_client.json`.
- Tests existants : `tests_suivi_client.py`, `tests_prochaine_action.py` (met à jour l'attendu l.330, dit dans la tâche).
- Risque : `entete_chantier.py` partagé avec 1423 ; `tests_prochaine_action.py` partagé avec 1423, 1425, 1991.

### ACHT1413 — D — moyenne
- `fil_chantier.py::_photos` : aucune occurrence de `vignette` dans `apps/installations` (grep), ni dans `FilChantier.jsx`.
- Toucher : `fil_chantier.py::_photos`, `contract_samples/chantier_fil.json` (clé `vignettes`), `fiche/FilChantier.jsx::FilChantier`.
- Tests : `tests_fil_chantier.py`, `fiche/FilChantier.test.jsx`.
- Risque : `fil_chantier.py` partagé avec 1430 → même lane.

### ACHT1414 — D — grosse
- `journee_terrain.py` : `series` sert `{jour, faits, total}` avec `total = null` (le docstring du contrat `ma_tournee_journee.json` dit « le nombre attendu demande la nomenclature par produit, non lisible en lot »). `selectors.py::serials_attendus_intervention` reste par intervention. Le travail est de sortir un cœur en lot (la tâche prévoit que la lane signale la sortie du cœur commun de `selectors.py`).
- Toucher : `journee_terrain.py::_series`/`calculer_arrets`, `selectors.py::serials_attendus_intervention` (cœur commun), `contract_samples/ma_tournee_journee.json`, `terrain/FinDeJournee.jsx`.
- Tests : `tests_journee_terrain.py` (assertNumQueries constant), `terrain/FinDeJournee.test.jsx`.
- Risque : `selectors.py` (fichier géant) partagé avec 1425 et 1992 ; `journee_terrain.py` + contrat + `FinDeJournee.jsx` partagés avec 1416.

### ACHT1416 — D — petite
- `journee_terrain.py::_checklists` : compte par chantier, toutes dates confondues (docstring du contrat : « pas une check-list propre au jour »). Aucun usage de `fait_le` dans `journee_terrain.py` ni dans `tests_journee_terrain.py` (grep).
- Toucher : `journee_terrain.py::_checklists`, contrat `ma_tournee_journee.json`, `FinDeJournee.jsx`.
- Tests : `tests_journee_terrain.py`, `FinDeJournee.test.jsx`. `@after: 1414` déjà posé.

### ACHT1421 — D — petite
- `frontend/src/pages/installations/DemandesAchatList.jsx::pickProduit` (l.228-230) préremplit `prix_estime` depuis `prix_achat_dernier` sans condition de droit ; le champ « Prix estimé » (l.564) est rendu sans condition ; colonne l.690. Le fichier n'utilise `usePermissionAchats` que pour `achats_commander` et `approuver_demande_achat`. Le hook `useVoitPrixAchat` existe (`features/stock/useVoitPrixAchat.js` l.27) et n'est pas importé ici.
- Toucher : `DemandesAchatList.jsx::pickProduit` + rendu des l.564 et 690.
- Test : `DemandesAchatList.test.jsx` (existant, aucun test « sans droit ⇒ aucun prix »).
- Réserve de la tâche : si le serveur sert `prix_achat_dernier` au technicien, tâche séparée (le stock) — à signaler, pas à traiter. Figés 12/13 : la lane doit relire `I3-parcours-et-decisions.md` §2 avant.

### ACHT1423 — D — moyenne
- Trois définitions toujours là : `carte_chantier.py::_equipe_du_chantier` (dernière intervention, tout type, portant une équipe), `entete_chantier.py::equipe_pose` (intervention de pose), `planning_semaine.py`. Aucun test « posé par A puis visité par B » dans `tests_carte_chantier.py` (seul `test_equipe_nom_et_initiale_ou_null`, l.106).
- Toucher : `carte_chantier.py::_equipe_du_chantier`/`cartes_de_la_page`, `entete_chantier.py::equipe_pose` (règle unique, version en lot).
- Tests : `tests_carte_chantier.py`, `tests_prochaine_action.py`.
- Risque : `carte_chantier.py` partagé avec 1424 ; `entete_chantier.py` avec 1410.

### ACHT1424 — D — moyenne
- `carte_chantier.py::resumes_materiel` ne retranche pas le déjà sorti (aucune occurrence de `sorti` dans `carte_chantier.py`, grep), alors que `materiel_chantiers.py::_evaluer` l.98 calcule `requis - deja_sorti - disponible`. Les deux écrans divergent bien.
- Toucher : `carte_chantier.py::resumes_materiel`/`_lectures_groupees` (lecture en lot de `quantites_deja_sorties_chantier`, `selectors.py` l.3380) ; nombre de requêtes constant.
- Test : `tests_carte_chantier.py`. `@after: 1423`.
- Attention : `prochaine_action.py::preparations_chantiers` lit aussi `resumes_materiel` (le comptage « matériel complet » de la fiche changera avec lui) → effet sur 1425.

### ACHT1425 — D — moyenne
- Deux règles : `selectors.py::_raisons_pret_a_poser` (l.3400 ; utilise `date_pose_prevue`, `technicien_responsable_id`, nomenclature vide) et `prochaine_action.py::preparations_chantiers` (acompte, matériel via `resumes_materiel`, 82-21, `date_de_pose`). Le seul test d'équivalence existant, `tests_prochaine_action.py::test_fiche_synthese_et_planning_disent_la_meme_chose` (l.100), ne couvre pas l'onglet Matériel : `tests_materiel_chantiers.py` ne contient pas `pret_a_poser` (grep).
- Toucher : `selectors.py::_raisons_pret_a_poser`/`approvisionnement_chantier`, `prochaine_action.py::_assembler`/`preparations_chantiers`.
- Tests : `tests_prochaine_action.py`, `tests_materiel_chantiers.py`.
- Risque : `selectors.py` partagé avec 1414 et 1992 ; `prochaine_action.py` avec 1991 ; dépend de 1424 (même chiffre du matériel). Choix de règle à confirmer par l'orchestrateur (la tâche ne dit pas quelle règle gagne : prendre `preparations_chantiers`, « LA définition », docstring).

### ACHT1430 — D — petite
- `planning_semaine.py` l.129-142 : toute intervention à `equipe_ref_id` nul tombe dans la ligne `(None, 'Sans équipe', None)` ; aucun regroupement par technicien. `fil_chantier.py::_nom` (l.23-24) : `first_name or username` (aucun `get_full_name`, aucun repli courriel).
- Toucher : `planning_semaine.py::planning_semaine`, `fil_chantier.py::_nom` (+ l'entête : `entete_chantier.py` si elle a son propre nom, à relever).
- Tests : `tests_planning_semaine.py`, `tests_fil_chantier.py`.
- Risque : `fil_chantier.py` partagé avec 1413.

### ACHT1431 — D — petite
- `InstallationDetail.jsx` l.1359-1368 : le champ « Pose prévue le » reste un `<Input type="date">` éditable (`set('date_pose_prevue', …)`), seul le `hint` explique. Le test `InstallationDetail.appro.test.jsx` l.148-160 (« rejeu C1 date de pose ») asserte le texte d'aide actuel.
- Toucher : `InstallationDetail.jsx::InstallationDetail` (champ en lecture quand `equipe_pose.date_debut` existe ; ne plus réécrire `date_pose_prevue`).
- Test : `InstallationDetail.appro.test.jsx` — attention, il faut MODIFIER l'assertion du hint l.153 (le dire dans le rapport, pas la retirer en silence).
- Le rejeu complet est en P1 (écran).

### ACHT1341 — B
- Fidélité à la maquette `TelJournee.png`, jugée à l'écran. La ligne dit déjà : lot 1 construit, verdict tour 2 ÉLOIGNÉ. Pas de travail serveur à trier ; je ne l'analyse pas plus (consigne).

### ACHT1990 — D — petite
- `frontend/e2e/installations-a11y.spec.js` n'existe pas (`ls frontend/e2e` : `installations.spec.js`, `installations-maquettes.spec.js`, `taches-a11y.spec.js`, … seulement). `ci.yml` ne contient aucun `installations.spec` (grep) ; l'invocation des Tâches est l.2511, juste avant `fi` (l.2512).
- Toucher : `frontend/e2e/installations-a11y.spec.js` (neuf, patron `taches-a11y.spec.js`), `.github/workflows/ci.yml` (une invocation, ≤ 6 lignes).
- « Test existant » : la spec elle-même. Piège : la garde de CI et les listes d'e2e ; la lane doit relire la liste PR avant d'ajouter.

### ACHT1991 — D — grosse
- `ventes/vente_facturation.py` l.752-754 : `prochaines_echeances` sert `cle`, `libelle`, `montant_ttc` (pas `type`) ; `acomptes_payes_par_devis` n'existe pas (grep) ; `prochaine_action.py::preparations_chantiers` appelle toujours `acompte_paye_pour_devis` une fois par chantier.
- Toucher : `ventes/selectors_facturation.py` (lecture en lot neuve), `ventes/vente_facturation.py::etat_vente`, `ventes/selectors.py` (réexport), `ventes/contract_samples/vente_etat.json`, `installations/prochaine_action.py::preparations_chantiers`, `installations/synthese_chantiers.py::_a_encaisser`.
- Tests : `installations/tests_prochaine_action.py`, `tests_synthese_chantiers.py`, et le test de contrat de `vente_etat.json` (module à relever par la lane).
- Risque : traverse deux apps (ventes + installations) ; `prochaine_action.py` partagé avec 1425. Garde de frontière : `installations` doit passer par `ventes/selectors.py`, jamais par ses modèles. Appelants de `acompte_paye_pour_devis` à relever (`git grep`, non fait ici).

### ACHT1992 — D — petite
- `reporting/reports_chantier.py::chantiers_en_retard` l.306-307 filtre toujours `date_pose_prevue__lt=aujourd_hui` ; `installations/retard_chantier.py::retard_du_chantier` (l.15) existe, pas de `chantiers_en_retard_qs` (grep).
- Toucher : `installations/selectors.py` (sélecteur `chantiers_en_retard_qs`, ajout en fin), `reporting/reports_chantier.py::chantiers_en_retard`. `reporting` ne doit pas importer les modèles d'installations : passer par ce sélecteur.
- Test : `reporting/tests_reports_chantier.py` (cas « fin à venir, début passé »). Décision D-CHL5-6 « à confirmer » : la lane applique la règle écrite dans la tâche, réversible.
- Risque : `installations/selectors.py` partagé (ajout en fin, collision textuelle faible) avec 1425, 1414.

### ACHT1993 — D — petite
- `scripts/check_api_shapes.py` l.321 : `ast.walk(node)` sur la fonction de la vue visite aussi les `return` des fonctions imbriquées (idem l.401, l.444). `scripts/tests/test_check_api_shapes.py` n'a pas de cas « fonction imbriquée » (le `test_objets_imbriques_ne_fuient_pas`, l.173, parle d'objets JS).
- Toucher : `scripts/check_api_shapes.py::ShapeReader` (parcours qui ne descend pas dans les `FunctionDef` imbriquées, résolution de l'appel local). Test : `scripts/tests/test_check_api_shapes.py`.

### ACHT1433 — D probable (à sonder d'abord) — moyenne
- `ged/selectors.py::documents_visible_to_user` : `SOURCES_A_MONTANTS_VENTE = ('documents.acte_',)` (l.79) ferme sur `custom_data.source_type`. Mais les PDF de devis et de facture arrivent par `ged/receivers.py::_router_document_on_document_produit` → `ged/services.py::router_document_module` (l.6690-6694), qui ne pose que `custom_data={'routage_reference': reference}`, sans `source_type`. Étendre `SOURCES_A_MONTANTS_VENTE` seul ne les attraperait donc pas : il faudra un marqueur (ou filtrer sur `routage_reference` selon la source).
- Aucun test GED sur `prix_vente_voir` (grep `apps/ged/tests`) ; `test_adoc_garde_visibilite.py` ne contient que `test_aucune_liste_ne_fuit`.
- Toucher : `ged/selectors.py::documents_visible_to_user`, `ged/services.py::router_document_module` (pose de la source dans `custom_data`).
- Test : `ged/tests/test_adoc_garde_visibilite.py`.
- Étape 1 de la tâche : écrire la sonde ; si les PDF sont déjà cachés, clore en non-régression (je n'ai pas exécuté la sonde).

### ACHT1434 — D — petite
- `seed_demo.py` l.329 : `make_facture('FAC-DEMO-0001', devis_accepte.client, …, bc=bc_confirme)` — facture sans lien à l'échéancier du devis. `test_seed_demo_company.py` l.234 vérifie seulement son statut `EMISE`, pas `…/argent/`. Le chiffre 96,00 vient du constat du rejeu direct ; je ne l'ai pas rejoué ici.
- Toucher : `authentication/management/commands/seed_demo.py::Command`. Test : `authentication/tests/test_seed_demo_company.py` (étendu).
- Lane `securite/demo` pour le plan ; tâche indépendante.

## Collisions de fichiers

| Fichier | Tâches |
|---|---|
| `installations/selectors.py` | 1414 (cœur commun), 1425, 1992 |
| `installations/prochaine_action.py` | 1425, 1991 |
| `installations/entete_chantier.py` | 1410, 1423 |
| `installations/carte_chantier.py` | 1423, 1424 |
| `installations/tests_prochaine_action.py` | 1410, 1423, 1425, 1991 |
| `installations/fil_chantier.py` + `tests_fil_chantier.py` | 1413, 1430 |
| `journee_terrain.py`, `ma_tournee_journee.json`, `FinDeJournee.jsx` (+ tests) | 1414, 1416 |
| `ventes/selectors_facturation.py`, `vente_facturation.py` | 1991 seule |

## Lanes proposées (au plus 5 tâches, file-disjointes entre elles sauf mention)

- **Lane 1 `chantiers/carte-equipe` : 1423, 1424, 1410.** Ordre 1423 → 1424 → 1410 (`carte_chantier.py`, `entete_chantier.py`). Tests : `tests_carte_chantier.py`, `tests_suivi_client.py`, `tests_prochaine_action.py`.
- **Lane 2 `chantiers/regle-unique` : 1425, 1991, 1992** — doit passer APRÈS la lane 1 (mêmes `tests_prochaine_action.py` et dépendance de 1425 sur le chiffre matériel de 1424). Ordre 1425 → 1991 → 1992. Seule lane à toucher `ventes/` et `reporting/`.
- **Lane 3 `chantiers/terrain-fil` : 1414, 1416, 1413, 1430.** 1414 → 1416 (`@after` déjà posé), puis 1413 → 1430 (`fil_chantier.py`). Collision à relever : la sortie d'un cœur commun de `selectors.py` par 1414 touche le fichier de la lane 2 — la lane 3 ajoute une fonction, ne modifie pas `_raisons_pret_a_poser` ; la fusion se fait par la file.
- **Lane 4 `chantiers/front` : 1421, 1431, 1990.** Trois zones disjointes (`DemandesAchatList.jsx`, `InstallationDetail.jsx`, `e2e` + `ci.yml`). 1431 modifie une assertion existante, à dire.
- **Lane 5 `divers` : 1993, 1433, 1434.** Trois zones disjointes (`scripts/`, `apps/ged/`, `seed_demo.py`). 1433 commence par la sonde.

Non traitées : 1341 (B, écran), 1342 et 1400-1408 (fidélité), GATED 1428 et 1900-1908. Aucun test n'a été lancé.
