# Lot 22 — verdicts sur la trace R82 (vérificateur en lecture seule, 06/12/2026)

Trace : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R82.md` ; pièces ouvertes sous
`C:/dev/taqinor-pile-revue/tmp/preuves/R82/` (captures PNG, `j*.json`, `j*.mjs`, `j*.out`, `lib.mjs`).
Code servi : `702c2e3f5` (ancêtre de HEAD, 469 commits derrière). Depuis `702c2e3f5`, `releve/` n'a été touché que par
`5ba9056f2` (photo refusée, sans effet sur ACAL1812/1949), `client/` que par `3c3805008` (ACAL2023), `fileEnvoiPhotos.js`
et `session-bridge.js` par aucun commit. `origin/main..HEAD` ne porte aucune correction d'un point R82 (seul `fffb81cc1`,
la trace elle-même).
Moteur : `lib.mjs` prend WebKit sauf `engine:'chromium'` explicite ; `j6.mjs` : `devices['iPhone 13']`, 390 × 664.

## Verdicts

| tâche | verdict | preuve (trace, capture, test) | reste (geste ou défaut) |
|---|---|---|---|
| ACAL1319 | **sans réserve** | R82 ; `j3_02`, `j4_01`, `j5_apres_30s` regardées ; `j3.json` : URL `/calepinage/621`, POST 201, GET relevé id 12 Longueur 11,8 / Largeur 5,2 « MESUREE » ; `j4.json` : PATCH 200, relu 11,6 / 5,4. WebKit. | — |
| ACAL1812 | **non cochable** | R82 ; refus vu : `j6_04` + `j6.json` (focus `INPUT#releve-precision`, bandeau au-dessus du pied à y 580) ; succès vu : `j6_05b_succes_2s` (bandeau « Relevé enregistré… » entièrement visible au-dessus de « Terminer le relevé ») ; persistance vue : `j6_06` + `e6_recharge` « 22° · saisie à la main ». | Deux clauses rejouables NON vues après le succès : (1) le focus — `e5_succes_500ms` est pris AVANT la réponse (`msg: null`, focus `BODY`), et rien n'est mesuré à 2 s (`j6.mjs` l. 39 : capture seule) ; (2) « la pente reste lue 22° · saisie à la main APRÈS le succès » — le texte à 500 ms précède la réponse, et `j6_05b` montre le bas du formulaire, pas la pente. Test présent (lu, NON vu vert) : `frontend/src/features/calepinage/releve/ReleveVisite.test.jsx::« le succès est dit dans la même bannière (focus) et la pente tapée reste lue « saisie à la main », écrite UNE fois »` (l. 340-341 : `activeElement === bandeau`, `releve-pente-valeur` = « 22° · saisie à la main ») — mais ces clauses se rejouent sur la pile, donc D-ACAL-183 ne s'applique pas. Geste : WebKit iPhone 13 390 × 664, rejouer le pas « succès » de `j6.mjs`, attendre `releve-message` contenant « Relevé enregistré », lire `document.activeElement` (attendu : `[data-testid=releve-message]`) et le texte de `releve-pente-valeur`, faire défiler la pente en vue et capturer. |
| ACAL1949 | **avec test nommé** | R82 ; écran + JSON : sous B aucun POST, B ne voit aucun brouillon de A ; LS et IDB vides après déconnexion ; rejeu coupé : même clé, un seul relevé (`j11`). Clause non rejouable à l'écran (A reconnecté, la file de A partie UNE fois — impossible au geste puisque la déconnexion purge la file, ce que la tâche exige) : `frontend/src/features/calepinage/releve/ReleveVisite.test.jsx::« relevé de A, connexion de B : rien d'envoyé ni montré ; A reconnecté : envoyé UNE fois, la même clé au rejeu coupé »` (l. 454), assertion lue, présent à `702c2e3f5`, NON vu vert. | Voir triage « effacement à la déconnexion » : DÉCISION, pas défaut de la tâche. |
| ACAL1979 | **sans réserve** | R82 ; `j10_624_01` regardée à côté de `j10_maquette_v2` : panneau 344 × 712 à (820, 92), légende et barre du soleil en bas ; WebKit tablette. | — |
| ACAL1835 | **non cochable** | R82 ; `j10.json` : contrôles DANS `#rp9-studio-inspecteur` = 13 (625) et 14 (624), donc K6 ≤ 19 (`frontend/e2e/calepinage-studio.spec.js` l. 60-79, compte dans le panneau) n'est pas violé. | Montage faux : 625 porte le bandeau « non localisé » (panneau 644 de haut) ; conception (6 panneaux) ≠ taille posée (30) ; compte fenêtre 35 vs 22 sans correction chiffrée ; pas de planche composite ; spec non jouée. Geste : calepinage localisé de 30 panneaux dont la conception a la taille posée, WebKit 1180 × 820 tactile, compter les contrôles dans `#rp9-studio-inspecteur`, planche v1 \| v2 \| réel, verdict d'un relecteur neuf. Verdict antérieur concordant : `lot22/verification-preuves-lot22-e.md`. |
| ACAL1837 | **non cochable** | R82 ; carte sans production : montage, pas défaut (voir triage). | Geste : calepinage simulé dont la conception a la taille posée, WebKit 390 × 844 avec la spec, planche, mesures, verdict d'un relecteur neuf. Verdict antérieur concordant : `lot22/verification-preuves-lot22-c.md`. |
| ACAL1838 | **non cochable** | R82 ; même montage que 1837. Chromium accepté ici : le texte de la tâche ne nomme pas de moteur, et la clause (mise en page bureau 1440 × 900 souris) n'en dépend pas. | Geste : même calepinage (conception = taille posée), 1440 × 900 souris, planche, mesures, verdict d'un relecteur neuf. Verdict antérieur concordant : `lot22/verification-preuves-lot22-e.md`. |

## Triage des défauts de la trace

| point | statut | cause / raison |
|---|---|---|
| ACAL1949 — relevé de A effacé à la déconnexion | **DÉCISION** | L'effacement est ce que la tâche demande (poste partagé) : `frontend/src/providers/session-bridge.js::viderStockagesPersonnels` (préfixes `taqinor.releve.`, types binaires `calepinage.releve`), appelé par `emitAuthLogout` ; `fileEnvoiPhotos.js` l. 24-25 le dit. Le vrai manque est l'AVERTISSEMENT : le menu de déconnexion (`j9d_03`) ne dit pas qu'un relevé en attente sera perdu, alors qu'un badge « 1 » est visible sur l'icône de synchro ; et l'écran promet « il partira au retour du réseau », trompeur sur un poste partagé. À trancher par le fondateur (avertir / bloquer la déconnexion). |
| ACAL1835 — 35 contrôles vs 19 | **FAUX (portée)** | K6 compte dans le panneau (`calepinage-studio.spec.js` l. 60-79) ; `j10.json` : 13 / 14. Le compte de 35 porte sur la fenêtre entière. |
| ACAL1837/1838 — carte sans production | **NON REPRODUIT** | Comportement voulu B1 : `frontend/src/features/calepinage/client/vueClient.helpers.js::tuilesClient` (l. 137-177) lit la production de la conception et la tuile « mise à jour » ne paraît que si `kwh > 0 && !memeTaille(kwcConception, kwcPose)` (`apps/web/src/scripts/roofPro11/tailleConception.ts::memeTaille`) ; le montage avait une conception d'une autre taille que la pose (D-ACAL-97 / ACAL2023). |
| O1 — rechargement complet de l'atelier | **RÉEL** | `frontend/src/features/calepinage/atelier/useAtelierBoot.js::demarrerBoot` l. 211-214 : `if (window.__taqinorRoofBooted) { window.location.reload(); … }`. Non expliqué : pourquoi le même parcours en Chromium (`j8`) n'a pas rechargé. |
| O4 — flèche retour hors ligne → « Une erreur est survenue » | **RÉEL** | Page de `RouteErrorBoundary.jsx` ; cause amont (chargement de route paresseux hors ligne, probable) NON tracée. |
| O5 — réponse coupée / pas de réessai | **NON REPRODUIT** tel que décrit | Coupure = artefact du montage ; `useReleveEnFile.js::renvoyer` ne relance qu'au montage et sur `online` (aucun minuteur) : choix possible, DÉCISION si on veut un réessai en ligne ; 2 → 1 mesures est juste (la pente est partie). |
| O6 — pied au milieu de l'écran pendant l'attente | **RÉEL** | `j12_tel_626_3s` : pied à mi-hauteur pendant le chargement ; cause CSS non localisée. |
| O7 — ligne « max » vide à l'étape Panneaux | **RÉEL, hors périmètre (ACAL1829)** | `frontend/src/features/calepinage/atelier/coque/etapes/EtapePanneaux.jsx` l. 340-347 / 418-421 : `ligneMax` vide sans `max`, `memoire.max` ni `besoin.tiennent`. |

Aucun de ces points n'est DÉJÀ CORRIGÉ dans `origin/main..HEAD`.

## Non vérifié
- Aucun test lancé : les tests nommés (ACAL1949, ACAL1812) sont lus, pas vus verts.
- O1 : écart WebKit / Chromium inexpliqué ; O4 et O6 : cause amont non tracée.

Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.

COCHABLES: ACAL1319=preuves-R82.md ACAL1949=preuves-R82.md ACAL1979=preuves-R82.md
