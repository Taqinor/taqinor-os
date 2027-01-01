# Documents, tour 2, lane `D-fonctions` (recherche web du 01/01/2027)

Question : qu'offrent les meilleurs outils de gestion de documents, généralistes et intégrés à un logiciel de gestion ou
de chantier ? Ce tour cherche ailleurs que le tour 1 (autres éditeurs, solaire, vie du document dans le temps, capture).

Limites à lire avant d'utiliser : les pages ont été lues par WebFetch, qui rend un **résumé extrait par un petit modèle**.
Les citations viennent de cet extrait ; le recontrôle doit les rouvrir. Budget : 28 recherches (mode standard), 35 pages
neuves ouvertes avec du texte (dont 6 pauvres), 2 PDF illisibles, 1 page vide.

## Sources ouvertes

Étude approfondie (4 familles)
- SolarPlus (solaire) : https://solarplus.zendesk.com/hc/en-us/articles/10916014562447-Job-Packs-for-Installers ; https://solarplus.zendesk.com/hc/en-us/articles/10916044446095-System-manuals-handover-packs-for-customers
- SiteCapture (solaire, photos) : https://sitecapture.zendesk.com/hc/en-us/articles/35307206340755-Getting-Started-with-SiteCapture-Light ; http://www.pv-magazine.com/2026/03/23/sitecapture-launches-ai-tool-to-automate-solar-field-documentation/
- Alobees (BTP, français) : https://intercom.help/alobees/fr/articles/10375587-organiser-vos-documents ; https://intercom.help/alobees/fr/articles/10375572-ajouter-un-document
- ServiceM8 (services à domicile) : https://support.servicem8.com/help-center/servicem8-add-ons/servicem8-add-ons/how-supplier-invoice-importing-works.md ; https://support.servicem8.com/help-center/servicem8-add-ons/servicem8-inbox/how-work-order-scanning-works.md

Survol
- Solaire et réception : https://www.surgepv.com/blog/solar-handover-pack ; https://www.fieldwire.com/blog/solar-installation-documentation-inspections/ ; https://truescreen.io/fr/cas-d-utilisation/reception-installation-solaire-stockage/
- Vie du document : https://support.google.com/drive/answer/2409045?hl=en ; https://mpulsesoftware.com/?p=26551 ; https://nextcloud.com/blog/controlling-file-retention-on-files-uploaded-with-the-outlook-add-in/ ; https://techcommunity.microsoft.com/discussions/sharepoint_general/sharepoint-online-doucment-expiration-alerts/142880 ; https://help.dropbox.com/security/dropbox-sign-audit-trail-overview ; https://www.lavieeco.com/pouvoirs/delai-de-conservation-des-documents-comptables/
- Doublons, suivi, lots : https://commercial.veevavault.help/en/gr/21893/ ; https://www.pandadoc.com/blog/how-to-track-documents/ ; https://learn.ineight.com/Document_Enhanced/Content/Document/doc_register/Downloading_Documents_in_Bulk.htm
- Capture : https://developer.chrome.com/docs/capabilities/web-apis/web-share-target ; https://bugs.webkit.org/show_bug.cgi?id=194593
- Français : https://www.obat.fr/blog/ged-artisan-tpe-batiment/ ; https://www.obat.fr/blog/photo-chantier/ ; https://www.forumconstruire.com/construire/topic-469981-probleme-attestation-conformite.php
- Navigation contre recherche : https://api.crossref.org/works/10.1145%2F1402256.1402259 ; https://econpapers.repec.org/RePEc:bla:jamist:v:61:y:2010:i:12:p:2426-2441 ; http://www.emerald.com/ajim/article/72/1/130-147/41279 ; https://eprints.whiterose.ac.uk/106624

Ouvertes mais pauvres (ne fondent rien) : deux pages de questions support.servicem8.com (pièces sur une tâche ; e-mails
externes) ; https://web.dev/articles/files/receive-shared-files ; https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/share_target ;
https://www.photovoltaique.info (reprise de chantier, liste non atteinte) ; https://dev.to (présentation d'un robot
WhatsApp, n'explique pas le classement). Illisibles : deux PDF (microsoft.com CHI 2009, par.nsf.gov) ; zendy.io (vide).

## Sources refusées

| Site | Réponse |
|---|---|
| support.opensolar.com | 403 (deux pages demandées dans le même lot, avant de connaître le refus) |
| help.tradifyhq.com | 403 |
| pro.houzz.com | 429 |
| forum.quechoisir.org | 403 |
| cris.iucc.ac.il | 403 |
| www.ideals.illinois.edu | 403 |
| repository.mmu.ac.uk | 403 |
| sllb2b.zendesk.com, swiftscanapp.zendesk.com, blog.thegrizzlylabs.com | ne se résolvent pas |
| valoon.chat, www.kraaft.com, blog.jestor.com | ne se résolvent pas |
| docs.nextcloud.com, archdesk.com, helpguide.simprogroup.com, help.mediaflow.com | ne se résolvent pas |
| my-compliance.co.uk, www.fiscamaroc.com, empower.m-files.com | ne se résolvent pas |
| servicem8.zendesk.com | renvoi vers une page de connexion, non suivi |

## Produits étudiés : à garder / à éviter

### SolarPlus (dossier de chantier solaire)
| | Fonction | Problème résolu pour une petite équipe |
|---|---|---|
| À garder | Un bouton produit le « dossier poseur » en PDF : client, schéma unifilaire, calepinage, plan de site, nomenclature, fiches techniques | Le poseur n'assemble rien à la main |
| À garder | Un « manuel de remise » au client : mesures de mise en service, numéros de série, déclaration, certificats ; envoyé par e-mail ou téléchargé | La remise de fin de chantier est une seule pièce |
| À garder | Case par pièce « inclure » ou « omettre du manuel » | Les photos internes ne partent pas chez le client par mégarde |
| À garder | Devis accepté : les pièces signées vont dans l'onglet Fichiers du contact | Personne ne classe le devis signé |
| À éviter | Règle d'inclusion inverse selon le dossier (opt-in au dossier poseur, opt-out au manuel) | Deux habitudes contraires à retenir |

### SiteCapture (photos de chantier solaire)
| | Fonction | Problème résolu |
|---|---|---|
| À garder | Photos et pièces obligatoires : l'envoi depuis le terrain est bloqué tant qu'il en manque | On ne revient pas sur le toit pour une photo oubliée |
| À garder | Un PDF unique des photos, envoyé au financeur | La preuve part sans montage |
| À éviter | Blocage strict sans dérogation décrite (rien lu sur une sortie de secours) | Risque de photo bidon pour débloquer (déduction, non sourcée) |

### Alobees (BTP français)
| | Fonction | Problème résolu |
|---|---|---|
| À garder | Dossiers libres et droits par rôle ou par personne | Le terrain ne voit pas les pièces sensibles |
| À éviter | Ajout de document impossible depuis l'application mobile (web seulement, pack standard) | La pièce reste dans le téléphone |

### ServiceM8 (classement de ce qui arrive par e-mail)
| | Fonction | Problème résolu |
|---|---|---|
| À garder | Facture fournisseur rattachée seule au chantier dont le numéro figure au bon de commande | Aucun classement manuel |
| À garder | Sans correspondance, la pièce attend dans une boîte « à classer » | Rien n'est perdu ni rangé au hasard |
| À garder | PDF reçu lu automatiquement, fiche préremplie, vérifiée avant création | Pas de ressaisie |

## Points de donnée

« s.d. » = sans date sur la page, lue le 01/01/2027.

| n° | axe | produit | ce qui est dit | rôle de l'auteur | URL | date | page lue ou résumé |
|---|---|---|---|---|---|---|---|
| 1 | F | SolarPlus | Dossier poseur PDF généré au clic, avec fiches techniques ; pièces ajoutées seulement si « Include in Manual » | éditeur (aide) | solarplus job packs | 20/12/2026 | lue |
| 2 | F | SolarPlus | Manuel de remise : résultats de mise en service, numéros de série (collage, CSV, photo), certificats ; « Omit from Manual » | éditeur (aide) | solarplus handover | 20/12/2026 | lue |
| 3 | F | SolarPlus | À l'acceptation du devis, les documents signés sont enregistrés dans l'onglet Files du contact | éditeur (aide) | idem | 20/12/2026 | lue |
| 4 | F | SiteCapture | « Complete all required photos and documentation » avant de pouvoir envoyer depuis le terrain | éditeur (aide) | sitecapture light | 31/12/2026 | lue |
| 5 | F | SiteCapture | Analyse des photos : composants, texte des étiquettes, alerte de photo manquante avant de partir | presse (annonce éditeur) | pv-magazine | 23/03/2026 | lue |
| 6 | F | Alobees | Dossiers et accès : « restreindre l'accès aux documents en fonction des rôles » | éditeur (aide) | alobees organiser | 30/01/2025 | lue |
| 7 | S | Alobees | « Cette fonctionnalité n'est pas disponible depuis l'application mobile. » (ajout de documents) | éditeur (aide) | alobees ajouter | 30/01/2025 | lue |
| 8 | F | ServiceM8 | Numéro de commande égal au numéro de chantier : « automatically attached to that Job » ; sinon boîte à classer | éditeur (aide) | servicem8 supplier invoice | s.d. | lue |
| 9 | F | ServiceM8 | PDF reçu par e-mail analysé, fiche préremplie, relue avant de continuer | éditeur (aide) | servicem8 work order | s.d. | lue |
| 10 | F | Guide solaire | Huit familles dans le dossier de remise (plans, garanties, mise en service, suivi, entretien, autorisations, commercial, contacts) | éditeur (blog) | surgepv | maj 04/11/2026 | lue |
| 11 | F | Guide solaire | « Product and performance warranties are different promises » : les suivre à part, avec émetteur et point de départ | éditeur (blog) | surgepv | maj 04/11/2026 | lue |
| 12 | F | Guide solaire | Constituer le dossier au fil du projet : « handover is a final reconciliation » | éditeur (blog) | surgepv | maj 04/11/2026 | lue |
| 13 | S | Enquête citée (solaire) | 60 % des répondants ont dû refaire un déplacement pour des photos manquantes (chiffre de seconde main) | éditeur (blog) citant une enquête 2025 | fieldwire | 24/02/2026 | lue |
| 14 | F | TrueScreen | Réception : photos des plaques et numéros de série, attestations et notices importées, double signature, horodatage et GPS | éditeur (page produit) | truescreen.io | s.d. (© 2026) | lue |
| 15 | F | Google Drive | « A version might be permanently deleted after 30 days or if there are 100 newer versions. » ; épingler « Keep forever » | éditeur (aide) | support.google.com 2409045 | s.d. | lue |
| 16 | F | Conformité (MPulse) | Rappels à 30, 14, 7 et 1 jour avant expiration ; escalade puis blocage | éditeur (blog) | mpulsesoftware | 18/08/2026 | lue |
| 17 | F | Conformité (MPulse) | Chaque dépôt crée une version : « never overwriting the prior file » | éditeur (blog) | idem | 18/08/2026 | lue |
| 18 | S | SharePoint | Pas d'alerte d'expiration native ; « it only fires when something happens to a file » ; contournement : flux quotidien | utilisateurs et bénévoles (forum, 5 participants) | techcommunity 142880 | 08/01/2018, relance 09/12/2020 | lue |
| 19 | F | Nextcloud | Conservation par étiquette : suppression N jours après la création, étiquette posée et cachée par l'administrateur | éditeur (blog) | nextcloud.com | 21/11/2018 (ancien) | lue |
| 20 | F | Loi marocaine | Pièces comptables et doubles des factures de vente gardés dix ans (article 211 du CGI) | presse économique | lavieeco | 29/03/2018, maj 22/12/2022 | lue |
| 21 | F | Dropbox Sign | Preuve de signature jointe au document signé, ou en fichier séparé ; empreinte du PDF | éditeur (aide) | help.dropbox.com | maj 10/11/2026 | lue |
| 22 | F | Veeva Vault | Au dépôt, comparaison par empreinte ; jusqu'à cinq doublons montrés : continuer ou reprendre l'existant | éditeur (aide) | veevavault 21893 | s.d. | lue |
| 23 | F | PandaDoc | « As soon as a recipient opens your document, PandaDoc sends a notification. » ; chronologie des ouvertures | éditeur (blog) | pandadoc | 02/09/2026 | lue |
| 24 | F | InEight | Téléchargement en lot en ZIP, groupé par numéro ou type ; au-delà de 100, file d'attente ; tableau des métadonnées | éditeur (aide) | learn.ineight.com | s.d. | lue |
| 25 | F | Chrome (application web) | Recevoir un fichier partagé : « has to be installed » ; Android et ordinateur | éditeur navigateur (doc) | developer.chrome.com | s.d. | lue |
| 26 | F | WebKit / iOS | Réception d'un partage par une application web : statut « NEW », non livrée par Safari | suivi de bogues (primaire) | bugs.webkit.org 194593 | dernier commentaire 04/12/2026 | lue |
| 27 | S | Obat | « Des plans introuvables, un PV de réception égaré » ; devis et factures rattachés d'eux-mêmes au dossier | éditeur (argumentaire) | obat.fr GED | maj 09/07/2025 | lue |
| 28 | F | Obat | La photo de chantier « fait office de preuve » | éditeur (blog) | obat.fr photo | maj 11/08/2026 | lue |
| 29 | S | Client solaire (France) | Installateur fermé avant le certificat : attestation non visée, la cliente doit faire la démarche seule | particuliers (forum, 6 participants) | forumconstruire 469981 | 12/12/2023 | lue |
| 30 | F | SwiftScan, Genius Scan | Noms de fichier par modèle (date, lieu) ou proposés d'après le contenu | éditeurs | swiftscanapp.zendesk.com ; blog.thegrizzlylabs.com | s.d. | **résumé** (hôtes injoignables) |
| 31 | F | M-Files | Avertit si le même contenu existe ; glisser sur l'ancien crée une version | éditeur | help.m-files.com | s.d. | **résumé** |
| 32 | F | Valoon, Kraaft | Photos des groupes WhatsApp ou de l'application classées d'elles-mêmes par projet | éditeurs | valoon.chat ; kraaft.co | s.d. | **résumé** (hôtes injoignables) |
| 33 | S | Navigation | Étude 2008 : la plupart des fichiers retrouvés en parcourant les dossiers, la recherche en dernier recours | chercheurs (revue ACM) | crossref 1402256.1402259 | 10/2008 | lue (résumé d'article rendu par l'extracteur) |
| 34 | S | Navigation | 296 participants, 1 131 fichiers : 94 % retrouvés, 14,76 s en moyenne ; profondeur et taille des dossiers pèsent | chercheurs (revue JASIST) | econpapers | 2010 | lue (résumé d'article) |
| 35 | S | Fichiers partagés | 289 participants, 1 557 recherches : versions multiples, équipe nombreuse, profondeur, ancienneté nuisent | chercheurs (revue AJIM) | emerald 72/1/130 | 2020 | lue (résumé d'article) |
| 36 | S | Navigation | IRM : parcourir des dossiers mobilise les zones de l'orientation spatiale, moins le langage | chercheurs (Scientific Reports) | eprints.whiterose 106624 | 2015 | lue (résumé d'article) |
| 37 | S | Fichiers partagés | 22 % d'échecs en dépôt de groupe contre 13 % en fichiers personnels | chercheurs | via recherche | 2014 | **résumé** |

Aucun point d'axe B (beauté) : objet de la lane `D-facilite-beaute`.

## Ce qui revient le plus

Comptage par sources distinctes lues à ce tour ; la plupart sont des éditeurs (offres, pas voix d'utilisateurs).

| Thème | Sources lues | Points |
|---|---|---|
| Un paquet de documents produit d'un coup (dossier poseur, remise client, PDF de photos) | 4 (SolarPlus, SiteCapture, SurgePV, TrueScreen) | 1, 2, 4, 10, 14 |
| Pièces exigées et contrôle de complétude avant de clore | 4 (SiteCapture, pv-magazine, TrueScreen, SurgePV) | 4, 5, 12, 14 |
| Échéances de pièces et de garanties, rappels | 3 (MPulse, SurgePV, fil SharePoint) ; anecdote côté utilisateurs | 11, 16, 18 |
| Classement automatique de ce qui arrive (signé, reçu par e-mail) | 3 (SolarPlus, ServiceM8, Obat) | 3, 8, 9, 27 |
| Historique des versions, ne rien écraser, doublons | 3 (Drive, MPulse, Veeva) | 15, 17, 22 |
| Preuve et conservation (horodatage, signature, dix ans) | 4 (TrueScreen, Dropbox Sign, La Vie Éco, Obat) | 14, 20, 21, 28 |

## Nouveau par rapport au tour 1

Thèmes NEUFS
1. **Dossiers composés** : le dossier poseur et le dossier de remise au client assemblés depuis les pièces du chantier,
   avec une case « inclure » par pièce.
2. **Complétude** : liste de pièces attendues par type de chantier qui bloque ou alerte avant de quitter le site.
3. **Échéances et garanties** : date d'expiration, rappels échelonnés, garantie produit distincte de la garantie de
   performance. Un rappel doit être un passage quotidien, pas un déclencheur au changement du fichier (point 18).
4. **Conservation légale au Maroc** : dix ans pour les factures et pièces comptables (point 20). Une corbeille ou une
   purge ne doit pas les atteindre. À vérifier sur le texte en vigueur : la source date de 2022.
5. **Doublons au dépôt** (empreinte du contenu) et proposition de nouvelle version.
6. **Boîte « à classer »** pour ce que l'automatisme n'a pas su rattacher.
7. **iOS** : une application web ne peut pas recevoir « Partager vers » depuis WhatsApp (points 25, 26).

Constats du tour 1
- Confirmé : la pièce se range par la fiche métier (points 3, 8, 27).
- Confirmé par une seconde source : prévenir quand le destinataire ouvre le document (Axonaut seul au tour 1 ; point 23).
- Confirmé : capture au téléphone attendue. Contre-exemple à éviter : Alobees (point 7).
- **Nuancé** : « partager vers » (JobNimbus, application native) n'est pas transposable tel quel à une application web sur
  iPhone (point 26). Sur Android, oui, après installation (point 25). Il faut un bouton de dépôt dans l'application.
- **Confirmé de source primaire** : les gens parcourent les dossiers plus qu'ils ne cherchent (point 33). Les
  pourcentages cités au tour 1 (56 à 68 % contre 4 à 15 %) ne sont **pas** revérifiés.
- Nouveau complément : le dossier partagé fait échouer davantage (points 35, 37), surtout avec versions multiples et
  profondeur.

## Contre-argument

Deux, à opposer aux thèmes neufs.
1. Contre « tout miser sur la recherche et les filtres » : l'étude de 2008 (point 33) montre qu'un meilleur moteur ne
   réduit guère le classement en dossiers. Mais les dossiers partagés échouent plus (point 35) : une arborescence fixe,
   peu profonde, posée par la fiche métier, répond aux deux. Limite : études sur des fichiers, pas sur un ERP.
2. Contre les pièces obligatoires bloquantes : aucune source lue ne mesure leur effet négatif. **Aucun trouvé** pour ce
   point ; requêtes essayées : « Scoop solar site survey app photos documents auto-organized project, required photo
   checklist », « SiteCapture solar photo documentation help required photos report PDF commissioning ». Le seul indice
   reste celui du tour 1 (métadonnées obligatoires sautées dans SharePoint).

## Zones minces

1. **Voix des petites équipes** : toujours presque rien (un fil SharePoint de 2018, un fil d'attestation côté client).
   forum.quechoisir.org refuse ; aucun témoignage d'artisan trouvé en français. L'arabe n'a pas été cherché à ce tour.
2. **WhatsApp vers la fiche** : seulement des éditeurs en résumé, hôtes injoignables. Rien de lu sur l'API WhatsApp
   Business comme entrée de documents.
3. **Nommage automatique** : SwiftScan et Genius Scan vus en résumé seulement.
4. **Alertes d'échéance dans les logiciels de métier** : ni Houzz Pro, Buildxact, ServiceM8 ni simPRO n'ont rien montré
   (refus ou absent).
5. **OpenSolar, Aurora, Scoop** : non lus (refus ou absence de résultat).
6. **Aperçu dans la page, actions en lot (déplacer, renommer), plans versionnés** : à peine couverts.
7. **Droit marocain** : texte officiel du CGI et loi 9-88 non lus ; durée applicable aux contrats, photos et dossiers
   techniques non trouvée ; protection des données (CNDP) non cherchée.
8. **Hors ligne sur le toit** : rien de neuf.
