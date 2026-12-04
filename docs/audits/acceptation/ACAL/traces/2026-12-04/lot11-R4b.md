# Lot 11 — R4b (relecteur en direct, pile 89ca26be9, 04/12/2026)

Scripts et captures : `C:/dev/taqinor-pile-revue/tmp/lot11/R4b/`. Dossiers d'essai créés : calepinages 81 et 82 (leads 1344 et suivant, résidentiel). Aucun devis envoyé. Aucun calepinage d'un autre relecteur modifié.

| ID | verdict | ce qui a été vu (≤ 25 mots) | parcours / preuve |
|---|---|---|---|
| ACAL1936 | PROUVEE | Calepinage 81, 1440×900, étape Électrique : chacun des 3 « Régler » (Dossier, Terre, Chutes) défile le panneau (scrollTop 602) : titre de section + début du contenu dans la zone visible (y 622-800). | `e2_dossier.png`, `e2_terre` (mesures `e2.json`), `e2_chutes.png` ; réserve : « Dossier » et « Terre » ouvrent tous deux « Décisions » (`?onglet=decisions-electriques`), pas « Verdict » |
| ACAL1937 | NON-JOUEE (partielle) | Rail « 3 à régler » = pastille « 3 points à régler » ; Documents « 4 points à régler » = 1 (Panneaux) + 3. Section Verdict : plus d'« À compléter : N points », mais « Bloquant : 1 ». | `d1_docs.png`, `v1_verdict2.png`, `e2_verdict.png` ; état « À compléter » (dossier non bloquant) non atteint |
| ACAL1942 | PROUVEE | Toit sans contour 1440×900 : « Localiser » bouton blanc à filet, seul aplat doré mesuré = « Poser les panneaux » (rgb 226,181,74). Expert > Pertes : « Recalculer » blanc à filet, 0 bouton doré ; l'or restant = barres de données. | calepinage 85 (neuf) t1_toit.png, t1.json ; calepinage 81 Expert > Résultats x2_b.png, x2.json (tmp/lot11/R4b) |
| ACAL1940 | NON-JOUEE | Calepinage sans onduleur introuvable : avec panneaux posés l'onduleur est désigné d'office (« 1 onduleur 5 kW ») ; sans panneaux, la ligne « puissance de l'onduleur » n'apparaît pas. Clause non atteinte. | o1.json (calepinage 85), r2.json (82) |
| ACAL1933 | NON-JOUEE | Simulation du calepinage 82 : « a dépassé le temps alloué (2 minutes) » après 552 s ; aucune tuile « Écart avec PVGIS » n'a pu s'afficher. | r2_res.png, r2.json |
| ACAL1934 | NON-JOUEE | Sur le calepinage 81 la ligne « Chaleur » vaut « − 6,0 % » (calculée) : le cas « sans valeur / aucune ligne south » n'est pas reproduit ; « Démarrage rapide » non lu. | x3.json |
| ACAL1939 | NON-JOUEE | Pas de compte « N pertes » ni de « Voir les étapes » ; seul « Voir les 26 étapes » (Expert, autre composant) sur 81, non comparable à la clause. | x3.json, r2_res.png |
| ACAL1932 | NON-JOUEE | Cas hors-réseau avec batterie, groupe électrogène et seuils veille 30 % / démarrage 20 % non monté ; la simulation ne finit pas dans le délai. | r2.json |
