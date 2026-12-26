# Amélioration, tour 1 : Achats, Reception (bureau), TelReception (téléphone)

Écrit le 26/12/2026. Matière : les trois captures et leurs sources, la recherche R1 à R25, les inventaires I1 à I3, les images
« avant », et une lecture du code pour les points marqués « code lu ». Tous les points sont des résumés de moteur de recherche,
pas des citations vérifiées. « Avis » = mon avis, sans point à l'appui. « Aujourd'hui » = l'ERP actuel.
État serveur : **existe**, **partiel**, **à construire**. Les textes entre guillemets qui ne sont pas dans le brouillon (heures, dates, prix, noms)
sont des exemples de forme, pas des données. Aucun test n'a été lancé.

La relecture `../maquettes/RELECTURE-1.md` est citée, pas refaite : constats 4, 5, 6 (Achats), 8 et 10 (Reception), 16 et 17
(TelReception). Les additions et multiplications des trois écrans y sont justes.

En une phrase : le brouillon est beau et court, mais il raconte une livraison presque parfaite. Il faut y ajouter ce qui arrive
vraiment : le camion en avance ou en retard, le courriel jamais reçu, la deuxième livraison, le trop reçu, et ce que le
fournisseur doit encore pour les panneaux cassés.

---

## 1. Achats

### 1.1 Ce que la recherche confirme
- Une proposition de commande déjà prête, groupée par fournisseur, que l'on relit avant d'envoyer : R11-16, R11-83, R11-86 ; relecture : R11-2, R11-5, R19-89.
- Montrer pourquoi on propose (disponible, seuil, promis, en route) à côté de la quantité : R11-58, R11-102, R7-8, R23-22.
- Pouvoir changer la quantité proposée : R11-2, R11-9, R19-89.
- Déduire ce qui est déjà en route, pour ne pas commander deux fois : R11-84, R11-85, R11-99 ; compter ce qui est promis : R11-101.
- Le retard visible, en rouge, avec le nombre de jours et le bouton pour relancer : R19-39, R19-44, R19-49, R16-40.
- Envoyer le bon depuis l'outil, pas seulement en faire un fichier : R7-11, R19-60.
- Le délai réel et la ponctualité du fournisseur, pas seulement le délai promis : R19-42, R19-47.
- Les factures à payer près des commandes : R11-28 (échéances manquées faute d'alerte), R23-50.

### 1.2 Ce qui MANQUE
| N° | Quoi | Où sur l'écran | Points | Serveur |
|---|---|---|---|---|
| A1 | « Recevoir » sur TOUTE commande envoyée. Il n'est que sur CF-0031 ; un camion de Pompes du Sud (en retard) ou de Métal Toiture (en avance) ne peut pas être reçu d'ici | bas de chaque carte « En route » | R19-02, R11-94 ; avis pour l'emplacement | existe (toute commande envoyée se reçoit, code lu) |
| A2 | La preuve d'envoi : « Envoyée le 22 à 10 h 12, par courriel, par Reda », et en rouge « Pas partie » si l'envoi échoue | sous la frise | R19-55, R19-56, R19-57, R19-58 | partiel : le courriel raté laisse la commande en brouillon et le dit, et le journal garde le canal ; la date d'envoi sur la commande est à construire (tâche ACHT1960) |
| A3 | Distinguer « pas encore confirmée » de « en retard », et le geste « Il a confirmé, pour le… » | carte CF-0033, à droite de la date | R19-49 | existe (date confirmée et numéro de confirmation) ; bouton absent du brouillon |
| A4 | La dernière relance : « Relancé hier par WhatsApp, 2e fois » | à côté de « Relancer » | R19-49, R19-53 (garder la trace des échanges) | partiel : un compteur existe ; date et canal à construire |
| A5 | « Pas cette fois » pour retirer une ligne, et « Ne plus proposer cet article » | au bout de chaque ligne | R19-89, R19-92, R21-56, R21-62 | à construire, sauf changer le seuil |
| A6 | L'explication de l'arrondi : le câble demande 440 m, l'écran propose 500 m sans le dire | sous la quantité : « besoin 440 m, arrondi à 500 m » | R19-86, R19-87, R19-88, R19-90 | partiel : conditionnements et paliers de prix existent, l'arrondi dans la proposition est à construire |
| A7 | Le minimum de commande du fournisseur : « il manque 550 DH pour… » (exemple de forme, pas une donnée) | sur la ligne du total | R19-50 | à construire (aucun minimum en valeur trouvé) |
| A8 | Le choix d'un autre fournisseur sur une ligne | menu de la ligne | R19-93 | partiel : le serveur prend d'office le prix le MOINS CHER, pas le fournisseur habituel (code lu) |
| A9 | Le dernier prix payé et l'écart : « 620 DH, dernière fois 598 » | sous la quantité, droit au prix seulement | R19-69, R19-71 | existe (historique des prix) |
| A10 | Les brouillons, rangés à part. « Garder en brouillon » n'a aucune destination sur l'écran | bande fine « 1 brouillon » sous « À commander » | R9-99, R11-99, R11-100 | existe, mais voir 1.3 |
| A11 | L'état « Reçue en partie, 1 encore attendu », rond à moitié plein | 4e point de la frise | R19-06, R19-07, R6-70 | partiel : quantités par ligne connues, pas d'état dédié |
| A12 | « Ne plus attendre le reste » pour fermer une commande incomplète | menu de la carte | R19-07, R19-15, R19-17, R15-79 | à construire : on ne peut qu'annuler la commande |
| A13 | L'échéance des factures : « la plus proche : mardi 29 » | carte des factures | R11-28, R23-50 | existe (échéance sur la facture) |
| A14 | Le rappel AVANT la date prévue, proposé et jamais envoyé seul | carte « En route », à deux jours de la date | R19-40, R19-41, R19-43 | à construire (la relance actuelle ne vise que le retard) |

### 1.3 Ce qui est EN TROP ou risqué
- **« Créer et envoyer » promet trop.** Pour WhatsApp, le serveur prépare un message et ouvre l'application ; c'est la personne
  qui appuie sur Envoyer, et la commande est déjà marquée « envoyée » (code lu). La phrase « Envoi par courriel et WhatsApp » est
  donc fausse pour la moitié. Les points R19-63 à R19-65 disent aussi que WhatsApp laisse peu de trace, et R19-68 que des
  fournisseurs ne lisent pas leurs courriels : un seul canal par fournisseur, choisi, et visible.
- **Un seul appui engage 10 450 DH chez un tiers, sans relecture.** Les points demandent de relire avant l'envoi et n'ont pas assez
  confiance pour laisser l'outil commander seul (R11-2, R11-5, R19-89). La décision « Envoyer au fournisseur envoie vraiment » est
  encore en attente : prévoir un aperçu court avant le départ.
- **« En route » n'a pas le même sens partout.** Le serveur compte aussi les BROUILLONS dans « en commande » (code lu), alors que la
  décision du module dit « commandes envoyées seulement ». Si on garde Électro Casa en brouillon, le besoin disparaît de « À
  commander » sans que rien ne soit parti. L'écran doit alors montrer « déjà en brouillon ».
- **Le délai est écrit deux fois** (carte de gauche et colonne de droite). La colonne « Fournisseurs » prend 320 points de large pour quatre
  lignes, sans geste. Aucun point trouvé ne réclame un classement permanent ici. Les points veulent bien la ponctualité
  par fournisseur (R19-42, R19-47) ; la montrer au moment de choisir à qui commander est mon avis.
- **« 4 livraisons sur 10 à l'heure »** suppose dix livraisons connues. Avec deux livraisons, écrire « 2 livraisons, trop peu pour juger » (avis).
- **Les prix d'achat** : la mention « visibles par vous seulement » manque (constat 4). Sans le droit, le serveur RETIRE le prix :
  l'écran ne doit ni afficher 0 ni recalculer (liste « ne pas changer » n°6). Les totaux doivent venir du serveur.
- **La proposition est réservée à l'administrateur** aujourd'hui (I1). Un responsable qui a le droit de commander verrait une colonne vide.
- **« Préparer la commande »** mène à un écran qui n'est pas dessiné. Ne pas l'appeler autrement que l'action de l'autre carte si
  le geste est le même.
- Rappels : coffret annoncé « commandé aujourd'hui » dans Main (constat 5) ; menu « Plus » sans page (constat 6).

### 1.4 Facilité
| Parcours | Aujourd'hui | Brouillon | Cible | Pour y arriver |
|---|---|---|---|---|
| Commander ce qui manque, un fournisseur | 3 à 4 par article, sans envoi réel | 2 pour deux articles (Achats, Créer et envoyer) | 2 au plus par fournisseur | un aperçu ajoute 1 geste : le compenser en ouvrant la commande depuis « Aujourd'hui » |
| Relancer un retard | non compté dans I3 | 2 (Achats, Relancer) | avis : 2 | message déjà écrit, un seul canal |
| Recevoir une commande pas prévue aujourd'hui | 6 (menu, nouvelle réception, choisir le bon, tout recevoir, confirmer) | impossible depuis cet écran | 2 | manque A1 |

Cas limites non traités par le brouillon :
- Quantité à 0 : le bouton « moins » jusqu'à 0 doit griser la ligne et la sortir du total ; dernière ligne à 0, bouton doré éteint.
- Article sans fournisseur ou sans prix : une carte « Sans fournisseur » avec « Choisir ». Une proposition absente
  passe pour une panne (R19-94).
- Fournisseur sans courriel ni numéro : le serveur refuse avec un message clair (code lu). Le dire sur la carte AVANT le geste.
- Commande soumise à approbation : le serveur bloque l'envoi ; le bouton doit devenir « Demander l'accord ».
- Deux personnes envoient la même proposition : le serveur protège d'un double envoi ; montrer « Déjà créée par Sara à 08:41 » (nom d'exemple).
- Annuler : l'annulation demande un motif et elle est refusée si la commande est facturée ou reçue. Après l'envoi, un simple
  « Annuler » de quelques secondes doit retenir le départ, pas rappeler un courriel parti (avis ; manque d'annulation : R2-50).
- Une alerte s'éteint quand la commande est envoyée, sans geste de plus : R21-67.
- Rien à commander : une phrase sobre (« Rien à commander. Prochaine livraison : aujourd'hui, Atlas Solaire »), R22-070.

### 1.5 Beauté
Déjà bon, ne pas toucher :
- Un dessin par article, reconnaissable avant de lire : R9-4, R22-060, R22-061.
- Le grand total en chiffres forts, un seul bouton doré, le retard avec couleur, triangle et mots : R22-046, R22-048, R19-44.
- Les quatre points de la frise : bien mieux que l'écran actuel, où « Reçu » et « Brouillon » ont le même gris (image « avant », R9-99).

À améliorer :
- Les explications des lignes se lisent mal : quatre nombres dans une phrase grise de petite taille, coupée différemment à chaque ligne.
  En faire quatre petites colonnes alignées, chiffres à droite et de même largeur : R9-81, R13-18, R22-031, R22-032 ; gris sur gris : R9-83.
- La frise répète trois fois les mêmes quatre mots, dont trois ne servent pas. Garder les quatre points, n'écrire que l'état
  présent et le prochain : R13-54, R22-110.
- Colonne « Fournisseurs » très aérée à côté de deux colonnes pleines : R9-78, R13-71. La réduire et rendre la place à « En route ».
- Les trois barres verte, dorée, rouge donnent à un fournisseur la couleur d'une alerte. Garder le rouge pour le retard à traiter :
  R13-57 (un état, une couleur). Le doré est aussi la couleur du bouton : autre raison de le retirer des barres (avis).
- Le bon envoyé doit être beau aussi, et porter la référence du fournisseur : R11-64, R6-54, R19-66. Son aperçu fait partie du dessin.

---

## 2. Reception (bureau)

### 2.1 Ce que la recherche confirme
- « Tout est arrivé » en un geste, puis corriger seulement l'écart : R19-04, R19-05.
- La réception partielle laisse la commande ouverte pour le reste : R11-94, R19-02, R19-10, R7-1, R7-3, R15-77. La synthèse compte
  28 points d'appui (`../SYNTHESE.md` F8) ; la casse contrôlée à la livraison en compte 15 (F15).
- Compter à part le bon et l'abîmé ; l'abîmé n'entre pas dans le disponible : R7-30, R24-07 (la règle sur le disponible est un avis).
- Joindre des photos du dommage au moment de la réception : R19-21, R12-72, R16-31, R24-65.
- Le numéro de série scanné OU saisi à la main : R24-14, R24-15.
- Montrer ce que la réception change avant de valider, et où ranger : R6-73 pour le reste à recevoir ; le reste est un avis favorable.
- Imprimer les étiquettes depuis ce qui est vraiment reçu : R7-15, R7-16.

### 2.2 Ce qui MANQUE
| N° | Quoi | Où sur l'écran | Points | Serveur |
|---|---|---|---|---|
| B1 | La colonne « Déjà reçu ». À la 2e livraison du Deye (1 déjà là), le compte « commandé = reçu + abîmé + reste » devient faux | entre « Commandé » et « Reçu » | R7-3, R6-73, R7-18 | existe (quantité reçue par ligne) |
| B2 | Le trop reçu. Aujourd'hui, si on tape 80 pour 72, le serveur accepte puis n'entre que 72, SANS message (code lu) : 8 panneaux sont au dépôt et nulle part à l'écran | message sous la ligne : « 8 en trop : les garder ou les rendre ? » | R19-08 (veut un blocage ou un avertissement) | partiel : plafonne en silence ; la réponse est à construire |
| B3 | L'article livré par erreur, pas sur la commande | lien « Autre chose est arrivé » sous le tableau | R19-28, R16-39 | à construire : une ligne d'une autre commande est refusée |
| B4 | Le numéro et la photo du bon de livraison papier | tout en haut, avant le tableau | R19-84, R15-74, R14-101, R19-53 | à construire (seule une note libre existe) |
| B5 | Ce que le fournisseur doit pour les 2 panneaux abîmés : remplacés, avoir, ou remboursés | dans « Réclamation », trois choix | R19-31, R19-32, R19-34, R19-37, R16-39 | partiel : incident fournisseur, retour et avoir existent ; le choix de l'issue est à construire |
| B6 | « Refusé, reparti avec le camion » séparé de « Abîmé, gardé au dépôt ». Dans le second cas, il faut un lieu | sous la case « Abîmé » dès qu'elle dépasse 0 | R12-73, R19-26, R16-29, R24-66 (lot bloqué en litige) | partiel : blocage qualité existe, le motif sur la réception non |
| B7 | La réserve à écrire sur le bon du transporteur, avant qu'il parte ; et le dommage découvert plus tard | phrase dans le bloc des abîmés | R12-71 à R12-74, R19-20, R16-30, R16-34, R24-62, R24-64 | à construire ; délai légal marocain non trouvé, ne rien chiffrer |
| B8 | Les chantiers débloqués : « ces panneaux servent d'abord à… » | dans « Ce que cela change » | avis | existe quand la commande porte son chantier d'origine |
| B9 | « Annuler cette réception » après validation, avec le mouvement inverse visible | message de confirmation | R25-80, R25-81, R8-26 | existe |
| B10 | Le prix : « Prix du bon : inchangé » ne dit pas s'il est juste. Il faut pouvoir signaler « prix différent sur la facture » | ligne visible avec le droit au prix | R11-88, R11-92, R11-96, R19-77, R23-14 | partiel : la réception reprend le prix de la commande, l'écart se traite à la facture |
| B11 | Une réception commencée mais jamais validée doit rester voyante | bande « Brouillon de réception, 1 » dans Achats | R5-7 | existe (état brouillon) |
| B12 | Les disponibles du Deye. Le panneau montre « En stock » et « Disponibles », le Deye seulement « En stock » | même bloc, deuxième ligne | avis : les quatre mots du brief, partout pareils | existe |

### 2.3 Ce qui est EN TROP ou risqué
- **« Le compte » redit le tableau.** Mêmes nombres, même ordre, un tiers de la hauteur : R13-54, R9-78. Une phrase verte ou ocre par ligne
  du tableau suffit, comme sur le téléphone. Cela corrige aussi le constat 8 (« Chaque article commandé est retrouvé » est faux).
- **« Reste à recevoir 0 » pour 72 commandés et 70 bons.** Vrai si les 2 cassés sont remboursés, faux si le fournisseur les remplace :
  il en reste alors 2 à recevoir. Le nombre doit dépendre du choix B5 (R19-32, R19-34).
- **« Réclamation chez Atlas Solaire : les 2 panneaux abîmés partent en réclamation »** laisse croire qu'un message part tout seul. Le
  serveur sait enregistrer un incident fournisseur, il n'envoie rien. Écrire « 2 panneaux à réclamer » avec un bouton. Attention : un « retour fournisseur » SORT du
  stock ; si les abîmés n'y sont jamais entrés, il ne faut pas passer par le retour (code lu).
- **« 71 étiquettes à imprimer »** : le serveur fait une étiquette par numéro de série et une par lot. Sans série pour les 70 panneaux, seule
  celle de l'onduleur sort. Les points tirent dans deux sens : scanner chaque panneau au
  téléphone est lent (R24-02), mais ne garder que le numéro de palette est signalé comme une erreur (R24-06). À trancher (question 5) ; en attendant,
  écrire « 1 étiquette : l'onduleur », ou rapprocher la liste du colis (R24-07).
- **« Tout est arrivé comme commandé » reste offert alors que des écarts sont saisis** : un appui effacerait 70/2 et 1/0 sans prévenir.
- **Aucun retour ni sortie** : ni flèche vers Achats, ni « Garder en brouillon ».
- « Sinon, corrigez… » placé avant ce qu'il oppose : constat 10.

### 2.4 Facilité
| Parcours | Aujourd'hui | Brouillon | Cible | Pour y arriver |
|---|---|---|---|---|
| Livraison conforme | 6 | 4 (Achats, Recevoir, Tout est arrivé, Valider) | 2 au plus | quantités déjà remplies à l'ouverture : 3 ; ouvrir depuis « Aujourd'hui » : 2 (Recevoir, Valider) |
| Une ligne différente | non compté dans I3 | 4, plus un appui par unité corrigée | avis : plus 1 geste par écart | « Abîmé +1 » baisse seul « Reçu en bon état » ; toucher le nombre ouvre le clavier |

Quantités déjà remplies : le risque connu est de valider sans compter. Compromis (avis) : les nombres préremplis sont en gris, le bouton doré dit
« Valider : 72 panneaux, 2 onduleurs ». Ainsi la personne relit la quantité dans le geste même.

Cas limites non traités par le brouillon :
- Quantité 0 sur une ligne : c'est « rien reçu pour cet article », la commande reste ouverte. Tout à 0 : bouton éteint (le serveur refuse).
- Série manquante : le serveur accepte moins de séries que d'unités ; afficher « 1 série manquante, à compléter plus tard », sans bloquer.
  Série déjà en stock : le serveur refuse en nommant l'article ; montrer ce message à côté du champ.
- Plus de séries que d'unités : le serveur dit combien en retirer ; reprendre ce texte tel quel.
- Deux personnes valident : la deuxième reçoit « déjà confirmée ». Montrer qui et quand, pas une erreur rouge.
- Commande pas encore envoyée : réception refusée par le serveur ; ne pas offrir « Recevoir ».
- Correction après validation : le document est figé. Seul chemin : annuler et refaire (liste « ne pas changer » n°1). Le dire simplement.
- Unités : rouleau ou mètre, boîte ou pièce. Le câble commandé en 5 rouleaux de 100 m doit s'afficher des deux façons : R20-46, R20-48, R20-50.
  Le serveur sait convertir les conditionnements.
- Nom de l'article différent sur le papier du fournisseur : montrer sa référence sous la nôtre, R23-36, R6-54.
- Droits : pas de ligne de prix pour qui n'a pas le droit, même « inchangé ». Le Technicien simple ne peut pas recevoir aujourd'hui.

### 2.5 Beauté
Déjà bon, ne pas toucher :
- Un tableau, une ligne par article, chiffres grands et alignés : R13-18, R22-031, R22-057.
- Les vignettes de panneaux fendus : on comprend sans lire (R9-4, R22-060).
- L'avant et l'après (148 vers 218) en gros à droite, avec l'ancien nombre plus pâle : à garder.
- Le bouton doré, grand et seul, toujours au même endroit : R9-97.

À améliorer :
- Quatre titres se disputent l'écran, et sept blocs. Garder trois zones : ce qui est arrivé, ce que cela change, valider (R13-54, R22-110).
- Le bouton « Tout est arrivé » est gris clair sur blanc et ressemble à un bouton éteint : R9-83, R9-87, R9-97. Contour bleu nuit.
- L'ocre, le vert et la brique portent chacun un sens ici ; ajouter toujours le mot et le symbole (R22-046, R22-048). À 0, l'abîmé reste neutre,
  déjà juste au bureau, faux au téléphone (constat 17).
- La place gagnée par la suppression de « Le compte » sert au bon de livraison (B4) et aux abîmés (B5 à B7), pas à du vide (R13-71).
- Éviter le retour de l'écran actuel, qui empile quantité, série, lot et date dans une même case : la série reste sur sa propre bande.

---

## 3. TelReception (téléphone)

### 3.1 Ce que la recherche confirme
- Grandes cibles, une main, peu de texte, un article par carte : R13-86, R14-93.
- L'écran réduit à ce que fait la personne au dépôt : R5-64, R5-67, R23-43, R23-46.
- Photo du dommage prise sur place : R19-21, R12-72, R14-101.
- Marcher sans réseau et le dire : R1-9, R10-9, R14-65, R24-05, R23-69.
- Aucun prix à l'écran : conforme à la règle n°6 de « ne pas changer ».
- « 70 + 2 = 72, rien ne reste à recevoir » : le calcul en une ligne, meilleur que le bloc « Le compte » du bureau (avis).

### 3.2 Ce qui MANQUE
| N° | Quoi | Où sur l'écran | Points | Serveur |
|---|---|---|---|---|
| C1 | La liste des livraisons attendues, avec « Pas dans la liste ? ». Le brouillon ouvre directement CF-0031 | un écran avant, seulement s'il y en a plusieurs | avis | existe |
| C2 | La photo du bon de livraison papier, en premier | ligne sous le titre | R19-84, R14-101 | à construire |
| C3 | « Écrivez la réserve sur le papier avant de signer », dès qu'un abîmé est saisi | sous les photos | R12-71, R19-20, R24-64 | rien à construire : une phrase |
| C4 | L'état d'envoi : « 2 en attente d'envoi », « Envoyé à 08:52 », « Refusé : déjà reçue par le bureau » | bande au-dessus du bouton | R23-69 (enregistrer d'abord, prévoir le conflit) ; R10, « Ce qui ressort » n° 2 | partiel : le serveur ignore un envoi rejoué avec la même clé ; la file du téléphone n'a jamais été jouée (I3) |
| C5 | Le trop reçu et l'article non commandé, comme B2 et B3 | message sur la carte, puis « Autre chose est arrivé » | R19-08, R19-28 | partiel, à construire |
| C6 | Le message après validation : « Reçu : 70 panneaux, 1 onduleur » et « Annuler » | remplace l'écran | R25-80, R8-26 | existe |
| C7 | Le numéro de série tapé à la main quand la caméra ne lit pas. Le brouillon n'a que « Scanner un autre » | à côté du scan | R24-14, R24-15, R24-02 | existe |
| C8 | Une langue lisible par tous au dépôt | réglage, pas sur cet écran | R23-63 | voir question 7 |

### 3.3 Ce qui est EN TROP ou risqué
- **Les boutons « moins » et « plus » pour aller à 70.** Tenables seulement si 72 est déjà écrit et si « Abîmé plus » baisse seul « En bon état ».
  Sinon c'est 70 appuis. Toucher le nombre doit ouvrir le clavier (la saisie à la main de la quantité reçue existe chez Odoo : R14-33).
- **Le nombre encadré n'a pas l'air de se toucher** ; rien ne le dit (avis).
- **« Scanner un autre »** alors qu'un seul onduleur est arrivé et qu'un seul numéro est attendu : le serveur refuse une série de trop.
  Remplacer par « Changer » ; montrer « Scanner » seulement s'il en manque.
- **« Sans réseau, la réception part dès qu'il revient. »** est une promesse forte et toujours affichée. Exigence du contrat (K13) :
  aucune perte, même application fermée. Ne l'afficher que sans réseau, avec l'état réel (C4).
- **Qui a le droit ?** Aujourd'hui, recevoir demande un droit que le Technicien n'a pas, et le rôle Magasinier attend une décision. Dessiner pour une
  personne qui n'aurait pas le bouton : « Prévenir le responsable » plutôt qu'un refus après la saisie.
- Pas de 0 couleur brique (constat 17) ; bouton retour (constat 16).

### 3.4 Facilité
| Parcours | Aujourd'hui | Brouillon | Cible | Pour y arriver |
|---|---|---|---|---|
| Livraison conforme | 6 (compté au bureau) | 3 (tuile Recevoir, Tout est arrivé, Valider) | 2 au plus | quantités déjà remplies : la tuile puis Valider |
| Deux panneaux cassés avec photos | impossible (pas d'abîmé ni de photo sur une réception) | 3, plus 2 appuis « Abîmé », 2 photos | avis : photo ouverte par le premier « Abîmé » | « Abîmé plus » propose la photo aussitôt |

Cas limites non traités par le brouillon :
- Quantité 0, séries en double ou manquantes, deux personnes en même temps : mêmes réponses qu'au bureau (2.4), avec les mêmes mots.
- Livraison longue : au-delà de deux articles, le bouton doré doit rester collé en bas et la liste défiler dessous (avis, R9-97).
- Application fermée ou batterie vide au milieu de la saisie : la saisie doit être là au retour (contrat K13).
- Photo refusée ou caméra interdite : laisser valider sans photo, et le signaler (avis).
- Hors réseau et conflit : le téléphone a compté 70, le bureau a déjà validé. Ne rien ajouter ; montrer les deux comptes et demander.

### 3.5 Beauté
Déjà bon, ne pas toucher :
- Les cartes, les dessins d'articles, les nombres de grande taille, le bouton doré pleine largeur : R9-4, R13-86, R9-97.
- Bien mieux que l'image « avant », où un grand nombre sans nom (6, 7, 40) laisse deviner sa signification et où le titre est coupé.
- Le mot toujours écrit sous les symboles de la barre du bas : R22-053.

À améliorer :
- Trop de commandes en même temps : dix boutons « moins, plus, photo, scan » pour deux articles (R13-54). Montrer « Abîmé » replié : un seul lien
  « Signaler un abîmé », qui s'ouvre au besoin. La carte conforme devient courte, l'écran respire (R22-110).
- Des bordures nettes autour des champs et boutons pour le plein soleil : R14-94. Les fonds beige sur blanc sont pâles (R9-83, R9-87).
- « Tout est arrivé comme commandé » : même remarque qu'au bureau, il a l'air éteint.
- Après validation, une grande coche, le nombre reçu et où ranger, dans les mêmes couleurs que le bureau (R13-57).

---

## 4. Les dix changements à faire, dans l'ordre

1. **Reception et TelReception** : ouvrir avec les quantités restantes déjà remplies ; « Abîmé plus un » baisse seul « En bon état » ; toucher le nombre
   ouvre le clavier ; le bouton doré dit ce qu'il valide (« Valider : 70 panneaux, 1 onduleur »). (R19-04, R19-05, R14-33 ; préremplissage : avis, question 1)
2. **Reception et TelReception** : dès qu'un abîmé est saisi, ouvrir un bloc « Que fait-on des 2 abîmés ? » avec refusé ou gardé, puis remplacé, avoir ou remboursé,
   la photo, et « écrivez la réserve sur le papier avant de signer » ; le reste à recevoir suit ce choix. (R19-20, R19-21, R19-32, R19-34, R12-71, R24-66)
3. **Achats** : mettre « Recevoir » sur chaque commande envoyée ; il est bleu nuit pour celle du jour, clair pour les autres, à côté de « Relancer ». (R19-02 ; emplacement : avis)
4. **Achats** : remplacer « Créer et envoyer » par « Relire et envoyer », qui ouvre l'aperçu du bon avec UN canal choisi ; après l'envoi, écrire sur la carte le canal,
   le jour, l'heure et la personne, ou « Pas partie ». (R19-55 à R19-58, R19-63 à R19-65, R19-68, R19-89)
5. **Reception et TelReception** : sous la ligne concernée, afficher le trop reçu (« 8 en trop : garder ou rendre ? ») et, sous la liste, « Autre chose est arrivé ». (R19-08, R19-28)
6. **Reception** : supprimer le bloc « Le compte » ; mettre une phrase de contrôle sous chaque ligne et une colonne « Déjà reçu ». (R7-3, R6-73, R13-54)
7. **Reception et TelReception** : placer en haut « Bon de livraison : numéro, photo », facultatif et en un geste. (R19-84, R15-74, R14-101)
8. **Achats** : dans « En route », séparer « à confirmer », « attendue » et « en retard » ; n'écrire que l'état présent et le suivant ; demi-rond pour une commande reçue en partie ;
   ranger les brouillons à part. (R19-49, R19-06, R11-99)
9. **Achats** : sous chaque quantité, aligner Disponible, Seuil, Promis, En route en quatre petites colonnes, dire l'arrondi (« besoin 440 m, arrondi à 500 m ») et offrir
   « Pas cette fois ». (R19-86 à R19-90, R11-58, R22-031)
10. **TelReception** : remplacer la phrase fixe sur le réseau par l'état réel de l'envoi, et dessiner l'écran d'après : « Reçu », où ranger, « Annuler ». (R23-69, R10-9, R25-80)

Pour faire de la place dans Achats : réduire la colonne « Fournisseurs » à une ligne de ponctualité dans chaque carte « À commander », et garder la liste complète sur sa page
(elle existe déjà ; liste « ne pas changer » n°29 : on range, on ne supprime pas).

Ce que ces changements demandent au serveur, à décider avant la maquette :
- à construire : abîmé, photo et numéro du bon sur la réception ; issue de la réclamation ; trop reçu dit à l'écran ; date d'envoi ; minimum de commande ; fermer un reste ;
- à trancher : les brouillons comptent-ils dans « En route » ; qui reçoit au téléphone ; les panneaux ont-ils un numéro de série ; fournisseur habituel ou moins cher.

## 5. Questions restées sans réponse (sujets du tour suivant)

La recherche n'a donné aucun témoignage d'installateur solaire marocain ni de grossiste au Maroc sur ces trois écrans, et presque rien sur la beauté d'un écran d'achats
(seulement R11-64, R19-06, R19-44).

1. « avis magasinier réception préremplie ou saisie à l'aveugle, erreurs de comptage, blind receiving versus prefilled quantity » : décide le changement 1.
2. « fournisseur matériel solaire Maroc commande par WhatsApp ou courriel, bon de commande, confirmation » : décide le canal proposé d'abord.
3. « réserves bon de livraison transporteur Maroc délai code de commerce marchandise endommagée » : décide le texte et le délai du bloc des abîmés.
4. « panneaux solaires cassés à la livraison, remplacement ou avoir, installateur, forum » : décide l'issue proposée d'office et le reste à recevoir.
5. « enregistrer numéro de série panneau solaire palette, liste du fabricant, installer scans pallet serial numbers » : décide les étiquettes et le scan des panneaux.
6. « purchase order screen design review beautiful, buyer dashboard, suggested order explanation user feedback » : la beauté de l'écran Achats n'a que trois points.
7. « application dépôt magasinier Maroc arabe darija français, icônes, lecture » : décide les mots et la place des dessins au téléphone.
8. « photo du bon de livraison obligatoire ou facultative avis utilisateurs, proof of delivery photo receiving » : décide si le changement 7 est demandé ou seulement offert.
