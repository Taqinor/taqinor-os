# TelJournee (Ma journée) — seconde passe : PROCHE (passe 1 : PROCHE)

Pile chl5, sha e83a4ced0, rev_technicien, 390×844 tactile, date du serveur 22/12. Captures `preuve-2/TelJournee-reel.png` et `-reel-entier.png`. 0 erreur de console, 0 réponse 4xx/5xx.

## Écarts restants, du plus visible au moins visible
| n° | type | mesure | où / code probable |
|---|---|---|---|
| 1 | a | Le contenu déborde de la vue : `.layout-content` fait 946 px de haut pour 844 visibles. Le bouton « Il me manque du matériel » (y 686 à 734) passe sous le bouton doré « Continuer le chantier » (y 716 à 772) : 18 px sont cachés. Le pli « Carte et liste du jour » (y 752, 52 px), absent de la maquette, est entièrement caché. Dans la maquette, tout tient sans défiler. | bas / `MaJourneePage.jsx` (pli l.593), `67-ma-journee.css` `.ch-journee__manque` `.ch-journee__plus` |
| 2 | a | Le libellé de la carte « Check-list du chantier · 2 points cochés aujourd'hui » s'étale sur 2 lignes (286×42). La maquette tient sur une ligne (« Check-list du jour »). La carte gagne environ 20 px. | carte du haut / `MaJourneePage.jsx::ChantierEnCours` |
| 3 | a | La ligne « Check-list du chantier » s'étale sur 2 lignes (136×48, en 16 px). La maquette dit « Check-list », sur une ligne. | À faire / `.ch-journee__libelle` |
| 4 | a | « Demain mercredi 23 · Usine Atlas Plast, jour 4 sur 4 » s'étale sur 2 lignes (280×45). La maquette tient sur une ligne. | Ensuite |
| 5 | a (état) | La pastille dit « Prochaine intervention » et le bouton « Continuer le chantier » s'affiche, alors que la Fin de journée de cette même intervention dit « Journée terminée ». C'est R5-3 du rejeu 5, qui reste. | carte du haut / `MaJourneePage.jsx:250` |
| 6 | c | « À charger demain matin » affiche « à renseigner » en italique, sans le lien « Voir la liste ». Il n'y a pas non plus de « Départ du dépôt à 07:30 », car `heure_depart_depot` vaut null. | Ensuite |
| 7 | b/c | Pas de bouton « Appeler le client » (contact du site non servi). « Tout est envoyé » au lieu de « 3 à envoyer ». 0 photo, 100 sur 222. | données |

## Sort des écarts de la passe 1
1 « Suivi actif · Pourquoi ? » : **réglé**, la carte commence à y=72. 2 Appeler : **non fait** (b/c). 3 la ligne Check-list n'était pas cliquable : **réglé**, c'est maintenant un bouton avec chevron. 4 la nomenclature dans « À charger » : **partiel**, le jargon a disparu mais il reste « à renseigner », sans lien. 5 Départ 07:30 : **non fait** (c). 6 « Il me manque » sous le doré : **non fait** (686 contre 716). 7 pli « Carte et liste du jour » : **non fait**. 8 et 9 : données.
