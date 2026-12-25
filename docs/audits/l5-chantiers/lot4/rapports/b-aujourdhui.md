# Lot 4, écran Aujourd'hui : rapport de construction

Branche `lane/l5ch4b-aujourdhui`, tirée de `origin/dev-l5-chantiers-lot3` (137d610aa7), avec `origin/lane/l5ch4-reserve-conflit` fusionnée (41e77ed2cc). Conflit résolu dans `ReceptionChantier.jsx` : commentaire de la lane et garde `peutLever` de la tête, gardés tous les deux.

**Rien n'a été vu sur le produit réel.** Seule la liste « À régler maintenant » a été regardée, dans Chromium à 1440 × 900, sur un rendu statique avec des données d'exemple.

## 1. Les écarts du verdict 12

| Écart | Ce qui change | Commit |
|---|---|---|
| 1. « pose, jour 1 sur 1 » | Une pose d'un seul jour se dit « pose ». | db90003375 |
| 2. « Replanifier » change de libellé et de taille après ouverture | Le bouton dit « Préparation… », puis la fenêtre s'ouvre une fois, complète. Reprise du correctif 02ea45cd5e, retiré au lot 3. | b2e10435d0 |
| 3. T12-AU-1, « Prêts à poser » | Le chantier sans date est nommé d'abord (commit repris de `l5ch4-ecrans-proches`), et la carte dit « date à fixer », comme la maquette. | 20ab6ac5f4, 336d2cf3c6 |
| 4. T12-AU-2, motif tronqué | « Voir le détail » dit le motif en entier. | 30f3c6a5cf |
| 5. T12-AU-3, « Hamza : rentrée » coupé | Repris de `l5ch4-ecrans-proches`. | 714c87e16e |
| 6. T12-AU-4, sixième ligne coupée | Au-delà de cinq lignes, elles se resserrent. Mesuré sur l'exemple : six lignes entières. Avec des textes plus longs, une ligne peut encore être coupée au bord ; la zone défile. | ba4204cbe4 |
| 7. Riad Fassi sur deux lignes, trois boutons | Une seule ligne : les faits réunis, le bouton du conflit, puis « Acompte et matériel » qui ouvre les autres gestes. | a7984ac241 |
| 8. Pointillé de l'équipe libre trop pâle | Trait à 20 % du texte, la valeur de la maquette. | 80c0171068 |

La réserve « conflit » (carte et fiche) et le compte de photos viennent de la lane fusionnée, pas de ce travail.

## 2. L'heure entre 23 h et minuit

**« Jour 3 » contre « jour 2 ».** Cause trouvée en lisant le code : `todayLocalIso()` prenait la date dans la base de fuseaux du navigateur. Une base antérieure au passage du Maroc à GMT (20/09/2026) le croit encore à UTC+1 et donne « demain » dès 23 h. Le serveur, lui, a la bonne base. Non reproduit dans un vrai navigateur ancien : le test en simule un.

- Navigateur : la date se lit en GMT depuis le 20/09/2026. Test figé à 23 h 30, rouge avant, vert après (76f3895752). `l5ch4-acte-public-3` corrige la même fonction ; ses deux fichiers sont repris à l'identique pour éviter un conflit (1acb81d87e).
- Heures affichées par l'écran (« Tout est à jour », arrivée dépassée) : heure du Maroc, plus celle du poste (76f3895752).
- Serveur : `planification_pose.py` et la semaine par défaut de `views/chantier_fiche.py` utilisaient `date.today()`, donc l'horloge du système ; elles utilisent `aujourd_hui_local()` (76f3895752). Test sur la semaine par défaut : rouge avant, vert après. Aucun test propre à la ligne de `planification_pose.py`.

**`test_duree_sur_site_des_l_arrivee_sans_retour_declare`.** Le test avait tort, pas le code. `_duree_sur_site` ne compte que si l'arrivée date du jour ; à 0 h 20, « il y a 45 minutes » était la veille. Le test utilise maintenant une heure fixe, avec les cas 23 h 30 et passé minuit (0d4f73fb2b).

**Même défaut ailleurs, non corrigé** (hors de cet écran, `date.today()`) : `views_meteo.py`, `planification_lot.py`, `selectors.py`, `serializers.py`, `services.py`, `models_chantier.py`, `selectors_assistant.py`, `energy_report.py`. Côté navigateur : `dateHeureSociete` et `jourEcheanceSociete`.

## 3. Reste ouvert

- « Commander les manques » : 20,5 s relevées au premier clic par le relecteur. Le geste fait calculer le matériel de tous les chantiers pour en lire un seul. Le bouton dit « Préparation… ». Il faut un filtre par chantier côté serveur ; pas construit.

## 4. Question au fondateur

- Le bandeau météo est absent quand un chantier n'a pas de position. Faut-il alors utiliser la météo de sa ville : oui ou non ?

## 5. Contrôles

- `vitest` sur installations, planification et hors ligne : 1737 réussis, 0 échec. Ventes, publicité et historique, lancés pendant la reprise de `dateLocale` : 2063 réussis, 0 échec.
- `node --test` : 4767 tests, 0 échec (avant la reprise de `dateLocale`) ; `dateLocale.test.mjs` relancé après : 7 réussis.
- `eslint` et sept gardes (contact, erreurs front, formes d'API, page 1, date UTC, regex de tests, étapes) : verts.
- Serveur : les deux tests sans base de `JourDuMarocTests` sont verts. Les assertions du test de durée ont été rejouées à la main ; ce test, comme tous ceux qui demandent une base, n'a pas été lancé.
- Conflits prévus par `git merge-tree` avec les autres lanes du lot 4 : `l5ch4-reception-whatsapp`, `l5ch4-reponses-2412`, `l5ch4-srv-terrain`, `l5ch4b-journee`, sur des fichiers que ces commits ne touchent pas (`views/installation.py`, `views/stage_config.py`, `tests_montants_reserves.py`, `views/commissioning.py`).

## 6. État à l'arrêt (25/12/2026)

Session arrêtée à la demande de l'orchestrateur : la suite se fait en local.

- Reste à faire : le filtre par chantier de « Commander les manques » (partie 3) et les autres `date.today()` (partie 2).
- N'a pas tourné : les tests serveur avec base, la CI, les tests de calepinage, visites et composants partagés (coupés par la limite de temps), et le téléphone (rendu statique à 390 px non concluant). Aucun relecteur n'a revu l'écran.
- Attend le fondateur : la question météo (partie 4).
