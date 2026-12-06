# Critique — `origin/lot22/compat-materiel` (2 commits, non pliés)

Lecture seule, sur le code de la branche (`git show` / `git archive` dans le scratchpad), jamais sur un résumé.

## Verdicts

| Commit | Objet | Verdict |
|---|---|---|
| `0170ba5ef` | (a) annonce de la configuration supposée + (b) carte « Compatibilité du matériel » jugée sur la pose | **PLIER APRÈS CORRECTION** : F1 (un défaut compté deux fois) ; F2 (la carte et la garde de resynchro rendent deux verdicts sur le même couple), à corriger ou à faire trancher par le fondateur avant le pli. La partie (a) seule est pliable. |
| `5b0b705c4` | (c) démarrage absent de la fiche → repli sur le bas de plage MPPT, plus sur 90 V | **PLIER** : électriquement juste ; aligne ventes sur le cœur et sur la pose. |

Rien ne passe au rouge en CI selon ce que j'ai exécuté (412 SimpleTestCase, dont les 7 nouveaux tests) ni selon ce que j'ai lu (tests DB non exécutés). Aucune référence n'est comparée par un test. Deux références deviennent fausses en texte : les lignes à réaligner sont plus bas, et c'est du texte uniquement.

## Constats bloquants

### F1 — un seul défaut de chaîne est compté deux fois au rail, à la pastille, à l'assistant et au devis (`0170ba5ef`, partie b)

- `apps/calepinage/services/pret_a_envoyer.py::_compatibilite_de_la_pose` (branche, l. 1134-1179) lit **les mêmes** verdicts servis que les lignes de détail :
  - `_tension_froid` (l. 439, code `voc_cold_under_vmax`) ;
  - `_tension_chaud` (l. 473, `vmp_hot_over_mppt_min`) ;
  - `_courant_entree` (l. 416, `courant_par_entree_mppt`).

  Un refus fait passer la ligne de détail en `bloquant`/`a_regler` (l. 432 et 453). Il fait **aussi** passer `compatibilite_equipements` en `a_regler`, avec la valeur « Incompatible » ou « Compatible sous réserve » et la cause « Pose relue : <la même phrase> » (l. 1166-1171 et 1223-1234).
- `agreger` (l. 1276-1277) additionne les deux lignes. `points_a_regler` (l. 1299) sert ce compte au rail Électrique, à la pastille, au titre du Verdict, au résumé de l'assistant et au devis. Résultat : 2 points pour 1 problème.
- Cela viole la règle N4 (lot 11) que `_verdict_electrique` / `_ligne_detaillant` (l. 339-389) applique déjà : « un motif que l'une des autres lignes détaille n'est PAS compté une seconde fois ». `_ligne_detaillant` ne connaît pas `compatibilite_equipements`, et `controle_compatibilite` est un producteur séparé (`PRODUCTEURS_ELECTRIQUE`, l. 1285) : aucun dédoublonnage ne s'applique.
- Avant la branche, le balayage pouvait déjà refuser le même défaut physique. Le double compte existait donc parfois. Il devient **certain par construction**, puisque la carte relit désormais le verdict même de la ligne de détail.
- Les 5 nouveaux tests de `CompatibiliteTest` appellent `controle_compatibilite` seul. Aucun ne passe par `agreger` : ils ne peuvent pas voir ce défaut.
- **Correction minimale** : dans `_compatibilite_de_la_pose`, ne pas retenir comme refus les codes déjà portés par une ligne de détail (`voc_cold_under_vmax`, `vmp_hot_over_mppt_min`, `courant_par_entree_mppt`). Pour ces codes, rendre un état `info` « Jugé sur la pose : voir <libellé de la ligne> ». Garder `vmp_cold_under_mppt_max` comme seul refus propre à la carte : il n'a pas de ligne de détail. Ajouter un test via `agreger(..., PRODUCTEURS_ELECTRIQUE)` qui vérifie que `nombre_a_regler + nombre_bloquants == 1` pour un seul refus de courant.

### F2 — même couple, même pose : la carte dit « Compatible », la resynchro du devis refuse (`0170ba5ef`, partie b)

- La carte lit maintenant la pose : `controle_compatibilite` → `_compatibilite_de_la_pose(calepinage) or servis['panneau_onduleur']` (l. 1223-1224).
- La garde de resynchro calepinage → devis lit toujours le balayage. `apps/ventes/domain/composition.py::_refuser_couple_panneau_onduleur_impossible` (l. 1101-1180) appelle `verdict_panneau_onduleur(panneau, onduleur, froid=froid_du_lead(...))`. Si le statut est `incompatible`, elle lève `SyncLayoutError(code=COUPLE_INCOMPATIBLE)` avec « … sont incompatibles … — le devis n'a pas été modifié ». Ce cas est traité dans `apps/calepinage/services/devis.py` vers la l. 1230.
- Le nouveau test `test_pret_a_envoyer.py::CompatibiliteTest::test_pose_reelle_conforme_compatible_meme_si_le_balayage_refuse` (l. 1330) **fige** exactement ce cas : balayage `incompatible` et carte `ok` « Compatible ». L'installateur voit donc une carte verte, puis un refus 409 en resynchronisant.
- Avant la branche, la carte et la garde lisaient le même `verdict_panneau_onduleur` et s'accordaient.
- Le cas reste rare : il demande un écart entre le froid du lead et la température de la pose, ou entre la fenêtre de la fiche et celle de la pose. La partie (c) en réduit déjà une cause. Mais le test montre qu'il est voulu et accepté.
- **Deux sorties possibles (décision fondateur)** :
  - (i) la garde lit les verdicts de chaîne de la pose quand une pose chaînée existe, ce qui donne une seule vérité ;
  - (ii) la carte reste `a_regler` quand le balayage est `incompatible`, avec la cause « la resynchro du devis refusera ce couple : <raison> ».

  Dans les deux cas, réécrire le test de la l. 1330.

## Réponses aux questions

### Q1 — la correction (c) est-elle électriquement juste ?

Oui.
- `apps/ventes/compatibilites.py::verdict_panneau_onduleur` (branche) contient :
  ```python
  inv = {**DEFAULT_INVERTER_WINDOW, **fenetre}
  if 'v_min' not in fenetre:
      inv['v_min'] = inv['v_mppt_min']
  ```
- C'est **le même repli** que le cœur, `core/electrique/types.py::SpecOnduleur.tension_demarrage_v` (l. 336 : `v_demarrage_v` None → `mppt_v_min`), utilisé par `core/electrique/chaines.py::concevoir_chaines` (`longueur_min = max(min_par_mppt, min_par_demarrage)`).
- La valeur vient de la même fiche. Le repli est permissif quand le démarrage réel est au-dessus du bas MPPT. Il est conservateur sur un autre point : on compare la Vmp à chaud, alors que l'onduleur démarre sur la Voc. 90 V fixe ne correspondait à aucun appareil.
- Effet réel : la correction ne change un verdict que pour une fiche **sans** `v_demarrage` **et** avec `mppt_v_min < 90 V`, par exemple un micro-onduleur de 16-60 V. Au-dessus, la borne de 90 V est déjà couverte par le contrôle MPPT. Le catalogue amorcé a des bas MPPT de 90 à 200 V, et 6 fiches donnent un démarrage.

Lecteurs du seuil de démarrage après la branche :

| Lecteur | Démarrage absent ⇒ |
|---|---|
| `ventes/compatibilites.py::verdict_panneau_onduleur` (fiches produit, composition, garde resynchro, `compatibilite_du_materiel`) | `mppt_v_min` (**changé par (c)**) |
| `ventes/electrical_service.py` l. 521 (`v_demarrage_v=(… or None)`) → cœur | `mppt_v_min` |
| `calepinage/services/chaines.py` l. 536 (`SpecOnduleur`, démarrage optionnel) ; étiqueté `demarrage_source='bas_de_plage_mppt'` dans `tensions_chaines.py` l. 41 | `mppt_v_min` |
| `ventes/solar_design.py::string_design`, via `domain/catalogue.py::_paires_par_conception` / `paires_mppt_du_champ` | 90 V (`DEFAULT_INVERTER_WINDOW['v_min']`, passé explicitement par `_entree_electrique_du_dict`) : c'est un **compte de paires de câble DC** (mètres au devis), pas un verdict |
| `solar_design.match_inverter` (`_window_for`, l. 784) | 90 V ; aucun appelant en production (tests seulement) |
| `etapes/mppt.py` l. 138 | 0, valeur indicative seulement |

- Avant (c), il y avait **deux** verdicts de démarrage : ventes à 90 V, pose et cœur à `mppt_v_min`. Après (c), les verdicts s'accordent. Seul le compte de paires DC de `string_design` peut encore différer, et seulement pour une fiche sans démarrage avec `mppt_v_min < 90`. C'est un écart **antérieur à la branche**, pas une régression.
- Réconciliation minimale (suite, hors pli) : `_entree_electrique_du_dict` passe `v_demarrage_v=None` quand la fenêtre vient d'une fiche sans démarrage. Il faut alors réaligner `test_solar_design.py` l. 2038-2041, qui fige la fenêtre fusionnée par défaut.
- Retirer le commit (c) ? **Non.**

### Q2 — qui lit le texte ajouté par (a) ?

Aucun client.
- Lecteurs de `verdict_panneau_onduleur().raisons` :
  - `domain/composition_residentielle.py` l. 78, 807, 858 → `etude_params.dimensionnement.*.avertissements` (écran du générateur) ;
  - `domain/composition_imposee.py` l. 509 (`AutoDevisError`) ;
  - `domain/composition.py` l. 1165 (409 de resynchro, écran installateur) ;
  - `compatibilites.py` l. 644 et 660 (fiche produit) ;
  - `selectors_calepinage.py` l. 733 (carte calepinage) ;
  - avertissements de resynchro de `taille_assistant`.
- Côté client : le PDF (`quote_engine`) ne lit que `avertissements_internes`, `public_views` les retire, `apps/ventes/public/*.py` et `legacy_etude` ne contiennent aucun « avertissement », et le front ne lit `.raisons` que sur des écrans internes.
- Verdict : le texte de (a) est **interne et juste**. Ses chiffres (nombre, chaînes, températures) sont ceux que le balayage a réellement supposés. Pas de phrase à imposer.
- Texte calculé sur la branche pour le couple de l'exemple (Huawei 10KTL-M1, `_panneau_710`, froid=None), verdict `reserve` :
  `configuration supposée, aucune pose relue (16 panneaux en 1 chaîne de 16 panneaux, -5,0 °C par grand froid, 70,0 °C par forte chaleur) — entrée MPPT 1 : Imp 17,6 A > courant d'entrée admissible 13,5 A : ce panneau ne convient pas à cet onduleur — ÉCRÊTAGE permanent, prendre un onduleur à entrées plus larges`

### Q3 — références et tests qui figent l'ancien texte ou l'ancien verdict

**Tests**
- Exécutés et verts (7 nouveaux inclus) :
  - `manage.py test apps.ventes.tests.test_pvcompat_verdicts.VerdictPanneauOnduleurTest apps.calepinage.tests.test_pret_a_envoyer.CompatibiliteTest` → `Ran 20 tests … OK` ;
  - 412 SimpleTestCase sur 18 modules voisins → un seul échec, `CiblesDuReglerTest.test_toute_cible_servie_est_un_onglet_du_registre_ou_une_route` (« registre des onglets introuvable : front absent de ce montage »). C'est un artefact de mon export, qui ne contient pas `frontend/`. Il ne vient pas de la branche.
- Lus seulement (tests DB, pas de Postgres) :
  - `test_pv18_sync_layout::test_couple_impossible_refuse_avec_les_chiffres_des_fiches` fait des `assertIn` sur '25 panneaux', '18,6 A', '17,0 A' et le geste. Le préfixe de (a) les laisse présents, donc **vert attendu**.
  - `test_pvcompat_verdicts` l. 725, 785 et 919 font des `assertIn` sur 'INCOMPATIBLE' / 'à vérifier' : **vert attendu**.
  - `test_acal_resync_annonce` l. 665 construit l'erreur à la main, donc il n'est pas touché.
  - Aucune égalité stricte sur une `raisons[0]` préfixée n'a été trouvée par grep.
- Aucun test identifié qui passerait au rouge.

**Références** (non touchées par la branche : `git diff HEAD origin/lot22/compat-materiel --stat -- apps/*/contract_samples` est vide). Seuls des textes changent, aucune clé ni aucune forme. `test_conception_lead.py` l. 182 ne lit que les clés, et `_forme_du_contrat` ne lit que les clés de `codes_produits`.

1. `backend/django_core/apps/ventes/contract_samples/etude_horaire.json`, lignes **364, 377, 489, 502, 667 et 680**. Ce sont les `avertissements_sans` et `avertissements` `[0]` de `tableau[0]`, `recommandation` et `recommandation_avec`.
   - Avant :
     `"Couple Panneau Canadien Solar 710W / Onduleur réseau Huawei 10kW Triphasé à vérifier : entrée MPPT 1 : 1 chaînes en parallèle → Imp cumulé 17,6 A > courant d'entrée admissible 13,5 A (Isc cumulé 18,6 A) — ÉCRÊTAGE permanent, répartir une chaîne par entrée MPPT ou prendre un onduleur à entrées plus larges."`
   - Après :
     `"Couple Panneau Canadien Solar 710W / Onduleur réseau Huawei 10kW Triphasé à vérifier : configuration supposée, aucune pose relue (16 panneaux en 1 chaîne de 16 panneaux, -5,0 °C par grand froid, 70,0 °C par forte chaleur) — entrée MPPT 1 : Imp 17,6 A > courant d'entrée admissible 13,5 A : ce panneau ne convient pas à cet onduleur — ÉCRÊTAGE permanent, prendre un onduleur à entrées plus larges."`
   - Les chiffres 17,6 A et 13,5 A ne bougent pas. L'exemple était **déjà** en retard sur la formulation du cœur à HEAD (« 1 chaînes en parallèle », « (Isc cumulé 18,6 A) », « répartir une chaîne… ») avant la branche. La partie (c) ne change pas ce verdict (bas MPPT 140 > 90).
2. `backend/django_core/apps/calepinage/contract_samples/calepinage_pret_a_envoyer.json`, ligne **29**.
   - Avant :
     `"compatibilite_equipements": "ACAL906 (lit apps/ventes/selectors_calepinage.py::compatibilite_du_materiel)"`
   - Après :
     `"compatibilite_equipements": "ACAL906 (panneau ↔ onduleur : verdicts de chaîne de la pose, resultat.electrique.verdicts ; sans pose chaînée, en micro-onduleurs, et batterie ↔ onduleur : lit apps/ventes/selectors_calepinage.py::compatibilite_du_materiel)"`

### Q4 — partie (b) : verdicts périmés, double compte, « Fiche incomplète »

- **Périmés : non.** `_resultat` → `resultat_servi` → `resultat_calepinage` recalcule `electrique.verdicts` en direct depuis la conception courante à chaque lecture. Le résultat n'est mémorisé que le temps d'un `agreger` (`_LECTURE`).
- **Compté deux fois : oui** (voir F1). `vmp_cold_under_mppt_max` n'a pas de ligne de détail : lui n'est compté qu'une fois.
- **« Fiche incomplète » nomme le champ en clair : oui.** Le libellé vient de `calepinage/services/chaines.py::CHAMPS_ONDULEUR`, par exemple « tension DC maximale absolue ». Les 4 clés de `_CHAMP_DU_VERDICT_DE_CHAINE` (`v_max_abs`, `mppt_v_max`, `mppt_v_min`, `i_max_mppt_a`) y existent. L'état est `info`, donc non compté, et `_tension_froid`, `_courant_entree` et `_non_calcule` le disent déjà en `info` : pas de double compte ici.
- Une règle substituée par les optimiseurs (`source` posée, `conforme` None) n'est ni un refus ni un manque : c'est correct. Le régime micro (`MOTIF_MICRO_SEUL`) retombe sur ventes : c'est correct.

### Q5 — les nouveaux tests

- Les 7 nouveaux tests s'importent et passent. Comptés : 5 dans `CompatibiliteTest`, 2 dans `VerdictPanneauOnduleurTest`. Ils vérifient le comportement (statut, valeur, cause, geste, cible ; préfixe annoncé ; repli sur le bas MPPT), pas seulement une forme.
- Ils ont deux angles morts :
  - aucun ne passe par `agreger`, ce qui a laissé passer F1 ;
  - `test_pose_reelle_conforme_compatible_meme_si_le_balayage_refuse` fige F2.
- `flake8 --max-line-length 120` (7.4.1) sur les 4 fichiers de la branche : sortie 0. `python -m py_compile` sur les 4 : OK.
- Frontière entre apps : `calepinage` importe `apps.ventes.selectors`, `core.electrique.types` et `.chaines` locaux, jamais `ventes.models` ni `ventes.views`. `lint-imports` n'a pas été exécuté.

## Non couvert

- Tests DB (`TestCase` / `TransactionTestCase`) : pas de Postgres. Leur verdict « vert » vient de la lecture des assertions seulement.
- `lint-imports` (contrats import-linter) non exécuté.
- Rendu front de l'état « Fiche incomplète » et de la cause « Pose relue : … » (aucun écran ouvert).
- Pas de rejeu sur la pile réelle (calepinage 78 ou autre).

## Optionnel (style, robustesse, non bloquant)

- Le message 409 de resynchro dira par exemple « 25 panneaux … sont incompatibles … : configuration supposée, aucune pose relue (8 panneaux en 1 chaîne de 8 panneaux, …) ». C'est vrai, mais l'installateur peut s'y perdre. On peut retirer l'annonce de `raisons[0]` dans ce chemin, ou dire « jugé sur une configuration supposée ».
- Le `detail` ventes ne dit pas que la tension de démarrage n'a pas été lue sur la fiche (repli sur le bas MPPT). La pose l'étiquette déjà (`demarrage_source='bas_de_plage_mppt'`) : ventes pourrait faire de même.
- La cause « Pose relue : » joint plusieurs refus par « ; ». Elle reste lisible, mais répète la phrase des lignes de détail. F1 la rendrait de toute façon redondante.
