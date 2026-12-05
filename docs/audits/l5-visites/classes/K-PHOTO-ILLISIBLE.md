# Fiche d'invariant — classe `K-PHOTO-ILLISIBLE`

- **Invariant** : « Toute photo de visite servie dans l'agrégat est lisible (200) par quiconque voit la visite, vite, sans saturer les autres requêtes. »
- **Née de** : T1-F1-003, T1-F1-017 ; voisin : « la revue télécharge les originaux 14 × 6,7 Mo » (acceptation, en passant).
- **Cause lue** : `backend/django_core/apps/visites/selectors.py::_visite_url_photo` pointe le téléchargement `records` ; la pièce est rangée sur le LEAD (`visites/views.py::VisiteTerrainViewSet.photos`) et `backend/django_core/apps/records/views.py::pieces_visibles` l'exclut pour un technicien hors portée du lead (ou sans `crm_voir`) ⇒ 404, lent sous charge, 6 en parallèle bloquent l'enregistrement.
- **Où** — `git grep -n "_visite_url_photo\|records/attachments" ca90980e3 -- backend/django_core/apps/visites` : `selectors.py` (1 définition, 1 appel), `contract_samples/visite_terrain.json`, `visite_planifier.json`.
- **Matrice** (lecteur × rôle) : visite guidée / revue bureau / bloc chantier / calque AVIS24 × (technicien assigné sans crm_voir, responsable, autre société) — technicien `casse` partout ; responsable `tient` ; autre société `tient` (404 voulu).
- **Garde** : `backend/django_core/apps/visites/tests/test_alea_photo_supprimee.py` (technicien sans crm_voir ⇒ 200) — AVIS302.
- **Cible du tour suivant** : oui. **Propriétaire** : lead.
- **Question de sortie** : oui par le test de rôle.
