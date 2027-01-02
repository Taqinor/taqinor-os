# Lot 97, cloud A (serveur) : rapport

Branche `lot97/cloud-a-serveur`, partie de `origin/dev-lot96` (`6eca8d89f3`). Aucune PR, rien de fusionné, rien de coché.

Quatre tâches, un commit chacune, test rouge d'abord. Deux d'entre elles (L96F-4 et L96F-3) sont des défauts d'écran : les champs étaient déjà servis. Je les ai corrigées dans `frontend/src` au plus court et je le signale ici, comme demandé.

| Tâche | Commit | Où |
|---|---|---|
| L96F-2 : un seul chiffre « sans batterie » quand une batterie est simulée | `dce64551d9` | serveur |
| L96F-4 : « démarrage 90 V » sans valeur de fiche | `0bdd05baa8` | écran (3 fichiers) + une commande de liste |
| L96F-3 : risque de non-démarrage nommé à Résultats en Guidé | `75b7a0606e` | écran (1 fichier + son test) |
| ACAL2147 : un panneau de trop en étude commerciale | voir section 4 | serveur |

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

## 3. L96F-3 : le risque de non-démarrage à Résultats, mode Guidé (`75b7a0606e`)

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
