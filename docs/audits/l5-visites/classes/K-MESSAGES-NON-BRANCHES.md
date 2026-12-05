# Fiche d'invariant — classe `K-MESSAGES-NON-BRANCHES`

- **Invariant** : « Les quatre messages servis par `messages-client/` (confirmation, rappel la veille, en route, compte rendu) s'ouvrent en un toucher depuis chaque écran où l'on parle au client (D-VIS-3). »
- **Née de** : T1-F1-008, T1-acc-AVIS12.
- **Cause lue** : le serveur (AVIS9) et le dialogue (`MessageVisiteDialog`, prop `visiteId`, AVIS12) existent ; AUCUN appelant ne passe `visiteId` — `git grep -n "MessageVisiteDialog" ca90980e3 -- frontend/src` : `PanneauProposerVisite.jsx`, `PanneauScriptAppel.jsx`, `PlaybookChecklistPanel.jsx`, tous sans `visiteId` ; côté technicien, `whatsappUrl(...)` nu dans `VisiteWizardPage.jsx` et `VisiteClientDevisPanel.jsx`.
- **Matrice** (écran × message) : fiche lead / Ma journée / visite (en-tête, fiche contact, barre) × 4 types — toutes `casse` aujourd'hui sauf `n/a — rappel_veille` côté technicien.
- **Garde** : tests de montage dans `VisiteTab.test.jsx` (AVIS54), `MaJourneePage.test.jsx` et `VisiteWizardPage.test.jsx` (AVIS56).
- **Cible du tour suivant** : oui (parcours de couture K13). **Propriétaire** : lead.
- **Question de sortie** : partiellement : un nouvel écran client ne serait pas attrapé — relecteur de couture.
