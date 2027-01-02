# Chevauchements entre les six tris (L5, 01/01/2027)

Sources : les six fichiers de `tri/`. Aucun test n'a été lancé et le code n'a été lu que pour placer quelques fichiers.

**Comptage** : une ligne de tâche = une ligne de tableau dont le premier champ est un identifiant (`DT-`, `PT-`, `TP-`, `NT-`,
`TT-`, `TR-`, plus `ADOC170`). La classe est la première lettre de la colonne « classe » (« H … → D » compte en H). Compté
par script, aucun identifiant en double.

## 1. Avant dédoublonnage

| module | lignes | A | B | C | D | E | F | G | H | I | J |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Documents | 61 | 2 | 4 | 0 | 41 | 1 | 0 | 0 | 11 | 2 | 0 |
| Portail | 52 | 2 | 5 | 0 | 31 | 0 | 0 | 1 | 10 | 3 | 0 |
| Paramètres | 73 | 0 | 16 | 4 | 42 | 0 | 0 | 0 | 8 | 3 | 0 |
| Notifications | 65 | 3 | 3 | 8 | 42 | 0 | 0 | 0 | 7 | 2 | 0 |
| Tâches | 120 | 3 | 19 | 0 | 87 | 1 | 0 | 3 | 4 | 3 | 0 |
| Rôles | 80 | 3 | 3 | 8 | 55 | 1 | 1 | 0 | 8 | 1 | 0 |
| **Total** | **451** | **13** | **50** | **20** | **298** | **3** | **1** | **4** | **48** | **14** | **0** |

Les totaux écrits dans les fichiers (Portail 52, Notifications 65, Tâches 120, Rôles 80) concordent avec le comptage, classes
comprises. Documents (61) et Paramètres (73) n'écrivent pas de total.

## 2. Doublons : même travail, la ligne du non-propriétaire est retirée (7)

Règle : une tâche va au plan du propriétaire de ses fichiers (`docs/ownership.yml`, lu avec `scripts/check_ownership.py`).

| on garde | on retire | ce qui est commun | propriétaire, et pourquoi |
|---|---|---|---|
| TP-01 (avec TP-04, 05, 22) | TR-64 (E) | « Mon compte » ouvert à tous les rôles | Paramètres : `SecuriteCompteSection.jsx` est à `parametres` ; TR-64 dit déjà « fait dans Paramètres » |
| TR-59 | TP-30 (B) | la page de refus : droit manquant, à qui demander, retour | Rôles : noms des droits et liste des administrateurs dans `auth/`. La page est `frontend/src/ui/Forbidden.jsx` (registre : `deploy`) |
| TP-59 | TR-78 (I) | prouver qu'un vrai e-mail arrive en production | Paramètres : TR-78 n'a aucun fichier et renvoie à TP-59 |
| TT-24 | TR-08 (D) | ATCH64 : jeton Tâches refusé après changement de mot de passe | Tâches : `apps/taches/auth_jeton.py` est à `taches` ; TR-02 en a besoin |
| TT-66 | NT-02 (D) | prévenir le collègue à qui l'on confie une activité | Tâches : l'émetteur est `apps/records/views.py` (NT-02 le dit « à localiser »). Le type à ajouter au catalogue reste à coordonner |
| NT-29 | TP-66 (I) | état réel du push sur cet appareil et réactivation | Notifications (registre : `parametres` pour les deux). L'essai sur vrai téléphone de TP-66 passe dans le « fait quand » de NT-29 |
| ADOC170 | PT-50 (G) | la même acceptation en direct du groupe ADOC | Documents : la tâche vit dans `PLAN_AUDIT_DOCUMENTS.md` |

Sur ADOC170, les deux tris se contredisent. Documents a raison sur les préalables : ADOC71, 73, 74, 75, 120, 126, 146 et 148
sont cochés dans cette copie (`origin/main` non vérifié), mais la ligne porte encore `[BLOCKED]`.

## 3. Recoupements partiels et dépendances : les deux lignes restent (17)

| ids | ce qui est commun | qui porte quoi |
|---|---|---|
| TR-73 / TP-45, TP-46 | le journal des changements de droits | Paramètres : page, filtres, « modifié par ». Rôles : motif et écriture (`auth/services.py`). Le « filtre » de TR-73 ne se construit qu'une fois, dans TP-45 |
| TR-15, 17, 23, 27 / TP-59 | « mot de passe oublié » et invitation exigent un envoi d'e-mail réel | TP-59 d'abord (Paramètres), puis Rôles |
| TR-15, TR-23 / PT-10 (aussi PT-05, 06) | retrouver un accès par lien ou e-mail | Rôles construit le lien à usage unique ; Portail le réutilise |
| TR-18, TR-19 / PT-08 | **le même écran** : `/mot-de-passe` rend `PortailMotDePasse.jsx` (routeur, ligne 523) | une seule voie ; le composant est côté Portail (registre : `documents`), l'entrée « Mon compte » côté Rôles |
| TR-62, 65, 66, 67 / TP-01, 04, 05 | même page « Mon compte » et même liste d'appareils | TP-01 d'abord, puis Rôles |
| NT-32 / TP-61 | la page des réglages de notification à 390 px | Notifications prend `NotificationsPreferences.jsx` ; TP-61 garde Référentiels et le CSS |
| TP-01 / NT-29 à 32 | « Mon compte » ouvre les réglages de notification | Paramètres pose l'entrée, Notifications la page |
| TP-56 / NT-43 | « M'envoyer un essai » | messages clients à Paramètres, notifications internes à Notifications ; même libellé, même comportement |
| TP-34 / TR-32 | `EquipeSection.jsx` | TR-32 (personnes) et TP-34 (équipes) dans la même voie ou à la suite |
| TP-31 / TR-58 | ne proposer que les applications permises | même règle de droits ; Rôles la fixe, Paramètres l'applique |
| TR-71 / NT-09 | l'alerte « nouvel appareil » (`authentication/device.py`) | NT-09 donne la destination, TR-71 ajoute « Ce n'était pas moi » |
| TT-70 / NT-20, NT-21 | « Fait » et « Reporter » depuis la notification et depuis la cloche | Tâches : push ; Notifications : cloche ; mêmes choix de report |
| TT-72, TT-97 / NT-48, NT-51, NT-58 | messages du matin et messages groupés | à régler ensemble pour ne pas envoyer deux fois |
| TT-71 / NT-41 | relancer un élément non traité | deux mécanismes ; éviter la double relance |
| DT-35, DT-36 / PT-30 | rassembler les pièces d'un client (GED, devis, factures) | Documents porte le sélecteur (`ged/selectors.py`), Portail le consomme |
| DT-04 / PT-44 | liste des liens ouverts, avec coupure | liens de documents à Documents, liens de suivi et paiement à Portail ; même présentation |
| DT-57 / PT-43 / TP-60 | relecture de l'arabe par une personne | une seule séance, trois jeux de textes |

Suspects non confirmés : **demande de pièce au client** : DT-50 n'a pas de jumelle dans le Portail (PT-25 et PT-35 envoient des
photos pour un autre besoin). **Rappels** : hors TT-66 / NT-02, aucun doublon strict entre Tâches et Notifications.

Trou relevé : Portail transmet à Rôles « le compte client apparaît comme un employé » (PP-E0-03, majeur). Aucune ligne `TR-`
ne le reprend ; TT-67 ne couvre que la liste « Assigné à ».

## 4. Après dédoublonnage

| module | avant | retirées | après | A | E | travail réel (ni A ni E) | dont B+C+D | dont F+G+H+I |
|---|---|---|---|---|---|---|---|---|
| Documents | 61 | 0 | 61 | 2 | 1 | 58 | 45 | 13 |
| Portail | 52 | 1 | 51 | 2 | 0 | 49 | 36 | 13 |
| Paramètres | 73 | 2 | 71 | 0 | 0 | 71 | 61 | 10 |
| Notifications | 65 | 1 | 64 | 3 | 0 | 61 | 52 | 9 |
| Tâches | 120 | 0 | 120 | 3 | 1 | 116 | 106 | 10 |
| Rôles | 80 | 3 | 77 | 3 | 0 | 74 | 65 | 9 |
| **Total** | **451** | **7** | **444** | **13** | **2** | **429** | **365** | **64** |

Classes restantes : A 13, B 49, C 20, D 296, E 2, F 1, G 3, H 48, I 12, J 0.

- **429 lignes** sont du travail réel au sens demandé ; **365** peuvent partir à un agent (B à voir, C test, D défaut).
- Les 64 autres attendent une décision (48), une personne, un téléphone ou la production (12), des données (1) ou sont des
  tâches parapluie (3).
- Les A sont des propositions : les tests n'ont pas été lancés.

## 5. Ce que ces totaux ne tiennent pas encore compte

- `DECISIONS.md` porte huit réponses du fondateur (D-PP-1 à 8) que les classes des tris ne reflètent pas. À reclasser :
  D-PP-1 (le portail à onglets reste **sans développement**) peut retirer une bonne part des lignes du Portail et change PT-08 ;
  D-PP-6 (double vérification facultative) écarte TR-69 ; D-PP-2, 3, 4, 7 débloquent des lignes H.
- `ETAT.md` place une partie du lot Rôles 1 (TR-01 à 05, 09, 10) dans la PR #1828 : ces lignes sont comptées ici comme ouvertes.
- Les recoupements ont été cherchés à la lecture des titres, des « fait quand » et des fichiers ; les fichiers « à localiser »
  peuvent en cacher d'autres.
