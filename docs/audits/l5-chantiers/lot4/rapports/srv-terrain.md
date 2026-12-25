# Lot 4 — srv-terrain (serveur) : rapport

Branche `lane/l5ch4-srv-terrain`, tirée de `origin/dev-l5-chantiers-lot3` (e6b4595e47) + fusion de `origin/lane/l5ch4-reponses-2412`. Aucune PR, aucune fusion dans le lot, aucun déploiement ; ni Docker ni base de test (les tests en base ne tournent pas ici).

## DÉCISION DE REDA (25/12/2026, tapée dans la session srv-terrain) : « Garder les messages »

- Question posée : « Un client sous contrat qui a demandé à ne plus être contacté doit-il encore recevoir les messages de son chantier (WhatsApp et e-mail) ? » — réponse de Reda : **garder les messages**. D-ACVI-10 (05/11/2026, `docs/audits/decisions.yml`) est donc CONFIRMÉE : l'opposition vaut pour la prospection ; les messages liés au contrat partent.
- Conséquence : `installations/tasks.py` (rappel de la veille), `installations/livraison_client_notify.py` (avis de livraison, e-mail et brouillon), `documents/views_contrats.py::ActeWhatsappView` (bouton WhatsApp des actes) restent INCHANGÉS, et leurs lignes « transactionnel (D-ACVI-10) » de `scripts/check_garde_contact.py` restent. La demande de les faire passer par `peut_contacter` est close : non faite, par décision.
- Incohérence laissée à l'orchestrateur : `installations/whatsapp_client.py` (commits a8c21ecf6b et 791cf29b7a du tour 5, autre session) REFUSE les liens WhatsApp de chantier (compte rendu, suivi) à un client opposé — l'inverse de la décision confirmée. Je n'y ai pas touché (hors de mes fichiers, non demandé par Reda).

## État de départ

- Conflit de fusion dans `installations/tests_montants_reserves.py` (deux séries de tests ajoutées au même endroit) : résolu en gardant les deux côtés ; `py_compile` et `flake8` verts.
- Constat DÉJÀ PRÉSENT sur la base reçue, pas de ce lot : `check_forme_code` rouge sur `documents/tests/test_contrats_api.py` (2 001 lignes, +17 lignes logiques nettes). Non corrigé ici.

## Point 2 — le son d'un mémo réservé : route générique et import dans la GED — FAIT (tests en base non lancés ici)

- **Route `records/attachments/<id>/download/`** : elle lit la règle unique `installations/field_services.py::son_reserve` par le module neuf `installations/selectors_sons.py::piece_est_un_son_reserve` (import local, `lint-imports` 22 gardés, 0 cassé). Son réservé pour ce compte → le 404 d'une pièce inexistante, avant toute lecture du stockage. Qui voit les montants, et l'auteur du mémo, l'obtiennent toujours ; aucune requête de plus pour le bureau.
- **CHOIX (import GED)** : `migrate_attachments_to_ged` SAUTE le son d'un mémo réservé et l'annonce à part (« sons de mémos réservés au bureau, non importés : N »). Raison : la commande n'a qu'un dossier d'arrivée ordinaire ; un dossier réservé aurait demandé d'en créer un et d'en régler les droits. Aucun marqueur posé : la pièce s'importe si le mémo cesse d'être réservé.
- Tests par la route : `tests_montants_reserves…test_telechargement_generique_du_son_reserve_404_sans_le_droit_des_prix` ; test de la commande dans `ged/tests/test_wir73_beat_task.py` (`ged/tests/test_ged.py` est un mur).
- **RESTES, non traités (hors de la demande) :** (a) un son réservé DÉJÀ importé dans la GED y reste, de même qu'un son importé avant que son texte ne reçoive un montant ; (b) dans `records`, la liste, la fiche et la SUPPRESSION d'une pièce ne lisent pas la règle : un compte `roles_gerer` sans les prix voit encore le nom et la taille du fichier et, d'après le code, peut le supprimer ; (c) le journal de la tâche planifiée `ged/tasks.py` n'affiche pas le nouveau compteur.

## Points 1, 3, 4, 5, 6

En cours — sections ajoutées au fil des commits.
