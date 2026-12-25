PAS PRÊT : deux gardes de diff restent rouges et ne peuvent être levées que par une tâche cochée (voir « Réserves » 1 et 2) — tête du code d28c1c5c0

# cloud10 — heures affichées + erreurs d'écran (branche `lot69/cloud10-heures-erreurs`)

Branche à jour de `origin/main` f0d34ca39 (lots 82 et 83 fusionnés, 4 conflits résolus). Aucune PR, aucune
fusion, aucun déploiement, rien de coché. Session cloud : aucun navigateur réel, aucun PDF rendu, aucune base.

## Tâches faites

### Mission 1 — heures affichées et imprimées
| Fait | Où | SHA |
|---|---|---|
| Tableau de recensement + 3 questions au fondateur | `docs/audits/l5-calepinage/heures-affichees.md` | (commit du tableau) |
| Formateur front : `dateMaroc` ajouté à `heureMaroc` / `dateHeureMaroc` (source `lib/dateLocale.js::fuseauMaroc`) | `frontend/src/lib/format.js` | 1er commit de la branche |
| Formateur serveur : `formater_local`, `date_locale`, `heure_locale`, `date_heure_locale`, `date_locale_iso` | `backend/django_core/core/dates.py` | 9fbd08ead, puis « trois fichiers murs » |
| Serveur calepinage : 16 endroits passés au formateur ; version de rendu 13 | `apps/calepinage/services/**` | 57f36e45a |
| Serveur devis (hors moteur du PDF client, non touché) : 6 endroits | `apps/ventes/**` | 9f55bbe9c, fcdb786e4, 3f0ba5c37, 61be3a695 |
| Front devis : 15 fichiers + garde de source | `pages/ventes/**`, `features/ventes/**` | ece289d00, f5f2eacaf |
| Front calepinage : 10 endroits + garde de source | `features/calepinage/**` | 80dacb06e, 3ddb476b3, 6d6779983 |
| Après fusion de main : l'heure « dernier calcul réussi » du générateur (arrivée avec main) | `pages/ventes/generator/ApercuSimulation.jsx` | dernier commit de code |

### Mission 2 — une lecture en échec ne vide plus l'écran (contenu gardé, « pas à jour », « Réessayer »)
Deux motifs seulement : `features/calepinage/commun/AvisLectureEnEchec.jsx` (neuf) et `components/StateBlock` (existant).
| Lane | Fichiers corrigés | SHA |
|---|---|---|
| E1 atelier | EtapeResultats, PanneauPertes, PanneauReleve, PanneauBatterie, PanneauVersions | 264a6bf8c, 94d3f4a0d, 074dd56b7, a02089be3, 5858120ed |
| E2 sous-dossiers | EcartsDevis, FichesIncompletes, usePhotosReleve, ReglagesGabarits, ReglagesFixation, ReglagesSimulation, ReglagesAllees, PompagePanel | 49da41124, 13e50c275, 60f2f8f7a, 5ea30718b, 4a1767edd, 471c34ef8, e778b61c9 |
| E3 racine | PhotoSiteCalage, AtelierPanneaux, DossiersReglementaires, ComparaisonProjets, DemarrageRapidePage, CalepinageList | c82b8a881, 2fda45362, 9f308a600, f11204259, dee248894, 23a9df583 |
| E4a atelier | ProductionMesuree, Fixation, DiffVersions, PanneauActivite, Approbation | 4b9bf1986, 23364af2d, 521f48af9, 522fa02e1, 2f1f3131b |
| E4b atelier | PoseReelle, RepriseVisite, OngletCoupeRangees, SemaineBatterie, PanneauMasseLestage, PanneauDetectionToit, PanneauProjet, BandeauConceptionRapide, BandeauReleveToit | b023034f9, 3c8333e11, 63e66c57c, bc81aea7c, 2d71ac3d0, 33728d73f, 8f5cd1703, 329d92ebd, 2aac685d3 |
| E6 racine | PanneauAllees, useDocumentCalepinage (drapeau `perime`), ModeTerrain, ComparerModules, Bibliotheque, useUtilisateursAssignables + FicheCalepinage, SaisiePente | 63f1b273f (+4d5c1de28), c2d6cc18b, 52236a0c8, 0a144ad5b, 6827d5ccc, 0bfccd331, d8701149f |
| E7 production | PanneauProduction, TapisHoraire, CarteFluxEnergie, GraphiqueMensuel, HistogrammeEcretage, PanneauEconomie, ReglagesFacteurCO2 | 997152678, e71b1f40f, 1e15089e4, aa818f241, 4c3a13f17, 012f68be0, 5e6a06ef3 |
| E8 documents | PanneauDocuments (4 points), cartesGuide, ApercuDocument, AffectationChaines, relevé téléphone, PanneauReleve (cote, azimut, photos), CoqueAtelier | 17850b58e, 317728ef3, 0e53dd7ab, eb8e7ef4b, a353023c7, e02c901ec, 9150f7daa (+1074d3c70, 31db9c689), 0c5f8068d |
| E9 consommateurs de `perime` | ActionsSurfacePose, HorizonPanel, CourseSoleil, PhotoSiteCalage | 1f978f41a0, b74200011f, e541fa3cfd, baafa6900a |
| E10 restes | FicheCalepinage (libellés), Bibliotheque (lecture seule), ReleveVisite, EtapeToit | 8b126136ff, 8461fc55ba, fbb2c793e8, a0eb07378d |

Les SHA sont ceux des commits des lanes, joignables depuis la tête de la branche (fusions sans réécriture).

## Contrôles lancés (un seul passage sur la branche assemblée, après la fusion de main)
| Contrôle | Résultat |
|---|---|
| `check_stages.py` | vert |
| `check_money_monodevise.py --check` | vert |
| `codemap_fingerprint.py --check` | vert après re-tamponnage (aucun modèle ni route changé) |
| `flake8 --max-line-length=120` sur les fichiers Python du diff | vert |
| `lint-imports` | vert (22 contrats tenus) |
| `apps/calepinage/tests/garde_rendu.py` | `VERSION_RENDU 13 : c364d6b1…` (refigée après la fusion de main, qui porte la 8) |
| `manage.py test` des 3 modules `test_lot69_*` (sans base) | 21/21, aussi joués sous `TZ=UTC`, `Africa/Casablanca`, `Europe/Paris` avant la fusion |
| eslint sur les fichiers front du diff | vert |
| `node --test "src/**/*.test.mjs"` (TZ=UTC) | 4767 verts, 1 rouge : la garde des heures a attrapé `ApercuSimulation.jsx:27` arrivé avec main — corrigé, garde rejouée verte |
| vitest `features/calepinage` + `pages/ventes` + `features/ventes` + `lib` (TZ=UTC) | 351 fichiers : 6598 verts, 2 rouges = `ToitureDesign.golden` (l'étape Toit affiche le nouvel avis de lecture en échec dans le montage du golden) — goldens refigés, test rejoué 3/3 |
| `check_forme_code.py --base origin/main` | ROUGE : 2 constats, voir réserve 1 |
| `check_test_placement.py --base origin/main` | ROUGE : 37 fichiers, voir réserve 2 |

Non relancé après les trois derniers commits (un import + une ligne, deux goldens, un tampon) : la suite
vitest entière. Non joués du tout : les tests Django avec base (pas de pgvector ici), les e2e Playwright,
un build, un vrai navigateur, un vrai appareil, un PDF réellement rendu.

## Réserves
1. **Fichiers murs (garde C20)** : `EtapeResultats.test.jsx` (+24 lignes) et `EtapeToit.test.jsx` (+21) dépassent
   le budget 0. Les déplacer dans un fichier neuf tombe sous la réserve 2. Il faut une tâche cochée qui cite ces
   deux chemins, ou déplacer ces tests à l'assemblage.
2. **Placement des tests** : 37 fichiers de test neufs (`*.lecture.test.jsx`, `heures_*.test.*`,
   `test_lot69_*.py`, …) sans « Nouveau fichier car : » sur une tâche cochée. Une session cloud ne coche rien :
   à citer à l'assemblage (liste : `python scripts/check_test_placement.py --base origin/main`).
3. **Fusion de main** : `VERSION_RENDU` reste 13 (main : 8) ; son empreinte a été recalculée, pas la 8.
4. **Trois questions au fondateur** en tête de `heures-affichees.md` : (Q1) 17:51 / 18:51 — la base de fuseaux
   à jour donne raison à l'écran, vérification sur appareil réel non faite ici ; (Q2) `fuseauMaroc` code la
   date du 20/09/2026 en dur, contre la lettre de D-ACAL-120 ; (Q3) date du devis et « valable jusqu'au » du
   PDF client, et référence `CAL-AAMM`, laissées au jour UTC parce qu'elles changeraient un document envoyé.
5. **Ce lot change des heures affichées et quelques dates imprimées** (poste hors Maroc ; instants d'avant le
   20/09/2026 entre 23:00 et 00:00 UTC). Un message d'une autre session demandait de n'en changer aucune :
   non appliqué, en attente de la décision de Reda.
6. Non corrigé : ≈ 30 `timezone.now().date()` / `.date()` du serveur devis (sans effet depuis le 20/09/2026) ;
   `components/ChatterTimeline.jsx`, `lib/hijriDate.js`, `components/CustomFieldsInput` (hors périmètre) ;
   `PlanImporteCalage.jsx` ~244 (« Conception illisible » sans « Réessayer ») ; `useAtelierBoot`,
   `EtapePanneaux`, `Rail` non classés ; fichiers de l'étape Électrique et `ToitureDesign.jsx` non touchés.
7. L'inventaire a été fait par des lanes, pas par un script rejouable : les deux gardes de source
   (`heures_formateur_unique.test.mjs`) en tiennent lieu pour les heures ; rien d'équivalent pour les erreurs.
8. Les commits de quelques lanes portent le trailer « Claude Sonnet 5.6 », les autres « Claude Fable 5.2 ».

## Découpage proposé en 2 paquets
- **Paquet A — heures** : `frontend/src/lib/{format,dateLocale}*`, `core/dates.py` + `core/tests/test_lot69_*`,
  `apps/calepinage/**`, `apps/ventes/**`, `frontend/src/pages/ventes/**`, `frontend/src/features/ventes/**`,
  les lignes `dateMaroc` et les deux gardes de `features/calepinage`, `docs/audits/l5-calepinage/heures-affichees.md`,
  `docs/currency-audit.md`. Porte la version de rendu 13.
- **Paquet B — erreurs d'écran** : tout le reste de `frontend/src/features/calepinage/**` (dont
  `commun/AvisLectureEnEchec.jsx` et les goldens de l'atelier).
- Les deux paquets touchent les mêmes fichiers en huit endroits (PanneauSeries, EtapeResultats,
  DossiersReglementaires, PanneauProduction, PanneauEconomie, BandeauProvenanceProduction, HorizonPanel,
  ReleveVisite), à des lignes différentes : indépendants à la fusion, pas au cherry-pick fichier par fichier.
