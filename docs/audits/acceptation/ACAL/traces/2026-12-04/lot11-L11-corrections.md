# Lot 11 — L11 (corrections du lot 11) — preuves en direct, pile de revue sur 89ca26be9

Compte `anon_admin`. Scripts et captures : `C:/dev/taqinor-pile-revue/tmp/lot11/L11/`. Aucun montant, nom ni téléphone ici.

| ID | verdict | ce qui a été vu (≤ 25 mots) | parcours / preuve |
|---|---|---|---|
| C12 | NON-JOUEE (partielle) | 820/1180/1440 px cal 78 : barre du bas (x 100-444 à 820) reste à gauche du panneau d'étape (x ≥ 460) ; chip « Surface du toit / Pans » jamais affiché sur ce toit plat. | `C12_820.png`, `C12toit_820.png`, `p13.json` |
| C11b | NON-JOUEE | « Remplir automatiquement » sur toit 2 pans non rejoué (temps). | - |
| C1 | NON-JOUEE | Devis C&I avec remises globale+ligne non rejoué (temps). | - |
| C2 | NON-JOUEE | Rôle onduleur sans « Composition libre » non rejoué (temps). | - |
| C9 | DEFAUT | Plan de pose cal 67: E et cotes OK (pas de recouvrement vu), mais le nom de l'onduleur répète la marque. | `C9_p1.png`, `C9_p2.png`, `pp67.txt` |
| C10 | DEFAUT | Comptage OK (carte 6 panneaux · 4,29 kWc pour 30 posés en en-tête) mais AUCUNE ligne « N panneaux posés ne sont raccordés à aucune chaîne » ni carte, ni pas-à-pas. | cal 78, `C10_panneaux.png`, `C10_non_raccordes2.png`, p11.json ; après enregistrement/rechargement 30 raccordés (`C10_saved.png`) |
| C11a | PROUVEE | Lead 1340 sans position + factures, conception prête (cal 78) : 6 panneaux · 4,29 kWc « Couvrir la facture … Factures du lead », pas le max du toit. | `C11_apres_toit_b.png`, `C10_saved.png` (« Conception recalculée … pose enregistrée ») |
| C3 | PROUVEE | Rail Électrique « 5 à régler » (puis « bloqué 6 à régler » avec un autre onduleur), jamais « fait » ; l'encart dit « 5 points à régler » / « 6 points à régler » (mêmes N) | cal 67 (lead résidentiel, 30 panneaux, Deye 5 kW puis Huawei 10 kW) ; C3_electrique.png, p4.json, p7.json. Avant la 1re visite de l'étape le rail disait « 4 à régler » (5 ensuite) |
| C4 | PROUVEE | Calepinage neuf, « Créer le toit » : bandeau « Modifications non enregistrées » + bouton Enregistrer ; fermeture de l'onglet déclenche une boîte beforeunload | cal 66 ; C4_apres_toit.png, p3.json (dialogs: beforeunload) |
| C5 | DEFAUT | Message encore nu : « 2,15 pour 1,35 au plus (règle du devis) » (Huawei 10 kW) et « 4,29 pour 1,35 au plus (règle du devis) » (Deye 5 kW) ; aucun « kWc des panneaux ÷ kW de l'onduleur » | cal 67, Électrique, changer l'onduleur ; p7.json (h10_pret, h15_pret), p4.json (elec, docs) : même texte à l'étape Documents |
| C6 | PROUVEE | Deye 5 kW : « Le courant de court-circuit des panneaux (55,9 A) dépasse ce qu'une entrée… accepte (22,0 A) » ; Huawei 10 kW : « Le courant de fonctionnement des panneaux (17,6 A) dépasse… (13,5 A) » | cal 67 ; p4.json, p7.json, C3_electrique.png |
| C7 | PROUVEE | Pompage cal 61 (lead agricole, 30 panneaux, sans onduleur ni simulation) : « Prêt à envoyer ? 8 contrôles sur 8 sont bons », rail Électrique « fait », étape = « Un système de pompage n'a ni onduleur ni batterie » | cal 61 ; C7_documents.png, p1.json, p2.json. Réserve : sur un toit créé mais non posé, rail « Électrique 4 à régler » (cal 64, p3.json) alors que l'étape ne demande rien |
| C8 | PROUVEE | `GET rapport-etude.pdf` cal 61 sans simulation : 200, PDF 28 697 o ; synthèse = puissance crête + modules posés, débit/HMT/volume « non calculée » ; ni économie, ni zéro. Voir réserve N1 | `python c8.py 61` ; rapport-etude_61.pdf, r61.txt |

## Devis déjà envoyés

Trois devis envoyés, PDF `/proposal` (complet + une page) téléchargés sur la pile 89ca26be9 ; ids : résidentiel 640, commerce 591, pompage 535 (mode agricole).

| devis | type | copie d'avant le lot | résultat |
|---|---|---|---|
| 640 | résidentiel | `tmp/lot11/R11/env_640.pdf` (une page, prise à 15 h 01 avant la reconstruction de 16 h 14) | une page : texte IDENTIQUE (0 ligne différente, espaces normalisés). Complet (3 pages) : pas de copie d'avant, téléchargé (200) sans comparaison |
| 609, 642, 662 (en plus) | résidentiel | `R11/env_<id>.pdf` | une page : IDENTIQUE pour les trois |
| 591 | commerce | aucune copie d'avant sur la pile (ni `tmp/` ni `reference/`) | complet 200 et une page 200 ; comparaison impossible, NON comparé. Lu : aucun « D-CIQ » |
| 535 | pompage | aucune copie d'avant sur la pile | complet 200 et une page 200 ; NON comparé |


## Constats hors corrections (à vérifier / nouveaux)
- N1 : rapport pompage dit « désignez le module et l'onduleur dans l'onglet Électrique » alors qu'un pompage n'a pas d'onduleur.
- N2 : onglet Documents d'un pompage propose « Schéma électrique » (« Il manque : Schéma unifilaire ») ; plan-cablage.pdf renvoie 409 (cal 61).
- N3 (à vérifier) : cal créée juste après le PATCH des factures : pose au max du toit (30) avec « La conception du lead est en cours de calcul » (course).
- N4 : rail Électrique « 5 à régler » / Résultats « 2 à régler » sur cal 78 enregistrée avec 30 panneaux raccordés (C10_saved.png).
