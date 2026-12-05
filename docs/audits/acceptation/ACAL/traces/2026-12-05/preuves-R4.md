# Preuves R4 (calepinage L5, lot 11) - relecteur R4

Pile : front 5251, API 8041, compte anon_admin, Chromium 1440x900 clair, mode Expert. Scripts, sorties `.out`/`.json` et captures :
`C:/dev/taqinor-pile-revue/tmp/preuves/R4/` (rien dans le depot). Objets : lead 1676 + calepinage 403 (toit plat 12,4 x 8,6 m, 1 pan) ; lead 1679 + calepinage 406 (toit plat 20 x 12 m, 1 pan). Aucune simulation lancee a la main.

| id | verdict | clauses vues (texte lu) | capture / script | reproduction |
|---|---|---|---|---|
| ACAL546 | PROUVEE | (1) Bloc replie « Comparer les poses » (clic) : colonnes Configuration, Panneaux, kWc, kWh/an, % du besoin ; 118 lignes ; ligne « Recommande » en tete ; puces « Objectif du classement » au-dessus. Tri : en-tete « kWh/an » bascule fleche bas puis haut, lignes dans l'ordre (6 589, 6 585, 6 553... puis 5 709, 5 745, 5 769 en croissant, ligne recommandee epinglee). Clic sur la ligne « 15 deg sud-est (165) portrait » : inclinaison 30 -> 15 deg et titre de la pose change. (2) `rp9-compare-wrap data-sans-montant=1`, texte du bloc sans MAD/DH. | a2_546_tri_kwh.png, a2_546_apres_clic.png ; a2.mjs/a2.out/a2.json, a1.out | voir observations (chip orientation) |
| ACAL470 | PROUVEE | (1) 12000 : champ need = 12, note « 12 panneaux donnent 12675 kWh/an » (11 x ~1056 = ~11,6k < 12000 donc 12 est bien le plus petit) ; 999999 : need 30, « Le toit donne au plus 29 093 kWh/an avec 30 panneaux en paysage ». (2) Piege : apres Enregistrer + rechargement, « Production visee » vide, les panneaux (13) persistent. | a2_470_cible_12000.png, a2_470_cible_999999.png, a2_470_reouverture.png ; a2.out | - |
