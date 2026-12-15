# Verdicts R94 (mission M1, étape Toit), vérificateur en lecture seule, 15/12/2026

Jugé contre le texte entier de chaque tâche (`git show origin/lot25/documents:docs/plans/PLAN_AUDIT_CALEPINAGE.md`), les 14 captures `R94/*.png` (toutes ouvertes), les sorties `tmp/preuves/R94/*.json` et le code servi f7a50050b (= tête de la PR 1662, run CI 49578257151 : frontend-vitest 1-4, web-build-test (`npm test` d'apps/web) et e2e-shard 1-2 sont `pass`, d'après `gh pr checks 1662`).
Règle de coche : D-ACAL-183 (`preuve_ecran_plus_test_nomme`). Calepinage 104 au lieu des ids du plan (404) : accepté là où l'état est équivalent.

| Tâche | Verdict |
|---|---|
| ACAL1293 | NON COCHABLE |
| ACAL1945 | SANS RÉSERVE |
| ACAL1737 | AVEC TEST NOMMÉ |
| ACAL1925 | AVEC TEST NOMMÉ |
| ACAL1907 | NON COCHABLE |
| ACAL1620 | NON COCHABLE |
| ACAL1286 | NON COCHABLE |
| ACAL1966 | NON COCHABLE |

## ACAL1293 : non cochable
- Vu (j2_toit_16s.png, j2.json) : ordre « Étape 1 sur 5 », « Le toit », 6 tuiles, Longueur/Largeur, carte « Pente et orientation », Obstacles + Ajouter, « Poser les panneaux → » ; ni `rp9-address` ni angles droits en Guidé. En Expert, `rp9-address` est à l'écran (184,172, j3_light.json). Les boutons de pente (« Toit plat », « Toit en pente / tuiles », 29°, 15°) sont dans le DOM, mais au-dessus de la zone défilée, donc pas à l'écran.
- Clauses manquantes : (1) « ≤ 33 contrôles » est contredite : 38, dont 3 dans le bandeau brouillon, donc 35 sans lui (liste dans j2.json). (2) Le verdict FIDÈLE d'un relecteur neuf, capture à côté de la maquette, manque. (3) Le Given dit « calepinage 1 », or le 104 porte un bandeau d'alerte que la maquette n'a pas.
- **D'où vient le 33.** Je l'ai mesuré avec la règle de `frontend/e2e/calepinage-mesures-ecran.spec.js::mesurerPremierEcran` (`button, a[href], input, select, textarea, [role=tab]`, visibles dans 1440 × 900), maquettes rendues en `file://` par un script du scratchpad :
  - `maquettes/Main.dc.html` (v1, ajoutée le 21/11 par 0772dad88) : **33 contrôles, 5 tailles de texte** ;
  - `maquettes-v2/Main.dc.html` (22/11, a7f4ec4a8) : **35 contrôles, 7 tailles** ; ToitSombre v1 et v2 donnent le même compte (33/5 et 35/7).
  - Le plafond vient donc de la v1 : la tâche cite `maquettes/Main.dc.html` et « COMPARAISON du 22/11 : 61 contre 33 ». La v2 ajoute « Remettre le nord en haut » et le bouton « Soleil ».
  - D-ACAL-233 (06/12, « la maquette v2 fait foi PARTOUT, sauf décision contraire déjà prise ; les textes sont corrigés ») s'applique. Sous la v2, le plafond juste est 35, pas 33.
  - Correspondance contrôle par contrôle entre l'écran réel sans bandeau (35) et la v2 (35) : identique, sauf que l'écran a « Montrer au client » (ACAL1809) là où la v2 a le bouton « Soleil ». Le bloc Soleil réel n'est pas un contrôle. « Enregistrer » est bien masqué (D-ACAL-180 appliquée : absent de j2.json).
- **Amendement le plus sûr** (texte d'ACAL1293 et d'ACAL1286, et la constante `PLAFOND_MAQUETTE` de la spec dans le même commit) :
  - remplacer « au plus 33 contrôles visibles » par « au plus le compte de `maquettes-v2/Main.dc.html` mesuré par `mesurerPremierEcran` (35 au 15/12/2026, constante figée, jamais relue sur l'écran), sur un calepinage sans bandeau d'alerte ; chaque contrôle visible a son pendant dans la v2, sauf « Montrer au client » (ACAL1809, décidé) » ;
  - remplacer `maquettes/Main.dc.html` par `maquettes-v2/Main.dc.html` ;
  - garder D-ACAL-180 telle quelle (Enregistrer masqué). Elle a écarté « relever le plafond à 34 » pour garder un bouton en plus, pas pour figer la v1 : l'amendement ne la contredit pas, mais il doit la citer avec D-ACAL-233.
  - Pourquoi cette forme plutôt que « 36 » ou « la base » : un chiffre figé tiré de la v2 et la liste de correspondance empêchent de valider n'importe quel ajout. Point à surveiller : si ACAL1445 fait du bloc Soleil un bouton, on passe à 36 et la liste dira lequel retirer.
- Geste exact après amendement : ouvrir en Guidé un calepinage SANS bandeau d'alerte, à 1440 × 900 en thème clair, clic sur le rail « Toit », 3 s d'attente ; compter avec `mesurerPremierEcran` (≤ 35) ; capturer ; poser la capture à côté de `maquettes-v2/Main.dc.html` rendue en `file://` ; faire rendre le verdict FIDÈLE/PROCHE par un relecteur neuf.
- Test nommé : aucun ne couvre le compte en CI. Le cas « ACAL1286+ACAL1293 » de la spec est « hors série » et lirait une base de 34/36 (mesurée le 22/11 sur l'ancienne coque, `calepinage-mesures-ecran.baseline.json` à f7a50050b).

## ACAL1945 : sans réserve
Ce que dit « fini quand » est vu. j2_toit_16s.png : contour gris seul, 0 panneau. j2_panneaux.png : 6 panneaux. Entre les deux, aucune écriture : `modifie_le`, `layout_hash` bebf8df9… et `n` = 6 sont identiques, `posts` = [] (j2.json). La maquette v2 Main, rendue par moi, ne montre aucun panneau à l'étape Toit. 6 panneaux au lieu des 5 du Given : l'état est équivalent. Expert > Toit montre la pose (j3, j5), mais le texte dit « en Guidé ». Tests présents en plus : `apps/web/src/scripts/roofPro11/layoutEditor.test.ts::ACAL1945 — à l'étape Toit en Guidé…` et `EtapeToit.test.jsx::ACAL1945 — Guidé : la coque porte data-pose-masquee…`.

## ACAL1737 : avec test nommé
- Vu (j5_allee_message.png, j6_apres_lien.png) : la phrase d'allée dit « Réglez-le dans Réglages simulation › Site & imagerie », le lien `/calepinage/reglages#site` mène à la section « Site & imagerie » avec le champ Pays à l'écran. Code : `apps/web/src/scripts/roofPro11/zones.ts` l.1650-1662 à f7a50050b.
- Clause non vue : le lien « Réglages › site » de `HeureLegale.jsx::PhraseHeureIndisponible` (le fuseau du 104 est renseigné par le profil société).
- Test nommé : `frontend/src/features/calepinage/HeureLegale.test.jsx::« 409 (fuseau non saisi) : le motif et le lien vers les réglages, aucune heure légale »`. Il vérifie le lien par son nom (/Réglages simulation › Site & imagerie/) et son `href` `/calepinage/reglages#site`. CI : frontend-vitest pass, run 49578257151.
- Réserve : la clause est rejouable si l'orchestrateur l'autorise (D-ACAL-182). Geste pour passer en « sans réserve » : instantané, vider le fuseau du profil société, ouvrir l'heure légale, cliquer le lien, restaurer.

## ACAL1925 : avec test nommé
- Vu en clair et en sombre (j4_pan_light/dark.png, j4_light.json) : « Largeur », « Rotation », « Rotation du site » et « Décalage de la copie » ont l'étiquette au-dessus du champ (`flex/column`, étiquette 20 px plus haut). L'étiquette « Module du pan » est au bas du panneau.
- Le sélecteur lui-même n'est PAS à l'écran : `selModule` est à [1087,890,290,44] et le panneau finit à y = 884. Le DOM donne un bord droit à 1377, donc à l'intérieur du panneau (1424).
- Test nommé : `apps/web/src/scripts/roofPro11/zones.test.ts::« le sélecteur « Module du pan » prend la largeur de son panneau (ne dépasse pas le bord droit) »` et `::« « Largeur », « Rotation »… : étiquette au-dessus du champ »`. CI : web-build-test pass, run 49578257151.
- Geste pour passer en « sans réserve » : défiler le panneau de 80 px de plus et capturer le sélecteur.

## ACAL1907 : non cochable
- (a) Vu avec le bandeau brouillon : il est rendu dans le même `BandeauAlertes`, puisque « En savoir plus » est `cal-coque-alertes-plus` (`atelier/coque/BandeauxCoque.jsx` l.125-134). La pile de zoom est à y = 157, sous la bande qui finit vers y = 140.
- (b) Vu : j7_expert_resultats.png.
- (c) Vu : « Localiser » mesure 99 × 44 (j3_light.json).
- Manque (d) : la barre sombre « sur tous les états neufs ». Aucun calepinage neuf n'a été ouvert, et le thème sombre n'est capturé pour aucun point. Le texte dit (d) « non mesurable sans navigateur », donc aucun test ne peut le couvrir.
- Geste : Nouveau calepinage, sans enregistrer, à 1440 × 900 en clair puis en sombre ; capturer la bande y = 0-160 ; refaire (a), (b) et (c) en sombre.

## ACAL1620 : non cochable
- « Fini quand » exige un calepinage à obstacle de 3 m rouvert qui affiche « Accès solaire ≈ 95,7 % ». Le 104 n'a pas d'obstacle : la mention « non renseigné » y est exacte, mais elle ne prouve rien pour la tâche. L'info-bulle d'un module n'a pas été obtenue (j7_survol.png). Le geste a été joué en Expert > Toit, alors que le texte dit « étape Panneaux ».
- Le test `shadingUi.test.ts::ACAL1620 — document rouvert avec obstacle 3×3×8 m…` existe, mais sans preuve à l'écran D-ACAL-183 ne s'applique pas.
- Geste : un calepinage autorisé en écriture, avec un obstacle de 3 × 3 m et 8 m de haut, enregistré puis rechargé ; Expert, étape Panneaux, « Carte d'accès solaire », 12 s d'attente ; lire le pourcentage et survoler un module.

## ACAL1286 : non cochable
Rien n'a été joué : les six specs n'ont pas tourné sur la pile, et la base n'a pas été relevée. À f7a50050b, elle dit encore 34 et 36. Les plafonds 33 et 6 tailles viennent de la v1 (la v2 mesure 35 et 7) : il faut d'abord amender le texte comme pour ACAL1293. Les 6 tailles ne correspondent à aucune des deux maquettes (5 en v1, 7 en v2). Geste, par l'orchestrateur sur la pile : `CAL_MESURES_ECRIRE=1 npx playwright test e2e/calepinage-mesures-ecran.spec.js`, lire le diff, puis rejouer les cinq autres specs de `Files:`.

## ACAL1966 : non cochable
Non joué. Geste : sur un calepinage neuf autorisé en écriture, toit plat de 3 × 1,5 m, retraits de rive de 0,8 m sur trois côtés ; lire la note du pan. Attendu : « aucun anneau posable », ou bien le retrait avec la largeur réelle de 1,50 m, jamais « 0,00 m sur 0,00 m ». Le test vit dans `apps/web/src/scripts/roofPro11/motifPanVide.test.ts::« anneau posable vide sans contour ⇒ « aucune surface posable »… »`, pas dans le `optimizer.test.ts` que nomme le plan. Il ne suffit pas sans écran.

## NON COUVERT
Je n'ai lu ni le diff des lanes du lot 24 ni `COMPARAISON.md` (absent du dépôt). Je n'ai pas vérifié l'origine des 403 en console. Je n'ai pas rendu le jugement FIDÈLE (il revient à un relecteur neuf sur une capture faite dans le bon état).

## FACULTATIF
- Le lien d'ACAL1737 s'ouvre dans un nouvel onglet sans le dire à l'écran.
- ACAL1925 : champs Rotation et Rotation du site posés en escalier (x = 1247 et 1212).
- Le texte du bandeau brouillon est coupé à 1440 px.
