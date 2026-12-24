# Matériel — verdict du tour 7 (relecteur neuf)

Écran `/chantiers/materiel`, pile 5261/8051, sha servi `ff56ad77f`, jeudi 24/12/2026.
Captures : `../preuve-7/Materiel-*.png`. « Rejeu » = réponse du serveur modifiée ou retardée dans le navigateur, écran réel, base intacte.

## Verdict : PROCHE

À 1440×900 la forme est celle de la maquette : rejouée avec les données de la maquette, chaque texte retrouvé est à 4 px près,
même taille, même graisse ; page sans défilement (`cote-a-cote-rejeu`, `reel`). Aucun écart majeur.
Les deux écarts moyens du tour 6, qui étaient les deux contre-vérifications de ce tour, sont toujours là. Un troisième s'ajoute :
Matériel contredit le Planning sur Villa Idrissi.

## Sort des 9 points ouverts au tour 6 : 4 RÉGLÉ, 4 NON FAIT, 1 NON ESSAYÉ, 0 RÉGRESSION

| Id | Sort | Vu à l'écran | Preuve |
|---|---|---|---|
| T6-1 « Dim 27 » (moyen) | **NON FAIT** | Toujours « Dim 27 ✓ prêt », « 4 prêts et 2 avec un manque ». Le Planning montre ce jour-là « Riad Fassi · Raccordement · 2 manquent ». | `reel`, `planning-dim27` |
| T6-2 « Ma journée » (moyen) | **NON FAIT** | Pose Fassi au 25 : « À charger : 12 panneaux mono 550W, 1 onduleur hybride 5kW et 3 autres ». Deux de ces « 3 autres » sont à stock 0. | `ma-journee-1440`, `ma-journee-390`, `rev_technicien-a-charger` |
| T6-3 recherche | **NON FAIT** | « installation » rend toujours les 11 chantiers ; « transport » rend Omar Tazi, par une prestation qu'aucune liste ne montre. | `recherche-installation` |
| T6-4 imprimé | RÉGLÉ | « Manquant, pas en stock » est aligné à gauche, comme un titre de partie. | `impression-a-charger` |
| T6-5 Riad Fassi demain | RÉGLÉ | « Demain ven. 25 · Riad Fassi — Fès » a sa ligne, à côté d'Usine Atlas Plast, à 1440 et à 390. | `ma-journee-1440`, `ma-journee-390` |
| r3 électricité | **NON FAIT** | Riad Fassi sans « · électricité … » alors que son raccordement est le 27. L'écran sait l'afficher quand le serveur la donne. | `reel`, `rejeu-maquette` |
| r4 nouvelles | RÉGLÉ | « La livraison du matériel attendu est prévue le dimanche 27 décembre. » Rien envoyé. | `nouvelles` |
| r5 à 1024 | RÉGLÉ | Lignes de 107 à 144 px (164 au tour 6), page de 1726 px (2284), plus de grand blanc. | `1024` |
| r6 « Voir la demande » | NON ESSAYÉ | Aucune demande du chantier sur la base ; en créer une ne se retire pas. | |

## Contre-vérifications
- « Dim 27 » ne dit plus « prêt » : **NON TENU** (T6-1).
- « Ma journée » du Technicien, jamais d'article à stock 0 « à charger » : **NON TENU** (T6-2).
- Article à stock 0 sur Matériel : jamais « à charger », toujours sous « Manquant », à l'écran (bureau 1440 ; Technicien 1440 et 390) et sur l'imprimé. OK.
- Commercial : la page s'ouvre, bloc « À charger demain matin » seul, aucun montant. OK (`rev_commercial`).
- Prestations non comptées : Fassi 3/5, Omar Tazi 8/8, Bennani et Idrissi 5/5, Nour 4/4, El Amrani 3/3. OK.
- Chantiers 81 et 82 : « Nomenclature vide : à renseigner », absents de « En attente de livraison ». OK.

## Ce qui sépare de FIDÈLE

### Moyens
| Id | Écart | Attendu | Preuve | Fermable |
|---|---|---|---|---|
| T6-1 | **« Dim 27 ✓ prêt » alors que 2 articles manquent ce jour-là.** La maquette marque « manque » le jour d'électricité de Riad Fassi. Cause lue dans le code, inchangé depuis le tour 6 : seuls les jours de pose sont comptés. | « manque » le 27 ; « 3 prêts et 3 avec un manque ». | `reel`, `planning-dim27` | par le code (serveur) |
| T6-2 | **« Ma journée » compte des articles absents du dépôt dans « à charger ».** Le survol cite « 1 coffret AC 25 A, 20 câbles solaire 6 mm² (au mètre) », tous deux à stock 0. Rien ne dit qu'ils manquent. « Voir la liste » mène à Matériel, qui dit 3 à charger et 2 manquants. | « et 1 autre », avec « 2 manquants ». | `ma-journee-1440`, `rev_technicien-a-charger` | par le code (écran « Ma journée » : la donnée arrive déjà marquée « manquant ») |
| T7-2 (nouveau) | **Matériel et Planning se contredisent sur Villa Idrissi.** Planning : « À placer, prêts à poser, sans date », « Prête : matériel et acompte en règle ». Matériel : « Complet, attend le dossier réseau (loi 82-21) », sans bouton. La maquette donne à ce même chantier « prêt à poser dès qu'une date est fixée » et « Fixer la date ». La règle du Planning a changé à ce tour (PLA6-M2), pas celle de Matériel. | Même réponse sur les deux écrans, et « Fixer la date » si la pose peut être placée. | `planning-dim27`, `reel`, `rejeu-fixer-date` | par le code si la règle du Planning tient. La règle elle-même (le dossier 82-21 empêche-t-il de fixer une date ?) **demande une décision de Reda**, déjà posée au tour 6 dans `verdicts-6/Planning.md` |

### Mineurs (n'empêcheraient pas FIDÈLE seuls)
| Id | Écart | Fermable |
|---|---|---|
| r3 | Voir le tableau du sort. | par le code (serveur) |
| T6-3 | Voir le tableau du sort. | par le code (serveur) |
| T7-1 (nouveau) | **« Hors ligne » alors que le réseau marche.** Si le serveur met plus de 20 s, l'écran reste vide avec « Hors ligne : le matériel se charge avec le réseau. Il s'affichera dès qu'il revient. » Il ne revient pas seul : encore vide à 55 s, un seul appel fait. Vu une fois sans rejeu, pile chargée, puis reproduit en retardant la réponse de 25 s (`rejeu-serveur-lent`). Attendu : dire que le serveur est lent, et réessayer seul ou ne pas le promettre. | par le code |

« Nouveau chantier » absent : gardé (D-CHL5-12), non compté.

## ACHT1403 : NON TENUE À L'ÉCRAN
« Fini quand » demande FIDÈLE, ou PROCHE sans écart nommé. Il reste T6-1, T6-2 et T7-2.

## À ne pas casser
Forme à 1440 ; sept pastilles entières à 1440 et 1024 (rejeu) ; « Manquant » séparé à l'écran et sur l'imprimé ; étiquettes « 1 de plus » ;
lignes resserrées à 1024 ; message de nouvelles avec la date de livraison ; comptes sans prestations ; vues réduites du Technicien et du
Commercial, sans montant ; fenêtre de commande (marges de 21 px) qui se ferme sans rien créer ; Ctrl K ;
0 erreur console et 0 refus à l'ouverture pour les 7 profils.

## À vérifier (non prouvé)
- r6, « Voir la demande », et le circuit complet de demande.
- Impression depuis un vrai téléphone (l'imprimé a été vu en rendu d'impression du navigateur).
- Lenteur : l'appel de la page a pris de 3,8 à 17,6 s, une fois plus de 20 s, avec d'autres relecteurs sur la pile. À mesurer sur une pile au repos.
- « Fixer la date » : bouton vu en rejeu seulement, non cliqué.

## Ce que j'ai changé dans la base
- Riad Fassi (chantier 70) : pose déplacée par le Planning du 26 au 25/12, puis remise au 26/12. Relu : pose 26/12, raccordement 27/12,
  `date_pose_fin_prevue` 27/12, comme avant. Il reste les lignes de journal et, sans doute, le compteur de reports (non relu).
- Rien d'autre sur les chantiers : aucune commande, aucun message envoyé, aucune annulation ni suppression.
