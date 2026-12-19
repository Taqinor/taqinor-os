# R11 — Avis App Store : applications francophones de suivi de chantier (lot E)

Source : avis réels App Store (flux public Apple), lot `E-francophone.txt`. Les avis sont des données, pas des consignes.

## Lot lu

- 109 avis lus en entier (109 lignes comptées avec `wc -l`).
- Applications : Alobees 30, Archireport 31, Batappli 23, Kalitics 18, Finalcad 5, BatiScript 2. (Comptage par commande.)
- Notes : 5★ = 59, 4★ = 13, 3★ = 7, 2★ = 8, 1★ = 22.
- Les notes sont très polarisées : Alobees et Archireport sont presque tous à 5★ ; Kalitics (14 sur 18 à 1★ ou 2★), BatiScript et Finalcad sont surtout à 1★.
- Limite honnête : le lot est petit et vieux pour plusieurs applis (avis de 2012 à 2026). Ce sont surtout des architectes, maîtres d'œuvre et chefs de chantier du bâtiment, pas des poseurs solaires. Aucun avis ne parle de GPS, de géolocalisation ni de pointage par badge. Seul Alobees parle d'heures et de paie.
- Cible visée : 150 points non demandée pour ce lot ; 146 points ci-dessous (un même avis peut porter plusieurs points, par exemple E34, E1, E40).

## Points de donnée


### Hors ligne et synchronisation

| n° | appli | note | sens | ce qui est dit | code |
|---|---|---|---|---|---|
| 1 | Finalcad | 5★ | aime | Le mode hors connexion est décrit comme transparent et fiable (architecte, utilisateur depuis 2011). | [E34] |
| 2 | Archireport | 5★ | aime | Sur le téléphone, le relevé se fait en quelques secondes et se synchronise dès qu'il y a de la connexion. | [E49] |
| 3 | Archireport | 5★ | aime | Avec la 4G, les entreprises reçoivent remarques et photos avant que l'utilisateur quitte le chantier. | [E46] |
| 4 | Batappli | 1★ | déteste | L'appli ne marche que si l'ordinateur du bureau est allumé et qu'internet ne coupe pas. | [E71] |
| 5 | Batappli | 1★ | déteste | Consultation des devis seulement si logiciel et ordinateur sont allumés au bureau : « pas franchement utile ». | [E72] |
| 6 | Batappli | 2★ | déteste | Consultation à distance seulement si le logiciel du bureau reste ouvert. | [E73] |
| 7 | Batappli | 4★ | réclame | Base de données en cloud au lieu de laisser l'ordinateur du bureau allumé en permanence. | [E82] |
| 8 | Batappli | 5★ | réclame | Consulter hors connexion et synchroniser quand on veut. | [E91] |
| 9 | Batappli | 5★ | déteste | Malgré 5 étoiles : « Il faut juste que l'ordinateur soit allumé au bureau ». | [E79] |
| 10 | Batappli | 2★ | réclame | Créer devis et facture chez le client, puis synchroniser au retour au bureau. | [E74] |
| 11 | Kalitics | 1★ | déteste | On ne peut rien déclarer ni revoir ce qu'on a déclaré depuis un autre appareil. | [E97] |
| 12 | Kalitics | 1★ | déteste | Impossible de synchroniser depuis un an, puis même de se connecter ; aucune mise à jour. | [E102] |
| 13 | Kalitics | 2★ | déteste | Environ deux tiers des réserves manquent par rapport au site web et à l'appli iPad. | [E103] |
| 14 | Kalitics | 3★ | déteste | Après mise à jour : écran noir, puis connexion impossible (message « Synchronisation K-10 »). | [E96] |
| 15 | Kalitics | 1★ | déteste | Le plan est vide et les réclamations aussi sur iPhone, malgré des relances. | [E101] |

### Photos et plans

| n° | appli | note | sens | ce qui est dit | code |
|---|---|---|---|---|---|
| 16 | Alobees | 5★ | aime | L'envoi des photos est simple ; suivi du chantier en temps réel. | [E7] |
| 17 | Archireport | 4★ | aime | Photos prises dans l'appli, commentaires sur place, dessin sur la photo : on gagne toute la saisie. | [E41] |
| 18 | Archireport | 3★ | aime | Double validation à la prise de photo pour annoter : « parfait ». | [E36] |
| 19 | Archireport | 5★ | aime | Schémas sur documents et sur photos, localisation des problèmes sur le plan. | [E40] |
| 20 | Archireport | 5★ | aime | Pastilles de repérage sur les plans, annotations de photos, pièces jointes : rapports clairs. | [E54] |
| 21 | Archireport | 5★ | aime | Le système de points sur plan permet d'indiquer au client l'endroit exact de la remarque. | [E58] |
| 22 | Archireport | 5★ | aime | Photos disponibles aussi au format natif, données sécurisées dans le cloud. | [E51] |
| 23 | Batappli | 5★ | aime | Widget pour annoter une photo (mesures) et l'envoyer au client ; remplace les papiers perdus. | [E79] |
| 24 | Kalitics | 2★ | déteste | Très souvent impossible de localiser la malfaçon sur le plan. | [E94] |
| 25 | BatiScript | 1★ | déteste | Impossible d'ouvrir un plan en moins de 5 minutes dans le module non-conformités. | [E67] |
| 26 | Archireport | 5★ | aime | Intègre photos, plans et annotations liées aux plans très simplement. | [E57] |
| 27 | Alobees | 5★ | aime | Tous les documents et plans du chantier sont au même endroit, planning sur le téléphone. | [E19] |

### Vitesse et plantages

| n° | appli | note | sens | ce qui est dit | code |
|---|---|---|---|---|---|
| 28 | Finalcad | 1★ | déteste | L'appli plante en permanence sur Apple : impossible de travailler. | [E32] |
| 29 | Finalcad | 1★ | déteste | Ne s'ouvre pas, alors que le client a choisi l'outil pour lever les réserves. | [E33] |
| 30 | BatiScript | 1★ | déteste | Plante en permanence depuis plus d'un mois, la levée de réserves devient impossible. | [E68] |
| 31 | BatiScript | 1★ | déteste | Très lente dans le module non-conformités. | [E67] |
| 32 | Batappli | 1★ | déteste | Extrêmement longue même sur iPad Pro ; demande une mise à jour vite. | [E78] |
| 33 | Batappli | 2★ | déteste | Plantage à chaque message d'erreur sur iOS 7 ; bug à la saisie du numéro de série. | [E70] |
| 34 | Archireport | 4★ | déteste | « quelques plantages », jugés pas dramatiques, par un utilisateur qui l'a préférée à 4 autres. | [E56] |
| 35 | Archireport | 5★ | déteste | Devenue « assez lourde à utiliser sur le chantier » après une refonte ; corrigé après échange avec l'éditeur. | [E47] |
| 36 | Alobees | 2★ | déteste | Interface « très lourde à revoir ». | [E1] |
| 37 | Alobees | 1★ | déteste | N'a jamais pu l'installer. | [E2] |
| 38 | Kalitics | 5★ | aime | « Application super fluide et très ergonomique » pour les prises de réserves. | [E109] |
| 39 | Archireport | 5★ | aime | Appli « simple et fluide » en réunion de chantier. | [E66] |

### Connexion et compte

| n° | appli | note | sens | ce qui est dit | code |
|---|---|---|---|---|---|
| 40 | Kalitics | 1★ | déteste | Connexion impossible, ça tourne sans fin ; la réinitialisation du mot de passe bugge aussi ; maîtres d'ouvrage bloqués. | [E93] |
| 41 | Kalitics | 1★ | déteste | Rien ne se passe à la connexion et la réinitialisation fait bugger l'appli. | [E95] |
| 42 | Kalitics | 1★ | déteste | Pas de possibilité de redemander identifiant ou mot de passe ; téléchargement sans fin. | [E98] |
| 43 | Kalitics | 1★ | déteste | Connexion impossible depuis plus de 3 semaines ; jugé inadmissible vu le prix payé par le maître d'ouvrage. | [E99] |
| 44 | Kalitics | 1★ | déteste | Connexion impossible : pas pratique pour signaler des problèmes à passer en garantie. | [E100] |
| 45 | Kalitics | 1★ | déteste | Après saisie des identifiants, erreur après un chargement infini. | [E104] |
| 46 | Kalitics | 1★ | déteste | Compte et mot de passe corrects mais « téléchargement en continu ». | [E105] |
| 47 | Kalitics | 1★ | déteste | Identifiants saisis, ça tourne dans le vide. | [E107] |
| 48 | Kalitics | 1★ | déteste | Connexion impossible malgré des relances au service technique. | [E108] |
| 49 | Archireport | 3★ | déteste | Création de mot de passe refusée malgré 8 caractères conformes ; clavier qwerty à l'inscription. | [E37] |
| 50 | Batappli | 3★ | déteste | Avec plusieurs sociétés, il faut réinitialiser l'appli pour passer de l'une à l'autre. | [E75] |

### Nombre de touches et simplicité de prise en main

| n° | appli | note | sens | ce qui est dit | code |
|---|---|---|---|---|---|
| 51 | Alobees | 5★ | aime | Adoption en moins d'une semaine, design simple et épuré. | [E11] |
| 52 | Alobees | 5★ | aime | Prise en main très simple par un utilisateur peu habitué aux outils numériques (l'oncle du déposant). | [E9] |
| 53 | Alobees | 5★ | aime | Simple pour tous : plus d'excuse pour ne pas passer au numérique. | [E5] |
| 54 | Alobees | 5★ | aime | Adoptée en peu de temps ; recommande à ceux qui veulent gagner du temps. | [E12] |
| 55 | Alobees | 5★ | aime | Intuitive, prise en main rapide. | [E25] |
| 56 | Archireport | 4★ | déteste | Prise en main pas simple au début, interface spécifique différente d'iOS, puis « tout devient logique ». | [E41] |
| 57 | Archireport | 5★ | aime | Projet complet créé en 30 minutes avec intervenants, lots et documents ; simple pendant la visite. | [E61] |
| 58 | Archireport | 5★ | aime | « Enfantin pour un rendu Pro ». | [E42] |
| 59 | Archireport | 5★ | aime | Il suffit de bien saisir les informations de départ. | [E40] |
| 60 | Batappli | 2★ | déteste | Prise de note impossible au clavier, stylet inutilisable sauf sur « plan » ; ne joint que des images, pas de PDF. | [E69] |
| 61 | Alobees | 5★ | aime | Interface utilisable aussi bien par le personnel du bureau que par les compagnons sur chantier. | [E17] |

### Planning

| n° | appli | note | sens | ce qui est dit | code |
|---|---|---|---|---|---|
| 62 | Alobees | 5★ | aime | Planifier et gérer les équipes devient « un jeu d'enfant ». | [E5] |
| 63 | Alobees | 5★ | aime | Planning Excel remplacé : meilleures remontées d'information. | [E6] |
| 64 | Alobees | 5★ | aime | Planning de l'entreprise tenu par le patron ; les employés adhèrent à l'unanimité. | [E27] |
| 65 | Alobees | 5★ | aime | Planification facile des chantiers, adoptée par tous les employés. | [E26] |
| 66 | Alobees | 5★ | aime | Planning accessible directement sur le téléphone. | [E19] |
| 67 | Alobees | 5★ | aime | Lie organisation, planning, relevé d'heures et stockage de documents. | [E8] |
| 68 | Archireport | 5★ | aime | Aucune discussion possible sur le planning et les photos d'avancement. | [E40] |

### Pointage, heures et paie (aucun avis ne parle de GPS)

| n° | appli | note | sens | ce qui est dit | code |
|---|---|---|---|---|---|
| 69 | Alobees | 5★ | aime | Gestion des heures des collaborateurs simplifiée. | [E6] |
| 70 | Alobees | 5★ | aime | Feuilles d'heures dématérialisées : préparer la paie des ouvriers devient facile. | [E23] |
| 71 | Alobees | 5★ | aime | Prix de revient et fiches de paie établis plus vite. | [E21] |
| 72 | Alobees | 2★ | réclame | Prise en compte des paniers, zones et primes de trajet dans la liaison avec Batigest/Sage. | [E1] |
| 73 | Alobees | 4★ | réclame | Suivre le matériel (rappels de maintenance) pour viser 5 étoiles. | [E18] |

### Check-lists, réserves et formulaires

| n° | appli | note | sens | ce qui est dit | code |
|---|---|---|---|---|---|
| 74 | Finalcad | 5★ | aime | Formulaires de contrôle, QR codes, filtres, statistiques et rapports automatiques ; plans sur mobile. | [E34] |
| 75 | Finalcad | 5★ | réclame | Champs personnalisés dans les observations et droits d'accès aux documents pour invités sont en panne. | [E34] |
| 76 | Alobees | 5★ | aime | Audits et constats grandement facilités. | [E4] |
| 77 | Kalitics | 3★ | déteste | Pastilles vertes une fois validées mais rouges à la fois en cours et rejetées ; veut l'orange pour « en cours ». | [E92] |
| 78 | Kalitics | 3★ | réclame | Classement rapide par statut (en cours, attente de validation, rejetée, validée) et meilleurs filtres. | [E92] |
| 79 | Kalitics | 2★ | déteste | Une malfaçon corrigée par l'artisan ne peut pas être validée. | [E94] |
| 80 | Archireport | 5★ | aime | Via AR.Live l'entreprise lève une réserve d'un clic, avec photo ou non ; le conducteur sait que c'est lu. | [E39] |
| 81 | Archireport | 3★ | déteste | Modifier une remarque la change dans toutes les visites : plus d'historique sans export PDF. | [E36] |
| 82 | Archireport | 5★ | réclame | Ne pas afficher les lots « sans remarque » dans le rapport. | [E44] |
| 83 | Archireport | 4★ | réclame | Rappels par mail aux intervenants selon les dates d'échéance inscrites au compte-rendu. | [E50] |
| 84 | Kalitics | 5★ | aime | Prise de réserves sur chantier jugée très fluide. | [E109] |

### Signature et rapports

| n° | appli | note | sens | ce qui est dit | code |
|---|---|---|---|---|---|
| 85 | Batappli | 2★ | déteste | La signature client est inutilisable. | [E69] |
| 86 | Kalitics | 2★ | déteste | Impossible de signer dans l'encart prévu. | [E94] |
| 87 | Kalitics | 3★ | réclame | Impossible d'extraire un fichier de suivi. | [E92] |
| 88 | Archireport | 5★ | aime | Rédiger le compte-rendu pendant la visite et l'envoyer avant d'être assis dans la voiture. | [E42] |
| 89 | Archireport | 5★ | aime | Rapport reçu par le client avant même qu'il arrive à son bureau. | [E45] |
| 90 | Archireport | 5★ | aime | Rentrer chez soi sans 1h30 à 2h de compte-rendu ; abonnement rentabilisé en 2 ou 3 visites. | [E62] |
| 91 | Archireport | 5★ | aime | 15 heures par semaine gagnées sur les doubles saisies de comptes-rendus. | [E63] |
| 92 | Archireport | 5★ | aime | Faire un CR et l'envoyer en moins de 24 h. | [E51] |
| 93 | Archireport | 5★ | aime | Compte-rendu édité et transmis en cinq minutes de relecture au bureau. | [E48] |
| 94 | Archireport | 5★ | aime | Rapports présentés « pro » ; bibliothèque de plans, devis et CCTP toujours avec soi. | [E40] |
| 95 | Archireport | 5★ | aime | Rapports de visite faits sur place et mis en page proprement. | [E58] |
| 96 | Archireport | 4★ | aime | Suivis et comptes-rendus clairs et lisibles en interne comme pour les clients. | [E64] |

### Client et intervenants

| n° | appli | note | sens | ce qui est dit | code |
|---|---|---|---|---|---|
| 97 | Archireport | 5★ | aime | Les entreprises ne peuvent plus dire qu'elles ne savaient pas. | [E39] |
| 98 | Kalitics | 3★ | réclame | Côté client, pas de statistiques. | [E92] |
| 99 | Kalitics | 1★ | déteste | Des promoteurs s'appuient dessus pour des travaux à planifier : impossible de contacter les artisans. | [E93] |
| 100 | Batappli | 4★ | réclame | Transformer directement les devis en factures. | [E86] |
| 101 | Batappli | 4★ | réclame | Se demande si les informations clients affichées en page d'accueil sont partagées. | [E83] |
| 102 | Alobees | 5★ | aime | Crée des liens rapides et de qualité avec les artisans concernés. | [E28] |
| 103 | Finalcad | 1★ | déteste | Mails commerciaux continuent après désinscription, demandés au moins 5 fois. | [E31] |

### Mises à jour qui changent tout

| n° | appli | note | sens | ce qui est dit | code |
|---|---|---|---|---|---|
| 104 | Kalitics | 3★ | déteste | Après mise à jour, plus rien ne marche : écran noir, réinstallation inutile. | [E96] |
| 105 | Kalitics | 3★ | déteste | Après mise à jour, impossible de revenir à une version précédente sur iPhone 6 (iOS 12.5.4). | [E106] |
| 106 | Archireport | 1★ | déteste | Multiplication des mises à jour et des bugs répétés : patience à bout après plusieurs années. | [E38] |
| 107 | Finalcad | 4★ | aime | Retour après longue pause : beaucoup de fonctionnalités ajoutées, passage de Classic à One envisagé. | [E35] |
| 108 | Batappli | 5★ | aime | Mises à jour régulières avec des nouveautés. | [E87] |
| 109 | Kalitics | 1★ | déteste | Beaucoup d'avis signalent le même bug mais aucune mise à jour. | [E102] |
| 110 | Archireport | 5★ | aime | Mises à jour régulières qui prennent en compte les remarques des utilisateurs. | [E46] |

### Version téléphone contre version bureau

| n° | appli | note | sens | ce qui est dit | code |
|---|---|---|---|---|---|
| 111 | Batappli | 2★ | réclame | Mode paysage pour l'iPad. | [E77] |
| 112 | Batappli | 4★ | réclame | Mode paysage pour bien travailler sur tablette. | [E89] |
| 113 | Batappli | 2★ | déteste | Appli mobile réduite à la consultation de devis ; modification de devis introuvable malgré les captures. | [E69] |
| 114 | Batappli | 5★ | aime | Appli gratuite de consultation à distance : on ne peut pas créer, mais tout consulter ; elle prévient avant l'achat. | [E80] |
| 115 | Batappli | 5★ | aime | Suivi partout des devis, factures, comptes clients et tableaux de bord. | [E79] |
| 116 | Batappli | 5★ | aime | Devis urgent envoyé depuis l'étranger en deux minutes. | [E81] |
| 117 | Archireport | 5★ | aime | Synchronisation PC « un vrai plus » ; le téléphone sert quand la tablette ne sort pas. | [E46] |
| 118 | Archireport | 5★ | aime | Rédaction en direct sur iPad Pro 12,9 avec clavier français ; ne retarde pas les entreprises. | [E40] |
| 119 | Archireport | 4★ | aime | Compatible iPad Pro et Apple Pencil. | [E41] |
| 120 | Batappli | 3★ | réclame | Version mobile ou bureau « besoin de lifting » ; auteur a de nombreuses idées. | [E76] |
| 121 | Alobees | 2★ | déteste | Interface utilisateur « très lourde » (version actuelle). | [E1] |

### Prix

| n° | appli | note | sens | ce qui est dit | code |
|---|---|---|---|---|---|
| 122 | Archireport | 5★ | aime | 9 euros par mois, bien moins cher qu'Archipad, accessible quand on débute. | [E44] |
| 123 | Archireport | 5★ | aime | Comparatif avec Archipad abonnements pris : moins cher et meilleur. | [E51] |
| 124 | Alobees | 5★ | aime | « Un investissement dérisoire » rapporté au bénéfice. | [E8] |
| 125 | Archireport | 5★ | aime | Investissement remboursé dès la première semaine. | [E63] |
| 126 | Kalitics | 1★ | déteste | Au prix payé par le maître d'ouvrage, l'inaccessibilité est inadmissible. | [E99] |
| 127 | Batappli | 2★ | déteste | L'assistance technique est payante et la manipulation à distance « relativement technique ». | [E73] |
| 128 | Archireport | 4★ | aime | Prix acceptable pour un vrai outil de suivi, pas seulement la levée de réserves. | [E56] |

### Support

| n° | appli | note | sens | ce qui est dit | code |
|---|---|---|---|---|---|
| 129 | Alobees | 5★ | aime | Développeurs à l'écoute et présents dès qu'on les sollicite. | [E3] |
| 130 | Alobees | 5★ | aime | Support réactif et très compétent. | [E11] |
| 131 | Alobees | 5★ | aime | Équipes très réactives en cas de besoin. | [E25] |
| 132 | Alobees | 5★ | aime | Support personnalisé très réactif. | [E30] |
| 133 | Archireport | 5★ | aime | Chat en direct dans l'appli, réponse immédiate ; support rappelle au téléphone. | [E61] |
| 134 | Archireport | 5★ | aime | Assistance par chat, l'éditeur rappelle quand on le demande. | [E42] |
| 135 | Archireport | 5★ | aime | Appelé directement par le service technique ; remarques remontées à l'équipe. | [E39] |
| 136 | Archireport | 5★ | aime | Équipe d'une disponibilité rare, réponse à toute heure. | [E53] |
| 137 | Archireport | 5★ | aime | Après plusieurs années, la rapidité de réponse « défie toute concurrence ». | [E43] |
| 138 | Archireport | 5★ | aime | Équipe qui répond en délai très court aux questions et remarques. | [E58] |
| 139 | Kalitics | 1★ | déteste | Relances auprès du service technique sans effet. | [E108] |
| 140 | Kalitics | 1★ | déteste | Plusieurs relances, rien ne change. | [E101] |

### Autre

| n° | appli | note | sens | ce qui est dit | code |
|---|---|---|---|---|---|
| 141 | Finalcad | 5★ | réclame | Module de prise de notes et de CR de réunion à enrichir ; hub à construire. | [E34] |
| 142 | Archireport | 5★ | aime | Utilisable pour OPC, maître d'œuvre et AMO : une appli pour plusieurs métiers. | [E40] |
| 143 | Archireport | 4★ | aime | Veut un vrai outil de suivi (pas seulement des réserves) à prix acceptable. | [E56] |
| 144 | Archireport | 5★ | aime | Même appli pour les petits et pour les gros chantiers (jusqu'à plusieurs millions d'euros). | [E53] |
| 145 | Alobees | 5★ | aime | Tout regrouper en une seule appli facilite la vie. | [E20] |
| 146 | Batappli | 4★ | aime | Appli dédiée au bâtiment : il manque quelques options. | [E84] |

## Ce qui revient le plus

Comptage des points ci-dessus, par thème et par sens (trié par total décroissant).

| thème | aime | déteste | réclame | total |
|---|---|---|---|---|
| Hors ligne et synchronisation | 3 | 9 | 3 | 15 |
| Vitesse et plantages | 2 | 10 | 0 | 12 |
| Support | 10 | 2 | 0 | 12 |
| Signature et rapports | 9 | 2 | 1 | 12 |
| Photos et plans | 10 | 2 | 0 | 12 |
| Version téléphone contre version bureau | 6 | 2 | 3 | 11 |
| Nombre de touches et simplicité de prise en main | 9 | 2 | 0 | 11 |
| Connexion et compte | 0 | 11 | 0 | 11 |
| Check-lists, réserves et formulaires | 4 | 3 | 4 | 11 |
| Prix | 5 | 2 | 0 | 7 |
| Planning | 7 | 0 | 0 | 7 |
| Mises à jour qui changent tout | 3 | 4 | 0 | 7 |
| Client et intervenants | 2 | 2 | 3 | 7 |
| Autre | 5 | 0 | 1 | 6 |
| Pointage, heures et paie (aucun avis ne parle de GPS) | 3 | 0 | 2 | 5 |

Lecture : les trois thèmes qui font le plus de dégâts sont la synchronisation/dépendance au poste de bureau (9 « déteste » + 3 « réclame »), la connexion (11 « déteste », aucun « aime ») et les plantages/lenteurs (10 « déteste »). Les thèmes qui font aimer sont le support, les photos annotées sur plan, la simplicité, le planning et le gain de temps sur les rapports.

## Les 12 phrases d'utilisateurs les plus parlantes

1. « Le mode hors connexion est transparent et fiable. » [E34]
2. « Il faut juste que l'ordinateur soit allumé au bureau... » [E79]
3. « Les développeur ont t'ils déjà utilisé l appli sur chantier ? » [E69]
4. « Impossible d'ouvrir un plan en moins 5min » [E67]
5. « L'application crash en permanence depuis plus d'un mois » (levée de réserves bloquée) [E68]
6. « Une malfaçon est corrigée par l'artisan, on ne peut pas la valider !! » [E94]
7. « Gérer ses chantiers et planifier ses équipes devient un jeu d'enfant. » [E5]
8. « Fini la rédaction des PV au bureau. Tout est devenu instantané. » [E45, paraphrase proche du texte]
9. « Enfin un système qui permet de préparer facilement les feuilles de paie » [E23]
10. « Grâce à AR.Live les entreprises ne peuvent plus ne pas savoir » [E39]
11. « Je ne pars pas du chantier sans avoir envoyé mon CR » [E46]
12. « Plus de temps perdu pour une application qui est sensée t'en faire gagner. » [E95]

Note : les citations 8 et 11 sont des reprises quasi littérales raccourcies ; les autres sont dans le texte d'origine.

## Ce que les meilleurs avis décrivent

- Le rapport ou le planning sort du terrain sans ressaisie : compte-rendu envoyé avant de quitter le chantier (E42, E45, E46), 1h30 à 2h économisées (E62), 15 h par semaine (E63).
- Photo + annotation + pastille sur le plan, tout lié à la remarque (E40, E54, E58, E41).
- Un seul endroit pour plans, documents et planning, visible sur le téléphone (E19, E8, E40).
- Heures des ouvriers saisies sur téléphone qui alimentent la paie (E23, E21, E6).
- Prise en main en moins d'une semaine, y compris par des gens peu à l'aise (E11, E9, E5).
- Une équipe qui répond vite, rappelle, intègre les remarques (E3, E39, E43, E61, E47).
- Le client ou l'entreprise reçoit la remarque en direct et répond d'un clic (E39).
- Prix perçu comme dérisoire face au temps gagné (E8, E44, E62, E63).

## Ce qui fait partir les gens

- Application inutilisable : connexion impossible ou sans fin, réinitialisation qui plante (E93, E95, E98, E104, E105, E107, E108).
- Plantage ou lenteur sur le terrain pendant la levée de réserves (E32, E33, E67, E68, E78).
- Synchronisation incomplète ou perte de données visibles (E97, E102, E103, E101).
- Dépendance à un ordinateur de bureau allumé (E71, E72, E73, E82).
- Mise à jour qui casse tout, sans retour arrière (E96, E106, E38).
- Version mobile trop pauvre : consultation seule, pas de PDF, signature et saisie inutilisables (E69, E72, E74).
- Support injoignable malgré des relances (E108, E101, E102), ou payant (E73).
- Relances commerciales après désinscription (E31).

## 12 conséquences pour notre module Chantiers

1. Fonctionner hors ligne par défaut sur le toit, avec file d'attente et synchro automatique visible ; un état « en attente d'envoi » clair. Portent : E34, E49, E97, E103, E91.
2. Ne jamais dépendre d'un poste de bureau allumé : tout le serveur est dans le cloud, le téléphone voit les mêmes données que le bureau. Portent : E71, E72, E73, E82.
3. Connexion et réinitialisation du mot de passe à tester en premier (mode d'essai, message d'erreur lisible, jamais de chargement sans fin) ; une panne de connexion bloque tout. Portent : E93, E95, E98, E104, E105, E107, E108.
4. Photo prise dans le chantier, annotée en deux gestes, épinglée sur le plan ou sur le toit, rattachée à l'étape. Portent : E40, E41, E54, E58, E79, E36.
5. Un plan ou un document s'ouvre en moins de quelques secondes, même gros, et se met en cache sur le téléphone. Portent : E67, E19, E78.
6. Rapport/compte-rendu de visite généré tout seul à la fin et envoyé avant que l'équipe parte ; garder l'historique par visite sans écraser les anciennes remarques. Portent : E42, E45, E46, E62, E63, E36.
7. Clôture par signature client réellement utilisable au doigt, et réception/levée de réserve par l'artisan validable. Portent : E69, E94, E39.
8. Statuts de réserve lisibles par couleur (en cours, en attente de validation, rejetée, validée) avec filtre et export de suivi. Portent : E92, E94, E39.
9. Saisie des heures et déplacements par poseur sur téléphone, exportable vers la paie, avec paniers/zones/primes de trajet si pertinent pour le Maroc ; aucun avis du lot ne parle de GPS, donc ne pas en faire un argument central sans autre source. Portent : E23, E21, E6, E1.
10. Vue planning d'équipes accessible sur téléphone, simple pour le gérant comme pour les compagnons. Portent : E5, E6, E19, E26, E27, E17.
11. Mises à jour prévisibles : jamais de changement de disposition sans prévenir, version précédente disponible quelques jours, test de connexion avant publication ; support joignable (chat, rappel). Portent : E96, E106, E38, E47, E61, E3.
12. Version téléphone complète (créer, modifier, signer, joindre un PDF) plutôt qu'une simple consultation, et mode paysage sur tablette ; un lien de suivi pour le client avec statistiques d'avancement. Portent : E69, E74, E77, E89, E92, E80.

Aucune commande git n'a été lancée. Chaque affirmation ci-dessus s'appuie sur le fichier du lot lu en entier et sur les comptages affichés par commande dans cette session.
