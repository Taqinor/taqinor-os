# R4 — Équipements, contrats d'entretien, garanties (axe FONCTIONS)

**Tour 1 bis (01/01/2027).** 50 pages ouvertes ; 3 sites refusés (7 adresses non lues). Points : 57 (page lue), 28 nuancés,
4 non étayés, 11 (extrait seul). Les points 92 à 100 sont nouveaux.

## Question

Comment les logiciels de maintenance d'équipements (GMAO / CMMS : MaintainX, UpKeep, Limble, Fiix, Odoo Maintenance, et
les français Praxedo / Organilog / Yuman / Mobility Work) et les logiciels de service après-vente conçoivent-ils, d'après
leur DOCUMENTATION OFFICIELLE : la fiche d'un équipement installé chez un client (numéro de série, date de pose,
garantie, historique, QR code), la maintenance préventive et les contrats d'entretien (visites planifiées, génération
automatique des interventions, ce qui est inclus ou facturé), les listes de contrôle remplies sur place, les pièces
consommées, et la demande de garantie auprès du fabricant (RMA : étapes, suivi du retour, prêt d'un équipement de
remplacement) ? Étudie 3 produits en profondeur, survole les autres. Note les limites documentées.

## Recherches faites

Tour 0 : **22 appels WebSearch** (mode standard) sur 22 permis. 1 essai WebFetch, échoué.
Tour 1 bis : voir la section « Recherches du tour 1 bis ».
Étudiés le plus : MaintainX, Microsoft Dynamics 365 Field Service, Odoo (pages lues).

| n° | requête exacte (tour 0) | ce qui en est sorti |
|---|---|---|
| 1 | MaintainX asset profile serial number warranty expiration QR code asset history documentation help center | fiche, QR, historique |
| 2 | MaintainX preventive maintenance work orders recurrence schedule trigger procedures checklist help center | plans calendaires ou sur compteur |
| 3 | Odoo 18 documentation repairs under warranty equipment maintenance request preventive frequency worksheet field service | date de fin de garantie |
| 4 | UpKeep help center asset warranty expiration preventive maintenance trigger checklist parts inventory work order | déclencheurs PM |
| 5 | Limble CMMS help center asset card warranty PM schedule generate tasks based on completion date parts used QR code | replanification, pièces |
| 6 | Fiix help center scheduled maintenance triggers work order tasks checklist asset warranty RMA parts | déclencheurs |
| 7 | Praxedo aide contrat de maintenance planification automatique des interventions équipement client numéro de série historique QR code | récurrence sur contrat |
| 8 | Organilog contrat d'entretien génération automatique des interventions équipements clients garantie QR code rapport checklist | renouvellement de contrats |
| 9 | Yuman documentation contrat de maintenance équipement fiche client visites planifiées pièces consommées devis hors contrat | plans, volet financier |
| 10 | Odoo documentation repair order under warranty product lot serial number helpdesk after sales return replacement field service worksheet (odoo.com) | réparation, « sous garantie » |
| 11 | Microsoft Dynamics 365 Field Service documentation RMA return merchandise authorization RTV customer asset agreement (learn.microsoft.com) | RMA, RTV |
| 12 | Dynamics 365 Field Service agreements automatically generate work orders booking incidents invoice setup limitations customer assets (learn.microsoft.com) | contrats et limites |
| 13 | Salesforce Field Service maintenance plan asset warranty entitlement return order product service documentation help | plans, garanties |
| 14 | Huawei FusionSolar inverter RMA replacement procedure installer serial number fault return defective unit within days advance replacement | RMA, délais |
| 15 | SMA inverter warranty claim replacement device installer return defective unit procedure loan device service documentation | échange, forfait |
| 16 | CMMS warranty claim tracking RMA statuses loaner equipment documentation help center vendor warranty recovery work order | blogs éditeurs, NetSuite |
| 17 | Dynamics 365 Field Service process a return RMA receipt RTV steps processing action create RTV limitations warranty entitlement (learn.microsoft.com) | étapes |
| 18 | MaintainX work request portal scan QR code requester without account submit issue asset status tracking help center (help.getmaintainx.com) | portail public |
| 19 | Limble help center parts used on work order stock decrement checklist instructions required items limitations offline (help.limblecmms.com) | réservation et sortie de stock |
| 20 | Mobility Work GMAO fiche équipement QR code maintenance préventive pièces détachées check-list documentation aide | QR |
| 21 | Organilog support help article equipment record QR code scan checklist report customer equipment history (support.organilog.com, organilog.com, en.organilog.com) | historique par code |
| 22 | Odoo Maintenance limitations users complain preventive maintenance recurrence equipment warranty forum (odoo.com) | plaintes sur la récurrence |

## Sources

« n.d. » = la page ne donne pas de date (souvent seulement un copyright). Toutes consultées le 01/01/2027.

| n° | site | URL exacte | type | date de la page | état |
|---|---|---|---|---|---|
| S1 | MaintainX aide | https://help.getmaintainx.com/create-an-asset | doc officielle | n.d. | page lue |
| S2 | MaintainX aide | https://help.getmaintainx.com/viewing-assets | doc officielle | n.d. | page lue |
| S3 | MaintainX aide | https://help.getmaintainx.com/about-qr-codes-and-barcodes | doc officielle | n.d. | page lue |
| S4 | MaintainX communauté | https://community.getmaintainx.com/product-q-a-6/asset-warranty-tracking-378 | forum éditeur | 14 et 22/04/2025 | page lue |
| S5 | MaintainX aide | https://help.getmaintainx.com/about-maintenance-plans | doc officielle | n.d. | page lue |
| S6 | MaintainX aide | https://help.getmaintainx.com/set-work-order-recurrence | doc officielle | n.d. | page lue |
| S7 | MaintainX aide | https://help.getmaintainx.com/set-up-a-request-portal | doc officielle | n.d. | page lue |
| S8 | MaintainX aide | https://help.getmaintainx.com/create-a-request-portal | doc officielle | n.d. | page lue |
| S9 | Odoo doc 18 | https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/maintenance/maintenance_setup.html | doc officielle | n.d. (v18) | page lue |
| S10 | Odoo doc 19 | https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/repairs/repair_orders.html | doc officielle | n.d. (v19) | page lue |
| S11 | Odoo doc 19 | https://www.odoo.com/documentation/19.0/applications/services/helpdesk/advanced/after_sales.html | doc officielle | n.d. (v19) | page lue (en 2 appels) |
| S12 | Odoo forum | https://www.odoo.com/forum/help-1/scheduled-recurring-maintenance-on-equipments-101757 | forum | n.d. (version 9) | page lue |
| S13 | Odoo forum | https://www.odoo.com/forum/help-1/are-there-recurring-maintenance-options-for-odoo-maintenance-module-143246 | forum | n.d. (v11/v12) | page lue |
| S14 | Odoo forum | https://www.odoo.com/forum/help-1/where-can-i-find-the-preventive-maintenance-frequency-field-251734 | forum | n.d. (v17) | page lue |
| S15 | Odoo forum | https://www.odoo.com/forum/help-1/preventative-maintenance-does-not-schedule-outbound-at-specified-interval-community-version-146024 | forum | n.d. | page lue |
| S16 | Odoo forum | https://www.odoo.com/forum/help-1/what-can-cause-the-date-of-next-preventive-maintenance-of-an-equipement-to-go-back-to-his-old-date-in-odoo-maintenance-218539 | forum | n.d. | page lue |
| S17 | Odoo forum | https://www.odoo.com/forum/help-1/when-would-we-use-maintenance-repairs-and-field-services-apps-284702 | forum | n.d. | page lue |
| S18 | UpKeep aide | https://help.onupkeep.com/en/articles/9621157-preventive-maintenance-section-overview | doc officielle | « Updated this week » | page lue |
| S19 | UpKeep aide | https://help.onupkeep.com/en/articles/9326662-preventive-maintenance-frequently-asked-questions-faqs | doc officielle | 17/11/2025 | page lue |
| S20 | UpKeep | https://upkeep.com/product/studio/app/asset-warranty-finder/ | page éditeur | n.d. | ouverte : « This page moved » |
| S21 | Limble aide | https://help.limblecmms.com/en/articles/6555333-create-your-first-pm | doc officielle | « Updated over 3 weeks ago » | page lue |
| S22 | Limble aide | https://help.limblecmms.com/en/articles/6989116-pm-scheduling-options | doc officielle | 29/09/2025 | page lue |
| S23 | Limble aide | https://help.limblecmms.com/en/articles/6253577-reserving-parts-and-minimum-thresholds | doc officielle | 05/12/2024 | page lue |
| S24 | Limble aide | https://help.limblecmms.com/en/articles/17665893-repairable-parts | doc officielle | 23/10/2026 | page lue |
| S25 | Fiix aide | https://helpdesk.fiixsoftware.com/hc/en-us/articles/24102894359700-About-scheduled-maintenance | doc officielle | — | non essayée (site refusé) |
| S26 | Fiix aide | https://helpdesk.fiixsoftware.com/hc/en-us/articles/24109062700564-Scheduled-maintenance-FAQ | doc officielle | — | refusée : 403 |
| S27 | Praxedo | https://www.praxedo.com | page éditeur | n.d. | page lue |
| S28 | Organilog | https://en.organilog.com/contract-management/ | page éditeur | n.d. (copyright 2022) | page lue |
| S29 | Organilog aide | https://support.organilog.com/en/articles/1534600-creating-a-recurring-intervention | doc officielle | 24/01/2023 | page lue |
| S30 | Organilog | https://fr.organilog.com/logiciel-gmao/mobile/ | page éditeur | n.d. | page lue |
| S31 | Organilog | https://fr.organilog.com/offre/ | page éditeur (tarifs) | n.d. | page lue |
| S32 | Yuman | https://www.yuman.io/en/ | page éditeur | n.d. | page lue |
| S33 | Yuman aide | https://www.yuman.io/en/questions/61-manage-maintenance-contracts/ | doc éditeur | n.d. | page lue |
| S34 | Yuman aide | https://www.yuman.io/en/questions/44-what-is-an-equipment/ | doc éditeur | n.d. | page lue |
| S35 | Mobility Work aide | https://help.mobility-work.com/hc/en-us/articles/24459639778194-What-is-a-QR-code | doc officielle | — | refusée : 403 |
| S36 | Mobility Work aide | https://help.mobility-work.com/hc/en-us/articles/24459855793938-How-to-install-a-QR-code | doc officielle | — | non essayée (site refusé) |
| S37 | Mobility Work aide | https://help.mobility-work.com/hc/en-us/articles/24460077374994-Is-it-possible-to-use-QR-codes-not-generated-by-Mobility-Work | doc officielle | — | non essayée (site refusé) |
| S38 | Microsoft Learn | https://learn.microsoft.com/en-us/dynamics365/field-service/process-return | doc officielle | 10/07/2026 | page lue |
| S39 | Microsoft Learn | https://learn.microsoft.com/en-us/dynamics365/field-service/inventory-purchasing-returns-overview | doc officielle | 18/08/2026 | page lue |
| S40 | Microsoft Learn | https://learn.microsoft.com/en-us/dynamics365/field-service/agreements-overview | doc officielle | 03/09/2026 | page lue |
| S41 | Microsoft Learn | https://learn.microsoft.com/en-us/dynamics365/field-service/set-up-agreements-work-orders | doc officielle | 24/03/2026 | page lue |
| S42 | Salesforce dev | https://developer.salesforce.com/docs/service/field-service-dev/guide/fsl-dev-soap-maintenance.html | doc officielle | — | refusée : 403 |
| S43 | Salesforce dev | https://developer.salesforce.com/docs/platform/data-models/guide/field-service-warranty-management.html | doc officielle | — | refusée : 403 (essai lancé en même temps que S42) |
| S44 | Huawei, politique de garantie Smart PV V1.2, **Europe** | https://digitalpower.huawei.com/admin/asset/v1/pro/view/6a9f31d23fdf4226902f98d4f6a2252c.pdf | doc fabricant | 26/12/2026 | page lue (pages 1-10 sur 18) |
| S45 | Huawei, politique de garantie Smart PV V1.2, **hors Europe** | https://solar.huawei.com/admin/asset/v1/pro/view/b53be6963ac248989e9271feb858358e.pdf | doc fabricant | 23/11/2026 | page lue (17 pages sur 17) |
| S46 | SMA manuel | https://manuals.sma.de/STPTL-30/en-US/832637067.html | doc fabricant | n.d. | page lue |
| S47 | SMA | https://www.sma.de/en/service/device-replacement | doc fabricant | n.d. | page lue |
| S48 | SMA | https://www.sma.de/en/service/device-replacement/service-rebate | doc fabricant | n.d. | page lue |
| S49 | Oracle NetSuite | https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4391752984.html | doc officielle | n.d. | page lue |
| S50 | OxMaint | https://oxmaint.com/industries/property-management/track-maintenance-warranty-equipment-lifecycle-cmss | blog éditeur (commercial) | 24/06/2026 | page lue |
| S51 | UpKeep | https://www.upkeep.com/warranty-tracking | page éditeur | n.d. | page lue |
| S52 | Odoo doc 19 | https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/maintenance/maintenance_requests.html | doc officielle | n.d. (v19) | page lue |
| S53 | Praxedo | https://www.praxedo.com/our-industries/automotive-equipment-service-providers/ | page éditeur | n.d. | page lue |
| S54 | Solis service | https://solis-service.solisinverters.com/en/support/solutions/articles/44002820944-solis-warranty-replacement-procedure | doc fabricant | 12/08/2026 | page lue |
| S55 | Deye, conditions de garantie onduleurs | https://deyeinverter.com/deyeinverter/2025/04/16/generalwarrantyagreement-deye-v2.3-10.pdf | doc fabricant | n.d. (fichier modifié 04/2025) | page lue (pages 1-9) |
| S56 | SolarEdge, remboursement de main-d'œuvre (Amérique du Nord) | https://knowledge-center.solaredge.com/sites/kc/files/se-warranty-reimbursement-01-2026-nam.pdf | doc fabricant | en vigueur 01/2026 | page lue |
| S57 | eWorkOrders | https://eworkorders.com/?p=71514 | blog éditeur (commercial) | 09/06 ou 13/10/2026 | page lue |

## Points de donnée

Axe F partout. PL = page lue ; NU = page lue : nuancé ; NE = page lue : non étayé ; ES = extrait seul (ne fonde rien).

| n° | produit / sujet | ce que dit la page | marque | citation | src (date) |
|---|---|---|---|---|---|
| 1 | MaintainX fiche | Champs fabricant et numéro de série ; aucun champ garantie sur cette page. « Personnalisés, supprimables » : non vu | NU | « The serial identification number of the asset. » | S1 (n.d.) |
| 2 | MaintainX fiche | Onglet Historique : journal chronologique, avec utilisateur, date, heure, description | PL | « provides a chronological audit trail of significant actions taken on the asset » | S2 (n.d.) |
| 3 | MaintainX fiche | Des photos peuvent être jointes ; manuels et documents joints : non dits sur cette page | NU | pas de citation | S2 (n.d.) |
| 4 | MaintainX QR | QR proposé à la création d'un actif, d'une pièce ou d'un lieu ; génération automatique réglable | PL | « you have the option to generate a QR code for it. » | S3 (n.d.) |
| 5 | MaintainX QR | Scanner avec l'appli ouvre la fiche. Saisie manuelle d'un code affiché : absente | NU | pas de citation | S3 (n.d.) |
| 6 | MaintainX garantie (limite) | Un utilisateur demande comment suivre les garanties ; réponse : créer un champ date, joindre le document, programmer un rapport | NU (2 auteurs, 1 fil : anecdote) | « You can create a new custom field for this purpose. » | S4 (22/04/2025) |
| 7 | MaintainX préventif | Plan : règles de récurrence ; calendrier, compteur, ou les deux (le premier atteint) | PL | « when the time interval or usage threshold is reached, whichever comes first. » | S5 (n.d.) |
| 8 | MaintainX préventif | Il faut une échéance pour répéter ; sinon le lendemain est mis d'office | PL | « A work order must have a due date before you can make it repeat. » | S6 (n.d.) |
| 9 | MaintainX préventif | La récurrence se règle sur l'ordre parent et vaut pour les sous-ordres. « Multi-actifs » : absent | NU | pas de citation | S6 (n.d.) |
| 10 | MaintainX portail | Demande sans compte, par lien ou QR imprimable | PL | « No account needed. » | S7 (n.d.) |
| 11 | MaintainX portail | Portail lié à un actif : actif non montré au demandeur, demande rattachée d'office | PL | « Single-Asset portals don't display the asset or its location to portal users. » | S8 (n.d.) |
| 12 | MaintainX portail | Le demandeur reçoit par courriel les changements d'état | PL | « receive email updates when the status of their work request changes. » | S7 (n.d.) |
| 13 | MaintainX portail | Un administrateur approuve ou refuse chaque demande dans la boîte « Requests » | PL | « must view and approve or decline all work requests » | S7 (n.d.) |
| 14 | MaintainX portail (limite) | La page ne parle d'aucune page de suivi pour le demandeur anonyme (absence sur cette page seulement) | PL | absence | S7 (n.d.) |
| 15 | Odoo fiche | Équipement : date de fin de garantie, si sous garantie | PL | « specify the Warranty Expiration Date by selecting a date » | S9 (v18) |
| 16 | Odoo maintenance | Corrective et préventive, calendrier de maintenance ; option « Preventive » sur la demande | NU | « schedule corrective and preventive maintenance. » | S9, S52 |
| 17 | Odoo réparation | Retour du produit, ordre de réparation, renvoi au client (devis d'abord si hors garantie) | PL | pas de citation | S10 (v19) |
| 18 | Odoo réparation | Si le produit est suivi par lot/série, champ Lot/Série sur l'ordre | PL | pas de citation | S10 (v19) |
| 19 | Odoo garantie | Case « Under Warranty » : pièces non facturées (prix à zéro) | PL | « If ticked, the Customer is not charged for all the parts used in the repair order. » | S10, S11 (v19) |
| 20 | Odoo facturation | Hors garantie : devis créé depuis l'ordre, prérempli des pièces et du coût ; article de service pour la main-d'œuvre | PL | pas de citation | S10 (v19) |
| 21 | Odoo ticket | Bouton « Repair » sur le ticket ; produit repris ; champ Retour sur la réparation | PL | « return order from which the product to be repaired comes from » | S11 (v19) |
| 22 | Odoo (limite, ancienne) | Version 9 : un utilisateur veut des maintenances récurrentes. Une réponse marquée dit qu'un intervalle préventif en jours existe | PL | « The system as-is looks like it's built for reactive maintenance. » | S12 (n.d., v9) |
| 23 | Odoo (limite) | Des utilisateurs (v11/v12) demandent plusieurs fréquences par équipement ; un répondant propose des fiches enfants. La page ne dit pas explicitement « un seul intervalle » | NU | pas de citation | S13 (n.d.) |
| 24 | Odoo 17 | Selon une réponse de forum : case « Recurrent » sur la demande préventive, jour ou semaine. Pas confirmé par une doc | NU | « every day or week » | S14 (n.d., v17) |
| 25 | Odoo Community (limite) | Seule la première maintenance apparaît ; aucune réponse | PL (1 auteur) | « only the initial maintenance shows up » | S15 (n.d.) |
| 26 | Odoo (limite) | La prochaine date préventive est revenue à une ancienne date ; aucune réponse | PL (1 auteur) | pas de citation | S16 (n.d.) |
| 27 | Odoo périmètre | Selon les réponses : Maintenance = matériel de l'entreprise ; Repairs = produits clients chez soi ; Field Service = chez le client | PL | « always your product, always your location. » | S17 (n.d.) |
| 28 | UpKeep préventif | Un PM réglé une fois génère ses ordres. « Remplace les anciens ordres récurrents » : non vu | NU | pas de citation | S18 |
| 29 | UpKeep préventif | Déclencheurs date, compteur ou les deux ; liste de contrôle jointe. Capteur et pièces : non dits sur ces pages | NU | « UpKeep allows you to attach checklists or detailed instructions to PM Triggers. » | S18, S19 (17/11/2025) |
| 30 | UpKeep (limite) | Jusqu'à 30 minutes avant la création de l'ordre préventif | PL | « It can take up to 30 minutes for a PM (Preventive Maintenance) generated work order to be created. » | S19 (17/11/2025) |
| 31 | UpKeep listes | Ordre de suivi après inspection échouée : absent de la page | NE | — | S18 |
| 32 | UpKeep pièces | Pièces liées et seuil minimum : absents des pages | NE | — | S18, S19 |
| 33 | UpKeep garantie | Documents de garantie joints à l'actif ; un bouton filtre les actifs sous / hors garantie. L'ancienne page de la petite appli a bougé | NU | « Click a single button to see which assets are in or out of warranty. » | S51, S20 |
| 34 | Limble préventif | Avec un modèle PM par actif, recalcul depuis la dernière réalisation ; pas avec un modèle partagé | PL | « recalculate the schedule based on the last completion date » | S21 |
| 35 | Limble préventif | Intervalle libre en jours (exemple : 45 jours) | PL | pas de citation | S22 (29/09/2025) |
| 36 | Limble pièces | Quantité estimée sur le PM ; le réel est saisi à la clôture | PL | « they will enter the actual total used. » | S21 |
| 37 | Limble stock | Pièce ajoutée à une tâche = réservée | PL | « temporarily reserves it » | S23 (05/12/2024) |
| 38 | Limble stock | À la clôture, la pièce sort du stock | PL | « Limble will remove the filter from the inventory » | S23 (05/12/2024) |
| 39 | Limble stock | Utilisé + réservé sous le minimum : tâche de réapprovisionnement | PL | pas de citation | S23 (05/12/2024) |
| 40 | Limble pièces réparables | Envoi en réparation : l'actif passe sous « Out for Repairs » puis « Ready for Use » ; coûts de réparation rattachables. Aucun prêt mentionné | NU | « send them off to be repaired » | S24 (23/10/2026) |
| 41 | Fiix préventif | Déclencheurs temps, compteur ou événement | ES | — | S25, S26 |
| 42 | Fiix préventif | Fixe ou flottant | ES | — | S26 |
| 43 | Fiix (limite) | Pas de nouvel ordre tant que le précédent est ouvert | ES | — | S26 |
| 44 | Fiix (limite) | Jusqu'à 30 minutes de délai | ES | — | S26 |
| 45 | Fiix listes | Tâches préparées sur le plan | ES | — | S25 |
| 46 | Praxedo contrats | Planification d'entretiens récurrents et respect des obligations contractuelles ; génération automatique depuis le contrat : non dite | NU | « recurring maintenance work orders » | S53, S27 |
| 47 | Praxedo terrain | Le technicien voit les interventions passées de chaque équipement ; traçabilité, photos, signatures, pièces | NU | « access records of previous work orders completed on each piece of equipment. » | S53 |
| 48 | Organilog contrats | Renouveler ou dupliquer à échéance ; alertes | PL | « Set up alerts with Organilog to never forget a contract! » | S28 |
| 49 | Organilog récurrence | À partir d'une intervention « modèle » ; les nouvelles apparaissent environ 24 h après, une seule créée par jour | PL | « that will serve as an example to be duplicated. » | S29 (24/01/2023) |
| 50 | Organilog QR | Scanner le code : le technicien voit l'historique sans se connecter | PL | « votre technicien voit tout son historique, sans se connecter. » | S30 |
| 51 | Organilog listes | Les points cochés sur place sont repris dans le rapport PDF | PL | « tout est repris dans le rapport PDF. » | S30 |
| 52 | Organilog hors ligne | On remplit les bons sans réseau, synchronisation ensuite | PL | « Le technicien continue de remplir ses bons sans connexion » | S30 |
| 53 | Organilog offre | Historique par code dans les formules Pro à Premium + CARTE ; la gratuite (Basique) n'est pas dans le tableau | NU | « historique disponible via code à scanner sur l'équipement » | S31 |
| 54 | Yuman contrats | Génération en un clic des interventions préventives d'une période (offre Advanced), puis affectation ; listes sur mobile | NU | « generate in one click all the preventive and regulatory maintenance interventions. » | S33, S32 |
| 55 | Yuman contrats | Volet opérationnel et volet financier (dates de facturation distinctes, factures en une étape) | PL | « distinguish between operational dates and billing dates. » | S33 |
| 56 | Yuman fiche | Fiche équipement : nom, client, site, marque, numéro de série, mise en service, fin de garantie ; historique. « Carnet numérique » : non vu | NU | « Date of commissioning and end of warranty. » | S34 |
| 57 | Yuman coûts | Rentabilité par client et par contrat. Par site et par équipement : absent | NU | « Profitability by customer and by contract » | S32 |
| 58 | Yuman chaîne | Demande, ordre, planning, rapport, devis, facture ; contrats et stock sur les mêmes données | PL | « Each step triggers the next » | S32 |
| 59 | Mobility Work QR | Scanner ouvre la fiche | ES | — | S35 |
| 60 | Mobility Work QR | Intervention préremplie | ES | — | S35 |
| 61 | Mobility Work QR | QR d'office, impression en masse | ES | — | S36 |
| 62 | Mobility Work QR | QR externe accepté | ES | — | S37 |
| 63 | D365 contrats | Dates de service créées à l'activation ; ordre généré X jours avant (7 par défaut) | PL | « work orders are generated seven days in advance of the booking date » | S41 (24/03/2026) |
| 64 | D365 contrats | L'ordre reprend tarif, type, types d'incident et équipements du client ; modifiable | PL | « price list, work order type, incident types, and customer assets. » | S41 |
| 65 | D365 contrats | Rattacher l'équipement : travail récurrent par appareil et historique | PL | « define recurring work that should be performed on specific equipment and build service history. » | S41 |
| 66 | D365 facturation (limite) | Factures de contrat et factures d'ordres coexistent : il faut neutraliser celles des ordres (prix à 0) | PL | « create a process to disregard or mitigate the work order invoices. » | S40 (03/09/2026) |
| 67 | D365 (limite) | La réservation automatique ignore disponibilité et horaires | PL | « without considering any other factors, including if the resource is active or their working hours. » | S41 |
| 68 | D365 (limite) | Un contrat vise un seul lieu (le compte de service) | NU | « An agreement is intended to be executed at a single location » | S40 |
| 69 | D365 (limite) | Au-delà de 500 enregistrements enfants, des lignes peuvent ne pas être générées | PL | « Larger volumes of records [...] might cause a time-out » | S41 |
| 70 | D365 RMA | RMA puis bon de réception ; RTV si retour au fournisseur | PL | « create a return merchandise authorization (RMA) and then an RMA receipt. » | S38 (10/07/2026) |
| 71 | D365 RMA | RMA liable à un ordre de travail (compte et produits repris) | PL | « If the product was used on a work order, select the work order. » | S38 |
| 72 | D365 RMA | Action par ligne : créer RTV, retour entrepôt, changer le propriétaire | PL | « Select what should happen to the returned item after it's received. » | S38 |
| 73 | D365 RMA | Retour clos seulement avec une réception ; stock et équipements client ajustés | PL | « The return isn't finalized until an RMA receipt is created. » | S39 (18/08/2026) |
| 74 | D365 RMA | Avoir client possible depuis la réception | PL | « Credit To Customer » | S38 |
| 75 | D365 motifs | Défaut, client mécontent, réparation hors site, fin de location | PL | « The part or equipment is defective. » | S39 |
| 76 | Salesforce plans | Plan de maintenance pour des actifs | ES | — | S42 |
| 77 | Salesforce garantie | Conditions par produit, exclusions | ES | — | S43 |
| 78 | Huawei RMA | Le remplacement part après que Huawei confirme le besoin et reçoit les informations RMA | NU | « confirms that hardware replacement is necessary and receives the RMA information. » | S44, S45 |
| 79 | Huawei délais | « 2BD-S » : pièce **expédiée** sous 2 jours ouvrés (pas livrée), selon les capacités locales. « 30 jours » : non vu. En Europe, pas de délai garanti pour certains gros équipements | NU | « shipment date is within two business days after Huawei confirms » | S45 p.2-3, S44 p.2-3 |
| 80 | Huawei retour | Pièce défectueuse à rendre sous 15 jours ouvrés. « Dans l'emballage du remplacement » : non vu | NU | « within 15 working days after receiving the replacement parts » | S45 (23/11/2026) |
| 81 | Huawei pénalité | Non rendue à temps : réputée achetée au prix catalogue ; le transport retour est au risque du client | PL | « deemed that the customer has purchased them at the list price. » | S45, S44 |
| 82 | Huawei terrain | Le remplacement sur site est à la charge du client ; intervention sur site non incluse | PL | « the customer is responsible for on-site equipment replacement. » | S45, S44 |
| 83 | Huawei garantie | Le remplacement garde le reste de la garantie (au moins 90 jours). Hors Europe : 10 ans résidentiel ; 5 ans onduleurs C&I et centrales | NU | « continue to receive the remaining warranty or service period they originally had. » | S45 p.3 et 5 |
| 84 | SMA preuve | Facture ou certificat, plaque lisible : absents de la page | NE | — | S47 |
| 85 | SMA échange | Appareil de remplacement ; reste de garantie reporté. « Réparation sur site » : non vue | NU | « the remaining warranty period carries over to the replacement device » | S47 |
| 86 | SMA délai | Envoi en général sous 48 h ; ancien appareil remis dans l'emballage du neuf. « Gratuit seulement si convenu » : absent | NU | « Pack the defective inverter in the packaging of the replacement device » | S47, S46 |
| 87 | SMA dossier | L'installateur ouvre un dossier dans l'Online Service Center. Suivi et demandes de complément : non dits | NU | « create a case in our Online Service Center » | S47 |
| 88 | SMA forfait | Rapport + facture dans le dossier ; à facturer sous 12 mois ; Allemagne : 100 € + 20 ou 30 € selon le poids ; variable selon le pays | PL | « The service must be invoiced within 12 months after it has been provided. » | S48 |
| 89 | SMA terrain | Poser, remettre en service, remplacer l'appareil dans le produit de communication, emballer l'ancien. Sauvegarde de configuration : absente | NU | « Recommission the replacement device » | S46 |
| 90 | NetSuite RMA | Réception possible sur le RMA de garantie ; statuts et sort d'un RMA annulé : absents de la page | NU | « you can create an item receipt for the warranty item the customer returned. » | S49 |
| 91 | OxMaint | Garder courriels, avoirs et numéros RMA : absent (la page parle de certificats et manuels joints) | NE | — | S50 (24/06/2026) |
| 92 | Huawei début de garantie | Principe : pose et mise en service. Mais vente en distribution : départ au 180e jour après l'expédition Huawei, ou à la première demande de service si elle est avant (90e jour hors distribution) | PL | « the warranty period starts from the 180th day after the date of the product shipment » | S45 p.1, S44 p.1 |
| 93 | Huawei exclusions | Dégâts par un tiers non Huawei (pose, transport, entretien, réparation), numéro de série altéré, consommables (câbles, fusibles, parafoudres) ; garantie non transférable vers un autre pays | PL | « A non-Huawei third party transports, stores, installs, migrates, maintains, or repairs the equipment » (suite : « causing product faults or damages ») | S45 p.13 et 16 |
| 94 | Huawei batteries au Maroc | Ancienne gamme résidentielle LUNA2000-5/10/15-S0 : durée propre au Maroc, 7 ans (ancien produit ; les durées dépendent du pays) | PL | « 7 years: Morocco and Southern Africa (excluding South Africa) » | S45 p.7 |
| 95 | Huawei condition de connexion | Batterie résidentielle S1 : garantie avancée perdue si jamais connectée à FusionSolar ou déconnectée plus de 6 mois | PL | « the advanced warranty shall be void. » | S45 p.9 |
| 96 | Deye garantie | 5 ans depuis la pose (au plus 5,5 ans depuis l'usine) pour les onduleurs ; 10 ans micro-onduleurs ; numéro de série exigé, facture à garder ; réclamation : modèle, série, schéma des chaînes, code erreur, photos | PL | « The warranty period is 5 years from the date of installation » | S55 p.1, 5, 7 |
| 97 | Deye échange | Le client remplace et renvoie l'unité ; hors Chine il paie dédouanement et transport depuis la douane. Le Maroc n'est pas dans la liste des régions exclues de ce document (déduction) | PL | « the customer needs to pay the customs clearance fee themselves » | S55 p.2, 6, 8 |
| 98 | Solis étapes | Signalement à l'installateur, diagnostic, contrôle de couverture, RMA, envoi, pose par installateur qualifié, nouveau numéro de série enregistré, retour sous 30 jours. Aucun prêt ni pénalité chiffrée sur la page | PL | « returned within 30 days according to Solis RMA instructions » | S54 (12/08/2026) |
| 99 | SolarEdge main-d'œuvre (Amérique du Nord) | Remboursement si RMA accordé avant la pose, système connecté au portail sous 90 jours, demande sous 90 jours après envoi ; onduleur : 250 $, 95 $ ou 65 $ selon l'année | PL | « An RMA must be issued by SolarEdge in advance of replacement of the equipment. » | S56 (01/2026) |
| 100 | Arriéré de préventif (blog commercial) | Les pannes repoussent le préventif, qui s'empile ; sans priorité, on fait d'abord le plus facile | PL | « Every unplanned breakdown that pulls a technician off a scheduled PM pushes that PM into the backlog. » | S57 |

## Ce qui revient

Comptes sur les seuls points PL et NU.

| thème | points | sources | voix d'utilisateurs lues |
|---|---|---|---|
| Récurrence / génération d'interventions | 7-9, 28-30, 34-35, 46, 49, 54, 63-64 | S5, S6, S18, S19, S21, S22, S29, S32, S33, S40, S41, S53 (12) | 0 |
| RMA et retour fabricant | 70-75, 78-83, 85-90, 96-99 | S38, S39, S44-S49, S54-S56 (11) | 0 |
| QR sur l'équipement | 4-5, 10-11, 50, 53 | S3, S7, S8, S30, S31 (5) | 0 |
| Limites de la récurrence Odoo | 22-26 | S12-S16 (5) | plus de 3 auteurs, 4 fils (S12, S13, S15, S16), en anglais, dates inconnues, versions anciennes |
| Fiche + historique | 1-3, 47, 56 | S1, S2, S34, S53 (4) | 0 |
| Garantie sur la fiche | 6, 15, 33, 56 | S4, S9, S34, S51 (4) | 1 (anecdote) |
| Conditions qui font perdre ou raccourcir la garantie fabricant | 92, 93, 95, 96, 99 | S44, S45, S55, S56 (4) | 0 |
| Pièces consommées / stock | 36-40 | S21, S23, S24 (3) | 0 |
| Listes de contrôle sur place | 29, 51, 52, 54 | S18, S19, S30, S33 (4) | 0 |
| Prêt d'un appareil de remplacement temporaire | aucun | 0 | 0 |

## À garder / à éviter (petit installateur solaire)

Propositions appuyées sur les points lus.

Garder :
- Fiche équipement avec série, marque, mise en service, fin de garantie, statut sous / hors garantie et historique
  (2, 15, 33, 56). Problème résolu : savoir au téléphone si la panne est couverte.
- **Deux dates de garantie distinctes** : celle promise au client et celle du fabricant, qui peut partir de
  l'expédition et non de la pose (92, 96).
- QR : fiche et historique pour le technicien (50), signalement sans compte pré-rattaché à l'appareil avec nouvelles au
  client (10-13). Une page de suivi va plus loin que ce qui a été vu chez MaintainX (14).
- Contrat qui génère les visites quelques jours à l'avance (63), rattachées à l'appareil (65), avec option de recalcul
  depuis la dernière réalisation (34).
- « Sous garantie = pièces à zéro » décidé sur le dossier ; sinon devis prérempli, main-d'œuvre comprise (19, 20).
- Pièces prévues puis réelles, réservation puis sortie de stock à la clôture (36-38).
- Liste de contrôle reprise dans le rapport, utilisable hors réseau (51, 52).
- Dossier RMA lié au ticket et à l'appareil : numéro, date de réception du remplacement, échéance de retour par
  fabricant (15 jours ouvrés Huawei, 30 jours Solis) avec alerte, nouveau numéro de série, reste de garantie, main-
  d'œuvre fabricant à réclamer avec sa date limite quand elle existe (71, 80, 81, 83, 88, 98, 99).
- Pièces à fournir au fabricant préremplies : série, modèle, configuration des chaînes, code erreur, photos (96).
- Vérifier que le système reste connecté à la supervision du fabricant : des garanties en dépendent (95, 99).
- Suivre un appareil parti en réparation par un état de lieu simple (40).

Éviter :
- Garantie à créer soi-même en champ libre (6, anecdote).
- Un seul intervalle préventif par appareil (23).
- Deux circuits de facturation sans garde-fou (66).
- Préventif empilé sans priorité (100).
- Une durée de garantie unique par marque : elle dépend du produit et du pays (83, 94).

## Contre-argument

Contre « la génération automatique suffit » (pages lues) :
- la réservation automatique ignore disponibilité et horaires (67) ; des lignes peuvent se perdre au-delà d'un volume
  (69) ; création différée (30, 49) ;
- le préventif généré s'accumule quand les pannes prennent la place (100, blog commercial, poids faible) ;
- des utilisateurs Odoo signalent des récurrences qui ne se produisent pas ou des dates qui reculent (25, 26).

Contre les plaintes Odoo : elles sont anciennes ; une réponse dit qu'un intervalle en jours existait déjà en version 9
(22) et qu'une case de récurrence existe en 17 (24). La doc 19 lue ne décrit pas la récurrence (S52) : l'état actuel
d'Odoo n'est pas établi.

Contre un module RMA riche pour une petite entreprise : aucune page lue ne le soutient directement. Requêtes essayées :
tour 0 n° 16 et 22, tour 1 bis n° 4. Les échéances et pénalités (80, 81, 98, 99) vont plutôt dans l'autre sens.

## Non couvert

- Prêt d'un équipement de remplacement temporaire : aucune page lue n'en parle (Limble S24 et Solis S54 n'en disent
  rien). Un résumé non lu évoque Kostal (adresse en 404) : ne fonde rien.
- Fiix, Mobility Work, Salesforce : refusés.
- Champ garantie chez Limble et Organilog ; RMA chez Yuman, Organilog, Praxedo : non établis.
- Praxedo : rien de lu sur le numéro de série ni le QR.
- Pièces consommées chez Odoo Field Service ; feuilles de travail Odoo.
- Growatt, Sungrow, pompes, panneaux ; conditions d'un distributeur marocain ; sources en arabe.
- Garantie légale au Maroc envers le client (loi 31-08, DOC) : non étudiée ici. Les conditions des fabricants n'en
  disent rien : à confirmer par un professionnel.

## Sources refusées

- helpdesk.fiixsoftware.com : HTTP 403 (S26 essayée ; S25 non essayée).
- developer.salesforce.com : HTTP 403 (S42 et S43, deux essais lancés en même temps).
- help.mobility-work.com : HTTP 403 (S35 essayée ; S36, S37 non essayées).
- Hors refus : https://www.kostal-solar-electric.com/fileadmin/downloadcenter/kse/GA_KOSTAL-Inverter_fr.pdf, HTTP 404.

Les PDF Huawei, Deye et SolarEdge ont été ouverts avec WebFetch ; le texte, illisible dans sa réponse, a été lu avec
l'outil de lecture de fichier sur la copie enregistrée par WebFetch.

## Recherches du tour 1 bis

| n° | requête (mode standard) | résultat |
|---|---|---|
| 1 | UpKeep warranty asset tracker app asset warranty status under warranty expired upkeep.com | page UpKeep « warranty tracking » (S51) |
| 2 | loaner inverter program solar installer manufacturer temporary replacement unit while warranty claim | aucun prêt ; Solis (S54), SolarEdge (S56) |
| 3 | Deye Maroc garantie onduleur procédure SAV retour installateur remplacement | rien pour le Maroc ; conditions Deye (S55) |
| 4 | preventive maintenance auto-generated work orders backlog problem technicians ignore too many generated tickets small business complaint | aucune plainte de petite entreprise ; blog (S57) |
| 5 | onduleur de prêt pendant la garantie installateur photovoltaïque appareil de remplacement temporaire SAV | rien de lisible ; Kostal en 404 |
| 6 | Praxedo fiche équipement client numéro de série QR code historique contrat de maintenance aide | page sectorielle Praxedo (S53) |

Total : **6 appels** sur 10 permis.

## Texte adressé aux agents

Aucun dans les pages ouvertes. La recherche n° 6 a listé un fichier www.praxedo.com/llms.txt (destiné aux IA) : non
ouvert.

## Zones minces après lecture

- Prêt d'un appareil pendant la garantie : ni existence ni absence établies.
- Récurrence préventive dans Odoo aujourd'hui : ni la doc 19 lue ni les forums ne la tranchent.
- Procédure RMA réellement appliquée au Maroc (par Huawei ou Deye, via distributeur) : aucun document local lu.
- Aucune voix d'installateur solaire sur le suivi RMA, les contrats d'entretien ou le QR : tout vient d'éditeurs et de
  fabricants.
- Ce qui est inclus dans un contrat d'entretien solaire (contenu, prix, visites par an) : non étudié.
