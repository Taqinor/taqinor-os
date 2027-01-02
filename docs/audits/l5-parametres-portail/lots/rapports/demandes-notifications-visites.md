# Notifications : demandes à Visites techniques

Écrit par la session Notifications le 02/01/2027, chaque point relu dans le code de `l5-pp/notifications-lot1`. Rien n’a été modifié dans ce module. Chemins depuis `backend/django_core/apps/`.

## Textes reçus
| N° | Où | Aujourd’hui | Demandé |
|---|---|---|---|
| T9 | `services.py:88, 164`, et, dans le CRM, `receivers_cadence.py:635` | « Visite technique assignee », « Idrissi Salma [CONTACTED] », « Reserve  [NEW] », « feu vert » | Accents ; nom et prénom du prospect, jamais `str(lead)`, qui écrit la clé de l'étape |

## Pour tous les envois du module
Passer à `notify` un `objet` (`apps.notifications.gabarit.objet_de(fiche)` : client, référence) et une `phrase` courte. Sans eux, la cloche montre le titre et le début du texte de l’e-mail.
