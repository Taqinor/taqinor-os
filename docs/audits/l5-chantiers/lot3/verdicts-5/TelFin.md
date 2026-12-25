# Fin de journée (téléphone, 390×844) : verdict du tour 5 (relecteur neuf)

Même pile, même profil et même intervention que `TelToit.md`, 24/12/2026, 09:52 à 10:02. Maquette : `maquettes/TelPhotos.dc.html`.
Captures : `lot3/preuve-5/TelToitFin-NN-*.png` (cité « NN »), planche `TelToitFin-fin-cote-a-cote.png`.

## Verdict : PROCHE

La forme est celle de la maquette, à 0,5 px près, avant la fin de journée. Le mot écrit hors ligne part maintenant seul.
Aucun point majeur. Un point moyen reste : hors ligne, la réussite s'annonce encore comme un échec. Quatre points de forme du tour 4 sont encore là.

## Ce qui sépare de FIDÈLE

| Id | Gravité | Écart | Fermable |
|---|---|---|---|
| T4-FIN-2 | Moyen | **Hors ligne, « Terminer » affiche « Connexion perdue. Vérifiez le réseau, puis réessayez. »** par-dessus l'en-tête et le bouton retour, environ 4 s, alors que la journée est gardée et le bouton éteint. Rejoué trois fois (09:54:35, 10:00:22, 10:00:41). Le même message couvre l'en-tête quand on rouvre l'écran sans réseau. (56, 68, 73) | Par le code |
| T4-FIN-3 | Forme | Journée terminée hors ligne : le pied grandit (y 693, h 151) et cache le bas du bandeau « 2 envois partiront dès qu'il y a du réseau. Rien n'est perdu. » (y 659, h 60). Il faut défiler. (57, 73) | Par le code |
| T4-FIN-4 | Forme | Fenêtre « Terminer la journée ? » : titre à 1 px du bord haut (21 px sur les côtés), boutons de 40 px (48 à 56 ailleurs). (52) | Par le code |
| T4-FIN-5 | Forme | « Pour le client » arrive après le reste et pousse « Un mot pour demain » de 246 px (y 294 à 540) : 0,13 s sur la pile, 2,5 s avec des photos ralenties de 3 s. Pendant ce temps, rien n'annonce la carte. (44) | Par le code |
| T4-FIN-6 | Forme | Hors ligne, retirer UNE photo affiche « 2 photos partiront dès qu'il y a du réseau » : c'est le choix qui part, les photos sont déjà au bureau. (48) | Par le code |
| T5-FIN-1 | Forme | Refus du serveur : le message rouge finit par deux points (« persiste.. ») et passe en partie sous le pied. (53) | Par le code |

Aucune ligne ne demande une décision de Reda.

## Sort des points du tour 4

**2 RÉGLÉ, 1 PARTIEL, 4 NON FAIT, 0 RÉGRESSION.**

| Point | Sort | Constat | Preuve |
|---|---|---|---|
| T4-FIN-1 mot hors ligne qui ne part pas | RÉGLÉ | Voir plus bas. | 58, 59, 71, 72 |
| T4-FIN-2 réussite annoncée comme un échec | NON FAIT | Voir plus haut. | 56, 73 |
| T4-FIN-3 bas de l'écran sous le pied | PARTIEL | « Envoyer le mot » n'existe plus : rien à toucher n'est caché. Le bandeau l'est encore. | 57, 73 |
| T4-FIN-4 fenêtre de confirmation | NON FAIT | Mesures identiques. | 52 |
| T4-FIN-5 décalage à l'ouverture | NON FAIT | Plus court sur la pile, même saut. | 44 |
| T4-FIN-6 « 2 photos partiront » | NON FAIT | Même phrase. | 48 |
| T4-FIN-7 « n'a pas pu être relu » qui reste | RÉGLÉ | Rouvert hors ligne avant et après la fin : la phrase n'apparaît pas ; au retour du réseau, « Tout est envoyé. » en 1 s. | 68, 71, 72 |

## Le mot pour demain écrit hors ligne : il part seul
- La fenêtre dit vrai : « Le mot pour demain part avec ; sans réseau, il partira tout seul. »
- Hors ligne : « Gardé sur le téléphone, envoyé au retour du réseau. » ; « Ma journée » dit « 2 à envoyer » (58, 70).
- Resté sur « Ma journée » : réseau rendu à 09:57:22, mot reçu à 09:57:25, sans rien toucher. « Tout est envoyé » ensuite (59).
- Resté sur « Fin de journée » : réseau rendu à 09:59:32.4, mot reçu à 09:59:33.3 (72).
- Relu au serveur : une seule fois chaque mot, aucun doublon. Relu à l'écran dans une session neuve : « Mot laissé pour demain : … » (61).

Limite : la base n'offre qu'une fin de journée à ce technicien. Pour les essais 2 et 3, mon script a masqué à l'écran la fin déjà notée ; les envois, eux, sont réels.

## Ce qui est juste
- Statut « Sur site » et date de réalisation vide après la fin : l'intervention reste ouverte au jour 2 sur 4.
- Heure enregistrée : celle du geste (geste 09:59:06.2, réseau à 09:59:32, heure relue 09:59:06.226).
- Refus 500 : rien n'est annoncé comme fait, le texte est gardé, le bouton reste actif.
- Aucun « DH » sur l'écran ; aucune clé de prix dans la réponse de l'intervention.

## Forme mesurée, trois photos choisies (réel / maquette, en px)
En-tête y 10 / 10, h 56 / 56 ; Aujourd'hui 78 / 78, h 195,5 / 196 ; Pour le client 281,5 / 282, h 238 / 238 ; photos 365,5 et 439,5 / 366 et 440 ; Un mot 527,5 / 528 ; bandeau 647,5 / 648 ; pied 720 / 720, h 124 / 124 ; bouton 56 / 56. Sans défiler.

## Tâche ACHT1408 : TENUE À L'ÉCRAN
- « Pour le client » : présent, trois photos numérotées, quatrième refusée avec le bon conseil (45, 46).
- Statut qui ressemble à un bouton : levé. Les lignes d'« Aujourd'hui » et le bandeau sont du texte ; seul « prendre la photo » se touche, et il est souligné.
- Cercle vide : levé, un tiret devant ce qui n'est pas fait.
- Rechargement : le mot en cours est gardé, le choix des photos et la fin de journée sont relus.

Les points T4 et T5 ci-dessus ne sont pas dans la liste de la tâche.

## À ne pas casser
- Le numéro répond au doigt ; « Envoi en cours… » puis « Tout est envoyé. » seulement après la réponse, même ralentie de 2 s.
- Choix refusé par le serveur : l'affichage revient au choix d'avant et le dit (47). Choix fait hors ligne : parti seul (49, 50).

## Pas essayé, ou à vérifier
- À vérifier sur une version installée : « Fin de journée » ouverte directement, fin sans réseau, retour vers « Ma journée » jamais chargée. Ici, page d'erreur en anglais (« Unexpected Application Error! »), et rien ne part tant qu'on ne recharge pas. La pile est bâtie sans service worker ; la version réelle en a un, qui garde ces fichiers. Pas compté.
- Position GPS refusée après la fin : jugée au tour 4, pas rejouée.
- « Dicter » avec une vraie voix, fin au dernier jour, signature du client.

## Données
- Remis : zéro photo choisie pour le client, comme au départ.
- Reste changé, intervention 4 : retour au dépôt noté à 09:59:06 (statut toujours « Sur site ») ; trois mots « Relecture T5… » dans le journal du chantier 73.
