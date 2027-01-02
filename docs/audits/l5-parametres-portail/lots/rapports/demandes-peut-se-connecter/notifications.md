# Demande à la session Notifications : « cette personne peut-elle se connecter aujourd'hui ? »

Origine : session Rôles et connexion, 02/01/2027. Lignes relevées par lecture du code ; seul ce qui est dit « joué » a été rejoué.

Le point D1 de la troisième critique. La base commune `selectors.py:308` suffit pour la plupart des envois.

**Constat.** `is_active` seul y veut dire « peut agir ». Une personne dont le dernier jour d'accès est passé garde `is_active` vrai : elle est encore choisie ou prévenue.

| Où | Ce qui est décidé |
|---|---|
| `selectors.py:308` | base de « toute la société », « par rôle » |
| `services.py:556, 706, 780, 880, 919` | ciblage d'une règle, `destinataire_actif`, `notify` (rien hors de l'app), compte client, ligne différée |
| `envois.py:210` | relais |
| `regroupement.py:237` | envoi groupé |
| `rappels.py:80, 119` | supérieur prévenu, relance |
| `destinataires.py:103` | personnes liées à un devis |
| `sweeps.py:84` | sinon les responsables |
| `tasks.py:61` | destinataires par droit |
| `resume_directeur.py:94` | résumé du soir |
| `serializers.py:351` | destinataire d'un message interne |

**À faire.** Une personne : `from authentication.selectors import peut_se_connecter`. Une liste : `peuvent_se_connecter(comptes)`, ou `filter(responsable__in=peuvent_se_connecter())`. Garder dans un choix la personne déjà posée, pour pouvoir enregistrer le reste. Un blocage après des mots de passe faux finit seul : il ne retire personne. Essai : le même geste avec `acces_jusquau` = hier, puis aujourd'hui.
