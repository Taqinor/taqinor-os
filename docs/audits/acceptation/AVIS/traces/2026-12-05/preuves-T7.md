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

## Rejeu du relecteur neuf (huit tâches en échec ou non jouées au tour 1)

Verdicts retenus par l'orchestrateur : AVIS23, AVIS20, AVIS35 PASS (cochées) ; AVIS22 (« Vérifier et terminer » à 100 % non rejoué), AVIS12, AVIS31, AVIS3, AVIS5 PARTIEL : ce que fait le code est prouvé, mais une clause du texte de la tâche décrit autre chose (forme servie, emplacement du bouton, 409 au lieu de 400) — elles restent bloquées jusqu'à réécriture de la clause. AVIS20 : les jalons hors ligne rejoués ici ; qualification, retour terrain et fin de visite hors ligne prouvés aux tours 2 à 6 (AVIS49, AVIS300, AVIS301, AVIS71).

Rapport du relecteur :

# Rejeu T7 — instrument l5vis, code 6bda1f0cf7 (rejeu 05/12/2026)

Verdicts : AVIS23 PASS ; AVIS22 PASS (1 écart de libellé) ; AVIS20 PASS partiel (jalons seuls) ; AVIS12 PARTIEL (forme servie) ; AVIS31 PARTIEL (bouton PDF déplacé) ; AVIS35 PASS ; AVIS3 PARTIEL (clauses périmées) ; AVIS5 PARTIEL (409 voulu, 400 écrit).

## 1. AVIS23 — PASS
- GET ma-journee sert maintenant `heure_debut` (133 21:30, 134 22:15, 132 23:00). Ordre affiché 21:30 / 22:15 / 23:00 = tri par heure (ids 133,134,132 : pas le tri par id). Plus de « sans heure » (écart 1 du T1 levé).
- Bouton principal « En route » 325x56 (T1 : 44). Autres boutons 48.
- 1 geste : « En route » sur la carte -> « Arrivé » 325x56. Après « Arrivé » (et après reload) « Reprendre la visite en cours » est en tête, 325x56, ouvre /visites/133 en 1 toucher.
- Sélecteur Aujourd'hui | Semaine : `aria-pressed` true/false correct. Semaine = 7 jours 05/12..11/12, « 3 visites » le 05/12 triées par heure, « 06/12 · 1 visite 10:00–12:00 », jours vides « Aucune visite ».
- Non rejoué : « sans heure en dernier » (aucune visite du jour sans heure dans les données).
- Captures : t7-23-aujourdhui / semaine / apres-enroute / reprendre.png.

## 2. AVIS22 — PASS (écart de libellé)
- Visite 134 (brouillon) : barre basse « En route » 238x56 y723-779, « Déjà sur place » 120x56 ; la barre d'onglets est à y792 : plus de recouvrement (elementFromPoint = le bouton, clic normal OK). T1 : 44 px et recouvert -> levé.
- Après En route : « Arrivé » 223x56 + « Prévenir le client » ; après Arrivé : « Il manque des éléments » (désactivé) + « Voir ce qui manque » 56 px (visite incomplète).
- En-tête : client, « 05/12/2026 · 22:15–23:45 (90 min) », statut texte, Appeler 101x48 / Itinéraire 104x48 / WhatsApp 114x48.
- Page « Vérifier avant de terminer » : chaque section avec « N manquant(s) » et libellés serveur, 8 boutons « Modifier » 80x48, « Terminer sans qualification » 218x56 DÉSACTIVÉ.
- PARTIEL de texte : l'en-tête dit « Visite complète à 0 % » ; la tâche écrit « 67 % complète ». Non rejoué : « Vérifier et terminer » à 100 % de complétude (aucune visite complète sur l'instrument), lien « Modifier » -> section (non cliqué).

## 3. AVIS20 — PASS sur jalons (qualification/retour/terminer non rejoués)
- Visite 132, hors ligne (`setOffline(true)`) : En route puis Arrivé -> « Départ : Enregistré sur l'appareil », « Arrivée : … », bandeau « Hors ligne — 2 éléments enregistrés sur l'appareil, envoi au retour du réseau » ; base IndexedDB `taqinor-field-outbox`.
- Retour réseau avec `route.abort` sur offlinesync (batch refusé), page fermée (about:blank), puis réouverture en ligne de /visites/132 : un `POST /offlinesync/operations/batch/` part à l'ouverture (démarrage à froid) ; API : 132 `en_cours`, `en_route_le` 20:24:04.524 < `arrivee_le` 20:24:04.730 (ordre respecté). Écart T1 (rien au démarrage à froid) LEVÉ.
- Non rejoué : qualification / retour terrain / Terminer hors ligne, 4xx relancé, GPS dans la charge, `visibilitychange` seul.

## 4. AVIS12 — PARTIEL
- Onglet Visite du lead 2487 (bureau) : boutons « Confirmation », « Rappel la veille », « En route », « Compte rendu » (T1 : absents) -> levé.
- Confirmation : GET /visites/visites/138/messages-client/ 200 ; dialogue FR / Darija (texte arabe darija affiché, avec « lundi 7 décembre », « 15h00 » en français).
- Sans WhatsApp valide : « Aucun numéro WhatsApp exploitable ». Après PATCH lead whatsapp valide : « Envoyer sur WhatsApp » ouvre https://api.whatsapp.com/send/?phone=212661234567&text=… puis `POST …/138/messages-client/rappel_veille/journaliser/ {"langue":"darija"}` ; chatter lead : « WhatsApp ouvert · message de visite · rappel la veille · en darija… ».
- Clause périmée : le texte dit `{confirmation:{fr,darija,wa_me_url}…}` ; le code sert `{messages:[{type, libelle, corps_fr, …}]}`. Repli 404 non rejoué.

## 5. AVIS31 — PARTIEL
- Vérifier (134, brouillon) : « Enregistrer la signature » désactivé à vide et à nom vide, actif après tracé + nom ; « Effacer » 75x48 ; Enregistrer 252x48 (T1 : 44) ; POST …/134/signature/ {nom, data_url:"data:image/png;base64,…"} -> relu « Signée par Rachid Test Rejeu le 05/12/2026 ».
- Écart de clause : « Compte rendu PDF » n'est PAS sur la page Vérifier ; il est dans l'en-tête et seulement si visite terminée (AVIS324 dans le code). Visite 122 (terminée) : 335x48, GET compte-rendu.pdf 200, téléchargé/ouvert ; pas de bloc signature ni canvas (gelée).
- Non rejoué : refus serveur sous le bloc.

## 6. AVIS35 — PASS
Visite 141, qualification devis=a_modifier, devis_details « baisser à 45 000 DH » : GET compte-rendu.pdf 200 (application/pdf, 15127 o). Texte extrait (pymupdf) : « Suite convenue / Devis à modifier », aucun « 45 000 », « DH », ni prix.

## 7. AVIS3 — PARTIEL
- `GET /visites/visites/resume/` (bureau) 200, 33 lignes, clés {id, statut, statut_libelle, gabarit, date_prevue, heure_debut, duree_minutes, technicien, completude_pourcent, photos_count, validee_le, url} + lead_nom, ville (en plus). Tri date_prevue décroissante puis id décroissant (138,96,95,73,70 / 135,114… ; dates nulles en dernier).
- Filtres : ?lead=2422 -> 96,69 ; ?client=2630 -> 96,69,68 ; ?installation=68 -> 96,69,68 ; lead=abc -> 400 ; combinés OK.
- Portée : technicien : 6 visites (132-135,122,123) toutes siennes ; ?client=2630 -> 0 ; installation=68 -> 0.
- Clauses périmées/divergentes : (a) `?forme=resume` sur la liste est IGNORÉ (forme longue : complet, lead, manquants_count, points_*, + heure_debut, technicien, completude_pourcent) ; la forme courte est à /resume/ ; (b) `?forme=bidon` et `?bidon=1` -> 200 (instrument API_QUERY_PARAMS_STRICT=0, confirmé printenv = 0) ; (c) la tâche décrit « tri par date_prevue décroissante puis id » : identique.
- Donnée d'essai créée : lead 2422 rattaché au client 2630, installation 68 -> client 2630.

## 8. AVIS5 — PARTIEL (409 voulu)
Lead 2488 (créé), ce que chaque geste écrit :
- POST visite 139 (J+3 10:00) -> 1 RDV 90 planifié 2026-12-08T10:00Z, lead.visite_prevue_le 12-08.
- PATCH date_prevue 12-10 -> MÊME RDV 90 -> 12-10, aucun 2e RDV. PATCH lead visite_prevue_le 12-12 -> visite et RDV 90 déplacés. PATCH RDV scheduled_at 14/12 09:00+01 -> visite 12-14 « 08:00 » (voir défaut 1). PATCH lead null -> RDV 90 « annule », visite 139 `annulee` date_prevue None.
- Annuler visite 140 (POST annuler) -> RDV 91 annule, lead.visite_prevue_le None. Terminer 141 (complétude contournée par monkeypatch du sélecteur en shell, instrument seul ; l'API renvoie 409 + manquants sur visite incomplète) -> RDV 92 `effectue`, lead.visite_effectuee True.
- Date passée : PATCH visite date_prevue 2026-11-20 -> 409 `state_conflict` ; PATCH lead visite_prevue_le 2026-11-20 -> 409 `state_conflict` nommant `visite_prevue_le` (clause « 400 » périmée). PATCH lead visite_effectuee true -> 400 nommant le champ.
- Visite sans heure (lead 2489) -> 0 RDV, lead.visite_prevue_le posé. book_appointment (shell, lead créé) -> 1 RDV (notes + created_by posés) + visite 142 dérivée ; heure_debut 20:21:16.43 (microsecondes).
- Non vérifiable : `reminder_sent` réarmé (jamais passé à True ici).

## Transversal
- Aucun prix côté technicien : regex MAD/DH/TTC/HT à faux sur /visites, /visites/133, 134, 122 (et ma-journée/Semaine).
- Console : erreurs `ERR_INTERNET_DISCONNECTED` attendues hors ligne ; 403 `GET /crm/leads/2482/visites/` (technicien sur la visite 133) ; 404 `/visites/visites/ma-journee/`, 503 `…/133/mesures/`, `…/133/demarrer-route/`, `offlinesync batch` viennent de la session précédente (503 provoqués).
- Défauts vus : (1) S3/S2 ? — conversion fuseau : instrument tzdata renvoie Africa/Casablanca = UTC+0 en décembre ; RDV 10:00 pour visite 10:00 (UTC), pas +01 — environnemental, à confirmer en prod. (2) S3 : 403 du technicien sur `crm/leads/<id>/visites/` à l'ouverture de sa visite (bruit console). (3) S3 : `heure_debut` avec microsecondes quand le RDV dérive d'un datetime.now.
- Données d'essai créées (instrument seul) : leads 2488-2489 + « T7 Book », visites 139-143, RDV 90-93, lead 2487 whatsapp valide, lead 2422 client 2630, installation 68 client 2630, visite 134 signée, 132/133/134 démarrées.
