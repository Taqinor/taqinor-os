# Vérification des rejeux C1 et C2 (lot 19-c) — 2026-12-05

Vérificateur indépendant, en lecture seule. Sources relues :
- les traces `docs/audits/acceptation/ACAL/traces/2026-12-05/rejeu-C1.md` et `rejeu-C2.md` ;
- les captures, sorties `.out` et scripts `.mjs` de `C:/dev/taqinor-pile-revue/tmp/preuves/C1/` et `C2/` ;
- le texte des tâches dans `docs/plans/PLAN_AUDIT_CALEPINAGE.md` ;
- les rapports précédents `verification-preuves-lot17-g.md` et `lot17-j.md` ;
- le code de la branche courante.

Règle appliquée : D-ACAL-183 (`decisions.yml` l.6738, `preuve_ecran_plus_test_nomme`). Une tâche est COCHABLE si chaque clause du « fini quand » est vue à l'écran, avec une capture ET une valeur lue. Une clause qu'on ne peut pas rejouer à l'écran peut être couverte par un test nommé : j'ai vérifié qu'il existe (Grep du nom exact) et j'ai lu ses assertions.

**Aucun test n'a été lancé** (consigne : pas de suite de tests). Les tests cités ont été LUS, pas exécutés.

## Synthèse

| id | trace | verdict |
|---|---|---|
| ACAL725 | rejeu-C2.md | COCHABLE |
| ACAL529 | rejeu-C2.md | COCHABLE |
| ACAL593 | rejeu-C2.md | COCHABLE AVEC ÉCART (« le repère suit le recentrage », dans le Then et la Preuve en direct, n'est pas vu) |
| ACAL957 | rejeu-C1.md | COCHABLE |
| ACAL628 | rejeu-C2.md | EN ATTENTE de la réponse du fondateur sur le libellé (toutes les autres clauses sont vues) |
| ACAL466 | rejeu-C2.md | PAS COCHABLE (« Utiliser cette pente remplit le champ » : aucune trace conservée) |
| ACAL1900 | rejeu-C1.md | PAS COCHABLE |
| ACAL1661 | rejeu-C1.md | PAS COCHABLE (onglet Batterie non visité ; la tâche est `[ ]`, pas BLOCKED) |
| ACAL547 | rejeu-C1.md | PAS COCHABLE |
| ACAL470 | rejeu-C1.md | PAS COCHABLE |
| ACAL423 | rejeu-C1.md | PAS COCHABLE |
| ACAL442, ACAL574, ACAL520, ACAL515, ACAL1331, ACAL1345, ACAL2038, ACAL1741, ACAL874 | rejeu-C1.md | non rendues cochables par C1 (détail §B) |

Observations jugées :
- O-C2-1 « Aucun module posé à projeter » : **DÉFAUT RÉEL** dans le code.
- O-C1-1 curseur « Inclinaison fine » : pas un défaut au regard du texte d'ACAL520. Question au fondateur.
- O-C1-2 bandeau brouillon au téléphone : pas un défaut prouvé. Remarque optionnelle.

---

## A. Rejeu C2

### ACAL725 — COCHABLE

Fini quand (l.1222) : « un module marqué porte un liseré et la mention « optimiseur », l'enregistrement envoie `optimiseur: true` pour ces modules et le rechargement les retrouve marqués ».

| clause | preuve | verdict |
|---|---|---|
| Liseré et mention « optimiseur » | R8 l'a vu, et `lot17-j` §1 l'a validé (ACAL725_b.out « 2px solid », capture ACAL725_06, aria `— optimiseur`). Code : `AffectationChaines.jsx` l.686 `data-optimiseur={ligne.optimiseur === true ? 'oui' : 'non'}`. | vu (R8) |
| L'enregistrement envoie `optimiseur: true` | `C2/725c.out` `am_apres_save` : `{"module":"area-2#26",…,"optimiseur":true}`. Le geste est dans `t725c.mjs` : 3 modules choisis (clic, puis Maj+clic deux fois), `#cal234-optimiseur` = oui, `cal234-affecter`, `cal234-enregistrer`. | vu (C2) |
| Le rechargement les retrouve marqués | `725c.out` `reload1` : « 3 oui / 30 ». C'est le compte de `data-optimiseur === 'oui'` après une nouvelle ouverture. | vu (C2) |

Clauses du Then, hors du fini quand, que `lot17-j` avait laissées NON PROUVÉES :
- (a) « Relancer » efface les drapeaux : **vu**.
  - `725c.out` : `ecran_apres_relance` « 0 oui / 30 », message « Affectation automatique rétablie. », `am_apres_relance` `[]`, `reload2` « 0 oui / 30 ».
  - Captures relues : `725_01_confirmation.png` (« Confirmer : effacer l'affectation manuelle »), `725_02_apres_relance.png` (« Affectation automatique rétablie. », légende Chaîne 1 à 5 (6), aucun liseré) et `725_03_reload2.png`.
- (b) Simulation de l'étape `optimiseur` : couverte par des tests nommés, lus et non exécutés :
  - `test_acal_etape_optimiseur.py::test_deux_modules_sur_dix_a_99_pour_cent_retirent_0_20` (l.55). Assertions : `modules_equipes, modules == (2, 10)`, `perte_pct ≈ 2/10 × (100 − 99)`, `p_w == 4000 × 0,998`.
  - `::test_marque_sans_produit_omis_en_nommant_le_rendement` (l.126) : `motif_omission` contient `FicheTechnique.opt_rendement_pct`.
- « Non » ⇒ `false` : `AffectationChaines.test.jsx` l.625, « « non » envoie `false` ; « inchangé » sur un module sans drapeau n'envoie AUCUNE clé ». Assertions l.633-634. Côté serveur : `test_cal234_affectation_manuelle.py::test_le_drapeau_optimiseur_par_module_est_conserve` (l.118), avec `assertIs(… True)`, `assertIs(… False)`, `assertNotIn('optimiseur', …)`.

### ACAL529 — COCHABLE

Fini quand (l.1088) : « les 4 coins de calage reviennent sur leurs pixels à moins d'un pixel et l'image montre les modules du pan ».

| clause | preuve | verdict |
|---|---|---|
| 4 coins à moins d'un pixel | La clause est numérique : on ne peut pas la lire sur une capture. Test nommé : `frontend/src/features/calepinage/__tests__/photo_site_calage.test.jsx` l.292, « les 4 coins de calage tombent sur les 4 coins de l'image à 1 pixel près ; le centre au centre ». Assertions l.297-302 : `Math.abs(x − attendu) < 1` et `Math.abs(y − attendu) < 1` pour chacun des 4 coins, et le centre à moins d'1 px. Lu, non exécuté. | test nommé |
| L'image montre les modules du pan | Le calage est posé à la souris, par les 4 poignées (`p6.mjs` l.11-12), puis « Enregistrer le calage » donne « Calage enregistré. » (`529c.out`). À la réouverture : `apres_reload_non_cale` 0, et le bouton « Voir sur la photo » est présent ; il n'existe que si `photo.calage && nbModules > 0` (`PhotoSiteCalage.jsx` l.657). Captures relues : `529c_03_vue.png` (canvas avec la grille de modules, phrase « Les modules sont projetés comme si le toit était plat. ») et `529c_telecharge.png` (PNG 500 × 300, grille de 4 × 4 modules). | vu (C2) |

Ce qui change par rapport à `lot17-g` : le calage est maintenant posé par le geste, et non plus par `PATCH`.

Point de traçabilité : `529c.out` `"calage": null` ne prouve rien. La regex du script ne correspond pas au format `{coins: …}`. La preuve de persistance est la réouverture.

Cas « sans calage » : vu (`529a.out` `sans_calage` « Calez d'abord la photo sur la carte. »).

Cas « sans module » : test seulement (l.320-326). Voir aussi O-C2-1 : sur un document à module introuvable, ce message est FAUX.

### ACAL593 — COCHABLE AVEC ÉCART

Fini quand (l.1145) : « une ancre posée avec un rayon de 2 m revient à la réouverture du document avec son cercle de 2 m et son texte, et un rayon vide est refusé sous le champ ».

- Les clauses du fini quand ont été vues par R5. `lot17-g` l.20 : « Ancre, rayon refusé, réouverture : vus ».
- `lot17-g` l'avait mise NON COCHABLE parce que le recentrage était fait par l'API. C2 le fait par le geste :
  - `593.out` : `pin0` lat 33.5731, `src=undefined` ; `bandeau` 1, avec le texte « Le GPS du lead a été corrigé (≈ 1,1 km)… Recentrer sur le GPS du lead / Garder ce repère » ;
  - après le clic : `pin1` lat 33.5831, `src=lead` ; `bandeau_apres` 0 ;
  - captures `593_01_bandeau.png` (bandeau et deux boutons) et `593_02_apres.png` (bandeau absent).
- **Écart non vu.** Le Then dit « le point suit le recentrage de l'épingle (`CHEMINS_TRANSLATES`) » et la Preuve en direct dit « recentrer sur le lead : le repère suit ». `r2.mjs` ne lit pas `reperesChantier`, et rien ne dit que le 463 porte un repère.
- Geste manquant : sur une copie dont l'épingle est sans provenance, poser une ancre de 2 m, enregistrer, déplacer le GPS du lead de plus de 100 m, cliquer « Recentrer sur le GPS du lead », recharger, puis lire que les coordonnées de l'ancre dans `reperesChantier` ont été translatées du même écart que l'épingle, et capturer le cercle.

### ACAL628 — EN ATTENTE du fondateur

Fini quand (l.1162) : « l'utilisateur lit « 22 modules : trop haut, 1 177 V pour 1 000 V » au premier essai ».

Ce qui est vu :
- `628_05_verdict.png` : « ✕ Trop haut : 1 142 V — tension maximale absolue de l'onduleur (1 100 V) », un seul bloc rouge, trois « ✓ Conforme », « de 6 à 21 modules par chaîne » ;
- `628_01` : absent en Guidé ;
- `628_02` : replié en Expert (`628.out` `champsVisiblesAvantOuverture` false) ;
- `628_04` : chaque champ vide est désigné sous le champ ;
- `628b.out` : hauteur 44, police 14 px ;
- dernier essai gardé, avec `sessionStorage` `cal-controle-chaine-dernier` (`628_06_retour.png`).

Les chiffres 1 142 / 1 100 sont ceux des produits choisis, et non ceux du texte (1 177 / 1 000). C'est normal.

Le libellé « … pour … V » n'existe pas. ACAL1546 (`[x]`, l.1706) a écrit la forme lue (« Trop haut : 1 142 V »), mais aucune entrée de `decisions.yml` ne couvre ce libellé pour ACAL628. → Question Q1.

### ACAL466 — PAS COCHABLE

Fini quand (l.855) : « la route rend pente, azimut de pente, source et attribution, et « Utiliser cette pente » remplit le champ saisi ».

- **Pente, azimut, source et attribution : vu.** `466.out` : « 8.1 ° de pente, vers 302.3 ° », « Copernicus GLO-30 … », « Copernicus Digital Elevation Model (DEM) was accessed on 2026-12-05 … » ; capture `466_01_lecture.png`. La mention « Relief lu autour de l'épingle du site » est le repli prévu par `ModeTerrain.jsx` l.161-165.
- **« Utiliser cette pente » remplit le champ : NON PROUVÉ.** Trois faits :
  1. `466.out` `champ pente: rp9-pente-aide-pourcentage=,rp9-pente-aide-porteeM=,rp9-pente-aide-hauteurFaitageM=`. Le script (`t466.mjs`) cherche les `input` dont l'`id` contient « pente ». Il lit donc les champs d'aide de la pente du TOIT, vides. Le champ visé n'a pas d'id : c'est `data-testid="cal-terrain-penteTerrainDeg"` (`ModeTerrain.jsx` l.261).
  2. `md5sum 466_01_lecture.png 466_02_utilise.png` donne deux fois `6f56757699d1459a78608e1aae6c228b`. La capture « après Utiliser » est identique, octet pour octet, à celle d'avant le clic, et le champ n'y est pas visible.
  3. `t466d.mjs` n'écrit « avant/apres » que dans la console, sans `.out`. Sa capture passe par `getByTestId('cal-terrain-pente-mention')`, alors que cet élément porte un `id` et non un `data-testid` (`ModeTerrain.jsx` l.270). L'appel ne trouve rien, et `466_02` n'a pas été réécrite.
  
  La valeur « 8.1 » citée par la trace n'a donc laissé aucune trace vérifiable.
- Le test `ModeTerrain.test.jsx` l.111-113 prouve le remplissage (`cal-terrain-penteTerrainDeg` passe de `''` à `pente_deg`). Mais la clause se rejoue à l'écran, donc D-ACAL-183 exige l'écran.
- Geste manquant : après « Utiliser cette pente », lire la valeur de `[data-testid=cal-terrain-penteTerrainDeg]` (attendu 8.1), l'écrire dans un `.out`, et capturer le champ défilé dans la vue.
- Cas du refus : test `ModeTerrain.test.jsx` l.116, « relief illisible : le motif est dit, aucune pente n'est proposée ni écrite » (assertions l.122-123). Ce cas est hors du fini quand.

---

## B. Rejeu C1 : de chaque point aux tâches

### Point 1, pose écrasée → ACAL1900 PAS COCHABLE (ACAL1331 non concernée)

ACAL1900 (l.1620), fini quand : « un document à 16 panneaux pour une cible de 5 se rouvre à 16 (nombre et emplacements) et qu'« Enregistrer » sans geste n'écrit ni autre nombre ni autre empreinte, l'écart à la cible étant DIT ».

- **Vu : le nombre.** 430 relu à 30 en Guidé et en Expert, à côté de « Recommandé 4 ». `p1_430_*.out` `reload` : « 30 panneaux · 21,45 kWc ».
- **Pas vu :**
  - les emplacements ;
  - « Enregistrer » sans geste, puis l'empreinte relue (C1 n'a rien enregistré : trace l.4) ;
  - la phrase qui DIT l'écart.
- **Traçabilité.** La trace dit pour 429 Guidé : « Après rechargement : 30 (`p1_429_Guidé_reload.png`) ». Or `p1_429_Guidé.out` `{"lbl":"reload","hdr":"",…,"btn":1}` n'a pas d'en-tête, et la capture montre la page en chargement (« Calcul en cours », « Aucun panneau posé à retirer »). Les relectures 429 Expert, `a1b.mjs` et 430 donnent bien 30.
- Geste manquant : sur une copie à N posés pour une cible plus petite, rouvrir, cliquer « Enregistrer le calepinage » sans aucun geste, puis lire par l'API que le nombre de panneaux et l'`empreinte_document` sont inchangés (ou qu'aucune version n'est créée), capturer la phrase d'écart, et comparer les `cx`/`cy` de `zones[].geometry.panels` avant et après.
- ACAL1331 (l.1521) porte sur le calepinage 5 vierge, posé d'après la facture. C1 ne le joue pas.

### Point 2, faux brouillon → aucune tâche rendue cochable

- ACAL1916 est déjà `[x]`.
- ACAL1661 (`[ ]`, l.1750), fini quand : « l'ouverture puis la visite des onglets **Batterie**, Documents et Résultats laissent le bandeau sur « Enregistré à HH:MM » ». C1 a parcouru Toit, Panneaux, Électrique, Résultats, Documents (`p2.mjs`, trace l.24), mais **pas l'onglet Batterie**. La tâche n'est pas BLOCKED : il faut d'abord établir son statut de code.
- ACAL1345 (l.1511) : son fini quand est un test à trois pans. C1 ne la concerne pas.
- ACAL2038 (`[ ]`) exige un calepinage NEUF tiré de la facture. Non joué.
- Ce qui est vu (utile pour la suite) : `p2_430_apres_retrait.png` montre un vrai changement qui passe à « 29 panneaux · 20,74 kWc », « Modifications non enregistrées », bouton « Enregistrer le calepinage ».

### Point 3, cartes « Production visée » → ACAL547 et ACAL470 PAS COCHABLES

**ACAL547** (l.1109). Fini quand : « un toit plat dont une pose couvre le besoin affiche quatre cartes dont la première porte ce nombre et le mot « estimation », et qu'un toit qui n'atteint jamais le besoin dit le maximum mesuré ».
- Vu sur `p3_430_avant.png` : la première carte est « Couvre le besoin », avec « 4 panneaux · 2,86 kWc · 4 392 kWh/an » et « 4 panneaux suffisent (estimation : 101 % du besoin) à 30°, portrait ». Le clic pose 4 (`p3_430_apres.png`, en-tête « 4 panneaux · 2,86 kWc »).
- Pas vu :
  - le compte de QUATRE cartes : trois sont visibles (Couvre le besoin, Densité maximale, Est-Ouest dos à dos), la suite est sous le pli ;
  - la phrase du maximum (« Aucune pose ne couvre le besoin (estimation) : le toit donne au plus X % (N panneaux). », `cibleProduction.ts::phraseCouvertureMax` l.92).
- Geste manquant : faire défiler et capturer les 4 cartes ; sur un toit dont le besoin dépasse le maximum (une copie avec une grosse facture), capturer la phrase du maximum.

**ACAL470** (l.861). Fini quand : « taper un objectif dans « Production visée » règle « Panneaux nécessaires » sur le plus petit nombre dont l'énergie annuelle affichée atteint l'objectif, ou dit combien le toit peut donner ».
- Les phrases « 4 panneaux donnent 3 879 kWh/an (estimation). » (3000) et « 9 panneaux donnent 9 883 kWh/an (estimation). » (9000) sont citées par la trace. Mais **aucune capture ne les montre** : `p3c_430_3000.png` et `p3c_430_9000.png`, relues, montrent l'étape Électrique, sans zone « Production visée » ni « Panneaux nécessaires ». Seul l'en-tête passe à 4, puis à 9 panneaux.
- Le caractère minimal n'est pas montré à l'écran. Il est vrai par construction : `cibleProduction.ts::panneauxPourCible` l.29 calcule `ceil(objectif / kWh par panneau)`. Avec les chiffres cités, 3 × 969,75 = 2 909 < 3 000 et 8 × 1 098,1 = 8 785 < 9 000.
- Le cas plafonné (« dit combien le toit peut donner ») n'est pas joué.
- Geste manquant : capturer la zone « Production visée » avec « Panneaux nécessaires » = N et la phrase ; puis taper une cible au-dessus du maximum et capturer « Le toit donne au plus … ».

### Point 4, téléphone → ACAL957 COCHABLE ; ACAL423 PAS ; ACAL442 non concernée

**ACAL957** (l.1353). Fini quand : « au téléphone, la première ligne de la liste se voit sans défiler huit champs ».
- `p4_liste.png` (390 × 844, `p4.mjs` `start({vp:{width:390,height:844},touch:true})`), relue : il n'y a que la recherche « Client, ville ou lead » et deux icônes (colonnes, filtres). La première carte « Preuve-R13 E 1796481409053 Casablanca » est entière dans le premier écran.
- Le DOM le confirme (`LISTE` : `scrollWidth` 390 = `clientWidth` 390).
- Réserve : le moteur est l'émulation Playwright de `lib.mjs`, pas un iPhone 13 (Preuve en direct « rejouer T1-T1-023 : iPhone 13 »). Le fini quand ne nomme pas de moteur.

**ACAL423** (l.764). Fini quand : « une spec à 390 px ne mesure ni défilement horizontal ni cible plus petite » (que 44 px).
- La spec existe : `frontend/e2e/calepinage-atelier-telephone.spec.js` l.71, « ACAL423 : atelier à 390 px — pas de défilement horizontal, cibles ≥ 44 px ». Assertions l.83-97 : `scrollWidth − innerWidth ≤ 0`, et aucun `.rp9-host button, .rp9-host .rp9-chip` visible sous 44 px. Lue, **non exécutée**.
- C1 n'a mesuré que le défilement (390 = 390), et **aucune hauteur de cible**. La clause des cibles se rejoue à l'écran, donc la spec non exécutée ne suffit pas.
- Geste manquant : dans l'atelier 430 à 390 × 844, relever la hauteur de chaque bouton et puce visible de `.rp9-host` sur les étapes Toit, Panneaux et Électrique (même code que l.89-95 de la spec), l'écrire dans un `.out` et capturer. Ou bien lancer la spec et joindre sa sortie.

**ACAL442** (l.804). Son fini quand est statique : plus de classe L, et sortie de `PLAFOND`. Sa Preuve demande les onglets Pompage et Fiches en clair et en sombre. C1 ne montre que le panneau Pompage à 390, en clair (`p4_atelier_250.png`). C1 ne rend donc pas la tâche cochable.

### Point 5, pan verrouillé → aucune tâche rendue cochable

- C1 prouve une garde de pente et de face sur un pan VERROUILLÉ (`p5f_rp9-pitch-range.png` relue : « Zone 1 verrouillée — déverrouillez-la d'abord. », pente fine remise à 22°, 30 panneaux). Code : `roof-tool-pro11.ts` l.3662 `penteRefusee`, appelée l.3665, 3674, 3682, 3692, 3707 ; `panVerrouille.ts::refuserGestePente`.
- **ACAL520** (l.1097), fini quand : sommets, glissé et suppression refusent. La pente et la face n'y sont pas. C1 n'ajoute rien à ce fini quand.
- **ACAL574** (l.1128) porte sur un pan `existant: true`. La garde de C1 teste `pan.verrouille` (`panVerrouille.ts` l.9), pas `existant`. Non concernée.
- ACAL515 (pivoter le site) : non jouée.

### Point 6, phrases d'explication → ACAL1741 et ACAL874 PAS COCHABLES

- **ACAL1741** (l.1789), fini quand : « le « ? » du P90 lit « non publiée » et la phrase sous « Pourquoi ce chiffre ? » ne montre plus `FicheTechnique.degradation_annuelle_pct` ». C1 n'a ouvert ni le P90 ni « Pourquoi ce chiffre ? » sur la dégradation.
- **ACAL874** (l.1322), fini quand : « chacune porte un « ? » dont la phrase cite la valeur servie ». C1 n'a lu que des phrases « valeur non publiée ».

---

## C. Observations jugées

### O-C2-1 — « Aucun module posé à projeter » sur un document dont le module est introuvable : DÉFAUT RÉEL

- `apps/web/src/scripts/roofPro11/modulesGeo.ts::modulesDuDocument`, l.67-95. Son contrat : « module introuvable au catalogue ⇒ ce pan est rendu SANS quadrilatère, avec son motif ». Il pousse `{ panId, quads: [], motif: 'module « … » introuvable au catalogue du document' }` (l.90), ou `motif: 'dimensions du module non saisies'` (l.94).
- `frontend/src/features/calepinage/PhotoSiteCalage.jsx` l.393-394 ne garde que `nbModules = Σ quads.length`. Ensuite, l.652-656 : `photo.calage && nbModules === 0` affiche « Aucun module posé à projeter. ». Le `motif` n'est lu nulle part, et l'écran affirme une chose fausse alors que des modules sont posés.
- Il faut afficher le `motif` de chaque pan (« module « X » introuvable au catalogue du document »), et ne garder « Aucun module posé » que lorsqu'aucun pan n'a de panneau.
- **Code jumeau non mis à jour :** `frontend/src/features/calepinage/client/vueClient.helpers.js::planDessus` l.66 fait `flatMap((pan) => pan.quads…)`, lui aussi sans le motif. La vue client montrerait donc le pan sans modules, en silence.
- Limites de ma preuve :
  - Je n'ai pas vérifié en base que le 463 a bien `moduleId` `produit-1165` absent de `modules[]` : c'est ce que dit la trace.
  - La capture citée `529_03b_reouvert.png` montre le 463 à « 30 panneaux » avec la photo « (calée) », mais pas la phrase (le panneau de droite est défilé sur la carte de calage).
  - La lecture du code est sans ambiguïté sur le mécanisme.

### O-C1-1 — Curseur « Inclinaison fine » (`rp9-tilt-range`) sur une zone verrouillée : pas un défaut au regard du texte, question au fondateur

- `roof-tool-pro11.ts` l.3727-3743, `onTilt` : `pinned.add('tilt'); sel = { ...sel, tilt: v }; renderSelection()`, **sans** appel à `penteRefusee`. Les gestionnaires de pente et de face, eux, l'appellent (l.3665-3707). Le geste repose donc le pan verrouillé à une autre inclinaison : `p5e_rp9-tilt-range.png` montre « Inclinaison fine 29° », Est-Ouest, « Modifications non enregistrées ».
- ACAL520 ne vise que sommets, glissé et suppression, et l'en-tête de `panVerrouille.ts` y ajoute cotes et pivot. Le commit `f62d31289` a étendu la garde à « inclinaison et azimut » au sens pente et face du pan. Aucun texte ne range l'inclinaison des MODULES d'un toit plat sous le cadenas. → Q2.

### O-C1-2 — Bandeau « Brouillon d'un autre poste » au téléphone : pas un défaut prouvé

- `frontend/src/pages/ventes/ToitureDesign.jsx` l.1284-1314 : un bloc `p-4`, avec le titre, une phrase de 4 à 6 lignes et deux boutons `px-5 py-3`. Il n'a pas de variante réduite pour le téléphone. Sur `p4_atelier_430.png`, il occupe environ y = 125 à 405 sur 844 px.
- Le bandeau n'est pas bloquant (ACAL84), et il est né du propre geste de C1 sur le 430. Pour une session Playwright neuve, c'est bien « un autre poste » : le localStorage est vide.
- Aucun fini quand ne vise ce bandeau. Seul lien possible : ACAL1807 (BLOCKED, « à 390 × 664 étape Panneaux, la carte visible mesure ≥ 299 px sans pièce qui la couvre »). Ce cas n'a pas été mesuré avec le bandeau.

---

## D. Questions au fondateur

- **Q1 (ACAL628).** L'écran dit « Trop haut : 1 142 V — tension maximale absolue de l'onduleur (1 100 V) » au lieu de « … pour … V autorisés ». Acceptez-vous ce libellé (celui d'ACAL1546, déjà cochée) pour cocher ACAL628 ?
- **Q2 (cadenas).** Quand un pan est verrouillé, le curseur et les puces d'inclinaison des panneaux d'un toit plat doivent-ils aussi être refusés, comme la pente et la face ?

## E. Ce qui n'est pas couvert

- Aucun test n'a été exécuté. Ceux qui sont cités ont été lus.
- Pas de lecture en base : le `moduleId` du 463 et le `reperesChantier` du 463 n'ont pas été vérifiés.
- ACAL520 et ACAL442 ne sont pas jugées sur leurs propres preuves antérieures, seulement sur ce que C1 apporte.
- Le libellé d'ACAL520 (« Zone 1 verrouillée — déverrouillez-la ») et celui du plan (« Pan 1 verrouillé — déverrouillez-le ») divergent. ACAL1430 (nom par rang) et le commit `2727efb4f` semblent couvrir cet écart, mais je ne l'ai pas instruit.

## F. Remarques OPTIONNELLES

- ACAL1642 (reste d'ACAL725). `t725c.mjs` joue exactement son geste (3 modules, Optimiseur = Oui, « Affecter »). « Enregistrer » était actif, puisque le clic de Playwright a abouti et que le serveur a reçu le corps. En revanche, le liseré n'a été ni capturé ni lu entre « Affecter » et « Enregistrer ». Il manque une capture.
- ACAL1819 (`[ ]`). Sur `p4_liste.png`, le nom de la première carte est vers y ≈ 400, ce qui est sans doute sous 664, mais la mesure a été faite à 844 de haut et non à 664.
- Au téléphone, le toast « Imagerie satellite indisponible » déborde jusqu'à 474 px et son texte est coupé (`p4_atelier_430.png`). Le `scrollWidth` reste à 390.
- ACAL470 : entre les deux lectures, le rendement par panneau change (969,75 à 3 000, puis 1 098,1 à 9 000). Chaque réponse est cohérente avec son propre rendement (`cibleDepuisCarte` prend celui de la carte affichée). L'état de pose était différent entre les deux lectures. Ce n'est pas un défaut prouvé.

## G. Liste exacte des ids COCHABLES

| id | trace | tests à citer |
|---|---|---|
| ACAL725 | `docs/audits/acceptation/ACAL/traces/2026-12-05/rejeu-C2.md` (et R8 pour le liseré, via `verification-preuves-lot17-j.md` §1) | `frontend/src/features/calepinage/plan/AffectationChaines.test.jsx` « « non » envoie `false` ; « inchangé » sur un module sans drapeau n'envoie AUCUNE clé » (l.625) ; `backend/django_core/apps/calepinage/tests/test_cal234_affectation_manuelle.py::test_le_drapeau_optimiseur_par_module_est_conserve` ; `backend/django_core/apps/calepinage/tests/test_acal_etape_optimiseur.py::test_deux_modules_sur_dix_a_99_pour_cent_retirent_0_20` et `::test_marque_sans_produit_omis_en_nommant_le_rendement` |
| ACAL529 | `rejeu-C2.md` | `frontend/src/features/calepinage/__tests__/photo_site_calage.test.jsx` « les 4 coins de calage tombent sur les 4 coins de l'image à 1 pixel près ; le centre au centre » (l.292) ; « calée mais sans module : « Aucun module posé à projeter. », pas de bouton » (l.320) |
| ACAL593 | `rejeu-C2.md` (recentrage) et R5 (ancre, rayon, réouverture ; `verification-preuves-lot17-g.md` l.20) — AVEC ÉCART : « le repère suit » n'est pas vu | aucun test requis pour le fini quand |
| ACAL957 | `docs/audits/acceptation/ACAL/traces/2026-12-05/rejeu-C1.md` (point 4, `p4_liste.png`) | aucun requis (clause vue à l'écran) |

Conditionnelle : ACAL628 (`rejeu-C2.md`), seulement si Q1 reçoit un « oui ». Aucun test requis.
