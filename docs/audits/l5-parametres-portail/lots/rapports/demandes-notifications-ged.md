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

## Arriver sur le geste (ajouté le 02/01/2027)
Aucun clic sur la notification ne doit mener à une liste où chercher. « oui » : la page lit déjà ce paramètre, seul l’envoi change. « non » : la page doit d’abord le lire.

| N° | Notification | Aujourd’hui | Envoi | Peut mieux viser |
|---|---|---|---|---|
| GED-L1 | Relance d'approbation (`approval_reminder`) | aucun -> repli /approbations (pièce GED manquante ; relance planifiée) : pas la bonne page | `ged/services.py:5154,5810` | oui : /ged au minimum (liste) |
| GED-L2 | Demande de signature bientôt expirée (`ged_signature_expiration_proche`) | aucun -> repli /ged : une liste | `ged/services.py:4042` | non |
| GED-L3 | Alerte de sécurité (`security_alert`) | aucun (intégrité GED ; SANS_PAGE) : pas la bonne page | `ged/alertes_integrite.py:27` | oui : /ged au minimum |
