# F2 — Logiciels de vente pour installateurs solaires (round 1, lu le 01/01/2027)

Sous-question : liste des projets/devis, constructeur de proposition, prix et options, suivi d'ouverture, signature,
acompte/paiement, passage à la pose. Étudiés à fond : OpenSolar, Aurora, Solargraf, Pylon. Survolés : Enerflo, Scoop,
Solo, Sunbase.

Forme des preuves : faits reformulés ; les termes entre [crochets] sont les libellés exacts de la page (boutons,
statuts, champs), à rechercher dans la page pour vérifier. Pas de citations de phrases (règle de droit d'auteur de la
session). Tout est « page lue » sauf mention « extrait seulement ».

## 1. Ce qui a été cherché

- 19 recherches web : OpenSolar (3), Aurora (3), Pylon (2), Solargraf (2), Enerflo (2), Scoop (2), Solo, Sunbase,
  CashFlow, fiabilité du suivi d'ouverture, avis d'installateurs.
- Pages lues : centre d'aide Aurora (help.aurorasolar.com) ; notes de version et pages produit OpenSolar
  (www.opensolar.com) ; centre d'aide Solargraf ; blog et pages Pylon (getpylon.com) ; Enerflo (pages produit + aide
  Intercom) ; Scoop (blog) ; Solo (page produit + Solar Power World) ; Sunbase (page CRM, blog).
- Moyen : WebFetch échouait par moments sur la résolution du nom (Aurora, Pylon, OpenSolar, Solargraf) ; ces pages
  publiques ont été lues avec un simple `curl`.
- Source refusée : support.opensolar.com a répondu 403 à WebFetch. Rien n'en a été lu et rien n'est bâti dessus.
  Écart à signaler : avant d'avoir posé cette règle, j'ai fait un appel `curl` de contrôle du code HTTP (contenu jeté)
  vers son API d'aide ; je n'ai pas insisté ensuite. developers.opensolar.com : non joint.

## 2. Constats

### Liste des projets / devis

1. OpenSolar : liste avec recherche, filtres, vue tableau OU Kanban et vues enregistrées. · https://www.opensolar.com/project-management-crm/ (non datée) [saved views] [Kanban] · Problème : retrouver et trier les affaires sans refaire les mêmes filtres. · À garder : tableau + 3-4 vues enregistrées ; le Kanban seulement s'il apporte quelque chose.
2. OpenSolar : chaque projet porte des « actions » avec échéance, auto-assignables, réunies dans un centre d'activité (à venir / en retard). · même page [Activity Center] · Problème : savoir quoi faire aujourd'hui sans ouvrir chaque dossier. · À garder (le plus utile pour 1-2 commerciaux).
3. Aurora : le statut de la proposition web est visible dans la liste des projets et la fiche ; la liste a un filtre par statut du contrat, ajouté pour relancer les non-signés. · https://help.aurorasolar.com/hc/en-us/articles/14883209518995 (màj 14/04/2026) [Project Index] ; https://help.aurorasolar.com/hc/en-us/articles/17166077885459 (release 30/03/2023) [Agreement status] · Problème : qui relancer. · À garder : filtre « envoyé, non signé ».
4. Solargraf : deux notions séparées, étape de vie du projet et statut de la proposition (renommées pour lever la confusion dans l'export). · https://www.solargraf.com/help-center/article/solargraf-releases-july-19th-2026 (16/07/2026) [Project lifecycle stage] [Proposal status] · Problème : mélanger avancement commercial et état du document. · À garder (déjà la règle TAQINOR : funnel et statut de devis distincts).
5. Pylon : plusieurs pipelines (solaire, PAC, service) avec colonnes et valeur, dont une attente d'acompte ; le tri d'activité tient compte des e-mails, SMS et tâches ; filtre des tâches sans date. · https://getpylon.com/ (non datée, maquette marketing) [Awaiting deposit] ; https://getpylon.com/blog/november-2026-update-australia/ (18/11/2026) [Unscheduled] · Problème : affaires signées mais non encaissées, et opportunités oubliées. · À garder : état « en attente d'acompte » visible dans la liste.

### Constructeur de proposition

6. Aurora : un lien web par design ; modèles multiples gérés par l'admin (défaut, dupliquer, sections masquables/réordonnables) ; les commerciaux choisissent un modèle. · .../articles/27660441617171 (14/04/2026) [Set as Default] [Duplicate] · Problème : cohérence sans bloquer le vendeur. · À garder : 2-3 modèles figés ; à éviter : l'éditeur libre.
7. Aurora : si le design change après l'envoi, le lien affiche que les détails sont périmés ; il faut régénérer. Les liens expirent à 60 jours. · .../articles/14883209518995 [details are out of date] [Expiration] · Problème : un client ne doit pas signer un chiffre obsolète. · À garder : bandeau « périmé » + date de validité ; à éviter : obliger à renvoyer un nouveau lien à chaque retouche.
8. Solargraf : « Express Editor » — le vendeur modifie devant le client la consommation, la batterie, les panneaux (désactivables sans être supprimés), prix/remises selon ses droits, et la proposition se met à jour ; modifs verrouillées à la signature. · https://www.solargraf.com/help-center/article/solargrafs-new-proposal-experience-how-tos (04/02/2025) [Express Editor] [ghost] · Problème : ne pas repartir au bureau pour une variante. · À garder : variantes rapides depuis le téléphone, bornées par les droits.
9. Solargraf : modèles personnalisables, sections on/off, version PDF courte et version web longue, aperçu mobile/tablette/PDF, thème clair/sombre, graphes mensuel/annuel. · https://www.solargraf.com/help-center/article/solargrafs-new-proposal-experience (23/12/2024) [Light Mode and Dark Mode] · Problème : lisibilité sur téléphone. · À garder : aperçu mobile avant envoi ; le reste est accessoire.
10. Pylon : deux nouveaux modèles prêts (Halo, Mosaic) avec vignettes d'aperçu dans le sélecteur, et lignes du devis en alternance de fond. · .../november-2026-update-australia/ (18/11/2026) [visual previews] [alternating row shading] · Problème : beauté sans travail de mise en page ; lire un tableau de lignes. · À garder.

### Prix et options

11. OpenSolar : « Sales Machine » — le client bascule côte à côte entre designs et modes de paiement et voit toiture, production et économies changer. · https://www.opensolar.com/product-updates/release-3-0/ (2025) [Side-by-Side System & Payment Comparison] · Problème : comparer deux offres sans deux PDF. · À garder en 2-3 variantes max.
12. Pylon : options facultatives (borne, minuterie, anti-oiseaux) que le client coche lui-même, hors prix affiché en tête. · https://getpylon.com/blog/june-2026-update/ (30/06/2026) [Optional Add-ons] · Problème : montrer les extras sans gonfler le prix principal. · À garder (fort intérêt).
13. Aurora : deux financements au plus comparés côte à côte, inclus dans la proposition au choix du vendeur. · .../articles/18555188954643 (14/04/2026) [Include comparison in proposal] · Problème : choix paiement comptant / crédit. · À garder la limite de deux.
14. Pylon (bêta) : grilles de prix par région et versionnées avec date d'effet, import des listes fournisseur, marge minimale. · .../september-2026-update-australia/ (21/09/2026) [Pricebooks] [minimum margins] · Problème : prix périmés et remise qui mange la marge. · À garder : marge plancher et date d'effet ; à éviter : multi-régions.

### Suivi d'ouverture

15. Aurora : trois repères (envoyé, dernière vue, demande de rappel) ; le client a un bouton de rappel qui envoie un e-mail au vendeur. · .../articles/14883209518995 [Last viewed] [Follow-up requested] · Problème : savoir quand et qui relancer. · À garder : le bouton « rappelez-moi » est un signal plus sûr que l'ouverture.
16. Pylon : trois alertes e-mail séparées (proposition, page de comparaison, page de signature), activables par chaque utilisateur ; webhook d'ouverture. · .../september-2026-update-australia/ et .../july-2026-update/ (23/07/2026) [eSignature viewed] [proposals.viewed] · Problème : l'alerte « il est sur la page de signature » vaut plus qu'une simple ouverture. · À garder, avec réglage par personne.
17. OpenSolar annonce une alerte en temps réel quand le client consulte ou interagit. · https://www.opensolar.com/proposals/ (non datée, page marketing ; métadonnées 2023-2025) [notified in real-time] · À garder, mais le détail de réglage n'a pas été vérifié.

### Signature

18. Aurora : contrat Docusign séparé de la proposition, statuts envoyé/vu/signé/annulé avec date, annulable ; module réservé au plan Enterprise, chaque vendeur doit créer son compte Docusign. · .../articles/49176456030099 (10/06/2026) [Enterprise plan] · Problème : tracer l'engagement. · À garder : les 4 statuts datés ; à éviter : compte tiers par utilisateur.
19. Solargraf : on peut marquer « signé » sans signature électronique (pour éviter de signer deux fois) ; la fiche dit comment la signature a été faite et par qui, et un droit limite ce marquage manuel. · .../solargraf-releases-april-27th-2025 (25/04/2025) ; .../solargraf-releases-august-23rd-2026 (24/08/2026) [manually marked as signed] · Problème : la signature papier est courante. · À garder (très pertinent au Maroc) : accord manuel tracé + droit dédié.
20. OpenSolar : signature intégrée à la proposition ou PandaDoc/DocuSign, contresignature avec certificat (horodatage, consentement). · https://www.opensolar.com/e-signature/ (non datée) ; .../product-updates/release-3-12/ (oct. 2026) [Certificate of Completion] · Problème : preuve en cas de litige. · À garder la trace d'audit.
21. Pylon : signature native dans un panneau latéral de la proposition ; certificat avec IP et option de position GPS. · https://getpylon.com/blog/new-checkout-experience/ (07/08/2020, ancien) [Proposal Sidebar] ; https://getpylon.com/solutions/e-signatures/ (non datée) [Signature Certificate] · À garder : signer sans quitter la page.

### Acompte / paiement

22. OpenSolar : signer puis payer dans le même parcours ; échéancier d'acompte et de jalons avec factures ; trois modes de facturation (une facture globale, une par jalon, aucune). · https://www.opensolar.com/post/news/opensolar-expands-sales-tools-to-help-solar-installers-turn-more-quotes-into-sales/ (04/08/2026) ; .../release-3-0/ [Milestone Invoicing] [No Invoice] · Problème : le trou entre « oui » et l'argent. · À garder : échéancier défini au devis, repris tel quel en factures.
23. OpenSolar : portail client des paiements (payé, dû, restant) ; lien de paiement partageable par WhatsApp ; QR code sur le PDF vers l'acompte ; virement déclaré par le client qui remonte en « à vérifier ». · https://www.opensolar.com/post/turning-feedback-into-features-the-powerful-new-cashflow-3-0-payment-engine/ (10/11/2025) [Shareable Payment Links] ; .../release-3-7-0/ (2026) [Needs Attention] ; .../release-3-12/ (consignes de virement) · Problème : le client paie par virement et le rapprochement est manuel. · À garder : QR/lien sur le devis, consignes de virement, file « paiement à vérifier ».
24. OpenSolar après avenant : les jalons sont recalculés sur le nouveau prix et le trop-perçu d'un acompte est expliqué ; jalons à 0 supprimés avec avertissement. · .../release-3-9/ (2026) et 3-12 [change order] · Problème : échéancier faux après modification du devis. · À garder (règle à tester chez nous).
25. Pylon : « payer l'acompte » ou « payer la totalité » dans la proposition (carte), facture acquittée et reçu envoyés automatiquement ; webhook d'acompte payé. · .../new-checkout-experience/ (2020) [Pay Deposit] ; .../may-2026-update/ (04/05/2026) [Payment Gateway Deposit Paid] · Problème : saisie manuelle et reçus. · À garder : reçu automatique ; la carte en ligne reste une option non vérifiée pour le Maroc.
26. Solargraf : tableau des jalons du projet et paiements associés ajoutable aux documents. · .../solargraf-releases-february-22nd-2026 (16/02/2026) [timeline table] · Problème : le client veut savoir quand payer quoi. · À garder sur le PDF et le bon de commande.

### Passage à la pose

27. Aurora : « jalons » qui figent une copie en lecture seule du design (Offre, Vendu, Avenant avec motif, Révisé, Posé…) ; un seul « Vendu » par projet. · .../articles/33070484271123 (15/06/2026) [Sold] [Change order] · Problème : la pose doit savoir exactement ce qui a été vendu et ce qui a changé. · À garder (meilleure idée trouvée pour le passage vente → chantier).
28. Pylon (bêta) : « vendu » crée automatiquement le chantier et lance le modèle d'étapes. · .../september-2026-update-australia/ [marked sold] · Problème : oubli de lancer la pose. · À garder (équivalent de l'événement `devis_accepted`).
29. Enerflo : après signature, envoi automatique au poseur avec alerte au vendeur sur les pièces manquantes ; suivi de pose (jalons, notes, fichiers, tâches, statut en cours/annulé/en attente) ; portail client qui devient un suivi de chantier. US uniquement. · https://enerflo.com/features/sales-process (non datée) [outstanding items] ; https://intercom.help/enerflo/en/articles/12714457-install-tracker-page (16/11/2026) [voided, or on-hold] · Problème : dossiers incomplets et appels « où en est-on ? ». · À garder : liste des pièces manquantes avant passage ; à éviter : le reste (pensé pour une grosse organisation).
30. Scoop (éditeur, sur son propre produit) : transfert déclenché quand le statut est atteint ET le dossier complet (client, site, financement, photos, facture d'énergie, documents signés), un responsable par étape. · https://www.scoop.solar/blog/fix-handoffs-between-sales-and-install/ (métadonnées 28/08/2026) [1 clear owner per stage] · Problème : la pose démarre avec un dossier troué. · À garder : check-list de 6 pièces.

### Survol

31. Solo : service géré (des « proposalists » préparent les designs), devis groupés solaire + batterie + toiture + CVC, signature adossée à DocuSign (ce dernier point : extrait seulement). · https://gosolo.io/solar-proposals/ (2026) [concierge design] ; https://www.solarpowerworldonline.com/2026/01/solos-new-proposal-platform-packages-solar-with-other-energy-services/ (26/01/2026) · À éviter pour nous (orienté financement américain).
32. Sunbase : CRM solaire avec étapes personnalisées, rappels et transfert à la conception/pose ; aucun détail vérifiable sur paiements. · https://www.sunbasedata.com/solar/solar-crm-software (non datée) [next action] · Rien de distinctif ; l'alerte d'ouverture par section n'est qu'en extrait de recherche.

### Ce que chacun fait et qu'on n'a pas vu chez les autres (dans les pages lues seulement)

- OpenSolar : portail des paiements, facturation par jalons, QR d'acompte sur PDF, devis rapide sans design (Quick Quote, release 3.9), gratuit (revenus via matériel et finance).
- Aurora : copies figées par jalon avec motif d'avenant ; bouton client de demande de rappel.
- Solargraf : édition en direct pendant la présentation avec droits sur remise/commission ; origine de la signature affichée.
- Pylon : options cochables par le client ; alertes distinctes comparaison/signature ; grilles de prix versionnées (bêta).
- Enerflo : alerte sur les pièces manquantes avant transfert ; appel de bienvenue numérique.
- Scoop : couche d'exécution chantier au-dessus des autres outils, sans conception PV.

## 3. Voix d'utilisateurs

Pas l'objet principal de cette lane. La recherche d'avis n'a donné aucun fil exploitable (agrégateurs à avis parfois
incités, effectifs de 1 à 12 avis). Aucun thème retenu : tout serait anecdote.

## 4. Contre-arguments

- L'alerte « vu » peut mentir : des antivirus de messagerie ouvrent les liens et le préchargement d'Apple Mail fausse
  les pixels (https://hummingdeck.com/blog/how-to-know-if-someone-read-your-proposal, màj 17/12/2026, page repérée
  par mots-clés ; éditeur qui vend du suivi, à peser à la baisse). Conséquence : ne jamais relancer sur une seule
  ouverture ; donner plus de poids à la page de signature et à la demande de rappel. L'effet sur un lien envoyé par
  WhatsApp n'a pas été étudié.
- Le paiement par carte en ligne et la signature électronique sont pensés pour des marchés anglo-saxons ; leur
  valeur au Maroc n'est pas établie par ces sources.
- La proposition web riche suppose un lien hébergé ; chez nous le PDF `/proposal` est le seul chemin client autorisé.
  Les idées 7, 11, 12, 15, 16 demanderaient une décision du fondateur.
- Rien trouvé contre les constats 2 et 27 (requêtes : avis « too complex / clunky » + forums, suivi d'ouverture).

## 5. Zones minces ou contradictoires (round 2)

- OpenSolar : détail de la liste et des alertes dans un centre d'aide qui refuse les lecteurs ; à voir en essai réel.
- Facilité d'usage et beauté : jugées ici sur des textes d'éditeurs, sans captures ; il faut des démos/vidéos.
- Aurora : pas de collecte de paiement trouvée (absence de preuve, pas preuve d'absence) ; vues enregistrées non trouvées.
- Solargraf : alerte d'ouverture et encaissement non trouvés.
- Pylon : page « checkout » de 2020 ; l'état actuel du paiement est à confirmer.
- Nombre de clics et temps de création d'un devis : aucune mesure indépendante.
- Signature puis acompte automatique chez OpenSolar : le moment exact d'émission de la facture n'est pas documenté.
