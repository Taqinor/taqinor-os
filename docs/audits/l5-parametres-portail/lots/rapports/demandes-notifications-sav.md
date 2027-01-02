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
