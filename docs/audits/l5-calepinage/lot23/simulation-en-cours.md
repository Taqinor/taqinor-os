# Lot 23 — lane `simulation-en-cours` (ACAL1501, constat O-7 côté serveur)

Base : `origin/dev-lot23` (a799005bb). Lignes citées sur cette base.

## Constat O-7 vérifié ligne par ligne — CONFIRMÉ

Défaut : après chaque enregistrement d'une pose au niveau de règles ≥ 15,
`GET resultat/` sert `simulation_perimee: true` (empreinte neuve) avec
`simulation_automatique: {en_cours: false, job_id: null}` pendant tout le calcul
du moteur ; l'atelier dit donc « Simulation à refaire » au lieu de « Simulation
en cours ».

1. `backend/django_core/apps/calepinage/services/simulation_auto.py:199-206`
   (`_lancer`, branche `par_le_moteur`) : émet `pose_enregistree`
   (`_emettre_pose_enregistree`) puis rend `etat: lancee` SANS écrire le
   marqueur `calepinage:simulation_auto:<pk>`. Exact.
2. `etat_simulation_automatique` (`:108-135`) : `en_cours` vient de
   `simulation_automatique_en_cours` (`:122`, `:134`), qui lit le `job_id` du
   marqueur puis le statut du `BackgroundJob` (`_job_du_marqueur`, `:85-98`).
   Sans marqueur : `en_cours: false`, `job_id: null`. Exact.
3. Servi par `services/electrique.py:2018` (clé `simulation_automatique` de
   `GET resultat/`), à côté de `simulation_perimee` (`:2000`). Exact.

## Les deux chemins de la simulation automatique

### Chemin direct (niveau < 15, ou calepinage d'appel d'offres)

* Lancement : `_lancer` → `tasks.soumettre_sur_calepinage(simuler_calepinage)`
  (`simulation_auto.py:223-227`) — un `BackgroundJob` du kind `calepinage`.
* État « en cours » RANGÉ : marqueur de cache par société
  `calepinage:simulation_auto:<pk>` = `{hash_entree, job_id}` (`:228-230` ;
  mis à jour à la dernière empreinte par ACAL2033, `:218-220` ; durée
  `DUREE_MARQUEUR_S` = 24 h, `:57`).
* État « en cours » LU : `_job_du_marqueur` (`:85-98`) — vrai tant que le job
  est `QUEUED`/`RUNNING` ; fini (réussi ou échoué) ⇒ faux, par le statut réel
  du job. Servi par `etat_simulation_automatique` (`:122`, `:134`).
* Le bouton au niveau 15 (`soumettre_relance_du_moteur`, `:246-260`, appelé
  par `views/simulation.py:320-326`) crée lui aussi un `BackgroundJob` et
  écrit le MÊME marqueur : le bouton dit déjà « en cours ».

### Chemin du moteur (niveau ≥ 15, ACAL2019)

* Lancement : `_lancer` émet `pose_enregistree` (`simulation_auto.py:199-206`) ;
  l'abonné `apps/ventes/conception/receivers.py:302-305` appelle
  `mettre_en_file` (`:82-129`), qui met en file la tâche Celery
  `task_relancer_conception` (délai de regroupement 5 s, `:47`, `:119-121`).
  La tâche simule la pose (`executer_relance`, `:195-240`,
  `contexte_de_pose(simuler=True)`).
* État « en cours » RANGÉ : côté ventes seulement — marqueur par PORTEUR
  (lead, sinon calepinage) `ventes:conception:relance:…` =
  `{etat: en_file|en_cours, jeton, empreinte, …}` (`:94-113`) ; `_prendre`
  le passe `en_cours` au départ (`:154-164`) ; `_liberer` le retire à la fin,
  réussie OU en échec (`finally`, `:235-240`) ; il expire seul après
  `DUREE_MARQUEUR_S` = 600 s (`:45`) si la tâche est perdue.
* État « en cours » LU : `relance_en_file` (`:132-140`) — appelée par aucun
  code non-test ; rien côté calepinage ne lit ce marqueur.
* Côté calepinage : RIEN n'est rangé (`simulation_auto.py:199-206`).

### Pourquoi le chemin du moteur ne range rien

* Il n'y a pas de `BackgroundJob` à ranger : la file du moteur n'utilise pas
  `core.jobs.submit` par conception (`receivers.py:27-32` : le job exige un
  utilisateur, un événement n'en porte pas). Le test existant
  `SimulationParLeMoteurTest.test_niveau_15_enregistrer_une_pose_passe_par_la_file_du_moteur`
  (`tests/test_calx5_simulation.py:1596-1608`) exige d'ailleurs ZÉRO job du
  kind `calepinage` sur ce chemin.
* L'identifiant du travail est le `jeton` du marqueur de ventes, créé DANS
  `mettre_en_file` et jamais rendu à l'émetteur (`pose_enregistree.send_robust`
  ne rend que `'lancee'`/`'deja_en_file'`, et l'abonné ne le rend même pas).
* Aucune porte `apps.ventes.services`/`selectors` n'expose ce marqueur ; le
  cliquet ACAL1009 (`tests/test_imports_croises_ventes.py`, plafond 44
  fichiers calepinage important ventes) interdit d'ajouter un fichier
  calepinage importeur : la lecture passe par `services/layout.py`, qui lit
  déjà `ventes.services` (`moteur_simule_la_pose`, `:833-839`).

Note : une pose enregistrée émet `pose_enregistree` deux fois (`layout.py:773`
et `simulation_auto.py:205`) ; la file dédupliquée (`mettre_en_file`, marqueur
`en_file` ⇒ fusion, même jeton) n'en garde qu'une tâche. Hors périmètre.

## Correction retenue (commit suivant)

* Ventes, lecture seule : `receivers.jeton_de_la_relance` (le jeton du
  marqueur `en_file`/`en_cours` du porteur, `None` sinon), ré-exposé par
  `apps/ventes/services.py` (porte d'app).
* Calepinage : `layout.jeton_de_la_relance_du_moteur(calepinage)` (lit la porte,
  cliquet inchangé). Sur le chemin du moteur, `_lancer` range, APRÈS l'émission
  (`transaction.on_commit`, même ordre en requête et en test), le marqueur
  `{hash_entree, job_id: None, jeton_moteur}`.
* `etat_simulation_automatique` : `en_cours` vrai aussi quand le marqueur
  porte un `jeton_moteur`, que son `hash_entree` est l'empreinte servie et que
  la relance du porteur en file/en cours a CE jeton. Fin réussie ou en échec :
  marqueur de ventes retiré ⇒ faux. Tâche perdue : échéance de 600 s déjà en
  usage (`receivers.DUREE_MARQUEUR_S`). Ancienne empreinte : faux.
* `job_id` reste `null` sur ce chemin : l'écran suit un `job_id` par
  `moteur/resultat/<int:job_id>/` (`urls.py:68`, `useSuiviJob.reprendre`) qui
  ne connaît que les `BackgroundJob` ; servir le jeton y ferait un 404. Le
  point (a) « avec un job_id » est donc CONTESTÉ : l'identité du travail est
  rangée (le jeton, dans le marqueur) et vérifiée, mais n'est pas servie.
* Aucune clé servie renommée ; aucune migration (le marqueur de cache existe).
