# Tests refusés à la relecture — zone serveur (15/12/2026)

Réponse à `contre-verif-38.md` (branche `cloud/relectures`) pour les cinq tâches de la zone serveur.
Les tests sont sur `cloud/tests-serveur` (tête `5827e83dfd`), dans des modules existants, sur l'appelant réel.
Verts en local sur base sans migrations rejouées ; aucun passage en CI (pas de PR). Aucun code du produit touché.

| Tâche | Résultat | Test (chemin réel) | Vert | Mutant exécuté → rouge |
|---|---|---|---|---|
| ACAL1196 | test écrit | `apps/ventes/tests/test_acal_liste_blanche_3d_publique.py::ListeBlanche3DPublique::test_acal1196_vue_publique_brouillon_rapide_roof_layout_null` : vue publique `…/proposal/<jeton>/data/` par le client HTTP ; `roof_layout` nul, pas de `calepinage_options`, motif journalisé ; le même devis envoyé ou en conception complète sert ses zones | module : Ran 11 tests, OK | `ventes/public_views.py` l.581, condition de conception rapide → `if False:` : `AssertionError: no logs of level INFO or higher triggered on apps.ventes.public_views` |
| ACAL1237 | test écrit | `apps/ventes/tests/test_acal_ombrage_etude_devis.py::OmbrageEtudeDevisTest::test_acal1237_base_non_nulle_avant_envoi_identique_apres_envoi_et_resimulation` : base affirmée NON NULLE avant l'envoi, puis égale après `geler_document_engage`, après une re-simulation à nombre de modules différent, sur deux rendus du résolveur de production du PDF | module : Ran 28 tests, OK | `ventes/domain/envoi.py` l.523, écriture de la base → `pass` : `AssertionError: None != {'kwh_kwc_annuel': 9.0, …}` |
| ACAL1639 | **DÉFAUT**, pas de test | voir ci-dessous | — | — |
| ACAL1672 | test écrit | `apps/calepinage/tests/test_acal_norme_et_variabilite.py::IncertitudeRelueApresSimulationTest::test_acal1672_composantes_et_sources_relues_en_base_et_par_l_api` : simulation réelle (météo rejouée), 2 composantes ou plus avec nom, source et σ non vides, relues en base, ré-enregistrées et relues, puis lues par `GET resultat/` | module : Ran 15 tests, OK | `services/electrique.py` l.1992, `composantes[:1]` : `AssertionError: Lists differ` (lecture API) ; `services/simulation.py` l.1670, `composantes[:1]` : `1 not greater than or equal to 2` |
| ACAL1744 | deux tests écrits | `apps/calepinage/tests/test_calx297_rapport_etude.py::ConsommationEtSectionsOmisesTest::test_acal1744_origine_facture_lead_rendue_profil_de_la_facture` (section rendue : « profil de la facture », jamais `facture_lead`) et `::HorsReseauTest::test_acal1744_tableau_mensuel_nomme_les_douze_mois` (douze en-têtes en lettres, aucun numéro nu) | module : Ran 107 tests, OK | `services/documents/libelles_document.py` l.376 → `'facture_lead'` : `AssertionError: 'profil de la facture' not found in …` (rejoué par l'orchestrateur de cette session) ; `rapport/hors_reseau.py::_mois`, numéro sauf pire mois : `Lists differ: ['1', '2', '3', …] != ['Janvier', 'Février', …]` |

## Défaut trouvé : ACAL1639

- Entrée : un calepinage réel dont le toit est tracé sans module (pan avec sommets et 0 module, ou zones vides), passé à `construire_contexte` puis `manquants_de_simulation`.
- Attendu : cible `panneaux` (« Poser les panneaux »), `manquants_simulation.py::_cible_sans_module`.
- Vu : cible `toit` dans les quatre cas joués, `plans_poses = []`.
- Cause lue : `apps/calepinage/services/chaines.py`, construction des pans posés, `if modules <= 0: continue` retire tout pan sans module avant le refus. La branche n'est atteinte que par un dictionnaire fait main.
- Non corrigé. Le verdict de la tâche passe à DÉFAUT dans `verdicts-cloud-serveur.md`.

## Limites

- ACAL1237 : pas de comparaison des octets du PDF ; la preuve passe par le résolveur de production que le PDF lit, pas par un rendu complet.
- ACAL1672 : le P90 reste masqué dans cette simulation (base incomplète) ; le test porte sur les composantes.
- ACAL1744, origine : le test rend la section du rapport, pas le PDF entier.

## Non fait, hors du périmètre donné à cette session

Zone serveur seulement, branches `cloud/tests-serveur` et `cloud/verdicts-serveur` seulement. Donc pas faits ici :
les huit tâches des autres zones (967, 1245, 1306, 993, 1340, 508, 1641, 1966), la branche `cloud/tests-refuses`,
et la réunion de `cloud/tests-serveur` avec `cloud/tests-mixte-a`. Demandé à Reda.
