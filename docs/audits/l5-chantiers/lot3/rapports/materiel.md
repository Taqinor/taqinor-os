# Chantiers L5, lot 3 — rapport du lot `materiel` (ACHT1403), 23/12/2026

Branche `lane/l5ch3-materiel`, partie de `origin/dev-l5-chantiers-lot3` (3449a0eb). Fichiers touchés : `MaterielChantiers.jsx`, son test, `65-materiel.css`. `ChantierApprovisionnement.jsx` : lu, aucun écart ne le concerne, non modifié. Aucun fichier partagé touché.

Contrôles finaux (tête de branche) : `npx eslint` sur les trois fichiers → code de sortie 0 ; `npx vitest run MaterielChantiers.test.jsx ChantierApprovisionnement.test.jsx` → 2 fichiers, 48 tests passés ; `node --test src/styles/chantiers/jetons-v2.test.mjs` → 5 passés, 0 échec ; `check_ownership.py` → OK. `check_forme_code.py --base origin/main` : NON probant ici (« clone superficiel : garde inopérante ») ; les fichiers font 370 et 330 lignes environ.

| Écart | Sort | Commit | Preuve |
|---|---|---|---|
| 1 bouton or sous le pli, page 1151 px | fermé | 6e6a7e25 (+ 20223c06, 77d417c3 : test) | 3 tests ; rouge avant (2 échecs sur l'ancienne feuille), vert après |
| 2 « À charger demain matin » sous le pli et « Aucun chargement prévu » | fermé côté écran | c3486bdf | 5 tests, rouges sur l'ancien composant, verts après ; contrat lu sur `origin/lane/l5ch3-srv-syntheses` (5a4f14dc61) |
| 3 phrase du bandeau sur 2 lignes, pastilles larges | fermé | 3c1c5612 | 2 tests + test NEUF-4 mis à jour |
| 4 fond du corps bleuté quand on défile | n'apparaît plus à 1440×900 (la page ne défile plus) ; le fond du `body` lui-même n'est pas dans mes fichiers | — | à corriger par le lot `transverse` (`61-coque.css` ou fond global) pour les fenêtres basses |
| 5 « Ctrl K » | lot `transverse` (ACHT1525). À savoir : le champ de recherche de Matériel est rendu par `MaterielChantiers.jsx` (`.mat-recherche`, porté dans l'en-tête), pas par la coque : si la touche doit paraître DANS le champ, il faudra une ligne dans mon fichier | — | non fait |
| 6 Villa Idrissi datée ici, absente du Planning | attend le serveur : l'écran affiche `date_pose` et `geste` servis ; le contrat ACHT1513 dit qu'un chantier daté ici est dans la grille du Planning | — | rien à changer à l'écran |
| 7 « Nouveau chantier » | GARDÉ absent (D-CHL5-12) | — | — |
| en plus | « × N » en police des chiffres, teinte du jour « liv. », bouton d'impression à 156 px sous 1 240 px de large | 51e3f0a4 | 3 tests |

Écart 1, ce qui a été fait : la colonne de droite ne s'étire plus à la hauteur de la liste ; en plein cadre (fenêtre ≥ 1366 × 760) l'écran prend `100vh − 104px` comme « Tous les chantiers » et le Planning, la liste des chantiers et celle des articles défilent chacune dans sa carte. Fenêtre plus petite : la page défile comme avant, le bouton or suit les articles.

Mesure indicative (PAS la pile réelle : rendu statique du composant avec les feuilles 60/61/65 et les polices de marque, Chromium local, 1440×900, 9 lignes de chantier, 2 articles) : page 900 px ; bouton or y=564–616 (644–696 quand personne ne sort demain) ; « À charger demain matin » y=678–884 ; bandeau 176 px, phrase sur une ligne (391 px pour 405 disponibles), pastille de jour 83 px.

Changement de mots à juger : bandeau « N jours où une pose commence : X complets et Y avec un manque » (avant : « X au matériel complet », 466 px, ne pouvait pas tenir) ; « Aucune équipe ne sort demain. » remplace « Aucun chargement prévu. » ; une sortie sans liste dit « Pose, jour 4 sur 4 · liste de chargement à préparer ».

Lecteurs trouvés : `a_charger` de la route Matériel n'a qu'un lecteur, `SectionCharger` (vue complète et vue réduite du technicien / commercial, D-CHL5-10 testé). `MaJourneePage.jsx` lit un AUTRE `a_charger` (route Ma journée, lot `journee`), non touché. La phrase du bandeau n'a aucun autre lecteur (ni e2e, ni serveur). `GesteCommander` (lu par `AujourdhuiChantiers.jsx`) inchangé.

Reste à juger à l'écran (pile réelle) : toute la géométrie ci-dessus ; le défilement interne de la liste (la section « Déjà sur le chantier » peut être sous le pli DE LA CARTE quand il y a plus de 6 chantiers à venir) ; « Équipe Hamza · Usine Atlas Plast — Mohammedia » (la maquette écrit « Équipe Hamza — Usine Atlas Plast » ; le serveur sert le chantier avec sa ville, non recoupé) ; « 1 unité de coffret » / « × 1 unité » (règle du lot 2, la maquette écrit « 1 coffret AC ») ; « Ouvrir la fiche » là où la maquette écrit « Liste de chargement » (aucune liste par chantier servie). L'exemple du contrat dans MA branche n'a pas encore les clés du lot 3 : mes tests les posent à la main d'après le contrat lu.

Incident de session : les commits 6e6a7e25 et 20223c06 ont été poussés avec le test de l'écart 1 qui ne se chargeait pas (erreur de lecture de la feuille dans le test, pas du produit) ; corrigé par 77d417c3, vert depuis.

## Complément du 24/12/2026 (critique adverse)

`dev-l5-chantiers-lot3` fusionnée dans la branche (sans conflit). Constat fermé : pour une pose datée sans équipe (`equipe` et `initiale` nuls servis), la ligne de « À charger demain matin » dit « équipe à choisir · Villa X — Rabat » au lieu de « · Villa X — Rabat », et la pastille « ? » au lieu d'un rond vide. Même geste : la clé React de la ligne porte le chantier ET l'intervention (deux sorties sans équipe pouvaient porter la même clé si un numéro d'intervention égalait un numéro de chantier).
Preuve : un test neuf, rouge sur l'ancien composant (1 échec sur 36), vert après ; `npx vitest run src/features/installations/ecrans` → 2 fichiers, 64 tests passés ; eslint code 0. Lecteurs de `equipe` dans cet écran : liste (l. 105), « Déjà sur le chantier » (l. 138), chargement : les trois ont maintenant le même repli. À juger à l'écran : la pastille « ? ».
