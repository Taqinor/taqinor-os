# Relecture neuve (fid8) : fidélité des dix écrans Chantiers à leurs maquettes

Tête jugée : 529caca2dd, pile 127.0.0.1:5261, semis au 26/12/2026.
Méthode : même taille que la maquette, côte à côte (`cap/cote-<Écran>.png`, maquette puis produit), textes et positions en px
(`cap/*-mesures.txt`). D'abord le semis réel (`cap/<Écran>-reel.png`), puis les données de la maquette injectées dans mon navigateur
(`cap/sim-<Écran>.png`), toute requête autre que GET retenue. [C] = fermable par le code seul ; [D] = demande un choix du fondateur.

## Décompte : 6 FIDÈLE, 4 PROCHE, 0 ÉLOIGNÉ, 0 ABSENT
Semis réel : dix écrans et sept pages client ouverts, aucun 4xx/5xx, aucune erreur de console, aucun débordement de page (900 / 820 / 844).

| Écran | Verdict |
|---|---|
| Aujourd'hui | PROCHE |
| Chantiers | FIDÈLE |
| Matériel | FIDÈLE |
| Planning | PROCHE |
| Fiche | PROCHE |
| Réception | PROCHE |
| Ma journée | FIDÈLE |
| Sur le toit | FIDÈLE |
| Fin de journée | FIDÈLE |
| Page du client | FIDÈLE |

## Aujourd'hui : PROCHE (structure et positions identiques, ±1 px)
- [C] « Équipe Youssef en congé jusqu'à vendredi 25 au moins » (2 lignes) ; maquette « Équipe Youssef en congé ».
- [C] « électricité à revoir (Riad Fassi). » ; maquette « l'électricité du Riad Fassi est à revoir. » (phrase servie ; forme prise de l'exemple de contrat).
- [C] « acompte reçu, date de pose à fixer » ; maquette « date à fixer » (phrase servie, même réserve).
- [D] « 3 étapes atteintes, pas encore payées » ; maquette « pas encore facturées ». Le serveur compte les étapes dues et non payées, facturées ou non : changer le mot seul serait faux, il faut changer ce qui est compté.
- À vérifier : « Rien d'autre ne demande votre attention. » n'est vu ni sur le semis ni en injection ; le code ne l'écrit que si rien d'autre n'attend.
- Non compté, suite de la décision 78 : la ligne « À encaisser » et donc « 4 chantiers, du plus urgent… ».

## Chantiers : FIDÈLE
- Seul reste : « Prêt à poser, date / à fixer » coupé au milieu du groupe (retour à la ligne, [C] mineur).

## Matériel : FIDÈLE
- Restes mineurs : « 3 crochets de toit demandés par l'équipe ce matin » sur 2 lignes (vrai nom, décision 80) ; pictogrammes camion, panier, imprimante 1 à 3 px plus grands [C].

## Planning : PROCHE (l'écran qui garde le plus d'écarts)
[C]
- La carte « Proposé ici » couvre les seuls jours de la pose (jeudi, 122 px) ; la maquette la dessine jusqu'au vendredi, jour de l'électricité liée. Le compte suit : « 3 avec Riad Fassi » contre « 4 avec le Riad Fassi ».
- Panneau de conflit : « Décaler Riad Fassi au jeudi 24 décembre avec Karim Bennis (Équipe Karim)… Déplace aussi son raccordement du mar. 22 au ven. 25. » contre « …à jeudi 24 et vendredi 25 avec l'Équipe Karim… » ; marge intérieure 18 px contre 22.
- Météo : cases vides les jours sans chantier (ven. 25, sam. 26), six ciels dans la maquette ; jeudi coupé « Soleil · 18° · Ca… » dès que deux villes sont servies.
- « · jours 1 à 2 » ajouté sur les cartes de plusieurs jours (une ligne de plus).
- « congé jusqu'au ven. 25 » sous l'Équipe Youssef ; « 3 poseurs » gardé au-dessus de « véhicule au garage » ; « Toute l'équipe » sous « Véhicule au garage ».
- « 1 prêt à poser, sans date » contre « prêts à poser, sans date » ; « est en règle » contre « est commandé ».
- Hauteur des rangées 206 / 190 / 191 px contre 195 partout.
[D]
- « Autres vues » en tête ; bouton calendrier sur les cartes ; « Retirer » sur les indisponibilités ; « Valider » sur la proposition ; « Glissez ici une pose de la grille pour lui retirer sa date. » ; cinquième légende « Conflit ».
- « Le client sera prévenu. » absent (l'écrire engage un envoi).

## Fiche : PROCHE
[C]
- Bandeau haut 195 px contre 188 quand le motif de la prochaine action tient sur 2 lignes (réel 70 et 73, et injection) : tout descend de 7 px. Exact (188) sur 69.
- « 9 photos ajoutées » est une entrée à part ; la maquette met les vignettes dans « Visite technique faite ». Une entrée de plus, la dernière sort du cadre.
- Fil réel : « Paiement reçu : 18 600 DH » contre « Acompte reçu : 18 600 DH » ; « Le chantier passe de « Matériel commandé » à « Planifié » » et « Date de commande du matériel : samedi 26 décembre » contre « Pose planifiée : … » et « Matériel commandé : 14 lignes » (ces deux formes existent et s'affichent avec d'autres données).
- Fil réel, fiche 73 : « (synchro hors-ligne ; heure du terminal invraisemblable, heure de synchro retenue) », jargon (`cap/fiche-pli-73.png`).
- « 4 déc. · reçu le 15 déc. » contre « reçu le 15 » ; coche d'« À l'heure » plus petite et plus grasse.
[D]
- Téléphone du client à côté de « suivi par Salma », absent de la maquette : la carte grandit et ses boutons descendent sous le bord des 900 px. Sans conseiller (réel 69), carte exacte (bas à 884).
- Non compté : « Noter l'appel », « accepté ».

## Réception : PROCHE
[C]
- En-tête « · 1 onduleur · pose le mercredi 23 déc. » contre « mercredi 23 déc. » ; « 6 constats sur 6 » contre « 6 sur 6 ».
- « 0,4 Ω · Conforme » contre « valeur notée sur le procès-verbal » ; « 6,2 kW relevés · Il produit », nombre non gras.
[D]
- Sous chaque pièce « cochée le 23 déc. par Youssef Alami » ; ligne « Fiches techniques des équipements, facultatif » ; « Encore 2 pièces plus bas » ; « Générer le pack de remise » ; « Voir les essais » ; « Voir le procès-verbal » dans le cadre de signature.
- Non servi, à part : « 14 sur 14, regardés avec le client », « fini à », « relevés à », heure de prise de la photo (le serveur ne garde que l'ajout).
- « … sur la tablette » s'écrit au pointeur tactile (lu dans le style, pas essayé sur un écran tactile).

## Ma journée : FIDÈLE
- Restes : état d'envoi, GPS (54), noms entiers (80).

## Sur le toit : FIDÈLE
- Restes, non comptés : noms des six photos obligatoires et consignes de sécurité servis par le réglage ([D] si l'on veut ceux de la maquette) ; « 96 / 216 panneaux et onduleurs » ; chevron sur « Check-list ».

## Fin de journée : FIDÈLE
- « Le client verra : étape, 3 photos relues par le bureau, retour demain. » contre « Le client reçoit : étape, 3 photos, heure de retour demain. » : suit la décision 4 (relecture par le bureau, rien d'automatique) et l'heure de retour n'est pas servie ; elle prend 2 lignes au lieu d'une ([C] si l'on veut la raccourcir).
- « Au total : 148 sur 216, séries relevées » sans « posés » : total posé non servi.

## Page du client : FIDÈLE
- « Reçu de l'acompte · 7 déc. » à la place de « , 18 600 DH » : montant non servi. Étapes +2 px au total. Le reste est identique ou décidé (bouton, « Garanties et notices », « Nous vous écrivons »).

## Écarts que j'ai retirés : ils venaient de mes injections
- Page du client : « Ouvrir » au lieu de « Télécharger », pictogramme du reçu, « reçu le 15 déc. » ; reprise avec les formes que le serveur sert, ils disparaissent, et les pages réelles disent bien « Télécharger ».
- Matériel, Chantiers, Ma journée : liste de chargement, puissance en CV, carte des crochets.
- « 07:41 » au lieu de « 08:41 » : fuseau de mon navigateur. « Demain : indisponible » vu une fois sur Ma journée, juste ensuite sur trois chargements : lenteur ponctuelle.

## Deux incidents de ma part
1. En listant `C:/dev/taqinor-pile-chl5/liens.txt`, mon masque était incomplet : un jeton de lien public du semis (pile locale) s'est affiché en entier dans ma sortie d'outil. C'était interdit ; je ne l'ai recopié nulle part.
2. En ouvrant « Ma journée » avec la géolocalisation permise, la page a envoyé d'elle-même une position : `POST /installations/positions-techniciens/ping/` 201 (rev_technicien, intervention 4). Une ligne de position a donc été écrite dans le semis. Géolocalisation coupée et écritures retenues ensuite.

## Ce que je n'ai pas pu voir
- Les états « N à envoyer » et hors réseau ; le suivi GPS actif ; une vraie prévision météo (le semis sert `meteo` nul) ; l'écran après signature (interdit) ; la Réception au doigt ; les textes réels du serveur pour la visite technique et WhatsApp (absents du semis).
- Les données injectées suivent les exemples de contrat : une phrase servie autrement en vrai peut différer.
