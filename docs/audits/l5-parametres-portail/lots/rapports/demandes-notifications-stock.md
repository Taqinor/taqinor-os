# Notifications : demandes à Stock

Écrit par la session Notifications le 02/01/2027, chaque point relu dans le code de `l5-pp/notifications-lot1`. Rien n’a été modifié dans ce module. Chemins depuis `backend/django_core/apps/`.

## Textes reçus
| N° | Où | Aujourd’hui | Demandé |
|---|---|---|---|
| T11 | `tasks.py:78-81, 314, 358` | « Sous le seuil effectif », « zones entrepôt en sur-capacité » | « Sous leur seuil : … », « Zones presque pleines : … » |
| T12 | `services.py:6417, 8108`, `tasks.py:143` | « BCF annulé (BCF-…) », « a confirmé le BCF » ; le brouillon contient une adresse `/api/django/…` incomplète | « Bon de commande fournisseur annulé » ; une adresse complète |

## Comportements
| N° | Gravité | Vu | Demandé |
|---|---|---|---|
| A-12 | faible | « BCF en retard » ouvre la liste et non la commande ; « 3 articles sous leur seuil » ouvre le stock sans filtre | ouvrir la commande nommée ; ouvrir le stock filtré sur les articles sous leur seuil |
| STO-1 | grave | `services_wms.py:1666` (prouvé), `services.py:5676, 5719` : les personnes prévenues d’un rappel de lot ou d’une alerte de conformité sont choisies par l’ancien champ `role_legacy` | choisir par le droit du rôle |

## Pour tous les envois du module
Passer à `notify` un `objet` (`apps.notifications.gabarit.objet_de(fiche)` : client, référence) et une `phrase` courte. Sans eux, la cloche montre le titre et le début du texte de l’e-mail.
