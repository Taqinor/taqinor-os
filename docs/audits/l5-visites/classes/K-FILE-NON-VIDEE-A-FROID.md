# Fiche d'invariant — classe `K-FILE-NON-VIDEE-A-FROID`

- **Invariant** : « Une op mise en file part dès que l'appli est ouverte en ligne, démarrage à froid compris, et son état (et sa valeur) se relit après réouverture. »
- **Née de** : T1-F1-012 (S1), T1-acc-AVIS20.
- **Cause lue** : `frontend/src/lib/offlineOutbox.js::flushModuleOutboxes` et `::pendingModuleOps` sautent toute file jamais ouverte dans la page (`if (!ob) continue`) ; `frontend/src/features/visites/visitesOffline.js::installerVidageAuPremierPlan` ne vide rien au montage. À froid, la file `visites` n'est ouverte qu'à la PREMIÈRE nouvelle saisie hors ligne — c'est elle qui a emporté l'op de T1-F1-012 « par hasard ».
- **Où** — `git grep -n "_moduleOutboxes.get(" ca90980e3 -- frontend/src/lib/offlineOutbox.js` : 6 lignes (`getModuleOutbox`, `pendingModuleOps`, `flushModuleOutboxes`, `discardModuleOp`, 2 autres) ; appelants du vidage : `useFieldOutbox.js` (installations), `visitesOffline.js::viderFilesVisites`.
- **Matrice** (op × condition) :
  | Op | même page, retour réseau | fermer → rouvrir en ligne | rouvrir hors ligne puis réseau | relire l'état à l'écran |
  |---|---|---|---|---|
  | mesures | tient | casse (012) | casse | casse (012) |
  | qualification / retour terrain | tient | casse (AVIS20) | casse | casse |
  | jalons, terminer | tient | casse (AVIS20) | casse | casse |
  | photo (file binaire) | tient | tient | à mesurer | tient |
- **Garde** : `frontend/src/lib/offlineOutbox.test.mjs` (démarrage à froid simulé : mémoire des files vidée) + `visitesOffline.test.jsx` — AVIS49 ; relecture à l'écran : AVIS51.
- **Cible du tour suivant** : oui (parcours WebKit K12). **Propriétaire** : deploy + lead (`PLAN_AUDIT_TRANSVERSE.md`).
- **Ce qu'elle ne couvre pas** : rouvrir HORS ligne (pas de service worker sur l'instrument de dev — à jouer sur build).
- **Question de sortie** : oui, par le test de démarrage à froid.
