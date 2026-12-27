# CRM partie 1, file écran : tâches faites qui créent un fichier de test

La garde `scripts/check_test_placement.py` n'admet un fichier de test neuf que s'il est cité, avec « Nouveau fichier car : »,
sur une tâche cochée d'un document de `docs/` modifié par la même PR. Le cahier des charges (`TACHES.md`) est tenu par la
session locale et n'est pas sur `main` : ce journal porte donc ces lignes, et elles seules. Les preuves (sorties des
tests, sabotages rouges) sont dans la description de chaque PR.

## Lot E02 : figer le brouillon et l'enregistrement automatique de la fiche

- [x] L5F-079 Figer ce qui part : un seul PATCH, avec les seuls champs changés, 1,5 s après la dernière frappe ; rien en mode création. Nouveau fichier car : `frontend/src/features/crm/workspace/useLeadDraft.enregistrement.test.jsx` ; aucun fichier existant ne fige l'enregistrement automatique vu de l'API (`useLeadDraft.erreur400.test.jsx` ne traite que le refus, `useLeadDraft.changeStage.test.jsx` l'étape et les courses entre fiches, `useLeadDraft.refreshServer.test.jsx` la relecture, `draftCore.test.mjs` le réducteur sans réseau ni horloge).
- [x] L5F-081 Figer le départ : changer de lead ou fermer envoie le brouillon ; un brouillon retrouvé ne part qu'après un geste. Même fichier que L5F-079.
- [x] L5F-082 Figer la question avant de quitter quand l'enregistrement a échoué, et l'avertissement si la fiche a changé ailleurs. Même fichier que L5F-079.
- [x] L5F-271 — les jetons du CRM sur la seule classe `.crm-jetons`, comparés un à un à leur source dans docs. Nouveau fichier car : aucun test ne compare des jetons de code à un fichier de docs : `frontend/src/styles/lead/jetons-crm.test.mjs`
