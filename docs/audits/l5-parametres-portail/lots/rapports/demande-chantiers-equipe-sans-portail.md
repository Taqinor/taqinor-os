# Demande à la session Chantiers : aucun compte portail dans une équipe de terrain

Origine : session Rôles et connexion, 02/01/2027. Joué sur une base locale, connecté en Directeur.

**Constat.** `POST /api/django/installations/equipes/` avec le compte portail d'un client dans `membres`, puis dans `chef` : **201** les deux fois. Son nom paraît dans `membres_noms` et `chef_nom`. Avec ce client `chef` et une personne de l'équipe `membres` : 201, et le client devient le **supérieur** de cette personne (`authentication/equipes_structure.py::synchroniser_superviseurs`), donc destinataire des messages envoyés au supérieur.

**À faire.** Dans `EquipeSerializer` (`apps/installations/serializers.py:1450`), refuser en 400 sous `membres` ou `chef` tout compte `est_externe` ; garder celui qui y est déjà, pour pouvoir enregistrer le reste puis le retirer. Modèle : `_de_l_equipe` dans `apps/roles/serializers_organisation.py`. Essai : les trois requêtes ci-dessus.
