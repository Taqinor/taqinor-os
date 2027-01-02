# V2 : voix d'utilisateurs en français et en arabe (devis, ventes, facturation)

Lane de recherche web, round 1, 01/01/2027.

**Note sur les citations.** La règle de reproduction de cette session limite le livrable à une seule citation mot pour mot. Les preuves sont donc reformulées (sauf au constat 1), avec URL, auteur et date pour les retrouver. C'est un écart au brief. Les pages ont été lues avec WebFetch, qui restitue la page par un petit modèle : « page lue » veut dire lue par cet outil, pas vue à l'écran.

## 1. Ce qui a été cherché

**Requêtes** : 25 recherches exécutées, plus 1 rejetée par l'outil (commentcamarche.net inaccessible).
- Français : forums d'artisans et d'installateurs, forum-photovoltaique.fr, forum Odoo, forum Dolibarr (saisie, acompte, relance), Pennylane, Axonaut, Sellsy, Obat, Tolteck, Batappli, Henrri, Solteo, Reonic, forums d'auto-entrepreneurs, App Store.
- Maroc : logiciel de devis et facturation, ICE, TVA, facturation électronique DGI, applications marocaines.
- Arabe : برنامج فواتير وعروض أسعار، حسوب، دفترة، قيود، وافق، الفوترة الإلكترونية بالمغرب.

**Pages lues et utiles** (base des constats)
- Trustpilot FR : obat.fr, axonaut.com, pennylane.com (filtre « devis »), sellsy.com, henrri.com, evoliz.com, tolteck.com, tiime.fr, solteo.fr. Trustpilot : daftra.com, qoyod.com.
- App Store : Obat, Henrri (FR), Daftra, Qoyod, Wafeq (SA), Fatora (US).
- Forum Dolibarr : fils 21103, 48482, 46313, 27210, 31126, 28672.
- Presse marocaine : Le Matin, Le360.

**Sources refusées ou illisibles** (non contournées) : capterra.fr (403), io.hsoub.com (403), commentcamarche.net (inaccessible). Aussi : dolibarr.fr fil 52994 (404), Google Play Daftra (404), Google Play Fatora (page sans texte).

**Poids des sources** : les filtres Trustpilot « 1 à 3 étoiles » grossissent le négatif. Trustpilot et App Store sont auto-sélectionnés, et des avis y sont incités. Solteo (20 avis lus, tous 5 étoiles, très groupés dans le temps) : pesé à la baisse.

## 2. Constats

Format : constat · preuve · problème résolu · verdict (petite équipe, toute la journée).

**Acompte et solde**

1. La chaîne acompte puis solde est vécue comme lourde : facture d'acompte sans les lignes du devis, solde à reconstruire. · https://www.dolibarr.fr/forum/t/meilleure-gestion-des-facture-dacompte/21103 (fabienlege, 16/07/2015), « Le tout est très long, très compliqué, et absolument pas pratique », page lue. · Facturer en deux temps sans ressaisie. · À garder : un seul geste « facture d'acompte » puis « facture de solde », lignes reprises.
2. La déduction de l'acompte doit se lire comme une déduction (pied de facture), pas comme une ligne négative parmi le matériel. · même fil : pbuty (30/01/2016), quentindu10 (13/03/2016), mytika (23/04/2020), page lue. · Le client et son comptable comprennent le reste dû. · À garder.
3. Le PDF d'acompte doit rappeler le total du marché. Sinon l'utilisateur ne retrouve plus la valeur globale, et le bon enchaînement (créer le solde depuis la commande) reste caché. · https://www.dolibarr.fr/forum/t/facture-finale-ou-de-solde-comment-proceder-apres-plusieurs-acomptes/48482 (Getak, 31/01/2025), page lue. · Savoir où l'on en est : total, encaissé, reste. · À garder.
4. Le B2B réclame souvent la facture d'acompte avant de payer, et un solde doit pouvoir sortir même si l'acompte n'est pas réglé. Contournement actuel : avoir puis refacturation totale. · fil 21103 (alexandre_eskis, 17-18/12/2015) ; https://www.dolibarr.fr/forum/t/generer-une-facture-lorsque-lacompte-nest-pas-regle/46313 (Zacra, cdeboudt, 28-29/04/2024), pages lues. · Client qui paie tout d'un coup. · À garder : cas « acompte non payé » prévu, sans bricolage.
5. Après modification d'un document, un acompte n'est plus déduit du total. · https://fr.trustpilot.com/review/pennylane.com (Juliette, 31/01/2025), page lue, 1 auteur. · Totaux faux après retouche. · À éviter : tout total recalculé à part de la chaîne.

**Calculs et totaux**

6. Les écarts d'arrondi (centimes, TTC arrondi contre lignes décimales, remise) détruisent la confiance. · Trustpilot pennylane (Juliette), henrri (« cliente » 07/10/2026, Berthier 07/11/2026), evoliz (blanc 20/11/2026, Kerjean 03/09/2026), obat (Maurel 31/05/2026) ; App Store Qoyod (محمد بابكر, 11/06 ; erreurs avec remises), pages lues. · Le document du client doit tomber juste. · À garder : une seule règle d'arrondi, écran = PDF = facture.
7. Le reste dû ne doit pas compter les brouillons. · https://fr.trustpilot.com/review/evoliz.com (Pauze La Corte, 30/09/2026), page lue, anecdote. · Encours faux. · À garder.

**Mobile et saisie**

8. Le téléphone est attendu pour faire le devis ou la facture, pas seulement consulter. Les manques reprochés : enregistrer ou envoyer un brouillon, créer une facture, noter un paiement, utiliser la bibliothèque de prix. · https://apps.apple.com/fr/app/obat/id1666504412 (whitecardds 15/11/2025, leouzza 14/01/2025) ; https://apps.apple.com/fr/app/henrri/id6827896980 (MG Clim Pac, Art67901, MelikoFR, « just kicked in yo », nov.-déc. 2026), pages lues. · Finir l'action sur place. · À garder : brouillon enregistré, envoi, paiement au téléphone.
9. Perdre une saisie (plantage, blocage, coupure réseau) est le grief le plus violent. · https://fr.trustpilot.com/review/obat.fr (Vinel 25/11/2025, Alsa 27/05/2025, Mickael 18/12/2025) ; App Store Obat (louiskisasoul 27/08/2024) ; App Store Qoyod (déconnexion sans réseau, 04/12/2021), pages lues. · Refaire un devis long. · À éviter : saisie sans sauvegarde automatique.
10. Les devis longs ralentissent ou bloquent l'outil, et les opérations ligne par ligne épuisent. · Trustpilot obat (Mickael) ; https://www.dolibarr.fr/forum/t/resolu-supression-multi-lignes-dans-devis-ou-factures/28672 (fredg, 11/2018 : 40 lignes à supprimer une à une), pages lues. · Retoucher vite un gros devis. · À garder : actions groupées sur les lignes.
11. Quand le mobile marche, on le loue pour préparer sur place et finir au bureau ; la dictée du devis plaît. · App Store Obat (Noopie40 07/04/2025, Pierre-bzh, Akaass) ; Henrri (liocar68 10/11/2026), pages lues. · Devis chez le client. · À garder (dictée : 1 auteur).

**Modifier, dériver, présenter**

12. Un devis validé qu'on ne peut ni corriger ni dupliquer oblige à tout ressaisir ; les variantes manquent. · Trustpilot pennylane (LE BAIL 05/03/2026, Estelle 04/09/2026) ; obat (Mongredien 31/12/2025), pages lues. · Le client demande un changement. · À garder : réviser en version, dupliquer, variantes.
13. Saisir deux fois la même adresse, ou voir un avoir prendre l'adresse actuelle au lieu de celle de la facture d'origine, agace. · obat (Axelle AB 31/10/2026) ; pennylane (Adena 20/02/2024), pages lues, anecdote. · Double saisie, historique faux. · À éviter.
14. Le document doit faire professionnel et se signer en ligne. · https://fr.trustpilot.com/review/tiime.fr (Vincent 19/10/2026, MINGLE 05/03/2025) ; sellsy (Albert 09/04/2025), pages lues. · Convaincre et obtenir l'accord. · À garder.
15. L'absence de la zone « devis / tarification » dans une application arabe de facturation est reprochée telle quelle. · https://apps.apple.com/sa/app/6502498283?see-all=reviews (Aboood123321, 23/02/2025), page lue, anecdote. · Proposer avant de facturer. · À garder : devis et facture dans le même outil.

**Relances et encaissement**

16. Les utilisateurs veulent relancer par client (toutes les impayées en un envoi) et voir quand la dernière relance est partie. · https://www.dolibarr.fr/forum/t/relance-impayes/27210 (FRANCK3.0, 05/04/2018 ; plus de 50 factures en retard) ; https://www.dolibarr.fr/forum/t/relance-automatique-facture/31126 (dbinformatique69, 03/12/2019), pages lues. · Ne pas oublier ni harceler. · À garder : historique et prochaine date de relance.
17. Contre-point : les rappels avant échéance sont jugés envahissants et accusateurs. · fil 27210 (gbbn, Philazerty, 08/11/2018), page lue. · Relation client. · À éviter : relance automatique non réglable.
18. Saisir le rapprochement à la main est un grief fréquent des outils comptables. · https://fr.trustpilot.com/review/axonaut.com (LHOST, GERARDIN, PORZIER, La Vitrine Lorraine, 2026), page lue. · Savoir qui a payé. · À garder : encaissement en un geste ; banque automatique hors besoin immédiat.

**Pourquoi on part**

19. On part surtout pour les hausses de prix et l'engagement, puis les bugs répétés et le support muet. · Trustpilot obat, sellsy, evoliz, henrri ; App Store Obat (Julien hedin, 13/04/2024), pages lues. · Sans objet pour le prix (ERP interne) ; reste : fiabilité. · À éviter : bugs connus laissés en place.
20. Export mal formé et import difficile rendent le départ pénible. · Trustpilot axonaut (« Yo » 12/08/2026) ; evoliz (Plique 21/09/2026), pages lues. · Ne pas être prisonnier. · À garder : export propre.

**Maroc**

21. Aucune voix d'utilisateur marocain trouvée. Les résultats sur les logiciels sont des comparatifs d'éditeurs (extraits seulement, non retenus).
22. La facturation électronique est attendue avec validation par la plateforme DGI avant envoi au client ; un expert craint des TPE/PME encore en manuel ou mal outillées. · https://fr.le360.ma/economie/facturation-electronique-en-2026-la-majorite-des-entreprises-nest-pas-encore-prete-alerte-imad_UZDFV7LVJFEX5BQ5HDNZEHQPJA/ (02/03/2026), page lue. · Factures rejetées. · À garder : ICE et fiche client propres dès le devis.
23. Selon un éditeur (Sage, partie intéressée), une base clients approximative provoquera des rejets ; le calendrier dépend d'un décret non publié à cette date. · https://lematin.ma/economie/facturation-electronique-un-nouveau-cap-pour-les-entreprises-marocaines/369166 (06/10/2026), page lue. · Même problème. · À garder : contrôle des champs, sans coder un calendrier.

## 3. Thèmes et décomptes (auteurs distincts relevés sur les pages lues)

Ce sont des planchers sur les pages vues, pas des fréquences de marché.

| Thème | Français | Arabe (ou marché arabe) | Fils / produits | Type | Période |
|---|---|---|---|---|---|
| Bugs, lenteur, travail perdu | environ 17 | 2 (+2 en anglais) | Obat, Sellsy, Axonaut, Tolteck, Qoyod | avis | 2019-2026 |
| Hausse de prix, engagement | environ 20 | 1 | Obat, Sellsy, Axonaut, Evoliz | avis | 2024-2026 |
| Support absent | plus de 10 (surtout Henrri) | environ 6 | Henrri, Axonaut, Qoyod, Wafeq, Fatora | avis | 2020-2026 |
| Acompte et solde | 10 | 0 | 3 fils Dolibarr, Pennylane, Obat | forum, avis | 2015-2025 |
| Manques au mobile | environ 9 | 3 | Obat, Henrri, Qoyod, Wafeq | avis | 2025-2026 |
| Totaux, arrondis, remises | 7 | 1 | Pennylane, Henrri, Evoliz, Obat, Qoyod | avis | 2024-2026 |
| Relances | 4 pour, 2 contre | 0 | 2 fils Dolibarr | forum | 2018-2019 |
| Modifier, variantes, resaisie | 5 | 0 | Pennylane, Obat, Dolibarr | avis, forum | 2018-2026 |
| Éloge : simple, intuitif, rapide | plus de 20 | environ 5 | Henrri, Tolteck, Solteo, Obat, Daftra, Fatora | avis (à la baisse) | 2017-2026 |

Anecdotes (moins de 3 auteurs) : reste dû avec brouillons, dictée vocale, adresse saisie deux fois, devis absent en arabe.

## 4. Contre-arguments

- **Facture de solde avant acompte payé** : des membres du forum (akene, cdeboudt) jugent le besoin inutile, la règle saine étant de ne rien commencer sans acompte (fils 21103 et 46313, pages lues). Akene avertit aussi que traiter l'acompte comme un simple paiement a des effets sur la TVA, à valider avec un comptable.
- **Relances automatiques** : voir constat 17.
- **Mobile** : plusieurs avis Obat et Henrri sont satisfaits ; certains préfèrent le web pour le travail long (louiskisasoul).
- **Simplicité contre puissance** : Tolteck est loué comme facile mais jugé limité ou inadapté par d'autres (Pascal 14/03/2020, Cunrath 27/01/2020).
- **Prix et support**, gros des avis négatifs, ne disent presque rien d'un ERP interne.
- Aucun contre-argument trouvé sur les totaux justes et la sauvegarde de saisie (requêtes du § 1).

## 5. Zones minces à creuser au round 2

1. **Maroc** : aucune voix d'utilisateur. Pistes : entretien direct avec les commerciaux et le comptable de Taqinor, avis Google Play d'applications marocaines (Facture Facile, Factoura AE).
2. **Arabe** : seulement des avis courts de boutiques d'applications, surtout du Golfe ; aucun forum lisible. Rien sur l'arabe dans le PDF (sens de lecture, polices).
3. **Installateurs solaires** : aucun témoignage de forum sur leur logiciel de devis ; Solteo trop uniforme pour conclure.
4. **Forum Odoo francophone** : rien d'exploitable.
5. **Beauté** : très peu de matière (Henrri « fluide », interface encombrée reprochée par 1 auteur). Ne pas conclure sur cet axe à partir de cette lane.
6. **Bons de commande** : presque rien (bon de commande fournisseur non personnalisable, 1 auteur Axonaut ; absence de bon de commande, 1 auteur Tolteck).
7. **Fils anciens** : Dolibarr 2015-2019 ; vérifier que les manques existent encore.
