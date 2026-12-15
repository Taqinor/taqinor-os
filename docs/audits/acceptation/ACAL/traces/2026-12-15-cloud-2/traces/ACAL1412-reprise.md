# ACAL1412 — reprise : quantité de la ligne panneaux du devis
- Pile 2, 1440 × 900. Objet : devis DEV-202612-0001 (id 8, brouillon, jamais envoyé), issu du calepinage 10.
- Script : e2e/acceptation/zzPR-1412.spec.js ; JSON : ACAL1412r.json
## Geste manquant joué
- Ouvrir le devis par l'écran (/ventes/devis/8), lire la ligne panneaux — VU (JSON `lignes` + capture ouverte ACAL1412r_1_devis_ligne_panneaux.png) : « Panneau Canadian Solar 710W | QTÉ 96 | 1 272,73 MAD | 122 182,08 MAD ». 96 = 6 (Zone 1) + 90 (Champ au sol 1), conforme à « Le devis chiffre … = 96 modules ». Autres lignes lues : Structures acier 90, Socles 180.
## Écarts / Console
- Aucun écart vu sur cette ligne. Pas d'erreur console relevée par ce script (non mesurée).
