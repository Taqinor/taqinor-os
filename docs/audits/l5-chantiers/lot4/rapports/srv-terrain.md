# Lot 4 — srv-terrain (serveur) : rapport

Branche `lane/l5ch4-srv-terrain`, tirée de `origin/dev-l5-chantiers-lot3` (e6b4595e47) + fusion de `origin/lane/l5ch4-reponses-2412`. Aucune PR, aucune fusion dans le lot, aucun déploiement ; ni Docker ni base de test (les tests en base ne tournent pas ici).

## DÉCISION DE REDA (25/12/2026, tapée dans la session srv-terrain) : « Garder les messages »

- Question posée : « Un client sous contrat qui a demandé à ne plus être contacté doit-il encore recevoir les messages de son chantier (WhatsApp et e-mail) ? » — réponse de Reda : **garder les messages**. D-ACVI-10 (05/11/2026, `docs/audits/decisions.yml`) est donc CONFIRMÉE : l'opposition vaut pour la prospection ; les messages liés au contrat partent.
- Conséquence : `installations/tasks.py` (rappel de la veille), `installations/livraison_client_notify.py` (avis de livraison, e-mail et brouillon), `documents/views_contrats.py::ActeWhatsappView` (bouton WhatsApp des actes) restent INCHANGÉS, et leurs lignes « transactionnel (D-ACVI-10) » de `scripts/check_garde_contact.py` restent. La demande de les faire passer par `peut_contacter` est close : non faite, par décision.
- Incohérence laissée à l'orchestrateur : `installations/whatsapp_client.py` (commits a8c21ecf6b et 791cf29b7a du tour 5, autre session) REFUSE les liens WhatsApp de chantier (compte rendu, suivi) à un client opposé — l'inverse de la décision confirmée. Je n'y ai pas touché (hors de mes fichiers, non demandé par Reda).

## État de départ

- Conflit de fusion dans `installations/tests_montants_reserves.py` (deux séries de tests ajoutées au même endroit) : résolu en gardant les deux côtés ; `py_compile` et `flake8` verts.
- Constat DÉJÀ PRÉSENT sur la base reçue, pas de ce lot : `check_forme_code` rouge sur `documents/tests/test_contrats_api.py` (2 001 lignes, +17 lignes logiques nettes). Non corrigé ici.

## Points 1 à 6

En cours — sections ajoutées au fil des commits.
