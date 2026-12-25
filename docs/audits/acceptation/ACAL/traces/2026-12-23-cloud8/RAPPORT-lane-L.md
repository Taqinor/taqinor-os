# Lane L (cloud8) — preuve en direct, code 235d6c3b2a, front :4174 / API :8001 / erp_m2
Spec : /tmp/claude-0/s/596478613946/scratchpad/wm2/frontend/e2e/acceptation/acal22.spec.js (clauses par tâche en tête ; eslint exit 0 ; check_test_determinism : 0 ligne acal22, il reste rouge sur acal18). Aucun commit, aucun fichier produit modifié.

| Tâche | Rejeu existant (non modifié) | Parcours complet P81 | Non joué |
|---|---|---|---|
| ACAL1917 | C7.1917 rouge (ordre de regex dans le spec, TypeError null) | PROUVÉE : 1917-cartes vert (r22, 2.3m) | calepinage 2049 absent, dossier équivalent ; fidélité visuelle non jugée |
| ACAL2146 | C7.2146 rouge (total), -assistant rouge (phrase), -V3 vert | DÉFAUT : ecran (r25), variante et assistant (r23) rouges ; version3 verte (r22) | variante jouée par la route (aucun bouton) |
| ACAL2164 | liste rouge (404 roof-image de données d'autrui), accords rouge (donnée du spec), autres verts | DÉFAUT : accords rouge ; liste, releve, trace x2, fixation, kwc verts | - |
| ACAL2035 | rouge : clause proposition | DÉFAUT (écart) : 2035-rapport rouge sur la seule clause proposition | lead 1742 absent |
| ACAL1641 | rouge (bouton enregistrer absent, défaut du spec) | PROUVÉE : survol-passage1 et 2 verts | calepinage 1936 absent |
| ACAL2165 | obstacles, estouest, montrer verts | PROUVÉE : les 3 + majuscule (survol) verts | - |
| ACAL2088 | 5 verts, cadrage rouge (1422) | DÉFAUT : cadrage rouge ; retraits, report, soleil, toit-sombre verts | couleurs de la page publique (apps/web non servi) |
| ACAL1312 | tablette rouge (28 contrôles) | DÉFAUT : même échec unique | fidélité « jugée » non jugée ; règle @media lue dans les fichiers seulement |
| ACAL1835 | idem | DÉFAUT : même échec | WebKit absent ; planche v1/v2/réel ; fidélité visuelle non jugée |

## Lignes Playwright
  ✓   2 devis et cartes (reprise du lot 15) › P81.ACAL1917-cartes — ACAL1917 (2.3m)            [r22]
  ✘  2 [acceptation] › _oracles.js:116:5 › devis et cartes (reprise du lot 15) › P81.ACAL2146-ecran — ACAL2146 (3.2m)  [r25]
  ✘   3 … P81.ACAL2146-variante — ACAL2146 (3.3m)   /  ✘   4 … P81.ACAL2146-assistant — ACAL2146 (2.4m)   [r23]
  ✓   6 … P81.ACAL2146-version3 — ACAL2146 (2.3m)   [r22]
  ✘  12 … P81.ACAL2164-accords — ACAL2164 (1.4m)    ✓ 13 … P81.ACAL2164-kwc (4.8m)    [r22]
  ✘  19 … P81.ACAL2035-rapport — ACAL2035, ACAL1956, ACAL1755 (2.5m)   [r22]
  ✓  14/15 … P81.ACAL1641-survol-passage1 (49.5s) / passage2 (48.5s)   [r22]
  ✓   5 … P81.ACAL2165-obstacles (18.0s) [r23 ; rouge en r22 sur un 401, jeton expiré]  ✓ 17 estouest  ✓ 18 montrer
  ✘  20 … P81.ACAL1312-tablette — ACAL1312, ACAL1835 (35.9s)   ✘ 24 … P81.ACAL2088-cadrage (42.5s)   [r22]

## Défauts (promis / vu / symbole lu)
1. ACAL2146 — annonce avant le geste = ce qui est créé. Vu : « Total TTC 85 700 → 83 800 » et câble solaire « 60 → 120 » ; la V2 créée vaut 82 900,00 et garde le câble à 60 (panneaux 13→11 justes ; l'assistant annonce 82 900, juste). Symboles : ventes/domain/apercu_resynchro.py::apercu_de_resynchronisation (joue sync_devis_from_layout sur la V1 envoyée), le geste réel joue sur la V+1 (calepinage/services/devis.py::resynchroniser_devis, _version_suivante). Lien de cause probable, non démontré. Envoyé intact, V2 brouillon, variante, signé refusé (409/409) : tenus.
2. ACAL2146 — la confirmation de l'assistant dit « (un devis envoyé est corrigé en place) » alors qu'une version 2 est créée : apps/calepinage/agent_actions.py, PUBLIER_DEVIS.confirm_summary.
3. ACAL2164 — accords au singulier. Vu sur un pan d'un panneau : « 1 posés / 8 à poser — seul 1 tient… », « 1 posés / 8 saisis à la main », « 1 panneaux · 0,71 kWc », « Vos choix sont tenus… : 1 panneaux ». Symboles : roofPro11/affichageErp.ts ~176-180, chiffresVariante.ts ~134-138, panneaux/constructeur.js::accorderNote (ne corrige ni « 1 posés » ni les autres notes).
4. ACAL2035 — « la proposition nomme l'autre chiffre et la raison » : la proposition ne montre que le chiffre du devis (12 453 kWh/an). Le texte de tâche se contredit (« Hors périmètre : le PDF /proposal lui-même ») : à trancher. Rapport PDF, cas égal, « Réviser », envoyé intact : tenus. Texte lu : captures/P81-ACAL2035-proposition.txt.
5. ACAL2088 (rejeu 1422) — « Créer le toit » 12,4 × 8,6 en Expert à 1440 × 900 : toit 269 px sur carte 916 px (29 % < 40 %). Symbole : roofPro11/cadrageToit.ts::cadrerALaFermeture via roof-tool-pro11.ts::go3DView. Capture P81-ACAL2088-1422-cotes.png.
6. ACAL1312 / ACAL1835 — 28 contrôles visibles à 1180 × 820 (attendu ≤ 22). Le reste des mesures passe (rail, panneau 344, bandeau, bouton 56/15/16, cartes h≈78). Au-dessus du rail, un bandeau « Calcul de la conception du lead en cours » absent de la maquette. @media : aucune dans les feuilles 50-55 ; 42-trace-toit.css, 57-liste.css, 58-telephone.css ont les leurs (sont-elles « la coque » ? non tranché).

## Observation hors clause (non instruite)
Captures 2164-fixation : la nomenclature dit « Aucun module n'est posé sur la conception » alors que la 3D montre des panneaux (probablement la conception semée non enregistrée ; non vérifié).

## Arbre et données
- captures/ : 80 fichiers P81-* (regardés en planches de vignettes, quelques-uns en grand). Supprimés car en chargement ou vides : 2035-version-suivante, 2146-signe, 6 vues téléphone accords/kwc. Les captures suivies écrasées par mes runs sont remises à l'identique ; 4 .pdf.tmp supprimés.
- Non suivis à trier par l'orchestrateur : ACAL/2026-12-24-235d6c3b2.{md,results.json}, ACAL/2026-12-25-235d6c3b2.{md,results.json} (écrits par mes runs ; chaque run récrit le fichier du jour, ils ne valent pas bilan complet).
- Base erp_m2 (lecture) : 8 leads cloud8-L (917, 935-941), 7 calepinages (951-957), devis DEV-202612-0003 envoyé et 0004 brouillon ; produit « cloud8-G Module 720 » gardé ; réglages société mode_meteo / fenetre_annees laissés ; aucun système de fixation cloud8-l.
- Le serveur produit tente power.larc.nasa.gov pendant les runs, refusé par le proxy (403) : appel sortant du produit, pas du spec.
