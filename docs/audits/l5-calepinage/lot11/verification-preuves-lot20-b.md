# Vérification indépendante des preuves R28 et R30 (lot 20-b)

Date : 2026-12-05. Vérificateur en lecture seule. Aucun fichier produit, aucun plan et aucune trace n'a été modifié. Aucun commit.

## Règles appliquées
- Le texte de chaque tâche est lu clause par clause : Given/When/Then, fini-quand, Persistance et Preuve en direct. Sources : `docs/plans/PLAN_AUDIT_CALEPINAGE.md`, plus `PLAN_AUDIT_DEPLOY.md` (ACAL902), `PLAN_AUDIT_TRANSVERSE.md` (ACAL901) et `PLAN_AUDIT_CHANTIERS.md` (ACAL667).
- Pour chaque clause, j'ai ouvert la pièce elle-même (.out, .json, .png) dans `C:/dev/taqinor-pile-revue/tmp/preuves/R28/` et `R30/`. La trace ne suffit pas.
- D-ACAL-182 (`docs/audits/decisions.yml`) : le catalogue et les réglages de la pile peuvent être modifiés librement. Un « catalogue incomplet » n'excuse donc pas un geste manquant.
- D-ACAL-183 : « avec test nommé » n'est accepté que pour une clause impossible à rejouer à l'écran ou par l'API de la pile.
- Ce qui bloque une coche sans réserve :
  - une capture identique à une autre ;
  - une pièce vide ;
  - une clause seulement « renvoyée » ;
  - un défaut produit sur la clause.

## Pièces
- Traces :
  - `preuves-R28.md` : md5 eff24d34c0708f231c278d3b434d887d.
  - `preuves-R30.md` : md5 35275298a9fdcb50ea04884309401998.
- Doublon de capture en R30 : `687_02_verdict_avant.png` et `687_04` ont le même md5 (1e625e6c33e9be9bd0d1cd9b4490b8b0).
- Les captures 697_00 à 697_05, 710_01 et 811_01 ont toutes un md5 distinct.
- `811_02_ligne_rouge.png`, que produit `a811e.mjs`, est ABSENT du dossier R30.

## Synthèse

| id | verdict | clause par clause (vu / non vu) | geste manquant |
|---|---|---|---|
| ACAL566 | NON COCHABLE | Vu : le refus qui nomme les deux déclarants (g1.out, g1_tuiles_bom.json). Pour un lead bac_acier, le système à couverture vide est retenu avec la source « parametre ». | Un système actif « tuiles » et un « bac_acier » sur un lead tuiles : l'onglet Fixation doit appliquer « tuiles » sans geste, avec `systeme_source` « couverture » et la phrase « (choisi d'après le toit du lead) ». Manquent aussi le cas A tuiles + C vide ⇒ A, et les six cases à cocher de Réglages de fixation (les systèmes ont été créés par l'API et non par l'écran). |
| ACAL721 | NON COCHABLE | Vu : 15 valeurs et 15 bandes de 3 ; la bande médiane est égale aux valeurs ; pas de clé `bandes` sans sous-chaînes. | Persistance : enregistrer, rouvrir et relire des bandes identiques. Ce geste n'a pas été joué. La restauration finale de la fiche 274 n'a pas été relue, et la trace R28 l'admet. |
| ACAL959 | COCHABLE SANS RÉSERVE | Les valeurs de la source et de la copie sont identiques (m1_source_entree.json, m1_copie_entree.json). Les écrans Matériel et Saisies de la copie sont vus (m2_materiel.png et m2_saisies.png, md5 distincts). `services/electrique.py::entree_electrique_servie` rend l'entrée stockée clé par clé, sans valeur par défaut. | — |
| ACAL578 | NON COCHABLE | Vu : 36 pieds (k=1) ; 64 pieux pour une ombrière de 16 tables ; entraxe ⇒ None avec un motif nommé. | Une surface au sol de N tables avec 4 pieds par table. La portée retirée sur un pan qui porte des modules ⇒ None qui nomme la portée. Une ombrière avec entraxe et section ⇒ poteaux comptés. Une portée ≥ 2 × le pas (k≥2), ou un test nommé pour le cas littéral de 7. |
| ACAL569 | NON COCHABLE | Vu : la règle paysage donne 0 sur des rangées seulement portrait et 24 sur 6 rangées paysage (e1.out). | Deux pans comptés en même temps, avec des orientations différentes. Les bases `modules_*`. Un ancien document ⇒ None qui nomme le pan. |
| ACAL831 | NON COCHABLE | Le POST sur 500 renvoie `enregistre: true`. La preuve « inchangé » est sans objet, car `GET resultat/` ne sert pas `pompage_dernier` : grep « pompage » dans `services/electrique.py::resultat_calepinage` = 0, et 0 aussi dans `contract_samples/calepinage_resultat.json`. Le motif du verrou n'est PAS rendu mot pour mot (défaut ci-dessous). | Relire la valeur stockée par le seul lecteur qui existe : `rapport-etude.pdf`, section Pompage, date `enregistre_le`. Montrer que le calepinage verrouillé reste sans enregistrement. Corriger le motif avant de le cocher. |
| ACAL902 | NON COCHABLE | Vu : les quatre définitions du lexique, sans chiffres. | La Preuve en direct : le « ? » posé sur une tension dans l'atelier doit mener à la définition du lexique. |
| ACAL901 | NON COCHABLE | Vu par l'API : « incompatible » avec ses raisons ; « inconnu » ⇒ Non vérifiable. | La ligne prêt-à-envoyer à l'écran (orange, avec la raison), avec une Vmax à 100 V. Le cas batterie. Le cas « autre société » peut passer par le test nommé `backend/django_core/apps/calepinage/tests/test_compatibilite_materiel_servie.py::CompatibiliteDuMaterielTest::test_autre_societe_ou_id_inconnu_inconnu`, une fois l'écran joué. |
| ACAL687 | NON COCHABLE | Vu : la condition « fini quand » (les phases ne sont plus demandées). Les captures 687_02 et 687_04 sont identiques au md5 près. | La source citée « saisie — phases (Saisies électriques) » sur l'écran Raccordement ou par GET raccordement. Saisir 3 dans Raccordement : la valeur l'emporte et l'écran le dit (`services/electrique.py` l.2533-2537). |
| ACAL527 | NON COCHABLE | Vu (527_02_tableau.png) : le bandeau « 3 écarts avec la visite », le tableau Visite/Dessin/Écart sans couleur d'erreur, l'orientation côte à côte et la légende. | Une ligne `ecart: null` ⇒ « non relevé ». Le cas sans écart ⇒ « Aucun écart mesurable ». Les mesures 44 px et 12 px. La « clause restante » de la trace n'est pas nommée. |
| ACAL697 | NON COCHABLE | Vu : le code `pertes_en_postes` est présent dans l'inventaire de l'écran Documents (a697c.out, `codes`). Le bouton Remettre produit une version « v1 — à jour » (a697c.out `apres2`). Le second clic ne change rien à l'écran (a697d/e.out). Non vu : le PDF n'a jamais été ouvert ni téléchargé (aucun PDF en R30). Les statuts 201 puis 200 `deja_remise` n'ont pas été lus à l'API. | Ouvrir `pertes-en-postes.pdf` : une page, le titre « Étude technique », cinq phrases, aucun kWh, un poste « non compté » avec son motif. Lire les deux réponses de `POST remettre-document/` (201, puis 200 avec `deja_remise: true`). |
| ACAL710 | NON COCHABLE | Les fiches 256 et 271 ont été patchées (dégradation et garantie), puis remises à null avant tout calcul (a710b_set/restore.out). L'onglet Production affiche « simulation périmée » et « Production non calculée » (710_01, a710c_avec_fiche.out `ligne: []`). La ligne « Année basse … · Dans N ans … » n'est jamais vue. | Fiche avec dégradation et garantie, puis « Relancer la simulation ». Lire « Dans 25 ans : … (garantie fabricant : z %) » et le repli « Sur N ans ». Retirer la dégradation et lire le motif qui remplace le tableau. Rien n'empêchait ce geste : le bouton est à l'écran (D-ACAL-182). |
| ACAL694 | NON COCHABLE | Aucune pièce propre : la trace renvoie à a710*.out, qui ne contient aucun rapport. | Générer `rapport-etude.pdf` après une simulation faite avec une fiche qui porte la dégradation : la table « Production année par année » apparaît sous les quantiles. Puis retirer la dégradation : le motif apparaît à la place. |
| ACAL667 | NON COCHABLE | Vu par l'API de la pile (a667b/c/d/e.out) : les valeurs attendues CH1 et CH2 avec leurs sources nommées. Avec Voc 49,5 V sur une chaîne de 3 modules, la valeur passe à 148,5 V, puis elle est restaurée et relue. Un chantier sans calepinage retenu ⇒ `chaines: []` et un motif. La recette créée a été supprimée (204, puis 404). Non vu : l'appel avec `?temperature_c=` et `?eclairement_w_m2=`, pourtant dans le When et rejouable en une requête (la vue les lit, `views/commissioning.py::CommissioningRecordViewSet.valeurs_attendues` l.245-247). | La même URL avec `?temperature_c=…&eclairement_w_m2=…` : la réponse doit porter ces valeurs. Une fois ce geste joué, le littéral « 10 modules ⇒ 495 V » et l'isolation entre sociétés peuvent passer par des tests nommés qui existent : `backend/django_core/apps/installations/tests_cal245_bloc_calepinage.py::ValeursAttenduesRecetteTest::test_calepinage_retenu_dix_modules_rend_495_v` et `::test_chantier_d_une_autre_societe_404`. |
| ACAL834 | NON COCHABLE | Vu : `POST pompage/` sur 500 avec 21 puis 10 modules, `enregistre: true`, la pompe et le variateur retenus (a834b.out). La section Pompage du PDF n'a pas été rendue, et la trace l'admet. | Rendre `rapport-etude.pdf` après le POST. La section Pompage doit imprimer telles que servies : les entrées, la HMT, la pompe, le variateur, les 12 volumes (`m3_mois_plat` ici, PVGIS étant à null), la couverture et `enregistre_le`. |
| ACAL811 | NON COCHABLE | L'API (a834b.out) sert `hors_fenetre` avec une longueur max de 15, et `conforme` pour 10 modules. À l'écran (811_01, a811e.out), le champ vaut 21. La ligne dit « Voc à froid —, fenêtre du variateur inconnue : ⚠ À vérifier aucun variateur retenu », car le besoin n'était pas saisi. La ligne rouge n'est jamais vue, et 811_02 est absent. | Dans l'onglet Pompage, remplir le formulaire (besoin, HMT…) avec 21 modules en série ⇒ ligne rouge « Hors fenêtre » qui cite la longueur max. Puis saisir la longueur max ⇒ ligne verte. |

Décompte : 1 COCHABLE SANS RÉSERVE, 0 AVEC TEST NOMMÉ, 14 NON COCHABLES, sur 15 tâches.

## Défauts produit confirmés
- `backend/django_core/apps/calepinage/views/pompage.py::_enregistrer_dernier` :
  - Le code fait `' '.join(str(m) for liste in refus.detail.values() for m in liste)`.
  - Quand `services/verrou.py::VerrouilleRefuse.__init__` ajoute `corps.update({'detail': message, **marques})`, les valeurs sont des chaînes. L'itération parcourt alors les caractères.
  - Résultat : `motif_non_enregistre` sort en lettres espacées (a831.out, a831_brut.out).
  - Cela viole la clause d'ACAL831 « le motif du verrou mot pour mot ».

## Défaut annoncé par la trace et non confirmé
- R30 annonce un « défaut 697 » : aucun message « déjà remise » à l'écran.
- Le texte d'ACAL697 n'exige que la réponse API `201` puis `200 deja_remise`. `views/remise_document.py` l.169-180 la sert.
- Le front ne lit `deja_remise` nulle part : grep dans `frontend/src/features/calepinage`, hors tests, = 0.
- C'est donc une observation d'ergonomie, et non un défaut au regard de la tâche.

## Non couvert
- Aucun geste n'a été rejoué sur la pile : vérification sur pièces et sur le code seulement. Aucun test n'a été exécuté.
- Je n'ai pas vérifié que les tests nommés passent. J'ai seulement vérifié qu'ils existent et qu'ils portent la clause.
- L'état final de la fiche 274 (R28) n'a pas été relu sur la pile.
- Le soupçon d'un défaut de persistance de l'orientation (ACAL569) n'est pas confirmé.

## Remarques facultatives
- Le libellé « Aucun (le système unique actif s'applique) » s'affiche alors que plusieurs systèmes sont actifs (R28, Fixation).
- Deux erreurs 403 apparaissent dans la console à chaque ouverture de l'atelier.
- ACAL811 : sans variateur retenu, le motif servi est « aucun variateur retenu ». Le texte demande que `non_verifiable` nomme le champ ou la fiche à compléter. Il faut vérifier, sur une pompe chiffrée, si ce motif suffit.
- Les patchs de catalogue des preuves 834 et 811 ont été restaurés et relus (a811d.out et a811e.out, `apres` identique à `catalogue_avant_834.json`).

## Listes finales
- COCHABLES SANS RÉSERVE : ACAL959.
- AVEC TEST NOMMÉ : aucune.
- Défauts produit confirmés : `backend/django_core/apps/calepinage/views/pompage.py::_enregistrer_dernier`, dont le motif de verrou sort en lettres espacées parce que la jointure parcourt les valeurs chaîne de `VerrouilleRefuse.detail`.
