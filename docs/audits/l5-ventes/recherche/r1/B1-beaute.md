# B1 — Beauté : quels produits métier sont les plus beaux, et pourquoi

Lane B1, round 1. Consulté le 01/01/2027. « Page lue » = ouverte avec WebFetch. La plupart des pages sont rendues par
un lecteur automatique qui résume : les citations viennent de ce rendu (seules les pages Stripe `.md` ont été vues en
texte brut). À re-vérifier avant de reprendre une citation mot pour mot dans un document public.

## 1. Ce qui a été cherché

**Recherches web (environ 23 sur 25)** : refonte de Linear ; meilleures interfaces B2B et tableaux ; couleurs et
badges Stripe ; effet esthétique-utilisabilité ; fiche Attio ; design Mercury ; design Pennylane ; éditeur de factures
Stripe ; tableaux Ramp (2) ; fils HN ; critiques de Linear ; design Qonto ; Notion et fermeture de Height ; Mercury sur
mercury.com ; plaintes sur le dashboard Stripe ; Tuch 2012 ; tableaux NN/g ; avis Pennylane ; Folk et Attio ;
animations NN/g ; éditeur de devis Pennylane.

**Pages lues** : linear.app (refonte 2024, rafraîchissement 2026, « a design reset », changelog) ; docs.stripe.com
(style, badge v9, empty state, list page, invoicing/dashboard) ; stripe.com/blog (couleurs accessibles, facturation) ;
attio.com (changelog fiche 2026, configuration de fiche, création/consultation) ; mercury.com/blog/updated-transactions-page ;
pennylane.com/fr (blog modèles, logiciel de facturation) ; qonto.com (devis) ; figma.com/customers (Qonto) ;
builders.ramp.com (bibliothèque UI) ; nngroup.com (esthétique, tableaux, états vides, animations) ;
research.google/blog (beauté et utilisabilité) ; hn.algolia.com (4 requêtes + fil 27278367).

**Sources refusées ou illisibles, rien bâti dessus** : saasframe.io (429) ; demo.mercury.com/dashboard (page vide sans
JavaScript) ; www.pennylane.com, www.theodo.com, www.folk.app (échec DNS ; pennylane.com sans « www » a répondu) ;
attio.com/help/.../record-pages et geekflare.com (404).

**Non vérifié** : aucune capture d'écran n'a été regardée (recherche texte seulement). Aucune source lue ne donne un
décompte complet « nombre de tailles et de graisses de texte » pour un de ces produits. Les valeurs trouvées chez des
sites tiers (Inter 510, grille de 4 px, Arcadia 420/480) se contredisent ou sont non officielles : écartées.

## 2. Constats

### Quels produits reviennent

1. Aucune source lue ne mesure « les plus beaux écrans de vente ». Le plus solide : un fil HN « favorite UI/UX »
   (85 commentaires) où Linear et Stripe sont cités, à côté d'outils non métier.
   · https://hn.algolia.com/api/v1/items/27278367 (25/05/2021) « beautiful UI with super smooth animations » (jeffbarg,
   sur Linear) ; « I like the Stripe Dashboard » (karim79) — page lue
   · évite de copier une liste d'agences comme si c'était un consensus · **à garder** : prendre Linear, Stripe, Attio
   comme références à examiner, pas comme vérité.
2. Height est fermé (24/09/2025) : à retirer des candidats.
   · https://alternativeto.net/news/2025/3/height-project-management-tool-to-shut-down-by-september-2025/ (03/2025)
   « cease operations on September 24th, 2025 » — extrait seulement.

### Hiérarchie, couleur, densité (Linear)

3. La navigation doit s'effacer, le travail ressortir : barre latérale assombrie de quelques crans.
   · https://linear.app/now/behind-the-latest-design-refresh (12/03/2026) « Don't compete for attention you haven't
   earned. » — page lue · problème : l'œil ne sait pas où aller · **à garder**.
4. Moins de traits, séparateurs adoucis ; icônes moins nombreuses, plus petites, sans pastilles colorées ; gris plus
   chaud et moins saturé. · même page, page lue (résumé) · problème : bruit visuel sur un écran regardé toute la
   journée · **à garder**, sauf adoucir les contrastes du texte (voir contre-arguments).
5. Peu de réglages de couleur : un thème = 3 variables (fond, accent, contraste) au lieu de 98, espace LCH ; texte et
   icônes plus foncés en clair. Titres en Inter Display, tout le reste en Inter.
   · https://linear.app/now/how-we-redesigned-the-linear-ui (28/03/2024) — page lue
   · problème : écrans incohérents, texte pâle · **à garder** : une police, un accent, neutres partout.
6. Alignement rigoureux (libellés, icônes, boutons) pour densifier sans brouiller.
   · même page + https://linear.app/changelog/2024-03-20-new-linear-ui (27/03/2024) « adjusted to reduce the visual
   noise and clutter » — page lue · **à garder**.

### Statuts, tableaux, états vides (Stripe)

7. Six tons de statut seulement, chacun lié à une règle d'action et non à un goût : neutral, info, positive, negative,
   warning, urgent. Les deux derniers veulent dire « agir maintenant ». Badge en lecture seule.
   · https://docs.stripe.com/stripe-apps/components/badge.md?app-sdk-version=9 (non datée) « Needs immediate action,
   strong requirement to resolve » — page lue
   · problème : arc-en-ciel de statuts qui ne dit pas quoi faire · **à garder** (très adapté devis/factures/relances :
   « en retard » = urgent, « payée » = positive, « brouillon » = neutral).
8. Échelle d'espacement fermée : 2, 4, 8, 16, 24, 32, 48 px ; pas de polices libres, seulement des styles nommés.
   · https://docs.stripe.com/stripe-apps/style.md (non datée) « you can't choose arbitrary font faces and styles » —
   page lue · problème : dérive écran par écran · **à garder**.
9. Couleurs construites pour un contraste constant (CIELAB ; 4,5:1 petit texte, 3:1 grand texte).
   · https://stripe.com/blog/accessible-color-systems (15/10/2019) « Predictable accessibility » — page lue
   · problème : badges illisibles · **à garder**.
10. Page liste = titre, action principale, recherche, filtres, tri, tableau, pagination ; l'utilisateur choisit et
    ordonne les colonnes. · https://docs.stripe.com/stripe-apps/patterns/listpage.md (non datée) « Let users search,
    filter, sort, and browse records » — page lue · **à garder** (un seul gabarit pour devis, BC, factures, paiements).
11. Deux vides différents : « rien encore » (expliquer + une action de création) et « filtre sans résultat »
    (proposer d'effacer les filtres, jamais « créer ») ; erreur et chargement distincts du vide. Phrases < 14 mots.
    · https://docs.stripe.com/stripe-apps/patterns/empty-state.md (non datée) « The empty state must reflect why it
    isn't visible right now » ; confirmé par https://www.nngroup.com/articles/empty-state-interface-design/ (19/09/2021)
    « Totally empty states cause confusion » — pages lues · **à garder**.
12. Tableaux : 1re colonne lisible par un humain (pas un identifiant machine), ordre par importance, en-tête figé,
    surlignage au survol, actions jamais cachées au seul survol ; édition longue dans un panneau latéral plutôt qu'une
    fenêtre modale. · https://www.nngroup.com/articles/data-tables/ (03/04/2022) « Freeze header rows and header
    columns » — page lue · problème : perdre sa ligne, perdre le contexte · **à garder**. L'alignement à droite des
    montants n'est pas dans cet article (vu seulement en extraits : guide UE, Adobe Spectrum).

### Fiche, aperçu, éditeur de document

13. Fiche Attio : nom, infos clés et actions principales réunis en haut à gauche, attributs à gauche, commentaires en
    panneau, événements automatiques repliés. · https://attio.com/changelog/2026/record-page-redesign (28/05/2026)
    « Record name, key info, and primary actions in one place » — page lue · problème : chercher le bouton, historique
    noyé dans le bruit · **à garder** (replier les journaux automatiques du chatter).
14. Jusqu'à 6 « chiffres clés » en tête de fiche, pas plus.
    · https://attio.com/help/reference/managing-your-data/records/configure-record-pages (non datée) « display up to six
    attributes as highlight widgets » — page lue · **à garder** (total TTC, reste à payer, échéance, statut...).
15. Aperçu latéral depuis la liste, avec position « 1 sur 500 » et flèches pour passer au suivant.
    · https://attio.com/help/reference/managing-your-data/records/create-and-view-records (non datée) « without leaving
    your table or board » — page lue · problème : aller-retour liste/fiche pendant les relances · **à garder**.
16. Éditeur de facture Stripe : aperçu en direct, brouillon enregistré à la sortie.
    · https://stripe.com/blog/new-invoicing-features (12/05/2021) « preview invoices in real-time as you customize
    them » ; https://docs.stripe.com/invoicing/dashboard.md (non datée) « Whenever you exit the invoice editor, Stripe
    saves a draft » — pages lues · problème : découvrir le PDF trop tard, perdre sa saisie · **à garder**.
17. Mercury : la force lue est fonctionnelle et visible à l'écran : vues enregistrées prédéfinies, graphique au-dessus
    du tableau qui suit les filtres, édition groupée. Rien sur le style visuel.
    · https://mercury.com/blog/updated-transactions-page (29/07/2025) « spreadsheet-style capabilities » — page lue
    · **à garder** (vues « en retard », « à relancer », « ce mois »).
18. Cohérence par bibliothèque de composants et couleurs nommées par le sens (Ramp) ; réduction de palette chez Qonto.
    · https://builders.ramp.com/post/bootstrapping-a-ui-component-library (non datée) « everyone's feature looks and
    feels the same » ; https://www.figma.com/customers/how-qonto-reduces-lead-times/ (non datée) « We went from 138 to
    31 colours » — pages lues · **à garder** : c'est le moyen le moins cher d'être beau pour une petite équipe.
19. Pennylane, Qonto : les pages publiques lues montrent des vignettes produit et le suivi des statuts, sans détail de
    design exploitable. · https://pennylane.com/fr/logiciel-facturation (non datée) « Consultez le statut de vos factures
    en temps réel » ; https://qonto.com/en-de/invoicing/quotes « Track your quotes with status updates » — pages lues.

### Mouvement

20. Animations courtes, plus courtes encore si elles reviennent souvent : environ 100 ms (case, bascule), 200 à 300 ms
    (panneau, fenêtre). · https://www.nngroup.com/articles/animation-duration/ (09/02/2020) « the shortest time that an
    animation can take without being jarring » — page lue · **à garder** ; **à éviter** : animations décoratives.

### Beauté et facilité perçue

21. Un bel écran est perçu comme plus facile et fait pardonner les petits défauts, pas les gros ; il peut aussi cacher
    les problèmes pendant les tests. · https://www.nngroup.com/articles/aesthetic-usability-effect/ (03/02/2024, revue
    01/09/2026) « users' tendency to perceive attractive products as more usable » — page lue · **à garder** : juger la
    facilité en regardant faire (clics, temps), pas en demandant « c'est joli ? ».
22. Tractinsky, Katz et Ikar (2000) : corrélation forte beauté / facilité perçue, maintenue après usage.
    · https://academic.oup.com/iwc/article-abstract/13/2/127/898608 — extrait seulement.

### Écrans de référence (URL)

| Produit | Ce qu'on y voit | URL | État |
|---|---|---|---|
| Linear | barre latérale, en-têtes, inbox, thèmes | https://linear.app/changelog/2024-03-20-new-linear-ui | lue (images non vues) |
| Linear | rafraîchissement 2026 | https://linear.app/now/behind-the-latest-design-refresh | lue |
| Stripe | éditeur de facture (vidéo), duplication (image) | https://docs.stripe.com/invoicing/dashboard | lue |
| Stripe | gabarits liste et état vide | https://docs.stripe.com/stripe-apps/patterns/listpage | lue |
| Attio | fiche refaite | https://attio.com/changelog/2026/record-page-redesign | lue |
| Mercury | transactions : tableau, filtres, groupes | https://mercury.com/blog/updated-transactions-page | lue (images non vues) |
| Pennylane | vignettes ventes | https://pennylane.com/fr/logiciel-facturation | lue |
| Qonto | vignettes devis | https://qonto.com/en-de/invoicing/quotes | lue |
| Notion, Folk | aucune page de référence lue | — | non établi |

## 3. Voix d'utilisateurs (HN, anglais, commentaires publics)

Relevé partiel : les résultats de recherche n'ont été lus que sur leurs 100 000 premiers caractères.

- **Dashboard Stripe beau ou bon** : 7 auteurs distincts, 2012-2023 (karim79, old-gregg, hoofhearted, anichale, porker,
  controlHQ, plus ZloeSabo1 du fil 2021). bmelton parle du produit en général, non compté.
- **Dashboard Stripe critiqué** : 5 auteurs (dynofuz 2017 « not nearly as nice as their marketing » ; nodesocket 2015 ;
  benjamindc 2022 ; philfreo 2020 ; osrec 2021 sur le mobile « terrible »). Deux griefs sont d'usage plus que de beauté.
- **Linear beau** : 1 auteur (jeffbarg, 2021) = anecdote.
- **Écran chargé qui gêne** (GitLab) : 2 auteurs (JMTQp8lwXL, kyriakos) = anecdote.
- **Moche mais efficace à l'usage quotidien** (Gerrit, Magit) : q3k, synthc = anecdote.
- Aucune voix trouvée sur la beauté de Pennylane (forum), Attio, Qonto, Mercury, Ramp. Des avis Capterra/G2 existent
  (avis possiblement incités, extraits seulement) : non comptés.

Sources : https://hn.algolia.com/api/v1/search?query=Stripe%20dashboard%20design&tags=comment et
https://hn.algolia.com/api/v1/items/27278367 (pages lues).

## 4. Contre-arguments

- **La beauté ne rend pas forcément l'écran perçu comme plus facile.** Expérience à 80 personnes : la beauté n'a pas
  changé le jugement de facilité ; c'est la mauvaise utilisabilité qui a fait baisser la note de beauté.
  https://research.google/blog/is-beautiful-usable-what-is-the-influence-of-beauty-and-usability-on-reactions-to-a-product/
  (14/05/2012, Tuch et al.) « Successful products should be beautiful and usable » — page lue. Contredit en partie les
  constats 21-22. Conclusion prudente : corriger d'abord la facilité, la beauté ensuite.
- **Le beau peut masquer les défauts** en test (NN/g, constat 21).
- **Des outils laids sont aimés** par des utilisateurs quotidiens (anecdotes, §3).
- **Adoucir les contrastes (Linear 2026)** va à contre-sens de la lisibilité, et de leur propre hausse de contraste en
  2024. Plainte d'utilisateur sur Linear : aucune trouvée (requête « Linear redesign criticism low contrast hard to
  read » ; requêtes HN Algolia « Linear interface design dense », lecture partielle).
- **Plainte « refonte Stripe = moins d'information »** : aucune trouvée (requête « Stripe Dashboard redesign users
  complain harder to use less information whitespace »).

## 5. Zones minces ou contradictoires (round 2)

1. Personne n'a **regardé** les écrans : capturer Linear, Stripe, Attio, Mercury, Pennylane à la main et comparer aux
   écrans actuels. C'est le trou principal.
2. Nombre de tailles et graisses de texte : non établi. À mesurer sur des pages publiques ou sur un design system
   publié en entier (Stripe typography, Geist, Primer, Polaris), non lus ici.
3. Hauteur de ligne en pixels et densité confortable/compacte : non établies par une page lue.
4. Notion, Folk : aucune page lue. Ramp : rien sur ses tableaux. Pennylane/Qonto : rien de précis sur leur éditeur
   (centres d'aide non consultés).
5. Écran de création de **devis** avec aperçu : seul l'éditeur de facture Stripe est documenté.
6. Mobile (téléphone du commercial) : non couvert, une seule critique (Stripe mobile).
