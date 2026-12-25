PAS PRÊT : `python scripts/ci_guards.py` est ROUGE sur `8097a8800e` et sur la tête — trois gardes rougies par les commits « PRIX-CARTE » de cette branche (arrondi monétaire, registre des surcharges, symbole `offres_tailles.py::_layout_de_la_taille` déplacé) ; correction en cours. Ne pas juger `8097a8800e`.

# Cloud 6 — rapport de tour (branche `lot69/cloud6b-suite`)

Écrit le 25/12 (UTC). `origin/main` `235d6c3b2a` fusionné (`e1271a02cd`). Pas de PR, pas de fusion, pas de déploiement, aucun accès à la production, rien de coché. Détail des passes précédentes : `docs/audits/l5-calepinage/CLOUD6-RESULTATS.md`.

## Répartition

ACAL2164, ACAL2166, ACAL2160 : laissés à cloud 11 et à `integration-85`. Rien n'en a été poussé : la lane a été arrêtée, ses deux commits locaux défaits (`96f861c3b6`, `b5c3a5cd90`).

## Gardes (`python scripts/ci_guards.py`, lancé sur `e1271a02cd`)

| Garde | Code | Cause |
|---|---|---|
| `check_money_rounding` | 1 | `apps/ventes/domain/plan_taille.py::_raison_du_prix` : deux `quantize` sans `rounding=` — de cette branche, en cours |
| `check_override_registry` + son test | 1 | six écritures de `ligne.quantite` dans `plan_taille.py` hors registre — de cette branche, en cours |
| `check_ancres_taches` (ACAL921) et test de `check_calepinage_cles_document` | 1 | `offres_tailles.py::_layout_de_la_taille` déplacé par une extraction — de cette branche, en cours |
| `check_filtre_chemins_ci` + son test | 1 puis 0 | un test d'écran de cette branche lit `apps/calepinage/data/explications.json` ; règle ajoutée au filtre de `ci.yml` (`47d761b8f5`), garde et test rejoués : 0 |
| `scripts.tests.test_nightly_qa_scripts` | 1 | « pwsh introuvable » : PowerShell absent de cette machine, pas le code |
| `check_openapi_schema` | 1 | trois composants `Devis*` absents de l'instantané, venus de `7bed1151c0` (`integration-83`), absents aussi de `main` : non régénéré ici |
| toutes les autres gardes des deux jobs | 0 | |

Second passage en cours sur `47d761b8f5` ; résultat au prochain tour.

## Fait ce tour (commité ; « exécuté » = test vu rouge puis vert ; rien n'est vu dans un navigateur)

- Points 1 de la demande précédente, déjà dans `8097a8800e` : `test_composer_sonde_parite` fini (43 tests, 726 s, OK, lents compris) ; dossiers à câble solaire dans la propriété (`7ef0d297ec`) ; devis envoyé aux tailles d'avant : la carte garde le prix reçu, « Appliquer » refusé en clair jusqu'au recalcul (`48a2ad28ed`).
- Étape Électrique : `DecisionsElectriques`, `MaterielElectrique`, `ConfigurationsOnduleur` gardent leur contenu sur une relecture en échec, « pas à jour » + « Réessayer » (`ea86c82434`, `1d78dd2d15`, `77326e2ece`) ; « Réessayer » n'écrase pas une saisie (`8735a6f148`). Exécuté : `electrique/` 359 sur 359.
- `services/pret_a_envoyer.py::_elec` : le ratio panneaux / onduleur sert la cible du matériel électrique, plus « schema » (`553528a52b`, `6cf1873bec`). Exécuté : 204 tests Django. Non corrigé, à décider : `tension_froid`, `tension_chaud`, `courant_entree`, `orientation_mppt` servent encore « schema » (un test ACAL1506 le fige).
- Revue du lot 80, affectation à la main : couleurs par chaîne (`33f475f472`) ; « 177 V < démarrage 160 V » — le verdict était juste, le seuil nommé faux : le serveur sert `demarrage_conforme` et `mppt_min_v` (`c84310df33`) ; verdict amené à l'écran (`8fbdba54a9`, appel de défilement testé, rendu non vu).
- Revue du lot 80, Expert : l'étape Électrique mène au raccordement ; l'étape Panneaux s'ouvre en haut et non sur « Fiches incomplètes » (`d8b9a0723e` — les deux faits dans UN commit, deux lanes ayant validé les mêmes fichiers : écart à « un commit par fait »).
- ACAL935 : la carte et le résumé de l'affectation lisent `parcoursGuide.js::useCompteACompleter` : « À compléter : 5 points au total · 3 à l'étape Électrique » (`d331604a11`). Parcours P76 non rejoué.
- ACAL700 : « Renseigner » ouvre la fiche produit sur le champ manquant pour sept clés (`210b4bb443`). Reste : `techno_cellule` n'a aucun champ dans la fiche (en cours).
- ACAL2173 : contesté comme défaut du produit. Lu, non exécuté : `acal13.spec.js` partage `lot2173` entre BUREAU et TEL et BUREAU retire une clé sans la rendre (« Expected 50, Received 49 ») ; `acal18.spec.js` (P75) rend l'état et passe. La spec n'est pas sur cette branche.

## En cours

- gardes de prix (ci-dessus) ; ACAL700 `techno_cellule` et lignes du parcours sans champ ;
- « Verdict électrique indisponible » sans raison ; phrase du seuil dans `electrique/tensionsChaines.js` et `VerdictElectrique.jsx` ; « À compléter : 3 points » de `VerdictElectrique.jsx` et de « Prêt à envoyer ? ».

## Non fait / non vérifié

- suite complète du front et tests Django d'ensemble sur la tête (dernier passage complet : `2de805a5f5`, 15 141 tests verts) ;
- 10 tests Django rouges hérités de `integration-83` (`test_split_devis_public` × 9, `test_pvcompat_verdicts` × 1), rouges à l'identique sur cette branche seule ;
- aucun rendu dans un navigateur pour ce tour ; en Expert, choisir Toit ou Électrique défile encore vers leur premier onglet.
