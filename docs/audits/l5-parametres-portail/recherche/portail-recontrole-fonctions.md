# Portail client — recontrôle de la lane C-fonctions (tours 1, 2 et 3), fait le 01/01/2027

Agent neuf : aucune des recherches n'a été faite par lui. Pages rouvertes avec WebFetch, une requête par page, sans relance, sans contournement, sans copie archivée. 3 recherches web (plafond du virement instantané).

## Compte

- Points de donnée dans les trois fichiers : **92** (tour 1 : 31 ; tour 2 : 31 ; tour 3 : 30).
- Points recontrôlés : **92 sur 92** (86 avec une page ouverte, 6 dont le nom de domaine n'a pas été résolu).
- En plus : **10 affirmations hors tableau** (tableaux « à garder / à éviter », « nuancés ») qui toucheraient un écran ou une règle.

## Limites de ce recontrôle (à lire avant de se fier à « CONFIRMÉ »)

- WebFetch fait lire la plupart des pages par un petit modèle, comme pour les chercheurs. « CONFIRMÉ » veut alors dire : une seconde extraction, demandée au mot près, retrouve le fait.
- Lues en texte brut, sans ce filtre : les deux pages Stripe, la page Dynamics 365, les deux PDF de Bank Al-Maghrib (texte extrait par `pdftotext`).
- La colonne « Passage retrouvé » **reformule en français** le passage au lieu de le recopier : la limite de citation des pages rouvertes permet une seule citation exacte. Elle est utilisée pour le plafond du virement (tour 3, point 17). Rouvrir l'URL pour le mot à mot.

## Tour 1 — `portail-T1-C-fonctions.md`

| n° | Affirmation (une ligne) | Source | Verdict | Passage retrouvé (reformulé) ou raison |
|---|---|---|---|---|
|1|Jobber montre devis, factures, rendez-vous ; brouillons et archivés cachés|help.getjobber.com, what-do-your-clients-see|CONFIRMÉ|Les devis brouillons et archivés ne sont pas visibles ; un devis n'expire pas dans l'espace.|
|2|Lien e-mail ou SMS sans mot de passe ; revérification possible après 14 jours|même page|CONFIRMÉ|Après 14 jours sans envoi, l'e-mail ou les 4 derniers chiffres du téléphone peuvent être demandés.|
|3|Qui détient le lien voit tout|même page|CONFIRMÉ|Toute personne qui a le lien voit la même chose que le client, y compris un destinataire en copie.|
|4|Lien impossible à désactiver ou réinitialiser|help.getjobber.com/…/115009571307|CONFIRMÉ|Ni désactivation ni réinitialisation, même par le support.|
|5|Tous les documents ou seulement celui du lien ; signature exigible ; parrainage activé|même page + client-hub-settings|CONFIRMÉ|Les trois réglages sont décrits ; le parrainage est activé par défaut.|
|6|Approuver ou demander des changements, acompte si requis|help.getjobber.com/…/360046586294|CONFIRMÉ|Deux boutons ; zone de texte pour la demande ; paiement de l'acompte à l'approbation.|
|7|ServiceTitan : lien d'e-mail, vue limitée, payer ou accepter sans connexion|help.servicetitan.com, new-customer-portal|NUANCÉ|Le lien d'un devis ne montre que ce devis. Le passage rendu ne dit rien du paiement par lien ni de l'absence de connexion.|
|8|Accueil « My Tasks » : solde, rendez-vous, propositions à signer|même page|CONFIRMÉ|Payer le solde, voir les rendez-vous, voir et signer les propositions.|
|9|Travaux, fichiers marqués visibles, équipements ; onglets masquables|même page (23/10/2026, marquée périmée par le site)|CONFIRMÉ|Fichiers visibles seulement si le réglage portail est actif ; un onglet coupé disparaît.|
|10|Freedom Forever : suivi, jalons, documents ; 2,5/5 sur 1,7 k|apps.apple.com/…/id1500504367|CONFIRMÉ|Note et fonctions retrouvées.|
|11|Avis : l'application retarde sur le réel ; documents non chargés|même page|CONFIRMÉ|Avis du 17/04/2023.|
|12|Avis : toutes les étapes « pending »|même page|CONFIRMÉ|Avis du 18/04/2023, avec chat lent.|
|13|Avis : pas de production deux semaines après la pose ; chat sans réponse|même page|CONFIRMÉ|Avis du 03/04/2026.|
|14|Sunrun : suivi d'installation, dossiers, second utilisateur, anglais ou espagnol ; 4,5/5|apps.apple.com/…/id6443806453|CONFIRMÉ|Retrouvé dans les notes de version ; 4,5 sur 3,6 k ; mise à jour du 12/12/2026.|
|15|Avis : mécontentement après remplacement de l'application|même page|CONFIRMÉ|Un avis du 29/04/2024 demande pourquoi une nouvelle application au lieu d'une mise à jour.|
|16|Everlight : suivi, push, liens de connexion automatique (mars 2026)|apps.apple.com/…/id1626871423|NUANCÉ|Les liens automatiques (03/03/2026) sont annoncés pour la **première connexion des nouveaux clients** ; un compte reste exigé.|
|17|Bodhi : SMS et e-mails à chaque étape, documents, photos, production|electrek.co, 31/01/2022|CONFIRMÉ|Mises à jour par texto, e-mail et application ; documents, photos, alertes.|
|18|Enerflo : infos système, proposition, bouton « Send Portal »|intercom.help/enerflo|INVÉRIFIABLE|Nom de domaine non résolu.|
|19|Zoho Books : accueil, accepter/refuser/commenter, paiement partiel, relevé PDF|zoho.com/books/help/client-portal|CONFIRMÉ|Retrouvé ; le paiement partiel seulement s'il est activé sur la facture.|
|20|Zoho Books : invitation par e-mail puis mot de passe|même page|CONFIRMÉ|E-mail d'invitation, acceptation, choix du mot de passe.|
|21|Odoo : portail en lecture seule, mot de passe|www.odoo.com/documentation/18.0|INVÉRIFIABLE|Nom de domaine non résolu.|
|22|QuoteIQ : ni application ni compte ; SMS si pas d'e-mail ; déconnexion partout|intercom.help/quoteiq|NUANCÉ|Retrouvé, mais le SMS porte un **code de déverrouillage** : c'est lien + code, pas un lien seul. Un lien expiré l'annonce ; durée non dite.|
|23|ServiceTitan : lien « Track Now », trajet du technicien|help.servicetitan.com, tech-tracking (16/10/2026)|CONFIRMÉ|Lien dans le texto ou l'e-mail ; trajet en temps réel.|
|24|Shopify : code à 6 chiffres ; session jusqu'à 365 jours|help.shopify.com|CONFIRMÉ|Les deux chiffres retrouvés ; durée de vie du code non dite.|
|25|ServiceM8 : approbation de devis par lien|support.servicem8.com|INVÉRIFIABLE|Nom de domaine non résolu.|
|26|Dynamics 365 : notification avec lien ; position pendant le trajet seulement|learn.microsoft.com (05/11/2026), brut|CONFIRMÉ|Plus de suivi quand l'intervention est « en cours ».|
|27|Stripe : e-mail saisi, lien de session envoyé|docs.stripe.com/no-code/customer-portal.md, brut|CONFIRMÉ|Portail de facturation : le client saisit son e-mail et reçoit un lien.|
|28|SRM Casablanca : factures, paiement, consommation, réclamations suivies|ecoactu.ma, 01/10/2026|CONFIRMÉ|Les quatre fonctions retrouvées.|
|29|Avis Lydec : connexion impossible ; 2,0/5 sur 70|apps.apple.com/…/id1436634526|CONFIRMÉ|Avis des 11 et 14/05/2026 (application renommée SRM-CS 7/24).|
|30|Code SMS à l'inscription ; fiche en français avec un choix de langue|même page|NUANCÉ|Code SMS confirmé. Le « choix de langue » est le sélecteur de l'App Store ; l'application n'annonce que le **français**.|
|31|Maroc, marchés publics : notification par WhatsApp admise si réception reconnue|hespress.com, 17/07/2025|CONFIRMÉ|Admise dans ce cas (ordre reçu, signé, renvoyé), tout en n'étant pas un canal officiel. Avis primaire de la commission non lu.|

## Tour 2 — `portail-T2-C-fonctions.md`

| n° | Affirmation (une ligne) | Source | Verdict | Passage retrouvé (reformulé) ou raison |
|---|---|---|---|---|
|1|Otovo : production, intervention, devis signé et acompte, carte, photos ; 3,7/5 sur 3|apps.apple.com/app/id1277050335|CONFIRMÉ|Toutes les fonctions et la note retrouvées.|
|2|Avis : réparation sous garantie bloquée|trustpilot.com/review/otovo.fr|CONFIRMÉ|Avis non vérifié du 03/06/2025, sans réponse.|
|3|Application sur mobile seulement|même page|NUANCÉ|Réponse de l'entreprise de **2022**. La fiche App Store d'aujourd'hui annonce aussi les Mac à puce M1 ou plus.|
|4|Ressio : demande de garantie, brouillon, statuts, « Not Covered »|help.ressiosoftware.com|INVÉRIFIABLE|Nom de domaine non résolu.|
|5|Ressio : rubrique visible seulement au stade garantie|même page|INVÉRIFIABLE|Même raison.|
|6|ConstructionOnline : description obligatoire, fichiers ; non modifiable ; constructeur prévenu|help.constructiononline.com|CONFIRMÉ|Les trois éléments retrouvés.|
|7|Baker : suivi en 8 étapes, actions du client, chef de projet|bakerhomeenergy.com/portal-training|CONFIRMÉ|Étapes, actions requises, suite, interlocuteur principal.|
|8|Baker : mot de passe créé par un lien e-mail|même page|CONFIRMÉ|Lien de création de compte ; « mot de passe oublié » proposé ensuite.|
|9|Enpal : état du raccordement dans le portail|enpal.de/faq, Netzanmeldung|CONFIRMÉ|Le statut se consulte dans le portail client.|
|10|Enpal : code par e-mail puis mot de passe ; portail distinct de l'application|enpal.de/info/enpal-login et faq|CONFIRMÉ|Les deux retrouvés.|
|11|Enpal : un interlocuteur jusqu'à la pose, un autre ensuite|pv-magazine.de, 24/03/2026|CONFIRMÉ|Présenté comme un changement annoncé, non mesuré sur le terrain.|
|12|Assembly : lien valable 3 jours ou un usage ; page pour en redemander un|assembly.com/docs/…/magic-links|CONFIRMÉ|Exactement ; un lien valide ouvre la page demandée sans connexion.|
|13|Upflow : 25 jours par défaut (1 à 1000) ; un nouveau lien n'annule pas les anciens|docs.upflow.io (2 pages)|CONFIRMÉ|Exactement. L'accès d'un client peut être désactivé en entier ; aucune révocation d'un lien seul n'est décrite.|
|14|Stripe : 30 jours après l'échéance, 120 au plus ; page expirée ; PDF, reçu, partiel|docs.stripe.com/invoicing/hosted-invoice-page, brut|CONFIRMÉ|Deux sorties : page avec le contact de l'entreprise, ou, pour un destinataire par e-mail, page qui renvoie un lien neuf.|
|15|HoneyBook : entrée en un clic ; accès coupable projet par projet|honeybook.com, mai 2025|NUANCÉ|Entrée en un clic confirmée. Le contrôle « par projet » porte sur **l'endroit où le lien apparaît** (fichiers, messages), pas sur une coupure d'accès.|
|16|OWASP : jeton à usage unique ; consommé seulement sur action de l'utilisateur|OWASP Forgot Password|CONFIRMÉ|Page lue : les analyseurs d'e-mail peuvent suivre le lien. **Portée : réinitialisation de mot de passe**, pas lien de devis.|
|17|OWASP : re-preuve avant changement sensible ; sessions liées révoquées ensemble|OWASP Authentication et Session Management|NUANCÉ|Re-preuve confirmée. La révocation commune vise les identifiants d'**une même session**, pas toutes les sessions d'une personne.|
|18|NIST 800-63B-4 : l'e-mail interdit comme canal hors bande|pages.nist.gov/800-63-4 (**source primaire lue**)|CONFIRMÉ|Section 3.1.3. Les codes de vérification d'adresse et de récupération sont hors de cette interdiction ; le SMS est « restreint ». Date non vue.|
|19|Meta : modèle de code, expiration 1 à 90 min, pas d'URL|developers.facebook.com, authentication templates|CONFIRMÉ|Exactement.|
|20|WorkOS : liens e-mail jugés peut-être insuffisants en finance ; 15 min|workos.com, 21/12/2020|CONFIRMÉ|Finance, santé, administration ; usage unique conseillé.|
|21|EDF : suivi, documents, production ; parrainage par numéro de dossier, 200 €|edf-solutions-solaires.com|NUANCÉ|Tout retrouvé, mais le code parrain est le **numéro PV**, pas un « numéro de dossier ».|
|22|Palmetto : parrainage intégré ; 4,3/5 sur 1,5 k|apps.apple.com/…/id1198633065|CONFIRMÉ|Exactement.|
|23|Avis Palmetto : application qui ne s'ouvre pas, support lent|même page|CONFIRMÉ|Avis du 16/10/2026, avec réponse de l'éditeur.|
|24|GoodLeap : documents, suivi, paiements, relevés ; 4,8/5 sur 4,3 k|apps.apple.com/app/id6502463292|CONFIRMÉ|Exactement (la fiche dit « accords » plutôt que contrats).|
|25|SurgePV : dix fonctions attendues d'un portail solaire|surgepv.com|INVÉRIFIABLE|Nom de domaine non résolu.|
|26|Bodhi : +30 % de parrainages, 84 % d'avis lus, moins d'appels|casestudies.com|NUANCÉ|+30 % confirmé. Les 84 % sont des **notifications** lues, pas des avis. « Moins d'appels » = temps des chefs de projet au téléphone. Aucune méthode.|
|27|Avis Freedom : des mois à courir après les nouvelles|ch.trustpilot.com/review/freedomforever.com|CONFIRMÉ|Porte sur une revue de performance ; aucun avis visible ne cite le portail.|
|28|My inwi : code SMS puis identifiant et mot de passe ; paiement|inwi.ma/cgu-myinwi|CONFIRMÉ|Articles 2, 4.1 et 4.2.|
|29|Fatourati Collect : e-mail, SMS ou QR ; bancarisés ou non|industries.ma, 12/09/2025|CONFIRMÉ|Opéré par le CMI ; aucun prix dans l'article.|
|30|Conseil d'agence : carte à la commande, virement à 30 jours pour les habitués|kolonell.com, 17/10/2026|CONFIRMÉ|Retrouvé ; conseil non mesuré.|
|31|Particulière sans attestation après disparition de l'installateur|forumconstruire.com, 12/12/2023|CONFIRMÉ|Anecdote unique, retrouvée.|

## Tour 3 — `portail-T3-C-fonctions.md`

| n° | Affirmation (une ligne) | Source | Verdict | Passage retrouvé (reformulé) ou raison |
|---|---|---|---|---|
|1|PandaDoc : e-mail de fin avec lien, activé par défaut ; sinon téléchargement sur la page|support.pandadoc.com/…/10205305|CONFIRMÉ|Exactement.|
|2|Certificat : noms, signatures, e-mails, IP, dates|support.pandadoc.com/…/9714673|CONFIRMÉ|En dernière page ; IP **et lieu**.|
|3|Zoho Sign : code avant ouverture si exigé, puis accepter, terminer, télécharger|help.zoho.com, zoho-sign|CONFIRMÉ|Exactement.|
|4|Zoho Sign : confier à un autre avec motif ; tracé au certificat|même page|NUANCÉ|Transfert et lecture seule confirmés ; la page parle d'une trace d'audit dans le compte, **pas du certificat**.|
|5|Zoho Sign : refus, motif, puis confirmation|même page|NUANCÉ|Refus avec motif confirmé ; **aucune étape de confirmation** sur la page.|
|6|DocuSeal : copie au signataire selon réglage ; pièces et journal en option|docuseal.com|CONFIRMÉ|Réglage de compte ou de modèle.|
|7|Module Odoo tiers : lien sans compte, certificat, anglais et arabe, rappels|apps.odoo.com/…/sign_sale_heapdev|CONFIRMÉ|Exactement ; rappel tous les N jours.|
|8|Xero : demande de confirmation et de copie ; 1 vote|productideas.xero.com|CONFIRMÉ|18/09/2026, 1 vote.|
|9|Jobber : notification à la première ouverture et à l'approbation, admins seuls|help.getjobber.com, push-notifications|CONFIRMÉ|09/12/2026. La « première ouverture » est celle **dans l'espace client**.|
|10|Jobber : statut « Changes Requested » ; date de dernière ouverture|help.getjobber.com, quote-basics|CONFIRMÉ|08/12/2026.|
|11|Better Proposals : alerte à chaque ouverture, transfert, signature, paiement|help.betterproposals.io|CONFIRMÉ|Retrouvé. **Chaque alerte se coupe, sauf la signature.**|
|12|Zoho Books : filtre « vu » ; icône selon portail ou e-mail ; date au survol|zoho.com/en-ng/books/kb|CONFIRMÉ|Exactement.|
|13|PandaDoc : « vu » seulement si un autre que le propriétaire ouvre|support.pandadoc.com/…/9714673|CONFIRMÉ|Exactement ; e-mails à la lecture et à la fin.|
|14|QNE : dépôt du bordereau, statut en attente d'approbation|qnesupportph.freshdesk.com|CONFIRMÉ|Date, moyen, référence, montant, fichier ; 12/01/2026.|
|15|Exabytes : facture choisie, montant, fichier de 2 Mo, PDF/JPG/PNG|support.exabytes.sg|CONFIRMÉ|Exactement (2021).|
|16|Royal Air Maroc : référence Fatourati, aucun justificatif demandé|royalairmaroc.com|CONFIRMÉ|La page ne mentionne aucun justificatif. Contexte : réservation de vol tenue 2 heures.|
|17|Virement instantané : plafond unitaire 20 000 DH ; +78 % en 2025|**source primaire lue** : rapport DSSMP 2025 de Bank Al-Maghrib|CONFIRMÉ|Citation : « plafonnement des montants unitaires de ces virements à 20 000 dirhams » (Bank Al-Maghrib). Voir la note sous le tableau.|
|18|Espèces encore par défaut ; code SMS répété pesant sur petits montants|lematin.ma, 27/09/2026|NUANCÉ|L'article critique le code SMS sur un petit montant et veut détourner du liquide ; « répété » et « par défaut » non retrouvés.|
|19|Zoho Billing : commentaire par lien public ; expiration à 90 jours ; vérification d'e-mail|zoho.com/billing/help|CONFIRMÉ|90 jours après l'expiration du devis ; option de lien sécurisé.|
|20|PandaDoc : le destinataire propose des modifications, puis renvoi à signer|support.pandadoc.com/…/9714812|CONFIRMÉ|Limité aux blocs de texte et aux tableaux.|
|21|Quotient : refus avec commentaire ; masqué pendant correction ; expiré lisible|quotientapp.com/help|CONFIRMÉ|Les quatre points retrouvés.|
|22|Fergus : approbation depuis l'e-mail sans compte ; devis vus|fergus.com/au/features/quoting|CONFIRMÉ|Exactement.|
|23|Zoho Books : accepter ou refuser par portail ou lien public à activer|zoho.com/en-de/books/kb|CONFIRMÉ|Les boutons du lien public sont coupés par défaut.|
|24|WhatsApp Flows : images et documents ; pas sur appareils liés|developers.facebook.com, flows/guides|CONFIRMÉ|WhatsApp Web exclu.|
|25|Flows : rendez-vous sans site externe ; vérification du compte|blog Meta, 27/02/2024|CONFIRMÉ|Les trois points retrouvés.|
|26|Modèles utilitaires : après une action ; en-tête document ; bouton URL vers le navigateur|developers.facebook.com, utility-templates|NUANCÉ|« Le plus souvent » après une action ; tous les types d'en-tête ; conditions de consentement non lues.|
|27|DEWA : facture, solde, paiement, suivi de demandes sur WhatsApp|gulfnews.com, 02/11/2022|CONFIRMÉ|Identification par numéro de compte.|
|28|Justlife : anglais et arabe ; carte ou espèces ; 4,6/5 sur 7,1 k|apps.apple.com/…/id1107705982|CONFIRMÉ|Exactement.|
|29|Avis Urban Company : pas de numéro, messagerie lente|apps.apple.com/eg|CONFIRMÉ|21/01/2024.|
|30|STEG : après changement de portail, comptes inaccessibles, réinscription|lapresse.tn, 11/12/2025|CONFIRMÉ|Factures ni consultables ni payables pour beaucoup.|

Note sur le point 17 : le communiqué de Bank Al-Maghrib et du GSIMT du 31/05/2023 (lu) dit ce plafond **transitoire**. Le rapport de l'exercice 2025 le donne toujours en vigueur ; rien de lu n'annonce sa levée depuis. La page `industries.ma`, citée avec ce point, **ne parle d'aucun plafond**.

## Affirmations hors tableau

| Réf. | Affirmation | Source | Verdict | Raison |
|---|---|---|---|---|
|T1|Aperçu « se connecter comme le client », sans pouvoir payer|Jobber, deux pages|CONFIRMÉ|Ni paiement ni demande de travail dans ce mode.|
|T1|Un devis disparaît après une demande de changement (« à éviter »)|4 pages Jobber rouvertes|NON RETROUVÉ|Aucune ne dit que le devis disparaît.|
|T1|Housecall Pro : lien magique de 7 jours (résumé)|housecallpro.com|NON RETROUVÉ|Page ouverte : aucune durée.|
|T1|Housecall Pro : réserver, déplacer, approuver, demander des retouches, payer, parrainer|même page|CONFIRMÉ|La demande de retouches est une **seconde source** pour « demander une modification ».|
|T1|Sunrun : remplacer l'application « sans prévenir » vaut des avis négatifs|fiche Sunrun|NUANCÉ|Un seul avis ; il ne dit pas qu'il n'a pas été prévenu.|
|T2|Assembly : le lien connecte le contact, donc n'est pas borné à l'acte|magic-links|NON RETROUVÉ|La page dit seulement que le lien mène à la page demandée sans connexion.|
|T2|Demande non modifiable « sans moyen de compléter »|ConstructionOnline|NUANCÉ|Non modifiable : oui. L'absence de tout complément n'est pas dite.|
|T3|Aucun compte exigé du signataire (PandaDoc, Zoho Sign, DocuSeal, Odoo)|pages de signature|NUANCÉ|Dit par le module Odoo (et Fergus pour l'approbation) ; la page Zoho Sign ne le dit pas.|
|T3|PandaDoc propose un compte après signature (résumé)|…/10205305|CONFIRMÉ|Retrouvé sur la page : peut désormais compter.|
|T3|Aucune confirmation ni délai après l'envoi du justificatif (Exabytes)|support.exabytes.sg|NUANCÉ|C'est **l'article d'aide** qui n'en dit rien ; il signale un reçu consultable. L'écran n'a pas été vu.|

## Bilan par verdict

| | CONFIRMÉ | NUANCÉ | NON RETROUVÉ | INVÉRIFIABLE | Total |
|---|---|---|---|---|---|
|Tour 1|24|4|0|3|31|
|Tour 2|23|5|0|3|31|
|Tour 3|26|4|0|0|30|
|**Points numérotés**|**73**|**13**|**0**|**6**|**92**|
|Hors tableau|3|4|3|0|10|

Noms non résolus (non relancés) : intercom.help/enerflo, www.odoo.com, support.servicem8.com, help.ressiosoftware.com, www.surgepv.com. Aucun refus de site. `intercom.help/quoteiq` a répondu le même jour : une autre session peut relire ces pages.

## À retirer ou à reformuler

**À retirer**
1. « Devis qui disparaît après une demande de changement » (T1, tableau Jobber).
2. « Chez Assembly le lien n'est pas borné à l'acte » (T2, « Nuancés »).
3. La durée de 7 jours de Housecall Pro.
4. La référence à `industries.ma` pour le plafond de 20 000 DH.

**À reformuler avant d'en tirer une exigence**
5. **Ne pas consommer le lien à la simple ouverture** : la règle OWASP lue vise la réinitialisation de mot de passe. L'appliquer au lien de devis est un choix de notre part, raisonnable mais à présenter comme tel.
6. **Code par un canal autre que l'e-mail avant paiement ou signature** (piste du tour 2) : aucune source lue ne l'exige pour un devis privé. NIST parle d'authentification, et classe aussi le SMS « restreint ». Question de produit et de droit marocain, non tranchée ici.
7. **Révocation** : OWASP ne dit pas « toutes les sessions de la personne ». Les seules coupures décrites et retrouvées : Upflow (accès d'un client entier) et QuoteIQ (déconnexion partout). Aucune page ne décrit la révocation d'un lien seul.
8. **Entrée par lien** : « 6 produits sans mot de passe » devient Jobber, Stripe, Assembly, HoneyBook ; ServiceTitan en partie ; QuoteIQ demande un code en plus ; Shopify est un code ; ServiceM8 non vérifiable. Everlight ne l'annonce que pour la première connexion.
9. **« Vu le » sur le devis** : chez Jobber, seule l'ouverture dans l'espace client compte. Dire quel canal on mesure.
10. **Notifier chaque ouverture** : chez Better Proposals c'est désactivable.
11. **Refus en deux temps** et **transfert tracé au certificat** : non retrouvés chez Zoho Sign ; ce seraient nos propres choix.
12. **Bodhi 84 %** : notifications lues, pas avis lus.
13. **Demande après pose** (« 4 éditeurs ») : deux seulement retrouvés aujourd'hui (Otovo, ConstructionOnline). **Parrainage** : trois (EDF, Palmetto, Bodhi), pas quatre.
14. **Lydec en plusieurs langues** : l'application n'annonce que le français.
15. **Plafond de 20 000 DH** : confirmé par la source primaire. Formuler « au-dessus, proposer le virement ordinaire » ; le plafond est dit transitoire depuis 2023, donc à garder réglable.
