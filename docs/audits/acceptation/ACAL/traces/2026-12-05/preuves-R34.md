# Preuves R34 (pièces dans C:/dev/taqinor-pile-revue/tmp/preuves/R34/)

Sans montant ni nom de client. Non committé.

## ACAL667
- Clause: lecture de valeurs-attendues par tout rôle, avec/sans temperature_c / eclairement_w_m2 -> 667_anon_tech.out -> 200 dans les deux cas, valeurs cohérentes.
- Non rejoué (495 V / 10 modules ; autre société -> 404) -> tests tests_cal245_bloc_calepinage.py::ValeursAttenduesRecetteTest::test_calepinage_retenu_dix_modules_rend_495_v et ::test_chantier_d_une_autre_societe_404.
- Observation: un seul paramètre isolé est ignoré silencieusement.

## ACAL901
- Ligne orange « prêt à envoyer » (cas Vmax 100 V) -> 901_01_guide_documents_ligne.png, 901_02_ligne_raison.png, 901.out -> ligne orange, raison dans la bulle « ? » seulement. Restauration 600.0 -> 600.0.
- Cas batterie: NON JOUÉ (aucune batterie désignée).

## ACAL811
- 811_10_groupe_champ_solaire.png: groupe « Le champ solaire », champs 44 px, « Modules posés : 15 ».
- 811_13_pas_assez.png: « Pas assez de modules en série ».
- 811_12_fiche_incomplete.png, 811.out: « fiche du variateur non saisie » ; le champ/la fiche manquante n'est PAS nommé (partiel). 811_11_serie_vide.png.

## ACAL834
- 834_rapport_492_avant.pdf, 834_rapport_493_avant.pdf: pas de section Pompage sans dimensionnement.
- 834_rapport_500_hmt_calculee.pdf, 834_500_hmt.txt, 834_page_pompage_hmt_calculee.png: composantes de la HMT calculée présentes (4 et plus).
- Observations: code brut « calculee », horodatage ISO, avertissements contradictoires.

## ACAL578
- 578_01_surface_sol_formulaire.png (panneau Toit), 578_02_onglet_fixation.png, 578.out/578b.out, 578_bom_sol.json: surface sol -> 8 tables x 4 = 32 pieux, API = écran. Cas 12 tables non atteint.
- Observation: en-têtes de nomenclature coupés en milieu de mot dans le panneau étroit.

## ACAL527
- 527_408_tableau.png, 527_303_tableau.png, 527.out: calepinage 408 « 3 écarts avec la visite », tableau Pente 22°/15°/7°, Longueur, Largeur, Orientation 180° écart « — ». Calepinage 303: « Comparaison à faire à la main — pans à rapprocher à la main », écarts vides.
- Libellé « non relevé » non rencontré ; « Aucun écart mesurable avec la visite » non atteint (il faudrait un dessin égal à la visite, écriture sur un objet d'autrui) -> NON JOUÉ.
