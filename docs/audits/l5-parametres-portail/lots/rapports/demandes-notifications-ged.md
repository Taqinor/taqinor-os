# Notifications : demandes à Documents (GED)

Écrit par la session Notifications le 02/01/2027, chaque point relu dans le code de `l5-pp/notifications-lot1`. Rien n’a été modifié dans ce module. Chemins depuis `backend/django_core/apps/`.

## Textes reçus
| N° | Où | Aujourd’hui | Demandé |
|---|---|---|---|
| T22 | `services.py:4041` | « expire dans 0 jour », « 0/0 signataire ont signé » | « expire aujourd'hui », « Personne n'a encore signé » |

## Comportements
| N° | Gravité | Vu | Demandé |
|---|---|---|---|
| GED-1 | moyenne | `services.py:6820` : destinataires choisis par l’ancien champ `role_legacy` | `authentication.CustomUser.admins_actifs_qs` |

## Pour tous les envois du module
Passer à `notify` un `objet` (`apps.notifications.gabarit.objet_de(fiche)` : client, référence) et une `phrase` courte. Sans eux, la cloche montre le titre et le début du texte de l’e-mail.

## Accès à date de fin (ajouté le 02/01/2027, critique de la pull request 1836)
Un compte dont la date « Accès jusqu'au » est passée reste `is_active`. `notify` ne lui envoie plus rien hors de l'application, mais le module qui l'a choisi ne prévient personne d'autre. **Demandé** : lire `authentication.selectors.peut_se_connecter(compte)` à la place d'`is_active`, et prendre le repli déjà prévu quand il rend faux.

| N° | Gravité | Où |
|---|---|---|
| GED-F1 | faible | `services.py:6819` |
