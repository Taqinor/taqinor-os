# Restes des critiques du lot 21 (a à f) — tri sur le code de `dev-lot22` (1c9535775)

Lecture seule, rien exécuté (aucun test joué : pas de pile, pas de base). Chaque verdict vient d'une lecture du code actuel ou du `git show` des commits cités. Aucun montant, aucun nom de client.

## Les quatre restes déjà signalés

### (1) `pompage.py::_RESERVES` : 5 réserves traduites seulement — RÉEL
- `backend/django_core/apps/calepinage/services/rapport/pompage.py::_RESERVES` (l. 63) : 5 repères (`agricole_pump_hours`, `vitesse relative n`, `rendement non publié`, `estimation sur débit déclaré`, `débit à la HMT inconnu`). `_avertissement_lisible(texte, langue)` rend l'anglais pour ceux-là ; tout autre texte passe tel quel (en français) s'il ne porte pas de clé technique.
- Phrases qui restent en français dans un PDF `en` (sources lues) :
  - `services/pompage.py` l. 146 « irradiation PVGIS indisponible pour ce site… » ; l. 158 `production['motif']` / « production heure par heure non calculée » ;
  - `core/pompage/volumes.py` l. 349 « profil d'irradiation horaire nul — volume journalier nul » ; l. 401 « ni durée de pompage ni irradiation journalière… » ;
  - `views/pompage.py` (`avertissements`) : l. 421 (alerte d'écran), l. 477 / 482 (aucun variateur, pompes dans l'autre tension), l. 487 (aucune pompe à courbe…), l. 492 (pas de prix renseigné), l. 563 (« %d chaîne(s) de %d modules… »).
- Fichier à toucher : `pompage.py` (ajouter les marqueurs), ou traduire à la source (`volumes.py`, `services/pompage.py`, `views/pompage.py`, plus lourd).
- Test existant : `apps/calepinage/tests/test_calx297_rapport_etude.py` (`PompageTest`, il a déjà des cas `langue='en'`, l. 590-604).
- Jumeaux : `_SOURCES_HMT` (déjà FR/EN), `core/pompage/champ.py` (littéraux) ; `apps/ventes/contract_samples/etude_pompage_preview.json` l. 608 et 779 (anciens motifs, optionnel). Le texte `motif` de `production_mensuelle` n'est pas dans `_RESERVES` : lire sa source avant de le traduire (texte libre variable).
- Visible client : OUI, le PDF d'étude de pompage en anglais. Aucun chiffre, un texte (la langue du PDF). Pas de prix.

### (2) `EtapeResultats.jsx::DevisSansEcart` ne nomme pas le devis quand la conception est incomplète — RÉEL (reste connu, D-ACAL-203)
- `frontend/src/features/calepinage/atelier/coque/etapes/EtapeResultats.jsx::DevisSansEcart` (l. 297) : le nom vient de `data.conception.devis_lie.reference`, servi seulement par `services/devis_retenu.py` (l. 279, `'devis_lie': devis_lie_et_pose(calepinage)`) qui ne rend rien si la conception n'est pas `complet`. Sans conception la ligne dit « Devis lié : motif », sans nom (c'est ce que dit le commentaire du composant).
- Correction côté serveur : servir la référence du devis lié hors de la conception. `services/equipements.py::devis_lie_et_pose` est pure et ne dépend pas de la conception : l'exposer comme clé racine (à côté de `ecart_devis_motif`, `services/ecart_devis.py::_ecart_devis_et_motif`, branché en `services/electrique.py` l. 1960), puis lire cette clé dans `DevisSansEcart`.
- Fichiers : `services/ecart_devis.py` (ou `electrique.py`), `contract_samples/calepinage_resultat.json` (clé racine nouvelle, exemple et note ACAL1915), `EtapeResultats.jsx`.
- Tests existants : `apps/calepinage/tests/test_acal_ecart_devis.py` ; `EtapeResultats.test.jsx` (l. 1714-1758, testid `cal-res-devis-sans-ecart`) ; le contrat est lu par les tests de contrat du résultat.
- Jumeaux : `PanneauEconomie.jsx` (lit aussi `ecart_devis_motif`, à vérifier).
- Visible client : non, écran vendeur (étape Résultats). Aucun chiffre.

### (3) Vocabulaire « désigné » pour l'onduleur REPRIS dans les messages de resynchronisation — RÉEL (C3 partiel ; C1 et C2 sont corrigés)
- C3 : le commit 1d2d1650b a corrigé les phrases de GÉNÉRATION (`MESSAGE_ONDULEUR_REPRIS_NON_CHIFFRE`, `MESSAGE_BASCULE_REPRIS_AVEC_BATTERIE`, drapeau `repris` dans la décision), pas celles de la resynchronisation. Dans `backend/django_core/apps/ventes/domain/creation_calepinage.py` (`CLE` repris portée par `decision['repris']` et `designe['repris']`, donc disponible) ces gabarits disent encore « désigné » / « désignation » pour un onduleur repris :
  - `MSG_RESYNC_SUIT` (l. 624), `MSG_RESYNC_CHANGE` (l. 625) ;
  - `MSG_RESYNC_NON_CHIFFRE_REPRISE` / `_REGLE` (l. 638, 640), `MSG_RESYNC_NON_APPLIQUE` (l. 642) ;
  - `MSG_RESYNC_CHANGE_A_LA_MAIN` (l. 649), `MSG_RESYNC_AVANT_LA_REGLE` (l. 654) et `MSG_RESYNC_ENVOYE_SANS_APERCU` (l. 664), alimentées par `_quoi_est_designe` (l. 703, « un onduleur »).
  - Emplois : `_reprendre_le_catalogue` (l. 804, 817, 823), `_poser_le_designe` (l. 964, 970), `appliquer_designations_a_la_resynchro` (l. 915, 917, 940).
- Correction : choisir le gabarit selon `decision.get('repris')` (même motif que `repli_onduleur_designe(..., repris=...)`), ou passer le mot.
- Test existant : `apps/calepinage/tests/test_acal_regle_de_copie.py` (les tests C1 et C3 y sont, l. 559-646) ; jumeaux ventes : `apps/ventes/tests/test_adev29_resync_onduleur_regle_composeur.py`, `apps/calepinage/tests/test_acal_resync_annonce.py` (grep « plus désigné » : ces deux modules portent le littéral).
- Jumeaux : `calepinage/services/devis_apercu.py::MESSAGE_ECART` (l. 41) est juste (onduleur vraiment désigné) ; `ventes/domain/resynchronisation.py` l. 573 (commentaire seulement).
- C1 (« n'est plus désigné » faux quand le repris est écarté) : DÉJÀ CORRIGÉ, 9488e21fc : `MSG_RESYNC_REPRIS_ECARTE` / `_REGLE`, `_raison_du_repris_ecarte` (l. 777), branchés l. 818 et l. 824, test `test_acal_regle_de_copie.py` l. 604-646.
- C2 (« copie d'une copie ») : DÉJÀ CORRIGÉ, 6940aaa1a : `calepinage/services/variantes.py::_resultat_de_la_copie` (l. 436-442) repose `CLE_ONDULEUR_REPRIS` quand `onduleur_repris_valide` est vrai, recopie sans marqueur sinon ; test dans `test_acal_regle_de_copie.py`.
- Visible client : non (avertissements vendeur de la resynchronisation). Aucun chiffre.

### (4) Épingles `family` / `tilt` / `azimuth` / `margin` gardées sur toit plat après `clearEditorState` — RÉEL
- `apps/web/src/scripts/roofPro11/orientationDocument.ts::repartirSansSensChoisi` (l. 67) remet `ctx.sel` aux valeurs par défaut (`family:'south'`, `tilt:'reco'`, `azimuth:'south'`, `margin:'keep'`) mais ne retire de `pinned` que `'orient'`. Les épingles `family`, `tilt`, `azimuth`, `margin` restent : `optimizer.ts` l. 764-770 lit `ctx.pinned.has(...)` avec `ctx.sel` : un pan neuf plat est donc verrouillé sur « sud » / marge « garder » au lieu de l'optimum. `clearEditorState` (`roof-tool-pro11.ts` l. 2444) n'a pas d'autre remise à zéro de `pinned` (`optimizer.ts` l. 1065 le fait pour un autre geste ; le commentaire l. 3926 interdit un `pinned.clear()` ailleurs : un `clear()` global n'est PAS la correction, seulement les quatre épingles du plat dans `repartirSansSensChoisi`).
- Correction : `for (const a of ['family','tilt','azimuth','margin']) ctx.pinned.delete(a)` dans `repartirSansSensChoisi` ; vérifier que `pinned` n'est pas relu au démarrage depuis le document (`prefill.ts` l. 610-615 : `epingles`, lecture seule du pan en cours).
- Test existant : `apps/web/src/scripts/roofPro11/prefill.test.ts` (« O3 — un pan NEUF… », l. 807, avec `ctx.pinned = new Set()` l. 759) : ajouter les quatre épingles posées avant l'appel puis `expect(ctx.pinned.size).toBe(0)`.
- Jumeaux : `memoriserSensDuPan` / `reposerSensDuPan` (même module) : ne touchent que `orient`/`layout`. `roof-tool-pro11.ts` l. 2471 (seul appelant).
- Visible client : changement de pavage d'un pan neuf (nombre de panneaux possible), donc un chiffre de l'étude peut changer pour un pan plat ajouté après un autre pan épinglé ; le dire en tête du rapport de la lane. Pas de texte.

## Verdicts, constat par constat

| Critique | Constat | Verdict | Preuve |
|---|---|---|---|
| a | B1 faux curseur sans `dataset` | DÉJÀ CORRIGÉ | `zones.test.ts` l. 927 et 947 : `dataset: {}`, `ownerDocument` |
| a | B2 exemple du contrat `desequilibre_phases` | DÉJÀ CORRIGÉ | `calepinage_raccordement.json` l. 62, 157, 248 : « entre phases » ; `parametres_cles.py` l. 199 : même libellé |
| a | C1 test de câblage `onTilt` affaibli | DÉJÀ CORRIGÉ | `zones.test.ts` l. 944-950 exécute `gesteCurseurPente` ; `roof-tool-pro11.ts` l. 3719-3720 : `onTilt = gesteCurseurPente(...)` (le test lit le vrai gestionnaire) |
| a | C2 phrase fausse à deux options | DÉJÀ CORRIGÉ | 54c46c648 ; `devis_apercu.py::_ecarts_repris` (une phrase par option, option nommée, `MESSAGE_REPRIS_SANS_ONDULEUR`) ; test `test_acal_regle_de_copie.py` l. 485 |
| b | D1 retypage pose la table partout | DÉJÀ CORRIGÉ | critique d « fermé » + R1 (dc498600d) ; `edgesUi.ts` l. 245 |
| b | A1 `RETRAIT_COUPURES_LE` = 06/12 00:00 | RÉEL, conditionnel | `ventes/domain/regles_calcul.py` l. 274, 297-306 : inchangé, aucun commit ne l'a touché depuis 30c43b127 ; dépend de la date de déploiement (non vérifiable ici) |
| b | C1 sens du pan actif au rechargement | DÉJÀ CORRIGÉ | critique d « C1 : ok » ; `orientationDocument.ts::reposerSensDuPanRelu` ; `hydratation.ts::appliquerHydratationAuCtx` |
| c | B-1 test pompage `11:15` | DÉJÀ CORRIGÉ | 4c0fe2930 ; critique f « ok » (heure dérivée du fuseau métier) |
| c | A-1 `DevisSansEcart` muet | DÉJÀ CORRIGÉ (reste nom : voir reste 2) | 8966e63fc ; `EtapeResultats.jsx` l. 297-309 |
| c | A-2 D-ACAL-187 annotée | DÉJÀ CORRIGÉ | `docs/audits/decisions.yml` l. 6793 (« Précisée … par D-ACAL-202 ») |
| c | A-3 plan | DÉJÀ CORRIGÉ | 3cfd0e11b (notes datées) ; critique f « ok » ; plan non relu ici |
| c | A-4 e2e `Écart avec PVGIS` | DÉJÀ CORRIGÉ | `frontend/e2e/calepinage-maquettes.libelles.json` : entrée sous `Resultats/acceptes_absents` |
| c | B-2 contrat fixation rangée mixte | DÉJÀ CORRIGÉ | f7212964d + e3ecb187f (`test_calx359_bom_fixation.py` rejoue l'exemple) |
| c | B-3 `volumes.warnings` dans le PDF client | DÉJÀ CORRIGÉ (texte lisible) | 4c0fe2930 ; `rapport/pompage.py::_avertissement_lisible` (omet clé technique, formule) ; le commentaire l. 193 reconnaît que l'écran ne les montre pas et décide de les imprimer. La traduction anglaise reste le reste 1 |
| d | R1 pan sous table sans type | DÉJÀ CORRIGÉ | dc498600d ; `edges.ts::panSousTable(edges, fermeSousTable)`, `retraitsSociete.ts` l. 61, sérialisé `prefill.ts` l. 937, 1239, 1442 |
| d | (a, a2) table non servie ou changée | DÉJÀ CORRIGÉ | ab380c6e4 ; plus de `tableSociete` dans `edges.ts` (grep vide) |
| d | (b) type re-déduit après fermeture | DÉJÀ CORRIGÉ | b01b9393c : aucune re-dérivation à l'enregistrement |
| d | (c) marge héritée | DÉJÀ CORRIGÉ | 2cea6910a ; `orientationDocument.ts` l. 70-71 `delete ctx.pitchedLocks.margin` |
| d | épingles du toit plat (fin de (c)) | RÉEL | reste 4 |
| e | C1 repris écarté dit « plus désigné » | DÉJÀ CORRIGÉ | 9488e21fc (voir reste 3) |
| e | C2 copie d'une copie | DÉJÀ CORRIGÉ | 6940aaa1a (voir reste 3) |
| e | C3 vocabulaire « désigné » | RÉEL (partiel) | 1d2d1650b a traité la génération seulement ; reste 3 |
| f | B-1 test du contrat fixation rouge | DÉJÀ CORRIGÉ | e3ecb187f |
| f | B-2 `_RESERVES` anglais | RÉEL | reste 1 |

Comptes (25 lignes du tableau) : DÉJÀ CORRIGÉ 21 ; RÉEL 4 (b-A1 conditionnel ; d-plat = reste 4 ; e-C3 = reste 3 ; f-B-2 = reste 1) ; FAUX 0. Le reste 2 est un résidu de c-A-1 (corps corrigé, nom du devis non servi), compté DÉJÀ CORRIGÉ à la ligne c-A-1 mais RÉEL comme reste : 5 points à traiter au total hors b-A1.

## Note sur l'item b-A1 (RÉEL, pas un correctif de code)
`RETRAIT_COUPURES_LE` dit « 06/12/2026 00:00, Casablanca ». Un devis envoyé avant l'ancienne coupure et signé après le déploiement du lot 21 voit le rendu neuf (c'est le texte du docstring l. 297-303 : « signé à partir du retrait, il garde le rendu neuf qu'il a signé »). Le défaut de la critique b tient au cas « signé après la date mais avant que lot 21 soit en production » : le rendu qu'il a vu à la signature était l'ancien. Seul un choix de date de déploiement (ou le déploiement ensemble des lots 20 et 21) le règle ; la règle 7 du brief lot 22 interdit une date nouvelle. À trancher par l'orchestrateur, sans lane de code.

## Lanes de correction proposées (file-disjointes, ≤ 5 corrections chacune)

| Lane | Constats | Fichiers | Modèle |
|---|---|---|---|
| `lot22/pompage-pdf-en` | reste 1 (traduire les ~12 réserves restantes, ou les cas qui s'impriment en français) | `apps/calepinage/services/rapport/pompage.py`, test `tests/test_calx297_rapport_etude.py` (`PompageTest`) ; ne touche pas `volumes.py` ni `views/pompage.py` | sonnet (texte client, tests de langue existants) |
| `lot22/resync-repris-vocabulaire` | reste 3 (C3) | `apps/ventes/domain/creation_calepinage.py`, tests `apps/calepinage/tests/test_acal_regle_de_copie.py` (+ `apps/ventes/tests/test_adev29_resync_onduleur_regle_composeur.py` si un littéral y est figé) | opus (dix gabarits de resynchronisation, risque de casser des littéraux lus par d'autres tests) |
| `lot22/devis-lie-nom` | reste 2 | `apps/calepinage/services/ecart_devis.py` (ou `electrique.py`), `contract_samples/calepinage_resultat.json`, `frontend/src/features/calepinage/atelier/coque/etapes/EtapeResultats.jsx` et son `.test.jsx`, tests `test_acal_ecart_devis.py` | sonnet |
| `lot22/pan-neuf-epingles` | reste 4 | `apps/web/src/scripts/roofPro11/orientationDocument.ts`, test `prefill.test.ts` | sonnet (une ligne, mais change le pavage ; rapport à ouvrir sur « chiffre client : peut changer, pan plat neuf ») |

Aucune lane de code pour b-A1 (décision de déploiement).

## Ce que je n'ai PAS vérifié
- Aucun test joué (ni pytest/Django, ni vitest) : tous les verdicts sont des lectures de code et de `git show --stat`. Les commits correctifs (dc498600d, ab380c6e4, b01b9393c, 2cea6910a, 9488e21fc, 6940aaa1a, 1d2d1650b, 4c0fe2930, 8966e63fc, e3ecb187f) sont jugés sur leur effet lu dans le code, pas sur la sortie de leurs tests.
- A-3 (plan `PLAN_AUDIT_CALEPINAGE.md`) : je m'appuie sur la critique f et le sujet du commit 3cfd0e11b, sans relire le plan.
- Que `PanneauEconomie.jsx` n'a pas besoin du même nom de devis, et que le contrat `calepinage_resultat.json` n'est pas relu par un autre lecteur front (reste 2).
- Le détail des textes `motif` de `core/pompage/production_mensuelle` (reste 1) : seul leur point d'entrée est lu.
- La date réelle de déploiement des lots 20 et 21 (b-A1).
