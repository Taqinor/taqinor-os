# Critique de la lane `lot24/simulation-en-cours` (ACAL1501, constat O-7 côté serveur)

Branche jugée : `origin/lot24/simulation-en-cours`, tête `caf28e2d0` (commits utiles `452eaa5f9` constat, `9b788f12c` code ;
`c4d36cea3` fusion de main ; `caf28e2d0` commit vide de décision). `origin/main` est ancêtre de la branche
(`git merge-base --is-ancestor` : vrai). Lecture par `git fetch -q origin`, `git diff origin/main...B`, `git show B:<chemin>`,
`git archive B` dans le bloc-notes ; aucun checkout, aucun fichier du produit modifié. `B` = `origin/lot24/simulation-en-cours`.
(Fichier écrit dans le worktree `fervent-shirley-2390e9` : l'écriture dans `suspicious-pasteur-9b857a` est refusée par la garde
des worktrees de cette session.)

Note de cadrage : dans `docs/plans/PLAN_AUDIT_CALEPINAGE.md:1899`, ACAL1501 est la tâche « la production d'une pose inchangée ne
change plus à la réouverture ». O-7 est le défaut qui empêche de la cocher (`lot22/verdicts-R85.md`, « ACAL1501 : non cochable
(défaut O-7) » : `GET resultat/` sert `simulation_perimee` vrai avec `en_cours` faux et `job_id` nul pendant ~2 min). Cette lane ne
traite que la partie serveur d'O-7. La partie écran est sur `origin/lot24/etats-simulation`, que je n'ai pas jugée ici.

Diff (`git diff --stat origin/main...B`, partie backend) : `calepinage/services/layout.py` +10, `calepinage/services/simulation_auto.py`
+47/-2, `calepinage/tests/test_calx5_simulation.py` +90, `ventes/conception/receivers.py` +20, `ventes/services.py` +9. Aucune migration.

## Bloquant

Aucun.

## (1) Les affirmations, une par une, contre le code

| Affirmation | Verdict | Preuve |
|---|---|---|
| Un marqueur `calepinage:simulation_auto:<pk>` est rangé au départ avec un jeton | ok | `simulation_auto.py::_lancer`, branche `par_le_moteur` : `_emettre_pose_enregistree(...)` puis `transaction.on_commit(lambda: _ranger_le_travail_du_moteur(calepinage, empreinte))`. `_ranger_le_travail_du_moteur` écrit `{hash_entree, job_id: None, jeton_moteur}` via `cache_tenant.set(company_id, _cle_marqueur(...), timeout=DUREE_MARQUEUR_S)` (24 h). |
| « En cours » n'est vrai que si la relance porte ce jeton et la même empreinte | ok (avec la limite F1) | `_travail_du_moteur_en_cours` exige `marqueur['jeton_moteur']`, `marqueur['hash_entree'] == empreinte`, puis `jeton_de_la_relance_du_moteur(calepinage) == marqueur['jeton_moteur']`. Le jeton vient de `receivers.jeton_de_la_relance`, qui ne le rend que pour l'état `en_file` ou `en_cours`. |
| Le marqueur de ventes est retiré dans le `finally` de `executer_relance` | ok, déjà présent avant la lane | `receivers.py::executer_relance` : `finally: if jeton: _liberer(cle, jeton)`. `_liberer` supprime le marqueur seulement si le jeton est le même. |
| Expiration à 600 s | ok, déjà présent avant la lane | `receivers.DUREE_MARQUEUR_S = 600`, écrit dans `mettre_en_file` et rafraîchi par `_prendre` au départ de la tâche. |
| La forme servie ne change pas | ok | `etat_simulation_automatique` rend toujours `dict(rendu, en_cours=…, job_id=…, manquants=…)`. Le test 1 compare ses clés à `contract_samples/calepinage_resultat.json::acal1987_simulation_automatique`. Le chemin d'exception rend `rendu` avant toute lecture de `en_cours`, donc aucun `NameError` possible. |
| Pas de migration | ok | Le diff ne touche aucun fichier `migrations/`. |
| `job_id` reste null sur ce chemin (aveu de la lane) | ok, et le trou se voit à l'écran | Voir (2), onglet Production. |

## (2) Ce que l'écran affiche vraiment

Composants qui lisent `simulation_automatique.en_cours` sur B (`git grep` sous `frontend/src/features/calepinage`, tests exclus) :

- **Étape Panneaux.** C'est là que se trouve l'utilisateur quand il clique « Enregistrer ». Sur B, `EtapePanneaux.jsx:603-606` lit
  seulement `phraseSimulationARefaire(resultat)`, c'est-à-dire `simulation_perimee`. Il ne lit **pas** `en_cours`. Avec cette branche
  seule, la pastille dit donc toujours « Simulation à refaire : … Relancez-la à l'étape Les résultats. ». Le correctif de serveur
  n'y change rien. La lecture de `en_cours` sur cette étape est sur `origin/lot24/etats-simulation`
  (`EtapePanneaux.jsx:132` `simulationEnCours = resultat?.simulation_automatique?.en_cours === true`, puce
  `cal-puce-simulation-en-cours` `:655`), branche qui n'est pas dans main (`git merge-base --is-ancestor` : faux). Cette lecture ne
  demande pas de `job_id`, elle est donc compatible avec ce serveur. Conclusion : la clause (1) d'ACAL1501 ne pourra être cochée
  qu'avec les DEUX branches fusionnées et une preuve en direct. Ce n'est pas un défaut de cette branche, c'est une dépendance.
- **Étape Résultats.** `EtapeResultats.jsx:543-544` calcule `enCours = !simule && auto?.en_cours === true` et affiche
  `SimulationEnCours` (« Simulation en cours… »). Ce composant relit `resultat/` toutes les `intervalleMs`, sans plafond, jusqu'à ce
  que `en_cours` passe à faux. Il ne demande pas de `job_id`. Avec cette branche seule, c'est le seul écran qui passe vraiment de
  « à refaire » à « en cours » sur le chemin du moteur.
- **Résumé Expert et Total.** `simulationFraiche.js::useSimulationEtDuree`, appelé par `ToitureDesign.jsx:571`, relit tant que
  `en_cours` est vrai, au plus 12 × 5 s = 60 s sur B. La simulation dure ~2 min. Le plafond est levé sur `lot24/etats-simulation`
  (`0dccb418d`), hors de cette branche.
- **Onglet Production (`production/PanneauProduction.jsx`, monté par `atelier/onglets.js:57`, `?onglet=production`).** Le trou
  `job_id` nul s'y **voit**. `ToitureDesign.jsx:947` → `simulationAuto.js::suivreSimulationDuServeur` ne retient un travail que si
  `en_cours && job_id`. `PanneauProduction.jsx:218-219` (`reprendreSimulationAuto` → `null`) ne suit donc rien. L'onglet affiche
  `BandeauPerime` et le bouton « Relancer la simulation » (`suiviSimulation.js::etatCalcul` → `perime`, `:539-546`) pendant tout le
  calcul du moteur, et ne se relit pas tout seul. Le bouton lance une relance forcée du moteur, c'est-à-dire un second calcul.
  C'est un défaut visible que la lane reconnaît. Il n'est dans aucune clause d'ACAL1501 (la clause (1) porte sur la pastille de
  l'étape Panneaux), donc il ne bloque pas cette branche. Suite à ouvrir : voir FACULTATIF S1.

## (3) Courses

- **Le marqueur est-il rangé avant ou après le commit ?** Après. `layout.py::simuler_apres_enregistrement` appelle déjà `_lancer`
  dans un `transaction.on_commit`. Dans ce callback, le bloc atomique est fermé, donc l'`on_commit` interne de
  `_emettre_pose_enregistree` (mise en file, jeton créé dans `mettre_en_file`) et celui de `_ranger_le_travail_du_moteur`
  s'exécutent tout de suite, dans cet ordre. Quand `lancer_simulation_automatique` est appelé dans une transaction ouverte
  (`ventes/conception/porte_calepinage.py:203`), les deux callbacks sont enregistrés dans cet ordre et joués dans cet ordre. Si
  la requête est annulée (`raise SimulationEnCours`), les deux sont jetés ensemble. Lecture de code.
- **La tâche peut-elle finir avant que le marqueur soit rangé ?** Pas en pratique : `apply_async(countdown=DELAI_REGROUPEMENT_S=5)`,
  et le marqueur est rangé dans le même callback, juste après. En mode Celery immédiat, ou si la tâche a déjà fini, le jeton lu
  vaut `None`, le marqueur porte `jeton_moteur: None` et l'écran dit « pas en cours ». C'est exact.
- **Deux enregistrements rapprochés.**
  - Moins de 5 s d'écart : `mettre_en_file` fusionne sous le même jeton (`deja_en_file`). La tâche lit l'`empreinte_pose`
    fusionnée et simule le dernier état. Le marqueur du calepinage porte la dernière empreinte et ce jeton. Correct.
  - Après le départ de la tâche, avec une autre pose : un nouveau marqueur et un nouveau jeton J2 sont créés. L'ancienne tâche
    ne retire pas J2 (`_liberer` compare les jetons). Correct.
  - Limite F1 (non bloquante, voir FACULTATIF) : si l'empreinte de simulation change alors que `layout_hash` ne change pas
    (matériel désigné via `electrique.py:1046`), pendant qu'une relance est `en_cours`, `mettre_en_file` répond `deja_en_file`
    (`receivers.py`, `present.etat == EN_COURS and present.empreinte == empreinte`). Le marqueur du calepinage associe alors la
    nouvelle empreinte au jeton de la tâche qui tourne, et l'écran dit « en cours ». À la fin il dit « à refaire » et rien n'est
    relancé. Ce dédoublonnage existait avant la lane. Aucun chiffre faux n'est affiché, mais l'écran promet un résultat qui ne
    viendra pas. Non rejoué.
- **600 s contre ~2 min.** `_prendre` remet le délai de 600 s au départ de la tâche, donc « en cours » tient pendant 10 min de
  calcul. Au-delà, le marqueur de ventes expire, l'écran repasse à « à refaire » alors que le calcul continue, et un
  enregistrement pendant cette fenêtre relance un second calcul. Une file d'attente de plus de 600 s fait de même. Dans ce cas,
  la tâche est d'ailleurs abandonnée à son départ (« relance sans marqueur ignorée ») : « pas en cours » est alors exact. Mesure
  disponible : ~2 min (R85, 647). Aucune mesure à plusieurs années de météo n'a été trouvée, donc pas de preuve d'un
  dépassement. Risque gardé en FACULTATIF S2.

## (4) Isolation par société

ok. Le marqueur du calepinage passe par `core.cache` tenant (`cache_tenant.get/set(calepinage.company_id, …)`). Le marqueur de
ventes passe par `receivers._cle(company_id, …)` → `core.cache.tenant_key`. `jeton_de_la_relance_du_moteur` passe
`calepinage.company_id` de l'objet relu en base, jamais une valeur du corps de la requête. Une société ne peut pas lire le jeton
d'une autre. Aucun `prix_achat` ni marge n'est en jeu.

## (5) Frontière entre apps

ok.
- `simulation_auto.py` n'importe pas `apps.ventes` directement (`grep -n "apps.ventes" simulation_auto.py` : aucune ligne). Il
  passe par `layout.jeton_de_la_relance_du_moteur`, qui importe `apps.ventes.services.jeton_de_la_relance`. C'est la porte
  `services.py` ; `layout.py` importait déjà `ventes.services` (`moteur_simule_la_pose`).
- `ventes/services.py::jeton_de_la_relance` délègue à `conception/receivers.py`, à l'intérieur de l'app ventes.
- `lint-imports` exécuté sur `git archive B backend/django_core` → `Contracts: 22 kept, 0 broken.` (22 contrats, comme attendu).
- Cliquet ACAL1009 : `python -m unittest apps.calepinage.tests.test_imports_croises_ventes` (test sans Django, sur l'archive) →
  `Ran 5 tests … OK`.

## (6) Les 4 tests `test_acal1501_*` : chemin de production ou double ?

Ils suivent le chemin de production. Seuls sont simulés le courtier Celery et le calcul lui-même. **Je n'ai PAS pu les jouer :
Django n'est pas installé sur l'hôte** (`python -c "import django"` → `ModuleNotFoundError: No module named 'django'`). Je ne les
annonce donc pas verts.

Ce qui passe par le vrai code :
- L'enregistrement passe par `enregistrer_layout` réel, avec les callbacks `on_commit` joués (`captureOnCommitCallbacks(execute=True)`,
  `_enregistrer`).
- `mettre_en_file` est réel. Seul `task_relancer_conception.apply_async` est intercepté, et le test relit SES kwargs (jeton compris).
- La fin passe par la vraie tâche `task_relancer_conception(**kwargs)` → `executer_relance` réel (`_prendre` / `_liberer`). Seul
  `conception.service.relancer` est simulé : réussite (`ecrite=True`) ou `RuntimeError`.

Rouges sur l'ancien code, par lecture : chacun affirme d'abord `en_cours` vrai, ce que l'ancien code ne servait pas. Les mutants
annoncés sont cohérents :
- « jeton jamais relu » → test 2 rouge ;
- « empreinte non comparée » → test 4 rouge (`assertFalse(self._etat(nouvelle)['en_cours'])`).

Limite : l'état est lu en appelant `etat_simulation_automatique` directement, avec l'empreinte de `construire_contexte`, et non par
`GET resultat/` (empreinte `electrique.py:1787` `empreinte_simulation`). L'égalité des deux empreintes est déjà prouvée par un test
existant qui passe par la vue : `test_get_resultat_dit_ce_qui_manque_tant_que_la_pose_n_a_pas_bouge` sert `manquants` grâce à la
même comparaison `hash_entree == empreinte`. Les deux calculs passent aussi par la même fonction `simulation.py::empreinte_simulation`
(`:804`). Ce n'est donc pas bloquant : voir FACULTATIF S3.

## Comptes

- Affirmations de la lane : 6 ok (dont 2 déjà présentes avant elle : `finally` et 600 s), 1 aveu confirmé (`job_id` nul, visible
  dans l'onglet Production).
- Questions de la mission : (1) ok, (2) dépendance + défaut visible hors clause, (3) ok avec limites F1 et S2, (4) ok, (5) ok
  (22/22), (6) chemin de production, non joués (pas de Django).

## Non couvert

- Aucun test Django joué (pas de Django sur l'hôte).
- Aucune preuve en direct, aucune capture.
- `origin/lot24/etats-simulation` non critiquée, seulement lue pour sa lecture de `en_cours`.
- Durée réelle d'une simulation à plusieurs années de météo non mesurée.
- Comportement de `relancer` du moteur quand le matériel change pendant un calcul (F1) : non rejoué.

## FACULTATIF

- **S1 — Onglet Production.** Suite à ouvrir, côté écran : sur le chemin du moteur, `PanneauProduction` (ou `simulationAuto.js`)
  devrait lire `en_cours` sans `job_id` : dire « Simulation en cours… », relire `resultat/` jusqu'à la fin, et taire ou désactiver
  « Relancer la simulation » (aujourd'hui, ce bouton lance un second calcul).
- **F1 / S2 — Durcissements possibles.**
  - Faire porter au marqueur de ventes l'empreinte de simulation, et ne pas répondre `deja_en_file` quand elle diffère (F1).
  - Rafraîchir le délai du marqueur de ventes pendant un long calcul (S2).
  Les deux mécanismes existaient avant la lane.
- **S3.** Un test de plus qui lit `en_cours` par `GET resultat/` au niveau 15 (helper `_api()` déjà présent dans
  `SimulationParLeMoteurTest`) fermerait la limite du point (6).
- **S4.** Plusieurs calepinages du même lead partagent le même porteur. Un calepinage A dont la pose a été fusionnée dans la
  relance d'un calepinage B (`calepinage_id` remplacé par B dans `mettre_en_file`) dit « en cours » jusqu'à la fin de la tâche,
  puis « à refaire ». Ce dédoublonnage par lead existait avant la lane.

A REPRENDRE: AUCUN
