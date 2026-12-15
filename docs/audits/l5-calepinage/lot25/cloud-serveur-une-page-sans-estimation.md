# ACAL1220 — Une page résidentielle sans consommation connue : économie estimée omise

Branche `cloud/une-page-sans-estimation` (depuis `origin/lot25/pli-2` f2863682be), poussée.
Commit unique : `bc843852cc`.

## Fait
- Fichier `backend/django_core/apps/ventes/quote_engine/ci/onepage.py` : nouveau drapeau de rendu `une_page_sans_economie` (`drapeau_une_page_sans_economie(devis, data)`). Il vaut True seulement si toutes ces conditions sont réunies :
  - format une page (`pdf_mode == "onepage"`) ;
  - marché résidentiel (`mode_installation` vide ou "residentiel") ;
  - devis d'avant le niveau 15 ;
  - aucune consommation connue (`residential.renderer.ancrage_reel_absent`, la même condition que le premium) ;
  - devis ni accepté (`selectors.is_devis_accepte`) ni signé (`selectors_calepinage.devis_est_signe`). Les deux prédicats existants sont réutilisés, pas réécrits.

  Sinon la fonction renvoie `{}` : la charge utile et l'empreinte ne changent pas. Il n'y a pas de date de coupure (D-ACAL-181).
- Fichier `backend/django_core/apps/ventes/quote_engine/rib_devis_final.py` : `drapeaux_rendu` ajoute ce drapeau.
- Fichier `backend/django_core/apps/ventes/quote_engine/generate_devis_premium.py` : `_economies_sans_ancrage` lit aussi le drapeau. La vignette du une page (`legacy_onepage.py:258`, fichier non modifié) est donc omise.
- Le moteur ne fait que rendre : aucun statut n'est changé, le prix d'achat est absent, aucune migration n'est ajoutée et aucun nouvel import `apps.calepinage` n'apparaît dans ventes.
- Choix de module : la fonction est dans `ci/onepage.py` et non dans `legacy_onepage.py`. Ainsi le builder n'importe pas `generate_devis_premium` (matplotlib). La docstring du module dit « fonctions pures », mais cette fonction lit la relation signature (déjà en `select_related` dans la liste).

## Tests (module existant `apps/ventes/tests/test_quote_engine_amot20_onepage_dernier_bloc.py`, classe `OnepageSansAncrageTests`)
- Réalignement nommé : `test_niveau_14_rendu_comme_aujourd_hui` devient `test_niveau_14_brouillon_sans_consommation_aucune_economie`. Il affirme maintenant que le drapeau vaut True et que l'économie est absente de la page.
- Ajouts :
  - consommation connue : rendu inchangé (HTML identique même avec le drapeau forcé) ;
  - envoyé, non signé : économie retirée ;
  - accepté, puis signé : rendu gardé, économie présente ;
  - drapeau hors cas : commercial, industriel, agricole, niveau 15, format full, factures réelles, devis absent ;
  - preuve une page (voir plus bas).
- Rouge (sans implémentation) : `Ran 9 tests / FAILED (failures=4)`.
  - Les 4 tests en échec : drapeau_hors_cas, envoye_non_signe, une_seule_page, niveau_14_brouillon.
  - Les tests accepté/signé et consommation connue passent déjà sur la base : ce sont les tueurs de mutants.
- Vert : `Ran 17 tests / OK` (module entier).

## Mutants (chacun vu rouge, puis restauré ; arbre propre ensuite)
| Mutant | Résultat |
|---|---|
| M1 drapeau retiré de `drapeaux_rendu` | FAILED (failures=4) |
| M2 lecture du drapeau retirée dans `_economies_sans_ancrage` | FAILED (failures=3) |
| M3 exclusion accepté/signé retirée | FAILED (failures=2) |
| M3b « signé » seul retiré | FAILED (failures=2) |
| M3c « accepté » seul retiré | FAILED (failures=2) |
| M4 condition de marché retirée | FAILED (failures=3 : commercial, industriel, agricole) |
| M5 condition de niveau retirée | FAILED (failures=1) |
| M6 condition « consommation inconnue » retirée | FAILED (failures=2, dont consommation connue inchangée) |

## Goldens recapturés (UPDATE_GOLDEN=1, accord D-ACAL-242)
Seuls 9 fichiers ont bougé, tous dans `apps/ventes/tests/golden/moteur/build_quote_data/` et tous au format `__onepage` résidentiel :
- mono_avec__onepage.json
- mono_sans__onepage.json
- multivillas_x3__onepage.json
- panneaux_divergents_sans_deux_options__onepage.json
- remise_globale__onepage.json
- residentiel_deux_options__onepage.json
- sections_notes_optionnelles__onepage.json
- tva_mixte__onepage.json
- variantes_divergentes__onepage.json

Clés qui changent dans chaque fichier :
- `cles` (liste) : ajout de l'élément `"une_page_sans_economie"`. Les changements de virgule sur `"pdf_lot10_neuf"` (6 fichiers) et `"visite_avant_signature"` (3 fichiers) viennent seulement de cet ajout en fin de liste.
- `sha256` : valeur changée.
- `sharelinks` : inchangé.

Une sonde temporaire, supprimée ensuite, a retiré la seule clé `une_page_sans_economie` avant le hachage : les anciens goldens repassaient alors à l'identique (`Ran 1 test / OK`). Aucune autre clé ne change.

Restent inchangés : `accepte_signe__onepage`, les une page commercial, agricole et industriel, et tous les goldens des autres formats. Après recapture, la commande sans UPDATE donne `Ran 1 test / OK`.

## Preuve une page
Test `test_acal1220_une_seule_page_sans_trou_ni_titre_orphelin` (WeasyPrint 70 réel) :
- Le PDF ouvert par fitz contient exactement 1 page.
- Le texte ne contient plus « économie annuelle » et contient toujours « puissance ».
- Le HTML compte une colonne de vignette de moins (`flex:1;text-align:center`), sans vignette vide : il n'y a ni trou ni titre orphelin.

## Jumeaux (non modifiés)
- Page publique : conforme pour ce cas. `backend/django_core/apps/ventes/public_views.py:1308` (proposal_data) et `:1952` (offres tailles) mettent `eco_s_ann`, `eco_a_ann`, `eco_a_cumul`, `roi_*`, `savings_method` et `hypotheses` à None si le devis est résidentiel et `ancrage_reel_absent`. Écart : cette règle ne fait AUCUNE exception pour les devis acceptés ou signés, contrairement à D-ACAL-194. À trancher.
- Aperçu à l'écran : la garde serveur ACAL1216 (7b19eac7bf) est bien présente dans HEAD. En revanche, `frontend/src/pages/ventes/generator/ApercuSimulation.jsx:500` et `:546` passent `fmtNum(Math.round(apercuEcoSans/Avec))`. D'après la voie précédente, cela affiche « 0 » quand la valeur est nulle. Je ne l'ai pas re-tracé ici, et c'est hors de mon périmètre.

## Gardes (base RAPIDE `test_erp_unepage`, settings_rapide, depuis backend/django_core)
- `flake8 <4 fichiers>` : aucune remarque hors E501.
- `python -m py_compile <4 fichiers>` : OK.
- `lint-imports` : Contracts: 22 kept, 0 broken.
- Aucune migration et aucun import `apps.calepinage` ajouté (`git diff f2863682be` vide sur ces deux points).
- `python manage.py test apps.ventes.tests.test_moteur_golden_build_quote_data --keepdb --noinput` : Ran 1 test in 11.031s, OK (RAPIDE).
- `python manage.py test apps.ventes.tests.test_quote_engine --keepdb --noinput` : Ran 17 tests in 93.498s, OK (RAPIDE).
- `python manage.py test apps.ventes.tests.test_quote_engine_amot20_onepage_dernier_bloc --keepdb --noinput` : Ran 17 tests in 9.497s, OK (RAPIDE).
- `python manage.py test apps.calepinage.tests.test_imports_croises_ventes --keepdb --noinput` : Ran 5 tests in 3.975s, OK (RAPIDE). Le rouge préexistant noté ailleurs n'apparaît pas sur cette base.

## Questions de décision
1. La règle doit-elle aussi couvrir le une page commercial et agricole ? Elle est aujourd'hui limitée au résidentiel, selon le « Given » de la tâche.
2. Le texte d'option de D-AGNR-6 dit « nouveaux rendus seulement », alors que D-ACAL-181/194 ne prévoient pas de coupure. J'ai appliqué l'absence de coupure, sur consigne de l'orchestrateur.
3. Un devis signé est exclu quelle que soit sa date de signature : faut-il borner cette exclusion ?
4. La page publique retire l'économie même pour un devis accepté ou signé : faut-il l'aligner sur D-ACAL-194 ?

## Non vérifié
- Base MIGRÉE et CI.
- Suite frontend.
- Aperçu à l'écran, re-tracé de bout en bout.
- Environnement : le module amot20 appelle `build_quote_data` sans `rendu_sans_reseau`. PVGIS a été bloqué par le proxy (403) et le repli hors ligne a été utilisé. Ce comportement est préexistant ; aucun réseau n'est requis par mes changements.
