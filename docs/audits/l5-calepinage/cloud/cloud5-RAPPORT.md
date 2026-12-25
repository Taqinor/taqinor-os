PRÊT À JUGER 883d0c27ef

Branche `lot69/cloud5b-suite`, `origin/main` (f0d34ca399) fusionné. Réserve principale : la branche est posée
sur `origin/lot69/integration-85` et porte donc le travail d'AUTRES sessions qui n'est pas dans `main`
(187 commits hors fusions devant `main`, dont 46 de cette session ; 655 fichiers). Voir « Paquets ».

## Fait ce tour
| Fait | SHA |
|---|---|
| Fusion de `origin/main`, 15 conflits (main fait foi hors terrain, deux apports sur le terrain) | 5a258f922b |
| Rendu : `VERSION_RENDU` = 9 (la branche porte `services/rapport/production.py`, ACAL2150, autre session), table refigée | a2a0b627f1 |
| `apps/web` : les deux apports réunis dans `optimizer.ts`, `types.ts`, `roof-tool-pro11.ts` | 2811421d12 |
| CODEMAP : empreinte de structure régénérée | a8d49089ff |
| Deux appels d'API de cette branche rendus lisibles par la garde des paramètres de requête ; instantané du contrat d'API régénéré pour `calepinages.update` seul | 883d0c27ef |

Tours précédents (détail : `docs/audits/l5-calepinage/CLOUD5B-SUITE.md`) : lecture seule de « Recommencer depuis
le tracé client » e1f06cf664 ; relecture du serveur après un délai dépassé (sections 4e7fc60fba, pertes
ca3ac1f72c 2db3ede299 c5186c823a, pose réelle 131f485980 7c425efc6f, fiche 02c64cabf5 8dc725a98f, simulation
80677d436f, jeton d'un collègue 5dbaa73005, message flottant bcbf41eb6b, « non confirmé » 07e8467245, horizon
d818993442, variante et devis 3c0e61cfd5, dérogation ecf8ed88b1, affectation des chaînes 2b7dff63b9) ; saut de page
3ccd69da5d ; téléphone b430c58da1 89f8230f98 49db53e450 ; paysage dce44dc848 ; test instable ebdb0b52eb ; tests en
retard 930854586f.

## Contrôle complet (une fois, sur a8d49089ff ; 883d0c27ef n'ajoute que 3 lignes, revérifiées à part)
- Vitest calepinage + page de l'atelier + API + harnais : 149 fichiers, 5 171 tests, 0 rouge.
- `node --test "src/**/*.test.mjs"` : 4 765 réussis, 0 échec. Après 883d0c27ef : `src/api/*.test.mjs` 179 / 0.
- `apps/web` : `npm run check` 0 ; vitest `roofPro11` 2 704 / 0.
- eslint (calepinage, pages ventes, API, harnais, e2e) : 0. `garde_rendu.py` : 0. `codemap_fingerprint.py --check` : 0.
  `check_forme_code.py --base origin/main` : 0. `check_test_placement.py --base origin/main` : 0.
- `ci_guards.py` (`backend-lint-fast` + `stage-names`), comparé PAR NOMS à `origin/main` : 11 rouges sur la branche,
  1 sur `main` (QAH11). Propres à la branche : 10, dont 1 venait de cette session (paramètres de requête, corrigée
  par 883d0c27ef, garde relancée seule : OK). Les 9 qui restent viennent du travail d'autres sessions porté par
  l'assemblage :
  - ancres des tâches v3 : ACAL921 cite `ventes/offres_tailles.py::_layout_de_la_taille`, introuvable ;
  - filtre de chemins `ci.yml` (+ son test) : `calepinage/data/explications.json` lu par `lectureUnique.test.jsx`
    (5d5fa38096) sans déclencher le job frontend ;
  - arrondis monétaires : `ventes/domain/plan_taille.py:102-103`, `quantize` sans `rounding=` ;
  - registre des passe-outre (+ son test) : écritures de `plan_taille.py` et `conception/moteur.py` ;
  - déterminisme des tests (+ son test) : `waitForTimeout` dans `e2e/acceptation/acal16.spec.js`, `acal20.spec.js` ;
  - test de la garde des clés du document `roof_layout_v2` (cause non lue).
- NON lancés : tests Django (dont `test_acal_empreinte_livrable.py`, dont la version attendue est passée à 9),
  suite frontend entière, e2e, CI. Rien vu dans un navigateur ce tour.

## Paquets
Essai fait : rejouer les 42 commits de cette session sur `origin/main` seul échoue (23 conflits en chaîne) ; ils
s'appuient sur l'assemblage. Découpage proposé, par fichiers, chacun testable seul :
1. **Coque et téléphone** (sans dépendance au reste) : `atelier/Rail.jsx`, `atelier/coque/usePlanALEntreeDEtape.js`,
   `cadrageZoneLibre.js`, `CoqueAtelier.jsx` (prop `hydratee`), `styles/calepinage/56-coque-responsive.css`,
   `atelier/NoteCalepinageAuto.jsx` + une ligne de `ToitureDesign.jsx`, `test/toitureDesignHarness.jsx`, et leurs
   tests. Commits : e1f06cf664 3ccd69da5d b430c58da1 89f8230f98 49db53e450 dce44dc848 ebdb0b52eb 930854586f.
2. **Relecture après délai, hors Électrique** : `delaiReseau.js`, `useDocumentCalepinage.js`, `HorizonPanel.jsx`,
   `PanneauAllees.jsx`, `PhotoSiteCalage.jsx`, `SaisiePente.jsx`, `releve/ReleveVisite.jsx`, `atelier/PanneauPertes.jsx`,
   `PanneauReleve.jsx`, `PoseReelle.jsx`, `ecritureConception.js`, `ecrituresAtelier.js`, `FicheCalepinage.jsx`,
   `production/PanneauProduction.jsx`, `api/calepinage/*.js`, `api/calepinageApi.js` + instantané, `ToitureDesign.jsx`.
   Commits : 4e7fc60fba ca3ac1f72c 131f485980 02c64cabf5 7c425efc6f 80677d436f 8dc725a98f 5dbaa73005 2db3ede299
   c5186c823a bcbf41eb6b 07e8467245 d818993442 21f046d8b7 91781eb5c2 3c0e61cfd5 883d0c27ef.
3. **Relecture après délai, Électrique** (dépend du paquet 2 pour `delaiReseau.js`) : `electrique/VerdictElectrique.jsx`,
   `ecritureElectrique.js`, `plan/AffectationChaines.jsx` et leurs tests. Commits : ecf8ed88b1 2b7dff63b9.
Hors paquets, pas de cette session : tout le reste de l'assemblage (dont ACAL2150 et le rendu n° 9, `ventes/domain/
plan_taille.py`, les parcours `e2e/acceptation`).

## À arbitrer
1. 2b7dff63b9 relit une affectation manuelle des chaînes, contre le choix du travail retenu (aucune relecture).
2. 930854586f admet « Régler : … » et « Versions de la pose » comme gestes de lecture sur un dossier archivé.
3. À la fusion, `main` a été gardé pour `BandeauProvenanceProduction.test.jsx` et `affichageErp.kwcSimulation.test.ts` :
   les cas « pose modifiée non enregistrée » de la branche sont écartés alors que leur code est de nouveau branché.

## Restes
- Paysage 667×375 sous l'objectif (Panneaux Guidé 30 %, brouillon proposé 2 %, Électrique 43 %).
- ACAL2146 et ACAL2177 : codées, à voir à l'écran. « version 2 » en dur (`ToitureDesign.jsx`, `devis_retenu.py`).
- Message flottant de délai encore présent sur l'écriture d'une variante et la mise à jour du devis.
- Écrans sans relecture après délai : réglages, bibliothèque, variantes comparées, documents, imports, pompage.
