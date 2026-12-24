# « Fin de journée » (maquette `TelPhotos`) — tour 3

**Verdict : PROCHE.**

La composition est celle de la maquette et le choix des trois photos marche bien avec du réseau. Ce qui sépare de FIDÈLE : tout le bas est décalé de 11,5 px, le choix des photos ne se garde pas hors connexion (la maquette montre justement cet état), et la carte « Pour le client » disparaît sans un mot quand on rouvre l'écran sans réseau.

Pile : front 5261, serveur 8051, tête efd8759f37. Compte `rev_technicien`, 390×844, intervention 4 (Usine Atlas Plast, chantier 73), jeudi 24/12/2026.
Captures : `preuve-3/TelFin-*.png` ; l'état le plus proche de la maquette est `TelFin-03-trois-choisies.png` ; à l'ouverture `TelFin-reel.png`.

## Mesures (réel / maquette, px)

| Élément | Réel | Maquette | Écart |
|---|---|---|---|
| En-tête, x / y / l / h | 12 / 10 / 366 / 56 | 12 / 10 / 366 / 56 | 0 |
| Titre, x | 72 | 70 | 2 |
| Carte « Aujourd'hui », y / h | 74 / 211,5 | 78 / 196 | **-4 / +15,5** |
| Carte « Pour le client », y / h | 293,5 / 238 | 282 / 238 | **+11,5** / 0 |
| Grille de photos, y ; case | 377,5 ; 103×66 | 366 ; 103×66 | **+11,5** ; 0 |
| Carte « Un mot pour demain », y / h | 539,5 / 112 | 528 / 112 | **+11,5** / 0 |
| Carte d'envoi, y / h | 659,5 / 56 | 648 / 56 | **+11,5** / 0 |
| Pied, y / h | 720 / 124 | 720 / 124 | 0 |
| Bouton doré, y / h / couleur | 732 / 56 / rgb(226,181,74) | 732 / 56 / #e2b54a | 0 |
| Phrase sous le bouton, milieu | y 803 | y 812 | **-9** |

## Écarts majeurs

**M1. Sans réseau, le choix des trois photos est refusé.** Type c.
Gestes : ouvrir l'écran, couper le réseau, toucher une photo. Réponse : « Choix non enregistré : pas de réseau, ou serveur injoignable. Refaites-le avec du réseau. » La pastille reste à « 2 sur 3 ».
Attendu : la carte jaune de la maquette, « 3 photos partiront dès qu'il y a du réseau. Rien n'est perdu. » C'est le moment où le technicien quitte un chantier sans réseau. Le message est honnête, mais le geste échoue. Preuve : `TelFin-12-coupe-choix.png`.

**M2. Rouvert sans réseau, l'écran perd toute la carte « Pour le client », sans rien dire ; elle ne revient pas quand le réseau revient.** Type c.
Gestes : réseau coupé, flèche retour, puis retour sur l'écran. La carte n'est plus là. Réseau revenu, toujours absente 37 s plus tard ; elle ne revient qu'au rechargement (avec les deux photos déjà choisies, rien n'est perdu). Le technicien peut terminer sa journée sans savoir qu'il devait choisir. Preuves : `TelFin-14-coupe-revenu.png`, `TelFin-15-reseau-revenu.png`, `TelFin-16-recharge.png`.

## Écarts moyens

1. **Tout le bas est décalé de 11,5 px**, parce que « Au total : 98 sur 222 séries relevées · 98 aujourd'hui » passe sur deux lignes. Maquette, une ligne : « Au total : 148 sur 216 posés, séries relevées ». Type a. `TelFin-reel.png`.
2. **Les noms des photos sont coupés** : « Vue d'ense… », « Onduleur in… », « Tablea… après », « Chantier ne… ». La maquette montre un mot entier (« Coffret », « Vue large »). On ne reconnaît la photo qu'à l'image. Type a.
3. **« Tout est envoyé. » s'affiche alors que le mot pour demain n'est que sur le téléphone.** Mot écrit, aucun envoi parti, et la carte verte dit que tout est envoyé ; dès qu'une photo est choisie, la phrase du pied ne dit plus que le mot partira avec « Terminer la journée ». Type c. `TelFin-07-note.png`.
4. **Pendant la dictée, le bouton montre un micro barré rouge avec le mot « Dicter ».** On lit « micro indisponible » alors que l'appli écoute ; rien à l'écran ne dit « j'écoute » ni « toucher pour arrêter ». Type a. `TelFin-08-dicter.png`.
5. **« 97 panneaux posés » et « 98 séries relevées »** côte à côte : la différence est l'onduleur, rien ne le dit. Type a.

## Écarts de forme

- Le troisième chiffre de la maquette (« 8 h 10 sur site ») manque tant que la journée n'est pas terminée ; les deux autres s'élargissent.
- « Check-list : 7 sur 11 · 7 cochés aujourd'hui » au lieu de « Check-list du jour : 11 sur 11 ».
- « Choisissez 3 photos. Le bureau les relit avant de les montrer au client. » sur deux lignes, au lieu de « … avant l'envoi. »
- Sixième case « Voir les 8 autres » à la place d'une photo : utile, puisqu'il y en a plus de six.
- « 1 envoi partira dès qu'il y a du réseau » au lieu de « 3 photos partiront… ».
- « Le client verra les photos relues par le bureau. » au lieu de « Le client reçoit : étape, 3 photos, heure de retour demain. » : gardé par la décision D-CHL5-4 (pas d'envoi automatique), ne compte pas.
- Chantier, date, chiffres, images : données semées, ne comptent pas.

## Ce qui marche, à ne pas casser

- Le choix : numéros dans l'ordre des touches, renumérotés quand on en retire une, refus clair de la quatrième (« Au plus 3 photos pour le client : retirez-en une d'abord. »), conservé après rechargement.
- « Voir les autres » déplie la grille sur place ; le mot pour demain est conservé après rechargement et sans réseau.
- « Chantier nettoyé : prendre la photo » marche sans réseau : « 1 envoi partira dès qu'il y a du réseau. Rien n'est perdu. », puis part seul au retour du réseau (201) et la ligne devient « Chantier nettoyé, photo prise ».
- Hors connexion, la carte dit « Hors ligne : rien en attente. » et non « Tout est envoyé ».
- Aucun montant ni prix d'achat à l'écran, ni dans les réponses lues.
