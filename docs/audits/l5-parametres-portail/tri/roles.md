# Tri des tâches : module Rôles et connexion

Sources : synthèse (R), constats de l'étape 0 (RC), `etape0/verification-code-roles.md`, inventaire, plans ouverts (`docs/plans/`, `docs/ERROR_PLAN.md`).
Classes : celles de `.claude/skills/go-deep/L5.md` § 3. Seules B, C et D vont à des agents.
Notre lecture, comme pour Paramètres : une exigence retenue et non tenue est classée D.
**Toutes les lignes de ce module vont à une voie opus, et passent la critique finale avant la fusion.**
La colonne « serveur » dit « réel côté serveur » ou « écran seulement », avec sa preuve. « Tenu » veut dire : un test de ce nom existe. Nous avons lu les noms, nous n'avons pas lancé les tests.
Les points NON TRANCHÉS ont pour première étape l'appel qui les tranche, sur une pile locale, jamais en production.
Abréviations : `F/` = `frontend/src/` ; `B/` = `backend/django_core/` ; `auth/` = `B/authentication/`. TP-nn = `tri/parametres.md`.

## Tableau

| id | travail | source | fait quand | fichiers probables | taille | classe | lot | serveur |
|---|---|---|---|---|---|---|---|---|
| TR-01 | Désactiver son propre compte est refusé par le serveur, avec la raison | RC-01, R-74 | `PATCH users/<soi>/` avec `is_active: false` répond un refus clair, pour tous les rôles ; un test le prouve | `auth/role_tiers.py`, `auth/services.py`, `auth/tests_asec2_rang_cible.py` | S | D | 1 | réel côté serveur : accepté aujourd'hui, `auth/role_tiers.py:128-130`, `auth/services.py:184-190`, `:237-250`. Dépend de la décision 1 |
| TR-02 | Désactiver un compte ferme ses séances dans le même geste | RC-01, R-37 | après la désactivation, toutes ses lignes de séance sont fermées et son jeton est refusé | `auth/serializers.py`, `auth/views.py`, `auth/selectors.py` | S | D | 1 | réel côté serveur : `revoke_user_sessions` (`auth/selectors.py:81`) n'est pas appelé par `auth/serializers.py:675-696` ni `auth/views.py:1203-1225` |
| TR-03 | Savoir si une ancienne séance se rouvre après une réactivation | NON TRANCHÉ 2 | étape 1, l'appel : désactiver, `POST /api/django/token/refresh/` avec l'ancien jeton, réactiver, `GET /api/django/auth/me/` ; un test garde le résultat | `auth/` (tests) | S | C | 1 | non tranché ; durée du jeton 7 jours, `erp_agentique/settings/base.py:1143` ; `_rafraichir` (`auth/views.py:523-603`) ne regarde pas si le compte est actif |
| TR-04 | Désactiver demande d'abord, en nommant la personne et l'effet | RC-01, R-36, R-39 | un premier clic n'écrit rien ; le panneau nomme la personne, ses appareils, ses dossiers ; un message confirme | `F/pages/admin/UsersManagement.jsx` | M | D | 1 | écran seulement (la confirmation) ; l'effet est aux lignes TR-01 et TR-02 |
| TR-05 | Sa propre ligne n'offre ni désactiver ni supprimer | RC-01 | la ligne « Vous » n'a pas de menu de coupure | `F/pages/admin/UsersManagement.jsx` | S | D | 1 | écran seulement ; l'auto-suppression est déjà refusée, `auth/views.py:1363` |
| TR-06 | Avant de couper, l'écran compte les dossiers ouverts et propose à qui les confier | R-36 | un technicien avec 3 interventions et 2 tickets : les 5 s'affichent et changent de main | `auth/services.py`, `selectors.py` et `services.py` de crm, ventes, sav, installations | L | D | 1 | rien n'existe ; passer par les services de chaque application |
| TR-07 | Savoir si une clé d'accès d'un compte désactivé répond encore, puis la couper | NON TRANCHÉ 4, R-37, R-38 | étape 1, l'appel avec la clé d'un compte désactivé ; puis un test ; l'écran dit le sort de chaque clé | `B/apps/publicapi/models.py`, `auth/services.py` | M | C | 1 | non tranché : aucun appel fait |
| TR-08 | Un jeton de Tâches émis avant le dernier changement de mot de passe est refusé | ATCH64 (ouverte) | voir la tâche | `docs/plans/PLAN_TACHES.md:431` | M | D | 1 | tâche déjà ouverte, non recopiée ; à faire avec TR-02 pour tenir R-37 |
| TR-09 | Savoir si une photo de profil d'une autre société s'ouvre | inventaire, incohérence 8 | étape 1, l'appel : société B lit `avatar_image?key=` d'une clé de la société A ; attendu 404 ; un test | `auth/views.py`, `auth/avatars.py` | S | C | 1 | non tranché par un appel ; à la lecture, `auth/views.py:1290-1316` ne vérifie que le début de la clé, pas la société |
| TR-10 | Savoir si un Commercial responsable peut réduire ou supprimer un rôle plus large que le sien | NON TRANCHÉ 1 | étape 1, les appels : `PATCH /api/django/roles/<id>/` avec moins de droits, puis `DELETE` d'un rôle sans personne ; attendu 403 ; un test | `B/apps/roles/views.py`, `B/apps/roles/serializers.py`, `B/apps/roles/tests.py` | S | C | 1 | non tranché ; `perform_destroy` (`B/apps/roles/views.py:221-230`) ne regarde que « système » et « occupé » |
| TR-11 | Savoir ce qu'un rôle à deux droits atteint dans l'outillage, l'assistant, le tableau de bord et les tiers | NON TRANCHÉ 4 | étape 1, un `GET` par liste avec ce rôle ; chaque réponse non vide devient une ligne ou un test | `B/apps/outillage/views.py`, `B/apps/tiers/views.py` | M | C | 1 | non tranché ; `outillage/views.py:83`, `:213`, `:246`, `tiers/views.py:131-160` |
| TR-12 | La connexion se fait au clavier et avec le gestionnaire de mots de passe | RC-18, R-02, R-03 | curseur dans le premier champ, libellés reliés, `username` et `current-password` posés, « Afficher » atteint au clavier | `F/pages/Login.jsx` | S | D | 2 | écran seulement |
| TR-13 | Une erreur de connexion se lit sous le champ et dit quoi faire | RC-13, R-01, R-09, R-94 | « Identifiant ou mot de passe incorrect » et la même aide pour tous ; rien ne saute ; le bouton n'est jamais éteint | `F/pages/Login.jsx`, `auth/views.py` (texte) | S | D | 2 | écran seulement ; la réponse reste identique, `test_mauvais_mdp_reponse_identique_4_cas` |
| TR-14 | Identifiant inconnu, mauvais mot de passe et compte bloqué répondent pareil | R-08, ASEC14 | déjà tenu | `auth/tests_asec14_enumeration_login.py` | S | A | 2 | réel côté serveur, tenu : `test_mauvais_mdp_reponse_identique_4_cas`, `test_bon_mdp_verrou_meme_401_que_faux` |
| TR-15 | « Mot de passe oublié » envoie un lien qui sert une fois et expire | RC-13, R-11, R-14 | même écran et même réponse que le compte existe ou non ; le lien resservi est refusé ; les autres séances se ferment | `auth/models.py`, `auth/services.py`, `auth/views.py`, `auth/urls.py`, `F/pages/Login.jsx`, deux pages neuves | L | D | 2 | rien n'existe dans `authentication` ni `erp_agentique` (recherche faite). Suivre la politique de `reinitialiser_mot_de_passe` (`auth/services.py:254-297`). Attend la preuve d'envoi, TP-59 de Paramètres |
| TR-16 | Les demandes de lien sont limitées, et l'écran le dit | R-11 | au-delà de la limite, même réponse, aucun envoi de plus ; un test | `auth/views.py`, réglages | S | D | 2 | rien n'existe ; seule la connexion a une limite de 5 essais par minute |
| TR-17 | Un lien expiré le dit et en propose un autre sur place | R-12 | un ancien lien montre la raison et « Renvoyer » | la page du lien | S | D | 2 | à construire avec TR-15 |
| TR-18 | « Afficher », une seule règle de longueur, et la raison d'un refus | R-05, RC-07 | un mot de passe trop court dit la longueur attendue ; aucune exigence de symbole | `F/pages/` (page `/mot-de-passe`), `F/pages/parametres/SecuriteCompteSection.jsx`, `auth/` (politique) | S | H | 2 | longueur de 8 par défaut ; attend la décision 2 |
| TR-19 | La page de changement de mot de passe est reliée et ne dit plus « temporaire » à tort | RC-07 | la page s'ouvre depuis « Mon compte » et parle d'un mot de passe « temporaire » seulement dans ce cas | `F/router/index.jsx`, page `/mot-de-passe` | S | D | 2 | écran seulement : le serveur l'ouvre à chacun, `auth/views.py:2114`, et ferme les autres séances, `:2157-2166` |
| TR-20 | La page d'inscription ne s'affiche plus tant que l'inscription est fermée | RC-16, D-ASEC-2 | `/register` renvoie à la connexion ; `?inscription=ok` dit quelque chose | `F/router/index.jsx`, page d'inscription, `F/pages/Login.jsx` | S | D | 2 | écran seulement : `test_eteint_404_rien_cree`, `B/apps/adminops/views_signup.py:6` |
| TR-21 | Une adresse inconnue, sans connexion, mène à la connexion et non au menu complet | RC-17 | déconnecté, `/nimporte` ne montre ni menu ni applications | `F/router/index.jsx` | S | D | 2 | écran seulement ; les données demandent toujours une connexion |
| TR-22 | La séance expirée prévient et rend la saisie | R-29 | un texte commencé survit à une reconnexion | `F/api/`, coquille | M | B | 2 | à voir à l'écran : jeton de 30 minutes renouvelé, `erp_agentique/settings/base.py:1142-1144` |
| TR-23 | Inviter par une adresse et un rôle, sans choisir de mot de passe | RC-12, R-15, R-17, R-105 | la personne choisit son mot de passe par un lien ; le rôle proposé est le plus limité et sa phrase se lit à côté | `auth/models.py`, `auth/services.py`, `auth/views.py`, `F/pages/admin/UsersManagement.jsx` | L | D | 3 | rien n'existe pour l'équipe ; le portail a une invitation par lien à prendre pour modèle (`F/features/portail/PortailInvitationAccepter.jsx`) |
| TR-24 | Une invitation en attente ou expirée se renvoie ou s'annule | R-16, R-102 | la ligne dit la date d'envoi et d'expiration ; « Renvoyer » remplace l'ancien lien | `auth/views.py`, `F/pages/admin/UsersManagement.jsx` | M | D | 3 | rien n'existe |
| TR-25 | Copier le lien d'invitation pour l'envoyer par WhatsApp | R-101 | le lien copié sert une fois | `F/pages/admin/UsersManagement.jsx` | S | D | 3 | rien n'existe ; l'approbation après usage n'est pas retenue, voir Rejeté |
| TR-26 | L'invitation avertit pour une adresse commune (contact@, info@) | R-18 | l'avertissement paraît et n'empêche rien | `F/pages/admin/UsersManagement.jsx` | S | D | 3 | sans objet |
| TR-27 | Un administrateur envoie un lien au lieu de fixer le mot de passe d'un autre | R-13, RC-12 | la fiche a « Envoyer un lien » | `auth/views.py`, `F/pages/admin/UsersManagement.jsx` | S | H | 3 | l'action actuelle est gardée et tracée : `test_action_dediee_applique_politique`, `test_action_dediee_revoque_sessions_cible`. Attend la décision 8 |
| TR-28 | La liste montre nom, rôle, dernière connexion, double vérification, état | RC-11, R-24, R-34, R-72, R-103 | les comptes jamais connectés ou inactifs depuis 90 jours se voient sans ouvrir de fiche | `F/pages/admin/UsersManagement.jsx`, `auth/serializers.py` | M | D | 4 | `last_login` est déjà rendu (`auth/serializers.py:369`) ; la double vérification ne l'est pas |
| TR-29 | Modifier une fiche porte aussi le prénom, le nom et le responsable | RC-11 | les trois champs s'enregistrent et se relisent | `F/pages/admin/UsersManagement.jsx` | S | D | 4 | écran seulement à confirmer au premier essai |
| TR-30 | Modifier une fiche ne change plus le mot de passe avant le reste | inventaire, incohérence 9 | si le reste est refusé, le mot de passe n'a pas changé | `F/pages/admin/UsersManagement.jsx` | S | D | 4 | écran seulement : deux appels successifs |
| TR-31 | Qui lit les comptes sans pouvoir les gérer ne voit aucun bouton d'écriture | RC-10, R-67 | Admin Ventes voit la liste sans « Désactiver » ni « Nouvel utilisateur » | `F/pages/admin/UsersManagement.jsx` | S | D | 4 | écran seulement : refus tenu, `auth/tests_asec10_users_gerer.py:56-69`, `:101-147` |
| TR-32 | Une personne se gère à un seul endroit | RC-15, inventaire 6 et 7 | Paramètres, Équipe renvoie à la fiche ; « Poste » et « Fonction » ne font plus doublon | `F/pages/parametres/EquipeSection.jsx`, `F/pages/admin/UsersManagement.jsx` | M | D | 4 | même gardes des deux côtés à prouver dans la tâche |
| TR-33 | « 11 utilisateurs » mène à la liste visible et ne compte que les actifs | RC-14, R-44 | le clic montre les noms sans défiler ; les inactifs sont comptés à part | `F/pages/admin/RolesManagement.jsx`, `F/pages/admin/UsersManagement.jsx` | S | D | 4 | écran seulement |
| TR-34 | Filtrer par rôle ou par droit, en mots | R-35 | « voit les prix d'achat » donne les noms | `F/pages/admin/UsersManagement.jsx`, `B/apps/roles/selectors.py` | M | D | 4 | sans objet |
| TR-35 | Les refus de suppression parlent français et proposent « Désactiver » | RC-09, R-39 | plus aucun mot de développeur ; un bouton mène à la désactivation | `auth/views.py`, `F/pages/admin/UsersManagement.jsx` | S | D | 4 | réel côté serveur et voulu : le compte déjà utilisé ne s'efface pas ; seul le texte change |
| TR-36 | Un compte bloqué se voit et se débloque | R-10 | la ligne dit « bloqué jusqu'à 14:20 » ; « Débloquer » est tracé | `auth/services.py`, `auth/views.py`, `F/pages/admin/UsersManagement.jsx` | M | D | 4 | `reinitialiser_mot_de_passe` ne touche pas `locked_until` (`auth/services.py:254-297`). Ne change ni le seuil ni l'adresse (ASEC4) |
| TR-37 | Fermer tous les appareils d'une personne depuis sa fiche | R-27, R-78 | un geste ferme tout, tracé | `auth/views.py`, `F/pages/admin/UsersManagement.jsx` | M | D | 4 | `auth/sessions/<id>/revoke/` ne sert qu'à soi ; la fonction existe, `auth/selectors.py:81` |
| TR-38 | Un seul administrateur : l'écran avertit | R-73 | avec un seul, l'avertissement paraît | `F/pages/admin/UsersManagement.jsx` | S | D | 4 | la garde du dernier tient : `test_le_dernier_directeur_actif_ne_se_desactive_pas` |
| TR-39 | Renommer un compte qui a un passé avertit | R-40 | changer nom et adresse ensemble propose plutôt une invitation | `F/pages/admin/UsersManagement.jsx` | S | D | 4 | sans objet |
| TR-40 | Les gestes urgents se font au téléphone | R-78, R-79 | à 390 px : inviter, désactiver, fermer les appareils, changer le rôle | `F/pages/admin/UsersManagement.jsx` | M | D | 4 | écran seulement |
| TR-41 | Chaque droit a un nom et un domaine, aucun code à l'écran | RC-03, R-55, R-59, R-61 | les 92 codes sans nom en ont un ; un test échoue pour un droit sans nom | `F/pages/admin/RolesManagement.jsx`, `B/apps/roles/permissions_registre.py` | L | D | 5 | écran seulement : `F/pages/admin/RolesManagement.jsx:191-206` ; 27 droits sur 151 n'ont pas de domaine dans `PERMISSION_MODULE` (compté ici) |
| TR-42 | Un rôle se lit en une page : voit, fait, ne fait jamais | RC-03, R-43, R-55, R-59 | un directeur dit en une page ce que peut un Commercial ; les phrases sont tirées des droits réels | `F/pages/admin/RolesManagement.jsx`, `B/apps/roles/selectors.py` | L | D | 5 | calculé depuis les droits, jamais écrit à la main pour un rôle créé par la société |
| TR-43 | Le détail est replié par domaine, avec « 4 sur 6 » et une recherche | R-56, R-90 | chercher « export » trouve tous les droits d'export | `F/pages/admin/RolesManagement.jsx` | M | D | 5 | écran seulement |
| TR-44 | Un rôle livré s'ouvre en lecture seule et se copie | RC-04, RC-05, R-50, R-51, inventaire 2 | aucune case active pour qui ne peut pas écrire ; « Créer un rôle semblable » demande un nom | `F/pages/admin/RolesManagement.jsx` | M | D | 5 | écran seulement : refus tenu, `B/apps/roles/tests.py:317-324`, `:351-411` ; le déploiement remet les rôles livrés, c'est décidé (19/11/2026) |
| TR-45 | La liste des rôles montre les rôles portés, replie les autres | R-44, R-45, R-83 | huit rôles sans personne tiennent en une ligne | `F/pages/admin/RolesManagement.jsx` | S | D | 5 | écran seulement |
| TR-46 | Créer un rôle presque identique nomme celui qui existe | R-52 | à un droit près, le rôle voisin est cité | `F/pages/admin/RolesManagement.jsx` | S | D | 5 | sans objet |
| TR-47 | Un rôle sans aucun droit est refusé par le serveur aussi | inventaire, incohérence 10 | étape 1, `POST roles/` avec une liste vide ; puis le refus et un test | `B/apps/roles/serializers.py` | S | C | 5 | garde à l'écran seulement, selon l'inventaire |
| TR-48 | Comparer deux rôles, différences seules | R-46 | Commercial et Commercial responsable : 22 droits de plus, la portée change, 40 identiques cachés | `F/pages/admin/RolesManagement.jsx`, page neuve | M | D | 6 | lecture seule, `roles/` existant |
| TR-49 | Changer le rôle d'une personne dit ce qu'elle gagne et perd | R-62, R-49, R-100, R-105 | le bouton nomme le geste ; la personne reçoit une notification | `F/pages/admin/UsersManagement.jsx`, `auth/services.py`, `B/apps/notifications/services.py` | M | D | 6 | gardes tenues : `test_role_plus_large_auto_attribue_refuse`, `test_cible_aux_codes_plus_larges_refusee` |
| TR-50 | Enregistrer un rôle dit combien de personnes sont touchées, et lesquelles | R-49, R-62, R-93 | les noms paraissent avant d'écrire ; Enregistrer et Annuler restent visibles | `F/pages/admin/RolesManagement.jsx` | M | D | 6 | écran seulement |
| TR-51 | Supprimer un rôle occupé propose où mettre ses personnes | R-48 | le refus liste les noms et offre un rôle de remplacement | `F/pages/admin/RolesManagement.jsx`, `B/apps/roles/services.py` | M | D | 6 | réel côté serveur, refus tenu : `test_cannot_delete_assigned_role` |
| TR-52 | Un droit qui en demande un autre le dit | R-57 | cocher « créer un devis » sans « voir les prix » explique | `F/pages/admin/RolesManagement.jsx`, `B/apps/roles/permissions_registre.py` | M | D | 6 | aucune dépendance trouvée dans le registre (recherche par nom) |
| TR-53 | Supprimer reste séparé de modifier, prouvé rôle par rôle | R-96 | déjà tenu pour clients et devis | `B/apps/roles/tests.py` | S | A | 6 | réel côté serveur, tenu : `test_crm_supprimer_lead_client_et_masse`, `test_ventes_supprimer_devis` |
| TR-54 | Nul ne se donne un droit, ni ne touche plus fort que soi | R-75, R-76, RC-05 | déjà tenu | `auth/tests_asec2_rang_cible.py`, `B/apps/roles/tests.py` | S | A | 6 | réel côté serveur, tenu : `test_responsable_cannot_self_grant_roles_gerer`, `test_responsable_cannot_edit_own_role_permissions`, `test_responsable_refuse_sur_directeur_protege` |
| TR-55 | Un droit retiré d'un rôle de la société ne revient pas au déploiement | R-88, R-85 | jouer `init_roles` deux fois sur un rôle créé par la société ne change rien ; un test | `B/apps/roles/management/commands/init_roles.py`, tests | S | C | 6 | `test_la_convergence_reste_le_comportement` couvre les rôles livrés, pas celui-ci |
| TR-56 | Regrouper les 33 rôles, sans toucher à l'accès de personne | R-47, R-86, R-87, R-89 | l'aperçu nomme chaque personne et ses écarts ; rien ne change sans accord | `B/apps/roles/`, page neuve | L | F | 6 | lire d'abord les rôles réellement portés en production |
| TR-57 | Un écart réglé pour une seule personne | R-53 | voir la décision 6 | fiche de la personne | L | H | 6 | rien n'existe |
| TR-58 | L'accueil ne montre que les applications que le rôle ouvre | RC-02, R-67 | le rôle à deux droits voit deux applications au lieu de dix | `F/lib/apps/useInstalledApps.js`, `F/router/moduleGating.js`, `module.config.jsx` de sav, ventes, installations, ged | M | D | 7 | écran seulement pour les listes principales : `auth/tests_asec11_responsable_module.py:137-148`, `:337-369`. Les lectures ouvertes sont dans « À transmettre » |
| TR-59 | Un écran refusé nomme le droit qui manque et qui peut l'ouvrir | R-66, R-68 | la page dit « Voir les devis et les factures », Reda et Nadia, et un retour | page de refus (TP-30 de Paramètres), `auth/` (liste des administrateurs) | S | D | 7 | écran seulement ; à faire avec TP-30, une seule page |
| TR-60 | Demander un accès depuis le refus | R-97 | la demande arrive à un administrateur, qui accorde ou refuse ; tracée | `auth/`, `B/apps/notifications/services.py` | M | H | 7 | rien n'existe ; attend la décision 11 |
| TR-61 | Un droit caché à l'écran l'est aussi à l'export | R-60 | un test par export : prix d'achat et marge absents sans le droit | `B/apps/roles/tests.py` et exports | M | C | 7 | en partie tenu : `test_crm_export_leads_et_clients`, `test_ventes_export_dgi_et_reporting_export` ; prix d'achat non vérifié ici |
| TR-62 | Lire ce qu'une personne peut faire, et ses propres droits en mots | R-65, R-91 | depuis la fiche ou « Mon compte », oui ou non et la cause | `F/pages/admin/UsersManagement.jsx`, page « Mon compte » (TP-01) | M | D | 7 | écran seulement |
| TR-63 | Voir l'application comme un rôle, en lecture seule | R-64 | bandeau et sortie permanents ; aucune écriture possible | coquille, `auth/` | L | D | 7 | rien n'existe ; refus d'écriture à tenir par le serveur |
| TR-64 | « Mon compte » s'ouvre à tous les rôles | RC-06, RC-19, RC-20 | voir TP-01, TP-04, TP-05, TP-22 de Paramètres | `F/pages/parametres/SecuriteCompteSection.jsx` | S | E | 8 | écran seulement : `auth/views.py:2041`, `:2064`, `:2096` répondent à chaque compte. Fait dans Paramètres, pas ici |
| TR-65 | Fermer tous mes autres appareils d'un geste | RC-08, R-26, R-82 | 22 séances se ferment en un clic, sauf celle-ci | `auth/views.py`, `F/pages/parametres/SecuriteCompteSection.jsx` | S | D | 8 | la fermeture une par une tient : `test_revoquer_une_session_distante_tue_son_jeton_dacces` |
| TR-66 | La double vérification s'active sur un écran, avec codes de secours | R-19, R-22 | au téléphone : code à saisir, secours affichés, « c'est noté » | `F/pages/parametres/SecuriteCompteSection.jsx` | S | B | 8 | serveur tenu : `test_enable_requires_valid_code`, `test_recovery_code_logs_in_and_is_single_use` ; l'écran n'a aucun test trouvé |
| TR-67 | « Ne plus demander sur cet appareil », avec la liste à retirer | R-20 | la case dit la durée ; un appareil retenu se retire par son propriétaire | `F/pages/Login.jsx`, `F/pages/parametres/SecuriteCompteSection.jsx`, `F/pages/admin/SecuriteIdentitePage.jsx` | M | D | 8 | le serveur l'ouvre déjà à chacun, pour ses propres appareils : `B/apps/identity/views.py:118-132` |
| TR-68 | Téléphone perdu : un administrateur remet la double vérification à zéro | R-23 | geste tracé, personne prévenue, rang respecté | `auth/services.py`, `auth/views.py`, `F/pages/admin/UsersManagement.jsx` | M | D | 8 | rien trouvé : la double vérification ne se coupe que par la personne elle-même (`auth/views.py:2007`) ; mêmes gardes de rang que le mot de passe |
| TR-69 | La double vérification devient obligatoire pour les droits sensibles | R-21 | attribuer un tel droit demande l'activation à la connexion suivante | `auth/` | M | H | 8 | facultative aujourd'hui ; attend la décision 3 |
| TR-70 | Les gestes sur les droits et les comptes redemandent le mot de passe | R-31, R-107 | après un long moment, changer un droit demande le mot de passe ou le code | `auth/`, `B/apps/roles/views.py` | M | H | 8 | rien n'existe ; attend la décision 5 |
| TR-71 | Une connexion depuis un nouvel appareil prévient, avec « Ce n'était pas moi » | R-28 | le lien ferme la séance et propose un nouveau mot de passe | `auth/`, notifications | M | D | 8 | l'alerte existe : `test_different_device_alerts_again` ; le geste n'existe pas |
| TR-72 | La durée de la séance tient la journée | R-30, R-06 | voir les décisions 4 et 9 | `erp_agentique/settings/base.py` | S | H | 8 | 7 jours renouvelés, `erp_agentique/settings/base.py:1142-1144` |
| TR-73 | Le journal dit qui a changé quel droit, filtrable, avec un motif | R-69, R-99 | changer le rôle d'une personne laisse avant et après ; le motif se lit | `auth/services.py`, journal (TP-45, TP-46 de Paramètres) | M | D | 9 | l'écriture existe pour les rôles (`test_update_role_permissions_writes_audit_row`) et pour le rôle d'une personne (`auth/views.py:1204-1225`) ; manquent le motif et le filtre |
| TR-74 | Une page de constats : sans double vérification, jamais venus, inactifs, administrateurs | R-71, R-70 | chaque constat mène à l'écran qui le corrige ; « Revu le, par » | `F/pages/admin/GouvernanceAccesPage.jsx`, `B/apps/accessreview/` | M | D | 9 | la revue existe : `test_report_lists_dormants_with_effective_permissions` ; reprendre cette page, n'en créer aucune |
| TR-75 | L'accès d'urgence se choisit par nom, non par numéro | inventaire, incohérence 11 | la personne se choisit dans une liste | `F/pages/admin/SecuriteIdentitePage.jsx` | S | D | 9 | écran seulement |
| TR-76 | Un compte peut avoir une date de fin | R-41 | la date passée, la connexion est refusée et la liste le dit | `auth/models.py` (ajout), `auth/views.py` | M | D | 9 | rien n'existe ; refus à tenir par le serveur |
| TR-77 | Un mot par chose, aucun terme anglais, états vide, chargement et erreur | R-80, R-81, R-79, R-104 | « Viewer » a un nom français ; un échec garde la saisie ; contrôle d'accès sans erreur | `F/pages/admin/UsersManagement.jsx`, `F/pages/admin/RolesManagement.jsx`, `F/pages/Login.jsx` | M | D | 9 | écran seulement ; renommer l'affichage, pas le nom enregistré |
| TR-78 | Le courriel de reprise arrive vraiment | R-14, TP-59 de Paramètres | un lien reçu sur une vraie boîte | aucun | S | I | 2 | envoi de production non vérifié ici |
| TR-79 | Le logo et le nom de la société paraissent à la connexion | R-106, R-01 | une marque par société selon le domaine | `F/pages/Login.jsx` | S | B | 2 | existe (NTPRT19), à garder en refaisant l'écran ; à voir sur un second domaine |
| TR-80 | Droits fins du module marketing | NTMKT36 (ouverte) | voir la tâche | `docs/plans/PLAN_CRM_VENTES.md:71` | M | H | 9 | bloquée : module mis de côté ; aucune action ici |

Total : 80 lignes. A 3 · B 3 · C 8 · D 55 · E 1 · F 1 · H 8 · I 1.

## Lots, dans l'ordre

| lot | nom | lignes TR |
|---|---|---|
| 1 | Couper un accès | 01, 02, 03, 04, 05, 06, 07, 08, 09, 10, 11 |
| 2 | Entrer et revenir | 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 78, 79 |
| 3 | Inviter | 23, 24, 25, 26, 27 |
| 4 | La page de l'équipe | 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40 |
| 5 | Lire un rôle | 41, 42, 43, 44, 45, 46, 47 |
| 6 | Comparer et changer | 48, 49, 50, 51, 52, 53, 54, 55, 56, 57 |
| 7 | Ce qu'un rôle ne peut pas ouvrir | 58, 59, 60, 61, 62, 63 |
| 8 | Double vérification et appareils | 64, 65, 66, 67, 68, 69, 70, 71, 72 |
| 9 | Suivi | 73, 74, 75, 76, 77, 80 |

Le lot 1 passe en premier : c'est le seul défaut réel côté serveur confirmé du module. TR-01 et TR-02 vont avant l'écran TR-04.
TR-15, TR-23 et TR-27 partagent le même lien à usage unique : une seule construction, trois usages.
TR-41 (nommer les droits) vient avant TR-42, TR-43 et TR-48.

## Rejeté

| quoi | pourquoi |
|---|---|
| R-04 alerte de majuscules | une seule source, confort mineur |
| R-07 une seule saisie du nouveau mot de passe | sources contraires, gain faible |
| R-25 second facteur sans téléphone | l'application de codes et les codes de secours suffisent |
| R-33, R-108 code personnel sur appareil partagé | aucun appareil partagé établi |
| R-54, R-109 compléments datés, rôle écrit par enregistrement | trop lourd pour cette taille |
| R-58 effet montré par une vignette | « voir comme » (TR-63) couvre le besoin |
| R-84 connexion sans mot de passe par courriel | dépend du courriel |
| R-98 connexion limitée par lieu ou par heure | équipe au téléphone et sur chantier |
| R-110 suppression automatique, coupure au changement de pays | destructif |
| R-111, R-112 plafond de rôles, invitation payante | sans objet ici |
| R-32 clé d'accès (différenciante) | notre choix : après la double vérification, et à prouver d'abord sur l'application mobile |
| R-42 intervenant externe (différenciante) | notre choix : le portail sert déjà les externes ; TR-76 couvre le prestataire daté |
| R-92 revenir aux droits d'origine (différenciante) | notre choix : un rôle livré n'est plus modifiable, sa copie se compare (TR-48) |
| R-95 destination du code | sans objet : le code vient d'une application, pas d'un envoi |
| R-63 interrupteur ou bouton | déjà posé par la décision 2 de Paramètres |
| R-77 se connecter à la place | existe, avec motif et durée (`B/apps/adminops/impersonation_service.py:74-123`) ; aucun défaut vu, rien à faire ici |
| approbation après usage d'un lien copié (fin de R-101) | notre choix : le lien sert une fois et porte déjà un rôle choisi |
| « jeton de partage de document rendu à tout rôle » | faux : `B/apps/ged/tests/test_adoc_partages_publics.py::test_jeton_masque` |
| ADCG32 (ouverte, bloquée) | sauvegarde hors du serveur, ne touche ni rôle ni connexion |

## À transmettre (sans tâche ici)

Tout est réel côté serveur, lu dans le code, avec un rôle à deux droits.

| à | quoi | preuve (`B/apps/`) |
|---|---|---|
| Ventes | l'économie d'un devis se lit sans droit sur les ventes | `ventes/views/economie.py:49-50`, `economie_ci.py:33-34`, `economie_pompage.py:68` |
| Ventes | autres gestes sur un devis par ce rôle : non tranché | appel à faire, un `POST` par geste |
| Reporting | l'agenda rend des noms de clients par les contrats | `reporting/calendar.py:237`, `:333-349` |
| Approbations | les demandes en attente se lisent sans droit | `reporting/approbations.py:321-377`, `:518`, `ged/services.py:1857-1868` |
| Approbations | décider une demande de document sans approbateur désigné : non tranché | premier pas, le `POST` de la décision par un rôle sans droit Documents |
| Documents | la structure des dossiers et la liste des partages répondent à tout rôle | `ged/views.py:229-232`, `:256-260`, `:2734-2753` |
| Accueil | la règle des tuiles de TR-58 sert aussi le nouvel accueil | maquette Refus |
| Paramètres | TR-64 se fait dans TP-01, TP-04, TP-05, TP-22 ; TR-59 avec TP-30 ; TR-73 avec TP-45 et TP-46 | `tri/parametres.md` |
| Tâches | ATCH64, ATCH20 et ATCH11 restent dans leurs plans ; TR-02 a besoin d'ATCH64 | `docs/plans/PLAN_TACHES.md:431`, `:447`, `PLAN_AUDIT_DEPLOY.md:814` |
| Carte du code | la carte dit un modèle pour les rôles, il y en a quatre | `docs/CODEMAP.md`, `apps/roles/models.py` |

Reçu de Paramètres et couvert ici : PAR-R15, R16, R17, R18, R28, R33, PP-11, PP-19 et la tâche T5 (ajouter une personne), par TR-23 à TR-34 et TR-41 à TR-49.

## Décisions à demander

Déjà prises, non reposées : blocage après dix échecs et réponse identique (ASEC4, ASEC14), lecture seule des comptes pour Admin Ventes (ASEC10), mot de passe d'un Directeur donné par un Directeur seulement (D-CHL5-73, 89, 95), inscription fermée (D-ASEC-2), rôles livrés remis à chaque déploiement (19/11/2026), « le Directeur peut tout ».
Cinq sources sont à rouvrir avant de fonder une décision sur elles : T1S-06, T2S-20, T3S-28, T4S-28, T4S-29.

| n° | question | options | conseillé et raison | maquette |
|---|---|---|---|---|
| 1 | Peut-on désactiver son propre compte ? | A. jamais, un autre administrateur le fait. B. oui pour un Directeur, avec « Passer outre » | A : se supprimer soi-même est déjà refusé, et l'erreur coupe l'accès de celui qui pourrait la réparer | Équipe |
| 2 | Quelle longueur de mot de passe ? | A. 8 comme aujourd'hui. B. 12. C. 15 | B (notre choix), au prochain changement seulement : plus sûr sans forcer personne | aucune |
| 3 | La double vérification obligatoire, pour qui ? | A. qui gère les comptes ou les rôles. B. tout le monde. C. personne | A, avec deux semaines pour l'activer : ce sont les comptes qui ouvrent tous les autres | Équipe (bandeau) |
| 4 | Combien de temps reste-t-on connecté ? | A. 7 jours renouvelés, comme aujourd'hui. B. une journée | A : l'équipe est sur chantier, et un appareil perdu se ferme à distance (TR-37) | aucune |
| 5 | Redemander le mot de passe avant un geste sur les droits ? | A. oui, pour les rôles et les comptes. B. aussi les exports. C. non | A : gestes rares, effet fort | aucune |
| 6 | Un écart de droits pour une seule personne ? | A. non, on crée un rôle semblable. B. oui, sur sa fiche | A : un seul endroit à lire pour savoir ce qu'une personne peut | Rôle |
| 7 | Un Directeur peut-il utiliser « Mot de passe oublié » ? | A. oui, comme tous, puis son code. B. non, un autre Directeur seulement | A : avec un seul Directeur, B oblige à passer par le serveur ; personne d'autre ne choisit son mot de passe | Mot de passe oublié |
| 8 | Un administrateur peut-il encore fixer le mot de passe d'un autre ? | A. non, il envoie un lien. B. les deux | A dès que l'envoi de courriels est prouvé, B jusque-là : sinon personne ne peut entrer | Mot de passe oublié |
| 9 | Faire expirer le mot de passe des administrateurs ? | A. non. B. une fois par an | A : la double vérification protège mieux | aucune |
| 10 | Un seul administrateur ? | A. avertir. B. empêcher | A : empêcher bloquerait une petite équipe | Équipe |
| 11 | Demander un accès depuis l'écran refusé ? | A. oui, aux administrateurs. B. seulement leurs noms | A : un toucher au lieu d'un appel, et rien ne s'ouvre sans accord | Refus |
| 12 | Comment lire un rôle ? | A. trois listes et un niveau par domaine. B. une grille de cases | A : tient en une page ; la grille reste dans le détail replié | Rôle |
