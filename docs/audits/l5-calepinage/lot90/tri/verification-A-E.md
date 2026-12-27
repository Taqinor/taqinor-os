# Lot 90 — vérification des classes A et E (27/12/2026)

Lecture seule, dépôt à de4f3c21d3 (= origin/main 11dee73e6c + docs). Aucun test lancé ici : « vert » veut dire que les
shards de la CI étaient verts (PR #1761, tête f3f422e05d : backend-tests-shard 0-7, frontend-vitest-shard 1-4,
e2e-shard 1-2). La PR #1767 a sauté ces shards (filtre de chemins). Aucun écran ouvert.

Les tests serveur sont sous `backend/django_core/apps/calepinage/tests/`, sauf mention contraire. Le job
`backend-tests-shard` joue tous les modules découverts par `scripts/ci_shard.py`, hors tags `pdf` et `slow` ; aucun test
de classe A cité ici ne porte ces tags ni un skip.

## 1. Classe A

| Tâche | Verdict | Preuve | Reste |
|---|---|---|---|
| ACAL464 | CONFIRMÉE | Clause 1 (rendement à 200 W/m² = `singlediode` de pvlib appelé dans le test) : `test_calx162_niveau_irradiance.py::UneDiodeTest::test_acal464_rendement_a_200_egale_singlediode_de_pvlib` (`assertAlmostEqual`, 9 décimales). Clause 2 (fiche incomplète : étape omise, champs nommés) : `::test_acal464_fiche_incomplete_nomme_chaque_champ_manquant` (2 champs retirés sur 7, les deux nommés ; code générique `services/etapes/niveau_irradiance.py::_champs_une_diode_manquants`). | Rien pour cocher. À savoir : le calcul est éteint par défaut (`CALEPINAGE_NIVEAU_IRRADIANCE_UNE_DIODE`), choix D-ACAL-305 pris par l'orchestrateur, à confirmer. |
| ACAL1252 | CONFIRMÉE, par un document et non par un test | Clause unique (liste du passage à blanc collée dans la PR) : le corps de la PR #1564 dit « relevé « pluriannuel » : 4 lus, 0 concerné ». Relevé : `T5/dryrun-annee-moyenne-2026-11-26.md` (production, transaction en lecture seule, `lus 4, concerne 0, indetermine 0`). D-ACAL-64 (fondateur, 26/11/2026). La commande a son test : `test_acal_annee_moyenne.py::CommandeAnneeMoyenneTest::test_dry_run_liste_sans_ecrire`. | Rien. La liste est vide : aucune ligne à coller. Le relevé a été joué depuis le code de la branche dans un shell, pas par la commande. |
| ACAL2026 | INSUFFISANTE | Couvert : même cascade que la pose, rien d'écrit, plein sud, kWc donné (`test_plan_par_defaut.py::PlanParDefautTest::test_production_par_la_cascade_de_la_pose_et_rien_d_ecrit`) ; pente du lead ou 20° (`::test_pente_non_declaree_supposee_et_dite_pente_declaree_respectee`). | (a) « Sans ombre proche » : aucun test. `lot26/verdicts-serveur.md` l.1609 consigne un mutant qui ajoute `shading12x24` et survit (production 202,8 → 135,8). Test à écrire : le document du plan n'a ni `shading12x24` ni zone d'obstacle. (b) « Quatre pertes D-ACAL-82 » : le test passe `pertes=[]` des deux côtés. Test à écrire. (c) Geste en ligne de commande exigé par D-ACAL-230 : jamais joué. La recette (`CLOUD7-PREUVES-A-JOUER.md` l.851) emploie un client rejoué, la panne PVGIS ne la bloque pas. |

## 2. Classe E

Toutes les décisions citées existent dans `decisions.yml` avec une réponse.

| Tâche | Verdict | Preuve | Reste |
|---|---|---|---|
| ACAL457 | CONFIRMÉE | D-ACAL-34 = b, fondateur, 20/11/2026 : tâche passée en SKIP. | Rien |
| ACAL1219 | CONFIRMÉE | D-AMOT-12 = ecran_seulement, fondateur, 26/11/2026. | Rien |
| ACAL1242 | CONFIRMÉE | D-APUB-6 = garder, fondateur, 15/12/2026 (aucun code). | Rien |
| ACAL1255 | CONFIRMÉE | D-ALEC-6 = laisser, fondateur, 15/12/2026 (aucun code). | Rien |
| ACAL1316 | CONFIRMÉE | D-ACAL-67 = garder_depart, fondateur, 26/11/2026. | Rien |
| ACAL1350 | CONFIRMÉE (remplie par la réponse) | D-ACAL-79 = valides, fondateur, 15/12/2026. | Rien |
| ACAL1756 | CONFIRMÉE | D-ACAL-87 = generique, fondateur, 23/11/2026. | Rien |
| ACAL1923 | CONFIRMÉE | D-ACAL-145 = lecture_seulement (confirmée par le fondateur le 26/11/2026) retire l'écriture ; D-ACAL-149 = a_nouveaux_rendus (fondateur). Lecteurs corrigés et testés, tests lus : `test_traduction_layout.py::test_un_toit_plat_au_curseur_garde_ses_rangees`, `test_cal171_planche.py::PenteDuToitPlatTest`, `ventes/tests/test_roof_layout_v2.py` l.303, `ventes/tests/test_acal_orientation_pose.py::ToitPlatAuCurseurTest`. | Rien |
| ACAL1606 | REFUSÉE en E (aucune décision ; ACAL1933 n'en remplace que la formule « à pertes système égales ») | Le code est prouvé : perte envoyée sans réflexion ni chaleur, `test_calx195_validation.py::PerteSystemeTest::test_la_perte_envoyee_exclut_iam_et_thermique` ; poste principal nommé par l'appelant et bloc relu identique, `EgaliteSurLaChaineCompleteTest::test_acal1606_le_poste_principal_est_nomme_par_l_appelant_et_le_bloc_se_range_tel_quel` (fb26126a7f, 18/12). | Clause « la tuile du calepinage 1898 n'affiche plus + 17,3 % » : simulation neuve puis écran, bloqués par la panne PVGIS. Classe J, pas E. |
| ACAL1612 | REFUSÉE en E (aucune décision, seulement des notes « texte périmé ») | Le code est prouvé, `apps/web/src/scripts/roofPro11/zones.test.ts` : aucun taux inventé (cas ACAL1612, l.1724-1792) ; le total nomme la simulation et l'écart (« 5 000 kWh/an · estimation · simulation : 5 131 kWh/an (écart − 3 %) », cas ACAL2022). | Capture 1440 × 900 du 1898 en Expert (PA2.4), ou une décision qui remplace le libellé demandé « TOTAL — TOUTES LES ZONES / estimation de l'atelier » par « Production estimée ». |
| ACAL1675 | CONFIRMÉE SOUS RÉSERVE | D-ACAL-360 = garder_409, choix de l'orchestrateur. Champ et rang publiés : `test_calx190_autoconsommation.py::test_le_refus_d_une_plage_publie_son_champ_et_son_rang`. | Confirmation du fondateur. Ce test lit le drapeau `etat`, pas le code HTTP 409 ; je n'ai trouvé aucun test qui lit le 409 lui-même. |
| ACAL1720 | CONFIRMÉE SOUS RÉSERVE | D-ACAL-361 = invariant_si_cable, choix de l'orchestrateur. `numerotation.test.ts` l.511-575 : sans câblage, le plan repart à 1 ; câblé, les numéros ne bougent pas. | Confirmation du fondateur : cette décision va CONTRE le « choix tranché » du texte (un plan câblé peut commencer après 1). |
| ACAL1809 | PARTIELLE | D-ACAL-328 = replier_derriere_plus, choix de l'orchestrateur, `taches: []`, ne couvre que la tablette 1180 × 820. Téléphone : ACAL2176 cochée. Tests : `BarreProjet.test.jsx` l.48, 63, 75. | Ouverture sur WebKit iPhone 13 jamais jouée ; compte des contrôles mesuré le 05/12 seulement, par la méthode du joueur. |

### Champ `source`, texte exact

- **D-ACAL-328** : « décision prise par l'orchestrateur en l'absence du fondateur (23/12/2026, lot 73), à confirmer, réversible ; code : frontend, atelier/coque/BarreProjet.jsx, etapes/EtapePanneaux.jsx, useTablette.js ; commit c9648f8255 »
- **D-ACAL-360** : « prise par l'orchestrateur, à confirmer par le fondateur (23/12/2026, session cloud 7, branche lot69/cloud7-taches), réversible ; ce n'est pas une décision de Reda ; le texte d'ACAL1675 prévoit ce cas (corriger ACAL828, pas le code) ; D-ENF11-CRENEAU-400 et D-ENF11-WORKFLOW-BOUCLE-400 ne visent que leurs propres routes ; l'écran lit la clé d'erreur, pas le code »
- **D-ACAL-361** : « prise par l'orchestrateur, à confirmer par le fondateur (23/12/2026, session cloud 7, branche lot69/cloud7-taches), réversible ; ce n'est pas une décision de Reda ; recommandation de la note du 21/12 dans la tâche ; S'ÉCARTE du « choix tranché » du texte d'origine d'ACAL1720 : un plan de pose câblé peut donc encore commencer après 1 ; aucun code changé »

Le trieur dit vrai : les trois viennent de l'orchestrateur, aucune du fondateur.

## 3. Nuit du 26/12, run 51928766203 (tête b500d344f2, avant le lot 89 ; pas rejoué depuis)

1. `calepinage-visuel:106` (8 cas) — « A snapshot doesn't exist » : aucune image de référence commitée (ACAL1426). Référence manquante, pas un défaut du produit.
2. `calepinage-parcours:808, 890, 990`, `calepinage-parite-crm:72, 84, 102, 112, 126`, `calepinage-studio:33, 68, 92, 118` — bouton « + Nouveau lead » introuvable en 15 s (`helpers.js::gotoLeads`). Mêmes échecs les 24 et 25/12 : ce n'est pas un hasard du runner. `leads.spec.js` passe par la même fonction dans le même run. Cause non prouvée.
3. `calepinage-parcours:724` (ACAL987) — `GET auth/me/` 401 sur l'onglet photos. Session du banc probable, non prouvé.
4. `calepinage_tactile:949` (3 tailles) — `bandeau-tri-problemes` absent. Il n'est montré qu'à un super-utilisateur (`TriProblemesBanner.jsx` l.54) et `seed_demo.py` n'en crée aucun. Banc, très probable.
5. `calepinage_tactile:1003` (ACAL988) — « ResizeObserver loop completed… ». Bruit du navigateur probable.
6. `calepinage-mesures-ecran:1240` (Lot 48, chromium et webkit) — attend « Position approximative : centre de Casablanca » ; pour un toit tracé le produit dit une autre phrase depuis b2d4e7a920 (23/12). Spec périmée.
7. `calepinage-horizon-telephone:73` (ACAL521) et `:142` (ACAL1815) — la pastille « Caler le fond » (`mapDraw.ts` l.1260) couvre la barre du bas au téléphone. Vrai défaut probable.
8. `calepinage-mesures-ecran:1031` (ACAL1824) — à 390 × 664, « Reprendre » du brouillon est couvert par le bouton des alertes. Vrai défaut probable.
9. `calepinage-mesures-ecran:1728` (Rejeu 19) — carte de la liste 356 px, 338 au plus attendus. Écart de mise en page, ou donnée qui ajoute une ligne.
10. `calepinage-perf:216, 233` (ACAL440) — un document de 500 modules s'ouvre sur « Aucune cible de puissance… on pose ce qui tient (400) » au lieu de « 500 posés ». Rouge aussi les 24 et 25/12. 400 est aussi le plafond du champ « Panneaux nécessaires » (`cible.ts::BESOIN_MAX`, `affichageErp.ts::LE_PLUS_DE_PANNEAUX`), alors que le remplissage admet 2 000. Spec périmée ou perte réelle : non tranché, À REGARDER EN PREMIER car il touche un nombre de panneaux.
11. Hors calepinage (non instruits) : une trentaine d'échecs (agricole, chantiers, leads, installations, datatable, visuel…). `backend-full` de ce run a été annulé.

## 4. Non couvert

Aucun test lancé, aucun écran vu, nuit non rejouée sur 11dee73e6c. Les causes marquées « probable » viennent du journal et
du code, pas d'une reproduction. Pour quelques-uns des 12 cas du point 2, l'échec est identifié par sa ligne dans le journal, sans
lecture du détail. Les écrans des calepinages 1898 et 1946 n'ont pas été ouverts. Je n'ai pas cherché chaque test dans le journal de la
CI : seul le vert des shards est constaté.
