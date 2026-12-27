# CRM partie 1, file écran : tâches faites qui créent un fichier de test

La garde `scripts/check_test_placement.py` n'admet un fichier de test neuf que s'il est cité, avec « Nouveau fichier car : »,
sur une tâche cochée d'un document de `docs/` modifié par la même PR. Le cahier des charges (`TACHES.md`) est tenu par la
session locale et n'est pas sur `main` : ce journal porte donc ces lignes, et elles seules. Les preuves (sorties des
tests, sabotages rouges) sont dans la description de chaque PR.

## Lot E02 : figer le brouillon et l'enregistrement automatique de la fiche

- [x] L5F-079 Figer ce qui part : un seul PATCH, avec les seuls champs changés, 1,5 s après la dernière frappe ; rien en mode création. Nouveau fichier car : `frontend/src/features/crm/workspace/useLeadDraft.enregistrement.test.jsx` ; aucun fichier existant ne fige l'enregistrement automatique vu de l'API (`useLeadDraft.erreur400.test.jsx` ne traite que le refus, `useLeadDraft.changeStage.test.jsx` l'étape et les courses entre fiches, `useLeadDraft.refreshServer.test.jsx` la relecture, `draftCore.test.mjs` le réducteur sans réseau ni horloge).
- [x] L5F-081 Figer le départ : changer de lead ou fermer envoie le brouillon ; un brouillon retrouvé ne part qu'après un geste. Même fichier que L5F-079.
- [x] L5F-082 Figer la question avant de quitter quand l'enregistrement a échoué, et l'avertissement si la fiche a changé ailleurs. Même fichier que L5F-079.

## Lot E03 : figer la liste (filtre, recherche, tranches, gestes)

- [x] L5F-087 Figer l'adresse et la session : les filtres et la vue reviennent au retour, « Mes leads » actif d'office pour un Commercial. Nouveau fichier car : `frontend/src/pages/crm/leads/LeadsPage.parcours.test.jsx` ; les tests existants de `LeadsPage` lisent son code source ou ne rendent qu'un morceau de la page, aucun ne rend la page entière avec son adresse et sa session.
- [x] L5F-088 Figer les gestes : ouvrir, archiver avec « Annuler », action de masse avec son bilan, vue enregistrée, recherche des archivés proposée. Même fichier que L5F-087.
- [x] L5F-089 Figer le tableau : colonnes, tri par en-tête, colonnes cachées, « Par étape », « Charger plus ». Nouveau fichier car : `frontend/src/pages/crm/leads/views/ListView.rendu.test.jsx` ; `ListView.confirmMaison.test.jsx` ne fige que des dialogues, aucun test ne fige la forme du tableau.
- [x] L5F-090 Figer le kanban et la carte : colonnes venues de `stages.js`, compteurs, glisser à la souris, menu, téléphone. Nouveau fichier car : `frontend/src/pages/crm/leads/views/LeadCard.rendu.test.jsx` ; aucun test ne rend la carte seule (menu, téléphone), `KanbanView.test.jsx` est complété pour le reste.
- [x] L5F-271 — les jetons du CRM sur la seule classe `.crm-jetons`, comparés un à un à leur source dans docs. Nouveau fichier car : aucun test ne compare des jetons de code à un fichier de docs : `frontend/src/styles/lead/jetons-crm.test.mjs`
- [x] L5F-092 — les états de la page des leads (vide, chargement, squelette) rendus et observés, à la place de trois tests qui lisaient la source. Nouveau fichier car : aucun test rendu de la page ne couvre ses états (vide, chargement, erreur) ni ce que coûtent une frappe ou un enregistrement (regardés : `LeadsPage.parcours.test.jsx`, `LeadsPage.droits.test.jsx`, `views/ListView.confirmMaison.test.jsx`) : `frontend/src/pages/crm/leads/LeadsPage.etats.test.jsx`
- [x] L5F-093 — une frappe ne redessine pas toutes les cartes, un enregistrement ne relit pas la liste. Même fichier que L5F-092.
