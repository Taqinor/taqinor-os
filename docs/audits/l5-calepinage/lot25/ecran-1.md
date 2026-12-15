# Rejeux à l'écran — session cloud « écran 1 » (calepinage, lot 25)

Session cloud du 15/12/2026. Code joué : `origin/dev-lot25` 2909ce1b8b, sur une pile de démonstration (`seed_demo` + `seed_catalogue`, base créée par `migrate --run-syncdb`, faux S3, Chromium seul, **faux PVGIS** : aucun chiffre de production n'a de valeur). Aucune tâche cochée, aucune PR, aucune fusion, aucun code produit modifié.
Liste : les tâches classées `ÉCRAN` dans `verdicts-cloud-ecrans-a.md` et `verdicts-cloud-outil-toit.md`, moins celles déjà prises par `tri-demo.md` (ACAL1193, 1508, 1643, 1644). Les tâches de la zone outil-toit dont le verdict des tests est composé (« + ÉCRAN ») ne sont jouées que pour leur clause d'écran : leur reste (test à écrire, texte, défaut) demeure.
Chaque verdict est rendu par un vérificateur neuf sur les captures, contre le texte entier ; détail clause par clause dans `docs/audits/acceptation/ACAL/traces/2026-12-15-cloud-1/verdicts/verdicts-P<n>.md`, traces et captures dans le même dossier.

## Totaux (59 jugées sur 59)

| verdict | nombre |
|---|---|
| SANS RÉSERVE | 8 |
| AVEC TEST NOMMÉ | 16 |
| NON COCHABLE | 20 |
| DÉFAUT | 8 |
| POSTE | 7 |

## Défauts (à part)

| id | entrée | attendu | vu |
|---|---|---|---|
| ACAL384 | `calepinage-visuel.spec.js` avec `--update-snapshots` sur dev-lot25 | « chaque écran a sa capture de référence » (8 bases) | 1 base sur 8 se pose (`calepinage-liste-clair`) ; la spec attend `cal-rail-onglets`, caché en Guidé ; `cal-onglet-panneau` est en `display: contents` (boîte 0 × 0, la capture expire) ; la base atelier obtenue est un aplat magenta |
| ACAL1301 | calepinage sans norme électrique choisie, `?onglet=schema`, 1440 × 900, clair et sombre | « le schéma occupe le centre (jamais coupé) » | le lien « Le côté réseau n'est pas encore dimensionné : choisissez la norme électrique dans les régla… » passe sous la carte Onduleur et sa fin est coupée (`SchemaUnifilairePanel.jsx::SchemaEnBlocs`, un `<text>` sans retour à la ligne) ; captures `ACAL1301-clair-schema.png`, `-sombre-schema.png` |
| ACAL1838 | `/calepinage/<id>/client`, 1440 × 900, calepinage simulé | clause 5 : « Soleil · 21 juin · 12 h », curseur 6 h–21 h | curseur 6 h–18 h (`atelier/BuilderToit.jsx`, `rp9-sun-hour` min 6 max 18) ; date « 20 juin » (solstice 2028 calculé, non compté comme défaut : à arbitrer face à la maquette) ; capture `ACAL1838-ecran.png` |
| ACAL1222 | dialogue PDF d'un devis résidentiel premium | le dialogue ne promet plus 3 pages à un devis qui en rend 4 (et D-AMOT-8 : le dialogue ne promet aucun nombre de pages) | sous « Inclure l'étude », le dialogue dit encore « … sinon le PDF garde ses 3 pages. » (`frontend/src/features/ventes/previewPdf.js:17` ; le test `DevisPdfDialog.noteCalcul.test.jsx:208` impose cette phrase) |
| ACAL1276 | `/calepinage` à 820 × 1180, menu replié puis ouvert | la barre du haut tient dans l'écran | `.header-right` finit à 849 px (replié) et 1025 px (ouvert) : avatar coupé, sélecteur de thème et menu utilisateur hors écran, sans défilement pour les atteindre ; cause lue : `.header-right { flex: 0 0 auto }` dans `frontend/src/styles/deploy/12-progression-mobile.css` |
| ACAL551 | glisser un panneau vers un obstacle, le bord, ou hors du pan | la cause du refus lisible en toutes lettres | l'info-bulle d'ombrage se dessine par-dessus la bulle de cause `#rp9-glisse-cause`, qui devient illisible (captures `ACAL551-3`, `-4`) ; cause lue : le `mousemove` de `apps/web/src/scripts/roof-tool-pro11.ts` (l.1645-1663) ne teste pas qu'un glissement est en cours |
| ACAL815 | calepinage de pompage, 1440 × 900, mode expert, onglet Pompage, 2 h de demande | « deux cartes côte à côte (une sous l'autre sur téléphone) » | au bureau les deux cartes de comparaison sont empilées (240 × 122 chacune) : `PompagePanel.jsx::ComparaisonReservoir` emploie `@lg:grid-cols-2` dans un panneau latéral de 384 px, qui n'atteint jamais ce seuil |
| ACAL1408 | cheminée de 3 m sur le pan, étape Panneaux, vue Plan, carte d'accès au soleil active | « le plus ombragé nettement plus sombre que ses voisins » | le panneau ombragé est plus pâle, pas plus sombre ; lu dans le code : `shadingEngine.ts::RAMPE_ATELIER` et `scene3d.ts::ecrireTeintesPanneaux` n'assombrissent jamais (ce n'est pas un effet du rendu logiciel). À rapprocher de la décision du 05/12 « rampe bleu → or » avant correction |

### Constats hors liste, vus en passant

- Fiche du calepinage dans le panneau latéral de l'étape Documents, 1280 × 720 (vu en jouant ACAL432, `FicheCalepinage.jsx`, grille `sm:grid-cols-3`) : « Responsable » déborde sur « Créé par », trois « demo_admin » superposés. À attribuer.
- Écran de connexion : quand le serveur rend une erreur 500 (base saturée ici), l'écran affiche « Identifiants incorrects » avec des identifiants justes ; attendu : un message d'erreur serveur. Vu une fois, non rejoué.
- Onglet Batterie, 1440 de large : « Enregistrer » et « Lancer la simulation » mesurent environ 32 px de haut (hors lettre d'ACAL792).
- État « carte indisponible » seulement (réseau fermé ici) : la pastille « Fond non affiché… » recouvre au téléphone la bande de chiffres, les boutons de zoom et le haut du contour (`ACAL1807-1`, `ACAL1807-2`, `ACAL1809-tel-1`) ; au bureau son texte touche le bord droit de la capsule.
- Vue client à 390 px : un disque blanc parasite au bord droit (`ACAL1906-2-client.png`).
- Calepinage simulé de la pile 2 : le rail dit Résultats « en cours » quand la barre de progression marque l'étape 4 « fait » ; le libellé « Documents » du rail déborde de sa pastille.
- `calepinage-maquettes.spec.js` annonce « État atteint » pour une planche prise carte indisponible : la spec ne regarde pas le bandeau de carte refusée.
- Schéma unifilaire dans le panneau latéral (Expert > Électrique) : bande très fine, libellés illisibles (vu par le joueur, non jugé).
- Résultats : « 4465 kWh par an » s'affiche sans séparateur de milliers (vu en jugeant ACAL1833).
- Onglet Batterie (vu en reprise d'ACAL970) : le refus dit « signalé en rouge » mais la liste n'a pas de contour rouge ; un même avertissement météo s'affiche 3 fois ; la déclaration serait perdue si l'on clique « Recalculer » avant « Enregistrer » (dit par le joueur, non rejoué).
- Vue client : pilule « Simulation à jour » là où la maquette écrit « Estimation », et « de votre consommation » au lieu de « de votre facture » (vu par le joueur d'ACAL1837, non retenu par le vérificateur comme clause : à arbitrer).
- Calepinage créé par l'API (vu en jugeant ACAL1547) : l'en-tête annonce 160 panneaux pour 16 dessinés ; deux réponses 409 à l'ouverture.
- Barre du haut à 1180 px : des icônes se chevauchent (⌘K, FR, cloche), hors lettre d'ACAL1276.
- Onglet Batterie (vu en reprise d'ACAL792) : l'état de charge reste à 80 % à 18 h et 19 h malgré une fenêtre de décharge 18 h–22 h. C'est un calcul sur faux PVGIS, non jugé : à vérifier au poste.
- Donnée de démonstration : la fiche de la batterie Deye BOS-B n'a pas de rendement aller-retour, aucun chiffre de batterie n'est produit pour elle (le message à l'écran est clair).
- Titre du panneau du lead sur 4 lignes à 390 px (vu en jouant ACAL1270).
- Boutons Plan / 3D : 38 px de haut, sous les 44 px (vu en reprise d'ACAL1801).
- Après rechargement (vu en jouant ACAL1921), l'en-tête passe de « 100 kW » à « 5 kW » sans explication. À vérifier : toit écrit par l'API, peut être un effet du montage.
- Artefact du montage, pas un défaut : les comptes d'en-tête de 144 à 168 panneaux pour 6 à 24 posés viennent des toits écrits par l'API, qui gardent les surfaces de pose de l'exemple (`builder.py::_compte_du_layout`).
- À arbitrer (ACAL1617) : ouvrir l'atelier avec `?mode=expert` met la coque en Expert, mais les cartes réservées à l'Expert qui appellent `useModeExpert()` sans argument restent masquées (graphe d'écrêtage ; d'après une recherche dans le code, aussi des blocs d'`EtapeResultats` et de `PanneauProduction`).
- À arbitrer (ACAL1834) : étape Documents à 1440 × 900 avec 20 contrôles : « Télécharger » et la note passent sous le bas de l'écran car l'aperçu prend la hauteur de la colonne des contrôles ; la maquette montre un aperçu de 626 px de haut.
- Générateur de devis, « Avec batterie seulement » (vu en reprise d'ACAL1205) : la cible affiche 2,84 kWc / 4 panneaux alors que les lignes en portent 6, et le conseil de recomposer revient après « Auto-remplir ». Le devis lié avertit « 16 panneaux en 1 chaîne » pour une pose de 6 (non jugé).

## Verdicts

| id | zone | verdict des tests | paquet | verdict | clause, test nommé, ou geste au poste |
|---|---|---|---|---|---|
| ACAL384 | ecrans-a | ÉCRAN | P1 | DÉFAUT | Défaut de la spec, pas de l'écran : voir « Défauts ». |
| ACAL385 | ecrans-a | ÉCRAN | P1 | NON COCHABLE | Le cliquet fonctionne, mais la base committée (34 contrôles / 4 tailles / 7 cibles) est périmée face aux 38 / 6 / 8 mesurés : spec rouge tant que la base n'est pas relevée, diff lu. |
| ACAL423 | ecrans-a | ÉCRAN | P1 | AVEC TEST NOMMÉ | Reprise : 13 touches abouties à 390 × 844, « Plein écran » en dernier, aucun défilement horizontal (les 2 touches expirées sont des boutons désactivés sans toit). `frontend/e2e/calepinage-atelier-telephone.spec.js` (l.71). Le cas iPhone réel relève d'ACAL482. |
| ACAL432 | ecrans-a | ÉCRAN | P1 | AVEC TEST NOMMÉ | Fiche et « Générer le devis » montrés en clair et en sombre, refus « Approbation » nommé. `frontend/src/features/calepinage/langageVisuel.test.mjs::ACAL479 : aucune classe héritée du site public, nulle part, sans exception` ; `BoutonDevis.test.jsx::refus 400 {approbation} : le bandeau dit « Approbation »`. |
| ACAL792 | ecrans-a | ÉCRAN | P1 | AVEC TEST NOMMÉ | Reprise : enregistrement réussi de « 10 h–14 h à 80 % », corps posté exact, état de charge 80 % relu après relance. `PanneauBatterie.test.jsx` (l.821) pour part et plafond. La clause de maquette ne s'applique pas (la maquette n'a pas ce bloc). |
| ACAL521 | ecrans-a | ÉCRAN | P1 | POSTE | Exige WebKit (iPhone, boussole). Reprise en Chromium émulé : douze visées puis « Profil d'horizon enregistré » vus ; « Caler le fond » non jouable sans carte. Geste au poste dans `verdicts/verdicts-P1.md`. |
| ACAL970 | ecrans-a | ÉCRAN | P1 | AVEC TEST NOMMÉ | Reprise : tableau « Par pan » simulé en colonnes distinctes, listes de 44 px, libellé cliquable ; batterie déclarée refusée en clair par l'onduleur choisi. Tests : `PanneauProduction.test.jsx` (l.237), `PanneauBatterie.test.jsx` (l.738, l.109). |
| ACAL1028 | ecrans-a | ÉCRAN | P1 | AVEC TEST NOMMÉ | Reprise : croquis et légende exacte (« Fiche technique incomplète : onduleur : nombre d'entrées MPPT ») en clair et en sombre, vrai schéma quand la fiche est complète. `SchemaUnifilairePanel.test.jsx` (l.226, l.252). |
| ACAL1275 | ecrans-a | ÉCRAN | P2 | AVEC TEST NOMMÉ | 390 px : la question « Confirmer et générer » est entière, sans toast ni défilement horizontal. `frontend/src/pages/ventes/ToitureDesign.calepinage.test.jsx::ACAL1275…` (l.207) porte « conception inchangée » et le toast d'Enregistrer. |
| ACAL1301 | ecrans-a | ÉCRAN | P2 | DÉFAUT | Voir « Défauts ». Le reste est montré (blocs, zoom, légende, cartouche, note bleue, PDF et DXF). |
| ACAL1336 | ecrans-a | ÉCRAN | P2 | AVEC TEST NOMMÉ | Contours dessinés et « Aucun aperçu » montrés en clair et en sombre. Le cas « image servie » repose sur `CalepinageList.test.jsx::ACAL1336…` (l.597). |
| ACAL1801 | ecrans-a | ÉCRAN | P2 | NON COCHABLE | Mesures de la coque tenues, boutons d'outils 44 × 44 (Plan / 3D : 38 px de haut). Manquent : le cadrage du toit dans la zone libre (aucun toit tracé sur la capture de reprise), l'état B2, la planche Main. |
| ACAL1804 | ecrans-a | ÉCRAN | P2 | NON COCHABLE | Pièces conformes à Toit et Panneaux ; reprise : barre d'outils d'Électrique à 44 px. Manquent : le thème sombre, la pilule à Panneaux et Électrique, la planche Main. |
| ACAL1806 | ecrans-a | ÉCRAN | P2 | NON COCHABLE | 14 planches écrites à la taille native. Planche Main rejouée : 12 des 15 libellés manquants viennent de l'état de démonstration (carte refusée, scène non enregistrée) ; 3 sont de vrais écarts face à `Main.dc.html` (« Retour aux calepinages », « Outils de dessin », « Tracer un pan » : absents de `frontend/src`). La planche n'est toujours pas prise sur un écran chargé et le test utilisateur de la partie 2 reste dû. |
| ACAL1807 | ecrans-a | ÉCRAN | P2 | POSTE | Exige WebKit iPhone 13. Chromium tactile : carte visible 366 px, tiroir 96 px, poignée qui bascule ; non montrés : l'état 2004, la bande sur une ligne, le menu de 44 px. |
| ACAL1809 | ecrans-a | ÉCRAN | P2 | POSTE | Exige WebKit iPhone 13. Chromium : bon bouton selon le pointeur, 44 px de haut, ouvre /releve ou /client ; compte de contrôles non comparé à la base. |
| ACAL1826 | ecrans-a | ÉCRAN | P3 | SANS RÉSERVE | Liste contre `Liste.dc.html` à la même taille : carte 1408 × 581 rayon 22, pied, pastille et bouton doré aux mesures de la maquette ; les écarts restants viennent du contenu réel. Captures `ACAL1826-ecran.png`, `-maquette.png`. |
| ACAL1827 | ecrans-a | ÉCRAN | P3 | NON COCHABLE | Reprise : toit créé par le geste, cotes du toit entier 12,4 × 8,6 désormais montrées. Reste : les deux lignes d'obstacles passent sous le pied du panneau et les obstacles ne sont pas typés. |
| ACAL1833 | ecrans-a | ÉCRAN | P3 | NON COCHABLE | Clauses 2 et 6 montrées en reprise. Manque la tuile Raccordement « Conforme », qui exige l'étape Électrique « fait » (non atteinte : 4 points à régler sur la démo). |
| ACAL1834 | ecrans-a | ÉCRAN | P3 | NON COCHABLE | État de la maquette (9 sur 10) non atteint : à 14 sur 20, « Télécharger » (y = 953) et la note (y = 1041) sortent du cadre à 1440 × 900 parce que l'aperçu s'étire avec la colonne des contrôles. À arbitrer : voir constats. |
| ACAL1835 | ecrans-a | ÉCRAN | P3 | POSTE | Exige WebKit tablette. En Chromium : environ 29 contrôles visibles contre ≤ 19 attendus, et aucune spec ne le mesure (à regarder au poste). |
| ACAL1836 | ecrans-a | ÉCRAN | P3 | POSTE | Exige WebKit iPhone (caméra, boussole). En Chromium chaque écart mesuré est tenu. |
| ACAL1837 | ecrans-a | ÉCRAN | P3 | POSTE | Exige WebKit iPhone et une 3D prête : le conseil « Glissez un doigt » n'est pas montré ; le reste est tenu en Chromium. |
| ACAL1838 | ecrans-a | ÉCRAN | P3 | DÉFAUT | Voir « Défauts ». |
| ACAL1840 | ecrans-a | ÉCRAN | P4 | AVEC TEST NOMMÉ | Reprise 2 : une seule tuile « Estimation de la pose » à 390 × 844 et à 1440, sans « au plus », à côté de `TelephoneClient.dc.html`. État incomplet : `VueClient.test.jsx` (l.581, l.672). Le libellé de la maquette est « Estimation » : à trancher (D-ACAL-88). |
| ACAL1617 | ecrans-a | ÉCRAN | P4 | NON COCHABLE | Pleine largeur et tuiles VAN/TRI/LCOE/Retour alignées (devis lié) montrées. Le graphe d'écrêtage n'est jamais rendu : avec `?mode=expert` seul, `HistogrammeEcretage.jsx` (qui appelle `useModeExpert()` sans `forceUrl`) rend `null`. À arbitrer : voir constats. |
| ACAL1725 | ecrans-a | ÉCRAN | P4 | SANS RÉSERVE | Quatre groupes visibles, ceux sans point repliés avec leur compte ; défilement interne 0 de `cal-pret-groupes` à `.cdoc-ecran` (19 contrôles, cas plus dur que le texte). Captures `ACAL1725-*`. |
| ACAL1906 | ecrans-a | ÉCRAN | P4 | POSTE | Exige WebKit (Safari iPhone). Tenu sous Chromium : zone de 44 px, piste de 6 px, atelier et vue client. Geste au poste dans `verdicts/verdicts-P4.md`. |
| ACAL1908 | ecrans-a | ÉCRAN | P4 | SANS RÉSERVE | `scrollTop = 99999` se relit 0 sur `main` et sur la page ; seul le tableau défile. Le texte cite `.layout-content`, qui n'existe plus. |
| ACAL1958 | ecrans-a | ÉCRAN | P4 | AVEC TEST NOMMÉ | Reprise 2 : incomplet 340 × 52 et clic vers Documents vus ; avant simulation 340 × 52 ; complet 330 × 104 (maquette) et clic vus. Clic avant simulation : `EtapeResultats.test.jsx` (l.214). |
| ACAL1986 | ecrans-a | ÉCRAN | P4 | AVEC TEST NOMMÉ | Étapes 1 à 3 montrées en clair et en sombre : un seul trait or, faites en neutre, distinctes des « à venir ». `EtapeToit.test.jsx::ACAL2003 — aux cinq étapes, un seul trait est doré : celui de l'étape courante` couvre les cinq. |
| ACAL1427 | ecrans-a | ÉCRAN | P4 | AVEC TEST NOMMÉ | Reprise : 5 libellés à 14 px en colonne, clair et sombre, comparés à la maquette. `SchemaUnifilairePanel.test.jsx` (l.241). |
| ACAL1442 | ecrans-a | ÉCRAN | P5 | SANS RÉSERVE | Reprise 2 : « 3 963 kWh/an » chiffré, sans chevauchement, clair et sombre (valeur et unité sur deux lignes : le texte n'exige pas une seule ligne). « MAD/an » reste « — » sur la démo (taille du lead ≠ pose). |
| ACAL1443 | ecrans-a | ÉCRAN | P5 | SANS RÉSERVE | Reprise 2 : plan joint, Calque, Rotation, Sommets A/B et Distance à 44 px, clair et sombre ; « Choisir un fichier » en français. Captures `ACAL1443r2-*`. |
| ACAL1445 | ecrans-a | ÉCRAN | P5 | AVEC TEST NOMMÉ | Bulle, boussole, Soleil, « À confirmer » et « Je ne la connais pas » montrés en clair et en sombre contre les maquettes. « Aucun panneau au Toit » : `EtapeToit.test.jsx::ACAL1945 — Guidé : la coque porte data-pose-masquee…`. |
| ACAL1547 | ecrans-a | ÉCRAN | P5 | SANS RÉSERVE | Reprise 2 : « Aller-retour » et le point de collecte relus après rechargement, y compris sur un toit créé par le geste à l'écran. Le « n° 14 » du texte est l'exemple d'un autre calepinage ; la clause exige le module enregistré. (Un seul pan joué par le geste, le texte en cite 3.) |
| ACAL1651 | ecrans-a | ÉCRAN | P5 | AVEC TEST NOMMÉ | Aucun POST `simuler`, aucune erreur, « Il manque… mode météo » affiché. `ToitureDesign.calepinage.test.jsx::ACAL1987 — version créée ⇒ AUCUN POST simuler…`. |
| ACAL1205 | ecrans-a | ÉCRAN | P5 | AVEC TEST NOMMÉ | Reprise 2 : en « Les deux », « Dimensionnement en cours — réessayez dans un instant. » est dans le cadre et rien n'est composé ; recomposition identique. « Avec batterie » seul en chargement : `DevisGeneratorEditBlocs.test.jsx` (l.196-197). |
| ACAL1211 | ecrans-a | ÉCRAN | P5 | SANS RÉSERVE | Phrase et lien visibles, ouverture dans le même onglet, la phrase disparaît une fois les factures saisies. Captures `ACAL1211-*`. |
| ACAL1222 | ecrans-a | ÉCRAN | P5 | DÉFAUT | Voir « Défauts ». Le cas du devis 72 (4 pages) n'existe pas sur la démo : POSTE pour ce seul cas. |
| ACAL1270 | ecrans-a | ÉCRAN | P6 | NON COCHABLE | Panneau du lead : retour à la ligne correct à 390 px, une ligne à 1024 px. Le jumeau `/installations/<id>` à 390 px, exigé par la tâche, n'a pas été joué. |
| ACAL1276 | ecrans-a | ÉCRAN | P6 | DÉFAUT | Voir « Défauts ». Repli par défaut, persistance et largeurs 1180 / 1440 tenus. |
| ACAL891 | outil-toit | DÉFAUT | P6 | NON COCHABLE | Clause d'écran : « pas de limite ⇒ pas de refus » montré ; le refus visible avec une limite basse ne l'est pas (exige une reconstruction du frontend : à jouer au poste). Reste hors écran : le DÉFAUT d'import des tests. |
| ACAL533 | outil-toit | TEST À ÉCRIRE | P6 | NON COCHABLE | Clause d'écran montrée (captures `ACAL533-1` à `-4`). Reste hors écran : TEST À ÉCRIRE (le « — », les libellés de provenance, le câblage des filtres). |
| ACAL551 | outil-toit | TEST À ÉCRIRE | P6 | DÉFAUT | Voir « Défauts ». Silhouette rouge/ambre et effacement au relâcher vus. |
| ACAL579 | outil-toit | TEXTE | P6 | NON COCHABLE | 13 pieds sans portée montrés ; les 7 pieds avec la portée saisie ne le sont pas (la scène 3D se redessine sans triangles), ni la réouverture, ni le cas vide, ni la visionneuse client. Reste hors écran : TEXTE. |
| ACAL584 | outil-toit | TEST À ÉCRIRE | P6 | NON COCHABLE | Clause d'écran montrée (captures `ACAL584-centre`, `-justifie`, `-droite`, `-gauche`). Reste hors écran : TEST À ÉCRIRE (revalidation, mot « obstacle »). |
| ACAL729 | outil-toit | TEST À ÉCRIRE | P6 | NON COCHABLE | Clause d'écran montrée (captures `ACAL729-survol-0`, `-3`). Reste hors écran : TEST À ÉCRIRE (100 % inventé, mauvais module, hors plan). |
| ACAL815 | outil-toit | ÉCRAN | P7 | DÉFAUT | Voir « Défauts ». Champs de 44 px et empilement au téléphone tenus. |
| ACAL821 | outil-toit | TEST À ÉCRIRE + ÉCRAN | P7 | NON COCHABLE | Clause d'écran montrée (captures `ACAL821-1` à `-4`). Reste hors écran : TEST À ÉCRIRE (« un kW vide n'est jamais envoyé »). |
| ACAL865 | outil-toit | TEXTE + ÉCRAN | P7 | NON COCHABLE | Clause d'écran montrée (capture `ACAL865-1`). Reste hors écran : TEXTE à corriger (réussis dépliés, compte limité à l'étape). |
| ACAL1408 | outil-toit | ÉCRAN | P7 | DÉFAUT | Voir « Défauts ». Non montrés non plus : légende en 6 paliers chiffrés, « 2 panneaux à l'ombre », carte « Retirer / Garder ». |
| ACAL1820 | outil-toit | ÉCRAN | P7 | NON COCHABLE | L'ombre 3D bouge bien entre 12 h et 16 h, mais les captures sont au 20 juin au lieu du 20 décembre demandé ; le cas « mouvement réduit » n'a pas été joué. |
| ACAL1921 | outil-toit | ÉCRAN | P7 | SANS RÉSERVE | Saisie de 98, « Enregistrer », rechargement : le champ relit 98 (sans « Enregistrer », la valeur est perdue, comme attendu). Captures `ACAL1921-*`. |
| ACAL1944 | outil-toit | ÉCRAN | P7 | NON COCHABLE | Onduleur non placé, donc pas de pastille « Onduleur » ; le libellé « Chaîne 1 » est coupé sous la carte du haut en 3D. À rejouer avec l'onduleur placé. |
| ACAL1984 | outil-toit | ÉCRAN | P7 | AVEC TEST NOMMÉ | Panneaux teintés, pas noirs, en 3D (6 panneaux au lieu des 11 du texte). `apps/web/src/scripts/roofPro11/scene3d.test.ts` (l.636, « …n'est pas noire »). |
| ACAL2042 | outil-toit | ÉCRAN | P7 | AVEC TEST NOMMÉ | Contour or et 4 poignées en clair et en sombre, cotes 12,4 / 8,1 inchangées. `zones.test.ts` (l.1958). |
| ACAL2069 | outil-toit | TEST À ÉCRIRE | P7 | NON COCHABLE | Clause d'écran montrée (4 captures, Plan et 3D, clair et sombre). Reste hors écran : TEST À ÉCRIRE (jumeau « zone nue »). |
| ACAL2081 | outil-toit | TEST À ÉCRIRE | P7 | NON COCHABLE | Montré sur un pan nu ; un pan avec obstacle est refusé avec motif ; la puce expert « Toit plat » n'a pas été jouée. Reste hors écran : TEST À ÉCRIRE. |
