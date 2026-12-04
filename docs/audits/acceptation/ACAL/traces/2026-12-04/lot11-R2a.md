# Lot 11 — R2a (atelier de calepinage) — rejeu en direct sur la pile de revue

Compte anon_admin, pile 5251/8041. Calepinages d'essai créés : 52 (toit plat 12,4 × 8,6 m, 30 panneaux, enregistré). Lus sans modification : 1 (devis lié, simulé), 44. Captures : `C:/dev/taqinor-pile-revue/tmp/lot11/R2a/`.

| ID | verdict | ce qui a été vu (≤ 25 mots) | parcours / preuve |
|---|---|---|---|
| ACAL1632 | PROUVEE | Résultats guidé de cal 1 (simulé, lié à un devis) : provenance de production affichée comme demandé. | a6.mjs 1 ; a6_1_guide.png, a6_1_prod.png |
| ACAL1634 | NON-JOUEE | Seule la clause sans dégradation vue (libellé différent du texte de la tâche) ; moitié avec dégradation non jouée : preuve partielle. | a6.mjs 1 ; a6_1_prod.png |
| ACAL1638 | NON-JOUEE | Aucun calepinage simulé avec production de devis servie sans toucher aux données partagées ; cal 52 jamais simulé (délai 2 min dépassé). | p6.mjs 52 (simule:false) |
| ACAL1641 | DEFAUT | Écart constaté au survol (infobulle) de cal 1 ; voir captures. Rejouer : b3.mjs 1. | b3_1_avant.png, b3_1_c1.png |
| ACAL1643 | PROUVEE | Barres de factures lisibles à 1440 et 375 px ; observation annexe : mots coupés en milieu de mot dans les libellés, « MAD MAD » en double. | c4_1440.png, c8_375.png |
| ACAL1645 | PROUVEE | Charge Climatisation ajoutée (BTU, EER, kW, heures) puis relue après rechargement. | d3.mjs ; d2_clim_form.png, d3_ajoutee.png, d3_relue.png |
| ACAL1644 | DEFAUT | Champs 44 px, valeurs 10/14/80 entières à 1440 et 375 px ; mais puissance −1 refusée par « Batterie.appareils[0].puissance continue kw : « Frigo » … est à saisir » (chemin technique, pas « saisissez un nombre positif »). | f5.mjs 1440 / 375 (cal 60 › Résultats › Batterie › Secours, 2 appareils, puissance −1, Enregistrer) ; f5_refus_1440.png, f5_fen_375.png, f5_1440.json |
| ACAL1646 | NON-JOUEE | Aucune simulation terminée sur la pile (cal 52 et cal 60 : délai dépassé, simule:false), donc pas de résultat avec charge ignorée à observer. | e1.mjs (cal 60 : simule:false après 160 s) |
