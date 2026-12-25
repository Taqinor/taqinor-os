# Ma journée (téléphone) — verdict du tour 8 (relecteur neuf)

Écran `/ma-journee`, 390×844 (et 360×800, 360×740, 430×932, 320×568), pile 5261/8051, tête servie af9c55eb59, jeudi 24/12/2026. Profils : rev_technicien (Hamza), rev_technicien2 (Youssef).
Captures : `lot3/preuve-8/TelJournee-*.png` (préfixe omis ci-dessous). D'autres relecteurs utilisaient la pile en même temps.

## Verdict : FIDÈLE

Le dernier point moyen (« Connexion perdue » au retour hors ligne) est réglé, y compris après un geste gardé et après « Terminer ».
Ni majeur ni moyen vu. Avec le même état que la maquette (un arrêt, un chantier demain), chaque texte mesuré est à 2 px au plus de sa place, page 844 sur 844 (`cote-a-cote-1x1`, `1x1-390x844`).

## Ce qui reste (n'empêche pas FIDÈLE)
| Id | Gravité | Écart | Fermable |
|---|---|---|---|
| T8-J1 | Mineur | Riad Fassi demain : « Manquant : 1 coffret AC 25 A, **20 câbles solaire 6 mm² (au mètre)** ». Matériel, pour la même ligne : « **20 m de câble solaire 6 mm²** ». Le technicien lit 20 câbles et peut le répéter ainsi au bureau. Attendu : la phrase de Matériel. (`2x2-390x844`, `2x2-materiel`) | par le code |
| T8-J2 | Mineur | Quand la tournée ne peut pas être lue, « Ensuite » affirme « Demain : à renseigner » au-dessus de « Tournée indisponible — vérifiez la connexion » : cela se lit comme un oubli du bureau alors que rien n'a été lu. Attendu : ne rien dire de demain. (`tournee-coupee`) | par le code |

Différences qui viennent des données : « Tout est envoyé », « Départ du dépôt : à renseigner », « Rien, tout est déjà sorti », « sur 222 » ; « GPS à autoriser » vient du navigateur, qui n'a pas donné la position. Aucun écart ne demande une décision de Reda.

## Rejoué en premier
**T4-FIN-2 : RÉGLÉ. « Connexion perdue » : 0 seconde, à chaque essai.** Mesure des avis visibles toutes les 0,1 à 0,2 s.
| Parcours hors ligne | Essais | Résultat |
|---|---|---|
| Fin de journée (ouverte avec réseau), coupure, retour | 3 (40, 25, 25 s) | jamais ; « Hors ligne · données de HH:MM » seulement (`hl-essai1-1s` à `hl-essai3-20s`) |
| « Terminer la journée » hors ligne, retour | 3 (25 s chacun) | jamais ; « Usine Atlas Plast : journée terminée » reste lisible, « 1 à envoyer » (`garde-fin1-retour-1s`, `-6s`, `-15s`, `garde-fin2-…`, `garde-fin3-…`) |
| Case « Onduleur » cochée hors ligne, puis Mes chantiers et retour | 1 (20 + 20 s) | jamais ; 7/11 et « 1 à envoyer » (`garde-coche-journee-2s`, `garde-coche-retour-8s`) |
| Retour d'Interventions, Planification, Mes chantiers, Matériel | 1 chacun | jamais (`hl-retour`) |

Au retour du réseau (3 essais du premier parcours), « Hors ligne » disparaît en 0,2 s environ, sans avis. Le verdict TelFin écrit à 14:01 décrit la tête précédente.

**T7-J1 : RÉGLÉ.** « À charger : 12 panneaux mono 550W, 1 onduleur hybride 5kW et 1 autre », puis « Manquant : … — prévenez le bureau ». Un article à stock 0 n'est donc plus dit « à charger ». Mêmes articles et quantités que Matériel ; reste T8-J1 (`2x2-390x844`, `1x2-390x844`, `2x2-materiel`).
**T7-J2 : RÉGLÉ.** Interventions jamais ouverte, hors ligne : message, « Réessayer » et les trois onglets (`hl-interventions`, `hl-planification`).
**T7-J3 : RÉGLÉ.** À 360 px, « Demain · Usine Atlas Plast, jour 3 » entier (`1x1-360x800`, `taille-360x800`).

**Montants, Technicien : aucun lisible.** Des montants écrits exprès dans les consignes d'accès d'Omar Tazi (« 900 DH », « 4 500 à encaisser », « DH 900 ») ressortent « [montant réservé au bureau] » à l'écran et dans les réponses de la tournée et du chantier (`tazi-argent`). Corps des réponses relus sur les écrans parcourus : rien d'autre. Les réglages société servis au technicien sont, pour les champs de prix et de remise, les mêmes que pour l'administrateur et vides sur cette base : à vérifier avec des valeurs remplies.

## Sort des autres points précédents
| Point | Sort | Preuve |
|---|---|---|
| T6-J1 second chantier de demain | Tient | `1x2-390x844` |
| T6-J2 « Il me manque » entier à l'ouverture | Tient, à 360×740 aussi | `2x2-360x800`, `taille-360x740` |
| T6-J3, T3-J1 « Aujourd'hui · Omar Tazi » | Tient | `reel` |
| T6-J4 ligne du second arrêt touchable | Tient, retour compris | `tazi-argent`, `tazi-retour` |
| T6-J5 « Appeler le client » sur une ligne | Tient | `taille-360x800` |
| T5-J3, T4-J1, T5-J4 hors ligne et barre du bas | Tiennent | `hl-mes-chantiers`, `hl-voir-liste` |
| T4-J2 « À charger » d'accord avec Matériel | Tient (mot de T8-J1 près) | `2x2-materiel` |
| Tour 7, à vérifier : « Tournée indisponible » sans reprise | Reprise seule en 11,9 s et 10,5 s après la fin de la coupure ; la ligne « À charger » suit 3,4 s plus tard | `tournee-revenue`, `chargement-revenu1` |
| Accord GPS sur un téléphone partagé | Bon : après Hamza, Youssef doit donner le sien | `gps-youssef` |
| T6-J6, T5-J1, T5-J5, T5-J2, T4-J3, T4-J5 à T4-J8 | Non rejoués exprès | — |

Aucune régression vue.

## Tâche ACHT1342 : TENUE À L'ÉCRAN
Trois lignes lisibles au-dessus du bouton doré, titres entiers, « Demain » et « À charger » d'accord avec Matériel chantier par chantier, barre du bas dès l'ouverture, aucune cible visible sous 44 px dans les feuilles mesurées. Réserve : T8-J1.
Preuves : `1x1-390x844`, `reel`, `2x2-390x844`, `01-tout-de-suite`, `g-photos`, `g-check`, `g-series`, `g-manque`.

## Remarques
- Deux chantiers demain : la page défile de 37 px à 390×844 avec deux arrêts, de 73 à 118 px à 360×800. Les deux boutons du pied restent entiers.
- 360×740, deux arrêts : la ligne « À charger » est sous le pied fixe à l’ouverture, il faut défiler (`taille-360x740`).
- 320×568 : date et « GPS à autoriser » coupés (`taille-320x568`). Déjà noté au tour 7.
- Ouvertures parfois lentes (10 à 13 s) pendant que d'autres relecteurs chargeaient la pile : cause non établie.

## Bon, à ne pas casser
- Géométrie de la maquette ; pied fixe ; un chantier par ligne demain ; « Manquant … prévenez le bureau » en orange.
- « Hors ligne · données de HH:MM », « 1 à envoyer », « Hors ligne — coché, synchro au retour du réseau. », « journée terminée ».
- Reprise seule de la tournée ; masquage des montants ; accord GPS par personne.

## Pas essayé
Envoi d'une demande de matériel (elle resterait au bureau) ; accord GPS de Youssef ; « Terminer » puis retour du réseau (la journée ne se rouvre pas) ; signature ; prise de photo réelle ; rechargement complet hors ligne ; vrai téléphone.

## Données changées
- Riad Fassi (intervention 8) : 26/12 → 25/12 → 26/12, quatre fois ; relue au 26/12.
- Omar Tazi (intervention 2) : 24/12 → 08/01/2027 → 24/12, une fois ; relue, seul le compteur de version diffère.
- Chantier 68 : consignes et horaires d'accès remplis d'un texte « T8 … », deux fois, puis remis à vide.
- Accord GPS de Hamza donné à l'écran (reste).
- Case cochée et « Terminer » hors ligne : navigateur fermé sans réseau, rien n'est arrivé au serveur (relu : 6 cases, journée non terminée).
- Automatique : traces d'usage, enregistrements de navigateur, signalements de problème client.
