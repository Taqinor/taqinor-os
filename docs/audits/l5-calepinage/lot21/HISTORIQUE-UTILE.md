> **Relu par l'orchestrateur sortant (06/12) — trois corrections à ce rapport de fouille :**
> 1. Le coût de session A ÉTÉ mesuré et dit à Reda : 656 $ à la fusion du lot 19, 783 $ à celle du lot 20 (`cout_session.py`).
> 2. `MODULE_BUDGET_KB` à 201 venait d'une réponse de Reda (D-ACAL-177, « regeler au poids mesuré ») ; il vaut 202 depuis D-ACAL-209.
> 3. Les goldens de `lot21/coupures-goldens` ONT été passés sous Linux par la lane : 2 rouges identiques avec et sans le changement
>    (cause non établie, rien recapturé) ; aucun passage Django complet. Le reste du rapport vient du transcript, non revérifié.

# Historique utile de la session « go L5 calepinage » (lots 11 à 21) — ce qui n'est PAS déjà dans la note

Lecture seule du transcript `C:/Users/kasri/.claude/projects/C--dev-taqinor-os--claude-worktrees-calepinage-l5-lot-11-22be67/4def5257-5372-49a7-8b75-a05e7cce73a3.jsonl`.
Ancres : `L<n>` = numéro de ligne (en partant de 0) du transcript ; `compaction` = résumé de compaction (cité par sa phrase) ; `rapport L<n>` = retour d'un sous-agent à cette ligne.
Déjà transmis, donc NON repris : `REPRENDRE-ICI.md`, `brief-commun.md`, le dossier `origin/dev-lot22:docs/audits/l5-calepinage/lot22/` (dont `reponses-fondateur-0612.md`, `restes-critiques-lot21.md`, `missions-R40-suite.md`, `inventaire-preuves-dues.md`).
Aucun montant, aucun nom de client, aucun secret. Rien n'a été relancé : tout vient de la lecture du transcript, sauf les points marqués « vérifié ».

## 1. Tâches inachevées, défauts et promesses non tenues (absents du dossier lot22 sauf mention)

- Fiche du module 715 W (produit 1165, Imp 17,63 A / Isc 18,64 A) corrigée sur la pile de revue SEULEMENT ; la production n'a pas été touchée (règle « Never production »). Promesse : en parler à Reda. Preuve : compaction « Fiche 715 W corrected on the review stack only ». Aucune trace dans lot22.
- Le script de déploiement affiche un « ECHEC » faux ; jamais corrigé ni qualifié. Preuve : compaction « deploy-script false « ECHEC » » (3 résumés). Aucune trace dans lot22.
- ACAL1720 « Retirer un panneau » : jamais livrée ; la question « retire un panneau ou re-pave » était posée (compaction « ACAL1720 never delivered; needs product decision »). La réponse n°6 du 06/12 (garder les places) ne tranche que la place du geste, pas ce qu'il fait. Absent de lot22.
- ACAL1749(b) (seuil de coordonnées absurdes à l'import) : décision jamais prise. ACAL1235 et ACAL2025 (réécriture de la clause du plan), ACAL1980 (formulation) : aucune trace lot22 pour 1235 et 2025.
- ACAL1293 : 36 contrôles contre un plafond de 33 ; le fondateur devait dire quels contrôles replier (bouton « nord » de la carte, « En savoir plus » de la bannière, un outil de carte non identifié). Compaction « ACAL1293 (36 controls vs 33…) ».
- ACAL1721 : nom de bloc MODULE contre MODULE_POSE, non tranché (compaction « ACAL1721 block name MODULE vs MODULE_POSE »).
- ACAL1802 / 1804 / 1941 (couleur de tuile choisie, ombre de barre d'outils, police de bouton) : texte de la tâche contre la maquette v2, non tranché ; ACAL1285 et ACAL1312 jugées périmées par la maquette v2 (1312 à clore au profit de 1835).
- Défauts relevés par les relecteurs et JAMAIS affectés à une lane (compaction « Known defects not yet assigned ») :
  - `rapport/systeme.py` : la fiche du 2e module manque à l'annexe (contrat `calepinage_equipements.json`) ;
  - `temperatures_site` dit « non connues » alors que la source est tmy ;
  - la phrase du registre `production.ecart_pvgis` affirme « mêmes pertes totales » sans condition (rapport L21915) ;
  - `chaine_pertes.py` l. 957 : la note de troncature annonce une moyenne alors que les énergies sont sommées (rapport L22249) ;
  - le CSV « pas jour » reste nommé « horaire » (rapport L22249) ;
  - `affichageErp.ts::texteTotalProduction` : le Total ajoute « simulation (écart …) », la carte Recommandation non (rapport L22249) ;
  - `diodes.py::appliquer` : une chaîne entièrement équipée est listée dans `chaines_non_affinees` avec un faux motif (« bandes en nombre inégal ») ;
  - contrat `exemple_vide` : « le déséquilibre est publié » sans valeur ; cercle « Sens de pose » au-dessus du pli à 900 px non vérifié ; hauteur de squelette 720 px estimée.
- Défauts des relecteurs à ne pas perdre (petits, tous « optionnels » dans leurs rapports) :
  - « est OMIS » (jargon interne) dans `vieillissement.py` l. 206 et 233, sur la carte production (rapport L3267) ;
  - `SchemaUnifilairePanel.jsx` titre encore « Fiche technique incomplète » (rapport L20926) ;
  - l'avertissement d'ACAL1911 montre le code brut « autoconso » / « backup » (rapport L21486) ;
  - ACAL834 imprime la source brute « calculee » et une date ISO, et n'imprime pas `volumes.warnings` (rapport L34866, L36161) ;
  - ACAL811 dit « fiche non saisie » quand seules les limites de tension manquent ; la ligne « MPPT non vérifié » s'affiche en vert (rapport L34866, L36161) ;
  - ACAL667 ignore `temperature_c` envoyée sans `eclairement_w_m2` (rapport L36161) ;
  - `usePhotosReleve.deposer` et `PhotoSiteCalage.jsx` l. 165-166 montrent encore la clé brute dans « Photo refusée (champ : …) » (rapport L14625) ;
  - le refus d'une remise non approuvée rend 400 et non 409 ; commentaire de `partiesClient.jsx` l. 188-192 faux (« réutilisé ») (rapport L29656) ;
  - écran du calepinage vide : « 6744 kWh par an » avec 0 panneau, origine non vérifiée (rapport L11445) ;
  - bande de brouillon qui reste après « Enregistrer » (rapport L2177) ;
  - bulle « ? » collée au bord, correctif proposé `collisionPadding={16}` dans `Pourquoi.jsx` (rapport L16198) ;
  - toast « Imagerie satellite indisponible » coupé à 474 px (rapport L28685) ;
  - `_DOCUMENT_MOTEUR` (`views/moteur.py`) ne déclare pas `affectations` (rapport L2791).
- Question du fondateur restée sans réponse dans toute la session : faut-il lister les chaînes du chantier par numéro (Chaîne 1, 2…) ou dans l'ordre des modules du dessin (rapport L29125) ? L'orchestrateur a pris « numérique » seul (voir section 5).
- Question posée plusieurs fois, jamais répondue : retirer aussi les 13 anciennes coupures datées et le marqueur de migration 0164 `regles_pdf_historique_lot10` (compaction « asked repeatedly, unanswered »). La coupure n°13 « garder la date pour l'existant » est dans la note ; le marqueur 0164 ne l'est pas.
- Test de harnais fragile hors périmètre : `frontend/src/test/toitureDesignHarness.jsx::installerHooksCalepinage` utilise `vi.clearAllMocks` (garde les mocks à usage unique non consommés, donc un test qui échoue casse le suivant) ; passer à `vi.resetAllMocks` demande de vérifier toutes les suites qui utilisent le harnais (rapport L26642). Absent de lot22.
- `D-ACAL-194` manquait dans `decisions.yml` à un moment (rapport L31580) ; le dossier lot22 le cite maintenant, donc probablement réglé : vérifier.
- Défauts « lane 2 pans » : la lane pompage-pdf n'a pas joué le mode « standard » contre « pluriannuelle » (un seul réglage société, pas de bouton) (rapport L5579).

## 2. Demandes et préférences du fondateur, mot pour mot (hors note et hors reponses-fondateur-0612)

- « always have 8 lanes runing, and other lanes waiting as soon as a lane free up you add one more » (compaction, L6639), repris par « and why there are not 8 lanes working now? » : le fondateur compte les agents ; il s'est plaint quand il en restait moins de 8.
- « forget about disk cleanup it is done by another session » : ne PAS toucher au nettoyage de disque.
- « oui supprime les anciennes copies propres et fusionnées » (L9329) : autorisation de supprimer les worktrees propres ET déjà fusionnés, pas les autres.
- « Continue les relecteurs » (L24445) ; « start docker and continue » (L26693) : Docker ne se relance que sur son ordre.
- « ask me interactive questions, and ll the questions you have for this L5 calpinage session » (L26819) : questions par l'outil interactif, option recommandée en premier, jamais une liste dans un rapport.
- « oui je veuuuuux changer les chifres vues par les clients » : accord explicite pour que les chiffres vus par les clients changent (niveau 15).
- « masque le bouton Enregistrer tant que rien n'a changé » (L11756) ; « garde la maquette pour les deux » (L12232).
- « j'ai pas du tout de probleme que les devis envoyer change » (L13250), puis « Partout, à partir de maintenant » (L13268) : c'est la source de D-ACAL-181 ; elle remplace la règle « un devis envoyé garde ce que le client a reçu » SAUF pour les devis signés électroniquement (compaction : « NOT covered: electronically signed quotes »).
- « keep talking to it until it says nothing is missing » ; « then close » ; « and look carefully on what history you have that might help it » (L37611, L37621, L37638) : la session ne se ferme qu'après que la nouvelle session dise « rien ».
- Règle permanente citée en compaction : « Measure the session cost with cout_session.py at the merge and report it » (commande : `python .claude/skills/go-deep/outils/cout_session.py "<transcript>"`). Jamais exécutée à ma connaissance : à faire au merge.
- Règle permanente : « Review stack data is confidential: no amounts and no client names in reports. Never production. »
- Plafonds de poids : sa première consigne était « les budgets ne peuvent que baisser » ; il a quand même accepté 201 puis 202 (D-ACAL-209 pour 202). Tout nouveau relèvement doit donc être une question à part.

## 3. Pièges et parade trouvée

- Le classifieur du mode auto REFUSE les éditions de `decisions.yml` qui étendent une décision du fondateur (« Undermining Oversight »). Parade : poser la question à Reda, faire écrire la réponse par une lane docs (compaction « Classifier denied editing decisions.yml to extend D-ACAL-179 »). Conséquence : ACAL1283 n'est cochable que si D-ACAL-179 est étendue.
- `isolation: worktree` échoue quand le disque est plein. Parade : lancer les lanes SANS isolation dans des worktrees existants (`agent-a38c188682202e30f`, `agent-a76e30b02293c62bb`, `agent-ad1340d6eebbc2d52`, `agent-aa43c6c20f51c1e10`) avec `git fetch origin <base> && git checkout -B lotNN/<lane> origin/<base>`. Le harnais refuse un Edit dans un autre worktree.
- `git fetch -q origin` échoue (« incorrect old value ») sur des références sans rapport. Parade : `git fetch -q origin <branche>` puis `git merge FETCH_HEAD`, une référence à la fois.
- Un agent qui attend la CI rend la main trop tôt ou se re-notifie sur un vitest bloqué. Parade : ouvrir la PR et laisser la CI trancher ; TaskStop ; vitest en `--reporter=dot` au premier plan ; aucun processus d'arrière-plan laissé vivant ; lane neuve sur la branche d'une lane lourde.
- Chaque push annule la CI en cours : grouper les pliages, ne rien pousser tant qu'une PR est verte ou en file.
- Éjection de la file de fusion pour `merge_conflict` : appliquer la recette CODEMAP dans un worktree détaché neuf `niv15-fusion` (`git checkout --detach origin/<branche>; git fetch origin main; git merge --no-ff FETCH_HEAD; git checkout --theirs docs/CODEMAP.md; python scripts/codemap_fingerprint.py --write; commit; push origin HEAD:<branche>`), jamais dans `dev-niveau15` local (il porte un commit TEMPORAIRE non poussé dans `agent-a4d199a69be3090ec`).
- Une ligne « stored: » dans la sortie de `codemap_fingerprint.py --check` signifie DÉSACCORD, pas succès.
- Golden `ToitureDesign.golden.test.jsx` : tout intervalle ≥ 1000 ms armé dans le golden fait échouer la CI par minutage (cause d'une éjection de file) ; ne jamais recapturer sous Windows.
- Sous CI les tests d'`apps/web` tournent par défaut en environnement node : un test qui touche `document` exige `// @vitest-environment jsdom` (cas `variantCardsPV64.test.ts`).
- Supprimer les workflows temporaires `zz-scratch-*` avant d'ouvrir une PR (celui du niveau 15 : `zz-scratch-preuve-niveau15`).
- bandit B324 sur `sha1` : l'expression `s/\bsha1\b/sha256/g` est nécessaire à cause de `from hashlib import sha1` ; `check_seuils_electriques` surveille `_PAS_TITRE` ; la garde MB3 de `mobile-foundation.test.mjs` a dû accepter `auto`.
- `check_tests_source_regex.py` : lire le code de sortie et le compte d'ECHEC, pas la fin de la sortie.
- Chaînes `&&` : un `&&` saute le push quand une étape précédente renvoie non nul sans bruit ; les heredocs python abîment les antislashs ; `MSYS_NO_PATHCONV=1` avant tout `docker` sous Git Bash ; `python -I` ignore `PYTHONIOENCODING` (écrire dans un fichier utf-8).
- Pile de revue : `rebatir.sh` tue les relecteurs en cours (T3/T4 perdus) et dure longtemps ; un lead n'accepte qu'un calepinage ouvert (409) ; un seul relecteur à la fois pour une simulation et un seul pour écrire les réglages société ; capacité relevée dans `commun.sh` (sauvegarde `commun.sh.avant-capacite` : django `--memory 3000m --workers 4 --threads 2`, celery `--concurrency=2 --max-tasks-per-child=1`) ; les 403 en console viennent d'une fausse clé de carte.
- Relance de Docker bloqué : tuer les processus Docker, `wsl --shutdown`, relancer Docker Desktop, `bash lancer.sh` (seulement après « start docker and continue »).
- Les relecteurs écrivent seulement dans leur dossier `tmp/preuves/R<n>/` : R32 a écrit dans R28 ; une lane a réutilisé un `ed.py` périmé du scratchpad partagé (annulé avant commit).
- Sur-déclarations typiques des relecteurs (le vérificateur est obligatoire) : mauvais bouton, id d'objet égal au numéro de tâche, preuve DOM seule, clause non jouée, captures identiques, fichiers `.out` manquants (calepinages 64, 61, 46, 25 `pret=true` impossibles à juger, rapport L25809). Faux défauts attrapés : ACAL496/506, 547, 515.
- Le premier relecteur peut capturer la mauvaise étape : ACAL686_01 invalide (rapport L25100). Ne pas s'y fier.
- Recette de recapture Linux des goldens (aussi dans `lot20/inventaire-coupures.md`) : image `l5t-django:t0`, Postgres jetable sur son réseau restauré depuis `test_erp_db_base.dump` (24 migrations plus récentes appliquées par `--keepdb`, rapport L31580), ne PAS charger `l5t.env` (reprendre l'environnement du job backend de `ci.yml`), installer `requirements-dev` d'abord (freezegun, factory_boy), première migration `--keepdb` environ 30 min (lancer une fois en arrière-plan), variables `UPDATE_GOLDEN=1` et `SPLIT_GOLDEN_CAPTURE=1`, ne garder que les fichiers concernés.
- Mesure de CI : le plafond du module calepinage est mesuré à 201,70 Ko par la CI ; le global 4210 Ko a monté sans cause trouvée (rapport L22877).
- Machine : 4 cœurs saturés, 13 Go de disque libres : une seule session lourde à la fois.

## 4. Recettes qui ont marché

- Cochage : script `C:/Users/kasri/AppData/Local/Temp/claude/s/764214623776/scratchpad/cocher06.py <sha> <étiquette> "<phrase>" ACALxxxx=<trace>.md …` (passer TOUS les ids de l'enregistrement à chaque appel ; il reconstruit `docs/audits/acceptation/ACAL/2026-12-05-2a28c75b2.md/.results.json` et ne coche que les nouveaux). Timeout ≥ 400000 ms. Ne cocher que ce qu'un vérificateur opus/high liste « COCHABLE sans réserve ».
- Gardes hôte avec `PYTHONIOENCODING=utf-8` : `check_forme_code.py --base origin/main`, `check_tests_source_regex.py`, `check_test_placement.py --base origin/main`, `check_acceptation.py --base origin/main`, `check_decisions.py`, `codemap_fingerprint.py --check`, flake8 `--max-line-length=120` ; eslint par `cd C:/dev/taqinor-os/frontend && node node_modules/eslint/bin/eslint.js --no-warn-ignored <chemins absolus>`.
- vitest local : jonction temporaire `frontend/node_modules` vers `C:\dev\taqinor-os\frontend\node_modules`, à supprimer ensuite.
- CI : `gh pr checks <n> --repo Taqinor/taqinor-os` ; journal d'un job : `gh api repos/Taqinor/taqinor-os/actions/jobs/<id>/logs` ; fusion : `gh pr merge <n> --repo Taqinor/taqinor-os --auto --merge` (met en file si verte) ; état de file par graphql `mergeQueueEntry` ; Auto-fix par `mcp__ccd_pr__set_monitor` (auto_fix et address_comments vrais). Les commentaires du bot Cloudflare ne demandent rien.
- Réservations du plan : `python scripts/plan_claims.py claim|release --owner Reda_Laptop/dev-lotNN` (claims `app:calepinage` et `file:docs/plans/PLAN_AUDIT_CALEPINAGE.md`), à libérer après le merge.
- Réponse au rouge de PR #1613 : 16 tests rouges venaient de `brouillonServeur.js::formeComparable` qui ignore `result` (voulu, lot 18) ; les tests simulaient une modification par `result:{panels:N}`, remplacé par `neededAuto:false, neededPanels:N` ; un test attendait mal un import (ACAL631).
- Lecture seule d'une pile avec un script GET : `C:/Users/kasri/AppData/Local/Temp/claude/s/764214623776/scratchpad/ecart/lit.mjs`.

## 5. Décisions prises par l'orchestrateur seul, non confirmées par le fondateur

- Ordre des chaînes trié numériquement (la question de l'ordre listé au chantier est restée sans réponse, rapport L29125).
- Renommage `_perte_systeme` ; passage sha1 vers sha256 dans `mise_en_page.py` ; annulation du pliage du niveau 15 (commit 41da3b163) puis rétablissement de `REGLES_COURANTES = 15` par la fusion de main.
- Tests déplacés ou réécrits pour passer (liste dans les commits du pliage) : `variantCardsPV64.test.ts` (jsdom), tests de `ToitureDesign.calepinage.test.jsx` (fausses modifications), `ToitureDesign.golden.test.jsx` (intervalles). À relire avec l'oeil « test affaibli ? ».
- `MODULE_BUDGET_KB` relevé 125 vers 201 par l'orchestrateur ; le fondateur n'a tranché que 202 (D-ACAL-209) le 06/12.
- Réarmement de l'auto-merge après éjection de file, malgré la consigne « stop at the merge » du moniteur CI.
- Conseil donné d'attendre le lot 18 avant de déployer.
- Migration 0165 : laisse les niveaux 1 à 13 et les devis signés électroniquement intacts. C'est un choix de la lane, que le fondateur a confirmé par « Oui, garde-la ainsi » (L26793) ; mais « garde-la ainsi » ne couvre pas l'essai à blanc du 06/12 (4 devis instables).
- ACAL1933, 1674, 1914 : le relecteur les a rendues NON-JOUEE (partielles, rapport L5579) ; je n'ai pas vérifié si un rejeu a suivi. Ne pas les cocher sans rejeu.
- D-ACAL-194 attribué à la décision des coupures ; la constante de la lane A1 s'appelle en réalité `RETRAIT_COUPURES_LOT21_LE` (vérifié : commit `4ccda274f`), pas `RETRAIT_COUPURES_SCHEMA_LE` comme proposé dans le résumé. Sa valeur provisoire n'est pas alignée sur la vraie date de mise en production (à fixer au déploiement).

## 6. Chiffres vus par les clients qui ont bougé (lots 11 à 21), au-delà de la note

- Lot 13 : débit de pompe agricole en m3/jour, mise en page d'une page, colonne d'ombrage en pourcent, formulations du rapport, titres des schémas unifilaires.
- Lot 17 : ombrage fin sur les études neuves, outil de toiture public.
- Lot 18 : seul le compte « Production visée » à l'écran.
- Lot 20 : coupures retirées (donc un devis envoyé non signé électroniquement reçoit les nouvelles phrases du PDF), économie unique, « barème national », classification par rôle, taille de champ propre à chaque option.
- Lot 21 : diodes environ +1,4 % de production (dans la note) ; onduleur de la copie repris (réponses 8 et 9 du 06/12 : il faut l'annoncer avant la génération).
- Niveau 15 : simulation du plan par défaut pour un lead sans toit ; orientation sol / carport / façade lue telle que saisie (180 = sud). Vingt et un goldens de conception recapturés sous Linux (commit `0a57ce189`), huit `accepte_signe__*.json` et cinq digests `split_pv_comportement.json` aussi.
- Coupure n°11 (inclinaison 30° vers 20°) : change un chiffre client ; décision NON prise ; ses 9 fichiers sont hors de toute branche (voir section 7).
- Épingles `family/tilt/azimuth/margin` gardées sur toit plat : peut changer le nombre de panneaux d'un pan neuf (dans lot22, mais à dire en tête du rapport de la lane).

## 7. Branches, worktrees, conteneurs, stashes, fichiers laissés

Vérifié le 06/12 par commande (`git ls-remote`, `git stash list`, `docker ps -a`).
- `origin/lot21/coupures-goldens` EXISTE maintenant, tête `b93e2e1dc` (« le test du retrait à son propre instant envoie avant la coupure #4 »), au-dessus de `4ccda274f`, `36b02ce00`, `fa5ba74c4`. Le test jugé faux par le critique est donc corrigé par `b93e2e1dc`. Le diff contre `origin/dev-lot21` ne contient aucun des 9 fichiers de la coupure n°11 (vérifié par `git diff --name-only`). Les goldens de cette branche ne sont pas dits vérifiés sous Linux : le rapport final de la lane n'est pas dans ce que j'ai lu.
- Stash `stash@{0}: On lot21/coupures-goldens: lot21-coupure11-a054` : les 9 fichiers de la coupure n°11. Ne pas faire pop ni drop sans décision du fondateur. Copie hors dépôt : `C:/Users/kasri/AppData/Local/Temp/claude/s/764214623776/scratchpad/coupure11-non-commite.patch` (le scratchpad peut être vidé : ne comptez pas dessus). Les stashs `@{1}` et suivants sont d'autres sessions.
- Conteneurs `l5cg-*` : absents (supprimés par la lane, vérifié). Restent `l5t-celery`, `l5t-django`, `l5t-minio`, `l5t-db`, `l5t-redis` (pile de revue) ; les `essai15b-*` du pair n'apparaissent pas dans `docker ps -a` à l'instant (le clone jetable `essai_niveau15b` est peut-être terminé : demander au pair).
- Branches abandonnées ou écartées : `lot21/coupures-restantes` (abandon : elle utilise `RETRAIT_COUPURES_LE`, donc toucherait un devis signé après le 06/12) et `lot21/simulation-vitesse-2` (écartée), toutes deux sur origin.
- État de la pile de revue (`C:/dev/taqinor-pile-revue`) laissé par les relecteurs (réponse de l'orchestrateur au pair, L37589) : `pompage_dernier` du calepinage 500 écrasé par R34 (non restaurable) ; calepinages 513 et 516 avec des surfaces parasites que R35 n'a pas pu supprimer ; produit 1113 dont le prix de vente a été modifié puis remis à zéro quatre fois par R37 (seuls `lock_version` et la date diffèrent) ; système de fixation 21 créé puis supprimé par R35 ; objets d'essai : leads 1776 à 1793, visites 4 à 6, calepinages 502 à 520, devis brouillons 706 et 707 ; `zones_types` de la société lu à `{}` ; R36 déclare ses réglages restaurés (non revérifié). Pièces de preuve hors dépôt sous `C:/dev/taqinor-pile-revue/tmp/preuves/` (dossiers R1 à R38, P1 à P48, T1 à T7, C1, C2, L9, RJc, RJd) : les traces les citent par chemin ; ne pas vider ce dossier en rebâtissant.
- Convention de l'enregistrement d'acceptation (L37589) : `2a28c75b2` est le commit de dépôt « Merge remote-tracking branch 'origin/main' into dev-lot11 » à l'ouverture du 05/12, ni la tête prouvée ni le code servi ; le code servi est noté en tête de chaque trace (lots 12-17 puis `code-555d628df`). Pour le 06/12 le conseil est de prendre le SHA de main servi après rebâtissement.
- Worktrees : 154 entrées dans `git worktree list` ; `agent-a054b610c0d5aab38` (lane coupures-goldens, branche locale `lot21/coupures-goldens`) et `agent-a4d199a69be3090ec` (porte `dev-niveau15` local avec un commit TEMPORAIRE non poussé : ne jamais y fusionner) sont à ne pas supprimer à la légère. Le fondateur a autorisé de supprimer seulement les copies « propres et fusionnées » (L9329).
- Fichiers locaux non versionnés connus : `lot20/liste-niveaux-1-13.md`, traces R27 à R30, `lot20/critique-finale.md` ont été notés « uncommitted » à un moment (compaction « uncommitted there ») ; l'état actuel du worktree est propre (`git status` initial), donc probablement commités depuis ; non revérifié fichier par fichier.
- Réservation de plan : le pair tient `Reda_Laptop/dev-lot22` ; ne rien cocher ni écrire dans `docs/plans/PLAN_AUDIT_CALEPINAGE.md` ni `docs/audits/decisions.yml` depuis la session fermée (engagement donné au pair, L37589).

## Ce que je n'ai PAS couvert

- Les 214 retours de sous-agents n'ont été lus que par leurs sections « non vérifié / optionnel / non couvert » (extraction par mots-clés) ; les retours qui n'ont pas de telle section ne sont pas lus.
- Les messages de l'assistant longs (`c_assist.txt`) et l'analyse des erreurs répétées n'ont pas été faites.
- Je n'ai pas relu le dossier lot22 en entier (seulement `restes-critiques-lot21.md`, `reponses-fondateur-0612.md` et une recherche par mots-clés sur tous les fichiers) : un point classé « absent de lot22 » l'est seulement au sens d'une recherche textuelle sur son numéro ou sa phrase.
- Rien n'a été exécuté dans le produit ; aucun test ; les états de branche et de conteneurs sont vérifiés, le reste est tiré du transcript.
