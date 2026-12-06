# Finale L5 visites — preuves en direct des corrections (06/12/2026)

Pile locale privée (`l5vis-*`, écran 127.0.0.1:4061, API 8061) servant `dev-visites-l5-finale@43ab52c79f`.
Rejeu Playwright par l'orchestrateur, téléphone 390×844 puis bureau 1440×900, Chromium seul.
Scripts : `logs/nightly-qa/playwright/preuve-finale-tel.js`, `preuve-finale-bureau.js` ; captures `finale-preuve-*.png`.

| Correction | Ce qui a été mesuré | Verdict |
|---|---|---|
| D1 — rappel au client selon la date | visite demain : « demain, » ; visite du jour : « aujourd'hui, » ; visite passée : `perime: true` et l'écran refuse d'écrire au client | PASS |
| D2 — visite en retard sur Ma journée | titre « Visite en retard », « En retard de 6 jours (30/11) » | PASS |
| D3 — retard sur l'écran de la visite | `/visites/111` : repère `visite-retard` présent | PASS |
| D4 — rendez-vous dépassé dans la liste des retards | `/visites/delais` : 3 lignes « Rendez-vous de visite dépassé · depuis 6 ou 7 j », dont la visite 111 | PASS |
| D6 — le technicien reçoit le rappel | notification du technicien de la visite 109, lien `/visites/109` | PASS |
| K6 — démarrer en 2 gestes | bouton d'accueil (56 px) « En route » puis « Arrivé » → visite `en_cours` | PASS |
| K6 — photo en 2 gestes | envoi parti après 2 gestes, « Photo gardée. » | PASS |
| K7 — cibles au doigt | 76 cibles, 0 sous 48 px (3 listes cachées d'1 px écartées), 4 tailles de texte | PASS |
| K9 — tableau de bord | 4 listes de définitions, 0 invalide ; lien chiffré souligné, couleur du texte | PASS |
| K12 C2 — journée hors ligne | copies gardées, visite 110 ouverte hors ligne, bandeau « Sans réseau : journée affichée telle que gardée sur ce téléphone. » | PASS |
| Carte (Reda, 05/12) | l'API sert 3 visites validées et 11 « client signé » ; les deux pastilles sont éteintes à l'arrivée (151 marqueurs), 154 puis 165 une fois allumées ; visite 113 = validée, 114 = client signé | PASS |

## Non rejoué
- K12 C1 (photo prise hors ligne sous WebKit) : correction testée en vitest, pas rejouée sous WebKit. Reste dû sur un vrai iPhone (AVPH1).
- K12 C3 (appli rouverte hors ligne : écran bloquant) : non corrigé, tâche AVIS340.
- K8 (beauté, 2 paires sur 6) : non repris dans cette vague, tâche AVIS341.
