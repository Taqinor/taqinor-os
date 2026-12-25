# Fin de journée (téléphone, 390×844) : verdict du tour 7 (relecteur neuf)

Même pile (tête servie ff56ad77f1), même profil et même intervention que `TelToit.md`, 24/12/2026, 12:41 à 12:52.
Maquette : `maquettes/captures/TelPhotos.png`. Captures : `lot3/preuve-7/TelToitFin-NN-*.png`, planche `TelToitFin-fin-cote-a-cote.png`.

## À lire d'abord
31412f66ce (T6-FIN-1, T5-FIN-1, T4-FIN-3) **n'est pas dans la tête servie**. T5-FIN-1 et T4-FIN-3 sont donc à rejuger sur une pile rebâtie. T6-FIN-1 est déjà bon sans lui dans les cas rejoués.

## Verdict : PROCHE
La forme est tenue. Aucun point majeur. Un point moyen reste : l'alerte réseau après une fin de journée hors ligne.

## Ce qui sépare de FIDÈLE

| Id | Gravité | Écart | Fermable |
|---|---|---|---|
| T4-FIN-2, reste | Moyen | Journée terminée hors ligne, puis « Retour » : « Ma journée » affiche « Connexion perdue. Vérifiez le réseau, puis réessayez. » pendant 4,7 s, à la place exacte de « Usine Atlas Plast : journée terminée ». Le technicien peut croire que sa fin de journée est perdue. Rouvrir « Fin de journée » ne le montre plus. (83, 84) | Par le code (le message semble venir du cadre de l'ERP, pas de l'écran) |
| T5-FIN-1 | Forme | Refus du serveur : la phrase rouge est juste, mais couvre la carte « Un mot pour demain » (titre coupé, champ et « Dicter » cachés), encore 10 s après. (66, 67) | Par le code (31412f66ce, non servi) |
| T4-FIN-3 | Forme | Journée terminée hors ligne : le bandeau cache « Gardé sur le téléphone… » et, si le mot tient sur trois lignes, la fin du mot lui-même. En défilant, on la retrouve. (71, 80) | Par le code (31412f66ce, non servi) |

## Contre-vérification du tour 7 (c) : un mot qui cite « 900 DH »
**RÉGLÉ**, deux essais hors ligne.
- Premier mot de la journée (essai 1) : avant l'envoi, le technicien relit « 900 DH » ; après, « … le gardien a avancé [montant réservé au bureau] pour le sable. » (71, 75, 76).
- Un mot précédent existant (essai 3 après essai 2) : il relit bien le sien, jamais le précédent, avant l'envoi, après, et à la réouverture (80, 85b, 81, 82).
- Un seul exemplaire de chaque mot au journal. Le journal lu avec le compte du responsable garde « 900 DH » (lecture par le serveur, pas à l'écran).
- Pour les essais 2 et 3, la fin déjà notée était masquée dans le navigateur, faute de pouvoir terminer deux fois.

## Sort des points du tour 6
| Point | Sort | Preuve |
|---|---|---|
| T4-FIN-2, reste | PARTIEL : 4,7 s au lieu d'environ 9 s, plus rien à la réouverture | 83, 84, 85b |
| T6-FIN-1 | RÉGLÉ | 75, 76, 81, 82 |
| T5-FIN-1, reste | NON FAIT | 66, 67 |
| T4-FIN-3, reste | NON FAIT | 71, 80 |
| T4-FIN-1, -4, -5, -6, -7 | tiennent | 62 à 65, 75, 85b |

Aucune régression, aucun point nouveau.

## Mesures (réel / maquette)
Aujourd'hui y 78, h 196 ; Pour le client y 282, h 238 ; Un mot y 528, h 112 ; bandeau y 646 à 650 / 648 ; pied y 720, h 124. Page 844 sur 844 avant de terminer.

## Tâche ACHT1408 : TENUE À L'ÉCRAN
Trois photos numérotées, quatrième refusée avec une phrase claire, bilan en texte, tiret devant ce qui n'est pas fait, choix, mot et fin de journée relus au rechargement.

## Bon, à ne pas casser
- « Terminer » hors ligne ne s'annonce pas comme un échec ; tout part seul en 3 à 4 s au retour du réseau, avec l'heure du geste (12:43:40).
- Fin refusée par le serveur : le mot écrit reste, « Le mot pour demain partira avec « Terminer la journée ». », rien n'est noté au serveur.
- « Votre choix de 2 photos partira dès qu'il y a du réseau. », parti seul en moins d'une seconde (64).

## Pas essayé, ou à vérifier
- À vérifier sur une version installée : « Fin de journée » ouverte directement, puis « Retour » sans réseau. Ici, page d'erreur en anglais, qui reste au retour du réseau (90, 91). La pile n'a pas de service worker : pas compté.
- Ce que l'équipe du lendemain lit du mot, à l'écran ; écran du bureau pas ouvert (adresse essayée inexistante, 95).
- Vraie dictée, fin au dernier jour, signature du client (interdite).

## Changé dans la base (chantier 73, intervention 4)
- Accord GPS de `rev_technicien` ; 12 consignes cochées et signées par Hamza Chef.
- 4 photos demandées ajoutées (toiture avant, tableau avant, toiture après, onduleur).
- « Coffret DC » : cochée puis décochée, deux fois ; check-list revenue à 6 sur 11.
- 2 photos choisies pour le client (onduleur, toiture après), laissées.
- Fin de journée notée (heure finale 12:46:39) ; 3 mots « Relecture T7, essai 1, 2, 3 » au journal.
- Rapports d'erreur créés seuls par l'application pendant mes coupures.
