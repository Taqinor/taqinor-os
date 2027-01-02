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

| DT-42, 43, 47 | recherche en haut, filtres en puces, favoris et récents | 5b8e1381a | `GedSearch.test.jsx` |
| DT-44, 45, 46, 48 | liste avec le client, aperçu à côté (flèches, Échap), vignettes des photos, « Déplacer vers… » | 8d1723e2a8 (mêmes lignes) | `GedNavigator.test.jsx`, `test_dt44_*` à `test_dt46_*` |
| DT-50 (L13) | « Demander une pièce » depuis une fiche, par un lien de dépôt ; le fichier reçu referme la demande | f4081e03ba | `test_dt50_*`, `AttachmentsPanel.test.jsx` |
| DT-51 | un lien dit combien de fois et quand il a servi, sans alerte | 08efd041e4 | `test_dt51_*` |
| DT-52 (L14) | plusieurs documents dans un lien, un par un ou en un ZIP | 41b4ceb33b | `test_dt52_*`, `PublicDepotPage.test.jsx` |
| DT-53 | le dossier de remise se compose ; une pièce décochée n'y est pas | 1b3d743a11 | `test_dt53_*`, `InstallationDetail.adoc.test.jsx` |
| DT-54, 55 (L15) | « À classer », trois fiches proposées ; un fichier identique dit où il est déjà | 2adc481cdb (mêmes fichiers) | `test_dt54_*`, `test_dt55_*`, `AClasserPage.test.jsx` |
| DT-56 | un nom court proposé pour « IMG_1234 », modifiable, l'ancien y reste | f4a25374f6 | `test_dt56_*`, `AttachmentsPanel.test.jsx`, `GedNavigator.test.jsx` |
| DT-57 (L16) | dépôt, partage et signature en arabe, de droite à gauche ; noms et nombres dans leur ordre | 222ce4d6f1 | `PublicDepotPage.test.jsx`, vu à 390 et 1440 px |

Non faits, comme demandé : DT-34, 58, 59, 60 (vrai appareil ou décision en attente).

## Revue en direct (sept points du bureau)
Le fichier `revues/pr3/direct-portail-documents.md` n'est pas sur `origin/l5-pp/notes` : corrigé d'après le message.

| Point | Fait | Commit | Test |
|---|---|---|---|
| 1 | un technicien ou un commercial ne crée plus de lien (serveur et bouton) | ee865122a9 (DT-40) | `test_dt40_seuls_les_responsables_envoient_un_lien` |
| 2 | seul l'auteur, un responsable ou le Directeur coupe, toujours après confirmation ; « Couper » absent sinon | 46a1d84070 | `test_dt40_couper_un_lien_son_auteur_ou_un_responsable`, `CorbeillePage`, `GedNavigator` |
| 3 | « Déposé par lien », avec le nom que la personne a saisi | 8fa15371a5 | `test_dt31_un_fichier_recu_par_lien_dit_d_ou_il_vient` |
| 4 | `nouvelle_version` était corrigé par DT-25 ; même défaut trouvé et corrigé dans le journal d'accès | a811938e8a | `RetentionPage.test.jsx` |
| 5 | la date n'est plus le gros titre des cartes (corbeille et onze autres colonnes du module) | cc20ea2958 | `CorbeillePage.test.jsx` |
| 6 | « Restaurer », « Annuler » et les boutons des cartes : 44 px, mesurés à 390 px | f8c258f2f2, 2eddda25d3 | `Toaster`, `CorbeillePage` |
| 9 | taille, auteur et date sous le nom ; volet du client lisible, vu à 390 px | b86a044f84 | `AttachmentsPanel.test.jsx` |

Réponses du fondateur du 02/01/2027 : DT-16, nom caché avant le mot de passe, gardé tel quel ; DT-41, « Numériser » remis au menu (833fd2aa76, `CorbeillePage.test.jsx`).

## Une semaine jouée au navigateur (02/01/2027)
Base d'essai locale, données inventées, 390 px et 1440 px. `l5-pp/pr3-lots` fusionnée deux fois (f543457279, d02c801bf1), documents générés régénérés. Aucun fichier de test neuf de ma part : rien à ajouter à `tests-neufs.md`.

| Qui | Ce qui a été joué et qui marche |
|---|---|
| Technicien, 390 px | photo prise sur un chantier, ouverte en grand, retirée, remise par « Annuler » |
| Commercial, 390 et 1440 px | CIN et photo rangées sur le lead, meilleur nom proposé ; document retrouvé par le nom du fichier, par le nom du client, par le filtre Client ; aucun bouton pour créer un lien (D-PP-20) |
| Comptabilité (rôle « Responsable ») | « À classer » relie en un clic, « Liens ouverts », archive du client, fichiers reçus par lien avec le nom de la personne |
| Directeur | armoire, dossier, deux fichiers versés, lien de partage, lien à mot de passe, lien coupé depuis le téléphone, corbeille puis « Restaurer », fiche du client et ses pièces |
| Client, sans compte, 390 px | ouvre le lien et télécharge, en français et en arabe ; mauvais mot de passe refusé, le bon passe ; dépose deux fichiers ; lien coupé : la page le dit |

Défauts trouvés, tous corrigés. Captures (avant correction) dans `captures-semaine-documents/`.

| N° | Défaut | Capture | Commit | Test |
|---|---|---|---|---|
| SEM-01 | « Annuler » le retrait d'une pièce de chantier répondait oui sans rien remettre | `SEM-01-02-…` | 8b192b957a | `test_dt29_*` (`records/tests_targets.py`) |
| SEM-02 | la photo de chantier retirée n'offrait pas « Annuler » | `SEM-01-02-…` | be52b749bf | `ChantierPhotos.test.jsx` |
| SEM-03 | identifiant de connexion affiché à la place du nom (documents, liens, corbeille, pièces jointes) | `SEM-03-…` | 8ac93dbf14 | `NomDesPersonnesTests` |
| SEM-04 | ouvrir un client ne montrait pas ses pièces, il fallait « Éditer » | `SEM-04-…` | 3a82426c84 | `ClientDetailPanel.DossierDocumentaire.test.jsx` |
| SEM-05 | « Contrat-Tazi-2027-12.pdf » : aucune fiche proposée dans « À classer » | `SEM-05-…` | 2df27c15e9 | `test_dt54_*` |
| SEM-06 | téléphone : dossiers cachés sous un encart vide, deux boutons or, mots de métier | `SEM-06-…` | 2060207f4a | `GedNavigator.test.jsx` |
| SEM-07 | un lien tout juste créé ne se coupait pas de la même fenêtre | `SEM-07-…` | a23fc4ad2f | DT-12 (`GedNavigator.test.jsx`) |
| SEM-08 | page de dépôt : « No file chosen » en anglais, encore affiché après le choix | `SEM-08-…` | e2a8603e3f | `PublicDepotPage.test.jsx` |
| SEM-09 | lien coupé ou échu : la page ne disait pas quoi faire | `SEM-09-…` | 6721883ba2 | `PublicDepotPage.test.jsx` |

SEM-10, trouvé à la lecture après le correctif 90cbbb4ba3 du bureau (donc sans capture) : dans une fiche client en édition, fermer la liste d'envoi, annuler une demande de pièce ou renommer un fichier enregistrait aussi la fiche. Corrigé dans dbf88f7386, test `SEM-10` (`AttachmentsPanel.test.jsx`), vu rouge.

SEM-11, signalé par la session Portail : un lien de signature annulé ou expiré, jamais signé, affichait « Merci ! Votre signature a bien été enregistrée. ». La page prenait tout refus 410 pour une signature, et le serveur disait la même phrase pour « annulé » et « expiré ». Le serveur donne maintenant la vraie fin : signé, refusé, annulé, expiré, ou demande close par un autre destinataire ; la page ne remercie que pour les deux premières et, pour les autres, dit comment avoir un nouveau lien. Un document signé reste « signé » une fois la date passée. Un lien mort ne rend ni nom ni titre. Mêmes règles si le lien meurt pendant que la page est ouverte. Corrigé dans 269813454c ; tests `test_sem11_*` (`test_xged1_signature_publique.py`, `test_adoc_ceremonie_gardes.py`) et `SEM-11` (`PublicSignaturePage.test.jsx`) ; capture `SEM-11-…` : avant (annulé), puis signé, annulé, expiré. Trois phrases arabes de plus à relire (question 2).

Erreur serveur sur les pièces d'une facture (corrigée par le bureau, 9a7720b0ab) : 1c286ae2cb ouvre les pièces des quinze types de fiche qui en portent et les retrouve par la recherche, plus une facture avec son PDF rangé. Sans le correctif, seule la facture est rouge. Un type ajouté plus tard sans être testé fait échouer ce test.

Contrôles de ce tour : écran 20 656 tests verts ; serveur `ged` + `records` + `trash` 1 677 verts, `installations` 3 603 et `crm` + `documents` 7 284 avec un rouge chacun, dû à la base rapide d'ici qui coupe les migrations (`makemigrations --check` en réglages normaux : aucun changement). Gardes `backend-lint-fast` : 59 vertes. `stage-names` : deux rouges dus à ce poste (pas de PowerShell, et `test_feuille_neuve_jugee_par_les_tests_de_logique_pure`), à confirmer par la CI. Ces passages complets précèdent SEM-10 et la dernière fusion ; depuis, seuls les tests d'écran des pièces, de `ged` et du formulaire client ont été rejoués (223 verts).

Après la fusion de `origin/main` (fc02e14ae5) et SEM-11 : écran 20 667 tests verts ; `ged` + `records` + `trash` 1 679 verts ; `backend-lint-fast` verte ; aucune migration en attente ; documents générés inchangés. `installations`, `crm` et `documents` pas rejoués depuis. Des deux rouges de `stage-names`, `test_feuille_neuve_jugee_par_les_tests_de_logique_pure` échoue à l'identique sur `origin/main` seul, sur ce poste : il ne vient pas de cette branche.

Vu, hors de mes fichiers, non corrigé :
- fiche client au téléphone : ses cinq boutons du bas prennent la moitié de la fenêtre ;
- lead à 390 px : une bande vide sous la barre d'actions ;
- le journal d'un document écrit encore l'identifiant pour « propriétaire » (`ged/views.py` ne peut plus grossir).

Pas joué : l'aperçu d'un PDF dans la page (ce navigateur d'essai ne le dessine pas). Aucun rôle « comptable » n'est livré ; « Responsable » a servi.

## Droits, liens, gros fichiers (02/01/2027)

- **DROITS-1** — un fichier suit sa fiche, pour chaque rôle. Avant, seuls les leads suivaient la portée de chacun : le
  devis, la facture, le chantier ou le ticket d'un collègue rendait ses pièces à tout rôle qui lit ce module. Tableau et
  nom du test de chaque case : `droits-sur-les-documents.md`.
- **LIENS-1** — vider la date d'un lien ne le rend plus éternel ; une panne du stockage ne décompte plus le
  téléchargement du client. Un test par point : `liens-de-partage-et-gros-fichiers.md`.
- **GROS-1** — photo de 25 Mo et HEIC allégées avant l'envoi, nom arabe rendu au téléchargement, réseau lent et fiche
  quittée annoncés. Même rapport.
- **DROITS-1 change ce que l'équipe voit** : un Commercial, un Technicien, un Viewer ou un « responsable » de métier ne
  trouve plus les fichiers des fiches d'un collègue qu'il n'ouvre pas à l'écran.

## À savoir
- DT-35 : un document de la bibliothèque s'ouvrait depuis la fiche à une adresse qui n'existe pas (ma faute) ; corrigé dans 8d1723e2a8, test `test_dt35_chaque_piece_s_ouvre_a_son_adresse`.
- DT-42 : la case « Sémantique » et la liste des tags ont quitté la recherche ; les vues enregistrées qui s'en servent marchent encore.
- DT-45 : dans un PDF ouvert à côté, une fois cliqué, les flèches font défiler le PDF au lieu de changer de document.
- DT-29 : ailleurs (devis, facture, produit…), retirer efface le fichier pour de bon ; le geste y reste à l'administrateur.
- DT-31 : au-delà de six fichiers à la suite, le serveur web freine la page de dépôt ; les fichiers en trop disent d'attendre une minute puis « Réessayer ».
- Photos de chantier : la limite affichée était 20 Mo, le serveur en accepte 10 ; l'écran dit maintenant 10.
- **DT-40 change un droit d'aujourd'hui** : le rôle « Commercial » (et « Technicien ») pouvait créer un partage ou un lien de dépôt ; il ne le peut plus. Il peut encore couper un lien qu'il a créé. Créer ou couper demande aussi la case « gérer les documents » de l'éditeur de rôles (avant : n'importe quel droit d'écriture du module). La maquette « Partage » montre une commerciale qui partage : D-PP-20, plus récente, a été suivie à la lettre.
- DT-35 : ne sont pas dans la liste les photos d'intervention, les PDF de devis (calculés, non rangés) et les tickets SAV du client ; 200 fiches liées au plus par module.
- DT-39 : 200 résultats au plus, le total est dit.
- DT-51 : chaque téléchargement compte une ouverture ; les liens d'avant le 02/01/2027 gardent leur compte, sans date.
- DT-52 : un lien à plusieurs documents protégé par mot de passe montre seulement leur nombre et donne le ZIP. Mettre le premier document à la corbeille coupe tout le lien.
- DT-53 : seuls entrent le PV, le bon de livraison et les attestations déjà signés ou établis ; ouvrir le dossier ne crée rien.
- DT-55 : compare avec la bibliothèque seulement ; les pièces jointes n'ont pas d'empreinte, les vieux documents sans empreinte ne sont pas reconnus.
- DT-57 : l'arabe se choisit par un bouton ; ce que l'équipe a écrit (message, noms) n'est pas traduit, ni la preuve de signature. Le bouton « Choisir des fichiers » suit la langue de la page (SEM-08).
- Migrations ajoutées, sans rien retirer : `ged` 0059 et 0060.
- Contrôles du 02/01/2027 : `ged` 1 345, `documents` 565, `installations` 3 594, `records` + `trash` 365, `roles` 211 tests ; seuls rouges, trois tests qui demandent les vraies migrations, coupées dans la base rapide d'ici (`makemigrations --check` en réglages normaux : aucun changement). Écran : 207 tests du module verts.
- Fusion avec `origin/main` : seuls les documents générés se croisent (carte de l'ERP, CODEMAP, audit on-delete, schéma) ; les régénérer.
- Scénarios e2e retouchés (aerr4, adrg2, adrg12, adrg13, adrg15) : pas rejoués ici, il faut la pile complète.

## Questions pour le fondateur
1. Les documents de la société qui ne concernent aucune fiche (statuts, modèles) restent dans « À classer ». Ajouter un geste « Ne concerne aucune fiche » ?
2. L'arabe des pages publiques (`features/ged/public/textesAr.js`) est à relire par un arabophone, surtout la phrase de consentement à signer. Qui le relit ?
3. Une fois relu, proposer l'arabe d'office aux clients dont la langue est l'arabe, ou garder le seul bouton ?
4. Quand un client dépose un fichier par un lien, personne n'est prévenu : il faut ouvrir le dossier, « Liens ouverts » ou « À classer ». Prévenir la personne qui a créé le lien ?
