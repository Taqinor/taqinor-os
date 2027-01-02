# L5 Paramètres, Portail client, Documents, Notifications, Tâches, Rôles et connexion — état de la campagne (à lire EN PREMIER pour reprendre)

## 02/01/2027, 15 h 30 — PR 1836 en ligne, PR 1842 armée (LIRE CE BLOC D'ABORD)

- **En ligne** : `1fcefd3119` (PR 1836), vérifié de l'extérieur ; migrations notifications jusqu'à 0094 ;
  `classer_anciennes_notifications` appliquée (12 132 lignes classées).
- **Seule PR ouverte : Taqinor/taqinor-os#1842**, branche `l5-pp/pr5-lots`, worktree `l5pp-pr5`, fusion automatique
  ARMÉE, Auto-fix allumé. Porte les six branches au premier pliage, `main` fusionné (lot 96), la critique opus
  (`revues/pr5/securite.md` : « fusion possible ») et deux rejeux en direct (`revues/pr5/direct-*.md`, aucun bloquant).
  DR-1 (`core/pdf.py`) a été RETIRÉ de la PR (il cassait le logo https du calepinage) et remplacé par le correctif
  borné de Documents, `apps/ged/html_sans_ressource.py` (`e06718de84`) : ne jamais retoucher `core/pdf.py` ici.
- **À la fusion** : déployer (`scripts/deploy-prod.ps1` de `origin/main`, aucun déploiement en cours), vérifier
  `dernier_demarrage.sha` de l'extérieur. Cela met en ligne les correctifs de sécurité de la PR (0 modèle de
  document en production le 02/01 : aucune clé à faire tourner).
- **PR suivante, à ouvrir DÈS la fusion** : plier les six branches (elles portent D-PP-49 à D-PP-95 en cours de
  construction). Doit être en ligne avant lundi 4 janvier 8 h (correctif du premier matin de la cloche,
  Notifications `28a021464f9`). Rejeu en direct (deux `relecteur-leger`) et critique opus avant fusion. Migration
  notifications 0095 et 0096. Après son déploiement : commande des anciens PDF cherchables (à blanc d'abord).
- **Dépôt PUBLIC** : aucun détail d'exploitation d'un trou non corrigé dans un fichier ou un message de commit.
- **À transmettre aux propriétaires** : deux constats de sécurité hors de nos modules (CRM et API publique ; le
  détail est dans le message de la session Notifications du 02/01 à 13 h 57, jamais dans le dépôt) ; CRM
  (`assignable-users` propose le compte portail ; rôles en lecture voient « Nouveau lead ») ;
  Ventes (prévenir à l'envoi sans coordonnées société) ; Stock (export refusé : code technique) ; propriétaire de
  l'assistant (tâches en clair).
- **À remettre à Reda** : les deux fichiers d'arabe à relire (`arabe-a-relire-documents.md`, `-portail.md`) dès
  qu'ils sont poussés ; la proposition « suivi des garanties » ; le bouton « Continuer sans » de la mise en route
  (ajout de Paramètres, non décidé).

## 02/01/2027, 12 h 30 — PR 1836 armée, CI en dernier tour

- **En ligne** : toujours `ef56b63f1e`. Rien de #1836 n'est en ligne.
- **PR 1836** : fusion automatique ARMÉE, tête `8b4af1cfca`. Critique finale (`revues/pr4/securite-3.md`, plage
  `f34098ee3e..113f8e622c`) et contre-rejeu (`revues/pr4/rejeu/contre-rejeu.md`) : « fusion possible », aucun
  bloquant. `origin/main` fusionné dedans (`eef55569ac`). Dernier run (53288235298) : tous les essais passent ; seul
  échec, la lane `frontend-vitest-shard (2)` ANNULÉE à sa limite de temps après 5 426 essais verts — relancer les
  jobs échoués (`gh run rerun <run> --failed`) dès que le run est fini, rien à changer dans le code.
- **Règle de l'outillage** (`acces_ecrans.json`) : `droits: ["installation_voir"]` SANS `sans_role` — un compte sans
  rôle fin n'ouvre `/outillage` qu'au palier responsable (repli du routeur). Ne pas y retoucher.
- **À ouvrir DÈS la fusion : la PR suivante**, en pliant les six branches. Elle doit porter : Notifications D1
  (accès terminé : plus rien reçu, `0548d982c1`) et D2 (numéros de série non réécrits, `64dc715ff9`), Rôles C2
  (`3448bf3b88`), Documents N1 et N3, Portail N2 et la page d'entrée `client.html` (preuve de service dans son
  rapport ; ajouter `frontend/e2e/lien-client.spec.js` à `.github/workflows/ci.yml` après `health.spec.js` ; rejouer
  un lien client sur la pile BÂTIE), Paramètres « Équipe ». Rejeu en direct + critique opus avant fusion.
- **Questions nouvelles pour Reda** (s'ajoutent à la liste du bloc de 9 h) : Rôles ×4 (qui modifie le rôle
  « Directeur » ; bouton « Terminer maintenant » de l'accès d'urgence ; e-mail accepté sur « Mot de passe oublié » ;
  compte portail d'un client anonymisé fermé et effacé) ; Documents ×2 (mots dans les PDF cherchables ; noms plus
  clairs proposés au dépôt de plusieurs fichiers) ; Notifications : huit coupes de bruit proposées.
- **Notes** : le serveur laisse un compte sans rôle de palier normal lire l'API de l'outillage alors que le routeur
  refuse la page (confié à Rôles) ; 9 contrôles de `installations-suivi-client-tailles.spec.js:105` rouges avec ou
  sans la nouvelle page (Portail en donne le détail) ; disque : 26 Go libres.

## 02/01/2027, 9 h — PR 1832 en ligne, PR 1836 ouverte

- **En ligne** : la production sert `ef56b63f1e` (PR 1832, cinq modules, et PR 1835, index repris). Migrations
  appliquées jusqu'à `notifications.0091`, index `notif_dossier_ouvert_idx` valide. Vérifié de l'extérieur.
- **Seule PR ouverte : Taqinor/taqinor-os#1836**, branche `l5-pp/pr4-lots`, worktree `l5pp-pr3`, les six modules
  assemblés sur main. Auto-fix allumé, **fusion automatique PAS armée**. Tête poussée : `f34098ee3e`.
- **Ce qui est fait sur #1836** : première critique de sécurité (`revues/pr4/securite.md`, « ne pas fusionner » :
  B1 erreur d'assemblage dans `authentication/selectors.py`, corrigée ; A1 et A2 corrigées par la session Rôles,
  `343b36d558` et `d0ceb8f0d4`, pliées) ; relevé de CI (`revues/pr4/ci-1836.md`, 15 causes, toutes corrigées par
  une lane, un commit chacune) ; rejeu en direct (`revues/pr4/rejeu/constats.md`) : connexion et comptes tiennent,
  aucune perte ni fuite.
- **Reste avant d'armer la fusion** : (1) CI verte sur la tête courante — le correctif F15 (`core/test_runner.py`,
  types de contenu recréés après la purge d'une classe à `available_apps`) n'a été vérifié qu'avec un double, la CI
  est son vrai essai ; s'il est faux, le retirer et reprendre `DeuxConnexionsTests` côté code des tâches ;
  (2) instantané `docs/openapi-schema.yml` à rafraîchir depuis l'artefact `openapi-schema-regenere` du run ;
  (3) verdict de la contre-critique (`revues/pr4/securite-2.md`, opus) ; (4) plier les correctifs du rejeu poussés
  par les sessions (Documents F6 et F7, Portail F2 et F4, Rôles F3) puis contre-rejeu court de ces cinq points.
- **Après la fusion** : `scripts/deploy-prod.ps1` (script de `origin/main`, jamais pendant un autre déploiement),
  puis dans `erp-agentique-django_core-1` : `classer_anciennes_notifications --avant=<heure du déploiement>` d'abord
  sans `--appliquer` (compte), puis avec ; contrôle extérieur de `dernier_demarrage.sha` ; dire « en ligne » à Reda.
- **Sessions cloud** : les six poussent (dernier contrôle 9 h). Rappels faits : aucune PR, rester dans ses fichiers
  (Paramètres a retiré son commit dans `core`, Notifications ses retouches dans les fichiers de Rôles).
- **Questions en attente de Reda (il dort, aucune ne bloque)** : Rôles ×6 (longueur du mot de passe ; Directeur et
  « Mot de passe oublié » ; mot de passe posé par un administrateur, TR-27 ; clé d'accès d'une personne au rôle
  réduit ; qui agit sur un Directeur ; un Administrateur peut-il débloquer un Directeur), Documents ×3,
  Notifications ×1, Paramètres ×1 (refuser un message avec une accolade seule), Portail J, K, L, Tâches ×6.
- **Notes hors campagne à dire à Reda** : conteneurs `essai-*` de nouveau allumés sur le serveur (pas par cette
  session, laissés) ; CRM : des rôles en lecture voient « Nouveau lead », « Nouveau client », « Importer » ;
  environ 150 `IconButton` sans `type` ; CRM C21 ; `node_modules` partagé vidé dans `agent-aa69a77792459368f`.

## 02/01/2027, 5 h 30 — PR 1832 fusionnée, déploiement échoué puis correctif

- **PR 1832 fusionnée** (`fc02e14ae5`) après rejeu en direct, contre-rejeu et critique de sécurité finale (`revues/pr3/`).
- **Déploiement échoué, retour arrière propre** : `notifications.0087` (index concurrent) a dépassé le `lock_timeout` de 3 s. La production sert toujours `3ce938e915`. Un index invalide `notif_dossier_ouvert_idx` est resté en base (lu, pas touché) ; migrations 0083 à 0086 appliquées.
- **PR 1835** (`l5-pp/index-repris`, worktree `l5pp-hotfix`) : l'opération retire un reste invalide et retente un délai dépassé. Fusion armée. APRÈS sa fusion : `scripts/deploy-prod.ps1`, puis `classer_anciennes_notifications --avant=<heure du déploiement> --appliquer` (D-PP-33), puis contrôle de l'extérieur.
- **PR suivante** : branche `l5-pp/pr4-lots` (worktree `l5pp-pr3`), les six branches des sessions assemblées sur main. Conflits tranchés : la version Rôles gagne dans `authentication/*`, `MesAppareilsPage.jsx` et `SecuriteCompteSection.jsx` (la session Notifications avait refait « déconnecter les autres appareils » dans les fichiers de Rôles : doublon écarté, `sans_chaine_brute` gardé). Une lane corrige les gardes rouges. À ouvrir seulement après la fusion de 1835, puis rejeu en direct et critique de sécurité (Rôles).
- **Questions en attente de Reda** : Rôles ×3, Documents ×3, Notifications ×1, Portail J, Tâches ×6.

## État au 01/01/2027, soir — LIRE D'ABORD (remplace les « prochaine action unique » plus bas)

- **Maquettes et tri : finis pour les six modules.** 36 écrans (`maquettes/PLANCHE.html`), 451 lignes de tâches
  (Portail 52, Documents 61, Notifications 65, Paramètres 73, Rôles 80, Tâches 120), chevauchements entre modules
  PAS encore retirés (« Mon compte » entre Paramètres et Rôles ; page de refus ; journal).
- **Décisions du fondateur : huit prises** (`DECISIONS.md`, D-PP-1 à D-PP-8). Les autres (une quarantaine, dans chaque
  `tri/<module>.md`) se posent au DÉBUT du lot du module concerné.
- **Ordre de construction décidé par Reda** : Rôles et connexion (points de sécurité réels) d'abord, puis Portail
  client, puis le reste.
- **Seule PR ouverte de la campagne : Taqinor/taqinor-os#1828**, branche `l5-pp/roles-lot1` (lot Rôles 1 « Couper un
  accès » : TR-01, TR-02, TR-03, TR-04, TR-05, TR-09, TR-10, plus la fermeture des séances côté portail). Brouillon ;
  Auto-fix allumé. Critique finale (opus) lancée sur `c353dd716d` : ne pas merger avant son verdict et ses correctifs.
- **Piège vu** : `authentication/views.py` est un « fichier mur » (2 190 lignes, budget 0 ligne logique nette) : tout
  ajout doit vivre dans `authentication/services.py` ou un voisin. Le dire à chaque lane qui touche ce fichier.
- **Prochaine action unique** : verdict de la critique → correctifs dans la MÊME PR → CI verte → merge (file de merge,
  jamais de déploiement) → lot suivant de Rôles (TR-06, TR-07, TR-08, TR-11 : restes du lot 1 ; puis lot 2 « Entrer et
  revenir »), une seule PR à la fois pour toute la campagne.
- **Restes du lot Rôles 1 non faits dans #1828** : TR-06 (confier les dossiers avant de couper, grande tâche), TR-07
  (clé d'accès d'un compte désactivé), TR-08 (= ATCH64, plan des Tâches), TR-11 (rôle à deux droits, lectures annexes).
- **Sessions cloud au travail (01/01, soir ; Reda : « keep building other tasks most of cloud sessions are doing
  nothing »)** : les six sessions « L5 research — <module> » ont reçu chacune un lot de construction, brief commun
  `lots/BRIEF-CLOUD.md`, AUCUNE PR (le poste plie). Branches attendues : `l5-pp/portail-lot1` (PT-01 à 04, 18, 20, 21,
  22), `l5-pp/documents-lot1` (DT-02, 04 à 10), `l5-pp/parametres-lot1` (TP-01 à 16), `l5-pp/notifications-lot1`
  (NT-01 à 10), `l5-pp/taches-lot1` (ATCH64 puis 10 tâches du lot 1), `l5-pp/roles-lot2` (TR-12 à 22, 78, 79, 07, 11 ;
  base `l5-pp/roles-lot1`). Rapport de chacune : `lots/rapports/<branche>.md` sur SA branche. Elles ne préviennent pas :
  regarder par `git fetch` + `git branch -r | grep l5-pp/`. Ordre de pliage en PR, une à la fois : #1828, puis
  roles-lot2, puis portail, puis les autres ; critique finale avant chaque merge.
- **02/01/2027, 1 h** : #1831 MERGÉE (23 h 43 UTC) et déployée. **PR ouverte : #1832** (`l5-pp/pr3-lots`, cinq modules, 628 fichiers,
  Auto-fix allumé, merge automatique PAS encore armé). Avant de l'armer : CI verte, puis rejeu en direct des deux correctifs
  bloquants (DT-08 « Restaurer », NT-20 ligne reportée) sur la pile reconstruite. Non fusionné : `l5-pp/roles-lot2` après
  bd887205de (conflit avec Paramètres sur `SecuriteCompteSection`, demandé à la session Rôles) → PR suivante, avec critique
  finale. Reda dort : 20 décisions prises juste avant (D-PP-29 à 48), envoyées aux sessions ; plus de question avant son retour.
- **01/01/2027, minuit** : #1828 EN LIGNE (déployée à 22 h 20 UTC, `dernier_demarrage.sha` = 2ec2f39288). #1831 (Rôles lot 2)
  sortie de brouillon, merge automatique armé, critique finale et revue en direct faites (aucun bloquant). **PR suivante déjà
  assemblée : branche `l5-pp/pr3-lots`** (main + Portail + Documents + Paramètres + Notifications + Tâches, worktree
  `.claude/worktrees/l5pp-pr3`, conflits des fichiers générés résolus par `scratchpad/resoudre_generes.py`). NE PAS l'ouvrir
  avant deux correctifs bloquants, demandés aux sessions cloud : Documents C1 (« Restaurer » ne rend pas la pièce jointe) et
  Notifications (ligne reportée venue du résumé jamais rendue). Puis re-fusionner les cinq branches dans `pr3-lots`, ouvrir la
  PR, rejouer en direct les deux correctifs. Rapports : `revues/pr3/*.md`. La pile du serveur `essai-*` a été arrêtée à la
  demande de Reda (conteneurs gardés).
- **01/01/2027, 22 h 45** : #1828 (Rôles lot 1) MERGÉE à 21 h 30, déploiement lancé par le bureau. PR ouverte : **#1831**
  (`l5-pp/pr2-roles` = `l5-pp/roles-lot2` + main + règle de déploiement), brouillon, critique finale opus en cours
  (`revues/roles-lot2/critique-finale.md`), revue en direct à faire avant le merge. Revue en direct du lot 1 faite
  (`revues/roles-lot1/constats.md`, 7 points, donnés à la session cloud Rôles). Ordre des PR suivantes : Portail
  (`claude/exciting-rubin-yvd6un`), Documents (`claude/epic-allen-p6ql1d`, migration `records/0015`), Paramètres, Notifications, Tâches.
  Minuterie de 30 minutes posée (CronCreate, vit avec la session). Pile de revue : `batir.sh` échoue sous Windows sur des
  fichiers jumeaux par la casse (`EcartsDevis.jsx` / `ecartsDevis.js`…) : préciser les extensions dans la copie exportée.
- **Les sessions cloud ne poussent pas toutes sur `l5-pp/...`** : Portail pousse sur `claude/exciting-rubin-yvd6un` (seule
  branche qu'elle a le droit de pousser). Chercher aussi les branches `claude/*` récentes
  (`git for-each-ref --sort=-committerdate refs/remotes/origin/claude | head`). Leurs questions au fondateur sont dans leur
  rapport `lots/rapports/*.md` : les poser à Reda avec l'outil de questions, puis renvoyer la réponse à la session.
- La ligne plus bas sur `origin/claude/brave-goldberg-bgiwb2` est périmée : cette branche n'appartient pas à la campagne.


Dernière écriture : 01/01/2027, session de cadrage (poste de bureau), branche de notes `l5-pp/notes`.

## Reprendre ici
- **Prochaine action unique** : la recherche se fait AU POSTE (la recherche web et l'ouverture de pages y marchent ;
  vérifié le 01/01/2027), par lanes sonnet `general-purpose`, 30 recherches au plus par lane, six lanes par vague (plafond
  de 200 recherches par tour). Tour 1 lancé le 01/01 pour Paramètres et Portail client (fichiers
  `recherche/<module>-T1-<lane>.md`). Ensuite, dans l'ordre : tour 1 de Documents et Notifications, puis de Tâches et de
  Rôles ; puis tours 2 et 3 (lanes neuves sur les « Zones minces » de chaque fichier), recontrôle par un agent neuf, et
  `recherche/<module>-SYNTHESE.md`. Trois tours au moins par module avant toute tâche et toute maquette.
- **Sessions cloud : n'en démarrer AUCUNE de plus** (Reda, 01/01 : « why 6 sessions ?? thats tooo much the idea is that
  you keep reusing every session you start now »). Les six « L5 research — <module> » démarrées le 01/01 ne peuvent pas
  ouvrir de pages (environnement par défaut) : elles sont gardées et RÉUTILISÉES pour les lots suivants, qui n'ont pas
  besoin du web (tâches au plan, tests serveur, corrections). Leur écrire, ne pas en ouvrir d'autres.
- **01/01/2027, 15:12 UTC — qui cherche quoi.** Le réseau de l'environnement cloud par défaut a été ouvert vers 15:07.
  Les sessions cloud Tâches et Rôles se disent débloquées et ont lancé leur tour 1 (branches `l5-pp/recherche-taches`,
  `l5-pp/recherche-roles`) : le poste ne cherche PAS ces deux modules. Les sessions Documents et Notifications ont reçu
  la demande de refaire leur contrôle et de partir s'il passe ; sinon le poste fait leur tour 1. Paramètres et Portail
  client : tour 1 au poste (en cours) ; leurs tours 2 et 3 peuvent aller à leurs sessions cloud si elles ouvrent des pages.
- **01/01/2027, soir — où en est la recherche.** Au poste (fichiers `recherche/<module>-T<n>-<lane>.md` sur
  `l5-pp/notes`) : Paramètres tours 1 à 4 (voix : 1 à 3), Portail client tours 1 à 3, Documents tours 1 à 3. Les tours 3
  et 4 trouvaient encore du neuf (13 à 37 % des points) : la règle d'arrêt à 5 % n'est atteinte nulle part. Recontrôle
  lancé par trois agents neufs par module (`recherche/<module>-recontrole-<lane>.md`). Reste : lire les recontrôles,
  écrire `<module>-SYNTHESE.md` (tableau des exigences, points « à retirer » exclus), puis plier les branches cloud
  `l5-pp/recherche-{notifications,roles,taches}` quand leur synthèse est poussée. La session cloud Documents n'a jamais pu
  lire de pages : son module est fait au poste.
  Trous constants sur les trois modules : aucune voix marocaine ou maghrébine, presque rien en arabe, peu de preuve sur
  la beauté, plusieurs sites d'aide solaires injoignables depuis le poste (DNS).
- **Pourquoi la recherche web s'arrête à 3 tours (Documents, Portail) et 4 (Paramètres) sans atteindre la règle des
  5 %** : le neuf des derniers tours vient de sujets voisins, pas des trous ; les lanes de tour 3 écrivent elles-mêmes
  que le web ouvert est épuisé sur les trous constants (Maroc, arabe, installateurs solaires, beauté, secrétariat). Ce qui
  reste ne se trouve pas par un tour de plus, mais par : (1) regarder de vrais écrans dans un navigateur avant la
  maquette (beauté : aucune capture n'a été vue par aucune lane) ; (2) essais sur appareil (iPhone : aperçu PDF, partage ;
  Android : recevoir depuis WhatsApp) ; (3) les avis de l'application SRM lus à la main sur téléphone ; (4) ce que
  l'équipe et les clients de TAQINOR disent (messages reçus par les commerciaux). Décision de l'orchestrateur du
  01/01/2027, à revoir si Reda veut d'autres tours.
- **01/01/2027, fin de journée — recherche du poste close.** Trois synthèses poussées sur `l5-pp/notes` :
  `recherche/parametres-SYNTHESE.md` (43 exigences, 8 décisions fondateur), `recherche/portail-SYNTHESE.md` (43, 7
  décisions), `recherche/documents-SYNTHESE.md` (45, 8 décisions). Usage des pages par lien mesuré (`usage-prod.md`).
  **Prochaine action unique** : lot par lot, dans une session neuve par module (commencer par le Portail client ou les
  Documents) : étape 0 à l'écran avec un compte par rôle (ERP d'essai : tunnel à rouvrir), regarder de vrais écrans de
  référence dans un navigateur, maquettes, tri A-J des tâches ouvertes, puis UNE salve de décisions à Reda avec les
  maquettes (AskUserQuestion). Avant cela, plier `l5-pp/recherche-{notifications,roles,taches}` dès que leur
  synthèse est poussée (au 01/01 soir : tours en cours, aucune synthèse).
  À transmettre à la session Ventes (hors périmètre ici, lu dans le code, pas essayé) : sur la page de proposition,
  un changement de taille d'écran efface le tracé de la signature alors que la page croit qu'il existe
  (`apps/web/src/pages/proposition/[...token].astro::setupSignaturePad`).
- **01/01/2027 soir — étape 0 à l'écran faite pour les SIX modules** (`etape0/<module>/constats.md` et `cout.md`,
  brief `etape0-brief.md`) sur la pile locale `127.0.0.1:5261` (`C:/dev/taqinor-pile-chl5`, `connexion.mjs`, données de
  démonstration ; l'ERP d'essai du serveur n'ouvre pas avec les comptes de ce poste). Six synthèses de recherche dans
  `recherche/<module>-SYNTHESE.md`. Constats graves vérifiés dans le code : `etape0/verification-code.md` et
  `etape0/verification-code-roles.md` (réel côté serveur : (la « liste des partages GED qui rend le jeton à tout rôle » est
  FAUSSE : le jeton et l'adresse sont masqués hors créateur, `ged/serializers.py` `to_representation`, test
  `test_adoc_partages_publics.py::test_jeton_masque` ; reste seulement : un compte sans le droit Documents liste les noms
  partagés et leur échéance) ; auto-désactivation acceptée ; sessions non révoquées à la désactivation ; lien de dépôt public sans fin, 0 en
  production). À transmettre à la session Ventes (hors périmètre) : signature effaçable au redimensionnement ; écran
  d'acceptation à quelques centimes du total du devis (68 538,29 contre 68 600 ; 80 399,94 contre 80 400).
  **Prochaine action unique** : par module, maquettes et tri A-J des tâches ouvertes (`maquettes/<module>/`,
  `tri/<module>.md`), puis UNE salve de décisions à Reda avec les maquettes.
- **Une seule PR à la fois pour TOUTE la campagne** (Reda, 01/01/2027 : « you should only have one pr at the time for you
  and all the cloud sessions ») : le poste et les sessions cloud comptent ensemble. Les sessions cloud poussent des
  branches et n'ouvrent aucune PR ; le poste plie leurs branches dans l'unique PR.
- Aucune maquette, aucun code d'écran avant que les trois synthèses soient écrites et recontrôlées (`L5.md` § 3 bis).
- Les décisions de Reda se posent UNE fois, après la recherche, avec les maquettes.

## Demande et cadre
- Demande de Reda, mot pour mot (01/01/2027) : « i want you to an L5 on the modules parameters portal client and parameters,
  i want you to double search on the net on forums how to make it the best features and ease of use and beaty wise. look
  careffully and make my ventes modules the best. use as much cloud session as it will help you speed up while spending
  tokens efficiently. » Puis : « sorry i made a miistake when i said make my vente module the best i was talking about the
  other modules ». Puis : « really spend a lot of time and many rounds looking on the net and on forums to get the best tasks and the best maquette for each module before you start implementing tasks », et : « not only parameters and portail client, i also want you to work on docuemnts ». Périmètre : **Paramètres**, **Portail client** et **Documents** (`apps/ged`, `apps/documents`, `pages/ged`). Puis, par un texte collé le 01/01/2027 : trois modules de plus, un lot chacun,
  même méthode — **Notifications** (`apps/notifications`), **Tâches et agenda** (`apps/taches`, `features/taches`,
  `pages/taches` ; L4 de novembre 2026, PR #1481 ; décisions : `docs/claude-memory/taches-decisions-fondateur.md`),
  **Rôles et connexion** (`apps/roles`, `apps/authentication` ; surface de sécurité : lanes opus avec `MODEL-REASON:`,
  jamais de merge sans la critique finale). Pris ailleurs, ne pas toucher : ventes, SAV, Reporting, page d'accueil et
  approbations. Ventes est HORS périmètre (une autre session du
  poste mène un L5 Ventes).
- Niveau L5 · régime EXISTANT en mode refonte (les deux modules sont construits ; la demande change le fond) lu sur
  `origin/main@6376250dd` : `PLAN_AUDIT_PARAMETRES.md` 183 cochées / 0 ouverte ; le portail appartient au plan
  `PLAN_AUDIT_DOCUMENTS.md` (229 / 1). Aucune tâche écrite à finir : la campagne commence par la recherche.
- Quota au départ : 30 % (« Weekly · all models », remise à zéro le 02/01/2027 à 11:00 UTC).
- Sessions cloud : SIX sessions NEUVES, une par module, demandées le 01/01/2027 dans l'environnement cloud par défaut
  (l'application ne lisait pas les environnements nommés) : « L5 research — Paramètres / Portail client / Documents /
  Notifications / Tâches et agenda / Rôles et connexion ». Leurs lanes tournent sur sonnet. Chacune pousse sur
  `l5-pp/recherche-<module>` ou, si elle ne peut pousser que sa propre branche, sur celle-ci (chercher alors le dossier
  `recherche/` sur les branches `claude/*` récentes). Une session qui ne peut pas ouvrir de pages écrit
  `recherche/<module>-BLOQUE.md` et s'arrête : la relancer alors dans l'environnement « Research (open web) ».
- **01/01/2027, 15:05 UTC : les six sessions neuves se sont arrêtées au premier contrôle.** L'environnement cloud par
  défaut n'ouvre que quelques sites ; chacune a poussé `recherche/<module>-BLOQUE.md` sur `l5-pp/recherche-<module>`.
  Aucune recherche n'existe. À relancer dans l'environnement « Research open web » (accès complet ; il n'accepte que les
  sessions démarrées chez lui), avec le même brief, en continuant ces branches.
- Erreur à ne pas refaire : la recherche avait d'abord été envoyée à six ANCIENNES sessions cloud d'autres campagnes ;
  Reda : « you were supposed to start your own cloud sessions ». Elles ont reçu un message d'arrêt ; ce qu'elles auraient
  poussé (par exemple `origin/claude/brave-goldberg-bgiwb2` pour les Paramètres) n'est pas la recherche de la campagne.
- Pour les tours suivants : écrire aux sessions NEUVES de cette campagne, jamais à une vieille session d'une autre.

## Où sont les choses
- Notes : `docs/audits/l5-parametres-portail/` sur `l5-pp/notes` (poussée, sans PR).
- Brief des sessions de recherche : `brief-recherche.md`. Inventaires tirés du code : `inventaire-parametres.md`,
  `inventaire-portail.md`, `inventaire-documents.md`, `inventaire-notifications.md`, `inventaire-taches.md`,
  `inventaire-roles.md`. Usage réel lu en production : `usage-prod.md`.
- Claims : `app:parametres`, `app:portail`, `app:ged`, `app:documents`, `app:notifications`, `app:taches`, `app:roles`, `app:authentication` (bail 6 h, à renouveler à chaque reprise ; relâcher après le dernier merge).
- Préfixe des branches : `l5-pp/`. Une seule PR ouverte à la fois pour la campagne.

## Lots prévus (à confirmer après la recherche)
1. Recherche (cette session + six sessions cloud neuves) — sans code.
2. Paramètres : étape 0 à l'écran, maquette de la coque (rangement, recherche, enregistrement), décisions de Reda.
3. Portail client : étape 0 à l'écran et au téléphone, maquette du parcours client, décisions de Reda.
4. Documents, puis Notifications, Tâches et agenda, Rôles et connexion (un lot chacun) : étape 0 à l'écran et au téléphone, maquette, décisions de Reda.
5. Construction, un écran ou deux ou trois petits par session, preuve à l'écran, coche stricte.

## Pas encore fait
- Lecture des trois modules à l'écran avec chaque rôle ; coût d'interaction des trois tâches principales.
- Contrat de sortie, registre, gel des chiffres servis (avant le premier lot de code).
