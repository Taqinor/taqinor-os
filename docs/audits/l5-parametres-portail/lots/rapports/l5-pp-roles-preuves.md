# Rôles et connexion : qui obtient quoi, et l'essai qui le prouve

Branche `l5-pp/roles-lot2`, `l5-pp/pr3-lots` fusionnée. Couvre les routes et contrôles ajoutés ou changés depuis `origin/main`.

**Lire les tableaux.** Chaque essai se connecte par la vraie route, change l'état du compte, puis rejoue avec les jetons qu'il avait déjà. Module sans nom : `authentication/tests_matrice_acces.py`. La table `MATRICE` de ce module porte les mêmes lignes et les mêmes codes que le tableau 1 : une colonne = un essai, une case fausse = cet essai rouge.

Qui peut appeler : **interne** = tout compte de la société ; **lecteur** = palier responsable ou administrateur ; **gérant** = lecteur avec « Gérer les utilisateurs » (ou administrateur) ; **admin** = administrateur.

## 1. Routes d'un compte connecté

Sans connexion, compte désactivé ou dernier jour d'accès passé : **401 sur les 28 lignes**, prouvé par `MatriceAccesTests.test_sans_connexion`, `.test_compte_desactive_apres_la_connexion`, `.test_acces_termine_apres_la_connexion`.

| Route (`/api/django/…`) | Qui | Portail | Autre société | Société suspendue | Rôle réduit |
|---|---|---|---|---|---|
| `GET auth/qui-ouvre/` | interne | 403 | 200, les siens | 403 | 200 |
| `GET auth/mes-appareils/` | interne | 403 | 200, les siens | 200 (a) | 200 |
| `POST auth/mes-appareils/fermer-les-autres/` | interne | 403 | 200, les siens | 200 (a) | 200 |
| `GET auth/sessions/` | tout compte | 200, les siennes | 200, les siennes | 200 (a) | 200 |
| `POST auth/sessions/<id d'un autre>/revoke/` | tout compte, pour soi | 404 | 404 | 404 | 404 |
| `GET identity/trusted-devices/` | tout compte | 200, les siens | 200, les siens | 403 | 200 |
| `DELETE identity/trusted-devices/<id d'un autre>/` | tout compte, pour soi | 404 | 404 | 403 | 404 |
| `GET users/` | lecteur | 403 | 200, les siens | 403 | 403 |
| `GET users/<id>/` | lecteur | 403 | 404 | 403 | 403 |
| `PATCH users/<id>/` fin d'accès | gérant | 403 | 404 | 403 | 403 |
| `PATCH users/<id>/` rôle et motif | gérant | 403 | 404 | 403 | 403 |
| `DELETE users/<id>/` | gérant | 403 | 404 | 403 | 403 |
| `POST users/<id>/debloquer/` | gérant | 403 | 404 | 403 | 403 |
| `POST users/<id>/fermer-appareils/` | gérant | 403 | 404 | 403 | 403 |
| `POST users/<id>/retirer-double-verification/` | gérant | 403 | 404 | 403 | 403 |
| `POST users/inviter/` | gérant | 403 | 400 (rôle d'ici) | 403 | 403 |
| `POST users/<id>/invitation/` | gérant | 403 | 404 | 403 | 403 |
| `POST users/<id>/invitation/lien/` | gérant | 403 | 404 | 403 | 403 |
| `DELETE users/<id>/invitation/` | gérant | 403 | 404 | 403 | 403 |
| `GET roles/` | lecteur | 403 | 200, les siens | 403 | 403 |
| `GET roles/<id>/` | lecteur | 403 | 404 | 403 | 403 |
| `GET roles/permissions-disponibles/` | lecteur | 403 | 200, catalogue commun | 403 | 403 |
| `POST roles/` | lecteur, selon son rang (b) | 403 | 201, chez lui | 403 | 403 |
| `PATCH roles/<id>/` | lecteur, selon son rang (b) | 403 | 404 | 403 | 403 |
| `DELETE roles/<id>/` | lecteur, selon son rang (b) | 403 | 404 | 403 | 403 |
| `GET accessreview/constats/` | admin | 403 | 200, les siens | 403 | 403 |
| `POST accessreview/constats/` | admin | 403 | 200, les siens | 403 | 403 |
| `GET identity/break-glass/` | admin | 403 | 200, les siens | 403 | 403 |
| **Essai (`MatriceAccesTests`)** | `test_directeur_de_la_societe` | `test_compte_portail` | `test_directeur_d_une_autre_societe`, `test_rien_ne_s_ecrit_chez_l_autre_societe` | `test_societe_suspendue_apres_la_connexion` | `test_role_reduit_apres_la_connexion` (rôle remplacé, puis droits retirés au rôle) |

(a) Voulu : fermer ses propres séances protège la personne, même société suspendue.
(b) Jamais un rôle plus large que le sien : `apps/roles/tests_role_directeur_attribution.py` (module entier), `apps/roles/tests_ntadm21_garde_delegation.py`.

### Contrôles plus fins sur ces routes

| Contrôle | Essai |
|---|---|
| Sans « Gérer les utilisateurs », aucune écriture ; la lecture reste | `tests_asec10_users_gerer.py` : `test_sans_code_ecriture_refusee`, `test_lecture_inchangee` |
| Gestes urgents : ni sans le droit, ni sur un Directeur, ni ailleurs, ni sur soi | même module : `test_gardes_des_gestes_urgents`, `test_telephone_perdu` |
| Invitation : ni rôle plus large, ni lien d'un Directeur pour un gérant | même module : `InvitationTests.test_gardes_de_droit_de_rang_et_de_societe` |
| Fin d'accès : jamais la sienne, ni celle d'un Directeur sans en être un | même module : `test_fin_d_acces_gardee` |
| « Double vérification » d'un collègue : seulement pour un gérant | `MatriceAccesTests.test_la_double_verification_d_autrui_se_lit_avec_le_droit_de_gerer` |
| Un rôle ouvre au moins un droit | `apps/roles/tests_role_directeur_attribution.py` : `test_role_sans_aucun_droit_refuse` |
| Constats : refusés sans rôle administrateur | `apps/accessreview/tests/test_campaigns.py` : `ConstatsRevusTests.test_revu_le_par_dans_la_societe` |

## 2. Entrer et prolonger sa séance

Une ligne = un essai de `EntreeSelonLEtatTests` ; les quatre codes y sont comparés ensemble.

| Appelant | `POST token/`, bon mot de passe | `POST auth/token/refresh/` | `POST token/refresh/` | `GET auth/me/` | Essai |
|---|---|---|---|---|---|
| Sans connexion | 401 | 401 | 401 | 401 | `test_sans_connexion` |
| Portail | 200 | 200 | 200 | 200 | `test_compte_portail` |
| Autre société | 200 | 200 | 200 | 200, son profil | `test_un_voisin_ne_lit_que_son_profil` |
| Désactivé | 401 | 401 | 401 | 401 | `test_compte_desactive` |
| Accès terminé | 401 | 401 | 401 | 401 | `test_acces_termine` |
| Société suspendue | 400, dit pourquoi | 403 | 403 | 200 (c) | `test_societe_suspendue` |
| Rôle réduit | 200 | 200 | 200 | 200, nouveaux droits | `JetonsEtLiensTests.test_un_changement_de_role_garde_la_seance_avec_les_nouveaux_droits` (cookie) |

(c) Seulement son propre profil : l'écran y lit pourquoi il s'arrête.

## 3. Routes ouvertes à tous

`POST auth/mot-de-passe-oublie/`, `…/lien/`, `…/choisir/` ne lisent aucune connexion : la réponse dépend du lien présenté, jamais de l'appelant. L'état du compte visé joue ainsi (`JetonsEtLiensTests.test_ce_qui_ferme_un_lien_de_mot_de_passe`) : désactivé, accès terminé, société suspendue, devenu Directeur → « inconnu » et 404, sans nommer le compte.

## 4. API publique et annuaire (pas de personne connectée)

Modules : **C** `apps/publicapi/tests_aana_cles_test.py`, **O** `apps/publicapi/tests_ntapi19_oauth_client_credentials.py`, **S** `apps/identity/tests/test_scim_users.py`.

| État | Clé (en-tête et adresse) | Accès OAuth | Annuaire SCIM |
|---|---|---|---|
| Sans jeton ou jeton faux | 401, `apps/publicapi/tests_ntadm42_licence_statut.py` `test_sans_cle_401`, `test_cle_invalide_401` ; adresse : `tests_ntapi30_csv_pull_export.py` `test_missing_token_is_401` | 401, **O** `test_jeton_bidon_est_refuse`, `test_secret_errone_renvoie_401` | 401, **S** `test_no_token_rejected`, `test_invalid_token_rejected` |
| Séance d'une personne, portail compris | sans objet : aucune séance n'est lue | 401, **O** `test_un_jeton_de_session_utilisateur_nouvre_rien` | sans objet |
| Autre société | seulement la société de la clé, `apps/publicapi/tests.py` `test_company_scoping_no_cross_tenant` | **O** `test_le_jeton_est_scope_a_sa_societe` | 404, **S** `test_cannot_touch_other_company_user`, `test_slug_mismatch_is_404` |
| Auteur désactivé | 401, **C** `test_la_cle_dans_l_en_tete_est_refusee`, `test_la_cle_dans_l_adresse_est_refusee` | 401, **C** `test_l_acces_oauth_est_refuse_meme_avec_un_jeton_deja_emis` | sans objet : pas d'auteur |
| Auteur, accès terminé | 401, **C** `test_la_fin_d_acces_de_l_auteur_coupe_sa_cle` | 401, **C** même essai | sans objet |
| Société suspendue | 401, **C** `test_une_societe_suspendue_ferme_la_cle_et_la_rouvre_avec_elle` | 401, **C** `test_une_societe_suspendue_ferme_l_acces_oauth` | 403, **S** `test_societe_suspendue_refusee_puis_servie_a_la_reouverture` |
| Auteur, rôle réduit | 200 (d), **C** `test_un_role_reduit_ou_un_mot_de_passe_change_laisse_la_cle` | (d) | sans objet |

(d) Comportement d'avant la branche, seulement fixé par un essai. Voir « À trancher ».

## 5. Jetons et liens

Module `tests_matrice_acces.py`, classe `JetonsEtLiensTests`, sauf mention.

| Jeton ou lien | Durée | Usage unique | Mot de passe changé | Compte désactivé | Rôle changé |
|---|---|---|---|---|---|
| Accès (cookie) | 30 min, `test_duree_des_jetons_de_seance` | non | fermé (e) | fermé (e) | reste, droits relus à chaque appel (f) |
| Séance (cookie) | 7 jours depuis la connexion, sans prolongation, même essai | oui, change à chaque usage : `tests_asec49_refresh_rotation.py` `test_ancien_refresh_rejoue_401` | fermé (e) | fermé, ne se rouvre pas (e) | reste (f) |
| Lien « mot de passe oublié » | 30 min, `test_duree_et_usage_unique_des_liens` | oui, même essai | fermé (g) | fermé, ne se rouvre pas (g) | reste, sauf devenu Directeur (g) |
| Lien d'invitation | 7 jours, même essai | oui ; le premier utilisé ferme les autres : `InvitationTests.test_renvoyer_remplace_l_ancien_lien_copier_le_garde` | fermé (g) | fermé pour de bon : `InvitationTests.test_desactiver_ferme_l_invitation_pour_de_bon` | fermé : `InvitationTests.test_le_lien_ne_suit_ni_un_autre_role_ni_une_autre_adresse` |
| Appareil retenu (saute le code, éteint par défaut) | 30 jours (h) ; fin refusée : `test_trusted_device.py` `test_expired_device_reforces_mfa` | non | oublié, sauf l'appareil en main (h) | oublié (h) | reste (i) : il ne porte aucun droit |
| Code de secours | sans fin | oui : `tests_2fa.py` `test_recovery_code_logs_in_and_is_single_use` | reste : il ne sert qu'avec le mot de passe (i) | sans effet : connexion refusée (i) | reste (i) |
| Clé d'API | jusqu'à révocation | non | reste (d) | coupée (tableau 4) | reste (d) |
| Accès OAuth | 1 heure : **O** `test_client_credentials_valide_obtient_un_jeton`, `test_jeton_expire_est_refuse` | non | reste (d) | coupé (tableau 4) | reste (d) |
| Jeton d'annuaire | jusqu'à désactivation : **S** `test_inactive_token_rejected` | non | sans objet | sans objet | sans objet |

(e) `test_les_jetons_de_seance_finissent_avec_le_mot_de_passe_ou_le_compte` : gérant, lien, désactivation puis réouverture. Changé par la personne : les autres appareils sont fermés, `tests_aud408_access_revocation.py` `test_changement_de_mot_de_passe_tue_les_autres_jetons_dacces`.
(f) `test_un_changement_de_role_garde_la_seance_avec_les_nouveaux_droits`.
(g) `test_ce_qui_ferme_un_lien_de_mot_de_passe` : dix gestes, joués sur les deux sortes de lien, dont l'adresse changée et un compte fermé hors de la fiche.
(h) `test_un_appareil_retenu_dure_trente_jours_et_finit_avec_le_mot_de_passe`.
(i) `test_codes_de_secours_et_appareil_retenu_suivent_la_personne`.

## 6. Limites d'essais et discrétion (`DebitEtDiscretionTests`)

| Point | Règle | Essai |
|---|---|---|
| Connexion | 5 par minute et par adresse, puis 429 | `test_connexion_au_plus_cinq_essais_par_minute_et_par_adresse` |
| Connexion, échecs répétés | compte verrouillé | `tests_asec4_verrou_login.py` (module entier) |
| Oubli, lecture du lien, acceptation d'une invitation | 30 par heure et par adresse, compteur commun | `test_oubli_et_invitation_trente_appels_par_heure_et_par_adresse` |
| Envois vers un même identifiant | 1 par minute, 3 par heure | `tests_asec3_reinit_mdp.py` `test_une_demande_trop_rapide_n_envoie_rien_et_dit_l_attente`, `test_au_plus_trois_envois_par_heure` |
| Mauvais mot de passe | même réponse pour inconnu, actif, invité, Directeur, désactivé, terminé, verrouillé, société suspendue | `test_un_mauvais_mot_de_passe_ne_dit_rien_du_compte` |
| Durée de la réponse | un seul calcul de mot de passe pour ces huit cas | `test_un_compte_verrouille_repond_dans_le_meme_temps` |
| Demande de lien | même réponse pour ces huit cas | `test_la_demande_de_lien_ne_dit_rien_du_compte` |
| Inviter une adresse connue ailleurs | accepté comme une autre, le compte d'ailleurs n'est pas nommé | `test_inviter_une_adresse_d_une_autre_societe_ne_le_dit_pas` |

## 7. Défauts trouvés en écrivant ces tableaux, corrigés

1. Société suspendue : « qui ouvre un droit » donnait encore le nom des administrateurs. Refusé.
2. L'appareil retenu survivait au changement de mot de passe, à « fermer ses appareils » et à la désactivation. Oublié.
3. Un lien redevenait valable si un compte fermé par l'annuaire, le portail ou l'inactivité était rouvert. Fermé.
4. Une clé d'API marchait après le dernier jour d'accès de son auteur. Coupée.
5. Un simple lecteur voyait quels collègues n'ont pas la double vérification. Masqué.
6. Un compte verrouillé répondait plus vite qu'un identifiant inconnu. Même calcul.
7. La liste des accès d'urgence s'arrêtait à 100 : les plus anciens ne se lisaient plus. Lue en entier, page par page (`apps/identity/tests/test_break_glass.py` `test_la_liste_se_lit_en_entier_page_par_page`).

## 8. À trancher, et limites connues

- **À trancher** : la clé d'API d'une personne dont le rôle est réduit reste active, avec ses portées d'origine. La couper arrêterait les outils branchés dessus.
- Inviter n'a pas de limite propre : il faut déjà être gérant connecté.
- Le numéro ajouté à un identifiant (`salma.b2`) laisse deviner que `salma.b` existe quelque part ; les identifiants sont uniques pour toutes les sociétés.
- Les durées réelles n'ont pas été mesurées sur le serveur : l'essai compte les calculs, il ne chronomètre pas.
