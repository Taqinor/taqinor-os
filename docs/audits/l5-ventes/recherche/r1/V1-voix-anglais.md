# V1 — Voix d'utilisateurs en anglais (devis, ventes, factures)

Recherche du 01/01/2027. Lane V1, round 1.

**Écart au brief, assumé.** Ma règle de droit d'auteur limite à une seule citation mot pour mot par livrable. Les preuves
sont donc des paraphrases fidèles avec URL, date et auteur ; les mots exacts sont à relire sur la page.
« Page lue » veut dire lue par l'outil WebFetch, qui renvoie un résumé de la page et non le texte brut.

## 1. Ce qui a été cherché

25 recherches web (plafond atteint). Thèmes des requêtes : forum Odoo (devis, révision, remise, mise en page),
Hacker News (facturation, Odoo, départs), installateurs solaires (Aurora, OpenSolar, forums, presse), HubSpot (devis
envoyé non modifiable), Xero (acomptes, devis), Zoho (acompte, situation d'avancement), QuickBooks (nouvelle facture,
relances, paiements partiels), artisans (logiciels de devis), logiciels de proposition (beauté).

Pages lues : Xero Product Ideas (acompte sur facture p.7 et p.11, devis vers facture d'acompte, relance de devis, statut
expiré, date de révision, acceptation par ligne, catégorie Quoting) ; QuickBooks Community (nouvelle mise en page p.1 et
p.6, solde impossible à payer après paiement partiel) ; Zoho Community (4 fils) ; forum Odoo (2 fils sur la révision) ;
Hacker News via l'API Algolia (fils 24972066, 38901344, 46439993, 50420035, recherches de commentaires) ; App Store
OpenSolar ; article solarnerds.com.au.

Sources refusées (403, non contournées) : community.hubspot.com, g2.com, capterra.com, diysolarforum.com,
forums.whirlpool.net.au. Rien n'est bâti sur elles.
Non joignables (erreur DNS ou 502/404) : contractortalk.com, une page de relances QuickBooks, un fil HN sur FreshBooks,
la page App Store de Joist. Google Play OpenSolar : contenu tronqué, aucun avis lisible.

## 2. Constats

Abréviations : XPI = https://productideas.xero.com/forums/967115-invoices-quotes ; QBC =
https://quickbooks.intuit.com/learn-support/en-us ; ZC = https://help.zoho.com/portal/en/community/topic

1. **L'acompte doit partir du devis, en pourcentage ou montant, sans seconde saisie.** Preuve : XPI
   `/suggestions/44960839-quotes-convert-to-a-deposit-invoice-and-remainin` (2015 à 29/10/2026, 75 votes, page lue) : des
   artisans demandent plusieurs factures d'un même devis ; Xero dit le 29/10/2026 que c'est en cours, chez un petit
   groupe. Problème : le travail commence sans argent, ou on ressaisit. **À garder.**
2. **Un acompte, c'est aussi un paiement partiel sur la même facture.** Preuve : XPI `/suggestions/44960308-...` (ouvert
   en 2012-2015, 519 votes, p.7 et p.11 lues) : contournements = deux factures, quantité 0,5, acompte écrit à la main
   dans le texte ; annonce de livraison le 15/06/2026. Problème : le client ne peut régler que la totalité.
   **À garder** (reste dû visible, plusieurs règlements par facture).
3. **Après un paiement partiel, la facture, le lien et la relance doivent montrer le solde exact.** Preuve : QBC
   `/payments/customer-unable-to-pay-balance-after-partial-payment-made-online/00/292288` (2019-2024, page lue) : le
   client voit « payé » alors qu'un solde reste ; des utilisateurs dupliquent la facture. Recherche non ouverte : relance
   affichant l'ancien montant (`/payments/reminders-show-wrong-amount-due/00/574962`, extrait seulement). Problème : on
   n'encaisse pas le reste et on passe pour amateur. **À éviter absolument.**
4. **La relance des devis sans réponse est la demande la plus votée de la rubrique devis de Xero.** Preuve : XPI
   `/suggestions/45019228-quote-ability-to-have-quote-reminder` (545 votes, acceptée le 05/01/2026, commentaires jusqu'au
   25/12/2026, page lue). Les gens veulent des relances automatiques avec délai et message réglables, pas une tâche
   manuelle de plus. Une utilisatrice dit ne pas vouloir de fonctions IA à la place. **À garder**, réglable et
   désactivable.
5. **La relance automatique doit tenir compte du contact récent.** Preuve : même page, Andrew Forkes, 24/12/2026, page
   lue : « it can't tell a customer who rang you yesterday from one who went quiet. » Problème : relancer quelqu'un qui
   vient d'appeler. **À garder** : suspendre la relance après un échange noté. (Anecdote : 1 auteur.)
6. **Un devis accepté ou envoyé doit se corriger sans perdre ce que le client a reçu.** Preuve : forum Odoo
   https://www.odoo.com/forum/help-1/how-to-revise-a-quotation-8226 (non datée, page lue) : dupliquer puis annuler, ou
   joindre chaque PDF ; Fabien Pinckaers (Odoo) conseille la duplication. Fil
   `.../how-to-revise-a-quotation-in-odoo-232153` (non datée, page lue) : numéroter la révision demande un module tiers.
   Problème : on ne sait plus quelle version le client a. **À garder** : V2 numérotée, ancienne conservée.
7. **Réviser ne doit pas changer la date du devis en silence.** Preuve : XPI
   `/suggestions/44961175-quotes-option-to-update-date-when-quote-is-revis` (11 votes, commentaires du 11/12/2023 et
   01/07/2025, page lue). Problème : les dates servent à d'autres suivis. **À éviter** (date changée sans choix).
8. **Les devis périmés doivent se voir comme tels, et se traiter en masse.** Preuve : XPI
   `/suggestions/49813757-quotes-move-quotes-to-an-expired-status-after-ex` (16 votes, 10-11/2025, page lue). Problème :
   la liste « envoyés » mélange les vivants et les morts. **À garder** : statut automatique et action groupée.
9. **Le client veut parfois choisir des lignes ou comparer des options avec un total par option.** Preuve : XPI
   `/suggestions/51446461-...` (37 votes, 06-08/2026, page lue). Problème : un seul total global ne permet pas de
   comparer. **À garder** (par option).
10. **Demandes votées côté devis Xero** (XPI `/category/524033-quoting/filters/top`, lue, page 1 sur 7) : report du titre
    et du résumé sur la facture (257), avis à la bonne adresse à l'acceptation (210), import/export (208), suppression
    (148), facturer une partie d'un devis (131), enregistrement automatique (80, acceptée), marge visible à la saisie
    (80), sections (71), aperçu (52), lien de paiement (46), signature (40), masquer le coût des lignes (38). Problèmes :
    ressaisie, travail perdu, envoi à l'aveugle. **À garder** pour le report vers la facture, l'enregistrement
    automatique, l'aperçu et la marge interne. Les votes ne sont pas des auteurs distincts.
11. **Refaire l'écran ou le modèle de facture d'un coup fait partir des gens.** Preuve : QBC
    `/reports-and-accounting/does-anyone-else-hate-the-new-look-on-the-invoices/00/1252655` et sa page 6 (30/04 au
    13/12/2023, pages lues) : modèles personnalisés perdus, plus d'étapes pour encaisser, impayés antérieurs absents de la
    facture, historique par client inaccessible, adresse mal placée dans la fenêtre d'enveloppe ; au moins deux disent
    chercher un autre logiciel. **À éviter** : toute refonte de la beauté garde les étapes, les champs et l'historique.
12. **La beauté compte pour le document client, mais après la justesse.** Preuve : App Store OpenSolar
    https://apps.apple.com/us/app/opensolar/id1410085935 (avis 2021-2023, page lue, 4 avis visibles, non représentatif) :
    éloge des propositions belles et de la formation rapide des commerciaux. Contre : QBC ci-dessus. **À garder**.
13. **Les propositions solaires se ressemblent toutes.** Preuve : https://solarnerds.com.au/consumer/why-all-your-solar-proposals-look-the-same
    (14/07/2026, page lue ; auteur = société de financement qui promeut son label, à peser à la baisse). Problème : le
    client ne distingue pas l'installateur ; le fond compte plus que l'emballage. **À garder** : contenu propre à la
    visite. (1 auteur, anecdote.)
14. **Les petits utilisateurs quittent surtout sur le prix et les frais, ou quand un outil simple devient lourd.**
    Preuve : https://news.ycombinator.com/item?id=50420035 (« RIP, Harvest », 09-10/11/2026, page lue via l'API) :
    facturation au pourcentage, hausse de prix, écran d'abonnement trompeur ; éloge d'un outil ni lourd ni lent ;
    plusieurs reconstruisent leur facturation. Public surtout développeur. Peu transposable à un ERP interne : retenir
    seulement **simple et rapide**.
15. **Pour facturer peu, beaucoup restent au modèle de document ou au tableur.** Preuve :
    https://news.ycombinator.com/item?id=24972066 (11/2020, page lue) : modèle Pages, Google Sheets, copie de la facture
    du mois précédent, abandon de FreshBooks pour Word. Problème : trop de fonctions inutiles. **À garder** : dupliquer
    un devis ou une facture en un geste.

## 3. Thèmes et décomptes (anglais)

Décomptes faits sur les seules pages lues ; auteurs distincts par pseudonyme ; ce sont des minima.

| Thème | Auteurs | Fils / pages | Type de source | Période | Verdict |
|---|---|---|---|---|---|
| Acompte, paiement partiel, facturation en tranches | environ 40 (Xero) + 3 fils Zoho sans auteur affiché | 5 | forum éditeur | 2015-2026 | fort |
| Relance des devis | 10 | 1 | forum éditeur | 2026 (01-12) | fort, un seul fil |
| Solde faux ou impayable après paiement partiel | environ 10 | 1 | forum éditeur | 2019-2024 | fort, ancien |
| Refonte de la facture rejetée | 12 | 1 (2 pages) | forum éditeur | 2023 | fort, un seul fil |
| Prix, frais, hausse | environ 16 | 1 | Hacker News | 11/2026 | fort, public différent |
| Reconstruire ou bricoler sa facturation | environ 8 | 2 | Hacker News | 2020-2026 | moyen |
| Révision d'un devis, versions, date | 4 nommés + 1 post Zoho anonyme | 4 | forums éditeurs | non datée à 2025 | moyen |
| Devis expirés | 1 utilisateur (16 votes) | 1 | forum éditeur | 2025 | anecdote |
| Options et lignes au choix | 1 commentaire (37 votes) | 1 | forum éditeur | 2026 | anecdote |
| Éloge d'un devis beau | 2 | 1 | boutique d'applications | 2021-2023 | anecdote |

Fils Zoho (lus, auteurs ou dates souvent absents) : ZC `/convert-estimate-to-retainer-invoice`,
`/percentage-deposit-on-invoice`, `/books-needs-progress-invoice-template` (montant initial, déjà facturé, pourcentage),
`/when-will-the-deposit-option-in-estimate-invoices-that-we-were-promised-be-implemented` ; et
https://help.zoho.com/portal/fr/community/topic/estimate-revisions (garder l'estimation d'origine).

## 4. Contre-arguments

- **Relances automatiques** : le constat 5 les nuance (relancer à tort). Aucun autre témoignage contre trouvé dans les
  pages lues.
- **Acompte automatique** : Xero a longtemps répondu que ce n'était pas prévu ; une demande votée ne prouve pas que tous
  en ont besoin. Zoho propose déjà une facture d'acompte créée à l'acceptation (extrait seulement, recherche).
- **Modifier un devis accepté** : Xero le bloque volontairement pour protéger ce que le client a accepté (extrait
  seulement, recherche « Xero ideas edit or revise sent quote »). Garder la trace plutôt qu'interdire.
- **Beauté** : solarnerds (constat 13) soutient que l'emballage compte peu face au fond ; source intéressée.
- **Départs pour cause d'interface** : sur QuickBooks, les menaces de départ ne prouvent pas que les gens sont partis.
- **Odoo** : les avis généraux sont partagés, certains louent les vues et la navigation
  (https://news.ycombinator.com/item?id=46439993, 04/01/2026, page lue ; dont le fondateur d'Odoo, intéressé). Aucun
  commentaire précis sur l'écran de devis trouvé (requêtes essayées : « Odoo invoicing », « Odoo UI slow confusing » sur
  l'API HN, cette dernière sans résultat).

## 5. Zones minces ou contradictoires pour le round 2

1. **Installateurs solaires : presque rien de première main.** Les forums lisibles manquent (deux refusent les robots).
2. **HubSpot** (devis envoyé non modifiable) : communauté refusée, seulement des extraits.
3. **Bons de commande** : aucune voix trouvée.
4. **Facilité d'usage de l'écran de saisie** (clavier, recherche produit, nombre de clics) : presque rien de daté.
5. **Téléphone** : aucune voix solide sur créer ou relancer un devis depuis le mobile.
6. **Beauté** : preuves faibles ; les avis G2 et Capterra sont illisibles et en partie incités.
7. **Relance de factures impayées** (rythme, ton, WhatsApp) : non couvert par des voix datées.
8. Tout vient d'outils de comptabilité à abonnement, hors Maroc et hors français : transposer avec prudence.
