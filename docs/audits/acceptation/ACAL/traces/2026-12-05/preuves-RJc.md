# Preuves RJc (calepinage L5) — rejeu des tâches refusées

Pile : front 5251, API 8041, compte anon_admin, code servi c5ea98c4e. Captures et scripts : `C:/dev/taqinor-pile-revue/tmp/preuves/RJc/` (chemins ci-dessous relatifs à ce dossier). Aucun montant, aucun nom de client.

## Tableau

| id | verdict | clauses vues | capture / fichier | reproduction (DEFAUT) |
|---|---|---|---|---|
| ACAL1321 | PROUVEE (Given « 6 panneaux » obsolète : la couverture n'est servie qu'à la taille de la conception, 8 panneaux, 5,72 kWc) | carte : 8 × 715 W, 5,72 kWc, 8 992 kWh/an, 68 % de la consommation, « 8 posés / 8 cible », facture du lead ; sans facture : « facture inconnue », tuile « — » ; à 6 panneaux : « — » + message sur la taille de conception | `s1321_carte.png`, `s1321neg_carte.png` ; `s1321.json`, `s1321neg.json`, `a1321.json`, `dup_1321.json` (lead 1615/cal 346 ; lead 1616/cal 347 ; cal 342/345) | |
| ACAL1610 | PROUVEE (réserve : type « industriel » du Given non vérifiable, l'API du lead ne renvoie pas le type) | 520/480/450 saisis, rechargés (relu 3 lignes + barres pleines J F M, autres en pointillé), avril 400 relu | `g1610_2relu3_lignes.png`, `g1610_2relu3_barres.png`, `g1610_3relu4_lignes.png` ; `g1610.json` (lead 1619/cal 350) | |
| ACAL1909 | PROUVEE | 120/130/140 relus (3 lignes), puis 150 pour avril (4 lignes) ; serveur [120,130,140,150] | `g1909_2relu3_lignes.png`, `g1909_3relu4_lignes.png` ; `g1909.json` (lead 1624/cal 355) | |
| ACAL1913 | PROUVEE | 18,2 kWh/j avant ; « Recharge voiture électrique ajouté (22,2 kWh/j) » ; 40,4 kWh/j après (18,2 + 22,2) | `1913_avant.png`, `1913_apres_msg.png`, `1913_apres.png` ; `a1913.json` (lead 1625/cal 356) | |
| ACAL1418 | PROUVEE (clause 2 : libellé du plan « estimation » obsolète, ACAL2022 : l'ERP affiche « production au prochain enregistrement », même texte que la carte) | enregistré : carte 8 992 kWh/an, Total 8 992 kWh/an · simulation 10 107 (écart − 11 %), bande « Année 1 ~8 992 » ; non enregistré : Total et carte disent « production au prochain enregistrement » | `s1418_carte.png`, `s1418_bande.png`, `s1418_total.png`, `1418_avant_total.png`, `1418_avant_carte.png` ; `s1418.json`, `a1418b.json` (cal 346 ; lead 1617/cal 348) | |
| ACAL1419 | PROUVEE | devis manuel : conception « complet », pas de bandeau ; devis automatique ouvert par « Concevoir en 3D » : conception « rapide », bandeau « Conception rapide — à vérifier sur place (…) » + bouton « J'ai vérifié le toit », persiste après rechargement | `1419_main_design.png`, `1419_auto_menu.png`, `1419_auto_design_1.png`, `1419_auto_design_2.png` ; `a1419.json`, `a1419b.json` (lead 1629/cal 357/devis 691 ; lead 1630/cal 358/devis 692) | |
| ACAL1417 | clause 1 PROUVEE ; clause 2 PARTIELLE (refus 409 vu par la réponse réseau du clic, texte du refus non lisible sur la capture) | 1 : sans facture, 6 panneaux : bandeau « le devis remplit le toit (4,29 kWc, … TTC). Confirmez, ou renseignez la facture » ; aucun devis créé après refus ; « Confirmer et générer » crée le devis à 4,29 kWc. 2 : module 720 Wc absent du catalogue : 409 `module_substitue` « Le dessin porte 4,32 kWc ; le catalogue compose 4,29 kWc (Panneau … 715W). Choisissez le module du catalogue dans l'atelier puis relancez. », aucun devis créé | 1 : `a1417b_refus.png`, `a1417b_confirme.png`, `a1417b.json` (lead 1631/cal 359, devis 694). 2 : `a1417m.json`, `a1417m_refus.png` (lead 1632/cal 360) | Clause 2 : la capture `a1417m_refus.png` montre à la place le bandeau « le module « Panneau 720 Wc » ne figure plus dans le catalogue … Choisir un module » ; le message de refus lui-même n'y est pas visible. Montage : layout écrit par POST `layout/` avec If-Match (module 720 Wc sans produitId). |
| ACAL913 | NON-JOUEE | — | — | Exigeait dessin d'un pan sur un calepinage neuf, simulation (~2 min) et devis, plus un cas catalogue vide impossible sans écrire au catalogue ; budget d'appels épuisé. |

## Autres observations (sans verdict)
- « le toit est rempli : 4 kWc » (arrondi) affiché à côté de « 4,29 kWc » (`a1417b_refus.png`).
- « production au prochain enregistrement » se coupe en milieu de mot (« enregistreme/nt ») dans `1418_avant_total.png` et `s1321neg_carte.png`.
- « Modifications non enregistrées » apparaît juste après l'ouverture de « Affiner ma consommation » ou un rechargement (`g1610_2relu3_*`, `1913_*`).
- Bandeau du devis automatique tronqué par une ellipsis (« … ») dans `1419_auto_design_1.png`.
- Sur les calepinages dupliqués de 257 : 409 `TERRE_JUSTIFICATION_MANQUANTE` bloque la génération (cal 347) ; clause 1417 rejouée sur un calepinage neuf (cal 359, 6 panneaux, 4,29 kWc).
- Plans obsolètes : 1321 « 6 panneaux », 1418 « estimation » (ACAL2022).
- `a1417m_refus.png` : bandeau « Données insuffisantes pour dimensionner le devis » en plus (lead sans facture, normal).

## Objets créés (brouillons, rien envoyé, aucune écriture catalogue/société)
- Leads : 1611, 1614, 1615, 1616, 1617, 1619, 1624, 1625, 1629, 1630, 1631, 1632 ; orphelins 1626, 1627, 1628.
- Calepinages : 342, 345, 346, 347, 348, 350, 355, 356, 357, 358, 359, 360 (360 : layout modifié avec un module 720 Wc).
- Devis brouillon : 688 (non vérifié), 689, 690, 691, 692, 694.
