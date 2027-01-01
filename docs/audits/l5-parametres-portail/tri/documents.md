# Documents : tri des tâches (L5, 01/01/2027)

**Sources** : `S R..` = `recherche/documents-SYNTHESE.md` ; `E0 D../C..` = `etape0/documents/constats.md` ; `V` =
`etape0/verification-code.md` et `verification-code-roles.md` ; `Inv n` = incohérence n de l'inventaire ; `Plan` = plan ouvert.

**Classes** (`.claude/skills/go-deep/L5.md` § 3, étape 1) : A déjà prouvé par un test nommé ; B à voir à l'écran ; C test serveur
à écrire ; D défaut réel ; E texte de tâche périmé ; F donnée manquante ; G tâche parapluie ; H attend une décision du
fondateur ; I demande une vraie personne, un vrai téléphone ou des données de production ; J bloquée par un service extérieur.
Ces classes sont écrites pour des tâches déjà ouvertes. Pour un travail neuf, **notre lecture** : D = l'écran ne fait pas ce qui
est exigé, constaté à l'écran ou au code. Les tests cités en A ont été lus (noms), **pas exécutés** : un `verificateur-leger`
doit confirmer. Une H devient C ou D dès la réponse (« → »).

Chemins abrégés : `ged/` = `backend/django_core/apps/ged/` ; `GedNav` = `frontend/src/features/ged/GedNavigator.jsx` ;
`adv/` = `frontend/src/features/ged/advanced/` ; `public/` = `frontend/src/pages/ged/` ; `AttP` =
`frontend/src/components/AttachmentsPanel.jsx` ; `Photos` = `frontend/src/pages/installations/ChantierPhotos.jsx`.

## Sécurité et pertes (en tête)

**Point contesté.** « La liste des liens de partage est lisible par tout rôle **avec son jeton** » n'est plus vrai au code :
`ged/serializers.py` retire `token` et `public_url` hors auteur et direction (ADOC6, coché), la liste est filtrée par document
visible, et `ged/tests/test_adoc_partages_publics.py::test_jeton_masque` le couvre. Reste un écart plus petit (DT-02).

| id | travail (observable) | source | fait quand | fichiers probables | taille | classe | lot |
|---|---|---|---|---|---|---|---|
| DT-01 | Le jeton et l'adresse d'un partage ne sont montrés qu'à son auteur et à la direction. | V (contesté) | `test_jeton_masque` vert | `ged/serializers.py` (rien à changer) | S | A | aucun (à confirmer) |
| DT-02 | Un compte sans le droit du module Documents ne peut plus lister les partages (noms de documents, échéances). | V, Inv 11 | compte sans droit : `GET /ged/partages/` rend 403 ; DT-01 reste vert | `ged/views.py` (`PartageGedViewSet.get_permissions`), tests | S | D | L1 |
| DT-03 | Tout nouveau lien de dépôt porte une date de fin, montrée avant la création. | V, E0 D14, S R22 | créer sans rien régler : une date s'affiche ; après elle la page publique refuse | `ged/services.py` (`create_depot_public`), `GedNav` | S | H (déc. 4) → D | L1 |
| DT-04 | Une liste « Liens ouverts » montre partages et dépôts, et chacun peut être coupé. | V, E0 D14, D12, S R22, Inv 7 | un lien de dépôt créé y apparaît ; coupé, la page publique dit qu'il n'est plus valable | nouvel écran `adv/`, `frontend/src/api/gedApi.js`, `module.config.jsx` | M | D | L1 |
| DT-05 | La mise à la corbeille demande une confirmation ou offre « Annuler ». | V, E0 D22 | un seul clic ne fait plus disparaître sans retour | `GedNav` | S | D | L1 |
| DT-06 | La personne qui a mis un document à la corbeille peut le reprendre depuis l'écran. | V, E0 D22 | un commercial annule sa suppression et retrouve le document dans son dossier | `GedNav`, `features/ged/module.config.jsx` | S | D | L1 |
| DT-07 | Une facture de vente ou un justificatif de dépense de la GED ne peut pas être supprimé définitivement, et l'écran dit pourquoi. | V, S R32 | purge d'une facture d'essai : refus expliqué ; test serveur | `ged/models.py`, `ged/receivers.py`, `ged/views.py`, `adv/CorbeillePage.jsx` | M | D | L2 |
| DT-08 | Une pièce jointe retirée d'une fiche (lead, client) va à la corbeille et se restaure. | S R33, V | supprimer puis restaurer : la pièce revient sur sa fiche | `apps/records/views.py`, `models.py`, `services.py`, `AttP` | M | D | L2 |
| DT-09 | Commercial et technicien ne créent plus de dossier dans les armoires tenues par l'ERP (« Documents clients »). | E0 D5 | refus 403 et boutons absents pour ces rôles ; les autres armoires inchangées | `ged/views.py` (`FolderViewSet`), `GedNav` | S | D | L2 |
| DT-10 | Dossiers et armoires suivent la même règle de lecture que les documents. | Inv 11 | compte sans droit : ni armoire ni dossier rendus ; test serveur | `ged/views.py` | S | D | L2 |
| DT-11 | La GED garde ses restaurations et ses versions : restaurer rend le document actif, redéposer crée une v2. | S R33, R34 | `test_corbeille.py::test_restaurer_clears_soft_delete` et `test_adoc_nouvelle_version.py::test_multipart_cree_v2` verts | aucun | S | A | aucun (à confirmer) |

## Réparer le partage et les pages publiques

| id | travail | source | fait quand | fichiers probables | taille | classe | lot |
|---|---|---|---|---|---|---|---|
| DT-12 | « Partager » est sur le document : une fenêtre crée le lien, montre l'adresse entière et la copie. | S R21, E0 D12, D4, Inv 1-2 | 3 gestes au plus ; collée en fenêtre privée, l'adresse ouvre le document | nouveau `features/ged/PartageDialog.jsx`, `GedNav`, `adv/RetentionPage.jsx`, `ged/serializers.py` | M | D | L3 |
| DT-13 | Tout lien de partage a une date de fin au départ, visible et modifiable. | S R22, E0 D12 | créer sans rien régler : la date s'affiche ; échu, la page le dit | `ged/services.py` (`create_partage`), fenêtre de DT-12 | S | H (déc. 4) → D | L3 |
| DT-14 | La ligne d'un document offre Télécharger et Lier ; « Extraire », « Extraire l'OCR » et « Verrouiller » ne se confondent plus. | E0 D4, Inv 9-10 | deux actions visibles au plus, le reste sous « … » avec des libellés distincts | `GedNav` | S | D | L3 |
| DT-15 | L'aperçu d'un PDF s'affiche dans la fenêtre d'aperçu. | E0 D1 | PDF lisible sur l'instrument ; à rejouer sur l'instance réelle | `ged/views.py` (`apercu`, en-tête de cadre) | S | D | L3 |
| DT-16 | La page publique d'un partage montre la société, le nom du document, la date de fin et « Télécharger ». | E0 D13 | le client lit qui envoie quoi avant d'ouvrir ; aucun prix d'achat | `public/PublicPartagePage.jsx`, `ged/views.py`, `ged/urls.py` | M | D | L4 |
| DT-17 | Sur les trois pages publiques, une panne réseau dit « Connexion impossible » avec « Réessayer ». | E0 C1, S R07 | API coupée puis rétablie : le bouton recharge, le lien n'est pas dit mort | `public/Public{Partage,Depot,Signature}Page.jsx` | S | D | L4 |
| DT-18 | Le message passager ne recouvre plus le contenu d'une page publique au téléphone. | E0 C2 | à 390 px, titre et champ restent lisibles ; croix touchable | pages publiques, notificateur de `frontend/src` | S | D | L4 |
| DT-19 | La page de dépôt dit qui demande, quels formats et quelle taille, refuse avant l'envoi, une seule erreur en français. | S R13, E0 D15, Inv 8 | un `.docx` est refusé avant envoi avec la raison, une fois | `public/PublicDepotPage.jsx`, `ged/views.py` | M | D | L4 |

## Bibliothèque fiable

| id | travail | source | fait quand | fichiers probables | taille | classe | lot |
|---|---|---|---|---|---|---|---|
| DT-20 | Quatre états distincts : chargement, vide, erreur, « pas le droit » ; une panne ne dit jamais « dossier vide ». | S R07, E0 D16 | `documents/**` en 500 : « Chargement impossible » et « Réessayer » | `GedNav` | M | D | L5 |
| DT-21 | « Réessayer » recharge, armoires comprises. | E0 D17, Inv 5 | après rétablissement, un clic suffit | `GedNav` | S | D | L5 |
| DT-22 | Un morceau du nom de fichier suffit à trouver un document. | E0 D3 | « Benzorgati » et « fact » trouvent `..._facture_Benzorgati_2027.pdf` | `ged/selectors.py` (`search_documents`), tests | M | D | L5 |
| DT-23 | À 390 px, `/ged` ne déborde pas et toutes les actions sont atteignables. | E0 D2, S R17 | largeur du contenu égale à celle de l'écran, dossier ouvert compris | `GedNav` | S | D | L5 |
| DT-24 | `/ged?document=<id>` ouvre le dossier et l'aperçu du document. | E0 D18, Inv 6 | l'adresse collée montre ce document | `public/DocumentsPage.jsx`, `GedNav` | S | D | L5 |
| DT-25 | « Détails » est en français (« Nouvelle version », « Historique »). | E0 D7 | aucun code ni mot anglais à l'écran | `features/ged/GedDocumentInsights.jsx` | S | D | L6 |
| DT-26 | Un nom long montre début et fin ; la limite de fichier est écrite une fois. | S R14, E0 D10 | deux fichiers au même début restent distincts | `AttP`, `GedNav` | S | D | L6 |

## Photos de chantier et envoi depuis le téléphone

| id | travail | source | fait quand | fichiers probables | taille | classe | lot |
|---|---|---|---|---|---|---|---|
| DT-27 | Toucher une photo l'affiche en grand dans l'écran, avec une croix ; Échap ne ferme que la photo. | E0 D19 | à 390 et 1440 px l'image est visible ; la fiche reste ouverte | `Photos` | S | D | L7 |
| DT-28 | Les compteurs de phase concordent et les étiquettes sont entières, avec date et auteur sous la photo. | E0 D20, S R20 | une phase qui a des photos n'est pas « À compléter » sans raison | `Photos` | S | D | L7 |
| DT-29 | Celui qui a ajouté une photo ou un fichier peut retirer le sien. | E0 D21 | le technicien retire sa photo, pas celle d'un autre ; test serveur | `apps/records/views.py`, `Photos`, `AttP` | S | D | L7 |
| DT-30 | Au téléphone, le volet de pièces d'un lead, client ou chantier montre « Photo » et « Fichier ». | S R08 | « Photo » ouvre l'appareil et la photo apparaît dans le volet | `AttP` | S | D | L7 |
| DT-31 | Dans la GED et sur la page de dépôt, plusieurs fichiers partent avec un état chacun et un compte « 3 sur 5 ». | S R09 | cinq fichiers dont un refusé : quatre arrivent, le cinquième dit pourquoi | `GedNav`, `public/PublicDepotPage.jsx` | M | D | L8 |
| DT-32 | Un envoi raté reste affiché avec « Réessayer », sans rechoisir le fichier. | S R10 | réseau coupé puis rétabli : les trois photos partent | `AttP` | M | D | L8 |
| DT-33 | Pendant un envoi, l'écran dit « Gardez cette page ouverte ». | S R11 | le message apparaît puis disparaît | `AttP` | S | D | L8 |
| DT-34 | Une photo HEIC ou prise en portrait est acceptée et s'affiche à l'endroit. | S R12 | essai sur un vrai iPhone et un Android | `AttP`, `apps/records` | M | I | L12 |

## La vue « Pièces »

| id | travail | source | fait quand | fichiers probables | taille | classe | lot |
|---|---|---|---|---|---|---|---|
| DT-35 | Le serveur rend en une liste les pièces d'un client (jointes et GED, devis, factures et chantiers compris), selon les droits. | S R01, R03, Inv 13 | test : facture classée et photo de chantier présentes ; rien d'une autre société | `ged/selectors.py`, `apps/records/selectors.py` | L | H (déc. 2) → D | L9 |
| DT-36 | La fiche client a un volet « Pièces » avec type, origine, auteur, date. | S R01, R16 | les deux sources visibles avec « vient de… » | nouveau composant, fiche client | M | H (déc. 2) → D | L9 |
| DT-37 | On relie un document à une fiche par son nom ; « Retirer de la fiche » n'est pas « Supprimer ». | S R02, E0 D11, Inv 3 | lier un PDF à un chantier sans numéro ; retiré, il reste dans la GED | `adv/TagsPage.jsx` (`LienDialog`), `ged/services.py`, volet | M | D | L10 |
| DT-38 | Le même volet est sur le lead et le chantier, atteignable dès l'ouverture au téléphone. | S R01, E0 D9 | à 390 px, « Pièces » visible sans défilement | `frontend/src/features/crm/workspace/ContextRail.jsx`, fiche chantier | M | H (déc. 2) → D | L10 |
| DT-39 | La recherche de la bibliothèque trouve aussi les pièces jointes des fiches, selon les droits. | S R05, E0 D8 | le nom d'un client ramène sa facture et la photo de son lead | `ged/selectors.py`, `apps/records/selectors.py`, `features/ged/GedSearch.jsx` | M | H (déc. 2) → D | L10 |
| DT-40 | Rôles de terrain : qui ajoute, voit et partage depuis une fiche. | S décision 5 | test serveur par rôle | `ged/views.py`, `apps/records/views.py` | M | H (déc. 5) → D | L10 |

## Menu et liste

| id | travail | source | fait quand | fichiers probables | taille | classe | lot |
|---|---|---|---|---|---|---|---|
| DT-41 | Le menu Documents n'a plus que trois ou quatre entrées ; aucune donnée ni modèle effacé. | S R39 | comptes identiques avant et après ; les écrans retirés restent dans le code | `features/ged/module.config.jsx` | S | H (déc. 1) → D | L11 |
| DT-42 | Recherche à trois puces Client, Type, Date et « Tout effacer ». | S R05 | les puces se cumulent | `features/ged/GedSearch.jsx`, `ged/selectors.py` | M | D | L11 |
| DT-43 | Sans résultat, les mots restent et l'écran propose d'enlever un filtre ou de parcourir. | S R06 | « zzz » : message et suite possible, à voir après DT-42 | `features/ged/GedSearch.jsx` | S | B | L11 |
| DT-44 | La liste montre type, nom, client, date, auteur sur des colonnes lisibles. | S R16, E0 D6 | à 1440 px le nom tient sur une ligne | `GedNav` | M | D | L11 |
| DT-45 | L'aperçu s'ouvre à côté de la liste, avec suivant, précédent et Échap. | S R19 | dix documents aux flèches sans refermer | `GedNav` | M | D | L11 bis |
| DT-46 | Vignettes pour les photos seulement ; les PDF gardent une icône. | S R18 | un dossier de factures sans vignettes grises | `GedNav` | S | B | L11 bis |
| DT-47 | L'arbre des dossiers reste visible ; un document connu s'atteint sans rien taper. | S R04 | vu à l'écran après la refonte | `GedNav` | S | B | L11 bis |
| DT-48 | Ouvrir, déplacer (« Déplacer vers… ») et supprimer au clavier ; cibles de 24 px ; envois annoncés. | S R38 | parcours rejoué sans souris | `GedNav`, `AttP` | M | B | L11 bis |

## Différenciantes, une à la fois

| id | travail | source | fait quand | fichiers probables | taille | classe | lot |
|---|---|---|---|---|---|---|---|
| DT-49 | Un chantier montre ses pièces attendues, « 4 sur 6 », les manquantes nommées, sans bloquer. | S R27 | chantier d'essai incomplet : le manque est nommé, il avance | volet « Pièces », `ged/models.py` (listes par type) | M | H (déc. 3) → D | L12 |
| DT-50 | « Demander une pièce » depuis la fiche : ligne attendue, échéance, lien de dépôt, ligne soldée à la réception. | S R26 | « attendue » passe à « reçue » | volet, `ged/services.py`, `adv/ChecklistPage.jsx` | M | D | L13 |
| DT-51 | Le document partagé montre « ouvert le… », sans alerte. | S R25 | la date apparaît après ouverture ; aucune notification | `ged/models.py` (champ neuf), `ged/views.py` | S | D | L13 |
| DT-52 | Plusieurs pièces cochées partent dans un seul lien avec « Tout télécharger ». | S R24 | quatre cochées, quatre reçues | `ged/models.py`, `ged/views.py`, pages | L | D | L14 |
| DT-53 | Le dossier de remise (bouton déjà sur le chantier) permet d'écarter une pièce ; aucun prix d'achat ni marge. | S R28 | pièce décochée absente ; chaque page relue | `apps/documents/views.py`, `builders.py`, `frontend/src/pages/installations/InstallationDetail.jsx` | M | D | L14 |
| DT-54 | Un document sans fiche est dans « À classer » avec trois fiches proposées au plus. | S R36 | un clic le relie et il en sort | `ged/selectors.py`, écran neuf | L | D | L15 |
| DT-55 | Déposer un fichier identique à un **autre** document visible prévient « déjà là, sur… ». | S R35 | l'avis nomme l'endroit, jamais sans le droit (aujourd'hui la réutilisation est bornée au même document) | `ged/views.py`, `ged/services.py` | S | D | L15 |
| DT-56 | Au dépôt, un nom court est proposé et reste modifiable. | S R15 | `IMG_1234` proposé sous un nom parlant, ancien nom lisible | `AttP`, `GedNav` | S | D | L15 |
| DT-57 | Les pages publiques se lisent en arabe, noms et chiffres dans le bon ordre. | S R37 | `facture-12.pdf` bien lu en arabe ; texte relu par un arabophone | `public/` | M | D | L16 |
| DT-58 | « Envoyer » ouvre la feuille de partage du téléphone avec le fichier. | S R23 | un PDF arrive en fichier dans WhatsApp, vrais appareils | `features/ged/`, `AttP` | S | I | L17 |
| DT-59 | Sur Android, l'ERP installé apparaît dans « Partager ». | S R30 | une photo WhatsApp arrive sur la fiche choisie | manifeste web, écran de choix | M | H (déc. 7) puis I | L17 |
| DT-60 | Suivi des échéances de garanties et d'attestations. | S décision 8 | selon la réponse | à définir | L | H (déc. 8) | non planifié |

## Tâche de plan déjà ouverte

| id | travail | source | fait quand | fichiers probables | taille | classe | lot |
|---|---|---|---|---|---|---|---|
| ADOC170 | Acceptation en direct unique du groupe ADOC (scénarios S-A à S-F). | Plan `PLAN_AUDIT_DOCUMENTS.md` | trace Playwright, captures et JSON des sondes au DONE LOG | `docs/plans/PLAN_AUDIT_DOCUMENTS.md` | M | E | à part (orchestrateur, Docker) |

Lecture clause par clause : la marque `[BLOCKED]` attend ADOC71/73/126, 120/146, 74, 75/148 ; tous sont cochés dans les plans de
cette copie de travail (présence sur `origin/main` non vérifiée). « avant le merge » est sans doute dépassé. À amender (retirer
le blocage, dire « rejouer sur main »), puis la tâche est de classe B.

Autres lignes non cochées trouvées hors plan (`docs/rapport-orphelines.md`, DRAFT165-64 à 70) : brouillons, non reprises ; DT-55
recoupe le doublon d'empreinte.

## Lots, dans l'ordre

Au départ : poser à Reda les décisions 1 à 8 en un seul lot (la 4 et la 2 débloquent L1 et L9). Cinq tâches au plus par lot.

1. **L1** liens et corbeille : DT-02, 03, 04, 05, 06.
2. **L2** garde et droits : DT-07, 08, 09, 10.
3. **L3** partager depuis le document : DT-12, 13, 14, 15.
4. **L4** pages publiques : DT-16, 17, 18, 19.
5. **L5** bibliothèque fiable : DT-20, 21, 22, 23, 24.
6. **L6** finitions : DT-25, 26.
7. **L7** chantier au téléphone : DT-27, 28, 29, 30.
8. **L8** envoi sans perte : DT-31, 32, 33.
9. **L9** vue « Pièces » client : DT-35, 36.
10. **L10** lead, chantier, lien par nom, droits : DT-37, 38, 39, 40.
11. **L11** menu et liste (avec maquettes des états) : DT-41, 42, 43, 44 ; **L11 bis** : DT-45, 46, 47, 48.
12. **L12 à L17** : différenciantes, une à la fois, en regardant si elles servent (DT-34 et 49 à 59).

ADOC170 : hors lots, dès que la pile locale est disponible. DT-01 et DT-11 : confirmation seule.

## Contraintes (pas de tâche)

- S R29 : aucun texte ne promet « Partager vers TAQINOR » sur iPhone.
- S R31 : un média reçu par l'API WhatsApp devrait être copié à la réception (aucun affichage de média reçu aujourd'hui).

## Rejeté, et pourquoi

| Proposition | Pourquoi |
|---|---|
| R40 étiquettes et champs obligatoires au dépôt | besoin anecdotique, 0 étiquette en production |
| R41 recherche « par le sens », assistant | change peu les habitudes, index vide |
| R42 bloquer un chantier à pièce manquante | aucun effet mesuré ; la décision 3 permet de choisir l'inverse |
| R43 tous les documents hors connexion | les voix parlent d'ouvrir et d'envoyer ; R10 couvre la perte |
| R44 glisser un fichier au téléphone | un bouton suffit ; le glisser reste à l'ordinateur |
| R45 adresse e-mail par dossier, enregistrement automatique WhatsApp | aucun besoin montré (l'alias e-mail d'ADOC26 existe déjà : ne pas l'étendre) |
| Tout déplacer dans la GED | les preuves demandent de tout voir sur la fiche, pas de tout stocker au même endroit (sous réserve de la décision 2) |

## Décisions à demander au fondateur

Les décisions déjà prises (`ged-organisation-2311.md`, `decisions-audit-1111.md`, D-ADOC-1 à 4) ne sont pas reposées.

| n | question | options | recommandé, et pourquoi | maquette |
|---|---|---|---|---|
| 1 | Que faire des écrans et modèles vides (35 sur 46) ? | a cacher, données et code gardés ; b retirer du code ; c garder | **a** : réversible, et l'usage dit qu'ils ne servent pas | Documents-Liens, Documents-Accueil (menu) |
| 2 | Un système de fichiers ou deux ? | a une vue commune ; b tout déplacer dans la GED | **a** : répond au besoin sans rien déplacer | Documents-FichePieces |
| 3 | Une pièce manque sur un chantier : que fait l'ERP, et **quelles pièces** attend-il par type de chantier ? | a prévenir ; b bloquer ; c bloquer sauf accord d'un responsable | **a** : aucun effet du blocage n'est mesuré ; la liste montrée est un exemple | Documents-FichePieces, Documents-TelChantier |
| 4 | Durée d'un lien de partage (et de dépôt) ? | a 7 jours ; b 30 jours ; c sans fin | **b**, visible et modifiable : un lien sans fin est le risque constaté, 7 jours est court pour un client | Documents-Partage, Documents-Liens |
| 5 | Qui ajoute, voit et partage depuis le terrain ? | a tout rôle qui voit la fiche ajoute, les responsables partagent ; b tout le monde fait les deux ; c comme aujourd'hui | **a** : le terrain dépose, la sortie vers le client reste tenue | Documents-TelChantier |
| 6 | Vue des photos de chantier ? | a grille avant / pendant / après ; b fil par date ; c les deux | **a**, avec date et auteur sous chaque photo : elle existe, rien ne départage ; c si la recherche par date manque | Documents-TelChantier (vignettes seulement, grille non redessinée) |
| 7 | Du WhatsApp vers la fiche ; et quels téléphones a l'équipe ? | a ouvrir la fiche et choisir le fichier ; b « Partager » Android en plus ; c API d'entreprise | **a** : marche partout ; b seulement si l'équipe est sur Android | Documents-TelChantier |
| 8 | Suivre les échéances de garanties et attestations ? | a maintenant ; b plus tard | **b** : durées légales à demander au comptable | aucune |

## À transmettre (hors périmètre, sans tâche)

- Approbations : demande sans approbateur désigné décidable par tout compte interne (`reporting/approbations.py`, V). ADOC14, coché,
  lie la GED à l'approbateur désigné : à revérifier côté Reporting, non contrôlé ici.
- Ventes : PDF de devis et liens de proposition. SAV : pièces des tickets. Reporting : notifications et boîte d'approbation.
- Commentaire périmé dans `ged/views.py` (lignes 106-108) : à corriger au passage d'un lot qui touche le fichier.

## À essayer sur appareil avant d'écrire la tâche (classe I)

PDF de plusieurs pages (aperçu et page de signature) sur iPhone et Android ; feuille de partage vers WhatsApp ; ce que voit le
destinataire ; cible de partage Android ; Raccourci iPhone ; HEIC et portrait ; cinq photos avec écran éteint et réseau faible.
