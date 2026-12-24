# Ma journée (téléphone) — verdict du tour 6 (relecteur neuf)

Écran `/ma-journee`, 390×844 (et 360×740, 430×932), pile 5261/8051, jeudi 24/12/2026. Profils : rev_technicien (Hamza), rev_technicien2 (Youssef), rev_responsable.
Tête 3d3e6c5a89, déduite du dossier de code de la pile : le front n'affiche pas son SHA.
Captures : `lot3/preuve-6/TelJournee-*.png`. Mesures : `s1a.json` à `s7.json`, dossier `t6-journee` du scratchpad.

## Verdict : PROCHE

Presque tous les points du tour 5 sont réglés et la forme est celle de la maquette jusqu'à « Ensuite » (`cote-a-cote`).
Deux points moyens restent, tous deux dans « Ensuite » : le second chantier de demain n'est pas nommé, et « Il me manque du matériel » est caché à l'ouverture quand la journée a deux arrêts.

## Ce qui sépare de FIDÈLE
| Id | Gravité | Écart | Fermable |
|---|---|---|---|
| T6-J1 | Moyen | Avec deux chantiers demain (Usine Atlas Plast et Riad Fassi à Fès, le 25/12), « Demain » ne nomme que l'Usine. Juste dessous, « À charger demain matin : 12 panneaux mono 550W,… » : ces panneaux sont pour Riad Fassi, l'Usine étant « déjà sorti du stock ». Le technicien croit charger pour l'Usine et ignore Fès. La ligne est aussi coupée après le premier article. L'écran Matériel, lui, est juste. Attendu : les deux chantiers nommés, et la charge rattachée au bon. Preuves : `ch-journee`, `ch-materiel`, `s5.json` | **Par le code** (réponse du serveur et écran) |
| T6-J2 | Moyen | Avec deux arrêts aujourd'hui, la ligne ajoutée pousse « Il me manque du matériel » de 653 à 706 px (53 px). Le bouton doré commence à 716 : on ne voit à l'ouverture qu'un liseré de 10 px sur 48. Il faut défiler de 52 px, puis il est entier (654). Preuves : `cote-a-cote`, `reel`, `reel-bas`, `s2.json` | **Demande une décision de Reda** : la maquette ne montre qu'un arrêt. Accepte-t-on ce défilement les jours à deux arrêts, ou faut-il garder ce bouton toujours visible (et où) ? Ensuite, par le code |

## Sort des points précédents
12 RÉGLÉ, 0 PARTIEL, 1 NON FAIT, 0 RÉGRESSION, 1 non revérifié.

| Point | Sort | Constat à l'écran | Preuve |
|---|---|---|---|
| T3-J1 deuxième arrêt du jour | RÉGLÉ | « Aujourd'hui · Omar Tazi, jour 1 », puis « Demain vendredi 25 · Usine Atlas Plast, jour 3 ». Effet de bord : T6-J2. | `reel` |
| T5-J1 « à renseigner » à l'ouverture | RÉGLÉ | 4 ouvertures : « Chargement… » 1,5 à 2,4 s, puis le texte juste. Jamais « à renseigner ». | `attente-2`, `s2.json` |
| T5-J2 page vide à l'ouverture | RÉGLÉ | Trois blocs d'attente dès les premières images. | `attente-1` |
| T5-J3 titres coupés hors ligne | RÉGLÉ | « Chantiers », « Matériel », « Interventions » entiers. | `hl-mes-chantiers`, `hl-voir-liste`, `hl-menu-interventions` |
| T5-J4 autre barre du bas (5 onglets) | NON FAIT | Toujours là sur Interventions et Planification. Mineur, cadre commun, hors de cet écran : ne compte pas dans le verdict. | `interventions`, `hl-menu-planification` |
| T5-J5 « photo(s) requise(s) » | RÉGLÉ | « 2 photos requises ». | `g-carte` |
| T4-J1 hors ligne | RÉGLÉ | Voir contre-vérification (d). | `hl-*` |
| T4-J2 « À charger » | RÉGLÉ | D'accord avec l'écran Matériel. | `reel`, `materiel` |
| T4-J3 champ Technicien vide | RÉGLÉ | « Technicien : Hamza Chef » en texte. | `interventions` |
| T4-J4 seconde notice après l'accord | RÉGLÉ | Écran affiché en 3,3 s, en haut de page, aucune seconde notice, ni après recharge. | `a4-apres-accord`, `a5-recharge` |
| T4-J5 service proposé en matériel | RÉGLÉ | Six articles, aucun service. | `g-manque`, `s4.json` |
| T4-J6 « Bienvenue » | Non revérifié | Vu une fois sur navigateur neuf ; son retour après reconnexion n'a pas été contrôlé. | — |
| T4-J7 Rafale hors ligne | RÉGLÉ | « 1 photo à vérifier », puis « 1 à envoyer » et « 1 photo de la rafale gardée ». | `raf-1`, `raf-2` |
| T4-J8 barre pendant le chargement | RÉGLÉ | Trois onglets de 13 px, jamais cinq. | `attente-1` |

## Contre-vérifications demandées
- **(a) Accord GPS, autre technicien, même navigateur : confirmé.** Hamza accepte et se déconnecte ; Youssef se connecte et la notice lui est représentée. Aucun appel de position pour lui, même hors ligne ou si le serveur des accords ne répond pas. Je n'ai pas accepté pour lui. Hamza revient : pas de nouvelle notice. Réserve : Youssef n'a aucune intervention ce jour-là, donc le suivi d'un second technicien en mission n'a pas pu être observé.
- **(b) « Ensuite » montre l'autre arrêt du jour avant demain : confirmé.**
- **(c) « Rien, tout est déjà sorti » seulement si c'est vrai : confirmé.** Vrai quand seule l'Usine était prévue. Quand Riad Fassi est passé au 25/12, le texte est devenu « 12 panneaux mono 550W,… » ; il est redevenu « Rien » quand il est reparti au 26.
- **(d) Hors ligne : confirmé.** « Mes chantiers » et « Voir la liste » restent dans l'application avec un message et « Réessayer ». Aucune page d'erreur du navigateur sur les entrées du menu Plus essayées. La recharge complète hors ligne n'est pas jugée.

## Points mineurs nouveaux (ne bloquent pas)
| Id | Écart | Preuve | Fermable |
|---|---|---|---|
| T6-J3 | « Omar Tazi, jour 1 » alors que ce chantier ne dure qu'un jour. | `reel`, `s2.json` | Par le code |
| T6-J4 | La ligne « Aujourd'hui · Omar Tazi » ne réagit pas au toucher ; pour ouvrir cet arrêt il faut passer par Plus. | `ligne-tazi`, `s6t.json` | Par le code |
| T6-J5 | À 360 px de large, « Appeler le client » passe sur deux lignes. | `taille-360` | Par le code |
| T6-J6 | Hors de cet écran : hors ligne, Planification porte le titre « ERP Agentique » ; avec le réseau, Interventions s'affiche « Interv… ». | `hl-menu-planification`, `interventions` | Par le code (cadre commun) |

## Tâche ACHT1342 : TENUE À L'ÉCRAN
Trois lignes de matériel lisibles au-dessus du bouton doré, feuilles aux cibles de 44 px ou plus, « Choisir une photo », barre du bas à 13 px dès l'attente, « 5 points restants », « Appeler le client », « Fin de journée » dans Plus. T6-J1 et T6-J2 ne sont pas dans sa liste.

## Ne comptent pas
Données semées : pas de « Départ du dépôt », nom sur deux lignes, 222 séries, Itinéraire vers la ville seule. « GPS à autoriser » ne déplace rien.

## Ce qui est bon et ne doit pas être cassé
- Géométrie : carte à 72, « À faire » 296, rangées de 60, « Ensuite » 516, bouton doré 716/56, barre 780/64 ; aucun débordement aux trois largeurs.
- La notice GPS avant tout appel de position, et son effacement à la déconnexion.
- « Continuer le chantier » avec et sans réseau, « Fin de journée », l'accord entre « À charger » et Matériel. Aucune erreur 5xx.

## Pas essayé
Journée à un seul arrêt (la pile en a deux), donc géométrie exacte de la maquette non remesurée pour « Il me manque » ; accord accepté par Youssef ; position réellement envoyée ; envoi d'une demande de matériel ; signature.

## Données changées
- Accord GPS de rev_technicien accepté (24/12, vers 11:03) : reste.
- Automatique : traces d'usage, appareils enregistrés aux connexions, rapports de problème. Rien d'autre : la photo Rafale a été choisie hors ligne dans un navigateur fermé ensuite, aucun envoi réussi.
- Les déplacements de Riad Fassi et les photos et points cochés en plus ne sont pas de moi.
