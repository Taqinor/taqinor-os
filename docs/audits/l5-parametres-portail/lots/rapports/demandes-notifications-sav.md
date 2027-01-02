# Notifications : demandes à SAV

Écrit par la session Notifications le 02/01/2027, chaque point relu dans le code de `l5-pp/notifications-lot1`. Rien n’a été modifié dans ce module. Chemins depuis `backend/django_core/apps/`.

## Textes reçus
| N° | Où | Aujourd’hui | Demandé |
|---|---|---|---|
| T16 | `tasks.py:301, 377, 460, 490` | « Escalade SLA (J+0 responsable) », « échéance SLA », « requiert une attention immédiate » | « Ticket en retard », « délai dépassé depuis le 01/01/2027 » |
| T17 | `receivers.py:227`, `tasks.py:140` | « Le chantier #321 » ; « 1 ticket SAV préventif ont été créés (avance 10 j) » | Le client et la référence du chantier ; « 1 visite créée » |

## Comportements
| N° | Gravité | Vu | Demandé |
|---|---|---|---|
| SAV-1 | moyenne | `receivers.py:232` : le lien mène à `/crm/clients`, la liste, et non à la fiche à compléter | un lien qui nomme le dossier (`/chantiers?id=` ou `/sav?id=`) |

## Pour tous les envois du module
Passer à `notify` un `objet` (`apps.notifications.gabarit.objet_de(fiche)` : client, référence) et une `phrase` courte. Sans eux, la cloche montre le titre et le début du texte de l’e-mail.

## Accès à date de fin (ajouté le 02/01/2027, critique de la pull request 1836)
Un compte dont la date « Accès jusqu'au » est passée reste `is_active`. `notify` ne lui envoie plus rien hors de l'application, mais le module qui l'a choisi ne prévient personne d'autre. **Demandé** : lire `authentication.selectors.peut_se_connecter(compte)` à la place d'`is_active`, et prendre le repli déjà prévu quand il rend faux.

| N° | Gravité | Où |
|---|---|---|
| SAV-F1 | moyenne | `signalement_client.py:57` (le repli existe, il ne joue pas), `notifications_client.py:67`, `tasks.py:82`, `services.py:324` (un ticket peut encore lui être confié) |

## Arriver sur le geste (ajouté le 02/01/2027)
Aucun clic sur la notification ne doit mener à une liste où chercher. « oui » : la page lit déjà ce paramètre, seul l’envoi change. « non » : la page doit d’abord le lire.

| N° | Notification | Aujourd’hui | Envoi | Peut mieux viser |
|---|---|---|---|---|
| SAV-L1 | Activité SAV à échéance (`sav_activite_due`) | /crm/clients -> /crm (« Proposer le contrat d'entretien ») : une liste | `sav/receivers.py:232` | oui : /crm?id={client.id} (FICHE : ClientDetailPanel n'a pas de bloc activités) |
| SAV-L2 | Garantie bientôt expirée (`warranty_expiring`) | /equipements : une liste | `notifications/sweeps.py:139` | non : la page ne lit rien |
| SAV-L3 | Visite de maintenance due (`maintenance_due`) | /sav/contrats : une liste | `notifications/sweeps.py:195` | non |
| SAV-L4 | Demande portail sur un contrat de maintenance (`sav_demande_contrat_portail`) | /sav/contrats : une liste | `sav/services.py:2572` | non : contrat.pk disponible mais rien ne le lit |
