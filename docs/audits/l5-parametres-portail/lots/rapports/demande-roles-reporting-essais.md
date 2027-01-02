# Demandes du module Rôles et connexion aux autres modules (02/01/2027)

Un compte sans rôle ne voit plus rien et un compte arrêté n'entre plus. Trois
suites vivent dans des fichiers que ce module ne touche pas.

1. **Reporting — deux portes ouvertes par un lien signé** (abonnement au
   calendrier, approbation depuis une notification). Elles doivent appeler la
   règle commune `authentication.permissions.exiger_compte_en_etat` avant
   d'agir, avec un test par état (compte désactivé, accès terminé, sans rôle).
   Détail donné au bureau.
2. **Scripts d'acceptation joués à la main** — le cas « compte hérité sans
   rôle » y attend encore un accès : `adrg3`, `adrg9`, `adrg10`, `adrg13`,
   `asav4`, `amsg3`, `acel`, `acel2`, `alea` (`frontend/e2e/acceptation/`).
   Donner un rôle système au compte d'essai, ou attendre le refus 403
   `compte_sans_role`. Aucun ne tourne dans la CI.
3. **`scripts/probe_queries.py`** crée un compte sans rôle : ses mesures
   répondront 403. Lui donner un rôle système.
