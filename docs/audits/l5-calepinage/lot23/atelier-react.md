# Lot 23 — lane atelier-react : tâche non faite

## ACAL866 (a) — « Voir le devis » ouvre la fiche du devis : IMPOSSIBLE dans le périmètre

Aucune route de fiche de devis n'existe dans le routeur du front :

- `frontend/src/features/ventes/module.config.jsx` ne déclare que `/ventes/devis` (liste), `/ventes/devis/action-requise`,
  `/ventes/devis/nouveau` ; `frontend/src/router/index.jsx` ajoute `/ventes/devis/:id/3d` et `/ventes/devis/:id/design`
  (l'atelier en mode devis, sans prix ni PDF) ; tout autre chemin tombe sur la page « introuvable » (`path: '*'`).
- L'écran qui affiche CE devis (lignes, total, PDF) est la liste `/ventes/devis?devis=<id>` (`DevisList.jsx` : ligne
  surlignée, amenée dans la vue, relue par identifiant si hors page). C'est le lien déjà porté par `CarteDevisCree.jsx`
  (inchangé).
- Hors périmètre aussi : `atelier/coque/AtelierCoque.jsx` ligne 29 pointe vers `/ventes/devis/${devisId}`, chemin qui n'a pas
  de route (page « introuvable ») ; à corriger avec la fiche.

Plus petit changement qui débloque : créer l'écran fiche de devis et sa route `/ventes/devis/:id` dans
`frontend/src/features/ventes/module.config.jsx` (hors de `features/calepinage/**`), puis changer le `to` de « Voir le
devis » dans `CarteDevisCree.jsx` (une ligne) et celui de `AtelierCoque.jsx`.
