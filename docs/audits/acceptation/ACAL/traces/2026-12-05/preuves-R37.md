# Preuves R37 (pièces dans C:/dev/taqinor-pile-revue/tmp/preuves/R37/)

Sans montant ni nom de client. Non committé.

Code servi par la pile : `code-courant` = `code-555d628df` (dossier sans .git ; `git log -1 --oneline 555d628df` dans le dépôt : « 555d628df Merge pull request #1612 from Taqinor/claude/recursing-margulis-c39553 »).

## Objets créés (tous à moi)
- Lead 1789 et calepinage 515 (mk.mjs / mk.json). Le GPS du lead 1789 a été déplacé de 0,01° en latitude (geste ACAL593).
- Lead 1791 et calepinage 517 (copie du 500 sur ce lead : `dupliquer` du 500, LECTURE du 500 seulement ; 500 non écrit).
- Aucun devis, aucun envoi. Aucun réglage société, aucune simulation de production.
- Écriture catalogue (D-ACAL-182) : produit 1113, `prix_vente` mis à 1000.00 puis remis à 0.00 (4 fois : p3, p4, p5, s3). Contrôle final : prix 0.00 ; seuls `lock_version` et `date_mise_a_jour` diffèrent. Un dernier script (p6, re-POST kwc 10 sur 517) a été refusé par le système de permission : non rejoué.
- Les leads/calepinages 1790 et 516 que je vois passer ne sont pas à moi : non touchés.

## ACAL593 : PROUVÉE (clauses du fini quand + rejeu demandé « le repère suit le recentrage »)
Geste (calepinage 515, lead 1789, épingle sans provenance) : Toit › Repères de chantier › texte « Ancre R37 », rayon 2, Poser, clic sur le plan, Enregistrer ; puis GPS du lead +0,01° (≈ 1,1 km) ; réouverture : bandeau « Le GPS du lead a été corrigé (≈ 1,1 km) … Recentrer … Garder » ; clic sur le bouton « Recentrer sur le GPS du lead » (par l'écran, pas par l'API) ; rechargement.
| clause | verdict | pièce |
|---|---|---|
| rayon vide refusé sous le champ, en le nommant, rien posé | PROUVÉE | r1.out : « Rayon (m) : saisissez un rayon supérieur à 0 (en mètres). », liste vide ; 593_01_rayon_vide.png |
| ancre 2 m + texte, listée avec « Retirer » | PROUVÉE | r1.out : « Point d'accroche (antichute) — Ancre R37 · 2 m / Retirer » ; 593_02_pose.png |
| enregistrée dans `reperesChantier` (type, point, texte, rayonM 2) | PROUVÉE | layout_1.json / r1.out : `type ancre_antichute`, `rayonM 2`, `texte Ancre R37` |
| revient à la réouverture avec son cercle de 2 m et son texte | PROUVÉE | r2.out `liste` après réouverture ; 593_04_toit_apres_recentrage.png (cercle pointillé centré sur le point, lu) |
| le point suit le recentrage de l'épingle | PROUVÉE | r2.out : épingle 33.5731 → 33.5831 (pinSource lead), repère 33.573105 → 33.583105 ; delta épingle 0.0100000000, delta repère 0.0100000000 (écart lng < 1e-10) ; rayon 2 et texte inchangés ; bandeau absent après (593_03_bandeau.png avant) |
Non rejoué (hors geste) : « aucun repère ⇒ aucune clé » et `layout_hash` inchangé (tests nommés dans la tâche : reperesChantier.test.ts). Observation : 2 réponses 403 sur api.maptiler.com (clé factice de la pile), sans effet sur le geste.

## ACAL834 : PARTIELLE (clause manquante : l'IMPRESSION PDF des 12 volumes PVGIS et de la ligne « source d'irradiation »)
Déjà prouvé avant (lot20-e) : section omise sans dimensionnement ; HMT calculée avec composantes ; volumes « non calculés » ; HMT saisie (pompe, variateur, 12 m³ plat). Non revu ici.
Prouvé ici (API, `POST pompage/` sur 515/517 avec `kwc` dans le corps ; l'écran n'a aucun champ kWc, voir plus bas) :
- `kwc` absent : `m3_mois_pvgis` null, `source_irradiation` null, avertissement « kWc du champ ou puissance de plaque de la pompe inconnus » (834_517_postA_sans_kwc.json). Confirme le diagnostic de lot20-e.
- `kwc` = 10 (HMT 67.5 m calculée, pompe 30/8, variateur 1103) : `m3_mois_pvgis` = [843.2, 1008, 1116, 1620, 1674, 1620, 1674, 1674, 1446, 1116, 51, 579.7], `source_irradiation` = « pvgis_live », `ecart_m3_mois` servi ; `kwc` = 30 : 12 valeurs entre 2016 et 2790 (p4.out, 834_517_postB_kwc10.json, 834_kwc_30.json).
- `kwc` = 6 : 12 zéros étiquetés `pvgis_live` (834_post_final.json) : la pompe ne démarre pas à cette puissance/HMT ; la valeur est servie telle quelle (à noter : 12 « 0 » avec une source d'irradiation).
- Écran (onglet Panneaux › Pompage, 517, champs remplis, « Calculer le dimensionnement ») : tableau Mois / m³ (plat) / m³ (PVGIS) / couverture avec la colonne PVGIS à « — » pour les 12 mois et « Source d'irradiation — » (834_screen_pompage_calcule.png, s3.out). Le formulaire n'expose pas de kWc (champs listés dans s2.out) : le kWc vient du calepinage RETENU ; sur la copie sans variante retenue il est absent. Donc par l'écran seul les volumes PVGIS de cette clause ne se produisent pas sans simulation.
NON prouvé : le PDF. `GET rapport-etude.pdf/` sur 515 et 517 répond 409 : « Aucun résultat de moteur enregistré … Calculez la pose, puis lancez la simulation. » Le rendu exige une simulation de production, qui m'est interdite (un autre relecteur la tient). Les pièces 834_517_*.pdf sont donc le JSON du 409, non des PDF.
Geste manquant : sur le calepinage 517 (pompage_dernier avec kwc ; dernier POST écrit sur 517 = celui de l'écran, SANS kwc : refaire le POST avec `kwc` = 10 juste avant), lancer la simulation, puis `GET rapport-etude.pdf/`, `pdftotext` : lire les 12 m³ PVGIS (843.2 … 579.7) et la ligne de source d'irradiation (`rapport/pompage.py` l.100-102). Pas de défaut produit établi.

## Fichiers clés
mk.json, r1.out, r2.out, layout_0/1/2*.json, 593_00 à 593_04*.png, p1.out à p5.out, 834_post_*.json, 834_517_*.json, s1/s2/s3.out, 834_screen_pompage*.png.
