# Fiche d'invariant — classe `K-STATUT-INDISTINCT`

- **Invariant** : « Chaque statut de visite (prévue, en cours, terminée, à revoir, renvoyée, annulée) porte la même teinte, la même icône et le même texte sur toutes les surfaces, et deux statuts différents ne se ressemblent jamais (pas de gris muet pour un statut actif). »
- **Née de** (tour 1, partie b) : T1-B1-009, T1-B2-001, T1-B2-004, T1-F2-013, T1-S1-002.
- **Causes lues** : `frontend/src/pages/visites/MaJourneePage.jsx::MaJourneePage` (`STATUT_VISITE_LABEL` ; « Brouillon » affiché pour une visite prévue, libellé de `visiteHelpers.js`), `frontend/src/pages/visites/VisitesListPage.jsx::CarteCreneau` (statut en `text-muted`), `VisitesListPage.jsx::PlanningSemaine`, `frontend/src/pages/visites/VisiteBureauEtudesPage.jsx::VisiteBureauEtudesPage` (lignes sans distinction de statut).
- **Où il peut être violé** — `git grep -c "STATUT_VISITE_LABEL\|statut_display\|STATUT_TON"` sur `pages/visites` et `features/crm` (mesuré dans cette session) : `MaJourneePage.jsx` 3, `VisiteBureauEtudesPage.jsx` 3, `VisiteHistoriquePanel.jsx` 2, `VisiteWizardPage.jsx` 2, `VisitesListPage.jsx` 4, `visiteHelpers.js` 1, `crm/workspace/VisiteTab.jsx` 3.
  | Endroit | Viole aujourd'hui ? | Couvert ? |
  |---|---|---|
  | Ma journée | oui (« Brouillon », teintes proches) | à écrire (AVIS323) |
  | Liste (carte créneau) | oui (statut gris) | à écrire (AVIS331) |
  | Planning semaine | oui | à écrire (AVIS332) |
  | Bureau d'études | oui | à écrire (AVIS321) |
  | Fiche lead (VisiteTab, SectionVisite) | non vérifié — à relire au tour 2 | non |
- **Choix de produit (règle écrite, § 3, le plus simple pour l'utilisateur)** : le modèle garde la valeur `brouillon` (contrat K10) ; l'écran l'affiche « Prévue » ou « En route depuis … ».
- **Garde** : une table unique statut → {texte, ton, icône} dans `visiteHelpers.js`, lue par les surfaces ; tests des pages qui l'importent (AVIS323, AVIS331, AVIS332, AVIS321).
- **Cible du tour suivant** : oui. **Propriétaire** : lead.
