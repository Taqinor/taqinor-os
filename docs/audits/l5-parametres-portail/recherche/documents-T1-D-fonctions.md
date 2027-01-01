# Documents, tour 1, lane `D-fonctions` (recherche web du 01/01/2027)

Question : qu'offrent les meilleurs outils de gestion de documents, généralistes et intégrés à un logiciel de gestion ou
de chantier ?

Limites à lire avant d'utiliser : les pages ont été lues par WebFetch, qui rend un **résumé extrait par un petit modèle**.
Les citations courtes viennent de cet extrait ; le recontrôle doit les rouvrir. Budget : 28 recherches, environ 30 pages
ouvertes avec contenu (dont 4 très pauvres).

## Sources ouvertes

Étude approfondie (4 familles)
- Odoo Documents (ERP) : https://www.odoo.com/documentation/19.0/applications/productivity/documents.html (en entier, 2 lectures) ; https://www.odoo.com/documentation/17.0/applications/productivity/documents.html
- OneDrive / SharePoint : https://support.microsoft.com/en-us/onedrive/share-files-and-folders-in-microsoft-onedrive ; https://support.microsoft.com/en-us/onedrive/create-a-file-request ; https://techcommunity.microsoft.com/t5/sharepoint/tagging-in-sharepoint-online/m-p/3907504 (fil, 3 réponses lues sur 5)
- Google Drive : https://support.google.com/drive/answer/2375114?hl=en&co=GENIE.Platform%3DDesktop ; https://support.google.com/drive/answer/3145835?hl=en&co=GENIE.Platform%3DAndroid ; https://support.google.com/drive/answer/2375012?hl=en&co=GENIE.Platform%3DAndroid ; https://workspaceupdates.googleblog.com/2023/11/updates-to-google-drive-scanner-on-android-and-ios.html
- Outils de chantier : https://help.getjobber.com/hc/en-us/articles/39800675084439 ; https://help.servicetitan.com/how-to/add-media-to-a-job-and-mark-photos-in-the-servicetitan-mobile-app ; https://support.jobnimbus.com/how-do-i-upload-document-files-to-a-contact-or-job-through-the-mobile-app ; https://buildertrend.com/help-article/files-on-mobile/ ; https://companycam.com/blog/companycam-features-you-need-to-succeed ; https://companycam.com/resources/blog/construction-photo-documentation-software-what-to-look-for-and-why-it-matters

Survol
- https://help.dropbox.com/share/create-file-request ; https://www.dropbox.com/features/productivity/document-scanner
- https://support.box.com/hc/en-us/articles/360045304813-Using-File-Request-to-get-Content-from-Anyone
- https://axonaut.com/aide/optimisez-gestion-commerciale/ajouter-mes-documents-de-gestion ; https://axonaut.com/en/help/quotes/client-portal-and-quote-signature/how-the-client-portal-works
- https://www.obat.fr/mobile/ (100 000 premiers caractères)
- https://www.fieldwire.com/blog/construction-photo-management-software/ ; https://www.timemark.com/blog/the-solar-installers-photo-documentation-guide
- https://github.com/paperless-ngx/paperless-ngx/discussions/6978
- https://www.ffbatiment.fr/gestion-entreprise/organiser-mon-chantier/suivi-de-chantier/dossier/mieux-communiquer-avec-le-chantier-grace-aux-messageries-instantanees

Ouvertes mais pauvres (ne fondent rien) : https://github.com/paperless-ngx/paperless-ngx (renvoie à la doc) ;
https://empower.m-files.com/content/ssp-what-is-m-files (une définition) ;
https://empower.m-files.com/collections/creating-and-managing-views (sommaire) ; le PDF
https://is.biu.ac.il/files/is/The%20use%20of%20attention%20resources%20in%20navigation%20versus%20search.pdf (illisible).

## Sources refusées

| Site | Réponse |
|---|---|
| g2.com | 403 (M-Files, puis CompanyCam) |
| capterra.com | 403 |
| cris.openu.ac.il | 403 |
| docs.paperless-ngx.com | ne se résout pas |
| help.companycam.com | ne se résout pas (3 adresses demandées dans le même lot) |
| help.fieldwire.com | ne se résout pas |
| help.zoho.com | ne se résout pas |
| help.sellsy.com | ne se résout pas |
| www.getjobber.com, productupdates.getjobber.com | ne se résolvent pas |
| www.procore.com, support.procore.com | ne se résolvent pas |
| www.cmswire.com, www.dropboxforum.com, www.tau.ac.il, tensoria.fr | ne se résolvent pas |

Pages absentes (404) : une adresse d'aide support.jobnimbus.com, une adresse support.google.com.

Deux écarts à la règle « jamais retenté », à signaler : (1) g2.com a été demandé une seconde fois, sur une autre page,
après son premier 403 (refusé de nouveau) ; (2) une autre page de support.procore.com a été demandée après l'échec de
résolution et s'est ouverte (note de version de 2018). **Elle n'est utilisée dans aucun point ci-dessous.**

## Produits étudiés : à garder / à éviter

### Odoo Documents (référence « dans un ERP »)
| | Fonction | Problème résolu pour une petite équipe |
|---|---|---|
| À garder | Classement automatique des pièces produites par les autres applications, activé d'office | Personne ne range les factures à la main |
| À garder | « Demander » une pièce : un emplacement vide reste dans le dossier avec échéance et relance | On voit ce qui manque au lieu de s'en souvenir |
| À garder | Partager, copier le lien et verrouiller sur le fichier lui-même ; corbeille 30 jours ; versions ; scinder et fusionner des PDF | Les gestes courants sans changer d'écran |
| À garder | Adresse e-mail par dossier | Une pièce reçue par mail arrive classée |
| À éviter | Changer le dossier ou les étiquettes d'une règle n'agit que sur les nouveaux fichiers | L'historique reste mal rangé |
| À éviter | Réglages avancés liés à d'autres modules (Studio, IA) ou au mode développeur | Une petite équipe ne les activera pas |

### OneDrive / SharePoint
| | Fonction | Problème résolu |
|---|---|---|
| À garder | Un panneau « Partager » unique : qui a accès, copier le lien, tout retirer | « Qui peut voir ce fichier ? » |
| À garder | Demande de fichiers : l'envoyeur n'a pas de compte et ne voit pas le dossier ; nom ajouté en préfixe ; e-mail à l'arrivée | Collecter des pièces d'un client sans messagerie |
| À éviter | Deux sortes de liens (le principal n'a ni expiration ni mot de passe, les autres oui) | Incompréhensible sans formation |
| À éviter | Métadonnées obligatoires mal appliquées (fil : les gens les sautent, ou des fichiers restent invisibles) | Le classement se vide de son sens |

### Google Drive
| | Fonction | Problème résolu |
|---|---|---|
| À garder | Puces de filtre Type, Personnes, Date modifiée, cumulables avec le texte ; recherche dans le contenu | Retrouver sans connaître le dossier |
| À garder | Scan depuis le téléphone : capture automatique, ajout de pages, titre proposé, choix du dossier au moment d'enregistrer | Une pièce papier classée en un seul parcours |
| À garder | Raccourci d'écran d'accueil qui numérise droit dans un dossier | Le terrain n'a rien à chercher |
| À éviter | Titre proposé réservé aux États-Unis ; hors ligne fichier par fichier sur Android (dossier non décrit) | Ne pas compter dessus au Maroc ni sur un toit |

### Outils de chantier et de services (Jobber, ServiceTitan, JobNimbus, Buildertrend, CompanyCam)
| | Fonction | Problème résolu |
|---|---|---|
| À garder | Un onglet « Fichiers et médias » sur la fiche client qui agrège tout ce qui a été joint ailleurs (notes, listes de contrôle, factures), avec filtres Bien, Source, Type, Date (Jobber) | Les pièces d'un client ne sont plus éparpillées |
| À garder | « Partager vers » l'application depuis le téléphone, puis choisir client ou chantier et catégorie (JobNimbus) | Faire sortir les pièces de la messagerie |
| À garder | Déposer au plus près du contexte (tâche, journal, rendez-vous) et retrouver dans la bibliothèque (Buildertrend, ServiceTitan) | Pas de classement séparé à faire |
| À garder | Annotation qui crée une copie et garde l'original (ServiceTitan) | La preuve reste intacte |
| À garder | Liens galerie ou rapport consultables sans compte, désactivables (CompanyCam, **résumé**) | Montrer l'avancement au client |
| À éviter | Ajout bloqué après clôture du chantier sans permission spéciale (ServiceTitan) | Les photos tardives (SAV, réserves) se perdent |
| À éviter | Dossiers cloisonnés par type de fichier et par chantier (Buildertrend) | Même chantier, plusieurs endroits |
| À éviter | Lieu de prise de vue visible par les destinataires (Jobber le signale) | Donnée exposée au client sans le vouloir |

## Points de donnée

« s.d. » = sans date sur la page, lue le 01/01/2027.

| n° | axe | produit | ce qui est dit | rôle de l'auteur | URL | date | page lue ou résumé |
|---|---|---|---|---|---|---|---|
| 1 | F | Odoo 19 | Classement automatique par application, « enabled by default for each app upon installation » | éditeur (aide) | odoo 19.0 documents | s.d. | lue |
| 2 | F | Odoo 19 | Demande de pièce : un emplacement reste dans le dossier jusqu'au dépôt | éditeur (aide) | odoo 19.0 | s.d. | lue |
| 3 | F | Odoo 17 | Demande avec échéance, étiquettes, message, relance par e-mail | éditeur (aide) | odoo 17.0 | s.d. | lue |
| 4 | F | Odoo 19 | Corbeille : « remain there for 30 days before being permanently deleted » ; délai réglable | éditeur (aide) | odoo 19.0 | s.d. | lue |
| 5 | F | Odoo 19 | Versions, verrou, raccourci dans un autre dossier, scinder et fusionner des PDF | éditeur (aide) | odoo 19.0 | s.d. | lue |
| 6 | F | Odoo 19 | Alias e-mail par dossier (domaine propre requis) ; activité ou étiquettes posées d'office | éditeur (aide) | odoo 19.0 | s.d. | lue |
| 7 | S | Odoo 19 | Un changement de dossier ou d'étiquettes de classement n'agit que sur les nouveaux fichiers | éditeur (aide) | odoo 19.0 | s.d. | lue |
| 8 | F | Odoo 17 | Lien nommé avec date de validité, liste des liens, suppression qui coupe l'accès | éditeur (aide) | odoo 17.0 | s.d. | lue |
| 9 | S | OneDrive | Lien principal sans expiration ni mot de passe ; liens supplémentaires avec ; « Remove access » retire tout | éditeur (aide) | support.microsoft.com share | s.d. | lue |
| 10 | F | OneDrive | « Anyone with the file request link can send you a file; they don't need to have OneDrive. » | éditeur (aide) | support.microsoft.com file request | s.d. | lue |
| 11 | F | OneDrive | Nom de l'envoyeur en préfixe (non vérifié), e-mail à chaque dépôt, lien supprimable | éditeur (aide) | idem | s.d. | lue |
| 12 | F | Dropbox | Demande avec dossier cible, fermeture et réouverture, mot de passe ; échéance selon l'offre | éditeur (aide) | help.dropbox.com | s.d. | lue |
| 13 | F | Box | Demande avec champs (description, métadonnées obligatoires par défaut) et date d'expiration | éditeur (aide) | support.box.com | s.d. | lue |
| 14 | F | Drive | Puces « Type, People, Modified » cumulables avec le texte ; recherche par nom ou contenu | éditeur (aide) | support.google.com 2375114 | s.d. | lue |
| 15 | S | Drive | Scan : capture auto, nettoyage, titre proposé, « Location » pour le dossier, « Add » pour d'autres pages | éditeur (aide) | support.google.com 3145835 | s.d. | lue |
| 16 | S | Drive | Titres proposés par apprentissage automatique : seulement aux États-Unis | éditeur (annonce) | workspaceupdates | 28/11/2023 | lue |
| 17 | F | Drive | Hors ligne fichier par fichier sur Android ; dossiers non mentionnés | éditeur (aide) | support.google.com 2375012 | s.d. | lue |
| 18 | F | Dropbox | Scan mobile multipage en PDF, gratuit ; OCR réservé aux offres Standard et plus | éditeur (page produit) | dropbox.com document-scanner | s.d. | lue |
| 19 | F | Jobber | « Files and media » sur la fiche client rassemble notes, listes de contrôle et factures | éditeur (aide) | help.getjobber.com | s.d. | lue |
| 20 | S | Jobber | Recherche par titre de travail ou devis, nom de fichier, auteur ; filtres Bien, Source, Type, Date | éditeur (aide) | idem | s.d. | lue |
| 21 | F | Jobber | Accès par permission (admins par défaut) ; onglet en lecture, offre Plus ; lieu des photos visible au destinataire | éditeur (aide) | idem | s.d. | lue |
| 22 | S | JobNimbus | « Partager » depuis une autre application, puis contact ou chantier et catégorie | éditeur (aide) | support.jobnimbus.com | s.d. | lue |
| 23 | F | JobNimbus | Scan multipage depuis la fiche ; catégories de pièces définies dans les réglages | éditeur (aide) | idem | s.d. | lue |
| 24 | F | ServiceTitan | Pièce jointe au travail, reprise sur le projet ; « Phone Capture » : lien SMS pour ajouter depuis un téléphone | éditeur (aide) | help.servicetitan.com | s.d. | lue |
| 25 | F | ServiceTitan | « a new image is added that includes the markups » : l'original reste | éditeur (aide) | idem | s.d. | lue |
| 26 | S | ServiceTitan | Ajout après clôture du travail : permission spéciale requise | éditeur (aide) | idem | s.d. | lue |
| 27 | F | Buildertrend | Fichier joint à une tâche ou un journal, visible aussi dans la bibliothèque sous « Attached » | éditeur (aide) | buildertrend.com | s.d. | lue |
| 28 | F | Buildertrend | Droits voir et déposer par dossier (équipe, client, sous-traitant) ; signature demandée depuis un PDF | éditeur (aide) | idem | s.d. | lue |
| 29 | F | CompanyCam | Photos, documents, listes de contrôle réutilisables, commentaires et rapports sur le même projet | éditeur (blog) | companycam.com/blog | 01/01/2026 | lue |
| 30 | F | CompanyCam | Hors ligne puis synchronisation, horodatage et GPS, photos exigées par étape, droits par rôle | éditeur (blog) | companycam.com/resources | 17/02/2026 | lue |
| 31 | S | CompanyCam | Photos sur des téléphones et dans des fils de texte ; « 20 minutes of scrolling » | éditeur (argumentaire) | idem | 17/02/2026 | lue |
| 32 | F | CompanyCam | Galerie, chronologie, rapport sans compte ; lien de chronologie désactivable ; étiquettes sur photos, libellés sur projets | éditeur | help.companycam.com/en/articles/6828401 | s.d. | **résumé** |
| 33 | S | Fieldwire | Photos éparses « without timestamps, location data, or project context » ; trop de gestes font abandonner | éditeur (blog) | fieldwire.com/blog | 26/08/2026 | lue |
| 34 | S | Timemark | Photos « across personal phones, messaging apps, and shared drives » (solaire) | éditeur (blog) | timemark.com/blog | 13/05/2026 | lue |
| 35 | S | SharePoint | « The fact an organisation cannot mandate colleagues to apply metadata is a major flaw » | utilisateur (forum) | techcommunity | 22/08/2023 | lue |
| 36 | S | SharePoint | « metadata requires a level of discipline that most people don't want to bother with » | utilisateur (forum) | techcommunity | 23/08/2023 | lue |
| 37 | S | SharePoint | Métadonnée obligatoire : des milliers de documents restés invisibles ; remède, vue des fiches incomplètes | expert bénévole (forum) | techcommunity | 24/08/2023 | lue |
| 38 | F | Paperless-ngx | Demande d'un seul lien pour plusieurs documents (par étiquette), avec expiration | utilisateurs (fil, 13 participants) | github discussion 6978 | 12/06/2024 | lue |
| 39 | F | Paperless-ngx | Correspondant, type et étiquettes proposés automatiquement d'après l'OCR et le classement existant | éditeur (doc) | docs.paperless-ngx.com/usage | s.d. | **résumé** |
| 40 | F | Axonaut | « + » Documents sur la fiche client, rattachement à un projet, signature via Yousign | éditeur (aide) | axonaut.com/aide | 15/12/2026 | lue |
| 41 | F | Axonaut | Lien dans l'e-mail vers l'espace client ; « Axonaut notifies you when the quote is viewed » ; historique des vues | éditeur (aide) | axonaut.com/en/help | s.d. | lue |
| 42 | F | Obat | Application mobile : devis et accès aux documents depuis le chantier (aucun détail de classement) | éditeur (page produit) | obat.fr/mobile | s.d. | lue |
| 43 | S | Messageries | FFB : limiter les canaux, fixer des règles, grouper par chantier, garder une copie des photos | fédération professionnelle | ffbatiment.fr | 14/09/2026 (date douteuse) | lue |

Aucun point d'axe B (beauté) : les pages d'aide ne la décrivent pas ; c'est l'objet de la lane `D-facilite-beaute`.

## Ce qui revient le plus

Comptage par sources distinctes lues. La plupart sont des **éditeurs** : ce sont des offres, pas des voix d'utilisateurs.

| Thème | Sources lues | Points |
|---|---|---|
| La pièce se range par la fiche métier (client, chantier), sans classement séparé | 7 (Odoo, Jobber, JobNimbus, ServiceTitan, Buildertrend, CompanyCam, Axonaut) | 1, 19, 22, 24, 27, 29, 40 |
| Demander une pièce à quelqu'un sans compte | 4 (Odoo, OneDrive, Dropbox, Box) | 2, 3, 10-13 |
| Partage par lien : copier, limiter dans le temps, retirer | 5 (Odoo, OneDrive, Dropbox, Axonaut, fil Paperless) | 8, 9, 12, 38, 41 |
| Capture au téléphone (scan, photo, « partager vers ») | 5 (Drive, Dropbox, JobNimbus, ServiceTitan, Buildertrend) | 15, 18, 22-24 |
| Éparpillement téléphone / messagerie comme problème central | 3 éditeurs (CompanyCam, Fieldwire, Timemark) | 31, 33, 34 |
| Le classement manuel obligatoire n'est pas fait | 1 fil, 3 auteurs, anglais | 35-37 |

Pour TAQINOR, au vu de `inventaire-documents.md` (rapprochement, pas une preuve web) : les thèmes 1, 3 et 4 touchent
directement les écarts relevés (documents d'un client éparpillés, lien de partage sans copie et caché, photo de
téléphone rattachée à aucune fiche). Le thème 2 existe déjà côté serveur (dépôt public, demandes de pièces) mais sur des
écrans séparés.

## Contre-argument

« Miser sur la recherche, les filtres et les vues par métadonnées plutôt que sur les dossiers » est contredit par la
recherche en gestion de l'information personnelle (Bergman, Whittaker et co-auteurs, 2008) : les gens naviguent dans les
dossiers bien plus qu'ils ne cherchent (56 à 68 % contre 4 à 15 % selon leur estimation), même avec un meilleur moteur.
**Vu seulement dans un résumé de moteur de recherche** (pages sources refusées ou illisibles) : à vérifier au tour 2, cela
ne fonde rien pour l'instant. Limite de fond : l'étude porte sur des fichiers personnels, pas sur les pièces partagées
d'une équipe. Requête : « Bergman Whittaker study navigation vs search personal files retrieval users prefer folders
findings ».

## Zones minces

1. **Voix des petites équipes sur ces fonctions** : presque rien (un fil SharePoint, un fil GitHub). Chercher les forums
   Odoo, ceux d'artisans (forumconstruire, forums BTP), Reddit, en français et en arabe (« تنظيم ملفات الورشة واتساب »).
2. **Navigation contre recherche** : trouver une copie lisible de l'étude 2008 (ACM, dépôts universitaires autres que ceux
   refusés) et un travail sur les dossiers **partagés**.
3. **Messagerie vers fiche** : aucun produit lu n'importe depuis WhatsApp autrement que par « partager vers ». Chercher
   les intégrations WhatsApp de logiciels de chantier et la cible de partage d'une application web (PWA) sur Android et iOS.
4. **Échéance des pièces** (assurance, attestation, contrat) : non étudié correctement. Chercher Buildxact, Houzz Pro,
   Zoho, des outils de conformité sous-traitants.
5. **Partage depuis la fiche et suivi des vues** : seul Axonaut lu. Voir Sellsy, Pipedrive Smart Docs, HubSpot Documents.
6. **Français** : Sellsy, Tolteck, Alobees, Costructor (aide en ligne à rouvrir par un autre chemin que les hôtes refusés).
7. **Aperçu, renommage, doublons, actions en lot, signature** : à peine couverts.
8. **Hors ligne sur le toit** : Fieldwire, CompanyCam et Procore vus seulement en blog ou résumé.
9. **Logiciels d'installateurs solaires** (Aurora, Scoop, SiteCapture) : listes de photos exigées par étape, non lues
   (aide Aurora en 403 ou non ouverte).
