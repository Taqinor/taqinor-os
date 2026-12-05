# Fiche d'invariant — classe `K-CRENEAU-NON-SERVI`

- **Invariant** : « Toute surface qui liste les visites d'un jour sert le créneau (`heure_debut`, `duree_minutes`, `fin_prevue`) et trie par heure (sans heure en dernier). »
- **Née de** : T1-F1-001, T1-acc-AVIS23 (écart 1). Voisin écarté : T1-acc-AVIS3 (forme `?forme=resume`, choix § 3).
- **Où il peut être violé** — `git grep -n "def ligne_\|def ma_journee(" ca90980e3 -- backend/django_core/apps/visites/selectors.py` :
  | Endroit | Viole aujourd'hui ? | Couvert par la garde ? |
  |---|---|---|
  | `selectors.py::ligne_ma_journee` | oui (aucune heure) | à écrire (AVIS47) |
  | `selectors.py::ma_journee` (tri) | oui (date puis id) | à écrire (AVIS47) |
  | `selectors.py::ligne_resume_visite` | non | `test_visite_terrain.py` (AVIS3) |
  | `selectors.py::ligne_visite_terrain` (liste) | sert pas l'heure ; écran Semaine la fusionne depuis `resume/` | non |
  | `selectors.py::ligne_visite_pour_lead` | à vérifier (fiche CRM lit `resume/`) | non |
- **Matrice** (surface × condition) :
  | Surface | visite avec heure | sans heure | retard d'hier | 2 visites même heure |
  |---|---|---|---|---|
  | Ma journée (jour) | casse (T1-F1-001) | tient (« sans heure ») | tient | casse (tri id) |
  | Ma journée (semaine) | tient | tient | n/a — pas de retard en semaine | tient |
  | Digest du matin crm | casse (lignes sans heure) | tient | tient | n/a — liste |
- **Garde** : test d'invariant dans `backend/django_core/apps/visites/tests/test_l5_gel.py::GelSelecteursTests.test_ma_journee_forme_et_ordre` (forme + ordre), étendu par AVIS47 ; rouge sur `ca90980e3` (clés absentes).
- **Cible du tour suivant** : oui. **Propriétaire** : lead (`PLAN_AUDIT_LEAD.md`).
- **Ce qu'elle ne couvre pas** : l'affichage (l'écran lit déjà `heure_debut`).
- **Question de sortie** : oui, par la forme gelée de `ma_journee`.
