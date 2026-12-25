# Lot 3, rapport `transverse` (24/12/2026)

## Lignes prêtes pour les tests neufs (garde `check_test_placement`)

La garde n'accepte une ligne que sur une tâche COCHÉE par la PR ; ACHT1342, ACHT1400, ACHT1401 et ACHT1428 sont encore ouvertes au plan.

- ACHT1342 : Nouveau fichier car : `EcranHorsLigne` est un composant neuf du lot, sans fichier de test sur `main` — `frontend/src/components/EcranHorsLigne.test.jsx`
- ACHT1401 : Nouveau fichier car : `HistoriqueChantier` et ses phrases sont neufs dans le lot, sans fichier de test sur `main` — `frontend/src/features/installations/fiche/HistoriqueChantier.test.jsx`
- ACHT1400 : Nouveau fichier car : seul test vitest qui passe par le vrai client HTTP (les écrans le simulent ; les tests existants d'`installationsApi` tournent sous `node --test`) — `frontend/src/pages/installations/deplacerChantier.test.js`
- ACHT1342 : Nouveau fichier car : essais de demain, de l'accord GPS et du hors-ligne de « Ma journée », gardés tels que jugés FIDÈLE ; réunis à `MaJourneePage.test.jsx`, ils le porteraient tout près de la limite de 2 000 lignes — `frontend/src/pages/interventions/MaJourneePage.tour4.test.jsx`
- ACHT1428 : Nouveau fichier car : le refus du PV de réception est joué par chaque route des contrats, aucun module existant ne le couvre — `backend/django_core/apps/documents/tests/test_pv_reception_par_route.py`

Rangés dans le fichier du composant déjà sur `main`, supprimés ensuite : `CoqueChantiers.telephone` et `VueEtatChantiers` dans `coque/RailChantiers.test.jsx`, `VueParEtape.telephone` dans `views/KanbanView.vx192.test.jsx`. Vitest sur ces dossiers : 334 tests avant, 334 après. `MaJourneePage.tour4.test.jsx` n'est finalement pas rangé : l'écran est jugé FIDÈLE, le fichier reste celui de l'intégration.

Branche `lane/l5ch3-transverse`. Les quatre tâches sont construites et poussées. Rien n'a été vu sur la pile de revue.

| Tâche | Commits | Contrôle | Résultat |
|---|---|---|---|
| ACHT1525 coque | ee851fb05c | `npx vitest run src/features/installations src/pages/installations src/pages/interventions` ; eslint | 766 verts ; eslint 0. Nouveaux tests rouges sans le correctif (4) |
| ACHT1523 pages « Plus » | 702328773a | même suite + monitoring et outillage ; clés de `ECRANS_PLEIN_ECRAN` comparées à `routesParModule()` | 808 verts ; 23 routes déclarées, 0 non visitée ; `vite build` 0 |
| ACHT1524 `PoseReelle` | fa5f3d970b | 20 passages en boucle | 20 verts sur 20 (17 tests) ; le nouveau test est rouge 5 fois sur 5 avec l'ancien champ |
| ACHT1993 garde des formes | 810165ccd6, abdc44f71d, 833953a290, c5a04009ed et suivants | `python scripts/check_api_shapes.py` ; `pytest scripts/tests/test_check_api_shapes.py` ; `check_forme_code.py --base origin/main` ; `check_ownership.py` | garde 0 écart ; 100 verts ; forme OK ; propriété OK |

## ACHT1525
- « Ctrl K » : la pastille est là et le raccourci pose le curseur dans la recherche ; une seconde frappe ouvre la recherche de tout l'ERP.
- Icône de grille retirée de l'en-tête. La sortie « Toutes les applications » est la première ligne de « Plus » (plein cadre et fiche).
- Place de la recherche : la largeur du bouton « Nouveau chantier » (non affiché, D-CHL5-12) reste réservée. Mesure statique à 1440 px, même police de repli : maquette x = 684, coque x = 711. La coche devant « Tout est à jour » (22 px) manque dans l'écran : lot `chantiers`. Hauteur du champ 44 px (cible tactile maison) contre 40.
- Badge « Matériel » : une source, `manques_a_commander.chantiers` de `chantiers/materiel/`, lue par la coque et gardée une minute. Coût : un appel de plus par minute au plus, au bureau seulement. Lecteurs trouvés : `RailChantiers`, `FicheChantier` (par le contexte), `AujourdhuiChantiers` (passe `synthese.badge_materiel`, désormais ignoré), `MaterielChantiers`.
- À dire au lot `srv-syntheses` : `synthese.badge_materiel` et `manques_a_commander.chantiers` sont deux calculs séparés au serveur ; le filtre « matériel manquant » de la synthèse peut donc différer du badge.

## ACHT1523 : 17 routes passées en plein cadre
`/chantiers/demandes-achat`, `/chantiers/approvisionnement`, `/chantiers/import`, `/interventions`, `/planification/suivi-gps`, `/ma-journee`, `/atelier`, `/atelier/kits`, `/outillage`, `/production` et ses sous-écrans `parc`, `analytique`, `garanties`, `co2`, `nettoyages`, `rapports`, `portail-client`.
- Aucun fichier de page touché. Sous 768 px la coquille de l'app reste. Un test refuse une route plein cadre absente de `ECRANS_PLEIN_ECRAN`.
- Non lancé : la fumée Playwright elle-même (elle demande un serveur).
- Reste : `/production/abonnements`, ouvert par le bandeau Production, appartient à un autre module et garde la coquille de l'ERP.

## ACHT1524
La cause n'était pas la langue du poste mais une course : frappe reçue avant l'effet de montage du champ. Le champ est corrigé depuis le 21/12 (95c4810e). Je n'ai pas pu reproduire la panne d'origine (60 passages sous charge verts, dont 30 avec l'ancien code) ; le nouveau test force l'ordre fautif.

## ACHT1993 : les 20 écarts
- 14, `visites/calendrier_visite.json` (lead) : l'exemple décrit une ligne de `events`. Nouveau marqueur `forme_serveur: element`, posé dans ce fichier ; les exemples « partielle » restent comparés.
- 1, `visites/delais.json` (lead) : `detail` n'est servi que par un refus ; la garde ne l'exige plus.
- 1, `CalendarPage.test.jsx` : réglé par le même marqueur. 1, `VisitesDelaisPage.test.jsx` : importe déjà l'exemple ; la garde le reconnaît.
- 3 vrais défauts, réponse retapée à la main : `ClientForm.audv22DoublonExact.test.jsx` (lead), `FournisseursStock.audv22DoublonExact.test.jsx` (stock), `FactureList.wir183.test.jsx` (facturation). Corrigés dans un commit séparé (833953a290), sans changer d'assertion ; 36 tests verts.
- Nouveau fichier `scripts/api_shapes_lecture.py` (propriétaire `deploy`), sorti du gros fichier pour tenir la limite de taille.

## À juger à l'écran
Position de la recherche sur les cinq vues ; lisibilité de « Toutes les applications » dans « Plus » ; badge identique partout ; chaque page « Plus » en plein cadre, surtout Interventions (hauteur et défilement) et Ma journée au bureau.

## Fichiers partagés ou hors liste touchés
`frontend/e2e/helpers.js`, `docs/api-contracts.md` (régénéré, 369 à 390 routes lues), `calendrier_visite.json` et les trois tests ci-dessus.

## Ajout du 24/12 : ACHT1529, côté écran (6f13b66f4f)
Règle serveur lue sur `lane/l5ch3-srv-terrain` (db47de9993, `droits_intervention.py`) : `peut_valider`, `peut_annuler`, `peut_redater` sur chaque ligne et sur la fiche. Les noms sont ceux de l'écran. **Plier `srv-terrain` avec ce lot** : sans la clé, « Validée » n'est offerte à personne, Directeur compris.
- `InterventionsPage.jsx` : « Validée » n'est proposée (carte et fiche) que si `peut_valider` est vrai. Déposer une carte sur cette colonne sans le droit : « Seul le bureau valide une intervention. », aucune requête. Une intervention déjà validée se lit, sans sélecteur ni glisser. Le technicien garde ses statuts jusqu'à « Terminée ».
- Refus du serveur affiché tel quel, une seule fois : statut (fiche et carte) et réaffectation du technicien (qui affichait une phrase vague).
- Cet écran n'a ni « Annuler l'intervention », ni changement de date, ni « Émettre » : `peut_annuler` et `peut_redater` n'y ont rien à fermer.
- Contrôles : `npx vitest run src/pages/interventions src/features/installations src/pages/installations` : 1011 verts ; 10 tests dans `InterventionsPage.cht8.test.jsx` (module existant, règle de placement) (Technicien, bureau, clé absente), 5 rouges sans le changement ; eslint 0 ; tests node 26 verts. Deux tests existants adaptés : `cht8` (l'exemple porte `peut_valider`), `VX43` (lit la liste filtrée).

**Reste, pour le lot `fiche`** (`InstallationDetail.jsx`, interdit ici), onglet Interventions de la fiche chantier :
- « Annuler l'intervention » et « Éditer » (dates, technicien, compte rendu) ne dépendent que du droit `intervention_gerer`, que le Technicien porte. À conditionner à `peut_annuler` et `peut_redater` de chaque intervention. Il manque un morceau au serveur (`srv-terrain`) : les interventions imbriquées dans la fiche du chantier (`serializers.py`, `InterventionSerializer(many=True)`) ne portent pas ces clés, ajoutées seulement par `GET interventions/` et `interventions/<id>/`.
- « Émettre » n'est pas une intervention : c'est le geste des actes (`peut_emettre`), que D-CHL5-22 laisse au Technicien.

À trancher : la réaffectation du technicien reste offerte à tous sur Interventions alors que le serveur la refuse au Technicien ; aucune clé ne la porte. Planning : les cartes de la nouvelle vue lisent déjà `peut_modifier` ; l'ancien glisser qui change la date (vers la ligne 425) n'a pas été vérifié par profil.

## CI rouge de l'intégration, 24/12 (d759962d4a)
- `SeedDemoNomsDesComptesTest` : `@override_settings(DEBUG=True)` posé, comme les autres classes. Test non lancé ici (pas de base) : la CI tranche.
- `check_test_placement` reste ROUGE, sur 3 fichiers. La garde ne lit pas la mention dans le fichier (`PhotosDuClient.test.jsx` la porte déjà) : elle la cherche sur une tâche COCHÉE d'un plan, que je ne peux pas cocher. Aucune modification de ces fichiers de test n'y change rien. À ajouter par l'orchestrateur en fin de ligne quand il coche, essayé sur une copie jetable (garde verte) :
  - ACHT1903 : « Nouveau fichier car : composant neuf (`frontend/src/features/installations/fiche/PhotosDuClient.test.jsx`). »
  - ACHT1407 : « Nouveau fichier car : règle partagée neuve, lue par deux écrans (`frontend/src/features/installations/terrain/etatJournee.test.js`). »
  - ACHT1528 : « Nouveau fichier car : règle neuve (`backend/django_core/apps/installations/tests_reserve_retiree.py`). »
- Mon fichier `InterventionsPage.acht1529.test.jsx` était refusé aussi (id de tâche dans le nom) : ses dix tests sont dans `InterventionsPage.cht8.test.jsx`, 108 tests verts sur le dossier.
- `check_forme_code` est ROUGE aussi, deux constats. (a) `srv-terrain`, `views/intervention_liens.py`, `MESSAGE_INTERVENTION_AU_BUREAU = MESSAGE_RESERVE_AU_BUREAU` est une façade. Supprimer l'alias et employer `MESSAGE_RESERVE_AU_BUREAU` partout, tests compris.
  (b) `backend/django_core/apps/installations/selectors.py` (3 760 lignes) grossit de 3 lignes logiques, budget 0 : en extraire autant vers un module voisin.

## Ajout du 24/12 : fond, en-tête commun, « Préparer la commande »
**Fond, deux causes, corrigées dans la coque (`61-coque.css`).**
- `#root` est borné à la hauteur de la fenêtre et étirait la coque à cette hauteur : passé 900 px, son fond s'arrêtait et le rail collant partait avec elle. La coque suit maintenant son contenu.
- La zone des vues gardait le gris-bleu des écrans de leads (`.lp-view-area`, rgb(238,241,248)) : c'est le bleuté de Tous les chantiers. Elle est transparente dans la coque. La page derrière la coque et la zone de contenu au téléphone prennent aussi le crème.

**En-tête commun (`EnteteModule.jsx`)** : un champ de recherche, un « Tout est à jour » avec la coche, une place à droite pour le geste propre à l'écran. Quatre écrans posaient leur version, tous alignés :
- Aujourd'hui (`AujourdhuiChantiers.jsx`) : « à jour » à lui. Sa nouvelle recherche (client, ville, équipe, n° de série) est gardée telle quelle : elle emploie déjà le champ commun.
- Matériel (`MaterielChantiers.jsx`) : champ à lui, sans « Ctrl K ».
- Tous les chantiers (`InstallationsPage.jsx`) : « à jour » sans coche.
- Planning (`PlanificationPage.jsx`) : « à jour » à lui ; « Autres vues », rangé avec la recherche, la poussait à x = 548. Il est maintenant à droite, dans la place vide.
- Parc posé (`/parc`) n'a pas de recherche dans l'en-tête, seulement celle de sa liste : inchangé.

Feuilles touchées : `60-jetons-v2.css`, `61-coque.css`, `63-tous-les-chantiers.css`, `66-planning.css`.

**« Préparer la commande »** est commune à Matériel et Aujourd'hui : la session Matériel l'a corrigée en même temps (`mat-dialogue`, bouton or). Sa version est gardée, la mienne retirée.

**Mesuré** dans Chromium, page statique : vraie coque, vraies feuilles construites et vraies polices, avec un contenu factice de 1 800 px (ce ne sont pas les écrans réels).
- 1440 × 900, à la souris : recherche à x = 699, 380 × 40, texte 14 px, identique sur les quatre écrans. Fond rgb(245,244,240) ; après 900 px de défilement, le rail reste à y = 16.
- 390 px : fond de la page et de la zone de contenu rgb(245,244,240).

**À savoir**
- Écran tactile : le champ garde 44 px. Sous 768 px de large, rien ne change dans l'en-tête.
- À droite, 168 px restent vides hors Planning : c'est la place du bouton « Nouveau chantier », volontairement absent (D-CHL5-12).
- Au Planning, ouvrir une autre vue allonge le bouton (« Vue : … ») ; ces vues n'ont pas de recherche, rien ne bouge.

**Contrôles** : `npx vitest run src/features/installations src/pages/installations src/pages/interventions src/router src/design` : 1052 verts, en deux passages parallèles. Un passage précédent en un seul bloc avait un rouge, `MaJourneePage.test.jsx` « lendemain, arrêt du jour sans retour : le suivi repart » (fichier non touché) ; seul, il passe avec et sans ce changement : test instable sous charge, à signaler au lot `terrain`. eslint 0, construction OK, formes d'API, propriété et étapes OK. `check_forme_code` et `check_test_placement` restent rouges sur les constats déjà décrits plus haut, aucun nouveau.

**À juger à l'écran réel** : les cinq vues au défilement, thème sombre, Matériel à 390 px, fenêtre depuis Aujourd'hui.

## Ajout du 24/12 (2) : fusion de l'intégration, réserves retirées
**Fusion de `dev-l5-chantiers-lot3` (de917924a6)** : cinq fichiers en conflit. Le travail des sessions d'écran est gardé ; seuls leurs « Tout est à jour » cèdent la place à celui de la coque. Remesuré après fusion : recherche à x = 699, 380 × 40, sur les quatre écrans ; « Autres vues » large de 168 px, à droite ; rail et fond inchangés.
- Règles devenues inutiles, laissées pour ne pas recréer de conflit (mêmes valeurs que la coque) : réserve de 168 px et champ de 40 px dans `64-aujourdhui.css` ; `.mat-champ` et l'ombre de 100vmax au téléphone dans `65-materiel.css` ; `align-self` et réserve dans `66-planning.css` ; `.lp-view-area` dans `63-tous-les-chantiers.css`.

**ACHT1528, réserve retirée**
- `ChantierGateTimeline.jsx` (recette) : elle ne rend plus « Conforme avec réserves » cochable ; ni « Ouverte », ni « Bloquante », ni « Lever ».
- `InterventionCapturePanels.jsx` (Interventions, Ma journée, exécution terrain ; fichier d'un autre lot, touché pour ce seul changement) : ni pastille « Ouverte », ni « Résoudre ».
- Dans les deux, elle passe après les autres et se lit « Retirée le 23/12/2026 par Nadia Berrada · motif : Saisie en double ». Si toutes sont retirées, l'écran dit d'abord « Aucune réserve. »
- Règle et phrase communes dans `features/installations/statuses.js`. La Réception garde sa propre phrase (date sans l'année), non touchée.
- Un test par écran, sur l'exemple du contrat `chantier_reserve_retirer`.

**Contrôles après fusion** : `src/features/installations` 517 verts ; `src/pages/installations` et `src/pages/interventions` : 617 verts sur 618, le rouge venait de mon nouveau test (corrigé, son fichier rejoué : 22 verts). eslint 0, construction OK, formes d'API, propriété et étapes OK.
- `check_forme_code` est repassée VERTE avec l'intégration. `check_test_placement` est ROUGE sur 5 fichiers d'autres lots : les 3 déjà cités, plus `fiche/HistoriqueChantier.test.jsx` et `fiche/useConfirmationPose.test.jsx` (lot `fiche`), même remède sur leur tâche cochée.

## Trois rouges de la CI de la PR (tête 40f0268c45)

1. **e2e, `installations.spec.js` (E-INSTALL-2).** La spec vérifie d'abord le refus voulu (409, « aucun bon de
   commande… », marqué `passe_outre: directeur`), puis avance avec l'en-tête du passe-outre : `demo_admin` est protégé
   par `seed_demo`, donc Directeur par `init_roles`. Pas suivants relus dans `_raisons_transition` : aucune garde neuve
   sur `planifie` à `cloture` pour un chantier vide (ACHT1532 ne vise que l'émission du PV, que la spec n'appelle pas).
   **Non rejouée ici** (pas de serveur) : seule la CI le prouvera.
2. **Jetons, `60-jetons-v2.css`.** Plus aucun `--ch-fond` sur `body`. Le crème part de la coque : fond en plein cadre,
   ombre qui remplit le cadre de l'ERP au téléphone. Mesuré sur une page statique (CSS construit) : coque de
   1440 × 1940 pour une fenêtre de 900 ; au téléphone (390) tout l'écran est crème. Reste : le rebond de défilement,
   au-delà de la page, montre le fond de l'ERP.
3. **ADOC38, `check_liste_page1.py`.** Recaler la clé sur `toutRetirer`, comme demandé, fait rougir `check_forme_code`
   (BASELINE_GROSSIT, même job `stage-names`). À la place : `assignable_users` renvoie toujours une liste simple, donc
   `InstallationsPage.jsx` lit `r.data` sans `.results`, et l'entrée est retirée du registre. La garde signalait aussi
   un second site, absent de la demande : `AujourdhuiChantiers.jsx` (`useSources`) ne lisait que la première page du
   parc. Vrai défaut, corrigé par `lireToutesLesPages`, avec un test sur un numéro de série rendu en page 2.

**À traiter hors de ce lot.** Même garde ACHT1531, même 409 attendu (lu dans le code, non rejoué) dans des specs que la
CI de la PR ne joue pas, mais que `release-verify.yml` joue : `ci-visite-chantier-reception.spec.js:219` et
`agricole-chantier-recette.spec.js:202`. Idem pour l'acceptation : `chantiers.spec.js:432, 516, 707`,
`asav.spec.js:447`, `aerr.spec.js:680`. Correction : l'en-tête `X-Taqinor-Passe-Outre: directeur` sur le seul pas
`materiel_commande`.

**Encore rouge dans `frontend-static`, hors de ce lot.** `src/mobile-foundation.test.mjs` (MB3, aucun `z-index` en dur)
refuse `63-tous-les-chantiers.css:19` (`.ch-rail { z-index: 2; }`, commit c2c401b931, déjà dans l'intégration). Le test
accepte un `calc()` ancré sur le barème : `z-index: calc(var(--z-base) + 2);`. Fichier non modifié ici.

**`check_test_placement`** reste rouge sur 6 fichiers d'autres lots : `tests_reserve_retiree.py`,
`HistoriqueChantier.test.jsx`, `PhotosDuClient.test.jsx`, `useConfirmationPose.test.jsx`, `etatJournee.test.js`,
`VueParEtape.menuPlus.test.jsx` (« Nouveau fichier car : » à porter sur une tâche cochée).

## Suite Django, groupe 6 : empreinte de `assignable_users`

- **Changement voulu.** Commit 346ddffb12 (ACHT1504) : seule différence de `crm/views.py` avec `main`. La réponse gagne
  `last_name` et `nom` ; les cinq clés d'avant gardent la même valeur, la portée et l'ordre ne bougent pas.
- **Autres lecteurs.** Un seul effet visible hors du Planning : `PlanifierVisiteModal.jsx` (planifier une visite depuis
  le suivi commercial) écrivait déjà « prénom + nom » si le nom est servi ; sa liste montre donc maintenant le nom
  complet au lieu du prénom seul. `InstallationDetail.jsx` et `kanbanAffectation.jsx` lisent `username` avant `nom` :
  inchangés.
- **Empreinte.** `golden/scission_crm/ast__views.py.json`, clé `assignable_users` seule. La commande documentée
  (`UPDATE_GOLDEN=1 python manage.py test …`) demande Django et une base : recalcul hors Django, en exécutant les
  fonctions du test elles-mêmes sous Python 3.11 (version de la CI). L'ancien corps redonne l'ancienne empreinte ; avant,
  le seul écart est celui de la CI ; après, 165 symboles comparés, aucun écart. Le test Django n'a pas été lancé ici.

## Rejeu des droits des cinq profils (P42-01, 02, 03, 05, 07) — 24/12/2026

Détail lu : `rejeu-p4-2/RAPPORT.md`.

**Comment la colonne « serveur » est établie.** `check_permissions` des vraies vues (`InstallationViewSet`, `InterventionViewSet`) exécuté en mémoire, sans base, avec les permissions de `CANONICAL_SYSTEM_ROLES` / `CANONICAL_DELEGUE_ROLES` et le périmètre `ventes` de l'Admin Ventes. Ce n'est pas un appel HTTP sur la pile de revue.

| Route d'écran | Lecture du serveur | Permission du serveur | Écran avant | Écran après | Dir | Resp | Tech | Com | ADV |
|---|---|---|---|---|---|---|---|---|---|
| `/chantiers` (liste, fiche) | `chantiers/` | `LectureDuModule` + octroi `ventes_voir` | session | inchangé | 200 | 200 | 200 | 200 (état) | 200 |
| `/chantiers/materiel` | `chantiers/materiel/` | idem, action gardée au lecteur de l'état | `installation_voir` | + `ventes_voir`, + Admin Ventes | 200 | 200 | 200 | **200, était /403** | **200, était /403** |
| `/chantiers/aujourdhui` | `chantiers/aujourdhui/` | idem, fermée au lecteur de l'état | `installation_voir` | + Admin Ventes | 200 | 200 | 200 | 403 | **200, était /403** |
| `/planification` | `chantiers/planning-semaine/` | idem | `installation_voir` | + Admin Ventes | 200 | 200 | 200 | 403 | **200, était /403** |
| `/chantiers/reception` | `chantiers/<id>/reception/` | idem | session (plus ouvert) | `installation_voir`, + Admin Ventes | 200 | 200 | 200 | 403 (était ouvert sur un 403) | 200 |
| `/interventions` | `interventions/` | `LectureDuModule`, aucun octroi | `installation_voir` | inchangé | 200 | 200 | 200 | 403 | **403** |
| `/ma-journee`, `…/sur-le-toit/:id`, `…/fin-de-journee/:id` | `interventions/ma-tournee/` | `LectureDuModule`, aucun octroi | `installation_voir` | inchangé | 200 | 200 | 200 | 403 | **403** |

Technicien responsable = Responsable ; Commercial responsable = Commercial.

- **P42-01, corrigé.** Le Commercial entre dans Matériel (route, menu, rail).
- **P42-03, corrigé pour Aujourd'hui, Planning, Matériel ; NON ouvert pour Interventions et les écrans terrain.** Le rejeu écrit que l'API y répond 200 à l'Admin Ventes ; `resultats.json` ne contient aucune trace de ce rôle, et le code dit 403 : `OCTROIS_LECTURE` n'a aucune ligne pour `InterventionViewSet` et ce rôle ne porte aucun code du module (`critique/droits-montants.md`, point 4, relève la même absence d'octroi hors `InstallationViewSet`). Les ouvrir rendrait l'écran plus ouvert que le serveur. Si « Admin Ventes garde tout » doit couvrir les interventions, c'est une ligne d'octroi au serveur (`permissions_registre.py`), puis `LECTURE_CHANTIERS` au lieu de `LECTURE_MODULE` sur ces routes.
- Dans Planning, l'Admin Ventes voit la semaine et les outils ; les vues d'interventions (calendrier techniciens, tournée, charge, camionnettes) ne lui sont plus proposées.
- **Où vit la règle :** `features/installations/gardesLecture.js` (quatre gardes, reprises par la route, le menu et le rail) ; `moduleGating.js::estAutoriseEntree` accepte `permRepliPalier: {octroi, nomsDeRole, repli}`. Test par rôle et par route : `router/moduleGating.test.js`, 9 routes × 7 rôles, permissions lues dans `registre_permissions.json`, table écrite à la main ; il joue la règle, pas le routeur monté.
- **Limite.** `/auth/me/` ne sert pas le périmètre du rôle : l'écran reconnaît l'Admin Ventes à son NOM. Un rôle personnalisé créé par un Admin Ventes (il hérite du périmètre) resterait refusé à l'écran. Remède serveur : servir `perimetre`.
- **Restes hors des cinq profils, non modifiés.** Compte hérité sans rôle fin de palier « normal » : le serveur le laisse lire, l'écran le refuse (choix WIR171). Rôle personnalisé portant un code du module sans `installation_voir` : idem. À l'inverse, `/chantiers/demandes-achat`, `/parc`, `/atelier`, `/production*` et `/outillage` n'ont qu'une garde de session : non mesurés ici, sauf `demandes-achat/`, 403 pour Commercial et Admin Ventes (l'entrée de menu, elle, est bien fermée).

**P42-02, corrigé.** La coque retirait elle-même rail et en-tête quand la vue servie est « etat ». Elle les garde ; pour le Commercial le rail offre Chantiers, Matériel et Parc posé, « Plus » suit la garde du menu. Le titre « Chantiers » n'est pas écrit deux fois dans le cadre plein.

**P42-05, corrigé.** Le dialogue commun « Passer outre » a un champ « Motif (obligatoire) » ; le bouton est inactif tant qu'il est vide ou blanc. Clé attendue par le serveur : `motif_passe_outre`, dans le corps ; elle est dans la tête (`regles_etape.py::CHAMP_MOTIF_SAUT`).
- Le motif n'est PAS envoyé d'emblée à toutes les routes : le PATCH d'un calepinage refuse toute clé inconnue (`calepinage/serializers.py`, « Champ inconnu »), le passe-outre du Directeur y serait donc cassé. Le premier rejeu porte l'en-tête ; si le serveur répond `motif_requis: <champ>`, un second rejeu part avec le motif dans ce champ, sans nouvelle question. Si le serveur demande un motif jamais écrit, le dialogue s'ouvre avec sa phrase. Tests sur le vrai client `api/axios.js` et le vrai dialogue, réponses du contrat `chantier_changer_statut.json` : `ConfirmProvider.alternative.test.jsx`. Un saut d'étapes fait donc trois requêtes.
- **Conséquence à trancher.** Partout ailleurs (factures, devis, avoirs, actes…) le motif est exigé à l'écran mais aucune route ne le lit : il n'est inscrit nulle part. Remède serveur : que ces routes le demandent aussi (`motif_requis`), ou que `core/passe_outre.py::tracer` le reçoive ; sinon, ne montrer le champ que pour le saut.

**P42-07, corrigé.** Sur `/calendrier`, le Technicien ne peut plus glisser pose, mise en service ni intervention (les trois types du refus serveur) ; il garde le glisser de ses activités.

**Vérifications.** Après fusion de l'intégration (`5f8ff3793f`) : vitest entier 15 439 tests verts (1 162 fichiers), tests node 4 757 verts, eslint propre sur les dossiers touchés, `vite build` réussi ; `check_stages`, `check_ownership`, `check_api_shapes`, `check_liste_page1`, `check_forme_code` verts. `check_test_placement` ROUGE sur des fichiers de test neufs d'autres lots (aucun de celui-ci). Seconde fusion (`a24471b91b`) : périmètre du module, routeur, coque, dialogue et calendrier rejoués, 2 103 tests vitest et 4 757 tests node verts, `vite build` réussi. **Rouge à la fusion, hors de ce lot :** `check_api_shapes`, `pages/interventions/FinDeJourneePage.tour3.test.jsx:26` (réponse de `getMaTournee` écrite à la main au lieu de `reponseContrat('installations', 'ma_tournee_journee')`), à la lane l5ch3-journee. Rien n'a été joué dans un navigateur : à rejouer sur la pile de revue.

## Tour 4 (relecteurs sur `5f8ff3793f`) — 24/12/2026

**Déjà corrigé, absent de la pile relue.** Le commit `99e7e9a1c4` (poussé jusqu'à `78c9edfa0d`, replié dans l'intégration par `2b58a8b9dd`) porte les quatre points : Commercial sur Matériel, page `/chantiers` avec rail et en-tête, Admin Ventes sur Aujourd'hui / Planning / Matériel, champ « Motif » de « Passer outre ». La pile du tour 4 est antérieure à ce pli : M1, AU4-1, C4-2, C4-3, contre-vérifications 4c, 6a et 6c sont à rejouer sur une pile à `2b58a8b9dd` ou après.

**Table profil × page obtenue** (le vrai routeur, la vraie garde et la vraie page montés dans un test ; permissions du registre ; serveur muet) :

| Page | Lecture du serveur | Commercial | Admin Ventes |
|---|---|---|---|
| `/chantiers/aujourdhui` | `chantiers/aujourdhui/` | refusée (serveur : 403) | ouverte |
| `/chantiers` | `chantiers/` | ouverte | ouverte |
| `/planification` | `chantiers/planning-semaine/` | refusée (serveur : 403) | ouverte |
| `/chantiers/materiel` | `chantiers/materiel/` | ouverte | ouverte |
| `/parc` | `chantiers/?parc=1` | ouverte | ouverte |

Chaque page ouverte montre l'en-tête du module à son titre et le rail, qui offre exactement les pages ouvertes au profil ; une page refusée mène à `/403`, qui porte « Retour à l'accueil ». Test : `frontend/src/router/index.test.jsx`, un essai par couple (10). Contre-épreuve : règle des rôles retirée et rail masqué au Commercial, les huit essais des pages ouvertes échouent ; remis, tout est vert.

**« Passer outre ».** Le saut confirmé part avec la marque ET `motif_passe_outre`, sans 409 muet : essai du vrai client et du vrai dialogue dans `ConfirmProvider.alternative.test.jsx`. Le recul de plusieurs étapes demande le motif par la même clé, donc par le même chemin.

**Vu, non corrigé (hors de la demande).** C4-5, PLA4-F2, PLA4-F3 : titre collé en haut du dialogue « Passer outre » et texte long qui se répète (phrases servies par le serveur).

**Vérifications.** Vitest entier 15 507 verts (1 168 fichiers) et 4 757 tests node verts après fusion de `ae2cef46ef` ; `check_stages`, `check_ownership`, `check_api_shapes`, `check_liste_page1` verts ; `check_test_placement` rouge sur 24 fichiers neufs, tous d'autres lots. L'intégration ayant avancé, seconde fusion avant la poussée : module, routeur, dialogue et calendrier rejoués. Pas de navigateur : à revoir sur la pile.

## Garde des vocabulaires déclarés (PACT159) — 24/12/2026

La promesse en prose de `moduleGating.js` est retirée. `gardesLecture.js` déclare sa source : `// source-choix: roles.permissions_registre.OCTROIS_LECTURE.installations.InstallationViewSet`.

- `check_choices_declares.py` ne lisait que des listes ; `OCTROIS_LECTURE` est un dictionnaire par vue. La garde sait maintenant lire une entrée `(app, vue)`.
- La garde ne refuse qu'un code inventé par l'écran. Son test ajoute l'égalité dans les deux sens. Contre-épreuves : code ajouté au registre du serveur → test rouge ; code remplacé → garde rouge.
- Le rôle ouvert par son nom (Admin Ventes) est comparé à `SYSTEM_ROLE_PERIMETRES` du registre (`moduleGating.test.js`).
- **Limite.** La réduction du Commercial à `materiel` (`LectureDeLEtatSeulement`, `apps/installations/permissions.py`) reste écrite à la main dans la table des tests d'écran : elle n'est pas comparée automatiquement au serveur.
- Des trois lignes en suspens, une seule était de ce lot. Les deux autres étaient de simples phrases de test (« la copie de… ») prises pour des promesses : `InterventionFieldExecution.tour3.test.jsx` et `FinDeJournee.test.jsx`, commentaires reformulés, rien d'autre.

**Vérifications.** Vitest entier 15 599 verts (1 171 fichiers), 4 757 tests node verts ; après la dernière fusion (`9c951d1bb4`), module, routeur, dialogue : 2 029 verts. `check_choices_declares` et ses 35 tests, `check_stages`, `check_ownership`, `check_api_shapes`, `check_forme_code` verts.
**Encore rouge dans la tête intégrée, hors de ce lot :** `check_liste_page1`, `pages/installations/PlanningRecherche.jsx:20` (commit `c81706f21a`, Planning) : la recherche hors semaine lit la page 1 de la liste. À la lane du Planning.

## Tour 6 — cadre du téléphone (T5-J4, T6-J6) et suivi GPS

| Écart | Fait | Où |
|---|---|---|
| T5-J4, deux barres du bas | **fermé dans le code.** Au téléphone, pour qui a « Ma journée », tous les écrans du module servis dans la coque portent la barre « Ma journée / Mes chantiers / Plus » (Interventions, Planification, Parc, Demandes d'achat, Production…). Une seule règle, lue sur les routes du module, pour la barre montée et pour celle de l'ERP qui s'efface. | `coque/barreTelephone.js` (neuf), `CoqueChantiers.jsx`, `layout/BottomTabBar.jsx` |
| T6-J6, « ERP Agentique » | **fermé.** `/planification` n'avait aucun titre déclaré : le nom de repli s'affichait avec ou sans réseau. Titres ajoutés aussi pour Atelier, Paramétrage des kits, Outillage, Demandes d'achat, Import & douane. Nom de repli : celui de la société (marque blanche), jamais une chaîne en dur. | `module.config.jsx`, `layout/routes.meta.js`, `i18n/catalogs/*.json` |
| T6-J6, « Interv… » | **fermé, mesuré sur l'en-tête rendu avec la feuille de style construite, hors pile.** À 360 px, « Interventions » demande 107 px : 12 disponibles avant, 124 après, avec et sans réseau. Le menu, l'emblème et le fil d'Ariane s'effacent, « Plus » et « Mes chantiers » y mènent déjà ; un titre long passe à deux lignes. | `styles/chantiers/61-coque.css` |
| ACHT1503, suivi GPS | **fermé.** Les deux listes montrent le nom servi (`nom`), plus l'identifiant. | `SuiviGpsPage.jsx` |

Hors du brief d'origine, touchés parce que ce tour les nomme : `BottomTabBar.jsx`, `routes.meta.js`, les trois catalogues, `SuiviGpsPage.jsx`.

Non touché, à router au lot `fiche` : `InstallationDetail.jsx:1862` et `:1920` écrivent `u.username ?? u.nom`, donc l'identifiant d'abord.

Reste possible : si une cloche temporaire (export en cours, tâches liées) s'ajoute à l'en-tête à 360 px, « Interventions » peut encore se couper. À rejouer sur la pile par un relecteur : rien n'a été vu dans l'application en marche.

Contrôles du tour 6 : `npm run test:unit` 15 788 verts (1 173 fichiers) ; eslint propre. Tests node : 4 759 verts, **1 rouge venu de l'intégration**, lot `journee` : `TourneeStopsDedup.test.mjs:38` cherche `getMaTournee(today)` alors que `MaJourneePage.jsx` appelle depuis le tour 5 `getMaTournee(today, { suppressErrorToast: true })` ; non touché, et corrigé depuis par l'intégration : ce test est vert après le dernier merge. Gardes choix, étapes, propriété, formes d'API, forme du code et listes page 1 vertes ; `check_test_placement` rouge sur les fichiers de test neufs du lot 3, dont un des miens (`CoqueChantiers.telephone.test.jsx`, tour 3).

## CI `stage-names` rouge sur ff56ad77f1 — liste complète des gardes

Liste jouée en entier sur la branche, intégration fusionnée (`scripts/ci_guards.py`, jobs `stage-names` et `backend-lint-fast`). Réglé : `check_platform` (repli de titre vide, l'appelant met le nom de la société) et `assistant_carte_erp --check` (carte régénérée). Restent rouges, hors placement des tests (31 fichiers) :

| Rouge | Cause | Propriétaire |
|---|---|---|
| `check_forme_code` | `PlanificationPage.test.jsx`, 2 089 lignes : fichier-mur, à découper | lot `planning` |
| test node `LeadCardDensity.apx2.test.mjs` (job frontend, hors `stage-names`) | `63-tous-les-chantiers.css:266`, `var(--ch-surface, #fff)` : retirer le repli `#fff` | lot `chantiers` |

Non jugés comme défauts : `test_nightly_qa_scripts` échoue ici faute de `pwsh` ; `lint-imports` n'est pas sur le PATH ici, lancé à part : 22 contrats tenus, 0 rompu.

## ACHT1993 — reprise après le contre-jugement (PARTIELLE)

Le « Then » de la tâche est tenu : `Response([carte(x) for x in qs])` rend la liste de la forme d'une carte, comme `list(map(carte, qs))`, `list(carte(x) for x in qs)` et la même liste posée d'abord dans une variable. Avant le correctif, le nouveau test échoue sur ses six écritures (`None != {'intervention_id': …}`).

Restent hors contrôle, exprès : une liste complétée après coup (`append`) ou dont les éléments reçoivent une clé en boucle, une vue qui rend tantôt une liste, tantôt un objet, et une liste de listes.

Deux lecteurs d’objets JS sont passés dans `scripts/api_shapes_lecture.py`, pour que `check_api_shapes.py` ne grossisse pas.

`docs/api-contracts.md` régénéré : 398 → 410 fonctions sous contrat, les nouvelles marquées `[liste]`, 0 dette, aucune forme mêlée. Entrées : comptes assignables (`crmApi`, `visitesApi`), checklist et documents échus de la GED, correspondances d'import, fournisseurs de supervision, comparaison de fournisseurs, lot à sortir d'abord, rapport de pertes, classement des créatifs, historique des entités et « mes entités ». Trois clés déjà suivies passent d'« inconnu » à « liste ».

Un mock qui déclare un objet là où le serveur rend une liste nue rougit désormais ; l'enveloppe `{results}` reste tolérée.

## Agenda, tickets SAV et montants réservés

- **Agenda** (`CalendarPage.jsx`) : un glisser refusé affiche la phrase du serveur ; la carte reste à sa date. Le refus `date_passee` commence par le nom technique « date_pose_prevue : » : phrase servie, à corriger au serveur (`planification_pose.py:71`).
- **Fiche du ticket** : seuls les champs changés partent. Un champ non touché suit la relecture du ticket, donc une relecture par un autre panneau ne le fait pas passer pour une saisie. Sans changement, le PATCH part vide, comme deux tests existants l'attendent.
- **Feuille de maintenance** : seules les valeurs changées partent ; le serveur les fusionne (`views.py`, `valeurs.update`).
- **`champs_ignores`** : lu sur ces deux écrans (`lib/champsIgnores.js`, `AvisMontantReserve`), phrase demandée sous le champ, valeur servie remise. Le serveur ne sert pas encore cette clé sur ces routes : testé avec des réponses simulées seulement. Pour la feuille, `champ` peut valoir `<cle>` ou `valeurs.<cle>`.

À faire par d'autres lots, non touché ici :
- `InterventionCapturePanels.jsx::FichePanel` (toit-photos) : c'est la saisie de la feuille d'intervention. Le texte masqué y est déjà en lecture seule, mais la clé `champs_ignores` n'est pas lue. `InterventionFieldExecution.jsx` n'écrit aucun texte libre d'une feuille lui-même.
- `InstallationDetail.jsx:409` (fiche) : l'édition d'une intervention renvoie toujours `compte_rendu`, même inchangé ; même défaut que la fiche du ticket.

Contrôles après fusion : `node --test "src/**/*.test.mjs"` 4 759 verts, 3 sautés, 0 rouge. Vitest complet : 16 066 verts, 1 rouge, `MaterielChantiers.test.jsx:954` (T7-2, lot matériel, arrivé par l'intégration : la phrase du dossier est un objet et non plus un texte). Gardes forme, plateforme, duplicats, listes, formes d'API et propriété : vertes. `check_test_placement` reste rouge.
Après une seconde fusion de l'intégration, ce rouge a disparu : 2 138 verts sur SAV, interventions, chantiers et agenda. La suite vitest complète n'a pas été rejouée à cette tête.
