# Aujourd'hui (Main) — seconde passe : PROCHE (passe 1 : PROCHE)

/chantiers/aujourdhui, 1440×900. Pile chl5, sha e83a4ced0, rev_directeur, date du serveur 22/12. 0 erreur de console, 0 réponse 4xx/5xx. La fenêtre d'accueil (« Plus tard ») n'est pas comptée. Captures `preuve-2/Main-reel.png` et `-reel-entier.png`.

## Écarts restants
| n° | type | mesure | où / code probable |
|---|---|---|---|
| 1 | a | Les trois panneaux du bas (À régler 516×520, Sur le terrain 441×520, 7 prochains jours 327×520, tous en y=280) s'arrêtent à y=800, contre environ 883 dans la maquette. Il reste une bande vide d'environ 85 px au bas de l'écran. | `64-aujourdhui.css` `.ch-auj__panneau` (hauteur) |
| 2 | a | Le lien « Voir le planning » est bleu nuit rgb(12,19,53), pas bleu lien comme dans la maquette. | `64-aujourdhui.css:162` `.ch-auj__lien-action`, `AujourdhuiChantiers.jsx:205` |
| 3 | d | « Nouveau chantier » est absent. | — |
| 4 | d/b | Pas de météo. « 0 équipe sortie ». | données |

## Sort des écarts de la passe 1
Riad Fassi absent de « À régler » : **réglé**. Carte Hamza sans barre ni compteurs : **réglé** (« Check-list 8 / 11 · Photos 0 · Numéros de série 100 / 222 »). Bande vide sous les panneaux : **non fait**. Couleur du lien : **non fait**.
