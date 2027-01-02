# Demande à la session Chantiers : « cette personne peut-elle se connecter aujourd'hui ? »

Origine : session Rôles et connexion, 02/01/2027. Lignes relevées par lecture du code ; seul ce qui est dit « joué » a été rejoué.

**Constat.** `is_active` seul y veut dire « peut agir ». Une personne dont le dernier jour d'accès est passé garde `is_active` vrai : elle est encore choisie ou prévenue.

| Où | Ce qui est décidé |
|---|---|
| `planification_pose.py:118` | technicien d'une pose |
| `prochaine_nouvelle.py:98, demande_lien.py:85, livraison_client_notify.py:46` | tâche à une personne qui ne peut plus la lire |
| `gps_tracking_service.py:271` | personnes prévenues |
| `serializers_commissioning.py:336` | technicien : société vérifiée, rien d'autre |

**À faire.** Une personne : `from authentication.selectors import peut_se_connecter`. Une liste : `peuvent_se_connecter(comptes)`, ou `filter(responsable__in=peuvent_se_connecter())`. Garder dans un choix la personne déjà posée, pour pouvoir enregistrer le reste. Un blocage après des mots de passe faux finit seul : il ne retire personne. Essai : le même geste avec `acces_jusquau` = hier, puis aujourd'hui.
