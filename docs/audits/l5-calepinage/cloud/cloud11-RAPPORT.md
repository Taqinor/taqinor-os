PAS PRÊT : deux lanes encore en cours (ADEV46 + ADEV116, ADEV163) ; le contrôle complet (gardes, lint, tests des modules touchés comparés à main) n'est pas encore lancé sur la branche assemblée.

# Cloud 11 « fin de liste » — rapport (branche `lot69/cloud11-fin-de-liste`, partie de main 235d6c3b2a)

État au 24/12/2026, premier tour : sept lanes de construction et un vérificateur lancés ; deux lanes ont rendu (ACAL2060 ; défauts d'écran). Rien n'est coché par cette session.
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
- Pompe non comparée (D-ACAL-322) — NON CONSTRUITE, déjà écrite ailleurs : commit 3911d5ec37 de `lot69/cloud2-choix-article-restes` (version retenue par `CLOUD7-TRI.md` l. 317 ; `cloud7-pompe` est la rivale écartée). Absente de main et d'integration-85. À fusionner par l'orchestrateur : `git merge-tree` avec integration-85 donne 4 conflits (`calepinage_ecarts_devis.json`, `ecart_devis.py`, `empreinte_livrable.py`, `rapport/__init__.py`).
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

## Lanes en cours (aucun résultat encore : rien ci-dessous n'est prouvé)
| Lane | Tâches | Modèle |
|---|---|---|
| 1 | ADEV46 (test nommé absent sur main, sélecteur présent), ADEV116 | sonnet |
| 2 | ADEV163 (neuf lecteurs des lignes d'une option) | sonnet |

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
