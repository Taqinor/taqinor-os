# Critique de la lane `ci-shard0` (lot 22) — cinq commits figés

Critique en lecture seule, 06/12/2026. Lecture par `git show <sha>` et `git show 48f62539a:<chemin>` ;
harnais Python/Node purs dans `C:/Users/kasri/AppData/Local/Temp/claude/s/966809459046/scratchpad/shard0crit/`
(`h.py`, `run.mjs`). Django absent : aucun test Django lancé.
Journal CI : `.../scratchpad/ci1635c/s0.log`, lignes 29455 à 29580 (cinq FAIL, dont le cliquet).

## Verdicts

| sha | Question | Verdict |
|---|---|---|
| c1ac3c7df | Le produit devait changer (littéral interdit) | ok (un écart sub-micrométrique, FACULTATIF) |
| e388eec29 | Le test devait changer (D-ACAL-228) | ok |
| 6bc06522c | Le test devait changer (ACAL378) | ok |
| 5b7cbe63f | Le produit devait changer (D-ACAL-246) | ok |
| 48f62539a | Le produit (frontière, cliquet) | ok |

Aucun constat JUSTESSE ni RÈGLE.

## 1. c1ac3c7df — `services/fixation.py::_positions_appuis` + `poseSurfaces.ts::positionsAppuis`

- Garde CALX359 : `h.py` reproduit `test_aucune_constante_hors_0_1_2` sur `48f62539a:.../fixation.py` → `intrus new: []`.
  Aucune constante déplacée : le diff ne touche aucun import, `math.isclose` garde ses tolérances par défaut
  (`fixation.py:211`). Le test n'est pas contourné.
- Nombre de poteaux, ancien (`c1ac3c7df^`) et nouveau, fonctions extraites par ast (`python h.py`) :
  R69 12×9 au pas de 3 : 14/14 ; premier point répété en fin : 14/14 ; dernier point à 3 cm du premier : 14/14 ;
  deux points à 2 cm : 14/14 ; pas 2,5 : 17/17 ; 20 000 polygones aléatoires (coordonnées à 2, 3 ou 6 décimales) : 0 écart.
- Écart réel : un périmètre qui dépasse un multiple du pas de 5e-8 à 1e-6 m (`perim 42+5e-08` … `42+1e-06`) donne
  ancien 14, nouveau 15 : `isclose` (rel_tol=1e-9, donc 4,2e-8 m pour 42 m) ne reconnaît plus un écart de
  1e-6 m que l'ancienne tolérance absolue reconnaissait. Même chose pour un périmètre de moins de 1 µm (0 → 1).
  Ces écarts sont à l'échelle du dixième de micromètre et ne viennent que de coordonnées arrondies vers 1e-7 ;
  aucun cas sur 20 000 contours tirés au hasard. → FACULTATIF (le commit dit « aucun écart » : c'est vrai sur ses
  échantillons, pas partout).
- Jumeau TS (Node 24, fonction extraite du vrai `poseSurfaces.ts` à `48f62539a`, `node run.mjs`) : mêmes comptes que
  Python sur les 21 cas nommés (y compris la bande 5e-8 à 1e-6, où les deux comptent 15) et 0 écart sur 4 000 cas
  aléatoires. `memeLongueur` (`poseSurfaces.ts:895`) = `abs(a-b) <= 1e-9 × max(|a|,|b|)`, la définition de
  `math.isclose` avec `abs_tol=0`.

## 2. e388eec29 — `ventes/tests/test_acal_lire_layout_modeles.py::test_module_inconnu_refuse_en_le_nommant`

- La phrase vient de `ventes/domain/geometrie.py:562` (`constat_module_du_pan_introuvable`) et `:728-731`
  (`refus_sans_suite`), lue par `refus_des_pans` (`:866`). Les cinq fragments du test sont dans la phrase que la CI
  a imprimée (`s0.log`, FAIL n° 2). Les caractères sont identiques (« U+00AB puis espace simple », vérifié par
  script dans le source et dans le test). `assertNotIn('p999')` rend le test plus strict.
- Le refus est-il moins utile ? Non : `p999` n'est déclaré dans aucun `modules[]`, il n'a donc pas de libellé à
  montrer. Le pan est nommé (« Pan « B » ») et le champ où agir aussi (« Module du pan »). L'identifiant n'apprenait
  rien à l'utilisateur. Le test devait changer.

## 3. 6bc06522c — `test_calx297_rapport_etude.py::AutoconsommationTest::test_douze_lignes_mensuelles`

- Rendu : `rapport/autoconsommation.py:101-114` produit une ligne par entrée de `par_mois`, première cellule
  `_mois_libelle(m['mois'], langue)` (`rapport/production.py:135`). La page CI (FAIL n° 3) montre bien Janvier à
  Décembre.
- Le nouveau test peut-il échouer ? Mutations sur la page CI exacte (script inline) : page CI → OK ; ligne « Mai »
  retirée → `FAIL count Mai=0` ; Mars et Avril inversés → `FAIL ordre` ; décalage d'un mois → `FAIL count Janvier=0`.
  Le test n'est pas inoffensif, et il est plus strict que l'ancien (compte exact et ordre).

## 4. 5b7cbe63f — `rapport/pompage.py::_RESERVES`, `documents/libelles_document.py:416`

- D-ACAL-246 (`docs/audits/decisions.yml:7478`, réponse `ecran_seulement`) : la réserve sur le variateur ne va pas
  dans le PDF client. `_RESERVES` reprend `('aucun variateur du catalogue', '', '')` (`pompage.py:125`), soit
  exactement l'état d'avant `0fce82dcb` (`git show 0fce82dcb^:…/pompage.py`, ligne 124). Harnais ast sur
  `_avertissement_lisible` : `'' ''` en français comme en anglais.
- Ce que lit le client, cas par cas (`pompage.py::_bloc_materiel`, `:239-244`) :
  - un variateur est retenu → FR « Variateur : <nom> » et « Variateur insuffisant : non » ; EN « Drive: <name> » et
    « Insufficient drive: no ». La valeur est toujours « non »/« no » : le serveur stocke `'insuffisant': False` en dur
    (`views/pompage.py:474`, depuis `bcb2ac5b4`, la création ; `contract_samples/calepinage_pompage.json:59,165`).
  - aucun variateur assez puissant → `variateur_servi` reste vide, donc aucune ligne variateur. La réserve est omise
    et la pompe apparaît seule, sans un mot, en FR comme en EN. C'est ce que tranche D-ACAL-246.
  - « oui »/« yes » n'est atteignable qu'avec un résultat stocké forgé à la main. Aucun code serveur ne l'écrit.
  - Le libellé « Variateur insuffisant » existait déjà avant `c04adf9b2` (`c04adf9b2^:…/pompage.py:74`) ; l'anglais
    « Insufficient drive » ne fait que s'aligner sur le français. Ce n'est pas un détour pour tromper la garde.
- Écran du vendeur : l'avertissement est toujours ajouté (`views/pompage.py:476-480`) et servi
  (`'avertissements'`, `:606`), puis rendu par `PompagePanel.jsx:730-736`.
- Le test n'est pas affaibli. Les mots interdits de `0fce82dcb^:…/test_calx297_rapport_etude.py:542-545` (7 mots)
  sont tous là, et quatre s'ajoutent (« Un variateur adapté », « A suitable drive », « variateurs proposés »,
  « drives offered »). La note revient dans `NOTES_CATALOGUE`, vérifiée vide dans les deux langues.

## 5. 48f62539a — `tasks.py` → `services/layout.py::porte_de_la_tache_qui_simule`

- Même comportement : la fonction rend les mêmes objets (`tache_qui_simule_la_pose`, `SimulationEnCours`,
  `MESSAGE_SIMULATION_EN_COURS`, `layout.py:936-941`). L'import reste paresseux, à l'appel, comme avant dans
  `tasks.py`. Pas de cycle au chargement : les imports de tête de `layout.py` (lignes 31-39) sont
  stdlib, `core.conflit_etat` et `core.events`, rien de `tasks`.
  `except porte.SimulationEnCours` attrape la même classe.
- Frontière : calepinage lit ventes par `apps.ventes.services`, une porte permise ; `layout.py` l'importait déjà
  (`:629`, `:837`, `:920`). La dépendance est regroupée, ce n'est pas un détour.
- État de l'arbre (HEAD contient 48f62539a : `git merge-base --is-ancestor` → vrai) :
  `PYTHONIOENCODING=utf-8 python scripts/check_services_appeles.py` → « OK : 1082 fonction(s)… aucune NOUVELLE
  sans appelant » ; `lint-imports` → « Contracts: 22 kept, 0 broken » ; le cliquet
  `test_imports_croises_ventes.py`, lancé par `runpy` sans Django → 5 tests OK.

## FACULTATIF

- F1 (c1ac3c7df) : la bande 5e-8 à 1e-6 m au-dessus d'un multiple du pas compte un poteau de plus qu'avant, à
  quelques dixièmes de micromètre du premier. Une tolérance absolue saisie ailleurs que dans ce module, ou
  `isclose(..., abs_tol=…)` alimenté par une grandeur nommée, rendrait l'ancien comportement à l'identique.
- F2 (5b7cbe63f) : la ligne « Variateur insuffisant : non » / « Insufficient drive: no » vaut toujours « non ». Elle
  n'informe pas le client, et rien dans `_bloc_materiel` ne l'empêche d'imprimer « oui » si une donnée stockée le
  portait un jour. Une piste : retirer la ligne du PDF client.

## Non couvert

Tests Django, Vitest et eslint non lancés. Le PDF pompage du devis (`apps/ventes/domain/pompage.py:1706`,
`MOTIF_VARIATEUR_CATALOGUE`) n'est pas examiné (hors des cinq commits).

A REPRENDRE: AUCUN
