# Lot 11 — R4a (relecteur en direct, pile 89ca26be9, 04/12/2026)

Scripts et captures : `C:/dev/taqinor-pile-revue/tmp/lot11/R4a/`. Calepinages d'essai créés : 80 (lead d'essai, aucun devis envoyé).

| ID | verdict | ce qui a été vu (≤ 25 mots) | parcours / preuve |
|---|---|---|---|
| ACAL1918 | PROUVEE | Cal. 80 (plat 10×7, cible « 6 (Factures du lead) ») : ligne « ✓ Recommandé … 6 », clic, en-tête « 6 panneaux · 4,29 kWc » ; 171 lignes, 0 doublon de texte. Cible 6 et non 5. | c2.mjs/c2b.json, c2b_apres_clic.png |
| ACAL1919 | PROUVEE | Carte : « 6 panneaux · 4,32 kWc … La plus dense en plein sud : 20 tiennent au total à 0°, paysage, 6 posés pour votre cible. » | c4.mjs, c4_densite.png |
| ACAL1925 | PROUVEE | Largeur, Rotation, Rotation du site, Décalage de la copie, Module du pan : étiquette au-dessus (champ y = étiquette +20), sélecteur x 1087-1377 dans panneau 1040-1424. | c4.mjs/c4.json, c4_pan.png, d1_module.png |
| ACAL1915 | PROUVEE | Cal. 80 lié à un devis (brouillon, non envoyé) : resultat/ donne ecart_devis null + ecart_devis_motif ; onglet Expert « Économie » affiche la même phrase « Écart au devis non calculé : ce devis imprime une production recalculée à son rendu… ». | m1.mjs, m1_eco.png, m1.json |
| ACAL1916 | DEFAUT | Cal. 84 (2 pans, enregistré, rouvert, Expert) : clic « Voir » sur l'autre pan fait passer l'en-tête de « Enregistré à 18:07 » à « Modifications non enregistrées » (+ bouton Enregistrer) ; un PUT brouillon part. Aussi cal. 80 : clic sur l'étape Toit seul produit le même passage. | f1.mjs, f2.mjs, f1_apres_voir.png |
| ACAL1926 | PROUVEE | Cal. 80 (toit enregistré), Toit, Expert, « Effacer » puis confirmer : 1 `.maplibregl-marker`, carte « 1 · Localisez le toit : tapez l'adresse, puis cliquez le premier coin ». Calepinage de test, pas 2036. | e1.mjs, e1_apres.png |
| ACAL1914 | NON-JOUEE | Aucun résultat simulé incomplet sur la pile (10 simulés, tous complets). Cas complet vu : carte Panneaux « Production la première année 14310 kWh » = P50 servi ; sans simulation : libellé « estimation ». | p1/q1 scripts, API resultat/ |
| ACAL1828 | NON-JOUEE | Mesures html.dark 1440×900 conformes : étape active #e2b54a/#0c1335, « Générer le devis » #f3f5fb/#0c1335 (cal. 84), panneau #121a3f rayon 20, bandeau rgba(12,19,53,.82) flou 18. Assombrissement de la carte non vérifiable : imagerie satellite indisponible (fond neutre). | n1.mjs, n2.json, n1_toit_sombre.png |
