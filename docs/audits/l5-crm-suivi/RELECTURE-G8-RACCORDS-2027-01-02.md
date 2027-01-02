# Relecture des raccords du groupe 8 (17 commits depuis 347879e622)

Tête relue : 29e92c02d9 (`suivi/groupe8-pr`). Lecture seule, aucun fichier du produit modifié (`git status` vide à la fin).

## Ce qui a été joué, et ce qui ne l'a pas été

Joué dans une copie de la tête (`scratchpad\relu-b`), avec les paquets de `C:\dev\taqinor-os\frontend\node_modules`, plus anciens que le verrou de la branche :

- `npx vitest run` : relances, panneau Contrôle, textes du contrôle, file (31 fichiers, 1 042 réussis), `PanneauScriptAppel` (68 réussis), puis équipe, cockpit, KPI, coque, file, page de suivi (12 fichiers, 443 réussis). 0 échec. Des fichiers de la file figurent dans deux passages : ne pas additionner.
- `node --test src/styles/lead/jetons-crm.test.mjs` : 17 sur 17.
- Playwright `e2e/suivi-telephone.spec.js`, filtre `L5S-`, serveur simulé, Chromium : 32 réussis, 0 échec (`relu-b\pw.log`). Pour construire sous Windows, deux imports sans extension (`EcartsDevis`, `Journal`) ont été complétés en `.jsx` DANS LA COPIE seulement ; ils sont hors du périmètre.
- Mesures ajoutées par moi dans la copie (`relu-b\pw2.log`) : voir 161, 209 et 138.

Non joué : tests Django (pas de base ici ; lus seulement), les essais e2e qui demandent un vrai serveur, l'ERP d'essai. CI de la branche : `gh run list --branch suivi/groupe8-pr` n'a rien rendu, et aucune PR ouverte ne porte cette branche.

## Bloquants : aucun

## 1. A1 (D-SUIVI-29) : LEVÉ

- Serveur : `controle_listes.py::froid_avant_regle`. Lit la portée visible, filtre la société sur les notes et les étapes, ne sert AUCUN champ « raison », date nulle si le passage n'a pas laissé de trace.
- Test serveur (lu, non joué) : `tests_cockpit_echeance_traitee.py:769` `FroidAvantRegleTests` ; société `:830`, date de la règle `:813`, à part de « Sans suite » `:786`.
- Écran : `DetailControle.jsx:130` « Au Froid depuis avant la règle qui demande une raison. À lire seulement. » Tests joués : `ColonneSuivi.test.jsx:574` et `:599`, `ControleSuiviPanel.test.jsx:749-780`.
- Directeur et responsable : l'adresse est ouverte à tout rôle et bornée par la visibilité (`cadence_views.py::controle`). Réserve : aucun test ne joue les deux rôles nommément.
- Passages au Froid d'après la règle : la fiche et le geste groupé exigent une raison (`fiche_ecritures.py:761`, `fiche_bulk.py` `set_stage` par `parquer_lead`). Import, fusion de doublons et API publique : non vérifiés.

## 2. D-SUIVI-28 : TENU à l'écran, un jumeau oublié dans l'assistant

- Serveur : `suite_touche.py::est_appel_de_signal` et `cles_de_reponse` ; refus 409 par `geste_touche.py::refus_issue_obligatoire`.
- File, cockpit et fiche passent tous par `parcours.js::reponsesDeLEtape`, qui lit `suites.joint` servi : « Client joint » remplace « Fait ». Tests joués : `gestesLigne.test.jsx:48`, `parcours.test.jsx:292`, `RelanceEtapeRow.test.jsx:966`.
- Clavier : aucune touche seule ne clôt une étape. Geste groupé « Fait » : aucun trouvé dans `relances/`.
- CHEMIN RESTANT : `assistant_touches.py::_verifier_issue_appel` (l. 391) exempte encore toute cadence `generique`, alors que son commentaire dit « mêmes exceptions que `_marquer` ». L'assistant peut donc proposer « Fait » sans issue sur un des deux signaux ; le clic reçoit le 409, affiché comme un refus. Rien de faux n'est écrit. À corriger, non bloquant. Établi par lecture, non joué.
- « Annuler » : `cadence_touche.py::motif_non_annulable` n'a aucune règle liée à l'issue, et l'étape née de « joint » est retirée par l'annulation. Établi par lecture ; aucun test ne joue signal + « joint » + annuler.
- Écart de mots à faire trancher : la décision écrit « Proposition rouverte, appeler », devis modifié ; le code couvre « Proposition rouverte » et « Questionnaire complété », et laisse « devis modifié » libre. Les lectures de production (35 + 2) vont dans le sens du code ; ETAT.md:336 le note.

## 3. D-SUIVI-31 : TENU

- « Pas sur WhatsApp » : issue `non_joint`, aucune case « perdu », seulement sur un message (`parcours_suivi.json:40`). Test joué : `parcours.test.jsx:265-289`. « Numéro invalide » garde sa case.
- Anciennes notes : texte libre, affiché tel quel, aucune réécriture.
- Table figée (2b7123a93c) et déplacement de test (5665da91a5) dans des commits séparés.

## 4. Autres points

- Fichiers interdits : aucun des 17 commits n'en touche (`git show --name-only`, un par un). Ceux qui apparaissent dans le diff global viennent des fusions de main.
- Secrets, prénoms réels, noms de client dans les lignes ajoutées : rien trouvé.
- Aucun test touché affaibli, sauf la réserve de mesure sur 161 et 209 ci-dessous.

## 5. Tâches

| Tâche | Verdict | Ce qui manque |
|---|---|---|
| 138 | EN PARTIE | ERP d'essai. Mesures tenues : 64 px, 3 textes et 2 fonds au plus, 9 (cockpit) et 10 (relances) lignes entières à l'ouverture à 1440 x 900, sur données simulées. |
| 140 | EN PARTIE | ERP d'essai. |
| 142 | EN PARTIE | ERP d'essai. Le corps d'API identique est prouvé par `LigneSuivi.test.jsx:602`. |
| 145 | EN PARTIE | ERP d'essai. Clavier et « moins d'animations » prouvés par `RelancesDuJourWidget.file.test.jsx:706`. |
| 152 | EN PARTIE | ERP d'essai. Refus sous le champ prouvé par `gestesLigne.test.jsx:548-592`. |
| 161 | EN PARTIE | ERP d'essai. « Une valeur identique à la même hauteur dans les quatre cartes » : les CARTES font toutes 224 px, mais les NOMBRES font 63, 41, 41 et 41 px (58 px de police contre 38). L'e2e n'affirme que les cartes et cite les nombres dans son message. À corriger, ou à faire préciser. |
| 164 | EN PARTIE | ERP d'essai. |
| 173 | EN PARTIE | ERP d'essai. |
| 181 | EN PARTIE | ERP d'essai et capture en noir et blanc. Un doré au plus, or distinct du rouge et cadre du clavier : prouvés. |
| 182 | PROUVÉ | node test et e2e dans les deux thèmes. |
| 184 | PROUVÉ | La réserve d'avant (compte sans nom) est levée : `CompteSuivi.test.jsx:60`. |
| 208 | PROUVÉ | La réserve d'avant est levée : six gestes et nom arabe tiennent à 400 et 358 px. |
| 209 | EN PARTIE | « En chargement, la hauteur est celle du bloc plein » : faux dès que la phrase de suite s'affiche. Mesuré : attente 310 px, bloc réel 352 px, soit un saut de 42 px. L'e2e masque cette phrase avant de mesurer. Les autres états sont prouvés. |
| 213 | EN PARTIE | ERP d'essai, captures à côté de la maquette et de « Aujourd'hui » de Chantiers. |
| 288 | EN PARTIE | ERP d'essai, captures jugées des deux thèmes. Contraste prouvé à 1440, 1279 et 390. |

NON PROUVÉ : aucune.

## OPTIONNEL

- Ajouter un test signal + « joint » + annuler, et un test du contrôle joué par un directeur puis par un responsable.
