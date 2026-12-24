# Ma journée (téléphone) — verdict du tour 7 (relecteur neuf)

Écran `/ma-journee`, 390×844 (et 360×800, 360×740, 430×932, 320×568), pile 5261/8051, tête servie ff56ad77f1, jeudi 24/12/2026. Profils : rev_technicien (Hamza), rev_technicien2 (Youssef).
Captures : `lot3/preuve-7/TelJournee-*.png` (préfixe omis ci-dessous). D'autres relecteurs utilisaient la pile en même temps.

## Verdict : PROCHE

Les deux points moyens du tour 6 sont réglés et la géométrie est celle de la maquette (un arrêt, un chantier demain).
Un seul point moyen reste : hors ligne, revenir sur « Ma journée » affiche encore « Connexion perdue… réessayez ».

## Ce qui sépare de FIDÈLE
| Id | Gravité | Écart | Fermable |
|---|---|---|---|
| T4-FIN-2 (contre-vérification c) | Moyen | Hors ligne, retour de « Fin de journée » vers « Ma journée » : « Connexion perdue. Vérifiez le réseau, puis réessayez. » apparaît aussitôt (deux avis, puis un), encore là à 17 s. Il couvre la ligne « Usine Atlas Plast : journée terminée », alors que l'écran dit déjà « Hors ligne ». Vu 3 fois sur 3, et aussi au retour de « Mes chantiers ». Attendu : aucun avis. | fermable par le code (cadre commun, selon le constructeur ; non vérifié par moi) |

Preuves : `fin-4-retour-1s`, `fin-5-retour-12s`, `rl1-journee-2s`, `rl2-journee-17s`, `hl-retour`.

## Contre-vérifications du tour 7
- (a) Deux chantiers demain, chacun SON matériel : **OUI**. « Usine Atlas Plast, jour 3 / Rien, tout est déjà sorti » et « Riad Fassi — Fès / 12 panneaux mono 550W, 1 onduleur hybride 5kW et 3 autres », d'accord avec l'écran Matériel (`1x2-390x844`, `2x2-360x800`, `2x2-materiel`).
- (b) Deux arrêts, « Il me manque du matériel » entier à l'ouverture à 360×800 : **OUI**, de 609 à 657 px, touchable, avec un ou deux chantiers demain (`taille-360x800`, `2x2-360x800`). Avec 2 arrêts et 2 chantiers, la page défile de 42 px (102 px à 360×740) pour atteindre « Voir la liste » (`2x2-360x800-bas`, `2x2-360x740`).
- (c) Pas de « Connexion perdue » au retour : **NON**, voir plus haut. Réserve : la journée était déjà terminée par un autre relecteur ; j'ai testé le retour hors ligne, pas l'appui sur « Terminer » hors ligne.

## Sort des points précédents
| Point | Sort | Constat à l'écran | Preuve |
|---|---|---|---|
| T6-J1 second chantier de demain | RÉGLÉ | Voir (a). | `1x2-390x844` |
| T6-J2 « Il me manque » caché | RÉGLÉ | Voir (b). | `2x2-360x800` |
| T6-J3 « jour 1 » d'une pose d'un jour | RÉGLÉ | « Aujourd'hui · Omar Tazi ». | `reel` |
| T6-J4 ligne du second arrêt non touchable | RÉGLÉ | Bouton de 44 px, ouvre « Sur le toit », le retour marche. | `g-ligne-tazi`, `g-ligne-tazi-retour` |
| T6-J5 « Appeler le client » sur deux lignes | RÉGLÉ | Une ligne à 360 px. | `taille-360x800` |
| T6-J6 titres hors ligne | RÉGLÉ | « Planification » et « Interventions » entiers. | `f-hl-planification`, `f-interventions` |
| T5-J1 « à renseigner » à l'ouverture | RÉGLÉ | « Chargement… » puis le texte juste. | `ouv-1`, `ouv-c1` |
| T5-J3, T4-J1 hors ligne | RÉGLÉ | On reste dans l'application, message et « Réessayer ». | `hl-mes-chantiers`, `hl-voir-liste` |
| T5-J4 autre barre du bas | RÉGLÉ | Trois onglets sur Interventions et Planification ; exception T7-J2. | `f-interventions`, `f-planification` |
| T5-J5 « 2 photos requises » | RÉGLÉ | Accord juste. | `g-carte` |
| T4-J2 « À charger » | RÉGLÉ | D'accord avec Matériel. | `reel`, `materiel` |
| T4-J3 nom du technicien | RÉGLÉ | « Technicien : Hamza Chef ». | parcours s3 à s6 |
| T4-J5 liste « Il me manque » | RÉGLÉ | 8 articles, aucun service. | `f-manque` |
| T4-J6 « Bienvenue » à répétition | RÉGLÉ | Affiché une fois sur un navigateur neuf ; plus après fermeture, déconnexion puis vraie reconnexion ; jamais sur « Ma journée ». | `bv2-1-arrivee`, `bv2-3-sortie`, `bv2-4-apps`, `bv2-5-journee` |
| T3-J1 deuxième arrêt du jour | RÉGLÉ | Présent. | `reel` |
| T5-J2, T4-J7, T4-J8 | non rejoués | — | — |

## Points nouveaux (tous mineurs, fermables par le code)
| Id | Écart | Preuve |
|---|---|---|
| T7-J1 | Riad Fassi : « À charger » compte les articles manquants comme chargeables (« et 3 autres »), alors que Matériel dit « Manquant : 1 coffret AC 25 A, 20 m de câble solaire 6 mm² ». Rien ne le signale sur « Ma journée ». La ligne est coupée après le premier article. « Voir la liste » donne la vérité en un appui. | `1x2-390x844`, `2x2-materiel` |
| T7-J2 | Cadre commun : hors ligne, Interventions jamais ouverte sur ce téléphone montre l'ancien en-tête à menu et aucune barre du bas. Message, « Revenir » et « Réessayer » présents. | `f-hl-interventions` |
| T7-J3 | À 360 px, nom du chantier de demain coupé : « Usine Atlas… , jour 3 ». | `1x1-360x800`, `taille-360x800` |

## Tâche ACHT1342 : TENUE À L'ÉCRAN
Trois lignes lisibles au-dessus du bouton doré, titres entiers, « Demain » et « À charger » d'accord avec Matériel chantier par chantier, feuilles sans cible visible sous 44 px, « Choisir une photo », « N points restants », « Appeler le client », « Fin de journée » dans Plus. Réserve : T7-J1.
Preuves : `1x1-390x844`, `f-photos`, `f-checklist`, `f-series`, `f-manque`, `g-plus`.

## À vérifier (pas des constats)
- Une fois, juste après connexion et réseau présent, « Tournée indisponible — vérifiez la connexion » avec « Réessayer » ; pas de reprise seule en 45 s (`2x2-390x844`). Ouvertures lentes aussi (contenu à 13,4 s, `ouv-c3`). Plusieurs relecteurs chargeaient la pile : cause non établie.
- 2 arrêts et 2 chantiers à 390×844 : pas de capture mesurée (tentative tombée sur ce cas).
- 320×568 : salutation et « GPS à autoriser » coupés, une ligne et demie visible (`taille-320x568`). Simple remarque.

## Ce qui est bon, à ne pas casser
- Un arrêt, un chantier demain, 390×844 : positions de la maquette, sans défilement (`1x1-390x844`).
- Pied fixe avec « Il me manque du matériel » ; une ligne par chantier demain ; ligne Omar Tazi touchable.
- « Usine Atlas Plast : journée terminée », puis l'arrêt suivant et « Commencer le chantier » (`bv2-5-journee`).
- « Hors ligne · données de HH:MM », messages hors ligne dans l'application, feuille « Envoi au bureau », Itinéraire et Appeler.

## Pas essayé
« Terminer la journée » hors ligne puis retour du réseau (journée déjà terminée par un autre relecteur) ; envoi d'une demande de matériel ; accord GPS de Youssef ; signature ; Rafale hors ligne ; rechargement complet hors ligne.

## Données changées
- Riad Fassi (intervention 8) : 26/12 → 25/12 → remis au 26/12.
- Omar Tazi (intervention 2) : 24/12 → 08/01/2027 → remis au 24/12.
- Dates et statuts relus après remise ; seuls les compteurs de version ont avancé.
- Automatique : traces d'usage, enregistrements de navigateur à la connexion, signalements de problème client. Aucune note, photo, coche ni fin de journée de ma part.
