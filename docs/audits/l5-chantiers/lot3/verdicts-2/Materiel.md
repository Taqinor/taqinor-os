# Matériel — verdict du relecteur neuf, lot 3, tour 2

Pile : f731ea1dc, front 127.0.0.1:5261. Profil `demo_admin`, 1440×900, horloge figée au 24/12/2026 10:30.
Maquette : `maquettes/captures/Materiel.png` et `maquettes/Materiel.dc.html`. Captures : `lot3/preuve-2/Materiel-*`.

## Verdict : PROCHE

La composition est celle de la maquette, à 0 ou 1 px près : en-tête, rail, bandeau 500×176, trois compteurs 256×176, liste 900×604, page de 900 px sans défilement, fond crème. Ce qui l'empêche d'être FIDÈLE : la phrase du bandeau diffère, la colonne de droite est décalée de 56 px (liste de demain vide), et deux gestes sont en échec (imprimer la liste de chargement, « Donner des nouvelles »).

## Écarts de forme (types : a forme, b donnée semée, c clé non servie, d gardé par décision)

| n° | type | mesure | où |
|---|---|---|---|
| F1 | a | « jours où une pose commence : 1 prêt et 2 avec un manque » au lieu de « jours de pose, 3 prêts et 2 avec un manque » (365,6 px contre 269,9) | bandeau |
| F2 | b | « Pose, jour 3 sur 4 · liste à préparer » au lieu de « 60 panneaux · 4 rails » ; bouton « Imprimer la liste de chargement » absent ; carte haute de 132 px à y=752 au lieu de 188 px à y=696 ; bouton or à y=638 au lieu de 582 (+56 px). Le serveur rend `lignes: []` pour l'intervention 5 | colonne de droite |
| F3 | a | jauge « En route » rgb(226,181,74) au lieu de rgb(201,154,43) | ligne Ferme Aït Lahcen |
| F4 | a | noms d'articles en graisse 700 au lieu de 600 | « À commander maintenant » |
| F5 | a, mineur | icônes du coffret et du câble différentes | « À commander maintenant » |
| F6 | a | « rangé pour Équipe Hamza » au lieu de « rangé pour l'Équipe Hamza » | ligne Bennani |
| F7 | a | « équipe à choisir » écrit deux fois sur la même ligne | ligne Villa Idrissi |
| F8 | b | pastille flottante « Déjà sur le chantier : 2 ↓ » (169×32) et fondu sur la 6e ligne ; 7 chantiers à venir au lieu de 4, le groupe « Déjà sur le chantier » passe sous le pli de la carte | liste |
| F9 | b | aucune « Demande » ni « Voir la demande » sur Usine Atlas Plast ; pas de note de livraison sur Riad Fassi. Les clés `demande` et `note` existent côté serveur (code et tests lus), nulles dans la réponse reçue | liste |
| F10 | d | « Nouveau chantier » absent (D-CHL5-12) | en-tête |

Hors taille de maquette : à 1024 px de large, la colonne du nom tombe à 24 px et chaque nom s'écrit deux lettres par ligne (lignes de 382 à 537 px de haut), `Materiel-1024.png`. À 1100 px, 100 px. Correct à partir de 1200 px (200 px).

## Défauts de geste

- **G1, grave — imprimer la liste de chargement donne une feuille inutilisable.** Matériel, « Liste de chargement » (Bennani), « Imprimer ». La feuille ne porte que « × 1, × 12, × 12, × 1 » coupés en haut : ni titre, ni nom d'article, et le voile gris-bleu du dialogue couvre la page (fonds imprimés). Reproduit deux fois. Imprimer la page entière (ce que fera « Imprimer la liste de chargement », même `window.print()`) donne 8 feuilles A4 aux noms écrits une lettre par ligne. Preuves : `Materiel-geste-chargement-imprime.pdf`, `Materiel-geste-chargement-impression.png`. Mesure sous média impression : dialogue `position: static`, `transform: none`, mais placé à x=-397, y=-165 pour 794×330 : il reste décalé de la moitié de sa taille. À l'écran, le dialogue est bon (`Materiel-geste-chargement.png`).
- **G2, moyen — « Donner des nouvelles » ne note rien.** Ferme Aït Lahcen : l'ouverture appelle `GET …/chantiers/80/lien-whatsapp/` (200) et montre le message. « Ouvrir WhatsApp » ouvre bien wa.me (bloqué par mon script, rien n'est parti), puis AUCUNE requête : ni `POST …/nouvelle-donnee/`, ni relecture de l'écran en 6 s. Le fil de la fiche ne porte aucune trace (`Materiel-fiche-ferme.png`). Dans le code, seul « Aujourd'hui » appelle `noterNouvelleDonnee`. Le chantier restera compté « sans nouvelle » alors que le bureau vient d'écrire au client.
- **G3, moyen — « Choisir l'équipe » ne propose aucune équipe.** Villa Idrissi : le dialogue « Planifier la pose » offre un « Technicien » parmi 14 personnes, dont « Directeur » et « Responsable », et par défaut « Garder le technicien actuel » alors qu'il n'y en a pas (`Materiel-geste-choisir-equipe.png`). Ouvert puis fermé, rien d'enregistré.
- **G4, mineur — le titre du dialogue « Donner des nouvelles » est collé au bord haut** : 1 px de marge (`padding-top: 0`), 20 px sur les côtés et sur les autres dialogues (`Materiel-geste-nouvelles.png`).
- **G5, mineur — « Article » dans la recherche ne trouve que les articles manquants** : « onduleur » rend zéro chantier alors que la liste de chargement de Bennani contient un onduleur.
- **G6, mineur — « Installation × 1 » figure dans la liste de chargement** de Bennani : une prestation ne se charge pas.
- **G7, mineur — « liste à préparer » n'est ni un lien ni un bouton** : l'écran signale le travail sans dire où le faire.

Gestes bons : fiche depuis la liste et retour ; « Préparer la commande (2 articles) » (article, client, fournisseur, quantité, bouton or, « Annuler » atténué) ; Ctrl K ; recherche sans casse ni accent (« cable », « kasbah », « CASABLANCA ») et par fournisseur (« cablerie » : Riad Fassi et son câble, `Materiel-recherche-cablerie.png`), et phrase claire quand rien ne correspond ; pastille « Déjà sur le chantier ». Aucune erreur de console.

## Points éprouvés en plus

- Fond crème : OUI, rgb(245,244,240) sur `body` et aux coins de l'image, aussi en fenêtre basse et en Technicien.
- « Donner des nouvelles » appelle le serveur : pour bâtir le lien seulement, jamais pour noter le geste (G2).
- Simple membre d'équipe : NON VÉRIFIÉ à l'écran. Les comptes de simples membres n'ont pas de mot de passe ; `rev_technicien` est CHEF de l'Équipe Hamza, et il voit la sortie de demain (`Materiel-tech.png`). Des tests serveur couvrent le cas (`tests_materiel_chantiers.py`, l. 413 et 436) ; je ne les ai pas lancés.

## Droits

- Technicien, 1440×900 et 390×844 : seulement « À charger demain matin ». Aucun montant, aucun prix d'achat, ni à l'écran ni dans la réponse (`{date, a_charger}`), aucun débordement à 390 px. À 390 px le nom du chantier est coupé (« Usine Atlas Plast … »).
- Responsable : même écran sans bouton or, avec « Commander est réservé aux personnes qui ont le droit d'acheter. » Aucun montant.
- Commercial : page « Accès refusé (403) » (`Materiel-commercial.png`).

## Données changées

Aucune donnée de chantier. Connexions seulement (et le suivi d'usage que le front envoie seul).

## Non vérifié

- Le simple membre d'équipe à l'écran (voir plus haut).
- « Imprimer la liste de chargement » : le bouton n'apparaît pas, la liste de demain est vide. Seule l'impression de la page a été mesurée.
- « Demande » et « Voir la demande » : aucune demande semée.
- « Créer les bons en brouillon » : dialogue lu puis annulé.
- « Donner des nouvelles » d'Aujourd'hui : l'appel qui note le geste est lu dans le code, pas rejoué.

## Sort des écarts du tour 1 (lu après avoir écrit le verdict)

| tour 1 | sort | constat du tour 2 |
|---|---|---|
| 1 « Ctrl K » absent | RÉGLÉ | touche affichée, le raccourci place le curseur (`Materiel-reel.png`) |
| 2 champ 380×44 en 16 px | RÉGLÉ | 380×40, même taille de texte que la maquette |
| 3 pastilles « ! manque » grises | RÉGLÉ | signe et mot dorés, séparés |
| 4 « Déjà sur le chantier » invisible | RÉGLÉ autrement | pastille qui y mène ; absente de la maquette (F8) |
| 5 « Ouvrir la fiche » / « Liste de chargement » | PARTIEL | libellé et dialogue justes, impression inutilisable (G1) |
| 6 mots | PARTIEL | « prêt », « × 1 », « 1 coffret » corrigés ; restent la phrase du bandeau (F1) et « pour Équipe » (F6) |
| 7 ligne « À charger » sur 2 lignes | RÉGLÉ | « Équipe Hamza — Usine Atlas Plast » sur 1 ligne |
| 8 tuile de la Ferme neutre | RÉGLÉ | tuile dorée « liv. 27 » |
| 9 `demande` nulle | PARTIEL | clé calculée côté serveur, encore nulle ici, rien à voir à l'écran (F9) |
| 10 `note` nulle | PARTIEL | idem (F9) |
| 11 liste de demain vide | NON FAIT | toujours `lignes: []` (F2) |
| 12 pas de crochets, 3 jours, 5 complets | NON FAIT (donnée semée) | inchangé, sans défaut d'écran |
| 13 « Nouveau chantier » | GARDÉ | D-CHL5-12 |
| MAT-1 trois chiffres pour la Ferme | PARTIEL | « Matériel complet 3 / 5 » des deux côtés, plus de faux « complet » ; la pastille du fil dit encore « 0 / 2 » (`Materiel-fiche-ferme.png`) |
| MAT-2 Villa Idrissi | PARTIEL | « Choisir l'équipe », date préremplie ; le dialogue n'offre toujours pas d'équipe (G3) |
| MAT-3 recherche | RÉGLÉ | « cablerie » sans accent trouve l'article ET Riad Fassi |
| MAT-4 dialogue de commande | RÉGLÉ | quantité, fournisseur, bouton or, « Annuler » atténué (`Materiel-geste-commande.png`) |
| MAT-5 « Donner des nouvelles » | PARTIEL | propose un message WhatsApp ; rien n'est noté (G2) |
| MAT-6 Commercial en 403 | NON FAIT | toujours « Accès refusé (403) », contraire à D-CHL5-10 |

Aucune régression sur un point du tour 1. Le titre collé au bord, corrigé sur la commande, existe sur « Donner des nouvelles » (G4).

Lot 2 : 1, 2, 3, 5, 6 réglés ; 4 (fond bleuté), partiel au tour 1, est RÉGLÉ : rgb(245,244,240) partout dans le module ; 7 gardé.
