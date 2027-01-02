# PR 1836 : seconde critique de sécurité avant fusion

Verdict : **fusion possible** côté sécurité. Aucun défaut bloquant ; B1, A1 et A2 sont corrigés. Mais **la CI de ce commit est rouge** pour trois causes (voir plus bas) : trois petites corrections à faire avant de fusionner, et le reste de la CI à attendre.

- Code lu : `l5-pp/pr4-lots`, `f34098ee3e`, comparé à `9e74285278` (première critique) et à `origin/main`. Chemins relatifs à `backend/django_core/`.
- Lecture seule, sans base de données locale. Exécuté : `revoke_user_sessions` sur un compte factice, le calcul des écarts entre modèles et migrations, le SQL des trois migrations, la validation d'un rôle avec des comptes factices, 14 essais sans base (tous verts). Les essais qui demandent une base ont été lus, pas joués.

## BLOQUANT

Aucun défaut de sécurité ou d'exactitude.

### État de la CI, relevé pendant la lecture (le reste tournait encore)

| Contrôle rouge | Cause lue dans le journal | Nature |
|---|---|---|
| `bandit` | B608, `authentication/tests_asec3_reinit_mdp.py:401` : nom de table mis dans la requête par `f'INSERT INTO {…}'` | Faux positif : essai seulement, le nom vient du modèle et les valeurs sont paramétrées. Ajouté par 343b36d558. |
| `backend-openapi` | `docs/openapi-schema.yml` en retard : `DemandeDePieceRefusee` et `InterrupteurEnvoiRequest` manquent, `PatchedInterrupteurEnvoiRequest` est en trop. `backend-lint` est rouge pour cette seule raison. | Fichier à régénérer : `python scripts/check_openapi_schema.py --write` |
| `frontend-vitest-shard (2)` | `frontend/src/pages/taches/Aujourdhui.test.jsx:496` attend deux arguments ; f16a3856c1 en envoie un troisième, `{ erreurSousLeChamp: true }` (`frontend/src/api/tachesApi.js:236`) | Essai non mis à jour, l'écran envoie le bon corps. 1 échec sur 5549. |

Au dernier relevé, 17 contrôles n'étaient pas finis : je n'en tire aucun résultat.

## Les six points

### 1. B1 : ok

- `authentication/selectors.py:105` appelle directement `oublier_appareils_retenus` (`:87`) et `fermer_liens` (`:97`). Plus aucun `import_module` dans le fichier.
- Exécutée avec un compte factice, requêtes remplacées. Compte actif : rend 0, touche `TrustedDevice`. Compte inactif : rend 0, touche `TrustedDevice` puis `LienMotDePasse`. Aucune exception, là où la première critique obtenait `ModuleNotFoundError`.
- Appels : tous vont avec la signature `(user, sauf_jti=None, sauf_appareil='')` : `authentication/admin.py:162`, `appareils.py:91`, `lien_mot_de_passe.py:237`, `desactiver_comptes_dormants.py:57`, `selectors.py:266`, `serializers.py:749`, `services.py:350`, `views.py:2120`, `views_gestes_compte.py:53`, `apps/identity/scim.py:300` et `:329`, `apps/portail/services.py:470`.
- L'autre chargement différé, `authentication/tasks.py` vers `lien_mot_de_passe.envoyer_lien`, existe (vérifié à l'exécution).
- Écart avec `origin/l5-pp/roles-lot2` sur `authentication`, `apps/roles`, `apps/identity`, `apps/accessreview` : **vide**. La branche est entièrement fusionnée ; `sans_chaine_brute` est maintenant des deux côtés. Rien d'autre ne diffère.

### 2. A1 : ok

SQL produit par les migrations, pour PostgreSQL :
- `0038` : `adresse … DEFAULT '' NOT NULL`, `nature … DEFAULT 'oubli' NOT NULL`, et le défaut **reste** en base. `role_id` accepte le vide. L'ancienne version peut donc encore insérer. Essai lu : `tests_asec3_reinit_mdp.py::test_l_ancienne_version_cree_encore_un_lien_pendant_un_deploiement`.
- `0039` : `acces_jusquau date NULL`. Rien à remplir.
- `portail/0015` : quatre colonnes obligatoires ajoutées avec une date constante, puis défaut retiré. Passe sur une table remplie, sans réécrire les lignes. Le retrait du défaut ne gêne pas l'ancienne version : les deux tables naissent dans cette PR (`0012`, `0013`).
- Écart entre modèles et migrations pour `authentication`, `portail`, `roles`, `ventes` : aucun. Conflit de migrations : aucun.

### 3. A2 : ok dans l'ERP, un trou ancien dans `/admin/`

`authentication/role_tiers.py:159` `directeurs_actifs` ne compte plus un accès qui a une fin, passée ou à venir.

| Chemin | Garde | Essai |
|---|---|---|
| Annuaire : désactivation et suppression | `apps/identity/scim.py:53`, 409 | `test_scim_users.py::test_l_annuaire_ne_desactive_jamais_le_dernier_directeur` |
| Désactivation à l'écran, soi compris | `authentication/serializers.py:545`, `services.py:292` | `tests_asec2_rang_cible.py::test_le_dernier_directeur_actif_ne_se_desactive_pas`, `tests_recovery.py::test_cannot_demote_last_owner_non_protected` |
| Changement de rôle, soi compris | `serializers.py:491` | `RetraitDirecteurRouteTests::test_le_dernier_directeur_reste` |
| Fin d'accès, passée ou future | `serializers.py:556`, `services.py:312` | `tests_asec10_users_gerer.py::test_fin_d_acces_gardee` ; il prouve le refus, par une autre garde (403) que « dernier Directeur » |
| Suppression | `views.py:1379` ; soi-même : 400 | `test_le_dernier_directeur_ne_sort_par_personne` (règle seule, joué) ; **pas d'essai par la route** |
| Comptes dormants | `sans_le_dernier_directeur` | `tests_ntsec25_dormant.py::test_command_garde_le_dernier_directeur` |
| Droit retiré au rôle | `apps/roles/serializers.py:198`, 409 | `tests_role_directeur_attribution.py::test_le_role_des_derniers_directeurs_garde_le_droit` |
| Suppression du rôle | refusée tant qu'il est porté, `apps/roles/views.py:224` | `apps/roles/tests.py:131` (règle générale) |
| Revue des accès | `apps/accessreview/services.py:78` | `test_campaigns.py:122-152` : compte protégé et dernier propriétaire ; **pas d'essai propre au dernier Directeur** |
| Groupes de l'annuaire, rôle par défaut d'une fonction | geste sans acteur : jamais | `test_un_administrateur_ou_un_automate_ne_retrograde_pas_un_directeur` (joué) |
| **`/admin/` de Django** | **aucune garde**, `authentication/admin.py:157` | **pas d'essai** (voir C2) |

### 4. Ce qu'un Administrateur peut faire au compte d'un Directeur

Le commit 76def9d694 n'ajoute qu'un essai, aucun code. Tout ce qui suit est refusé si le Directeur est le **compte protégé**, un super-administrateur ou le dernier propriétaire (`role_tiers.py:115`).

**Il peut :**

| Geste | Où |
|---|---|
| Débloquer le compte | `authentication/views_gestes_compte.py:36` (essai existant) |
| Réactiver un compte de Directeur désactivé | `authentication/serializers.py:545` : seule la désactivation est gardée |
| Forcer un changement de mot de passe à la prochaine connexion | `authentication/serializers.py:394` |
| Changer nom, téléphone, poste, fonction, responsable, calendrier | `authentication/serializers.py:367-386` ; le rôle reste |
| Changer la photo | `authentication/views.py:1235` |
| Lui ouvrir un accès d'urgence (double vérification exigée de l'Administrateur) | `apps/identity/views.py:321` ; le Directeur garde son rôle |
| Vider le **rôle** « Directeur » de ses autres droits | `apps/roles/serializers.py:144` (voir C1) |

**Il ne peut pas :**

| Geste | Refus |
|---|---|
| Réinitialiser le mot de passe | `authentication/services.py:204` |
| Changer l'adresse e-mail | `services.py:211` |
| Changer l'identifiant | `services.py:259` |
| Fermer ses appareils | `services.py:254` |
| Retirer la double vérification | `services.py:229` |
| Désactiver ou supprimer | `services.py:282` |
| Poser ou retirer une fin d'accès | `services.py:312` |
| Changer son rôle | `role_tiers.py:225` |
| Donner le rôle « Directeur » | `core/passe_outre.py::exiger_attribution`, appelé à `serializers.py:516` |
| Renvoyer, copier ou annuler son invitation | `authentication/views_invitations.py:63` |
| Autoriser une session de support sur son compte | `apps/adminops/impersonation_service.py:168` |

### 5. Corrections de CI : ok

- **c2416e4dbb**, `apps/parametres/views_envois.py` : schéma seulement. Mêmes droits, société prise du compte connecté.
- **335e229634**, `apps/ged/vues_demandes.py` : une échéance passée répond 409 au lieu de 400. Mêmes droits, même contrôle de lecture de la fiche.
- **1eb5e14a18, f16a3856c1**, `apps/taches/services/taches.py` : même changement de code de réponse. La tâche est toujours cherchée par `tache_du_compte`.
- **a979231685**, `apps/taches/services/rappels.py` : société lue sur la tâche, dans une requête déjà bornée à cette société. Équivalent.
- **8e54ebba4f**, `apps/sav/signalement_client.py:178` : code déplacé, même verrou, même fenêtre d'une heure, même société. Aucune route neuve.
- **52f92964d4**, `/mon-compte` : aucun droit nouveau. La liste ne sert qu'au lien d'une notification ; `acces.peut_ouvrir` ne la lit pas. Un compte du portail n'ouvre pas cette page : `authLoader` (`frontend/src/router/index.jsx:273-278`) le renvoie vers son portail.
- **7ec350ba84**, `apps/ventes/services.py:515` et `:533`, appelés par `apps/portail/public_views_dossier.py` :
  - Jeton : 32 octets aléatoires, lien ni fermé ni expiré, société active, client non anonymisé (`lien_dossier.py::resoudre`). Devis cherché dans la société et le client **du lien**. 10 gestes par minute.
  - Effet : une note au devis, une note au prospect, une notification. **Aucun statut, aucun chiffre, aucune signature.** Moins que l'acceptation publique, qui passe le devis en « accepté », et pareil que le refus public existant (`public/signature_views.py::proposal_decliner`).
  - Un devis accepté répond 409. Un lien de proposition avec code de lecture ferme la réponse ici (`selectors_portail.py:553`) : pas de contournement du code.
  - Même envoi refait : une seule note. Autres mots, même type : 409. Essais lus : `test_pt33_reponse_devis.py`.
- **Le reste de la plage** ne fait que resserrer : les comptes externes sont refusés dans `adminops`, `statuspage`, `installations/views/equipe.py`, `core/*`, `authentication/permissions.py`.

### 6. be0ec00d49, `core/test_runner.py` : ok

Essais seulement. La correction s'installe dans `setup_test_environment` du lanceur, que seul `TEST_RUNNER` désigne (`erp_agentique/settings/base.py:1915`).

## À CORRIGER APRÈS

### C1. Un Administrateur peut vider le rôle « Directeur » : `apps/roles/serializers.py:144` et `:198`

- Requête : `PATCH /api/django/roles/<Directeur>/` avec `{"permissions": ["passe_outre_directeur"]}`, par un Administrateur.
- Exécuté avec des comptes factices : le corps est **accepté**. Le Directeur passe de 148 droits à 1, du palier « admin » au palier « normal », et perd la gestion des rôles. Les gardes ne protègent que le code `passe_outre_directeur`.
- Effet : tous les Directeurs qui portent ce rôle perdent leurs accès d'un coup, compte protégé compris s'il le porte. Un super-administrateur ou un Administrateur doit les rendre.
- Existait déjà sur `origin/main` (mêmes gardes) : cette PR ne l'introduit pas et ne l'aggrave pas. Aucun essai trouvé.
- À joindre à la question au fondateur : un Administrateur peut-il modifier le rôle « Directeur » ?

### C2. `/admin/` peut fermer le dernier Directeur : `authentication/admin.py:157`

- État : un super-administrateur décoche « actif », ou change le rôle, du dernier Directeur d'une société. Rien ne l'arrête.
- Portée réduite : `/admin/` n'ouvre qu'aux super-administrateurs (`authentication/admin_login.py:123`), qui peuvent aussi réparer. Le fichier est identique sur `origin/main`.

## OPTIONNEL

- L'annuaire peut renommer l'identifiant d'un Directeur (`apps/identity/scim.py:286`), alors que l'adresse e-mail est gardée juste au-dessus. Déjà sur `origin/main`.
- Deux Directeurs qui se désactivent l'un l'autre au même instant : aucun verrou vu autour du comptage. Par lecture.
- Deux réponses identiques envoyées au même instant sur un devis peuvent laisser deux notes : le contrôle se fait sans verrou (`public_views_dossier.py::DossierReponseDevisView`). Aucun effet sur le devis.

## Non couvert

- Aucun essai avec base joué, aucune migration passée sur une vraie base, aucune durée de verrou mesurée.
- Écrans non essayés dans un navigateur.
- Hors de la plage `9e74285278..f34098ee3e`, je n'ai relu que ce que demandaient les six points.
