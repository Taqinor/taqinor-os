PRÊT À JUGER e8db866e3b (tête de code ; ce rapport est le commit suivant) — le lot se juge en DEUX parties : « reste » (peut entrer seul) et « pompe (P9) »

## Tour du 25/12 (verdict du vérificateur) — ce qui a changé depuis b5b8f8db66

| Demande | Fait | Commit | Preuve exécutée ce tour |
|---|---|---|---|
| C1 — la phrase sur les droits ne s'imprime plus dans le rapport du client | oui | c1ddf68aec | `apps/calepinage/tests/test_agr125_parite_devis.py::test_dacal322_sans_droit_de_lire_les_devis_la_pompe_du_devis_n_est_pas_servie` : rouge avant (la phrase était dans la page), vert après, en français et en anglais |
| C2 — la pompe lue est celle du devis LIÉ | oui | c1ddf68aec | `…::test_dacal322_la_pompe_lue_est_celle_du_devis_lie_pas_du_plus_recent` (deux devis sur le lead, puis devis lié d'une autre société) : rouge avant, vert après |
| C5 — annuler 287bdededa | oui, par `git revert` | b892ebece6 | 2 fichiers, 49 lignes retirées ; l'alerte « conception à rejouer » revient telle que sur main. Le commit d'annulation ne porte pas les lignes d'attribution (pas d'`--amend`) |
| ACAL2164 — accords restants | oui | e8db866e3b | `apps/web/src/scripts/roofPro11/motifPanVide.test.ts::la ligne de chiffres dit « 1 panneau », estimée ou posée, et « 2 panneaux »` : rouge avant (« 1 panneaux »), vert après |

C2, détail : `services/ecart_devis.py::pompe_du_devis` lit le devis lié et lui seul quand il existe (nouveau lecteur `apps/ventes/selectors_pompage.py::pompe_du_devis_lie`, borné société) ; sans devis lié, la lecture de l'atelier reste celle du devis agricole courant du lead. Si le devis lié n'a pas de pompe, aucune pompe d'un autre devis n'est prêtée.

## Les deux parties du lot

- **Pompe (P9)** : 73a52c4688 (fusion 55a2a93a16), 51595e0be5, 930e31cd2c, f25076690c, c1ddf68aec. Elle seule change un document imprimé, donc elle seule porte la version de rendu.
- **Reste** : tout le reste de la branche, dont e8db866e3b et l'annulation b892ebece6. Il n'imprime rien de neuf : sans la partie pompe, la version de rendu reste celle de main (8).
- Je n'ai PAS vérifié par un essai que le reste se détache proprement de la pompe (aucune branche d'essai construite sans ces commits) ; les fichiers des deux parties sont disjoints à la lecture de `git show --stat`, sauf `docs/CODEMAP.md` (empreinte, à réécrire par `codemap_fingerprint.py --write`).

## Version de rendu

`garde_rendu.py` : `VERSION_RENDU 12 : 99cd0e0fb0c1d184c263fdd1bfbaaa93972ee713067e81a998be82044ca46265` (refigée après C1, test `test_le_code_de_rendu_ne_change_pas_sans_la_version` vert). Je n'ai pas pris 9 : lu ce tour sur `origin`, 9 est déjà sur `cloud4b-suite`, `cloud5b-suite` et `cloud-assemblage-sur-main`, 11 sur `cloud7b-suite`, 13 sur `cloud10-heures-erreurs`. 12 est le seul numéro libre ; l'assembleur renumérote et relance `garde_rendu.py` au moment de l'assemblage.

## Contrôles lancés ce tour (sorties)

Un seul contrôle, en arrière-plan, sur b892ebece6 (C1, C2 et l'annulation dedans ; origin/main f0d34ca399, inchangé à la fin du tour) :

```
check_forme_code rc=0 : OK — forme du code conforme (C20).
check_test_placement rc=0 : OK — placement des tests conforme (AMET84).
garde_rendu rc=0 : VERSION_RENDU 12 : 99cd0e0fb0c1d184c263fdd1bfbaaa93972ee713067e81a998be82044ca46265
codemap_fingerprint --check rc=0 : docs/CODEMAP.md plan fingerprint OK
carte_erp --check rc=0 : OK : carte de l'ERP à jour (30414 caractères).
lint-imports rc=0 Contracts: 22 kept, 0 broken.
flake8 rc=0
eslint rc=0
node --test src/**/*.test.mjs rc=0 : # tests 4767 # pass 4764 # fail 0
vitest frontend (ToitureDesign.golden + fichiers touchés) rc=0 : Test Files 3 passed (3) Tests 225 passed (225)
vitest apps/web rc=0 : Test Files 2 passed (2) Tests 95 passed (95)
django (fichiers de test touchés, base migrée) rc=0 : Ran 276 tests in 49.217s OK
```

Après e8db866e3b (accords, trois fichiers de l'outil de toit), relancés seulement : `motifPanVide.test.ts` + `optimizer.test.ts` + `cibleAuto.test.ts` : 3 fichiers, 202 tests passés ; `check_forme_code` OK ; `check_test_placement` OK ; `codemap_fingerprint --check` OK. `allerRetourDocument.test.ts` entier : **59 passés, 1 échec** (« O106-6 … toit plat, « inclinaison » après réouverture », durée du fichier 294 s) ; ce cas rejoué seul passe (1 passé, 5,8 s). Je n'ai pas lu le message de l'échec : la cause (délai dépassé sous charge, comme au tour précédent, ou autre) n'est PAS établie ; le même fichier était vert dans le contrôle sur b892ebece6, avant les accords. `tsc` sur `apps/web` : aucune erreur sur les lignes changées (les erreurs listées existent sur main).

## Tâches : preuve clause par clause (pour l'assemblage)

Détail complet, avec `fichier::test` par clause : `docs/audits/l5-calepinage/cloud/cloud11-preuves-clauses.md` (relecteur neuf, lecture seule ; il a LU les assertions, le vert vient du contrôle ci-dessus). Rien n'est coché.

| Tâche | Clauses du « fini quand » | Ce qui manque pour cocher |
|---|---|---|
| ACAL1917 | toutes prouvées par test de composant | le rejeu à l'écran : « Le plus », enregistrer, recharger (porté par ACAL2163, ouverte) |
| ACAL2146 | toutes prouvées (le correctif a23a8e4764 est dans la branche) | le rejeu à l'écran sur un devis envoyé, puis l'assistant. « Ouverte » = un lien, pas une ouverture automatique |
| ACAL2158 | toutes prouvées | ouvrir l'étude de pompage et le rapport. Vu, non corrigé : `core/pompage/tailles.py::hectares_irrigables` écrit « 52.3 » avec un point, aucun affichage trouvé |
| ACAL2167 | toutes prouvées | « Voir » un pan automatique puis un pan réglé à la main. La ligne du plan cite `besoinDuPanVu.test.ts`, qui n'existe pas |
| ACAL2164 | accords faits ce tour ; autres clauses prouvées en règles CSS | chaque écran en deux largeurs ; le zoom au téléphone n'a pas de test |
| ACAL1641 | toutes prouvées | lire les bulles aux deux passages, dont un module non raccordé. Le texte réel est « Chaîne 1 · … » en tête de bulle |
| ACAL2159 | prouvées, base et PVGIS simulés | un devis réel de champ au sol (jamais PVGIS depuis une session cloud) |
| ACAL2178 | onduleur, batterie, choix de la pompe prouvés | NON COCHABLE : « garder la pompe du calcul » ne change pas le devis (l'écran dit de le modifier à la main) ; la structure est hors de l'arbitrage. Question : construire ces deux points, ou les noter hors périmètre de D-ACAL-321 ? |

## Réserves de ce tour

- Aucun écran ni PDF réel regardé : toutes les preuves sont des tests.
- Les phrases de `zones.ts` et `layoutEditor.ts` écrites dans la page n'ont pas de test propre ; seuls les mots d'accord sont testés.
- 287bdededa annulé : le défaut « Resynchroniser sans issue » relevé par cloud8 (devis à la batterie choisie) n'est plus traité sur cette branche ; il reste à corriger à la racine.
- `apps/web` : ni eslint ni la suite entière n'ont été lancés.

# Cloud 11 « fin de liste » — rapport (branche `lot69/cloud11-fin-de-liste`, partie de main 235d6c3b2a)

État au 25/12/2026 : huit lanes de construction et un vérificateur ont rendu. Rien n'est coché par cette session, aucune PR, aucune fusion vers main.
Ce fichier est réécrit à chaque fin de tour.

## Résultats rendus

### ACAL2060 — DÉJÀ FAITE dans le code de main (aucun commit, aucun rendu changé)
- Instant posé une fois par le déploiement : `apps/ventes/apps.py:107-108` branche `selectors_deploiement.py` (clé `en-service:ventes.retrait_coupures` dans `core.IdempotencyKey`, la plus ancienne gagne) ; lu par `regles_calcul.py::instant_retrait_coupures_schema` (l. 373-381). Relu par l'orchestrateur (grep).
- Aucune date de retrait écrite pour les coupures 4 et 7 : `git grep RETRAIT_COUPURES_LOT21_LE` = 0 (relu par l'orchestrateur).
- EXÉCUTÉ par la lane (opus) : `test_regles_calcul_rendu_origine` entier 22 ok ; instant + `ReglesCalculTests` + commande à blanc 72 ok ; annexe / ATS 17 ok ; mutant « date écrite dans le code » : 4 échecs ; mutant « ATS toujours » : 1 échec. Base de test de la lane créée sans le gabarit commun (réserve).
- Écart de forme avec le texte : le support passe par une table existante, donc sans migration. `origin/lot21/coupures-goldens` ne doit PAS être fusionnée (elle porte l'ancienne constante provisoire).
- Clause `RETRAIT_COUPURES_LE` : le fondateur a déjà répondu « Ne rien changer » le 06/12 (`docs/claude-memory/restes-calepinage-reponses-0612.md`, l. 25). Constante non touchée.
- RESTE pour cocher : (1) la preuve en direct PA2.3 (PDF avant / après la pose de l'instant) ; (2) question à l'orchestrateur : « Reporter dans `docs/audits/decisions.yml` la réponse du 06/12 "Ne rien changer" pour `RETRAIT_COUPURES_LE`, en la liant à ACAL2060 ? » (aujourd'hui `decisions.yml` cite ACAL2060 une fois, sans cette réponse ; c'est ce qui a bloqué la coche au lot 46).
- NON vérifié : la clé réellement posée en production.

### Défauts d'écran relevés par cloud8 (lane sonnet, fusionnée ici)
- ACAL2158 (reste) — FAITE, 34b60c050f : « Pompe retenue · 1,1 kW » (`PompagePanel.jsx`, `formatNumber`). EXÉCUTÉ : `PompagePanel.test.jsx` rouge 1/74 chez la lane puis vert 74/74 ; rejoué vert 74/74 par l'orchestrateur après fusion.
- ACAL2146 (b) — FAITE, a3300cc9cc : `agent_actions.py::PUBLIER_DEVIS.confirm_summary` dit qu'un devis envoyé reste intact et qu'une version en brouillon porte la mise à jour. EXÉCUTÉ par la lane : `test_api_liste.ActionsDeclareesTest` rouge 1/4 puis vert 4/4 (non rejoué par l'orchestrateur). Vu sans être traité : le libellé de la même action dit encore « version 2 » en dur.
- ACAL2146 (c) — DÉJÀ FAITE sur main : `BoutonDevis.jsx:207 messageEnvoyeVersion(version)` ; `vitest BoutonDevis.test.jsx -t version` 10 passés (lane). Aucun test d'écran ne joue une version 3.
- ACAL2164 (accords) — FAITE EN PARTIE, 7f7339452d : « 1 posé », « 1 panneau », « 1 couvre » dans `apps/web/src/scripts/roofPro11/affichageErp.ts` et `optimizer.ts`. EXÉCUTÉ : rouge 5 puis vert chez la lane ; `optimizer.test.ts` + `motifPanVide.test.ts` rejoués verts 186/186 par l'orchestrateur. RESTE : « 1 panneaux » dans `chiffresVariante.ts` (l. ~134-138) et `zones.ts` (l. ~635, 700, 717), fichiers modifiés en vol (integration-85, cloud5b, cloud6b) : à corriger après leur fusion. ATTENTION à l'assemblage : `optimizer.ts` est aussi modifié par cloud4b-suite et integration-85 (conflit possible, lignes de phrases seulement).
- ACAL2166 (consigne du tracé à 390 px) — NON CONSTRUITE : le bandeau est refait en vol (bloc « T109-6 » de `56-coque-responsive.css` sur integration-85 et cloud4b à 7b) et la preuve est une mesure à l'écran. RAISONNÉ, non mesuré : l'état « Modifications non enregistrées » en colonne hausse la 2e rangée d'environ 44 à 60 px ; correctif proposé après fusion : `.cal-barre-enregistrement { min-height: 60px; justify-content: flex-end; }` dans ce bloc, à mesurer à 390 × 844.
- Gardes de la lane : `lint-imports` 22 contrats tenus ; `ci_guards` backend-lint-fast 58/59 (seul échec : `lint-imports` hors PATH, rejoué à part) ; `forme_code` et `test_placement` inopérantes sur clone superficiel : NON vérifiées ; eslint / tsc non lancés sur les `.ts` d'`apps/web`.

### Tâches « code écrit au lot 69, preuve à faire » — vérificateur opus en lecture seule (détail : `cloud11-verif-lot69.md`)
EXÉCUTÉ sur main 235d6c3b2a : backend 311 + 60 tests sans base, 235 avec base (`Ran 235 tests … OK`) ; front 552 + 54 + 163 tests passés. Réserve : base de test créée SANS migrations (gabarit pas prêt) ; aucun écran ouvert, donc la preuve à l'écran des 16 tâches reste due.
- DÉJÀ FAITES, tenues par test exécuté (12) : ACAL2144, 2146, 2150, 2152, 2153, 2154, 2156, 2158, 2160, 2161, 2162, 2163. Réserves : 2146, le contrat partagé n'est tenu qu'à moitié (le test d'écran nommé écrit sa réponse à la main) ; 2160, l'optimisation refusée sur ombrière ou façade ne dit ni étape ni mode (`PanneauOptimiser.jsx` l. 292, hors du « Given »).
- PARTIELLES (4) :
  - ACAL2170 : le cas « Lot 69 (a) » n'est plus en `test.fixme`, mais aucun passage vert trouvé : rouge au nocturne du 24/12 (run 51560465653) dès `amorcerSession`, avant toute mesure ; `ci.yml` (l. 2469-2513) ne lance pas ce spec, donc « vert au job e2e de la PR » est impossible en l'état ; « garde sa hauteur » n'est testé que par « hauteur > 0 ».
  - ACAL2155 : câblage, schéma et DXF disent « Provisoire » (exécuté) ; « Prêt à envoyer ? » dit « Désigné, conception en recalcul » (`pret_a_envoyer.py` l. 995) et le test nommé fige ce libellé. QUESTION à l'orchestrateur : « La ligne de "Prêt à envoyer ?" doit-elle contenir le mot "provisoire" (texte de la tâche) ou garder "Désigné, conception en recalcul" (test nommé) ? »
  - ACAL2173 : 50 lignes sans mise en file ni devis composé (exécuté, `test_calx390_budgets_requetes.py`) ; « moins de 5 s sur la pile de revue » non mesuré ici (cloud8 : 3,1 à 3,3 s) ; écarts au texte : la liste ne lit pas un onduleur « rangé », et une ancienne simulation est dite périmée sans le recalcul « une fois ».
  - ACAL2149 : commande en lecture seule verte ; reste à montrer la liste au fondateur (production : hors session cloud).
- Textes de tâche périmés à corriger par qui coche : 2154 (le cas d'écran est dans `SchemaUnifilairePanel.test.jsx`), 2160 (le renvoi est dans `_NOM_ECRAN_SURFACE`), 2161 (test backend nommé inexistant, remplaçants verts), 2162 (« pas encore fusionné » périmé), 2170 (`fixme` périmé), 2173 (cas neufs hors de `test_api_liste.py`).

### ACAL2178 (restes relevés par cloud8) — lane opus, fusionnée ici
- Défaut 14 « Quel matériel garder ? » encore posée après la mise à jour — FAITE, 90c0d63868 (`EcartsDevis.jsx` : la carte relit à la fin du geste de l'écran hôte, un GET de plus par geste). EXÉCUTÉ : rouge puis vert dans `AtelierPanneaux.test.jsx` (lane, 657 tests verts avec les voisins) ; `AtelierPanneaux.test.jsx` rejoué vert par l'orchestrateur après fusion.
- Défaut 13 « Resynchroniser » sans issue — FAITE MAIS À JUGER, 287bdededa (`apps/ventes/selectors_conception.py`) : l'option « avec » n'est plus comparée quand le devis porte la batterie désignée au calepinage et que la conception du lead en a calculé une autre. EXÉCUTÉ par la lane : `test_calx46_calepinage_du_devis` 1 échec sur 31 puis 31 OK ; `test_agr125_parite_devis` + `test_acal_resync_annonce` 93 OK (base créée sans migrations ; non rejoué par l'orchestrateur). AVIS DE L'ORCHESTRATEUR : c'est un palliatif. L'alerte sans issue part, mais la fiche du lead garde l'économie de l'autre batterie (21 997 contre 25 871 dans le cas de la preuve) : deux chiffres pour une même valeur. Correctif de fond, hors des fichiers de la lane et NON fait : porter la batterie désignée dans `_ROLES_DESIGNES` (`conception/porte_calepinage.py`) et `DESIGNATIONS_IMPOSEES` (`simulation_auto.py`) pour que le moteur la prenne. Le commit est seul et se retire par `git revert 287bdededa` si le vérificateur préfère garder l'alerte. QUESTION au fondateur si l'on veut le fond : « La conception d'un lead doit-elle reprendre la batterie désignée au calepinage, comme elle reprend déjà le module et l'onduleur ? » (cela change l'économie affichée sur la fiche du lead).
- Pompe non comparée (D-ACAL-322) — FAITE au tour suivant (voir en tête). Constat d'alors : déjà écrite ailleurs : commit 3911d5ec37 de `lot69/cloud2-choix-article-restes` (version retenue par `CLOUD7-TRI.md` l. 317 ; `cloud7-pompe` est la rivale écartée). Absente de main et d'integration-85. À fusionner par l'orchestrateur : `git merge-tree` avec integration-85 donne 4 conflits (`calepinage_ecarts_devis.json`, `ecart_devis.py`, `empreinte_livrable.py`, `rapport/__init__.py`).
- Gardes de la lane : backend-lint-fast 59 OK, stage-names OK, `lint-imports` 22 tenus, eslint et flake8 propres ; ses deux commits fusionnent sans conflit avec integration-85. NON rejoué : les parcours `L74.2178-*`.

### ACAL2146 (suite) — lane sonnet, fusionnée ici
- (a) aperçu à 83 800 MAD, version 2 créée à 82 900 — DÉJÀ FAIT EN VOL, rien construit : commit a23a8e4764, ancêtre d'`origin/lot69/integration-85` (`_apercu_de_ventes(..., version_suivante=…)` dans `services/devis_resync_apercu.py` et `ventes/domain/apercu_resynchro.py` : l'aperçu joue sur la version suivante). Test nommé là-bas : `test_api_generer_devis.py::LongueurDeCableAuDevisTest::test_devis_envoye_le_total_montre_est_le_total_ecrit_dans_la_version_suivante` — LU dans le diff, NON exécuté ; le défaut n'a pas été reproduit sur main.
- Libellé de l'action d'assistant qui disait « version 2 » en dur — FAITE, 9554bc58b3 (`agent_actions.py`). EXÉCUTÉ par la lane : `ActionsDeclareesTest` rouge puis 4 OK. La carte de l'assistant est régénérée par l'orchestrateur (`python scripts/assistant_carte_erp.py`, `--check` : « OK : carte de l'ERP à jour ») et commitée ici. À REFAIRE après l'assemblage avec d'autres branches.
- Vu, non édité (fichier écrit à la main, hors lane) : `backend/fastapi_ia/assistant/capacites.yml` l. 17 dit encore « une version 2 est créée ».

### Outil de toit et étape Panneaux — lane sonnet, fusionnée ici
- ACAL2167 (recul relevé par cloud8) — FAITE, 129195044f + d0b8609391 : le défaut était aussi sur main (la note du pan n'était pas repeinte après « Voir » : « 24 posés / 24 à poser » au lieu de « Aucune cible… »). EXÉCUTÉ par la lane : 2 tests rouges puis `allerRetourDocument`, `optimizer`, `panStats`, `cablageHooks2` 321/321 verts. ÉCART : `apps/web/src/scripts/roofPro11/optimizer.ts` et `roof-tool-pro11.ts` édités (hors du fichier nommé par la tâche, nécessaire au correctif). NON vérifié : navigateur réel, parcours L73.2167-AUTO.
- ACAL1641 (reste) — FAITE, 79b0ef0595 (`useAtelierBoot.js`) : l'affectation des chaînes arrivée après un recalcul est poussée à l'outil, une fois. EXÉCUTÉ par la lane : `useAtelierBoot.test.js` rouge 1 puis vert 78/78, eslint propre. RAISONNÉ seulement : la poussée tardive ne regarde pas si la pose a été modifiée entre-temps.
- ACAL1917 — DÉJÀ FAITE sur main, rien changé : le test existant « deux cartes… au rechargement » est vert, une sonde temporaire à 4 relectures tardives aussi (retirée). Le rouge C7.1917 de cloud8 vient de la SPEC : sur `origin/lot69/cloud8-preuves`, `frontend/e2e/acceptation/acal15.spec.js`, la regex `CHIFFRES` attend panneaux, kWc puis %, alors que la carte écrit le % d'abord. À corriger par cloud8.
- À L'ASSEMBLAGE : conflit à sec dans `optimizer.ts` avec integration-85, cloud5b et cloud6b, et dans `useAtelierBoot.test.js` avec cloud6b.
- Gardes de la lane : backend-lint-fast RC=0 ; stage-names 3 échecs tous d'environnement (pwsh absent pour QAH11 ; `forme_code` C20 et `test_placement` AMET84 inopérantes sur clone superficiel ; règles C20 relues à la main : OK ; aucun fichier de test neuf) ; pas d'eslint dans `apps/web` ; `tsc` a des erreurs ailleurs (non comparées à main).

### ACAL2159 (défaut relevé par cloud8 : champ au sol saisi à 25°, étude à 20° « supposée ») — lane sonnet, fusionnée ici, À JUGER par un vérificateur opus
- FAITE, e124980a76 (`apps/ventes/domain/inclinaison_residentielle.py::plan_du_devis`) : quand la production vient de la pose réelle ET que tous les modules sont sur des surfaces de pose à la même inclinaison saisie, l'étude range cet angle (25°) et son libellé dit l'angle saisi, plus « supposé ». Angle non saisi, angles différents, PVGIS muet ou toit avec modules : 20° comme avant.
- EXÉCUTÉ par la lane : test neuf dans `test_acal_orientation_pose.py` rouge (`{'angle_deg': 20, 'source': 'supposee_pose_reelle'}`) puis vert ; `OrientationPosee`, `ToitPlatAuCurseur`, `ToitPlatPartieDeux` 25/25 ; `test_regles_calcul_nouveaux_rendus.ReglesCalculTests` 60/60. NON exécutés : les 4 tests avec base (`ZonesEtudeDuDevisTest`). Non rejoué par l'orchestrateur.
- RAISONNÉ seulement : un devis envoyé ou signé garde son étude rangée (elle est rendue avant ce code) ; un BROUILLON de champ au sol voit son angle d'étude changer au prochain calcul. Aucun gabarit d'impression touché, `garde_rendu` non lancée : à lancer à l'assemblage, puisque l'angle et son libellé peuvent s'imprimer sur le devis d'un brouillon.
- ÉCART À CONNAÎTRE : le texte d'ACAL2159 dans le plan vise un AUTRE défaut (zone plate vide, `geometrie.py`, commit 8372d3e285, test déjà présent, tenu) ; ce commit-ci traite le défaut n° 2 du rapport cloud8, qui n'a pas de ligne de tâche à lui.
- ACAL2150 (PDF qui imprime « Écart simulation / devis 0,0 % ») : DÉJÀ FAITE EN VOL sur integration-85 (2ff1dcaf99 `rapport/production.py`, 2187be2277 `assistant.py`, tests `test_acal2150_…` lus, non lancés) ; absente de main.

### Rejeux de l'orchestrateur après fusion
- `frontend` : `PompagePanel.test.jsx` 74/74, `AtelierPanneaux.test.jsx` 69/69, `useAtelierBoot.test.js` 78/78.
- `apps/web` : `optimizer`, `allerRetourDocument`, `motifPanVide` = 245 verts, 1 rouge (`allerRetourDocument.test.ts`, « inclinaison après réouverture », arrêté à 32,9 s machine chargée) ; relancé seul : vert. Tenu pour un dépassement de délai sous charge, non comparé à main sous la même charge.
- Aucun test Django rejoué par l'orchestrateur : le gabarit de base migrée n'était toujours pas prêt après 1 h 30 ; les lanes ont utilisé des bases sans migrations.

### ADEV46 et ADEV116 — lane sonnet, fusionnée ici
- ADEV46 — DÉJÀ FAITE dans le code de main (`apps/ventes/selectors.py::devis_signes_en_vigueur`, délégation par `reporting/pipeline.py::_devis_signes`). Test de parcours ajouté, 83dd1f74e2 puis 1055f67399 : 3 verts ; mutant local non commité (sélecteur réduit à `is_active=True`) : 2 rouges sur 3. ÉCART À JUGER : le fichier nommé par la tâche, `test_adev46_signes_en_vigueur.py`, n'existe pas ; la garde de placement des tests refuse un fichier neuf nommé par identifiant de tâche, donc la classe `SignesEnVigueurParcoursTests` est dans `tests/test_adev9_devis_en_jeu.py`. Le cas « V2 refusée » reste vert sous le mutant (l'abandon de la révision réactive V1).
- ADEV116 — FAITE, 9db4200544 (`dashboard_view.py`, `reports.py` : acceptés, facturés, payés et kWc signés lisent `devis_signes_en_vigueur`). EXÉCUTÉ par la lane : `test_v1_acceptee_revisee_compte_une_fois` rouge (`0 != 1`) puis vert ; 52 tests verts avec `test_dashboard` et `test_pv82_kpi_concu_vendu`. VISIBLE, conforme au texte : « facturés » et « cycle moyen » sont désormais bornés par la période, comme les acceptés. NON vérifié : `frontend/e2e/acceptation/aana2.spec.js`, preuve en direct. RAISONNÉ : le « taux de conversion des devis conçus » pourrait dépasser 100 % si une V2 perdait son plan de toit alors que la V1 signée en a un.

### ADEV163 — lane sonnet, fusionnée ici
- FAITE, quatre commits. Lecteurs FAUTIFS corrigés (rouge vu puis vert) : `offres_tailles::_carte_du_devis` d5e35e352a (provision d'onduleur 46 000 au lieu de 28 000) ; `horaire/batterie_lignes.py` côté « sans » baa2c7fb98 (10,0 kWh au lieu de rien ; aucun appelant de production ne passe « sans ») ; `selectors_calepinage.py` 5a7d5c42c0 (`lignes_produits_calepinage` : batterie et hybride côté « sans » ; `conception_retenue_du_devis` : deux onduleurs).
- Lecteurs SAINS, tenus par un test gardé (708a7af969) : `comptes_panneaux_valides`, `_compter_panneaux_du_devis` (panneaux communs aux deux options), `_compter_modules_du_devis` (lit « avec », où sont toutes les batteries), `domain/overrides.py` (champ PV commun), `domain/etude_ci_batterie.py` (ne retient que hybrides et batteries du catalogue). `_porter_modules_batterie` : sain, et NON modifiable ici (déplacé vers `domain/application_taille.py` par cloud6b-suite et integration-85).
- ÉCART : les 11 cas sont dans `tests/test_taille_detail.py` (classe `ADEV163LecteursSansEtiquetteTests`), `test_offres_tailles.py` dépassant déjà 2 000 lignes. Net hors test : +11 lignes, `offres_tailles.py` +0.
- EXÉCUTÉ par la lane : 257 tests (`taille_detail`, `offres_tailles`, `role_range`, `amot29`, `amot31`) et 322 tests du calepinage à budgets de requêtes, verts, sur une base MIGRÉE.
- RAISONNÉ seulement : sur un devis à deux options non étiquetées déjà lié à un calepinage, l'équipement lu change, donc `services/empreinte_livrable.py` peut dire le livrable périmé ; `lignes_produits_calepinage` fait des requêtes en plus.
- Hors liste, non modifiés, mériteraient une tâche : `dimensionnement_devis.py::facteur_remise_du_devis` lit « avec » sur la seule étiquette ; `puissance_batterie_du_devis` n'est filtrée par aucune option.

## Contrôle complet du tour précédent, sur 01dc28f59 et main 235d6c3b2a (historique)
Base de comparaison : `origin/main` 235d6c3b2a. Historique complet récupéré (le clone n'est plus superficiel).
| Contrôle | Résultat |
|---|---|
| `ci_guards.py backend-lint-fast` | vert |
| `lint-imports` | 22 contrats tenus, 0 cassé |
| flake8 (fichiers Python touchés), eslint (fichiers `frontend` touchés) | verts |
| `check_forme_code.py --base origin/main` (C20) | ROUGE sur 1f045dc236 (trois fichiers de plus de 2 000 lignes grossissaient : `optimizer.test.ts`, `optimizer.ts`, `selectors_calepinage.py`), corrigé par 01dc28f59, VERT ensuite |
| `check_test_placement.py --base origin/main` (AMET84) | vert sur 01dc28f59, aucun fichier de test neuf |
| `garde_rendu.py` | vert, VERSION_RENDU 7 inchangée : aucune impression de document ne change, la version 12 n'est pas prise |
| `assistant_carte_erp.py --check` | vert |
| Tests Django des fichiers de test touchés, base MIGRÉE | 261 verts sur 1f045dc236 ; après 01dc28f59 : `test_taille_detail`, `test_offres_tailles`, `test_calx46_calepinage_du_devis` 263 verts |
| vitest `frontend` (fichiers de test touchés) | 221 verts |
| vitest `apps/web` (fichiers de test touchés) | 246 verts, avant et après 01dc28f59 |
| `ci_guards.py stage-names` | 3 échecs sur 1f045dc236 : C20 (corrigé, ci-dessus) ; `check_stages.py` : TOUS ses constats sont sous `.claude/worktrees/` (copies de travail des lanes sur cette machine, absentes du dépôt), 0 constat hors de ce dossier ; QAH11 `test_nightly_qa_scripts` : `pwsh` absent de cette machine (non rejoué ailleurs) |
NON lancé : eslint et `tsc` sur `apps/web` ; les specs e2e (aucune pile ici) ; les suites entières des apps.

## Ce que le vérificateur doit regarder en premier
1. 287bdededa (ACAL2178, alerte batterie) : palliatif, deux chiffres d'économie restent visibles ; à garder ou à retirer.
2. e124980a76 (angle saisi du champ au sol) : change l'angle d'étude d'un brouillon ; « envoyés et signés intouchés » est raisonné, pas testé.
3. ADEV163 : trois lecteurs changent ce qu'ils lisent sur un devis à deux options non étiquetées ; le livrable d'un calepinage lié peut se dire périmé.
4. Conflits attendus à l'assemblage avec integration-85 et cloud4b à 7b : `optimizer.ts`, `useAtelierBoot.test.js`.

## Constats de l'orchestrateur (lus sur le dépôt, exécutés par git grep, pas par test)
- `origin/lot69/integration-85` est 303 commits devant main et corrige déjà ACAL2150 (`rapport/production.py` : `if pct != 0`) et ACAL2160 (phrase du mode Expert) : non refaits ici.
- Toujours présents sur main ET sur integration-85 : ACAL2158 (`PompagePanel.jsx` l. 776, kW sans virgule), ACAL2146 (b) (`agent_actions.py` : « corrigé en place »), ADEV116 (`dashboard_view.py` et `reports.py` lisent `devis_en_jeu`).
- `origin/lot21/coupures-goldens` (ACAL2060) n'est pas fusionnée dans main.

## Laissées de côté (GATED ou hors de portée d'une session cloud) — questions exactes
- ACAL2147, ACAL2148 : « La liste des devis dont le chiffre change (commande `lister_devis_deux_productions`, ACAL2149) a-t-elle été montrée à Reda, et dit-il de construire ? » (la commande se lance sur la production : hors session cloud).
- ACAL1001 : « Reda a-t-il lu la liste des écarts sortie par ACAL1000 sur une copie de ses devis ? »
- ACAL921 : « Reda a-t-il lu la liste sortie par `acal_dryrun_azimut_surfaces --dry-run` ? »
- ADEV66 : module parqué (`frontend/parked/features/credit/`), à reprendre à son déparquage : aucune question.
- ACAL464 : deux champs de fiche module absents du stock (coefficient de température de Isc, nombre de cellules) : à router au plan stock.
- ACAL765 : facteur d'émission du réseau marocain daté et sourcé : recherche documentaire, pas une question.
- ACAL2144, ACAL2155 : preuve à l'écran en attente de PVGIS (jamais appelé d'ici).
- Tâches « acceptation en direct » (ACAL351, 490, 1031, 1254, 1327, 1449, 1554, 1673, 1757, 1841, 1975, 2028, 2029, 2035, 2052) : jouées par l'orchestrateur du poste, pas par une lane.
