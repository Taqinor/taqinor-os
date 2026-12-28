# File écran du suivi commercial : journal des fichiers de test neufs

Ce journal n'est pas un plan. Une ligne cochée par tâche qui ajoute un fichier de test neuf, dans la PR qui
l'ajoute (garde `scripts/check_test_placement.py`). Le cahier des tâches reste `TACHES.md`, sur la branche
`claude/l5-crm-suivi-notes`.

- [x] L5S-105 Relevé des accroches du suivi et son test. Nouveau fichier car : `frontend/src/features/crm/relances/e2eHooks.test.mjs` ; aucun relevé des accroches du suivi n'existait, et ce test lit le relevé `E2E_HOOKS.md` posé à côté de lui (patron du calepinage).
- [x] L5S-119 Découpe du contrôle du suivi. Exception C20 : BASELINE_GROSSIT `scripts/liste_page1_non_paginees.txt` car : la liste ne grossit pas, une entrée change de chemin ; `ListeDuJour` est sorti de `pages/crm/ControleSuiviPanel.jsx` vers `relances/controle/ListesControle.jsx` (rangement, même lecture, même justification).
- [x] L5S-120 Logique de la file dans un hook. Exception C20 : BASELINE_GROSSIT `scripts/liste_page1_non_paginees.txt` car : la liste ne grossit pas, une entrée change de chemin ; `charger` est sorti de `pages/crm/RelancesDuJourWidget.jsx` vers `relances/useFileSuivi.js` (rangement, même lecture, même justification).
- [x] L5S-239 Le lexique sur les écrans montés du suivi. Nouveau fichier car : `frontend/src/features/crm/relances/lexique.ecrans.test.jsx` ; il monte les écrans avec l’API simulée de la page du suivi, ce que les mocks de `parcours.test.jsx` (la ligne seule) ne permettent pas.
- [x] L5S-242 Garde des prénoms sur les deux dossiers du suivi. Nouveau fichier car : `frontend/src/features/crm/relances/prenoms.test.mjs` ; aucune garde ne cherchait les prénoms et elle balaie deux dossiers, aucun test d’écran existant ne peut la porter.
