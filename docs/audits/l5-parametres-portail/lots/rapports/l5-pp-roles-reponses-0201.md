# Rôles et connexion : cinq réponses construites (02/01/2027)

Décidé, transmis par le bureau. Branche `l5-pp/roles-lot2`, aucune PR, rien déployé, aucune donnée de production. Migration additive : `authentication/0040_liens_a_partir_de`.

| id | ce qui est vrai maintenant | essais |
|---|---|---|
| REP-1 | Une clé d'API n'a jamais plus que le rôle ACTUEL de son auteur : droits, coordonnées, prix de vente, dossiers limités. Rôle réduit, retiré ou auteur désactivé : effet immédiat ; l'écran nomme les accès coupés. Clé d'un Directeur inchangée. Même règle pour un abonnement webhook, déjà créé compris, jusqu'à l'envoi en file ; et pour un import ou un export en file | `apps/publicapi/tests_aana_cles_test.py` |
| REP-2 | « Lecture seule » laisse décochés prix d'achat, marges, paie, salaires et exports ; le résumé les nomme une fois cochés | `RolesManagement.test.jsx` |
| REP-3 | Un compte de l'équipe sans rôle ne voit rien : plus de 1 000 adresses essayées, toutes refusées, et l'assistant aussi. Un écran le dit et mène à l'autre société s'il y en a une | `tests_matrice_acces.py` `CompteSansRoleTests`, `SessionProvider.publicPage.test.jsx` |
| REP-4 | Adresse changée par un autre qu'un Directeur : l'ancienne est prévenue sans lire la nouvelle, les liens attendent 24 heures, un Directeur peut passer outre, tout est à l'historique | `tests_asec3_reinit_mdp.py` `AdresseChangeeTests` |
| REP-4b | Client du portail dont l'adresse est corrigée : l'ancienne est prévenue, c'est à l'historique, sans attente | `apps/portail/tests/test_pt_acces_client.py` |
| TR-60 | « Demander l'accès » depuis un refus : une ligne dans la cloche des administrateurs, aucun droit donné, une demande ouverte par personne et par page | `tests_asec10_users_gerer.py` `test_demander_un_acces` |
| REP-5 | Exports planifiés : le Directeur seul les voit, crée, change, lance, supprime ; les existants continuent ; jeu inconnu refusé (400) ; la page refusée nomme le bon niveau | `core/tests/test_scheduled_export.py`, `index.vx131Forbidden.test.mjs` |

## Sortes de comptes vérifiées (REP-3)

Par un essai : sans rôle aux trois anciens paliers ; avec rôle ; rôle donné puis retiré ; super-administrateur avec et sans société ; support TAQINOR (ses seuls écrans) ; client, fournisseur, partenaire du portail avec et sans rôle ; personne d'une seconde société ; compte créé sans rôle (il reçoit « Utilisateur ») ; clé d'API et OAuth.
Par lecture seule : annuaire SCIM et SSO, création de société, `recover_owner`, accès d'urgence, compte de service, séance d'assistance.

## Choix faits

- La règle « sans rôle » est éteinte sous le lanceur d'essais (des centaines d'essais créent des comptes sans rôle) et allumée partout ailleurs, sans réglage ; un essai le prouve hors du lanceur.
- L'Administrateur perd aussi les exports planifiés : la décision dit « Directeur seul ».
- Un ancien « admin » sans rôle ne compte plus comme Directeur ; un Administrateur peut lui donner un rôle, jamais celui de Directeur.

## Ce que la critique du bureau doit lire dans `core` (lignes de la branche)

- `core/health.py` 395-400 et 419-424 : `recent_incidents(exports=)` tait les exports planifiés à qui n'est pas Directeur (premier point autorisé).
- `core/views.py` 1719 : l'état du système passe ce choix (même point) ; 181 : lancer à la main le passage des exports exige un Directeur (second point) ; 62-63 : l'import des deux. Le reste du fichier (1085-1100) est `ScheduledExportViewSet`, autorisé avant.
- **Hors de la lettre de l'autorisation, à juger**, car la règle ne tenait pas sans : `core/scheduled_export.py::_cause_suspension` (un export s'arrête quand l'accès de son créateur est terminé, qu'il a quitté la société ou n'a plus de rôle), `_champs_cron` (une planification illisible est refusée) et `executer_exports_dus` (l'heure choisie est celle du Maroc ; elle était lue en UTC). Aucune app métier importée ; 23 contrats d'import sur 23 tiennent.

## Rejeu par rôle (application construite, 390 et 1440 px)

Directeur, Administrateur, Responsable, Commercial, sans rôle : connexion, rôles, personnes, compte, paramètres, et les cinq réponses. Aucune erreur de page, aucun défilement de côté, aucun droit en trop. Images : `captures-roles-par-role/`. Corrigé au passage : chercher une personne par son nom, chiffres de « Niveau de sécurité », export planifié par choix simples, droits coupés en français, fin d'accès passée confirmée, erreur affichée à tort au Responsable.

## Relectures

Cinq relecteurs neufs (règles, portes oubliées, correctifs, ordre des gestes, derniers correctifs). Les constats du périmètre sont corrigés, chacun avec son essai. `demande-roles-reporting-essais.md` et `demande-roles-notifications-acces.md` disent ce qui revient à d'autres.

Contrôles : 21 593 essais d'écran sur 21 594 (le dernier passe seul : délai) et une erreur non rattrapée chez Notifications (demande 4) ; essais serveur du périmètre verts, sauf ceux qui veulent les migrations, éteintes ici ; gardes vertes, sauf deux qui veulent `pwsh` ou échouent sur ce poste (fichiers identiques à `main`, `test_nightly_qa_scripts` et `test_ci_guards`).
Reste, hors de ce lot : supprimer un compte, l'annuaire SCIM et l'admin Django vérifient le dernier Directeur sans verrou (deux gestes au même instant seulement) ; composants communs : lignes de menu à 32 px, menu fermé encore au clavier, boutons coupés à 200 %, textes sous 12 px ; les listes à valeur calculée (hors « Utilisateurs ») ne cherchent que la valeur brute ; un webhook dont l'auteur est parti se recrée, il ne se reprend pas.
