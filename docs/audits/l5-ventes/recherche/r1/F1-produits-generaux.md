# F1 — Produits généraux de vente (devis → commande → facture)

Round 1, recherche web seulement. Produits étudiés à fond : Odoo Sales 18, HubSpot (devis), Zoho Books, PandaDoc.
Survolés : Qwilr, Pipedrive (Smart Docs), Proposify.
Les citations ont été relevées dans les pages par l'outil de lecture (WebFetch, qui résume) : à revérifier à l'oeil avant
de les montrer à un tiers. « page lue » = page ouverte ; « extrait » = résultat de recherche seulement.

## 1. Ce qui a été cherché

Requêtes (21 sur 25) : Odoo devis en ligne / signature / modèles ; Odoo révision de devis (x2) ; Odoo devis expiré ;
HubSpot statuts et rappels (x3) ; HubSpot communauté « modifier un devis publié » ; Zoho Books statuts, versions, relances
(x4) ; PandaDoc statuts, rappels, expiration, versions (x4) ; Qwilr (x2) ; Proposify ; Pipedrive ; inconvénients des
relances automatiques.

Pages lues :
- Odoo 18 : create_quotations, deadline, get_signature_to_validate, quote_template, invoicing, invoicing/down_payment,
  accounting/payments/follow_up, essentials/activities, forum 8226.
- HubSpot : knowledge quotes/manage-quotes, quotes/set-up-quotes, quotes/use-quote-data-in-other-tools,
  invoices/create-invoices, communauté (fils 9293 et 167000).
- Zoho Books : help/estimate, ca/help/quote, help/estimate/preferences, help/quote/other-actions, progress-invoice,
  convert-to-inv, settings/reminders, kb track-changes-on-quotes, forum « Versioning of Quotes and Invoices ».
- PandaDoc : auto-reminders, auto-expirations, home, version-history. Qwilr : articles 175 et 578, page analytics.
  Pipedrive : features/smart-docs.

Sources refusées ou inaccessibles : legacy-support.proposify.com (HTTP 403, non contourné : Proposify ne repose donc que
sur des extraits). zoho.com/books/help/estimate/other-actions.html : 404. help.qwilr.com : un échec DNS, puis lu.

## 2. Constats

Format : constat · preuve · problème résolu · verdict pour une petite équipe sur l'outil toute la journée.

### Liste des devis

1. HubSpot met des onglets tout faits en tête de liste : tous, expirent bientôt, en attente d'acceptation, en attente
   d'approbation. · https://knowledge.hubspot.com/quotes/manage-quotes (non datée, page lue) « view all quotes, quotes
   expiring soon, pending acceptance » · savoir quoi traiter sans construire un filtre. · À GARDER.
2. HubSpot donne à chaque statut une couleur fixe et propose des colonnes dernière activité, nombre de vues. Brouillon
   gris, publié jaune, « modifications demandées » rouge, accepté vert. · même page (page lue) « statuses, with a
   corresponding color indicator » · lire l'état d'un coup d'oeil ; « modifications demandées » sépare la balle dans
   notre camp. · À GARDER (couleur + un statut « le client demande un changement »).
3. Odoo offre la même liste en liste, kanban, calendrier, pivot, graphe et vue activités. ·
   https://www.odoo.com/documentation/18.0/applications/sales/sales/sales_quotations/create_quotations.html (non datée,
   page lue) « can also be viewed in a Kanban view, Calendar, Pivot » · plusieurs angles sur les mêmes devis. · À ÉVITER en
   entier (trop de vues pour 2 ou 3 personnes) ; garder liste + « à faire aujourd'hui ».
4. Odoo colore les activités prévues sur chaque fiche : vert futur, orange aujourd'hui, rouge en retard, et enchaîne
   l'activité suivante. · https://www.odoo.com/documentation/18.0/applications/essentials/activities.html (non datée, page
   lue) « activities appearing red are overdue » ; « Suggest Next Activity or Trigger Next Activity » · ne pas oublier de
   rappeler, et ne pas avoir à penser à l'étape d'après. · À GARDER (c'est le meilleur mécanisme de suivi manuel vu ici).

### Écran de création

5. Odoo : modèles de devis (lignes, sections, validité, signature, acompte exigé) et produits optionnels affichés en bas
   du devis, que le client peut ajouter. · .../sales_quotations/quote_template.html (non datée, page lue) « Optional
   products appear as a section on the bottom » · ne pas retaper les offres courantes ; vendre un supplément sans second
   devis. · À GARDER (modèles, options) ; ajout par le client à décider.
6. Pipedrive remplit le tableau de prix du document à partir des produits de l'affaire. ·
   https://www.pipedrive.com/en/features/smart-docs (non datée, page lue) « automatically populate deal-related product
   information » · pas de double saisie entre CRM et devis. · À GARDER.

### Statuts, validité, approbation

7. La validité a un défaut réglable partout, et le comportement à l'échéance diffère. PandaDoc : 60 jours par défaut, le
   destinataire perd l'accès, le compteur repart au renvoi, prolongation en un clic depuis la liste. ·
   https://support.pandadoc.com/en/articles/9714665-auto-expirations (non datée, page lue) « Expiration countdown restarts
   when a document is edited and resent » ; « Extend expiration » · un client en retard ne bloque pas la vente. · À GARDER
   « prolonger » depuis la liste ; À ÉVITER de couper l'accès au client.
8. HubSpot : un devis signé avant l'échéance mais pas contre-signé ni payé n'expire plus ; Odoo : validité 0 = sans
   limite, date calculée depuis le modèle et modifiable avant envoi. · set-up-quotes / manage-quotes (extrait pour
   l'expiration signée) ; .../sales_quotations/deadline.html (non datée, page lue) « this date can be overwritten before
   sending » · éviter qu'un accord tombe pour une date. · À GARDER : date par défaut, modifiable, visible du client.
9. Circuit d'approbation avant envoi : HubSpot (« require quotes to pass through an approval process ») et PandaDoc
   (statut « For approval »). · set-up-quotes (mise à jour 13/10/2026, page lue) ;
   https://support.pandadoc.com/en/articles/9714824-home (non datée, page lue) · empêcher une remise non voulue. · À GARDER
   seulement au-delà d'un seuil ; sinon à éviter (le directeur est souvent celui qui saisit).
10. PandaDoc sépare « envoyé » (pas ouvert) et « vu » (ouvert), et affiche par statut le montant total. · page home (lue)
    « sent to recipients, but hasn't yet been viewed » ; « Each status tile shows a total value » · savoir qui relancer et
    combien d'argent attend. · À GARDER (tuiles statut + montant). Proposify fait pareil (Sent → Viewed, extrait).

### Versions et révisions

11. HubSpot « Recall & edit » : on rappelle un devis publié et on le corrige (impossible s'il est accepté par tous ou
    payé) ; l'historique des versions n'est pas décrit. · manage-quotes (page lue) « edits to a quote that has already been
    published » · corriger sans recréer. · À GARDER, mais avec conservation de l'ancienne version (voir thème A).
12. PandaDoc est le plus complet : version créée à chaque fermeture après modification et à chaque envoi, bouton
    restaurer ; un document envoyé repasse en brouillon et les champs signés sont effacés. ·
    https://support.pandadoc.com/en/articles/9714571-version-history (02/09/2026, page lue) « when a document is sent » ;
    plans « Business and Enterprise » · retrouver exactement ce que le client a reçu. · À GARDER : figer une version à
    chaque envoi. À ÉVITER d'enregistrer une version à chaque fermeture (bruit).
13. Zoho Books : historique des changements et comparaison de versions sur la fiche ; par défaut un devis accepté n'est
    plus modifiable. · https://www.zoho.com/books/kb/quotes/track-changes-on-quotes.html (non datée, page lue) « compare
    different versions of a quote » ; estimate/preferences.html (page lue) « you cannot edit quotes that have been
    accepted » · savoir qui a changé quoi. · À GARDER (comparaison, verrou après accord). Attention : si on active la
    modification d'un accepté, il reste « accepté » (à éviter).
14. Odoo 18 : je n'ai pas trouvé de révision native ; des modules tiers la vendent (un le fait en numéro d'itération et
    annule la version précédente). · recherche apps.odoo.com (extrait) ; forum
    https://www.odoo.com/forum/help-1/how-to-revise-a-quotation-8226 (non daté, page lue), réponse de Fabien Pinckaers :
    « keep one version per document sent to the customer » (conseil : dupliquer). · même problème. · À ÉVITER : la
    duplication manuelle multiplie les devis dans la liste. Absence native NON prouvée (doc non lue en entier).

### Envoi, suivi, relances

15. HubSpot : rappels automatiques au client programmés « N jours après envoi » ou « N jours avant expiration », heure
    d'envoi fixée, aperçu du courriel, interrupteur général. · set-up-quotes (13/10/2026, page lue) « Days before
    expiration date » · relancer sans y penser. Abonnement Revenue Hub Pro/Entreprise. · À GARDER les deux repères ; en
    version « tâche à faire » plutôt qu'envoi muet.
16. PandaDoc : rappels automatiques activés par défaut (tous les 5 jours), 10 au maximum par destinataire et par document,
    rappel manuel limité à un par jour. · https://support.pandadoc.com/en/articles/9714663-auto-reminders (non datée, page
    lue) « maximum of 10 per recipient per document » · borne anti-harcèlement. · À GARDER le plafond ; À ÉVITER « activé
    par défaut, tous les 5 jours » pour un client suivi par une personne.
17. HubSpot propose des relances recommandées (activité + échéance) avec bouton « envoyer une relance », et peut créer une
    tâche pour le vendeur quand un devis expire. · manage-quotes (page lue) « recommended follow-ups » ;
    use-quote-data-in-other-tools (23/09/2026, page lue) « create a task for the quote owner » · la liste dit qui appeler. ·
    À GARDER.
18. Suivi d'ouverture : Qwilr va le plus loin (blocs lus, jeu avec les prix, signature bloquée, alertes immédiates) ;
    Pipedrive prévient à chaque ouverture. · https://qwilr.com/product/analytics (non datée, page lue) « played with
    pricing, skipped important info » · appeler au bon moment avec le bon sujet. · À GARDER « vu le / combien de fois » ;
    l'analyse par bloc est de trop pour cette équipe. (Page commerciale : prudence.)
19. Aucun rappel de DEVIS n'est documenté dans la page des rappels Zoho Books (factures seulement, avec date de paiement
    promise qui prévient l'équipe). · https://www.zoho.com/books/help/settings/reminders.html (non datée, page lue)
    « Reminders based on expected payment dates » · suivre une promesse de paiement. · À GARDER la « date promise ».
20. Odoo relance les factures par niveaux (jours, courriel / lettre / SMS, automatique ou manuel, jours négatifs = avant
    échéance) et filtre les clients à relancer. · .../accounting/payments/follow_up.html (non datée, page lue) « Set a
    negative number of days to send a reminder » · recouvrement régulier. Il prévient de rapprocher la banque avant, pour
    ne pas relancer un client qui a payé. · À GARDER (niveaux + garde-fou « déjà payé ? »). PandaDoc : rappels d'acompte
    à J-3, J, puis J+7/14/21/28 (page auto-reminders, lue).

### Acceptation en ligne

21. Odoo : bouton « Sign & Pay » sur le portail ; signature auto, dessinée ou image ; signature et/ou acompte exigés en
    pourcentage. La page ne décrit pas de refus côté client. · .../get_signature_to_validate.html (non datée, page lue)
    « Auto, Draw, or Load » · accord et acompte en une seule visite. · À GARDER.
22. Qwilr : acceptation en un clic, avec une ou plusieurs signatures, ou avec paiement ; une page acceptée est
    définitivement figée. · https://help.qwilr.com/article/175-getting-documents-accepted (14/12/2026, page lue) « CANNOT be
    reversed, deleted, or edited » · preuve de ce qui a été accepté. · À GARDER le choix « un clic » ; À ÉVITER
    l'irréversibilité totale (il faut une porte de sortie au directeur).
23. Zoho : par défaut le client NE PEUT PAS accepter par le lien partagé (option à cocher) ; le lien expire par défaut
    après 90 jours ; l'accord reçu ailleurs se marque à la main. · estimate/preferences.html et quote/other-actions.html
    (non datées, pages lues) « cannot accept or decline quotes through a shared link » · la prudence juridique. · À GARDER
    « marquer accepté / refusé » à la main : l'accord arrive souvent par téléphone ou WhatsApp.

### Devis → commande → facture → acompte

24. Odoo : « Confirmer » transforme le devis en bon de commande (verrou optionnel), puis « Créer facture » propose acompte
    en % ou montant fixe ; la facture finale déduit les acomptes (« Already invoiced », « Amount to invoice »). ·
    create_quotations.html et invoicing/down_payment.html (non datées, pages lues) « exact amount needed to complete the
    total payment » · ne jamais calculer un solde à la main. · À GARDER, c'est le modèle à suivre.
25. Zoho Books : un devis accepté se convertit en commande ou en facture, automatiquement ou non (brouillon, ou envoyée) ;
    facturation progressive par %, montant ou ligne avec statut « Partially Invoiced ». · estimate/preferences.html,
    quote/progress-invoice.html, quote/convert-to-inv.html (non datées, pages lues) « choose to invoice a custom amount, a
    percentage » · échéancier 30/60/10 visible depuis le devis. · À GARDER le statut « partiellement facturé » et la
    conversion en BROUILLON ; À ÉVITER l'envoi automatique.
26. HubSpot convertit un devis publié en facture en un clic, sans étape commande ni solde décrit. ·
    https://knowledge.hubspot.com/invoices/create-invoices (03/12/2026, page lue) « copy the quote's details to a new
    invoice » · rapidité. · À ÉVITER comme seul chemin pour un chantier à acomptes.

### Ce que chacun fait que les autres (parmi les pages lues) ne montrent pas
- Odoo : chaîne complète devis → commande → acompte → solde → relances, activités enchaînées, produits optionnels.
- HubSpot : onglets « expirent bientôt », statut « modifications demandées », relances recommandées, rappels relatifs à
  l'expiration.
- Zoho Books : facturation progressive depuis le devis, comparaison de versions, réglages de verrou explicites.
- PandaDoc : « envoyé / vu » avec montants, historique restaurable, plafond de rappels, prolongation depuis la liste.
- Qwilr : ce que le client lit et manipule dans la page.

## 3. Voix d'utilisateurs

A. « Je dois corriger un devis déjà envoyé sans tout refaire. »
- HubSpot, fil https://community.hubspot.com/t/edit-quote-after-created/9293 (page lue), anglais, forum éditeur,
  juin 2018 à octobre 2019 : 14 auteurs distincts hors personnel HubSpot. Ex. Brycelbrewer, 20/11/2018 : « The need to
  recreate a quote and change something is really slowing us down. » Le fil est marqué « Delivered » (historique daté du
  12/06/2026) : plusieurs années d'attente.
- Zoho, « Versioning of Quotes and Invoices » (page lue, ni auteur ni date) : 1 demande lisible = anecdote.
- Odoo forum 8226 (page lue, non daté) : 1 demandeur = anecdote.

B. « Il me faut la trace de ce que le client a vu / accepté. »
- HubSpot, https://community.hubspot.com/t/retain-published-quote-version-history/167000 (page lue), anglais, décembre
  2026 : ETDrainage (09/12) « We send customers links to quotes rather than PDF copies » ; TomGilmore (10/12) propose de
  sauver un PDF avant chaque rappel ; un 3e message (SCaracand, 15/12) vend une application. Soit 2 utilisateurs :
  anecdote, mais cohérente avec le thème A.

C. « Un devis expiré doit pouvoir être prolongé. » Fil 9293, S2Phil, 28/10/2019 : « no way to extend or clone the existing
quote. » 1 auteur = anecdote.

Aucun thème chiffré côté français : aucune voix francophone trouvée (aucune recherche dédiée).

## 4. Contre-arguments

- Relances automatiques : des sources (surtout des éditeurs, extraits seulement) signalent qu'elles paraissent robotiques
  et continuent quand la situation a changé ; elles conseillent un mélange : un message automatique, puis l'appel.
  Ex. https://community.getjobber.com/discussions/marketing-forum/is-your-follow-up-helping-you-close-or-annoying-your-leads/14059/replies/14089
  (extrait). Rien de solide ; le plafond de 10 chez PandaDoc va dans le même sens.
- Acceptation en ligne : Zoho la désactive par défaut ; Qwilr la rend irréversible. L'activer n'est pas évident.
- Modifier sur place un devis envoyé (constat 11) contredit le conseil « une version par document envoyé » (constat 14).
  La synthèse proposée : modifier sur place, mais figer une copie à chaque envoi.
- Richesse des vues (constat 3) : aucune source trouvée disant qu'elle gêne une petite équipe ; le verdict « à éviter »
  est mon jugement.

## 5. Zones minces ou contradictoires (round 2)

1. Devis expiré dans Odoo : peut-on encore signer ? La doc ne le dit pas.
2. Refus et « demande de modification » côté client : comment chaque produit le recueille (motif ?). Peu documenté ici.
3. Proposify : pages refusées (403) ; ses rappels et son verrouillage reposent sur des extraits.
4. Écran d'édition (saisie des lignes, clavier, aperçu en direct, mobile) : les pages d'aide ne le montrent presque pas ;
   la facilité et la beauté restent NON évaluées dans cette lane.
5. Voix d'utilisateurs sur la chaîne commande → facture → acompte : non cherchées.
6. Prix et paliers : la plupart des fonctions (rappels, versions, approbation) sont sur des offres payantes supérieures ;
   non chiffrés.
7. Relances par WhatsApp (canal réel au Maroc) : aucun des produits lus n'en parle.
