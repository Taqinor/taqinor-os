# Étape 0 — Paramètres : coût d'interaction (ligne de base)

Convention : départ sur l'accueil, connecté ; « clics » = menus, onglets, boutons (le clic dans un champ à saisir n'est
pas compté) ; les défilements sont notés à part ; attentes mesurées par script sur la pile locale (données de démo).
Dir = directeur, Resp = responsable, Com = commercial, Tech = technicien. Aucune création ni changement de compte,
rôle ou mot de passe n'a été envoyé.

| Tâche | Rôles | Clics | Saisies | Écrans | Attente | Où l'on hésite |
|---|---|---|---|---|---|---|
| T1 Modifier une ligne du profil imprimée sur les documents (testé : « Instructions de paiement ») | Dir, Resp | 3 (menu du compte, Paramètres, Enregistrer) | 1 | Société | ouverture 0,7–2,5 s ; enregistrement 0,9 s | champ à 1522 px, bouton à 1722 px : deux défilements |
| | Com, Tech | impossible (403) | | | | entrée « Paramètres » proposée puis refusée |
| T2 Trouver les étapes de cadence et modifier un libellé | Dir, Resp | 3 (menu, Paramètres, Référentiels) | 1 | Référentiels | enregistrement 1,35–1,4 s, sans confirmation | rien ne dit « cadence » dans la liste ; la recherche ne trouve rien ; défiler la liste (onglet à 1475 px) puis remonter la page |
| | Com, Tech | impossible | | | | |
| T3 Changer une préférence de notification à soi | Dir, Resp, Com, Tech | 3 (cloche, Préférences de notifications, interrupteur) | 0 | 1 page | environ 0,5 s, immédiat | aucun ; le meilleur parcours du module. Bascule essayée en Dir seulement ; page ouverte par les quatre |
| T4 Savoir qui a changé un réglage, et quand | Dir, Resp | 3 (menu, Paramètres, Avancé) | 0 (filtre : +1) | Avancé | 1,0 s | « journal » n'est pas dans la liste ; à 3683 px (environ 4 écrans) ; mots internes ; certaines sections non tracées |
| | Com, Tech | impossible | | | | |
| T5 Ajouter un membre avec un rôle (jusqu'avant « Créer ») | Dir | 6 (menu, Utilisateurs, Nouvel utilisateur, rôle ×2, Créer) | 2 obligatoires (jusqu'à 6) | Utilisateurs | page 2–2,7 s ; formulaire 1,0 s | rôle présélectionné « Utilisateur » ; liste de rôles sans description, portails mêlés |
| | Resp | idem | idem | idem | idem | deux messages d'erreur de permission à l'arrivée |
| | Com, Tech | impossible (403) | | | | |
| T6 Changer son mot de passe | Dir, Resp | 4 (menu, Paramètres, Sécurité du compte, valider) | 3 | Sécurité du compte | non mesurée (non envoyé) | rangé dans les réglages de l'entreprise ; formulaire sous la liste des sessions (2289 px bureau, 4973 px téléphone) |
| | Com, Tech | **impossible, aucun chemin** | | | | |
| T6 bis Trouver la double authentification | Dir, Resp | 3 | 0 | Sécurité du compte | non activée | carte en haut de l'onglet ; la recherche ne la trouve pas |
| | Com, Tech | **impossible** | | | | |
| T7 Trouver un réglage par la recherche | Dir (Resp non essayé) | 1 si trouvé (le résultat) | 1 mot | Paramètres | immédiat | « cadence », « mot de passe », « notification » : rien ; « relance » : mauvais écran |
| T8 Ouvrir un onglet par son adresse `?onglet=` | Dir | 0 | 1 adresse | direct | 0,7–2,5 s | fonctionne ; l'adresse ne change plus ensuite, F5 ramène en arrière |

## Comment chaque section s'enregistre (T9)

| Section | Geste | Retour à l'écran | Durée mesurée | Trace au journal |
|---|---|---|---|---|
| Société (profil) | bouton en bas de page | « Enregistré ! » en vert | 0,9 s | oui |
| Référentiels, étape de cadence | en quittant le champ | aucun | 1,35–1,4 s (1 PATCH) | oui |
| Messages, niveaux de relance | « Enregistrer les niveaux » | « Niveaux enregistrés » | environ 1,6 s (3 PATCH) | **non** |
| Notifications (compte) | à la bascule | l'interrupteur seul ; persiste au rechargement | immédiat | non vérifié |

## Téléphone 390×844

| Tâche | Dir | Com |
|---|---|---|
| Entrer dans les Paramètres | même menu du compte ; toucher un onglet ne montre rien à l'écran, il faut défiler sous les 33 onglets | 403 |
| T1 | environ 5 écrans de défilement (champ à 3857 px) | impossible |
| T3 | 3 touchers ; colonne « Push » coupée, glisser de côté | idem |
| T6 | champ à 4973 px après le toucher (environ 6 écrans) | impossible |
| T5 | formulaire utilisable, interrupteur étiré | 403 |

## Ce qu'il faudra re-mesurer après la refonte
Clics et défilement de T1, T2, T4, T6 ; nombre de mots qui trouvent leur réglage à la recherche (à la base : échecs sur
cadence, mot de passe, 2FA, notification, référentiel, application, heure d'appel, jours fériés) ; hauteur de l'onglet
Messages & relances (25882 px) ; nombre de rôles qui atteignent leur mot de passe (2 sur 4).
