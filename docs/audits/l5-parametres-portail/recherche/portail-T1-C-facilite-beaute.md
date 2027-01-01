# Portail client, tour 1, lane C-facilite-beaute (recherche web, lue le 01/01/2027)

Question : qu'est-ce qui rend un espace client facile et beau sur un téléphone ?

Méthode : 26 recherches (mode standard), 33 pages lues avec WebFetch (chacune résumée par le petit modèle de l'outil, pas lue en texte brut sauf les pages Apple et Stripe, rendues en entier). Aucune capture d'écran n'a été regardée.
Citations : la règle de droit d'auteur de la session limite les citations littérales ; les points sont donc reformulés, pas cités. Le recontrôle doit rouvrir l'URL. C'est un écart au format du brief.

## Sources ouvertes

1. https://developer.apple.com/design/human-interface-guidelines/right-to-left.md
2. https://m1.material.io/usability/bidirectionality.html (ancienne version de Material)
3. https://design-system.service.gov.uk/components/task-list
4. https://www.w3.org/WAI/WCAG22/Understanding/accessible-authentication-minimum.html
5. https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
6. https://help.getjobber.com/en/articles/what-do-your-clients-see-in-client-hub/
7. https://help.getjobber.com/hc/en-us/articles/115009571307
8. https://help.housecallpro.com/en/articles/8474580-customer-guide-to-the-portal
9. https://www.nngroup.com/articles/status-tracker-progress-update/
10. https://baymard.com/research-articles/integrate-tracking-info
11. https://doc.wikimedia.org/codex/latest/style-guide/bidirectionality.html
12. https://www.nngroup.com/articles/avoid-pdf-for-on-screen-reading/
13. https://design-system.service.gov.uk/patterns/confirm-a-phone-number/
14. https://web.dev/articles/sms-otp-form
15. https://www.trade.gov/country-commercial-guides/morocco-ecommerce
16. https://docs.stripe.com/invoicing/bank-transfer
17. https://developer.apple.com/videos/play/wwdc2022/10034/ (transcription résumée)
18. https://www.nngroup.com/articles/hamburger-menus/
19. https://www.nngroup.com/articles/f-shaped-pattern-reading-web-content/
20. https://www.solarpowerworldonline.com/2022/05/4-ways-grow-solar-business-with-better-customer-service/ (rien sur les portails)
21. https://developer.apple.com/design/human-interface-guidelines/entering-data.md
22. https://help.getjobber.com/hc/en-us/articles/115012715008
23. https://www.w3.org/International/articles/inline-bidi-markup/
24. https://www.w3.org/TR/alreq/ (lue jusqu'au caractère 100 000 sur 138 010)
25. https://design-system.service.gov.uk/patterns/question-pages/
26. https://design-system.service.gov.uk/patterns/check-answers/
27. https://www.nngroup.com/articles/mobile-tables/
28. https://community.auth0.com/t/passwordless-login-breaks-for-many-users-on-corporate-e-mail-domains/56821
29. https://hoppi164.github.io/blog/problems-with-passwordless-login
30. https://docs.stripe.com/invoicing/hosted-invoice-page.md
31. https://developers.facebook.com/docs/whatsapp/business-management-api/authentication-templates
32. https://www.w3.org/WAI/WCAG22/Understanding/redundant-entry.html
33. https://www.nngroup.com/articles/progress-indicators/

## Sources refusées

Refus (403), non contournés :
- moroccoworldnews.com. Écart à signaler : après le refus d'un premier article (2026/10), la lane a demandé un second article du même site (2026/03), refusé aussi. Aucun autre essai.
- telquel.ma
- helpx.adobe.com
- help.aurorasolar.com

Non obtenues (404 ou nom de domaine non résolu depuis ce poste), donc rien n'en est tiré comme page lue :
- 404 : deux articles d'aide Freedom Forever (intercom.help), help.getjobber.com/hc/en-us/articles/115009380727, baymard.com/research-articles/mobile-checkout-forms
- DNS : designnotes.blog.gov.uk, hodigital.blog.gov.uk, www.docusign.com, firefox-source-docs.mozilla.org, www.usenix.org, www.powerhrg.com

## Points de donnée

| n° | axe | produit / source | ce qui est dit (reformulé) | rôle de l'auteur | URL | date | lu |
|---|---|---|---|---|---|---|---|
| 1 | S | WCAG 2.2, 3.3.8 (AA) | Une connexion ne doit pas imposer de mémoriser ou recopier sans alternative ; le lien par e-mail est une technique suffisante ; ne pas bloquer le collage ni le remplissage automatique ; un code à recopier à la main ne convient pas. | norme | https://www.w3.org/WAI/WCAG22/Understanding/accessible-authentication-minimum.html | non relevée | page lue |
| 2 | S | Housecall Pro, portail client | Entrée par lien reçu par e-mail, sans identifiant ni mot de passe ; lien valable 7 jours ; ouvert après, un nouveau part tout seul. | éditeur (aide) | https://help.housecallpro.com/en/articles/8474580-customer-guide-to-the-portal | 16/07/2026 | page lue |
| 3 | S | Jobber client hub | Sans mot de passe, lien par e-mail ou SMS, le même lien accompagne chaque devis et facture ; après plus de 14 jours sans envoi, l'e-mail ou les 4 derniers chiffres du téléphone peuvent être demandés. | éditeur (aide) | https://help.getjobber.com/en/articles/what-do-your-clients-see-in-client-hub/ | non relevée | page lue |
| 4 | S | Jobber (à éviter) | Les liens ne peuvent être ni désactivés ni régénérés, et toute personne qui a le lien voit tout. | éditeur (aide) | https://help.getjobber.com/hc/en-us/articles/115009571307 et page du n° 3 | non relevée | page lue |
| 5 | S | GOV.UK, confirmation d'un numéro | Code à 5 chiffres par SMS, 15 minutes pour le saisir ; accepter espaces et tirets ; ralentir après 10 essais faux. | système de design public | https://design-system.service.gov.uk/patterns/confirm-a-phone-number/ | non relevée | page lue |
| 6 | S | web.dev, saisie d'un code | Champ texte avec clavier numérique et autocomplete « one-time-code » pour que le téléphone propose le code ; pas de type number ; la saisie manuelle reste possible. | documentation technique | https://web.dev/articles/sms-otp-form | non relevée | page lue |
| 7 | S | WhatsApp, modèles d'authentification | Bouton « copier le code » partout ; remplissage en un toucher sur Android avec application intégrée ; suggestion au clavier sur iOS 26 et plus ; dire à l'avance que le code arrive sur WhatsApp. | éditeur (documentation) | https://developers.facebook.com/docs/whatsapp/business-management-api/authentication-templates | non relevée | page lue |
| 8 | S | Forum Auth0 | Sur des messageries d'entreprise, le lien magique échoue ; cause supposée (antivirus qui suit le lien avant la personne), non prouvée. 1 signalement, 1 réponse de l'éditeur : anecdote. | utilisateur développeur | https://community.auth0.com/t/passwordless-login-breaks-for-many-users-on-corporate-e-mail-domains/56821 | 26-27/01/2021 | page lue |
| 9 | S | WCAG 2.2, 3.3.7 (A) | Ne pas redemander dans le même parcours une information déjà donnée : la préremplir ou la proposer. | norme | https://www.w3.org/WAI/WCAG22/Understanding/redundant-entry.html | non relevée | page lue |
| 10 | S | Apple, saisie de données | Récupérer ce que le système sait déjà, préremplir, proposer des choix plutôt que de la frappe, valider au fil de la saisie. | système de design | https://developer.apple.com/design/human-interface-guidelines/entering-data.md | 21/06/2023 | page lue |
| 11 | S | WCAG 2.2, 2.5.8 (AA) | Cible tactile d'au moins 24 × 24 px CSS, sauf exceptions (dont l'espacement). | norme | https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html | non relevée | page lue |
| 12 | S | NN/g, navigation cachée | 179 participants, 6 sites, étude de 12/2015 : sur mobile, la navigation cachée est utilisée dans 57 % des cas contre 86 % pour la navigation partiellement visible ; tâches 15 % plus longues ; découvrabilité en baisse de plus de 20 %. Porte sur le menu caché, pas sur une barre d'onglets qui défile. | cabinet de recherche | https://www.nngroup.com/articles/hamburger-menus/ | 26/06/2016 | page lue |
| 13 | S | NN/g, suivi d'état | Dernière nouvelle en tête ; langage simple sans jargon ; historique daté ; prévenir (pas seulement afficher) ; lien de chaque message vers l'élément précis sans reconnexion ; si les étapes sont saisies à la main et peu fiables, ne pas promettre un suivi. | cabinet de recherche (recommandations, sans chiffres) | https://www.nngroup.com/articles/status-tracker-progress-update/ | 03/02/2019 | page lue |
| 14 | S | NN/g, même article | Un suivi sans notification peut pousser à vérifier sans cesse et inquiéter. | cabinet de recherche | https://www.nngroup.com/articles/status-tracker-progress-update/ | 03/02/2019 | résumé (la page lue ne l'a pas restitué) |
| 15 | S | Baymard, suivi de commande | 50 % des répondants classent le suivi comme fonction de compte en libre-service la plus importante ; 25 % des sites testés n'affichent pas de façon fiable une date prévue. Commerce en ligne, pas chantier. | cabinet de recherche | https://baymard.com/research-articles/integrate-tracking-info | 02/04/2019, mis à jour 05/05/2026 | page lue |
| 16 | S | GOV.UK, liste de tâches | Toute la ligne est cliquable ; les statuts ont été rendus moins semblables à des boutons parce que des personnes les touchaient ; les majuscules rendaient les tâches restantes plus dures à repérer. | système de design public (recherche utilisateur, sans effectif) | https://design-system.service.gov.uk/components/task-list | non relevée | page lue |
| 17 | S | NN/g, attente | Indicateur au-delà d'environ 1 s ; roue pour 2 à 10 s avec un texte ; au-delà de 10 s, pourcentage ou étapes et estimation. | cabinet de recherche | https://www.nngroup.com/articles/progress-indicators/ | non relevée | page lue |
| 18 | S | NN/g, PDF | Le PDF se lit mal à l'écran, surtout au téléphone ; si un PDF est nécessaire, le précéder d'une page web qui résume, avec un lien qui dit pages et poids. | cabinet de recherche | https://www.nngroup.com/articles/avoid-pdf-for-on-screen-reading/ | 28/06/2020 | page lue |
| 19 | S | Jobber, approbation d'un devis | Ouvrir depuis l'e-mail ou le SMS, « Approuver » (ou « Approuver et payer l'acompte »), dessiner ou taper son nom ; « Demander des modifications » à côté (le devis disparaît alors jusqu'à correction). | éditeur (aide) | https://help.getjobber.com/hc/en-us/articles/115012715008 | non relevée | page lue |
| 20 | S | GOV.UK, vérifier avant d'envoyer | Récapitulatif juste avant la confirmation, lien de modification par bloc qui ramène au récapitulatif, déclaration placée au-dessus du bouton, libellé de bouton qui dit l'action. | système de design public | https://design-system.service.gov.uk/patterns/check-answers/ | non relevée | page lue |
| 21 | S | GOV.UK, une question par page | Commencer par une question par page, avec un lien Retour ; éviter les barres de progression qui tiennent mal sur petit écran. | système de design public | https://design-system.service.gov.uk/patterns/question-pages/ | non relevée | page lue |
| 22 | S | Stripe, page de facture hébergée | Une page par facture : détail, montant, état, moyens de paiement, PDF facture et reçu ; couleur et icône de la société ; paiement partiel possible. | éditeur (documentation) | https://docs.stripe.com/invoicing/hosted-invoice-page.md | non relevée | page lue |
| 23 | S | Stripe, lien expiré | Lien expiré 30 jours après l'échéance (120 jours au plus) ; page de secours où la personne saisit son e-mail pour recevoir un lien neuf. | éditeur (documentation) | https://docs.stripe.com/invoicing/hosted-invoice-page.md | non relevée | page lue |
| 24 | S | Stripe, virement | Les instructions de virement sont sur la page de la facture, avec numéro de compte propre au client et rapprochement automatique (référence puis montant). Service non établi pour le Maroc. | éditeur (documentation) | https://docs.stripe.com/invoicing/bank-transfer | non relevée | page lue |
| 25 | S | NN/g, tableaux sur mobile | Colonnes lisibles sans zoom ; en-têtes et première colonne fixes ; défilement horizontal signalé ; accordéons pour grouper. | cabinet de recherche | https://www.nngroup.com/articles/mobile-tables/ | 17/09/2017 | page lue |
| 26 | S, B | Apple, droite à gauche | Inverser la mise en page, les barres de progression, les curseurs et les boutons précédent/suivant ; ne pas inverser les chiffres d'un nombre (téléphone, carte), ni logos, coches, photos. | système de design | https://developer.apple.com/design/human-interface-guidelines/right-to-left.md | copyright 2026 | page lue |
| 27 | B | Apple, typographie arabe | Un paragraphe de 3 lignes ou plus s'aligne selon sa langue ; agrandir l'arabe quand il côtoie du latin (environ 10 % ou 2 points) ; pas d'interlettrage ; prévoir de la hauteur pour les signes. | système de design | pages 1 et 17 ci-dessus | 2022 (vidéo) | page lue |
| 28 | S | Apple (vidéo arabe) et W3C alreq | Au Maroc, en Algérie et en Tunisie on emploie les chiffres 0-9, pas les chiffres arabes orientaux. Deux sources indépendantes. | système de design et norme | https://developer.apple.com/videos/play/wwdc2022/10034/ et https://www.w3.org/TR/alreq/ | 2022 ; non relevée | page lue |
| 29 | S | W3C alreq | Dans les régions occidentales, la virgule est souvent le séparateur décimal et le point celui des milliers (peut varier). | norme | https://www.w3.org/TR/alreq/ | non relevée | page lue |
| 30 | S | W3C, texte bidirectionnel | Isoler les numéros de téléphone (dir="ltr") et les noms ou valeurs venus des données (balise bdi), sinon l'ordre d'affichage se dérègle. | norme | https://www.w3.org/International/articles/inline-bidi-markup/ | non relevée | page lue |
| 31 | S, B | Wikimedia Codex | Miroir pour navigation, boutons, curseurs, bascules, pagination ; pas pour URL, e-mails, téléphones, codes postaux, symboles monétaires, éléments liés au temps. | système de design | https://doc.wikimedia.org/codex/latest/style-guide/bidirectionality.html | non relevée | page lue |
| 32 | B | Material (v1) | Barre de progression remplie de droite à gauche ; commandes et barre de lecture média laissées de gauche à droite ; graphiques non inversés. | système de design (ancien) | https://m1.material.io/usability/bidirectionality.html | non relevée | page lue |
| 33 | S | NN/g, oculométrie | Les lecteurs arabes balaient en F inversé ; le F persiste sur téléphone. | cabinet de recherche | https://www.nngroup.com/articles/f-shaped-pattern-reading-web-content/ | non relevée | page lue |
| 34 | S | Guide commercial US, Maroc | Le paiement à la livraison reste une part importante des achats en ligne ; les paiements en ligne par carte marocaine ont crû de 43 % par rapport à 2020 (chiffre CMI). Aucune donnée sur la langue. | administration (synthèse secondaire) | https://www.trade.gov/country-commercial-guides/morocco-ecommerce | 31/07/2025 | page lue |
| 35 | S | Baromètre réseaux sociaux Maroc | WhatsApp en tête (75 % d'usagers). Source et méthode non vérifiées. | presse | https://telquel.ma/instant-t/2025/05/30/reseaux-sociaux-au-maroc-whatsapp-facebook-et-instagram-dominent-19-des-marocains-toujours-hors-ligne_1935598/ | 30/05/2025 | résumé (site refusé) |
| 36 | S | Blog GDS / Home Office | Un lien magique réussi en test a échoué après lancement (liens suivis par antivirus et aperçus de messagerie) ; passage à des codes. | service public | https://hodigital.blog.gov.uk/2020/10/20/passwords-are-a-pain-in-the/ | 20/10/2020 | résumé (page non obtenue) |
| 37 | S | Freedom Forever, frise | Frise des étapes du contrat à la mise en service, faites et à venir distinguées par l'icône. | éditeur (aide) | https://intercom.help/freedomforever/en/articles/12045186-how-to-read-the-customer-portal-timeline-self-help-guide-for-project-updates | non relevée | résumé (404) |

## Ce qui revient le plus

Comptage par sources distinctes (documentation et recherche, pas des voix d'utilisateurs ; les voix relèvent de la lane C-voix).

1. Entrer sans mot de passe par un lien envoyé avec le document : Jobber, Housecall Pro, Stripe (lien de facture), WCAG l'admet (points 1-4, 22, 23). 4 sources.
2. Prévoir la sortie de secours : lien expiré qui se renouvelle seul ou sur demande, code à la place du lien (points 2, 5, 8, 23, 36).
3. Suivi : dernière nouvelle et prochaine date en tête, langage simple, et prévenir en plus d'afficher (points 13-16). 3 sources.
4. Agir depuis l'élément : le devis ou la facture porte son bouton, ses moyens de paiement et son PDF (points 19, 22, 24).
5. Arabe = mise en page en miroir plus isolation des nombres, pas seulement une traduction ; au Maroc chiffres 0-9 (points 26-32). 5 sources.
6. Moins de frappe, rien à redemander (points 6, 9, 10).
7. Rien de caché ni à zoomer : navigation visible, tableaux adaptés, page web avant le PDF (points 12, 18, 25).

Pour la « beauté » : peu de preuves. Les seules viennent de la typographie arabe (point 27) et de la marque de la société sur la page (point 22). Aucune étude lue ne relie l'esthétique à l'usage d'un portail.

## Contre-argument

Le « sans mot de passe par lien » n'est pas gratuit. Des liens peuvent être consommés par un antivirus de messagerie avant la personne (point 8, cause non prouvée ; point 36, résumé). Il faut un second moyen d'entrer, donc deux parcours à tenir, et des personnes peu à l'aise peuvent ne pas trouver l'e-mail (blog https://hoppi164.github.io/blog/problems-with-passwordless-login, 25/03/2024, page lue, opinion d'un développeur). Un lien permanent qu'on ne peut pas couper expose toutes les données à qui le reçoit par transfert (point 4). Pour le portail : lien à durée limitée, révocable, code en secours, et une vérification de plus avant de signer ou de voir des pièces sensibles (proposition, non prouvée par une étude).

Second contre-argument, sur le point 18 (résumé, non vérifié) : l'association PDF soutient que le défaut vient du choix du PDF là où une page web servirait mieux, non du format.

Contradictions entre guides : Material v1 dit de ne pas inverser les graphiques et Apple (vidéo) d'inverser les graphiques temporels ; Codex dit de ne pas inverser les éléments liés au temps alors que Material fait couler le temps de droite à gauche. À trancher sur maquette avec un lecteur arabophone.

## Écrans de référence nommés

Aucun n'a été vu à l'écran par la lane ; descriptions tirées des pages.

| Produit | Écran | Lien | Quoi regarder |
|---|---|---|---|
| Jobber client hub | Devis à approuver | https://help.getjobber.com/hc/en-us/articles/115012715008 | « Approuver » et « Demander des modifications » côte à côte ; signature dessinée ou tapée |
| Jobber client hub | Accueil client | https://help.getjobber.com/en/articles/what-do-your-clients-see-in-client-hub/ | Devis, rendez-vous à venir, factures, contact de la société |
| Housecall Pro | Portail client | https://help.housecallpro.com/en/articles/8474580-customer-guide-to-the-portal | Entrée par lien, « View & Pay », bouton message |
| Stripe | Page de facture hébergée (capture dans la page) | https://docs.stripe.com/invoicing/hosted-invoice-page.md | Montant, état, paiement, PDF sur une page ; lien expiré |
| GOV.UK | Liste de tâches | https://design-system.service.gov.uk/components/task-list | Modèle pour « ce qui reste à faire de votre côté » |
| GOV.UK | Vérifiez vos réponses | https://design-system.service.gov.uk/patterns/check-answers/ | Récapitulatif avant de signer |
| Apple | Exemples arabes | https://developer.apple.com/design/human-interface-guidelines/right-to-left.md | Alignements, nombres, icônes en miroir |
| Freedom Forever | Frise de projet (résumé seulement, 404) | https://freedomforever.com/wp-content/uploads/2023/07/Timeline-Help-Guide-Customers.pdf | À ouvrir au tour 2 |

## Zones minces (pour un tour 2)

1. Signature sur téléphone : aucune étude chiffrée indépendante (abandon, dessin contre nom tapé). Chercher : littérature HCI, documentation Dropbox Sign, SignNow, Yousign ; droit marocain de la signature électronique (loi 43-20), non cherché ici.
2. Paiement au Maroc pour de gros montants : virement, application bancaire, chèque, RIB à copier, reçu photographié, page de paiement CMI sur mobile, virement instantané. Sources à essayer : rapport Bank Al-Maghrib, CMI, Médias24, Hespress.
3. Langue au Maroc : français, arabe ou darija dans les espaces clients ; aucune donnée de préférence trouvée. Regarder les applications Inwi, Orange, Lydec/SRM, banques, et leurs avis.
4. WhatsApp comme porte d'entrée : lien ou code par WhatsApp, chiffre d'usage de l'ANRT (rapport lui-même).
5. Frises de chantier vues en vrai : Freedom Forever (PDF), Bodhi, Sunrun, Enphase, applications françaises d'installateurs ; dates estimées et « ce que nous attendons de vous ».
6. Bouton d'action collé en bas sur mobile, boutons de copie, taille de police et contraste en plein soleil, connexion lente et hors ligne : non cherchés ou sans résultat.
7. Enquête chiffrée indépendante sur les liens magiques (Baymard, NN/g) : rien trouvé ; mémoire de Tallinn (digikogu.taltech.ee) non ouvert.
