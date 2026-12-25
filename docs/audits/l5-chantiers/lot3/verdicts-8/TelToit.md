# Sur le toit (téléphone, 390×844) : verdict du tour 8 (relecteur neuf)

Pile locale 5261/8051, tête servie 6fbe5d202 (empreinte de l'index vérifiée), profil `rev_technicien`, intervention 4 (Usine Atlas Plast, chantier 73), 24/12/2026, 13:42 à 14:01.
Maquette : `maquettes/captures/TelIntervention.png`. Captures : `lot3/preuve-8/TelToitFin-NN-*.png` (cité « NN »), planche `TelToitFin-toit-cote-a-cote.png`.
Les correctifs f5e5464456 et 31412f66ce sont, cette fois, dans la tête servie et visibles à l'écran.

## Verdict : FIDÈLE
Aucun point majeur ni moyen. Les deux points moyens du tour 7 (photo sans image, case refusée restée dorée) ne se reproduisent plus. Restent des points de forme.

## Ce qui reste

| Id | Gravité | Écart | Fermable |
|---|---|---|---|
| T5-TOIT-3, reste | Forme | La photo en attente montre sa vraie vignette, mais n'entre pas dans le compte : trois envoyées et une en attente donnent « 1 à envoyer · 3 sur 6 ». La maquette, avec les mêmes quatre vignettes, écrit « 1 à envoyer · 4 sur 6 ». (14, planche) | Par le code |
| T6-TOIT-2, reste | Forme | Photo gardée hors ligne, « Ma journée », puis retour sur le toit, toujours sans réseau : « Connexion perdue. Vérifiez le réseau, puis réessayez. » 3,8 s, par-dessus l'étape 4. Le tour 7 n'avait rien vu à cet endroit. (28a) | Par le code |
| T8-TOIT-1, nouveau | Mineur | Premier envoi refusé (500), renvoi automatique accepté moins d'une seconde après : le geste est enregistré (« Tout est envoyé », bon compte), mais l'écran dit « Erreur serveur. Réessayez… ». Dans la feuille « Check-list », « Impossible d'enregistrer cette étape. Réessayez. » reste en rouge sous la ligne plus de 6 s. Obéir inverserait une étape bien enregistrée. (51, 56, 59) | Par le code |
| T8-TOIT-2, nouveau | Forme | Un envoi refusé au retour du réseau, ou relancé en touchant « 1 en échec », reste « 1 à envoyer » tant qu'on garde l'écran ouvert (45 s surveillées, dont 30 s avec le serveur revenu) ; il part à l'ouverture suivante. Rien n'est perdu et la pastille dit vrai. (54, 55, 61, 62) | Par le code |
| T5-TOIT-4, reste | Forme | La dictée demande le réseau ; l'écran le dit, micro grisé. (60) | **Demande une décision de Reda** |

## Rejoué en premier
| Demande | Sort | Preuve |
|---|---|---|
| Photo tout juste prise : vraie vignette | RÉGLÉ : image visible tout de suite, en réseau lent comme hors ligne ; elle s'ouvre en grand pendant l'envoi | 10, 11, 12, 20a, 20, 21 |
| Photo tout juste prise : comptée | PARTIEL : dite « 1 à envoyer », pas dans « sur 6 » | 14 |
| Case refusée 500, depuis la carte | RÉGLÉ : vide en moins de 0,1 s, 6/11, « 1 en échec », motif écrit, encore là 15 s après | 52, 53 |
| Case refusée 500, depuis la feuille | RÉGLÉ : case vide, phrase sous la ligne, « 1 en échec » en fermant | 59b, 59d |
| Case refusée avec motif (400) | RÉGLÉ : « Étape verrouillée par le responsable. », case vide | 58 |
| Cocher hors ligne | RÉGLÉ : un seul message, « Hors ligne — enregistré, synchro au retour du réseau. » ; 7/11, « 1 à envoyer » ; parti seul au retour du réseau (0,6 s dans un essai, 1,8 s dans l'autre) | 60 |

## Sort des points du tour 7
| Point | Sort |
|---|---|
| T5-TOIT-3 | Image RÉGLÉE, compte PARTIEL |
| T6-TOIT-1 | RÉGLÉ |
| T6-TOIT-2 | RÉGLÉ en cochant ; reste au retour de « Ma journée » |
| T7-TOIT-1 (« gardien 900 DH » dans les horaires) | À vérifier : la base repart à neuf, le champ est vide, rien à voir à l'écran (30) |
| T5-TOIT-4 | Inchangé, décision de Reda |
| T5-TOIT-1, -2, -5, -6 | Tiennent dans ce qui a été rejoué : départ, consignes, signature ralentie (« 1 à envoyer » jusqu'au bout), aucun bouton éteint pendant l'envoi |

## Mesures, étape 3 (réel / maquette)
Carte y 212/213, h 410/410 ; ligne d'arrivée y 104, h 100 ; étapes à venir y 630, h 102 ; pied y 740, h 104 ; page 844 sur 844.

## Tâche ACHT1407 : TENUE À L'ÉCRAN
Tuiles, deux points suivants, numéros de série, ligne d'arrivée et étapes à venir présents, à la place de la maquette.

## Bon, à ne pas casser
- La vignette immédiate, son étiquette « à envoyer », et la photo ouvrable avant d'être partie.
- La case refusée qui revient, avec « 1 en échec », le motif, « Synchroniser » et « Abandonner ».
- Photo refusée : « Photo refusée : Fichier trop lourd. », tuile rendue à « suivante » (43).
- Douze consignes cochées et signées, relues après rechargement (05).
- Journée terminée : étapes repliées, heure du geste, « Voir le bilan du jour » (90).

## Observation, non comptée
Le bandeau de détail d'un échec descend la carte de 119 à 141 px ; « Scanner » passe alors sous le pied (52).

## Pas essayé
Signature du client (interdite) ; vraie caméra, lecteur de codes et voix ; « Abandonner » un envoi en échec ; téléphone avec application installée (la pile n'a pas de service worker).

## Changé dans la base (chantier 73, intervention 4)
- Accord GPS de `rev_technicien` ; 12 consignes cochées et signées par Hamza Chef.
- 4 photos demandées ajoutées : toiture avant, tableau avant, toiture après, onduleur.
- « Coffret DC » cochée puis décochée plusieurs fois ; check-list revenue à 6 sur 11.
- Rapports d'erreur créés seuls par l'application pendant mes coupures. Rien de supprimé.
