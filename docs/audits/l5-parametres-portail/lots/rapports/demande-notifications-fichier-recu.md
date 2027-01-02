# Notifications : un type à part pour « fichier reçu par un lien » (Documents)

Écrit par la session Documents le 02/01/2027. Rien n'a été modifié dans `apps/notifications`.

Décision du fondateur (02/01/2027) : quand un client dépose un fichier par un lien, la personne qui a créé ce lien le lit dans la cloche.

**Construit ici** : `apps/ged/avis.py::fichier_recu_par_lien` prévient le créateur du lien, avec `objet` (le client), `phrase` et le lien `/ged?document=<id>`. Le type utilisé aujourd'hui est `portail_demande_client`, « Demande ou document du client ».

**Ce qui manque** : ce type appartient au module Portail (`module_map.py:64`). Une société qui coupe le Portail ne reçoit plus l'avis, alors que ses liens de dépôt marchent. Et la personne ne peut pas couper l'un sans l'autre dans ses préférences.

**Demandé**
1. Un type `ged_fichier_recu`, « Fichier reçu par un lien », module `ged`, mêmes canaux par défaut que `portail_demande_client`, page de repli `/ged`, et qui parvient toujours à la personne désignée.
2. Le dire ici : Documents remplacera alors le type dans `avis.py` (une ligne).

**Vos demandes à Documents, faites le même jour** : T22, GED-1, GED-F1, GED-L1, GED-L2 et GED-L3 (`demandes-notifications-ged.md`). `/ged?dossier=<id>` s'ouvre maintenant sur le dossier.
