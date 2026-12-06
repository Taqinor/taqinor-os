# Lot 23 — états « Enregistré » et « simulation » de l'atelier (rejeu R85)

## O-2 — une production « simulation » sous une pose jamais simulée

1. D'où : la case Production du Total (Expert, `apps/web/src/scripts/roofPro11/affichageErp.ts:219-224`) reçoit `chiffrage.simulation` de `chiffrageAvecSimulation` (`pages/ventes/ToitureDesign.jsx:571-579`), et la bande Guidé de l'étape Panneaux reçoit `productionPubliee` (`etapes/panneaux/sources.js`).
2. Champ servi : `GET resultat/` → `production.total.p50_kwh`, gardé par `simule === true && simulation_perimee === false` (`p50Frais`, la garde de l'étape Résultats).
3. Condition fautive : cette garde dit que la simulation est fraîche pour le document ENREGISTRÉ, rien de plus. Rien ne la coupait quand la scène à l'écran différait du document (« Modifications non enregistrées »). `publieePourLaPose` ne compare que le nombre de panneaux : une cheminée relevée (ombre ≈ 22 %) avec le même nombre gardait le chiffre.
4. Correction : la coque publie « scène modifiée » (`publierPoseModifiee`, `atelier/simulationFraiche.js`). Pendant ce temps, `useSimulationEtDuree` ne rend aucun P50, donc ni le Total du constructeur ni le résumé n'en reçoivent, et la bande Panneaux omet la production publiée.
5. À sa place, l'écran montre la production du constructeur sous son propre nom (« Production · conception » ou la raison sans valeur). Après « Enregistrer », la garde serveur reprend la main.
