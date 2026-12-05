# Vérification des preuves R31, R32, R33 (lot 20-d), 2026-12-05

Vérificateur indépendant, lecture seule. J'ai lu les traces `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R31.md`, `preuves-R32.md` et `preuves-R33.md`. J'ai ouvert les pièces sous `C:/dev/taqinor-pile-revue/tmp/preuves/R31`, `R32` et `R33`, avec R27, R28 et R30 pour les clauses déjà vues. J'ai relu le texte de chaque tâche dans les plans (CALEPINAGE, CHANTIERS 667, DEPLOY 902, TRANSVERSE 901) et le code de ce worktree. Décisions appliquées : D-ACAL-182 et D-ACAL-183, ainsi que D-ACAL-104 pour le droit des réglages société. Aucun montant ni nom de client ne figure ici.

## Défaut produit confirmé (bloque ACAL569)

`backend/django_core/apps/calepinage/services/fixation.py::_lignes_de_fixation` (l. 494-503) perd le motif « rangée mixte ».

- `_motifs_orientation` (l. 161-166) produit bien ce motif pour `rangees_*`.
- Mais `_lignes_de_fixation` ne lit `motifs.get(base)` que si `valeur_base is None`. Quand une rangée est mixte, les `rangees_*` restent chiffrées, donc `manquant` vient de `_quantite`, qui vaut `None`.
- Preuve sur la pile : `R32/569_4_rangee_mixte.json` donne 4 / 4 / 13 / 5 avec `manquant: null` sur les quatre lignes. `alertes` ne contient que `controle_non_fait`.
- La clause de la tâche, « une rangée MIXTE … pour aucune des `rangees_*` — et le dit dans `manquant` », n'est donc pas tenue.
- Le test `tests/test_calx359_bom_fixation.py::test_rangee_mixte_compte_ses_modules_et_aucune_rangee` (l. 231) vérifie le motif dans `_grandeurs_du_document`, pas dans la ligne servie. C'est pourquoi il passe.

Repris de lot20-b, non revérifié par moi : `views/pompage.py::_enregistrer_dernier`.

## Verdicts par tâche

| Tâche | Verdict | Vu (pièce) | Geste manquant / remarque |
|---|---|---|---|
| ACAL572 | COCHABLE SANS RÉSERVE | Voir la section ACAL572 ci-dessous. | — |
| ACAL697 | COCHABLE SANS RÉSERVE | Voir la section ACAL697 ci-dessous. | — |
| ACAL687 | COCHABLE SANS RÉSERVE | Voir la section ACAL687 ci-dessous. | — |
| ACAL566 | COCHABLE SANS RÉSERVE | Voir la section ACAL566 ci-dessous. | Libellé à revoir (en option). |
| ACAL902 | COCHABLE SANS RÉSERVE | Voir la section ACAL902 ci-dessous. | En option : le lien n'a pas d'ancre. |
| ACAL721 | COCHABLE AVEC TEST NOMMÉ | Voir la section ACAL721 ci-dessous. | La clause unitaire passe par le test nommé (voir la section). |
| ACAL667 | NON COCHABLE | Voir la section ACAL667 ci-dessous. | La clause « lecture tout rôle » n'est jouée par aucun compte non-admin. |
| ACAL569 | NON COCHABLE | Voir la section ACAL569 ci-dessous. | Corriger le défaut ci-dessus, puis rejouer 569_4. |
| ACAL834 | NON COCHABLE | Voir la section ACAL834 ci-dessous. | Voir la section. |
| ACAL811 | NON COCHABLE | Voir la section ACAL811 ci-dessous. | Voir la section. |
| ACAL901 | NON COCHABLE | Voir la section ACAL901 ci-dessous. | Voir la section. |
| ACAL527 | NON COCHABLE | Voir la section ACAL527 ci-dessous. | Voir la section. |
| ACAL578 | NON COCHABLE | Voir la section ACAL578 ci-dessous. | Voir la section. |
| ACAL711 | NON COCHABLE | La trace l'admet. Seule l'étape omise sans seuil est vue (503). | Saisir un seuil de dérivation société (réglage autorisé par D-ACAL-182). Faire un calepinage à deux pans avec accès solaire par module, puis une simulation. Lire `chaines[].bornes`, `ecart_bornes_pct`, `modules_ombres`, et `entree.bornes` null avec `bornes_motif`. |
| ACAL712 | NON COCHABLE | La trace l'admet. Sans chaîne touchée, aucune carte ne s'affiche. | Même prérequis que 711. Puis lire la carte positive, les parades sans chiffre et « Modifier une chaîne ». |

### ACAL572

Sur la pile, le droit qui garde l'écriture est `calepinage_approuver`, et non `calepinage_gerer` :

- côté serveur : `views/parametres.py::ParametresCalepinageView.put` (l. 416-417) appelle `permissions.py::exiger_droit_reglages_societe`, en plus de `write_permission = CAL_GERER` ;
- côté écran : `useReglagesSociete.js::usePeutReglerSociete` ;
- ce choix découle de D-ACAL-104, qui est plus strict que le texte de la tâche.

La clause littérale « sans `calepinage_gerer`, lecture seule » est tenue par `anon_tech`. Le Technicien n'a pas `gerer` (`permissions_registre.py::TECHNICIEN_PERMISSIONS`). Ce que montre la pile :

- `R33/g1.out` : 12 champs `#lestage-*` en `disabled`, 0 bouton `acal572-enregistrer` ;
- le PUT renvoie 403 ;
- lestage avant = après = `{}` ;
- `g1_anon_tech.png` : aucun bouton.

Le compte Commercial, qui a `gerer` sans `approuver`, est aussi en lecture seule, avec un 403 nommé. Les autres clauses ont été vues en R16, R24 et R27 (lot20-c).

### ACAL697

- `697_api.out` et `697_api2.out` : 201 `deja_remise:false`, puis 200 `deja_remise:true`, avec le même numéro et la même empreinte. Le PDF répond 200 en `application/pdf`.
- `697_pertes.txt` : 1 page, cinq postes, « non compté » avec son motif, 0 « kWh ».
- L'inventaire a été vu en R30.

### ACAL687

- `687_13` : 1 phase, avec la source « saisie ».
- `687_14` : 3 phases, avec la source « Raccordement, prioritaire ».
- `687_d.out` : l'API concorde.
- `687_b.out` : `apiph: null`, donc rien n'est réécrit.
- R30 `a687c.out` : sans saisie, la phrase « non saisi » apparaît.

### ACAL566

- Systèmes créés par l'écran : `566_01` montre les cases de couverture.
- `566_03` et `566_b.out` : « choisi d'après le toit du lead », avec la source `couverture`.
- `566_04` : A + C vide donne A.
- `566_05` : un lead sans toit donne le refus D12, qui liste les trois systèmes.
- R28 `g1` : deux déclarants donnent un refus qui liste ces deux-là.

Le libellé « Aucun (le système unique actif s'applique) » est trompeur (remarque en option).

### ACAL902

- `902_10` : le « ? » sur « Élévation de tension » ouvre une bulle, puis « Voir le lexique complet » mène à `/aide/lexique` (`w1.out`).
- `902_12` : la recherche « Voc » donne une phrase, sans chiffre.
- Les quatre termes ont été vus en R30.

### ACAL721

Vu :

- `721_A` et `721_B` sont identiques à l'octet près (`cmp`).
- Il y a 9 `values` et 9 `bandes` de 3, et la bande médiane est égale à `values`.
- Le geste enregistrer, puis rouvrir l'atelier en Expert › Panneaux (`Z2.mjs`), puis relire, rend les mêmes bandes, avec le même `computedAt`.
- `274_restauration.out` : null, relu null.
- Sans `sousChaines`, il n'y a pas de clé `bandes` (vu en R28, cf. lot20-b).

La clause unitaire porte sur `bandesSolarAccess` : bandes aux centres ±0,434 m, bande basse plus basse que les autres, et cas n = 1. Les bandes ne sont pas affichées à l'écran, donc cette clause ne peut pas être rejouée. Elle est portée par `apps/web/src/lib/shadingEngine.test.ts::"ACAL721 — centresDeBandes"` (l. 181-203), que j'ai lu. En option : ce test n'affirme que `bandes[0] < bandes[2]`.

### ACAL667

Vu :

- `667.out` : sans paramètre, `reste` vaut 25 °C / 1000 W/m², avec les sources nommées.
- Avec `-5` et `800` : la valeur est corrigée, et Isc vaut null avec un motif.
- R30 : un chantier sans calepinage donne `chaines: []` et un motif.

La clause « lecture tout rôle (`READ_ACTIONS`) » n'a été jouée par aucun compte non-admin. Elle est seulement affirmée par le code : `views/commissioning.py`, `READ_ACTIONS`, `LectureDuModule`. Geste manquant : `GET …/valeurs-attendues/` avec `anon_tech`, qui doit répondre 200.

Ensuite seulement, la tâche deviendrait « AVEC TEST NOMMÉ » pour les deux points non rejouables :

- 495 V sur 10 modules : `installations/tests_cal245_bloc_calepinage.py::ValeursAttenduesRecetteTest::test_calepinage_retenu_dix_modules_rend_495_v` ;
- isolation société : `::test_chantier_d_une_autre_societe_404`.

### ACAL569

Vu :

- `569_1` : deux pans, 12 modules portrait sur 1 rangée et 6 modules paysage sur 2 rangées. Le rail paysage donne 8, et non 12. Le reste donne 4, 12 et 6.
- `569_3` : pan sans orientation, tout vaut None et le motif nomme « Zone 2 ».

Ce qui manque :

- `569_4` (rangée mixte) : `manquant` est null. C'est le défaut produit décrit plus haut.
- `569_2` n'est pas un cas mixte : `panelOrientation` reste `landscape` (`y4.mjs` l. 15), et la pièce est identique à `569_1`.

Geste après correction : rejouer 569_4 et lire le motif « Rangée(s) mixte(s)… » sur les lignes `rangees_*`.

### ACAL834

Vu :

- `834_api.out` : `post` 200 et PDF 200.
- `834_p10_raw.txt`, section Pompage :
  - les 5 entrées ;
  - la HMT 80 avec sa source « saisie » ;
  - la pompe : nom, kW, point de fonctionnement ;
  - le variateur, avec « insuffisant non » ;
  - 12 volumes (`m3_mois_plat`) ;
  - la couverture par mois ;
  - l'autonomie ;
  - « Dimensionnement du … ».
- Tout est conforme à `834_post.json`.

Pas vu :

- les quatre composantes de la HMT (`composantes: null`, car la HMT est saisie) ;
- un avertissement servi, car `avertissements` vaut `[]` ;
- « volumes mensuels : non calculés » ;
- la section omise sans dimensionnement.

Gestes à jouer :

1. Rendre le `rapport-etude.pdf` d'un calepinage sans `pompage_dernier` et constater l'absence de la section Pompage.
2. Faire un `POST pompage/` avec une HMT calculée (niveau dynamique, dénivelé, pertes) et lire les quatre composantes dans le PDF.

### ACAL811

Vu :

- `811_02` : rouge, « ✖ Hors fenêtre », 1 à 15 modules, source `tmy`.
- `811_03` : vert pour 15 modules.
- `811.out` : couleurs.

Ce qui manque :

- la clause « fini quand » sur une fiche incomplète : la ligne doit nommer quoi saisir. Il faut patcher la fiche du variateur pour retirer Vmax DC ou les bornes, et laisser `modules_en_serie` vide ;
- la phrase « Pas assez de modules » (variateur min > N) ;
- le groupe « Le champ solaire » à l'écran (champs ≥ 44 px, « Modules posés : M »).

### ACAL901

`w3.mjs` cherche en Expert, mais le panneau « Prêt à envoyer ? » n'existe qu'en Guidé › Documents (R33 (a)). `w3.out` donne `pret: []`.

Geste : Vmax 100 V, puis Guidé › Documents › « Prêt à envoyer ? ». Capturer la ligne orange `cal-pret-ligne-compatibilite_equipements` avec sa raison, puis faire le même chemin avec une batterie.

### ACAL527

Vu dans `527.out` : role=status, 44 px de haut, police 14 px, et des lignes sans couleur.

Pas vu :

- une ligne « non relevé » (`ecart: null`) ;
- « Aucun écart mesurable avec la visite ».

Les deux se rejouent : faire une visite sans une mesure, puis redessiner le pan d'une copie pour qu'il égale la visite.

### ACAL578

Vu :

- 7 pieds (`578_4`, `578_7`), 13 avec une portée de 1,0 (`578_5`) ;
- portée vidée : None, avec un motif qui nomme la grandeur (`578_6`) ;
- entraxe absent : motif (`578_0`) ;
- 15 poteaux ;
- 64 pieux sur 16 tables d'ombrière.

Ce qui manque :

- une surface « sol » de N tables, que la clause nomme et que lot20-b exigeait. Le code est le même (`fixation.py::_grandeur_tables`), mais le cas se rejoue ;
- l'écran Fixation avec ces chiffres (R28 ne montre que 36 pieds).

## Non couvert

- ACAL710 et ACAL694 : NON JOUÉES par R32, hors de mon périmètre.
- Je n'ai pas rouvert les pièces A2, A3 et A5 de R31 ni `res502.json`.
- Je n'ai pas revérifié l'existence de `test_compatibilite_materiel_servie.py::CompatibiliteDuMaterielTest::test_autre_societe_ou_id_inconnu_inconnu` (901).
- Je n'ai lancé aucun test.

## Remarques en option (hors verdict)

- 667 : un paramètre seul (`temperature_c` sans `eclairement_w_m2`) est ignoré en silence.
- 811 : « Courant MPPT du variateur non publié : courant de la chaîne non vérifié » s'affiche en vert. Le rouge pâle (oklch 0,808) a un contraste faible. La phrase « trop longue » est en doublon.
- 834 : la date est imprimée en ISO brut. `volumes.warnings` (« production heure par heure non calculée ») est servi mais n'est pas imprimé : `rapport/pompage.py` ne lit que `avertissements`. Les volumes « à plat » sont donc imprimés sans leur réserve. À arbitrer.
- 578 : quand aucun pan n'a de portée, le motif est « illisible sur le document » au lieu de « portée entre pieds non saisie ».
- 572 : les champs désactivés ne sont pas grisés. Le texte du 403 diffère selon le rôle.
- 902 : le lien du lexique n'a pas d'ancre vers le terme.

## Listes finales

- COCHABLES SANS RÉSERVE :
  - ACAL572 (`preuves-R33.md`) ;
  - ACAL697 (`preuves-R32.md`) ;
  - ACAL687 (`preuves-R32.md`) ;
  - ACAL566 (`preuves-R32.md`) ;
  - ACAL902 (`preuves-R32.md`).
- AVEC TEST NOMMÉ :
  - ACAL721=`apps/web/src/lib/shadingEngine.test.ts::ACAL721 — centresDeBandes (trois bandes ; n = 1)` (trace principale `preuves-R32.md`).
- NON COCHABLES : ACAL667, 569, 834, 811, 901, 527, 578, 711, 712.
- Défauts produit confirmés :
  - `backend/django_core/apps/calepinage/services/fixation.py::_lignes_de_fixation` (motif de rangée mixte perdu) ;
  - repris de lot20-b, non revérifié : `views/pompage.py::_enregistrer_dernier`.
