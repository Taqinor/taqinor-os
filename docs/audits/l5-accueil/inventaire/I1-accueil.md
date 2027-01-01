# I1 — La page d'accueil (`/apps`)

Lecture seule de l'arbre (= `origin/main@6376250dd`). Aucun test exécuté (`frontend/node_modules` absent, suites interdites par le brief). La matrice rôle x tuiles vient d'une **réplique Python** des règles de filtrage, pas du code JS exécuté ; elle suppose aucun module désactivé. Chemins relatifs à `frontend/src/` sauf mention ; `BE/` = `backend/django_core/`.

## 1. Où l'on atterrit et comment on revient

| Cas | Comportement | Source |
|---|---|---|
| `/` connecté | redirige vers la destination calculée ; portail : coquille portail ; anonyme : Login | `router/index.jsx::rootLoader` |
| Après connexion | `next` sûr, sinon destination calculée | `pages/Login.jsx`, `lib/apps/landing.js::resolveLandingFromAuth` |
| Préférence absente | mono-app : `apps[0].to` ; sinon `/apps` | `pages/preferences/prefs.js::resolveLandingPath` |
| Préférence `__dernier__` | `nav.items[0].to` du dernier module, sinon `/apps` | idem (clé `taqinor.landingModule`) |
| Préférence module X | `nav.items[0].to` de X, sans filtre rôle/module | idem |
| Reprise d'app | `taqinor.appResume` : vide (demander, défaut), `reprendre`, `cockpit` ; position en `sessionStorage` `taqinor.apps.resume:<userId>:<app>` | `lib/apps/appPrefs.js`, `pages/home/HomeMenu.jsx::destinationDe` |
| `/apps` | `authLoader` (dont redirection `/mot-de-passe` si changement imposé) | `router/index.jsx` |
| Module désactivé | `/app-non-activee?app=` | `router/moduleRoutes.jsx::moduleLoader` |
| Première fois | depuis `/`, `/apps`, `/dashboard`, un nouvel utilisateur est envoyé une fois vers `/prise-en-main` si le module est actif | `components/layout/Layout.jsx::usePriseEnMainCoquille` |
| Retour à l'accueil | marque et bouton de l'en-tête, barre basse, barre latérale, `g g`, rails CRM/Chantiers, `AppNotInstalled` | `components/layout/Header.jsx`, `BottomTabBar.jsx`, `Sidebar.jsx`, `providers/shortcuts.js` |

Par rôle : la seule différence d'atterrissage par défaut est le mono-app (Commercial terrain : `/visites`).

## 2. Éléments de `HomeMenu`

| Élément | Source de données | Clic / geste | Qui le voit |
|---|---|---|---|
| Titre « Mes applications » + sous-titre (texte tactile ou « Tapez pour filtrer ») | statique, `useIsMobile` | aucun | tous |
| `CarteAccueil` « Ma prise en main » (paliers, bouton Doré du jour) | `GET /onboarding/prise-en-main/moi/` + copie locale (`features/onboarding/priseEnMain/CarteAccueil.jsx::CarteAccueil`) | vers le parcours | **téléphone seulement**, module `prise_en_main` actif, pas technicien, données présentes, carte non retirée |
| Recherche « Rechercher une application… » | filtre local libellé/clé/description, sans accents | Entrée ouvre la 1re tuile ; Échap vide | tous |
| « Reprendre la visite — {lead} » | `GET /visites/ma-journee/` (`useMaJournee`) | `/visites/{id}` | a l'app visites et une visite commencée non terminée |
| « En route — {lead} · {heure} » / « Arrivé — … » | idem, jour servi | enregistre le jalon (`features/visites/visitesOffline.js::pointerJalon`), puis `/visites` ou `/visites/{id}` ; échec : « Départ non enregistré. Ouvrez Visites et réessayez. » | a l'app visites et une visite du jour à démarrer |
| Sections Favoris, Récents, Toutes les applications, Extensions (recherche : « Résultats ») | `localStorage` `taqinor.sidebar.pinned`, `taqinor.launcher.recent` (3 max), `taqinor.apps.order` (`lib/apps/appSearch.js::grouperApps`) | — | tous |
| Tuile | `useInstalledApps` | `app.to` ou reprise ; ajoute aux récents ; préchargement au survol/focus | selon rôle (§3) |
| Badge de tuile (valeur + `title` = libellé) | §4 | aucun propre (clic = tuile) | §4 |
| Étoile (épingler) | `localStorage` | bascule le favori ; `tabIndex -1` | tous |
| Poignée de glisser | `taqinor.apps.order` (dnd-kit : souris 6 px, tactile 150 ms, clavier) | réordonne ; le regroupement par section demeure | tous, hors recherche |
| « Reprendre » | `sessionStorage` | écran mémorisé ; `tabIndex -1` | préférence « demander » et position connue (masqué pour visites si visite commencée) |
| État vide « Aucun résultat » | — | — | recherche sans résultat |
| État vide « Aucune app activée » | — | admin : « Ouvrir Applications » vers `/parametres` ; autres : renvoi à l'administrateur | `useIsAdmin` |
| `AppNotInstalled` (écran voisin) | `?app=`, libellé de `moduleConfigs` | admin « Activer » vers `/parametres` ; « Menu d'accueil » vers `/apps` | tous |

Le composant n'affiche aucune bannière d'onboarding autre que `CarteAccueil`, aucun compteur d'approbations, aucune relance en retard, aucun montant propre (un montant peut toutefois arriver par un badge, §4).

## 3. Tuiles

Règle : modules de `moduleConfigs` ayant des entrées de navigation, moins les modules désactivés, filtrés par la liste `app_<clé>_voir` (opt-in) ; la 1re entrée visible donne `to` et l'icône ; tri par famille (socle solaire, générique, option) (`lib/apps/useInstalledApps.js::buildInstalledApps`, `router/moduleGating.js::estAutoriseEntree`).

Registre (20, ordre de grille) : stock, sav, crm, visites, ventes, installations (« CHANTIERS »), calepinage, portail, adsengine (« PUBLICITÉ »), taches, ia, tiers, reporting (« ANALYSE »), admin (« TABLEAU DE BORD »), ged, parametres, entites, adminops, core (« DONNÉES »), prise_en_main (livrée éteinte). Rôles : `BE/apps/roles/permissions_registre.py::CANONICAL_SYSTEM_ROLES`.

| Rôle | Palier | Tuiles | Détail (destination notable) |
|---|---|---|---|
| Directeur, Administrateur | admin | 20 | tout |
| Commercial responsable | responsable | 17 | pas de taches, entites, adminops |
| Responsable | responsable | 17 | idem ; chantiers vers `/ma-journee` |
| Technicien responsable | responsable | 17 | crm vers `/calendrier`, ventes vers dossiers réglementaires |
| Admin RH | responsable | 15 | pas de visites, calepinage, taches, entites, adminops |
| Admin Ventes | responsable | 15 | pas de visites, prise_en_main |
| Commercial | normal | 12 | stock, sav, crm, visites, ventes, installations, calepinage, ia, tiers, reporting (`/reporting/balance-agee`), admin, ged |
| Technicien | normal | 12 | mêmes clés ; reporting vers `/approbations`, crm vers `/calendrier` |
| Magasinier | normal | 10 | sans visites ni calepinage ; reporting vers `/approbations` |
| Viewer, Utilisateur | normal | 11 | sans visites |
| Commercial terrain | normal | 1 | visites |

« taches » : Directeur et Administrateur seulement. Rôles portail (3) : redirigés vers le portail, ne voient pas `/apps`.

## 4. Badges et chiffres

Appel : `GET /reporting/reports/kpi-federes/?vue=badges` (`lib/apps/useAppBadges.js::chargerBadges`, `api/reportingApi.js::kpiBadges`), cache module 60 s, échec silencieux. Le front n'appelle que si `estResponsable` et, pour un rôle fin non admin, s'il a un code `reporting_*`. Serveur : `BE/apps/reporting/reports.py::kpi_federes` (`IsResponsableOrAdmin`), fournisseurs listés par `BE/core/platform.py::kpi_providers` ; `_badges_depuis_tuiles` retient **la première tuile numérique > 0 de chaque app** ; la clé d'app est le 2e segment du chemin du fournisseur.

`estResponsable` (`hooks/useHasPermission.js`) : admin, ou au moins un code d'écriture. Donc un « non-manager » comme Commercial ou Technicien compte comme responsable et reçoit les badges fédérés (ils ont un code reporting). Magasinier, Commercial terrain, Viewer, Utilisateur : aucun badge fédéré.

| Fournisseur (`platform.py`) | Badge possible (1re tuile > 0, dans l'ordre) | Ce qui est compté | Tuile qui le porte |
|---|---|---|---|
| crm `apps.crm.kpis.kpi_crm` | « Leads actifs », puis étapes, puis perdus | tous les leads de la société non archivés, non perdus | CRM |
| ventes `apps.ventes.reports.kpi_ventes` | « kWc conçus » (décimal), kWc signés, taux | société | VENTES |
| visites `apps.visites.selectors.kpi_visites` | « Visites à venir », « En attente du feu vert », « Validées (30 j) » | société | VISITES |
| adsengine `apps.adsengine.selectors.kpi_publicite` | « Dépense pub (7 j) » (MAD), puis leads Meta | société | PUBLICITÉ |
| adminops `apps.adminops.selectors.kpi_adminops` | Health score (/100), puis taux d'adoption | score société | ADMINISTRATION AVANCÉE |
| reporting `apps.reporting.calepinage_kpis.kpi_calepinage` | « Calepinages », kWc conçus, devis signés, délai médian | société | **ANALYSE** (pas Calepinage) |
| uxviews `apps.uxviews.selectors.kpi_adoption_ux` | adoption UX | société | aucune tuile `uxviews` : jamais affiché |
| calepinage, entites, ged, installations, outillage, sav, stock, taches | liste vide | — | — |

Le badge n'affiche que la valeur et le libellé en `title`, jamais l'unité (`pages/home/HomeMenu.jsx::CelluleApp`).

Badges personnels, qui remplacent ou complètent :

| Badge | Source | Compte | Pour qui |
|---|---|---|---|
| « Tâches du jour » | `GET taches/badge/` (`features/taches/useBadgeTaches.js`, `BE/apps/taches/services/journee.py::badge`) | éléments ouverts Essentiel / Prévu / Ce soir, plafond 99 | `taches_voir` |
| « Mes visites du jour » | `/visites/ma-journee/` non closes (`BE/apps/visites/selectors.py::ma_journee` : du jour **et en retard**) | ses visites | app visites ; si 0, le badge société « Visites à venir » reste |

## 5. États, téléphone, clavier

| État | Comportement |
|---|---|
| Chargement | aucun indicateur ; badges et bannières de visite apparaissent après coup |
| Erreur badges / tâches / ma-journee | silencieuse (les tâches gardent le dernier chiffre) |
| Hors ligne | aucun message propre à l'accueil ; `HomeMenu` appelle `getMaJournee` direct et non `lireMaJourneeAvecCopie` (`features/visites/visitesOffline.js`) ; le jalon passe par `pointerJalon` hors-ligne |
| Vide | deux textes (§2) |
| Téléphone (`ui/ResponsiveDialog.jsx::useIsMobile`, max 767 px) | sous-titre « Touchez… », `CarteAccueil`, pas de focus initial |
| Clavier | focus initial : dernière tuile utilisée sinon recherche ; flèches (linéaires), Début/Fin, Échap vide et revient au champ, une lettre tapée va au champ ; étoile et « Reprendre » hors tabulation |

## 6. Tests existants (non exécutés)

| Fichier | Nb `it`/`test` | Ce qu'il prouve (d'après les noms) |
|---|---|---|
| `pages/home/HomeMenu.test.jsx` | 54 | ODY2/10/12/13/14 : filtrage, un seul appel de badges, badge sur tuile, erreur réseau, préchargement, rôle et module désactivé, saisie/Entrée/Échap, flèches, récents, favoris, ordre, états vides, PEM49 ; ODY29 reprise ; ODY32 focus ; AVIS62/330 et K6 visites |
| `pages/home/HomeMenu.priseEnMain.test.jsx` | 5 | carte prise en main |
| `pages/home/AppNotInstalled.test.jsx` | 6 | écran module non activé |
| `lib/apps/useAppBadges.test.jsx` | 12 | indexation, appel unique, cache, échec, ADRG141, TCH124 |
| `lib/apps/appVisibility.test.jsx` | 6 | visibilité des apps |
| `router/index.ody3Landing.test.mjs`, `index.ody8AppNonActivee.test.mjs` | non comptés | atterrissage, module désactivé |
| `frontend/e2e/apps-shell.spec.js` (ODY31), `apps-a11y.spec.js`, `cross-app.spec.js` (ODY7), `mobile.spec.js` (E16, ODY6, MB6), `health.spec.js` (E15) | non comptés | coquille, axe/focus/LCP, navigation inter-apps, débordement et atterrissage mobile, erreurs console |
| `frontend/e2e/demo-first-login.spec.js`, `prise-en-main-parcours.spec.js`, `calepinage-mesures-*`, `acceptation/tch.spec.js` | non lus | passent par `/apps` |
| `BE/apps/reporting/tests_ody10_badges.py`, `tests_kpi_federes.py`, `tests_cal218_kpis.py` | non comptés | 1re valeur positive par app, isolation société, module désactivé, registre |

## 7. Décisions fondateur

| Id / source | Contenu | Lien avec l'accueil |
|---|---|---|
| D-ALEC-2 (`portee_du_role`, 11/11/2026) | les tableaux de bord, **accueil** compris dans la question, suivent la portée du rôle | ALEC22/23/24 cochées sur les tableaux de bord ; les badges fédérés ne reçoivent que `company` |
| D-ASUP-7 (`retirer`, 17/11/2026) | pas de tuile « à faire » sur l'accueil lue d'`attention-summary` | borne une éventuelle tuile de retards |
| D-ODY33 (a, 09/10/2026) | mode « Apps » validé en prod, ancien shell retiré | `/apps` est la navigation inter-apps |
| D-TCH-2 (`docs/claude-memory/taches-decisions-fondateur.md`) | sur iPhone l'icône ouvre « Ma journée », badge en v1 | badge Tâches |
| `docs/claude-memory/prise-en-main-decisions-l5.md` (26/12/2026) | les 5 mécanismes d'accueil remplacés par la seule « Prise en main » ; exemple d'abord | `CarteAccueil` |
| `cockpit-controle-suivi.md`, `directeur-peut-tout.md` | lus par recherche : rien de propre à l'accueil | — |

## 8. Propriétaires (`scripts/check_ownership.py --owner-of`)

| Lane | Fichiers cités |
|---|---|
| deploy | `pages/home/*` (`HomeMenu.jsx`, `AppNotInstalled.jsx`, tests), `lib/apps/*` (dont `appSkus.js` append-only), `pages/preferences/prefs.js`, `router/index.jsx` (append-only), `moduleRoutes.jsx`, `moduleGating.js`, `components/layout/{Layout,Header,Sidebar,BottomTabBar,NotificationBell}.jsx`, `hooks/useHasPermission.js`, `ui/ResponsiveDialog.jsx`, `frontend/e2e/apps-shell.spec.js` |
| analyse | `api/reportingApi.js`, `BE/apps/reporting/reports.py`, `calepinage_kpis.py`, `tests_ody10_badges.py`, `BE/apps/uxviews/selectors.py` |
| lead | `pages/visites/visiteHelpers.js`, `features/visites/visitesOffline.js`, `api/visitesApi.js`, `BE/apps/crm/kpis.py`, `BE/apps/visites/selectors.py` |
| taches | `features/taches/useBadgeTaches.js`, `BE/apps/taches/views/journee.py` |
| parametres | `CarteAccueil.jsx` |
| devis | `BE/apps/ventes/reports.py` |
| acquisition | `BE/apps/adsengine/selectors.py` |
| securite | `BE/core/platform.py`, `BE/apps/adminops/selectors.py`, `BE/apps/roles/permissions_registre.py` (append-only), `BE/authentication/permissions.py` |

## 9. Coût d'interaction (chemin le plus court permis par le code ; session déjà ouverte, bureau, préférences par défaut)

### Job 1 — un commercial, le matin : quoi faire d'abord, et le commencer

| Étape | Clics | Caractères | Chargements / appels attendus | Décisions à l'oeil |
|---|---|---|---|---|
| Ouvrir l'ERP, arrivée `/apps` | 0 | 0 | 1 page ; badges + ma-journee | parcourir 12 tuiles |
| Visite du jour à démarrer : « En route » | 1 | 0 | jalon + `/visites` | 0 |
| Sinon tuile CRM (`/crm/leads`) (clavier : « crm » + Entrée) | 1 | (3 + 1 touche) | 1 écran (appels non lus) | 1 |
| « Suivi des relances » (`/crm/relances`) | 1 | 0 | 1 écran (non lu) | choisir dans le menu CRM |

Relances : **2 clics, 2 écrans, 0 caractère**. L'accueil ne dit pas : quoi faire en premier, relances dues ou en retard, devis à relancer ; le badge CRM est le total société des leads actifs. Il faut aller dans `/crm/relances`, `/crm/cockpit` ou « Ma file » `/activites` (`lib/apps/ActiveAppContext.jsx::ORPHAN_NAV_ITEMS`). Contenu de ces écrans : non lu. La préférence d'atterrissage ne vise que la 1re entrée d'un module.

### Job 2 — le directeur : ce qui a besoin de lui aujourd'hui

| Besoin | Chemin depuis `/apps` | Clics | Écrans | À l'oeil |
|---|---|---|---|---|
| Approbations en attente | cloche, puis « N approbations en attente » (`NotificationBell.jsx`, ligne présente si total > 0) | 2 | 1 (`/approbations`) | lire le panneau |
| Relances en retard | tuile CRM, puis « Suivi des relances » | 2 | 2 | 20 tuiles, puis menu |
| Argent | tuile « TABLEAU DE BORD » (`/dashboard`) ; contenu non lu | 1 | 1 | lire le tableau |
| Retours à l'accueil entre les trois | bouton d'en-tête | 2 | 2 | 0 |

Total : **environ 7 clics, 6 écrans, 0 caractère**. L'accueil ne dit ni approbations, ni retards, ni argent (hors « Dépense pub » sur la tuile Publicité et « Tâches du jour »). `/approbations` n'a pas de tuile à son nom.

## 10. Défauts vus en lisant (lecture seule, non rejoués)

| # | Où | Ce qui ne va pas | Test existant ? |
|---|---|---|---|
| 1 | `BE/apps/crm/kpis.py::kpi_crm` et autres fournisseurs ; `reports.py::kpi_federes` | badges à l'échelle de la société servis à un Commercial, sans portée du rôle : contraire à D-ALEC-2 (ici des nombres, et la dépense pub en MAD) | non (isolation société seulement) |
| 2 | `BE/apps/reporting/reports.py::_cle_app_depuis_provider` + `calepinage_kpis.py` | le badge « Calepinages » se pose sur la tuile ANALYSE | non vu |
| 3 | `reports.py::_badges_depuis_tuiles` | un score, un montant MAD ou des kWc décimaux deviennent un « compteur » de tuile, sans unité à l'écran (`HomeMenu.jsx::CelluleApp`) | les tests exigent seulement un nombre > 0 |
| 4 | `pages/home/HomeMenu.jsx` (`nbVisitesDuJour`) | « Mes visites du jour » inclut les visites en retard | non |
| 5 | `HomeMenu.jsx` (badge visites) | journée personnelle vide : le badge société « Visites à venir » reste, un chiffre qui n'est pas le sien | oui, comportement voulu (« journée vide : le badge fédéré reste ») |
| 6 | `lib/apps/useAppBadges.js`, `features/taches/useBadgeTaches.js` | caches de module non vidés à la déconnexion : `authSlice.js::logoutUser` émet `AUTH_LOGOUT_EVENT` (aucun des deux n'écoute) et `Header.jsx::handleLogout` navigue sans recharger ; pendant 60 s un autre utilisateur du même onglet peut recevoir les chiffres du précédent ; `useAppBadges` part du cache même sans droit ; `_resetBadgeCache` et `reinitialiserBadgeTaches` sans appelant de production | non |
| 7 | `pages/preferences/prefs.js::resolveLandingPath` | `items[0].to` sans filtre rôle/module : peut mener à `/403` ou « non activée » | non vu dans les noms de tests |
| 8 | `lib/apps/appPrefs.js` | favoris, récents, ordre non séparés par utilisateur/société (poste partagé), alors que la reprise l'est | non vu |
| 9 | `reports.py::kpi_federes` | appel des fournisseurs sans `try` : un seul en erreur fait échouer tout, et le front le tait | non vu |
| 10 | `BE/apps/uxviews` (fournisseur déclaré) | badge calculé pour une app sans tuile | non |
