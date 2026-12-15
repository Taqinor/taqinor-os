# Lot 26 — paquet « tests-écrans » (session cloud)

Branche `cloud/lot26-tests-ecrans`, partie de `origin/dev-lot26` (aa6f93c3ed). 27 commits : 4 correctifs de code (ACAL2083, ACAL1629 suite ×3), 23 commits de tests pour 22 tâches. Aucune coche, aucun golden, aucun `contract_samples`, aucune liste d'exceptions modifié ; aucune PR.

## 1. ACAL2083 — une seule part de consommation couverte (voie (a))

Commit 41275d41e5. `services/etapes/autoconsommation.py::relire_les_taux_a_la_conception` : quand la consommation simulée vient d'une ancienne version de la conception, la part servie est celle de la conception du jour, et la note dit que les énergies datent de la version simulée et qu'il faut relancer la simulation.

- Mesure (chaîne réelle sans base), avant → après : couverture servie 0,53 → 0,55 ; chiffrage du lead 0,55 ; `perimee False` ; empreinte inchangée (dd9e99f4b559).
- `services/simulation.py` n'est pas touché (diff vide) ; la garde de 9100b4275 est intacte.
- Test : `test_conso_couv_auto.py::test_r95_reprise_une_autre_consommation_sert_la_part_du_jour_et_le_dit` (l'ancien test figeait le comportement inverse : réécrit, raison dite). Rouge avant : `('autre_installation', 0.1667, 0.4167) != ('conception', 0.38, 0.66)`. Deux mutants rouges ; le relecteur en a rejoué un. L'autre test R95 est intact ; module : 31 tests verts.
- Aucun devis envoyé ne change (lecture du code, confirmée par le relecteur) : un seul appelant, `electrique.py::resultat_calepinage`, sous la garde ; `selectors_devis::contrat_depuis_servi` ne lit que la production ; `public_serializers::resultat_calepinage_public` n'a aucune clé d'autoconsommation ; aucune lecture de ce bloc dans `apps/ventes`.
- Aucun changement d'écran : la tuile lit déjà le taux servi.

Réserves du relecteur (aucune bloquante), À TRANCHER :
1. La note n'est visible que dans « Pourquoi ce chiffre ? », replié (`production/TuilesResultat.jsx`). La tuile en mode Expert et la vue client ne l'affichent pas. Le rapport d'étude l'imprime.
2. La part servie (0,55) ne correspond pas aux kWh affichés à côté, qui restent ceux de la version simulée. Ce décalage existait déjà à version égale (ACAL2024) ; la note est là pour le dire.
3. Si les énergies du bloc manquent, la part de l'ancienne version reste servie avec la note (cas rare, non corrigé).
4. Conception du jour absente (agricole, incomplète) : les taux de la pose sont servis sans note, comme avant.
5. L'empreinte des livrables du calepinage (`empreinte_livrable.py::_simulation_servie`) inclut ce bloc : elle change pour les leads concernés. Ce ne sont pas des devis. Le rapport d'étude régénéré imprimera la part du jour avec la note.

## 2. Balayage Optimiser et calcul en tâche de fond — une phrase en clair

- 959a7a3e74 — une erreur inattendue du balayage publie « Le balayage a échoué sur une erreur inattendue du serveur : relancez-le… » (`tasks.py::MOTIF_BALAYAGE_ERREUR_INATTENDUE`) ; pour un ancien job à nom d'exception brut, l'onglet Optimiser dit « Le balayage a échoué : relancez-le. » (`suiviSimulation.js::refusDepuisJob` reçoit sa phrase par défaut). L'onglet de la simulation garde la sienne. Tests : `BalayageEchecPublieSansBaseTest` (mis à jour : il attendait l'ancien mot) et deux cas « ACAL1629 (suite) » dans `PanneauOptimiser.test.jsx`. Rouges avant, mutants rouges.
- 35c2262cd4 puis f75e6ea46f — `tasks.py::calculer_calepinage` ne publie plus `str(erreur)` : une erreur non prévue donne « Le calcul du calepinage a échoué sur une erreur inattendue du serveur… » (avant : « 'zones' ») ; un garde-fou publie « repère : phrase », sans le code « [controle] ». La reprise f75e6ea46f vient de la relecture : la première version retirait aussi le repère du panneau ou de l'obstacle, qui dit où regarder. Test : `test_moteur_async.py::CalculerEchecPublieSansBaseTest` (3 cas, sans base), rouge avant chaque correction. Cette reprise a été écrite APRÈS la relecture : non relue par un second relecteur.

Restes, hors de la demande, non touchés :
- les phrases des garde-fous portent encore des valeurs techniques (« table x0=1.230 ») ;
- `views/moteur.py` (réponse 400 directe) sert encore « [controle] repère : … » et « Document de calepinage invalide : 'module_long_m' » ;
- `RemplissageProuve.jsx` dit « La simulation a échoué » par défaut pour un job de calcul ;
- l'onglet Optimiser montre encore des clés comme `zones[0].…` et `electrique.onduleurs`.

## 3. Tests écrits (22 tâches)

Aucun DÉFAUT de code trouvé : chaque clause testée est tenue, textes amendés compris (ACAL1285, 1305, 1727, 1803). Chaque test a été vu vert puis rouge sous un mutant d'une ligne, annulé ensuite. « ÉCRAN » = partie de la clause qu'aucun test sans navigateur ne prouve, à rejouer sur la pile.

| Tâche | Test (fichier sous `frontend/src/`) | Mutant vu rouge | Reste ÉCRAN |
|---|---|---|---|
| ACAL437 | `features/calepinage/production/DiagrammePertes.test.jsx` « squelette sous role=status… » ; `atelier/Rail.test.jsx` « le contenu réel remplace le squelette sans changer l'URL ni l'onglet » | squelettes remplacés par un élément vide | absence de saut de mise en page ; le test d'URL rougit sur l'étape d'attente, pas sur l'URL |
| ACAL788 | `atelier/PanneauBatterie.test.jsx` « rien n'est prérempli… » | durée préremplie à 4 ; quantité préremplie à 1 | — |
| ACAL792 | `atelier/PanneauBatterie.test.jsx` « les deux libellés exacts… », « exemple_commande_avancee se relit et se reposte à l'identique » | libellés raccourcis ; état de charge cible non posté | — |
| ACAL807 | `pompage/PompagePanel.test.jsx` « chaque barre de jours de manque… » | hauteur forcée à 0 | — |
| ACAL967 | `pages/ventes/ToitureDesign.acalGenererLead.test.jsx` « lecture seule… sans mot doublé » | règle anti-doublon retirée | — |
| ACAL1285 | `pages/ventes/ToitureDesign.cibleServie.test.jsx` « Résultats : le bouton or… ; Documents : aucun bouton de pied » | libellé du bouton pris ailleurs | 12 px de « Étape N sur 5 », capture ; « absent à la dernière étape » n'a pas de mutant rouge |
| ACAL1298 | `pages/ventes/ToitureDesign.cibleServie.test.jsx` « le panneau d'étape porte la carte Panneau… dans cet ordre » | autre écran monté ; titres échangés | place de l'alerte d'ombre, capture |
| ACAL1301 | `atelier/coque/etapes/EtapeSchema.test.jsx` « l'adresse ?onglet=schema monte l'écran Schéma » | autre écran monté | mise en page, « jamais coupé » |
| ACAL1303 | `production/TapisHoraire.test.jsx` « chaque barre… de SON mois » ; `production/DiagrammePertes.test.jsx` « cascade ouverte : aucune clé technique » | barre décalée d'un mois ; clé du poste affichée | couleurs |
| ACAL1305 | `production/DiagrammePertes.test.jsx` « le chiffre et sa phrase dans la même carte », « Ce qui est déjà sûr… à renseigner » | carte renommée ; bloc retiré ; « 0 % » inventé | — |
| ACAL1651 | `production/lectureUnique.test.jsx` « resultat/ refusé en 409… rangé, jamais levé » | rattrapage retiré | console réelle |
| ACAL1726 | `AtelierPanneaux.test.jsx` « l'étape Documents guidée monte le bouton or avec sa flèche » | action d'étape coupée | bandeau au-dessus de la ligne de flottaison, capture |
| ACAL1727 | `pages/ventes/ToitureDesign.cibleServie.test.jsx` « un clic sur Préparer les documents ouvre Documents » | le bouton rouvre la même étape | — |
| ACAL1801 | `themeAtelier.test.mjs` « fond translucide réservé au cadre carte » ; `atelier/Rail.test.jsx` « Résultats et Documents sont en cadre plein » | garde `data-cadre='carte'` retirée ; Documents remis en cadre carte | carte 1440 × 900 aux trois étapes |
| ACAL1803 | `atelier/Rail.test.jsx` « traits fait / actif / à venir ×3 » | états du parcours non transmis | largeur 340 px, planche |
| ACAL1804 | `themeAtelier.test.mjs` « --cal-flottante-dense… » | valeur du jeton sombre changée | toutes les mesures (56 px, rayons, 16 px) en clair et sombre |
| ACAL1807 | `AtelierPanneaux.test.jsx` « data-deplie=0 : poignée, Étape 2 sur 5, titre, bouton de pied présents » | bouton de pied ajouté à la règle qui masque ; tiroir ouvert par défaut | carte ≥ 299 px à 390 × 664 ; menu déroulant à 44 px |
| ACAL1832 | `production/TapisHoraire.test.jsx` « écran Résultats monté sous /calepinage/:id… » | id de la route ignoré | — |
| ACAL1837 | `client/VueClient.test.jsx` « le chunk de l'atelier tarde… aucun plan technique » | état d'attente coupé | planche iPhone 13 (WebKit) |
| ACAL1905 | `pages/ventes/ToitureDesign.cibleServie.test.jsx` « l'écriture expirée mais faite… NOUVELLE empreinte » | relecture ignorée ; seconde écriture ajoutée | cause du toast sous pile ralentie ; le test ne prouve pas seul que le jeton vient de la réponse d'écriture |
| ACAL1931 | `atelier/Rail.test.jsx` « l'en-tête passe de 11:18 à 12:40 » | la coque ne relaie plus la dernière version | — |
| ACAL1986 | `themeAtelier.test.mjs` « fait = neutre soutenu, à venir plus clair, jamais l'or » | « fait » mis à l'or ; opacité sombre baissée | — |

À connaître :
- ACAL788 : un appareil ajouté puis laissé vide est posté avec quatre valeurs nulles (pas absent). Rien n'est prérempli, la clause est tenue ; le test fige ce corps observé.
- ACAL967 : le verdict était périmé, le cas modifiable avait déjà son test ; seul le cas « lecture seule » manquait.
- ACAL1986, 1804, 1801 : les feuilles de style sont lues par l'outil que `themeAtelier.test.mjs` utilisait déjà (valeurs des jetons et règles), sans motif sur le source.
- Signalé, non touché : `ToitureDesign.calepinage.test.jsx::ACAL1804` (fichier de plus de 2 000 lignes) serait rouge joué seul, faute de délai d'attente suffisant — dit par le verdict, non rejoué ici.

## 4. Ce qui a tourné, ce qui n'a pas tourné

- Vert sur la branche réunie : 12 fichiers de test d'écran, 467 tests ; `themeAtelier.test.mjs` 38 ; `PanneauOptimiser.test.jsx` 15 ; serveur sans base — `test_conso_couv_auto` 31, `BalayageEchecPublieSansBaseTest` 3, `CalculerEchecPublieSansBaseTest` 3. `check_api_shapes.py` et `check_tests_source_regex.py` verts ; eslint et flake8 propres sur les fichiers changés.
- Relecteur neuf sur les trois correctifs de code : ACAL2083 tient, balayage tient, calcul tient avec une réserve (reprise faite, voir section 2). Les 22 tests n'ont pas été relus par un relecteur neuf ; je les ai rejoués en entier sur la branche réunie, sans rejouer leurs mutants.
- JAMAIS exécuté ici (pas de base de données) : toutes les classes de test à base.
- JAMAIS joué : aucun écran réel, aucune capture, aucune spec Playwright.

PAQUET FINI
