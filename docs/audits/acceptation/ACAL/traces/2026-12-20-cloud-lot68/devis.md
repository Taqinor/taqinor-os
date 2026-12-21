# Lot 68 — preuves en direct, branche lot68/devis (dernier lot de la campagne)

Pile de revue sur `lot68/devis` (lot68/assemblage + correctif des cotes ci-dessous). Base de revue bâtie sans migrations,
données inventées seulement (préfixes L68A-, L68B-) ; météo = faux PVGIS synthétique ; carte contournée côté navigateur
(clé factice), jamais dans le produit. Deux relecteurs indépendants (L68A, L68B), qui n'ont pas écrit le code.
Captures légères (JPEG, 900 px ; 390 px pour le téléphone) dans `captures/`. Aucun PDF brut déposé.

## Correctif livré dans ce lot (ACAL1935, suite)
Plan de pose, calepinage 84, page 2, pan « Rive zero grille » : la valeur « 0,08 m » était barrée par le trait de la cote
« 4,07 m » (vu par les deux relecteurs du lot 66). Désormais une valeur de cote évite les traits des autres cotes, les
rives, les contours de zone (pointillé orange) et les modules ; elle peut glisser de côté ou en hauteur, jamais en
travers d'une rive ni dans la colonne de la légende ; sans place libre, elle reste où elle était. Tests rouges d'abord
dans `test_cal211_plan_pose.py::CotesDeRiveSansChevauchementTest` (géométrie relevée sur les calepinages 84 et 73),
deux mutants attrapés, `test_cal211_plan_pose` + `test_cal171_planche` : 136 tests OK.

## Tableau
| tâche | clause | passe 1 (L68A) | passe 2 (L68B) | preuve |
|---|---|---|---|---|
| ACAL1935 | cal 84 p.2 : « 0,08 m » et « 4,07 m » sans chevauchement | PASS | PASS | captures/L68A-a-c84-p2-zoom-r.jpg ; captures/L68B-a-84-p2-zoom.jpg |
| ACAL1935 | cal 73 (4 planches) : aucune valeur ne se recoupe ni ne sort de la page | PASS | PASS (la lettre « O » de la planche Est frôle le contour du pan) | captures/L68B-a-73-p4-zoom.jpg |
| ACAL1935 | calepinage à rives courtes fait par le relecteur | FAIL : le trait de la cote O barre la lettre « O » (cal 201) | PARTIEL : « 0,12 m » côté O chevauche le contour du module 1, la lettre E touche le module 6 (cal 210) | captures/L68A-a-c201-p2-zoom-bas.jpg ; captures/L68B-a-moi-zoom-SO.jpg |
| ACAL1346 | e2e « Lot 64 — bandeau » aux trois tailles | PASS : 4 passed | PASS : 4 passed | (journaux hors dépôt) |
| ACAL1346 | 390×844 : l'en-tête commence sous le bandeau, même hauteur avec et sans, nom lisible | PASS : y = 36 sous un bandeau de 36 px, 187,4 px dans les deux cas | PASS : y = 36, 187,375 px dans les deux cas | captures/L68A-b-390-avec.jpg, -sans.jpg ; captures/L68B-b-avec.jpg, -sans.jpg |
| Carte lestage | guide : cinq cartes de la maquette | PASS | PASS | captures/L68A-c-Guide-cartes.jpg ; captures/L68B-c-guide-cartes.jpg |
| Carte lestage | Expert : « Plan de lestage » dans « Plans et exports », motif dit en clair s'il ne s'ouvre pas | PASS : grisé, « Aucun système de fixation n'est saisi dans le catalogue de la société… » (API 409, même phrase) | PASS : idem | captures/L68A-c-Expert-lestage.jpg ; captures/L68B-c-expert-lestage.jpg |
| Carte lestage | le PDF s'ouvre | NON JOUÉE : exige un système de fixation au catalogue société (réglage partagé, non modifié) | NON JOUÉE : idem | — |
| ACAL922 | premier POST « Générer le devis » d'un calepinage jamais simulé : jamais 409 « Aucun module/onduleur n'est désigné… » | PASS : 409 `simulation_en_cours`, phrase claire, puis 201 | PASS : idem, puis 201 | captures/L68A-d-ecran-b1.jpg ; captures/L68B-d-ecran-2.jpg |
| ACAL922 | à l'écran : aucun code ni nom de champ ; le devis est créé à la fin de la simulation | PASS | PASS | mêmes captures |
| ACAL922 | l'écran réessaie seul | NON PROUVÉ (un seul POST observé) | PASS : phrase d'attente puis 201 | — |

## Reste ouvert à la fin de la campagne (rien n'est coché)
- ACAL1935 : sur un pan dont les modules touchent les rives, une valeur ou une lettre peut encore toucher un module ou un
  trait (calepinages 201 et 210 des relecteurs ; planche Nord du 73 : « 0,00 m » et « 0,40 m » posés sur un module, comme
  avant). Il n'y a pas de place libre dans la fenêtre autorisée : il faut une règle nouvelle (glisser plus loin, ou poser
  la valeur hors du cadre avec un trait de rappel). Sur le 84, « 0,08 m » est maintenant à environ 20 mm de sa cote. La
  limite « jamais dans la colonne de la légende » n'a pas de test à elle.
- Carte lestage : le PDF qui s'ouvre n'a pas été joué (il faut un système de fixation au catalogue société).
- ACAL922 : la route `simuler/` d'une pose neuve répond encore 409 (« désignez le module » / « aucun pan… puissance
  crête ») ; seule « Générer le devis » a été corrigée.
- Lot 67, à trancher par le fondateur : sans les pertes de la société, la production du devis (table de la ville,
  20 % de pertes forfaitaires) peut dépasser le plafond de la simulation de la pose (16 690 contre « au plus 14 877 » ;
  10 904 contre 10 729). Le chiffre retenu est unique, le plafond affiché dessous le contredit. Rien changé.
- Lot 67 : pour un écart de 0 %, l'API sert encore la mention « Deux chiffres… le plus réaliste » (ni écran ni PDF).
- Lot 66 : la série mensuelle du pompage compte les heures de soleil, la colonne « plat » les heures de pompage
  (18 contre 14 m³/jour) ; écart d'hypothèse non expliqué à l'écran.
- Au téléphone (390 px), l'en-tête de l'atelier occupe 22 % de la hauteur ; « onduleur en recalcul » et « 5 / 4 à
  régler » lus à quelques secondes d'écart : à vérifier.
- Un test était déjà rouge avant ces lots (sur lot66/assemblage aussi) :
  `test_qf3_method_block::test_full_still_three_pages_without_bill_data`.
- Lecture de la production (pertes de la société renseignées ?) : retirée de cette session, faite par la session de
  méthode.
