# Preuves en direct — tour 6 du L5 visites (05/12/2026)

Pile locale privée, code `dev-visites-l5-t4@b0abd841f`, comptes `rv_t1acc` / `rv_b1acc` (remis à neuf : visites 132-138). Captures : `logs/nightly-qa/playwright/t6-*.png` (hors dépôt).

- **AVIS70** — PASS. `/visites/tableau-de-bord` (bureau) : les 32 chiffres cliquables cliqués un à un (« À traiter » 10, 4 délais, 4 cartes de période, part du premier coup, 5 semaines, 6 techniciens) — la liste ouverte porte exactement le nombre annoncé (10 → 10, 33 → 33, 12 → 12, 31 → 31, 11 → 11, 6 → 6), 0 écart ; requête `tableau-de-bord/liste/?indicateur=…&periode=30` 200 ; aucun prix dans les listes. Les chiffres à zéro ne sont pas cliquables. Vu au tour 3 : boutons de période hauts de 32 px.
- **AVIS50** — PASS. Ma journée (technicien, 390×844), trois visites du jour à 21:30, 22:15, 23:00 : « Prochaine visite » épingle 21:30 (la plus proche, pas la première de la liste), puis « Ensuite » 22:15 et 23:00 ; bouton principal 325×56, tous les autres 48 px de haut (Ouvrir, Appeler, WhatsApp, Itinéraire, Aujourd'hui / Semaine) ; statut en texte avec icône ; aucun prix. Planifier (bureau) : les 7 contrôles de la première étape ≥ 48 px (champs 606×48, bouton 225×56) ; les étapes suivantes ont été mesurées au tour 2 (AVIS333).

Corrections revues à l'écran :
- AVIS323 (vue Semaine) — visite 132 arrivée : la carte du jour et la ligne de la semaine portent le même texte « En route à 19:18 · Arrivé à 19:33 ».
- AVIS57 / AVIS150 — visite 133 avec une seule photo, déposée par le client sur la page publique : en-tête « 0/5 photos », onglets Toiture 0/8, Tableau 0/4, Emplacement onduleur 0/7, Général 0/1 ; la photo figure sous « Photos envoyées par le client (1) ».
- AVIS301 — mesures sous 503 : une seule mention « Mesures : Enregistré sur l'appareil », aucun toast ; « En route » sous 503 (corps au détail brut), lot de rejeu sous 503 puis retour en ligne : aucun `role="alert"`, aucun texte brut du serveur ; frappe puis clic sur « Enregistrer les mesures » sans quitter le champ : un seul PATCH.
- AVIS53 — page Vérifier : « Pente du toit (°) : 26 ».

Aucun prix côté technicien, aucun 4xx/5xx inattendu.
