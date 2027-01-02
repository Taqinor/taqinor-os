# Essai 4, part liste / vitesse / rôles / console : PAS PRÊTE

Code servi 2555fddc4, relu en cours de route, la dernière fois à 07:01 UTC : inchangé. ERP d'essai seulement. Rien supprimé ; je n'ai agi que sur mes leads « Essai4L ».

## Bloquants
1. **Depuis la fiche, on ne peut plus sortir de « Signé ».** Étape « Devis envoyé » ou « Relance », « Ramener » : rien 3 à 6 s, puis « La fiche a changé depuis son ouverture. Rechargez-la… » (409), 3 essais sur 3, 2 leads, page rechargée, personne d'autre dessus. Pendant ce temps le bloc « Devis » dit « 1 envoyé », « Enregistré » en vert, alors que le devis est toujours accepté : information fausse. Du tableau et de la liste, le même retour passe. Captures 27a-7000.png, 27b-7000.png.
2. **Téléphone, tableau, « Déplacer vers… » : le sous-menu sort de l'écran à gauche** (x = -23 à 390, -51 à 358). À 358, « Signé… » et « Froid… » sont invisibles : on choisit une étape sans la lire. 3 essais. Captures 25-358dark-sousmenu.png, 25-390light-sousmenu.png.
3. **Barre du téléphone de la fiche à quatre boutons : ne tient pas.** À 358, « Appeler » est coupé de 33 px, on lit « App » ; à 390, 1 px dehors, sans marge à droite. 8 ouvertures. Captures 20-358lightMasseF.png, 20-390lightMasseF.png.

Gravité au sens du brief : le 1 est majeur. Les 2 et 3 sont des coupures au téléphone ; je les mets ici parce que le 2 fait choisir à l'aveugle et que le 3 était une question posée. Non tenus sans bloquer : vitesse (7 s au lieu de 3), 115, 064, 176.

## Comptes
TENUE 20 ; NON TENUE 5 (064, 115, 121, 176, 247), plus la barre du téléphone ; PAS JOUÉE en entier 1 (111). Saisie express et page Clients, sans numéro de tâche : tenues.

## Tâches
| Tâche | Verdict | Vu | Preuve |
|---|---|---|---|
| 064 | NON TENUE | « Nou » 718 à 2351 ms, « casablanca » 608 à 1880, « Essai4L » 492 à 640, « 0661 » 359 à 370, « ben mohamed » 226 à 252 (réseau compris, environ 170 ms) ; cible 300 | 05-vitesse.json |
| 111 | PAS JOUÉE en entier | 0 relecture de la liste, défilement et sélection gardés. Plus de 25 lignes cochées : pas joué, pas assez de leads à moi | 11-reste-p2-1366dark.json |
| 115 | NON TENUE | devis à deux options : PDF et liste des devis 38 900 et 56 100 ; ligne du devis sur la fiche du lead et fiche client : 56 100 seul. Devis accepté : même montant partout | 12c-fiche.png, 12c-client.png |
| 121 | NON TENUE | clause « au doigt » : sous-menu hors de l'écran (bloquant 2). Clavier, « Annuler », confirmation du recul : bons | 25-358dark-sousmenu.png |
| 125 | TENUE | retour de la liste, 2 passes | 07-liste-p1-1440light.json |
| 128 | TENUE | jamais « aucun lead » à tort pendant la lecture | 10-lecture-p1-1440.json |
| 161, 163, 165 | TENUES | nombres exacts ; « Tout montrer » puis « Revenir à ma vue » | 07-liste-p1-1440light.json |
| 168 | TENUE | Importer se ferme, doublons en 4 à 8 s, saisie express, tient à 390. Les cinq gestes un par un au clavier : pas tous rejoués | 08-divers-p1-1440light-points-Importer.png |
| 169 | TENUE | 0 défilement de côté à 1440, 1366 et 390 | 07-liste-p1-1440light.json |
| 175 | TENUE | quatre colonnes, deux bandes ; ouvrir « Froid » coupe « Nouveau » à gauche (mineur) | 08-divers-p2-1366light-bande-ouverte.png |
| 176 | NON TENUE | clause « 0 texte coupé » : « Casablanca · Résidentiel · 6 … » et « Relance commer… » coupés. Nom de 28 caractères entier, 0 px au survol : bons | 06-carte-p2-1366dark-carte-28-repos.png |
| 177 | TENUE | Ctrl + clic, Tab, cibles de 24 px | 06-carte-p1-1440light.json |
| 180 | TENUE | lettres gardées, 16 px ; le champ n'arrive qu'à 4,4 à 4,9 s | 09-tel-p1-light.json |
| 186, 187 | TENUES | 0 texte sous 4,5 sur 18 écrans ; un seul bouton plein d'action | 10-lecture-p1-1440.json |
| 247 | NON TENUE | recherche pendant la lecture 41 et 377 ms, mais 1 052 ms pour un numéro (cible 1 s) ; première ligne 6,5 à 7,7 s | 10-lecture-p1-1440.json, 05-vitesse.json |
| 249, 251, 252, 254, 255, 256 | TENUES | retards en jours ouvrés, traits et noms des étapes, pictogramme de devis, groupes au téléphone | 06-carte-p1-1440light.json, 09-tel-p1-light.json |
| 253 | TENUE | « Passée de Nouveau à Contacté / Annuler » 10 s : liste, tableau, téléphone, fiche à 390 ; ne couvre plus « Nouveau lead » ni la barre. Mineurs : à 1440 il couvre « Plat / Par étape / Colonnes » ; 19 à 81 Tab pour atteindre « Annuler » | 29-liste-toast.png, 30-fiche390-toast.png |
| 288 | TENUE | motifs, tags et canaux : 152 à 322 ms, réseau compris | 05-vitesse.json |

Densité : première ligne à y = 272 (1440) et 264 (1366) ; 16, 13 et 7 lignes entières (1440, 1366, téléphone). Pas de recul sur l'essai 3.

## Défauts de l'essai 3
Corrigés : Signé vers Froid (2 passes), raisons internes, étape dans la cellule, Importer, doublons, « [QUOTE_SENT] », WhatsApp sans modèle, deuxième ligne du message, chantier annulé sur la fiche client.
Restent : première ligne lente, 064, 115, noms coupés à 1366 avec du blanc à droite, numéros bruts sur Clients et Doublons, barre de masse « Ne recule jamais une étape » avec Froid.

## Mineurs nouveaux
- Froid en masse puis « Annuler » : le lead actif garde un bandeau « Archive » (2 sur 2, 15-fiche-D.png).
- Retour depuis « Signé » par la liste : aucun message ; la facture brouillon est annulée sans que la fenêtre le dise (28.json).
- Technicien : écran Clients vide qui propose « Créez votre premier client » ; commercial : le lead d'un collègue « n'existe pas ou a été supprimé ».
- « Valeur client » montre le facturé (12 750), pas le signé (42 500).

## Console
Aucune erreur 5xx, aucune erreur de page. Seulement HydrateFallback et 2 avertissements de polices. Refus 4xx : 403 et 404 de mes ouvertures forcées, 409 du bloquant 1 et de l'annulation ci-dessous (reseau-console.jsonl).

## À vérifier
- Deux déplacements enchaînés, « Annuler » du premier message : 409 puis « vérifiez votre connexion » ; vu une fois, pas rejoué.
- Message d'annulation de la fiche en sombre au téléphone ; 111 avec plus de 25 lignes.
- Les temps sont pris pendant que l'autre relecteur travaillait sur le même ERP.

---
# Détail, dans l'ordre des essais

Code servi : 2555fddc4 (relu au départ et à 05:40 UTC). Verdict provisoire, complété après chaque partie.

## Joué une fois (1440 clair), deuxième passe à faire
| Point de l'essai 3 | Constat | Capture |
|---|---|---|
| Signé vers Froid | Corrigé : fiche (fenêtre claire), liste et carte (choix grisé), masse (« 1 fiche signée écartée ») ; fiche toujours signée, devis toujours accepté | 03-p1-fiche-1.png, 03-p1-masse-1.png |
| Raisons internes | Corrigé : 11 raisons, aucune interne | 03-p1-masse-1.png |
| Étape choisie dans la cellule | Corrigé : enregistrée aussitôt, « Passée de Nouveau à Contacté · Annuler » | 11-reste-p1-1440light-bas-1.png |
| Message sur la fiche | Corrigé : deuxième ligne lisible | 11-reste-p1-1440light-fiche-toast.png |
| Importer | Échap ferme ; croix et « Choose File » à voir | |
| Doublons | 8,3 s, 80 groupes, croix, plus sous la barre ; numéros bruts | 11-reste-p1-1440light-doublons-fini.png |
| Barre de masse | dit encore « Ne recule jamais une étape » avec Froid choisi (mineur) | 03-p1-masse-1.png |
| Noms coupés à 1440 alors qu'il reste du blanc à droite | persiste (mineur) | |
| Masse mixte 2 Nouveau + 2 Signé vers Froid | Bon : « 2 mis à jour · 2 fiches signées écartées… », « 2 fiches passées à Froid · Annuler » ; signées et devis intacts (relu serveur) | 13-mix-p1-1440-froid-1.png |
| « [QUOTE_SENT] » | Corrigé : « 2 mis à jour · 1 ignoré — Essai4L-Signe (étape déjà atteinte ou recul non autorisé) » | 13-mix-p1-1440.json |
| WhatsApp en masse sans modèle | Corrigé : « Aucun modèle de message pour l'instant. Ils se créent dans Paramètres › Leads. » | 08-divers-p1-1440light-wa-ERR.png |
| Importer | Corrigé : croix, Échap, « Choisir un fichier » | 08-divers-p1-1440light-points-Importer.png |
| **NOUVEAU mineur** : Froid en masse puis « Annuler » | la fiche revient à Nouveau mais garde `parc_etat=archive`, `parc_raison=doublon` : sa fiche porte un bandeau « Archive » alors qu'elle est active (2 fiches sur 2 ; une seule fiche annulée depuis la cellule revient propre) | 15-fiche-D.png, 16-p1.json |
| Vue « Plus tard » ouverte par son adresse | « Rien parmi les leads déjà lus » pendant 15 à 20 s, puis 175 lignes ; puces sans nombre pendant 25 s | 17-p1.json |
| Téléphones bruts « 212600998420 » sur Clients et Doublons | persiste (mineur) | 08-divers-p1-1440light-clients.png |

## Barre du téléphone de la fiche, quatre boutons : NE TIENT PAS
Mesuré sur 8 ouvertures (3 fiches en clair, 1 en sombre, à 390 et 358 px) : Note 12-84, WhatsApp 92-200, Pièces 208-290, Appeler 298-391.
- 358 px : « Appeler » sort de 33 px, on lit « App » (clair et sombre). Captures 20-358lightMasseF.png, 20-358darkMasseF.png.
- 390 px : « Appeler » colle au bord droit, 1 px dehors, marge gauche 12 px et marge droite 0. Capture 20-390lightMasseF.png.
- Hauteur 52 px : bonne. « Pièces » ouvre la section Documents (Photo, Fichier, Lier un document) : bon. Capture 20-358lightMasseF-pieces.png.

### Suite (vues, colonnes, passe 2 des fenêtres)
| Point | Vu | Capture |
|---|---|---|
| 163 | À traiter 1774 = 653+0+946+175 ; Mes leads 348 = 187+0+127+34 ; « Voir les 453 autres en retard » exact | 07-liste-p1-1440light.json |
| 165 | « 958 fiches masquées… Tout montrer » puis « Revenir à ma vue » : 1 clic aller, 1 clic retour | 07-liste-p1-1440light.json |
| Colonne Score ajoutée à 1440 | Mineur : « Devis envoyé » coupé (« Devis envoy »), contenu 1171 px pour 1128 | 07-liste-p1-1440light-tri-score.png |
| Noms coupés à 1366 avec du blanc à droite | Persiste (mineur) | 07-liste-p1 / 11-reste-p2-1366dark |
| Étape dans la cellule, défilement 3261 conservé, aucune relecture de liste | Corrigé, 2e passe (1366 sombre) | 11-reste-p2-1366dark.json |
| Importer, Doublons, 2e passe | Corrigés (doublons 4,1 s à l'écran) | 11-reste-p2-1366dark.json |
| Contour de recherche en sombre | 3,52 au repos ; anneau de focus 2 px visible | 11-reste-p2-1366dark.json |
| 125 retour de la liste | Tenu, 2 passes : même défilement (579 → 579 ; 509 → 509), ligne repérée environ 2 s, recherche, vue, « Mes leads » et tri gardés dans l'adresse | 07-liste-p1-1440light.json, 07-liste-p2-1366dark.json |
| Annuler tout de suite après un déplacement (à vérifier de l'essai 3) | Bon : 2 essais sur 2, aucun refus, retour à « Nouveau » | 21-p1-simple1.png, 21-p1-simple2.png |
| Deux déplacements enchaînés, « Annuler » du PREMIER message | Vu une fois : « On ne recule pas une étape. » puis « Annulation impossible — vérifiez votre connexion. » (409) ; la connexion n'y est pour rien | 06-carte-p1-1440light-annuler.png |
| Recherche du haut depuis l'écran Devis | Persiste : les résultats tombent dans une bande d'environ 25 px, illisible (1440) | 12-devis.png |

## Partie 4 : vitesse de la liste (code 2555fddc4, 06:25 UTC ; passe seule, mais l'autre relecteur travaillait ; 05-vitesse.json)
| Mesure | Administrateur | Commercial | Responsable |
|---|---|---|---|
| Première ligne, 4 ouvertures (s) | 7,4 / 6,9 / 7,6 / 7,4 | 7,7 / 7,5 / 7,2 / 7,6 | 6,5 / 6,9 / 7,5 / 7,3 |
| Squelette visible (s) | 2,8 à 3,1 | 2,8 à 3,1 | 2,9 à 3,2 |
| Liste entière lue (s) | 19 à 25 | 8 à 9 | 19 à 21 |
| Requêtes avant la première ligne | 23 | 21 | 23 |
| Requêtes en tout | 71 ou 72, dont 46 pages de leads | 34, dont 9 | 72, dont 46 |
| Route leads, page 1, appelée seule (ms) | 1058 / 659 / 564 | 1215 / 1729 / 879 | 635 / 576 / 1111 |

Cible de 3 s à la première ligne : PAS atteinte. Pas mieux que l'essai 3 (5,6 à 7,8 s).
064 (300 ms au serveur ; temps réseau compris, environ 170 ms de plancher) : « Nou » 718 à 2351 ms (admin), « casablanca » 608 à 1880, « Essai4L » 492 à 640, « 0661 » 359 à 370, « ben mohamed » 226 à 252 ; commercial jusqu'à 1563. NON TENU.
288 : motifs 162 à 214 ms, tags 153 à 314, canaux 152 à 322, réseau compris. TENU. Comptes : 200 à 291 ms seuls.

### Vitesse de la fiche (18-p1.json)
- Ouverture par l'adresse, navigateur neuf : étapes lisibles à 5,6 / 5,4 / 5,4 s ; puissance et prochaine action à 6,6 / 6,2 / 6,3 s ; dernière réponse à 7,0 à 7,4 s. 44 requêtes API (22 avant les étapes), aucune en double. Essai 3 : 5,1 à 8,7 s.
- Ouverture par un clic dans la liste : 51 / 21 / 26 ms jusqu'à la fiche.
- Recalcul après une nouvelle facture : 54,7 / 57,3 / 27,1 s ; « ancien chiffre, recalcul en cours… » affiché dès 2,5 s, le chiffre change seul. Essai 3 : 28 à 66 s : pas mieux.

## 115 rejoué (mon devis à deux options DEV-202701-0022, 12c.json, 12c.pdf)
NON TENU : le client reçoit un PDF avec 38 900 et 56 100 MAD ; la liste des devis dit « 38 900,00 / 56 100,00 MAD · 2 options » ; la ligne du devis sur la fiche du lead dit « 56 100 MAD » seul ; la fiche du client « 56 100,00 MAD » seul. Mineur : le détail des deux options est lisible plus bas sur la fiche du lead. Captures 12c-fiche.png, 12c-client.png, 12c-pdf-clic.png.
Devis accepté (option sans batterie) : 42 500 partout (12-devis.png, 12-clients.png). « Valeur client » de l'écran Clients montre le facturé (12 750), pas le signé : libellé trompeur (mineur).

## Partie 5 : rôles (19-p1.json, 23.json, 24.json)
- Commercial : aucun « prix d'achat », « marge » ni « coût de revient » à l'écran (liste, tableau, 2 fiches « Tout ouvrir », édition du devis, Devis, Clients) ; rien dans les réponses (les coûts servis sont des prix de vente, vérifiés contre le PDF ; marge vide). Il ne voit que ses leads. Lead d'un collègue par l'adresse : « Lead introuvable… n'existe pas ou a été supprimé » (404), alors qu'il existe : mineur.
- Technicien : liste, tableau et devis « Accès refusé (403) », phrase claire ; fiche « Vous n'avez pas le droit d'ouvrir ce lead ». Écran Clients ouvert et vide, avec « Créez votre premier client » et « Importer » : trompeur, mineur.

## Tableau passe 2 (1366 sombre) et téléphone passe 1 (390 clair)
- Retour en arrière d'étape (menu, clavier, glisser) : une fenêtre demande confirmation, « Annuler » a le focus, rien ne change tant qu'on n'a pas dit « Ramener » (06-carte-p2-1366dark-*.png).
- Carte à 28 caractères : nom entier sur 2 lignes, 0 mouvement au survol, cibles 24 px ; « Casablanca · Résidentiel · 6 … » et « Relance commer… » coupés (06-carte-p2-1366dark-carte-28-repos.png).
- NOUVEAU, téléphone 390 : tableau, ⋯ d'une carte, « Déplacer vers… » : le sous-menu sort de l'écran à gauche, on lit « ouveau », « ontacté », « evis envoyé », « lance », « gné… », « oid… » (09-tel-p1-light-doigt-etapes.png). Passe 2 en cours.
- Saisie express, Importer, Exporter, Doublons tiennent à 390 (0 défilement de côté). Titre de la fenêtre Importer collé au bord haut ; cases de Doublons déformées en ovales étroits (mineurs).
- Rejoué au doigt (25.json), 390 clair et 358 sombre : le sous-menu « Déplacer vers… » commence à x = -23 (390) et -51 (358). À 358 on lit « té », « envoyé », « e », et RIEN pour « Signé… » et « Froid… » : on choisit une étape sans pouvoir la lire (25-358dark-sousmenu.png, 25-390light-sousmenu.png). Message et Annuler bons au doigt, le bouton « Nouveau lead » n'est pas couvert (25-*-toast.png).

## NOUVEAU, GRAVE : depuis la fiche, on ne peut plus sortir de « Signé » (26.json, 27.json : 3 essais, mes deux leads signés)
Fiche d'un lead signé, « Changer l'étape », « Devis envoyé » ou « Relance », fenêtre « Le devis … repassera en « Envoyé » et le chantier créé à la signature sera annulé. Continuer ? », « Ramener ».
Obtenu : rien pendant 3 à 6 s, puis « La fiche a changé depuis son ouverture. Rechargez-la avant d'enregistrer. » (serveur 409, quatre essais de suite). Personne d'autre n'a touché ces leads ; page rechargée à chaque essai : même refus. L'étape reste « Signé ». C'est pourtant le chemin que conseille le refus du Froid (« Revenez d'abord sur la signature en choisissant une autre étape »).
Captures : 26-1.png, 27a-7000.png, 27b-7000.png.
Mêmes gestes ailleurs (28.json, une passe chacun) : depuis le tableau et depuis la liste, le retour passe (serveur 200, 4,3 s) ; devis « Envoyé », chantier annulé. Seule la fiche est bloquée. Depuis la liste, aucun message ne confirme ; depuis le tableau, le message reste moins de 4 s et n'a pas d'« Annuler ». La facture brouillon est annulée aussi, la fenêtre de confirmation ne le dit pas (mineur).
Après l'échec sur la fiche, le bloc « Devis » dit « 1 envoyé » avec « Enregistré » en vert, alors que le devis est toujours « Accepté » sur le serveur (27a-7000.png).
Défaut 7 de l'essai 3 CORRIGÉ : la fiche client montre le chantier « Annulé » (28-client-B.png, 28-client-e.png).

## Lecture et couleurs (10-lecture-p1-1440.json)
Film de l'ouverture : jamais « aucun lead » à tort ; vue vide = « Rien parmi les leads déjà lus » puis « Aucun lead » une fois tout lu (35 s). Recherche pendant le chargement : 41 ms, 377 ms, 1 052 ms (numéro). Pleins vifs 1,62 % (tableau), 0,23 % (liste) ; un seul bouton plein d'action.
