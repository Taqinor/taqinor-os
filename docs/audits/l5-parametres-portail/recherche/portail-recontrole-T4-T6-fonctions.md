# Portail client, recontrôle des tours 4 à 6, sous-question C-fonctions (01/01/2027)

Je n'ai fait aucune de ces recherches. Je ne suis pas juriste : les points de droit restent à faire valider.

## Compte

| | points | jugés | dont NEUF | CONFIRMÉ | NUANCÉ | NON SOUTENU | INVÉRIFIABLE |
|---|---|---|---|---|---|---|---|
| Tour 4 | 38 | 28 | 9 | 23 | 5 | 0 | 0 |
| Tour 5 | 50 | 48 | 32 | 40 | 7 | 1 | 0 |
| Tour 6 | 31 | 29 | 23 | 17 | 9 | 2 | 1 |
| Total | 119 | 105 | 64 | 80 | 21 | 3 | 1 |

- Les 64 points NEUF sont jugés ; 63 ont été rouverts (T6 n°9, résumé de moteur, ne l'a pas été).
- Autres points rouverts : 41 sur 55 DÉJÀ VU.
- Faux neuf : 1 (T5 n°23, loi 43-20 art. 7, déjà T2-facilité n°17 et POR-R32 : le thème T5 « N6 » n'est pas neuf).
- Neuf en partie seulement : virement avec justificatif (POR-R19) ; options au choix (devis à options, T1-fonctions) ; retrouver ses papiers des années après (POR-R22).
- Textes de loi lus en entier aux articles cités, extraits sur place (pdftotext) : 31-08 en français et en arabe (version arabe consolidée au 21/12/2020),
  décret 2-12-503, loi 43-20 (arabe), DOC (français), loi 09-08 et fiche CNDP (français). La loi 78.20 n'a modifié que l'art. 202 (note 29 de la version arabe).

## Tour 4

| n° | affirmation | source | verdict | passage retrouvé ou raison |
|---|---|---|---|---|
| 2 | Bouton « Sign & Pay » sur le devis | Odoo 19, signature | CONFIRMÉ | « Sign & Pay » sur le devis en ligne. |
| 3 | Signature Auto, Draw ou Load puis paiement | Odoo 19, signature | CONFIRMÉ | Trois choix retrouvés ; paiement ensuite si le paiement en ligne est activé. |
| 4 | Comptes portail en lecture seule | Odoo 18, portail | CONFIRMÉ | « Portal users only have read/view access ». |
| 5 | Référence de virement tirée du numéro | Odoo 19, virement | CONFIRMÉ | Numéro de commande ou de facture ; l'identifiant client est l'autre choix. |
| 6 | Commande non payée tant que non confirmée | Odoo 19, virement | CONFIRMÉ | « Online orders remain in the Quotation sent (i.e., unpaid order) stage ». |
| 8 | Le portail ne voit que les tâches suivies | Odoo 19, projet | CONFIRMÉ | « only have access to the specific tasks they are following ». |
| 10 (NEUF) | Le lien du devis renvoie à une connexion (6 auteurs, sans correctif) | forum Odoo 229706 | NUANCÉ | 6 auteurs (dont 2 ne font que relancer), aucun correctif confirmé. Cas précis : v16 hébergée, après installation du commerce en ligne ; l'auteur dit ensuite que cela a remarché, par moments. Aucune date. |
| 11 (NEUF) | Les clients reçoivent un lien d'inscription (2 auteurs) | forum Odoo 57079 | CONFIRMÉ | « they keep receiving a link on the signup page » ; aucune solution ; aucune date. |
| 12 | Sunvoy : suivi de chantier en direct | sunvoy.com | CONFIRMÉ | Suivi de construction en temps réel. |
| 13 | Sunvoy : documents, garanties, tickets, paiements, notifications, boutique | sunvoy.com | NUANCÉ | Tout retrouvé sauf la boutique, absente de l'extrait. |
| 16 (NEUF) | Le client ajoute une option, voit le total, signe, reçoit la facture d'acompte | Payaca | CONFIRMÉ | « adds an extra, sees the total change, signs and gets the deposit invoice » (page d'éditeur). La porte d'entrée n'est pas dite. |
| 18 | « Preview as Customer » sans compter comme ouverture | Payaca | CONFIRMÉ | Retrouvé. |
| 19 | Lien magique de 7 jours renvoyé seul | aide Housecall Pro | CONFIRMÉ | « active for 7 days » ; « we will automatically resend a new link ». |
| 20 | « View & Pay », rendez-vous, devis, messages | aide Housecall Pro | CONFIRMÉ | « View & Pay » retrouvé ; le reste n'était pas demandé à la réouverture. |
| 23 | Carte à vérifier avant de payer | Buildertrend FAQ | CONFIRMÉ | Les paiements exigent une vérification 3D Secure. |
| 24 | Sunrun : santé, bande verte attendue, rendez-vous et dossiers | sunrun.com | CONFIRMÉ | « Target Zone uses a green band » ; rendez-vous et dossiers suivis. |
| 25 | ServiceM8 : « Accept Quote », « Email », « Save » | aide ServiceM8 | CONFIRMÉ | Trois boutons. |
| 26 (NEUF) | Frais carte 3,10 % + 30c, répercutables ou non | servicem8.com/us | NUANCÉ | Tarif des États-Unis. La page laisse choisir de répercuter ; ne vaut pas pour le Maroc (voir T5 n°35). |
| 28 (NEUF) | Yousign : sans code par défaut | aide Youtrust | CONFIRMÉ | « Authentication without a security code is the default authentication method ». |
| 29 (NEUF) | Code SMS ou vocal : Plus, Pro, Scale ; e-mail pour tous | aide Youtrust | CONFIRMÉ | Retrouvé mot pour mot (voix : ligne fixe). |
| 30 | HubSpot : factures en retard en tête | aide HubSpot | CONFIRMÉ | « Overdue invoices will display at the top of the invoices section. » |
| 32 (NEUF) | 1 % TTC payé par le client (factures ONEE) | CGU Fatourati | NUANCÉ | « 1%TTC appliqué au montant total des factures à payer ». Le texte ne nomme pas le payeur (déduit). Factures ONEE seulement : rien sur le tarif d'une entreprise qui encaisse. |
| 33 | Reçu par e-mail ; carte et e-mail requis (ONEE) | CGU Fatourati | CONFIRMÉ | Reçu imprimable et e-mail ; Visa, MasterCard ou CMI. |
| 34 | Fatourati : API ERP ou demandes sans développement, aucun tarif | fnh.ma | CONFIRMÉ | « sans aucun développement » ; SMS ou courriel ; aucun tarif. |
| 35 (NEUF) | Virement par RIB puis capture d'écran au commerçant | fnh.ma Dashy | NUANCÉ | « elle fait un virement, envoie une capture d'écran, et la gérante vérifie » : un seul vendeur qui décrit une scène. Le mot RIB n'est pas dans la phrase retrouvée. Le geste (virement + justificatif) est déjà traité (POR-R19). |
| 36 (NEUF) | Peur que le client ne clique jamais sur un lien de paiement | fnh.ma Dashy | CONFIRMÉ | Objection de commerçants rapportée par le vendeur, qui dit l'avoir levée. Anecdote. |
| 37 | Virement instantané plafonné à 20 000 DH (2023) | La Vie éco | CONFIRMÉ | « plafonné pour une période transitoire à un montant de 20.000 dirhams », 31/05/2023. |
| 38 | SRM : 80 agences, 5 500 points, Fatourati, site, application ; pas de suivi en ligne cité | Le Matin | CONFIRMÉ | Chiffres retrouvés ; seul un suivi des réclamations par le centre d'appel. |

## Tour 5

| n° | affirmation | source | verdict | passage retrouvé ou raison |
|---|---|---|---|---|
| 1 | Facturation par message livré | Meta, tarifs | CONFIRMÉ | « Meta charges on a per-message basis ». |
| 2 (NEUF) | Le Maroc a son propre tarif | Meta, tarifs | CONFIRMÉ | « Moved out of "Rest of Africa" region », effet 01/10/2026. |
| 3 (NEUF) | Utilitaire payant même en réponse ; gratuit après pub « clic vers WhatsApp » | Meta, tarifs | CONFIRMÉ | Payant depuis le 01/10/2026 ; fenêtre gratuite après la pub, jusqu'à 7 jours (agent IA de Meta excepté). |
| 4 (NEUF) | Maroc : utilitaire et code 0,0230 $, marketing 0,0414 $, 1 000 réponses gratuites | useinvent.com (tiers) | NUANCÉ | Montants retrouvés (« from January 1, 2027 »). Les 1 000 gratuits par mois et par numéro visent les messages de SERVICE, pas l'utilitaire. Jusqu'à 25 % de remise au volume. Grille Meta non lue. |
| 5 (NEUF) | Utilitaire de 0,004 à 0,023 $ | bladi.net | CONFIRMÉ | « de 0,004 à 0,023 dollar l'unité », article du 01/10/2026. |
| 6 | Écart 0,0253 / 0,0230 $ pour la réponse | bladi, Invent | CONFIRMÉ | Les deux chiffres retrouvés. |
| 7 (NEUF) | Accord du destinataire exigé | Politique WhatsApp | CONFIRMÉ | « received opt-in permission » ; il faut aussi que la personne ait donné son numéro. Mise à jour 01/01/2026. |
| 8 (NEUF) | L'accord nomme l'entreprise ; papier, web, SMS, téléphone | Meta, accord | CONFIRMÉ | « clearly state the business's name » ; respect de la loi applicable exigé aussi. |
| 9 | Hors 24 h : modèle approuvé | Politique WhatsApp | CONFIRMÉ | Phrase retrouvée. |
| 10 (NEUF) | Ni demander ni partager numéro de carte, compte, pièce d'identité | Politique WhatsApp | NUANCÉ | Vise les numéros COMPLETS (« full length ... card numbers, financial account numbers ») et les identifiants sensibles. Un RIB d'entreprise envoyé dans un message est à vérifier. |
| 11 | Utilitaire sans promotion ; mélange = marketing | Meta, catégories | CONFIRMÉ | Retrouvé. |
| 12 | En-tête PDF, 10 boutons dont 2 liens, une variable en fin d'URL | Meta, composants | CONFIRMÉ | Retrouvé. |
| 13 (NEUF) | Compte neuf : 250 destinataires | Meta, limites | NUANCÉ | 250 numéros DISTINCTS par 24 h glissantes, HORS fenêtre de service, pour tout le portefeuille. Montée à 2 000 : vérification, ou volume de bonne qualité. |
| 14 (NEUF) | SMS vers le Maroc 0,2244 $ | Twilio | CONFIRMÉ | Retrouvé ; route internationale. Le thème « dix fois » ne vaut que pour elle (SMS locaux : 0,12 à 0,42 DH, T6 n°18). |
| 15 (NEUF) | 31-08 art. 45 : vente chez le client même à sa demande | Adala FR et AR | CONFIRMÉ | « في موطن شخص طبيعي أو في محل إقامته أو في مقر عمله، ولو بطلب منه ». Limites : consommateur seulement (art. 2) ; exceptions de l'art. 46. |
| 16 (NEUF) | Art. 47 : contrat écrit, formulaire détachable, signature de la main | Adala FR et AR | CONFIRMÉ | « يجب أن يوقع المستهلك بخط يده جميع نظائر العقد ويؤرخها » ; un exemplaire remis à la conclusion. |
| 17 (NEUF) | Art. 48-49 : mentions sous nullité ; 7 jours dès la commande | Adala FR et AR | CONFIRMÉ | « داخل أجل أقصاه سبعة أيام ابتداء من تاريخ الطلبية أو الالتزام بالشراء ». Art. 49 écarté pour le démarchage par téléphone (art. 51 : engagé seulement par sa signature). |
| 18 (NEUF) | Art. 50 : ni argent, ni engagement, ni service avant la fin du délai | Adala FR et AR | CONFIRMÉ | « nul ne peut exiger ou obtenir ... ni aucun engagement ni effectuer des prestations de services » ; ordres de paiement non exécutés, rendus sous 15 jours après rétractation. |
| 19 | Vente à distance : 7 jours (30) ; exception sur mesure | art. 36 à 38 | CONFIRMÉ | Exceptions « sauf si les parties en sont convenues autrement ». Délai compté de la réception du bien ou de l'acceptation (services). |
| 20 (NEUF) | Art. 32 : confirmation écrite et suivi de la commande sans frais | Adala FR et AR | NUANCÉ | Texte exact, MAIS l'art. 32 est dans le chapitre VENTE À DISTANCE (art. 25 à 44). Il ne vise ni la vente chez le client ni la vente en magasin ; exclusions art. 28, 32 dernier alinéa, 42. |
| 21 (NEUF) | Art. 12-13 : date écrite ; 7 jours de retard, résiliation sous 5 jours | Adala FR et AR | CONFIRMÉ | Vaut pour tout contrat de consommation au-dessus du seuil, livraison non immédiate, hors force majeure ; portant sur ce qui n'est pas livré. |
| 22 | 43-20 art. 2 : signature simple | Adala AR | NUANCÉ | Citation tronquée : « ... ويعبر عن رضى صاحب التوقيع » (exprime le consentement). Et « l'identification électronique » est définie au même article comme désignant la personne « sans aucun doute ». |
| 23 (NEUF) | 43-20 art. 7 : pas de refus au seul motif de la forme | Adala AR | CONFIRMÉ | Texte exact. FAUX NEUF : déjà T2-facilité n°17 et POR-R32. |
| 24 (NEUF) | Décret 2-22-687 : DGSSI, certificats qualifiés, rien sur la signature simple | Adala FR | CONFIRMÉ | Art. 1 désigne la DGSSI ; le mot « simple » n'apparaît pas dans le texte extrait. |
| 25 (NEUF) | CNDP : consentement et déclaration ; exception client existant | fiche CNDP | CONFIRMÉ | « à l'occasion d'une précédente vente de produits ou services analogues » (fiche : SMS, e-mail). La loi (art. 10) n'écrit l'exception que pour le « courrier électronique » et exige un refus facile à chaque envoi. WhatsApp non nommé. |
| 26 | Droit de s'opposer sans frais | fiche CNDP | CONFIRMÉ | « exercer facilement ce droit ». |
| 27 (NEUF) | 09-08 art. 4 : pas de consentement pour exécuter un contrat | Loi 09-08 | CONFIRMÉ | Point b ; couvre aussi les mesures précontractuelles demandées par la personne. |
| 28 | Art. 5 : informer à la collecte | Loi 09-08 | CONFIRMÉ | Retrouvé ; le texte ajoute les références du récépissé CNDP. |
| 29 (NEUF) | Déclaration préalable ; transfert hors Maroc art. 43-44 | cndp.ma, loi | CONFIRMÉ | « déclaration préalable » (avec exclusions) ; art. 43 protection suffisante, art. 44 dérogations dont consentement exprès. |
| 30 (NEUF) | Mentions de facture (CGI 145) | clicpaie.ma (éditeur) | CONFIRMÉ | Retrouvé chez l'éditeur, CGI non lu. Source officielle omise : décret 2-12-503 art. 25 (factures au consommateur : dont date de livraison et modalités de paiement). |
| 31 (NEUF) | Facture électronique sans date d'obligation | Upsilon, Sage | CONFIRMÉ | « Aucune date d'obligation n'est fixée. » ; Sage dit « courant 2026 ». |
| 32 (NEUF) | YouCan Pay 3,9 % + 2 DH, réserve 30 %, plafond 5 000 DH/jour | youcanpay.com | NUANCÉ | Retrouvé ; le plafond vise les vendeurs nationaux, relevable jusqu'à 100 000 DH/jour (et 35 000/semaine au premier palier). |
| 33 | CMI 1,5-2,5 %, PayZone 2-3 %, ouverture 2-6 semaines | Kolonell | NON SOUTENU | Ordres de grandeur sans source. Surtout : le CMI ne démarche plus de commerçants depuis le 01/11/2024 (communiqué conjoint du 10/07/2026). |
| 34 | Lien de paiement par e-mail ou WhatsApp suffit | Kolonell | CONFIRMÉ | Phrase retrouvée ; avis d'un vendeur. |
| 35 (NEUF) | Commission carte jamais répercutée sur le client | Le360, Le Matin | CONFIRMÉ | Deux titres citent BAM : « ne peut, en aucun cas, être répercutée sur le client ». Le communiqué BAM n'a pas été lu (403) ; le communiqué conjoint lu ne contient pas la phrase. Le blog contraire (B2B) ne tient pas face à cela. |
| 36 | AMG : visibilité du chantier à distance | challenge.ma | CONFIRMÉ | Phrase et liste des fonctions retrouvées. |
| 37 | Demandes sous garantie suivies dans le même espace | Perry Homes | CONFIRMÉ | Perry : demandes à tout moment et suivi de chantier (Schell non rouvert). |
| 38 (NEUF) | SHD : lien, son contrat seul, créneau, documents, photos, réclamations | manuel SHD | CONFIRMÉ | « sieht er dort nur die eigenen Kaufvertragsdaten » ; « Portaltermine » à choisir ; réduire les appels. |
| 39 | Lien 24 h ; le refus n'est pas dit | manuel SHD | CONFIRMÉ | « Dieser Link ist 24 Stunden gültig » ; refus tu pour empêcher la collecte d'adresses. |
| 40 | Kimoby : SMS, accord ligne par ligne, horodaté | kimoby.com | CONFIRMÉ | « approve or decline each item » ; « with a time stamp ». |
| 42 (NEUF) | Reonic : l'entreprise choisit ce que le client voit ; contact nommé | reonic.com | CONFIRMÉ | Les sept fonctions retrouvées, dont signature réservée au résidentiel. |
| 43 | Panne de batterie invisible | pv-magazine.de | NUANCÉ | Batterie restée en veille après une coupure, défaite en quelques semaines. Auteur : dirigeant d'une entreprise d'électricité. « Le toit produisait encore » non retrouvé. |
| 45 (NEUF) | L'acheteur demande factures, preuve de pose, rapports, garanties, notices | id.nl | CONFIRMÉ | Liste retrouvée (plus les rapports de production). |
| 46 (NEUF) | Vente (Belgique) : démarche chez le gestionnaire de réseau, installateur absent | Test-Aankoop, Vlaanderen | CONFIRMÉ | Les deux pages ne citent pas l'installateur. Règle belge, sans valeur au Maroc. |
| 47 (NEUF) | Remise d'un dossier complet fait partie du contrat | photovoltaik.info | CONFIRMÉ | « Die Übergabe einer vollständigen Dokumentation ist Teil der vertraglichen Leistung. » (guide allemand, pas un texte de loi). |
| 48 (NEUF) | Papier plus copie numérique, toute la durée de vie | photovoltaik.info | CONFIRMÉ | Combinaison et conservation retrouvées ; la phrase « 30 Jahren » non revue. |
| 49 (NEUF) | Certificat réédité des années après | fensa.org.uk | CONFIRMÉ | « can re-issue you with your certificate via our website » ; ni frais ni délai dits. |
| 50 (NEUF) | Changement de propriétaire par le titulaire, souvent l'installateur | Fronius, The Cool Down | CONFIRMÉ | « Settings → Change Owner » par le propriétaire en titre. Anecdote : installateur disparu et ancien propriétaire décédé, source Reddit. |

## Tour 6

| n° | affirmation | source | verdict | passage retrouvé ou raison |
|---|---|---|---|---|
| 1 (NEUF) | Art. 2 : consommateur, personne physique ou morale, besoins non professionnels | Adala FR et AR | NUANCÉ | Citation coupée : « ... qui sont destinés à son usage personnel ou familial » (معدة لاستعماله الشخصي أو العائلي). Les deux conditions comptent. |
| 2 | Art. 45 : démarchage | Adala | CONFIRMÉ | Texte exact. |
| 3 | Art. 38 : sur mesure, pas de rétractation | Adala | CONFIRMÉ | Vente à distance seulement ; « sauf si les parties en sont convenues autrement ». |
| 4 (NEUF) | Aucune exception « sur mesure » au démarchage ; clause de renonciation nulle | art. 45 à 52 | CONFIRMÉ | Art. 46 n'exclut que : régime spécial, tournées de produits courants, production personnelle. Art. 49 : renonciation nulle. |
| 5 (NEUF) | Services commencés avec accord : pas de rétractation (distance) | art. 38-1 | CONFIRMÉ | Exact. |
| 6 (NEUF) | La vente à distance exclut construction et vente d'immeubles | art. 28 | CONFIRMÉ | Texte français et arabe ; la pose n'est pas nommée. |
| 7 (NEUF) | Seuil de l'art. 12 : 3 000 DH | décret 2-12-503 art. 28 | CONFIRMÉ | « في 3.000 درهم » ; « 3.000 Dirhams ». |
| 8 (NEUF) | Formulaire fixé par arrêté selon le secteur | décret art. 29 | CONFIRMÉ | Arrêté conjoint commerce et secteur concerné. |
| 9 (NEUF) | Arrêté 3-14 (formulaire, commerce et industrie, BO 6274) | résumé de moteur | INVÉRIFIABLE | Page non lue (refus au tour 6) ; absent des textes consolidés lus. Non rouvert. |
| 10 (NEUF) | Art. 14 : remboursement 7 jours puis intérêts | Adala | CONFIRMÉ | Vaut pour la résiliation de l'art. 13. |
| 11 (NEUF) | Art. 37 et 40 : remboursement sous 15 jours | Adala | NUANCÉ | Exact mais propre à la VENTE À DISTANCE (chapitre). Au démarchage, c'est l'art. 50 (ordres de paiement rendus sous 15 jours). |
| 12 (NEUF) | Art. 7 : rappel un mois avant l'échéance d'un contrat à durée | Adala | NUANCÉ | Vise les contrats d'ABONNEMENT à durée déterminée, pas tout contrat à durée ; qu'un entretien annuel en soit un n'est pas dit. |
| 13 (NEUF) | Art. 34 et 39 : preuve au fournisseur ; 30 jours | Adala | CONFIRMÉ | Vente à distance, comme écrit. |
| 14 (NEUF) | DOC 288-290 : arrhes | Adala, DOC | NUANCÉ | Art. 290 : retenues, mais « ne doit les restituer qu'après la prestation des dommages alloués par le tribunal, si le cas y échet ». Ne pas écrire « perdues ». |
| 16 (NEUF) | Pièces d'affiliation CMI, dépôt de garantie, aucun taux | cmi.co.ma | NON SOUTENU | La page le dit encore, mais elle est dépassée : le CMI « n'était plus autorisé à démarcher de nouveaux commerçants à compter du 1er novembre 2024 » et doit céder ses contrats (communiqué du 10/07/2026). |
| 17 (NEUF) | Liens de paiement PaybyMail depuis l'espace CMI | cmi.co.ma | NON SOUTENU | Même raison : fonction d'anciens affiliés, cédés à d'autres établissements. Pas une voie à proposer. |
| 18 (NEUF) | SMS marocain 0,12 à 0,42 DH | 3 vendeurs | NUANCÉ | Affiché : 0,25 (bannière) et 0,36-0,42 (moroccosms) ; « dès 0.30 DH/HT » et aussi « dès 0.05 DH » bas coût (bulksms.ma) ; blog 0,12-0,35. |
| 19 | Grilles Meta nommées, montants non lus | Meta | CONFIRMÉ | CSV et PDF nommés, adresses non rendues. |
| 20 (NEUF) | Wafasalaf : CIN, code SMS, suivi, signature, dépôt de pièces | wafasalaf.ma | CONFIRMÉ | Tout est sur la page de présentation ; la page de connexion ne montre que la CIN. |
| 21 | My Wafa : contrats et sinistre | wafaassurance.ma | NUANCÉ | La page de l'application donne contrats, devis, rappel d'assistance, achat ; pas de suivi de sinistre (le rapport n'a pas été rouvert). |
| 22 | Auto Hall : suivi, réclamations, rien sur un retard | autohall.ma | CONFIRMÉ | Retrouvé. |
| 23 | Greentherm : Wafasalaf 0 % 12 mois, paiement en 3 temps, application | pv.greentherm.ma | NUANCÉ | 0 % et 40/40/20 retrouvés (0 % pour le résidentiel). L'application de suivi n'est pas dans l'extrait. |
| 24 (NEUF) | Openreach : « CHANGE » / « CANCEL » par SMS, frais possibles | openreach.com | CONFIRMÉ | CHANGE sur la page de report, CANCEL sur la page d'annulation ; la veille au plus tard ; frais selon le fournisseur. |
| 25 (NEUF) | Technicien absent : reprise de date, pas de frais si faute d'Openreach | openreach.com | CONFIRMÉ | « We won't charge you if it's Openreach who is at fault. » |
| 27 (NEUF) | Enedis : causes de retard écrites d'avance | Enedis NMO-RAC_006E | NUANCÉ | Liste exacte. Mais la procédure vise les raccordements de CONSOMMATION ≤ 36 kVA ; production seule : autre procédure (PRO-RAC_20E). |
| 28 (NEUF) | Réclamation « Dépassement du délai de raccordement », indemnité | Enedis § 11.6 | NUANCÉ | Motif exact, pour l'installation de PRODUCTION raccordée en même temps : délai de 2 mois (≤ 3 kVA sans extension) ou 18 mois, indemnité fixée par le code de l'énergie. |
| 29 (NEUF) | Abandon : frais dus, acompte déduit, solde rendu ; changement facturé | Enedis § 7.2.4.4 | CONFIRMÉ | « ne suspend pas les engagements contractuels ... soumise à facturation » ; même réserve de champ qu'au n°27. |
| 30 (NEUF) | Royal Air Maroc : « closed » ambigu ; accusé avec référence | royalairmaroc.com | CONFIRMÉ | Retrouvé. |
| 31 (NEUF) | JumiaPay : commande annulable sans réponse | pay.jumia.ma | CONFIRMÉ | « votre commande peut être annulé » ; page sans date. |

## À retirer

1. **CMI comme voie pour encaisser** (T6 n°16 et 17 ; T5 n°33 ; thème T6 « CMI : pièces d'affiliation et liens de paiement »).
   Communiqué conjoint Conseil de la concurrence et Bank Al-Maghrib, Rabat, 10/07/2026 : cessation de l'activité d'acquisition du CMI,
   plus de démarchage de nouveaux commerçants depuis le 01/11/2024, contrats à céder avant le 31/01/2026 (privés) et le 30/04/2026 (publics).
   Une exigence sur la carte doit viser « l'établissement de paiement choisi », pas le CMI. Achèvement effectif de la cession non vérifié.
2. **Les tarifs CMI et PayZone du blog Kolonell** : sans source.
3. **L'arrêté 3-14** tant qu'il n'est pas lu.

## À reformuler

1. **Art. 32 de la loi 31-08** (T5 thème N5, point 20, contre-argument « l'art. 32 demande un moyen de suivi, quel qu'il soit ») :
   « En vente à distance, le consommateur doit pouvoir suivre sa demande sans frais en plus. » Il ne vaut pas pour la vente conclue chez le client.
   La résiliation pour retard (art. 12 à 14), elle, est générale au-dessus de 3 000 DH.
2. **Démarchage** (T5 thème N4) : « Vente proposée à un consommateur à son domicile, sa résidence ou son travail, même à sa demande : contrat signé et daté
   de sa main, formulaire détachable, 7 jours dès la commande, et pendant ce délai ni paiement, ni engagement, ni prestation. Hors champ : achat
   professionnel (ferme, société), exceptions de l'art. 46. Par téléphone : art. 51, engagé par sa signature, sans le délai de l'art. 49. »
3. **Conséquence à porter à la synthèse (à trancher par un juriste)** : pour un particulier vendu chez lui, la signature au doigt et la demande
   d'acompte (« RIB » et « J'ai effectué le virement » sur la page de proposition, POR-R32, POR-R19) heurtent la lettre des art. 47 et 50.
   Si la vente se conclut sans présence des deux parties, c'est l'autre régime (distance : art. 29, 32, 36 à 40), dont les 7 jours et ses exceptions.
4. **Consommateur** : ajouter « biens destinés à son usage personnel ou familial ».
5. **Signature simple (43-20)** : procédé fiable d'identification électronique, lien avec le document, ET expression du consentement.
6. **Arrhes** : la retenue peut s'accompagner d'une restitution après dommages fixés par le tribunal (art. 290).
7. **Abonnement** (art. 7) : ne pas l'étendre d'office à un contrat d'entretien.
8. **WhatsApp** : « 250 numéros distincts par 24 h, hors fenêtre de service » ; « 1 000 messages de service gratuits par mois et par numéro, pas les
   utilitaires » ; prix issus de tiers et de la presse, grille Meta non lue.
9. **SMS** : « environ dix fois » ne compare qu'à la route internationale de Twilio ; les vendeurs marocains affichent des prix bien plus bas.
10. **Enedis** : procédure de raccordement de consommation (production simultanée comprise), pas « la procédure solaire ».
11. **Openreach**, ligne « la référence Openreach ne sert pas » : non retrouvée (la page renvoie seulement vers le fournisseur d'accès).
12. **Frais de carte** : « interdit de les répercuter (BAM, cité par deux titres) » ; cela ne dit rien des 1 % Fatourati sur les factures ONEE.

## Limites

- Sites qui ont refusé pendant ce recontrôle (non relancés) : bkam.ma (403, deux PDF), telquel.ma (403). Le communiqué conjoint a été lu chez le Conseil de la concurrence.
- Hors PDF, les pages ont été lues par WebFetch : un petit modèle en rend des extraits. Une absence dans l'extrait n'est pas une absence sur la page.
- Lois : les textes d'application des art. 3 et 47 autres que le décret (arrêtés) n'ont pas été lus ; modifications postérieures au 21/12/2020 de la 31-08 non cherchées au-delà.
  Aucune jurisprudence ni doctrine sur le solaire. La loi 53-05, à laquelle renvoie l'art. 27, n'a pas été lue.
- Vu dans le décret 2-12-503 et absent des trois tours (à ajouter si la synthèse parle de documents remis) : art. 23, mode d'emploi et manuel du consommateur
  au moins en arabe ; art. 24, mentions de l'écrit de garantie ; art. 25, mentions des factures au consommateur.
- Non rouverts : tous les autres points DÉJÀ VU, les « résumés » et les tableaux « à garder / à éviter » sauf ce qui est dit ci-dessus.
- Recherches web : 2 sur 10.
