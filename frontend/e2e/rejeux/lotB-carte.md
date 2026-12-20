# Lot B — pose des panneaux et électrique (acceptation ACAL1554), rejeu 50

Scripts de rejeu en direct, à lancer depuis `frontend/` (voir `README.md` du dossier) :
`BASE_FRONT=… COMPTE=… MOT_DE_PASSE=… SORTIE=../rejeux-sortie node e2e/rejeux/<script>.mjs`.
Compte : celui que la ligne ACAL1554 du plan nomme (`rev_pose`). Taille : bureau 1440 × 900 pour les cinq scripts
(le seul passage à 320 px est celui d'ACAL1525, et le script revient à 1440 × 900 ensuite).
Les dossiers viennent de la fabrique (`dossierFabrique('clé', { variable, defaut })` : la variable d'environnement d'abord, puis le JSON de la fabrique, puis le défaut du plan, sinon la ligne est NON_PROUVE avec la forme attendue). Aucun identifiant n'est écrit dans les scripts, sauf les défauts du plan que le constat ne dit pas faux.
Rien n'a été lancé contre une pile : les repères viennent du code lu, pas d'un passage en direct.

## Les cinq scripts (ordre de lancement recommandé)

| # | Script | Clés de la fabrique (variable) | Preuves |
|---|---|---|---|
| 1 | `lotB-panneaux-guide-bureau.mjs` | `lead_commercial_pose` (`CALEPINAGE_COMMERCIAL`, défaut 1933), `lead_residentiel` (`CALEPINAGE_RESIDENTIEL`, défaut 1969), `schema_complet` (`CALEPINAGE_SCHEMA`), `toit_plein_20` (`CALEPINAGE_PLEIN_TOIT`), `toit_etroit_1_sur_6` (`CALEPINAGE_TOIT_ETROIT`), `toit_4_pans` (`CALEPINAGE_TOIT_4PANS`) | ACAL1500, 1502, 1507, 1510, 1514, 1517 |
| 2 | `lotB-electrique-lecture-bureau.mjs` | `elec_1969` (`CALEPINAGE_ELEC`, défaut 1969), `fort_courant_13a5` (`CALEPINAGE_FORT_COURANT`), `non_raccordes` (`CALEPINAGE_NON_RACCORDES`), `plan_importe_a_completer` (`CALEPINAGE_PLAN_A_COMPLETER`), `sans_module_electrique` (`CALEPINAGE_SANS_MODULE`) | ACAL1506, 1536 à 1540, 1544 à 1546 |
| 3 | `lotB-expert-toit-documents-bureau.mjs` | `tableau_site_2_ensembles` (`CALEPINAGE_INDUSTRIEL`), `sans_devis_rail_300` (`CALEPINAGE_SANS_DEVIS`) ; défauts du plan gardés : terrain 1960, toit plat 1970 | ACAL1511, 1513, 1531, 1534 |
| 4 | `lotB-electrique-dossiers-bureau.mjs` | `phase_saisie_1`, `temperatures_proposees`, `gabarit_verifie_19_10_2025`, `plan_importe_a_completer`, `ville_casablanca`, `ville_fes`, `arret_rapide_a_regler`, `arret_rapide_oui`, `modules_ombres_6`, `pan_14_modules` ; `PLAN_VALIDE_CSV` facultatif | ACAL1509, 1512, 1535, 1541, 1542, 1547 à 1551, 1553 |
| 5 | `lotB-expert-pose-bureau.mjs` | `pose_5_panneaux`, `pose_centree`, `pan_existant`, `toit_10x7`, `seuil_98_cheminee`, `cheminee_toit_plat`, `toit_4_pans`, `pose_partielle_6`, `toit_plat_a_remplir` | ACAL1520 à 1528, 1530, 1533, 1552 |

`lotB-outils.mjs` n'est pas un script : ce sont les petits outils locaux des cinq (`interroger`, `attendreTexte`, `suivreReponse`, `dossierAbsent`, etc.). Le socle `_commun.mjs` n'est pas modifié.

Ordre : 1, 2, 3, 4, 5. Les gestes qui écrivent passent TOUS par `ecriture()` : sous `SANS_ECRITURE=1` ils ne sont pas joués et la ligne est NON_PROUVE (aucune variable `ENREGISTRER_POSE` n'existe plus). Aucun `page.request.post|put|patch` : chaque écriture est un vrai clic, attendu par `cliquerEtAttendre` sur la réponse du serveur. Les attentes sont toutes des attentes d'état (`waitFor`, `waitForFunction`, `waitForResponse`) : plus aucun `waitForTimeout`.

## Gestes qui écrivent (dossier à jeter ou à remettre)

- Script 1 : « Couvrir la facture » (ACAL1514, dernier du script).
- Script 2 : « Raccorder automatiquement » (ACAL1536) sur `sans_module_electrique`.
- Script 4 : « arrêt rapide = Oui » sur `arret_rapide_a_regler` puis valeur d'origine remise (ACAL1550, dans un `finally`) ; « Les équiper » (ACAL1509, ENREGISTRE vraiment : dossier à usage unique) ; parcours « Aller-retour » / « Module n° 14 » du pan 1 de `pan_14_modules` (ACAL1547, non remis).
- Script 5 : « Enregistrer le calepinage » deux fois, en dernier : `toit_plat_a_remplir` reçoit 42 panneaux (ACAL1552), `pose_5_panneaux` reçoit les châssis 2 × 10 (ACAL1523 : après cela le dossier n'a plus ses 5 panneaux, repartir d'une copie neuve).
- Aucun réglage de société n'est modifié par ces scripts.

## Les 45 tâches

Statuts : « automatisée » (le script lit un texte ou une réponse et conclut PASS / FAIL), « capture à juger » (le script lit ce qu'il peut, une part reste à juger sur la capture), « écartée » (deux passages d'écran identiques déjà enregistrés), « non automatisable ». Une clause qu'un navigateur ne peut pas prouver est renvoyée à un test (`test : <fichier>::<nom>`) ; sans test trouvé : `test : AUCUN TROUVÉ`.

| Tâche | Script | Clause rejouée (après correction) | Clé de la fabrique | Statut |
|---|---|---|---|---|
| ACAL1500 | 1 | PAS un défaut : un lead commercial reçoit la taille de SA conception ; on interroge `cible-factures/` jusqu'à `calcul_en_cours` faux, PASS si `cible_factures.panneaux` > 0 et `refus` vide | `lead_commercial_pose`, `lead_residentiel` | automatisée (script corrigé : n'attendait plus un refus) ; test : backend/django_core/apps/calepinage/tests/test_design_context.py::test_acal1500_lead_commercial_cible_de_sa_conception_calculee |
| ACAL1502 | 1 | toit étroit : « 1 panneau · 0,71 kWc », « 6 cible », « 5 de moins que la cible » | `toit_etroit_1_sur_6` | automatisée ; test : frontend/src/features/calepinage/atelier/coque/etapes/EtapePanneaux.test.jsx (assertion « Couvrir la facture Recommandé 1 panneau · 0,71 kWc · 6 cible », ligne 532, nom du `it` non relevé) |
| ACAL1506 | 2 | « Régler » du « Prêt à envoyer ? » ouvre l'onglet voulu ; candidats `elec_1969` puis `plan_importe_a_completer` | `elec_1969`, `plan_importe_a_completer` | automatisée |
| ACAL1507 | 1 | `schema-unifilaire.pdf/` : `%PDF`, page A3 ; un 409 = dossier incomplet = NON_PROUVE | `schema_complet` | automatisée |
| ACAL1508 | — | — | — | écartée (rejouée deux fois : 2026-12-18-7aea1c53c) |
| ACAL1509 | 4 | « Les équiper » (enregistre) : `bloquants` d'`evaluer-electrique` comparés avant / après | `modules_ombres_6` | automatisée (usage unique) |
| ACAL1510 | 1 | toit à 4 pans | `toit_4_pans` | automatisée |
| ACAL1511 | 3 | champ au sol 30 × 22 m : « 93,72 kWc », « 56,3 % », cinq chiffres sans recouvrement ; attente de la valeur (plus de 1,2 s aveugle) | 1960 (défaut du plan) | automatisée |
| ACAL1512 | 4 | `raccordement/` : source « saisie — phases (Saisies électriques) » | `phase_saisie_1` | automatisée |
| ACAL1513 | 3 | tableau Site : « 124,96 kWc » et « 139,36 kWc » dans `table[data-site-stats]`, sans défilement horizontal | `tableau_site_2_ensembles` | automatisée |
| ACAL1514 | 1 | plein toit : « 20 panneaux · 14,20 kWc » (ouverture, rechargement), clic « Couvrir la facture » attendu sur sa réponse | `toit_plein_20` | automatisée |
| ACAL1517 | 1 | PAS un défaut : onglet Fiches, « Recommandé » et « N panneaux » pour un lead commercial | `lead_commercial_pose` | automatisée ; test : frontend/src/features/calepinage/atelier/coque/etapes/EtapePanneaux.test.jsx (même fichier que ACAL1502) |
| ACAL1519 | — | — | — | écartée (rejouée deux fois : 2026-12-18-7e84c1b46) |
| ACAL1520 | 5 | bandeau et pastille : « 3,55 kWc » pour 5 panneaux ; la fenêtre ne s'ouvre qu'avec un toit TRACÉ | `pose_5_panneaux` | automatisée (donnée absente corrigée) |
| ACAL1521 | 5 | « Droite » puis Ctrl+Z (attente de l'état de la liste) ; « Centre » à la réouverture | `pose_centree` | automatisée (donnée absente corrigée) |
| ACAL1522 | 5 | groupe « Structure et pose » visible sans activer « Déplacer les panneaux » | `pose_5_panneaux` | automatisée (donnée absente corrigée) |
| ACAL1523 | 5 | châssis 2 / 10 / 0,03 : note non enregistrée, puis enregistrée par le VRAI bouton (`button.cal-bouton-enregistrer`, POST `layout/`), rechargée, compte non multiple de 20 | `pose_5_panneaux` | automatisée (donnée absente corrigée ; le conteneur `cal-enregistrer-calepinage` est un DIV, le script cliquait dessus) |
| ACAL1524 | 5 | « Déplacer les panneaux » grisé, contraste >= 3:1, motif écrit (déjà prouvé deux fois ; seule l'attente est corrigée) | `pan_existant` | automatisée |
| ACAL1525 | 5 | « Comparer les poses » dans 320 px : colonnes sans défilement ; puces séparées et « — » sans cible à juger | `toit_10x7` | capture à juger |
| ACAL1526 | 5 | note « 3 posés / 6 cible — 4 emplacements écartés par le seuil d'accès solaire » | `seuil_98_cheminee` | automatisée |
| ACAL1527 | 5 | « Appliquer ces réglages à… » : la boîte nomme chaque autre pan « Zone N » (lus sur ses cases, plus « Zone 2 » ET « Zone 3 » exigés d'office) ; effet lu sur les lignes `#rp9-areas-list [data-area-row]` avant / après / après Ctrl+Z | `toit_4_pans` | capture à juger (script faux corrigé) |
| ACAL1528 | 5 | Ctrl+clic sur 2 panneaux, Ctrl+C / Ctrl+V : « Collé — 2 panneaux », 6 => 8 (attente de la note, plus de 800 ms) ; collage dans un autre pan à la main | `pose_partielle_6` | capture à juger |
| ACAL1529 | — | glissé à la souris près de la rive (silhouette ambre, note) | — | non automatisable : geste de glissé à faire à la main ; test : AUCUN TROUVÉ |
| ACAL1530 | 5 | seuil 98 % : « Déplacer les panneaux » présent, ou phrase du motif | `seuil_98_cheminee` | automatisée |
| ACAL1531 | 3 | rail à 300 mm : alerte « hors de la zone de serrage… » ou « non saisie sur sa fiche » (attente d'état) | `sans_devis_rail_300` | automatisée |
| ACAL1533 | 5 | clic « Portrait : N panneaux » : N posés, ligne `aria-pressed` (attente d'état) | `cheminee_toit_plat` | automatisée |
| ACAL1534 | 3 | carte `cal-doc-sorties-carte-plan_lestage_pdf` : « Aperçu », « Télécharger » (vrais repères) ; pièce indisponible = NON_PROUVE ; mention de source à juger | 1970 (défaut du plan) | capture à juger (script faux corrigé) ; test : frontend/src/features/calepinage/documents/PanneauDocuments.test.jsx (ligne 883, « ACAL1534 — la pièce plan_lestage_pdf porte Aperçu et Télécharger… ») |
| ACAL1535 | 4 | plan importé : CSV valide construit à l'exécution sur les modules lus à l'écran (sinon `PLAN_VALIDE_CSV`) : « À compléter » / « Bloquant : N », jamais « Prêt » | `plan_importe_a_completer` | automatisée |
| ACAL1536 | 2 | « Raccorder automatiquement » : phrase réelle « Choisissez d’abord le module de ce toit » | `sans_module_electrique` | automatisée (script faux corrigé) ; test : frontend/src/features/calepinage/plan/AffectationChaines.test.jsx (« BarreRaccordement (ACAL1536) ») |
| ACAL1537 | 2 | onglet Affectation : bulle de compatibilité | `elec_1969` | automatisée |
| ACAL1538 | 2 | onglet Verdict : ratio jugé par le moteur de devis (D-ACAL-91, à confirmer par le fondateur) | `fort_courant_13a5` | automatisée sous réserve de D-ACAL-91 ; test : AUCUN TROUVÉ |
| ACAL1539 | 2 | rail `cal-etape-electrique` « N à régler » = pastille `cal-electrique-synthese` | `non_raccordes`, `plan_importe_a_completer`, `elec_1969` | automatisée (script faux corrigé) |
| ACAL1540 | 2 | la phrase sans norme n'existe que si la société n'a AUCUNE norme (réglage de société, non fabricable) : 0 occurrence = NON_PROUVE, 1 = PASS, plus = FAIL | `elec_1969` | clause de réglage de société ; test : frontend/src/features/calepinage/electrique/CheminementCables.test.jsx::« ACAL1540 — sans norme, la même phrase servie pour chaque tronçon ne s’affiche qu’une fois » |
| ACAL1541 | 4 | « Choisir un fichier » : hauteur >= 44 px, aucun texte anglais | `plan_importe_a_completer` | automatisée |
| ACAL1542 | 4 | `plan-fautif.csv` (écrit à l'exécution dans le dossier temporaire, avec les vrais identifiants de modules) : « Ligne 6 », « corrigez le fichier » | `plan_importe_a_completer` | automatisée |
| ACAL1544 | 2 | « Tension par temps froid » : 4,18 °C, 18,59 A | `elec_1969` | automatisée |
| ACAL1545 | 2 | jugé sur le JSON de `controle-chaine/` (« voc_froid » 1 142,3 V pour 1 100 V, mention du 70 °C par défaut) : les anciennes regex de texte n'existaient pas | `elec_1969` | automatisée (script faux corrigé) |
| ACAL1546 | 2 | Contrôle rapide 22 modules à −5 °C : un seul bloc rouge | `elec_1969` | automatisée |
| ACAL1547 | 4 | pan 1 « Aller-retour » + « Module n° 14 », enregistré (`acal641-enregistrer`, POST `entree-electrique/`), relu après rechargement | `pan_14_modules` | automatisée |
| ACAL1548 | 4 | « Vérifié le 19/10/2025 » : le gabarit est un réglage de société, NON FABRICABLE ; 0 occurrence = NON_PROUVE | `gabarit_verifie_19_10_2025` | non fabricable ; test : frontend/src/features/calepinage/DossiersReglementaires.test.jsx::« ACAL1548 — la date « Vérifié le » se lit même sans fichier déposé, à côté du bandeau périmé » |
| ACAL1549 | 4 | « Proposée — à confirmer : 4,18 °C / 72,59 °C (TMY + NOCT de la fiche) » (NOCT 45) ; bouton « Utiliser ces températures » non cliqué | `temperatures_proposees` | automatisée |
| ACAL1550 | 4 | « Oui » enregistré (POST `entree-electrique/`), relu après rechargement, valeur d'origine remise | `arret_rapide_a_regler` | automatisée |
| ACAL1551 | 4 | schéma : « Coupure d'urgence DC (arrêt rapide) », « décision société », lu sans écrire | `arret_rapide_oui` | automatisée |
| ACAL1552 | 5 | « Remplir » CLIQUÉ (`#rp9-layout-fill`, attente du compteur) : 42 ; enregistré par le vrai bouton puis rechargé : même nombre, ou « Disposition recalculée à l'ouverture : N panneaux (N enregistrés) » (D-ACAL-75) | `toit_plat_a_remplir` | automatisée (script faux corrigé : « Remplir » n'était jamais cliqué, l'ancien test de visibilité n'attendait pas) |
| ACAL1553 | 4 | tensions par temps froid de deux villes, relevé pour comparaison ; l'avant / après du code n'est pas rejouable | `ville_casablanca`, `ville_fes` | capture à juger ; test : backend/django_core/apps/calepinage/tests/test_acal_norme_et_variabilite.py::RegleDuFroidDesChainesTest::test_un_site_au_tmy_doux_dimensionne_au_minimum_de_l_annee_type |

## Dossiers à fabriquer (forme EXACTE attendue pour chaque clé)

Toute clé peut être remplacée par sa variable d'environnement (identifiant du calepinage).

- `lead_commercial_pose` : lead commercial (non résidentiel) dont la conception calculée donne une taille ; défaut du plan 1933.
- `lead_residentiel` : lead résidentiel avec facture ; défaut 1969.
- `schema_complet` : calepinage dont le dossier électrique est complet (le schéma unifilaire A3 se génère, pas de 409).
- `toit_plein_20` : toit plein de 20 panneaux de 710 Wc = 14,20 kWc, avec une facture ; « Le plus de panneaux » = « 20 panneaux · 14,20 kWc ».
- `toit_etroit_1_sur_6` : toit plat 3 × 1,5 m, module Jinko 710 W : 1 panneau posé (0,71 kWc) pour une cible de 6.
- `toit_4_pans` : toit de 12 × 9 m à 4 pans (3 pans ou plus suffisent à ACAL1527), pans de modules différents si possible.
- `elec_1969` : calepinage électrique complet (chaînes, onduleur, module, ratio) ; défaut 1969.
- `fort_courant_13a5` : dossier dont le courant de chaîne vaut 13,5 A (ratio ACAL1538).
- `non_raccordes` : dossier avec des modules non raccordés (le rail annonce « N à régler »).
- `plan_importe_a_completer` : dossier au plan importé à compléter, sans plan valide.
- `sans_module_electrique` : toit sans module électrique désigné, pour « Raccorder automatiquement ».
- `phase_saisie_1` : nombre de phases SAISI dans « Saisies électriques ».
- `temperatures_proposees` : température TMY basse 4,18 °C, NOCT de la fiche 45 : proposition « 4,18 °C / 72,59 °C » non encore acceptée.
- `gabarit_verifie_19_10_2025` : NON FABRICABLE seul (gabarit réglementaire d'une société, vérifié le 19/10/2025) ; sans lui la ligne est NON_PROUVE.
- `arret_rapide_a_regler` : arrêt rapide « Non renseigné » (défaut du plan 1992) ; le script écrit « Oui » puis remet la valeur.
- `arret_rapide_oui` : dossier dont la réponse « arrêt rapide » est déjà « Oui » (lecture seule).
- `modules_ombres_6` : 6 modules ombrés dans une chaîne ; USAGE UNIQUE (« Les équiper » enregistre).
- `ville_casablanca` et `ville_fes` : deux calepinages identiques à la ville près.
- `pan_14_modules` : un pan de 14 modules, parcours du pan 1 vide.
- `tableau_site_2_ensembles` : site à deux ensembles dont le tableau Site donne « 124,96 kWc » et « 139,36 kWc ».
- `sans_devis_rail_300` : calepinage sans devis, module Jinko 710 W, rail à 300 mm du bord.
- `pose_5_panneaux` : toit TRACÉ (28 × 12 m) avec 5 panneaux de 710 Wc (3,55 kWc), aucun châssis réglé (le 1968 du plan n'a pas de toit tracé).
- `pose_centree` : toit plat dont la pose enregistrée a l'alignement des rangées « Centre ».
- `pan_existant` : calepinage dont un pan est coché « Pan existant ».
- `toit_10x7` : toit plat 10 × 7 m rattaché à un lead à 1 200 MAD/mois.
- `seuil_98_cheminee` : calepinage B, cheminée 1,1 m, accès solaire minimal 98 % enregistré (3 posés pour 6 cible, 4 emplacements écartés).
- `pose_partielle_6` : un pan avec 6 panneaux posés et la place pour 2 de plus.
- `cheminee_toit_plat` : pan avec cheminée relevée, toit plat ombré (lignes « Portrait / Paysage : N panneaux »).
- `toit_plat_a_remplir` : toit plat 20 × 12 m SANS pose enregistrée (« Remplir » donne 42) ; le 1970 du plan, daté du 25/11, n'est pas fiable.

## Non vérifié

- Aucun script n'a été lancé contre une pile : les repères viennent du code lu (`BuilderPose.jsx`, `BarreEnregistrement.jsx`, `AffectationChaines.jsx`, `zones.ts`, `PanneauDocuments.jsx`).
- `fabrique-dossiers.mjs` n'existe pas encore : sans lui, chaque clé sans variable ni défaut donne NON_PROUVE.
- D-ACAL-91 (ratio ACAL1538) attend la confirmation du fondateur.
- ACAL1548 (gabarit) et ACAL1540 (phrase sans norme) dépendent de réglages de société : non fabricables.
- Repères encore incertains : pastille `cal-resume-kwc` / `cal-sur-carte-resume` (ACAL1520), phrase du motif de `#rp9-layout-indispo` (ACAL1524, 1530), position de la souris au collage (ACAL1528), le bouton « Enregistrer le calepinage » n'apparaît que si la scène est modifiée (sinon NON_PROUVE).
- Le Ctrl+Z d'ACAL1521 / 1527 est envoyé au clavier après avoir retiré le focus de la liste.
