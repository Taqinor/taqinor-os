# R2 — Listes et « que faire aujourd'hui » (round 2)

Consulté le 01/01/2027. « Lue » = page ouverte avec WebFetch ; WebFetch restitue la page via un petit modèle, les citations
sont celles qu'il a rendues (à revérifier avant tout affichage à un tiers). « Extrait » = résultat de recherche seulement :
ne fonde rien. Ce qui est déjà dans r1 (NN/g tableaux, Carbon actions de ligne, Attio aperçu latéral, HubSpot onglets
devis, Odoo activités colorées) n'est pas répété ; renvoi « r1 ».

## 1. Ce qui a été cherché

**Recherches : 25 sur 25** : navigation contre recherche (Bergman) x2 ; usage des palettes de commandes ; adoption des vues
enregistrées ; typographie Polaris, Linear ; Pennylane ; file unique contre listes ; calculs de colonne Attio ; densité
Cloudscape ; totaux Odoo x2 ; personnalisation (Findlater) ; CommandMaps ; alignement des nombres ; activités Pipedrive ;
Qonto ; liste de travail de recouvrement ; recherche Attio ; tableaux Material ; demandes de totaux ; densité mesurée ;
totaux Pipedrive ; colonnes figées HubSpot ; listes sur téléphone.

**Pages lues** : Linear (custom-views, display-options, inbox, my-issues, search) ; Stripe (dashboard/basics, search,
invoices/manage) ; Attio (table views, navigation) ; HubSpot (view-and-filter-records, customize-index-page-columns,
use-task-queues, 2 fils communauté) ; Pipedrive (list-view, red number, totaux) ; Odoo 18 (search, view_architectures,
partie liste) ; Pennylane (chercher/filtrer, exporter) ; Cloudscape (table view, content density) ; Carbon (data-table
style) ; GOV.UK table ; A List Apart (typographie des tableaux) ; Geist typography ; Shopify (index-table) ; Crossref
(résumé Bergman 2008) ; White Rose (résumé Benn 2015) ; CommandMaps (résumé) ; Xero Ideas ; forum Zoho.

**Sources refusées ou illisibles** (aucun contournement) : cris.openu.ac.il (403), repository.mmu.ac.uk (403) ;
tau.ac.il, cloudscape.aws.dev, primer.style, polaris.shopify.com, archive.uie.com, m2.material.io (nom non résolu) ;
PDF is.biu.ac.il (illisible) ; cir.nii.ac.jp (vide) ; 404 : linear.app/docs/peek, attio create-and-manage-views,
spectrum.adobe.com/page/table, Pipedrive activities-list-view et the-summary-bar, HubSpot customize-the-columns ;
polaris-react.shopify.com redirige vers une page sans le contenu.

## 2. Constats

Format : constat · preuve · problème résolu · verdict (petite équipe, toute la journée).

### Vues, onglets, réglages par défaut

1. Le modèle commun est « vue partagée par défaut + réglage personnel » : chez Linear un changement d'affichage ne vaut
   que pour soi, sauf « Set as default » pour tous, avec « Reset to default ». · https://linear.app/docs/display-options
   (non datée, lue) « Set as default » · Un collègue qui casse la liste de l'autre. · **À garder** : le directeur fixe les
   vues, chacun peut trier sans les abîmer.
2. Odoo : tout filtre s'enregistre en favori, privé ou partagé, et peut devenir le filtre d'ouverture.
   · https://www.odoo.com/documentation/18.0/applications/essentials/search.html (v18, non datée, lue) « Makes the favorited
   search available to all users » · Refaire ses filtres chaque matin. · **Plausible** ; pour 2-3 personnes des onglets
   tout faits coûtent moins qu'un constructeur de filtres.
3. HubSpot : les filtres non enregistrés disparaissent au rechargement ; seul le créateur de l'onglet ou un super-admin
   enregistre les changements. · https://knowledge.hubspot.com/records/view-and-filter-records (non datée, lue) ;
   .../customize-index-page-columns (04/12/2026, lue) « are required to save changes » · Vue partagée modifiée par
   accident. · **À éviter** : perdre le filtre au retour d'une fiche (le garder dans l'URL, comme les recherches Stripe).
4. Aucun chiffre public trouvé sur la part d'utilisateurs qui créent des vues ou changent leurs colonnes. La recherche en
   HCI dit que les gens personnalisent peu (formulation générale citant des travaux antérieurs, **extrait**,
   https://kgajos.seas.harvard.edu/papers/kgajos-avi06.pdf) ; le « moins de 5 % changent les réglages » (Spool) n'a pas pu
   être lu. · — · **À garder** : les réglages d'origine doivent être bons ; ne pas compter sur la personnalisation.

### Recherche globale et palette de commandes

5. Mesure la plus solide trouvée : pour retrouver ses propres fichiers, les gens naviguent (56 à 68 % des cas) bien plus
   qu'ils ne cherchent (4 à 15 %), et un meilleur moteur change peu. Bergman et al., ACM TOIS 26(4), 2008, résumé lu via
   https://api.crossref.org/works/10.1145%2F1402256.1402259. Limites : **estimations déclarées par les participants**, pas
   des journaux ; fichiers personnels, pas des dossiers clients. · La tentation de tout miser sur la recherche. · **À
   garder** : listes et onglets bien rangés d'abord, recherche en secours.
6. Les produits de référence offrent une recherche globale sur les identifiants métier : Attio « / » (nom, e-mail,
   téléphone, ID) et Cmd+K ; Linear « / » (titres, descriptions, commentaires), O puis I pour les récents ; Stripe cherche
   montant, nom, e-mail, numéro, avec opérateurs, résultats groupés par type, URL partageable.
   · https://attio.com/help/getting-started/navigating-your-workspace ; https://linear.app/docs/search ;
   https://docs.stripe.com/dashboard/search.md (non datées, lues) · Client au téléphone : retrouver son devis par nom,
   numéro de téléphone ou montant. · **À garder** : un champ unique devis + factures + clients ; **à éviter** : syntaxe à
   opérateurs pour cette équipe.
7. Aucun usage mesuré de palette de commandes trouvé. Seule donnée : une page glossaire anonyme (4 % d'ouverture sans
   bouton visible, plus de 30 % avec), sans méthode : **extrait, anecdote**, https://mara.ink/glossary/command-palette.
   L'étude CommandMaps (Scarr et al., CHI 2012, résumé lu,
   https://hci.cs.umanitoba.ca/publications/details/improving-command-selection-with-commandmaps) montre que des commandes
   toujours visibles à place fixe sont plus rapides pour les experts « than both menus and the Ribbon » ; elle ne teste pas
   les palettes. · — · **À garder** : actions courantes visibles à place fixe ; palette = bonus.

### Colonnes, totaux, chiffres

8. Les totaux au-dessus ou au pied d'une liste sont une attente forte : fil HubSpot « Column totals in deal view »,
   **14 utilisateurs distincts**, 12/2021 à 07/2025, dont THarris « see how the total changes within the view based on the
   filters » ; HubSpot annonce « now In Development » le 01/10/2026.
   · https://community.hubspot.com/t/column-totals-in-deal-view/47845 (lue) · Combien d'argent attend sur ce que je
   regarde, sans exporter vers Excel. · **À garder** : total de la vue filtrée.
9. Total des lignes **cochées** : demande distincte. Xero Ideas, 5 auteurs, 05/2022-07/2023, 14 votes, statut « Submitted »
   (https://productideas.xero.com/forums/939198-for-small-businesses/suggestions/45117238-invoices-list-show-totals-of-items-selected,
   lue) ; Zoho, 1 auteur non daté (« a simple total at the bottom of all invoice lists »,
   https://help.zoho.com/portal/en/community/topic/simple-totals-on-all-pages, lue) = anecdote. · Rapprocher un virement de
   plusieurs factures. · **À garder** : « 3 sélectionnées · 48 200 MAD ».
10. Pipedrive : résumé (total, nombre, par devise, pondéré) qui suit les filtres, mais caché derrière une icône « i ».
    · https://support.pipedrive.com/en/article/how-can-i-see-the-total-value-of-my-deals-by-stage-or-pipeline (non datée,
    lue) « all deals currently shown in your filtered results » · — · **À éviter** de le cacher.
11. Piège : le total de pied de liste Odoo ne porte que sur les lignes affichées (80 par page par défaut).
    · https://www.odoo.com/documentation/18.0/developer/reference/user_interface/view_architectures.html (v18, lue à
    l'offset 100000) : `sum` = « The aggregate to display at the bottom of the column. », agrégation sur les seuls
    enregistrements affichés (reformulation). · Un total faux sans le dire. · **À éviter** : calculer le total côté serveur
    sur tout le filtre et écrire sur quoi il porte.
12. Colonnes au choix : Attio (ajout, ordre, masquage, calcul par colonne « + Add calculation »), Stripe (« Edit
    columns »), Odoo (colonnes optionnelles montrées / cachées), Pennylane (bouton Affichage ; certaines colonnes masquées
    selon la largeur d'écran). · https://attio.com/help/reference/managing-your-data/views/create-and-manage-table-views.md ;
    https://docs.stripe.com/invoicing/dashboard/manage-invoices ; https://help.pennylane.com/fr/articles/197853-chercher-et-filtrer-des-factures
    (« Certaines colonnes peuvent être masquées par défaut ») (non datées, lues) · Liste trop large. · **Plausible** :
    2-3 colonnes optionnelles, pas un constructeur.
13. Tri par clic sur l'en-tête (Pennylane, Attio). Chez Pennylane les factures clients ne se trient pas par nom de client,
    et la liste n'affiche par défaut que moins d'un an pour un des filtres (factures fournisseurs). · article Pennylane
    ci-dessus. · Croire qu'une facture ancienne n'existe pas. · **À garder** : tri sur client, montant, échéance ; tout
    filtre par défaut doit être visible.
14. Montants alignés à droite, chiffres à chasse fixe, même nombre de décimales. · https://design-system.service.gov.uk/components/table/
    (non datée, lue) « align the numbers to the right » ; https://alistapart.com/article/web-typography-tables/ (date non
    relevée, lue) « ones, tens and hundreds are all lined up vertically » (`font-variant-numeric: lining-nums tabular-nums`).
    Règle de métier, pas une mesure chiffrée. · Comparer les ordres de grandeur d'un coup d'oeil. · **À garder**.

### Densité et typographie

15. Aucune étude contrôlée trouvée sur compact contre confortable sur ordinateur (confirme r1). Cloudscape : confortable
    par défaut, compact au choix, préférence retenue. · https://cloudscape.design/foundation/visual-foundation/content-density/
    (non datée, lue) « Always set comfortable mode as default. » · — · **À éviter** pour cette équipe : un seul réglage bien
    choisi, pas de bascule.
16. Valeurs publiées de systèmes de design : Carbon lignes 24 / 32 / 40 / 48 / 64 px, texte de ligne 14 px graisse 400,
    en-tête de colonne 14 px graisse 600 (https://raw.githubusercontent.com/carbon-design-system/carbon-website/main/src/pages/components/data-table/style.mdx,
    lue). Material : ligne 52, en-tête 56 (**extrait**). Polaris : corps 13 px / 20 px, petit 12 / 16, titres en semi-gras,
    hauteurs de ligne multiples de 4 (**extrait**, polaris-react.shopify.com/tokens/text). · Dérive écran par écran. ·
    **À garder** : ligne 40-48 px, 13-14 px, deux graisses (400 et 600), deux ou trois tailles dans une liste (cette
    dernière règle est une déduction, pas une mesure).
17. Linear : aucune source officielle lue pour les tailles ou la hauteur de ligne ; les « extractions » tierces (13/14 px,
    graisse 510) sont non officielles et écartées. Geist : familles Label/Copy distinctes, chiffres tabulaires pour les
    nombres (https://vercel.com/geist/typography, lue), sans valeurs de hauteur. · **Non établi**.

### File « à faire aujourd'hui »

18. Pipedrive : un seul compteur sur « Activités » = en retard + aujourd'hui, toutes affaires confondues, pour soi.
    · https://support.pipedrive.com/en/article/what-is-the-red-number-on-the-activities-icon (non datée, lue) · Savoir au
    premier coup d'oeil s'il reste quelque chose. · **À garder** : un compteur unique = retard + jour.
19. Linear sépare deux choses : « My Issues » (mon travail, groupé par ordre d'urgence, quatre onglets) et « Inbox » (ce
    qui a changé, avec report « snooze » et onglet Priorité par défaut). · https://linear.app/docs/my-issues
    (« focus order », rendu) ; https://linear.app/docs/inbox « Snoozing hides a notification from your Inbox until the
    selected time. » (non datées, lues) · Mélanger alertes et tâches ; impossibilité de dire « pas aujourd'hui ». · **À
    garder** : une file unique devis / factures / paiements triée par urgence, avec « reporter à demain » ; **à éviter** :
    y verser les simples notifications.
20. Les files HubSpot sont des groupes de tâches à créer et partager (jusqu'à 20 par utilisateur), qu'on enchaîne une à
    une. · https://knowledge.hubspot.com/tasks/use-task-queues (non datée, lue) « complete tasks back to back » · — · **À
    éviter** de créer des files nommées ; **à garder** l'enchaînement « suivant ».
21. Aucune étude trouvée comparant une file unique à des listes séparées par type de document, ni mesurant un écran
    d'accueil de recouvrement. Ce que disent les éditeurs sur les « worklists » est commercial (extraits). · — · Le choix
    de la file unique reste un **jugement**, à valider par l'usage (r1 : V1, V2).

### Actions de ligne, panneau latéral

22. Deux écoles : Stripe met les actions secondaires dans un menu « ⋯ » (télécharger, dupliquer, supprimer un brouillon,
    voir le client) et ouvre une **page** complète au clic ; Shopify révèle les actions de ligne au survol ; r1 (NN/g) dit
    de ne jamais cacher une action au seul survol. · https://docs.stripe.com/invoicing/dashboard/manage-invoices (lue) ;
    https://shopify.dev/docs/api/app-home/patterns/compositions/index-table (lue) « reveal row actions on hover » · Lignes
    couvertes de boutons. · **À garder** : une action contextuelle visible (Relancer / Encaisser) + menu ; **à éviter** : le
    survol seul (inexistant au téléphone).
23. Sélection et pagination : chez Cloudscape, changer de page efface la sélection ; Pennylane propose « Sélectionner les X
    autres éléments correspondant à ces filtres ». · https://cloudscape.design/patterns/resource-management/view/table-view
    (lue) « overwrites any selection » ; https://help.pennylane.com/fr/articles/18680-exporter-des-factures-clients (lue)
    · Exporter « tout » et n'avoir qu'une page. · **À garder** la formule Pennylane.

### Téléphone

24. Parité bureau / téléphone : fil HubSpot, au moins 2 auteurs sur le manque (12/2023 : pas de vue liste sur mobile ;
    10/2024 : « is missing so much that the desktop can do ») = anecdote.
    · https://community.hubspot.com/t/mobile-app-issue-with-deal-layout/96365.md (lue). · Ne pas pouvoir répondre au client
    en visite. · **À garder** : les mêmes onglets et statuts sur les deux.
25. Colonne figée : HubSpot fige la colonne d'identité (la première compte toujours). ·
    https://knowledge.hubspot.com/records/customize-index-page-columns (04/12/2026, lue) « keep the column present when
    scrolling horizontally » · Perdre le nom du client. · **À garder** au bureau.
26. Au téléphone, plusieurs systèmes convertissent la ligne en carte (SAP Fiori, Trimble), Elastic conseille la carte
    seulement jusqu'à trois colonnes (**extraits**). Zoho CRM mobile laisse choisir les champs montrés en liste
    (**extrait**). · — · **Plausible** : carte à 3-4 champs (client, montant, statut, échéance) + une action.

## 3. Voix d'utilisateurs

| Thème (le problème) | Auteurs distincts | Langue, source, période |
|---|---|---|
| Voir la somme de ce que je regarde sans exporter | 14 (HubSpot) + 1 (Zoho) | anglais, forums éditeurs, 2021-2025 |
| Voir la somme de ce que j'ai coché | 5 (Xero) | anglais, boîte à idées, 2022-2023 |
| Faire au téléphone ce que je fais au bureau | 2 (HubSpot) = anecdote | anglais, forum éditeur, 2023-2024 |

Aucune voix francophone sur ce sujet (aucune requête dédiée aux forums français).

## 4. Contre-arguments

- La navigation préférée à la recherche (constat 5) vient de fichiers rangés par soi-même ; dans un CRM on n'a pas rangé
  les fiches, la recherche par nom peut donc peser plus. Non mesuré.
- Totaux : ajouter des sommes de devis jamais acceptés peut tromper (l'« argent qui attend » n'est pas encaissé) ; un total
  par statut vaut mieux qu'un total global. Jugement, aucune source contraire trouvée.
- File unique : aucune preuve pour ni contre (requêtes « single to-do inbox vs separate lists… », « action list… accounts
  receivable collectors »).
- Densité : des guides tiers recommandent 32-36 px pour comparer beaucoup de lignes (extraits) ; avec peu de volume,
  l'argument ne pèse guère.

## 5. Zones minces ou contradictoires

1. Palette de commandes et vues enregistrées : aucun chiffre d'usage fiable. Le mesurer dans l'ERP (ouvertures, vues).
2. Linear et Attio : tailles, graisses, hauteurs de ligne non établies par une page lue ; il faudrait mesurer à l'écran.
3. Qonto : aucune page sur sa liste de factures. Pennylane : rien sur un total en tête ni un panneau latéral.
4. Panneau latéral contre page : la doc Linear « peek » est introuvable ; seules sources : Attio et NN/g (r1).
5. Liste au téléphone : rien de mesuré sur cartes contre colonne figée ; Odoo mobile non documenté dans la partie lue.
6. La fin (52 228 caractères) de la page Odoo view_architectures n'a pas été lue.
