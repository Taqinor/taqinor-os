# Planning — lot 3, tour 1 : PROCHE (lot 2, passe 2 : PROCHE)

`/planification`, 1440×900, rev_responsable ; pile bâtie sur `eea8a886a9`, jeudi 24/12/2026, horloge du navigateur figée à 10:30. 0 erreur de console, 0 réponse 4xx/5xx. Aucune écriture : les dialogues ont été ouverts puis annulés. Fenêtre d'accueil fermée par « Plus tard », non comptée. Captures : `../preuve-1/Planning-*.png`.

La structure et la hiérarchie sont celles de la maquette (en-tête, barre, grille équipes × jours, conflit, à placer, charge, légende). Ce qui empêche FIDÈLE : la semaine ne tient pas dans la fenêtre, le bandeau météo est absent, les poses sont découpées par jour. À côté de la forme, trois défauts de vérité (G1 à G3) pèsent plus lourd que les écarts de forme.

## Écarts avec la maquette
| n° | type | mesure | où |
|---|---|---|---|
| 1 | a | La semaine du 21/12 (6 lignes) ne tient pas : page de 1853 px pour 900. Chaque bande fait 264 px, la hauteur de la plus chargée, même celle d'Équipe Karim qui est vide. On voit 2,4 équipes sur 6. La semaine du 28/12 (4 lignes, bandes de 156 px) tient. | grille ; `Planning-reel-entier.png` |
| 2 | a | Une pose de plusieurs jours est dessinée en autant de cartes que de jours (Usine Atlas Plast : 4 cartes « Jour n sur 4 » ; Bennani : 2). La maquette montre une seule carte étirée. | grille ; `Planning-reel.png` |
| 3 | a | Barre, semaine du 21/12 : le titre, le sous-titre et « Équipe indisponible » passent chacun sur 2 lignes (barre de 52 px au lieu de 44). Semaine du 28/12 : une ligne. | barre ; `Planning-barre-zoom.png` |
| 4 | a | Sélecteur : la pastille active déborde de son cadre de 4 px en bas (boutons de 44 px au lieu de 36, dans un cadre de 44). Visible sur Semaine, Mois et Carte. | `.pl-vues__choix` |
| 5 | a | En-tête : 203 px vides à droite d'« Autres vues » (bloc `ch-entete__reserve`, 189 px). La recherche est à x=548 au lieu de 699. | en-tête |
| 6 | a | La légende fixe recouvre le bas de la ligne Équipe Youssef (y=852). La colonne de côté dépasse la fenêtre : 3 équipes de la charge sur 6 sont visibles. | `.pl-legende`, `.pl-cote` |
| 7 | a | En défilant, le fond passe du beige à un gris bleuté, et le rail et l'en-tête disparaissent. | `Planning-bas-de-page.png` |
| 8 | a | Fond des cartes confirmées gris (environ #E9EAED) au lieu du bleuté #E8EBF6. Bouton du conflit : 44 px au lieu de 52. | `.pl-carte`, `.pl-conflit__action` |
| 9 | c | « Météo sur les sites » : bandeau absent, `meteo: null`. Le ciel et la température par jour ne sont pas au contrat. | `planning-semaine` |
| 10 | c | Carte « proposé ici » (bleu nuit pointillé) non servie, alors que la légende l'annonce. | `planning-semaine` |
| 11 | c | Non servis : nombre de panneaux, « 2 manquent », « En retard de 2 jours », « véhicule au garage jusqu'au… ». | `planning-semaine` |
| 12 | b | Lignes « Hamza Chef », « Solo Poseur », « Sans équipe » en plus ; aucune carte « Prête » à placer. | semis |
| 13 | d | « Nouveau chantier » non affiché (D-CHL5-12). | — |

`a_confirmer_par_client` vaut aussi `null`, sans effet visible : l'écran lit `confirmations-date-pose`.

## Défauts de vérité et de geste
| n° | gravité | constat | preuve |
|---|---|---|---|
| G1 | haute | **Le technicien lit « Libre » sur des jours où il pose.** rev_technicien est « Hamza Chef ». Son planning du 28/12 montre Équipe Hamza « Libre » toute la semaine et « 0 jour » de charge ; sa tournée (`ma-tournee`) lui donne Bennani les 28 et 29. Semaine du 21/12 : Omar Tazi (24) et Riad Fassi (26) manquent aussi, donc le conflit du samedi disparaît. Équipes Karim et Youssef sont dites « Libre » alors que le responsable y voit des chantiers. | `Planning-technicien.png`, `Planning-technicien-semaine-suivante.png` |
| G2 | haute | **Un double emploi aujourd'hui n'est pas signalé.** Hamza Chef est le 24/12 sur Usine Atlas Plast (dans Équipe Hamza) et sur Omar Tazi (ligne à son nom). La grille ne dit rien ; « Autres vues > Plan de charge » annonce « Hamza Chef — 24/12/2026 · 2 interventions ». | `Planning-bas-de-page.png`, `Planning-autre-vue-3.png` |
| G3 | haute | **« Confirmé » affiché à tort.** Bennani : jour 1 pointillé « Client à confirmer », jour 2 de la même pose plein (« Plein : confirmé »). Vue Mois : tout est plein, y compris Fassi, Tazi, Idrissi, Bennani et Ferme Aït Lahcen, à confirmer dans la vue Semaine. | `Planning-semaine-suivante-entier.png`, `Planning-mois.png` |
| G4 | moyenne | La carte de conflit promet « avec Hamza Ouazzani ». Le dialogue préremplit la date (29/12) mais laisse « Garder le technicien actuel » : valider sans relire ne tient pas la promesse. | `Planning-dialogue-conflit.png` |
| G5 | moyenne | Les poses du dimanche 27/12 (Riad Fassi, Hôtel Al Kasbah), annoncées par Aujourd'hui, n'apparaissent dans aucune semaine : la grille va du lundi au samedi. Hôtel Al Kasbah surgit à « Jour 4 sur 4 ». | `Planning-semaine-suivante-entier.png` |
| G6 | moyenne | Vue Carte : deux textes se superposent sous la carte (« 6 chantiers sans position… » et « Liste des points de la carte (accès clavier) ») ; on ne lit ni l'un ni l'autre. Le bouton Carte disparaît la semaine du 28/12, sans explication. | `Planning-carte-entier.png` |
| G7 | moyenne | Calendrier techniciens : toutes les cartes affichent « CHT-20261… » ; ni client ni numéro lisible. | `Planning-autre-vue-1.png` |
| G8 | faible | « Glissez une carte sur un jour libre » s'affiche alors qu'aucune carte n'est déplaçable (2 cadenas), et chez le technicien, dont la liste est vide. | `Planning-reel.png`, `Planning-technicien.png` |
| G9 | faible | Retirer le congé de la seule personne Hamza Ouazzani : le dialogue dit « Équipe Youssef… L'équipe redevient disponible ». | `Planning-dialogue-retirer.png` |
| G10 | faible | Charge d'Équipe Youssef : « 2 jours · jeu. 24 au sam. 26 », alors que vendredi est libre. | `Planning-reel-entier.png` |
| G11 | faible | Le choix du technicien propose aussi des comptes de bureau (Directeur, Responsable) et des prénoms seuls (Karim, Youssef). | liste relevée dans `Planning-dialogue-planifier.png` (fermée sur la capture) |

## Technicien
Aucun montant (DH, MAD, €) et aucun mot de météo à l'écran, en 1440 et en 390. Pas de carte de conflit ni de bouton « Équipe indisponible ». `meteo` vaut `null` pour lui **comme pour le responsable** : le masquage du risque météo n'est donc pas prouvé par cet essai. En 390 px, la grille se fait défiler de côté (800 px dans 361) et emporte le sélecteur : « Semaine » est coupé, « Mois » est hors écran (`Planning-technicien-390.png`).

## Sort des écarts du lot 2
| lot 2 | sort |
|---|---|
| 1. « Aucun chantier » au lieu de « Libre » | réglé (27 « Libre », 0 « Aucun chantier ») |
| 2. Lignes commençant par « · », noms coupés | réglé |
| 3. Défilement interne | réglé, mais remplacé par une page de 1853 px (écart 1) |
| 4. Sélecteur Semaine / Mois / Carte, recherche, « Tout est à jour » | réglé ; restent les écarts 3 à 5 |
| 5. « À placer » sans poignée, cadenas ni phrase | partiel : cadenas et phrase présents ; poignée non vue, faute de carte prête |
| 6. Charge, légende, nom dans le conflit, Villa Idrissi | réglé |
| 7. Météo | non fait : bandeau toujours absent, désormais de type c |

## État de la maquette non joint
- Congé hachuré « Toute l'équipe » : il faudrait saisir une indisponibilité (« Équipe indisponible », Équipe Youssef, ven. 25/12, Congé). Non fait, la mission interdit d'écrire. Le congé semé vise une personne et s'affiche en gris uni à bord pointillé, pas hachuré.
- Carte « Prête » et sa poignée : il faut un chantier prêt et sans date au semis. Le glisser-déposer n'a donc pas pu être joué.
- Confirmation d'une date de pose par le client : non jouée (écriture).

## À vérifier
- Bandeau météo et masquage au technicien, une fois une prévision en cache.
- L'enregistrement réel des dialogues (planifier, régler le conflit, indisponibilité, retirer).

## Notes sur les captures
- `Planning-ECHEC-*.png` ne sont pas des preuves de défaut : la fenêtre d'accueil masquait la page, ou mon script avait déjà quitté l'écran. Gestes rejoués avec succès ensuite.
- La carte est prise horloge vive (même jour) : figée, elle bloque l'apparition des tuiles et la carte reste grise.
- `Planning-carte-point.png` montre l'écran de chargement ; le clic sur le repère ouvre bien la fiche du chantier.

## À ne pas casser
Carte de conflit et son remède chiffré, contour pointillé « Client à confirmer », cadenas avec la raison, recherche qui estompe le reste, clic sur une carte qui ouvre la fiche, légende à 4 entrées.
