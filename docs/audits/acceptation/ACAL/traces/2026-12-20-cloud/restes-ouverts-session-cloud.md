# Restes ouverts de la session cloud (arrêt de la campagne au lot 68)

Rien n'est coché ici. Liste de ce qui reste ouvert à la fin de la session cloud.

## Branches poussées mais pas encore dans lot67/assemblage

- `lot67/chaleur` — cfcb0828b6 (sans coefficient de chaleur, la simulation se dit
  incomplète) et 8c50306eeb (cache PVGIS compressé, borné à 64 Mio ; 2e passage d'une
  grille de 7 cases 100 s → 7,5 s, 0 appel ; pointe mémoire 763 → 644 Mo ; sorties
  identiques au bit). Non vérifié : pointe mémoire sans le relevé mémoire, test « lent ».
- `lot67/onduleur-carte` — 72b54ff274 (un onduleur par calepinage, celui que le devis
  prend, partout ; rejeu 33).

## Décisions ouvertes (orchestrateur ou fondateur)

1. Refus à la génération d'un couple module/onduleur incompatible, dérogation comme sortie : à valider.
2. Déclarer aussi incomplète une fiche sans Uc ni NOCT, et une série météo sans température ?
3. ACAL1720 : renuméroter les chaînes à partir de 1 (touche `apps/web` et `chaines.py`) ou garder les trous ?
4. `pret_a_envoyer.py` et `parcours_guide.py` (interdits à cette session) : « Matériel électrique
   désigné », badge « en recalcul », clé de lecture unique — à faire par la session propriétaire.
5. Le moteur du devis simule l'option « avec batterie » alors que le calepinage lit l'option du
   devis : le correctif change des chiffres de devis, non fait.
6. Les 75 résultats calculés sur la série météo d'essai : à marquer périmés ? Un fichier de
   12 mois : année glissante ou année civile ?
7. « Mettre à jour le devis » sur un devis envoyé (D-ACAL-73) : garder ou fermer ?

## Restes proposés, non commencés

- Réunir `devis_retenu._en_recalcul` et `equipements.conception_en_recalcul` en une seule source.
- Garde « en recalcul » dans `plan_cablage._affectation_publiee_du_calepinage` (plan de câblage PDF, schéma unifilaire).
- Mention « provisoire » dans le DXF.
- Les trois lectures de l'option retenue dans `devis_retenu` et `sld.py`.

## Signalé, hors de cette session

- `check_forme_code` rouge sur la base lot66 : `PanneauProduction.test.jsx` à 2 309 lignes (commits d'autres lanes).
- `test_r4219` (test_acal_refus_simulation) déjà rouge sur la base avant ces changements.
