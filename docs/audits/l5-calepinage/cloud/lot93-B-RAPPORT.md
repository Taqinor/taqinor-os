# Lot 93 — cloud B (écran) — rapport

## PR 1811, e2e-shard (1) : les quatre rouges, 28/12/2026, 22:15 UTC

Aucun n'est une régression du produit, aucun ne vient d'un défaut du serveur : quatre specs n'ont pas suivi. Rejouées ensemble **4 fois de suite, 16 vertes sur 16** (`--repeat-each=4`, `17 passed (2.1m)` avec la connexion), sans clé de carte, comme la CI.

| Cas | Cause | Correction | Rejoué |
|---|---|---|---|
| 1. `onglets:248`, ACAL2181 | changement voulu `3987c22dfc` (L93J-3) : quand la liste lue ne demande rien, « Devis à jour » remplace « Resynchroniser le devis ». La spec simulait le devis lié, pas la liste : l'issue dépendait de la lecture arrivée la première. Établi par le code ; non reproduit ici | `4a35136f7f` : la liste simulée demande aussi de resynchroniser | vert (voir réserve) |
| 2. `onglets:324`, L94 M1 | la CI n'a pas de clé MapTiler : « Carte indisponible… » ajoute une ligne (80 px). Mon ancien serveur local avait une clé factice, d'où mon vert d'avant. **Reproduit** | `ec23b18801` : clé factice, comme la spec tactile (`carteRefusee`, déplacée dans `helpers.js`). Puis, dans un commit de plus, les trois boîtes lues d'un coup : au second passage, l'écran rouvre sur Résultats et les lectures séparées encadraient le changement d'étape | vert |
| 3. `onglets:369`, L94 X1 | même absence de clé : l'écran client dit « La vue 3D n'a pas pu démarrer » et ne monte aucune toile. **Reproduit** | `b9efa42250` : même clé factice | vert |
| 4. `parcours:1013`, Lot 90 Documents | changement voulu `5065835e53` (ACAL1834, D1) : un plan sans la pose des modules n'a que des points, la pièce n'est plus « Prête ». Le toit d'exemple du contrat ne porte pas cette pose. **Reproduit** | `6eb68f6050` : la spec pose le toit avec `panelOrientation: 'portrait'`, ce que l'atelier enregistre depuis ACAL608 ; l'attente « Prêt · PDF » est gardée | vert |

Limites assouplies : aucune (44 px, 1 position par bouton, « Prêt · PDF » inchangés).

**Réserves**
- Cas 1 : un rouge sur 10 passages après la correction, à 1280 px, « Expert » lu à 1029 puis 1030 px (son bord droit ne bouge pas) ; vert les 9 suivants. Arrondi d'un demi-pixel probable, **non établi**. La spec compte les positions arrondies, sans tolérance ; je ne l'ai pas relâchée.
- Sans clé de carte, à Résultats, deux avis dont « Carte indisponible » font 80 px et non une ligne. La spec ne mesure plus cet état.
- À surveiller, produit non modifié : à l'arrivée d'un avis, le rail est calculé 68 px trop bas avant que `--cal-alertes-h` soit publié (`BandeauxCoque.jsx`, `usePublierHauteurAlertes`). Ma sonde force ce calcul : **je n'ai pas prouvé que cela se voie à l'écran**. Mais 2 fois sur 5, le clic du robot sur « Panneaux » a ouvert « Électrique ». Piste : publier la hauteur dès le changement du contenu, avec un `MutationObserver`.

## Arrêt du 28/12/2026, 21:45 UTC : reprise

1. **Dans la branche et vert** : Q1 à Q6 (`a24243a5db`, déjà dans le lot 95). Gardes et vitest `src/features/calepinage` verts avant la poussée ; `apps/web` rejoué seulement si la poussée le touchait. Les specs e2e **n'ont pas été rejouées toutes** sur cette tête, ni les 14 planches : aucun « PRÊT À JUGER ». Depuis, ce rapport seul a changé.
2. **Rouge chez moi, rien de corrigé** : N1 (ACAL1346), `calepinage_tactile.spec.js` « la matrice des gestes au doigt », geste « deux doigts : la page ne défile pas », intermittent, écart de 8 px. `calepinage-parcours` « Lot 90 Documents » (attente périmée, session Documents). ACAL440 au-dessus de 200 ms (sans carte graphique). WebKit absent.
3. **Reprendre par** : N1, puis P6 (maison à toit plat, 925 « Marge gardée »), N4 (images d'ACAL1426 sur la tête finale), les 14 planches, les suites entières. Rien n'est parqué sur une autre branche : je n'ai le droit de pousser que sur celle-ci.

**« Conforme » et « Voir les valeurs » d'ACAL1833** : gestes exacts en Q6, plus bas. « Voir les valeurs » a été obtenu à l'écran, « Conforme » non.

### N1 : ce qui est mesuré, ce qui a échoué

- La page oscille entre deux défilements, 89 et 97 (maximum 497) ; hauteurs du contenu et de la zone inchangées.
- Trois échecs tracés : 89 avant et après le geste, puis 97 pendant les captures d'attente, 300 à 400 ms après. Dans ces cas, les doigts n'ont rien bougé.
- Un passage tracé montre l'inverse : 97 avant le geste, 89 juste après, avant toute capture. **Cause complète non établie.**
- Essai retiré : lire le défilement deux images après le geste, avant `attendreCarteImmobile`. Résultat sur 5 : 2 verts, 2 rouges « Received: 89 », 1 rouge `page.waitForResponse: Timeout 60000ms` (la commande arrivait à sa limite de temps).
- Piste, non essayée : fixer le défilement (centrer la carte) une seule fois avant la capture d'avant geste, puis comparer sans que rien d'autre ne fasse défiler.
- Deux autres rouges, vus une fois puis verts, venaient de la saturation du serveur, ci-dessous (`/auth/me/` au-delà de 15 s).

### Pour cloud A : les badges du menu recalculent tous les calepinages

- `GET /api/django/reporting/reports/kpi-federes/?vue=badges` (badges des applications, `useAppBadges.js`) appelle `kpi_calepinage` → `indicateurs_calepinage` → `puissance_et_modules` pour **chaque** calepinage non archivé, donc l'étude électrique complète de chacun, pour un simple compteur.
- Mesuré ici : 108 ms par dossier, machine chargée. Avec 2 272 dossiers d'essai, la requête dépassait 120 s : 680 requêtes tuées dans le journal, toutes sur cette route, et le serveur saturé.
- En production, le coût croît avec le nombre de dossiers ; **non mesuré là-bas**. Origine : `560b58fc92` (ACAL275).
- Chez moi, 2 175 dossiers d'essai ont été archivés pour lever la saturation.

## Liste Q (rejeu de `c787dd2fd`) : Q1 à Q6

| Point | État | Commit | Test nommé et sortie |
|---|---|---|---|
| Q1 ACAL1837, pilule « Estimation » | fait | `b837b31ad6` | `VueClient.test.jsx` : 4 cas rouges avant, 105 verts après |
| Q2 ACAL1806, commandes et libellés des planches | fait ; **« entrée A / B » reste une question** | `94114eace2` | `EtapeSchema.test.jsx` : rouge avant, 200 verts avec ConceptionElectrique |
| Q3 ACAL1835 / 1312, commandes de la tablette | fait | `1ce0c1fb3c` | `BarreProjet`, `EtapePanneaux`, `EtapeToit.toitVide` : 827 verts dans `atelier/coque` |
| Q3 ACAL1286, 35 contre 33 contrôles | liste donnée ; **question au fondateur** | aucun | relevé à 1440 × 900 |
| Q4 ACAL1917, phrases de la bande (L93K-1917-1, -2) | fait | `5cd00f9e9e`, `5807306638` | `ComparerModules.test.jsx` « L93K-1917 … » : rouge sans le code, deux mutants rouges, 24 verts |
| Q5 ACAL1836, cotes du relevé (L93K-1836-1) | fait | `5d75d03c7f` | `ReleveVisite.test.jsx`, deux cas : mutant rouge, 96 verts |
| Q5 bandeau de 772 et avis du téléphone | fait, **sans test automatique** (CSS seule) | `77b499cec7` | mesures ci-dessous |
| Q6 ACAL1833, les deux états | « Voir les valeurs » **obtenu à l'écran** ; « Conforme » **pas obtenu ici**, conditions établies | aucun code | relevé ci-dessous |

### Q1 — mutants rejoués

`VueClient.jsx`, attente remplacée par le plan (repli du Suspense) : `× ACAL1837 — le chunk de l'atelier tarde…`, `Unable to find an element by: [data-testid="client-attente"]`, 1 failed / 102 skipped. Le jumeau de `HabillageClient.jsx` : 1 failed / 2 passed. Code remis, verts. « Simulation partielle » et « Estimation de la pose » (D-ACAL-88) sont gardées.

### Q2 — planches

- 0 libellé manquant : Main, ToitSombre, Panneaux, Resultats, Documents, Liste, Presentation, TelephoneClient, Telephone, Tablette. Ces planches précèdent Q3 à Q5 : **à rejouer sur la tête finale**.
- Electrique manque « entrée B » ; Schema manque « entrée A », « entrée B », « Chaîne 1 · entrée A », « Chaîne 2 · entrée B ». L'écran, la page client et le schéma écrivent le numéro servi (1, 2). Aucune décision trouvée : je n'ai pas inventé de raison, la planche reste rouge.
- DemarrageRapide et ResultatsIncomplet : état non atteint par le banc sur ma base (le geste est en Q6).
- Commandes maquette / réel : Main 35 / 35, Panneaux 26 / 31, Electrique 27 / 27, Schema 21 / 18, Tablette 22 / 21.
- Organes du schéma : le rôle remplace le calibre brut (« protège de la foudre »), le calibre reste au survol. La fiche devis et la page client gardent leurs calibres.

### Q3 — tablette et ACAL1286

- 1180 × 820 : 23 commandes visibles, 22 hors curseur du soleil. Sur 773, 25 − 3 = 22 est **un calcul** : ce dossier n'existe pas ici.
- ACAL1286 : 35 contrôles à 1440 × 900, 7 tailles de texte, 7 cibles sous 44 px. La maquette v2 en porte 35 elle aussi : 33 est inatteignable en lui restant fidèle. Liste : calepinages, montrer au client, guidé, expert, générer le devis, toit, panneaux, électrique, résultats, documents, avancé, zoomer, dézoomer, remettre le nord en haut, plein écran, sélectionner, tracer un pan, ajouter un obstacle, mesurer, annuler, rétablir, plan, 3d, longueur, largeur, confirmer, je ne la connais pas, + ajouter, plat, 2 pans, 4 pans, en l, en t, tracé libre, poser les panneaux.
- Mutant « bouton visible » : ACAL478 rouge, « étape(s) du mode guidé au-dessus de leur base ». Code remis.
- Specs : `mesures-ecran` vertes (par morceaux), `calepinage-studio` 5 vertes ; `calepinage-parcours` : CAL221, CALX386, ACAL987, CALX130 vertes. **Rouges ou non jouées** :
  - `calepinage-parcours`, « Lot 90 Documents » (l. ~1075) attend « Prêt · PDF », l'écran dit « Panneaux non dessinés · PDF ». Changement voulu par ACAL1834 (`5065835e53`, `ad979c299d`) : à la session Documents.
  - `calepinage-perf` ACAL440 : 304 / 296 / 296 ms pour 200 (rendu sans carte graphique ; limite tracée 432).
  - `atelier-telephone`, `horizon-telephone` : WebKit absent ici, non jouées.

### Q4 — mesuré sur un dossier d'essai, 1440 × 900

Avant : bande de 110,5 px (« — pas pour cette pose » quand la carte dit ≈ 47 %) et 142 px (« — » quand elle dit ≈ 53 %). Après : 63,5 px, « ≈ 47 % » et « ≈ 53 % », comme les cartes. **À jouer** : changer de pose sans enregistrer, comparer la bande à la carte.

### Q5 — mesures

- Relevé à 390 px, toit étroit : cote de droite x 282 → 261, cote du dessus y 88 → 79. Toit de la maquette inchangé.
- Bandeau à deux lignes (772 reproduit en injectant les lignes) : bas de la seconde ligne 772 → 750 pour un pied à 764 ; 1366 × 768 : 637 → 631 pour 632.
- Avis du téléphone : 358 → 301 px, bord droit 317, pile « + / − » à x 333.

### Q6 — ACAL1833 : comment créer les deux états

**« Voir les valeurs », bouton or : obtenu ici.**
1. Avancé, réglages du module, vider « Poussière sur les panneaux ». Convient aussi tout réglage du socle ayant une valeur publiée.
2. Étape Résultats, « Relancer la simulation », attendre la fin.
3. L'écran dit alors « Plafond », « 10 étapes sur 11 », « 1 réglage vide », et la carte « Démarrage rapide » porte le bouton. Remettre 3 % après.

Pour le test, j'ai retiré le réglage **en base**, pas par l'écran des réglages : l'étape 1 est à vérifier par le relecteur.

**« Conforme » : il faut un résultat incomplet (ci-dessus) ET zéro point électrique à régler.** Le serveur ne montre qu'un motif à la fois ; je les ai levés un par un :

| Ordre | Ce qui bloque | Où le lever |
|---|---|---|
| 1 | rapport panneaux / onduleur sous 1,00 | onduleur plus petit ou plus de panneaux (moi : seuil baissé en base) |
| 2 | puissance souscrite | Électrique, Raccordement |
| 3 | cos φ **et sa source** ; sans la source, l'enregistrement ne lève pas le motif | même carte |
| 4 | tension nominale, 230 V en monophasé, 400 V en triphasé | même carte |
| 5 | **monophasé : aucune issue**, voir plus bas ; prendre un onduleur triphasé et 3 phases | carte Onduleur |
| 6 | courant d'entrée de l'onduleur au-dessus de celui du panneau | l'hybride 10 kW triphasé passe, le réseau 10 kW triphasé est refusé (17,6 A pour 13,5 A) |
| 7 | seuil de déséquilibre entre phases | réglages du module (moi : en base) |
| 8 | régime de neutre TT, TN ou IT | saisies électriques |
| 9 | début et pente de réduction à chaud | fiche de l'onduleur (moi : en base) |
| 10 | température d'air | servie par PVGIS seulement : **impossible ici et tant que PVGIS est en panne** |

Je me suis arrêté au dixième : d'autres motifs peuvent suivre. L'affichage est tenu par `PanneauProduction.test.jsx` (« Raccordement « Conforme » seulement si l'étape électrique est faite »), pas par une capture. Mes réglages et la fiche de l'onduleur sont remis comme avant.

**Pour cloud A.** En monophasé, la phrase « Branchement monophasé : pas de déséquilibre entre phases à vérifier » est servie « non vérifiable » (`raccordement.py`, `_verdict_desequilibre`) et compte comme un point à régler. Observé : une fois les motifs 1 à 4 levés, c'est le motif qui reste. Une maison en monophasé ne peut donc pas atteindre « Conforme ».

### Questions au fondateur

1. Entrées de l'onduleur : lettres A / B comme la maquette, ou numéros 1 / 2 comme partout dans l'ERP ?
2. ACAL1286 : accepter 35 contrôles, le compte de la maquette v2 elle-même, au lieu de 33 ?

## Poussées précédentes

**Fait à cette poussée : ACAL1347, ACAL890, ACAL1426 (images prêtes, à ranger par toi).** Déjà poussés : ACAL2181 (`678d415492`), ACAL1917 et `onglets:341` (`e0706d4f0a`), Q6 (en entier, `973545ce8c`), Y1, Y2, X1, X2, Q2, Q3, M1, M5, T4, T5. Ne prends pas `8bbe5e813c` seul : il portait 3 tests rouges, corrigés par `0343938ecd`.

**À l'étape Documents**, reçue par l'autre session : `939024d87d` y touche déjà, dans la feuille 56 (bandeau sur une ligne, place de l'avis « Le serveur met plus de temps… »). Je n'y touche plus ; à garder ou à remplacer. T6 lui revient.

## Dernière poussée : fusion du lot, M2, M3 et la barre du haut

| Sujet | Fait | Preuve |
|---|---|---|
| Fusion de `lot94/fiches-relecteurs` | `calepinage-perf.spec.js` : la charge vient de K3 seule (`suivreCharge`), le saut « non jugé » est gardé, mon « image seule » et son message aussi | spec rejouée : 280 ms, image seule 89 ms, charge 4,05 sur 4 : ACAL440 rouge ici (attendu, sans carte graphique) ; bas de gamme et sonde verts |
| Test rouge **sur la branche du lot** | « L93F-7 : le refus nomme « Quantité » » attendait la phrase d'ACAL935, la phrase générale de L93F-5 la recouvrait. La phrase propre à « Quantité » gagne | `atelier` + `BoutonDevis.test.jsx` : 1 868 verts |
| « Montrer au client » glissait de 10 à 58 px | corrigé : la case garde la largeur du bouton qu'elle remplace | relevé image par image, 1280 et 1440, deux dossiers : x 580 et 740 du début à la fin, et au passage à Résultats |
| Motif coupé à 1280 | corrigé : « Aucun panneau posé » entier sur une ligne ; la suite en info-bulle et au lecteur d'écran | boîte 114 × 16 (texte de 78 px dans 47 avant) ; entier à 1440 |
| M2, « ? » isolé (1836) | corrigé : à côté du titre « Mesures » | carte de la pente à y 505 avec et sans « ? » |
| M2, panneaux qui disparaissent à 12,5 | corrigé : à 5 % près, le plan et ses panneaux restent | capture, dossier d'un pan de 12,4 m |
| M2, hors ligne | corrigé : fond (238, 242, 253), texte (36, 48, 107) ; nom sur deux lignes, en-tête toujours de 58 px | mesuré à 390 × 844, hors ligne |
| M2, vue du ciel absente sur 853 | **cause non vérifiée sur ta pile**. Elle demande une clé MapTiler servie par `ventes/roof-config/` et une page ouverte en ligne ; à vérifier d'abord. Sans elle, le schéma dessine maintenant le sol, les tuiles et les coins. La vue déjà chargée reste hors ligne | test ; l'image réelle n'est PAS vue ici (réseau refusé) |
| M3, en-tête de 853 (1302) | déjà réglé par `fc2a5cbf69`, après la tête jugée | simulé avec « 22/12/2026 à 10:08 » et un devis bloqué : une ligne, sous-titre entier. Pas joué sur 853 |
| M3, bandeau à deux lignes | corrigé à Résultats seulement : 5 px d'air, 46 px de haut | mesuré ; Documents intact |
| M3, « % » de 16 px | corrigé : 18 px | test |
| M3, pied à y 797 (814) et arrivée à 683 (688) | **laissé** : le pied porte « Production sur la durée : la fiche du module ne porte pas sa dégradation », et la carte « 4 points électriques restent à régler ». La maquette n'a pas ces deux lignes ; les ôter cacherait une donnée absente | capture |
| M3, rail de 82 px avec « N à régler » | **laissé** : la maquette ne dessine pas de point à régler | capture |

- **ACAL1426** : la barre du haut a changé, les images du passage 52322151585 sont donc **périmées**. Ne les range pas : je relance le workflow sur la tête finale.
- **Reste** : une simulation d'un autre jour (« 22/12/2026 à 10:08 ») est plus large que la case ; en arrivant à Résultats, « Montrer au client » glisse encore d'environ 50 px.
- **À jouer par le relecteur** : 1297, 1230 et 853 à 1280 et 1440, chargement complet, l'œil sur « Montrer au client » ; `/calepinage/<n>/releve` à 390 × 844, couper le réseau, taper 12,5.

## Les quatre tâches : clause du « fini quand » → preuve

| Tâche | Clause | Preuve | État |
|---|---|---|---|
| ACAL1917 | les deux cartes disent panneaux, kWc et % à l'ouverture et après un rechargement | cas `PA2.3-ACAL1917-deux-cartes`, rouge puis PASS (section plus bas) | fini |
| ACAL1426 | la spec existe et couvre liste, atelier, production, documents, clair et sombre | `calepinage-visuel.spec.js`, 8 cas | tenue |
| ACAL1426 | ses 8 images sont rangées | générées sur le runner, passage 52322151585, **pas rangées** : à faire par toi | **reste une commande** |
| ACAL1347 | sous 200 ms, OU la cause écrite avec la mesure | 232 / 256 / 280 ms au repos ; cause mesurée ci-dessous | fini par la seconde issue |
| ACAL890 | la limite est un nombre lu d'un fichier daté et non tapé | `calepinage-perf.limite.json`, daté 27/12/2026, commit `bd0221b063` ; spec rejouée verte | fini |

### ACAL1426 : les 8 images

- Produites par le workflow `calepinage-visuel-images.yml`, lancé à la main sur `e0706d4f0a` : https://github.com/taqinor/taqinor-os/actions/runs/52322151585, terminé en succès. Ses étapes vertes : génération, « Compter les images (8 attendues) », seconde passe sans mise à jour (images stables).
- Je ne les ai **ni rangées ni regardées** : le réseau de ma machine refuse l'hébergement des artefacts GitHub. À la racine du dépôt :

```bash
gh run download 52322151585 -R taqinor/taqinor-os -n calepinage-visuel-images -D .
```

  L'archive porte l'arborescence du dépôt (`frontend/e2e/calepinage-visuel.spec.js-snapshots/`). **Périmées depuis, voir plus haut.** Un changement visible venu de l'autre session (Documents) périme les siennes : relancer alors le workflow.
- Test du test, ici, avec des images locales jetées ensuite : écran identique, 4 verts ; fond de la carte de la liste changé, rouge, « 30971 pixels (ratio 0.04 of all image pixels) are different ».
- **À jouer par le relecteur** : regarder les 8 images avant de les commiter.

### ACAL1347 : glissé de 500 modules, la cause est le rendu sans carte graphique

Commande : `npx playwright test e2e/calepinage-perf.spec.js -g "ACAL440: glissé" --project=setup --project=chromium --workers=1 --retries=0 --trace off`, trois fois, charge 0,85 avant la première :

```
pire interaction, médiane de 3 (232 / 232 / 264 ; image seule 85 ms, rendu « … SwiftShader driver ») = 232 ms (banc : charge 2.49 sur 4 cœurs)
pire interaction, médiane de 3 (288 / 256 / 256 ; image seule 84 ms, rendu « … SwiftShader driver ») = 256 ms (banc : charge 3.25 sur 4 cœurs)
pire interaction, médiane de 3 (304 / 280 / 264 ; image seule 87 ms, rendu « … SwiftShader driver ») = 280 ms (banc : charge 3.53 sur 4 cœurs)
```

- **Une image de la carte, sans aucun geste, coûte déjà 84 à 87 ms** : la 3D est dessinée par le processeur (SwiftShader). Une interaction attend l'image en cours puis la suivante : environ 170 ms. Au relâchement, le code du produit prend 25 à 50 ms de plus (Event Timing, `mouseup`). Dans une image : environ 40 ms de calques de la carte, 25 ms de scène 3D, 15 ms de page. Aucun calque ne pèse à lui seul.
- **NON mesuré : un poste avec carte graphique.** Je ne peux pas dire que le glissé passe sous 200 ms chez un commercial.
- **Un défaut du produit trouvé et corrigé** : à chaque mouvement du glissé, l'écran remesurait tout son placement, 6 à 11 ms par image, parce que la bulle de survol était « recachée » à l'identique. Test rouge puis vert : `BandeauxCoque.test.jsx`, « ACAL1347 — pendant un glissé… ». Le gain ne se voit pas sur la médiane ici, il est plus petit que le bruit du banc.
- La spec écrit maintenant le temps d'une image seule et le moteur de rendu à côté de la mesure, et sous Windows « charge non mesurable » au lieu de « 0.00 ». Le plafond ne change pas, le cas ACAL440 reste donc **rouge ici** en local.
- **À jouer par le relecteur** : la même commande ; lire « image seule » et « rendu » sur la ligne `[ACAL440]`.

### ACAL890 : trois tailles, rejouées sans `CAL_PERF_ECRIRE`

```
Atelier 2000 modules — médiane de 3 (320 / 320 / 296) = 320 ms    (limite du fichier : 560)
Atelier 5000 modules — médiane de 3 (456 / 547 / 472) = 472 ms    (limite du fichier : 912)
Atelier 10000 modules — médiane de 3 (544 / 680 / 472) = 544 ms   (limite du fichier : 1152)
3 passed (3.8m)
```

- La limite publiée est `limite_modules: 5000`, écrite par la spec (« la plus grande taille sous 500 ms »). Le procès-verbal est dans le même fichier : passes, banc, charge avant et après, date, commit.
- **À jouer par le relecteur** : `npx playwright test e2e/calepinage-perf.spec.js -g ACAL890 …`.

## ACAL2181 : le cas « appui, arrivée du motif, relâchement »

Dans le cas « ACAL2181 : le motif ne déplace pas Guidé | Expert » de `calepinage-onglets.spec.js`, en premier, à 1440 et 1280 px, sur le dossier sans panneau : `page.route` retient `GET calepinages/<id>/` (la réponse qui amène le motif) ; « Expert » mesuré ; `mouse.down` ; réponse libérée ; motif attendu ; « Expert » mesuré de nouveau (1 px au plus) ; `mouse.up` ; l'atelier est en Expert. Le relevé à chaque image reste derrière.

Commande, depuis `frontend` : `npx playwright test e2e/calepinage-onglets.spec.js -g "ACAL2181" --project=setup --project=chromium --workers=1 --retries=0 --trace off`.

**ROUGE sur l'ancien placement** : écran construit au commit `2e693b5947` (juste avant `a5847ead7d`, première correction du bandeau), même spec :

```
Running 2 tests using 1 worker
  ✓  1 [setup] › e2e/auth.setup.js:9:1 › authenticate (3.2s)
  ✘  2 [chromium] › e2e/calepinage-onglets.spec.js:248:1 › ACAL2181 : le motif ne déplace pas Guidé | Expert (3.2s)
  1) [chromium] › e2e/calepinage-onglets.spec.js:248:1 › ACAL2181 : le motif ne déplace pas Guidé | Expert 
    Error: « Expert » à 1440 px : 1189 avant le motif, 936 après
    expect(received).toBeLessThanOrEqual(expected)
    Expected: <= 1
    Received:    253.49749755859375
      275 |     const apres = await expert.boundingBox()
      276 |     await page.mouse.up()
    > 277 |     expect(Math.abs(apres.x - avant.x), `« Expert » à ${largeur} px : ${Math.round(avant.x)} avant le motif, ${Math.round(apres.x)} après`).toBeLessThanOrEqual(1)
          |                                                                                                                                             ^
      278 |     await expect(page.locator('.cal-coque[data-expert="1"]'), 'le clic commencé avant le motif passe en Expert').toBeVisible()
      279 |     await barre.getByRole('button', { name: 'Guidé' }).click()
      280 |     await page.unroute(detail)
        at /home/user/taqinor-os/frontend/e2e/calepinage-onglets.spec.js:277:141
    test-results/calepinage-onglets-ACAL218-10f25-ne-déplace-pas-Guidé-Expert-chromium/test-failed-1.png
  1 failed
    [chromium] › e2e/calepinage-onglets.spec.js:248:1 › ACAL2181 : le motif ne déplace pas Guidé | Expert 
  1 passed (8.0s)
```

**VERT sur ma tête**, `--repeat-each=5` (produit de `e0706d4f0a`, seule la spec change ensuite) :

```
Running 6 tests using 1 worker
  ✓  1 [setup] › e2e/auth.setup.js:9:1 › authenticate (3.3s)
  ✓  2 [chromium] › e2e/calepinage-onglets.spec.js:248:1 › ACAL2181 : le motif ne déplace pas Guidé | Expert (24.3s)
  ✓  3 [chromium] › e2e/calepinage-onglets.spec.js:248:1 › ACAL2181 : le motif ne déplace pas Guidé | Expert (25.8s)
  ✓  4 [chromium] › e2e/calepinage-onglets.spec.js:248:1 › ACAL2181 : le motif ne déplace pas Guidé | Expert (20.4s)
  ✓  5 [chromium] › e2e/calepinage-onglets.spec.js:248:1 › ACAL2181 : le motif ne déplace pas Guidé | Expert (21.1s)
  ✓  6 [chromium] › e2e/calepinage-onglets.spec.js:248:1 › ACAL2181 : le motif ne déplace pas Guidé | Expert (21.6s)
  6 passed (2.0m)
```

## ACAL1917 : les deux cartes de l'étape Panneaux

« Fini quand les deux cartes de l'étape Panneaux disent panneaux, kWc et % de la consommation à l'ouverture et après un rechargement. »

**Cause.** Une pose « Le plus » enregistrée, simulée et rechargée produit plus que la consommation de l'année : la carte écrivait alors « dépasse la consommation » À LA PLACE de « ≈ 52 % ». La mention de la maquette reste à droite du titre, le pourcentage se lit maintenant avec les chiffres.

| Moment (toit plat 12 × 8 m, module 710 W, facture au lead) | Couvrir la facture | Le plus de panneaux |
|---|---|---|
| à l'ouverture, dossier simulé | 16 · 11,36 kWc · 48 % | 27 · 19,17 kWc · 52 % |
| après un rechargement | 16 · 11,36 kWc · 48 % | 27 · 19,17 kWc · 52 % |
| « Le plus » choisi | 16 · 11,36 kWc · 48 % | 27 · 19,17 kWc · 52 % |
| enregistré, simulé, rechargé | 16 · 11,36 kWc · 48 % | 27 · 19,17 kWc · **52 %** (absent avant) |

- Lignes imprimées par le cas e2e `PA2.3-ACAL1917-deux-cartes` (`acal10.spec.js`), rouge avant (« cal-panneaux-option-max : part »), PASS après. Commande : `ACAL10_TACHES=ACAL1917 E2E_ACCEPTATION=1 E2E_PROXY=1 E2E_DJANGO_EXEC="…" npx playwright test e2e/acceptation/acal10.spec.js -g ACAL1917 --project=setup --project=acceptation --workers=1 --trace off`.
- Test unitaire : `EtapePanneaux.test.jsx`, « puce : production PUBLIÉE fraîche et complète », rouge puis vert ; dossier `coque/etapes` : 571 verts.
- Tant que la simulation d'une pose n'existe pas, la carte dit ce qu'elle attend, sans % (D-ACAL-393). La météo est la série 2020 du dépôt : aucun appel à PVGIS. Dossier neuf jetable, pas le 2049.
- **À jouer par le relecteur** : un dossier avec facture ; choisir « Le plus de panneaux », enregistrer, attendre la simulation, recharger. Les deux cartes portent leurs trois chiffres.

## ACAL1839 : `calepinage-onglets.spec.js:341`, c'est le test, pas le produit

Mesuré ici : la feuille réserve 320 px. Ce qui n'est pas rempli absorbe une partie des 160 px que le test ajoute : la feuille monte de 105 px ici, de 39 chez le relecteur, selon la hauteur de ses chiffres. La carte ne change pas de taille dans les deux cas. Je n'ai pas baissé le seuil à 20, il resterait lié aux données : le test ajoute 400 px, ce qui mène toujours la feuille à sa hauteur la plus grande (y 438 → 94). Vert 3 fois sur 3 ici ; **pas rejoué chez le relecteur**.

## ACAL2181 : `BarreProjet.test.jsx`, bloc « CALX387 … », inchangé et vert

Sha testé : `973545ce8c` (arbre propre, tête poussée). Commande, depuis `frontend` :
`npx vitest run src/features/calepinage/atelier/coque/BarreProjet.test.jsx --reporter=verbose` (code de sortie 0)

```
 ✓ src/features/calepinage/atelier/coque/BarreProjet.test.jsx > BarreProjet — R26-6 : le bandeau ne déborde jamais > CALX387 : un motif au repos ne chasse pas Guidé | Expert > au bureau (plancher posé) : aucun menu « Plus », « Expert » reste dans le bandeau 18ms
 ✓ src/features/calepinage/atelier/coque/BarreProjet.test.jsx > BarreProjet — R26-6 : le bandeau ne déborde jamais > CALX387 : un motif au repos ne chasse pas Guidé | Expert > sans plancher (sous 1 024 px) : le repli est celui d’avant 22ms

 Test Files  1 passed (1)
      Tests  117 passed (117)
   Start at  14:58:35
   Duration  8.20s (transform 3.40s, setup 105ms, import 2.54s, tests 4.95s, environment 488ms)
```

117 tests : 117 verts, 0 rouge. **Inchangé** : le bloc « CALX387 : un motif au repos ne chasse pas Guidé | Expert » (36 lignes) est identique à celui de la base commune avec `main` (`diff` vide). Le reste du fichier a changé dans `fc2a5cbf69` et `570ca11416`.

## Y1, ACAL1286 : « Devis bloqué » dans le bandeau

- **Produit.** En Guidé, au bureau, le motif est un texte : le rail dit déjà quelle étape est à régler, et y mène. Le lien était la 36e commande. En Expert et à la tablette, il reste.
- **Motif jamais coupé.** Le bandeau dit le premier point et combien d'autres (« … et 2 autres »), la liste entière est en info-bulle. Mesuré à 1280 et 1440 px avec le plus long motif : il tient (3 lignes à 1280, 2 à 1440), bandeau toujours à 56 px.
- Test : `BarreProjet.test.jsx`, 117 verts. **PAS rejoué** : le cas de la ligne 1972 de `mesures-ecran` avec un point bloquant sur ta pile ; ici je n'ai mesuré que le bandeau.
- **Phrase corrigée proposée pour la tâche** : « la base de mesures de l'étape Toit compte au plus 34 contrôles (limite ratifiée, D-ACAL-291 ; plafond de la maquette v2 : 35) et 7 tailles de texte (D-ACAL-306) » ; « six specs » devient « cinq specs » ; la phrase du lot 41 (« pas ratifiées ») est à retirer.

## Y2, ACAL1287 : les deux specs passent, 28 verts sur 28 (6,7 min)

Commande : `E2E_ACCEPTATION=1 E2E_PROXY=1 E2E_DJANGO_EXEC="…" npx playwright test e2e/acceptation/acal.spec.js e2e/acceptation/acal10.spec.js --project=setup --project=acceptation --workers=1 --trace off`. État de départ ici : 14 verts, 14 rouges. Après ce passage, une seule ligne a encore changé (garde d'ACAL431, page quittée avant la réponse), rejouée 12 fois de suite : 12 verts.

| Point | Ce qui a changé |
|---|---|
| (a) P6.3 | `demo_resp` conçoit le dossier, `demo_admin` décide |
| (b) rapport d'étude en 409 | la spec désigne le matériel et lance la simulation du serveur avant le PDF |
| (c) « Affiner ma consommation » | étape Panneaux, mode Expert. Elle rechargeait aussi avant la fin de l'enregistrement : le produit demandait à raison « quitter la page ? » ; elle attend « Enregistré à … » |
| (d) sorties de l'ERP | toute requête du navigateur vers un autre hôte reçoit une réponse simulée (imagerie, tuiles) ; la recherche du bâtiment est servie par son contrat ; la simulation lancée par la spec rejoue la météo 2020 conservée au dépôt. **Limite** : le serveur, lui, tente encore PVGIS de lui-même après un enregistrement (calcul automatique) ; je ne peux pas l'intercepter depuis la spec |
| (e) étapes qui exigent le shell | voir dessous |
| (f) ACAL402 | **défaut du test, établi** : « Déplacer les panneaux » est une commande du mode Expert, absente en Guidé. La spec la cherchait en Guidé et ne passait que si le panneau ne débordait pas. Elle passe en Expert et déroule à la molette jusqu'à la commande |
| Instables trouvés en rejouant | ACAL421 effaçait son dossier pendant une lecture ; ACAL431 lisait « immobile » à un instant : les deux attendent la vraie condition |

ACAL401 : « panneaux et kWc changent en moins de 2 s » a échoué une fois au départ, puis mesuré à 1,96 s ici. Seuil non touché ; il reste juste sur une machine chargée.

**Étapes qui exigent le shell, et comment les prouver sans.** `acal10` : toutes. `acal`, huit :
- P1.1, P1.2, P1.1-atelier, P1.1-devis-design, P2.5 : le point et le contour du toit d'un lead n'ont pas de route. Une commande jouée une fois par l'orchestrateur prépare UN lead d'essai, son numéro donné à la spec.
- P2.5+P6.4+P7.6 : le lien vers le devis. « Générer le devis » par l'API crée ce lien ; à essayer à la place de `lier_devis`.
- P5.5 : la redevance du compteur n'a pas de route. Réglage posé une fois par l'orchestrateur sur la société d'essai.
- P5.1+P6.2+P8.1 : la simulation. `simuler/` par l'API suffit dès que PVGIS répond ; sinon, la commande de la spec.

## Q6 : la page ne se fige plus sur 200 × 200 m

Dossier d'essai local de 200 × 200 m, ouverture, profileur allumé (il alourdit un peu) :

| | Avant | Après |
|---|---|---|
| Plus long moment où l'écran ne répond pas | 28 à 31 s | 2,4 s, une fois (premier rendu), puis moins de 0,3 s |

- **Trois causes, trois remèdes.** Le pavage d'un grand pan est plus rapide ; la comparaison des poses était calculée deux fois (estimée, puis affinée) et ne pave plus qu'une fois ; au-delà de 1 000 m², elle se fait par tranches de 16 ms et l'écran reste utilisable. Pendant ce temps le tableau dit « Comparaison des poses en cours… », et l'optimum d'un autre contour n'est jamais montré. Sur ce toit, 8 s entre ce message et le tableau (mode Expert).
- **Mêmes poses.** Six toits (dont un en L et un de 12 382 panneaux) : tableaux identiques à l'octet avant et après. Solveur : 252 combinaisons de toit, d'obstacles, de verrous et de réglages, résultats identiques.
- Tests : `matrix.test.ts`, « L94 (Q6) » (mêmes chiffres, contour changé entre deux tranches, rien de pavé deux fois) ; deux tests du lot 65 vident maintenant la mémoire avant chaque mesure, sinon ils compareraient 0 à 0.
- **Non mesuré** : un geste (sommet déplacé, réglage changé) sur ce même toit ; il passe par le même chemin. 2,4 s restent au-dessus des 500 ms d'ACAL890, sur un toit de 12 000 panneaux (la limite dite est 5 000).

## X1 et X2, maison absente sous WebKit (L93G-26) : corrigé selon la cause du relecteur, à rejouer sous WebKit

Cause établie par le relecteur (`L93G-1839-cause.md`) : la taille interne de la toile change après son premier dessin, et le WebKit d'essai ne l'affiche plus.

- **X1, taille constante.** Au téléphone debout, la carte garde une hauteur fixe (464 sur 844, celle de la maquette ; 260 au moins). La feuille remplit le reste et, plus haute, monte PAR-DESSUS la carte. Mesuré ici, Chromium : 780 × 928 de la création à la fin sur 1222, 1710 et 1950 (avant : 904 ou 1062 selon les chiffres). La maison ne saute plus à leur arrivée. Test « L94 X1 » : rouge sans la règle (531 → 359), vert avec.
- **X1, rotation.** Le changement est inévitable. Une page ne peut pas savoir si l'écran suit : sous WebKit seulement, le contexte est donc refait UNE fois, 0,6 s après la dernière taille, par le chemin de reprise existant. Joué ici dans Chromium avec l'identité d'un iPhone : une reconstruction par rotation, maison revenue en 0,9 s environ, deux rotations de suite. Test « L94 (X1) » dans `cadrageToit.test.ts`.
- **X2.** Commentaires et rapport corrigés : la lecture des pixels dit que la maison est PEINTE, jamais qu'elle est affichée. Le contrôle reste pour ce qu'il voit.
- **PAS vérifié** : ni WebKit (absent ici), ni un vrai iPhone. À rejouer : 751, 20 ouvertures, puis une rotation aller et retour (`sonde-webkit-1839.mjs`, `toitPct` lu sur la photo de l'écran).
- Vu en passant : téléphone couché (844 × 390), le bas de la maison est coupé après la rotation ; la vue garde son cadrage. Pas corrigé.

## URGENCE PR 1801 : les 4 rouges de `apps/web` sont corrigés (commit « site public : les 4 rouges de la PR 1801 »)

Les quatre étaient des défauts du PRODUIT, aucun test existant n'a été ajusté.

- **Tracé public (3 tests).** Mon « coin double » jugeait à l'écran seulement (14 px). Sur une carte dézoomée, 14 px font des mètres (3,5 m au zoom 18, 7 m au zoom 17) : deux vrais coins voisins étaient avalés. Désormais il faut AUSSI être à moins de 1,5 m du coin déjà posé.
- **Visionneuse publique (1 test).** Ma relecture du style prenait « la carte accepte la couche » pour la preuve que le style est revenu. Or MapLibre crée un style VIDE et accepte : la maison sur du vide, sans repli. Désormais le fond doit être là (`getStyle()` rend des calques) ; sinon le repli part au bout de 5 s, comme avant.
- Deux gardes ajoutées, rouges sur l'ancien code (avec les 4 autres : 6 rouges), vertes ensuite.
- `cd apps/web && npx vitest run` : `Test Files 366 passed (366)`, `Tests 11775 passed (11775)`.

## LOT 94 — points faits (tenu à chaque poussée)

| Point | État |
|---|---|
| **Q1** maison absente au téléphone | **fait dans Chromium ; à rejouer sous WebKit, absent de mon installation** (détail ci-dessous) |
| Q4 pied de façade coupé après un glissé | fait, `fd7dd0499b` |
| N1 réglages, pans tenus | fait, `01c04dff8e` |
| M4 teintes, ombre, faîte (ACAL1838/1839) | `0a49a0aa58`, `1eab733c0c` ; T2 le reprend |
| Contrôle « encore en chargement » du banc (ACAL1806) | fait, `62d97665f7` ; planches à rejouer et à regarder en dernier |
| L3, L4, L6 | faits, `2e693b5947`, `a5847ead7d`, `6b81da9ba1` |
| **W1** coin double au tracé | fait : un appui sur la pastille d’un coin déjà posé (14 px d’écran, la même tolérance que la fermeture sur le premier coin) n’ajoute rien, au doigt comme à la souris, et l’écran le dit. Test « L94 (W1) » rouge (3 sommets) puis vert. **La spec tactile iPhone 13 WebKit n’est pas jouée ici (navigateur absent).** Pour cloud A : fusionner aussi les sommets consécutifs confondus au serveur, pour les documents déjà enregistrés ou les autres entrées |
| **T2** maison de la vue client | fait : (1) l’ombre suit la crête réelle de la colline (17 relevés) au lieu de s’arrêter à sa partie la plus basse : elle touche le pied du mur à gauche et à droite, et ne monte pas sur le ciel (vu ici sur un pan et deux pans, bureau et téléphone ; 853 n’existe pas ici) ; (2) un pan vu à moins de 5° ne montre plus ses panneaux par la tranche, donc plus de filet ni de tirets au faîte : **non reproduit ici, à rejouer sur 853** ; (3) façade et pignon s’assombrissent vers le pied, dans le rapport de la maquette (234,225,207 vers 224,213,190). Trois tests rouges puis verts. (4) **Non corrigé, à inscrire** : coin du toit à 2 px sous le conseil sur 773 et 977. La maison y remplit déjà la hauteur (3 px au-dessus de la feuille) et la règle des 80 % de largeur interdit de la réduire (essayé : 0,895 donne 78 %, test rouge) |
| **V1** « Chaleur des panneaux » | fait : la ligne dit la raison enregistrée (« La météo ne donne pas la température de l’air (relancez la simulation ou déposez un fichier météo). ») et « Déposer un fichier météo » ouvre l’onglet Séries sur la case du fichier. Les deux blocs absents (Indice, Années basses) portent le même geste, le compteur dit « 1 à régler ». Au passage, la case du fichier ne venait pas à l’écran (y 1098 sur 900) : elle y est (y 740). Test « B26 / L92M (M8) » étendu, rouge puis vert ; 600 tests verts |
| **V2** « Renseigner » le rendement selon l’éclairement | fait : la fiche s’ouvre sur le bloc de la courbe, curseur sur « Ajouter un point » (y 434 sur 900 ici, 2 659 avant). Test « L94 (V2) » rouge puis vert ; 836 tests verts |
| **V3** « Régler » sous le refus « Quantité » | fait : le lien dit « Corriger la quantité dans le devis » et ouvre le devis en modification sur la ligne que le refus nomme, curseur dans « Qté » (vu sur un devis d’essai : y 456 sur 900). Trois tests rouges puis verts |
| **V4** réponse à « Resynchroniser le devis » hors écran | fait : la carte vient à l’écran dès qu’elle paraît. Mesuré avec un refus « Quantité » servi par banc : Guidé 392 à 870, Expert 123 à 849, sur 900. Test rouge puis vert |
| **V5** module remis dans sa propre chaîne | fait : l’écran n’envoyait que le module touché, le serveur comptait donc une chaîne de 1. Les chaînes touchées (quittée et rejointe) partent maintenant entières. Test « L94 (V5, ACAL853) » rouge puis vert. Effet voulu : les autres modules de ces chaînes sont rangés comme « affectation manuelle » |
| **V6** 27,89 et 27,88 kWc | fait, la cause était à l’écran : 39 × 0,715 additionnés valent 27,884999…, arrondis à 27,88 ; l’en-tête lit 27,885. Le résidu est retiré avant l’arrondi, et un demi-centième pile n’est plus un écart. Test rouge puis vert ; un vrai centième d’écart reste dit |
| **Q5** « produit-1041 » dans un refus | fait : le module est dit par son nom du document ; sans nom connu, « le module de ce pan ». Test rouge puis vert |
| **L93F-5, L93F-6** | faits : sous un refus, la carte dit « rien ne sera écrit tant que le point ci-dessous n’est pas réglé » ; la ligne qui propose « Resynchroniser le devis » dit pourquoi le bouton est désactivé (« Choisissez d’abord une variante retenue. »). Tests rouges puis verts |
| **W2** bascule Guidé, Expert | fait : cas « ACAL2181 : le motif ne déplace pas Guidé \| Expert » écrit dans `calepinage-onglets.spec.js`, position relevée à chaque image, clic compris, dossier vide et dossier posé, 1440 et 1280. Rouge sur l’écran d’avant (Expert 1189 puis 1144), vert ensuite. Le bouton du bandeau garde la largeur de « Générer le devis » : il dessine « Resynchroniser », le nom entier reste lu et dans l’info-bulle |
| **W3** « Montrer au client », « Enregistrer le calepinage » | fait : le motif se pose dans l’espace libre, à gauche de tous les boutons ; position inchangée à son arrivée (742 et 923 à 1440, 582 et 763 à 1280). Reste 9 px quand « Enregistrer le calepinage » devient « Enregistré le … », texte plus court, sans lien avec le motif |
| **W4** coin du toit sous « Plein écran » | fait : en Expert, la boussole et « Plein écran » sont au bord gauche, le zoom au bord droit ; le cadrage ne les comptait pas. Marges mesurées à 1440 × 900 : 68 px à gauche, 70 à droite. Test rouge avant (0 et 0). Le glissé perdu lui-même n’a pas été reproduit ici : à rejouer sur ton dossier 1233 |
| **W5** image de Documents | fait, à confirmer chez toi : la spec attend « Proposé par le calcul » (120 s au plus) avant toute capture ; sinon elle continue et le dit dans son compte rendu. Ici le calcul du lead ne finit jamais (PVGIS en panne) : seule la voie « pas fini » est jouée (capture de la liste verte), l’autre ne l’est pas |
| **W6** annexe technique ignorée | rien à changer à l’écran : `DevisPdfDialog.jsx` ne propose pas cette case, et aucun fichier de `frontend/` n’envoie `include_annexe_technique` (recherche faite). La demande venait d’un appel direct au serveur : c’est à lui de la refuser en le disant → cloud A |
| **T3** plan de pose sans panneaux | **cause trouvée, au serveur (cloud A)** : le PDF lui-même est vide de panneaux, l’écran le montre fidèlement. `services/planche.py::coins_du_module` ne dessine un rectangle que si `geometry.panelOrientation` est enregistré ; un calepinage plus ancien ne l’a pas, chaque panneau n’est alors qu’un point. Prouvé ici sur 1222, même symptôme : 0 rectangle sur 12 tel quel, 12 sur 12 avec la clé ajoutée en mémoire (la clé est à contrôler sur 772, 752 et 981, absents ici). La vue 3D, elle, déduit la pose des écarts entre panneaux (`viewerFullModel.ts::inferPanelPose`). À faire par cloud A : la même déduction dans la planche et le DXF, et, quand elle est impossible, le publier sur la pièce `plan_pose` de `documents/` pour que la carte ne dise plus « Prêt · PDF » ; ne plus demander d’« ouvrir et enregistrer » un dossier en lecture seule. L’écran suivra dès que ce champ existe |
| **T1** carte des contrôles sans défilement | fait : quand elle déborde, la carte se resserre par paliers (groupes repliés sur une rangée, « Le devis portera » sur une ligne, puis détails sur une ligne, entiers en info-bulle). Mesuré ici sur 1222, contrôles servis par le banc : 6 à 9 points dont 2 bloquants, cadre 740 et 796 → 0 px (746 / 740 avant à 6 points) ; 7 points, devis lié, cadre 680 → 0 px. 752, 853 et 981 n'existent pas ici. Limite : 9 points + devis lié + cadre 680 déborde encore de 53 px. Test : « Rejeu 20 » |
| T4, boutons « Régler » collés | fait : 36 px peints, 9 px entre deux, cible de 44 px gardée. Le bandeau de 981 / 984 reste à faire |
| **M1** (ACAL1835, 1312), avis à la tablette | fait : l’avis se pose au-dessus de la carte, entre le rail et le panneau ; rail et panneau gardent y 92 (vus à 160). Mesuré à 1180, 1280 et 1440. Brouillon : une rangée au lieu de 168 px. Pastille « …, dont 1 bloquant » : passe à la ligne, 15 px du bord au moins. Icônes du rail 24, zoom 50 × 99, sélecteur 149 px et 14 px, titre y 146. 23e commande de 853 : le bouton d’un avis ; D-ACAL-285 compte sur un état propre, rien à retirer |
| **T4** bandeau de 981 et 984 | fait : à Résultats et Documents, l’alerte qui bloque parle seule sur une ligne de 40 px (44 au doigt), les avis simples attendent « En savoir plus ». Mesuré avec les deux alertes reproduites dans la page, tes dossiers n’existent pas ici |
| **T5** (ACAL1833) | fait : chiffre, « kWh », pilule (28 px) et espace des milliers aux positions de la maquette (92, 61, 137 px du haut de la carte, au pixel). « 1 valeur vide » devient « 1 à régler » quand le geste est « Choisir le panneau ». « Choisir le panneau » et « Déposer un fichier météo » restent : « Remplir » mentirait, il n’y a pas de champ à remplir. À inscrire au registre |
| **T6** (ACAL1834) | l’avis N2 : voir Q3. Chaîne 2 violette dans la vignette, orange dans le plan : la vignette suit la maquette v2, le plan suit la palette choisie par le fondateur ; je ne touche ni à l’une ni à l’autre, décision à écrire. « Schéma électrique » une seconde avant « Plan de pose » : PAS fait |
| **Q2** cylindre vert | fait : un voisin (arbre, immeuble) n’est plus dessiné dans la vue client de l’ERP, son ombre reste sur le toit ; atelier et lien de confiance inchangés |
| **Q3** (N2) avis « Le serveur met plus de temps… » | fait : à Résultats il tient dans la bande du pied, à gauche du bouton or (1280, 1440, 1920) ; à Documents au bas de la feuille d’aperçu (1440, 1920). À 1280 à Documents il peut encore toucher « Aperçu » tant que la feuille n’est pas chargée |
| **M5** double espace | fait |
| **X1, X2** maison absente sous WebKit | fait, à rejouer sous WebKit : voir en tête |
| **Y1** (ACAL1286) | fait, voir en tête |
| **Y2** (ACAL1287) | fait, 28 verts sur 28, voir en tête |
| **Q6** | fait |
| M2, M3, M6 | à faire (T6 : autre session) |

### Q1 — cause
- **Établi (journal instrumenté).** L'ERP utilise MapLibre 6.4.1. Si une erreur est levée pendant un mouvement de caméra, sa file d'images n'est jamais rouverte : toutes les images suivantes échouent (« Attempting to run(), but is already running »). Le pré et les chiffres restent, la maison ne vient plus, sans message.
- **L'erreur de départ vue ici** : `cotesAretes.ts` réglait la visibilité des cotes à chaque changement de pente, donc aussi pendant que le style de la carte était remplacé (« Style is not done loading »). Aucune perte de contexte n'est nécessaire : ma reprise précédente ne pouvait pas le couvrir.
- **Deuxième cause établie** : contexte perdu juste avant le `load` de la carte ; Three.js levait et l'ouverture s'arrêtait.
- **Non prouvé** : que ce soit la même erreur sous WebKit sur 751, 853 et 977. Le symptôme correspond (absence définitive, sans message).

### Q1 — correctif
1. Les écouteurs de mouvement et les tâches d'image sont isolés : une erreur est écrite en console, l'image suivante vient.
2. La vue client lit les pixels là où est le toit. Rendue mais pas peinte : surface rétablie, puis couche reposée, puis « Réessayer » (environ 10 s). « Prête » exige la maison VUE.
3. `window.__calSceneGl.journal` dit ce que la scène a vécu : à relever si une ouverture manque encore.

### Q1 — mesures (Chromium, 390 × 844, rendu logiciel)
| Essai | Avant | Après |
|---|---|---|
| Test « L94: vue client au téléphone — vingt ouvertures », une sur deux reçoit une erreur d'écouteur | **10 maisons sur 20** (les 10 absentes sont celles qui reçoivent l'erreur) | **20 sur 20** |
| Contexte perdu à un instant tiré au hasard dans les 1,5 s | 16 maisons sur 27 (mesuré avec la vérification des pixels mais sans l’isolement des erreurs) | 24 sur 24 |
| Sans rien provoquer | 12 sur 12 : l'absence spontanée n'est PAS reproduite ici | 10 sur 10 (contrôle fait avant le dernier correctif) |

Commande WebKit : `npx playwright test e2e/calepinage-parcours.spec.js -g "L94:" --project=calepinage-webkit --workers=1`.

## ROUGES CI CORRIGÉS : `3e59653af3` + `664a6fdb63` (rejeux 19 et 20), `9c67d5c6de` (`map.once`). Tête à prendre : `664a6fdb63`

1. **`calepinage-parcours.spec.js` entier, sur `3e59653af3` : 10 verts, 5 rouges** : CAL221 (l. 168), CALX130 (349), CALX386 (635), ACAL987 (797), ACAL1641 (1524). Les cinq sont rouges aussi sur `27d361f4d6` (dernier commit commun avec la PR), même pile. Mon témoin est `27d361f4d6`, PAS `dc87928015`, que je n'ai pas rejoué. Quatre échouent sur la même erreur dans les deux cas ; ACAL987 a 24 lignes au lieu de 20 (l'écart n'est pas étudié). CALX130 s'arrêtait plus tôt sur ma tête : course du test avec le recadrage d'ouverture (zoom 12 après le saut à 20), corrigée dans `55bfcc296a` (test seul) ; elle échoue maintenant à `#rp9-finish`, comme le témoin. Elle est sautée quand le serveur ne publie aucune clé de carte.
2. **Rejeux 19 et 20 : 3 passages sur 3 verts** (6 sur 6), et verts dans le fichier entier. Cause : mon `7703506ec7` (28/12, 03 h 27) donnait 69 px à CHAQUE ligne à régler. Reproduit à l'identique avant correction (-62 et -149,1). L'air de la maquette ne vaut plus que pour trois points au plus ; au-delà, les cotes d'avant. Aucun seuil de ces rejeux touché.
3. **`apps/web`, suite entière sur `3e59653af3` : 11 768 verts, 2 rouges sur 11 770** (`seo-dist`, `seo-pages`), `userJourneyPro11` vert. Les deux rouges venaient de mon `dist` local, qui contenait l'article de blog en brouillon ; après `npm run build` propre, ces fichiers et `userJourneyPro11` : 204 sur 204. Pour `map.once` : corrigé dans le PRODUIT (`on('remove')` au lieu de `once`, une ligne), déjà poussé avant ta demande ; la doublure n'est donc pas nécessaire et n'a pas été ajoutée.
4. **Front : eslint 0 erreur (`55bfcc296a`), tests node 4807 verts, 0 rouge (`664a6fdb63`).** La suite vitest entière TOURNE encore : aucun compte à donner, « PRÊT À JUGER » n'est pas écrit.
5. **Mon erreur : `3e59653af3` est parti avec une garde rouge** (`themeAtelier.test.mjs`, « ACAL1725 (lot 50) ») ; j'avais lu le résultat d'un contrôle précédent. `664a6fdb63` remet dans ce test les cotes serrées d'avant `7703506ec7` et y ajoute celles de l'air. Ne prends pas `3e59653af3` seul.
6. **R42-8 et ACAL2143 : verts chez moi**, 126 sur 126 sur `664a6fdb63`, depuis la racine comme depuis `frontend/`. Ce sont deux tests qui chargent un paquet à l'exécution (`lightningcss`, `jsdom`) : regarde d'abord si ton arbre d'assemblage a son `node_modules` complet. Hypothèse, non vérifiée sur ton poste ; envoie-moi le message d'erreur si ce n'est pas ça.

**PRÊT À REJOUER : ACAL1833, ACAL1834, ACAL1307, ACAL1726, ACAL1835, ACAL1312, ACAL1836, ACAL1837, ACAL1838, ACAL1302, ACAL1314** (points 0 à 6, H1 à H8).

« PRÊT À JUGER » n'est PAS encore écrit : la suite entière + lint n'ont pas fini sur cette tête (dernière complète : `82ed627df2`).

## Réponse à chaque écart des fiches des relecteurs

« Vu » = mesuré ici à l'écran, Chromium, pile locale. Les dossiers 751, 752, 772, 773, 853, 907, 977, 981 et 984 n'existent pas ici : tout est à revoir sur eux.

### ACAL1833 (`c7a64ca086`)
| Écart | Réponse |
|---|---|
| 1. Bandeau de 96 px, même cause dite plusieurs fois | corrigé : 40 px, une ligne ; panneau retiré du catalogue dit une seule fois |
| 2. « 1 perte » mais 13 cases vides | corrigé : les cases vides sont les pertes manquantes ; les étapes facultatives vides sont comptées à part |
| 3. Première rangée grise | corrigé |
| 4. « 1 à renseigner » | corrigé : « N valeurs vides » (pas « réglages » : certaines sont des mesures) |
| 5. « Saisir mes mesures » | corrigé : « Remplir … ». Bouton or absent : pas un écart, aucune valeur publiée à montrer |
| 6. Hauteur de la carte droite | pas un écart : elle suit le nombre de pertes du dossier |
| 7. « kWh » +5 px, pilule | corrigé (ligne de base égale à la maquette) |
| 8. Halo, liseré | corrigé |
| 9. « N à régler » du rail | pas un écart : dessiné par la maquette Documents |
| 10. « Guidé / Expert », « Devis bloqué » | pas un écart : commandes communes à toutes les étapes. Retour 44 px : cible tactile |
| Avis « Le serveur met plus de temps » sur « Années basses » (907) | non traité, non reproduit ici |

### ACAL1834, ACAL1307, ACAL1726 (`7703506ec7`, `7fdc8cd7a5`, `11b937d3fc`)
| Écart | Réponse |
|---|---|
| 1. « Modèle de page » au lieu de la vraie première page | corrigé : l'écran n'abandonne plus après 15 s, il dit l'attente ou l'échec. Que ce soit LA cause sur 773 est probable, pas prouvé |
| 2. Lignes de 44 à 54 px | corrigé : 69 px, 12 px d'air |
| 3. Titres en Noto Sans | corrigé : `bd762d05de` (groupes), `7703506ec7` (cartes) |
| 4. Contrôles bons repliés | pas un écart : ACAL1725 |
| 5. Pastille sur deux lignes | corrigé : une ligne, 22 px |
| 6. Titre, bouton or, note | corrigé : titre y 110, bouton y 810 ; note y 803 (807 sur la maquette : 4 px restants, elle tient sur deux lignes) |
| 7. Badge | couleur : jeton commun ; texte plus long voulu, il dit le nombre de bloquants |
| 8. Descriptions des cartes | première corrigée. « avec la section de chaque câble » NON mis : le PDF ne l'écrit que si des longueurs existent, et rien ne le dit à l'écran (voir Pour cloud A) |
| 9. Textes en plus | « Voir les autres (Expert) » retiré, « Plan de câblage » limité à la pièce choisie (`7fdc8cd7a5`). « Renseigner le facteur d'émission » : D-ACAL-374. « Le devis portera » : T4-X5-010 |
| 10. Bandeau qui pousse la page | corrigé : 40 px |
| 772, actions collées | corrigé : `11b937d3fc` |
| 853, deux boutons à deux états | corrigé : `11b937d3fc` |
| 772, 14,40 et 8,52 kWc | expliqué, voir plus bas ; aucun chiffre changé |

### ACAL1835 et ACAL1312 (`fbe05b5d5a`)
| Écart | Réponse |
|---|---|
| Note du module sur 4 lignes | corrigé, vu : une ligne « Panneau par défaut non retenu : pourquoi ? », la phrase servie au toucher |
| Date sur deux lignes | corrigé, vu : une ligne |
| Sous-titre coupé | corrigé, vu avec « 12 panneaux · 8,52 kWc · onduleur en recalcul » ; « Devis bloqué » tient en deux mots, avec le même lien |
| « non tracé », 61 × 16 | pas un écart : la cible déborde la boîte de 14 px en haut et en bas (`c26243defb`), soit 44 px. Lu dans la feuille, NON remesuré à l'écran |
| « Pose actuelle », « ≈ 53 % », « 710 Wc », « Sens de pose », « Marge gardée » | voulus : ACAL1298 pour le premier ; décision à écrire par l'orchestrateur pour les autres |

### ACAL1836 (`17dfd5e44d`, `191c9f0ccb`, `af9459a221`)
| Écart | Réponse |
|---|---|
| 1. Vue du ciel | codé (`17dfd5e44d`), vu seulement avec des tuiles simulées : MapTiler est refusé ici. Hors ligne ou sans clé, le schéma reste |
| 2. Couleurs de « Hors ligne » | corrigé, vu : rgb(243,227,168) et rgb(111,84,7) |
| 3. Encadré bleu | corrigé, vu : deux lignes (38 px) ; le contenu défile jusqu'au-dessus. **Texte différent de l'ordre, exprès** : avant « Terminer le relevé », une mesure ne part PAS au retour du réseau. L'écran dit alors « 2 photos et 1 mesure gardées sur ce téléphone. « Terminer le relevé » enregistre la mesure. », et « Elles partiront dès le retour du réseau. » une fois le relevé terminé |
| 4. Étiquettes « · à envoyer » | corrigé, vu : le genre sur une ligne, une flèche d'envoi en haut de la vignette ; « à envoyer » reste lu par un lecteur d'écran |
| 5, 6. Obstacles, Notes de terrain, phrase des cotes | voulus (`52127f186c`, `68aa5905e3`) ; décision à écrire |
| 7. Puce de longueur | corrigé, vu : 161,88 pour « 12,4 m » |
| Message anglais | corrigé : « La photo n'a pas pu être gardée sur ce téléphone : reprenez-la, ou choisissez-en une autre. » L'échec WebKit lui-même n'est pas reproduit (WebKit absent ici) |

### ACAL1837 et ACAL1838 (`d1916ca6a1`, `1e15376081`)
| Écart | Réponse |
|---|---|
| « Casablanca » seul à deux pans | corrigé par `1e15376081`, absent du code servi au relecteur |
| « Les montants figurent dans le devis » trop tôt | corrigé : seulement une fois le devis trouvé |
| Date qui change pendant le chargement | corrigé : 21 juin, 12 h dès l'ouverture |
| Puce « pan sud » seule | corrigé |
| Maison trop large à deux pans | corrigé : cadre de la maquette |
| Couleurs de la mention et des libellés, halo | corrigé |
| Conseil à x 614 | voulu : mieux centré |
| Dessin de la maison, cheminée | ACAL1839 |

### « Expert » cliqué pendant le chargement (CALX387, file de fusion)
- **Tests : corrigé** (`27d361f4d6`). Aide commune `frontend/e2e/calepinage-bandeau.js::passerEnExpert` : elle attend le motif du devis dans le bandeau, clique, vérifie `data-expert="1"`. Posée dans `calepinage-onglets.spec.js` et `calepinage-mesures-hauteurs.spec.js` (« Lot 69 (b) »). Rejeu : `--repeat-each=5`, 5 passés (7,7 à 9,2 s) ; « Lot 69 (b) » passé une fois.
- **Autres clics « Expert » : non exposés.** Sur trois ouvertures de dossiers avec panneaux (1280 et 1440), le bouton ne bouge pas : aucun motif n'arrive. Une exception, corrigée aussi : CALX130 (`calepinage-parcours.spec.js`) clique sur un dossier vide ; il est sauté en CI, sans carte servie, et n'est pas rejoué ici.
- **Produit : non corrigé, pour le lot 94.** Le défaut est réel : dossier sans panneau, « Expert » passe de x = 1189 à 935 à 1440 de large, environ 0,2 s après son apparition (1280 : 1029, 775, puis 891). Mettre la phrase avant « Guidé | Expert » fixerait le bouton, mais elle quitterait le bouton du devis qu'elle explique (R41-12, figé par `BarreProjet.test.jsx`) ; réserver sa place laisserait un vide de 254 px que la maquette n'a pas. À trancher : phrase à gauche, ou phrase montrée seulement au clic ou au survol.

### ACAL401 (point 3)
**Cause : défaut du produit.** Sur un dossier sans cible, « on pose ce qui tient » : 126 panneaux étaient dessinés, mais « − » restait grisé (`optimizer.ts` ne regardait que la cible, à zéro) et « + » repartait de zéro, donc laissait un seul panneau. Corrigé : les deux partent du nombre posé (`besoinRouvert.ts::departDuPas`) ; un devis lié sans ligne panneau et la page publique ne changent pas. Tests : « ACAL401 — pose enregistrée sans cible », deux cas dans `userJourneyPro11.suite.test.ts`, rouges avant. Rejoué à l'écran : 126 → 125 panneaux, 89,46 → 88,75 kWc. La fin de l'étape (« P50 … (simulation) ») reste rouge ici : la source météo est refusée.

### Décision à poser à Reda (H6) : « Dans la plage habituelle »
La maquette Résultats met ce repère vert à côté du chiffre de production ; aucune plage n'est servie aujourd'hui.
1. **Garder le repère, avec une source.** Le serveur fournit une plage de production par kWc et par ville, avec sa source ; l'écran dit « Dans la plage habituelle » ou « Hors de la plage habituelle », et la source au survol.
2. **Retirer le repère.** L'écran montre le chiffre et sa provenance, comme maintenant ; la maquette est amendée.
**Recommandation : 2.** Le chiffre vient déjà d'une simulation sur la météo du lieu ; un voyant vert de plus rassure sans rien vérifier.

### ACAL1314 (H3) et L93C-2 (H4)
| Écart | Réponse |
|---|---|
| « Casablanca » sans « · 2 pans » | corrigé par `1e15376081`, vu |
| Maison à deux pans, 387 px | corrigé par `d1916ca6a1`, vu : 346 px (342 sur la maquette) |
| Pied caché sous la feuille | `d1916ca6a1` ne suffisait pas : plancher de largeur de 84 à 82 % (`d5933bffad` + le commit suivant, à prendre ENSEMBLE : le premier seul a 3 tests rouges dans `cadrageToit.test.ts`). Vu à un pan : pied visible, 325 px. Des murs encore plus hauts que ceux d'ici passeront toujours un peu sous la feuille : la largeur reste au-dessus de 80 % |
| Cheminée, tirets du faîtage | ACAL1839 |
| Refus d'envoi, quatre lignes devant le client | corrigé (`961ec390a0`) : le bouton dit « Lien non parti », aucune ligne ajoutée. Au retour dans l'atelier, le vendeur lit le motif ; pour l'ombrage : « … Relancez-le à l'étape Panneaux, puis renvoyez le lien. » Le refus du serveur est inchangé. Testé, non vu sur un vrai refus 409 |

### L93C-1 (H5), le banc des maquettes (`21254366c5`)
Corrigé. Le banc attend la fin des squelettes, des zones en lecture et des statuts d'attente, sans délai fixe ; ce qui charge encore est écrit « NON ATTEINT » sur la planche. Une lecture échouée (« prend plus de temps que prévu ») comptait aussi comme atteinte : elle ne compte plus. Test : « L93C-1 » dans le spec.

### H8, présentation client vide sous WebKit
**WebKit non mesuré : il n'est pas installé ici.** Le spec est écrit et étiqueté `@webkit` (« L93: vue client — de l'ouverture à la maison… », `89c1056d07`) ; il écrit les durées au rapport du test et échoue si l'écran reste un instant sans attente ni maison. Sous Chromium, tuiles refusées : attente à 0,66 s, toile à 1,16 s, style à 1,39 s, couche de la maison à 1,75 s, maison à 2,40 s, aucun trou. L'état d'attente de la maquette existe donc déjà. À jouer chez vous : `npx playwright test e2e/calepinage-parcours.spec.js --project=calepinage-webkit -g "L93: vue client"`. L'étape la plus longue dira la cause.

### ACAL1302 (`4c2521f4be`)
| Écart | Réponse |
|---|---|
| Haut du tracé 378 → 407 | corrigé, vu : 407 |
| Janvier 189 → 180 | corrigé, vu : 180 |
| « Poussière » 512 → 505 | corrigé, vu : 505 ; premières et dernières lignes à 1,5 et 4,5 px |
| Pied des barres | corrigé |
| « Dans la plage habituelle » (H6) | non affiché : aucune plage sourcée n'est servie. **Décision à prendre** : servir une plage avec sa source (demandée à cloud A), ou retirer le repère de la maquette |
| 1002, note qui repousse les pertes | non traité |

Les étapes (a), (b) et (c) du spec « Lot 69 » passent avec ce code.

### ACAL1809
Jugée cochable par l'orchestrateur. ACAL1720 : voir sa fiche, rien de demandé à cloud B.

### 772 : d'où viennent 14,40 et 8,52 kWc
Pas une faute d'écran ; aucun chiffre changé. Contrôle `kwc_coherent` de `pret_a_envoyer.py` : 14,40 est la puissance écrite dans la conception à son dernier enregistrement (`roof_layout.result.kwc`), 8,52 est recalculée depuis la fiche des modules posés (12 × 710 W).

Le même couple existe ici sur 1222, et la cause y est établie : le banc `calepinage-maquettes.banc.js` sème le document d'exemple `roof_layout_v2.schema.json`, dont le résumé dit « 20 panneaux, 14,4 kWc » alors que 12 panneaux y sont dessinés. L'écart vient donc de la donnée d'essai. Que 772 soit semé de la même façon est très probable, à confirmer sur votre pile (`result` = 20 panneaux, 18771 kWh). Le document d'exemple est à cloud A.

## Où prendre le travail

- **Garde `check_test_determinism.py` : corrigée dans `cb2bd29dc1`**, tête contrôlée `962f66bafe`. Les attentes fixes de `calepinage-parcours.spec.js` sont remplacées par quatre moments du chargement attendus sur condition (toile posée, style chargé, couche de la maison ajoutée, vue prête). Scénario « L92M » rejoué ici : vert. Les quatre gardes demandées passent avant chaque poussée.
- **Suite `frontend` entière sur `1f37372cb2`** (copie séparée) : lint vert ; 18 671 tests verts, 0 test rouge ; 1 207 fichiers verts sur 1 208. Le fichier restant, `src/lib/maplibreDefault.test.js`, ne se charge pas dans la copie seulement (« Denied ID », `node_modules` en lien symbolique) ; il passe 3 sur 3 dans l'arbre principal.
- Depuis ce commit : tests ciblés et gardes verts à chaque poussée, suite entière PAS encore rejouée.

## Dernier rouge du lot 92 (PR #1792), le curseur de la fiche produit — `0c6eab5000`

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
| M1, M2, M4, contexte graphique perdu | fait : la maison revient, sinon l'échec est dit avec « Réessayer », au-dessus de la barre du soleil ; collines d'un bord à l'autre. NON PROUVÉ : que cette perte soit bien ce que le relecteur a vu sur WebKit (absent ici, joué sous Chromium) | `f0e6eef8b9`, `cb2bd29dc1` | `calepinage-parcours.spec.js` « L92M: vue client — contexte graphique perdu » |
| M3, porte coupée sur iPhone | tenu sur le 1222 (murs de 7,5 m, 390 × 844) : la feuille reste à y 426 sans devis (elle montait à 379), la porte est entière. Un coin de mur passe encore sous la feuille, choix du lot 90 (B23 : 80 % de la largeur). Les 977 et 992 n'existent pas ici, non rejoués | `235350b2f2`, `cb2bd29dc1` | `cadrageToit.test.ts` « B23 / B59 » |
| M5, M6 | fait : la note du toit en pente nomme le retrait et ses mètres ; « table de secours » | `459f8eb58f` | dans le commit |
| M10, ACAL1286 | fait : la bande d'avis suit son titre ; plein écran et boussole sous le zoom à la souris | `4c3bae662c` | `calepinage-mesures-ecran.spec.js` |

## Fidélité aux maquettes : la liste pour le relecteur

| Tâche | Tous les écarts de la fiche corrigés ? | Ce qui reste |
|---|---|---|
| ACAL1833 | non, 2 restes | bandes au-dessus des cartes quand le dossier en a ; « N à régler » du rail, +18 px |
| ACAL1834, 1726, 1307 | non, 6 restes | aperçu à deux pages ; anneau à environ 100 px à gauche ; textes en plus ; contrôles bons repliés ; titre 8 px plus haut ; bandeau de 68 px |
| ACAL1835 | non, 2 restes | « Pose actuelle » en plus ; « ≈ 53 % de la consommation » au lieu de « dépasse la consommation » |
| ACAL1836 | non, 2 restes | toit en schéma au lieu d'une vue du ciel ; « Obstacles » et « Notes » en plus |
| ACAL1837 | oui | rien de mesuré |
| ACAL1838 | oui sur le 1222 | rien de mesuré au-delà de 15 px |

Aucun des restes n'est un oubli de mise en page : ils viennent d'une décision, d'une donnée du dossier ou d'un texte ajouté par un autre lot. Les écarts en px sont dans les tableaux.

Mesures faites ici sous Chromium, sur les dossiers locaux 1222 et 1710. Le verdict FIDÈLE revient à un relecteur neuf.

### ACAL1837, vue client au téléphone (390 × 844) — `cb2bd29dc1`, `962f66bafe`

| Écart de la fiche | État |
|---|---|
| Feuille à y 379 sans devis | fermé : 426 |
| Soleil 304 → 318 | fermé |
| « Retour » 54 → 56 px | fermé (`067fe6a511`) : 16,770, 56 de haut |
| Valeurs du bas +3 px | fermé : y 633, libellés 667, mention 710, comme la maquette |
| Deux arbres | fermé : un seul |
| « Casablanca » seul à deux pans | fermé : « Casablanca · 2 pans », vu sur le 1710 au téléphone. **Changement voulu :** le test J1 interdisait toute mention ; il interdit toujours une direction incertaine |
| Maison (murs, fenêtres, débord, cheminée) | fermé pour la maison sans hauteur saisie ; une hauteur SAISIE est gardée, ses murs restent donc hauts |

### ACAL1838, vue client au bureau (1440 × 900) — `cb2bd29dc1`, `c1a353bd1c`

| Écart de la fiche | État |
|---|---|
| Soleil à 1090,150 | fermé |
| Maison 538 → 680 px | fermé sur le 1222 : environ 665 px |
| Arbre de droite, x 1046 | fermé |
| Ombre de la maison au sol | fermé : ombre douce au pied des murs. C'est un décor, elle ne suit pas le soleil |
| Carte héros : filet 407, valeurs 430, mention 514 | fermé : 408, 431, 515 |
| Curseur 291 → 251 | fermé : 251, 988 de large. En hiver, « 21 décembre » élargit la colonne de la date et le curseur recule d'autant |
| Blanc de la barre 0,90 → 0,88 | fermé |

### ACAL1836, relevé de visite (390 × 844) — `067fe6a511`

| Écart de la fiche | État |
|---|---|
| Carte pente et orientation 169 → 131 | fermé : 130. **Changement voulu :** la consigne de la boussole vient quand on touche « Boussole », plus avant |
| Rangée « Pente du toit », texte à 13 px du bord | fermé : 64 px, texte à 13 px |
| « Cotes reprises… » sur une ligne | fermé : « Cotes reprises du toit dessiné, jamais mesurées (vues de dessus). » |
| Blancs 0,88 et 0,92 | fermé |
| Cases 50 px, segments et photos −2 px | fermé : photos à y 293 |
| Puce de largeur à x 290 | fermé |
| Toit en schéma plat au lieu d'une vue du ciel | reste : décision |
| « Obstacles » et « Notes » en plus | reste : décision. Ils défilent au-dessus du pied |

« 22° · à confirmer » et la ligne « Valeur de départ du pan, jamais mesurée. » deviennent une seule ligne : « 22° · valeur de départ, à confirmer ».
`calepinage-atelier-telephone.spec.js` exige WebKit : NON JOUÉ ici.

### ACAL1834, ACAL1726, ACAL1307, étape Documents (1440 × 900) — `8c59fc4fd9`, `1676faaf26`

| Écart de la fiche | État |
|---|---|
| Vignettes 66 × 89 ; téléchargement centré ; cartes à y 138, 292, 442, 592, 742 | fermé |
| Ordre des groupes | fermé : ordre des étapes |
| « Prêt · PDF » jamais vu | fermé (`bd762d05de`) : vu en vert sur un dossier sans point bloquant, et prouvé par `calepinage-parcours.spec.js` « Lot 90: Documents » |
| Titres de groupe : mauvaise police | fermé (`bd762d05de`) : Hanken Grotesk |
| Contrôles bons repliés | reste : « Autres contrôles — 4 bons » se déplie (ACAL1725) |
| Titre et groupes à x 132 | fermé. Le titre reste 8 px plus haut que la maquette : la carte est compactée sous 960 px de haut (ACAL1725) |
| Pictogrammes « Aperçu » et « Télécharger » | fermé : ceux de la maquette |
| CO₂ sur une ligne | fermé |
| Anneau x 487 | reste, environ 385 : la pastille dit sa portée, « (toutes les étapes) » (D-ACAL-378) |
| Aperçu : deux pages couchées | reste : décidé au lot 74 (B74), ce sont les vraies pages |
| « Voir les autres (Expert) », « Plan de câblage », « Le devis portera », mentions de public | reste : question. Mon avis : garder « Le devis portera », retirer « Voir les autres (Expert) » |
| Bandeau d'avis : 68 px | reste |

### ACAL1835, étape Panneaux à la tablette (1180 × 820, au doigt) — `ece49396a6`, `593f27cd5c`

| Écart de la fiche | État |
|---|---|
| Rampe en sept teintes, légende et panneaux | fermé |
| Bande des chiffres 475 → 439 | fermé |
| Carte « Le plus de panneaux » 102 → 93 | fermé |
| Étapes 1 et 2 dorées | fermé |
| « conso. » → « consommation » | fermé |
| Note « Module de la conception… » | fermé : absente du 1222 |
| « Pose actuelle : 12 panneaux » ; « ≈ 53 % » au lieu de « dépasse la consommation » | reste : à inscrire comme voulu. Le pourcentage est servi, et 53 % ne dépasse rien |

### ACAL1833, Résultats incomplet

Mesuré ici à 1440 × 900 sur le 1222, avec un résultat incomplet servi par interception.

| Écart de la fiche | État (maquette → écran) |
|---|---|
| 1. Bandes au-dessus de la carte | sans bande, la carte est à y 88 comme la maquette. Un avis réel du dossier la descend toujours |
| 2. Carte de droite 546 px | fermé : 475 → 475 |
| 3. « Années basses » et « Indice » hors du premier écran | fermé : 305 → 305 et 135 → 133, à y 579 et 751 |
| 4. Pied collé de 83 px | fermé : retiré |
| 5. Rangées 72 px | fermé : 88 et 89 → 89 |
| 6. « Déjà sûr », tuiles, pilule | fermé : 289 → 291, 100 → 101, 28 → 28 |
| 7. « et 1 autre » en première rangée | fermé : la perte est nommée |
| 8. Deux encadrés pour la même cause | non rejoué : le dossier 984 n'existe pas ici |
| 9. Rail 82 px | reste : « N à régler », +18 px, décision |
| 10. Blanc du chiffre | non remesuré |

## ACAL1809 — ce que contient « Plus » à 1180 × 820, au doigt (rien changé)

| Étape | Dans « Plus » |
|---|---|
| Toit | Relevé, Montrer au client, Plein écran, Remettre le nord |
| Panneaux | les mêmes, et « Colorer selon l’ensoleillement » |
| Électrique | Relevé, Montrer au client, Plein écran, Remettre le nord |
| Résultats, Documents | Relevé, Montrer au client |

## Tâches ouvertes

| Tâche | Clause | Preuve |
|---|---|---|
| ACAL1286 | six specs vertes | `calepinage-mesures-ecran` : 44 passés sur `3bedc5db6e`, non rejouée depuis. `CAL_MESURES_ECRIRE=1` reste à l'orchestrateur |
| ACAL1346 | `calepinage_tactile` vert | NON PROUVÉ : 21 passés, 3 rouges sur machine chargée, dont ACAL988 au doigt ; à rejouer au repos et sous WebKit |
| ACAL1347 | moins de 200 ms, ou cause écrite | 248 ms pour 500 modules sur machine chargée (264 pour 2 000, 533 pour 5 000, 504 pour 10 000) : le temps ne suit pas le nombre de modules. La cause n'est pas établie |
| ACAL1426, ACAL384 | images de référence produites sur le runner | impossible ici : elles viennent d'un lancement manuel de la CI, que je ne fais pas |
| ACAL890 | — | déjà faite : `bfb51e6703` |
| ACAL1302 | trois tuiles, quatre avec l'écart PVGIS | déjà faite : `BandeauProvenanceProduction.acal.test.jsx` |

## ACAL1287 — `acal10.spec.js` et `acal.spec.js` joués ici

Premier passage : 27 étapes, 6 vertes, 21 rouges. Après correction des specs, les étapes rouges restent rouges ici, pour les raisons suivantes.

| Étapes | Raison du rouge |
|---|---|
| P1.1, P1.2, P1.1-atelier, P2.5, P2.3, P2.5+P6.4+P7.6, P3.1-cle, P4.6 | réseau : la seule faute relevée est l'imagerie MapTiler, refusée par le réseau de cette machine. À rejouer sur la pile de revue |
| P6.1, P6.3 | spec corrigée : le dossier d'essai n'avait pas de toit, et l'atelier renvoie alors toute adresse au Toit (lot 69). Il ne reste que la faute MapTiler |
| P6.3-devis | réécrite : le refus est maintenant connu avant l'envoi. Toutes ses vérifications passent ; elle reste rouge ICI pour la seule faute MapTiler |
| PA2.5-ACAL402 | **verte ici** |
| PA2.5-ACAL424 | réseau : tuiles OpenStreetMap refusées |
| PA2.5-ACAL421 | « Conception automatique » masquée ; dépend aussi d'Overpass, refusé ici |
| PA2.5-ACAL401 | « − » corrigé et rejoué (voir « ACAL401 »). Reste rouge : la simulation, source météo refusée ici |
| PA2.5-ACAL425 | spec corrigée (`d82ecccb92`) : son glissé ne saisissait pas le panneau |
| P5.1+P6.2+P8.1 | `rapport-etude.pdf` répond 409. Cause non établie |
| P5.5 | « Affiner ma consommation » absent de l'atelier. Cause non établie |
| PA2.5-ACAL459, 460, 472 | **vertes ici**. Cause prouvée : l'atelier ouvert relisait un dossier que la spec effaçait. 472 avait en plus une course dans l'attente du bouton d'enregistrement. Seules les specs changent |

Défaut trouvé au passage et corrigé : 126 panneaux dessinés, jamais enregistrés, et la barre refusait le devis avec « Aucun panneau posé ». Elle dit maintenant « Modifications non enregistrées ». Cause : pour un dossier dont aucune pose n'a été enregistrée, le serveur ne donne aucun compte, et l'écart avec la scène n'était pas vu. Test : `EtapeResultats.test.jsx` « O-1 », compte `null`. Non rejoué à l'écran.

## Pour cloud A

- Document d'exemple `roof_layout_v2.schema.json` : son `result` annonce 20 panneaux et 14,4 kWc pour 12 dessinés ; l'aligner fermerait l'écart vu sur 772.
- Pièce `plan_cablage` : servir un booléen « sections présentes » (texte de la carte, ACAL1834).
- Résultats : servir une plage habituelle SOURCÉE, ou décider de retirer le repère (ACAL1302).
- `couverture/?kwc=` et `cible-factures/` : servir production et consommation de chaque taille (ACAL1835).
- `legende_acces_solaire.json` (`stops_atelier`) et `rapport_ombrage.py::STOPS_LEGENDE` : aligner sur `#00224e #2a3f6d #575d6d #7d7c78 #a59c74 #d2c060 #fee838`.
- `production.par_pan` : servir la `cle` du pan ; liste : servir le nombre de points bloquants.
- « Chaleur des panneaux » `non_localisables` ; plage totale des pertes ; clé d'imagerie refusée ; réservation d'idempotence.

## Changements voulus à connaître

Groupes de Documents dans l'ordre des étapes ; progression dorée jusqu'à l'étape affichée ; sept teintes d'ensoleillement ; silhouette de la maison du client, aussi sur le lien public ; reprise du contexte graphique aussi dans l'atelier ; Résultats incomplet sans barre collée ; raison du blocage dite aussi à l'approbateur.

### Phrase corrigée proposée pour ACAL2181

Remplacer « il reste juste avant le bouton qu’il explique (R41-12) » par « il est rendu dans l’espace libre, à gauche de tous les boutons du bandeau ; la bascule garde sa place contre le bouton du devis ».

### Pour cloud A (L93F-7)

Sur un devis ENVOYÉ dont une quantité a été saisie à la main, `sync-devis` crée une version 2 qui garde l’écart. L’écran ne peut pas le savoir avant : l’aperçu d’un devis envoyé devrait servir le même `refus_confirmation` `quantite_a_corriger` que celui d’un brouillon. L’écran l’affichera sans changement.
