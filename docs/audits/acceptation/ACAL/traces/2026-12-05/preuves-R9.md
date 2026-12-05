# Preuves R9 — calepinage, lecture de données par API (2026-12-05)

Pile de revue (front 5251, API 8041, compte anon_admin). Aucune écriture au catalogue ni aux réglages société. Aucune simulation lancée par moi : les clauses qui l'exigeaient sont nommées « non jouées ». Les preuves sont les réponses brutes de l'API (clauses de lieu « API »), conservées sous `C:/dev/taqinor-pile-revue/tmp/preuves/R9/`.

| id | verdict | clauses vues (texte lu) | capture / .out | reproduction si DEFAUT |
|---|---|---|---|---|
| ACAL733 | PROUVEE (par API) | (1) POST `entree-electrique/` avec `optimiseur:true` sur area-2#32 et area-2#22 (copie 420) : 200 ; GET `resultat/` : `electrique.affectation[]` porte `optimiseur=true` sur ces 2 lignes. (2) Les 14 autres lignes sur 16 n'ont pas la clé. Valeur non booléenne : 400 « doit être vrai ou faux (reçu : str) ». | `a733_post.out`, `a733_get_resultat.out` | — |
| ACAL736 | PROUVEE (par API) | Calepinage 402, rapport DC/AC 7,002 : l'étape `ecretage` porte `entree.distribution` (128 classes de 0,25 kW, borne 5 kW), énergie totale 56 013,966 kWh, écrêtée 37 380,541 kWh, part 66,734 %. Somme des classes = énergie totale ; part = `ratio_dc_ac.ecretage_pct` = `perte_pct` de l'étape. Contre-épreuve sur 409 (pas d'écrêtage) : 0 partout. | `a736.out`, `res_402.json`, `res_409.json` | — |
| ACAL705 | PROUVEE (par API) | `production.bilan_mensuel` : 12 lignes (mois, pr, pr_motif, température). Janvier ~12-13 °C, juillet-août 23,5-24,2 °C. PR pondéré par l'irradiation mensuelle servie = PR annuel servi : 407 0,7920/0,792 ; 409 0,7397/0,74 ; 404 0,2526/0,253 ; 403 0,1036/0,104 ; 402 0,2651/0,265. | `a705_706_736.out`, `res_40*.json` | — |
| ACAL706 | PROUVEE (réserve) | (1) 409 incliné : `gain_pct` 9,5 = 2168,861/1980,783 − 1 (deux irradiations servies) ; 404 : 12,06 ; 407 (quasi horizontal) : −0,09. (2) 325 (fichier météo déposé) : `gain_pct` null, motif « aucune série horizontale PVGIS n'est demandée… » ; 350 : motif « PVGIS est injoignable… » ; production présente dans les deux. Réserve : 325 et 350 ont été simulés par d'autres, l'absence d'arrêt est constatée sur leurs résultats, pas par mon geste. | `a705_706_736.out`, `r_325.json`, `r_350.json` | — |
| ACAL693 | PARTIELLE — clause 1 NON JOUABLE | (2) vue : `production.duree_de_vie` servi à côté de `projection` avec `horizon_annees`, `motif_omission` (« La fiche du module ne porte pas sa dégradation : le tableau pluriannuel est OMIS et seule l'année 1 est publiée… »), `projection` à 1 élément. (1) `garantie.pct_a_25_ans` = fiche : non jouable, sur 109 fiches du catalogue aucune ne porte à la fois dégradation et garanties 10/25 ans ; je n'ai pas le droit d'écrire au catalogue. | `res_409.json`, `r_398.json` | — |
| ACAL692 | PARTIELLE — clause 1 NON JOUEE | (2) vue : `validation.mensuel[]` porte `chaine_locale_kwh` (397, mois 1 : écart −1,82 ; PVcalc 727,7 ; chaîne locale 714,5). (1) `poste_principal` : aucun résultat existant n'a la chaîne plus perdante que PVGIS (partout `chaine_pct == pvgis_pct`), la clé est bien présente et nulle (règle correcte). Cas dur (chaîne > PVGIS) demande ma propre simulation, non lancée. | `val_397.json`, `val_228.json`, `val_398.json`, `val_405.json`, `val_129.json` | — |
| ACAL779 | NON JOUEE | Aucun résultat existant ne porte de charge « déjà dans les factures » (398 : charge véhicule sans le drapeau ; 105 et 52 : climatisation sans le drapeau). Il faut ajouter le drapeau sur une copie et simuler. La case ACAL780 existe dans la source (`roofPro11/chargesAvenir.ts`) ; non vérifiée à l'écran. | `t779.txt` | — |
| ACAL883 | NON JOUEE | `comparer/` (404 et 420) renvoie `lignes[]` mais aucune variante ; aucun calepinage avec 2 variantes simulées trouvé. Il faut créer 2 variantes sur ma copie et simuler les deux ; les réglages société (poussière) ne peuvent pas être écrits. Ni « différences nommées » ni « mêmes hypothèses » vus. | — | — |

## Autres observations

- `validation.poste_principal` reste nul tant que la chaîne ne perd pas plus que PVGIS : conforme à la règle lue dans le code, mais sans preuve en conditions réelles.
- Aucune fiche du catalogue de la pile anonymisée n'est complète pour la durée de vie : tout le tableau pluriannuel est omis sur les résultats vus.
- Aucune capture d'écran : les clauses jouées sont des clauses de données (API), prouvées par réponses brutes.

## Objets créés

- Lead d'essai « Preuve-L9 R9 A <horodatage> » ; copie de calepinage 420 « Preuve-R9 A » (CAL-2612-0420, doublon de 409), avec affectation manuelle de 16 lignes et 2 optimiseurs. Aucune variante, aucune simulation, aucun devis, aucun write catalogue/société.
