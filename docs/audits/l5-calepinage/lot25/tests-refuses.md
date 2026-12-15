# Tests refusés à la relecture (15/12/2026)

Réponse à `contre-verif-38.md` pour les treize verdicts « TEST NOMMÉ » refusés.
Branche `cloud/tests-refuses`, partie de `origin/dev-lot25` (3117c1741b), qui réunit `cloud/tests-serveur` et `cloud/tests-mixte-a`.
Tests seulement : aucun code du produit, golden, `contract_samples` ni liste d'exceptions touché. Aucun passage en CI (pas de PR) : tout est vert en local.

## Bilan

| Tâche | Zone | Résultat |
|---|---|---|
| ACAL1196 | serveur | test écrit |
| ACAL1237 | serveur | test écrit |
| ACAL1639 | serveur | **DÉFAUT** |
| ACAL1672 | serveur | test écrit |
| ACAL1744 | serveur | deux tests écrits |
| ACAL967 | écrans | test écrit |
| ACAL1245 | écrans | test écrit |
| ACAL1306 | écrans | test écrit |
| ACAL993 | mixte | test écrit ; clause 3 (HTTP) non faite |
| ACAL1340 | mixte | déjà couvert par le test de `cloud/tests-mixte-a` ; rien ajouté |
| ACAL508 | toit | **DÉFAUT** |
| ACAL1641 | toit | **NON ÉCRIT** : pas de point d'accroche |
| ACAL1966 | toit | deux tests écrits |

## Tests écrits

| Tâche | Test (chemin réel) | Vert | Mutant exécuté → rouge |
|---|---|---|---|
| ACAL1196 | `apps/ventes/tests/test_acal_liste_blanche_3d_publique.py::ListeBlanche3DPublique::test_acal1196_vue_publique_brouillon_rapide_roof_layout_null` : vue publique par le client HTTP ; `roof_layout` nul, pas de `calepinage_options`, motif journalisé | module : 11 tests | `ventes/public_views.py`, condition de conception rapide → `if False:` : `no logs of level INFO or higher triggered on apps.ventes.public_views` |
| ACAL1237 | `apps/ventes/tests/test_acal_ombrage_etude_devis.py::OmbrageEtudeDevisTest::test_acal1237_base_non_nulle_avant_envoi_identique_apres_envoi_et_resimulation` : base NON NULLE avant l'envoi, égale après l'envoi, après une re-simulation, sur deux rendus du résolveur de production du PDF | module : 28 tests | `ventes/domain/envoi.py`, écriture de la base → `pass` : `None != {'kwh_kwc_annuel': 9.0, …}` |
| ACAL1672 | `apps/calepinage/tests/test_acal_norme_et_variabilite.py::IncertitudeRelueApresSimulationTest::test_acal1672_composantes_et_sources_relues_en_base_et_par_l_api` | module : 15 tests | `services/electrique.py`, `composantes[:1]` au résultat servi : `Lists differ` ; `services/simulation.py`, `composantes[:1]` : `1 not greater than or equal to 2` |
| ACAL1744 | `apps/calepinage/tests/test_calx297_rapport_etude.py::ConsommationEtSectionsOmisesTest::test_acal1744_origine_facture_lead_rendue_profil_de_la_facture` et `::HorsReseauTest::test_acal1744_tableau_mensuel_nomme_les_douze_mois` | module : 107 tests | `services/documents/libelles_document.py` → `'facture_lead'` : `'profil de la facture' not found in …` (rejoué par l'orchestrateur de la session) ; `rapport/hors_reseau.py::_mois`, numéro sauf pire mois : `Lists differ: ['1', '2', …] != ['Janvier', 'Février', …]` |
| ACAL967 | `frontend/src/pages/ventes/ToitureDesign.acalGenererLead.test.jsx`, « ACAL967 » : atelier monté avec le titre « Calepinage (copie) », statut de chargement lu à l'écran | fichier : vert | `useAtelierBoot.js`, statut écrit sans `phraseCalepinageCharge` : 1 failed, 5 passed |
| ACAL993 | même fichier, « ACAL993 » : quatre gestes sans enregistrement puis 3,2 s d'horloge réelle ; une seule lecture de design-context | fichier : vert | relecture toutes les 1,5 s : `called 1 times, but got 7 times` ; relecture à chaque `pointerdown` : 13 appels |
| ACAL1245 | `frontend/src/features/crm/workspace/LeadWorkspace.test.jsx`, « ACAL1245 » : fiche du lead montée avec le VRAI `AssigneePicker` (commutateur `assigneeReel` ajouté à l'aide de test `src/test/leadWorkspaceMocks.jsx`, simulé par défaut), responsable servi absent de la liste chargée | fichier : 20 tests | `LeadWorkspace.jsx`, `users = usersCharges` : 1 failed |
| ACAL1306 | `frontend/src/features/calepinage/commun/PretAEnvoyer.test.jsx`, « ACAL1306 » : liste rendue en groupes, vraie feuille `55-etape-documents.css` chargée, le détail est apparié à la règle `.cdoc-ligne-detail` (`-webkit-line-clamp: 2`, `overflow: hidden`) | fichier : 43 tests | `GroupesPretAEnvoyer.jsx`, classe du détail renommée : `expected undefined to be truthy` |
| ACAL1966 | `apps/web/src/scripts/roofPro11/motifPanVide.test.ts`, deux cas « ACAL1966 » : `statutSurfaceTropPetite` appelé tel quel, et `createOptimizer(…).liveResolveFlat()` (donc `motifPanActif`) dont on lit la note | fichier : 16 tests | `statutPanVide.ts`, contour et retraits d'arête → `undefined, undefined` : `expected 'Aucun module : le retrait de rive (0,…' to be 'Aucun module : les retraits saisis su…'` (rejoué par l'orchestrateur) ; même mutant sur `optimizer.ts::motifPanActif` : rouge |

## Défauts trouvés (non corrigés)

- **ACAL1639.** Entrée : un calepinage réel dont le toit est tracé sans module (pan avec sommets et 0 module, ou zones vides), passé à `construire_contexte` puis `manquants_de_simulation`. Attendu : cible `panneaux`. Vu : cible `toit` dans les quatre cas joués, `plans_poses = []`. Cause lue : `apps/calepinage/services/chaines.py`, `if modules <= 0: continue` retire tout pan sans module avant le refus ; la branche n'est atteinte que par un dictionnaire fait main.
- **ACAL508.** Entrée : la note de source d'image créée par `mapDraw.ts::ensureImageSourceNote`. Attendu : 12 px minimum et couleur d'un jeton de l'ERP. Vu : classes `rp9-image-source text-xs opacity-70` ; la taille est tenue (`text-xs` = 12 px), aucune couleur de jeton n'est posée (couleur héritée, opacité seule) et aucune règle CSS ne vise `.rp9-image-source`.

## Non écrit

- **ACAL1641.** Le survol est une fermeture anonyme `map.on('mousemove', …)` dans `roof-tool-pro11.ts`, et `setAffectationChaines` est une méthode de l'objet rendu par `initRoofToolPro8` (maplibre, three, WebGL), qu'aucun test ne peut monter. Sans export d'une fonction de branchement du survol et d'une fonction qui pose l'affectation, le maillon n'a pas de point d'accroche ; aucun test factice n'a été écrit.
- **ACAL993, clause 3** (moteur en échec ⇒ `indisponible` par HTTP) : côté serveur, non faite ici.
- **ACAL1340.** Le test `ACAL1340` de `cloud/tests-mixte-a` ouvre déjà l'atelier en `?mode=expert&onglet=horizon` et affirme la palette. Sur cette branche il rougit quand on retire `choisirPaletteAcces('atelier')` de `useAtelierBoot.js`, et aussi sous « pas de palette si le drapeau Expert est posé ». Le mutant du relecteur (« l.427 ») n'a pas été retrouvé à cette ligne ; hypothèse non vérifiée : mesuré avant ce test.

## Réunion des branches

- Conflits résolus en gardant les deux côtés : `test_acal_dryrun_niveau_15_seul.py`, `test_ciq118_etude_ci_preview.py`, `core/tests/test_agr116_conception.py`, `cablageModules.test.ts`, `shadingUi.test.ts`.
- **Deux tests ACAL1227 de `cloud/tests-serveur` retirés ici** (`test_ciq118_etude_ci_preview.py`) : ils affirmaient l'alerte « facture d'été non lue », que ACAL1230 (D-CIQ-28), arrivé depuis sur `dev-lot25`, ne sert plus sur ce cas. Les tests d'ACAL1230 du même module affirment le nouveau comportement. Ils existent encore sur `cloud/tests-serveur` (base plus ancienne).

## Limites

- ACAL1237 : pas de comparaison des octets du PDF ; la preuve passe par le résolveur que le PDF lit.
- ACAL1672 : le P90 reste masqué dans cette simulation ; le test porte sur les composantes.
- ACAL1744, origine : section du rapport rendue, pas le PDF entier.
- ACAL993 : attente réelle de 3,2 s (une horloge simulée posée après le démarrage ne capte pas l'intervalle).
- Base locale créée sans rejouer les migrations ; PVGIS doublé.

## Rejeu de la branche réunie

- 62 modules Python de la branche rejoués un par un sur `dev-lot25` 3117c1741b : 61 verts.
- 1 non concluant ici : `apps.stock.test_ciq101_produit_ci::TestMigration::test_aller_retour_des_etats` (test existant, qui rejoue une migration) échoue avec `NodeNotFoundError` parce que la base locale est créée sans migrations ; à lire en CI.
- Frontend : les fichiers touchés ici et les deux fichiers de l'outil de toit résolus à la réunion sont verts (`vitest`) ; les autres fichiers frontend de `cloud/tests-mixte-a` n'ont pas été rejoués.
