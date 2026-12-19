# Lot P3 — ACAL1327 (fidélité aux maquettes v1) relue contre ACAL1841 (v2)

Sources lues : `docs/plans/PLAN_AUDIT_CALEPINAGE.md` lignes ACAL1327 (groupe « Fidélité aux maquettes », lignes 1429-1523,
sous-partie « Restes » comprise) et ACAL1841 ; `docs/audits/decisions.yml` (D-ACAL-179, D-ACAL-233, D-ACAL-281, D-ACAL-283,
D-ACAL-285) ; `docs/audits/acceptation/ACAL/*.results.json` (champ `couvre`). Aucun fichier sous `docs/` n'est modifié.

Classes : **(a)** remplacée par une clause d'ACAL1841 ; **(b)** sans objet (raison + décision ou enregistrement) ;
**(c)** reste à prouver → script `lotP3-essais-nuit-1327.mjs`.

| # | Clause d'ACAL1327 (phrase du plan) | Classe | Preuve / renvoi |
|---|---|---|---|
| C1 | « Given la pile locale reconstruite (`migrate` + front reconstruit) » | (a) | ACAL1841 « Given la pile locale reconstruite (`migrate` + rebuild du front) » |
| C2 | « jouer sur la pile reconstruite chaque « Preuve en direct » des tâches cochées » / « Then chacune est affirmée à l'écran, sur l'API ou au PDF » | (b) | Déjà jouée, pas remplacée (ACAL1841 ne couvre que ACAL1800-1840) : les 43 ids cochés du groupe ont chacun un enregistrement PASS dont `couvre` les cite — 1288, 1289, 1294 → 2026-11-23-bfb859c90 ; 1308, 1329, 1334, 1335, 1338, 1339 → 2026-11-23-f7d5f1a7e ; 1317, 1321, 1333, 1341, 1344, 1353 → 2026-12-05-2a28c75b2 ; 1283, 1332 → 2026-12-06-1467ffc60 ; 1292, 1319, 1323, 1331, 1345 → 2026-12-06-702c2e3f5 ; 1281, 1290, 1295, 1297, 1328, 1336 → 2026-12-15-2c95c8894 ; 1309, 1320 → 2026-12-15-995559b88 ; 1330 → 2026-12-15-c27969ee1 ; 1300, 1303, 1304, 1305, 1306, 1349 → 2026-12-18-468c68aba ; 1291, 1337, 1340 → 2026-12-18-7e84c1b46 ; 1342 → 2026-12-18-7aea1c53c ; 1293 → 2026-12-19-7fe1d57d8. Seule exception : ACAL1279 (cochée, preuve « n/a — garde », aucun enregistrement) |
| C3 | « ranger les paires maquette/écran » ; « les 13 paires sont rangées sous `test-results/maquettes/` » ; méthode « spec `frontend/e2e/calepinage-maquettes.spec.js` » | (a) | ACAL1841 « lance `frontend/e2e/calepinage-maquettes.spec.js` (ACAL1806) » et « les quatorze planches v1 \| v2 \| réel » : les 13 noms v1 sont dans les 14 (la 14ᵉ est Présentation) |
| C4 | « relue par un relecteur NEUF (jamais le constructeur) qui rend FIDÈLE / PROCHE / ÉLOIGNÉ et la liste des écarts » | (a) | ACAL1841 « faire juger chaque planche par un relecteur NEUF » ; « un verdict FIDÈLE / PROCHE / ÉLOIGNÉ / ABSENT / NON COMPARÉ par écran (14), mesures des deux côtés, écarts restants listés » |
| C5 | « fini quand l'enregistrement couvre chaque id coché du groupe avec un verdict FIDÈLE par écran » (référence : maquettes v1) | (b) | D-ACAL-233 (06/12/2026) « la maquette v2 fait foi partout » (après D-ACAL-179) et D-ACAL-281 (lignes réécrites sur la v2) : un verdict contre la v1 ne juge plus rien. La cible devient celle d'ACAL1841 (K8 : 0 ÉLOIGNÉ, ≥ 10 FIDÈLE), plus faible que « FIDÈLE partout » — écart à assumer dans la note du plan |
| C6 | « jouer EN PLUS les essais non rejoués de la nuit : V3 points 6 (rail « Système » à deux lignes) » | (c) | `lotP3-essais-nuit-1327.mjs` :: « essai de la nuit V3 point 6 » (`DEVIS_DEUX_OPTIONS`) |
| C7 | « … 7 (verrou d'édition, deux onglets) » | (c) | `lotP3-essais-nuit-1327.mjs` :: « essai de la nuit V3 point 7 » (`DEVIS_VERROU`, `AVEC_ECRITURE=1`) |
| C8 | « … 8 (non-régression R1) » | (c) | `lotP3-essais-nuit-1327.mjs` :: « essai de la nuit V3 point 8 » (virgule décimale dans un Chrome en anglais : « 12,5 » kWc, « 12,0 » panneaux) ; le reste de R1 en geste manuel, voir plus bas |
| C9 | « … V1 n°1c (« vendus » d'un devis accepté) » | (c) | `lotP3-essais-nuit-1327.mjs` :: « essai de la nuit V1 n°1c » (`LEAD_DEVIS_ACCEPTE`) + contre-épreuve « devisés » (`LEAD_DEVIS_NON_ACCEPTE`) |
| C10 | « une paire jugée PROCHE ou ÉLOIGNÉ donne une tâche d'écart, jamais une coche » ; « chaque écart devient une tâche » | (a) | ACAL1841 « écarts restants listés » et `_dette.yml` « ne fait que rétrécir ». ACAL1841 ne dit pas « tâche » : la conversion en tâche reste un geste d'orchestrateur |
| C11 | « Preuve en direct : enregistrement `docs/audits/acceptation/ACAL/<date>-<sha9>.md` et `.results.json` (`couvre:` les ids cochés ; paires et verdicts par écran) » | (a) | ACAL1841 « commite l'enregistrement `docs/audits/acceptation/ACAL/<date>-<sha9>.md` » et « `results.json` à jour ». Les quatre essais (C6-C9) demandent encore leur propre enregistrement : le script en donne le relevé `lotP3-essais-nuit-1327.jsonl`, l'orchestrateur l'enregistre |
| C12 | « Jumeaux : … ACAL1193 est couverte ici si cochée » | (b) | ACAL1193 cochée, enregistrement PASS 2026-12-19-d9baa91cf ; son seuil a été réécrit par D-ACAL-281 (au plus 24 contrôles + 1 « Régler ») |
| — | « Persistance / Emplacement / Code net / Appelants / Assertions / Listes figées / Contrat partagé / Test rouge : n/a » ; « Hors périmètre : toute correction de code ; le deploy » | — | Aucune preuve demandée |

## Lignes BLOCKED qui attendent « la preuve en direct due à ACAL1327 »

Elles renvoient aux planches d'ACAL1841 (rien n'est joué ici) : Main → ACAL1280, 1282, 1284, 1285 ; Panneaux → 1296, 1298 ;
Électrique → 1299 ; Schéma → 1301 ; Résultats → 1302 ; Documents → 1307 ; Liste → 1310 ; Démarrage rapide → 1311 ;
Tablette → 1312 ; Téléphone → 1313 ; Téléphone client → 1314 ; spec des paires → 1315 (désormais ACAL1806).
L'enregistrement 2026-12-18-a63e65d30 (FAIL, couvre 1280, 1312, 1835) en est déjà une partie.
**Pas des preuves de fidélité**, donc pas couvertes par ACAL1841 : ACAL1322 (dossier technique en 120 s),
ACAL1343 (liste de 300 lignes en moins de 5 s), ACAL1348 (mesures à l'écran). Il leur faut leur propre rejeu.

## Variables du script

Le plan ne nomme aucun dossier pour ces essais : **aucun défaut n'est écrit**. Variable absente ⇒ la clause sort `NON_PROUVE`.

| Variable | Dossier attendu | Clause |
|---|---|---|
| `DEVIS_DEUX_OPTIONS` | devis dont les options « sans » et « avec batterie » n'ont pas le même nombre de panneaux (ou pas la même puissance) | C6 (et C8 si `DEVIS_R1` est absent) |
| `DEVIS_R1` | (facultatif) devis rouvert pour la frappe de C8 ; rien n'est enregistré (écritures coupées) | C8 |
| `DEVIS_VERROU` + `AVEC_ECRITURE=1` | devis **brouillon** réservé au rejeu, jamais remis à un client | C7 |
| `LEAD_DEVIS_ACCEPTE` | lead dont le calepinage porte un devis accepté (accepté avant, à la main, sur la copie de revue : aucun script n'accepte) | C9 |
| `LEAD_DEVIS_NON_ACCEPTE` | (facultatif) lead dont le devis n'est pas accepté | contre-épreuve de C9 |

Plus `COMPTE`, `MOT_DE_PASSE`, `BASE_FRONT`, `SORTIE` du socle (`_commun.mjs`).

## Écritures

Seul C7 écrit : sur `DEVIS_VERROU`, l'onglet A ajoute « · rejeu lotP3 onglet A » au texte client puis enregistre ; l'onglet B,
ouvert avant, ajoute « · rejeu lotP3 onglet B » puis enregistre avec l'ancien jeton (attendu : 409). Deux marques différentes
sont nécessaires : un corps identique renvoyé par le même utilisateur est rejoué par le serveur (`_cle_reprise_verrou`,
`apps/ventes/views/devis_edition.py`) au lieu d'être jugé par le verrou. La marque A reste sur le brouillon et est listée en fin
de rejeu (`brouillon()`), jamais retirée par le script. C8 tourne dans un contexte en-US dont toutes les écritures vers l'API sont coupées.

## Gestes manuels (non automatisés ici)

- **Relecteur neuf** (C4) : un jugement humain, pas un script — il appartient au rejeu d'ACAL1841.
- **R1-P** (le PDF suivi par `?demande=`) : seule la virgule décimale de R1 (R1-N, et « 12,0 » de CFIN3) est rejouée ;
  R1-P se joue à la main sur la copie de revue.
- **Enregistrement** (C11) : écrire `<date>-<sha9>.md` et `.results.json` à partir de `lotP3-essais-nuit-1327.jsonl`.
- Le comportement R2-19 « Concevoir en 3D » sans enregistrement d'un devis non modifié n'est **pas** dans la ligne ACAL1327 :
  pas rejoué.

## Lancement

```
cd frontend
COMPTE=… MOT_DE_PASSE=… BASE_FRONT=http://localhost:4183 \
  DEVIS_DEUX_OPTIONS=… LEAD_DEVIS_ACCEPTE=… DEVIS_VERROU=… AVEC_ECRITURE=1 \
  node e2e/rejeux/lotP3-essais-nuit-1327.mjs
```
