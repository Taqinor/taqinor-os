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
