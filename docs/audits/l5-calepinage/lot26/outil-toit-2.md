# Lot 26, second paquet — zone outil-toit (calepinage L5)

Session cloud, 15/12/2026. Branche `cloud/lot26-outil-toit-2`, partie de `origin/dev-lot26` (aa6f93c3ed). Aucune PR, aucune fusion, aucune coche, aucun golden, `contract_samples` ni liste d'exceptions modifié. Rien n'a été vu à l'écran : cette session n'a ni navigateur piloté ni pile ERP.

Fichiers de produit modifiés : `apps/web/src/scripts/roofPro11/scene3d.ts` (ACAL2069) et `frontend/src/pages/ventes/ToitureDesign.jsx` (ACAL1816). Tout le reste est du test.

Passage sur la tête 37ae1f6e46 : outil de toit 64 fichiers, 2 223 tests verts ; ERP (`ToitureDesign*`, `production/`) 24 fichiers, 497 tests verts ; eslint propre sur les fichiers ERP changés ; `test_agr125_parite_devis` 22 verts sur une base PostgreSQL locale. Aucun fichier de test ne dépasse 2 000 lignes (`scene3d.test.ts` : 1 948).

## (1) ACAL2072 — test de la réserve

Fait : f75e1fde7b, `alignementRangees.test.ts`. Rangée déjà centrée, obstacle entre ses deux blocs, Centre ⇒ « Rangées déjà alignées (Centre) : rien n'a bougé. », positions inchangées, rien à annuler. Mutant `if (ideale)` (comparaison à 5 mm retirée) : rouge, rejoué par le relecteur. Remarque du relecteur : la valeur du seuil elle-même n'est pas gardée (5 cm ou 0 restent verts).

## (2) Risque D2 — la jupe projette-t-elle jusqu'au bord ? Oui : corrigé

Mesure : la jupe d'un pan en pente et celle de la zone nue sont des faces verticales sous le bord de la dalle ; leur sommet touche ce bord (écart mesuré 4,5e-10 m, contre 0,12 m pour le volume d'ombre des murs). Même mécanisme que la bande sombre des murs.

- c958b8ea36 : la jupe visible ne projette plus ; un porteur invisible « ombre-jupe », descendu de 0,10 m, projette à sa place. Une seule fonction (`porterOmbreSousDalle`) porte la règle pour les murs et pour la jupe. Test rouge avant : `expected 4.47e-10 to be >= 0.099999`.
- Premier relecteur : DÉFAUT bloquant. Le porteur n'avait qu'une face : en 3D, l'ombre des pignons au sol dépendait du sens du tracé (contour horaire, soleil au sud : de 445 points ombrés à 0).
- 37ae1f6e46 : le porteur projette par ses deux faces. Nouveau test qui MESURE l'ombre au sol par lancer de rayons, pan actif et zone nue, dans les deux sens de tracé, contre l'ancienne jupe. Rouge sur c958b8ea36 (`358 points sur 358 … perdu 180°`), vert après. Mutants : porteur remis à une face ⇒ rouge ; jupe visible qui projette ⇒ rouge.
- Second relecteur, sur les deux commits : CORRECT AVEC RÉSERVES, aucun défaut bloquant. Par son propre test (15 positions du soleil), l'ombre au sol est la même dans les deux sens de tracé, et égale point pour point à celle de la base dont les jupes seraient descendues de 0,10 m. L'écart de 0,10 m sous le bord tient pour le pan actif, un pan non actif, la zone nue et un pan relevé à une faîtière commune. Géométrie visible et ombre des murs identiques à la base ; rien n'est créé pour un pan plat ; tout est libéré à la reconstruction. Réserve : une bande sombre en vue Plan reste possible en théorie à soleil bas sur les machines peu puissantes (filtrage de la carte d'ombre) ; vérifié par le calcul seulement, pas en pixels.

Défaut ancien, non corrigé (hors tâche) : l'export .glb pour l'architecte (`groupeVersGlb`) ne retire pas les volumes d'ombre invisibles. « ombre-murs » y sortait déjà avant ce lot ; « ombre-jupe » s'y ajoute. Correction proposée : une règle d'exclusion des nœuds `ombre-*` dans `groupeVersGlb`, avec son test.

## (3) ACAL1816 — corrigée

2a4fbaa5a1. Cause : `ToitureDesign.jsx::rebaserScene` remettait la référence de l'en-tête mais pas celle du gestionnaire de brouillon ; le sondage de repli (4 s) voyait la scène « changée » et écrivait un brouillon. Correctif : la même remise à zéro que l'enregistrement complet (`effacerEtAmorcer`, même fonction) et la clé du brouillon qui suit l'empreinte rendue par le serveur.

- Test (`ToitureDesign.cibleServie.test.jsx`) : 10 s sans geste ⇒ aucune clé de brouillon, aucun envoi. Rouge avant : `expected [ …(2) ] to deeply equal []`. Second cas : un vrai geste après l'enregistrement écrit bien un brouillon sous la nouvelle clé.
- Relecteur : CORRECT AVEC RÉSERVES. Une scène déjà modifiée garde son brouillon et reste « Modifications non enregistrées ». `effacerEtAmorcer` est utile (il efface un brouillon déjà présent, en local et sur le serveur), mais aucun test du commit ne le garde.
- Réserve R-B1, DÉJÀ PRÉSENTE avant ce lot, non corrigée : sur une scène modifiée, les brouillons écrits après l'enregistrement d'une section restent sous l'ancienne clé ; au rechargement ils sont purgés et la copie du serveur refusée. Après une fermeture brutale, ces modifications ne sont pas proposées à la reprise. À traiter comme une tâche à part.
- Réserve R-B2, mineure : bandeau « Reprendre » affiché, puis section enregistrée sur une scène propre ⇒ le brouillon est effacé mais le bandeau reste.
- Non joué : un vrai rechargement.

## (4) Seize tests écrits, aucun code produit

Verdict du relecteur neuf (mutants rejoués par lui pour 15 tâches sur 16) : aucune clause n'est montrée non tenue par le produit.

| Tâche | Test | Commit | Verdict du relecteur |
|---|---|---|---|
| ACAL546 | `matrix.test.ts` (tri, filtre, clic de ligne) puis `tests/userJourneyPro11.suite.test.ts` (vrai clic sur l'en-tête, vrai changement du select) | 955e09ab70, 0b870d2ee6 | Clic de ligne prouvé ; tri et filtre jugés faibles, puis renforcés (écouteurs vidés ⇒ rouges). Le renfort n'a pas été relu. |
| ACAL551 | `layoutEditor.test.ts` | 9a582b6695 | PROUVÉ |
| ACAL700 | `BandeauProvenanceProduction.acal.test.jsx` | 569d9f05fa | PROUVÉ |
| ACAL710 | même fichier, MÊME commit qu'ACAL700 (écart à « un commit par tâche ») | 569d9f05fa | PROUVÉ |
| ACAL726 | `cablageHooks2.test.ts` (vraie interface) | 17dd17ad6a | PROUVÉ. `renderCarteAccesHd` reste sans test. |
| ACAL737 | `HistogrammeEcretage.test.jsx` | d734e3184a | PROUVÉ |
| ACAL820 | `test_agr125_parite_devis.py` | ad03bf6b4b | PROUVÉ à la lecture ; mutant rouge par exception chez la lane. |
| ACAL847 | `EcartMesures.test.jsx` | 4694e97468 | PROUVÉ |
| ACAL851 | `tests/estimatorRuntimePro10Pro11.defauts.test.ts` | 60056bcc45 | PROUVÉ |
| ACAL1405 | `tests/userJourneyPro11.suite.test.ts` | 4565edb22d | PROUVÉ |
| ACAL1407 | même fichier | de6bc611b6, 8ff8e2517a | Jugé faible, puis renforcé : le kWh de la bande « Année 1 » baisse du facteur que dit la note. Mutant sur `facteurDerateAnnuel` : rouge. Renfort non relu. Non couverts : accès solaire du pan, estimation d'Avancé. |
| ACAL1422 | même fichier | 849968c33d | PROUVÉ |
| ACAL1501 | même fichier | ed3e5dd393 | PROUVÉ, avec réserve : chemin de l'atelier ERP non joué. |
| ACAL1503 | même fichier | 628ba21925 | PROUVÉ pour « fermé, même phrase, document » ; « aucune erreur console » ne prouve rien dans ce banc (la garde est tenue par `scene3d.test.ts`). |
| ACAL1523 | `tests/estimatorBrainV2Blocs.test.ts` | 8a7df1255b | PROUVÉ |
| ACAL1618 | `tests/userJourneyPro11.suite.test.ts` | 63cd0899cf | PROUVÉ |

Fichier neuf : `apps/web/tests/userJourneyPro11.suite.test.ts` (816 lignes). Nouveau fichier car : le banc `userJourneyPro11.test.ts` est à 1 998 lignes. Le harnais y est recopié ; le banc d'origine n'est pas modifié.

Deux écarts signalés par les lanes, écartés par le relecteur (ce ne sont pas des défauts du produit) :
- ACAL1501 : la pastille lit moins après rechargement qu'en session seulement si l'on compare « avant la réponse du rendement » à « après ». À moments égaux, session et rechargement disent la même chose. Remarque sans gravité : rouvert sans réseau, l'écran reste sur l'estimation par latitude, et son étiquette le dit.
- ACAL1503 : le début de la note diffère parce que la session tourne sans devis et le rechargement part d'un devis. Deux ouvertures de suite depuis le même devis donnent la même note et le même document.

## À voir à l'écran

- ACAL2069 : pan en pente tracé dans le sens horaire puis trigonométrique, 3D, soleil au sud puis à l'est : l'ombre des pignons au sol. Puis vue Plan, clair et sombre : aucune bande sombre au bord de la dalle.
- ACAL1816 : Expert › Horizon lointain, visées, « Enregistrer le profil », 10 s, recharger : aucun bandeau de brouillon.
- ACAL2072 : Pleine rive, obstacle entre deux blocs d'une rangée déjà centrée, Centre.
- ACAL1407 : accès solaire du pan et estimation d'Avancé après « Effacer les ombres » puis un poteau (1440 × 900).

## Fusion de `origin/dev-lot26`

`origin/dev-lot26` (avancée de 159 commits pendant ce paquet) est fusionnée dans la branche, sans conflit. Elle contenait déjà tous les commits de ce paquet : après fusion, la branche ne diffère de `dev-lot26` que par ce rapport. Passage après fusion : outil de toit 66 fichiers, 2 242 tests verts ; ERP 24 fichiers, 520 tests verts.

## Liste finale

- ACAL2072 (test de la réserve) — fait : f75e1fde7b.
- Risque D2 / ACAL2069 — confirmé et corrigé : c958b8ea36 puis 37ae1f6e46.
- ACAL1816 — corrigée : 2a4fbaa5a1. Réserve R-B1 ancienne, non traitée.
- ACAL546, 551, 700, 710, 726, 737, 820, 847, 851, 1405, 1407, 1422, 1501, 1503, 1523, 1618 — test écrit, mutant exécuté ; aucune clause non tenue.
- Défauts notés, non corrigés : export .glb qui sort les volumes d'ombre (ancien) ; brouillon sous l'ancienne clé sur scène modifiée (R-B1, ancien) ; bandeau « Reprendre » qui reste (R-B2, mineur).

Aucune tâche bloquée.

PAQUET FINI
