# Verdicts lot T3, plus nouveau jugement d'ACAL1552 et d'ACAL1966 (vérificateur neuf, lecture seule)

Base : /home/user/taqinor-os, HEAD 5005273f (cloud/preuves-demo). Traces : /tmp/claude-0/s/266761517275/scratchpad/sortie/traces/. Je n'ai rien relancé (pas de pile, pas de Playwright). J'ai lancé un seul calcul moteur (point d).

| tâche | verdict | preuve (capture ouverte, valeur, code) | reste (clause manquante, geste, où) |
|---|---|---|---|
| ACAL1552 | **non** | Le bouton joué est `#rp9-layout-fill`. Il appelle `layoutEditor.ts` (gestionnaire `layoutFillEl`, l.1907-1920), puis `layoutVariability.ts::fillAll`, qui suit le pas solaire `estimatorBrainV2.ts::rowPitchM`. Captures 1552bis_remplir_036 (« 56 panneaux posés 40,32 kWc ») et recharge_036 (56, « Enregistré à 16:59 », 5°) : la pose tient après rechargement (D-ACAL-75 tenu). Moteur `RemplirUnToitPlatVilla._remplir` exécuté par /tmp/claude-0/s/266761517275/scratchpad/w/r1552.py : `0.5→42, 0.36→42, 0.35→56, 0.3→56, 0.23→56, 0.22→60`, conforme à D-ACAL-251. | La clause 42 n'a pas été jouée sur le bon bouton. Geste, ICI : Expert, Résultats, carte « Remplissage automatique » (`RemplissageProuve.jsx`, testid `cal-remplissage-lancer`). Toit plat 20 × 12, 5°, retrait 0,36 puis 0,30, « Remplir automatiquement ». On attend 42 puis 56 : ces deux chiffres sont calculés par moi, pas vus à l'écran. Les 60 du calepinage 1970 ne se voient qu'en prod (poste du fondateur). |
| ACAL1966 | **non** (régression) | Capture 1966bis_a : la note dit « Aucun module : les retraits saisis sur 2 arêtes (1,60 m et 1,60 m) ne laissent aucune surface posable sur ce pan de 1,50 m de large. » Elle est conforme au Then, car elle nomme le retrait et la largeur réelle. Capture 1966bis_b : les champs de retrait sont à 0.8, mais la bulle dit « le retrait de rive (0,50 m de chaque côté) ne laisse que 0,50 m sur 1,50 m ». | La bulle est un chiffre faux introduit par le changement même d'ACAL1966 (voir D1). Geste, ICI, après correction : pan 3 × 1,5, retraits 0,8, ouvrir la bulle ; on attend 0,80 m, ou « aucune surface posable ». |
| ACAL1643 | **non** | Captures 1440_barres et 375_barres : les 12 barres tiennent aux deux largeurs. À 1440, les 4 chiffres clés ne se chevauchent pas (« AUTOCONSOMMA-TION » est coupé par un trait d'union). | À 375, seuls 2 des 4 chiffres clés sont visibles : la 2e rangée est sous la barre de navigation basse. Geste, ICI : à 375 px, faire défiler le tiroir jusqu'à la 2e rangée et la capturer. |
| ACAL1644 | **non** | Captures 2_refus_moins1 et 375_2 : le refus −1 est exact et s'affiche sous le champ. Capture 3_fenetre_1440 : De/À/Jusqu'à mesurent 44 px et montrent 10/14/80. Capture 4_refus_fenetre : le refus contient « (heures [12, 13]) ». | Le refus de fenêtre n'est pas « en mots » : il garde une repr Python (D2). Geste, ICI, après correction : deux fenêtres de charge qui se recouvrent, Enregistrer, lire le refus. |
| ACAL1645 | **sans réserve** | Captures 1645_3 et _4 : la ligne « Climatisation 12000 BTU/h · EER 10 · de 10 h à 16 h · 6 h par jour » s'affiche après l'ajout, puis est relue après rechargement (« Enregistré à 16:52 »). Le corps posté `charges:[{type:"clim",btu:12000,eer:10,puissance_kw:1.2,heures_fonctionnement:[10..15]}]` a la forme que lit le serveur (point a). | Aucun. Seul le texte de la tâche est à corriger (clé `charges.climatisation`, voir le point a). |
| ACAL1666 | **non** | Le JSON corpsPointe vaut `{"appareils":null,"strategie":"peak_shaving","duree_secours_h":null,"reserve_backup_kwh":null,"seuil_effacement_kw":1.2}`. Capture 1666_2 : « Déclaration enregistrée. » Capture 1666_3 : retour à Secours, l'appareil « Frigo » est toujours affiché. Capture 1666_4 et ACAL1666b.json : après rechargement, la déclaration est en peak_shaving avec un seuil de 1.2, et la liste d'appareils est vide (c'est la persistance demandée). Test `PanneauBatterie.test.jsx` « ACAL1666 — stratégie changée… » (l.1024), lu, non exécuté : il exige `appareils`, `duree_secours_h`, `coupures` et `fenetres` à null. | Le « fini quand » n'a pas été vu : il faut que le résultat ne dise plus « Réserve de secours déduite de 2 appareil(s) ». Geste, ICI avec le faux PVGIS (README fauxpvgis : mode pluriannuel, fenêtre 2020-2020, horizon, module et onduleur désignés, pan à 20°), ou sur le poste du fondateur : Secours avec 2 appareils, simuler, passer en Effacement de pointe à 1,2, « Enregistrer et relancer », puis lire Résultats > Batterie. |
| ACAL1667 | **non** (formel) | Capture 1667_4_relu, prise après rechargement (le script fait `page.reload()` avant la capture) : démarrage à 20, et sous les boutons « Le groupe démarre sous le seuil de veille : il ne tournera jamais (démarrage à 20 %, veille à 30 %). » Le JSON t1667 donne `message:"Déclaration enregistrée."` (avertissement, pas refus) et `apresReload.veille:"30"`. Code : `PanneauBatterie.jsx:140`. | La clause « démarrage ≥ veille : rien » n'est lue que dans le DOM (JSON `controle40.avert: []`). Sur la capture 1667_3, le cadre s'arrête aux boutons : la zone d'avertissement n'y est pas. Geste, ICI : démarrage 40, Enregistrer, faire défiler sous les boutons, capturer. La tâche tient sur le fond. |
| ACAL1668 | **non** | Capture 1668_1 : aucune liste de batteries, seulement « Le produit et le nombre de packs reprennent la ligne batterie du devis lié ». JSON : `apresSimu {stock:0, comparer:0}`. Code : `PanneauBatterie.jsx:626` passe `stock={!perime && data?.simule ? data?.batterie?.capacites_candidates?.capacites_stock : null}`, et l.226 affiche la liste seulement si `stock?.length > 0`. Test « ACAL1668 — sans devis lié, la liste des batteries du stock… » (l.1121), lu, non exécuté : il monte un résultat SIMULÉ (`donneesSimulees()`). | La liste à 4 batteries, le choix posté `batterie.produit`, sa relecture et sa prise en compte par la simulation n'ont pas été vus. Geste, ICI avec le faux PVGIS, ou sur le poste du fondateur : simuler, ouvrir Batterie, choisir une batterie, Enregistrer, recharger, relancer. |
| ACAL1932 | **non** | Capture 1932_1_apres_lancer : la simulation est refusée pour trois motifs, tous réglables à l'écran (mode météo, fenêtre d'années, module PV non désigné). PVGIS fermé n'en fait pas partie. L'avertissement de déclaration (ACAL1667) est visible. Tests l.700 et l.716 existants, non suffisants (D-ACAL-183). | La phrase à côté de « 0 h » dans Résultats > Batterie n'a pas été vue. Le « NON JOUABLE ICI » de la trace est contesté : la scène est jouable ici avec le faux PVGIS. Geste : régler la météo (pluriannuel, 2020-2020), désigner module et onduleur, pan à 20°, seuils 30/20/10, groupe à 20 %, simuler, puis lire Résultats > Batterie. Sinon, sur le poste du fondateur. |

## Réponses aux points de la mission

**(a) ACAL1645 : le serveur lit `type:"clim"` ; le texte de la tâche se trompe de lecteur.**
- La tâche demande `charges.climatisation`, avec les paramètres de `courbe_climatisation`.
- Ce lecteur ne porte pas sur le document de calepinage. `consommation.py::_depuis_appareils` (l.1431, dict `fabriques = {'climatisation': …}`) n'est appelé qu'à la l.1537, quand `source == 'appareils'`.
- Le lecteur réel de `consumption.charges` est `courbe_charge.py::_charges_annuelles` (l.820), via `_bloc_de_charge` (l.699). Il prend un TABLEAU dont `TYPES_DE_CHARGE = ('vehicule','pac','chauffe_eau','clim','piscine')` (l.88) et lit `puissance_kw` et `heures_fonctionnement`.
- `roof_layout_v2.schema.json` (`$defs/consumption/properties/charges`) dit la même chose : un tableau lu par `_charges_annuelles`.
- Le corps posté est donc juste, et 12000 / 10 / 1000 = 1,2 kW est exact. Poster `charges.climatisation` aurait été ignoré.

**(b) ACAL1644 : le refus de fenêtre n'est pas en français clair (défaut réel) ; les cibles de 44 px sont tenues par la ligne cliquable.**
- « [12, 13] » vient de `batterie.py:335-337`, ligne réécrite par le commit 9c468f30 d'ACAL1644 : `f'… (heures {sorted(communes)}) : …'`. Les messages `_heures` gardent aussi `{valeur!r}`.
- Cases à cocher : la case dessinée mesure 18 px (hors réseau, `ui/Checkbox.jsx` `size-4.5`) et 20 px (groupe, `GroupeAppoint.jsx:32`, `size-5`).
- Mais chaque case est dans un `<label className="flex min-h-11 …" htmlFor=…>` (`PanneauBatterie.jsx:263`, `GroupeAppoint.jsx:31`). La cible de toucher mesure donc 44 px de haut. Je juge la clause tenue au sens « cible touchable ».
- Les boutons « Enregistrer » de 32 px (`size="sm"`, l.276-277) ne sont pas demandés par la tâche : voir FACULTATIF.

**(c) ACAL1668 : le code exige une simulation. C'est un choix de conception, mais il ne remplit pas la tâche.**
- La liste vient du résultat simulé (« même source que le comparateur », comme le veut le « Code net »), et `data?.simule` est obligatoire (l.626).
- Le Given/When de la tâche (« sans devis, on ouvre l'onglet Batterie ») ne parle pas de simulation. Sur un calepinage jamais simulé, l'utilisateur ne peut donc pas choisir sa batterie avant de lancer la première simulation.
- Ce n'est pas un artefact de la pile de démo : c'est le code. Que cela suffise au fond est une décision de spec à poser au fondateur.

**(d) ACAL1552 : les deux ont raison, chacun sur son bouton.**
- D-ACAL-251 (`docs/audits/decisions.yml:7533`, `garder_42_corriger_texte`) et le test `core/tests/test_calepinage_optimum.py::RemplirUnToitPlatVilla` portent sur le moteur `POST /calepinage/moteur/calculer/` (allée de 0,60 m). Mon calcul confirme 42 à 0,36 et 56 à 0,30.
- L'écran a joué l'autre « Remplir automatiquement » (`#rp9-layout-fill`, maillage solaire local), qui donne 56 à 0,36. C'est cohérent avec son propre code.
- La docstring du test dit que ce bouton atteint `moteur/calculer`. C'est faux.
- **Correction de mon verdict T1** : le geste que j'avais prescrit (« Expert, 5°, retraits 0,36 puis 0,30, Remplir ») ne précisait pas le bouton. Sur `#rp9-layout-fill`, il ne peut pas donner 42. Le bon geste est celui du tableau.

**(e) ACAL1966 : la phrase de la note est conforme ; le défaut de la bulle relève bien de cette tâche.**
- La phrase « … ne laissent aucune surface posable sur ce pan de 1,50 m de large » nomme le retrait et la largeur réelle, donc elle est conforme. Le mot « anneau » est d'ailleurs interdit par `motifPanVide.test.ts:53` (ACAL1504).
- La bulle relève d'ACAL1966 : l'en-tête de `statutPanVide.ts::statutSurfaceTropPetite` dit « ACAL1966 — la pastille… ».
- Son appel est `roof-tool-pro11.ts:2358` (commentaire `// ACAL1966`), avec `setbackOf()`. Or `setbackOf = () => (sel.margin === 'remove' ? 0 : PERIMETER_SETBACK_M)` (l.565), avec `PERIMETER_SETBACK_M = 0.5` (`roofPro2.ts:94`), et `tiltDeg: 13` est figé.
- Les retraits saisis (`setbacks`, l.569-570) sont donc ignorés. Ce code a été introduit par 73aa0fe0.

## Défauts

| # | geste | attendu | vu | réel ? (tâche ; écran ou artefact) |
|---|---|---|---|---|
| D1 | Pan 3 × 1,5, retraits latéral/extrémité/acrotère à 0,8, lire la bulle du pan | « 0,80 m » ou « aucune surface posable » | « le retrait de rive (0,50 m de chaque côté) ne laisse que 0,50 m sur 1,50 m de large » (capture 1966bis_b) | RÉEL, sur l'écran : chiffre faux visible par l'utilisateur. Tâche ACAL1966 (régression de son propre changement) : `roof-tool-pro11.ts:2358` + `setbackOf` l.565. |
| D2 | Deux fenêtres de charge qui se recouvrent, Enregistrer | Refus en mots (« la 2e fenêtre de charge… heures 12 et 13 ») | « … (heures [12, 13]) … » (capture 4_refus_fenetre) | RÉEL, sur l'écran : repr Python. Tâche ACAL1644 : `batterie.py:335-337`, ligne réécrite par 9c468f30. |
| D3 | Toit plat 20 × 12, 5°, retrait 0,36 : comparer `#rp9-layout-fill` et la carte « Remplissage automatique » | Un seul nombre pour un même libellé | Deux boutons portent le même libellé « Remplir automatiquement » : 56 d'un côté (vu), 42 de l'autre (moteur calculé, non vu) | RÉEL dans le code, mais seul 56 a été vu à l'écran. Rattaché à ACAL1552 ou D-ACAL-251, à trancher par le fondateur. |
| D4 | Ouvrir l'onglet Batterie sans simulation ni devis | Liste des 4 batteries du stock | Aucune liste (capture 1668_1) | RÉEL, c'est le code (l.626 exige `simule`). Pas un artefact de la démo. Tâche ACAL1668 : écart à la spec, voir le point c. |
| D5 | 375 px, panneau « Mes factures » | 4 chiffres clés lisibles | 2 visibles, la 2e rangée est sous la barre de navigation basse (capture 375_barres) | Non tranché : il faut faire défiler pour savoir si c'est un chevauchement ou un simple masquage. ACAL1643. |
| D6 | Mois saisis à 1440 | Les champs de mois restent dans le panneau | Ils débordent du panneau (capture 1440_barres) | RÉEL, sur l'écran, voisin d'ACAL1643 mais hors de sa clause (les barres). |
| D7 | Trace ACAL1667, ligne 1 | — | La trace écrit « capture 2 relue : avertissement orange lisible sous les boutons ». Or la capture 1667_2 s'arrête aux boutons et l'avertissement n'y est pas. Il est visible sur 1667_4. | Inexactitude de la trace, sans effet sur le fond. |

## Captures OUVERTES (22)

- ACAL1966bis_a_anneau_vide, ACAL1966bis_b_bulle_et_champ
- ACAL1552bis_remplir_036, ACAL1552bis_recharge_036
- ACAL1643_1440_barres, ACAL1643_375_barres
- ACAL1645_3_apres_ajout, ACAL1645_4_relue
- ACAL1644_2_refus_moins1, ACAL1644_3_fenetre_1440, ACAL1644_4_refus_fenetre, ACAL1644_5_hors_reseau_1440, ACAL1644_375_2_refus, ACAL1644_375_4_hors_reseau
- ACAL1666_2_pointe_enregistre, ACAL1666_3_retour_secours, ACAL1666_4_apres_rechargement_retour_secours
- ACAL1667_2_apres_enregistrement, ACAL1667_3_controle_40, ACAL1667_4_relu
- ACAL1668_1_onglet_sans_simulation
- ACAL1932_1_apres_lancer

## Captures NON ouvertes

- ACAL1552bis_0_inclinaison5, ACAL1552bis_remplir_03
- ACAL1643_1440_panneau, ACAL1643_375_panneau
- ACAL1645_1, ACAL1645_2
- ACAL1644_0, ACAL1644_1_secours_1440, ACAL1644_375_1, ACAL1644_375_3
- ACAL1666_1_secours_enregistre
- ACAL1667_1_saisie

## FACULTATIF

- Les boutons « Enregistrer » et « Enregistrer et relancer » mesurent 32 px (`PanneauBatterie.jsx:276-277`, `size="sm"`), sous 44 px. La tâche ne les cite pas.
- Les cases dessinées mesurent 18 et 20 px. Leur cible de toucher fait 44 px grâce au label `min-h-11`. Le jumeau `SeuilsHorsReseau` était cité avec « 18 px / 13 px » : il n'a pas été vérifié séparément.
- `PanneauBatterie.jsx:226` (ACAL1668) : la liste ne s'affiche que si `stock?.length > 0`. Sans stock, le sélecteur disparaît sans dire pourquoi.
- ACAL1666 : après un changement de stratégie enregistré puis un rechargement, la liste d'appareils de Secours est perdue sans avertissement. C'est conforme à la persistance demandée, mais cela coûte de la saisie à l'utilisateur.
- Capture 1666_3 : en Secours, le champ « Seuil d'effacement 1.2 » reste affiché. Je n'ai pas vérifié s'il est posté (le test l.1024 ne le dit pas).
- La docstring de `RemplirUnToitPlatVilla` (« le bouton atteint moteur/calculer ») est fausse pour `#rp9-layout-fill`.
- La bulle d'ACAL1966 recouvre le toast « Jeu de réglages » (capture 1966bis_b).
