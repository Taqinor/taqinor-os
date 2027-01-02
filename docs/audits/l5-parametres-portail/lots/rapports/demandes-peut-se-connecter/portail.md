# Demande à la session Portail : « cette personne peut-elle se connecter aujourd'hui ? »

Origine : session Rôles et connexion, 02/01/2027. Lignes relevées par lecture du code ; seul ce qui est dit « joué » a été rejoué.

Et `frontend/src/features/portail/PortailMotDePasse.jsx` : un refus 429 doit dire l'attente, avec `attenteDemandee(err)` de `features/auth/refusConnexion.js`.

**Constat.** `is_active` seul y veut dire « peut agir ». Une personne dont le dernier jour d'accès est passé garde `is_active` vrai : elle est encore choisie ou prévenue.

| Où | Ce qui est décidé |
|---|---|
| `avis_virement.py:118` | tâche confiée à l'auteur de la facture |
| `services.py:450` | renvoi d'un accès client |

**À faire.** Une personne : `from authentication.selectors import peut_se_connecter`. Une liste : `peuvent_se_connecter(comptes)`, ou `filter(responsable__in=peuvent_se_connecter())`. Garder dans un choix la personne déjà posée, pour pouvoir enregistrer le reste. Un blocage après des mots de passe faux finit seul : il ne retire personne. Essai : le même geste avec `acces_jusquau` = hier, puis aujourd'hui.
