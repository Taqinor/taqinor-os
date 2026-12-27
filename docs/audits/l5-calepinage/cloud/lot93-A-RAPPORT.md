PRÊT À JUGER 1c02bb6a06 (récursion : b8bb0a3b20 sur `lot92/correctif-recursion`)

# Lot 93, cloud A (serveur) : rapport

Branche `lot93/cloud-a-serveur`, avec `lot92/correctif-recursion` fusionnée. Aucun réglage de production modifié, aucune case cochée.

**Chiffres servis à un client qui changent : aucun relevé.** Nouvelles révisions seulement : le kit d'un toit incliné à panneaux affleurants reste au devis (U4).

## Récursion ventes ↔ calepinage

- **Déjà en production.** Lu par `git show origin/main:<fichier>`, chaque maillon y est : `calepinage/services/electrique.py:2052` (`cles_ecart_devis`), `ecart_devis.py:114` (`devis_lie_et_pose`), `equipements.py:262` (`ecart_du_devis_lie`), `ventes/domain/choix_article.py:141` (`bloc_frais`), `ecretage_onduleur.py:173` (`empreinte_entrees_du_devis`), `entrees.py:380` (`perte_ombrage_du_devis`), `ventes/horaire/ombrage.py:52` (`ombrage_servi`) et `productible_pose.py:228` (`productible_pose_servi`), `calepinage/selectors.py:1332` et `selectors_devis.py:180` (`resultat_servi`), qui revient au premier. Le lot 92 l'aggrave : son jugement des simulations passe par ce chemin pour chaque dossier simulé.
- **Pourquoi elle ne finit pas** : les lectures traversées avalent `RecursionError` et passent à la suivante, donc l'arbre repart à chaque niveau.
- **Correctif** : une seule publication croisée par calepinage à la fois ; la relecture du même calepinage se fait avec `publication_croisee=False`. L'enveloppe vit dans `calepinage/services/publication_unique.py`, car `electrique.py` ne doit plus grossir.
- **Second chemin vu par le détecteur**, fini à deux niveaux : résultat → conception → options → onduleur du devis → câblage de la pose → résultat. La même garde le couvre.

| Exigence | Preuve |
|---|---|
| Reproduit la boucle, rouge puis vert | `test_acal_ecart_devis.py::EcartDevisTest::test_lot92_l_onduleur_du_devis_juge_ne_relit_pas_le_resultat_sans_fin` (en base ; sans la garde, arrêt à la 41e lecture) et `…::test_lot92_une_publication_croisee_par_calepinage_a_la_fois` (sans rendu) |
| Aucun chiffre servi ne change, phrase d'écrêtage servie | Même test : « écrête 12,3 % » servie ; ombrage et productible lus par le devis égaux avant et après |
| Un dossier ne tient jamais la tâche | `juger` abandonne un dossier au bout de 30 s et passe au suivant ; `test_api_liste.py::FraicheurListeEtResultatTest::test_lot92_un_dossier_sans_fin_ne_tient_pas_la_tache`. Limite : l'alarme ne se pose que dans le fil principal (Celery « prefork », commandes) |
| F1 | `calcul_en_cours` était déjà attendu ; la différence est `refus_objet`, « Facture mensuelle (MAD/mois) », voulue par W1. Test mis à jour |
| F2 | `getattr(devis, 'roof_layout', None)` dans `brouillons.py` ; test inchangé |
| Suites entières | Voir « Contrôle » |

## W0 et S5, mémoire des processus

Mesuré sur la base d'essai par le vrai serveur gunicorn, `--preload`, 1 processus et 4 fils (Mo).

| Étape | Total | Processus | dont propre |
|---|---|---|---|
| Départ | 311 | 288 | 29 |
| Leads par 200 | 525 | 372 | 243 |
| Devis par 200 | non noté | 422 | 296 |
| PDF | non noté | 691 | 550 |
| Fin du second tour des mêmes routes | non noté | 705 | 564 |

- **Pas de fuite vue** : palier au second tour. Ce qui grossit : la première grande page, puis les moteurs PDF chargés dans chaque processus. Rien n'est rendu au système.
- **Correctif, 728604ff37** : le maître charge les moteurs PDF, puis `gc.freeze()` sort son code des visites du ramasse-miettes, qui le recopiait dans chaque processus. Essai court comparable : part propre finale **493 → 389**, total 782 → 719 ; après la première page de leads, 236 → 111 (gel seul). Mesuré avec un essai équivalent piloté par variable, pas remesuré sur le commit. Test : `core/tests/test_health.py::…::test_lot93_la_memoire_du_maitre_reste_partagee`.
- **Recyclage, à appliquer par vous** (`docker-compose.prod.yml`, l. 135-136), décidé par le fondateur le 03/11 (D-JPB-4), toujours à zéro dans le dépôt :

```diff
-      --max-requests ${GUNICORN_MAX_REQUESTS:-0}
-      --max-requests-jitter ${GUNICORN_MAX_REQUESTS_JITTER:-0}"
+      --max-requests ${GUNICORN_MAX_REQUESTS:-300}
+      --max-requests-jitter ${GUNICORN_MAX_REQUESTS_JITTER:-60}"
```

- **Pile d'essai** : deux processus à environ 600 Mo dépassent son plafond de 1,1 Go. Il lui faut `--preload`, ou un seul processus, ou plus de mémoire.
- **Caches des lots 90 et 91** : aucun ajouté sans borne. Un ancien l'était (séries météo rangées) : borné à 2 000 (19dae0e6b7).
- **Lien avec les 2,87 Go et les 502** : la boucle garde un résultat en mémoire par niveau et ne rend jamais la main. C'est l'explication la plus plausible ; elle n'est pas mesurée en production.
- Non mesuré : vignettes (404 dans la base d'essai). Vu une fois, non étudié : une erreur 500 sur la liste des produits (1 sur 200).

## W1, U1, U3, U4

- **W1** (e86a7bee3d) : le refus cite « Facture mensuelle (MAD/mois) » ou « Facture Hiver (MAD/mois) » selon la case (fondateur 27/12/2026, L5F-198). La facture de deux mois, qui a un autre libellé à l'écran, n'est pas couverte.
- **U4** (d939a6b6a6) : le kit d'un toit incliné suit les panneaux à la révision. En pompage et C&I, la structure ne change pas, mais c'est dit : « la quantité reste à 12 alors que les panneaux passent de 12 à 16, à vérifier ».
- **U3** : « Coffret DC 2 strings » part avec l'ancien matériel. L'article « asfsa » reste : dans le doute, la ligne reste.
- **U1** : borne du cache des séries, ci-dessus.

## S3, S4 et tâches du plan

Rejoué ensemble avant la fusion de la récursion : **Ran 396 tests, OK**. « En direct » : seul un essai à l'écran peut le prouver.

| Tâche | Clause | Preuve | Manque |
|---|---|---|---|
| ACAL2149 | Lister en lecture seule | `lister_devis_deux_productions --company-id <id>` ; `test_acal_ecart_devis.py::EcartDevisTest::test_lot69_liste_des_devis_deux_productions_lecture_seule` ; base d'essai : 0 ligne | Passage en production et liste montrée au fondateur ; ACAL2147 et ACAL2148 l'attendent |
| ACAL2170 | Écran | CI, job 161315456181 : `calepinage-mesures-hauteurs.spec.js:102` vert | Rien pour ce cas (le même job a d'autres rouges, `:286`, `:387`, parcours `:982`) |
| ACAL464 | Rendement à 200 W/m² égal à pvlib | `test_calx162_niveau_irradiance.py::test_acal464_rendement_a_200_egale_singlediode_de_pvlib` | Interrupteur éteint par défaut (D-ACAL-305) ; mention GATED périmée |
| ACAL464 | Fiche incomplète : chaque champ manquant nommé | `…fiche_incomplete_nomme_chaque_champ_manquant` | |
| ACAL2024 | Verdict batterie sans second bilan | `test_calx188_batterie.py::test_acal793_faits_de_deux_jours_connus` | En direct (ACAL2029) |
| ACAL2024 | Plus petit nombre de panneaux lu dans la simulation rangée | `test_conso_couv_auto.py::test_acal835_balayer_objectif_lit_la_simulation_stockee` | |
| ACAL2025 | La conception ne lit pas les lignes du devis | `test_acal_design_context_devis.py::LignesDuDevisPlusSourceTest`, 3 tests | En direct |
| ACAL2060 | Compter en lecture seule | `acal_dryrun_coupures_signature` ; base d'essai : 41 non signés, 0 cas limite ; `test_acal_dryrun_inclinaison_20.py` et modules voisins, 97 OK | Comptage en production, PDF en direct |
| ACAL487 | Heure et mois déplacent soleil et ombres, aucun chiffre calculé | `apps/web/tests/propositionViewerFull.test.ts`, 89 verts | Écran public en direct ; mention GATED périmée |
| ACAL1253 | La copie relue donne le même onduleur et la même production | `test_acal_regle_de_copie.py` : `RegleDeCopieTest::test_acal1253_…` et `OnduleurReprisCheminReelTest::test_lot90_la_copie_reprend_…` | En direct, PVGIS en panne |
| ACAL1606 | Pertes envoyées sans doublon, poste principal nommé | `test_calx195_validation.py` : `test_la_perte_envoyee_exclut_iam_et_thermique`, `test_au_dela_de_la_tolerance_le_poste_principal_est_nomme`, `test_acal1606_…` | En direct ; phrase de la tuile remplacée par ACAL1933 |
| ACAL1286 | | | Un passage de nuit vert |
| ACAL1346 | | | Safari (ACAL988) |
| ACAL1347 | | 184 ms mesurées contre 216 à 240 | Une décision |
| ACAL384, 1426 | | Le contrôle visuel du 27/12 a réussi | Aucune image de référence rangée |
| ACAL1917 | | D-ACAL-393 | La partie PVGIS, source en panne |
| ACAL351, 490, 1031, 1254, 1327, 1449, 1554, 1673, 1757, 1841, 1975, 2028, 2029 | Essai en direct | Aucun test ne peut les prouver | L'essai |

## Pour cloud B

- Écran « Variante » : porter l'attente de 20 s à 120 s (3 variantes : 2,3 à 4,2 s ici, 37 à 98 s relevées sur l'essai, non reproduites).
- Rampe de soleil : `stops_atelier` dans `legende_acces_solaire.json`. `cascade.plages.total` vaut toujours `null`.

## Contrôle

- Gardes vertes sur les deux branches, `check_tests_source_regex` compris.
- Suites entières `apps.calepinage` et `apps.ventes` sur b8bb0a3b20 : en cours, résultat à venir ici.
