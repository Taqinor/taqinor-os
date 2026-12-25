# Matériel — verdict du tour 6 (relecteur neuf)

Écran `/chantiers/materiel`, pile 5261/8051, sha servi `3d3e6c5a8`, jeudi 24/12/2026.
Captures : `../preuve-6/Materiel-*.png`. « Rejeu » = réponse du serveur modifiée dans le navigateur, écran réel, base intacte.

## Verdict : PROCHE

À 1440×900 la forme est celle de la maquette : rejouée avec les données de la maquette, chaque texte retrouvé est à 4 px près,
même taille, même graisse ; page sans défilement (`cote-a-cote`, `cote-a-cote-rejeu`). Aucun écart majeur.
Il reste deux écarts moyens, d'exactitude, tous deux fermables par le code : le dimanche 27 annoncé « prêt », et
« Ma journée » qui met des articles absents du stock dans « à charger ».

## Sort des 10 points du tour 5 : 5 RÉGLÉ, 1 PARTIEL, 3 NON FAIT, 1 NON ESSAYÉ, 0 RÉGRESSION

| Id | Sort | Vu à l'écran | Preuve |
|---|---|---|---|
| E1 prestations | RÉGLÉ | Fassi 3/5, Omar Tazi 8/8, Bennani et Idrissi 5/5, Nour 4/4, El Amrani 3/3. Aucune prestation à charger, sur l'imprimé ni dans « Matériel du chantier ». | `reel`, `a-charger`, `impression-a-charger`, `materiel-du-chantier` |
| E2 deux chargements | RÉGLÉ | Étiquette « 1 de plus » et fondu sur les deux blocs de droite, bouton d'impression entier. À 1366×768 les deux articles à commander se lisent et « 1 de plus » mène à Riad Fassi. | `a-charger`, `a-charger-suite`, `1366-a-charger`, `rejeu-1366-un-clic` |
| E3 sept jours | RÉGLÉ | Sept pastilles entières, sur une ligne chacune, à 1440 et 1024 (rejeu) ; six jours réels nets à 1024 et 1366. | `rejeu-7-jours`, `rejeu-7-jours-1024`, `1024`, `1366` |
| E4 « Ma journée » | **PARTIEL** | Ne dit plus « Rien », mais compte les articles manquants dans « à charger » : voir T6-2. | `ma-journee-1440`, `ma-journee-390` |
| r1 | RÉGLÉ | La phrase fausse du Commercial a disparu. | `rev_commercial`, `rev_commercial-a-charger` |
| r2 | RÉGLÉ | Admin. des ventes : 0 refus, 0 erreur console. | `rev_adminventes` |
| r3 | **NON FAIT** | Riad Fassi sans « · électricité … », alors que son raccordement est posé le 27. L'écran sait l'afficher quand le serveur la donne (rejeu). | `reel`, `rejeu-maquette` |
| r4 | **NON FAIT** | « Donner des nouvelles » (Ferme) : message général, la livraison du 27 n'est pas citée. | `nouvelles` |
| r5 | **NON FAIT** | 1024 : lignes de 164 px dont environ 50 px de blanc ; page de 2284 px (1960 au tour 5). | `1024`, `1024-a-charger` |
| r6 | NON ESSAYÉ | Aucune demande du chantier sur la base neuve ; en créer une ne se retire pas. | |

## Contre-vérifications demandées
- Commercial : la page s'ouvre, bloc « À charger demain matin » seul, aucun montant. OK.
- Article à stock 0 : jamais dans « à charger » sur Matériel ; sous « Manquant » à l'écran (1440, 1366, 1024 ; Technicien 1440 et 390),
  partie séparée « Manquant, pas en stock » sur l'imprimé. OK sur Matériel ; **pas sur « Ma journée »** (T6-2).
- Prestations non comptées, chantier 70 = 3 / 5. OK.
- Chantiers 81 et 82 : « Nomenclature vide : à renseigner », absents de « En attente de livraison » (1 = Ferme Aït Lahcen). OK.

## Ce qui sépare de FIDÈLE

### Moyens
| Id | Écart | Attendu | Preuve | Fermable |
|---|---|---|---|---|
| T6-1 | **« Dim 27 ✓ prêt » alors qu'il manque du matériel ce jour-là.** Le Planning montre le même jour « Riad Fassi · Raccordement · 2 manquent ». La maquette, elle, marque « manque » le jour d'électricité de Riad Fassi (mar. 22). Cause probable : seuls les jours de pose sont comptés. | « manque » le 27, et un manque de plus dans le compte. | `reel`, `fin`, `planning-dim27` | par le code |
| T6-2 | **« Ma journée » (Technicien), reste d'E4.** Pose Fassi au 25 : « À charger demain matin : 12 panneaux mono 550W, 1 onduleur hybride 5kW et 3 autres ». Sur ces 5 articles, 3 seulement sont en stock ; rien ne dit que les 2 autres manquent. « Voir la liste » mène à Matériel, qui en donne 3 à charger et 2 manquants. | « et 1 autre », avec « 2 manquants ». | `ma-journee-1440`, `rev_technicien-a-charger` | par le code |

### Mineurs (n'empêcheraient pas FIDÈLE seuls)
| Id | Écart | Fermable |
|---|---|---|
| r3, r4, r5 | Voir le tableau du sort. | par le code |
| T6-3 | Chercher « installation » rend les 11 chantiers, par la prestation « Installation et mise en service » qui n'est plus listée nulle part (`recherche-installation`). | par le code |
| T6-4 | Imprimé : « Manquant, pas en stock » est aligné à droite, dans la colonne des quantités ; il ne se lit pas comme un titre de partie (`impression-a-charger`). | par le code |
| T6-5 | « Ma journée », même cas : « Demain vendredi 25 » ne cite que Usine Atlas Plast, pas Riad Fassi (`ma-journee-1440`). | par le code |

Aucune ligne ne demande une décision de Reda. « Nouveau chantier » absent : gardé (D-CHL5-12), non compté.
« Fixer la date » n'est offert sur aucune ligne de la base : les chantiers sans date attendent l'acompte ou le dossier réseau.
Le bouton s'affiche bien quand le serveur le donne (`rejeu-fixer-date`) : ce n'est pas un écart.

## ACHT1403 : NON TENUE À L'ÉCRAN
Partie non remplie du « fini quand » : FIDÈLE, ou PROCHE sans écart nommé. Il reste T6-1 et T6-2.
Tous les points « À regarder » de l'écran sont tenus : 1440×900 sans défilement ; marge haute des deux fenêtres (21 px) ;
noms longs non coupés ; bloc « À charger » avec articles ; lien vers la fiche ; sous-titre après filtre ; Ctrl K ;
titre d'onglet « Chantiers — Matériel » ; « Liste limitée à 60 » (rejeu) ; « Liste de chargement » d'une ligne (rejeu, contenu et bouton Imprimer).

## À ne pas casser
Forme à 1440 ; « Manquant » séparé à l'écran et sur l'imprimé ; étiquettes « 1 de plus » ; pastilles à sept jours ; comptes sans prestations ;
réduction Technicien et Commercial sans montant ; fenêtre de commande qui se ferme sans rien créer ;
0 erreur console et 0 refus à l'ouverture pour les 7 profils.

## À vérifier (non vu)
- r6, « Voir la demande », et le circuit complet de demande.
- Impression depuis un vrai téléphone (l'imprimé a été vu en rendu d'impression du navigateur).
- Classement des prestations sur le vrai catalogue.
- À 1280×720 la page défile (1274 px) : hors taille de référence, simple note.

## Ce que j'ai changé dans la base
- Riad Fassi (chantier 70), pose déplacée par le Planning du 26 au 25/12, puis remise au 26/12 et relue (raccordement toujours le 27).
  Une première remise n'était pas partie (navigateur fermé trop tôt) ; refaite et vérifiée. Restent les lignes de journal et le compteur
  de reports. `date_pose_fin_prevue` vaut 2026-12-27 après ; valeur d'avant non relevée.
- Rien d'autre : aucune commande, aucun message envoyé, aucune annulation ni suppression.
- Pendant mon passage, les dates d'Hôtel Al Kasbah ont changé par le compte « Responsable » : ce n'est pas moi.
