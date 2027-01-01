# Portail client, lots 1 et 4 : rapport (01/01/2027)

Branche : `claude/exciting-rubin-yvd6un` (et non `l5-pp/portail-lot1` : la session n'a le droit de pousser que celle-ci), sur `origin/main` 0bf8ae9939. Aucune PR.

| Tâche | État | SHA | Preuve |
|---|---|---|---|
| PT-18, lien de **suivi** | fait | 27d07f89fb | 3 tests `test_pt18_*` (`installations/tests_suivi_client.py`), 2 tests « PT-18 » (`InterventionPublicPages.test.jsx`) |
| PT-18, lien de **paiement** | non fait | | `/payer` et sa vue appartiennent à Ventes/Facturation, hors du lot |
| PT-20, **bureau** | fait | a227a41223 | 2 tests « PT-20 » (`ComptesPortailAdmin.test.jsx`), rouges sans la correction |
| PT-20, **côté client** | sauté | | « Mon équipe » est dans le portail à onglets (D-PP-1) |
| PT-21 | fait | ae0a094075 | test « PT-21 » (même fichier), rouge sans la correction |
| PT-22 | sauté | | « Mes contrats » est dans le portail à onglets (D-PP-1) |
| PT-01 à PT-04 | sautées | | elles ne portent que sur le portail à onglets, que D-PP-1 laisse « en l'état, sans développement » |

## Ce qui change
- Lien de suivi mort ou inconnu : page neutre, bouton « Demander un nouveau lien », puis « Demande envoyée ». Même réponse dans tous les cas. Lien reconnu : une tâche et une notification au responsable du chantier (à défaut son créateur, à défaut le commercial du lead) et une ligne au fil ; un second appui n'ajoute rien.
- Route neuve : `POST /api/django/public/installations/intervention/<jeton>/nouveau-lien/`, 5 appuis par minute au plus. Code dans `installations/demande_lien.py`. Aucune migration, aucune dépendance.
- Écarts avec la maquette : pas de bouton « العربية » (PT-41) ; l'état « Demande envoyée », non dessiné, est le mien.

## Sortie réelle
- `manage.py test apps.installations.tests_suivi_client` : Ran 87 tests, OK. Mutant « lien encore servi » : 1 rouge.
- Gardes des routes publiques et droits (6 modules) : Ran 136 tests, OK.
- `vitest` (pages/installations, installations/client, portail) : 72 fichiers, 1232 tests verts. `node --test` : 4587 tests, 0 échec. `eslint`, `flake8` : rien.
- `check_forme_code.py --base origin/main` : OK. `check_openapi_schema.py`, `check_api_shapes.py` : OK.
- Page regardée au navigateur, serveur simulé : 360, 390 et 1440 px, aucun débordement.

## Non vérifié
- Base de test créée depuis les modèles, sans rejouer les migrations. ERP complet, tests de bout en bout et toute la suite Django non lancés ; une phrase de `e2e/acceptation/chantiers.spec.js` a suivi le nouveau texte, sans être rejouée.
- `scripts/ci_guards.py stage-names` : 2 tests de `TestControleBranche` rouges ici, rouges aussi sur `origin/main` dans ce conteneur.

## Vu hors du lot
- **Le bureau ne peut pas rallumer un lien mort.** « Générer le lien de suivi » rend le même jeton, et le lien s'éteint un jour après la réception. La demande arrive, mais il n'y a pas de lien neuf à renvoyer sans nouvelle date de passage.

## Questions pour le fondateur
1. Combien de temps le lien de suivi doit-il rester ouvert après la réception (un jour aujourd'hui) ?
2. D-PP-1 interdit-elle aussi les petites réparations du portail à onglets (PT-01 à 04, confirmations PT-20 et PT-22) ?
