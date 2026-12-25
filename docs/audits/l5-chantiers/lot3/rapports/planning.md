**PLA6-M1b, position d'un chantier (24/12/2026) : avant ce lot, AUCUN écran ne permettait de la saisir. Champs exacts : `Installation.gps_lat` et `Installation.gps_lng` (`models_installation.py`). Elle se saisit maintenant au Planning ; le champ manque toujours sur la fiche du chantier.**

# Lot `planning` — rapport de la session de construction (24/12/2026)

Branche `lane/l5ch3-planning`, partie de `origin/dev-l5-chantiers-lot3` (3449a0eb). Onze commits poussés, un par écart ou par tâche. Rien n'a été vu sur la pile : tout ce qui suit est prouvé par jsdom et par la feuille de style, le verdict à l'écran reste à rendre.

Contrôles finaux (sur le dernier commit) : `npx eslint` sur `PlanificationPage.jsx`, son test et `installationsApi.js` : aucune sortie d'erreur ; `npx vitest run PlanificationPage.test.jsx PlanificationGrille.test.jsx src/features/installations/ecrans` : 4 fichiers, 93 tests passés ; `node --test PlanificationGrilleContrat.test.mjs jetons-v2.test.mjs` : 11 passés, 0 échec ; `scripts/check_api_contract.py` : OK, 2415 appels résolus ; `check_api_shapes.py`, `check_routes_appelees.py`, `check_ownership.py` : OK. `check_forme_code.py --base origin/main` : NON CONCLUANT ici (« clone superficiel : garde inopérante ») ; le fichier fait 1 704 lignes, sous le seuil de 2 000.

| Écart / tâche | Sha | Ce qui est fait | Test |
|---|---|---|---|
| 1 | 667ebc30 | Case vide : « Libre » | rouge avant, vert après |
| 2 | cde8d594 | Détail d'une carte en une phrase, espace insécable avant « · » ; nom du client en entier (plus d'ellipse) | vert (rouge non lancé) |
| 3 | 3f604574 | Plein cadre : plus de hauteur fixe ni de défilement dans la grille ou la colonne ; l'écran fait au moins la fenêtre, au-delà la PAGE défile ; tête des jours et légende collées | rouge avant, vert après (règles de la feuille) |
| 4 | 4ace3346, 4ec2bad6 | Sélecteur « Affichage » Semaine / Mois / Carte ; recherche (« Chantier, équipe, ville ou référence ») et « Tout est à jour · heure » dans l'en-tête ; « Autres vues » reste joignable | vert |
| 5 | ed344ed1 | « À placer » : poignée à gauche, cadenas sur la carte qui attend, « Glissez… » toujours dite, sous-titre « prêts à poser, sans date » | vert |
| 6 forme | fda9483b | Charge « N jours · lun. 21 au … », « Lundi en double », « L'Équipe Hamza a deux chantiers le même jour », coche du bouton or | vert |
| ACHT1527 | d8367600 | Charge lue sur `premier_jour` / `dernier_jour` / `jours_indisponibles`, remède nommé par `nom_personne` (+ équipe), légende servie à quatre entrées | vert |
| ACHT1900 | 6c444408 | Hachures « Congé / Toute l'équipe » (absence d'une personne : fond uni, nommée) ; dialogue « Équipe indisponible » (équipe, du, au, type, motif), retrait confirmé ; refus dit avec son champ | vert (4 tests) |
| ACHT1901 (écart 7) | bd427d02 | Bande « Météo sur les sites » : pastille le seul jour à risque, rappel sur la carte ; rien si `meteo` est nul | vert |
| ACHT1902 | 92e94db1 | Carte de pose en pointillé « Client à confirmer » / « Le client propose le … », lue sur `confirmations-date-pose` en lot | vert (2 tests) |

Contrats lus : `origin/lane/l5ch3-srv-syntheses` 5a4f14dc (`chantiers_planning_semaine.json`) et `origin/lane/l5ch3-srv-terrain` 99f54bc4 (`chantier_confirmation_date_pose.json`). Depuis le pli, le test lit l'exemple partagé (voir « Reprise après le pli »).

Lecteurs trouvés avant de changer une valeur : « Autres vues » et la liste « Vues de la planification » sont lues par `e2e/acceptation/adrg.spec.js`, `adrg9.spec.js`, `adrg14.spec.js` (gardées telles quelles) ; `GestePlanifier` par Aujourd'hui, Matériel et la fiche (inchangé, leurs tests passent) ; `technicien_nom` du remède par le dialogue « Planifier » (gardé, `nom_personne` ne sert qu'à la phrase) ; « Aucun chantier » du Planning n'avait pas d'autre lecteur.

Gardé ou non fait, et pourquoi :
- « Nouveau chantier » : GARDÉ absent (D-CHL5-12).
- « Ctrl K » dans le champ de recherche : fichier de la coque (lot transverse, ACHT1525).
- « Soleil · 19° » par jour : ni ciel ni température servis (dit par le contrat) ; seuls les risques s'affichent.
- Carte « Proposé ici » (bleu nuit pointillé) : non servie (une proposition vise un technicien) ; la légende servie la cite quand même.
- « 2 manquent », « En retard de 2 jours », nombre de panneaux, « véhicule au garage jusqu'au … » sous le nom de l'équipe : aucune clé servie.
- « Prête : matériel, acompte et dossier 82-21 en règle » gardé à la place de « matériel complet, acompte reçu » : le serveur vérifie trois points.
- Une indisponibilité d'une personne SANS équipe (`equipe_id` nul) n'est pas dessinée : la grille n'a pas de clé pour retrouver sa ligne.
- `PosePrevueField.jsx` : non touché, aucun écart ne le demandait.

À juger à l'écran (1440×900) : la hauteur des bandes à trois et à six équipes, la légende collée en bas quand la page défile (dépend d'un ancêtre sans `overflow`), l'ordre recherche / « Tout est à jour » / « Autres vues » dans l'en-tête, la place du bouton « Équipe indisponible » à gauche du sélecteur, les hachures et la pastille météo, la vue « Mois » (une lecture par semaine) et la vue « Carte » (Leaflet, non rendue sous jsdom).

Fichiers partagés touchés (ajout seul, en fin de bloc) : `frontend/src/api/installationsApi.js` (`saisirIndisponibiliteEquipe`, `retirerIndisponibilitesEquipe`, `getConfirmationsDatePose`). `PlanificationGrilleContrat.test.mjs` : la liste des écritures permises gagne les deux routes d'indisponibilité.

## Reprise après le pli des lots serveur (24/12/2026)

`origin/dev-l5-chantiers-lot3` fusionnée deux fois (`--no-ff`, jusqu'à d865e110), aucun rebase. Reproduit ici : 8 échecs dans `PlanificationPage.test.jsx` ; le neuvième (écart 2) est la fin de ligne CRLF du poste fixe.

- Cause : la forme du contrat n'a pas changé depuis ma lecture (seule la phrase météo est reformulée). C'est la fabrique de test `lot3()` qui était en faute : elle ajoutait une « Équipe Youssef » que l'exemple plié contient déjà, et quatre tests prenaient l'exemple partagé pour la réponse d'un serveur d'avant le lot 3. AUCUN changement d'écran n'était nécessaire ; `PlanificationPage.jsx` et `66-planning.css` sont inchangés.
- Correctif (4ad28898) : `lot3()` est l'exemple partagé tel quel ; `avantLot3()` en retire les clés du lot 3 pour les tests de repli ; les comptes (indisponibilités, jours, charge, légende, repères de la carte) se calculent sur l'exemple ; les formes d'ACHT1902 viennent de `chantier_confirmation_date_pose.json`. Limite : les tests nomment encore des clients et des équipes de l'exemple, un renommage les casserait.
- Écart 2 : expression régulière avec `\r?\n`. Prouvé en convertissant la feuille en CRLF le temps d'un run : 41 passés sur 41, feuille rendue ensuite.
- Contrôles après la seconde fusion : `PlanificationPage.test.jsx` et `PlanificationGrille.test.jsx` verts ; `PlanificationGrilleContrat.test.mjs` vert ; eslint, `check_api_shapes.py` et `check_ownership.py` : code 0.

Rouge sur la branche d'intégration, hors de mes fichiers, NON corrigé :
- `AujourdhuiChantiers.test.jsx`, 2 échecs (ACHT1901, phrase météo reformulée au contrat ; ACHT1904, « Client sans nouvelle depuis 9 jours (attente de livraison). ») : lot `aujourdhui`.
- `jetons-v2.test.mjs`, ACHT1100 : `71-reception.css` lit `--ch-reception-part`, posé en ligne par `ReceptionChantier.jsx` et absent des jetons : lot `reception`.
- `check_api_contract.py` : la route publique `…/date-de-pose/` n'existe pas encore. Elle est dans 242e86b0 (`lane/l5ch3-srv-terrain`), pas plié. Le même commit porte `chantiers/confirmations-date-pose/`, que lit le Planning : tant qu'il n'est pas plié, aucune carte « Client à confirmer » ne s'affiche (lecture en échec prévue et testée). À plier AVANT de juger ACHT1902 à l'écran.

## Tour 1 : réponse au verdict PROCHE (`verdicts-1/Planning.md`, 24/12/2026)

Trois commits d'écran : 006eb455 et 5a2f8898 (défauts et forme), puis 712f62d2. Entre-temps srv-syntheses a servi les conflits de personnes, la réponse du client, le dimanche et d'autres clés (f87462d5, plié) : le dernier commit retire mes lectures de contournement (`conflits-affectation`, `confirmations-date-pose`, second appel du dimanche) et lit ce contrat.

Contrôles sur 712f62d2 : `npx vitest run src/pages/installations` : 39 fichiers, 514 tests passés ; `src/features/installations` : 33 fichiers, 513 passés ; eslint sur ces deux dossiers : code 0 ; `node --test` (jetons-v2, structure, PlanificationGrilleContrat) : 16 passés, 0 échec ; `check_api_contract`, `check_api_shapes`, `check_ownership`, `check_stages`, `check_routes_appelees` : code 0. `check_tests_source_regex` : code 1, pour un seul fichier, `frontend/src/pages/installations/views/KanbanView.vx192.test.jsx` (lot chantiers, non corrigé ici). Sur 006eb455, dix tests de G2, G3, G4, G5, G7 et de la forme ont été lancés contre l'ancien écran : dix rouges. Les tests ajoutés ensuite n'ont pas été lancés contre l'ancien écran.

Rien n'a été vu dans un navigateur (le brief borne les contrôles permis). Les hauteurs, positions et teintes viennent de la feuille de style : à mesurer sur la pile.

| n° | Ce qui change | Test |
|---|---|---|
| G1 | C'était le SERVEUR : `chantiers/planning-semaine/` partait de la portée chantier (`technicien_responsable`, `created_by`) et perdait les poses d'un simple technicien. Corrigé par srv-syntheses. À l'écran : une ligne en `lecture_partielle` dit « Non visible » (cases) et « non visible » (charge), jamais « Libre » ni « 0 jour » | oui |
| G2 | Une personne sur deux chantiers le même jour (`conflits[].genre: personne`) : ses deux cases, la vue Mois, la charge (« Jeudi en double ») et la carte de conflit, qui la nomme. Les conflits suivants s'ajoutent en « Aussi : … » | oui |
| G3 | Pointillé sur tous les jours de la pose, en Semaine et en Mois ; la Carte l'écrit dans l'étiquette. Source unique : `cartes[].confirmation_client` | oui |
| G4 | Le technicien promis est présélectionné par `remede.technicien_id`, à défaut par son nom complet. S'il est absent de la liste, l'écran demande un choix : « Garder le technicien actuel » n'est plus envoyé en silence | oui |
| G5 | Dimanche travaillé : septième colonne, en Semaine et en Mois ; six colonnes sinon | oui |
| G6 | Plan, liste des points et note se suivent sans se couvrir. Le bouton Carte reste une semaine sans position, et la vue le dit | oui |
| G7 | Calendrier techniciens : le client d'abord, la référence sur sa propre ligne | oui |
| G8 | « Glissez une carte… » seulement si une carte se glisse. Remplace « toujours dite » de l'écart 5 du lot 2 | oui |
| G9 | Retirer le congé d'une personne la nomme, sans dire que l'équipe redevient disponible | oui |
| G10 | Jours non contigus écrits un à un : « jeu. 24, sam. 26 » | oui |
| G11 | EN PARTIE : le poste suit le nom dans la liste. Les comptes de bureau y restent, voir plus bas | oui |
| Forme 1 | Chaque équipe a sa propre bande, haute comme son contenu ; au-delà de trois équipes, pastille à côté du nom | règles de la feuille |
| Forme 2 | Une pose de plusieurs jours est UNE carte étirée (« jours 1 à 4 sur 4 ») ; les indisponibilités aussi | oui |
| Forme 3, 4 | Barre sur une ligne ; bouton « Indisponibilité » (« Équipe indisponible » reste dans son nom accessible) ; pastille du sélecteur dessinée à 36 px dans une cible de 44 | en partie |
| Forme 5 | Réserve vide de l'en-tête retirée sur cet écran, « Autres vues » à 168 px : recherche attendue vers x = 699 | non |
| Forme 6, 7 | Légende au bas du panneau, plus collée ; la coque suit la hauteur de la page, donc le fond et le rail aussi | légende seule |
| Forme 8 | Cartes au bleuté de la maquette, par mélange de jetons ; bouton du conflit fixé à 52 px. La feuille demandait DÉJÀ 52 et je n'ai pas trouvé ce qui donnait 44 : à remesurer | hauteur seule |
| Écart 10 | « Proposé ici : <client> » sur la ligne et le jour du remède | oui |
| Écart 11 | Panneaux sur la carte étirée, « 2 manquent », « En retard de 2 jours », raison d'une absence sous le nom de l'équipe (« … jusqu'au ven. 25 ») | oui |
| 390 px | La barre passe à la ligne, seule la grille défile de côté | non |

### Reste côté serveur

- Ciel et température par jour (« Soleil · 19° ») : non servis. Le bandeau météo n'apparaît que si le cache de prévision est rempli.
- `a_placer` n'a pas `nb_panneaux` : la maquette écrit « 10 panneaux · 5,8 kWc », l'écran dit la puissance seule.
- `confirmation_client` est nul pour un lecteur « état seulement » (Commercial) comme pour une pose sans question. Il voit donc une carte pleine, que la légende dit « confirmé ». Il faudrait distinguer « non communiqué » de « rien à confirmer ».
- G11 : `crm/assignable-users/?permission=intervention_gerer` rend aussi Directeur et Responsable, qui ont ce droit. Les retirer est une décision de métier (un responsable peut poser). Les prénoms seuls viennent de comptes sans nom de famille.
- `getConfirmationsDatePose` (`installationsApi.js`) n'a plus d'appelant à l'écran ; laissé, la route existe.

### Pour le lot transverse

Deux corrections sont faites dans `66-planning.css`, pour cet écran seulement, alors que la cause est dans la coque : `.ch-entete__reserve` (189 px gardés pour un bouton absent) et `#root` borné à la fenêtre, qui arrête le fond et le rail à 900 px. Les autres écrans du module qui dépassent la fenêtre peuvent avoir le même défaut.

### Lignes du rapport devenues fausses

- srv-terrain est plié ; les rouges listés plus haut (`AujourdhuiChantiers`, `--ch-reception-part`, route `date-de-pose`) sont verts.
- QJR239 (b4f7d627) : les tests du Planning lisent les styles calculés de l'écran rendu.
- ACHT1902 se lit sur `planning-semaine`, plus sur `confirmations-date-pose`. Écart 3 : la légende n'est plus collée. Écart 5 : la phrase « Glissez… » n'est plus toujours dite. « Proposé ici », « 2 manquent », le retard et les panneaux ne sont plus « non servis ».

### À juger à l'écran

Les six équipes dans 900 px de haut, la carte étirée à côté d'une carte empilée, le glisser-déposer réel au-dessus d'une carte, le fond et le rail en bas de page, la vue Carte, le sélecteur à 390 px, une semaine à sept colonnes.

## Tour 2 : réponse au second verdict PROCHE (24/12/2026)

Commit d'écran : 8d3eee89, sur l'intégration 40f0268c. `verdicts-2/Planning.md` n'était pas encore poussé : j'ai travaillé sur le résumé reçu en message, sans les captures.

Contrôles sur 8d3eee89 : `npx vitest run src/pages/installations` : 40 fichiers, 529 tests passés ; `src/features/installations` : 33 fichiers, 525 passés ; eslint : code 0 ; les six gardes `check_tests_source_regex`, `check_api_contract`, `check_api_shapes`, `check_ownership`, `check_stages`, `check_routes_appelees` : code 0. `node --test` (jetons-v2, structure, PlanificationGrilleContrat) : 15 passés, **1 échec qui n'est pas de ce lot** : `jetons-v2.test.mjs` refuse `--ch-fond` déclaré sous `body:has(.chantiers-v2.ch-coque)` dans `60-jetons-v2.css` (caca9d10, lot transverse). À régler côté transverse avant la CI.

Les tests du tour 2 ont été lancés contre l'ancien écran : 15 rouges sur 70, dont tous les tests nommés « tour 2 ». Trois vérifications ajoutées après (date sous le nom au calendrier, phrase de l'acompte dans les deux cas) n'ont pas été lancées contre l'ancien écran. Rien n'a été vu dans un navigateur : les pixels sont à mesurer sur la pile.

| n° | Ce qui change |
|---|---|
| 1 | Seules les équipes sont comptées ; une personne seule et « Sans équipe » ne le sont plus |
| 2 | Pastille de 34 px au-dessus du nom de 14 px, quel que soit le nombre de lignes. Annule la forme 1 du tour 1 |
| 3 | Le panneau fait la fenêtre ; la grille défile dedans, têtes de jour collées, légende toujours en vue. Remplace « rien ne défile à l'intérieur » (écart 3) |
| 4 | Les cartes d'un jour s'empilent dans leur jour : la hauteur d'un autre jour ne les pousse plus. Le cadre serre ces cartes et l'alerte ; sur une carte étirée, il passe devant elle |
| 5 | Titre météo sur une ligne ; carte étirée « Client — Ville » ; absence d'une personne hachurée comme celle d'une équipe |
| 6 | « Proposé ici » : causes trouvées à la LECTURE du code, pas sur la pile. Une personne proposée sans équipe ni carte de la semaine n'a pas de ligne servie : l'écran lui en ajoute une. Un créneau proposé hors de la semaine affichée n'a pas de colonne : il s'écrit sous le nom de la ligne. La colonne de droite descend jusqu'au bas du panneau. Panneaux dans « À placer » : lus dès que le serveur les sert, il ne les sert pas |
| 7 | La ligne d'une personne reprend les absences servies qui la nomment : case, raison sous le nom, charge |
| 8 | Calendrier techniciens : la date passe sous le nom, qui tient sur deux lignes. Techniciens : le terrain d'abord, « Autres comptes autorisés » ensuite (tri sur le poste, personne n'est retiré). Après une pose replanifiée par « Régler le conflit », une ligne propose « Remettre au lun. 21 », jour et technicien d'avant présélectionnés, rien d'écrit avant la confirmation |
| 9 | « Prévision possible pour 1 chantier sur N (les autres n'ont pas de position) : aucun risque annoncé là où elle est connue » |

Trouvé en plus : le dialogue disait « l'acompte encaissé est exigé » aussi pour replanifier. C'est faux : `_garde_acompte` ne refuse que la PREMIÈRE date d'une pose. La phrase ne reste que pour une première planification.

### Côté serveur, non corrigé ici

- **G1, majeur** : `planification_pose.planifier_pose` ne lit aucune indisponibilité. Une pose est donc acceptée sur une équipe absente, sans refus ni avertissement.
- **Acompte** : déplacer une pose déjà datée avec 0 DH encaissé est voulu par le code (« datée POUR LA PREMIÈRE FOIS »). À confirmer comme règle de métier.
- `indisponibilites[].personnes` ne sert que des noms : deux homonymes seraient absents ensemble. Il faudrait les identifiants. Une personne sans équipe et absente n'est servie nulle part.
- `meteo` ne sert pas le nombre de prévisions connues (`connues` est calculé puis jeté) : l'écran compte les positions, qui en sont le maximum.
- `a_placer[].nb_panneaux` manque.
- Retirer une pose tout juste placée, donc la rendre à « À placer », n'a pas de route : `planifier-pose` exige une date. L'écran propose « Changer la date ». Un jour déjà passé ne peut pas être remis non plus : le serveur le refuse, l'écran le dit.

## Tour 3 : réponse au troisième verdict PROCHE (24/12/2026)

Écrit sur l'intégration efd8759f, contre `verdicts-3/Planning.md` complet. **Rien n'a été vu dans un navigateur** : les pixels et le glisser réel sont à juger sur la pile.

Contrôles : `npx vitest run src/pages/installations` : 40 fichiers, 569 tests passés ; `src/features/installations` : 651 passés, **1 rouge qui n'est pas de ce lot** : `AujourdhuiChantiers.test.jsx`, « conflit déjà dit par la ligne du matériel ». Il est rouge aussi sur efd8759f sans ce travail (à régler par le lot Aujourd'hui). eslint : code 0. `node --test` (jetons-v2, structure, PlanificationGrilleContrat) : 16 passés, 0 échec. Les six gardes `check_tests_source_regex`, `check_api_contract`, `check_api_shapes`, `check_ownership`, `check_stages`, `check_routes_appelees` : code 0. Tests lancés contre l'écran jugé (8a8f175c) : 19 rouges sur 101 ; « sans le droit de planifier : ni bouton ni glisser » y est vert, c'est une garde de non-régression.

### Forme

| n° | Ce qui change |
|---|---|
| E1 | Le cadre rouge passe DERRIÈRE la carte étalée : il ne coupe plus de texte. Annule le choix du tour 2 (4) |
| E2, E4 | « À placer » : détail en 13 px, écarts et interligne de la maquette, sous-titre en Hanken Grotesk ; surtitre du conflit éclairci vers #f0d48a |
| E3 | Panneaux d'« À placer » : lus sur la fiche de chaque chantier (`entete.resume_materiel`), un à la fois, tant que `a_placer[].nb_panneaux` n'est pas servi. Une lecture en échec ne dit rien |
| E5 | « Proposé ici » a sa case pointillée, avec « Valider ». Une proposition qui tombe une autre semaine s'écrit en bouton pointillé sous le nom de la ligne ; il ouvre cette semaine, où la case est dessinée. L'écran garde pour cela les propositions des semaines quittées, jusqu'à la prochaine écriture |
| E6 | Une absence se dit une fois (« véhicule au garage jusqu'au mer. 30 »). Courte, elle prend la place de la plage comme dans la maquette ; longue, elle va sous la barre. Le nom de l'équipe ne se casse plus |
| E7 | Le congé d'un poseur sur deux se lit dans la charge (« Hamza Ouazzani : congé … »). La barre n'est pas hachurée : l'équipe peut encore travailler |
| E8 | Vue Mois : absences hachurées et nommées, et propositions pointillées |
| Tour 2, n° 6 | « jours 1 à 2 sur 2 » devient « jours 1 à 2 » quand la pose entière est visible |
| Tour 2, G5 | Calendrier techniciens : colonnes de 144 px au lieu de 160, et toute la plage demandée jusqu'à 14 jours, la limite étant dite |

### Gestes

| n° | Ce qui change |
|---|---|
| G1, G2 | Tout refus du serveur est montré avec sa raison, jamais « Pose planifiée ». En plus, le dialogue prévient avant d'écrire si l'équipe ou la personne est absente le jour choisi ; il n'empêche rien, le serveur décide |
| G3 | Après la date, l'écran écrit l'équipe annoncée sur l'intervention (`equipe_ref`), comme Matériel. Si cette seconde écriture est refusée, il dit « La date … est enregistrée, mais pas l'équipe » et la raison. « Remettre » rend l'ancienne équipe |
| G4 | Un créneau n'est proposé qu'une fois. Le second conflit dit que le sien sera cherché après le premier |
| G5 | Saisir une absence sur un jour pris prévient avant l'enregistrement et le redit après, avec les chantiers et les jours. Lu par l'écran sur `planning-semaine` (huit semaines au plus, limite dite) : le serveur ne renvoie pas encore sa liste |
| G6 | Une pose d'un jour a « Changer la date » et se glisse. Sur une autre ligne, l'équipe de cette ligne est annoncée et son chef présélectionné |
| G7 | La recherche fait défiler jusqu'à la première carte trouvée |
| G8 | La ligne d'une personne dit « Avec Équipe Hamza » les jours où son équipe pose, au lieu de « Libre » |
| G9 | La fenêtre « Retirer l'indisponibilité » retrouve sa marge haute |
| G10 | Techniciens : le terrain seul (poste, ou membre d'une équipe) ; les comptes du bureau sont derrière « Voir aussi N comptes du bureau ». Chaque nom dit son équipe et « absent ce jour-là » |
| G11 | Un compte qui ne voit pas tout lit « Aucun chantier sans date parmi ceux que vous suivez » |

Les fonctions pures de l'écran sont sorties dans `PlanningSemaine.helpers.js`, pour garder la page sous 2 000 lignes.

### Reste à faire, hors de cet écran

- **Serveur, G1 (majeur)** : `planifier-pose` accepte toujours une équipe absente, car il ne regarde pas l'équipe du technicien choisi. L'écran écrit la date PUIS l'équipe : tant que le serveur ne refuse pas dès la date, un refus arrive après que la date a changé. L'écran le dit, mais la date est écrite.
- **Serveur, G2 (majeur)** : un remède vers une autre équipe est refusé au nom de l'équipe quittée. Le mieux serait que `planifier-pose` accepte l'équipe avec la date.
- Serveur : `a_placer[].nb_panneaux` ; la liste des poses touchées dans la réponse de saisie d'une absence ; des remèdes distincts pour deux conflits ; la raison du remède (E15) ; `meteo` nulle quand le seul chantier situé quitte la semaine (E14).
- Une pose de plusieurs jours ne se redate pas depuis la grille : `planifier-pose` ne déplace que son premier jour ouvert. Il faut une route qui déplace toute la pose.
- G9 : « Passer outre » et « Prévenir … » sont des fenêtres communes à l'ERP, à corriger chez leur propriétaire.
- E9 à E13 : données du semis. La grille à six lignes défile toujours à l'intérieur.

### Suite du tour 3 : l'entrée « conflit » de la légende (ACHT1527)

Le serveur des synthèses ajoute à la légende servie la clé `conflit` (« Cadre rouge et ⚠ : équipe ou personne prise deux fois le même jour »). **Le défaut était dans l'écran, pas dans le test** : la phrase s'affichait, mais aucune forme n'était dessinée pour cette clé. L'écran dessine maintenant le cadre rouge et le signe ⚠ à partir de la clé servie. Le test ACHT1527 existant n'a pas changé ; un test est ajouté pour cette entrée.

Rejoué avec l'exemple de contrat de `lane/l5ch3-srv-syntheses` (91fe6f1b), car la tête d'intégration poussée (28abd382) ne le porte pas encore : ancien écran 2 rouges, dont l'erreur signalée ; écran corrigé 87 tests sur 87. L'exemple de contrat n'est pas modifié par cette branche.

Contrôles : `src/pages/installations` 587 tests passés ; eslint, `check_api_contract`, `check_api_shapes`, `check_ownership` : code 0. Quatre tests de `MaterielChantiers.test.jsx` sont rouges, ainsi que la garde `check_tests_source_regex` (`frontend/src/styles/chantiers/fiche.test.mjs`, lot Fiche). Les mêmes rouges existent sur 28abd382 sans ce travail : à régler par les lots Matériel et Fiche.

## Tour 4 : réponse au quatrième verdict PROCHE (24/12/2026)

Écrit contre `verdicts-4/Planning.md`, tête d'intégration a3d1845ea3 fusionnée. **Rien n'a été vu dans un navigateur** : l'empilement du menu, les pixels et le glisser réel sont à juger sur la pile.

Contrôles sur l'arbre fusionné : `npx vitest run src/pages/installations` : 42 fichiers, 611 tests passés ; `src/features/installations` : 43 fichiers, 742 passés ; eslint : code 0 ; `node --test` (PlanificationGrilleContrat et `styles/chantiers`) : 18 passés, 0 échec ; `check_tests_source_regex`, `check_api_contract`, `check_api_shapes`, `check_ownership`, `check_stages`, `check_routes_appelees` : code 0. Les 12 tests du tour 4 sont rouges sur l'écran d'avant (ae2cef46ef), plus un test adapté. Un quatorzième y est rouge aussi (« message WhatsApp prêt ») : son texte n'a pas changé, il ne compte donc pas comme preuve ; cause probable, une réponse simulée laissée par un test précédent en échec.

### Gestes

| n° | Ce qui change |
|---|---|
| J1 | Le panneau du planning est collant, donc il forme son propre plan, peint après le rail : il couvrait le menu « Plus ». Le rail passe devant, sur le Planning seulement, par la règle déjà posée pour « Tous les chantiers ». Menu commun non touché |
| M1 | Une recherche sans résultat le dit (« Aucun résultat cette semaine pour « zzzz » »), puis cherche dans tous les chantiers : « Ferme Aït Lahcen : lundi 28 décembre, y aller ». Vaut aussi en vue Mois. Trois chantiers montrés, le reste est compté |
| M2 | La fenêtre prévient avant l'envoi : « Équipe Karim est déjà sur Hôtel Al Kasbah le lundi 28 décembre ». Elle regarde l'équipe, ses membres et leurs autres équipes. Elle n'empêche rien |
| M4 | Une pose sur une absence de sa ligne est un conflit : cadre rouge et ⚠, panneau « L'Équipe Hamza n'est pas disponible mardi 29 » avec « Régler le conflit », hachures rouges et phrase dans la charge, vue Mois. Calculé depuis les données servies, donc présent après rechargement et après un passe-outre |
| M5 | Une pose de plusieurs jours se glisse ou se redate EN ENTIER. La fenêtre écrit chaque jour d'arrivée avant l'envoi ; les dimanches sont sautés, sauf si la pose en comptait un ; les jours commencés ne bougent pas. Un jour refusé en route est nommé. Si les jours ne peuvent pas être lus, rien n'est écrit |
| M6 | Le panneau, la case « Proposé ici » et la fenêtre disent qu'un raccordement ou une mise en service est déjà fixé avant la fin de la pose |
| M3 | Laissé, comme demandé |

M5 vaut partout où cette fenêtre s'ouvre (Aujourd'hui, Matériel, fiche) : avant, elle ne déplaçait que le premier jour ouvert.

### Forme

| n° | Ce qui change |
|---|---|
| F1 | La proposition d'une autre semaine se range à côté de la pastille de l'équipe et n'agrandit plus la ligne. « Changer la date » tient sur une ligne ; sur une carte étirée, c'est un signe de calendrier dans la carte. La grille défile encore quand il y a beaucoup de lignes ; hauteur non mesurée |
| F2 | « Prévenir … » : marge rendue au titre donné par le Planning. « Passer outre » est commun : voir plus bas |
| F4 | « Changer la date » ne passe plus à la ligne |
| F5 | Légende prévue sur une ligne à 1440 px : l'entrée du conflit s'écrit « Conflit », sa phrase servie reste dans l'infobulle et pour les lecteurs d'écran |
| F6 | Le motif garde ses capitales : seule sa première lettre change |
| F7 | « ne bougent pas tout seuls » |

Les vues de la semaine sont sorties dans `PlanningSemaine.vues.jsx` et la recherche dans `PlanningRecherche.jsx` ; toutes les écritures restent dans la page.

### Ce que le serveur ne sert pas

- M2 et M6 : rien ne manque.
- M4 : `equipes[].jours[].cartes[].technicien_id` (la personne affectée à la pose). Sans lui, l'absence d'UNE personne sur une pose rangée à la ligne de son équipe ne peut pas être signalée ; l'absence de toute l'équipe et celle d'une personne sur sa propre ligne le sont.
- E15 : `conflits[].remede.raison`. Le calcul des créneaux connaît la charge et la distance de chaque proposition (`charge`, `distance_km`), mais `_remede` ne les transmet pas. L'écran dit toujours « premier créneau libre trouvé ».

### À régler ailleurs

- M5, serveur : `planifier-pose` ne déplace qu'un jour. L'écran déplace les autres un par un ; un refus au milieu laisse la pose à moitié déplacée (c'est dit). Une route qui déplace toute la pose d'un bloc l'éviterait.
- M6, serveur : le calcul du remède ne tient pas compte du raccordement déjà daté ; l'écran prévient, il ne choisit pas une autre date.
- Redater avec un technicien remplace le responsable du chantier (`_ecrire_chantier`), et aucun geste du Planning ne le rend (chantier 70 : Nadia Berrada remplacée par Hamza Chef). À décider : une nouvelle date doit-elle changer le responsable ?
- F2 et F3 : la fenêtre « Passer outre » (marge du titre, `frontend/src/lib/passeOutre.js`) et ses phrases qui se répètent (`garde_absence.py`) sont communes.
- Légende servie : « prise deux fois le même jour » ne parle pas encore d'une pose sur une absence.

## Rejeu des droits, P43-03 (24/12/2026)

Le détail `rejeu-p4-3/RAPPORT.md` n'était pas encore sur la branche d'intégration : corrigé d'après l'énoncé reçu et les gardes du serveur lues dans le code. **Rien n'a été vu dans un navigateur.**

| Constat | Correction |
|---|---|
| « Indisponibilité » offerte à l'Admin Ventes, puis 403 | Déclarer et retirer une absence demandent le drapeau servi ET un droit d'écriture des chantiers (`installation_gerer`, `intervention_gerer`, `technicien_assign` ou `installation_export`, ou le palier admin) : la règle de la route (`SaisieIndisponibilite` / `IsResponsableOrAdmin`) |
| Glisser une pose, « Changer la date », « Régler le conflit », « Valider », « Planifier » | Déjà gardés par `installation_gerer` et `intervention_gerer`, les droits de `planifier-pose`. Un test le fige pour l'Admin Ventes |
| « Générer les interventions standard » (Outils chantier) offert à l'Admin Ventes, au Commercial et au Technicien | N'est plus offert à ces trois rôles, que la route refuse |
| Choix du technicien offert sans `technicien_assign` | La fenêtre change la date seule |
| « error : [object Object] » | La fenêtre lisait la première clé de la réponse, l'enveloppe `error`. Toutes les écritures de la page passent maintenant par `refusServeur`, bâti sur l'aide commune `getApiError` : `detail`, puis le champ refusé, puis `error.message`. Ni objet ni code machine à l'écran |

Cinq tests nouveaux, rouges sur l'écran précédent (dont « error : [object Object] » reproduit) et verts ici.

À régler ailleurs :

- **Serveur** : `peut_saisir_indisponibilite` (`planning_semaine.py`) dit encore vrai à l'Admin Ventes, car il ne regarde que `is_responsable`, vrai dès qu'un rôle porte un droit d'écriture de n'importe quel module. L'écran compense ; le drapeau devrait suivre la garde de la route.
- **Calendrier techniciens** : le glisser y demande `technicien_assign`, la route demande aussi `intervention_gerer`. Sans effet pour l'Admin Ventes (vue non proposée) ; un rôle sur mesure portant l'un sans l'autre verrait un refus, dit en clair.

### Correctif CI (24/12/2026)

`check_liste_page1` était rouge à cause de `PlanningRecherche.jsx` : la recherche était filtrée par le serveur (`search`) mais ne lisait que la première page de réponses. Elle lit maintenant toutes les pages (`lireToutesLesPages`), avec un test dont le troisième résultat vient de la page 2.

## Tour 5 (24/12/2026)

Corrigé d'après `verdicts-5/Planning.md` et ses captures. **Rien n'a été vu dans un navigateur** : les mesures en pixels restent à faire par le relecteur.

| Point | Correction |
|---|---|
| PLA5-J1, Hôtel Al Kasbah ne se reporte pas | Le `jour_total` servi (4) est la durée PRÉVUE de la pose, pas un compte de journées (3) ; l'écran les comparait et refusait toujours. Une seule source maintenant : les interventions du chantier. Les journées commencées restent, les autres bougent, par « Changer la date » comme en glissant |
| Phrases de blocage | « Réessayez » n'est dit que d'une lecture ou d'un envoi en échec. Toutes les journées commencées : la fenêtre le dit, les nomme, et le bouton est inactif. Journées passées jamais marquées commencées : elles bougent aussi, et c'est écrit |
| PLA5-M1 | Les semaines déjà vues sont relues après chaque enregistrement ; « Proposé ici » reste, recalculé |
| M3, météo | Une case par jour (les jours de même état se rejoignent) : risque annoncé, « Position du chantier à renseigner » avec lien, « Prévision pas encore disponible », « Aucun risque annoncé ». La bande reste toujours. Le Technicien ne la voit pas : la météo ne lui est pas servie, par règle |
| E15 | Le remède dit pourquoi : ni chantier ni absence ce jour-là, parmi les moins chargés, matériel complet ou articles encore à commander. « Premier créneau libre » était inexact (le serveur classe par charge, puis distance) |
| F1, ACHT1404 | La colonne de droite fait la hauteur de la fenêtre : la charge garde sa place, « À placer » défile dans son cadre. Au plus trois conflits écrits, les autres comptés. Bandes de la grille, têtes de jour et marges resserrées |
| PLA5-F1, vue Mois | Les semaines étaient bornées à la hauteur de la fenêtre et coupaient les jours chargés (le 24, l'absence et la raison du conflit le 29). Chaque semaine prend la hauteur de son jour le plus chargé ; la vue défile dans son cadre si besoin |
| PLA5-F2 | Bord rouge d'un chantier en retard, en Semaine et en Mois |
| PLA5-F3 | Même jour, même personne, même équipe : rien n'est écrit ni annoncé. Exception : un chantier en retard, où confirmer la date efface la fin dépassée |
| « Remettre » et le responsable (section 7) | Une pose rendue ou redatée avec la MÊME personne n'envoie plus cette personne : le serveur en faisait aussi le responsable du chantier (Nadia Berrada remplacée par Hamza Chef) |
| Date passée (section 7) | La fenêtre le dit avant l'envoi |
| « Remettre » (Bennani) | Chaque journée retrouve la date retenue pour ELLE avant le déplacement ; l'ordre ne dépend plus des dates du moment |

Onze tests nouveaux, rouges sur l'écran jugé et verts ici ; trois tests d'avant suivent les nouvelles décisions (météo, hauteur de la colonne, phrase du remède).

### Ce que le serveur ne sert pas

- Météo : ni ciel ni température, et rien ne dit pour quel chantier et quel jour une prévision est connue (`meteo` est nul ou une liste de risques). « Aucun risque annoncé » veut dire : aucun risque servi ce jour-là.
- E15 : `conflits[].remede.raison`, `charge` et `distance_km` ; la raison est dite sans chiffre.

### À régler ailleurs

- **Fiche** : la position d'un chantier (`gps_lat`, `gps_lng`) n'a AUCUN champ sur la fiche du bureau ; elle n'est que copiée du prospect à la création. Le lien « à renseigner » mène donc à une fiche où rien ne permet de la renseigner. C'est à ajouter pour que la météo et la carte servent.
- **« Passer outre » (F2, F3)** : fenêtre commune, `frontend/src/providers/ConfirmProvider.jsx` (titre collé : la classe `safe-top` de `frontend/src/ui/AlertDialog.jsx` ramène la marge haute à zéro) et `frontend/src/lib/passeOutre.js` (phrases) ; les phrases du refus viennent de `garde_absence.py`. Dernière session à les avoir modifiés : « transverse ».
- **Responsable du chantier** : donner la pose à une AUTRE personne remplace toujours le responsable au serveur (`planification_pose._ecrire_chantier`), et rien au Planning ne le rend.
- « Remettre » rend les dates, pas la fin de pose dépassée qu'un report efface au serveur : après « Remettre », Al Kasbah n'est plus dit en retard.
- F1 : avec cinq lignes et sept jours, la grille peut encore défiler dans son cadre. Le relevé à 1440×900 dira combien de lignes restent cachées.
- `check_garde_contact` est rouge sur la tête d'intégration à cause de `backend/django_core/apps/installations/whatsapp_client.py:50` (lien WhatsApp sans garde de contact), hors de ce lot.

## Tour 6 (24/12/2026)

Corrigé d'après l'énoncé reçu, puis comparé au détail `verdicts-6/Planning.md` à son arrivée : mêmes points, rien à ajouter. **L'écran réel n'a pas été rejoué.** La mise en page a été mesurée dans Chromium à 1440×900 sur une page STATIQUE (le rendu du composant avec un jeu proche de la pile, les feuilles du dépôt, sans serveur ni coque du module).

| Point | Cause | Correction |
|---|---|---|
| PLA6-M2, cartes bloquées par le dossier 82-21 | **Règle servie** : `carte_chantier.verdict_du_dossier` (commit `bd2b5e7fde`, tour 5) tient « Non concerné », valeur par défaut du champ, pour « à renseigner ». `selectors_lot.POINTS_AVANT_DATE` contient `dossier_82_21`, donc `a_placer[].prete` passe à faux | Écran : le dossier n'empêche plus de placer (`planifier-pose` ne le refuse pas, seul l'acompte bloque). « Non concerné » ne dit rien ; un dossier à renseigner ou à déposer est un avertissement sur la carte, avec le lien vers la fiche. Les cartes qui se placent viennent en premier |
| PLA6-M1, météo | Écran | « Aucun risque annoncé » seulement si tous les chantiers du jour ont une position ; sinon « Météo inconnue pour N chantiers : position à renseigner » (« Inconnue pour N chantiers » dans la case d'un seul jour). Plus de lien : **aucun écran ne saisit cette position** |
| PLA6-M3, proposition contredite | **Serveur** : `planning_semaine._remede` ne regarde pas les interventions qui suivent la pose | Écran : la proposition lit les mêmes interventions et la même règle que la fenêtre. Elle dit « déplace aussi son raccordement du … », et la validation le déplace (case cochée, à décocher au besoin), au même écart après la pose. Un créneau où l'équipe est déjà prise n'est plus proposé, et le panneau dit pourquoi. « Remettre » rend aussi sa date au raccordement |
| F2, « Passer outre » collé au bord | Écran : la marge se règle dans la feuille de chaque écran, elle manquait dans celle du Planning. Mes rapports des tours 4 et 5 la donnaient à tort pour hors de ce lot | Marge de 20 px, mesurée |
| F1, une carte « À placer » visible sur cinq | Écran | Trois entières et le haut d'une quatrième dans le jeu mesuré ; la page tient en 900 px et toute la charge est visible |
| P45-07 | Écran | Un compte en lecture seule lit qui fixe les dates et qui règle le conflit |
| PLA6-F1, grille périmée | Écran : fermée pendant l'écriture ou avant le message au client, la fenêtre ne relisait rien | La grille est relue dès que la pose est écrite ; la fenêtre ne se ferme pas pendant l'écriture |
| PLA6-F2, enregistrement muet | Écran | « Enregistrement en cours… » aussitôt, puis « Pose enregistrée. Le message au client se prépare… » ; de même pour une absence saisie ou retirée |
| PLA6-F3, 18 « Non visible » | Écran | Un compte sans équipe lit une phrase ; une ligne qu'un compte ne voit pas le dit une fois |
| PLA6-F4, météo collée | Écran | Marge de 7 px en haut et en bas |

**Correction de mon rapport du tour 5** : la vue Mois n'était pas réparée. La mesure montre qu'avec `grid-auto-rows: auto` les textes débordaient encore. La règle est maintenant `minmax(max-content, 1fr)` ; mesurée, plus aucun texte coupé dans le jeu d'essai.

Onze cas de test nouveaux, rouges sur la tête jugée (`3d3e6c5a89`) et verts ici ; sept tests d'avant suivent les nouvelles phrases et la nouvelle hauteur des semaines du mois.

### À envoyer au serveur

- `selectors_lot.POINTS_AVANT_DATE` : retirer `dossier_82_21` si la décision est confirmée ; `a_placer[].prete`, `manques` et le compteur « prêts à dater » de la synthèse suivront. Tant que ce n'est pas fait, Aujourd'hui et Matériel peuvent compter autrement que le Planning.
- `planning_semaine._remede` : écarter une date qui tombe après un raccordement ou une mise en service déjà datés, ou servir `remede.deplace_aussi`.
- F3, texte de « Passer outre » : la phrase « Choisissez une autre date ou une autre équipe. » (`garde_absence.raison_pose_equipe_absente`, servie en `date_prevue` et reprise par la fenêtre) contredit l'effet annoncé juste après (`EFFET`, clé `passe_outre_effet`). Pour un Directeur, la servir sans ce conseil.

### À envoyer à la session de la fiche

- Un champ pour la position du chantier (`gps_lat`, `gps_lng`) : il n'existe sur aucun écran, la valeur n'est que copiée du prospect à la création.
- Une adresse qui ouvre la fiche directement sur « Dossier réglementaire » : le champ existe, dans « Tout le détail », mais aucun lien ne peut y mener. L'avertissement mène à la fiche, où le bouton « Ouvrir le dossier réseau » (T6-2) mène au champ quand c'est la prochaine action ; sinon l'infobulle dit où chercher.

### Reste

- Semaine du 21 avec cinq lignes : la grille défile encore dans son cadre (764 px de contenu pour 690 visibles dans le jeu mesuré) ; la cinquième ligne n'est vue qu'en partie.
- Les corrections touchent les mêmes fichiers et se croisent : un seul commit de code, pas un par point.

### Découpage de `PlanificationPage.test.jsx` (garde FICHIER_MUR)

128 tests avant, 128 après, mêmes titres, aucun affaibli. Le fichier revient à 332 lignes (351 sur `main`). Les tests de la campagne sont rangés par sujet, dans `frontend/src/pages/installations/` ; le montage commun est dans `frontend/src/test/planificationSemaineHarness.jsx`.

`check_test_placement.py` demande que la tâche cochée cite chaque fichier neuf, avec « Nouveau fichier car : ». À écrire dans le plan par l'orchestrateur :

- `frontend/src/pages/installations/PlanificationPage.grille.test.jsx`
- `frontend/src/pages/installations/PlanificationPage.aPlacer.test.jsx`
- `frontend/src/pages/installations/PlanificationPage.conflits.test.jsx`
- `frontend/src/pages/installations/PlanificationPage.meteo.test.jsx`
- `frontend/src/pages/installations/PlanificationPage.report.test.jsx`
- `frontend/src/pages/installations/PlanificationPage.absences.test.jsx`
- `frontend/src/pages/installations/PlanificationPage.droits.test.jsx`

## Tour 7 (24/12/2026)

Corrigé d'après l'énoncé reçu  puis relu contre `verdicts-7/Planning.md` à son arrivée. **L'écran réel n'a pas été rejoué** : la mise en page est mesurée à 1440×900 sur la même page statique qu'au tour 6, le reste par des tests de composant avec des réponses simulées.

| Point | Cause | Correction |
|---|---|---|
| PLA6-M1b, « position à renseigner » sans endroit où la saisir | Le champ n'existe sur aucun écran des chantiers | La bande ne réclame plus rien : « Météo inconnue pour 4 chantiers : position du site inconnue ». Le verdict acceptait « ou ne plus la demander ». Le lien direct reste impossible tant que la fiche n'a pas le champ |
| P45-02, bandeau « Accès réservé » de l'Admin Ventes | Écran, **régression de mon tour 6** : `GET /installations/interventions/?installation=<id>` était lu pour juger chaque proposition, quel que soit le compte | La route n'est plus appelée par un compte sans aucun code des chantiers. Le droit n'a pas besoin de s'ouvrir côté serveur |
| PLA7-F1, retirer une pose | Le geste n'existait pas | Glisser la carte sur « À placer », ou « Retirer du planning » dans le bandeau juste après une première pose, ou « Changer la date » puis « Retirer du planning ». Après confirmation, la date s'efface sur les jours de pose et sur le chantier ; rien n'est supprimé, et le bandeau propose « Remettre au … ». Le raccordement garde sa date, et c'est dit. Une pose commencée ne se retire pas. Replacée, une pose de plusieurs jours reprend tous ses jours |
| PLA7-F2, « Prête » alors que la fiche réclame le dossier | Écran : « Non concerné » faisait taire l'avertissement (choix du tour 6) | Même phrase que la fiche : « Renseigner le dossier réseau » ou « Faire avancer le dossier réseau : à déposer ». La carte reste plaçable |
| PLA7-F3, congé nommé d'une autre équipe | **Serveur** : la réponse porte le nom et le motif | Écran seulement : rien des lignes « Non visible », et « Absent » sans motif pour sa propre équipe (semaine, mois, charge, conflits). **Les données partent encore au navigateur** |
| Semaine du 21 sous le pli | « Changer la date » prenait une ligne sous chaque carte | Un signe dans le coin de la carte (cible de 44 px, même nom pour les lecteurs d'écran). Cinq lignes : 764 → 690 px pour 690 visibles, la page tient toujours en 900 px |
| Grille à l'ancienne date après Échap | La grille attendait la relecture du serveur | La carte change de case dès l'écriture, « Mise à jour de la semaine… » s'affiche, puis la relecture fait foi. La charge, elle, attend la relecture |
| L'avis couvre la charge | Avis du coin de l'écran en double du bandeau | Sur le Planning, le bandeau au-dessus de la grille le dit seul |

Onze tests rouges sur la tête jugée (`ff56ad77f1`), verts ici. Trois tests de `report` attendent maintenant le bandeau au lieu de l'avis. `PlanificationGrilleContrat.test.mjs` tient la liste des écritures permises à la page : `retirerDatePose` y est ajouté avec sa raison (PATCH du chantier déjà existant).

### Non corrigé ici : le fichier appartient à un autre lot

- **Position d'un chantier** : le champ N'EXISTE PAS sur la fiche du chantier, ni sur aucun autre écran des chantiers (`Installation.gps_lat` / `gps_lng` ne sont que lus). Session de la fiche : ajouter le champ et une adresse qui l'ouvre ; le Planning fera ensuite le lien.
- **Champ « Non concerné » trompeur** : `frontend/src/pages/installations/InstallationDetail.jsx:308` prend `non_concerne` par défaut, alors que le serveur (`carte_chantier.verdict_du_dossier`) le lit comme « à renseigner ». Afficher « À renseigner » tant que rien n'est choisi.
- **Texte de « Passer outre »** : `garde_absence.raison_pose_equipe_absente` (clé `date_prevue`) conseille « Choisissez une autre date ou une autre équipe. » à celui qui passe outre, et `garde_absence.EFFET` (clé `passe_outre_effet`) dit « l'absence de l'équipe » même pour une seule personne.
- **PLA7-F3, côté serveur** : `planning_semaine.lire_indisponibilites`. Pour un compte borné, ne pas servir les absences des équipes en `lecture_partielle`, et vider `motif`, `type`, `type_libelle`, `libelle` pour la sienne ; de même `charge[].raisons_indisponibles` et `jours_indisponibles`.

### Gardes

`check_openapi_schema` ne se joue pas ici (Django absent) ; `check_cve_severite`, `check_lighthouse` et `check_mutation_score` attendent un fichier de résultats.

Après fusion de l'intégration (`9b4d877c92`) : 708 tests vitest de `src/pages/installations` et 4759 tests `node --test` passent. Vitest complet, joué juste avant cette fusion : 16 013 passent.

Le test P45-02 rouge après le pli : le correctif AU5-1 d'une autre session avait limité la même lecture aux comptes qui planifient, et mon test vérifiait d'abord qu'un technicien la fait. Gardé : un compte qui porte un code des chantiers lit les interventions (sans quoi le technicien et le téléphone montrent des propositions que la fenêtre refuserait) ; l'Admin Ventes ne les demande pas, et l'appel reste sans bandeau.

`check_test_placement` attend toujours les lignes « Nouveau fichier car : » listées plus haut.

## Après le tour 7 : « une seule source » pour le dossier réseau (24/12/2026)

**Le Planning affirmait un faux.** Pour une pose servie `prete: true` avec `avertissement_dossier: "Dossier réseau non approuvé"`, la carte disait « matériel, acompte et dossier 82-21 en règle ». Aucun code de l'écran ne lisait cette clé, et les tests fabriquaient une ancienne forme (`dossier_82_21` dans `manques`) que le serveur n'émet plus. La correction PLA7-F2 du tour 7 portait sur cette ancienne forme : elle n'avait aucun effet avec le serveur actuel.

Corrigé : l'avertissement s'affiche tel que servi, sur une carte prête comme sur une carte qui attend, et la carte prête dit alors « Prête : matériel et acompte en règle ». « Dossier 82-21 en règle » ne s'écrit plus jamais : `avertissement_dossier: null` veut aussi dire « non concerné ». « Prête » vient de `prete` seul. La lecture de la fiche pour le dossier est retirée. Tests refaits sur l'échantillon du contrat : quatre rouges sur l'ancien code, verts ici.

**Reste chez Matériel** : `sansBlocageDuDossier`, la lecture des fiches de `usePlanning` et les tests T7-2 de `MaterielChantiers` portent sur la même ancienne forme, donc du code mort avec le serveur actuel (`materiel_chantiers._avertissement_dossier` sert `avertissement`). `posable` et `direDossier` ne restent dans `PlanningSemaine.helpers.js` que pour lui : à retirer ensemble.

Test P45-02 : son témoin est désormais un compte qui planifie, il tient donc que la lecture soit réservée ou non à ces comptes. L'Admin Ventes ne demande toujours pas la route et ne voit pas « Accès réservé ».

## Tour 8 (24/12/2026)

`verdicts-8/Planning.md` n'est pas sur la branche d'intégration : corrigé d'après le message reçu. **L'écran réel n'a pas été rejoué.**

| Point | Correction |
|---|---|
| PLA7-F2, « dossier 82-21 en règle » à tort | L'avertissement est affiché tel que servi ; la carte ne dit jamais « en règle », et rien si le serveur ne sert rien |
| PLA6-M1b, position sans endroit où la saisir | La case météo est un bouton qui ouvre la saisie AU PLANNING : lien Google Maps ou coordonnées, par chantier. Un lien vers la fiche n'aurait mené à rien : elle n'a pas ce champ. Sans le droit de planifier, le manque est dit sans être réclamé |
| F1, « À placer » sous le pli | Mesuré sur la page statique à 1440×900, semaine du 21, cinq chantiers : trois cartes entières au lieu de deux, et « 5 chantiers » en tête. **Partiel** : les autres se voient en défilant |
| PLA8-F1, recherche « kasbah marrakech » | Chaque mot est cherché séparément dans le nom, la ville, la référence et l'équipe, sans accent ni casse |
| PLA8-F2, retrait proposé sur une pose commencée | Plus proposé : la fenêtre dit « Cette pose a déjà commencé : elle ne se retire plus du planning. » |
| PLA8-F3, poignée en lecture seule | Retirée sans le droit de placer |
| « Valider » sans présélection | Défaut réel, pas seulement la charge de la pile : pendant la lecture des comptes, la fenêtre montrait « Garder le technicien actuel » et se laissait envoyer ainsi. La personne proposée est nommée, et rien ne s'envoie avant la fin de la lecture |

La saisie de la position passe par deux routes existantes : `POST /crm/leads/resoudre-gps/` (lit un lien, n'écrit rien, exige `crm_modifier`) et le PATCH du chantier (`gps_lat`, `gps_lng`). Des coordonnées collées se lisent sans la première. Un texte qui ne donne que la ville est refusé. **À vérifier sur la pile** : un PATCH réel, puis la météo du jour après relecture.

Reste hors de ce lot : texte contradictoire de « Passer outre » (F3 ; `garde_absence.raison_pose_equipe_absente` et `EFFET`, serveur) ; champ « Régime : Non concerné » (PLA6-M2, `InstallationDetail.jsx`) ; ciel et température (attend Reda).

## Tour 9 (24/12/2026)

Verdict rendu sur `a564847dcd`, avant ma poussée du tour 8 : F1 (partiel), PLA7-F2 « non concerné », PLA8-F1, F2, F3 et la saisie depuis la météo y étaient déjà corrigés.

**D'où vient la position** : `carte_chantier.position_du_site` lit `Installation.gps_lat` / `gps_lng`, pour la météo comme pour la carte. Le GPS de la fiche du lead y est copié UNE fois, à la création du chantier (`services.py`, `_create`) : le corriger ensuite sur le lead ne change rien au chantier. Un lien vers le lead aurait donc trompé, et aucun n'est posé.

- **Vue Carte vide** : « Renseigner la position de ces N chantiers » ouvre la même saisie que la case météo. Sans le droit de planifier : « Position à renseigner par le bureau. », ici et dans la bande météo.
- **PLA9-F1, « Calendrier »** : `frontend/src/pages/CalendarPage.jsx` a été repris par la session transverse (99e7e9a1c4) ; non touché. Cause lue : le `catch` de `onDrop` jette l'erreur et écrit « Replanification impossible. » sans la raison du serveur.
- **PLA9-F2, titre de « Passer outre »** : ouverte depuis le Planning, la fenêtre a sa marge (20 px, `66-planning.css`, tenue par un test). Le défaut reste sur les pages sans règle propre, dont « Calendrier » : `.safe-top` de `deploy/02-coquille.css` remet la marge haute à 0. Une correction dans `ui/AlertDialog.jsx` ou cette feuille commune vaudrait pour tous.
- **PLA6-M2, ligne du dossier non cliquable** : au Planning, l'avertissement est un lien vers la fiche. Si la ligne visée est celle de la fiche, elle est à sa session.
- **F3** : textes du serveur (`garde_absence`), inchangé.
