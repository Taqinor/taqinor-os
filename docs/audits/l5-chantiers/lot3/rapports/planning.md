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

Contrats lus : `origin/lane/l5ch3-srv-syntheses` 5a4f14dc (`chantiers_planning_semaine.json`) et `origin/lane/l5ch3-srv-terrain` 99f54bc4 (`chantier_confirmation_date_pose.json`). L'exemple partagé de la branche d'intégration est encore celui d'avant : les clés du lot 3 sont recopiées dans le test (fabrique `lot3()`), à remplacer par `reponseContrat` après le pli.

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
