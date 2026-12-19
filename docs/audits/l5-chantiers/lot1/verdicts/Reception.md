ecran: Reception
maquette: docs/audits/l5-chantiers/maquettes/Reception.dc.html (+ captures/Reception.png)
taille: 1180 × 820 (tablette)
profil: directeur — URL /chantiers/reception?id=101
sha: b168d8f032 (branche integ-l5ch)
verdict: ÉLOIGNÉ
instrument: réponses SIMULÉES de capturer.mjs (pas de serveur réel) ; 0 erreur console ; routes servies VIDES : chantiers/101/reserves/, chantiers/101/pack-remise/, parametres/traductions/effective/, core/health/ready/.
preuves: preuve/Reception-paire.png, Reception-reel.png ; relecteur : scratchpad/rv/rec-1-ouvert.png, rec-3-reserve.png, rec-6-emettre.png, rec.json

| n° | où | maquette dit | réel montre | cause | gravité |
|---|---|---|---|---|---|
| 1 | « Ce que nous avons vérifié ensemble » | grille 2 × 3 : 6 contrôles en mots du client, coche verte, « 6 sur 6 · fini à 11:52 », photo du chantier nettoyé (240 px) | UNE phrase : « Recette : Conforme avec réserves. Le détail des essais est dans l'onglet Jalons du chantier. » — renvoie hors de l'écran devant le client | FORME (la recette sert des essais, ex. terre 8,4 Ω) + DONNÉE (pas de libellés client) | S1 |
| 2 | colonne droite | UNE colonne « Remis au client aujourd'hui » : 6 cases cochées (garanties 25/10/3 ans, notice, schéma, n° de série 15 sur 15) + encart « Identifiants de l'application · Créer maintenant », puis la signature dessous | DEUX cartes : « Remis au client — Le pack de remise n'est pas encore préparé. [Générer le pack de remise] » puis « Signature de la réception » ; aucune liste de documents à cocher | DONNÉE (pack-remise servi vide) + FORME (deux cartes au lieu d'une colonne) | S2 |
| 3 | signature | zone « Signer ici » active + bouton doré « Faire signer la réception » | bloc EN TROP : « Réception des travaux · Brouillon — le PDF porte la mention PROJET » + bouton « Émettre l'acte de réception » ; zone de signature et bouton doré DÉSACTIVÉS (doré pâli) ; « émettez-le, puis faites-le signer » | FORME (étape d'émission non prévue par la maquette) | S2 |
| 4 | carte Réserves | réserve notée (photo 80 px, responsable, « à lever avant le 25 déc. », Modifier) ; phrase « Une réserve n'empêche pas de signer… » ; boutons Photo et Dicter ; pied « Aucune autre réserve » | « Aucune réserve notée. » + champ + « Ajouter » ; ni Photo, ni Dicter, ni phrase, ni « Aucune autre réserve » | FORME (boutons, phrase, pied) + DONNÉE (liste servie vide) | S2 |
| 5 | parcours en 4 temps | barres de progression, « 2 Réserves · En cours · 1 notée » = temps courant ; texte 14 px | pastilles numérotées ; « Réserves · Fait · Aucune réserve ouverte » alors que « Vérifier ensemble · Fait · Conforme avec réserves » (contradiction lisible) ; la carte Réserves reste encadrée comme temps courant ; sous-textes 12-13 px | FORME + DONNÉE (recette porte 1 réserve ouverte, /reserves/ servi vide) | S2 |
| 6 | proportions | colonne gauche pleine jusqu'en bas (816 px) | colonne gauche finit à y ≈ 465 : ~350 px vides sous les Réserves | FORME (conséquence de 1 et 4) | S3 |
| 7 | bandeau | « 14 panneaux · 8,1 kWc · mercredi 23 déc. · Équipe Youssef » ; à droite « Tout est enregistré sur la tablette » + « 2 à envoyer » | « CHT-202612-0101 · Résidentiel · 12 panneaux · 6,96 kWc · 1 onduleur 6 kW » (référence interne, ni date ni équipe) ; à droite « ✓ À l'heure » en petit (sens incertain : retard ? synchronisation ?) | FORME | S3 |
| 8 | sous le bouton doré | « Après la signature : le client reçoit son dossier par WhatsApp, ses garanties démarrent, le solde de 24 300 DH est à facturer. » | « Reste à régler sur la vente : 43 400 DH · à facturer : 40 % à la livraison du matériel. » — à la réception, la prochaine facture affichée est celle de la livraison ; la promesse « après la signature » manque | FORME + DONNÉE (exemple chantier_argent) | S3 |
| 9 | nom du signataire | « M. Omar Chraibi » = le client du bandeau | « M. Youssef EL EXEMPLE » sous un bandeau « Villa Bennani » | DONNÉE (l'instrument mêle l'exemple dossier_contractuel d'un autre chantier) — à vérifier sur serveur réel | S4 |
| 10 | en trop | — | lien « Tout le détail du chantier » en bas de la colonne droite | FORME | S4 |

Mesures DOM (1180 × 820, ouverture) :
- cibles : 12 ; aucune < 44 px (retour 44, temps 76-78, champ 44, Ajouter 44, Générer 44, Émettre 44, zone signature 96, doré 56, lien 44) ; la maquette donne 48 aux boutons, le réel 44.
- plus petit texte : 12 px (seuil bureau 12 : tenu, mais en dessous des 14 px de la maquette pour une tablette tenue avec le client).
- boutons dorés visibles : 1 (« Faire signer la réception », désactivé) ; dans la confirmation d'émission un second doré « Émettre l'acte ».
- clés brutes : aucune ; identifiant de connexion : aucun ; référence CHT-202612-0101 visible dans le bandeau ; montant « 43 400 DH » visible (profil directeur : autorisé).
- débordement horizontal : aucun (1180) ; hauteur 820 : rien à défiler.

3 gestes :
1. Toucher le temps « Documents remis » : l'adresse prend #reception-documents, rien ne bouge à l'écran (tout est déjà visible), aucun repère du temps choisi.
2. Noter une réserve (« Goulotte du garage à refixer » + Ajouter) : POST chantiers/101/reserves/ {origine: recette, bloquante: false, responsable: ""} part ; le champ se vide, l'écran reste « Aucune réserve notée. » (rec-3-reserve.png). Liste rechargée par l'instrument vide : à vérifier sur serveur réel ; aucun accusé visible après 0,9 s.
3. Action principale « Faire signer la réception » : désactivée, le toucher ne fait rien ; il faut d'abord « Émettre l'acte de réception », qui ouvre « Émettre « Réception des travaux » ? … [Annuler] [Émettre l'acte] » (rec-6-emettre.png ; titre collé au bord haut de la boîte).

Ce qui empêcherait FIDÈLE :
1. Le cœur de l'écran manque : 6 contrôles faits avec le client (n°1) et la liste à cocher des documents remis (n°2) ; la colonne gauche est à moitié vide.
2. La signature n'est pas l'action en un geste de la maquette : émission préalable, zone et bouton doré désactivés (n°3).
3. Réserves sans photo, dictée, ni « Aucune autre réserve », et un parcours qui se contredit (« Conforme avec réserves » / « Aucune réserve ouverte »).
