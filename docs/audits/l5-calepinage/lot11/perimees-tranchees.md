# Tâches « périmées / doublons » tranchées par lecture (lot 11)

Méthode : pour chaque A de `preuves-dues-lots-precedents.md` § « Probablement périmées », lecture de la ligne entière de A et de B dans `docs/plans/PLAN_AUDIT_CALEPINAGE.md`, état de B (`[x]` + `couvre` dans `docs/audits/acceptation/ACAL/*.md`, `[BLOCKED…]`, `[ ]`).

Constat : les 33 B sont toutes des « Reprise d'ACALxxx (partiel) » écrites au tour 2/3 du L5 sur un défaut RÉSIDUEL de A (code de A déjà livré). Aucune ne reprend les clauses d'origine de A : prouver B ne prouve pas A. Le seul vrai doublon (même tâche réécrite) n'existe pas dans la liste. L'heuristique d'exclusion était donc fausse : les 33 retournent dans la file. Aucune n'est SANS OBJET : les symboles visés par A existent encore (`git grep -F` ok sur `rp9-sun-controls`, `motifPanExistant`, `alignementRangees`, `chassisPavage`, `TableauTensions`, `controle_chaine`, `_arret_rapide`, `_phases_du_raccordement`, `gabarit_verification_max_jours`, `propositionTemperatures`, `lireOmbre`, `htmlLegendeAcces`, `computeSiteStats`, `cal-terrain-kwc`, `libelleEtat`, `previewFreeDrag`, `collerSelection`, `plan-lestage`, `alertes_du_systeme`, `cal-pan-heure`, `Les équiper`). B déjà prouvées : 1823, 1822, 1513, 1524, 1521, 1545, 1546.

| A | B | état de B | verdict | clause restante ou preuve du retrait |
|---|---|---|---|---|
| ACAL423 | ACAL1818 | BLOCKED (code livré, preuve due ACAL1449) | À REJOUER | Barre d'outils sans débordement, cibles ≥ 44 px des boutons/puces `.rp9-host` à 390 × 844 ; B ne reprend que le curseur « Heure du soleil » (menu tiroir → ACAL1807, champs Horizon → ACAL1815) |
| ACAL428 | ACAL1823 | [x] couvre 2026-12-04-89ca26be9 | À REJOUER | Migration des 11 panneaux hors liste L / sortie de PLAFOND ; B ne retire que `bg-black/` et `bg-white/` (reprise « partiel ») |
| ACAL429 | ACAL1823 | [x] couvre 2026-12-04-89ca26be9 | À REJOUER | Migration des 8 écrans racine hors liste L / PLAFOND ; B = fond de champ seul |
| ACAL434 | ACAL1820 | BLOCKED (code livré 24/11) | À REJOUER | Barre `#rp9-sun-controls` (curseur 6-18 h, saisons, date, lecture jour/année) dans `BuilderDom.jsx` ; B = ombre portée des obstacles, autre promesse |
| ACAL437 | ACAL1822 | [x] couvre 2026-11-23-f7d5f1a7e | À REJOUER | Squelettes du repli `Suspense` de `Rail.jsx` et des 4 autres écrans d'attente (Dossiers, Schéma, Pertes, Production) ; B = squelette de l'étape Résultats |
| ACAL441 | ACAL1821 | BLOCKED (code livré 26/11) | À REJOUER | Légende construite par `solarAccessColorRGB` (3 repères) qui disparaît à l'extinction, période évaluée ; B = texte de la note et séparation des bornes |
| ACAL607 | ACAL1513 | [x] couvre 2026-11-23-f7d5f1a7e | À REJOUER | Repli `computeSiteStats` sur `moduleWc` (176 × 710 → 124,96), `moduleWc` absent/nul/négatif ⇒ `kwc` null + motif (jamais 0), `moduleFor` prioritaire, totaux bâtiment/site ; B = lisibilité du tableau (réserve « ok ») |
| ACAL610 | ACAL1511 | BLOCKED (code livré 26/11) | À REJOUER | Cellule `cal-terrain-kwc` 124,96 + plan relu d'une surface enregistrée sans `kwc` recalculé ; B = disposition en colonne étroite |
| ACAL935 | ACAL1535 | BLOCKED (code livré, preuve due ACAL1554) | À REJOUER | Cadre de génération du devis (`BoutonDevis`, « À compléter : N points », jamais « indéterminé ») ; B ne traite que le résumé d'affectation |
| ACAL551 | ACAL1529 | BLOCKED (code livré, preuve due ACAL1554) | À REJOUER | Silhouette rouge (contrainte dure) à la position visée, disparue au relâchement sans rien déplacer ; B = cohérence note/résultat et silhouette ambre |
| ACAL552 | ACAL1533 | BLOCKED (code livré, preuve due ACAL1554) | À REJOUER | Deux lignes chiffrées Portrait/Paysage (panneaux, accès moyen) sur toit ombré, rien sans obstruction ; B = cohérence du chiffre avec la pose obtenue |
| ACAL553 | ACAL1528 | BLOCKED (code livré, preuve due ACAL1554) | À REJOUER | Ctrl+C / Ctrl+V d'un pan A vers un pan B, tout ou rien avec refus nommé ; B = une seule note après collage réussi |
| ACAL554 | ACAL1527 | BLOCKED (code livré, preuve due ACAL1554) | À REJOUER | Report des réglages (module, type, pente, face) aux pans cochés, re-pavage, liste des pans déjà réglés ; B = annulation de ce report seulement |
| ACAL565 | ACAL1534 | BLOCKED (code livré 26/11) | À REJOUER | PDF `plan-lestage.pdf` (modules teintés, lest par module, mention de source, refus avec motif, pièce d'exécution) ; B = bouton « Aperçu » et mention en une phrase |
| ACAL568 | ACAL1531 | BLOCKED (code livré 26/11) | À REJOUER | Alertes `zone_serrage` et `porte_a_faux` dans `bom-fixation` sur valeurs déclarées, silence sans zone ; B = module lu sur le pan sans devis |
| ACAL574 | ACAL1524 | [x] couvre 2026-11-23-f7d5f1a7e | À REJOUER | Refus nommé, sans écriture, de pivoter / redimensionner / changer de module / re-paver / « Déplacer les panneaux » sur pan `existant` ; B = aspect grisé et motif visible |
| ACAL584 | ACAL1521 | [x] couvre 2026-11-23-f7d5f1a7e | À REJOUER | Alignement Gauche/Centre/Droite/Justifié (0,065 m de chaque côté à 1 cm), revalidation `checkPanelAt`, compte inchangé ; B = Ctrl+Z et relecture du sélecteur |
| ACAL585 | ACAL1523 | BLOCKED (code livré 25/11) | À REJOUER | Châssis N × M lu/écrit dans `zones[].chassis`, saisie sous « Personnaliser la disposition », pavage en blocs de 20, sans saisie pavage inchangé ; B = rangs jointifs et note |
| ACAL619 | ACAL1544 | BLOCKED (code livré, preuve due ACAL1554) | À REJOUER | Bulle de tension sous « Affecter la sélection » et chiffres servis (« Voc à froid 594 V / 1 000 V… ») ; B = mise en page et formats du tableau |
| ACAL627 | ACAL1545 | [x] couvre 2026-11-23-f7d5f1a7e | À REJOUER | Endpoint `controle-chaine` : 400 nommant `temperature_min_c`, 404 produit d'une autre société, fiche incomplète ⇒ `indetermine` + `manquantes`, rien écrit ; B = repli 70 °C du chaud (même route) |
| ACAL628 | ACAL1546 | [x] couvre 2026-11-23-f7d5f1a7e | À REJOUER | Champ vide désigné sous le champ fautif, « de 12 à 20 modules par chaîne », cibles ≥ 44 px / texte ≥ 12 px, onglet monté dans `onglets.js` / `parcoursGuide.js` ; B = bloc unique et température chaude non exigée |
| ACAL647 | ACAL1509 | BLOCKED (code déjà présent, preuve due) | À REJOUER | Seuil vide ⇒ aucune proposition, seuil saisi ⇒ « N modules ombrés… », liste calculée par le serveur ; B = le clic « Les équiper » ne défait pas les chaînes |
| ACAL675 | ACAL1550 + ACAL1551 | BLOCKED (1550 preuve due ACAL1554 ; 1551 code livré 26/11) | À REJOUER | Question côté serveur (`checklist_protections`), « non renseigné » affiché tel quel, organe en nomenclature ; B1550 = champ écran, B1551 = dessin du schéma : l'ensemble couvre l'écran et le schéma mais pas la check-list serveur ni la nomenclature |
| ACAL687 | ACAL1512 | BLOCKED (code livré, preuve due ACAL1554) | À REJOUER | Verdict `evaluer-electrique` lit `phases` de Saisies électriques sans saisie de raccordement, en le disant ; B = l'écran Raccordement (`GET raccordement/`) |
| ACAL824 | ACAL1548 | BLOCKED (code livré 26/11) | À REJOUER | Clé société `gabarit_verification_max_jours`, avertissement « vérifié il y a plus de N jours » (400 j / N = 365), aucun avertissement sans N ; B = ligne « Vérifié le » sans fichier déposé |
| ACAL957 | ACAL1819 | [ ] non cochée | À REJOUER | Filtres repliés sous 768 px : bouton « Filtres » `aria-expanded` ≥ 44 px, pastille « N actifs », tout affiché à ≥ 768 px ; B = première carte lisible au premier écran (B dit que le repli est fait) |
| ACAL974 | ACAL1549 | BLOCKED (code livré, preuve due ACAL1554) | À REJOUER | Proposition de températures sous les champs vides, bouton « Utiliser ces températures », rien si pas de TMY ; B = proposition pour la source « TMY + NOCT fiche » |
| ACAL1295 | ACAL1514 | BLOCKED (code livré, preuve due ACAL1554) | À REJOUER | Deux cartes « Couvrir la facture » / « Le plus de panneaux », « Recommandé » sur la première, trois choix de pose écrivant la valeur actuelle ; B = chiffres des deux cartes |
| ACAL1296 | ACAL1532 | [ ] non cochée | À REJOUER | Alerte absente sans conseil, « Retirer ces N panneaux » = bouton actuel (écrit le document), « Garder » ferme sans écrire ; B = alerte dès l'ouverture d'un dossier enregistré et sans seuil |
| ACAL1297 | ACAL1515 | BLOCKED (code livré, preuve due ACAL1554) | À REJOUER | Pastille à quatre chiffres, lecteur jour/heure pilotant `rp9-sun-hour` et `data-sun-season`, dégradé de légende ; B = panneaux teintés et position de la pastille |
| ACAL1298 | ACAL1532 | [ ] non cochée | À REJOUER | Assemblage complet de l'étape Panneaux (menu du panneau, deux cartes, sens de pose, alerte, « Raccorder les panneaux → », relecteur FIDÈLE) ; B ne reprend que l'alerte d'ombre |
| ACAL1299 | ACAL1516 | BLOCKED (code livré, preuve due ACAL1554) | À REJOUER | Pastille (Chaînes, Onduleur, Câble), barre d'actions, légende des chaînes lues de l'affectation servie, rien d'inventé ; B = couleur des modules par chaîne |
| ACAL1300 | ACAL1543 | BLOCKED (code livré, preuve due ACAL1554) | À REJOUER | Assemblage de l'étape Électrique (carte onduleur, « Comparer avec N autres onduleurs », carte Schéma, « Voir les résultats → », relecteur FIDÈLE) ; B = hauteur et boutons de « Prêt à envoyer ? » |

## ABSORBÉE par une tâche déjà prouvée
(aucune)

## ABSORBÉE par une tâche à prouver (avec B)
(aucune)

## À REJOUER
ACAL423, ACAL428, ACAL429, ACAL434, ACAL437, ACAL441, ACAL607, ACAL610, ACAL935, ACAL551, ACAL552, ACAL553, ACAL554, ACAL565, ACAL568, ACAL574, ACAL584, ACAL585, ACAL619, ACAL627, ACAL628, ACAL647, ACAL675, ACAL687, ACAL824, ACAL957, ACAL974, ACAL1295, ACAL1296, ACAL1297, ACAL1298, ACAL1299, ACAL1300

## SANS OBJET
(aucune)
