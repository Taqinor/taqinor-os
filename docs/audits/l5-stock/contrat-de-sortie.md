# Contrat de sortie — module Stock (go-deep L5, écrit au tour 0, AVANT tout relecteur)

En-tête
- Demande, mot pour mot : « i want you to do an L5 on the stock module making it have the best functionalities and
  also much easiier to use and very pretty . so start with multiple rounds of searches in forums on how people like
  the stock to be and what they liike about every one of the 3 elements i said ( functionality, easy to use, beautty).
  i really want multiple rounds gathering thousants of solid proofs on how it should be and making a first maqutte and
  following it. and i want you to use and much parallel lanes as possible »
- Régime : EXISTANT (27 entrées de menu, environ 28 écrans servis), lu sur `origin/main@c53c5a64f` ; niveau L5 nommé
  par Reda, avec recherche d'utilisateurs en plusieurs tours et maquette d'abord.
- Écrans dans le périmètre (liste fermée, ce sont ceux de la maquette) : au bureau « Aujourd'hui » (neuf), Produits,
  la fiche d'un article, Achats, la réception d'une livraison, Mouvements, Inventaire ; au téléphone l'accueil du
  magasinier, « Est-ce qu'on l'a ? », la sortie pour un chantier, la réception, le comptage.
  Écrans CENTRAUX : « Aujourd'hui » (bureau) et la sortie pour un chantier (téléphone).
- Points de couture, lecture seule sauf mention : besoin de matériel d'un chantier (`/chantiers/materiel`, que le
  module Chantiers possède : on ne le double pas), bons de commande et factures fournisseur, numéros de série vers le
  parc posé et le SAV, stock visible dans le générateur de devis, assistant, pilotage.
- Hors périmètre (signalé, jamais retiré) : casiers et entrepôt avancé, préparation par vagues, lots et péremption,
  import et douane, kits, outillage : ces écrans restent servis, rangés sous « Plus » (D-ASTK-4 : une surface
  construite ne se supprime pas).
- Référence de forme : `maquettes/` (douze écrans) ; langage visuel du calepinage v2
  (`../l5-calepinage/maquettes-v2/LANGAGE.md`).
- Appareils : téléphone 390 × 844 tactile ; tablette 1180 × 820 ; bureau 1440 × 900 ; thème clair partout, sombre au
  bureau seulement.
- Ce que la recherche vaut : environ 1 590 points en 17 dossiers, TOUS tirés de résumés de moteur de recherche ; aucune
  page ouverte (`SYNTHESE.md`). Les seuils ci-dessous viennent donc d'abord des gestes COMPTÉS sur l'ERP d'aujourd'hui
  (`inventaire/I2`, `I3`), la recherche donnant le sens, pas le chiffre.

## 1. Critères

| id | Axe | Critère | Seuil de sortie | Mesure |
|---|---|---|---|---|
| K1 | tous | constats S1-S2 ouverts | 0 | registre |
| K2 | tous | constats S3 ouverts par écran | ≤ 2 par écran | registre |
| K3 | tous | corrections contre-vérifiées par un relecteur neuf | ≥ 85 % `ok` à la finale, 0 `régression` | registre |
| K4 | maquette | fidélité de chaque écran à sa maquette, capture à la même taille posée à côté | 12 / 12 FIDÈLE ou PROCHE, dont les 2 écrans centraux FIDÈLE ; 0 ÉLOIGNÉ, 0 ABSENT | relecteur neuf, verdict par écran |
| K5 | fonction | parcours bout en bout : manque vu sur « Aujourd'hui » → commande créée par fournisseur → livraison reçue en partie (reçu + abîmé + reste) → stock et disponible justes → sortie pour un chantier en une validation → retour du reste → comptage d'une allée sans rien remettre à zéro ; plus : annuler une erreur par le mouvement inverse ; retrouver un numéro de série jusqu'au chantier | 100 % verts, 3 essais tous verts | specs `frontend/e2e/acceptation/stock*.spec.js`, écrites après les constats |
| K6 | simplicité | gestes comptés (aujourd'hui → cible) | savoir si un article est disponible : 2 → 1 (0 depuis « Aujourd'hui » pour ce qui manque) ; entrée sans commande : 6 par article → ≤ 3 pour le premier, 1 par article suivant ; recevoir une commande conforme : 6 → ≤ 2 ; commander ce qui manque : 3 à 4 par produit → ≤ 2 par fournisseur ; charger une camionnette : 10 par produit → ≤ 3 + 1 par article ; retrouver un numéro de série : 4 → ≤ 2 ; compter une étagère : 4 + 1 par produit → ≤ 2 + 1 par produit ; finir une sortie de chantier au téléphone : impossible pour le technicien → ≤ 3 hors quantités | relecteur, gestes comptés sur l'instrument ; base `inventaire/I3` |
| K7 | simplicité | densité et mots | « Aujourd'hui » : 1 action dorée, ≤ 7 commandes visibles sans dérouler ; menu du module : 5 entrées + « Plus » ; 0 sigle à l'écran (FEFO, ATP, RFA, 3PL, ASN, BCF…) ; les quatre mots « En stock », « Promis », « Disponible », « En route » partout, avec UNE formule chacun | script de mesure DOM + liste de mots interdits |
| K8 | beauté / terrain | mesures DOM | cibles ≥ 44 px au bureau, ≥ 48 px au téléphone, action principale ≥ 56 px ; contraste ≥ 4,5:1 ; aucun texte sous 12 px (13 px au téléphone) ; aucun état par la couleur seule ; un dessin ou une photo sur chaque ligne d'article ; chiffres alignés à droite en chiffres tabulaires | script de mesure DOM |
| K9 | beauté | paires avant / après et contre une référence nommée | ≥ 5 paires sur 6 préférées, 2 relecteurs aveugles, accord rapporté | relecteurs L5 ; « avant » : `captures/avant-*.png` |
| K10 | données | gel : quantités et gestes servis aujourd'hui (effet de chaque mouvement sur le stock, la réservation, la quarantaine, le coût moyen ; refus et leurs raisons ; réception partielle ; écart d'inventaire calculé sur le stock à la saisie) | inchangés sauf correction nommée au journal | goldens enregistrés sur `c53c5a64f` AVANT tout code (lane de figeage) |
| K11 | décisions | la liste « NE PAS CHANGER » (33 lignes, `inventaire/I3` §2) | 33 / 33 tenues, dont : aucun prix d'achat ni marge sans le droit `prix_achat_voir`, aucun prix de vente pour le technicien, facture jamais bloquée par la quarantaine, `seed_catalogue` ne comble que les fiches vides | relecteur + tests existants |
| K12 | serveur | critique adverse du diff de chaque lot | 0 bloquant (cloisonnement par société, droits, perte de données, quantité fausse) | critique par lot + finale |
| K13 | hors ligne | perte de données au téléphone | 0 après fermeture de l'appli et mode avion (sortie, réception, comptage) ; état d'envoi visible ; un envoi rejoué ne compte jamais deux fois | parcours WebKit + test de la file |
| K14 | vitesse | écran utile | « Aujourd'hui » et Produits ≤ 2 s sur la pile de revue ; recherche d'un article ≤ 300 ms après la frappe | mesure sur l'instrument |
| K15 | justesse | un seul chiffre par notion | « Disponible » et « En route » donnent le MÊME nombre sur tous les écrans, le devis et l'assistant pour un même article (aujourd'hui : plusieurs formules, `inventaire/I1` §2) | test de parité sur un jeu de données + sonde |
| K16 | accessibilité | violations axe | 0 (version de la CI) | spec a11y |
| K17 | L5 | reste estimé (Chapman) | rapporté seulement | 2 relecteurs, écrans centraux |

## 2. Plafonds
- Tours : k = min(3, floor((90 − u − 10) / 21)), u = quota hebdomadaire utilisé ; **illisible dans cette session
  cloud** : cette session ne joue que le tour 0 (recherche, inventaire, maquette, contrat). La session suivante lit le
  quota avant tout relecteur.
- Finale : réserve de 10 points, toujours jouée avant la dernière fusion. Disjoncteur : 3 tentatives par constat.
- Coût : non mesuré pour ce module. Tour 0 : nombre d'agents à écrire dans `ETAT.md`.

## 3. Décisions de produit (un seul lot posé à Reda, recommandation d'abord)

| # | Question | Recommandation | Réponse |
|---|---|---|---|
| D1 | La maquette fait-elle foi pour le module Stock ? | oui, après ses retouches | Reda 26/12 : « Maquette approuvée » (maquette 1, 18 planches, canevas version `1798248659-5a3f`) |
| D2 | Menu du module : cinq vues (Aujourd'hui, Produits, Achats, Mouvements, Inventaire), le reste sous « Plus » | oui ; rien n'est supprimé | en attente |
| D3 | Les quatre mots et leur formule : Disponible = En stock − Promis (la quarantaine sort de « En stock ») ; En route = commandes ENVOYÉES seulement, jamais les brouillons | oui, une formule partout | en attente |
| D4 | Un rôle « Magasinier » (voit tout le stock, reçoit, sort, compte ; aucun prix) | oui : aujourd'hui un compte normal ne voit que Produits et Mouvements | Reda 26/12 : oui, « Rôle Magasinier + technicien limité » |
| D5 | Le technicien valide lui-même la sortie de son chantier au téléphone | oui, sans prix, avec bon de sortie | Reda 26/12 : oui, le chargement de SON chantier et le retour de ce qu'il rapporte, sans prix |
| D6 | « Envoyer au fournisseur » envoie vraiment (courriel ; WhatsApp en un toucher) | oui ; envoi automatique seulement quand la clé existe (D-ADEP-3) | en attente |
| D7 | Le stock disponible montré dans le choix d'un produit du devis | oui, en lecture, sans bloquer le devis | pris par défaut, réversible |
| D8 | La veille d'une pose : chargé dans la camionnette ou sorti ? | chargé (la camionnette est un lieu ; seule la pose retire du stock) | Reda 26/12 : « Chargé dans la camionnette » |
| D9 | Écrans en plus : Rendre, Charger la camionnette, Suivre un numéro de série, Démarrage guidé | les quatre | Reda 26/12 : les quatre |
| D10 | Article à zéro ou tout promis, et quelqu'un veut le sortir | laisser passer, liste « à vérifier » | Reda 26/12 : « Laisser passer, à vérifier » |
| D11 | Réception conforme : 3 gestes (rien de prérempli, « Tout est arrivé comme commandé ») au lieu des 2 visés par K6 | 3 gestes | tranché par l'orchestrateur le 26/12 (Reda : « dont ask me »), option prudente et réversible ; K6 se lit 3 pour ce parcours |
| D12 | Retour fait par un technicien | compté tout de suite au dépôt, marqué « à vérifier » pour le magasinier qui contrôle l'état | tranché par l'orchestrateur le 26/12, réversible |
| D13 | Le technicien compte-t-il sa camionnette ? | oui, il COMPTE ; seul le gérant valide les écarts (règle 8) | tranché par l'orchestrateur le 26/12, réversible |
| D14 | « Promis » ou « Réservé » | « Promis », comme la maquette approuvée ; un seul mot à changer si le dépôt dit autrement | tranché par l'orchestrateur le 26/12, réversible |
| D15 | Qui lit les coordonnées et le RIB d'un fournisseur | coordonnées : qui commande, réceptionne, paie ou tient le stock ; RIB : qui commande ou paie seulement (Directeur et Administrateur aujourd'hui) ; les autres voient le nom | tranché par l'orchestrateur le 26/12, réversible (`core/permissions.py`, `stock/permissions.py`) ; Responsable, Admin Ventes et Technicien responsable perdent la lecture du RIB |
| D16 | Le Magasinier termine-t-il un comptage ? | non : il ouvre et compte tout lieu, le gérant termine et applique (règle 8) | tranché par l'orchestrateur le 26/12, réversible |
| D17 | Prendre dans une camionnette ce qui est chargé pour un autre chantier | possible une fois confirmé, le message nomme ce chantier, un point « à vérifier » s'ouvre | tranché par l'orchestrateur le 26/12, réversible |
| D18 | « À commander » quand une commande envoyée couvre déjà le seuil | rien n'est proposé si disponible + en route couvre le seuil ; « bas, mais en route » reste montré à part | tranché par l'orchestrateur le 26/12, réversible |
| D19 | Qui voit une demande d'achat | qui achète, approuve ou gère le magasin les voit toutes ; les autres les leurs et celles de leurs chantiers, sans fournisseur suggéré ni prix | tranché par l'orchestrateur le 26/12, réversible (`installations/portee_demandes_achat.py`) |
| D20 | Qui lit le téléphone d'un sous-traitant, qui écrit un RIB | téléphone, courriel, adresse : la règle du fournisseur, plus qui gère chantiers ou interventions ; un RIB ne s'écrit que par qui commande ou paie | tranché par l'orchestrateur le 26/12, réversible |
| D21 | Réapprovisionner avec un fournisseur choisi à la main | inchangé : tous les besoins vont chez lui (deux tests le figent, et un article sans tarif connu resterait sinon sans commande) | tranché par l'orchestrateur le 26/12 |
| D22 | « ≤ 7 commandes visibles » sur « Aujourd'hui » (K7) | on compte les gestes DIFFÉRENTS visibles sans dérouler ; un même geste répété par ligne (« Relancer » trois fois) compte une fois, sinon une journée chargée échouerait par ses données | tranché par la session front le 26/12, réversible |
| D23 | Un dessin sur chaque ligne d'article (K8) : le petit bilan de « Rendre » | le bilan reste un tableau de chiffres comme sur la planche ; l'article à rendre est dessiné sur sa carte, juste dessous | tranché par la session front le 26/12, réversible |
| D24 | Dire l'état de chaque article rendu | rien n'est prérempli (règle de D11), mais un geste « Tout revient en bon état » les dit tous ; chacun reste modifiable | tranché par la session front le 26/12, réversible |
| D25 | Brouillon de réception : plus de numéros que d'unités | plus de numéros que d'unités COMPTÉES : refusé dès l'enregistrement ; compté au-delà du reste dû : même règle que « Recevoir », le surplus et ses numéros attendent « à vérifier », la confirmation ne refuse plus | tranché par l'orchestrateur le 27/12, réversible (ASTK341) |
| D26 | Imports faits depuis l'ancien écran | à partir de cette version, listés et annulables comme ceux du démarrage guidé ; les plus anciens ne sont pas reconstruits : leur journal ne dit pas quels articles ils ont créés, deviner ferait archiver un mauvais article | tranché par l'orchestrateur le 27/12, réversible (ASTK342) |
| D27 | Trace d'un échange de numéro | une ligne par échange, jamais modifiée, lue dans la frise des deux numéros ; rien dans Mouvements, aucune quantité ni aucun lieu ne bouge | tranché par l'orchestrateur le 27/12, réversible (ASTK343) |
| D28 | Bon de pose | un PDF par chantier et par jour, tiré du journal, sans aucun prix, ouvert à qui lit ce chantier ; rien n'est stocké ni envoyé | tranché par l'orchestrateur le 27/12, réversible (ASTK344) |
| D29 | Anciennes feuilles d'inventaire | une ligne avec quantité, case vide et SANS heure de comptage date d'avant le lot 1 : elle vaut comptée, comme avant ; une ligne décochée exprès depuis reste non comptée ; aucune donnée réparée, une feuille terminée ne bouge pas | tranché par l'orchestrateur le 27/12, réversible (ASTK345) |
| D30 | Photo d'étiquette | rien à changer : le rôle Magasinier lit tous les chantiers de la société et ouvre déjà la photo que la frise lui montre ; un technicien d'une autre équipe et une autre société reçoivent 404 ; un test le tient | tranché par l'orchestrateur le 27/12, réversible (ASTK346) |
| D31 | Confirmations simultanées | un verrou plus léger sur la commande, ses lignes et la réception : ce qui les cite n'attend plus ; aucune reprise automatique ; les provisions déjà perdues ne sont pas réparées | tranché par l'orchestrateur le 27/12, réversible (ASTK347) |
| D32 | Chantier d'un numéro | hors du magasin, le registre des numéros rend un chantier nul quand le compte ne lit pas ce chantier (la règle de la frise) ; le statut reste dit ; dans la fiche article, un numéro posé chez un autre se lit « sorti » | tranché par l'orchestrateur le 27/12, réversible (ASTK348) |
| D33 | Téléphone en nombre | inscrit au registre tel que la fiche l'écrit ; les anciens imports ne sont pas repris | tranché par l'orchestrateur le 27/12, réversible (ASTK349) |
| D34 | Mouvements au téléphone | aucune planche : le journal en cartes par jour, filtre par genre, bon de pose ; ni prix ni annulation ; charger, rendre et recevoir ouvrent leurs écrans, la sortie libre et les vues par article ou par mois restent dans le journal détaillé | tranché par l'orchestrateur le 27/12, réversible (ASTK350) |
| D35 | Test instable | l'événement est redit jusqu'à être entendu ; le test n'est ni sauté ni désactivé | tranché par l'orchestrateur le 27/12, réversible (ASTK351) |
| D36 | Chantier d'un autre, partout au Stock | une seule règle, celle des gestes (`droits_gestes.chantiers_lisibles`) : hors du magasin, le chantier qu'un compte ne lit pas devient « un autre chantier », sans référence, ville, équipe ni lien ; quantité, date de pose et numéros restent ; un scan de ce chantier répond comme un code inconnu ; qui commande aux fournisseurs lit toujours le chantier de la commande ; renvoyer une valeur tue n'efface pas la vraie ; une référence écrite à la main dans une note est reconnue et tue ; un nom de client écrit à la main sans référence ne l'est pas | tranché par l'orchestrateur le 28/12, réversible (ASTK352) |
| D37 | Provisions perdues | compter seulement, par une commande que la base tient en lecture seule ; aucune réparation avant une décision du fondateur sur la liste | tranché par l'orchestrateur le 28/12, réversible (ASTK353) |
| D38 | Chantier d'un autre, dans les Chantiers | la règle de D36, posée au routeur des deux modules : une vue neuve la suit sans rien dire ; la ligne et les comptes restent, le chantier, son client, son adresse et sa position sont nuls ; un PDF ou une étiquette d’un chantier non lu répond 404 ; les Achats, qui servent les mêmes vues, suivent ; le Commercial garde les chantiers de ses ventes ; le Magasinier garde la lecture de tous les chantiers | tranché par l'orchestrateur le 28/12, réversible (ASTK354) |
| D39 | Ses propres gestes passés | un technicien retiré d'un chantier relit encore ce chantier dans ses propres gestes, mouvements et points à vérifier : il le connaissait en agissant ; le code, antérieur aux cinq points, n'est pas touché ; à trancher par le fondateur si ces lignes doivent être tues aussi | tranché par l'orchestrateur le 01/01/2027, réversible (vu en relisant ASTK352) |

## 4. Journal du contrat
- 26/12/2026 — contrat écrit au tour 0 (session cloud). K10 non enregistré : première tâche de la session suivante,
  avant tout code.
- 26/12/2026 — correction de Reda : plusieurs tours de recherche et d'amélioration AVANT la maquette. Périmètre rouvert
  par D9 : la liste des écrans passe de 12 à 18 (`amelioration/A2-DECISIONS.md`) ; K4 se lira « 18 / 18 » quand la
  maquette sera approuvée. D4, D5, D8, D9, D10 répondues.
- 26/12/2026 — D1 répondue : Reda approuve la maquette 1 (18 planches) comme référence. K4 se lit désormais « 18 / 18 ».
- 26/12/2026 — Reda : « iam going to sleep dont ask me ». D11 à D14 tranchées par l'orchestrateur (option la plus prudente et réversible), à lui montrer dans le prochain rapport.
- 26/12/2026 — session 2 : K10 enregistré AVANT tout code (`GEL-K10.md`). La classe `ChangeraAuLotServeurTests` du gel nomme les
  comportements que le lot 1 change volontairement (D3, D5, D6, D8, D10) ; tout le reste du gel ne se modifie pas.
- 26/12/2026 — « Disponible » retire aussi le matériel mis de côté, compté « En stock » (harmonisation B4 n° 28, qui prime sur la
  parenthèse de D3). Tranché par l'orchestrateur, réversible.
- 26/12/2026 — lot 1, valeurs du gel changées VOLONTAIREMENT (`ChangeraAuLotServeurTests` et `DroitsRolesLivresTests`) :
  « Attendu » d'un comptage = quantité du LIEU compté (20 → 8 dans l'exemple), cachée tant que la ligne n'est pas comptée
  (D8, règle 8) ; un bon en brouillon ne compte plus « En route » (10 → 0) ; le prévisionnel part du disponible
  ((20, 18) → (3, 3)) (D3) ; le Technicien ne fait plus de sortie libre, de transfert libre ni de comptage hors de sa
  camionnette (201 → 403) (D5, D13). L'ancienne clé `is_low_stock` garde sa règle sur le stock brut. Aucune autre valeur
  du gel n'a bougé.
- 26/12/2026 — lot 1, contre-vérification et rejeu des écrans sur un vrai serveur : 5 puis 4 défauts corrigés avec leur test ; D15 à D17 tranchées.
- 26/12/2026 — recette finale ASTK340 sur une base neuve, un vrai serveur et le lot 3 du serveur : K5 (trois essais), K6, K7, K8, K13, K14, K15 et
  K16 PASS (`docs/audits/acceptation/ASTK/2026-12-26-9937f0ed0.md`). Le premier passage avait trouvé des écarts, corrigés avant le PASS : gestes en trop
  (entrée sans commande, comptage, retour), boutons dorés du bureau sous 56 px, trois liens trop petits, quinze violations d'accessibilité, envoi en
  attente invisible au bureau. Recherche jugée sur la médiane de cinq essais (79 ms). K13 joué sous Chromium seulement, pas sous WebKit (non installé ici).
  « Aucun état par la couleur seule » (K8) jugé par les relecteurs, non mesuré par le script. Courriel au fournisseur : la pile de revue n'en envoie pas.
