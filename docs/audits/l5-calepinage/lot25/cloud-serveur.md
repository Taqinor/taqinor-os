# Session cloud « serveur » — calepinage, lot 25 (15/12/2026)

Rôle : corrections serveur et preuves par de vrais tests Django. Cette session n'ouvre aucune PR, ne fusionne rien, ne déploie rien, ne coche aucune tâche.
Référence de départ : `origin/dev-lot24` (la PR 1662 n'était pas fusionnée dans `main` au départ de la session).

## 0. Essai de dix minutes — environnement de test

| Élément | État | Preuve |
|---|---|---|
| Postgres 16 + pgvector | installés sur la machine (paquet `postgresql-16-pgvector`), sans Docker (aucun démon Docker ici) | `vector.control` présent ; grappe démarrée |
| Redis | `redis-server` local | `redis-cli ping` → `PONG` |
| Dépendances Python | `requirements-dev.txt` installé dans un venv (Python 3.13) | installation sans erreur |
| Réglages | ceux du job CI `backend-tests` (aucune clé réelle ; `max_locks_per_transaction = 2048`) | fichier d'environnement de la session |
| Module sans base | `apps.calepinage.tests.test_acal_aire_du_pan` : 5 tests, OK | sortie : `Ran 5 tests … OK` |
| Base de test migrée | EN COURS à l'écriture de cette section (2 421 migrations à rejouer à froid) | voir mise à jour ci-dessous |
| MinIO | ABSENT (pas de binaire) : un test qui exige le stockage d'objets est classé « environnement » après rejeu sur la référence | — |
| PVGIS | hôte refusé par le réseau de la session : aucun test ne doit en dépendre | refus du proxy constaté |

## 1. ACAL2070 — liste des calepinages (`cloud/serveur-liste`)
En cours.

## 2. ACAL2085 — liste des devis (`cloud/serveur-liste-devis`)
En cours.

## 3. ACAL2084 — couples panneau-onduleur (`cloud/serveur-couples`)
Constat de départ : un commit `030d490a` de `origin/lot25/presentation-mesure` ajoute déjà la commande `mesurer_verdicts_demarrage`. Vérification réelle en cours ; aucune branche `cloud/serveur-couples` n'est créée tant que la vérification ne demande pas de complément.

## 4. ACAL1003 — étude (`cloud/serveur-pans`)
En cours.

## 5. Branches serveur jamais testées avec une base
En cours : `lot25/pans-poses`, `lot25/pvgis-hors-ligne`, `lot25/listes-a-blanc-2`, `lot25/economie-plan-restes`, `lot25/presentation-mesure`, `lot25/rapport-formats`.
