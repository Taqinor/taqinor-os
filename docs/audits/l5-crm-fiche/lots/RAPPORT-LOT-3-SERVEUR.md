# Rapport du lot 3, serveur (branche `l5-crm-fiche/lot-3-serveur`)

État au 01/01/2027. Parti du lot 2 (`16215ee5e9`, `main` 6376250dd2 dedans). Aucune PR, aucune migration, rien écrit dans `frontend/`.

## Captures HTTP qui ont bougé

| Tâche | Captures | Différence exacte |
|---|---|---|
| L5F-248 | 48 fichiers de `golden/scission_crm_http/` (toutes les réponses qui rendent une fiche, `sla/GET_leads_sla-breach.json` compris) | une clé ajoutée par fiche : `"jours_ouvres_retard": 0`. Aucune autre ligne |
| L5F-076 | `GET_leads_kpi-premier-contact.json` | une clé ajoutée : `"portee": "equipe"` |

Ajoutées par script à côté de la clé voisine, jamais par `UPDATE_GOLDEN`. Les scènes d'écriture (L5F-067, L5F-071) n'ont pas bougé.

Un autre gel a bougé, sans être une capture HTTP : `golden/services_split_scenario.json` (L5F-071). Une action en masse signe la fiche et
calcule son score : sur sept étapes du scénario et deux fiches, `saisies_humaines` passe de vide à `["stage"]`, `score` de vide à 18 et
`updated_by` de vide à l'auteur. Rien d'autre.

## Ce que l'écran doit faire

- **L5F-248** : lire `jours_ouvres_retard` sur la fiche et la liste (pastille « 7 j »). Vaut 0 quand `touche_en_retard` est faux, au moins 1 sinon.
- **L5F-076** : `portee` vaut `equipe` (écrire « toute l'équipe ») ou `vos_leads` (écrire « vos leads »).
- **L5F-069** (lot 2) : appeler `POST leads/<id>/discussion-ouverte/`. La garde « aucune route servie sans appelant » reste rouge d'ici là.
- **L5F-291** : lire les booléens du module désactivé ; le serveur est fait.

## Tâches

Les chemins sont relatifs à `backend/django_core/apps/crm/`.

| Tâche | État | Preuve | Reste |
|---|---|---|---|
| 002 | fait | six captures `ECR_modification_*`, `tests_scission_golden.py::ScissionGoldenEcrituresTests.test_modification` ; sabotage : règle « perdu exige un motif » neutralisée, la scène « perdu sans motif » est rouge ; règle remise, vert | rien |
| 022, 023, 024, 299 | fait avant ce lot | `tests_yopsb13_lead_query_budget.py:189` (chaque nombre), `:222` (portée), `:251` (5 et 60 leads), `:262` (contrat), `:283` (filtres), `:199` (fiches masquées) | 299 : l'écran |
| 030, 051 | fait | `check_stages.py` et `check_naive_datetime.py` verts | rien |
| 031 | fait | `deleguer` et `liste_froide` dans `cadence_lead_views.py`, droits compris ; `tests_cad54_reattribution.py::DelegationDesDossiersTests` (deux étapes avant, deux après) ; gels de routes et de droits inchangés | rien |
| 032 | fait | plafond des réveils dans `cadence_config.py`, importé par `tasks.py` ; `tests_alea_reveil_saisonnier_beat.py` | rien |
| 050 | fait | `resume_associe` dans `chatter_views.py` ; gels inchangés | rien |
| 052, 053, 055, 056, 057 | fait | `models.py` passe de 3 017 à 1975 lignes ; 40 symboles de module comparés en AST avant et après : identiques ; `makemigrations --check` : aucun changement après chaque déplacement ; base créée depuis zéro par les tests | rien |
| 054 | fait | contrat `crm-split-models-decoupled` ; un `from apps.stock.models import Produit` écrit exprès dans `models_activite.py` le rend rouge ; aucun `ignore_imports` | rien |
| 067 | fait | `fiche_ecritures.enregistrer_geste`, seule porte d'écriture ; `tests_bulk.py::test_les_gestes_passent_tous_par_la_meme_porte` (sept gestes, fiche et lot, et les actions de l'assistant sont le même PATCH) | rien |
| 071 | fait | `tests_bulk.py::test_perdu_et_rouvert_memes_effets_fiche_et_lot` : aucune colonne du lead, aucune relance ne diffère | rien |
| 076 | fait | `tests_mry19_premier_contact.py::test_chacun_voit_le_chiffre_de_sa_portee` | l'écran |
| 198 | fait, part serveur | `activity.libelle_du_champ` ; `tests_alea_chatter_champs_fiche.py::test_la_facture_porte_le_nom_de_l_ecran_selon_la_case` | messages du devis automatique, voir plus bas |
| 248 | fait | `tests_alea_retard_unique.py::test_jours_ouvres_de_retard_servis_sur_la_fiche_et_la_liste` et `..._requetes_constantes` (5 et 60 fiches) | l'écran |
| 264 | fait | `views_assistant.py` lit `ordre_prochaine_touche()` ; `tests_cockpit_file.py::test_les_neuf_copies_rendent_le_meme_ordre` | rien |
| 265 | fait | `tests_cad49_relance_en_masse.py::test_un_rappel_promis_dit_sa_propre_raison` (une seule requête d'étapes) | rien |
| 266 | pas fait | `absences_views.py` et `remarques_views.py` n'existent ni ici ni dans `main` | attend le suivi |
| 267 | fait | `tests_cad133_score_comportement.py::test_joint_la_meme_definition_que_le_cockpit_et_le_controle` | rien |
| 277 | fait | `test_lead_detail_chatter.py:165` et `:189` ; 20 passages sur 20 verts | rien |
| 288 | fait | `tests_acrm_referentiels.py:177-271` (valeurs) et `:287-317` (budget) | rien |
| 292 | fait par le suivi | `cadence_touche.annuler_touche_relance` appelle déjà `retirer_premier_contact_annule(lead, *, traite_le, cloture_pk)` ; `tests_mry19_premier_contact.py::RetirerPremierContactAnnuleTests` | rien |
| 293 | fait | `tests_acrm_pipeline_pondere.py::test_les_montants_lisent_le_devis_retenu` | rien |
| 284 | fait | serveur prouvé au lot 2, filles 292 et 293 faites | rien |
| 289 | fait au lot 2 | `docs/plans/PLAN_AUDIT_TRANSVERSE.md` | rien |
| 064 | pas fait | aucune mesure possible ici | mesurer 1 500 leads sur l'ERP d'essai |
| 072 | pas fait | la liste des noms morts n'existe pas encore | attend le suivi |
| 035, 036, 044, 047 | texte périmé | voir « Textes à corriger » | l'orchestrateur |

## Totaux qui changent (L5F-293)

Liste à blanc des chiffres, sans montant : la production n'a pas été lue.

- Pilotage, « Gagnés » (valeur) ; entonnoir du pipeline (valeur par étape) ; prévision pondérée ;
- tableau commercial, valeur par étape ; carte « Mes équipes », pipeline brut et pondéré.

Ils ne bougent que pour un lead dont le dernier devis n'est pas le devis retenu : signé puis brouillon (le montant redevient celui du
devis accepté), ou dernier devis refusé (le devis précédent encore valable, sinon 0).
« Perdus par motif » garde le dernier devis, même refusé : un devis refusé n'est jamais retenu, la perte aurait toujours valu 0.

## Effets à connaître

- **L5F-267** : sur trois leads joints, intéressé et visite acceptée, les signaux en comptaient 2, le cockpit et le contrôle 3 ; tous 3
  maintenant. Un lead « visite acceptée » gagne les 3 points « client joint » et compte comme échange récent. Le score sert au tri, aux
  « leads chauds » et au seuil d'attribution automatique (`leads_score.maybe_assign_mql`) : un tel lead peut les franchir plus tôt.
- **L5F-067 et 071** : une action en masse signe maintenant la fiche (auteur, date, champs saisis à la main) et recalcule le score, comme
  la fiche. Elle peut donc aussi déclencher l'attribution automatique, et une relance posée en lot est gardée comme une date saisie.
- **L5F-071** : rouvrir un lead perdu depuis la fiche retire son motif de perte, comme le faisait déjà le lot. L'historique garde l'ancien.
- **L5F-265** : le lot refusait déjà toute étape ouverte ; il donne maintenant la bonne raison quand un rappel est promis.

## Décisions prises

- **248** : pour une étape dont le responsable est en congé, la fiche suit la tâche (calendrier de la société, sans les congés
  personnels), donc `touche_en_retard` vrai et un nombre jamais nul. La file du suivi sert un champ du même nom qui retire les congés :
  les deux peuvent différer pendant un congé.
- **076** : la mention suit la portée du rôle. Un rôle sans limite de portée lit « toute l'équipe », même s'il n'est pas Directeur ; un
  commercial qui encadre compte aussi les leads de son équipe, avec la mention « vos leads ».
- **198** : les messages du devis automatique disent encore « facture hiver ». Ils figurent dans de nombreuses captures HTTP et ne nomment
  pas un champ de la fiche : je ne les ai pas changés.
- **056** : les valeurs par défaut des jetons restent dans `models.py`, comme celles de la salle de vente, car les migrations les y nomment.

- **057, hors périmètre strict** : le lecteur de contrats (`scripts/check_api_shapes.py`, `check_choices_declares.py`) ne suivait pas `choices=Lead.Canal.choices` quand `Lead`
  vient d'un autre fichier ; le déplacement effaçait 16 listes de valeurs de `docs/api-contracts.md`. Il les suit maintenant, et en trouve deux
  de plus (`statut_legacy`, chantiers). Test rouge avant : `scripts/tests/test_check_api_shapes.py::test_choix_d_une_enumeration_imbriquee_dans_une_classe_importee`.

## Empreintes bougées, une par une

| Gel | Symboles | Tâche |
|---|---|---|
| `services_split_ast.json` | `_enrichir_meta_trace`, `appliquer_champ_automatique` | 198 |
| `services_split_ast.json` | `apply_bulk_action` | 265, 067, 071 |
| `services_split_ast.json` | `appliquer_stage_lead` | 067 |
| `ast__views.py.json` | `LeadViewSet.perform_update` | 067 |
| `ast__serializers.py.json`, `serialiseur__LeadSerializer.json` | `LeadSerializer`, champ `jours_ouvres_retard` | 248 |

## Lignes cochées qui portent une exception de la garde « forme du code »

La garde refuse un nouveau ré-export dans `models.py`. Quatre noms y sont exigés par le gel `facade__models.json`, et la garde ne reconnaît
pas une constante déplacée. L'exception est écrite sur la ligne de la tâche, comme la garde le prévoit ; à reporter dans `TACHES.md`.

- [x] **L5F-052** Validateurs dans `models_validateurs.py`. Exception C20 : FACADE backend/django_core/apps/crm/models.py::IDENTITE_ENTREPRISE_REQUIS_POUR car : nom exigé par le gel de façade. Exception C20 : FACADE backend/django_core/apps/crm/models.py::RELEVE_CONSO_CLES_MOIS car : nom exigé par le gel de façade. Exception C20 : FACADE backend/django_core/apps/crm/models.py::RELEVE_CONSO_SOURCES car : nom exigé par le gel de façade.
- [x] **L5F-057** Satellites dans `models_satellites.py`. Exception C20 : FACADE backend/django_core/apps/crm/models.py::TenantModel car : nom exigé par le gel de façade.

## Textes à corriger dans `TACHES.md`

- **035** : « Sans objet : la PR 1752 est fusionnée, les captures portent déjà `exemple`. Remplacée par : les captures HTTP sont vertes sur `main`. »
- **036** : « Prochaine migration du CRM = 0169, vérifiée par `ls migrations` ; budgets 15 et 16 verts. »
- **044** : « Sortir GPS, ville et références proches dans `geo_views.py` ; `locataire` reste dans `views.py`, comme l'explique l'en-tête de `geo_views.py`. » Fait.
- **047** : « Les deux chemins appellent `reporter_prochaine_touche` (`fiche_ecritures.py`). » Fait ; tests `tests_alea_patch_atomique.py` et `tests_mry10_journal_rappel.py`.

## Contrôles

- **Suite entière** (`apps.crm`, `apps.reporting`, `apps.installations` et deux tableaux de bord des ventes) au commit `8d1d2aef4d` : 11 013 tests,
  15 rouges. Les 15 mêmes sont rouges sur `origin/main` rejoué ici : pièces jointes, PDF et OCR, sans stockage de fichiers sur ce poste. Les
  commits suivants ne touchent que `docs/` et `scripts/`.
- **Gardes** : rouges ici, et rien d'autre : « aucune route servie sans appelant » et son propre test (L5F-069, attend l'écran), le lanceur de
  gardes (rouge aussi sur `main` sur ce poste), les scripts de nuit (PowerShell absent).
- Import-linter : 24 contrats tenus. Schéma d'API régénéré après les déplacements : identique. Aucun changement de migration.
