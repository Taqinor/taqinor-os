# Demande à la session CRM : deux défauts sur les comptes des clients

Origine : session Rôles et connexion, 02/01/2027. Les deux sont joués sur une base locale, connecté en Directeur.

## 1. Un client peut devenir membre ou responsable d'une équipe commerciale
- `POST /api/django/crm/equipes/` avec le compte portail d'un client dans `membres`, puis dans `responsable` : **201** les deux fois.
- Avec un client `responsable` et une commerciale `membres` : 201, et le client devient le **supérieur** de la commerciale (`authentication/equipes_structure.py::synchroniser_superviseurs`).
- Conséquence jouée : à l'arrivée d'un prospect de cette commerciale, `notify_new_lead` crée une notification au client, avec le nom et le téléphone du prospect. Le client ne peut pas la lire dans son espace (403 sur les notifications), mais il n'a rien à y faire.

**À faire.** Dans `EquipeCommercialeSerializer` (`apps/crm/serializers_clients.py:811`), refuser en 400 sous `membres` ou `responsable` tout compte `est_externe` ; garder celui qui y est déjà, pour pouvoir enregistrer le reste puis le retirer. Modèle : `_de_l_equipe` dans `apps/roles/serializers_organisation.py`. Essai : les trois requêtes ci-dessus.

## 2. Anonymiser un client laisse son compte ouvert, à son nom
- Fiche client, « Anonymiser définitivement ». La fenêtre annonce : « nom, email… seront effacées définitivement ».
- Après : la fiche client est vide, mais le compte portail garde prénom, nom et e-mail, et reste **actif** ; la personne se reconnecte et lit « Bonjour Omar ». Capture : `captures-cycle-390/client-anonymise.png`.

**À faire.** `anonymiser_client` (`apps/crm/dsr_provider.py:381`) doit aussi vider prénom, nom, e-mail, téléphone, adresse et photo des comptes liés (`portail_client_id`), et remplacer l'identifiant quand il contient le nom ou l'e-mail. Essai : le compte ne porte plus aucune de ces valeurs.
**À trancher par le fondateur** : fermer aussi l'accès ? Conseil : oui, avec `authentication.selectors.revoke_user_sessions`, car un espace sans titulaire connu n'a plus de raison d'être ouvert.
Non vérifié : le même manque pour un fournisseur (`apps/stock/dsr_provider.py`).
