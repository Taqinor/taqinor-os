# Portail client, tour 4, lane C-fonctions (01/01/2027)

Points de donnée : 38. Marqués NEUF : 9 points, pour 6 thèmes.
Pages rendues avec un contenu : 35. Recherches WebSearch : 36 sur 40.
Les pages « lues » l'ont été par WebFetch : un petit modèle en rend un extrait.
Les citations viennent de cet extrait. Le recontrôle doit rouvrir la page.

Thèmes neufs :
- N1 : le lien du devis mène à une page de connexion ou d'inscription (fils Odoo).
- N2 : qui paie les frais du paiement en ligne (1 % TTC au payeur pour les factures ONEE via Fatourati).
- N3 : au Maroc, virement par RIB puis capture d'écran envoyée au commerçant (un vendeur, anecdote).
- N4 : peur du commerçant que le client ne clique jamais sur un lien de paiement (même vendeur, anecdote).
- N5 : chez Yousign, signer sans code est devenu le réglage par défaut ; le code SMS est dans les offres payantes.
- N6 : le client ajoute lui-même une option, voit le nouveau total, signe, reçoit la facture d'acompte.

## Écarts à la consigne, à signaler
- medias24.com : déjà noté « refus » aux tours précédents. Je l'ai demandé deux fois (403 les deux fois).
- Cinq adresses de la liste « déjà lues » ont été rouvertes (liste non consultée avant) :
  aide Housecall Pro, portail Odoo 18, SurgePV, application Palmetto, article Dashy.

## Produits étudiés, écran par écran

### A. Odoo (ERP comparable, étude approfondie)
| Écran | Ce que le client voit ou fait | Problème résolu |
|---|---|---|
| Mon compte | devis, commandes, factures, projets, tickets, signatures, abonnements au même endroit | retrouver ses papiers |
| Sécurité du compte | coordonnées, mot de passe, double facteur, moyens de paiement | corriger sans appeler |
| Devis | bouton « Sign & Pay » ou « Accept & Pay » sur le devis | accepter sans rendez-vous |
| Fenêtre de validation | nom prérempli ; signature automatique, dessinée ou chargée ; puis paiement | signer et payer d'un trait |
| Facture | bouton « Pay Now », choix du moyen ; virement seul activé par défaut | payer depuis la facture |
| Virement | coordonnées bancaires avec une référence tirée du numéro de commande ou de facture | rapprocher le virement |
| Après virement | la commande reste « devis envoyé » tant que le bureau n'a pas confirmé | ne pas dire « payé » trop tôt |
| Projet, ticket | le client ne voit que les tâches et tickets qu'il « suit » | cloisonner |

À garder : la référence de virement préremplie ; le statut qui attend la confirmation du bureau ; la signature puis le paiement dans la même fenêtre.
À éviter : un compte en lecture pour tout le reste ; une visibilité liée au « suivi » d'un objet, difficile à comprendre ; un lien de devis qui renvoie à la connexion (N1).
Non vu : refus ou demande de modification sur la version 19 ; écran après paiement ; écran en arabe.

### B. Sunvoy (portail à la marque de l'installateur solaire)
| Écran | Ce que le client voit ou fait | Problème résolu |
|---|---|---|
| Suivi de chantier | avancement en temps réel | « où en est-on ? » |
| Production | production, en argent ou en kWh, alertes | « est-ce que ça marche ? » |
| Documents | documents, garanties, documents signés conservés | retrouver deux ans après |
| Signature | signature dans l'application, sans service tiers | pas de second outil |
| Paiements | historique et financement | savoir ce qui reste |
| Assistance | créer et suivre un ticket | panne |
| Avis et parrainage | demandés aux jalons | (intérêt de l'installateur) |
| Boutique | batterie, borne de recharge | (intérêt de l'installateur) |

À garder : tout à la marque de l'installateur, y compris l'expéditeur des messages ; documents signés au même endroit que le suivi.
À éviter : boutique et parrainage mêlés aux actes du client ; application à installer.
Réserve : pages d'éditeur et de presse seulement ; captures non décrites.

### C. Payaca (logiciel d'installateur, Royaume-Uni et États-Unis)
| Écran | Ce que le client voit ou fait | Problème résolu |
|---|---|---|
| Proposition | signe et paie depuis le portail | un seul endroit |
| Option en plus | ajoute un extra, voit le total, signe, reçoit la facture d'acompte | changer sans devis refait (N6) |
| Avancement, factures | à toute heure | éviter l'appel |
| Paiement | carte ou virement, portail ou lien direct ; reçu automatique | payer |
| Côté bureau | « Preview as Customer » sans compter comme une ouverture | vérifier ce que voit le client |

À garder : l'aperçu « voir comme le client » ; le reçu automatique.
À éviter : la vente d'extras en libre-service sans visite (un extra solaire change le dimensionnement ; mon avis).
Non vu : la porte d'entrée du client (la page ne la dit pas).

### D. Survol
| Produit | À garder | À éviter | Problème |
|---|---|---|---|
| Housecall Pro | lien magique de 7 jours renvoyé seul ; « View & Pay » sur la facture | menu repliable pour la plupart des sections | entrer sans mot de passe |
| Buildertrend | journal de chantier avec photos ; total = contrat + avenants + choix | carte à vérifier (3D Secure) avant de payer ; trop d'outils | suivre le coût et l'avancement |
| Sunrun | prise de rendez-vous, dossiers suivis, bande verte de production attendue | écrans différents selon le matériel | « est-ce normal ? » |
| ServiceM8 | « Accept Quote », « Email », « Save » : trois gestes clairs | frais carte élevés | approuver sur téléphone |
| Enerflo | contacts du projet et discussion ; le vendeur envoie le portail par un bouton | envoi à la main, oubliable | savoir qui joindre |
| HubSpot | factures en retard en tête | compte et réglages de contenu privé | payer le plus urgent |

## Sources ouvertes
| n° | site | URL | type | langue | date |
|---|---|---|---|---|---|
| 1 | Odoo | https://www.odoo.com/documentation/18.0/applications/websites/ecommerce/customer_accounts.html | aide éditeur | en | inconnue |
| 2 | Odoo | https://www.odoo.com/documentation/19.0/applications/sales/sales/sales_quotations/get_signature_to_validate.html | aide | en | inconnue |
| 3 | Odoo | https://www.odoo.com/documentation/19.0/applications/sales/sales/sales_quotations/get_paid_to_validate.html | aide | en | inconnue |
| 4 | Odoo | https://www.odoo.com/documentation/19.0/applications/finance/payment_providers.html | aide (tronquée) | en | inconnue |
| 5 | Odoo | https://www.odoo.com/documentation/19.0/applications/finance/payment_providers/bank_payments.html | aide | en | inconnue |
| 6 | Odoo | https://www.odoo.com/documentation/18.0/applications/general/users/portal.html (rouverte) | aide | en | inconnue |
| 7 | Odoo | https://www.odoo.com/documentation/18.0/applications/finance/accounting/payments/online.html | aide | en | inconnue |
| 8 | Odoo | https://www.odoo.com/documentation/19.0/applications/services/project/project_management.html | aide | en | inconnue |
| 9 | Odoo | https://www.odoo.com/documentation/19.0/applications/services/helpdesk.html | aide | en | inconnue |
| 10 | forum Odoo | https://www.odoo.com/forum/help-1/quotes-sent-by-email-now-ask-client-to-login-after-installing-ecommerce-and-should-not-229706 | forum | en | inconnue |
| 11 | forum Odoo | https://www.odoo.com/forum/help-1/portal-users-always-in-signup-mode-57079 | forum | en | inconnue |
| 12 | Sunvoy | https://www.sunvoy.com/ | page produit | en | inconnue |
| 13 | Solar Builder | https://solarbuildermag.com/news/sunvoy-debuts-a-built-in-esignatures-feature/ | presse | en | 03/11/2025 |
| 14 | CleanTechnica | https://cleantechnica.com/2024/04/17/solar-installers-can-get-their-own-app-from-sunvoy/ | presse | en | 17/04/2024 |
| 15 | Payaca | https://payaca.com/features/customer-experience | page produit | en | inconnue |
| 16 | Payaca | https://payaca.com/us/features/customer-experience | page produit | en | inconnue |
| 17 | Housecall Pro | https://help.housecallpro.com/en/articles/8474580-customer-guide-to-the-portal (rouverte) | aide | en | 16/07/2026 |
| 18 | Buildertrend | https://buildertrend.com/help-article/client-portal-faqs/ | aide | en | inconnue |
| 19 | Buildertrend | https://buildertrend.com/help-article/buildertrend-glossary-for-clients/ | aide | en | inconnue |
| 20 | Sunrun | https://www.sunrun.com/sunrun-app | page produit | en | inconnue |
| 21 | ServiceM8 | https://support.servicem8.com/help-center/desktop/invoicing/how-to-use-a-quote-acceptance.md | aide | en | inconnue |
| 22 | ServiceM8 | https://servicem8.com/us/servicem8-pay | tarif | en | inconnue |
| 23 | Enerflo | https://intercom.help/enerflo/en/articles/12714457-install-tracker-page | aide | en | 16/11/2026 |
| 24 | Enerflo | https://help.enerflo.io/en/articles/12754204-what-is-the-customer-portal-and-how-do-i-view-it | aide | en | 16/11/2026 |
| 25 | SurgePV | https://www.surgepv.com/blog/solar-customer-portal (rouverte) | éditeur | en | 01/07/2026 |
| 26 | Palmetto | https://palmetto.com/products/palmetto-app (rouverte, rien d'utile) | page produit | en | inconnue |
| 27 | Youtrust (Yousign) | https://help.youtrust.com/en/articles/72621-understand-different-authentication-methods | aide | en | 04/11/2026 |
| 28 | HubSpot | https://knowledge.hubspot.com/inbox/manage-support-portal-settings | aide | en | 07/12/2026 |
| 29 | HubSpot | https://knowledge.hubspot.com/payment-processing/set-up-a-billing-portal | aide | en | 24/11/2026 |
| 30 | Finances News | https://fnh.ma/articles/fatourati-plateforme-maroc-factures | entretien (CMI) | fr | 26/07/2025 |
| 31 | Finances News | https://fnh.ma/article/alaune/dashy (rouverte) | entretien (vendeur) | fr | 02/10/2026 |
| 32 | Fatourati | https://www.fatourati.ma/FatLite/cgu_1039.htm | conditions (factures ONEE) | fr | inconnue |
| 33 | Le Matin | https://lematin.ma/economie/cash-plus-lance-le-paiement-par-qr-code/334262/amp | presse | fr | 11/03/2026 |
| 34 | La Vie éco | https://www.lavieeco.com/argent/banques/le-virement-instantane-plafonne-a-20-000-dirhams/ | presse | fr | 31/05/2023 |
| 35 | Le Matin | https://lematin.ma/regions/la-srm-casablanca-settat-simplifie-le-paiement-des-factures/341066 | presse | fr | 18/04/2026 |

Pages vides ou sans contenu (non comptées) : Odoo 19 « portal » et « online payments » ; my.sunrun.com/customer-app.
404 : intercom.help/freedomforever (article frise) ; intercom.help/lightreachsolar (guides).

## Sources refusées
- powerhrg.com : 403 (Project Pulse).
- support.opensolar.com : 403.
- simprogroup.com : 403.
- medias24.com : 403 (voir « Écarts »).
- dewa.gov.ae : 403.
Aucune autre page de ces sites n'a été ouverte après le refus, sauf medias24.com.
- cihbank.ma : erreur 503, pas un refus net ; non redemandée.

## Points de donnée
Rôle : éd. = éditeur ; cli. = client ; vend. = vendeur de paiement.

| n° | axe | produit | ce qui est dit | rôle | URL | date | lecture | NEUF |
|---|---|---|---|---|---|---|---|---|
| 1 | F | Odoo | « view all their documents in one place, such as quotations, orders, invoices, and more. » | éd. | src 1 | inconnue | page lue | DÉJÀ VU |
| 2 | F | Odoo | « there's a Sign & Pay button directly on the quotation. » | éd. | src 2 | inconnue | page lue | DÉJÀ VU |
| 3 | F | Odoo | signature « Auto, Draw, or Load » ; le paiement suit | éd. | src 2 | inconnue | page lue | DÉJÀ VU |
| 4 | F | Odoo | « Portal users only have read/view access, and will not be able to edit any documents » | éd. | src 6 | inconnue | page lue | DÉJÀ VU |
| 5 | F | Odoo | « Based on Document Reference: the sales order or invoice number » | éd. | src 5 | inconnue | page lue | DÉJÀ VU |
| 6 | F | Odoo | « Online orders remain in the Quotation sent (i.e., unpaid order) stage until you receive the payment » | éd. | src 5 | inconnue | page lue | DÉJÀ VU |
| 7 | F | Odoo | « They can choose which Payment Provider to use by clicking on Pay Now. » | éd. | src 7 | inconnue | page lue | DÉJÀ VU |
| 8 | F | Odoo | « portal users only have access to the specific tasks they are following. » | éd. | src 8 | inconnue | page lue | DÉJÀ VU |
| 9 | F | Odoo | « Portal users can only access the tickets they are following. » | éd. | src 9 | inconnue | page lue | DÉJÀ VU |
| 10 | F | Odoo | le client arrive sur une connexion au lieu du devis : « they go thru a redirect link » ; 6 auteurs, aucun correctif confirmé | intégrateurs | src 10 | inconnue | page lue | NEUF N1 |
| 11 | F | Odoo | « they keep receiving a link on the signup page. » ; 2 auteurs | intégrateurs | src 11 | inconnue | page lue | NEUF N1 (même thème) |
| 12 | F | Sunvoy | suivi en direct : « Realtime construction process tracking. » | éd. | src 12 | inconnue | page lue | DÉJÀ VU |
| 13 | F | Sunvoy | documents, garanties, tickets, historique des paiements, notifications, boutique | éd. | src 12 | inconnue | page lue | DÉJÀ VU |
| 14 | F | Sunvoy | « No more off-brand PDFs or DocuSign logins. » | éd. | src 13 | 03/11/2025 | page lue | DÉJÀ VU |
| 15 | F | Sunvoy | « submit service tickets » ; « see their project documents and pictures. » | presse | src 14 | 17/04/2024 | page lue | DÉJÀ VU |
| 16 | F | Payaca | « The customer adds an extra, sees the total change, signs and gets the deposit invoice. » | éd. | src 15 | inconnue | page lue | NEUF N6 |
| 17 | F | Payaca | « A portal under your brand where customers sign their proposal, pay, and find their documents. » | éd. | src 16 | inconnue | page lue | DÉJÀ VU |
| 18 | F | Payaca | « Preview as Customer » ; l'aperçu ne compte pas comme une ouverture (deuxième source de cette idée) | éd. | src 15 | inconnue | page lue | DÉJÀ VU |
| 19 | F | Housecall Pro | entrée par lien dans l'e-mail, sans identifiant, valable 7 jours puis renvoyé automatiquement | éd. | src 17 | 16/07/2026 | page lue | DÉJÀ VU |
| 20 | F | Housecall Pro | « View & Pay » ; rendez-vous à venir et passés ; approuver un devis ; message ; réserver | éd. | src 17 | 16/07/2026 | page lue | DÉJÀ VU |
| 21 | F | Buildertrend | « Daily Logs are project updates that may be shared by your builder. » | éd. | src 19 | inconnue | page lue | DÉJÀ VU |
| 22 | F | Buildertrend | total = prix du contrat, avenants et choix (« Project Financials ») | éd. | src 19 | inconnue | page lue | DÉJÀ VU |
| 23 | S | Buildertrend | carte : « you must verify your preferred card before completing a payment. » | éd. | src 18 | inconnue | page lue | DÉJÀ VU |
| 24 | F | Sunrun | « Get an overview of your system's health » ; bande verte de production attendue ; rendez-vous et dossiers suivis | éd. | src 20 | inconnue | page lue | DÉJÀ VU |
| 25 | F | ServiceM8 | « Accept Quote: Approve the quote and confirm. » | éd. | src 21 | inconnue | page lue | DÉJÀ VU |
| 26 | F | ServiceM8 | « Affordable Rates from 3.10% + 30c » ; les frais peuvent être répercutés ou non | éd. | src 22 | inconnue | page lue | NEUF N2 |
| 27 | F | Enerflo | système, lien de la proposition, contacts, discussion ; bouton « Send Portal » | éd. | src 24 | 16/11/2026 | page lue | DÉJÀ VU |
| 28 | S | Youtrust | « No security code (default) » : relire puis cliquer « Sign » | éd. | src 27 | 04/11/2026 | page lue | NEUF N5 |
| 29 | S | Youtrust | code par SMS ou appel sur fixe : offres Plus, Pro, Scale ; code e-mail pour toutes | éd. | src 27 | 04/11/2026 | page lue | NEUF N5 (même thème) |
| 30 | F | HubSpot | « Overdue invoices will display at the top of the invoices section. » | éd. | src 29 | 24/11/2026 | page lue | DÉJÀ VU |
| 31 | F | HubSpot | le client voit ses tickets, répond, exporte ; vue « moi » ou « mon entreprise » ; connexion sans mot de passe possible | éd. | src 28 | 07/12/2026 | page lue | DÉJÀ VU |
| 32 | F | Fatourati | « 1%TTC appliqué au montant total des factures à payer. » Conditions du service factures ONEE seulement | opérateur | src 32 | inconnue | page lue | NEUF N2 |
| 33 | F | Fatourati | reçu : e-mail de notification après paiement, imprimable ; carte Visa, Mastercard ou CMI et e-mail requis (ONEE) | opérateur | src 32 | inconnue | page lue | DÉJÀ VU |
| 34 | F | Fatourati | entreprise : intégration par API avec son ERP, ou « générer des demandes de paiement sans aucun développement » ; SMS ou e-mail ; aucun tarif donné | CMI | src 30 | 26/07/2025 | page lue | DÉJÀ VU |
| 35 | F | Maroc | le client fait un virement avec le RIB et envoie une capture d'écran au commerçant (reformulation de l'extrait) | vend. | src 31 | 02/10/2026 | page lue | NEUF N3 |
| 36 | F | Maroc | objection rapportée : « ils ne cliqueront jamais sur un lien de paiement » | vend. | src 31 | 02/10/2026 | page lue | NEUF N4 |
| 37 | F | Maroc | virement instantané « plafonné pour une période transitoire à un montant de 20.000 dirhams » (état de 2023) | presse | src 34 | 31/05/2023 | page lue | DÉJÀ VU |
| 38 | F | SRM Casablanca-Settat | paiement en agence (80), 5 500 points partenaires, Fatourati, site, application ; aucun suivi de demande en ligne cité | presse | src 35 | 18/04/2026 | page lue | DÉJÀ VU |

### Vus seulement dans le moteur (résumé), ne fondent rien
- Project Pulse (powerhrg) : frise, photos, rendez-vous, appel en un geste. (résumé)
- OpenSolar : signature puis acompte, consignes de virement à l'écran. (résumé)
- Simpro : devis, travaux, factures, équipements par site. (résumé)
- DEWA (Dubaï) : suivi de la demande solaire par référence, étapes NOC puis inspection. (résumé)
- DocuSign : signer sans compte, envoi possible par WhatsApp ou SMS. (résumé)
- CMI : interdiction de répercuter la commission carte sur le client. (résumé, à vérifier avant tout frais)
- Bank Al-Maghrib : plafond d'interchange à 0,50 % au 01/10/2026. (résumé)
- CIH : paiement par référence Fatourati gratuit pour le payeur. (résumé, contredit en partie le point 32)
- NAPS : lien de paiement au tarif négocié, aucun montant publié. (résumé)

## Ce qui revient le plus
Compté sur les pages lues de ce tour seulement. Ce sont surtout des éditeurs, pas des clients.

| thème | sources distinctes | langues |
|---|---|---|
| Signer et payer au même endroit | 4 (Odoo, Payaca, Sunvoy, Housecall) | en |
| Documents rangés et retrouvables | 5 (Odoo, Sunvoy, Payaca, Housecall, Buildertrend) | en |
| Avancement du chantier visible | 4 (Sunvoy, Payaca, Buildertrend, Enerflo) | en |
| Demande après-vente suivie | 4 (Odoo, Sunvoy, Sunrun, HubSpot) | en |
| Entrée sans mot de passe | 2 (Housecall, HubSpot) | en |
| La porte casse (connexion au lieu du devis) | 2 fils, 8 auteurs, tous côté entreprise | en |
| Paiement marocain hors portail (virement, agence, Fatourati) | 3 (Dashy, SRM, Fatourati) | fr |

Aucun avis de client particulier dans ce tour (ce n'était pas la sous-question).

## Contre-argument
- Contre un code à la signature : Yousign met « sans code » par défaut (point 28). Cela ne dit rien du droit marocain.
- Contre le lien de paiement : objection « ils ne cliqueront jamais » (point 36). Le même vendeur la dit levée sur le terrain ; il vend la solution.
- Contre le lien sans compte : les fils Odoo montrent qu'un lien mal réglé renvoie à une inscription (points 10, 11). La porte doit être testée.
- Contre le portail lui-même : aucun témoignage de propriétaire trouvé.
  Requête : « Buildertrend OR JobTread homeowner says client portal "never use" OR "just text me" builder app homeowners forum 2026 ».

## Zones minces
- Aucun installateur marocain ou maghrébin avec espace client. Requêtes en français et en arabe sans résultat.
- STEG et Sonelgaz : rien (la recherche n'a rendu que la France).
- Suivi en ligne d'une demande SRM : rien.
- Reçu de virement envoyé par WhatsApp pour des travaux : seul le point 35, d'un vendeur de commerce.
- Prix d'un lien de paiement CMI ou d'établissement de paiement : aucun montant publié trouvé.
- Prix Fatourati pour une entreprise qui encaisse : non trouvé.
- OpenSolar, Simpro, Project Pulse, DEWA : pages refusées.
- Aucun écran vu en image ; aucun écran en arabe.
- Odoo 19 : refus motivé d'un devis non confirmé dans l'aide actuelle.

## Recherches faites (36, mode standard)
1. Odoo portail, signature et paiement.
2. Sunvoy portail propriétaire.
3. Enerflo ou OpenSolar portail et jalons.
4. Odoo 19 refus ou retour sur devis.
5. Odoo 19 portail projet et assistance.
6. Project Pulse.
7. Housecall Pro portail.
8. ServiceM8 devis en ligne.
9. Buildertrend portail client.
10. OpenSolar proposition, acompte.
11. Sunrun application.
12. Simpro portail.
13. Payaca ou OneCrew.
14. masolaire.ma, espace client au Maroc.
15. En arabe : entreprise solaire, espace client, suivi du dossier.
16. CMI lien de paiement, tarif.
17. Fatourati adhésion créancier.
18. Fatourati, frais (domaines choisis).
19. Lien de paiement WhatsApp au Maroc.
20. Virement instantané, plafond et reçu.
21. En arabe : SRM, suivi du raccordement, paiement.
22. DEWA Shams Dubai, suivi.
23. Yousign ou DocuSign, parcours du signataire.
24. HubSpot portail client.
25. OneCrew, Palmetto, SurgePV.
26. Installateur marocain « espace client ».
27. Installateur à Casablanca « suivi de projet ».
28. SRM « espace client » suivi de branchement.
29. STEG ou Sonelgaz, suivi photovoltaïque.
30. Enerflo aide « Customer Portal ».
31. Odoo facture « Pay Now ».
32. Forum Odoo, clients bloqués au portail.
33. Lien de paiement marocain, tarif par transaction.
34. Propriétaires qui n'utilisent pas le portail.
35. DocuSign, signataire sans compte.
36. En arabe : lien de paiement WhatsApp, virement, reçu, acompte.
