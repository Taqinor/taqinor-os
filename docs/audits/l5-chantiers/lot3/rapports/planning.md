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
