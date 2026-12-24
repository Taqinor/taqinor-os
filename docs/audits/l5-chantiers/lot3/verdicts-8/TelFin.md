# Fin de journée (téléphone, 390×844) : verdict du tour 8 (relecteur neuf)

Même pile (tête servie 6fbe5d202), même profil et même intervention que `TelToit.md`, 24/12/2026, 13:56 à 14:01.
Maquette : `maquettes/captures/TelPhotos.png`. Captures : `lot3/preuve-8/TelToitFin-NN-*.png`, planche `TelToitFin-fin-cote-a-cote.png`.

## Verdict : PROCHE
La forme est tenue, aucun point majeur. **Un seul point moyen reste, le même qu'au tour 7** : l'alerte réseau après une fin de journée hors ligne. L'écran « Fin de journée » lui-même n'a plus d'écart.

## Ce qui sépare de FIDÈLE

| Id | Gravité | Écart | Fermable |
|---|---|---|---|
| T4-FIN-2, reste | Moyen | Journée terminée hors ligne, puis « Retour » : « Ma journée » affiche « Connexion perdue. Vérifiez le réseau, puis réessayez. » à la place exacte de « Usine Atlas Plast : journée terminée ». Le technicien peut croire sa fin de journée perdue. **Durée depuis le geste « Retour » : 4,9 s (essai 3), 4,4 s (essai 1)**, contre 4,7 s au tour 7 : inchangé. Même message, 4,3 s, après une case cochée hors ligne. Le correctif annoncé « après un geste gardé » ne se voit donc pas sur « Ma journée ». (83, 84, 72 ; 27) | Par le code |

## Rejoué en premier : mot relu qui cite « 900 DH »
**RÉGLÉ, tient.** Avant l'envoi, le technicien relit ses mots exacts, « 900 DH » compris, même après être sorti et revenu ; après l'envoi, « [montant réservé au bureau] » (71, 74, 76 ; 80, 85b, 82). Avec un mot précédent existant, il relit toujours le sien. Un seul exemplaire de chaque mot au journal.
Pour les essais 2 et 3, la fin déjà notée était masquée dans le navigateur, faute de pouvoir terminer deux fois.

## Sort des points du tour 7
| Point | Sort | Preuve |
|---|---|---|
| T4-FIN-2, reste | NON FAIT : même message, même durée | 83, 72 |
| T5-FIN-1 | RÉGLÉ : le refus s'écrit sous le mot et sous la carte ; titre, texte et « Dicter » restent visibles, encore 10 s après | 66, 67 |
| T4-FIN-3 | RÉGLÉ : « Gardé sur le téléphone, envoyé au retour du réseau. » et le mot sur trois lignes se lisent en entier, plus rien ne les couvre | 71, 80, 85b |
| T6-FIN-1 | RÉGLÉ, tient | 76, 82 |
| T4-FIN-1, -4, -5, -6, -7 | Tiennent | 62 à 65, 75 |

Aucune régression, aucun point nouveau.

## Mesures (réel / maquette)
Aujourd'hui y 78, h 196 ; Pour le client y 282, h 238 ; Un mot y 528, h 112 ; bandeau y 650 / 648 ; pied y 720, h 124. Page 844 sur 844 avant de terminer.

## Tâche ACHT1408 : TENUE À L'ÉCRAN
Trois photos numérotées, quatrième refusée (« Au plus 3 photos pour le client : retirez-en une d'abord. »), bilan en texte, tiret devant ce qui n'est pas fait, mot et fin de journée relus au rechargement.

## Bon, à ne pas casser
- « Terminer » hors ligne ne s'annonce pas comme un échec ; tout part seul en moins d'une seconde au retour du réseau, avec l'heure du geste (13:59:23).
- Fin refusée par le serveur : le mot écrit reste, rien n'est noté au serveur, une phrase dit ce qui manque.
- « Votre choix de 2 photos partira dès qu'il y a du réseau. », parti seul (64).
- La fenêtre de confirmation dit ce qui va se passer, y compris sans réseau (65).

## Pas essayé, ou à vérifier
- À vérifier sur une version installée : « Retour » sans réseau quand « Ma journée » n'a pas encore été ouverte. Ici, page d'erreur en anglais (73) ; la pile n'a pas de service worker : pas compté.
- Ce que l'équipe du lendemain et le bureau lisent du mot ; vraie dictée ; fin au dernier jour ; signature du client (interdite).

## Changé dans la base (chantier 73, intervention 4)
- 2 photos choisies pour le client (onduleur, toiture après), laissées.
- Fin de journée notée (heure finale 13:59:23) ; 3 mots « Relecture T8, essai 1, 2, 3 » au journal.
- Rapports d'erreur créés seuls par l'application pendant mes coupures. Pour le reste, voir `TelToit.md`.
