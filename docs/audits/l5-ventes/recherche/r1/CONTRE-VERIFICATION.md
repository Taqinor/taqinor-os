# Contre-vérification des sept fichiers de recherche du round 1

Faite le 01/01/2027 par un lecteur qui n'a pas écrit ces fichiers. Pages lues avec WebFetch seulement (aucun
curl, aucun navigateur). Limite : WebFetch restitue la page par un petit modèle, comme pour les auteurs ; un
CONFIRME veut dire « le rendu de la page le dit ».

Budget : environ 210 appels d'outils, au-dessus du plafond demandé de 120. Les points non contrôlés sont listés
à la fin ; ils n'ont PAS de verdict.

Verdicts : CONFIRME, PARTIEL, FAUX, ILLISIBLE (page non lue : 403, blocage anti-robot, échec DNS, ou avis non
retrouvé), SANS-SOURCE (pas d'URL). Les numéros sont ceux des constats ; les lettres désignent les voix et les
contre-arguments. Aucune relance d'une page en échec.

## F1 — produits généraux

| N° | Verdict | Ce que la page dit | URL |
|---|---|---|---|
| 1 | CONFIRME | Quatre onglets : tous, expirent bientôt, en attente d'acceptation, d'approbation. | https://knowledge.hubspot.com/quotes/manage-quotes |
| 2 | CONFIRME | Gris brouillon, jaune publié, rouge modifications demandées, vert accepté ; colonnes activité et vues. | idem |
| 3 | CONFIRME | Liste, kanban, calendrier, pivot, graphe, activités. | https://www.odoo.com/documentation/18.0/applications/sales/sales/sales_quotations/create_quotations.html |
| 4 | CONFIRME | Vert, orange, rouge ; activité suivante suggérée ou déclenchée. | https://www.odoo.com/documentation/18.0/applications/essentials/activities.html |
| 5 | CONFIRME | Modèles avec lignes, sections, validité, signature, paiement ; options en bas, ajoutables par le client. | .../sales_quotations/quote_template.html |
| 6 | CONFIRME | Tableaux de prix remplis avec les produits de l'affaire. | https://www.pipedrive.com/en/features/smart-docs |
| 7 | CONFIRME | 60 jours par défaut, accès perdu, compteur relancé au renvoi, prolongation depuis la liste. | https://support.pandadoc.com/en/articles/9714665-auto-expirations |
| 8 | CONFIRME | Signé non contresigné n'expire pas ; date modifiable ; « 0 = illimité » figure sur la page des modèles. | .../set-up-quotes ; .../deadline.html ; .../quote_template.html |
| 9 | CONFIRME | Approbation avant envoi chez HubSpot (13/10/2026) ; statut For approval chez PandaDoc. | https://knowledge.hubspot.com/quotes/set-up-quotes ; https://support.pandadoc.com/en/articles/9714824-home |
| 10 | CONFIRME | Sent non ouvert, Viewed ouvert, montant total par tuile. | https://support.pandadoc.com/en/articles/9714824-home |
| 10b | SANS-SOURCE | Proposify « Sent → Viewed » : extrait sans URL. | — |
| 11 | PARTIEL | Rappel possible avant approbation, acceptation par tous, ou paiement. | https://knowledge.hubspot.com/quotes/manage-quotes |
| 12 | CONFIRME | Versions à la fermeture après édition et à l'envoi ; restauration ; Business et Enterprise ; 02/09/2026. | https://support.pandadoc.com/en/articles/9714571-version-history |
| 13 | PARTIEL | Comparaison via Rapports > journal d'audit, pas sur la fiche. Verrou de l'accepté confirmé. | https://www.zoho.com/books/kb/quotes/track-changes-on-quotes.html ; .../estimate/preferences.html |
| 14 | CONFIRME | Pinckaers conseille de dupliquer, une version par envoi ; un seul demandeur. | https://www.odoo.com/forum/help-1/how-to-revise-a-quotation-8226 |
| 14b | SANS-SOURCE | Modules tiers apps.odoo.com : extrait sans URL. | — |
| 15 | CONFIRME | Rappels après envoi ou avant expiration, heure, aperçu, interrupteur ; Revenue Hub Pro/Enterprise ; 13/10/2026. | https://knowledge.hubspot.com/quotes/set-up-quotes |
| 16 | CONFIRME | Activés par défaut, tous les 5 jours, 10 maximum, manuel une fois par jour. | https://support.pandadoc.com/en/articles/9714663-auto-reminders |
| 17 | CONFIRME | Relances recommandées ; tâche au propriétaire via workflow sur devis expirés ; 23/09/2026. | .../manage-quotes ; .../use-quote-data-in-other-tools |
| 18 | CONFIRME | Blocs lus, jeu avec les prix, signature abandonnée, alertes ; Pipedrive notifie l'ouverture. | https://qwilr.com/product/analytics |
| 19 | CONFIRME | Aucun rappel de devis ; la date de paiement promise notifie l'équipe. | https://www.zoho.com/books/help/settings/reminders.html |
| 20 | PARTIEL | Niveaux Odoo confirmés ; J-3, J, J+7/14/21/28 vise paiements uniques et échelonnés, pas l'acompte. | .../payments/follow_up.html ; page auto-reminders |
| 21 | CONFIRME | Sign & Pay ; Auto, Draw, Load ; aucun refus décrit. | .../get_signature_to_validate.html |
| 22 | CONFIRME | Acceptation en un clic, signatures ou paiement ; irréversible ; 14/12/2026. | https://help.qwilr.com/article/175-getting-documents-accepted |
| 23 | PARTIEL | Refus par défaut et 90 jours confirmés ; marquage manuel absent des deux pages. | .../estimate/preferences.html ; .../quote/other-actions.html |
| 24 | CONFIRME | Acompte en % ou fixe ; « Already invoiced » et « Amount to invoice ». | .../invoicing/down_payment.html |
| 25 | PARTIEL | Conversion automatique seulement vers facture (brouillon ou envoyée) ; commande non décrite ; Partially Invoiced confirmé. | .../preferences.html ; .../progress-invoice.html ; .../convert-to-inv.html |
| 26 | CONFIRME | Devis converti en facture ; ni commande ni solde décrits ; 03/12/2026. | https://knowledge.hubspot.com/invoices/create-invoices |
| A (auteurs) | PARTIEL | Page 1 : 20 auteurs, dont environ 18 hors personnel ; le fil continue jusqu'en août 2022. | https://community.hubspot.com/t/edit-quote-after-created/9293 (+ ?page=2) |
| A (attente) | FAUX | « Recall & edit » annoncé le 05/02/2020 ; 12/06/2026 n'est que la date du libellé. | idem ?page=2 |
| A (Zoho) | SANS-SOURCE | « Versioning of Quotes and Invoices » : aucune URL. | — |
| A (Odoo) | CONFIRME | Un seul demandeur. | forum 8226 |
| B | CONFIRME | Trois messages les 09, 10 et 15/12/2026 ; le troisième est un vendeur ; citation exacte. | https://community.hubspot.com/t/retain-published-quote-version-history/167000 |
| C | CONFIRME | S2Phil, 28/10/2019, ne peut ni prolonger ni cloner. | fil 9293 |
| Contre (Jobber) | ILLISIBLE | 403. | https://community.getjobber.com/... |

## F2 — logiciels solaires

| N° | Verdict | Ce que la page dit | URL |
|---|---|---|---|
| 1 | CONFIRME | Recherche, filtres, tableau ou Kanban, vues enregistrées. | https://www.opensolar.com/project-management-crm/ |
| 2 | CONFIRME | Actions avec échéance, auto-affectation par workflow, Activity Center. | idem |
| 3 | ILLISIBLE | 403. | help.aurorasolar.com, articles 14883209518995 et 17166077885459 |
| 4 | CONFIRME | Deux libellés distincts, 16/07/2026. | https://www.solargraf.com/help-center/article/solargraf-releases-july-19th-2026 |
| 5 | ILLISIBLE | Échec DNS. | https://getpylon.com/ ; /blog/november-2026-update-australia/ |
| 6 | ILLISIBLE | Aurora 403 (non retenté). | help.aurorasolar.com/.../27660441617171 |
| 7 | ILLISIBLE | Aurora 403 ; les 60 jours ne sont pas vérifiés. | .../14883209518995 |
| 8 | CONFIRME | Express Editor, panneaux « ghost », droits, verrou à la signature, 04/02/2025. | https://www.solargraf.com/help-center/article/solargrafs-new-proposal-experience-how-tos |
| 9 | CONFIRME | Modèles, sections, PDF/web, aperçu mobile, clair/sombre, mensuel/annuel, 23/12/2024. | https://www.solargraf.com/help-center/article/solargrafs-new-proposal-experience |
| 10 | ILLISIBLE | Échec DNS. | getpylon, mise à jour de novembre 2026 |
| 11 | ILLISIBLE | Échec DNS. | https://www.opensolar.com/product-updates/release-3-0/ |
| 12 | ILLISIBLE | Échec DNS. | https://getpylon.com/blog/june-2026-update/ |
| 13 | ILLISIBLE | Aurora 403. | .../18555188954643 |
| 14 | ILLISIBLE | Échec DNS. | https://getpylon.com/blog/september-2026-update-australia/ |
| 15 | ILLISIBLE | Aurora 403. | .../14883209518995 |
| 16 | ILLISIBLE | Échec DNS. | getpylon septembre et juillet 2026 |
| 17 | CONFIRME | Notification en temps réel à la consultation. | https://www.opensolar.com/proposals/ |
| 18 | ILLISIBLE | Aurora 403. | .../49176456030099 |
| 19 | PARTIEL | Marquage manuel, mode, signataire, droit : confirmés. Le motif « éviter de signer deux fois » non retrouvé. | solargraf releases 27/04/2025 et 23/08/2026 |
| 20 | PARTIEL | Signature intégrée ou PandaDoc/DocuSign, contresignataires, piste d'audit ; certificat non lu (DNS). | https://www.opensolar.com/e-signature/ |
| 21 | PARTIEL | Certificat avec IP et GPS confirmé ; panneau latéral de 2020 non lu. | https://getpylon.com/solutions/e-signatures/ |
| 22 | PARTIEL | Signatures, acomptes, jalons, factures ; ordre et trois modes de facturation non établis. | opensolar post du 04/08/2026 |
| 23 | PARTIEL | Portail, lien WhatsApp, Needs Attention, QR sur PDF confirmés ; consignes de virement non lues. | post CashFlow 3.0 ; release-3-7-0 |
| 24 | ILLISIBLE | Échec DNS. | release-3-9 ; release-3-12 |
| 25 | PARTIEL | Seul le webhook d'acompte payé (04/05/2026) est confirmé. | https://getpylon.com/blog/may-2026-update/ |
| 26 | CONFIRME | Tableau jalons et paiements ajoutable aux modèles. | solargraf releases 22/02/2026 |
| 27 | ILLISIBLE | Aurora 403. | .../33070484271123 |
| 28 | ILLISIBLE | Échec DNS. | getpylon septembre 2026 |
| 29 | CONFIRME | Envoi au poseur, alerte de pièces manquantes, US seulement, suivi de pose 16/11/2026. | https://enerflo.com/features/sales-process ; intercom 12714457 |
| 30 | CONFIRME | Statut + dossier complet, six pièces, un responsable, 28/08/2026. | https://www.scoop.solar/blog/fix-handoffs-between-sales-and-install/ |
| 31 | PARTIEL | Proposalists confirmés ; devis groupés non dits (second article : DNS). | https://gosolo.io/solar-proposals/ |
| 31b | SANS-SOURCE | DocuSign : extrait seulement, absent de la page lue. | — |
| 32 | CONFIRME | Étapes, rappels, transfert ; rien sur les paiements. | https://www.sunbasedata.com/solar/solar-crm-software |
| Contre | CONFIRME | Antivirus et Apple Mail faussent l'ouverture ; 17/12/2026. | https://hummingdeck.com/blog/how-to-know-if-someone-read-your-proposal |

## F3 — facturation

| N° | Verdict | Ce que la page dit | URL |
|---|---|---|---|
| 1 | CONFIRME | Cinq statuts, surtout automatiques, 01/12/2026. | help.sellsy.com/fr/articles/5870726 |
| 2 | CONFIRME | Partiellement rapprochée reste À venir ou En retard, 09/11/2026. | help.pennylane.com/fr/articles/18710 |
| 3 | CONFIRME | Partiellement payée, en retard, vue par le client. | https://www.zoho.com/us/invoice/kb/invoices/estimates-invoices-status.html |
| 4 | CONFIRME | Colonnes statut et date de dernière relance. | help.sellsy.com/fr/articles/5870873 |
| 5 | CONFIRME | Deux listes, jours de retard, dernière relance. | evoliz.com .../suivi-des-paiements-et-relance-des-impayes/ |
| 6 | CONFIRME | Filtres en ET persistants ; ni montant ni tri client (date d'article non revue). | help.pennylane.com/fr/articles/197853 |
| 7 | PARTIEL | Zoho confirmé (une créance passée en perte s'affiche « Paid ») ; partie Evoliz sans URL. | https://www.zoho.com/us/invoice/help/invoice/managing-invoices.html |
| 8 | CONFIRME | Convertir depuis le devis, cumul et reste calculés. | help.pennylane.com/fr/articles/18629 |
| 9 | CONFIRME | Devis verrouillé, un brouillon, pas d'échéancier, pas de retenue. | idem |
| 10 | CONFIRME | Acomptes jusqu'à 100 %, un solde, sans lignes, 30/11/2026. | help.sellsy.com/fr/articles/5870748 |
| 11 | CONFIRME | Factures partielles par lignes ; combinaison interdite avec l'acompte. | help.sellsy.com/fr/articles/5870750 |
| 12 | CONFIRME | Colonnes Avancement, reste à facturer TTC, seuils 25 % et 75 %. | help.sellsy.com/fr/articles/11410927 |
| 13 | CONFIRME | Global ou détaillé, acomptes déduits, décompte obligatoire à la clôture. | help.sellsy.com/fr/articles/11092443 |
| 14 | PARTIEL | Trois modes de déduction (plus « sans acompte ») ; retenue seulement sans acompte. | evoliz.com .../facture-davancement/ |
| 15 | CONFIRME | Onglet Acompte & Solde, solde depuis la commande, 15/12/2026. | axonaut.com/aide/.../faire-un-acompte-sur-axonaut |
| 16 | CONFIRME | Devis accepté converti en facture brouillon, 15/09/2026. | help.sellsy.com/fr/articles/12802740 |
| 17 | CONFIRME | Idée de 2015, en développement ; acompte créé et envoyé à l'acceptation, usage limité, 29/10/2026. | productideas.xero.com/.../44960839 |
| 18 | CONFIRME | 2 à 24 échéances, total égal au dû, retard automatique, avoir sur la plus ancienne. | help.sellsy.com/fr/articles/5871076 |
| 19 | CONFIRME | Montant, frais, date, mode, référence ; trop-perçu en crédit. | https://www.zoho.com/us/invoice/help/invoice/payments-received.html |
| 20 | CONFIRME | Solde automatique sous un seuil ; trop-perçu en solde client. | docs.stripe.com/invoicing/automatic-collection ; /partial-payments |
| 21 | CONFIRME | Avoir depuis la facture, lié, numérotation continue ; filtre « Avoir lié ». | axonaut .../comment-faire-un-avoir ; sellsy 5870726 |
| 22 | CONFIRME | Avoir toujours total, dates seules modifiables, blocages et saisie manuelle (date d'article non revue). | help.pennylane.com/fr/articles/175963 |
| 23 | CONFIRME | Reste dû réduit d'abord, excédent à affecter, motif, zéro = « paid ». | docs.stripe.com/invoicing/dashboard/credit-notes ; /partial-payments |
| 24 | CONFIRME | Étape « Avec validation ». | help.pennylane.com/fr/articles/18691 |
| 25 | CONFIRME | Relance sur le montant total, pas le solde. | idem |
| 26 | CONFIRME | Pause par facture, exclusion client, historique sans texte. | idem |
| 27 | CONFIRME | Trois niveaux, litiges et échéanciers exclus, appel conseillé, 02/12/2026. | axonaut.com/fonctionnalites/devis-factures/relances-impayes |
| 28 | CONFIRME | Masse, plan par client, jours/heures, délai minimal, seulement après activation. | sellsy 5870830, 5870840, 5870875, 5870836 |
| 29 | CONFIRME | Sellsy et Axonaut relancent les devis ; Pennylane non. | sellsy 5870836 ; pennylane 18691 ; axonaut |
| 30 | CONFIRME | Courriers simples ou recommandés, 5 étapes, arrêt au paiement. | evoliz relances |
| 31 | CONFIRME | Date de paiement promise, rappels calés dessus. | zoho managing-invoices |
| 32 | CONFIRME | Pas de rappel si paiement en cours ; irrécouvrable possible à 30/60/90 jours. | docs.stripe.com/invoicing/automatic-collection |
| 33 | ILLISIBLE | 403. | support.freshbooks.com/hc/en-us/articles/227559727 |
| Voix 1 | CONFIRME | 14 commentaires, 13 auteurs dont un vendeur, 75 votes, 2022-2026. | xero 44960839 |
| Voix 2 | CONFIRME | 18 votes, 6 commentateurs, 2023-2026, plus de 60 jours. | xero 46878931 |
| Voix 3 | SANS-SOURCE | Relance par client : extrait sans URL. | — |
| Voix 4 | SANS-SOURCE | API Pennylane : extrait sans URL. | — |
| Contre QuickBooks | SANS-SOURCE | Réponses communautaires sans URL. | — |

## V1 — voix en anglais

| N° | Verdict | Ce que la page dit | URL |
|---|---|---|---|
| 1 | CONFIRME | 75 votes, 2015 ; en cours au 29/10/2026. | xero 44960839 |
| 2 | CONFIRME | 519 votes, ouvert le 31/03/2012 ; déploiement 15/06/2026 ; contournements vus pages 7 et 11. | xero 44960308 |
| 3 | CONFIRME | « Payé » affiché avec solde restant ; doublons de facture ; 2019-2024. | quickbooks 292288 |
| 4 | CONFIRME | 545 votes, acceptée 05/01/2026, commentaire du 25/12/2026. | xero 45019228 |
| 5 | PARTIEL | Citation exacte, mais l'auteur promeut son propre outil (AI Pathway). | idem |
| 6 | CONFIRME | Duplication conseillée ; numérotation de révision via module tiers. | odoo forum 8226 et 232153 |
| 7 | CONFIRME | 11 votes ; 11/12/2023 et 01/07/2025. | xero 44961175 |
| 8 | PARTIEL | 16 votes ; idée du 29/04/2025, un seul commentaire d'utilisateur (28/10/2025). | xero 49813757 |
| 9 | CONFIRME | 37 votes ; un commentaire demande un sous-total par option. | xero 51446461 |
| 10 | CONFIRME | Tous les décomptes de votes concordent ; page 1 sur 7. | xero catégorie 524033 |
| 11 | CONFIRME | Griefs listés ; au moins deux auteurs cherchent ailleurs. | quickbooks 1252655 |
| 12 | CONFIRME | 4 avis, 2021-2023, propositions belles, formation facile. | apps.apple.com OpenSolar |
| 13 | CONFIRME | 14/07/2026 ; auteur dirigeant d'une société de financement. | solarnerds.com.au |
| 14 | CONFIRME | Pourcentage, hausses, écran trompeur, éloge du léger, 09/11/2026. | hn.algolia 50420035 |
| 15 | CONFIRME | Pages, Google Sheets, copie du mois précédent, FreshBooks vers Word. | hn.algolia 24972066 |
| Thème relance | CONFIRME | Au moins 13 auteurs distincts en 2026 sur la page. | xero 45019228 |
| Thème solde | CONFIRME | Environ 10 auteurs. | quickbooks 292288 |
| Thème refonte | CONFIRME | 13 auteurs visibles page 1. | quickbooks 1252655 |
| Thème prix | PARTIEL | L'outil compte environ 8 auteurs, pas 16 (approximatif). | hn 50420035 |
| Thème bricoler | CONFIRME | Au moins 8. | hn 50420035 et 24972066 |
| Thème révision | CONFIRME | 4 nommés plus un post Zoho anonyme. | xero, odoo, zoho |
| Thème expirés | PARTIEL | Deux utilisateurs nommés (auteur de l'idée et un commentateur). | xero 49813757 |
| Thème options | CONFIRME | Un commentaire, 37 votes. | xero 51446461 |
| Thème devis beau | CONFIRME | Deux avis positifs sur la beauté ou la personnalisation. | apps.apple.com OpenSolar |
| Zoho situation | CONFIRME | Montant initial, facturé, pourcentage. | help.zoho.com .../books-needs-progress-invoice-template |
| Zoho révisions | CONFIRME | Garder les versions antérieures du devis. | help.zoho.com/portal/fr .../estimate-revisions |
| Contre Odoo HN | PARTIEL | Fil daté du 31/12/2025 ; fondateur d'Odoo présent. | hn.algolia 46439993 |
| Contre Xero bloque | SANS-SOURCE | Extrait sans URL. | — |
| Contre Zoho acompte | SANS-SOURCE | Extrait sans URL. | — |

## V2 — voix en français et en arabe

| N° | Verdict | Ce que la page dit | URL |
|---|---|---|---|
| 1 | CONFIRME | fabienlege, 16/07/2015, citation exacte. | dolibarr 21103 |
| 2 | CONFIRME | Déduction voulue en pied (2016, 2020) ; un réglage existe selon Philazerty. | idem |
| 3 | CONFIRME | Acompte sans total du marché, Getak, 31/01/2025. | dolibarr 48482 |
| 4 | CONFIRME | Facture attendue avant paiement ; avoir puis facture totale. | dolibarr 21103 et 46313 |
| 5 | CONFIRME | Acompte mentionné mais non déduit, 31/01/2025. | trustpilot pennylane |
| 6 | PARTIEL | Arrondis confirmés (Juliette, cliente, Berthier, blanc, Kerjean) ; Maurel parle HT/TTC et TVA fausse. | trustpilot |
| 7 | CONFIRME | Brouillons comptés dans l'encours, 30/09/2026. | trustpilot evoliz |
| 8 | CONFIRME | Manques mobiles chez les auteurs cités. | apps.apple.com obat et henrri (?see-all=reviews) |
| 9 | CONFIRME | Plantages et travail perdu (Vinel, Alsa, Mickael, louiskisasoul). | trustpilot et App Store obat |
| 10 | CONFIRME | Devis longs lents ; 40 lignes à supprimer une à une. | obat ; dolibarr 28672 |
| 11 | CONFIRME | Préparer sur place, finir sur ordinateur ; dictée appréciée. | App Store obat et henrri |
| 12 | PARTIEL | Estelle parle de documents obsolètes non modifiables et d'API ; Obat répond que les variantes existent. | trustpilot |
| 13 | CONFIRME | Adresse saisie deux fois ; avoir avec la nouvelle adresse. | trustpilot obat et pennylane |
| 14 | CONFIRME | Vincent et MINGLE : devis peu professionnels, pas de signature intégrée. | trustpilot tiime ?search=devis |
| 14b | ILLISIBLE | Avis « Albert, 09/04/2025 » non retrouvé. | trustpilot sellsy |
| 15 | CONFIRME | Champ de tarification absent, 23/02/2025. | apps.apple.com/sa/app/6502498283 |
| 16 | CONFIRME | Plus de 50 impayés, envoi groupé et dates ; demande de 2019. | dolibarr 27210 et 31126 |
| 17 | CONFIRME | gbbn et Philazerty contre les rappels avant échéance. | dolibarr 27210 |
| 18 | CONFIRME | Rapprochement non automatique ou cassé (quatre auteurs). | trustpilot axonaut ?stars=1,2,3 |
| 19 | CONFIRME | Hausses, bugs, support muet. | trustpilot, App Store |
| 20 | CONFIRME | Export mal formé (Yo) ; import défaillant (Plique). | trustpilot axonaut et evoliz |
| 22 | CONFIRME | Validation DGI avant le client ; PME encore manuelles, 02/03/2026. | fr.le360.ma |
| 23 | CONFIRME | Sage : base approximative = rejets ; décret non publié, 06/10/2026. | lematin.ma |
| Thème support | CONFIRME | 16 auteurs sur la seule page Henrri filtrée. | trustpilot henrri |
| Thème relances | CONFIRME | 4 pour, 2 contre plausible. | dolibarr 27210 et 31126 |
| Thème acompte | CONFIRME | Au moins 10 auteurs. | dolibarr, pennylane |
| Contre akene | CONFIRME | Pas de solde avant acompte payé ; TVA à vérifier avec un comptable. | dolibarr 21103 et 46313 |
| Qoyod (constats 6, 9) | SANS-SOURCE | Aucune URL de la page App Store Qoyod. | — |

## E1 — facilité

| N° | Verdict | Ce que la page dit | URL |
|---|---|---|---|
| 1 | CONFIRME | Filtres trouvables, actifs signalés, 03/04/2022. | nngroup data-tables |
| 2 | CONFIRME | Édition en ligne pour tableaux étroits ; panneau non modal. | idem |
| 3 | CONFIRME | Barre d'actions groupées, actions de ligne désactivées. | carbon data-table usage.mdx |
| 4 | CONFIRME | Moins de trois en icônes ; cinq actions au plus. | idem |
| 5 | CONFIRME | Immédiat pour explorer, « Appliquer » sinon, 07/02/2016. | nngroup applying-filters |
| 6 | CONFIRME | 590 et 14 000 ; marge réduite et en-tête figé plus rapides, zébrures sans gain. | research.adobe.com |
| 7 | CONFIRME | Figer en-tête et colonnes, survol, zébrures. | nngroup data-tables |
| 9 | CONFIRME | +22 %, -22 %, -42 %, 22 participants, 2009. | alistapart |
| 10 | CONFIRME | Pendant la frappe : 7 à 10 s de plus ; 2019, revu 2024. | alistapart ; nngroup errors |
| 11 | CONFIRME | Message près du champ avec icône ; résumé toujours affiché. | nngroup ; gov.uk error-summary |
| 12 | CONFIRME | Éviter type=number, inputmode decimal, unité dans le libellé. | gov.uk text-input |
| 13 | CONFIRME | Experts en pilote automatique, défauts proposés. | nngroup slips |
| 14 | CONFIRME | Ne pas redemander ; marquer « (optional) ». | gov.uk question-pages |
| 15 | ILLISIBLE | cxl.com 403 ; conversionxl.com : échec DNS. | conversionxl .../form-field-usability/ |
| 16 | PARTIEL | La page NN/g parle d'interruptions et de perte de travail, pas d'enregistrement automatique. | nngroup complex-application-design |
| 17 | CONFIRME | Couleur seule insuffisante ; « trois » et « deux » indices. | carbon status-indicator |
| 18 | CONFIRME | Vert, orange, rouge. | odoo activities |
| 19 | CONFIRME | Affaires inactives en rouge, seuil par étape. | support.pipedrive.com rotting |
| 20 | CONFIRME | 0,1 s, 1 s, 10 s ; 1993, note 2014. | nngroup response-times |
| 21 | CONFIRME | Seuils 1 s, 2-10 s, plus de 10 s ; 2023, revu 02/09/2026. | nngroup skeleton-screens |
| 22 | CONFIRME | État, aide, action ; pas de « aucun résultat » en chargement (19/09/2021). | nngroup empty-state |
| 23 | CONFIRME | Confirmer le grave seulement, préférer annuler. | nngroup confirmation-dialog |
| 24 | CONFIRME | Raccourcis affichés, ne pas écraser les courants, 18/10/2024. | nngroup ui-accelerators |
| 25 | ILLISIBLE | Blocage anti-robot. | dblp.uni-trier.de |
| 26 | CONFIRME | Niveau A : désactiver, remapper ou au focus. | w3.org 2.1.4 |
| 27 | CONFIRME | Lisible sans zoom, colonne figée, grand écran d'abord. | nngroup mobile-tables |
| 28 | CONFIRME | 1 cm x 1 cm ; 24 x 24 px AA avec exceptions. | nngroup ; w3.org |
| 29 | CONFIRME | 4,5:1 et 3:1. | w3.org contrast-minimum |
| 30 | FAUX (pour le 51 %) | 83,9 % confirmé ; 51 % = pages à libellés manquants (33,1 % des champs). | webaim.org/projects/million |
| 31 | CONFIRME | Élément au focus pas entièrement caché. | w3.org focus-not-obscured |
| Voix HN | CONFIRME | Les 8 auteurs disent le clavier plus rapide. | hn.algolia 39230173 et 45824673 |
| Voix Odoo (Hart) | CONFIRME | Fenêtre surgissante ralentit la saisie. | odoo forum 91942 |

## B1 — beauté

| N° | Verdict | Ce que la page dit | URL |
|---|---|---|---|
| 1 | CONFIRME | 85 commentaires, 25/05/2021, Linear et Stripe cités. | hn.algolia 27278367 |
| 3 | CONFIRME | Barre latérale assombrie, 12/03/2026. | linear behind-the-latest-design-refresh |
| 4 | CONFIRME | Moins de traits et d'icônes, gris plus chaud. | idem |
| 5 | CONFIRME | 3 variables au lieu de 98, LCH, Inter Display, 28/03/2024. | linear how-we-redesigned |
| 6 | CONFIRME | Alignement soigné ; 27/03/2024. | linear changelog |
| 7 | CONFIRME | Six types ; warning et urgent : agir. | docs.stripe.com badge |
| 8 | CONFIRME | 2 à 48 px ; polices non libres. | docs.stripe.com style |
| 9 | CONFIRME | CIELAB, 4,5 et 3, 15/10/2019. | stripe.com/blog accessible-color-systems |
| 10 | CONFIRME | Titre, contrôles, tableau ; colonnes réglables. | docs.stripe.com listpage |
| 11 | CONFIRME | Vides distincts, effacer les filtres, moins de 14 mots. | docs.stripe.com empty-state |
| 12 | CONFIRME | Première colonne lisible, en-tête figé, panneau latéral. | nngroup data-tables |
| 13 | CONFIRME | Infos et actions réunies, automatismes repliés, 28/05/2026. | attio changelog |
| 14 | CONFIRME | Jusqu'à six attributs. | attio configure-record-pages |
| 15 | CONFIRME | Aperçu latéral « 1 of 500 », flèches. | attio create-and-view-records |
| 16 | PARTIEL | Brouillon enregistré confirmé ; aperçu en direct non retrouvé dans le rendu du blog du 12/05/2021. | stripe blog ; docs invoicing |
| 17 | CONFIRME | Trois vues par défaut, graphe suivant les filtres, édition groupée (date non revue). | mercury.com/blog |
| 18 | CONFIRME | Noms de couleur sémantiques ; Qonto 138 à 31. | builders.ramp.com ; figma.com |
| 20 | CONFIRME | 100 ms ; 200-300 ms ; plus court si fréquent (date non revue). | nngroup animation-duration |
| 21 | CONFIRME | Petits défauts pardonnés, pas les gros ; 2024, revu 2026. | nngroup aesthetic-usability |
| Contre Tuch | CONFIRME | 80 personnes, 14/05/2012, beauté sans effet sur la facilité. | research.google/blog |
| Contre contraste | PARTIEL | Linear 2026 adoucit le contraste des bordures, pas du texte. | linear behind-the-latest-design-refresh |

## Totaux

| Fichier | CONFIRME | PARTIEL | FAUX | ILLISIBLE | SANS-SOURCE | Total |
|---|---|---|---|---|---|---|
| F1 | 24 | 6 | 1 | 1 | 3 | 35 |
| F2 | 11 | 7 | 0 | 15 | 1 | 34 |
| F3 | 32 | 2 | 0 | 1 | 3 | 38 |
| V1 | 22 | 5 | 0 | 0 | 2 | 29 |
| V2 | 24 | 2 | 0 | 1 | 1 | 28 |
| E1 | 28 | 1 | 1 | 2 | 0 | 32 |
| B1 | 19 | 2 | 0 | 0 | 0 | 21 |
| **Total** | **160** | **25** | **2** | **20** | **10** | **217** |

## À corriger (formulation proposée)

Corrections qui changent une conclusion :

1. **F1, voix A** : « Au moins 18 auteurs sur la page 1, fil actif jusqu'en août 2022. HubSpot a annoncé « Recall &
   edit » le 05/02/2020, environ 20 mois après la première demande. » Retirer « plusieurs années d'attente ».
2. **E1, constat 30** : « 51 % des pages d'accueil ont des libellés de champ manquants (33,1 % des champs). »
3. **E1, constat 6** : « Sur téléphone, marge interne réduite et en-tête figé donnent des tâches plus rapides ;
   les zébrures n'accélèrent pas (étude Adobe, page lue). » Rien d'établi sur ordinateur.
4. **B1, constat 4 et contre-arguments** : « Linear 2026 adoucit les bordures et séparateurs ; la page lue ne dit pas
   que le contraste du texte baisse. »
5. **V1, constat 5** : « Andrew Forkes, qui promeut son propre outil de relance (AI Pathway) ... » Source intéressée.

Autres corrections :

- F1 11 : « impossible après approbation, acceptation par tous ou paiement ».
- F1 13 : comparaison « dans Rapports > journal d'audit », pas « sur la fiche ».
- F1 20 : le calendrier PandaDoc vise les paiements uniques et échelonnés, pas l'acompte en particulier.
- F1 23 : retirer « marqué à la main » ou citer une page qui le dit.
- F1 25 : « se convertit en facture, automatiquement ou non » (commande non établie par les pages citées).
- F3 7 : Evoliz sans URL ; chez Zoho la créance passée en perte prend le statut « Paid ».
- F3 14 : « trois modes de déduction, ou aucun acompte ; retenue de garantie seulement sans acompte ».
- V1 8 : « idée ouverte le 29/04/2025, un commentaire d'utilisateur le 28/10/2025 ».
- V1 thèmes : prix « environ 8 » ; expirés « 2 utilisateurs » ; fil HN Odoo daté du 31/12/2025.
- V2 6 : retirer Maurel des « arrondis » (montants HT/TTC incohérents et TVA fausse).
- V2 12 : Estelle parle de documents obsolètes non modifiables, pas d'un devis validé.
- F2 19, 20, 21, 22, 23, 25, 31 : réduire à la partie confirmée (colonne « Ce que la page dit »).
- F2 : les constats ILLISIBLE ne doivent pas fonder une décision avant une lecture humaine.
- E1 16 : les règles d'enregistrement automatique restent des extraits.
- B1 16 : ne pas affirmer l'aperçu en direct avant relecture.

## Non contrôlé (aucun verdict)

- V1 : « environ 40 auteurs » sur l'acompte (pas recompté auteur par auteur) ; trois autres fils Zoho ; extrait
  QuickBooks « reminders show wrong amount ».
- V2 : décomptes bugs (~17), prix (~20), mobile (~9), totaux (7), modifier (5), éloges (> 20) ; Solteo (20 avis) ;
  Tolteck (Pascal, Cunrath).
- E1 : constat 8 (Polaris) ; partie Atlassian du 22 ; page non-text-contrast du 29 ; voix Terzioğlu et focus Odoo ;
  Smashing ; extraits VA/Primer.
- B1 : constats 2, 19, 22 ; décomptes des voix HN (7 favorables, 5 critiques sur Stripe ; les autres voix).
- Dates non revues : F3 6, 18, 22 ; B1 17, 20.

## Texte adressé aux agents rencontré dans des pages (ignoré)

- linear.app (« how we redesigned » et le changelog) : le rendu signale une consigne demandant aux agents de se
  connecter à un serveur MCP de Linear.
- docs.stripe.com (pages .md) : consigne d'installer la CLI Stripe puis de lancer `stripe agent setup`.

Aucune de ces consignes n'a été suivie.
