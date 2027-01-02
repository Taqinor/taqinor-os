# Notifications : demandes à Publicité

Écrit par la session Notifications le 02/01/2027, chaque point relu dans le code de `l5-pp/notifications-lot1`. Rien n’a été modifié dans ce module. Chemins depuis `backend/django_core/apps/`.

## Textes reçus
| N° | Où | Aujourd’hui | Demandé |
|---|---|---|---|
| T10 | `alerts.py:153, 451`, `tasks.py:1031`, `digest.py:255` | « Stop-loss… insuffisantes pour c-active… jamais un skip muet », « Le pull de rattrapage… webhook… voir docs/crm/… », « SLA configuré dépassé », une adresse de page dans le titre | Le nom de la campagne, ce qui se passe, ce qu'il y a à décider ; le lien est déjà celui de la ligne |

## Comportements
| N° | Gravité | Vu | Demandé |
|---|---|---|---|
| PUB-1 | moyenne | `digest.py:256` : le récapitulatif de la publicité part sous le type « Récapitulatif » : il compte dans celui du matin et se coupe avec lui | un type à part, à demander à Notifications |
| PUB-2 | moyenne | `alerts.py:152` : destinataires choisis par l’ancien champ `role_legacy` | choisir par le droit de la publicité |

## Pour tous les envois du module
Passer à `notify` un `objet` (`apps.notifications.gabarit.objet_de(fiche)` : client, référence) et une `phrase` courte. Sans eux, la cloche montre le titre et le début du texte de l’e-mail.
