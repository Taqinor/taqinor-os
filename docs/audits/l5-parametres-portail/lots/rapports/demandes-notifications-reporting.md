# Notifications : demandes à Reporting

Écrit par la session Notifications le 02/01/2027, chaque point relu dans le code de `l5-pp/notifications-lot1`. Rien n’a été modifié dans ce module. Chemins depuis `backend/django_core/apps/`.

## Comportements
| N° | Gravité | Vu | Demandé |
|---|---|---|---|
| A-11 | moyenne | « Activités en retard » : cinq fois « Relance commerciale », sans le client | le nom du client dans la ligne |
| REP-1 | moyenne | `management/commands/controle_integrite.py:86`, `kpi_alertes.py:633` : ces alertes partent sous le type « Récapitulatif » | un type à part, à demander à Notifications |
| REP-2 | moyenne | `management/commands/controle_integrite.py:85` : destinataires choisis par l’ancien champ `role_legacy` | `authentication.CustomUser.admins_actifs_qs` |

## Pour tous les envois du module
Passer à `notify` un `objet` (`apps.notifications.gabarit.objet_de(fiche)` : client, référence) et une `phrase` courte. Sans eux, la cloche montre le titre et le début du texte de l’e-mail.

## Accès à date de fin (ajouté le 02/01/2027, critique de la pull request 1836)
Un compte dont la date « Accès jusqu'au » est passée reste `is_active`. `notify` ne lui envoie plus rien hors de l'application, mais le module qui l'a choisi ne prévient personne d'autre. **Demandé** : lire `authentication.selectors.peut_se_connecter(compte)` à la place d'`is_active`, et prendre le repli déjà prévu quand il rend faux.

| N° | Gravité | Où |
|---|---|---|
| REP-F1 | faible | `kpi_alertes.py:484, 623`, `management/commands/controle_integrite.py:84` |

## Arriver sur le geste (ajouté le 02/01/2027)
Aucun clic sur la notification ne doit mener à une liste où chercher. « oui » : la page lit déjà ce paramètre, seul l’envoi change. « non » : la page doit d’abord le lire.

| N° | Notification | Aujourd’hui | Envoi | Peut mieux viser |
|---|---|---|---|---|
| REP-L1 | Approbation demandée (`approval_requested`) | aucun -> repli /approbations (demandes ad hoc) : une liste | `automation/services.py:35` | non : aucun ?onglet lu |
