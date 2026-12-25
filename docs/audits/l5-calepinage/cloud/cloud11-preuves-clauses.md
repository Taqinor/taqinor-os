# Preuves clause par clause — huit tâches ACAL

> Note de l'orchestrateur cloud 11, après cette relecture : les accords d'ACAL2164 relevés plus bas (`chiffresVariante.ts`, `zones.ts`, `layoutEditor.ts`) sont corrigés par e8db866e3b, test `apps/web/src/scripts/roofPro11/motifPanVide.test.ts::la ligne de chiffres dit « 1 panneau », estimée ou posée, et « 2 panneaux »` (rouge avant, vert après). Les phrases de `zones.ts` et `layoutEditor.ts` écrites dans la page n'ont pas de test propre : seuls leurs deux mots d'accord (`motPanneaux`, `motPoses`) sont testés.

Branche `lot69/cloud11-fin-de-liste`, tête b892ebece6, comparée à `origin/main` f0d34ca399. Lecture seule.

**Comment lire ce fichier**
- Je n'ai lancé aucun test (ni vitest ni Django) : chaque « PROUVÉE » veut dire « le test existe et j'ai lu ses assertions ». Qu'il soit vert vient du contrôle complet, dont je n'ai pas vu le résultat.
- Deux petites sondes hors dépôt ont été exécutées : la phrase de la carte de comparaison (ACAL2164) et `hectares_irrigables` (ACAL2158).
- « Fini quand » et « Preuve en direct » sont deux exigences de la ligne. La preuve en direct n'est faite pour aucune des huit : aucune n'est donc COCHABLE aujourd'hui. Le verdict dit si l'écran est le seul manque.

Chemins courts : `CAL/` = `backend/django_core/apps/calepinage/tests/` ; `VEN/` = `backend/django_core/apps/ventes/tests/` ; `CORE/` = `backend/django_core/core/tests/` ; `FC/` = `frontend/src/features/calepinage/` ; `RP/` = `apps/web/src/scripts/roofPro11/`.

| Tâche | Verdict | Seul l'écran manque ? |
|---|---|---|
| ACAL1917 | PARTIELLE | oui |
| ACAL2146 | PARTIELLE | oui |
| ACAL2158 | PARTIELLE | oui |
| ACAL2167 | PARTIELLE | oui |
| ACAL2164 | PARTIELLE | **non : défaut de code (accords)** |
| ACAL1641 | PARTIELLE | oui |
| ACAL2159 | PARTIELLE | oui |
| ACAL2178 | PARTIELLE | **non : portée à trancher** |

## ACAL1917 — PARTIELLE (écran seulement)

| Clause | Verdict | Preuve |
|---|---|---|
| À l'ouverture, les deux cartes disent panneaux, kWc et % | PROUVÉE | `FC/atelier/coque/etapes/EtapePanneaux.test.jsx::deux cartes chiffrées à l’ouverture et au rechargement, la pose courante étant la carte facture ou non` (27 panneaux, 15,66 kWc, 63 % ; 40, 23,20, 80 %) |
| Après un rechargement, les mêmes chiffres | PROUVÉE au niveau du composant | même test ; `FC/atelier/coque/etapes/EtapeSchema.test.jsx::à l’ouverture puis au rechargement, chaque carte dit panneaux · kWc · part servie ; en vol, aucun pourcentage` |
| Choisir « Le plus », enregistrer, recharger : trois chiffres à chaque étape | PREUVE EN DIRECT REQUISE | le « rechargement » des tests est un remontage avec une API simulée ; aucun vrai enregistrement n'est joué |

- Limite voulue : si le serveur ne sert aucune part, la carte dit pourquoi au lieu du % (`ACAL1917 — sans simulation à jour (%s), les deux cartes disent pourquoi la part manque`).
- À faire : les captures PA2.3 ; la ligne les fait porter par ACAL2163, encore ouverte. ACAL1914 (`@after`) est cochée.

## ACAL2146 — PARTIELLE (écran seulement)

| Clause | Verdict | Preuve |
|---|---|---|
| Le devis envoyé reste intact | PROUVÉE | `CAL/test_acal_resync_annonce.py::test_acal1320_apercu_dit_ce_qui_change_et_n_ecrit_rien` (sans simulation du module ventes : total et statut de la version 1 inchangés) ; `CAL/test_api_sync_devis.py::SyncDevisEnvoyeCreeUneVersionTest::test_envoye_v1_inchangee_v2_brouillon_porte_la_mise_a_jour_et_le_calepinage_la_suit` |
| La version 2 est créée en brouillon | PROUVÉE | les deux mêmes tests |
| Elle est annoncée avant le geste | PROUVÉE | `…::test_envoye_sans_apercu_confirme_annonce_la_version_et_n_ecrit_rien` ; `FC/BoutonDevis.test.jsx::lot 69 — devis envoyé : la carte dit la version 2 avant le geste, puis nomme la version 2 et l’ouvre` |
| Le total annoncé est celui de la version créée | PROUVÉE | `CAL/test_api_generer_devis.py::test_devis_envoye_le_total_montre_est_le_total_ecrit_dans_la_version_suivante` ; le correctif a23a8e4764 est bien dans la branche (le rapport cloud 11 le dit encore « en vol ») |
| Elle est nommée puis ouverte | PROUVÉE, sous forme de lien | même test `BoutonDevis` : lien « Ouvrir la version 2 (référence) » vers le devis ; ce n'est pas une ouverture automatique |
| La variante suit ; un devis signé reste refusé | PROUVÉE | `…::test_envoye_porte_par_une_variante_cree_la_version_2_et_la_variante_la_suit`, `…::test_envoye_signe_refuse_rien_n_est_ecrit` |
| L'assistant donne la même réponse | PROUVÉE (en partie simulée), écran requis | `CAL/test_api_liste.py::test_lot69_devis_envoye_publier_rend_la_version_2`, `::test_lot69_devis_envoye_l_apercu_annonce_la_version_2`, `ActionsDeclareesTest::test_acal2146_la_confirmation_de_publication_dit_la_version_2` |

- Contrat partagé tenu à moitié : le backend compare seulement les CLÉS de `version_creee`, et le test `BoutonDevis` écrit cette réponse à la main. `frontend/src/features/ventes/BlocCalepinageDevis.test.jsx` lit, lui, l'échantillon.
- À faire : jouer annonce, création et ouverture sur un devis envoyé, puis la même demande à l'assistant.

## ACAL2158 — PARTIELLE (écran seulement)

| Clause | Verdict | Preuve |
|---|---|---|
| Virgule française dans les phrases | PROUVÉE sur les phrases testées | `CORE/test_agr116_conception.py::Plafonds::test_forage_20_pour_un_besoin_de_32`, `::Alertes::test_pompe_actuelle_6cv_80m_80m3h_incoherente` (aucun « chiffre.point.chiffre »), `::PompesParVariateur::test_six_pompes_ensemble_depassent` ; `CAL/test_agr125_parite_devis.py::test_acal821_plusieurs_pompes_sur_le_variateur_retenu` ; `FC/pompage/PompagePanel.test.jsx::ACAL2158 — la puissance de la pompe retenue s’écrit avec la virgule française, jamais « 1.1 kW »` |
| L'hypothèse de chaque colonne est dite | PROUVÉE | `FC/pompage/PompagePanel.test.jsx::lot 69 — sous la table, une phrase dit l’hypothèse de chaque colonne : heures de pompage servies contre heures de soleil` |
| Le point au-dessus du débit souhaité est expliqué | PROUVÉE | `CAL/test_calx297_rapport_etude.py::test_lot69_point_au_dessus_du_souhaite_et_couverture_au_dessus_de_cent_dits_en_une_phrase` |

- Sans test de la virgule : le message `plafond_abh` et la phrase « pourquoi pas la pompe du devis » (le code passe bien par `_fr`).
- Reste mineur, hors conception, table et rapport : `backend/django_core/core/pompage/tailles.py::hectares_irrigables` rend « (52.3 m³/ha/j) » avec un point (sonde exécutée). Ce texte `base` part dans l'aperçu d'étude des ventes ; je n'ai trouvé aucun écran ni PDF qui l'affiche.
- À faire : ouvrir l'étude de pompage et le rapport.

## ACAL2167 — PARTIELLE (écran seulement)

| Clause | Verdict | Preuve |
|---|---|---|
| « Voir » un pan automatique le laisse automatique | PROUVÉE | `RP/obstaclesUi.test.ts::ACAL2167 — pan automatique : aucun nombre dans le document, sélectionner puis quitter le laisse identique octet pour octet` ; `RP/panStats.test.ts::un besoin automatique intact reste automatique` ; `RP/allerRetourDocument.test.ts::%s : « Voir » un autre pan puis revenir laisse la note du pan inchangée` |
| Un nombre choisi à la main reste à la main | PROUVÉE | `RP/obstaclesUi.test.ts::ACAL2167 — un nombre choisi à la main reste écrit et relu tel quel` ; `RP/panStats.test.ts::un besoin fixé à la main reste à la main : regarder le pan ne le rend pas automatique` |

- Texte de la ligne à corriger : `besoinDuPanVu.test.ts` n'existe pas (tests dans les deux fichiers ci-dessus), et D-ACAL-318 est répondue (`ne_rien_stocker`, 22/12/2026, `docs/audits/decisions.yml`).
- À faire : « Voir » un pan automatique, puis un pan réglé à la main.

## ACAL2164 — PARTIELLE (défaut de code restant, puis écran)

| Clause | Verdict | Preuve ou manque |
|---|---|---|
| La date de la carte se lit entière | PROUVÉE en règles CSS | `FC/CalepinageList.test.jsx::L62A-G3-01 — pied sur une ligne : la date cède, signal et initiales restent à droite ; rangées de même hauteur` (assertions à jour, titre périmé) |
| Le champ Largeur n'a qu'un anneau | PROUVÉE en règles CSS | `FC/releve/ReleveVisite.test.jsx::ACAL2164 — le champ Largeur focalisé n’a ni contour ni ombre propres (l’anneau est celui de sa boîte)` |
| « Terminer le tracé » ne recouvre plus le zoom | PROUVÉE au bureau ; PREUVE EN DIRECT REQUISE au téléphone | `FC/atelier/coque/BandeauxCoque.test.jsx`, bloc `ACAL2164 — « Terminer le tracé » ne recouvre pas la pile de zoom` ; la règle des petits écrans n'est pas couverte |
| La colonne Règle appliquée est visible | PROUVÉE en règles CSS | `FC/atelier/Fixation.test.jsx::chaque ligne s’empile : ni largeur minimale, ni défilement caché, ni cellule tronquée` |
| Les accords sont au singulier | **NON PROUVÉE** | Couverts : `constructeur.test.js::Lot 69 — accorderNote…`, `RP/affichageErp.kwcSimulation.test.ts::accord au singulier à la source`, `RP/motifPanVide.test.ts` (deux blocs ACAL2164). Restent faux, voir dessous |
| Les kWc suivent la règle de l'ERP | PROUVÉE | `RP/matrix.test.ts::une pose à 0,72 kWc par panneau : « 3,6 » et « 2,16 », jamais l’arrondi à une décimale` ; `FC/PanneauAllees.portee.test.jsx::Lot 69 — la marge en kWc se dit comme partout…` |

Accords encore faux avec un seul panneau :
- `RP/chiffresVariante.ts::texteChiffresVariante` (l. 134 à 138), la carte du comparatif, écran nommé par la tâche. Sonde exécutée avec un panneau : « Estimation : 1 panneaux · … » et « 1 panneaux · … · production : voir le Total ».
- `RP/zones.ts` l. 621, 686 et 703 : « 1 panneaux » dans le total, la ligne du pan et le bâtiment (lu).
- `RP/layoutEditor.ts` l. 806, 824, 1877, 1899-1900 et 2632-2633 : « Panneau retiré — 1 posés. » (lu).

À faire : corriger ces phrases avec un test à un panneau, puis voir chaque écran en deux largeurs, clair et sombre.

## ACAL1641 — PARTIELLE (écran seulement)

| Clause | Verdict | Preuve |
|---|---|---|
| Affectation servie : survoler un module raccordé dit sa chaîne | PROUVÉE | `RP/cablageHooks2.test.ts::ACAL1641 — entrée réelle : setAffectationChaines puis mousemove sur la carte ⇒ « · chaîne 1 », « · non raccordé », rien hors module` (vrai mouvement de souris) ; `FC/atelier/useAtelierBoot.test.js::ACAL1641 — la table d’affectation arrivée après l’hydratation est poussée à l’outil` |
| Survol joué en « Déplacer les panneaux » | PROUVÉE | `RP/cablageHooks2.test.ts::ACAL1641 — survol joué en « Déplacer les panneaux »…` |
| Un module hors chaîne dit « non raccordé » | PROUVÉE en test ; PREUVE EN DIRECT REQUISE | même test d'entrée réelle ; la ligne exige de le lire à l'écran, ce qu'aucun rejeu n'a montré |

- Écart de forme : l'écran dit « Chaîne 1 · … » et « Non raccordé · … » en tête de bulle, pas « · chaîne 1 ».
- À faire : lire les bulles aux deux passages, avec un module « Non raccordé ». ACAL1620 (`@after`) est cochée.

## ACAL2159 — PARTIELLE (écran seulement)

| Clause | Verdict | Preuve |
|---|---|---|
| Zone plate vide et modules sur des surfaces de pose : aucun angle supposé | PROUVÉE | `VEN/test_acal_orientation_pose.py::test_zone_plate_vide_et_modules_au_sol_rien_n_est_suppose` (un toit plat avec modules reste à 20° et le dit) |
| L'angle saisi du champ au sol n'est pas dit « supposé » | PROUVÉE | `::test_acal2159_champ_au_sol_l_inclinaison_saisie_n_est_pas_supposee`, `::test_acal2159_champ_au_sol_simule_l_angle_saisi_sert_avec_la_pose_reelle` |

- Limites : sans angle saisi, ou si PVGIS ne répond pas, 20° restent supposés et dits. Les tests simulent la base et PVGIS ; aucun ne produit un devis complet.
- À faire : un devis réel de champ au sol, lire ses hypothèses.

## ACAL2178 — PARTIELLE (portée à trancher, puis écran)

| Clause | Verdict | Preuve ou manque |
|---|---|---|
| L'écran dit quel onduleur est jugé tant que rien n'est choisi | PROUVÉE | `CAL/test_api_equipements.py::ComparerAuDevisTest::test_le_verdict_dit_l_ecart_sans_masquer_un_bloquant` (nomme l'onduleur du calepinage) ; `FC/AtelierPanneaux.test.jsx::un choix par article : bouton inactif tant qu’un article n’a pas son côté ; les côtés mêlés partent avec le jeton lu` (la carte montre les deux onduleurs et la phrase « Le contrôle électrique juge ceux du calepinage tant que vous n’avez pas choisi ») |
| Choix « garder le devis » : l'atelier juge l'onduleur du devis | PROUVÉE en deux morceaux | `CAL/test_api_equipements.py::EcartsAvecLeDevisTest::test_garder_le_devis_ramene_l_onduleur_du_devis` (désignation écrite) et `CAL/test_acal_materiel_electrique.py::test_saisie_contraire_servie_et_ecart_nomme` (la désignation sert au calcul). Aucun test ne relit le verdict après le choix |
| Onduleur, batterie : rien ne gagne en silence, le choix décide du devis | PROUVÉE | `CAL/test_acal_resync_annonce.py::test_a_onduleur_change_a_la_main_la_mise_a_jour_demande_lequel_garder`, `::test_a_choix_garder_le_calepinage_pose_son_onduleur`, `::test_a_choix_garder_le_devis_garde_son_onduleur_sans_plus_d_ecart`, `::test_choix_par_article_onduleur_du_devis_batterie_du_calepinage` et son inverse |
| Pompe (D-ACAL-322) : les deux montrées, on demande laquelle garder | PROUVÉE | `CAL/test_agr125_parite_devis.py::test_dacal322_garder_la_pompe_du_devis_dimensionne_avec_elle`, `::test_dacal322_le_choix_est_range_et_recharge` ; `FC/pompage/PompagePanel.test.jsx::D-ACAL-322 — deux pompes différentes : l’écran les montre et demande laquelle garder` |
| « Un seul devis reste, celui choisi », pour la pompe | **NON PROUVÉE** | « Garder la pompe du calcul » ne change pas le devis : l'écran dit de le modifier à la main (`FC/pompage/ChoixPompe.jsx`) |
| « Tout élément du devis » | **NON PROUVÉE** | la structure est exclue par `services/arbitrage_devis.py` (docstring, `LIBELLES` : onduleur, panneaux, batterie) |

- Le « fini quand » strict ne parle que de l'onduleur ; les deux manques viennent de la décision D-ACAL-321 citée en tête de ligne. À trancher : les construire, ou les noter hors périmètre.
- Panneaux : le choix « devis » est grisé, le dessin fait foi (voulu par le test).
- 287bdededa est annulé par la tête b892ebece6 : le défaut « Resynchroniser sans issue » qu'il visait n'est plus corrigé par ce commit.
- La ligne n'a pas de preuve en direct écrite (« à écrire après la décision »).
