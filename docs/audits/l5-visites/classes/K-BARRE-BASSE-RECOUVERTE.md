# Fiche d'invariant — classe `K-BARRE-BASSE-RECOUVERTE`

- **Invariant** : « Une barre d'action fixée en bas d'écran n'est jamais sous la barre d'onglets de l'appli : `elementFromPoint` au centre de son action rend l'action. »
- **Née de** : T1-F1-009, T1-acc-AVIS22 (écart 2).
- **Cause probable** : `frontend/src/pages/visites/VisiteWizardPage.jsx::VisiteWizardPage`, deux barres `fixed inset-x-0 bottom-0` au même endroit que `.bottom-tabbar` (sticky, `--z-sticky`) ; le cran `--z-sticky-raised` ne suffit pas et, même gagnant, il cacherait la navigation.
- **Où il peut être violé** — `git grep -n "fixed inset-x-0 bottom-0" ca90980e3 -- frontend/src` :
  | Endroit | Viole aujourd'hui ? | Couvert ? |
  |---|---|---|
  | `VisiteWizardPage.jsx` barre Vérifier | oui | AVIS55 |
  | `VisiteWizardPage.jsx` barre de statut | oui | AVIS55 |
  | `ui/datatable/BulkActionBar.jsx` | à mesurer (bureau surtout) | non — hors périmètre |
- **Matrice** : statuts (brouillon, en route, arrivé, complet, page Vérifier) × (haut de page, défilée en bas, clavier ouvert) — toutes `casse` au bas de page sur iPhone sauf clavier (à mesurer).
- **Garde** : test de classe dans `frontend/src/pages/visites/VisiteWizardPage.test.jsx` (décalage dérivé du jeton) + mesure `elementFromPoint` au rejeu WebKit.
- **Cible du tour suivant** : oui. **Propriétaire** : lead.
- **Question de sortie** : partiellement (classe) ; la géométrie reste au rejeu.

## Partie b (consolidation T1-b)
- **Doublons** : T1-S1-006 et T1-B1-001 ont la même racine que T1-F1-009 (barre d'action sous la barre d'onglets) → couverts par AVIS55, aucune tâche réécrite. Le complément d'en-tête de S1-006 va dans AVIS324.
