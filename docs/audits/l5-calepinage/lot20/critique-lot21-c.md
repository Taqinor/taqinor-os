# Critique lot 21 (c) : `lot21/resultats-grille` et `lot21/ecrans-relecteurs`

Date : 05/12/2026. Base : `origin/dev-lot20`. Critique en lecture seule : aucune modification de produit, aucun commit.
Les diffs ont été lus en entier, soit `git diff origin/dev-lot20...origin/lot21/<branche>`. Le backend de la branche B a été extrait par `git archive` dans le scratchpad pour exécuter les tests.

## Constats bloquants

### B-1. BLOQUANT avant fusion : le test pompage est rouge avec le tzdata épinglé (branche `ecrans-relecteurs`)
- **Où :** `backend/django_core/apps/calepinage/services/rapport/pompage.py::_instant_lisible` et `tests/test_calx297_rapport_etude.py::PompageTest::test_pompage_enregistre_imprime_tel_que_servi`.
- **Ce qui change :** le test attend désormais `21/11/2026 11:15`.
- **Pourquoi c'est faux :** la fixture `calepinage_pompage.json:215` donne `enregistre_le = "2026-11-21T10:15:00+00:00"`. Avec le tzdata épinglé, le Maroc est en UTC+0 depuis le 20/09/2026 (décret 2.26.530, commentaire de `requirements.txt` à côté de `tzdata==2026.6`). Le bon libellé est donc `21/11/2026 10:15`.
- **Environnement de la CI :** elle tourne avec `PYTHONTZPATH=""` (`.github/ci-image/Dockerfile:66`, `backend/django_core/Dockerfile:12`).
- **Preuve exécutée :** `PYTHONTZPATH="" .venv_test/Scripts/python.exe manage.py test apps.calepinage.tests.test_calx297_rapport_etude.PompageTest`, lancé sur l'extraction de la branche, donne :
  ```
  FAIL: test_pompage_enregistre_imprime_tel_que_servi
  AssertionError: '21/11/2026 11:15' not found in … « Dimensionnement du 21/11/2026 10:15. » …
  Ran 5 tests … FAILED (failures=1)
  ```
- **Correctif :** l'attendu du test doit être `10:15`. La fonction est juste, c'est le test qui est faux.

## Constats à corriger

### A-1. À CORRIGER : `DevisSansEcart` reste muet quand la conception est incomplète (branche `resultats-grille`)
- **Où :** `frontend/src/features/calepinage/production/EtapeResultats.jsx::DevisSansEcart`.
- **Le code :** la ligne n'est rendue que si `data.conception.devis_lie` existe. Or `devis_retenu.bloc_conception` renvoie `None` si la conception n'est pas `complet`.
- **Scénario :** un devis est lié (`calepinage.devis_id`) mais le lead n'a pas de conception complète. `ecart_devis` vaut null et `ecart_devis_motif` est servi, pourtant aucune ligne ne s'affiche. C'est un écart avec D-ACAL-203, qui demande la ligne « quand un devis est lié ».
- **Test qui fige l'écart :** le test « sans devis lié » utilise `COMPLET()` sans `conception` mais avec un motif. Il code donc exactement ce cas comme « rien à afficher ».

### A-2. À CORRIGER : D-ACAL-187 n'est pas annotée comme amendée par D-ACAL-202 (branche `resultats-grille`)
- **Où :** `decisions.yml` (D-ACAL-187 est inchangée) et la mémoire (ligne 6, la tuile reste affichée avec « — »).
- **Le problème :** D-ACAL-202 retire la tuile PVGIS non servie, ce qui contredit 187 pour cette tuile. 187 reste valable pour les tuiles consommation et pertes (`TuileNonServie`, lignes 67 et 158 de `TuilesResultat.jsx`).
- **Conséquence :** sans renvoi croisé, un lecteur de 187 rétablira la tuile vide.

### A-3. À CORRIGER : le plan contredit encore D-ACAL-202 et D-ACAL-204 (branche `resultats-grille`)
- **Les retouches faites :** le word-diff montre deux changements seulement, l'objectif d'ACAL1297 (« part de la consommation ») et le Given d'ACAL1302.
- **Ce qui reste contradictoire :**
  - Le Constat d'ACAL1297 dit encore « la part de facture seulement si la facture est servie ».
  - La preuve d'ACAL1297 cite encore la pastille « Panneaux | Puissance | Production | De la facture ».
  - ACAL1302 dit encore « quatre tuiles sur une ligne … une valeur non servie rend « — » avec son motif », ce que D-ACAL-202 contredit quand PVGIS n'est pas calculé.

### A-4. À CORRIGER : le jumeau e2e n'a pas été mis à jour (branche `resultats-grille`)
- **Où :** `frontend/e2e/calepinage-maquettes.libelles.json`, écran Résultats. Le libellé « Écart avec PVGIS » est toujours dans `attendus` et pas dans `acceptes_absents`.
- **Conséquence :** la spec échoue sur un libellé manquant, et la tuile peut désormais légitimement disparaître (D-ACAL-202).
- **Non vérifié :** la spec est à la demande (`CAL_MAQUETTES_SORTIE`) et ne tourne pas dans la CI par PR. Je n'ai pas vérifié si son banc, qui utilise une météo synthétique, calcule l'écart PVGIS.

### B-2. À CORRIGER : le contrat fixation est démenti pour les rangées mixtes (branche `ecrans-relecteurs`)
- **Où :** `services/fixation.py::_lignes_de_fixation`, qui ajoute `if quantite is not None and not base.startswith(PREFIXE_ROLE): manquant = motifs.get(base)`.
- **Le cas concerné :** sur `rangees_*` avec le motif de rangée mixte (`_motifs_orientation`), une ligne calculée porte maintenant un `manquant` non nul.
- **Ce que le contrat dit encore :**
  - `contract_samples/calepinage_fixation_bom.json` : « Une ligne calculée porte `manquant: null` ».
  - La docstring du module dit la même chose.
- **Le test ne le détecte pas :** `test_calx335_contrat_fixation_bom.py::test_une_ligne_calculee_ne_porte_aucun_manquant` reste vert, car il ne lit que l'exemple commité, qui n'a pas de rangée mixte.
- **Lecteurs vérifiés :**
  - Les quantités ne bougent pas : le test vérifie `quantite==1`, et `GrandeursDuDocumentTest` donne « Ran 10 tests … OK ».
  - `planche_pan._encart_fixation` et `table_fixation` (xlsx) restent cohérents.
  - Aucun lecteur `pret_a_envoyer` ni ventes.
  - `atelier/Fixation.jsx::LigneNomenclature` n'affiche `manquant` que si la quantité est nulle. Le motif est donc invisible à l'écran : rien n'est caché ni bloqué, mais c'est sans effet visible.
- **Correctif :** mettre à jour le contrat et la docstring, ou bien ne pas porter le motif sur une ligne calculée.

### B-3. À CORRIGER : `volumes.warnings` est imprimé dans le PDF client alors que l'écran ne le montre pas (branche `ecrans-relecteurs`)
- **Où :** `services/rapport/pompage.py`. Le commentaire « servies à l'écran » est faux.
- **Preuve que l'écran ne les montre pas :** un grep de `frontend/src/features/calepinage/pompage` ne trouve aucun lecteur de `volumes.warnings`. L'écran n'affiche que `resultat.avertissements`, et `views/pompage.py` ne recopie pas ces avertissements.
- **Textes imprimés :**
  - « vitesse relative n = min(1, (P/P_plaque)^(1/3)) : hypothèse P ∝ n³ … »
  - « repli : débit × heures de pompage du réglage société (agricole_pump_hours) … », où une clé technique brute arrive dans le PDF client.
  - « rendement non publié : production en borne haute… »
  - « débit à la HMT inconnu… »
- **Langue :** ces textes sont toujours en français, quelle que soit `langue`.
- **Prix :** aucun prix ni `prix_achat` n'y figure (grep).

## Points vérifiés sans constat
- **A2 `CeQueCeResultatSuppose`.**
  - Les étapes omises côté backend ont `perte_pct=None`, donc la puce est omise.
  - Le signe et l'unité sont repris tels quels de `chaine_pertes.py` : perte positive, en %.
  - Pas de titre en double avec `Suppose` (« Ce qui est supposé »).
- **A3 `DevisSansEcart`.**
  - Le devis lu est le même que pour `ecart_devis` (`calepinage.devis_id`).
  - Un devis d'une autre société donne `devis_lie` à None, donc aucune fuite.
  - Seul écart : A-1.
- **A4 `EcartPvgis`.**
  - Un écart de 0 % reste affiché, car `nombre()` teste un nombre fini.
  - `nbTuiles` et `data-tuiles` sont cohérents.
  - Règle CSS : `:where([data-tuiles="3"])` (ligne 38) est surclassée par les règles de conteneur des lignes 268 et 275, qui ont la même spécificité et viennent plus tard. C'est voulu.
  - `TuileNonServie` est conservée pour la consommation et les pertes, conformément à D-ACAL-187.
- **A1 décisions D-ACAL-201..204 et clôture de D-ACAL-189.** Elles sont fidèles aux mots du fondateur, avec deux reformulations mineures :
  - D-ACAL-202 dit « bandeau du haut / note du bas ».
  - D-ACAL-204 ajoute « la maquette est corrigée » (voir OPTIONNEL).
  - Aucune case n'est cochée.
- **B3 `DocumentsExpert`.**
  - `PretAEnvoyer` et `PanneauDocuments` reçoivent des props conformes.
  - Le composant n'est monté que dans l'onglet expert `documents` ; le mode guidé passe par `ECRANS_ETAPE.documents`. Pas de double montage.
- **B3 `VerdictChaines`.** Seul le préfixe « trop longue/courte : » est retiré. Les chiffres (Voc, Vmp, plages) des motifs de `core/pompage/champ.py:508-517` sont conservés.
- **C, tests affaiblis.**
  - Les tests PVGIS de la branche A suivent D-ACAL-202.
  - Le test du schéma de la branche B suit le comportement.
  - Aucune autre assertion n'est retirée. Seul le test pompage est faux (B-1).

## OPTIONNEL
- `CeQueCeResultatSuppose` affiche « 0,0 % » pour une perte < 0,05 % (`decimals:1`).
- Le libellé « Poussière et salissure » diffère de « Poussière » dans la maquette `Resultats.dc.html`.
- La ligne `DevisSansEcart` doublonne avec la ligne `devis-lie-pose` de `ProductionDeLaConception` quand `a_jour===false`.
- `SchemaUnifilairePanel` passe du défilement (commit 02af1fddc du lot 20, `[&>svg]:max-w-none`) à la mise à l'échelle (`max-w-full h-auto`) sans décision écrite. La lisibilité d'une planche de 1122 px dans un panneau étroit n'a pas été vérifiée à l'écran. Le SVG serveur a bien une viewBox (`sld_export.py:320`).
- D-ACAL-204 ajoute « la maquette est corrigée » aux mots « De la consommation ».

## Non couvert
- Les suites vitest du frontend et l'e2e n'ont pas été exécutées.
- Aucune capture d'écran n'a été faite.
- Le module de test fixation complet avec base de données n'a pas été lancé ; seul `GrandeursDuDocumentTest` l'a été.

## Verdict
- **`lot21/resultats-grille` :** fusionnable après les corrections A-1 à A-4. Aucun bloquant.
- **`lot21/ecrans-relecteurs` :** BLOQUÉ. Le test `PompageTest` est rouge avec le tzdata épinglé de la CI (attendu `11:15`, servi `10:15`). Il faut ensuite corriger B-2 et B-3.
