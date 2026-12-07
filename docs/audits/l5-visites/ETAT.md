# L5 visites — état du chantier (à lire EN PREMIER pour reprendre)

Historique des points précédents : `etat-archive.md`. Vague 1 (AVIS1-43) mergée sur `main` par PR #1601
(`48ede4fc3e`), NON déployée.

## REPRENDRE ICI — point du 06/12/2026 (finale L5 MERGÉE : #1630 → `e979f4130d`, non déployée, instrument démonté)

- **#1630 MERGÉE** (`e979f4130d`), **à déployer par Reda** (`scripts/deploy-prod.ps1`). Aucune PR du module ouverte.
  Instrument démonté (conteneurs, réseau, base `l5vis`, écran 4061, `l5vis.env`). Le texte ci-dessous décrit ce
  qu'elle porte et le verdict du contrat.

- #1617, #1624, #1626, #1627, #1628 MERGÉES et **déployées par Reda** (serveur sur `540c7c4e75`).
- **#1630** (`dev-visites-l5-finale`, tête `02e52a131a`) = la finale : seule PR du module, auto-merge demandé,
  Auto-fix allumé. Après son merge : « mergé — à déployer par toi », puis démonter l'instrument (`l5vis-*`,
  réseau `l5vis-net`, base `l5vis`, `vite preview` 4061, `l5vis.env`).
- Ce qu'elle porte : rappel client selon la date + `perime` ; retard visible (Ma journée, visite, liste des
  retards) ; rappel au technicien ; démarrer et photographier en 2 gestes ; cibles 48 px ; tableau de bord
  accessible ; journée et visites du jour gardées sur l'appareil ; carte : visites validées et « client signé » en
  deux calques masqués par défaut (décision de Reda du 05/12) ; spec d'acceptation recalée (3 passes vertes).
  Preuves : `docs/audits/acceptation/AVIS/traces/2026-12-06/preuves-finale.md`, enregistrement `2026-12-06-2b4256639`.
- **Verdict du contrat après la finale** : K5 atteint, K6 atteint (démarrer 2, photo 2), K7 atteint, K9 atteint,
  K11 0 bloquant, K13 6/6. **Non atteints** : K8 (beauté, 2 paires sur 6 — AVIS341), K12 (appli rouverte hors
  ligne bloquée — AVIS340 ; photo hors ligne sous WebKit corrigée mais pas rejouée — AVIS343). Messages hors
  ligne en double : AVIS342.
- Restent à Reda : déployer, AVPH1 sur un vrai iPhone (avec AVIS343), l'étape « vraie vie ».
- Leçons de la finale : trois gardes `stage-names` rouges sur des ajouts (exception large sans journal, `catch`
  vide attribué à la fonction du dessus, commentaire de fin de ligne lu comme une promesse en prose) ; les jouer
  en local avant de pousser (`check_except_larges.py`, `check_frontend_errors.py`,
  `scripts.tests.test_check_choices_declares`). Un `Files:` hors du propriétaire fait refuser la tâche
  (`check_ownership.py`).

## Point précédent — point du 06/12/2026 ~00:45 UTC (#1627 mergée, aucune PR ouverte, instrument démonté)

- #1617 (`504ed7d1dc`), #1624 (`8cc5b86939`), #1626 (`6645021820`), #1627 (`2e49f06dc4`) MERGÉES, **rien n'est
  déployé** (geste de Reda : `scripts/deploy-prod.ps1`). Aucune PR du module ouverte, claims libérées.
- **56 tâches prouvées en direct.** Restent `[BLOCKED]` : AVPH1 (vrai téléphone, avec Reda), AVIS4 (sans objet
  avant L4).
- Instrument DÉMONTÉ (conteneurs `l5vis-*`, réseau, base `l5vis`, `vite preview`, `l5vis.env`). Pour un prochain
  tour : le relancer par `scratchpad/instr/lancer.sh` (le fichier d'environnement est à régénérer) ; le checkout
  `visites-instr` reste détaché sur `509957411f`.
- Leçon du tour 8 : toucher `crm/visites_rdv.py::book_appointment` demande de recapturer son empreinte dans
  `apps/crm/golden/services_split_ast.json` (garde SPL1, rouge en CI sinon).
- Suivis non faits : « Niveau statique : 12 » sans unité sur la page Vérifier ; repli 404 d'AVIS12 et refus serveur
  sous la signature d'AVIS31 non rejoués en direct (tenus par leurs tests) ; coût de session non mesuré
  (`cout_session.py` n'a rien rendu) ; niveaux suivants de L5 (gardes par classe, WebKit, semaine simulée, vraie
  vie avec Reda).

## Point précédent — 05/12/2026 ~23:50 UTC (#1627 = tour 8 en CI)

- **#1627** (`dev-visites-l5-t8`) ouverte, seule PR du module, auto-merge demandé, Auto-fix allumé. Elle porte : un
  seul bandeau « Hors ligne » (état réseau partagé), heure de visite à la minute depuis `book_appointment`, lien
  WhatsApp de la carte comme le serveur, clauses réécrites d'AVIS22, 12, 31, 3, 5 et leur preuve (enregistrement
  `2026-12-05-509957411`) → **56 tâches prouvées**. Après merge : « mergé — à déployer par toi », libérer les claims
  (`app:crm app:visites file:docs/plans/PLAN_AUDIT_LEAD.md`, propriétaire `DESKTOP-APTAHF6/dev-visites-l5-t1`),
  démonter l'instrument.
- Restent : AVPH1 (vrai téléphone, avec Reda), AVIS4 (sans objet avant L4). Le 403 technicien du tour 7 n'existe pas.
- Vu en passant, non corrigé : « Niveau statique : 12 » sans unité sur la page Vérifier.

## Point précédent — 05/12/2026 ~23:00 UTC (#1626 mergée, aucune PR ouverte)

- #1617 (`504ed7d1dc`), #1624 (`8cc5b86939`), #1626 (`6645021820`) MERGÉES, **rien n'est déployé** (geste de Reda :
  `scripts/deploy-prod.ps1`). Aucune PR du module ouverte, claims libérées. **51 tâches prouvées en direct.**
- Prochain tour (session neuve conseillée) : réécrire la clause périmée d'AVIS22, AVIS12, AVIS31, AVIS3, AVIS5
  (voir le point de 22:15 ci-dessous) puis les cocher ; les trois défauts vus en passant ; AVPH1 sur un vrai
  téléphone avec Reda ; puis les niveaux suivants de L5 (gardes par classe, WebKit, semaine simulée).
- Instrument encore debout (à démonter en fin de campagne) : conteneurs `l5vis-django`, `l5vis-redis`, `l5vis-minio`,
  réseau `l5vis-net`, base `l5vis`, `vite preview` sur 4061, `scratchpad/l5vis.env`.

## Point précédent — 05/12/2026 ~22:15 UTC (#1624 mergée, #1626 = tour 7 en CI)

- #1624 MERGÉE (commit `8cc5b86939`), non déployée. **#1626** (`dev-visites-l5-t7`) ouverte, seule PR du module,
  auto-merge demandé, Auto-fix allumé. Après son merge : « mergé — à déployer par toi », puis libérer les claims
  (`plan_claims.py release --owner "DESKTOP-APTAHF6/dev-visites-l5-t1" app:crm app:visites
  file:docs/plans/PLAN_AUDIT_LEAD.md file:docs/plans/PLAN_AUDIT_TRANSVERSE.md`).
- #1626 porte : bandeau général « Hors ligne » par la sonde réseau ; enregistrement `2026-12-05-6bda1f0cf` :
  AVIS71, AVIS320, AVIS41 (orchestrateur) + AVIS23, AVIS20, AVIS35 (relecteur neuf) → **51 tâches prouvées**.
- Restent `[BLOCKED]` : AVIS22 (« Vérifier et terminer » à 100 % non rejoué + libellé « Visite complète à N % »),
  AVIS12 (forme servie `{messages:[…]}` ≠ texte), AVIS31 (« Compte rendu PDF » dans l'en-tête d'une visite terminée,
  plus sur Vérifier), AVIS3 (`?forme=resume` ignoré, la forme courte vit à `/resume/`), AVIS5 (409 `state_conflict`
  là où le texte écrit 400) : le code est prouvé, la CLAUSE du texte est à réécrire (décision de plan) avant de
  cocher ; AVIS4 (sans objet avant L4) ; AVPH1 (téléphone réel, geste de Reda).
- Vus en passant au tour 7 (non corrigés) : 403 en console quand le technicien ouvre sa visite (appel
  `crm/leads/<id>/visites/` sans le droit CRM) ; `heure_debut` avec microsecondes quand le rendez-vous vient de
  `book_appointment` ; fuseau de l'image Docker de l'instrument (Casablanca = UTC+0), à vérifier en prod en lecture.
- Instrument toujours debout (`l5vis-*`, vite 4061) sur `6bda1f0cf7` ; données d'essai du tour 7 : visites 139-143.

## Point précédent — 05/12/2026 ~21:40 UTC (tour 7 préparé sur une branche, #1624 en fin de CI)

- **Une seule PR ouverte à la fois** (consigne de Reda). #1624 (`dev-visites-l5-t4`, tête `48177637f9`) : CI presque
  finie, auto-merge demandé. Le tour 7 attend sur la branche `dev-visites-l5-t7` (poussée, SANS PR, tête
  `437679fa44`) : ouvrir sa PR seulement quand #1624 est mergée (refusionner `origin/main` d'abord).
- Tour 7, fait par l'orchestrateur en direct : défaut trouvé et corrigé — le bandeau général « Hors ligne » du Layout
  croyait `navigator.onLine` (affiché avec le réseau présent) ; il passe par la sonde (`lib/sondeReseau.js`,
  `ui/OfflineState.jsx`, test dans `visitesOffline.test.jsx`). Prouvées et cochées : AVIS71, AVIS320, AVIS41
  (enregistrement `2026-12-05-6bda1f0cf`) → **48 tâches prouvées** une fois le tour 7 mergé.
- **Liste exacte des tâches encore `[BLOCKED]`** (la liste du point précédent était incomplète) : AVIS3, AVIS5,
  AVIS12, AVIS20, AVIS22, AVIS23, AVIS31 (échec au tour 1, corrigées depuis par les AVIS3xx mais jamais rejouées),
  AVIS35 (jamais jouée), AVIS4 (« sans objet avant L4 »), AVPH1 (téléphone réel). Un relecteur rejoue les huit
  premières sur l'instrument : rapport attendu dans le dossier de notes des sessions, `rapport-rejeu-t7.md`
  (brief : `brief-rejeu-t7.md`). À son retour : enregistrement + coches sur `dev-visites-l5-t7`, corrections s'il en
  trouve.
- Instrument : `visites-instr` détaché sur `6bda1f0cf7` (écran reconstruit, serveur inchangé).
- Suivis non faits : deux bandeaux « Hors ligne » superposés sur les écrans de visite quand le réseau est vraiment
  coupé ; `lib/contactLinks.js::waHref` accepte un numéro étranger sans « + » que le serveur refuse (décision
  produit, fichier partagé) ; boutons de période du tableau de bord à 32 px (fichier d'une autre équipe).

## Point précédent — 05/12/2026 ~20:35 UTC (#1624 en CI, tour 6 rejoué)

- PR #1624 (`dev-visites-l5-t4`), tête `48177637f9`, auto-merge demandé, Auto-fix allumé, CI en cours. Elle porte en
  plus : le test d'`envoyerLot` rangé dans `src/api/stockApi.test.js` (garde AMET84 : pas de fichier de test neuf),
  l'enregistrement `2026-12-05-b0abd841f` (AVIS70, AVIS50 → **45 tâches prouvées**), les six corrections des tours
  4-5 revues à l'écran (toutes tiennent). Après merge : « mergé — à déployer par toi », libérer les claims.
- Restent sans preuve : AVIS71 (« Hors ligne » seulement après une vraie requête ratée : non prouvé, le bandeau
  s'affiche aussi avec la sonde simulée en 200 sous émulation hors ligne — à trancher en lisant `useEtatFileVisites`),
  AVIS41 (reprise non exercée sur une ligne réelle), AVIS320 (échantillon de contrat de la ligne de liste à créer),
  AVPH1 (caméra), AVIS4 (sélecteur sans écran), AVIS3, AVIS5 (écartés-faux).
- Instrument : `visites-instr` détaché sur `b0abd841ff`, comptes remis à neuf par le relecteur du tour 6 (visites
  132-138 ; les 125/126/131 n'existent plus). À démonter en fin de campagne (conteneurs `l5vis-*`, réseau
  `l5vis-net`, base `l5vis`, `vite preview` 4061, `scratchpad/l5vis.env`).
- Risque ICU confirmé hors navigateur : Node (ICU 78.3, tz 2026b) rend 20:17 pour 19:17 UTC à Casablanca ; le
  navigateur de l'instrument rend l'heure juste. Un navigateur à l'ICU ancien afficherait +1 h.

## Point précédent — 05/12/2026 ~20:00 UTC (#1617 MERGÉE, #1624 ouverte = tours 4 et 5)

- **PR #1617 MERGÉE sur `main` à 19:45 UTC (`504ed7d1dc`) — NON déployée (« mergé — à déployer par toi »).** Contenu :
  tours 1 à 3, fusion de #1610 / #1611 / #1615 / #1616, correctif de couture S1 (photo du client de la pré-visite :
  500 → servie par la route de la visite), 35 tâches prouvées.
- **PR #1624 (`dev-visites-l5-t4`), OUVERTE, auto-merge demandé, Auto-fix allumé** : enregistrement d'acceptation
  `2026-12-05-a0f6aca15` (8 tâches de plus : AVIS53, 49, 301, 150, 151, 44, 60, 61 → **43 prouvées**), correctif
  AVIS323 (vue Semaine : mêmes heures pointées que la carte du jour), lane `avis-t5-ecran` pliée (compteurs sans la
  photo du client, un seul message d'envoi en file, plus d'alerte brute sur un lot de visites, unité dite une fois,
  double envoi des mesures bloqué). CI en cours. Branche locale = `dev-visites-l5-t4` dans `elastic-vaughan-cef042`.
- Règle de Reda : UNE seule PR ouverte à la fois ; lanes = branches sans PR ; PR suivante seulement après merge.
- **Tour 6 (après merge de #1624)** : reconstruire l'instrument (`visites-instr`, actuellement sur `a0f6aca154`) sur
  `main`, rejouer en direct les 6 corrections non vues à l'écran (AVIS323 Semaine, V1-V5 de
  `brief-lane-t5-corrections.md`), puis les tâches encore sans preuve : AVIS320 (ordre des clés : il manque un
  échantillon de contrat de la ligne de liste), AVIS71 (« Hors ligne » seulement après une vraie requête ratée,
  `storage.persist()`), AVIS70 (les autres chiffres), AVIS50, AVPH1, AVIS4, AVIS41 ; AVIS3 et AVIS5 restent
  « écarté-faux ». Briefs de rejeu réutilisables : `brief-rejeu-t4.md`, `brief-rejeu-t4b.md` (dossier de notes).
- Leçon de couture : une fusion de `main` qui touche une fonction dont NOUS avons changé la signature
  (`_visite_url_photo`) passe sans conflit et casse à l'exécution — grep des appelants après chaque fusion.
- Claims gardées : `app:crm`, `app:visites`, PLAN_AUDIT_LEAD, PLAN_AUDIT_TRANSVERSE (renouvelées 19:50 UTC, owner
  `DESKTOP-APTAHF6/dev-visites-l5-t1`) ; libérées : installations, reporting, ANALYSE, CHANTIERS ; DEPLOY « perdu »
  (pris depuis l'ancien worktree). À libérer après le dernier merge.
- Quota hebdomadaire 19 % à 19:55 UTC ; contexte de la session d'orchestration 85 % : ouvrir une session neuve sur
  ce fichier pour le tour 6.
- Suites ouvertes inchangées (point de 18:25) + : `waHref` trop permissif côté écran ; boutons de période du
  tableau de bord 32 px ; modale d'accueil qui revient ; `src/lib/maplibreDefault.test.js` échoue au chargement en
  local (non investigué, hors visites).

## Point précédent — 05/12/2026 ~18:25 UTC (tour 3 plié dans #1617, CI en cours)

- **Consigne de Reda (relayée 18:15 UTC) : UNE seule PR ouverte à la fois pour le L5 visites.** Les lanes poussent des
  branches, jamais de PR ; une PR par tour, ouverte seulement quand la précédente est mergée ; aucune session lancée
  qui ouvrirait sa PR.
- PR #1617 (`dev-visites-l5-t1`), tête `df9894d3fc` : `main` fusionné jusqu'à #1610 (hors ligne iPhone : son vidage
  remplace celui d'AVIS49, `opsEnAttente` gardé), **35 tâches prouvées et cochées** (5 de plus au tour 3 : AVIS300, 45,
  46, 51, 58, ajoutées à l'enregistrement `2026-12-05-1c71deff1`), corrections du tour 3 pliées (lanes
  `avis-t3-serveur` : `checklist[].champs` servi ; `avis-t3-ecran` : qualification 48 px, légende en date française,
  vue Semaine alignée sur la vue Jour, « Prévue » pour `brouillon`, Vérifier lit le libellé servi). CI en cours.
  Vert → `gh pr merge 1617 --auto --merge` ; « mergé — à déployer par toi » ; libérer les claims.
- Branche locale de pli : `dev-visites-l5-t3` dans `elastic-vaughan-cef042` (= tête poussée).
- **Tour 4 (PR suivante, après le merge)** : reconstruire l'instrument sur la tête, rejouer AVIS53 (libellés servis),
  AVIS49 (vidage de #1610), AVIS301 (délai dépassé, qualification, jalon, Terminer), AVIS320 (ordre des clés), et les
  tâches d'autres équipes jamais prouvées : AVIS70 (ce qu'ouvrent les chiffres), AVIS50, AVIS44, AVIS60, AVIS61, AVPH1,
  AVIS4, AVIS41. Rapport du tour 3 : trace `preuves-T3.md` de l'enregistrement.
- Suites à planifier (non faites) : `lib/contactLinks.js::waHref` accepte un numéro étranger sans « + » que le serveur
  refuse (`33612345678`) → la carte offre wa.me, le dialogue dit « Aucun numéro WhatsApp exploitable » ; la carte ne
  vérifie ni « ne plus contacter » ni le droit `client_pii_voir` (à établir) ; boutons de période du tableau de bord
  32 px (fichier d'une autre équipe) ; modale d'accueil qui revient à chaque navigation complète ; aucune borne
  plausible déclarée dans `visite_checklist.py` (AVIS53 : l'avertissement n'a rien à lire) ; plus les suites du point
  de 17:35.

## Point précédent — 05/12/2026 ~17:35 UTC (tour 2 clos côté code ; CI en cours ; tour 3 = preuves restantes)

- PR #1617 (`dev-visites-l5-t1`), tête poussée `e140d134f9` : tour 1 (≈ 40 tâches), corrections du tour 2, `main`
  fusionné jusqu'à #1611 / #1615, trois enregistrements d'acceptation (`2026-12-05-ac2ad6113`, `-a5714a3ff`,
  `-1c71deff1`) = **30 tâches prouvées et cochées**. CI en cours sur cette tête (le run de `1c71deff10` a été
  remplacé avant son verdict). Vert → `gh pr merge 1617 --auto --merge` ; dire « mergé — à déployer par toi ».
- Le pli se fait désormais dans le worktree de la session (`elastic-vaughan-cef042`, branche locale `dev-fold-t1b`) :
  un hook refuse d'écrire dans un autre worktree. `visites-fold` est PÉRIMÉ (fusion de main interrompue, à jeter).
  Notes : écrites sans checkout (index temporaire + `commit-tree`).
- Instrument : `visites-instr` détaché sur `1c71deff10` (même code que la tête, qui n'ajoute que des docs), front
  construit, `l5vis-django` 8061, `vite preview` 4061. À démonter en fin de campagne.
- **Tour 3 en vol** : un agent rejoue en direct les tâches livrées sans preuve — les nôtres : AVIS300, 45, 46, 320,
  53, 58, 51, 49, 301 ; celles d'autres équipes déjà sur ce code : AVIS70, 50, 44, 60, 61, AVPH1, 4, 41. Brief :
  `side-session-notes/…/brief-rejeu-t3.md`. PASS → 4e enregistrement d'acceptation + coches (PR suivante, docs).
- Suites connues, non faites : pas d'échantillon de contrat pour la ligne de liste (AVIS320, `check_api_shapes` ne
  sait pas la lier) ; décision ouverte « un devis envoyé AVANT la visite lève-t-il "validée sans devis" ? » (laissé :
  non) ; délais mesurés depuis `date_creation` et non `date_origine` ; deux tableaux du responsable coexistent
  (`/visites/delais` et `/visites/tableau-de-bord`) ; `.page{max-width:1200px}` bat `max-w-[…]` sur 5 autres écrans
  (déduit) ; écarts mineurs du rejeu final (dialogue « Aucun numéro WhatsApp exploitable » alors que la carte offre
  wa.me ; vue Semaine « Prévue » pour une visite « En route » + « · » orphelin ; liste bureau « Brouillon » vs
  « Prévue » ; date ISO dans « Planning de la semaine du 2026-11-30 ») ; risque ICU / fuseau sur vrais navigateurs.
- Claims : `DESKTOP-APTAHF6/dev-visites-l5-t1`, encore ≈ 3 h à 17:20 UTC ; à libérer juste après le merge.

## Point précédent — 05/12/2026 ~16:50 UTC (tour 2 : corrections pliées, fusion de main #1611 en cours)

- PR #1617 (`dev-visites-l5-t1`), dernière tête poussée `a5714a3ffb` ; en LOCAL dans `visites-fold` (non poussé) :
  acceptation du tour 2 (2 enregistrements, 21 tâches cochées), lanes `avis-t2-preuves` et `avis-t2-retouches` pliées,
  correctif du seul rouge serveur du run d'`a5714a3ffb` (échantillon `tableau_de_bord_liste.json` + `ville`), et une
  fusion de `origin/main` (#1611, passe beauté d'une autre session) ARRÊTÉE sur des conflits dans
  `MaJourneePage.jsx`, `PlanifierVisitePage.jsx`, `VisitesListPage.jsx` et leurs tests : un agent les résout
  (structure de main, nos comportements par-dessus) ; `docs/CODEMAP.md` : prendre un côté puis
  `codemap_fingerprint.py --write`. Main a porté le plafond de morceaux à 635.
- Ensuite : commit de la fusion, gardes (`check_*`, eslint, vitest visites), push, CI ; reconstruire l'instrument,
  rejouer Ma journée / liste / Planifier (écrans refondus par #1611 : AVIS323, 331, 332, 333 à re-prouver) et les
  retouches (AVIS45 48 px, AVIS326 écran de fin, AVIS328 champ masqué, AVIS333 640 px, AVIS335 modale, AVIS329 PDF) ;
  enregistrement d'acceptation ; merge par la file ; libérer les claims (TTL ≈ 22:50 UTC).
- Tour 2, constats : `T2/constats.md`. Établi : Casablanca = UTC+0 au 05/12/2026 (tzdata 2026.6, conteneur et hôte) ;
  le « défaut de fuseau » d'AVIS47 était un faux positif. Ouvert, à l'échelle du dépôt : un navigateur dont l'ICU
  date d'avant ce changement affiche +1 h avec `timeZone: 'Africa/Casablanca'` (suivi à proposer).
- Laissés bloqués, connus : AVIS53 (bornes non servies), AVIS327 (dialogue Rester / Quitter non observé), AVIS58
  (état de synchro non joué), AVIS338 (aucun badge ambre dans le jeu), AVIS3, AVIS5, les plafonds `max-w-[…]` battus
  par `.page` sur 5 autres écrans visites (déduit, non mesuré).

## Point précédent — 05/12/2026 ~15:25 UTC

- PR #1617 (`dev-visites-l5-t1`), tête `39a255ed7c` : tour 1 entier plié (≈ 40 tâches), rouges CI du premier run
  corrigés (lanes `avis-ci-t1` et `avis-ci-t1-serveur` pliées, instantané OpenAPI repris de l'artefact CI, CODEMAP
  réparé). Run CI en cours sur cette tête ; non mergé.
- Instrument : sert `ac2ad6113b` (migration 0015 appliquée, build refait, contrôle « instrument sur »).
- Tour 2 : constats dans `T2/constats.md`. En vol : `lane/avis-t2-serveur` (12 points), `lane/avis-t2-ecran`
  (9 points), un agent de preuves en direct (≈ 35 tâches, comptes `rv_t1acc` / `rv_b1acc`).
- Ensuite : plier les deux lanes (`resplan.py` inutile : aucune ligne de plan), pousser, CI ; reconstruire
  l'instrument sur la tête ; rejouer les tâches corrigées ; écrire l'enregistrement d'acceptation du tour 2 et
  cocher les tâches à PASS ; merge par la file ; libérer les claims (TTL ≈ 22:50 UTC).
- Captures Playwright : seulement sous `C:\dev	aqinor-os\logs
ightly-qa\playwright\`.

## Point précédent — 05/12/2026 (tour 1, corrections partie b en vol)
- Quota hebdomadaire ~5 % à 16:00 UTC (remise 12/12 11:00).
- **Branche d'intégration `dev-visites-l5-t1` (PR #1617, PRÊTE, Auto-fix allumé), tête `5fe60d95a9`** : acceptation
  du tour 1 (25 tâches cochées), vague 2 délais (AVIS300, 45, 46), partie a entière (AVIS47-49, 51-59, 62, 301-303),
  partie b déjà pliée : AVIS320-322 (t1b-l0), 329 (t1b-pdf), 337-338 (t1b-chrome), 339 (t1b-serveur). `origin/main`
  fusionné deux fois (#1612 puis #1614 annotation : conflits résolus à la main, dont `_vignette(octets,
  annotation=None, largeur_max=None)` et la visionneuse de la revue = carrousel AVIS322 + PhotoAnnotee/annoter).
  CI en cours sur cette tête (première exécution des tests serveur : AVIS320, AVIS339, AVIS302 jamais joués en local).
- **Lanes en vol (base = tête ci-dessus)** : `lane/avis-t1b-terrain` (AVIS323-326), `lane/avis-t1b-saisie`
  (AVIS327-328, opus), `lane/avis-t1b-liste` (AVIS331-333), `lane/avis-t1b-couture` (AVIS334-336 + AVIS330).
  Brief commun : `side-session-notes/…/brief-lane-t1b.md`. Pli : `git merge --no-ff origin/lane/…` depuis
  `.claude/worktrees/visites-fold` ; le conflit de `PLAN_AUDIT_LEAD.md` (DONE LOG) se résout par
  `scratchpad/resplan.py <fichier>`.
- **RENUMÉROTATION** : nos anciens AVIS44 / 50 / 60 / 61 = **AVIS300 / 301 / 302 / 303**. Registre partagé des ids :
  `side-session-notes/…/ids-avis-vague2.md` (nous : 45-49, 51-59, 62, 300-303, 320-399).
- **Sessions parallèles (PR pas à nous)** : #1612 et #1614 MERGÉES ; ouvertes : #1610 hors ligne iPhone, #1611 beauté
  Ma journée / liste / Planifier, #1615 tableau de bord du responsable, #1616 pré-visite. Chaque merge de l'une
  remet #1617 en conflit (CI ne part pas tant que le conflit dure) : refusionner `origin/main` aussitôt.
- Claims : renouvelées à 16:50 UTC depuis CE worktree (le bail est lié au worktree de prise ; `renew` depuis
  `visites-fold` répond « PERDU » à tort). PLAN_AUDIT_DEPLOY pris depuis `visites-fold`.
- AVIS3 et AVIS5 : écartés-faux, restent `[BLOCKED … rejeu dû au tour 2]`.
- Écarts connus à rejouer au tour 2 : AVIS53 dormante (aucune borne `min_plausible` servie, wizard ne passe pas
  `bornes`) ; AVIS56 lit `getVisite` au toucher (ma-journee ne sert pas le téléphone) ; AVIS322 heure de photo absente
  tant que le serveur ne sert ni `prise_le` ni `cree_le` ; AVIS329 PDF non rendu (WeasyPrint absent du poste) ;
  AVIS337/338 contrastes non mesurés en direct.
- **Ensuite** : plier les 4 lanes, CI verte, couture sur l'instrument (avancer `visites-instr` sur la tête,
  `npm run build`, `controle.sh`, vues « après »), critique du diff serveur (Fable : ≥ 40 tâches pliées), `gh pr merge
  --auto --merge` → « mergé — à déployer par toi » ; relâcher les claims ; tour 2 = contre-vérification + preuves en
  direct de toutes les tâches `[BLOCKED … tour 2]`. Démontage de l'instrument à la toute fin.

## Journal du tour 1 jusqu'à 13:20 UTC (archive)
- Quota « Weekly · all models » 80 % à 09:40 UTC (remise à zéro 11:00 UTC), Fable 97 %. Disque C: 26 Go libres,
  8 cœurs, mémoire libre 1,9-2,7 Go / 16 → **2 agents à navigateur à la fois au plus**.
- Claims prises (hôte `<hostname>/dev-visites-l5-t1`) : PLAN_AUDIT_LEAD, TRANSVERSE, ANALYSE, CHANTIERS ; apps visites,
  crm, reporting, installations. `renew` à chaque point d'étape ; `release` après le merge du tour.
- Types d'agents légers présents dans `.claude/agents/` mais NON offerts à cette session → repli `general-purpose`
  (modèle explicite à chaque appel).
- **Instrument monté** (`T1/instrument.md`) : worktree `.claude/worktrees/visites-instr` (origin/main@51378db3c,
  npm ci propre, Playwright 1.65 + chromium-1254 + webkit-2388 installés), image `erp-agentique-django_core`
  CONSTRUITE (absente du poste), conteneurs `l5vis-django` (127.0.0.1:8061, 3 Go), `l5vis-redis`, `l5vis-minio`
  (MinIO à soi, clés locales), réseau `l5vis-net`, base `l5vis` clonée de `test_erp_db_base` + migrate + seed_demo +
  semis `scratchpad/instr/semer.py` (9 comptes `rv_*`). Front `vite preview` 127.0.0.1:4061. Lanceur, contrôle et semis :
  `C:/Users/kasri/AppData/Local/Temp/claude/s/479279188307/scratchpad/instr/` (hors dépôt, à recopier si perdu).
- Contrôle du tour 0 de l'instrument (05/12 09:42 UTC), sortie : `instrument sur` (après ajout à la liste blanche de
  `GPG_KEY`, empreinte PUBLIQUE de la clé de signature de Python posée par l'image de base, et des clés MinIO locales).
- En vol : rejoueur d'acceptation `acc` (preuves en direct des tâches AVIS `[BLOCKED…]` → `T1/acceptation-avis.md`),
  relecteur `F1` (technicien, fonction, iPhone WebKit). À lancer ensuite, deux par deux : `S1` (simplicité iPhone,
  rv_t1s), `B1` (beauté iPhone, rv_t1b), `F2` (bureau fonction 1440×900, rv_b1f : revue, planning, lead → visite,
  couture fiche client / chantier / calendrier / carte), `B2` (bureau beauté clair + sombre, rv_b1b).
- Puis : enregistrement d'acceptation `docs/audits/acceptation/AVIS/<date>-<sha9>.md` + `.results.json`, coches des
  tâches PASS ; consolidation (`gabarits/consolidation.md`) ; lanes de correction + vague 2 (annotation photo, tableau
  de bord des délais lead → visite → devis, points ouverts ci-dessous) ; couture ; CI ; critique du diff serveur ;
  merge par la file — « mergé — à déployer par toi ».
- **11:05 UTC** — fenêtre hebdomadaire rouverte : quota 0 % (prochaine remise 12/12 11:00). Mémoire libre 0,7 Go
  (le poste est partagé avec plusieurs autres sessions Claude : ~40 processus Python de leurs gardes, NON tués — pas
  à nous) → toujours 2 agents à navigateur au plus ; F1 a eu des `TimeoutError` Playwright (saturation, pas un constat).
- **Lane vague 2 `v2-delais` livrée** (agent sonnet, worktree) sur `origin/lane/avis-v2-delais` : AVIS44 `e652416169`
  (sélecteur `delais_visites`, `GET /api/django/visites/visites/delais/?jours=30`, droit `visites_valider`, contrat
  `delais.json`, 7 tests dans `test_vta16_leads_recherche.py`), AVIS45 `faab0576c9` (`VisitesDelaisPage.jsx`, route
  `/visites/delais`, lien depuis la liste d'équipe), AVIS46 `d44ad5fa10` (CODEMAP). NON vérifiés par la lane :
  `check_api_shapes.py` (bloqué > 25 min, poste saturé), `ci_guards stage-names` / `backend-lint-fast`, eslint, vitest,
  pytest → à lancer au pli. Seuils : 2 j ouvrés terminée→validée, 3 j ouvrés validée→devis, 5 j lead sans visite.
  À plier dans `dev-visites-l5-t1` (branche poussée, = origin/main@51378db3c au départ).
- **12:30 UTC — acceptation jouée** (rejoueur `acc`, opus) : 34 tâches AVIS, **24 PASS, 7 FAIL, 3 NA**
  (`T1/acceptation-avis.md`). FAIL : AVIS3 (`?forme=resume` ignoré, paramètre inconnu en 200), AVIS5 (PATCH lead
  date passée → 409 au lieu de 400 nommant `visite_prevue_le`), AVIS12 (aucun écran ne passe `visiteId` à
  `MessageVisiteDialog` : messages de la visite inaccessibles depuis le lead), AVIS20 (file hors ligne non vidée au
  démarrage à froid en ligne), AVIS22 (barre d'actions 44 px et recouverte par la barre d'onglets), AVIS23
  (`ma-journee` ne sert pas `heure_debut` → « sans heure », tri cassé ; bouton 44 px), AVIS31 (boutons signature /
  compte rendu 44 px). NA : AVIS4, AVIS38, AVIS41 (migration 0014 appliquée sur `l5vis`). AVIS7/37 : GPS relu en base
  par l'orchestrateur (visite 63 : 33.5731 / -7.6298 / précision 10). Agent d'enregistrement (sonnet, worktree) en vol :
  `docs/audits/acceptation/AVIS/2026-12-05-51378db3c.md` + coches `[x]` des PASS sur `dev-visites-l5-t1`.
- **F1 fini** (19 constats : S1 1, S2 7, S3 8, S4 3 — `T1/F1.md`). S1 : mesures saisies hors ligne perdues après
  fermeture/réouverture (K12). S2 : « sans heure » (= AVIS23), vignettes photo 404 pour le technicien, messages client
  absents côté technicien (≈ AVIS12), « Vérifier et terminer » caché sous la barre du bas (≈ AVIS22), qualification
  pré-remplie sur une visite jamais qualifiée, retour terrain expiré non mis en file puis perdu, 404 photo lents qui
  saturent. Gestes K6 : démarrer 2 OK, reprendre 2 KO, photo 3 KO.
- **Lane délais pliée** dans `dev-visites-l5-t1` (`b95ba27bd1`) + correctif orchestrateur `7a3d5dfb0e` (eslint
  `set-state-in-effect`, test des libellés répétés) ; eslint vert, vitest 4/4, check_api_shapes vert ; flake8 = seuls
  des E501 préexistants ; `ci_guards stage-names` plante sur l'encodage cp1252 sans `PYTHONIOENCODING=utf-8` (relancé).
  Worktree de pli : `.claude/worktrees/visites-fold` (node_modules = jonction vers visites-instr).
- En vol : `F2` (bureau, fonction, liens K13, rv_b1f), `S1` (simplicité iPhone, rv_t1s). Restent : `B1` (beauté
  iPhone, rv_t1b), `B2` (beauté bureau clair+sombre, rv_b1b) — deux navigateurs à la fois au plus.
- **13:00 UTC** — enregistrement d'acceptation poussé sur `dev-visites-l5-t1` (`ca90980e3a`) : 25 cochées `[x]`
  (AVIS1, 2, 6-11, 13, 21, 24-30, 32-39), 7 FAIL → `[BLOCKED: preuve en direct ÉCHOUÉE au tour 1 … ; correction due]`,
  AVIS4/41 inchangées ; `check_acceptation` / câblage / ancres / ownership / empreinte verts. **PR brouillon #1617**
  (`dev-visites-l5-t1` → main), liée à la session, Auto-fix allumé. Gardes locales `stage-names` : 6 ÉCHEC dont des
  dépassements de délai (poste saturé) et `test_assistant_carte_erp` (peut-être réel : route `/visites/delais`
  absente de la carte de l'assistant) → à lire sur la CI.
- En vol à 13:00 : consolidation T1-a (opus, worktree ; F1 + 7 FAIL → `T1/consolidation-a.md`, registre, fiches de
  classe, tâches AVIS47+ sous `### AVIS — tour 1 corrections` du plan propriétaire, poussées sur `dev-visites-l5-t1`),
  relecteurs `F2` et `S1`. Ensuite : lanes de correction (≤ 6, file-disjointes, ≤ 5 tâches, Lane 0 d'abord si contrat
  partagé), `B1` + `B2`, consolidation T1-b (F2, S1, B1, B2), couture sur l'instrument, CI verte, critique adverse du
  diff serveur (opus, ou Fable cas a si ≥ 40 tâches pliées), PR prête + `gh pr merge --auto --merge`, release claims.
- Instrument : pour le servir sur une nouvelle tête, `git -C .claude/worktrees/visites-instr merge --ff-only
  origin/<branche>` puis `npm run build` (front) — jamais pendant qu'un relecteur s'en sert ; rejouer `controle.sh`.
- **~12:45 UTC — relecteurs finis** : F2 24 constats (S2 3 : planning « Visite #60 » sans client ni ville, lecture en
  échec affichée « aucune visite à revoir », notes du technicien absentes à la revue ; K13 5/6, chantier non vérifié ;
  planifier depuis le lead 5 gestes > 4), S1 18 (S2 1 : mesures perdues en quittant sans « Enregistrer » ; « Arrivé »
  aussi sous la barre du bas ; manquants non touchables ; « Vérifier » sans les valeurs ; visite planifiée affichée
  « Brouillon » ; badge 35), B1 11 (S2 1 = barre d'actions recouverte à CHAQUE statut, même racine que F1-009/S1-006 ;
  contraste secondaire 5,1-5,8:1, 7-9 tailles de texte, cibles 44 px, liens or 1,89:1). Script de mesure DOM
  réutilisable : `scratchpad/T1/B1/mesures.js`. En vol : `B2` (bureau beauté clair+sombre), consolidation T1-a.
  Ensuite : consolidation T1-b (F2, S1, B1, B2) — ids après ceux de T1-a.
- **~13:05 UTC — consolidation T1-a faite** (`T1/consolidation-a.md`, commit plans `2e6c5d45e` sur dev-visites-l5-t1) :
  26 vus, 24 retenus (S1 1, S2 11, S3 9, S4 3), 2 écartés `ecarte-faux` (AVIS3 : forme courte servie à `resume/`, le
  `?bidon=1` → 200 vient de `API_QUERY_PARAMS_STRICT=0` de l'instrument ; AVIS5 : 409 voulu par api-fuzz #1601) →
  AVIS3 et AVIS5 à COCHER avec cette note au prochain pli. 7 classes (`classes/K-*.md`). Tâches AVIS47-62 (lead 12,
  deploy 2 : AVIS48/62, transverse 2 : AVIS49/50). Rejeu du S1 T1-F1-012 confirmé (`registre/evenements/T1-orchestrateur.jsonl`).
  `plan_lanes.py` à lancer avec `--only AVIS47,…` (sinon les CADV ouvertes sur `visites/selectors.py` se mêlent).
  Journal K10 de `contrat.md` à compléter avec AVIS47 et AVIS60 (corrections nommées).
- Lanes (base `origin/dev-visites-l5-t1`, branches `lane/avis-t1-*`) : EN VOL `t1-l0` (AVIS47, 60, 48, sonnet, Lane 0),
  `t1-file` (AVIS49, 50, opus) ; À LANCER après le pli de la Lane 0 : `t1-saisie` (AVIS51-54, sonnet, `@after AVIS49`
  → après `t1-file`), `t1-terrain` (AVIS55-59), `t1-pdf` (AVIS61), `t1-accueil` (AVIS62). Relecteur `B2` en vol.
  Puis consolidation T1-b (F2 24, S1 18, B1 11, B2) → tâches AVIS63+.
- **13:20 UTC** — B2 fini (12 constats, 0 S1-S2 ; 3 paires sur 3 préfèrent la référence ; K6 valider = 3 gestes
  souris, « Valider » sous la ligne de flottaison). **Lane 0 pliée** dans `dev-visites-l5-t1` (`b784dd5a06` ; AVIS47
  `bbe0fde288`, AVIS60 `ccb8b9cbd1`, AVIS48 `3a896a3ea4` ; vitest 62 verts, tests Django NON exécutés → CI ; K10
  consigné dans `contrat.md` de la branche dev). En vol : `t1-file`, `t1-terrain`, `t1-pdf`, `t1-accueil`,
  consolidation T1-b. À lancer après le pli de `t1-file` : `t1-saisie` (AVIS51-54).
- Points ouverts (vague 1) : darija des messages non relue par un natif ; « détail du devis » libre imprimé au compte
  rendu ; AVIS24 calque = dernière photo.

## Demande et cadre
- Demande mot pour mot : voir `contrat.md`. Niveau L5 · régime MIXTE lu sur `origin/main@1a7cf659e` (F = 93,
  TT = 46, e2e dédiés acvi/acvi2/acvi3 + ci-visite-chantier-reception, propriétaire unité `lead` →
  `docs/plans/PLAN_AUDIT_LEAD.md`, promesses servies 7 + 3 partielles sur 10 → P = 85 %, mais la demande ajoute des
  capacités neuves → MIXTE).
- Coût annoncé : quota « Weekly · all models » 73 % au départ → k = 0 dans cette fenêtre (tour 0 seulement) ;
  L5 = coût mesuré une fois ≈ 4 600 $ au tarif API pour le calepinage ; Fable à 97 % de sa fenêtre → aucun passage Fable
  avant la réouverture.
- Poste mesuré : 8 cœurs ; **disque C: 2,7 Go libres (99 %)** ; 81 worktrees sous `.claude/worktrees` ; pile
  `acc-*` d'une autre session en marche + `erp-agentique-*`. → AUCUNE lane à worktree possible tant que la place n'est
  pas libérée (doctrine : lanes × 1 Go + 10 Go).
- Types d'agents légers (`lane-legere`, `relecteur-leger`, `verificateur-leger`) : NON offerts à cette session (chargés
  depuis la copie principale qui ne les a pas) → repli `Explore` pour la lecture, `general-purpose` sinon.

## Fait au tour 0
- Recherche : 4 lanes (solaire, terrain, conception, avis réels) → `recherche.md`, `recherche-sources.md`.
- État des lieux : `inventaire.md` (10 promesses, 10 liens manquants).
- Contrat : `contrat.md` (K1-K14, décisions D1-D4).

## Figeage (fait le 05/12, commit 98a7a8f8c5)
- `apps/visites/tests/test_l5_gel.py` + `tests/golden/*.json` (8) : gabarits toiture / point_eau / ci (6 variantes), constantes, TRANSITIONS, droits d'écriture, `gabarit_pour_lead`, qualification, manquants d'une visite vide, relevés purs — 3 tests statiques verts en local ; `GelSelecteursTests` (manquants, `releve_pour_calepinage`, `visite_feu_vert`, `releve_ci_pour_lead`, `contexte_visite_terrain`, `ma_journee`) écrits à la lecture du code, JAMAIS exécutés : leur premier passage est la CI de la vague 1 — un rouge là = corriger l'attendu d'après le code de `1a7cf659e`, jamais le code.
- Aucune lane ne modifie ces fichiers (seule régénération : `L5_GEL_REGENERER=1`, correction voulue nommée au contrat K10).

## Lanes prévues pour la vague 1 (file-disjointes ; à confirmer par `plan_lanes.py` une fois les tâches écrites)
- L0 contrat d'abord (seul sur main) : `contract_samples` visite enrichie (créneau, liens, complétude), lecture
  « visites d'un client / d'un chantier », entrée calendrier.
- L1 visites-serveur : heure + durée (D1), source unique (D2), file hors ligne complète (terminer, qualification,
  jalons, retour), complétude chiffrée, signature + compte rendu (D4), GPS à l'arrivée, surfaces plateforme.
- L2 couture CRM : lead (planification en ≤ 4 gestes avec créneau, carte visite riche), cadence, messages D3.
- L3 couture chantier + fiche client + devis : blocs « Visite technique » (photos, mesures, feu vert) en lecture via
  `visites.selectors`.
- L4 calendrier + carte (`reporting`).
- L5 écrans terrain : Ma journée (carte, semaine, « en route »), visite guidée (sections + « Vérifier »,
  barre d'actions par statut, état de synchro par élément, photos avant / après, annotation).
- L6 écrans bureau : revue à deux volets + clavier + « Demander un complément », planning (semaine × technicien,
  glisser + alternative sans glisser, conflits), tableau de bord (délais lead → visite → devis).

## Valeurs de départ / mesurées
| Valeur | Départ | Mesuré |
|---|---|---|
| c (points par tour) | 21 | — |
| quota au tour 0 | — | 73 % |

## 06/12 ~00:10 UTC (heure de Casablanca 05/12 soir) — finale en cours

- #1628 MERGÉE (`540c7c4e75`, tour 9 : unité des mesures sur la page Vérifier) — NON déployée.
- Finale du contrat de sortie lancée sur quatre sessions déjà en place, mesure seule, sans PR, rapports attendus dans
  le dossier de notes partagé (`rapport-finale-A.md` … `-D.md`, brief `brief-finale-l5.md`) :
  A = K5/K9/K13 (visites-e2e), B = K6/K7/K8 (visites-beaute), C = K12 (visites-horsligne), D = semaine simulée (visites-plateforme).
- K11 (critique adverse du code serveur, opus, lecture seule, `1a7cf659e..origin/main`, 60 fichiers) : 0 bloquant confirmé.
  Plausibles non confirmés : retour terrain / qualification hors ligne « dernier écrit gagne » (deux appareils) ;
  tableau de bord borné société et non `visites_visibles` (sans effet tant que le responsable voit tout) ;
  mesures en file après signature → conflit à résoudre à la main (rien perdu).
- K10 : goldens tenus par la CI de chaque merge ; corrections nommées au journal du contrat.
- Instrument EN MARCHE (`l5vis-*`, base `l5vis`, front 4061) : à démonter à la fin de la finale.
- Consigne de Reda (05/12 soir) : ne pas saturer la machine — un navigateur par session, aucun docker ni build en plus.
- Reste : rassembler les rapports, corriger les S1-S2 en UNE PR, verdict L5, gestes de Reda (déploiement, AVPH1 sur vrai téléphone, étape vraie vie).

## Tour 11 (06/12/2026) — PR #1632, branche `dev-visites-l5-t11`
- Livré : AVIS340 (appli rouverte sans réseau : profil gardé, Ma journée et la visite s'ouvrent), AVIS342 (un message par fait hors
  ligne), correction photo hors ligne (octets lus avant l'envoi), beauté (viseur plein écran, mesures en segments, Vérifier, haut de fiche).
- Preuves en direct : AVIS340 PASS, AVIS342 PASS, AVIS343 PASS sous WebKit avec requêtes avortées. Enregistrement
  `docs/audits/acceptation/AVIS/2026-12-06-<sha9>.md`, trace `traces/2026-12-06/preuves-T11.md`.
- K8 : 4/6 par relecteur au dernier passage (8 jugements sur le tour : 5, 4, 4, 4, 5, 4, 4, 4). Seuil du contrat atteint, 5/6 demandé
  non atteint. Le haut de la fiche de visite est jugé en dessous par tous. AVIS341 reste ouverte.
- K12 : reste le vrai iPhone (AVIS343, AVPH1).
- Cochées : AVIS340, AVIS342. Ouvertes : AVIS341, AVIS343, AVPH1.
- Leçons : (1) Playwright WebKit sous Windows ne lit plus aucun blob quand `setOffline(true)` est actif : couper le réseau par
  `route.abort('internetdisconnected')` ; (2) un plein écran dans une page à barres collantes = portail à la racine + `z-[var(--z-modal)]` ;
  (3) la page défile dans un conteneur, pas dans la fenêtre : `scrollIntoView` sur le titre, jamais `window.scrollTo` ;
  (4) toucher `router/index.jsx` déplace l'empreinte de structure du CODEMAP ; (5) le jugement de beauté varie d'une paire
  d'un relecteur à l'autre : donner aux relecteurs le libellé exact de chaque capture, et viser l'écran que TOUS notent en dessous.
- Instrument : démonté en fin de tour.

## Tours 12 et 13 (06/12/2026) — PR #1633 (mergée) et #1634 (dernier tour ciblé de beauté)
- Tour 12 (#1633) : haut de la fiche de visite (un bloc d'avancement, sections en grille, un seul bouton bas, fiches liées après le relevé).
- Tour 13 (#1634) : viseur façon appareil photo (flux plein écran, déclencheur rond, grille, consigne de l'emplacement), liste de photos en
  grille de deux, AVIS344 (cases « Non relevé » repliées derrière un lien) prouvée en direct et cochée.
- K8, jugement final sur la visite de toiture de référence : 4/6 et 5/6. Viseur et Vérifier « préférés » chez les deux ; liste de photos
  en dessous chez les deux ; haut de la fiche en dessous chez un sur deux. Seuil « 5/6 chez les deux » non atteint.
- DÉCISION : AVIS341 reste ouverte, les reprises de beauté sont ARRÊTÉES (consigne de la session parente). Ce qui resterait à faire si on
  rouvrait : « Supprimer » derrière un appui long ou un menu, vignette-fantôme pour un emplacement manquant, en-tête de fiche plus court.
- Ouvertes : AVIS341 (beauté), AVIS343 + AVPH1 (vrai iPhone). Rien n'est déployé.
- Leçons : (6) figer les captures du K8 sur UNE visite de référence — changer de type de visite d'un passage à l'autre rend les notes
  incomparables (un 2/6 écarté) ; (7) le jugement varie d'un point entre deux relecteurs sur les mêmes images : un seuil « chez les deux »
  demande une marge, pas un écran à la limite ; (8) une base neuve affiche la fenêtre de bienvenue au premier login : la fermer dans les scripts.
- Instrument : démonté.

## Tour 14 (06/12/2026) — PR #1638 : la liste de photos, AVIS341 cochée
- Demandé par Reda après le 4/6 et 5/6 du tour 13 (il a déployé #1630 à #1634 le 06/12).
- Liste de photos : une case en pointillés par photo encore demandée (la première = « Ajouter une photo ») ; « Supprimer » déplacé dans
  la photo ouverte d'un toucher (confirmation nommée inchangée) ; spec `aerr2.spec.js` réalignée.
- K8, deux relecteurs neufs sur la visite de toiture de référence : 5/6 et 6/6 (liste de photos : égalité et préféré). AVIS341 COCHÉE,
  enregistrement `docs/audits/acceptation/AVIS/2026-12-06-be2faec83.md`, trace `preuves-T14.md`.
- Défauts relevés, non corrigés : en-tête de fiche encore haut (un relecteur), boutons désactivés peu contrastés, liste « Il manque
  encore N éléments » longue et plate, « Supprimer » en texte rouge sans cadre dans la photo ouverte.
- Restent : AVIS343 + AVPH1 (vrai iPhone), l'étape « vraie vie » ; #1638 à déployer par Reda après son merge.
- Instrument : démonté (relance : `instr/lancer.sh`, puis migrate ~15 min sur la base clonée, seed_demo, `semer.py`, build, vite 4061).

## Tour 15 (06/12/2026) — PR #1639 : les quatre défauts restants du jugement de beauté
- Demande de Reda après avoir déployé #1638 : « corrige les 4 défauts restants ». Aucune tâche cochée, pas de nouveau jugement de relecteurs.
- Corrigé (`dev-visites-l5-t15`) : haut de la fiche plus court (pourcentage et photos sur une ligne, sections sur trois colonnes en 12 px, 76 px gagnés) ; boutons désactivés de la fiche et de la photo ouverte en fond plein + bord en pointillés (règle CSS `.visite-terrain` / `.visite-terrain-dialogue`) ; manquants de « Vérifier » rangés par section ; « Supprimer » encadré avec corbeille.
- Rejoué à l'écran sur la pile privée (visite de toiture de référence) : trace `docs/audits/acceptation/AVIS/traces/2026-12-06/preuves-T15.md`, captures `k8-t15/` du dossier de notes partagé.
- Non rejoué : hors ligne, suppression confirmée, vrai téléphone au soleil. Pile démontée, claims à relâcher à la fusion.
- Restent pour Reda : déployer #1639, AVIS343 + AVPH1 sur un vrai iPhone, l'étape « vraie vie ».

## Jugement après le tour 15 (06/12/2026, version déployée 2ae0aa0412)
- Deux relecteurs neufs et aveugles sur les captures `k8-t15/` (code identique à main, `git diff b2780b495 origin/main -- frontend backend` vide). Pile non remontée.
- A : 1 égalité, 2 égalité, 3 préféré, 4 égalité, 5 moins bien, 6 préféré = 5/6. B : 1 à 4 égalité, 5 moins bien, 6 égalité = 5/6.
- Haut de la fiche : passe de « moins bien » (A, tour 14) à égalité chez les deux, mais tous deux le trouvent encore haut.
- Mesures : « moins bien » chez les deux alors que l'écran n'a pas changé depuis le tour 14 (égalité chez les deux alors) : listes déroulantes pour peu de choix, pas d'exemple de valeur, bouton « Enregistrer les mesures » en plus.
- Boutons désactivés en pointillés : jugés encore peu lisibles par les deux (« Terminer sans qualification », « Enregistrer l'annotation »). Correction du tour 15 non concluante.
- Aucune tâche modifiée ; rien de construit après ce jugement.

## Tour 16 (06/12/2026) — PR #1640 mergée (d40d9fcbdb), non déployée
- Demande de Reda (« Oui, corrige ») : mesures et boutons désactivés.
- Corrigé : orientation (8) et type de couverture (6) en boutons à un toucher, unité collée au champ, phrase « Chaque réponse s'enregistre quand vous quittez le champ », boutons désactivés en gris franc à bord plein. Pas d'exemple de valeur dans les champs (aucune borne servie).
- Rejoué à l'écran sur `f4e8d9d26` : trace `docs/audits/acceptation/AVIS/traces/2026-12-06/preuves-T16.md`, captures `k8-t16/`.
- Jugement par deux relecteurs neufs sur ces captures : A 5/6 (liste de photos « moins bien » à cause de la photo ouverte, 12 boutons empilés), B 6/6. Mesures « préféré » chez les deux.
- Boutons désactivés : cette fois jugés trop proches d'un bouton actif par les deux (au tour 15 : trop pâles). Pas de troisième essai sans avis de Reda.
- Pile démontée, claims relâchées. Restent pour Reda : déployer #1640, AVIS343 + AVPH1 sur un vrai iPhone, « vraie vie ».

## Tour 17 (07/12/2026) — PR #1641 mergée (8b1d84c237), non déployée

- Photo ouverte : outils et couleurs sur une ligne chacun (6 rangées de boutons au lieu de 9), « Supprimer » à côté du titre (520 px au-dessus de « Fermer »), focus d'ouverture sur la feuille.
- Boutons désactivés des écrans terrain : gris hachuré, sans bord, texte gris foncé (contraste calculé ≈ 4,7 hors hachures).
- Jugement par deux relecteurs neufs (captures `k8-t17`) : A = 1 égalité, 2 égalité, 3 préféré, 4 égalité, 5 égalité, 6 préféré → 6/6 ; B = 1 égalité, 2 préféré, 3 égalité, 4 égalité, 5 préféré, 6 préféré → 6/6. Les deux : désactivé bien distinct d'un actif, texte lisible mais contraste jugé faible à l'œil.
- Relevés restants (non traités) : Ma journée range la visite de 09:00 après celle de 11:00 en cours ; pas de « En route » en un toucher sur Ma journée ; vignettes d'un même emplacement sans numéro ; bouton « Enregistrer les mesures » à côté de la phrase d'enregistrement automatique ; pas de réponse « je ne sais pas » pour une mesure obligatoire.
- Pile de revue démontée, claims rendues. Reste à Reda : déployer, vrai iPhone (AVIS343, AVPH1), étape « vraie vie ».

## Tour 18 (07/12/2026) — PR #1643 mergée (beab471f34), non déployée

- Ma journée : « Reste à faire aujourd’hui » à la place de « Ensuite » quand une visite prévue plus tôt attend. « En route » en un toucher existait déjà sur les visites prévues (vérifié à l'écran, aucun changement).
- Liste de photos : pastille numérotée sur chaque vignette dès deux photos par emplacement.
- Mesures : « Enregistrer les mesures » en bouton secondaire, phrase qui le dit facultatif ; « Bon / Moyen / Mauvais » en grille de trois (106 px).
- Laissé à Reda : « je ne sais pas » sur une mesure obligatoire résidentielle (le serveur réserve « non relevé + motif » aux sites professionnels, CIQ601).
- Pas de jugement par relecteurs neufs sur cette version. Captures `k8-t18`. Pile démontée, claims rendues.
- Piège de l'instrument : `tout.sh` réécrit `tout.out` ; attendre la fin du PROCESSUS (`ps | grep "bash tout.sh"`), jamais un « FINI » lu dans le fichier (il peut dater du tour précédent), et ne jamais lancer deux `tout.sh` à la fois (deux migrations sur la même base la cassent).
