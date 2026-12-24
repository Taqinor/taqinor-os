# Ma journée (téléphone) — verdict du tour 5 (relecteur neuf)

Écran `/ma-journee`, 390×844, pile 5261/8051, jeudi 24/12/2026, profil rev_technicien (Hamza), puis rev_responsable et rev_commercial.
Tête attendue 5ff2fc0376. Le front servi ne porte pas son SHA : je le déduis du dossier de code de la pile (`code-5ff2fc037`) et de la date du front bâti (24/12, 09:07).
Captures : `lot3/preuve-5/TelJournee-*.png`. Mesures : `s1a.json` à `s11.json`, dossier `t5-journee` du scratchpad.

## Verdict : PROCHE

La forme est celle de la maquette (`TelJournee-cote-a-cote.png`), à 1 px près sur les blocs mesurés, et aucun point majeur ne reste.
Un point moyen reste : le deuxième arrêt du jour n'est pas annoncé. Il attend une décision de Reda. Un texte faux s'affiche aussi quelques secondes à chaque ouverture.

## Ce qui sépare de FIDÈLE
| Id | Gravité | Écart | Fermable |
|---|---|---|---|
| T3-J1 | Moyen | Deux arrêts prévus le 24/12 : Usine Atlas (sur site) et Omar Tazi (à préparer). « Ensuite » saute Omar Tazi et passe à demain. On ne le trouve que par Plus. | **Demande une décision de Reda** : la maquette ne montre pas ce cas. Question : « Ensuite » cite-t-il d'abord l'arrêt suivant du jour ? Ensuite, par le code |
| T5-J1 | Mineur, mais texte faux | À chaque ouverture avec le réseau, « À charger demain matin » dit d'abord « à renseigner », puis « Rien, tout est déjà sorti ». Mesuré 5 fois sur 5, de 1,7 à 4,2 s. Attendu : « chargement… » ou rien tant que la réponse n'est pas là. | Par le code |

À vérifier avant de dire FIDÈLE : T4-J4 (ce qui suit l'accord GPS), que je n'ai pas pu revoir.

## Sort des points du tour 4
6 RÉGLÉ, 1 PARTIEL, 1 NON FAIT, 0 RÉGRESSION, 1 non revérifié.

| Point | Sort | Constat à l'écran | Preuve |
|---|---|---|---|
| T4-J1 hors ligne, « Mes chantiers » et « Voir la liste » | RÉGLÉ | L'application reste ouverte : « Hors ligne : cette liste se charge avec le réseau. Elle s'affichera dès qu'il revient. », avec « Réessayer » ; même chose pour le matériel. Retour à Ma journée bon. Tient aussi quand le réseau tombe dès l'apparition de l'écran. Dix entrées du menu Plus touchées hors ligne : aucune page d'erreur du navigateur. | `hl-mes-chantiers`, `hl-voir-liste`, `hl-vite`, `hl-menu-*` |
| T4-J2 « à renseigner » | PARTIEL | Le texte final est juste et d'accord avec l'écran Matériel (« déjà sorti du stock »). Reste le passage faux (T5-J1). | `s5-charge`, `s11-materiel`, `s9-renseigner` |
| T4-J3 champ « Technicien » vide | RÉGLÉ | « Technicien : Hamza Chef » en texte sur les cartes et dans le détail ; plus de menu vide. | `s5-interventions`, `s5-detail` |
| T4-J4 seconde notice après l'accord | Non revérifié | Première ouverture : une seule notice, bouton de 56 px. Après le toucher, le bouton tournait encore au bout de 4 s et mon script a changé de page : je n'ai pas vu l'écran qui suit. Après recharge : aucune notice, page en haut. | `a2-ouverture`, `a3-notice-bas`, `a4-apres-accord`, `reel` |
| T4-J5 « Installation et mise en service » proposé | RÉGLÉ | Six articles, aucun service. Rien envoyé. | `s5-manque` |
| T4-J6 « Bienvenue chez Taqinor » | RÉGLÉ | « Plus tard » mesure 87×44. Même téléphone, après déconnexion et reconnexion : ne revient pas. Revient seulement sur un navigateur neuf. | `a1-arrivee`, `s10-avant`, `s10-apres` |
| T4-J7 « Rafale » hors ligne | RÉGLÉ | « 1 photo à vérifier », « si vous fermez, elles sont gardées et partent seules » ; tourner et retirer font 44×48. À la fermeture : « 1 à envoyer », 7 prises. | `raf-2-choisie`, `raf-3-fermee` |
| T4-J8 barre du bas pendant le chargement | RÉGLÉ | Relevée toutes les 60 ms : jamais 5 onglets ; absente environ 0,3 s, puis 3 onglets de 13 px. | `s5.json` (suivi) |
| T3-J1 deuxième arrêt | NON FAIT | Voir plus haut. | `reel`, `hl-plus-carte-et-liste-d` |

Reste de T3-J6 (titres du haut coupés) : avec le réseau, « Chantiers » et « Matériel » sont entiers. Voir T5-J3 hors ligne.

## Contre-vérifications demandées
- **Hors ligne, plus de page d'erreur du navigateur : confirmé** (T4-J1). La recharge complète de la page hors ligne n'a pas été jugée : la pile n'a pas de service worker.
- **Accord GPS, autre technicien : NON VÉRIFIÉ.** Aucun second compte de technicien n'est utilisable (`rev_solo` : « profil inconnu »). Ce que j'ai vu :
  - à la déconnexion de Hamza, l'accord gardé sur le téléphone est effacé ;
  - rev_responsable, connecté ensuite sur le même téléphone, n'a déclenché aucun appel de position (il n'a pas d'intervention, donc pas de notice à montrer) ;
  - rev_commercial n'a pas accès à l'écran ;
  - pour Hamza, aucun appel de position avant l'accord.

## Points mineurs nouveaux (ne bloquent pas)
| Id | Écart | Preuve | Fermable |
|---|---|---|---|
| T5-J2 | À l'ouverture, sous « Bonjour », la page est vide 1,2 à 1,5 s (2,8 s une fois pour rev_responsable), sans mot de chargement ; il n'apparaît que 0,2 à 0,3 s, ou pas du tout. | `s9-vide`, `s9.json`, `s8.json` | Par le code |
| T5-J3 | Hors ligne, une icône de plus dans la barre du haut coupe les titres : « Ch… », « M… », « I… ». | `hl-vite`, `hl-voir-liste`, `hl-menu-interventions` | Par le code |
| T5-J4 | Interventions, Planification, Parc, Demandes d'achat… gardent l'autre barre du bas (5 onglets, caractères de 9,9 px, « Demandes d'a… ») : les onglets changent de place en sortant de Ma journée. | `s5-interventions`, `hl-menu-*` | Par le code (cadre commun, hors de cet écran) |
| T5-J5 | Plus, « Carte et liste du jour » : « 6 photo(s) requise(s) ». | `hl-plus-carte-et-liste-d` | Par le code |

## Tâche ACHT1342 : TENUE À L'ÉCRAN, avec une réserve
Chaque écart nommé dans la tâche est levé : trois lignes lisibles au-dessus du bouton doré ; boutons de la feuille des séries à 48 px et « Fermer » à 48×48 ; « Choisir une photo » à la place du champ natif ; plus de bande beige ; « Aucun arrêt géolocalisé » non vu ; barre du bas à 13 px ; puce GPS à 13 px ; « 5 points restants » ; « Appeler le client » comme la maquette ; « Fin de journée » rangé dans Plus.
Réserve : le titre de la tâche vise « PROCHE sans écart nommé ». Il en reste deux, absents de sa liste : T3-J1 et T5-J1.

## Ne comptent pas
- Données semées : « Départ du dépôt » absent, nom plus long sur deux lignes, 6 photos, 222 séries, rien à charger.
- « GPS à autoriser » s'ajoute à la maquette sans rien déplacer.

## Ce qui est bon et ne doit pas être cassé
- Géométrie : carte à 72, « À faire » 296, rangées de 60, « Ensuite » 516, « Il me manque » 653, bouton doré 716/56, barre 780/64 ; aucun débordement ; cibles de 44 px ou plus sur l'écran.
- « Continuer le chantier » marche avec et sans réseau et dit ce qui est gardé ou non. Itinéraire et Appeler portent de vrais liens (non lancés). Le nom du client ouvre « Sur le toit ».
- Aucun prix dans les réponses lues par le technicien, sauf le tarif ONEE général. Aucune erreur 5xx relevée pour ce profil.

## Pas essayé
- Second technicien sur le même téléphone, écran juste après l'accord GPS, position réellement accordée, envoi d'une demande de matériel, signature.

## Données changées
- Accord GPS de rev_technicien accepté (24/12, 09:19 UTC) : reste.
- Traces d'usage et appareils enregistrés automatiquement aux connexions. Rien d'autre : la photo « Rafale » a été prise hors ligne dans un navigateur fermé ensuite, elle n'est pas partie.
