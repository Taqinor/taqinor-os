PRÊT À JUGER 34b44ed2ef (G1 : b740bd114e ; mémoire : 728604ff37 ; R1 et R2 : 2fec7e4703 et 34b44ed2ef)

**À reprendre dans le lot 92 tout de suite : 8bb6753349 puis c164a9f685** (deux fois une ligne dans `settings/base.py`). Le seul rouge de la CI de `dev-lot92` (fcdc136b47, run 52182104667, tests serveur, part 2) est `test_all_beat_schedule_tasks_are_routed_to_scheduled_or_interactive` : ma tâche de nuit `calepinage.juger_simulations` (ACAL2173) n'avait pas de file attribuée. Après correctif : `core.tests.test_celery_task_routes`, Ran 7 tests, OK.

# Lot 93, cloud A (serveur) : rapport

Branche `lot93/cloud-a-serveur`, avec `lot92/correctif-recursion` fusionnée. Aucun réglage de production modifié, aucune case cochée.

**Chiffres servis à un client qui changent : aucun relevé.** Nouvelles révisions seulement : le kit d'un toit incliné à panneaux affleurants reste au devis (U4).

## G1, générateur de devis : recherche au serveur (b740bd114e)

| Lectures leads + clients | Avant | Après |
|---|---|---|
| Ouverture vierge | toutes les pages (45 relevées sur l'essai) | 0 |
| `?client=` | toutes les pages, plus le client | 1 |
| `?lead=` avec client lié et e-mail | toutes les pages | 10 au plus, borné par le test |
| Une recherche | déjà au serveur pour le client, rien pour le lead | 1 par saisie arrêtée (200 ms), 20 résultats |

Comptes « après » relevés par les tests, pas encore sur la pile d'essai.

**Ce qui se servait de la liste entière, et ce qui le sert maintenant** (`generator/hooks/useFichesLeadClient.js`) :

| Usage | Désormais |
|---|---|
| Choix du lead, choix du client, organisme financeur | recherche `?search=` de la liste, bornée à la société |
| Lead de `?lead=`, client de `?client=`, brouillon local restauré, client lié au lead | lecture par identifiant |
| « Client existant, même e-mail » | recherche sur cet e-mail |
| Lead ou client refusé à l'enregistrement | la fiche refusée sort du choix ; plus de rechargement complet |

- **« Chargement… » sans fin** : la fonction de recherche était recréée à chaque rendu, et le champ relançait sa recherche à chaque fois. Elle est maintenant stable.
- **Échec** : la liste affichée reste, avec « Réessayer » ; même chose pour une fiche lue par identifiant (« Lecture impossible : le lead. »). Une panne n'est plus dite « Lead introuvable ».
- **Tests** : `DevisGenerator.selecteurAncien.test.jsx` (lead hors de la première page, échec d'une recherche, échec du lead d'arrivée, nombre de lectures). `src/pages/ventes src/features/ventes src/ui src/pages/crm` : 292 fichiers, 3 105 tests, tous verts après reprise de fcdc136b47.
- **21 instantanés relus écart par écart.** Attendus : le champ lead et l'organisme financeur sont devenus des champs de recherche, les numéros des champs suivants avancent d'un, les lectures par pages disparaissent. Un seul geste change vraiment, « lead/client » : l'ancien double ne renvoyait aucun client exploitable, donc le geste n'en choisissait aucun ; il en choisit un, d'où le profil du site et les prix de ce client en plus.
- **Vu, non corrigé** : choisir un client sans lead lit deux fois son profil de site (`useLeadClientEcran.js:162` et `:173`), déjà le cas avant.

## R1 et R2, jugement de l'onduleur sur la page du devis (2fec7e4703, 34b44ed2ef)

| `calepinage_du_devis`, onduleur à 3,5 % | Avant | Après |
|---|---|---|
| Calculs du résultat | 12 | 2 |
| Durée | 0,47 s | 0,13 s |
| Requêtes SQL | 187 | 59 |

- Mesuré sur le dossier du test ; vos 30 calculs viennent d'un autre dossier, non rejoué ici.
- **Cause** : l'ombrage et le productible sont relus par plusieurs chemins, chacun sur sa propre lecture du calepinage. La mémoire existante ne reconnaît que le même objet, donc ne servait jamais.
- **Correctif** : `publication_unique.py::une_publication_par_dossier`, ouverte par `ecart_avec_onduleur` seulement. Même identifiant, mêmes champs, même contexte de lecture ; une publication abrégée n'en sert jamais une complète ; chaque relecture reçoit sa copie ; tout est relâché à la sortie.
- **Tests** (`test_acal_ecart_devis.py`) : `test_lot93_la_page_du_devis_calcule_le_resultat_trois_fois_au_plus` (réponse identique octet pour octet avec et sans la mémoire), `…_la_memoire_de_l_appel_ne_sert_ni_partiel_ni_dossier_change`.
- **R2** : les quatre `except Exception` laissent passer `RecursionError` ; `…_une_boucle_traverse_les_lectures_du_cycle`, un cas par site. Conséquence voulue : une boucle future donnera une erreur visible au lieu d'une page sans fin.
- `Ran 68 tests, OK` sur ce module. Votre note `critique-recursion.md` n'était pas encore sur `origin/dev-lot92` (fcdc136b47) : non lue.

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
- **Était-ce la boucle ? Oui pour la croissance sans fin, non pour le poids de départ.** Mesuré dans un seul processus, sur le dossier du test qui bouclait :

| | Durée | Calculs | Mémoire avant → après |
|---|---|---|---|
| Avec la garde, 3 lectures | 0,1 s chacune | 4 | 360 → 361 Mo |
| Sans la garde, 1re lecture | coupée à 150 s | 6 901 | 361 → 446 Mo |
| Sans la garde, 2e lecture | coupée à 150 s | 6 625 | 446 → 520 Mo |

  Chaque lecture qui boucle ajoutait donc 74 à 85 Mo en 150 s, jamais rendus, un cœur occupé et des dizaines de Mo de journal. Le poids de départ et celui des moteurs PDF (tableaux ci-dessus) ont été mesurés sans boucle : le correctif 728604ff37 et le recyclage restent utiles. Le lien avec les 2,87 Go de production reste une déduction : rien n'y a été mesuré.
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
- Suites entières `apps.calepinage` et `apps.ventes` sur b8bb0a3b20 (22 538 tests, quatre parts) : Ran 5468 (2 échecs, 2 erreurs), Ran 5619 (3 échecs), Ran 5819 (1 échec)  ; Ran 5630 (1 échec). **Pas « OK »** ; aucun de ces rouges n'est dans la CI de `dev-lot92` :

| Rouge ici | Cause |
|---|---|
| `test_le_code_de_rendu_ne_change_pas_sans_la_version` | import déplacé par mon correctif ; refigé par vous (fcdc136b47) |
| `test_full_format_three_pages`, `test_empreintes_html_identiques`, `test_render_html_for_identique_au_golden` | rouges aussi sans mon correctif (214e8249b3) ; cause locale non cherchée |
| `test_supprime_l_objet_depose` | mon faux stockage de fichiers ne supprime rien |
| `MigrationRecalculTest`, 2 erreurs | migrations désactivées dans mon montage rapide |
| `test_tri_titre_suit_le_nom_affiche…` | ordre alphabétique de ma base |
| `test_lot64_memes_appels_memes_chiffres…` | une fois dans la suite, vert rejoué avec son module (59 tests, seul rouge : l'image du PDF) ; instable, cause non cherchée |

- Suites entières sur la tête du lot 93 : lancées après cette poussée, résultat à venir ici.
- G1, la file de nuit, R1 et R2 ont été poussés sans attendre une nouvelle suite entière : la règle du dépôt fait passer la CI d'abord.
