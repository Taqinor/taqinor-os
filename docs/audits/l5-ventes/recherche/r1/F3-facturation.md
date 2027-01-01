# Lane F3 — Facturation (round 1)

Recherche du 01/01/2027. Citations réduites à des fragments de quelques mots. « PL » = page lue, « extrait » = résumé de recherche seulement.

## 1. Ce qui a été cherché

- Environ 20 recherches web (Pennylane, Sellsy, Axonaut, Evoliz, Zoho, Stripe, Xero, QuickBooks, Henrri, FreshBooks, forum artisans), puis lecture directe des pages.
- Étudiés en profondeur : **Pennylane, Sellsy** (FR), **Evoliz + Axonaut** (FR, moins profond), **Stripe / Zoho** (EN). Survolés : Xero (forum d'idées), QuickBooks, FreshBooks, Henrri.
- Accès : `help.sellsy.com` lu en HTTP simple (l'outil de lecture échouait en DNS, le site ne refusait pas). `help.evoliz.com` : nom non résolu, **non lu** (seul `evoliz.com` l'a été).
- **Source refusée** : `support.henrri.com` (HTTP 403). Rien n'est bâti dessus.
- Forum francophone artisans : la requête n'a ramené que des pages d'éditeurs. Aucune voix d'utilisateur FR obtenue.
- Les règles légales françaises citées par ces outils (40 €, mise en demeure, Factur-X) ne sont **pas** transposables au Maroc sans vérification.

Abréviations d'URL :
- P = https://help.pennylane.com/fr/articles/
- S = https://help.sellsy.com/fr/articles/
- A = https://axonaut.com/

## 2. Constats

### Liste des factures et statuts

1. Sellsy a des statuts de paiement courts et surtout automatiques : « À régler, Paiement partiel, Payée, Retard, Annulée ». · S5870726-statuts-de-documents (01/12/2026, PL) « La plupart des changements de statut sont automatiques » · Savoir qui doit quoi sans cocher à la main · **À garder.**
2. Pennylane n'a **pas** de statut « partiellement payée » : la facture reste « À venir » ou « En retard ». · P18710-comprendre-les-differents-statuts-d-une-facture-client (09/11/2026, PL) « apparaîtra toujours comme » · Contre-exemple : un client qui a payé la moitié ressemble à un client qui n'a rien payé · **À éviter.**
3. Zoho distingue « partiellement payée », « en retard » et « vue par le client ». · https://www.zoho.com/us/invoice/kb/invoices/estimates-invoices-status.html (non datée, PL) « Client viewed » · Savoir si le client a ouvert avant de l'appeler · **À garder** (partiel + vu).
4. Sellsy ajoute à la liste les colonnes « Statut de relance » et « Date de dernière relance ». · S5870873-etape-3-consulter-les-relances-liees-a-un-document (01/12/2026, PL) · Éviter d'ouvrir chaque facture pour savoir si elle a été relancée · **À garder.**
5. Evoliz sépare les factures « bientôt à échéance » de celles « déjà en retard », avec jours de retard et dernière relance. · https://evoliz.com/logiciel-facturation/relances-impayes/suivi-des-paiements-et-relance-des-impayes/ (non datée, PL) « Deux listes distinctes » · La page est une file de travail, pas un registre · **À garder.**
6. Pennylane : filtres cumulés (logique ET) qui persistent dans la session ; la recherche ne porte pas sur les montants ; le tri par nom de client est impossible sur les factures clients. La page ne parle ni de vues enregistrées ni d'actions groupées. · P197853-chercher-et-filtrer-des-factures (16/11/2026, PL) · Retrouver une facture · Filtres persistants **à garder** ; tri client impossible **à éviter**.
7. Evoliz et Zoho gardent la facture irrécouvrable hors des impayés sans la supprimer ; Zoho sépare « Write off » (perte, réversible) et « Void » (document annulé). · https://www.zoho.com/us/invoice/help/invoice/managing-invoices.html (non datée, PL) · Une vieille créance morte pollue la liste des retards · **À garder** : un état « litige / perdu » qui arrête les relances (Axonaut fait de même, constat 27).

### Devis vers facture, acompte, situation

8. Partout étudié, l'acompte et le solde partent du devis (ou BC), pas d'une facture précédente. Pennylane : menu « Convertir en », pourcentage ou montant, avec cumul déjà facturé et reste calculés avant validation. · P18629-creer-et-modifier-des-factures-d-acompte-intermediaires-ou-de-solde (date exacte non affichée, PL) « Repartez toujours du devis » · Les erreurs de solde · **À garder.**
9. Pennylane verrouille le devis dès la facture d'acompte finalisée ; un seul brouillon à la fois par devis ; pas d'échéancier programmé ; avancement global seulement, pas par ligne ; pas de retenue de garantie. · même page (PL) « Un seul brouillon » / « ne peut plus être modifié » · Verrou = cohérence ; le reste sont des limites · Verrou + brouillon unique **à garder** ; absence d'échéancier **à éviter**.
10. Sellsy permet plusieurs acomptes jusqu'à 100 % et une seule facture de solde ; l'acompte ne reprend aucune ligne du devis, seulement un montant ; le solde reprend toutes les lignes. · S5870748-utiliser-les-factures-d-acompte (30/11/2026, PL) « jusqu'à 100% » · Encaisser en plusieurs fois avant pose · **À garder.**
11. Sellsy offre trois mécanismes distincts (acompte, facture partielle par lignes/quantités avec reliquats, avancement) avec des interdits croisés. · S5870750-utiliser-les-factures-partielles (30/11/2026, PL) · Couvrir livraison partielle et travaux · **À éviter** pour une petite équipe : trois chemins voisins = erreurs de choix.
12. Sellsy : suivi d'avancement unique chez les outils lus. Colonnes et filtres « Avancement » dans la liste des devis/BC, total « Restant à facturer » en tête de liste, code couleur (rouge jusqu'à 25 %, jaune, vert au-delà de 75 %), schéma du cycle avec acomptes et avoirs. · S11410927-suivre-les-cycles-d-avancement (30/11/2026, PL) « Restant à facturer » · Voir l'argent signé mais pas encore facturé · **À garder** (le « reste à facturer » est le constat le plus utile de cette lane).
13. Sellsy avancement : global ou détaillé par ligne (jamais mélangés), acomptes déduits automatiquement de la première situation, décompte général obligatoire à la clôture. · S11092443-facturer-a-l-avancement (30/11/2026, PL) « automatiquement déduits » · Travaux longs · Utile seulement si chantiers facturés par avancement ; sinon **à éviter** (échéancier fixe plus simple).
14. Evoliz : situations globales ou détaillées, 4 modes de déduction des acomptes (prorata, début, fin, aucun), retenue de garantie, décompte à chaque situation ; tous les acomptes doivent précéder la première situation ; non disponible sur mobile. · https://evoliz.com/logiciel-facturation/devis-factures/facture-davancement/ (non datée, PL) · BTP · Les 4 modes **à éviter** (choix de trop) ; le décompte récapitulatif **à garder**.
15. Axonaut : l'acompte se crée depuis l'onglet « Acompte & Solde » en bas d'une facture ; le solde depuis la commande, acompte déduit. · A`aide/gerez-vos-factures/faire-un-acompte-sur-axonaut` (15/12/2026, PL) « sans doublon ni oubli » · Même besoin, mais chemin plus caché que « Convertir » · Déduction auto **à garder**.
16. Sellsy propose une automatisation : devis accepté → facture **brouillon** créée seule. · S12802740-convertir-un-document-accepte-en-facture (15/09/2026, PL) « facture brouillon » · Aucun devis signé oublié, sans rien envoyer au client · **À garder.**
17. Xero relie le passage devis → acompte à une demande de 2015 encore ouverte ; le flux natif (acompte créé et envoyé à l'acceptation) est annoncé en usage limité. · https://productideas.xero.com/forums/967115-invoices-quotes/suggestions/44960839-quotes-convert-to-a-deposit-invoice-and-remainin (réponse du 29/10/2026, PL) « in the new year » · Suivre le solde à la main mène à des montants oubliés · L'acompte à l'acceptation **à garder**.

### Paiements partiels et échéances

18. Sellsy : échéances multiples sur un document (raccourcis 2 à 24 fois), total des échéances = total dû, document en retard dès qu'une échéance l'est, paiement rattaché à une échéance, avoir imputé sur la plus ancienne. · S5871076-utiliser-les-reglements-avec-echeances-multiples-sur-les-documents-de-vente (01/12/2026, PL) « passent automatiquement en retard » · Tranches type 30/60/10 sur une seule facture · **À garder.**
19. Zoho : « Record Payment » depuis la facture (montant, frais, date, mode, référence), trop-perçu conservé en crédit à appliquer plus tard. · https://www.zoho.com/us/invoice/help/invoice/payments-received.html (non datée, PL) « partially paid » · Espèces / virements saisis à la main · **À garder.**
20. Stripe seul propose de solder automatiquement un écart sous un seuil choisi, et garde le trop-perçu en solde client. · https://docs.stripe.com/invoicing/automatic-collection (non datée, PL) « partially paid within the set amount » ; https://docs.stripe.com/invoicing/partial-payments (PL) · Les écarts de quelques dirhams qui laissent une facture « en retard » · **À garder** avec un seuil petit et visible.

### Avoirs

21. Chez Pennylane, Sellsy, Axonaut : une facture finalisée ne se modifie ni ne se supprime, on crée un avoir **depuis la facture**, prérempli et lié. Sellsy a un filtre « Avoir lié ». · S5870726 (PL) « Avoir lié » ; A`aide/gerez-vos-factures/comment-faire-un-avoir-sur-axonaut` (15/12/2026, PL) « numérotation reste continue » · Corriger sans casser la numérotation · **À garder.**
22. Pennylane : l'avoir d'acompte / situation / solde est toujours total, seules les dates sont modifiables, il faut annuler le solde avant l'acompte, et des blocages existent (avoir à 0 €, solde déjà payé) avec saisie manuelle en contournement. · P175963-creer-un-avoir-de-facture-d-acompte-intermediaire-ou-de-solde (29/12/2026, PL) « annule toujours l'intégralité » · Contre-exemple · Blocage sans issue **à éviter** ; le bouton grisé doit dire pourquoi.
23. Stripe : l'avoir réduit d'abord le reste dû ; l'excédent doit être explicitement remboursé, crédité ou déclaré hors outil ; avoir possible ligne par ligne avec motif ; à 0 la facture passe « payée ». · https://docs.stripe.com/invoicing/dashboard/credit-notes (non datée, PL) « Select a reason » · Avoir partiel clair · Motif obligatoire et effet prévisualisé **à garder** ; passer « payée » par simple avoir **à éviter** (confond encaissé et annulé).

### Relances

24. Pennylane seul (parmi les pages lues) permet une étape « Avec validation » : la relance attend qu'on l'envoie ou la supprime. · P18691-relancer-des-clients-automatiquement (« Mis à jour cette semaine », PL) « Avec validation » · Ne pas envoyer à un client avec qui on est en discussion · **À garder** (défaut recommandé pour une petite équipe).
25. Pennylane : piège majeur, les relances d'une facture partiellement payée portent le montant total. · même page (PL) « non sur le solde restant dû » · Relancer un client sur de l'argent déjà versé · **À éviter** absolument : toujours le reste dû.
26. Pennylane : pause par facture, exclusion par client, historique avec date et « lu » mais sans le texte envoyé. · même page (PL) · Garder la main, prouver l'envoi · Pause facture **à garder** ; historique sans texte **à éviter**.
27. Axonaut : trois niveaux (courtois, ferme, mise en demeure), ne relance que l'impayé, sort le litige et les clients avec échéancier convenu, conseille aussi d'appeler. · A`fonctionnalites/devis-factures/relances-impayes` (02/12/2026, PL) « Seules les factures en attente » · Escalade graduée sans gaffe · **À garder**, surtout l'exclusion « échéancier convenu ».
28. Sellsy : relance unitaire, en masse depuis la liste filtrée « Retard », ou automatique ; plan choisi **par client** (ou désactivé) ; jours et heures d'envoi, délai minimal entre deux relances ; arrêt au changement de statut. · S5870830, S5870840, S5870875 (11/09/2026, PL) « nombre minimum de jours » · Ne pas harceler, traiter tous les retards d'un coup · **À garder.** Limite : les plans automatiques ne s'appliquent qu'aux documents créés après activation (S5870836, PL), **à éviter**.
29. Sellsy, Axonaut et Pennylane diffèrent sur les **devis** : Sellsy relance aussi les devis Envoyé/Lu/Expiré et Axonaut les devis en attente ; Pennylane exclut les devis. · S5870836 (PL) ; P18691 (PL) ; Axonaut (PL) · Devis oubliés · **À garder** (même file pour devis et factures).
30. Evoliz seul (parmi les lus) envoie courrier simple ou recommandé depuis l'outil ; scénarios jusqu'à 5 étapes, avant et après échéance, arrêt au paiement total, même par virement rapproché. · page relances Evoliz (PL) « avant comme après l'échéance » · Preuve légale · Relance avant échéance **à garder** ; courrier intégré sans intérêt pour le Maroc (à confirmer).
31. Zoho permet de noter une « date de paiement promise » et de caler les rappels dessus. · https://www.zoho.com/us/invoice/help/invoice/managing-invoices.html (PL) « Expected Payment Date » · Le client dit « vendredi » : ne pas relancer avant · **À garder**, très adapté à un suivi par téléphone/WhatsApp.
32. Stripe n'envoie pas de rappel si un paiement est en cours de traitement, et peut classer « irrécouvrable » à 30/60/90 jours. · https://docs.stripe.com/invoicing/automatic-collection (PL) « won't send that reminder » · Fausse relance · Chèque/virement en attente = relance suspendue, **à garder** ; classement automatique **à éviter**.
33. FreshBooks : jusqu'à 3 rappels, pénalité de retard calculable sur le reste dû, demande d'acompte sur la facture. · https://support.freshbooks.com/hc/en-us/articles/227559727 (extrait seulement, **ne fonde rien**).

WhatsApp comme canal de relance : aucune des pages lues ne le décrit (non cherché spécifiquement).

## 3. Voix d'utilisateurs

Sources : forum officiel d'idées de l'éditeur Xero (anglais, non payant, auto-sélectionné). Les demandes sont réécrites en problèmes.

| Problème | Auteurs distincts | Période | Poids |
|---|---|---|---|
| « Je dois suivre à la main acompte et solde d'un devis accepté » | 14 entrées de commentaire, environ 12 auteurs en excluant un vendeur tiers et un doublon ; 75 votes | 2022-2026 | solide |
| « Les relances s'arrêtent alors que la facture est toujours due » (arrêt au-delà de 60 jours selon l'auteur de l'idée) | 6 commentateurs + l'auteur ; 18 votes | 2023-2026 | solide |
| « La relance est tout ou rien, je veux la régler par client » | 1 (extrait) | non établi | anecdote |
| « Via l'API, lignes d'acompte et de solde se retrouvent sur les deux factures » (Pennylane, forum développeur, extrait) | 1 | non établi | anecdote |

URL du fil relances : https://productideas.xero.com/forums/967115-invoices-quotes/suggestions/46878931-invoices-automatically-send-invoice-reminders-fo (PL, dernière réponse 2026).

## 4. Contre-arguments

- **Automatiser les relances** n'est pas un gain certain : montant total relancé après paiement partiel (constat 25), paiement non rapproché = relance à tort. Un article de trésorerie vu en extrait alerte sur le même risque. Pour une équipe de 2-3 personnes, une file « à relancer aujourd'hui » avec envoi en un geste peut suffire.
- **Verrouiller le devis après acompte** (constat 9) gêne le changement de périmètre (un commentateur Xero demande justement à modifier après acompte). Il faut alors un chemin d'avenant / nouvelle version.
- **Avancement par ligne** : pertinent en BTP ; aucun élément montrant qu'un installateur résidentiel en a besoin.
- **QuickBooks** : réponses communautaires (extraits) selon lesquelles la facturation d'avancement ne convient pas aux acomptes clients (traitement comptable) : ne pas confondre acompte et situation.
- Contre le constat 12 (« reste à facturer ») : aucun contre-argument trouvé (pas de requête dédiée ; requêtes Sellsy avancement / relances).

## 5. Zones minces ou à creuser au round 2

- Aucune voix francophone d'utilisateur ; forums artisans / auto-entrepreneurs à viser par URL directe.
- Evoliz : centre d'aide non lu (relances, acompte, états de facture).
- Henrri : refusé (403). QuickBooks, FreshBooks, Xero (aide officielle) : non lus.
- Beauté et ergonomie visuelle de la liste des factures : la documentation ne permet pas d'en juger (captures non examinées).
- Mobile : enregistrer un paiement ou relancer depuis le téléphone, peu couvert (seulement des limites Zoho et Evoliz).
- Droit et usage marocains : mentions de la facture d'acompte, avoir, TVA à l'encaissement ou au débit, chèques et effets à encaisser : **rien cherché, rien établi**. Les chèques différés sont à traiter comme un sujet à part.
- Contradiction à vérifier : Xero (juin 2026 contre octobre 2026) sur l'acompte depuis le devis.
