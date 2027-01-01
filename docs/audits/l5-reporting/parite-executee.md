# Parité Reporting / Ventes — inventaire I4 rejoué par exécution (K10, K11)

Jeu unique `apps/reporting/tests_parite_ventes.py::JeuParite`, date gelée au 15/01/2027, base locale `lot6`. Valeurs lues
par le compte direction, en MAD ; « com. » = commerciale bornée à ses chiffres. Aucun code produit, rien corrigé.
Lignes égales : tests `tests_parite_ventes.py` et `tests_parite_ventes_devis.py` (verts). Lignes divergentes : script de
mesure hors dépôt. Colonne D… = `decisions-a-poser.md` ; V1 à V7 / R… = constats d'I4 (numérotation d'I4, pas celle de `SYNTHESE.md` § 8) ; V11, V12 sont nouveaux.

| n° | Reporting (mesuré) | Ventes (mesuré) | égal ? | décision / constat |
|---|---|---|---|---|
| 1 | CA encaissé 11 833,33 (com. 2 833,33) | encaissé ce mois 3 400 (com. 3 400) | non : HT, tout l'historique | D1, R1 |
| 2 | en attente 9 566,67 (com. 3 566,67) | total dû 11 480 (com. 4 280) | non : HT contre TTC | D3, R3 |
| 3 | nov. 9 000 · déc. 2 000 · janv. 833,33 | encaissé déc. 10 800 · janv. 3 400 | non : mois d'émission, HT | D1, R1 |
| 4 | CA du mois 833,33 (dernier point) | encaissé ce mois 3 400 | non | D1, R1 |
| 5 | CA TTC 25 680 ; janv. 7 800 (HT 6 500) | facturé Q2C 26 280 ; janv. 8 400 | non : avoir de 600 | D3, V3 |
| 6 | encaissé HT 11 833,33 ; janv. 833,33 | Q2C 14 200 ; janv. 3 400 | non | D1, R1 |
| 7 | signé 3 000 · facturé 6 500 · encaissé 833,33 (HT) | Q2C janv. facturé 8 400 · encaissé 3 400 | non | D1, D3 |
| 8 | Q2C facturé 26 280 | factures nettes d'avoirs 25 680 | non | V3 |
| 9 | Q2C encaissé janv. 3 400 | encaissé ce mois 3 400 | oui (test) ; avec une avance de 500 sans facture : 3 900 / 3 400 | V6 |
| 10 | analyse janv. 9 240 (com. 9 240) | Q2C janv. 8 400 (com. 3 600) | non : brouillon 840, portée absente | V3 |
| 11 | prévision, total en cours 11 480 | total dû 11 480 | oui (test) ; tranche en retard 6 960 contre 7 680 | — |
| 12 | Benani 6 000 · Atlas 3 320 · Cherif 2 160 | balance : Benani 6 000 · Atlas 3 320 | non : contestée 960 + retenue 1 200 | D3, D12, R4 |
| 13 | retard max Atlas 0 j | `jours_retard` 26 j (facture sans échéance) | non | R4 |
| 14 | écran balance âgée | `/ventes/balance-agee/` | oui (test) | — |
| 15 | export Excel par client | même route | oui (test) | R12 |
| 16 | alerte encours échu 1 800 (com. 0) | en retard 7 680 (com. 1 680) | non : retards 1–30 j oubliés | D4, R6 |
| 17 | reste dû 14 000 ; facture à avoir 4 800 | total dû 11 480 ; `montant_du` 4 200 | non : avoir, brouillon, annulée, retenue | V1 |
| 18 | « échue » : 5 (dont brouillon et retenue seule) | en retard : 4 (dont celle sans échéance) | non | V1 |
| 19 | 9 factures, 28 200 TTC | facturé 26 280 | non : brouillon, annulée | V7 |
| 20 | 4 paiements, 16 000 | encaissé 14 200 | non : rejet de 1 800 compté | V2 |
| 21 | CA par chantier, client, segment | aucun | non mesuré | D5, R7 |
| 22 | résumé démo : facturé 6 500 | Q2C janv. 8 400 | non : HT net contre TTC brut | D3 |
| 23 | taux 66,7 ; janv. 100 | taux Q2C 66,7 ; janv. 100 | oui (test) | — |
| 24 | devis créés 4 | Q2C devis 3 ; route liste 4 lignes | non contre Q2C (voir plus bas) | R8 |
| 25 | acceptés 2 | Q2C acceptés 2 (période couvrante) | oui (test) | — |
| 26 | acceptés 2 (com. 1) | carte « Acceptés » 1 (com. 0) | non : V1 en cours de révision | V5 |
| 27 | pipeline : accepté 3 600 · brouillon 14 400 · expiré 6 000 | cartes : idem | oui (test), totaux rangés | — |
| 28 | rapport : 1 · 1 · 1 | cartes : 1 · 1 · 1 | oui (test) | — |
| 29 | Q2C envoyés 1, expirés 0 | cartes envoyés 0, expirés 1 | non | V4 |
| 30 | valeur pipeline Q2C 6 000 | carte « Envoyés » 0 | non | V4 |
| 31 | gagnés 18 000 (com. 14 400) | signés en vigueur 15 600 (com. 12 000) | non : V2 brouillon comptée | D2, R2 |
| 32 | signé HT : 10 000 et 3 000 | aucun par commercial | sans équivalent | D3, D22 |
| 33 | attribution TTC : 12 000 et 3 600 | classement HT : 10 000 et 3 000 | non (interne à Reporting) | D3, D22, R5 |
| 34 | classement kWc 5,50 (installés) | kWc signés 0 ; 13,2 avec calepinages | non | D6, R11 |
| 35 | tuiles du hub | `kpi_ventes` | oui (test) | V11 |
| 36 | calepinage signés 1 | en vigueur 1 | égal sur le jeu ; V2 acceptée : 2 contre 1 | R11 |
| 37 | jeu de données : 4 devis (com. 2) | en jeu 3 (com. 1) | non | V7 |
| 38 | par statut « En retard » 1 | en retard 4 | non : statut enregistré | R10 |
| 39 | notification 6 | impayées 6 | égal sur le jeu ; 20 de plus : 20 contre 26 | R9 |
| 40 | top produits | aucun | non mesuré | — |
| 41 | `comparison` | aucun | non mesuré (`null` sans `from`) | D7 |

## Là où l'inventaire est à nuancer

- **n° 36 et 39** ne divergent pas sur le jeu demandé : il faut, en plus, une V2 acceptée (36) ou plus de 20 impayées (39).
- **n° 24** : la route `/ventes/devis/` rend les 4 versions, V1 remplacée comprise. Seul l'écran la masque
  (`pages/ventes/DevisList.jsx`, filtre `is_active === false`, lu et non exécuté) ; Q2C compte bien 3.
- **n° 27** : égal seulement quand les totaux sont rangés ; avant, les cartes affichent 0 avec `totaux_en_attente` = 3.

## Nouveaux constats pour la session Ventes (fichiers non touchés)

- **V11** `ventes/reports.py::kpi_ventes` : taux de conversion des devis conçus à **200 %** quand V1 signée et un autre
  devis signé ont un calepinage mais pas la V2 : les « conçus » (en jeu, 1) excluent la V1 que les « signés » (2) gardent.
- **V12** `ventes/bi_datasets.py::factures_queryset` : itéré en instances, il lève `AttributeError` (annotation `total_ht`
  contre la propriété `Facture.total_ht`). La requête de rapport (`run_query`) fonctionne ; aucun autre appelant vérifié.

## Goldens K11 (`tests_parite_ventes_devis.py::GoldenReportingTests`)

Un test nommé par route : `test_golden_reporting_dashboard`, `…_reports_sales`, `…_pipeline`, `…_commercial_dashboard`,
`…_sales_leaderboard`, `…_balance_agee_export`, plus `…_balance_agee_export_detail`. Ils figent ce qui est SERVI, écarts
compris : changer un golden demande la décision correspondante. Rejoués sur `6376250d` (main intact) : mêmes valeurs,
15 tests verts sur 16 ; seul le détail échoue, sa feuille n'existant pas encore à ce commit (ajoutée au lot C2).

## Limites

Données construites, aucune donnée réelle ; écrans non exécutés (routes seulement). L'export de la balance âgée exige le
droit `reporting_export` : le rôle Commercial reçoit 403, sa parité (n° 15) n'est donc prouvée que pour qui peut exporter.
