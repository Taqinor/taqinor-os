# Documents — suite de DT-09, DT-03, lots L3, L4, L5 et DT-41 (01/01/2027)

Branche `claude/epic-allen-p6ql1d`, base `origin/main` 0bf8ae993. Aucune PR, rien en ligne, aucune migration dans ces lots, rien de supprimé.

| Tâche | Fait | Commit | Test |
|---|---|---|---|
| DT-09 (suite) | « Chantiers » et « Portail client » fermées comme les deux autres armoires | 31014555cd | `test_dt09_chantiers_et_portail_client_fermees_aussi` |
| DT-03 | lien de dépôt : 30 jours au départ, date lue et modifiable (D-PP-12) | 2345e2f70d | `test_dt03_*`, écran « DT-03 » (2) |
| DT-12 | « Partager » sur le document : deux gestes, adresse entière, copie | e17d3e96ea | `GedNavigator.test.jsx` « DT-12 » |
| DT-13 | partage : 30 jours au départ, date visible et modifiable (D-PP-12) | 902841e796 | `test_dt13_*`, écran « DT-13 » |
| DT-14 | ligne : Partager et Télécharger ; le reste sous « … » ; lier par le nom | dcc4f93185 | `GedNavigator.test.jsx` « DT-14 » |
| DT-15 | l'aperçu d'un PDF s'affiche, le document à signer aussi | e5a4240aaa | `test_dt15_*` |
| DT-16 | page de partage : société, expéditeur, document, date de fin, puis « Télécharger » | 13e6176f8a | `test_dt16_*`, écran « DT-16 » |
| DT-17 | panne réseau : « Connexion impossible » et « Réessayer », jamais « lien mort » | 325d32fd31 | « DT-17 » (3 pages publiques) |
| DT-18 | message passager hors du contenu, croix ronde au doigt | d04d512c40 | `Toaster.test.jsx` |
| DT-19 | dépôt : qui demande, formats, taille ; refus avant l'envoi | 8a6b687c48 | `test_dt19_*`, écran « DT-19 » |
| DT-20, 21, 24 | quatre états distincts ; « Réessayer » relit armoires comprises ; `/ged?document=<id>` ouvre le document | 92be4c6abd (un seul commit : mêmes lignes) | `GedNavigator.test.jsx` « DT-20 », « DT-21 », « DT-24 » |
| DT-22 | un morceau du nom du document ou du fichier suffit | 331a74d344, 68d1eebcbd | `test_dt22_*` |
| DT-23 | 390 px : rien hors de l'écran, tous les gestes sous le nom | 9f9e88c3be | `GedNavigator.test.jsx` « DT-23 » |
| DT-41 | menu : Documents, Liens ouverts, Corbeille ; dix écrans cachés, adresses, données et droits gardés (D-PP-13) | b869c5093e, 33907f3a5b | `CorbeillePage.test.jsx` « DT-41 » |

## Contrôles joués
- Serveur, `apps.ged` + `records` + `trash` + durcissement des pages publiques : « Ran 1657 tests … OK » (base créée sans rejouer les migrations).
- Navigateur réel, données simulées : `/ged` à 390, 768, 1024, 1366 et 1600 px, aucun élément hors de l'écran, dossier ouvert, lot et aperçu compris ; pages publiques à 390 px.
- Écran, tous les tests liés aux fichiers changés : « 381 passed », « 7640 passed » ; `Toaster.test.jsx` réécrit ensuite, rejoué : 13 verts, vu rouge sans la feuille de style.
- `lint-imports` « 23 kept, 0 broken » ; flake8, eslint et forme du code verts ; schéma, contrats, carte de l'assistant, CODEMAP et guide régénérés ou remis à jour (17396c2d28).
- Gardes `backend-lint-fast` : vertes. `stage-names` : 6 rouges sur 202 ; 4 corrigées (33907f3a5b : écrans marqués hors menu, test DT-18) et rejouées vertes ; restent `test_ci_guards` et `test_nightly_qa_scripts`, rouges aussi sur `main` intact dans ce conteneur.

## Non joué ou limité
- Pas de CI, pas de serveur réel derrière l'écran, pas de rejeu de bout en bout. Sept scénarios d'acceptation ont été adaptés aux nouveaux libellés (8fee5e95a0) mais PAS joués.
- DT-14 et DT-41 : test écrit, jamais vu rouge avant le correctif. DT-23 : le débordement a été mesuré avant, le test écrit après.
- Une date de fin peut encore être vidée par l'API (jamais par l'écran).

## Écarts avec la maquette
Pas d'entrée « Réglages » : il n'y a pas d'écran unique de réglages, et les écrans de règles existants sont parmi les dix cachés. Puces de recherche, « Récents », « Par client » : DT-42 et suivantes.

## Vu et corrigé en passant
Lier un document à un chantier échouait toujours (type refusé par le serveur) : corrigé dans DT-14.

## Questions
1. DT-16 : sur un lien à mot de passe, le nom du document reste caché jusqu'au mot de passe (choix prudent). À garder ?
2. DT-41 : « Numériser » (photo vers PDF au téléphone) est caché avec les autres. Le garder au menu ?
