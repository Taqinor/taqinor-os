# Notifications : demandes à Administration : Identité, Sociétés, Écrans, Paramètres, Supervision

Écrit par la session Notifications le 02/01/2027, chaque point relu dans le code de `l5-pp/notifications-lot1`. Rien n’a été modifié dans ce module. Chemins depuis `backend/django_core/apps/`.

## Textes reçus
| N° | Où | Aujourd’hui | Demandé |
|---|---|---|---|
| T21 | `monitoring/report.py:289`, `monitoring/services.py:670` | « Rapport O&M mensuel envoyé — système R-1 » | « Rapport d'entretien du mois envoyé à … » |
| T23 | `identity/breakglass.py:143` | « Accès break-glass accordé à t3 par director » | « Accès d'urgence accordé à X par Y » |
| T25 | `uxviews/views.py:272`, `parametres/scheduled.py:272` | « (écran crm.leads) », « statuts.devis.tres_chaud [ar] » | Le nom de l'écran ; le texte français à traduire |
| T26 | `adminops/receivers.py:74` | « votre quota de 1 sièges » | « votre limite de 1 compte » |

## Comportements
| N° | Gravité | Vu | Demandé |
|---|---|---|---|
| ADM-1 | faible | `adminops/impersonation_service.py:58` : le choix de qui approuve une prise d’identité lit encore `role_legacy` | `authentication.CustomUser.admins_actifs_qs` |
| ADM-2 | moyenne | serveur : sans `PUBLIC_BASE_URL`, l’e-mail part sans bouton ni lien de réglage | poser cette variable au prochain déploiement |

## Pour tous les envois du module
Passer à `notify` un `objet` (`apps.notifications.gabarit.objet_de(fiche)` : client, référence) et une `phrase` courte. Sans eux, la cloche montre le titre et le début du texte de l’e-mail.

## Accès à date de fin (ajouté le 02/01/2027, critique de la pull request 1836)
Un compte dont la date « Accès jusqu'au » est passée reste `is_active`. `notify` ne lui envoie plus rien hors de l'application, mais le module qui l'a choisi ne prévient personne d'autre. **Demandé** : lire `authentication.selectors.peut_se_connecter(compte)` à la place d'`is_active`, et prendre le repli déjà prévu quand il rend faux.

| N° | Gravité | Où |
|---|---|---|
| ADM-F1 | moyenne | `parametres/alertes.py:89` : l'alerte « réglage important changé » part aussi à un Directeur dont l'accès est fini ; `parametres/scheduled.py:216`, `onboarding/services_prise_en_main.py:43, 202` |
| ADM-F2 | faible | `authentication/selectors.py` : une version « liste » de `peut_se_connecter` (un filtre de requête) éviterait à chaque module de la refaire ; `apps/notifications/selectors.py` `sans_acces_termine` s'y branchera |
