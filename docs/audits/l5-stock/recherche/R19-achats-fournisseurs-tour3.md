# R19 — Acheter et recevoir dans une petite entreprise (tour 3, 26/12/2026)

**Limite à lire avant.** Aucune page ouverte (`WebFetch` non essayé, selon le brief). Chaque point vient du **résumé rédigé par `WebSearch`** : `(résumé)`, jamais une citation. Un résumé mélange plusieurs liens : le rattachement d'un point à une URL est approximatif. Dates et métiers des auteurs en général inconnus ; des fils peuvent être anciens. Les points des tours 1-2 (surtout R11) ne sont pas repris.

Colonne « Qui » : **U** = un utilisateur le dit ; **E** = éditeur, vendeur, module ou documentation (fait de conception, pas un avis) ; **A** = article, guide ou tiers. Axe : F fonction, S facilité, B beauté.

## Recherches faites (24 sur 24, `WebSearch`, requêtes exactes)

1. `Cin7 Core reviews purchase orders supplier complaints partial receiving landed cost users reddit capterra`
2. `Katana MRP purchasing reviews purchase orders "partial" receiving supplier email users complain`
3. `Unleashed software reviews purchase orders complaints supplier lead times reorder suggestions`
4. `Fishbowl inventory purchase order complaints receiving returns vendor reorder users review`
5. `Dolibarr forum commande fournisseur réception partielle reliquat problème`
6. `Dolibarr forum envoyer commande fournisseur par mail relance retard de livraison date prévue`
7. `Odoo forum vendor lead time reminder late deliveries follow up supplier purchase order overdue frustration`
8. `Odoo forum return to vendor damaged goods after receipt credit note purchase order confusing`
9. `reddit smallbusiness how do you keep track of purchase orders and follow up with suppliers on late shipments spreadsheet email`
10. `electricians supply house backorder partial delivery missing material frustration forum electriciantalk mikeholt order wrong parts delivered`
11. `solar installer panels delivered damaged distributor claim short shipment complaint reddit r/solar installers distributor lead time`
12. `WhatsApp purchase orders to suppliers small business problems lost messages wrong quantity order confirmation`
13. `inFlow inventory community purchase order email supplier partial receive return to vendor complaint`
14. `Zoho Inventory community purchase order partially received cancel remaining quantity bill price differs vendor credit frustrating`
15. `QuickBooks community purchase order emails to vendor not received go to spam sent from intuit complaint`
16. `forum artisan électricien fournisseur livraison en retard reliquat bon de livraison incomplet facture ne correspond pas à la commande logiciel`
17. `Sage 50 OR Sage 100 forum commande fournisseur reliquat solder commande livraison partielle problème utilisateur`
18. `automatic reorder suggestions don't trust reddit inventory software recommends too much stock MOQ case pack rounding complaint`
19. `Capterra review "purchase orders" "lead time" inventory software cons "can't" supplier history price changes small business 2025`
20. `community Odoo OR reddit purchase price history per vendor not updated automatically price increase supplier pricelist frustration`
21. `three way match small business purchase order receipt invoice mismatch price quantity discrepancy bookkeeper reddit how handle overbilled`
22. `Odoo forum reordering rules creates unwanted RFQ automatically turned off don't trust scheduler minimum order quantity vendor pricelist`
23. `Maroc commande fournisseur retard livraison panneaux solaires onduleurs distributeur installateur rupture importation problème prix change`
24. `contractor material order app photo of delivery packing slip match to PO loved field receiving reviews Kojo Procore materials users say`

## Points

### A. Recevoir : partiel, reliquat, solde, trop reçu

| ID | Axe | Qui | Produit | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|---|
| R19-01 | S | E | Cin7 Core | Recevoir en partie un achat « standard » donne une erreur : il faut d'abord le convertir en achat « avancé ». Le mode se choisit avant de savoir comment le camion arrivera. (résumé) | help.core.cin7.com « Advanced Purchase - Partial Orders/Deliveries » |
| R19-02 | F | E | Katana | Un bon peut être reçu en autant de fois que nécessaire. (résumé) | support.katanamrp.com/en/articles/5944993 |
| R19-03 | F | E | Katana | La réception partielle d'un bon qui porte des frais annexes n'est pas disponible. (résumé) | support.katanamrp.com/en/articles/5944993 |
| R19-04 | S | E | Katana (sous-traitance) | On coche seulement ce qui est arrivé ; le reste reste « attendu ». (résumé) | support.katanamrp.com/en/articles/9929911 |
| R19-05 | S | E | inFlow | Réception ligne par ligne ; le bon reste ouvert puis « Complete receiving » ajoute le reste. (résumé) | inflowinventory.com/support/cloud « partially receive… » |
| R19-06 | B | E | inFlow | Un rond à moitié rempli marque la ligne reçue en partie, plein quand tout est là : l'état se lit sans ouvrir. (résumé) | inflowinventory.com/support/cloud « partially receive… » |
| R19-07 | F | A | Dolibarr | Réception partielle = statut « Reçu partiellement » ; on revient sur la fiche pour le reste, et un bouton « Classer réception » solde quand le total ne sera pas atteint. (résumé) | d-booker.fr doli-commercant2E-ch21_reception_deb.pdf |
| R19-08 | F | U | Dolibarr | Commandé 5, on peut réceptionner 10 sans erreur ni avertissement ; l'auteur veut que ce soit bloqué. (résumé) | dolibarr.org/forum/t/…reception-allows-receiving-more-than-ordered…/30378 |
| R19-09 | S | U | Dolibarr | Fil « frustrant » sur la validation d'expéditions partielles, avec mise à jour de statut à la main en SQL (cause non lisible dans le résumé ; porte sur l'expédition, pas l'achat). (résumé) | dolibarr.org/forum/t/frustrating-issue-with-validating-partial-shipments…/30090 |
| R19-10 | F | U | Sage 50 FR | 30 tonnes reçues sur 100 commandées : l'utilisateur demande comment garder le solde de 70. (résumé) | communityhub.sage.com/fr sage-50 « transfert… quantité partielle » /252067 |
| R19-11 | F | U | Sage 100 | En transformant une commande en bon avec une quantité inférieure, la ligne d'origine ne reste pas pour le reliquat. (résumé) | communityhub.sage.com/fr sage-100 « processus de transformation CMD en BL et reliquats » /241757 |
| R19-12 | S | U | Sage 50 FR | Impossible de solder une commande : message disant qu'elle est passée sur un BL ou une facture non validés ; le lien avec la commande d'origine semble perdu. (résumé) | communityhub.sage.com/fr sage-50 « solde de commande impossible » /234468 |
| R19-13 | F | U | Sage 50 FR | Des nombres négatifs apparaissent dans les colonnes « quantité en commande client / fournisseur ». (résumé) | communityhub.sage.com/fr sage-50 « nombres négatifs Qté en cde » /202879 |
| R19-14 | F | U | Sage 100 | Fil sur une incohérence entre le bon de livraison et l'entrée en stock (détail non lisible). (résumé) | communityhub.sage.com/fr sage-100 « incohérence BL et entrée en stock » /253660 |
| R19-15 | F | E | Zoho | On peut annuler le reliquat d'une commande, seulement sur les quantités ni facturées ni reçues. (résumé) | zoho.com/inventory/kb « so-items-cancel » ; zoho.com/sa/procurement « cancel purchase orders » |
| R19-16 | S | E | Zoho | Pour réduire une quantité déjà facturée, seul chemin donné : supprimer la facture liée puis recommencer. (résumé) | zoho.com/inventory/kb « so-items-cancel » ; zoho.com/sa/procurement « cancel purchase orders » |
| R19-17 | F | E | Business Central | Option « pas de reliquat » : la quantité commandée s'ajuste au reçu ; une tolérance en pourcentage accepte un écart. (Autre produit que ceux visés.) (résumé) | docs.groupe-calliope.com « Gestion des reliquats fournisseur » (Business Central) |
| R19-18 | F | A | général | Conseil : réclamer le reliquat en comparant à la date promise, facture et numéros de colis à l'appui. (résumé) | achats.org/livraison/livraison-partielle ; blogistics.fr « reliquat » |
| R19-19 | F | A | général | Deux façons de facturer un partiel : une facture par expédition ou une facture globale à la clôture ; le logiciel doit admettre les deux. (résumé) | achats.org/livraison/livraison-partielle ; blogistics.fr « reliquat » |

### B. Abîmé, manquant, mauvais article : constater à l'arrivée

| ID | Axe | Qui | Produit | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|---|
| R19-20 | F | E | distributeur (BayWa) | Dégât non noté sur le bon de livraison = pas de réclamation transporteur ; signer, c'est accepter « en l'état ». (résumé) | solar-store-us.baywa-re.com/delivery-inspection-checklist |
| R19-21 | F | E | distributeur (Greentech) | Photographier CHAQUE panneau abîmé et le noter sur le bon avant de signer. (résumé) | greentechrenewables.com/delivery-checklist |
| R19-22 | F | E | Solis (onduleurs) | Dégât à écrire sur le bon avant signature et à signaler au fabricant sous 24 heures. (résumé) | solis-service.solisinverters.com « receiving damaged goods from Solis » |
| R19-23 | F | E | Solis | Pour un envoi hors Solis, c'est celui qui a organisé le transport (distributeur, revendeur ou installateur) qui réclame. (résumé) | solis-service.solisinverters.com « receiving damaged goods from Solis » |
| R19-24 | F | E | US Solar Supplier | Dossier demandé : photo de la palette avant déballage, étiquette de transport, gros plans, papiers annotés. (résumé) | ussolarsupplier.com/pages/claim-form |
| R19-25 | F | U | solaire (forum) | Bon cas : le revendeur a fait revenir le transporteur le lendemain pour reprendre les panneaux. (résumé) | forum.solar-electric.com « Minor shipping damage » / « Bottom module on pallet broken » |
| R19-26 | F | U | solaire (forum) | Conseil d'un membre : en cas de doute sérieux, refuser la livraison, ouvrir la réclamation et appeler chaque jour. (résumé) | forum.solar-electric.com « Minor shipping damage » / « Bottom module on pallet broken » |
| R19-27 | F | U | particulier (article) | Palette posée par-dessus des panneaux : conseil de tout documenter et de pousser la réclamation auprès du vendeur ET de l'assureur du colis. (résumé) | thecooldown.com « solar panel delivery protection issues » |
| R19-28 | F | U | grossiste électrique | On commande 10 XYZ, on reçoit 100 ABC, ou la facture porte une référence et le carton une autre : « problème du comptoir ». (résumé) | forums.mikeholt.com « I need to stop going to the supply house » /97260 |
| R19-29 | F | U | grossiste électrique | Parade : se faire livrer au moins un jour avant le chantier pour corriger à temps. (résumé) | forums.mikeholt.com « I need to stop going to the supply house » /97260 |
| R19-30 | F | U | grossiste électrique | Un envoi partiel est jugé inacceptable en chantier : pas question de refaire un trajet pour le reste. (résumé) | forums.mikeholt.com « I need to stop going to the supply house » /97260 |

### C. Retour au fournisseur et avoir

| ID | Axe | Qui | Produit | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|---|
| R19-31 | S | U | Odoo | Articles abîmés découverts après réception, facture déjà payée : l'utilisateur dit n'avoir trouvé aucun article sur retour puis remplacement. (résumé) | odoo.com/forum « how to return purchased items 102240 » |
| R19-32 | F | U | Odoo | 20 reçus, 3 abîmés : « retour pour échange » sur la réception ; l'historique montre réception, retour, réception du remplacement. (résumé) | odoo.com/forum « purchase return for exchange… 280672 » |
| R19-33 | F | U | Odoo | Retours des mois après : contournement manuel, réception par réception, puis avoir ; un autre propose un champ de référence libre pour retrouver la réception d'origine. (résumé) | odoo.com/forum « vendor return for multiple products at a time 266558 » |
| R19-34 | F | E | module Odoo tiers | Le retour est suivi en étapes avec une issue choisie (remboursement, réparation, remplacement, avoir futur) ; l'avoir se crée à part. (résumé) | apps.odoo.com eg_vendor_return_management |
| R19-35 | S | E | inFlow | Le retour part du bon de commande d'origine (onglet Retour, remplissage automatique possible) et le bouton paiement devient « Remboursement ». (résumé) | inflowinventory.com/support/cloud « return items to my vendor » + onpremise |
| R19-36 | F | E | inFlow | Pas de procédure RMA (autorisation de retour) pour l'instant, selon l'éditeur. (résumé) | inflowinventory.com/support/cloud « return items to my vendor » + onpremise |
| R19-37 | F | E | inFlow sur site | Si le fournisseur n'est pas encore payé, le retour n'apparaît pas comme remboursement : il est déduit du solde de la commande. (résumé) | inflowinventory.com/support/cloud « return items to my vendor » + onpremise |
| R19-38 | F | U | Dolibarr | Fil cherchant à saisir une quantité négative en réception pour enregistrer un retour et mettre le stock à jour. (résumé) | dolibarr.org/forum/t/…negative-quantity…product-returns…/30514 |

### D. Retards, relances, délais réels

| ID | Axe | Qui | Produit | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|---|
| R19-39 | F | U | Odoo | Un utilisateur demande si des courriels peuvent rappeler à l'acheteur les retards de livraison (pas de réponse acceptée visible). (résumé) | odoo.com/forum « remind of a delay late delivery 205521 » |
| R19-40 | F | E | Odoo 14 | Rappel envoyé au fournisseur quelques jours avant la date prévue, automatique ou manuel, texte modifiable. (résumé) | slideshare « odoo purchase automate suppliers followups based on OTDs » |
| R19-41 | F | U | Odoo 14 | Rappel au fournisseur 5 jours avant ; s'il change la date par le lien, l'acheteur reçoit une alerte d'exception. (résumé) | odoo.com forum « odoo 14 purchase order receipt date updated by vendor online issue 191918 » |
| R19-42 | F | E | module Odoo tiers | Fiche de score : date promise contre réception réelle, lignes en retard signalées. Signe que le besoin n'est pas couvert de base (déduction). (résumé) | apps.odoo.com vendor_leadtime_scorecard |
| R19-43 | S | E | module Odoo tiers | Message de rappel posé dans le fil du bon un jour avant la date attendue. (résumé) | apps.odoo.com 19.0 mjb_remind_po_expected |
| R19-44 | B | E | module Odoo tiers | Lignes prévues en retard surlignées en rouge dans la liste. (résumé) | apps.odoo.com 10.0 purchase_date_planned_manual |
| R19-45 | F | E | Odoo | Délai d'achat = jours entre confirmation et réception ; une marge de sécurité s'ajoute contre les retards. (résumé) | odoo.com/documentation/17.0 « Lead times » |
| R19-46 | F | U | Dolibarr (2013) | La liste des commandes signalait « en retard » une commande ancienne dont la date prévue était future : l'alerte ignorait la date prévue. (résumé) | lists.libreplanet.org dolibarr-bugtrack 2013-12 msg00050 |
| R19-47 | F | A | tableur | Les suivis Excel de bons comparent date reçue et date attendue, étiquettent « à l'heure / en retard » et mesurent la ponctualité par fournisseur : c'est le minimum que l'utilisateur sait déjà faire. (résumé) | excelguru.io purchase-order-tracker ; finitefield.org templates |
| R19-48 | S | A | tableur | Colonnes usuelles : numéro, fournisseur, date attendue, état de réception, transporteur, commandé contre reçu, paiement. (résumé) | excelguru.io purchase-order-tracker ; finitefield.org templates |
| R19-49 | F | E | Dynamics 365 | Un assistant repère les bons non confirmés OU en retard et prépare la relance : deux listes distinctes (grande entreprise). (résumé) | learn.microsoft.com « supplier com agent follow up » |
| R19-50 | F | E | Unleashed | La fiche fournisseur porte délai de livraison, conditions de paiement, dépôt par défaut et minimum de commande en valeur. (résumé) | unleashedsoftware.com/product/purchases (dont supplier-management) |
| R19-51 | F | U | grossiste électrique | Des articles en reliquat depuis des mois attendaient au comptoir sans que personne prévienne de leur arrivée. (résumé) | electrical-contractor.net topic 155249 |
| R19-52 | F | U | grossiste électrique | Un disjoncteur courant en reliquat par centaines chez le grossiste : achat en grande surface à la place. (résumé) | electriciantalk.com (fil 290140 « Electric supplies » ou voisins) |
| R19-53 | F | A | France (avocat) | Entre professionnels : mise en demeure, et garder bons de livraison partiels, échanges écrits et preuves du retard. (résumé) | kohenavocats.fr « fournisseur retard livraison pro » (2026) |
| R19-54 | F | A | France (droit conso) | Livraison non faite à la date : suspendre le paiement par écrit et fixer un nouveau délai, en général 8 à 15 jours (règle consommateur, à ne pas transposer telle quelle). (résumé) | economie.gouv.fr « Livraison : quels sont vos droits ? » (droit du consommateur) |

### E. Envoyer la commande : courriel, WhatsApp, preuve de réception

| ID | Axe | Qui | Produit | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|---|
| R19-55 | F | U | QuickBooks | Le fournisseur dit n'avoir jamais reçu les bons, alors que la copie à soi-même arrive. (résumé) | quickbooks.intuit.com/community (fils « purchase order emails 275717 », « bounced emails… », « spam folder ») |
| R19-56 | F | U | QuickBooks | Le bon arrive avec une adresse d'expéditeur erronée : les réponses n'atteignent jamais le service des commandes. (résumé) | quickbooks.intuit.com/community (fils « purchase order emails 275717 », « bounced emails… », « spam folder ») |
| R19-57 | F | U | QuickBooks | Courriels envoyés par le serveur de l'éditeur qui échouent en silence, sans moyen de le savoir. (résumé) | quickbooks.intuit.com/community (fils « purchase order emails 275717 », « bounced emails… », « spam folder ») |
| R19-58 | F | U | QuickBooks | Envoi « au nom de » l'adresse de l'utilisateur, filtré plus souvent comme indésirable ; un autre signale des serveurs de l'éditeur sur liste noire. (résumé) | quickbooks.intuit.com/community (fils « purchase order emails 275717 », « bounced emails… », « spam folder ») |
| R19-59 | S | E | QuickBooks | Parade conseillée : demander au destinataire d'ajouter l'adresse de l'éditeur et de sortir le message des indésirables (charge reportée sur le fournisseur). (résumé) | quickbooks.intuit.com/community (fils « purchase order emails 275717 », « bounced emails… », « spam folder ») |
| R19-60 | F | E | Katana | Le logiciel crée le bon et l'envoie par courriel au fournisseur. (résumé) | katanamrp.com/features/purchasing |
| R19-61 | F | E | Dolibarr | Bouton « envoyer par courriel » sur les documents, avec modèles modifiables depuis la version 9. (résumé) | wiki.dolibarr.org « Customize the email sending message » |
| R19-62 | S | A | Dolibarr (aide tierce) | L'envoi est proposé automatiquement si la fiche fournisseur a une adresse. (résumé) | intercom.help/smart-rx « L'envoi d'une commande par mail » (aide tierce) |
| R19-63 | F | E | WhatsApp (éditeur Supy) | La commande par messagerie est le cas courant et ne laisse pas de piste : un manque ou un écart de prix n'a aucun document derrière. (résumé) | supy.io/blog « sending purchase orders to suppliers » |
| R19-64 | F | A | WhatsApp | Les commandes importantes se noient dans le flot des conversations du jour. (résumé) | medium.com/risor-blog « WhatsApp is not the right commerce platform » |
| R19-65 | F | A | WhatsApp | Impossible de retrouver l'historique des commandes passées ou en cours. (résumé) | medium.com/risor-blog « WhatsApp is not the right commerce platform » |
| R19-66 | S | A | Kenya (côté fournisseur) | Des distributeurs reçoivent des commandes en photo WhatsApp, PDF et note manuscrite et passent des heures à les retaper : envoyer un bon propre aide aussi le fournisseur. (résumé) | standardmedia.co.ke « Why Kenyan procurement teams spend hours retyping orders » |
| R19-67 | F | A | WhatsApp | Aucun lien natif avec le stock ni la comptabilité : rapprochement à la main. (résumé) | techeconomy.ng |
| R19-68 | F | E | Inde (étude de cas éditeur) | Fournisseurs qui ne lisaient pas leurs courriels : accusés et mises à jour manqués ; passage à WhatsApp depuis l'ERP (résultats auto-déclarés). (résumé) | aisensy.com/case-studies/blackcat |

### F. Prix d'achat qui changent

| ID | Axe | Qui | Produit | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|---|
| R19-69 | F | U | Odoo | Un prix plus bas saisi sur un nouveau bon ne remplace pas l'ancien prix fournisseur : une ligne de plus s'ajoute. (résumé) | odoo.com/forum « price not updated when new value is written from purchase order 147636 » |
| R19-70 | F | U | Odoo | D'autres s'attendent à ce que le tarif fournisseur suive le bon (de 100 à 120 après une hausse). (résumé) | odoo.com/forum « price not updated when new value is written from purchase order 147636 » |
| R19-71 | F | U | Odoo | Position opposée : ne pas écraser garde la trace des prix payés. (résumé) | odoo.com/forum « price not updated when new value is written from purchase order 147636 » |
| R19-72 | F | E | module Odoo tiers | Mise à jour du prix fournisseur réglable : hausses seules, baisses seules ou tout, avec fenêtre de confirmation facultative. (résumé) | apps.odoo.com ms_purchase_update_vendor_price / pt_update_vendor_pricelist |
| R19-73 | F | E | module Odoo tiers | Autre choix de moment : mettre le tarif à jour à la VALIDATION DE LA RÉCEPTION, pas à la confirmation du bon. (résumé) | apps.odoo.com ms_purchase_update_vendor_price / pt_update_vendor_pricelist |
| R19-74 | S | U | Order Time | Seul reproche d'un utilisateur sur l'historique des bons : il pourrait être plus net. (résumé) | capterra.com/p/189224/Order-Time/reviews |
| R19-75 | F | U | Order Time | Un autre veut que la mise à jour des prix descende jusqu'à son site et à QuickBooks. (résumé) | capterra.com/p/189224/Order-Time/reviews |

### G. Rapprocher commande, livraison, facture

| ID | Axe | Qui | Produit | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|---|
| R19-76 | F | A | général | Le rapprochement à trois devient nécessaire dès qu'une livraison peut être incomplète. (résumé) | lucasbossard.com « rapprochement facture, bon de commande et bon de livraison » |
| R19-77 | F | A | général | En cas d'écart : prévenir avec le bon de livraison, payer le reçu et demander un avoir, ou bloquer la facture jusqu'au reste. (résumé) | lucasbossard.com « rapprochement facture, bon de commande et bon de livraison » |
| R19-78 | F | A | général | Ne pas corriger soi-même la facture du fournisseur : demander une facture rectifiée. (résumé) | lucasbossard.com « rapprochement facture, bon de commande et bon de livraison » |
| R19-79 | F | A | général | Ne pas modifier le bon pour faire passer la facture : garder l'accord d'origine et noter à part le changement autorisé. (résumé) | bill.com, ramp.com, beancount.io, tipalti « 3-way matching » |
| R19-80 | F | A | général | Comparer ligne par ligne : un total juste peut cacher un article surfacturé compensé par un autre. (résumé) | bill.com, ramp.com, beancount.io, tipalti « 3-way matching » |
| R19-81 | S | A | général | Fixer une tolérance d'avance : un écart de quelques centimes ne doit pas bloquer. (résumé) | bill.com, ramp.com, beancount.io, tipalti « 3-way matching » |
| R19-82 | F | A | petite structure | Sans séparation des tâches possible : le gérant revoit le lot de paiements, seuil d'approbation, revue mensuelle des changements chez les fournisseurs. (résumé) | bill.com, ramp.com, beancount.io, tipalti « 3-way matching » |
| R19-83 | F | E | ServiceTitan | Un écran dédié montre les écarts entre facture fournisseur, bon et réception. (résumé) | help.servicetitan.com « Find vendor bill discrepancies with 3-Way Matching » |
| R19-84 | S | E | Field Materials | Le technicien photographie le bon de livraison, l'IA retrouve la commande et extrait les quantités ; fonctionne hors ligne (tout vient du vendeur). (résumé) | fieldmaterials.com (delivery slips) ; smacna.org (contenu du même éditeur) |
| R19-85 | F | E | Field Materials | Écarts commandé / reçu détectés automatiquement ; l'économie annoncée de 5 à 10 % est un chiffre de vendeur, non mesuré. (résumé) | fieldmaterials.com (delivery slips) ; smacna.org (contenu du même éditeur) |

### H. Proposition de commande : quantités minimales et confiance

| ID | Axe | Qui | Produit | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|---|
| R19-86 | F | A | général | Arrondir au carton ou au minimum APRÈS le calcul gonfle la proposition ; décrit par un commerce de papeterie comme la première cause de surstock dans sa catégorie. (résumé) | xorosoft.com/moq-case-pack-rules ; getinventoryx.com stationery |
| R19-87 | F | A | général | Cas chiffré : besoin 252, carton de 144 : 288 (trop) ou 144 (rupture avant la livraison suivante). (résumé) | xorosoft.com/moq-case-pack-rules ; getinventoryx.com stationery |
| R19-88 | S | A | général | Parade : raisonner en cartons et reconvertir en jours de couverture pour voir l'excès. (résumé) | dev.to « Reorder points… case-pack rounding » |
| R19-89 | S | E | applis de réassort | Conseil d'éditeur : proposer vite, puis laisser un humain valider, modifier ou retirer chaque ligne. (résumé) | docs.logistified.app reorder-suggestions ; appmaster.io min/max |
| R19-90 | F | E | Odoo | Un maximum réglé peut être dépassé : multiple de 200 pour un max de 100 = bon de 200. (résumé) | odoo.com/documentation 16-18 « Reordering rules » |
| R19-91 | F | E | Odoo | Déclencheur « automatique » par défaut ; « manuel » ne fait que lister l'article sur l'écran de réassort sans créer de bon. (résumé) | odoo.com/documentation 16-18 « Reordering rules » |
| R19-92 | F | U | Odoo | Règle min 0 / max 0 : on supprime la demande de prix, la tâche planifiée la recrée (pas de réponse visible). (résumé) | odoo.com/forum « reorder rules creating rfq… demand already satisfied 258630 » |
| R19-93 | F | E | Odoo | La demande de prix va au fournisseur placé en tête de liste sur l'article ; un mauvais ordre envoie au mauvais fournisseur. (résumé) | odoo.com/documentation 16-18 « Reordering rules » |
| R19-94 | S | U | Odoo | Demande de prix « absente » parce qu'il serait trop tôt selon la date : l'utilisateur croit à une panne. (résumé) | odoo.com/forum « reordering rules does not trigger PO/RFQ 176559 » |
| R19-95 | F | E | Unleashed | Seuils mini-maxi calculés d'après ses propres délais et sa consommation ; commande automatique possible depuis le rapport de réassort. (résumé) | unleashedsoftware.com/product/purchases (dont supplier-management) |

### I. Impressions générales sur les modules d'achat des produits visés

| ID | Axe | Qui | Produit | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|---|
| R19-96 | F | U | Cin7 Core | Il manque des fonctions jugées importantes dans les transferts et les bons de commande ; prix des intégrations élevé. (résumé) | capterra.com/p/133038/Cin7-Core/reviews |
| R19-97 | S | U | Cin7 Core | Passage imposé à Cin7 depuis un autre outil vécu comme difficile. (résumé) | apps.shopify.com/reviews/1681078 |
| R19-98 | F | U | Katana | Demande d'expédition partielle côté VENTES (ancienne) : ne pas la prendre pour un défaut des achats. (résumé) | softwareadvice.com/scm/katana-mrp-profile/reviews ; g2.com/products/katana-mrp/reviews |
| R19-99 | F | U | Katana | Forte hausse de prix après la première année. (résumé) | softwareadvice.com/scm/katana-mrp-profile/reviews ; g2.com/products/katana-mrp/reviews |
| R19-100 | S | U | Unleashed | Plus grosse déception citée : le support, une à deux semaines de délai. (résumé) | capterra.com/p/126644/Unleashed/reviews |
| R19-101 | S | U | Unleashed | Pas de tri alphabétique des lignes à la saisie d'une commande ; réordonner à la main prend du temps. (résumé) | capterra.com/p/126644/Unleashed/reviews |
| R19-102 | F | U | Fishbowl | Reproche le plus fréquent : rapports limités, les indispensables demandent un développement payant (pas propre aux achats). (résumé) | g2.com/products/fishbowl-inventory/reviews ; capterra.com/p/123794 |
| R19-103 | S | U | inFlow | Côté achats : impossible d'imprimer plusieurs bons de commande d'un coup. (résumé) | capterra.com/p/78431/inFlow-Inventory |
| R19-104 | F | U | Megaventory | Contrôle d'approbation des achats jugé limité. (résumé) | capterra.com/p/129530/Megaventory |
| R19-105 | S | U | Bellwether | Premières saisies de suivi budgétaire difficiles, puis plus simples. (résumé) | capterra.com/p/134316 Bellwether reviews |

Total : 105 points — U 43, E 40, A 22 ; axe F 79, S 24, B 2.

## Ce qui ressort
1. La réception partielle « existe » partout sur le papier ; la douleur est autour : solder le reste, lien cassé avec la commande, mode à choisir d'avance (R19-01, 10, 11, 12, 16). Un reliquat doit se garder ou se solder d'un geste, sans toucher à la facture.
2. Trop recevoir passe en silence dans Dolibarr (R19-08) : avertir et demander confirmation.
3. L'arrivée du matériel solaire est le moment qui compte : réserve écrite et photo AVANT signature, délai court (24 h chez Solis) (R19-20 à 26). Un écran de réception sur téléphone avec photo par article a ici une valeur directe.
4. Le retour fournisseur est le parcours le plus mal servi : pas de chemin trouvé par l'utilisateur, avoir à part, pas de RMA (R19-31 à 37). Partir du bon d'origine et suivre l'issue (échange, avoir, remboursement, réparation).
5. Retards : les utilisateurs en sont au tableur « à l'heure / en retard » ; chez Odoo le score fournisseur vient d'un module tiers (R19-42, 47). Comparer date promise et date reçue, et distinguer « non confirmé » de « en retard » (R19-49). Une alerte qui ignore la date prévue ment (R19-46).
6. Courriel : le danger est le bon qu'on croit parti (R19-55 à 58). Garder « envoyé / confirmé par le fournisseur » comme deux états.
7. WhatsApp : usage courant mais sans trace (R19-63 à 65). Envoyer DEPUIS le bon et noter l'envoi et la réponse sur le bon.
8. Prix : les attentes divergent (mettre à jour ou garder l'historique, R19-69 à 73). Les deux se concilient : proposer la mise à jour à la réception, avec confirmation, et conserver l'historique.
9. Facture : ligne par ligne, tolérance, jamais retoucher le bon pour faire coller (R19-79 à 81).
10. Proposition de commande : la méfiance vient des arrondis aux cartons et minimums, des bons créés seuls et de ceux qui reviennent après suppression (R19-86 à 92). Montrer le calcul et l'arrondi ; ne créer aucun bon sans un geste ; respecter un « non ».

Ces dix points sont des propositions tirées des résumés ; le code de notre module n'a pas été lu.

## Ce qui se contredit
- Prix fournisseur : certains veulent qu'il suive le dernier bon (R19-70), d'autres que les anciens soient gardés (R19-71).
- Partiel : les éditeurs le présentent comme réglé (R19-02, 05) ; des utilisateurs perdent le solde ou le lien (R19-10 à 12) ; en chantier, un partiel est refusé en soi (R19-30).
- Abîmé : refuser la livraison (R19-26) ou accepter avec réserve écrite (R19-20, 21).
- Facture différente : payer le reçu et demander un avoir, ou bloquer la facture entière (R19-77).
- WhatsApp : remède chez un vendeur (R19-68), source de désordre chez d'autres (R19-63 à 67).

## Ce que je n'ai pas trouvé
- Aucun fil Reddit : les recherches visant Reddit n'en ont remonté aucun.
- Presque rien en propre d'utilisateurs sur les achats chez Cin7, Katana, Unleashed, Fishbowl, Zoho (surtout de la documentation) ; rien de neuf sur inFlow au-delà d'un reproche.
- Aucune plainte d'utilisateur sur les quantités minimales elles-mêmes (seulement des articles de vendeurs ou de blogs).
- Aucun chiffre de fréquence (retards, erreurs, taux de propositions suivies).
- Rien d'utile pour le Maroc sur les délais fournisseurs, les ruptures ou les prix d'achat solaires.
- Aucun avis d'utilisateur sur la réception par photo du bon de livraison (seulement le vendeur).
- Beauté : deux points seulement (R19-06, 44), tous deux des faits de conception et non des avis. Rien à conclure sur cet axe.
