# R27 — Réponses aux 18 questions de A1-produits (tour 4, 26/12/2026)

24 recherches `WebSearch` (budget atteint), aucun `WebFetch`. **Tout point est un (résumé)** du moteur, jamais une
citation vérifiée. Le moteur ne dit pas toujours de quelle page de la liste vient une phrase : l'adresse donnée est la
plus probable d'après son titre, à rouvrir avant de l'afficher comme preuve. Type : U = utilisateur, E = éditeur ou
fabricant, T = tiers (article, guide, forum d'un non-client). P = Produits, F = Fiche, T = TelProduit (numéro de la
question dans A1).

## Zéro ou négatif affiché (P2)

Requêtes :
1. `inventory software show negative available stock or zero, users prefer negative numbers forum overcommitted`
2. `stock disponible négatif affichage logiciel de gestion de stock forum "stock négatif" ou zéro survendu utilisateurs`

| Id | Type | Point (résumé) | Source |
|---|---|---|---|
| R27-01 | U | Un utilisateur demande à voir le stock négatif en cas de survente ; sinon le chiffre affiche seulement zéro. | https://abacre.com/forums/viewtopic.php?p=2909 |
| R27-02 | U | Deux fils NetSuite traitent un disponible négatif comme un bogue et attendent 0. | https://community.oracle.com/netsuite/english/discussion/4338227/kit-showing-negative-inventory-available-should-be-zero-available |
| R27-03 | E | Unleashed conseille d'interdire le négatif, tout en notant qu'il peut servir de signal pour commander. | https://unleashedsoftware.com/blog/negative-inventory-balances |
| R27-04 | E | Lightspeed présente le stock négatif comme un signal d'écart, avec un rapport dédié. | https://www.lightspeedhq.com/ca-fr/blog/nouveau-rapport-des-stocks-negatifs-trouvez-rapidement-les-ecarts-de-stock/ |

**Verdict : réponse partielle** — les avis se contredisent (1 utilisateur veut voir le négatif, des utilisateurs NetSuite
veulent 0). Écran : garder la règle du dessin (« 0 » plus « il en manque 2 » en mots), qui montre le manque sans signe
moins ; c'est un choix de dessin, pas un résultat prouvé.

## Départ de la garantie des onduleurs (F2)

Requêtes :
3. `Huawei SUN2000 inverter limited warranty start date commissioning or shipment 180 days warranty period`
4. `Deye inverter warranty terms warranty starts from date of installation or manufacture serial number months after production`
5. `Solis Ginlong inverter limited warranty commencement date installation or shipment from factory months`
6. `Growatt inverter warranty period starts date of purchase invoice or production date 6 months after shipment terms`

| Id | Type | Point (résumé) | Source |
|---|---|---|---|
| R27-05 | E | Huawei (anciens documents SUN2000, dont APAC/Australie) : 180e jour après expédition d'usine, ou installation / demande de service si plus tôt. | https://solar.huawei.com/~/media/Solar/attachment/pdf/apac/service/download/SUN2000_Inverter_Warranty.pdf |
| R27-06 | E | Huawei (politiques récentes) : C&I à l'étranger, 90e jour après expédition ; résidentiel, 90 jours en vente directe et 180 jours par distributeur ; une autre date demandée ne dépasse pas 180 jours. | https://solar.huawei.com/en/service-support/warranty-terms-and-conditions/ |
| R27-07 | E | Huawei : la période est fixée dans le contrat de vente du produit. | même page |
| R27-08 | E | Deye (un document onduleur) : 5 ans à partir de l'installation, au plus 5 ans et demi après la livraison d'usine. | https://deyeinverter.com/deyeinverter/2023/08/04/warranty-deye-v1.7.pdf |
| R27-09 | E | Deye SUN 10 ans (Australie/NZ) : plafond compté depuis la livraison d'usine ; numéro de série et date d'installation demandés. | https://au.deyeinverter.com/deyeinverter/2026/04/17/WarrantyDocument-DeyeSUNSeriesinverter10-YearLimitedWarrantyforInstallationinAustraliaandNewZealand-V214.pdf |
| R27-10 | E | Solis (mondial) : mise en service, ou 6 mois après le départ d'usine « selon le cas » (un des deux libellés rendus dit « la première des deux »). | https://www.solisinverters.com/global/productwarranty |
| R27-11 | E | Solis France : date de vente pour un particulier ; sinon la première de plusieurs dates (liste non rendue). | https://www.solisinverters.com/fr/productwarranty.html |
| R27-12 | E | Growatt (carte UK, MIN/MAX) : à partir de l'installation, plafonné à 5,5 ans (ou 10,5) après la livraison par Growatt. | https://portal.segen.co.uk/reseller/docs/Growatt%20Warranty%20Card-UK.pdf |
| R27-13 | E | Growatt Amérique du Nord : date de facture plus 90 jours. | https://sunwatts.com/content/warranty/Growatt_Warranty_Letter_For_North_America.pdf |

**Verdict : réponse appuyée** (9 points de fabricants) : il n'y a PAS une date unique ; le départ dépend de la marque,
de la région et du canal, souvent la mise en service avec un plafond compté depuis l'usine. Rien trouvé pour le Maroc.
Écran : écrire « garantie : N ans » seulement, sans date de fin, et une date de départ uniquement si elle est saisie
(installation ou mise en service), avec la mention « selon le certificat du fabricant ».

## Batteries : départ de garantie et recharge en stock (F7)

Requêtes :
7. `lithium battery LiFePO4 installer warehouse storage recharge every 6 months state of charge warranty void Huawei LUNA2000 storage`
8. `Pylontech Deye battery warranty start date shipment storage charge requirement before installation manual months`

| Id | Type | Point (résumé) | Source |
|---|---|---|---|
| R27-14 | E | Huawei : les défauts dus à une recharge en retard ne sont pas couverts ; un document UE vise la batterie laissée vide plus d'un mois. | https://support.huawei.com/enterprise/en/doc/EDOC1100261584/efdf896/battery-pack-storage-and-single-battery-pack-charge |
| R27-15 | E | Huawei C&I : prochaine charge = dernière date de charge inscrite sur l'emballage + intervalle. | même page |
| R27-16 | E | Ancienne notice LUNA2000 : intervalle de 8 mois, 3 recharges au plus en 3 ans (modèle et édition à vérifier). | https://manualslib.com/manual/2040774/Huawei-Luna2000.html?page=88 |
| R27-17 | E | Deye batteries : départ = la première de (installation) ou (6 mois après la production). | https://au.deyeinverter.com/deyeinverter/2026/01/14/WarrantyGE-F60.pdf |
| R27-18 | E | Deye : délai limite pour installer, 1 à 3 mois selon le modèle (RW-M6.1-B : 1 mois ; GE-F60, BOS-G Pro : 3 mois). | https://au.deyeinverter.com/deyeinverter/2026/01/14/WarrantyRW-M6.1-B.pdf |
| R27-19 | T | Un forum rapporte la notice Pylontech : recharge tous les 6 mois, à 90 % au moins (de seconde main, non vérifié). | https://communityarchive.victronenergy.com/questions/323842/pylontech-bms-stores-history%EF%B9%96childToView=323843.html |

**Verdict : réponse appuyée** (5 points de fabricants) : une batterie qui dort peut perdre sa garantie, l'intervalle
dépend du modèle. Aucun point sur un rappel dans un logiciel. Écran : par batterie, « fabriquée le », « dernière charge »,
« recharger avant le » (date saisie ou intervalle saisi par article, jamais « 6 mois » en dur) et « à installer avant le ».

## Longueur de câble par rouleau (P4)

Requêtes :
9. `wire reel remaining length per reel inventory software electricians longest continuous cut available`
10. `logiciel gestion de stock câble au touret longueur restante par touret chute plus grande longueur disponible`

| Id | Type | Point (résumé) | Source |
|---|---|---|---|
| R27-20 | E | eTurns : le technicien scanne le lot du touret et saisit les mètres pris. | https://www.eturns.com/resources/blog/5-tips-for-tracking-wire-and-cable-inventory/ |
| R27-21 | E | Acome QR-Drum suit par touret l'emplacement, les mouvements et la longueur restante. | https://www.acome.com/sites/default/files/Publication/QR%20Drum/QR%20Drum%20FR/brochure-qr-drum-2024_fr.pdf |
| R27-22 | E | Fieldproxy : à l'épuisement d'un touret, la longueur restante devient une fiche de chute. | https://www.fieldproxy.ai/blueprints/electrical-wire-cable-management |
| R27-23 | E | Cerrowire imprime le métrage sur le câble : le reste se lit sur la bobine. | https://www.cerrowire.com/?p=984 |

**Verdict : réponse partielle** (4 points d'éditeurs, 0 utilisateur) : suivre la longueur PAR touret est courant ; aucun
écran « plus grande longueur d'un seul tenant » vu. Écran : sous le câble, lister les tourets avec leurs mètres et mettre
le plus long en tête ; la formule « plus longue : N m » reste une idée à nous.

## Confirmation avant de libérer (F1) et mot « Annuler » (F4)

Requêtes :
11. `inventory unreserve stock confirmation prompt accidentally released reservation undo user complaint forum`
12. `undo stock movement "reverse" versus "cancel" wording warehouse users confusion reversal transaction Odoo forum`

| Id | Type | Point (résumé) | Source |
|---|---|---|---|
| R27-24 | E | ERPNext : libérer annule les lignes de réservation ; une ligne annulée ne se rétablit pas telle quelle. | https://docs.frappe.io/erpnext/stock-reservation |
| R27-25 | E | Un module Odoo ajoute des fenêtres de confirmation à la validation et à l'annulation, contre les gestes accidentels. | https://apps.odoo.com/apps/modules/17.0/eg_inventory_user_confirmation |
| R27-26 | U | Odoo : un utilisateur voulait « annuler » et croyait que « Reverse Transfer » le ferait. | https://www.odoo.com/forum/help-1/warehousing-reversing-a-transfer-shippment-90117 |
| R27-27 | U | Odoo : après un « Reverse », du stock reste chez le fournisseur ; plainte sur l'absence d'« undo ». | https://www.odoo.com/forum/help-1/bad-result-on-quants-report-after-reverse-transfer-95707 |
| R27-28 | T | Réponse de forum : la bonne voie est le transfert inverse, qui garde l'historique. | https://www.odoo.com/forum/help-1/changing-status-for-stocks-documents-269525 |

**Verdict F1 : réponse partielle** (2 éditeurs ; aucun utilisateur n'a raconté une libération par erreur). Écran : une
question qui nomme la quantité et le chantier, et un « Re-promettre » après coup, à construire.
**Verdict F4 : réponse partielle** (2 utilisateurs, 1 tiers) : les gens attendent un effacement et reçoivent un mouvement
inverse. Écran : ne pas écrire « Annuler » ; écrire « Corriger : écrire le mouvement inverse » et le montrer avant.

## Matériel promis à un autre chantier (T2) et prendre pour la camionnette (T1)

Requêtes :
13. `warehouse app warning "reserved for another job" when picking stock that is committed to another project, override prompt technicians taking reserved material`
14. `field service app technician reserve parts for job or take from van stock review complaint ServiceTitan Jobber parts request`

| Id | Type | Point (résumé) | Source |
|---|---|---|---|
| R27-29 | E | Blue Yonder : on peut déplacer du stock engagé sans aucun avertissement (« voulu ») ; d'anciennes versions l'empêchaient. | https://support.jda.com/articles/Question/Full-Inv-Move-and-Partial-Inv-Move-allow-the-user-to-move-inventory-committed-to-picks-without-even-a-warning |
| R27-30 | U | NetSuite : à quoi sert d'engager si le système prend des articles engagés pour d'autres commandes ? | https://community.oracle.com/netsuite/english/discussion/4491541/uncommitted-items-on-my-work-order-whats-the-risk |
| R27-31 | E | Business Central réduit la quantité à prélever pour protéger la demande réservée. | https://learn.microsoft.com/en-us/dynamics365/business-central/design-details-availability-in-the-warehouse |
| R27-32 | E | ServiceTitan : ce qui est dans la camionnette se note sur le travail et se déduit ; le reste passe par une demande. | https://help.servicetitan.com/docs/manage-parts-and-purchase-orders |
| R27-33 | U | Fil de 2024 : un technicien ne peut pas voir le stock de sa camionnette depuis l'appli (peut avoir changé). | https://community.servicetitan.com/t5/Inventory/Technician-Truck-Inventory/m-p/45472 |

**Verdict T2 : réponse partielle** (1 utilisateur, 2 éditeurs ; aucune formulation de message trouvée). Écran : avertir
avant la sortie, nommer le ou les chantiers touchés ; bloquer ou seulement prévenir reste une décision de Reda.
**Verdict T1 : réponse partielle** (1 éditeur, 1 utilisateur) : le geste du technicien est « prendre pour ce travail » ou
« demander », pas « réserver ». Écran : « Sortir pour un chantier » en action principale.

## Recherche sans réseau (T3)

Requêtes :
15. `inventory app offline review "last synced" stale stock numbers technician complaint no signal`
16. `application stock mobile hors ligne sans réseau avis technicien dernière synchronisation chiffres pas à jour chantier`

| Id | Type | Point (résumé) | Source |
|---|---|---|---|
| R27-34 | E | Dynamics Field Service : une page « état hors ligne » donne l'heure de la dernière synchronisation des tables. | https://learn.microsoft.com/en-us/dynamics365/field-service/mobile-power-app-system-offline-sync |
| R27-35 | E | Même doc : par défaut, les changements faits hors ligne écrasent ceux du serveur, sans contrôle de conflit. | même page |
| R27-36 | E | WISK : les comptages non synchronisés sont signalés et invisibles des autres jusqu'à l'envoi. | https://help.wisk.ai/en/articles/4925254-does-the-mobile-app-work-offline |
| R27-37 | E | Cleverence affiche « scans en attente » et « dernière synchro il y a 32 min ». | https://www.cleverence.com/solutions/offline-warehouse-scanning/ |
| R27-38 | T | Exemple d'article : après synchro le stock affiche 50 au lieu de 20 (scénario illustratif, pas un avis). | https://besthub.dev/articles/how-to-design-offline-inventory-counting-avoid-data-loss-and-conflict-4588e31202bf |

**Verdict : réponse partielle** (4 éditeurs, 1 tiers, aucune plainte de technicien). Écran : « chiffres de 8 h 40, hors
réseau » et les envois « en attente » visibles.

## Trier par disponible (P1) et état « en retard » (P5)

Requêtes :
17. `inventory software review "can't sort by available quantity" products list feature request sort by available`
18. `"overdue purchase order" indicator item list inventory app low stock but delivery late status feature request`

| Id | Type | Point (résumé) | Source |
|---|---|---|---|
| R27-39 | U | ShipStation (mars 2026) : sans tri sur le stock, 691 produits parcourus à la main, environ 10 minutes à chaque fois. | https://community.shipstation.com/ideas/request-for-ability-to-identify-and-sort-out-of-stock-inventory-5969 |
| R27-40 | U | ShippingEasy : demande de tri par Disponible, Engagé, Attendu ; l'éditeur dit l'étudier. | https://support.shippingeasy.com/hc/en-us/community/posts/4407619191707/comments/4407621044379 |
| R27-41 | U | Square : tri par prix mais pas par stock ; contournement par Excel. | https://community.squareup.com/t5/Payments-Troubleshooting/Sort-Item-Library-by-Stock/m-p/621834 |
| R27-42 | T | Odoo : les quantités calculées ne sont pas stockées, donc pas triables. | https://www.odoo.com/forum/help-1/sort-products-by-quantity-89456 |
| R27-43 | U | Zoho : la vue « stock bas » ignore les commandes déjà passées. | https://help.zoho.com/portal/ja/community/topic/low-stock-view?page=1 |
| R27-44 | U | Sage 200 : les commandes en retard sont dans un rapport à part, pas dans la liste des articles. | https://communityhub.sage.com/za/sage-200-evolution/f/general-discussion/267797/back-orders/643578 |

**Verdict P1 : réponse appuyée** (3 à 4 utilisateurs, 1 tiers). Écran : « Disponible » triable, côté serveur.
**Verdict P5 : réponse partielle** (2 utilisateurs, sur le voisinage ; personne ne demande exactement l'état « en
retard » dans la liste). Écran : « En route » doit porter la date, et « en retard de 4 jours » quand elle est passée.

## Pourquoi cette quantité (P3), commande groupée (P6), demander au bureau (T4)

Requêtes :
19. `suggested reorder quantity "why" explanation buyers don't trust replenishment suggestions inventory software review`
20. `select multiple low stock items create purchase orders grouped by supplier inventory app review`
21. `technician request part from office in app when out of stock, request to reorder without purchasing permission field service app users`

| Id | Type | Point (résumé) | Source |
|---|---|---|---|
| R27-45 | T | RetailWire : montrer les données d'entrée, les contraintes et les exceptions derrière chaque proposition. | https://retailwire.com/blog/inventory-replenishment-software/ |
| R27-46 | U | Vendeurs Amazon / auteur SPS : propositions périmées ou opaques, « je veux savoir sur quoi c'est basé ». | https://sellercentral-europe.amazon.com/seller-forums/discussions/t/5a39a6a93061cbdb74ee7c3ea2e77bb0 ; https://www.spscommerce.com/community/articles/restocking-inventory |
| R27-47 | E | Un module Odoo « Replenishment Explain » détaille le calcul avec les chiffres réels. | https://apps.odoo.com/apps/modules/19.0/deltatech_replenishment_explain |
| R27-48 | U | ShippingEasy : « ce serait bien mieux » de cocher dans le rapport de stock bas et créer les commandes. | https://support.shippingeasy.com/hc/en-us/community/posts/4407619096475/comments/4407620890139 |
| R27-49 | E | Qoblex, MyWorks : cocher plusieurs articles, commandes brouillon regroupées par fournisseur ; sans fournisseur, une commande à part. | https://qoblex.com/blog/automatic-purchase-order-creation/ ; https://support.myworks.software/en/articles/15859190-reorder-turn-low-stock-into-draft-purchase-orders |
| R27-50 | E | ServiceTitan : le technicien demande une pièce depuis le travail, le bureau choisit stock ou achat ; droit « demander » distinct du droit « commander » ; avant, il téléphonait. | https://help.servicetitan.com/docs/request-items-requisitions-in-the-servicetitan-field-mobile-app |

**Verdict P3 : réponse appuyée** (utilisateurs, 1 guide, 1 éditeur). Écran : « on vise 6, il en reste 1, rien en route »
sous « Commander 5 ».
**Verdict P6 : réponse appuyée** (1 utilisateur, 2 éditeurs et plus). Écran : cases à cocher, puis brouillons par
fournisseur, avec un panier « fournisseur à choisir ».
**Verdict T4 : réponse appuyée** (éditeur ServiceTitan ; pas d'avis d'utilisateur sur la qualité). Écran : « Demander au
bureau » (quantité, chantier), sans droit d'achat, avec la demande visible jusqu'à sa réponse.

## Longue liste de numéros et compte différent (F3, F6), onglets (F5), liste de résultats (T5)

Requêtes :
22. `serial number count does not match quantity on hand inventory software item page hundreds of serial numbers list usability complaint`
23. `inventory item detail page tabs versus single scrolling page user review "too many tabs" preference`
24. `mobile inventory app search results multiple matches show quantity and location in list design review`

| Id | Type | Point (résumé) | Source |
|---|---|---|---|
| R27-51 | U | NetSuite : −10 en stock alors que 14 numéros de série sont listés. | https://community.oracle.com/netsuite/english/discussion/4257182/quantity-on-hand-doesnt-match-serial-numbers-on-hand |
| R27-52 | E | Oracle E-Business : 10 en stock, 5 numéros seulement (note de support). | https://support.oracle.com/knowledge/Oracle%20E-Business%20Suite/2123397_1.html |
| R27-53 | T | Baymard (commerce en ligne) : les onglets horizontaux font manquer du contenu ; préférer des sections repliables. | https://baymard.com/research-articles/avoid-horizontal-tabs |
| R27-54 | E | PlentyONE revient aux onglets sur la fiche article : ses clients les préfèrent (annonce d'éditeur). | https://whatsnew.plentyone.com/en/product-updates/coming-soon-new-item-detail-view-with-proven-tab-structure |
| R27-55 | U | Forum Frappe, fiche Article : un avis défend la page unique, les onglets étant mauvais sur mobile. | https://discuss.frappe.io/t/tabbed-interface/23699 |
| R27-56 | T | Guides de recherche mobile : montrer dans la ligne ce qui aide à choisir ; dire ce qui a été cherché quand rien ne sort. | https://www.algolia.com/blog/ux/mobile-search-ux-part-three-seach-results-display/ (attribution incertaine) |

**Verdict F3 : rien trouvé** sur la présentation de centaines de numéros. Écran : la liste serrée avec recherche reste
notre choix.
**Verdict F6 : réponse partielle** : l'écart arrive (1 utilisateur, 1 éditeur), aucune façon de l'afficher trouvée.
Écran : le dire en clair (« 5 en stock, 4 numéros connus »).
**Verdict F5 : réponse partielle, contradictoire** (1 tiers contre les onglets, 1 éditeur pour). Écran : l'essentiel sur
la page, le secondaire derrière une ligne d'accès.
**Verdict T5 : rien trouvé** de propre au stock (conseils généraux seulement). Écran : nom, disponible, lieu par ligne,
non prouvé.

## Tableau récapitulatif

| Question | Verdict | Conséquence pour le dessin |
|---|---|---|
| P1 trier par disponible | appuyée | colonne triable côté serveur |
| P2 zéro ou négatif | partielle | 0 et « il en manque N » (choix de dessin) |
| P3 pourquoi cette quantité | appuyée | calcul écrit sous le bouton |
| P4 câble par rouleau | partielle | tourets listés, le plus long en tête |
| P5 état en retard | partielle | date sur « En route », retard dit |
| P6 commande groupée | appuyée | cases, brouillons par fournisseur |
| F1 confirmer la libération | partielle | question nommant le chantier, retour possible |
| F2 garantie onduleurs | appuyée | pas de date de fin calculée |
| F3 centaines de numéros | rien | liste serrée avec recherche |
| F4 annuler ou inverser | partielle | « Corriger » et mouvement inverse montré |
| F5 onglets | partielle | essentiel visible, le reste en accès |
| F6 numéros et stock différents | partielle | écart écrit en clair |
| F7 batteries en stock | appuyée | dates de charge et d'installation par batterie |
| T1 réserver ou prendre | partielle | « Sortir pour un chantier » d'abord |
| T2 promis à un autre | partielle | avertir en nommant le chantier |
| T3 sans réseau | partielle | heure des chiffres, envois en attente |
| T4 demander au bureau | appuyée | demande sans droit d'achat |
| T5 liste de résultats | rien | nom, disponible, lieu (non prouvé) |

## Ce que je n'ai pas vérifié
- Aucune page ouverte : les chiffres de garantie viennent des résumés et doivent être relus dans le certificat du
  modèle réellement acheté, pour la région Maroc, avant d'apparaître dans le produit.
- Aucun texte marocain (délai légal, garantie) n'a été cherché.
