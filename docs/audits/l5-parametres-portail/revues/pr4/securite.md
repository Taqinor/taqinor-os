# PR 1836 : critique de sécurité avant fusion

Verdict : **ne pas fusionner** en l'état. Un défaut bloquant, correction de deux lignes.

- Code lu : `l5-pp/pr4-lots`, `9e74285278f39522214a3ad6a26a5c9538c2a52d`, comparé à `origin/main` (`ef56b63f1e`). Chemins relatifs à `backend/django_core/`.
- Lecture seule. Aucun essai de la suite n'a été lancé (pas de base locale). Exécuté : la fonction fautive avec un compte factice, un balayage de tous les imports, les deux gardes de migrations.
- Au moment de la lecture, la CI de ce commit était en file ou en cours : aucun résultat d'essai à en tirer.

## BLOQUANT

### B1. Fermer les séances d'un compte plante toujours : `authentication/selectors.py:126-129` `revoke_user_sessions`

La fonction charge `apps.identity.services`, un module qui n'existe plus, puis `authentication.lien_mot_de_passe.fermer_liens`, une fonction qui n'existe plus. Les deux fonctions vivent dans ce même fichier (lignes 89 et 99).

Preuves :
- `revoke_user_sessions` exécutée sur un compte factice actif : `ModuleNotFoundError No module named 'apps.identity.services'`.
- `importlib.util.find_spec('apps.identity.services')` : `None`. Liste des fonctions de `lien_mot_de_passe.py` : pas de `fermer_liens`.
- Balayage des imports des fichiers Python suivis : c'est le seul import cassé qui ne soit pas voulu (`apps.cpq` est parqué et protégé par un `try`).

Cause : la fusion `a058413e09`. Sa branche `c5374aaba6` appelle les deux fonctions directement et supprime `apps/identity/services.py`. L'assemblage a gardé à la place le corps de `2ab4a2ef6d`, qui les charge par `import_module`.

Effets. `ATOMIC_REQUESTS` n'est posé nulle part, donc ce qui précède l'appel reste écrit hors transaction explicite :

| Geste | Appel | Ce qui arrive |
|---|---|---|
| Désactiver un compte depuis l'écran | `authentication/serializers.py:749` | 500, tout est annulé : **le compte reste actif** |
| Départ signalé par l'annuaire, `PATCH active:false` | `apps/identity/scim.py:300` | 500 avant l'enregistrement : **le compte reste actif** |
| Départ signalé par l'annuaire, `DELETE` | `apps/identity/scim.py:329` | compte fermé, 500 ; séances et liens non fermés, réutilisables si le compte rouvre |
| Changer son mot de passe | `authentication/views.py:2120` | mot de passe changé, 500, **les autres séances restent ouvertes** |
| Réinitialisation par un gérant | `authentication/services.py:350` | mot de passe enregistré avant l'appel, 500, **séances de la cible ouvertes**, personne prévenue |
| Mot de passe oublié, accepter une invitation | `authentication/lien_mot_de_passe.py:237` | 500, annulé : **personne ne peut finir**, aucun invité n'entre |
| Fermer les appareils d'un compte, fermer mes autres appareils | `authentication/views_gestes_compte.py:53`, `authentication/appareils.py:91` | 500, rien n'est fermé |
| Couper l'accès d'un client, d'un fournisseur, d'un membre d'équipe | `authentication/selectors.py:271` depuis `apps/portail/services.py:640` et `:987`, `apps/stock/services.py:8357` | 500 ; client et fournisseur : annulé, **l'accès reste ouvert** |
| Renvoyer les identifiants du portail | `apps/portail/services.py:470` | l'e-mail part, puis tout est annulé : **le client reçoit un mot de passe faux** |
| Comptes dormants | `authentication/management/commands/desactiver_comptes_dormants.py:57` | s'arrête au premier compte |
| Désactiver depuis `/admin/` | `authentication/admin.py:162` | erreur 500 |

C'est une régression : `origin/main` n'a aucun de ces deux chargements.

Correction : reprendre le corps de `c5374aaba6`, soit `oublier_appareils_retenus(user, sauf=sauf_appareil)` et `fermer_liens(user)`, et retirer l'import `import_module` devenu inutile. Les essais existants doivent échouer aujourd'hui et passer ensuite : `tests_matrice_acces.JetonsEtLiensTests`, `tests_sessions_rotation`, `tests_asec3_reinit_mdp`, `apps/identity/tests/test_scim_users.py`, `apps/portail/tests/test_aud138_revocation.py`.

## À CORRIGER APRÈS

### A1. Deux colonnes obligatoires sans défaut en base : `authentication/migrations/0038_invitations.py`

`lienmotdepasse.adresse` et `.nature` s'ajoutent à une table déjà sur main (0037), obligatoires, avec un défaut Django seulement ; Django retire ce défaut de la base après l'ajout. Un processus de l'ancienne version encore en marche après la migration échoue en créant un lien « mot de passe oublié ». Il faut `db_default=''` et `db_default='oubli'`, comme `taches/0002` et `parametres/0152`. Aucune perte de données. `check_migration_safety.py` et `check_safe_migrations.py` répondent OK : ils ne voient pas ce cas. Non vérifié : combien de temps l'ancienne version tourne après la migration.

### A2. Un Directeur dont l'accès a une fin compte encore comme Directeur restant : `authentication/role_tiers.py:159` `directeurs_actifs`

La fin d'accès (`acces_jusquau`) est nouvelle dans cette PR. `est_dernier_proprietaire` (`authentication/models.py:474`) en tient compte, `directeurs_actifs` non. État : A et B sont Directeurs, l'accès de B est terminé. L'annuaire ferme A : la garde « dernier Directeur » (`apps/identity/scim.py:53`) compte B et laisse passer. Plus aucun Directeur ne peut entrer. Même résultat à l'écran si B, avec une fin à venir, désactive A dans une société qui garde un simple administrateur. Par lecture, sans essai. Correction : exclure les comptes dont `acces_jusquau` est posé, comme l'autre garde.

## Tableau de preuves de l'auteur : 21 cases contrôlées

Essai ouvert et code lu. « ok » veut dire : l'essai existe, affirme ce que dit la case et échouerait si le défaut revenait. Aucun n'a été rejoué.

| Case | Verdict |
|---|---|
| Défaut 1, société suspendue et « qui ouvre un droit » | ok, `test_societe_suspendue_apres_la_connexion` (403) |
| Défaut 2, appareil retenu oublié | **régression** (B1) ; l'essai `test_un_appareil_retenu_dure_trente_jours_…` est bon |
| Défaut 3, lien fermé avec le compte | **régression** (B1) ; l'essai `test_ce_qui_ferme_un_lien_de_mot_de_passe` est bon |
| Défaut 4, clé d'API après le dernier jour de l'auteur | ok, `test_la_fin_d_acces_de_l_auteur_coupe_sa_cle` : jour même 200, lendemain 401 |
| Défaut 5, double vérification d'un collègue masquée | ok, `test_la_double_verification_d_autrui_…` |
| Défaut 6, compte verrouillé, même temps | ok, compte un seul calcul pour chaque état |
| Défaut 7, accès d'urgence lus en entier | ok, `test_la_liste_se_lit_en_entier_page_par_page` |
| Portail refusé sur les routes du bureau (28 routes) | ok ; ne lui restent que ses séances et ses appareils retenus |
| Autre société : 404, rien d'ici n'est nommé | ok |
| `company` dans le corps d'un rôle ignorée | ok |
| Rôle réduit : effet immédiat | ok |
| Compte désactivé après la connexion : 401 | **régression** (B1) : la désactivation de l'essai répond 500 |
| Fin d'accès après la connexion : 401 | ok |
| Séances fermées avec le mot de passe ou le compte | **régression** (B1) |
| Lien à usage unique, 30 min et 7 jours | **régression** (B1) : le premier usage répond 500 |
| Limites de débit, connexion 5/min, liens 30/h | ok |
| Demande de lien : même réponse pour tous les états | ok |
| Inviter une adresse d'une autre société ne le dit pas | ok |
| Gestes urgents « ni sur un Directeur » | **partiel** : l'essai joue un gérant de rang inférieur. Un Administrateur, de même rang, peut débloquer un Directeur (`views_gestes_compte.py` `debloquer` n'a que la garde de rang) ; les deux autres gestes le refusent |
| Invitation : ni rôle plus large, ni lien d'un Directeur | ok |
| Société suspendue : clé, OAuth et annuaire coupés | ok |

Compte : 15 ok, 1 partiel, 5 régression, toutes dues à B1.

## Droits élargis ou routes nouvelles par rapport à main

Aucun élargissement dangereux trouvé. Tout le reste des changements de permission resserre.

- `records` : `faites` (ses activités), `rouvrir` (responsable ou administrateur), renommer une pièce (son auteur ou un administrateur).
- `ged` : gestes de partage et de dépôt ouverts par `ged_gerer` au lieu du seul palier responsable ; demandes de pièces lisibles par tout rôle ; annuler une demande par son auteur ou le palier ; « déjà là » et « à classer » bornés aux documents visibles.
- `portail` : lien « Votre dossier », liens envoyés et coupure (responsable, portée des clients) ; virement annoncé et réponse à la date de pose (compte client).
- `documents` : pièces du dossier de remise (`LectureChantiersOuVentes`). `installations` : prochaine nouvelle (lecture du module ; écriture responsable et `installation_gerer`).
- `authentication` : inviter, renvoyer, copier ou annuler une invitation, débloquer, fermer les appareils, retirer la double vérification, qui ouvre un droit, fermer mes autres appareils. `accessreview` : constats (administrateur).

## Routes publiques et GED : pas de défaut bloquant

- « Votre dossier » : jeton de 256 bits, 30 jours, révocable, fermé si la société est inactive ou le client anonymisé ; mêmes 404 pour inconnu, fermé, expiré ; société et client viennent du lien. L'annonce de virement ne crée jamais un paiement.
- Devis, factures, reçus et règlements de cette page sont filtrés par société et client (`apps/ventes/selectors_portail.py`). Ni prix d'achat ni marge dans les diffs lus.
- Fichiers reçus : PDF, PNG, JPEG ou WebP reconnus à leurs octets, 10 Mo, rangés sous la société (`apps/records/storage.py:58`).
- Panne signalée : 3 tickets par 24 h et par chantier, sous verrou.
- Partage GED : nom et type masqués avant le mot de passe (D-PP-34 tenu), fichier servi après contrôle, premier document en corbeille ou obsolète : 404. Recherche et fiches passent par la porte de lecture de chaque module.

## Arbitrages d'assemblage

| Point | Verdict |
|---|---|
| `authentication/selectors.py` | **régression**, c'est B1 |
| `apps/portail/services.py`, accès et `lien_dossier.fermer` | ordre et portée ok, cassé par B1 |
| « Fermer les autres », une seule route, appelée par `MesAppareilsPage.jsx` | ok, cassée par B1 |
| Liste des accès d'urgence | ok |
| `ActivityViewSet.rouvrir`, même garde et même portée que `marquer_fait` | ok |
| `palier_seul_dette.txt` | ok |
| `read_modify_write_allow.txt`, `_resonner` | ok : n'écrit que des lignes neuves ; verrou de l'appelant affirmé par le code, non remonté |

## Migrations

13 ajoutées, aucune modifiée, aucune suppression, aucun `RunPython`, aucun index sur une table existante. Seul écart : A1.

## Non couvert

- Aucun essai rejoué, aucune requête HTTP réelle ; A2 est établi par lecture.
- Les 909 fichiers hors sécurité, et l'écran hors de l'appel « fermer les autres ».
- Les portes de lecture `fiches_a_pieces` de crm, ventes et installations n'ont pas été relues ligne à ligne.
- L'ancienneté des comptes sans rôle fin face à `ged_gerer`.

## OPTIONNEL

- `debloquer` : ajouter la garde « Directeur » des deux gestes voisins.
- Jetons de suivi et de ticket : ne regardent pas si la société est suspendue, contrairement à « Votre dossier ». Comportement d'avant la branche, étendu aux nouvelles écritures publiques.
- Après le plafond de 3 tickets, des textes toujours différents ajoutent encore messages et photos ; seule la limite par adresse les freine.
- Le jeton « Votre dossier » est gardé en clair en base.
- Un partage à plusieurs documents se liste selon la visibilité du premier : les numéros des autres peuvent se lire, pas leur contenu.
- `rouvrir` n'écrit pas de ligne au journal de la fiche.
- Limites déjà dites par l'auteur : clé d'API gardée après un rôle réduit ; un identifiant numéroté laisse deviner un homonyme ailleurs.
