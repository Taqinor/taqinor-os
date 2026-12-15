# Critique adverse — cloud/serveur-liste-devis (d19e18d5fb), tâche ACAL2085

Vérificateur en lecture seule. Aucune référence de devis, aucun montant, aucun nom de client ici :
les lignes sont désignées R1..R25 (plan de semis de `crit-ld/scripts/crit_liste.py::PLAN`).

Arbres d'expérience (copies `git archive`, worktree de la lane NON touché, `git status` propre à d19e18d5fb) :
- `crit-ld/ref` = origin/main 19b2535bc8 ;
- `crit-ld/ld3` = `git merge-tree --write-tree` origin/main + origin/lot25/liste-devis-3 (arbre 9d29aea82e) ;
- `crit-ld/l25` = origin/lot25/liste-devis-3 seul ;
- `crit-ld/branche` = cloud/serveur-liste-devis.
Base : `test_erp_critique2085`, modèle RAPIDE (`settings_rapide`), `--keepdb`, sans `--parallel`.
Note : la merge-base de la branche avec main est d194537e62 (= wt-base), pas origin/main ; la branche n'a
pas été remise sur main. Mes comparaisons de liste prennent origin/main comme référence.

## Point 1 — le cas qui compte : OK
Commande : `CRIT_SORTIE=out/{ref,branche}.json python manage.py test crit_liste.Dump` sur chaque arbre, puis
`comparer_crit.py out/ref.json out/branche.json drapeaux`.
- Semis : profil de départ appliqué (16 clés), simulations RÉELLES de R1 (deux options) et R2 (une option)
  avec météo rejouée hors ligne, copies fraîches R10-R19, variante R3.
- Drapeaux (sans montant), identiques ref/branche (« drapeaux identiques ref/branche : True ») : 13 brouillons
  `contrat_perime=false`, `total_complete=true`, `base_source=calepinage_enregistre`, kWc simulé = kWc document
  (R1, R2, R3, R10-R19). R4 « lignes du devis différentes du calepinage » ; R5 archivé « aucune simulation » ;
  R6 « simulation périmée » ; R8/R9 « aucune base rangée au bloc horaire ».
- **Résultat : 25 lignes, 3730 champs, 0 ligne en écart.** Requêtes : 218 (ref) contre 146 (branche).
- Contre-épreuve (`CRIT_NEUTRE=1`, `_servi_du_brouillon` -> None) : 10 lignes changent, en ref comme en
  branche (R1, R3, R10-R17, toutes à deux options), champs `comparaison_options.roi.{eco_a_ann, eco_s_ann,
  prod_kwh, prod_kwh_avec, prod_kwh_sans, roi_a, roi_s}`. Donc la ligne à deux options est bien nourrie par la
  pose et ne change pas. Les lignes à une option (R2, R18, R19) ne lisent pas la pose en liste, dès la référence.

## Point 2 — cas de bord : DIVERGENCE PROUVÉE (chemin léger contre chemin complet)
Commande : `CRIT_BORDS=out/bords.jsonl python manage.py test crit_liste.Bords` sur `crit-ld/branche`
(TestCase annulé ; le chemin complet = `selectors_devis.productible_seul` remplacé par `nullcontext`,
exactement comme `test_o`). 12 tests OK. Comparaison au niveau contrat / base / motif ET page de 25 lignes.

| Cas | contrat, base, motif égaux ? | page : écarts |
|---|---|---|
| témoin R1-R8 (frais, mono, variante, kWc différent R4, archivé R5, périmé R6, jamais simulé R7, envoyé R8) | oui | 0 |
| variante retenue | oui | 0 |
| variante au layout modifié (périmé des deux côtés) | oui | 0 |
| devis V2 re-lié (26 lignes) | oui (V1 et V2) | 0 |
| calepinage d'une autre société | oui (None) | 0 |
| simulation en cours | oui | 0 |
| deux empreintes (conception rangée divergente) | oui | 0 |
| températures invalides | oui (contrat None) | 0 |
| protections / terre illisibles | oui | 0 |
| document illisible R11 (`zones` illisible) | oui (périmé) | 0 |
| document illisible R12 (`roof_layout` = liste) | NON : complet AttributeError -> « calepinage illisible » ; léger -> périmé « simulation périmée » ; base None des deux côtés | 0 |
| `plafond_kwc_par_onduleur='12,5'` écrit hors validateur (R16) | NON : complet ValueError -> base None « calepinage illisible » ; léger -> base `calepinage_enregistre` | **R16 : 7 champs `comparaison_options.roi.*`** |
| mécanisme : une étape sautée lève (RuntimeError injectée dans `bloc_conception`) | NON | **10 lignes à deux options, 7 champs `roi.*` chacune** |

Mécanisme : `ventes/horaire/productible_pose.py:205-208` attrape toute exception du chemin et rend
`(None, 'calepinage illisible')`, la ville sert. Le chemin complet passe par `resultat_calepinage`
(`electrique.py:1871` appelle `_plafond_modules`, qui fait `float(plafond_kwc)` en `electrique.py:3038` sans
garde) ; le chemin léger `electrique.py:2038::production_servie_seule` saute ces étapes, donc ne lève pas, et
sert la pose. Le DÉTAIL (chemin complet) affiche alors d'autres `roi.*` que la LISTE pour le même devis.
Atteignabilité : la valeur R16 est refusée par le validateur d'écriture (`calepinage/champs_entree.py::_positif`),
donc il faut une donnée ancienne ou écrite hors API ; présence d'une telle donnée en production NON vérifiée.
Le cas « mécanisme » (toute future panne d'une étape sautée) est atteignable par construction.
Seule `TemperaturesInvalides` est reproduite par `selectors_devis.py:144::_servi_pour_le_contrat`.

## Point 3 — le détail et le PDF ne changent pas : OK
- Grep des appelants (non-test, `crit-ld/branche`) : `productible_seul` n'est ouvert que par
  `ventes/horaire/productible_pose.py:143::productible_de_liste`, lui-même appelé seulement par
  `ventes/serializers.py:658-660::DevisSerializer._display` sous `self.parent is not None`.
  Les usages hors liste de `DevisSerializer` (devis_cycle, devis_edition, devis_facturation) instancient un
  sérialiseur simple, `parent` None -> chemin complet.
- Espion (`crit-ld/scripts/crit_espion.py::Espion`, branche, base RAPIDE) sur `_servi_pour_le_contrat` :
  liste 200, 13 appels, 13 légers / 0 complet ; détail 200, 1 appel complet ; `/devis/<pk>/proposal/`
  1 appel complet, 0 léger (réponse 500 dans cet environnement : rendu/stockage du PDF absent ; la lecture de
  la pose est faite avant) ; seconde liste 13 légers.
- Après les requêtes : `_PRODUCTIBLE_SEUL` = False, mémoire `_LIGNES` = None, `request_cache.is_active()` = False.
- État de module : `_PRODUCTIBLE_SEUL`, `_LIGNES` sont des contextvars remis dans `finally` ; le vivier passe par
  `core/request_cache.py::memoize` (contextvar à durée de vie d'une requête, clé `('ventes.vivier', pk société,
  génération)`), hors requête il recalcule ; `_GENERATION_VIVIER` est un simple compteur. Aucun cache inter-requêtes
  ni inter-sociétés trouvé.

## Point 4 — `test_aucune_hausse` et `test_l` sur trois arbres
`test_aucune_hausse` (pur AST, sans base ; `python -I -m unittest discover -p test_imports_croises_ventes.py`) :
- (a) référence origin/main : OK, ventes->calepinage 25 / plafond 25. Merge-base d194537e62 : 25 aussi.
- (l25) lot25 seul : 26. (b) ld3 : FAIL « 26 fichiers … (plafond 25) ». (c) branche : FAIL, même message.
- Fichier en trop (diff des listes ref/ld3) : `apps/ventes/views/devis.py`, import
  `from apps.calepinage.selectors import lignes_lues_une_fois` en `views/devis.py:378`, apporté par le commit lot25
  a0f7a0acc3 (inclus dans la branche). ACAL2085 lui-même n'ajoute aucun fichier (ld3 = branche = 26).
- Le rapport de la lane dit « 26 … sur la référence » : FAUX contre origin/main et contre la merge-base (25).
  Fusionner la branche rend ce test rouge sur main.
`test_l_empreinte_de_la_conception_ne_relit_plus_la_ligne` (base RAPIDE) :
- (a) référence : le test n'existe pas (ajouté par lot25 58ba73ffea).
- l25 seul : FAIL « 0 not greater than or equal to 1 » ; (b) ld3 : même FAIL ; (c) branche : même FAIL.
- Donc rouge dès lot25, pas introduit par ACAL2085. Cause non établie (`_empreinte_des_entrees` n'est pas appelée
  par `resultat_servi(pivot)` dans ce montage) ; dépendance à la base RAPIDE non exclue, non rejoué sur base MIGRÉE.

## Point 5 — budget de requêtes (constat)
Regroupement par table de la page de 25 lignes (`out/branche.json`, `out/ref.json`), 13 lignes lisent la pose :
| table | ref | branche | forme |
|---|---|---|---|
| calepinage_parametrescalepinage | 26 | 26 | 26 requêtes IDENTIQUES (1 distincte), 2 par ligne conçue |
| authentication_company | 13 | 13 | 13 identiques (1 distincte) |
| parametres_companyprofile | 15 | 15 | 2 distinctes |
| parametres_tariffsettings | 14 | 14 | 2 distinctes |
| records_attachment | 13 | 13 | fichier météo du calepinage, 12 distinctes |
| calepinage_calepinage (+variante) | 24 | 24 | ligne du calepinage par devis |
| ventes_devis | 66 | 19 | relecture du devis par id |
| ventes_lignedevis | 25 | 12 | 11 relectures par devis malgré la lecture groupée IN |
| ventes_conceptionlead | 12 | 0 | supprimé par la branche |
Les 8 par ligne conçue : réglages calepinage x2, société, profil, barème, pièce jointe météo, calepinage, devis
(le docstring de `test_o` le dit aussi). Supprimables sans changer un chiffre (constat, non essayé) : les 5 lectures
par société identiques (réglages x2, société, profil, barème) se mémorisent par requête ; les relectures
`ventes_lignedevis` par devis alors qu'elles sont préchargées. Le compte reste LINÉAIRE en nombre de lignes conçues.

## Point 6 — `test_n` et `test_o` : vrais tests, rien d'affaibli
- `git diff origin/main...cloud/serveur-liste-devis` sur calx390, yopsb13, test_composition_source_unique :
  0 ligne retirée (ajouts purs) ; aucun budget existant relevé.
- `test_o` : compare TOUS les champs de la page à 5 et à 25 lignes contre le chemin complet, exige
  `resultat_calepinage` jamais appelé, moins de requêtes, et `<= BORNE_PAR_LIGNE_CONCUE` (8) par ligne conçue.
  Mutant de la lane (`listedevis/mutant.log`) : « AssertionError: 5 != 0 : la liste publie le résultat entier ».
  Sur la référence il est rouge par ImportError (`productible_seul` absent).
- `test_n` : égalité clé à clé `production_servie_seule` == projection de `resultat_servi`, et contrat égal avec et
  sans le bloc. Rejoué sur la branche (RAPIDE) : `test_n` ok, `test_o` ok.
- Limite : aucun des deux ne sème une donnée qui fait lever une étape sautée ; ils ne voient donc pas la divergence
  du point 2.

## Point 7 — temps de la page de 25 lignes
Commande : 10 passes alternées ref/branche, `CRIT_PASSES=1 CRIT_MESURE=out/mesure.jsonl python manage.py test
crit_liste.Mesure` (une page à blanc puis une page chronométrée, client API Django en processus, 25 lignes dont 13
conçues, réglages et matériel simulés, base RAPIDE, machine partagée).
- référence (origin/main) : médiane 0,760 s (min 0,622, max 0,989) ;
- branche : médiane 0,576 s (min 0,489, max 0,759) ; 10 passes sur 10 plus rapides que la passe ref voisine.
- « < 2 s » est atteint DANS CE MONTAGE, et déjà par la référence. Ce n'est PAS la production : ni base MIGRÉE
  volumineuse, ni réseau, ni gunicorn/proxy, ni données réelles ; la mesure ne prouve pas le seuil en production.

## Verdicts
- ACAL2085 = PARTIELLE : liste plus légère et égale au chemin complet sur données valides, détail/PDF intacts,
  test rouge d'abord et mutant présents ; MAIS (1) la liste diverge du détail quand une étape sautée lève (point 2),
  (2) la branche livre un `test_aucune_hausse` rouge (import lot25 `views/devis.py:378`), (3) `test_l` rouge,
  (4) « < 2 s » vrai en local (médiane 0,576 s) mais déjà vrai sur la référence (0,760 s) et non prouvé en production.
- « aucun chiffre servi ne change » = RÉFUTÉ (champs `comparaison_options.roi.{eco_a_ann, eco_s_ann, prod_kwh,
  prod_kwh_avec, prod_kwh_sans, roi_a, roi_s}`) dans le cas où la publication complète lève ; PROUVÉ sur les 25
  lignes de données valides et les 9 autres cas de bord.

Non couvert : base MIGRÉE, PVGIS réel (refusé par le proxy des deux côtés), endpoint public `proposal/<token>/`
(n'utilise pas `DevisSerializer` ; non exercé), mémoire partagée des documents JSON décodés entre appelants d'une
même requête.

A REPRENDRE:
1. apps/calepinage/selectors_devis.py:144 (`_servi_pour_le_contrat`) / apps/calepinage/services/electrique.py:2038
   (`production_servie_seule`) : rendre au chemin léger le même refus que le chemin complet quand une étape de
   publication sautée lève (au minimum le plafond illisible de `electrique.py:3038`), ou faire tomber le chemin
   complet de la même façon ; ajouter à `test_o` un cas semé qui lève et exiger l'égalité.
2. apps/ventes/views/devis.py:378 (commit lot25 a0f7a0acc3) : passer par une porte déjà importée ou justifier et
   relever `PLAFONDS[('ventes','calepinage')]` dans apps/calepinage/tests/test_imports_croises_ventes.py ; corriger
   le rapport de la lane (26 n'est pas sur la référence).
3. apps/calepinage/tests/test_calx390_budgets_requetes.py::test_l_empreinte_de_la_conception_ne_relit_plus_la_ligne :
   rouge dès lot25 ; établir la cause et le rendre vert (ou le rejouer sur base MIGRÉE).
