# Documents, tour 3, lane `D-fonctions` (recherche web du 01/01/2027)

Question : qu'offrent les meilleurs outils de gestion de documents ? Ce tour cherche : messagerie vers fiche (et iPhone),
aperçu et actions en lot, bibliothèque contre pièces jointes, pièces exigées par étape, durée légale de conservation,
fonctions laissées de côté.

Limites à lire avant d'utiliser : les pages ont été lues par WebFetch, qui rend un **résumé extrait par un petit modèle**
(les citations viennent de cet extrait, à rouvrir au recontrôle). Exception : le point 12 (loi) vient du texte même du PDF,
extrait sur le poste. Budget : 28 recherches (mode standard), 30 pages neuves ouvertes avec du texte (dont 4 sans rien
d'utile), plus 1 PDF illisible.

## Sources ouvertes

- Messagerie et téléphone : https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/media ;
  https://highlevel.canny.io/changelog/whatsapp-media-retention-add-to-documents ;
  https://ideas.gohighlevel.com/memberships/p/auto-save-whatsapp-attachments-to-file-upload-custom-fields-via-workflow-or-bot ;
  https://faq.whatsapp.com/1180414079177245/?cms_platform=iphone ;
  https://www.odoo.com/documentation/19.0/applications/productivity/whatsapp.html (deux lectures, en entier) ;
  https://support.apple.com/guide/shortcuts/launch-a-shortcut-from-another-app-apd163eb9f95/ios ;
  https://support.apple.com/guide/shortcuts/request-your-first-api-apd58d46713f/ios ;
  https://caniuse.com/mdn-manifests_webapp_share_target ;
  https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/How_to/Share_data_between_apps ;
  https://developer.chrome.com/docs/android/trusted-web-activity/web-share-target
- Bibliothèque et fiche : https://knowledge.hubspot.com/records/add-and-remove-attachments-from-records ;
  https://discuss.frappe.io/t/how-to-attach-an-existing-file-to-a-document/138345 ;
  https://support.microsoft.com/en-us/sharepoint/libraries/introduction-to-document-sets ;
  https://learn.microsoft.com/en-us/answers/questions/5170802/document-set
- Lots et envoi groupé : https://help.dropbox.com/share/dropbox-transfer ; https://help.dropbox.com/share/sent-received-transfers ;
  https://companycam.com/blog/sharing-photos ; https://support.google.com/drive/answer/2423534?hl=en ;
  https://workspaceupdates.googleblog.com/2016/08/improvements-to-downloading-files-and-folders-in-Drive.html ;
  https://support.atlassian.com/jira-software-cloud/docs/download-all-attachments-in-the-attachments-panel
- Pièces exigées : https://help.pipefy.com/en/articles/614653-moving-cards-through-the-pipe ; https://www.process.st/stop-tasks/
- Loi : https://www.finances.gov.ma/Publication/dgi/2024/cgi-2025-fr.pdf (Code général des impôts 2025, page 369 du PDF)
- Sobriété : https://signalvnoise.com/archives2/it_just_doesnt_matter ;
  https://signalvnoise.com/posts/3710-the-5-most-common-basecamp-workarounds ;
  https://37signals.com/podcast/build-half-a-product-not-a-half-assed-project/

Ouvertes sans rien d'utile : deux adresses HighLevel « Add to Documents » (gohighlevelassist.freshdesk.com et
help.gohighlevel.com : le corps rendu parle d'autre chose) ; deux PDF wipo.int (ma064fr : code des obligations ; ma060fr :
loi sur les archives) ; https://www.finances.gov.ma/Publication/dgi/2007/4604_notecirculaire.pdf (illisible).

## Sources refusées

| Site | Réponse |
|---|---|
| frappe.io | 403 |
| knowify.zendesk.com | 403 |
| upsilon-consulting.com | 429 |
| www.tax.gov.ma (PDF du CGI 2026) | 503 |
| adala.justice.gov.ma, www.fh2mre.ma | ne se résolvent pas |
| developers.hubspot.com, developer.salesforce.com, admin.salesforce.com, developer.apple.com | ne se résolvent pas |
| docs.frappe.io, docs.360dialog.com, ax.docentric.com, contentsnare.com | ne se résolvent pas |
| help.taxdome.com, help.constructiononline.com, help.smartsheet.com, support.monday.com | ne se résolvent pas |
| www.zoho.com (aide Blueprint) | renvoi vers help.zoho.com (injoignable au tour 1), non suivi |

Pages absentes (404) : basecamp.com/features/docs-and-files, un article intercom.help/companycamapp.
Écarts à signaler : les deux adresses help.taxdome.com ont été demandées dans un même lot, avant de connaître le premier
échec. Un appel parasite à une adresse inventée (`content.snare.invalid.example`)
a été émis par erreur ; il n'a rien atteint.

## Produits étudiés : à garder / à éviter

### HubSpot (pièces de la fiche et bibliothèque : les deux vues d'un même fichier)
| | Fonction | Problème résolu pour une petite équipe |
|---|---|---|
| À garder | « Ajouter » sur la fiche : envoyer un fichier OU choisir un fichier déjà présent | Pas de second exemplaire |
| À garder | « Détacher » distinct de « Supprimer » : détacher ôte de la fiche, la bibliothèque garde | On corrige un mauvais rattachement sans perdre la pièce |
| À garder | Carte de pièces sur la fiche : recherche, filtre par type et source, tri, cases, téléchargement en lot | Agir sur dix pièces d'un coup |
| À éviter | Visibilité et bouton (détacher ou supprimer) qui dépendent de la façon dont la pièce a été ajoutée | Règle impossible à deviner |

### WhatsApp Business (Cloud API) et HighLevel (pièce de messagerie vers la fiche)
| | Fonction | Problème résolu |
|---|---|---|
| À garder | Copier d'office les médias reçus dans l'ERP, avant leur disparition chez Meta | La pièce reçue ne s'évapore pas |
| À garder | Geste « Ajouter aux documents » sur la pièce, dans la conversation | Le classement se fait là où la pièce arrive |
| À éviter | Rattachement seulement manuel, message par message | Ne tient pas au volume (demande d'un utilisateur, point 4) |

### Dropbox Transfer (envoyer un paquet)
| | Fonction | Problème résolu |
|---|---|---|
| À garder | Plusieurs fichiers, un seul lien, destinataire sans compte, expiration | Un envoi au lieu de six pièces jointes |
| À garder | Compteurs de vues et de téléchargements, alerte de téléchargement (éteinte par défaut) | « Le client l'a-t-il pris ? » |
| À éviter | Taille, expiration et mot de passe qui varient selon l'offre | Comportement imprévisible |

## Points de donnée

« s.d. » = sans date sur la page, lue le 01/01/2027.

| n° | axe | produit | ce qui est dit | rôle de l'auteur | URL | date | page lue ou résumé |
|---|---|---|---|---|---|---|---|
| 1 | F | WhatsApp Cloud API | « Media IDs in webhooks expire after 7 days. » ; lien de média 5 minutes ; documents 100 Mo, images 5 Mo | éditeur (doc) | developers.facebook.com media | s.d. | lue |
| 2 | F | HighLevel | Médias WhatsApp gardés un an dans le CRM ; WhatsApp retire les reçus après 7 jours, les envoyés après 30 | éditeur (annonce) | highlevel.canny.io | 26/12/2025 | lue |
| 3 | S | HighLevel | « Add to Documents » enregistre la pièce WhatsApp (entrante ou sortante) dans les Documents du contact | éditeur (annonce) | idem | 26/12/2025 | lue |
| 4 | S | HighLevel | Demande : enregistrement automatique ; le geste message par message ne passe pas à l'échelle (1 auteur, 2 votes) | utilisateur (idées) | ideas.gohighlevel.com | 01/04/2026 | lue |
| 5 | F | Odoo 19 | Un message WhatsApp entrant ouvre une conversation avec les opérateurs désignés ; la page ne dit rien du rangement des médias sur les fiches | éditeur (aide) | odoo.com whatsapp | s.d. | lue |
| 6 | F | iPhone | `share_target` non pris en charge par Safari iOS dans toutes les versions listées (3.2 à 27.3) ; Chrome Android et ordinateur : oui | base de compatibilité | caniuse.com | s.d. | lue |
| 7 | F | iPhone, Raccourcis | Un raccourci peut être « Show in Share Sheet » et se lancer depuis le bouton Partager d'une autre application | Apple (guide) | support.apple.com launch | s.d. | lue |
| 8 | F | iPhone, Raccourcis | « Request Body allows you to send JSON, a Form, or a File » (requête POST) | Apple (guide) | support.apple.com request | s.d. | lue |
| 9 | S | WhatsApp iPhone | Exporter une discussion avec médias donne un .zip, vers « Enregistrer dans Fichiers » entre autres | éditeur (FAQ) | faq.whatsapp.com | s.d. | lue |
| 10 | F | Application web | Envoyer des fichiers VERS une autre application : `navigator.share({files})`, après vérification `canShare` | MDN | developer.mozilla.org | s.d. | lue |
| 11 | F | Android | Application web emballée (TWA) : la réception de fichiers demande des déclarations Android en plus du manifeste | éditeur navigateur | developer.chrome.com TWA | s.d. | lue |
| 12 | F | Loi marocaine (CGI, art. 211) | Conservation « pendant dix (10) ans » : doubles des factures de vente, tickets, pièces justificatives des dépenses et investissements, livres et fiches clients et fournisseurs | texte officiel (DGI) | finances.gov.ma cgi-2025-fr.pdf | édition 2025 | lue (texte extrait du PDF) |
| 13 | F | Loi marocaine (même article) | Comptabilité tenue sous format électronique : documents à conserver sur support électronique ; perte à signaler sous 15 jours | texte officiel (DGI) | idem | édition 2025 | lue |
| 14 | F | HubSpot | « Detach: remove the attachment added to the record but keep it in the files tool. » | éditeur (aide) | knowledge.hubspot.com | maj 22/12/2025 | lue |
| 15 | F | HubSpot | Carte de pièces : recherche, filtre type ou source, tri ; cases puis téléchargement ou retrait en lot | éditeur (aide) | idem | maj 22/12/2025 | lue |
| 16 | S | HubSpot | La visibilité d'une pièce dépend de l'activité qui l'a portée (note, tâche, appel) | éditeur (aide) | idem | maj 22/12/2025 | lue |
| 17 | F | Frappe / ERPNext | Un fichier enregistré se choisit depuis l'onglet « Library » du dialogue d'ajout (3 participants) | utilisateurs (forum) | discuss.frappe.io | 12/2024 | lue |
| 18 | F | Salesforce | Un même document peut être lié à plusieurs fiches ; retirer le lien, pas le fichier | doc éditeur vue par le moteur | developer.salesforce.com | s.d. | **résumé** |
| 19 | F | SharePoint Document Sets | Fichiers par défaut créés dans chaque nouvel ensemble, métadonnées partagées, photographie des versions ; rien sur les pièces manquantes | éditeur (aide) | support.microsoft.com | s.d. | lue |
| 20 | F | Dropbox Transfer | « The recipient doesn't need a Dropbox account » ; expiration 7 jours (offres de base), 30 par défaut sinon | éditeur (aide) | help.dropbox.com transfer | s.d. | lue |
| 21 | F | Dropbox Transfer | Compteurs « Views » et « Downloads » par envoi ; alerte éteinte par défaut | éditeur (aide) | help.dropbox.com sent | s.d. | lue |
| 22 | F | CompanyCam | Galerie des seules photos choisies ; lien permanent qui « cannot be changed or disabled once shared » | éditeur (blog) | companycam.com/blog | s.d. | lue |
| 23 | S | Google Drive | Sélection multiple puis « Télécharger » ; archives zip de 2 Go au plus, suite numérotée | éditeur (aide, annonce) | support.google.com ; workspaceupdates | 18/08/2016 | lue |
| 24 | F | Jira | « Download all » sur la fiche ; exclut les pièces des champs et des commentaires | éditeur (aide) | support.atlassian.com | s.d. | lue |
| 25 | F | Pipefy | Une carte n'avance pas tant qu'un champ obligatoire est vide ; aucune dérogation décrite | éditeur (aide) | help.pipefy.com | s.d. | lue |
| 26 | F | Zoho CRM Blueprint | Pièce jointe rendue obligatoire ou facultative par transition ; elle est réclamée au moment de passer l'étape | éditeur (aide) | zoho.com/crm/help | s.d. | **résumé** |
| 27 | S | TaxDome | Colonne « Checklist » : nombre de pièces reçues par client, survol pour voir lesquelles manquent, bouton « Request missing docs » | éditeur (aide) | help.taxdome.com | s.d. | **résumé** |
| 28 | F | Process Street | « Stop task » : la suite reste verrouillée tant que la tâche n'est pas faite | éditeur (blog) | process.st | 25/10/2017 | lue |
| 29 | S | Basecamp | La première version (2004) n'avait ni partage de fichiers ni dossiers | fondateur (balado) | 37signals.com | février 2004 (fait rapporté) | lue |
| 30 | S | Basecamp (Campfire) | Critère « it just doesn't matter » : ce qu'on choisit de ne pas faire ; contesté dans les commentaires | éditeur (blog) et lecteurs | signalvnoise.com | 16/02/2006 | lue |
| 31 | S | Basecamp | Sans versions de fichiers, les gens postaient chaque révision en commentaire du fichier d'origine | éditeur (blog) | signalvnoise.com 3710 | 03/02/2014 | lue |

Aucun point d'axe B (beauté) : objet de la lane `D-facilite-beaute`.

## Ce qui revient le plus

Comptage par sources distinctes lues à ce tour ; presque toutes sont des éditeurs (offres, pas voix d'utilisateurs).

| Thème | Sources lues | Points |
|---|---|---|
| Agir sur plusieurs pièces d'un coup, ou les envoyer en un lien | 5 (HubSpot, Dropbox, CompanyCam, Drive, Jira) | 15, 20-24 |
| Une étape ne passe pas sans la pièce exigée | 2 lues (Pipefy, Process Street) + Zoho, TaxDome en résumé | 25-28 |
| La pièce de messagerie doit être recopiée dans la fiche avant expiration | 2 (Meta, HighLevel), 1 voix utilisateur (anecdote) | 1-4 |
| Un fichier, plusieurs vues : choisir l'existant, détacher sans détruire | 2 lues (HubSpot, Frappe) + Salesforce en résumé | 14, 17, 18 |
| iPhone : pas de réception par l'application web ; détours par Raccourcis, Fichiers, sélecteur | 4 (caniuse, Apple x2, WhatsApp) | 6-9 |
| Conservation légale dix ans | 1 texte officiel | 12, 13 |

### Ce que cela suggère pour TAQINOR (rapprochement, pas une preuve web)

- **iPhone** : deux voies documentées vers la fiche. (a) Un bouton « Ajouter » dans l'ERP qui ouvre le sélecteur (après
  enregistrement dans Fichiers ou Photos) ; (b) un raccourci Apple présent dans la feuille de partage, qui envoie le
  fichier par POST (points 7, 8). La voie (b) n'a **pas** été essayée : types acceptés, authentification et choix de la
  fiche restent à prouver sur un vrai téléphone.
- **Bibliothèque contre pièces jointes** : les deux systèmes relevés dans l'inventaire se règlent par un seul fichier et
  des liens vers les fiches, avec « détacher » distinct de « supprimer ».
- **Durée légale** : les factures de vente et pièces justificatives ne doivent pas être purgeables avant dix ans. Le texte
  de l'article 211 ne nomme ni les photos de chantier, ni les devis non facturés, ni les contrats en tant que tels.

## Nouveau par rapport aux tours 1 et 2

Thèmes NEUFS : **5**.
1. Les médias WhatsApp expirent (7 jours reçus, 30 envoyés) : copier tout de suite (points 1-3).
2. iPhone : des voies de remplacement concrètes (Raccourci dans la feuille de partage, export de discussion en zip). Le
   constat « pas de réception par l'application web » était déjà au tour 2.
3. Envoyer des fichiers DEPUIS l'application web vers WhatsApp par le partage du système (point 10).
4. Détacher contre supprimer, et choisir un fichier existant : la façon de montrer deux vues sans doublon.
5. Ce qu'on laisse dehors (sujet non cherché avant) ; preuve faible, sur un outil de collaboration et non de documents.

Pas neufs, mais renforcés : lots et paquets (tour 2 : dossiers composés, ZIP) ; pièces exigées (tour 2 : SiteCapture) ;
dix ans (tour 2 : presse de 2022, désormais **confirmé sur le texte officiel, édition 2025** ; l'édition 2026 n'a pas pu
être ouverte, 503).

## Contre-argument

Contre « livrer peu, le reste ne compte pas » : chez Basecamp même, l'absence de versions de fichiers a produit un
contournement à la main (point 31), et le critère « it just doesn't matter » a été contesté par des lecteurs : certains
détails comptent selon le métier (point 30). Une liste courte doit donc être choisie sur l'usage mesuré, pas sur le goût.

Contre les pièces obligatoires bloquantes : **aucun trouvé** qui mesure un effet négatif. Requêtes essayées : « AccuLynx OR
JobNimbus required documents per job milestone… », « Pipefy OR monday OR Process Street required attachment field… »,
« Zoho CRM Blueprint transition require attachment… ». Seul indice : celui du tour 1 (métadonnées obligatoires sautées).

## Zones minces

1. **Voix des petites équipes** : un seul besoin d'utilisateur à ce tour (point 4, anecdote). Arabe non cherché.
2. **Durée légale hors CGI** : loi 9-88 et code de commerce non lus en source primaire (adala injoignable, copies wipo
   hors sujet) ; rien sur les données personnelles (loi 09-08) ni sur la durée des photos et dossiers techniques.
3. **Aperçu dans la page** (types pris en charge, suivant / précédent, annotation) : toujours à peine couvert.
4. **Pièces manquantes par étape** dans les logiciels de métier (AccuLynx, JobNimbus, Buildxact) : rien trouvé ; les
   meilleurs exemples (TaxDome, Zoho) ne sont vus qu'en résumé.
5. **Déplacer et renommer en lot** : seulement téléchargement et retrait documentés.
6. **Réception Android réelle depuis WhatsApp** : documentée par les navigateurs, jamais essayée sur appareil.
7. **Outils volontairement sobres pour les documents** : aucun éditeur de gestion documentaire n'énonce ce qu'il refuse.
