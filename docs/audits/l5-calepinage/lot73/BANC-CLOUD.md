# Banc de test cloud — lot 73

Dernière mise à jour : 23/12/2026, 17 h UTC (état courant en tête ; « Réviser rapide » juste dessous ; tours 3, 2 et 1 archivés ensuite).

## ÉTAT COURANT — `lot69/cloud-vert2` = `9cf9574989`

`9cf9574989` = tête du lot `d59b8e8dc3` + quatre commits du banc (7 fichiers, +40 −8). **Aucun chiffre client changé.** Tout ce que le banc avait poussé avant (`1b927a444d`) est déjà dans votre tête.

### Ce que `cloud-vert2` ajoute à `d59b8e8dc3`

| Rouge fermé (sur `dae5b2ee99`) | Nature | Fichiers | Commit |
|---|---|---|---|
| `test_imports_croises_ventes…test_aucune_hausse` (26 fichiers importeurs, cliquet) | Produit : `ventes/domain/variantes_taille.py` (540b77a1f5) lisait calepinage en direct ; passe par `ventes/selectors_calepinage` | `variantes_taille.py` | `847170b432` |
| `test_acal_liste_forme…test_s_les_totaux_perimes_se_recalculent_par_paquets` (140 requêtes, plafond 60) | Produit : depuis 6bd815fa06 la décision de batterie relisait devis, lignes, produit et fiche par devis ; lecture groupée. **60 pour 60, sans marge** (restent UPDATE devis, `ventes_boncommande`, `ventes_conceptionlead`) | `calepinage/services/batterie.py`, `batterie_du_dossier.py`, `chaines.py`, `produits_de_page.py` | `9daf2eb1ad` |
| `test_acal_compte_surfaces_pose_partout.ConventionFaceTest` ×3 (`'_Calepinage' object has no attribute 'company_id'`) | Test : doublures complétées de `company_id` et de lignes vides, lus depuis 6bd815fa06 | deux fichiers de test | `970491a95c`, `2638366ac3` |

Rejoué sur `9cf9574989` : `test_imports_croises_ventes test_acal_liste_forme test_acal_compte_surfaces_pose_partout test_acal_empreinte_livrable test_calx5_simulation test_qg9_variante_pct` → `Ran 214 tests … OK`. `lint-imports` : 22 kept, 0 broken.

### Suite Django complète, huit lots comme la CI — sur `efaadcd664` (tête `a11671b689` + banc), `--parallel 4`, une base fraîche par lot

| Lot | Tests | Échecs | Erreurs | Rouges |
|---|---|---|---|---|
| 0 | 7 312 | 1 | 0 | `test_acal_liste_forme…par_paquets` (fermé depuis, ci-dessus) |
| 1 | 7 328 | 1 | 0 | `test_imports_croises_ventes…test_aucune_hausse` (fermé depuis) |
| 2 | 7 416 | 0 | 3 | `ConventionFaceTest` ×3 (fermés depuis) |
| 3 | 7 224 | 0 | 0 | — |
| 4 | 959 | 1 | 0 | `test_split_devis_solar…test_empreintes_html_identiques` (propre au banc) |
| 5 | 7 040 | 0 | 0 | — |
| 6 | 7 776 | 0 | 0 | — |
| 7 | 7 716 | 0 | 0 | — |
| `--tag=pdf` (calepinage, ventes, crm) | 321 | 2 | 0 | voir « reste rouge » |

Total 52 771 tests, 6 rouges, aucun lot avorté. **Non rejoué en entier sur `9cf9574989`** (36 commits de plus côté lot) : seuls les modules rouges et leurs voisins l'ont été.

### Reste rouge sur ce banc (liste nominative)

1. `apps.ventes.tests.test_quote_engine_snapshot.TestQuoteEngineGoldenSnapshots.test_full_format_three_pages` — image de référence `residentiel_full_p3.png` en retard (18,4 % d'écart, page 3 seule, montants identiques, toujours 3 pages) sur quatre changements voulus : f135522915 (visite gratuite avant signature), ad518d8463 (« barème national de référence »), 0a34874414 (QR sans logo), 94dd6e273a (options insécables). Déjà rouge au nocturne du 22/12 sur `main`. **À régénérer dans l'image CI** (`manage.py update_pdf_baselines`, ne committer que ce PNG) : ici la flèche « → » sort dans une police de repli, l'image serait fausse.
2. `apps.ventes.tests.test_moteur_golden_legacy…test_render_html_for_identique_au_golden` — un cas sur 21 (`etude_production_unique`), pixels du graphe matplotlib ; texte et chiffres identiques ; rouge aussi au commit de capture rejoué ici, vert en CI. **Propre au banc.**
3. `apps.ventes.tests.test_split_devis_solar…test_empreintes_html_identiques` — **propre au banc** (connu).
4. `test_nightly_qa_scripts` (garde) — `pwsh` absent, **propre au banc**.
5. À surveiller : `test_calx390_budgets_requetes` ×4 (`resultat/` 16 requêtes pour 15 ; « 2 != 1 ») rouges quand le module tourne **après** d'autres modules batterie dans le même processus (`--parallel 1`, vu par deux lanes, y compris sur votre base 3e4deb6565), **verts** seul (`Ran 28 … OK`) et dans le passage complet. Dépendance à l'ordre (cache ?), cause non cherchée.

### Ce que le banc a fermé depuis `880ccfe312` et que vous avez repris

- 13 tests en retard sur des changements voulus (3197f33c69 mentions internes retirées, 6c4b070e8b zone « laissée libre », c3ed00b2f6 ni numéro interne ni empreinte, 7a4f66ae0d marges non mesurées, 268a1a1cbc cartouche sans « Moteur », aacd439dff / D-ACAL-45 pas de méthode des économies sans consommation) ; contrat `rapport_etude.json` (« Régime de preuve ») et `EMPREINTE_DU_RENDU` refigée (`VERSION_RENDU` 4 inchangée).
- Gardes : `check_money_rounding` (variantes_taille.py:74, `total` → `nb_panneaux`), `check_override_registry` (quantité écrite par `porter_quantite`), `check_frontend_query_params` (`ToitureDesign.jsx:971`, zéro ligne nette). `check_frontend_errors` et `check_forme_code` : vos versions gardées.

### JavaScript et gardes sur `9cf9574989`

| Suite | Résultat |
|---|---|
| vitest `frontend` | 1 150 fichiers, 14 563 tests, tous verts |
| `node --test "src/**/*.test.mjs"` | 4 736 tests, 0 échec |
| `apps/web` : `npm run check`, `npm run build`, vitest | verts ; 366 fichiers, 11 423 tests |
| `check_openapi_schema.py` | OK, 8 265 opérations, instantané à jour |
| `check_forme_code`, `check_test_placement` (`--base origin/main`), `codemap_fingerprint --check` | OK |

`ci_guards.py stage-names` et `backend-lint-fast` : joués en entier sur `a70d0ea036` seulement (rouges d'alors tous fermés sauf `pwsh`) ; **pas rejoués en entier sur `9cf9574989`**.

### À trancher (non corrigé)

- `quote_engine/residential/trust.py:526-536` : le PDF résidentiel imprime « Comment nous calculons vos économies » en page 3 quand aucune économie n'y figure (devis sans facture) ; pas de garde `ancrage_reel_absent`, contrairement au moteur legacy. Contredit D-ACAL-45 ; à décider avant de régénérer l'image de la page 3.
- `contract_samples/rapport_etude.json` : `motif_si_absent` de « preuve » dit encore « Aucune empreinte d'entrée publiée… », terme interne que 3197f33c69 retirait ailleurs. Non vérifié s'il peut s'imprimer chez un client.
- Aucun test ne nomme `creer_variante_de_taille` : les deux retouches de `variantes_taille.py` sont couvertes par les modules de vues seulement.
- Défaut hérité (identique sur 3e4deb6565) : après modification du lead, 113 valeurs de la page publique d'un devis ENVOYÉ bougent (`jours_types`, `offres_tailles`, ex. `jours_types.1.conso_jour_kwh` 33,0 → 48,9), alors que `etude_params` et le bloc `quote` restent figés.

## RÉVISER RAPIDE — `origin/lot69/reviser-rapide` (`187cc0bf75`), base `3e4deb6565`

**Verdict : `187cc0bf75` NON FUSIONNABLE. `lot69/cloud-reviser` (`add655c94e`, poussée) ferme les 7 rouges et l'essentiel du budget, mais ne tient pas le critère « un GET sur un brouillon à jour ne gagne aucune requête » (+5 / +6 en résidentiel, ≈ +40 sur un devis relié à un calepinage) et pose deux choix de comportement à trancher par vous : NON FUSIONNABLE en l'état, fusionnable si vous acceptez ces écarts chiffrés.** Aucun chiffre client changé par `cloud-reviser`.

### 1. Suite `apps.ventes apps.calepinage apps.crm` sur Postgres (27 498 tests, hors `pdf`/`slow`)

`187cc0bf75` : 23 échecs, 4 erreurs. 20 existent aussi sur sa base `3e4deb6565` (tous fermés depuis dans le lot, sauf `split_devis_solar`). **Rouges sur la branche et verts sur la base (7)** — les « 71 échecs » de la lane étaient son harnais :

| Test | Cause | Sort dans `cloud-reviser` |
|---|---|---|
| `test_acal_ombrage_etude_devis…test_acal1237_geler_range_la_base_lue_avant_la_bascule` ; `test_acal_orientation_pose.ToitPlatPartieDeuxTest` ×2 | faux devis sans `version_parent_id`, lu depuis bf85f708f1 (voulu) | tests alignés, `b702709b30` |
| `test_qjr_pipeline_appliquer…test_aucun_chemin_de_production_n_appelle_appliquer` | faux positif : alias `etude_schema as schema` | produit renommé, comportement identique, `513b65144d` |
| `test_qx11_beat_reachability…test_every_shared_task_is_scheduled_or_allowlisted` | tâche `calculer_etudes_revision` non déclarée (34c6eb6fd7) | déclarée « à la demande », `bf901f1b0a` |
| `test_split_devis_domaine` et `test_split_devis_public` `…test_regions_deplacees_fideles` | régions changées exprès (34c6eb6fd7, bf85f708f1) | deux régions recapturées, `9bcb82083c` |

Vérifié sur `add655c94e` : modules des 7 rouges + `test_devis_sent`, `test_payload_paliers_batterie`, `test_etude_horaire`, `test_error_fixes`, `test_refus`, `test_qx33_deposit_success`, `test_qjr134_acceptation_atomique`, `test_acal_reviser_relie`, `test_yopsb13`… → `Ran 535 tests … OK`. Suite complète des trois apps sur `add655c94e` (Postgres, `--parallel 4`) : `Ran 27504 tests … FAILED (failures=19, errors=1)` ; **les 20 rouges sont tous ceux de la base `3e4deb6565`** (aucun nouveau par rapport à `187cc0bf75`, les 7 propres à la branche ont disparu) ; ils sont fermés dans la tête actuelle du lot, sauf `split_devis_solar` (propre au banc) et `test_calx390` ×4 (voir plus haut). Reste à fusionner la tête du lot dans la branche pour le constater.

### 3. Deux « Réviser » simultanés sur Postgres : CONFORME (hérité)

`TransactionTestCase`, deux threads, une connexion chacun, vrai `POST /devis/<id>/reviser/`, trois campagnes de 25 (départ commun ; barrière après `get_object()` ; étude périmée). **75 / 75** : un 201 et un 409 `version_remplacee`, une seule V2, études copiées une fois, aucun 500 ; attente de verrou vue dans `pg_stat_activity`. Même résultat sur la base : la protection est le `select_for_update` de `domain/revision.py:250`. Non couvert : `sur_la_conception=1` en concurrence ; un rendu et le job simultanés sur une V2 périmée.

### 4. Budget de requêtes des GET (devis à jour, après un GET de chauffe ; base / `187cc0bf75` / `cloud-reviser`, rendu PDF simulé)

| Cas | détail | `/proposal/` | `/pdf-partage/` | page (jeton interne) |
|---|---|---|---|---|
| V1 brouillon | 18 / 18 / 18 | 15 / 48 / 21 | 18 / 51 / 24 | 151 / 185 / 158 |
| V2 à jour | 23 / 55 / 28 | 15 / 48 / 21 | 18 / 51 / 24 | 169 / 203 / 176 |
| V2 deux options | 26 / 71 / 31 | 15 / 61 / 21 | 18 / 64 / 24 | 461 / 515 / 475 |
| V2 reliée à un calepinage | 25 / 236 / 65 | 15 / 227 / 56 | 16 / 228 / 57 | 348 / 559 / 388 |
| V2 agricole | 23 / 23 / 23 | 15 / 66 / 15 | — | — |
| V2 C&I sans conso | 24 / 24 / 24 | 15 / 63 / 15 | — | — |
| V2 résidentiel sans panneau | 23 / 32 / 26 | 15 / 86 / 19 | — | — |

Liste : 20 / 20 / 20. Aucun INSERT/UPDATE en plus sur un devis à jour. (Première mesure, PDF réel, base → branche : détail V2 23 → 55, `/proposal/` 40 → 72, `/pdf-partage/` 44 → 76.)

- **Défaut 1 (`187cc0bf75`)** : `etudes_perimees` (`domain/etudes_revision.py:109`) relisait calepinage, variante, devis ×10 et lignes ×2 par bloc. `fb4463072f` lit une fois. Reste +5 (détail) / +6 (rendus) : l'empreinte relit lignes, calepinage, variante, devis, lead. Devis relié : ≈ +40, deux passages du résultat servi (`ombrage_servi`, `productible_pose_servi`) ; les fusionner demande de toucher `calepinage/selectors` — non fait.
- **Défaut 2 (`187cc0bf75`)** : `_recalcul_a_faire` (`etudes_revision.py:165-180`) relançait le calcul à CHAQUE rendu d'une V2 brouillon agricole, C&I sans `etude_ci`, résidentielle sans panneau (3 rendus = 3 recalculs). `add655c94e` : 3 → 0.
- **Choix à trancher dans `add655c94e`** : (a) mémoire de 10 min (`DUREE_SANS_ETUDE_S`) : si le calcul n'a rien produit, un rendu ne le relance pas (PVGIS revenu, un brouillon peut rester sans étude jusqu'à 10 min ; une saisie le relance, l'envoi l'ignore) ; (b) étude agricole ou C&I présente = à jour : un lead ou un calepinage changé ensuite n'est repris qu'à l'enregistrement suivant.
- Brouillon périmé (facture du lead 1 800 → 2 600) : détail et liste sans écriture ; le premier `/proposal/` recalcule (40 → 309 requêtes, écrit `etude_params`, `lock_version`, `prix_par_kwc` ; économie rangée 10 773,75 → 13 566,99 MAD), le second retombe. Sur la base, ce brouillon gardait 10 773,75.
- Devis envoyé ou accepté périmé : mêmes requêtes que la base, `etude_params` et bloc `quote` inchangés par un GET.
- Six tests de budget ajoutés dans `test_acal_devis_revise_evenement.py` (733 lignes) ; 5 sont rouges sur `187cc0bf75`. Les tests de budget existants (yopsb13, aprf3/4/7, perf_n1_devis, amot13, nplus1_acceptation) ne voyaient rien : 27 tests verts sur `187cc0bf75`.
- `cloud-reviser` touche aussi `ventes/domain/etudes.py`, `profils_comparatifs.py`, `horaire/ombrage.py`, `horaire/productible_pose.py`. Non vérifié : rendu PDF réel après `fb4463072f`, exécution par un vrai worker Celery, fusion avec la tête actuelle du lot (la branche part de `3e4deb6565`).

---

## TOUR 3 — branche d'intégration `lot69/cloud-vert2`

**État** : `lot69/cloud-vert2` = `880ccfe312` = tête du lot `9a884cfc90` + trois écarts du banc (ci-dessous). Les sept rouges du passage complet sur `8d04eb6c40` sont verts sur cette intégration (13 modules, 301 tests). Un second passage complet (huit lots, `pdf`, vitest `frontend`, `node --test`, `apps/web`, OpenAPI) tourne sur `880ccfe312` ; rien n'en est lu. Aucun chiffre client changé par le banc dans ce tour.

### Ce que `cloud-vert2` ajoute à la tête `9a884cfc90` (3 fichiers, +8 −7)

| Fichier | Rouge fermé | Nature | Commit |
|---|---|---|---|
| `ventes/domain/regles_calcul.py::_sorti_du_brouillon_avant` | Les deux tests `test_ciq231_sensibilites` (`DatabaseOperationForbidden`) | Produit : sans date d'envoi ni de création, l'instant de mise en service n'est plus lu (la réponse était déjà « oui » quel que soit l'instant). Cause : `garde_sans_prix_de_l_etude` (`df3b06b13b`) lit l'instant pour toute étude depuis `22044cb2de`. Tests non modifiés. 36 modules voisins, 886 tests verts | `995b8ff076` |
| `calepinage/tests/test_calx310_plan_cablage.py` l. 508 | `test_r92_10_le_pied_du_plan_porte_la_date_sans_empreinte` (votre `8b061099ac`, rouge ici) | Test : attendait la date nue, P96-11 (`3871502cd2`) écrit « Émis le 23/09/2026 » | `fcc622fe5d` |
| `calepinage/services/batterie_du_devis.py` | `test_acal_services_sans_orphelin` | Produit : `ligne_a_simuler` rendue privée (appelée dans son seul module) | `38884bcef1` |

Le reste de ce que le banc a corrigé dans ce tour existe aussi chez vous (parité, pied du plan sans empreinte, docstrings de `note_calcul.py`, liste des devis sans lecture par devis) : vos versions sont reprises telles quelles.

Lu, non corrigé : `regles_calcul.py::ville_ancree_ouverte` lit aussi l'instant pour chaque devis envoyé tant que sa clé est absente ; si la liste l'appelle (ville hors table), le budget de requêtes peut grandir de la même façon. Non mesuré ; la règle décide d'un chiffre, je n'y touche pas.

Garde `check_forme_code --base origin/main` : 1 constat vu par deux lanes, hors de leurs fichiers, `frontend/src/pages/ventes/ToitureDesign.calepinage.test.jsx` 2 099 lignes, +1 ligne nette. Non traité.

## Passage complet précédent, sur `8d04eb6c40`

### Suite Django complète, huit lots comme la CI (`ci_shard.py <i> 8`, Postgres, `--exclude-tag=pdf --exclude-tag=slow --parallel 4`, une base fraîche par lot)

Aucun lot avorté. Le lot aveugle de la CI est le lot 3 : il passe en entier ici.

| Lot | Tests | Échecs | Erreurs | Verdict |
|---|---|---|---|---|
| 0 | 7 310 | 3 | 0 | rouge |
| 1 | 7 325 | 0 | 0 | vert (1 sauté) |
| 2 | 7 405 | 0 | 0 | vert (1 échec attendu) |
| 3 | 7 222 | 0 | 0 | vert (1 sauté) |
| 4 | 959 | 2 | 0 | rouge |
| 5 | 7 040 | 0 | 0 | vert |
| 6 | 7 773 | 0 | 0 | vert |
| 7 | 7 708 | 2 | 0 | rouge (10 sautés) |
| Total | 52 742 | 7 | 0 | |

**Pourquoi le lot 3 avortait en CI** : `test_acal_parite_compte_modules` (l. 382) cherchait `'azimut 90°'` dans le SVG de la planche ; R92-14 (`5042dc815d`) écrit les versants en mots. L'échec porte le SVG entier dans son message, que le lanceur parallèle ne sait pas transmettre (`MaybeEncodingError`), et tout le lot tombe. Correction (test en retard) : commit `443363d5cc`, le test extrait la ligne et exige « Pan Sud — versant Est : 2 panneaux, 1,44 kWc · versant Ouest : 2 panneaux, 1,44 kWc · inclinaison 10° ». D'autres assertions à SVG entier peuvent produire la même chute : non cherché.

### Ce qui reste rouge, nominativement (7 tests)

| Test | Lot | Constat | Suite |
|---|---|---|---|
| `ventes…test_yopsb13_devis_query_budget.DevisListQueryBudgetTests.test_devis_ci_requetes_constantes_n_3n` | 0 | 19 requêtes pour 8 devis, 27 pour 24 : une lecture par devis dans la liste C&I | Corrigé chez vous (`4633e9c68f`, `48b220c412`) |
| `calepinage…test_calx310_plan_cablage.RenduPartageTest.test_le_svg_du_calepinage_porte_l_empreinte` | 0 | `'calepinage abababababab'` absent du SVG | Corrigé chez vous, puis `fcc622fe5d` |
| `calepinage…test_politique_pertes_pvgis.AucunePerteCacheeTest.test_aucun_litteral_de_perte_en_dur` | 0 | 5 lignes prises pour des pertes en dur, la première `note_calcul.py:308` (docstring P95-14) | Corrigé (vous ou `38884bcef1`) |
| `calepinage…test_acal_services_sans_orphelin…test_aucune_fonction_publique_de_service_sans_appelant_hors_module` | 4 | 3 fonctions sans appelant : `batterie_du_devis.py:36 ligne_a_simuler`, `ecart_devis.py:127 batterie_du_devis_non_simulee`, `planche.py:1193 texte_d_empreinte` | Corrigé (vous ou `38884bcef1`) |
| `ventes…test_ciq231_sensibilites.SensibiliteMonotoneTest.test_devis_envoye_garde_son_tableau_brouillon_corrige` | 7 | `DatabaseOperationForbidden` : le calcul des sensibilités lit la base dans un test sans base | Corrigé, `995b8ff076` |
| `ventes…test_ciq231_sensibilites.SensibiliteMonotoneTest.test_niveau_14_seul_sert_le_retour_au_dixieme` | 7 | idem | idem |
| `ventes…test_split_devis_solar.RenduHtmlSolarTests.test_empreintes_html_identiques` | 4 | Rouge sur ce banc à chaque tour, vert en CI aux tours précédents | Propre au banc, rien à corriger |

### Les modules demandés en premier (18 modules, 767 tests, 2 rouges)

Verts : `test_acal_batterie_declaration`, `test_acal_ecart_devis`, `test_calx188_batterie`, `test_acal_resync_annonce`, `test_resync_les_deux`, `test_build_from_layout`, `test_ciq205_base_tva`, `test_ciq109_production_ci`, `test_calx182_module_par_module` (dont `Lot59MemesChiffresPlusVite` : aucun des 8 échecs signalés), `test_calx297_rapport_etude`, `test_cal176_note_calcul`, `test_pret_a_envoyer`, `test_cal175_sorties`, `test_calx46_calepinage_du_devis`, `test_quote_engine`, `test_acal_parite_compte_modules` (avec `443363d5cc`).
Rouges : `test_yopsb13` (19 / 27) et `test_calx310` (l. 506), repris au tableau ci-dessus.

### Pas encore lu

vitest `frontend`, `node --test`, `apps/web` (check, build, vitest), `check_openapi_schema.py`, tests tagués `pdf`, gardes `stage-names` et `backend-lint-fast` sur cette tête : en cours ou à lancer.

### À savoir

Des tests écrivent des fichiers dans l'arbre : `backend/django_core/compta/portail_docs/` (PDF et `plan.txt`), non suivis, apparus pendant la suite. Supprimés ici ; le test fautif n'est pas identifié.

---

# TOUR 2 (archivé) — têtes `4ecaa8811b` à `8e698abdb1`

Ce tour est clos. Sa branche `lot69/cloud-vert` (`5608349af2`) porte une variante du juge de l'option batterie (`5356f9152d`, `d9a6c4bb79`) que l'orchestrateur a écartée au profit de la correction du lot (`c996b4d7d1`, `59015e2a47`) : ne pas la fusionner. `lot69/cloud-verrou` et la première `cloud-vert` (`d7a499ac57`) sont fusionnées.

## Détail du tour 2

`lot69/cloud-vert` = `a074c3e6e5` = tête du lot `8e698abdb1` + UNE correction du banc (le juge de l'option batterie, ci-dessous). Le reste de mon premier paquet est déjà dans la tête du lot (repris ou refait de votre côté ; sur les fichiers en conflit vos versions font foi). Rejeu complet en cours sur `a074c3e6e5` ; aucun verdict de suite complète lu à cette heure.

### À lire d'abord : des chiffres vus par un client changent (moteur de devis)

**Client triphasé sans onduleur hybride triphasé composable : la batterie n'est plus vendue sans onduleur.** Trois commits, tous dans `lot69/cloud-vert` :

| Commit | Ce qui change | Devis rejoués (catalogue d'essai) |
|---|---|---|
| `4b272b7e97` | `geometrie.py::_refus_de_l_option_batterie` regarde la phase : l'option batterie n'est pas proposée, l'aperçu écrit « Batterie demandée sur la fiche, non proposée : aucun onduleur hybride triphasé… » | — |
| `5356f9152d` | Le juge suit l'ordre de la composition (`choisir_onduleur_permutation`) : hybride triphasé à fiche incomplète, ou sans kW lisible | « les deux » : 60 200 → 39 800 TTC |
| `d9a6c4bb79` | Même règle par les autres chemins (`scenario_du_layout`, `scenario_de_resynchro`) : « avec » écrit sur la fiche, `scenario: avec_batterie` ou `les_deux` dans le document de toiture | 36 200 → 39 800 ; 36 200 → 39 800 ; 60 200 → 39 800 |

Avant : le devis partait avec des panneaux et une batterie, sans onduleur hybride (ou sans aucun onduleur), malgré l'avertissement « composition REFUSÉE ». Après : réseau triphasé seul, sans batterie, avec la phrase. Un devis qui porte déjà une batterie n'est pas modifié par la resynchronisation.

- Origine : le test rouge `test_p93_07_apercu_dit_la_batterie_demandee_et_non_proposee`, puis une contre-vérification indépendante (opus, 23 scénarios, vrais devis créés) qui a rendu « garder le commit, mais deux cas restent ouverts » ; `5356f9152d` et `d9a6c4bb79` les ferment, avec un test par cas dans `ventes/tests/test_build_from_layout.py`.
- Vérifié par la lane : 5 modules de mise à jour et de budgets, 203 tests verts sur le code final. **Non vérifié à cette heure** : les modules voisins sur la tête intégrée (rejeu en cours), aucun écran, aucun PDF.
- `d9a6c4bb79` fait +47 lignes nettes de produit : à relire de près.
- Restent ouverts, non corrigés : un hybride triphasé rangé « article de pompage » trompe encore le juge (`choisir_onduleur_permutation` n'écarte pas `est_article_pompage`) ; le devis automatique (`creation_auto_residentiel.py` l. 106) appelle `verifier` sans la phase (lu, pas exécuté) ; `deux_options=True` passé explicitement à `build_devis_from_layout` contourne la garde (vu dans des tests seulement).

### Branche à part : `lot69/cloud-verrou` (`e7c8413624`)

Un commit au-dessus de `lot69/forme-73` (`fd04781952`), pas dans `cloud-vert` parce que `forme-73` n'est pas dans la tête du lot. Garde `check_read_modify_write` : `resynchro_batterie.py::_retirer_accessoires_batterie (verrou.statut)` (2eafa8621d a déplacé la fonction, le constat a suivi). Pas de vraie course : le verrou est tenu par `reconcilier`, mais le garde ne le voit pas ; le statut est relu avec `select_for_update()` dans la même transaction (+1 requête quand la dernière batterie part). Sur la branche : ce garde, la forme et le placement verts, `lint-imports` vert, 205 tests dont 1 rouge (`test_p93_07`, qui dépend de `4b272b7e97` absent de `forme-73`). Aucun chiffre ne change.

### Ce que le banc a constaté sur vos branches

- `lot69/forme-73` règle les 7 constats de `check_forme_code` (vérifié en HEAD détaché sur `fd04781952` : forme et placement verts ; 5 fichiers de test déplacés rejoués, 397 tests verts ; comptes de `it(` et `expect(` identiques avant/après). Mes lanes de forme n'ont donc rien écrit.
- `check_moteur_unique` : vert depuis `ef1bf67fc4`.
- `ventes/domain/pose_dessinee.py` : avec votre version (`total`), `check_money_rounding` est rouge sur ce banc ; avec le renommage `somme_poids` il est vert. À vérifier chez vous.

### Suites : ce qui est lu, ce qui ne l'est pas

- Modules touchés par le premier paquet, sur `a0d714013c` : 7 modules, 172 tests verts.
- `apps.ventes` et `apps.crm` sur `d7a499ac57` : 36 et 6 rouges, **à ne pas retenir** : MinIO était tombé sur ce banc (refus de connexion au stockage). Redémarré, tout est rejoué.
- Rouge probable, à confirmer au rejeu : `test_ciq120_devis_auto_ci…test_onduleurs_ineligibles_refus_composition_nommant_les_onduleurs` attend « aucun onduleur C&I monophasé éligible », R92-04 (`2dcc5e86ae`) écrit « commerce et industrie ».
- Rouge signalé par une lane, à confirmer : `test_split_devis_domaine`, golden `split_dm_cal` (empreinte de `build_devis_from_layout`), déjà rouge sans mes commits.
- Gardes `stage-names` et `backend-lint-fast` : dernier passage complet sur `d7a499ac57` (2 + 2 rouges : forme, `pwsh` absent du banc, verrou, une ligne trop longue depuis corrigée chez vous) ; à rejouer sur `a074c3e6e5`.

---

# TOUR 1 (archivé) — tête `e7222f7256`

Les branches `lot69/cloud-*` du tour 1 autres que `cloud-note-relance` et `cloud-calx389` (fusionnées par l'orchestrateur) sont en conflit avec des corrections faites sur le portable : elles ne sont plus à fusionner, leurs constats restent valables comme diagnostic.

## Synthèse (fin de tour)

Tête du lot testée : `e7222f7256`. Tête d'intégration du banc (locale, non poussée) : `464588443f` = `e7222f7256` + les douze branches ci-dessous, fusionnées sans conflit. Les suites Django complètes et les gardes hôte ont tourné sur `7f02e3ea75` (les dix premières branches) ; les deux dernières ne changent que des tests JavaScript et un golden, vérifiés à part. Rien n'est fusionné ni proposé en PR.

### Branches poussées

| Branche | SHA | Contenu | À relire |
|---|---|---|---|
| `lot69/cloud-note-relance` | `72b0f1e5d0` | T3 : produit + test | Variante désormais périmée comme son calepinage |
| `lot69/cloud-imports-croises` | `556911af68` | Produit : import regroupé derrière le module-pont | |
| `lot69/cloud-chaines-dxf` | `9ac44b5efc` | Tests | |
| `lot69/cloud-chaines-saisie` | `16a5134e2a` | Tests (2 commits) | Second commit : un refus cite le numéro affiché, pas le numéro tapé |
| `lot69/cloud-ombrage-image` | `8e8b431335` | Tests | |
| `lot69/cloud-empreinte-budgets` | `5eda8ed596` | Tests (2 commits) | Fixtures changées ; date du calcul dans l'empreinte |
| `lot69/cloud-retard-ventes` | `6111e10132` | Tests (2 commits) | |
| `lot69/cloud-io-layout` | `539bec19a6` | Tests | |
| `lot69/cloud-calx389` | `5c694b22d6` | Test (instrument de mesure) | Rouge présent aussi sur `main` (suite de nuit) |
| `lot69/cloud-ventes-nouveaux` | `af3014d697` | Tests (3 commits) | Une empreinte de code refigée |
| `lot69/cloud-front-tests` | `55f379a24a` | Tests frontend | Trois corrections de test à faire dans `features/crm/**` (réservé) |
| `lot69/cloud-web-tests` | `b3f4b02357` | Tests web + golden | Golden régénéré (une ligne retirée) |

### Django sur la tête d'intégration `7f02e3ea75` (bases fraîches, `--exclude-tag=pdf --exclude-tag=slow`)

| Label | Exécutés | Rouges |
|---|---|---|
| `apps.calepinage` | 9 280 | 2 |
| `apps.ventes` | 12 099 | 1 |
| `apps.crm` | 5 979 | 0 (passé sur l'intégration à sept branches ; non rejoué après les trois dernières, qui ne touchent pas crm) |
| `apps.stock` | 3 514 | 0 (idem) |
| `core` | 3 591 | 0 réel (idem ; un faux rouge d'environnement expliqué plus bas) |

`test_calx389_budget_simulation` (tag `slow`) : vert.

### Rouges restants

| Test | Classement | Cause |
|---|---|---|
| `apps.calepinage.tests.test_acal_nombre_unique.NombreUniqueTest.test_aucune_nouvelle_copie` | Défaut du produit, **fichier réservé** | `services/arbitrage_devis.py:55`, `_nombre` recopié par `745fe2b203`. Correctif proposé plus bas. |
| `apps.calepinage.tests.test_acal_services_sans_orphelin.ServicesSansOrphelinTest.test_aucun_module_de_services_sans_importeur_hors_tests` | Sujet de la lane du portable | `services/garde_rendu.py` sans importeur hors tests. |
| `apps.ventes.tests.test_split_devis_solar.RenduHtmlSolarTests.test_empreintes_html_identiques` | Environnement de ce banc | HTML identique à `origin/main` ; vert en CI sur `e7222f7256` selon le run 51208941401. Cause précise non identifiée. |
| `frontend/src/features/crm/workspace/DevisTabKwcPalier.test.mjs:33` ; `devisAutoKwc.ez5.test.mjs:40` et `:54` (`node --test`) | Tests en retard, **dossier réservé** | `373ae0850c` et `33c91770a9` ; corrections décrites en section JavaScript. |
| `frontend/src/lib/format.guard.test.mjs` « VX75 » (`node --test`) | Défaut du produit, **fichier réservé** | `features/calepinage/releve/releveTelephone.js:230`, `.toLocaleString(` natif. Encore rouge sur `e7222f7256`. |

### JavaScript rejoué sur la tête du lot `e7222f7256` — des rouges NOUVEAUX (deux lanes en cours)

Sans charge, 4 workers. La passe entièrement verte datait de `e88a097a`.

| Suite | Résultat | Rouges |
|---|---|---|
| `frontend` vitest | 1 150 fichiers, 14 500 tests, **2 rouges** | `src/pages/ventes/DevisGeneratorEditBlocs.test.jsx` (ACAL1209, « choix manuel ⇒ un lead ré-appliqué ne change pas le distributeur ») ; `src/pages/ventes/generator/PanneauAgricole.test.jsx` (AGQ25, `test_journal_affiche_apres_creation`) |
| `frontend` `node --test` | 4 733 tests, **4 rouges** | VX75 (déjà connu) ; `features/crm/workspace/DevisTabKwcPalier.test.mjs:33` (QJR41) ; `features/crm/workspace/devisAutoKwc.ez5.test.mjs:40` et `:54` — dossier `features/crm/**` réservé, diagnostic seulement |
| `frontend` eslint | vert | |
| `apps/web` vitest | 366 fichiers, 11 324 tests, **5 rouges** | `tests/layoutSerializeV2PV13.test.ts`, `tests/layoutSerializeW113.test.ts`, `tests/userJourneyPro11.test.ts` (golden ACAL383), `tests/seo-dist.test.ts` ×2 (ces deux-là lisent le HTML construit, et ce rejeu n'a pas refait `npm run build` : peut-être un artefact du banc) |

**`lot69/cloud-front-tests` @ `55f379a24a`** (tests seuls) :
- Les 2 rouges vitest (ACAL1209, AGQ25) : stables 3 sur 3, « test en retard ». `a471f2c1fe` ajoute `useSearchParams` dans `useLeadClientEcran.js:29` ; les tests montaient le hook sans routeur. Ajout de `wrapper: MemoryRouter`, assertions inchangées. 71 tests, OK.
- Les 3 rouges `node --test` de `features/crm/workspace` (dossier réservé, **rien modifié**) : tests en retard, le champ EZ5 n'a PAS perdu sa garantie (`ChampDecimal.jsx` est en texte, sans `step`, `pattern` ni `required` ; la cible part telle quelle, `devisTabLogique.js:105-108`). À corriger côté portable :
  - `DevisTabKwcPalier.test.mjs:34` : `373ae0850c` a réécrit le commentaire (`DevisTab.jsx:335-336`) ; viser le code plutôt que la phrase ;
  - `devisAutoKwc.ez5.test.mjs` ≈ l.45 : `33c91770a9` écrit `type="text" inputMode={entier ? 'numeric' : 'decimal'}` ;
  - `devisAutoKwc.ez5.test.mjs` ≈ l.64 : `373ae0850c` passe par `ouvrirAvecCible(mode)` → `devisIntent(mode, kwcCible)` (`DevisTab.jsx:199-202`, `318`, `332`).
- **À arbitrer** : depuis `373ae0850c`, une saisie illisible (« 1.234,5 ») est REFUSÉE avec un message et le devis est retenu. Voulu par le commit, à comparer à la règle « ne jamais rejeter un nombre tapé » (ici la fiche du lead, pas l'écran de création).
- **Défaut probable, lu dans le code, non exécuté** : ce blocage ne vaut que pour les boutons de l'onglet Devis. Le bouton du rail (`IdentityRail.jsx:863`) et la palette (`LeadWorkspace.jsx:633`) passent par `LeadWorkspace.jsx:465-476` sans tester `data-refus` : après un refus, ils lanceraient le devis avec l'ancienne cible. Correction : le même test `#lw-devis-kwc[data-refus]` dans le `case 'open-devis'`. Fichiers réservés.

**`lot69/cloud-web-tests` @ `b3f4b02357`** (un commit, tests et golden seuls) — après `npm run check && npm run build`, `npx vitest run` complet : 366 fichiers, 11 315 tests, OK.
- `layoutSerializeV2PV13`, `layoutSerializeW113`, `userJourneyPro11` (golden ACAL383) : stables 3 sur 3, « test en retard » sur `3ae8d107eb` (M2) — l'atelier n'écrit plus `scenario: 'reseau'` par défaut (`apps/web/src/scripts/roofPro11/prefill.ts:1195`). Les deux tests attendent la clé absente ; le golden `backend/django_core/apps/calepinage/tests/fixtures/userJourneyPro11.document.json` est régénéré, diff relu : la seule ligne `"scenario": "reseau",` retirée. Le test Django qui lit ce golden (`test_acal_verdict_unique`, 24 tests) est vert, rejoué par le banc.
- `seo-dist` ×2 : artefact du banc (un build réécrivait `dist/` pendant les tests) ; 3 fois verts après un build neuf, rien changé.
- Écart non expliqué : 11 324 tests dans le dépôt principal contre 11 315 dans le worktree — 9 tests de `site-content-and-look` sur `/blog/exemple-article-en-brouillon/`, présents seulement quand `dist/` contient cette page brouillon. À regarder avant de se fier à un `dist/` local.
- Piège de worktree : un lien symbolique `node_modules` fait échouer `userJourneyPro11` (« Denied ID … maplibre-gl.css?url ») ; utiliser une copie par liens durs.
- **À confirmer côté produit, lu dans le code** : aucune source web n'écrit `scenarioSource: 'choix'` (seul `ventes/offres_tailles.py:2022` l'écrit) ; un « réseau » choisi dans l'atelier resterait donc « ambigu » pour `scenario_ambigu` (`ventes/domain/geometrie.py`). Non vérifié : que l'atelier offre un tel choix.

### Défauts du produit trouvés et NON corrigés (fichiers réservés ou hors périmètre)

1. **Brouillon écrit sans geste** (ACAL1661) — `brouillon.js` + `ToitureDesign.jsx` ; détail en section T2.
2. **`.toLocaleString(` natif** — `releveTelephone.js:230`.
3. **Copie de lecture de nombre** — `arbitrage_devis.py:55` ; correctif en section T1.
4. À vérifier, lu dans le code seulement : message brut d'alerte de pompage dans la charge publique (`public/noyau.py:196`).
7. Lu dans le code seulement : après un refus de saisie du champ de puissance, le bouton du rail et la palette lanceraient le devis avec l'ancienne cible (`LeadWorkspace.jsx:465-476`).
5. Fragilités du contrôle d'inventaire des permissions (`core/rbac_inventory.py:250` ; artefact non suivi).
6. L'exemple de `contract_samples/roof_layout_v2.schema.json` contredit sa description (`neededPanels` sur un pan automatique).

### Non exécuté

- Backend hors des cinq labels ; tests tagués `pdf` ; les tests tagués `slow` autres que calx389 ; suite RLS.
- Playwright, `apps/yanbow-web`.
- Suites vitest complètes NON relancées sur la tête d'intégration finale `464588443f` (seuls les fichiers corrigés et la suite web complète l'ont été, chacun sur sa branche).
- Réseau sortant filtré sur ce banc (PVGIS refusé) : effet éventuel sur des tests non mesuré.

## État des tâches

| Tâche | État |
|---|---|
| T1 — tests Django | Fini pour les cinq labels ; 3 rouges restants, tous expliqués. |
| T2 — vitest | Vert sur `e88a097a` ; 11 rouges sur `e7222f7256`, triés : 5 corrigés (tests en retard), 2 artefacts du banc, 4 restent dans des fichiers réservés (`node --test`). |
| T3 — note « relancer la simulation » | Poussée et rejouée avec la base. |
| T4 — gardes hôte | Finies sur `7f02e3ea75` : toutes vertes. |

## T1 — tests Django

Environnement : PostgreSQL 16 + pgvector, Redis, MinIO, Python 3.11, base migrée (2 423 migrations), sans Docker. Commande par app : `manage.py test <label> --exclude-tag=pdf --exclude-tag=slow --parallel 4 --keepdb`.

Première passe complète, tête `e88a097a` :

| Label | Exécutés | Échecs | Erreurs | Sautés |
|---|---|---|---|---|
| `apps.calepinage` | 9 239 | 28 | 1 | 1 |
| `apps.ventes` | 12 091 | 3 | 0 | 0 |
| `apps.crm` | 5 979 | 0 | 0 | 2 |
| `apps.stock` | 3 514 | 0 | 0 | 0 |
| `core` | 3 591 | 1 | 0 | 10 |

33 rouges, tous stables (rejoués seuls, `--parallel 1` : même liste, aucun intermittent).

Les 33 rejoués sur la tête `e7222f7256` : **26 rouges restent**, 7 sont verts (lot51 « recalcul 2 fois », ADEV151, calx299, calx390 a19, `VersionDuRenduTest`, `test_acal_services_sans_orphelin`, `core.test_startapp_erp`). La suite complète n'a PAS encore été rejouée sur `e7222f7256` (813 fichiers ont changé depuis `e88a097a`) : d'autres rouges peuvent exister.

Les neuf rouges connus de la CI précédente : tous verts sauf **calx390 a16** et **imports croisés calepinage → ventes** (au-dessus du plafond 46).

Rouges restants, par cause présumée (hypothèses tant que la lane n'a pas rendu) :

| Groupe | Tests | Lane |
|---|---|---|
| Numérotation d'affichage des chaînes (commit `b77fab6475`) — saisie et verdict | `test_acal_entree_electrique_validation` (3), `test_acal_verdict_unique` (1), `test_cal223_contrats` (1), `test_cal234_affectation_manuelle` (2), `test_elec_affectation_chaines` (1) | `lot69/cloud-chaines-saisie` |
| Même cause — exports DXF | `test_cal178_dxf` (3), `test_calx314_provenance_exports` (4) | `lot69/cloud-chaines-dxf` |
| Image de carte de chaleur absente de la section ombrage | `test_acal_image_ombrage_fraicheur` (4), `test_calx302_section_ombrage` (1) | `lot69/cloud-ombrage-image` |
| Empreinte du livrable sensible à un champ volatil ; budget calx390 a16 | `test_acal_empreinte_livrable` (1), `test_calx390_budgets_requetes` (1) | `lot69/cloud-empreinte-budgets` |
| Tests probablement en retard (`refus_champ` `e2eb662f69`, surface ventes `6c59f8f0ef`, empreintes HTML premium) | `test_acal_cible_lead` (1), `test_services_surface` (1), `test_split_devis_solar` (1) | `lot69/cloud-retard-ventes` |
| Imports croisés calepinage → ventes au-dessus de 46 | `test_imports_croises_ventes` (1) | `lot69/cloud-imports-croises` |

### Lanes rendues

- **`lot69/cloud-chaines-dxf` @ `9ac44b5efc`** — 7 rouges DXF, tous « test en retard » : `b77fab6475` fait écrire au DXF le numéro d'affichage (rang 1..n) au lieu de l'identifiant (`services/export_dxf.py:365`, `:551-560`), voulu par D-ACAL-315 (réponse `sans_trou`, 22/12/2026). Aucun code produit modifié ; tests `test_cal178_dxf.py` et `test_calx314_provenance_exports.py` mis à jour à la valeur exacte, plus un test « le DXF et l'écran numérotent la chaîne pareil ». `manage.py test test_cal178_dxf test_calx314_provenance_exports test_acal_affectation_couleurs` : 53 tests, OK.

- **`lot69/cloud-imports-croises` @ `556911af68`** — plafond d'imports croisés inchangé (46, 5). Défaut du produit : un seul importeur neuf, `calepinage/views/toiture_lead.py:211` (`postes_prix_a_renseigner`, venu de `6c59f8f0ef`). Il passe maintenant par le module-pont `calepinage/services/equipements.py` ; compte ramené à 46 / 5. Aucun nom public ajouté à ventes. `manage.py test test_imports_croises_ventes test_design_context test_ciq112_mode_pose` : 65 tests, OK ; `lint-imports` 22 tenus ; `check_services_appeles` sans nouveau constat.

- **`lot69/cloud-ombrage-image` @ `8e8b431335`** — 5 rouges, « test en retard » (l'hypothèse « défaut du produit » est réfutée). `9e1f8fa1f3` ne relit toit et carte de chaleur que si la société est connue (`services/rapport/ombrage.py::_calepinage_et_roof_layout`, cloisonnement voulu, figé par `test_acal_remise_document`) ; les tests bâtissaient leur contexte sans société. Relu par le banc : la production la fournit bien (`services/rapport/__init__.py:712` et `:734`). Correction : `company_id` ajouté au contexte des deux tests, assertions inchangées. 76 tests, OK. Pas de test de bout en bout par l'assembleur ajouté.

- **`lot69/cloud-chaines-saisie` @ `16a5134e2a`** (2 commits, tests seuls) — 8 rouges, « test en retard » sur `b77fab6475` (D-ACAL-315, numéros de chaîne sans trou). Commit `acda6d8005` : nouvelle clé `chaine_affichee` (contrats, tensions par chaîne). Commit `16a5134e2a`, séparé pour pouvoir être écarté : les refus nomment désormais le numéro AFFICHÉ (`bornes_affectation.py`, `verdict_affectation`), donc on tape la chaîne 99 et le refus dit « Chaîne 2 ». La règle du lot 50 « aucune phrase ne cite un numéro non saisi » devient « onduleur et entrée saisis ou existants, chaîne = numéro affiché à l'écran ». 152 tests, OK.
  **À arbitrer par l'orchestrateur** : par import CSV ou appel direct, l'utilisateur écrit l'identifiant (99) et le refus répond avec le rang (« Chaîne 2 ») sans rappeler 99. La lane a jugé le changement voulu (commentaire dans `bornes_affectation.py`, même règle côté écran) ; si c'est jugé gênant, c'est une décision de produit, et ce second commit ne doit pas être repris tel quel.

- **`lot69/cloud-retard-ventes` @ `6111e10132`** (2 commits, tests seuls) — `test_acal_cible_lead` : test en retard sur `e2eb662f69` (P87-4), valeurs exactes figées (`refus_champ: 'facture_hiver'`, `refus_objet`), commit `5d99772b45`. `test_services_surface` : `postes_prix_a_renseigner` ajouté par `6c59f8f0ef` (P87-1) et réellement appelé hors de ventes, inscrit à la liste, commit `6111e10132`.
  **Reste rouge ICI seulement : `apps.ventes.tests.test_split_devis_solar.RenduHtmlSolarTests.test_empreintes_html_identiques`** — classé environnement, rien refigé. Le HTML résidentiel d'`origin/main` et de la tête est identique (diff vide) et le run CI 51208941401 sur `e7222f7256` montre ce test vert. Cause précise non identifiée (piste non prouvée : octets des PNG matplotlib/PIL, Python 3.11.18 ici contre l'image CI 3.11.11). Ne pas refiger depuis ce banc.

- **`lot69/cloud-empreinte-budgets` @ `5eda8ed596`** (2 commits, tests seuls, **à relire de près : ce sont les fixtures qui changent**).
  - `test_insensible_aux_champs_volatils`, commit `0c0025eb8b` : le champ en cause est la date `calcule_le`, reprise dans la phrase « depuis le calcul du JJ/MM/AAAA » du motif d'une simulation PÉRIMÉE ; l'empreinte la porte depuis `a6a94462e6` (« tout ce que le rapport imprime ») et la date est bien imprimée (rapport et présentation compacte). La fixture gardait une simulation périmée : le test la met à jour avant de redater, et gagne une assertion (périmée, redater change l'empreinte). Rien ajouté aux champs ignorés. **À arbitrer** : si cette date ne doit pas périmer une version remise, la retirer de l'empreinte dans `services/empreinte_livrable.py`.
  - calx390 `test_a16_…`, commit `5eda8ed596` : selon la lane, ce test n'a jamais été vert (rouge dès sa création `89b8131f8f`, puis à `61855f7c1e` et `5944fdbcdb`) ; pas de lecture ajoutée par le lot. La fixture changeait `roof_layout` sans `layout_hash` ni pose simulée nommée, et ses onduleurs « Témoin … » n'étaient pas classés onduleur. Elle fait maintenant comme l'écrivain réel. Aucun budget ni attente modifié.
  - 53 tests, OK. Une ligne `ValueError: could not convert string to float: '12,5'` sort dans le journal de ces modules, origine non cherchée.

### Tête d'intégration du banc

`banc-final` (locale, non poussée) = `e7222f7256` + les sept premières branches `lot69/cloud-*` (T3 comprise), fusionnées sans conflit. Suite complète dessus, `--exclude-tag=pdf --exclude-tag=slow` :

| Label | Exécutés | Rouges | Détail |
|---|---|---|---|
| `apps.calepinage` | 9 279 | 7 | Les 7 « nouveaux » ci-dessous (5 corrigés depuis par `lot69/cloud-io-layout`, 2 gardes de code restantes). Aucun des rouges calepinage de départ. |
| `apps.ventes` | 12 099 | 4 | `test_empreintes_html_identiques` (environnement) + 3 nouveaux, lane en cours. |
| `apps.crm` | 5 979 | 0 | |
| `apps.stock` | 3 514 | 0 | Sur base fraîche. |
| `core` | 3 591 | 0 réel | 1 rouge d'environnement, expliqué ci-dessous. |

Erreur du banc, corrigée : un premier passage enchaînait les labels sur la même base de test et donnait 107 erreurs dans `apps.stock` et 127 dans `core` (clés étrangères sur les types de contenu). Rejoués sur base fraîche, ce sont les chiffres ci-dessus.

`core.tests.test_endpoint_permission_inventory.test_inventory_artifact_is_in_sync` — **environnement, rien à régénérer**. Le fichier comparé, `backend/docs/rbac-endpoint-inventory.md`, n'est pas suivi par git (retiré par `19228dcaf7`) : le test l'écrit s'il manque, sinon le compare. Un reste d'un passage précédent du banc le faisait rougir ; reste retiré, le test est vert (5 tests, OK, rejoué par le banc). Deux fragilités du produit relevées, non corrigées :
- le rendu dépend des requêtes déjà jouées dans le même processus : DRF ajoute `head` au dictionnaire `actions` à la première requête servie, et `core/rbac_inventory.py:250` lit ce dictionnaire (1 584 « head » dans le reste, 0 dans une génération isolée). Correction possible, non testée : exclure `head` à cette ligne ;
- sur un checkout neuf, ce contrôle de dérive ne contrôle rien : sans fichier suivi, le test crée l'artefact puis le compare à lui-même. À décider : suivre l'artefact ou retirer le contrôle.

**`lot69/cloud-ventes-nouveaux` @ `af3014d697`** (3 commits, tests seuls) — les trois rouges `apps.ventes` nouveaux, prouvés rouges sur `e7222f7256` pure, tous « test en retard ». Aucune fuite de `prix_achat`.
- `test_agr300_…test_r3_f3_pompage_interne_jamais_dans_la_charge_publique`, commit `54403c2d1f` : D7 `2d4d7a43b5` (lot). Le devis du test est « envoyé » sans instant de mise en service en base de test, donc `drapeau_note_ratio_conservee` (`domain/regles_calcul.py:557`) le traite comme un envoi d'avant le retrait et garde l'alerte (voulu). Le test pose la clé `CLE_NOTE_RATIO_CHAMP` avant le devis ; le compte final d'alertes passe de 2 à 3 (D7 avait ajouté une 3e alerte).
- `test_build_from_layout…test_d3_pose_muette…`, commit `bb08365e61` : défaut du TEST introduit par `37bece6f44` — `ProtectedError` sur `batteries.delete()` parce que des devis des cas précédents référencent ces produits. Le test supprime ces lignes avant les produits ; assertions inchangées.
- `test_split_devis_domaine…test_regions_deplacees_fideles` (`cal` / `SPL266`), commit `af3014d697` : seul `37bece6f44` change `build_devis_from_layout` (`scenario_du_layout` reçoit `company=`) ; empreinte de ce seul symbole recapturée. **À relire** : c'est une empreinte refigée.
- 157 tests, OK.

**Observation de la lane, lue dans le code, non testée — à vérifier par l'orchestrateur** : pour un devis envoyé avant le retrait, `public/noyau.py:196` garde le dictionnaire d'alerte entier ; le `message` brut de `core/pompage/champ.py:864` (« … hors de la bande …× (alerte seule) ») sort donc dans `quote.etude.alertes_pompage` de la charge publique. D'après le docstring la page ne le lit pas. Correction possible : retirer la clé `message` des alertes publiées, après avoir vérifié qu'aucun lecteur ne l'utilise.

### T3 rejouée avec la base

`e7222f7256` + `lot69/cloud-note-relance`, 82 modules de test liés à l'autoconsommation et à la péremption, `--parallel 1`, sans exclusion de tags : 3 415 tests, **5 rouges, aucun dû à T3** — les mêmes 5 sont rouges sur `e7222f7256` seule : `test_imports_croises_ventes` (corrigé par `lot69/cloud-imports-croises`) et 4 tests de `test_calx389_budget_simulation` (voir ci-dessous).

### Rouges NOUVEAUX sur `e7222f7256` (absents de la première passe, prouvés rouges sur la tête pure du lot, sans nos branches)

| Tests | Corrigé (vous ou `38884bcef1`) |
|---|---|
| `test_cal216_import_export` (3 : `test_avec_document_rend_le_document_tel_quel`, `test_import_d_un_export_plus_ancien_garde_le_plafond`, `test_pan_sans_cles_neuves_garde_son_hash`) ; `test_calx28_io_layout_aller_retour` (2 : `test_export_puis_import_laisse_layout_hash_inchange`, `test_reimport_du_fichier_exporte_tel_quel_laisse_la_conception_identique`) | `lot69/cloud-io-layout` |
| `test_acal_nombre_unique.test_aucune_nouvelle_copie` ; `test_acal_services_sans_orphelin.test_aucun_module_de_services_sans_importeur_hors_tests` | `lot69/cloud-gardes-code` |
| `test_calx389_budget_simulation` (4 : `test_le_travail_est_exactement_celui_du_releve` ×3, `test_un_doublement_du_cout_par_pan_fait_rougir_le_budget`) — hors de la passe ordinaire (tag exclu), peut-être lié au réseau filtré de ce banc | `lot69/cloud-calx389` |

- **`lot69/cloud-calx389` @ `5c694b22d6`** (un commit, test seul) — les 4 rouges de `test_calx389_budget_simulation`. Pas l'environnement (météo doublée, aucun appel réseau pendant la mesure). `BudgetSimulationTest` est tagué `slow` : exclu de la CI ordinaire (`ci.yml:1379`), joué seulement la nuit par `release-verify.yml` (`backend-full`). Cause : `041f3a9dcf` (lot 59, mémoire du préfixe, **déjà sur `origin/main`**, donc ce rouge existe aussi sur main) fait passer `simulation_modules.py` par `chaine_reprise.prefixe` / `reprendre` ; le compteur du test ne voyait plus ce chemin (1/6/14 passages au lieu de 3/14/38) et la garde était devenue aveugle (un coût doublé restait sous le plafond). Correction : une reprise compte comme un passage ; relevés `passages` et `points` inchangés, nouvelle grandeur gardée `prefixes` = 1/4/12. Aucun plafond relevé. 47 tests, OK. À relire : c'est l'instrument de mesure du test qui change.
  Piste notée par la lane, non creusée : sur ce cas d'essai, les modules à accès solaire 100 % et 95 % sortent le même `p50_kwh` (39,876).

- **`lot69/cloud-io-layout` @ `539bec19a6`** (tests seuls) — les 5 rouges d'aller-retour export/import, « test en retard » sur `7bb6a09892` (ACAL2167, D-ACAL-318, complété par `4993ddf9a7`) : le besoin d'un pan resté en automatique n'est plus rangé dans le dossier (`services/layout.py` → `besoin_auto.document_a_ranger`). L'attendu des tests devient l'exemple du schéma moins `zones[0].neededPanels` ; les assertions d'empreinte inchangée restent. Test ajouté : une conception ancienne qui porte ce nombre garde document et `layout_hash` après export puis import (pas de défaut). 31 tests, OK.
  Limite : importer un export ancien dans une AUTRE conception retire ce nombre, donc son `layout_hash` diffère de celui de la source (règle D-ACAL-318).
  Hors périmètre, non corrigé : l'exemple de `contract_samples/roof_layout_v2.schema.json` contredit sa propre description (`neededPanels` présent sur un pan automatique, dit « jamais rangé »).

- **Gardes de code — rien poussé, 2 rouges RESTENT** (fichier réservé et sujet du portable) :
  - `test_acal_nombre_unique.NombreUniqueTest.test_aucune_nouvelle_copie` — **défaut du produit, fichier réservé**. `745fe2b203` (ACAL2178) ajoute `def _nombre(valeur)` dans `apps/calepinage/services/arbitrage_devis.py:55` avec son propre `float(valeur)` au lieu de `services/valeurs.nombre`. Correction proposée (essayée sur une copie jetable : `test_acal_nombre_unique` + `test_calx149_arbitrage` 18 tests OK, `test_api_equipements` 21 tests OK) ; elle change un comportement : une valeur illisible, NaN ou infinie donne `None` au lieu d'une exception ou de NaN. Non exécutés avec le patch : `test_acal_verdict_unique`, `test_calx195_validation`, `test_elec_*`.

```diff
--- /tmp/claude-0/s/435173082571/scratchpad/wt-gardes-code/backend/django_core/apps/calepinage/services/arbitrage_devis.py	2026-12-23 04:08:14.496545092 +0000
+++ apps/calepinage/services/arbitrage_devis.py	2026-12-23 04:10:58.044260494 +0000
@@ -11,6 +11,8 @@
 import hashlib
 import json
 
+from .valeurs import nombre
+
 GARDER_DEVIS = 'devis'
 GARDER_CALEPINAGE = 'calepinage'
 
@@ -52,11 +54,11 @@
         self.champ = champ
 
 
-def _nombre(valeur):
+def _compte(valeur):
     """Un compte lisible : entier quand il l'est, ``None`` quand il n'est pas établi."""
-    if valeur is None:
+    lu = nombre(valeur)
+    if lu is None:
         return None
-    lu = float(valeur)
     return int(lu) if lu.is_integer() else lu
 
 
@@ -89,13 +91,13 @@
     noms = list(dict.fromkeys(ligne.get('designation') or '' for ligne in lignes))
     return {'produit': next(iter(produits)) if len(produits) == 1 else None,
             'designation': ' + '.join(nom for nom in noms if nom),
-            'quantite': _nombre(sum(ligne.get('quantite') or 0 for ligne in lignes))}
+            'quantite': _compte(sum(ligne.get('quantite') or 0 for ligne in lignes))}
 
 
 def _ecart(element, lignes, retenu):
     """L'écart d'UN élément (``{devis, calepinage}``), ``None`` quand une option du devis concorde."""
     calepinage = {'produit': retenu.get('produit'), 'designation': retenu.get('designation') or '',
-                  'quantite': _nombre(retenu.get('quantite'))}
+                  'quantite': _compte(retenu.get('quantite'))}
     portees = _portees(lignes)
     concordantes = [option for option in portees if any(_porte(ligne, retenu) for ligne in option)]
     if not concordantes:
```

  - `test_acal_services_sans_orphelin.ServicesSansOrphelinTest.test_aucun_module_de_services_sans_importeur_hors_tests` — le seul module orphelin est `services/garde_rendu.py` : même sujet que `empreinte_du_rendu`, laissé à la lane du portable.

Environnement seulement : `core.tests.test_startapp_erp` rougissait parce qu'un `black` présent sur cette machine réécrivait les guillemets ; retiré du PATH, vert.

Non exécuté : le backend hors de ces cinq labels, les tests tagués `pdf` et `slow`, la suite RLS. Le réseau sortant est filtré ici (PVGIS refusé) ; effet sur des tests non vérifié.

## T2 — vitest (tête `e88a097a`, 2 workers)

- `frontend` : `npx vitest run --maxWorkers=2` → 1 150 fichiers, 14 391 tests, 0 rouge, 0 sauté, 2 281 s.
- `apps/web` : même commande (après `npm run check` et `npm run build`, verts) → 366 fichiers, 11 313 tests, 0 rouge, 288 s.
- `node --test e2eHooks.test.mjs themeAtelier.test.mjs` → 128 / 128.
- Cas du portable, tous verts en suite complète puis 3 fois seuls (0 rouge sur 3) : `ToitureDesign.test.jsx` ACAL1661 (« ouverture puis onglets », « course comprise ») et ACAL945 (« délai dépassé », 6,8 s en suite complète) ; `EtapeSchema` ACAL2077 ; `cablageHooks2.test.ts` ACAL1641 ; dossier `apps/web/src/scripts/roofPro11` entier (62 fichiers, 2 438 tests).
- `villeStatut is not a function` (LeadWorkspaceCreate) : absent du journal ; aucune section « Unhandled Errors ». À noter : la config vitest du frontend porte `dangerouslyIgnoreUnhandledErrors: true`. Le journal contient d'autres `TypeError … is not a function` venant de doublures partielles (`getLeadPhotoToit`, `getRelanceEtapesLead`), sans test rouge.
### Sous charge CPU (11 à 20 sur 4 cœurs) : 12 exécutions, 0 rouge

`ToitureDesign.test`, `ToitureDesign.calepinage.test`, `EtapeSchema.test`, `cablageHooks2.test`, 3 tours chacun (3 au lieu des 5 prévus : la charge étranglait le banc Django). Les rouges du portable ne sont donc PAS reproduits ici, même chargé.

| Cas | Verdict | Cause |
|---|---|---|
| ACAL1661 « ouverture puis onglets » | **Défaut du produit**, fichier réservé, non corrigé | Voir ci-dessous. |
| ACAL1661 « course comprise » | Non reproduit ; test sensible au temps (lecture) | Attentes réelles de 3,3 s et minuterie réelle de 1,5 s. |
| ACAL945 « délai dépassé » | Non reproduit ; test sensible au temps (lecture) | L'écouteur de geste est bien posé dès le `pointerDown` (6 passages de sonde) : pas de retouche perdue observée. Budget de 15 s serré : tic réel de 1,5 s + `findByText` jusqu'à 8 s. |
| ACAL2077, ACAL1641 | Non reproduits (lecture) | Budget de rendu (20 s / 30 s) et import dynamique du vrai outil. |

**Défaut ACAL1661 — un brouillon peut s'écrire sans geste.**
- Preuve : en ajoutant un 2e `isoler.ticBrouillon()` au test « ouverture puis onglets », il rougit sans aucun geste : `envoyerBrouillon` appelé 1 fois, brouillon écrit en localStorage.
- Cause : `creerGestionnaireBrouillon` (`frontend/src/features/calepinage/…/brouillon.js`, fonction `sonder`) écrit tout changement stable sur 2 tics de 4 s, sans savoir s'il y a eu un geste ; `ToitureDesign.jsx` (≈ l.535-575) ne lui passe que `referenceInitiale`. Le suivi des gestes (`ToitureDesign.jsx:430`) ne protège que l'indicateur « modifié ».
- Scénario : ouvrir l'écran sans rien toucher ; si l'outil réécrit seul la conception (normalisation), un brouillon part en local et au serveur, peut écraser celui d'un autre poste et fait surgir le bandeau à la réouverture. Non vérifié : ce que le vrai constructeur 3D réécrit spontanément.
- Le test actuel est aveugle depuis `d0e587b8b0` : un seul tic manuel ne peut jamais écrire.
- Correction proposée (non appliquée, non vérifiée) : option `aucunGeste = () => false` dans `brouillon.js` ; dans `ecrireSiChange` et `sonder`, après le hachage, `if (aucunGeste()) { hashEnAttente = null; dernierHashEcrit = h; return false }` ; dans `ToitureDesign.jsx` (RÉSERVÉ), passer `aucunGeste: () => !!gestesRef.current && !gestesRef.current.aGeste()` ; ajouter le 2e tic au test. Rien poussé : sans la ligne du fichier réservé, le test durci serait rouge.

## T3 — une seule vérité pour « relancer la simulation »

Branche `lot69/cloud-note-relance` @ `72b0f1e5d0` (un commit, 2 fichiers : `services/etapes/autoconsommation.py`, `tests/test_conso_couv_auto.py`).

- Cause : `relire_les_taux_a_la_conception` écrivait la note sur le seul NUMÉRO de version de la conception ; l'écran juge la fraîcheur sur l'EMPREINTE de la consommation (`motif_conso_de_la_conception_changee`). Conception recalculée avec la même consommation → écran « Prêt », rapport « relancer ».
- Règle : la note perd son injonction et ne s'écrit plus que pour un bloc rangé sans empreinte (non comparable). Consommation réellement changée → la simulation est périmée, l'écran le dit déjà.
- Ajout à relire par l'orchestrateur : une VARIANTE (sans lead à elle) est maintenant comparée avec le lead de son calepinage, donc périmée comme lui. Non vérifié : qu'une variante périmée est bien relancée seule (le motif dit « la simulation est refaite »).
- Exécuté : 3 modules sans base, 133 tests verts ; les 2 tests visés rouges sur l'ancien produit. NON exécuté : les 26 modules liés qui demandent la base.

## T4 — gardes hôte

Sur la tête d'intégration `7f02e3ea75` : **toutes vertes** — `check_forme_code --base origin/main`, `check_test_placement --base origin/main`, `check_tests_source_regex`, `check_frontend_errors`, `check_api_shapes`, `check_services_appeles`, `check_resultat_ecrivain_unique`, `check_ownership`, `check_taches_cablage`, `check_ancres_taches`, `flake8 backend --max-line-length=120 --exclude=migrations,parked`, `lint-imports` (22 contrats tenus, 0 cassé).

Les deux gardes rouges de la première passe (`e88a097a`) sont vertes sur la tête actuelle : `check_forme_code` (`ToitureDesign.jsx`) et `check_services_appeles` (`empreinte_du_rendu`). Le TEST Django jumeau `test_acal_services_sans_orphelin` reste rouge (module `garde_rendu.py` sans importeur).

`eslint` du frontend et `node --test "src/**/*.test.mjs"` : passés sur `e88a097a` (eslint vert ; node:test 4 730 tests, 1 rouge VX75, 3 sautés) ; rejeu sur `e7222f7256` en cours.
