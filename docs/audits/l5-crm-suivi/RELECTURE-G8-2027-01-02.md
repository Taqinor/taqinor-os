# Relecture du groupe 8 (`suivi/groupe8-pr`, tête 347879e622, contre origin/main e119d09cf1)

Lecture seule. Aucun fichier du produit modifié. Tests lancés sur une copie de la tête hors dépôt.

Abréviations. Code et tests sous `frontend/src/` : R = `features/crm/relances/`, P = `pages/crm/`, CSS = `styles/lead/46-suivi.css`.
FILE = P/RelancesDuJourWidget.file.test.jsx ; BLOC = P/RelancesDuJourWidget.suivi_blocage.test.jsx ; LS = R/LigneSuivi.test.jsx ; GL = R/gestesLigne.test.jsx ;
CS = R/ColonneSuivi.test.jsx ; CE = P/CockpitEquipePage.test.jsx ; SC = P/SuiviCoque.test.jsx ; PSA = R/PanneauScriptAppel.test.jsx ; PA = R/ProchaineAction.test.jsx ;
PAL = P/PlacementAnciensLeadsCard.test.jsx ; RSP = P/RelancesSuiviPage.test.jsx ; CSP = P/ControleSuiviPanel.test.jsx ; RER = R/RelanceEtapeRow.test.jsx ; CC = P/CrmCockpit.test.jsx ;
LEX = R/lexique.ecrans.test.jsx ; PARC = R/parcours.test.jsx ; JET = styles/lead/jetons-crm.test.mjs.
E2E = `frontend/e2e/suivi-telephone.spec.js` ; MOB = `frontend/e2e/mobile.spec.js`. Serveur = `backend/django_core/apps/crm/`.

## Ce qui a été exécuté

| Commande (copie de la tête) | Résultat |
|---|---|
| vitest : FILE, LS, GL, BLOC, PSA, PA | 6 fichiers, 425 réussis |
| vitest : CE, SC, R/coque/, PAL, RER, RER.cockpit_controle, CC, RSP | 342 réussis ; 3 échecs (SC) et RSP non chargé : il manquait `onboarding/contract_samples/prise_en_main_moi.json` dans MA copie. Fichier ajouté, relance de SC + RSP : 2 fichiers, 147 réussis |
| vitest : RelancesDuJourWidget.test, CSP, controleSuiviTexte, ToucheMessageDialog, suite, CS | 6 fichiers, 354 réussis |
| vitest : LEX, PARC, CS | 3 fichiers, 128 réussis |
| vitest : workspace/IdentityRail.test, R/coque/CompteSuivi.test | 2 fichiers, 118 réussis |
| vitest : module.config.test, GL | 2 fichiers, 115 réussis |
| `node --test` JET | 17 sur 17 |
| `node --test` prenoms, e2eHooks, traitFile, structure, jetons-v2, appelGuidance | tous réussis |
| Playwright E2E, Chromium, API simulée | 17 réussis ; 3 échecs (l. 24, 29, 40) : ces trois-là demandent un vrai serveur et une session, absents ici. NON vérifiés |
| Playwright MOB `L5S-177`, WebKit iPhone 13 (le projet de la CI) | test « réponses, ligne ouverte… » 2 sur 2 |
| Le même, Chromium 390 | l. 587 réussi ; l. 614 ÉCHOUE 3 fois sur 3 (« FR : 44 x 44 »…, 43,x px). Cause vérifiée : mesure pendant l'animation d'ouverture de la fenêtre ; à 800 ms, 0 faute. Défaut du test, pas de l'écran |
| Mesures à moi (Chromium, API simulée) | 4 vues (relances, cockpit, contrôle, équipe) × 2 thèmes × 1440, 1279, 390 : 0 texte sous 4,5 (7 à 13 textes par vue, posés sur un dégradé, non calculés ici mais couverts par JET) ; sombre : 0 bloc blanc |

NON exécuté : les tests serveur (pas de base, pas de Docker) ; ils ont été LUS. Aucune mesure sur l'ERP d'essai.

# A. Relecture de correction

## Bloquants

**A1. Les 258 fiches au Froid sans raison disparaissent du contrôle, alors que la décision D-SUIVI-29 demande de les montrer à part.**
- Commit `a09a8799a3`, `controle_listes.py::_deja_decidees` (utilisé par `::sans_prochaine_etape`). Sur main, `_ranges_avec_raison` n'écartait que le Froid AVEC raison écrite : les 258 fiches étaient listées. Ici tout le Froid est écarté, « raison écrite ou non ».
- D-SUIVI-29 (`DECISIONS-FONDATEUR.md`) : « montrées à part au contrôle (« rangées avant la règle »), sans raison inventée ».
- Rien ne les montre à part : recherche de « avant la règle », « avant_regle » dans le code = aucun résultat. Le seul bloc du Froid (`mises_au_froid`) ne couvre que 7 jours et n'existe que pour les fiches qui ont une note au journal.
- Pour qui : Directeur et responsable. Le nombre « sans suite » passe de 263 à 5 et 258 fiches ne sont plus visibles nulle part au contrôle. Aucune tâche du cahier ne porte ce reste.
- Pour lever : ajouter la ligne « rangées avant la règle » avec son nombre, ou faire acter la demi-application et ouvrir la tâche avant la fusion.

## Vérifié, rien à signaler
- Fuite entre sociétés : les requêtes touchées restent filtrées par société et portée (`controle_listes.py`, `cadence_selectors.py`, `controle_suivi.py`, `cockpit_equipe.py`, `file_suivi.py`) ; aucune société lue dans le corps.
- Fichiers interdits : aucun touché.
- Nom de client réel, secret : aucun dans les lignes ajoutées (numéro « +212500000001 » fictif).
- Prénom codé en dur : aucun ajouté au code. (Déjà sur main, hors diff : deux prénoms dans `contract_samples/cockpit_equipe.json:15,51,109`.)
- Golden : commits séparés (`6a4887f388`, `5309ef483a`), conformes à D-SUIVI-18.
- Rangement et comportement mêlés : aucun cas net. Cas mineur : `a473e619db` (titre d'onglet L5S-184 + renommages de tests L5S-209 + note L5S-210). `285519550c` est du rangement seul.

# B. Preuve par tâche

« ERP d'essai » = la preuve exigée par la tâche est une vue ou une mesure sur l'ERP d'essai, et je n'en ai trouvé aucune.

| Tâche | Verdict | Code | Test | Ce qui manque ou réserve |
|---|---|---|---|---|
| 134 | EN PARTIE | R/ColonneSuivi.jsx:18, R/FileSuivi.jsx:9, P/CrmCockpit.jsx:223, CSS:388 | E2E:109, 204 (exécutés, verts) ; CS:300 (1279 à 1280) ; CC:302 | ERP d'essai. Le contrôle simulé est « À surveiller », pas « en alerte » |
| 135 | PROUVÉ | R/FileSuivi.jsx:70, R/groupesFile.js:1, R/GroupeSuivi.jsx:1 | CS:270 ; FILE:1196, 1214 ; E2E:220 (vert) | rien |
| 136 | EN PARTIE | R/FileSuivi.jsx:29, P/RelancesSuiviPage.jsx:514 | CC:587 (393 étapes : 50 puis 100) | médiane de trois mesures sous 1,5 s, ERP d'essai |
| 138 | EN PARTIE | R/LigneSuivi.jsx:34, CSS:725 | LS:576 ; E2E:119 (≤ 64,5 px aux 4 largeurs, ≥ 7 lignes, rien de coupé ; vert) | ERP d'essai. Aucun test pour « huit lignes », « 3 couleurs, 2 fonds ». Ma mesure : 9 et 10 lignes ; 2 couleurs hors pastille ; mais 3 fonds hors pastille (ligne, blanc du bouton, vert WhatsApp) |
| 139 | EN PARTIE | R/gestesLigne.js:1, R/LigneSuivi.jsx:141, R/MenuPlus.jsx:6, CSS:768 | GL:146, 249-395 ; E2E:119 (colonnes alignées ; vert) | ERP d'essai |
| 140 | EN PARTIE | R/LigneDepliee.jsx:10, 14, 37 | LS:575, 585 | ERP d'essai. Le montant n'est jamais servi : dépendance serveur L5S-072 |
| 142 | EN PARTIE | R/LigneSuivi.jsx:122, R/direGeste.js:49, R/BandeauAnnuler.jsx:5 | LS:599 ; FILE:1041 | ERP d'essai |
| 144 | EN PARTIE | R/LigneSuivi.jsx:136, R/PanneauReponse.jsx:10, R/NoterConfier.jsx:55 | LS:651 | ERP d'essai |
| 145 | EN PARTIE | R/useFileSuivi.js:36, R/marqueSuivi.js:26, R/useGestesSuivi.js:21 | FILE:670 | ERP d'essai |
| 152 | EN PARTIE | R/ReporterRapide.jsx:58 | GL:555-586 | ERP d'essai (note relue sur la ligne à la date dite) |
| 154 | PROUVÉ | R/PanneauScriptAppel.jsx:66, 87, 552 | PSA:1148, 1165, 1177 ; PSA:1074 et workspace/IdentityRail.test.jsx:725 (fiche ; vert) | rien |
| 155 | EN PARTIE | R/GrilleIssues.jsx:1, R/LigneSuivi.jsx:81, 323, CSS:907 | LS:277 ; E2E:186, 238 (verts, deux tailles) | ERP d'essai, seule preuve citée |
| 160 | EN PARTIE | R/controle/pointsControle.js:13, P/ControleSuiviPanel.jsx:12, 55, R/coque/RailCrm.jsx:41 | CS:445, 458 ; E2E:230 (vert) | DEUX nombres, pas trois (le test le dit). ERP d'essai |
| 161 | EN PARTIE | R/controle/PanneauControle.jsx:1, PageControle.jsx:1, CSS:568, 649 | CS:385-427, 497 ; E2E:163 (vert) | TROIS cartes, pas quatre (`toHaveCount(3)`). ERP d'essai |
| 163 | EN PARTIE | R/controle/GestesControle.jsx:1 | CS:565-656 (jusqu'à l'appel d'API) | ERP d'essai |
| 164 | EN PARTIE | P/controleSuiviTexte.js:39, 273, R/controle/PageControle.jsx:106, R/equipe/TableauxEquipe.jsx:180 | CS:677 ; CE:322 ; CSP:1076 ; controleSuiviTexte.test.js:230-291 | capture des colonnes alignées ; ERP d'essai |
| 165 | EN PARTIE | R/controle/GestesControle.jsx:1, R/NoterConfier.jsx:90 | CS:595, 776 | ERP d'essai |
| 166 | PROUVÉ | R/controle/GestesControle.jsx:1, DetailControle.jsx:116-120 | CSP:738 ; CS:573, 645 ; serveur `tests_cad107_perdu_qui_revient.py:238` (sortie du Froid, une étape ouverte ; lu) | test serveur non exécuté |
| 167 | EN PARTIE | P/ListeFroideCard.jsx:65, 90, 225 | PAL:281, 298, 318 | « le nombre de lignes égale celui de la carte » n'est vrai que sous 30 fiches ; au-delà « 1 sur 217 », « Encore N ». Limite du serveur, à acter |
| 168 | EN PARTIE | P/CockpitEquipePage.jsx:28, R/equipe/EquipeDuJour.jsx:1 | CE:248-421 ; liste dans R/E2E_HOOKS.md:397 | liste à recopier dans la PR ; ERP d'essai |
| 173 | EN PARTIE | R/EtatsFile.jsx:1, P/RelancesDuJourWidget.jsx:356, P/RelancesSuiviPage.jsx:589 | SC:151-225 ; FILE:298 | ERP d'essai |
| 174 | EN PARTIE | R/EtatsFile.jsx:1, CSS:637 | E2E:137 (≤ 0,5 px, deux écrans, deux tailles ; vert) | ERP d'essai, seule preuve citée |
| 176 | EN PARTIE | R/LigneSuivi.jsx:412, CSS:530, 886, 954 | LS:757 ; E2E:204 (vert) | ERP d'essai, seule preuve citée |
| 177 | EN PARTIE | R/MenuPlus.jsx:8, CSS:446, 938 | MOB:587, 614 (vert sous WebKit) | ERP d'essai. Test l. 614 instable sous Chromium (animation) |
| 178 | EN PARTIE | R/RetourAppel.jsx:1, R/LigneSuivi.jsx:309 | LS:791 ; E2E:251 (vert) | ERP d'essai |
| 181 | EN PARTIE | CSS:565, R/BoutonDore.jsx:5, R/marqueSuivi.js:11 | CC:142 ; LS:197-261 ; RSP:1014 ; JET:169, 216, 273 | capture en noir et blanc ; ERP d'essai |
| 182 | PROUVÉ | CSS:38, 982, `styles/lead/` | JET:216, 234, 248, 269 (17 sur 17) ; traitFile.test.mjs | rien |
| 183 | PROUVÉ | R/lexique.js:29 | LEX:72-212 ; PARC:560-614 | Réserve : « dossier » s'affiche encore dans `suite_phrases.json` et un libellé de `parcours_suivi.json`, hors des mots que le test interdit |
| 184 | PROUVÉ | R/coque/CoqueSuivi.jsx:17, R/coque/CompteSuivi.jsx:17, R/libellesSuivi.js:9 | SC:136 ; CompteSuivi.test.jsx:52 | Réserve : un compte sans prénom ni nom montre encore son identifiant |
| 185 | PROUVÉ | R/E2E_HOOKS.md:348-395 | ma relecture contre `f32fa7305d` : 77 accroches anciennes, 76 présentes, la 77e (« Annuler » de l'ancienne liste) est dans la table | rien |
| 187 | EN PARTIE | R/direGeste.js:24-34, serveur `suite_touche.py:998-1030` | FILE:1362, 1387, 1395 ; serveur `tests_suivi_e14_table_reponses.py` PassageTests (lu) | ERP d'essai |
| 208 | PROUVÉ | R/ProchaineAction.jsx:7, 111, CSS:231 | PA:20-140, 251-278, 289-299 ; JET | Réserve : 400 et 358 px ne sont gardés par aucun test. Mesures écrites dans FRONTIERE.md, refaites par moi : nom arabe et six gestes, 0 débordement |
| 211 | EN PARTIE | R/coque/CoqueSuivi.jsx:12, P/CockpitEquipePage.jsx:58, CSS:374 | SC:84-120, 318 ; E2E:119, 151 (verts) | ERP d'essai (F5, Retour) ; la PR doit dire où sont la cloche, la recherche et le compte. `module.config.test.jsx` lancé, vert |
| 213 | EN PARTIE | CSS:982-989 | JET:224 ; mes mesures (API simulée) : 0 bloc blanc | captures en sombre sur l'ERP d'essai, à côté de la maquette et des Chantiers |
| 232 | PROUVÉ | R/lexique.js, R/parcours.js | PARC:604 ; LEX:62, 212 (liste vide) | même réserve « dossier » que 183 |
| 286 | EN PARTIE | R/ColonneSuivi.jsx:65, 305, R/LigneSuivi.jsx:359, CSS:967 | LS:118 ; CS:90 ; CE:189-201 ; CC:302 | jugement point par point par un relecteur neuf, captures côte à côte à 1440, 1279, 390 |
| 288 | EN PARTIE | CSS:982-989 | JET:216-248 ; traitFile.test.mjs ; ma mesure : 0 texte sous 4,5 aux 3 largeurs, 2 thèmes | captures des deux thèmes jugées sur l'ERP d'essai |
| 292 | PROUVÉ | R/ColonneSuivi.jsx:36, R/libellesSuivi.js:12 | LS:157 | rien |
| 293 | PROUVÉ | R/LigneDepliee.jsx:11 | LS:339, 347 | Réserve : à l'écran réel, le montant attend L5S-072 (serveur) |
| 105 | PROUVÉ | R/E2E_HOOKS.md | e2eHooks.test.mjs (2 réussis) | rien |
| 109 | PROUVÉ | `relances/`, `pages/crm/` | prenoms.test.mjs (réussi) | rien |
| 110 | PROUVÉ | R/suite_phrases.json, R/parcours.js | PARC:560-614 | réserve « dossier » : le « À faire » le bannit, le « Fini quand » non |
| 124 | PROUVÉ | R/useFileSuivi.js:14, 135, R/fusionSuivi.js | FILE:616 ; RelancesDuJourWidget.test.jsx:435 | rien |
| 125 | PROUVÉ | R/useFileSuivi.js:14, P/RelancesDuJourWidget.jsx:378 | BLOC:64, 266 | rien |
| 130 | PROUVÉ | R/datesSuivi.js:17-28, P/RelancesSuiviPage.jsx:285, 356 | RSP:1473-1575 | rien |
| 205 | PROUVÉ | `styles/lead/` (`.crm-jetons`) | JET, structure.test.mjs, jetons-v2.test.mjs (tous verts) | rien |
| 228 | PROUVÉ | R/datesSuivi.js:68, R/EnteteEtape.jsx:100, R/libellesSuivi.js:16 | RSP:1679 ; RER:1595 | rien |
| 231 | EN PARTIE | prenoms.test.mjs (liste fermée de 13) | le même | des noms de personnes restent dans les jeux de test : LS:19, 67, 577 et CSP:386, 408 (fictifs, hors de la liste) |
| 239 | EN PARTIE | R/lexique.js:29 | LEX:73-212 | vue sur l'ERP d'essai |
| 253 | PROUVÉ | R/appelGuidance.js, R/lexique.js | LEX:166, 194 | rien |
| 254 | PROUVÉ | P/controleSuiviTexte.js:52 | CSP:103 | rien |
| 259 | PROUVÉ | serveur `cadence_temps.py`, `suite_touche.py` | LEX:166, 177, 212 ; `tests_ciq_fixe_email.py:243` (lu) | test serveur non exécuté |
| 265 | PROUVÉ | R/PanneauReporter.jsx:82, R/envoiFait.js:132 | RER:282, 304 | rien |
| 271 | PROUVÉ | serveur `controle_suivi.py` ; P/controleSuiviTexte.js:52 | `tests_cockpit_gardes.py:1105` (lu) ; CSP:103 | test serveur non exécuté |
| 272 | EN PARTIE | R/appelGuidance.js, docs/crm/messages_meryem.md, guide HTML (commit 67b62f61f6) | LEX, PARC (garde HTML verte, plus d'exception) | le PDF n'a pas été régénéré dans le lot (dernier : `f64ab1936e`) ; le commit le dit |
| 273 | PROUVÉ | R/lexique.js | LEX:194 ; `tests_suivi_e8_touche_deja_traitee.py:631` (lu) | test serveur non exécuté |
| 287 | NON PROUVÉ | aucun | aucun | la commande n'est pas dans une liste de contrôles de la session écran, ni dans un corps de PR |
| 077 | PROUVÉ | `suite_touche.py:998-1186`, `relances_arretees` | `tests_suivi_e14_table_reponses.py:762-930` (lu) | tests serveur et guide non exécutés : à lire en CI |
| 078 | PROUVÉ | `suite_touche.py` | `tests_cad17_parite_promesse_effet.py:781-790` (`assertTrue(codes)` pour chaque réponse), 207, 247 (lu) | test serveur non exécuté |
| 226 | EN PARTIE | R/controle/DetailControle.jsx:104, carte « SLA premier contact » (CrmInsightsPanel.jsx:333-347) | `tests_cockpit_gardes.py:1371` (lu) | les nombres diffèrent et les libellés ne nomment pas la règle : « hors délai (24 h) » contre « non contactés depuis plus de 24 h ». Rien ne dit « jours ouvrés » contre « heures d'horloge » |
| 255 | EN PARTIE | P/RelancesSuiviPage.jsx:160-165 | `tests_mry30_suivi_placement.py:276` (lu) ; RSP:328 | le test écran ne couvre que « Faites » d'un onglet, et pas le jeu de données du test serveur |
| 262 | EN PARTIE | `cadence_selectors.py:1296`, `file_suivi.py:683`, `serializers_cadence.py:361`, R/libellesSuivi.js:16 | `tests_alea_retard_unique.py:456-640` (lu) | budget : le test fige QUATRE requêtes, la tâche en demande deux. Zéro par ligne : oui |

## OPTIONNEL (style, durcissement, suites)
- `suivi-telephone.spec.js` n'est nommé dans aucune étape de `ci.yml` : il ne tourne que la nuit (`release-verify.yml`). Une régression de ces mesures passerait la PR. `mobile.spec.js` tourne bien en PR, sous WebKit.
- MOB:614 : attendre la fin de l'animation avant de mesurer la fenêtre du message.
- Cockpit : la tuile « Clients » affiche toujours « donnée absente ». Honnête, mais visible par tous.
- « Arrêter le suivi » et « Déléguer » relisent encore toute la file (hors des gestes listés par 124 et 125).
- `controle_suivi.json` : la phrase « Froid (avec ou sans raison écrite) » sera à reprendre quand A1 sera traité.

# Listes

**PROUVÉ (27)** : 135, 154, 166, 182, 183, 184, 185, 208, 232, 292, 293, 105, 109, 110, 124, 125, 130, 205, 228, 253, 254, 259, 265, 271, 273, 077, 078

**EN PARTIE (34)** : 134, 136, 138, 139, 140, 142, 144, 145, 152, 155, 160, 161, 163, 164, 165, 167, 168, 173, 174, 176, 177, 178, 181, 187, 211, 213, 286, 288, 231, 239, 272, 226, 255, 262

**NON PROUVÉ (1)** : 287

**Bloquants (1)** : A1, D-SUIVI-29 appliquée à moitié (`controle_listes.py::_deja_decidees`, commit `a09a8799a3`) : 258 fiches au Froid sortent du contrôle sans être montrées à part.
