# Paramètres, lots 1 et 2 : rapport (EN COURS, provisoire)

État au démarrage : aucun blocage. Aucune tâche n'est encore livrée sur cette branche.
Quatre voies construisent en parallèle ; chaque voie est poussée ici après relecture.

| voie | tâches | état |
|---|---|---|
| A | TP-01, TP-03, TP-04, TP-05 | en construction |
| B | TP-08, TP-09, TP-10, TP-11, TP-12 | en construction |
| C | TP-02, TP-13, TP-15 | en construction |
| D | TP-06, TP-07, TP-14, TP-16 | en construction |

Déjà connu :
- TP-14 demande aussi une retouche de `authentication/views_console.py`, interdit à ce lot : elle sera décrite ici.
- MinIO est absent de cette machine : les tests qui l'exigent seront dits non lancés. Postgres et vitest marchent.
