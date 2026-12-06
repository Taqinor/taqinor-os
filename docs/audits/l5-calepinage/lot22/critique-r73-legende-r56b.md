# Critique des plis defauts-r73 / reprise-legende / defauts-r56b / gardes (lot 22, 06/12/2026)

Vérificateur en lecture seule : aucun fichier du produit touché, aucune commande git qui écrit. Base lue : `dev-lot22`, HEAD `8f875ed14`. `git merge-base --is-ancestor` confirme que 13282cc30, 2fac176f4, a6fafc091, b2c666918 et 2393c42e5 sont dans HEAD. Les autres commits ont été lus par `git show`.
Critères : justesse et conformité seulement. Le style et le durcissement hypothétique sont dans OPTIONNEL.

Outils lancés :
- Front, les 4 fichiers de test touchés, lancés deux fois : `cd frontend && npx vitest run src/features/calepinage/electrique/VerdictElectrique.test.jsx src/features/calepinage/BoutonDevis.test.jsx src/features/calepinage/production/PanneauProduction.test.jsx src/features/calepinage/Ombriere.test.jsx`.
  - Passe 1 : `Test Files 4 passed (4) / Tests 295 passed (295) / exit 0`.
  - Passe 2 : la même chose.
- `npx eslint` sur les 7 sources et les 4 tests front touchés : `eslint rc=0`, aucune sortie.
- Python : `python -m flake8 --max-line-length 120` et `python -m py_compile` sur `planche.py`, `rapport/synthese.py`, `documents/libelles_document.py`, `test_cal172_legende.py`, `test_calx297_rapport_etude.py`, `ventes/tests/test_acal_ligne_par_modele.py`, `test_services_layout.py` et `test_calx188_batterie.py`. Résultat : `flake8 rc=0`, `py_compile rc=0`.
- Rejeu pur (stub unittest, `scratchpad/run_pure.py`) : `python run_pure.py . apps.calepinage.tests.test_cal172_legende`, deux passes. Sortie : `test_le_plan_de_pose_nomme_ses_modules ... ok`, `test_un_pan_existant_seul_n_a_pas_d_entree_verte ... ok`, `Ran 13 tests ... OK`.
- Pas lancés :
  - Les tests serveur hors `test_cal172_legende`. Django est absent ici : `test_calx188_batterie` s'arrête sur `ModuleNotFoundError: No module named 'django.db'` (via `core/champs_stricts.py`), et `test_cal211_plan_pose` sur `No module named 'rest_framework'` (via `core/conflit_etat.py`).
  - Les tests `apps/web` (`roofPro11QuoteFirstSizing.test.ts`, `cadrageToit.test.ts`) : non lancé.

## Bloquant (rouge en CI)

Aucun rouge identifié dans ce que j'ai pu lancer : vitest, eslint, flake8, py_compile et cal172 sont verts. Les modules serveur et `apps/web` ne sont pas couverts (voir plus haut).

## 13282cc30 — câblage périmé quand la pose change (EtapeElectrique) : À REPRENDRE

Le comptage est juste. Le défaut est un message faux avant l'hydratation.

- **Message faux avant l'hydratation.** `EtapeElectrique.jsx` l.263-265 :
  `poseVivante = usePoseVivante(typeof builderApi?.serializeLayout === 'function', builderApi)` puis `perime = typeof panneauxServis === 'number' && poseVivante != null && poseVivante.panneaux !== panneauxServis`.
  - Aucune garde d'hydratation. Le jumeau `atelier/coque/CoqueAtelier.jsx` l.345-347 en a une : `documentLisible = Boolean(builderApiCoque) && enregistrement?.hydratee === true // jamais avant l'hydratation (ACAL311)`.
  - `usePoseVivante` lit tout de suite (`constructeur.js` l.74 et l.81). `lirePoseDocument` renvoie `totalPose(serializeLayout())`. Pour un layout objet sans zone posée, `totalPose` (`surfacePose.js` l.291-320) renvoie `{panneaux: 0}` et non `null`.
  - `onApiReady` arrive avant l'hydratation (`ToitureDesign.jsx` l.298, relevé plus tôt). D'ici la relecture suivante (minuteur `PERIODE_DOCUMENT_MS`), l'écran affiche donc « La pose a changé (0 panneau) : le câblage ci-dessous date d’avant » (l.350). En même temps, il masque « Prêt à envoyer ? », la pastille, l'onduleur et les couleurs de chaînes (l.188, l.192, l.267, l.363).
  - Un clic sur « Recalculer » dans cette fenêtre est refusé par `enregistrerAvant` (scène non hydratée). L'écran affiche alors « Pose non enregistrée : le câblage n’a pas été recalculé. », un second message faux. Il n'y a aucune perte de donnée.
  - Établi par lecture, non rejoué dans un navigateur.
- **À faire :** activer `usePoseVivante` (ou `perime`) seulement après l'hydratation, comme CoqueAtelier. Ajouter un test : avant l'hydratation, `serializeLayout` est vide et `cal-elec-pose-changee` est absent.
- **Trous du comptage seul (réserve, limite assumée) :**
  - Un pan déplacé à nombre égal garde le câblage ancien affiché sans bandeau.
  - Sans chaîne (`chainage` absent, micro-onduleurs), `perime` vaut toujours faux, ce qui est sans effet.
  - Le front compte `geometry.count` plus `engine.modules` des surfaces. Le serveur `_pans_poses` compte `geometry.panels` puis `count` puis `result.count`. Les pans existants sont comptés des deux côtés. Je n'ai pas trouvé d'écart dans le cas courant.
- **« Recalculer » enregistre la pose (réserve).** Il appelle `enregistrerAvant({silencieux: true, sansDevis: true})`, comme les jumeaux `AffectationChaines.jsx` l.125 et `PanneauProduction.jsx` l.183, donc le comportement est cohérent. Le bouton ne dit pas qu'il enregistre : seul le refus le révèle. Un libellé ou un `title` du type « Enregistrer la pose et recalculer » lèverait l'ambiguïté.

## 2fac176f4 — fermeture du tracé et cadrage à la fermeture : BON

- `terminerLeTrace()` = `terminerCoinEnAttente(); close();` sert au double-clic, au double-tap et au bouton.
  - Avant, le bouton appelait `close(event)`. L'événement, vrai, passait pour `planRejoue` (`roof-tool-pro11.ts` l.2403, `close(planRejoue = false)`). Les retraits de la société étaient alors sautés (`poserRetraitsPuisRecalculer(ctx, recalc, planRejoue)`). Ce défaut est corrigé.
- `go3DView` : `if (opts.chiffrage !== undefined && camera?.cadrerALaFermeture()) return;`. `cadrerALaFermeture` = `cadrerToit(map, sources, { zoomMax: ZOOM_MAX_FERMETURE_ATELIER, ...dernier })`. `cadrerToit` renvoie `false` pendant un tracé (`sources.trace()`), ce qui fait retomber sur le cadrage d'avant.
- Le site public (`opts.chiffrage` indéfini) ne change pas.
- Tests `apps/web` : non lancés.

## a6fafc091 — légende du plan de pose : BON

- **La garde est corrigée.** `planche.py::_entrees_de_legende` prend `neufs = [pan … if pan['modules'] and pan.get('existant') is not True]`. L'entrée verte n'existe que `if contenu in CONTENUS_AVEC_MODULES and neufs`. Rejeu : `Ran 13 tests ... OK` deux fois, dont `test_le_plan_de_pose_nomme_ses_modules ... ok`.
- **La couleur de l'entrée est bien celle du dessin.** `_dessin_des_modules` trace les pans existants en `GRIS_MODULE` et les autres en `VERT_MODULE`. L'entrée verte n'apparaît que s'il existe un pan neuf.
- **Tests et goldens qui comptent la légende.** Aucun golden ne fige cette légende. Aucun test ne fixe un nombre d'entrées qui casserait :
  - `test_cal211_plan_pose::ModulesExistantsTest` compte `<polygon [^>]*stroke="#2e7d32"` == 6. La pastille de légende est un `<rect>`, donc ce compte n'est pas touché.
  - `test_cal171_planche` l.217 utilise `assertGreaterEqual(count('stroke="#2e7d32"'), 2)`.
  - `test_cal171_planche` l.557 ne compte que des `<polygon points=…>`.
  - `test_calx310::test_la_toiture_reste_celle_de_la_planche_sans_module_vert` porte sur `CONTENU_TOITURE` (`plan_cablage.py` l.617), hors de la garde.
  - Risque résiduel non vérifié (Django absent) : une ligne de légende de plus (4,6 mm) sur les feuilles de pose pourrait décaler le bandeau. Le test qui le verrait, `test_cal211::test_aucune_cote_ni_lettre_sur_la_legende_ou_la_rose`, n'a pas pu tourner.
- **« Seulement pour les pans neufs » et `_corps_feuille_surface` sans légende.** Ce n'est pas un défaut de ce commit. `_corps_feuille_surface` appelle `_bandeau_svg(…, {}, …)` : il n'a aucune légende, et c'était déjà le cas avant. C'est une absence, pas une entrée fausse. Voir OPTIONNEL.

## b2c666918 — motif client du quantile (synthèse) : BON

- `synthese.py::motif_client_du_quantile` a trois branches :
  - P50 absent → `syn_quantile_sans_p50` ;
  - P50 ≤ 0 → `syn_quantile_p50_nul` ;
  - `annual_variability` à None → `syn_quantile_sans_incertitude`.
- Ces branches suivent les trois issues de `p50p90.bankable` (l.146-167) : production nulle ou absente → commentaire « Aucune production » ; `sigma_total` à None → `motif_refus` ; sinon les quantiles sont servis.
- Les trois clés existent en français et en anglais.
- Un rapport complet est inchangé : `_valeur` avec une valeur imprime le nombre.
- Le jumeau `rapport/production.py::_valeur_ou_non_publie` imprime un « non publié » nu, sans motif. Il n'y a pas de fuite de consigne. L'incohérence est mineure (OPTIONNEL).

## 2393c42e5 — attentes de `test_acal_ligne_par_modele` : BON

- J'ai lu par AST les constantes de `ventes/domain/geometrie.py` l.707 et l.758. Chaque fragment attendu y figure caractère pour caractère : guillemets U+00AB/U+00BB avec espaces ordinaires (aucun U+00A0), tiret U+2014.
- Fragments les plus stables : `Pan « Toit »`, `Champ au sol « Champ au sol »`, `le module choisi pour ce pan est introuvable`, `« Module du pan »`, `ses 40 modules ne peuvent pas être chiffrés`.
- Fragment le moins stable : `renseignez « Module — puissance (Wc) »`.
- Aucun fragment ne dépend de « Générer le devis ».
- Test non lancé (Django absent).
- Rappel hors commit : `calepinage/services/io_layout.py` l.174 garde l'ancienne phrase « ne figure pas dans « modules » ». C'est la route d'import seulement (`document_du_corps`), pas sync-layout ni sync-devis.

## dd6983225 — « Régler » mène à l'affectation pour les chaînes (BoutonDevis) : BON

- `destinationRegler` traite le domaine « chaines » : `lienManque(id, {onglet: 'affectation'})`, sans `etapeChoisie`. Les autres domaines vont vers `lienEtape(id, 'electrique')` avec `etapeChoisie: true`.
- `AFFECTATION_REFUSEE` existe côté serveur (`electrique.py` l.2662).
- `affectation` est bien un onglet de l'étape Panneaux (`parcoursGuide.js` l.21).
- La réserve de 939e200d4 reste : depuis une autre page (une arrivée), la feuille ne s'ouvre pas.

## 3c191f904 — mes factures ne retaillent plus une pose faite (site public, consumption.ts) : À REPRENDRE

- **Un chiffre faux est montré au client.** `apps/web/src/scripts/roofPro11/consumption.ts` l.439-443 : `const posee = ctx.neededPanels;` puis « … votre pose de ${posee} panneaux est conservée ».
  - `neededPanels` est la cible, pas le nombre posé : `prefill.ts` l.1781 `positiveInt(devis.cible?.panneaux)`, et `optimizer.ts` l.1030/1428/1600 la recalculent depuis le besoin.
  - Sur un toit qui limite la pose, ou après des retraits, la phrase annonce un nombre de panneaux qui n'est pas posé.
  - À faire : lire le nombre posé du pan actif (`result.count` ou `geometry.count`), celui-là même que `poseDejaFaite()` teste.
  - Établi par lecture, non rejoué.
- **Le jumeau retaille encore en silence (réserve, par lecture).** Le champ facture principal `rp9-bill` (`roof-tool-pro11.ts` ~l.3067) remet `neededAuto = true` puis appelle `recalc()`. Ensuite `optimizer.ts::liveResolveFlat` l.1030/1428 réécrit `neededPanels` depuis la facture. Une pose enregistrée peut donc encore être retaillée par ce champ, sans la proposition ajoutée ici.
- **`poseDejaFaite()` (l.401-410).** Il sépare bien une pose tenue dans la session (`poseTenue`) ou relue (`geometrieEnregistree`, `documentRelu`) d'une première visite : au premier passage, la taille suit toujours les factures, donc pas de régression sur ce chemin.
  - Limite : sur un site à plusieurs pans, `capturerGeometrieActive` pose `geometrieEnregistree` en quittant un pan, même si sa pose n'était que proposée par l'outil. Au retour, le texte dit « votre pose » pour une pose que le client n'a pas faite.
- **La proposition à l'ouverture du panneau** est une information exacte, pas une gêne. Après « Ajuster », `consOwnsLock` rend la main aux factures (W83), conformément à la conception.
- Les phrases sont claires et sans jargon.
- Tests `apps/web` non lancés.

## b3c453475 — test du jeton manquant rangé dans `test_services_layout` : BON

- La classe `JetonManquantTest(unittest.TestCase)` est copiée sans changement.
- Imports ajoutés : `unittest`, `from apps.calepinage.services import layout` et `JETON_MANQUANT`.
- Aucun conflit de nom dans le module d'accueil : `grep -n "^class "` donne une seule `JetonManquantTest`, à la l.308.
- Le lanceur Django exécute les `unittest.TestCase`.
- Aucune référence restante au fichier supprimé : un grep de `test_lot22_jeton_manquant` sur `*.py`, `*.md`, `*.yml`, `*.json` et `*.txt` (hors `docs/audits`) ne renvoie rien.

## 5e68d88fb — champs nommés et motifs de blocs rangés dans `test_calx188_batterie` : BON

- Les deux classes sont copiées sans changement. Imports ajoutés : `re`, `unittest`, `autoconsommation, batterie, hors_reseau`, `champs_nommes` et `LIBELLES_*`. Il n'y a pas de doublon.
- Le nom de module `batterie` cohabite avec l'alias déjà présent `bloc` : aucune variable de module `batterie` n'existait avant.
- Les classes `ChampsNommesTest` (l.578) et `MotifsDeBlocsTest` (l.627) sont uniques.
- La chaîne d'import (`etapes/batterie` → `courbe_charge` → `core/champs_stricts` → `django.db`) était déjà celle du module d'accueil. Elle tournera donc sous `manage.py test`.
- Aucune référence restante aux fichiers supprimés (même grep).

## 43299cf9b — Ombriere.test : réponse de `pose()` tirée de l'exemple de contrat : BON

- `exempleContrat('calepinage', 'pose')` lit `apps/calepinage/contract_samples/pose.json`, qui existe. Seul `plans` est surchargé.
- Vert deux fois : `Ombriere.test.jsx` fait partie des 295 tests passés.

## OPTIONNEL

- `planche.py::_corps_feuille_surface` dessine des tables vertes sans aucune légende (`_bandeau_svg(…, {}, …)`), comme avant ce lot.
- L'entrée « existant » ne dit pas « figuré par son centre » quand les modules existants sont dessinés en points.
- `rapport/production.py::_valeur_ou_non_publie` n'a pas de motif, contrairement à la synthèse.
- « n'est pas renseignée » est un peu large quand l'incertitude est refusée parce qu'un réglage est invalide.
- `test_services_layout.py` l.32 : l'import `apps.calepinage.views…` est placé après `apps.ventes…`, hors de l'ordre alphabétique. flake8 ne le signale pas.
