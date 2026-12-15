# File des lanes — calepinage L5 (tenue à jour par l'orchestrateur)

Règle : à chaque retour d'agent, compter ceux qui tournent ; sous la cible, lancer aussitôt la première ligne « prête » dont les fichiers sont libres. Mise à jour : 15/12/2026 ~04 h 40 UTC.

## En cours
| Agent | Branche | Fichiers pris |
|---|---|---|
| Lane relecture partagée (reprise) | lot24/production-en-cours | `simulationFraiche.js`, PanneauProduction, EtapePanneaux, ToitureDesign, ResumeAtelier |
| Lane listes à blanc | lot25/listes-a-blanc | commandes neuves (ACAL2061 / 2059 / 2065) |
| Lane liste des devis, suite | lot25/liste-devis-3 | `calepinage/services/electrique.py`, `selectors_conception.py` |
| Lane outil de toit 4 | lot25/outil-toit-4 | `roof-tool-pro11.ts`, `zones.ts`, cadrage, alignement des rangées |
| Lane documents | lot24/suite-preuves | `decisions.yml`, plan, traces |
| Critique simulation-resynchro | (lecture) | — |
| Critique lot 25 a (défauts, types) | (lecture) | — |
| Rejeu R93 (le seul qui simule) | pile de revue | — |

## Prêtes à lancer (dans l'ordre)
1. Critique opus de `lot25/presentation-mesure` (1dd6d8ee7, 030d490a8) — dès maintenant.
2. Critique opus de `lot24/production-en-cours` après la reprise — au retour de la lane.
3. Critique opus de `lot24/ombre-toit` (6d3dda43f) + rejeu à l'écran — demande une pile qui sert la branche (après la fusion du lot 24, rebâtir la pile sur main + branche).
4. Vérificateur opus de la trace R93 — au retour du rejeu.
5. Rejeux suivants, un seul qui simule à la fois : R87 (Résultats, rapport), R88 (Documents, devis créé), R90 (fixation, pompage ; écrit le catalogue), R78, R79, R80.
6. Lane « jumeaux de la borne basse onduleur » : `ventes/solar_design.py` l.347/417/509/534/786, `domain/catalogue.py` l.288 non alignés sur `verdict_panneau_onduleur` — après la mesure sur la pile (commande `mesurer_verdicts_demarrage`).
7. Lane `BoutonDevis.jsx:729-739` : le bouton « Resynchroniser » encore offert sur un devis signé côté écran — après le pli de `lot24/simulation-resynchro`.
8. Lane ACAL1666, divergences restantes : `_materiel_des_lignes` préfère l'onduleur de l'option « avec » ; identifiants imposés non filtrés par `_produit_actif` — après la critique.
9. Lane « 1 bon sur 10 à côté de 4 à régler » (`GroupesPretAEnvoyer.jsx:389`) — DÉCISION du fondateur d'abord (compter les bons sur les contrôles à verdict ?).
10. Lane mise en page R86 D4, D5, D7 (causes à établir à l'écran d'abord : relecteur).
11. Lane R86 D6 : « Onduleur à désigner » contre « 1 onduleur 5 kW » (cause à établir).
12. Lane tsc restant de l'outil de toit : `shadingUi.ts` 1361 et 1685, `prefill.ts` 687 / 690.
13. Lane `selectors_publicite.py:299` (économie du plan lue en repli, dormant) et note de schéma `etude_schema.py:252-257`, `:541`.
14. Lane visionneuse publique `viewerOnly.ts:557` (gris sans thème) et jupe de toit en pente (`scene3d.ts` ~1980, même fausse ombre possible) — après `lot24/ombre-toit`.
15. Lane ACAL1801, ACAL1445, boussole de `BuilderCarte.jsx` (à établir à l'écran).
16. Lane re-simulation ou migration des résultats rangés avant `baa46be67` qui disent encore « HelioScope lue » — liste à blanc d'abord.
17. Lane terrain : « Enregistrer » après un calcul largeur × profondeur sur un champ tracé — DÉCISION d'abord.
18. Lane ranger l'empreinte de la pose dans le résultat de simulation (liste des calepinages) — DÉCISION de contrat d'abord.

## Attend le fondateur
- ACAL1280 : tailles de texte 13 et 15 px (15 px voulu par la maquette v2, hors de l'échelle demandée).
- ACAL1523 (« multiple de 20 »), ACAL1540 (formulation).
- Liste du niveau 15 : 115 devis non signés changeraient de chiffre (copie anonymisée).
- ACAL2054 : un devis envoyé non signé doit-il monter de niveau à la resynchronisation ?
- Relevé : trois pans séparés de 9 cm chacun → jours cumulés ignorés (à confirmer).
- Points 9, 17, 18 ci-dessus.

## Tenu hors du lot 24
- `lot24/ombre-toit` (jamais vu à l'écran), `lot24/liste-devis` (gain négligeable, non pliée).
