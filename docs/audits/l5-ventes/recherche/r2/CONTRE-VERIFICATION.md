# Contre-vérification des cinq fichiers R2 (01/01/2027)

## Méthode et limites

- Pages relues avec WebFetch seulement (il résume : une citation « confirmée » l'est par ce résumé, pas à l'œil). 2 recherches web,
  pour retrouver deux pages citées sans adresse (second article le360, note du PLF 2027).
- **Les PDF n'ont pas pu être lus** (CGI 2026, note PLF 2027, fiche CNDP) : WebFetch les enregistre mais ne les décode pas. Un seul
  essai d'ouverture locale du CGI avec Read a échoué (poppler absent). Aucune extraction locale (pypdf) n'a été faite : la consigne
  interdit un autre essai. Les trois PDF sont enregistrés dans
  `C:\Users\kasri\.claude\projects\C--dev-taqinor-os--claude-worktrees-gracious-haibt-b38a4f\a7f0afb7-eaba-4f5d-b0fe-531ad9079955\tool-results\`
  (CGI `webfetch-1798815407109-pgqwy8.pdf`, PLF `webfetch-1798815619088-9hvdy4.pdf`, CNDP `webfetch-1798815459770-icg82t.pdf`).
  Une extraction locale autorisée trancherait presque tous les « ILLISIBLE » juridiques.
- Cinq adresses ont rendu une erreur DNS (probablement passagère, le même hôte répondant parfois) : non retentées.
- Texte adressé à des agents sur les pages docs.stripe.com (« installer la CLI Stripe », « stripe agent setup ») : ignoré, rien fait.

« officiel » = DGI, Bulletin officiel, ministère (le CGI lu est la copie d'un cabinet privé). « secondaire » = cabinet, presse, éditeur.

## R2-maroc

| N° | Verdict | Source | Ce que dit la page | URL |
|---|---|---|---|---|
| 1 | ILLISIBLE | officiel (copie privée) | PDF non décodé : art. 145-III non vérifié. | https://upsilon-consulting.com/documents/cgi-2026-maroc.pdf |
| 2a (série CGI) | ILLISIBLE | officiel (copie privée) | PDF non décodé. | idem |
| 2b (usages) | CONFIRME | secondaire | Série AV séparée, remise à zéro annuelle tolérée, séquence rattachée à l'art. 145. | https://clicpaie.ma/blogs/modele-facture-maroc/ |
| 3a (145-VIII, 198 ter, 100 DH) | ILLISIBLE | officiel (copie privée) | PDF non décodé. | CGI ci-dessus |
| 3b (perte de déduction) | CONFIRME | secondaire | Sans ICE acheteur, le client perd la déductibilité ; 27/03/2022, revu 22/12/2022. | https://lavieeco.com/economie/factures-ice-mentions-obligatoires-et-sanctions |
| 4a (absent du 145-III) | ILLISIBLE | officiel (copie privée) | PDF non décodé. | CGI |
| 4b (usages) | CONFIRME | secondaire | RC, forme, capital listés ; total en lettres non imposé mais courant. « Quasi-universel » non relu mot à mot. | https://clicpaie.ma/blogs/modele-facture-maroc/ |
| 5 | ILLISIBLE | officiel (copie privée) | Art. 145-IX non vérifié sur le texte. | CGI |
| 6 | CONFIRME | secondaire (éditeur) | Au 28/11/2026 : ni décret, calendrier, seuils, format ; citation reprise d'Upsilon. | https://exceliagroup.ma/blog/facture-electronique-maroc-dgi |
| 7a (LF 2027) | CONFIRME | secondaire | Loi 60-26, BO 7568 bis ; facultative puis paliers « par voie réglementaire ». | https://nexora-expertise.ma/articles/loi-de-finances-2027-maroc-mesures-fiscales-ir-is-tva |
| 7b (note PLF) | ILLISIBLE | officiel | Aucune adresse dans le fichier ; PDF retrouvé mais non décodé. | https://www.finances.gov.ma/Publication/db/2027/Note-presentation_Fr.pdf |
| 8 (art. 95) | ILLISIBLE | officiel (copie privée) | PDF non décodé. | CGI |
| 9 (art. 99, 10 %) | ILLISIBLE | officiel (copie privée) | PDF non décodé. | CGI |
| 10a | CONFIRME | secondaire (presse citant la DGI) | 07/07/2022 : seuls 10 %, prix global 20 %, facturés séparément 10 % et 20 %. | https://fr.le360.ma/economie/traitement-fiscal-des-installations-de-panneaux-photovoltaiques-les-precisions-de-la-dgi-263432/ |
| 10b | CONFIRME | secondaire (presse) | 12/07/2022 : 10 % seulement en l'état, sans accessoires ni pose ; lignes séparées non traitées. | https://fr.le360.ma/economie/panneaux-photovoltaiques-le-verdict-de-la-dgi-sur-le-traitement-fiscal-263514/ |
| 11 (art. 91) | ILLISIBLE | officiel (copie privée) | PDF non décodé. | CGI |
| 12a (art. 117-IV, 6 mois) | ILLISIBLE | officiel (copie privée) | PDF non décodé. | CGI |
| 12b (90 jours) | CONFIRME | secondaire | Moins de 90 jours pour les attestations délivrées dès 2027. | nexora (7a) |
| 12c (Odoo) | PARTIEL | éditeur | « Withhold Due / Net Due » présents, Maroc absent ; page datée de juillet 2026 ; « fournisseurs » non vérifié. | https://www.odoo.com/odoo-19-4-release-notes |
| 13 | CONFIRME | secondaire | L'acompte « doit être déduit de la facture finale ». | clicpaie (2b) |
| 14a (absent du CGI) | ILLISIBLE | officiel (copie privée) | Recherche de texte non rejouée. | CGI |
| 14b (avoir) | CONFIRME | secondaire | Numéro et date d'origine, HT, TVA, motif. | clicpaie (2b) |
| 15 | SANS-SOURCE | aucune | Constat d'absence. | aucune |
| 16 | CONFIRME | secondaire | 60 / 120 / 180 jours, départ facturation, facture avant fin du mois de livraison. | https://upsilon-consulting.com/delais-de-paiement-au-maroc/ |
| 17 | PARTIEL | secondaire | 2,25 % puis 0,85 %, TTC ; 2025 ne vise que la tranche 2-10 M DH. | idem + https://upsilon-consulting.com/loi-69-21-delais-paiement/ |
| 18 | PARTIEL | secondaire (presse) | 125 à 98 jours : catégorie non nommée dans la phrase, aucune période ; TPE « 100 jours ». | https://fr.le360.ma/economie/delais-de-paiement-les-grandes-entreprises-concentrent-encore-83-des-retards_5M2ADFKYT5C6XIXSVNWRXY6Y3U/ |
| 19 (20 000 DH, 6 %) | ILLISIBLE | officiel (copie privée) | Art. 193 non vérifié. | CGI |
| 20 (timbre 0,25 %) | ILLISIBLE | officiel (copie privée) | Art. 252 non vérifié. | CGI |
| 21a | CONFIRME | secondaire (presse) | Loi 71-24, BO 7478, 25 % à 2 %, un mois plus un ; 03/02/2026. | https://lematin.ma/nation/cheques-en-bois-la-loi-portant-assouplissements-entre-en-vigueur/327911 |
| 21b (1,5 %) | PARTIEL | secondaire | Contribution unique, chèques présentés jusqu'au 31/12/2026, réglée en 2027, plafonds 10 000 / 50 000 DH. | nexora (7a) |
| 22 | SANS-SOURCE | aucune | Extraits seulement (voir toutefois R2-commande 20, deux sources secondaires). | aucune |
| 23 (art. 159-238) | SANS-SOURCE | aucune | Extrait seulement. | aucune |
| 24a (ICE 15 chiffres) | CONFIRME | ticket communautaire | base_vat refuse un ICE à 15 chiffres. | https://github.com/odoo/odoo/issues/250825 |
| 24b (total en double) | SANS-SOURCE | aucune | Aucune adresse ; absent du ticket cité. | aucune |
| 24c (retenue) | CONFIRME | demande de code | PR ouverte le 07/12/2026, non fusionnée : la localisation n'avait rien. | https://github.com/odoo/odoo/pull/308384 |
| Contre 1 | CONFIRME | secondaire | La page dit le fournisseur non obligé, mais aussi ICE client exigé depuis 2019 : ambigu. | lavieeco (3b) |
| Contre 2 | CONFIRME | secondaire | La loi vise les délais entre entreprises. | upsilon loi-69-21 (17) |

**Totaux (37) : CONFIRME 16, PARTIEL 4, FAUX 0, ILLISIBLE 13, SANS-SOURCE 4.**

## R2-editeur-devis

| N° | Verdict | Ce que dit la page | URL |
|---|---|---|---|
| 1 | CONFIRME | 487 votes, « Not in pipeline », citation d'Amanda Vigar exacte. | https://productideas.xero.com/forums/967115-invoices-quotes/suggestions/47696732-new-invoicing-option-to-switch-autosave-off |
| 2 | PARTIEL | Citation sur la numérotation : Justin Pugh, 04/09/2026, page 1, pas 02-03/2025. | idem et `?page=6` |
| 3 | CONFIRME | Demi-journée perdue, session maintenue, restauration proposée, 12/2014. | https://community.quickfile.co.uk/t/changes-on-estimate-when-logged-out/5351 |
| 4 | CONFIRME | Pas d'autosave sur formulaire entier ni données financières ; réessai ; « Saved » horodaté. | https://design.gitlab.com/patterns/saving-and-feedback |
| 5 | CONFIRME | Enregistrement explicite, modes non mêlés, saisie conservée, beforeunload. | https://primer.style/ui-patterns/saving |
| 6 | CONFIRME | Stripe garde un brouillon ; Pennylane décrit « Enregistrer », sans mention d'autosave. | https://docs.stripe.com/invoicing/dashboard ; https://help.pennylane.com/fr/articles/18862-creer-une-facture-client |
| 7 | SANS-SOURCE | Extrait, aucune adresse précise. | developer.chrome.com |
| 8 | ILLISIBLE | Erreur DNS. | https://www.odoo.com/documentation/18.0/applications/sales/sales/sales_quotations/quote_template.html |
| 9 | CONFIRME | Sous-total par section ; Zoho : lignes de sous-total limitées à certaines éditions. | https://help.pennylane.com/fr/articles/18642-creer-un-devis ; https://www.zoho.com/us/books/help/invoice/ |
| 10 | CONFIRME | Catalogue Odoo par catégorie et attributs ; ajout en masse Zoho. | Zoho ; https://www.odoo.com/documentation/18.0/applications/sales/sales/sales_quotations/create_quotations.html |
| 11 | CONFIRME | « only at the end of the list », un auteur, non daté. | https://help.zoho.com/portal/en/community/topic/quotes-module-needs-ability-to-insert-products-or-reorder-product-line-items |
| 12 | CONFIRME | Supprimés ou archivés non recopiés ; duplication grisée pour acompte et solde. | Stripe ; Pennylane 18862 |
| 13 | CONFIRME | Pas d'option hors total ; contournement par champ libre. | Pennylane 18642 |
| 14 | ILLISIBLE | Erreur DNS. | Odoo quote_template |
| 15 | CONFIRME | Première ligne par défaut, pas d'option en choix unique, 15/04/2026. | https://developers.pandadoc.com/docs/working-with-pricing-tables |
| 16 | PARTIEL | Pennylane : ligne et globale. Zoho : seule la remise par ligne a été vue. | Pennylane 18642, https://help.pennylane.com/fr/articles/225076 ; Zoho factures |
| 17 | CONFIRME | Pas de champ natif, collage formaté accepté, pas de signe moins sur iOS. | https://react-aria.adobe.com/blog/how-we-internationalized-our-numberfield |
| 18 | CONFIRME | Entrée/F2 saisissent, Échap sort, Tab et flèches ; pas d'ajout de ligne. | https://www.w3.org/WAI/ARIA/apg/patterns/grid/ |
| 19 (20 participants) | ILLISIBLE | Redirection vers une authentification Springer. | https://doi.org/10.1007/978-3-031-35681-0_20 |
| 20 | CONFIRME | « Avoid steppers for continuous quantities », 11/11/2018. | https://www.nngroup.com/articles/input-steppers/ |
| 21a | CONFIRME | Pennylane « Aperçu PDF » ; Odoo « Preview » de la vue client. | Pennylane 18642 ; Odoo create_quotations |
| 21b | ILLISIBLE | Erreur DNS. | https://stripe.com/blog/new-invoicing-features |
| 22 | CONFIRME | Flux mobile réduit, sans sections ni aperçu mentionnés. | https://help.pennylane.com/fr/articles/219936-gerer-les-achats-les-ventes-et-les-outils-dans-l-application-mobile |
| 23 (22 participants) | SANS-SOURCE | Aucune adresse. | aucune |
| Voix 1 (au moins 24) | CONFIRME | 12 hostiles page 1, 19 noms page 6 dont 2 communs : plancher tenu. | Xero, pages 1 et 6 |
| Voix 2 (3 auteurs) | CONFIRME | Trois auteurs ; le troisième signale l'expiration sans décrire une perte précise. | QuickFile ; https://quickbooks.intuit.com/community/other-questions-9/invoice-lost-while-selecting-save-draft-81027 |
| Voix 3 (1) | CONFIRME | Un seul auteur. | Zoho CRM (11) |
| Tom Hallam | CONFIRME | Parle de travail perdu quand on oublie « Save », 25/11/2026. | Xero page 1 |
| Contre 1 | CONFIRME | « at least 10 times », Kim763, 14/01/2023. | QuickBooks |
| Zone 1 (retrait 2028) | SANS-SOURCE | Extrait ; la page développeurs n'annonce aucun retrait. | PandaDoc developers |

**Totaux (30) : CONFIRME 21, PARTIEL 2, FAUX 0, ILLISIBLE 4, SANS-SOURCE 3.**

## R2-installateurs-whatsapp

| N° | Verdict | Ce que dit la page | URL |
|---|---|---|---|
| 1a | CONFIRME | smurf utilise Excel (motif non relu), modérateur favorable, Tesla sur le coût. | https://www.electrical-contractor.net/forums/ubbthreads.php/topics/9350/billing-software.html ; .../topics/201884/all/what-estimating-software-do-you-recommend.html |
| 1b (Kelvin) | ILLISIBLE | Erreur DNS. | https://forum.buildhub.org.uk/topic/21989 |
| 2a (Obsaleet) | CONFIRME | Chiffre dans QuickBooks puis retape dans Word. | ECN 201884 |
| 2b (Gavin, WWilts) | ILLISIBLE | Erreur DNS. | https://forum.heatinghelp.com/discussion/77203 ; buildhub |
| 3 | CONFIRME | Abonnement, prix par utilisateur, bons papier égarés. | ECN 9350 ; https://forum.heatinghelp.com/discussion/comment/1559322 ; https://apps.apple.com/us/app/id1014146758?see-all=reviews |
| 4 | CONFIRME | jpoj42 : plus lent que le papier ; PoLu : superflu sur petits projets. | https://apps.apple.com/nz/app/tradify/id984378901?see-all=reviews ; ECN 201884 |
| 5 (3 auteurs) | CONFIRME | Azzer75, Bigduck666, gddecor saluent la notification d'ouverture. | https://apps.apple.com/gb/app/id592163563?see-all=reviews |
| 6 | PARTIEL | Trois avis Joist ; Kaiguro (Tradify) ne dit rien de l'allure du document. | Joist ; Tradify |
| 7 | CONFIRME | Options de devis, facturation à l'avancement, variantes réservées à l'offre haute. | Joist ; Jobber |
| 8 | CONFIRME | Jusqu'à deux relances de chaque, même canal, réglage par client, après 8 h. | https://help.getjobber.com/en/articles/automations/ |
| 9 | PARTIEL | 26 votes, noms et réponse exacts ; un seul auteur décrit télécharger puis joindre le PDF. | https://productideas.xero.com/forums/967130-contacts-files/suggestions/46626529 |
| 10 | CONFIRME | Compte de l'appareil, indicatif obligatoire, marquage envoyé, lien ou PDF non dit. | https://www.zoho.com/om/invoice/kb/invoices/send-invoice-via-whatsapp.md |
| 11 | PARTIEL | Rien sur l'API : option manuelle « Send », notifications d'échues seulement, pas de rappels. | https://www.zoho.com/us/books/kb/integrations/invoice-notif-via-whatsapp.html |
| 12 | CONFIRME | Accord, modèle hors 24 h, opposition respectée, 01/01/2026. | https://whatsappbusiness.com/policy/ |
| 13 | CONFIRME | Citation « debt collection » exacte ; rappel de facturation classé utility. | policy ; https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-categorization |
| 14 | CONFIRME | Panier abandonné = marketing ; devis non nommés. | Meta categorization |
| 15 (CNDP, art. 59) | ILLISIBLE | PDF non décodé : accord préalable et peines non vérifiés. | https://www.cndp.ma/wp-content/uploads/2025/07/fiche_CNDP_Prospection_RT_fr.pdf |
| 16 | CONFIRME | Calendrier J-3 à J+45, arrêts, WhatsApp n'est pas mise en demeure. | https://clicpaie.ma/blogs/relance-facture-impayee-maroc/ |
| 17 | CONFIRME | J+2, J+5, J+10, prière du vendredi, exemple fictif, aucune étude. | https://kolonell.com/fr/blog/relancer-devis-sans-paraitre-insistant-messages-copier-bon-calendrier |
| 18 | CONFIRME | 3 733 emprunteurs, 90-150 jours, 16,2 % contre 4,1 %, 2024. | https://www.povertyactionlab.org/evaluation/improving-digital-credit-repayments-and-individuals-welfare-sub-saharan-africa |
| 19 | SANS-SOURCE | Extraits seulement. | aucune |
| T1 tableur (4) | PARTIEL | smurf et Tesla vérifiés ; Kelvin et WWilts illisibles. | ECN ; buildhub |
| T2 ressaisie (5) | PARTIEL | Wallis ne parle d'aucune ressaisie ; seul Obsaleet vérifié comme retapant. | Xero WhatsApp ; ECN |
| T3 coût (6) | CONFIRME | Les six auteurs retrouvés. | ECN ; heatinghelp ; Jobber |
| T4 lent (2) | CONFIRME | jpoj42, PoLu. | Tradify ; ECN |
| T5 ouverture (3) | CONFIRME | Voir 5. | Joist |
| T6 WhatsApp (5 + 1) | CONFIRME | Cinq demandeurs et une question d'avancement. | Xero WhatsApp |
| T7 relances automatiques (2) | FAUX | Éloges de rappels de rendez-vous et confirmations, pas de relances de devis ou factures. | Jobber App Store |
| Contre heatinghelp | CONFIRME | Auteurs satisfaits de Jobber et Housecall Pro. | heatinghelp 1559322 |

**Totaux (29) : CONFIRME 19, PARTIEL 5, FAUX 1, ILLISIBLE 3, SANS-SOURCE 1.**

## R2-listes-cockpit

| N° | Verdict | Ce que dit la page | URL |
|---|---|---|---|
| 1 | CONFIRME | Réglage personnel, « Set as default » pour tous, « Reset ». | https://linear.app/docs/display-options |
| 2 | CONFIRME | Favori partagé ou privé, filtre par défaut. | https://www.odoo.com/documentation/18.0/applications/essentials/search.html |
| 3 | CONFIRME | Filtres perdus au rechargement ; créateur ou super-admin enregistre ; 04/12/2026. | https://knowledge.hubspot.com/records/view-and-filter-records ; .../customize-index-page-columns |
| 5 | CONFIRME | 56-68 % navigation, 4-15 % recherche, estimations déclarées, fichiers personnels. | https://api.crossref.org/works/10.1145%2F1402256.1402259 |
| 6 | CONFIRME | Champs de recherche Attio, Linear et Stripe conformes ; URL partageable. | https://attio.com/help/getting-started/navigating-your-workspace ; https://linear.app/docs/search ; https://docs.stripe.com/dashboard/search.md |
| 7a (4 % / 30 %) | ILLISIBLE | Erreur DNS. | https://mara.ink/glossary/command-palette |
| 7b | CONFIRME | Experts plus rapides que menus et ruban ; palettes non testées. | https://hci.cs.umanitoba.ca/publications/details/improving-command-selection-with-commandmaps |
| 8 (14 auteurs) | CONFIRME | 14 utilisateurs, 12/2021-07/2025, citation THarris, « In Development » 01/10/2026. | https://community.hubspot.com/t/column-totals-in-deal-view/47845 |
| 9 (5, 14 votes) | CONFIRME | Auteure initiale plus quatre, 14 votes, « Submitted » ; Zoho un auteur. | https://productideas.xero.com/forums/939198-for-small-businesses/suggestions/45117238-invoices-list-show-totals-of-items-selected ; https://help.zoho.com/portal/en/community/topic/simple-totals-on-all-pages |
| 10 | CONFIRME | Résumé suit les filtres, derrière « i », par devise, pondéré. | https://support.pipedrive.com/en/article/how-can-i-see-the-total-value-of-my-deals-by-stage-or-pipeline |
| 11 (80) | CONFIRME | Agrégat sur les seuls affichés ; 80 par page. | https://www.odoo.com/documentation/18.0/developer/reference/user_interface/view_architectures.html |
| 12 | PARTIEL | Attio et Stripe conformes ; la phrase Pennylane citée non retrouvée ; Odoo non relu. | https://attio.com/help/reference/managing-your-data/views/create-and-manage-table-views.md ; https://docs.stripe.com/invoicing/dashboard/manage-invoices ; https://help.pennylane.com/fr/articles/197853-chercher-et-filtrer-des-factures |
| 13 | FAUX | Filtre « moins d'un an » actif pour clients ET fournisseurs ; Attio trie par « Sort ». | Pennylane 197853 ; Attio |
| 14 | PARTIEL | GOV.UK : alignement à droite seulement ; alistapart non relu. | https://design-system.service.gov.uk/components/table/ |
| 15 | PARTIEL | Confortable par défaut ; la conservation de la préférence n'est pas sur cette page. | https://cloudscape.design/foundation/visual-foundation/content-density/ |
| 16a (Carbon) | CONFIRME | 24/32/40/48/64 px, 14 px, graisses 400 et 600. | https://raw.githubusercontent.com/carbon-design-system/carbon-website/main/src/pages/components/data-table/style.mdx |
| 17 | CONFIRME | Label / Copy, chiffres tabulaires (label 13), pas de hauteurs. | https://vercel.com/geist/typography |
| 18 | CONFIRME | Retard plus aujourd'hui, les siennes seulement. | https://support.pipedrive.com/en/article/what-is-the-red-number-on-the-activities-icon |
| 19 | CONFIRME | Ordre d'urgence, quatre onglets, snooze, Priority par défaut. | https://linear.app/docs/my-issues ; https://linear.app/docs/inbox |
| 20 (20 files) | CONFIRME | 20 par utilisateur ; l'enchaînement existe dans toute vue de tâches. | https://knowledge.hubspot.com/tasks/use-task-queues |
| 21 | SANS-SOURCE | Constat d'absence. | aucune |
| 22 | CONFIRME | Menu « ⋯ » et page détail ; actions au survol chez Shopify. | Stripe manage-invoices ; https://shopify.dev/docs/api/app-home/patterns/compositions/index-table |
| 23 | CONFIRME | Pagination écrase la sélection ; phrase Pennylane exacte. | https://cloudscape.design/patterns/resource-management/view/table-view ; https://help.pennylane.com/fr/articles/18680-exporter-des-factures-clients |
| 24 (2 auteurs) | CONFIRME | 12/2023 pas de vue liste ; 10/2024 citation exacte. | https://community.hubspot.com/t/mobile-app-issue-with-deal-layout/96365.md |
| 25 | CONFIRME | Colonne principale toujours figée. | HubSpot customize-index-page-columns |
| 26 | SANS-SOURCE | Extraits sans adresse. | aucune |

Le tableau des voix du fichier reprend les constats 8, 9 et 24.

**Totaux (26) : CONFIRME 19, PARTIEL 3, FAUX 1, ILLISIBLE 1, SANS-SOURCE 2.**

## R2-commande-encaissement

| N° | Verdict | Ce que dit la page | URL |
|---|---|---|---|
| 1 | CONFIRME | Module à cocher ; conversion d'un devis en commande préremplie. | https://www.zoho.com/us/books/help/sales-order/ |
| 2 | CONFIRME | Activation, commande brouillon automatique ; 03/12/2024. | https://wiki.dolibarr.org/index.php/Module_Commandes_Clients |
| 3 | PARTIEL | Dernier statut « traitée » = livrée et facturée : la facturation y figure. | idem |
| 4 | PARTIEL | Citation et date exactes ; réglage du module Workflow, pas décrit comme caché. | https://www.dolibarr.fr/forum/t/devis-commande-facture/48770 |
| 5 | CONFIRME | Conversion « unavailable », articles en rupture, 15/04/2025. | https://quickbooks.intuit.com/community/sales-customers-70/can-we-go-from-estimate-to-sales-order-to-invoice-within-qbo-153413 |
| 6 (total) | CONFIRME | Tranches = total du devis ; facture n'affiche que la tranche due. | https://help.getjobber.com/en/articles/progress-invoicing/ |
| 7 | CONFIRME | Factures émises verrouillées. | idem |
| 8 (0 %) | CONFIRME | Tranches à 0 % : facture à 0. | idem |
| 9 | CONFIRME | « Record Deposit », appliqué à la facture ; libéré au solde si annulation (void). | https://help.getjobber.com/en/articles/deposits-on-quotes/ |
| 11 | CONFIRME | Répartition, excédent conservé ou remboursé, « Pay full amount ». | https://www.zoho.com/us/books/help/payments-received/basic-functions.html |
| 12 | CONFIRME | « Partial », « Mark as fully paid », groupage, crédits, « In payment ». | https://www.odoo.com/documentation/18.0/applications/finance/accounting/payments.html |
| 13 | CONFIRME | Montant par facture ; demande au niveau client (vec, 02/06/2016). | https://www.dolibarr.fr/forum/t/resolu-un-cheque-pour-deux-factures/21066 ; .../t/reglement-de-plusieurs-factures-et-rapprochement/22117 |
| 14 | PARTIEL | Deux écritures signalées ; « saisi en deux fois » est l'hypothèse d'un répondant. | https://www.dolibarr.fr/forum/12-howto--aide/33216-1-cheque-paie-2-ou-plusieurs-factures |
| 16 | CONFIRME | « Remise », banque et date ; non modifiable après enregistrement. | https://help.sellsy.com/fr/articles/5875003-enregistrer-une-remise-en-banque-de-plusieurs-reglements |
| 17 | CONFIRME | Comptable ne voit qu'un total ; numéro de banque saisissable. | https://www.dolibarr.fr/forum/t/exporter-la-liste-des-remises-de-cheque/17649 |
| 18 | CONFIRME | Prochaine remise automatique ; cases ou date demandées. | .../11-suggestionsnouvelles-fonctionnalites/15219-selection-pour-la-remise-de-cheques ; .../t/date-decheance-dun-cheque-ou-traite/40838 |
| 20 (2 %) | CONFIRME | Payable à présentation ; 2 % pour le chèque de garantie (sources secondaires). | https://www.captain.legal/ma/blog/cheque-garantie-maroc-alternatives/ ; https://fr.hespress.com/461019-infractions-sur-les-cheques-entree-en-vigueur-du-pl-71-24.html |
| 21 | CONFIRME | Ligne négative, pas de payé/reste ; option cachée, sans effet pour ST_ELECTRICITE. | https://www.dolibarr.fr/forum/t/reste-a-payer-n-apparait-pas-sur-facture/30854 |
| 22 (493 votes) | CONFIRME | 493 votes, « Not in pipeline », 9 pages, 2022-2026. | https://productideas.xero.com/forums/967115-invoices-quotes/suggestions/45186310-customer-statements-ageing-30-60-90days |
| 23 (8 votes) | CONFIRME | 8 votes, acomptes omis, 26/10/2024 à 25/05/2026. | https://productideas.xero.com/forums/939198-for-small-businesses/suggestions/49013516-aged-receivable-summary-include-prepayments-depo |
| 24 | CONFIRME | Courant, 1-15, 16-30, 31-45, > 45 ; réglables ; par vendeur ; envoi. | https://www.zoho.com/in/books/help/reports/receivables.html |
| 25 | CONFIRME | Menu Rapports, créances à venir incluses, 14/09/2026. | https://help.sellsy.com/fr/articles/5875033-la-balance-agee |
| 26 (Jobber) | CONFIRME | Depuis le dernier solde nul ou toute la vie ; indicatif. | https://help.getjobber.com/en/articles/client-billing-history/ |
| 27 | CONFIRME | Date de relance automatique et modifiable ; aucune promesse de paiement. | https://www.odoo.com/documentation/18.0/applications/finance/accounting/payments/follow_up.html |
| 28 | PARTIEL | Retoucher la facture ne suffit pas : saisir le paiement en feuille dédiée. | daftra (adresse du fichier) |
| Voix 1 (18) | CONFIRME | 18 commentateurs distincts page 1. | Xero statements |
| Voix 2 (4) | PARTIEL | akene parle d'export de remise, pas d'un chèque multi-factures. | forums Dolibarr 17649, 22117 |
| Voix 3 (2 + 1) | CONFIRME | gnondpom et walid_br vérifiés ; question Zoho non relue. | Dolibarr 15219, 40838 |
| Voix 4 (2 + 1) | CONFIRME | LO1 et ST_ELECTRICITE vérifiés ; Getak non relu. | Dolibarr 30854 |
| Voix 5 (3) | CONFIRME | Auteur initial plus deux commentateurs. | Xero aged receivable |
| Voix 6 (1) | CONFIRME | Un demandeur. | Dolibarr 48770 |

**Totaux (31) : CONFIRME 26, PARTIEL 5, FAUX 0, ILLISIBLE 0, SANS-SOURCE 0.**

## Total général (153)

CONFIRME 101, PARTIEL 19, FAUX 2, ILLISIBLE 21, SANS-SOURCE 10.

## À corriger (formulation proposée)

**R2-maroc**
- 12c : « Les notes Odoo 19.4 (parues en juillet 2026) affichent “Withhold Due” et “Net Due” ; elles ne citent pas le Maroc. »
- 17 : « Champ : plus de 2 M DH HT (plus de 50 M depuis 07/2023, 10 à 50 M depuis 01/2024, 2 à 10 M depuis 01/2025). »
- 18 : « Le360 cite un délai clients moyen passé de 125 à 98 jours, sans période ; les TPE attendraient encore 100 jours. »
- 21 : « La contribution de 1,5 % de la LF 2027 est une mesure unique pour les chèques présentés jusqu'au 31/12/2026 (plafonds 10 000 /
  50 000 DH), réglée en 2027 » (nexora). Attention : lematin rattache les 2 % à la régularisation, hespress et captain.legal à
  l'acceptation d'un chèque de garantie ; à trancher sur le texte de la loi 71-24.
- 7 : « paliers fixés par voie réglementaire » (au lieu de « par décret »).

**R2-editeur-devis**
- 2 : « … “without messing up the invoice numbers flow” (Justin Pugh, 04/09/2026, page 1) ; “useless commits” (04/03/2025, page 6). »
- 16 : « Remise par ligne et globale (Pennylane) ; remise par ligne en montant ou % (Zoho). »

**R2-installateurs-whatsapp**
- T7 : supprimer la ligne (0 auteur) : « Aucun avis lu ne salue des relances de devis ou de factures ; les éloges portent sur les
  rappels de rendez-vous et les confirmations. »
- 6 : retirer « Tradify NZ (Kaiguro) ».
- 9 : « … une utilisatrice (Celeste Zanoli) décrit qu'il faut télécharger le PDF puis le joindre à la main. »
- 11 : « Dans Zoho Books, l'envoi WhatsApp depuis le menu Envoyer permet de notifier une facture échue, pas d'envoyer des rappels. »
- T2 : retirer Wallis ; au plus 4 auteurs, dont 1 seul relu comme retapant (Obsaleet) et 1 joignant un PDF à la main (Zanoli).

**R2-listes-cockpit**
- 13 : « Pennylane : le filtre d'émission, actif par défaut sur les factures clients comme fournisseurs, ne montre que moins d'un an ;
  tri par en-tête, mais pas par nom de client côté ventes. Attio : tri par le bouton Sort. »
- 14 : GOV.UK ne soutient que l'alignement à droite.
- 15 : retirer « préférence retenue » tant que la page des réglages de densité n'est pas lue.

**R2-commande-encaissement**
- 3 : « Les statuts suivent la livraison ; le dernier, “traitée”, signifie livrée et facturée. Aucun ne dit si c'est payé. »
- 4 : « … tant qu'un réglage du module Workflow n'est pas activé. »
- 14 : « Un utilisateur signale deux écritures pour un chèque ; un répondant suppose une saisie en deux fois. »
- 28 : « Un éditeur indique que retoucher la facture ne suffit pas : le paiement s'enregistre à part. »
- Voix 2 : remplacer akene par vec (toujours 4 auteurs, 2012-2016).

## Non vérifié

- Tous les « ILLISIBLE » ci-dessus, dont les articles du CGI 145, 198 ter, 95, 99, 91, 117-IV, 193, 252 et la fiche CNDP.
- R2-editeur-devis : sources refusées à l'auteur (Sellsy, Qonto, PandaDoc support) non retentées.
- R2-installateurs : contre-arguments en extraits (Bretou Énergies/revolt.eco, community.getjobber, escroqueries), zones 2 et 3.
- R2-listes : constat 4 (kgajos, Spool), Material et Polaris (16), alistapart (14), colonnes optionnelles Odoo (12), densité 32-36 px.
- R2-commande : constats 10 (Odoo échéances et jalons), 15 (lot d'encaissements Odoo), 19 (chèques postdatés Zoho), page Zoho du
  relevé (26), date promise Zoho du round 1 (27), question Zoho et Getak (voix 3 et 4), extraits ServiceTitan et guides français.
