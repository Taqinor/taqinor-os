# Demande à la session Tâches : « cette personne peut-elle se connecter aujourd'hui ? »

Origine : session Rôles et connexion, 02/01/2027. Lignes relevées par lecture du code ; seul ce qui est dit « joué » a été rejoué.

**Joué, à faire en premier.** Un lien d'accès personnel (tuile, agenda, capture) marche encore le lendemain du dernier jour d'accès de la personne : le compte ne se connecte plus, le lien répond toujours.

**Constat.** `is_active` seul y veut dire « peut agir ». Une personne dont le dernier jour d'accès est passé garde `is_active` vrai : elle est encore choisie ou prévenue.

| Où | Ce qui est décidé |
|---|---|
| `auth_jeton.py:115` | `_compte_interne_actif` : la porte de tous les liens d'accès |
| `balayage.py:109, 165` | rappels envoyés |
| `services/rythme.py:1132` | messages du rythme |
| `services/journee.py:995` | bilan de la nuit : à trancher par vous, il n'envoie rien |

**À faire.** Une personne : `from authentication.selectors import peut_se_connecter`. Une liste : `peuvent_se_connecter(comptes)`, ou `filter(responsable__in=peuvent_se_connecter())`. Garder dans un choix la personne déjà posée, pour pouvoir enregistrer le reste. Un blocage après des mots de passe faux finit seul : il ne retire personne. Essai : le même geste avec `acces_jusquau` = hier, puis aujourd'hui.
