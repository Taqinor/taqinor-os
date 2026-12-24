# Planning — verdict du tour 3 (bureau 1440×900)

Pile chl5 (écran 5261, serveur 8051), tête 8a8f175c96, base neuve, jour du semis jeudi 24/12/2026. Comptes : rev_directeur, rev_responsable, rev_technicien. Captures : `lot3/preuve-3/Planning-*.png`.

## Verdict : PROCHE

La structure et la hiérarchie sont celles de la maquette (en-tête, rail, grille 960×796, panneau conflit, « À placer », « Charge », légende), à moins de 4 px sur le cadre. Ce qui empêche FIDÈLE : la forme de quelques blocs, des données du semis, et surtout deux gestes en échec autour des équipes : la garde d'indisponibilité regarde l'équipe D'ORIGINE de la pose, pas celle du technicien choisi.

## Ce qui sépare de FIDÈLE

| n° | type | mesure ou texte exact | où |
|---|---|---|---|
| E1 | a | Le cadre rouge du jeudi 24 (x 602 à 706) traverse le texte de la carte étalée : « Usine Atlas Plast — Mohammedia », « 216 panneaux · … · jours 1 à 4 ». Dans la maquette, le cadre entoure des cartes d'un jour et ne coupe aucun mot. | `Planning-etat-remis.png` |
| E2 | a | « À placer » : carte de 119 px de haut contre environ 109 ; ligne de détail 12 px contre 13. | panneau de droite |
| E3 | c | « À placer » : le nombre de panneaux manque (« 16 kWc » contre « 28 panneaux · 16 kWc ») ; `nb_panneaux` n'est pas servi dans `a_placer`. | panneau de droite |
| E4 | a | Surtitre du conflit #e2b54a contre #f0d48a. | panneau conflit |
| E5 | a | « Proposé ici » : jamais la case bleu nuit pointillée. C'est un texte gris sous le nom de l'équipe (« Omar Tazi proposé ici le mar. 29 décembre ») ; la semaine du 28, où tombe la proposition, le mardi 29 de l'Équipe Youssef dit « Libre ». La légende annonce pourtant « Bleu nuit pointillé : proposé, à valider ». | `Planning-etat-remis.png`, `Planning-semaine-suivante.png` |
| E6 | a | Charge avec une absence de plusieurs jours : « véhicule au garage lun. 28 · véhicule au garage mar. 29 · véhicule au garage mer. 30 » sur 3 lignes, et le nom « Équipe Karim » cassé sur 2 lignes. Maquette : une ligne (« 1 jour · congé ven. 25 »). Attendu : « véhicule au garage jusqu'au mer. 30 ». | `Planning-s28-deux-indispos.png` |
| E7 | c | Charge : le congé de Hamza Ouazzani (1 poseur sur 2), hachuré dans la grille, n'est ni dit ni hachuré pour l'Équipe Youssef (« 0 jour ») ; `jours_indisponibles: []`. | `Planning-semaine-suivante.png` |
| E8 | a | Vue Mois : le congé du 28 n'est pas montré, alors que la légende dit « Hachuré : indisponible ». | `Planning-mois.png` |
| E9 | b | 6 lignes au lieu de 3 : la grille défile à l'intérieur (668 px visibles sur 1157). 3 lignes sont sous le bord, dont celle de Hamza Chef, qui porte le second chantier du conflit de jeudi. | `Planning-reel.png`, `Planning-grille-bas.png` |
| E10 | b | 2 conflits : panneau de 280 px contre 232 ; « Charge » 389 px contre 208, bas à 1115 px, donc la page défile. | `Planning-reel-entier.png` |
| E11 | b | Colonne dim. 27 en plus (7 jours contre 6) : des poses tombent le dimanche. | grille |
| E12 | b | Aucune carte « Prête : matériel complet, acompte reçu », donc pas de phrase « Glissez une carte sur un jour libre de la grille. » : le glisser-déposer n'a pas pu être jugé. | « À placer » |
| E13 | b | Pas de « En retard de 2 jours » sur Hôtel Al Kasbah (`retard_jours` nul). | grille |
| E14 | c | Météo : une phrase au lieu des six prévisions. `meteo.risques` est vide, 1 chantier sur 8 a une position. La bande disparaît quand ce chantier quitte la semaine (`meteo: null`). | bande météo |
| E15 | c | Remède : « premier créneau libre trouvé » au lieu de la raison (« après la pluie, et le matériel sera arrivé »). | panneau conflit |
| E16 | d | « Autres vues » à la place de « Nouveau chantier » ; bouton « Indisponibilité » en plus. Décisions déjà prises : rien à faire. | en-tête |

## Défauts de geste

- **G1 — MAJEUR. On place une pose sur une équipe absente, sans refus.** rev_responsable : Équipe Karim indisponible du 28 au 30 (« véhicule au garage »), puis « Régler le conflit de jeudi », Omar Tazi au 30/12 avec Karim Poseur. Réponse 200, « Pose planifiée le mercredi 30 décembre » ; la carte se pose dans la hachure, `conflits: []`. La garde lit l'équipe rattachée à l'intervention (ici aucune), jamais l'équipe du technicien choisi. Rejoué avec le geste exact du tour 2 (Équipe Youssef absente le 29, Omar Tazi au 29/12 avec Hamza Ouazzani) : même résultat, 200, « Pose planifiée le mardi 29 décembre. » (`Planning-refus-responsable.png`, qui montre bien l'acceptation, `Planning-apres-pose-acceptee-s28.png`, `Planning-rejeu-pose-acceptee.png`, `Planning-rejeu-s28.png`)
- **G2 — MAJEUR. Le remède proposé par l'écran est refusé pour la mauvaise équipe.** Équipe Hamza absente le 29. Le panneau continue de proposer « Riad Fassi au mardi 29 avec Hamza Ouazzani (Équipe Youssef) ». Validé tel quel : 409 « Équipe Hamza indisponible : formation sécurité. Choisissez une autre date ou une autre équipe ». L'utilisateur a justement choisi une autre équipe. (`Planning-remede-propose-refuse.png`)
- **G3 — MOYEN. Changer de technicien ne change pas d'équipe.** Omar Tazi confié à Karim Poseur n'apparaît pas sur la ligne « Équipe Karim » mais sur une ligne neuve « Karim Poseur ». Le remède annoncé « (Équipe Youssef) » ne remplirait donc pas la ligne de l'Équipe Youssef. (`Planning-apres-pose-acceptee-s28-bas.png`)
- **G4 — MOYEN. Les deux remèdes visent le même créneau.** Omar Tazi ET Riad Fassi sont proposés à l'Équipe Youssef le mar. 29 : suivre les deux crée un nouveau conflit. (`Planning-etat-remis.png`)
- **G5 — MOYEN. Déclarer une absence sur un jour déjà pris ne prévient pas.** Équipe Karim absente le lun. 28 où elle pose l'Hôtel Al Kasbah : aucun avertissement, aucun conflit au Planning ; l'écran Aujourd'hui dit pourtant « Hôtel Al Kasbah, jour 4 (à déplacer) ». (`Planning-indispo-karim.png`)
- **G6 — MOYEN. Une pose sans conflit ne se redate pas depuis le Planning.** La carte n'est qu'un lien vers la fiche, où « Pose prévue le » est en lecture seule. Pour remettre Omar Tazi, il a fallu trouver « Autres vues », « Calendrier techniciens », puis « Semaine ».
- **G7 — MOYEN. La recherche n'amène pas au résultat.** « Idrissi » estompe toute la partie visible ; la seule carte trouvée est à y = 876, sous le bord de la grille (836). L'écran semble dire « rien trouvé ». (`Planning-recherche-idrissi.png`)
- **G8 — MOYEN. Ligne « Hamza Chef » trompeuse.** « Libre » les 23, 25, 26 et 27 et « 1 jour » de charge, alors que son équipe est sur l'Usine Atlas ces jours-là. (`Planning-grille-bas.png`)
- **G9 — MINEUR. Titre collé au bord haut** des petites fenêtres de confirmation (« Passer outre en tant que directeur ? », « Retirer l'indisponibilité », « Prévenir Omar Tazi ») : environ 8 px au-dessus contre 20 px en bas.
- **G10 — MINEUR. Liste « Technicien »** : 14 noms sans équipe, dont Directeur et Responsable ; rien ne dit qui est absent à la date choisie.
- **G11 — MINEUR. Technicien : « Aucun chantier sans date. »** alors que deux existent et ne lui sont pas montrés. Ailleurs l'écran dit honnêtement « Non visible ».

## Points demandés, vérifiés

- « 3 équipes » : juste (3 équipes ; les personnes seules et « Sans équipe » ne comptent pas).
- Pastille d'équipe : ronde, 34×34, y compris avec 4 lignes de texte et plus.
- Semaine du 21 : le cadre tient dans 900 px, légende visible à y = 853.
- Conflit du jeudi : dit, daté, personne nommée, fenêtre préremplie. Forme : voir E1.
- Congé d'une personne : hachuré, nommé (« Congé, Hamza Ouazzani »).
- Absence lue pareil sur la ligne de l'équipe et sur celle de la personne (Équipe Karim et Karim Poseur, mêmes jours, même motif).
- Météo : n'affirme rien pour les chantiers sans position (« les autres n'ont pas de position »).
- Refus en Responsable, quand la pose est rattachée à l'équipe absente : clair, nomme équipe, date et motif (`Planning-refus-equipe-responsable.png`). Il ne marche que dans ce cas (G1, G2).
- « Passer outre » proposé au Directeur, effet et trace annoncés ; ouvert puis annulé, rien d'écrit (`Planning-passer-outre-directeur.png`).
- Retrait : confirmé à l'écran, vérifié après rechargement ; seul le congé du semis reste (`Planning-retrait-verifie.png`).
- rev_technicien : ni « Indisponibilité », ni « Régler », ni « Retirer », ni « Planifier » ; glisser une carte ne fait rien ; « Calendrier techniciens » dit « Lecture seule : déplacer une intervention demande le droit “Assigner techniciens” ». Aucune écriture partie. Aucun montant à l'écran ni dans les réponses reçues (planning, calendrier, matériel).

## À vérifier (non prouvé)

- Vue Carte : fond gris, sans doute parce que la pile n'a pas accès aux tuiles.
- Barre de défilement de la grille : pas visible dans le navigateur de test ; à regarder sur un vrai poste.
- Glisser une carte « Prête » : aucune dans le semis (E12).

## Données changées

- Indisponibilités créées puis RETIRÉES : Équipe Karim 28 au 30/12, Équipe Hamza 29/12, Équipe Youssef 29/12 (rejeu). Le congé du semis (Hamza Ouazzani, 28/12) n'a pas été touché.
- Omar Tazi (CHT-202612-0001) déplacé deux fois (30/12 avec Karim Poseur, puis au rejeu 29/12 avec Hamza Ouazzani), REMIS chaque fois : intervention au 24/12 avec Hamza Chef, chantier au 31/12 avec Nadia Berrada. Restent des lignes d'historique et un compteur de reports à 10 (0 au départ).
- Accueil « Bienvenue chez Taqinor » fermé par « Plus tard » pour les comptes utilisés.

## Sort des écarts et défauts du tour 2

Lu après avoir écrit le verdict ci-dessus. Bilan : 5 RÉGLÉ, 9 PARTIEL, 2 NON FAIT, 0 RÉGRESSION, 1 gardé par décision.

| tour 2 | sort | constat du tour 3 |
|---|---|---|
| 1. « 6 équipes » pour 3 | RÉGLÉ | « 3 équipes » les semaines du 21 et du 28. |
| 2. Pastille de 28 px dès 4 lignes | RÉGLÉ | 34×34 au-dessus du nom, même avec 6 lignes. |
| 3. Page de 1 211 px, légende hors écran | PARTIEL | Légende visible (y 853). La page fait encore 1 115 px à cause de la Charge, et la grille défile maintenant à l'intérieur (668 px sur 1 157), ce que le tour 2 n'avait pas (E9, E10). |
| 4. Case du conflit presque vide, avertissement flottant, trou du samedi | PARTIEL | Avertissement dans le cadre, samedi enchaîné. Le cadre du jeudi coupe le texte de la carte étalée (E1). |
| 5. Ligne météo sur deux lignes | RÉGLÉ | « Météo sur les sites » et sa phrase, une ligne chacune. |
| 6. Carte étirée sans la ville | PARTIEL | Ville revenue dans le titre. Reste « jours 1 à 2 sur 2 » et un détail sur 2 lignes pour Youssef Bennani. |
| 7. Absence d'une personne non hachurée | RÉGLÉ | Hachurée et nommée. |
| 8. « Proposé ici » jamais visible | PARTIEL | Dit en texte sous l'équipe ; la case pointillée n'existe toujours pas (E5). |
| 9. Colonne de droite trop courte, bloc bleu 280 px | PARTIEL | Colonne remplie jusqu'à 884 la semaine du 28 ; bloc bleu toujours à 280 px avec deux conflits. |
| 10. Panneaux absents, détail 12 px, sous-titre en Archivo | NON FAIT | Les trois sont inchangés (mesuré : « prêts à poser, sans date » en Archivo 13 px, « 4,6 kWc » en 12 px). |
| 11. « Autres vues » | gardé (d) | Inchangé. |
| G1. Pose sur équipe absente | PARTIEL | Le geste exact du tour 2 est TOUJOURS accepté. Le refus n'existe que si la pose est déjà rattachée à l'équipe absente, et il crée un nouveau défaut (G2 de ce tour). |
| G2. Absent sur une ligne, « Libre » sur l'autre ; pose hors de l'équipe annoncée | PARTIEL | Absence lue pareil sur les deux lignes. La pose va toujours sur une ligne personnelle (G3 de ce tour). |
| G3. « Aucun risque annoncé » à tort | PARTIEL | La phrase dit maintenant ce qui n'est pas couvert. La bande disparaît encore quand Omar Tazi quitte la semaine (E14). |
| G4. « L'acompte encaissé est exigé » en replanification | RÉGLÉ | « Le statut du chantier ne change pas. » |
| G5. Calendrier techniciens illisible | PARTIEL | Noms lisibles. Dimanche toujours coupé à droite à 1440, et une plage du 24 au 31 n'affiche que 7 jours (le 31 manque). |
| G6. Liste Technicien | NON FAIT | Inchangée (G10 de ce tour). |
