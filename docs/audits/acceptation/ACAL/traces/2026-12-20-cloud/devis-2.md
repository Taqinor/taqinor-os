# Preuves en direct — devis, voie 2 (lot 64, 2026-12-20, session cloud)

Branche `lot64/preuves-devis-2`, rejouée sur origin/lot64/assemblage **0dd23ff314** puis quatre corrections de cette voie (ci-dessous). Chaque correction : test rouge d'abord dans un module existant, mutant attrapé, puis seconde passe indépendante.

Pile de revue locale : base `erp_l64p` sans migrations (`migrate --run-syncdb`, réglages hors dépôt), `seed_demo` + `seed_catalogue`, front construit (`VITE_E2E=1`, `vite preview` + relais vers l'API), worker Celery réel, stockage de fichiers simulé (moto). **Pertes par défaut de la société renseignées avant tout chiffre** : profil de départ appliqué (16 valeurs sourcées), mode météo pluriannuel, fenêtre 2020-2021 (saisies de la pile). **Météo synthétique** : un faux PVGIS local (ciel clair atténué, données inventées) remplace PVGIS, bloqué par le proxy de la session — les kWh vus ici ne sont pas des chiffres de site réels. Sans WebKit. Données inventées uniquement (préfixes P1G*/P2G*), jamais la copie anonymisée ; aucun envoi réel, aucune acceptation client.

Méthode : deux passes indépendantes par tâche (deux relecteurs neufs, aucun n'a écrit le code, données différentes). PASS/FAIL par clause avec la valeur vue ; une clause non jouable à l'écran renvoie au test nommé après lecture de son assertion (D-ACAL-183) ; une clause remplacée par une décision est dite REMPLACÉE avec son id. Captures légères (largeur 900 px) : `captures/`.

Sha rejoué : **0dd23ff314** (origin/lot64/assemblage). Corrections de cette voie, au-dessus :
- aee66f2f15 — ACAL737 : histogramme d'écrêtage lisible (une étiquette d'axe sur quatre, borne au bord de sa classe, « Borne » au-dessus des barres).
- cd4e3aac66 — ACAL1928 : la valeur de départ d'une perte est nommée en mots au rapport (« Pertes ohmiques DC »), plus sa clé interne.
- 80d7f7e348 — rapport d'étude : « longueur de chaîne calculée None contre 13 » → la plus longue chaîne des pans.
- d646e45354 — même défaut à l'écran Matériel électrique (« null m ») → la plus longue chaîne, en modules.

Preuves de tests conservées (lancées par l'orchestrateur, base de test dédiée) : back 1 — test_pret_a_envoyer, test_acal_regle_de_copie, test_cal171_planche, test_acal_ombrage_servi, test_acal_liste_blanche_3d_publique, test_api_generer_devis, test_acal_generer_devis_portes, test_acal_resync_annonce, test_acal_cible_lead, test_calx169_ohmique_dc : « Ran 419 tests … OK » ; back 2 (noms listés, -v 2) — test_cal211_plan_pose, test_calx297_rapport_etude, test_acal_materiel_electrique, test_acal_plan_pose_dossier, test_acal_regle_de_copie : « Ran 299 tests … OK » ; front — BoutonDevis, AffectationChaines, commun/PretAEnvoyer, production/ : 11 fichiers, 521 tests OK ; electrique/ : 9 fichiers, 246 OK ; site public estimatorRuntimePro10Pro11.test.ts : 75/75. Les réserves « log non conservé » des tableaux ci-dessous portent sur les comptes annoncés par les relecteurs ; les modules cités sont couverts par ces journaux.

Captures : `captures/devis-2/` (JPEG, 900 px de large au plus). Les chemins `out/…`, `pdf/…`, `p2g1/…` des tableaux sont des sorties de la pile de revue, gardées hors dépôt (non commitées).

## ACAL590 — Plan de pose : feuille A4 par pan
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| Après l'A3 d'avant, une page A4 paysage par pan posé, titrée « Pan <libellé> — plan de pose » | PASS : 4 pages (A3 + 3×A4 841,89×595,28) | PASS : cal 34 = A3 + 3 A4 ; cal 35 = A3 + 2 A4 ; titre « Pan Sud — plan de pose » | pdf/P1G1-2-plan-pose.pdf ; captures/devis-2/ACAL590-pan-sud-p1.jpg ; captures/devis-2/P2G1-ACAL590-pan34-p2-2.jpg |
| Pan de 2 chaînes : 2 teintes, numéros, 2 flèches (critère « fini quand ») | PASS : Pan Sud 2 teintes, n° 1–12, 2 flèches, « Chaîne 1 — 6 modules sur ce pan » | PASS : chaîne 1 bleue (1-6), chaîne 2 orange (7-12), 12 numéros, 2 flèches | mêmes captures |
| Teinte = celle de l'écran (PALETTE_CHAINES) | — | PASS : bleu rgb(36,130,214) de couleur_chaine = bleu de la feuille | p2g1/el34.json (cité par P2, non rouvert) |
| Jamais de « + » / « − » | REMPLACÉE (D-ACAL-200, amendement porté par la tâche) : + au 1er et − au dernier module de chaque chaîne, présents | REMPLACÉE (D-ACAL-200) : même constat via ACAL1719 ; P2 avait signalé « contradiction du texte » : levée, le texte de la tâche est amendé | pdftotext des deux passes ; test_cal211_plan_pose.py::test_une_chaine_a_cheval_sur_deux_pans_a_une_fleche_par_pan (assert count('>+</text>')/('>−</text>')) |
| Légende « sens de numérotation — la polarité se vérifie sur site » seulement avec flèche | PASS (légende vue) | PASS : présente avec chaîne, absente de la feuille sans chaîne (cal 42) | captures/devis-2/P2G1-ACAL1935-p42-p2-2.jpg |
| Barre d'échelle, nord, pied avec l'empreinte | — | PASS | captures P2G1-ACAL590-pan34-p2-2.png |
| Module sans emprise figuré par son centre | — | PASS (cal 34/35 : points + numéros teintés) | captures P2G1-ACAL590-pan34-p2-2.png |
| Chaîne à cheval sur 2 pans « suite sur <pan> », une flèche par pan | NON JOUÉE (la simulation n'en produit pas) | NON JOUÉE (affectations jamais à cheval) | COUVERTE par test_cal211_plan_pose.py::FeuilleDePanTest::test_une_chaine_a_cheval_sur_deux_pans_a_une_fleche_par_pan : assertion lue (1 flèche par feuille, + sur A, − sur B, « suite sur Pan B » / « suite sur Pan Sud »). Résultat OK : p2g1_tests2.log Ran 26 dont 25 OK (la seule erreur est la commande de P2) |
| Sans chaîne publiée : modules neutres + MENTION_NON_CHAINE | — | PASS en pratique (cal 42 « Électrique non chaîné — chaînes non calculées ») | captures/devis-2/P2G1-ACAL1935-p42-p2-2.jpg |
| Pan sans module : pas de feuille ; aucun montant ; A3 inchangé | NON JOUÉE | NON JOUÉE à l'écran | COUVERTE par test_cal211_plan_pose.py::test_un_pan_sans_module_n_a_pas_de_feuille (assertion lue : 1 feuille, [] sans module) ; passe 1 cite « Ran 88 OK » (P1G1-tests1.log) ; « aucun montant » et « A3 inchangé » : NON VÉRIFIÉ (aucun test nommé lu) |
| Preuve en direct : numéros lisibles à 1 m imprimés | NON JOUÉE (pas d'impression) | NON JOUÉE | — |
Désaccord entre passes : aucun sur le fond ; P1 juge les + / − « petits, blancs à liseré blanc », P2 « quasi invisibles sur module sans emprise » : même constat.
Défauts : (1) lisibilité des + / − (blanc cerné de blanc, F-590-1 de P1, P2G1-F1) : DÉCRIT, non corrigé (plan_cablage.py::signes_de_bout, partagé avec le plan de câblage). (2) P2G1-F2 : sur une donnée à modules qui se chevauchent (entraxe 1,2 m pour 2,38 m) le « − » se pose sur le numéro : DÉCRIT, donnée jugée irréaliste par P2, non confirmé.

## ACAL834 — Section « Pompage » du rapport d'étude
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| Sans dimensionnement : section omise | NON JOUÉE (pas de 2e calepinage) | PASS : cal 35 avant POST, 0 occurrence de « pompe/pompage », sommaire compris | p2g1/pdf/rapport-pomp-35.txt (cité, non rouvert) |
| Après POST pompage/ : section imprimée et au sommaire | PASS : sommaire « Pompage … 16 », page 16 | PASS : « Pompage … 17 », page 17 | captures/devis-2/ACAL834-pompage-p1.jpg ; p2g1/pomp-resp-35.json |
| Entrées (HMT saisie, débit, heures, réservoir, besoin), source de la HMT | PASS : 62,4 ; 8,0 ; 7 h ; 60 ; 45, « saisie » | PASS : — / 6,5 / 6,0 / 40,0 / 30,0 = valeurs servies | pdf/r.txt ; rapport-pomp-35.txt |
| HMT et ses quatre composantes avec source | — | PASS : 62,2 « calculée » + 5 composantes servies toutes imprimées | rapport-pomp-35.txt |
| volumes null ⇒ « Volumes mensuels : non calculés. », aucun m³ | PASS | PASS | idem |
| Autonomie en jours, avertissements, date « Dimensionnement du … » | PASS : 1,3 j, avertissement lisible, date | PASS : 1,3 j, avertissement en mots, « Dimensionnement du 20/12/2026 17:43 » ; 2e avertissement servi non imprimé (choix du test « réserves lisibles sans clé ») | idem |
| Pompe retenue, variateur, 12 volumes, couverture, source d'irradiation | NON JOUÉE (pompes du catalogue sans prix/courbe) | NON JOUÉE (aucune pompe à courbe chiffrée) | COUVERTE par test_calx297_rapport_etude.py::AssemblageTest::test_pompage_enregistre_imprime_tel_que_servi : assertion lue (62,4 ; Variateur VEICHI ; 1 441,3 ; 103,3 ; date ; pas de « pvgis_live » ni « calculee »). OK : p2g1_tests3.log Ran 13 OK (PompageTest), P2 l'a lancé |
| Aucun code interne à l'impression | PASS « tout en français » | PASS | pdf/r.txt |
Désaccord : aucun. Note : P1 écrit « test_calx297 OK Ran 113 » : aucun log de 113 conservé (NON VÉRIFIÉ) ; le test nommé ci-dessus est prouvé par p2g1_tests3.log (Ran 13 OK) seulement si la classe PompageTest l'inclut (annoncé par P2, le log ne liste pas les noms). Note sur le nom : P2 a d'abord visé AssemblageTest (erreur de commande, log tests2), la classe lue est bien AssemblageTest dans wt-67 mais P2 a rejoué PompageTest : écart de nom NON ÉLUCIDÉ, sans conséquence sur le PASS à l'écran.
Défauts : aucun.

## ACAL1928 — Pertes non renseignées en mots, aucun code interne
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| Rapport (p. 3 et 12) sans code interne | FAIL : le rapport imprimait « valeur de départ du réglage « ohmique_dc_conception_pct » » (aussi ohmique_ac…, indisponibilite_forfait_pct), même dans cascade/etapes[*]/entree/mention de l'API (F-1928-1) | PASS sur le build corrigé : regex mot_mot / a.b_c = 0 hit ; « valeur de départ du réglage « Pertes ohmiques DC » », « Indisponibilité », « Pertes ohmiques AC » | P1G1 : captures/devis-2/ACAL1928-cascade-p1.jpg ; P2 : p2g1/pdf/rapport-34.txt l. 483-490. Corrigé : commit cd4e3aac66 ; test_calx169_ohmique_dc.py::ValeurDeConceptionTest::test_sans_cable_la_valeur_de_conception_s_applique_dite_supposee : assertion lue (assertIn « « Pertes ohmiques DC » », assertNotIn(CLE_CONCEPTION)) ; log : orch-tests-back.log l. 9514 « … ok » |
| Phrase « Pertes non renseignées (poussière, première exposition, câbles côté continu…) » (socle manquant) | NON JOUÉE (le profil de départ remplit le socle) | NON JOUÉE (socle renseigné, « Pertes totales 39,9 % ») | COUVERTE par test_calx297_rapport_etude.py::PertesNonRenseigneesEnMotsTest : assertions lues (« LID (première exposition) », « pertes ohmiques DC » présents ; ohmique_dc, qualite_module, ` lid,` absents ; stocké intact). Résultat : p2g1_tests1.log Ran 6 OK (annoncé par P2 pour cette classe + PompageSansSimulationTest ; le log ne liste pas les noms) ; absent d'orch-tests-back.log |
| Onglets Pertes et Production sans code | PASS sur Résultats/Pertes/Production : « 0,64, sous le seuil bas de 1,00 réglé par la société » ; texte identique entre onglets (clic d'onglet possiblement sans effet, à revoir) | PASS : onglet Pertes relu (aria-selected), texte différent de Production (17 575 vs 22 446 car.), 0 code | out/P1G1-tabs.json ; p2g1/tabs-34.json ; captures/devis-2/P2G1-ACAL1928-34-Expert-pertes-p2.jpg |
| « Rapport panneaux / onduleur trop bas » au lieu de electrique_societe.seuil_bas_dc_ac | PASS (cal 2 : 0,64 sous le seuil) | NON JOUÉE (motif absent de ses calepinages) | out/P1G1-tabs.json ; test_calx297 ::test_ecran_production_sans_chemin_pointe_stocke_intact (assertNotIn « electrique_societe. ») lu |
Désaccord entre passes : levé par le correctif (P1 FAIL sur le build d'origine, P2 PASS sur cd4e3aac66 ; P2 a lancé ses simulations après le correctif, P1 avant : les deux lectures sont cohérentes).
Défauts : F-1928-1 (clé brute au rapport) : CORRIGÉ (cd4e3aac66). P2G1-F3 : « longueur de chaîne calculée None contre 13 à la conception (écart -5) » au rapport (cal 34, aussi « None contre 9 » cal 39) : CORRIGÉ (80d7f7e348 ; la phrase cite la plus longue chaîne des pans) ; test test_acal_materiel_electrique.py::test_acal1953_pans_de_longueurs_differentes_jamais_none_dans_la_phrase : assertion lue (par_pan {'A':8,'B':10}, dossier 13 ⇒ assertIn « longueur de chaîne calculée 10 contre 13 », assertNotIn « calculée None »). Rouge avant le correctif (sortie « calculée None contre 13 »), mutant min() attrapé ; passe dans le journal du second lot de tests (Ran 299 OK). Seconde passe indépendante : PASS, et elle a trouvé le jumeau à l'écran « Longueur de chaîne null m » (VerdictElectrique), CORRIGÉ (d646e45354 : la plus longue chaîne, en modules ; test rouge dans VerdictElectrique.test.jsx, mutant min() attrapé, dossier electrique 246/246).

## ACAL1935 — Cotes du plan de pose (sans chevauchement ni débordement)
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| « 0,00 m » ne chevauche pas N/O ; « 0,82/0,84 m » ne touche pas E | PASS : pdftotext -bbox pages 2–4, aucune boîte ne se recoupe (écart mini ≈ 4 pt) | PASS : cal 41 « Pan Etroit » (« 0,70 m » finit à 161,5, « O » à 165,9 ; « 0,12 m » à 155,2, « E » à 160,3) ; « Pan Large » aucun recoupement | pdf/bb.html ; captures/devis-2/ACAL1935-cotes-pan-est-p1.jpg ; captures/devis-2/P2G1-ACAL1935-p41-p2-2.jpg |
| Aucun texte hors page (x ≥ 0) | PASS : x min 32,4 pt | PASS : min xMin 28,3 pt, min yMin 23,2 pt, cal 34/38/39/40/41/42 | pdf/bb.html ; p2g1/pdf/*.bbox |
| Cas d'origine « 0,00 m » tourné coupé à x = −1,8 ; « 0,82 m » sur le E | NON JOUÉE (géométrie absente) | NON JOUÉE (rives de 0,10 à 0,91 m, jamais 0,00 ni 0,82) | COUVERTE par test_cal211_plan_pose.py::CotesDeRiveSansChevauchementTest (verifier : 8 boîtes, x0 ≥ 0 et y0 ≥ 0, aucun recoupement) et ::test_acal1935_cote_verticale_au_cadre_gauche_reste_dans_la_feuille / ::test_acal1935_zone_contre_la_rive_ouest_aucun_texte_hors_de_la_feuille : assertions lues. Résultat : P1G1-tests1.log Ran 88 OK ; p2g1_tests2.log 25 OK. Le test nommé dans la tâche (test_acal_plan_pose_dossier.py, « boîtes de texte… ») : Ran 3 OK dans P1G1-tests1.log (nom non listé, assertion non lue) |
| Pan très étroit (marges 0,10 m) | — | PASS pour les chevauchements (0) ; « S » collé au numéro « 2 » (2 pt) | captures/devis-2/P2G1-ACAL1935-p42-p2-2.jpg |
Désaccord : aucun.
Défauts : P2G1-F4 (S4) : pan à marge 0,10 m, cotes N/S posées en travers des modules, lettres contre le numéro : DÉCRIT, donnée limite fabriquée par P2, non corrigé.

## ACAL703 — Pastille « inhabituel » et plage du total (Pertes, Production)
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| Étape sans fourchette : ni pastille ni phrase | PASS : plages={total:null,etapes:{},sans_bande}, rien sous « Pertes totales 18,9 % » | PASS (pile réelle) | out/res6.json ; txt-6-Expert-pertes.txt ; out/P2G2-703-36.json ; captures/P2G2-703-36-*-p2.png |
| Pastille « inhabituel » + infobulle « Hors de la plage publiée (min–max %) » + lien « Voir la page source » (Pertes et Production) | NON JOUÉE (aucune fourchette servie par la pile) | PASS par réponse /resultat/ INJECTÉE dans le navigateur (infobulle « 1,0–2,0 % », lien « Voir la page source » présent dans le json) : non prouvé côté serveur | captures/devis-2/P2G2-703-36inj-Pertes-p2.jpg, -Production-p2.png, -hover-p2.png ; out/P2G2-703-36inj.json. Tests : DiagrammePertes.test.jsx « expert : pastille texte + infobulle + lien source sur l'étape hors bande ; rien sans entrée » ✓ (orch-tests-front.log l. 43) |
| Phrase « Dans/Hors de la plage habituelle » seulement si plages.total servi | PASS cas négatif ; cas positif NON JOUÉ | PASS (injecté) ; total non servi = rien | P2G2-703-36inj-heros-p2.png ; PanneauProduction.test.jsx « expert + bande totale servie… » ✓ l. 263 et « sans bande totale servie, ou en guidé : aucune phrase » ✓ l. 275 |
| Niveau expert seulement (phrase et pastille) | NON JOUÉE en direct | NON JOUÉE en guidé avec plage injectée ; P2 soupçonne que la phrase Pertes de TuilesResultat n'est pas filtrée en guidé (« à vérifier ») | COUVERTE par DiagrammePertes.test.jsx « guidé ou sans bande servie : aucune pastille » ✓ l. 44 et « en guidé, aucune pastille même avec une bande inhabituel servie » ✓ l. 52 ; la phrase en guidé : couverte par le test l. 275 (titre « ou en guidé : aucune phrase »), assertion non relue |
Désaccord : aucun (P1 ne joue pas le cas positif ; P2 le joue par injection).
Défauts : cas positif jamais vu de bout en bout avec une plage servie par le serveur (aucune page publiée accessible) : DÉCRIT. Texte « Aucune fourchette habituelle… » gris clair peu contrasté sur les étapes omises (mineur, P2) : DÉCRIT.

## ACAL709 — Tuile « De la consommation »
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| Valeur = taux_couverture × 100, indice « Part de la consommation couverte par le solaire » | PASS : 49 % (2745,5 / 5607,7) | PASS : cal 36, 0,4046 ⇒ 40 % ; res36 : taux_couverture = taux_autonomie = 0,4046 | captures/devis-2/ACAL709-conso-p1.jpg ; P2G2-709-36-expert-p2.png ; out/P2G2-res36.json |
| taux null ⇒ « non calculée » + motif servi, jamais 0 | PASS (« L'autoconsommation n'est pas calculée : saisissez la consommation… ») | PASS en expert (cal 37) ; en GUIDÉ : REMPLACÉE par « — » + motif (D-ACAL-187 d'après P2 ; id vérifié dans decisions.yml : tuile non servie reste en place avec « — » et la raison ; que la décision couvre cette tuile précise : plausible, non relu au code) | captures/devis-2/ACAL709-sansconso-p1.jpg ; P2G2-709-37-expert-p2.png, -guide-p2.png. Test : PanneauProduction.test.jsx « taux null : « non calculée » et le motif servi » ✓ (assert « non calculée », « Aucune courbe de charge saisie. », pas « 0 % ») |
| « (batterie comprise) » si apres_batterie | NON JOUÉE (pas de batterie) | NON JOUÉE | COUVERTE par PanneauProduction.test.jsx « expert : 71 % (batterie comprise) ; en guidé : aucune tuile » : assertion lue (« (batterie comprise) », pas « 62 % »), ✓ orch-tests-front.log l. 308 |
| Niveau expert seulement | PASS : en guidé ni tuile ni bloc acal443-heros | DÉSACCORD : en guidé P2 voit une tuile « v2 » (anneau 40 % ou « — » + motif) | txt-6-guide-production.txt ; P2G2-709-36-guide-p2.png. Le test lu affirme que le testid acal709-couverture est absent en guidé : la tuile vue par P2 est donc un autre élément (la capture n'a pas été rouverte : NON TRANCHÉ) |
| Tuile dans la rangée du chiffre héros / même ligne que les autres | PARTIEL (P1G2-F4) : rangée pleine largeur sous les 3 autres | PARTIEL : rangée pleine largeur SOUS les 3 Stats | les deux captures expert |
Défauts : placement sous la rangée (accord des deux passes, mineur) : DÉCRIT. Désaccord guidé non tranché : à regarder sur capture.

## ACAL737 — Histogramme d'écrêtage (Électrique > Verdict électrique)
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| Carte en expert, phrase « X % de l'énergie des panneaux est perdue : l'onduleur plafonne à 5 kW » (valeurs servies) | PASS (2,7 % = API 2,742 ; 5 kW). Titre « Écrêtage de l'onduleur » au lieu de « Panneaux pour l'onduleur » | PASS : cal 36 « 11,4 % … 5 kW » à 900 et 1440 px | captures/devis-2/ACAL737-histogramme-p1.jpg ; out/P2G2-737-36-expert-900.json |
| Barres (25) + ligne verticale à la borne + table équivalente conservée | FAIL partiel sur le build d'origine : ligne au milieu de la barre 5–5,25 (lit ~5,1), « Borne » chevauche une barre, étiquettes d'axe illisibles et superposées (900 et 1440 px) | PASS sur le build corrigé : ligne x=552 = bord gauche de la barre 5–5,25 (554–570) à 900 px ; 1283 à 1440 px ; étiquettes 12 px une sur 4 ; à 1440 px serrées (7 px d'écart) mais lisibles | Corrigé : aee66f2f15 ; capture orchestrateur vue : étiquettes d'axe lisibles, ligne pointillée « Borne » au bord de la barre « 5 », étiquette au-dessus des barres. Test rouge HistogrammeEcretage.test.jsx « ACAL737 (20/12) — 25 classes : une étiquette d'axe sur quatre, la ligne au bord de sa classe » : assertions lues (25 barres, 7 étiquettes, x ligne entre xBarre(19) et xBarre(20), « Borne » au-dessus), ✓ orch-tests-front.log l. 483 |
| Table : « de – à kW », kWh, « au-dessus de la borne » en mots | PASS | PASS (14 lignes de 5 à 8,25 kW) | json ; test « l'exemple du contrat… » ✓ l. 445 |
| Légende « La comparaison est approchée : le rendement de conversion n'est pas retiré » | PASS | PASS | capture corrigée (légende vue) |
| Cible tactile 44 px (« Voir le tableau ») | FAIL : bouton haut de 24 px (P1G2-F3b, mesure DOM) | non mesurée ; bouton replié par défaut | DÉFAUT passe 1 : NON TRANCHÉ après correctif (rien dans le commit rapporté sur la cible tactile : NON VÉRIFIÉ) |
| Guidé ⇒ carte absente | PASS | PASS (aucun testid acal737) | txt-6-guide-verdict-electrique.txt ; captures/devis-2/P2G2-737-36-guide-900-p2.jpg ; test d734e3184a (guidé) |
| Étape omise ⇒ « Écrêtage non calculé : » + motif ; périmée/jamais simulée ⇒ rien ; distribution null ⇒ motif 14 px | NON JOUÉE | NON JOUÉE | COUVERTE par HistogrammeEcretage.test.jsx « distribution null : le motif servi remplace le graphe ; étape omise : « Écrêtage non calculé » » ✓ orch-tests-front.log l. 491 (assertion non relue) |
| Cal 37 (borne 10 kW, 0 %) | — | PASS « 0,0 % … 10 kW », pas de ligne, 9 barres ; borne hors de l'axe (mineur) | captures/devis-2/P2G2-737-37-expert-900-p2.jpg |
Désaccord : fond levé par le correctif (P1 FAIL sur l'ancien build, P2 PASS sur le corrigé).
Défauts : P1G2-F1 (étiquettes illisibles), P1G2-F2 (borne au milieu d'une barre) : CORRIGÉS (aee66f2f15). P1G2-F3 (titre « Écrêtage de l'onduleur » ≠ « Panneaux pour l'onduleur » de la maquette) : DÉCRIT, mineur. P1G2-F3b (cible 24 px au lieu de 44 px) : DÉCRIT, non corrigé à ma connaissance. Cal 37 : borne hors axe : DÉCRIT, mineur.

## ACAL853 — Total Production = carte reco (site public)
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| #rp9-reco-prod == #rp9-areas-total-prod, toit fermé à un pan | NON JOUÉE : fond de carte non configuré, outil « Chargement… » ; test NON EXÉCUTABLE (apps/web sans node_modules) | PASS par test : estimatorRuntimePro10Pro11.test.ts 75/75 | out/t853.log ; out/P2G2-vitest853.log. Assertion lue : l. 2183 expect(txt('rp9-areas-total-prod')).toBe(txt('rp9-reco-prod')) (cas « #rp9-reco-prod == #rp9-areas-total-prod », l. 2176) |
| Carte non peinte ⇒ calcul d'aujourd'hui ; deux pans ⇒ Total = somme des zones | NON JOUÉE | NON JOUÉE à l'écran ; couverte seulement dans les 75 du fichier (cas non nommés, NON VÉRIFIÉ) | — |
| Jeu à l'écran dans un navigateur | NON JOUÉE | NON JOUÉE : l'outil toit exige un moteur de carte réel, seul le harnais jsdom le trace ; aucun serveur astro lancé | — |
Désaccord : aucun (preuve par test uniquement, aucune preuve à l'écran).
Défauts : aucun. Hors tâche (P2) : onduleur Huawei 10 kW mono refusé « Aucun onduleur n'est désigné » ; ResultatHeros ignore ?mode=expert ; à 900 px Guidé/Expert est dans « Plus » : DÉCRITS, non vérifiés.

## ACAL858 — PLAN_AUDIT_CALEPINAGE — Contrôles électriques du « prêt à envoyer ? »
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| Sans onduleur désigné : « matériel non désigné », jamais ok | PASS : « Matériel électrique désigné — Non désigné » orange (cal 3, 4, 5) | PASS : orange « Non désigné » + geste (cal 16-18) | captures/devis-2/P1G3-c5-cadre-devis.jpg ; out/P1G3-api.json (materiel_designe a_regler « Non désigné », cause « onduleur non désigné ») ; out/P2G3-pans.json (panel cal 16) |
| tension_froid / orientation_mppt / ratio_dc_ac / chutes_tension / terre_protections avec valeur_texte + température | NON VÉRIFIÉ : « 415,4 V sous 600,0 V à -5,0 °C » et « ratio Non calculé » absents de out/P1G3-api.json (valeur 415 introuvable ; seuls chutes/terre « 1 point » y sont) ; chutes et terre « 1 point » : PASS | PASS : « 467,3 V sous 500,0 V à -5,0 °C », orientation « 1 point », chutes et terre « 1 point », ratio « 2,70 pour 1,35 au plus » (cal 19) | out/P2G3-858-19.json ; out/P2G3-pret-19.json ; captures/devis-2/P2G3-ACAL858-electrique-19-p2.jpg |
| ratio_dc_ac sans plage jugé par la borne 1,35 du devis (D-ACAL-91, amendement 15/12) | NON JOUÉE à l'écran ; le json montre pourtant le bloc ratio_dc_ac : valeur null, borne 1.35, borne_source « règle du devis » (sans matériel) | REMPLACÉE (D-ACAL-91) : PASS « 2,70 pour 1,35 au plus (règle du devis) » | out/P1G3-api.json ; out/P2G3-858-19.json |
| état 3 valeurs : « à compléter : N points » / « bloquant : N » | REMPLACÉE (D-ACAL-198) : écran « Dossier électrique — À compléter » sans N : PASS | REMPLACÉE (D-ACAL-198) : PASS sans N | captures/devis-2/P1G3-c3-cadre-devis.jpg ; out/P2G3-res18.json |
| ligne « bloquant : N » du dossier | NON JOUÉE dans le prêt à envoyer (couverte par test, log non conservé : NON VÉRIFIÉ) | Affichée « Détaillé ci-dessous » (info) : choix N4 anti double compte, non littéral : PASS constaté | out/P2G3-pret-19.json (valeur_texte « Détaillé ci-dessous ») |
| test test_pret_a_envoyer | « OK, Ran 114 » : NON VÉRIFIÉ (aucun log) | — | — |
Écarts : lecture à l'écran de la clause « bloquant : N » non littérale (D-ACAL-198 / N4) ; phrase du ratio très longue (lisibilité, mineur, passe 2). Affirmations passe 1 sur la tension à froid non soutenues par sa preuve.

## ACAL864 — PLAN_AUDIT_CALEPINAGE — Pan vide nommé dans le « prêt à envoyer ? »
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| Un pan vide à côté d'un pan garni : ligne grise (D-ACAL-227) | REMPLACÉE (D-ACAL-227/ACAL1734) : « Le pan B n'a pas de panneau (la pose est sur le pan A) » : PASS | REMPLACÉE (D-ACAL-227) : PASS, ligne info, « pan B … sur le pan A et le pan C » | out/P2G3-pans.json (etat info, geste vide) ; captures/devis-2/P1G3-c3-pans-vides.jpg (non rouverte) |
| Tous les pans vides : une ligne orange nommant tous les pans | PASS : « le pan A et le pan B sont vides » | PASS : « le pan Sud, le pan Est, le pan Ouest et le pan Nord sont vides » | captures/devis-2/P1G3-c4-pans-vides.jpg (vue : ligne orange, 6 points à régler) ; out/P2G3-pans.json (cal 17, etat a_regler) |
| Geste « Poser les panneaux » | NON PROUVÉ en passe 1 (« à vérifier ») | FAIL : l'API sert le geste, le DOM n'a que icône, texte et « ? » | out/P2G3-pans.json (geste « Poser les panneaux », cible etape panneaux sans onglet) ; captures/devis-2/P1G3-c4-pans-vides.jpg (aucun bouton sur la ligne) |
| Tous garnis : ok | NON VÉRIFIÉ : « Tous garnis » absent de out/P1G3-api.json | PASS : « Tous garnis », etat ok | out/P2G3-api.json (cal 18, 19) |
| Document sans pan : info | NON JOUÉE (aucun cas sans carte) ; test non loggé | NON JOUÉE (idem) | — |
Écarts : (repris de l'orchestrateur) quand TOUS les pans sont vides, la ligne orange « aucun panneau posé » n'a pas de bouton à l'écran alors que le serveur sert le geste « Poser les panneaux » : la cible servie (`pret_a_envoyer.CIBLE_PANNEAUX`) nomme l'étape « panneaux » sans onglet, et l'écran (`GroupesPretAEnvoyer.jsx::Ligne`) ne montre le bouton que si la cible a un onglet ; même trou pour `CIBLE_FACTURE`. Non corrigé (où mène le bouton est un choix d'écran) — vu par les deux passes.

## ACAL935 — PLAN_AUDIT_CALEPINAGE — Mêmes mots au cadre de devis et au résumé d'affectation
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| Cadre de génération : « À compléter : N points », jamais « indéterminé » | PASS : « Devis DEV-202612-0003 créé — À compléter : 6 points » (6 = compteur « 6 points à régler » du panneau) | NON JOUÉE : la génération exige le constructeur (pas de clé de fond de carte) ; couverte par BoutonDevis.test.jsx (« 130 tests » : log non conservé, NON VÉRIFIÉ) | captures/devis-2/P1G3-c5-cadre-devis.jpg et P1G3-c3-cadre-devis.png (vues) |
| Preuve avec matériel non désigné | NON JOUÉE telle quelle : 409 pose_incomplete avant le cadre (« Aucun onduleur n'est désigné… », vu sous le bouton) | — | captures/devis-2/P1G3-c5-cadre-devis.jpg |
| Résumé d'affectation (cal234-verdict-etat) | PASS : « Verdict du serveur : Bloquant » (sans N, voulu) — capture non rouverte | NON JOUÉE (aucune proposition, état null) ; AffectationChaines.test.jsx « 78 tests » : NON VÉRIFIÉ | captures/devis-2/ACAL935-affectation-p1.jpg ; P2G3-ACAL935-affectation-19-p2.png |
| Même libellé côté « Prêt à envoyer ? » | — | PASS : « À compléter » (sans N, D-ACAL-198) | out/P2G3-935aff-19.json ; captures/devis-2/P2G3-ACAL935-affectation-19-p2.jpg |
Écarts : « À compléter : N points » côté affectation et le test front ne sont prouvés par aucun log conservé. La réponse API de la passe 1 (points=3, verdict « conforme ») : NON VÉRIFIÉ (sortie non conservée).

## ACAL942 — PLAN_AUDIT_CALEPINAGE — « Conception enregistrée — il manque le calcul »
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| Conception enregistrée sans résultat : motif « Conception enregistrée — il manque le calcul : lancez la simulation… » | PASS sur la carte câblage/note ; texte servi « à l'étape Résultats » (pas « onglet Production ») | PASS (schéma, rapport d'étude, note de calcul) | out/P1G3-doc9.txt ; out/P2G3-942-26.json (apres) ; captures/devis-2/P2G3-ACAL942-apres-26-p2.jpg |
| Fiche « Conception enregistrée : Oui » sans recharger | PASS (cal 9) | PASS (Non → Oui, toast « Conception enregistrée. ») | out/P2G3-942-26.json (fiche avant Non / après Oui) ; captures/devis-2/P1G3-c9-fiche-apres.jpg |
| Sans conception : inchangé | PASS « Aucune conception enregistrée… » (plan de pose seulement vu dans le txt) | PARTIEL : la note de calcul dit déjà « Conception enregistrée — il manque le calcul » alors que la fiche dit « Non » | out/P2G3-942-26.json (avant : note_calcul) ; captures/devis-2/P2G3-ACAL942-documents-27-sansconception-p2.jpg |
| Toutes les cartes indisponibles portent le motif | Mineur : formulations non homogènes (plan de pose « Aucune conception enregistrée » après enregistrement) | plan de pose et DXF restent « Aucune conception enregistrée » après enregistrement | out/P1G3-doc9.txt ; out/P2G3-942-26.json (apres : plan_pose, dxf) |
Écarts : deux cartes (plan de pose, DXF) ne prennent pas le motif après enregistrement et la note de calcul le prend sans conception (vu par la passe 2 en json ; la passe 1 voit le même plan de pose) ; texte servi « à l'étape Résultats » au lieu de « dans l'onglet Production » de la tâche. Le PASS « sans conception inchangé » de la passe 1 est contredit par le json de la passe 2 pour la note de calcul.

## ACAL922 — PLAN_AUDIT_CALEPINAGE — Question de confirmation avant un devis sans taille
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| 409 confirmation_taille avec kWc et TTC, aucun devis créé | PASS (API lead 13/cal 10, 115,02 kWc, 473 000 MAD TTC) : chiffres NON VÉRIFIÉS (sortie API non conservée) ; l'en-tête « 162 panneaux · 115,02 kWc » est vu en capture | PASS (cal 20 : 20,59 kWc, 175 100) : NON VÉRIFIÉ pour l'API (aucune sortie) ; à l'écran cal 24 : question « Aucune facture ni taille souhaitée sur le lead : le devis remplit le toit (11,36 kWc, 62 700,00 MAD TTC). Confirmez… » vue | captures/devis-2/ACAL922-question-p1.jpg ; captures/devis-2/P2G4-922e-question-p2.jpg |
| 201 avec confirmer_taille, même chiffre | PASS (devis 11, 473 000) : NON VÉRIFIÉ (API) | PASS à l'écran (« Confirmer et générer » → devis 20, 62 700) : devis non rouvert | captures/devis-2/P2G4-922e-devis-p2.jpg (non rouverte) |
| Lead avec facture : pas de question de taille | PASS (nuance : 409 pose_sur_cible, pas « aucune facture ») : NON VÉRIFIÉ | — | — |
| test GenererDevisPortesTest.test_acal922_… | — | OK, Ran 46 (compte vu ; nom non listé dans le log) | p2g4_tests.log |
Écarts : en passe 1 le clic écran échoue (toast « Outil non prêt », pas de clé carte, capture) : génération par API seulement, non prouvée ; question tronquée en bas de capture en passe 2 (mineur).

## ACAL1417 — PLAN_AUDIT_CALEPINAGE — kWc dans la question de taille et déclencheur « module substitué »
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| 409 dit le kWc avec TTC, égal à l'écran | PASS (115,02 kWc = en-tête) : en-tête vu, 409 NON VÉRIFIÉ | PASS : kwc 20,59 en API (NON VÉRIFIÉ) ; écran 11,36 kWc = en-tête de la capture | captures/devis-2/P2G4-922e-question-p2.jpg ; captures/devis-2/ACAL922-question-p1.jpg |
| kwc est un nombre | PASS (float 115.02) : NON VÉRIFIÉ | — | — |
| 409 module_substitue si kWc composé ≠ dessiné | PASS (24,57 / 23,1) : NON VÉRIFIÉ (API) | NON JOUÉE à l'écran ; test KwcComposeSansCleSansBaseTest / KwcComposeDevisReelTest OK (Ran 46 : noms non listés) | p2g4_tests.log |
Écarts : à l'écran de la passe 2, le kWc (11,36) vient d'un seul devis obtenu ensuite, pas d'un « 32,40 kWc » tel que dans la tâche ; données de passe 1 hors tâche : module 710 W désigné ignoré, un 3e module composé (non prouvé).

## ACAL968 — PLAN_AUDIT_CALEPINAGE — Une case par surface chiffrée
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| Une case par surface, toutes cochées à l'ouverture | PASS : « Zone 1 (42 modules) », « Champ au sol 1 (120 modules) » cochées | PASS : cal 21 (18 + 64 modules) cochées | captures/devis-2/ACAL968-liste-ouverte-p1.jpg ; captures/devis-2/P2G4-968-liste-ouverte-p2.jpg ; la capture p1 (ACAL922-question-p1.png) montre les deux cases cochées |
| Rien coché : bouton désactivé + « Cochez au moins une surface » | NON JOUÉE (génération bloquée) | PASS : deux cases décochées, texte rouge « Cochez au moins une surface », bouton « Générer le devis » grisé | captures/devis-2/P2G4-968-tout-decoche-p2.jpg (vue) |
| Champ seul = nombre de modules attendu / seules les cochées composées | PASS : ['s1'] → 120 panneaux, 85,2 kWc, 386 300 : NON VÉRIFIÉ (API) | PASS : Zone 1 décochée → devis 21 : 64 panneaux, 45,44 kWc, 225 300 : NON VÉRIFIÉ (API) | captures/devis-2/P2G4-968s-devis-p2.jpg (non rouverte) |
| Clé vide/inconnue/chaîne → 400 surfaces_chiffrees | PASS (400 sur [], ['zz'], 's1') : NON VÉRIFIÉ | PASS par test test_acal968_champ_seul_coche_176_resynchro_comprise (Ran 46 : nom non listé) | p2g4_tests.log |
| Sélection écrite au devis (roof_layout.choixConception.surfacesChiffrees), layout du calepinage non réécrit | PASS : NON VÉRIFIÉ (API) | PASS : NON VÉRIFIÉ (API) | — |
| Resynchro relit la sélection (sans corps) / avec corps | PASS (inchange:true ; 42→162) : NON VÉRIFIÉ | PASS : sélection restaurée à la réouverture ; sol 64→72 → devis 72 panneaux : écran non rouvert | captures/devis-2/P2G4-968s-reouverture-p2.jpg ; P2G4-968s-resynchro-p2.png |
Écarts : (hors clause, vus par les deux passes ; repris de l'orchestrateur) après une resynchro qui ajoute une surface cochée (toit → toit + champ au sol), la réponse de la resynchro rend le kWc du toit seul (`resynchronisation.py` l. 817 : `result.kwc` du dessin passe avant le compte des panneaux retenus), et ce même kWc dimensionne les câbles (paliers de 5 kWc) : un devis resynchronisé a moins de câble solaire et de câble de terre qu'un devis neuf de la même conception (2 600 et 4 600 MAD TTC d'écart sur deux paires). Non corrigé : change le prix des devis resynchronisés (et le devis neuf passe par une autre règle de câble, `metre_cable_dc_par_paires`). Autre : la liste de cases est repliée derrière « Le devis chiffre : … ⌄ » (découvrabilité, mineur).

## ACAL1008 — PLAN_AUDIT_CALEPINAGE — Conception « rapide » : planche, annexe du site, rendement refusés
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| Planche refusée (PlancheRefusee) ; planche_svg_ou_vide rend '' ; complète inchangée | PASS par test_cal171_planche.ConceptionRapideTest.test_planche_refusee_puis_acceptee_une_fois_verifiee (« Ran 100 » : log non conservé, NON VÉRIFIÉ) | PASS : planche.svg et .pdf 409 « conception rapide non vérifiée : enregistrez-la dans l'atelier » ; complet 200 : NON VÉRIFIÉ (sorties de scripts non conservées) | — |
| Annexe du site omise (None) | PASS par test_annexe_du_site_omise : NON VÉRIFIÉ | PASS (public proposal sans parametres_site en rapide) : NON VÉRIFIÉ | — |
| productible_pose_du_calepinage / productible_pose_servi None | PASS par tests (ProductiblePoseServiTest…test_acal1008…) : NON VÉRIFIÉ | PASS (None en rapide, valeurs en complet) : NON VÉRIFIÉ | — |
| Après « J'ai vérifié le toit » : planche acceptée | NON JOUÉE | PASS : bandeau « Conception rapide — à vérifier sur place » + bouton « J'ai vérifié le toit » vus ; état complet non constaté | captures/devis-2/P2G4-1008-p2.jpg (vue) ; P2G4-1008-verifie-p2.png (non rouverte) |
| Tests | — | OK : test_cal171_planche.ConceptionRapideTest, test_acal_ombrage_servi…test_acal1008 (Ran 67 OK ; noms non listés) | p2g4_tests2.log |
Écarts : le bandeau « rapide » est le seul fait visible ; les refus 409 et les rendus complets n'ont pas de sortie conservée. La passe 2 a forcé « rapide » par UPDATE shell (pas le chemin réel d'auto-devis). Session invalidée (401) après le clic (hors périmètre, non prouvé).

## ACAL1253 — PLAN_AUDIT_CALEPINAGE — Dupliquer un calepinage reprend l'onduleur de l'original
| clause | passe 1 | passe 2 | preuve |
|---|---|---|---|
| La copie désigne explicitement l'onduleur (provenance « copie de l'original ») ; simulation égale ; relecture identique | NON JOUÉE : copie vers un autre lead refusée en 409 « pas de repère toit » (même après PATCH GPS) ; couverture par test_acal_regle_de_copie (log non conservé : NON VÉRIFIÉ) | FAIL : copies 31-33 sans onduleur de l'original (rapports de puissance 0,71 / 0,23 sous le plancher 1,00 de la société), puis 409 pose_incomplete à la génération | out/p2g4_tests.log (Ran 46 OK ; test OnduleurDeLOriginalTest non listé) ; sorties d1.cjs non conservées : NON VÉRIFIÉ |
| Copie dans le même lead | — | REFUSÉE par conception (ACAL187, 409 « créez une variante ») | — |
Écarts : FAIL en passe 2 (les copies 31-33 ne reprennent pas l'onduleur de l'original, rapport de puissance 0,71 / 0,23 sous le plancher 1,00 de la société, puis 409 pose_incomplete à la génération) ; en passe 1 la copie n'a pas pu se faire (409 « pas de repère toit »). Cause non prouvée. Aucun fichier de sortie conservé : constat reposant sur le texte des rapports seulement.

## Défauts — synthèse de la voie
Corrigés (test rouge, mutant, seconde passe) :
- ACAL737 — histogramme d'écrêtage illisible, borne au milieu d'une barre (aee66f2f15).
- ACAL1928 — clé interne imprimée au rapport (cd4e3aac66).
- Rapport d'étude — « longueur de chaîne calculée None » quand les pans diffèrent (80d7f7e348), et son jumeau à l'écran « null m » (d646e45354).

Décrits, non corrigés (pas petits, ou choix d'écran) :
- ACAL864 — tous les pans vides : la ligne orange n'a pas de bouton, alors que le serveur sert le geste « Poser les panneaux » : sa cible (`pret_a_envoyer.py` `CIBLE_PANNEAUX`, de même `CIBLE_FACTURE`) n'a pas d'onglet et l'écran (`GroupesPretAEnvoyer.jsx::Ligne`) n'affiche le bouton qu'avec un onglet. Où mène le bouton est un choix d'écran.
- ACAL968 (hors clause) — après une resynchronisation qui ajoute une surface, la réponse rend le kWc du toit seul (`resynchronisation.py` l. 817 : 9,94 au lieu de 31,24 ; 29,82 au lieu de 115,02) et ce kWc dimensionne les câbles : un devis resynchronisé a moins de câble qu'un devis neuf de la même conception (2 600 et 4 600 MAD TTC d'écart). Touche des prix vus du client : à trancher.
- ACAL1253 — FAIL en passe 2 : les copies vers un autre lead ne reprennent pas l'onduleur de l'original (jugé « ne convient pas » à 0,71 et 0,23 sous le plancher 1,00, quand l'original est à 1,03), puis la génération du devis de la copie refuse (pose incomplète). Lecture de la base de la pile par l'orchestrateur : la copie 31 lit le même module que l'original 20 mais un autre onduleur ; la copie 32 ne lit aucun matériel. Cause non prouvée ; les tests de la règle de copie passent (mocks), ils ne voient pas ce cas.
- ACAL942 — les cartes plan de pose et DXF restent « Aucune conception enregistrée » après l'enregistrement, et la note de calcul dit « il manque le calcul » sans conception.
- ACAL590 — « + » / « − » blancs cerclés de blanc, presque invisibles sur un module sans emprise (`plan_cablage.py::signes_de_bout`, partagé avec le plan de câblage).
- ACAL737 — bouton « Voir le tableau » haut de 24 px (cible tactile 44 px attendue) ; titre de la carte différent de la maquette.
- ACAL709 — tuile sur sa propre rangée, sous les trois autres ; en guidé les deux passes ne voient pas la même chose (non tranché).
- ACAL703 — le cas « inhabituel » n'a jamais été vu avec une plage servie par le serveur (seulement par réponse injectée).
