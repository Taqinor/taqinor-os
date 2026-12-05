# Preuves P27

Pile 127.0.0.1:5251, commit 2a28c75b2, compte anon_admin. Scripts et captures : `C:/dev/taqinor-pile-revue/tmp/preuves/P27/`.
Les ids 1952, 2039, 1931 et 1742 cités par le plan donnent 404 sur la pile : calepinages simulés de la pile utilisés à la place (289, 294, 312, 250, 263, 304).

| id | verdict | clauses vues (texte lu) | capture | reproduction / montage manquant |
|---|---|---|---|---|
| ACAL1702 | NON-JOUEE (clause 1 vue, périmée vue) | 289 à jour : carte « Rapport d'étude » « Prêt · PDF » ; PDF p.3 P50 14 310,4 kWh = écran « 14 310 kWh ». 304 périmée : cartes grisées, même motif « simulation périmée : le document ou un réglage de la société a changé… ». 325 après « Lancer la simulation » : « Prêt · PDF », aperçu P50 14 190,9 = écran 14 191. Le PDF de 325 n'a pas été téléchargé (aperçu seulement). | doc289.png, doc304.png, simdoc325.png | Parcours « Relancer » exact non joué (325 était à « Lancer »). Quasi prouvée. |
| ACAL1910 | NON-JOUEE | Aperçu 289 : « Panneau Canadien Solar 715W » aux étapes éclairement et qualité module ; PDF p.23 unifilaire « 15 modules × 715 Wc », nomenclature « Modules Panneau Canadien Solar 715W ». | (texte PDF/aperçu) | Cas non joué : module différent du module par défaut (720 Wc) à plusieurs pans ; onglet Pertes non relu. |
| ACAL2037 | NON-JOUEE | Résultat complet : 24 calepinages simulés, tous complete:true, mention:"", socle_manquant:[] ; aucun « borne haute » dans les aperçus 289 fr/en, 294 fr, 325. | — | Clause « résultat incomplet » : il faut un résultat avec socle_manquant non vide, soit une fiche module du catalogue incomplète (écriture catalogue interdite). |
| ACAL751 | NON-JOUEE | FR (PDF p.21 et aperçu) : « Limites connues de la simulation » + 4 puces. EN : « Known limitations of the simulation » + 4 puces anglaises. | (texte) | Clause « sans limites_connues » : il faut un résultat dont limites_connues est vide, introuvable sur la pile. |
| ACAL756 | DEFAUT | Clause 1 vue : Synthèse en page 3 juste après la garde, 12 lignes. Chiffres égaux à l'onglet Production (P50 14 310, P90 13 504, PR 0,601, pertes 39,9 %, productible 1 334, couverture 53 %). Clause 2 fausse : « Écart avec PVGIS \| non calculée \| » sans aucun motif (ap289fr.txt ligne 38). | res289.png, ap289fr.txt | Calepinage 289 : ouvrir l'aperçu `apercu-document/?code=rapport_etude&langue=fr`, lire la Synthèse : « non calculée » sans motif. |
| ACAL760 | NON-JOUEE | Aperçu 289 : « Modèle d'incidence (IAM) » (Fresnel PVsyst…), « Température des cellules » (Faiman…), « Transposition vers le plan des modules » (Calculée par PVGIS…), avec nom et référence. | (texte aperçu) | Clause « Non nommé(e) » : il faut un résultat dont un modèle n'est pas servi. |
| ACAL832 | NON-JOUEE | 289 et 325 : « Origine de la courbe : saisie du calepinage », total 6 123,717 kWh, part base, « Aucune charge ajoutée. », 12 lignes mensuelles. | (texte aperçu) | Clause « sans consommation » : lead sans facture, calepinage simulé. |
| ACAL754 | NON-JOUEE | Clause 2 vue : 289 et 22 autres, export `ombrage_modules` = 409 « Aucun accès solaire par module n'est enregistré : saisissez un obstacle avec sa hauteur dans l'atelier puis enregistrez. ». 263 : 200, BOM, séparateur `;`, « Provenance;Module Calepinage », « Résolution;accès solaire annuel, une valeur par module — le mois et l'heure par module ne sont pas calculés », `module;acces_solaire`, 6 lignes `area-2#n;1,000`. Carte Séries : « Ombrage module par module (CSV) … le mois et l'heure par panneau ne sont pas calculés » (dep325.png). | dep325.png | Comparaison de 3 lignes avec la carte d'accès solaire de l'atelier non faite (carte non localisée). |
| ACAL764 | NON-JOUEE (clause 1 vue) | Dépôt de meteo_demo.csv sur 325 : « Série météo enregistrée et rattachée au calepinage… », puis 4 lignes : « Couverture : 5 088 heures sur 2023 ; mois sans mesure : 2023 : août… décembre » ; « Décalage horaire : … 95,4 minutes avant le midi solaire calculé (sur 212 jours) » ; « Valeurs négatives : 1 valeurs négatives (la plus petite : −25 W/m²) » ; « Au-dessus du soleil du jour : aucune » ; « Contrôle fait au dépôt. » (visibles). | dep325.png (relue) | Cas « non calculé — motif » : il faut un fichier dont un contrôle ne peut être calculé (ex. sans horodatage exploitable pour le décalage). |

## Autres observations
- ACAL1702 : sur 304 (périmée), la carte Note de calcul affiche « Sans objet pour ce projet » alors que le motif est « simulation périmée » : mauvais sens. Les motifs sont tronqués par « … ».
- Le rapport 289 affiche « Cette étude : non calculé — lancez la simulation » malgré une simulation à jour.
- Rapport EN : libellés de la Synthèse et parties de sections restent en français.
- Unifilaire : libellé module tronqué « Panneau Canadien Sola... ».
- Séries (ser289.png) : l'intro dit « Les trois fichiers… » mais 4 cartes d'export sont affichées.
- Une erreur console 403 vue une fois sur la page Documents de 325.
- Heure « Faits à partir de la version enregistrée » semblant changer à l'ouverture de Documents sur 304 : non vérifié.
- Génération du PDF rapport : 326 s, aperçu HTML ~2 min (serveur lent).
- Plan : les ids cités (1952, 2039, 1931, 1742) n'existent pas sur la pile.

## Objets créés
- Lead 1594 « Preuve-P27 … », calepinage 325 (copie de 304, mon objet) avec une simulation et le dépôt de la série météo de démonstration (fichier généré par moi, retirable). Aucune écriture catalogue ni réglages société.
