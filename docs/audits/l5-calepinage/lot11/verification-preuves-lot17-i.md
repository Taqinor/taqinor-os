# Vérification des preuves R9 (lot 17-i) — 2026-12-05

Vérificateur indépendant, lecture seule. Je n'ai rien lancé sur la pile : aucune simulation, aucune écriture. J'ai relu les fichiers bruts de `C:/dev/taqinor-pile-revue/tmp/preuves/R9/`, refait les calculs en Python à partir des nombres bruts et lu le code au commit `c5ea98c4e` (`git show c5ea98c4e:<fichier>`).
Trace relue : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R9.md`. Textes des tâches : `docs/plans/PLAN_AUDIT_CALEPINAGE.md`, l.966 (692), 967 (693), 988 (779), 1206 (705), 1207 (706), 1229 (733), 1230 (736), 1329 (883).

## Pile et dates

- La pile passe sur `c5ea98c4e` le 2026-12-05 à 04:19:50Z (horodatage du dossier `C:/dev/taqinor-pile-revue/code-c5ea98c4e` et du fichier `code-courant`). Le commit lui-même est du 04:09:38Z.
- Date `calcule_le` des résultats lus : 402 08:46Z, 403 09:18Z, 404 09:16Z, 407 09:27Z, 409 09:38Z, 398 08:00Z, 325 05:31Z, 350 05:20Z. Tous ces calculs sont **postérieurs** à la mise en place de c5ea98c4e.
- Deux lectures sont antérieures, et aucun verdict « prouvé » ne s'appuie dessus : le résultat de 105 (2026-12-04T22:13Z, utilisé seulement pour constater l'absence de charge en 779) et la validation de 228 (`faite_le` 01:10:50Z, citée en 692).

## Écran ou donnée ? (méthode)

| id | ce que demande la « Preuve en direct » | une lecture API suffit-elle ? |
|---|---|---|
| 733 | « `POST …/entree-electrique/` avec deux lignes marquées, relire `GET …/resultat/` : `electrique.affectation[]` » | oui |
| 736 | « calepinage à ratio DC/AC élevé : `GET resultat/`, étape `ecretage`, `entree.distribution` non nul » | oui |
| 705 | « revue de données : `GET resultat/` du golden : douze PR autour du PR annuel, un mois d'été à température plus haute » | oui |
| 706 | « revue de données : `GET resultat/` d'un calepinage de démo : `gain_pct` positif pour un toit incliné, motif nommé pour un fichier déposé sans horizontale » | oui |
| 693 | « revue de données sans écran : … `garantie.pct_a_25_ans` égale la fiche » | oui, mais il faut une simulation sur une fiche garantie |
| 692 | « revue de données sans écran : simuler un calepinage de démo à pertes déclarées inégales et lire `validation.poste_principal` » | oui, mais il faut une simulation |
| 779 | « cocher la case d'ACAL780 sur un véhicule déjà possédé et lancer la simulation » | **non** : il faut le geste à l'écran (la case) puis une simulation |
| 883 | « deux variantes dont une avec une autre poussière : la réponse nomme la différence » | oui, mais il faut deux variantes simulées |

## Verdicts par tâche

### ACAL733 — COCHABLE
- La copie 420 est faite depuis 409 (`dup_A.out` : `"calepinage": 420`, `"source": 409`). Avant le geste, son `affectation_manuelle` vaut `None` (`entree_A_avant.json`).
- Le POST répond 200 (`a733_post.out`). Dans `a733_get_resultat.out`, j'ai recompté avec Python : 16 lignes, `[('area-2#32', True), ('area-2#22', True)]` et 14 lignes **sans** la clé. Le « fini quand » est donc tenu.
- Le refus en 400 d'une valeur non booléenne n'est pas exigé par la preuve en direct, et sa réponse n'a pas été conservée dans un `.out`. Seule la console l'a vue (`a733.mjs`, ligne `non bool`), donc ce point n'est pas traçable. Le code nomme bien le module et le champ : `services/chaines.py` l.1754-1759 au commit c5ea98c4e (« Le champ « optimiseur » du module « {module} » doit être vrai ou faux »). Le cas `optimiseur: false` du Given n'a pas été joué, et la preuve ne l'exige pas.

### ACAL736 — COCHABLE
- 402 : ratio DC/AC servi de 7,002 (35,01 / 5), c'est bien le cas dur « ratio élevé ».
- Recalcul fait sur `res_402.json` :
  - 128 classes, toutes de largeur 0,25 = borne / 20 ;
  - toutes alignées sur la borne (5 / 0,25 = 20) ;
  - triées dans l'ordre et sans classe vide ;
  - somme des classes 56 013,967 contre `energie_totale_kwh` 56 013,966 ;
  - part 37 380,541 / 56 013,966 = 66,734 %, égale à `part_ecretee_pct`, à `entree.ecretage_pct`, à `perte_pct` de l'étape et à `ratio_dc_ac.ecretage_pct` ;
  - l'énergie écrêtée servie tombe dans l'encadrement que je déduis des classes au-dessus de la borne (37 228 à 37 532).
- Contre-épreuve sur 409 (`a736.out`) : part 0 et énergie écrêtée 0.

### ACAL705 — COCHABLE AVEC ÉCART
- Recalcul sur 409, 407, 404, 403 et 402 : les 12 `pr` égalent exactement `p50_kwh` du mois ÷ (`irradiation_plan_kwh_m2` du mois × `production.total.kwc`). Le PR pondéré égale le PR annuel servi : 0,7397 contre 0,74 et 0,7920 contre 0,792.
- 409 : `complete` vrai, les 12 PR vont de 0,7207 à 0,7685 autour de 0,74. Il fait 12,28 °C en janvier contre 23,72 et 24,24 °C en juillet et en août.
- **Écart** : la preuve demande le résultat « du golden » (`tests/golden_simulation/cascade_pluriannuelle_casablanca.json`). Or ce golden est un fichier de test, pas un calepinage de la pile. R9 a lu 409 à la place (Casablanca, mode pluriannuel 2014-2023, plan incliné de 15° au sud), ce qui me paraît équivalent sur le fond. Aucune décision de `docs/audits/decisions.yml` ne couvre ce remplacement (grep `golden|ACAL705` : 0 entrée pertinente).
- La branche « résultat incomplet ⇒ `pr` null » n'est pas jouée en direct, et la preuve ne la demande pas.

### ACAL706 — COCHABLE AVEC ÉCART
- Toit incliné, cas 409 : plan à 15° au sud, `gain_pct` 9,5. Mon recalcul donne (2 168,861 / 1 980,783 − 1) × 100 = 9,495. `plan_annuel` égale la somme des 12 `irradiation_mensuelle` (2 168,861), et `ghi_mensuel` a 12 lignes dont la somme vaut 1 980,784.
- Fichier sans horizontale, cas 325 : le `sha256` de `simulation.meteo_fichier` (9fc31512…5488) est identique à celui de `C:/dev/taqinor-pile-revue/tmp/preuves/P27/meteo_demo.csv`. L'en-tête de ce fichier est `horodatage,gi_w_m2,t2m_c` : il n'a **aucune colonne horizontale**, c'est bien le cas dur. Toutes les valeurs servies sont nulles, le motif est nommé et la production est publiée (`complete` vrai).
- La réserve « simulé par d'autres » ne compte pas : la preuve est une revue de données, et le calcul est postérieur à c5ea98c4e.
- **Écart, constat de justesse** : pour 350 (PVGIS injoignable), `motif_omission` sert « … PVGIS est injoignable (RemoteDisconnected) : aucune production n'est publiée — le module ne remplace jamais une mesure manquante… ». Or 350 publie bien sa production (`complete` vrai). Le motif affirme donc une chose fausse. La cause est dans `services/gain_inclinaison.py::demander`, qui recopie tel quel le message de `PvgisIndisponible` via `MOTIF_REFUS.format(motif=refus)`. Ce message est écrit dans `services/pvgis_serie.py` l.531-534 pour le cas où **toute** la simulation s'arrête. Il sera montré à l'utilisateur dès qu'ACAL707 ou ACAL708 afficheront le bloc. Aucune décision ne couvre ce point ; il faut ouvrir une tâche (motif propre au gain, sans « aucune production n'est publiée »).

### ACAL693 — NON COCHABLE (clause 1 non jouée)
- Clause 2 vue sur `res_409.json` et `r_398.json` :
  - `duree_de_vie` porte les clés exactes du Then ;
  - `garantie.motif` nomme « FicheTechnique.garantie_pct_a_10_ans », « FicheTechnique.garantie_pct_a_25_ans » ;
  - `projection` a 1 élément ;
  - `motif_omission` est celui du tableau.
- **Justification de R9 inexacte** : selon lui, la clause 1 n'est « pas jouable, aucune fiche ne porte à la fois dégradation et garanties ». Or `etapes/vieillissement.py::_garantie_fabricant` (l.276-302) lit **seulement** les deux champs de garantie, sans la dégradation. De plus, le comptage par champ (`fiches.mjs`) n'a été écrit dans aucun `.out` : l'affirmation « 109 fiches » n'est pas traçable.
- Montage minimal :
  1. Relancer `fiches.mjs` en conservant le résultat, et filtrer les fiches de module dont `garantie_pct_a_10_ans` et `garantie_pct_a_25_ans` sont tous deux renseignés.
  2. Si une telle fiche existe : sur la copie 420 (appartenant à R9), poser ce module sur tous les pans (sinon, avec plusieurs modèles, la paire doit être commune), lancer **une** simulation, puis comparer `GET resultat/` `production.duree_de_vie.garantie.pct_a_25_ans` à la fiche.
  3. Si aucune n'existe : il faut **écrire au catalogue** les deux champs d'une fiche, ce qui demande l'accord de Reda.

### ACAL692 — NON COCHABLE (clause 1 non jouée)
- Clause 2 vue : sur `val_397.json`, `mensuel[0]` = mois 1, écart −1,82, PVcalc 727,7, chaîne 714,5 (calculé à 07:43Z, après c5ea98c4e). La clé `poste_principal` est présente et vaut null.
- **Le cas dur ne peut pas être joué en direct par construction.** `services/validation.py` (l.680-707) envoie à PVcalc comme perte plate la perte de `_perte_systeme(cascade)` arrondie au millième. Ensuite, `_pertes_totales` (l.512-531) compare cette même valeur à celle que PVGIS renvoie (`system_loss`). On obtient donc toujours `chaine_pct == pvgis_pct` :
  - 397 : 11,4 / 11,4 ;
  - 228 : 9,8 / 9,8 ;
  - 398 : 12,6 / 12,6 ;
  - 350 : 13 / 13.

  Dans ces cas, `egales` vaut faux à cause de `omises_vs_pvgis` (niveau d'irradiance), pas à cause d'une perte plus forte côté chaîne. La branche `chaine_pct > pvgis_pct` de `_poste_principal` (l.322-346) n'est atteignable que si PVGIS applique une autre perte que celle reçue. Sur 402 et 403 (plusieurs orientations) et sur 404 et 407 (délai atteint), aucun écart n'est mesuré.
- Montage minimal pour obtenir un `poste_principal` non nul en direct : ce serait par la branche ACAL1606/1961 (`egales` vrai et écart au-delà de la tolérance), qui n'est **pas** le Given d'ACAL692. Elle exige :
  - une fiche de module avec une courbe de rendement à faible éclairement, pour que `niveau_irradiance` ne soit plus omis (**écriture au catalogue**) ;
  - `parametres.simulation.tolerance_validation_pct` saisi (**écriture aux réglages société**) ;
  - un seul plan, et une simulation où PVcalc répond dans le délai.
- Il faut une décision de Reda : soit accepter que le cas dur d'ACAL692 soit prouvé par son seul test, soit reformuler la preuve en direct.

### ACAL779 — NON COCHABLE (non jouée ; la preuve exige un écran)
- La preuve nomme un geste à l'écran (la case d'ACAL780), qu'aucune lecture API ne remplace. ACAL780 est d'ailleurs lui-même BLOCKED, avec sa preuve due (plan l.989).
- La case existe dans la source : `apps/web/src/scripts/roofPro11/chargesAvenir.ts` l.159 et 177.
- Montage minimal, sans écriture au catalogue ni aux réglages :
  1. Dupliquer 398 avec un lead d'essai, comme dans `s1.mjs`. 398 porte une charge `vehicule` sans le drapeau et a été calculé à 08:00Z, après c5ea98c4e.
  2. Dans l'atelier de la copie, cocher « déjà dans les factures » sur la charge n°1 et enregistrer (cela prouve aussi ACAL780). Faire une capture.
  3. Lancer une simulation.
  4. Lire `GET resultat/` :
     - `consommation.charges[]` ne contient plus de véhicule ;
     - `consommation.total_charges_kwh` a baissé de l'énergie annuelle du véhicule ;
     - l'avertissement « La charge n°1 (vehicule) est déjà comprise dans les factures… » est présent ;
     - la simulation a abouti.

  Point d'attention : R9 a cherché l'avertissement dans `avertissements` à la racine. La liste `consommation.avertissements` existe aussi : il faut lire les deux.

### ACAL883 — NON COCHABLE (non jouée ; le geste exact semble inatteignable)
- R9 a lu `comparer/` sans aucune variante (`scan2.out` : `cmp 0 null vars 0`). La route réelle est `calepinages/<pk>/comparer/` (`views/calepinages.py` l.989), et non `variantes/comparer/` comme l'écrit le texte.
- **Constat (spécification), lu dans le code mais non joué** :
  - la poussière est un réglage **société** : `reglages_utilises.salissure_mensuelle_pct`, source « texte » (`res_409.json`), et non `poussiere` ;
  - les réglages société entrent dans l'empreinte de simulation (`services/simulation.py::empreinte_simulation` l.587-605, qui reçoit aussi la signature du fichier météo) ;
  - une variante calculée sous d'anciens réglages est donc déclarée périmée (`services/comparaison.py::simulation_perimee_de_la_variante` l.108-132, avec `reglages=parametres_societe(...)`) ;
  - elle est alors exclue de `hypotheses` (`selectors.py::comparer_variantes`, filtre `_production_comparee` ; `colonnes_production` rend `False, MOTIF_PERIMEE` l.190-191).

  Conséquence : simuler A, changer la poussière, puis simuler B donne `comparees` 1 et `identiques` null, jamais « la différence nommée ». Le même raisonnement vaut pour `fenetre_annees` (réglage société) et, selon toute vraisemblance, pour un fichier météo déposé sur le calepinage.
- Montage minimal :
  1. Copier un calepinage simulé et créer 2 variantes.
  2. Les simuler toutes les deux sous **les mêmes** réglages. Cela prouve la branche `identiques: true, differences: []`, mais pas le Given.
  3. Pour obtenir une différence nommée, il faut **soit** un réglage par variante (n'existe pas dans le code lu), **soit** une différence de météo portée par la variante (point météo : non vérifié), **soit** une décision de Reda qui accepte le test seul pour cette branche.

  Dans tous les cas, l'écriture aux réglages société ne suffit pas.

## Décompte
- COCHABLE : 2 (733, 736).
- COCHABLE AVEC ÉCART : 2 (705 : calepinage 409 lu à la place du golden ; 706 : motif faux en cas de PVGIS injoignable). Aucune décision ne couvre ces écarts.
- NON COCHABLE : 4 (693, 692, 779, 883).

## Non couvert
- Je n'ai rejoué aucune requête sur la pile. Je n'ai pas vérifié le point météo par variante (883), ni le comptage réel des fiches garanties (693).
- Le 400 d'ACAL733 n'est vu que dans la trace et dans le code, pas dans un `.out`.

## Remarques facultatives
- 403 : `production.total.kwc` vaut 100,155 alors que `pose.kwc` vaut 103,015. Le PR (0,104) est calculé sur le premier. La cause n'a pas été cherchée.
- La trace cite `t779.txt` comme preuve de 779 : c'est le texte de la tâche, pas une preuve.
- La validation de 228, citée en 692, a été calculée avant le passage à c5ea98c4e.
