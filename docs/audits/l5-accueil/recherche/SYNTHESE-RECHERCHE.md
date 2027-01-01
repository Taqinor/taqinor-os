# Synthèse de la recherche web — accueil et boîte d'approbations (01/01/2027)

**Ce que cette recherche établit**
1. Un accueil qui ne montre pas le travail à faire est souvent rejeté comme une étape en trop ; un accueil qui retire l'accès aux applications l'est aussi. Garder la grille est la lecture la mieux appuyée, sans mesure ; ajouter une bande « À traiter » reste à décider (H1).
2. Une pastille attire le clic. Son chiffre doit donc dire ce qu'il compte et ouvrir exactement ces éléments.
3. Une confirmation répétée finit par ne plus être lue. Elle se garde pour ce qui ne se défait pas.
4. Dans une boîte d'approbations, on se plaint surtout de trois choses : ne pas être prévenu, être prévenu sans pouvoir décider, ne pas voir de quoi décider.

**Ce qu'elle n'établit pas** : rien sur une PME marocaine, rien en arabe sur nos deux écrans, aucune comparaison chiffrée « annuler » contre « confirmer », aucune mesure « grille » contre « ma journée », aucun écran de référence jugé par une personne.

Règle suivie : seul un point lu sur sa page ET confirmé par la contre-vérification fonde une exigence. « (partiel) » après un identifiant veut dire : seule la partie que le vérificateur dit tenir est utilisée. Identifiants `R1` à `R8` et `R14` à `R18` : lanes de cette session, jugées dans `CONTRE-VERIFICATION.md` et ses annexes `CV-…`. Identifiants `R9` à `R13` : tour 2 de la session du module, jugés dans `V1` et `V2`.

## 1. Tours et comptes

| Tour | Ce qui a été cherché | Points lus | Ce qui est sorti de neuf |
|---|---|---|---|
| 1 bis, 8 lanes (R1 à R8) | rouvrir les pages derrière les pistes du tour 1 : accueils de gestion, outils de travail, boîtes d'approbation, preuves chiffrées, première minute, voix anglaises, voix françaises et arabes, écrans de référence | 404 | les produits du métier (Jobber, ServiceTitan, Housecall Pro) ; des voix françaises en nombre ; les premières études chiffrées ; dix écrans nommés, neuf utilisables |
| 2 bis, 5 lanes (R14 à R18) | les zones restées minces : grille ou « ma journée », approuver au téléphone, mesures, voix du terrain et voix arabes, densité et hiérarchie | 169 | des éditeurs qui changent d'avis dans les deux sens sur la grille ; l'usure des confirmations, mesurée ; le sens du balayage opposé selon le produit ; dix avis en arabe, hors de nos deux écrans ; six écrans nommés de plus |

**Contre-vérification** (six agents neufs) : 596 points, soit les 573 points lus et 23 comptes ou affirmations regroupées. Verdicts : 553 CONFIRME, 38 PARTIEL, 4 FAUX, 0 ILLISIBLE, 1 SANS-SOURCE.

**Critère d'arrêt** (L5.md § 3 bis : deux tours de suite à 5 % de thèmes neufs au plus, sur les trois axes) : **pas atteint.** Le dernier tour apporte encore du neuf sur les trois axes, et la part de thèmes neufs n'a pas été chiffrée. L'arrêt vient du plafond écrit : deux tours dans cette session.

## 2. Notre usage aujourd'hui

**Limite : lu dans le code (`inventaire.md`, `I1`, `I2`), jamais à l'écran ni en production.** Le lot 1 de la campagne a corrigé depuis certains défauts (voir `ETAT.md`).

**L'accueil est une grille d'applications.**

| Rôle | Tuiles | Ce que l'accueil lui dit de sa journée |
|---|---|---|
| Directeur, Administrateur | 20 | une pastille « Tâches du jour » ; la visite du jour s'il en a une ; rien sur les approbations, les retards, l'argent dû |
| Commercial responsable, Responsable, Technicien responsable | 17 | la visite du jour s'il en a une |
| Admin RH, Admin Ventes | 15 | rien |
| Commercial, Technicien | 12 | la visite du jour (« Reprendre », « En route ») ; pour le reste, des chiffres de toute la société |
| Viewer, Utilisateur | 11 | rien |
| Magasinier | 10 | rien |
| Commercial terrain | 1 | arrive directement sur ses visites |

**Les pastilles ne comptent pas des choses à faire.** Le serveur prend le premier nombre positif de chaque application : des kWc, une dépense en dirhams, une note sur 100, le total des leads de la société. L'unité n'est pas affichée. Deux exceptions personnelles : les tâches du jour et les visites du jour.

| Métier | Coût aujourd'hui |
|---|---|
| Commerciale, le matin | 2 clics et 2 écrans pour ses relances ; l'accueil ne dit pas par quoi commencer |
| Directeur, savoir ce qui a besoin de lui | environ 7 clics et 6 écrans |
| Directeur au téléphone, 6 approbations | 12 touchers plus le motif, 6 envois, 8 rechargements ; l'objet n'est visible que pour certaines réquisitions ; aucune annulation |

## 3. Par axe

### 3.1 Fonctions

**Quatre produits étudiés en profondeur.** « À éviter » est un jugement des lanes ou de cette synthèse, pas une phrase des éditeurs.

| Produit | À garder, et le problème résolu | À éviter |
|---|---|---|
| **Jobber** (interventions chez le client) | une ligne « à faire » par étape, qui ouvre la liste déjà filtrée (R1-18) : savoir ce qui m'attend · l'urgent remonté en tête (R1-17) : savoir par quoi commencer · une section vide disparaît (R1-44) : moins de bruit · « en retard » défini par l'heure de fin (R1-45) : un mot qui veut dire quelque chose · vue du terrain à part (R1-20, R1-47) | une action visible seulement à partir de 5 éléments (R1-15) : à petit volume, elle cacherait une facture oubliée · des éléments sans responsable, invisibles dans l'application (R1-49) |
| **Business Central** | accueil par métier, puis réglage personnel (R1-05, 07, 38) : ne pas montrer la même chose à tous · un chiffre peut ouvrir ce qu'il compte (R1-34) : vérifier sans chercher · suppléant automatique après 1, 2 ou 5 jours (R3-22) : une demande ne reste pas bloquée | des tuiles qui disparaissent faute de place (R1-03) · une remise à zéro sans retour (R1-37) |
| **Odoo** | les activités rangées en retard, aujourd'hui, à venir (R1-59, R9-02, 03) : trier sans réfléchir · la vue « à examiner » limitée à ce que JE peux décider (R3-57) : pas de ligne inutile · retirer sa décision (R3-10, 11) : réparer un toucher par erreur · motif exigé pour refuser une dépense (R3-12) : le demandeur sait quoi corriger | trois mécanismes aux règles différentes (R3-10, 11, 12) · une délégation sans fin si la date est vide (R3-09) · une liste par ordre alphabétique (R3-57) |
| **Spendesk** (dépenses, au téléphone) | demandes groupées par demandeur, avec le total (R3-26, R15-04, R18-11) : décider d'un bloc ce qui va ensemble · motif obligatoire au refus d'une note (R3-27, partiel) | approuver d'un balayage ou « tout approuver » sans ouvrir (R15-08, R18-12 partiel), alors qu'une note approuvée ne revient pas à l'étape d'avant (R3-69) ; risque déduit, prouvé par aucune voix |

**Ce que font les meilleurs, ce que nous faisons**

| Sujet | Les meilleurs | Nous | Écart | Proposition |
|---|---|---|---|---|
| Première minute | on commence par ce qui est arrivé (R5-01, 03, 06) ; le facile part tout de suite (R5-11, 12) ; ce qui demande du temps ou une information est repoussé (R5-14, 36) | rien de ce qui est arrivé | l'accueil ne répond pas à « qu'est-ce qui m'attend ? » | E1, à poser |
| Liste « à faire » en tête | Jobber (R1-17, 18), HubSpot (R1-26, R18-05), Workday (R14-20 partiel), GitHub (R18-09) | une grille seule | idem | E1, E4 |
| Accès aux applications | jamais supprimé chez les produits lus : menu, bouton ou panneau (R14-15, 17) | la grille | aucun | E9 : la garder |
| Écran d'arrivée | au choix chez Pipedrive (R1-30), Zoho (R1-55), Business Central (R1-07) | un choix existe, mais limité au premier écran d'un module, et il peut mener à une page interdite (I1 § 10, défaut 7) | promesse à moitié tenue | E8 |
| Terrain | programme du jour et intervention en cours (R1-31, 20, 58) | le bandeau de visite existe | faible | E11 : le garder |
| Une seule boîte | Payhawk (R3-36), Teams (R8-36), Salesforce (R3-13), Zoho (R14-14) | 4 sources dans la file ; demandes libres à part et non comptées | deux files | A1 |
| Ce que j'ai demandé | envoyé et reçu au même endroit chez Teams (R8-36) | un suivi pour les demandes libres seulement | je ne sais pas qui bloque | A11 |
| Absence | remplaçant avec dates (R3-04, 09, 34), averti et voyant la liste ; Salesforce ne le fait pas (R3-16, 60) | un onglet Délégations sans effet sur la file | promesse non tenue | A6 |
| Entre oui et non | demander un changement (R3-25), mettre en attente (R3-30), renvoyer (R3-71, R15-07) | seulement pour les demandes libres | refuser faute d'information | A17 |

**Grille d'applications contre « ma journée » : ce qui est établi, des deux côtés**
- *Contre la grille seule.* Frappe l'a retirée en 2019 : peu de valeur au-delà de l'habitude, aucune structure pour un nouveau (R14-04, 05). Workday a sorti les applications de l'accueil chez deux universités clientes (R14-17, 21). Trois auteurs d'un fil y voient un passage de trop entre deux modules (R14-U11, U12, R14-T2).
- *Pour la grille.* Frappe a remis un écran d'applications en premier (R14-01, 08), sans dire pourquoi. Dans le fil de 2019, **au moins 16 auteurs s'opposent à sa suppression, environ 13 y sont favorables** (recompte CV-D, classement en partie interprétatif). Quatre auteurs veulent la grille à l'ouverture d'Odoo (R14-U07, U08, U09, et U10 partiel). Un troisième client de Workday garde des applications à l'accueil (CV-D, R14-20).
- *Contre « ma journée » seule.* Elle est vide pour un nouveau : un ticket Jira à 188 votes le dit (R14-U17 ; un seul auteur).
- *Lecture.* Aucune source ne mesure laquelle fait gagner du temps. L'étude en faveur du « remplacement » n'existe pas : nous gardons la grille (E9) et posons la question d'une bande au-dessus (E1).

### 3.2 Facilité

**Les chiffres qui ont survécu.** Aucune de ces populations n'est la nôtre : toute application à notre équipe est une supposition.

| Sujet | Ce qui est mesuré | Sur qui, et produit par qui | Ce qu'on en tire | Poids |
|---|---|---|---|---|
| Pastille | part des premiers clics sur l'icône, avec pastille puis sans : WhatsApp 79,7 et 38,2 % ; Gmail 21,5 et 6,8 % ; Agenda 17,7 et 0,8 % (R4-08) | 1 009 participants analysés, Android, Italie, 2022 ; revue PLoS ONE | une pastille décide où l'on va ; la valeur du nombre n'a pas été testée | moyen |
| Pastille, gêne | justesse 0,86 sans pastille et 0,84 avec, effet « très petit », puis aucun effet (R4-28) | trois expériences, 88, 206 et 68 étudiants, 2024 | la gêne n'est pas prouvée dans une tâche courte | moyen |
| Nombre affiché | une unité de plus compte beaucoup quand le nombre est bas, presque plus quand il est haut (R16-14) | membres de LinkedIn, une semaine, 2022 ; par LinkedIn | un gros total n'informe plus | **bas : vendeur** |
| Notifications groupées | trois envois par jour : plus d'attention, moins de stress, selon les personnes ; aucune notification : plus d'anxiété (R4-09) | 237 participants, 2019 ; déclaré | regrouper, ne pas couper | moyen |
| Journée sans alertes | « distrait » 1,9 contre 2,6 sur 5 ; « peur de manquer » 2,9 contre 1,8 (R4-29) | 30 personnes, données de 2015 | même sens | bas : petit groupe |
| Rappels en série | l'acceptation baisse de 30 % par rappel de plus dans la même consultation (R16-08) | 112 soignants, 2010-2013 | ne pas empiler les rappels | moyen, autre métier |
| Confirmation répétée | remarquent un changement dans la fenêtre : 47 % après 1 exposition, 21 % après 20, 7 % après 150 s de répétition (R16-01) ; temps de réponse médian de 10 s à 1,2 s (R16-02) | 2 567 travailleurs en ligne, 2013 ; Carnegie Mellon et Microsoft Research | une fenêtre « êtes-vous sûr ? » s'use | moyen |
| L'usure déborde | après 14 messages anodins, un avertissement qui leur ressemble est plus souvent accepté : environ 24 puis 47 % (R16-05) | 487 travailleurs en ligne, États-Unis, publié en 2019 ; trois universités | une confirmation importante ne doit pas ressembler aux autres | moyen |
| **Confirmer marche** | commandes annulées puis repassées pour un autre patient : cotes de −16 % avec une vérification, −41 % en ressaisissant l'identité (R16-09) | essai dans un grand système hospitalier, effectif non donné ; par les auteurs eux-mêmes ; mesure indirecte de l'erreur | pour une erreur grave, faire relire l'information utile protège | moyen |
| Petite surface d'écran | à information égale, la décision n'est pas moins bonne au téléphone (R4-15, 16) ; compréhension d'un article sans écart utile, 276 personnes, 2016 (R4-34) | consommateurs et lecteurs, pas des décideurs | ce qui nuit est l'information retirée | moyen |
| Taille au doigt | 9,2 mm pour un appui, 9,6 mm en série (R4-01, 25) | 20 droitiers, 2006 ; université et Microsoft Research | viser 9 à 10 mm | moyen : petit groupe |
| Début de journée | « je regarde d'abord ma boîte » : médiane 5 sur 5 (R5-01) ; temps avec la messagerie ou l'agenda au premier plan : 871 s la première heure, 609 s la dernière (R5-03) | 406 salariés de Microsoft, 2001 ; 32 personnes, une entreprise américaine, 2012 | on prend connaissance avant de produire | bas pour nous : bureau |
| Personnalisation | très peu de gens règlent leur portail, même quand ils le demandent (R2-33) | 23 organisations, 2008 ; cabinet NN/g | le réglage d'origine compte plus que le choix | bas : portails anciens |

Les délais d'approbation lus (R5-26, R5-38 partiel) viennent d'un vendeur et d'un vieux journal d'achats : **ce ne sont pas des cibles pour nous.**

| Sujet | Les meilleurs | Nous | Écart | Proposition |
|---|---|---|---|---|
| Pastilles et compteurs | un chiffre ouvre la liste filtrée (R1-18, 34) ; un compteur a un texte (R12-51) ; il ne porte pas seul une information indispensable (R4-31) | chiffre sans unité, société entière | le chiffre trompe | E2, E7 |
| Surcharge de notifications | rappel automatique chez Ramp (R3-23), rappel limité à un par jour (R3-67), courriel hebdomadaire chez Spendesk (R3-70) | relances par demande ; volume non mesuré | inconnu | A7, A13 |
| Approuver au téléphone | file, ligne, détail, boutons (R15-03, 05, 06, 07) ; le détail montre pièces et alertes (R15-05, R3-72 partiel) | pas de détail | on décide sans voir | A3 |
| Balayage | approuve à droite chez l'un (R15-10), à gauche chez l'autre (R15-11), découvre un bouton chez un troisième (R15-12) ; plus d'erreurs que le toucher, sans chiffre publié (R16-12) | absent | aucun | A14, rejetée |
| Un toucher, puis annuler ou confirmer | approbation simple immédiate, refus et lot confirmés (R15-20, 21) ; décision retirable (R3-10, 11, 74 ; R15-22, 23) ; Zoho confirme les deux (R15-18) | approuver part au premier toucher, sans retour | aucun filet | A4, A12, A18 |
| Attente et vide | rien sous 1 s (R4-36) ; dire qu'il n'y a rien (R4-37) ; annoncer le résultat (R4-38) | l'accueil se tait quand une source échoue ; la boîte se recharge en entier | une panne ressemble à « rien à faire » | E6, E12, A9 |

**Annuler ou confirmer : le contre-argument compte.** Les sources d'usage préfèrent l'annulation pour le courant (R4-12, 13, 32). Mais elle ne convient pas aux conséquences sérieuses (R4-33), et la ressaisie a réduit de vraies erreurs (R16-09). La norme d'accessibilité accepte l'un ou l'autre pour un engagement financier : réversible, vérifié, ou confirmé (R4-11). **Aucune page lue ne décrit un « Annuler » de quelques secondes après une approbation, et aucune n'en donne la durée.**

### 3.3 Beauté

**Aucune personne n'a regardé ces écrans.** Chacun est « visible à cette adresse », rien de plus. Un agent de vérification déclare avoir ouvert cinq images (CV-E § 4) : cela contrôle l'étiquette, pas la beauté. **Le jugement par paires reste à faire au poste.**

| Réf. | Écran | Adresse où il se voit |
|---|---|---|
| E1 | Things 3, « Today » (aujourd'hui), ordinateur et iPhone | https://culturedcode.com/things/features/ |
| E2 | Todoist, « Today », web | https://www.todoist.com/help/articles/plan-your-day-with-the-today-view-UVUXaiSs |
| E3 | Mercury, accueil en mode sombre | https://mercury.com/blog/may-2025-product-updates |
| E4, D5 | Stripe Apps, aperçu ; liste puis détail (applications d'exemple) | https://docs.stripe.com/stripe-apps/patterns/full-page-apps |
| D1 | Linear, boîte de réception « Priority » (prioritaire) et « Other » (le reste), sombre | https://linear.app/docs/inbox |
| D2 | Microsoft Dynamics, approbations au téléphone : accueil, liste, détail | https://learn.microsoft.com/en-us/dynamics365/supply-chain/approval-management-mobile-app/manage-approvals |
| D3 | Microsoft Teams, « Approvals » (approbations) | https://learn.microsoft.com/en-us/microsoftteams/approval-admin |
| D4 | Superhuman, boîte découpée en volets | https://blog.superhuman.com/how-to-split-your-inbox-in-superhuman/ |
| N1 | Brex, onglet « Inbox » au téléphone (tâches, pas d'approbation) | https://www.brex.com/journal/a-redesigned-brex-mobile-experience-for-the-everywhere-workforce |
| N2 | Shopify, page d'une commande | https://www.shopify.com/blog/admin-new-look |
| N3 | HubSpot, carte « Your tasks » (vos tâches), ancienne version | https://knowledge.hubspot.com/prospecting/review-sales-activity-in-the-sales-workspace |
| N4 | Pennylane, notes de frais | https://www.pennylane.com/fr/blog/produit/circuits-validation-notes-de-frais |
| N5 | Spendesk, demande d'achat à approuver au téléphone | https://www.spendesk.com/en/blog/new-mobile-app |
| N6 | GitHub, boîte de réception rangée par état | https://blog.github.com/changelog/2026-07-09-new-pull-requests-dashboard-is-now-generally-available/ |

Monzo (ancien E5) est retiré : rien n'établit qu'une image montre l'écran (CV-A).

**Mots d'ambiance, proposition à trancher par Reda** : calme · net · rangé · franc · lumineux sur nuit. « Rangé » remplace « dense sans bruit » de la synthèse précédente, car la densité n'est pas tranchée.

| Sujet | Les meilleurs | Nous | Écart | Proposition |
|---|---|---|---|---|
| Hiérarchie | tout n'a pas le même poids (R8-04) ; l'essentiel d'abord (R18-03) ; 3 tailles au plus (R18-24) ; un nombre secondaire plus petit (R18-23) | carte au téléphone : en titre la source, en grand le montant, souvent vide (I2 § 4) | l'accessoire est devant | B1, B2 |
| Petits textes | 12 px au moins ; titre au plus deux fois le texte (R18-19, 22) | à mesurer | inconnu | B1 |
| Couleur d'état | jamais la couleur seule (R18-26, 28) ; peu d'états (R18-25, 27) ; rouge pour le retard chez Odoo (R9-04) | pastille : chiffre seul | un mot manque | B3 |
| Contraste | 4,5 pour le petit texte, 3 pour le grand (R8-27, R12-03) | à mesurer, surtout sur fond nuit et tuiles vives | inconnu | A10 |
| Dense ou aéré | **non tranché** : Linear et Atlassian gardent la densité (R8-04, 05 ; R18-20, 21) ; Things aère (R8-17) ; Cloudscape met « confortable » par défaut (R18-17, 18) ; plus de blanc n'a pas accéléré la lecture chez 20 personnes (R18-33) | deux densités existent | aucun avéré | B4, rejetée |

**Beau ne veut pas dire plus rapide.** Une belle application de téléphone est jugée plus facile (80,19 contre 61,44 sur 100), mais le temps ne change pas (2,52 contre 2,65 minutes, p = 0,60) : 281 travailleurs en ligne, États-Unis, 2023, Université de Bâle (R18-35, 36). Chez 32 personnes de plus de 60 ans, l'effet disparaît (R18-31, des ouvre-boîtes). Un beau dessin fait pardonner les petits défauts, pas les gros (R18-38). La beauté se juge donc à part.

## 4. Voix d'utilisateurs

Auteurs distincts, d'après les recomptes de la contre-vérification. Sous 3 auteurs : anecdote, ne fonde rien. Les nombres de deux lanes ne sont additionnés que si rien ne se recoupe ; sinon ils sont donnés séparément. Une même personne peut compter dans deux thèmes.

| Problème derrière la demande | Auteurs | Fils | Langues | Période | Source | Statut |
|---|---|---|---|---|---|---|
| « L'accueil m'encombre ou répète ce que j'ai ailleurs » | au moins 21 (dont environ 20 sur Asana, selon le recompte large à 25) ; français : 4 | 5 ; 4 | anglais, français | 2013-2026 | forums d'éditeurs, forum Dolibarr | thème (R6, R7-A) |
| « L'outil ne m'ouvre pas là où je travaille » (les uns veulent leurs tâches, d'autres l'accueil) | 16 à 17 ; français : 5 | 9 ; 5 | anglais, français | 2010-2026 | forums | thème (R6, R7-C) |
| « Mes tâches doivent être là quand j'arrive » | au moins 9, déjà dans la première ligne en partie | 2 | anglais | 2018-2019 | forum Asana | thème, un seul produit (R2) |
| « En arrivant, je ne vois pas ce qui m'attend ou est en retard » | 4 | 4 | français | 2011-2018 | forum Dolibarr | thème, ancien (R7-B) |
| « Ne me retirez pas la grille » | au moins 16 ; Odoo : 4 | 1 ; 4 | anglais | 2019 ; non datés | forums ; souvent des intégrateurs | thème (R14) ; environ 13 auteurs pensent le contraire |
| « La grille est un passage de trop » | 3 | 1 | anglais | 2025 | forum Frappe | thème, mince |
| « La refonte ajoute des clics et cache » | 7 | 1 | anglais | 2025-2026 | demandes ClickUp | thème, un produit (R2) |
| « L'accueil est vide ou cassé » | 7 ; GitHub : 3 | 5 ; 2 | français ; anglais et français | 2011-2026 | forums, rapports de défaut | thème, fiabilité (R7-D, R11) |
| « Le chiffre ne correspond pas à la liste » | Dolibarr : 3 ; Odoo : 4 | 4 ; non recompté | anglais | 2018-2026 | rapports de défaut | thème (R11, R9) |
| « Je ne suis pas prévenu, ou personne ne relance » | français : 5 ; GitHub : 6 ; autres : 4, plus 2 questions de réglage ; « qui doit décider, qui relance » : 5 | 4 ; 5 ; 4 ; 3 | français, anglais | 2017-2026 | forums, avis | thème, **le plus partagé** (R7-E, R11, R3, R6) |
| « Je suis prévenu mais je ne peux pas voir ou décider, ou le circuit échoue » | GitHub : 5 ; Odoo : 5 solides ; français : 5, plus 2 en anglais | 4 ; 6 ; 3 | anglais, français | 2017-2026 | rapports de défaut, forums | thème (R11, R9, R7-F) |
| « L'envoi du message bloque la validation ou part avec un document faux » | 6 ; GitHub : 1 | 3 ; 1 | français, anglais | 2021-2025 | Dolibarr | thème (R7-G, R11-25) |
| « Un message ou un clic par demande, c'est trop » | 13, plus 1 sans nom | 6 | anglais | 2012-2026 | forums ; 9 auteurs dans un seul fil | thème (R6) |
| « L'approbateur est absent, la demande est bloquée » | 4 | 3 | anglais | 2017-2025 | forums | thème, petit (R6) |
| « Au téléphone, il manque ce qu'il faut pour décider » | 3 | 3 | anglais | 2022-2026 | forums de trois éditeurs | thème, au seuil (R15) |
| « Au téléphone, j'en fais moins qu'à l'ordinateur » | français : 3 puis 5 autres ; anglais : 2 ; arabe : 1 | pages d'avis | français, anglais, arabe | 2018-2026 | avis de boutique | thème général, hors de nos deux écrans (R17, R7-H) |
| « C'est lent, ça bloque, ça me déconnecte » | français : 4 ; arabe : 2 | 3 produits | français, arabe | 2024-2026 | avis de boutique | thème, fiabilité (R17) |
| « Une décision touchée par erreur ne se défait pas » | 3 | 3 | anglais | 2015-2025 | forums | thème, mince et varié (R6) |
| « J'ai fait un geste de tri et je ne trouve pas le retour » | 7 selon le tour 2 | 3 | anglais | 2021-2023 | GitHub | thème, tri d'avis, pas d'approbation (R12) |
| Voir vite ma journée · en retard absent de l'accueil · approuver sans savoir · commentaire perdu · plusieurs approbateurs · demande absente de l'écran unique · voir un total sans le calculer | 1 ou 2 chacun | — | — | — | — | **anecdotes** |

**Ce que les voix arabes couvrent.** Treize auteurs distincts d'avis de boutique, 2019-2026, affichés en Arabie, en Égypte et aux États-Unis, sur des logiciels de comptabilité, de personnel et Odoo : lenteur, blocages, saisie à améliorer, simplicité appréciée (R17-21 à 30, R7-47 à 50). **Ce qu'elles ne couvrent pas** : l'accueil, la validation, le Maroc. Aucune voix marocaine n'a été lue, en aucune langue.

**Ce dont personne ne se plaint, dans ce qui a été lu** : un écran de validation dans les avis d'outils de terrain (R17-T8) ; un lot approuvé à tort ; un balayage trompeur sur une approbation (le fil qui en parle a refusé la lecture) ; la laideur d'un accueil. Ne pas lire cela comme une satisfaction : une absence ne se vérifie pas.

**Contournements** : garder la page voulue en favori (R6-41) ; couper les notifications pour pouvoir valider (R7-12, 13) ; repousser les dates chaque soir pour ne rien perdre (R2-U12, non recontrôlé) ; passer par le site au lieu de l'application (R7-47).

**Départs lus** : un utilisateur a quitté ClickUp après des années à demander le choix de sa page d'arrivée (R6-43) ; une équipe a quitté Asana pour son interface (fil R6-02). Deux cas, pas une tendance.

## 5. Exigences

« RETENUE » est une proposition de la recherche, pas une décision de Reda. H*n* renvoie à `decisions-a-poser.md`. Les identifiants E1 à E7, A1 à A10 et B1 sont ceux de `SYNTHESE.md` ; les autres sont nouveaux.

### 5.1 Fonctions

| id | Preuve | Référence | Exigence observable | Fait quand | Décision |
|---|---|---|---|---|---|
| E1 | R1-17, 18 ; R14-20 (partiel) ; R18-05, 09 ; R5-01, 03, 06 ; voix : 4 auteurs français (R7-B), au moins 9 (R2) | Jobber, liste « à faire » | au-dessus de la grille, une bande « À traiter » propre à la personne : une ligne par famille qui l'attend, avec son nombre ; un toucher ouvre la liste filtrée | pour chaque rôle, le nombre de la ligne = la longueur de la liste ouverte ; 0 clic pour savoir, 1 pour ouvrir | **À POSER (H1)** : contraire à D-ASUP-7 du 17/11/2026 (retirer les compteurs plutôt qu'une tuile « à faire »). Jamais retenue d'office |
| E3 | pour : R11-01 à 09 ; contre : R2-33, 34, 35 ; R4-19 | Business Central | accueil composé librement par chacun | — | **REJETÉE** : on règle très peu ce genre de page, et l'on peine à le faire ; le réglage d'origine compte davantage. Le vrai besoin passe en E8 |
| E5 | R1-33 ; à éviter R1-03 | Business Central au téléphone | au téléphone, la bande d'abord, 4 lignes au plus (choix maison), la grille dessous ; une ligne en trop reste joignable | à 390 × 844, bande entière visible sans défiler ; « voir tout » si plus de 4 | **À POSER (H1)**, avec E1 |
| E8 | R1-07, 30, 55 ; R6-02, 40, 42, 43 ; R7-26, 27, 28 ; voix : 16 à 17 et 5 auteurs | Pipedrive, page d'ouverture au choix | chacun choisit son écran d'arrivée parmi de vrais écrans de travail (ma file, mes visites, approbations, grille) | test : chaque choix autorisé ouvre le bon écran ; un choix interdit ramène à l'accueil, jamais à « accès refusé » | **RETENUE** (le choix existe, il est à compléter) |
| E9 | R14-01, 15, 17 ; R14-T1 (partiel, recompte : au moins 16) ; R14-U18, U19 | Frappe, écran d'applications | la grille reste, avec les mêmes tuiles au même ordre ; depuis tout écran d'arrivée, elle est à un toucher | test par rôle : mêmes tuiles, même ordre, avant et après la refonte | **RETENUE** |
| E10 | R14-02, 16 ; voix : 7 auteurs (R2, ClickUp) | Frappe, ancienne grille gardée | le nouvel accueil arrive derrière un interrupteur ; l'ancien reste joignable jusqu'à une date écrite | l'interrupteur rend l'ancien écran à l'identique (captures comparées) | **RETENUE** ; une fin est nécessaire, deux accueils à la fois font perdre le repère (R14-U15) |
| E11 | R1-31, 20, 47, 58 | ServiceTitan, accueil du technicien | au téléphone, la visite en cours ou à démarrer reste en tête, avec son geste | parcours : reprendre ou démarrer sa visite = 1 toucher depuis l'accueil | **RETENUE**, déjà servie : ne pas la perdre |
| E13 | pour : R14-05, 21 ; contre : R14-01, 08 ; R14-T1 (partiel) ; R14-U17 | Workday | remplacer la grille par une page « ma journée » | — | **REJETÉE** : aucune mesure, éditeurs partagés, voix plutôt contraires |
| A1 | R3-13, 36 ; R8-32, 36 ; R10-39 | Payhawk, « demandes à traiter » | une seule file : les demandes libres y entrent et comptent | test : une demande libre en attente est dans la file et dans le compteur | **RETENUE**, attend H6 |
| A5 | R3-12, 27 (partiel), 29 ; R3-71 ; contre : facultatif chez R3-68, R18-13 | Odoo, notes de frais | refuser exige un motif, et le demandeur le reçoit | test sur chaque source : motif enregistré et lisible par le demandeur | **RETENUE** ; le motif est perdu pour les automatisations, attend H11 |
| A6 | R3-04, 09, 34 ; à éviter R3-16, 60 ; R6-17, 22 ; voix : 4 auteurs, 3 fils | Payhawk, mode absence | pendant la période, le suppléant voit, est averti et décide, « au nom de » ; un responsable peut poser l'absence à la place d'un autre ; date de fin obligatoire | test sur la file, l'avis et la trace | **RETENUE**, attend H5 |
| A8 | R3-05, 25, 56 ; R8-34 ; R15-09 ; voix : 13 auteurs, 6 fils | Dash.fi, bilan du lot | décider en lot : garder l'existant ; le lot annonce combien il contient et dit le résultat de chaque ligne | test : un lot avec un échec nomme la ligne et la raison, et la garde sélectionnée | **RETENUE sans extension** : à 6 demandes, le lot coûte un toucher de plus que l'unité (I2 § 8) |
| A11 | R8-36, 37 ; R6-31 ; voix : 5 auteurs, 3 fils | Teams, demandes envoyées | « Mes demandes » : ce que j'ai demandé, l'état, et le nom de qui doit décider | un compte sans droit de décision voit ses demandes de toutes les sources avec ce nom | **RETENUE**, attend H4 |
| A15 | R3-22, 37 ; une seule voix (R6-17) dit que l'absence n'est pas posée à temps | Business Central | passage automatique au suppléant après un délai réglable | — | **REJETÉE** pour l'instant : blocage jamais constaté chez nous ; à rouvrir si la mesure du § 6 le montre |
| A17 | R3-25, 30, 71 ; R15-07 ; R5-14, 36 | Payhawk, retour au demandeur | « Demander un complément » reste offert dans la file unique pour les demandes libres ; la demande quitte ma file et revient complétée | test : aller et retour, sans perdre la date d'origine | **RETENUE** pour les demandes libres ; l'étendre aux autres sources attend une mesure |

### 5.2 Facilité

| id | Preuve | Référence | Exigence observable | Fait quand | Décision |
|---|---|---|---|---|---|
| E2 | R4-08, 31 ; R1-18, 34 ; R12-51 ; voix : 3 et 4 auteurs | Jobber, ligne qui ouvre sa liste | un chiffre de l'accueil dit en mots ce qu'il compte et ouvre exactement ces éléments ; sinon, pas de chiffre | test : aucun décimal, montant ou note en pastille ; écart 0 entre le chiffre et la liste | **RETENUE**, attend H2 ; n'oblige à ajouter aucun compteur |
| E4 | R1-45, 59 ; R2-14, 15 ; R15-02 ; R9-03 | Todoist, retard à part | dans la boîte : en retard d'abord, puis le plus ancien ; « en retard » est un mot défini | ordre vérifié par un test ; définition lisible à l'écran | **RETENUE** pour la boîte ; vaut pour la bande si H1 l'accepte |
| E6 | R4-22, 36, 37, 38 ; R12-44 à 49 | repères NN/g | rien sous 1 s ; au-delà, une forme d'attente ; vide : dire qu'il n'y a rien à traiter ; panne : dire « non chargé » | tests des états : rapide, lent, vide, en panne, tous différents | **RETENUE** |
| E7 | D-ALEC-2 (11/11/2026) ; R1-16, 20, 57 | Jobber, contenu selon les droits | hors Directeur et Administrateur, un chiffre ne compte que mes éléments | test : une commerciale ne reçoit aucun chiffre de société | **RETENUE**, confirmation H3 |
| E12 | voix : 7 auteurs, 5 fils (R7-03a, 03b, 04, 08, 30) ; R11-16, 17 | — | une source en panne ne vide jamais l'accueil | test : chaque source mise en erreur à son tour, la grille reste et s'ouvre | **RETENUE** ; déjà corrigé pour les pastilles (lot 1) |
| A2 | R3-57 ; R8-37 ; R11-26 à 31 ; R7-18a, 18b ; voix : 5, 5 et 5 auteurs | Odoo, « à examiner » | je ne vois de boutons que sur ce que je peux décider, et le compteur ne compte que cela | test par rôle : aucune ligne servie n'est refusée au toucher | **RETENUE**, attend H4 |
| A3 | R15-03, 05 ; R3-53 ; R8-35 ; R4-15 ; voix : 3 auteurs, 3 fils ; R6-24 | Spendesk, demande au téléphone (N5) | sans quitter la boîte : quoi, par qui, combien, depuis quand, pourquoi, pièces, alertes ; boutons au même endroit | au téléphone : examiner puis décider = 2 touchers, 0 changement d'écran | **RETENUE**, attend H10 |
| A4 | R3-10, 11, 74 ; R15-22, 23 ; R4-13, 32 ; voix : 3 auteurs, 3 fils | Odoo, « Withdraw » (retirer) | tant que l'effet n'est pas parti, je peux retirer ma décision ; la trace reste | test : retirer remet en attente et ne lance rien ; après l'effet, le geste n'est plus offert et l'écran dit pourquoi | **RETENUE**, attend H8 |
| A7 | R3-71 ; à éviter R15-16 ; voix : 5, 6 et 4 auteurs | Payhawk, avis avec motif | décideur et demandeur sont prévenus ; toucher l'avis ouvre LA demande | test par source : demande créée, décidée, refusée ; le lien ouvre la bonne fiche | **RETENUE** |
| A9 | notre usage (8 rechargements) ; R4-38 ; à éviter R3-17 | — | après une décision, la ligne part sur place ; le résultat est annoncé ; position et filtres restent | test : la liste n'est pas reconstruite après une décision | **RETENUE**, à prouver à l'écran |
| A10 | R4-03, 04, 05, 01, 25, 27 ; R8-27 ; R12-03 à 08 | WCAG 2.2 | Approuver et Refuser : 44 px au moins, 48 visés, séparés de 8 px ; contraste 4,5 et 3, mesuré aussi sur fond nuit | mesures à 390 × 844 et outil d'accessibilité : 0 écart | **RETENUE** |
| A12 | R4-11, 12, 33 ; R16-01, 04, 05, 09 ; R15-20, 21 | Dash.fi, lot et refus confirmés | ce qui se défait : aucune confirmation ; ce qui ne se défait pas, et le lot : une confirmation qui nomme l'effet, le montant et la personne, d'aspect différent | liste écrite par source : se défait ou non ; test sur chaque cas | **RETENUE**, attend H8 |
| A13 | R4-09 ; R16-08 ; R3-23, 67, 70 ; voix : 13 auteurs, 6 fils ; 5 auteurs, 3 fils | Ramp, un rappel par jour | les rappels d'une même personne sont réunis en un seul message, une fois par jour au plus | test : 6 demandes en retard = 1 rappel, qui ouvre la file | **RETENUE**, mais l'envoi se fait hors des deux écrans : tâche à confier au propriétaire des notifications ; mesurer d'abord notre volume |
| A14 | R16-12, 13 ; R15-10, 11, 12 ; pour : R15-08, R2-31 | Sesame, Rindegastos | balayer pour approuver ou refuser | — | **REJETÉE** : sens opposés selon les produits, geste caché, plus d'erreurs selon une étude sans chiffres publics |
| A16 | pour : R15-14, 15 ; contre : R15-26 | Zoho, WhatsApp | étendre la décision hors de la boîte (WhatsApp, autres notifications) | — | **REJETÉE** : aucune voix, aucune mesure ; la décision par notification déjà en place n'est pas touchée |
| A18 | R4-12, 13, 32 ; R16-01, 02 ; proche : R2-32 | aucune pour une approbation | juste après « Approuver », la ligne laisse place à « Approuvé — Annuler » ; l'effet attend la fin du délai | test : annuler dans le délai ne lance rien ; l'annulation se fait au doigt et au clavier | **DIFFÉRENCIATEUR**, attend H8 ; la durée est à essayer, aucune source n'en donne |
| A19 | R7-12, 13, 38 ; R11-25 ; voix : 6 auteurs, 3 fils | à éviter : Dolibarr | un envoi qui échoue ne bloque ni n'annule la décision | test : envoi en erreur, décision gardée, échec noté | **RETENUE** ; notre état n'a pas été vérifié |

### 5.3 Beauté

| id | Preuve | Référence | Exigence observable | Fait quand | Décision |
|---|---|---|---|---|---|
| B1 | R18-22, 24 ; R8-26 ; R13-13, 16, 18, 19, 28 | Stripe, échelle courte | 3 tailles de texte au plus, 12 px au moins ; titre au plus deux fois le texte ; espacements multiples de 4 px ; peu d'ombres | script de mesure sur les deux écrans : 0 écart | **RETENUE** |
| B2 | R8-04 ; R18-03, 23 ; notre usage (I2, défaut 15) | Shopify, l'essentiel d'abord | dans une ligne ou une carte, ce qui est demandé, qui et combien passent devant la source ; un montant absent ne laisse pas de vide | capture à 390 px : le titre de chaque carte est la demande ; aucun « — » en grand | **RETENUE** ; la place exacte de chaque élément n'est établie par aucune page |
| B3 | R18-25, 26, 27, 28 ; R9-04 | Carbon, GOV.UK | un état se lit sans la couleur, par un mot ; 5 états au plus ; rouge réservé au retard et à l'urgent ; Approuver et Refuser écrits en toutes lettres | capture en gris : tout reste compris | **RETENUE** |
| B4 | pour dense : R8-04, 05 ; R18-20, 21 ; pour aéré : R8-17, R18-17, 18 ; R18-33 | — | imposer une densité au nom de la recherche | — | **REJETÉE** : preuves contradictoires ; à trancher par paires et à l'usage |
| B5 | pages confirmées E1, D1, D2, N5 (CV-A, CV-E) | Things 3 pour l'accueil ; Linear pour la boîte au bureau ; Spendesk ou Dynamics au téléphone | chaque écran est jugé contre une référence nommée, dans les deux ordres | captures faites au poste ; critère K8 du contrat de sortie | **RETENUE** ; Reda choisit les références |
| B6 | R18-15 ; R15-02 | Sunsama, nombre de jours de report | chaque ligne dit l'attente en mots, « attend depuis 3 jours ouvrés », sans couleur tant que ce n'est pas en retard | test du texte à 0, 1, 3 jours et en retard | **DIFFÉRENCIATEUR** |

### 5.4 Comptes

| Axe | Retenues | Différenciateurs | Rejetées | À poser d'abord |
|---|---|---|---|---|
| Fonctions | 10 (E8, E9, E10, E11, A1, A5, A6, A8, A11, A17) | 0 : tout existe déjà ailleurs | 3 (E3, E13, A15) | 2 (E1, E5) |
| Facilité | 14 (E2, E4, E6, E7, E12, A2, A3, A4, A7, A9, A10, A12, A13, A19) | 1 (A18) | 2 (A14, A16) | 0 |
| Beauté | 4 (B1, B2, B3, B5) | 1 (B6) | 1 (B4) | 0 |
| **Total : 38** | **28** | **2** | **6** | **2** |

### 5.5 Ce que les nouvelles preuves font aux exigences de `SYNTHESE.md`

| Exigence | Effet | En une phrase |
|---|---|---|
| E1 | **nuancée** | le besoin est mieux prouvé, le maintien de la grille aussi ; passe de « retenue » à « à poser », à cause de D-ASUP-7 |
| E2 | renforcée | on sait maintenant qu'une pastille déplace le clic (R4-08) |
| E3 | renforcée dans son rejet | la personnalisation sert peu ; mais le choix de l'écran d'arrivée en sort, en E8 |
| E4, E6, E7 | renforcées | E4 est retenue pour la boîte sans attendre H1 ; E6 distingue désormais « vide » de « en panne » |
| E5 | nuancée | suit le sort de E1 ; « 4 lignes » reste un choix maison |
| A1, A2 | renforcées | éditeurs et voix nouvelles vont dans le même sens |
| A3 | **renforcée** | les voix n'étaient qu'une anecdote, elles atteignent le seuil (3 auteurs, 3 produits) |
| A4 | **nuancée** | séparée en trois : retirer sa décision (A4), confirmer le grave (A12), annuler tout de suite (A18) ; la ressaisie qui marche est un vrai contre-argument |
| A5 | renforcée, avec réserve | obligatoire chez trois produits, facultatif chez d'autres |
| A6 | **renforcée** | l'absence passe d'anecdote à thème (4 auteurs) ; il faut aussi avertir le suppléant |
| A7 | renforcée | thème le plus partagé, français compris |
| A8 | **contredite sur un argument** | « aucune voix ne le réclame » est faux : 13 auteurs ; la décision de ne pas étendre tient par le volume, qui reste à mesurer |
| A9, A10 | renforcées | A10 : viser 48 px plutôt que 44 |
| B1 | renforcée | 3 tailles et 12 px ont maintenant leurs sources |

**Décisions à poser.** H1 : ajouter au dossier le contre-argument de la grille et l'option « chacun choisit son écran d'arrivée ». H8 : poser les trois volets ensemble (A4, A12, A18). H5 : préciser que le suppléant est averti. H2, H4, H6, H10, H11 : recommandations renforcées. H3 : soutenue par les droits chez Jobber et Housecall Pro. H7 et H9 : **rien de probant lu** pour une équipe de moins de dix.

## 6. Ce qui n'est pas établi

| Point | Ce qui le trancherait |
|---|---|
| Combien d'approbations par semaine, leur délai, la part décidée au téléphone ou en lot | les dates de demande et de décision en production, en lecture seule, et le type d'appareil |
| Ce que chacun fait dans la première minute | le premier écran ouvert après connexion (journaux), ou observer l'équipe un matin |
| Grille contre « ma journée » : gain réel | essai chronométré avec l'équipe sur les trois métiers, ancien puis nouvel accueil |
| Annuler contre confirmer ; durée du délai | compter chez nous les décisions retirées et les erreurs découvertes après ; essayer deux durées |
| Décide-t-on sans lire ? | part des décisions prises sans ouvrir la fiche, et décisions ensuite renversées |
| Erreurs de balayage | l'article complet de R16-12 (403) ou le fil Oracle R15-35 (503, piste non lue), lus par une personne |
| Chiffre exact, « 99+ » ou simple point | aucune étude trouvée ; essai maison |
| Trop de rappels chez nous ? | compter les avis envoyés par personne et par jour, lecture seule |
| Absence qui bloque une demande | demandes restées en attente pendant une absence connue |
| Besoins d'une PME marocaine ; voix en arabe sur nos écrans | entretiens avec nos utilisateurs, seule source directe |
| Place du montant, du demandeur, de l'ancienneté sur une ligne | captures des références au poste, puis essai de deux dispositions |
| Dense ou aéré | paires au poste, puis une semaine d'usage de chaque |
| Beauté des écrans de référence | une personne ouvre les adresses du § 3.3 ; jugement par paires |
| Raison du retour de la grille chez Frappe ; état actuel de l'accueil SAP | billets frappe.io et pages sap.com (403), lus par une personne |
| Ce que nos écrans montrent vraiment | lecture à l'écran avec chaque rôle |
| Un envoi en échec bloque-t-il une de nos décisions (A19) ? | test serveur |

## 7. Sources qui ont refusé, et textes adressés aux agents

Aucun refus n'a été contourné. Certains hôtes ont refusé une page et servi les autres.

| Message | Hôtes |
|---|---|
| 403 | www.sap.com · community.sap.com · answers.sap.com · blogs.sap.com · community.hubspot.com (une page) · support.monday.com · help.clickup.com · help.superhuman.com · help.pleo.io · smartinsights.com · cris.bgu.ac.il · coupa.com · apqc.org · core.ac.uk · servicenow.com/community · community.smartsheet.com · community.concur.com · support.zendesk.com · capterra.com · g2.com · community.ramp.com · softwareadvice.fr · io.hsoub.com · frappe.io · discuss.frappe.io (page de recherche) · oracle.com · community.expensify.com · support.perk.com · support.clicktime.com · help.hotschedules.com · community.freshworks.com · dl.acm.org · misq.umn.edu · news.byu.edu · tandfonline.com · yadda.icm.edu.pl · community.getjobber.com · community.pennylane.com · academic.oup.com · support-fr.qonto.com · help.certify.com · portfolio.erau.edu |
| 429 | viget.com · apps.apple.com (trois pages françaises, après des lectures réussies) · volta-electricite.info |
| 503 | community.oracle.com · lri.fr · ojs.ruc.dk |
| Page de contrôle anti-robot, péage ou autorisation | mediatum.ub.tum.de · dl.eusset.eu · pubmed.ncbi.nlm.nih.gov · pmc.ncbi.nlm.nih.gov (deux pages) · link.springer.com · contractortalk.com · hvac-talk.com · commentcamarche.net (refusé par l'outil de recherche) |
| Page vide ou titre seul | help.sap.com (partie « docs ») · help.salesforce.com (certaines) · help.asana.com (certaines) · help.bill.com · community.atlassian.com · docs.infor.com · developer.apple.com · m3.material.io · m2.material.io · oneidentity.com · ideas.salesforce.com · ink.library.smu.edu.sg · humanfactors.jmir.org · sback.it · mycourses.aalto.fi · play.google.com (page tronquée) |
| Hôte non résolu | newsletter.linear.app · help.qonto.com · healthit.ahrq.gov · jgvjg48436.lithium.com |
| Fichier trop gros ou illisible | un article sur cs.umd.edu · medius.com · plg.uwaterloo.ca |

**Textes adressés aux agents, lus comme des données et ignorés** : linear.app invite les agents à se connecter à son serveur ; docs.stripe.com les invite à installer un outil et à lancer une commande. Rien n'a été installé, connecté ni lancé.

## 8. Écarts de méthode

- **Budgets de recherches dépassés** : R6 (11 pour 10), R7 (19 pour 18), R15 (31 pour 20), R17 (27 pour 24). R15 a aussi dépassé son nombre d'appels (environ 95 pour 90).
- **Essais en trop sur des hôtes qui refusaient** : R1, R3, R6, R15, R17, R18. Quelques adresses ont été devinées (R1, R2, R3), sans qu'aucun point n'en vienne.
- **PDF que l'outil ne rendait pas** : lus sur la copie que l'outil de lecture avait lui-même enregistrée, sans autre accès au réseau. Quatre sont signalés en R5 et R14 ; R4, R16, R18 et les vérificateurs ont fait de même.
- **Citations** : l'outil rend la page à travers un petit modèle. Une citation « confirmée » peut différer de quelques mots. Cette synthèse paraphrase ; rouvrir la page avant toute citation publique.
- **Vérification en deux temps** : le premier vérificateur de R3 à R5 a manqué de budget ; un agent neuf a repris les onze points restants (`CV-B2`).
- **Désaccord entre vérifications** : `V2` confirmait quelques détails de R5 que `CV-B` n'a pas retrouvés (R5-08, 13, 24) ; la plus récente l'emporte et rien ne repose dessus.
- **Non contrôlé** : les absences (« personne ne s'en plaint »), les comptes de recherches déclarés par les lanes, les pistes non lues. Elles ne fondent rien.
- **Écarté** : l'effectif de l'étude de 1995 sur l'esthétique (sources contradictoires), la note de Praxedo (sans adresse), et les quatre points jugés FAUX à la contre-vérification.
- **Poids des voix** : beaucoup viennent de forums d'éditeurs, de développeurs ou d'intégrateurs. Aucune ne vient d'un installateur solaire déclaré.
