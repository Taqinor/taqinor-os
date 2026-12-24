# Fin de journée (téléphone, 390×844), relecture du tour 4

Pile réelle (écran 5261, serveur 8051), tête ae2cef46ef, base fraîche, profil `rev_technicien`, intervention 4
(Usine Atlas, pose, jour 2 sur 4), jeudi 24/12/2026 entre 07:04 et 08:19. Maquette : `maquettes/TelPhotos.dc.html`.
Verdict écrit avant la lecture du tour 3.

## Verdict : PROCHE

La forme est FIDÈLE : tous les blocs tombent à 2,5 px au plus de la maquette (Aujourd'hui y 78 / 78, h 195,5 / 196 ; Pour le
client 281,5 / 282, h 238 / 238 ; photos 365,5 et 439,5 / 366 et 440 ; Un mot 527,5 / 528 ; bandeau 647,5 / 648 ; pied
720 / 720, h 124 / 124 ; bouton 56 / 56), sans défiler. Le geste principal est juste, en ligne et hors ligne. Ce qui
reste : le mot pour demain, écrit sans réseau, ne part pas, alors que l'application promet puis affiche le contraire.

## Ce qui sépare de FIDÈLE

### Majeurs
Aucun.

### Moyens
- **T4-FIN-1. Sans réseau, le mot pour demain ne part pas, et l'application dit le contraire à deux endroits.**
  Hors ligne, mot écrit, « Terminer la journée ». La fenêtre de confirmation affirme « Le mot pour demain est envoyé. »
  (`TelFin-21`). Au retour du réseau, seul le retour au dépôt part (08:16:25, un envoi) ; le mot reste sur le téléphone
  (« il ne part pas tout seul »), et il faut toucher « Envoyer le mot ». Sur « Ma journée », la pastille dit pourtant « Tout
  est envoyé » (`TelFin-34`), quand « Sur le toit » dit « Mot à envoyer » au même moment (relevé 08:18:38 et 08:18:42).
  Le technicien range son téléphone, et l'équipe de demain n'a rien. Attendu : le mot part avec le retour, dans la même
  file ; à défaut, une phrase vraie dans la fenêtre et sur « Ma journée ». Fermable par le code.
- **T4-FIN-2. Hors ligne, la réussite s'annonce comme un échec.** Dès « Terminer », un message couvre l'en-tête :
  « Connexion perdue. Vérifiez le réseau, puis réessayez. », alors que la journée est bien gardée et qu'il n'y a rien à
  réessayer (le bouton est éteint) ; le pied dit au même instant « Journée terminée à 08:14, en attente d'envoi. »
  (`TelFin-22`, encore là 3 s après, `TelFin-23`). Fermable par le code.

### Forme
- **T4-FIN-3.** Mot non envoyé : le bas de l'écran passe sous le pied. « Envoyer le mot » (y 682 à 730) est coupé par le pied
  (y 714), et le bandeau « Le mot pour demain n'est pas encore envoyé. » (y 750) est entièrement caché tant qu'on ne défile pas
  (`TelFin-27`). Fermable par le code.
- **T4-FIN-4.** Fenêtre « Terminer la journée ? » : le titre est collé au bord haut (1 px, contre 21 px sur les côtés), et les deux
  boutons font 40 px de haut, quand le reste du parcours en fait 48 à 56, pour un doigt ganté (`TelFin-21`). Fermable par le code.
- **T4-FIN-5.** À l'ouverture, « Pour le client » arrive environ 0,4 s après le reste et pousse « Un mot pour demain » de 246 px
  (y 321,5 à 567,5) : un doigt déjà parti vers « Dicter » tombe sur une photo. Fermable par le code.
- **T4-FIN-6.** Hors ligne, retirer UNE photo du choix affiche « 2 photos partiront dès qu'il y a du réseau » : les photos sont
  déjà au bureau, c'est le choix qui part (`TelFin-12`, `TelFin-39`). Fermable par le code.
- **T4-FIN-7.** Rouvert hors ligne, « Le mot pour demain n'a pas pu être relu. » reste affiché après le retour du réseau, à côté de
  « Tout est envoyé. », jusqu'au rechargement (`TelFin-40`, 8 s après). Fermable par le code.

Écarts qui ne comptent pas : « Le bureau les relit avant de les montrer au client » et le pied sans « Le client reçoit… »
(D-CHL5-4, aucun envoi automatique) ; deux compteurs au lieu de trois avant le retour (« sur site » n'a pas encore de
fin ; le troisième apparaît une fois la journée terminée) ; les nombres et les photos unies (semis).

## Points demandés exprès
- **Hors ligne, au jour 2 sur 4, « Terminer la journée » ne clôt pas : ok.** Relu au serveur après l'envoi : statut « Sur site »,
  date de réalisation vide ; l'écran dit « L'intervention reste ouverte. »
- **L'heure notée est celle du geste : ok.** Geste 08:14:41.8 ; réseau rendu 08:16:25 ; envoi fini 08:16:28 ; heure
  enregistrée relue : 08:14:41.888. Pendant l'attente, l'écran dit « Journée terminée à 08:14, en attente d'envoi. »
- **Position GPS refusée après la fin de journée : ok.** Envoyée depuis une seconde session du technicien, donc un autre appareil, à 08:17:39 :
  409 « Votre journée est terminée : votre position n'est plus relevée. Elle le sera de nouveau au prochain départ du
  dépôt. » La même route répondait 201 à 07:11 et 07:18. Sans intervention : 400. Une position datée de 08:13 (avant la
  fin) reste acceptée (201), ce qui est normal pour un envoi en retard. « Ma journée », laissée ouverte 2 min 20 sur un
  navigateur neuf avec une position qui bouge, n'en envoie aucune d'elle-même.
- **Aucun montant : ok.** Écrans lus et réponses JSON de l'écran (tournée, intervention, photos, choix, sécurité, check-list,
  séries) : aucune clé de prix, aucun « DH ». Seules les clés de réglage de `/parametres/` existent, vides.

## À ne pas casser
- Le choix des photos : le numéro répond au doigt, « Envoi en cours… » puis « Tout est envoyé. » seulement après la réponse ; la
  quatrième est refusée avec le bon conseil ; la photo « Retirée » par le bureau est visible et non choisissable.
- Refus du serveur (500 forcé) : « Retour au dépôt non enregistré », le bouton reste actif, le texte est gardé, rien n'est
  annoncé comme fait. Idem pour un choix de photo refusé : le choix affiché revient à celui d'avant.
- Le mot survit à un rechargement ; après l'envoi il s'affiche « Mot laissé pour demain : … », lisible d'un autre appareil.
- Après la fin : bouton éteint « Journée terminée », « Retour au dépôt enregistré à 08:14. », étape cochée sur « Sur le toit »,
  « Usine Atlas Plast : journée terminée » puis le chantier suivant sur « Ma journée ».

## Pas essayé, ou à vérifier
- « Dicter » passe à « Arrêter » et revient ; aucun texte dicté : le navigateur d'essai n'a pas de voix.
- Rechargement SANS réseau : page blanche du navigateur ici ; à vérifier sur une version installée, la pile d'essai ne le dit pas.
- La fin de journée au dernier jour (jour 4 sur 4) et la signature du client : hors mission.
- « Sur site 0 h 03 » : arrivée semée à 08:12, fin à 08:14:41. Le calcul est juste sur cette durée, pas essayé sur 8 h.

## Données changées
Intervention 4 : retour au dépôt 08:14:41, statut toujours « Sur site » ; photos ajoutées 153, 154, 156 ; trois photos choisies
pour le client (155, 153, 150) ; un mot « Essai T4B : prévoir 4 rails de plus. » dans le journal du chantier 73 ; une position GPS
d'essai datée de 08:13. La photo 155 n'est pas de moi : un autre relecteur a écrit sur la même intervention.

## Sort des points du tour 3 (lu après avoir écrit ce verdict, puis rejoué)

| Tour 3 | Sort | Constat |
|---|---|---|
| M1 choix des photos refusé sans réseau | RÉGLÉ | retiré hors ligne à 08:20:13, gardé (« 2 sur 3 »), parti seul au retour du réseau, 200 à 08:20:14.97 (`TelFin-39`, `40`) |
| M2 carte « Pour le client » perdue, rouvert sans réseau | RÉGLÉ | retour puis réouverture hors ligne : carte entière, « 3 sur 3 choisies », images visibles (`TelFin-38`) |
| M3 terminée sans réseau : clôt et note l'heure d'envoi | RÉGLÉ | statut « Sur site », heure 08:14:41.888 pour un geste à 08:14:41.8 et un envoi à 08:16:25 |
| M4 position relevée après la fin, autre téléphone | RÉGLÉ | route : 409 ; « Ma journée » d'un navigateur neuf : aucun envoi en 2 min 20. Rejoué avec une arrivée antérieure au retour, comme demandé |
| Moyen 1 bas décalé de 11,5 px | RÉGLÉ | écart 0,5 px, une ligne par point |
| Moyen 2 noms de photos coupés | RÉGLÉ | « Toiture avant », « Tableau avant », « Chantier », « Ensemble », « Onduleur » entiers à 390 px (`TelFin-41`, noms posés par interception) ; à 360 px « Table… avant » |
| Moyen 3 « Tout est envoyé. » avec un mot en attente | PARTIEL | réglé sur cet écran et sur « Sur le toit » ; encore faux sur « Ma journée » (T4-FIN-1) |
| Moyen 4 micro barré pendant la dictée | RÉGLÉ | carré rouge et « Arrêter » (`TelFin-11`) |
| Moyen 5 « 97 panneaux » et « 98 séries » | RÉGLÉ | « 96 sur 222 appareils relevés » ; l'écart ne peut pas se produire ici, seul le mot est jugé |
| Moyen 6 page vide, ouvert directement et terminé sans réseau | RÉGLÉ | même parcours : l'écran reste entier (`TelFin-22` à `27`) |
| Moyen 7 autre téléphone invité à terminer de nouveau | RÉGLÉ | bouton « Journée terminée » éteint, « Retour au dépôt enregistré à 08:14. » (`TelFin-31`) |
| Forme : heures sur site absentes | RÉGLÉ | « 0 h 03 sur site » après la fin ; toujours deux compteurs avant |
| Forme : textes check-list, consigne, sixième case, pied | gardé | ne compte pas |
| E7 titre +2, corps -4 | RÉGLÉ | corps y 78 / 78 |
| G4 « Sur le toit » après la fin, autre téléphone | RÉGLÉ | « Journée terminée », étape 4 cochée 08:14, « Voir le bilan du jour » (`TelFin-33`) |
| G8 « Connexion perdue » à côté de « Rien n'est perdu » | NON FAIT | T4-FIN-2 |
| Fenêtre de confirmation, boutons de 40 px | NON FAIT | T4-FIN-4 |

Bilan : 13 RÉGLÉ, 1 PARTIEL, 2 NON FAIT, 1 gardé. Aucune RÉGRESSION. Le mot écrit hors ligne avec la fin de journée (non essayé
au tour 3) est le nouveau point T4-FIN-1.
