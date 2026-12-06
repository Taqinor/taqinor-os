# Lot 22 — verdicts sur la trace R69 (Fixation, ombrière, plan de pose)

Vérificateur opus, lecture seule, 06/12/2026. Trace : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R69.md`
(code servi `main` `702c2e3f5`, ancêtre d'`origin/main` `afc96b714`). Pièces relues : `C:/dev/taqinor-pile-revue/tmp/preuves/R69/`.
Captures ouvertes par moi : `j1d_7_sans_source.png`, `j1d_9_27.png`, `j1d_9b_27_3d.png`, `j1d_11b_champ_relu.png`,
`j1d_13b_vide_3d.png`, `j2_5_fixation.png`, `j2_6_documents.png`, `j4_2_avance.png`, `j5_2_guide_avance.png`,
`j6_557_1_resultats.png`, `j7_402_therm.png`, `j7_557_therm.png`, `pdf/long-617-pose_p1.png`, `pdf/plan-pose-507_p2.png`,
`pdf/zoom-507-0.png`. Réponses relues : `j1d.json`, `pdf/long.txt`, `pdf/zoom.json`, `therm.txt`, `res_402.json`,
`j4_resume.txt`, `j6_resume.txt`, `j7_resume.txt`. Code servi : les commits des tâches sont ancêtres de `702c2e3f5`
(`git merge-base --is-ancestor` : 07709e83e, 56455a0c0, adadd57d6 → oui). Aucun test lancé : un test « trouvé » ci-dessous
n'est PAS un test vu vert.

## Tableau

| tâche | verdict | preuve (trace, capture, test) | reste (geste ou défaut) |
|---|---|---|---|
| ACAL579 | **non cochable** | champ, refus « 0 » et « sans source », relecture « 2,7 / Notice R69 » après réouverture : VUS (`j1d_7`, `j1d_9`, `j1d_11b`) ; triangles : comptés dans l'état de la scène (`j1d.json` `ims`), JAMAIS vus | capture 3D où l'on compte les triangles (voir § ACAL579) ; décision sur les chiffres 1,15 m / 2,4 m |
| ACAL1717 | **avec test nommé** | titre long replié en 4 lignes, x1 max 1 071,0 < 1 190,6 pt (`pdf/long.txt`, `long-617-pose_p1.png` regardée) ; consigne : `test_cal211_plan_pose.py::TensionsDesChainesSurLePlanTest::test_la_consigne_de_la_societe_est_imprimee_mot_pour_mot` + `::TitreDuBandeauRepliTest::test_un_titre_long_est_replie_et_se_relit_entier` | aucun, si le fondateur garde D-ACAL-183 pour une clause qui exige un réglage société |
| ACAL1718 | **non cochable** (défaut) | 9,07 pt, disque, contour non traversant : vus (`plan-pose-507_p2.png`, `zoom.json`) ; « aucun chevauchement entre repères » : FAUX (« PP15 », `zoom-507-0.png` regardée) | défaut `services/fixation.py::_positions_appuis` (§ défauts, D1) |
| ACAL1518 | **non cochable** | seul vu : « Télécharger le classeur » dans sa carte (`j2_5_fixation.png`) | liste du système, « Appliquer », « 13,24 m » : il faut un système de fixation au catalogue société (écriture interdite cette nuit) |
| ACAL1534 | **non cochable** | carte « Plan de lestage · PDF » avec « Aperçu » et « Télécharger » DÉSACTIVÉS + motif (`j2_6_documents.png` regardée) | « la mention de source se lit en une phrase » : jamais vue, aucun test trouvé ; il faut un lestage saisi (système de fixation société) |
| ACAL2048 | **sans réserve** | `j5_2_guide_avance.png` regardée : en-tête `cal-barre-projet` « 49 panneaux · 34,79 kWc · 1 onduleur 5 kW » et résumé de la feuille « Avancé » « 49 panneaux · 34,79 kWc · P50 … (simulation) » | clause du Then « sans surface comptée, le `result` servi » : hors « fini quand », couverte par `ResumeAtelier.test.jsx` (« aucune pose comptée sur le document : le `result` servi, comme avant », assertion « 5 panneaux » lue) |
| ACAL1671 | **sans réserve** | réponse servie de 557 relue (`therm.txt`) : étape `thermique` appliquée 12,5 %, motif vide, mention « par défaut — à confirmer : pose « integre » …, ligne « dos_isole » … (D-ACAL-84) » ; Uc 15 / Uv 0 = `data/profil_depart.json` `dos_isole` (relu) | la tâche n'exige pas l'écran (voir § ACAL1671) |

## ACAL579 — clause par clause

« Fini quand » : (1) 12 modules contigus au pas de 1,15 m, portée 2,4 m ⇒ 7 triangles au lieu de 13. Given/Then : (2) sans
portée ⇒ 13 ; (3) visionneuse client ⇒ 13 ; (4) valeur ≤ 0 ou source vide refusée sous le champ ; (5) persistance.

- Arithmétique : `apps/web/src/scripts/roofPro11/piedsChassis.ts::jointuresPortantes` (relu) : `k = max(1, ⌊portée ÷ pas + 1e-9⌋)`,
  jointures `i % k == 0 || i == m`. Pas de la pile 1,323 m (`j1d.json` `pas`) : 2,4 m ⇒ k = 1 ⇒ 13 ; 2,7 m ⇒ k = 2 ⇒ 7.
  Avec 1,15 m / 2,4 m ⇒ k = 2 ⇒ 7. C'est la MÊME branche (m = 12, k = 2) : la preuve est équivalente sur la règle, pas sur les
  chiffres écrits. Les chiffres écrits sont portés par `piedsChassis.test.ts` (« 12 modules, pas 1,15 m, portée 2,4 m ⇒
  jointures 0, 2, 4, 6, 8, 10, 12 (7) », assertion lue). Proposition d'amendement : « fini quand 12 modules contigus avec une
  portée d'au moins deux pas du module servi dessinent 7 triangles au lieu de 13 ».
- Vue : les deux captures 3D (`j1d_9b_27_3d.png`, `j1d_13b_vide_3d.png`), ouvertes, ne montrent AUCUN châssis ni triangle (sol
  gris, un aplat bleu) ; les captures 2D montrent le pan de 18 × 4 m à petite échelle, sans pied. Le compte 13 / 7 vient d'un
  script qui intercepte `instanceMatrix` et lit `InstancedMesh.count` (`j1d.mjs` l. 4-6) : c'est une mesure de l'état de la scène,
  cohérente (13,13,13,26,26 → 7,7,7,14,14 à chaque geste), mais ce n'est pas une preuve VUE. Le relecteur l'écrit lui-même.
- Visionneuse client (3) : non jouée. Test trouvé, non vu vert : `apps/web/src/scripts/roofPro11/scene3d.test.ts` (« ACAL579 —
  readOnly ⇒ 13 triangles malgré la portée » : `compter(true) = 13`, `compter(false) = 7`, plus une regex sur l'appel
  `porteeAppliquee(readOnly, …)` dans `scene3d.ts`). Le client passe bien `readOnly: true` (`viewerFullBoot.ts` l. 351, relu).
  Cette clause est donc couvrable par test nommé, la vue publique d'un devis étant injouable sans créer de devis.
- (4) et (5) : VUS (`j1d_7_sans_source.png` : refus sous le champ ; `j1d_11b_champ_relu.png` : « 2,7 / Notice R69 » relus après réouverture).
- Geste à rejouer (sur 617, objet du relecteur) : Expert → Panneaux, vue 3D « Dessus », zoom sur le pan jusqu'à ce que la rangée
  de 12 modules occupe la zone carte, capture 1440 × 900 (ou « Exporter 2× ») : compter 13 ; saisir 2,7 + source : 7 ; enregistrer,
  rouvrir : 7 ; vider : 13. Si le fondateur accepte le compte lu dans la scène comme preuve, ACAL579 devient « avec test nommé »
  (chiffres 1,15 / 2,4 et visionneuse client par les deux tests ci-dessus) après l'amendement proposé.

## ACAL1717 — clause par clause

« Fini quand » : (a) le titre de la tâche se lit entier ; (b) « …sous tension dès c » devient la consigne complète sur plusieurs lignes.
- (a) VU : titre plus long (50 caractères) posé sur 617, replié en 4 lignes de 14,17 pt, x1 max 1 071,0 pt < 1 190,6 pt
  (`pdf/long.txt`), lu entier sur `long-617-pose_p1.png` (ouverte). Le titre écrit de la tâche est porté par
  `TitreDuBandeauRepliTest::test_un_titre_long_est_replie_et_se_relit_entier` (assertions lues : plusieurs lignes, chacune
  ≤ `CARACTERES_PAR_LIGNE_TITRE_BANDEAU`, rejoint = le titre).
- (b) NON JOUÉE : la consigne est un réglage société (`plan_cablage.py::_consigne_dc_de_societe`), interdit. Code relu :
  `planche.py::_bandeau_svg` fait passer CHAQUE ligne apportée (onduleurs, chaînes, pieds, consigne en dernier :
  `_lignes_de_tensions` l. 1830-1831) par `_lignes_du_bandeau` = `textwrap.wrap(…, CARACTERES_PAR_LIGNE_BANDEAU)` = 37
  caractères ((84 − 8) ÷ 2,04). Cette boucle est VUE repliant deux lignes sœurs (« Onduleur … / ×1 2 MPPT » et « Pieds de
  châssis : 7 (portée saisie / 2,7 m — Notice R69) », capture ouverte). Test : `TensionsDesChainesSurLePlanTest::
  test_la_consigne_de_la_societe_est_imprimee_mot_pour_mot` (consigne de 59 caractères > 37, donc repliée ; assertion : le
  texte des lignes rejointes contient la consigne entière). Réserve : le test n'affirme pas « plusieurs lignes » en toutes
  lettres ; cela découle de la longueur et de la boucle relue.
- Hors « fini quand » : le plan de câblage n'est pas une pièce de 617 (`g9.json` selon la trace) : non vu.

## ACAL1718

Clauses du « fini quand » (9 pt, disque à côté, contour non traversant) : vues sur 480 et 507. Then : « aucun chevauchement entre
repères » : FAUX sur 507 (P1 et P15 au même centre (76,5 ; 90,7), `zoom.json` ; « PP15 » sur `zoom-507-0.png` ; bandeau
« Poteaux : 15 (entraxe saisi 3 m …) » sur `plan-pose-507_p2.png`, 14 positions distinctes dessinées). Non cochable tant que D1
n'est pas corrigé. Geste après correction : 507, GET `plan-pose.pdf`, page 2, coin haut gauche, et le bandeau dit 14.

## ACAL1671 — l'écran est-il exigé ?

Non. Le « fini quand » dit « publie une perte thermique calculée avec la ligne retenue, annoncée « par défaut — à confirmer » » ;
la tâche est « Contrat partagé : n/a — backend seul » et ne touche que `etapes/thermique.py`. La publication est la réponse servie,
relue (557 : thermique appliquée, `provenance` société, Uc 15 / Uv 0, mention complète). Écran (`j7_557_therm.png`, ouverte) :
« Chaleur − 11,7 % » sans « étape non comptée », cohérent avec la « Preuve en direct » PA2.4 (« Pour un résultat complet » sans la
chaleur), dont la liste n'a toutefois pas été lue par le relecteur. Montrer la mention à l'écran serait une tâche front distincte.
Voir aussi X1 : la même correspondance n'atteint pas les pans au sol ni l'ombrière (défaut hors « fini quand » d'ACAL1671).

## Défauts signalés — tri

| id | tri | cause relue | gravité |
|---|---|---|---|
| D1 (ACAL1718) repères P1/P15 superposés, « Poteaux : 15 » pour 14 | **RÉEL** (aucun commit sur `fixation.py` dans `702c2e3f5..HEAD`) | `backend/django_core/apps/calepinage/services/fixation.py::_positions_appuis` l. 199-209 : `while distance < longueur` sans tolérance de fermeture | **chiffre faux** |
| X1 chaleur comptée sur le seul pan de toit | **RÉEL** | voir ci-dessous | **chiffre faux** (production) |
| X2a phrase « Aucun système de fixation n'est saisi dans le catalogue… » deux fois | **RÉEL** | `frontend/src/features/calepinage/atelier/Fixation.jsx` : liste `calx360-refus` (carte « Choix du système ») ET `calx360-vide` = `refus[0]?.message` (carte « Nomenclature »), plus `acal560-catalogue-vide` | esthétique |
| X2b « Avancé » sans effet en Expert | **DÉCISION** (comportement écrit dans le code) | `frontend/src/features/calepinage/atelier/coque/CoqueAtelier.jsx` l. 258-261 : `avance = expert \|\| avanceOuvert`, `feuille = avanceOuvert && (!expert \|\| tiroir)` : en Expert à 1440 px l'inspecteur entier EST déjà la colonne de droite (`j4_2_avance.png`), le bouton reçoit `aria-expanded` vrai | confort au plus |

D1 — preuve par calcul (fonction pure extraite par `ast` du fichier et exécutée) : rectangle 12,40 × 8,60 m, pas 3 m, posé à
l'origine (trois sens de parcours) ⇒ 14 ; le MÊME rectangle décalé de 2 000 origines aléatoires ⇒ 15 dans 439 cas. Le doublon
dépend de l'arrondi flottant des coordonnées : c'est la cause écrite par le relecteur, confirmée. Nomenclature : OUI, fausse
aussi, par lecture : `fixation.py::_grandeur_poteaux` fait `total += len(_positions_appuis(contour, pas))` et publie la base
`poteaux` (`_grandeurs_ajoutees`, l. 323-327) ; tout composant compté par poteau (poteau, fondation, platine) prend +1 sur 507.
Non vu sur une nomenclature servie (aucun système de fixation sur la pile). Le jumeau `apps/web/src/scripts/roofPro11/poseSurfaces.ts::positionsAppuis`
(l. 867 : `for (let d = reste; d < longueur; d += pasM)`) a la même marche : l'atelier dessine aussi un appui en double (invisible, confondu).

X1 — chiffre de production faux, pas seulement un libellé. `therm.txt` (réponse de 402) : étape `thermique` globale « appliquée »,
1,292 %, motif vide ; l'énergie « après » de la somme = « après » du pan de toit + « avant » du champ au sol + « avant » de
l'ombrière (vérifié sur les nombres publiés). Les 44 modules au sol et sur l'ombrière ne portent AUCUNE perte thermique ; leur
motif publié est celui de la fiche (« ni NOCT ni Uc »), alors que D-ACAL-84 donne une ligne pour un châssis (`pose_libre`) : la
correspondance n'est pas atteinte pour ces pans. Mécanisme relu : `chaine_pertes.py::cascade_de_la_somme` — « une étape omise sur un
pan y laisse passer son énergie inchangée », « appliquée dès qu'elle l'est sur un pan » ; `cascade.etapes_omises` contient bien
`thermique` (`res_402.json`), mais l'écran (`j7_402_therm.png`, ouverte) affiche « Chaleur − 1,2 % » SANS « étape non comptée »
alors que les groupes voisins l'affichent. Cause amont probable, non prouvée : `services/simulation.py` l. 1911-1915 passe à chaque
pan `contexte_plan['plans'] = [avec_site]` ; `etapes/thermique.py::_poses_du_document` / `_genre_de_pose` ne lisent que
`type_pose`/`pose`/`kind`/`family`/`flush` de ce plan ; je n'ai pas lu le contenu des plans TERRAIN / OMBRIERE de 402.
Aucun commit sur `etapes/thermique.py` dans `702c2e3f5..HEAD` ; ceux sur `simulation.py` portent sur la météo.

## Non vérifié

Aucun test lancé (vitest, Django) ; contenu des plans TERRAIN / OMBRIERE de 402 ; plan de câblage ; `plan-pose-480_p2.png` non
ouverte (je m'appuie sur 507) ; liste « Pour un résultat complet » de 557.

COCHABLES: ACAL1717=preuves-R69.md ACAL2048=preuves-R69.md ACAL1671=preuves-R69.md
