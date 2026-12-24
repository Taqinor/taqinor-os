# Ma journée (téléphone) : verdict du tour 2

Relecteur neuf, 24/12/2026. Pile de revue 127.0.0.1:5261, tête 1c6d99e04c, profil `rev_technicien` (Hamza), 390 × 844, Chromium, horloge posée au 24/12/2026 10:30. Jugement de la partie 1 écrit AVANT d'ouvrir `verdicts-1/TelJournee.md`. Captures : `lot3/preuve-2/TelJournee-*.png`.

## Verdict : PROCHE

L'écran a la structure, les tailles et l'ordre de la maquette ; aucun écart de position au-dessus de 4 px. Il n'est pas FIDÈLE : icônes, teintes, une ombre et un ajout de texte s'en écartent, et des gestes échouent sans réseau (photos, numéros de série, Continuer), ce qui compte pour un écran de toit.

## Mesures (réel / maquette, px)

| Élément | Réel | Maquette | Écart |
|---|---|---|---|
| En-tête | y14 h48 | y14 h48 | 0 |
| Carte bleue | y72 h213 | y72 h212 | 1 |
| Boutons Itinéraire / Appeler | h48 l156, y221 | h48 l156, y220 | 1 |
| Titre « À faire sur ce chantier » | y295 | y296 | 1 |
| Liste des trois lignes | y321 à 503, lignes de 60 | y322 à 504, lignes de 60 | 1 |
| Titre « Ensuite » | y513 | y516 | 3 |
| Carte « Ensuite » | y539 à 640 | y542 à 643 | 3 |
| Il me manque du matériel | y650 h48 | y653 h48 | 3 |
| Continuer le chantier | y716 h56 | y716 h56 | 0 |
| Onglets | y780 h64 | y780 h64 | 0 |

Page de 844 px, sans défilement ni débordement. Captures `-reel`, `-avant-coupure`.

## Écarts restants à l'écran

| N° | Type | Réel | Maquette |
|---|---|---|---|
| E1 | a | Bande d'ombre grise sur tout le bord gauche, d'environ 15 px (gris 216 à x0, fond 245) ; le bord droit n'en a pas. Présente aussi sur Mes chantiers et Matériel | aucune |
| E2 | a | Lueur dorée de la carte plus faible : (51,49,57) au point 340,85 | (87,76,61) |
| E3 | a | « Sur site depuis 08:12 » vert terne (154,195,179) ; lisible, 6,6:1 | #8fe3bf |
| E4 | a | Icônes : Check-list = liste cochée ; Mes chantiers = colonnes dans un carré ; épingle plus grande et calendrier à points | presse-papiers coché ; colonnes libres ; épingle de 14 px ; calendrier simple |
| E5 | a | « GPS à autoriser » et une icône i à droite du titre « À faire » | rien. Vu sans la permission du navigateur ; l'état avec permission n'est pas vu |
| E6 | a | « Demain ven. 25 » abrégé | « Demain samedi 19 » en entier |
| E7 | b | Pas de ligne « Départ du dépôt à 07:30 » : la clé `heure_depart_depot` est servie, vide | présente |
| E8 | b | « à renseigner » : `a_charger` est servi, vide ; Matériel dit « liste à préparer » | « 60 panneaux, 4 rails » |
| E9 | b | 11 prises, sur 222, « Tout est envoyé », date et nom complet du client | 14, sur 216, « 3 à envoyer » |

## Défauts de geste et de lecture (chacun rejoué ou recoupé)

| N° | Gravité | Constat | Capture |
|---|---|---|---|
| G1 | haute | Sans réseau, « Photos du jour » ne montre que « Photos indisponibles. » : aucun emplacement, aucun bouton Photo, aucun Réessayer. On ne peut donc pas prendre une photo sur un toit sans réseau, même si la feuille avait été ouverte juste avant en ligne | `-hors-reseau-photos`, `-hors-reseau-deja-vu-photos` |
| G2 | haute | Sans réseau, « Numéros de série » dit « il est gardé sur le téléphone, même sans réseau » puis « Numéros de série non chargés. » : aucun champ de saisie. La promesse est fausse, même feuille déjà ouverte en ligne | `-hors-reseau-series`, `-hors-reseau-deja-vu-series` |
| G3 | haute | Sans réseau, « Continuer le chantier » ouvre une page vide : « Cette intervention n'est pas dans votre journée. » C'est faux, l'écran d'avant la montre. Deux essais sur deux, dont un après avoir ouvert la page en ligne | `-hors-reseau-continuer`, `-hors-reseau-continuer-2` |
| G4 | moyenne | Photos en double : les 6 photos sans emplacement sont sous « Sans emplacement », puis de nouveau sous « Hors créneau », chacune avec sa corbeille. Le technicien peut croire à un doublon et supprimer la bonne photo | `-photos-doublon` |
| G5 | moyenne | Après un aller-retour sans réseau, « Ensuite » perd le lendemain : « Demain ven. 25 · Usine Atlas Plast, jour 3 » devient « Demain : à renseigner », et « À charger » disparaît | `-hors-reseau` puis `-hors-reseau-retour-journee` |
| G6 | moyenne | Plus > Carte et liste du jour : « Appeler », « Itinéraire » et les numéros 1 et 2 en or sur fond presque blanc, 1,8:1 pour 4,5 attendus ; illisible au soleil | `-geste-liste-du-jour-bas` |
| G7 | moyenne | Le deuxième arrêt du jour (Omar Tazi, à préparer) n'est annoncé nulle part sur l'écran ; il faut ouvrir Plus puis Carte et liste du jour. La maquette ne le montre pas non plus : à trancher | `-reel`, `-geste-liste-du-jour-bas` |
| G8 | basse | « Mes chantiers » ouvre « Tous les chantiers », filtre Tous, sur deux colonnes vides ; le seul chantier est hors de l'écran à droite | `-mes-chantiers` |
| G9 | basse | Feuille d'information GPS : croix de 24 px, contre 48 px ou plus sur les autres feuilles ; avertissement orange à 3:1 environ sur blanc | `-geste-gps` |
| G10 | basse | Horodatage des vignettes coupé (« 24/12/2026 03:... ») : l'heure ne se lit pas | `-photos-doublon` |

## Ce qui tient

- Check-list sans réseau : points listés, « Copie gardée sur ce téléphone à 09:30. Vos coches partiront au retour du réseau. » Le texte « Checklist indisponible » n'apparaît plus, feuille déjà ouverte ou non (`-hors-reseau-checklist`). Je n'ai rien coché : l'envoi au retour n'est pas vérifié.
- Compteurs lisibles sans réseau (11 prises, 5 points restants, 96 sur 222). Pastille « Hors ligne », date « Hors ligne · jeudi 24 décembre ». Le bandeau « Données hors-ligne, dernière synchro » pousse la carte de 44 px sans rien recouvrir. Seul le message passager « Connexion perdue » recouvre l'en-tête, sous une feuille ouverte, et le texte de la page vide de G3.
- Il me manque du matériel, sans réseau : dit qu'il faut du réseau et que rien n'est envoyé.
- Contraste des textes de l'écran principal : 5,1:1 au moins pour tous les textes mesurés.
- Pastille, GPS, Check-list, Photos, Séries, Voir la liste, Continuer, Plus : répondent en ligne. Itinéraire et Appeler : liens lus, non suivis.
- Aucun prix d'achat ni montant à l'écran ni dans les réponses de l'écran. `/parametres/` sert seulement des clés de prix vides et le tarif public d'électricité (1,750).

