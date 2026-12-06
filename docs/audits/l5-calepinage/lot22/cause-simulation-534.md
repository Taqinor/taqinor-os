# Cause — calepinage 534 : « Simuler » échoue à 5 % sur « erreur inattendue » (06/12/2026)

Éclaireur lecture seule. Code servi `702c2e3f5` (pile de revue, conteneur worker `l5t-celery`, base `l5t-db` lue en SELECT
seulement). Aucune simulation lancée, rien redémarré, rien écrit hors de ce fichier. Heures du journal = heure locale du
conteneur = UTC+1 (job 658 : `updated_at 02:38:51Z` en base, échec journalisé `03:38:51`).

## 1. La cause (prouvée)

Au niveau de règles 15, le bouton « Simuler » (`POST calepinages/<id>/simuler/`, `views/simulation.py:324`
`soumettre_relance_du_moteur`) lance la tâche `calepinage.relancer_moteur`. Cette tâche appelle le moteur unique SANS
poser le contexte « la tâche simule la pose ». Le moteur se croit donc dans une requête web : quand la simulation rangée
de la pose n'est pas fraîche, il refuse de simuler, met une relance en file et lève `SimulationEnCours`. La tâche
attrape cette exception dans son `except Exception` générique et publie « erreur inattendue ».

Pile d'appels (identique pour les jobs 657 et 658 et pour l'« essai 1 », qui est le job 655), `docker logs --since 6h l5t-celery`,
lignes 1322-1348, 1358-1384 et 512-538 :

```
ERROR calepinage.relancer_moteur : calepinage #534 en échec
  apps/calepinage/tasks.py, line 480, in relancer_moteur_calepinage
  apps/calepinage/services/layout.py, line 920, in relancer_le_moteur
  apps/ventes/conception/service.py, line 128, in relancer
  apps/ventes/conception/moteur.py, line 141, in calculer_conception
  apps/ventes/conception/moteur.py, line 212, in _calculer
  apps/ventes/conception/moteur.py, line 251, in _calcul_et_repli
  apps/ventes/conception/moteur.py, line 575, in _residentiel
  apps/ventes/conception/moteur.py, line 417, in _base_de_la_pose
  apps/ventes/conception/porte_calepinage.py, line 187, in productible_de_la_pose
apps.ventes.conception.porte_calepinage.SimulationEnCours: La simulation de la pose est en cours : réessayez dans une minute.
Task calepinage.relancer_moteur[...] succeeded: {'statut': 'failed', 'champ': '', 'motif': 'La simulation a échoué sur une erreur inattendue du serveur : ...'}
```

Les jobs 652 et 653 (calepinage 535) et 654 (calepinage 533) échouent avec EXACTEMENT la même pile (lignes 372-399,
424-451, 469-496). Aucune tâche `calepinage.simuler` n'a tourné en 6 h (`grep -o "Task [a-z_.]*\["` : seulement
`calepinage.relancer_moteur` ×14, `ventes.relancer_conception` ×242, `ventes.suivre_la_conception` ×84,
`ventes.calculer_ecretage_onduleur` ×12).

Les lignes fautives, dans le code servi (`git show 702c2e3f5:<fichier>`) :
- `backend/django_core/apps/calepinage/tasks.py::relancer_moteur_calepinage` l. 479-485 : `relancer_le_moteur(...)` est
  appelé hors de tout `contexte_de_pose(simuler=True)`, et `SimulationEnCours` tombe dans `except Exception` →
  `_echec_inattendu` (l. 280-292 : tout ce qui n'est pas un dépassement de temps devient `MOTIF_ERREUR_INATTENDUE`, `champ ''`).
- `backend/django_core/apps/ventes/conception/service.py::relancer` l. 124 : `contexte_de_la_relance(auteur)` pose,
  faute de contexte, celui d'une REQUÊTE au nom de `job.user`.
- `backend/django_core/apps/ventes/conception/porte_calepinage.py::productible_de_la_pose` l. 177-187 : résultat
  périmé, pas de `simuler`, il y a un `auteur` → `lancer_simulation_automatique` puis `raise SimulationEnCours`.
- Le jumeau, qui lui fait bien les choses : `receivers.py::executer_relance` l. 226-227 (`with contexte_de_pose(simuler=True)`)
  et `remplir_conceptions.py` l. 275. Le test existant `test_calx5_simulation.py::SimulationParLeMoteurTest::test_niveau_15_le_bouton_relance_le_moteur_force`
  (l. 1580) remplace `apps.ventes.services.relancer` par un mock : il n'a jamais exécuté ce chemin.

Encore là sur `dev-lot22` : OUI. `git diff 702c2e3f5 HEAD --stat` sur `calepinage/tasks.py`, `ventes/conception/`,
`simulation_auto.py` et `layout.py` ne touche que `layout.py` (messages de jeton et de zone) et `porte_calepinage.py`
(un import de `SimulationRefusee`) ; `tasks.py` l. 480-485 est inchangé sur HEAD.

## 2. Pourquoi 534 reste bloqué alors que 533 a fini par passer (condition d'entrée)

Ce n'est PAS un champ de batterie mal formé : aucune exception ne vient du bloc batterie. La condition est :
**la simulation rangée de la pose est périmée ET l'empreinte de la conception du moteur, elle, n'a pas bougé.**

Preuves (SELECT en base, `res_534.json` du relecteur) :
- 534 a bien été simulé une fois : `resultat.simulation.calcule_le = 2026-12-06T02:16:49Z`, `duree_s 103.8`,
  `hash_entree 9c4a…` ; c'est la relance automatique du moteur après l'enregistrement de la pose de la copie
  (conception du lead 1807, version 1, `calcule_le 02:17:19Z`, origine `pose_enregistree`).
- Ensuite la batterie et sa stratégie ont été écrites (`calepinage.updated_at 02:31:28Z`) : l'empreinte d'entrée servie
  devient `8e0a…` (`res_534.json`) ≠ `9c4a…` rangée ⇒ simulation périmée.
- La batterie n'entre pas dans l'empreinte de la conception : `moteur.py::empreinte_conception` (l. 454-460) =
  entrées + version + niveau + `imposes`, et les désignations imposées sont seulement module et onduleur
  (`simulation_auto.py::DESIGNATIONS_IMPOSEES`, `porte_calepinage.py::designations_du_calepinage`). La relance mise en
  file (non forcée) s'arrête donc tout de suite (`service.py::relancer` l. 125-126, `return Relance(courante, False, None)`)
  sans simuler la pose. Au journal, à l'heure exacte de ces écritures : `03:31:16` et `03:31:30` locales,
  `ventes.relancer_conception … succeeded in 1.3 s / 0.5 s: {'version': 1, 'ecrite': False}` (le journal ne porte pas le
  numéro du lead : rapprochement par l'heure et la version 1, la seule du lead 1807 en base).
- Résultat : ni la relance automatique (pas forcée, donc pas de calcul) ni le bouton (forcé, mais interdit de simuler)
  ne refont la simulation. Boucle fermée : chaque clic échoue de la même façon. 533 est passé parce que sa simulation
  rangée (02:14:29Z) était fraîche quand le job 656 a tourné.
- L'« essai 1 » de 534 (job 655, `02:09:41Z`) est antérieur à la première simulation de 02:16:49Z : là, une simulation
  était réellement en route ; le message était faux quand même (« inattendue »).

Un utilisateur réel peut y arriver : OUI, par l'écran, comme le relecteur (R76, `e7.mjs`) : étape Électrique, carte
Batterie, choisir une batterie, ou onglet Batterie, changer la stratégie (Secours → Effacement de pointe) et
« Enregistrer », puis « Simuler ». Non vérifié : les autres saisies qui changent l'entrée de la simulation sans changer
l'empreinte de la conception mènent très probablement au même blocage ; je ne l'ai prouvé que pour la batterie.

## 3. Ce que l'écran aurait dû dire

D'abord rien : le bouton « Simuler » doit simuler (c'est une tâche de fond). Si une simulation est réellement déjà en
route (cas de l'essai 1), la phrase existe déjà et respecte la règle du fondateur : « La simulation de la pose est en
cours : réessayez dans une minute. » — sans « erreur inattendue », sans nom de champ (le `field='calepinage'` de
l'exception ne doit pas s'afficher en clé). Et si la simulation de la pose est refusée, le motif nommé de
`SimulationRefusee` (ex. « PVGIS est injoignable … »), comme le fait `simuler_calepinage` l. 415-421.

## 4. Points annexes

(a) Bandeau « périmée … depuis le calcul du 06/12/2026 » : le bandeau dit vrai, la lecture de R76 « aucun calcul n'a
abouti » est fausse. Un calcul a abouti à 02:16:49Z (le 06/12, voir §2). `services/electrique.py::_simulation_servie`
(l. 1582-1603 du code servi) rend, pour une simulation périmée, `calcule_le None` (d'où `simule:false, calcule_le:null`
dans `GET resultat/`) tout en citant la date rangée dans le `motif`. Correction : aucune pour la date ; éventuellement
servir aussi la date du calcul périmé, à trancher par l'orchestrateur.

(b) Job 656 avec un `calcule_le` antérieur à son lancement : `tasks.py::relancer_moteur_calepinage` l. 491-496 recopie
dans le résumé du job l'en-tête rangé (`calcule_le`, `duree_s`) et écrit `deja_calcule: False` en dur. Le job 656
(créé 02:22:16Z) a trouvé la simulation de 533 déjà fraîche (faite à 02:14:29Z, `duree_s 106.357`, par la relance
automatique de la pose) et n'a rien recalculé ; il se présente pourtant comme l'auteur du calcul. Correction : poser
`deja_calcule` d'après la comparaison de `calcule_le` avant / après la relance.

## 5. Correctif proposé (une phrase)

Faire exécuter la relance du bouton dans le contexte « la tâche simule la pose » (ce que fait déjà
`receivers.py::executer_relance`), via une porte exportée par `apps.ventes.services` et posée dans
`calepinage/services/layout.py::relancer_le_moteur`, et traduire dans `tasks.py::relancer_moteur_calepinage` un
`SimulationEnCours` ou un refus nommé en son propre motif au lieu de l'« erreur inattendue ».

Point à surveiller une fois le contexte posé (lu, non exécuté) : `moteur.py::_base_de_la_pose` l. 419-423 avale toute
autre exception de la pose (dont `SimulationRefusee`) en simple avertissement ; le job finirait alors « done » sans
simulation fraîche. Le test doit l'exclure.

## 6. Test à écrire (module existant)

`backend/django_core/apps/calepinage/tests/test_calx5_simulation.py`, classe `SimulationParLeMoteurTest` : un
calepinage de niveau 15 avec une simulation rangée PÉRIMÉE par un changement de batterie (empreinte de conception
inchangée), `tasks.relancer_moteur_calepinage` exécuté SANS mocker `apps.ventes.services.relancer` (seulement le
fournisseur météo, comme `PosePourMoteurTest`) : attendu `job.statut == done` et `resultat.simulation.hash_entree` égal à
l'empreinte courante ; rouge aujourd'hui (job `failed`, motif « erreur inattendue »). Second cas : une
`SimulationEnCours` levée publie son propre motif, jamais `MOTIF_ERREUR_INATTENDUE`. Non lancé (Django absent de l'hôte).
