# Documents — lots L1 « liens et corbeille » et L2 « garde et droits » (01/01/2027)

Branche `claude/epic-allen-p6ql1d` (et non `l5-pp/documents-lot1` : seule branche autorisée à cette session). Base `origin/main` 0bf8ae993. Aucune PR, rien en ligne.
DT-03 non fait (décision 4 attendue). Tests serveur vus rouges sans le correctif, sauf un de DT-07 ; l'écran des pièces jointes (DT-08) n'a pas été vu rouge.

| Tâche | Fait | Commit | Test |
|---|---|---|---|
| DT-02 | liste des partages refusée (403) sans droit du module | fbdcadec5a | `test_dt02_liste_refusee_sans_droit_du_module` |
| DT-04 | écran « Liens ouverts » `/ged/liens` : partages et dépôts, copier, couper | 8753fb8c60 (tests rangés : 1ccfbbaf6b) | `CorbeillePage.test.jsx` « DT-04 » (4), `test_dt04_*` (2) |
| DT-05 | « Annuler » 10 s après la mise à la corbeille, un document ou un lot | 939a084a13 | `GedNavigator.test.jsx` « DT-05 » |
| DT-06 | `/ged/corbeille` ouverte à tous ; « Restaurer » avec `ged_gerer` | 46b63de122 | `test_dt06_le_commercial_reprend_son_document` |
| DT-07 | pièce comptable : effacement définitif refusé, à la main comme par les purges | 5893189ed0 | `PieceComptableTests` (4) |
| DT-08 | pièce jointe d'un lead ou d'un client : corbeille 30 jours et « Annuler » | 231eefdd21 | `CorbeilleDesPiecesTests` (2), `AttachmentsPanel.test.jsx` |
| DT-09 | « Documents clients » et « Importé » : aucun geste de dossier au palier « normal » | a1e8e9b119 | `test_dt09_*` (2), `GedNavigator.test.jsx` « DT-09 » |
| DT-10 | armoires et dossiers : même règle de lecture que les documents | b3ef6548e8 | `test_dt10_*` (2) |

Migration additive : `records/0015_dt08_corbeille_pieces` (3 colonnes, aucune donnée touchée).

## Contrôles joués
- `apps.ged` + `records` + `trash` : « Ran 669 tests … OK », « Ran 946 tests … FAILED (errors=1) » : la seule erreur est celle de la base sans migrations (ci-dessous).
- Modules qui lisent une pièce jointe (crm, chantiers, visites, calepinage, stock, ventes, portail…) : « Ran 919 … OK », « Ran 1353 … OK », « Ran 1177 … (failures=1, errors=1) » : une empreinte crm à rafraîchir, faite dans DT-08 et rejouée verte ; l'autre est la même erreur de base.
- Écran : tous les écrans qui dépendent des fichiers changés : 7625 tests verts, 381 fichiers sur 382 (le 382e, `LiensOuvertsPage.test.jsx`, déplacé pendant la série dans `CorbeillePage.test.jsx`, rejoué : 8 verts) ; eslint et `flake8` verts ; `lint-imports` « 23 kept, 0 broken » ; forme du code OK.
- Gardes `backend-lint-fast` : vertes. `stage-names` : contrat des réponses en retard, carte de l'assistant, CODEMAP et place d'un test corrigés puis rejoués verts un par un ; restent `test_ci_guards` et `test_nightly_qa_scripts` (1 test chacun), rouges aussi sur `main` intact dans ce conteneur.

## Non joué ou limité
- Tests joués sur une base créée SANS rejouer les migrations (trop long ici). `test_aucune_migration_en_attente` (crm) y échoue donc ; `makemigrations --check` avec les vrais réglages répond « No changes detected ».
- Pas de rejeu sur l'écran réel, pas de test de bout en bout, pas de CI (aucune PR). Stockage de fichiers simulé en local.

## Écarts avec la maquette (DT-04)
Colonne « Client » et date de dernière ouverture (le serveur n'a qu'un compteur), bouton « Demander une pièce » (hors du texte de la tâche), « Donner une date » (DT-03).

## Vu hors du lot, non touché
- Hors chantier, lead et client, supprimer une pièce jointe reste définitif (devis, produit, SAV…).
- « Commercial responsable » et « Technicien responsable » sont au palier « responsable » : DT-09 ne les bloque pas.

## Questions
1. DT-07 : le Directeur peut passer outre, avec trace (règle « le directeur peut tout »). À garder aussi pour une facture ?
2. DT-09 : « Chantiers » et « Portail client » doivent-elles être fermées de la même façon ?
3. DT-07 : justificatifs de dépense et notes de frais sont protégés comme les factures. Est-ce voulu ?
