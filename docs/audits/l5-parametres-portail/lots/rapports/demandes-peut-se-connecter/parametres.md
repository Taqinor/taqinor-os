# Demande à la session Paramètres : « cette personne peut-elle se connecter aujourd'hui ? »

Origine : session Rôles et connexion, 02/01/2027. Lignes relevées par lecture du code ; seul ce qui est dit « joué » a été rejoué.

**Constat.** `is_active` seul y veut dire « peut agir ». Une personne dont le dernier jour d'accès est passé garde `is_active` vrai : elle est encore choisie ou prévenue.

| Où | Ce qui est décidé |
|---|---|
| `alertes.py:89, scheduled.py:216` | personnes prévenues |
| `serializers_company.py:350, 357` | responsable par défaut des leads, des leads professionnels : société vérifiée, rien d'autre |
| frontend : `pages/parametres/EquipeSection.jsx:791`, `features/parametres/MessagesAccueilPage.jsx:55` | listes de personnes |

**À faire.** Une personne : `from authentication.selectors import peut_se_connecter`. Une liste : `peuvent_se_connecter(comptes)`, ou `filter(responsable__in=peuvent_se_connecter())`. À l'écran : `peutSeConnecter(compte)` de `pages/admin/etatCompte.js`. Garder dans un choix la personne déjà posée, pour pouvoir enregistrer le reste. Un blocage après des mots de passe faux finit seul : il ne retire personne. Essai : le même geste avec `acces_jusquau` = hier, puis aujourd'hui.
