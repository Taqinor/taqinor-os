# Fiche d'invariant — classe `K-DELAI-DEPASSE`

- **Invariant** : « Un envoi sans réponse finale (délai dépassé, passerelle 502/503/504) est mis en file avec UN message ; jamais trois toasts, jamais un texte affiché comme enregistré puis perdu. »
- **Née de** : T1-F1-010, T1-F1-013.
- **Cause** : `frontend/src/lib/offlineOutbox.js::queueIfOffline` relance toute erreur porteuse d'une réponse (`if (err?.response) throw err`) — une passerelle 504 n'est jamais filée (probable pour 013) ; l'intercepteur `frontend/src/api/axios.js` ajoute « La connexion a expiré » / `MESSAGE_ECRITURE_EXPIREE` au message de file (lu, 010).
- **Où** — `git grep -n "queueIfOffline(" ca90980e3 -- frontend/src` : 5 appels, tous dans `features/visites/visitesOffline.js`.
- **Matrice** (geste × condition) : qualification, retour terrain, mesures, jalons, terminer × (ECONNABORTED, 502, 503, 504, 4xx) — 4xx `tient` (relancé, voulu) ; ECONNABORTED `tient` pour la file mais `casse` (3 messages, 010) ; 502-504 `casse` (013).
- **Garde** : `frontend/src/lib/offlineOutbox.erreurHttp.test.mjs` (504 ⇒ en file, 400 ⇒ relancé) — AVIS301 ; écran : AVIS58.
- **Cible du tour suivant** : oui. **Propriétaire** : deploy + lead.
- **Question de sortie** : oui pour la file ; le nombre de messages reste au rejeu.
