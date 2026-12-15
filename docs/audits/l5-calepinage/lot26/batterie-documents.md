# Lot 26 — batterie et documents (session cloud)

Branche `cloud/lot26-batterie-documents`, partie de `origin/lot25/pli-2` (7a54110870). Cinq commits, tous des tests : aucun code du produit n'a changé sur cette branche. Aucune coche, aucun golden, aucun `contract_samples`, aucune liste d'exceptions modifié ; aucune PR.

Le correctif d'ACAL2083 a été écrit puis RETIRÉ de cette branche après la relecture (reprise bloquante). Il est gardé à part, pour décision, sur `cloud/lot26-acal2083-a-decider` (un commit, cb3a5e4b04). Ne pas le fusionner tel quel.

## Résultat par tâche

| Tâche | État trouvé | Ce qui est livré | Relecture |
|---|---|---|---|
| ACAL1645 | déjà faite | test ajouté (b014967893) | tient |
| ACAL1667 | déjà faite | test ajouté (203e1a6acc) | tient |
| ACAL1668 | déjà faite | test ajouté (74df99a505) | tient |
| ACAL1508 | déjà faite côté code | test du PDF renforcé (c3ceb802c8) | réserve : cadre à 1440 × 900 non prouvé |
| ACAL2066 | déjà faite et déjà testée | rien (mutant rejoué) | tient |
| ACAL2058 | déjà faite | test sans base ajouté (afcd6088f2) | tient |
| ACAL2083 | PAS faite | mesure faite ; correctif écarté, à décider | reprise bloquante |

## Détail

### ACAL1645 — charge à venir « Climatisation »
- Déjà en place : `apps/web/src/scripts/roofPro11/chargesAvenir.ts` (`TypeCharge` porte `'clim'`, `LIBELLE_TYPE.clim`, `CHAMPS_PAR_TYPE.clim` = BTU, EER, heures ; `chargeDepuisSaisie` pose `puissance_kw = btu / eer / 1000` ; `releireCharges` garde `'clim'`).
- Le test existant ne prouvait rien : il cherchait « Climatisation » dans tout le bloc, or le menu porte ce mot. Deux mutants d'une ligne laissaient les 5 tests verts.
- Test ajouté : `chargesAvenir.test.ts::« ACAL1645 — 12 000 BTU, EER 10, 6 h/j : la LIGNE relue au rechargement dit « Climatisation » et ses paramètres »`. Mutants vus rouges : libellé de `clim` changé ; `c.type === 'clim'` cassé dans le résumé ; `'clim'` retiré de la relecture.
- Écart avec le texte de la tâche : elle parle d'un corps posté `charges.climatisation`. Le document de l'atelier porte en réalité `consumption.charges[{type:'clim', …}]`, lu par `services/courbe_charge.py::_bloc_de_charge` (exécuté sans base : 1,2 kW × 6 h = 7,2 kWh par jour, de mai à octobre). `charges.climatisation` est un autre chemin (`consommation.py::_depuis_appareils`) que l'atelier n'emprunte pas. Le schéma `roof_layout_v2.schema.json` accepte déjà cette charge (tableau ouvert) : aucun contrat à changer.
- Vert : 6 tests du fichier ; `src/scripts/roofPro11/` entier 61 fichiers, 2 047 tests ; `tsc --noEmit` sans erreur.

### ACAL1667 — groupe qui démarre sous le seuil de veille
- Déjà en place : `services/hors_reseau_declaration.py::_avertir_demarrage` avertit sans refuser ; servi par `services/electrique.py::_avertissements_hors_reseau` ; lu à l'écran par `PanneauBatterie.helpers.js::avertissementsDeclaration`.
- Test ajouté : `test_calx272_protection_hors_reseau.py::DemarrageSousLaVeilleTest::test_l_avertissement_nomme_les_deux_seuils_en_cause` (le texte entier, chaque seuil à sa place). Mutant vu rouge : les deux valeurs inversées. Module : 22 tests verts.

### ACAL1668 — batterie du stock sans devis lié
- Déjà en place : `atelier/PanneauBatterie.jsx::DeclarationBatterie` propose les batteries servies par `GET calepinages/<pk>/entree-electrique/` (`candidats.batteries`) et poste `batterie.produit` ; le serveur vérifie que le produit est de la société (`validation_batterie.py`) et le relit sans devis (`chaines.py`).
- Clause non testée jusque-là : « avec un devis lié, la ligne du devis reste proposée par défaut ». Test ajouté : `PanneauBatterie.test.jsx::« ACAL1668 — avec un devis lié, la ligne batterie du devis est proposée par défaut et rien n'est posté »`. Mutant vu rouge : libellé par défaut forcé à « aucune batterie choisie ». Fichier : 64 tests verts.

### ACAL1508 — téléchargements de l'écran Schéma
- Déjà en place : `EtapeSchema.jsx::Telechargements` appelle `sldPdf` et `sldDxf` (`api/calepinage/simulation.js`), servis par `views/schema.py` (`schema-unifilaire.pdf`, `.dxf`). Le test existant tient : mutant `sldPdf` → plan de câblage, 3 rouges.
- Test renforcé : `test_calx235_sld_dxf.py::SchemaPdfTest::test_le_pdf_porte_l_onduleur_les_coffrets_et_la_terre` affirme maintenant les deux coffrets, leurs protections et la terre dans le PDF. Mutant vu rouge : coffret côté panneaux sans protections.
- RESTE OUVERT : « cadre pointillé non coupé à 1440 × 900 ». Par le calcul, le plan type mesure 872 × 652 px et l'échelle de départ ne descend pas sous 0,75 (`SchemaUnifilairePanel.helpers.js::echelleDeDepart`) : le bas n'est pas coupé seulement si le cadre fait au moins 489 px de haut. Cette hauteur n'a pas été mesurée ici (pas d'écran) : à rejouer sur la pile, capture à l'appui. Les fichiers PDF et DXF réels n'ont pas été ouverts non plus.

### ACAL2066 — présentation compacte, kWh de l'option retenue
- Déjà faite et déjà testée : `apps/ventes/selectors_calepinage.py::production_imprimee_du_devis(devis, option)`, appelée avec l'option par `presentation_compacte.py::_production_du_devis_lie` ; test `test_calx315_presentation_compacte.py::MiseEnPagePage2Test::test_options_divergentes_kwh_de_l_option_retenue`. Mutant rejoué (option ignorée) : 5 rouges. Aucun commit.

### ACAL2058 — titre « Production la première année »
- Déjà en place : `services/documents/libelles_document.py`, entrée `prod_simulee`, en français et en anglais. Décisions lues : D-ACAL-219 (aligner sur l'écran) et D-ACAL-269 (libellés proposés) ; seul un titre change, aucun chiffre. Aucun golden ni `contract_samples` ne porte l'ancien titre.
- Le test existant demande une base. Test sans base ajouté : `test_acal_ecart_devis.py::EcartDevisSansRenduTest::test_acal2058_la_ligne_de_la_pose_porte_le_titre_de_l_ecran_fr_et_en`. Mutants vus rouges : ancien titre anglais, ancien titre français, unité retirée. Il recoupe en partie le test à base (lignes 190-198) : gardé parce que lui seul tourne sans base.

### ACAL2083 — une seule part de consommation couverte (53 % ou 55 %)
**La mesure demandée (exécutée, chaîne réelle sans base, conception remplacée par un double) :**

```
simule v3 : hash dd9e99f4b559 taux_source conception couverture 0.53
GET resultat avec conception v5 : hash dd9e99f4b559 perimee False
conso de la conception v3, conception v5 : perimee False couverture servie 0.53 | chiffrage du lead (conception v5) 0.55
```

Le défaut est confirmé : quand la conception du lead est recalculée (v3 → v5), l'empreinte de la simulation ne bouge pas, la simulation reste « à jour » et l'écran sert 53 % pendant que le chiffrage lit 55 %.

**Le correctif essayé** (compter la conception dans `services/simulation.py::empreinte_simulation`) supprime bien le 53 % servi, mais la relecture le refuse, pour quatre raisons :
1. Boucle. Le moteur de conception lit la production simulée de la pose (`ventes/conception/moteur.py::_base_de_la_pose`), puis range une nouvelle version de conception — qui périme aussitôt la simulation qu'il vient de lire. Au calcul suivant la simulation est relancée, et ainsi de suite.
2. Chiffre visible du client. Tant que la simulation est périmée, un devis brouillon du lead retombe sur la production de la ville (`horaire/productible_pose.py::base_depuis_servi`) ; l'envoi ne vérifie pas que la simulation est à jour. Un brouillon envoyé à ce moment figerait ce chiffre. Établi par lecture du code, pas exécuté.
3. Au déploiement, la simulation de chaque calepinage de lead à conception complète (et de ses variantes) deviendrait périmée d'un coup.
4. Aucune décision ne fixe ce coût : la tâche est marquée DÉCISION et `decisions.yml` ne la cite pas. Deux tests R95 de `test_conso_couv_auto.py` figent le comportement inverse et ne restent verts que parce que leur double ne simule qu'une des deux lectures.

**À décider par l'orchestrateur ou le fondateur :** quelle est la source unique — (a) l'écran relit toujours la part de la conception du jour, sans périmer la simulation (piste la moins coûteuse : `etapes/autoconsommation.py::relire_les_taux_a_la_conception` existe déjà pour cela, il faut l'étendre au cas « consommation simulée venue d'une ancienne conception ») ; ou (b) la conception entre dans l'empreinte, avec de quoi casser la boucle et bloquer l'envoi d'un brouillon à simulation périmée. Le commit écarté et son test sont sur `cloud/lot26-acal2083-a-decider`.

## Ce qui a tourné, ce qui n'a pas tourné
- Vert sur la branche réunie : écran 2 fichiers, 88 tests ; moteur `chargesAvenir.test.ts` 6 tests ; serveur sans base — `test_calx272_protection_hors_reseau` 22, `EcartDevisSansRenduTest` 4, `SchemaPdfTest` 4, `MiseEnPagePage2Test` 12, `test_conso_couv_auto` 31. `check_api_shapes.py` et `check_tests_source_regex.py` verts. eslint propre sur le fichier d'écran changé.
- Relecteur neuf : cinq mutants rejoués par lui, tous rouges (ACAL2083, 2058, 1667, 1668, 1645).
- JAMAIS exécuté ici (pas de base de données) : toutes les classes de test à base, dont `EcartDevisTest` et `EndpointPresentationEnBaseTest`.
- JAMAIS joué : aucun écran réel, aucune capture, aucun PDF ou DXF généré puis ouvert, aucune preuve en direct PA2.3 / PA2.4.
