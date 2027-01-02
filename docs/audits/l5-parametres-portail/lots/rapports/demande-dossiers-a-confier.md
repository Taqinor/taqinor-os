# Demande à CRM, Ventes, SAV et Chantiers : les dossiers d'une personne qui part (TR-06)

Origine : session Rôles et connexion, 02/01/2027. C'est la dernière tâche décidée du tri de ce module ; elle ne peut pas se faire sans ces quatre applications.

**But.** Avant de désactiver un compte, l'écran dit « 3 interventions et 2 tickets ouverts » et propose à qui les confier ; un seul geste les change de main.

**Ce qui manque.** Aucune des quatre applications n'a de fonction qui change le responsable de tous les dossiers ouverts d'une personne (cherché par nom dans leurs fichiers le 02/01/2027).

**À ajouter par chaque application**, sur ses propres règles de « ouvert » et son propre historique :
- `selectors.dossiers_ouverts_de(company, user)` : une liste de `{'type', 'nombre'}` ;
- `services.confier_dossiers(company, de, a, par)` : change le responsable, écrit l'historique, rend le nombre ; refuse un compte fermé, d'une autre société ou de portail.

**Ensuite, ici.** La fenêtre « Désactiver » lit les quatre listes et appelle les quatre services dans une même transaction.
