# CRM partie 2 (le suivi commercial), file serveur : tâches faites qui créent un fichier de test

La garde `scripts/check_test_placement.py` n'admet un fichier de test neuf que s'il est cité, avec « Nouveau fichier car : »,
sur une tâche cochée d'un document de `docs/` modifié par la même PR. Le cahier des charges (`TACHES.md`) est tenu par la
session locale et n'est pas sur `main` : ce journal porte donc ces lignes, et elles seules. Ce n'est pas un plan. Les preuves
(sorties des tests, essais rouges) sont dans la description de chaque PR.

## Lot SS02 : figer les tâches planifiées du CRM

- [x] L5S-006 Vérifier que chaque tâche planifiée `crm.*` existe vraiment. Nouveau fichier car : `backend/django_core/apps/crm/tests_decouverte_taches_planifiees.py` ; aucun test existant ne couvre la découverte des tâches du CRM.
- [x] L5S-007 Figer le calendrier des tâches `crm.*`. Même fichier que L5S-006.
- [x] L5S-008 Figer le second passage des tâches qui écrivent dans le suivi. Même fichier que L5S-006.
