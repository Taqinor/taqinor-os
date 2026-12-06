# Critique des plis r58 / r77 / r52 (lot 22, 06/12/2026)

Vérificateur en lecture seule : aucun fichier du produit touché, aucune commande git qui écrit. Base lue : HEAD `10066b3a1` (branche `lot22/defauts-r60`).
Critères : justesse et respect des règles seulement. Le style et le durcissement hypothétique sont dans OPTIONNEL.

## Bloquant (rouge en CI)

**3f8998a79 (R58 obs.2, légende « Module posé » du plan de pose) : À REPRENDRE.**
- Le correctif annoncé n'est pas dans le code. Le commit ne modifie que la docstring de `planche.py::_entrees_de_legende`.
- La garde est toujours `if contenu == CONTENU_IMPLANTATION and any(pan['modules'] …)` (`planche.py` l.918). `git log 3f8998a79..HEAD -- planche.py` est vide : aucun commit ultérieur ne l'a corrigé.
- Le test ajouté par le même commit, `test_cal172_legende.py::LegendeTest::test_le_plan_de_pose_nomme_ses_modules`, est rouge.
  - Commande : `python scratchpad/run_pure.py <django_core> apps.calepinage.tests.test_cal172_legende` (`django.test` remplacé par un bouchon `unittest`).
  - Sortie : `FAIL: test_le_plan_de_pose_nomme_ses_modules … AssertionError: Lists differ: [] != [('#2e7d32', '#c8e6c9', 'Module posé')]`, puis `Ran 12 tests … FAILED (failures=1)`.
- Le message de commit dit lui-même « NON LANCÉ ». En CI, la suite backend sera rouge.
- Le plan de pose (PDF de l'équipe) dessine toujours les modules sans les nommer en légende : le défaut R58 obs.2 est intact.
- À faire : élargir la garde à `contenu in (CONTENU_IMPLANTATION, CONTENU_POSE)`.

## A — r58

**31cd76de0 (`chaine_pertes.py::_motif_quantile`) : BON AVEC RÉSERVE (gravité moyenne).**
- Les trois fichiers de référence ne portent aucun quantile `None` au motif vide : `contract_samples/calepinage_resultat.json`, `calepinage_simulation.json` et `tests/golden_simulation/cascade_pluriannuelle_casablanca.json`. Le golden est lu par `test_calx196_golden.py` (`ecarts_de_bloc` sur `production.total`) : rien ne passe au rouge.
- `check_api_shapes.py` : exit 0, « OK : 361 endpoint(s) agrege(s) + 447 ressource(s) … 0 dette(s) historique(s) ».
- Réserve 1, l'écran ne montre toujours pas la raison. Les lecteurs du motif ne le lisent que si `total.complete === false` (`estIncomplet`) : `ResultatHeros.jsx::publie` (l.29), `LigneSurLaDuree.jsx` (l.38) et `PanneauProduction.jsx` (l.479-482). `Pourquoi` reçoit `motif` pour P50 seulement, pas pour P75/P90/P95. Sur un résultat complet au P90 `None`, la tuile reste « non calculée » sans raison, et ni l'écran ni un lecteur d'écran ne lit le nouveau motif. L'obs.6 n'est donc pas corrigée à l'écran.
- Réserve 2, un appelant client non nommé dans le commit. `rapport/synthese.py::_quantile` passe `total['p90_kwh_motif']` à `_valeur` hors état incomplet. Le rapport d'étude (PDF client), ligne P90 de la Synthèse, imprime désormais le commentaire `bankable`. Venant de `incertitude.py::_motif_de_refus`, c'est une consigne d'installateur : « … aucune incertitude n'a été saisie pour cette société … Renseignez « … » dans les réglages de simulation, avec sa source. » Le texte client change et le commit ne le dit pas, contre la règle du brief lot 22 « dire EN TÊTE si un texte/chiffre client change ».
- Réserve 3. Le commentaire `bankable` du cas « aucune production » (« Aucune production n'a été simulée … ») peut s'afficher à côté d'un P50 de 0 publié, ce qui se contredit.

**8382dc872 (`roofPro11` « Panneaux qui tiennent ») : BON AVEC RÉSERVE (mineure).**
- `optimizer.ts::tiennentSurPan` et V8 (`estimatorBrainV8.ts` l.175 : `placedCount = pack.northFacing ? 0 : …`) donnent la même valeur : 0 sur un pan nord dans les deux moteurs.
- Ce 0 veut dire « 0 proposé », pas « 0 physiquement possible ». `layoutEditor.ts::enterFreeMode` n'a pas de garde nord, et « Ajouter un panneau » existe.
- Le mode libre du site public sur un pan nord n'a pas été vérifié en rendu.

**cb9b1c85c : BON.**

**bab952985 (« N valeurs appliquées » dans le pied) : BON.** Le diff déplace seulement le `<p role="status">` dans le pied `acal405-pied`. Aucune logique n'est touchée.

**0ca53c078 (« ouvrir » décollé de la colonne État) : BON.** Le diff ne change que des classes (`pr-5`, `gap-x-3`, `min-w-0`, `flex-none`). Le rendu réel n'a pas été vu.

## B — r77

**81568572f (`format.js::formatEcartPct` / `ecartEstNul`, 100,0 %) : BON.** `node --test src/lib/format.test.mjs` : 25 pass, 0 fail.

**e0a6e56e5 (`GraphiqueMensuel.helpers.js::echelle`) : BON AVEC RÉSERVE (mineure).**
- Les axes sont justes pour 734, 1 020, 99, 2 600 et 0, rejoués avec `scratchpad/ech.mjs`.
- Pour un maximum de 7, le pas est fractionnaire. Les étiquettes `formatNumber(pas*k,{decimals:0})` s'écrivent alors 0/3/5/8 : des graduations arrondies qui ne tombent pas sur la grille.

**73dc1e0e0 : BON.** La carte ne se tait pas à tort quand il n'y a pas de simulation.

**927c36de9 (`BandeauProvenanceProduction.jsx`) : BON AVEC RÉSERVE (mineure).**
- Quand la lecture échoue, `{!(enLecture && !data) && <DevisAnnonce …/>}` affiche quand même la ligne de conception.
- `error` n'est pas lu, et `errorMessage: 'Provenance de la production indisponible.'` n'est jamais montré. L'utilisateur voit une ligne partielle, sans dire que la provenance a échoué.

**d8e7e5c05 (ACAL995, motif servi quand il n'y a pas d'écart à une autre taille) : BON.**
- Les clés `ecart_devis_motif` et `devis_lie_reference` sont servies : `services/ecart_devis.py` l.79, et la note `acal1915_note` du contrat `calepinage_resultat.json`.
- Elles sont reprises mot pour mot, sans aucun chiffre.

**5f7373892 (poste « non compté », cause repliée) : BON.** Le libellé est inchangé et le motif reste servi tel quel dans un `<details>`.

## C — r52

**8142eac59 (refus « Générer le devis » amené dans la vue, « Régler ») : BON AVEC RÉSERVE (mineure).**
- La destination est la même pour tous les contrôles. Le lien est `lienEtape(calepinageId,'electrique')`, soit `?onglet=verdict-electrique` d'après `parcoursGuide.js::ETAPES` et `ESSENTIELS`, et le test vérifie ce href.
- Cet onglet affiche le verdict servi par le même agrégateur `electrique.py::verdict_publiable` / `_rapport_publication`. Chaque contrôle rouge du refus y est donc listé : conception, norme, raccordement, terre, tronçons, affectation, polystring, micro-onduleurs, déclassement, architecture.
- Réserve. Les motifs d'affectation imposée (`_motifs_de_l_affectation`) se règlent dans l'onglet `affectation`, qui appartient à l'étape Panneaux (`ETAPES`). « Régler » y mène à un détour, pas à l'endroit du réglage. Je n'ai pas vérifié si `VerdictElectrique.jsx` relie chaque motif à sa saisie.
- « Passer outre » est intact : le diff ne touche pas le bloc `bloquage.derogationPossible && (peutDeroger ? …)` (l.804-828), et `peutDeroger` vient toujours de `detail.permissions.peut_deroger` (l.272).

**cea171ffe (`deposerImage.js` `motifVide`, ACAL726) : BON.** Le message est vrai pour les deux causes.

**dd8a5b5b2 (`cartesGuide.js`, description du Schéma) : BON.** La carte promet moins, sans rien inventer.

**4d79fa3db (`CarteDevisCree.jsx` en `cal-bouton-or`) : BON.** `.cal-coque .cal-bouton-or` existe (`50-coque-atelier.css` l.162). La carte est rendue par `BoutonDevis` sous `AtelierPanneaux` (coque).

**e49eb1556 (aperçu du Schéma par `sldPdf`) : BON.**
- `ApercuDocument.jsx` ne charge le PDF que pour la carte CHOISIE (`ColonneDocuments` : `choisie` = la carte cliquée, sinon la première prête, sinon la première).
- Requêtes à l'ouverture : avant, 1 requête si `plan_pose` est prête (son PDF), 0 sinon. Après, inchangé quand `plan_pose` est prête. Quand `plan_pose` n'est pas prête et que le Schéma l'est, on passe de 0 à 1 `sldPdf` (une génération serveur à chaque montage, sans cache).
- Il n'y a pas de rafale : une seule requête par carte choisie.
- Refus : `.catch(() => dire(null))` remet le modèle de page. `OPTIONS_TELECHARGEMENT` porte `suppressErrorToast: true`, donc aucun toast. Le test R52 « schéma refusé à l'aperçu » le vérifie.

## Tests front exécutés (cette session)
- Passe 1 : `npx vitest run` sur BoutonDevis, PanneauDocuments, BandeauProvenanceProduction, EtapeResultats, EtapePanneaux et ReglagesSimulation.
  - Résultat : `Test Files 1 failed | 5 passed (6) ; Tests 3 failed | 538 passed (541)`.
  - Les 3 échecs sont dans ReglagesSimulation : `findByTestId('acal405-valeur-b0_iam')` introuvable (×2), et un délai de 20 s dépassé sur « enregistrer la norme ».
- Passe 2, ReglagesSimulation seul : `Tests 4 failed | 82 passed (86)`.
  - Ce sont d'AUTRES tests (« valeur déjà en place … ouvrir souligné », « ligne Saisir », « POST puis relit », norme), sauf le test de la norme, qui échoue aux deux passes.
  - Le jeu d'échecs change d'une passe à l'autre : ce sont des attentes de chargement instables, pas une régression déterministe.
  - Les diffs bab952985 et 0ca53c078 ne touchent que des classes et le placement d'un `<p>`.
  - Les journaux d'autres sessions dans le scratchpad (`base-405-defaut.txt`) montrent le même genre d'échecs sur la base. Ce n'est pas une preuve de ma main.
  - Je n'ai pas exécuté ce fichier sur le parent des commits.
- Passe 2 des fichiers à chargement (BandeauProvenanceProduction, EtapeResultats, EtapePanneaux, BoutonDevis, PanneauDocuments) : `Test Files 5 passed (5) ; Tests 455 passed (455)`.
- `node --test src/lib/format.test.mjs` : 25 pass, 0 fail.

## Non couvert
- Aucun rendu réel (ni navigateur, ni PDF).
- Le test `apps/web` `optimizer.test.ts` n'a pas été lancé.
- `test_acal_completude_simulation` n'a pas pu être importé hors Django (`core.champs_stricts` dépend de `django.db`) : je l'ai seulement lu.
- La suite backend complète n'a pas été lancée.
- Je n'ai pas vérifié si VerdictElectrique relie chaque motif à sa saisie.

## OPTIONNEL
- 8142eac59 : `role="alert"` est posé sur tout le cadre, qui contient le champ de motif et le bouton « Passer outre ». Un lecteur d'écran relit donc tout le cadre. Annoncer seulement `detail` + la liste serait plus sobre.
- 81568572f : un `total_pct` non arrondi servi tel quel n'est pas couvert par un test.
- e49eb1556 : `sldPdf` est relancé à chaque remontage de la carte choisie (`key={choisie.cle}`), sans mémoire. On pourrait mettre en cache les octets par calepinage.
- d8e7e5c05 : « Le devis lié DEV-… : Écart au devis non calculé : … » contient deux deux-points à la suite.
