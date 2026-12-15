# Lot 26 — paquet « serveur 2 » (tests à écrire, ACAL696/703, ACAL1299)

Branche : `cloud/lot26-serveur-2`, partie de `origin/dev-lot26`. Date : 15/12/2026.
Aucun code de production modifié. Rien n'est coché, aucune PR, rien dans `main`, rien contre la production.
Aucun golden, aucun `contract_samples`, aucune liste d'exceptions modifié.

## À lire d'abord par l'orchestrateur

1. **Branche neuve et non « même branche ».** Ma consigne d'origine demande une branche neuve par paquet : ce paquet est sur `cloud/lot26-serveur-2`. Je n'ai pas pu te répondre (l'envoi d'un message vers une session du poste est refusé à cette session cloud).
2. **Aucun exemple ajouté à `contract_samples/calepinage_resultat.json`.** Ma consigne d'origine m'interdit de modifier un `contract_samples`, et D-ACAL-242 (lue dans `docs/audits/decisions.yml`) n'autorise que des changements de texte sans aucun chiffre. Un exemple additif chiffré n'y entre pas. L'exemple est préparé plus bas, prêt à être ajouté par qui en a le droit.
3. **L'exemple demandé ne peut pas sortir du code avec les données du dépôt.** Le fichier de bandes `data/plages_usuelles.json` ne porte que la LID. Une salissure « inhabituel » avec son adresse et un total « dans_la_plage » n'existent donc que si l'on passe des bandes à la main à `evaluer()`. Les tests d'écran utilisent des bandes d'essai, nommées comme telles ; elles ne sont pas des bandes publiées.
4. **ACAL1299 : rien ne tranche pour l'omission.** Voir plus bas : texte de la tâche à amender, ou décision du fondateur.
5. **Défauts notés** : ACAL876 (pas de « ? » sur la hauteur maximale d'horizon) ; échantillon `calepinage_evaluation_electrique.json` sans `etat` ni `points` à la racine (ACAL935).

## Tableau

| Tâche | Résultat | Test ajouté (fichier) | Rouge sous mutant | Commit |
|---|---|---|---|---|
| ACAL577 | test écrit | `apps/web/.../roofPro11/coupuresPavage.test.ts` — « ACAL577 — parité atelier / serveur : mêmes débuts littéraux » | oui (début décalé d'un pas) | `0b1495f4` |
| ACAL588 | test écrit | `test_acal_retenir_conception.RetenirConceptionTest.test_acal588_plan_de_pose_du_devis_n_ecrit_rien` | oui (UPDATE ajouté) | `6f1950ff` |
| ACAL590 | test écrit | `test_cal211_plan_pose.FeuilleDePanTest.test_acal590_feuilles_de_pans_pose_le_pied_a_empreinte` | oui (pied vidé) | `0cd7670b` |
| ACAL591 | test écrit | `test_cal211_plan_pose.FeuilleCoteeTest.test_acal591_svgs_de_pans_transmet_les_zones_du_document` | oui (zones non transmises) | `0cd7670b` |
| ACAL664 | test durci | `test_calx248_verdict_publiable.DeclassementThermiqueTest.test_fiche_muette_non_verifiable` (égalité sur la phrase entière) | oui (libellé tronqué) | `3ac3cc62` |
| ACAL723 | test écrit | `test_acal_etape_optimiseur.PerteDesModulesEquipes.test_la_cascade_applique_la_perte_de_0_20` | oui (étape débranchée) | `a74788df` |
| ACAL834 | tests écrits | `test_calx297_rapport_etude.PompageTest.test_acal834_hmt_saisie_imprimee_sous_son_libelle` ; `…EndpointRapportEnBaseTest.test_acal834_post_pompage_puis_pdf_imprime_la_section` | oui (entrée retirée) | `bca5c688` |
| ACAL873 | test écrit | `production/PanneauProduction.test.jsx` — « le « ? » du P90 ouvert dit … la valeur servie ; celui du PR dit son sens » | oui (valeurs non passées) | `2fab469b` |
| ACAL874 | test écrit | `electrique/Raccordement.test.jsx` — « cliquer le « ? » de la marge affiche la phrase avec l'écart et la limite servis » | oui | `712cf665` |
| ACAL875 | tests écrits | `atelier/PanneauBatterie.test.jsx` — « ACAL875 C3 … » et « ACAL875 C5 … » | oui (deux mutants) | `eceefd1a` |
| ACAL876 | C8 testé ; **C9 = DÉFAUT** ; C10 non joué | `atelier/OngletCoupeRangees.test.jsx` — « ACAL876 C8 … » | oui (« ? » retiré) | `10aae359` |
| ACAL878 | test écrit | `VariantesCompare.test.jsx` — « ACAL878 — le « ? » de P50 dit CETTE variante … » | oui (phrase P50) | `6f7194ed` |
| ACAL913 | test écrit | `apps/web/tests/userJourneyPro11.test.ts` — « devis relu sans module + catalogue ⇒ … (ACAL913) » | oui | `f147513b` |
| ACAL935 | tests écrits, avec une limite | `BoutonDevis.test.jsx`, `plan/AffectationChaines.test.jsx` — « ACAL935 : … » | oui (deux mutants) | `e082826f` |
| ACAL938 | tests écrits | `atelier/PanneauMasseLestage.test.jsx` — bloc « ACAL938 — taille des liens » | oui (trois mutants) | `248c3847` |
| ACAL962 | tests écrits | `apps/web/.../roofPro11/obstaclesUi.test.ts` — bloc « ACAL962 — fermer une allée … » (3 cas) | oui (deux mutants) | `bedfb3f9` |
| ACAL993 | test écrit | `test_design_context.ContexteConceptionTest.test_acal993_moteur_en_panne_indisponible_jamais_500` | oui (500 au lieu de 200) | `45d27716` |
| ACAL1032 | tests écrits | `apps/web/tests/obstacleCommitClampW81.test.ts` — trame et visibilité de la carte | oui (deux mutants) | `66392f3e` |
| ACAL1188 | test écrit (C1) | `electrique/Raccordement.test.jsx` — « ACAL1188 — le badge du sixième verdict porte le ton « warning » … » | oui | `712cf665` |
| ACAL1410 | tests écrits | `atelier/coque/etapes/EtapeToit.test.jsx` — trois cas « ACAL1410 — … » | oui (trois mutants) | `34527bd0` |
| ACAL1421 | tests écrits | `apps/web/.../roofPro11/mapDraw.test.ts` (place) ; `EtapeToit.test.jsx` (visible en Expert) | oui (deux mutants) | `0ab11152`, `04544c69` |
| ACAL1534 | test complété | `documents/PanneauDocuments.test.jsx` — « ACAL1534 — la pièce plan_lestage_pdf porte Aperçu et Télécharger… » | oui | `e21a5132` |
| ACAL1548 | test écrit | `DossiersReglementaires.test.jsx` — « ACAL1548 — sans N … » | oui | `9a2c125d` |
| ACAL696, ACAL703 | tests d'écran écrits, sans exemple de contrat | `production/DiagrammePertes.test.jsx`, `production/PanneauProduction.test.jsx` | deux mutants rouges, un survit | `2fab469b` |
| ACAL1299 | rien modifié | — | — | — |

Trois commits portent deux ou trois tâches parce qu'elles partagent un même fichier de test (ACAL874 + 1188 ; ACAL590 + 591 ; ACAL873 + 696 + 703).

## Défauts et limites, tâche par tâche

- **ACAL876, clause C9 — DÉFAUT.** Entrée : le panneau d'horizon. Attendu : un « ? » sur chaque grandeur du toit, dont la hauteur maximale d'horizon. Vu : `frontend/src/features/calepinage/HorizonPanel.jsx` l. 302 affiche « Hauteur maximale » sans « ? », et le registre `explications.json` n'a aucune clé pour elle. Aucun test rouge n'est laissé dans le dépôt. Clause C10 (parcours Playwright) : non jouée sur cette machine.
- **ACAL935 — limite.** L'échantillon `calepinage_evaluation_electrique.json` ne porte ni `etat` ni `points` à la racine, alors que la vue (`views/electrique.py` l. 345-346) les sert et que l'écran lit la racine. Le test du résumé les recopie depuis `publication`. Le test du cadre vide `manquantes` de l'échantillon, sinon un mutant survivait (le compte de points égalait le nombre de manquantes).
- **ACAL875.** La clause « aucun montant calculé » est vérifiée sur le panneau Batterie seulement, pas sur le panneau Économie.
- **ACAL938 et ACAL1410.** jsdom ne calcule pas la mise en page : la preuve porte sur la classe portée et la règle réelle de la feuille de styles, pas sur la taille peinte dans un navigateur.
- **ACAL834.** Le PDF lui-même n'est pas rendu : le test lit le HTML réel remis au rendu. La part « texte » (D-ACAL-246) n'est pas traitée.
- **ACAL878.** Un seul mutant joué (phrase P50), pas celui de la phrase d'écart.
- **ACAL913.** Le second appel (l. 2137, ACAL1273) n'a pas eu son mutant.
- **ACAL1032.** La relecture des six obstacles par un clic réel n'est pas couverte.
- **ACAL1188.** Seule C1 est traitée ; C2 attend la réunion de `cloud/tests-refuses`.
- **ACAL588.** Seule C8 est traitée ; C3 est dans `cloud/tests-refuses`.
- **ACAL696 / ACAL703 — mutant survivant.** Remplacer `=== 'inhabituel'` par « toute plage » dans `CascadePertesLignes.jsx` reste vert sur les tests neufs : la sortie du code ne porte qu'une étape avec bande. Le cas « dans la plage, sans pastille » n'est gardé que par le test existant du helper.

## ACAL1299 — case « Câble » quand `resultat.troncons` est nul

- La phrase « aucun cheminement tracé sur ce plan » vient de `frontend/src/features/calepinage/electrique/resumeRaccordement.js` l. 105 (`motifCableAbsent`). Le commit `c08cf316` a fait rester la case au nom de la maquette ; la phrase elle-même remonte à `3318c883` (ACAL1831).
- Maquette v2 (`docs/audits/l5-calepinage/maquettes-v2/Electrique.dc.html` l. 189-192) : la case « Câble côté panneaux » est toujours là, avec une longueur. Elle ne montre pas le cas sans longueur.
- `docs/audits/decisions.yml` et `docs/claude-memory/calepinage-decisions-fondateur.md` : rien sur cette case.
- Conclusion : aucune décision ni maquette n'omet la case. L'écran et son test ne sont pas modifiés. **Texte de la tâche à amender** (« sans longueur servie, la case reste et dit pourquoi, sans chiffre »), ou décision du fondateur pour revenir à l'omission.

## ACAL696 / ACAL703 — l'exemple préparé (non ajouté au contrat)

- Produit par le code réel le 15/12/2026 : `simuler_calepinage` (par le montage de `test_calx5_simulation`), puis `plages_usuelles.evaluer`.
- Réglages saisis pour obtenir des postes chiffrés : salissure sur douze mois, LID, NOCT et Uc du module, rendement européen de l'onduleur, matrice d'ombrage 12 × 24.
- Sortie : cinq postes chiffrés (ombres proches, poussière, chaleur, câbles et onduleur, autres), `autres` « partiel », un total de pertes.
- Les deux verdicts de plage (salissure « inhabituel » avec adresse, total « dans_la_plage ») ne sortent que grâce à des **bandes d'essai** passées à `evaluer()` (adresse en `exemple.invalid`, citation « Bande d essai injectee, non publiee. »). Avec le fichier de bandes du dépôt, ils ne sortent pas.
- La sortie est recopiée telle quelle en tête des tests d'écran, avec un commentaire qui demande de la remplacer par l'exemple de contrat quand son ajout sera autorisé. Pour un exemple de contrat sans bande d'essai, il faut d'abord des bandes sourcées pour la salissure et le total (ACAL701, page publiée à relire : impossible depuis cette machine, les sites de référence sont hors réseau).

## Machine

- Tests d'écran : vitest (`frontend`, `apps/web`) ; eslint propre sur les fichiers de `frontend` ; `apps/web` n'a pas de configuration eslint utilisable, aucun contrôle de style n'y a tourné.
- Tests serveur à base : joués sur une base créée depuis les modèles (migrations non rejouées). flake8 propre sur les fichiers Python touchés.
- Non joué : Playwright, rendu PDF réel, tout appel à un service réel (PVGIS refusé par le réseau).
