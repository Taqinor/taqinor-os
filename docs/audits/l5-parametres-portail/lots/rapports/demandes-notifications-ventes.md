# Notifications : demandes à Ventes et Cohérence

Écrit par la session Notifications le 02/01/2027, chaque point relu dans le code de `l5-pp/notifications-lot1`. Rien n’a été modifié dans ce module. Chemins depuis `backend/django_core/apps/`.

## Textes reçus
| N° | Où | Aujourd’hui | Demandé |
|---|---|---|---|
| T18 | `recouvrement.py:867` | « (niveau 1) », deux adresses complètes dans le texte | « Aucune réponse depuis 2 jours. » ; le lien et le message WhatsApp restent sur la fiche |
| T19 | `coherence/notification.py:63` | « DOC_ACCEPTE_SANS_DATE… python manage.py audit_coherence --json » | La phrase française seule et le numéro du devis |
| T20 | `domain/demande_visite.py:149`, `views/devis_envoi.py:778` | « (client : Tazi ) » ; l'identifiant de connexion du collègue | Le nom sans espace de trop ; son prénom |
| T29 | `scheduled.py:956` (relances d'après-devis) | « Déclencheur d'engagement : not_opened_24h. » | Retirer cette phrase : le titre dit déjà « Proposition non ouverte depuis 24 h » |

## Comportements
| N° | Gravité | Vu | Demandé |
|---|---|---|---|
| A-01 | grave | « Ouverte mais non signée depuis 48 h » affiche au commercial « Déclencheur d'engagement : opened_not_signed_48h » et l'adresse publique de la proposition en clair (`avant-com-tel.png`) | retirer la phrase et l’adresse : le lien de la ligne suffit |
| A-13 | faible | la ligne d'audit montre un code interne (`SEC_COMPTE_DEMO_ACTIF`) et n'a pas de lien | la phrase de la règle et un lien |
| VEN-1 | moyenne | `coherence/notification.py:107` : « règles sans verdict » part sous le type « Récapitulatif » : le couper coupe aussi le vrai récapitulatif | l’envoyer sous `COHERENCE_VIOLATION` |
| VEN-2 | faible | test `test_qj1bis_reouvertures…note_et_notifie` : il compte des lignes alors que les ouvertures répétées tiennent en une seule | compter `Sum("occurrences")` |
| VEN-3 | moyenne | `scheduled.py:943` : « Proposition non ouverte depuis 24 h » reste dans « À faire » du commercial après que le client l’a ouverte : elle dit alors le contraire de la vérité (la relance suivante du même devis, elle, la remplace) | à l’ouverture du devis, appeler `apps.notifications.traitees.classer(company, ["devis:<id>"], {"devis_nudge_due"})` |

## Pour tous les envois du module
Passer à `notify` un `objet` (`apps.notifications.gabarit.objet_de(fiche)` : client, référence) et une `phrase` courte. Sans eux, la cloche montre le titre et le début du texte de l’e-mail.

## Accès à date de fin (ajouté le 02/01/2027, critique de la pull request 1836)
Un compte dont la date « Accès jusqu'au » est passée reste `is_active`. `notify` ne lui envoie plus rien hors de l'application, mais le module qui l'a choisi ne prévient personne d'autre. **Demandé** : lire `authentication.selectors.peut_se_connecter(compte)` à la place d'`is_active`, et prendre le repli déjà prévu quand il rend faux.

| N° | Gravité | Où |
|---|---|---|
| VEN-F1 | moyenne | `public/lecture_views.py:413` : le client ouvre un devis sans prospect, seul l'auteur parti est prévenu |

## Arriver sur le geste (ajouté le 02/01/2027)
Aucun clic sur la notification ne doit mener à une liste où chercher. « oui » : la page lit déjà ce paramètre, seul l’envoi change. « non » : la page doit d’abord le lire.

| N° | Notification | Aujourd’hui | Envoi | Peut mieux viser |
|---|---|---|---|---|
| VEN-L1 | Client souhaite être contacté (`client_contact_request`) | /ventes/devis?devis=id (visite demandée) : sur la fiche, pas à l’endroit | `ventes/domain/demande_visite.py:151` | oui : /crm/leads?lead={devis.lead_id}&onglet=visite |
| VEN-L2 | Client souhaite être contacté (`client_contact_request`) | /ventes/devis (sans id ; devis sans lead) : une liste | `ventes/public/signature_views.py:247` | oui : ?devis={devis.pk} |
| VEN-L3 | Devis accepté (`devis_accepted`) | /ventes/devis/id -> ?devis= (« Lien de parrainage prêt ») : sur la fiche, pas à l’endroit | `crm/receivers_clients.py:209` | non : pas de paramètre de parrainage lu par DevisList |
| VEN-L4 | Réponse du client par e-mail (`devis_reply`) | /ventes/devis?devis=id : sur la fiche, pas à l’endroit | `ventes/inbound_email.py:154` | non : aucun paramètre n'ouvre l'historique |
| VEN-L5 | Incohérence détectée (audit de cohérence) (`coherence_violation`) | aucun -> repli /ventes/devis : une liste | `ventes/coherence/notification.py:63` | non : résumé de plusieurs écarts |
| VEN-L6 | Facture en retard (`facture_overdue`) | aucun -> repli /ventes/factures (« adresse e-mail à corriger ») : une liste | `ventes/scheduled.py:366` | oui : /crm?id={facture.client_id} (client à corriger) ou ?facture={facture.pk} |
