# Critique adverse — serveur, lot 1 (S1 à S5)

Diff jugé : `git diff origin/main...HEAD -- backend/` (origin/main `6376250dd2`, HEAD `2230f7086f`). Lecture seule.
Django n'est pas installé ici : aucun test serveur n'a été exécuté, seulement `py_compile` (6 fichiers, OK) et la lecture.

## Verdict
Aucun défaut bloquant dans le code serveur lu. Un blocage de CI venu du front, corrigé dans `2230f7086f` (non poussé).
Un point de règle à trancher (S3).

## Constats

| # | fichier:ligne | ce qui casse | preuve lue | gravité |
|---|---|---|---|---|
| 1 | `frontend/src/features/reporting/module.config.jsx` (route `/approbations/:source/:id`) | le job `stage-names` est rouge sur le commit poussé `78085837af` : 5 gardes sur 202 (écran sans entrée + ses 2 tests, carte de l'assistant périmée + son test) | journal du job 164609658143, run CI 53157288826 | bloquant sur `78085837af` ; corrigé dans `2230f7086f` (mention `contextuelle:`, `carte_erp.md` régénérée), les deux gardes sont vertes en local ; reste à pousser et à faire juger par la CI |
| 2 | `backend/django_core/apps/automation/views.py:701` (`_DelegantOuAdmin`) | un responsable peut toujours créer une délégation au nom d'un tiers (201), mais reçoit désormais 403 s'il veut la corriger ou la révoquer : seul le délégant ou un administrateur le peut | `perform_create` l.737 ; `frontend/e2e/acceptation/aerr5.spec.js` l.608-615 attend ce 201 ; `frontend/src/pages/approbations/ApprobationsPage.jsx:198` montre « Révoquer » sur toute ligne, suppléant et responsable compris | à corriger : conforme à la règle écrite de S3, mais la règle oublie l'auteur. Choisir : laisser le responsable révoquer, ou masquer le bouton |

Déjà suivi, pas un défaut de ce diff : `frontend/src/features/taches/useBadgeTaches.js:28`. `reinitialiserBadgeTaches` n'est
appelé par aucun code hors tests et rien n'écoute la déconnexion ; la pastille Tâches peut garder 60 s le nombre du
compte précédent. C'est ATCH11 (`tri.md` l.14). Le correctif de `useAppBadges` ne couvre donc pas ce compteur.

## Réponses aux questions

- **(a) S3.** Superutilisateur : pas bloqué, `authentication/models.py:418` (`menu_tier`) lui rend le palier admin.
  `menu_tier` est une vraie propriété du compte (rôle, sinon `role_legacy`), jamais lue dans la requête.
  `core/mixins.py::TenantMixin.get_object` appelle `super().get_object()` : la permission d'objet est bien évaluée
  pour `update`, `partial_update` et `destroy`. Autre société : 404, le jeu de lignes est filtré avant.
- **(b) S4.** `reports.py:586`. `ATOMIC_REQUESTS` est absent des réglages : hors transaction, `atomic()` en ouvre une
  vraie par fournisseur ; dans une transaction (les tests), c'est un point de sauvegarde. Les deux sont corrects.
  Il attrape `Exception`, pas `BaseException`, et journalise : une panne se voit dans les journaux, pas à l'écran.
  Non lus : `adsengine.selectors.kpi_publicite` et les fonctions appelées plus bas par les fournisseurs.
- **(c) S2.** Oui : `core/models.py:631` (`demandeur`, peut être vide), posé par `core/workflow.py:184`. Le
  `getattr(..., None)` couvre le cas vide. S1 : `created_by` existe aussi (`installations/models_demande_achat.py:146`).
- **(d) S5.** Personne. Aucun lecteur d'une pastille `reporting` dans `frontend/src` ni `frontend/e2e` ; côté serveur,
  seul le nouveau `assertNotIn`. Le calepinage est l'unique fournisseur de `apps/reporting/platform.py` : aucun autre
  chiffre n'est perdu, et la clé `calepinage` est bien celle de la tuile.

## Tests serveur, un par un (par lecture)

| test | verdict |
|---|---|
| `AutomationFkTests.test_seul_le_delegant_ou_un_admin_modifie_la_delegation` | passera vraisemblablement |
| `TestDemandeurReel.test_requisition_sert_son_auteur` | passera vraisemblablement |
| `TestDemandeurReel.test_etape_workflow_sert_l_initiateur_pas_l_assigne` | passera vraisemblablement |
| `TestDemandeurReel.test_etape_workflow_sans_initiateur_sert_none` | passera vraisemblablement |
| `BadgeEndpointTests.test_un_provider_en_erreur_ne_fait_pas_tomber_les_autres` | passera vraisemblablement (fournisseur résolu à l'appel, le mock s'applique) |
| `BadgeDerivationTests.test_cle_app_depuis_provider` (adapté) | passera vraisemblablement |
| `BadgeEndpointTests.test_module_desactive_na_pas_de_badge` (adapté) | passera vraisemblablement |

CI à la dernière lecture (run 53157288826, sur `78085837af`) : `backend-lint-fast`, `backend-openapi`, `backend-rls`,
`bandit`, `semgrep` verts ; les 8 lots `backend-tests` en cours ou en file. Aucun test serveur n'est donc encore jugé.

## FACULTATIF

- `approbations.py:122` et `:153` : une requête de plus par ligne (`created_by`, `instance.demandeur`), absents des `select_related`.
- Docstring d'`ApprovalDelegationViewSet` : ne dit pas la nouvelle règle de S3.
