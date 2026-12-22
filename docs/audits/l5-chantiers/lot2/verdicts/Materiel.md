# Matériel (1440×900), relecteur neuf du lot 2

Pile `chl5` (assemblage 4380e184c), compte `rev_responsable` (puis `rev_technicien` à 390×844), horloge figée au
21/12/2026 10:30. Maquette : `maquettes/captures/Materiel.png`.
Preuves : `lot2/preuve/Materiel-reel.png`, `Materiel-reel-entier.png` (page de 1162 px, donc 262 px à faire défiler) et
`Materiel-geste.png` (« Fixer la date »). Le scratchpad contient j3.json, j5.json, api-j4.json, X-riad.png et T-mat.png.

## Verdict : PROCHE

La structure de la maquette est là : carte noire « Poses des 7 prochains jours » avec ses puces de jours, « Complets »,
« En attente de livraison », « Manques à commander », la liste « Par chantier, dans l'ordre des poses » avec la barre
d'articles et la pastille d'état, puis « À commander maintenant » et « À charger demain matin ». Les lignes passent à la
ligne au lieu d'être coupées par « … » : aucun élément n'a de `text-overflow: ellipsis` qui déborde. On remarque surtout
trois écarts :
- l'état « prêt à poser » contredit l'acompte attendu ;
- Villa Idrissi a une date de pose que le Planning ignore ;
- la liste de chargement mêle une prestation aux articles, et les unités ne sont jamais accordées.

## Écarts

| n° | type | mesure | où |
|---|---|---|---|
| 1 | a | Villa El Amrani et Boulangerie Nour : « Complet, prêt à poser dès qu'une date est fixée » avec « Fixer la date ». Le dialogue ouvert dit « l'acompte encaissé est exigé » (Materiel-geste.png), et le Planning montre ces deux chantiers « Attend l'acompte » (`a_placer[].manques = ["acompte"]`). Une même page dit « prêt » à l'utilisateur, une autre dit « bloqué ». | Par chantier |
| 2 | a | Villa Idrissi apparaît « Lun. 21 · équipe à choisir · Complet, prêt à poser » (`materiel.chantiers[].date_pose = 2026-12-21`, `equipe: null`). Le Planning ne la montre nulle part : ni dans la grille de lundi, ni dans « À placer » (Planning-reel.png). Aujourd'hui la compte dans « Prêts à poser · date fixée ». | Par chantier |
| 3 | a | « À charger demain matin » contient « 1 unité installation et mise en service », une prestation qui n'est pas un article à charger. Les unités ne sont pas accordées : « 216 unité panneau », « 20 unité de câble solaire 6 mm² (au mètre) » au lieu de « 20 m ». La maquette dit « Câble 6 mm² × 20 m » et « 60 panneaux · 4 rails ». | droite, et ligne « Manque » de Riad Fassi |
| 4 | a | Omar Tazi : « équipe à choisir », alors qu'Aujourd'hui et le Planning le donnent à « Hamza Chef ». | Par chantier |
| 5 | a | Hauteur de 1162 px contre 900 : 9 lignes au lieu de 5, et « À charger demain matin » s'étire sur 6 lignes. En partie donnée (b). | page |
| 6 | d | « Préparer la commande » est remplacé, pour le responsable, par « Commander est réservé aux personnes qui ont le droit d'acheter. ». Pas de « Nouveau chantier », pas de « Ctrl K » dans le champ. | droite, en-tête |

## Gestes
- Recherche « Riad » dans le champ d'en-tête : la page montre 1 ligne (Riad Fassi) et le sous-titre devient « 1 à venir, 0 sur le chantier, selon la recherche » (j5.json). L'annonce de la lane est vraie et le N6 du lot 1 est réglé. Les cartes du haut ne suivent pas la recherche (« Complets 5 »).
- « Fixer la date » (El Amrani) ouvre « Planifier la pose · Villa El Amrani ». Le titre a de la marge. Le dialogue a deux champs (Date de pose, Technicien) et aucun champ équipe. Fermé par Échap, rien n'a été validé.
- En technicien (390×844) : la page explique « Vous voyez le chargement du lendemain ; le reste du matériel est réservé aux personnes qui gèrent l'approvisionnement. » puis montre la liste à charger. Il n'y a plus de 403 : le N1 du lot 1 est réglé. Aucun montant n'est affiché (T-mat.png).
- 0 erreur console, 0 réponse 4xx/5xx.

## Sort des écarts du lot 1 (Materiel-T2)
| lot 1 | sort |
|---|---|
| N1 403 en technicien | réglé |
| N2 lignes coupées par « … » | réglé |
| N3 « Liste limitée à 60… » en haut | réglé (absent du haut) |
| N4 « Donner des nouvelles » mène à la fiche | non revérifié |
| N5 titre du dialogue collé | réglé |
| N6 sous-titre qui ignore le filtre | réglé |

## À vérifier
- Si « Planifier la pose » refuse vraiment El Amrani faute d'acompte (non validé, sur consigne).
