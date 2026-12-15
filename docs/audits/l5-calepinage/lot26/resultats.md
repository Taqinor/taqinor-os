# Lot 26 — paquet « Résultats » (session cloud)

Branche `cloud/lot26-resultats`, partie de `origin/lot25/pli-2` (d532025901). Six commits : cinq de tests, un correctif d'écran (ACAL1630). Aucune coche, aucun golden, aucun `contract_samples`, aucune liste d'exceptions modifié ; aucune PR.

## Résultat par tâche

| Tâche | État trouvé | Ce qui est livré | Relecture |
|---|---|---|---|
| ACAL1630 | faite, sauf une clause | tests + correctif de la clause « sans supposition, aucun bloc » | défaut trouvé à la relecture, corrigé |
| ACAL1634 | déjà faite | test serveur ajouté | tient |
| ACAL1638 | déjà faite | test ajouté | tient |
| ACAL1629 | déjà faite | tests serveur et écran ajoutés | tient |
| ACAL2070 | déjà faite | test sans base ajouté | réserve (anciens résultats) |

## Détail

### ACAL1630 — un seul bloc « Ce que ce résultat suppose »
- Décision appliquée : D-ACAL-260 (15/12, `un_seul_bloc`, l'Expert garde le détail) ; elle prime sur D-ACAL-202.
- Déjà en place : en Guidé, `atelier/coque/etapes/EtapeResultats.jsx::BlocSuppose` rend `Suppose` une seule fois ; aucun doublon dans le bandeau du haut ni la note du bas.
- Test ajouté : `EtapeSchema.test.jsx::« Étape Résultats guidée — les deux suppositions dans le bloc unique (ACAL1630) »` (module voisin : `EtapeResultats.test.jsx` fait 2 388 lignes et ne grossit pas). Mutants vus rouges : `Suppose` retiré du bloc ; un second `Suppose` ajouté.
- DÉFAUT trouvé par le relecteur, corrigé ici : sans supposition ni perte chiffrée servies, le bloc restait affiché avec son seul titre. Clause de la tâche : « sans supposition, aucun bloc ». Correctif dans `BlocSuppose` : dans ce cas, plus de titre ni de bloc ; le « Détail des pertes et réglages » reste. Test rouge d'abord (« ni supposition ni perte chiffrée ⇒ aucun bloc ni titre ») : rouge avant (« expected <section> to be null »), vert après.
- Reste à trancher : en Guidé sur un résultat INCOMPLET, le même contenu s'intitule encore « Ce qui est supposé » (`Suppose` sans `integre`). Non touché : la décision parle du bloc unique, pas du titre de l'état incomplet.

### ACAL1634 — dire pourquoi « Dans N ans » manque
- Déjà en place : `production/LigneSurLaDuree.jsx` (Expert) et `PiedResultats` (Guidé) lisent `production.duree_de_vie.motif_omission` et `horizon_annees`, servis par `services/etapes/vieillissement.py::bloc_duree_de_vie`, et disent la phrase avec le lien vers la fiche du module. Tests d'écran existants : mutant (motif tu) → 3 rouges.
- Test serveur ajouté : `test_calx178_vieillissement.py::DureeDeVieTest::test_sans_degradation_le_bloc_servi_porte_motif_et_horizon`. Mutant vu rouge : horizon rendu vide quand un motif est servi.
- Hors clause, à connaître : la phrase affichée finit par des noms de champs internes (« FicheTechnique.degradation_annuelle_pct »…), et l'écran « Affectation des chaînes » montre aussi le motif brut. Les tests existants attendent cette suite : non touché.

### ACAL1638 — « Le devis annonce » aux Résultats guidés
- Déjà en place : `EtapeResultats.jsx::DevisAnnonce` (D-ACAL-203). Le guidé a son propre composant, il ne réutilise pas `BandeauProvenanceProduction.jsx` (non modifié).
- Test ajouté : `EtapeSchema.test.jsx::« Étape Résultats guidée — « Le devis annonce » dès qu'un devis est lié (ACAL1638) »` : résultat complet ⇒ ligne avec l'écart ; résultat incomplet ⇒ la ligne reste, sans écart. Mutants vus rouges : écart dit sur un résultat incomplet ; ligne jamais rendue.
- Le cas « devis lié mais ligne absente » a été cherché par le relecteur : il n'existe pas dans le code (`devis_retenu.py::bloc_conception` sert `devis_lie` avec les mêmes gardes que l'écart, au même appel). Le calepinage réel où la ligne manquait à la revue n'a pas été rejoué ici.

### ACAL1629 — plus de nom d'exception au balayage Optimiser
- Déjà en place : `tasks.py::balayer_calepinage` passe par `motif_refus_balayage` et `_echec_inattendu(balayage=True)` ; `_publier_echec` publie `elements[0].{champ, motif}` ; `PanneauOptimiser.jsx` et `suiviSimulation.js` lisent cette clé et remplacent un nom d'exception brut par une phrase.
- Tests ajoutés : `test_acal_refus_simulation.py::BalayageEchecPublieSansBaseTest` (3 cas, sans base) et trois cas dans `PanneauOptimiser.test.jsx` (à partir du contrat `calepinage_simulation`). Mutants vus rouges des deux côtés (motif publié `repr(erreur)` ; filtre `motifLisible` retiré ; `meteo` retiré des clés masquées).
- Hors clause, à connaître : une erreur inattendue du balayage dit « La simulation a échoué… » dans l'onglet Optimiser (mot faux, aucun nom d'exception) ; l'onglet masque les clés `parametres.*` et `meteo.*` mais pas d'autres (`zones[0].…`, `electrique.onduleurs`) ; la tâche `calculer` publie encore `str(erreur)` (`tasks.py`, autre chemin que le balayage).

### ACAL2070 — la liste n'affiche plus la production d'une ancienne pose
- Déjà en place : `services/simulation.py` range `empreinte_pose_simulee` ; `comparaison.py::pose_simulee_perimee` compare ; `lecture_liste.py::production_annuelle` ne sert rien quand la pose a changé ; l'écran (`CalepinageList.helpers.js::morceauxMesures`) lit `production_kwh_an`. Coût par ligne : une comparaison de deux textes, clé extraite dans la même requête.
- Test ajouté : `test_acal_liste_forme.py::LectureDeLaCarteSansBaseTest::test_acal2070_simulee_par_la_chaine_reelle_puis_pose_modifiee_la_liste_ne_sert_rien`. Mutants vus rouges : garde retirée ; clé non rangée. Une docstring fausse de `lecture_liste.py` corrigée (seul changement hors test de ce commit).
- RÉSERVE : un résultat rangé AVANT cette tâche ne porte pas la clé ; si la pose a changé sans changer le nombre de modules ni la puissance, la liste affiche encore son ancien chiffre jusqu'à la prochaine simulation. La tâche ne demande qu'une clé additive, sans rattrapage. De même, un réglage changé hors pose n'est couvert par aucune garde de la liste (lu dans le code, pas exécuté).
- Aucun devis ni document envoyé ne peut changer : `production_annuelle` n'a qu'un appelant, la liste.

## Ce qui a tourné, ce qui n'a pas tourné
- Vert sur la branche réunie : écran — dossiers `atelier/coque/etapes/` et `production/` 14 fichiers, 663 tests, plus `PanneauOptimiser.test.jsx` ; serveur sans base — `LectureDeLaCarteSansBaseTest` 7, `test_calx178_vieillissement` 41, `BalayageEchecPublieSansBaseTest` 3. `check_api_shapes.py` et `check_tests_source_regex.py` verts ; eslint et flake8 propres sur les fichiers changés.
- Relecteur neuf : au moins un mutant rejoué par tâche, tous rouges. Le correctif d'ACAL1630 a été écrit APRÈS sa relecture : il n'a pas été relu par un second relecteur.
- JAMAIS exécuté ici (pas de base de données) : toutes les classes de test à base, dont les `test_acal1629_balayage_*` et `PoseModifieeApresSimulationTest`.
- JAMAIS joué : aucun écran réel, aucune capture 1440 × 900 (PA2.4), aucun calepinage réel.
