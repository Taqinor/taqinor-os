# Lot 25 — `cloud/budget-detail` (session cloud)

Branche partie de `origin/dev-lot25` (bdcd40f2b9). Tête : voir `git log` (les trois commits de code ci-dessous sont déjà dans `origin/dev-lot25` 3117c1741b, pliés par l'orchestrateur).

## Plafond du détail d'un calepinage : 26 → 22 requêtes (plafond 25 inchangé)
- 64ed3d060e — une seule lecture du lead et une seule des paramètres par requête de détail : mémo de portée requête dans `apps/calepinage/selectors.py` (`detail_lu_une_fois`, `lead_lu`), ouvert seulement par `retrieve`. Aucune logique de `facture_du_lead_lue` ni d'`empreinte_simulation` touchée, aucune empreinte changée, `docs/query-budgets.yml` intact.
- Preuve : `test_calx390_budgets_requetes` + `test_api_detail`, 29 tests verts ; détail mesuré à 22.
- Non couvert : `views/bibliotheque.py` appelle aussi `detail_calepinage`, sans le mémo (aucun budget ne le mesure).

## Modules touchés par la réunion (28 modules calepinage et ventes, 806 tests)
Trois échecs et une erreur, tous déjà rouges sur bdcd40f2b9 sans mes commits :
- cbfe0cff99 — `test_acal_consommation_proposee` (2 tests) : les tests passaient la déclaration en 2ᵉ argument positionnel (`contexte`) ; appel corrigé en `consommation=`, aucune assertion changée.
- 69728f47ac — `test_acal1629_balayage_meteo_indecise_dit_la_fenetre` : `tasks.py::_publier_echec` écrivait « champ : motif » dans le message ; il écrit le motif seul (D-ACAL-228), le champ reste servi dans `elements[0].champ`. Lecteurs du message côté écran (`BackgroundJobsBell.jsx`, `suiviSimulation.js`) : aucun découpage du préfixe trouvé, par simple recherche, pas à l'écran.
- NON plié — `test_acal_dryrun_inclinaison_20…test_ecriture_avalee_comptee_rendu_incomplet` : le test attend une ligne que la commande n'a jamais imprimée sous cette forme (rouge depuis sa création, 4d87e97581). Proposition sur `origin/cloud/budget-detail-c` (a381619a79) : elle change l'assertion, donc à décider par l'orchestrateur.
- Après pli des deux correctifs : les trois modules concernés, 91 tests verts.

## Passage complet (`apps.calepinage`, `apps.ventes`, `core`, `apps.parametres`, 24 886 tests, en série sur trois bases)
Lancé sur 922b581eaf (avant les deux correctifs ci-dessus). Pas terminé à l'heure de ce rapport (plus de 33 minutes, trois processus) : aucun verdict, donc rien de prouvé par lui. Le résultat sera ajouté ici dès qu'il tombe.

## Rouges vus sur mon ancienne tête de dev-lot25, non corrigés (à revérifier sur 3117c1741b)
- `node --test` : `calepinageApi.golden.test.mjs` (`moteur.resultat` passe maintenant `config:{silencieuxExpiration:true}`) et `e2eHooks.test.mjs` (`cal-devis-signe` de `BoutonDevis.jsx` absent du contrat). Golden et contrat non modifiés.
- Gardes : `check_forme_code` (fichiers ≥ 2 000 lignes qui grossissent, `simuler_calepinage` à 110 lignes), `check_test_placement` (8 nouveaux fichiers de test), `check_tests_source_regex` (`barreActionsBureau.test.mjs`).

## Limites de cette machine
Pas de MinIO, pas de PVGIS (hôtes refusés), pas de Docker ni de PowerShell : les tests qui en dépendent ne prouvent rien ici. Rien n'a été joué à l'écran, aucune spec Playwright, aucun palier `pdf`/`slow`.
