# Vérification des preuves P39 (lot 15-b) — 2026-12-05

Vérificateur indépendant, lecture seule. Trace jugée : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P39.md`.
Captures ouvertes une à une (`C:/dev/taqinor-pile-revue/tmp/preuves/P39/`). Texte des tâches relu au plan
(`docs/plans/PLAN_AUDIT_CALEPINAGE.md`, l. 1331, 1335, 1374, 1460, 1475, 1503, 1582).
Lectures en direct faites par moi sur la pile (GET seulement, compte du relecteur) : `calepinages/373/resultat/`,
`373/entree-electrique/`, `373/layout/`, `5/entree-electrique/`, `372/resultat/`, `stock/fiches-techniques/?produit=1070|1165`.
Tests nommés : LUS, NON LANCÉS (ni pytest ni venv sur ce poste : `No module named pytest`).

## Verdicts

| Tâche | Verdict | Clause manquante / défaut |
|---|---|---|
| ACAL889 | COCHABLE | Une ligne par chaîne vue dans le PDF lui-même (texte extrait de `d_373_plan_pose_pdf.pdf` : « Chaîne 1 : 559 V à vide maxi à froid », « Chaîne 2 : 609,8 V à vide maxi… ») et `p889_clip.png`. Consigne mot pour mot (clause serveur) : `backend/django_core/apps/calepinage/tests/test_cal211_plan_pose.py::TensionsDesChainesSurLePlanTest::test_la_consigne_de_la_societe_est_imprimee_mot_pour_mot` (+ réglage vide ⇒ absente, même test). 559 V est juste pour le module POSÉ (11 × 48,3 × 1,05205 = 558,95). |
| ACAL1301 | NON COCHABLE | « verdict FIDÈLE » : le relecteur écrit PROCHE (pas de rangée mm², pas d'étiquettes section·longueur, pas de parafoudre DC, pas de ligne de pied) ; capture prise sur 373, pas sur le calepinage 1 exigé. Le reste est vu (`s1301_1_blocs.png` : centre, zoom ±, légende, cartouche, boutons ; PDF A3 1 p. et DXF `AC1027` valides). |
| ACAL1028 | DEFAUT PRODUIT (mineur) | Croquis grisé + légende exacte + liste au-dessous : vus (`sch_5_1.png`) ; vrai schéma à sa place sur la copie 373 (`s1301_1_blocs.png`, `s1337_1.png`). Mais la clause « les boutons d'export restent ABSENTS tant que `svg` est nul » est fausse à l'écran : « Télécharger (PDF) » et « DXF » sont affichés grisés (`sch_5_1.png`). |
| ACAL1337 | NON COCHABLE + DEFAUT PRODUIT | Exigé : calepinage 5 à 4 chaînes, légende « Chaîne 1 · … Chaîne 4 », 4 couleurs = carte. Vu : 2 chaînes seulement, et la carte de l'étape Électrique n'est pas capturée. Défaut : la légende du SVG servi liste « Chaîne 2 » avant « Chaîne 1 » (`s1337_carte_svg.png`, `s1337_1.png`). |
| ACAL885 | DEFAUT PRODUIT (confirmé) | La feuille affiche le Voc d'une AUTRE fiche que celle du calcul : voir § ACAL885. L'ingénieur ne retrouve pas la Voc à 0,1 V (561,3 contre 559,0). |
| ACAL1322 | NON COCHABLE (défaut non établi) | Aucune pièce ne prouve l'essai : `t1322_1_avant.png` montre le calepinage **9** (bouton désactivé, « simulation périmée »), prise à 06:02:59, AVANT la simulation de 372 (`sim_372.json` à 06:15) ; ni `t1322.json` ni capture d'après. Le cas « rapport rangé à jour » n'a pas été monté. Voir § ACAL1322. |
| ACAL1606 | NON COCHABLE | Clause serveur couverte par des tests (lus) ; la tuile n'est pas vue. Le bloc `validation` servi pour 372 dit : « Écart non mesuré : le délai de la simulation était atteint avant la réponse de PVcalc. » (mon GET) : PVcalc n'a pas répondu à temps, la tuile est donc absente. Ce n'est ni une preuve ni un défaut. |

Total : 1 COCHABLE, 4 NON COCHABLE (dont 1337 avec en plus un défaut), 2 DEFAUT PRODUIT (885, 1028).

## ACAL885 : la cause, prouvée dans le code et sur la pile

- Formule du noyau correcte : `backend/django_core/core/electrique/types.py::_tension_a_temperature` = `v_stc * (1 + coeff/100 * (T − 25))`. Il n'y a pas d'arrondi du coefficient, et la Tmin est la même (`conception.temperatures.froid_c` = 4,18 ; `resultat.temperatures.froid_c` = 4.18).
- La feuille lit `conception.entree.module` (`backend/django_core/apps/calepinage/services/export_tableur.py::_lignes_verification`), qui est le module PAR DÉFAUT de l'entrée. Sur 373, `entree.module_produit` = 1165 (715 W). Les chaînes, elles, sont calculées pan par pan avec la fiche du module POSÉ (`apps/calepinage/services/chaines.py::_concevoir_par_module`, « la fenêtre de tension de CHAQUE pan : celle de SON module »). Sur 373, `modules_par_pan[0].produit_id` = 1070 (710 W). `_nommer_module_pose` ne remplace que le nom et la puissance.
- Fiches lues : produit 1070, Voc 48,30 V, β −0,250 ; produit 1165, Voc 48,50 V, β −0,250.
- Recalcul : 11 × 48,3 × (1 + 0,0025 × 20,82) = 558,95 V, soit 559,0 ✓ ; 12 × 48,3 × … = 609,77 V, soit 609,8 ✓. Avec le 48,5 affiché, on trouve 561,27 V et 612,29 V, comme le relecteur.
- Conclusion : il n'y a pas d'erreur de calcul et pas d'arrondi d'affichage. C'est une erreur de SOURCE dans la colonne « Valeurs de la fiche » (fiche du module par défaut au lieu du module posé). Le relecteur avait raison ; seule sa piste « β effectif » était fausse. Le plan de pose (ACAL889) et le verdict (« 609,8 V sous 1100,0 V ») sont justes.

## ACAL1322 : plausibilité

- `apps/calepinage/services/pack_technique.py::_rendus` : le rapport est réutilisé seulement par `_rapport_remis_a_jour`, c'est-à-dire un rapport d'étude déjà REMIS (`versions_document._deja_remise`) avec l'empreinte du jour et sans sections retenues par la société. Sinon, `rendre_rapport` le rend à nouveau (≈ 110 s selon le constat), et l'écran coupe à 120 s (`frontend/src/features/calepinage/documents/telechargement.js::DELAI_TELECHARGEMENT_MS = 120000`).
- 372 était une copie neuve tout juste simulée, et rien dans la trace ni dans `t1322.mjs` ne remet le rapport. On était donc dans la branche « comportement inchangé » que la tâche laisse hors de son effet. Un échec à 170 s sur une pile chargée y est attendu : ce n'est pas un défaut prouvé de la tâche.
- Test serveur existant (lu) : `apps/calepinage/tests/test_calx326_pack_etendu.py::test_rapport_remis_a_jour_reutilise_sans_second_rendu`. Il ne prouve pas la clause « < 60 s à l'écran ».

## Gestes à rejouer

- ACAL1301 : calepinage 1 de la pile (ou un calepinage dont les câbles sont tracés et qui a un parafoudre DC), mode Guidé, thème clair, 1440 × 900. Le placer à côté de `docs/audits/l5-calepinage/maquettes/Schema.dc.html` en `file://`, puis faire juger FIDÈLE/PROCHE par un relecteur neuf.
- ACAL1337 : calepinage 5, Raccordement, affectation manuelle (ou onduleur à entrées suffisantes) en 4 chaînes admissibles. Capturer la carte de l'étape Électrique, « Schéma détaillé » et le PDF du schéma : 4 couleurs identiques, légende « Chaîne 1 … Chaîne 4 » dans l'ordre. Je n'ai pas vérifié l'affirmation « 4 chaînes non atteignables ».
- ACAL1322 : 372 (simulé, à jour). D'abord Documents, Rapport d'étude, « Remettre » (FR, toutes sections). Puis Expert, Documents, « Composer le dossier technique » avec la file de simulation vide. Noter le statut et la durée du POST `pack-technique/` (< 60 s), le fichier reçu, et faire les captures avant/après.
- ACAL1606 : pile avec PVGIS joignable et file vide. Reconstruire le cas 1898 (2,84 kWc, Casablanca, 30° sud, postes listés au plan), simuler, puis capturer en 1440 × 900 la tuile « Écart avec PVGIS » (« à pertes système égales », plus de + 17,3 %) et la note du rapport.
- ACAL885 et ACAL1028 : rejouer après correction.

## Observations hors tâche

- Légende des chaînes inversée : DEFAUT réel. `backend/django_core/apps/calepinage/services/sld.py::_couleurs_des_chaines` garde l'ordre de première rencontre des lignes d'affectation, et la première ligne de 373 appartient à la chaîne 2 (GET `resultat.electrique.affectation[0].chaine` = 2). Le tireté (`core/electrique/schema.py::_trait_de_chaine`) suit le rang et non le numéro.
- « Fiche technique incomplète » quand aucun onduleur n'est désigné : DEFAUT réel (libellé faux). Sur le calepinage 5, `entree-electrique` donne `materiel.onduleur = null` et `absents = ['onduleur', 'optimiseur']`. Pourtant `apps/calepinage/services/chaines.py::concevoir_par_pan` (l. 1042-1043) publie les six champs `onduleur : …`, alors que son propre commentaire dit « fiche vide, pas une fiche incomplète ». Le front les titre « Fiche technique incomplète » (`frontend/src/features/calepinage/SchemaUnifilairePanel.jsx::LISTES`).
- « 559 V » contre « 609,8 V » : c'est le format `%g`. Cosmétique (OPTIONNEL).

## Corrections proposées (2 lignes chacune)

- ACAL885, `export_tableur.py::_lignes_verification` : pour chaque chaîne, lire Voc et β de la fiche du module de SON pan, celle que `_concevoir_par_module` a employée (l'exposer à côté de `fenetres_par_pan`), avec `conception.entree.module` en repli quand le champ n'a qu'un module.
  Test rouge dans `test_cal179_export_tableur.py` : module par défaut ≠ module posé ⇒ N × Voc × (1 + β/100 × (Tmin − 25)) recalculé depuis la feuille = résultat à 0,1 V.
- ACAL1028, `frontend/src/features/calepinage/atelier/coque/etapes/EtapeSchema.jsx::Telechargements` : ne pas monter le pied de téléchargement quand `!schemaServi`, au lieu de `disabled`.
  Cas ajouté à `EtapeSchema.test.jsx` : `svg` nul ⇒ aucun bouton « Télécharger (PDF) » ni « DXF ».
- Légende, `sld.py::_couleurs_des_chaines` : `sorted(vues.items(), key=numéro)` avant de bâtir le tuple, pour que la légende et le rang du tireté suivent le numéro de chaîne.
  Test dans `test_cal184_sld.py` (ou le module de schéma le plus proche) : affectation qui commence par la chaîne 2 ⇒ légende « Chaîne 1 » avant « Chaîne 2 ».
- Onduleur absent, `chaines.py::concevoir_par_pan` : quand `onduleur_specs` est vide, publier un seul motif « onduleur : aucun onduleur désigné » au lieu des six champs.
  Le front n'a rien à changer : la liste reste servie mot pour mot.

## Non couvert

- Aucun test lancé (pas de pytest ici). Aucun rejeu UI de ma part.
- Je n'ai pas vérifié si d'autres lecteurs de `conception.entree.module` (note de calcul, etc.) affichent eux aussi la fiche du module par défaut à la place du module posé (OPTIONNEL, piste à suivre).
