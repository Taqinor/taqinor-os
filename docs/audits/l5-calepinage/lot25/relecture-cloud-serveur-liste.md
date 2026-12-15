# Relecture adverse — cloud/serveur-liste
Tête relue : 9a39e8a493 · base : origin/dev-lot25 52a0ba6958 · 15/12/2026
Tâches visées : ACAL2070 (commits a0a8c2e860, c9a79eb62a, 9a39e8a493 ; cd2b68ccde est un merge de origin/main).

ATTENTION, le cadrage reçu ne correspond pas à la branche. La commande annonçait « la LISTE des devis
de la montée au niveau 15 ». La branche ne contient pas cette liste. Elle traite ACAL2070 : la
production annuelle de la LISTE DES CALEPINAGES ne doit plus afficher un P50 calculé sur une pose
qui a changé depuis. La question « même filtre que la montée » est donc sans objet ici (verdict : faux).
La liste du niveau 15 se trouve sur origin/cloud/serveur-niveau15 (commande
`acal_dryrun_niveau_15_seul`, avec `devis_du_perimetre` + `Bilan.trier` communs à l'essai et à
`--appliquer`). Je ne l'ai vue qu'en passant, sans la vérifier ici.

## Exécuté
- `git merge-tree --write-tree origin/dev-lot25 origin/cloud/serveur-liste` : sortie 0, sans conflit.
  Aucune migration, aucun golden, aucune liste d'exceptions, aucun `contract_samples` dans le diff (D-ACAL-242 respecté).
  Aucun fichier touché par la branche n'a bougé entre l'ancienne base 2909ce1b8b et 52a0ba6958.
- flake8 (options CI `--max-line-length=120`) : 0 erreur. py_compile : OK sur les 7 fichiers.
- Tests sans base : `LectureDeLaCarteSansBaseTest`, 6 tests OK. Garde d'imports croisés
  `test_imports_croises_ventes`, 5 tests OK, plafond (calepinage, ventes) inchangé.
- Mutant : `comparaison.py::pose_simulee_perimee` renvoie toujours False → le test ACAL2070 passe
  au ROUGE. Fichier restauré, worktree propre.
- Chaîne réelle sans base : `simulation.py::simuler_calepinage` écrit `empreinte_pose_simulee`,
  égale au `layout_hash` de la pose simulée. Le bloc persiste, car `_ecrire_les_blocs` fusionne tout.
  Il n'est pas servi par GET resultat/ (liste blanche BLOCS_SIMULATION).

## Constats (lecture)
- `lecture_liste.py::production_annuelle` renvoie None si l'empreinte stockée diffère du `layout_hash`.
  Le défaut visé est donc fermé pour l'appelant réel, l'annotation de la liste (`annoter`).
- `rafraichir_empreinte_pose` est appelé aux trois chemins « déjà calculé » : le service, la vue
  `views/simulation.py::simuler` et la simulation automatique. Il n'écrit rien si la clé est absente (ancien enregistrement).
- `resultat.py::ecrire_cle_sans_date` : verrou + `update` par pk, sans toucher `updated_at`.
- Cloisonnement : aucun nouveau queryset. Les écritures par pk portent sur des objets déjà filtrés par société.
- Aucun chiffre de devis ne change : la branche ne touche ni le devis ni son PDF.
- Les tests à base (`PoseModifieeApresSimulationTest`) passeraient d'après la lecture. Non exécutés (pas de base).
- Aucun nom de client ni montant dans les fichiers de la branche.

## Bloquant
Aucun.

## Facultatif
- F1 Anciens résultats sans la clé : l'ancienne garde reste seule. Un P50 périmé peut encore
  s'afficher jusqu'à la prochaine simulation, car il n'y a pas de rattrapage (la tâche n'en exige pas).
- F2 Le commentaire dit que l'écran affiche « à refaire ». En réalité,
  `CalepinageList.helpers.js::morceauxMesures` n'affiche rien quand la production est nulle.
  « Rien » est permis par la tâche, mais le commentaire est inexact.
- F3 Après un changement de pose sans nouvelle simulation, la liste n'affiche rien. C'est prudent, et voulu.

## Non vérifié
- La liste du niveau 15 (origin/cloud/serveur-niveau15) et la branche origin/cloud/serveur-liste-devis
  (ACAL2085) : hors de cette relecture, peut-être la branche visée par la commande.
- Les tests à base n'ont pas été exécutés. Aucune vérification sur la production réelle.

PRÊTE
