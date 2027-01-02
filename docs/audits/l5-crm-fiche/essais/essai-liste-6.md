# Essai 6, part LISTE (relecteur B) — EN COURS

ERP d'essai http://127.0.0.1:5260, le 2 janvier 2027 à partir de 14:30 UTC. Code dit servi : 9d4c23e675 (non vérifié par moi : rien à l'écran ne le dit).

## Partie 1 — le bloquant de l'essai 5 (L5F-163) : jouée

| Geste (quatre passes : 1440 clair, 1366 sombre, 1440 sombre, 390 au doigt) | Résultat | Preuve |
|---|---|---|
| Vue « Sans responsable » | Bon, 4 sur 4 : 108 lignes pour « 108 » annoncés, les autres vues gardent leurs nombres, aucun message brut. Au téléphone le filtre « Sans responsable » posé sur « À traiter » donne 103 = 3 + 0 + 100 + 0 | 50-p1 à p3-sans.png, 55-choix.png |
| Rechargement | Bon, 4 sur 4, même liste, mêmes nombres | 50-p*-sans-recharge.png, 55-recharge.png |
| Ouvrir une fiche puis retour du navigateur | Bon, 4 sur 4 | 50-p3-sans-retour.png, 55-fiche.png, 55-retour.png |
| Filtre Responsable par un nom, puis rechargement | Bon aux trois tailles d'ordinateur (371 = 188 + 0 + 128 + 55) | 50-p2-nom.png |
| Depuis le cockpit d'équipe (lien avec un numéro) | Bon, 4 sur 4 : le numéro devient le nom, nombres justes, recharge, retour et avance bons | 56-c1 à c4-liste.png |
| Depuis Rapports, lien d'un commercial (4 commerciaux, 1440 clair et 1366 sombre) | Bon, 8 sur 8 : la liste s'ouvre avec le bon nom | 57-rapports.json |
| Depuis Rapports, ligne « Non assigné » | **Mauvais, 5 fois sur 5** (trois fois à 1440, deux fois à 1366) : 108 leads annoncés, la liste ouverte dit « Aucun lead ne correspond à ces filtres » et toutes les vues tombent à 0 (À traiter 0, En retard 0…) | 50-p1-rapports.png puis 50-p1-rapports-liste.png |

## Partie 2 — ce qui a changé (en cours)

- Textes coupés sur les cartes : aucun à 1440, 1366, 390, clair et sombre (04-*.png, 06-carte-*-28-*.png). « · Relance commerciale » n'est plus coupé. 0 élément ne bouge au survol.
- Bascule « Par étape » vers liste : 216, 231, 627, 221 ms à 1440 ; 349, 604, 318, 331 ms à 1366 (plafond 750). Première ligne ou carte à 215–224 px.
- Cinq cartes entières par colonne à 1440 : vrai pour « Nouveau », « Contacté » ; la 5e est coupée dans « Devis envoyé » (les deux tris) et son bord bas dans « Relance » (44-1440-cartes.png, 04-1440-light-kanban.png).
- Une carte avec société passe son lieu sur deux lignes à 1366 (04-1366-light-kanban.png) ; « Rappel demandé » ajoute une quatrième ligne (04-1440-light-kanban.png).
- Première ligne (1440, navigateur neuf, 3 passes) : direction 4,48 / 4,21 / 4,47 s ; responsable 4,37 / 4,18 / 4,71 s ; commercial 5,32 / 5,29 / 5,18 s (essai 5 : 4,7–5,2 / 4,8–6,3 / 4,9–6,1). 19 à 24 demandes au serveur parties avant la ligne, aucune en double. La fiche est demandée 94 à 353 ms APRÈS la première ligne, l'atelier 3D pas demandé dans les 6 s (52-premiere.json).

## Partie 3 — tâches ouvertes (en cours)

- 064 : toujours au-dessus de la cible de 300 ms. Réseau compris, trois passes : « Nou » direction 691/831/1354, responsable 727/684/775, commercial 679/649/672 ; « casablanca » 1197/978/837, 1192/894/1827, 1554/1614/1525 ; « Essai6L » 581/738/609, 793/764/697, 871/912/785 ; « 0661 » 471/429/404, 439/418/409, 221/192/177 ; « ben mohamed » 194 à 277 (05-vitesse.json).
- 156 : à 9d4c23e675 la recherche de « StageMover » ne rend, dans le CRM, que le test qui garde son absence.
- 170 : « 7 j Relance commerciale », « 2 j », « 1 janv. », « Rien de prévu » lus sans survol ; un retard de 10 jours de calendrier est compté 7 j ouvrés ; tri gardé après Échap et après retour (42-1440-tri-retour.png). « Aujourd'hui 10:30 » impossible à créer un samedi.


> Note de l orchestrateur : essai interrompu vers 16:00 UTC (process relancé, ERP d essai repris par le suivi à 16:25). Parties 1 et 2 jouées, partie 3 partielle (064, 156, 170), parties 4 et 5 non jouées.
