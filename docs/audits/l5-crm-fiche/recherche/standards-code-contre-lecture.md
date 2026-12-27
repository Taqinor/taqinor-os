# Contre-lecture des standards de code (L5 CRM partie 1)

Lecteur neuf, 27/12/2026. Cible : `standards-code.md` (22 standards retenus). Base lue : ce worktree, fusion de base
`11dee73e6c`. Aucun test Django ni frontend lancé ; aucun fichier produit modifié.

**Méthode.** Les pages ont été rouvertes par script (texte complet téléchargé, balises retirées, phrase cherchée mot à
mot), pas par un résumé. Les gardes du dépôt ont été lues, et `check_forme_code.py` a été **exécuté** sur un petit dépôt
jetable qui imite la découpe proposée. Niveaux : **[exécuté]**, **[lu]**, **[non vérifié]**. 0 recherche web utilisée.

## 0. L'essentiel

1. **Sources : solides.** Toutes les citations entre guillemets que j'ai recherchées sont dans leur page, une seule
   réserve (STD-24, §1). Aucune source ne dit le contraire de ce qui lui est attribué.
2. **Ce qui ne tient pas, ce sont les vérifications.** 14 standards sur 22 sont à reformuler : ils s'appuient sur une
   garde qui ne voit pas ce qu'on lui prête, ou se heurtent à une garde existante.
3. **Le standard 11, appliqué à la lettre, rend la CI rouge [exécuté].** Ré-exporter depuis `models.py` un petit
   `default` (`_default_booking_token`, 3 lignes) ou une constante déplacés échoue en `FACADE`.
4. **Le standard 22 aussi [exécuté].** Changer le chemin d'une clé dans `fk_scoping_allow.txt` échoue en
   `BASELINE_GROSSIT` : la garde y voit une entrée neuve.
5. **Le standard 21 contredit le standard 2.** `Lead` fait 1 817 lignes, `LeadViewSet` 1 349, `LeadSerializer` 1 131
   [exécuté, AST] : déplacés tels quels, ils ne tiennent dans aucun fichier neuf de 800 lignes.
6. **Le golden a des trous que le document ne dit pas** (§3, M1) : attributs de classe de `LeadViewSet`, ordre des URL,
   fichiers autres que les cinq d'origine.
7. **CRXB n'est plus verrouillé.** `docs/audits/decisions.yml::D-CRXB` : réponse « b, lancer CRXB », 07/11/2026, tâches
   CRXB1 à 6 et 8. Les lignes de `docs/PLAN2.md` disent encore `[GATED]`, et `comprendre/deja-fait.md` l'a repris.
   CRXB7 (liste + tests) n'est pas dans cette liste. À réconcilier avant d'écrire des tâches en double.

## 1. Sources relues directement

| STD | Verdict |
|---|---|
| 1, 2, 3, 4, 5, 6, 7, 8 (Django 5.2) | Confirmés à la lecture. Compléments utiles : la page Migrations ajoute que les **classes de base concrètes** et les **champs personnalisés** doivent rester importables ; la page Signals dit que les récepteurs sont appelés « in the order they were registered ». |
| 9, 10, 11, 12 (DRF) | Confirmés. « Aucune règle officielle un fichier par ViewSet » est un constat d'absence : non démontrable. |
| 13 (HackSoft), 14 (Bennett), 15 (Octopus/Kraken, 3 pages) | Confirmés. HackSoft dit de son nommage que c'est une préférence maison (« what we prefer »), pas une norme. |
| 16 (import-linter) | Confirmé (couches, imports indirects compris). |
| 17, 18, 19, 20 (React) | Confirmés. |
| 21 (Redux) | Confirmé, y compris « keep using that tool ». |
| 22, 23 (Kent C. Dodds, Testing Library, Fowler) | Confirmés. `common-testing-mistakes` : non rouverte. |
| 24 (Feathers, Vitest) | Feathers et Vitest confirmés. **Réserve** : les risques attribués à understandlegacycode (« sorties bruitées », « sans relecture ») ne ressortent pas avec les mots cherchés (noise, noisy, random, review). |
| 25 (Sentry, Slack) | Confirmés : 1 an 4 mois ; 80 % « based on selected files ». |
| 26, 27, 28 (Fowler, Google) | Confirmés. |
| 29, 30 (git, ESLint, oasdiff) | Confirmés pour git et ESLint. oasdiff : page ouverte, détail `diff` / `breaking` non relu. |

## 2. Les 22 standards

Source = verdict à la lecture. « maison » = aucune source, choix assumé.

| # | Source | Applicable ici ? | Vérifiable ? | Verdict |
|---|---|---|---|---|
| 1 | STD-26, 28 confirmés | Oui ; même règle dans PLAN_AUDIT_LEAD « NE PAS FAIRE ». Mais des tests changent aussi par leurs `patch('apps.crm…')` | Script (golden) + relecture | REFORMULER |
| 2 | STD-29 confirmé | Oui, mais l'empreinte AST identique n'est pas une preuve de comportement identique (M1, M2) | Script partiel | REFORMULER |
| 3 | maison (STD-27 proche) | Heurte `CLAUDE.md` : une seule fusion à la fin d'un run | Script (revert à blanc) | REFORMULER |
| 4 | STD-24 confirmé | Oui, aucune garde contraire | Relecture | GARDER |
| 5 | STD-24 confirmé | Oui ; fixture actuelle = un seul rôle (`responsable`) | Script | REFORMULER |
| 6 | STD-8 confirmé | Oui ; `docs/query-budgets.yml` n'a que `leads/` et `kpi-premier-contact` pour les leads | Script (`check_query_budgets.py`) | REFORMULER |
| 7 | STD-22, 23 confirmés | Oui ; `check_test_placement.py` refuse un fichier de test neuf sans « Nouveau fichier car : » | Script | REFORMULER |
| 8 | STD-22 confirmé | Oui ; le cliquet **existe déjà** (`check_tests_source_regex.py::CRM_ALLOWLIST`, 50 fichiers) | Script existant | REFORMULER |
| 9 | aucune citée, maison | Oui | Script (grep) + e2e | GARDER |
| 10 | STD-2 confirmé | Oui ; seul `test_modeles` voit l'ordre, `makemigrations --check` non | Script | GARDER |
| 11 | STD-3 confirmé | **Non tel quel** : `forme_code/facade.py` + `deplacement.py::MIN_LIGNES = 5` | Script | REFORMULER |
| 12 | aucune citée ; page Independence confirmée | Oui ; le contrat ne nomme que `apps.crm.models` | Script (`lint-imports`) | REFORMULER |
| 13 | STD-9 confirmé | Oui ; la porte OpenAPI ne compare qu'un **inventaire** | Script partiel | REFORMULER |
| 14 | STD-10, 13 confirmés | Oui, avec une exception : `services.py` et `selectors.py` sont des façades pures (`docs/ownership.yml`) | Relecture | REFORMULER |
| 15 | STD-6, 7 confirmés | Oui (`test_recepteurs` compare la liste ordonnée ; `tests_alea_patch_atomique.py`) | Script + relecture | GARDER |
| 16 | STD-13 confirmé (préférence d'agence) | Oui | Relecture seule | GARDER |
| 17 | STD-17, 18 confirmés | Oui, avec deux contraintes d'outil (ESLint `only-export-components`, `node --test`) | Lint + relecture | REFORMULER |
| 18 | STD-19 confirmé | Oui | Test d'écran | GARDER |
| 19 | STD-20, 21 confirmés | Oui | Relecture | GARDER |
| 20 | maison | Oui ; change le comportement, donc bien hors rangement | Relecture + tests du lot | GARDER |
| 21 | STD-30 confirmé (défauts d'outil) | **Contredit les standards 1 et 2** et double le mur existant | Script, mais au prix d'une liste neuve | REFORMULER |
| 22 | aucune citée, maison | **Contredit `baseline_grossit.py`** sans déclaration | Script | REFORMULER |

Bilan : 8 à garder (4, 9, 10, 15, 16, 18, 19, 20), 14 à reformuler, 0 à retirer en entier. Dans le 21, les nombres 800 et
400 sont retirés **comme plafond bloquant**.

### Textes proposés

- **1.** Un lot de rangement ne fait que déplacer. Aucun correctif, renommage public ni fonction neuve. Dans les tests,
  seuls changent : les chemins d'import, les cibles de `patch(...)`, les noms de logger attendus par `assertLogs`, les
  chemins de fichiers lus. Jamais une assertion. Golden non re-capturé.
- **2.** Deux temps, deux commits au moins : déplacement pur, puis extraction. Le premier est prouvé par
  `test_empreintes_ast` **et** par la liste M1 ci-dessous ; un symbole hors des cinq fichiers couverts (`views`,
  `selectors`, `serializers`, `models`, `receivers`) demande la preuve « déplacé » de `check_forme_code.py` (elle ignore
  un corps de moins de 5 lignes) et une relecture `--color-moved`.
- **3.** Un déplacement = un commit annulable seul (`git revert <sha>`, essayé à blanc). Un lot regroupe plusieurs de ces
  commits et arrive en une fusion, selon la règle de `CLAUDE.md`. Aucune migration dans un lot de rangement. Annuler une
  fusion entière demande `git revert -m 1`.
- **5.** Compléter le golden HTTP **dans une PR qui précède** le premier déplacement, dans
  `tests_scission_golden.py` (pas de fichier neuf) : POST et PATCH de lead (perdu, étape, opposé, 400, 409), trois
  rôles, PII masquée, et des lectures avec `?search`, `?ordering`, `?archived`, `?page_size` (elles figent les attributs
  de classe, M1).
- **6.** Les budgets existants ne montent pas : liste 15 (`tests_yopsb13_lead_query_budget.py`), détail 16
  (`test_lead_detail_chatter.py`). Ajouter avant le lot un budget pour le PATCH : je n'en ai trouvé aucun (recherche par
  motif, non exhaustive).
- **7.** Texte actuel, plus : un fichier de test neuf porte un nom sans identifiant de tâche, et la tâche dit « Nouveau
  fichier car : » avec son chemin ; sinon compléter un fichier existant.
- **8.** Texte actuel, mais la mesure est le cliquet existant : `CRM_ALLOWLIST` décroît, aucune entrée neuve. Ne pas
  compter `readFileSync` : 57 fichiers de `pages/crm` + `features/crm` l'emploient, contre 50 au cliquet, car lire un
  contrat JSON est légitime. **Déplacer un fichier de test listé change sa clé** : l'éviter dans un lot de rangement.
- **11.** Modules frères `models_<x>.py`, ré-export tout en bas de `models.py` (patron SPL91-93). Les `_default_*`
  courts, les constantes et tout symbole de moins de 5 lignes logiques **restent dans `models.py`** ; la classe déplacée
  les reçoit sans import circulaire (M7) ou reste avec eux. À défaut, exception nommée sur la tâche cochée :
  `Exception C20 : FACADE <chemin> car : …`. Vérif : `test_facades`, base neuve migrée, `check_forme_code.py`.
- **12.** FK en chaîne `'crm.Lead'` dans les modules frères ; `lint-imports` vert sans `ignore_imports` ajouté. Ajouter
  pour les `models_*` du CRM un contrat du type `installations-split-models-decoupled` (demandé par CRXB2) : aujourd'hui
  ils ne sont jugés que par ricochet, via le ré-export. Limite : le contrat ne voit pas `views.py` → `ventes.models`
  (CRXB6).
- **13.** Texte actuel, plus : `docs/openapi-schema.yml` ne contient que l'inventaire des opérations et les noms de
  composants (son en-tête le dit), donc ni types, ni descriptions. Pour chaque lot serveur, générer le schéma complet
  avant et après (`manage.py spectacular`) et comparer : écart attendu nul.
- **14.** Texte actuel, plus : une fonction neuve va dans son module propriétaire (`fiche_ecritures.py`,
  `leads_*.py`…), jamais dans `services.py` ni `selectors.py`. Dans la même app, on importe le module propriétaire.
- **17.** Texte actuel, plus : un fichier `.jsx` n'exporte que des composants (`react-refresh/only-export-components`,
  actif sur `features/crm` et `pages/crm`) ; fonctions pures et constantes vont dans un `.js` ; un `.js` testé par
  `node --test` garde ses imports avec extension.
- **21, 22.** Voir §4 et ci-dessous.
- **22.** Avec le code partent, dans le même commit : clés `chemin::symbole` (`fk_scoping_allow.txt`,
  `palier_seul_dette.txt`, `liste_page1_non_paginees.txt`), clés écrites **dans** les gardes
  (`check_actions_atomiques.py`, `check_stages.py`, `check_version_en_vigueur.py`), `PA1.json`, CODEMAP. Le **nombre**
  d'entrées ne monte pas. Pour les fichiers que juge `baseline_grossit.py`, la tâche cochée porte
  `Exception C20 : BASELINE_GROSSIT <fichier> car : clé déplacée`. Mieux : convertir le validateur et retirer l'entrée,
  dans un lot à part. L'élargissement de l'empreinte CODEMAP aux `models_*.py` est un changement de garde : lot séparé.

## 3. Ce qui manquait

### M1. Les trous du golden [lu]
`tests_scission_golden.py` ne protège pas :
- les **attributs de classe de `LeadViewSet`** : `_symboles` ne garde que les méthodes. Hors empreinte :
  `queryset`, `serializer_class`, `read_permission`, `filter_backends`, `search_fields`, `ordering_fields`, `ordering`,
  `parser_classes`, et la liste ordonnée des mixins ;
- le corps de `LeadViewSet.get_permissions` (exclu exprès ; la matrice le couvre pour un seul utilisateur) ;
- l'**ordre des URL** : `_routes` trie avant de comparer. Or Django « runs through each URL pattern, in order, and stops at
  the first one that matches » ([URL dispatcher](https://docs.djangoproject.com/en/5.2/topics/http/urls/)), et
  `crm/urls.py` place exprès des `leads/<id>/…` avant le routeur ;
- les fichiers hors des cinq d'origine (`leads_views.py`, `fiche_*.py`, `clients_views.py`…) ;
- les commentaires (`source-choix:`, `noqa`), que lisent d'autres gardes.

**Règle.** Avant le premier déplacement, figer ces attributs, l'ordre des mixins et la liste d'URL **non triée**.

### M2. Même corps, autre module : les noms globaux
Une fonction déplacée lit les globales de son nouveau module. Corps identique, `logger`, constante ou fonction homonyme
différente : l'AST ne le voit pas. **Règle** : pour chaque symbole déplacé, comparer l'origine de chaque nom global
(flake8 n'attrape que l'absent). `logger = getLogger(__name__)` change de nom : les tests `assertLogs('apps.crm.…')`
(`receivers`, `webhooks`, `visites_rdv`, `public_chat_views`) sont à suivre ; `crm.audit` est un nom fixe, à garder.

### M3. `patch()` vise l'endroit où le nom est lu
« you patch where an object is looked up, which is not necessarily the same place as where it is defined »
([unittest.mock](https://docs.python.org/3/library/unittest.mock.html)). Environ 49 patchs visent `apps.crm.selectors.…`
et 10 `apps.crm.services.…` (comptage par motif). Après un déplacement, un patch posé sur la façade peut ne plus rien
remplacer. **Règle** : chaque patch d'un symbole déplacé vise le module qui le lit ; un test qui passait par le patch doit
échouer si on retire le patch.

### M4. Tâches planifiées (Celery)
« Every task class has a unique name, and this name is referenced in messages » et « The worker rejects unknown tasks »
([Tasks](https://docs.celeryq.dev/en/stable/userguide/tasks.html), [FAQ](https://docs.celeryq.dev/en/stable/faq.html)).
État : toutes les tâches de `crm/tasks.py` ont un `name='crm.…'` explicite, donc déplacer le corps ne casse pas un message
en file. **Le vrai piège est le nom du fichier** : `erp_agentique/celery.py` ne découvre que `tasks`, `scheduled`,
`beat_tasks`, `sweeps`, `digests`, `scheduled_reports`, `tasks_i18n`. C'est l'incident du 14/09/2026 (42 tâches jamais
enregistrées). `test_celery_task_routes.py` ne couvre que les tâches du beat : `crm.assembler_photos_toit`,
`crm.chercher_emprise_toit` et `crm.sync_odoo_leads` n'y sont pas.
**Règle.** Le décorateur reste dans `crm/tasks.py`, `name=` et signature inchangés ; seul le corps appelé se déplace.
Un renommage passe par deux déploiements (ancien et nouveau nom ensemble). Piège de lecture :
`crm.appointment_reminders` vit dans `apps/ventes/scheduled.py`.

### M5. Récepteurs
**Règle.** `@receiver` reste dans `receivers.py` ou `tiers_bridge.py`, dans le même ordre, mêmes `dispatch_uid`, mêmes
`sender` ; seul le corps peut partir. L'ordre compte (Django les appelle dans l'ordre d'enregistrement) et le golden le
fige. Suivre aussi les chemins de récepteurs écrits en texte dans
`ventes/tests/test_adev54_abonnes_point_de_sauvegarde.py`.

### M6. Chemins écrits en texte
À relire par grep à chaque déplacement, les noms devant rester résolus :
- `settings/base.py::ENUM_NAME_OVERRIDES` (`apps.crm.models.Lead.Canal`, `.Priorite`, `.Source`, `.Raccordement`…,
  `MessageTemplate.Langue`) : un module de choix extrait doit laisser `Lead.Canal` en place. drf-spectacular résout ces
  chaînes par import et **avale l'échec** (`except ImportError: pass`,
  [plumbing.py 0.28.0](https://github.com/tfranzel/drf-spectacular/blob/0.28.0/drf_spectacular/plumbing.py)) ;
- `champs_lead.py` : `target_class = 'apps.crm.serializers.LeadDecimalField'` ;
- `core/tests/test_acal_same_company_fk_borne.py` (`import_string` de `LeadSerializer`) ;
- migrations : 14 callables `apps.crm.models.*`, déjà surveillés par `test_facades` ;
- `check_modes_marche.py::CRM_MODELS` (lit `models.py` par chemin).

### M7. Imports circulaires
« Circular imports are fine where both modules use the "import <module>" form » ; ils échouent avec `from module import
name` au premier niveau ([FAQ Python](https://docs.python.org/3/faq/programming.html)). Le dépôt a 59 lignes d'import
local dans `views.py`, 43 dans `serializers.py`. **Règle** : un import paresseux reste paresseux dans un déplacement ;
un module neuf n'importe jamais au premier niveau le fichier qu'il quitte ; preuve = importer chaque module neuf seul
après `django.setup()`.

### M8. Accès inverses
Sans `related_name`, l'accès inverse dépend du nom de la classe
([Models](https://docs.djangoproject.com/en/5.2/topics/db/models/)). Dans `models.py`, 39 lignes de relation pour 39
`related_name` (comptage de lignes, pas appariement). **Règle** : ne renommer ni classe ni `related_name`. Le golden
compare les relations inverses comme un ensemble : leur ordre n'est pas figé ; effet éventuel **[non vérifié]**.

### M9. Caches et pickles
« functions and classes are pickled by fully qualified name » ([pickle](https://docs.python.org/3/library/pickle.html)),
et django-redis sérialise en pickle par défaut ([README](https://github.com/jazzband/django-redis)). Dans `apps/crm`, le
cache ne reçoit que des nombres, booléens et identifiants [lu] : risque nul aujourd'hui. Celery est en JSON par défaut et
aucun réglage ne le change [lu]. **Règle** : ne jamais mettre en cache une instance ou une classe du CRM.

### M10. Schéma et documentation
Les descriptions d'API viennent des docstrings ([drf-spectacular](https://drf-spectacular.readthedocs.io/en/latest/readme.html)).
**Règle** : docstrings de classes de vue, de méthodes et de sérialiseurs déplacées sans retouche. Découper
`LeadSerializer` en mixins change son empreinte et peut changer l'ordre des champs : c'est du second temps. CRXB3 (liste
explicite des champs) n'est pas un rangement.

### M11. Écran
`lazy()` se déclare au premier niveau du module, sinon l'état est perdu à chaque rendu
([React](https://react.dev/reference/react/lazy)). **Règle** : garder le chemin et l'export par défaut de `LeadsPage` et
`LeadDetailPage` (`module.config.jsx`, `router/prefetchMap.js`) ; déplacer les commentaires `source-choix:` avec leurs
listes ; un composant déplacé garde sa clé dans `liste_page1_non_paginees.txt`, sinon exception déclarée.

### M12. Collision
PR #1752 (ouverte, brouillon, mise à jour le 27/12 à 01:12 UTC) touche, d'après `comprendre/deja-fait.md`, `models.py`,
`views.py`, le golden et la fiche. **Règle** : pas de déplacement dans ces fichiers avant qu'elle soit fusionnée ou
fermée. Un déplacement rend le conflit illisible.

## 4. Seuils de taille

Murs en vigueur [lu] : `fichier_mur.py` (2 000 lignes, Python **et** JS/JSX : ne grossit plus), `fonction_neuve.py`
(60 lignes logiques, Python seul), `fonction_mur.py` (100, Python seul).

800 et 400 ne se contredisent pas arithmétiquement avec 2 000. Mais comme plafonds bloquants ils posent trois problèmes :
1. ils interdisent un déplacement pur de `LeadSerializer`, `LeadViewSet` ou `Lead` ;
2. il faudrait une liste d'exceptions neuve (24 fichiers `.jsx` du CRM dépassent 400 lignes, 33 fichiers `.py` hors tests
   dépassent 800), donc une baseline de plus, et `garde_neuve.py` refuse un `check_*.py` sans tâche qui le cite ;
3. aucune source ne les justifie : ESLint donne 300 par défaut et « 100 to 500 » comme usage.

**Texte proposé (remplace le 21).**
> **Un seul mur bloque : celui de `check_forme_code.py`** (2 000 lignes par fichier, 60 par fonction Python neuve, une
> fonction de plus de 100 lignes ne grossit pas). 800 lignes en Python et 400 en JSX sont une **cible de conception** pour
> un fichier créé par une extraction (second temps), jugée en relecture, sans garde, sans liste d'exceptions. Un fichier
> créé par déplacement pur y échappe : il prend la taille de ce qu'il reçoit. Au-delà de la cible, la tâche dit en une
> phrase pourquoi le fichier a une seule responsabilité. En JSX, aucune garde ne juge la taille d'une fonction : le
> composant touché ne grossit pas, constaté sur le diff.

## 5. Essai exécuté

Dépôt jetable (`scratchpad/facade_repo`), garde du dépôt lancée par `--racine` :

| Cas | Résultat |
|---|---|
| Constante, deux `_default_*` courts et un validateur de 6 lignes déplacés puis ré-exportés | ÉCHEC, 3 `FACADE` (la constante et les deux `_default_*`) ; le validateur passe |
| Même chose, constante et `_default_*` laissés dans `models.py` | OK |
| Clé de `fk_scoping_allow.txt` réécrite avec le nouveau chemin | ÉCHEC, 1 `BASELINE_GROSSIT` |
| Même clé, avec l'`Exception C20` proposée sur une tâche cochée | OK, 1 constat exempté |

## 6. Non vérifié

- Aucun test Django, aucun `lint-imports`, aucun `spectacular` lancé : les règles 5, 6, 10 à 13, 15 restent à éprouver.
- Rendu, ordre des effets et tests d'écran : lecture seule.
- Fichiers de la PR #1752 : repris de `deja-fait.md`, seul son état a été relu.
- Pages non rouvertes : `common-testing-mistakes` ; détail d'oasdiff ; forum Django cité au §4 du document d'origine.
