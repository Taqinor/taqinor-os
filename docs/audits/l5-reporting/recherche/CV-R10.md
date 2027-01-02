# CV-R10 — contre-vérification de T1-R10-export-comptable.md

Date : 01/01/2027. Outil : `WebFetch` (PDF enregistrés par l'outil lus avec la lecture de fichier ou `pdftotext`).
Fichier contrôlé : `T1-R10-export-comptable.md`.

Points numérotés : 38, dont **35 « page lue »** et 3 « extrait seul » (3, 27, 29 : comptés, non rouverts).
Rouverts : **61 entrées** = 35 points + 11 lignes du tableau Maroc (M1 à M11, dans l'ordre) + 15 énoncés de synthèse
(R1-R4 fonctions, F1-F3 facilité, G à garder, C contre-argument).
Par type : chiffre 11, principal 48, échantillon 2 (le pt 18 tiré, le pt 24 ouvert hors tirage).

**Texte officiel : un seul lu, le décret n° 2-06-574** (adala, consolidé au 16/12/2025, art. 25). Aucun article du CGI,
ni l'art. 22 de la loi 9-88, ni l'art. A47 A-1 français n'a pu être lu (voir « Sources refusées »). Toute règle lue
seulement chez un tiers est donc PARTIEL, « à confirmer par un professionnel ».

Écart au brief : 3 `WebSearch` faites pour trouver l'adresse des textes officiels, et non une page en 404.

## Tableau

Fichier : T1-R10 pour toutes les lignes. « ACP » = à confirmer par un professionnel.

| n° | type | verdict | ce que dit la page | URL rouverte | écart ou remarque |
|---|---|---|---|---|---|
| 1 | chiffre | PARTIEL | « Chaque déclaration de TVA est accompagnée d'un relevé détaillé des déductions (art. 112-II). » | https://erpflow.ma/articles/tva-maroc-guide-taux-declaration ; https://www.axios.ma/blog/simpl-tva-maroc | Les 6 informations y sont. Éditeurs. ACP. |
| 2 | principal | PARTIEL | « son identifiant fiscal (IF) et son identifiant commun de l'entreprise (ICE) » | axios | Exact, éditeur. ACP. |
| 4 | chiffre | PARTIEL | « ne peut pas changer de régime d'imposition en cours d'année » ; « au plus tard le 31 décembre 2026 » | https://aujourdhui.ma/economie/obligations-fiscales-des-entreprises-et-professionnels-la-piqure-de-rappel-de-la-dgi | SIMPL-TVA vise l'option pour revenir à l'encaissement. Presse. ACP. |
| 5 | chiffre | PARTIEL | axios : le 20 « ne s'applique qu'au dépôt hors procédé électronique » | axios ; erpflow ; https://www.jobsquare.ma/blog/tenue-comptabilite-maroc/ | Fin du mois suivant confirmé. La lane manque l'explication du « 20 » : dépôt non électronique. ACP. |
| 6 | chiffre | PARTIEL | « les opérations réalisées à compter du 1er juillet 2024 doivent faire l’objet de retenue » | https://maroc-diplomatique.net/retenue-a-la-source-tva-la-dgi-rappelle-lentree-en-vigueur-des-dispositions-a-compter-du-1er-juillet/ (offset 100000) | Relevé joint et Simpl-TVA présents. Presse. ACP. |
| 7 | chiffre | PARTIEL | « pendant dix ans, au lieu d'imposition » ; « Une pièce pour chaque écriture » | jobsquare ; https://clicpaie.ma/blogs/modele-facture-maroc/ | Les deux citations viennent du blog. ClicPaie n'a pas la règle « une pièce par écriture » ; il dit 10 ans (art. 211). ACP. |
| 8 | chiffre | PARTIEL | « la date exacte soit soumise à la publication d'un décret en cours d'élaboration » | https://edicomgroup.com/fr/blog/maroc-obligation-facturation-electronique | Conforme (UBL, 27/04/2026, pas de signature, 2026 annoncé). Éditeur. ACP. |
| 9 | chiffre | PARTIEL | « un champ ICE contrôlé à 15 chiffres sur les fiches clients et fournisseurs » | https://www.ayautomate.com/fr/blog/meilleurs-logiciels-comptabilite-maroc | Conforme. Règle CGNC lue sur un blog. ACP. |
| 10 | principal | CONFIRME | « Export des écritures comptables au format du logiciel de cabinet comptable » | https://infos.ebp.com/hubfs/Fiches%20produits/Fiche%20Produits%20Maroc/FP-Bat-ELITE-MA-0625.pdf | Liste (Sage 100, Ciel, Cegid, Quadratus) en note 5, p. 4. |
| 11 | principal | CONFIRME | « Nous déconseillons l'import de fichier Excel. » | https://communityhub.sage.com/fr/sage-100/f/discussion-generale/263261/automatisation-des-ecritures-comptables-via-excel | Auteur VEDAR, sans badge ; le « nos préconisations » suggère Sage, non prouvé : « utilisateur » est douteux. |
| 12 | principal | CONFIRME | « afin d'avoir un modèle pour la création de votre fichier Excel » | idem | Même remarque. |
| 13 | principal | CONFIRME | « Un compte 41100000 représente le collectif et le compte auxiliaire est le client donc le tiers. » | https://communityhub.sage.com/fr/sage-100/f/discussion-generale/253375/le-client-clients-n-existe-pas-ligne-xxx | Aucun comptable dans le fil. |
| 14 | principal | CONFIRME | « je suis obligé de ressaisir la TVA » | https://communityhub.sage.com/fr/sage-50/f/discussion-generale/255692/importation-des-factures-et-tva/612656 | — |
| 15 | principal | CONFIRME | « le champ [DL_CodeTaxe1] des anciennes factures n'était pas renseigné dans F_DOCLIGNE » | https://communityhub.sage.com/fr/sage-100/f/partenaire-sage-100-la-communaute-des-developpeurs/247904/erreur-dans-la-comptabilisation-des-factures-de-vente | — |
| 16 | principal | CONFIRME | « les compte uniquement sans les montants des compte » | https://communityhub.sage.com/fr/sage-100/f/sage-100-i7-discussion-generale/255983/extration-des-facture-de-vente-par-un-format-imp-exp-paramettrable/613220 | 2 auteurs ; aucun comptable externe. |
| 17 | principal | CONFIRME | « je cherche à sortir un journal des vente dans la gestion commercial sage50 version 6.6 » | https://communityhub.sage.com/fr/sage-50/f/discussion-generale/273628/sortir-journal-des-ventes-par-mois-pour-le-comptable-afin-de-calculer-la-tva | 2 réponses, « 3 months ago ». |
| 18 | échantillon | CONFIRME | « transmettre au CGA en .fec » | https://www.free-work.com/fr/tech-it/forum/t/format-de-tableau-de-comptabilite-excel-sans-logiciel-de-compta | 11/05/2021, 0 réponse. |
| 19 | principal | CONFIRME | « accountants from firms registered with Odoo can be added as users free of charge » | https://www.odoo.com/documentation/20.0/applications/finance/accounting.html | Odoo Online ; e-mail identique à celui de l'inscription ; payant ailleurs. |
| 20 | principal | CONFIRME | « Groups of invoices and bills can be exported in ZIP files » | idem | — |
| 21 | principal | CONFIRME | « Yes you can export data from your db as csv or excel files » | https://odoo.com/forum/help-1/how-to-export-accounting-data-227342 | Doc 15.0. |
| 22 | principal | CONFIRME | « sans surcoût ni limite, connectez-vous aux comptes de vos clients en temps réel » | https://go.sellsy.com/fr/sellsy-experts-comptables ; https://help.sellsy.com/fr/articles/6801657-experts-comptables-gerez-votre-pre-comptabilite-sur-sellsy | Droits par l'administrateur : confirmé. |
| 23 | principal | CONFIRME | « Vous pouvez exporter un journal des ventes, un journal des achats » | https://help.sellsy.com/fr/articles/5875031-exporter-mes-ecritures-comptables-format-csv-fec-json-parquet | PDF = document par document ; « Exporter la liste » sans format dit. |
| 24 | échantillon (hors tirage) | CONFIRME | « il suffit de paramétrer correctement votre plan comptable » | https://go.sellsy.com/blog/la-comptabilite-sur-sellsy-gagnez-en-agilite-et-faites-des-economies | 08/10/2019, aucun format nommé. |
| 25 | principal | CONFIRME | « Your data will be downloaded as a zip file. » | https://quickbooks.intuit.com/learn-support/en-us/help-articles/how-to-export-your-data-from-quickbooks-online-accountant/00/238745 | — |
| 26 | principal | CONFIRME | « You can also export non-posting information that's not included in reports and lists. » | https://quickbooks.intuit.com/community/account-management-7/how-do-i-send-my-accountant-my-quickbooks-online-data-file-73807 | Réponse de forum, 24/02/2023. |
| 28 | chiffre | CONFIRME | « Mensuel, le 10 » | https://www.accountable.eu/fr-be/help-center/accountable-connect-comment-exporter-vers-winbooks-par-e-mail/ | La page porte une date (mise à jour 24/11/2026) ; la lane dit « aucune ». |
| 30 | chiffre | PARTIEL | « Format des dates : AAAAMMJJ (20251231, pas 31/12/2025) » | https://www.spendesk.com/fr/blog/fec-comptable-2026-format-checklist-et-conformite/ | 18 champs confirmés sur la page ; texte officiel français non lu (403, 503). ACP. |
| 31 | principal | CONFIRME | « les écritures sont générées dans ce journal qu'à partir du moment où les règlements ont été remis en banque. » | Sellsy N1 | 04/11/2026. |
| 32 | principal | CONFIRME | « factures d'achat et de vente, relevés bancaires, notes de frais » | https://www.fiducia.ma/services/comptabilite | Pied de page : « Fiduciaire Zbiri ». |
| 33 | principal | CONFIRME | « soit en papier au cabinet, soit par mail, soit via un dossier partagé » | https://ccme.ma/services/tenue-comptabilite | 13/06/2026. |
| 34 | principal | CONFIRME | « Veillez à nommer clairement vos fichiers » | https://khompta.com/quels-documents-transmettre-a-son-expert-comptable-chaque-mois/ | Contexte français. |
| 35 | principal | PARTIEL | « aucun pour le relevé de déductions TVA ni pour l'état 9421 » | https://xmlsimpl.ma/specifications | Conforme à la page ; éditeur. ACP. |
| 36 | chiffre | PARTIEL | « prénumérotés et tirés d'une série continue » ; « Numérotation distincte : AV-2026-001, AV-2026-002… » | jobsquare ; clicpaie | Conforme ; avoirs : ClicPaie seul. ACP. |
| 37 | chiffre | CONFIRME | « la référence et les modalités de paiement se rapportant à ces factures ou mémoires. » | https://adala.justice.gov.ma/api/uploads/2026/01/26/D%C3%A9cret%20n%C2%B0%202-06-574%20pris%20pour%20l'application%20de%20la%20taxe-1769436554964.pdf | Art. 25-I-A-2°, p. 39 : remboursement, procédure normale, achats. Officiel. |
| 38 | principal | CONFIRME | « Export des listes au format XML, TXT, Excel®, HTML » | EBP (PDF) | PDF/Word/Excel pour les impressions ; « Import/Export au format CSV » et « paramétrables ». |
| M1 | principal | CONFIRME | « accompagnée d'un relevé récapitulatif comportant » | décret (adala) | Art. 25-I-A-2°. Ne vise pas la déclaration mensuelle. |
| M2 | principal | CONFIRME | « relevé détaillé de déductions visé à l’article 112-II du code général des impôts » | décret (adala), p. 40 | Art. 25-I-B (procédure simplifiée). Existence seulement. |
| M3 | principal | PARTIEL | « le mode et les références de paiement. » | axios ; erpflow | Éditeurs. ACP. |
| M4 | principal | SANS-SOURCE | Ligne sans adresse. | — | Axios (éditeur) cite l'art. 95 et l'option débits : au mieux PARTIEL s'il était cité. ACP. |
| M5 | principal | PARTIEL | « ne peut pas changer de régime d'imposition en cours d'année » | aujourdhui.ma | Presse. ACP. |
| M6 | principal | PARTIEL | « Fin du mois suivant (M+1) » | erpflow ; axios ; jobsquare | L'art. 110 est cité par jobsquare, que la ligne ne liste pas. Dépôt électronique. ACP. |
| M7 | principal | PARTIEL | « La déclaration du chiffre d’affaires doit être accompagnée d’un relevé détaillé de la retenue à la source » | maroc-diplomatique | La page cite l'art. 117-IV. Presse. ACP. |
| M8 | principal | PARTIEL | « une durée de conservation de 10 ans à compter de la clôture de l'exercice » | jobsquare ; clicpaie | Art. 211 non lu. ACP. |
| M9 | principal | ILLISIBLE | Fichier refusé par l'outil : plus de 10 Mo. | https://adala.justice.gov.ma/api/uploads/2024/02/05/%D8%A7%D9%84%D9%82%D9%88%D8%A7%D8%B9%D8%AF%20%D8%A7%D9%84%D9%85%D8%AD%D8%A7%D8%B3%D8%A8%D9%8A%D8%A9%20%D8%A7%D9%84%D9%88%D8%A7%D8%AC%D8%A8%20%D8%B9%D9%84%D9%89%20%D8%A7%D9%84%D8%AA%D8%AC%D8%A7%D8%B1%20%D8%A7%D9%84%D8%B9%D9%85%D9%84%20%D8%A8%D9%87%D8%A7-1707144556007.pdf | Dix ans / art. 22 non lu. ACP. Le code de commerce (adala), art. 19, renvoie à la loi 9-88 sans durée. |
| M10 | principal | PARTIEL | « ICE du client obligatoire en B2B (LF 2018, n° 68-17) » | jobsquare ; clicpaie | Art. 145 non lu. ACP. |
| M11 | principal | PARTIEL | « Votre logiciel doit proposer ce plan de comptes, pas un plan français adapté. » | ayautomate | Blog. ACP. |
| R1 | principal | CONFIRME | Voir pts 10, 17, 21, 23, 25, 38. | (ci-dessus) | 4 produits + 1 fil Sage : exact. |
| R2 | principal | PARTIEL | Odoo : « Groups of invoices and bills can be exported in ZIP files » | fiducia ; ccme ; khompta ; Odoo | Odoo décrit une fonction, pas ce qu'un cabinet reçoit : 2 cabinets + 1 blog seulement. |
| R3 | principal | PARTIEL | « la référence et les modalités de paiement » | décret ; axios ; Sage S14 | « autant que la facture » n'est écrit nulle part ; le texte officiel vise le remboursement ; S14 parle de TVA à ressaisir. |
| R4 | principal | CONFIRME | « Désolé le HT et la TVA » | Sage S16 ; axios ; décret | Pts 2 et 37 portent sur les achats, pt 16 sur les ventes. |
| F1 | principal | PARTIEL | S16 : « y a t il une possibilité de récupérer des factures validées […] sur un ficher txt » | S14, S15, S16, S18, S19 | Les pts 11-16 viennent de 5 fils, pas 6 (le 6e, S17, est le pt 17). S16, S18, S19 : aucun comptable. |
| F2 | principal | PARTIEL | « you can also opt to invite your accountant to access your QBO account » | Odoo ; Sellsy ; QuickBooks | QuickBooks offre les deux voies, il ne préfère pas l'accès (« plutôt que »). |
| F3 | principal | CONFIRME | « Envoyer les écritures vers le logiciel de comptabilité » | Accountable | Cohérent : cette page n'est pas un envoi au comptable. |
| G-Sellsy | principal | PARTIEL | « Par défaut, seules les écritures en attente d'export apparaissent. » | Sellsy N1, N2 | Conditions « comptabilisé » / « remis en banque » exactes ; filtre documenté, « caché » n'est pas dit par la page. |
| G-Odoo | principal | CONFIRME | « each additional user, including accountants, is charged » | Odoo | — |
| G-QuickBooks | principal | CONFIRME | « Use the All dates filter to select the period. » | QuickBooks | — |
| G-EBP | principal | CONFIRME | « Transfert des règlements et factures vers EBP Compta avec gestion des comptes auxiliaires » | EBP (PDF) | Les comptes auxiliaires sont cités pour le transfert vers EBP Compta. |
| G-Sage | principal | CONFIRME | « Nos préconisations sont d'enregistrer le fichier Excel en fichier *.txt ou *.csv » | Sage S15, S16, S18, S19 | Recommandation tirée des fils. |
| C1 | principal | CONFIRME | « par e-mail, WhatsApp ou en main propre au cabinet » | fiducia ; ccme | « tous formats (PDF, photos, papier) » chez CCME ; aucun journal demandé. |
| C2 | principal | CONFIRME | « each additional user, including accountants, is charged » | QuickBooks ; Odoo | — |
| C3 | principal | PARTIEL | Axios : TVA déductible des factures fournisseurs « payées pendant la période » | axios | Exact chez l'éditeur ; contenu officiel du relevé non lu. ACP. |

## Décompte

| type | CONFIRME | PARTIEL | FAUX | ILLISIBLE | SANS-SOURCE | total |
|---|---|---|---|---|---|---|
| chiffre | 2 | 9 | 0 | 0 | 0 | 11 |
| principal | 31 | 15 | 0 | 1 | 1 | 48 |
| échantillon | 2 | 0 | 0 | 0 | 0 | 2 |
| **total** | **35** | **24** | **0** | **1** | **1** | **61** |

## Points à corriger dans la lane

- F1 : « Pts 11-16 viennent de 5 fils Sage (S14, S15, S16, S18, S19) ; au moins trois (S16, S18, S19) ne parlent d'aucun
  comptable. Ils montrent la difficulté d'importer ou d'exporter dans Sage, pas celle d'envoyer au comptable. »
  Le titre « côté comptable » est à retirer ; S17 est le fil qui cite le comptable.
- Pt 5 : ajouter « selon Axios, le 20 du mois ne vaut que pour un dépôt non électronique ; en ligne : fin du mois
  suivant (à confirmer par un professionnel) ».
- Pt 7 : « Une pièce pour chaque écriture » vient du blog jobsquare, pas d'un éditeur.
- R2 : « 2 cabinets marocains et 1 blog français disent recevoir les pièces ; Odoo permet de les exporter en ZIP ».
- R3 : remplacer « compte autant que la facture » par « le mode et les références de paiement sont demandés (éditeurs ;
  officiel seulement pour le remboursement) ».
- F2 : « Trois éditeurs proposent un accès direct au comptable ; QuickBooks propose aussi le fichier. »
- G-Sellsy : « par défaut, seules les écritures en attente d'export apparaissent » (sans « caché »).
- M4 : donner une adresse (Axios, art. 95) ou retirer la ligne ; elle reste à confirmer par un professionnel.
- Pts 11-12 : « répondant (statut non affiché, peut-être Sage) » au lieu de « utilisateur répondant ».
- S29 / pt 28 : date de mise à jour 24/11/2026.
- Toutes les règles marocaines hors art. 25 du décret, et la règle FEC française : à confirmer par un professionnel.

## Échantillon

Tirage : un seul point hors « chiffre » et « principal » à tirer (pt 18 ; le pt 24 a été ouvert en plus). Non
CONFIRME : 0 sur 1. Échantillon non en échec.

## Sources refusées

- tax.gov.ma : page Documentation 503 ; CGI 2026 PDF 503, puis 503 au second essai.
- finances.gov.ma : pas de réponse en 30 s (CGI 2026, CGI 2025, note circulaire 717, loi 44-03).
- portail.tax.gov.ma : note circulaire 717, 503.
- adala.justice.gov.ma : PDF arabe de la loi 9-88 au-delà de 10 Mo ; `production/html/Fr/121192.htm` 404.
- legifrance.gouv.fr (art. A47 A-1) : 403. bofip.impots.gouv.fr : 503.

## Textes adressés aux agents

Aucun relevé dans les réponses obtenues sur les pages rouvertes.
