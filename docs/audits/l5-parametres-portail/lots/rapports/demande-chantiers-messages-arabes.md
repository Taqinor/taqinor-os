# Demande aux sessions Chantiers et Ventes : les messages en arabe, allumés ensemble

Origine : session Portail client, 02/01/2027. Décision du fondateur (question N) : un client réglé en arabe reçoit ses messages en arabe, **construits mais éteints** jusqu'à la relecture, allumés avec les pages arabes.

**Fait de mon côté** : identifiants, invitation, « Votre dossier », lien de suivi envoyé depuis « Liens envoyés ». Interrupteur : `apps/portail/messages_arabe.py::ARABE_RELU`, lié à celui des pages par un test. Règle : `en_arabe(client)` = interrupteur allumé et `Client.langue_document == 'ar'`.

**Restent en français, chez vous**
| Message | Où |
|---|---|
| Réserve levée, dossier prêt | `apps/installations/whatsapp_client.py:130, 153` |
| Compte rendu d'intervention | `apps/installations/whatsapp_client.py`, `corps_lien_rapport` |
| Étape du chantier franchie (e-mail) | `apps/installations/services.py`, `_notifier_client_jalon_atteint` |

**À faire** : lire la même règle par une fonction de `apps/portail/selectors.py` (modèle : `message_arabe_du_suivi`), ajouter les phrases à `l5-pp-portail-arabe-a-relire.md`, finir l'adresse par `?langue=ar`.
**Non vérifié** : les messages de Ventes et les rappels de la veille, que je n'ai pas relevés un par un.
