# L5 CRM, partie 2 : le suivi commercial — où en est la campagne

Dernière mise à jour : 27/12/2026. Branche des notes : `claude/l5-crm-suivi-notes` (aucune PR, aucun code touché).
Une session neuve reprend par ce fichier, puis lit les fichiers qu'il nomme.

## Fait

| Étape | Fichier | État |
|---|---|---|
| Comprendre | `comprendre/01` à `06`, `lecture_prod_suivi*.py` | fait (code, écrans, production en lecture seule, écrans réels avec le compte Directeur, gestes comptés, douze questions tranchées dans le code) |
| Frontière | `FRONTIERE.md` | accord de la session « Fiche et liste leads CRM » ; demandes D1 à D18 |
| Recherche | `recherche/` (R1-R7, Z1-Z13), `recherche/ROUNDS.md` | sept rounds, arrêt décidé ; trois recontrôles par agents neufs (Z1, Z5, Z10) |
| Synthèse | `SYNTHESE.md` version 4 | 79 exigences (53 fermes, 26 probables), six questions pour le fondateur |
| Contre-lecture | `CONTRE-LECTURE-FINALE.md` | 33 défauts, tous traités dans la version 4 |
| Standards | `STANDARDS-SUIVI.md` | S-01 à S-55 repris de la session fiche ; SS-01 à SS-15 ; C-01 à C-11 acceptées par elle |
| Maquette | `maquette/maquette-suivi.html`, `CHOIX-PRIS.md`, `EXIGENCES-MONTREES.md`, `VERDICT.md` | dessinée, jugée par un second agent (44 tenues, 28 en partie, 0 non tenue, 7 hors maquette) ; dix corrections en cours |
| Tâches | `TACHES.md` | en cours d'écriture |

## À faire, dans l'ordre

1. Relire la maquette corrigée et le cahier des tâches ; les faire contre-lire.
2. Poser au fondateur, EN UNE FOIS avec l'outil de question : les six questions de `SYNTHESE.md` section 6, le choix
   « deux gestes ou quatre gestes », et lui redire les trois consignes relayées (`DEMANDES-RELAYEES.md`).
3. Réserver le plan (`python scripts/plan_claims.py claim`) quand les tâches entrent dans un plan propriétaire.
4. Démarrer deux sessions cloud en Opus (une file serveur, une file écran), fichiers disjoints, une branche chacune,
   la frontière donnée mot pour mot, réveil toutes les 30 minutes. Cette session ne lance aucun agent pour coder.
5. Une PR par lot, la CI juge, `gh pr merge --auto --merge`. Tout lot d'écran est jugé sur l'ERP d'essai avant fusion.
6. À chaque fusion : bilan, coût (`.claude/skills/go-deep/outils/cout_session.py`), dire à la session calepinage quel
   lot attend le déploiement, une ligne pour la commerciale. Cette campagne ne déploie jamais.

## En attente chez d'autres

- Session « Fiche et liste leads CRM » : réponse aux demandes D8 à D14 et au paramètre d'adresse
  (`?lead=<id>&file=suivi&etape=<id>`). Je lui dois les noms exacts des sélecteurs et services pour D1, D2, D5.
- PR #1752 (campagne « Prise en main ») : gèle `models.py`, `views.py`, la fiche et 13 entrées de la table golden.

## Ce qui reste non vérifié

- Les écrans réels n'ont été vus qu'avec le compte Directeur : la lecture du mot de passe des autres comptes d'essai
  par une commande a été refusée par le garde-fou, et je ne l'ai pas contournée. La revue par rôle reste à faire.
- Aucun outil concurrent n'a été essayé ; la comparaison à l'œil avec des écrans de référence n'a pas été faite.
- Vrai téléphone, lecteur d'écran, annulation sur 24 h, vitesse sur 393 lignes.
- En production : l'écart entre 25 et 2 fiches sans suite ; le nombre de numéros invalides (non comptable par
  l'issue) ; l'origine des 100 appels sans issue.
- Le nouveau lead créé sur l'ERP d'essai (id 2308, nom d'essai) n'a reçu aucune étape : pas de planificateur là-bas.

## Coût

27/12, avant la maquette : 94 $ au tarif de l'API (orchestrateur 23 $, 25 agents 71 $ dont 8 $ pour la passe Fable).
Passes Fable utilisées : 1 sur 3 (contre-lecture finale de la synthèse : 4 défauts bloquants, 3 questions qui
rouvraient des décisions déjà prises).

## Mise à jour du 27/12 (après-midi)

- Le fondateur a vu la première maquette (« peut être beaucoup plus jolie »), puis la version redessinée dans le style
  maison (jetons communs `docs/audits/l5-crm-commun/jetons-maquette.css`, branche de la session fiche) : « much better ».
  Recherche de beauté : `recherche/B1`, `B2` ; critique : `maquette/CRITIQUE-BEAUTE.md`. Verdict côte à côte en cours
  (`maquette/VERDICT-BEAUTE.md`).
- Cahier des tâches contre-lu : 65 lots, 200 tâches (`TACHES.md`, section H). À METTRE À JOUR : les lots d'écran
  décrivent encore l'ancien dessin (contrôle et équipe au-dessus de la file, couleurs de `tokens.css`).
- Réponse du fondateur (donnée à la session fiche) : « joint » compte la visite acceptée, un seul nombre partout (Q3
  close ; SS18 porte la définition unique).
- PR 1752 fusionnée le 27/12 à 10:15 UTC : les 22 lots qu'elle retenait sont libres.
- Deux sessions cloud demandées par le fondateur : file serveur (SS01 à SS05), file écran (SE01 à SE04, SE06).
- Réservations prises (`plan_claims.py`, propriétaire `Reda_Laptop/l5-crm-suivi`, à renouveler toutes les 6 h).
- Questions encore à poser au fondateur : Q1, Q2, Q4, Q5, Q6, deux ou quatre gestes, seuil du retard fort
  (5 jours ouvrés), raisons de « Froid », motifs de « Perdue », qui compte comme recrue.
- Promis à la session fiche (son lot S25 l'attend) : `retard_max_par_lead(lead_ids, company, today) -> dict[int, int]`
  dans `crm/cadence_selectors.py` (une requête groupée, jours ouvrés, congés retirés, fiche sans retard absente du
  dictionnaire). À AJOUTER au cahier avec le lot SS09.

## Point de reprise du 28/12/2026, 21 h 45 UTC (arrêt demandé : quota de la semaine presque épuisé)

**Sur main, non déployées** : PR 1807 (54c3bb6782, écran groupe 4) et PR 1808 (6a781f1fb5, serveur groupe 3a), relues
après fusion. Déployées le 28/12 à 17 h 51 UTC : PR 1802 et 1804.

**PR 1810, la refonte de la file en plein écran** (`suivi/groupe-ecran-3b`, tête 6cc79d87bd) : ouverte, 15 contrôles
verts, SANS fusion automatique. Il manque UNE chose avant `gh pr merge 1810 --auto --merge` : mon jugement sur l'ERP
d'essai de cette tête (demander le tour au calepinage, `livrer.sh origin/suivi/groupe-ecran-3b`, juger en thème
clair ET sombre à 1440, 1279 et 390 : file, ligne ouverte, cockpit, cockpit d'équipe). Déjà jugé : la tête
16e5c95354 par moi (clair bon, sombre bloquant, corrigé depuis), la tête 5a77256ce6 par un relecteur neuf de la
session écran (aucun défaut bloquant, mais pas sur l'ERP d'essai). La fiche a relu ses trois fichiers (« relu »).
Réserve : 35 couleurs de la coque claire en `rgb()` contournent l'intention du test de la fiche
(`LeadCardFeuilleStyle.test.mjs`) : à passer en jetons quand `design/tokens.css` exposera les valeurs claires.
La PR de la fiche (liste + son serveur 04) fusionnera la 1810.

**Serveur 3b : pas de PR.** Formes sur `suivi/groupe3b-formes` (6394e25d0a). Le reste devait être sauvegardé sur
`suivi/groupe3b` (ordre donné à 21 h 33 ; tête NON confirmée à l'heure où j'écris : lire la session serveur
`session_011QAencTPhg2GG8rAVFcLyy`). Annoncé fait, non relu par moi : L5S-070, 071, 073, 074, 075, 076, 202, 203,
262 (champ), 266, 268, 269, 238 ; partiel : 267 ; en cours : 271, 273, 274, 275, 277, 278 ; sorti : 072
(`devis_montant`, demander à ventes un sélecteur « montant TTC seul » qui ne cite pas `etude_params`) ; à part : 276.
ÉCART À LEVER avant toute PR : le gel à blanc de la fiche sur 6394e25d0a trouve 12 valeurs de `motif` changées au
lieu des 7 annoncées ; obtenir les deux listes et les confronter. La fiche posera alors son commit de régénération
sur `l5-crm-fiche/golden-suivi-3b`.

**Écran, groupe 5** : rien de commencé ; tâches L5S-279 à 287 ; L5S-265 attend la ligne `note` de `crmApi.js` (fiche).

**Après la fusion du serveur 04 de la fiche** : brancher `retirer_premier_contact_annule` dans notre « Annuler »
(L5S-264) et servir `libelle_raison_froid` (L5S-270).

**Questions ouvertes pour Reda** : ses 9 fiches (compte D) vont-elles aussi au compte A ; puis-je régénérer moi-même
les fichiers de gel de la fiche qui photographient nos routes ; un collègue peut-il annuler le geste d'une autre
commerciale (L5S-268 fige l'état actuel) ; thème sombre : notre coque reste claire, la liste de la fiche suit le
thème.

**Cahier** : 287 tâches, 105 cochées. Rien n'est en ligne tant que le calepinage ou Reda n'a pas déployé.

**Mise à jour 21 h 50 UTC** : PR 1810 JUGÉE BONNE par moi sur l'ERP d'essai (code servi 6cc79d87b, Directeur) :
thème sombre à 1440 et 390 (coque claire, aucun texte sous 4,5 mesuré sur la file), cockpit à 1440, file à 1279 en
clair avec une ligne ouverte (bleu nuit), aucun défilement de côté, ni « touche » ni « cadence ». Non jugé : les
gestes eux-mêmes (aucun cliqué), les autres rôles, le cockpit d'équipe avec une vraie équipe, un vrai téléphone.
Je NE demande PAS sa fusion : elle entre dans main par la PR finale de la fiche (qui contient 6cc79d87bd), sauf
signal contraire de l'aiguilleur. L'écart des 12 `motif` est levé : deux phrases répétées, rien d'inattendu
(relevé de la fiche : `origin/l5-crm-fiche/reprise-notes`, `docs/audits/l5-crm-fiche/reprise/gel-a-blanc-suivi-3b.md`).
Reste noté : `corps.file` de `POST sauter` garde les clés `veille_meme_touche` et `touche_suivante`.

**Serveur 3b sauvegardé (21 h 45 UTC)** : `suivi/groupe3b` à cd0034f616, sans PR ; `suivi/l5s262-par-lead` à
cc5690fa98 (sélecteur par fiche, 4 requêtes au lieu de 2). `suivi/groupe3b-formes` est en retard : la fiche régénère
sur `suivi/groupe3b`. PAS PRÊT pour une PR. Le compte rendu complet (tableau par tâche, commits, toutes les phrases
avant → après de L5S-269) est le dernier message de la session `session_011QAencTPhg2GG8rAVFcLyy` (21 h 45 UTC).
- Joué sur la tête : huit gardes du dépôt à 0, flake8 vide, bandit 0, 115 tests du contrôle verts. NON joué : la suite
  complète `apps.crm apps.parametres`, `ci_guards.py stage-names`, les tests écran, le fuzz d'API.
- Finies et relues : L5S-071, 073, 075, 076, 202, 203, 238, 266, 268. Partielles : 070 (rang « remarque du
  responsable » jamais servi), 262, 267, 269 (la route `journal` gardait « touche »). Finies NON relues : 074
  (corrections), 271, 273, 274, 275, 277, 278. Sortie : 072. Pas commencée : 276.
- À faire à la reprise, dans l'ordre : fusionner `origin/main` ; trancher puis appliquer les cinq décisions ; relecteur
  neuf sur les commits non relus ; suite complète + gardes + bandit + tests écran ; goldens par la fiche (les six des
  formes, plus `controle` (`corps.portee`), `journal`, et l'empreinte AST de `views`).
- Mes décisions, à appliquer (aucune n'est appliquée) : (1) L5S-273 déborde sur cinq fichiers hors suivi
  (`agent_actions.py`, `chatter_views.py`, `leads_socle.py`, `selectors_libelles.py`, `visites_views.py`) : les
  RETIRER du lot (frontière) et en faire une demande à la fiche ; (2) L5S-266 : la note gardée dans `old_value`
  survit à l'anonymisation d'un client : NE PAS livrer 266 tant que `dsr_provider.py` (pas à nous) ne l'efface pas,
  demande à son propriétaire ; (3) et (4) refus 400 de `depuis`, `limite`, `curseur`, `compte` : à relire contre le
  contrat avant de trancher ; (5) L5S-274, règle « clore la première étape ne sort plus la seconde de “Le client
  nous attend” » : à confirmer contre la maquette et le cahier.
- Test d'un autre propriétaire que 269 cassera : `frontend/e2e/acceptation/acvi2.spec.js:241` (attend « cadence de
  reprise posée. », joué à la main seulement) : demande à faire à son propriétaire.

**22 h UTC : PR 1810 FUSIONNÉE** (commit 4ad360e221, 21 h 54 UTC), à la demande de l'aiguilleur, après mon jugement.
Non déployée : 1807, 1808 et 1810 attendent le déploiement du calepinage (prévenu, avec la ligne pour la
commerciale ; aucune migration). À FAIRE à la reprise : relecture après fusion de la 1810 par un relecteur neuf
(opus), puis cocher ses tâches prouvées (SE30, SE31, SE12, SE13, L5S-251 et les retouches) : AUCUNE n'est cochée ;
mesurer le coût (`cout_session.py`, depuis le worktree).

**Réponse de Reda (28/12, soir)** : « Oui, les 9 aussi » → D-SUIVI-17 : les 9 fiches du compte D vont aussi au compte A
(69 fiches avec les 60 de B et C). Question 1 close. Rien fait en production : rejouer la liste à blanc en lecture
seule juste avant le geste (L5S-214), la lui montrer si elle a changé. Restent ouvertes : questions 2, 3 et 4.

**29/12, 00 h UTC : DÉPLOYÉ** par le calepinage, vrai ERP sur d95807cef1 : PR 1807, 1808 et 1810 en ligne, aucune
migration (son contrôle : racine 200, api 401, 12 conteneurs, 0 Traceback ; non vérifié par moi).

**29/12 : la PR 1813 de la fiche est sur main (47fd109476), non déployée** : `leads_premier_contact.retirer_premier_contact_annule`
(cas des deux étapes de même libellé corrigé) et `selectors.libelle_raison_froid` y sont. L5S-264 et L5S-270 sont
donc DÉBLOQUÉES : à brancher dans le serveur 3b à la reprise (après fusion de `origin/main` dans `suivi/groupe3b`).

## 31/12/2026 : reprise par une session neuve

- Worktree de notes : `.claude/worktrees/l5-suivi-notes-reprise`. Relecture après fusion de la PR 1810 lancée
  (relecteur neuf, opus) : rapport attendu dans `RELECTURE-APRES-FUSION-1810.md`.
- **Réponses de Reda (outil de question)** : D-SUIVI-18 (le suivi régénère lui-même les fichiers de gel de SES routes,
  commit séparé, relu par fiche) ; D-SUIVI-19 (annuler un geste : auteur et responsable seulement, L5S-268 à
  corriger) ; D-SUIVI-20 (les trois écrans suivent le thème sombre) ; D-SUIVI-21 (un rappel manuel en retard compte
  dans le retard par fiche) ; D-SUIVI-22 (consigne du 28/12 levée). Les quatre questions de PASSATION §3 sont closes.

- 31/12 : fichiers réservés (`plan_claims.py`, propriétaire `Reda_Laptop/l5-crm-suivi`). Deux sessions cloud NEUVES
  demandées : « L5 suivi — serveur 3b » (finir `suivi/groupe3b`) et « L5 suivi — écran groupe 5 » (L5S-279 à 287 puis
  L5S-288) ; aucune ne pousse sans feu vert. Vérificateur opus lancé sur les deux points à trancher du serveur 3b
  (refus 400, L5S-274) : `VERDICTS-SERVEUR-3B.md`. Cahier : 290 tâches (L5S-288 thème sombre, 289 annuler, 290 rappel manuel), 105 cochées.
- 31/12, verdicts du vérificateur opus sur le serveur 3b (lecture seule, tests lus et non joués ; lot cd0034f616 contre
  main 47fd109476) : **refus 400 de `depuis`, `limite`, `curseur`, `compte` : GARDER les quatre** (`depuis` exigé par
  L5S-076 ; `curseur` et `compte` ignorés donneraient doublons ou toute la file ; `limite` 1 à 200 publiée ; aucun
  appelant cassé trouvé dans le dépôt ; `core/parametres_requete.py` refuse déjà le hors-schéma en CI). Réserve : le
  contrat `relance_etape_v2.json` a été écrit par le lot lui-même. **L5S-274 : CONFORME** (L5S-062, EX-04, maquette ;
  `file_suivi.py::annoter_reponses`, `tests_cockpit_file.py:784` et `:789`). Reste non tranché par les documents, non
  bloquant : première étape close par « Joint », la seconde quitte quand même « Le client nous attend » (comme main) :
  question à poser à Reda au prochain lot de questions, recommandation « elle quitte le groupe ».
- 31/12, **relecture après fusion de la PR 1810** (opus, 78 corrections retirées une à une, 1160 vitest et 115
  node:test verts au départ) : aucun défaut bloquant ; 3 PROUVÉ (L5S-206, 207, 141 : cochées), 9 EN PARTIE, L5S-251
  NON PROUVÉ ; retouches 13 prouvées, 2 en partie, 2 non prouvées. Cinq défauts réels → L5S-291 à 294 et extension de
  L5S-283. Non vérifié : tout ce qui se mesure à l'écran. Le thème sombre obligera à réécrire
  `traitFile.test.mjs:125, :164, :177`. Rapport complet hors dépôt (scratchpad de la session locale).

- 31/12, 23 h UTC : **écran groupe 5 construit** par la session cloud écran (`session_011QAendnUx92bTR6nixtejo`), branche
  locale `suivi/groupe5-ecran`, 16 commits, rien poussé au moment du rapport. Ses chiffres : node:test 4575 dont 4572
  verts, 0 rouge ; vitest 2083/2083 ; eslint vide. L5S-279 à 285, 291, 293, 294 faites au banc local (API simulée),
  L5S-286 PARTIELLE (« Fait aujourd'hui », rail à quatre entrées, écran « Équipe » non construits), 11 tests de preuve
  ajoutés. RIEN jugé sur l'ERP d'essai, rien relu : aucune tâche cochée. Feu vert donné pour POUSSER la branche (sans
  PR) après trois corrections (« Sans réponse », « Classer » en vieux retard, un seul bouton doré L5S-212), puis thème
  sombre sur `suivi/groupe5-sombre`. Demandé au serveur : `jours_ouvres_retard`, `lead_stage`, liste des étapes
  traitées aujourd'hui.
- **Demande à « fiche » (à lui porter)** : quoi : une entrée de rail et une route pour l'écran « Contrôle » dans
  `frontend/src/features/crm/module.config.jsx`, et le sort de `/crm/relances` (aujourd'hui une seconde file) ;
  pourquoi : L5S-286, la maquette montre un rail à quatre entrées ; pour quand : avant la PR du thème sombre.
- 01/01/2027, 01 h 20 UTC : **serveur 3b terminé en local** par la session cloud serveur
  (`session_011QAenZTFBsLa3WRwJ1sTYn`), branche `claude/youthful-keller-y3mx8z`, tête 120d8f97fa, RIEN poussé (elle
  attend le oui de Reda chez elle, comme la session écran : tête 869cad0d de `suivi/groupe5-ecran`, 22 commits). Ses
  chiffres : suite `apps.crm apps.parametres` 7712 tests, 9 rouges (6 = MinIO absent du conteneur, 3 =
  `tests_scission_golden` tant que « fiche » n'ajoute pas `'lignes_retirees': 'etape', 'apres': 'etape'` à
  `_FAMILLE_PAR_CLE` : demande BLOQUANTE portée à « fiche » le 01/01) ; bandit 0 ; flake8 vide ; lint-imports 22/22 ;
  node:test 4571/4574, 0 rouge ; vitest 2 rouges (`RelanceEtapeRow.cockpit_controle.test.jsx`, passage à 2027, réparés
  par la PR 1817 de « fiche »). Faites : L5S-264, 270, 289, 290, 292, 293, liste « faites » (L5S-286), bornes
  publiées ; sorties : 266, 273 (cinq fichiers), 072. À juger par le relecteur : lecture de « son responsable »
  (L5S-289), `schema_docs.py` (partagé) encore modifié, empreinte AST de `views` non recapturée. Rien de coché.
- ERP d'essai pris par « fiche » (PR 1817) pour une heure à partir de ~23 h 30 UTC le 31/12.

### 01/01/2027 : les deux branches cloud sont poussées (accord de Reda donné dans chaque session)

- Serveur 3b : `origin/claude/youthful-keller-y3mx8z`, tête `120d8f97fa`, 67 commits devant main, 62 fichiers. Aucune PR.
- Écran groupe 5 : `origin/suivi/groupe5-ecran`, tête `869cad0d26`, 21 commits devant main, 34 fichiers. Aucune PR.
- Aucun fichier commun aux deux branches (comparaison des deux listes de fichiers).
- Les deux lignes `_FAMILLE_PAR_CLE` attendues de « fiche » sont dans la tête de sa PR 1817 (`8f7bf9c210`, `tests_scission_golden.py:656`). La PR serveur 3b s'ouvre après la fusion de 1817.
- En cours : un relecteur opus par branche (lecture seule, worktrees `suivi-relu-serveur` et `suivi-relu-ecran`), et `scripts/controle_branche.py` sur les deux.
- Sessions cloud relancées : écran sur le thème sombre (L5S-288, branche locale `suivi/groupe5-sombre`) ; serveur sur L5S-237, 276, puis 214 à blanc (branche locale `suivi/serveur-suite`). Rien de poussé sans l'accord de Reda dans la session.
- Le worktree de la session d'orchestration (`jovial-mcnulty-bdeead`) a été vidé par un nettoyage : les commandes git partent désormais du worktree des notes.

### 01/01/2027 : verdicts des deux relecteurs opus (lecture seule)

Écran `869cad0d26` : PAS prête. Quatre corrections renvoyées à la session cloud écran :
1. « Classer » envoie `perdu` + `motif_perte` (`NoterConfier.jsx:44-47`) alors que la maquette dit « Froid » avec une raison (`maquette-suivi.html:1149`, relu par l'orchestrateur ; D-SUIVI-15).
2. Motifs archivés proposés dans « Classer » (disparaît avec le point 1).
3. Deux boutons dorés à la fois, panneau « Noter » ouvert (`LigneSuivi.jsx:204`, `46-suivi.css:415`) ; `LigneSuivi.test.jsx:160` fige un doré pendant un appel, contre le cahier.
4. La table du parcours et le guide décrivent « Sans réponse » en un geste (L5S-143, non construite) ; « Arrêter » manque à la table ; PDF du guide à refaire sur le poste.
Tâches selon le relecteur : PROUVÉ 282, 284 ; EN PARTIE 279, 280, 283, 285, 286, 291, 293 ; NON PROUVÉ 281, 294, 287 (tests qui lisent le CSS). Rien n'est coché avant le jugement sur l'ERP d'essai.
Sorties jouées par le relecteur : vitest 4 rouges sur 2087, aucun dans nos fichiers (2 du passage à 2027 réparés par la PR 1817 ; `AppointmentBooker.test.jsx:50` 09:00 au lieu de 10:00, cause non établie ; `LeadsPage.parcours` délai, vert seul) ; eslint 0 ; `node --test src/features/crm` 272/272.
Commits à signaler : `9716d257a4` mêle réorganisation et comportement ; `805262c084` change un comportement sans test (historique non réécrit : pas de rebase).
À dire à « fiche » : cinq composants partagés avec sa `CadenceFrise` changent de couleur ou de retour de focus.

Serveur `120d8f97fa` : aucun défaut bloquant hors les trois gels qui attendent la PR 1817. Quatre retouches renvoyées à la session cloud serveur :
1. L5S-289 : un rôle sans marqueur `records_scope_*` compte comme responsable de tous (`cadence_touche.py::Demandeur._encadres`) → fermer par défaut.
2. L5S-267 : `messages_meryem.md` encore cité (`cadence_temps.py:331`, `cadence_visite.py:193`).
3. L5S-286 : `scope=faites` absent de `P_SCOPE` (`schema_docs.py:162`), liste non paginée, `limite` et `canal` sans effet.
4. L5S-290 : une fiche dont le seul retard est un rappel manuel n'a pas de ligne dans la file.
Tâches selon le relecteur (tests LUS, pas joués) : PROUVÉ 264, 270, 274, 275, 289, 290 ; EN PARTIE 267, 273, 286, 292, 293 ; retirées 266, 072 ; sans verdict 073, 075, 259.
Frontière : aucun modèle, migration ni `webhooks.py` ; gels de nos routes seuls, commit séparé `74fcbcce75`. À faire relire par « fiche » : `schema_docs.py`, `services_split_ast.json`, `services_split_scenario.json`, `docs/api-contracts.md`, `docs/openapi-schema.yml`.
Rapports entiers, hors dépôt : scratchpad de la session, `RELECTURE-ECRAN-G5-869cad0d.md` et `RELECTURE-SERVEUR-3B-120d8f97.md`.

### 01/01/2027 : corrections des deux sessions cloud

- Écran : `origin/suivi/groupe5-ecran` passe à `50c66b75ee` (5 commits : « Classer » au Froid `6a497185ad`, un seul doré `9e89b6bb2d` + `50c66b75ee`, table et guide `44deb0a030`, test daté `4f87177a4e`). Chiffres de la session, non rejoués ici : vitest 2 100 passés, node:test 272/272, eslint vide. Reste : PDF du guide à refaire sur le poste ; la langue choisie encore dorée dans les fenêtres de message ; « Déjà équipé » enregistré « Acheté ailleurs » et « Projet repoussé » enregistré « Pas maintenant (sans date) » (l'historique relit un autre mot que celui choisi). Thème sombre sur `suivi/groupe5-sombre`, local (3 commits).
- Serveur : quatre commits LOCAUX, non poussés (attendent l'accord de Reda dans la session) : `9a58ea3012` (L5S-289, fermé par défaut), `a52742dc0c` (L5S-267), `944ade45c8` + `bc66fbdb05` (L5S-286, `scope=faites` publié, limite/curseur/canal). Chiffres de la session : 7 718 tests, 9 échecs connus (6 MinIO absent, 3 gels en attente de 1817) ; lint-imports 22/0 ; bandit 0 ; flake8 propre.
- À trancher par Reda (prochain lot de questions) :
  1. L5S-289 : « Commercial responsable » est livré sans marqueur de portée ; pour garder son droit, la session exige la permission `crm_reassign`. Un rôle sur mesure sans marqueur mais avec cette permission encadre donc toute la société.
  2. L5S-290 : une fiche dont le seul retard est un rappel manuel paraît dans « Ma file » et « sans prochaine étape » du contrôle, mais pas dans la file « maintenant » ni dans « en retard » du contrôle. Le texte de la tâche ne le demande pas ; le faire changerait les chiffres du contrôle.
  3. L5S-276 : aucune heure de rappel n'est annoncée ni enregistrée nulle part ; la session recommande de retirer la phrase du cahier.
  4. L5S-214 : « Confier » emporte aussi les fiches signées qui ont une étape ouverte, alors que la tâche dit « aucune fiche signée » ; la liste à blanc (`1be20191ab`, branche locale `suivi/serveur-suite`) les compte à part. Pas jouée sur les données réelles.
  5. Le cas « Joint » de « Le client nous attend » (déjà noté le 31/12).
- L5S-237 : déjà sur main (`71b5ed5590`), 19 tests verts selon la session ; essai sur l'ERP d'essai à faire.
- Demandes écrites de la session serveur : rangées dans `DEMANDES-SERVEUR-3B.md`.

### 01/01/2027, 05:40 UTC : travail LOCAL des sessions cloud, non poussé (Reda dort, l'accord se donne dans chaque session)

- Écran `suivi/groupe5-sombre` (tête `20fdad5a2c`) : thème sombre L5S-288, un seul doré dans les fenêtres de message (`edd0a9b56b`), L5S-292 (`d16f30adaa`), « Fait aujourd'hui » L5S-286/147 (`ea04a78509`, `c584887079`, `bd31a36f3b`). Seule, elle serait rouge en CI (« Fait aujourd'hui » lue sans taille de page) : elle entre AVEC `suivi/groupe6-ecran`.
- Écran `suivi/groupe6-ecran` (tête `0c95394204`) : L5S-142 à 152 sauf 147, chacune avec un test joué, selon la session. Chiffres de la session : vitest 2 664 réussis, node:test 4 571 / 0 échec / 3 ignorés, eslint 0.
- Points que la session signale, à juger à l'écran : le bandeau « Dernier geste » couvre une partie d'un panneau ouvert (téléphone et ordinateur) ; dans « Il a répondu », un refus part sans demander le motif ; « Réessayer » en texte gris ; jour proposé doré d'office dans « Reporter ».
- Demandes écrites de la session écran : (serveur, à nous) annuler un report ; refuser jour férié ou heure fermée côté serveur ; servir `jours_ouvres` sur `relance-etapes/suivi/`. (`frontend/src/api`) `annulerRelanceEtape` avec `suppressErrorToast` ; `reporterRelanceEtape` perd la note. (fiche) un seul libellé par code de `Lead.ParcRaison`, `raisonsFroid.js`, `BadgeParcage.jsx` : « Projet repoussé », « Trop cher pour lui », « Déjà équipé », « Injoignable après plusieurs essais ».
- Serveur : lot L5S-050, 054, 055, 086, 087, 204, 089, 090 en cours sur `suivi/serveur-suite` (locale).
- ERP d'essai : tour demandé à « fiche », refusé pour l'instant (serveur d'essai à court de mémoire, sa PR 1817 passe d'abord). Assemblage local écran + serveur sans conflit (`d979a1c4bf`, worktree `suivi-relu-ecran`, non poussé).
- Décision d'orchestration : plus de nouveau lot à la session écran tant que ses trois branches ne sont pas poussées et relues.

### 01/01/2027, ~07:30 UTC : jugement sur l'ERP d'essai du code `d979a1c4b` (écran `50c66b75ee` + serveur `120d8f97fa`)

Relecteur opus, navigateur réel, données anonymisées, aucun message envoyé. Rapport entier hors dépôt (scratchpad, `JUGEMENT-ECRAN-G5-d979a1c4.md`, captures `essai-g5/`).
- PROUVÉ À L'ÉCRAN (sur branche, pas encore fusionné, donc pas encore coché) : « Classer » au Froid avec sa raison (3 raisons sur 4 ; « Injoignable » refusé faute de 5 appels), absent sur fiche signée ; L5S-212, 281, 282, 284, 285, 291, 294 ; 283 (pourcentages d'équipe sur réponse simulée).
- EN PARTIE : 279 (phrase du refus jamais vue), 286 (ni « Fait aujourd'hui » ni « Contrôle »), 292 (« En retard » sans jours dans « Prochaine action »), 293 (étape oui, montant non : attend L5S-072), 138/211.
- NON PROUVÉ : 280. Non jugé : vrais tableaux d'équipe (aucune équipe dans les données), 287, 208, 136.
- D1 (bloquant) : après « Sans réponse » + « Confirmer », plus d'« Annuler » sur ces écrans ; le filtre annonce « Faites : 3 » et n'affiche rien.
- D2 (bloquant) : « Prochain appel programmé le 26 novembre à 16:41 » affiché le 1er janvier.
- N1 : refus « aucun parcage à 0 touche » sur une fiche jamais contactée (phrase du serveur, fichier de « fiche » : demande à écrire).
- N2 : libellés relus dans l'historique : « Déjà équipé » → « Acheté ailleurs », « Projet repoussé » → « Pas maintenant (sans date) », « Trop cher pour lui » → « Trop cher » (demande à « fiche »).
- N3 : ligne ancienne dépliée, « Classer » et « Confier » disparaissent. N4 : titre coupé à 390. N5 : cockpit d'équipe, le technicien lit « Vous ne dirigez aucune équipe ».
- Thème sombre : les trois écrans restent clairs sur cette branche (attendu : le sombre est sur `suivi/groupe5-sombre`, locale).
- Des 502 fréquents au chargement (mémoire du serveur d'essai). Écart du relecteur : deux navigateurs pendant 13 secondes.
- Fiches de test modifiées : 1269, 1270, 1271 (étape faite, classées Froid ; 1269 confiée à un autre compte de test).
- D1, D2, N3, N4, N5 renvoyés à la session cloud écran (sur `suivi/groupe6-ecran`). ERP d'essai rendu à « fiche ».

### 01/01/2027, 09:01 UTC : PR 1818 FUSIONNÉE (serveur groupe 3b), non déployée

- PR #1818, branche `suivi/groupe3b-pr` (tête `aafd996a77` = `120d8f97fa` relue + fusion de main + mémoire D-SUIVI-18 à 22), commit de fusion `4f1bf4691a`. Une seule poussée. CI : un rouge hors périmètre au premier passage (`apps.sav.tests_asav24_signalement_idempotent::test_rejeu_meme_reference`, 201 au lieu de 200, 1 échec sur 7 420 du lot 0, tombé à 08:25:00 UTC pile), lot relancé sans poussée : vert. Ligne `counts` du schéma résolue à la main (5557 / 8443 / 4350), validée par `backend-openapi`.
- Relecture des gels et des fichiers partagés par un vérificateur neuf de « fiche » : rien à redire (son rapport : `C:/dev/taqinor-pile-revue/preuves-crm-fiche/relecture-pr1818-gels.md`).
- COCHÉES (test lu par le relecteur opus + suite verte en CI) : L5S-264, 270, 274, 275, 290.
- PAS cochée : L5S-289 (un rôle sur mesure sans marqueur de portée encadre encore tout le monde ; correctif `9a58ea3012` local dans la session cloud serveur). EN PARTIE : 267, 273, 286, 292, 293. Retirées du lot : 266, 072.
- Auto-fix non allumé : l'application ne rattache plus la PR à la session (dossier de session vidé par un nettoyage) ; CI suivie à la main.
- Aiguilleur « Accélérer les L5 » hors ligne : coordination directe avec « fiche » (sa PR du lot 2 s'ouvre après cette fusion).
- Test fragile à signaler à son propriétaire (SAV) : `sav/public_views.py:401` découpe le temps en tranches de 300 s (hypothèse de « fiche », non rejouée).
- Coût mesuré de la session d'orchestration (`cout_session.py`) : 31 $ au tarif API (orchestrateur 17 $, 5 agents opus 15 $) ; les sessions cloud ne sont pas comptées.

## 01/01/2027, 13:40 UTC — après la fusion de la PR 1818

- **main** = `6376250dd2` (PR 1820 chantiers fusionnée après la 1818). PR 1819 de « fiche » toujours ouverte. Rien de nous en contrôle.
- **Session cloud écran** (`session_011QAendnUx92bTR6nixtejo`) : tout sur **`suivi/groupe7-ecran`** (tête `2b1f85ced7` à 13:03 UTC, contient groupe6). Construit : page « Contrôle » (L5S-160 à 163, 165, 166), écran « Équipe » (L5S-168 à 171), L5S-286 côté écran, L5S-164 et 167 en partie. Ses chiffres, non rejoués ici : suite 20 029 réussis, `node --test` 4 584, eslint 0. **Non poussé** : elle exige le oui de Reda tapé chez elle (accord transmis refusé). groupe6 seule serait rouge (cinq essais de la page Équipe réparés dans groupe7) : ne pousser que groupe7.
- **Session cloud serveur** (`session_011QAenZTFBsLa3WRwJ1sTYn`) : **`suivi/serveur-suite`** (tête `a31e645308` à 12:12 UTC, puis trois commits SS29). Fait : L5S-050, 054, 079 (`repere`), 080 (`comptes_a_vider`), 081 (`prevu_au_depart`, `nb_reports`), demandes de l'écran 1 à 3 ; L5S-214 en partie ; 204, 089, 090 bloquées par D17, D9, D16. **Non poussé**, même raison.
- **Besoins serveur de l'écran** transmis à la session serveur à 13:05 UTC (dix points : cockpit-equipe membres, comptes derrière les pourcentages, décisions attendues, période d'avant, jours_ouvres, poser une étape datée, liste froide en lecture, absences, annuler un report).
- **Rien n'est jugé sur l'ERP d'essai** pour Contrôle et Équipe ; aucune tâche cochée depuis la 1818.
- Baux `plan_claims` renouvelés à 11:20 UTC (sept fichiers).

## 01/01/2027, ~15:30 UTC — branche écran `suivi/groupe7-ecran` poussée, relue, jugée : PAS PRÊTE

- Poussée à 14:03 UTC (`3a4894bb54`). Branche de PR `suivi/groupe7-pr` = groupe7 + main (`0a7ab8a76a`), poussée, **pas de PR ouverte**.
- `controle_branche.py` : aucun rouge neuf (AGNR38 rouge aussi sur la base ; 58 gardes longues laissées à la CI).
- Relecture code (opus, contexte neuf) : 1 bloquant — « Classer » du Contrôle offert sur fiche signée (`GestesControle.jsx:22-29`) → dés-accepte le devis. 21 tâches prouvées par test, 13 en partie. Commits mêlant rangement et comportement : `40b971785e`, `9716d257a4`, `bd31a36f3b`, `1b4125180c`. Rapport : scratchpad `RELECTURE-ECRAN-G7-0a7ab8a7.md`.
- Jugement ERP d'essai (opus) : prouvés à l'écran D1, D2, N5, L5S-279, 280, motif au refus, Contrôle page entière. 4 bloquants : « Reporter » annonce une fausse date (Contrôle et `/crm/relances`) ; panneau Contrôle illisible en sombre ; bandeau « Dernier geste » couvre « Confier » à 390 ; plusieurs boutons dorés avec « Reporter » ouvert. Équipe NON JUGÉE (aucune équipe dans les données d'essai). Rapport : scratchpad `JUGEMENT-ECRAN-G7-0a7ab8a7.md`.
- Corrections envoyées à la session écran A ; `lead_stage` sur les lignes du contrôle + refus serveur demandés à la session serveur A.
- Deux sessions cloud de plus demandées à 14:10 UTC : écran B (`suivi/ecran-b` : SE17, SE18, SE23, SE24) et serveur B (`suivi/serveur-b` : SS24, SS23, SS25, SS31, SS22).
- ERP d'essai rendu à « fiche ». Aucune tâche cochée (rien n'est fusionné).

## 01/01/2027, ~19:00 UTC — PR 1821 fusionnée, 34 tâches cochées

- **PR 1821** (serveur, suite) fusionnée à 18:12 UTC (`d9ad2c2444`). Calepinage prévenue (lot en attente de déploiement, ligne pour la commerciale). Non déployé.
- **Cochées (34)** sur preuve recoupée (audit de la session serveur + vérificateur opus en contexte neuf, tests lus sur `origin/main`, CI verte) : 015, 023, 031, 033, 050, 054, 055, 062, 070, 071, 073, 074, 075, 076, 079, 080, 081, 082, 083, 084, 085, 086, 202, 203, 229, 236, 238, 248, 267, 268, 269, 277, 278, 289. Tableau : scratchpad `AUDIT-PREUVE-SERVEUR-d9ad2c24.md`. Réserves notées : 055 (gestes à la main prouvés dans `tests_suivi_e19_parquer_au_froid.py`), 203 (portée essayée par `owner`), 079 (`par_type` non vérifié), 086/087 (seuls les appels sont comptés, départ à 10 h).
- **Proches du but** : 247 (une assertion sur la cohorte), 097 (clé `ancien`), 218 (description), 262 (test « deux requêtes pour 50 leads »), 263 et 234 (texte du cahier à corriger), 220 (non tenu).
- **PR 1826** (écrans) : tête `3f5b39a579` (groupe7 + main), CI en cours avec rouges à lire ; livraison ERP d'essai relancée après abandon mémoire.
- **Fiche** : a pris les huit demandes de `DEMANDES-A-FICHE-2027-01-01.md` pour sa PR `l5-crm-fiche/fiche` ; sa 1819 est sortie de la file (correction en cours).
- Sessions cloud C (écran, serveur) demandées à ~18:40 UTC ; les cartes B retirées.

## 01/01/2027 ~22:15 UTC — PR 1829 fusionnée (serveur, lot 3), PR 1826 en file

- **PR 1829 FUSIONNÉE** 22:05 UTC (non déployée). Relecture opus en contexte neuf : un bloquant (question de prix sur une étape de visite : l'historique annonçait une pause qui n'avait pas lieu) corrigé avant fusion (`bbd310c058`) ; 12 tâches cochées sur preuve par test : 087, 088, 097, 099, 216, 217, 218, 219, 220, 221, 247, 276. EN PARTIE (restent ouvertes) : 077/078 (à revérifier après le correctif), 096 (route chez fiche), 098 (texte du cahier à corriger), 226 (libellés écran), 255 (test d'écran), 262 (pastille écran).
- Rouge de CI rencontré : test PEM26 instable venu de main (deux activités du même jour, tri sans départage) — demande acceptée par fiche pour sa PR 1830.
- **PR 1826** (écrans) : CI verte à f4c4b5561b, jugée PRÊTE sur l'ERP d'essai (`JUGEMENT-ECRAN-1826-f4c4b556.md` : B1 « Sans suite », C1, C3 corrigés ; L5S-187, 153-156, 165, 172, 158/159, 167, 135, 179 prouvés à l'écran). Refusionnée avec main (e62e4b2c97), en fusion automatique.
- Sessions : serveur A refuse l'écran (limite posée par Reda) → reste au serveur (D18, promesse agricole) ; écran A, C (`suivi/ecran-c`), D (`suivi/ecran-d`) sur les écrans restants.
- Décision par défaut, réversible : touches A / I / R de la maquette ajoutées, elles ouvrent seulement le panneau du geste.
- Non déployé : 1818, 1821, 1829.

## 02/01/2027 ~01:55 UTC — PR 1826 fusionnée (écrans du suivi)

- **PR 1826 FUSIONNÉE** 01:49 UTC (non déployée ; 1829 non déployée non plus ; 1818 et 1821 en ligne depuis le déploiement de Reda du 01/01 22:18 UTC). Jugée PRÊTE sur l'ERP d'essai à f4c4b5561b ; audit de preuve strict `AUDIT-PREUVE-ECRAN-1826.md` : 31 tâches cochées, 38 EN PARTIE (part code envoyée à la session écran A, mesures à faire par e2e), 232 NON PROUVÉ.
- Rouges rencontrés et leur cause : (1) 3 tests `gestesLigne` « pièces reçues » (rencontre table 2.0 / branche écran) ; (2) test stock XSTK16 à date de péremption fixe 2027-01-01, rouge pour TOUTES les PR depuis minuit UTC — corrigé dans la 1826 (date relative), aiguilleur prévenu ; (3) test PEM26 instable (chez fiche, PR 1830).
- Production : conteneur `django_core` redémarré le 01/01 à 23:44 UTC (2,95 Go → 0,39 Go) pour permettre les livraisons sur l'ERP d'essai ; accord de Reda (« le vrai ERP n'est pas utilisé avant lundi »). Rien d'autre touché.
- Lectures de production 192 à 195 faites (lecture seule) ; D-SUIVI-28 à 31 par défaut.
- Prochaine PR : `suivi/groupe7-ecran` (assemblage écran A + C + D + serveur-suite), à juger sur l'ERP d'essai quand calepinage le rend.

## 02/01 ~04:00 UTC — préparation de la PR « groupe 8 »

- Branche de PR `suivi/groupe8-pr` montée sur `suivi/groupe7-ecran` 347879e622 (99 fichiers, aucun fichier interdit). Empreinte, guide, contrats d'API : verts en local. Pas de PR ouverte (aiguilleur : après 1833).
- Relecture opus (RELECTURE-G8-2027-01-02.md) : 1 bloquant — D-SUIVI-29 à moitié (les Froid d'avant la règle sortent de « sans suite » sans être montrés à part). 27 PROUVÉ, 34 EN PARTIE, 1 NON PROUVÉ (287). Rien coché avant fusion.
- Serveur A a poussé `suivi/serveur-suite` e469a54932 : D-SUIVI-28 (issue exigée sur deux signaux « appeler » ; « devis modifié » laissé libre, écart noté), D-SUIVI-29 (`exceptions.froid_avant_regle`). D-SUIVI-31 = écran (parcours_suivi.json).
- Écran A : priorité donnée aux trois raccords (29 bloquant, 28 « Client joint », 31) sur `suivi/groupe7-ecran`, puis lot 208/209/210/186 sur `suivi/groupe9-ecran`.
- Écran C : lot 176 cockpit, lexique, 205, 165, 286, 136. Session D : serveur 227, 167, 271/254, 255, 262, absences.json (tête 3ba8782150, suite en cours).
- ERP d'essai : tenu par calepinage (208fc2314), créneau demandé.

## 02/01 ~05:45 UTC — groupe 8 prêt hors ERP d'essai

- Branche de PR `suivi/groupe8-pr` 29e92c02d9 = groupe9-ecran c682e277b1 (raccords D-SUIVI-28/29/31 + 138, 161, 184 + lot 140…288) + serveur-suite e469a54932 + main + PDF réimprimé. Poussée, SANS PR.
- Seconde relecture opus (RELECTURE-G8-RACCORDS-2027-01-02.md) : aucun bloquant, A1 levé. Restes non bloquants : assistant_touches exempte `generique` (→ serveur A), 209 (saut de 42 px masqué par l'e2e), 161 (nombres de tailles différentes).
- Attend : « rendu » de l'ERP d'essai (calepinage depuis 01:25, puis fiche 60 min), puis signal de l'aiguilleur (1833 d'abord).
- Fiche a accepté les cinq demandes du 02/01 (models.py:1682, mots dans workspace, frise 09:00, note du report, module.config, deleguer lead_ids). L5S-160 « décisions attendues » : pas de source sans L5S-091, rien de prévu chez fiche.
- Lots en cours : A = groupe10 (assemblage C + D, 167 écran, 286 a-e, 255, 226, 231) ; C = 286 autres écarts, « dossier », 189, 177, 187 ; D = 271/254, 255, 262, 160, absences, lexique serveur ; serveur A = assistant_touches, tests, 266, 226.

## 02/01 ~08:45 UTC — jugement du groupe 8 sur l'ERP d'essai : PAS PRÊT

- Livré e069ee1b7 à 07:10, deux relecteurs opus (JUGEMENT-G8-TEL / JUGEMENT-G8-ORDI du 02/01). ERP d'essai rendu à fiche ~08:45.
- Bloquants téléphone : « À rappeler le… » du panneau script enregistre sans date (144) ; bandeau « Annuler » hors écran après une issue notée dans le panneau (187, 145) ; cockpit première ligne 464 px (176, correctif de C dans groupe 10).
- Bloquants ordinateur (serveur) : « déjà en retard… 4 jours ouvrés » sur une étape à venir (cadence_views.py) ; « promis au client » écrit par un simple Reporter (file_suivi.py ~86), « Le client nous attend » pollué.
- Prouvé à l'écran (à cocher APRÈS fusion) : 134, 135, 139, 140, 142, 145, 155, 160, 161, 163, 165, 166, 173, 181, 182, 184, 187, 252, 255, 288 (ordi) ; 178, 174, 251, 155, 139, 182/213 (tél.). Points A : « Client joint », « Rangées avant la règle » (266 fiches), « Pas sur WhatsApp », D1 4,94, D2 150 ms.
- Temps : cockpit 8,2 s ; « Leads actifs » 5,4 s (256 non tenu) ; controle 1,75 s, scope=all 1,95 s / 1,51 Mo (227 non tenu) ; sla-breach réduit 0,2 s / 7 ko (225 tenu côté cockpit).
- Des 502 par moments sur l'instrument (non tranché : instrument ou produit).
- Décision : la PR partira de `suivi/groupe10-ecran` une fois corrigée (A : B1-B3 écran + F2-F6 ; D : deux bloquants serveur, 227 charge utile, 226, découpe du test). Nouveau jugement requis.

## 02/01 ~12:30 UTC — groupe 10 : second jugement, PAS PRÊT (deux bloquants neufs)

- Branche de PR : `suivi/groupe10-pr` 04ad0f6fd0 (groupe10-ecran 48a16822fe + serveur complet + correctif veille). Sans PR. Relecture opus (RELECTURE-G10) : 1 bloquant (Reporter en veille promettait encore) → corrigé 04ad0f6fd0.
- Jugement sur l'ERP d'essai de d1f7c4beb (JUGEMENT-G10-TEL / ORDI) : les cinq bloquants du matin sont levés. Neufs : N1 (WebKit : formulaire du script ouvert hors écran, 11/11) → écran C ; O1 (« À rappeler le… » n'écrit pas de promesse, 2/2) → session D. Importants : O2 (Annuler proposé puis refusé après « Plus tard »), O3 (fenêtre de message coupée), note du report en double.
- Prouvé à l'écran (à cocher après fusion) : tél. 176, 178, 174, 187, 142, 155, 251, 182/213, 139 ; ordi 161, 164, 211, 288, 160 (0 décision), 167 (lecture).
- Temps : cockpit 8,2 s ; contrôle 1,6 s ; scope=all 2,2 s / 1 502 ko (la file par pages est sur ecran-d 615f7a3fa9, PR suivante) ; « Leads actifs » 5,5 s.
- Panne du poste : Docker Desktop ne monte plus C: → livraison par scratchpad/livrer-sans-montage.sh (volume nommé). ERP d'essai rendu ~12:30.
- Lots : C = N1 puis N2-N6, F6-F9, O3, 183, 226 ; D = O1, O2, note du report, 226 règles ; A = groupe 11 (file par pages, 189, 136).

## 02/01 ~13:15 UTC — nouveaux lots après la réponse de la fiche

- Fiche : 096 (`lead_ids`) et service 089 dans sa PR 1830 (branche l5-crm-fiche/lot-3-serveur) ; 225/250 déjà sur main (`sla-breach/?resume=1`) ; 223 par `clients/?page_size=1` et `leads/compteurs/` ; 252, 260 faites chez elle ; D9-D11 à construire par le suivi (D-SUIVI-36).
- Serveur A (`suivi/signaux-serveur`) : SignalSuivi, OuvertureScript, route 089. Session D (`suivi/raccords-fiche`) : 223, 225, 256, 096 écran, 100, 186, 226 écran. Écran A : groupe 11 (file par pages). Écran C : N1 + raccords, puis défauts.
- Création de sessions cloud neuves refusée par l'outil sur un tour déclenché par une autre session : à refaire au prochain message de Reda si utile.
- Branche de PR `suivi/groupe10-pr` 5f5f2070ba (main + O1/O2 serveur + 226 + file par pages serveur). Attend N1 (écran C) puis un troisième jugement court.

## 02/01 ~14:30 UTC — troisième jugement : PAS PRÊT pour un bloquant ; la fiche passe d'abord

- Branche de PR `suivi/groupe10-pr` c86cbc67db (main 2612be11bc fusionné ; écran C e424f6c12b ; attente fixe retirée). Livrée 3f4492808 sur l'ERP d'essai, jugement 3 (JUGEMENT-G10-3) : N1, O1, O2, O3, D-SUIVI-34 levés ; bloquant restant B1 = confirmations de « Répondu » (« Ne plus me contacter », « Perdu ») ouvertes hors écran au téléphone. ERP d'essai rendu 14:25.
- Relecture du delta (RELECTURE-G10-DELTA) : 1 bloquant écran (note du report coupée à 68 signes, commit 7ff75aaef0).
- Garde rouge : `check_retard_unique` sur cadence_views.py:232.
- En correction : écran C (`suivi/note-report` : note entière + B1 + M1, correction de fond par placerALecran) ; session D (`suivi/garde-retard` + contrôles Linux demandés par l'aiguilleur : ci_guards entier, bandit, openapi strict, node --test, makemigrations).
- Aiguilleur : 1833 fusionnée 14:05 ; la Fiche (1830, 614 fichiers) passe maintenant ; suivi ensuite → refusionner main après elle, repasser les contrôles.
- Tri des 105 ouvertes (TRI-TACHES-OUVERTES) : A 48, B 16, C 10, D 15, E 3, F 9, G 4.
- Serveur 3b attend une réponse de Reda dans sa fenêtre (exception tables neuves, D-SUIVI-36).

## 02/01 ~17:10 UTC — quatrième jugement : PRÊT

- Branche de PR `suivi/groupe10-pr` 314511e9fe (main avec 1822 et 1842 fusionné ; compte du schéma d'API additionné à la main, à vérifier sous Linux par la session D). Jugée PRÊT sur ce851955d (JUGEMENT-G10-4) ; depuis : seulement 8d90dccadb (serveur, note_personne par forme complète) et la fusion de main.
- Relectures du jour : DELTA (note coupée), DELTA2 (phrase à dire, fausse étiquette), DELTA3 (note cachée), DELTA4 (reconnaissance par début) → toutes traitées ; 8d90dccadb n'a pas encore été relu par un tiers.
- Ajouts depuis 13:15 : garde retard unique (0d547ff79a), L5S-223 (dc0744b7df), L5S-072 (af4a9cd6af + droit resserré), L5S-226 phrase SLA, placement de toute ouverture d'une ligne (06cb81eb38), phrase à dire stable (d16ac662a6), note_personne serveur + écran.
- Hors de cette PR, prêts pour la suivante : groupe 11 (file par pages, 37549e1eac), L5S-186 (ea8d181721), écran des signaux (suivi/ecran-c beeac13895+), L5S-096 écran (69d7cded80, attend 1830), decisions_sans_reponse (commit local de D).
- Défauts du jugement 4 pour la PR suivante : P1 phrase à dire coupée par les avertissements, P2 « Autre issue » en WebKit, P3 « Ne plus me contacter » (avertissement caché et en double).
- Serveur 3b : lot signaux fini en local, attend la réponse de Reda dans sa fenêtre (fichiers réservés + migration 0171 après 0170 de la fiche).
- Fiche : session hors ligne sur ce poste depuis ~16:15 ; PR 1830 en contrôle ; elle prend `compteurs_leads` et `resume_leads_sla` (vitesse) dans son lot suivant.
- ERP d'essai rendu au calepinage 17:10.
