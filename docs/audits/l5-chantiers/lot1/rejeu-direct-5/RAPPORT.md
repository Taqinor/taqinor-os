# Rejeu direct 5 (recette) — chantiers L5 lot 1 — sha 2b7cdb218d (integ-l5ch) — 2026-12-19

Verdict : 6/7 PASS (P1, P3, P4, P5, P6, P7), P2 FAIL (oracles 2 et 3 : la Réception ouverte par le technicien appelle argent/ -> 403 + erreur console).
Aucun défaut bloquant : pas de prix visible sans droit (écrans + API fr/ar), pas de donnée d'une autre société, pas de perte, refus toujours dits en clair, gestes courants OK.

## Contre-vérification
| Correctif | Verdict | Preuve |
|---|---|---|
| F1 Aujourd'hui | partiel | « Pas encore parti » OK sans pointage (F1_01/F1_02) ; i1 pointée arrivée+retour mais À préparer -> encore « Pas de chantier aujourd'hui » (P3_01) |
| R3 fausse date transitoire | ok | P3_N9_300/900/1800 |
| R7 erreurs console tech | partiel | fiches/onglets propres ; reception?id=2/3 -> argent 403 (r7.json). 404 attachments ignorés |
| R2 peut_* tech | ok | api/r2_peut.json, PATCH actes 403 x15 |
| C-b onglet Contrats tech | ok | N1_c1_04_onglet_6.png |
| F2 pastille Matériel | ok | P3_02_materiel.png |
| Balayage DH/MAD | ok | n1.json, api/tech_probe.json ; contre-épreuve resp/admin api/contre.log, p2c.json |

## Constats nouveaux / reconduits (S4, non bloquants)
N5-1 recherche d'en-tête coupée à 390 (déjà rejeu 4) ; N5-2 Échap ne ferme pas « Ce que voit le client » (déjà rejeu 4) ;
N5-3 « Omar Tazi » / « Tazi Omar » selon l'écran. Connu : C-a, R4, R6.

Oracle 10 : 14 violations identiques au rejeu 4, aucune sur chantiers/actes. Données écrites : voir constats.txt.
Pile laissée en marche : Django pid 29065, vite preview pid 29067.
