# Lot 22 — verdicts sur la trace R70 (vérificateur opus, 06/12/2026)

Trace : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R70.md` (code servi : main 702c2e3f5).
Pièces : `C:/dev/taqinor-pile-revue/tmp/preuves/R70/`. Méthode : `docs/audits/l5-calepinage/lot22/brief-verificateur.md`.
Lecture seule : aucun fichier produit touché, aucun test lancé (aucun test n'est donc « vu vert »).

## Tableau

| tâche | verdict | preuve (trace, capture, test) | reste (geste ou défaut) |
|---|---|---|---|
| ACAL831 | non cochable avant amendement | a831.out (complet1 200, enregistre True) ; 831_p6.png ouverte (débit du 2e POST, horodatage du dimensionnement) ; a831b.out (archivé ⇒ 409) ; cmp.txt (rapport inchangé après archivage) ; tests `apps/calepinage/tests/test_agr125_parite_devis.py::PariteVolumesDevisCalepinageTest::test_acal831_*` (lus, non lancés) | le Then dit « archivé ⇒ enregistre false, le calcul reste servi » ; le code sert un 409 nommé (ACAL119). Amender le Then (ci-dessous) puis jouer le cas « verrou par devis figé » |
| ACAL807 | non cochable (report du verdict lot22-a, R70 ne lève pas la réserve) | u01 ouverte (5 champs + 12 pastilles, Juil/Août cochés) ; u03 ouverte (« aucun réservoir déclaré ») ; u04 ouverte (« Bilan du réservoir non calculé : production non calculée ») | carte « Réservoir jour par jour » calculée et 3 alertes sous leurs champs jamais vues : geste G1 + G2 |
| ACAL815 | non cochable | u06 ouverte (« à remplir : Heures par jour où l’on tire l’eau ») ; u05 ouverte (carte direct seule) ; tests front `PompagePanel.test.jsx` « …6,0 m³/h contre 2,4 m³/h » et back `test_agr125_parite_devis.py::…::test_acal815_comparaison_pompage_direct_contre_reservoir` (lus) | « deux cartes aux débits différents » jamais vues en direct, alors que c'est rejouable : geste G1 + G3 |
| ACAL820 | non cochable | u07 ouverte (« Appoint : … réseau … » + « À vérifier : aucun variateur retenu ») ; ligne absente sans appoint (trace) ; tests `test_agr125_parite_devis.py::…::test_acal820_appoint_sur_le_bus_dc_du_variateur_retenu` et 2 tests front (lus) | aucune des deux clauses (bus publié ⇒ ligne rouge ; bus non publié ⇒ fiche nommée) vue : geste G1 + G4 |
| ACAL821 | non cochable | u09 ouverte (« À vérifier : aucun variateur retenu ») ; u10 ouverte ; corps de requête correct (trace) ; tests littéraux `core/tests/test_agr116_conception.py::PompesParVariateur::test_quatre_pompes_conformes_dans_les_deux_modes` / `::test_six_pompes_ensemble_depassent` (5,5 kW, lus) ; câblage `test_agr125_parite_devis.py::…::test_acal821_plusieurs_pompes_sur_le_variateur_retenu` (7,5 kW) | verdict conforme / dépasse jamais servi en direct : geste G5 |
| ACAL1268 | avec test nommé | v01 ouverte (carte pompage, pas d'économies) ; v02 ouverte (vue expert sans économies ni kWh réseau) ; clause 3 : `apps/calepinage/tests/test_acal_cible_lead.py::CibleDeLaConceptionTest::test_acal1268_lead_de_pompage_cible_le_champ_du_devis_agricole` (assertion lue : panneaux, source 'devis', refus None, panel_watt du devis ; non lancé) | réserve : joué sur un lead ÉQUIVALENT (copie), pas sur le lead nommé dans la tâche ; l'absence de calepinage sur ce lead est affirmée par la trace sans sortie gardée |

## ACAL831 — détail par clause
1. `enregistre: true` après un calcul complet : vu (a831.out).
2. `pompage_dernier` stocké et relu : vu par son seul lecteur, le rapport d'étude (`services/rapport/pompage.py::html_de_section` lit `resultat_stocke['pompage_dernier']`). 831_p6.png est ouverte et porte le débit du 2e POST, ce qui montre le remplacement.
3. Rien d'écrit sur un calepinage verrouillé :
   - archivé : 409 (a831b.out), rapport inchangé (cmp.txt). Le corps du 409 n'est pas gardé dans les pièces.
   - devis lié figé : NON joué.
4. « Lecteur seul » : la tâche demande un cas TESTÉ, pas joué. `test_agr125_parite_devis.py::…::test_acal831_lecteur_seul_calcule_sans_enregistrer` existe, assertion lue (enregistre False, motif 'droit calepinage_gerer manquant', rien de stocké). Non lancé. Pas besoin de le jouer en direct.
- Écart au texte : `views/calepinages.py::CalepinageViewSet.get_object` (ACTIONS_ADMISES_SUR_ARCHIVE = restaurer_corbeille, dupliquer) refuse tout POST sur un archivé avant que `views/pompage.py::_enregistrer_dernier` ne s'exécute. Le Then « archivé ⇒ enregistre false + motif, calcul servi » ne peut pas être servi sans déroger à ACAL119 / D-ACAL-25. C'est un AMENDEMENT, pas un défaut.
- Amendement proposé (Then) : « archivé ⇒ 409 nommé d'ACAL119, rien d'écrit ; verrouillé par un devis lié figé ⇒ `enregistre: false` + motif en phrase lisible, calcul servi, rien d'écrit ».
- Second point de l'amendement : corriger le libellé `apps/calepinage/tests/test_acal_garde_routes_verrou.py` l.176 (« jamais 409 »), faux pour un archivé.
- Geste à jouer après amendement (sans écriture catalogue) : POST pompage complet sur un calepinage lié à un devis accepté. Lire `enregistre false`, un `motif_non_enregistre` en phrase (pas épelé), `volumes` présents, rapport inchangé.

## Gestes à rejouer (quand les écritures catalogue seront permises, D-ACAL-182 « noter, remettre, redire »)
- **G1, prérequis commun.** Aucune pompe à courbe n'est chiffrée sur la pile : les pompes à courbe 1113–1123 n'ont pas de prix, et les pompes chiffrées 1080–1087 et 1264 n'ont pas de courbe. Le dimensionnement n'en retient donc aucune.
  - Noter puis poser un `prix_vente` sur la pompe 1113 (courbe, 7,5 kW, 380 V).
  - Recalculer (débit 15, HMT 70) et lire qu'une pompe et le variateur 1103 (7,5 kW, chiffré) sont retenus.
  - À la fin, remettre le prix d'origine.
- **G2, ACAL807.**
  - Réservoir : déclarer 30 m³ plus les besoins, niveaux été 40 / hiver 30, mois bas Juil et Août. Lire les 3 lignes et les 12 barres de « Réservoir jour par jour ».
  - Alertes : calage 41 m, tubage 80 mm, forage 2 m³/h. Lire les 3 alertes (`diametre_tubage`, `immersion_minimale`, `plafond_forage`), chacune sous son champ.
- **G3, ACAL815.** Saisir 2 h de demande par jour et lire deux cartes aux débits différents (direct > avec réservoir). Puis vider les heures et lire « à remplir : … » sur la carte direct.
- **G4, ACAL820.** Après G1, avec 1103 retenu et l'appoint sur « Réseau » :
  - (a) laisser `var_bus_dc_redresse_v` vide sur 1103 et lire « À vérifier : tension redressée du bus non publiée sur la fiche du variateur » ;
  - (b) noter puis poser `var_bus_dc_redresse_v = 400` sur 1103, mettre 11 modules en série (module désigné sur le calepinage) et lire la ligne rouge « le champ ne passe pas au-dessus du bus » ;
  - remettre la valeur vide.
- **G5, ACAL821.** Le cas littéral (variateur 5,5 kW, 4 × 1,1 kW conforme dans les deux modes, 6 × 1,1 kW ensemble dépasse) demande que le variateur 1102 (5,5 kW, chiffré) soit retenu. Il faut pour cela une pompe à courbe ≤ 5,5 kW en 380 V et chiffrée, et il n'en existe aucune sur la pile.
  - Geste : poser une courbe et un prix sur une pompe ≤ 5,5 kW, puis les remettre.
  - Repli non littéral, après G1 sur 1103 (7,5 kW) : 4 × 1,1 conforme dans les deux modes, 7 ensemble ⇒ dépasse.
  - L'« écart de test » relevé par la trace n'est que partiel : les tests littéraux à 5,5 kW existent dans `core/tests/test_agr116_conception.py::PompesParVariateur`.

## Tri des défauts signalés (aucun n'est corrigé dans origin/main..HEAD ; `PompagePanel.jsx` est identique entre 702c2e3f5 et HEAD)
| défaut | tri | cause | gravité |
|---|---|---|---|
| Le PDF d'étude dit « pas de prix renseigné » et liste les noms de produits | RÉEL | `apps/calepinage/views/pompage.py::pompage` (avertissement ACAL1267 sur `choix['sans_prix']`) laissé passer par `services/rapport/pompage.py::_avertissement_lisible`. Toujours là à HEAD, et 46f43e174 en ajoute même la traduction | message : une note interne du catalogue arrive dans une pièce remise au client |
| « Débit au point de fonctionnement : non calculée » | RÉEL | `services/rapport/synthese.py::NON_CALCULEE` est au féminin fixe pour un libellé masculin (`libelles_document.py` 'syn_debit'). C'est en page Synthèse, pas Pompage | esthétique (accord) |
| « source : tmy » et « 4.18 °C » | RÉEL | `frontend/src/features/calepinage/pompage/PompagePanel.jsx::VerdictChaines` (source brute) et `::valeur` (pas de format fr) | confort / esthétique |
| Bouton « Calculer » de 36 px | RÉEL | `PompagePanel.jsx::PompagePanel`, bouton `cal-pompage-calculer` sans `min-h-[44px]` (h 36 relevé dans ui1.json) | confort |
| Cartes direct / réservoir empilées | RÉEL contre le Then d'ACAL815 (pas contre le « fini quand ») | `PompagePanel.jsx::ComparaisonReservoir` : `@lg:grid-cols-2` sur un conteneur d'environ 290 px | confort. À trancher : DÉCISION entre corriger le texte et corriger la mise en page |
| « Deux motifs contradictoires » | NON REPRODUIT comme contradiction : ce sont deux états différents | voisin RÉEL : sans heures de demande, la carte « Avec le réservoir » affiche le motif commun « fenêtre de demande non saisie », alors que cette option n'en dépend pas (le test back attend avec_reservoir non nul). Cause `ComparaisonReservoir` (un seul `comparaison.motif` pour les deux cartes) | message (mineur) |
| Deux 403 en console | NON REPRODUIT | ressource non identifiée dans les pièces | — |
| « Enregistré à … » sans geste d'enregistrement | NON REPRODUIT comme sauvegarde automatique | cause probable : `atelier/BarreEnregistrement.jsx::texteEnregistre` lit `derniereVersionLe` (version créée par `dupliquer/`). Non prouvé | confort |
| (ajout) En-tête du lead de pompage « 1 onduleur … kW » alors que la carte dit « sans onduleur ni batterie » | RÉEL à confirmer (vu sur v01, v02, v03) | `frontend/src/features/calepinage/atelier/coque/projet.js` l.37, qui construit le sous-titre | message |

## Non vérifié
- Aucun test lancé : tous les tests cités sont trouvés et leur assertion est lue, mais aucun n'est vu vert.
- Captures non ouvertes : u08, u11 (les autres sont ouvertes, ou leur JSON a été relu).
- Le corps du 409 d'archivage n'est pas gardé dans les pièces.
- La ressource des 403 n'est pas identifiée.
- Le cas « verrou par devis figé » d'ACAL831 n'est pas joué.
- L'absence de calepinage sur le lead nommé par ACAL1268 n'est pas appuyée par une sortie gardée.

COCHABLES: ACAL1268=preuves-R70.md
