# Preuves P27 (en cours d'écriture au fil de l'eau)

Pile 127.0.0.1:5251, commit 2a28c75b2, compte anon_admin. Scripts et captures : `C:/dev/taqinor-pile-revue/tmp/preuves/P27/`.
Les ids 1952 et 2039 cités par le plan n'existent pas sur la pile (404) : calepinages simulés de la pile utilisés à la place (289, 294, 312, 250, 304).

## Notes de lecture (brutes)

- 304, Documents (doc304.png, relue) : carte « Rapport d'étude » grisée, « Il manque : Simulation à jour de la conception enregistrée » + motif « simulation périmée : le document ou un … » (tronqué par « … »). Carte « Note de calcul » : badge « Sans objet pour ce projet » + « Note de calcul : simulation périmée : le … ». Même motif, mais badges différents, et « Sans objet » pour une simulation périmée est faux de sens.
- 289, Documents (doc289.png, relue) : carte « Rapport d'étude » « Prêt · PDF », Note de calcul « Prêt · PDF ».
- Inventaire API 289/294/312/250 : rapport_etude disponible=true ; 304 disponible=false « simulation périmée : le document ou un réglage de la société a changé depuis le calcul du 05/12/2026 ».
- Aperçu HTML rapport 289 fr (ap289fr.html/.txt) : sommaire « Synthèse 3 » juste après la garde ; Synthèse = 12 lignes (Puissance crête 10,725 kWc, Modules posés 15, Onduleurs ..., Production annuelle P50 14 310,4 kWh, P90, ..., « Écart avec PVGIS | non calculée » SANS motif).
- Aperçu 289 : « Modèle d'incidence (IAM) », « Température des cellules », « Transposition vers le plan des modules » présents avec nom + référence.
- Aperçu 289 : section « Consommation et hypothèses » avec origine « saisie du calepinage », total, « Aucune charge ajoutée. », 12 mois. Annexe « Limites connues de la simulation » + 4 lignes.

## Objets créés
- lead 1594 « Preuve-P27 … », calepinage 325 (copie de 304).

## Notes de lecture (suite)
- 289 Résultats (res289.txt) : « Production simulée de la pose 14 310 kWh · 1 334 kWh par kWc · année moyenne (P50) · De la consommation 53 % · Pertes au total 39,9 % », « Année basse ... 13 504 kWh ». PDF rapport 289 page 3 « Synthèse » : P50 14 310,4 kWh, P90 13 503,8, productible 1 334,3, PR 0,601, pertes 39,9 % = mêmes chiffres. « Écart avec PVGIS : non calculée » sans motif.
- PDF 289 fr (r289fr.pdf, 24 pages, pdftotext) : p.3 Synthèse ; p.21 « Limites connues de la simulation » + 4 puces ; p.23 schéma unifilaire « Panneau Canadien Sola... » (tronqué), « 15 modules × 715 Wc », nomenclature « Modules Panneau Canadien Solar 715W ». Aperçu EN 289 : titre « Known limitations of the simulation » + 4 puces en anglais ; « Summary » mais libellés de la Synthèse restent en français.
- 325 (ma copie de 304, non simulée) Documents avant simulation : Rapport « Il manque : Résultat de calcul enregistré (simulation) / Aucun résultat de moteur enregistré ... » ; Note de calcul « Sans objet pour ce projet — Conception enregistrée — il manque le calcul ». 1re simulation : « La simulation a dépassé le temps alloué (2 minutes) » (sim325.png, pas un verdict). 2e : 128 s, « Simulation à jour · 04:35 », « Production simulée de la pose 14 191 kWh ». Documents après (simdoc325.png relue) : Note de calcul « Prêt · PDF », Rapport d'étude « Prêt · PDF ».
- Séries 289 (ser289.png) : intro « Les trois fichiers sont produits par le serveur... » mais 4 cartes d'export.
- Export ombrage_modules : 289 et 22 autres => 409 {"acces_modules":["Aucun accès solaire par module n'est enregistré : saisissez un obstacle avec sa hauteur dans l'atelier puis enregistrez."]} ; 263 => 200, BOM EF BB BF, `;`, « Provenance;Module Calepinage », « Résolution;accès solaire annuel, une valeur par module — le mois et l'heure par module ne sont pas calculés », `module;acces_solaire`, 6 lignes area-2#1;1,000 ... area-2#6;1,000.
- /resultat/ de 24 calepinages simulés : complete:true, mention:"", socle_manquant:[] (aucun incomplet). Aucun « borne haute » dans les aperçus 289 fr/en, 294 fr.
