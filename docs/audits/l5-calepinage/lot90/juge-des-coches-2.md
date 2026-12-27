# Lot 90, juge des coches, second passage (27/12/2026)

Tête jugée : `5b1c637200` (branche `dev-lot90`). Lecture seule : aucun plan coché, aucun produit modifié.

**Ce que « preuve » veut dire ici.** J'ai lu chaque test cité et vérifié que ses assertions portent la clause ; je n'en ai rejoué aucun.
Leur vert vient de la CI de la PR 1770 sur cette tête : les quatre lots `frontend-vitest` et `web-build-test` sont verts ; côté serveur,
les lots 0, 1, 2, 4 et 5 sont verts, **les lots 3, 6 et 7 tournaient encore** à la dernière lecture. **Ne cocher qu'une fois ces trois lots verts.**

**« Réserve »** : la « Preuve en direct » écrite dans la tâche n'a pas été jouée, alors que chaque clause du « fini quand » est prouvée.
C'est la convention du premier passage (ACAL589, 1216, 813, 792).

Chemins : `V/` = `backend/django_core/apps/ventes/tests/`, `C/` = `backend/django_core/apps/calepinage/tests/`,
`F/` = `frontend/src/features/calepinage/`, `P/` = `docs/audits/l5-calepinage/lot90/preuves/`,
`R26/` = `C:/dev/taqinor-pile-revue/preuves-2612/lot88/` (**hors de git** : à ranger dans le dépôt avant toute coche qui les cite).
Plans : CALEPINAGE, DEVIS, MOTEUR, TRANSVERSE, STOCK = `docs/plans/PLAN_AUDIT_<nom>.md`.

## 1. COCHABLES MAINTENANT (9)

| Tâche | Plan et ligne | Clause | Preuve citée |
|---|---|---|---|
| ACAL999 | DEVIS:915 | Brouillon est-ouest de niveau 15 : même base aux entrées et à la page publique | `V/test_acal_ombrage_etude_devis.py::test_acal999_niveau_15_meme_base_aux_entrees_et_a_la_page` (292 ; la branche qui ne vérifiait rien est retirée, la base est exigée non nulle). Les douze mois, NON TENUS le 26/12 : `V/test_dimensionnement_exemples.py::test_lot90_a56_avec_facture_l_annee_et_les_douze_mois_sont_les_memes_partout_au_kwh` (1337) |
| ACAL999 | | Devis envoyé : relit la base rangée après re-simulation | même fichier, `::test_acal999_envoye_puis_resimule_relit_la_base_rangee` (319) ; vu aussi sur l'ERP d'essai, `R26/ACAL999.md` clause 2 TENUE |
| ACAL999 | | Niveau ≤ 14 : tout au bit | `::test_acal999_niveau_14_rien_ne_change` (337). Réserve : le rejeu T1-S1-005 n'est pas joué |
| ACAL973 | MOTEUR:408 | Sans facture, niveau 15 : 98 576 au lieu de 111 420 | `V/test_dimensionnement_exemples.py::test_acal973_pdf_sans_bloc_niveau_15_et_niveau_14` (1222) et `::test_acal973_build_quote_data_niveau_15_imprime_la_pose_et_nomme_le_calepinage` (1295, chemin servi) |
| ACAL973 | | L'annexe dit « calepinage enregistré » | `::test_acal973_annexe_nomme_le_calepinage_enregistre` (1255) ; ERP d'essai, `R26/ACAL973.md` clause 2 TENUE (devis avec facture) |
| ACAL973 | | Niveau ≤ 14 : au bit | `::test_acal973_pdf_sans_bloc_niveau_15_et_niveau_14` (111 420 gardé) |
| ACAL973 | | Envoyé puis re-simulé : inchangé | `::test_acal973_envoye_puis_calepinage_resimule_toujours_98576_sur_le_chemin_servi`. Réserve : le cas sans facture n'est pas joué à l'écran (PVGIS) |
| ACAL2026 | CALEPINAGE:1946 | Toit supposé : pente du lead ou 20°, plein sud, kWc donné, sans ombre proche | `C/test_plan_par_defaut.py::test_lot90_acal2026_le_geste_en_ligne_de_commande` (144 : pente absente donne 20, lead à 18 donne 18) et `::test_lot90_le_toit_suppose_n_a_aucune_ombre_proche` (71) |
| ACAL2026 | | Quatre pertes de D-ACAL-82 | `::test_lot90_les_quatre_pertes_de_depart_pesent_leur_valeur_sur_le_plan` (91) |
| ACAL2026 | | Même cascade que la pose, rien écrit | `::test_production_par_la_cascade_de_la_pose_et_rien_d_ecrit` (43) ; le geste (144) dit « CREES 0 ». Réserve : geste non joué sur l'ERP d'essai |
| ACAL2178 | CALEPINAGE:2175 | Décision prise | D-ACAL-321 (fondateur, 22/12/2026) : montrer l'écart et demander lequel garder |
| ACAL2178 | | L'atelier juge l'onduleur du devis lié et le nomme à l'écran, ou dit lequel est jugé | Écran : `R26/ACAL2178.md` clauses 1 à 4 TENUES ; `P/L90E-B46.md` (choix gardé, la question ne revient pas, deux passes) ; `P/L90G-9.md` (devis 1073 et 1093 mis à jour). Pompe et variateur, NON TENUS le 26/12, corrigés et revus : `P/L90C-B3.md` PROUVÉE. Tests : `C/test_api_equipements.py::test_garder_le_devis_ramene_l_onduleur_du_devis` (451), `::test_lot90_pompage_compare_pompe_et_variateur_jamais_un_onduleur` (405). Réserve : l'effet du choix sur un devis de pompage n'est pas joué |
| ACAL2166 | CALEPINAGE:2160 | La photo hors ligne montre sa vignette | Écran 390 × 844, réseau coupé : `R26/ACAL2166.md` clause 1 TENUE ; `F/releve/ReleveVisite.test.jsx` (1259) |
| ACAL2166 | | La vue client dit où sont les montants sans kWh | `R26/ACAL2166.md` clause 2 TENUE ; `F/client/VueClient.test.jsx` (1406) |
| ACAL2166 | | Le titre long tient sur deux lignes | `R26/ACAL2166.md` clause 3 TENUE à 1100 px ; `F/atelier/coque/BarreProjet.test.jsx` (867) |
| ACAL2166 | | La consigne du tracé ne bouge plus | `P/ACAL2166.md` (bureau, deux passes) ; `P/L90H-5.md` (Expert, 390 × 844) ; `P/L90E-B43.md` (Guidé), TENUES |
| ACAL2150 | CALEPINAGE:2144 | Un écart arrondi à zéro n'imprime aucune mention | `C/test_acal_ecart_devis.py::test_lot69_un_ecart_arrondi_a_zero_ne_porte_aucune_mention` (612), `::test_acal2150_le_rapport_n_imprime_aucune_ligne_d_ecart_a_zero` (621), `::test_acal2150_la_carte_de_l_assistant_ne_recoit_aucun_ecart_a_zero` (124) ; écran et rapport : `R26/ACAL2150.md` clauses 1 et 2 TENUES. Réserve : carte du Copilote jamais affichée (assistant absent de la pile) |
| ACAL1201 | DEVIS:923 | Le m³/jour d'un brouillon de niveau 15 suit le plan servi | `V/test_agr123_rafraichir_pompage.py::test_niveau_15_m3_jour_de_la_pose_besoin_inchange` (443) |
| ACAL1201 | | Un devis envoyé garde le sien après re-simulation | `::test_envoye_garde_son_m3_jour_apres_re_simulation` (481) |
| ACAL1201 | | Niveau ≤ 14 : dérivées et empreinte à l'octet | `::test_niveau_14_derivees_et_empreinte_identiques` (497). Réserve : `R26/ACAL1201.md` NON PROUVÉE à l'écran (PVGIS), PDF non relu |
| ACAL2044 | CALEPINAGE:1975 | Vingt simulations de plans différents, un processus, sous un plafond mesuré et écrit | `C/test_acal_empreinte_simulation.py::test_vingt_simulations_la_memoire_ne_grossit_pas_au_dela_du_plafond` (596 ; plafond 300 Mo écrit, +170 Mo mesurés). **Réserve forte** : test marqué `slow`, donc **pas joué par la CI de la PR** ; vert déclaré par la session cloud A seulement, à rejouer une fois. Conteneur de 1 500 Mo non joué |
| ACAL2060 | TRANSVERSE:989 | Le retrait lit un instant posé une fois par le déploiement | `V/test_regles_calcul_nouveaux_rendus.py::InstantRetraitCoupuresTests` (1995 ; la première pose gagne, seul un processus serveur la pose) |
| ACAL2060 | | Aucune date de retrait écrite pour les coupures 4 et 7 | `ventes/domain/regles_calcul.py` (592, 607) : les deux lisent `instant_retrait_coupures_schema`, pas la constante du 6 décembre ; `V/test_regles_calcul_rendu_origine.py::test_retrait_du_schema_a_l_instant_reel_du_deploiement` (681) |
| ACAL2060 | | Question de `RETRAIT_COUPURES_LE` posée avec sa cause | Répondue : D-ACAL-389 (fondateur, 27/12). Réserve : cette décision demande de recompter les signatures sur la vraie base ; captures des annexes non faites |

## 2. COCHABLES APRÈS RÉÉCRITURE DU TEXTE (15)

### 2a. Cochables dès que le texte est réécrit (9)

| Tâche | Plan et ligne | Ancienne clause | Décision | Nouveau « fini quand » | Preuve de chaque clause réécrite |
|---|---|---|---|---|---|
| ACAL2019 | CALEPINAGE:1936 | « aucun appel direct de la simulation ne subsiste hors du moteur » (faux à la lettre : niveau 14, balayages, sans lead) | D-ACAL-97 et 279 (fondateur) ; 364 (orchestrateur, à confirmer) pour les variantes | « fini quand, au niveau de règles 15 et pour un calepinage rattaché à un lead, le bouton de simulation, la simulation d'une variante et l'enregistrement d'une pose changée mettent en file la tâche du moteur unique et jamais `tasks.simuler_calepinage`. » | Bouton : `C/test_calx5_simulation.py::test_niveau_15_le_bouton_relance_le_moteur_force` (1828). Enregistrement : `::test_niveau_15_enregistrer_une_pose_passe_par_la_file_du_moteur` (1724). Variante : `C/test_acal_simuler_variante.py::test_la_variante_passe_par_le_moteur_sans_toucher_la_pose`. Même résultat par les deux chemins : `C/test_moteur_async.py` (853). Réserve : preuve en direct due |
| ACAL853 | CALEPINAGE:1006 | « la spec rejoue le tracé de T1-S1-005 » (coordonnées jamais archivées : injouable) | Aucune décision : constat de fait, à accepter par l'orchestrateur | « fini quand un test rejoue un tracé qui redonne les 182 modules de T1-S1-005 et lit le même nombre sur les cartes « Recommandation » et « Total », puis la somme des zones avec deux pans. » | `apps/web/tests/estimatorRuntimePro10Pro11.test.ts` (2165) : `^182`, Total = carte, deux zones à 1 kWh près |
| ACAL457 | CALEPINAGE:895 | publier P99 | D-ACAL-34 = non | « fini quand `quantiles` publie P50, P75, P90 et P95 et jamais `p99_kwh` (D-ACAL-34). » | `C/test_calx186_p95.py::test_les_quatre_quantiles_sont_publies` (66) et `::test_p99_n_est_pas_publie` (71) |
| ACAL1242 | DEVIS:975 | jeton interne réservé à une session | D-APUB-6 = garder | « fini quand le jeton interne d'un brouillon répond 200 sans session et n'écrit aucune trace de lecture (D-APUB-6). » | `V/test_l_intprev_apercu_interne.py::test_lot90_acal1242_le_jeton_interne_d_un_brouillon_repond_sans_session_ni_trace` (212) |
| ACAL1255 | STOCK:637 | masquer la politique au Technicien | D-ALEC-6 = laisser | « fini quand un Technicien ne reçoit ni `prix_achat` ni marge, `politique_facturation_achat` restant servie (D-ALEC-6). » | `backend/django_core/apps/stock/test_zpur1_politique_facturation_achat.py::test_lot90_acal1255_un_technicien_lit_la_politique_jamais_le_prix_d_achat_ni_la_marge` (136) |
| ACAL1316 | CALEPINAGE:1480 | enregistrer l'état « pente inconnue » | D-ACAL-67 = garder_depart | « fini quand « Je ne la connais pas » n'écrit rien et laisse la valeur de départ marquée « À confirmer » (D-ACAL-67). » | `F/atelier/coque/etapes/EtapeToit.test.jsx` (381 : aucun appel d'écriture, « À confirmer » présent ; 391 : retour offert) |
| ACAL1350 | CALEPINAGE:1523 | réponse du fondateur sur trois listes, corrections appliquées | D-ACAL-79 = valides (15/12) | « fini quand le fondateur a répondu pour chacune des trois listes (D-ACAL-79 : valides le 15/12/2026, aucune correction demandée). » | `docs/audits/decisions.yml:5505`. **Le premier passage proposait « mots inchangés » : c'est faux.** Les trois fichiers ont changé entre le 18 et le 24/12 ; ces mots-là n'ont pas été relus par le fondateur, à lui dire |
| ACAL1756 | CALEPINAGE:1904 | proposer ONEE/SRM et loi 82-21 | D-ACAL-87 = generique | « fini quand la liste ne propose aucun intitulé marocain officiel inventé et que « Autre dossier… » permet de nommer le dossier (D-ACAL-87). » | `C/test_cal193_pack_france.py::test_les_trois_genres_sont_declares` (89) ; `F/reglages/ReglagesGabarits.test.jsx` (185, et le test juste avant : la liste est exactement celle du serveur) |
| ACAL1923 | CALEPINAGE:1842 | enregistrer une pente de 0 | D-ACAL-145 (lecture seulement), 149, 168 | « fini quand, pour un toit plat, la planche et le moteur lisent une pente de 0 et l'annexe du devis n'imprime plus 22°, sans réécrire `pitchDeg`, un devis fermé avant la correction gardant sa planche à l'octet. » | `C/test_cal171_planche.py::PenteDuToitPlatTest` (102 : zéro, tables prioritaires, devis fermé à l'octet) ; `C/test_traduction_layout.py::test_un_toit_plat_au_curseur_garde_ses_rangees` (378) ; `V/test_acal_orientation_pose.py::ToitPlatAuCurseurTest` (162). Le texte du premier passage (« les ventes lisent 0 ») était inexact : côté ventes l'inclinaison est omise et la production prend 20° |

### 2b. Réécriture proposée, mais il manque encore quelque chose (6)

| Tâche | Plan et ligne | Ancienne clause et décision | Nouveau « fini quand » | Prouvé | Manque |
|---|---|---|---|---|---|
| ACAL2025 | CALEPINAGE:1945 | « jamais comme source » ; D-ACAL-362 inscrit une exception | texte actuel, plus : « …, seule exception : `devis_apercu.onduleur_du_calepinage_lie` donne l'onduleur du devis lié quand la conception n'en désigne aucun (D-ACAL-362) » | Tout : `C/test_acal_design_context_devis.py::LignesDuDevisPlusSourceTest` (442, 467, 495) | La confirmation du fondateur : D-ACAL-362 et 235 sont prises par l'orchestrateur |
| ACAL2024 | CALEPINAGE:1944 | « aucun appel de `bilan_autoconsommation` » ; contredit par D-ACAL-324 | « fini quand, pour un calepinage de lead, les taux servis viennent de la conception rangée, sauf résidentiel sans batterie dont la simulation horaire est à jour (D-ACAL-324) ; que le verdict de batterie n'appelle pas `bilan_autoconsommation` ; et que la recherche du plus petit nombre de panneaux lit la série de la simulation rangée. » | `C/test_conso_couv_auto.py::CalepinageDeLeadTest` (450) et `::test_acal835_balayer_objectif_lit_la_simulation_stockee` (330) ; `C/test_calx188_batterie.py::test_acal793_faits_de_deux_jours_connus` (386, aucun appel) | Le libellé de D-ACAL-324 est « à confirmer par le fondateur » |
| ACAL700 | CALEPINAGE:970 | « pertes ne sont pas encore comptées » ; l'écran dit « 3 pertes manquantes » (choix L62A-G2-05, pas une décision du registre) | « fini quand l'exemple « borne haute » rend le héros « au plus », la phrase « C'est un plafond : <n> pertes manquantes. Le chiffre réel sera plus bas. », les étapes comptées, la liste « Pour un résultat complet », « Démarrage rapide » et « Ce qui est déjà sûr », et que le résultat complet ne rend aucun de ces blocs. » | `F/production/PanneauProduction.test.jsx` (1297-1516) ; `C:/dev/taqinor-pile-revue/preuves-2612/lot87/ACAL700.md` clauses 1 et 3 à 9 TENUES | L'accord du fondateur pour s'écarter du mot de la maquette. Sans lui, l'exigence « l'écran de la maquette » demande un verdict FIDÈLE, absent |
| ACAL1219 | MOTEUR:428 | le PDF dit le recalage ; D-AMOT-12 = écran seulement | « fini quand le recalage de la facture est dit à l'écran du générateur et que le PDF n'en imprime rien (D-AMOT-12). » | PDF : `V/test_dimensionnement_exemples.py::test_lot90_acal1219_le_pdf_ne_dit_rien_d_une_facture_recalee` (1379). La phrase : `frontend/src/features/ventes/etudeHorairePreview.test.mjs` (368) | L'écran : aucun test ne monte la carte (`ApercuSimulation.jsx:123`), aucune fiche. Un rejeu suffit : facture d'hiver 900 MAD au générateur, sans PVGIS |
| ACAL1675 | CALEPINAGE:1761 | code de refus d'une plage ; D-ACAL-360 = 409 | « fini quand `POST raccordement` avec les plages 16-18 et 17-19, puis avec 18-16, répond 409 avec l'erreur sous `plages_plafond_injection[<rang>]`, en français, sans rien écrire, et qu'une plage valide est acceptée. » | Le service seul : `C/test_calx190_autoconsommation.py::test_le_refus_d_une_plage_publie_son_champ_et_son_rang` (366) | Aucun test ne joue le POST avec ces plages ; D-ACAL-360 à confirmer par le fondateur |
| ACAL440 (déjà cochée) | CALEPINAGE:800 | 200 ms ; D-ACAL-388 = réécrire | « fini quand, sur un champ de 500 modules et un vrai rendu WebGL, aucune requête serveur ne part pendant le glissé d'un panneau, et que la médiane de cinq pires interactions ne dépasse pas de plus de 30 % celle du même geste à 12 modules, mesurée en alternance sur la même machine, les dix mesures étant consignées. » | Une mesure du rapport cloud A (A51) : 208 ms contre 176, soit 18 %, 0 requête à 500 modules | La spec `calepinage-perf.spec.js` ne porte ni le témoin à 12 modules ni le compteur de requêtes. **La coche actuelle ne tient que si ce texte est accepté** |

## 3. PAS COCHABLES (18)

| Tâche | Manque exact | Qui peut le lever |
|---|---|---|
| ACAL1917 (CALEPINAGE:1836) | À l'ouverture et après rechargement : TENU. Mais après un enregistrement, le % est remplacé par « en attente de la simulation » ; son retour n'est pas joué | PVGIS, ou le fondateur s'il admet cette attente |
| ACAL2173 (CALEPINAGE:2167) | Page de 50 lignes : 1,7 à 27,9 s le 26/12 (NON TENUE) ; depuis, mesurée seulement sur la machine du cloud (0,16 à 0,48 s). « Aucun calcul mis en file » est prouvé par test | Rejeu : pages de 50 sur la pile de revue au repos |
| ACAL2052 (CALEPINAGE:1984) | Aucun enregistrement d'acceptation ni capture 1440 × 900 ; la mauvaise raison affichée le 26/12 est corrigée mais pas revue | Rejeu à l'écran, puis enregistrement |
| ACAL2035 (CALEPINAGE:1971) | Aucun enregistrement d'acceptation : PDF généré et lu, productions égales, clic « Réviser le devis » | Rejeu à l'écran |
| ACAL927 (DEVIS:911) | Prix du kit fixé (720 DH HT), mais aucun devis généré depuis. Il faut : un devis neuf de 48 modules affleurants, sans « Socles » ni structure acier, avec la ligne du kit à 720 ; page du PDF relue ; un devis déjà envoyé inchangé ; deux passes | Rejeu à l'écran, sans PVGIS |
| ACAL1253 (CALEPINAGE:1422) | Même onduleur : TENU à l'écran. Même P50 : prouvé par test sur météo rejouée (`C/test_acal_regle_de_copie.py:1567`), jamais sur le calepinage 9 nommé par la tâche | PVGIS |
| ACAL1606 (CALEPINAGE:1582) | Perte envoyée à PVGIS : prouvée (`C/test_calx195_validation.py:442, 593`). La tuile du calepinage 1898 n'est pas relue ; aucune décision ne retire cette clause | PVGIS, ou le fondateur s'il retire la clause « 1898 » |
| ACAL1312 (CALEPINAGE:1470) | Verdict PROCHE à 1180 × 820, pas FIDÈLE | Rejeu par un relecteur neuf |
| ACAL1302 (CALEPINAGE:1461) | Verdict PROCHE ; tuiles à valeurs non jouables | Rejeu, puis PVGIS |
| ACAL1314 (CALEPINAGE:1472) | Verdict PROCHE | Rejeu par un relecteur neuf |
| ACAL1834 (CALEPINAGE:1824) | PROCHE (`L90G-11`) ; B74 a corrigé trois écarts depuis, non rejugés | Rejeu par un relecteur neuf |
| ACAL1835 (CALEPINAGE:1825) | PROCHE (`L90H-7`) ; ni planche à trois colonnes, ni liste chiffrée des écarts restants | Rejeu par un relecteur neuf |
| ACAL890 (CALEPINAGE:1336) | D-ACAL-379 veut une limite mesurée : `frontend/e2e/calepinage-perf.limite.json` garde 2 000 avec une seule mesure de référence, à 500 modules ; 2 000, 5 000 et 10 000 n'y sont qu'à titre indicatif, sans carte graphique | Lot 91 : lancer le travail de mesure et lire la limite de son résultat |
| ACAL1347 (CALEPINAGE:1513) | Mesures contradictoires autour de 200 ms (224 à 240 au cloud A, 168 à 184 au cloud B). D-ACAL-388 ne vise qu'ACAL440 | Fondateur (étendre la décision) ou nouvelle mesure |
| ACAL1426, ACAL384 (CALEPINAGE:1650, 678) | Aucune image de référence dans `frontend/e2e` | Orchestrateur : lancer le travail des images, puis comparer |
| ACAL865 (TRANSVERSE:916) | Clause 3 NON TENUE sur le dossier 984 ; corrigée, jamais rejouée | Rejeu à l'écran du dossier 984 |
| ACAL2149 (CALEPINAGE:2143) | La liste est prouvée en lecture seule (`C/test_acal_ecart_devis.py:188`) ; elle n'a pas été montrée au fondateur | Fondateur |

## Compte

- Section 1 : **9** (ACAL999, 973, 2026, 2178, 2166, 2150, 1201, 2044, 2060).
- Section 2 : **15**, dont **9** cochables dès la réécriture (ACAL2019, 853, 457, 1242, 1255, 1316, 1350, 1756, 1923) et **6** où il manque encore quelque chose (ACAL2025, 2024, 700, 1219, 1675, 440).
- Section 3 : **18 tâches** sur 17 lignes (ACAL1426 et ACAL384 partagent la leur).

Total : 42 tâches jugées, dont ACAL440 déjà cochée.

## Non couvert

- Aucun test ni écran rejoué par moi ; aucune capture rouverte.
- Trois lots de tests serveur non terminés à la dernière lecture ; les tests `slow` et `pdf` ne passent pas dans la CI de la PR.
- Les cartes d'écart ont encore changé (B72, B73) après les fiches citées pour ACAL2178.
