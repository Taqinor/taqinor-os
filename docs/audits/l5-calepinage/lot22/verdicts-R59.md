# Lot 22 — verdicts sur la trace R59 (06/12/2026)

Vérificateur en lecture seule. Trace : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R59.md`. Pièces : `C:/dev/taqinor-pile-revue/tmp/preuves/R59/`.
Code servi pendant la trace : `702c2e3f5` (= main). Les corrections du lot 22 n'étaient PAS servies. Code lu par `git show 702c2e3f5:<fichier>`.
Aucune tâche jugée ici n'est `[x]` au plan : toutes portent `[BLOCKED: … preuve en direct due]`.

## Verdicts

| tâche | verdict | preuve (trace, capture, test) | reste (geste ou défaut) |
|---|---|---|---|
| ACAL1342 | **NON COCHABLE** | **Clause (a), aucun balayage sans facture ni taille :** couverte par `backend/django_core/apps/calepinage/tests/test_pret_a_envoyer.py::TailleSansFactureTest::test_sans_facture_ni_taille_aucun_balayage_reponse_identique`.<br>• Assertions : `balayage.call_count == 0` pour le lead résidentiel vide, 1 sinon, réponse identique.<br>• Le test n'a PAS été lancé.<br>• Le mock patche `devis_retenu.cible_de_la_conception` ; la tâche nomme l'ancien `cible_depuis_lead`.<br>**Clause (b), liste sans le toast :** vue (`j1342_run4.txt`, `1342_5.json`).<br>• Temps d'affichage : 4,43 / 4,37 / 2,44 s.<br>• `lent:false` et `expire:false` à chaque essai. | **« serveur redémarré » et « pile au repos » non joués.**<br>• Les séries 1 à 3 n'ont pas de fichier brut ; seule la série 4 en a un.<br>• La trace affirme une réponse réseau de 10,96 s (série 2, essai 3) : au-dessus du seuil de 10 s du Then, sur 1 essai sur 12.<br>**Geste :**<br>1. Redémarrer le Django de la pile, pile au repos.<br>2. Calepinage 5 : étape Électrique, puis Documents.<br>3. Chronométrer 3 essais : chacun sous 10 s, sans « Le contrôle prend plus de temps que prévu ». |
| ACAL1171 | **SANS RÉSERVE** | **Simulation périmée :** `j1171_388_bulle.png`.<br>• « Un seul chiffre de production — Le devis retombera sur le standard de la ville — Régler dans Résultats ».<br>• Bulle : « simulation périmée … Relancer la simulation ».<br>**Calepinage frais et complet :** `j1171_553_ligne.png`.<br>• Coche verte, « Le devis imprimera la production de cette pose ».<br>• Simulation à jour, Pièces Complet.<br>**Lecture du serveur :** `a8.json`, 553 ok et 388 a_regler « Relancer ».<br>Les deux cas sont au niveau 15. | Aucun. Lève la réserve de lot22-a, qui n'avait vu que le niveau 14. |
| ACAL906 | **SANS RÉSERVE** | **Clause unique, PA2.5 (incompatibilité déclarée en orange avec ses raisons) :** `j906_0_docs.png`.<br>• Ligne ambre « Compatibilité du matériel — Incompatible », ⚠, « Régler dans Électrique ».<br>• Raisons dans la bulle, texte relu dans `j906_559.json`.<br>**Réserve et paire batterie (au Then seulement) :** aussi portées par des tests nommés, non lancés.<br>• `CompatibiliteTest::test_reserve_a_regler_avec_les_raisons_d_alerte`.<br>• `CompatibiliteTest::test_le_pire_des_deux_verdicts_l_emporte`. | Aucun pour la tâche. Le contenu faux des raisons relève de la règle de compatibilité, que la tâche met hors périmètre (plan devis) : voir l'observation 1. |
| ACAL1506 | **SANS RÉSERVE** | **« Régler » mène au bon panneau, jamais Schéma :** `r1506_*_1arrivee.png`.<br>• Dossier électrique → Verdict électrique (« À compléter : 4 points »).<br>• Chutes → Cheminement & câbles (champs de chute DC/AC).<br>• Terre → Décisions électriques ouvert. | Le calepinage 1969 du Given est absent de la pile (404, `a0.json`) ; 559 a été joué à sa place. La substitution est acceptable, car la clause porte sur la cible, pas sur la donnée. |
| ACAL1703 | **AVEC TEST NOMMÉ** | **Matériel électrique désigné → panneau Matériel électrique :** vu (`r1703d_materiel_designe_1arrivee.png`).<br>**Obstacles dans leur pan → liste des obstacles du Toit, sans « Plan importé » :** vu (`j1971_B_liste.png`).<br>**Pertes → page des réglages :** non rejouable sans simulation ni écriture de réglage. Couverte par :<br>• `frontend/src/features/calepinage/commun/PretAEnvoyer.test.jsx`, test « les pertes : la page des réglages, jamais `?onglet=reglages` (qui retombait sur « Plan importé ») ».<br>&nbsp;&nbsp;– Lancé : VERT (`Tests 1 passed \| 26 skipped`).<br>&nbsp;&nbsp;– Fichiers identiques à `702c2e3f5`.<br>• `test_pret_a_envoyer.py::CiblesDuReglerTest::test_les_trois_cibles_menent_a_l_ecran_qui_porte_le_champ` (non lancé).<br>• `test_pret_a_envoyer.py::UnSeulChiffreTest::test_resultat_incomplet_nomme_les_pertes_a_renseigner` (non lancé). | **Maquette `Documents.dc.html` : FIDÈLE** sur le libellé « Régler dans … ». Le style du bouton n'a pas été comparé. |
| ACAL1725 | **SANS RÉSERVE** | **Groupes visibles ou repliés avec leur compte :** `j1725_5.png`, calepinage 5 en 1440 × 900.<br>• « 9 contrôles sur 15 », « 6 points à régler ».<br>• Les 6 points sont visibles ; Électrique est ouvert ; Toit et Résultats sont repliés avec leur compte.<br>**Pas de liste qui défile :** `j1725.json`.<br>• Le seul conteneur qui défile est `.cal-coque-plein` (805 px de contenu pour 728 px visibles).<br>• La liste ne défile pas. | **« 9 sur 15 » ne contredit aucune clause.** Les lignes `info` sont exclues par construction (`PretAEnvoyer.helpers.js::phraseDesBons`), et le titre dit « quinze contrôles ».<br>**Les 77 px cachés ne contredisent aucune clause.** C'est le défilement de la coque, pas de la liste. Ils ne cachent que la légende et un second « Générer le devis », déjà dans l'en-tête ; aucun groupe ni point à régler (`j1725_5_bas.png`).<br>**Maquette : PROCHE.** Les 5 écarts de la trace sont confirmés (`maq_Documents_1440.png`) :<br>• les bons contrôles un par un ;<br>• l'ordre Toit / Panneaux / Électrique / Résultats ;<br>• « 9 sur 10 » ;<br>• l'aperçu du plan ;<br>• tout tient sur un écran.<br>**DÉCISION à prendre :** l'étiquette BLOCKED demande aussi « planches jugées par un relecteur neuf puis test utilisateur de la partie 2 ». lot22-b ne l'a pas comptée comme clause, lot22-d si. |
| ACAL1971 | **SANS RÉSERVE** | **« Régler » amène le Toit avec l'obstacle en faute sélectionné :** `j1971_B_liste.png` (« Obstacles · 1 », ligne Cheminée sur fond crème) et `j1971.json` (lignes B et C `sel:"true"`).<br>**La ligne dit le geste :** `j1971.json`, « Sélectionnez l'obstacle « Cheminée / souche » et ramenez-le dans le pan Zone 1 ».<br>Pas de « Plan importé ». | Aucun pour la clause. L'obstacle n'est pas surligné sur la carte (`j1971_C_carte.png`) : défaut distinct, voir l'observation 5. |

ACAL1983 : NON-JOUEE dans la trace. Non jugée ici.

## Tri des observations (ordre de gravité)

1. **RÉEL — chiffre faux.** Fichiers : `apps/ventes/selectors_calepinage.py::compatibilite_du_materiel` et `apps/ventes/compatibilites.py::verdict_panneau_onduleur`.
   - **Ce qui est faux :** les raisons d'« Incompatible » décrivent une configuration HYPOTHÉTIQUE, pas la pose.
     - `_comptes_plausibles` choisit environ 8 panneaux, calculés à -5 °C (`_TEMPERATURES_DIMENSIONNEMENT`).
     - La pose réelle est de 23 chaînes de 1 panneau à 4,2 °C.
     - « 8 chaîne(s) → Isc cumulé 148,7 A » vaut 8 × 18,59 : ce chiffre ne se rattache pas à la pose.
     - Le contrôle électrique du calepinage, lui, donne 427,6 A, soit 23 × 18,59 (`j906_0_materiel.png`).
   - **Pourquoi :** `controle_compatibilite` (`pret_a_envoyer.py`, l.1076) ne passe ni le froid du site ni le nombre de panneaux. `froid=None` est appelé.
   - **Ce qui est FAUX dans l'observation :** « 51,9 V refusé alors que 50,8 V passe ».
     - 51,9 V est le Voc d'un module à -5 °C, et 50,8 V le même à 4,2 °C. Les deux sont sous 52,0 V.
     - Le refus vient de la fenêtre MPPT : il faut au moins 5 modules pour démarrer à 70 °C.
   - **Ce qui est RÉEL :** les températures de dimensionnement divergent entre ventes et calepinage.
   - Aucune correction dans dev-lot22 : `git log 702c2e3f5..HEAD` sur les deux fichiers est vide.
2. **RÉEL — chiffre ou message faux.** Un onduleur à fiche incomplète est déclaré « Compatible » (`a7.json`).
   - Le serveur sert, dans la même lecture :
     - `compatibilite_equipements` ok ;
     - `tension_froid` « … sous 600,0 V » ;
     - alors que la liste d'options du même serveur dit « fiche incomplète : Tension maximale absolue (V) ».
   - D'après le code, un `v_max_abs` absent donne « inconnu » (`compatibilites.py::CLES_ONDULEUR_POUR_VERDICT`).
   - 600 V est égal à `solar_design.py::DEFAULT_INVERTER_WINDOW['v_max']`.
   - Le mécanisme n'est PAS établi : la valeur réelle de la fiche est inconnue et la pile est inaccessible.
   - Hors périmètre d'ACAL1983, qui porte sur le module.
3. **RÉEL — bloquant léger.** Le double appel `?etape=electrique` vient probablement de `EtapeElectrique.jsx` l.326 : `<PretAEnvoyer key={relecture} … filtre="electrique">`, remonté à chaque `relecture`.
   - Cause probable, non confirmée.
   - Lié à la lenteur d'ACAL1342.
   - Non corrigé : dee5cda40 (`lecturePretAEnvoyer.js`) AJOUTE une troisième lecture complète.
4. **RÉEL — confort.** La ligne « Facture » à régler n'a pas de bouton.
   - `pret_a_envoyer.py::CIBLE_FACTURE = {'etape': 'toit', 'onglet': '', …}`.
   - Or le bouton exige `Boolean(cible?.onglet)` (`GroupesPretAEnvoyer.jsx` l.211 et l.311, `PretAEnvoyer.jsx::Ligne`).
   - Non corrigé dans dev-lot22.
5. **RÉEL — confort.** L'obstacle sélectionné n'est pas surligné sur la carte (`j1971_C_carte.png`).
   - Le geste « ramenez-le » n'a pas de poignée visible ; le contour du toit garde les siennes.
   - Non corrigé : les commits d'`EtapeToit.jsx` portent sur la pente et les Dimensions.
6. **RÉEL — esthétique.** Les étiquettes « Chaîne 2 / Chaîne 8 » sont dessinées par-dessus le bandeau et l'en-tête (`j906_0_materiel.png`).
   - Non corrigé : le seul commit lot 22 de `BuilderCarte.jsx` est 4e2902b6c, qui porte sur la boussole.

## Non vérifié
- Aucun test serveur n'a été lancé (interdit ici). Ils sont jugés sur leurs assertions lues.
- Séries 1 à 3 d'ACAL1342 : pas de fichier brut, dont le 10,96 s.
- Le mécanisme des 600 V servis pour un onduleur à fiche incomplète.
- Le style du bouton « Régler dans … » comparé à la maquette.

COCHABLES: ACAL1171=preuves-R59.md ACAL906=preuves-R59.md ACAL1506=preuves-R59.md ACAL1703=preuves-R59.md ACAL1725=preuves-R59.md ACAL1971=preuves-R59.md
