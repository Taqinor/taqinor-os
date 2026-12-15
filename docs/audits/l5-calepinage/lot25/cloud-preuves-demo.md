# Preuves du calepinage sur données de démonstration (session cloud) — rapport PARTIEL

État au 15/12/2026, 16:11 UTC. Branche `cloud/preuves-demo`. Aucune tâche cochée, aucune PR, aucune fusion.
Aucun verdict de tâche n'est encore rendu : le premier lot de rejeux est en cours.

## 1. La pile montée ici

| pièce | état | remarque |
|---|---|---|
| Code | `origin/dev-lot24` (`d194537e6`) + les commits de specs de `lot25/specs-bout-en-bout` | le lot 24 a été fusionné dans `main` depuis ; la pile n'a pas été rebasée |
| Postgres 16 + pgvector, Redis, Python 3.11, frontend construit (`VITE_E2E=1`) | en place | installés à la main, Docker n'a pas de démon ici |
| Base MIGRÉE (`erp_db`, les 2 421 migrations) | EN COURS : 837 migrations appliquées après ~40 min | un seul cœur, aucun cache de base ; fin non prévisible |
| Base de mise au point (`erp_fast`) | en place, `seed_demo` + `seed_catalogue` joués | schéma créé depuis les modèles (`migrate --run-syncdb`, migrations sautées) : les données posées par des migrations n'y sont pas. Tout ce qui est joué jusqu'ici l'est sur CETTE base |
| Stockage de fichiers | faux S3 (`moto`) | le binaire MinIO n'est pas téléchargeable (hôte fermé) |
| Navigateur | Chromium 158 préinstallé, alias de la révision attendue par Playwright 1.65 | la révision exacte (1254) n'est pas téléchargeable |

## 2. Ce qui bloque (réseau de l'environnement cloud)

1. **WebKit absent** (`cdn.playwright.dev` fermé) : aucun scénario Safari / iPhone réel ne se joue ici (ACAL1346 cas WebKit, ACAL1813, 1815, 1819, 1982).
2. **PVGIS fermé** (`re.jrc.ec.europa.eu`) : la simulation du calepinage n'a aucun repli hors ligne (`services/pvgis_serie.py`), le bouton Simuler rend son refus nommé. Une vingtaine de tâches « après simulation » ne se jouent donc qu'en partie. Piste en préparation : un faux PVGIS local qui rejoue les réponses enregistrées du dépôt (`apps/calepinage/tests/fixtures_pvgis/`, Casablanca 2020) ; les chiffres ainsi obtenus n'auront aucune valeur, seuls les textes et la mise en page se jugeront.
3. **Tuiles de carte fermées** (`api.maptiler.com`) et aucune clé : l'atelier tourne sur son fond de repli (clé factice + tuiles 403, le montage `carteRefusee` des specs).
4. **Images de référence (ACAL1426)** : faisables ici, mais prises avec Chromium 158.0.8127.88 au lieu de la révision de la CI ; à confirmer par la CI avant de s'y fier.
Ouvrir ces trois hôtes dans les réglages de l'environnement lèverait 1, 2 et 4. Je ne l'ai pas demandé (consigne : aucune question à Reda).

## 3. Specs de bout en bout (premier passage, base de mise au point, Chromium)

Détail, commandes et preuves : `docs/audits/acceptation/ACAL/traces/2026-12-15-cloud/specs/causes-rouges.md`.

| spec | résultat | cause lue |
|---|---|---|
| `calepinage-studio.spec.js` | 2 verts, 3 rouges | SPEC : pas de montage de carte de repli → « Carte indisponible ». Corrigé (commit `480d1751`) ; sur copie : 4 cas verts, le cas tablette 1180 × 820 reste rouge (bandeau « Site non localisé » sur 2 lignes : rail à 160 px au lieu de 92) |
| `calepinage_tactile.spec.js` | 2 verts, 3 rouges, 2 sautés | l.517 téléphone : SPEC PÉRIMÉE (le 3e toucher tombait sur la puce « Annuler le dernier point »), corrigé (`480d1751`), vert sur copie. l.350 souris et l.432 doigt : SPEC PÉRIMÉE (l'atelier recadre la caméra à la fermeture du contour, ACAL1422 ; vue de départ « Maroc » → surface refusée > 10 ha) ; correction non faite : il faut relire la position d'un sommet après le recadrage, aucun crochet n'existe. CAL107 sauté (pas de clé de carte), WebKit sauté |
| `calepinage-mesures-ecran.spec.js` | 1 vert, 2 rouges, 9 sautés en cascade | DÉFAUT D'ÉCRAN : 38 contrôles visibles à l'étape Toit guidée (base 34, plafond de la maquette 33), 6 tailles de texte (base 4), 8 cibles sous 44 px (base 7). L'adresse, « Localiser » et 9 outils de carte sont encore visibles : ACAL1293 n'est pas livrée à l'écran. La base n'a PAS été réécrite : à 38 elle casserait le cas « plafond de la maquette » |
| `calepinage-parcours.spec.js` | 4 verts, 1 sauté | CALX130 sauté par la spec elle-même (pas de clé de carte) |
| `calepinage-perf.spec.js` | 1 vert, 1 rouge, 1 sauté | 544 ms de médiane contre 200 ms de plafond ; machine sans carte graphique et chargée : mesure sans valeur ici |
| `calepinage-visuel.spec.js` | pas encore jouée | |

**ACAL1346** : aucun des quatre scénarios tactiles n'est vert ici (deux par spec périmée, un par clé de carte absente, un par WebKit absent).
**ACAL1286** : non prouvable en l'état, les specs ne sont pas vertes.

## 4. Tâches du tri

Tri des 92 tâches B et C pour cette pile : `docs/audits/acceptation/ACAL/traces/2026-12-15-cloud/tri-demo.md` (lecture du texte et du code, rien d'exécuté) : 23 jouables ici, 40 en partie, 17 réservées au poste, 12 portées par une spec ou un test.

Lots de rejeu prévus, un seul à la fois sur la pile :
- T1 (EN COURS) : 1945, 1966, 1552, 2068, 1735, 1293, 1707
- T2 : 1330, 1925, 1907, 1665, 1980, 1808, 1719, 1641
- T3 : 1643, 1644, 1645, 1667, 1932, 1668, 1666
- T4 : 1193, 1661, 2038, 1737, 1650, 1716, 1722, 1957, 1940
- T5 : 1320, 2053, 2052, 1508, 2056, 1709, 2058
- T6 (si le faux PVGIS fonctionne) : tâches « après simulation » (1608, 1630, 1631, 1633, 1634, 1655, 1657, 1914, 1939, 1959…)

## 5. Verdicts

Aucun pour l'instant.

## 6. Défauts trouvés (geste, attendu, vu)

1. Étape Toit guidée, 1280 × 720, calepinage neuf : attendu ≤ 33 contrôles visibles (maquette, ACAL1293) ; vu 38, dont le champ d'adresse, « Localiser » et 9 outils de carte.
2. Tablette 1180 × 820, lead sans position : le bandeau « Site non localisé » tient sur 2 lignes et pousse le rail et le panneau d'étape de 68 px (92 → 160). À trancher : défaut de la coque ou spec à réaligner.
3. Téléphone 390 × 664 pendant un tracé : la puce « Annuler le dernier point » apparaît sur la carte (≈ 170 px de carte visible) là où un coin peut être posé ; un toucher à cet endroit annule le point au lieu d'en poser un. Constat, non jugé.

## 7. Ce que seule la pile du poste peut prouver

Les 17 tâches « POSTE » du tri (rejeux d'acceptation sur objets numérotés, WebKit, verdict de fidélité à une maquette), tout chiffre comparé à un devis ou un calepinage réel, les mesures de performance (ACAL1347, ACAL1758), et, tant que PVGIS est fermé, toute production simulée.
