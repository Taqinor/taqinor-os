# Documents — critique de la PR 3, puis lots L6 à L16 (01/01/2027)

Branche `claude/epic-allen-p6ql1d`, base `origin/main` 0bf8ae993. Aucune PR, rien en ligne, rien de supprimé.

## Critique de la PR 3
Le texte `revues/pr3/portail-documents.md` n'était pas sur `origin/l5-pp/notes` : corrigé d'après le message du bureau et `securite.md` (S3, S4).

| Point | Fait | Commit | Test (vu rouge) |
|---|---|---|---|
| C1 | « Restaurer » dans la corbeille remet la pièce sur le lead ou le client | 0c897f5499 | `test_piece_jointe_rendue_a_sa_fiche_par_la_corbeille` |
| C2 | pièce routée avant que la source soit notée : protégée ; `PATCH custom_data` garde ce que le serveur a posé | 099c383167 | `test_dt07_ce_qui_est_une_piece_comptable`, `test_dt07_modifier_les_metadonnees_garde_la_protection` |
| C3 | l'anonymisation efface le nom du lead dans la corbeille ; le client aussi (même défaut) | 45f68cf579 | `test_anonymisation_efface_le_nom_des_pieces_en_corbeille` |
| Cinq fichiers `compta/portail_docs/` | PAS les miens : commit 161bb84f4f (PT-06, session portail), absent de ma branche ; à retirer là-bas | | |

## Lots
| Tâche | Fait | Commit | Test |
|---|---|---|---|
| DT-25 | historique d'un document en français | a183f820c7 | `GedDocumentInsights.test.jsx` |
| DT-26 | nom long : début et fin lisibles ; limite dite une fois | 5f5c53b029 | `AttachmentsPanel.test.jsx` |
| DT-27, 28 | photo de chantier en grand, Échap ne ferme qu'elle ; compteurs concordants, date et auteur | 6689dab5a9 (mêmes lignes) | `ChantierPhotos.test.jsx` |
| DT-29 | chacun retire et remet ce qu'il a ajouté (lead, client, chantier) | 0218838301 | `test_dt29_*`, `ChantierPhotos.test.jsx` |
| DT-30 | téléphone : « Photo » et « Fichier » | ebb40f4d1c | `AttachmentsPanel`, `ChantierPhotos` |
| DT-31 | plusieurs fichiers, un état chacun (bibliothèque et page de dépôt) | cedb6ff88d | `GedNavigator`, `PublicDepotPage` |
| DT-32, 33 | « Réessayer » sans rechoisir ; « Gardez cette page ouverte » | 8bd755ec27 (même composant) | `AttachmentsPanel.test.jsx` |
| DT-35 | les pièces d'une fiche en une liste, jointes et bibliothèque (`GET ged/pieces/`), rien déplacé (D-PP-19) | bfecb724a3 | `PiecesDUneFicheTests.test_dt35_*` |
| DT-36 | volet « Pièces » du client | e2fe1e98b6 | `AttachmentsPanel.test.jsx` |
| DT-37 | lier par le nom (fiche et bibliothèque) ; « Retirer de la fiche » garde le document | f4c97f1f14 | `test_dt37_*`, `AttachmentsPanel.test.jsx` |
| DT-38 | même volet sur le lead et le chantier ; au téléphone, « Pièces » dans la barre du bas du lead | 73750ef5be | `ContextRail.test.jsx`, `HistoriqueChantier.test.jsx`, vu à 390 px |
| DT-39 | la recherche trouve aussi les pièces jointes (`GET ged/pieces/recherche/`), selon les droits | c6e0a61849 | `test_dt39_*`, `GedSearch.test.jsx` |
| DT-40 | qui voit la fiche y ajoute ; un lien public part d'un responsable ou de la direction (D-PP-20) | ee865122a9 | `test_dt40_*`, `GedNavigator.test.jsx` |

## À savoir
- DT-29 : ailleurs (devis, facture, produit…), retirer efface le fichier pour de bon ; le geste y reste à l'administrateur.
- DT-31 : au-delà de six fichiers à la suite, le serveur web freine la page de dépôt ; les fichiers en trop disent d'attendre une minute puis « Réessayer ».
- Photos de chantier : la limite affichée était 20 Mo, le serveur en accepte 10 ; l'écran dit maintenant 10.
- **DT-40 change un droit d'aujourd'hui** : le rôle « Commercial » (et « Technicien ») pouvait créer un partage ou un lien de dépôt ; il ne le peut plus. Il peut encore couper un lien. La maquette « Partage » montre une commerciale qui partage : D-PP-20, plus récente, a été suivie à la lettre.
- DT-35 : ne sont pas dans la liste les photos d'intervention, les PDF de devis (calculés, non rangés) et les tickets SAV du client ; 200 fiches liées au plus par module.
- DT-39 : 200 résultats au plus, le total est dit. La case « Sémantique » et le filtre par tag ne cherchent que dans la bibliothèque.
