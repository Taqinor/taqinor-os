# Documents, recontrôle de la lane `D-fonctions` (tours 1 à 3), 01/01/2027

Agent neuf, qui n'a rien cherché. Fichiers recontrôlés : `documents-T1-D-fonctions.md` (43 points),
`documents-T2-D-fonctions.md` (37), `documents-T3-D-fonctions.md` (31). **111 points de donnée au total.**

## Ce qui a été recontrôlé

- **111 points sur 111 tentés** : 92 qui changent un écran ou une règle, 19 « autres » (contexte, argumentaire, offre
  commerciale, marqués `h` dans la colonne N°). L'échantillon demandé (20 % des autres) est donc dépassé : 19 sur 19.
- Outils : WebFetch, et 8 recherches WebSearch (plafond 20).

## Limites à lire

- **J'ai lu les pages avec le même lecteur résumant que les chercheurs.** J'ai demandé le mot à mot, mais je n'ai pas vu
  les pages brutes. Seule exception : l'article 211 du CGI, extrait du PDF officiel sur le poste.
- **La dernière colonne est une paraphrase de ma main, pas une citation** : la règle de reproduction des textes de tiers à
  laquelle je suis tenu ne permet pas 111 extraits mot à mot. La seule citation est celle de la loi (T3-12).
- Écarts à « une requête par page » : deux pages longues relues à partir du caractère 100 000 (les deux pages Odoo 19), et
  cinq pages réinterrogées pour préciser un point (SharePoint tagging, SolarPlus job packs, ServiceM8 work order, Meta
  media, signalvnoise 3710).
- Redirection suivie : zoho.com vers help.zoho.com. Redirection non suivie : help.m-files.com. Aucune page en 403 retentée.
- Contraintes : WhatsApp (document Meta, source primaire, lue), iPhone (suivi de bogues WebKit, primaire, et caniuse,
  lus ; aucun document Apple ne dit l'absence de prise en charge), Android (documentation Chrome, lue), loi (CGI édition
  2025, officiel, lu ; **éditions 2026 et 2027 non lues**).

## Tableau

`C` = CONFIRMÉ, `N` = NUANCÉ, `NR` = NON RETROUVÉ, `INV` = INVÉRIFIABLE.

### Tour 1

| Fichier | N° | Affirmation | Source | Verdict | Ce que dit la page (paraphrase) ou raison |
|---|---|---|---|---|---|
| T1 | 1 | Odoo : classement automatique par application, activé d'office | [Odoo 19](https://www.odoo.com/documentation/19.0/applications/productivity/documents.html) | C | Les fichiers d'une application vont dans son dossier ; actif dès l'installation. |
| T1 | 2 | Odoo : emplacement vide tant que la pièce demandée manque | idem | C | Un emplacement réservé est créé ; on y dépose ensuite le fichier. |
| T1 | 3 | Odoo 17 : demande avec échéance, étiquettes, message, relance | [Odoo 17](https://www.odoo.com/documentation/17.0/applications/productivity/documents.html) | C | Champs décrits ; rappel par e-mail envoyable depuis la vue des activités. |
| T1 | 4 | Odoo : corbeille 30 jours, délai réglable | Odoo 19 | C | 30 jours par défaut avant suppression définitive ; délai modifiable dans la configuration. |
| T1 | 5 | Odoo : versions, verrou, raccourci, scinder, fusionner | Odoo 19 | C | Tout y est. En plus : la fusion remplace les PDF d'origine. |
| T1 | 6 | Odoo : adresse e-mail par dossier, activité ou étiquettes d'office | Odoo 19 | C | Domaine d'alias à configurer ; activité et étiquettes facultatives. |
| T1 | 7 | Odoo : changer dossier ou étiquettes n'agit que sur les nouveaux fichiers | Odoo 19 | C | La page dit que les fichiers existants restent inchangés. |
| T1 | 8 | Odoo 17 : lien nommé, daté, listé, supprimable | Odoo 17 | C | Nom, date de validité, liste des liens ; supprimer coupe l'accès. |
| T1 | 9 | OneDrive : lien principal sans expiration ni mot de passe, autres liens avec | [Microsoft](https://support.microsoft.com/en-us/onedrive/share-files-and-folders-in-microsoft-onedrive) | C | Confirmé ; l'expiration est réservée aux abonnés ; « Remove access » retire aussi les liens. |
| T1 | 10 | OneDrive : déposer sans compte | [Microsoft](https://support.microsoft.com/en-us/onedrive/create-a-file-request) | C | L'envoyeur n'a pas besoin de OneDrive et ne voit pas le contenu du dossier. |
| T1 | 11 | OneDrive : nom en préfixe, e-mail à chaque dépôt, lien supprimable | idem | C | Les trois confirmés ; la suppression du lien est irréversible. |
| T1 | 12 | Dropbox : dossier cible, fermer et rouvrir, mot de passe, échéance selon l'offre | [Dropbox](https://help.dropbox.com/share/create-file-request) | C | Confirmé ; échéance réservée aux offres payantes supérieures. |
| T1 | 13 | Box : champs, métadonnées obligatoires par défaut, expiration | [Box](https://support.box.com/hc/en-us/articles/360045304813-Using-File-Request-to-get-Content-from-Anyone) | C | Description, métadonnées requises par défaut, date d'expiration du lien. |
| T1 | 14 | Drive : puces Type, Personnes, Date, cumulables avec le texte | [Google](https://support.google.com/drive/answer/2375114?hl=en&co=GENIE.Platform%3DDesktop) | C | Les puces se combinent avec un nom ou un texte contenu. |
| T1 | 15 | Drive : scan avec titre proposé, dossier, pages ajoutées | [Google](https://support.google.com/drive/answer/3145835?hl=en&co=GENIE.Platform%3DAndroid) | C | Confirmé ; capture auto ou manuelle ; raccourci d'accueil vers un dossier. |
| T1 | 16 | Drive : titres proposés seulement aux États-Unis | [annonce](https://workspaceupdates.googleblog.com/2023/11/updates-to-google-drive-scanner-on-android-and-ios.html) | N | Vrai à l'annonce de novembre 2023 ; l'aide actuelle ne mentionne aucune restriction. |
| T1 | 17 | Drive : hors ligne fichier par fichier sur Android | [Google](https://support.google.com/drive/answer/2375012?hl=en&co=GENIE.Platform%3DAndroid) | C | Seuls les fichiers sont décrits ; rien sur les dossiers. |
| T1 | 18h | Dropbox : scan multipage gratuit, OCR payant | [Dropbox](https://www.dropbox.com/features/productivity/document-scanner) | C | Scan gratuit ; OCR dans Standard, Advanced, Enterprise. |
| T1 | 19 | Jobber : « Files and media » rassemble les pièces du client | [Jobber](https://help.getjobber.com/hc/en-us/articles/39800675084439) | C | Notes, listes de contrôle, factures, demandes, devis, travaux réunis. |
| T1 | 20 | Jobber : recherche et quatre filtres | idem | C | Titre travail ou devis, nom, auteur ; Bien, Source, Type, Date. |
| T1 | 21 | Jobber : permission, lecture seule, offre Plus, lieu des photos visible | idem | C | Confirmé, y compris que le destinataire voit le lieu de prise. |
| T1 | 22 | JobNimbus : « Partager vers » puis fiche et catégorie | [JobNimbus](https://support.jobnimbus.com/how-do-i-upload-document-files-to-a-contact-or-job-through-the-mobile-app) | INV | Hôte non résolu. Un résumé de moteur concorde, sans valeur de preuve. |
| T1 | 23 | JobNimbus : scan multipage, catégories réglables | idem | INV | Hôte non résolu. |
| T1 | 24 | ServiceTitan : pièce reprise sur le projet ; lien SMS « Phone Capture » | [ServiceTitan](https://help.servicetitan.com/how-to/add-media-to-a-job-and-mark-photos-in-the-servicetitan-mobile-app) | C | Les deux confirmés ; le SMS va au téléphone de l'utilisateur. |
| T1 | 25 | ServiceTitan : l'annotation crée une nouvelle image | idem | C | Une image annotée s'ajoute, l'original reste. |
| T1 | 26 | ServiceTitan : permission pour ajouter après clôture | idem | C | Requise après travail terminé ou mis en attente. |
| T1 | 27 | Buildertrend : pièce d'une tâche visible en bibliothèque sous « Attached » | [Buildertrend](https://buildertrend.com/help-article/files-on-mobile/) | C | Rangée automatiquement dans les tableaux de documents et photos. |
| T1 | 28 | Buildertrend : droits par dossier, signature depuis un PDF | idem | C | Droits voir et déposer fixés à la création ; signature sur PDF seulement. |
| T1 | 29h | CompanyCam : photos, documents, listes, commentaires sur un projet | [blog](https://companycam.com/blog/companycam-features-you-need-to-succeed) | C | Confirmé, article daté du 01/01/2026. |
| T1 | 30 | CompanyCam : hors ligne, horodatage GPS, photos exigées, droits | [blog](https://companycam.com/resources/blog/construction-photo-documentation-software-what-to-look-for-and-why-it-matters) | C | Les quatre figurent comme fonctions à rechercher (17/02/2026). |
| T1 | 31h | CompanyCam : photos perdues dans les fils, 20 minutes à défiler | idem | C | L'ouverture de l'article le dit. |
| T1 | 32 | CompanyCam : galerie et chronologie sans compte, désactivables ; étiquettes | [aide](https://help.companycam.com/en/articles/6828401) | N | Sans compte : oui. Seule la chronologie se désactive ; la galerie non (support). Étiquettes absentes. |
| T1 | 33h | Fieldwire : photos sans contexte, trop de gestes font abandonner | [Fieldwire](https://www.fieldwire.com/blog/construction-photo-management-software/) | C | Les deux idées y sont (26/08/2026). |
| T1 | 34h | Timemark : photos sur téléphones, messageries, partages | [Timemark](https://www.timemark.com/blog/the-solar-installers-photo-documentation-guide) | INV | Hôte non résolu. |
| T1 | 35 | SharePoint : on ne peut imposer les métadonnées | [fil](https://techcommunity.microsoft.com/t5/sharepoint/tagging-in-sharepoint-online/m-p/3907504) | C | Un utilisateur le juge un défaut majeur (22/08/2023). |
| T1 | 36 | SharePoint : les métadonnées demandent une discipline absente | idem | C | Un utilisateur dit que la plupart les ignorent (23/08/2023). |
| T1 | 37 | Métadonnée obligatoire : documents invisibles ; vue des fiches incomplètes | idem | N | L'invisibilité décrit l'ancien comportement ; aujourd'hui les fichiers sont visibles. La vue existe. |
| T1 | 38 | Paperless : un lien pour plusieurs documents, avec expiration | [discussion](https://github.com/paperless-ngx/paperless-ngx/discussions/6978) | N | Demande d'un auteur ; expiration ajoutée par d'autres ; marquée répondue en janvier 2026 (PR liée). |
| T1 | 39 | Paperless : correspondant, type, étiquettes proposés d'après l'OCR | [doc](https://docs.paperless-ngx.com/usage/) | C | Désormais lu sur la page : apprentissage sur le classement existant, suggestions à accepter. |
| T1 | 40h | Axonaut : document sur la fiche, projet, Yousign | [aide](https://axonaut.com/aide/optimisez-gestion-commerciale/ajouter-mes-documents-de-gestion) | C | Confirmé ; Yousign n'apparaît que comme lien vers un autre article. |
| T1 | 41 | Axonaut : portail par e-mail, avis de consultation, historique | [aide](https://axonaut.com/en/help/quotes/client-portal-and-quote-signature/how-the-client-portal-works) | C | Alerte à chaque ouverture ; lecteur, date, heure, durée. |
| T1 | 42h | Obat : devis et documents sur mobile | [Obat](https://www.obat.fr/mobile/) | C | Documents accessibles sur mobile ; aucun détail de classement vu. |
| T1 | 43h | FFB : limiter les canaux, règles, grouper par chantier, copie des photos | [FFB](https://www.ffbatiment.fr/gestion-entreprise/organiser-mon-chantier/suivi-de-chantier/dossier/mieux-communiquer-avec-le-chantier-grace-aux-messageries-instantanees) | N | Trois conseils confirmés ; la copie des photos n'est pas un conseil, seulement une possibilité d'applications. |

### Tour 2

| Fichier | N° | Affirmation | Source | Verdict | Ce que dit la page (paraphrase) ou raison |
|---|---|---|---|---|---|
| T2 | 1 | SolarPlus : dossier poseur PDF ; pièces seulement si « Include in Manual » | [job packs](https://solarplus.zendesk.com/hc/en-us/articles/10916014562447-Job-Packs-for-Installers) | N | Le PDF contient toute image ou PDF envoyé ; l'effet de la case est ambigu. |
| T2 | 2 | SolarPlus : manuel de remise, séries, certificats, « Omit from Manual » | [handover](https://solarplus.zendesk.com/hc/en-us/articles/10916044446095-System-manuals-handover-packs-for-customers) | C | Essais, séries (collage, CSV, photo), certificats ; inclus sauf omission. |
| T2 | 3 | SolarPlus : devis accepté, pièces signées dans Files du contact | idem | C | Confirmé, daté novembre 2026 sur la page. |
| T2 | 4 | SiteCapture : photos exigées avant envoi du terrain | [aide](https://sitecapture.zendesk.com/hc/en-us/articles/35307206340755-Getting-Started-with-SiteCapture-Light) | C | Envoi bloqué tant que les exigences manquent ; aucune dérogation décrite. |
| T2 | 5 | SiteCapture : analyse des photos, alerte de photo manquante | [pv-magazine](http://www.pv-magazine.com/2026/03/23/sitecapture-launches-ai-tool-to-automate-solar-field-documentation/) | C | Composants, texte d'étiquettes, alerte avant de quitter (annonce éditeur). |
| T2 | 6 | Alobees : accès aux documents par rôle | [Alobees](https://intercom.help/alobees/fr/articles/10375587-organiser-vos-documents) | C | Par rôle ou par utilisateur (30/01/2025). |
| T2 | 7 | Alobees : pas d'ajout de document depuis le mobile | [Alobees](https://intercom.help/alobees/fr/articles/10375572-ajouter-un-document) | C | Ajout par le web seulement, pack standard. |
| T2 | 8 | ServiceM8 : facture rattachée seule au chantier, sinon boîte | [ServiceM8](https://support.servicem8.com/help-center/servicem8-add-ons/servicem8-add-ons/how-supplier-invoice-importing-works.md) | C | Si le numéro de bon de commande égale le numéro du travail ; sinon Inbox. |
| T2 | 9 | ServiceM8 : PDF analysé, fiche préremplie, relue avant de continuer | [ServiceM8](https://support.servicem8.com/help-center/servicem8-add-ons/servicem8-inbox/how-work-order-scanning-works.md) | N | Analyse et préremplissage : oui. Aucune étape de relecture (ce morceau : NR). |
| T2 | 10 | Dossier de remise solaire : huit familles | [SurgePV](https://www.surgepv.com/blog/solar-handover-pack) | C | Huit groupes annoncés. |
| T2 | 11 | Garanties produit et performance à suivre à part | idem | C | La page les distingue comme deux promesses. |
| T2 | 12h | Constituer le dossier au fil du projet | idem | C | La remise y est un rapprochement final (maj 04/11/2026). |
| T2 | 13 | 60 % ont refait un déplacement pour des photos | [Fieldwire](https://www.fieldwire.com/blog/solar-installation-documentation-inspections/) | C | Chiffre de seconde main, enquête 2025 citée. |
| T2 | 14h | TrueScreen : plaques, attestations, double signature, horodatage GPS | [TrueScreen](https://truescreen.io/fr/cas-d-utilisation/reception-installation-solaire-stockage/) | C | Tout figure sur la page produit. |
| T2 | 15 | Drive : version purgeable après 30 jours ou 100 versions | [Google](https://support.google.com/drive/answer/2409045?hl=en) | C | « Peut » être supprimée ; « Keep forever » l'en protège. |
| T2 | 16 | Rappels 30, 14, 7, 1 jours, escalade, blocage | [MPulse](https://mpulsesoftware.com/?p=26551) | C | Recommandation pour la conformité de sous-traitants (18/08/2026). |
| T2 | 17 | Chaque dépôt crée une version, rien n'est écrasé | idem | C | Horodatage et auteur à chaque dépôt. |
| T2 | 18 | SharePoint : pas d'alerte d'expiration native ; flux quotidien | [fil](https://techcommunity.microsoft.com/discussions/sharepoint_general/sharepoint-online-doucment-expiration-alerts/142880) | N | La remarque vise les flux (déclenchés par un changement) ; fil de 2018 à 2020, périmable. |
| T2 | 19 | Nextcloud : suppression N jours après création par étiquette cachée | [Nextcloud](https://nextcloud.com/blog/controlling-file-retention-on-files-uploaded-with-the-outlook-add-in/) | C | Exemple à 30 jours, étiquette invisible (2018). |
| T2 | 20 | Maroc : dix ans, article 211 du CGI | [La Vie Éco](https://www.lavieeco.com/pouvoirs/delai-de-conservation-des-documents-comptables/) | C | Confirmé ; texte officiel en T3-12. |
| T2 | 21 | Dropbox Sign : preuve jointe ou séparée, empreinte | [Dropbox](https://help.dropbox.com/security/dropbox-sign-audit-trail-overview) | C | Jointe par défaut, séparable ; empreinte du PDF. |
| T2 | 22 | Veeva : doublons par empreinte, cinq montrés | [Veeva](https://commercial.veevavault.help/en/gr/21893/) | C | Empreinte MD5 ; continuer ou reprendre l'existant. |
| T2 | 23 | PandaDoc : avis à l'ouverture, chronologie | [PandaDoc](https://www.pandadoc.com/blog/how-to-track-documents/) | C | Les deux confirmés (02/09/2026). |
| T2 | 24 | InEight : ZIP groupé, file au-delà de 100, tableau | [InEight](https://learn.ineight.com/Document_Enhanced/Content/Document/doc_register/Downloading_Documents_in_Bulk.htm) | C | Direct jusqu'à 100, file au-delà ; tableau facultatif. |
| T2 | 25 | Recevoir un partage exige l'application web installée | [Chrome](https://developer.chrome.com/docs/capabilities/web-apis/web-share-target) | C | Installation exigée partout ; Android et ordinateur (voir T3-6). |
| T2 | 26 | iOS : réception de partage non livrée | [WebKit](https://bugs.webkit.org/show_bug.cgi?id=194593) | C | Bogue toujours NEW, dernier commentaire 04/12/2026. |
| T2 | 27h | Obat : plans et PV égarés ; rattachement automatique | [Obat](https://www.obat.fr/blog/ged-artisan-tpe-batiment/) | C | Les deux idées y sont (maj 09/07/2025). |
| T2 | 28h | Obat : la photo de chantier fait preuve | [Obat](https://www.obat.fr/blog/photo-chantier/) | C | Confirmé (maj 11/08/2026). |
| T2 | 29h | Installateur fermé, attestation non visée | [forum](https://www.forumconstruire.com/construire/topic-469981-probleme-attestation-conformite.php) | C | Six participants, 12/12/2023 ; démarche faite par la cliente auprès du Consuel. |
| T2 | 30 | SwiftScan, Genius Scan : noms par modèle ou d'après le contenu | [Genius Scan](https://blog.thegrizzlylabs.com/2018/10/smart-document-names.html) | N | Modèles date et lieu : oui. Nom tiré du contenu : NR. SwiftScan non résolu. |
| T2 | 31 | M-Files : avertit du doublon ; glisser crée une version | help.m-files.com | INV | Pas d'adresse d'article ; communauté non résolue. Un résumé de moteur concorde. |
| T2 | 32 | Valoon, Kraaft : photos WhatsApp classées par projet | [Valoon](https://valoon.chat/en/funktionen/photo-documentation/) | N | Valoon : oui (argumentaire, mot « groupe » absent). Kraaft non résolu. |
| T2 | 33 | 2008 : on parcourt les dossiers, la recherche en dernier recours | [Crossref](https://api.crossref.org/works/10.1145%2F1402256.1402259) | C | Résumé : meilleurs moteurs sans effet constaté sur le classement. |
| T2 | 34 | 296 participants, 1 131 fichiers, 94 %, 14,76 s | [Econpapers](https://econpapers.repec.org/RePEc:bla:jamist:v:61:y:2010:i:12:p:2426-2441) | C | Chiffres identiques ; profondeur et taille des dossiers pèsent. |
| T2 | 35 | 289 participants, 1 557 recherches ; facteurs nuisibles | [Emerald](http://www.emerald.com/ajim/article/72/1/130-147/41279) | C | Identique ; aussi nombre de fichiers et volume d'e-mails (2020). |
| T2 | 36h | IRM : les dossiers mobilisent l'orientation spatiale | [White Rose](https://eprints.whiterose.ac.uk/106624) | C | Confirmé par le résumé. |
| T2 | 37 | 22 % d'échecs en dépôt de groupe contre 13 % | [Crossref](https://api.crossref.org/works/10.1002%2Fasi.23147) | C | Désormais lu : 275 personnes, 860 fichiers, 22 % contre 13 % (2014). |

### Tour 3

| Fichier | N° | Affirmation | Source | Verdict | Ce que dit la page (paraphrase) ou raison |
|---|---|---|---|---|---|
| T3 | 1 | WhatsApp : média reçu 7 jours, lien 5 minutes, 100 Mo et 5 Mo | [Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/media) | C | Confirmé ; les médias envoyés par l'API durent 30 jours. |
| T3 | 2 | HighLevel : gardés un an ; retrait WhatsApp à 7 et 30 jours | [annonce](https://highlevel.canny.io/changelog/whatsapp-media-retention-add-to-documents) | C | Conforme (26/12/2025). |
| T3 | 3 | HighLevel : « Add to Documents » sur la pièce | idem | C | Entrante ou sortante, enregistrée dans les documents du contact. |
| T3 | 4 | Demande d'enregistrement automatique (1 auteur, 2 votes) | [idées](https://ideas.gohighlevel.com/memberships/p/auto-save-whatsapp-attachments-to-file-upload-custom-fields-via-workflow-or-bot) | C | Le billet juge le geste manuel intenable à fort volume (01/04/2026). |
| T3 | 5h | Odoo WhatsApp : conversation avec les opérateurs ; rien sur le rangement | [Odoo](https://www.odoo.com/documentation/19.0/applications/productivity/whatsapp.html) | C | Discussion de groupe ouverte ; page lue en deux fois, rien sur les médias. |
| T3 | 6 | iOS : `share_target` non pris en charge, 3.2 à 27.3 | [caniuse](https://caniuse.com/mdn-manifests_webapp_share_target) | C | Non pris en charge sur iOS ; Chrome Android et ordinateur oui. |
| T3 | 7 | Raccourci visible dans la feuille de partage | [Apple](https://support.apple.com/guide/shortcuts/launch-a-shortcut-from-another-app-apd163eb9f95/ios) | C | Option d'affichage dans la feuille de partage. |
| T3 | 8 | Raccourci : POST avec JSON, formulaire ou fichier | [Apple](https://support.apple.com/guide/shortcuts/request-your-first-api-apd58d46713f/ios) | C | Confirmé ; rien sur l'authentification. |
| T3 | 9 | Export de discussion iPhone en .zip | [FAQ](https://faq.whatsapp.com/1180414079177245/?cms_platform=iphone) | C | Zip avec ou sans médias, vers Fichiers ou Notes. |
| T3 | 10 | Partage de fichiers sortant avec `navigator.share` | [MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/How_to/Share_data_between_apps) | C | Vérifier `canShare` avec des fichiers avant. |
| T3 | 11 | TWA Android : déclarations natives en plus | [Chrome](https://developer.chrome.com/docs/android/trusted-web-activity/web-share-target) | C | Service, métadonnée, filtre d'intention, ressource. |
| T3 | 12 | CGI art. 211 : dix ans (ventes, dépenses, livres, fiches) | [PDF DGI](https://www.finances.gov.ma/Publication/dgi/2024/cgi-2025-fr.pdf) | C | Lu dans le PDF, page 369 : « pendant dix (10) ans » (CGI 2025). |
| T3 | 13 | Compta électronique : support électronique ; perte sous 15 jours | idem | C | Vise les contribuables en compta électronique ; 30 jours si force majeure. |
| T3 | 14 | HubSpot : « Detach » garde le fichier dans la bibliothèque | [HubSpot](https://knowledge.hubspot.com/records/add-and-remove-attachments-from-records) | C | Vaut pour les pièces venues de l'outil Fichiers (maj 22/12/2025). |
| T3 | 15 | HubSpot : recherche, filtres, tri, lots | idem | C | Les quatre confirmés ; aussi « choisir existant » à l'ajout. |
| T3 | 16 | HubSpot : visibilité selon l'activité porteuse | idem | C | Droits de l'activité ; supprimer ou détacher selon l'origine. |
| T3 | 17 | Frappe : choisir un fichier existant dans « Library » | [forum](https://discuss.frappe.io/t/how-to-attach-an-existing-file-to-a-document/138345) | C | Trois participants, 03/12/2024. |
| T3 | 18 | Salesforce : un document sur plusieurs fiches | [Salesforce](https://developer.salesforce.com/docs/atlas.en-us.object_reference.meta/object_reference/sforce_api_objects_contentdocumentlink.htm) | INV | 403, non retenté. |
| T3 | 19h | Document Sets : fichiers par défaut, rien sur les manquants | [Microsoft](https://support.microsoft.com/en-us/sharepoint/libraries/introduction-to-document-sets) | C | Contenu par défaut, métadonnées partagées, instantané de versions. |
| T3 | 20 | Dropbox Transfer : sans compte, 7 ou 30 jours | [Dropbox](https://help.dropbox.com/share/dropbox-transfer) | C | 7 jours fixes en petites offres, 30 par défaut ailleurs. |
| T3 | 21 | Compteurs vues et téléchargements, alerte éteinte | [Dropbox](https://help.dropbox.com/share/sent-received-transfers) | C | Les deux confirmés. |
| T3 | 22 | CompanyCam : galerie au lien non modifiable ni désactivable | [blog](https://companycam.com/blog/sharing-photos) | C | Confirmé (01/02/2025) ; le support peut désactiver (voir T1-32). |
| T3 | 23 | Drive : sélection multiple, zip de 2 Go numérotés | [annonce](https://workspaceupdates.googleblog.com/2016/08/improvements-to-downloading-files-and-folders-in-Drive.html) | N | Chiffre de 2016 ; l'aide actuelle lue ne le dit pas. |
| T3 | 24 | Jira : « Download all » exclut champs et commentaires | [Atlassian](https://support.atlassian.com/jira-software-cloud/docs/download-all-attachments-in-the-attachments-panel) | C | Conforme. |
| T3 | 25 | Pipefy : champ obligatoire vide bloque la carte | [Pipefy](https://help.pipefy.com/en/articles/614653-moving-cards-through-the-pipe) | C | Aucune dérogation décrite. |
| T3 | 26 | Zoho : pièce obligatoire ou facultative par transition | [Zoho](https://help.zoho.com/portal/kb/articles/design-a-blueprint) | C | Désormais lu : obligatoire par défaut, peut être rendue facultative. |
| T3 | 27 | TaxDome : colonne Checklist et bouton de relance | help.taxdome.com | INV | Hôte non résolu. Résumé de moteur concordant, qui dit la fonction en bêta. |
| T3 | 28h | Process Street : tâche bloquante | [Process Street](https://www.process.st/stop-tasks/) | C | La suite reste désactivée ou cachée (25/10/2017). |
| T3 | 29h | Basecamp 2004 sans fichiers ni dossiers | [37signals](https://37signals.com/podcast/build-half-a-product-not-a-half-assed-project/) | C | Le fondateur le dit de mémoire, avec réserve. |
| T3 | 30h | Critère « it just doesn't matter », contesté | [SvN](https://signalvnoise.com/archives2/it_just_doesnt_matter) | C | Plusieurs commentaires le contestent (2006). |
| T3 | 31 | Sans versions, les révisions vont en commentaire | [SvN](https://signalvnoise.com/posts/3710-the-5-most-common-basecamp-workarounds) | C | La page dit l'absence de versions et propose ce contournement. |

## Compte par verdict

| Verdict | T1 | T2 | T3 | Total | dont « change un écran » (92) | dont « autres » (19) |
|---|---|---|---|---|---|---|
| CONFIRMÉ | 35 | 31 | 28 | 94 | 77 | 17 |
| NUANCÉ | 5 | 5 | 1 | 11 | 10 | 1 |
| NON RETROUVÉ (point entier) | 0 | 0 | 0 | 0 | 0 | 0 |
| INVÉRIFIABLE | 3 | 1 | 2 | 6 | 5 | 1 |
| Total | 43 | 37 | 31 | 111 | 92 | 19 |

Deux morceaux de points sont NR : la relecture de T2-9 et le nom tiré du contenu de T2-30.

## À retirer ou à reformuler

### Ne fondent aucune exigence tels qu'écrits

1. **T1-32 et la ligne « à garder » CompanyCam (galerie ou rapport désactivables)** : faux pour la galerie. Seule la
   chronologie se désactive ; une galerie partagée ne se coupe que par le support. C'est plutôt un « à éviter » (T3-22).
2. **T2-1 et la ligne « à éviter » SolarPlus (règle d'inclusion inverse)** : non établie. La page dit que le dossier
   poseur contient toute image ou PDF envoyé. Reste acquis : une case par pièce pour l'inclure ou l'omettre (T2-2).
3. **T2-9 (relecture avant création)** : la page ne décrit aucune relecture. Une étape de vérification serait notre choix.
4. **T1-37** : ne pas écrire qu'une métadonnée obligatoire rend les documents invisibles aujourd'hui.
5. **T2-18** : ne pas écrire que SharePoint n'a aucune alerte d'expiration. Le passage quotidien reste un bon choix
   technique, mais c'est le nôtre.
6. **T1-38** : ne pas présenter le lien multi-documents de Paperless comme un besoin non servi.
7. **T1-16** (et « ne pas compter dessus au Maroc ») : information de 2023, pas une contrainte actuelle établie.
8. **T2-30** : seuls les modèles de nom (date, lieu) sont prouvés.
9. **T2-32** : un seul éditeur vérifié (Valoon), argumentaire commercial, aucune voix d'utilisateur.
10. **T1-43** : la FFB ne conseille pas de garder une copie des photos.
11. **T3-23** : ne pas fixer une limite de produit sur un chiffre de 2016.
12. **Ligne « à garder » SiteCapture (PDF unique envoyé au financeur)** : la page ne le décrit que pour une intégration
    précise (portail Palmetto LightReach).
13. **Ligne « à éviter » Odoo (mode développeur)** : Studio et IA confirmés ; le mode développeur n'a pas été retrouvé
    dans les 100 000 premiers caractères (la fin n'a été interrogée que sur les alias).
14. **T1-22, T1-23, T1-34, T2-31, T3-18, T3-27** : invérifiables. Ne rien appuyer sur eux seuls (pour « déposer au
    doublon » : T2-22 suffit ; pour « compteur de pièces manquantes » : T1-2 et T2-4 suffisent).

### Confirmés, mais à borner dans l'exigence

- **Expiration WhatsApp (T3-1)** : concerne l'API Cloud (identifiant reçu par webhook 7 jours, média envoyé par l'API
  30 jours, lien 5 minutes). Elle ne dit rien des fichiers restés dans l'application WhatsApp d'un téléphone.
- **iPhone (T2-26, T3-6)** : la limite vaut pour une application web ; pas pour une application native. Les voies de
  remplacement (raccourci, sélecteur) n'ont été essayées sur aucun appareil.
- **Dix ans (T2-20, T3-12)** : prouvé sur le CGI **2025** ; éditions 2026 et 2027 non lues. L'article ne nomme ni photos,
  ni devis non facturés, ni contrats, et l'extrait lu ne fixe pas le point de départ des dix ans. Code de commerce,
  loi 9-88 et loi 09-08 non lus.
- **Odoo, fusion (T1-5)** : la fusion remplace les originaux ; à ne pas copier si la pièce sert de preuve.
- **Trois points passent de « résumé » à « page lue »** et peuvent désormais fonder une exigence : T1-39, T2-37, T3-26.

### Non recontrôlé

- Les pourcentages du contre-argument du tour 1 (56 à 68 % contre 4 à 15 %) : hors points de donnée, et le résumé
  Crossref rendu ne les donne pas. Ne pas les citer.
