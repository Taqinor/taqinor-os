# Standards de code : restructurer le CRM (fiche et liste des leads) sans changer son comportement

Version retenue, 27/12/2026. Pour les sessions de construction et pour la campagne « suivi » (CRM partie 2).

**Sans changer le comportement** veut dire : mêmes routes (et même ordre), mêmes droits, mêmes réponses et même schéma
d'API, mêmes écritures en base et même ordre des effets, mêmes tâches planifiées, mêmes gestes à l'écran et même charge
envoyée à l'API. Un bug connu reste tel quel pendant le rangement.

**Sources.** `STD-n` = constat de `recherche/standards-code.md` ; `M-n` = manque n de
`recherche/standards-code-contre-lecture.md` ; « choix maison » = aucune source externe ; « décision » = arbitrage de
l'orchestrateur. « Relecture » = aucune garde automatique : c'est au relecteur de le constater sur le diff.

## Avant de déplacer

- **S-01** Les goldens existants (`apps/crm/tests_scission_golden.py`) sont verts avant le premier déplacement.
  Vérif : `python manage.py test apps.crm.tests_scission_golden`. (STD-24 ; décision)
- **S-02** Compléter ce golden (pas de fichier neuf) dans une PR qui précède le premier déplacement : POST et PATCH de lead
  (perdu, étape, opposé, 400, 409), trois rôles, PII masquée, lectures avec `?search`, `?ordering`, `?archived`,
  `?page_size`. Vérif : `ScissionGoldenHttpTests`, fichiers d'écriture présents sous `golden/`. (STD-24 ; M-1)
- **S-03** Figer les attributs de classe de `LeadViewSet` (`queryset`, `serializer_class`, `read_permission`,
  `filter_backends`, `search_fields`, `ordering_fields`, `ordering`, `parser_classes`), l'ordre des mixins et la liste
  d'URL NON triée. Vérif : assertions à ajouter au golden (aucune ne les couvre aujourd'hui). (M-1 ; décision)
- **S-04** Connaître les autres angles morts du golden : fichiers hors `views`, `selectors`, `serializers`, `models`,
  `receivers` ; corps de `get_permissions` ; commentaires `source-choix:` et `noqa`, lus par d'autres gardes.
  Vérif : relecture de ces points à chaque déplacement. (M-1)
- **S-05** Générer le schéma OpenAPI COMPLET avant le lot (`manage.py spectacular`) et le garder pour la comparaison.
  La porte CI (`docs/openapi-schema.yml`) ne contient que l'inventaire : ni types, ni descriptions.
  Vérif : comparaison avant / après, écart attendu nul. (STD-9 ; décision)
- **S-06** Les budgets de requêtes ne montent pas : liste 15 (`tests_yopsb13_lead_query_budget.py`), détail 16
  (`test_lead_detail_chatter.py`). Ajouter avant le lot un budget pour le PATCH (aucun trouvé, recherche non exhaustive).
  Vérif : ces tests et `scripts/check_query_budgets.py`. (STD-8)
- **S-07** Les bugs déjà trouvés (C1-C4 fiche, C1-C9 liste, constats api §0) se corrigent AVANT ou APRÈS, jamais dedans ;
  le figement les décrit tels quels et le note. Vérif : relecture. (STD-24)
- **S-08** Aucun déplacement dans `models.py`, `views.py`, le golden ou la fiche tant que la PR #1752 n'est ni fusionnée ni
  fermée (ouverte en brouillon le 27/12). Vérif : `gh pr view 1752`. (M-12)

## Serveur : où vit quoi

- **S-09** Invariant d'une ligne = modèle (`Lead.save` reste) ; orchestration et écriture = service ; lecture = selector ;
  forme d'entrée = sérialiseur ; droits = `get_permissions`. Aucune règle neuve dans une vue.
  Vérif : relecture. (STD-5 ; STD-10 ; STD-13)
- **S-10** Une fonction neuve va dans son module propriétaire (`fiche_ecritures.py`, `leads_*.py`…), jamais dans
  `services.py` ni `selectors.py` (façades pures, `docs/ownership.yml`). Dans la même app, importer le module propriétaire.
  Vérif : relecture. (STD-10 ; STD-13)
- **S-11** Entre apps : lectures par `selectors.py`, écritures par `services.py`, jamais un import des `models` ou `views`
  d'une autre app. `webhooks.py` et `cadence_*` ne sont pas réorganisés par cette campagne.
  Vérif : `lint-imports` et relecture. (choix maison ; décision)
- **S-12** Modèles : modules frères `models_<x>.py`, ré-exportés tout en bas de `models.py` (patron SPL91-93), pas de paquet
  `models/`. `app_label`, `db_table` et ordre des champs inchangés ; aucun champ existant de `Lead` déplacé vers un mixin.
  Vérif : `test_modeles`, `test_facades`, `makemigrations --check`. (STD-1 ; STD-2 ; décision)
- **S-13** Constantes, petits `_default_*` et tout symbole de moins de 5 lignes logiques restent dans `models.py` : la garde
  FACADE refuse leur ré-export. La classe déplacée les reçoit sans import circulaire, ou reste avec eux ; à défaut,
  `Exception C20 : FACADE <chemin> car : …` sur la tâche cochée. Vérif : `check_forme_code.py`. (STD-3 ; M-7 ; décision)
- **S-14** Vues : découpe par sujet en `*_views.py` (référentiels, chatter, archivage, liste) ; `LeadViewSet` reste UNE
  classe composée de mixins.
  Vérif : golden des routes et des permissions. (STD-10 ; choix maison)
- **S-15** Nom d'une fonction extraite : `<entité>_<action>` ou la convention française déjà en place, une seule par module.
  Aucune couche neuve (ni repository, ni DTO), ni service qui ne fait que relayer l'ORM.
  Vérif : relecture. (STD-13 ; STD-14)

## Serveur : comment on déplace

- **S-16** Deux temps, deux commits au moins : déplacement pur, puis extraction. Vérif du premier : `test_empreintes_ast`
  et S-17 ; hors des cinq fichiers de S-04, preuve « déplacé » de `check_forme_code.py` (elle ignore un corps de moins
  de 5 lignes) et relecture `--color-moved`. (STD-29 ; M-1)
- **S-17** Une fonction déplacée lit les globales de son nouveau module : comparer l'origine de chaque nom global (flake8
  ne voit que l'absent). `getLogger(__name__)` change de nom : suivre les `assertLogs('apps.crm.…')` ; `crm.audit` reste.
  Vérif : relecture symbole par symbole, tests `assertLogs`. (M-2)
- **S-18** Un import paresseux reste paresseux ; un module neuf n'importe jamais au premier niveau le fichier qu'il quitte.
  Vérif : importer chaque module neuf seul après `django.setup()`. (M-7)
- **S-19** Tout validateur ou `default` cité par une migration reste importable au même chemin (de même les classes de base
  concrètes et les champs personnalisés). Vérif : `test_facades`, base neuve migrée. (STD-3)
- **S-20** FK en chaîne (`'crm.Lead'`) dans les modules frères ; `lint-imports` vert sans `ignore_imports` ajouté. Ajouter
  pour les `models_*` du CRM un contrat du type `installations-split-models-decoupled` (il ne voit pas `views.py` vers
  `ventes.models`). Vérif : `lint-imports`. (STD-16 ; choix maison)
- **S-21** Inchangés : noms de vues et d'actions, `url_path`, noms de classes de sérialiseurs, noms de classes de modèles et
  `related_name` (les accès inverses en dépendent). Vérif : golden routes, permissions, sérialiseurs, modèles ; schéma
  complet. L'ordre des relations inverses n'est pas figé. (STD-9 ; M-8)
- **S-22** Frontières `atomic`, ordre des effets dans `perform_update` et `dispatch_uid` inchangés.
  Vérif : `test_recepteurs`, `tests_alea_patch_atomique.py`, relecture. (STD-6 ; STD-7)
- **S-23** `@receiver` reste dans `receivers.py` ou `tiers_bridge.py`, même ordre, mêmes `dispatch_uid` et `sender` ; seul
  le corps peut partir. Suivre les chemins écrits dans `ventes/tests/test_adev54_abonnes_point_de_sauvegarde.py`.
  Vérif : `test_recepteurs`. (STD-7 ; M-5)
- **S-24** Celery : le décorateur reste dans `crm/tasks.py`, `name=` `crm.*` et signature inchangés, seul le corps appelé se
  déplace. Une tâche ne quitte `tasks.py` que vers un module prouvé découvert (incident du 14/09/2026). (M-4 ; décision)
  Vérif : liste de `erp_agentique/celery.py` ; `test_celery_task_routes.py` ne couvre que les tâches du beat.
- **S-25** Chercher par grep les chemins écrits en texte : `ENUM_NAME_OVERRIDES` (laisser `Lead.Canal` en place ; un échec
  est avalé en silence), `champs_lead.py` (`target_class`), `test_acal_same_company_fk_borne.py`,
  `check_modes_marche.py::CRM_MODELS`, migrations. Vérif : chaque nom reste résolu ; schéma complet. (M-6)
- **S-26** Docstrings des vues, méthodes et sérialiseurs déplacées sans retouche (elles font les descriptions d'API).
  Découper `LeadSerializer` en mixins relève du second temps (empreinte et ordre des champs).
  Vérif : schéma complet, `test_serialiseurs`. (M-10)
- **S-27** Ne jamais mettre en cache une instance ou une classe du CRM (pickle retient le chemin complet).
  Vérif : relecture. (M-9)
- **S-28** Les clés `chemin::symbole` (`palier_seul_dette.txt`, `liste_page1_non_paginees.txt`, `check_actions_atomiques.py`,
  `check_stages.py`, `check_version_en_vigueur.py`), `PA1.json` et la CODEMAP suivent dans le même commit, sans entrée
  de plus. Vérif : CI ; si besoin `Exception C20 : BASELINE_GROSSIT <fichier> car : clé déplacée`. (choix maison)
- **S-29** Exception à S-28 : une clé de `fk_scoping_allow.txt` ne change JAMAIS de chemin dans un lot de rangement. Le
  symbole reste donc où il est, ou un lot à part convertit d'abord le validateur et retire l'entrée.
  Vérif : diff du fichier, `scripts/check_fk_scoping.py`. (choix maison ; décision)
- **S-30** `tests_services_split_golden.py` : chaque session ne met à jour que les lignes des noms qu'elle déplace (la table
  est dans `golden/services_split_ast.json`), sans re-capture. Vérif : diff du JSON limité à ces noms ; test vert.
  (choix maison ; décision)

## Écran : où vit quoi

- **S-31** Découper par responsabilité : composant de présentation, hook `use<Usage>` (partage la logique, pas l'état),
  fonctions pures dans un `.js` testé ; pas de hook de « cycle de vie » type `useMount`.
  Vérif : relecture. (STD-17 ; STD-18)
- **S-32** Un `.jsx` n'exporte que des composants ; fonctions pures et constantes vont dans un `.js` ; un `.js` testé par
  `node --test` garde ses imports avec extension.
  Vérif : ESLint `react-refresh/only-export-components`, `node --test`. (STD-18 ; choix maison)
- **S-33** Garder le chemin et l'export par défaut de `LeadsPage` et `LeadDetailPage` (`module.config.jsx`,
  `router/prefetchMap.js`). Vérif : build et e2e. (M-11)
- **S-34** Les accroches listées dans `comprendre/ecran-*.md` (ids, classes, `data-testid`, événements, clés de stockage)
  sont un contrat. Vérif : grep avant / après identique ; e2e verts. (choix maison)

## Écran : comment on découpe

- **S-35** Aucun composant défini dans un composant ; un état extrait reste dans un composant monté aussi longtemps
  qu'avant ; `key` inchangées ; `lazy()` au premier niveau du module seulement.
  Vérif : test « replier / changer d'onglet garde la saisie ». (STD-19 ; M-11)
- **S-36** Ni ajout, ni retrait, ni déplacement d'effet « au passage » ; pas de RTK Query, de Context global ni de
  bibliothèque neuve. Vérif : relecture du diff des `useEffect`. (STD-20 ; STD-21)
- **S-37** Les commentaires `source-choix:` partent avec leurs listes ; un composant déplacé garde sa clé dans
  `liste_page1_non_paginees.txt`, sinon exception déclarée. Vérif : `check_liste_page1.py`, relecture. (M-11)
- **S-38** Unifier les listes en double (champs, libellés, canaux) est un lot À PART, avec ses tests : certains doublons
  se comportent différemment (relance de cadence, « en retard »). Vérif : relecture. (choix maison)

## Tests

- **S-39** Avant de découper un composant, des tests Testing Library de ce qu'on voit et de ce qui part à l'API (gestes,
  charge utile exacte, clavier, états vide / chargement / erreur), écrits comme l'utilisateur agit (`getByRole` d'abord).
  Vérif : verts sur l'ANCIEN code. (STD-22 ; STD-23)
- **S-40** Un fichier de test neuf porte un nom sans identifiant de tâche et la tâche écrit « Nouveau fichier car : » avec
  son chemin ; sinon compléter un fichier existant. Vérif : `scripts/check_test_placement.py`. (choix maison)
- **S-41** Un test qui lit le code source n'est supprimé que dans le commit de son remplaçant de comportement, lui-même vu
  rouge sous sabotage, dans un lot à part avant le déplacement. (STD-22 ; décision)
  Vérif : `CRM_ALLOWLIST` de `check_tests_source_regex.py` décroît, aucune entrée neuve (ne pas compter `readFileSync`).
- **S-42** Ne pas déplacer, dans un lot de rangement, un fichier de test listé dans `CRM_ALLOWLIST` (sa clé changerait).
  Vérif : `check_tests_source_regex.py`. (STD-22)
- **S-43** Dans les tests, un lot de rangement ne change que les chemins d'import, les cibles de `patch(...)`, les noms de
  logger de `assertLogs` et les chemins de fichiers lus. JAMAIS une assertion.
  Vérif : relecture du diff des tests. (STD-26)
- **S-44** Un `patch()` vise le module où le nom est LU : après un déplacement, un patch posé sur la façade peut ne plus
  rien remplacer. Vérif : un test qui passait grâce au patch échoue si on retire le patch. (M-3)
- **S-45** Instantanés : oui côté serveur (réponses JSON nettoyées) ; côté écran, pas d'instantané du DOM entier, seulement
  pour des sorties de fonctions pures (charge utile, filtres). Vérif : relecture. (STD-24)

## Ce qu'on ne fait jamais dans un lot de rangement

- **S-46** Jamais rangement et changement de comportement dans le même lot : aucun correctif, renommage public ni fonction
  nouvelle ; un lot = un sujet. Vérif : golden inchangé, relecture. (STD-26 ; STD-28 ; décision)
- **S-47** Jamais de golden re-capturé (`UPDATE_GOLDEN=1`). Vérif : aucun fichier sous `golden/` modifié, hors S-30.
  (STD-24 ; décision)
- **S-48** Jamais de migration ni de modèle changé d'app (risque de perte de données).
  Vérif : `test_aucune_migration_en_attente`, aucun fichier neuf sous `migrations/`. (STD-4)
- **S-49** Jamais de changement de contrat : pas de passage de `exclude` à `fields`, pas de paire
  entrée / sortie de sérialiseurs, pas de renommage de tâche Celery (il demande deux déploiements).
  Vérif : schéma complet, golden. (STD-12 ; M-4)

## Contrôle avant de pousser

- **S-50** Un déplacement = un commit annulable seul (`git revert <sha>`) ; le lot arrive en une fusion, selon
  `CLAUDE.md` ; annuler la fusion entière demande `git revert -m 1`.
  Vérif : revert à blanc propre. (choix maison ; STD-27 proche)
- **S-51** Relire le déplacement avec `git diff --color-moved=zebra --color-moved-ws=allow-indentation-change` (aide
  visuelle, pas une preuve) ; `blame` avec `-C -C`. Vérif : relecture. (STD-29)
- **S-52** Un SEUL mur de taille bloque, celui des gardes du dépôt : 2 000 lignes par fichier (Python et JS/JSX : ne grossit
  plus), 60 par fonction Python neuve, une fonction Python de plus de 100 ne grossit pas.
  Vérif : `scripts/check_forme_code.py`. (choix maison ; décision)
- **S-53** 800 lignes Python et 400 lignes JSX sont des CIBLES de relecture pour les fichiers extraits (second temps), sans
  garde ni liste d'exceptions ; au-delà, la tâche dit en une phrase pourquoi le fichier n'a qu'une responsabilité.
  Vérif : relecture. Un fichier né d'un déplacement pur y échappe. (STD-30 ; choix maison ; décision)
- **S-54** En JSX aucune garde ne juge la taille d'une fonction : le composant touché ne grossit pas.
  Vérif : relecture du diff. (choix maison)
- **S-55** Passe finale : les deux goldens (`tests_scission_golden`, `tests_services_split_golden`), `check_forme_code.py`,
  `lint-imports`, `makemigrations --check`, schéma complet ; élargir l'empreinte CODEMAP aux `models_*.py` = lot à part.
  Vérif : CI verte sans baseline qui grossit (hors exception déclarée). (choix maison)

## Non couvert

- **Celery** au-delà de S-24 : règles C-01 à C-11 de la campagne « suivi », acceptées le 27/12 et non éprouvées
  (`docs/audits/l5-crm-suivi/STANDARDS-SUIVI.md` §3, branche `claude/l5-crm-suivi-notes`). Le test de découverte C-01 est
  écrit par la campagne « suivi », couvre tous les noms `crm.*` et ne modifie pas `tasks.py`. `crm.assembler_photos_toit`,
  `crm.chercher_emprise_toit` et `crm.sync_odoo_leads` ne sont couvertes par aucun test de découverte relevé (M-4).
  Piège de lecture : `crm.appointment_reminders` vit dans `apps/ventes/scheduled.py`.
- **Règles non éprouvées** : la contre-lecture n'a lancé aucun test Django, aucun `lint-imports`, aucun `spectacular` ;
  les budgets, l'ordre des modèles, les contrats d'import, le schéma, les frontières `atomic` et les récepteurs
  restent à essayer. Rendu, ordre des effets et tests d'écran : lecture seule.
- **Non relu** : les fichiers de la PR #1752 (repris de `comprendre/deja-fait.md`, seul son état a été relu) ; la page
  `common-testing-mistakes` ; le détail d'oasdiff ; le forum Django cité dans le document d'origine.
- **Réserve de source** : les risques que STD-24 attribue à understandlegacycode (sorties bruitées, mises à jour sans
  relecture) n'ont pas été retrouvés dans la page.
- **Caches** : risque jugé nul aujourd'hui par lecture seule (M-9) ; effet d'un changement d'ordre des relations
  inverses non vérifié (M-8).
