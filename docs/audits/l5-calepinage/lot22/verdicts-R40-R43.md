# Lot 22 — verdicts sur les traces R40 et R43 (06/12/2026)

Vérificateur en lecture seule. Traces : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R40.md`, `preuves-R43.md`. Code servi : `702c2e3f5` (main).
Ce commit n'est PAS un ancêtre de `dev-lot22` (merge-base `27d4ee492`). Pour chaque défaut, la tête `dev-lot22` a été relue.
Aucune des onze tâches n'est `[x]` au plan. Toutes portent `[BLOCKED: code livré … preuve en direct due]`.
Les captures citées ont été ouvertes sous `C:/dev/taqinor-pile-revue/tmp/preuves/R40/` et `/R43/`.
Les tests nommés ont été lus avec `git show 702c2e3f5:<fichier>`. **Aucun n'a été lancé** : un test trouvé n'est pas un test vu vert.
Aucun montant ni nom de client n'est repris ici.

## Verdicts

| tâche | verdict | preuve ou clause manquante |
|---|---|---|
| ACAL466 | AVEC TEST NOMMÉ | **Vu (R43) :** lecture du relief et « Utiliser » ; captures `466_03_utiliser`, `j466.json`. La lecture en direct est ancrée sur l'épingle du site, pas sur un contour géoréférencé.<br>**Tests nommés (non lancés) :**<br>- `backend/django_core/apps/calepinage/tests/test_pvgis_serie.py::TerrainGlo30Test::test_reseau_coupe_ou_trop_petit_jamais_une_altitude_de_repli` : sur réseau coupé, pente et azimut à None, aucun point, motif « joignable » ; avec moins de 3 pixels, motif « trois pixels ».<br>- `::test_lecteur_glo30_sur_mini_tuile` : 4 sommets plus le centroïde, pente et azimut comparés à un oracle numpy, attribution.<br>- `::test_contour_en_metres_ancre_sur_l_epingle_du_site`.<br>- `frontend/src/features/calepinage/ModeTerrain.test.jsx` « relief illisible : le motif est dit, aucune pente n'est proposée ni écrite » (l.116) : motif affiché, pas de bouton « Utiliser », champ vide. |
| ACAL2012 | AVEC TEST NOMMÉ | **Vu (R40) :**<br>- La cible des leads 529 et 526 est celle de la conception (capture `j2_529_pan` : « Posé d'après les factures du lead : 10 panneaux »).<br>- 528 n'affiche jamais la taille du devis envoyé.<br>- 527 affiche un refus nommé (`j1_527_panneaux`).<br>**Clause « devis envoyé à 35 / conception à 48 », couverte par :**<br>- `backend/django_core/apps/calepinage/tests/test_acal_cible_lead.py::CibleDeLaConceptionTest::test_devis_envoye_a_35_conception_a_48_la_cible_vaut_48` (cible 48, cible-factures 48 v2)<br>- `::test_sans_lead_la_conception_du_calepinage` (16, source conception)<br>- `::test_conception_absente_refus_nomme_jamais_une_taille`<br>- `CibleDuLeadTest::test_lecture_pure_et_stable`<br>La mention d'écart relève d'ACAL2015, hors périmètre. |
| ACAL2014 | AVEC TEST NOMMÉ | **Vu (R40) :** aucun « contre 16 » dans les étapes Panneaux, Électrique et Résultats de 526 et 529 (`j2_526_elec_full.png`, `j2_529_elec.png`). Cette absence est triviale : la conception n'a rangé aucune longueur de chaîne (D2), il n'y avait donc rien à comparer.<br>**Clauses couvertes par test** (`backend/django_core/apps/calepinage/tests/test_acal_verdict_non_persiste.py::LongueurDeLaConceptionTest`) :<br>- `::test_lead_reference_conception_aucun_contre_16` : `reference_de_longueur` = 14 (la conception), `longueur_dossier` = 14, `assertNotIn('contre 16')`.<br>- `::test_appel_d_offres_garde_seize` : le chemin `appel_offre_id` rend `MODULES_PAR_CHAINE`.<br>- `::test_fiche_muette_d_un_lead_sans_seize` : un lead à fiche muette ne reçoit jamais 16.<br>**Plafond de 60 kWc :** aucun lecteur de `PLAFOND_DC_PAR_ONDULEUR_KWC` sous `backend/django_core/apps` (`git grep` à `702c2e3f5`). Le plafond n'est lu que s'il est saisi (`electrique.py::_plafond_modules`, l.1830) ; `test_elec_reconciliation_noyaux.py::RebouclagePlafondTest::test_sans_plafond_rien_n_est_suppose`.<br>**Réserve :** le volet « dossier d'appel d'offres garde 16 et 60 kWc » n'est pas jouable (module parqué) et le 60 kWc côté appel d'offres n'a aucun test. Ce volet appartient au Given/When/Then, pas au « fini quand ». |
| ACAL2022 | AVEC TEST NOMMÉ | **Vu (R40) :** 528 affiche « Production au prochain enregistrement » (`j2_528_pan`) ; 529 affiche la production servie.<br>**Clauses après enregistrement et hors ligne, non jouables sans simulation, couvertes par :**<br>- `apps/web/src/scripts/roofPro11/optimizer.test.ts` l.1236 (non servi : « économie au prochain enregistrement »).<br>- l.1248 « après enregistrement : la valeur servie remplace … ; hors ligne ensuite : les valeurs du dernier calcul, dites (ACAL2022) » : asserte « valeurs du dernier calcul, hors ligne ».<br>- l.1423 « en ERP l'économie est la servie … ; la fourchette seulement sur le site public ».<br>- `zones.test.ts` l.1465 (Total = production servie) et `EtapePanneaux.test.jsx` l.1070. |
| ACAL1967 | AVEC TEST NOMMÉ | **Vu (R40, API) :**<br>- Lead sans `occupation_jour` : forme « presence_jour » source « defaut », hypothèse « Présence en journée supposée … renseignez « Présence en journée » sur la fiche ».<br>- Lead « present » : source « lead ».<br>(`s5.json`, `j2.json`, selon la trace ; ces deux JSON n'ont pas été rouverts dans cette passe.)<br>**Cas « absence en journée », non joué :** `backend/django_core/apps/calepinage/tests/test_acal_consommation_proposee.py::…::test_lead_absent_en_journee_prend_la_forme_d_absence` asserte : courbe[12] = silhouette d'absence, différente de la présence ; avis « absence en journée » et « absent » ; pas « supposée ».<br>**Commercial :** `::test_lead_commercial_garde_sa_classe_saisie_et_la_forme_uniforme`. |
| ACAL1951 | NON COCHABLE | **Clause (2) manquante :** « 48 posés, 35 au devis » jamais affiché. Geste : un lead avec devis envoyé de taille différente de la conception ; lire « N posés / M cible · K au devis ». `optimizer.test.ts:1527` est proche mais ne joue pas le serveur.<br>**Clause (4) manquante :** option dessinée mémorisée dans le document. Elle exige un enregistrement, donc une simulation, et n'a aucun test nommé sur `apps/calepinage/services/devis_retenu.py::memoriser_option_dessinee` (l.188).<br>**À trancher :** la tâche est peut-être remplacée par ACAL2012 / ACAL2025. |
| ACAL2013 | NON COCHABLE | **Vu :** module, onduleur et nombre d'onduleurs viennent de la conception, provenance « moteur » (`GET entree-electrique/` 526 et 529). Couvert aussi par `test_acal_materiel_electrique.py::MaterielDeLaConception::test_defaut_conception_provenance_moteur_devis_non_lu`.<br>**Clause « longueur et nombre de chaînes de la conception » : DÉFAUT D2 en direct.** L'écran dit « chaînes non calculées » (`j2_526_elec_full.png`, `j2_529_elec.png`).<br>**Désignation à la main :** non jouée. Le test `::DesignationEntreeImposee::test_designation_relance_le_moteur_avec_la_designation_imposee` la couvre, mais ne lève pas D2.<br>**Geste :** corriger D2, puis relire l'étape Électrique de 526 et 529 (chaînes N × L de la conception). |
| ACAL2020 | NON COCHABLE | **Vu (R40, API seulement) :** sur le chemin lead, les kWh et la forme viennent de la conception (`POST consommation/proposer/ {source: lead}`, 526 et 529). Couvert aussi par `test_acal_consommation_proposee.py::test_acal2020_lead_residentiel_kwh_et_forme_de_la_conception`.<br>**Relevé CSV collé :** non joué. `::test_acal2020_releve_colle_reste_au_calepinage_jamais_sur_le_lead` asserte seulement l'origine csv et un lead inchangé, pas la relance du moteur avec une entrée imposée.<br>**Persistance « la conception relue porte « selon votre relevé » » : non livrée.** `git grep -il "selon votre relev"` ne renvoie rien sous backend, frontend et apps, ni à `702c2e3f5` ni à HEAD.<br>**Geste :** livrer la phrase, puis coller un relevé sur un calepinage de lead et relire la conception. |
| ACAL1904 | NON COCHABLE | **Vu (R43) :** zoom et pose des 3 points (`1904b_01`, `1904b_02`, `1904b_03` « Ce point croiserait votre tracé »).<br>**Clause « adresse posée » non jouée :** géocodage en 403, « Recherche indisponible », l'étape reste « 1 · Localisez le toit » (`1904_03`).<br>**Boussole :** non cliquable (défaut ci-dessous).<br>**Geste :** une clé de carte valide ; géocoder une adresse ; mesurer la carte ; décision sur la boussole. |
| ACAL1408 | NON COCHABLE | **Vu (R43) :** coloration en Plan et en 3D, et extinction (`1408i_01z`, `1408k_03z`, `1408j_01_off_guide`, `1408i_01_on_plan`).<br>**Clause « panneau ombré plus sombre » : DÉFAUT.** La rampe rend le panneau ombré le plus pâle (voir ci-dessous). |
| ACAL1412 | NON COCHABLE | **Vu (R43) :** enregistrement et annulation (`1412c_02_enregistre`, `1412c_01_apres_annuler`). Les documents disent « Zone 1 (6) + Champ au sol 1 (40) = 46 modules ».<br>**Clause « Générer → quantité N = toit + champ » non lue :** réponse 409 électrique.<br>**Tests proches, mais aucun sur la route de génération par défaut :**<br>- `test_acal_generer_devis_portes.py::…::test_acal968_champ_seul_coche_176_resynchro_comprise` (champ seul)<br>- `backend/django_core/apps/ventes/tests/test_lire_layout_surfaces_pose.py::LireLayoutSurfacesDePoseTest::test_le_toit_du_result_racine_s_additionne_a_la_surface` (lecteur seul)<br>**Geste :** générer avec un verdict électrique non bloquant (champ plus petit ou onduleur plus grand), puis relire la quantité de panneaux au devis. Défaut kWc vu au même endroit. |

## Défauts : réels à la tête `dev-lot22` ?

- **D1, RÉEL pour le libellé.**
  - `backend/django_core/apps/calepinage/services/devis_retenu.py::REFUS_CONCEPTION_EN_COURS` (l.76) promet « elle s'affichera dans quelques secondes ».
  - Le délai réel n'est pas reproduit : la durée n'a pas été mesurée.
- **D2, RÉEL.**
  - `backend/django_core/apps/ventes/conception/valeurs.py::_electrique` (l.53) rend `None, None, None` dès que la désignation de l'onduleur de la conception électrique n'est pas parmi les onduleurs de l'option.
  - `::_verdicts` (l.244-256) pose alors par défaut « Conception électrique calculée pour l'autre option seulement (onduleur différent). », même quand aucune option n'a de chaînes.
  - Aucun correctif dans `27d4ee492..HEAD`. La cause côté données (pourquoi la désignation ne correspond pas) n'est pas vérifiée.
- **D3, RÉEL, rattaché à ACAL2015 (hors des onze tâches).**
  - `frontend/src/features/calepinage/atelier/coque/etapes/EtapeResultats.jsx` (l.552-554) teste `data?.pose?.total_modules === 0` sur le résultat du serveur, c'est-à-dire la pose enregistrée.
  - « Posez des panneaux pour voir la production. » s'affiche donc pendant que l'écran montre des panneaux posés non enregistrés.
  - Le diff vers HEAD ne fait que renommer le titre.
- **ACAL1904, boussole, RÉEL au sens littéral de la clause.**
  - `frontend/src/features/calepinage/atelier/BuilderCarte.jsx` (l.84) : `#rp9-compass` `aria-hidden="true"`.
  - `frontend/src/styles/roofbuilder.css` `.rp9-host .rp9-compass` : `pointer-events: none`.
  - Le rapport `lot11/verification-preuves-lot12-j.md` la jugeait décorative : il faut une décision ou un amendement de la clause.
- **ACAL1408, RÉEL.**
  - `apps/web/src/lib/shadingEngine.ts::RAMPE_ATELIER` (l.846, lue par `couleurAccesActive` l.877) monte de `0xf3d36a` vers `0xf59e0b` entre 0,72 et 1.
  - Le panneau ombré sort plus pâle que le panneau ensoleillé, au lieu d'être plus sombre.
  - Aucun diff vers HEAD.
- **kWc de « Prêt à envoyer », RÉEL.**
  - `backend/django_core/apps/calepinage/services/pret_a_envoyer.py::controle_kwc_coherent` (l.955-977) compare `roof_layout.result.kwc` aux mesures du document, qui comptent aussi les `poseSurfaces`.
  - Les écrivains du front ne somment que les zones : `apps/web/src/scripts/roofPro11/prefill.ts::serializeLayout` (l.1078-1084, l.1106) et `apps/web/src/scripts/roofPro11/moduleSelect.ts::ecrireModulesDansDocument` (l.503).
  - Un champ au sol déclenche donc toujours l'écart (vu dans `1412c_documents.txt`).
  - Les commits lot22 qui touchent `pret_a_envoyer` (e490388d6, ACAL1709) ne changent pas ce contrôle.

## Non vérifié

- Aucun test lancé : tous les tests nommés ont été lus, aucun n'a été vu vert.
- La cause de D2 côté données.
- La durée réelle derrière D1.
- `s5.json` et `j2.json` n'ont pas été rouverts pour ACAL1967.
- Aucune vérification de l'existence d'un écran de collage CSV au niveau courant.

COCHABLES: ACAL466=preuves-R43.md ACAL2012=preuves-R40.md ACAL2014=preuves-R40.md ACAL2022=preuves-R40.md ACAL1967=preuves-R40.md
