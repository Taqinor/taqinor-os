# R28 — Réponses aux 8 questions d'Achats / Réception (tour 4, 26/12/2026)

**Limite à lire avant.** Outil `WebSearch` seul, aucune page ouverte : **tous les points sont des (résumé)** rédigés par le moteur, jamais des citations. Le rattachement d'une phrase à une URL peut être faux. Qui : **U** = utilisateur ; **E** = éditeur, vendeur, fabricant ; **A** = article, guide ou tiers ; **T** = texte officiel ou commentaire juridique. « Avis » = le mien, sans point à l'appui.

Questions : section 5 de `../amelioration/A1-achats.md`.

## Recherches faites (24 sur 24, requêtes exactes)

1. `blind receiving versus prefilled expected quantity receiving errors warehouse staff experience`
2. `warehouse receivers just hit "receive all" without counting prefilled quantities reddit inventory discrepancies receiving`
3. `réception à l'aveugle ou avec quantités préremplies magasinier erreurs de comptage avis forum logistique`
4. `fournisseur matériel solaire Maroc commande par WhatsApp bon de commande confirmation`
5. `distributeur panneaux photovoltaïques Casablanca grossiste installateurs passer commande devis WhatsApp`
6. `Morocco suppliers purchase orders via WhatsApp vs email B2B business communication survey`
7. `réserves bon de livraison transporteur Maroc délai avarie code de commerce marchandise endommagée loi 15-95`
8. `Maroc transport routier de marchandises avarie réserves réception protestation délai forclusion article Dahir obligations et contrats voiturier`
9. `Maroc vente défauts de la chose vendue délai notifier vendeur article 553 DOC entre commerçants sept jours réception marchandise`
10. `"article 553" Dahir des obligations et contrats "choses mobilières" "examiner l'état de la chose vendue" "sept jours" acheteur notifier`
11. `solar panels arrived broken from supplier replacement or credit installer forum what did distributor do`
12. `panneaux solaires cassés à la livraison remplacement ou avoir installateur forum photovoltaïque`
13. `solar distributor damaged module claim policy replacement or credit note within hours of delivery`
14. `do installers need to scan every solar panel serial number on the pallet manufacturer flash list sticker warranty claim requirement`
15. `Jinko OR LONGi OR Trina warranty claim requires module serial number photo of label packing list installer`
16. `solar warehouse software pallet barcode scan imports all module serial numbers at once flash report upload installer review`
17. `purchase order screen redesign buyer user feedback suggested order quantity explanation "why" trust review UX case study`
18. `inventory app reviews "love the interface" purchase orders dashboard clean easy to read reorder screen Capterra cluttered ugly purchasing`
19. `Stocky OR Cogsy OR "Inventory Planner" suggested purchase order screen users complain can't see how quantity calculated`
20. `application magasinier entrepôt Maroc arabe darija français employés lecture difficulté interface icônes`
21. `mobile interface low-literate users Morocco darija icons Arabic versus French workers usability study`
22. `warehouse app multilingual workers pictures of products instead of text receiving reviews language barrier icons`
23. `proof of delivery photo mandatory or optional receiving app users complain required photo slows down`
24. `photograph packing slip at receiving lost delivery note invoice dispute contractor photo habit forum app`

---

## Q1. Réception préremplie ou saisie à l'aveugle ?

Requêtes : 1, 2, 3.

| Id | Axe | Qui | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|
| R28-01 | Fonction | A | Quand le réceptionnaire voit la quantité attendue, il peut accepter un envoi incomplet ou « réconcilier de tête » au lieu de compter, surtout aux heures chargées. | racklify.com/encyclopedia/blind-receiving-versus-standard-receiving-pros-cons-and-when-to-use-each/ |
| R28-02 | Facilité | A | La réception avec quantités connues est plus rapide ; l'aveugle coûte du temps. | même page |
| R28-03 | Fonction | A | L'aveugle sert surtout pour les arrivages très variables, les fournisseurs nouveaux ou quand on soupçonne des erreurs de colisage. | même page |
| R28-04 | Fonction | E | Finale recommande de compter sans voir la quantité attendue, contre le biais de confirmation. | finaleinventory.com/?p=13266 |
| R28-05 | Fonction | E | Voie moyenne : quantités cachées, montrées seulement si l'écart dépasse une tolérance. | résultats de la requête 1 (source exacte non identifiée) |
| R28-06 | Fonction | E | Oracle : l'aveugle est un réglage ; la personne compte puis saisit. | docs.oracle.com (« why can't I populate the receipt quantity ») |
| R28-07 | Fonction | A | Une réception validée avant contrôle fait apparaître un stock qui n'existe pas. | référentiel magasinier, requête 3 (URL non identifiée) |

**Verdict : réponse partielle** (7 points d'éditeurs et de tiers, 0 utilisateur ; aucune étude comparant les taux d'erreur). Le risque de « valider sans compter » est appuyé, sa taille n'est pas mesurée.
**Pour l'écran** : garder « Tout est arrivé » comme geste explicite et afficher l'attendu en gris à côté d'un champ « reçu » vide plutôt que prérempli (avis ; le changement 1 d'A1 préremplit, à trancher par Reda ou par un essai au dépôt).

## Q2. Fournisseur solaire au Maroc : WhatsApp ou courriel ?

Requêtes : 4, 5, 6.

| Id | Axe | Qui | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|
| R28-08 | Fonction | A | Une équipe dont les fournisseurs passaient par WhatsApp avait des commandes incomplètes et fautives ; elle est passée à une commande en fichier avec accord par courriel (un seul organisme, pas le Maroc établi). | ictworks.org/whatsapp-is-not-email |
| R28-09 | Fonction | A | Kenya : un même bon arrive en photo WhatsApp le matin, en PDF par courriel à midi, en papier l'après-midi. | standardmedia.co.ke (« Why Kenyan procurement teams spend hours retyping orders ») |
| R28-10 | Fonction | E | Des distributeurs solaires au Maroc affichent catalogue et contact ; Huawei FusionSolar Maroc renvoie vers un distributeur, sans mention de WhatsApp. | solar.huawei.com/ma/order-now ; telecontact.ma |
| R28-11 | Fonction | E | Des vendeurs en petites annonces marocaines affichent WhatsApp, sans dire comment se passe une commande. | avito.ma |
| R28-12 | Fonction | A | 84 % des consommateurs de la zone MENA jugent WhatsApp plus utile que le courriel (consommateurs, pas achats entre entreprises). | mena.entrepreneur.com (rapport Zbooni 2024) |

**Verdict : rien trouvé** sur les fournisseurs solaires marocains (0 utilisateur, 0 enquête ; des points généraux seulement).
**Pour l'écran** : la recherche ne désigne aucun canal par défaut ; le canal est un réglage par fiche fournisseur, et le canal proposé d'abord est une question à poser à Reda.

## Q3. Réserves à la livraison : quel délai au Maroc ?

Requêtes : 7, 8, 9, 10.

| Id | Axe | Qui | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|
| R28-13 | Fonction | T | Vente : l'article 553 du DOC donne sept jours à compter de la réception pour dénoncer et notifier au vendeur un défaut de la marchandise reçue. | lavieeco.com/?p=38967 ou ?p=38030 |
| R28-14 | Fonction | T | L'acheteur d'un bien meuble doit l'examiner aussitôt reçu et notifier les défauts ; faute de quoi la chose est réputée acceptée. | mêmes articles |
| R28-15 | Fonction | T | Exceptions : défaut non décelable à l'examen ordinaire, empêchement indépendant de la volonté de l'acheteur ; le vendeur de mauvaise foi ne peut invoquer la forclusion. | mêmes articles |
| R28-16 | Fonction | T | Transport : la loi 15-95 (Code de commerce), article 458, rend le transporteur responsable des pertes et avaries pendant sa garde. | maroctl.com ; adala.justice.gov.ma (Code de commerce consolidé) |
| R28-17 | Fonction | T | Les actions nées du contrat de transport intérieur se prescrivent par un an (article 389 du DOC). C'est le délai d'action, pas celui des réserves. | maroctl.com (responsabilité du transporteur routier) |
| R28-18 | Fonction | T | Le contrat type de transport routier (arrêté n° 1744.03 de 2003) fait écrire au transporteur des réserves motivées sur le document de transport quand un défaut menace la marchandise. Cela vise le transporteur, pas le destinataire. | maroctl.com (contrat type) |
| R28-19 | Fonction | T | Les « 3 jours » de protestation viennent du droit français (L.133-3) : ne pas les reprendre au Maroc. | cms.law ; résultats 7 et 8 |
| R28-20 | Fonction | E | Un grossiste britannique exige le signalement sous deux jours ouvrés, et refuse toute réclamation pour un dommage constaté après signature. Règle de ce vendeur seulement. | midsummerwholesale.co.uk/pdfs/midsummer-returns-policy-2023-04.pdf |

**Verdict : réponse partielle** (7 points de droit ou de commentaire juridique, 1 éditeur). Le délai de 7 jours envers le VENDEUR est appuyé par la presse juridique, non par le texte officiel (non lu) ; aucun délai de protestation du destinataire envers le transporteur n'a été trouvé.
**Pour l'écran** : écrire « Notez la réserve sur le bon avant de signer et prévenez le fournisseur sans attendre », sans nombre de jours tant qu'un juriste n'a pas lu l'article 553 (et dit s'il s'applique entre commerçants avec les conditions du fournisseur).

## Q4. Panneaux cassés : remplacement ou avoir ?

Requêtes : 11, 12, 13. Déjà vu : R19-20, R19-21 (noter et photographier avant de signer), R19-32 (échange dans Odoo).

| Id | Axe | Qui | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|
| R28-21 | Fonction | E | BayWa : la réclamation joint le bon annoté et dit le remède voulu : remplacement, retour ou avoir. | solar-store-us.baywa-re.com/returns-and-clearance |
| R28-22 | Fonction | E | BayWa : noter aussi le numéro de série de chaque panneau abîmé, avec photo. | solar-store-us.baywa-re.com/delivery-inspection-checklist |
| R28-23 | Fonction | E | Solar Electric Supply peut donner un avoir au lieu de remplacer un article abîmé au transport, et ne garantit pas le stock de remplacement. | solarelectricsupply.com/btc |
| R28-24 | Fonction | E | Libra Energy donne un avoir quand l'échange n'est pas possible. | libra.energy/?p=11497 |
| R28-25 | Fonction | E | Un détaillant canadien peut rendre le prix entier en avoir pour un panneau expédié seul et abîmé. | support.solarpowerstore.ca (« What happens if a single solar panel arrives damaged ») |
| R28-26 | Fonction | E | Un autre détaillant dépose lui-même la réclamation et expédie un remplacement. | a1solarstore.com (« receive and inspect your freight shipment ») |
| R28-27 | Fonction | U | Un utilisateur a reçu un remplacement après un panneau écrasé par le transporteur, et le remplacement avait une rayure semblable. | forum.solar-electric.com (« Minor shipping damage to new panels ») |
| R28-28 | Fonction | E | Si l'on ne peut pas contrôler à l'arrivée, écrire « dommage caché possible » sur le bon. | résultats de la requête 13 (source exacte non identifiée) |

**Verdict : réponse appuyée** sur un point : l'issue n'est pas fixe et le remplacement n'est pas garanti (5 éditeurs R28-21, 23 à 26 ; 1 utilisateur). Aucune source marocaine.
**Pour l'écran** : aucune issue cochée d'office ; choix « à décider / remplacement / avoir / remboursement », modifiable après ; le « reste à recevoir » ne remonte que si « remplacement » ; le remplacement se contrôle comme une livraison.

## Q5. Numéros de série des panneaux : palette, liste ou scan ?

Requêtes : 14, 15, 16. Déjà vu : R24-02 à R24-07.

| Id | Axe | Qui | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|
| R28-29 | Fonction | E | Jinko : la réclamation demande le numéro de série et la puissance de chaque module touché, des photos face, dos et étiquettes, et une mesure de tension à vide. | jinkosolar.us/warranty-form-1/ |
| R28-30 | Fonction | E | Jinko : un achat fait chez un distributeur se réclame d'abord au distributeur. | même page |
| R28-31 | Fonction | A | Trina : numéros de série des modules défectueux (modèle de liste au-delà de 5), photos et courbe de production. | faq.estg.eu (« claim warranty Trina ») |
| R28-32 | Fonction | E | Des garanties refusent un module dont le numéro est effacé ou illisible. | pages de garantie, requête 15 |
| R28-33 | Fonction | E | Relever tous les numéros tôt évite des démarches quand un remplacement presse (présenté comme utile, pas obligatoire). | raptormaps.com/solar-tech-docs/how-to-scan-solar-pv-module-serial-numbers |
| R28-34 | Fonction | U | Un installateur dit qu'il lira le numéro sur le panneau s'il y a un jour un problème (avis isolé, peu fiable). | solarpaneltalk.com (« serial #s for the individual solar panels ») |
| R28-35 | Facilité | E | Coller ou scanner une série par ligne, les doublons ignorés (module Odoo solaire). | apps.odoo.com/apps/modules/20.0/solar_equipment_aura |
| R28-36 | Facilité | E | Étude de cas vendeur : jusqu'à 200 codes-barres lus en moins de 20 secondes. | codereadr.com/blog/case-study-solarcart/ |

**Verdict : réponse partielle** (6 éditeurs, 1 tiers, 1 utilisateur). Appuyé : il faut le numéro de chaque module RÉCLAMÉ. Aucune source n'impose de tout scanner à la réception ; LONGi non trouvé.
**Pour l'écran** : ne pas exiger 70 scans pour valider ; séries facultatives (scan en rafale ou liste collée, plus tard), mais demander série et photo pour chaque panneau « abîmé » ; étiquettes comptées sur ce qui a réellement une série.

## Q6. Qu'est-ce qui rend un écran d'achats clair ou beau ?

Requêtes : 17, 18, 19.

| Id | Axe | Qui | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|
| R28-37 | Facilité | U | Demande : montrer à côté de la quantité proposée de quoi distinguer un vrai risque de rupture d'un besoin déjà couvert par du stock en route. | community.shopify.com/t/…/668230 ou fil voisin (rattachement incertain) |
| R28-38 | Fonction | U | Le stock en route non pris en compte conduit à commander deux fois. | community.shopify.com/t/incoming-stock-visibility-after-stocky…/662046 |
| R28-39 | Facilité | U | Une liste de suggestions noyée de centaines d'articles à une unité : on veut un minimum pour afficher. | apps.shopify.com/stocky/reviews |
| R28-40 | Facilité | U | On veut filtrer par date de dernière commande ou vente pour écarter ce qui ne tourne plus. | apps.shopify.com/stocky/reviews |
| R28-41 | Beauté | U | Après une refonte du bon de commande, une équipe a préféré l'ancien, pour l'allure et pour la façon de traiter les commandes. | capterra.com/p/78431/inFlow-Inventory/reviews/ |
| R28-42 | Beauté | U | Disposition claire et bon de commande facile à mettre à jour, loués. | même pages Capterra |
| R28-43 | Beauté | U | Refonte Xero : l'écran large fatigue ; demande d'une disposition plus étroite. | productideas.xero.com (« narrower screen width ») |
| R28-44 | Facilité | U | Interface intuitive : des non-techniciens l'ont prise en main vite pour créer des bons. | capterra.com/p/132012/Digital-Purchase-Order/reviews/ |
| R28-45 | Facilité | E | Genie montre la date de rupture et « couvert jusqu'au » quand on change la quantité. | intercom.help/genie-io/en/articles/9073326 |

**Verdict : réponse partielle** (8 utilisateurs, 1 éditeur, mais peu portent sur la beauté ; aucune étude de cas sur l'explication d'une suggestion).
**Pour l'écran** : sous la quantité, les quatre colonnes avec « En route » bien visible et, en changeant la quantité, « couvre jusqu'au … » (seulement si le serveur a une consommation réelle ; sinon rien) ; pas d'écran étiré sur toute la largeur.

## Q7. Magasinier au Maroc : arabe, darija, français, icônes ?

Requêtes : 20, 21, 22.

| Id | Axe | Qui | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|
| R28-46 | Facilité | A | Métier de magasinier au Maroc : le français est présenté comme la langue de travail dominante (documentation), à côté de l'arabe et de la darija. | jobsquare.ma/blog/magasinier-maroc-guide-complet/ |
| R28-47 | Facilité | A | Étude Inde, Kenya, Philippines, Afrique du Sud (paiement mobile) : le texte seul est inutilisable pour les peu lettrés débutants et source d'erreurs pour les lettrés novices ; l'interface graphique réussit mieux. | microsoft.com/en-us/research/?p=161317 |
| R28-48 | Beauté | A | Des icônes non adaptées à la culture et l'absence de langue locale sont relevées comme défauts (immigrés en Suisse). | discovery.ucl.ac.uk/10078615/1/ecscw2019_Skarlatidou_ep02.pdf (rattachement incertain) |
| R28-49 | Facilité | E | Application d'entrepôt Microsoft : chaque étape a un titre, une icône et une consigne, traduisibles. | learn.microsoft.com (mobile-app-titles-instructions) |
| R28-50 | Facilité | E | La photo d'un colis abîmé ne demande aucune traduction. | cleverence.com (multilingual warehouse team) |

**Verdict : rien trouvé** sur des magasiniers marocains (0 utilisateur) ; des points généraux seulement.
**Pour l'écran** : mots français courts, toujours avec dessin de l'article et symbole, jamais l'icône seule ; la langue (arabe ou non) est à demander à Reda, qui connaît la personne.

## Q8. Photo du bon de livraison : obligatoire ou facultative ?

Requêtes : 23, 24. Déjà vu : R19-84, R14-101.

| Id | Axe | Qui | Ce qui est dit (résumé) | Source |
|---|---|---|---|---|
| R28-51 | Fonction | E | Circuit : chaque preuve est réglable en obligatoire, facultative ou désactivée ; si l'obligatoire est impossible, on passe par une facultative. | help.getcircuit.com/en/articles/3850441-proof-of-delivery |
| R28-52 | Fonction | E | Track-POD permet d'imposer un nombre de photos. | track-pod.com/blog/resolve-disputes-with-reliable-delivery-tools/ |
| R28-53 | Facilité | E | Shipt exige la photo avant de marquer la livraison faite. | drivers.shipt.com/en_US/proof-of-delivery |
| R28-54 | Facilité | E | L'autorisation de la caméra peut bloquer l'étape. | pitneybowes.com/ca/en/support/article/000097159.html ; roundtriplabs.helpscoutdocs.com |
| R28-55 | Facilité | U | Un livreur n'arrive pas à envoyer ses photos de preuve faute de réseau (un seul cas). | us.community.samsung.com (GPS or network connectivity issues) |
| R28-56 | Fonction | A | En litige, la photo horodatée, avec l'auteur, prouve l'état au moment de la réception ; si le compte ne colle pas, photographier la marchandise avec le bon. | blimp-app.com/blog/how-to-document-pallet-damage-inbound-receiving ; magaya.com |

**Verdict : réponse partielle** (4 éditeurs, 1 tiers, 1 utilisateur ; aucune plainte trouvée sur la lenteur d'une photo obligatoire).
**Pour l'écran** : photo du bon offerte en un geste, jamais bloquante ; proposée avec insistance dès qu'il y a un écart ou un abîmé ; envoi en file si pas de réseau.

---

## Récapitulatif

| Question | Verdict | Conséquence pour le dessin |
|---|---|---|
| 1. Prérempli ou aveugle | partielle (éditeurs, tiers) | attendu en gris + « Tout est arrivé » explicite (avis), à trancher contre le changement 1 |
| 2. WhatsApp ou courriel au Maroc | rien trouvé | canal réglé par fournisseur ; demander à Reda |
| 3. Délai de réserve | partielle (7 jours envers le vendeur, non vérifié au texte) | aucun nombre à l'écran ; « réserve avant de signer, prévenir sans attendre » |
| 4. Remplacement ou avoir | appuyée : pas d'issue fixe (5 éditeurs, 1 utilisateur) | aucun choix d'office ; « à décider » permis ; le reste suit le choix |
| 5. Séries des panneaux | partielle | série + photo exigées pour les abîmés, facultatives pour les autres |
| 6. Beauté et clarté d'Achats | partielle | « En route » visible dans l'explication ; écran pas trop large |
| 7. Langue et icônes au dépôt | rien trouvé (Maroc) | français court + dessin + symbole ; demander à Reda |
| 8. Photo du bon | partielle | facultative, jamais bloquante, mise en file hors réseau |

## Vérification

Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.

- 24 appels `WebSearch` faits dans cette session, aucun `WebFetch`, aucune commande git, aucun test.
- Aucune page ouverte : les URL viennent des listes de liens rendues ; les rattachements marqués « incertain » ou « non identifié » le sont vraiment.
- Non vérifiés : le texte officiel de l'article 553 du DOC et son application entre commerçants ; les garanties LONGi.
