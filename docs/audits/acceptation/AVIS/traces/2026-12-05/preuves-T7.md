# Preuves en direct — tour 7 du L5 visites (05/12/2026)

Pile locale privée, code `dev-visites-l5-t7@6bda1f0cf` (le serveur est celui de `b0abd841f`, seul l'écran change), comptes `rv_t1acc` / `rv_b1acc`. Jouées par l'orchestrateur (Playwright, 390×844) et par `manage.py shell` sur la base de la pile.

- **AVIS71** — PASS après correction. Constat du tour (S3) : avec `navigator.onLine` forcé à faux et le réseau présent (sonde `core/health/live/` → 200), le bandeau général du Layout affichait « Hors ligne — les changements seront synchronisés… » ; il croyait le navigateur. Corrigé (`ui/OfflineState.jsx` passe par la même sonde, `lib/sondeReseau.js`). Rejeu sur le code corrigé, écran « Ma journée » :
  - A. `navigator.onLine` faux, réseau présent, événement `offline` : sonde 200, aucun bandeau « Hors ligne ».
  - B. `navigator.onLine` vrai, transport coupé (`setOffline`), sonde en échec `net::ERR_INTERNET_DISCONNECTED` : « Hors ligne — vos saisies restent sur l'appareil » s'affiche (le bandeau général aussi).
  - C. réseau revenu, événement `online` : plus aucun bandeau en moins de 1 s.
  Vidage au premier plan, brouillons et en-tête « N en attente » : vus aux tours 4 et 6. `navigator.storage.persisted()` vrai au tour 6.
- **AVIS320** — PASS. Visite 133 (Fatima Tazi, Mohammedia, 05/12 à 21:30, 60 min, technicien Anas Revue) :
  - `GET /api/django/visites/visites/resume/?lead=2482` → 200, la ligne finit par `lead_nom` (« Fatima Tazi [t1acc] ») puis `ville` (« Mohammedia »).
  - `GET /api/django/visites/visites/` → 200, chaque ligne finit par `heure_debut` (« 21:30 »), `duree_minutes` (60), `technicien` ({id, nom}), `completude_pourcent` (5, comme le résumé) ; les visites 122 et 123, sans heure, servent `heure_debut: null`.
  - `GET /api/django/crm/leads/2482/visites/` (bureau) → 200, la ligne finit par `heure_debut`, `duree_minutes`, `url` (« /visites/133 ») ; le technicien y reçoit 403 (permission CRM, attendu).
  - `GET /api/django/visites/ma-journee/` → 200, chaque ligne finit par `gabarit` (« toiture »), `points_faits` (1), `points_total` (20) — mêmes nombres que `completude` de l'agrégat (1 / 20).
- **AVIS41** — PASS. Visite 135 (gabarit `ci`, 06/12), heure et durée remises à NULL par `QuerySet.update` ; le lead 2484 porte deux rendez-vous planifiés ce jour-là (10:00 et 14:30, le second créé pour l'essai puis supprimé). `reprendre_heure_rdv` de la migration 0014 rejouée : `heure_debut` = 10:00 (le plus tôt), `duree_minutes` = 120 (gabarit `ci`), `updated_at` inchangé ; visite témoin 134 (déjà une heure) inchangée ; visites 122 et 123 (sans date) inchangées.

Vu en passant : en B, deux bandeaux « Hors ligne » se superposent sur les écrans de visite (le général et celui de la file).
