# Vérification des preuves en direct R14 et R15 (lot 19-d) — 2026-12-05

Vérificateur indépendant, en lecture seule. Repo : worktree `calepinage-l5-lot-11-22be67`. Code servi par la pile : main 555d628df (en-tête de R15).
Traces jugées :
- `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R14.md`
- `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R15.md`

Sorties et captures ouvertes sous `C:/dev/taqinor-pile-revue/tmp/preuves/R14|R15/`. Les textes des tâches viennent de `docs/plans/PLAN_AUDIT_*.md` (CALEPINAGE, TRANSVERSE, CHANTIERS, DEPLOY).

Règle appliquée : D-ACAL-183. Chaque clause du « fini quand » doit être soit vue à l'écran ou dans la sortie servie (capture, plus une valeur qui prouve la clause), soit couverte par un test NOMMÉ. Le test nommé ne compte que si la clause n'est pas rejouable à l'écran : je l'ai trouvé par Grep et j'ai lu ses assertions. Une clause rejouable mais non jouée rend la tâche PAS COCHABLE, et le geste exact à faire est donné.

**AUCUN TEST N'A ÉTÉ EXÉCUTÉ PAR MOI.** Les tests cités existent (Grep), et j'ai lu leurs assertions quand je les cite comme couverture. Qu'ils passent n'est PAS vérifié.

## Synthèse

| id | verdict | clause par clause | manque / geste exact |
|---|---|---|---|
| ACAL595 | **COCHABLE** | **Fini quand :** « `GET comparer/` donne, pour chaque variante, le module désigné par ses pans (libellé, puissance, cotes) ou « mixte » ».<br>**Vu dans** `R14/ACAL595_a.out` et `ACAL595_b.out` : `"module":{"id":"produit-1165","libelle":"Panneau Canadien Solar 715W","pmax_wc":715,"longueur_mm":2384,"largeur_mm":1303…}` et `"module":{"mixte":true…}` (1 occurrence par fichier). | **La ligne de la trace R14 est FAUSSE.** Elle décrit la section « Autoconsommation et batterie » du rapport de 424, et non `comparer/`. Elle doit être réécrite pour citer `ACAL595_a.out` et `ACAL595_b.out` avant de cocher. |
| ACAL757 | **COCHABLE** | **Fini quand :** le rapport imprime d'après l'exemple du contrat ; un résultat sans courbe dit pourquoi.<br>**Lu sur 381** (`rapport_381.txt`, aligné sur `res381.json` et `757_381_resultats.txt`) : taux, bilan, mois, groupes de batterie.<br>**Lu sur 242** (`rapport_242.txt`) : le plafond et la phrase « autre installation ».<br>**Lu sur 396** (`rapport_396.txt`) : « Aucune courbe horaire … ne sont PAS publiés … », aucun taux imprimé.<br>Test : `test_calx297_rapport_etude.py::AutoconsommationTest`. | — |
| ACAL668 | **COCHABLE** | **Fini quand :** « le technicien ne tape plus que la mesure ».<br>**Vu sur** `R15/U6_reprendre.png` : « Chaîne 2 — 3 modules » choisie, bouton « Reprendre les valeurs du calepinage », Voc attendu 145.5, Isc attendu 18.64, Pmax attendu 2145, texte « Valeurs attendues d'après le calepinage, à confirmer. », les trois champs « mesuré » vides. L'écran est atteint par Jalons & gates puis la fiche de recette.<br>**Hors fini quand** (bouton masqué, échec serveur) : tests `ChantierGateTimelineRecette.test.jsx`, cas « chantier sans calepinage retenu : le bouton est masqué » et « échec serveur : message sous le bouton ». Les assertions sont lues : `queryByRole(... ).toBeNull()` et `getByRole('alert')` contenant « n'ont pas pu être lues ». | — |
| ACAL977 | **COCHABLE** | **Fini quand :** « `.header-menu-btn` n'a plus de couleur fixe et reste visible en thème sombre ».<br>**Lu** dans `frontend/src/styles/deploy/12-progression-mobile.css` l.41 : `color: var(--foreground)`.<br>**Vu** dans `R15/ACAL977.out` : `{"color":"rgb(231, 236, 246)","display":"flex","theme":"dark|dark","fg":"#e7ecf6"}`. La capture `U10_977_iphone_sombre.png` montre un ☰ blanc net sur la barre sombre.<br>Test `frontend/src/mobile-foundation.test.mjs` « ACAL977: .header-menu-btn suit le thème… ». Assertions lues : `assert.match(corps, /color:\s*var\(--foreground\)/)` et `doesNotMatch(/color:\s*#/)`. | Le WebKit était émulé : on n'a pas vu un iPhone réel. |
| ACAL667 | PAS COCHABLE | **Fini quand :** « rend 495 V pour une chaîne de 10 modules à Voc 49,5 V ».<br>**Vu seulement** le cas 3 modules × 48,5 V = 145,5 V (`R15/ACAL667_va.out`, HTTP 200, sources nommées, `corrigee` vrai ou faux, Isc `null` avec son motif). Cela prouve la multiplication, mais pas la valeur de la clause.<br>**Ce cas est rejouable :** D-ACAL-182 permet de modifier le catalogue et `stock/serializers_fiche_technique.py` le permet. Le test nommé ne suffit donc pas (`tests_cal245_bloc_calepinage.py::ValeursAttenduesRecetteTest::test_calepinage_retenu_dix_modules_rend_495_v`, assertion `voc_attendu_v == 495.0`). | **Geste :**<br>1. Mettre `voc_v` = 49,5 sur la fiche du module « Canadien Solar 715W » (ou d'un module copié).<br>2. Sur une copie de 473, poser 10 modules en UNE chaîne, retenir la variante, générer le devis et l'accepter, puis créer le chantier et sa fiche de recette.<br>3. Appeler `GET installations/recettes-commissioning/<id>/valeurs-attendues/` et lire `voc_attendu_v: 495.0`.<br>**En plus** (Then, hors fini quand) : appeler la même route sur une fiche de recette du chantier 27 (sans calepinage) pour lire `chaines: []` et le `motif`. |
| ACAL902 | PAS COCHABLE | **Fini quand :** « /aide/lexique définit ces quatre termes en une phrase ».<br>**Lu dans le code :** `frontend/src/pages/aide/LexiquePage.jsx::TERMES` l.43 (Isc), l.57 (Ratio DC/AC), l.65 (Vmp) et l.66 (Voc). Les textes sont identiques à ceux cités par R15, en une phrase et sans chiffre.<br>**Pas sur la capture.** Les textes cités par la trace viennent d'un `console.log` de `u10.mjs` qui n'a pas été conservé (aucun fichier `.out`). La capture `U10_lexique_Voc.png` montre la recherche GLOBALE du bandeau (« Aucun résultat pour « Voc » ») et la liste ouverte sur « Albédo … Devis ». Aucune des quatre entrées n'y est visible. | **Geste :** sur `/aide/lexique`, taper « Voc » dans le champ « Rechercher un terme… » de la page (et non dans la recherche globale), puis capturer. Faire de même pour « Vmp », « Isc » et « DC/AC ». |
| ACAL831 | PAS COCHABLE | **Vu :** `enregistre:true` et `pompage_dernier` stocké (`R14/ACAL831_a.out`).<br>**Non joué :** « sans rien écrire sur un calepinage verrouillé ». Cette clause est rejouable : le calepinage 473 est lié au devis 705, qui est accepté. | **Geste :** faire un POST `calepinages/473/pompage/` complet. Lire le refus mot pour mot, puis le `resultat` stocké, inchangé (aucun `pompage_dernier`). |
| ACAL834 | PAS COCHABLE | **Fini quand :** « le PDF l'imprime telle que servie après un POST `pompage/` ».<br>**Vu :** absence sans enregistrement et présence après (`rapport_250`). La pompe, le variateur et les volumes n'étaient pas servis (volumes nuls), donc le rendu complet n'est pas vu. | **Geste :** donner à une pompe du catalogue une courbe et un prix (D-ACAL-182), faire le POST complet, ouvrir `rapport-etude.pdf` et confronter la section à la réponse du POST. |
| ACAL901 | PAS COCHABLE | **Fini quand :** « une incompatibilité déclarée rend un verdict avec ses raisons et un matériel inconnu rend « inconnu » ».<br>**Vu :** ok et « sous réserve » (`901.json`, `h2.mjs`). « Non vérifiable : matériel non désigné » est vu, mais c'est le court-circuit de `pret_a_envoyer.py::controle_compatibilite` l.1095-1100, qui s'applique avant le sélecteur : ce n'est pas le statut `inconnu`.<br>**Non vus :** `incompatible` et `inconnu` servis par `ventes/selectors_calepinage.py::compatibilite_du_materiel`. Les tests nommés de `test_compatibilite_materiel_servie.py` simulent `verdict_panneau_onduleur` par un mock. | **Geste :** par `stock/serializers_fiche_technique.py`, baisser la tension DC maximale de l'onduleur de 381 sous le Voc de chaîne, pour obtenir « Incompatible » avec sa raison. Vider la fiche du module, pour obtenir « Non vérifiable ». Lire `pret-a-envoyer`. |
| ACAL811 | PAS COCHABLE | **Fini quand :** 21 modules en rouge avec la longueur max ; sans fiche complète, la ligne dit quoi saisir.<br>**Vu :** seulement `non_verifiable` (`811_s21.png`). | **Geste :** créer un variateur (fiche `variateur_pompage`) et une pompe tarifée, choisir 21 modules en série, puis capturer « Hors fenêtre » en rouge avec la longueur max. |
| ACAL711 | PAS COCHABLE | Aucun `mismatch_ombrage.entree` n'est vu. La clause est rejouable. | **Geste :** calculer l'ombre dans le navigateur sur un calepinage à deux pans, lancer la simulation, puis lire `entree.chaines[]` (`bornes`, `ecart_bornes_pct`, `modules_ombres`) pour les deux pans. |
| ACAL712 | PAS COCHABLE | La carte « chaîne touchée » n'est pas vue. Seule l'absence de carte sans ombre est vue (`rapport_381.txt`). | **Geste :** le même que pour ACAL711, puis capturer la carte. |
| ACAL597 | PAS COCHABLE | **Vu** (`U3b_jalons.png`) : les deux lignes de chaîne viennent après les 8 étapes, cases vides.<br>**Non vus :** la ligne « Système de fixation » (aucune fixation retenue sur 473) et le cochage. L'ordre des chaînes est aussi en cause (défaut 2). | **Geste :** retenir un système de fixation sur une copie, générer le devis, l'accepter, créer un chantier NEUF, puis capturer la check-list. |
| ACAL588 | PAS COCHABLE | **Fini quand :** rend le SVG d'un projet retenu, ou `svg: None` avec le motif nommé.<br>Le SVG n'a jamais été obtenu. Le motif servi est un faux positif (défaut 1). | Corriger le défaut 1, puis rejouer `GET installations/chantiers/29/plan-pose/`. |
| ACAL589 | PAS COCHABLE | `U9_b_plan_en_ligne.png` : l'onglet « Plan » montre seulement « La conception a changé depuis l'acceptation du devis… ». On n'a vu ni plan en ligne ni plan hors ligne. | Même dépendance que ACAL588. |

## Défauts annoncés : réels ? cause

### 1. ACAL588/589 : l'onglet Plan dit toujours « La conception a changé… »

**Verdict : RÉEL, cause trouvée dans le code. Je ne l'ai pas confirmée sur les données de 705, car je n'ai pas ouvert de shell.**

La comparaison se fait dans `backend/django_core/apps/calepinage/selectors_chantier.py::plan_pose_svg_pour_devis` (l.34-39) :

```python
if (source == SOURCE_DEVIS_ACCEPTE
        and empreinte_document(document) != empreinte_document(calepinage.roof_layout)):
```

- `document` vaut `Devis.roof_layout`, figé à l'acceptation (`asbuilt.py::conception_du_chantier` → `ventes/selectors.py::instantane_accepte_en_vigueur`).
- Ce `Devis.roof_layout` est écrit par `ventes/domain/creation_calepinage.py::_calepinage_range` (appelé l.1210 depuis `build_devis_from_layout`). Celui-ci y AJOUTE `_pans_geometry` (l.117) dès que la toiture a des pans, puis `CLE_DESIGNATIONS = '_designations'` (l.119, rempli par la resynchronisation l.1270).
- Ces clés privées ne vont jamais dans la conception du calepinage (`calepinage/services/creation.py::_sans_cles_privees`).
- `calepinage/services/layout.py::empreinte_document` (l.143) ne retire que `CLES_VOLATILES` (l.60-66), et pas les clés `_`. À l'inverse, l'empreinte imprimée `ventes/domain/geometrie.py::layout_hash` ne retient que `CLES_IMPRIMEES`.
- **Conséquence :** les deux empreintes diffèrent toujours. Tout chantier issu d'un devis généré depuis un calepinage à pans reçoit `svg: None` et ce motif. Les clients concernés sont les chefs d'équipe, en ligne comme hors ligne.

**Code jumeau touché de la même façon :** `calepinage/selectors.py` l.868-871 (re-liaison d'un devis remplacé). Il rend `None`, à tort.

**Pourquoi les tests ne le voient pas :** `test_acal_retenir_conception.py::PlanDePoseDuDevisTest::test_conception_inchangee_depuis_l_acceptation_rend_le_svg` passe `conception=(calepinage.roof_layout, SOURCE_DEVIS_ACCEPTE)`, c'est-à-dire le MÊME dict, sans clé `_`. Le cas réel n'est jamais testé.

**Pour confirmer :** comparer les clés de `Devis(705).roof_layout` à celles de `Calepinage(473).roof_layout` (seules `_pans_geometry` et `_designations` doivent différer).

### 2. La check-list montre « Chaîne 2 » au-dessus de « Chaîne 1 »

**Verdict : RÉEL** (`R15/U3b_jalons.png` : Chaîne 2 « du n°4 au n°6 », puis Chaîne 1 « du n°1 au n°3 »).

L'affichage ne trie pas :
- `installations/checklist_calepinage.py::items_de_pose` donne des `ordre` croissants dans l'ordre des points ;
- `installations/models_chantier.py::ChantierChecklistItem.Meta.ordering = ['ordre','id']`.

**Cause probable :** `calepinage/selectors_chantier.py::points_de_controle_pose` (l.154-160) construit `par_chaine` dans l'ordre d'insertion de `electrique.affectation`, sans tri. Sa docstring le dit : « l'ordre est celui de l'affectation publiée, jamais retrié ». Or `calepinage/services/chaines.py::affectation` émet ses lignes par pan, puis par rang, et `_rangs_par_groupe` / `_ordre_du_motif` peuvent placer la chaîne 2 en premier.

Je n'ai pas lu l'affectation stockée de 473 (pas de shell). Le texte d'ACAL597 attend « Chaîne 1 puis les suivantes », mais le code suit ACAL596 (ordre de l'affectation) : c'est une question au fondateur.

### 3. Pompage : verdict en jaune très pâle

**Verdict : RÉEL** (`R14/811_s21.png`, carte blanche en thème clair).

Cause : `frontend/src/features/calepinage/pompage/PompagePanel.jsx`.
- `text-amber-200` est utilisé l.141, l.384, l.412 (`VerdictChaines`, état « À vérifier ») et l.460, ainsi que l.666 (avertissements).
- `ETAT_CHAINE` (l.395-398) emploie aussi `text-emerald-300` et `text-red-300`. Ces couleurs sont pâles sur fond blanc, et le futur rouge « Hors fenêtre » d'ACAL811 le sera aussi.
- Ces teintes sont faites pour un fond sombre, et il n'existe pas de variante pour le thème clair.

## Observations

- ACAL668 : l'Isc attendu de 18.64 A pour un module de 715 W ne figure pas dans la fiche montrée. Il est servi tel quel par le serveur et n'est pas arrondi par l'écran : c'est conforme à la clause « un nombre tapé n'est jamais arrondi ».
- ACAL977 : on n'a pas vu le thème clair (« la couleur reste celle d'aujourd'hui »), qui est une clause Then hors du fini quand.
- R14, objets créés : la trace dit « aucune modification du catalogue ». C'est pourtant D-ACAL-182 qui permettait de jouer 811, 834 et 901.

## Liste exacte des ids COCHABLE (sans écart), avec les tests nommés à citer

- **ACAL595** (`preuves-R14.md`, ligne à réécrire pour citer `ACAL595_a.out` et `ACAL595_b.out`). Aucun test requis : la clause est vue dans la sortie servie.
- **ACAL757** (`preuves-R14.md`) : `backend/django_core/apps/calepinage/tests/test_calx297_rapport_etude.py::AutoconsommationTest`.
- **ACAL668** (`preuves-R15.md`) : `frontend/src/pages/installations/ChantierGateTimelineRecette.test.jsx`, cas « reprise des valeurs : trois champs remplis, mesures vides », « chantier sans calepinage retenu : le bouton est masqué » et « échec serveur : message sous le bouton ».
- **ACAL977** (`preuves-R15.md`) : `frontend/src/mobile-foundation.test.mjs`, cas « ACAL977: .header-menu-btn suit le thème (aucune couleur littérale : var(--foreground)) ».

Aucun de ces tests n'a été exécuté par moi.

## Questions au fondateur

1. Dans la check-list du chantier, les chaînes doivent-elles être listées par numéro (Chaîne 1, puis 2…) ou dans l'ordre des modules du dessin ?
