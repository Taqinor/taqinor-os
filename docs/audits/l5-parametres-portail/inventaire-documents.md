# Module Documents (GED) : ce qui existe aujourd'hui

Inventaire en lecture seule. **Tout vient de la lecture du code : rien n'a été joué à l'écran, aucun test n'a été lancé.**
Chemins : `F/` = `frontend/src/`, `B/` = `backend/django_core/apps/`.

## Écrans

« États » = vide / chargement / erreur vus dans le code. « Tél. » = mise en page téléphone vue dans le code.
Les écrans avancés reçoivent `loading`, `error`, `emptyTitle` via `ListShell` (`F/ui/module/ListShell.jsx`, non lu).
Leur rendu téléphone n'est donc pas vérifié (noté « ? »). Tous les écrans avancés sont réservés responsable/admin.

### Écrans du menu

| Nom | Route | Fichier | Ce qu'on y fait | États | Tél. | Test |
|---|---|---|---|---|---|---|
| Documents (GED) | `/ged` (tous les rôles) | `F/features/ged/GedNavigator.jsx` | Choisir une armoire ; arbre de dossiers ; créer, renommer, déplacer un dossier ; téléverser ; importer (CSV+ZIP) ; lien de dépôt ; aperçu, détails, extraire, corbeille, versions ; actions en lot (ZIP, fusion, étiqueter, déplacer) | oui / oui / oui (voir Incohérences) | partiel : 1 colonne sous `md`, colonnes `m-hide` | oui |
| Numériser | `/ged/numeriser` | `F/features/ged/NumeriserPage.jsx` | Photos caméra → un PDF ; rotation, suppression de page ; import de scans (avec séparation de lot) | oui / bouton occupé / oui | oui : bouton flottant, grille 2 colonnes | oui |
| Checklist & tampons | `/ged/checklist` | `F/features/ged/advanced/ChecklistPage.jsx` | Onglets Checklist, Exigences, Demandes de pièces (relancer), Validation OCR, Tampons (apposer) | oui / oui / oui | ? | oui |
| Approbation & signature | `/ged/approbation` | `.../ApprobationPage.jsx` | Onglets Approbations, Signatures, Envoi en masse, Modèles (générer), Tableau de bord, Analytique | oui / oui / oui | ? | oui |
| Rétention & archivage | `/ged/retention` | `.../RetentionPage.jsx` | Onglets Politiques, Échus, Archivages légaux, Legal holds, **Partages**, Dispositions, Stockage (quota, journal d'accès) | oui / oui / oui | partiel : cartes `sm:` `lg:` | oui |
| Tags & liens | `/ged/tags` | `.../TagsPage.jsx` | Onglets Taxonomie, Affectations, Liens vers un lead/client/devis/facture/chantier/ticket | oui / oui / oui | ? | oui |
| Corbeille | `/ged/corbeille` | `.../CorbeillePage.jsx` | Restaurer ; supprimer définitivement (gouvernance) | oui / oui / oui | ? | oui |
| Coffres-forts | `/ged/coffres` | `.../CoffresPage.jsx` | Créer un coffre (employé ou client), voir ses documents, supprimer | oui / oui / oui | ? | oui |
| Règles de dossier | `/ged/regles-dossier` | `.../ReglesDossierPage.jsx` | Action automatique au dépôt ; journal d'exécution | oui / oui / oui | ? | oui |
| Règles d'accès par métadonnée | `/ged/regles-acl` | `.../ReglesAclPage.jsx` | Donner un accès à un rôle selon tag/type/donnée | oui / oui / oui | ? | oui |
| Routage documentaire | `/ged/routages` | `.../RoutagesPage.jsx` | Dire dans quel dossier tombent les fichiers d'un autre module | oui / oui / oui | ? | oui |
| Planifications | `/ged/planifications` | `.../PlanificationsPage.jsx` | Échéances par document ; marquer faite | oui / oui / oui | ? | oui |

### Panneaux et dialogues de `/ged`

| Nom | Fichier (dans `GedNavigator.jsx` sauf mention) | Ce qu'on y fait |
|---|---|---|
| Recherche (bandeau en haut) | `GedSearch.jsx` | Texte, tag, case « Sémantique », vues enregistrées, favoris, récents ; résultats cliquables. États vide/chargement/erreur. Testé. Grille `sm:` |
| Détails (volet latéral) | `GedDocumentInsights.jsx` | Onglets Timeline, Notes, Accès (droits par utilisateur ou rôle, export CSV), favori. Testé |
| Aperçu | `DocumentPreviewDialog` | Image ou PDF ; ouvrir dans un onglet ; scinder, comparer, versions, caviarder. Message si aperçu indisponible |
| Versions / Comparer | `VersionsDialog`, `CompareVersionsDialog` | Restaurer une ancienne version ; comparer deux versions |
| Caviarder / Scinder / Fusionner | `RedactZonesDialog`, `SplitDocumentDialog`, `MergeDocumentsDialog` | Zones saisies en pourcentages X0/Y0/X1/Y1 ; pages séparées par des virgules |
| Nouvelle armoire / dossier | `CabinetDialog`, `FolderDialog` | Nom, dossier parent, alias e-mail `ged+alias@…` |
| Téléverser | `UploadDialog` | Un fichier PDF/PNG/JPEG/WebP, 10 Mo ; nom, description |
| Modifier / Nouvelle version / Cycle de vie | `ModifierDocumentDialog`, `NouvelleVersionDialog`, `CycleVieDialog` | Nom, description ; nouveau fichier ; brouillon → revue → approuvé → archivé → obsolète |
| Lot / Import CSV / Assistant | `BulkOperationsDialog`, `ImportMasseDialog`, `DocQaDialog` | Étiqueter ou déplacer ; import en masse ; question en langage libre |

Les écrans avancés ont aussi leurs dialogues : revue, décision, signature (simple, multi-signataires, prolonger), générer
depuis un modèle, envoi en masse, exigence, demande de pièce, tampon, politique, archivage, legal hold, **partage**,
disposition, certificats, tag, affectation, lien.

### Pages publiques (sans compte)

| Nom | Route | Fichier | Ce qu'on y fait | États | Tél. | Test |
|---|---|---|---|---|---|---|
| Signature | `/ged/signature/:token`, `/ged/signataire/:token` | `F/pages/ged/PublicSignaturePage.jsx` | Voir le document, code à usage unique, remplir les champs, taper son nom, consentir, signer ou refuser avec motif | chargement / invalide / terminé | une colonne de 640 px max ; aperçu de 420 px de haut | oui |
| Dépôt | `/ged/depot/:token` | `F/pages/ged/PublicDepotPage.jsx` | Envoyer **un** fichier, nom et e-mail facultatifs | chargement / invalide / terminé | colonne 520 px | oui |
| Partage | `/ged/partage/:token` | `F/pages/ged/PublicPartagePage.jsx` | Ouvrir le document ; mot de passe s'il y en a un | chargement / mot de passe / ouvert / invalide | colonne 520 px | non trouvé |

## Où un document apparaît ailleurs dans l'ERP

**Attention : il y a deux systèmes.** Les « pièces jointes » (`records.Attachment`, composant `AttachmentsPanel`) ne sont
pas des documents GED.

Pièces jointes des fiches (pas dans la GED, sauf reprise par la commande `migrate_attachments_to_ged`) :

- Lead : onglet « pièces » du volet droit (`F/features/crm/workspace/ContextRail.jsx`).
- Client : `F/pages/crm/ClientForm.jsx`.
- Devis : `F/pages/ventes/generator/BlocsEditionComplete.jsx`.
- Facture : `F/pages/ventes/FactureForm.jsx`.
- Ticket SAV : `F/pages/sav/TicketsPage.jsx`. Outillage : `F/pages/outillage/OutillagePage.jsx`.
- Chantier : `ChantierPhotos.jsx`, `ChantierChecklist.jsx`, `fiche/DocumentsDuChantier.jsx`, `ReceptionChantier.jsx`.
- Fil d'activité : `F/components/ChatterTimeline.jsx`.

Documents produits par `apps/documents` ou rangés en GED :

- Chantier : PV de réception, bon de livraison, dossier de remise, attestation (`F/pages/installations/InstallationDetail.jsx`).
- Chantier : contrats et actes (`F/pages/installations/contrats/`, `reception/ReceptionChantier.jsx`).
- Portail client, côté admin : lien vers le fichier GED (`F/features/portail/admin/DocumentsClientPortailAdmin.jsx`).
- Portail client, côté client : « Mes documents », recherche et export (`B/portail/views_client.py`).
- Calepinage : lien « vers la GED » (`F/features/calepinage/DossiersReglementaires.jsx`, vers `/ged?document=`).
- Approbations globales (`F/pages/approbations/ApprobationsPage.jsx`) : la GED est citée en commentaire comme source.

## Serveur

### `B/ged` : 44 modèles

Fichiers : MinIO, bucket des pièces jointes, via `records/storage.py::store_attachment`. Le modèle garde `file_key`, nom,
taille, type, empreinte (`DocumentVersion`). Formats acceptés : PDF, PNG, JPEG, WebP, 10 Mo. L'aperçu passe par Django
(`versions/<id>/apercu/`), pas par une adresse MinIO.

| Modèles | Ce qu'ils gardent |
|---|---|
| `Cabinet`, `Folder`, `Coffre` | Armoire ; dossier en arbre (chemin, alias e-mail) ; coffre d'un employé ou d'un client |
| `Document`, `DocumentVersion`, `DocumentChunk` | Fiche (nom, description, données libres, texte OCR, verrous, statut, corbeille, référence) ; versions ; morceaux pour la recherche IA |
| `DocumentLien` | Lien vers n'importe quel objet métier |
| `DocumentTag`, `DocumentTagAssignment` | Tags en arbre et leur pose |
| `AclGed`, `RegleAclMetadonnee` | Droits (utilisateur, rôle, client portail) ; droits par condition |
| `PartageGed`, `DepotPublic` | Lien public de lecture ; lien public de dépôt |
| `DemandeSignatureDocument`, `SignataireDemande`, `RoleSignataire`, `ChampSignature`, `TypeChampSignature`, `LotEnvoi`, `ModeleDocument` | Signature électronique et modèles |
| `DemandeApprobation`, `RegleApprobationGed`, `ChaineApprobationGed` | Approbation |
| `PolitiqueRetention`, `ArchivageLegal`, `LegalHold`, `ControleIntegrite`, `DemandeDisposition`, `CertificatDestruction` | Conservation et preuve |
| `ExigenceDossier`, `DemandeDocument`, `ValidationOcrDocument`, `AnnotationDocument`, `TamponSociete` | Pièces attendues, OCR, annotations |
| `RegleDossier`, `ExecutionRegleDossier`, `RoutageDocumentaire`, `PlanificationDocument` | Automatismes |
| `JournalAcces`, `QuotaStockage`, `DocumentActivity`, `FavoriGed`, `VueGedEnregistree`, `PieceJointeImportee` | Traces, quota, confort, anti-doublon de reprise |

### `B/ged` : points d'entrée (`/api/django/ged/`)

36 ressources (`ged/urls.py`) et 10 chemins à part.

| Ressources | Qui peut |
|---|---|
| `cabinets`, `dossiers`, `partages` | Lecture : tout compte interne. Écriture : responsable/admin |
| `documents` (téléverser, scan, photos, import, recherche, sémantique, question, corbeille, versions, verrous, cycle de vie, lot…) | Lecture : droit du module GED (`LectureDuModule`). Écriture : `ged_gerer` + droit d'écriture sur le dossier. Caviarder, legal hold, etc. : `ged_gouvernance` |
| `depots-publics` | Lecture : module GED. Écriture : responsable/admin |
| `acls`, `regles-acl-metadonnee`, `politiques-retention`, `legal-holds`, `tampons-societe` | Écriture : `ged_gouvernance` |
| `coffres`, `versions`, `liens`, `tags`, `tag-assignments`, `demandes-approbation`, `archivages-legaux`, `modeles-document`, `demandes-signature`, `signataires-demande`, `roles-signataire`, `champs-signature`, `types-champ-signature`, `routages-documentaires`, `journal-acces`, `quotas-stockage`, `exigences-dossier`, `demandes-document`, `validations-ocr`, `annotations`, `regles-dossier`, `regles-approbation`, `demandes-disposition`, `lots-envoi`, `planifications` | Chacune a sa règle `get_permissions` (non lue en détail) |
| `vues`, `mes-favoris/`, `mes-recents/` | Tout compte interne |
| `analytique/` | Responsable/admin |
| `public/<token>/`, `depot/<token>/`, `signature/<token>/` (+ `document/`), `signataire/<token>/` (+ `document/`), `verifier-certificat/<empreinte>/` | Tout le monde, par jeton |

Arrivées automatiques : événement `document_produit` (envoyé par `B/ventes/utils/pdf.py`) → `ged/receivers.py` →
`router_document_module`. Commandes : `publier_documents_meryem`, `migrate_attachments_to_ged`, `seed_guide_visite`,
`purger_corbeille`, `lister_documents_echus`, `verifier_archives`, `seed_types_champ_signature`.

### `B/documents` : 2 modèles

- `ActeContractuel` : un acte d'un chantier (contrat, PV de livraison, PV de réception, quitus), statut, texte figé à
  l'émission, signature et preuve. `ModeleActe` : textes par défaut d'un type d'acte, par société.

| Points d'entrée (`/api/django/documents/`) | Qui peut |
|---|---|
| `chantiers/<id>/pv-reception/`, `bon-livraison/`, `dossier-remise/`, `contrats/` | Lecture chantiers ou ventes |
| `chantiers/<id>/attestation/` | Idem + responsable/admin |
| `actes/<id>/`, `pdf/` | Lecture chantiers ou ventes ; le PDF exige la vue des montants |
| `actes/<id>/emettre/`, `rouvrir/`, `regenerer/`, `signer/`, `marquer-signe/`, `whatsapp/` | Responsable/admin avec portée d'écriture sur le chantier |
| `actes/<id>/modele/` | Directeur |
| Public : `acte/<token>/`, `etat/`, `signer/` (`documents/public_urls.py`) | Tout le monde, par jeton, débit limité |

## Rangement

Aujourd'hui un document est classé par :

1. **Armoire → dossier** (ou **coffre** pour un employé ou un client). C'est le seul classement visible dans la liste.
2. **Tags** en arbre (filtre dans la recherche).
3. **Statut** de cycle de vie, **référence**, données libres (`custom_data`), propriétaire et contact.
4. **Lien** vers un objet métier (`DocumentLien`), visible seulement dans `/ged/tags`.
5. **Type** : pas de champ « type » sur `Document` ; une classification automatique existe (`services.classer_document`).

Armoires créées par le code : « Documentation » (guides), « Documents internes » (Meryem), « Documents clients »
(factures et avoirs, `Ventes/<genre>/<année>`), « Importé » (pièces jointes reprises), « Chantiers », « Contrats »,
« Signés », « Modèles », « Calepinage », « Portail client » (qui contient lui aussi un dossier « Documents clients »).

Règles du fondateur (`docs/claude-memory/ged-organisation-2311.md`, 23/11/2026) :

- « Documentation » : tous les guides (« Guides » pour tous, « Guides — Responsables »).
- « Documents internes → Vidéos et publicité » : fichiers de travail de Meryem, palier responsable.
- « Documents clients → Ventes → Factures → année » : rangé par l'ERP, on n'y touche pas.
- « Importé → Pièces jointes importées » : rangé par l'ERP, on n'y touche pas.
- Un document pour Meryem ne s'ajoute jamais à l'écran : `docs/meryem/` + `manifest.json`. Publier, c'est le lui envoyer ;
  demander à Reda avant.
- Ne jamais supprimer définitivement sans demander à Reda ; sauvegarder d'abord ce qui n'a pas de copie.

## Les 3 tâches les plus probables

Comptées dans le code, **pas jouées à l'écran**.

### 1. Trouver le document d'un client

- **Par la recherche** : menu Documents (1 clic) → taper le nom (1 champ) → « Rechercher » (1 clic) → clic sur le résultat
  (1 clic, aperçu). Ne marche que si le nom est dans le titre, la description, les données ou le texte OCR : il n'y a
  aucun filtre « client ». Les pièces jointes de la fiche client ne sont pas cherchées.
- **Par les dossiers** (une facture) : `/ged` (1) → armoire « Documents clients » (2 clics dans la liste) → « Ventes »,
  « Factures », année (3 clics) → « Aperçu » (1). Les dossiers sont par année, pas par client.
- **Par la fiche client** : le volet des pièces jointes ne montre pas les documents GED.

### 2. Déposer une photo ou un fichier depuis un téléphone sur une fiche

- **Sur un lead** : ouvrir le lead → onglet des pièces du volet droit (1 tap) → toucher la zone de dépôt (1 tap) → choisir
  « Appareil photo » ou un fichier dans la fenêtre du téléphone (2 taps) ; envoi automatique, 0 champ. Aucun bouton
  « Photo » dédié ; la zone n'a pas d'attribut `capture`.
- **En GED** (`/ged/numeriser`, responsable/admin seulement) : menu → Numériser (2 taps) → armoire (préremplie avec la
  première) → dossier (2 taps) → « Photo (caméra) » (1) → prise de vue → « Assembler en PDF et classer » (1).
  Nom facultatif. **Le document n'est rattaché à aucune fiche** : il faut ensuite `/ged/tags` → onglet Liens → choisir le
  document, le type, et **taper le numéro interne de la fiche**.

### 3. Partager un document avec un client par lien

Écran : `/ged/retention` (responsable/admin), pas la liste des documents.

1. Menu « Rétention & archivage » (1 à 2 clics).
2. Onglet « Partages » (1 clic).
3. « Nouveau partage » (1 clic).
4. Choisir le document dans une liste déroulante de **tous** les documents (2 clics, sans recherche).
5. Facultatif : date d'expiration, quota, mot de passe, filigrane (4 champs).
6. « Créer le lien » (1 clic). Un message « Lien de partage créé. » s'affiche, sans le lien.
7. Retrouver la ligne, lire l'adresse dans la colonne « Lien public » : texte tronqué, relatif (`/ged/partage/…`), sans
   bouton « Copier ». Il faut recopier et ajouter soi-même le nom du site.

Environ 6 à 7 clics, puis une copie à la main. Aucun bouton « Partager » sur un document.

## Incohérences vues

Mesurées dans le code.

1. **Le lien de partage est inutilisable tel quel** : adresse relative, tronquée, sans copie ni affichage après création.
   `B/ged/serializers.py::get_public_url`, `F/features/ged/advanced/RetentionPage.jsx::partageColumns` et `::PartageDialog`.
2. **Le partage est caché** dans « Rétention & archivage » ; aucun geste depuis la liste des documents.
   `F/features/ged/GedNavigator.jsx::GedNavigator` (aucun appel `createPartage`).
3. **Lier un document à une fiche demande un numéro interne tapé à la main.**
   `F/features/ged/advanced/TagsPage.jsx::LienDialog`.
4. **Une erreur de chargement des documents s'affiche comme « dossier vide »** (« Ce dossier ne contient aucun
   document »). `GedNavigator.jsx::reloadDocuments` et l'effet sur `selected` (`.catch(() => setDocuments([]))`).
5. **« Réessayer » ne fait rien si les armoires n'ont pas chargé** : il appelle `loadFolders(cabinetId)`, qui sort tout de
   suite quand `cabinetId` est vide. `GedNavigator.jsx::loadFolders`.
6. **Le lien « vers la GED » du calepinage n'ouvre pas le document** : `/ged?document=<id>` n'est lu nulle part dans
   `features/ged` ni `pages/ged`. `F/features/calepinage/DossiersReglementaires.jsx` (ligne 515).
7. **Liens de dépôt sans suivi** : créés sans expiration ni quota, copiés une fois dans un message ; aucun écran pour les
   lister ou les révoquer, alors que le serveur sait le faire. `GedNavigator.jsx::createDepotLink`,
   `F/api/gedApi.js::getDepotsPublics` (jamais appelé), `B/ged/views.py::DepotPublicViewSet.revoquer`.
8. **La page de dépôt n'annonce ni formats ni taille** et accepte de choisir n'importe quel fichier ; le serveur refuse
   ensuite. `F/pages/ged/PublicDepotPage.jsx`, `B/records/storage.py::store_attachment`.
9. **« Archiver » veut dire trois choses** : le bouton de ligne « Archiver » ne fait que lever le verrou d'extraction
   (`GedNavigator.jsx::checkIn`) ; il y a aussi le statut « Archivé » et l'archivage légal.
10. **Deux verrous voisins** : « Extraire » et « Verrouiller (avertissement) ».
    `GedNavigator.jsx::checkOut` et `::toggleVerrouAvertissement`.
11. **Deux règles de lecture différentes** : armoires et dossiers pour tout compte interne (`IsAnyRole`), documents
    seulement avec un droit du module (`LectureDuModule`). Avec le point 4, un rôle sans droit GED verrait des dossiers
    « vides » (déduction, non jouée). `B/ged/views.py::FolderViewSet.get_permissions` et `::DocumentViewSet.get_permissions`.
12. **Aucun partage manuel vers le portail client** : seuls les documents de chantier sont partagés, par le code.
    `B/ged/services.py::partager_document_avec_client_portail` (appelé seulement par `B/documents/builders.py`).
13. **Documents d'un client éparpillés** entre pièces jointes des fiches, « Documents clients » (ventes), « Chantiers »,
    « Signés » et « Portail client ». `B/ged/services.py::CABINET_ROUTAGES_DEFAUT`, `B/documents/builders.py::GED_CABINET_CHANTIERS`,
    `B/portail/receivers.py` (`cabinet_nom='Portail client'`).
14. **Barre d'actions du dossier sans retour à la ligne** : 5 boutons avec texte dans un `flex` sans `flex-wrap`, risque de
    débordement sur téléphone (non joué). `GedNavigator.jsx::GedNavigator` (bloc `ml-auto flex items-center gap-1`).
15. **Fonctions d'API sans écran** (`F/api/gedApi.js`) : `createModeleDocument`, `rendreModele`, `updatePolitiqueRetention`,
    `dossierPreuveArchivage`, `verifierIntegriteArchives`, `getQuotaStockage`, `setQuotaStockage`, `updateTag`,
    `getTagDocuments`, `getSignatairesDemande`, `getTypesChampSignature`, `updateAcl`, `getDepotsPublics`, `getDescendants`.
    Exemple : on ne peut ni créer un modèle, ni renommer un tag, ni régler le quota.

## Non lu

- Aucun écran joué, aucun test lancé, aucune capture. Le rendu téléphone est déduit du code.
- `ListShell`, `DataTable`, `FileUpload` et le CSS (`m-hide`, `data-label`).
- La plus grande partie de `ged/services.py`, `ged/views.py`, `ged/models.py`, `ged/selectors.py`, `ged/serializers.py`,
  `ged/tasks.py` ; les règles d'accès détaillées des 25 ressources groupées.
- `documents/builders.py`, `contrats/`, `views_contrats.py` (seulement les classes et permissions).
- Le corps des écrans avancés (lus par titres, onglets et appels), `GedDocumentInsights.jsx`, la première moitié de
  `PublicSignaturePage.jsx`, le contenu des tests.
- Les écrans du portail côté client, `DocumentsDuChantier.jsx`, `ChantierPhotos.jsx`, l'éditeur d'actes.
- Concordance entre les boutons masqués à l'écran (`ged_gerer`) et le refus serveur (`IsResponsableOrAdmin`).
