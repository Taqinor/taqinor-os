# R20 — Pourquoi le stock devient faux, et ce qui le garde juste (tour 3, 26/12/2026)

**Limites, à lire avant tout.** Aucune page n'a été ouverte : tout vient des résumés écrits par `WebSearch` (24 recherches). Chaque point est « (résumé) » : ni citation, ni vérification sur la page ; le rattachement d'un point à une URL précise est parfois approximatif. La colonne « Qui parle » distingue l'utilisateur de la doc ou de l'éditeur : un point « doc », « éditeur » ou « guide » n'est pas un avis d'utilisateur. Aucun résultat Reddit n'est sorti.

## Recherches faites (requêtes exactes)

1. reddit inventory counts never match the system, nobody trusts the numbers anymore, warehouse
2. inventory record inaccuracy study 65% of SKU records wrong DeHoratius Raman causes
3. blind cycle count vs showing expected quantity forum counters just type the system number
4. electrician forum techs don't write down material used from truck stock, inventory always wrong
5. reddit small business cycle counting vs annual physical inventory what actually worked
6. écarts de stock magasinier forum sorties non enregistrées le stock logiciel ne correspond jamais au réel
7. Odoo forum inventory adjustment who can validate, restrict users from changing on hand quantity, hide expected quantity from counter
8. forum wire spool unit of measure inventory feet vs roll counted wrong negative stock entered 1 roll as 1 foot
9. negative inventory causes forum users "negative on hand" receipts entered late, backflush, should system block it debate
10. double scan duplicate receipt entered twice inventory doubled complaint app offline sync counted twice review
11. manual data entry error rate vs barcode scanning study 1 error in 300 keystrokes inventory accuracy percentage
12. inventory adjustment reason codes permissions audit trail employee hiding theft by adjusting stock forum
13. ServiceTitan community inventory counts wrong technicians not adding parts to invoice truck replenishment frustration
14. unused material returned from job never added back to inventory contractor forum leftover parts stock wrong
15. Capterra review "inventory is never accurate" software counts wrong had to go back to spreadsheet
16. news.ycombinator inventory accuracy warehouse employees software negative stock anecdote cycle count every day (domaine news.ycombinator.com)
17. Zoho inventory count variance recount approval request stock count who can approve adjust (domaine help.zoho.com)
18. Dolibarr forum erreur de saisie mouvement de stock impossible de supprimer corriger historique stock faux (domaine dolibarr.fr)
19. retour d'expérience inventaire tournant PME magasinier compter à l'aveugle recomptage écart toléré forum
20. cycle count program abandoned fell apart warehouse lessons counted during picking variance chasing forum
21. ERPNext forum stock reconciliation wrong user can edit backdated entry stock ledger confidence lost (domaines discuss.frappe.io, discuss.erpnext.com)
22. solar installer warehouse inventory wrong panels on site already allocated, inverter serial numbers missing, van stock reddit solar
23. "just adjust it" warehouse staff keep adjusting stock to match instead of finding the cause, root cause never investigated forum NetSuite inventory adjustments abuse
24. community forum inventory purchase unit box of 100 received as 1 each wrong stock quantity unit conversion changed after transactions cannot change

## Points (106)

### A. Ampleur du problème

| Id | Axe | Qui parle | Produit | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|---|
| R20-01 | Fonction | étude | commerce de détail | Sur près de 370 000 fiches auditées, 65 % étaient fausses (étude DeHoratius et Raman, 2008) ; commerce de détail, pas un installateur. (résumé) | https://econpapers.repec.org/RePEc:inm:ormnsc:v:54:y:2008:i:4:p:627-641 (+ https://www.scribd.com/document/619909654/dehoratius2008) |
| R20-02 | Fonction | étude | commerce de détail | La même étude relie l'erreur à des facteurs : un assortiment large et une structure complexe l'aggravent, les audits la réduisent. (résumé) | https://econpapers.repec.org/RePEc:inm:ormnsc:v:54:y:2008:i:4:p:627-641 (+ https://www.scribd.com/document/619909654/dehoratius2008) |
| R20-03 | Fonction | revue | tous | La littérature donne environ 20 à 70 % de fiches fausses ; un article de 2025 (Glock, Syntetos, Rekik) avance 50 à 70 % des références à un instant donné. (résumé) | https://orca.cardiff.ac.uk/id/eprint/183464/7/On%20the%20measurement%20of%20inventory%20record%20inaccuracies.pdf |
| R20-04 | Fonction | utilisateur | NetSuite | Des articles affichent plus de 100 en stock alors que l'entrepôt n'a rien. (résumé) | community.oracle.com/netsuite/english/discussion/comment/15151865 (et 15151842, 15151852) |
| R20-05 | Fonction | utilisateur | ABC Inventory | Outil jugé fonctionnel mais qui ne donne pas des comptes justes (note « correct » seulement). (résumé) | https://www.capterra.com/p/170315/ABC-Inventory/reviews/ |
| R20-06 | Fonction | utilisateur | Inventory Planner | Données saisies incomplètes : les quantités proposées sont très fausses, l'utilisateur revérifie chaque ligne à la main. (résumé) | https://www.capterra.com/p/151776/Inventory-Planner/reviews/?page=2 |
| R20-07 | Fonction | utilisateur | commerce (Hacker News) | Une personne travaillant en magasin dit que les comptes sont souvent faux de 5 à 10 %, parfois bien plus. (résumé) | news.ycombinator.com (items 24979454, 8772567, 22647583, 23330355 ; rattachement à un fil précis non établi) |
| R20-08 | Fonction | opinion | tous (Hacker News) | Atteindre 100 % coûte énormément : le rendement baisse à mesure qu'on s'en approche, des commerces acceptent un écart. (résumé) | news.ycombinator.com (items 24979454, 8772567, 22647583, 23330355 ; rattachement à un fil précis non établi) |
| R20-09 | Facilité | éditeur | tableur | Une équipe a dû refaire un comptage deux fois dans le mois parce que plusieurs personnes écrasaient le même tableur. (résumé) | https://www.boxhero.io/blog/convince-boss-inventory-management-software/ |

### B. Causes : saisie, réception, rangement

| Id | Axe | Qui parle | Produit | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|---|
| R20-10 | Fonction | éditeur | tous | L'erreur humaine, surtout à la saisie des réceptions, est citée parmi les premières causes d'écart, avec la démarque et les erreurs administratives. (résumé) | https://www.shopify.com/blog/inventory-discrepancy (variantes pays) |
| R20-11 | Fonction | consultant | entrepôt | Une mauvaise réception fait que la fiche est fausse dès le départ ; vient ensuite le stock déplacé sans transaction. (résumé) | https://www.shopify.com/blog/inventory-discrepancy (variantes pays) |
| R20-12 | Fonction | communauté | Shopify | Conseil : rapprocher à la réception ou à la clôture du bon de commande, pas corriger les comptes plus tard. (résumé) | https://community.shopify.com/t/received-the-wrong-quantity/630676.md |
| R20-13 | Fonction | communauté | Shopify | Corriger une seule variante pour que le total tombe juste enterre l'erreur et rend le comptage suivant plus difficile. (résumé) | https://community.shopify.com/t/received-the-wrong-quantity/630676.md |
| R20-14 | Fonction | formation | magasinier (FR) | Causes listées : produit déplacé sans scan, prélèvement non validé, retour client non saisi. (résumé) | https://travail-industrie.com/nos-formations/formation-logistique-entrepot-bases/module/4/chapitre/1 |
| R20-15 | Fonction | formation | magasinier (FR) | Un article rangé au mauvais endroit crée deux écarts qui se compensent : ce n'est pas une perte, c'est un rangement faux. (résumé) | https://travail-industrie.com/nos-formations/formation-logistique-entrepot-bases/module/4/chapitre/1 |
| R20-16 | Fonction | éditeur | usine (FR) | La sortie sans document, saisie « plus tard » par le magasinier, est citée comme cause majeure ; remède : enregistrer au moment du geste. (résumé) | https://origami.sa/fr/blog/factory-inventory-accuracy-gap/ |
| R20-17 | Fonction | étude citée | saisie manuelle | Une étude citée par Keyence : 3,7 % des saisies manuelles ne correspondaient pas à la donnée d'origine (contexte étiquettes tapées à la main). (résumé) | https://www.keyence.com/blog/how-to-build-the-business-case-for-automating-warehouse-scanning.jsp |
| R20-18 | Fonction | étude citée | saisie de dossiers médicaux | Comparaison hors stock : 5,8 % d'erreurs en recopie manuelle contre 1,2 % assistée, sur 2 809 champs. Ordre de grandeur seulement. (résumé) | https://www.keyence.com/blog/how-to-build-the-business-case-for-automating-warehouse-scanning.jsp |
| R20-19 | Fonction | éditeur, non sourcé | tous | « Une erreur de frappe pour 300 » circule sur des blogs vendeurs ; aucune étude primaire trouvée. (résumé) | https://www.advanced-automationinc.com/learning-center/10-causes-of-warehouse-barcode-data-errors-and-what-theyre-actually-costing-your-operation/ |
| R20-20 | Fonction | éditeur, non sourcé | entrepôt | Saisie manuelle ou scan mal tenu : exactitude de 63 à 85 % (chiffre sans source, à ne pas reprendre comme fait). (résumé) | https://www.advanced-automationinc.com/learning-center/10-causes-of-warehouse-barcode-data-errors-and-what-theyre-actually-costing-your-operation/ |
| R20-21 | Fonction | utilisateur | Sage 50 (FR) | Écarts constatés alors qu'aucun mouvement n'a été saisi depuis le 31/12 : soupçon de paramétrage ou de régularisation, donc le logiciel lui-même est mis en cause. (résumé) | https://communityhub.sage.com/fr/sage-50/f/discussion-generale/261814/bug-stock-dans-la-regul-de-stock |

### C. Sorties non notées : camionnettes et chantiers

| Id | Axe | Qui parle | Produit | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|---|
| R20-22 | Fonction | électricien | stock camion | Tenir la liste du camion de mémoire : trop à noter, abandonné. (résumé) | https://forums.mikeholt.com/threads/truck-inventory-best-practices.147793 |
| R20-23 | Fonction | électricien | stock camion | Les pièces non portées sur le bon d'intervention sont jugées la cause principale de l'inventaire qui ne tombe pas juste. (résumé) | https://forums.mikeholt.com/threads/truck-inventory-best-practices.147793 |
| R20-24 | Fonction | entrepreneur | petit matériel | La petite perte (fil) est acceptée comme coût : personne ne suit chaque pied de câble. (résumé) | https://forums.mikeholt.com/threads/truck-inventory-best-practices.147793 |
| R20-25 | Facilité | électricien | bon d'intervention | Pratique : cocher pour chaque matériau sa provenance (camion, dépôt, achat direct), puis compter et recharger à date fixe. (résumé) | https://forums.mikeholt.com/threads/truck-inventory-best-practices.147793 |
| R20-26 | Facilité | électricien | bon d'intervention | Pratique : lister tous les matériaux au dos de la copie bureau de la facture. (résumé) | https://forums.mikeholt.com/threads/truck-inventory-best-practices.147793 |
| R20-27 | Fonction | électricien | stock camion | Sans feuille de prélèvement ni fiche travail, on ne peut pas dire où le manque s'est produit. (résumé) | https://forums.mikeholt.com/threads/truck-inventory-best-practices.147793 |
| R20-28 | Fonction | électricien | bon d'intervention | À l'opposé de la perte acceptée : une entreprise fait noter aux techniciens tout ce qu'ils consomment, jusqu'à chaque domino. (résumé) | https://forums.mikeholt.com/threads/truck-inventory-best-practices.147793 |
| R20-29 | Fonction | entreprise | ServiceTitan | Les techniciens ne réinscrivent pas les pièces utilisées : le compte d'inventaire est faux. (résumé) | https://community.servicetitan.com/t5/Inventory/Tech-Inventory/m-p/48644 et .../Inventory/m-p/36279 (résumé commun) |
| R20-30 | Fonction | entreprise | ServiceTitan | Contournement demandé : laisser le technicien acheter pour un seul travail sans toucher aux comptes du dépôt. (résumé) | https://community.servicetitan.com/t5/Inventory/Tech-Inventory/m-p/48644 et .../Inventory/m-p/36279 (résumé commun) |
| R20-31 | Fonction | entreprise | ServiceTitan | Des filtres achetés directement pour un travail ont gonflé artificiellement le stock du camion. (résumé) | https://community.servicetitan.com/t5/Inventory/Tech-Inventory/m-p/48644 et .../Inventory/m-p/36279 (résumé commun) |
| R20-32 | Fonction | doc | ServiceTitan | Le réappro ne voit que les articles portés sur la facture du travail : un article oublié n'est jamais racheté. (résumé) | https://help.servicetitan.com/docs/manage-parts-and-purchase-orders |
| R20-33 | Fonction | doc | ServiceTitan | Le technicien ne peut pas changer la provenance (camion ou dépôt) d'un article sur la facture : c'est au bureau de le faire. (résumé) | https://help.servicetitan.com/docs/manage-parts-and-purchase-orders |
| R20-34 | Fonction | doc | ServiceTitan | Des pièces vendues avant la saisie de la réception donnent un solde négatif. (résumé) | https://help.servicetitan.com/docs/manage-parts-and-purchase-orders |
| R20-35 | Fonction | doc | ServiceTitan | Pour trouver la cause : comparer les comptages tournants à l'attendu ; un gros écart signale des réceptions fausses ou un usage non déclaré. (résumé) | https://help.servicetitan.com/docs/manage-parts-and-purchase-orders |

### D. Retours et restes de chantier

| Id | Axe | Qui parle | Produit | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|---|
| R20-36 | Fonction | communauté | ServiceTitan | Suivre le matériel de commande non utilisé resté dans le camion : supprimer les lignes du travail le remet au camion, seulement si la commande est détaillée ligne à ligne. (résumé) | https://community.servicetitan.com/t5/Inventory/accounting-for-unused-PO-items/td-p/21271 |
| R20-37 | Fonction | communauté | ServiceTitan | Avec des bons de commande « pièce fictive » non détaillés, il faut un ajustement manuel du camion. (résumé) | https://community.servicetitan.com/t5/Inventory/accounting-for-unused-PO-items/td-p/21271 |
| R20-38 | Facilité | communauté | ServiceTitan | Le comportement dépend d'un réglage caché de la fiche article (définition simple ou double), à vérifier avant que ça marche. (résumé) | https://community.servicetitan.com/t5/Inventory/accounting-for-unused-PO-items/td-p/21271 |
| R20-39 | Fonction | éditeur | ERP | Un reste ne revient jamais tout seul : sans mouvement de retour explicite, il « appartient » à l'atelier. (résumé) | https://www.tuhund.com/blog/topic/sRBPMp/leftover-material-after-job-order-completion |
| R20-40 | Fonction | utilisateurs | Epicor | Deux retours différents : depuis le travail (le coût du chantier reste juste) ou divers (le stock revient mais le chantier n'en sait rien). (résumé) | https://www.epiusers.help/t/job-fix-procedure/81557.md (et /t/subject-returning-raw-materials-to-stock/1984) |
| R20-41 | Fonction | éditeur | solaire | Restes de câble, attaches, connecteurs et fixations oubliés dans la camionnette : le dépôt recommande ce qui existe déjà. (résumé) | https://www.getply.com/blog/solar-installers-inventory-management-software/ , https://www.akatia.com/post/solar-installation-inventory-management-solving-truck-stock-visibility-with-a-modern-wms (résumé commun, attribution non certaine) |

### E. Solaire : réservé, double affectation, séries

| Id | Axe | Qui parle | Produit | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|---|
| R20-42 | Fonction | éditeur | solaire | Promettre deux fois les mêmes unités est un risque nommé : le matériel engagé sur un chantier ne doit pas être promis à un autre. (résumé) | https://www.getply.com/blog/solar-installers-inventory-management-software/ , https://www.akatia.com/post/solar-installation-inventory-management-solving-truck-stock-visibility-with-a-modern-wms (résumé commun, attribution non certaine) |
| R20-43 | Fonction | éditeur | solaire | Pratique décrite : commander les gros composants contre des chantiers confirmés, tenir le petit matériel en stock général. (résumé) | https://www.getply.com/blog/solar-installers-inventory-management-software/ , https://www.akatia.com/post/solar-installation-inventory-management-solving-truck-stock-visibility-with-a-modern-wms (résumé commun, attribution non certaine) |
| R20-44 | Fonction | éditeur | solaire | Un compte d'onduleurs ne répond pas au fabricant qui demande quelle unité, posée quand et où : il faut le numéro de série par chantier. (résumé) | https://www.getply.com/blog/solar-installers-inventory-management-software/ , https://www.akatia.com/post/solar-installation-inventory-management-solving-truck-stock-visibility-with-a-modern-wms (résumé commun, attribution non certaine) |
| R20-45 | Fonction | éditeur | solaire | Erreurs d'étiquetage ou retard de saisie de la consommation font paraître plus de stock qu'il n'y en a. (résumé) | https://www.getply.com/blog/solar-installers-inventory-management-software/ , https://www.akatia.com/post/solar-installation-inventory-management-solving-truck-stock-visibility-with-a-modern-wms (résumé commun, attribution non certaine) |

### F. Unités : mètre, rouleau, boîte, pièce

| Id | Axe | Qui parle | Produit | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|---|
| R20-46 | Fonction | utilisateur | ServiceTitan | Fil acheté au rouleau et consommé au pied : compter 4 rouleaux dans l'unité de stock a produit un manque affiché de 996 pieds. (résumé) | https://communities.servicetitan.com/t5/Inventory/Unit-of-Measure-and-the-Inventory-Module/m-p/44831 |
| R20-47 | Fonction | utilisateurs | ERPNext | Une unité « rouleau » seule ne sait pas dire la longueur restante sur une bobine entamée ; certains stockent en longueur et convertissent. (résumé) | https://discuss.frappe.io/t/maintaining-stock-of-material-that-comes-on-spools-wire-tubing-etc/20220 |
| R20-48 | Fonction | consultant | réception | La même unité « ROLL » servait pour des rouleaux de 100 et de 1 000 pieds : erreur de réception ; remède : des unités nommées avec leur longueur. (résumé) | https://www.morganfranklin.com/?p=11549 |
| R20-49 | Facilité | éditeur | Aptora | Ajuster dans l'unité de stock ou de vente, pas d'achat : 50 pieds manquants sur un rouleau de 250 se saisissent « -50 ». (résumé) | https://www.aptora.com/help/tom/unit-of-measure |
| R20-50 | Fonction | utilisateur | NetSuite | 4 boîtes de 100 vis commandées, 4 vis reçues en stock (réception à 0,32 $) : la conversion boîte/pièce n'a pas joué. (résumé) | https://archive.netsuiteprofessionals.com/t/100088/when-ordering-packs-of-100-or-25-having-receiving-issues-mis |
| R20-51 | Fonction | communauté | IFS | Commander en boîtes et stocker à la pièce exige un facteur de conversion défini sur l'article (1 boîte = 100). (résumé) | https://community.ifs.com/questions/18171 |
| R20-52 | Fonction | doc | ERPNext | Fixer unité d'achat et facteur une fois ; ne pas changer la conversion d'un document passé pour s'adapter à un nouveau conditionnement. (résumé) | https://docs.frappe.io/erpnext/user/manual/en/purchasing-in-different-unit |
| R20-53 | Fonction | doc | ReadySell | Stock reçu dans la mauvaise unité : il faut parfois tout vider puis ressaisir en unités (10 boîtes de 10 = 100). (résumé) | https://readysell.atlassian.net/wiki/spaces/RSELL/pages/15958298/ |

### G. Stock négatif

| Id | Axe | Qui parle | Produit | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|---|
| R20-54 | Fonction | doc | PeopleSoft | Causes citées : réception saisie après l'expédition, transfert de casier posté après consommation, erreur de quantité. (résumé) | https://docs.oracle.com/cd/F96358_01/fscm92pbr51/eng/fscm/scem/DeterminingYourNegativeInventoryStrategy-c9fb95.html (et G17334 DefiningtheNegativeInventoryOption) |
| R20-55 | Fonction | doc | PeopleSoft | Option « stock négatif » coupée : toute transaction qui ferait passer sous zéro est rejetée. (résumé) | https://docs.oracle.com/cd/F96358_01/fscm92pbr51/eng/fscm/scem/DeterminingYourNegativeInventoryStrategy-c9fb95.html (et G17334 DefiningtheNegativeInventoryOption) |
| R20-56 | Fonction | doc | PeopleSoft | Même autorisé, le négatif est un état invalide à rapprocher sans tarder. (résumé) | https://docs.oracle.com/cd/F96358_01/fscm92pbr51/eng/fscm/scem/DeterminingYourNegativeInventoryStrategy-c9fb95.html (et G17334 DefiningtheNegativeInventoryOption) |
| R20-57 | Fonction | doc | Infor LN | Le négatif est présenté comme légitime quand la marchandise est là mais la réception pas encore enregistrée. (résumé) | https://docs.infor.com/ln/10.4/en-us/lnolh/help/wh/onlinemanual/000317.html |
| R20-58 | Fonction | doc | Sage 100 | Quand une réception comble un solde négatif, le coût moyen peut être faussé (ventes traitées à coût zéro entre-temps). (résumé) | https://help-sage100.na.sage.com/2018/Subsystems/IM/ConceptTopics/Negative_Quantity_Adjustments.htm |
| R20-59 | Fonction | utilisateur | Oracle EBS | Des sorties automatiques passent en négatif alors que le réglage du site dit non. (résumé) | https://community.oracle.com/CustomerConnect/discussion/953104/allowing-negative-inventory-for-backflush-transactions |
| R20-60 | Facilité | doc d'aide | Easilys (FR) | Négatif = sorties sans entrées ou sorties saisies deux fois : l'aide envoie lire l'historique pour trouver la sortie en trop. (résumé) | https://help.mapal-os.com/fr/easilys-fr/stock-4/stock-6/corriger-un-stock-negatif/ |

### H. Doubles saisies et hors-ligne

| Id | Axe | Qui parle | Produit | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|---|
| R20-61 | Fonction | éditeur concurrent | applis de scan | Une synchro naïve rejoue la file ou applique un scan deux fois : le compte dépasse la réalité. (résumé) | https://www.cleverence.com/articles/business-blogs/offline-warehouse-receiving-4837/ et https://klovio.pages.dev/product/offline-mode (résumé commun) |
| R20-62 | Fonction | conception | applis de scan | Réseau coupé avant l'accusé : renvoyer le même identifiant d'événement, pas créer une nouvelle réception. (résumé) | https://www.cleverence.com/articles/business-blogs/offline-warehouse-receiving-4837/ et https://klovio.pages.dev/product/offline-mode (résumé commun) |
| R20-63 | Facilité | conception | applis de scan | Le bip doit dire « enregistré sur l'appareil », pas « passé en stock ». (résumé) | https://www.cleverence.com/articles/business-blogs/offline-warehouse-receiving-4837/ et https://klovio.pages.dev/product/offline-mode (résumé commun) |
| R20-64 | Facilité | éditeur | lecteurs | Refuser sur l'appareil, avant la file : série en double, dépassement de commande, article inattendu. (résumé) | https://www.cleverence.com/articles/business-blogs/offline-warehouse-receiving-4837/ et https://klovio.pages.dev/product/offline-mode (résumé commun) |
| R20-65 | Fonction | utilisateurs | QuickBooks | Des réceptions d'articles apparaissent en double (fils « duplicated item receipts »). (résumé) | https://quickbooks.intuit.com/community/other-questions-72/duplicated-item-receipts-141207 (et 375571) |
| R20-66 | Fonction | utilisateur | Dolibarr (FR) | Remettre en brouillon ou supprimer une facture fournisseur produit un mouvement de stock inattendu. (résumé) | https://www.dolibarr.fr/forum/t/probleme-de-mouvement-stock-lorsque-je-repasse-la-facture-fournisseur-en-brouillant-ou-je-la-supprime-avec-la-quantite-du-stock-produit-zero/43262 |

### I. Comptage tournant contre inventaire annuel

| Id | Axe | Qui parle | Produit | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|---|
| R20-67 | Fonction | guide | tous | S'il faut choisir, le comptage tournant : il attrape plus d'erreurs qu'un seul comptage annuel et laisse une meilleure piste. (résumé) | https://fitsmallbusiness.com/cycle-count/ et https://www.netsuite.com/portal/resource/articles/inventory-management/cycle-count-vs-physical-count.shtml (résumé commun, attribution non certaine) |
| R20-68 | Fonction | guide | tous | L'inventaire complet annuel reste exigé par beaucoup d'auditeurs ; il coûte du personnel, des heures sup et ralentit la vente. (résumé) | https://fitsmallbusiness.com/cycle-count/ et https://www.netsuite.com/portal/resource/articles/inventory-management/cycle-count-vs-physical-count.shtml (résumé commun, attribution non certaine) |
| R20-69 | Fonction | guide | petite entreprise | Ne lancer le tournant qu'après au moins un inventaire complet. (résumé) | https://fitsmallbusiness.com/cycle-count/ et https://www.netsuite.com/portal/resource/articles/inventory-management/cycle-count-vs-physical-count.shtml (résumé commun, attribution non certaine) |
| R20-70 | Fonction | guide | tous | Si le tournant trouve sans cesse des écarts : refaire un comptage complet, puis reprendre. (résumé) | https://fitsmallbusiness.com/cycle-count/ et https://www.netsuite.com/portal/resource/articles/inventory-management/cycle-count-vs-physical-count.shtml (résumé commun, attribution non certaine) |
| R20-71 | Fonction | consultant | entrepôt | Certaines entreprises passent plus de temps à rapprocher qu'à compter et abandonnent le programme de comptage tournant. (résumé) | https://effectiveinventory.com/inventory-cycle-counts-process-procedures/ |
| R20-72 | Fonction | guide | entrepôt | Compter pendant une réception active donne des écarts qu'on ne distingue pas d'une vraie perte. (résumé) | https://ironsideriskadvisors.com/the-complete-guide-to-cycle-counting/ |
| R20-73 | Fonction | guide | entrepôt | Attendre une semaine pour enquêter sur un écart : la plupart des preuves ont disparu. (résumé) | https://ironsideriskadvisors.com/the-complete-guide-to-cycle-counting/ |
| R20-74 | Fonction | guide | entrepôt | Un programme tenu trois mois puis lâché laisse un faux sentiment de sécurité. (résumé) | https://ironsideriskadvisors.com/the-complete-guide-to-cycle-counting/ |
| R20-75 | Facilité | éditeur | petite structure | Un programme modeste mais régulier vaut mieux qu'un programme ambitieux abandonné. (résumé) | https://blog.cyberstockroom.com/2026/12/01/cycle-counts-without-shutting-down/ |
| R20-76 | Fonction | éditeur | tous | Avant de compter : poster les mouvements en attente, geler l'emplacement, noter les sorties d'urgence ; cela supprime la plupart des faux écarts. (résumé) | https://blog.cyberstockroom.com/2026/12/01/cycle-counts-without-shutting-down/ |
| R20-77 | Fonction | guide | tous | Choisir quoi compter par criticité ABC, valeur, rotation ou historique d'écarts. (résumé) | https://www.cleverence.com/articles/3pl-business-fr/inventory-audit-steps-methods-fixes-discrepancies-72849315/ |

### J. Comptage à l'aveugle et recomptage

| Id | Axe | Qui parle | Produit | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|---|
| R20-78 | Fonction | doc | Dynamics 365 | La quantité attendue n'est jamais montrée au compteur, pour empêcher les faux comptes volontaires. (résumé) | https://learn.microsoft.com/en-us/dynamics365/supply-chain/warehousing/cycle-counting-scenarios |
| R20-79 | Facilité | aide éditeur | ShipHero | En aveugle, les écarts n'apparaissent que sur le rapport final, pas en direct. (résumé) | https://software-help.shiphero.com/hc/en-us/articles/7717151751693 |
| R20-80 | Facilité | aide éditeur | ShipHero | Sans aveugle : alerte immédiate si le compte diffère, le compteur recompte et corrige sur place. (résumé) | https://software-help.shiphero.com/hc/en-us/articles/7717151751693 |
| R20-81 | Fonction | doc | PeopleSoft | Mode non aveugle : la quantité système pré-remplit la case ; on ne la change qu'en cas d'écart, d'où le risque de validation sans compter. (résumé) | https://docs.oracle.com/cd/G17334_01/fscm92pbr52/eng/fscm/sinv/UnderstandingCounts-9f24f5.html |
| R20-82 | Fonction | doc | Extensiv | Comptage « technique » (quantité visible) obligatoire pour les articles à lot ou à actif : l'aveugle n'est pas universel. (résumé) | https://help.extensiv.com/wm-cycle-counting-classic/1619068-cycle-counting-overview-classic |
| R20-83 | Fonction | guide (FR) | tous | Écart au-delà d'un seuil (quantité ou valeur) : recomptage par un second agent ; aucune source ne donne de seuil universel. (résumé) | https://www.cleverence.com/articles/3pl-business-fr/inventory-audit-steps-methods-fixes-discrepancies-72849315/ |
| R20-84 | Fonction | guide (FR) | tous | Écart qui survit au recomptage : chercher la cause avant d'ajuster. (résumé) | https://www.cleverence.com/articles/3pl-business-fr/inventory-audit-steps-methods-fixes-discrepancies-72849315/ |
| R20-85 | Fonction | formation | magasinier (FR) | L'opérateur transmet ses résultats au responsable et ne corrige pas seul. (résumé) | https://travail-industrie.com/nos-formations/formation-logistique-entrepot-bases/module/4/chapitre/1 |
| R20-86 | Facilité | annonce éditeur | Zoho Inventory | 2026 : comptage en brouillon, puis comparaison compté/attendu et envoi en ajustement. (résumé) | https://help.zoho.com/portal/en/community/topic/whats-new-in-zoho-inventory-january-march-2026-1 |

### K. Qui corrige, motifs, journal

| Id | Axe | Qui parle | Produit | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|---|
| R20-87 | Fonction | utilisateur/forum | Odoo | Par défaut, l'utilisateur d'inventaire et l'administrateur peuvent tous deux ajuster le stock. (résumé) | https://www.odoo.com/forum/help-1/restrict-product-quantity-adjustments-for-inventory-users-solved-268342 |
| R20-88 | Fonction | forum | Odoo | Vouloir des compteurs qui saisissent sans valider demande du développement ou un réglage technique. (résumé) | https://www.odoo.com/forum/help-1/inventory-count-restricted-access-287676 |
| R20-89 | Fonction | forum | Odoo 19 | Pas d'étape d'approbation intégrée ; le plus simple est de réserver « Appliquer » aux responsables. (résumé) | https://www.odoo.com/forum/help-1/inventory-count-restricted-access-287676 |
| R20-90 | Fonction | boutique d'apps | Odoo | Des modules payants ou tiers vendent « compter » séparé de « valider » (preuve d'un manque de base). (résumé) | https://apps.odoo.com/apps/modules/18.0/ms_apply_stock_quant et .../ts_restrict_inventory_adjustment |
| R20-91 | Fonction | utilisateur | Odoo | Un utilisateur est bloqué par « seul un responsable peut valider » ; le contournement proposé est de surcharger le code, jugé risqué. (résumé) | https://www.odoo.com/forum/help-1/inventory-count-restricted-access-287676 |
| R20-92 | Facilité | forum | Zoho | Il faut activer le module de comptage puis donner un droit aux non-administrateurs. (résumé) | https://help.zoho.com/portal/en/community/topic/odd-differential-in-accounting-and-physical-stock (et /stocktake) |
| R20-93 | Fonction | support | Zoho | Toute variation de stock exige un document, qui montre qui a ajusté et quand. (résumé) | https://help.zoho.com/portal/en/community/topic/odd-differential-in-accounting-and-physical-stock (et /stocktake) |
| R20-94 | Fonction | guide | tous | Un bon journal : qui, quand, article, lieu, quantité avant et après, motif et note. (résumé) | https://appmaster.io/blog/inventory-adjustment-log-reason-codes-audit-trail |
| R20-95 | Fonction | guide | tous | Les motifs séparent la perte attendue (casse) de la perte anormale (vol) ; vol, grosse perte et gros ajustement passent par un responsable. (résumé) | https://appmaster.io/blog/inventory-adjustment-log-reason-codes-audit-trail |
| R20-96 | Fonction | doc | Oracle Retail | Chaque personne ne voit que les motifs qu'elle a le droit d'utiliser. (résumé) | https://docs.oracle.com/en/industries/retail/store-inventory-op-cloud/latest/rsoug/inventory-adjustments.htm |
| R20-97 | Fonction | guide | tous | Sans motif, on corrige le chiffre sans jamais toucher le processus qui l'a faussé. (résumé) | https://blog.firmanager.cloud/cycle-count-procedures/ |
| R20-98 | Fonction | doc | Zoho ERP | L'ajustement sert aux écarts hors activité normale (vol, casse, erreur de saisie) mais n'explique pas à lui seul pourquoi. (résumé) | https://www.zoho.com/en-in/erp/help/inventory/inventory-adjustments/understanding-inventory-adjustments.html |

### L. Réparer une erreur : annuler, antidater, historique

| Id | Axe | Qui parle | Produit | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|---|
| R20-99 | Fonction | membre du forum | Dolibarr (FR) | Pas d'annulation directe : on passe un mouvement inverse au même entrepôt, avec la référence de l'erreur. (résumé) | https://www.dolibarr.fr/forum/t/reverse-mouvement-de-stock/47613 |
| R20-100 | Fonction | utilisateurs | Dolibarr v20/v21 | Le bouton « inverser » un mouvement ne changeait pas le stock ; correction annoncée seulement en v23. (résumé) | https://www.dolibarr.fr/forum/t/reverse-mouvement-de-stock/47613 |
| R20-101 | Fonction | intervenant | Dolibarr | Position assumée : l'erreur doit rester visible pour comprendre l'historique (55 saisi au lieu de 50, corrigé par -5). (résumé) | https://www.dolibarr.fr/forum/t/resolu-supprimer-modifier-une-correction-de-stock/29745 |
| R20-102 | Facilité | utilisateur | Dolibarr 9 | Après une correction fausse, impossible de modifier le mouvement : il faut en refaire un. (résumé) | https://www.dolibarr.fr/forum/t/resolu-supprimer-modifier-une-correction-de-stock/29745 |
| R20-103 | Fonction | utilisateur | Dolibarr | Sortie faite sans numéro de lot : le total du produit est faux ; l'utilisateur finit par corriger en base puis inventorier. (résumé) | https://www.dolibarr.fr/forum/t/erreur-dans-le-decompte-des-stocks/48104 |
| R20-104 | Fonction | utilisateur | ERPNext | Une réception antidatée n'est pas absorbée par le rapprochement de stock postérieur. (résumé) | https://discuss.frappe.io/t/stock-ledger-mismatch-backdated-stock-entry-not-being-absorbed-by-future-stock-reconciliation/162070 |
| R20-105 | Fonction | utilisateur | ERPNext 15.79+ | Toute écriture sur un lot ou une série est refusée si un inventaire plus récent existe : il faut annuler l'inventaire, corriger, refaire. (résumé) | https://discuss.frappe.io/t/later-stock-reconciliation-blocks-backdated-entries-on-batched-items/165406 |
| R20-106 | Fonction | utilisateurs | ERPNext v13 | Le journal immuable a fait échouer des corrections antidatées ; des entreprises sont revenues à la v12 (dit par un intervenant). (résumé) | https://discuss.frappe.io/t/breaking-change-v13-introducing-immutable-ledgers-in-erpnext/52953 |

## Ce qui ressort

1. La première cause n'est pas le calcul du logiciel mais le geste non saisi : sortie de camion, retour de chantier, réception tardive, saisie « plus tard » (R20-16, 23, 29, 39).
2. L'erreur est massive même là où l'on audite (65 % de fiches fausses en commerce de détail, R20-01) : promettre « stock juste » sans comptage régulier n'est pas crédible.
3. Les unités sont un piège concret et chiffrable : rouleau contre mètre, boîte contre pièce (R20-46, 48, 50). Pour le câble, il faut une unité de stock en mètres, le rouleau avec sa longueur nommée, et la longueur restante.
4. Les retours ne se font pas seuls ; le retour doit partir du chantier pour que le coût du chantier reste juste (R20-39, 40).
5. Le comptage tournant l'emporte sur le seul annuel, mais il meurt s'il coûte plus en rapprochement qu'en comptage (R20-71) : peu d'articles, choisis, mouvements gelés, motif obligatoire.
6. À l'aveugle pour empêcher de recopier le chiffre, avec recomptage au-delà d'un seuil ; le compteur ne valide pas seul.
7. Séparer « compter » de « valider » est demandé et mal servi par Odoo de base (R20-87 à 91).
8. Corriger par mouvement inverse visible est la règle admise ; le refus sec de toute correction antidatée (ERPNext) ou un bouton d'annulation cassé (Dolibarr) détruisent la confiance.
9. Pour un solaire : matériel réservé par chantier et numéro de série des onduleurs par chantier (R20-42, 44 ; sources éditeurs seulement).

## Ce qui se contredit

- Voir la quantité attendue : Dynamics la cache toujours (R20-78) ; ShipHero note que la montrer permet de recompter sur place (R20-80) ; Extensiv l'impose pour les lots et actifs (R20-82).
- Stock négatif : PeopleSoft peut le bloquer et le dit « invalide » ; Infor le juge légitime quand la réception n'est pas encore saisie (R20-55 à 57).
- Petit matériel : une entreprise fait noter chaque domino, d'autres acceptent la perte (R20-24, 28).
- Journal immuable : protège l'historique (R20-101) mais a bloqué des corrections et fait reculer des entreprises (R20-105, 106).
- Comptage tournant : supérieur à l'annuel selon les guides, abandonné par certains car trop lourd (R20-67, 71).

## Ce que je n'ai pas trouvé

- Aucun récit Reddit ; aucun témoignage direct d'un magasinier francophone ou marocain sur le comptage à l'aveugle ou tournant.
- Aucun récit d'une équipe qui dit « plus personne ne croit le logiciel » au-delà de ce que R7 a déjà (registre papier parallèle, retour à Excel).
- Aucun récit de vol masqué par des ajustements.
- Aucun taux d'erreur mesuré chez des installateurs ou artisans ; aucun chiffre avant/après comptage tournant en petite structure.
- Aucun seuil de recomptage recommandé avec une valeur chiffrée.
- Rien sur la mesure d'une bobine de câble entamée (pesée, marquage métrique) par des utilisateurs.
