# Verdicts du lot T4 et nouveau jugement des reprises T2bis (vérificateur neuf, lecture seule)

## Cadre
- Le code vérifié est HEAD (e3e0025e) de cloud/preuves-demo. `git diff --stat 5005273f HEAD -- . ':!docs'` et `git diff --stat 3f2a0764 HEAD -- . ':!docs'` sont tous deux VIDES : les traces ont tourné sur ce code.
- Fonctionnement de la pile, établi avec `ps aux` et `/proc/net/tcp` :
  - Seuls des processus gunicorn tournent : `erp_agentique.wsgi` sur 8001, et `wsgi_faux`, un faux PVGIS, sur 8002 (`scratchpad/fauxpvgis/README.md`).
  - Aucun worker Celery ne tourne. La conception du lead est mise en file par `apps/ventes/conception/receivers.py::mettre_en_file` (`task_relancer_conception.apply_async`) et n'est jamais calculée. Le bandeau « Calcul de la conception du lead en cours » visible sur TOUTES les captures est donc un artefact de la pile (pas de worker). La cause n'est pas « internet fermé ».
  - Les traces ont tourné sur 8001, sans faux PVGIS. Un faux PVGIS existe pourtant ici (8002) : les clauses « avec simulation » sont peut-être jouables ici. Ce n'est pas vérifié.

## Tableau
| tâche | verdict | preuve (capture ouverte, valeur, code) | reste (clause manquante, geste, où) |
|---|---|---|---|
| ACAL1193 | **non** | **Ouvertes :** _1 (Guidé, Documents : 1 onglet, « 5 points à régler », 5 « Régler dans… », document cards), _1b, _2, _4 (`?onglet=approbation` ouvre Approuver/Refuser en Guidé).<br>**JSON :** 8 onglets en Expert, dont Dossiers et Approbation.<br>**Comptage :** le JSON compte 44 contrôles. 16 d'entre eux sont des « Pourquoi : … » cachés dans des `<details>` fermés. Ils sont comptés parce que `frontend/e2e/calepinage-mesures-ecran.spec.js::mesurerEtapeOuverte` ne retient que `rect>0`, `visibility` et `display`. Il reste donc **28 contrôles rendus**.<br>**Baseline :** `calepinage-mesures-ecran.baseline.json` donne toujours `documents.controles_panneau: 38` (mesuré le 2026-11-22). | **≤ 22 non tenu** : 28 contrôles rendus (44 selon l'instrument du dépôt).<br>**Baseline non remesurée.** Geste, ici : lancer `calepinage-mesures-ecran.spec.js` avec `CAL_MESURES_ECRIRE=1` (orchestrateur).<br>Voir point (a). |
| ACAL1661 | **sans réserve** | **Ouvertes :** _1 (ouverture, « Enregistré à 17:04 »), _2 (Résultats, 17:04), _3 (Documents, 17:04), _4 (Batterie, 17:04), _5 (après le geste : « Modifications non enregistrées » et « Enregistrer le calepinage »).<br>**JSON :** `writesApresOuverture`, `writesFin` et `writesTout` = [] (aucune écriture). | Réserve de méthode : l'état a été écrit par l'API, et la cause d'origine (ACAL1552) n'a pas été reproduite. Aucune clause ne manque. |
| ACAL2038 | **non** | **Ouvertes :** _2 (« 70 panneaux · 50,40 kWc · Modifications non enregistrées »), _3 (3 s, « Enregistré à 17:06 »), _5 (rouvert, 70 panneaux, aucun brouillon).<br>**JSON :** t3s puis t16s affichent « Enregistré » ; POST layout 200 ; brouillon []. | **Le « cas exact » n'est pas joué.** La pose n'est pas tirée de la facture : la conception du lead n'est jamais calculée (pas de worker), si bien que la pose vaut le toit entier (70). La simulation n'était pas en cours au moment du clic.<br>**Aucun relevé** `docs/audits/acceptation/ACAL/<date>-<sha9>.md` pour ACAL2038 (`ls` : aucun fichier 2026-12-15).<br>**Geste :** pile avec worker Celery, nouveau calepinage, tracé à la main, clic sur Enregistrer pendant que la simulation tourne, lecture à 3 s et à 16 s. |
| ACAL1737 | **non** | **Ouvertes :** _2 et _3.<br>**Ligne grise permanente :** c'est un lien `/calepinage/reglages#site` (`apps/web/src/scripts/roofPro11/obstaclesUi.ts:1170` via `zones.ts::poserMotifAvecLien`).<br>**Clic :** ouvre « Site & imagerie » dans la fenêtre (_3).<br>**Heure légale :** `HeureLegale.jsx::PhraseHeureIndisponible` l.111 porte bien le lien `#site`. | **Clause heure légale NON VUE.** Elle est jouable : vider le fuseau du profil société (la capture _3 montre « source : profil société »), puis lire la phrase et cliquer. Elle ne peut pas être remplacée par `HeureLegale.test.jsx:76` (D-ACAL-183).<br>**Défaut 1737-D1** : le refus réellement lu au tracé est du texte simple. |
| ACAL1650 | **non** | **Ouvertes :** _2 et _2b.<br>**Réglages météo :** ils étaient bien VIDES. Le 409 `/simuler/` liste `parametres.simulation.mode_meteo` et `fenetre_annees`.<br>**Liste guidée :** « Pour un résultat complet » compte 7 lignes, sans météo ni fenêtre.<br>**Pastille :** 5 avant le clic, 8 après.<br>**Encart rouge :** 3 lignes. | **Défauts d'ÉCRAN réels, l'état de départ n'est pas en cause** : 1650-D1 et 1650-D2, voir point (b).<br>**Geste de preuve après correction**, ici : réglages météo vides, Résultats, « Lancer la simulation ». Attendu : la liste guidée nomme la météo, et la pastille affiche le compte du refus. |
| ACAL1716 | **non** | **Ouverte :** _1c (« Télécharger » grisé, « Il manque : Résultat de calcul enregistré (simulation) »).<br>**JSON :** l'API répond 409 « Aucun résultat de moteur… ».<br>**Code :** `services/rapport/annexe_hypotheses.py:221`, `validation.py:113`.<br>**Tests :** `test_calx297_rapport_etude.py::AucunJargonDansLeRapportTest` et `::AnnexeEtValidationSansCleBruteTest` (lus, non exécutés). | **Pages 3 et 15 du PDF non lues : aucun PDF produit.**<br>La clause est jouable avec une simulation enregistrée puis périmée. Ce n'est pas un objet de production, donc un test ne suffit pas.<br>**Geste, ici** (8002, faux PVGIS, préparatifs du README : météo 2020-2020, horizon, pente 20°) **ou sur la pile du poste** : simuler, modifier la pose, télécharger le rapport, lire les pages 3 et 15. |
| ACAL1722 | **avec test nommé** | **Ouverte :** `ACAL1722_page_pan-2.png`, « Échafaudage : Quantité du projet : voir la nomenclature (264 m²) », « Marge… (66 m²) ».<br>**Texte :** `ACAL1722_plan_de_pose.txt` l.4 et l.6 sur les 2 pans ; « illisible sur le document » est absent.<br>**Recoupement :** la nomenclature donne 264 et 66 ; le code `services/fixation.py::_lignes_par_pan` l.764-789 suit la même chaîne. | **82,76 m² :** chiffre propre à la production (calepinage 1979). Il est porté par `tests/test_calx359_bom_fixation.py::test_composant_d_egout_l_encart_nomme_la_quantite_du_projet_ou_la_saisie` (l.581, lu, non exécuté).<br>**Variante A** (saisie nommée) : preuve non conservée, et son texte contredit le code. Voir 1722-D1. |
| ACAL1957 | **non** | **Ouvertes :** _3 (« Devis DEV-202612-0001 créé », bouton du haut « Resynchroniser », bouton du bas toujours « Générer le devis → ») et _5.<br>**JSON :** `ctxCible` donne `panneaux:null`, `refus` « Calcul de la conception du lead en cours », `avertissements:[]` ; le devis n'a pas été relu. | **Cible de 30 non vue**, et **devis sans panneau qui garde l'avertissement** non joué.<br>**L'absence du bandeau ne prouve rien** : `apps/calepinage/views/calepinages.py::_cible` renvoie toujours `avertissements: []` (ACAL2012). Voir point (c). |
| ACAL1940 | **non** | **Ouverte :** _2 (carte générique « À compléter : le panneau et l'onduleur » + « Renseigner », avant toute simulation).<br>**Code :** `production/ResultatIncomplet.jsx:344` (`sansOnduleur && ETAPES_ONDULEUR` ⇒ « Désigner »), `lienManque.js:39`.<br>**Test :** `EtapeResultats.test.jsx:625` (lu, non exécuté). | **Ligne « Réglage de la puissance de l'onduleur — aucun onduleur désigné » NON VUE.** Elle n'existe que dans `ResultatIncomplet` (résultat simulé).<br>**Geste**, ici (8002, faux PVGIS) ou au poste : module désigné, aucun onduleur, simulation, puis Résultats. Que la simulation parte sans onduleur n'est pas vérifié. |
| ACAL1925 (reprise) | **sans réserve** | **Ouvertes :** sombre_1 et sombre_5 : `html.dark`, libellés au-dessus, « Module du pan » contenu.<br>**JSON `reprise` :** 5 × `auDessus:true`, `depasse:false`, select à droite 1377 < panneau 1424.<br>**Clair :** vu en T2. | Aucun manque. Remarque hors tâche, toujours présente : « Largeur (m) 30 / Longueur (m) 22 » alors que la carte cote 22 en largeur. |
| ACAL1907 (reprise) | **sans réserve** | **Ouvertes :** sombre_1 (pile de zoom en y=157, sous le bandeau qui finit à 140) et sombre_3 (panneau Expert > Résultats opaque, rgb(18,26,63), rien ne déborde).<br>**JSON :** Localiser 99×44, fond sombre, `bgImage none` ; `sombres: []`.<br>**Clair :** vu en T2. | Le bandeau GPS / C&I a été remplacé par le bandeau de conception (52 px). C'est admissible, car la pile est relative à la carte. Le toast plan-importe visible sur sombre_1 est un artefact, voir (e). |
| ACAL1330 (reprise) | **sans réserve** | **Ouvertes :** bis_3 (59 panneaux · 42,48 kWc, « Modifications non enregistrées ») et bis_4 (59, « Enregistré à 17:24 »).<br>**JSON `reprise` :** `ecrituresSansGeste` [] ; `reqsApresClic` [] ; `docApresClic` n=60 ; POST /layout/ 200 ; `docApresEnreg` n=59 ; `docRouvert` n=59 (empreinte 9464cfe6…). | Aucun manque. Le 409 de la console est un artefact, voir (e). |
| ACAL1665 (reprise) | **non** | **Ouverte :** bis_4 (70 posés).<br>**Carte « Densité maximale »** : en-tête « 70 panneaux · 50,40 kWc », mais la phrase dit « 70 tiennent au total à 0°, paysage, 7 posés, le nombre de panneaux à poser ». | **« 13 posés — le plus possible » non vu.** « 198 » est ni reproduit ni réfuté, car ici posés = capacité.<br>**Geste, ici** (le « − » fonctionne, cf. 1330bis) : toit tracé, « − » jusqu'à 13, Enregistrer, rouvrir, Expert > Panneaux, lire la carte.<br>**Nouveau défaut réel 1665-D2**, voir point (d). |
| ACAL1719 (reprise) | **non** | **Ouvertes :** bis_1 (après le choix du module : 176 panneaux, « repavé à ses cotes ») et bis_5 (11 chaînes × 16, légende, aucune flèche).<br>Les chaînes se forment bien, ce qui confirme que « non jouable » était à tort. | **PDF plan de câblage et plan de pose NON produits.** Ni flèche, ni « + / − », ni légende ≥ 9 pt n'ont été vus.<br>**Geste, ici, calepinage 152** : Documents, télécharger les deux plans, capture et zoom. Une chaîne de 3 modules demande en plus une pose avec une chaîne courte. |
| ACAL1641 (reprise) | **non** | **Ouverte :** bis_8_survol_2 : bulle « …Ombrage : non renseigné — aucune obstruction n'a été saisie ». Le début « chaîne 5 · » est illisible, recouvert par la cote « 20,0 m ».<br>**JSON :** « chaîne 2/5/8/9/11 » (DOM). | **« · non raccordé » NON VU.** Jouable : « Modifier une chaîne », retirer un module (ou en poser un après raccordement), puis survoler.<br>**Défaut 1641-D1** : bulle illisible. |

## Points posés par l'appelant
**(a) ACAL1193, 44 contre 22.**
- La tâche compte l'écran de fin « hors coque », cartes de documents comprises. Le gabarit « 22 » comprend 10 « Pourquoi », « Régler dans Toit », « Générer le devis », 5 Aperçu et 5 Télécharger.
- Sur 44 contrôles, 16 sont des boutons « Pourquoi : … » dans des `<details>` fermés (`commun/GroupesPretAEnvoyer.jsx::Repliable` l.276-288, `Groupe` `serre` l.290-307). Chromium leur donne un rect non nul, et `mesurerEtapeOuverte` (l.65-87) les compte. C'est un défaut de l'INSTRUMENT.
- Les contrôles réellement rendus sont 28 (calcul python sur ACAL1193.json) : 9 « ? », 5 « Régler », « Générer le devis », Aperçu, Télécharger, 6 boutons de carte, 5 « Télécharger : X ». C'est toujours plus que 22.
- Le compte dépend de l'état : « 5 points à régler » ajoute des lignes.
- La tâche reste « non » sous les deux lectures.

**(b) ACAL1650.** C'est un défaut d'écran, pas un état de départ mal posé. Les réglages étaient bien vides : le corps du 409 dans ACAL1650.json nomme `mode_meteo` et `fenetre_annees`.
- 1650-D1 : la carte GUIDÉE « Pour un résultat complet » est `production/ResultatAvantSimulation.jsx`. Elle ne lit que `parcours.manque` (l.55-58) et ignore le refus. Le correctif ACAL1650 (`production/ListeManques.jsx` l.16-31) n'est branché que dans `PanneauProduction.jsx:281` (liste Expert « Ce qui manque encore »). C'est un jumeau non mis à jour.
- 1650-D2 : `production/refusPublie.js::publierRefus` fusionne les sources par `[...sources.values()].flat()` (l.25), sans dédoublonner. En guidé, `EtapeResultats.jsx:503-507` publie `simulation_automatique.manquants` (5 lignes), puis `PanneauProduction.jsx:168-173` publie le refus du bouton (3 lignes) : 5 + 3 = 8, ce qui explique la pastille à 8.
- La pastille change aussi selon l'étape visitée : 1 sur Documents (ACAL1661_3), 5 sur Résultats (ACAL1661_2). En effet, la source « simulation_automatique » est retirée au démontage.
- Même dans l'état « 2 » visé par la tâche, la pastille afficherait 2 + 2 = 4 après le clic (inférence tirée du code, non jouée).
- Le test `Rail.test.jsx:982` ne monte que `RailGuide` et `BoutonCalculer` : il ne couvre ni la carte guidée ni la double source.
- Les deux défauts appartiennent à ACAL1650.

**(c) ACAL1957, ce qui reste prouvable ici.**
- Prouvé : `generer-devis` 201 crée le devis 6, et le bouton du haut devient « Resynchroniser ».
- D1 (le bouton du haut ouvre Documents) est voulu : `coque/BarreProjet.jsx:88-91`, `E2E_HOOKS.md:1020` (ACAL1802), test ACAL1437 `ToitureDesign.calepinage.test.jsx:230`.
- L'absence du bandeau ne discrimine pas : depuis ACAL2012 (D-ACAL-97), `views/calepinages.py::_cible` lit la conception du lead et renvoie `avertissements: []` codé en dur. L'avertissement « Aucune ligne de panneau » ne vit plus que dans `ventes/domain/lignes.py:280-284`, atteint par `selectors_calepinage.py` (l.327, l.1202).
- La clause « la cible lit les panneaux du devis » est contredite par D-ACAL-97 : c'est désormais la conception du lead. Cette clause est à rebaser.
- Gestes pour aller plus loin :
  - ici, démarrer un worker Celery (ou calculer la conception), puis relire `design-context` ;
  - ici, faire un GET des lignes du devis 6 pour vérifier ses 30 panneaux ;
  - créer un devis sans ligne de panneau et lire le contexte devis / 3D.

**(d) ACAL1665.** La phrase relève bien d'un défaut de code réel, mais pas à cause de son gabarit.
- Le gabarit « …, N posés, le nombre de panneaux à poser » est voulu : `roofPro11/phrasesRecommandation.ts:18`, attendu tel quel par `cibleAuto.test.ts:182`.
- Le défaut est la VALEUR : 7 posés, alors que 70 sont posés (en-tête de la carte, `chiffresVariante.ts:135`, « posée » = 70). La carte dit donc deux nombres de pose contradictoires, contre la règle ACAL1919 (« une carte dit UN nombre »).
- Cause lue : `lib/estimatorBrainV6.ts:693`. Faute de `neededPanelsPose` (champ « Panneaux à poser » = « — »), `needed` retombe sur `neededPanelsForTarget(target)`, c'est-à-dire la facture. Le 7 concorde avec « Est-Ouest : 7 panneaux » sur la même capture.
- Ce chiffre est faux et visible. Il appartient à ACAL1919 / ACAL1918, jumeau de 1665-D1.

**(e) Le 409 plan-importe est un artefact.**
- `scripts/_t1lib.js::creerCal` copie `contract_samples/roof_layout_v2.schema.json` `exemple`, qui porte `underlay.attachmentId: 512`. Cette pièce n'est rattachée à aucun calepinage créé.
- ACAL2038, tracé à l'écran sans exemple, n'a pas ce 409 (seulement des 403).
- La phrase du toast est celle du serveur, voulue pour un fond orphelin.
- La pastille « Fond non affiché : le fichier du fond n'est pas accessible » vient de la même origine.

**(f) Re-pavage 18 → 176 au choix du module.**
- Le re-pavage lui-même est voulu et annulable : `roofPro11/zones.ts:1288-1295` (`pushWorkshopHistory`, `deps.recalc`, « repavé à ses cotes »).
- Le saut de nombre vient de `optimizer.ts:663`. `poseDessineeDuPanActif` (l.296-297) renvoie `undefined` quand `layoutMode` n'est pas posé au rejeu, et sans cible la pose retombe sur la capacité.
- C'est la même racine que 1665-D1 (T2). Ce défaut n'appartient ni à ACAL1719 ni à ACAL1641. Il est réel pour une pose rejouée sans cible ; ici, la pose de 18 sans cible a été fabriquée par l'API.
- À rattacher à ACAL1665 / ACAL1330 (pose rejouée).
- Geste qui trancherait : poser 18 à l'écran avec « − », enregistrer, rouvrir, changer de module, compter.

## Défauts
| id | geste | attendu | vu | réel ? |
|---|---|---|---|---|
| 1193-D1 | Guidé, Documents | ≤ 22 contrôles | 28 rendus (_1, JSON) | RÉEL, écran, ACAL1193 |
| 1193-D2 | `mesurerEtapeOuverte` | compter le rendu | compte 16 « Pourquoi » cachés dans des `<details>` fermés (44) | RÉEL, instrument de test ; fausse la baseline |
| 1650-D1 | Résultats guidé, « Lancer » avec météo vide | la liste nomme la météo et la fenêtre | 7 lignes, aucune des deux (_2, _2b) | RÉEL, écran, ACAL1650 (jumeau `ResultatAvantSimulation.jsx`) |
| 1650-D2 | même geste | pastille = compte du refus | 5 puis 8 ; 1 hors Résultats | RÉEL, `refusPublie.js:25` sans dédoublonnage, ACAL1650 |
| 1737-D1 | Expert, « Tracer une allée », clics | lien là où le refus est lu | ligne rouge et pastille de carte en texte simple (_2) | RÉEL, `obstaclesUi.ts:1094` (`textContent`) et `setStatus`, ACAL1737 |
| 1957-D2 | « Générer le devis » | bouton du bas aligné sur celui du haut | bas « Générer le devis → », haut « Resynchroniser » (_3) | RÉEL, écran, ACAL1957 / ACAL1802 |
| 1665-D2 | Expert > Panneaux, toit tracé sans cible | un seul nombre de pose | « 70 panneaux » et « 7 posés » dans la même carte (bis_4) | RÉEL, chiffre faux visible, `estimatorBrainV6.ts:693` + `phrasesRecommandation.ts:18`, ACAL1919/1918 |
| 1641-D1 | survol d'un module raccordé | « · chaîne N » lisible | début masqué par la cote « 20,0 m », bulle translucide (bis_8_survol_2) | RÉEL, écran, ACAL1641 |
| 1719-D2 | choix du module Jinko | nombre posé conservé | 18 → 176 sans confirmation (bis_1) | RÉEL pour une pose rejouée sans cible, racine `optimizer.ts:663` ; pas ACAL1719/1641 ; état API |
| 1722-D1 | variante A (égout typé, pas de bâtiment) | « hauteur du bâtiment non saisie » | selon la trace : « Arêtes d'égout non typées » | NON ÉTABLI. Selon `fixation.py:306-333` et `:764-765`, le code nommerait la hauteur ; le texte vu ne sort que si le document n'a AUCUNE arête égout typée. La preuve A n'est pas conservée : rejouer en gardant le PDF |
| plan-importe 409 | ouverture | — | toast et pastille de fond | ARTEFACT (exemple du contrat, `attachmentId 512`) |
| bandeau « conception en cours » | toute ouverture | — | sur toutes les captures | ARTEFACT (aucun worker Celery) |

## Captures
**OUVERTES par moi (36)** :
- ACAL1193 : _1_guide_documents, _1b_guide_avance, _2_expert_documents, _4_lien_approbation.
- ACAL1661 : _1_ouverture, _2_resultats, _3_documents, _4_batterie_expert, _5_apres_geste.
- ACAL2038 : _2_apres_trace, _3_apres_3s, _5_rouvert.
- ACAL1957 : _3_apres_generer, _5_apres_recharge.
- ACAL1650 : _2_resultats_apres, _2b_liste_bas.
- ACAL1737 : _2_apres_trace_allee, _3_apres_clic.
- ACAL1716 : _1c_carte_rapport_choisie.
- ACAL1722 : _page_pan-2.
- ACAL1940 : _2_apres_refus.
- ACAL1907 : _sombre_1_guide_toit, _sombre_3_expert_resultats.
- ACAL1925 : _sombre_1_Largeur_m_, _sombre_5_Module_du_pan.
- ACAL1330bis : _3_apres_un_de_moins, _4_apres_enregistrer.
- ACAL1665bis : _4_phrase_carte.
- ACAL1719bis : _1_module_jinko, _5_guide_plan, _8_survol_2.

**NON ouvertes** :
- ACAL1193 : _3_expert_approbation, _3_expert_dossiers, _3b_retour_guide (couvertes par le JSON).
- ACAL2038 : _1, _4.
- ACAL1957 : _1, _2, _4.
- ACAL1650 : _1, _3.
- ACAL1737 : _1.
- ACAL1716 : _1, _1b, _2.
- ACAL1940 : _1, _3.
- ACAL1907 : _sombre_2.
- ACAL1925 : _sombre_2, _sombre_3, _sombre_4 (couvertes par le JSON).
- ACAL1330bis : _1, _2, _2_zoom, _3_clic_panneau, _3_haut_panneau, _4_delete.
- ACAL1665bis : _0, _1, _2, _3.
- ACAL1719bis : _0, _2, _3, _4, _5_survol, _5_zoom, _6_*, _7, _8_survol_1/3/4/5.

## FACULTATIF
- ACAL1650 D3 : le bloc du haut « Il manque ceci pour que la simulation parte seule » (5 lignes, `EtapeResultats.jsx::SimulationEnAttente`) et l'encart rouge (3 lignes) disent deux listes différentes pour le même blocage.
- ACAL1940 : la carte d'avant simulation (`ResultatAvantSimulation`) dit « Renseigner » pour « le panneau et l'onduleur ». C'est hors du périmètre écrit (ResultatIncomplet), mais c'est le même mot que celui que la tâche corrige.
- ACAL1716_1c : « Le devis portera : module Panneau Canadian Solar 710W · onduleur Huawei 10kW », alors que « Compatibilité du matériel : matériel non désigné ». Hors tâche, non analysé.
- La phrase de l'heure solaire dit « calculé pour le 20 juin 2028 » (bis_8_survol_2) alors que la date est le 15/12/2026. Hors tâche, non analysé.
