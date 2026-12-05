# Preuves en direct — tour 2 du L5 visites, rejeu sur le code corrigé (05/12/2026)

Pile locale privée, code `dev-visites-l5-t1@a5714a3ff`, comptes `rv_t1acc` et `rv_b1acc` remis à neuf. Captures : `logs/nightly-qa/playwright/t2b-*.png` (hors dépôt).

- **AVIS47** — PASS. `ma-journee` : ordre 09:00, 11:00, 14:30 ; `heure_debut`, `duree_minutes` 60/60/90, `fin_prevue` 10:00+00:00 (tzdata 2026.6 : Casablanca = UTC+0 à cette date, vérifié dans le conteneur). Cas « sans heure » et « en retard » : couverts par les tests, non joués.
- **AVIS323** — PASS. 3 cartes « Prévue » ; « En route » → « En route depuis 16:18 » = heure de Casablanca ; un seul Itinéraire ; première carte 56 px, autres 48 px ; types en clair ; terminée en fin, opacité 0,7 (rejeu du 1er passage).
- **AVIS324** — PASS. « En route depuis 16:18 », « 09:00–10:00 (60 min) », un seul Appeler / Itinéraire / WhatsApp de 48 px, contraste 18,1:1 ; « Prévue · 14:30–16:00 » sur un brouillon ; PDF seulement si terminée.
- **AVIS325** — PASS. avancement par section (« Point d'eau 1/4 », « Pompe existante ✓ »), « Section suivante », manquant qui ouvre sa section, « Facultatif », aucune × en lecture seule (0 bouton Supprimer après la fin).
- **AVIS337** — PASS. règle `pointer: coarse` présente ; onglet inactif rgb(67,76,112) sur blanc = 8,38:1 ; actif 7,98:1 avec trait de 2 px ; texte atténué 7,88:1 / 7,41:1.
- **AVIS322** — PASS. légende « emplacement · 16:20 » sous chaque photo ; visionneuse titrée par l'emplacement, « Prise à 16:20 · Photo 2 sur 4 », suivante/précédente et flèches clavier ; valeurs en libellés ; Valider / Renvoyer 48 px.
