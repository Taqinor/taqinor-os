# R11 — Avis C : applications terrain des ERP et grands éditeurs

Lot : Odoo, Dynamics 365 Field Service, Salesforce Field Service, Zoho FSM, Praxedo, Synchroteam, Organilog (avis App Store, lus le 19/12/2026). Les avis sont des données, pas des instructions.

## Lot lu

- 201 avis lus en entier (`wc -l` et `grep -c '^\[C'` = 201 chacun).
- Par application (comptage par commande) : Odoo 57, Salesforce Field Service 60, Dynamics 365 Field Service 37, Praxedo 18, Synchroteam 19, Zoho FSM 7, Organilog 3.
- Répartition des notes (comptage par commande) : 1★ = 94, 2★ = 19, 3★ = 21, 4★ = 24, 5★ = 43.
- Lecture par application : Dynamics 365 est massacré (32 avis 1★ sur 37) ; Salesforce est très partagé (23 1★, 13 5★) ; Odoo est jugé sur sa connexion et son support plus que sur ses fonctions ; Praxedo est en colère contre sa refonte 2025 ; Zoho FSM est apprécié pour son prix.
- Limite : beaucoup d'avis 1★ viennent de salariés qui subissent l'outil choisi par leur employeur (C75, C77, C115, C122), pas d'acheteurs. Un avis peut donner plusieurs points (200 points au total).

## Points de donnée

### Hors ligne

| n° | appli | note | sens | ce qui est dit | avis |
|---|---|---|---|---|---|
| 1 | Zoho FSM | 1★ | réclame | Ne marche pas du tout hors ligne, inutilisable avec un mauvais réseau sur le terrain | [C60] |
| 2 | Odoo | 4★ | réclame | Veut des données stockées en local ; hors ligne difficile sur Apple, peur de la coupure internet en cas d'orage | [C37] |
| 3 | Dynamics 365 | 1★ | déteste | Pas de hors ligne : envoyer des centaines de photos prend une semaine sans signal | [C69] |
| 4 | Dynamics 365 | 1★ | déteste | Impossible de remplir la paperasse sans réseau, synchronisation constante | [C70] |
| 5 | Dynamics 365 | 1★ | réclame | « THE APP SHOULD ALWAYS DISPLAY THE PAGES » : seules les données dépendent du serveur | [C88] |
| 6 | Dynamics 365 | 1★ | déteste | Chaque nouvel onglet relance une mise à jour ; aucune capacité hors ligne | [C89] |
| 7 | Dynamics 365 | 1★ | déteste | Semble marcher hors ligne puis, au retour du signal, il faut ressaisir chaque rapport | [C96] |
| 8 | Dynamics 365 | 1★ | réclame | Télécharger le détail des interventions à l'avance pour les zones sans réseau | [C99] |
| 9 | Dynamics 365 | 1★ | déteste | Ne marche qu'en wifi ; l'ancien outil (MCompanion) marchait hors ligne | [C92] |
| 10 | Dynamics 365 | 1★ | déteste | Ne charge pas sans pleine couverture mobile | [C81] |
| 11 | Dynamics 365 | 1★ | déteste | Mise à jour hors ligne avant le travail, mais en quelques heures l'app a de nouveau des soucis | [C67] |
| 12 | Dynamics 365 | 5★ | aime | Hors ligne, GPS, étapes guidées, base de connaissances : « has everything I need » | [C101] |
| 13 | Salesforce FS | 3★ | déteste | Se dit conçue pour le hors ligne mais ne charge rien sans réseau | [C108] |
| 14 | Salesforce FS | 5★ | aime | Flux hors ligne qui guident le technicien, sans formation, bouton ajouté en quelques clics | [C142] |
| 15 | Salesforce FS | 2★ | déteste | Le mode hors ligne fait planter le rapport de service en pleine intervention | [C118] |
| 16 | Praxedo | 5★ | réclame | Sans réseau dans certains secteurs on ne peut rien faire | [C178] |
| 17 | Praxedo | 4★ | réclame | Garder l'historique des interventions passées après déconnexion/reconnexion | [C172] |
| 18 | Salesforce FS | 1★ | déteste | Il faut laisser l'app ouverte pour finir d'envoyer le compte rendu ; si on la quitte, elle plante | [C120] |
| 19 | Salesforce FS | 1★ | déteste | Synchro de 10 min dans le froid ; annuler la synchro est le seul moyen, données perdues | [C111] |
| 20 | Salesforce FS | 2★ | déteste | Erreurs de synchro bloquent les mises à jour ; les effacer fait perdre les données à ressaisir | [C112] |

### Photos

| n° | appli | note | sens | ce qui est dit | avis |
|---|---|---|---|---|---|
| 21 | Dynamics 365 | 1★ | déteste | Photos envoyées une par une seulement ; réclame l'envoi groupé | [C69] |
| 22 | Salesforce FS | 1★ | déteste | Impossible d'envoyer plus d'une photo à la fois sans erreur de synchro | [C133] |
| 23 | Salesforce FS | 1★ | déteste | Trop d'étapes pour ajouter des photos, l'app redemande à chaque fois | [C117] |
| 24 | Dynamics 365 | 2★ | déteste | Après une mise à jour, impossible d'ajouter une image à l'intervention (erreur de version) | [C90] |
| 25 | Praxedo | 3★ | déteste | Bug photo : chaque clic ajoute des cases vides tant qu'on ne fait pas retour | [C162] |
| 26 | Praxedo | 1★ | aime | Seul point positif : sur iOS on peut enfin ajouter des pièces jointes | [C164] |
| 27 | Salesforce FS | 5★ | réclame | La synchro des photos doit s'améliorer : restent en synchro le lendemain | [C160] |
| 28 | Salesforce FS | 4★ | réclame | Voir en temps réel ce que le collègue a posté sur les photos | [C156] |
| 29 | Odoo | 4★ | réclame | Pouvoir attacher des photos | [C57] |
| 30 | Odoo | 1★ | déteste | Impossible de charger des documents par la photothèque ou l'appareil en direct | [C11] |
| 31 | Odoo | 2★ | déteste | PDF joint : coincé sans retour ; autre pièce jointe : plantage | [C1] |
| 32 | Salesforce FS | 5★ | déteste | Plusieurs niveaux à ouvrir pour atteindre photos, notes de site, contact | [C147] |

### Vitesse et plantages

| n° | appli | note | sens | ce qui est dit | avis |
|---|---|---|---|---|---|
| 33 | Dynamics 365 | 1★ | déteste | Tâche simple = 14 écrans, 3 menus inutiles, attente, perte de place, ressaisie | [C65] |
| 34 | Dynamics 365 | 1★ | réclame | Appli lean, guidée par le processus, n'affiche que l'utile, remplit la saisie à la place de l'utilisateur | [C66] |
| 35 | Dynamics 365 | 1★ | déteste | Après validation, renvoi à l'accueil puis 4 à 6 écrans pour revenir ; données non fiables | [C68] |
| 36 | Dynamics 365 | 1★ | déteste | La saisie de temps gèle et perd tout avant l'enregistrement | [C73] |
| 37 | Dynamics 365 | 3★ | déteste | Bloquée au chargement, réinstallation plusieurs fois par mois | [C72] |
| 38 | Dynamics 365 | 1★ | déteste | Plantages, travail effacé, erreurs sans cause | [C86] |
| 39 | Dynamics 365 | 1★ | déteste | Vide la batterie, fonctions fréquentes cachées, écran qui saute | [C93] |
| 40 | Dynamics 365 | 1★ | déteste | Le téléphone chauffe beaucoup (récit humoristique) | [C97] |
| 41 | Salesforce FS | 1★ | déteste | Carte qui plante, blocage, réinstallation chaque semaine | [C102] |
| 42 | Salesforce FS | 1★ | déteste | Plante pendant la saisie d'heures ; après redémarrage on ne peut pas vérifier ce qui a été saisi | [C103] |
| 43 | Salesforce FS | 1★ | déteste | Pointage de 5 min devient 1 h ; gel, perte d'infos, envoi raté | [C121] |
| 44 | Salesforce FS | 1★ | déteste | 15 min d'attente pour générer le rapport avant la signature | [C126] |
| 45 | Salesforce FS | 3★ | déteste | 10 à 30 min pour clore un appel ; rapide sur ordinateur portable | [C125] |
| 46 | Salesforce FS | 1★ | déteste | Très lente, écrans qui mettent longtemps à charger | [C127] |
| 47 | Salesforce FS | 1★ | déteste | Plante ou ne charge pas ; seule la réinstallation aide | [C134] |
| 48 | Salesforce FS | 2★ | déteste | Mode « gel » après une erreur de temps ; il faut « clear freeze » pour mettre à jour | [C122] |
| 49 | Synchroteam | 1★ | déteste | Applis lourdes, mal optimisées, très gourmandes en batterie | [C181] |
| 50 | Synchroteam | 1★ | déteste | Lente, plante tous les jours | [C186] |
| 51 | Synchroteam | 3★ | déteste | Suspicion de forte consommation de batterie | [C190] |
| 52 | Praxedo | 1★ | déteste | 25 clics pour ouvrir une intervention, 25 pour passer à la suivante | [C163] |
| 53 | Praxedo | 3★ | déteste | Application très lente sur iOS | [C168] |
| 54 | Praxedo | 4★ | aime | Les ralentissements ont été résolus | [C172] |
| 55 | Praxedo | 5★ | aime | Mieux optimisée pour iOS que la précédente | [C171] |
| 56 | Zoho FSM | 5★ | aime | Appli devenue un outil clé, s'améliore à chaque version | [C61] |
| 57 | Odoo | 5★ | aime | Plus fluide après une version, vidéo qui saccadait corrigée | [C44] |
| 58 | Odoo | 5★ | aime | Même vitesse et mêmes fonctions que la page web | [C46] |
| 59 | Odoo | 4★ | aime | Charge beaucoup de données très vite | [C37] |

### Nombre de touches

| n° | appli | note | sens | ce qui est dit | avis |
|---|---|---|---|---|---|
| 60 | Zoho FSM | 2★ | déteste | Sept écrans pour trouver l'info, impossible de clore un rendez-vous | [C58] |
| 61 | Salesforce FS | 1★ | réclame | Statut en un seul tap ; actuellement double balayage puis une action à la fois | [C102] |
| 62 | Salesforce FS | 1★ | déteste | Trop de clics, ne retient pas le nom, « quick action » lente avec 8 options inutiles avant | [C104] |
| 63 | Salesforce FS | 2★ | déteste | Après « fin de journée », redemande une autre feuille de temps | [C128] |
| 64 | Salesforce FS | 1★ | déteste | 3 à 4 fois plus de clics qu'un autre outil, infos cachées dans plusieurs onglets | [C123] |
| 65 | Salesforce FS | 1★ | déteste | 17 menus ; services non groupés, rien ne se reporte d'un bon de travail à l'autre | [C106] |
| 66 | Salesforce FS | 1★ | déteste | Clore un appel demande trop d'étapes alors que quelques secondes suffiraient | [C131] |
| 67 | Salesforce FS | 3★ | aime | Interface simple, facile de passer d'un appel à l'autre | [C107] |
| 68 | Salesforce FS | 2★ | réclame | Statuts cachés dans un menu, oubliés ; pop-up selon la position ; clavier numérique pour champs chiffrés | [C118] |
| 69 | Salesforce FS | 4★ | réclame | Ne pas enregistrer automatiquement une étape ; retour arrière a bloqué la tâche en « impossible » | [C138] |
| 70 | Praxedo | 5★ | aime | Plus de fiches papier perdues ou illisibles ; après quelques fiches, « un jeu d'enfant » | [C174] |
| 71 | Praxedo | 1★ | déteste | Cases remplies restent orange, il faut recliquer pour passer au vert ; données parfois effacées | [C167] |
| 72 | Praxedo | 1★ | déteste | Tout est blanc, sections non délimitées, aucun repère au moment de clôturer | [C166] |
| 73 | Praxedo | 1★ | déteste | Trop blanche, pas de couleur pour distinguer menus et sous-menus | [C164] |

### Planning

| n° | appli | note | sens | ce qui est dit | avis |
|---|---|---|---|---|---|
| 74 | Salesforce FS | 1★ | déteste | Le calendrier ne montre pas les indisponibilités, week-ends coupés, modifier une absence = tout refaire | [C110] |
| 75 | Salesforce FS | 1★ | déteste | Le bandeau de jours avec points d'interventions a disparu ; il faut cliquer chaque jour | [C113] |
| 76 | Salesforce FS | 3★ | réclame | Calendrier sans le mois ; veut synchro avec Outlook | [C135] |
| 77 | Salesforce FS | 4★ | réclame | Voir ses indisponibilités dans le calendrier pour vérifier la saisie | [C149] |
| 78 | Salesforce FS | 5★ | réclame | Afficher le jour abrégé (lun, mer) avec la date | [C146] |
| 79 | Salesforce FS | 5★ | déteste | Les points bleus du planning se décalent de jour, une fois en retard | [C150] |
| 80 | Salesforce FS | 5★ | aime | Détail du travail, heure, lieu, carte et durée du trajet ; calendrier clair | [C139] |
| 81 | Salesforce FS | 5★ | aime | Choix de l'appli de carte (Google Maps, Waze) | [C140] |
| 82 | Salesforce FS | 5★ | réclame | La carte doit connaître le véhicule (camion : hauteur, poids) | [C141] |
| 83 | Salesforce FS | 4★ | réclame | Marquer le contact principal, changer l'heure du rendez-vous, appeler/écrire depuis l'écran principal | [C153] |
| 84 | Salesforce FS | 4★ | réclame | Numéro de bon de travail visible dans la liste, plus une recherche | [C155] |
| 85 | Salesforce FS | 3★ | réclame | Recherche dans la planification pour retrouver une intervention passée ou future | [C114] |
| 86 | Dynamics 365 | 1★ | déteste | Changements de planning en temps réel en retard ou perdus, reconfiguration chaque heure | [C71] |
| 87 | Dynamics 365 | 2★ | déteste | Montre rarement ce qui est assigné pour la journée | [C76] |
| 88 | Salesforce FS | 1★ | déteste | Impossible de décaler un rendez-vous ; alerte de retard si pas « en route » | [C115] |
| 89 | Praxedo | 3★ | réclame | Onglet carte des interventions en bas de page, pas en haut à droite | [C162] |
| 90 | Praxedo | 5★ | réclame | Vue des interventions par semaine comme dans l'ancienne version | [C171] |
| 91 | Praxedo | 1★ | réclame | Choisir un seul GPS (Waze) ; numéro de l'adresse directement accessible | [C166] |
| 92 | Praxedo | 3★ | réclame | Choisir le GPS par défaut comme dans la version précédente | [C168] |
| 93 | Synchroteam | 5★ | aime | Journées organisées, plus de rendez-vous ratés | [C198] |
| 94 | Synchroteam | 5★ | aime | 30 techniciens en temps réel, formulaires faciles à personnaliser | [C196] |
| 95 | Salesforce FS | 4★ | déteste | Alerte d'affectation à 3h30 du matin, impossible de régler | [C158] |
| 96 | Salesforce FS | 3★ | réclame | Son de notification : l'app sur tablette ne sonne pas, veut un choix de sonnerie | [C107] |
| 97 | Praxedo | 3★ | réclame | Copier-coller dans la description ; numéro et e-mail cliquables | [C162] |

### Pointage et GPS

| n° | appli | note | sens | ce qui est dit | avis |
|---|---|---|---|---|---|
| 98 | Salesforce FS | 3★ | réclame | Pouvoir se « déconnecter » pour arrêter le partage de position avec l'employeur | [C108] |
| 99 | Praxedo | 1★ | déteste | Géolocalisation imposée, ressentie comme surveillance constante ; question à la CNIL | [C165] |
| 100 | Praxedo | 1★ | déteste | Limitation GPS selon la zone jugée pénible | [C163] |
| 101 | Salesforce FS | 1★ | déteste | Obligation de pointer « en route » / « en cours » devant le client, sentiment d'être surveillé | [C115] |
| 102 | Dynamics 365 | 1★ | déteste | Heures qui changent plusieurs fois, annulation qui laisse les heures, il faut enregistrer deux fois | [C74] |
| 103 | Salesforce FS | 2★ | déteste | L'app corrige les heures saisies (roue qui tourne) et ne reconnaît pas le début de semaine | [C132] |
| 104 | Synchroteam | 2★ | réclame | Voir ses heures de la semaine ; temps de trajet modifiable ; app bloquée pendant le trajet | [C180] |
| 105 | Salesforce FS | 5★ | aime | Voit toutes ses heures effectuées sur les années | [C157] |
| 106 | Salesforce FS | 4★ | réclame | Pouvoir enregistrer les heures des visites planifiées | [C143] |
| 107 | Odoo | 3★ | réclame | Retrouver le chronomètre début/fin au niveau projet/tâche | [C21] |

### Check-lists et formulaires

| n° | appli | note | sens | ce qui est dit | avis |
|---|---|---|---|---|---|
| 108 | Zoho FSM | 4★ | déteste | La correction automatique du clavier gêne le résumé du rapport de service | [C63] |
| 109 | Salesforce FS | 4★ | réclame | Saisie en tableau pour les données de type tableur | [C145] |
| 110 | Salesforce FS | 3★ | déteste | Création de fiche impossible sur iPhone selon un avis | [C184] |
| 111 | Synchroteam | 5★ | aime | Très personnalisable pour tous les métiers | [C197] |
| 112 | Organilog | 5★ | aime | Extrêmement complet, tout est modulable | [C201] |
| 113 | Organilog | 5★ | aime | Très simple, gain de temps réel | [C200] |
| 114 | Salesforce FS | 3★ | réclame | Scanner un code-barres pour remplir des champs | [C124] |

### Signature et rapports

| n° | appli | note | sens | ce qui est dit | avis |
|---|---|---|---|---|---|
| 115 | Salesforce FS | 1★ | déteste | Devis impossibles à générer ; panne globale de génération de PDF | [C109] |
| 116 | Dynamics 365 | 1★ | déteste | Rapport de service pour le client lent et fragile | [C78] |
| 117 | Synchroteam | 1★ | réclame | Rapports limités à une semaine, fonctions manquantes | [C182] |
| 118 | Synchroteam | 4★ | déteste | Rapports cassés après la dernière version | [C194] |
| 119 | Praxedo | 5★ | aime | Fiches numériques à la place du papier | [C174] |
| 120 | Odoo | 2★ | aime | Rendez-vous et signatures sont ce qui marche bien | [C14] |

### Client

| n° | appli | note | sens | ce qui est dit | avis |
|---|---|---|---|---|---|
| 121 | Salesforce FS | 3★ | réclame | Voir les notes des techniciens précédents pour un client ; on appelle le bureau à chaque fois | [C119] |
| 122 | Praxedo | 4★ | réclame | Historique par site ou chaufferie pour le technicien | [C177] |
| 123 | Dynamics 365 | 1★ | déteste | Expérience client « appalling », problème de conformité | [C82] |
| 124 | Odoo | 5★ | aime | Envoi de factures depuis l'app, aide pour les problèmes d'envoi | [C55] |
| 125 | Salesforce FS | 5★ | réclame | Contact, photos, notes de site au premier niveau | [C147] |

### Mises à jour

| n° | appli | note | sens | ce qui est dit | avis |
|---|---|---|---|---|---|
| 126 | Dynamics 365 | 1★ | déteste | Mise à jour pensée pour le bureau : l'app terrain est devenue mauvaise, on envoie les données par e-mail | [C75] |
| 127 | Dynamics 365 | 1★ | déteste | Chaque mise à jour pire ; désinstaller/réinstaller pour valider les feuilles de temps | [C77] |
| 128 | Dynamics 365 | 1★ | déteste | Mises à jour fréquentes, chacune aggrave l'app | [C80] |
| 129 | Dynamics 365 | 1★ | déteste | Après mise à jour, ne peut plus mettre les bons en cours ; achevé repasse en planifié sans temps | [C83] |
| 130 | Dynamics 365 | 1★ | déteste | Chaque mise à jour rend l'usage plus difficile | [C94] |
| 131 | Dynamics 365 | 2★ | déteste | Après mise à jour, app 3 fois plus lente | [C90] |
| 132 | Salesforce FS | 1★ | déteste | Avec chaque mise à jour, pire | [C104] |
| 133 | Salesforce FS | 3★ | déteste | Chaque patch bloque le bouton « fermer » pendant un moment | [C108] |
| 134 | Praxedo | 1★ | déteste | Nouvelle version vécue comme régression : l'ancienne marchait mieux | [C163] |
| 135 | Praxedo | 1★ | déteste | Nouvelle version blanche, lente ; ancienne plus fluide et mieux délimitée | [C164] |
| 136 | Praxedo | 3★ | déteste | La mise à jour a corrigé les jours en anglais mais créé un bug photo | [C162] |
| 137 | Synchroteam | 4★ | déteste | Nouvelle version : l'app ne répond plus sur mobile alors que le bureau marche | [C194] |
| 138 | Synchroteam | 3★ | déteste | Se ferme à l'ouverture depuis la dernière mise à jour | [C187] |
| 139 | Synchroteam | 3★ | réclame | Appli pro restée en anglais | [C193] |
| 140 | Odoo | 1★ | déteste | App non mise à jour avec les dernières versions, aucun avantage sur le web | [C30] |

### Version téléphone et bureau

| n° | appli | note | sens | ce qui est dit | avis |
|---|---|---|---|---|---|
| 141 | Odoo | 1★ | déteste | Pas de filtres ni de recherche dans les ventes ; affichage différent mobile/tablette/ordinateur | [C2] |
| 142 | Odoo | 3★ | déteste | Fonctions de base du site absentes (notes sur commande, duplication) | [C9] |
| 143 | Odoo | 3★ | déteste | Identique au site, peu ergonomique | [C10] |
| 144 | Odoo | 2★ | déteste | Rapports à lire en mode horizontal, boutons cachés sur l'écran du téléphone | [C25] |
| 145 | Odoo | 1★ | déteste | Non adaptée au mobile | [C31] |
| 146 | Odoo | 4★ | réclame | Interface plus tactile et plus iOS | [C50] |
| 147 | Odoo | 5★ | aime | Presque tout ce qu'on fait sur ordinateur | [C51] |
| 148 | Odoo | 5★ | aime | Pas d'app dédiée : les modifications de personnalisation apparaissent sur le mobile | [C52] |
| 149 | Odoo | 5★ | aime | Utiliser Odoo en déplacement sans ordinateur | [C49] |
| 150 | Odoo | 4★ | déteste | Navigation à chercher sur téléphone, une fois trouvée c'est bien | [C37] |
| 151 | Zoho FSM | 2★ | réclame | Mode paysage iPad pour les ingénieurs terrain | [C59] |
| 152 | Synchroteam | 2★ | réclame | Version iPad en paysage | [C183] |
| 153 | Salesforce FS | 5★ | aime | Apporte la version bureau sur le smartphone | [C144] |
| 154 | Salesforce FS | 1★ | réclame | Version accessible depuis un ordinateur | [C110] |
| 155 | Dynamics 365 | 1★ | déteste | Rendue mauvaise par la mise à jour pour le bureau | [C75] |

### Connexion

| n° | appli | note | sens | ce qui est dit | avis |
|---|---|---|---|---|---|
| 156 | Odoo | 3★ | réclame | Lien « mot de passe oublié » absent de l'écran de connexion | [C4] |
| 157 | Odoo | 1★ | déteste | Reconnexion complète avec double authentification à chaque lancement | [C18] |
| 158 | Odoo | 1★ | déteste | Mot de passe refusé sans demander le code 2FA | [C22] |
| 159 | Odoo | 1★ | déteste | Connexion impossible après fermeture, réinstallation nécessaire | [C23] |
| 160 | Odoo | 1★ | déteste | Connexion impossible alors que l'ordinateur marche avec les mêmes codes | [C14] |
| 161 | Odoo | 1★ | déteste | Impossible de se connecter, même version après version d'iOS | [C19] |
| 162 | Odoo | 1★ | déteste | Reboucle sur la page de connexion avec compte hébergé | [C28] |
| 163 | Odoo | 1★ | déteste | Erreur de connexion depuis trois ans | [C34] |
| 164 | Odoo | 4★ | réclame | Connexion OAuth comme sur le web | [C42] |
| 165 | Odoo | 1★ | réclame | Authentification fédérée absente | [C32] |
| 166 | Odoo | 1★ | déteste | Ne marche qu'avec le cloud d'Odoo, pas son propre serveur | [C26] |
| 167 | Dynamics 365 | 1★ | déteste | Boucle de connexion sans fin avec l'authentificateur | [C85] |
| 168 | Dynamics 365 | 1★ | déteste | « Appareil non enregistré », plusieurs vérifications pour avancer | [C91] |
| 169 | Synchroteam | 2★ | déteste | Déconnexions quotidiennes, Face ID ne marche pas | [C188] |
| 170 | Synchroteam | 1★ | déteste | Se déconnecte, empreinte inopérante, un seul appareil | [C189] |
| 171 | Salesforce FS | 5★ | réclame | Délai plus long avant de redemander Face ID à chaque changement d'app | [C152] |

### Prix

| n° | appli | note | sens | ce qui est dit | avis |
|---|---|---|---|---|---|
| 172 | Odoo | 1★ | déteste | App réservée à Enterprise, absente de la Community | [C3] |
| 173 | Odoo | 1★ | déteste | Contrat long, intégration de 50 à 100 k$, non remboursable | [C5] |
| 174 | Odoo | 2★ | déteste | Facturation par utilisateur à 25 $ découverte après coup | [C7] |
| 175 | Odoo | 1★ | déteste | Test gratuit qui montre les limites et renvoie au forfait le plus cher | [C24] |
| 176 | Zoho FSM | 5★ | aime | Abordable, très personnalisable même si l'interface est moins belle | [C62] |
| 177 | Zoho FSM | 4★ | aime | Moins polie mais beaucoup de valeur pour le prix | [C64] |
| 178 | Odoo | 5★ | aime | Tarifs adaptés aux très petites entreprises, évolutions régulières | [C39] |
| 179 | Synchroteam | 1★ | déteste | Prix élevé + coût par utilisateur pour une ergonomie faible | [C181] |
| 180 | Synchroteam | 2★ | déteste | Solution onéreuse, doit être facile pour les techniciens | [C183] |

### Support

| n° | appli | note | sens | ce qui est dit | avis |
|---|---|---|---|---|---|
| 181 | Odoo | 1★ | déteste | Pas de réponse du support, pas de PEPPOL malgré la promesse | [C12] |
| 182 | Odoo | 1★ | déteste | Support injoignable, factures perdues | [C15] |
| 183 | Odoo | 1★ | déteste | Toujours en attente de réponse du support | [C17] |
| 184 | Odoo | 1★ | déteste | Le chargé de compte renvoie au contrat | [C35] |
| 185 | Salesforce FS | 1★ | déteste | L'opérateur promet de rappeler, jamais ; il faut tout refaire | [C137] |
| 186 | Salesforce FS | 1★ | déteste | Assistance téléphone et mail inefficace | [C113] |
| 187 | Synchroteam | 1★ | déteste | Support très lent, des semaines pour résoudre un problème | [C182] |
| 188 | Organilog | 5★ | aime | Appui technique très présent, échanges réguliers avec les modérateurs | [C199] |
| 189 | Odoo | 5★ | aime | Formation par l'intégrateur recommandée | [C38] |
| 190 | Odoo | 5★ | aime | Le support aide pour la connexion | [C54] |

### Autre

| n° | appli | note | sens | ce qui est dit | avis |
|---|---|---|---|---|---|
| 191 | Odoo | 3★ | déteste | Lecteur de codes-barres sur iPhone : la caméra s'ouvre mais ne scanne pas | [C13] |
| 192 | Odoo | 2★ | déteste | Scanner sans cadre de visée sur iPhone 13 | [C16] |
| 193 | Odoo | 1★ | déteste | Scanner instable (écran blanc, caméra une seconde) | [C20] |
| 194 | Odoo | 4★ | réclame | Plus de types de codes-barres, choix de l'objectif de la caméra | [C40] |
| 195 | Synchroteam | 1★ | déteste | Scanner réussi environ 25 % du temps | [C191] |
| 196 | Salesforce FS | 4★ | déteste | Icône ressemblant à une appli de rencontre | [C151] |
| 197 | Odoo | 4★ | réclame | Numéro de téléphone cliquable pour les contacts | [C41] |
| 198 | Odoo | 5★ | aime | Parfait pour un restaurant, stable | [C48] |
| 199 | Salesforce FS | 4★ | déteste | Texte violet illisible en mode sombre | [C145] |
| 200 | Odoo | 5★ | aime | Stable car basée sur l'ERP complet | [C38] |

## Ce qui revient le plus

Comptage des 200 points, par thème et par sens (trié par total).

| thème | aime | déteste | réclame | total |
|---|---|---|---|---|
| Vitesse et plantages | 6 | 20 | 1 | 27 |
| Planning | 4 | 7 | 13 | 24 |
| Hors ligne | 2 | 12 | 6 | 20 |
| Connexion | 0 | 12 | 4 | 16 |
| Mises à jour | 0 | 14 | 1 | 15 |
| Version téléphone et bureau | 4 | 7 | 4 | 15 |
| Nombre de touches | 2 | 9 | 3 | 14 |
| Photos | 1 | 8 | 3 | 12 |
| Autre | 2 | 6 | 2 | 10 |
| Pointage et GPS | 1 | 5 | 4 | 10 |
| Support | 3 | 7 | 0 | 10 |
| Prix | 3 | 6 | 0 | 9 |
| Check-lists et formulaires | 3 | 2 | 2 | 7 |
| Signature et rapports | 2 | 3 | 1 | 6 |
| Client | 1 | 1 | 3 | 5 |

Total par sens : aime 34, déteste 119, réclame 47.

À retenir : les plantages/lenteurs, les mises à jour qui cassent, la connexion et le hors ligne forment l'essentiel des plaintes. Ces avis viennent d'outils lourds ; le lot dit surtout ce qu'il ne faut PAS faire.

## Les 12 phrases d'utilisateurs les plus parlantes

1. « THE APP SHOULD ALWAYS DISPLAY THE PAGES. The data is what is dependent on the server. » [C88]
2. « Good luck uploading 100's of photos because you'll be onsite for over a week.. » [C69]
3. « you need to restart and fill in every job report you just did » [C96]
4. « Offline is fully supported which is key for a Field Service organization. » [C142]
5. « It is simple to use, no training required. » [C142]
6. « Work management applications should be lean , process driven, only show you the information that you need to know » [C66]
7. « I shouldn’t have to tap and scroll 20 times to get to one item. » [C102]
8. « il n'y a plus de documents papier à remplir qui se perde et qui sont illisible » [C174]
9. « I have never felt so micro managed in my life. » [C115]
10. « Il faut cliquer 25 fois pour ouvrir une intervention » [C163]
11. « designed from the ground up, with consultation by people who would actually use it » [C133]
12. « peut donner le sentiment d’être constamment surveillé sur son lieu de travail » [C165]

## Ce que les meilleurs avis décrivent

- Un hors ligne réel, avec parcours guidé et sans formation (C142, C101).
- Des fiches numériques qui remplacent le papier perdu ou illisible (C174, C196).
- Des formulaires personnalisables par métier (C196, C197, C201, C62).
- Un planning clair avec détail du travail, lieu, carte et durée du trajet, et choix de l'appli GPS (C139, C140, C198).
- Une appli qui suit le web et se met à jour avec lui (C51, C52, C46).
- Une appli rapide au chargement (C37, C44, C171).
- Un support présent et des échanges réguliers (C199, C38, C55).
- Un prix raisonnable, même avec une interface moins belle (C62, C64, C39).

## Ce qui fait partir les gens

- Plantages, gels et pertes de saisie, avec réinstallation comme seul remède (C72, C73, C102, C134, C122).
- Mises à jour qui aggravent l'app ou déplacent tout (C77, C80, C94, C163, C164).
- Trop de clics et d'écrans pour clore une intervention (C65, C106, C163, C123).
- Hors ligne absent ou trompeur (C60, C69, C96, C108).
- Connexion cassée : 2FA, boucle de connexion, déconnexions (C18, C22, C85, C188).
- Sentiment de surveillance par le GPS et le pointage forcé (C165, C115, C108).
- Support injoignable ou lent (C12, C17, C137, C182).
- Prix et contrat surprenants (C3, C5, C7).

## 12 conséquences pour notre module Chantiers

1. Tout le parcours du chef d'équipe doit marcher sans réseau (pages affichées toujours, données en file d'attente), sur un chantier de toiture sans signal. Portent : C88, C60, C142, C96, C99.
2. Prévoir une file d'envoi visible : ce qui est enregistré, ce qui attend, ce qui a échoué, sans jamais ressaisir. Portent : C96, C111, C112, C120, C103.
3. Photos : sélection multiple et envoi groupé en arrière-plan, reprise après coupure, un seul geste pour joindre. Portent : C69, C133, C117, C160, C162.
4. Clore une étape en un tap : statut visible en haut, pas de questions répétées. Portent : C102, C118, C128, C131, C163.
5. Sauvegarde automatique du brouillon à chaque champ : un plantage ou un retour arrière ne perd rien. Portent : C73, C86, C103, C138, C167.
6. Check-lists par type de chantier, reportées d'une étape à l'autre (pas de ressaisie du client, du nom, des services). Portent : C106, C104, C196, C201, C174.
7. Planning lisible : jour et date, indisponibilités visibles, vue semaine, recherche, numéro du chantier dans la liste. Portent : C110, C146, C171, C155, C114, C113.
8. Appeler, écrire et ouvrir l'itinéraire d'un tap, avec choix de l'appli GPS (Waze, Google Maps). Portent : C153, C140, C166, C168, C162.
9. Pointage et position : activés par le chef d'équipe, jamais continus, avec un bouton clair pour arrêter ; expliquer à quoi ça sert. Portent : C165, C108, C115, C163.
10. Mises à jour sans surprise : ne pas déplacer les boutons, annoncer les changements, garder l'ancien chemin un temps. Portent : C163, C164, C113, C77, C94.
11. Rapport et signature client qui se génèrent hors ligne en quelques secondes, en français. Portent : C126, C109, C78, C174, C193.
12. Connexion simple et durable (reste ouverte, Face ID fiable, mot de passe oublié sur l'écran, double authentification une fois) ; support humain et réactif. Portent : C4, C18, C188, C189, C199, C12.
