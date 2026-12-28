# Lot 93 — cloud B (écran) — rapport

## EN TÊTE : dernier rouge du lot 92 (PR #1792), le curseur de la fiche produit — `0c6eab5000`

**POUSSÉ, à prendre maintenant** : `git fetch origin lot93/cloud-b-ecran && git cherry-pick 0c6eab5000` sur `dev-lot92`.

Commit unique `0c6eab5000`, parent `1d89cc79fd` (tête de `dev-lot92`) : `git cherry-pick 0c6eab5000` ou `git merge 0c6eab5000`.
La branche `lot92/correctif-curseur` n'a PAS été créée : cette session n'a le droit de pousser que sur sa propre branche ; le commit est
donc joignable depuis `lot93/cloud-b-ecran`.

**Cause (trace de `focus()` et du document, `StockList.test.jsx`, au repos et sous 24 boucles de charge).** Personne ne reprend le
curseur : `pf-nom` le reçoit UNE fois, par son `autoFocus`, à l'ouverture ; aucun remontage de la fiche, et #1787 n'y est pour rien.
Le champ demandé n'existe qu'après la lecture de la fiche technique. Il était cherché par minuterie (100 ms, 50 passes au plus) :
- en test, une vérification de `waitFor` a coûté jusqu'à 4 s sous charge, soit plus que son délai de 1 s : la minuterie passe trop tard ;
- à l'écran, une fiche servie en plus de 5 s faisait renoncer la recherche. C'est l'explication probable du « 3 fois sur 4 » du
  relecteur ; elle est déduite du code, pas mesurée sur l'ERP d'essai.

**Correction.** Un guetteur du document vise le champ dès qu'il apparaît ; il s'arrête au premier clic ou à la première touche de la
personne. Avec un champ demandé, « Nom » n'a plus d'`autoFocus` et la fenêtre garde le curseur sur elle-même. Rustine des 3 passes retirée.

| Contrôle | Résultat |
|---|---|
| Échec de la CI reproduit tel quel ici | NON : 3 passages au repos et 6 sous charge, tous verts avant correction |
| Test resserré (minuterie figée), sans la correction | ROUGE : 1 échec, `toHaveFocus` |
| `StockList.test.jsx` avec la correction | 28/28, 10 passages sur 10 (5 au repos, 5 sous charge) avant le resserrement, 1 sur 1 après |
| `src/pages/stock` + `src/features/stock` | 80 fichiers, 1 236 tests verts |
| Vrai navigateur (Chromium, pile locale), fiche technique servie en 7 s | le curseur arrive dans le coefficient ; laissé dans « Nom » si la personne y a cliqué entre-temps |
| `npm run lint` entier, `0c6eab5000` | VERT |
| Suite entière `frontend`, `0c6eab5000`, copie séparée | 1 207 fichiers verts sur 1 208, 18 661 tests verts, 0 test rouge. 1 fichier ne se charge pas : `src/lib/maplibreDefault.test.js`, « Denied ID …/node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url ». Il est propre à la copie (son `node_modules` est un lien symbolique, que Vite refuse) : le même fichier passe, 3 sur 3, dans l'arbre principal, correctif compris |

`frontend-lint` rouge sur `1d89cc79fd` : ce contrôle ne fait que refléter le shard 4 (`frontend-static=success`, `frontend-vitest-shard=failure`).

## Tâches du lot 93

| Tâche | État | Commit | Test |
|---|---|---|---|
| ACAL1833 + M8, Résultats incomplet | fait ; restent : « N à régler » du rail (question), les deux encadrés du 984 non rejoués (dossier absent ici) | `4858a95175`, `fd16a092c2` | `EtapeResultats.test.jsx` « côte à côte, sans tuiles ni pied » (rouge avant) ; `DiagrammePertes.test.jsx` « B26 / L92M (M8) » |
| Q1, « Générer le devis » muet | fait : la raison et son lien se lisent dans l'en-tête, aussi pour qui peut déroger ; un clic qui ne lance rien l'annonce. Cause lue dans le code : bouton de l'étape désactivé, le clic donnait le focus à un bouton désactivé. Le cas exact du relecteur n'a pas été rejoué (dossier absent ici) | `cf7830d81d` | `BarreProjet.test.jsx` « Q1 — le bouton de l'étape reste désactivé » et « lot 69 (parcours-suite) » |
| Q2, ACAL935, deux comptes | fait : « 8 points à régler, dont 2 bloquants » vu à l'écran. Les cartes de la liste ne le disent pas : le serveur n'y sert que `points_a_regler` (pour cloud A) | `c094968d2f` | `PretAEnvoyer.test.jsx` « Q2 (ACAL935) » |
| Q3, ACAL700, panneau retiré du catalogue | fait : la ligne dit « Le panneau n’est plus au catalogue : sa fiche ne peut pas être complétée » et son geste devient « Choisir le panneau » (réponse 404 du catalogue). Le pluriel de la phrase avait déjà son test | `813c3f44e9` | `DiagrammePertes.test.jsx` « Q3 (ACAL700) » |
| Q4, variantes « v1, v2, v3 » | RIEN CHANGÉ : aucune maquette v2 (`docs/audits/l5-calepinage/maquettes-v2/*.html`) ne contient le mot « variante », elle ne fixe donc aucun nom | — | — |
| Q5, ACAL853, somme des zones | fait : le serveur SERT le kWh par pan (`production.par_pan`), l'écran ne le lisait pas. À plusieurs pans et simulation à jour, la carte et chaque ligne disent le leur (11 500 + 10 500 = Total 22 000, vu à l'écran avec une réponse à deux pans fabriquée : aucun dossier local simulé n'en a deux). Deux pans du même nom : rien n'est dit, car `par_pan` ne porte que le libellé (pour cloud A : y ajouter `cle`) | `70b26893b1` et sa suite | `useAtelierBoot.test.js` (`pansFrais`), `cablageModules.test.ts` « Lot 73 (f) », `affichageErp.kwcSimulation.test.ts` « lot 64 (ACAL547) » |
| Étape Panneaux, deux pans | fait : « Pose actuelle : 4 panneaux · ce pan », « 15 panneaux · 10,73 kWc · ce pan ». La maquette ne dessine qu'un pan : j'ai repris le mot que la bande de chiffres emploie déjà | `2e4ff48674` | `EtapeToit.toitVide.test.jsx` « lot 93 — d’autres pans » |
| M7, bandeau et étape Documents | en partie. Fait : la légende reste sur une ligne, et le bout de texte qui se voyait sous le coin arrondi du pied a disparu. Reste : un bandeau prend toujours 68 px (52 + 16) à la liste, qui défile donc sous le pied. Vu avec le bandeau « Lecture seule » sur 1710, pas sur le 853 | « M7 » dans `git log` | feuille de style, aucun test unitaire : capture 1440 × 900 |
| M9, Expert, colonne ouverte au milieu | fait. Cause : choisir une étape amenait en vue l'onglet monté tout en bas (12 684 px sur 14 965). La colonne s'ouvre maintenant en haut aux cinq étapes et au rechargement ; un lien direct vers un onglet y mène toujours | « M9 » dans `git log` | `Rail.test.jsx` « M9 — une ÉTAPE choisie se lit depuis son début » |
