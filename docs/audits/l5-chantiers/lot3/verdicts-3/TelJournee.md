# Tour 3 — « Ma journée » (technicien, téléphone 390×844)

Pile réelle 5261 / 8051, tête efd8759f37, jour du semis jeudi 24/12/2026, horloge figée à 09:30 (heure marocaine).
Comptes : `rev_technicien`, puis `demo_admin`. Captures : `lot3/preuve-3/TelJournee-*.png` ; principale : `TelJournee-reel-t3.png`.
Première partie écrite AVANT la lecture du verdict du tour 2.

## Verdict : PROCHE

La géométrie est celle de la maquette à 1 px près, et chaque geste de la journée répond, en ligne comme hors connexion.
Ce n'est pas FIDÈLE : un ajout visible (pastille GPS) et trois écarts d'usage nommés plus bas. Aucun écart majeur.

## Mesures (réel / maquette)

| Bloc | Réel | Maquette | Écart |
|---|---|---|---|
| En-tête | 16,14 · 358×48 | 16,14 · 358×48 | 0 |
| Pastille d'envoi (hauteur) | 44 | 44 | 0 |
| Carte « Maintenant » | 16,72 · 358×213 | 16,72 · 358×212 | +1 |
| Itinéraire / Appeler le client | 156×48, y 221 | 156×48, y 220 | +1 |
| « À faire sur ce chantier » | y 296 ; lignes 322, 383, 444 de 60 | y 296 ; liste 322 à 504 | ≤ 1 |
| « Ensuite » | y 516, carte jusqu'à 643 | y 516, carte jusqu'à 643 | 0 |
| « Il me manque du matériel » | 16,653 · 358×48 | y 653, h 48 | 0 |
| « Continuer le chantier » | 16,716 · 358×56 | y 716, h 56 | 0 |
| Barre du bas | 0,780 · 390×64, libellés 13 px | 780, h 64, 13 px | 0 |

Page de 390 px de large, sans débordement.

## Écarts

### Majeurs
Aucun.

### Moyens
- **T3-J1 — Le deuxième arrêt du jour n'est pas annoncé.** `rev_technicien` a deux poses aujourd'hui : Usine Atlas Plast et Omar Tazi (Casablanca).
  L'écran ne montre que la première, et « Ensuite » passe directement à demain. Omar Tazi n'apparaît que sous Plus › « Carte et liste du jour ».
  Attendu : « Ensuite » cite d'abord l'arrêt suivant du jour. Risque : le technicien quitte le premier chantier en croyant sa journée finie.
  Captures : `reel-t3`, `geste-liste-du-jour-bas`.
- **T3-J2 — Une photo prise par « Rafale » est perdue sans un mot si l'on ferme la feuille.** Gestes : Photos du jour › Rafale › choisir une photo ›
  « 1 photo en attente — Toiture avant pose » › Fermer. Rouvrir : la photo n'est plus là, le compte reste à 18 et la pastille dit « Tout est envoyé ».
  Attendu : l'envoyer comme le fait « Photo », ou avertir avant de fermer. Le mot « en attente » trompe : c'est aussi celui de la vraie file d'envoi.
  Rejoué en ligne et hors connexion. Captures : `rafale-1-choisie`, `rafale-2-fermee`, `rafale-3-rouverte`.
- **T3-J3 — Hors connexion, la feuille des photos dit « Hors ligne — Connexion rétablie. »** Deux affirmations contraires sur la même ligne, tant qu'aucune photo n'attend.
  Attendu : « Hors ligne », rien d'autre. Captures : `hors-1-photos`, `photo-3-rouverte`.

### Forme
- **T3-J4 — Pastille « GPS à autoriser » ajoutée** à droite du titre « À faire » (y 296, 13 px), absente de la maquette. Elle ne déplace rien et mène à une explication utile,
  mais son bouton « Pourquoi ? » ne fait que **16 px** de large (16×48), quand toutes les autres cibles sont à 48. Capture : `reel-t3`.
- **T3-J5 — L'écran des conditions GPS** (avant acceptation) garde l'ancien habillage : texte à 12 px, bouton « J'ai lu et j'accepte » de 40 px de haut. Visible derrière le mot de bienvenue sur `01-ouverture`.
- **T3-J6 — La barre du bas change d'un écran à l'autre** : trois onglets à 13 px sur Ma journée, cinq à 9,9 px sur « Mes chantiers » et « Voir la liste », avec des titres coupés. Captures : `geste-mes-chantiers`, `geste-voir-liste`.
- **T3-J7 — « 1 photo(s) en attente d'envoi »** : pluriel entre parenthèses. Capture : `photo3-4-rafale-rouverte`.

### Ne comptent pas
- (b) 222 numéros au lieu de 216, nombre de photos, date, « 1 à envoyer » / « Tout est envoyé ». « Demain vendredi 25 · Usine Atlas Plast, jour 3 » passe à la ligne parce que le nom est plus long ; la carte garde sa hauteur.
- (b) « À charger demain matin : à renseigner » : la pose de demain n'a pas de préparation. « Voir la liste » ouvre « Pose, jour 3 sur 4 · aucun article listé », sans rien inventer.
- (c) « Départ du dépôt à … » absent : aucune heure de départ prévue n'est enregistrée, le serveur rend donc toujours vide et l'écran se tait. Le cas « avec » ne peut pas exister aujourd'hui.

## Points rejoués exprès

| Point | Résultat | Capture |
|---|---|---|
| Hors connexion, « Continuer » et nom du chantier | Ouvrent « Sur le toit » complet ; plus de « Cette intervention n'est pas dans votre journée » | `hors-10-continuer` |
| Hors connexion, photo (« Photo », ou « Rafale » puis « Envoyer ») | Comptée tout de suite, « 2 à envoyer », gardée après fermeture ; au retour du réseau, envoyée **sans recharger** (deux réponses 201), « Tout est envoyé » | `photo3-6` à `photo3-10` |
| Hors connexion, numéro de série | Ajouté (97 → 98), « 1 à envoyer » ; envoyé à la réouverture avec réseau, 98 conservé | `hors-5-serie-saisie`, `hors-16-reseau-recharge` |
| Hors connexion, matériel manquant | Dit clairement qu'il faut du réseau et que rien n'est parti | `hors-8-manque` |
| Feuille « Envoi au bureau » | Texte juste dans chaque état | `hors-9-envoi`, `photo3-7-feuille-envoi` |
| « Fermer » | 48×48 dans toutes les feuilles | `geste-*` |
| « GPS à autoriser » | Feuille d'explication ouverte | `geste-gps-pourquoi` |
| Montants | Aucun à l'écran ; aucun prix d'achat ni de vente dans les réponses lues avec `rev_technicien` | — |
| `demo_admin` | Même habillage, « Aucune intervention aujourd'hui », aucun lien d'appel | `admin-0-ma-journee` |

## ACHT1341 et ACHT1342

- **ACHT1341** : prouvée. Itinéraire, Appeler le client (liens vérifiés, non déclenchés), photos, check-list, séries, matériel manquant, continuer, nom du chantier, voir la liste, mes chantiers, envoi, Plus (dont Fin de journée) : tous atteignables à 390×844, sans erreur serveur.
- **ACHT1342**, écarts nommés par la tâche :

| Écart | État |
|---|---|
| Le doré cache la 3e ligne | fermé (ligne finie à 504, doré à 716) |
| Champs de séries 40 px, « Fermer » 24 px | fermés (« Fermer » 48 mesuré ; champ de série de la même hauteur à l'œil sur la capture) |
| Champ de fichier natif | fermé (« Choisir une photo ») |
| Bande beige | fermé |
| « Aucun arrêt géolocalisé » | fermé (absent de l'écran) |
| Barre du haut à 9,6 px | fermé (absente) |
| Ligne GPS à 11 px | fermé (13 px) |
| Pluriel faux | fermé sur l'écran ; reste « photo(s) » dans la feuille (T3-J7) |
| Libellé « Appeler le client » | fermé |
| Bouton « Fin de journée » en trop | fermé (rangé sous Plus) |

La condition « PROCHE sans écart nommé » n'est pas remplie à la lettre : T3-J1 à T3-J7 restent nommés.

## À ne pas casser
Géométrie au pixel ; envoi automatique sans recharger ; « Continuer » hors connexion ; feuille « Envoi au bureau » ; refus honnête du matériel manquant sans réseau ; silence plutôt qu'une heure de départ inventée.

## À vérifier (non prouvé)
- Recharger la page sans réseau donne la page d'erreur du navigateur : cette pile ne sert aucun service hors ligne (`sw.js` absent), sans doute propre au montage de test.
- Pastille GPS une fois la position autorisée : non essayé (il aurait fallu simuler une position).
- Client opposé à tout contact : aucun dans la journée de `rev_technicien` (deux arrêts, tous deux appelables). Non essayé.
- Écran après « Terminer la journée » : non essayé, l'intervention 4 servait à d'autres relecteurs.

## Données que j'ai changées
Intervention 4 : un numéro `T3-JOURNEE-001` (Panneau mono 550W) et quatre photos de test (trois « Toiture avant pose », une « Vue d'ensemble de l'installation »). Conditions GPS acceptées pour `rev_technicien`. Rien signé, aucune demande de matériel, aucun message.

---

# Partie 2 : sort des points du tour 2 (fichier ouvert après la partie 1)

13 RÉGLÉ, 1 PARTIEL, 4 NON FAIT, 1 sans objet, 0 RÉGRESSION. Teintes relevées au pixel sur `reel-t3` et sur la maquette.

| Tour 2 | Sort | Constat du tour 3 | Capture |
|---|---|---|---|
| E1 ombre grise au bord gauche | RÉGLÉ ici | Mêmes teintes que la maquette (244,243,239 à x0). Reste sur Mes chantiers et Matériel (216 à x0) | `reel-t3`, `geste-mes-chantiers`, `geste-voir-liste` |
| E2 lueur dorée | RÉGLÉ | (87,76,61) au point 340,85, comme la maquette | `reel-t3` |
| E3 vert « Sur site » | RÉGLÉ | (148,228,190) contre (143,227,191) | `reel-t3` |
| E4 icônes | RÉGLÉ | Presse-papiers coché, colonnes libres, petite épingle, calendrier simple | `reel-t3` |
| E5 « GPS à autoriser » ajouté | NON FAIT | Toujours là ; cible de 16 px de large (T3-J4) | `reel-t3` |
| E6 jour abrégé | RÉGLÉ | « Demain vendredi 25 » en entier | `reel-t3` |
| E7 départ du dépôt | NON FAIT | Type (c) : aucune heure prévue n'est enregistrée ; l'écran se tait | `reel-t3` |
| E8 « à renseigner » | NON FAIT | Type (b) : pas de préparation pour demain | `reel-t3` |
| E9 données | sans objet | (b) | — |
| G1 photos sans réseau | RÉGLÉ | Emplacements et boutons présents ; photo gardée, comptée, envoyée au retour | `photo3-5` à `photo3-10` |
| G2 séries sans réseau | RÉGLÉ | Champ présent, numéro ajouté puis envoyé | `hors-5-serie-saisie` |
| G3 « Continuer » sans réseau | RÉGLÉ | « Sur le toit » complet, une seule visite en ligne avant la coupure | `hors-10-continuer` |
| G4 photos en double | RÉGLÉ | Un seul groupe « Hors créneau » ; 18 corbeilles pour 18 prises | `geste-photos-bas` |
| G5 « Demain » perdu après un aller-retour | RÉGLÉ | « Demain » et « À charger » restent | `hors-11-retour` |
| G6 liens dorés illisibles | RÉGLÉ | Bleu, environ 6,2:1 ; numéros 5,9:1 | `geste-liste-du-jour-bas` |
| G7 deuxième arrêt muet | NON FAIT | Inchangé (T3-J1). La maquette ne le montre pas : à trancher par Reda | `reel-t3` |
| G8 « Mes chantiers » sur colonnes vides | PARTIEL | Titre « 1 chantier en cours » et raccourci « En cours · 1 », mais les deux colonnes visibles sont encore vides | `geste-mes-chantiers` |
| G9 feuille GPS | RÉGLÉ | Croix 48×48 ; texte le moins contrasté 5,8:1 | `geste-gps-pourquoi` |
| G10 heure des vignettes coupée | RÉGLÉ | Date et heure entières, sur deux lignes | `rafale-3-rouverte` |

Restes des tours d'avant : le bandeau hors ligne qui poussait la page est RÉGLÉ (la date dit « Hors ligne · données de 09:30 », rien ne bouge avec « 1 à envoyer » ou « 2 à envoyer », `photo4-3-fermee-25s`).
Compteur de la check-list après une coche sans réseau : NON VÉRIFIÉ, je n'ai rien coché. Journée terminée : NON VÉRIFIÉ.

À vérifier aussi : au même instant, Ma journée dit « données de 09:30 » et Matériel « Tout est à jour · 10:30 ». L'horloge du navigateur était figée ; à revoir sur un vrai téléphone (`hors-11-retour`, `geste-voir-liste`).
