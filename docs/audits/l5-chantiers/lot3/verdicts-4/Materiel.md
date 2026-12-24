# Matériel — verdict du tour 4 (relecteur neuf)

Écran `/chantiers/materiel`, pile 5261/8051, tête 5f8ff3793f, horloge figée au jeudi 24/12/2026 10:30 (Casablanca).
Maquette `Materiel.dc.html` rendue à 1440×900 et mesurée élément par élément contre l'écran réel. Verdict écrit
AVANT lecture du tour 3 ; le sort des points du tour 3 est en fin de fichier.

## Verdict : PROCHE

À 1440×900 la forme est celle de la maquette à 4 px près partout où les données le permettent. Ce qui sépare de
FIDÈLE est de l'usage : le Commercial est toujours refusé, la recherche « Article » ne trouve que les articles
qui manquent, et la liste de chargement fait charger des articles absents du dépôt.

### Majeur
| Id | Écart | Preuve | Fermable |
|---|---|---|---|
| M1 | **Le Commercial reçoit toujours « Accès refusé (403) »** sur `/chantiers/materiel` (rejoué 3 fois ; même refus sur Aujourd'hui et Planning). Attendu (D-CHL5-10) : « À charger demain matin » seul, comme le Technicien. Le serveur, lui, répond 200 avec la bonne réponse réduite (`date`, `a_charger`), sans montant : c'est la page seule qui refuse. L'Admin. des ventes reçoit le même 403. | `Materiel-commercial.png`, `Materiel-rev_adminventes.png` | Par le code (Commercial). Pour l'Admin. des ventes : **décision de Reda** (D-CHL5-10 ne la nomme pas). |

### Moyens
| Id | Écart | Preuve | Fermable |
|---|---|---|---|
| m1 | **La liste de chargement fait charger ce qui manque.** Pose Fassi mise au 25 : la carte et l'imprimé demandent « 1 coffret AC 25 A » et « 20 m de câble solaire », alors que le même écran les dit « en stock : 0 », à commander, et la ligne Fassi « Manque ». Rien ne les distingue sur le papier. | `Materiel-a-charger.png` | Par le code |
| m2 | **« Installation » (et « Transport ») comptent comme des articles** : « 10 / 10 articles » chez Omar Tazi en contient deux ; « Installation et mise en service : 1 » figure dans la liste à charger, à l'écran et sur le papier. | `Materiel-a-charger.png`, `Materiel-impression-bennani.png` | Par le code |
| m3 | **Le champ « Article, chantier ou fournisseur » ne trouve pas les articles des chantiers** : « onduleur », « panneau », « pompe », « crochet », « structures » rendent 0 chantier et 0 article, alors que la réponse du serveur porte ces désignations pour chaque chantier et que la ligne Ferme Aït Lahcen affiche « Pompe immergée ». Seuls les articles manquants (« coffret », « câble ») répondent. | `r5.json` du dossier de scripts (14 recherches) | Par le code |
| m4 | **Avec deux chargements, le bouton « Imprimer la liste de chargement » est coupé** par le bas de la carte (bouton de 849 à 893 px, carte finie à 884) sans indice de défilement. | `Materiel-a-charger.png` | Par le code |
| m5 | **La ligne Bennani se contredit** : « Complet, rangé pour l'Équipe Hamza » pour le 28, mais sa liste de chargement dit chaque article « déjà sorti ». Le magasinier ne sait pas s'il reste quelque chose à charger. | `Materiel-impression-bennani.png` | Par le code (un seul mot pour les deux) |
| m6 | **À 1024 de large, « 96 / 222 posés · 43 % » est coupé en « posés · 4 »** : on lit un autre chiffre. | `Materiel-1024-entier.png` | Par le code |

### Forme
| Id | Écart | Preuve | Fermable |
|---|---|---|---|
| f1 | Recherche qui ne trouve qu'un chantier déjà commencé (« Kasbah ») : « Aucun chantier ne correspond à la recherche. » s'affiche juste au-dessus du chantier trouvé. | rejoué avec « connecteurs » | Par le code |
| f2 | « 12 panneau mono 550W » : pas de pluriel (maquette : « 60 panneaux »). | `Materiel-a-charger.png` | Par le code |
| f3 | La ligne « Usine Atlas » montre l'objet de la demande, pas l'article ni la quantité (maquette : « 3 crochets demandés par l'équipe ce matin »), alors que le serveur sert `designation` et `quantite`. | `Materiel-demande-bas.png` | Par le code |
| f4 | Riad Fassi : « Équipe Hamza » sans la suite prévue par la maquette (« · électricité mar. 22 ») ; `note: null` alors qu'un raccordement est prévu le 27. | réponse du serveur, Planning | Par le code (serveur) |

### Écarts qui ne comptent pas
- Colonne de droite à l'état du semis : la carte « À charger » est remplie, mais haute de 151 px contre 188, donc
  encore 37 px de décalage (56 au tour 3), et sans bouton d'impression. Cause : tout est déjà sorti du dépôt chez
  Usine Atlas (donnée semée). Dès qu'il y a une ligne à charger, le bouton apparaît (356×44, comme la maquette).
- Retours à la ligne, « Complets » sur 3 lignes, liste qui défile : 9 chantiers semés contre 6 dessinés.
- « Nouveau chantier » absent : décision de Reda (D-CHL5-12).

## Les huit rejeux demandés
1. Colonne « À charger demain matin » : **remplie** (Équipe Hamza — Usine Atlas Plast, jour 3 sur 4). Décalage 37 px, par la donnée.
2. Commercial : **toujours refusé (403)**. Aucun montant dans la réponse du serveur.
3. Compteur : **juste**. 2 listés, « (2 articles) » ; « coffret » : 1 listé, « (1 article) », et le dialogue n'en contient qu'un ;
   sans résultat le bouton disparaît ; recherche vidée : 2. Avec une demande du terrain, 3 lignes et toujours « (2 articles) » :
   la troisième est dite « demande à décider » et n'entre pas dans la commande. Cohérent.
4. Dialogue de commande : s'ouvre, s'annule, **aucun bon créé** (aucune requête d'écriture).
5. Demande du terrain : **apparaît** (« Connecteurs MC4 (essai) × 2 · Usine Atlas Plast · demande à décider »), avec la pastille
   « Demande » et « Voir la demande », qui ouvre la bonne fiche. Faite par `rev_technicien` depuis « Demandes d'achat »,
   PAS depuis « Il me manque » : cette étape reste fermée tant que les consignes de sécurité ne sont pas signées, et je n'ai rien signé.
6. Impression : **la liste sort seule**, sur une page, sans menu ni bouton (`print` simulé, PDF lu) — ligne Bennani et carte « À charger ».
7. Prix d'achat : **aucun** pour le Commercial ni le Technicien dans les réponses lues, aucun montant à l'écran de Matériel.
8. Équipe : **la même** sur Matériel, Aujourd'hui, Planning, et la même initiale sur la carte du chantier (Usine : Équipe Hamza ; Omar Tazi : Hamza Chef ; Kasbah : Karim).

## À ne pas casser
Le compteur de commande et son dialogue filtré ; l'impression isolée ; le Technicien réduit à « À charger » avec sa phrase ;
la phrase du Responsable à la place du bouton de commande ; « Voir la demande » ; la pastille « Déjà sur le chantier : 2 » ;
les icônes du coffret et du câble, identiques à la maquette ;
la page sans défilement horizontal à 1024 ; aucune erreur de console ni réponse 4xx/5xx sur l'écran.

## Non essayé
« Il me manque » depuis « Sur le toit » (consignes à signer) ; créer un bon ; envoyer un message (WhatsApp) ; approuver une demande ;
imprimante réelle ; rev_directeur ; mode sombre.

## Données changées
- Conditions GPS acceptées par `rev_technicien` (reste).
- Demande d'achat DA-202612-0001 créée puis **refusée** (elle reste dans la liste, statut refusé ; elle ne paraît plus dans Matériel).
- Pose Riad Fassi mise du 26 au 25 puis **remise au 26** (dates, équipe et raccordement du 27 relus identiques).
- Pendant ma séance, d'autres relecteurs ont déplacé Omar Tazi et Boulangerie Nour : pas moi.

## Sort des points du tour 3 (lu après avoir écrit ce qui précède)

| N° | Sort | Preuve au tour 4 |
|---|---|---|
| 1 « À charger demain » sans ligne ni bouton, 56 px | PARTIEL | Carte remplie ; à l'état du semis 151 px contre 188 (37 px) et pas de bouton, car tout est déjà sorti. Avec des lignes, elles et le bouton s'affichent (`Materiel-a-charger.png`), mais voir m4. |
| 2 « liste à préparer » contradictoire, mauvaise date | RÉGLÉ | « aucun article listé », lien « Voir le matériel du chantier », et la fenêtre dit « Tout est déjà sorti du dépôt ». |
| 3 Commercial et Admin. des ventes en 403 | NON FAIT | M1. |
| 4 « Besoin non prévu — intervention #4 » | PARTIEL | Article et quantité lisibles dans « À commander maintenant » ; la ligne du chantier montre encore l'objet (f3). Le libellé d'une demande faite par « Il me manque » n'a pas été revu. |
| 5 « Voir la demande » ouvre le mauvais endroit | RÉGLÉ | Ouvre la fiche DA-202612-0001, avec Refuser et Approuver (`Materiel-voir-la-demande.png`). |
| 6 La demande absente de « À commander » | PARTIEL | Présente, « demande à décider » ; la tuile « Manques à commander » reste à 2 (maquette : 3, « 1 Usine Atlas »). |
| 7 Bandeau qui oublie les jours des chantiers en cours | RÉGLÉ | Ven. 25 et Dim. 27 comptés. |
| 8 Note de Riad Fassi | NON FAIT | f4. |
| 9 Icônes coffret et câble | RÉGLÉ | Comparées côte à côte avec la maquette. |
| 10 Tuile « pose 27 déc. » trop pleine | RÉGLÉ | « pose / 27 » (`Materiel-demande-bas.png`). |
| 11 Liste qui défile | INCHANGÉ, donnée | |
| 12 Noms et comptes semés | INCHANGÉ, donnée | |
| 13 « Nouveau chantier » | GARDÉ, D-CHL5-12 | |
| 14 Recherche « onduleur » | NON FAIT | m3. |

Hors tableau : « Installation × 1 » à charger NON FAIT (m2) ; tout « déjà sorti » chez Bennani NON FAIT (m5) ; message
« Donner des nouvelles » muet sur la livraison du 27 NON FAIT ; impasse du Technicien RÉGLÉ (la liste s'ouvre,
sans prix, `Materiel-technicien-liste.png`).

Compte sur 14 : 5 réglés, 3 partiels, 3 non faits, 2 inchangés (donnée), 1 gardé. Aucune régression vue.
