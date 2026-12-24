# Réception, tour 3 : verdict du relecteur neuf

Pile : écran 127.0.0.1:5261, serveur 127.0.0.1:8051, tête efd8759f37, jour du semis jeudi 24/12/2026.
Route `/chantiers/reception?id=…`, chantiers 75 (Chraibi), 76 (Tazi), 77 (École Al Manar), 73 (Atlas).
Maquette : `maquettes/captures/Reception.png` (1180×820). Tailles jugées : 1440×900, 1180×820, 390×844.
Les captures sont dans `preuve-3/Reception-*.png`.

## Verdict : PROCHE

Au bureau et sur la tablette, l'écran est celui de la maquette, à peu d'écarts de forme près, et tous les gestes essayés aboutissent.
Il n'est pas FIDÈLE pour deux raisons fortes : le procès-verbal que le client signera n'imprime AUCUNE des réserves notées, et les cartes de réserve sont cassées sur téléphone (390 px).
Aucun montant ne fuit vers le Technicien ni le Commercial.

## Écarts majeurs

**M1. L'aperçu du procès-verbal ne montre pas les réserves (la case est toujours vide).**
Gestes : Responsable, chantier 75, 2 réserves ouvertes à l'écran, clic « Aperçu du procès-verbal (PDF) ». Le fichier REC-202612-0008.pdf arrive ; page 1, encadré « RÉSERVES » : quatre lignes en pointillés, rien d'écrit. Ni « Goulotte du garage à refixer » ni « Étiquetage du tableau AC à compléter » dans tout le texte du PDF. Rejoué après rechargement : texte identique. Même chose sur 77 (« Joint d'étanchéité… » absent).
Aggravant : le même document dit « Si aucune case n'est cochée, la signature vaut réception sans réserve. » Le client signerait donc un PV sans réserve alors que l'écran en compte deux, et que la fenêtre « 1 sur 2 » lui dit « 2 réserves ouvertes : elles restent à lever après la signature ».
Attendu : les réserves ouvertes, leur responsable et leur date, et la case « avec les réserves » cochée ou proposée.
Preuves : `Reception-PV-75-page1.png`, `Reception-PV-77-page1.png`, `Reception-reel-1440.png`. Type (c).

**M2. À 390 px, les cartes de réserve sont illisibles.**
La colonne de texte tombe à 18 px de large (80 px de contenu) : un mot par ligne, carte de 302 et 324 px de haut au lieu de 108. Le bouton « Lever » (x 177 à 248) recouvre « Responsable : » (x 143 à 223), soit 46 px de recouvrement : le mot « Responsable » est coupé en « Respo ».
Attendu : les deux boutons sous le texte, texte sur toute la largeur.
Preuves : `Reception-75-390-reserves.png`, `Reception-reel-390-entier.png`. Type (a).

## Écarts moyens

**Y1. Le PV se contredit sur l'argent.** L'écran donne un seul solde (24 300 DH), le PV aussi en encadré et à l'article 2, mais sa frise, juste au-dessus, dit « Livraison du matériel 48 600,00 DH, À régler » et « Solde 8 100,00 DH, À venir » : à la lecture il resterait 56 700 DH. En réalité 32 400 DH ont déjà été reçus sur la livraison (fil de la fiche 75), et le PV ne le dit pas. La fiche annonce, elle, « 30 % de solde » quand le PV écrit « Solde 10 % ». Même motif sur 76 (21 000 contre 42 000 + 7 000). Preuve : `Reception-PV-75-page2.png`, `Reception-fiche-75.png`.

**Y2. Équipe absente : rien n'est dit.** 76 et 77 n'ont pas d'équipe ; l'en-tête s'arrête à la date de pose, sans « à renseigner ». Une réserve ajoutée depuis l'écran n'affiche ni responsable ni date (« Ouverte », seul), et l'écran ne permet pas de les donner à l'ajout. Le Technicien ne voit ni date ni équipe sur 69 (« 12 panneaux · 6,96 kWc · 1 onduleur », rien après) alors que le Directeur lit « pose le lundi 28 déc. · Équipe Hamza » : rien ne dit que l'information lui manque. Preuves : `Reception-responsable-77-1440.png`, `Reception-75-photo.png`, `Reception-technicien-69-1180.png`. Un correctif de l'en-tête existe dans la branche (77d4fcb17b), pas sur la pile jugée : à rejouer.

**Y3. Le compte des documents remis est faux.** Chantier 75 : « 0 sur 5 · 5 manquent » pour 7 lignes visibles ; 77 et 73 : « 13 manquent » alors que 9 des lignes sont dites « facultatif ». La fenêtre de signature répète « 13 pièces du dossier manquent encore ». Attendu : ne compter manquant que l'obligatoire. Preuves : `Reception-responsable-77-1440.png`, `Reception-directeur-73-1sur2.png`.

**Y4. À 390 px, l'en-tête perd l'essentiel.** Sous-titre coupé (495 px de texte dans 259) : la date de pose et l'équipe ne se lisent pas (« 1 onduleur · p… »). « Tout est enregistré sur la tablette » est repoussé hors de l'en-tête et invisible (contenu 93 px pour 56). Preuve : `Reception-reel-390.png`.

**Y5. La carte « Identifiants de l'application » est cachée sous le pli à droite.** À 1180×820 la liste a 422 px de contenu pour 287 visibles, à 1440×900 422 pour 367 : la 7e pièce et cette carte ne se voient qu'en faisant défiler à l'intérieur. La maquette montre tout, avec un bouton « Créer maintenant », absent ici. Cause visible : bouton « Générer le pack de remise », ligne « Aperçu du procès-verbal (PDF) » et trois lignes de garantie en plus. Preuve : `Reception-reel-1180.png`.

## Écarts de forme (maquette 1180×820)

- Zone de signature à y 505 au lieu de 553, bouton doré à y 613 au lieu de 661 : 48 px plus haut (mêmes causes que Y5).
- Carte « Ce que nous avons vérifié ensemble » : 113,6 px au lieu de 240, la carte Réserves commence donc à y 325,6 au lieu de 450. C'est la donnée semée (aucun essai saisi), type (b), ne compte pas.
- Textes différents : « Une réserve n'empêche pas de signer. » sans la suite « Le client est prévenu quand elle est levée » ; « Deux temps : … » à la place de « Après la signature : le client reçoit son dossier par WhatsApp, ses garanties démarrent… » ; « Lever » et « Retirer » à la place de « Modifier » ; « Ajouter » à la place de « Dicter » ; « Omar Chraibi » à la place de « M. Omar Chraibi » et de « Villa Chraibi » ; « 1 onduleur » et « pose le » en plus dans l'en-tête. Les deux premières omissions évitent une promesse que je n'ai pas vue tenue : ne pas les remettre sans l'envoi réel.
- À 390 px : « faculta… » et « non concer… » coupés ; « Garantie non renseignée : … » coupé aux trois tailles ; « Ajouter une réserve : ce » coupé ; « Ajouter » seul sur sa ligne ; « à droite » est faux (les documents sont dessous).
- Après « Aucune autre réserve », l'étape 3 devient courante mais sa barre reste grise, là où l'étape 1 courante est bleu nuit (`Reception-75-aucune-autre.png`).
- Le fil de la fiche dit « Réserve ajoutée (Recette) » pour une réserve saisie sur la Réception ; les autres disent « (Réception) » (`Reception-fiche-75.png`).

## Points rejoués exprès

| Point | Résultat |
|---|---|
| L'aperçu du PV montre les réserves | NON (M1) |
| Un seul solde sur l'écran | OUI : 24 300 DH sur l'écran, sur la fiche (81 000 / 56 700 / 24 300) et dans l'encadré du PV. La frise du PV brouille (Y1) |
| 76 et 77 dits en clair | OUI : étape 4 « Réceptionné sans PV » et bandeau « Chantier marqué réceptionné sans procès-verbal signé… » ; le bouton doré reste actif et le bandeau dit ce qu'il fait |
| Date ou équipe absente « à renseigner » | NON sur la pile (Y2) : équipe absente sur 76 et 77, date et équipe absentes chez le Technicien sur 69, rien n'est dit. Aucun chantier réellement sans date vu chez le Responsable |
| Mémo vocal d'une réserve | À VÉRIFIER : aucune réserve lue ne porte de mémo (`memo: null`), et je n'ai trouvé dans l'interface aucun geste qui en joint un à une réserve. Le code de la tête jugée n'affiche que la transcription ou « Note dictée, sans texte… » ; le lecteur audio est dans 77d4fcb17b, non déployé |
| Une réserve retirée laisse une trace | OUI : motif obligatoire (refus dit sans motif), « 1 retirée » s'ouvre sur le texte barré, la photo, la date, l'auteur et le motif ; tient au rechargement ; écrit au fil de la fiche |
| Technicien et Commercial sans montant | OUI. Technicien, 73 : aucun « DH » à l'écran, `prix_ttc`, `regle_ttc`, `reste_ttc` nuls, PV sans montant (« Version sans montant »). 75, 76, 77 : « introuvable ou pas d'accès ». Commercial : les chantiers 66 à 82 lui sont tous fermés (404), aucun montant dans les réponses |
| Aucun prix d'achat | OUI pour Responsable, Technicien, Commercial. La réponse `/argent/` du Directeur porte le coût prévu global (41 660 sur 75), non affiché ici, permis au Directeur seul par la décision D6 |
| Directeur jamais bloqué | OUI : sur 73 (« En cours »), le bouton est actif, « Continuer » appelle le serveur qui refuse (409), puis « Passer outre en tant que directeur ? » avec « Passer outre ». Annulé. Le Responsable et le Technicien ont les deux boutons éteints et la raison écrite |

## Ce qui est bon et qu'il ne faut pas casser

- La mise en page à 1180×820 : en-tête, étapes (92 px), colonne de droite (380×716), cartes de réserve (108 px), champ (48 px), bouton doré (56 px) à la taille de la maquette ; aucun débordement de page à aucune taille.
- Le solde unique et la mention « à facturer ».
- Le retrait avec motif, sa trace et sa photo ; la photo ajoutée par un clic sur la vignette.
- Les fenêtres « 1 sur 2 » et « Retirer » à 390 px : entières, boutons pleine largeur (`Reception-75-390-signer.png`, `Reception-75-390-retirer.png`).
- La fenêtre « 1 sur 2 » qui rappelle essais, réserves et pièces avant de préparer le PV.
- « Réceptionné sans PV », les refus expliqués, le « Passer outre » du Directeur, la version sans montant du Technicien.
- Aucune erreur de console hors les refus attendus (404 d'accès, 409 du Directeur).

## Non essayé

- Émettre et signer un PV (interdit), donc ce que le PV émis imprime vraiment ; « Passer outre » jusqu'au bout.
- « Générer le pack de remise » (écrit des documents), « Lever » jusqu'au bout sur une réserve semée (dialogue ouvert puis annulé).
- L'écran complet vu par un Commercial (aucun chantier de 66 à 82 ne lui est ouvert) ; le mode hors réseau ; un chantier avec des essais saisis ; l'écoute d'un mémo ; un chantier sans date de pose.

## Données changées

- Chantier 75 : réserve « Essai relecteur T3 : vis de rail à resserrer » ajoutée, une photo d'essai jointe (pièce 157), puis réserve retirée avec motif. Restent : la ligne « 1 retirée », quatre lignes au fil de la fiche et « Photos 1 ».
- Chantier 73 : deux demandes d'émission de l'acte 19, REFUSÉES par le serveur (409), rien d'émis.

# Partie 2 : sort des points du tour 2

Écrite après lecture de `verdicts-2/Reception.md`. La partie 1 a seulement été précisée par un dernier passage (Technicien sur 68 à 70, Commercial de 66 à 82, fenêtres à 390 px) ; aucun de ses classements n'a changé.

| tour 2 | sort | preuve au tour 3 |
|---|---|---|
| E1, E2, E15, E17 (donnée semée) | hors compte | mêmes données : aucun essai saisi, pas de photo, garanties non renseignées |
| E3 texte sous « Réserves » | NON FAIT | « Une réserve n'empêche pas de signer. » seul |
| E4 « Lever / Retirer » au lieu de « Modifier » | NON FAIT | mêmes boutons |
| E5 « Ajouter » au lieu de « Dicter » | NON FAIT | même bouton |
| E6 lignes de 44 px | RÉGLÉ | 48 px, comme la maquette |
| E7 pièces de la liste | NON FAIT | « Notice simple » et « Numéros de série » toujours absents |
| E8 statut coupé | PARTIEL | entier à 1180 et 1440 ; coupé à 390 (« faculta… », « non concer… ») |
| E9 cases dessinées | NON FAIT | toujours un dessin (`aria-hidden`), pas une case |
| E10 « Créer maintenant » | NON FAIT | carte de 62 px sans bouton |
| E11 liste défilante sans indice | PARTIEL | un dégradé annonce la suite et « Générer le pack de remise » est toujours visible ; la carte « Identifiants » reste cachée |
| E12 zone de signature trop haute | NON FAIT | y 505 pour 553 |
| E13 bouton doré trop haut | NON FAIT | y 613 pour 661 |
| E14 note sous le bouton | NON FAIT | même texte |
| E16 « 1 onduleur », « pose le » | NON FAIT | même sous-titre |
| G1 le PV n'imprime pas les réserves | NON FAIT | encadré vide sur 75 et 77 (M1). Lecture du code, non jouée : en tête de branche (047df45287, ligne 1484), `contenu.py` pose toujours `contenu['reserves'] = []` pour la réception |
| G2 montants contradictoires sur le PV | NON FAIT | même frise 48 600 « À régler » et 8 100 « À venir » au-dessus de 24 300 (Y1). Sur l'écran, un seul solde |
| G3 76 et 77 présentés comme à réceptionner | RÉGLÉ | « Réceptionné sans PV » et bandeau qui l'explique ; l'étape 1 dit encore « En cours » |
| G4 réserve ajoutée sans responsable ni date | NON FAIT | la carte dit « Ouverte », seul (Y2) |
| G5 la fenêtre de signature ne rappelle rien | RÉGLÉ | essais, réserves ouvertes et pièces manquantes y sont |
| G6 « Générer le pack de remise » caché | RÉGLÉ | visible à 1180 (y 428) et à 1440 (y 508) sur 75, visible aussi sur 73 ; absent de 76 et 77, dont le pack existe déjà |
| G7 compteur des documents | PARTIEL | « non concerné » ne compte plus comme remis ; les facultatifs comptent toujours comme manquants (Y3) |
| G8 deux blocs allumés après « Aucune autre réserve » | PARTIEL | seule la colonne de droite est entourée, l'étape 1 s'éteint ; mais l'étape 2 reste « 2 ouvertes » et la barre de l'étape 3 reste grise. `Reception-75-aucune-autre.png` |
| G9 « Ouvrir la fiche » n'ouvre pas Jalons | NON FAIT | arrivée en haut de la fiche (`/chantiers?id=75`), un clic de plus. `Reception-ouvrir-fiche.png` |
| G10 « Fait · aucune » en vert sur 73 | RÉGLÉ | « aucune notée », en gris |
| G11 « (Recette) » dans le fil | NON FAIT | `Reception-fiche-75.png` |
| G12 « sur la tablette » sur un ordinateur | NON FAIT | même texte à 1440 px |

Compte des 25 points comptés : 5 RÉGLÉ, 4 PARTIEL, 16 NON FAIT, 0 RÉGRESSION.
Restes du tour 1 revus au passage : pavé rouge du Directeur RÉGLÉ (texte gris, `Reception-directeur-73-1440.png`) ; « Brouillon… » du Technicien RÉGLÉ (« Version sans montant ») ; refus après « Annuler » du Directeur, joué sur 73 : RÉGLÉ, on revient à l'écran sans message égaré (rejoué deux fois, `Reception-directeur-73-apres-annuler.png`).
M2, Y4 et les écarts à 390 px sont nouveaux au sens où le tour 2 n'avait pas jugé cette taille : je ne peux pas dire s'ils existaient déjà.
