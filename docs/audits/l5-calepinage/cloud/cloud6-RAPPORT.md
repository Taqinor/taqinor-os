PRÊT À JUGER 2c78954037 — avec trois rouges qui ne viennent pas de cette branche (PowerShell absent, schéma OpenAPI et 10 tests Django hérités de `integration-83`), détaillés sous « Gardes ».

# Cloud 6 — rapport de tour (25/12)

Branche `lot69/cloud6b-suite`, tête contrôlée `2c78954037` (ce rapport est le seul commit au-dessus). Base : `origin/main` `235d6c3b2a` fusionné (`e1271a02cd`). Pas de PR, pas de fusion, pas de déploiement, aucun accès production, rien de coché.

## Répartition

ACAL2160, ACAL2164, ACAL2166 : laissés aux autres sessions. Deux commits poussés avant la consigne ont été défaits par `96f861c3b6` (ACAL2160) et `b5c3a5cd90` (ACAL2166) ; rien d'ACAL2164 n'a été poussé.

## Gardes — UN passage, sur `2c78954037`, arbre propre

| Contrôle | Code | Lecture |
|---|---|---|
| `python scripts/ci_guards.py backend-lint-fast` | 0 | |
| `python scripts/ci_guards.py stage-names` | 1 | un seul échec : QAH11 `test_nightly_qa_scripts` (« pwsh introuvable » : PowerShell absent de cette machine) |
| `python scripts/check_openapi_schema.py` | 1 | hérité : trois composants de `7bed1151c0` (`integration-83`) absents de `docs/openapi-schema.yml` ; non régénéré |
| `python scripts/codemap_fingerprint.py --check` | 0 | |
| eslint des fichiers du front modifiés contre `origin/main` | 0 | |
| gardes node (hooks e2e, thème, format) | 0 | |
| vitest, front entier | 0 | 1 150 fichiers, 15 218 tests verts |
| Django, 13 modules touchés (parité des prix complète, lents compris) | 1 | 9 échecs + 1 erreur, tous hérités (ci-dessous) |

Rouges Django : `test_split_devis_public.DeplacementsTests.test_regions_deplacees_fideles` (9 régions) et `test_pvcompat_verdicts.UnSeulCompteDePanneauxTest.test_mettre_a_jour_le_brouillon_relit_la_pose_du_calepinage`. Mêmes NOMS rouges sur `origin/lot69/integration-83` seul (exécuté plus tôt sur un arbre séparé). Comparaison par noms à `origin/main` : NON faite.

Gardes rouges du passage précédent, corrigées sans toucher à une garde ni à une liste d'exceptions : arrondi (`b9f93562dc`), registre des écritures de quantité (`dc3417438c`), ancres et clés du document (`7a738d1217`), filtre des chemins de CI (`47d761b8f5`), test qui lisait un source (`ccb424ec00`).

## Fait (test rouge d'abord, un commit par fait)

- **ACAL700** `210b4bb443`, `954eaa19ba`, `7f70d16126`, `a34e768e52` : « Renseigner » ouvre la fiche produit sur le champ manquant ; champ « Technologie de cellule » ajouté ; les lignes du parcours servent la clé (premier manque dans l'ordre de la fiche) ; plus aucun lien `/stock?produit=` construit à la main dans le calepinage.
- **ACAL935** `d331604a11`, `dbcffaec07`, `57eab05169`, `ccb424ec00` : « À compléter : 5 points au total · 3 à l'étape Électrique », une source.
- **Étape Électrique, blocs gardés** `ea86c82434`, `1d78dd2d15`, `77326e2ece`, `8735a6f148`, `98f14bdf9d` : contenu gardé sur une relecture en échec, « pas à jour », « Réessayer » ; sur un refus d'accès avec une saisie en cours, l'écran dit qu'elle n'est pas enregistrée.
- **Ratio** `553528a52b`, `6cf1873bec` : `pret_a_envoyer.py` sert la cible du matériel électrique.
- **Revue du lot 80** : raccorder depuis l'étape Électrique en Expert et étape Panneaux ouverte en haut (`d8b9a0723e`, un seul commit pour les deux) ; couleurs distinctes par chaîne, phrase du seuil réellement manqué, verdict amené à l'écran (`33f475f472`, `c84310df33`, `8fbdba54a9`, `7708b0af54`) ; « Verdict électrique indisponible » dit sa raison (`064d16fba1`) ; jamais deux nombres égaux autour de « < » (`6d792cafb3`, `d8844861d4`).
- **Prix de la carte** : câbles par villa (`90d5bf3bd5` : 12+12 → 22 donne 180 m DC et 95 m de terre au lieu de 300 et 125) ; quantité de batterie verrouillée jamais écrasée, par la carte (`dc3417438c`) comme par l'assistant de taille et l'application sans panneau vendu (`2c78954037`).

## Jugé par un tiers (Opus, lecture seule, par exécution)

- Prix, troisième jugement, sur `a34e768e52` : carte == devis sur toute carte servie, 0 régression, 324/324 devis envoyés ou acceptés identiques à `62ad96c4cf`, `prix_achat` absent, `quote_engine/**` non touché. Ses deux défauts (câbles en villas, batterie verrouillée) sont corrigés APRÈS lui : `90d5bf3bd5` et `2c78954037` ne sont pas rejugés.
- Écrans, relecture adverse sur `a34e768e52` : ratio, ACAL935, ACAL700, couleurs tiennent ; ses deux défauts (arrondi du seuil, saisie perdue) sont corrigés APRÈS lui : `6d792cafb3`, `98f14bdf9d`, `d8844861d4` ne sont pas rejugés.

## Non fait, non vérifié

- Rien de ce tour n'a été vu dans un navigateur.
- **ACAL2173** : contesté comme défaut de la spec (`acal13.spec.js` partage `lot2173` entre bureau et téléphone) ; lu, pas exécuté ; la spec n'est pas sur cette branche.
- Aucun test sur un devis ENVOYÉ à villas avec câbles au mètre.

## À décider (fondateur)

1. Villas 12+12 : 24 → 22 → 24 ne rend pas le total de départ (les panneaux reviennent en 10+14 ; un test existant fige cette répartition).
2. Un devis à villas dont la taille est déjà réglée affichera le prix corrigé des câbles à la prochaine lecture, même envoyé (déduit du code).
3. « Recalculer » sur un devis envoyé change aussitôt la carte vue par le client (62 600 → 63 700 à taille égale) ; le total du devis ne bouge pas ; l'écran ne le dit pas au vendeur, rien n'est tracé.
4. Régler une banque différente d'une batterie verrouillée est refusé en nommant la ligne ; la carte n'a alors pas de prix. Après le refus, la taille réglée reste enregistrée.
5. `tension_froid`, `tension_chaud`, `courant_entree`, `orientation_mppt` servent encore l'onglet « schema » (test ACAL1506).
6. Au-delà de 12 chaînes, les couleurs se répètent (palette du serveur).
7. En Expert, choisir Toit ou Électrique défile encore vers le premier onglet ; la page longue est un choix de maquette.
