# L5 accueil + approbations — synthèse de la recherche (01/01/2027)

> **REMPLACÉE pour les exigences.** La table qui fait foi est `recherche/SYNTHESE-RECHERCHE.md` § 5 (38 exigences,
> tours 1 bis et 2 bis lus en réseau ouvert, 596 points contre-vérifiés). Ce fichier reste pour l'historique du tour 2
> sur github.com (R9 à R13) ; son § 4 ne se lit plus seul. Ce que la suite a changé ici : E1 et E5 passent de
> « retenue » à « à poser » (D-ASUP-7) ; A4 est séparée en A4, A12 et A18 ; l'argument « aucune voix ne réclame le lot »
> (A8) est FAUX (13 auteurs), la décision de ne pas l'étendre ne tient plus que par notre volume, à mesurer ;
> E8 à E13, A11 à A19 et B2 à B6 sont nouvelles.

À lire avec sa limite : **la recherche n'est pas finie.** Depuis la session cloud, seules les pages hébergées sur
`github.com` (et `www.microsoft.com`) se lisent. Le tour 1 (8 lanes) n'a donc rendu que des pistes ; le tour 2
(5 lanes) a lu des sources réelles mais d'un seul type d'hébergement. Le critère d'arrêt de L5.md § 3 bis (deux
tours de suite à ≤ 5 % de thèmes neufs sur les trois axes) **n'est pas atteint** : l'arrêt vient du réseau.
Ce qui manque est listé au § 6, avec la source qui le donnerait.

## 1. Tours, lanes, comptes
| Tour | Lanes | Recherches | Pages lues | Points | Ce qui fonde |
|---|---|---|---|---|---|
| 1 (large) | R1 accueils ERP/CRM · R2 outils de travail · R3 boîtes d'approbation · R4 preuves d'utilisabilité · R5 première minute · R6 voix EN · R7 voix FR/AR · R8 références visuelles | 195 / 200 | 9 (R5 : 8, R4 : 1) | 265, dont 240 « extrait seul » | **seulement R5 (24 points lus) et R4-01** ; le reste = pistes avec adresses, ne fonde rien |
| 2 (sources lisibles) | R9 Odoo (docs + issues) · R10 Microsoft (docs) · R11 voix d'utilisateurs (issues Dolibarr, Frappe/ERPNext/HRMS, Nextcloud, Twenty, Plane) · R12 normes et systèmes de design (facilité) · R13 systèmes de design (beauté) | 17 / 40 | ≈ 330 | 253, tous « page lue » | fonde les exigences ci-dessous, après contre-vérification (§ 5) |

Langues : anglais presque seul. Français : un fil lu (Dolibarr). **Arabe : 9 requêtes au tour 1 et 5 au tour 2,
aucune voix arabophone lue** (4 requêtes à zéro résultat, 1 fil rédigé en anglais). La consigne « français, anglais
et arabe » n'est donc pas tenue : les forums où ces voix vivent (forum Odoo, Dolibarr.fr, developpez, communautés
arabes) ne sont pas lisibles d'ici.

## 2. Notre usage aujourd'hui (étape 0 — lu dans le code, pas à l'écran ni en production)
Détail : `inventaire.md`. En bref : l'accueil est un lanceur d'applications qui ne dit à personne ce qui l'attend
(directeur : environ 7 clics et 6 écrans pour le savoir) ; les chiffres des tuiles ne comptent pas des choses à
faire ; solder 6 approbations au téléphone coûte 12 touchers et 8 rechargements, sans voir l'objet ni pouvoir annuler.
**Non fait, réservé au poste** : lire l'écran réel avec chaque rôle, et la production en lecture seule (combien
d'approbations par semaine, délai entre demande et décision, part décidée au téléphone, tuiles réellement ouvertes).
Ces mesures passent avant tout ce que disent les sources.

## 3. Par axe : ce que font les meilleurs / ce que nous faisons / écart / proposition

### Axe 1 — Fonctions
| Sujet | Ce que font les produits lus | Nous | Écart | Proposition |
|---|---|---|---|---|
| Ce que l'accueil contient | Business Central : une page d'accueil par rôle, faite de chiffres cliquables (« cues ») qui mènent chacun à une liste, une page ou une action (R10-01, 12, 13, 20-24). Odoo : la liste de ce qui est à faire (activités) est derrière une horloge d'en-tête, par application, rangée en retard / aujourd'hui / à venir (R9-02 à 04) ; sa documentation ne décrit pas le menu d'accueil (R9-08). | grille d'applications ; aucun « à traiter » | l'accueil ne répond pas à « qu'est-ce qui m'attend ? » | E1, E4 |
| Chiffre d'accueil | un chiffre mène à ce qu'il compte (R10-12, 13) ; sa couleur vient de seuils réglables, avec un texte en plus de la couleur (R10-31 à 36) | première tuile numérique positive de chaque app, sans unité, à l'échelle société | le chiffre ne dit pas ce qu'il compte et n'ouvre pas la liste comptée | E2, E7 |
| Accueil par rôle | profil → page d'accueil, défaut pour les autres, réglage administrateur puis personnel, remise à zéro (R10-20 à 28) | même grille filtrée par droits ; préférence d'atterrissage personnelle | pas de défaut par rôle | E3 (écartée en l'état, voir tableau) |
| Téléphone | moins de contenu : parties plafonnées, pas de bandeau défilant (R10-09, 10, 15, 19) | même écran, plus la carte de prise en main | rien de propre au téléphone hors cette carte | E5 |
| Une seule boîte | Business Central : une page « demandes à approuver », sélection multiple, approuver / refuser / déléguer (R10-39 à 41). Odoo : approbations éclatées entre une app, des règles Studio et des écrans par module (R9-04, cité comme chose à éviter) ; vue « à examiner » limitée à ce dont on est l'approbateur (R9-10). | une file pour 4 sources, mais demandes libres dans un autre onglet et hors compteur ; file à l'échelle société pour tous | deux files ; des lignes qu'on ne peut pas décider | A1, A2 |
| Absence | remplaçant désigné, avec repli et échéance en jours (R10-42 à 47) ; délégation dans les règles Studio (R9-17) | onglet Délégations sans effet sur la file | promesse non tenue | A6 |
| Retirer une décision | prévu (R9-13, 18) | impossible | pas de retour | A4 |

### Axe 2 — Facilité
| Sujet | Ce que disent les sources | Nous | Proposition |
|---|---|---|---|
| Début de journée | on commence par ce qui est arrivé, pas par des indicateurs : déclaré (2001, 406 réponses), observé (2012, 32 personnes), télémétrie (2025) — R5-01, 03, 06 ; le facile part tout de suite, le reste est repoussé, surtout ce qui demande une information manquante (R5-11 à 15). **Biais** : sources Microsoft, travail de bureau ; rien sur une PME, le terrain, le Maroc. | rien d'« arrivé » sur l'accueil | E1 ; A3 (tout ce qu'il faut pour décider sur place) |
| Ce qui reste sous les yeux sert de rappel | R5-17, 20 ; un marquage manuel « à revoir » reste souvent sans suite (R5-16) | — | E1 (ce qui attend reste visible tant que ce n'est pas fait) |
| Compteurs | un compteur dit ce qu'il compte (R12-50, 51) ; défauts rapportés : compteur qui diverge de la liste (Dolibarr, 3 rapporteurs, R11-11 à 14 ; Odoo, 4 utilisateurs, R9) | chiffre sans unité, libellé en info-bulle | E2 |
| Bouton visible ⇒ geste possible | grief le plus constant côté approbation : la personne désignée ou prévenue ne peut pas voir ou décider (5 auteurs au sens strict, R11-26 à 31) ; boutons de décision incohérents ou en erreur (6 auteurs, R9-29 à 38) | tout compte interne voit les boutons, puis 403 | A2 |
| Être prévenu et retrouver la demande | 6 auteurs (R11-20 à 25) : notification absente d'un côté, ou demande introuvable après la notification | deux liens de relance menaient à « page introuvable » (corrigé au lot 1) ; notification du demandeur après décision : non lue | A7 |
| Défaire plutôt que confirmer | confirmation graduée selon la gravité ; défaire quand c'est possible (R12-25, 26, 39, 42, 43) ; plaintes répétées quand le retour d'un geste de tri est introuvable (7 auteurs, 3 fils, R12-33 à 37 ; le retour existe dans ces fils, il se trouve mal) | approuver : ni confirmation ni annulation | A4 |
| Cibles, contraste, geste | 24 px plancher, 44 px niveau renforcé ; 4,5:1 texte, 3:1 grand texte et contrôles ; focus visible ; jamais de glissement obligatoire ; résultat annoncé sans changement de page (R12-01 à 09) | boutons 32 px portés à 44 px au doigt ; le reste à mesurer à l'écran | A10 |
| États | rien sous 1 s, squelette à la forme du contenu, tâche de fond au-delà de 10 s ; état vide : dire pourquoi et offrir une seule suite (R12-44 à 49) | accueil : aucun indicateur ; boîte : écran de chargement plein à chaque décision | E6, A9 |
| Bannières | se manquent ; une seule, rare ; un succès trop affirmé fait croire que tout est fini (R12-10, 11, 21 à 24) | bandeau visite, carte prise en main | E1 : des lignes de liste, pas des bannières empilées |
| Lot | sélection puis barre dédiée (R12-29, 40) ; sur petit écran Polaris recommande au contraire de masquer le lot sous 490 px, au prix de la sélection multiple (R12-41) ; **aucune voix d'utilisateur lue ne le réclame** (R11, constat 9) | existe | garder, ne pas étendre (A8) |

### Axe 3 — Beauté
Aucun écran n'a pu être VU (les sites des produits et leurs images ne se lisent pas d'ici) : cet axe ne repose que
sur des règles écrites de systèmes de design lus dans leur dépôt. Les références visuelles nommées du tour 1
(Linear, Things 3, Superhuman, Stripe, Apple) sont des pistes non lues. **Le jugement par paires contre un écran
de référence nommé reste à faire au poste, avec des captures.**
| Règle partagée (≥ 3 systèmes lus) | Sources | Nous (`docs/ui-redesign/tokens.md`) |
|---|---|---|
| base d'espacement 4 ou 8 px | Ant, Carbon, Polaris, Primer (R13-13, 16, 18, 19) | à mesurer sur les deux écrans |
| plusieurs densités selon la tâche | Polaris, Primer, Carbon (R13-20 à 23) | deux densités existent (`data-density`) |
| chaque couleur a un rôle nommé (notre lecture : « pas de couleur décorative » n'est écrit dans aucune page relue) ; aucun système ne chiffre la part d'accent | Polaris, Primer, Carbon (R13-32 à 35) | « l'or laiton est l'accent, avec parcimonie » : même règle ; l'accueil fait exception (tuiles saturées sur fond nuit, ODY33) |
| un signal jamais porté par la couleur ou le chiffre seuls | Carbon, Primer, Polaris (R13-35, 38) | pastilles de tuile : chiffre seul |
| peu de niveaux de profondeur | Carbon, Polaris, Ant (R13-28, 29) | à mesurer |
Mots d'ambiance proposés (à valider par Reda, aucune source) : calme, net, dense sans bruit, lumineux sur nuit, sûr.
Hiérarchie : 3 tailles de texte au plus par écran (règle de L5.md ; Ant seul chiffre 3 à 5, R13).

## 4. Exigences retenues
« Décision » = proposition de la session ; rien n'est une décision du fondateur. H<n> renvoie à `decisions-a-poser.md`.

| id | Axe | Preuve | Référence nommée | Exigence observable | Fait quand | Décision proposée |
|---|---|---|---|---|---|---|
| E1 | fonctions | R10-12, 13 ; R9-02 à 04 ; R5-01, 03, 06, 17, 20 ; notre usage (7 clics, 6 écrans) | page d'accueil par rôle de Business Central ; liste d'activités d'Odoo | en tête de l'accueil, une bande « À traiter » propre à la personne : une ligne par famille qui l'attend (approbations à décider, relances en retard, visites du jour, tâches du jour), chacune avec son nombre et un toucher qui ouvre la liste déjà filtrée ; aucune ligne quand rien n'attend | pour chaque rôle, le nombre de chaque ligne = la longueur de la liste ouverte (test serveur + spec e2e) ; directeur : savoir ce qui l'attend = 0 clic, ouvrir = 1 clic | retenue, **attend H1** (D-ASUP-7 avait dit « retirer ») |
| E2 | facilité | R12-50, 51 ; R11-11 à 14 (3 rapporteurs) ; R9 (4 utilisateurs) ; R13-35, 38 | cue de Business Central | tout chiffre de l'accueil est un entier de choses à faire, écrit avec ce qu'il compte (« 3 à approuver »), et ouvre exactement ces éléments | aucun chiffre décimal, monétaire ou note dans une pastille (test serveur) ; chaque pastille a un libellé lisible sans survol | retenue, **attend H2** |
| E3 | fonctions | R10-20 à 28 ; R11-01 à 09 (≈ 12 auteurs, 3 produits) | Role Center | accueil configurable par personne et par rôle, défauts posés par l'administrateur | — | **écartée en l'état** : le contre-argument de R11 (demande de défauts d'administrateur, voire de verrouillage, pas de réglage libre ; taille des entreprises inconnue) et une équipe de moins de dix ne le justifient pas ; la bande E1 est déjà propre à chacun par construction. À rouvrir si H1 choisit l'atterrissage par rôle |
| E4 | facilité | R9-02 à 04 ; R12-12, 13, 20 | liste d'activités d'Odoo | dans la bande et dans la boîte : l'en retard d'abord, puis aujourd'hui ; ce qui reste à faire ressort plus que ce qui est fait | ordre vérifié par test ; « en retard » porté par un mot, pas par la couleur seule | retenue |
| E5 | fonctions | R10-09, 10, 15, 19 | Business Central sur téléphone | au téléphone : la bande d'abord, 4 lignes au plus, la grille dessous ; rien qui défile tout seul | capture 390 × 844 : bande entière visible sans défilement | retenue, avec E1 |
| E6 | facilité | R12-44 à 49 | — | accueil : aucun indicateur si la réponse arrive en moins d'1 s, sinon un squelette à la forme des lignes ; état vide qui dit pourquoi et offre une seule suite | tests des trois états | retenue |
| E7 | facilité | D-ALEC-2 (décision du 11/11/2026) ; R11-26 à 31 | — | un chiffre d'accueil suit la portée du rôle : hors Directeur et Administrateur, seulement ses propres éléments | test : une commerciale ne reçoit aucun chiffre de société | retenue, **confirmation H3** |
| A1 | fonctions | R10-39 à 41 ; R9-04 (éclatement, à éviter) ; Frappe F5391 (liste unique livrée) | page « demandes à approuver » de Business Central | une seule file : les demandes libres y entrent et comptent dans le compteur | test serveur : une demande libre en attente apparaît dans la file et dans le compteur | retenue, **attend H6** |
| A2 | facilité | R11-26 à 31 (5 auteurs) ; R9-29 à 38 (6 auteurs) ; R9-10 | vue « à examiner » d'Odoo Approvals | je ne vois de boutons que sur ce que je peux décider ; le compteur ne compte que cela | test serveur : toute ligne servie à X est décidable par X (jamais de 403 au toucher) | retenue, **attend H4** |
| A3 | facilité | notre usage (métier 3) ; R5-12 à 14 ; R11-34, 35 (2 auteurs : anecdote) | — | voir ce qui est demandé (quoi, par qui, combien, pièces) sans quitter la boîte, avec Approuver / Refuser au même endroit | au téléphone : examiner puis décider une ligne = 2 touchers, 0 changement de page | retenue sur notre usage (les voix sont une anecdote), **attend H10** |
| A4 | facilité | R12-25, 26, 39, 42, 43 ; R12-33 à 37 (7 auteurs) ; R9-13, 18 | — | une approbation touchée par erreur se défait pendant quelques secondes ; le refus garde son motif obligatoire | test : « Annuler » dans le délai → la demande revient en attente, aucune action aval lancée | retenue, **attend H8** (durée : aucune source lue n'en donne) |
| A5 | fonctions | R9-23 | frais d'Odoo | refus avec motif obligatoire | déjà en place (`MotifDialog`) ; le motif d'un refus d'automatisation est jeté côté serveur : défaut à corriger (lot 2) | retenue, déjà servie sauf ce défaut |
| A6 | fonctions | R10-42 à 47 ; R9-17 ; voix : 1 auteur (anecdote) | remplaçant de Business Central | ce que dit l'onglet Délégations est vrai : pendant la période, le suppléant voit et décide, tracé « au nom de » | test serveur sur la file | retenue au minimum (tenir la promesse), **attend H5** ; repli automatique et échéance réglable : **écartés** (aucune voix, réglages lourds cités comme à éviter, R10) |
| A7 | facilité | R11-20 à 25 (6 auteurs) | — | demandeur et décideur sont prévenus, et le lien d'une notification ouvre la demande | lot 1 : les liens de relance ouvrent la boîte (fait) ; à lire : notification du demandeur après décision | retenue ; reste à inventorier côté demandeur |
| A8 | fonctions | R12-29, 40, 41 ; R10-39 ; aucune voix ne le réclame | index de ressources Polaris | décision en lot : garder l'existant, dire la raison de chaque échec | lot 1 (fait) | retenue sans extension |
| A9 | facilité | notre usage (8 rechargements) ; R12-09 | — | après une décision, la ligne disparaît sur place, sans rechargement ni retour en haut ; le résultat est annoncé | test front : la table n'est pas démontée après `decider` ; position et filtres gardés | retenue (lot 2, à prouver à l'écran) |
| A10 | facilité | R12-01 à 08 | WCAG 2.2 | cibles ≥ 44 px au doigt pour Approuver / Refuser, contraste 4,5:1 et 3:1, focus visible, aucun glissement obligatoire | mesures DOM à 390 × 844 + axe | retenue |
| B1 | beauté | R13 (règles 1, 3, 4, 6) ; `tokens.md` | écran de référence à capturer au poste | les deux écrans tiennent : espacements multiples de 4 px, 3 tailles de texte au plus, accent laiton réservé à l'action principale, 2 niveaux de profondeur au plus | script de mesure DOM + paires contre la référence | retenue ; la référence visuelle reste à nommer avec des captures |

## 5. Contre-vérification
Deux agents neufs rouvrent chaque point cité par un constat et 20 % des autres : `recherche/V1-contre-verification.md`
(R9, R10, R11) et `recherche/V2-contre-verification.md` (R12, R13, R5). Verdicts et corrections : voir § 7.

## 6. Ce qui manque, et ce qui le donnerait
| Manque | Source qui le donnerait (non lisible d'ici) |
|---|---|
| Écrans de référence VUS, pour la beauté | captures au poste : Linear (Inbox), Things 3 (Aujourd'hui), Business Central (Role Center), Shopify admin (accueil) |
| Voix en français et en arabe | forum Odoo (fr, ar), dolibarr.fr, developpez.net, communautés Daftra / Qoyod — pistes et adresses dans `R7-voix-francais-arabe.md` |
| Preuves chiffrées d'utilisabilité (NN/g, Baymard) | nngroup.com — pistes dans `R4-preuves-utilisabilite.md` (23 points à relire) |
| Produits du métier (Jobber, ServiceTitan, Housecall Pro), SAP Fiori My Inbox, Salesforce, HubSpot, outils de dépense (Spendesk, Ramp, Pleo) | leurs aides en ligne — pistes dans `R1`, `R3` |
| Asana, Linear, Notion, Todoist : ce que contient « aujourd'hui » et pourquoi | pistes dans `R2` |
| Délai réel des approbations, part au téléphone | notre production en lecture seule (poste) |
| Durée d'annulation, balayage au téléphone, valeur d'un nombre dans une pastille | aucune source lue ; NN/g et Material à lire |

## 7. Journal des corrections après contre-vérification
- **V1 (R9, R10, R11), 01/01/2027** : R9 48 confirmés, 1 reformulé, 1 non vérifié ; R10 64 sur 64 confirmés ; R11 36
  confirmés, 3 reformulés, 2 non vérifiés (non cités par un constat). Échantillon : 0 « non trouvé », 0 « contredit » ;
  aucun constat ne tombe. Comptes d'auteurs corrigés ci-dessus : « la personne prévenue ne peut pas voir ou décider »
  7 → 5 ; « être prévenu et retrouver la demande » 7 → 6 ; Odoo « compteur ou file en désaccord » 5 → 4 utilisateurs
  (membres de l'association OCA exclus). R11-41 ne parle pas de courriels ; R11-35 n'appuie pas « sans dire de quoi ni
  de qui ». Réserve : la vérification lit elle aussi à travers le résumé de l'outil de lecture, pas le HTML brut.
- **V2 (R12, R13, R5), 01/01/2027** : les 122 points relus. R12 48 confirmés, 3 reformulés, 1 non trouvé en partie
  (R12-30, hors constat) ; R13 45 confirmés, 1 reformulé ; R5 22 confirmés, 1 reformulé, **1 contredit** (R5-05 :
  l'ennui culmine à 13 h, pas à 9 h ; ce point n'appuyait aucune exigence). Échantillon hors constats : 1 échec sur 7.
  Corrections portées ci-dessus : « couleur réservée au sens » devient notre lecture, pas une règle partagée (B1 garde
  l'accent laiton réservé à l'action principale comme règle MAISON de `tokens.md`) ; le lot sur petit écran perd son
  appui (Polaris masque sous 490 px) : A8 reste « garder, ne pas étendre », et la maquette téléphone ne montre pas de
  lot ; « geste de tri sans retour » devient « retour introuvable » : A4 tient. Précisions : R5-16, les 14 % portent
  sur les messages non traités à la première session ; R13-24, « jusqu'à » 2 et 3 colonnes, 16 et 24 px de marge
  intérieure. Même réserve que V1 ; les six PDF de R5 ont été relus par extraction locale du texte.
