# Sur le toit (téléphone, 390×844) : verdict du tour 7 (relecteur neuf)

Pile locale 5261/8051, tête servie ff56ad77f1 (empreinte de l'index vérifiée), profil `rev_technicien`, intervention 4 (Usine Atlas Plast, chantier 73), 24/12/2026, 12:31 à 12:49.
Maquette : `maquettes/captures/TelIntervention.png`. Captures : `lot3/preuve-7/TelToitFin-NN-*.png` (cité « NN »), planche `TelToitFin-toit-cote-a-cote.png`.

## À lire d'abord
**Les correctifs à contre-vérifier ne sont pas dans la tête servie.** f5e5464456 (T5-TOIT-3, T6-TOIT-1, T6-TOIT-2) n'est pas un ancêtre de ff56ad77f1 ; il est dans la branche (ac56cf9988). Les « NON FAIT » ci-dessous décrivent ce que la pile montre, pas ce correctif, qui reste à juger sur une pile rebâtie.

## Verdict : PROCHE
La forme est tenue (1 px d'écart au plus sur l'étape 3, tout tient sans défiler). Aucun point majeur. Deux points moyens restent à l'écran.

## Ce qui sépare de FIDÈLE

| Id | Gravité | Écart | Fermable |
|---|---|---|---|
| T5-TOIT-3 | Moyen | La photo tout juste prise s'affiche en tuile bleu nuit sans image, et n'est pas comptée (« 1 à envoyer · 0 sur 6 »), 13 à 18 s en réseau lent et tant que le réseau manque. La toucher dit « son image ne s'affiche pas ». Maquette : vraie vignette, comptée (4 sur 6). Vu sur 4 photos. (10, 11, 12, 20, 21, 14) | Par le code (f5e5464456, non servi) |
| T6-TOIT-1 | Moyen | Une case refusée par le serveur (500) depuis la carte reste dorée plus de 16 s, pastille « Tout est envoyé ». Les messages partent en 5 à 9 s ; retoucher la case la décoche sans renvoyer. Le compte reste, lui, à 6/11, et la case est vide après rechargement. Avec un refus motivé (400) : motif lisible, montré en double, case encore dorée. (51, 56, 57, 58) | Par le code (f5e5464456, non servi) |
| T6-TOIT-2, reste | Forme | Hors ligne, cocher une case dit à la fois « Hors ligne — enregistré, synchro au retour du réseau. » et, derrière, « Connexion perdue. Vérifiez le réseau, puis réessayez. ». (60) | Par le code |
| T7-TOIT-1, nouveau | Forme | Feuille « Arrivée », bloc « Accès au site » : la ligne « Horaires » montre « gardien 900 DH » au technicien, alors que la ligne d'accès juste dessous masque les siens (« [montant réservé au bureau] »). Le texte vient d'un essai d'un autre relecteur ; le champ n'est pas masqué. (30) | Par le code, si la règle vaut aussi pour les horaires |
| T5-TOIT-4, reste | Forme | La dictée demande le réseau. L'écran le dit : « Tout est gardé. La dictée demande le réseau. » (60) | **Demande une décision de Reda** |

## Contre-vérifications du tour 7
| Demande | Sort |
|---|---|
| (a) Photo tout juste prise : vraie vignette, comptée | NON FAIT à l'écran |
| (b) Case refusée 500 : elle revient, motif lisible, pas de « Tout est envoyé » | NON FAIT depuis la carte. Depuis la feuille « Check-list », c'est bon : case vide, « Impossible d'enregistrer cette étape. Réessayez. » (59) |

## Sort des points du tour 6
| Point | Sort | Preuve |
|---|---|---|
| T5-TOIT-3 | NON FAIT | 10 à 21, 14 |
| T6-TOIT-1 | NON FAIT | 51, 56, 57, 58 |
| T6-TOIT-2 | PARTIEL : revenir de « Ma journée » hors ligne n'affiche plus rien sur le toit (6 s surveillées) ; le message revient en cochant | 28a, 28, 60 |
| T5-TOIT-4 | inchangé, décision de Reda | 60 |
| T5-TOIT-1, -2, -5, -6 | tiennent dans ce qui a été rejoué : départ, consignes, signature ralentie (« 1 à envoyer » pendant 3 s), aucun bouton éteint pendant l'envoi lent | 01.log, 10 à 12 |

Aucune régression vue.

## Mesures, étape 3 (réel / maquette)
Carte y 212/213, h 410/410 ; tuiles y 282 et 350 / 283 et 351, h 62 ; cases y 450 et 502 / 451 et 503, h 48 ; pied y 740, h 104 ; bouton photo h 56 ; page 844 sur 844.

## Tâche ACHT1407 : TENUE À L'ÉCRAN, avec une réserve
Tuiles, deux points suivants, séries, ligne d'arrivée, étapes à venir : présents. Réserve inchangée : T5-TOIT-3.

## Bon, à ne pas casser
- Une photo ou une case faite hors ligne part seule en 1 à 3 s au retour du réseau. Refusée 500 à ce moment, la case reste « 1 à envoyer », puis repart seule (61, 62).
- Photo refusée : « Photo refusée : Fichier trop lourd. », tuile rendue à « suivante », pastille « 1 en échec », lien vers le détail (43).
- Consigne de sécurité refusée : la case revient, le motif se lit.
- Journée terminée : étapes repliées, « Voir le bilan du jour ».

## Pas essayé, ou à vérifier
- Signature du client : interdite. Vraie caméra, code-barres, vraie voix : impossibles ici.
- `rev_technicien2` : arrêté à l'accord GPS, non donné.
- En arrivant hors ligne sur « Ma journée », « Connexion perdue… » couvre la carte du chantier (27) : écran d'un autre relecteur.
