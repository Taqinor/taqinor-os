> **Correction de l'orchestrateur, 01/01/2027** : le point « partages publics GED, le jeton est rendu à tout rôle » de ce
> fichier est FAUX. `PartageGedSerializer.to_representation` retire `token` et `public_url` hors créateur, et
> `apps/ged/tests/test_adoc_partages_publics.py::test_jeton_masque` le prouve. Reste vrai : la liste répond à tout rôle
> (noms et échéances des partages visibles sans le droit Documents).

# Vérification dans le code : rôles, comptes et connexion (RC-01 à RC-07)

Lecture seule. Aucun serveur, aucune base, aucune commande git, aucun test lancé, aucun fichier produit modifié : **tout verdict vient de la lecture du code et des tests existants**, rien n'a été exécuté.
Chemins Python relatifs à `backend/django_core/`, chemins front relatifs à `frontend/src/`.

| Constat | Danger côté serveur ? | En une phrase |
|---|---|---|
| RC-01 (point B) | **CONFIRMÉ** | Le serveur accepte qu'on désactive son propre compte ; les sessions ne sont pas révoquées |
| RC-02 (point C) | **CONFIRMÉ en partie** | Les données principales sont refusées ; quelques lectures annexes répondent encore |
| RC-03 | RÉFUTÉ | Écran seulement |
| RC-04 | RÉFUTÉ | Écran seulement |
| RC-05 (point A) | RÉFUTÉ pour (a), (b), (c) | Le serveur refuse ; deux restes sans gain de droits |
| RC-06 | RÉFUTÉ | Écran seulement |
| RC-07 | RÉFUTÉ | Écran seulement, l'ancien mot de passe est exigé |
| Endpoints utilisateurs | RÉFUTÉ | `users_gerer` exigé en écriture ; l'écran ne le vérifie pas |

## A. RC-05 : le Commercial responsable et le rôle Directeur

La porte du viewset est large : `apps/roles/views.py:76`, `IsAdminOrResponsableTier`. Le Commercial responsable entre. Les refus viennent ensuite.

**(a) Modifier un rôle système : refusé.** `apps/roles/serializers.py:201-210`, 400 « Seul un administrateur peut modifier un rôle système. » dès que les permissions changent ; renommage refusé (:226-229).
- Test : `apps/roles/tests.py:317-324` (rôle système Administrateur : 400/403, rôle inchangé).

**(b) Modifier un rôle plus large que le sien : refusé.** `apps/roles/views.py:199` appelle `exiger_role_pas_plus_large` (`authentication/role_tiers.py:246-260`) : 403 `role_plus_large`, même pour un simple renommage.
- Test : `apps/roles/tests.py:351-411` (Commercial responsable : 403 à la création, à l'élargissement et au renommage ; base et journal inchangés).

**(c) Donner un rôle au-dessus du sien, à soi ou à un autre : refusé.**
- Permissions de son propre rôle : 403, `apps/roles/views.py:184-192` ; test `apps/roles/tests.py:343-349`.
- Droits sensibles (`roles_gerer`, prix d'achat, marge…) : 400, `apps/roles/serializers.py:150-167` ; tests `:298`, `:308`.
- Attribution à un compte : `authentication/serializers.py:454-500` et `authentication/views.py:1179-1192` ; tests `authentication/tests_asec2_rang_cible.py:153` et `:184`.
- Rôle Directeur : seul un Directeur le donne ; `apps/roles/tests_role_directeur_attribution.py:105-130`.

**Deux restes, par lecture, sans test trouvé** (aucun gain de droits pour lui) :
- La garde (b) juge le résultat demandé, pas le rôle d'origine. Un Commercial responsable peut donc *réduire* un rôle personnalisé plus large que le sien, en n'enlevant que des droits non sensibles : les porteurs de ce rôle perdent des accès. Trancherait : `PATCH /api/django/roles/<rôle personnalisé plus large>/` avec un sous-ensemble de ses permissions.
- `perform_destroy` (`apps/roles/views.py:221-230`) refuse les rôles système et les rôles attribués, mais ne compare pas le rang : il peut supprimer un rôle personnalisé plus large, non attribué.

À l'écran, les cases et le bouton restent actifs : seul le nom est verrouillé pour un rôle système (`pages/admin/RolesManagement.jsx:597-600`).

## B. RC-01 : « Désactiver » en un clic

**Qui peut le faire.** Directeur, Administrateur et Commercial responsable (palier responsable ou admin, plus `users_gerer`), sur les comptes de leur société dont le rang n'est pas supérieur et dont le rôle ne porte aucun droit qu'ils n'ont pas.

**Soi-même : accepté.** C'est le danger réel.
- `authentication/role_tiers.py:128-130` : agir sur soi est toujours permis. `authentication/services.py:184-190` et `:237-250` : aucune règle « pas soi-même ».
- Prouvé pour un Directeur : `authentication/tests_asec2_rang_cible.py:467-476`, l'auto-désactivation répond 200 dès qu'un autre Directeur compte. Pour un Administrateur ou un Commercial responsable, même chemin par lecture, sans test trouvé.
- La suppression de soi, elle, est refusée (400, `authentication/views.py:1363`) : les deux gestes ne suivent pas la même règle.
- La personne ne peut pas se réactiver : il faut un autre compte habilité.

**Ce que le serveur refuse.**

| Cible | Réponse | Preuve |
|---|---|---|
| Dernier Directeur actif | 409 `dernier_directeur` | `role_tiers.py:175` ; test `tests_asec2_rang_cible.py:467-476` |
| Directeur, par un non-Directeur | 403 `role_directeur` | `services.py:227-234` ; test `:421` |
| Compte protégé | 403 | `services.py:237-250` ; test `:96` |
| Dernier administrateur de la société | 403 | `services.py:237-250` ; lecture |
| Rang supérieur | 403 `rang_cible` | `role_tiers.py:136` ; `tests_asec10_users_gerer.py:71-81` |
| Même rang, droits que l'acteur n'a pas | 403 `role_plus_large` | `role_tiers.py:140` ; lecture |
| Autre société | 404 | test `:478` |

**À l'écran** (`pages/admin/UsersManagement.jsx`) : `setActive` (:396-403) envoie la modification sans question. « Désactiver » n'exclut pas son propre compte (:472-476), alors que « Supprimer » le fait (:477) et que la désactivation en lot aussi (:501-518).

**Sessions et jetons de la personne désactivée.**
- Accès coupé à la requête suivante : `authentication/cookie_auth.py:129-130` (401 « Compte desactive. »).
- Assistant, OCR et voix coupés aussi : leurs trois routeurs exigent `exiger_compte_interne`, qui relit `/auth/me/` (`backend/fastapi_ia/app/core/security.py:161-181`). Flux d'agenda ICS : compte actif contrôlé (`apps/reporting/calendar.py:540`).
- **Sessions non révoquées.** `revoke_user_sessions` (`authentication/selectors.py:81`) n'est appelé que par le SCIM, la commande des comptes dormants et la réinitialisation du mot de passe (`services.py:277`). Ni `UserSerializer.update` (`serializers.py:675-696`) ni `perform_update` (`views.py:1203-1225`) ne l'appellent, et `_rafraichir` (`views.py:523-603`) ne regarde pas si le compte est actif.
- Conséquence : si le compte est réactivé pendant la vie du jeton de renouvellement (7 jours, `erp_agentique/settings/base.py:1142-1143`), les anciennes sessions, y compris sur un téléphone perdu, peuvent reprendre sans nouvelle connexion. Trancherait : désactiver, `POST /api/django/token/refresh/` avec l'ancien jeton, réactiver, puis `GET /api/django/auth/me/`.

## C. RC-02 : deux permissions, dix applications

**La tuile ne dépend pas des permissions de lecture.** Une application paraît si son module est actif et si au moins une entrée de son menu est visible (`lib/apps/useInstalledApps.js:111-151`). Une entrée sans permission déclarée n'est jugée que sur le palier (`router/moduleGating.js:86-108`) : ouverte aux trois paliers, elle ouvre la tuile à tous. Exemples : `features/sav/module.config.jsx:106-114`, `features/ventes/module.config.jsx:135` et `:140`, `features/installations/module.config.jsx:113`, `features/ged/module.config.jsx:72`.
Les droits `app_…_voir` ne font que restreindre ; sans aucun d'eux, tout est montré (`apps/roles/permissions_registre.py:6-35`, `:52-66`, qui précise que ce n'est pas une frontière de sécurité).

**Derrière les tuiles, pour un rôle « Stock Voir + CRM Voir » :**

| Application | Données principales | Preuve |
|---|---|---|
| Ventes : devis, factures, avoirs, paiements, remises | Refusées (403) | `ventes/views/devis.py:435,463-465` ; `facturation/views/facture.py:198` ; `remise_encaissement.py:78-80` ; tests `tests_asec11_responsable_module.py:137-148` et, sur d'autres rôles sans droit Ventes, `test_devis_matrice_permissions.py:359-372` |
| Après-vente : tickets, équipements | Refusées | `sav/views.py:424-430`, `:1066-1072` |
| Chantiers | Refusées | `installations/views/installation.py:364-394` (`LectureDuModule`) ; test `tests_asec11_responsable_module.py:337-369` |
| Documents : fichiers, versions, recherche, signatures | Refusées | `ged/views.py:458-489` |
| Analyse : rapports, tableaux de bord | Refusées | `IsResponsableOrAdmin` et `lecture_source` |
| Recherche globale | Filtrée par droit | `reporting/search.py:465-481` |
| Carte | Clients et chantiers filtrés par droit | `reporting/geo.py:110-120` |
| Tiers | Répond, mais bornée aux droits CRM et Stock que ce rôle a ; téléphone, e-mail et RIB retirés sans le droit | `tiers/views.py:29-71`, `tiers/serializers.py:84-99` |
| Stock, CRM | Répond, légitime | droits détenus |

**Ce qui répond encore sans droit du module** (même société seulement, selon la portée du rôle) :

1. **Liens publics de documents, le plus sérieux.** `PartageGedViewSet` (`ged/views.py:2734-2753`) se lit avec `IsAnyRole`, et la réponse contient le `token` et l'adresse publique (`ged/serializers.py:720`, `:773-775`). Un compte interne sans droit Documents, refusé sur la fiche du document, peut lire la liste des partages puis ouvrir le fichier par son lien (`public_partage`, `:4703`).
   Limites : seulement les documents ayant un partage actif ; mot de passe toujours exigé s'il existe ; coffres, listes d'accès, et montants de vente ou données clients restent filtrés (`ged/selectors.py:128-198`).
   Trancherait : `GET /api/django/ged/partages/` avec ce rôle.
2. **Économie d'un devis.** `GET /api/django/ventes/devis/<id>/economie/`, `economie-ci/`, `economie-pompage/` : `IsAnyRole` (`ventes/views/economie.py:49-50`, `economie_ci.py:33-34`, `economie_pompage.py:68`), alors que la fiche du devis répond 403. La réponse contient l'investissement TTC du client, les gains et, pour `economie-ci`, des données internes (comparaison avec l'offre d'un concurrent, alertes). **Ni prix d'achat ni marge**, d'après le code lu (`economie.py:60-61`, `economie_ci.py:1808`) ; le contenu interne du bloc pompage n'a pas été lu en entier. L'écart est figé par un test, `test_devis_matrice_permissions.py:60-67`, sur une justification (« même périmètre que la lecture d'un devis ») devenue fausse. Trancherait : `GET …/devis/<id>/economie-ci/` avec ce rôle.
3. **Noms de clients sous contrat de maintenance.** `reporting/calendar.py:237` et `:333-349` : l'agenda liste tous les contrats actifs de la société avec le nom du client, sans droit SAV ni portée. Trancherait : `GET` de l'agenda avec `?types=visite_maintenance`.
4. **Approbations en attente.** `reporting/approbations.py:321-377` : tout compte interne lit les libellés (noms de documents, références de réquisitions). Le montant d'achat est masqué (:360-363). Décider reste contrôlé, mais une demande documentaire **sans approbateur désigné** peut être tranchée par tout compte interne autre que le demandeur : `decider_approbation` n'exige que `IsAnyRole` (:518) et `_assert_peut_decider` (`ged/services.py:1857-1868`) renvoie alors à « tout décideur autorisé par la vue ». Trancherait : `POST` de la décision par ce rôle sur une telle demande.
5. **Structure de la GED** : noms d'armoires et de dossiers (`ged/views.py:229-232`, `:256-260`), étiquettes, règles. Pas le contenu des documents.

## Endpoints utilisateurs et `users_gerer`

- Lecture : palier responsable ou admin, sans `users_gerer`. Écriture : palier **et** `users_gerer` **et** règle de rang (`authentication/views.py:1071-1096`, `:1113-1123`). Création par `RegisterView` : administrateur seul (:714).
- Tests : `authentication/tests_asec10_users_gerer.py:56-69` (POST, PATCH, DELETE sans le droit : 403 `droit_manquant`), `:101-147` (Admin Ventes : 403 en écriture, 200 en lecture).
- `UsersManagement.jsx` ne vérifie pas ce droit : l'écran propose des boutons que le serveur refuse. C'est la cause de RC-10.

## RC-03, RC-04, RC-06, RC-07 : écran seulement

- **RC-03** : les droits sans libellé tombent dans « Autres » avec leur code brut (`pages/admin/RolesManagement.jsx:191-206`).
- **RC-04** : aucune fonction de copie trouvée dans cet écran. Une copie passerait par la création de rôle, déjà gardée (`apps/roles/views.py:154-156`).
- **RC-06** : mot de passe, sessions et double authentification sont ouverts à tout compte connecté, chacun pour soi (`authentication/views.py:2041`, `:2064`, `:2096`). Seul l'accès à l'écran manque.
- **RC-07** : la page exige une connexion (`router/index.jsx:255-257`, `:523`). Le serveur demande le mot de passe actuel (`authentication/views.py:2114`) et ferme les autres sessions (:2157-2166). Aucun lien interne trouvé vers `/mot-de-passe`.

## Non couvert

- Rien n'a été exécuté : les appels « trancherait » ci-dessus restent à faire sur un environnement de test.
- Gardes de l'outillage : lecture ouverte à tout rôle interne (`outillage/views.py:83`, `:213`, `:246`), contenu renvoyé non lu.
- Autres actions de devis ouvertes à tout rôle interne (aperçus d'étude, documents annexes, cadence, calepinage) : garde relevée, réponses non lues.
- Réponses de l'assistant pour ce rôle, clés d'API d'un compte désactivé, entrées du tableau de bord : non lues.

## Remarques facultatives

- Le commentaire `ged/views.py:106-108` (« la lecture GED reste ouverte à tout rôle interne ») ne correspond plus aux documents, désormais gardés.
- `verifier_doublon` (`tiers/views.py:131-160`) répond par ICE ou e-mail exact sans la borne de la liste : nom et type du tiers seulement.

## Conclusion

**Réellement dangereux**
- RC-01 : auto-désactivation acceptée en un clic ; sessions non révoquées à la désactivation.
- RC-02, pour les lectures qui répondent sans droit du module : liens publics de documents d'abord, puis économie d'un devis, noms des clients sous contrat, approbations.

**Seulement l'écran**
- RC-03, RC-04, RC-05, RC-06, RC-07.
- RC-02 pour les données principales des dix tuiles.
- Absence de contrôle `users_gerer` dans la page Utilisateurs.

**Non tranché**
- Réduction ou suppression, par un Commercial responsable, d'un rôle personnalisé plus large que le sien.
- Reprise effective d'une ancienne session après réactivation.
- Décision d'une demande documentaire sans approbateur par un rôle sans droit Documents.
- Outillage, assistant et tableau de bord pour un rôle à deux droits.
