# Inventaire du module « Rôles et connexion » (01/01/2027)

Lu dans le code. Rien n'a été joué à l'écran, aucun test n'a été lancé.
Chemins : `F/` = `frontend/src/`, `B/` = `backend/django_core/`.
`authentication` est dans `B/authentication/` (pas sous `apps/`), les rôles dans `B/apps/roles/`.

## Écrans

Colonne « tél. » : « oui » veut dire qu'un code d'adaptation (classes `sm:`, `max-w`, `useIsMobile`, `ResponsiveDialog`) a été vu. Ce n'est pas un essai sur téléphone.

| Nom | Route | Fichier | Ce qu'on peut faire | États gérés | Tél. | Test |
|---|---|---|---|---|---|---|
| Connexion | `/login` | `F/pages/Login.jsx` | identifiant, mot de passe (voir/cacher), code 2FA ou code de secours, bannière de société, retour `?next=` sûr | envoi en cours ; erreur du serveur ou réseau. Compte verrouillé = même message que mot de passe faux (voulu, ASEC14) | oui | oui |
| Créer une société (fermé par défaut) | `/register` | `F/pages/RegisterCompany.jsx` | société, identifiant, e-mail, mot de passe | erreurs par champ, « inscriptions fermées » (404) | oui | oui |
| Changer le mot de passe (forcé ou volontaire) | `/mot-de-passe` | `F/features/portail/PortailMotDePasse.jsx` | actuel, nouveau, confirmation | non identiques, refus serveur, envoi | oui | oui |
| Même écran pour les 3 portails | `/portail/{client,fournisseur,partenaire}/mot-de-passe` | idem | idem | idem | oui | oui |
| Invitation portail (voisin du module) | `/portail/invitation/accepter` | `F/features/portail/PortailInvitationAccepter.jsx` | choisir son mot de passe avec un lien | refus de politique, lien mort | non lu | non vérifié |
| Sécurité du compte (2FA, sessions, mot de passe) | `/parametres`, onglet « Sécurité du compte » | `F/pages/parametres/SecuriteCompteSection.jsx` | activer/couper la 2FA (QR, codes de secours), lister et fermer ses sessions, changer son mot de passe | chargement, erreur, aucune session | oui | **aucun test trouvé** |
| Liste des utilisateurs | `/admin/users` | `F/pages/admin/UsersManagement.jsx` | liste, recherche, export, activer/désactiver en lot, supprimer | chargement, erreur avec « réessayer », vide, compte avec traces (409 → désactiver), places de licence | oui | oui |
| Nouvel utilisateur | `/admin/users` | idem | prénom, nom, identifiant, e-mail, téléphone, mot de passe, fonction, rôle, superviseur, « changer à la 1re connexion » | erreurs du serveur | oui | oui |
| Modifier un utilisateur | `/admin/users` (fenêtre) | idem | photo (2 Mo), e-mail, téléphone, poste, fonction, rôle, actif, nouveau mot de passe | erreurs | oui (feuille en bas) | oui |
| Liste des rôles | `/admin/roles` | `F/pages/admin/RolesManagement.jsx` | liste, recherche, export, voir les porteurs, supprimer (rôle personnalisé), réaffecter puis supprimer | chargement, erreur avec « réessayer », vide | partiel : le tableau reste un tableau (`hideMobileCards`) | oui (2) |
| Éditeur de rôle | `/admin/roles` | idem | nom, cases par groupe, « tout cocher », préréglage « Lecture seule », « Applications visibles » | nom requis, au moins un droit, doublon | oui | oui |
| Organisation (organigramme, fonctions, départements) | `/parametres`, onglet « Équipe » | `F/pages/parametres/EquipeSection.jsx` | arbre (liste sur téléphone), créer département/équipe/fonction, changer fonction et rôle d'une personne, liste « à compléter » | squelette, erreur, organisation vide | oui | oui (`EquipeTerrainSection.test.jsx`) |
| Politique de mot de passe et verrou | `/parametres`, onglet « Avancé » | `F/pages/parametres/AvanceSection.jsx` | longueur, complexité, expiration, verrouillage | non détaillé | oui | oui |
| Sécurité & Identité | `/admin/securite-identite` (admin) | `F/pages/admin/SecuriteIdentitePage.jsx` | règles réseau/IP, appareils de confiance, posture, accès d'urgence, comptes de service, bannière | chargement, vide, lecture échouée | oui | oui |
| Gouvernance des accès | `/admin/gouvernance-acces` (admin) | `F/pages/admin/GouvernanceAccesPage.jsx` | campagnes de revue, règles de séparation des tâches, revue des accès (+ CSV) | vide, lecture échouée | oui | oui |
| Console des sociétés | `/admin/tenants` (hors menu) | `F/pages/admin/TenantsConsole.jsx` | sociétés, statut, notes, création, demandes d'inscription, licences | erreurs | non vu | oui |
| Accès support (demande / consentement) | `/admin/impersonation/demander`, `/admin/impersonation` | `F/pages/admin/ImpersonationWizard.jsx`, `ImpersonationConsentement.jsx` | demander, accepter | non détaillé | non vu | oui |
| Assistant de démo | `/admin/demo/nouveau` | `F/features/admin/DemoWizard.jsx` | créer une démo | non lu | non lu | oui |

## Rôles et droits

- **16 rôles livrés** (`B/apps/roles/permissions_registre.py::CANONICAL_SYSTEM_ROLES`), avec leur nombre de droits et leur palier de menu :
  - Directeur 148 (admin), Administrateur 145 (admin) ;
  - Responsable 92, Commercial responsable 62, Technicien responsable 57, Admin Ventes 30, Admin RH 14 (responsable) ;
  - Commercial 41, Technicien 34, Viewer 19, Utilisateur 12, Magasinier 6, Commercial terrain 5 (normal) ;
  - Portail client, Portail fournisseur, Portail partenaire : 1 droit chacun (comptes externes).
- **151 codes de droit** (`ALL_PERMISSIONS`), plus les codes `app_<clé>_voir` acceptés par leur forme (ils cachent des applications, ils ne donnent rien).
- **Groupement côté serveur** (`PERMISSION_MODULE`) : par module (stock 13, sav 10, ventes 9, btp 8, crm 6, installations 6, scm 6, …) ; 27 codes sans module.
- **Groupement à l'écran** (`RolesManagement.jsx::PERMISSION_GROUPS`) : environ 17 groupes nommés qui couvrent 59 codes. **Les 92 autres tombent dans « Autres », avec le code brut comme libellé** (`buildGroups`). Les codes d'un module éteint sont masqués (`F/features/admin/permissionModules.js::filtrerCodesAffichables`), donc une société en voit moins.
- **Palier de menu** (`B/authentication/role_tiers.py`) : `roles_gerer` → admin ; `users_voir` → responsable ; sinon selon le nom, sinon normal.
- **Portée des données** : codes `records_scope_soi / equipe / sous_arbre`. Périmètre de délégation `rh` ou `ventes` pour Admin RH et Admin Ventes (`PERIMETRE_CHOICES`). `Role.entites_visibles` limite les entités.
- **Éditer un rôle** : `B/apps/roles/views.py::RoleViewSet` (paliers admin et responsable). Garde-fous dans `serializers.py::RoleSerializer.validate_permissions` et `validate` :
  - seul un admin ajoute ou retire un droit « élevé », change le périmètre, ou modifie un rôle système ;
  - personne ne renomme un rôle système ; certains droits sont interdits à certains rôles (`CODES_NON_OCTROYABLES`) ;
  - un non-admin ne change pas les droits de son propre rôle, et ne crée pas un rôle plus large que le sien ;
  - il reste toujours un Directeur avec le droit de passe-outre ;
  - suppression refusée pour un rôle système ou porté par quelqu'un.
- **Qui agit sur qui** (`role_tiers.py::peut_gerer`) : rang superuser > admin > responsable > normal. On agit sur un rang égal ou inférieur, sur soi toujours ; le propriétaire protégé et le dernier propriétaire ne sont modifiables que par eux-mêmes. Un non-admin ne gère pas un compte qui a des droits qu'il n'a pas.
- **Écritures sur les comptes** : admin, ou droit `users_gerer` (`PeutGererComptes`). Admin Ventes lit la liste mais n'écrit pas.
- **Journal** : les changements de rôle et de compte vont dans `SettingsAuditLog`.

## Connexion et compte

- **Se connecter** : `POST /api/django/token/` (`B/authentication/views.py::CustomTokenObtainPairView`). Identifiant + mot de passe, puis code 2FA si activée. Jetons dans des cookies httpOnly, renouvelés avec liste noire.
- **Limite de débit** : 5 essais par minute et par IP (`throttles.py::LoginRateThrottle`).
- **Verrou** (`password_policy.py::register_failed_login`, `is_locked`) : plancher plateforme de 10 échecs de suite → 15 min sur le couple (compte, IP) ; verrou de société en option → tout le compte.
- **2FA** (TOTP, au choix de chacun) : `auth/2fa/status|setup|enable|disable` ; 8 codes de secours montrés une fois ; couper demande un code ou le mot de passe, 5 fois par heure.
- **Sessions** : `auth/sessions/` et `…/<id>/revoke/` (les siennes seulement). Durée maximale, inactivité et nombre simultané réglables par société (`session_policy.py` ; 0 = désactivé).
- **Autres** : SSO obligatoire possible, appareil de confiance, détection de voyage impossible, écriture au journal de chaque connexion.
- **Règles de mot de passe** (`password_policy.py`) : 8 caractères par défaut ; complexité et expiration désactivées par défaut.
- **Changer le sien** : `auth/change-password/` (actuel exigé, autres sessions fermées, avis de sécurité).
- **Mot de passe à changer** : le serveur refuse tout sauf profil, déconnexion et changement (`permissions.py::exiger_mot_de_passe_change_hors_sortie`) ; le routeur envoie sur `/mot-de-passe`.
- **Récupérer l'accès** : **aucun « mot de passe oublié » en libre-service trouvé**. Un gérant réinitialise (`services.py::reinitialiser_mot_de_passe` : politique, sessions fermées, changement forcé, avis, journal). Le mot de passe d'un Directeur n'est réinitialisé que par un Directeur ou par lui-même. Pour le propriétaire : commande serveur `recover_owner`.
- **Nouveau compte** : créé par un gérant (`POST /users/`), qui tape le mot de passe. Aucun envoi d'invitation vu pour un compte interne. Les invitations par lien existent côté portail. L'inscription d'une société est fermée sauf `TENANT_SIGNUP_ENABLED`.

## Serveur

### Modèles (8)

- `Company` : la société (statut actif/suspendu/fermeture, plan, pays…).
- `CustomUser` : le compte (rôle, fonction, superviseur, 2FA, verrou, langue, portée interne/portail…).
- `UserSession` : une session ouverte, révocable.
- `AppartenanceSociete` : un compte dans une autre société, avec un rôle.
- `Role` : nom, droits, système ou non, périmètre, entités visibles.
- `Departement`, `Poste` (« Fonction », porte un rôle par défaut), `EquipeOrg`.

### Points d'entrée, tous sous `/api/django/`

| Point d'entrée | Qui peut appeler |
|---|---|
| `token/`, `token/refresh/`, `token/verify/` | public (jeton ou identifiants exigés) |
| `auth/token/refresh/` | public, par cookie, limité en débit |
| `register/` | admin ; 3/h ; l'écran Utilisateurs ne s'en sert pas |
| `auth/register-company/` | public mais fermé (404) sauf réglage ; 3/h |
| `auth/me/`, `auth/mobile-home-route/`, `auth/me/langue/`, `auth/me/calendrier-hegirien/`, `auth/logout/` | connecté |
| `auth/me/telephone/` | connecté interne |
| `auth/switch-company/` | connecté, membre de la société visée |
| `auth/2fa/status/`, `setup/`, `enable/`, `disable/` | connecté |
| `auth/sessions/`, `auth/sessions/<id>/revoke/` | connecté (les siennes) |
| `auth/change-password/` | connecté ; 5/h |
| `auth/console/tenants/` (liste), `<id>/statut/`, `<id>/note/`, `creer/` | superuser |
| `auth/demo-wizard/`, `auth/demo-wizard/statut/` | superuser |
| `companies/` (+ `reset-demo`, `demo-kit`, export xlsx du kit) | personnel plateforme ou sa propre société ; créer/supprimer : opérateur plateforme |
| `users/` lecture | paliers admin et responsable |
| `users/` écriture, `<id>/avatar/`, `<id>/reinitialiser-mot-de-passe/` | idem + admin ou `users_gerer` + garde de rang |
| `users/avatar-image/?key=` | tout connecté |
| `roles/` et `roles/permissions-disponibles/` | paliers admin et responsable |
| `roles/permission-catalog/`, `roles/revue-acces/` | admin |
| `roles/organisation/` | tout compte interne |
| `roles/departements/`, `postes/`, `equipes/` | lecture : interne ; écriture : admin |

Voisins (apps `identity` et `accessreview`) : réservés à l'admin, sauf la bannière de connexion (publique) et les appareils de confiance (les siens).
Règle générale : `docs/rbac-conventions.md` (connecté par défaut, matrice testée `B/core/rbac_matrix.py`, chaque `@action` déclare son droit).

## Tâches ouvertes et décisions

`docs/plans/PLAN_AUDIT_SECURITE.md` : **1 tâche ouverte, 165 faites.**

- ADCG32 `[BLOCKED: geste de Reda]` : poser les réglages de la sauvegarde hors hébergeur. Ne touche ni les rôles ni la connexion.

Décisions du fondateur (`docs/claude-memory/asec-decisions-fondateur.md`) :

- ASEC4 : verrou par compte+IP (10 échecs → 15 min, superuser compris) ; le verrou de société, optionnel, bloque tout le compte.
- ASEC14 : compte verrouillé = même réponse qu'un mot de passe faux, l'essai est compté.
- ASEC11 : Commercial et Technicien gardent le report au calendrier ; rapports enregistrés, tableau de bord et alertes restent aux paliers admin/responsable ; devis → chantier ouvert aux ventes.
- ASEC10 : Admin Ventes lit les comptes mais n'a pas `users_gerer` ; Commercial responsable, Technicien responsable et Responsable l'ont.
- ASEC48 (10/10/2026) : réglages de production durcis et adresse d'administration Django privée.
- D-ASEC-50 (24/10/2026) : Responsable reçoit l'export SAV, l'export chantiers et la suppression ventes.
- 19/11/2026 : « Commercial responsable » voit tous les dossiers de la société ; ces réglages se font dans le code, pas en décochant en production.

## Les 3 tâches les plus probables

Lu dans le code, **pas joué à l'écran**.

### 1. Ajouter une personne et lui donner un rôle
1. Ouvrir Paramètres → Utilisateurs (`/admin/users`).
2. Ouvrir le formulaire de création.
3. Saisir prénom, nom, identifiant, e-mail, téléphone, mot de passe inventé par l'admin.
4. Choisir la fonction (obligatoire si des fonctions existent ; elle propose le rôle).
5. Vérifier le rôle, le superviseur, l'interrupteur « changer à la 1re connexion » (éteint par défaut).
6. Enregistrer.
7. Transmettre soi-même les identifiants (aucun envoi vu).

Environ 7 gestes et jusqu'à 10 champs.

### 2. Changer ce qu'un rôle a le droit de faire
1. Ouvrir `/admin/roles`.
2. « Modifier » sur le rôle.
3. Trouver la case parmi les groupes (92 codes bruts dans « Autres »).
4. Enregistrer.

4 gestes. Pour un rôle système : admin seulement, et le changement est effacé au déploiement suivant (voir plus bas).

### 3. Quelqu'un a oublié son mot de passe
1. La personne ne peut rien faire depuis `/login` ; elle prévient un gérant.
2. Le gérant ouvre `/admin/users`, trouve la personne, « Modifier ».
3. Il saisit un nouveau mot de passe deux fois, enregistre.
4. Il le transmet à la personne.
5. La personne se connecte.
6. Elle est envoyée sur `/mot-de-passe` : provisoire, nouveau, confirmation.

6 étapes, 2 personnes. Si le verrou de société est posé, la réinitialisation ne le lève pas : `reinitialiser_mot_de_passe` ne touche pas `locked_until`, il faut attendre la fin du délai. Si le dernier propriétaire est bloqué : commande serveur.

## Incohérences vues

Faits à vérifier, pas des failles confirmées.

1. **La sécurité du compte n'est pas atteignable pour les rôles « normal » dans l'interface.** L'onglet est dans `/parametres`, réservé aux paliers responsable/admin (`F/features/parametres/module.config.jsx`, `F/router/index.jsx::roleLoader`). Commercial, Commercial terrain, Technicien, Magasinier, Viewer et Utilisateur sont « normal ». Le serveur leur ouvre pourtant la 2FA et les sessions. `/mot-de-passe` leur est permis, mais aucun lien vers lui n'a été trouvé.
2. **Modifications d'un rôle système effacées au déploiement.** L'écran laisse un admin cocher/décocher (droits et « Applications visibles »). `B/apps/roles/management/commands/init_roles.py` remet la liste du code, et `scripts/auto-deploy.sh` le lance à chaque déploiement. Une trace est écrite au journal ; aucun avertissement vu dans `RolesManagement.jsx`.
3. **Pas de « mot de passe oublié »** pour les comptes internes (`Login.jsx`, `authentication/urls.py`, `erp_agentique/urls.py`).
4. **92 droits sur 151 sans libellé ni groupe** dans l'éditeur (`RolesManagement.jsx::PERMISSION_GROUPS`).
5. **Boutons d'écriture montrés sans le droit** : `UsersManagement.jsx` ne vérifie pas `users_gerer` (aucune occurrence dans le fichier). Un Admin Ventes recevrait un refus 403 à l'enregistrement.
6. **Le rôle d'une personne se change à deux endroits** : `UsersManagement.jsx` (fenêtre Modifier) et `EquipeSection.jsx::PersonneDialog`. La fonction pose aussi un rôle par défaut (`PosteDialog`).
7. **Poste en double** : la fenêtre Modifier a « Poste » (texte libre) et « Fonction » (liste) ; changer l'intitulé d'une fonction réécrit le texte (`views_organisation.py::PosteViewSet`).
8. **Photo de profil** : `views.py::UserViewSet.avatar_image` demande seulement d'être connecté et vérifie le préfixe de la clé ; aucun contrôle de société n'y est visible (`avatars.py` non lu).
9. **Enregistrement en deux temps** : à la modification, le mot de passe est réinitialisé avant le reste ; si la suite échoue, le mot de passe a déjà changé (`UsersManagement.jsx`).
10. **« Au moins un droit »** est exigé à l'écran ; côté serveur le champ `permissions` est facultatif (`serializers.py::RoleSerializer`).
11. **Accès d'urgence** : l'écran demande un « ID utilisateur » à taper à la main (`SecuriteIdentitePage.jsx`).
12. **Appareils de confiance** : le serveur les ouvre à chacun pour les siens, mais l'écran est sous `/admin/securite-identite` (admin).
13. **Après inscription**, la redirection `/login?inscription=ok` n'affiche rien de particulier (`Login.jsx` ne lit pas ce paramètre).
14. `docs/CODEMAP.md` annonce 1 modèle pour `roles` ; il y en a 4.

Point rassurant : la garde `B/apps/roles/tests_asec20_codes_appliques.py` vérifie que chaque droit d'écriture du catalogue est consommé par le serveur, avec 5 exemptions motivées (lue, non lancée).

## Non lu

- Le corps de la plupart des tests, et aucun test lancé.
- `authentication` : `serializers.py` et `views.py` en entier, `cookie_auth.py`, `device.py`, `services.py` (hors réinitialisation), `avatars.py`, `admin_login.py`, vues console/démo/téléphone, migrations.
- `apps/identity` (SSO, SCIM, anomalies) et `apps/accessreview` : routes et permissions seulement.
- Écrans console, accès support, démo, invitation portail et comptes portail côté admin : survolés.
- `F/hooks/useHasPermission.js`, `authSlice.js`, `PreferencesPanel.jsx` en entier.
- Rien de vérifié à l'écran, ni sur téléphone, ni en production (usage réel des rôles : voir `usage-prod.md`, non relu).
