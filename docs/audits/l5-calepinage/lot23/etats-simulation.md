# Lot 23 — états « Enregistré » et « simulation » de l'atelier (rejeu R85)

## O-2 — une production « simulation » sous une pose jamais simulée

1. D'où : la case Production du Total (Expert, `apps/web/src/scripts/roofPro11/affichageErp.ts:219-224`) reçoit `chiffrage.simulation` de `chiffrageAvecSimulation` (`pages/ventes/ToitureDesign.jsx:571-579`), et la bande Guidé de l'étape Panneaux reçoit `productionPubliee` (`etapes/panneaux/sources.js`).
2. Champ servi : `GET resultat/` → `production.total.p50_kwh`, gardé par `simule === true && simulation_perimee === false` (`p50Frais`, la garde de l'étape Résultats).
3. Condition fautive : cette garde dit que la simulation est fraîche pour le document ENREGISTRÉ, rien de plus. Rien ne la coupait quand la scène à l'écran différait du document (« Modifications non enregistrées »). `publieePourLaPose` ne compare que le nombre de panneaux : une cheminée relevée (ombre ≈ 22 %) avec le même nombre gardait le chiffre.
4. Correction : la coque publie « scène modifiée » (`publierPoseModifiee`, `atelier/simulationFraiche.js`). Pendant ce temps, `useSimulationEtDuree` ne rend aucun P50, donc ni le Total du constructeur ni le résumé n'en reçoivent, et la bande Panneaux omet la production publiée.
5. À sa place, l'écran montre la production du constructeur sous son propre nom (« Production · conception » ou la raison sans valeur). Après « Enregistrer », la garde serveur reprend la main.

## O-1 — « Enregistré » avec 5 panneaux, document servi à 0

1. Cause (côté `apps/web`, non corrigée ici) : `apps/web/src/scripts/roofPro11/tailleAuto.ts:23-27` (`documentVierge`) tient pour vierge un document ENREGISTRÉ dont les zones n'ont aucun panneau. `tailleAutoPermise` (`:32-36`) laisse donc le constructeur poser d'office la cible des factures au rechargement (« Posé d'après les factures… : 5 panneaux »).
2. Ce qui est servi : `GET calepinages/<id>/` → `layout_nb_panneaux` = 0 (`nb_panneaux_du_document`). Ce qui devrait l'être à l'écran : la pose du document (0 panneau), ou un geste du constructeur qui compte comme une modification.
3. Puis `pages/ventes/ToitureDesign.jsx:386` (ACAL1661) adopte cette scène d'avant tout geste comme référence : `modifiee` reste faux, et la barre dit « ✓ Enregistré » sur la seule fin de la requête.
4. Garde côté atelier (`coque/CoqueAtelier.jsx`) : « Enregistré » ne s'affiche que si le serveur a relu le document (`GET` du détail, `lu`) ET que la pose à l'écran (`totalPose`) a le même nombre de panneaux que `layout_nb_panneaux`. Sinon : « Modifications non enregistrées ».
5. Limite : seul le nombre de panneaux est comparé, pas la géométrie. La correction de fond reste dans `tailleAuto.ts` : un document enregistré n'est jamais vierge.
