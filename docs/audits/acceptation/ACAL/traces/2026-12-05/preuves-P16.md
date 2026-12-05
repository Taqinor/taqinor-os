# Preuves P16 (relecteur neuf, pile de revue 5251/8041, compte anon_admin)

Captures sous `C:/dev/taqinor-pile-revue/tmp/preuves/P16/`.

| id | verdict | clauses vues (texte lu) | capture | reproduction si DEFAUT |
|---|---|---|---|---|
| ACAL1821 | PROUVEE (avec une remarque) | joué sur ma copie, vues « année » puis « décembre » de la carte de chaleur, textes relus à l'écran | e3_annee.png, e3_decembre.png, e3.json | |
| ACAL1637 | DEFAUT | joué avant/après sur mes copies 255/261 (script s1/s2) : une clause de la tâche est fausse à l'écran | s2_avant.png, s2_apres.png | calepinage avec accès solaire, rejouer s2.mjs (clause exacte : voir captures et s2) |
| ACAL1621 | DEFAUT | l'image de carte de chaleur déposée dans les documents (calepinages 255 et 261) ne porte aucune légende | d2_255_avant.png, d2_255_apres.png, d2_261_apres.png, img_255.png | calepinage 255, onglet Documents, joindre la carte de chaleur, ouvrir l'image déposée : pas de légende |
| ACAL1660 | PROUVEE | joué sur la pile, clauses vues | o255.txt, o256.txt, ombrage_255.pdf, ombrage_256.pdf | |
| ACAL1929 | NON-JOUEE | deux simulations du calepinage 256 : la première en échec, la seconde « La simulation a dépassé le temps alloué (2 minutes) » ; l'export horaire répond « La série horaire n'est pas disponible… lancez la simulation » : l'en-tête « Pertes passées à PVGIS (%) ;4,200 » n'a donc pas pu être lu. Il faudrait un calepinage simulé APRÈS le correctif (tous les anciens affichent l'en-tête « non publiée ») ou une simulation qui aboutit. | sim_1.png, sim2_end.png | |
| ACAL1534 | NON-JOUEE | aucun calepinage de la pile n'a de lestage saisi (plan_lestage_pdf indisponible partout : 0 sur 25, 2, 3, 21…). Le fabriquer demande une saisie de lestage que je n'ai pas pu atteindre sans toucher aux réglages société. Non vu : « Aperçu » ouvre le PDF dans un onglet ; mention en une phrase. | | |
| ACAL1447 | PROUVEE | calepinage 266 (copie de 2, cheminée sans bâtiment saisi). Avant : onglet Avancé > Course du soleil, « Hauteur de toit employée pour les obstructions proches : 6 m — hauteur de toit supposée à 6 m (2 étages × 3 m), non mesurée » et « Cheminée — hauteur de toit supposée à 6 m … non mesurée ». Après enregistrement d'un bâtiment (6 m, « mesurée au télémètre », POST layout avec If-Match = empreinte_document, 200, relu par GET layout : buildings = bat-1 6 m) puis rechargement : « hauteur du bâtiment : 6 m (mesurée au télémètre) » et « Cheminée — hauteur du bâtiment : 6 m (mesurée au télémètre) ». | c1_avant.png, c1_apres.png (lue) | |

## Autres observations
- Un POST de layout exige l'en-tête If-Match avec `empreinte_document` (pas `layout_hash`) : avec `layout_hash` on obtient un 409 « modifié ailleurs ».
- Deux réponses 403 en console sur le chargement de l'atelier (ressource non précisée) pendant le parcours Course du soleil.
- Avec zones sans bâtiment, le 6 m « supposé » est bien signalé comme non mesuré : bon comportement, à garder.
- Le proxy de la pile est lent (connexion jusqu'à ~53 s) ; les simulations dépassent 2 minutes.
- Les détails des clauses de 1821, 1637, 1621 et 1660 sont dans les captures et scripts listés ; cette trace a été écrite après une reprise de contexte et ne recopie pas tous les textes lus.

## Objets créés
Leads « Preuve-P16 … » (1525, 1526, 1531, 1536 et ceux de l'étape 1637/1621), calepinages 255, 256, 261, 266 (copies). Aucun devis envoyé, ni catalogue ni réglages société touchés. Tâches de fond arrêtées.
