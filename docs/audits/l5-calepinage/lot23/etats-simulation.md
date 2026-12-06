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

## O-7 — faux « Simulation à refaire … Relancez-la » pendant ~2 min après chaque enregistrement

1. Cause serveur (non corrigée ici) : au niveau de règles ≥ 15, `backend/django_core/apps/calepinage/services/simulation_auto.py:199-206` (`_lancer`, `par_le_moteur`) émet `pose_enregistree` et la file du moteur unique (`apps/ventes/conception/receivers.py:302-305`, `mettre_en_file`) simule la pose. Ce chemin n'écrit AUCUN marqueur `{hash_entree, job_id}` (contrairement à `:228-230`).
2. Donc `etat_simulation_automatique` (`simulation_auto.py:122`, `:134`) sert `simulation_automatique: {en_cours: false, job_id: null}` pendant toute la simulation du moteur, à côté de `simulation_perimee: true` (empreinte neuve). Ce qui devrait être servi : `en_cours: true` tant que le job du moteur pour ce calepinage est en file ou en cours (marqueur posé avec l'identifiant de ce job, ou lecture de la file du moteur).
3. Cause front (corrigée) : même quand le serveur sert `en_cours: true` (chemin direct, `:208-231`), la bande de l'étape Panneaux (`etapes/EtapePanneaux.jsx`, `PuceResume`) ne lisait que `simulation_perimee` : elle disait « Simulation à refaire … Relancez-la ». `resultat/` n'était relu qu'à l'enregistrement : le chiffre ne revenait pas à la fin.
4. Correction : en file ou en cours (`simulation_automatique.en_cours`), la bande dit « Simulation en cours … », jamais « à refaire ». Le kWh périmé reste omis. `resultat/` est relu d'elle-même (bornes `RELECTURES_SIMULATION` × `INTERVALLE_SIMULATION_MS` de `simulationFraiche.js`), et le chiffre frais revient sans nouvel enregistrement.
5. Limite : tant que le serveur sert `en_cours: false` sur le chemin du moteur (point 2), l'écran ne peut pas savoir qu'une simulation tourne. Le faux « à refaire » du rejeu R85 y reste jusqu'à la correction serveur. Aucune supposition côté écran.

## ACAL1829 — la ligne « max » (carte « Le plus de panneaux ») vide

1. Constat d'origine : `verdicts-R82.md` (O7, « RÉEL, hors périmètre (ACAL1829) »). `ligneMax` valait `''` sans `max`, `memoire.max` ni `besoin.tiennent`, et la carte n'affichait que son titre.
2. Déjà corrigé avant ce lot : commit `6b6a2624a` (« R82 O7 — la carte « Le plus de panneaux » n'est plus jamais vide »), ancêtre de `origin/main`. `etapes/EtapePanneaux.jsx` (`CombienDePanneaux`) : `motifMaxSansChiffre` est une phrase non vide dans TOUTES les branches où `ligneMax` est vide. Ce sont « Le constructeur du toit ne donne pas encore ce chiffre. », la cause mesurée de « Aucun panneau ne tient… », ou « Ce chiffre se connaît dès que cette carte est choisie. ».
3. Dans ce code, `ligneMax` n'est non vide que si `figuresMax.panneaux` est un nombre > 0 : la ligne porte alors au moins « N panneaux ». Aucune combinaison ne rend la carte vide.
4. Preuve : tests `R82 O7 — « Le plus de panneaux » sans chiffre connu dit pourquoi…` et `R82 O7 — rien ne tient…` (`EtapePanneaux.test.jsx`), verts sur cette branche (fichier entier : 118 tests passés après O-7).
5. Statut : CONTESTÉ (le constat ne se reproduit plus sur la base de ce lot). Aucun code modifié. Piste non vérifiée, laissée à juger : `memoire.max` (chiffres lus quand la carte était posée) prime sur `besoin.tiennent` lu en direct. Après un changement de module ou de toit, la carte peut dire l'ancienne taille.
