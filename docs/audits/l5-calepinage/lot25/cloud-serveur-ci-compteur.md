# ci-compteur — ACAL1231 + D-CIQ-29

Statut : FAIT. Branche cloud/ci-compteur, commit 43e777578c (poussé), base 2909ce1b8b.
Déjà fait ? Non : `git log --all -S sans_smart_meter_huawei_orphelin` et `-S COMPTAGE_HUAWEI_NON_COMPOSE` ne renvoient rien.
Modèle de base : RAPIDE (test_erp_cicompteur, settings_rapide, --keepdb). La base MIGRÉE n'était pas disponible.
Environnement : `. scratchpad/env.sh && export DB_NAME=erp_cicompteur PYTHONPATH=scratchpad/rapide DJANGO_SETTINGS_MODULE=settings_rapide`, puis `cd backend/django_core`.

## Lecture de « total inchangé »
- A (retenue, prudente) : le Smart Meter Huawei n'est retiré que là où QJR200 le retirait déjà du total, c'est-à-dire l'option « avec » d'un devis à DEUX options dont les onduleurs ne sont pas tous Huawei. Un devis mono « avec » (QJR300 : compteur imprimé et facturé) garde son compteur. Aucun total client ne bouge.
- B (lecture littérale de D-CIQ-29, non retenue) : retirer le compteur de tout panier non-Huawei. Le total d'un nouveau devis mono « avec » baisserait du prix du compteur. Décision fondateur manquante.

## Tests (commande : python manage.py test <module> --keepdb --noinput)
ROUGE (code de base, tests finaux) : apps.ventes.tests.test_ciq302_option_servie_ci → `Ran 35 tests in 6.440s` / `FAILED (failures=1, errors=6)`.
VERT :
- apps.ventes.tests.test_ciq302_option_servie_ci | Ran 35 tests in 6.914s | OK
- apps.ventes.tests.test_ciq115_composition_ci | Ran 44 tests in 0.096s | OK
- apps.ventes.tests.test_ciq120_devis_auto_ci | Ran 95 tests in 76.809s | OK
- apps.ventes.tests.test_conception_lead (goldens) | Ran 214 tests in 556.886s | OK
- apps.ventes.tests.test_pv78_conception_lead | Ran 19 tests in 1.094s | OK
- apps.ventes.tests.test_amot62_ci_options_divergentes | Ran 15 tests in 26.884s | OK
- apps.ventes.tests.test_ciq116_taille_ci | Ran 85 tests in 18.465s | OK
- apps.ventes.tests.test_ciq117_etude_schema_ci | Ran 16 tests in 0.017s | OK
- apps.ventes.tests.test_ciq206_flux_ci | Ran 68 tests in 17.211s | OK
- apps.ventes.tests.test_ciq118_etude_ci_preview | Ran 57 tests in 11.132s | OK
- apps.ventes.tests.test_revision_aval_financier | Ran 15 tests in 12.110s | OK
- apps.ventes.tests.test_tva_ligne_produit | Ran 17 tests in 0.952s | OK
- apps.ventes.tests.test_watt_defauts_uniques | Ran 51 tests in 2.265s | OK
- apps.stock.test_ciq103_articles_ci | Ran 20 tests in 21.076s | OK
- apps.stock.test_ciq123_paliers_vente | Ran 9 tests in 0.134s | OK
- apps.calepinage.tests.test_imports_croises_ventes | Ran 5 tests in 2.856s | FAILED (failures=1). PRÉEXISTANT : même échec sur la base 2909ce1b8b dans wt-base25 (Ran 5 tests in 3.171s, FAILED). Il y a 26 importeurs de apps.calepinage pour un plafond de 25, et mon diff n'ajoute aucun import calepinage.
- lint-imports (backend/django_core) : Contracts: 22 kept, 0 broken (exit 0).
- flake8 --extend-ignore=E501 et py_compile sur les 3 fichiers : propres.
Mutants (6/6 rouges, test_ciq302) : sans wrapper, any au lieu de all, sans contrôle de marque, sans contrôle « smart meter », appliqué à tout choix, retrait toujours (même panier Huawei). Chaque mutant donne FAILED.
Avant/après sur le même jeu (scratch cicompteur_py, avant.json/apres.json, `Ran 1 test … OK` des deux côtés) : total_ttc et option_totaux sans/avec identiques dans les 3 cas (deux, sans, avec mono), et le nombre de batteries est identique. Seul le cas « deux » diffère : la ligne compteur sort de l'aperçu « avec », le coût « avec » de l'aperçu baisse jusqu'à égaler les lignes du devis, et la ligne compteur du devis passe de variante commune à « sans ».

## Devis existants jamais réécrits
- Le nouveau paramètre n'est passé que par les deux appels à _dimensionner de option_avec_de_l_etude, sur un choix non imposé.
- Les chemins `imposee` et `_recomposer` ne sont pas touchés. `_recomposer` est appelé seulement sur un geste utilisateur : revision_visite_ci.py:153/168/180 et recomposition_batteries_ci.py:106/120.
- rafraichir_etude_ci_devis (etude_ci.py:1929) passe par l'option imposée des lignes.
- Appelants du chemin neuf : aperçu etude_ci_view.py:152, création conception/decisions.py:280/285, etudes_lignes.py:311.

## Non vérifié / restes
- Base MIGRÉE, PDF réel (seul build_quote_data est testé), CI complète.
- Compteur sans marque (« Smart Meter C&I ») : QJR200 le retire aussi du panier « avec » au devis, mais il reste composé à l'aperçu. La divergence aperçu/devis demeure pour ce cas ; je l'ai gardé ainsi pour ne pas bouger les goldens. Décision manquante.
- Option « sans » à onduleurs réseau non-Huawei : non traitée, cela demande etude_ci.py hors de mes fichiers.
- Dongle Wi-Fi Huawei : même règle QJR200, non traité.
- Quel compteur composer pour Deye : question ouverte, signalée par l'alerte interne.
- L'alerte interne COMPTAGE_HUAWEI_NON_COMPOSE de l'option « avec » n'est pas remontée dans l'aperçu, qui ne remonte pas non plus les alertes de composition « avec » existantes. Testée seulement au niveau pur.
- Attribution : la consigne demandait « Claude Fable 5.2 » ; j'ai suivi le rappel système (Claude Opus 5.5 plus la ligne Claude-Session).
