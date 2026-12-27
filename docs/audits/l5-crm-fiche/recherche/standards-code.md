# Lane « standards-code » — ranger la fiche et la liste des leads sans changer leur comportement

## Round 1 (27/12/2026)

Cherché : standards Django, DRF, React, Redux, Testing Library, figement de comportement, refactoring par lots, retours
d'expérience. 13 recherches web, 50 pages ouvertes par WebFetch. Toutes les sources ont été lues le 2026-12-27.
Limite de lecture : WebFetch rend la page à travers un petit modèle ; les citations entre guillemets sont celles qu'il a
rendues, pas relues caractère par caractère. « page lue » / « extrait seulement » selon le BRIEF. Les « trois points
F/U/B » ne s'appliquent pas (sujet : le code). Constats : 30 (STD-1 à STD-30), tous neufs (premier round).

Aucun produit n'a été modifié, aucun test n'a été lancé. L'état du dépôt cité vient des quatre fichiers `comprendre/`
et de lectures directes (`tests_scission_golden.py`, `golden/`, `scripts/forme_code/`, `eslint.config.js`).

## 0. Ce que le dépôt a déjà (à réutiliser, pas à réinventer)

- `apps/crm/tests_scission_golden.py` (en-tête lu) fige routes, permissions, champs des sérialiseurs dans l'ordre,
  modèles, récepteurs, façades, empreintes AST par symbole, et 23 réponses HTTP (`golden/scission_crm_http/` :
  20 GET, 3 POST relance ; **aucun PATCH ni POST de lead**). Règle écrite : une tâche de déplacement ne re-capture jamais.
- `check_forme_code.py` : fichier >= 2 000 lignes ne grossit pas, fonction neuve <= 60 lignes, fonction > 100 ne
  grossit pas, pas de nouveau ré-export hors déplacement prouvé.
- `.importlinter` (contrats `independence` / `forbidden` sur les `models`), porte `backend-openapi` en CI.
- Écran : rien d'équivalent au golden. `eslint.config.js` n'a ni `max-lines` ni `complexity` ; pas de `msw` ni de
  TypeScript dans `package.json` ; aucun `createApi(` dans `frontend/src` ; 47 tests sur 75 de la liste lisent le source.

## 1. Constats sourcés

### Django

- **STD-1** Découper `models.py` en paquet `models/` est le schéma officiel ; il faut importer chaque modèle dans
  `__init__.py`, explicitement. Citation : « You must import the models in the __init__.py file. »
  [Django 5.2, Models](https://docs.djangoproject.com/en/5.2/topics/db/models/). Page lue. Solidité : forte.
- **STD-2** La doc ne dit pas qu'un déplacement de classe ou un changement d'ordre de champs est sans migration (page
  des opérations lue : rien). La preuve est l'exécution : « Makes makemigrations exit with a non-zero status when model
  changes » ([django-admin](https://docs.djangoproject.com/en/5.2/ref/django-admin/), page lue). Forte.
- **STD-3** Toute fonction citée par une migration (validateur, `default`) doit rester importable : « will need to be
  kept around for as long as there is a migration referencing them » ([Migrations](https://docs.djangoproject.com/en/5.2/topics/migrations/), page lue). Forte.
- **STD-4** Déplacer un modèle d'une app à l'autre touche l'état des migrations : `SeparateDatabaseAndState`, avec
  l'avertissement « this can break the migration framework, even leading to data loss »
  ([Migration operations](https://docs.djangoproject.com/en/5.2/ref/migration-operations/), page lue). La page
  « how-to » ne traite pas ce cas (lue). Forte. Conséquence : hors de tout lot de rangement.
- **STD-5** Logique de table dans le manager ou le QuerySet : « preferred way to add "table-level" functionality » ;
  logique d'une ligne dans le modèle ([Managers](https://docs.djangoproject.com/en/5.2/topics/db/managers/), page lue). Forte.
- **STD-6** Ne pas rattraper d'exception dans un bloc `atomic` (« Avoid catching exceptions inside atomic! ») ; les
  effets hors base passent par `on_commit` ([Transactions](https://docs.djangoproject.com/en/5.2/topics/db/transactions/), page lue).
  Forte. Sortir du code d'un `with atomic()` change le comportement (`perform_update` en a un).
- **STD-7** Les récepteurs se branchent dans `ready()` ; un module importé deux fois peut enregistrer deux fois, d'où
  `dispatch_uid` ([Signals](https://docs.djangoproject.com/en/5.2/topics/signals/), page lue). Forte.
- **STD-8** `assertNumQueries` fige un nombre de requêtes ([Testing tools](https://docs.djangoproject.com/en/5.2/topics/testing/tools/), page lue jusqu'à 100 000 caractères). Forte.

### Django REST Framework et couche métier

- **STD-9** L'URL d'une `@action` vient du nom de la méthode (« based on the method name ») sauf `url_path`/`url_name`
  ([Routers](https://www.django-rest-framework.org/api-guide/routers/), page lue). Renommer une méthode renomme l'API. Forte.
- **STD-10** Les actions viennent de mixins composés sur `GenericViewSet` ; les droits par action se font dans
  `get_permissions` sur `self.action` ([ViewSets](https://www.django-rest-framework.org/api-guide/viewsets/), page lue).
  Aucune règle officielle « un fichier par ViewSet ». Forte.
- **STD-11** `perform_create/update/destroy` sont les points d'accroche documentés pour le contexte de requête et les
  effets avant/après ([Generic views](https://www.django-rest-framework.org/api-guide/generic-views/), page lue). Forte.
- **STD-12** Validation : `validate_<champ>` puis `validate()` ; le `Meta` d'un sérialiseur ne s'hérite pas
  implicitement ; DRF recommande `fields` explicite (« strongly recommended »)
  ([Serializers](https://www.django-rest-framework.org/api-guide/serializers/), page lue). Forte. Le CRM utilise
  `exclude` : passer à `fields` changerait l'ordre et la sortie, donc pas dans un rangement.
- **STD-13** HackSoft : « Models should take care of the data model and not much else. » ; écritures en services
  `<entity>_<action>` à arguments nommés, lectures en selectors, pas de métier dans les API ; services découpables en
  dossier. [Styleguide](https://raw.githubusercontent.com/HackSoftware/Django-Styleguide/master/README.md), page lue.
  Moyenne (guide d'agence).
- **STD-14** J. Bennett (2020) est contre les couches de services : la logique va sur le modèle, le manager et le
  QuerySet (« it's probably not what you want in Django apps »).
  [b-list](https://b-list.org/weblog/2020/mar/16/no-service/), page lue. Opinion argumentée ; âge 6 ans.
- **STD-15** Kraken/Octopus : couche domaine pour la logique réutilisable, « Models should not contain any business
  logic » ([patterns](https://github.com/octoenergy/public-conventions/blob/main/conventions/patterns.md)) ; mais ses
  conventions Django réservent `save()` à des méthodes « mutator » du modèle et préfèrent le QuerySet au manager
  ([django](https://github.com/octoenergy/public-conventions/blob/main/conventions/django.md)). Pages lues. Forte pour
  une grande base de code, contradictoire entre les deux pages. Kraken : structure en trois couches pour les gros
  projets ([2018](https://engineering.kraken.tech/news/2018/06/28/django-project-structure.html), page lue).
- **STD-16** import-linter sait imposer des couches, imports indirects compris
  ([layers](https://import-linter.readthedocs.io/en/stable/contract_types/layers/), page lue). Forte. Un contrat intra-CRM
  (vues vers services vers modèles) est possible mais n'existe pas ; non essayé sur ce code.

### React et Redux

- **STD-17** Un composant s'occupe d'une chose : « a component should ideally only be concerned with one thing. » ;
  état minimal, le reste calculé au rendu ([Thinking in React](https://react.dev/learn/thinking-in-react),
  [state structure](https://react.dev/learn/choosing-the-state-structure), pages lues). Forte.
- **STD-18** Un hook personnalisé se nomme par son usage (`use…`), partage la logique et pas l'état ; pas de hooks de
  « cycle de vie » type `useMount` ([custom hooks](https://react.dev/learn/reusing-logic-with-custom-hooks), page lue). Forte.
- **STD-19** L'état est lié à la position dans l'arbre ; ne jamais définir un composant dans un composant
  ([preserving state](https://react.dev/learn/preserving-and-resetting-state), page lue). Forte. Remonter l'état au
  parent commun, une seule source ([sharing state](https://react.dev/learn/sharing-state-between-components), page lue).
- **STD-20** Beaucoup d'effets sont inutiles ([You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect),
  page lue). Forte. Les retirer change le moment d'exécution : c'est une correction, pas un rangement.
- **STD-21** Redux : dossier par fonctionnalité, calculs dans des selectors `select…`, peu d'état de formulaire dans le
  store, RTK Query par défaut pour les données serveur ([Style Guide](https://redux.js.org/style-guide/), page lue). Forte.
  La page [comparaison](https://redux.js.org/toolkit/rtk-query/comparison) (lue) dit de garder un outil qui convient ;
  cache différent : adopter RTK Query est un changement de comportement.

### Tests et figement

- **STD-22** Un test de détail d'implémentation casse au refactoring : « can give you a false negative when you
  refactor your code. » et peut aussi laisser passer une panne
  ([Kent C. Dodds](https://kentcdodds.com/blog/testing-implementation-details),
  [common mistakes](https://kentcdodds.com/blog/common-testing-mistakes), pages lues). Forte (reconnue ; auteur lié à
  Testing Library).
- **STD-23** Testing Library : agir sur le DOM comme l'utilisateur ; `getByRole` d'abord, `data-testid` en dernier
  ([principes](https://testing-library.com/docs/guiding-principles),
  [requêtes](https://testing-library.com/docs/queries/about)) ; `user-event` plutôt que `fireEvent`
  ([intro](https://testing-library.com/docs/user-event/intro)). Pages lues. Forte. Fowler :
  « Test for observable behaviour instead. » ([pyramide](https://martinfowler.com/articles/practical-test-pyramid.html), page lue).
- **STD-24** Caractérisation : on enregistre ce que le code fait, pas ce qu'il devrait faire (« descriptions of what we
  have rather than statements of correctness »,
  [Feathers](https://michaelfeathers.silvrback.com/characterization-testing), page lue). Même technique que les
  « approval tests » ; risques : sorties bruitées à nettoyer, mises à jour sans relecture
  ([understandlegacycode](https://understandlegacycode.com/blog/characterization-tests-or-approval-tests/), page lue).
  Vitest : instantanés commités, relus, jamais écrits en CI ([guide](https://vitest.dev/guide/snapshot), page lue). Forte.
- **STD-25** Retours d'expérience de remplacement de tests : Sentry, fichier par fichier, 1 an 4 mois ; `getByRole`
  très lent sur de gros composants, délais avec `userEvent.type`
  ([Sentry](https://blog.sentry.io/sentrys-frontend-tests-migrating-from-enzyme-to-react-testing-library/), page lue).
  Slack : conversion par codemod + LLM réussie à environ 80 % sur des fichiers choisis, le reste à la main
  ([Slack](https://slack.engineering/balancing-old-tricks-with-new-feats-ai-powered-conversion-from-enzyme-to-react-testing-library-at-slack/), page lue).
  Moyenne : migrations depuis Enzyme, pas depuis des tests qui lisent le source.

### Refactorer et découper en lots

- **STD-26** Refactorer = restructurer « without changing its observable behavior. »
  ([Fowler](https://martinfowler.com/bliki/DefinitionOfRefactoring.html), page lue). Forte.
- **STD-27** Gros changement par étapes, système livrable à tout moment : couche d'abstraction
  ([Branch by Abstraction](https://martinfowler.com/bliki/BranchByAbstraction.html)), élargir-migrer-contracter
  ([Parallel Change](https://martinfowler.com/bliki/ParallelChange.html)), remplacement progressif
  ([Strangler Fig](https://martinfowler.com/bliki/StranglerFigApplication.html)). Pages lues. Forte.
- **STD-28** Refactoring dans un changement séparé des correctifs ; repère « 100 lines is usually a reasonable size »,
  1 000 trop gros ([Google](https://google.github.io/eng-practices/review/developer/small-cls.html), page lue). Forte.
  Le repère vise la relecture : un déplacement pur vérifié par machine peut le dépasser (notre lecture).
- **STD-29** Relire un déplacement : `git diff --color-moved` (zebra, `--color-moved-ws=allow-indentation-change`)
  ([diff-options](https://git-scm.com/docs/diff-options)) ; garder le `blame` : `-C -C`, `--ignore-revs-file`
  ([git-blame](https://git-scm.com/docs/git-blame)). Pages lues. Forte. C'est une aide visuelle, pas une preuve.
- **STD-30** Tailles : aucun standard officiel. Les règles ESLint ont pour défauts `max-lines` 300 (« usually range
  from 100 to 500 lines ») ([max-lines](https://eslint.org/docs/latest/rules/max-lines)) et `max-lines-per-function` 50
  ([règle](https://eslint.org/docs/latest/rules/max-lines-per-function)). Pages lues. Défauts d'outil. Pour comparer un
  schéma d'API, `oasdiff diff` montre tout écart, documentation comprise, et `breaking` seulement les ruptures
  ([oasdiff](https://github.com/oasdiff/oasdiff), page lue) ; le dépôt a déjà sa porte OpenAPI.

## 2. Contradictions et choix pour CE dépôt

| Question | Pour | Contre | Choix ici et raison |
|---|---|---|---|
| Services/selectors ou « fat models » | HackSoft (STD-13), Kraken patterns (STD-15) | Bennett (STD-14), doc managers (STD-5), Kraken django (mutateurs sur le modèle) | **Services/selectors** entre apps et pour l'orchestration (règle `CLAUDE.md`, façades existantes) ; invariants d'une ligne sur `Lead` (`Lead.save` reste) ; filtres réutilisés en QuerySet seulement en lot à part. |
| Paquet `models/` ou modules frères | Django documente le paquet (STD-1) | `comprendre/modele.md` : empreinte CODEMAP, `check_db_invariants`, test qui lit `models.py` par chemin | **Modules frères `models_<x>.py` + ré-export**, déjà en place (SPL91-93). Le paquet resterait correct pour Django mais casserait nos gardes. |
| Un fichier par ViewSet | usage courant (non sourcé) | DRF n'impose rien (STD-10) | **Découpe par sujet** (`*_views.py` : référentiels, chatter, archivage, liste). `LeadViewSet` reste UNE classe composée de mixins : URL et noms d'actions inchangés. |
| Paire `InputSerializer`/`OutputSerializer`, une API par opération | HackSoft | DRF ViewSets | **Non** : changerait routes et schéma. Refusé pour un rangement. |
| RTK Query par défaut | Style guide (STD-21) | « keep using that tool » si ça convient | **Non dans ces lots** (cache et rechargement différents). |
| Instantanés | Feathers, Vitest (STD-24) | instantanés mis à jour sans lire ; Kent sur les tests fragiles (STD-22) | **Oui côté serveur** (réponses JSON nettoyées). **Non côté écran** pour le DOM entier : assertions de comportement ; instantané seulement pour des sorties de fonctions pures (charge utile, filtres). |
| Petits lots (100 lignes) ou déplacement massif | Google (STD-28) | un fichier de 3 000 lignes ne se découpe pas en 100 lignes | **Un lot = un fichier source, une famille** ; la taille se juge sur les lignes modifiées hors déplacement. |

## 3. Standards retenus

Les seuils chiffrés marqués (choix maison) ne viennent d'aucune source.

**Lots**
1. Un lot de rangement ne fait que déplacer ou extraire ; aucun correctif, renommage public, ni nouvelle fonction.
   Vérif : golden non re-capturé, tests modifiés limités aux chemins d'import (STD-26, 28).
2. Deux temps séparés : d'abord déplacement pur (empreinte AST identique), ensuite extraction de logique. Vérif :
   `test_empreintes_ast` vert au premier temps ; `git diff --color-moved` relu (STD-29).
3. Un lot = une PR annulable par `git revert`, au plus ~5 tâches (choix maison). Vérif : revert à blanc propre.
4. Les bugs déjà trouvés (C1-C4 fiche, C1-C9 liste, constats api §0) se corrigent AVANT ou APRÈS, jamais dedans ;
   le figement les décrit tels quels et le note (STD-24).

**Figer avant**
5. Serveur : compléter le golden HTTP avec les écritures de lead (POST, PATCH perdu / étape / opposé, 400 et 409,
   PII masquée) et les rôles. Vérif : fichiers `PATCH_leads_*.json` présents avant le premier déplacement.
6. Serveur : requêtes comptées sur liste, détail, PATCH (`assertNumQueries` ou budgets existants) ; aucun budget
   relevé dans un lot de rangement (STD-8).
7. Écran : avant de découper un composant, des tests Testing Library de ce qu'on voit et de ce qui part à l'API
   (gestes, charge utile exacte, clavier, états vide/chargement/erreur). Vérif : verts sur l'ancien code.
8. Un test qui lit le source n'est supprimé que lorsque son remplaçant de comportement est vert, puis **rouge après
   sabotage volontaire** de la règle. Lot séparé, avant le déplacement. Vérif : compteur `readFileSync` décroissant,
   jamais croissant (STD-22).
9. Les hooks DOM listés dans `comprendre/ecran-*.md` (ids, classes, `data-testid`, événements, clés de stockage) sont un
   contrat. Vérif : grep avant/après identique ; e2e verts.

**Serveur**
10. `app_label`, `db_table`, ordre des champs de `_meta` inchangés ; aucun champ existant déplacé dans un mixin.
    Vérif : `test_modeles` + `makemigrations --check` (STD-2).
11. Modules frères `models_<x>.py`, ré-exportés depuis `models.py` ; validateurs et `default` cités par des migrations
    restent importables au même chemin. Vérif : `test_facades`, base neuve migrée (STD-3).
12. FK vers les modèles en chaîne (`'crm.Lead'`) ; `lint-imports` vert sans ajout d'`ignore_imports`.
13. Noms de vues `*_views.py`, noms d'actions, `url_path`, noms de classes de sérialiseurs inchangés. Vérif : golden
    routes/permissions/sérialiseurs et schéma OpenAPI sans écart (STD-9).
14. Où vit une règle : invariant d'une ligne = modèle ; orchestration et écriture = service ; lecture = selector ;
    forme d'entrée = sérialiseur ; droits = `get_permissions`. Vérif : relecture ; aucune règle neuve dans une vue.
15. Les frontières `atomic`, l'ordre des effets dans `perform_update` et les `dispatch_uid` ne changent pas. Vérif :
    `test_recepteurs`, tests de PATCH atomique (STD-6, 7).
16. Nommage des fonctions extraites : `<entité>_<action>` ou la convention française déjà en place, une seule par
    module ; pas de couche neuve (ni repository, ni DTO). Vérif : relecture (STD-13).

**Écran**
17. Découper par responsabilité : composant de présentation, hook `use<Usage>`, fonctions pures dans un `.js` testé.
    Vérif : relecture (STD-17, 18).
18. Aucun composant défini dans un composant ; un état extrait reste dans un composant monté aussi longtemps
    qu'avant ; `key` inchangées. Vérif : test « replier / changer d'onglet garde la saisie » (STD-19).
19. Ni ajout, ni retrait, ni déplacement d'effet « au passage » ; pas de RTK Query, de Context global ou de
    bibliothèque neuve. Vérif : relecture du diff des `useEffect` (STD-20, 21).
20. Une seule liste de champs, de libellés, de canaux : l'unification des doublons est un lot à part, avec ses tests,
    car certains doublons se comportent différemment (relance de cadence, « en retard »).

**Gardes**
21. Plafonds (choix maison) : fichier neuf <= 800 lignes Python, <= 400 lignes JSX ; fonction neuve <= 60 (garde
    existante). Composant géant : ne grossit plus. Vérif : script sur le diff, ou `max-lines` ESLint limité à
    `features/crm` et `pages/crm` avec les fichiers actuels en exception.
22. Après chaque lot : chemins mis à jour dans les listes d'exceptions (`fk_scoping_allow.txt`, etc.), `PA1.json`,
    CODEMAP ; élargir l'empreinte CODEMAP aux `models_*.py`. Vérif : CI verte sans baseline qui grossit.

## 4. Contre-arguments et limites

- **Sur le découpage lui-même** : un membre du forum Django dit que plus de fichiers nuit souvent à la clarté et
  n'envisage la découpe que vers 2 000 lignes (extrait seulement, anecdote). Notre raison n'est pas l'esthétique :
  le mur de 2 000 bloque `views.py`.
- **Sur le golden** : il fige aussi les bugs et peut être re-capturé sans lecture (STD-24). Parade : règle 1.
- **Sur le remplacement des tests qui lisent le source** : certains gardent une règle transverse (« aucun ailleurs »)
  qu'un test de comportement n'exprime pas ; ceux-là deviennent des gardes de script ou de lint, pas des tests d'écran.
  Les tests de gros composants avec `getByRole` peuvent être lents (STD-25).
- **Sur les tailles** : réduire la taille n'est pas un objectif prouvé ; aucune étude lue ne relie un seuil aux défauts.
- **Sur les services** : STD-14 reste valable ; ne pas créer de services qui ne font que relayer l'ORM.
- **Non lu / non vérifié** : Two Scoops (aucun extrait officiel trouvé ; une copie PDF d'origine douteuse, non ouverte) ;
  le livre de Feathers (billet seulement) ; aucun retour d'expérience sérieux trouvé sur la découpe d'un gros
  `models.py` ou ViewSet sans régression (recherches faites : « splitting a large Django models.py… » et « refactoring a
  fat DRF ViewSet… » : forums et tutoriels seulement). `www.b-list.org` et `www.kentcdodds.com` : nom non résolu (les
  adresses sans `www` ont répondu). Une ancienne adresse d'import-linter : 404.
- **Non vérifié sur le code** : la validité des règles 5 à 22 n'a pas été essayée ; aucun test lancé.
- Compte : 13 recherches / 25 ; 50 pages lues.
