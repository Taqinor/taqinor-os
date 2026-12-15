# ACAL1220 — Une page résidentielle sans consommation connue : économie estimée omise

> **À LIRE D'ABORD (reprise B1)**
> 1. **Valeur à confirmer : la borne de l'exclusion « accepté ou signé ».** Ce n'est PAS une date écrite à l'avance. C'est l'instant où le code de `c50bbcbcd1` commence à servir en production. La première connexion d'un processus serveur pose la clé `en-service:ventes.une_page_sans_economie` dans `core.IdempotencyKey`. C'est le même mécanisme que le lot 22, la table existe déjà, il n'y a aucune migration, et le retour arrière du déploiement efface cette clé.
>    Ce que la borne change :
>    - Accepté (jour d'acceptation strictement antérieur au jour de la borne, heure de Casablanca) ou signé électroniquement avant la borne : l'économie est gardée.
>    - Accepté le jour même, ou après : l'économie est omise. C'est le choix prudent : un chiffre retiré ne réapparaît jamais. En contrepartie, un devis accepté le matin même de la mise en service perd sa vignette.
>    - Acceptation sans date : comptée comme antérieure, donc gardée.
>    - Tant que la clé est absente (aucun processus serveur n'a encore tourné) : tout devis accepté ou signé garde l'économie.
>    - À confirmer : ce choix de borne, et le traitement du « jour même ».
> 2. **BLOQUANT, hors accord golden : `apps.ventes.tests.test_regles_calcul_rendu_origine.RenduReglesOrigineTests.test_devis_envoye_rendu_comme_avant_les_correctifs` est ROUGE depuis `bc843852cc`**, pas à cause de B1.
>    - 13 cas `__onepage` aux règles d'origine (niveau 1) gagnent la clé `une_page_sans_economie` et changent d'empreinte dans `golden/regles_calcul_origine.json`.
>    - Preuve : copie `git archive f2863682be` → `Ran 1 test … OK` ; copie `git archive bc843852cc` → `FAILED (failures=1)`, mêmes 13 cas ; HEAD → mêmes 13 cas.
>    - Ce n'est pas un faux rouge : la règle retire un chiffre à ces devis, voulu par D-ACAL-181.
>    - Correction possible, mais seulement avec l'accord de l'orchestrateur : ajouter `('une_page_sans_economie',)` à `CLES_HORS_RENDU_ORIGINE` (liste d'exceptions), ou recapturer `regles_calcul_origine.json`. Je n'ai touché ni l'un ni l'autre.
>    - Je ne l'avais pas rejoué au premier passage : c'est mon oubli.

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


## Reprise B1 (commit `c50bbcbcd1`, poussé)
- **Mécanisme réutilisé, sans recopie.**
  - `selectors_deploiement` : le lecteur est généralisé (`_instant_en_service(cle)`). Nouvelles fonctions : `instant_une_page_sans_economie()` et la clé `CLE_UNE_PAGE_SANS_ECONOMIE`. `marquer_mise_en_service` pose maintenant les clés de `CLES_MISE_EN_SERVICE` (la plus ancienne gagne).
  - Le lot 22 est inchangé : son instant, déjà passé, n'est PAS réutilisé. Un devis accepté entre ce lot et la nouvelle règle a vu l'économie et la garde.
- **Prédicat daté.**
  - `regles_calcul.accepte_ou_signe_avant_retrait(devis, retrait)` étend D-ACAL-194 à l'acceptation, au jour (`date_acceptation` est un DateField).
  - La signature passe par `_signe_electroniquement_avant_retrait` existant ; elle n'est lue que si l'acceptation ne suffit pas.
  - `ci/onepage.drapeau_une_page_sans_economie` lit ce prédicat avec l'instant de la règle. Il n'importe plus `is_devis_accepte` ni `devis_est_signe`.
- **Tests, rouge d'abord** (module amot20) : `Ran 12 tests … FAILED (failures=3, errors=1)`. Les 3 cas « après la borne » échouent et le test du mécanisme lève une AttributeError ; « avant la borne » passe déjà. Vert : `Ran 20 tests … OK`.
  - Après la borne : accepté le lendemain, accepté le jour même, signé ensuite → pas d'économie.
  - Avant la borne : rendu HTML identique à la référence d'avant la mise en service ; signé avant la borne → économie gardée.
  - Clé posée par `marquer_mise_en_service`, une seule fois, préfixe `en-service:`.
- **Mutants**, chacun vu rouge puis restauré :
  - borne retirée → FAILED (failures=3, errors=1) ;
  - jour même compté avant (`<=`) → FAILED (failures=2) ;
  - borne trop stricte (aucun devis gardé) → FAILED (failures=3).
- **Goldens.** Le golden `build_quote_data` repasse sans UPDATE ; `git status` ne montre aucun fichier golden modifié. `accepte_signe__onepage` et les 9 goldens déjà recapturés n'ont pas bougé. Aucun autre golden touché, mais voir le bloquant n° 2 en tête.
- **Facultatifs traités.**
  - `selectors_listes.devis_pour_les_totaux` précharge `signature`. Le coût n'a pas été re-mesuré par une sonde de requêtes ; `test_aprf6_liste_sans_conception` est OK, mais il n'exerce pas forcément ce chemin.
  - Docstring de `OnepageSansAncrageTests` mise à jour ; docstring du module `ci/onepage.py` corrigée (« aucun accès base », avec son exception).
- **Gardes** (RAPIDE, `test_erp_unepage`, depuis `backend/django_core`) :
  - `flake8 --max-line-length=120` sur les 5 fichiers : 0 ligne ; py_compile OK.
  - `lint-imports` : Contracts: 22 kept, 0 broken.
  - 0 migration ; 0 import `apps.calepinage`.
  - `python manage.py test apps.ventes.tests.test_moteur_golden_build_quote_data apps.ventes.tests.test_quote_engine apps.ventes.tests.test_quote_engine_amot20_onepage_dernier_bloc --keepdb --noinput` : Ran 38 tests in 110.514s, OK (RAPIDE).
  - Le vrai PDF d'une page : `test_acal1220_une_seule_page_sans_trou_ni_titre_orphelin` (WeasyPrint + fitz, 1 page), inclus dans cette commande.
  - `python manage.py test apps.ventes.tests.test_aprf6_liste_sans_conception apps.ventes.tests.test_regles_calcul_nouveaux_rendus apps.calepinage.tests.test_imports_croises_ventes --keepdb --noinput` : Ran 120 tests in 43.619s, OK (RAPIDE).
  - `python manage.py test apps.ventes.tests.test_regles_calcul_rendu_origine --keepdb --noinput` : Ran 18 tests, FAILED (failures=1) (RAPIDE). Voir le bloquant n° 2.
- **Fichiers touchés hors de la liste initiale :** `domain/regles_calcul.py`, `selectors_deploiement.py`, `selectors_listes.py`.
- **Limite connue :** `date_acceptation` est saisissable dans le passé (`accept_devis`). Une acceptation antidatée avant la borne garde donc l'économie.
- **Non vérifié :** base MIGRÉE, CI, nombre de requêtes de l'en-tête après préchargement, comportement réel de la clé en production (non déployé, par règle).
