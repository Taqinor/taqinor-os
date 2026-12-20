ecran: Chantiers
maquette: docs/audits/l5-chantiers/maquettes/Chantiers.dc.html
taille: 1440 x 900
profil: directeur
sha: b168d8f032 (integ-l5ch)
verdict: ÉLOIGNÉ

Instrument : vite :5231, réponses SIMULÉES depuis les contrats (12 cartes CARTES_MAQUETTE) — AUCUN vrai serveur dans cette session.
Captures : scratchpad/rev5231/out/Chantiers-c*.png + preuve/ de l'outil. Mesures : out/Chantiers.json.

## Écarts
| n° | où | maquette dit | réel montre | cause | grav. |
|---|---|---|---|---|---|
| 1 | cadre de l'écran | module plein écran, son propre en-tête | rendu DANS le shell ERP (barre latérale sombre 240 px + barre haute 52 px) : colonnes 144 px au lieu de ~193 px ; tout passe à la ligne (« 6,96 / kWc », « Pose mer. 23, / client à / confirmer ») ; en vue Tous, la 3e carte Planifié est coupée en bas et la légende du pied sort de l'écran | FORME | S2 |
| 2 | en-tête du module | recherche « Client, ville, référence ou numéro de série » Ctrl K, « Tout est à jour · 08:41 », bouton « Nouveau chantier » | absents : aucun bouton « Nouveau chantier » (introuvable), seule la recherche globale du shell (« Bennani » → « Aucun résultat », réponse simulée) | FORME | S2 |
| 3 | sélecteur de vue | « Par étape · Liste · Carte » sur la ligne du titre, 44 px | 2e ligne, « Par étape · Liste · Kanban · Calendrier », 38 px ; « Liste » ouvre un autre écran d'un autre style (titre « Chantiers 12 », « 3 pose(s) à venir (≤ 7 j) », listes déroulantes, puce « Clôturé 0 » alors que la vue Par étape dit « Clôturé 23 ») | FORME | S3 |
| 4 | colonne Clôturé dépliée | colonne lisible, cartes | colonne coupée au bord droit, titre « Clôturé 23 » recouvert par le bouton replier, aucune carte | FORME (+DONNÉE cartes) | S3 |
| 5 | menu utilisateur haut droite | — (pas de shell) | « directeur » : identifiant de connexion au lieu du nom (Reda Benjelloun fourni) | FORME (shell) | S3 |
| 6 | rail / puces | badge « 2 » sur Matériel ; point vert « Prêts à poser » | pas de badge ; point noir | FORME | S4 |
| 7 | cartes | situations variées | 7 cartes sur 12 disent « Pose mer. 23, client à confirmer » / « Matériel 14 / 14 » | DONNÉE (variantes du contrat) | S4 |

## Mesures DOM
- Cibles < 44 px : sélecteur de vue 38 px ; shell : entrées 36 px, Clair/Système/Sombre 24 px, Réduire le menu 27 px. Puces filtres 44 px, rail 64 px : OK.
- Plus petit texte : 9,6 px « ERP Solaire », 10,9 px « Administrateur », « ⌘K » (shell) ; module ≥ 12 px.
- Boutons dorés : 0 — conforme.
- Clés brutes : aucune. Identifiant : « directeur » visible (écart 5).
- Débordement horizontal document : 0 ; hauteur document 900 (les colonnes débordent en dedans).

## Gestes (directeur)
1. Ouvrir /chantiers : tableau Par étape, 12 cartes, 0 erreur console.
2. Filtre « En retard 1 » → 1 carte (Hôtel Al Kasbah) ; « Prêts à poser 1 » → 1 carte (Villa Idrissi) ; « Tous » rétablit 12 — OK.
3. Action principale, ouvrir une carte « Villa Bennani » → la fiche s'ouvre — OK.

## Ce qui empêcherait FIDÈLE
Le module n'a pas son plein écran : le shell mange 240 px et écrase le tableau (1) ; l'en-tête qui porte recherche, état de synchro et
« Nouveau chantier » n'existe pas (2) ; le sélecteur de vue n'est pas celui de la maquette et « Liste » mène à un autre écran (3).
