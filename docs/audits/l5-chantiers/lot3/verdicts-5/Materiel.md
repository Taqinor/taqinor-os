# Matériel — verdict du tour 5 (relecteur neuf)

Écran `/chantiers/materiel`, pile 5261/8051, sha servi `5ff2fc037`, horloge figée au jeudi 24/12/2026 10:30 (Casablanca).
Captures : `../preuve-5/Materiel-*.png`. « Rejeu » = réponse du serveur modifiée dans le navigateur, écran réel, base intacte.

## Verdict : PROCHE

À 1440×900, la forme est celle de la maquette (en-tête, rail, tuiles, liste, colonnes, boutons à 2 px près, page sans
défilement ; `Materiel-cote-a-cote.png`, `Materiel-cote-a-cote-un-chargement.png`). Plus aucun écart majeur.
Il reste des écarts moyens d'usage : prestations comptées comme des articles, blocs coupés avec deux chargements,
pastilles qui débordent avec sept jours de pose, « Ma journée » qui contredit la page.

## Sort des points du tour 4 : 8 RÉGLÉ, 1 PARTIEL, 2 NON FAIT, 0 RÉGRESSION

| Id | Sort | Vu à l'écran | Preuve |
|---|---|---|---|
| M1 | RÉGLÉ | La page s'ouvre pour le Commercial (« À charger demain matin » seul, aucun montant) et pour l'Admin. des ventes. Restes mineurs : r1 et r2. | `rev_commercial`, `rev_adminventes` |
| m1 | RÉGLÉ | Pose Fassi mise au 25 : coffret AC et câble (stock 0) sortent de la liste à charger et passent sous « Manquant » en rouge ; tableau séparé « Manquant, pas en stock » sur l'imprimé ; idem Technicien à 1440 et 390 (écran). | `a-charger`, `rev_technicien-a-charger`, `rev_technicien-390-a-charger` |
| m2 | **NON FAIT** | Installation et Transport sont toujours comptés et chargés, voir E1. | `reel`, `a-charger`, `materiel-du-chantier` |
| m3 | RÉGLÉ | onduleur 8 chantiers, panneau 9, pompe 1, crochet 1, structures 6, coffret 6. | mesures `r*.json` |
| m4 | **PARTIEL** | Le bouton d'impression est entier (820–864, carte finie à 884) ; mais le contenu au-dessus est coupé, voir E2. | `a-charger`, `1366-a-charger` |
| m5 | RÉGLÉ | Bennani : « Complet, déjà sorti du stock ». | `reel` |
| m6 | RÉGLÉ | À 1024, « 96 / 222 posés · 43 % » entier ; pas de défilement horizontal à 1024, 1180, 1366. | `1024-entier` |
| f1 | RÉGLÉ | « Kasbah », « connecteurs » : le groupe « Déjà sur le chantier » s'affiche, sans faux « Aucun chantier ». | mesures |
| f2 | RÉGLÉ | « 12 panneaux mono 550W ». | `a-charger` |
| f3 | RÉGLÉ | Demande du chantier : pastille « Demande », « Voir la demande » l'ouvre, et elle paraît dans « À commander ». | `demande-bas`, `voir-la-demande` |
| f4 | **NON FAIT** | Riad Fassi n'affiche pas « · électricité … » alors qu'un raccordement est posé le 27. Voir r3. | `reel` |

## Ce qui sépare de FIDÈLE

### Moyens
| Id | Écart | Preuve | Fermable |
|---|---|---|---|
| E1 | **Les prestations comptent comme des articles.** Fassi 4/6 (attendu 3/5), Omar Tazi 10/10 (8 biens), Bennani et Idrissi 6/6 (5 biens), Nour 5/5 (4), El Amrani 4/4 (3). « 1 installation et mise en service » est à charger, à l'écran et sur le papier ; « Installation déjà sorti : 1 × 1 » dans « Matériel du chantier ». Cause probable : produits rangés en catégorie de type « accessoire », qui l'emporte sur le nom. | `a-charger`, `technicien-390-liste`, `cote-a-cote-un-chargement` | par le code |
| E2 | **Deux chargements : les blocs de droite cachent du contenu sans l'indiquer.** À 1440 la dernière ligne de « Manquant » est coupée ; à 1366×768, 81 px visibles sur 235, tout le chargement Riad Fassi est invisible ; « À commander maintenant » n'y montre plus que la moitié d'un article sur deux. | `a-charger`, `1366-a-charger` | par le code |
| E3 | **Sept jours de pose à 1440 : les pastilles débordent.** Date sur deux lignes, texte sorti de la pastille en haut et en bas, « manque » par-dessus le bord. La carte s'appelle pourtant « 7 prochains jours ». Même défaut à 1024 dès six jours. | `demande-bas` (réel), `rejeu-7-jours`, `1024` | par le code |
| E4 | **« Ma journée » contredit Matériel** (écran voisin). Équipe avec deux poses le 25 : « À charger demain matin : Rien, tout est déjà sorti », alors que Matériel lui demande 12 panneaux, un onduleur et un kit. | `ma-journee-390`, `rev_technicien-390-a-charger` | par le code |

### Mineurs (n'empêcheraient pas FIDÈLE seuls)
| Id | Écart | Fermable |
|---|---|---|
| r1 | Commercial : « Aucune équipe ne sort demain. » est faux, l'Équipe Hamza sort le 25 ; dire « aucun de vos chantiers ». | par le code |
| r2 | Admin. des ventes : un refus 403 sur `installations/equipes/` et une erreur console à l'ouverture. | par le code |
| r3 | Riad Fassi sans la mention « · électricité … » (f4 du tour 4). | par le code |
| r4 | « Donner des nouvelles » (Ferme) ne cite pas la livraison du 27. | par le code |
| r5 | À 1024, grand blanc sous les lignes sans bouton (page de 1960 px). | par le code |
| r6 | « Voir la demande » : titre collé au bord haut de la fenêtre (écran Demandes d'achat). | par le code |

Aucune ligne ne demande une décision de Reda. « Nouveau chantier » absent : gardé (D-CHL5-12), non compté.

## ACHT1403 : NON TENUE À L'ÉCRAN
Partie non remplie du « fini quand » : le relecteur neuf doit juger FIDÈLE, ou PROCHE sans écart nommé. Il reste E1 à E4,
dont le bloc « À charger » AVEC articles (E2), cité dans « À regarder ». Tenus : page 1440×900 sans défilement,
marges des fenêtres (21 px), titres non coupés, lien vers la fiche, sous-titre après filtre, Ctrl K, titre d'onglet.

## À ne pas casser
Forme à 1440 ; séparation « Manquant » à l'écran et sur l'imprimé 1440 ; recherche par article ; réduction Technicien et
Commercial sans montant ; circuit « Voir la demande » ; fenêtre de commande qui se ferme sans rien créer ; 0 erreur console et
0 refus pour demo_admin, Directeur, Responsable, Technicien, Commercial.

## À vérifier (non vu)
- Catalogue réel : les prestations y sont-elles rangées comme dans les données d'essai ?
- « Liste limitée à 60 » (pas assez de chantiers) ; bouton « Liste de chargement » par ligne (aucune ligne ne l'appelle aujourd'hui).
- « Ma journée » annonçant un article manquant quand l'équipe n'a qu'une pose.
- Impression depuis un vrai téléphone. À la largeur 390, la feuille est complète (média d'impression et PDF `b390.pdf`). Rendue en
  A4 depuis 390, elle sort vide (« Chargement du matériel des chantiers… », `chargement-technicien-390.pdf`) : le passage à la largeur
  du papier fait basculer la page en mise en page bureau, qui se recharge. Peut venir de mon outil : non retenu comme écart.
- « Chantier : — » à l'ouverture de « Voir la demande » : peut-être un simple délai de chargement.

## Changé dans la base
- Pose de Riad Fassi 26 → 25 → 26 par le Planning (remise, relue) ; les lignes de journal restent.
- Deux demandes d'achat d'essai, DA-202612-0001 et DA-202612-0002, toutes deux « refusée » ; elles restent dans la liste.
- Appels automatiques de l'application (suivi d'usage, appareils d'équipe).
