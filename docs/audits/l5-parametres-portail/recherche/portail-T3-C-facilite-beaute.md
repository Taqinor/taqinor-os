# Portail client, tour 3, lane C-facilite-beaute (recherche web, lue le 01/01/2027)

Question : qu'est-ce qui rend un espace client facile et beau sur un téléphone ? Ce tour vise les zones minces : signature au doigt ou au nom, frise d'un chantier avec temps morts, paiement au Maroc, beauté sur petit téléphone, premier écran, page par tâche ou tableau de bord.

Méthode : 29 recherches (mode standard) ; 31 pages nouvelles lues. WebFetch rend en général un résumé fait par un petit modèle ; cinq PDF illisibles par l'outil ont été relus dans leur texte avec pypdf (points 11, 12, 14, 21, 25), par extraits et non en entier. Aucun écran n'a été regardé. Comme aux tours 1 et 2, les points sont reformulés (règle de droit d'auteur de la session) : le recontrôle doit rouvrir l'URL.

## Sources ouvertes

1. https://www.bkam.ma/content/download/852741/9198194/Rapport%20annuel%20DSSMP%202025.pdf (112 pages, extraits)
2. https://www.bkam.ma/fr/content/download/846748/9157617/version/4/file/Pr%C3%A9sentation+-+Caract%C3%A9ristiques+des+moyens+de+paiements+scripturaux+au+Maroc-2025-+BAM+VDF.pdf (extraits)
3. https://www.fnh.ma/article/boursenews/paiement-en-ligne-visa-et-le-cmi-decortiquent-le-comportement-des-marocains
4. https://fr.le360.ma/economie/la-fintech-marocaine-face-au-defi-de-la-confiance-et-de-la-legitimite_ZTSXJZOHOJGPDD57SY6DLJPAOY/
5. https://lematin.ma/economie/paiement-instantane-les-rails-sont-la-les-usages-restent-a-construire/367355
6. https://industries.ma/paiements-bancaires-pourquoi-le-virement-instantane-connait-il-un-tel-succes-au-maroc/
7. https://apps.apple.com/us/app/lydec-7-24/id1436634526
8. https://psr.org.uk/media/m4aau3jg/psr-consumer-research-february-2023.pdf (59 pages, extraits)
9. https://cse.iitkgp.ac.in/~mainack/publications/upifraud-2026-asiaccs.pdf (extraits)
10. https://www.deque.com/blog/inaccessible-legal-docs-esign-processes/
11. https://www.section508.gov/create/electronic-signatures/
12. https://github.com/szimek/signature_pad/blob/master/README.md
13. https://webaim.org/discussion/mail_message?id=47391
14. https://github.com/documenso/documenso/issues/1136
15. https://community.adobe.com/questions-35/documents-signed-on-mobile-phone-not-accepted-20598
16. https://community.adobe.com/questions-35/cannot-type-in-the-signature-field-in-the-form-13748
17. https://www.jotform.com/answers/543381-Could-not-sign-on-E-signature-widget-on-the-embedded-JotForm
18. https://electrek.co/2022/01/31/this-app-makes-tracking-rooftop-solar-installation-and-performance-a-cinch-for-homeowners/
19. https://resources.rework.com/libraries/solar-home-energy-growth/permitting-interconnection-timeline
20. https://www.thecooldown.com/?p=793430
21. https://arxiv.org/pdf/2011.02933 (extraits)
22. https://scholarlypublications.universiteitleiden.nl/access/item%3A2937098/download (résumé de thèse et sommaire)
23. https://becoming-a-teacher.design-history.education.gov.uk/apply-for-teacher-training/enhancing-the-user-experience-and-interface-for-application-pages
24. https://orderstatuspro.com/blog/order-status-communication-for-made-to-order-shopify-brands
25. https://www.jlconline.com/business/sales-marketing/keeping-clients-informed
26. https://buildertrend.com/help-article/client-portal-faqs/ (presque rien d'utile)
27. https://www.scientificamerican.com/blog/solar-at-home/the-solar-installation-waiting-game/ (2009, peu utile)
28. https://baymard.com/ecommerce-design-examples/58-account-dashboard
29. https://www.nngroup.com/articles/photos-as-web-content/
30. https://web.dev/case-studies/jumia.md
31. https://web.dev/case-studies/opensooq-case-study

Ouverte mais vide : https://www.jotform.com/answers/1452534-signature-box-doesnt-work-on-a-mobile-phone (page de connexion).

## Sources refusées

- 403, non retentés : gofreedompower.com (redirection de freedomsolarpower.com), capterra.com, aarp.org, snrtnews.com, doria.fi, scienceopen.com
- 429, non retentés : pro.houzz.com, pro.houzz.co.uk. Écart à signaler : le second domaine a été demandé après le refus du premier.
- Mur de témoins de connexion (pubmed.ncbi.nlm.nih.gov), non contourné
- Nom de domaine non résolu depuis ce poste : huangtienhan.cargo.site, gds.blog.gov.uk, projul.com
- 404 : spectrum.library.concordia.ca/id/eprint/977863/, design.alberta.ca/patterns/result-page, www.energysage.com/project/8309/solar-install-experience/
- Fichier trop gros pour l'outil : cs.uwaterloo.ca/~dvogel/gi2026/papers/1075b.pdf

Aucun site des listes de refus des tours 1 et 2 n'a été demandé.

## Points de donnée

| n° | axe | produit / source | ce qui est dit (reformulé) | rôle de l'auteur | URL | date | lu |
|---|---|---|---|---|---|---|---|
| 1 | S | signature_pad (bibliothèque) | Redimensionner le canevas (dont rotation du téléphone) l'efface : redessiner ou vider ; multiplier par le ratio d'écran ; pas d'annulation intégrée. | mainteneur | https://github.com/szimek/signature_pad/blob/master/README.md | non relevée | page lue |
| 2 | S | Forum Jotform (à éviter) | Sur téléphone, la case de signature intégrée à un site n'apparaissait pas (iPad correct) ; réglé en changeant de mode d'intégration. 1 cas, ancien. | utilisateur et support | https://www.jotform.com/answers/543381-Could-not-sign-on-E-signature-widget-on-the-embedded-JotForm | 30/03/2015 | page lue |
| 3 | S | Communauté Adobe (à éviter) | Des destinataires signent au téléphone et la signature n'est pas enregistrée ; bouton « toucher pour signer » sans effet. 2 auteurs : anecdote. | utilisateurs | https://community.adobe.com/questions-35/documents-signed-on-mobile-phone-not-accepted-20598 | 27 et 30/01/2025 | page lue |
| 4 | S | Communauté Adobe | Impossible de taper son nom dans le champ de signature sur un téléphone Android ; piste proposée : basculer entre dessiné et tapé. 1 auteur : anecdote. | utilisateur | https://community.adobe.com/questions-35/cannot-type-in-the-signature-field-in-the-form-13748 | 09/10/2019 | page lue |
| 5 | S | Liste WebAIM | Pour rester accessible : un champ étiqueté où taper son nom est la voie la plus simple, avec l'identité du compte connecté enregistrée. Avis. | spécialiste web | https://webaim.org/discussion/mail_message?id=47391 | 22-23/03/2022 | page lue |
| 6 | S | Section508.gov | La signature doit pouvoir se faire au clavier ; taper, dessiner ou importer une image sont admis ; ordre de tabulation logique. | administration | https://www.section508.gov/create/electronic-signatures/ | revu 07/2026 | page lue |
| 7 | S | Deque (à éviter) | Lien de signature ouvrant une page vide pour un lecteur d'écran, aucune réponse à la demande d'aide ; remède : tester, offrir une copie accessible et un recours. Un témoignage. | locataire, cabinet d'accessibilité | https://www.deque.com/blog/inaccessible-legal-docs-esign-processes/ | non relevée | page lue |
| 8 | S | Documenso, demande 1136 | Signer à la souris donne un mauvais tracé ; proposition : renvoyer la signature vers le téléphone. 1 auteur : anecdote. | utilisateur | https://github.com/documenso/documenso/issues/1136 | 01/05/2024 | page lue |
| 9 | S | Guide solaire Rework (frise) | Neuf jalons ; pour chacun le responsable (installateur, administration, distributeur), une date ou fenêtre attendue, l'état ; prévenir d'un retard avec une nouvelle fenêtre. Contexte américain, vendeur. | éditeur | https://resources.rework.com/libraries/solar-home-energy-growth/permitting-interconnection-timeline | non relevée | page lue |
| 10 | S | Article de presse, fil r/TeslaSolar (à éviter) | Dossier resté cinq mois sur « permis déposé », messages sans réponse ; un commentateur a découvert que rien n'était déposé. Un état affiché doit être vrai et daté. | particuliers, repris par la presse | https://www.thecooldown.com/?p=793430 | 21/09/2026 | page lue |
| 11 | S | Candidature enseignant (service public anglais) | Ajout d'une section « Et maintenant ? » sur les dossiers en attente (ce qu'on peut faire, qui contacter) en réponse à l'incertitude ; appréciée en test, sans effectif publié. | équipe de conception | https://becoming-a-teacher.design-history.education.gov.uk/apply-for-teacher-training/enhancing-the-user-experience-and-interface-for-application-pages | non relevée | page lue |
| 12 | S | OrderStatusPro (fabrication sur commande) | Environ six étapes en mots du client, durée habituelle sur chacune, étape à part quand le client doit agir, état intermédiaire entre « fini » et « livré ». Avis d'éditeur. | éditeur (blog) | https://orderstatuspro.com/blog/order-status-communication-for-made-to-order-shopify-brands | 03/03/2026 | page lue |
| 13 | S | Harth Builders (JLC) | Point hebdomadaire en quatre rubriques : fait cette semaine, prévu la suivante, choix attendus du client, points ouverts. Un entrepreneur. | artisan, presse métier | https://www.jlconline.com/business/sales-marketing/keeping-clients-informed | non relevée | page lue |
| 14 | S, B | Bodhi | Suivi de la conception à la mise sous tension, nouvelles par SMS, e-mail et application, documents et photos de pose. Chiffres de résultat venant d'un investisseur : écartés. | presse | https://electrek.co/2022/01/31/this-app-makes-tracking-rooftop-solar-installation-and-performance-a-cinch-for-homeowners/ | 31/01/2022 | page lue |
| 15 | S | Baymard, espace de compte | On y vient pour une tâche précise, rarement, et on a oublié la navigation à la visite suivante ; quelques pages un peu longues marchent mieux qu'une hiérarchie profonde. Commerce en ligne. | cabinet de recherche | https://baymard.com/ecommerce-design-examples/58-account-dashboard | non relevée | page lue |
| 16 | S | Bank Al-Maghrib, rapport 2025 | Le virement instantané est plafonné à 20 000 dirhams par opération (montant moyen 3,70 KDH) ; 29 millions d'opérations en 2025 contre 16,3 en 2024. Une échéance solaire peut dépasser ce plafond. | banque centrale | https://www.bkam.ma/content/download/852741/9198194/Rapport%20annuel%20DSSMP%202025.pdf (p. 21 et 55) | exercice 2025 | page lue |
| 17 | S | Bank Al-Maghrib, présentation 2025 | Le virement standard et instantané domine les échanges scripturaux en nombre et en montant ; paiement mobile 28 millions d'opérations, gonflé par les aides sociales. | banque centrale | URL 2 ci-dessus (p. 5, 7, 22) | 2026 | page lue |
| 18 | S | Visa et CMI, enquête reprise | Confiance dans le paiement en ligne 58 % ; rassurent : cadenas « connexion sécurisée » 47 %, code à usage unique 43 % ; carte préférée pour la sécurité 65 %. Ancien, source intéressée, échantillon non donné. | presse | https://www.fnh.ma/article/boursenews/paiement-en-ligne-visa-et-le-cmi-decortiquent-le-comportement-des-marocains | 06/08/2018 | page lue |
| 19 | S | Le Matin (freins) | Règles et parcours différents selon l'instrument, friction du code SMS sur les petits montants, réclamations incertaines : un litige qui traîne fait abandonner le moyen de paiement. | presse | https://lematin.ma/economie/paiement-instantane-les-rails-sont-la-les-usages-restent-a-construire/367355 | 27/09/2026 | page lue |
| 20 | S | Le360 (confiance) | Perception de risque persistante, la banque reste la référence de sécurité ; paiement mobile 9,7 à 19,7 millions d'opérations (2023-2025, chiffre à rapprocher du point 17). | presse | https://fr.le360.ma/economie/la-fintech-marocaine-face-au-defi-de-la-confiance-et-de-la-legitimite_ZTSXJZOHOJGPDD57SY6DLJPAOY/ | 21/06/2026 | page lue |
| 21 | S | PSR (Royaume-Uni) | La vérification du nom du bénéficiaire est perçue comme un filet utile contre l'erreur ; enquête de 2 444 personnes et entretiens. Pas le Maroc. | régulateur | https://psr.org.uk/media/m4aau3jg/psr-consumer-research-february-2023.pdf | 01/2023 | page lue |
| 22 | S | Étude UPI (46 participants) | Avec des signaux à l'écran, 82,58 % de bonnes décisions contre 65,38 % sans ; le badge signalant un destinataire fiable est le préféré (8,26/10) ; on relit nom et montant quand l'écran arrête. Scénarios simulés, Inde. | chercheurs | https://cse.iitkgp.ac.in/~mainack/publications/upifraud-2026-asiaccs.pdf | 06/2026 | page lue |
| 23 | S | Application Lydec 7/24 (à éviter) | Note 2,0 sur 5 (70 avis), français seul ; avis : compte lié au mauvais contrat empêchant de payer, cartes étrangères retirées après fraude, erreurs de connexion. Peu d'avis. | clients | https://apps.apple.com/us/app/lydec-7-24/id1436634526 | 06/2023 à 05/2026 | page lue |
| 24 | S | Industries.ma | Virement instantané adopté pour la rapidité, y compris week-ends, depuis l'application bancaire déjà installée. | presse | https://industries.ma/paiements-bancaires-pourquoi-le-virement-instantane-connait-il-un-tel-succes-au-maroc/ | 27/10/2026 | page lue |
| 25 | B | 73 sites arabes saoudiens | Texte courant le plus souvent en 14, 16 ou 12 px ; titres et menus en Droid Arabic Kufi ; images lourdes, plus de 5 s de chargement. Relevé de pratiques, aucun test utilisateur. | chercheurs | https://arxiv.org/pdf/2011.02933 | 2019 | page lue |
| 26 | B | Thèse de Leiden | La complexité des formes de mots nuit à la lisibilité ; les voyelles brèves coûtent du traitement mais réduisent les retours en arrière. | chercheur | https://scholarlypublications.universiteitleiden.nl/access/item%3A2937098/download | 2012 | page lue (résumé de thèse) |
| 27 | B | NN/g, photos | Les photos de vraies personnes et de vrais produits sont regardées, les photos de banque d'images et décoratives ignorées ; la mesure porte sur l'attention, pas sur la confiance. | cabinet de recherche | https://www.nngroup.com/articles/photos-as-web-content/ | 31/10/2010, revu 13/08/2026 | page lue |
| 28 | S | OpenSooq (Moyen-Orient et Afrique du Nord) | Application web de 23 Ko, rendu serveur, hors ligne : interactif de 4 s à moins de 2 s, rebond -29 %. Petites annonces, plusieurs changements à la fois. | étude de cas Google | https://web.dev/case-studies/opensooq-case-study | 2017 | page lue |
| 29 | S | Jumia | Application web légère : conversion +33 %, rebond -50 %, environ 80 % de données en moins que l'application native. | étude de cas Google | https://web.dev/case-studies/jumia.md | non relevée (vers 2016) | page lue |
| 30 | B | Lisibilité en plein jour | Texte sombre sur fond clair plus lisible ; le contraste de luminance compte plus que la teinte (études automobile). | chercheurs | https://pubmed.ncbi.nlm.nih.gov/28166901/ | 2017 | résumé (mur de témoins) |
| 31 | B | Thèse finlandaise, premières impressions | L'attrait visuel aurait joué sur l'impression générale, pas sur la confiance perçue. | mémoire universitaire | https://www.doria.fi/bitstream/10024/180051/2/molin_maria.pdf | non relevée | résumé (403) |

## Ce qui revient le plus

Sources distinctes (documentation, presse, recherche) ; moins de trois : « anecdote » ou piste.

1. La signature au téléphone casse pour des raisons techniques (canevas effacé, case absente, bouton muet, champ sans clavier) : points 1-4. 4 sources, anglais, cas isolés ; le mode tapé est la sortie de secours.
2. Le nom tapé est nécessaire en plus du dessin, pour l'accessibilité : points 5-7. 3 sources, concordantes avec les points 15 et 19 du tour 2.
3. Une attente se dit : qui on attend, fenêtre ou durée habituelle, quoi faire, choix attendu du client : points 9-13. 5 sources, dont une seule solaire ; aucune étude chiffrée.
4. Au Maroc, le virement est le moyen central, mais l'instantané s'arrête à 20 000 DH : points 16, 17, 24. 2 institutions d'origine (banque centrale, presse).
5. Rassurer avant de payer : qui reçoit, connexion sûre, recours en cas de problème : points 18, 19, 21, 22. 4 sources, dont 2 hors Maroc.
6. Espace visité rarement : peu de pages, la tâche visible, rien à apprendre : point 15, cohérent avec les tours 1 et 2. Une seule source neuve.
7. Photos réelles plutôt que décor : point 27. Une source.

Propositions qui en découlent (inférences de la lane, non prouvées) : signature avec dessin ET nom tapé, tracé conservé à la rotation, confirmation seulement quand le serveur a enregistré ; frise où chaque étape en attente porte « qui, depuis quand, prochaine nouvelle » ; pour une échéance au-delà de 20 000 DH, ne pas suggérer le virement instantané en une fois ; RIB à copier affiché avec le nom exact du titulaire ; premier écran = la chose à faire maintenant (signer, payer) puis l'état du chantier.

## Contre-argument

Soigner l'apparence pourrait ne rien changer à la confiance : un mémoire finlandais (point 31, résumé seulement, site refusé) ne trouve pas d'effet de l'attrait sur la confiance perçue. Les gains chiffrés de légèreté (points 28, 29) sont anciens, publiés par Google, sur des places de marché, avec plusieurs changements simultanés : ils ne prouvent rien pour un portail ouvert quelques fois. Requêtes essayées : « visual appeal mobile website trust study … 2023 2024 results » ; aucune expérience récente lue sur téléphone.

Sur la frise : un état périmé est pire qu'aucune frise (point 10). Si l'équipe de TAQINOR ne met pas les étapes à jour, mieux vaut afficher la date de la dernière nouvelle, ou rien.

## Écrans de référence nommés

Aucun n'a été vu à l'écran.

| Produit | Écran | Lien | Pourquoi on le cite | Quoi regarder |
|---|---|---|---|---|
| Apply for teacher training (GOV.UK) | Dossier en attente | https://becoming-a-teacher.design-history.education.gov.uk/apply-for-teacher-training/enhancing-the-user-experience-and-interface-for-application-pages | Conçu pour une attente longue, testé | Bloc « Et maintenant ? », contact de la personne qui traite |
| Bodhi | Suivi de chantier solaire | https://electrek.co/2022/01/31/this-app-makes-tracking-rooftop-solar-installation-and-performance-a-cinch-for-homeowners/ | Métier identique | Étapes, photos de pose, nouvelles poussées |
| signature_pad | Bibliothèque de tracé | https://github.com/szimek/signature_pad/blob/master/README.md | Référence technique | Rotation, haute densité, case vide |
| Lydec 7/24 (à éviter) | Paiement de facture | https://apps.apple.com/us/app/lydec-7-24/id1436634526 | Application marocaine que les clients connaissent peut-être | Rattachement du contrat, erreurs de connexion, une seule langue |
| Confirmation of Payee | Vérification du bénéficiaire | https://psr.org.uk/media/m4aau3jg/psr-consumer-research-february-2023.pdf | Perçu comme un filet | Nom confirmé avant l'envoi |

## Nouveau par rapport aux tours 1 et 2

Sur 7 thèmes du compte ci-dessus, 4 sont NEUFS et 3 prolongent des thèmes déjà connus.

Neufs :
1. Pannes techniques de la signature au téléphone (points 1-4, 7).
2. Plafond marocain de 20 000 DH du virement instantané (point 16).
3. Signaux avant de payer : destinataire vérifié, cadenas, recours (points 18, 19, 21, 22).
4. Photos réelles contre images de banque (point 27).

Confirmés ou approfondis : nom tapé accessible (tour 2, points 15 et 19) ; attente expliquée, que le tour 2 proposait sans preuve et qui a maintenant des sources (9-13) ; tâche avant tableau de bord (tour 1, points 12 et 21 ; tour 2, point 14).

Soit plus de 5 % de thèmes neufs : la règle d'arrêt n'est pas atteinte sur cette lane.

## Zones minces

1. Dessin contre nom tapé sur téléphone : toujours aucune étude d'abandon ; les chiffres d'éditeurs trouvés en recherche (part de signatures mobiles) sont invérifiables et ne sont pas retenus.
2. Frise avec temps morts : aucune étude chiffrée, aucune source marocaine ou française sur le suivi d'un chantier solaire ; aucun écran vu.
3. Paiement au Maroc : rien sur le reçu en capture d'écran, le virement annoncé par le client, ni la préférence carte ou virement pour de gros montants chez un artisan ; le plafond de 20 000 DH est à revérifier auprès d'une banque avant d'écrire un écran.
4. Beauté sur petit téléphone : aucune étude récente lue sur couleur ou typographie et confiance.
5. Arabe : tailles relevées mais aucune étude sur adultes et smartphone ; rien sur la bascule français/arabe.
6. Premier écran après le lien : aucune source ne le traite directement ; à trancher par maquette et essai avec de vrais clients.
