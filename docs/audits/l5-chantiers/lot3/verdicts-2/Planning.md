# Planning (`/planification`, 1440x900, demo_admin) : tour 2, tête f731ea1dc

**Verdict : PROCHE.** Même structure et même hiérarchie que la maquette ; il reste des écarts de forme au-delà de 4 px, un nombre faux (« 6 équipes » pour 3) et un geste qui échoue : une pose est acceptée sur une équipe déclarée absente, sans refus ni avertissement.

Verdict écrit avant d'ouvrir `verdicts-1/Planning.md` ; le sort des écarts du tour 1 est ajouté à la fin.

État jugé : semaine du 21/12 telle que semée (conflits), semaine du 28/12 (congé, deux jours), semaine du 11/01 (exactement 3 équipes : la seule disposition comparable à la maquette). L'équipe entière absente a été obtenue par l'écriture permise « Indisponibilité », puis retirée.

## Écarts avec la maquette

Types : a = forme ; b = donnée du semis ; c = clé non servie ; d = gardé par décision.

| n° | type | écart et mesure | où |
|---|---|---|---|
| 1 | a | « 6 équipes » (semaine du 21), « 4 équipes » (28), « 5 équipes » après le geste, pour 3 équipes réelles : le compte additionne les personnes seules et « Sans équipe ». Nombre faux. | sous-titre, `Planning-reel.png`, `Planning-semaine-suivante.png` |
| 2 | a | Dès 4 lignes, l'équipe passe en disposition serrée : pastille de 28 px À CÔTÉ du nom en 13 px, au lieu de 34 px AU-DESSUS du nom en 14 px. À 3 équipes la forme de la maquette est respectée (pastille 34, nom 14 px). | colonne Équipes, `Planning-reel.png` / `Planning-semaine-vide-3-equipes.png` |
| 3 | a | Page haute de 1 211 px au lieu de 900 : la légende (y 1 163) et la fin de la charge sont hors de l'écran, le rail s'arrête à 884. Cause en partie du semis (6 lignes). | `Planning-reel-entier.png` |
| 4 | a | Case en conflit du jeudi : cadre orangé presque vide de 260 px de haut, la carte en cause passe PAR-DESSUS le cadre et l'avertissement flotte à 47 px sous elle ; samedi, trou de 46 px (303 à 349) entre l'Usine et Riad Fassi. Maquette : les cartes et l'avertissement se suivent DANS le cadre. | ligne Équipe Hamza, `Planning-reel.png` |
| 5 | a | Ligne météo : « Météo : aucun risque annoncé » sur deux lignes, 34 px de texte dans 36 px, collé aux filets ; maquette « Météo sur les sites » sur une ligne. L'absence du temps de chaque jour (soleil, degrés) n'est pas comptée : la décision du 23/12 ne retient que le risque (d). | `Planning-reel.png` |
| 6 | a | Carte étirée : titre sans la ville (« Usine Atlas Plast », « Youssef Bennani »), ville passée dans le détail, « jours 1 à 2 sur 2 » en plus, détail sur 2 lignes. Maquette : « Villa Bennani — Casablanca » puis « Pose · 12 panneaux · 6,96 kWc » sur une ligne. | `Planning-semaine-suivante.png` |
| 7 | a | Absence d'une seule personne (Hamza Ouazzani, 28/12) : fond gris uni à bord pointillé, sans hachures, alors que la légende dit « Hachuré : indisponible ». L'absence de toute l'équipe est bien hachurée. | `Planning-indispo-equipe.png` |
| 8 | a | « Proposé ici » (bleu nuit pointillé) ne se voit jamais : le remède vise le 29/12, donc la semaine suivante, et celle-ci reçoit `conflits: []`. La légende annonce une forme que l'écran n'affiche pas. | semaine du 28, `Planning-semaine-suivante.png` |
| 9 | a | Colonne de droite : quand il n'y a pas de conflit, « À placer » et « Charge » ne remplissent pas la hauteur (fin à y 635, semaine du 11/01, contre 884 dans la maquette, 249 px vides). Avec conflits, le bloc bleu fait 280 px contre 232. | `Planning-semaine-vide-3-equipes.png`, `Planning-reel.png` |
| 10 | c | « À placer » : pas de nombre de panneaux (« 4,6 kWc » contre « 28 panneaux · 16 kWc »), détail en 12 px au lieu de 13 ; sous-titre en Archivo au lieu de Hanken Grotesk. | `Planning-reel.png` |
| 11 | a | Bouton « Autres vues » à la place de « Nouveau chantier » : l'absence de « Nouveau chantier » est décidée (d), pas le remplaçant ; à trancher, non compté dans le verdict. Le bouton « Indisponibilité » vient de ACHT1900 (d). | en-tête |

Non comptés (b) : noms « Youssef Bennani », « Omar Chraibi » ; ordre des équipes ; dimanche affiché quand une pose y tombe ; Villa Idrissi datée du 24/12 sans équipe, donc aucune carte prête dans « À placer » (poignée, « Prête : … » et « Glissez une carte… » non vus) ; Hôtel Al Kasbah sans retard (l'API dit `en_retard: false`, DONNEES.md annonce 2 jours).

## Défauts de geste

- **G1, majeur. Une pose se place sur une équipe absente.** Gestes : « Indisponibilité », Équipe Youssef, 29/12, « véhicule au garage », enregistrer (hachuré, « Toute l'équipe », motif sous le nom et dans la charge) ; puis « Régler le conflit de jeudi », 29/12, Hamza Ouazzani (Équipe Youssef), « Replanifier la pose ». Réponse : « Pose planifiée le mardi 29 décembre. », message client proposé. Attendu : refus, ou au moins « l'Équipe Youssef est indisponible le 29 ». Rien non plus après coup : ni conflit ni marque. `Planning-pose-sur-equipe-absente.png`, `Planning-apres-geste-semaine-suivante.png`. Ce qui tient : le remède calculé, lui, évite l'absence (il passe de Hamza Ouazzani à Karim Poseur).
- **G2, majeur. La même personne est absente sur une ligne et « Libre » sur une autre.** Après le geste, une ligne « Hamza Ouazzani » apparaît : « Libre » lundi 28 alors que la ligne Équipe Youssef dit « Congé, Hamza Ouazzani » ce jour-là ; et la pose du 29 est sur cette ligne, pas sur l'Équipe Youssef annoncée par le bloc bleu (« avec Hamza Ouazzani (Équipe Youssef) »). L'Équipe Youssef reste à 0 jour. Même capture.
- **G3, majeur. « Météo : aucun risque annoncé » rassure sur des poses dont on ne sait rien.** La ligne vient de la seule pose d'Omar Tazi (seul chantier avec une position) : dès qu'elle quitte la semaine, la clé `meteo` devient `null` et la ligne disparaît, alors que la pose de Riad Fassi du samedi 26 y est toujours. Attendu : dire quels sites ne sont pas couverts, ou ne rien affirmer pour toute la semaine.
- **G4, mineur.** Le dialogue affirme « l'acompte encaissé est exigé » ; la pose d'Omar Tazi, 0 DH encaissé, est replanifiée sans remarque. `Planning-dialogue-regler.png`, `Planning-fiche-omar.png`.
- **G5, mineur (vue annexe).** « Autres vues », « Calendrier techniciens », « Semaine » : le nom du client est réduit à UNE lettre (« U », « R », « H »), dimanche est coupé à droite. On ne sait pas quelle pose on glisse. `Planning-calendrier.png`.

Gestes qui marchent : changer de semaine (3 en avant, 4 en arrière), Mois, recherche (estompe le reste), ouvrir un travail (fiche 75) et revenir, saisir et retirer une indisponibilité (refus clair si l'équipe manque, retrait confirmé), « Ne pas prévenir ». Aucune erreur 4xx/5xx.

- **G6, mineur.** La liste « Technicien » du même dialogue propose « Directeur », « Responsable » et des prénoms seuls (Nadia, Youssef, Anas…), sans équipe ni absence indiquée : on peut confier une pose à un compte de bureau ou à une personne absente sans le voir.

## Points demandés en plus

| point | résultat |
|---|---|
| équipe absente visible | oui (hachures, motif, charge) |
| équipe absente sans pose | **non**, voir G1 |
| météo pour le bureau seulement | oui : en Technicien, `meteo: null` et pas de ligne |
| météo jamais sur un travail passé | pas de ligne sur la semaine du 14/12 ; le code écarte les jours passés et les travaux finis. Aucun risque réel n'existe dans le semis : la pastille de risque n'a pas été vue |
| date du jour | « Jeudi 24 décembre » |
| montants en Technicien | aucun, ni à l'écran ni dans la réponse du planning |

## Données changées, puis remises

- Indisponibilité Équipe Youssef du 29/12 : saisie puis retirée par l'écran.
- Omar Tazi (chantier 68, intervention 2) : déplacée UNE fois du 24/12 (Hamza Chef) au 29/12 (Hamza Ouazzani), puis remise au 24/12 avec Hamza Chef, date du chantier 31/12 et responsable Nadia Berrada. Le retour est passé par les routes `planifier-pose` et `PATCH chantiers/68`, pas par l'écran. Comparaison champ par champ avec l'état d'avant : identique, sauf traces qui restent : compteur de reports 0 -> 2, version 1 -> 5, date de modification, lignes au fil du chantier (et les notifications internes éventuelles au technicien). Aucun message client envoyé.

## À vérifier (non prouvé)

- Glisser une carte « prête » d'« À placer » vers la grille : aucune carte prête dans le semis.
- Remettre une pose à sa date par l'écran : ni la grille ni la fiche du chantier n'offrent de bouton visible ; « Tout le détail » n'a pas été essayé.

- Pastille de risque météo elle-même : aucun risque dans le semis.
- Pendant le contrôle final, le profil Technicien a montré quelques secondes « Équipe Karim, véhicule au garage, 28/12 ». Je ne l'ai pas saisi ; il avait disparu au contrôle suivant, chez les deux profils (`Planning-controle-28-*.png`). Sans doute l'écriture d'un autre relecteur sur la même pile : non compté.

## À ne pas casser

« Libre » dans les cases vides, légende à quatre formes, conflit nommé par la personne, charge en jours chiffrés, cartes verrouillées avec leur raison, technicien proposé présélectionné, « Non visible » pour les autres équipes en Technicien, aucun défilement interne.

Vue Carte : le fond de plan s'affiche bien quand l'horloge avance (`Planning-carte-entier.png`) ; le fond gris de `Planning-carte.png` vient de mon horloge figée.

---

## Sort des écarts du tour 1 (lu après mon verdict)

| tour 1 | sort | constat du tour 2 |
|---|---|---|
| 1. page de 1 853 px | PARTIEL | 1 211 px pour 900 ; les bandes suivent leur contenu ; les semaines du 28/12 et du 11/01 tiennent |
| 2. une carte par jour | RÉGLÉ | une seule carte étirée (Usine 440 px, Bennani) |
| 3. barre sur 2 lignes | RÉGLÉ | 44 px, une ligne |
| 4. pastille du sélecteur qui déborde | RÉGLÉ | dans son cadre |
| 5. 203 px vides dans l'en-tête | RÉGLÉ | recherche à x=699 |
| 6. légende qui recouvre, charge coupée | PARTIEL | plus de recouvrement ; la charge reste sous la ligne de flottaison (2 équipes sur 6 visibles sans défiler) |
| 7. fond, rail et en-tête en défilant | PARTIEL | fond beige et rail conservés, l'en-tête part encore (`Planning-bas-de-page.png`) |
| 8. fond des cartes, bouton 44 px | RÉGLÉ | fond bleuté, bouton 52 px |
| 9. météo absente | PARTIEL | ligne présente, mais voir écart 5 et G3 |
| 10. « Proposé ici » | NON FAIT | légende sans objet, écart 8 |
| 11. données non servies | PARTIEL | panneaux sur les poses, « 2 manquent » et « véhicule au garage jusqu'au… » servis ; retard d'Al Kasbah et panneaux d'« À placer » non |
| 12. lignes de personnes seules (b) | sans objet | mais elles sont comptées comme équipes, écart 1 |
| 13. « Nouveau chantier » (d) | gardé | |
| G1. technicien : « Libre » à tort | RÉGLÉ | ses poses y sont, les autres équipes « Non visible » |
| G2. double emploi du 24 non signalé | RÉGLÉ | signalé dans la grille, la charge et le bloc bleu |
| G3. « confirmé » à tort | RÉGLÉ | Mois : Tazi, Idrissi, Fassi, Bennani, Ferme en pointillé |
| G4. technicien promis non prérempli | RÉGLÉ | Hamza Ouazzani présélectionné dès que la liste est chargée |
| G5. dimanche absent | RÉGLÉ | dimanche 27 affiché avec Riad Fassi et Al Kasbah |
| G6. textes superposés sous la carte | RÉGLÉ | lisibles ; bouton Carte présent la semaine du 28 |
| G7. calendrier techniciens illisible | PARTIEL | le client remplace le numéro, mais une seule lettre se lit (G5 ci-dessus) |
| G8. « Glissez une carte… » sans carte | RÉGLÉ | phrase absente quand rien ne se glisse |
| G9. retrait du congé d'une personne | RÉGLÉ | « Hamza Ouazzani redevient disponible ces jours-là » |
| G10. « jeu. 24 au sam. 26 » | RÉGLÉ | « jeu. 24, sam. 26 » |
| G11. comptes de bureau dans la liste | NON FAIT | G6 ci-dessus |
| Technicien en 390 px | PARTIEL | sélecteur entier ; la grille défile encore de côté (867 px dans 321) |

Bilan : 14 réglés, 7 partiels, 2 non faits, 0 régression (hors 12 et 13).
