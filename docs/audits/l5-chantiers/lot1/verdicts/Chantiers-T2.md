ecran: Chantiers
maquette: docs/audits/l5-chantiers/maquettes/Chantiers.dc.html
taille: 1440 x 900
profil: directeur
sha: 6161091d8d (integ-l5ch)
verdict: PROCHE

Instrument : vite :5271, réponses SIMULÉES (contract_samples), AUCUN vrai serveur. Relecteur neuf T2.
Captures/mesures : scratchpad/t2-5271/ (Chantiers-*.png de l'outil, c-*.png, d-*.png, c.json, d.json).

## Contre-vérification des écarts FORME du T1
| T1 | écart | T2 |
|---|---|---|
| 1 | rendu dans le shell ERP | ok : plein écran, rail propre (64 px), Chantiers actif |
| 2 | en-tête sans recherche/Ctrl K, « Tout est à jour », « Nouveau chantier » | partiel : recherche présente et filtre (Bennani → 1 carte) ; Ctrl K ouvre la palette globale mais rien ne l'indique ; « Tout est à jour · 08:41 » et « Nouveau chantier » absents |
| 3 | vues Par étape/Liste/Kanban/Calendrier, « Liste » ouvre un autre écran | partiel : sélecteur remonté sur la ligne du titre, 38 px comme la maquette ; mais toujours 4 vues au lieu de Par étape/Liste/Carte, et Liste, Kanban, Calendrier ouvrent tous l'ANCIEN écran (titre 40 px « Chantiers 12 », « 3 pose(s) à venir (≤ 7 j) », listes déroulantes, onglets 24 px, puces 22 px ; Kanban = 2e tableau par colonnes avec listes déroulantes sous chaque carte, colonne Installé coupée) (d-03-*.png) |
| 4 | colonne Clôturé dépliée coupée, titre recouvert, aucune carte | partiel : titre lisible, plus de débordement ; mais « Clôturé 23 » s'ouvre VIDE, sans aucun message (d-04-cloture.png) ; données servies ou non : à vérifier |
| 5 | « directeur » visible dans le menu | ok : aucun identifiant à l'écran |
| 6 | pas de badge « 2 » sur Matériel ; point « Prêts à poser » noir | non-fait : rail « Matériel » sans badge ; point rgb(12,19,53) |

## Nouveaux écarts
| n° | où | maquette dit | réel montre | cause | grav. |
|---|---|---|---|---|---|
| N1 | filtres En retard / Matériel manquant / Prêts à poser | compteurs qui suivent | titre « 12 chantiers en cours » et en-têtes « Signé 2 », « Installé 2 »… inchangés au-dessus de colonnes vides (c-02-*.png, c-03-recherche.png) | FORME | S4 |
| N2 | carte glissée de Signé vers Matériel commandé | « si quelque chose manque, l'écran dit quoi » | Villa El Amrani (« Acompte attendu ») acceptée sans avertissement ; toast « CHT-202612-0111 passé à… » (référence, pas le nom de la carte) + Annuler ; la carte reste en Signé (relecture simulée) : à vérifier sur vrai serveur | DONNÉE / DÉCISION | à vérifier |
| N3 | champ de recherche | toute la boîte cliquable | input de 21 px dans une boîte de 44 px | FORME | S4 |
| N4 | cartes Installé/Réceptionné | état propre à l'étape | « Pose mer. 23, client à confirmer » sur des chantiers déjà posés | DONNÉE (contrat) | S4 |

## Mesures DOM (vue Par étape)
Cibles < 44 px : sélecteur de vues 38 px (= maquette), input recherche 21 px (N3). Filtres 44 px, rail 64 px. Texte < 12 px : 0 (rail 12 px). Doré : 0. Clé brute : 0. Identifiant : 0. Débordement horizontal : 0 (aussi Clôturé déplié). Erreurs console : 0.
Vues Liste/Kanban/Calendrier : nombreuses cibles 16-32 px, « +9 autres » 11,5 px.

## 3 gestes (directeur)
1. Ouvrir /chantiers : 12 cartes en 6 colonnes + Clôturé replié, 0 erreur.
2. Filtrer : En retard → Hôtel Al Kasbah ; Matériel manquant → Ferme Aït Lahcen + Riad Fassi ; Prêts à poser → Villa Idrissi ; Tous → 12 ; recherche « Bennani » → 1.
3. Action principale : glisser une carte → PATCH statut + toast avec Annuler ; clic sur Villa Bennani → fiche en dialog.

## Ce qui empêcherait FIDÈLE
Liste/Kanban/Calendrier ouvrent l'ancien écran et la vue « Carte » manque (T1-3). Clôturé déplié vide et muet (T1-4).
En-tête incomplet (« Tout est à jour », « Nouveau chantier ») ; badge Matériel et point vert absents.
