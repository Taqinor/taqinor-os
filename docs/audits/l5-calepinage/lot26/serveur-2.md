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
- **ACAL913.** Le test garde le SECOND appel de `poserDepart` (`roof-tool-pro11.ts` l. 2137 : le retirer rougit). Le premier appel (l. 2127) peut être retiré sans rouge : mutant survivant, constaté par le relecteur.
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

## Annexe — le script qui a produit la cascade des tests ACAL696 / ACAL703

Il n'est pas rangé ailleurs dans le dépôt ; le voici pour pouvoir le rejouer (depuis `backend/django_core`, sans base). Le titre « cascade produite par le serveur » des tests vaut pour les postes et le total ; les deux verdicts de plage viennent des bandes d'essai passées à la main.

```python
"""Produit cascade (postes chiffrés + plages) par le code réel du serveur, sans base.
Lancer : cd backend/django_core ; . env.sh ; python <ce fichier>.
Entrées = celles du test test_calx5_simulation + réglages saisis (salissure, LID, thermique NOCT, rendement onduleur, ombrage 12x24).
Les bandes de plages sont INJECTÉES (le fichier du dépôt ne porte que la LID) : url/citation de pure forme, voir sortie."""
import copy, json, sys
import django; django.setup()
from apps.calepinage.tests import test_calx5_simulation as t
from apps.calepinage.services.plages_usuelles import evaluer

reglages = copy.deepcopy(t.REGLAGES)
sim = reglages['simulation']
src = {'source': 'note interne', 'reference': 'réglage d essai'}
sim['salissure_mensuelle_pct'] = dict(valeur=[9.0] * 12, **src)
sim['lid_par_techno'] = {'valeur': {'p-type PERC': {'pct': 2.0, 'source': 'texte', 'reference': 'Table d essai'}}, **src}
layout = copy.deepcopy(t.LAYOUT)
layout['shading12x24'] = [[0.95] * 24 for _ in range(12)]
materiel = copy.deepcopy(t.MATERIEL)
materiel['module'] = dict(t.MODULE, techno_cellule='p-type PERC', noct_c=45.0, uc_w_m2k=29.0)
materiel['onduleur'] = dict(t.ONDULEUR, rendement_euro_pct=97.0)
r = t._simuler(t._Calepinage(layout), materiel=materiel, reglages=reglages)
c = r['blocs']['cascade']
c.pop('plages', None)
# Bandes INJECTEES (donnees de test, NON publiees : le fichier du depot ne porte que la LID) ; evaluer() est le code reel.
BANDES = {'bandes': [{'etape': 'salissure', 'min': 1.0, 'max': 3.0, 'unite': '%', 'grandeur': 'perte_pct_etape',
                      'source': 'texte', 'url': 'https://exemple.invalid/bande-d-essai-salissure',
                      'date_lecture': '2026-12-15', 'citation': 'Bande d essai injectee, non publiee.'}],
          'total': {'min': 10.0, 'max': 25.0, 'unite': '%', 'grandeur': 'perte_pct_total', 'source': 'texte',
                    'url': 'https://exemple.invalid/bande-d-essai-total', 'date_lecture': '2026-12-15',
                    'citation': 'Bande d essai injectee, non publiee.'}}
c['plages'] = evaluer(c, BANDES)
json.dump({'cascade': c}, open(sys.argv[1], 'w'), ensure_ascii=False, indent=2)
print('PLAGES', json.dumps(c['plages'], ensure_ascii=False), file=sys.stderr)
print('ETAPES', [(e['etape'], e.get('perte_pct'), bool(e.get('motif_omission'))) for e in c['etapes']], file=sys.stderr)
print('POSTES', [(p['poste'], p['statut'], p['perte_pct']) for p in c['postes_lisibles']['postes']], file=sys.stderr)
print('TOTAL', c['total_pct'], file=sys.stderr)
```

## Relecture

Relecteur neuf (opus), 15/12/2026 : **PRÊTE**, aucun constat bloquant. Il a rejoué 746 tests d'écran, 217 tests de l'outil de toit et les 8 tests serveur pointés (tous verts), eslint et flake8 propres, et 8 mutants de son choix : 7 rouges, 1 survivant (ACAL913, premier appel, noté plus haut). Il confirme le défaut ACAL876 C9 et la conclusion d'ACAL1299. Non vérifié par lui : les mutants des tâches qu'il n'a pas mutées lui-même, Playwright, le rendu PDF réel, la taille peinte des cibles de 44 px. Remarque gardée : le test du lien « Saisir le lestage » (ACAL938) est rangé dans `PanneauMasseLestage.test.jsx`, le verdict citait `commun/Provenance.test.jsx`.

## Demande reçue en fin de paquet, NON faite : clé `sans_bande` dans `cascade.plages` (ACAL2074)

L'orchestrateur a demandé une clé additive `sans_bande: [{etape, motif}]` dans `cascade.plages`, avec l'ajout de cette clé aux deux `contract_samples` concernés et à la forme attendue de `test_calx141_contrat_cascade`, puis l'affichage du motif à l'écran des pertes.

Je ne l'ai pas faite : la consigne d'origine de cette session interdit de modifier un `contract_samples`, et l'outil de contrôle de la session a refusé l'action pour cette raison. La clé ne peut pas être servie sans ces deux fichiers : la forme de `cascade.plages` est figée par le test de contrat. Rien n'a été commencé, aucun fichier n'est touché.

Ce qu'il faut pour la faire (par une session qui en a le droit, ou après un accord écrit de Reda pour celle-ci) :
- `services/plages_usuelles.py::evaluer` : rendre aussi `sans_bande`, lu de `data/plages_usuelles.json` (`etape` et `motif` seulement), sans rien recopier dans le code ; le fichier de données ne change pas ;
- les deux échantillons qui portent `cascade.plages.motif_absence` (`calepinage_pertes_cascade.json`, `calepinage_simulation.json`) et la forme attendue de `test_calx141_contrat_cascade` ;
- `frontend/src/features/calepinage/production/CascadePertesLignes.jsx` : le motif à la ligne de l'étape.

Rappel : aucune page publiée n'a pu être relue pour l'étape `optimiseur` (sites de référence hors réseau) ; le motif du fichier le dit déjà.

Point (2) de la même demande, pris en note : la relance `ventes.relancer_conception` mise en file par la lecture `GET resultat/` reste telle quelle (porte de lecture voulue et dédupliquée côté ventes). C'est écrit au rapport du paquet 1.

PAQUET FINI
