# Verdicts sur les maquettes L5 SAV (01/01/2027)

Relecteur neuf : 10 captures regardées une à une. Tailles, contrastes et cibles mesurés dans le navigateur sur les 10 HTML,
sans refaire les captures. « Tenue » veut dire « montrée par la maquette », jamais « construite » ni « testée ».

**Bilan des 25 exigences : 9 tenues, 15 en partie, 0 non tenue en entier, 1 non jugeable.** Budget G2 dépassé d'un clic.

## 1. Exigences

| Exigence | Capture | Verdict | Ce qui manque |
|---|---|---|---|
| XS-F2 | SuiviClient | en partie | Étapes, mise à jour, date, raison, téléphone : vus. Un seul statut montré sur les 5 attendus. La visite déjà faite le 30/12 n'apparaît pas |
| XS-F3 | Tickets | en partie | Motif et date vus. Le retour se fait dans « Aujourd'hui », l'exigence dit « Action requise » (vue absente du menu). Les 4 motifs ne sont pas montrés |
| XS-F4 | Tickets | tenue | Chantier et équipement se choisissent dans la fiche. L'enregistrement est affaire de test |
| XS-F5 | Tickets | tenue | « Date de tournée » en tête de fiche. Même valeur au calendrier : non jugeable ici |
| XS-F6 | ClotureTel-suite | tenue | Lien visible, « Copier », « Rien ne part tout seul » |
| XS-F9 | Equipement, Equipement-decider, Tickets | en partie | Equipement : les trois lignes ont état, fin et source. Tickets : pas de ligne « fin » pour main-d'œuvre et déplacement |
| XS-F10 | Equipement | en partie | Pièces attendues, accord avant de remplacer, délais vides à régler : vus. Manquent : une échéance datée, une échéance dépassée, son passage dans « Action requise ». Dossier « incomplet » et pourtant « envoyé », sans explication |
| XS-F11 | Equipement | non jugeable | Réouverture et droits : affaire de test. Seul constat : aucun coût affiché |
| XS-F15 | Equipement, Tickets | en partie | Ordre et lien « Son historique » bons. Le ticket 0118 n'a pas sa propre ligne (fondu dans « Pièce remplacée »), alors que le test compte tickets, pièces et retours à part |
| XS-F16 | Tickets-nouveau | en partie | Tickets ouverts affichés avec « Ouvrir » : bon. Le refus de fusion avec la référence de la facture n'est pas dessiné |
| XS-F18 | SignalerPanne | en partie | Type d'appareil sans nom ni adresse : bon. « installé en mars 2026 » va plus loin que « type d'appareil » (D2). L'écran « lien mort » n'est pas dessiné |
| XS-S1 | Tickets-nouveau | tenue | Tout dans une fenêtre, « supposé » visible, « Créer et ouvrir ». Compte en section 3 |
| XS-S2 | Tickets-nouveau | en partie | Trouvé par téléphone : vu. Client absent : un lien seulement, rien ne montre qu'on reste dans la fenêtre. On ne sait pas si le client est choisi d'office ou par un clic |
| XS-S3 | Tickets | tenue | Les 4 vues avec leur nombre, en 1 clic. Égalité avec le serveur : non jugeable |
| XS-S4 | Tickets | en partie | Les 5 éléments sont en tête. 6 clics au lieu de 5. Aucune version à 375 px |
| XS-S5 | ClotureTel, -suite | en partie | Ordre et manque nommé : bons. Le message client est « préparé, pas envoyé » et AUCUN bouton ne l'envoie. Le manque ne cite pas la photo en échec |
| XS-S7 | ClotureTel, -horsreseau, -suite | en partie | « Envoyée », « En attente », « Échec, réessayer » : vus. Cause et remède sans état d'envoi en ligne. Rien ne dit ce que fait « Terminer » hors réseau ou avec une photo en échec |
| XS-S8 | Tickets | tenue | Puces et « Tout effacer ». Filtres gardés au retour : non jugeable |
| XS-S9 | toutes | tenue | Mesuré : rien sous 24 px ; clôture et pages publiques à 48 px ou plus (la case de 28 px est dans une ligne de 48 px). Tickets à 375 px n'existe pas |
| XS-B1 | Tickets | tenue | Mesuré : 12,5 / 14 / 20 px |
| XS-B2 | toutes | en partie | Mesuré : aucun texte sous 4,5:1. Mais les bordures des champs et boutons blancs sont à 1,3 à 1,6:1 (ClotureTel, SignalerPanne, SuiviClient, Equipement), 3:1 exigé. Focus prévu dans le style des écrans relus. Thème sombre non dessiné |
| XS-B3 | Tickets, Equipement, SuiviClient | en partie | Rouge réservé au retard et à l'erreur : bon. Un même état change d'icône : « En attente » = sablier puis horloge ; « Clôturé » = cadenas puis coche. L'horloge veut dire « à risque » dans Tickets |
| XS-B4 | Tickets | tenue | Contexte, décision et garantie sans défiler ; 6 sections repliées ; « 4 changements automatiques » repliés |
| XS-B5 | SuiviClient | en partie | Une colonne, lisible. Étapes = simples ronds, pas illustrées. Marque réduite au mot TAQINOR, sans le logo. Pas de capture à 1280 px |
| XS-B6 | SuiviClient-erreur | en partie | Panne réseau et « Réessayer » : bons. Manquent : lien invalide, vide, chargement, file vide |

## 2. Règles du brief par capture

Règles 1 (un bouton doré), 2 (rouge), 3 (3 tailles), 5 (mots interdits) et 7 (prix) vérifiées sur image ET par mesure ou recherche.

| Capture | 1 or | 2 rouge | 3 tailles | 4 contraste | 5 français | 6 cibles | 7 promesse, prix | 8 option du §7 |
|---|---|---|---|---|---|---|---|---|
| Tickets | oui | oui | oui | oui | oui | **non** : puces 28 px, « Note interne » et photo 32 px, liens 24 à 28 px (36 demandés) | oui | oui |
| Tickets-nouveau | oui | oui | oui | oui | oui | **non** : « Créer un client » 28 px | oui | oui |
| ClotureTel | oui | oui | oui | **bordures 1,4:1** | oui | oui | oui | oui |
| ClotureTel-suite | oui | oui | oui | **bordures 1,4:1** | à préciser (section 5) | oui | oui | oui |
| ClotureTel-horsreseau | oui | oui | oui | **bordures 1,4:1** | oui | oui | oui | oui |
| SuiviClient | oui | oui | oui | **bordures 1,4:1** | oui | oui | **engagement inventé** : « nous vous le confirmons avant toute facture » | **non** : la couverture ne fait pas partie de D2 option 1 |
| SuiviClient-erreur | oui | oui | oui | **bordures 1,4:1** | oui | oui | oui | oui |
| SignalerPanne | oui | oui | oui | **bordures 1,3:1** | oui | oui | oui (rappel annoncé, sans délai) | **non** : mois de pose affiché, D2 dit le type seul |
| Equipement | oui | oui | oui | **bordures 1,6:1** | oui | **liens de 24 px** | oui | oui |
| Equipement-decider | oui | oui | oui | **bordures 1,6:1** | oui | cases de 24 px, mais dans de grandes cartes | oui | oui |

Aucun « SLA », « RMA », prix, coût, tiret long, ni nombre de jours de garantie inventé. Les jetons `#dde3f0` et `#d2d9ea` du brief
ne tiennent pas 3:1 : la faute vient du brief autant que des écrans.

## 3. Comptes des gestes (SUR MAQUETTE, pas sur l'application)

| Geste | Détail | Compte | Budget | Résultat |
|---|---|---|---|---|
| G1 | Nouveau ticket 1, client trouvé 1, équipement 1, champ panne 1, Créer 1 ; plus 2 saisies (numéro, panne) | **5 clics + 2 saisies = 7** | 8 | tenu. Chaque valeur supposée fausse ajoute 2 clics : 7 clics avec une correction, 9 avec deux |
| G2 | Ouvrir 1, liste technicien 1, choix 1, calendrier 1, jour 1, Enregistrer 1 | **6 clics** | 5 | **dépassé de 1** (5 seulement si le ticket est déjà ouvert). Une vue à choisir d'abord = 7 |
| G3 | Ajouter photo 1, déclencher 1, valider 1, cause 1, remède 1, pièce 1, Écrire 1, Terminer 1 ; plus 1 saisie | **8 appuis + 1 saisie = 9** | 10 | tenu de peu. Non comptés car non dessinés : ouvrir la clôture, envoyer le message client. Avec eux : 11 au moins |

Suppositions : le curseur est déjà dans « Client » à l'ouverture ; l'appareil photo demande déclencher puis valider.

## 4. Incohérences entre maquettes

1. **Date promise sans accord.** SuiviClient et le message de Tickets disent au client « pièce attendue jeudi 7 ». Equipement dit
   au même moment « accord pas encore noté » et « dossier incomplet ». On annonce au client une date que le fabricant n'a pas confirmée.
2. **Même ticket, deux dates.** Equipement : dossier parti mercredi 30/12. Tickets : carte demandée jeudi 31/12 à 09:05.
3. **Visite du 30/12** : dans le fil de Tickets (« 1 faite »), absente de l'historique d'Equipement, et la page client montre « Intervention » pas encore faite.
4. **Motif du 0007** : « Pièce chez le fabricant » (Tickets), « En attente du fabricant » (Equipement), « En attente d'une pièce » (SuiviClient). XS-F3 sépare justement pièce et fabricant.
5. **Qui décide la garantie ?** Salma voit « Demander à Reda de confirmer » dans Tickets, mais un bouton actif « Décider la couverture » dans Equipement, « réservé à un responsable ».
6. **Consigne contredite.** Equipement : « n'annoncez rien de payant au client ». SuiviClient lui parle de « facture » pour la même ligne.
7. **Dernière mise à jour** : 31/12 à 16:40 pour le client, 09:20 pour le dernier message visible du fil.
8. **Deux menus** pour le même module : « Tous les tickets / Retours fabricant » (large, clair) contre « File / Retours » (étroit, pastille sombre).
9. **Même chantier, deux noms** : « Villa El Amrani » et « CH-2026-0058 ».
10. **Compteurs et filtres** : menu « En attente 3 », liste filtrée qui n'en montre qu'un. Rien ne dit que les compteurs ignorent les filtres. Le second ticket de M. El Amrani est absent de la liste pour la même raison, non dite.

Concordent : numéros, clients, techniciens, jours de la semaine, retard de 2 jours, fin de garantie 14/03/2031, série …4471.

## 5. Textes qui peuvent être mal compris

- « Compte rendu : Envoyé » juste au-dessus de « Message au client : pas envoyé » : envoyé à qui ? Dire « Enregistré au bureau ».
- « Tout est rempli » alors qu'une photo était en échec à l'écran précédent : le technicien part en croyant tout envoyé.
- Titre « Clôture », bouton « Terminer l'intervention » : on ne sait pas si le ticket devient « Résolu » ou « Clôturé ».
- « Retour au fabricant : Envoyé » : on croit la pièce partie, seul le dossier l'est. « Pièce chez le fabricant » fait croire que la pièce du client est là-bas.
- « jugé au 29 déc. » : dire « selon la date d'ouverture, 29 déc. ».
- « Vous recevez un numéro de demande » (client) : par SMS ou à l'écran ? Aujourd'hui la référence s'affiche à l'écran (`EquipementSignalerPage.jsx`).

## 6. Corrections à faire, par maquette

- **SuiviClient** : (a) n'afficher la date de la pièce que si elle est confirmée, sinon « date à confirmer » ; (b) retirer le bloc « Ce qui est couvert » et la phrase « avant toute facture », ou les poser au fondateur ; (c) montrer la visite faite ; (d) étapes illustrées et logo ; (e) états résolu et planifié, et 1280 px.
- **SuiviClient-erreur** : ajouter l'état « lien invalide », distinct de la panne réseau.
- **Equipement** : (a) accorder les dates et le motif avec Tickets ; (b) ajouter la visite du 30/12 et une ligne propre au ticket 0118 ; (c) pour Salma, « Demander à Reda » ; (d) montrer une échéance datée et une dépassée ; (e) dire « dossier envoyé ».
- **Equipement-decider** : dire comment on ouvre le déplacement (un seul bouton pour deux lignes à confirmer).
- **ClotureTel et ses états** : (a) un vrai geste pour envoyer le message client, compté dans G3 ; (b) citer la photo en échec dans « Il manque » ou « À renvoyer » ; (c) dire ce que fait « Terminer » hors réseau ; (d) dire l'état final du ticket ; (e) « Enregistré » au lieu de « Envoyé » pour le compte rendu.
- **Tickets** : (a) gagner un clic sur G2 (jours proposés en un clic, ou techniciens en pastilles) ; (b) vue « Action requise », ou décider que c'est « Aujourd'hui » et corriger XS-F3 ; (c) fin de couverture sur les trois lignes ; (d) cibles à 36 px ; (e) version 375 px ; (f) dire si les compteurs suivent les filtres.
- **Tickets-nouveau** : (a) montrer le client absent et sa création sur place ; (b) montrer le choix du client par un clic, pas d'office sur 6 chiffres.
- **SignalerPanne** : (a) retirer « installé en mars 2026 » ou élargir D2 ; (b) dessiner le lien mort.
- **Toutes** : bordures de champ et de bouton à 3:1 (Tickets y est presque) ; une icône par état ; un seul menu ; un essai en sombre.

## 7. Remarques FACULTATIVES (goût, rien ne bloque)

- L'orange sert à « en attente », « à risque », « à confirmer » et « il manque » : il finit par ne plus rien dire.
- Le numéro du ticket n'est pas dans la liste de Tickets, alors que la recherche l'accepte.
- Deux échelles de texte au bureau (12,5 / 14 / 20 et 13 / 15 / 22).
- SuiviClient-erreur : grand vide au centre ; le numéro de la demande pourrait rester affiché.
- « Ce lien reste actif 90 jours » : chiffre de D2, sans source selon la synthèse ; à garder seulement si D2 est validée.

## 8. Non couvert

Aucun test joué, aucun code du produit jugé, mode sombre et clavier non essayés, clics non mesurés dans l'application.

## Corrections du 01/01/2027

1. Tickets.html (et fond de Tickets-nouveau.html, repris de Tickets) : fil d'activité aligné sur l'histoire unique (plus de « pièce demandée le 31/12 », plus de jeudi 7 annoncé au client), motif « Accord du fabricant », « Relancer le » avec « Jeudi, il revient dans « Action requise ». », vue « Action requise » (0) dans le rail.
2. Tickets.html : la date se choisit par des raccourcis visibles (Aujourd'hui, Demain, Jeudi 7, plus une icône pour une autre date) ; G2 compte 5 gestes, sur maquette, décompte en commentaire en tête du fichier (une autre date : 6 gestes).
3. Equipement.html : « Demander à Reda de confirmer » remplace « Décider la couverture » ; Equipement-decider.html reste la vue de Reda ; textes des deux alignés sur l'histoire unique.
4. SuiviClient.html : aucune date de pièce, titre « Nous attendons l'accord du fabricant. » puis « Nous revenons vers vous dès sa réponse. », couverture en une phrase, « 90 jours » retiré de l'écran et gardé en commentaire « D2, à décider » ; SuiviClient-erreur.html : commentaire de tête mis à jour.
5. SignalerPanne.html : date d'installation retirée (« Onduleur hybride » seul).
6. SuiviClient-lien-invalide.html (nouveau) : « Ce lien n'est plus valable. », WhatsApp et appel, sans « Réessayer ».
7. ClotureTel-suite.html : barre du bas « Il reste 1 photo à renvoyer : le connecteur », « Ouvrir WhatsApp avec ce message » en bouton secondaire, seul bouton doré « Terminer l'intervention », trois lignes de couverture ajoutées en tête ; état tout parti dans ClotureTel-suite-envoyee.html (nouveau) ; ClotureTel.html et -horsreseau : ligne « Déplacement : à confirmer » (ClotureTel.html nomme aussi la photo à renvoyer).

Mesures après correction (capturer.cjs, 12 maquettes) : `petits: []`, `dehors: []`, `dores: 1`, 3 tailles de texte au plus par écran.

Reste ouvert :
- contraste des bordures des jetons ;
- thème sombre ;
- Tickets à 375 px ;
- compte des clics sur le produit réel.
