# Tâches : mes écrans face aux maquettes (390 px d'abord, puis 1440)

À chaque paire, la maquette est à gauche et l'écran réel à droite, même compte, même heure : [390 px](maquettes-390.png), [1440 px](maquettes-1440.png), [fiche ouverte par un rappel](maquettes-rappel.png).
Les 24 autres écrans : 390 px [agenda et projets](maquettes-390-agenda-projets.png), [le reste](maquettes-390-autres.png) ; 1440 px [agenda et projets](maquettes-1440-agenda-projets.png), [le reste](maquettes-1440-autres.png).
Sources : `docs/taches/maquettes/` et, pour Aujourd'hui et « Reporter », `Taches-TelAujourdhui`, `Taches-TelReporter` de la campagne.

| Écran | Verdict | Écart corrigé |
|---|---|---|
| Aujourd'hui | PROCHE | 1 à 4, 7 à 10 |
| Agenda, semaine | PROCHE | 5, 6 |
| Fiche | FIDÈLE ; ouverte par un rappel : ÉLOIGNÉ avant, FIDÈLE après | 11, 12 |
| Saisie | FIDÈLE | 13 |
| Agenda : Jour, Mois, À venir, Planifier ma semaine | PROCHE | 24, 25 |
| Projets : liste, projet (Liste, Tableau, Chronologie), Planifier, Archive, Modèles | PROCHE | 26 |
| À trier, Fiche « Plus », Bilan, Revue, Mon rythme | PROCHE | aucun |
| Recherche ; Réglages et rubriques ; Mon iPhone ; Supprimées | PROCHE | 27, 28 |
| « Mes rappels » | ABSENT, justifié | 14 |
| Vue d'équipe | ABSENT, justifié | 15 |

**Corrigés**
1. 390 : la raison d'une ligne proposée était coupée au milieu du nom du projet.
2. 1440 : le projet était écrit deux fois sur la même ligne proposée.
3. 390 : « Chantier … » illisible à côté d'une échéance : la durée cède sa place.
4. 1440 : marges comptées deux fois, noms coupés dans « Mes projets » (« Recrutement technici… » l'est encore d'une lettre : la barre de l'ERP prend 240 px).
5. 390 : deux bandeaux (férié, « Ajoute ton agenda ») prenaient 130 px au-dessus de la semaine ; les jours d'abord, les bandeaux dessous.
6. 390 et 1440 : « Semaine » touchait le bord de son bouton.
7. « prévue 31/12/2026 » le 4 janvier : « prévue jeu. 31 déc. » (l'année se dit à plus de 13 jours).
8. « pour atteindre ton objectif de 5 tâches » alors que 6 étaient déjà prévues : « ton objectif du jour : 5 tâches ».
9. 390 : « échéance dépassée le 28/12 · D. » : la pastille du projet seule quand le nom n'a plus la place.
10. 390 : « relancer Ha… » en attente : le nom de la personne passe avant celui du projet.
11. Fiche ouverte par un rappel : trois boutons nus, sur deux lignes, sans dire ce qui sonne ; maintenant « Rappel · 08:55 » et ses trois réponses sur une ligne.
12. Si deux rappels ont sonné, la fiche parlait du plus ancien : elle parle du dernier.
13. Le drapeau manquait sur la puce de priorité.
24. Mois : les jours passés semblaient vides, parce qu'une tâche faite sans jour prévu n'a de place dans aucune case. La case dit « 5 faites » (un point vert sur iPhone).
25. « À placer » et Planifier ma semaine : le point devant un projet était noir ; il a la couleur du projet.
26. 1440 : « Faites 12 » d'un projet était décalé des autres titres.
27. 390, Recherche : quatre rangées de filtres avant le premier résultat ; une seule, qui défile, « Plus de filtres » toujours visible.
28. 390 : le bandeau des jours fériés poussait le texte de chaque rubrique des Réglages (Vie privée, Mes données) ; il reste à l'accueil des Réglages.

**Justifiés**
14. « Mes rappels » : aucune maquette, aucun texte de référence. Un rappel se voit sur sa ligne (cloche), dans la fiche (« Plus »), et quand il sonne (n° 11).
15. Vue d'équipe : D-TCH-1, Tâches est privé. Confier un travail passe par une activité de l'ERP, qui arrive dans « Prévu ».
16. Barre du bas « Apps » en premier, titres de section gris, pastille « À trier » rouge : la maquette la plus récente et la barre commune de l'ERP.
17. « Aujourd'hui » au lieu de « Garder » sur une ligne proposée ; « échéance demain » au lieu de « mer. 25 » : textes.md.
18. « Reporter » : un toucher reporte au prochain jour travaillé, les autres jours sont sous la puce du jour ; la maquette `TelReporter` ouvre une feuille de cinq choix. textes.md garde le geste à un toucher.
19. Un retard reste en noir, en mots ; rouge pour aujourd'hui seulement (TT-112). La maquette `TelAujourdhui` l'écrit en rouge.
20. Une tâche faite part dans « Faites », sauf ★ (regles.md §4.2) ; la maquette de 15 h la laisse barrée en place.
21. Semaine à 390 : lignes de 44 px (cible du doigt) au lieu de 24. À 1440 : « À placer » est derrière un bouton, la barre de l'ERP prend sa colonne.
22. Pas de micro dans la saisie : celui du clavier. « 4 h 30 pour 4 h », « Planifier avec le Copilote » : ajoutés après la maquette.
23. Visite à Témara, lead Ouazzani, 10:30, notes : données absentes du jeu d'essai, rien d'inventé.
29. Mois : « · échéance » sans titre (R3-124) ; les titres des tâches faites des jours passés restent en Semaine et dans la recherche « Faites aussi ».
30. « Plus tard » au lieu d'« En réserve » (R3-150) ; « relancer … » pour une attente écrite à la main (textes.md) ; « Dicté · hier », « Noté » non dits dans À trier (textes.md, mentions servies).
31. Salon Solaire Expo sans « à surveiller » : la règle (d) d'`echeance_menacee` demande 5 tâches faites en 28 jours, il en a 3 (regles.md). Proposé au fondateur, liste 9.
32. Santé du projet : « pas prêt pour le ven. 4 » au lieu de « 10 jours travaillés, il en reste 8 » (R2-034).
33. Projet : ni « 7 faites » sous chaque colonne du Tableau, ni barre pleine largeur : le titre dit « 7 sur 8 », la vue Liste ouvre « Faites ».
34. Chronologie : les barres de la maquette supposent des étapes datées ; celles du jeu d'essai n'ont qu'un jour, donc un point (R3-130).
35. Planifier le projet : dans la page, et non en feuille ; mêmes questions, mêmes choix.
36. Revue sans tuiles « jours à l'objectif » (R3-003) ; pas de « ‹ Aujourd'hui » en haut de Mon rythme, Réglages et Supprimées : le menu y mène.
37. Agenda : pas de barre « À placer » à 390 en Mois ; elle est en Semaine et dans Planifier.
38. Heures « 08:30 AM » : langue du navigateur d'essai, pas l'écran. Archive, Modèles, Supprimées vides, férié du 18 absent : jeu d'essai.
