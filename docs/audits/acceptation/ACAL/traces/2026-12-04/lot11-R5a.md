# Lot 11 — R5a (relecteur en direct, pile 89ca26be9, 04/12/2026)

Scripts et captures : `C:/dev/taqinor-pile-revue/tmp/lot11/R5a/`. Calepinages d'essai créés : 86, 87, 88 (leads d'essai 1349-1351, résidentiel). Aucun devis envoyé.

| ID | verdict | ce qui a été vu (≤ 25 mots) | parcours / preuve |
|---|---|---|---|
| ACAL1945 | PROUVEE | Cal. 86 (20 panneaux posés, Guidé) : étape Toit = contour gris 10,0 × 7,0 m SANS aucun panneau ; clic « Panneaux » : les 20 panneaux reviennent (data-etape toit -> panneaux). | b1.mjs, b1_toit.png, b1_retour_panneaux.png |
| ACAL1946 | DEFAUT | Cal. 88 : refus nommé (« Le verdict électrique est bloquant ») et question de taille vus ; après « Confirmer et générer » l'écran dit « Le serveur n'a pas répondu. Réessayez dans un instant. » (pas « Devis DEV-… créé ») alors que le devis 681 existe (brouillon). Appel > 20 s (délai axios par défaut). | h3.mjs, h3.json, h3_t100000.png |
| ACAL1957 | DEFAUT | Devis 681 créé (20 panneaux) : bandeau « Aucune ligne de panneau » absent des étapes Panneaux/Électrique/Documents ; mais design-context relu : cible = 4 panneaux, source « factures », pas les 20 du devis. | j1.mjs, j1.json, k1.mjs, j1_Documents.png |
| ACAL1972 | NON-JOUEE | Aucun 201 reçu par l'écran (la requête expire avant, « serveur n'a pas répondu ») : la carte « Devis DEV-… créé — Voir le devis » n'apparaît pas, boîte non mesurable. | h3.json |
| ACAL1973 | PROUVEE | Cal. 88, Électrique > Décisions : libellé lu dans le DOM « Coupure d'urgence DC / arrêt rapide exigé ? » = `protections.questions[].question` de POST evaluer-electrique (champ protections.exigences.arret_rapide). | i1.mjs (réponse), l3.mjs, l3.json, l3_electrique.png (panneau Décisions ouvert ; champ hors cadre, texte relu au DOM) |
| ACAL1964 | DEFAUT | Cal. 91 (2 pans, Expert, 1440×900, panneau 384 px) : tableau par pan large de 438 px dans un cadre de 290 px à défilement horizontal (scrollWidth 438 > clientWidth 290) ; colonne « Surface m² » coupée. | m2.mjs, m2.json, m2_pan.png |
| ACAL1966 | NON-JOUEE | Cal. 95 (3×1,5 m, retraits 0,8 m posés en Expert) : « Aucun panneau posé », pastille « Surface trop petite pour une rangée — élargissez le tracé. » ; motif « Aucun module… » jamais affiché, tableau des pans resté périmé (1 panneau). | n5.mjs, n5.json, n4_toit.png, n5_remplir.png |
| ACAL1959 | NON-JOUEE | Non tentée : exige une simulation avec 13 Canadian posés sur défaut Jinko et lecture des étapes de simulation ; pile partagée avec R4b (une seule simulation à la fois), pas de temps pour monter le cas. | — |
