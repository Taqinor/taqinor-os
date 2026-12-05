# Fiche d'invariant — classe `K-VISITE-NON-OUVRABLE`

- **Invariant** : « Toute surface qui montre une visite l'ouvre en un geste (lien vers `/visites/:id`), et l'écran de la visite ouvre en un geste son lead, son client et son devis. »
- **Née de** (tour 1, partie b) : T1-F2-008, T1-F2-009, T1-F2-021, T1-F2-022.
- **Causes lues** : `frontend/src/features/crm/workspace/sections/SectionVisite.jsx::SectionVisite` (lignes `<li>` non cliquables, « Prévue le » sans heure), `frontend/src/pages/visites/VisiteWizardPage.jsx::VisiteWizardPage` (en-tête sans lien vers le lead), `frontend/src/features/visites/VisitesResumeBloc.jsx::VisiteDevisLien` (lus par `ClientDetailPanel`, `InstallationDetail`, `DevisRow`).
- **Où il peut être violé** :
  | Endroit | Viole aujourd'hui ? | Couvert ? |
  |---|---|---|
  | fiche lead, section Visite | oui | à écrire (AVIS334) |
  | en-tête de la visite (lead / client / devis) | oui | à écrire (AVIS324) |
  | bloc résumé (client, chantier, devis) | oui | à écrire (AVIS335, `VisitesResumeBloc.test.jsx`) |
  | calendrier (événement de visite) | probable | à écrire (AVIS336) |
  | Ma journée, liste | non (les cartes ouvrent la visite) | tests de page existants |
- **Préalable servi** : `ligne_visite_pour_lead` sert l'`url` de la visite (AVIS320), pour qu'aucune surface ne recompose le chemin.
- **Garde** : chaque test de surface clique la ligne et attend la route `/visites/:id`.
- **Cible du tour suivant** : oui. **Propriétaire** : lead.
