# Notifications : demandes à Visites techniques

Écrit par la session Notifications le 02/01/2027, chaque point relu dans le code de `l5-pp/notifications-lot1`. Rien n’a été modifié dans ce module. Chemins depuis `backend/django_core/apps/`.

## Textes reçus
| N° | Où | Aujourd’hui | Demandé |
|---|---|---|---|
| T9 | `services.py:88, 164`, et, dans le CRM, `receivers_cadence.py:635` | « Visite technique assignee », « Idrissi Salma [CONTACTED] », « Reserve  [NEW] », « feu vert » | Accents ; nom et prénom du prospect, jamais `str(lead)`, qui écrit la clé de l'étape |

## Pour tous les envois du module
Passer à `notify` un `objet` (`apps.notifications.gabarit.objet_de(fiche)` : client, référence) et une `phrase` courte. Sans eux, la cloche montre le titre et le début du texte de l’e-mail.

## Accès à date de fin (ajouté le 02/01/2027, critique de la pull request 1836)
Un compte dont la date « Accès jusqu'au » est passée reste `is_active`. `notify` ne lui envoie plus rien hors de l'application, mais le module qui l'a choisi ne prévient personne d'autre. **Demandé** : lire `authentication.selectors.peut_se_connecter(compte)` à la place d'`is_active`, et prendre le repli déjà prévu quand il rend faux.

| N° | Gravité | Où |
|---|---|---|
| VIS-F1 | faible | `services.py:157, 811` : une visite peut encore être confiée à une personne partie |

## Arriver sur le geste (ajouté le 02/01/2027)
Aucun clic sur la notification ne doit mener à une liste où chercher. « oui » : la page lit déjà ce paramètre, seul l’envoi change. « non » : la page doit d’abord le lire.

| N° | Notification | Aujourd’hui | Envoi | Peut mieux viser |
|---|---|---|---|---|
| VIS-L1 | Visite technique à valider (`visite_terrain_a_valider`) | /visites/id : sur la fiche, pas à l’endroit | `visites/services.py:91,169` | non : /visites/revue ne lit aucun paramètre (liste) |
