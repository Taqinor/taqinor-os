# Rôles et connexion : cinq réponses construites (02/01/2027)

Décidé, transmis par le bureau. Branche `l5-pp/roles-lot2`, aucune PR, rien déployé, aucune donnée de production. Migration additive : `authentication/0040_liens_a_partir_de`.

| id | ce qui est vrai maintenant | essais |
|---|---|---|
| REP-1 | Une clé d'API n'a jamais plus que le rôle ACTUEL de son auteur : droits, coordonnées, prix de vente, dossiers limités. Rôle réduit, retiré ou auteur désactivé : effet immédiat ; l'écran nomme les accès coupés. Clé d'un Directeur inchangée. Même règle à la création d'un abonnement webhook | `apps/publicapi/tests_aana_cles_test.py` |
| REP-2 | « Lecture seule » laisse décochés prix d'achat, marges, paie, salaires et exports ; le résumé les nomme une fois cochés | `RolesManagement.test.jsx` |
| REP-3 | Un compte de l'équipe sans rôle ne voit rien : plus de 1 000 adresses essayées, toutes refusées, et l'assistant aussi. Un écran le dit et mène à l'autre société s'il y en a une | `tests_matrice_acces.py` `CompteSansRoleTests`, `SessionProvider.publicPage.test.jsx` |
| REP-4 | Adresse changée par un autre qu'un Directeur : l'ancienne est prévenue sans lire la nouvelle, les liens attendent 24 heures, un Directeur peut passer outre, tout est à l'historique | `tests_asec3_reinit_mdp.py` `AdresseChangeeTests` |
| REP-5 | Exports planifiés : le Directeur seul les voit, crée, change, lance, supprime ; les existants continuent ; jeu inconnu refusé (400) ; la page refusée nomme le bon niveau | `core/tests/test_scheduled_export.py`, `index.vx131Forbidden.test.mjs` |

## Sortes de comptes vérifiées (REP-3)

Par un essai : sans rôle aux trois anciens paliers ; avec rôle ; rôle donné puis retiré ; super-administrateur avec et sans société ; support TAQINOR (ses seuls écrans) ; client, fournisseur, partenaire du portail avec et sans rôle ; personne d'une seconde société ; compte créé sans rôle (il reçoit « Utilisateur ») ; clé d'API et OAuth.
Par lecture seule : annuaire SCIM et SSO, création de société, `recover_owner`, accès d'urgence, compte de service, séance d'assistance.

## Choix faits

- La règle « sans rôle » est éteinte sous le lanceur d'essais (des centaines d'essais créent des comptes sans rôle) et allumée partout ailleurs, sans réglage ; un essai le prouve hors du lanceur.
- L'Administrateur perd aussi les exports planifiés : la décision dit « Directeur seul ».
- Un ancien « admin » sans rôle ne compte plus comme Directeur ; un Administrateur peut lui donner un rôle, jamais celui de Directeur.

## Relectures

Deux relecteurs neufs : treize constats, onze corrigés ici, deux hors du périmètre accordé (détail donné au bureau).
