# Lot 27 — défauts (suite du rejeu R101 et des deux instructions R100), session cloud

Branche `cloud/lot27-defauts`, partie de `origin/dev-lot26` (7b051159). Un commit par point, poussé après chaque point.
Aucune PR, aucune coche, rien dans `docs/plans/`. Aucun golden, `contract_samples`, instantané ni liste d'exceptions modifié.

## Bilan

| Point | État | Commit | Test nommé (module existant) | Rouge vu | Mutant |
|---|---|---|---|---|---|
| ACAL1608 (provenance de la consommation) | corrigé | f38ed371 | `test_acal_consommation_proposee.py` (serveur) ; `production/ChargesAjoutees.test.jsx` (écran) | oui, puis vert | rouge (serveur et écran) |
| R101-PART (« Part de la consommation non calculée ») | corrigé, une limite à décider | a5c6a3ab | `test_conso_couv_auto.py` | oui (refus « agrégée au jour ») | rouge |
| R100-ONDULEUR (écart d'onduleur dans l'aperçu) | corrigé | 5caab61b | `test_acal_resync_annonce.py::ResyncAnnonceTest::test_r100_onduleur_apercu_dit_l_onduleur_de_la_conception_que_le_devis_ne_porte_pas` | `Lists differ: [] != ['onduleur_produit']` | rouge |
| R100-TAILLE (question de taille pendant « conception en cours ») | **arrêté, à décider** | hors branche : `cloud/lot27-taille-a-decider` | `test_acal_generer_devis_portes.py` | `201 != 409` | rouge |

## Par point

### ACAL1608
- **Cause** : `services/courbe_charge.py::_courbe_de_base` disait « layout » pour une consommation que le serveur avait lui-même
  copiée de la conception du lead (`consumption.source.origine == 'conception'`, posé par
  `consommation.py::document_avec_conso_de_la_conception`).
- **Correction** : dans ce cas, `courbe_origine` vaut `facture_lead`, une valeur déjà admise par le contrat. L'écran
  (`production/ChargesAjoutees.jsx`) dit « facture du lead, lue sur sa conception ». Une vraie saisie garde « courbe saisie dans l'atelier ».
- **Les chiffres ne bougent pas** : le test compare `total_kwh`, `total_base_kwh` et `profil_mensuel` avec et sans la provenance.
- **Effets de bord, à savoir** : ces calepinages reçoivent maintenant la supposition `consommation_facture_lead`
  (`suppositions.py`, valeur = le total réellement lu) et le PDF dit « profil de la facture » (`rapport/consommation.py`).
  Aucun des deux fichiers n'a eu besoin d'être modifié : ils lisent la clé.
- **Imprécision avouée** : une conception faite sur un relevé de compteur se dira aussi « facture du lead ».
- **Aucune demande de contrat.**

### R101-PART
- **Cause** : avec une fenêtre météo de plusieurs années, la série rangée ne garde qu'un total par jour ;
  `cible_couverture.py::lire_socle` refuse alors de la lire et la carte dit « Part non calculée ».
- **Correction** : à la taille posée, la part est lue dans le bloc d'autoconsommation déjà servi (aucun recalcul).
  À une autre taille, la phrase dit pourquoi et quoi faire : « La simulation porte sur plusieurs années et ne garde que le
  total de chaque jour : la part couverte ne se calcule pas à cette taille. Elle est donnée pour la taille posée (étape
  Résultats). Pour la voir ici, passez la fenêtre météo à une année (Réglages simulation), puis relancez la simulation. »
- **À décider** : quand le bloc sert les chiffres de la conception du lead (`taux_source` = conception), la carte de l'étape
  Panneaux montre la part propre de la pose (relue sur les énergies du bloc), pas la part de la conception que montre
  Résultats. C'est la règle déjà en place pour les cartes horaires (une carte ne montre jamais un chiffre de la conception) ;
  les deux écrans peuvent donc encore différer dans ce cas.
- La carte « Le plus de panneaux » vise en général une autre taille que la pose : elle montrera la nouvelle phrase, pas une part.

### R100-ONDULEUR
- `services/devis_apercu.py::_ecarts` signale l'onduleur de la conception du lead quand la composition du devis en pose un
  autre : la phrase nomme les deux onduleurs, donne les deux nombres de panneaux seulement s'ils sont lus tous les deux,
  et dit de désigner l'onduleur à l'étape Électrique pour l'imposer.
- Pas d'écart quand les deux coïncident, ni sans conception du lead (testé). Le devis porte toujours l'onduleur choisi
  d'après la pose ; `resoudre_materiel` n'est pas touché.
- L'écart passe par le champ déjà admis `onduleur_produit` : contrat intact, aucun changement d'écran
  (`ApercuMaterielDevis.jsx` affiche tout écart tel quel).
- **Hors de nos fichiers, non changé** : dans `ventes`, la phrase `SUITE_REPLI_ONDULEUR` (« le devis garde l'onduleur de
  la conception du lead ») semble fausse, puisque la composition choisit d'après la pose.

### R100-TAILLE : arrêté
- Le défaut est réel (test rouge `201 != 409`) et le correctif demandé (`devis.py::_garde_taille` pose
  `confirmation_taille` quand la cible porte « conception en cours ») rend le test vert.
- **Mais 69 tests existants sur 253 passent de 201 à 409** dans les modules de génération de devis :
  `test_acal_resync_annonce` 48, `test_acal_generer_devis_portes` 16, `test_api_generer_devis` 2,
  `test_acal_garde_publication` 2, `test_acal_design_context_devis` 1. Dans un test, le premier calcul de la conception
  est mis en file et jamais rangé : tout lead à facture ou à taille souhaitée y reste « en cours ».
- **Et le contrat demande une valeur nouvelle** : `apps/calepinage/contract_samples/calepinage_publication.json`, refus 409
  `confirmation_taille`, clé `motif` = `conception_en_cours`. Interdit de le modifier ici.
- Le correctif et son test sont sur la branche `cloud/lot27-taille-a-decider` (un commit, **à ne pas plier tel quel**).
- **Deux voies** : (a) adapter les jeux d'essai (ranger une conception dans chaque `setUp`, ou ajouter `confirmer_taille`
  à une quarantaine d'appels) et ajouter la valeur au contrat ; (b) ne poser la question que pour un lead sans taille
  souhaitée. Aucun changement d'écran n'est nécessaire : `BoutonDevis.jsx` affiche déjà le message de tout 409 `confirmation_taille`.

## Contrôles sur la branche pliée

- `flake8 --isolated --max-line-length=120` sur le Python touché : propre. `eslint` sur les fichiers d'écran touchés : propre.
- Django, les 3 modules de test touchés plus `test_cal223_contrats`, `test_calx196_golden`, `test_calx189_courbe_charge`
  et `test_design_context` : 303 tests, OK.
- vitest, `production/`, `EtapePanneaux.test.jsx`, `EtapeResultats.test.jsx` : 9 fichiers, 297 tests verts.

## Limites

- Base locale sans migrations rejouées ; pas de CI (aucune PR) ; aucun rejeu à l'écran ; la simulation complète
  (PVGIS fermé ici) n'a pas tourné : les tests passent par le calcul de la courbe et par les vues, pas par une simulation réelle.
