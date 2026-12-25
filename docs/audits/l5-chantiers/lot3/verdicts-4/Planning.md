# Planning — relecture du tour 4 (écran réel, 1440×900)

Pile locale 5261/8051, horloge figée au jeudi 24/12/2026 10:30. Profils : rev_responsable, rev_directeur, rev_technicien, demo_admin.
Captures : `docs/audits/l5-chantiers/lot3/preuve-4/Planning-*.png`.

## Verdict : PROCHE

La règle d'absence tient de bout en bout (refus, motif, remède, passer outre réservé au Directeur) et tous les gestes de la maquette aboutissent.
Il reste **un majeur** (le menu « Plus » s'ouvre derrière la grille : ses 11 entrées sont inatteignables depuis cet écran), **six moyens**, et de la forme.
Tout est fermable par le code, sauf une part de la météo.

## 1. Rejeu prioritaire

| Geste | Résultat | Preuve |
|---|---|---|
| Équipe Youssef absente le 29/12 (Responsable) | OK : 201, « Indisponibilité enregistrée. » | `absence-remplie`, `refus-avant` |
| Pose d'Omar Tazi confiée à Hamza Ouazzani le 29/12 (Responsable) | OK, **refusée** : 409. Avis ambre avant l'envoi, option marquée « absent ce jour-là », puis « Pose refusée le 29/12/2026 : Équipe Youssef indisponible : RELECTURE T4 formation. Choisissez une autre date ou une autre équipe. » Aucun « Pose planifiée », aucun « Passer outre » | `refus-responsable` |
| Remède : Karim Poseur · Équipe Karim, dans la même fenêtre | OK : 200, « Pose planifiée le mardi 29 décembre. », carte posée sur la ligne Équipe Karim | `remede-choisi`, `remede-fait`, `remede-grille` |
| Directeur : même geste | OK : 409, puis « Passer outre en tant que directeur ? » ; Annuler garde le refus affiché, pose inchangée | `refus-directeur`, `refus-directeur-annule` |
| Retrait de l'absence, remise de la pose | OK : 204, « Indisponibilité retirée. » ; Omar Tazi de retour au 24/12 avec Hamza Chef | `absence-retrait`, `absence-retiree`, `remis` |

## 2. Points à contrôler après le jugement libre

| Point | Verdict | Constat |
|---|---|---|
| Absence sur un jour déjà pris | ok (mais sans trace après rechargement : M4) | « Déjà placés ces jours-là : Hôtel Al Kasbah (lun. 28), Omar Tazi (mar. 29)… » ; vérifié pour les trois équipes, aucune enregistrée |
| Pose sans conflit redatée depuis la grille | **partiel** (ok pour une pose d’un jour, non pour plusieurs jours : M5) | Glisser 29 → 30 : fenêtre préremplie, 200, bandeau « pose déplacée du mar. 29 au mer. 30 décembre » avec « Remettre au mar. 29 » |
| Résultat de recherche amené dans la vue | **partiel** | « Al Manar » (hors vue) : la grille défile jusqu'à la carte. Mais voir M1 : hors de la semaine, silence total |
| « Proposé ici » en case pointillée | ok | Semaine du 28, avec technicien et « Valider » ; semaine du 21, case sous le nom de l'équipe, qui mène à la semaine du 28 |
| Charge dite une seule fois | ok | Panneau de droite seulement (`charge`) |
| Congé dans la vue Mois | ok | « Congé · Hamza Ouazzani » hachuré le 28 (`mois`) |
| Cadre rouge du jeudi | ok | Il passe derrière la barre Usine Atlas, texte entier (`cadre-jeudi`) |
| Légende du conflit | ok | « Cadre rouge et ⚠ : équipe ou personne prise deux fois le même jour » |
| « Hamza Chef » dit « Libre » à tort | ok | « Avec Équipe Hamza » mer. 23, ven. 25, sam. 26, dim. 27 ; « Libre » lun. 21 et mar. 22 seulement (`grille-bas`) |
| Technicien : ni écriture ni montant | ok | 0 bouton d'écriture, 0 carte de pose déplaçable à la souris vers une date, 0 « DH » ; « Non visible » pour les équipes qui ne sont pas les siennes (`technicien`, `technicien-28`) |

## 3. Ce qui sépare de FIDÈLE

### Majeur
- **PLA4-J1 — Le menu « Plus » de la barre s'ouvre derrière la grille. Fermable par le code.** Gestes : ouvrir `/planification`, cliquer « Plus » en bas à gauche. Attendu : la liste des autres écrans. Vu : une lisière blanche de 10 px à gauche de la grille, rien d'autre (`plus`, `plus-zoom`). Le menu est ouvert (x 98, y 361, 240×513), mais ses 11 entrées (Toutes les applications, Ma journée, Demandes d'achat, Interventions, Atelier…) sont couvertes par la grille : 11 sur 11 non cliquables. Rejoué trois fois, deux profils. Sur `/chantiers`, le même menu est entièrement atteignable (`plus-chantiers`).

### Moyens
- **PLA4-M1 — Une recherche sans résultat dans la semaine ne dit rien. Fermable par le code.** Taper « Lahcen » ou « Bennani » (posés la semaine suivante), ou « zzzz » : les trois donnent le même écran, tout pâlit, aucun message, Entrée ne fait rien (`recherche-lahcen`, `recherche-bennani`, `recherche-rien`, `recherche-absente-entree`). On conclut que le chantier n'est pas planifié alors qu'il l'est le lundi 28. Attendu : « Ferme Aït Lahcen : lundi 28 décembre, y aller », ou « Aucun résultat ».
- **PLA4-M2 — On crée un double chantier sans être prévenu. Fermable par le code.** Changer la date de Riad Fassi pour le 28/12 avec Karim Poseur, dont l'équipe est ce jour-là sur l'Hôtel Al Kasbah : la fenêtre dit seulement « Équipe : Équipe Karim. La pose s'affichera sur sa ligne » (`dialogue-jour-deja-pris`, non envoyé). En envoyant Omar Tazi au 24/12 avec Hamza Chef, déjà pris : 200, sans un mot, et le conflit n'apparaît qu'ensuite dans la grille. L'absence, elle, prévient dans la même fenêtre : on croit donc le jour libre.
- **PLA4-M3 — Pas de prévision par jour. En partie par le code, en partie donnée et décision.** La maquette donne une case par jour (« Soleil · 19° », « Pluie · Fès 12° »). L'écran affiche une phrase sur toute la bande : « Prévision possible pour 1 chantier sur 7 (les autres n'ont pas de position) : aucun risque annoncé là où elle est connue ». La semaine du 28, la bande disparaît sans explication. Les positions absentes sont de la donnée ; la case par jour est du code ; se contenter de la ville quand la position manque est à trancher par Reda.

- **PLA4-M4 — Une pose qui tombe sur une absence ne laisse aucune trace dans la grille. Fermable par le code.** Équipe Hamza absente du 29 au 31, Youssef Bennani posé les 28 et 29 : le message du moment le dit bien (« Déjà placé ces jours-là : Youssef Bennani (mar. 29)… changez sa date »). Une fois la page rechargée, plus rien : pas de cadre rouge, pas de conflit dans le panneau, et dans la charge le mardi 29 reste plein, sans hachure (`charge-absence-plage`). Qui ouvre le Planning le lendemain ne voit pas que cette pose est à déplacer. Attendu : un conflit, comme pour deux chantiers le même jour.
- **PLA4-M5 — Une pose de plusieurs jours ne se redate pas depuis la grille. Fermable par le code.** Semaine du 28 : seules Ferme Aït Lahcen et Villa Idrissi se glissent, et « Changer la date » n'existe que pour Ferme Aït Lahcen. Youssef Bennani (jours 1 à 2) n'a ni l'un ni l'autre ; un clic mène à sa fiche, où aucun bouton de changement de date n'est proposé (`bennani-clic`, `bennani-fiche`). Or c'est la pose que l'avis d'absence demande de changer (« changez sa date »).
- **PLA4-M6 — Le remède proposé place la pose APRÈS son raccordement. Fermable par le code.** Suivre « Riad Fassi au mardi 29 avec Hamza Ouazzani » : 200, sans un mot, alors que son raccordement reste au dimanche 27, deux jours avant la pose (`fassi-raccordement-avant-pose`). Attendu : prévenir, ou proposer de déplacer aussi le raccordement.

### Forme (tout est fermable par le code)
- **PLA4-F1 — L'essentiel de la semaine est sous le pli.** À 1440×900, la grille montre 668 px sur 1090 : Équipe Youssef est coupée par la légende, Hamza Chef (en conflit) et Solo Poseur sont invisibles ; « Charge de la semaine » n'a que son titre (elle commence à 852 px et finit à 1237, contre 676 à 884 dans la maquette). Cause mixte : cinq lignes, sept jours et trois cartes à placer viennent des données ; la case « proposé ici » sous le nom d'équipe (+61 px par ligne) et « Changer la date » sur deux lignes viennent du code.
- **PLA4-F2 — Fenêtres « Passer outre » et « Prévenir » : titre collé au bord haut** (environ 6 px, contre environ 25 px dans les autres fenêtres) (`refus-directeur`, `remede-fait`).
- **PLA4-F3 — Texte de « Passer outre » contradictoire et répété** : « Choisissez une autre date ou une autre équipe. La pose sera placée ce jour-là… inscrit à l'historique… inscrit au journal d'activité ».
- **PLA4-F4 — « Changer la date »** passe sur deux lignes dans les cartes de 93 px et touche le contour pointillé (semaine du 21).
- **PLA4-F5 — Légende sur deux lignes**, collée au bas de la carte (la maquette en a une, avec 48 px de haut).
- **PLA4-F6 — Le motif perd ses majuscules** : « relecture t4 formation » sous l'équipe, dans la charge et dans l'avis, mais « RELECTURE T4 formation » dans la case.
- **PLA4-F7 — Accord** : « Ces chantiers ne bougent pas tout seul » → « tout seuls ».

### Ne compte pas
« Autres vues » à la place de « Nouveau chantier » (D-CHL5-12) ; bouton « Indisponibilité » (D-CHL5-1) ; dimanche affiché car occupé ; contenu des cartes.

## 4. À ne pas casser
- Le refus d'absence, son motif, l'avis avant l'envoi et le remède dans la même fenêtre ; « Passer outre » réservé au Directeur.
- Le glisser avec case d'arrivée pointillée, fenêtre préremplie, bandeau « Remettre au… ».
- « Régler le conflit » et « Valider » ouvrent la bonne date et le bon technicien, déjà remplis ; Villa Idrissi glissée sur un jour libre aussi. Une carte qui attend l'acompte ne se glisse pas.
- La vue Mois (conflits, propositions, congé), et la recherche qui y surligne la bonne carte.
- La lecture Technicien : « Non visible » plutôt qu'un faux « Libre ».
- Cadre général au pixel de la maquette : en-tête 16/16 h56, barre 76, carte de grille x108–1068 y88–884, boutons 44, panneau de conflit 340, bouton 52.

## 5. À vérifier / non essayé
- Fond de la vue Carte gris, un seul point visible (`carte`) : aucune tuile chargée pendant la relecture ; je ne sais pas si la pile bloque l'accès extérieur.
- Sur `/parc`, la première entrée du menu « Plus » est aussi couverte par un élément de la page (mesuré en un point, à voir par le relecteur du Parc).
- Une pose placée en passant outre s'affiche sous la case hachurée sans alerte (`passe-outre-pose-sur-absence`).
- « Ouvrir WhatsApp » non cliqué (message externe). Envoi de « Régler le conflit », « Valider » et « Planifier Villa Idrissi » non fait (écritures inutiles). Date passée non envoyée : la fenêtre ne dit rien pour le 20/12.
- Pile très lente par moments (jusqu'à 18 s par appel, partagée) : aucune lenteur n'est retenue contre l'écran.

## 6. Données changées
- Omar Tazi (chantier 68, intervention 2) déplacé plusieurs fois puis remis au 24/12 avec Hamza Chef. Le rattachement à l'équipe a été vidé par un appel envoyé depuis la session de la page, l'écran n'offrant pas ce geste ; valeurs d'origine au niveau du chantier non relevées avant.
- Absence Équipe Youssef 29/12 créée puis retirée.
- **Erreur de ma part** : un « Passer outre » du Directeur a été confirmé une fois au lieu d'être annulé, puis défait et rejoué correctement avec Annuler. Des lignes d'historique restent probablement sur le chantier 68 (non vérifié).
- Riad Fassi (chantier 70, intervention 8) passé au 29/12 avec Hamza Ouazzani, puis remis au 26/12 avec Hamza Chef, Équipe Hamza. **Reste changé** : le responsable du chantier 70 était Nadia Berrada ; la fenêtre de date l'a remplacé par Hamza Chef, et aucun geste de l'écran ne le rend.
- **Reste probablement changé** : chantier 68. Le tour 3 le notait au 31/12 avec Nadia Berrada ; il est aujourd'hui au 24/12 avec Hamza Chef (non relevé avant mes gestes).
- Absence Équipe Hamza 29 au 31/12 créée puis retirée. État final relu : seule l'absence du semis (Hamza Ouazzani, 28/12) reste.
- Boulangerie Nour (24/12, Équipe Karim) est apparue pendant ma relecture : ce n'est pas moi.
- Aucun message envoyé, aucun acte signé.

## 7. Sort des points du tour 3 (lu après mon jugement)

| Point | Sort | Preuve |
|---|---|---|
| E1 cadre rouge du jeudi | RÉGLÉ | Il passe derrière la barre, texte entier (`cadre-jeudi`) |
| E2 carte « À placer » | RÉGLÉ | 106 et 108 px de haut (attendu environ 109), détail à 13 px |
| E3 nombre de panneaux | RÉGLÉ | « 10 panneaux · 5,8 kWc » |
| E4 couleur du surtitre de conflit | RÉGLÉ | #edd18f mesuré, contre #f0d48a |
| E5 case « Proposé ici » | RÉGLÉ | Deux cases pointillées le 29 (`charge-absence-plage`) |
| E6 absence de plusieurs jours dans la charge | RÉGLÉ | Une ligne : « Relecture t4 garage mar. 29 au jeu. 31 », nom d'équipe entier |
| E7 congé d'une personne dans la charge | RÉGLÉ | « Hamza Ouazzani : congé lun. 28 » |
| E8 congé dans la vue Mois | RÉGLÉ | `mois` |
| E9 grille plus longue que l'écran | donnée | 1090 px au lieu de 1157, voir F1 |
| E10 page qui défile | donnée | Voir F1 |
| E11 colonne dimanche | donnée | Des poses tombent le 27 |
| E12 glisser une carte prête | RÉGLÉ | Villa Idrissi se glisse, la fenêtre s'ouvre remplie ; envoi non fait |
| E13 « En retard de 2 jours » | donnée | Absent |
| E14 météo par jour | NON FAIT | Toujours une phrase ; la bande disparaît la semaine du 28 (M3) |
| E15 raison du remède | NON FAIT | Toujours « premier créneau libre trouvé » : ni météo ni matériel (forme) |
| E16 « Autres vues », « Indisponibilité » | décision prise | Rien à faire |
| G1 pose sur une équipe absente | RÉGLÉ | 409, refus en clair (section 1) |
| G2 remède refusé pour la mauvaise équipe | RÉGLÉ | Rejoué : Équipe Hamza absente le 29, Riad Fassi au 29 avec Hamza Ouazzani, 200, rattaché à l'Équipe Youssef (`remede-equipe-absente`) |
| G3 changer de technicien change la ligne | RÉGLÉ | « Équipe : Équipe Karim. La pose s'affichera sur sa ligne. », et c'est le cas (`remede-grille`) |
| G4 deux remèdes sur le même créneau | RÉGLÉ | Omar Tazi vers Équipe Karim, Riad Fassi vers Équipe Youssef |
| G5 absence sur un jour déjà pris | PARTIEL | Prévenu au moment de la saisie ; toujours aucun conflit au Planning ensuite (M4) |
| G6 redater depuis le Planning | PARTIEL | Oui pour une pose d'un jour, non pour plusieurs jours (M5) |
| G7 recherche | PARTIEL | Mène à la carte dans la semaine ; muette hors de la semaine (M1) |
| G8 « Hamza Chef » dit « Libre » | RÉGLÉ | « Avec Équipe Hamza » (`grille-bas`) |
| G9 titres collés | PARTIEL | Corrigé pour « Retirer l'indisponibilité » ; reste « Passer outre » et « Prévenir » (F2) |
| G10 liste des techniciens | RÉGLÉ | Équipe et « absent ce jour-là » à côté du nom, bureau replié |
| G11 « Aucun chantier sans date » | RÉGLÉ | « … parmi ceux que vous suivez. » |
| À vérifier : fond de la vue Carte | non tranché | Toujours gris, cause inconnue |
| À vérifier : barre de défilement de la grille | non jugé | Le navigateur de test ne la montre pas |

Compte : 16 réglés, 4 partiels, 2 non faits, 0 régression, 4 données, 1 décision.
