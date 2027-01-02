# Notifications : demandes à Activités et commentaires (`records`)

Écrit par la session Notifications le 02/01/2027, chaque point relu dans le code de `l5-pp/notifications-lot1`. Rien n’a été modifié dans ce module. Chemins depuis `backend/django_core/apps/`.

## Textes reçus
| N° | Où | Aujourd’hui | Demandé |
|---|---|---|---|
| T24 | `records/services.py:346, 244`, `views.py:899, 1144` | « ⏰ De retour : … » ; l'identifiant de connexion à la place du prénom | « De retour : … » ; `gabarit.prenom_de` |

## Comportements
| N° | Gravité | Vu | Demandé |
|---|---|---|---|
| A-10 | moyenne | « vue_dir vous a mentionné » : le nom de connexion au lieu du nom ; sur un chantier le lien ouvre la liste (`autre-tec-tel-mention-chantier.png`) ; sur un document GED, seul écran qui s'en sert aujourd'hui, `_deep_link` ne rend aucun lien | le prénom et le nom ; un lien vers la fiche ; un lien pour un document |
| COM-1 | grave | `views.py:1139-1146` : une personne citée reçoit le texte du commentaire même sans le droit d’ouvrir ce module | `notify` filtre déjà le lien : ne citer que les personnes qui ont le droit du module, ou envoyer sans le texte |

## Pour tous les envois du module
Passer à `notify` un `objet` (`apps.notifications.gabarit.objet_de(fiche)` : client, référence) et une `phrase` courte. Sans eux, la cloche montre le titre et le début du texte de l’e-mail.
