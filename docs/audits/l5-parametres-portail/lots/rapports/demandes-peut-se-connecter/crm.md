# Demande à la session CRM : « cette personne peut-elle se connecter aujourd'hui ? »

Origine : session Rôles et connexion, 02/01/2027. Lignes relevées par lecture du code ; seul ce qui est dit « joué » a été rejoué.

Un commercial dont l'accès est terminé continue de recevoir des leads par rotation et reste proposé partout.

**Constat.** `is_active` seul y veut dire « peut agir ». Une personne dont le dernier jour d'accès est passé garde `is_active` vrai : elle est encore choisie ou prévenue.

| Où | Ce qui est décidé |
|---|---|
| `leads_attribution.py:44, 87, 105, 113, 195` | rotations, responsable par défaut, responsable des leads professionnels |
| `dispatch.py:77, 110, 121, 140, 339, 386, 553, 614, 686, 810` | chef, membres, permanence, prise, escalades, direction |
| `collegues.py:27, 54` | liste « à qui confier » (servie aussi aux Visites) ; `actif` affiché |
| `leads_score.py:126` | rotation des leads chauds |
| `serializers_lead.py:577, fiche_funnel.py:524, fiche_bulk.py:409, delegation.py:70, absence_declaree.py:53, 65` | choix d'un responsable, d'un remplaçant, d'une délégation |
| `leads_socle.py:26, 48, 76, visites.py:735, cadence_filet.py:1199, receivers.py:884, visites_rdv.py:670` | personnes prévenues |
| `management/commands/notifier_relances_dues.py:206, 295` | leads sans responsable capable d'agir, et rappels |
| `cadence_messages.py:217` | qui signe un message au client |
| `cockpit_equipe.py:371, 397, 435, mesure_cadence.py:947` | cockpit : « parti » à afficher comme un compte désactivé |
| `webhooks.py:1989` | commentaire ; suit `_owners_habilites` |

**À faire.** Une personne : `from authentication.selectors import peut_se_connecter`. Une liste : `peuvent_se_connecter(comptes)`, ou `filter(responsable__in=peuvent_se_connecter())`. Garder dans un choix la personne déjà posée, pour pouvoir enregistrer le reste. Un blocage après des mots de passe faux finit seul : il ne retire personne. Essai : le même geste avec `acces_jusquau` = hier, puis aujourd'hui.
