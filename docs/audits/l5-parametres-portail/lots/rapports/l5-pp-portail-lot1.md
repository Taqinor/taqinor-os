# Portail client, lots 1, 3 (PT-15) et 4 : rapport (01/01/2027)

Branche : `claude/exciting-rubin-yvd6un`, sur `origin/main` 0bf8ae9939. Aucune PR, rien en ligne. Aucune migration, aucune dépendance.

| Tâche | État | SHA | Preuve |
|---|---|---|---|
| PT-15 et lien refait par le bureau | fait | a761489487 | 3 tests `test_pt15_*` (`installations/tests_suivi_client.py`) ; ancienne règle remise : 1 rouge |
| PT-01 | fait | 515b8cdb54 | `PortalLayout.test.jsx` ; 11 pages mesurées à 360 x 800 |
| PT-02 | fait | 76cae1d0f6 | même fichier ; 11 pages à 390 px en arabe |
| PT-03 | fait | f63a61d6b0 | même fichier ; 11 pages à 1440 x 900, FR et AR |
| PT-04 | fait | 85efad3f5c | même fichier ; avertissements : 5 avant, 0 après, la page le dit une fois |
| PT-20, bureau puis client | fait | a227a41223, 6045a621c4 | `ComptesPortailAdmin.test.jsx`, `PortailClientEquipe.test.jsx` |
| PT-21 | fait | ae0a094075 | `ComptesPortailAdmin.test.jsx` |
| PT-22 | fait | eda04e00e3 | `PortailClientContrats.test.jsx` |
| PT-18, lien de **suivi** | fait | 27d07f89fb | 3 tests `test_pt18_*`, 2 tests « PT-18 » (`InterventionPublicPages.test.jsx`) |
| PT-18, lien de **paiement** | non fait | | `/payer` reste à Ventes/Facturation |

## Choix faits, à connaître
- **« Dossier complet »** : chantier clôturé ET dossier 82-21 ni « à déposer » ni « déposé » (ignoré si le régime est « non concerné »). Le lien se ferme un jour après la dernière date utile. Conséquence : un chantier réceptionné jamais clôturé garde son lien ouvert.
- **Lien refait** : si l'ancien est mort, « Générer le lien de suivi » donne un jeton neuf, ouvert **30 jours** (mon choix : `DUREE_LIEN_REFAIT`) ; l'ancien reste mort. Le jour est écrit dans le jeton, donc pas de colonne. Chantier annulé : refus expliqué.
- Inchangé : une intervention autre qu'une pose et sans date perd son lien quand elle est terminée ; le bureau peut le refaire.
- **Portail à onglets** : au téléphone la barre d'onglets défile et montre l'onglet ouvert ; au doigt 48 px, action principale 56 px. Même coquille, donc aussi les portails fournisseur et partenaire (non mesurés).
- PT-22 : seule la résiliation est confirmée, pas le renouvellement.

## Sortie réelle
- Django, 7 modules du lien de suivi : Ran 240 tests, OK. `vitest` portail et routeur : 233 verts. `node --test` : 4587, 0 échec.
- `check_forme_code.py`, `check_openapi_schema.py`, `check_api_shapes.py`, `lint-imports`, `eslint`, `flake8` : OK.
- Mesures au navigateur, serveur simulé avec les exemples de contrat : 44 pages, aucun élément hors écran.

## Non vérifié
- Ni l'ERP complet, ni les tests de bout en bout, ni toute la suite Django. Base de test créée sans rejouer les migrations.
- `ci_guards.py stage-names` (premier envoi) : 2 tests `TestControleBranche` rouges ici, rouges aussi sur `origin/main`.

## Vu hors du lot, non touché
- Portail à onglets : titre, texte et première carte se touchent (l'espacement de la coquille n'atteint pas le contenu des pages).
- En arabe, 7 onglets sur 11 et le contenu restent en français (PP-E0-18).
