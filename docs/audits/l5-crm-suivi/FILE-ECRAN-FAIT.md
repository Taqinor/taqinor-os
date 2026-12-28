# File écran du suivi commercial : journal des fichiers de test neufs

Ce journal n'est pas un plan. Une ligne cochée par tâche qui ajoute un fichier de test neuf, dans la PR qui
l'ajoute (garde `scripts/check_test_placement.py`). Le cahier des tâches reste `TACHES.md`, sur la branche
`claude/l5-crm-suivi-notes`.

- [x] L5S-105 Relevé des accroches du suivi et son test. Nouveau fichier car : `frontend/src/features/crm/relances/e2eHooks.test.mjs` ; aucun relevé des accroches du suivi n'existait, et ce test lit le relevé `E2E_HOOKS.md` posé à côté de lui (patron du calepinage).
- [x] L5S-119 Découpe du contrôle du suivi. Exception C20 : BASELINE_GROSSIT `scripts/liste_page1_non_paginees.txt` car : la liste ne grossit pas, une entrée change de chemin ; `ListeDuJour` est sorti de `pages/crm/ControleSuiviPanel.jsx` vers `relances/controle/ListesControle.jsx` (rangement, même lecture, même justification).
- [x] L5S-120 Logique de la file dans un hook. Exception C20 : BASELINE_GROSSIT `scripts/liste_page1_non_paginees.txt` car : la liste ne grossit pas, une entrée change de chemin ; `charger` est sorti de `pages/crm/RelancesDuJourWidget.jsx` vers `relances/useFileSuivi.js` (rangement, même lecture, même justification).
- [x] L5S-206 Coque du suivi (bandeau, rail, pièces). Nouveau fichier car : `frontend/src/features/crm/relances/coque/CoqueSuivi.test.jsx` ; composants neufs, aucun test de coque n'existait dans le CRM.
- [x] L5S-207 Signes du suivi (retard, état, personne, filtre). Nouveau fichier car : `frontend/src/features/crm/signes/signes.test.jsx` ; composants neufs, aucun test de ces signes n'existait.
- [x] L5S-208 Bloc « Prochaine action » (composant et propriétés). Nouveau fichier car : `frontend/src/features/crm/relances/ProchaineAction.test.jsx` ; composant neuf, aucun test de ce bloc n’existait.
- [x] L5S-211 Les trois écrans du suivi dans la coque. Nouveau fichier car : `frontend/src/pages/crm/SuiviCoque.test.jsx` ; il couvre les trois pages à la fois.
- [x] L5S-134 La disposition du suivi (colonne « Prochaine action », replis étroits). Nouveau fichier car : `frontend/src/features/crm/relances/ColonneSuivi.test.jsx` ; il couvre la disposition seule, sans les pages.
- [x] L5S-136 Filtres à pastilles et tranches de 50. Essais dans le même fichier neuf que L5S-134 : `frontend/src/features/crm/relances/ColonneSuivi.test.jsx`.
- [x] L5S-239 Le lexique sur les écrans montés du suivi. Nouveau fichier car : `frontend/src/features/crm/relances/lexique.ecrans.test.jsx` ; il monte les écrans avec l’API simulée de la page du suivi, ce que les mocks de `parcours.test.jsx` (la ligne seule) ne permettent pas.
- [x] L5S-242 Garde des prénoms sur les deux dossiers du suivi. Nouveau fichier car : `frontend/src/features/crm/relances/prenoms.test.mjs` ; aucune garde ne cherchait les prénoms et elle balaie deux dossiers, aucun test d’écran existant ne peut la porter.
- [x] L5S-138 La ligne neuve de la file. Nouveau fichier car : `frontend/src/features/crm/relances/LigneSuivi.test.jsx` ; la ligne est un composant neuf, aucun essai existant ne la monte seule.
- [x] L5S-139 Les gestes de la ligne (quatre colonnes et « ⋯ »). Nouveau fichier car : `frontend/src/features/crm/relances/gestesLigne.test.jsx` ; la table « canal × ancienneté » porte sur un module neuf. Restent ouverts : « Noter » et « Confier » (absents de `parcours_suivi.json`) et « Classer » (offert seulement comme geste de la tâche `decider_suite`, et sur un appel de décision).
- [x] Compte et déconnexion à un clic sur le bandeau du suivi (décision de l’orchestrateur). Nouveau fichier car : `frontend/src/features/crm/relances/coque/CompteSuivi.test.jsx` ; le composant est neuf, et les essais de la coque figent son rail et son bandeau sans déconnexion simulée.
- [x] Le trait entre les lignes de la file (contraste), sorti du fichier partagé des jetons. Nouveau fichier car : `frontend/src/features/crm/relances/traitFile.test.mjs` ; `jetons-crm.test.mjs` est partagé avec une autre session et redevient identique à sa version d’origine.
- [x] L5S-251 Le suivi au téléphone, de bout en bout. Nouveau fichier car : `frontend/e2e/suivi-telephone.spec.js` ; les spécifications existantes du dossier e2e sont réservées aux ajouts et `mobile.spec.js` ne clique pas les périodes du suivi. Jamais joué hors intégration continue (pas de serveur ici).
