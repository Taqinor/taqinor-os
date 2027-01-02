# Lot 97, cloud A (serveur) : rapport

Branche `lot97/cloud-a-serveur`, partie de `origin/dev-lot96` (`6eca8d89f3`). Aucune PR, rien de fusionné, rien de coché.

Quatre tâches, un commit chacune, test rouge d'abord. Deux d'entre elles (L96F-4 et L96F-3) sont des défauts d'écran : les champs étaient déjà servis. Je les ai corrigées dans `frontend/src` au plus court et je le signale ici, comme demandé.

| Tâche | Commit | Où |
|---|---|---|
| L96F-2 : un seul chiffre « sans batterie » quand une batterie est simulée | `dce64551d9` | serveur |
| L96F-4 : « démarrage 90 V » sans valeur de fiche | `0bdd05baa8` | écran (3 fichiers) + une commande de liste |
| L96F-3 : risque de non-démarrage nommé à Résultats en Guidé | `75e1bf4500` | écran (1 fichier + son test) |
| ACAL2147 : un panneau de trop en étude commerciale | `8d9458abe3` | serveur |

## 1. L96F-2 : la colonne « sans batterie » d'un brouillon (`dce64551d9`)

**Cause.** Dès qu'une batterie est simulée, le résultat du calepinage ne portait plus que le bilan APRÈS batterie. `batterie_devis._bilan_sans_batterie` rendait alors `None`, et le devis retombait sur les douze journées moyennes : 5 814 MAD/an devenait 5 538 au PDF et 5 550 à la tuile.

**Correction.** La simulation publie, à côté du bilan après batterie, le bilan de la même série sans elle : même courbe de charge, même production du champ, mêmes limites de raccordement. Le devis, le PDF, la carte « Tailles », l'aperçu et la carte du lead lisent ce bilan.

**Champ neuf servi** (contrat `calepinage_resultat.json` mis à jour) : `resultat.autoconsommation.sans_batterie`, présent seulement quand `energie.apres_batterie` est vrai.

```
sans_batterie: {
  energie: {consommation_kwh, production_kwh, production_brute_kwh, autoconsomme_kwh,
            surplus_kwh, export_reseau_kwh, import_reseau_kwh, apres_batterie: false},
  par_mois: [{mois, consommation_kwh, production_kwh, autoconsomme_kwh, import_reseau_kwh, export_reseau_kwh} × 12]
}
```

L'écran n'a rien à faire de ce champ : il est lu par le devis côté serveur.

**Tests.**
- `apps/calepinage/tests/test_calx190_autoconsommation.py::ApresBatterieTest::test_l96f2_le_bilan_sans_batterie_reste_publie_quand_une_batterie_est_simulee` : rouge avant (`KeyError: 'sans_batterie'`), vert après.
- `apps/ventes/tests/test_pvuni_verite_unique_calepinage.py::test_l96f2_la_colonne_sans_batterie_garde_son_chiffre_quand_une_batterie_est_simulee` : PDF, carte du lead, carte « Tailles » et aperçu donnent le même chiffre avec et sans batterie simulée. Ce test est une garde : il passe sans changement côté ventes, le test rouge est celui du calepinage.
- Suite `apps.calepinage` + trois modules ventes (`test_pvuni_verite_unique_calepinage`, `test_etude_horaire`, `test_devis_auto`) : 10 065 tests, 74 rouges, tous dans la base connue de la branche (aucun nouveau).

**Limites, à connaître avant de rejouer.**
- Une simulation de batterie rangée AVANT ce commit n'a pas le bloc `sans_batterie`. Le brouillon garde les douze journées jusqu'à ce que le calepinage soit simulé de nouveau. Je n'ai pas monté `VERSION_SIMULATION` : cela aurait périmé toutes les simulations, en pleine panne PVGIS.
- L96F-5 (carte « Tailles » 5 538, tuile 5 814 sur le même écran) : la carte et le PDF lisent l'étude RANGÉE du devis, la tuile calcule en direct. Une étude rangée avant la règle reste à l'ancien chiffre jusqu'au prochain enregistrement du devis ou à la prochaine simulation. Mesure sur un devis d'essai : 5 514 à la carte et au PDF contre 5 824 à la tuile, puis 5 824 partout après rafraîchissement de l'étude. Je n'ai pas ajouté d'écriture dans la lecture `offres-tailles/` : c'est une décision à prendre (rafraîchir à la lecture, ou passer une commande une fois sur les brouillons).

**À rejouer à l'écran.** Brouillon résidentiel lié à un calepinage simulé sans batterie : noter l'économie « sans batterie » au devis, au PDF, à la tuile et à la carte du lead. Simuler une batterie au calepinage, puis relire les quatre endroits : le chiffre ne doit pas bouger.

## 2. L96F-4 : « démarrage 90 V » pour un onduleur sans cette valeur (`0bdd05baa8`)

**Cause.** Le serveur ne ment pas : quand la fiche n'a pas de tension de démarrage, il sert le bas de la plage de travail dans `demarrage_v` et le dit dans `demarrage_source: 'bas_de_plage_mppt'` (contrat `calepinage_evaluation_electrique.json`, inchangé). L'écran ignorait `demarrage_source` et imprimait « ≥ démarrage 90 V ».

**Correction (écran, signalée).**
- `frontend/src/features/calepinage/electrique/tensionsChaines.js` : la bulle dit « ≥ bas de la plage de travail 90 V, tension de démarrage non renseignée sur la fiche ».
- `frontend/src/features/calepinage/electrique/VerdictElectrique.jsx` : le libellé de la fiche par chaîne devient « Vmp à chaud / bas de la plage de travail » dans ce cas.
- Serveur : la commande `lister_calepinages_cablage_a_la_main` ne remplit plus sa colonne `demarrage_v` avec la valeur de repli (vide si la fiche ne l'a pas).

**Tests.** `frontend/src/features/calepinage/plan/AffectationChaines.test.jsx` (« une bulle par chaîne affectée ») : rouge avant, vert après. 13 fichiers de test du calepinage rejoués, 841 tests verts. eslint sans constat sur les fichiers touchés.

**Non vérifié.** Pas vu à l'écran sur le produit qui tourne.

## 3. L96F-3 : le risque de non-démarrage à Résultats, mode Guidé (`75e1bf4500`)

**Cause.** Le sixième contrôle est bien servi à Résultats (`electrique.verdicts[]`, code `vmp_hot_over_demarrage`, sa phrase dans `raison`). La carte de Résultats ne lisait que `vmp_hot_over_mppt_min`. Aucun champ ne manquait.

**Correction (écran, signalée).** `frontend/src/features/calepinage/atelier/coque/etapes/EtapeResultats.jsx`, carte `cablage-perd-la-production` :
- démarrage seul : « Avec ce raccordement, l'onduleur risque de ne pas démarrer quand les panneaux chauffent. » puis la phrase servie ;
- avec la plage de travail : la carte garde son titre et ajoute une ligne « Risque de non-démarrage : … » avec la phrase servie.

**Tests.** `EtapeResultats.test.jsx`, « L96F-3 — chaîne sous la tension de démarrage… » : rouge avant (aucune alerte), vert après.

**Garde de forme, à traiter par l'orchestrateur.** `check_forme_code` refuse ce commit : `EtapeResultats.test.jsx` fait 2 551 lignes et gagne 28 lignes. La garde passe si la ligne de tâche cochée cite ce chemin exact. Il n'existe pas d'autre fichier de test pour cette étape.

**Non vérifié.** Pas vu à l'écran. À rejouer sur le calepinage câblé 2 × 4 de la fiche : étape Résultats en mode Guidé, la carte doit porter le mot « démarrer ».

## 4. ACAL2147 : un panneau de trop en étude commerciale et industrielle

**Défaut.** Les lignes d'un devis rangent le kWc à deux décimales. 71 panneaux de 715 Wc font 50,765 kWc, relus 50,77 : `etude_ci.py::_taille_en_panneaux_entiers` arrondissait au-dessus et comptait 72 panneaux. L'étude imprimait la production d'un panneau de trop.

**Correction.** Une taille rangée à deux décimales vaut à 5 W près. La fonction retire cette marge avant d'arrondir au panneau supérieur. Une taille tapée (49 kWc) se pose toujours en panneaux entiers au-dessus (70 × 710 Wc), comme avant.

**Les trois régressions du 28/12** (`etude-ci-parquee.md`) :
- **A (option « avec batterie » arrondie au panneau le plus puissant de la société).** Pas remise. Je n'ai pas touché `_option_avec_du_devis` ni son jumeau de `revision_visite_ci.py` : l'option « avec » garde le kWc de ses lignes. Le cas 715 Wc passe sans ce changement.
- **B (contenances du toit à 3 décimales comparées à des valeurs rangées à 2).** Pas remise. `_borne_toit` garde ses deux décimales, `_relire_verdict_toit` compare donc les mêmes valeurs qu'avant.
- **C (un devis envoyé que l'on modifie repasse par la nouvelle formule).** Traitée : la marge ne s'applique qu'à un brouillon ou à un aperçu sans devis. Un devis envoyé ou signé garde le compte d'avant. `VERSION_MOTEUR` n'est pas montée : aucune lecture ne s'en sert pour périmer une étude, et la règle se décide au statut.

**Tests** (`apps/ventes/tests/test_ciq119_rafraichir_ci.py`) :
- `RafraichisseurTests::test_acal2147_une_taille_rangee_a_deux_decimales_ne_compte_pas_un_panneau_de_trop` : 71 × 715 Wc, puis 300 tailles en 585, 710 et 715 Wc sans un seul panneau de trop ; devis envoyé et accepté gardent 72. Rouge avant (`51.48 != 50.765`), vert après.
- `ProductionDuCalepinagePartoutTests::test_acal2147_commercial_et_industriel_le_meme_nombre_partout`, cas 715 Wc ajouté : rouge avant (la production du rapport d'étude absente du PDF, en commercial et en industriel), vert après.
- `ProductionDuCalepinagePartoutTests::test_u5_un_devis_parti_relit_son_etude_rangee_sans_repasser_par_le_calcul` : repris de `c3abcea112`.

**Tests existants à nommer sur la ligne d'ACAL2147** (troisième manque du refus) :
- `backend/django_core/apps/ventes/tests/test_ciq119_rafraichir_ci.py` : les trois tests ci-dessus.
- `backend/django_core/apps/calepinage/tests/test_acal_ecart_devis.py` : `test_acal2147_le_meme_nombre_a_la_fiche_au_devis_au_pdf_a_la_page_et_a_resultats`, `test_resultat_publie_ecart_devis`, `test_lot67_simulation_incomplete_aucun_ecart_la_production_du_devis_retenue` (emplacement cité par la tâche).
- `backend/django_core/apps/ventes/tests/test_pvuni_verite_unique_calepinage.py` : `test_d_acal_416_brouillon_un_seul_calcul_sans_batterie_a_l_apercu_au_pdf_et_sur_la_carte_du_lead`, `test_d_acal_416_un_devis_envoye_garde_sa_colonne_sans_batterie` (résidentiel).

Ces noms sont relevés par `grep` dans les fichiers de cette branche.

**Garde de forme, à traiter par l'orchestrateur.** `check_forme_code` refuse aussi `backend/django_core/apps/ventes/domain/etude_ci.py` (2 057 lignes, +1 ligne logique). La garde passe si la ligne cochée d'ACAL2147 cite ce chemin exact.

**Suite `apps.ventes` entière** : 12 884 tests, 62 rouges. 31 d'entre eux (`test_split_devis_*`, `test_quote_engine_snapshot`, `test_moteur_golden_legacy`, `test_error_fixes`, `test_contrat_override_parcours`) rejoués SANS mon changement : les mêmes 31 rouges. Les 31 autres (`test_wir165_document_produit_facture`, `test_acal_roof_image_proxy`, `test_email_scheduled`, relances, factures, stockage de fichiers) ne touchent pas l'étude commerciale ; je ne les ai pas rejoués sans mon changement.

**Non traité, à décider.**
- `_taille_en_panneaux_entiers` arrondit avec le panneau du catalogue de la société (le plus puissant), pas celui des lignes du devis. Des lignes en 585 Wc avec un catalogue en 715 Wc gagnent donc de la puissance dans l'étude. Ce comportement existait avant ce lot (CAD177) et je ne l'ai pas changé.
- La borne du toit rangée à deux décimales (9 × 715 Wc = 6,435 kWc) n'est pas corrigée : c'était la source de la régression B.
- Un brouillon dont l'étude a été rangée avec 72 panneaux garde ce chiffre jusqu'à son prochain enregistrement.
- La page web publique du client (deuxième manque du refus) n'a pas été vue à l'écran : c'est une relecture à l'écran, hors de ma portée ici.

## Contrôles avant push (dernière passe, tête de branche)

- `flake8` et `py_compile` sur les fichiers touchés : propres.
- `check_test_placement` : « OK — placement des tests conforme ».
- `bandit` : sans constat.
- `check_openapi_schema` : « OK : aucun avertissement de schema hors base ».
- `lint-imports` : « Contracts: 23 kept, 0 broken ».
- `check_forme_code` : ÉCHEC, 2 constats `FICHIER_MUR` (les deux fichiers nommés plus haut, à citer sur les lignes de tâche).
- `scripts/garde_rendu.py` : jamais lancé.

---

# Deuxième tour (02/01/2027) : ACAL1720 serveur, plan de pose serré, L96F-6, L96F-5

`origin/lot97/cloud-b-ecran` (`d98efc8f18`) fusionnée d'abord dans la branche (commit de fusion `579c01c1aa`). Toujours aucune PR, rien de coché.

Commande de test, la même partout : `python manage.py test <modules> --keepdb` sur une base locale sans migrations (script `t.sh` de la session). PVGIS et MinIO ne sont pas joignables ici.

| Point | Commit |
|---|---|
| 1. ACAL1720, côté serveur | `2d4f93cdb9` |
| 2. Plan de pose en Paysage (G1) | `096cde8a2f`, puis `217ee0bccc` (lignes trop longues, sans changement de comportement) |
| 3. L96F-6 | `1cb1213db9` |
| L96F-5 | `a9602078bb` |

## 5. ACAL1720, côté serveur (`2d4f93cdb9`)

- `contract_samples/roof_layout_v2.schema.json` déclare `memoireNumerotation` : par pan, emplacement → numéro entier ≥ 1. Un numéro faux est refusé en nommant le champ (`memoireNumerotation.<pan>.<emplacement>`).
- `services/layout.py` : la clé est rangée avec `plafondsNumerotation` dans `CLES_VOLATILES` (hors des empreintes). `avec_plafonds_gardes` la garde quand une version restaurée ou une variante retenue remplace le document : la mémoire de l'entrant, complétée de celle du document remplacé (qui fait foi à place égale), pour les seuls pans de l'entrant et sans aucun numéro qu'il pose.

**Ce que le test serveur prouve, et ce qu'il ne prouve pas.** La numérotation elle-même (Paysage → Portrait → Paysage rend les numéros ; 6 panneaux s'impriment 1…6 et non 34…39) est calculée par l'atelier, pas par le serveur : ces deux cas sont dans le test de cloud B (`apps/web/src/scripts/roofPro11/numerotation.test.ts`), que je n'ai pas rejoué. Mes tests prouvent que le serveur accepte la clé, ne bouge aucune empreinte et ne la perd pas à la restauration.

**Tests** (`apps/calepinage/tests/test_calx83_numerotation.py::MemoireNumerotationTest`, plus `test_acal_empreinte_document.py` et `test_acal_garde_empreintes.py`).

Rouge avant : `python manage.py test apps.calepinage.tests.test_calx83_numerotation apps.calepinage.tests.test_acal_empreinte_document apps.calepinage.tests.test_acal_garde_empreintes --keepdb`

```
KeyError: 'memoireNumerotation'
AssertionError: ImportLayoutRefuse not raised
FAIL: test_cles_volatiles_nommees
FAIL: test_classement_coherent_avec_les_constantes (cle='memoireNumerotation')
Ran 50 tests in 4.643s
FAILED (failures=6, errors=2)
```

Vert après : `Ran 50 tests in 4.446s — OK`. Voisins (`test_services_variantes`, `test_acal_restauration_reversible`, `test_cal216_import_export`, `test_cal223_contrats`, `test_acal_empreinte_simulation`) : `Ran 126 tests in 49.557s — OK`.

**Limite.** À la restauration, les numéros des panneaux POSÉS du document remplacé ne deviennent pas des entrées de mémoire : ils restent couverts par le plafond (jamais redonnés à une autre place), mais ne reviennent pas à leur place d'origine. Je ne recalcule pas la clé d'emplacement de l'atelier côté serveur.

## 6. Plan de pose en Paysage, constat G1 (`096cde8a2f`, `217ee0bccc`)

Je n'ai pas trouvé de fiche « G1 » dans `lot96/preuves/L96G-*.md` ; j'ai reproduit le défaut sur un pan de 72 panneaux en Paysage.

**Cause.** Numéros (corps 3 mm, décalés de 3,4 mm hors de la flèche) et signes « + » / « − » (3,6 mm, au-dessus du centre) ont une taille fixe sur la feuille. À l'échelle d'un plan de 72 panneaux en Paysage, un module fait 16 × 9 mm : ils en sortent.

**Correction** (`services/planche_pan.py`, rien dans `planche.py`). Quand un numéro ou un signe sortirait de son module, toute la feuille est écrite serrée : numéro centré sur son fond (au-dessus de la flèche), corps réduit si le module l'exige, « + » à gauche du numéro et « − » à droite (au-dessus si la largeur manque). Une feuille où tout tenait déjà garde son dessin d'avant, au caractère près.

**Test** : `apps/calepinage/tests/test_cal211_plan_pose.py::NumerosLisiblesSousLesFlechesTest::test_g1_paysage_chaque_numero_et_chaque_signe_tient_dans_son_panneau`. Il mesure, pour 72 panneaux numérotés 1…72 puis 91…162, que la boîte de chaque numéro, de chaque fond et de chaque signe est dans un panneau, et qu'aucune n'en recouvre une autre.

Rouge avant : `python manage.py test apps.calepinage.tests.test_cal211_plan_pose -k test_g1_paysage --keepdb` → 156 fois `AssertionError: False is not true : hors de tout panneau`, `FAILED`.

Vert après : `python manage.py test apps.calepinage.tests.test_cal211_plan_pose --keepdb` → `Ran 88 tests in 3.405s — OK`. `test_acal_empreinte_livrable` vert dans la même passe (`Ran 100 tests — OK` pour les deux modules).

J'ai regardé une image de la feuille rendue (72 panneaux, 91…162) : numéros et signes sont dans les panneaux et lisibles.

**Non vérifié.** Le PDF réel d'un dossier (le 1399 du relecteur). Le plan de câblage (`documents/plan_cablage.py`) utilise les mêmes tailles fixes et n'est pas corrigé : hors de la demande.

## 7. L96F-6 : `devis_lie.a_jour` avec un matériel différent (`1cb1213db9`)

**Cause.** `a_jour` est la règle de ventes (pose, câblage, chiffres). La question « Le calepinage et le devis en brouillon ne portent pas les mêmes éléments » vient d'un autre calcul (`arbitrage_devis`), que `a_jour` ne lisait pas.

**Correction.** `arbitrage_devis.a_jour_et_ecart` : pour un brouillon dont ventes dit « à jour », `a_jour` devient faux tant qu'un article diffère (onduleur, panneau, batterie, pompe, variateur : tous les articles de la question, pas la batterie seule). Servi aux deux endroits :
- `contexte.devis_lie.a_jour` (contexte de conception) ;
- `resultat.conception.devis_lie.a_jour`, avec la phrase de la question dans `ecart` quand ventes n'en dit aucune.

Un verdict faux ou inconnu de ventes, un devis envoyé ou signé : servis tels quels. Contrat `calepinage_design_context.json` : note `l96f6_note` ajoutée (commit du rapport). Aucun champ neuf : l'écran n'a rien à changer.

**Test** : `apps/calepinage/tests/test_api_equipements.py::EcartsAvecLeDevisTest::test_l96f6_un_brouillon_qui_porte_un_autre_materiel_n_est_pas_a_jour`. Le cas joué est un écart d'ONDULEUR (le jeu d'essai de la classe), pas de batterie : la règle est la même pour tous les articles, mais l'écart de batterie du dossier 1392 n'est pas rejoué.

Rouge avant : `python manage.py test apps.calepinage.tests.test_api_equipements -k l96f6 --keepdb` → `AssertionError: True is not False`, `FAILED (failures=1)`.

Vert après : `python manage.py test apps.calepinage.tests.test_api_equipements --keepdb` → `Ran 35 tests in 5.499s — OK`.

**Coût.** Sur `resultat/` et le contexte, un brouillon « à jour » paie maintenant la comparaison des lignes du devis. Les tests de budget de requêtes de la suite calepinage sont restés verts (voir plus bas) ; je n'ai pas mesuré le nombre de requêtes ajoutées.

## 8. L96F-5 : la carte « Tailles » d'un brouillon (`a9602078bb`)

Un seul fichier de logique : `apps/ventes/views/devis_etudes.py::_offres_tailles_reponse`. Pour un devis en brouillon, l'étude rangée est rafraîchie avant la lecture (`rafraichir_etudes_du_devis`, sans forcer : rien n'est réécrit quand elle est déjà à jour). Un devis envoyé ou signé n'est jamais rafraîchi.

**Test** : `apps/ventes/tests/test_pvuni_verite_unique_calepinage.py::ApercuDeuxTaillesTest::test_l96f5_la_carte_tailles_d_un_brouillon_range_avant_la_regle_relit_son_etude`. Envoyé : la carte garde 5 514 et `etude_params` ne change pas d'un octet. Brouillon : la carte donne le chiffre de l'aperçu.

Rouge avant : `python manage.py test apps.ventes.tests.test_pvuni_verite_unique_calepinage -k l96f5 --keepdb` → `AssertionError: 5514 not greater than 5514`, `FAILED (failures=1)`.

Vert après : même commande → `Ran 1 test in 10.062s — OK`.

Les 9 modules de test de ventes qui touchent `offres-tailles` : `Ran 453 tests in 1597.768s — FAILED (errors=1)`. Le seul rouge est `test_contrat_override_parcours.RenduPdfReelTests.test_le_pdf_est_rendu_avec_le_scenario_surcharge`, déjà rouge au premier tour sans mes changements.

**Limites.** Le PDF n'est pas rafraîchi à sa lecture : seul l'écran des tailles l'est (une fois la carte ouverte, l'étude rangée est à jour, donc le PDF suivant aussi). Cette lecture écrit maintenant en base pour un brouillon périmé : c'est la décision demandée.

## Suite large du deuxième tour

`python manage.py test apps.calepinage apps.ventes.tests.test_pvuni_verite_unique_calepinage apps.ventes.tests.test_pv78_conception_lead --keepdb --parallel 3`, lancée avec les points 1, 2 et 3 en place (le code de L96F-5 a été écrit pendant qu'elle tournait ; son test a été joué à part) :

```
Ran 9941 tests in 1640.060s
FAILED (failures=70, errors=5, skipped=1)
```

75 rouges : 74 sont dans la base connue de la branche. Le 75e, `test_acal_horizon_document.ProfilDuDocumentTest.test_simulation_accepte_le_profil_du_document`, est l'instable déjà signalé au lot 96 ; rejoué seul : `Ran 11 tests in 0.128s — OK`.

## Contrôles de la dernière passe (tête `a9602078bb`)

- `flake8` sur les fichiers touchés : propre.
- `check_test_placement` : « OK — placement des tests conforme ».
- `bandit` : sans constat.
- `check_openapi_schema` : « OK : aucun avertissement de schema hors base ».
- `lint-imports` : « Contracts: 23 kept, 0 broken ».
- `check_forme_code` : ÉCHEC, 6 constats `FICHIER_MUR`. Deux sont les miens du premier tour (`etude_ci.py`, `EtapeResultats.test.jsx`) ; les quatre autres viennent de la branche de cloud B fusionnée (`obstaclesUi.test.ts`, `calepinage-mesures-ecran.spec.js`, `calepinage-parcours.spec.js`, `PanneauProduction.test.jsx`). Aucun fichier du deuxième tour n'y figure.
- `scripts/garde_rendu.py` : jamais lancé.

Rien de ce deuxième tour n'a été vu à l'écran.
