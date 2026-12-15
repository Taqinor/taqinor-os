# Lot 26, écrans, deuxième paquet — rapport de la session cloud

Branche `cloud/lot26-ecrans-2`, partie d'`origin/dev-lot26`. Aucune PR ouverte, rien fusionné, aucune tâche cochée, aucun plan modifié.

## Ce qui a été joué sur la tête de la branche

- `npx vitest run src/features/calepinage src/api` : 127 fichiers, 3 363 tests, tous verts.
- `node --test src/api/*.test.mjs src/features/calepinage/*.test.mjs` : 321 verts, 0 rouge, 3 sautés (déjà sautés avant ce paquet, non regardés).
- `eslint` sur les fichiers frontend changés : aucune erreur. `flake8 --max-line-length=120` et `py_compile` sur les `.py` changés : propres.
- Tests backend purs, sans base (réglages réels, sqlite) : 32 joués, 0 rouge. `lint-imports` (22 contrats), `check_api_shapes`, `check_calepinage_routes_sous_contrat`, `check_contrats_calepinage_deux_moities` : verts (joués par la lane serveur, pas rejoués après la reprise).

## Ce qui n'a PAS été joué

- Aucun test backend qui exige PostgreSQL : `test_acal1917_couverture_a_une_taille_bornee_societe` (404 autre société, 400, 200), le dictionnaire exact de `test_acal1500`, `test_acal1613_couverture_lue_du_devis_fige`, `test_design_context.py` (tests de vue de `cible-factures/`). La CI les jouera.
- Aucun écran réel, aucune spec Playwright (pas de pile ici). Toute clause de mise en page ci-dessous reste à voir au poste.
- La couverture d'un devis C&I (`_couverture_ci`) n'a pas été comparée au PDF C&I ; seul le rendu résidentiel l'a été.

## Par tâche

| Tâche | État | Commits | Test (`chemin::nom`) | Rouge vu | Reste |
|---|---|---|---|---|---|
| ACAL1311 | corrigée | 2a5827bb96 | `reglages/ReglagesSimulation.test.jsx` (tests du pied du Démarrage rapide) | rouge avant correction, mutant du relecteur rouge | à voir à l'écran |
| ACAL781 | corrigée | 850f197af4 | `production/TapisHoraire.test.jsx::ACAL781 — « Charges ajoutées » est placée SOUS la journée type` | « expected +0 to be truthy » | à voir à l'écran |
| ACAL1930 | corrigée | 6cbc2a97cc | `production/BandeauProvenanceProduction.test.jsx` (3 tests réalignés) | rouge avant, mutant rouge | le conditionnel s'applique aussi aux sources `calepinage_enregistre` et `plan_par_defaut` |
| ACAL1941 | corrigée | 80bcbabe96 | `themeAtelier.test.mjs` (aucune feuille ne lit une `--cal-police-*` non définie) | mutant : 2 rouges | garde de feuille, pas de rendu : à voir à l'écran |
| ACAL1302 | corrigée | e3756e3e61, 6db1de8bf7, ee711b51ad, 51918580b2 | `production/BandeauProvenanceProduction.acal.test.jsx` (pastilles de la tuile de tête) | rouge avant, mutant rouge | plusieurs commits (déplacement de tests, repères e2e, limite de lignes) |
| ACAL2077 | corrigée | ccbfc851a5 | `atelier/coque/etapes/EtapeSchema.test.jsx` › « Étape Résultats en Guidé — la règle de hauteur atteint l'élément rendu » | « expected false to be true » | hauteur réelle à voir à l'écran |
| ACAL995 | corrigée | 80591964b2, d69fa8287d | `BandeauProvenanceProduction.test.jsx::R77 — %s, motif servi : la phrase du motif une seule fois dans l'étape` | « to have a length of 1 but got 2 » | à voir à l'écran |
| ACAL1917 (+ACAL1514) | corrigée, deux moitiés | contrat 839d2a28c8, 3e252aec12 ; serveur 22c6ce646f, 3df7df1cde, 512c01b1fb ; écran 35e532cfd8, 671cdc1d21 | `EtapeSchema.test.jsx::à l'ouverture puis au rechargement, chaque carte dit panneaux · kWc · part servie ; en vol, aucun pourcentage` ; `::omise, chaque carte dit le motif servi en clair, sans aucun chiffre de part` ; `ComparerModules.test.jsx::ACAL1514 — « Couvrir la facture » après rechargement` ; `tests/test_conso_couv_auto.py::CibleDeCouvertureTest` | écran : attendu « … · ≈ 62 % de la consommation », reçu sans la part ; serveur : tests écrits APRÈS le code, rouge prouvé par mutants seulement (3 + 4, plus 2 du relecteur) | tests de vue non joués (base) |
| ACAL1613 | corrigée, deux moitiés | contrat 9261ad1de1 ; serveur 1a713a073f, f9268dcde8 ; écran 9df07c34ad | `EtapeSchema.test.jsx::ACAL1613 — « Couvrir la facture » et le pourcentage du devis : %s` (3 cas) ; `tests/test_acal_design_context_devis.py::CouvertureAnnonceeDuDevisTest` ; `tests/test_design_context.py::CibleFacturesTest::test_acal1613_couverture_devis_borne_au_devis_recu` | écran : attendu « · le devis annonce 68 % (méthode du devis) » ; serveur : rouge avant le code, 9 mutants rouges | voir « écarts aux consignes » |

## Ce qui est servi (ACAL1917, ACAL1613)

- `GET calepinages/<pk>/cible-factures/` : `cible_factures.couverture_pct = {valeur, unite, etat, motif}`, calculée à la taille des factures. `etat` vaut `servi` ou `omis` ; `omis` porte toujours une phrase en français.
- `GET calepinages/<pk>/couverture/?kwc=<x>` : `{kwc, couverture_pct: {valeur, unite, etat}, motif}`. `kwc` absent, nul ou illisible : 400 qui nomme le champ en français. Autre société : 404.
- Une seule définition pour les deux : `services/cible_couverture.py::_couverture_pct`.
- `couverture_devis = {valeur, unite, mention, reference}` ou `null`, au premier niveau de `cible-factures/`, lue du devis figé par `ventes.selectors_calepinage.couverture_annoncee_du_devis`, jamais recalculée ; `null` hors devis envoyé ou accepté (même lecture que `ecart_devis`).

## Écarts aux consignes, à trancher par l'orchestrateur

1. **Pas d'état « en cours », pas de file.** Le calcul est une passe sur la série horaire déjà rangée : il est servi dans la requête. Coût non mesuré : `cible-factures/` lit maintenant en plus le résultat servi et le devis lié.
2. **ACAL1613 : servie dans `cible-factures/`, pas dans `resultat/` à côté de `ecart_devis`.** C'est la réponse que lit la carte. Le périmètre de statut, lui, est aligné sur `ecart_devis`.
3. **Fichiers figés touchés, tous par ajout pur (vérifié par le relecteur) :**
   - `contract_samples/calepinage_cible_factures.json` et `calepinage_conception_retenue.json` : clés nouvelles ; une note reformulée (périmètre du devis reçu). L'autorisation invoque D-ACAL-242, qui ne couvre que les changements de texte ; ces ajouts reposent donc sur la règle « contrat d'abord » du dépôt et sur l'autorisation de l'orchestrateur.
   - `frontend/src/api/calepinageApi.golden.json` : la seule route `calepinages.couverture` ajoutée, et le compte 148 → 149 dans deux gardes (`calepinageApi.golden.test.mjs`, `calepinageApi.lireSource.test.mjs`). NON couvert par l'autorisation : à valider.
   - `docs/openapi-schema.yml` : instantané régénéré par `scripts/check_openapi_schema.py --write` (la CI l'exige pour une route nouvelle). À valider.
4. **Règle du lot 22 (T4-X7-002, R77).** Les cartes de taille n'appliquent plus `partDeLaConceptionDite` : leur part est servie à LEUR taille, ce n'est plus la part de la conception. Les cas « part non calculée » et « sans consommation horaire » reviennent `omis` avec leur motif (test). `PuceResume` garde l'ancienne règle pour la part de la pose. Le silence propre au marché agricole n'a pas de test dédié : une fiche agricole AVEC consommation horaire afficherait une part. À vérifier au poste.
5. **Défaut trouvé en route (512c01b1fb) :** une part omise disait toujours « Aucune consommation horaire. », la lecture visant une clé que le bloc ne sert pas ; elle dit maintenant le motif servi par la simulation.
6. **Limite des 2 000 lignes :** `EtapeResultats.test.jsx` est revenu à 2 388 lignes, `EtapePanneaux.test.jsx` passe de 2 099 à 2 067, `PanneauProduction.test.jsx` de 2 200 à 2 194.

## Phrases de tâche proposées (texte du plan non modifié)

- ACAL1941 : préciser que les boutons de l'étape Documents gardent Hanken Grotesk, seuls les titres passant en Archivo.
- ACAL1302 : les clauses C2 et C5 sont déjà conformes à D-ACAL-213 et D-ACAL-208 ; leur texte est à accorder avec ces décisions.

## Relecteur neuf

Un relecteur neuf (lecture seule) a rendu 5 tâches tenues, 3 partielles, 1 non tenue, avec 3 bloquants (trois tests rouges dans `ComparerModules.test.jsx`, un fichier de test au-dessus de sa limite, la phrase du motif dite deux fois) et 2 points à trancher. Les trois bloquants et le périmètre de statut sont corrigés (commits 671cdc1d21, 51918580b2, d69fa8287d, f9268dcde8, 512c01b1fb) ; la passe complète ci-dessus a été rejouée après. Ces reprises n'ont pas été relues par un second relecteur.

PAQUET FINI
