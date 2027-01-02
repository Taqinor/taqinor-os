# R2 — Du devis accepté au dernier paiement (commande, échéancier, encaissement, relevé)

Recherche du 01/01/2027. « PL » = page lue, « extrait » = résumé de recherche seulement (ne fonde rien).
Les citations viennent de l'outil de lecture (WebFetch, qui résume) : à revérifier à l'œil avant tout usage externe.

## 1. Ce qui a été cherché

- 22 recherches web (FR, EN, AR) sur 25, puis lecture directe des pages.
- Étudiés sur documentation officielle : **Odoo 18, Zoho Books, Jobber, Sellsy** ; Dolibarr par wiki et forum ; Xero par son forum d'idées.
- Sources refusées ou illisibles (aucun autre essai) : apps.odoo.com/apps/modules/18.0/oe_pdc (403) ; medias24.com, article chèque (403) ;
  www.qoyod.com, help.servicetitan.com, community.servicetitan.com (nom non résolu).
- Pages introuvables (404) : un fil Dolibarr « Le Bon de Commande est il obligatoire » (n° 24608), zoho.com/us/books/help/contacts/statements.html,
  une page Jobber « Payment-Schedules », plus un fil Zoho PDC lu mais sans réponse.
- Non trouvé : fil de forum arabe d'utilisateurs sur cette chaîne ; fil Odoo sur « date de paiement promise ».

Abréviations : OD = https://www.odoo.com/documentation/18.0/applications/ · DF = https://www.dolibarr.fr/forum/

## 2. Constats

### Bon de commande

1. Chez Zoho Books le bon de commande est un module facultatif, à cocher ; un devis accepté se convertit en commande prérempie. · https://www.zoho.com/us/books/help/sales-order/ (non datée, PL) « Convert to Sales Order » · Ne pas imposer une étape à qui n'en a pas besoin · **À garder** : l'étape ne doit jamais être obligatoire à l'écran.
2. Dolibarr : module Commandes à activer par l'administrateur ; si le lien automatique est actif, une commande brouillon naît du devis signé. · https://wiki.dolibarr.org/index.php/Module_Commandes_Clients (03/12/2024, PL) « créer une commande brouillon automatiquement » · Pas de ressaisie · **À garder** : créer la commande seule à l'acceptation, sans écran de plus.
3. Les statuts Dolibarr de commande suivent la livraison (brouillon, validée, expédition en cours, livrée, traitée), pas l'argent. · même page (PL) « Delivered / Processed » · La commande sert à savoir « posé ou pas », la facture « payé ou pas » · **À garder** : deux informations séparées, jamais un seul statut mélangé.
4. Un lien d'état rompu entre les documents est vécu comme un bug : le devis ne passe pas « facturé » tant qu'un réglage caché n'est pas activé. · DF t/devis-commande-facture/48770 (10/03/2025, PL) « ne passe pas automatiquement » · **À éviter** : tout état à cocher à la main le long de la chaîne (1 auteur, anecdote).
5. QuickBooks Online ne convertit pas devis → commande → facture ; un utilisateur en avait besoin pour des articles en rupture. · https://quickbooks.intuit.com/community/sales-customers-70/can-we-go-from-estimate-to-sales-order-to-invoice-within-qbo-153413 (15/04/2025, PL) « is unavailable » · La commande sert surtout au matériel en attente · **À garder** : signaler sur la commande le matériel manquant (anecdote).

Les petites entreprises la sautent-elles ? **Non établi.** Aucune enquête ni fil à 3 auteurs lu. Les éditeurs la rendent facultative (constats 1, 2) ; des guides FR (extrait seulement) disent le devis signé suffisant.

### Échéancier et jalons

6. Jobber : un échéancier (pourcentages ou montants) posé sur le devis suit devis → chantier → facture ; le total des tranches doit égaler le devis pour enregistrer. · https://help.getjobber.com/en/articles/progress-invoicing/ (02/12/2026, PL) « It won’t list future scheduled payments. » (sur la facture) · Saisir le calendrier une seule fois · **À garder** : contrôle « total = 100 % » ; **à éviter** : une facture qui tait les tranches à venir.
7. Jobber : une facture déjà émise est verrouillée ; après changement de périmètre on ajuste les tranches restantes. · même page (PL) « already been issued will be locked » · Avenant sans casser l'historique · **À garder.**
8. Jobber : si les tranches d'un chantier sont à 0 %, la facture générée vaut 0. · même page (PL) · **À éviter** : jamais de facture à 0 proposée.
9. Jobber : acompte encaissé hors ligne (espèces, chèque, virement) par un bouton « Record Deposit » distinct du débit carte ; appliqué automatiquement à la facture issue du devis ; rendu au solde client si la facture est annulée. · https://help.getjobber.com/en/articles/deposits-on-quotes/ (non datée, PL) « Record Deposit » · Reçu en main avant toute facture · **À garder** : acompte enregistrable sur le devis/commande, déduit tout seul.
10. Odoo sépare trois choses : conditions de paiement (plusieurs échéances d'une facture), facture d'acompte, facturation par jalons (chaque jalon est un produit lié à des tâches, case « Reached » à cocher). · OD finance/accounting/customer_invoices/payment_terms.html et OD sales/sales/invoicing/milestone.html (non datées, PL) « Create Draft Invoice » · **À éviter** pour une petite équipe : jalons montés via produits-services et projet. **À garder** : le jalon atteint prépare une facture brouillon.

### Enregistrer l'argent, plusieurs factures, trop-perçu

11. Zoho : un même encaissement se répartit sur plusieurs factures ouvertes, totalement ou partiellement ; le reste est conservé en trop-perçu remboursable ; case « Pay full amount ». · https://www.zoho.com/us/books/help/payments-received/basic-functions.html (non datée, PL) « Amount in excess » · Un seul virement pour deux factures · **À garder** : saisie au niveau du client, montant réparti du plus ancien au plus récent, modifiable.
12. Odoo : paiement partiel = bandeau « Partial », l'écart peut être passé en compte (« Mark as fully paid ») ; paiements groupés par client ; crédit non affecté proposé sur la facture suivante ; statut « In payment » avant « Paid » (rapprochement bancaire). · OD finance/accounting/payments.html (PL, 100 000 premiers caractères) « combine all payments from the same contact » · Ne pas confondre « reçu » et « encaissé » · **À garder** : deux états « reçu » puis « encaissé » pour les chèques ; **à éviter** : exiger un rapprochement bancaire pour dire « payé ».
13. Dolibarr : un chèque pour deux factures se saisit avec un montant par facture, à répartir à la main ; le bouton depuis une facture propose les autres, et un utilisateur demande qu'il soit au niveau du client. · DF t/resolu-un-cheque-pour-deux-factures/21066 (07/2015, PL) ; DF t/reglement-de-plusieurs-factures-et-rapprochement/22117 (vec, 02/06/2016, PL) « au niveau du dessus » · **À garder** : « Encaisser » sur la fiche client, pas seulement sur la facture.
14. Saisi en deux fois, un chèque unique donne deux lignes de banque. · DF 12-howto--aide/33216-1-cheque-paie-2-ou-plusieurs-factures (23 et 28/05/2012, PL) « ça ne doit pas faire 2 écritures » · Double saisie · **À éviter** : l'objet « encaissement » est un (montant, mode, n°), les affectations en dessous.

### Chèques, effets, remise en banque

15. Odoo : lot d'encaissements (chèques / espèces) imprimable en bordereau pour coller au montant global du relevé ; un seul mode de paiement par lot ; lot validé figé. · OD finance/accounting/payments/batch.html (non datée, PL) « print bank deposit slips » · La banque ne montre qu'un total · **À garder** (cocher des chèques → bordereau).
16. Sellsy : même geste (cocher les règlements → « Remise », banque et date) ; une remise enregistrée ne se modifie pas, on la supprime et on la refait. · https://help.sellsy.com/fr/articles/5875003-enregistrer-une-remise-en-banque-de-plusieurs-reglements (date non relevée, PL) « Liste des remises en banque » · **À garder** le geste ; **à éviter** l'absence de correction d'une ligne.
17. Le bordereau sans lien vers les factures bloque la comptable, qui ne voit qu'une somme ; le numéro de remise de la banque doit pouvoir être noté. · DF t/exporter-la-liste-des-remises-de-cheque/17649 (07/2013, akene, defrance, PL) · **À garder** : bordereau avec n° de chèque, client, factures réglées, référence banque.
18. Défaut connu : tout chèque saisi tombe dans la prochaine remise, même s'il doit être déposé plus tard ; demandes : cases à cocher ou date d'encaissement prévue avec tri. · DF 11-suggestionsnouvelles-fonctionnalites/15219-selection-pour-la-remise-de-cheques (07/2009, gnondpom, PL) « la prochaine remise de chèque » ; DF t/date-decheance-dun-cheque-ou-traite/40838 (08/2022, walid_br, PL) « par date d’échéance » · **À garder** : champ « à déposer le », liste triée « chèques et effets à déposer cette semaine », remise par sélection.
19. Chèques postdatés : pas de fonction native trouvée chez Odoo ni Zoho ; contournements et modules tiers (Odoo App Store, extrait seulement ; fil Zoho sans réponse lu). · https://help.zoho.com/portal/en/community/topic/how-to-handle-pdc-cheque-in-zoho-books (non datée, PL) « how you manage » · Lacune réelle des grands produits · possibilité de différenciation, sous la réserve du constat 20.
20. **Maroc, à traiter avec prudence.** Un chèque postdaté reste payable le jour où il est présenté, et accepter un chèque « de garantie » est puni d'une amende de 2 % (loi 71-24). · https://www.captain.legal/ma/blog/cheque-garantie-maroc-alternatives/ (12/10/2026, maj 28/12/2026, PL) « payable le jour de sa présentation » ; https://fr.hespress.com/461019-infractions-sur-les-cheques-entree-en-vigueur-du-pl-71-24.html (04/02/2026, PL) « 2 % de la valeur du chèque » · Source juridique commerciale + presse, **pas le Bulletin officiel** : à confirmer par le comptable ou un juriste · **À éviter** : toute fonction qui nomme ou encourage le « chèque de garantie » ; ne pas présenter « à déposer le » comme un droit d'attendre. L'effet (lettre de change / billet à ordre) avec échéance est le support daté normal.

### « Reste à payer », relevé, balance âgée, promesses

21. Après un acompte, la facture finale Dolibarr affichait une ligne négative sans « déjà payé / reste » ; obtenu seulement par une option cachée. · DF t/reste-a-payer-n-apparait-pas-sur-facture/30854 (11/2019 à 01/2022, LO1, ST_ELECTRICITE, PL) · **À garder** : partout, trois chiffres « total affaire / encaissé / reste », sur écran et sur PDF.
22. Xero : des utilisateurs demandent des tranches d'ancienneté sur le relevé envoyé au client ; statut « Not in pipeline ». · https://productideas.xero.com/forums/967115-invoices-quotes/suggestions/45186310-customer-statements-ageing-30-60-90days (18/05/2022 à 29/10/2026, 493 votes affichés, page 1/9, PL) · Le client voit d'un coup ce qui est en retard · **À garder** : relevé avec « pas échu / en retard ».
23. Xero : la balance âgée de synthèse omet les acomptes reçus, donc les soldes créditeurs. · https://productideas.xero.com/forums/939198-for-small-businesses/suggestions/49013516-aged-receivable-summary-include-prepayments-depo (26/10/2024 à 25/05/2026, 8 votes, PL) « balances that are on account » · **À garder** : acomptes non affectés visibles dans la même vue.
24. Zoho, balance âgée : tranches par défaut courtes (à jour, 1-15, 16-30, 31-45, > 45 j), base échéance ou date de facture, intervalles réglables, regroupement par vendeur, envoi programmé. · https://www.zoho.com/in/books/help/reports/receivables.html (non datée, PL) « Invoice Due Date or the Invoice Date » · **À garder** : base échéance, clic sur le client pour le détail ; **à éviter** : les réglages nombreux.
25. Sellsy : balance âgée dans Rapports, avec aussi les créances à venir, pour décider qui relancer et prévoir les entrées. · https://help.sellsy.com/fr/articles/5875033-la-balance-agee (14/09/2026, PL) « en les classant par ancienneté » · **À garder** ; une petite équipe la veut dans la liste des factures, pas cachée dans un menu de rapports (avis de lane, non sourcé).
26. Relevé : Jobber propose « depuis le dernier solde à zéro » ou toute la vie du client, et précise que le relevé est indicatif ; Zoho : période réglable, envoi ou PDF depuis la fiche client. · https://help.getjobber.com/en/articles/client-billing-history/ (non datée, PL) « statements are for reference only » ; https://www.zoho.com/us/books/kb/reports/customer-statement-report.html (non datée, PL) · **À garder** : défaut « depuis le dernier solde à zéro », un bouton, PDF partageable par WhatsApp (WhatsApp : suggestion, non sourcée).
27. Date promise : Zoho la propose (F3 du round 1, constat 31) ; Odoo a une « date de prochaine relance » fixée automatiquement et modifiable, mais la page ne parle pas de promesse de paiement. · OD finance/accounting/payments/follow_up.html (non datée, PL) « next follow-up actions should be taken » · **À garder** : « promis le … » qui suspend la relance et remonte ce jour-là.
28. Arabe : un éditeur décrit le problème de la facture modifiée à la main pour noter un paiement et des créances non suivies. · https://www.daftra.com/templates/%D8%A8%D8%B1%D9%86%D8%A7%D9%85%D8%AC-%D8%AD%D8%B3%D8%A7%D8%A8%D8%A7%D8%AA-%D8%A7%D9%84%D8%B9%D9%85%D9%84%D8%A7%D8%A1-excel (30/09/2026, PL, page commerciale, pas une voix d'utilisateur) « متابعة الديون » · **À garder** : le paiement est un enregistrement, jamais une retouche de facture.

## 3. Voix d'utilisateurs (demandes réécrites en problèmes)

| Problème | Auteurs distincts (pages lues) | Langue, source, période | Poids |
|---|---|---|---|
| « Le client ne voit pas sur son relevé ce qui est en retard » | 18 commentateurs sur la seule page 1/9 | EN, forum d'idées Xero, 2022-2026 | fort |
| « Un chèque pour plusieurs factures : saisie et banque incohérentes » | 4 demandeurs (lapensee11, akene, bagu, ygini) | FR, forum Dolibarr, 2012-2016 | solide mais ancien |
| « Je ne peux pas choisir quels chèques déposer, ni quand » | 2 (gnondpom, walid_br) + 1 question Zoho anonyme | FR/EN, forums éditeurs, 2009-2022 | faible |
| « Après acompte je ne vois pas déjà payé / reste » | 2 (LO1, ST_ELECTRICITE) + 1 au round 1 (Getak, V2) | FR, forum Dolibarr, 2019-2025 | solide, limite |
| « La balance âgée oublie les acomptes » | 3 | EN, forum Xero, 2024-2026 | solide, petit |
| « La chaîne devis-commande-facture ne se met pas à jour seule » | 1 | FR, forum Dolibarr, 2025 | anecdote |

Aucune voix d'utilisateur en arabe ni marocaine obtenue.

## 4. Contre-arguments

- **La commande peut être nécessaire** : suivi du matériel en rupture (constat 5), preuve d'accord. Contrats signés au domicile : des guides français (extrait seulement) la disent obligatoire avec rétractation ; droit français, non transposable, non vérifié pour le Maroc. Donc « facultative à l'écran », pas « supprimée ».
- **Un module chèques différés est peut-être de trop** : le postdaté ne protège pas (constat 20). Une simple date « à déposer le » + liste peut suffire ; pas de machine à états « rejeté / représenté » sans besoin confirmé par le fondateur. En sens inverse, le rejet d'un chèque doit au minimum rouvrir le reste dû (non sourcé ici).
- **Jalons automatiques** : Odoo exige produits + tâches (constat 10) ; un échéancier fixe à 3 tranches est plus simple.
- **Relevé** : Jobber le dit indicatif (constat 26) ; le client paie facture par facture. La priorité reste la file « qui relancer ».
- Contre « trois chiffres partout » (constat 21) : aucun contre-argument trouvé (requête Odoo FR « reste à payer / double saisie » : documentation seulement).

## 5. Zones minces ou contradictoires

- Bon de commande sauté ou non par les petites entreprises : non établi. À demander au fondateur (usage réel chez TAQINOR).
- ServiceTitan : pages illisibles ; le cas « acompte posé sur une facture sans lignes du devis, plus de solde à solder » est en **extrait seulement**.
- Droit marocain : chèque, effet, TVA à l'encaissement, mentions de la facture d'acompte — BO non lu.
- Date promise : un seul produit (Zoho, page du round 1) ; aucune voix d'utilisateur.
- Effets / traites et leur remise à l'encaissement : aucun produit étudié en profondeur.
- Beauté : aucune capture examinée.
- La chaîne BonCommande/Facture de TAQINOR est figée par règle dépôt : ces constats portent sur l'écran et les champs, pas sur les statuts existants (code non lu).
