# R30 — Réponses aux questions de l'amélioration 1 (Inventaire et TelComptage), tour 4

Source des questions : `../amelioration/A1-inventaire.md`, section 4. Outil : `WebSearch` seul, 24 recherches faites.
Tout point est un « (résumé) » : je n'ai lu que le résumé rendu par le moteur, aucune page ouverte, aucune citation.
Type : U = utilisateur (forum), E = éditeur ou fabricant, T = tiers (guide, blog, formation). Les blogs d'un vendeur sont E.

## Recherches faites (requêtes exactes)

- Q1 : « inventory count app offline sync stock moved while counting timestamp » ; « cycle count transactions after count was entered offline upload later variance calculated against quantity at time of count » ; « inventaire mobile hors ligne mouvements pendant le comptage écart faux horodatage synchronisation logiciel stock » ; « Odoo inventory adjustment conflict quantity changed since counted "keep counted quantity" "keep difference" »
- Q2 : « cycle count reason codes list small warehouse most used » ; « inventory adjustment reason codes too many everyone picks the first one forum » ; « codes motif écart d'inventaire liste magasin petite équipe causes les plus fréquentes combien de codes » ; « warehouse staff always choose "other" or first reason code adjustments data useless keep list short experience »
- Q3 : « blind count vs visible quantity recount immediately user review » ; « "blind count" show system quantity only after entry mismatch prompts recount counters complain » ; « we switched to blind counts warehouse workers experience forum recounts slower pros and cons reddit »
- Q4 : « counting partial cable reel remaining length inventory electrician » ; « estimate wire left on spool without unrolling weigh sequential footage marks electricians forum » ; « métrage restant touret de câble entamé sans le dérouler peser repères métriques gaine inventaire »
- Q5 : « two people counting same location inventory app conflict overwritten count » ; « inventory count "already counted by" another user warning add or replace quantity multiple counters Sortly Odoo Zoho »
- Q6 : « van stock count technician weekly phone how long does it take » ; « reddit HVAC electricians truck inventory count every week techs hate it takes minutes » ; « inventaire camionnette technicien combien de temps comptage stock véhicule chaque semaine smartphone »
- Q7 : « undo posted inventory count adjustment » ; « reverse inventory adjustment posted by mistake who has permission forum Odoo "revert inventory adjustment" » ; « inFlow OR Sortly OR Fishbowl completed stock count made a mistake how to undo adjustment reopen »
- Q8 : « scan next item auto save previous count mobile inventory » ; « inventory scanner app scanning next barcode automatically confirms quantity wrong counts user complaint »

## Q1. Sortie faite entre le comptage sans réseau et son envoi

| Id | Axe | Type | Ce qui est dit (résumé) | Produit | Source |
|---|---|---|---|---|---|
| R30-01 | Fonction | E | Chaque mise à jour porte une heure fixée par l'appareil ; les changements sont appliqués selon cette heure, pas selon l'ordre d'arrivée (cas des ventes hors ligne). (résumé) | Square Inventory API | developer.squareup.com/docs/inventory-api/how-it-works |
| R30-02 | Fonction | E | Déconseillé : calculer un niveau sur l'appareil et l'envoyer comme un comptage physique, des ventes hors ligne peuvent manquer. (résumé) | Square | même page |
| R30-03 | Fonction | E | Signaler les articles dont le stock a bougé pendant la fenêtre de comptage ; envoyer en revue deux comptages du même casier ; envoi rejouable sans doublon. (résumé) | guide Cleverence | cleverence.com/amp/articles/business-blogs/offline-warehouse-cycle-count-4827/ |
| R30-04 | Fonction | E | L'heure du comptage physique est prise au premier scan de l'article. (résumé) | Oracle Store Inventory | docs.oracle.com/cd/E12454_01/sim/pdf/160/html/store_user_guide/stock_counts.htm |
| R30-05 | Fonction | E | L'écart se calcule contre une photo du stock prise à l'OUVERTURE du comptage, pas contre le stock du moment. (résumé) | Oracle Xstore | docs.oracle.com, « Variance Report » (retail-xstore 21.0) |
| R30-06 | Fonction | E | Un comptage ne peut pas être créé hors ligne. (résumé) | Oracle Xstore | docs.oracle.com, retail-xstore |
| R30-07 | Fonction | E | À l'inverse, l'écart est calculé avec le stock au moment de la mise à jour du comptage, pas à la saisie. (résumé) | Oracle JD Edwards | docs.oracle.com JDE 9.2, « Reviewing Cycle Count Variances » |
| R30-08 | Fonction | E | Réglage au choix : recompter obligatoirement si le stock a bougé pendant le comptage, laisser le compteur choisir, ou continuer sans alerte. (résumé) | NetSuite Smart Count | docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_46154957887.html |
| R30-09 | Facilité | E | Des mouvements entre le comptage et l'application font demander une confirmation avant d'appliquer. (résumé) | Odoo | odoo.com/documentation, « Count products » |
| R30-10 | Fonction | U | La fenêtre de conflit propose : garder le nombre compté (l'écart change), garder l'écart (le nombre change), ou abandonner et régler à la main. (résumé) | Odoo | odoo.com/forum, « error with inventory adjustment 273313 » |
| R30-11 | Facilité | U | Un utilisateur d'Odoo 15 : les deux premiers choix ne font rien, il reste bloqué. (résumé) | Odoo 15 | même fil |
| R30-12 | Fonction | E | Les comptages saisis hors ligne ne sont visibles que sur l'appareil jusqu'à l'envoi ; retrouver le réseau avant de valider est conseillé. (résumé) | WISK | help.wisk.ai/en/articles/4925254 |
| R30-13 | Fonction | E | Essai conseillé : 10 minutes sans réseau puis retour, aucun événement perdu. (résumé) | guide Cleverence (fr) | cleverence.com/articles/business-blogs-fr/ (guide « offline-first ») |

**Verdict : réponse appuyée** — garder l'heure du comptage et, si le stock a bougé, le dire avant d'appliquer (4 points d'éditeurs vont dans ce sens : R30-01, 03, 08, 09 ; 2 d'utilisateurs sur la fenêtre Odoo ; Oracle fait autrement, R30-05 et 07).
Pour l'écran : la ligne concernée dit « Sortie de 2 après votre comptage » et l'écart est calculé à l'heure de la saisie, sans fenêtre à trois choix.

## Q2. Raisons d'écart : lesquelles, et combien

| Id | Axe | Type | Ce qui est dit (résumé) | Produit | Source |
|---|---|---|---|---|---|
| R30-14 | Fonction | T | Causes d'un manque : prélèvement non saisi, casse, perte, article mal rangé. (résumé) | formation logistique | travail-industrie.com, formation entrepôt, module 4 |
| R30-15 | Fonction | T | Causes d'un surplus : réception mal saisie, retour non enregistré, article venu d'une autre adresse. (résumé) | formation logistique | même source |
| R30-16 | Fonction | T | Erreurs de saisie : quantité mal tapée à la réception, adresse erronée, prélèvement validé deux fois. (résumé) | formation logistique | même source |
| R30-17 | Fonction | E | Un code par défaut pour « cause inconnue ou autre », et un code pour un déplacement pendant le comptage. (résumé) | Flexe | flexesupport.zendesk.com/hc/en-us/articles/4961472568852 |
| R30-18 | Fonction | E | Un seul code par défaut peut être imposé à tous les comptages tournants. (résumé) | Oracle WMS | docs.oracle.com, « Configuring Reason Codes » |
| R30-19 | Facilité | E | Les listes de raisons sont filtrées par sens : un groupe pour les entrées, un pour les sorties. (résumé) | Dynamics 365 | learn.microsoft.com/en-us/dynamics365/supply-chain/warehousing/reason-codes-for-counting-journals |
| R30-20 | Facilité | E | À décider avant : raison obligatoire ou non, combien de codes, liste courte présélectionnée ou non. (résumé) | Dynamics 365 | learn.microsoft.com/en-us/training, « Work with reason codes » |
| R30-21 | Facilité | E | Les codes se restreignent par groupe d'utilisateurs et type d'opération, pour ne montrer que les utiles. (résumé) | Oracle WMS | docs.oracle.com, « Display Reason Code List of Values » |
| R30-22 | Fonction | E | On peut filtrer l'historique par raison, ce qui permet de vérifier l'usage des codes. (résumé) | Square | developer.squareup.com/docs/inventory-api/adjustment-reasons |

**Verdict : réponse partielle** — les familles par sens sont appuyées (3 points de tiers, 1 d'éditeur sur le filtrage par sens) ; aucun classement des raisons les plus utilisées, aucun seuil « au-delà de N on prend la première », aucun utilisateur.
Pour l'écran : garder les deux listes courtes selon le sens d'A1, avec « Je ne sais pas », sans rien cocher d'avance.

## Q3. Attendu caché avant la saisie, montré après

| Id | Axe | Type | Ce qui est dit (résumé) | Produit | Source |
|---|---|---|---|---|---|
| R30-23 | Facilité | E | Le nombre saisi est comparé à la validation ; en cas de différence, alerte avec « réessayer », « annuler », « mettre à jour » : c'est le « caché puis montré ». (résumé) | ShipEdge Blind Count | mobile-docs.shipedge.com/blind-count/overview/ |
| R30-24 | Fonction | E | Une différence peut partir en demande de recomptage avec une raison. (résumé) | ShipEdge | même page |
| R30-25 | Fonction | E | Au-delà d'un seuil, recomptage confié à une autre personne, qui ne voit pas le premier nombre avant d'avoir saisi le sien. (résumé) | Cleverence | cleverence.com/jobs-tasks/blind-count-make-staff-actually-count-items-4827 |
| R30-26 | Fonction | E | Un deuxième utilisateur doit confirmer quand les comptages divergent ; les ajustements faits entre les deux sont pris en compte. (résumé) | RetailOps | help.retailops.com/hc/en-us/articles/204282985 |
| R30-27 | Facilité | E | Le comptage à l'aveugle coûte un peu de temps et oblige à une procédure de recomptage. (résumé) | Uphance (blog) | uphance.com/blog/blind-inventory-counting/ |
| R30-28 | Fonction | E | Le comptage visible tend à confirmer le chiffre enregistré. (résumé) | Uphance (blog) | même page |
| R30-29 | Facilité | E | Par défaut le solde système est prérempli ; le mode aveugle est une option à part. (résumé) | Oracle PeopleSoft | docs.oracle.com, « Understanding Counts » |
| R30-30 | Facilité | T | Inconvénient cité : le compteur n'a pas la vue d'ensemble, et c'est long s'il y a beaucoup d'articles. (résumé) | Megaventory (blog) | blog.megaventory.com/blind-count-definition-pros-cons-examples/ |

**Verdict : réponse partielle** — le mécanisme existe (R30-23, 1 éditeur, plus le recomptage chez 2 autres) ; je n'ai trouvé AUCUN avis de compteur, ni pour ni contre.
Pour l'écran : garder « caché puis montré », avec « Recompter » qui revient à une case vide ; le choix reste à essayer avec le magasinier.

## Q4. Compter un rouleau de câble entamé sans le dérouler

| Id | Axe | Type | Ce qui est dit (résumé) | Produit | Source |
|---|---|---|---|---|---|
| R30-31 | Fonction | U | Inventaire annuel d'un groupe d'électriciens : peser le touret, retirer le poids à vide, diviser par le poids au mètre de la fiche fabricant. (résumé) | forum Eng-Tips | eng-tips.com/threads/...342714 |
| R30-32 | Fonction | U | Le même fil : c'est une estimation, à vérifier avant une coupe sur commande. (résumé) | forum Eng-Tips | même fil |
| R30-33 | Fonction | U | Autre méthode : compter les couches et les spires par couche, multiplier par la longueur moyenne d'une spire. (résumé) | forum Eng-Tips | même fil |
| R30-34 | Fonction | E | Des câbles portent un métrage imprimé, 0 au fond de la bobine : le dernier chiffre visible donne le reste. (résumé) | Cerrowire « True Sequential Footage » | cerrowire.com/?p=984 |
| R30-35 | Fonction | E | Southwire et Belden vendent aussi des bobines marquées. (résumé) | eTurns (blog) | eturns.com/resources/blog/5-tips-for-tracking-wire-and-cable-inventory/ |
| R30-36 | Facilité | E | Le technicien note l'usage sur place en scannant le lot et en saisissant le métrage utilisé. (résumé) | eTurns | même page |
| R30-37 | Facilité | E | En chantier : noter le dernier repère visible de chaque bobine, c'est le stock de départ du lendemain. (résumé) | guide Windy City Wire | windycitywire.com/blogs/...footage-markings (attribution incertaine dans le résumé) |
| R30-38 | Fonction | E | Autre voie : mesurer la résistance à l'ohmmètre et convertir en longueur (deux bouts accessibles). (résumé) | Cirris | cirris.com/how-much-wire-is-on-the-spool/ |

**Verdict : réponse appuyée** — deux méthodes simples : le repère imprimé (2 points d'éditeurs, plus le carnet de chantier) et la pesée (1 utilisateur) ; aucun chiffre d'erreur, et rien trouvé en français sur les repères.
Pour l'écran : pour le câble, offrir « dernier repère lu » ou « poids du touret » en plus de « mètres restants » tapés, avec la mention « estimé ».

## Q5. Deux personnes sur le même endroit

| Id | Axe | Type | Ce qui est dit (résumé) | Produit | Source |
|---|---|---|---|---|---|
| R30-39 | Fonction | E | Problème reconnu : l'enregistrement d'un utilisateur au téléphone écrase les saisies des autres sur un comptage partagé. (résumé) | ServiceTitan | help.servicetitan.com, « inventory counts multiple users... overwrites data » |
| R30-40 | Facilité | E | Contournement conseillé : donner à chacun sa part d'articles, ne pas toucher ceux des autres. (résumé) | ServiceTitan | même page |
| R30-41 | Fonction | E | Même symptôme signalé : la quantité d'un utilisateur remplace celle d'un autre. (résumé) | Oracle Retail | support.oracle.com, note 2776453_1 |
| R30-42 | Facilité | E | Conseil : travailler sur des catégories ou des lieux séparés. (résumé) | COGS-Well | cogs-well-inc.helpscoutdocs.com/article/100 |
| R30-43 | Fonction | E | Une écriture périmée est refusée et le conflit montré avant tout écrasement ; un envoi rejoué ne compte qu'une fois. (résumé) | CountSafe (Shopify) | apps.shopify.com/countsafe-inventory |
| R30-44 | Fonction | U | En cas de conflit, signaler l'article à recompter ; réessayer en silence cache que la quantité a changé. (résumé) | Shopify community | community.shopify.com/t/.../671985 |
| R30-45 | Fonction | U | « Le dernier gagne » fait perdre les autres comptages ; additionner des comptages séparés les conserve. (résumé) | Square community | community.squareup.com/.../371036 |
| R30-46 | Fonction | E | Un même article ne peut pas être compté par deux comptes dans une même session ; des sessions séparées sont réunies à la validation. (résumé) | module Odoo tiers | apps.odoo.com (module de comptage multi-utilisateur ; lequel : incertain) |
| R30-47 | Fonction | E | Double comptage à l'aveugle : conflit signalé quand les deux nombres diffèrent au-delà d'une tolérance. (résumé) | module Odoo tiers | apps.odoo.com |

**Verdict : réponse appuyée** — ne jamais écraser en silence (2 éditeurs qui reconnaissent le défaut, 2 utilisateurs, 1 application qui refuse l'écriture périmée) ; aucun texte d'écran trouvé pour la deuxième personne.
Pour l'écran : « Omar a compté 8 à 09:12 » sur la ligne, avec un choix explicite ; « ajouter » seulement si les deux ont compté des tas différents (idée à confirmer, avis).

## Q6. Temps accepté pour compter une camionnette

| Id | Axe | Type | Ce qui est dit (résumé) | Produit | Source |
|---|---|---|---|---|---|
| R30-48 | Facilité | E | Comptage complet d'un camion : 45 à 90 min sur papier, 20 à 35 min avec application et code-barres. (résumé) | FieldProxy (blog) | fieldproxy.ai/articles/inventory-cycle-counting-field-service-trucks |
| R30-49 | Fonction | E | Rythme conseillé : chaque semaine si le stock tourne vite, sinon tous les quinze jours ; contrôle quotidien des pièces critiques en 5 à 10 min. (résumé) | FieldProxy | même page |
| R30-50 | Facilité | E | Répartir : chaque camionnette compte une tranche de son stock chaque semaine. (résumé) | vendeur (Taskade ou FieldProxy, incertain) | taskade.com/prompts/field-service/van-stock-parts-inventory |
| R30-51 | Facilité | E | Comptage hebdomadaire annoncé à 15 min ; à éviter : 40 min chaque matin. (résumé) | guides vendeurs HVAC | enterprisedna.co/resources (attribution exacte non donnée par le résumé) |
| R30-52 | Facilité | E | Préférer noter les pièces à la clôture de l'intervention plutôt que compter. (résumé) | guides vendeurs HVAC | enterprisedna.co / servicetitan.com/blog |

**Verdict : réponse partielle** — chiffres d'éditeurs seulement (15 min à 35 min) ; aucun technicien trouvé, rien en français.
Pour l'écran : une liste courte par passage (une tranche, pas toute la camionnette), avec « Finir plus tard » ; la durée est à chronométrer sur place.

## Q7. Annuler un comptage appliqué par erreur

| Id | Axe | Type | Ce qui est dit (résumé) | Produit | Source |
|---|---|---|---|---|---|
| R30-53 | Fonction | U | Corriger par un nouvel ajustement, sans modifier ni supprimer celui validé, pour la traçabilité. (résumé) | Odoo | odoo.com/forum, « how to solve mistakes in inventory adjustment after having it validated » |
| R30-54 | Fonction | U | Un ajustement ne s'annule pas : poster un ajustement correctif. (résumé) | SAP | answers.sap.com/questions/12218368 |
| R30-55 | Fonction | E | Annulation réservée à un groupe d'utilisateurs. (résumé) | modules Odoo tiers (BrowseInfo, CIT, ZXS) | apps.odoo.com |
| R30-56 | Fonction | E | Comptage validé par erreur : exporter les écarts, les multiplier par −1, réimporter comme nouveau comptage. (résumé) | Globaltill | globaltill.zendesk.com/.../360061927093 |
| R30-57 | Fonction | E | Annulation possible seulement si aucun mouvement n'a suivi sur l'emplacement. (résumé) | Infor | docs.infor.com, « Reversing an adjustment transaction » |
| R30-58 | Fonction | E | L'annulation crée une nouvelle écriture ; l'originale et l'inverse restent visibles. (résumé) | AccountEdge | help.accountedge.com/ae06/mac/invadj-09.htm |
| R30-59 | Facilité | E | Une feuille de comptage terminée se rouvre (« Uncomplete ») avant finalisation ; un ajustement terminé a « Cancel adjustment ». (résumé) | inFlow | inflowinventory.com/support/cloud/how-to-create-and-complete-a-stock-count-web-app |
| R30-60 | Facilité | E | « Annuler » immédiat puis depuis l'historique pendant 7 jours ; un membre d'équipe n'annule que ses propres actions. (résumé) | Sortly | help.sortly.com/hc/en-us/articles/36955207860507 |
| R30-61 | Facilité | E | Un comptage terminé ne peut pas être annulé. (résumé) | Lightspeed X | x-series-support.lightspeedhq.com/hc/articles/25534284853659 |
| R30-62 | Facilité | E | Une validation de comptage met le stock à jour sans retour en arrière. (résumé) | Shopify | help.shopify.com/en/manual/inventory-and-locations/inventory-counts |

**Verdict : réponse appuyée** — écritures inverses visibles, réservées à un rôle (2 utilisateurs de forum pour le principe, 3 éditeurs pour l'écriture inverse ou le droit, 2 éditeurs sans retour).
Pour l'écran : sur la fiche du comptage appliqué, « Annuler ce comptage » pour le seul rôle qui peut appliquer, qui crée les mouvements inverses et prévient si des mouvements ont suivi.

## Q8. Scanner l'article suivant enregistre le précédent

| Id | Axe | Type | Ce qui est dit (résumé) | Produit | Source |
|---|---|---|---|---|---|
| R30-63 | Facilité | E | Scanner le code de l'article suivant valide le précédent (1 unité s'il était seul, sinon la quantité saisie). (résumé) | WISK | help.wisk.ai/en/articles/5260596 |
| R30-64 | Facilité | E | « Scan next » : le suivant s'ouvre après chaque enregistrement, et passer à un autre enregistre le dernier. (résumé) | Hilti OnTrack | help.ontrack3.hilti.com/hc/en-us/articles/40590213602449 |
| R30-65 | Facilité | U | Demande d'un mode « scanner = +1 » en comptage ; aujourd'hui le scan ne fait qu'identifier l'article. (résumé) | Square for Restaurants | community.squareup.com/.../844643 |
| R30-66 | Fonction | U | Des numéros d'article tombent dans la case quantité, peut-être un lecteur trop rapide. (résumé) | QuickBooks | quickbooks.intuit.com, « barcode scanning goes to quantity » |
| R30-67 | Fonction | U | Par moments le lecteur ajoute un mauvais article, souvent un scanné juste avant (vente, pas comptage). (résumé) | Shopify POS | community.shopify.com/t/.../164136 |
| R30-68 | Facilité | E | Une étape « relire les scans » avant que rien ne soit appliqué. (résumé) | Shopify inventory scanner | help.shopify.com/en/manual/shopify-admin/shopify-app/inventory-scanner |

**Verdict : réponse partielle** — 2 éditeurs le font ; aucun avis d'utilisateur sur le passage automatique lui-même ; 2 rapports voisins d'erreurs de lecteur.
Pour l'écran : on peut enregistrer au scan suivant SEULEMENT si un nombre a été saisi (jamais un « 1 » supposé, avis), avec un bandeau « Article précédent : 8, enregistré » et un retour en un geste.

## Ce qui ressort

- Heure du comptage gardée et conflit dit en clair : la pratique la mieux soutenue (Square, NetSuite, Odoo).
- Le défaut le plus documenté est l'écrasement entre deux compteurs.
- Une annulation = des écritures inverses, avec un droit.
- Câble : lire le repère ou peser ; personne ne déroule.
- Raisons : deux listes courtes par sens, rien de plus précis n'est prouvé.

## Ce qui se contredit

- Stock de référence : à l'ouverture du comptage (Oracle Xstore), à la mise à jour (JD Edwards), à l'heure de chaque saisie (Square). Trois choix différents.
- Annulation : possible (inFlow, Sortly), impossible (Lightspeed, Shopify).
- Attendu prérempli par défaut (PeopleSoft) contre caché (ShipEdge, Cleverence).

## Ce que je n'ai pas trouvé

- Aucun avis de compteur sur « caché puis montré » ni sur le passage automatique au suivant.
- Aucune statistique sur les raisons d'écart les plus choisies.
- Aucun témoignage de technicien sur le temps de comptage d'une camionnette.
- Aucun texte d'écran pour la deuxième personne qui compte.
- Des recherches ciblant Reddit n'ont rendu aucun fil Reddit.

## Récapitulatif : question → verdict → conséquence pour le dessin

| Question | Verdict | Conséquence |
|---|---|---|
| 1. Sortie entre comptage hors ligne et envoi | appuyée | Comparer à l'heure de la saisie et dire sur la ligne qu'un mouvement a suivi |
| 2. Raisons d'écart | partielle | Deux listes courtes par sens, « Je ne sais pas », rien de coché |
| 3. Caché avant, montré après | partielle | Garder, puis essayer avec le magasinier |
| 4. Rouleau entamé | appuyée | Repère lu ou poids, marqué « estimé » |
| 5. Deux personnes | appuyée | Jamais d'écrasement silencieux : nom, heure, choix |
| 6. Durée pour la camionnette | partielle | Petite tranche par passage, « Finir plus tard », chronométrer |
| 7. Annuler un comptage appliqué | appuyée | Mouvements inverses visibles, réservés au rôle qui applique |
| 8. Scan suivant = enregistrer | partielle | Seulement après un nombre saisi, avec retour en un geste |
