# E1 — Facilité d'usage d'un outil de gestion utilisé toute la journée (round 1)

Consultation faite le 01/01/2027. « Lue » = page ouverte avec WebFetch ; l'outil restitue la page via un petit modèle,
les citations sont donc celles qu'il a rendues (à revérifier avant de les afficher à un tiers). « Extrait » = résultat de
recherche seulement : ne fonde rien, indiqué pour le round 2.

## 1. Ce qui a été cherché

**Requêtes (22 sur 25)** : NN/g data tables ; Baymard validation en ligne ; Wroblewski inline validation ; Polaris index
table / vues enregistrées ; palette de commandes et raccourcis (études) ; Lane et al. raccourcis ; Baymard claviers mobiles ;
WebAIM Million 2026 ; formulaire une ou deux colonnes ; Baymard filtres appliqués ; NN/g vues enregistrées ; indicateurs de
statut ; densité des lignes ; autosave ; logiciels de devis (plaintes) ; délai de réponse et prochaine action ; article Adobe
tableaux mobiles ; forum Odoo lignes de devis ; Atlassian empty state ; chiffres tabulaires ; Hacker News saisie au clavier ;
NN/g autocomplétion.

**Pages lues** : NN/g (data-tables, errors-forms, empty-state, response-times, skeleton-screens, mobile-tables,
confirmation-dialog, applying-filters, complex-application-design, ui-accelerators, touch-target-size, slips) ; GOV.UK
(question-pages, text-input, error-summary) ; W3C WCAG 2.2 (2.5.8, 1.4.3, 1.4.11, 2.4.11, 2.1.4) ; Carbon, sources
officielles sur GitHub (data-table, status-indicator) ; Atlassian empty state ; A List Apart (Wroblewski) ; Smashing
Magazine ; Adobe Research (résumé) ; WebAIM Million ; documentation Odoo 18 (activités) ; Pipedrive (rotting) ; 3 fils du
forum Odoo ; 2 fils Hacker News.

**Sources refusées ou inaccessibles** : cxl.com (403), dl.acm.org (403), data.europa.eu (403) ; baymard.com,
speero.com, carbondesignsystem.com (nom non résolu) ; polaris-react.shopify.com (redirige vers shopify.dev, guide
non lu) ; PDF GI2010 Hendy (texte illisible) ; un article NN/g deviné (404). Aucun contournement (Carbon : dépôt
officiel de l'éditeur).

## 2. Constats

Format : constat · preuve · problème résolu · verdict.

### Listes et tableaux

1. Les filtres doivent être visibles, rapides, et les filtres actifs signalés. · https://www.nngroup.com/articles/data-tables/ (03/04/2022) « discoverable, quick, and powerful » · lue. · Croire qu'un devis manque alors qu'un filtre le cache. · **À garder** (puces retirables + compteur de résultats).
2. L'édition en ligne ne convient qu'aux tableaux étroits ; pour voir ou modifier une fiche sans perdre la liste, un panneau latéral non modal vaut mieux qu'une modale. · même page « works only if the table is narrow » · lue (panneau latéral : extrait). · Perdre sa place dans la liste. · **À garder** : panneau latéral sur la liste des devis ; **à éviter** : modifier tout un devis en cellules.
3. Actions groupées : cases à cocher, barre d'actions qui apparaît, sortie explicite ; pendant la sélection, désactiver les actions de ligne. · https://raw.githubusercontent.com/carbon-design-system/carbon-website/main/src/pages/components/data-table/usage.mdx (non datée) · lue. · Répéter le même geste 20 fois ; agir sur la mauvaise cible. · **À garder**, seulement pour les gestes réels (relancer, exporter, marquer payé).
4. Actions de ligne : moins de trois → icônes visibles, sinon menu ; barre d'outils de cinq actions au plus. · même page Carbon « Include up to five actions » (reformulation proche) · lue. · Boutons partout, action principale noyée. · **À garder**.
5. Filtrage : immédiat pour explorer, avec bouton « Appliquer » quand on sait ce qu'on veut ou que c'est lent (mobile). · https://www.nngroup.com/articles/applying-filters/ (07/02/2016) « Use interactive filters if your users are exploratory in their search. » · lue. · Écran qui saute à chaque clic sur réseau lent. · **À garder** : immédiat au bureau, groupé sur téléphone.
6. Densité : aucune étude trouvée comparant lignes compactes et confortables sur ordinateur. Sur téléphone, une étude Adobe (590 participants, plus de 14 000 essais) existe ; ses effets chiffrés n'ont pas été lus. · https://research.adobe.com/publication/web-table-formatting-affects-readability-on-mobile-devices (30/04/2023) « over 14,000 trials from 590 participants » · lue (résumé) ; « moins de marge interne + en-tête figé = plus rapide » : extrait seulement. · — · Réglage de densité : **non prouvé**, ne pas le vendre comme un gain.
7. Quand le tableau dépasse l'écran, figer l'en-tête et la colonne d'identité ; survol ou zébrures pour garder la ligne. · NN/g data-tables · lue. · Lire un montant sur la mauvaise ligne. · **À garder**.
8. Vues enregistrées (« Mes devis à relancer ») : patron documenté par Shopify Polaris (onglets renommables, vue « Tous » verrouillée), mais aucune étude chiffrée trouvée. · https://polaris-react.shopify.com/components/selection-and-input/index-filters · extrait seulement. · Refaire les mêmes filtres chaque matin. · **Plausible** ; commencer par 3 à 4 vues fixes.

### Formulaires longs, lignes et montants

9. Validation en ligne : meilleure version contre validation à l'envoi, +22 % de réussite, −22 % d'erreurs, −42 % de temps (22 participants, formulaire d'inscription). · https://alistapart.com/article/inline-validation-in-web-forms/ (01/09/2009) « 22 average users aged 21 to 49 » (reformulation proche) · lue. · Découvrir les erreurs à la fin. · **À garder** avec réserve : petit échantillon, ancien, pas un devis.
10. Valider à la sortie du champ, jamais à l'entrée ni pendant la frappe ; valider pendant la saisie a fait perdre 7 à 10 s et produit plus d'erreurs. · même article · lue. Appuyé par https://www.nngroup.com/articles/errors-forms-design-guidelines/ (03/02/2019, revu 12/12/2024) · lue. · Messages rouges avant d'avoir fini de taper. · **À garder**.
11. Message d'erreur à côté du champ, avec icône en plus de la couleur ; en plus, un résumé en tête qui prend le focus et renvoie à chaque champ. · NN/g errors-forms « explicit, human-readable, polite, precise, and give constructive advice » · https://design-system.service.gov.uk/components/error-summary/ « Always show an error summary when there is a validation error » · lues. · Sur un devis long, ne pas trouver le champ qui bloque. · **À garder**.
12. Montants et quantités : pas de `type="number"` (la molette change la valeur) ; `inputmode="decimal"` ; préfixe/suffixe hors du champ et unité aussi dans le libellé ; accepter l'unité tapée par l'utilisateur. · https://design-system.service.gov.uk/components/text-input/ (non datée) « Do not use <input type="number"> unless your user research shows » · lue. · Montant modifié sans le vouloir ; mauvais clavier sur téléphone. · **À garder**. Attention : `inputmode="decimal"` et virgule française non vérifiés.
13. Valeurs par défaut raisonnables pour le travail répétitif ; les experts font des lapsus parce qu'ils sont en pilote automatique. · https://www.nngroup.com/articles/slips/ (23/08/2015) « start by offering reasonable defaults » · lue. · Ressaisir TVA, conditions, validité ; erreurs d'inattention. · **À garder** (défauts visibles et modifiables).
14. Ne jamais redemander une information déjà donnée ; marquer les champs facultatifs plutôt que des astérisques. · https://design-system.service.gov.uk/patterns/question-pages/ « do not ask a user to re-enter information » · lue. · Recopier le lead dans le devis. · **À garder**. « Une question par page » vise le grand public occasionnel : **à éviter** pour un commercial expert.
15. Une colonne plutôt que deux : environ 15 s plus vite (702 participants, 2016), mais HubSpot a mesuré +22 % de conversion en deux colonnes. · https://conversionxl.com/research-study/form-field-usability/ · extrait seulement (page 403). · — · **Contradictoire** ; ne rien fonder dessus.
16. Enregistrement automatique : état visible (« enregistré à… »), données conservées si l'échec, ne pas mélanger auto et bouton « Enregistrer » dans un même formulaire. · https://design.va.gov/components/form/autosave et brouillon Primer · extraits seulement. · Perdre un devis après une interruption. · **Plausible**, à lire au round 2. Appui lu : NN/g applications complexes (08/11/2020) sur la perte de travail et les « frequent interruptions to their work ».

### Statut et prochaine action

17. Un statut combine couleur + forme/icône + texte ; la couleur seule ne suffit pas. · https://raw.githubusercontent.com/carbon-design-system/carbon-website/main/src/pages/patterns/status-indicator-pattern/index.mdx « Relying solely on color to convey status is insufficient. » · lue (la page dit à la fois « trois » et « deux » indices minimum). · Confondre payé / en retard. · **À garder**.
18. Rendre l'échéance lisible d'un coup d'œil : Odoo colore en vert (à venir), orange (aujourd'hui), rouge (en retard) et propose l'activité suivante après la précédente. · https://www.odoo.com/documentation/18.0/applications/essentials/activities.html (v18, non datée) « activities appearing red are overdue » · lue. · Devis envoyés jamais relancés. · **À garder**, avec texte en plus de la couleur.
19. Pipedrive marque en rouge les affaires sans mouvement au-delà d'un seuil par étape. · https://support.pipedrive.com/en/article/the-rotting-feature (non datée) « idle for too long » · lue. Documentation d'éditeur, aucune mesure d'effet. · Devis dormants invisibles. · **À garder** (âge du devis envoyé).

### Attente, vide, erreur

20. Seuils : 0,1 s paraît instantané, 1 s garde le fil, 10 s est la limite d'attention. · https://www.nngroup.com/articles/response-times-3-important-limits/ (01/01/1993, actualisé 2014) « keeping the user's attention » · lue. · Double clic, doute sur l'enregistrement. · **À garder** comme budget (PDF : indiquer la progression).
21. Sous 1 s, ni squelette ni roue ; 2 à 10 s, squelette (page) ou roue ; au-delà de 10 s, barre avec estimation. · https://www.nngroup.com/articles/skeleton-screens/ (04/06/2023, revu 02/09/2026) « skeleton screens or spinners aren't necessary » · lue. · Clignotements ou écran figé. · **À garder**.
22. Un état vide dit ce qui se passe, ce qui irait là, et offre l'action directe ; ne jamais afficher « aucun résultat » pendant le chargement. · https://www.nngroup.com/articles/empty-state-interface-design/ (non datée par l'outil) · lue. Atlassian : peu de boutons, libellés verbes, distinguer « tout est traité » de « jamais utilisé ». https://atlassian.design/foundations/content/designing-messages/empty-state · lue. · Croire à une panne. · **À garder** (trois cas : jamais rien, filtre vide, erreur avec « Réessayer »).
23. Confirmer seulement les actions graves et irréversibles ; préférer « Annuler ». · https://www.nngroup.com/articles/confirmation-dialog/ (18/02/2018, revu 07/08/2026) « if you warn people too much, they stop paying attention » · lue. · Valider sans lire. · **À garder** : confirmer envoi au client, encaissement, annulation de facture ; rien d'autre.

### Clavier, raccourcis, recherche

24. Les accélérateurs sont des chemins en plus, jamais obligatoires, sur les gestes répétés ; affichés près de la commande ; ne pas écraser les raccourcis du navigateur. · https://www.nngroup.com/articles/ui-accelerators/ (18/10/2024) « Accelerators should be readily available, yet easy to ignore. » (reformulation proche) · lue. · Lenteur des experts sans pénaliser le débutant. · **À garder**.
25. Les utilisateurs n'adoptent pas d'eux-mêmes les raccourcis, même après des années. · Lane et al., IJHCI 18(2), 2005, https://dblp.uni-trier.de/rec/journals/ijhci/LaneNPS05.html · extraits de travaux citants seulement. · — · Ne pas compter sur des raccourcis cachés. Aucune étude contrôlée trouvée sur les palettes de commandes : **gain non prouvé**.
26. Un raccourci à une seule lettre doit pouvoir être désactivé, remappé, ou n'agir qu'au focus (niveau A). · https://www.w3.org/WAI/WCAG22/Understanding/character-key-shortcuts.html « A mechanism is available to turn the shortcut off; » · lue. · Action déclenchée par dictée ou frappe hasardeuse. · **À garder** : Ctrl/Alt + touche.

### Téléphone

27. Tableaux sur téléphone : lisible sans zoom, première colonne figée, défilement horizontal signalé, possibilité de choisir les données ; concevoir d'abord le grand écran puis adapter. · https://www.nngroup.com/articles/mobile-tables/ (17/09/2017) « Items need to be legible without requiring the user to zoom in. » · lue. · Liste des devis illisible en visite. · **À garder** (cartes ou 2-3 colonnes : client, montant, statut).
28. Cible tactile : NN/g recommande 1 cm × 1 cm ; le minimum légal AA est 24 × 24 px CSS (exceptions d'espacement). · https://www.nngroup.com/articles/touch-target-size/ (05/05/2019) « minimum size should be 1cm × 1cm » · https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html · lues. · Toucher « Supprimer » au lieu de « Modifier ». · **À garder** : 24 px = plancher, viser ~44 px au tactile (44 : convention, non vérifiée ici).

### Accessibilité

29. Contraste : texte 4,5:1, grand texte 3:1 ; contours de champs, états et icônes utiles 3:1. · https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html et .../non-text-contrast.html « at least 3:1 against adjacent color(s) » · lues. · Gris pâle illisible au soleil ou en fin de journée. · **À garder**.
30. C'est l'erreur la plus fréquente du web : 83,9 % des pages d'accueil ont du texte peu contrasté, 51 % des libellés de champ manquants. · https://webaim.org/projects/million/ (données 02/2026, maj 30/03/2026) · lue. Pages d'accueil publiques, pas des ERP. · — · **À contrôler** automatiquement.
31. L'élément au focus ne doit pas être entièrement caché par un en-tête ou un pied collant. · https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html « the component is not entirely hidden due to author-created content » · lue. · Barre de totaux collante qui masque la ligne en saisie au clavier. · **À garder** (marge de défilement).

## 3. Voix d'utilisateurs (la lane n'en porte qu'un complément)

- **Saisie au clavier plus rapide qu'une interface web à clics et à allers-retours** (problème : chaque geste répété coûte un déplacement de souris et une attente). Au moins 8 auteurs distincts, 2 fils, anglais, Hacker News, 02/2024 et 11/2025 : https://news.ycombinator.com/item?id=39230173 (candiddevmike, ewhanley, tibbon, 303uru, NotYourLawyer, Ensorceled) et https://news.ycombinator.com/item?id=45824673 (conductr, noir_lord). Public technique, souvenirs, aucune mesure. Lues. Contre-voix : matsemann (un terminal expert restait lent), andix (le web peut être rapide).
- **Saisie des lignes de commande lente ou pénible** : 2 auteurs (Scott Hart, fenêtre surgissante « I need the order entry to be faster. » ; Hasan Tayfur Terzioğlu, ralentissement avec beaucoup de lignes) = **anecdote**. Forum Odoo, anglais, dates non affichées. Lues. https://www.odoo.com/forum/help-1/v8-quotation-product-input-91942 ; https://www.odoo.com/forum/help-1/onchange-performance-issue-on-order-lines-or-invoice-lines-in-odoo-ce-12-149895
- **Focus clavier invisible sur « Ajouter un produit »** : 1 auteur = **anecdote**. https://www.odoo.com/forum/help-1/creating-so-using-keyboard-tab-291834 (non daté), lue.

## 4. Contre-arguments

- Raccourcis et palette : peu adoptés spontanément (constat 25) ; pour 2 ou 3 personnes, Tab / Entrée et le focus visible rapportent sans doute plus (jugement, non mesuré).
- Vitesse « clavier » : l'avantage tient aussi à l'habitude et à la latence ; un débutant va plus vite à la souris (commentaire HN).
- Validation en ligne : Smashing (21/09/2022, lue, https://www.smashingmagazine.com/2022/09/inline-validation-web-forms-ux/) : « Live validation often kicks in too early or too late. » ; l'étude Wroblewski elle-même dit qu'elle aide peu sur les champs faciles.
- Une colonne : résultat HubSpot inverse (constat 15, extraits).
- Statut coloré / « pourrissement » : aucune preuve d'effet sur le taux de relance trouvée (requête « lead response / next activity » : seulement des chiffres de vitesse de réponse aux prospects, d'origine fragile, non repris ici).
- Densité : les vendeurs offrent un choix (Adobe Analytics), aucune preuve qu'il soit utile (extrait).

## 5. Zones minces à creuser au round 2

1. Aucune étude sur la **saisie de devis à lignes** (ajout de ligne au clavier, recherche produit, totaux collants, réordonnancement, duplication d'un devis).
2. **Vues enregistrées, palette de commandes, recherche globale, éléments récents** : patrons d'éditeurs, pas de mesures.
3. **Densité et chiffres alignés** : alignement à droite des montants et chiffres tabulaires vus en extraits seulement ; article Adobe complet non lu.
4. **Autosave / brouillons** : sources en extrait seulement.
5. Baymard (filtres appliqués « 28 % des sites ne les montrent pas », claviers mobiles « 54 % » en 2015) : extraits seulement, site inaccessible.
6. Polaris (IndexTable mobile, vues) : guide non lu.
7. Devis et encaissement **sur téléphone** et en français (virgule décimale, « MAD », libellés longs) : rien de spécifique trouvé.
