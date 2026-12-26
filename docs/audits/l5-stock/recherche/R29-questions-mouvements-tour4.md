# R29 — Réponses aux 8 questions de l'amélioration 1 « Mouvements » (tour 4, 26/12/2026)

**Limite.** Outil `WebSearch` seul, aucune page ouverte : **tous les points sont des (résumé)**, reformulés par le moteur, jamais des citations. Le rattachement d'une phrase à une URL peut être faux. Colonne « Qui » : U = utilisateur, E = éditeur, fabricant ou vendeur (promesse ou mode d'emploi, pas un avis), T = tiers (article, blog, mémoire, texte). Les conseils que le moteur ajoutait de lui-même ne sont pas repris comme points.

**Décompte** : 24 recherches sur 24 (mode standard). Questions : celles de la partie 3 de `../amelioration/A1-mouvements.md`.

---

## Q1. Comment éviter de sortir deux fois (au chargement, puis à la pose) ?

Requêtes : (a) `van stock transfer vs job issue inventory double deduction installer software` · (b) `field service software parts loaded to truck then used on job deducted twice inventory reserved allocated forum` · (c) `Odoo OR Jobber OR ServiceTitan transfer warehouse to technician van consume materials on job stock counted twice` · (d) `Odoo field service product used on task already moved to van location avoid double delivery sales order reserved stock not released manual consumption` · (e) `job material left on truck not used still shows reserved for job technician software complaint reddit electrician solar inventory returns`

| Id | Axe | Qui | Ce qui est dit (résumé) | Produit | Source |
|---|---|---|---|---|---|
| R29-01 | Fonction | E | Dépôt vers camionnette = deux mouvements marqués « Transfer », sans chantier ; la pièce posée est ensuite déduite de la camionnette, avec le chantier et son coût. (résumé) | Archdesk | https://archdesk.com/product/best-practices/van-stock-for-engineers |
| R29-02 | Fonction | E | Le transfert reste ouvert : quand une partie est consommée il passe « In Use », la quantité consommée va sur la facture, le reste demeure sur le transfert (ou passe dans un nouveau transfert lié au même chantier). (résumé) Fonctions en partie annoncées « à venir » selon la même aide. | ServiceTitan | https://help.servicetitan.com/docs/record-inventory-consumption-transferred-materials-servicetitan-field-mobile-app |
| R29-03 | Fonction | E | À la clôture du chantier, l'application avertit des transferts dont des quantités ne sont pas consommées. (résumé) | ServiceTitan | https://help.servicetitan.com/docs/record-inventory-consumption-transferred-materials-servicetitan-field-mobile-app |
| R29-04 | Fonction | E | Le non-utilisé revient par un « transfert inverse » du chantier ; après export comptable ce n'est plus possible, il faut un retour au dépôt. (résumé) | ServiceTitan | https://help.servicetitan.com/docs/job-transfers-and-install-requisition-faq.md |
| R29-05 | Facilité | E | Conseil de l'éditeur : noter la consommation au fil de la pose, pas à la fin du chantier. (résumé) | ServiceTitan | même page que R29-02 |
| R29-06 | Fonction | U | Un utilisateur voit encore, après des chantiers terminés, leur matériel sur la camionnette ; on lui répond que la baisse dépend du flux suivi. (résumé) | ServiceTitan | community.servicetitan.com, https://community.servicetitan.com/t5/Inventory/Tech-Inventory/m-p/48644 (rattachement au fil incertain) |
| R29-07 | Fonction | U | Comment traiter le matériel acheté pour un chantier, non utilisé et gardé sur la camionnette : la réponse dépend d'un réglage de l'article. (résumé) | ServiceTitan | https://community.servicetitan.com/t5/Inventory/accounting-for-unused-PO-items/td-p/21271 |
| R29-08 | Fonction | U | Des pièces sorties du dépôt mais non consommées sur l'ordre de travail doivent être retirées à la main de la camionnette au retour ; jugé intenable à grande échelle. (résumé) | Salesforce Field Service | https://trailhead.salesforce.com/trailblazer-community/feed/0D5KX00000pPFvx0AG |
| R29-09 | Fonction | U | Le stock n'est pas contrôlé à l'ajout sur l'intervention (on peut consommer plus que le disponible) et ne baisse pas toujours à la clôture. (résumé) | Odoo Field Service | https://www.odoo.com/forum/help-1/stock-amount-not-considered-when-adding-products-to-a-field-service-is-this-normal-175701 |
| R29-10 | Fonction | E | Marquer l'intervention « faite » met le stock à jour et valide la livraison : un seul événement fait la sortie. (résumé) | Odoo Field Service | https://www.odoo.com/documentation/18.0/applications/services/field_service/product_management.html |
| R29-11 | Fonction | E | Modèle de la communauté : emplacement de stock → emplacement véhicule → client ; la camionnette est un lieu à part. (résumé) | OCA fieldservice_vehicle_stock | https://pypi.org/project/odoo-addon-fieldservice-vehicle-stock/ |
| R29-12 | Fonction | E | Module vendu qui réserve le stock par intervention, prépare les transferts vers camionnette et rapproche sorti et consommé. (résumé) | Job Material Reservation & Van Stock (Odoo Apps) | https://apps.odoo.com/apps/modules/18.0/job_material_reservation_stock |

**VERDICT : réponse appuyée** (la camionnette est un lieu ; le chargement est un transfert ; seule la consommation déduit) par 6 points d'éditeurs (R29-01, 02, 04, 10, 11, 12), et 4 points d'utilisateurs (R29-06 à 09) montrent que la couture fuit quand même. Aucun point ne dit qu'un produit empêche à lui seul la double sortie.
**Pour l'écran** : « Charger » laisse le chargement ouvert sur le chantier et la clôture montre « chargé / posé / à rendre », avec avertissement tant qu'il reste quelque chose.

## Q2. Comment corrige-t-on une erreur au téléphone ?

Requêtes : (a) `undo stock movement mobile app warehouse correct mistake after scan` · (b) `inventory app scanned wrong quantity how to reverse transaction on phone Sortly OR inFlow OR Zoho forum` · (c) `warehouse scanner app "undo last scan" delete scanned line before posting user review`

| Id | Axe | Qui | Ce qui est dit (résumé) | Produit | Source |
|---|---|---|---|---|---|
| R29-13 | Facilité | E | Juste après l'enregistrement d'une quantité, un message en bas d'écran propose « Undo ». (résumé) | Sortly | https://help.sortly.com/hc/en-us/articles/36955207860507-How-do-I-undo-an-action-in-Sortly |
| R29-14 | Fonction | E | L'annulation reste visible dans l'historique sous « Undo Update Quantity », avec un motif. (résumé) | Sortly | même page |
| R29-15 | Fonction | E | Depuis le journal, « Undo update » crée un ajustement inverse lié au rapport d'origine, n'efface rien, ne défait que ce changement, et ne peut pas être annulé deux fois. (résumé) | EasyScan | https://easyscan.506.io/doc/undo-inventory-changes |
| R29-16 | Facilité | E | On annule les scans un par un en partant du dernier ; chaque annulation retire exactement ce que ce scan avait ajouté. (résumé) | Stockie | https://stockie.helpscoutdocs.com/article/139-scanning-items-in-when-you-receive |
| R29-17 | Fonction | T | Conseil : avant validation, supprimer la ligne ; après, mouvement inverse ; l'annulation par le responsable peut être bornée en quantité ou en délai. (résumé) | Cleverence | https://www.cleverence.com/jobs-tasks/undo-a-system-mistake-without-calling-it-4732 |
| R29-18 | Facilité | U | Demande d'un bouton pour supprimer une ligne : après un mauvais numéro de série scanné, il faut remettre la quantité à zéro ou annuler toute l'opération. (résumé) | Odoo Barcode | https://www.odoo.com/forum/barcode-scanner-17/delete-the-line-in-the-barcode-app-221102 |
| R29-19 | Fonction | U | Quantité reçue fausse : pas de chemin simple trouvé, seulement des contournements lourds. (résumé) | Zoho Inventory | https://help.zoho.com/portal/en/community/topic/record-less?page=78 (rattachement au fil incertain) |
| R29-20 | Fonction | E | Par défaut, un mouvement validé ne s'annule pas ; des modules ajoutent un « retour » qui garde l'intégrité. (résumé) | Odoo | https://apps.odoo.com/apps/modules/18.0/stock_picking_reset_draft |

**VERDICT : réponse appuyée** (deux temps : avant validation, retirer la ligne ou le dernier scan ; après, « Annuler » immédiat qui écrit un mouvement inverse visible et lié) par 4 points d'éditeurs (R29-13 à 16), 1 de tiers, 2 d'utilisateurs qui se plaignent de l'absence du geste.
**Pour l'écran** : message « Enregistré · Annuler » après validation, et chaque ligne scannée retirable avant.

## Q3. Le bon de sortie au Maroc : quels champs, qui signe ?

Requêtes : (a) `bon de sortie matériel chantier modèle signature magasinier Maroc` · (b) `bon de sortie de stock modèle champs demandeur magasinier visa réceptionnaire chantier véhicule` · (c) `décharge de matériel chantier signature chef d'équipe remise matériel électricien modèle "bon de sortie" camionnette Maroc BTP magasinier contresigne`

| Id | Axe | Qui | Ce qui est dit (résumé) | Produit | Source |
|---|---|---|---|---|---|
| R29-21 | Fonction | T | Dans une régie marocaine (RADEEC, Settat), un bon de sortie est établi pour chaque livraison de matériel à l'équipe utilisatrice : service demandeur, date, imputation, désignation, code article, quantités livrées. (résumé) | Papier | https://www.memoireonline.com/04/12/5642/m_Rapport-de-stage-dans-la-RADEEC-du-Settat-Maroc5.html |
| R29-22 | Fonction | T | Au même endroit, tout mouvement (réception, sortie, rentrée) passe par un bon ; il existe un bon distinct pour le matériel rapporté. (résumé) | Papier | même page |
| R29-23 | Fonction | T | Fiche générique « Bon de sortie magasin » : numéro, demandeur, magasinier, référence, quantité demandée et quantité sortie, case « Visa Magasinier » et validation de réception. Pays non précisé. (résumé) | Modèle | https://fr.scribd.com/document/547295187/BS |
| R29-24 | Fonction | T | Des offres d'emploi marocaines de magasinier demandent de faire viser les bons de sortie d'outils et de pièces à chaque sortie. (résumé) | Métier | rekrute.com (résumé de la recherche a ; annonce précise incertaine) |

**VERDICT : réponse partielle** (numéro, date, demandeur ou équipe, imputation, désignation, code, quantités, visa du magasinier et réception : 4 points de tiers, dont 2 d'une seule régie publique ; rien d'un installateur marocain, rien sur le véhicule ni la signature du chef d'équipe).
**Pour l'écran** : le bon porte un numéro, « Pour » (chantier et équipe), « Remis à » et « Saisi par », avec deux cases de signature sur l'impression.

## Q4. Que montre-t-on quand un envoi en attente est refusé au retour du réseau ?

Requêtes : (a) `offline inventory app conflict insufficient stock when sync resumes` · (b) `offline-first app sync error rejected transaction UX "failed to sync" queue show user retry or edit design pattern` · (c) `Odoo barcode offline sync error not enough stock technician complaint pending transfer lost`

| Id | Axe | Qui | Ce qui est dit (résumé) | Produit | Source |
|---|---|---|---|---|---|
| R29-25 | Facilité | T | L'échec silencieux est l'erreur classique : l'utilisateur croit que c'est enregistré et ça ne part jamais. (résumé) | Conception hors ligne | https://appmaster.io/blog/offline-first-background-sync-conflict-retries-ux |
| R29-26 | Facilité | T | Montrer des états par élément : en attente, envoi, envoyé, échoué. (résumé) | Conception | résumé de la recherche b (page précise incertaine) |
| R29-27 | Fonction | T | Un état « à revoir » pour ce que le serveur a refusé : l'élément se corrige et se renvoie, il ne disparaît pas. (résumé) | AppMaster | https://appmaster.io/blog/offline-first-background-sync-conflict-retries-ux |
| R29-28 | Fonction | T | Séparer l'erreur passagère (on réessaie) du refus définitif (l'affichage optimiste est annulé). (résumé) | TanStack DB | https://tanstack.com/db/latest/docs/guides/offline-transactions |
| R29-29 | Fonction | E | L'utilisateur sélectionne la ligne en erreur de synchronisation et relance depuis la barre de commandes. (résumé) | Microsoft Power Apps | https://learn.microsoft.com/ka-ge/power-apps/mobile/resolve-sync-conflicts |
| R29-30 | Fonction | E | Une liste des enregistrements qui ont un problème de synchronisation est consultable. (résumé) | Oracle CX Sales | https://docs.oracle.com/en/cloud/saas/sales/cocsm/what-happens-if-there-s-an-issue-when-your-offline-updates.html |
| R29-31 | Fonction | E | Envoyer les écarts (−24), pas le total recompté : sinon le dernier arrivé écrase l'autre. (résumé) | PowerSync | https://docs.powersync.com/handling-writes/custom-conflict-resolution |

**VERDICT : réponse partielle** (élément gardé, état « refusé » avec la raison, corriger ou abandonner : 2 points d'éditeurs et 4 de tiers ; aucun utilisateur de logiciel de stock ne raconte ce cas).
**Pour l'écran** : la ligne refusée reste en rouge avec la raison du serveur, « Corriger » et « Abandonner ».

## Q5. Comment note-t-on le reste d'une bobine ?

Requêtes : (a) `câble au mètre sortie de stock touret entamé application mobile électricien` · (b) `cable drum remaining length tracking electricians record meters left on reel after job app mark on drum` · (c) `logiciel gestion de stock touret longueur restante par touret découpe câble électricien chutes réutilisables avis`

| Id | Axe | Qui | Ce qui est dit (résumé) | Produit | Source |
|---|---|---|---|---|---|
| R29-32 | Fonction | E | Chaque touret est un lot avec sa longueur ; le préparateur voit ce qui reste sur chacun ; le choix du touret à couper n'est pas automatique. (résumé) | Odoo (intégrateur Octura) | https://octurasolutions.com/fr/odoo-for-electrical-wholesale |
| R29-33 | Fonction | E | Un compteur fixé au touret envoie la longueur de chaque coupe à une application (390 € HT annoncés). (résumé) | Aufmaster | https://shop.helukabel.com/uk-en/aufmaster |
| R29-34 | Facilité | T | Sur chantier, les coupes se notent encore surtout au papier, et c'est jugé fastidieux. (résumé) | Câble | https://control.com/news/accurately-record-cable-cuts-with-aufmaster-and-helukabel/ |
| R29-35 | Fonction | U | Des électriciens lisent le marquage métrique du câble : la différence entre les deux bouts donne le reste, mais il faut aligner les marques et la précision est mise en doute. (résumé) | Forum d'électriciens | https://forums.mikeholt.com/posts/2638512/reactions (rattachement au message incertain) |
| R29-36 | Fonction | E | Touret connecté qui remonte la longueur restante à l'ERP, à l'état de pilote en 2020. (résumé) | Nexans | https://ebmag.com/the-connected-drum-brings-cable-reels-into-the-21st-century |

**VERDICT : réponse partielle** (un touret = une fiche avec sa longueur restante, saisie ou lue sur la gaine : 1 point d'utilisateur, 3 d'éditeurs, 1 de tiers ; rien sur le geste au téléphone).
**Pour l'écran** : à la pose, offrir « Il reste … m sur ce touret » (saisie directe) à côté de « Posé … m ». Construction plus tard.

## Q6. Que devient ce qui n'est pas prêt ?

Requêtes : (a) `pick list mobile "mark all as picked" partial pick confirm remaining UX` · (b) `Odoo validate transfer not all products picked backorder prompt "create backorder" users confused partial delivery`

| Id | Axe | Qui | Ce qui est dit (résumé) | Produit | Source |
|---|---|---|---|---|---|
| R29-37 | Fonction | E | Deux actions distinctes : « tout marquer fait » (partiels et zéros) et « marquer les partiels faits », avec une fenêtre de confirmation. (résumé) | NetSuite | https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_0123020409.html |
| R29-38 | Fonction | E | Le reste se scinde, se déclare manquant ou passe en reliquat. (résumé) | Oracle mobile | https://docs.oracle.com/en/cloud/saas/readiness/common/rrdem/confirm-picks-using-a-mobile-device.html |
| R29-39 | Facilité | E | « Pick Later » passe la ligne sans rien enregistrer ; terminer avec ce qui est pris est une autre action (« Complete Partial »). (résumé) | Starshipit | https://support.starshipit.com/articles/90200000000126-pick-orders-in-the-mobile-app |
| R29-40 | Fonction | E | Une prise partielle doit être réglée (déposer le pris, signaler le reste) avant de continuer. (résumé) | ShipHero | https://software-help.shiphero.com/hc/en-us/articles/46509211283469 |
| R29-41 | Fonction | E | Choix inverse : pas de partiel, la liste partielle est signalée en anomalie. (résumé) | ShipStation | https://help.shipstation.com/hc/en-us/articles/38623190668443-Mobile-Picking |
| R29-42 | Facilité | U | À la validation partielle, on demande « créer un reliquat ? » ; des utilisateurs demandent ce que veulent dire les deux choix (reliquat si le reste partira plus tard, sinon non). (résumé) | Odoo | https://www.odoo.com/forum/help-1/can-you-explain-backorder-201603 |

**VERDICT : réponse appuyée** (valider le pris est un geste nommé, et le reste reçoit un sort explicite : plus tard, ou pas du tout) par 5 points d'éditeurs et 1 d'utilisateur.
**Pour l'écran** : le bouton dit « Charger 3 articles », les 2 restants restent sur la liste du chantier « à charger », sans le mot « reliquat ».

## Q7. Retour du matériel non utilisé : qui contrôle l'état, et quand ?

Requêtes : (a) `retour matériel chantier non utilisé procédure dépôt état bon abîmé chute électricien` · (b) `returned material from jobsite warehouse inspects condition before back to stock damaged quarantine electrical contractor procedure` · (c) `bon de retour chantier magasin contrôle état matériel par le magasinier à la réception signature chef de chantier BTP procédure gestion magasin`

| Id | Axe | Qui | Ce qui est dit (résumé) | Produit | Source |
|---|---|---|---|---|---|
| R29-43 | Fonction | T | Grossiste (Suisse) : ne reprend que du non utilisé, complet, propre, en parfait état ; refuse les câbles coupés à la longueur. (résumé) | Conditions de retour | https://elektro-material.ch/medias/sys_master/root/hc7/h87/14500344135710/CONDITIONS-RETOUR-EM-2025-V1-CORPORATE.pdf |
| R29-44 | Fonction | T | Négociant (France) : reprise exceptionnelle, dans le mois, avec la facture d'origine. (résumé) | Bigmat, CGV | https://www.bigmat.fr/wp-content/uploads/2023/04/CGV-Pros-Mai-2023.pdf |
| R29-45 | Fonction | T | Matériel de récupération électrique : noter son état avec des photos. (résumé) | Caltrans, manuel de chantier | https://dot.ca.gov/programs/construction/construction-manual/section-4-86-electrical-equipment-and-materials |
| R29-46 | Fonction | T | Les articles à vérifier vont dans une zone « en attente de contrôle » avec étiquette, et ne servent qu'une fois acceptés (procédure de réception, pas de retour). (résumé) | Procédure de réception | https://commons.lbl.gov/x/loBpCQ (rattachement incertain) |

S'y ajoute R29-22 (bon distinct pour le matériel rapporté au magasin).

**VERDICT : rien trouvé** sur la question posée (qui contrôle au retour d'un chantier, et quand) ; les points trouvés sont voisins (reprise fournisseur, réception).
**Pour l'écran** : « Rendre » note « bon » ou « abîmé » (photo possible) ; qui confirme est une règle à demander à Reda, pas à tirer de la recherche.

## Q8. Quels mots l'équipe dit-elle vraiment ?

Requêtes : (a) `magasinier installateur Maroc "sortie de stock" chargement camionnette darija vocabulaire مخزن خروج السلعة` · (b) `برنامج تسيير المخزون المغرب سند الخروج تحميل السيارة المعدات الورشة`

| Id | Axe | Qui | Ce qui est dit (résumé) | Produit | Source |
|---|---|---|---|---|---|
| R29-47 | Facilité | T | Les descriptifs de poste marocains emploient le français : « mouvements d'entrée et de sortie », « bons d'entrée et de sortie ». (résumé) | Métier | jobsquare.ma, https://www.jobsquare.ma/blog/magasinier-maroc-guide-complet/ (page précise incertaine) |
| R29-48 | Facilité | T | Emprunt au français signalé en darija d'entrepôt (« el forklift » pour le chariot). (résumé) Aucun mot pour la sortie ou le chargement. | Métier | résumé de la recherche a (jobsquare.ma) |

**VERDICT : rien trouvé** sur les mots dits (2 points de tiers sur le français écrit).
**Pour l'écran** : garder un français court (« Charger », « Rendre ») et le faire lire à l'équipe avant de figer.

---

## Tableau récapitulatif

| Question | Verdict | Conséquence pour le dessin |
|---|---|---|
| 1. Double sortie | Appuyée (éditeurs ; utilisateurs sur les fuites) | Camionnette = lieu ; « Charger » = transfert ouvert sur le chantier ; la pose seule déduit ; la clôture montre chargé / posé / à rendre |
| 2. Corriger au téléphone | Appuyée | « Enregistré · Annuler » ; mouvement inverse visible et lié ; une ligne scannée se retire avant validation |
| 3. Bon de sortie au Maroc | Partielle | Numéro, chantier, équipe, « Remis à », « Saisi par », quantités, deux signatures |
| 4. Refus au retour du réseau | Partielle | Ligne gardée, « refusé » avec la raison, « Corriger » ou « Abandonner » |
| 5. Reste d'une bobine | Partielle | Une longueur restante par touret, saisie ou lue sur la gaine ; plus tard |
| 6. Ce qui n'est pas prêt | Appuyée | Bouton qui dit combien part ; le reste demeure « à charger » |
| 7. Contrôle au retour | Rien trouvé | « Bon / abîmé » et photo ; qui confirme : à demander à Reda |
| 8. Mots de l'équipe | Rien trouvé | Français court, à essayer avec l'équipe |

## Vérification

- 24 recherches lancées, chacune avec un résultat rendu dans la session ; aucune page ouverte, aucun test exécuté, aucun code lu.
- 48 points (R29-01 à R29-48), tous (résumé), aucun vérifié sur la page source.
- Rattachements signalés comme incertains dans la colonne « Source ».
- Aucune notice de fabricant ni texte de loi utile trouvé ; aucun chiffre de garantie ou de délai légal avancé.
