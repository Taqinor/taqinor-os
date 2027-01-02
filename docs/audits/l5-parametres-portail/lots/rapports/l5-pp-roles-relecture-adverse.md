# Rôles et connexion : comptes sans rôle et relecture adverse

Branche `l5-pp/roles-lot2`, sur `origin/l5-pp/pr5-lots` (`969b76c9d0`). Deux relecteurs neufs, en lecture seule. Adresses sous `/api/django/`.

**À trancher par le fondateur, rien n'est construit :** 1. seul un Directeur modifie-t-il le rôle « Directeur » et ses copies ? 2. bouton « Terminer maintenant » sur l'accès d'urgence ; 3. « Mot de passe oublié » accepte-t-il l'e-mail quand il est unique ? 4. client anonymisé : son compte portail est-il fermé et effacé ? Attendent aussi : la clé d'API d'une personne dont le rôle est réduit (elle garde ses portées), le déblocage d'un Directeur par un Administrateur, TR-63, décisions 2, 7, 8 et 11.

## 1. Aucun chemin ne crée un compte sans rôle (`tests_role_tier.py`, `TestAucunCheminSansRole`)
| Chemin | Rôle reçu sans choix |
|---|---|
| Écran (`users/`, `register/`), invitation, annuaire | « Utilisateur » |
| `/admin/`, création et modification | « Utilisateur » ou celui du palier ; rôle d'une autre société refusé ; compte passé dans une autre société : « Utilisateur » |
| Commandes et jeux de démonstration | rôle du palier (`init_tenant --admin-username` plantait) |
| Portail client, partenaire, fournisseur | rôle du portail, jamais un rôle de l'équipe |
| Import | aucun import ne crée de compte ; `qa_import_anonymise` finit par `init_roles` |

**Comptes déjà en production sans rôle (lu dans le code, non vérifié sur le serveur)** : `init_roles`, lancé à chaque déploiement, leur donne Administrateur, Responsable ou Utilisateur selon leur ancien palier ; le propriétaire protégé devient Directeur. Comptes portail et comptes sans société : inchangés, ils ne lisent aucun prix d'achat. Appartenance sans rôle à une seconde société : bascule refusée.

## 2. Ce qui passait, et ne passe plus (chaque essai échoue sans le correctif)
| Requête qui passait | Maintenant |
|---|---|
| Support en session d'assistance : `POST auth/switch-company/`, `auth/2fa/setup/`, `users/`, `roles/`, `publicapi/keys/`, `adminops/impersonation/<suivante>/consentir/` : accès gardé après la fin | 403 `session_assistance` |
| Support désactivé ou sorti du support : son jeton servait encore | 401 |
| Ancien administrateur, palier hérité resté « admin » : consentait à l'assistance | 403, palier aligné sur le rôle |
| Accès d'urgence échu, tâche planifiée en retard : droits gardés | fin appliquée à la requête même, 401 si impossible |
| Pendant l'accès d'urgence : `POST users/`, `register/`, `users/inviter/`, `roles/`, `roles/postes/` avec un rôle plus large, `publicapi/keys/` | 403 : rien de plus large que son rôle d'avant, aucune clé |
| Se donner un rôle sans sa limite « mes fiches » : `PATCH users/<moi>/` | 403 |
| « nadia » et « Nadia » : verrou, séances, appareil retenu et SSO de l'un appliqués à l'autre | compte exact ; un identifiant neuf ne double plus un autre à la casse près (409, même d'une autre société) |
| `POST token/` avec `trust_device`, sans code : appareil retenu, et prolongé sans fin | seulement après un code vérifié ; activer ou retirer la double vérification oublie les appareils |
| Un code de secours, deux connexions simultanées : deux entrées | une seule |
| `auth/switch-company/` : durée maximale remise à zéro, ancienne séance ouverte | la séance continue, l'ancienne se ferme |
| `/admin/` : séance « fermée » toujours active ; mot de passe changé sans rien couper | les deux ferment tout |
| Limite d'envoi des liens contournée avec « ı » | même compteur |
| Clé d'API : auteur sorti de la société ; rotation d'une clé finie qui la ranimait | 401 ; jamais prolongée |
| Annuaire : `PATCH` standard (`Operations`), `"False"` en texte : compte jamais coupé ; identifiant d'un Directeur modifiable | coupé ; 403 |

Tient déjà : réponse et calcul identiques pour un compte inconnu, liens à usage unique, rejeu d'un code ou d'un jeton tourné, société jamais lue dans le corps. Facultatif, laissé : déconnexion sans cookie de rafraîchissement (30 min au plus), `token/verify/` après déconnexion, pas de limite par adresse sur `/admin/`, portées des comptes de service non contrôlées, conséquences du rôle « Portail client » donné à un interne non examinées.

## 3. Rouges sur ma machine
Trois annoncés, tous parce que mes réglages rapides coupent les migrations (`makemigrations --check` avec les vrais réglages : aucun changement) :
- `apps.crm.tests_scission_golden.ScissionGoldenTests.test_aucune_migration_en_attente` : `ValueError: Django can't create migrations for app 'crm' because migrations have been disabled via the MIGRATION_MODULES setting.`
- `apps.roles.tests_spl300_registre_golden.RegistrePermissionsGoldenTests.test_makemigrations_roles_sans_changement` : `AssertionError: makemigrations roles détecte un changement de modèle`
- `authentication.tests.test_ntdmo22_demo_kit.DemoKitTest.test_html_variant_lists_six_screens` : `AssertionError: '/ventes/devis/nouveau' not found in …`

Même cause : `test_ntadm7_planlicence` (2), `test_avec_plan_assigne`, `test_diagnostic_scope`, `spl304`, `spl306`. Cause non établie, rouges aussi sans mes changements : `test_parquer_app` (2), `test_startapp_erp` (1), `apps.audit.tests.TestCapture.test_ecritures_argent_hors_requete_journalisees_systeme`.
**Rouges de `pr5-lots` qui ne tiennent pas à la machine, à corriger par leurs propriétaires avant la CI** : `core.tests.test_public_endpoint_hardening` (2 : `_ReponseDuLien` d'`apps/portail/public_views_dossier.py` n'a pas de limite de débit propre) ; `check_liste_page1` (`PortailClientDevis.jsx:135`) ; `check_ecrans_atteignables` (`features/lien/entree/AppliClient.jsx`, `Attente.jsx`) ; `check_tests_source_regex` (`AppliClient.test.jsx`) ; `check_test_determinism` (`frontend/e2e/taches-agenda.spec.js:71`).
