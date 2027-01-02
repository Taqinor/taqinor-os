# Rôles et connexion : suites de la deuxième critique (PR 1836)

Branche `l5-pp/roles-lot2`, aucune pull request. Le fichier `revues/pr4/securite-2.md` n'est pas sur `l5-pp/notes` : travail fait d'après le message du bureau. Aucune migration, aucun droit élargi.

## Fait
1. **Dernier Directeur, essais ajoutés** : suppression du compte et revue des accès répondent 409 `dernier_directeur`. Le produit les refusait déjà.
2. **C2 corrigé** : dans `/admin/`, le dernier Directeur ne peut plus être désactivé, changer de rôle ou de palier, ni changer de société. Essai sur le vrai formulaire, cinq sorties, puis les mêmes acceptées quand un second Directeur existe.
3. **TR-22, trouvé en jouant** : un téléphone rouvert après la désactivation montrait une page de connexion nue, puis « mot de passe incorrect ». Elle dit maintenant que le compte est fermé, au seul porteur d'une séance signée.

## C1, question au fondateur (rien n'est changé)
Un Administrateur peut-il modifier les droits du rôle « Directeur » ? Joué par requête :
- **Serveur** : l'Administrateur ramène le rôle de 148 droits à 1 : **200**. Les Directeurs reçoivent alors 403 sur comptes, rôles, prospects et devis, et ne peuvent pas se rendre leurs droits (403). Seuls un Administrateur, ou le prochain déploiement qui remet les rôles livrés, réparent.
- Refusé (400) : ôter le droit de passe-outre, ou tout ôter. Refusé (403) : supprimer le rôle.
- **Écran** : le rôle livré « Directeur » n'a pas de bouton « Modifier ». Mais un rôle copié du Directeur l'a (lu dans le code), et le serveur accepte de le réduire (200) et de le supprimer s'il n'a personne (204).
- **Conseil** : seul un Directeur modifie ou supprime un rôle qui porte le passe-outre, sur le serveur comme à l'écran. C'est la règle déjà prise pour son mot de passe, son rôle et la fermeture de son compte.

## Équipes commerciales et de terrain
Les deux acceptent un client comme membre et comme chef (201), et le client devient le supérieur des membres. Demandes : `demande-crm-comptes-portail.md`, `demande-chantiers-equipe-sans-portail.md`.

## Vie d'un compte à 390 px (`captures-cycle-390/`)
Invitée, active, rôle changé, accès terminé, réactivée : tout tient, l'ancienne séance ne se rouvre pas, aucun débordement, aucune erreur 500.
**Anonymisée : n'existe pas pour un employé.** Un compte qui a servi ne s'efface pas (409, « L'historique garde son nom »), on le désactive. Pour un client : sa fiche est vidée, mais **son compte garde nom et e-mail et reste ouvert**. Demande au CRM, même fichier.

## Reste du tri
TR-06 a besoin de quatre autres applications : `demande-dossiers-a-confier.md`. TR-63 et les lignes H attendent une décision ; 53, 54 (A), 56 (F), 64 (E) et 78 (I) sont hors de mes classes.

## Contrôles
- Serveur (roles, accessreview, identity, authentication) : 1085 essais, les deux rouges locaux déjà connus. Écran (admin, auth, connexion, providers) : 303 verts. eslint et flake8 propres.
- Gardes rouges, aucun fichier de ce module : `check_frontend_query_params` (« ENVOI_FICHIER » non résolu, 4 appels : `installationsApi.js`, `portailApi.js` deux fois, `TicketSuiviPage.jsx`) ; `features/lien/useBrouillon.js` ; `apps/sav/services.py` +5 ; `read_modify_write_allow.txt` +1. Un essai de `test_ci_guards` (feuille de style neuve) reste rouge ici, cause inconnue, déjà vu avant ce lot.
