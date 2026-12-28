# Note de reprise, file serveur du L5 CRM fiche (28/12/2026)

Deux parties : le gel à blanc des captures pour la PR serveur « 3b » du suivi, et l'état des branches de la file serveur.

## 1. Gel à blanc sur `suivi/groupe3b-formes`

- Tête jugée : `6394e25d0a` (rameau `origin/suivi/groupe3b-formes`).
- Méthode : `apps.crm.tests_scission_golden` joué tel quel (rouge), puis `UPDATE_GOLDEN=1` dans une copie jetable. Rien de commité, rien de poussé.
- À faire à la reprise : rameau `l5-crm-fiche/golden-suivi-3b` parti de la tête FINALE du suivi, UN commit, les seules captures ci-dessous ; toute autre différence = arrêt. `UPDATE_GOLDEN=1` réécrit aussi des fichiers sans rapport sous `golden/scission_crm/` (`_index.json`, `ast__*.json`, `facade__*.json`, `modele__*.json`, `permissions__*.json`, `routes__*.json`) : à ne pas commiter.

### Tests rouges avant régénération (6)

- `ScissionGoldenTests.test_serialiseurs`
- `ScissionGoldenHttpTests.test_golden_http` pour `GET relance-etapes`, `GET relance-etapes suivi`, `POST relance-etapes fait`, `POST relance-etapes sauter`, `POST relance-etapes reporter`

### Les six fichiers et leurs clés

Aucune clé retirée dans aucun fichier.

| Fichier (sous `backend/django_core/apps/crm/golden/`) | Lignes +/− | Clés ajoutées | `motif` modifiés |
|---|---|---|---|
| `scission_crm/serialiseur__RelanceEtapeSerializer.json` | +18 / −0 | champs `phrase`, `jours_retard`, `jours_ouvres_retard` (`SerializerMethodField`, lecture seule, non requis) | — |
| `scission_crm_http/GET_relance-etapes.json` | +35 / −5 | par étape : `phrase` (`code`, `texte`), `jours_retard`, `jours_ouvres_retard` | 5 |
| `scission_crm_http/GET_relance-etapes_suivi.json` | +35 / −5 | idem | 5 |
| `scission_crm_http/POST_relance-etapes_fait.json` | +177 / −1 | `corps.phrase`, `corps.jours_retard`, `corps.jours_ouvres_retard`, `corps.file` (27 chemins de clés) | 1 |
| `scission_crm_http/POST_relance-etapes_reporter.json` | +176 / −1 | idem (`corps.file` : 27 chemins) | 1 |
| `scission_crm_http/POST_relance-etapes_sauter.json` | +275 / −0 | idem, mais `corps.file` : 93 chemins | 0 |

Valeurs vues : `phrase.code` = `ordinaire`, `phrase.texte` = « Premier contact à établir : appelez le client. », `jours_retard` = 0, `jours_ouvres_retard` = 0.

### Les 12 valeurs de `motif` modifiées

Chemin de la clé : `corps.results[].annulation.motif` pour les deux `GET`, `corps.annulation.motif` pour les `POST`.

| # | Fichier | Ancien | Nouveau |
|---|---|---|---|
| 1 à 5 | `GET_relance-etapes.json` (les 5 étapes) | Cette touche n'a pas été traitée par quelqu'un : il n'y a rien à annuler. | Cette étape n'a pas été traitée par quelqu'un : il n'y a rien à annuler. |
| 6 à 10 | `GET_relance-etapes_suivi.json` (les 5 étapes) | Cette touche n'a pas été traitée par quelqu'un : il n'y a rien à annuler. | Cette étape n'a pas été traitée par quelqu'un : il n'y a rien à annuler. |
| 11 | `POST_relance-etapes_fait.json` | L'étape programmée par cette touche a déjà été traitée : annuler celle-ci n'est plus possible. | L'étape programmée par ce geste a déjà été traitée : annuler celui-ci n'est plus possible. |
| 12 | `POST_relance-etapes_reporter.json` | Cette touche n'a pas été traitée par quelqu'un : il n'y a rien à annuler. | Cette étape n'a pas été traitée par quelqu'un : il n'y a rien à annuler. |

### Écarts avec ce que le suivi attendait

- 12 valeurs de `motif` changent, pas 7.
- `corps.file` de `POST sauter` est bien plus gros que celui de `fait` et `reporter` (93 chemins contre 27) ; il contient entre autres `veille_meme_touche` et `touche_suivante` : le mot « touche » y reste.
- La capture du contrôle (`GET_relance-etapes_controle.json`) ne bouge pas sur cette tête.

## 2. Branches de la file serveur (toutes sous `l5-crm-fiche/`, poussées sans PR)

| Branche | Tête | État | Ce qui manque |
|---|---|---|---|
| `serveur-groupe-04` | `67459ec97b` | fini et contrôlé | rien ; part dans la dernière PR (`l5-crm-fiche/groupe-final`). Contient L5F-296 complet (ligne de contrôle au passage en froid, libellé lisible, `selectors.libelle_raison_froid`) et le correctif de L5F-292 (deux touches de même libellé). Seule ligne hors du CRM : `apps/publicapi/bulk.py` (`ligne_controle=False`). |
| `s48-dernier-contact-et-409` | `898a69164b` | fini, non relu en entier | accord des visites pour `apps/visites/selectors_delais.py` (sélecteur `visites_realisees` ajouté) ; définition du contact à valider (appel sauf « non joint », WhatsApp même seulement ouvert, e-mail, visite réalisée ; une visite notée par une note ne compte pas) ; rejouer `apps/crm/tests.py` en entier et le schéma d'API ; côté écran : remettre la colonne, la clé `dernier_contact_le` est absente de la fiche et du PATCH. Contient aussi L5F-302 (test seul). |
| `s49-compteurs-et-libelles` | `8d9d372fb8` | fini, non relu | trois gardes rouges : `check_routes_appelees` (la route `leads/compteurs` n'a pas d'appelant d'écran : entre avec le lot d'écran) ; `check_test_placement` et `check_forme_code` (deux fichiers neufs de L5F-301 sans ligne de plan cochée sous `docs/` citant `scripts/check_raisons_froid.py` et `scripts/tests/test_check_raisons_froid.py` avec « Nouveau fichier car : … »). |
| `s45-premier-contact-et-ligne-froid` | `b42ee64ece` | contenu dans le groupe 04 | rien |
| `s06-compteurs-avec-ecran` | `73e4a61b84` | remplacé par s49 | à abandonner |
| `s30b-nom-facture` | `03adbbccfd` | en attente | à reprendre sur `main` à jour |
| `s15b-extractions` | `7beb9c9f51` | fini non relu, ancien | relecture et reprise sur `main` à jour |
| `golden-suivi-3a` | `2df4965c10` | livré au suivi | rien |

### Hors branches

- L5F-300 : aucun code. Règle lue dans `backend/django_core/apps/crm/scoring.py` (`_recency_score`, l. 227-256 : 12 points jusqu'à 1 jour, 10 jusqu'à 7, 7 jusqu'à 30, 3 jusqu'à 90, 1 au-delà ; libellé « Lead récent » l. 421, montré dès que les points dépassent 0, donc toujours). Question à poser au fondateur : à partir de quel âge une fiche ne porte plus « Lead récent », ou libellé neutre.
- L5F-295 (devis retenu « en vigueur ») : proposition envoyée, aucun code ; attend un accord sur la forme et sur une fonction à ajouter dans `ventes`.
- Changement connu de L5F-296 : `crm/attribution_selectors.py::objection_mining_rows` rend aussi la note d'une mise au Froid à la main (« Trop cher », « Budget » comptent en objection de prix) ; accepté, figé par un test.
- Non élucidé : pendant la génération du schéma d'API et certains tests, un code tente des connexions vers `graph.facebook.com` (refusées par le proxy, rien ne part).

### Échecs de tests propres à la machine de contrôle (verts en CI)

MinIO absent (`tests_cad101_piece_recue` ×1, `tests_devis_preview` ×2, `tests_vx111_note_attachment` ×3) ; base locale sans migrations (`ScissionGoldenTests.test_aucune_migration_en_attente`, `publicapi…test_avec_plan_assigne`, `publicapi…test_pas_de_migration_induite`, `roles…test_makemigrations_roles_sans_changement`, `core.tests.test_parquer_app` ×2, `core.tests.test_startapp_erp` ×1) ; `stage-names` : `DeployProdTests.test_message_suit_le_journal_du_serveur` (PowerShell absent) et `TestControleBranche.test_feuille_neuve_jugee_par_les_tests_de_logique_pure`. À confirmer par la CI : `adsengine…test_0057_se_defait_puis_se_refait` et `adsengine…test_backlog_drop_asset`.
