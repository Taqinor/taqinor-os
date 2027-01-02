# R2 — Écran de saisie d'un devis / d'une facture à lignes (round 2)

Consultation faite le 01/01/2027. « Lue » = page ouverte avec WebFetch ; l'outil restitue la page via un petit modèle,
les citations sont celles qu'il a rendues (à revérifier à l'œil avant de les montrer à un tiers). « Extrait » = résultat
de recherche seulement : ne fonde rien. Les constats déjà établis au round 1 ne sont pas répétés (E1 : validation à la
sortie du champ, pas de `type="number"`, cibles tactiles ; F1 : modèles Odoo, options en bas de devis).

## 1. Ce qui a été cherché

**Requêtes (21 sur 25)** : éditeur de devis Zoho (x2) ; Pennylane (x2) ; PandaDoc tableaux de prix ; Qonto (x2) ; Sellsy ;
autosave contre sauvegarde manuelle ; aperçu en direct contre formulaire ; saisie au clavier en grille ; patrons
d'autosave ; virgule décimale ; forum Odoo lignes ; éditeur Stripe ; Tab contre pointage ; total affiché et détection
d'erreur ; récupération de brouillon ; lignes sur téléphone ; inconvénients de l'aperçu côte à côte ; brouillon perdu.

**Pages lues** : Stripe (Dashboard invoicing, billet de blog 2021, « preview » API, sans rapport avec l'éditeur) ;
Pennylane (18642 créer un devis, 18862 créer une facture, 225076 FAQ éditeur, 219936 mobile) ; Odoo 18 (create_quotations,
quote_template, pricing) ; Zoho Books (devis, factures) ; 1 fil Zoho CRM ; PandaDoc (developers, pricing tables) ;
GitLab Pajamas (saving and feedback) ; Primer (saving) ; VA.gov (autosave) ; React Aria (number field) ; W3C APG (grid) ;
NN/g (input steppers) ; Xero Product Ideas (2 pages) ; QuickBooks Community (1 fil) ; QuickFile (1 fil).

**Sources refusées ou inaccessibles** : support.pandadoc.com, hc.pandadoc.com, www.pandadoc.com, help.qonto.com,
developer.chrome.com, igvita.com, research.gold.ac.uk (nom non résolu) ; support-fr.qonto.com, discovery.ucl.ac.uk (403) ;
dblp.org (blocage anti-robot) ; oda.oslomet.no (redirection inutilisable) ; archive.nyu.edu (503) ; PDF York (texte
illisible) ; 404 : zoho.com/.../create-quote.html et create-invoice.html, design.va.gov/.../save-in-progress, page Odoo
« discount ». Aucun contournement. **Sellsy et Qonto ne sont donc pas étudiés** ; l'éditeur PandaDoc presque pas.

Produits étudiés sur documentation officielle : Pennylane, Stripe, Odoo 18, Zoho Books.

## 2. Constats

Format : constat · preuve · problème résolu · verdict.

### Brouillon, enregistrement, récupération

1. L'enregistrement automatique qui écrit directement dans le document est rejeté par une partie des utilisateurs : l'idée
   Xero « pouvoir couper l'autosave » affiche 487 votes, statut « Not in pipeline ». ·
   https://productideas.xero.com/forums/967115-invoices-quotes/suggestions/47696732-new-invoicing-option-to-switch-autosave-off
   (commentaires 06/2025-11/2026) « inadvertent changes get saved and we have no way of stopping that! » · lue. · Une
   frappe accidentelle modifie le document sans retour possible. · **À éviter** : écraser en silence. Autosave vers un
   brouillon, avec « revenir à la dernière version enregistrée ».
2. Dommages secondaires cités dans le même fil : numéros consommés ou mal placés, brouillons en double, historique noyé. ·
   même page et `?page=6` (02-03/2025) « it floods the 'history' with useless commits » ; « there is no way to delete that
   invoice without messing up the invoice numbers flow » · lues. · Historique illisible, trous de numérotation. · **À
   garder** : pas de numéro avant une action explicite, pas de brouillon pour un écran vide, une seule entrée d'historique
   par session d'édition.
3. Perdre la saisie existe aussi sans autosave : session expirée au moment d'enregistrer, une demi-journée de devis
   perdue. · https://community.quickfile.co.uk/t/changes-on-estimate-when-logged-out/5351 (02-17/12/2014, ancien) « any
   changes you made will be lost » (réponse de l'éditeur) · lue. Correctif livré : session maintenue tant que la saisie
   n'est pas enregistrée ; un utilisateur propose de restaurer l'écran après reconnexion. · **À garder** : copie locale du
   brouillon + reconnexion sans perdre l'écran.
4. Patron GitLab : autosave pas recommandé sur un formulaire entier, ni pour des données à effet financier ; état près du
   contenu, échec affiché avec « réessayer » jusqu'au succès ; brouillons avec « Saving… » puis « Saved » horodaté. ·
   https://design.gitlab.com/patterns/saving-and-feedback (non datée) « should be applied to each input individually and
   not to forms » · lue. · Doute sur ce qui est enregistré. · **À garder** : brouillon = autosave horodaté ; devis déjà
   envoyé = enregistrement explicite.
5. Primer (GitHub) : enregistrement explicite pour les champs texte ; ne pas mélanger les deux modes dans un formulaire ;
   en cas d'erreur, garder la saisie ; alerte de sortie native (`beforeunload`) à message générique. ·
   https://primer.style/ui-patterns/saving (non datée) « the user's data should be preserved in the form » · lue. · Saisie
   effacée après une erreur serveur. · **À garder**.
6. Stripe enregistre un brouillon à la sortie de l'éditeur ; Pennylane (facture) seulement au clic « Enregistrer », et sa
   page devis ne parle d'aucun autosave. · https://docs.stripe.com/invoicing/dashboard (non datée) « Whenever you exit the
   invoice editor, Stripe saves a draft. » · lue. · Quitter l'écran sans tout perdre. · **À garder** au minimum.
7. Sur téléphone, `beforeunload` ne serait pas fiable ; sauvegarder quand la page passe en arrière-plan
   (`visibilitychange`, `pagehide`). · developer.chrome.com · **extrait seulement** (pages inaccessibles). · Appel entrant
   pendant la saisie. · **À vérifier avant de construire**.

### Lignes : ajouter, ordonner, grouper, dupliquer

8. Socle commun : produit choisi dans la ligne, sections nommées, notes, poignée de glisser. Odoo : « Add a product / Add
   a section / Add a note » et poignée à gauche. ·
   https://www.odoo.com/documentation/18.0/applications/sales/sales/sales_quotations/quote_template.html (v18, non datée)
   « Drag lines into position using the handle on the left » · lue (restitution de l'outil). · Devis long illisible. · **À
   garder**.
9. Sous-total automatique par section (Pennylane) ; ligne d'en-tête ou de sous-total insérable sous n'importe quelle ligne
   (Zoho). · https://help.pennylane.com/fr/articles/18642-creer-un-devis (non datée) « un sous-total est automatiquement
   calculé pour chaque section » · lue. · Lecture par lot (panneaux, onduleur, pose). · **À garder**.
10. Deuxième voie d'ajout : un catalogue plein écran (Odoo, filtres par catégorie et attributs) ou « ajouter en masse »
    (Zoho factures). · https://www.zoho.com/us/books/help/invoice/ (non datée) « add multiple items at once » · lue ;
    Odoo create_quotations, lue. · 12 lignes ajoutées une par une. · **À garder** : sélection multiple ; le catalogue plein
    écran est de trop pour un petit catalogue (jugement).
11. N'ajouter qu'en fin de liste est un grief : il faut insérer au milieu. ·
    https://help.zoho.com/portal/en/community/topic/quotes-module-needs-ability-to-insert-products-or-reorder-product-line-items
    (non datée, Zoho CRM) « add items but only at the end of the list » · lue ; 1 voix = **anecdote**. · Supprimer et
    ressaisir pour réordonner. · **À garder** : insérer ici, dupliquer la ligne, monter / descendre.
12. La duplication vue dans les docs lues porte sur le DOCUMENT, pas sur la ligne (Stripe, Pennylane). Stripe ne recopie
    pas les produits, prix, remises ou taxes supprimés ou archivés. · docs.stripe.com (ci-dessus) « deleted (or archived)
    products, prices, coupons, discounts » ; Pennylane 18862 (grisé pour acompte et solde) · lues. · Devis proche d'un
    ancien. · **À garder**, mais signaler à l'écran les lignes écartées ou le prix changé, jamais en silence.

### Options et variantes

13. Pennylane ne sait pas mettre une option hors total ; le contournement est du texte libre. ·
    https://help.pennylane.com/fr/articles/18642-creer-un-devis « sans les inclure dans le montant total du devis » · lue.
    · Proposer une batterie sans gonfler le total. · **À éviter** ce manque.
14. Odoo : onglet « Optional Products » séparé des lignes, rendu en section en bas, ajoutable par le client. · quote_template
    (lue) « Optional products appear as a section on the bottom » · même problème. · **À garder** : option = ligne marquée,
    hors total, visible au même endroit.
15. PandaDoc distingue ligne optionnelle et section « choix unique » ; en choix unique, la première ligne est sélectionnée
    par défaut et l'option par ligne n'existe pas. · https://developers.pandadoc.com/docs/working-with-pricing-tables (maj
    15/04/2026) « Rows cannot be set as optional in a multichoice section. » · lue. · Variantes « avec / sans batterie ». ·
    **À garder** : deux notions distinctes (à ajouter / à choisir).

### Remises

16. Remise par ligne ET globale, en montant ou en % (Pennylane, Zoho). La remise globale Pennylane se règle à part, dans les
    personnalisations / le récapitulatif. · Pennylane 18642 « Appliquez des remises en montant ou en pourcentage » ; FAQ
    225076 ; Zoho factures « Percentage (%) » / « Amount » · lues. · Calculer la remise à la main. · **À garder**, remise
    globale à côté des totaux (choix de placement : jugement).

### Montants, virgule, clavier

17. React Spectrum / Aria a abandonné le champ numérique natif : champ texte + `inputMode`, analyse selon la langue
    (séparateur décimal, de milliers), collage d'une valeur déjà formatée accepté. ·
    https://react-aria.adobe.com/blog/how-we-internationalized-our-numberfield (non datée) « can both be typed manually and
    pasted from a pre-formatted value » · lue. Piège : le clavier iOS n'a pas de signe moins. · « 12 500,50 » collé depuis
    un mail refusé ou lu 12,5. · **À garder** : accepter virgule, point et espaces ; reformater à la sortie du champ.
    (Le choix « point ou virgule » selon l'appareil sur iPhone n'est qu'en extrait : tester sur un vrai appareil.)
18. Grille éditable (W3C) : Entrée ou F2 ouvre la saisie, Échap en sort (et peut annuler), flèches en navigation, Tab entre
    widgets. · https://www.w3.org/WAI/ARIA/apg/patterns/grid/ (non datée) « restores grid navigation » · lue. · Saisie sans
    souris prévisible. · **À garder** : Échap annule la cellule ; « Entrée ajoute une ligne » n'est PAS dans ce patron et
    aucune des docs produit lues ne la décrit : convention maison à afficher à l'écran.
19. Tab contre pointage pour naviguer dans un formulaire (20 participants, HCII 2023) : pas de différence de temps de
    remplissage, pointage plus rapide pour corriger, préférence pour Tab. · https://doi.org/10.1007/978-3-031-35681-0_20 ·
    **extrait seulement**, ne fonde rien. · — · Soigner les deux : Tab pour saisir, clic direct sur le champ pour corriger.
20. Steppers +/- : pour des valeurs qui varient peu autour d'une valeur fréquente ; pas pour des quantités continues. ·
    https://www.nngroup.com/articles/input-steppers/ (11/11/2018) « Avoid steppers for continuous quantities. » · lue. ·
    Corriger « 1 » en « 2 » au doigt. · **À garder** sur téléphone pour les quantités entières (gros boutons) ; **à éviter**
    pour prix, mètres de câble.

### Aperçu, totaux, téléphone

21. Aperçu : Stripe annonce un aperçu en temps réel ; Pennylane a un bouton « Aperçu PDF » à la demande ; Odoo un bouton
    « Preview » de la vue client. · https://stripe.com/blog/new-invoicing-features (12/05/2021) « preview invoices in
    real-time as you customize them » · Pennylane 18642, Odoo create_quotations · lues. · Découvrir une erreur après envoi.
    · **À garder** : l'aperçu est indispensable ; le « en direct permanent » n'est pas prouvé. Avec un PDF de 3 pages
    généré par serveur : bouton « Aperçu » fidèle plutôt qu'une imitation HTML qui divergerait (jugement).
22. Téléphone : Pennylane propose un flux réduit (client, dates, produits, remise, enregistrer, puis envoyer) ; sections,
    réorganisation et aperçu n'y sont pas mentionnés. ·
    https://help.pennylane.com/fr/articles/219936-gerer-les-achats-les-ventes-et-les-outils-dans-l-application-mobile (non
    datée) · lue (restitution, sans citation mot pour mot utile). · Faire un devis simple en visite. · **À garder** : sur
    téléphone, carte par ligne, total collant, fonctions rares absentes.
23. Saisie rapide et vérification : dans une tâche de recopie de nombres (22 participants, UCL, 2015), une interface
    familière et rapide décourageait la relecture. · recherche (Wiseman et al.) · **extrait seulement** (page 403). · — ·
    Piste : rendre le total et la ligne modifiée bien visibles ; **non prouvé** ici.

### Études chiffrées

Aucune étude **lue** ne mesure la saisie de devis à lignes, l'autosave contre le bouton, ou l'aperçu en direct. Je ne
fournis donc aucun gain chiffré. Les chiffres d'éditeurs (« 80 % plus rapide ») vus en extrait n'ont pas de méthode.

## 3. Voix d'utilisateurs

| Thème (problème) | Auteurs distincts | Fils | Langue / source / période | Poids |
|---|---|---|---|---|
| L'autosave change le document sans que je le veuille (pas de retour, numéros, doublons, historique) | au moins 24 (11 page 1 + 13 nouveaux nettement hostiles page 6) | 1 idée, 2 pages lues | anglais, forum d'idées Xero, 02/2025-11/2026 | solide pour Xero ; un seul produit, public auto-sélectionné |
| J'ai perdu ma saisie en enregistrant / session expirée | 3 (Kim763 ; unclechunk ; thechip) | 2 | anglais, forums éditeurs, 2014 et 2023 | faible mais au seuil |
| Insérer / réordonner des lignes | 1 | 1 | anglais, Zoho CRM, non daté | anecdote |

À noter dans le même fil Xero : une voix (Tom Hallam, 25/11/2026) dit aussi qu'on perd du travail « when someone forgets
to click Save ». Les dates et citations Xero viennent de la restitution de l'outil : à revérifier à l'œil.

## 4. Contre-arguments

- **« L'autosave est une évidence »** : contredit par le constat 1 (487 votes). Mais le contraire est vrai aussi : sans lui,
  on perd du travail (constat 3 : QuickFile ; QuickBooks https://quickbooks.intuit.com/community/other-questions-9/invoice-lost-while-selecting-save-draft-81027,
  14/01/2023, « at least 10 times » restitué). La synthèse « brouillon automatique et récupérable, document publié à
  enregistrement explicite » est mon jugement, non mesuré.
- **« Aperçu en direct à côté »** : des utilisateurs d'éditeurs (texte, thèmes web, pas des factures) se plaignent d'un
  écran coupé en deux et trop étroit (MultiMarkdown, Flarum, Shopify) : **extraits seulement**. Aucun contre-exemple
  propre à la facturation trouvé (requête « live preview side by side drawbacks invoice »).
- **Clavier partout** : l'extrait HCII 2023 ne montre aucun gain de temps de Tab sur le pointage.
- **Sections, options, choix unique** : aucune source disant qu'elles gênent une petite équipe (non cherché à part).

## 5. Zones minces

1. Sellsy, Qonto, éditeur PandaDoc (Quote builder) : non lus. Le retrait annoncé des « Pricing tables » PandaDoc fin 2028
   n'est qu'en extrait.
2. Aucune doc lue ne décrit l'ajout de ligne au clavier, la recherche produit dans la cellule (tolérance aux fautes,
   récents, prix affiché) ou le comportement Tab : à essayer en vrai dans les produits (compte d'essai, hors de cette lane).
3. Totaux collants, arrondis TTC/HT ligne par ligne : rien lu.
4. Récupération après plantage (copie locale, écran « restaurer le brouillon », conflit entre deux appareils) : aucune
   source lue sur la présentation.
5. Virgule décimale sur claviers Android / iPhone réglés en français : à tester sur appareil.
