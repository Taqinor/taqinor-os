# Notifications : demandes à Tâches personnelles

Écrit par la session Notifications le 02/01/2027, relu dans le code de `l5-pp/notifications-lot1`. Rien n'a été modifié dans ce module. Chemins depuis `backend/django_core/apps/taches/`.

## Le texte dans la cloche (C9, F8, C24)
Fait ici : la cloche et la liste montrent le texte sous le titre (règle de longueur dans `canaux-notifications.md`), et « Terminé » sur un rappel répond « Rappel rangé. La tâche reste à faire. ».

| N° | Où | Aujourd'hui | Demandé |
|---|---|---|---|
| TCH-1 | `balayage.py:236` (rappel) et `:473` (messages du jour) | sans `titres_notifications`, le texte servi ne nomme pas la tâche : la cloche ne peut donc pas la nommer non plus | passer le texte qui nomme la tâche dans `phrase=`. Cette phrase se lit seulement dans l'application ; le push et l'e-mail gardent le titre et le texte d'aujourd'hui |
| TCH-2 | `balayage.py:473` (plan du matin) | un envoi de plus au Directeur, peu après le résumé de 7 h 30 | à décider par le fondateur : proposition F6 de `trois-personnes-notifications.md` |

## Arriver sur le geste (ajouté le 02/01/2027)
Aucun clic sur la notification ne doit mener à une liste où chercher. « oui » : la page lit déjà ce paramètre, seul l’envoi change. « non » : la page doit d’abord le lire.

| N° | Notification | Aujourd’hui | Envoi | Peut mieux viser |
|---|---|---|---|---|
| TCH-L1 | Tâches : relance (`taches_relance`) | /taches/aujourdhui (motif « projet négligé ») : une liste | `taches/balayage.py:421` | oui : /taches/projets/{pk} (features/taches/module.config.jsx:28) |
