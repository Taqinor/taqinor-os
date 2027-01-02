# Demande à la session Administration de la plateforme et `core` : « cette personne peut-elle se connecter aujourd'hui ? »

Origine : session Rôles et connexion, 02/01/2027. Lignes relevées par lecture du code ; seul ce qui est dit « joué » a été rejoué.

**Constat.** `is_active` seul y veut dire « peut agir ». Une personne dont le dernier jour d'accès est passé garde `is_active` vrai : elle est encore choisie ou prévenue.

| Où | Ce qui est décidé |
|---|---|
| `adminops/impersonation_service.py:55, adminops/views_impersonation.py:140` | comptes ouvrables par l'assistance |
| `adminops/views_annonces.py:53` | destinataires d'une annonce |
| `core/scheduled_export.py:602` | extrait planifié : il part encore au nom d'une personne dont l'accès est terminé |
| `core/maintenance_windows.py:105, core/tasks.py:311` | personnes prévenues |
| `agent/libelles.py:74` | nom affiché : rien à faire |

**À faire.** Une personne : `from authentication.selectors import peut_se_connecter`. Une liste : `peuvent_se_connecter(comptes)`, ou `filter(responsable__in=peuvent_se_connecter())`. Garder dans un choix la personne déjà posée, pour pouvoir enregistrer le reste. Un blocage après des mots de passe faux finit seul : il ne retire personne. Essai : le même geste avec `acces_jusquau` = hier, puis aujourd'hui.
