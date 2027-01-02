# Demande à la session Reporting et approbations : « cette personne peut-elle se connecter aujourd'hui ? »

Origine : session Rôles et connexion, 02/01/2027. Lignes relevées par lecture du code ; seul ce qui est dit « joué » a été rejoué.

**Joué, à faire en premier.** Le lendemain du dernier jour d'accès, sans connexion : le lien d'agenda s'ouvre encore, et le bouton « Approuver » d'une notification reçue avant passe encore (200, décision enregistrée au nom de la personne).

**Constat.** `is_active` seul y veut dire « peut agir ». Une personne dont le dernier jour d'accès est passé garde `is_active` vrai : elle est encore choisie ou prévenue.

| Où | Ce qui est décidé |
|---|---|
| `approbations.py:753` | décision par notification |
| `calendar.py:541` | lien d'agenda |
| `scheduled_reports.py:158, 722` | destinataires, puis propriétaire : le suspendre comme pour un propriétaire désactivé |
| `kpi_alertes.py:479, 624` | compte qui calcule l'alerte, puis destinataires ; `destinataires_utilisateurs` n'est pas filtré du tout |
| `management/commands/controle_integrite.py:84` | destinataires |
| frontend : `pages/parametres/KpiAlertesPage.jsx:84`, `pages/reporting/DashboardConfigPage.jsx:144`, `pages/reporting/TechnicienScorecardPage.jsx:89`, `pages/approbations/ApprobationsPage.jsx:84` | listes de personnes sans aucun filtre, comptes désactivés compris |

**À faire.** Une personne : `from authentication.selectors import peut_se_connecter`. Une liste : `peuvent_se_connecter(comptes)`, ou `filter(responsable__in=peuvent_se_connecter())`. À l'écran : `peutSeConnecter(compte)` de `pages/admin/etatCompte.js`. Garder dans un choix la personne déjà posée, pour pouvoir enregistrer le reste. Un blocage après des mots de passe faux finit seul : il ne retire personne. Essai : le même geste avec `acces_jusquau` = hier, puis aujourd'hui.
