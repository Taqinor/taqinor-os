# Notifications, lots 1 à 11 et semaine rejouée — rapport (02/01/2027)

Branche `l5-pp/notifications-lot1`. Aucune pull request, rien sur un serveur. `origin/l5-pp/pr3-lots` fusionnée (d874817975f). Tous les lots constructibles sont faits.

| Lot | Fait : tâche, SHA, preuve |
|---|---|
| 1 | NT-01 50622b38dad `TicketConfieTests` · NT-03 c8c2de52922 `CitationNoteLeadTests` · NT-04 7e659f5c475 `SonPropreGesteTests` · NT-05 b2f82b3a36d `DevisAccepteTests` · NT-06 et D-PP-7 1865842e381, c1a3bf639db `ResumeDuDirecteurTests` |
| 2 | NT-07 0414cffd492 `DroitDeVoirTests` · NT-08 6c1062efdda `LiensVersUnEcranTests` · NT-09 fbee8a9909b `LienServiTests` · NT-10 0e166e4d1c6 (l'onglet, pas la ligne) `test_aud525…` |
| 3 | NT-11 05df4eeda94 · NT-12 7b09a96d7a5 · NT-13 65fe2758ce2 · NT-14 61c05684a12 · NT-15 fe8ad20c064 (`tests_signals`, `tests`, `NotificationBell.test.jsx`) |
| 4 | NT-19 32695d35f8d · NT-20 da668f261ad `GestesTests` · NT-21 a6750f50c38 (en partie) · NT-22 4385984f250 `TraiteesTests` (en partie) · NT-23 28a4cff81af |
| 5 | NT-24 ed12943692b, 8f58f1348a6, ee21e15aadf `RegroupementTests` · NT-25 16f5310090d · NT-26, NT-27 d6ae2a46fe5 · NT-28 2f655661ed4, f67dfc95473 `RetouchesTests` |
| 6 | NT-33 123864d92c1 · NT-29 à NT-32 9f625bf544e, c9fb5db175b `test_couper_une_famille_puis_annuler`, `test_etat_des_canaux…`, `NotificationsPreferences.whatsapp.test.jsx` |
| 7 | NT-34, NT-35, NT-36 f3f14fa7c5f `test_la_liste_complete_cherche_et_continue`, `NotificationBell.test.jsx` · NT-37, NT-38 1ffa726070a |
| 8 | NT-39, NT-40 8313c74fe1d `tests_n1_report_heures_ouvrees` · NT-42, NT-43 92ffdfb7fa1 · NT-41 e3298b534a1 `SansSuiteTests` · revue : C8 c67377c2423 · C2, C3 d7b71d54e91 · C10 74f3de1b42f · C5 : réglages rejoués à 390 px, aucun débord |
| 9 | NT-46 802eab1736f · NT-48 75d535a0df4, f01ff6f3aca · NT-44, NT-45, NT-47 c6dab81d05d `test_chiffres_par_type` |
| 10 | NT-49 c2a2382a6f7 `EnMasseTests` · NT-50 5af21508ed1 `test_un_a_faire_sans_suite_reste` · NT-51 4888075adf5 · NT-53 fe32e01ba97 `CiblesReellesTests` · NT-52 522b86233f0 `AnnoncesPage.test.jsx` |
| 11 | NT-54 1c0e05c5ee2, NT-56 c333ef3adc0 et 9c21f86a053 `NotificationBell.test.jsx` · NT-55 52fd7cd9ea7 `test_trente_jours_sans_ouverture_une_proposition` |
| CI 1832 | **Déjà couverts ici, à prendre tels quels** : les 7 `@action` sans droit et le golden CRM `objet`/`phrase` b418a5410ac · `mes-heures` 72e0c07bd29, 674d878201c, f5f1a4a7a07 (schéma) · `preferences/lot` vide, abonné `facture_reglee`, NT-07 contre la demande de lien d'un Technicien 72e0c07bd29. **Non couverts, laissés au bureau** : `reporter` « semaine » le samedi (409), rappels passés (409), `envoyer_apres_retouches` dans la liste des tâches à la demande. Écran : 28333941794 ; références : 99190d5b0a3 |
| Décisions | D-PP-16 14be5e871d5, 3dcd30706f7 · D-PP-17 599151a4807 · D-PP-18 68bac54d6bf, a368e5a6ea8, b132ff8faa1 · report d'une ligne du résumé 0b12b77b583 |
| Semaine rejouée | 15 défauts vus et corrigés, SEM-01 à SEM-15, un commit et un test chacun ; 14 constats pour d'autres modules. Détail, SHA, tests et captures : `semaine-notifications.md` |

**D-PP-33, pour celui qui déploie : commande choisie (pas une migration).** À lancer une fois, juste après les migrations, heure du déploiement dans `--avant` ; sans `--appliquer` elle compte seulement : `python manage.py classer_anciennes_notifications --avant=2027-01-03T08:00:00+01:00 --appliquer`. Une seconde fois, elle ne fait rien.
**Pas fait.** NT-02 (à Tâches, TT-66). NT-16 à NT-18 (classe A), NT-57 à NT-63 (H), NT-64 et NT-65 (I). NT-21 : « Je la prends » et « Noter la relance », aucune route n'existe dans ce module. NT-22 : chantiers, interventions, contrats et factures annulées se terminent à la main, comme les lignes d'avant la mise en ligne.
**Choix à connaître.**
- « Devis accepté » est « À faire ». Les échéances calculées (garanties, factures…) n'ont ni Terminé ni Reporter : elles partent quand le dossier est traité. Trois informations sonnent encore : le résumé du jour et les deux rendez-vous que chacun règle dans Tâches. Sans magasinier, le stock bas va au Directeur seul.
- Sécurité, mentions et approbations ne se coupent pas, même si la personne les avait coupées avant (maquette des réglages). Leur e-mail reste au choix.
- La pastille de la cloche passe du rouge au bleu (NT-38). Le nom d'un appareil a une seule fonction côté serveur (`authentication/appareils.py`) ; `lireAppareil.js` (Paramètres) en est une seconde à retirer. Une ligne « 50 prospects » n'a pas de rappel et se ferme à la main. Les heures personnelles ne font que réduire celles de la société. « Par département » n'est pas proposé pour une annonce : personne n'y est rattaché.
- NT-55 propose seulement un type reçu 5 fois ou plus en 30 jours ; « Garder » la fait taire. Le son et la densité se règlent par appareil.
**Base.** Migrations additives 0080 à 0092. 0088 et 0091 ont été corrigées sur place : elles ne sont pas sur `main`. **À la fusion** : `l5-pp/pr3-lots` (103e944b976) a sa propre `0091_eventtype_chantier_lien_demande` ; la faire dépendre de `0092_annonce_cibles` et la renuméroter 0093. Conflits à lire, vus par `git merge-tree` : `envois.py`, `views.py`, `views_reglages.py`, `authentication/appareils.py`, `ApprobationsAttentionCard.test.mjs`, `cloche.css` ; les autres sont des documents à régénérer.
## Contrôles
- Écran réel (base d'essai), 1280 ou 1440 et 390 px, clair et sombre : cloche, liste, réglages, annonces, e-mail. Aucun défilement horizontal, 0 erreur axe ; quatre champs de l'onglet du Directeur ont reçu leur nom. L'e-mail affichait en tête une note interne du gabarit (tous les e-mails à l'habillage commun, depuis VX76) et débordait sur un téléphone : corrigé, f01ff6f3aca.
- Version finale : `apps.notifications` 654 tests, 1 rouge dû à ce poste (`test_makemigrations…` ; `makemigrations --check` avait dit « No changes detected », et ce tour ne change aucun modèle). Vitest cloche, liste, push : vert. `apps.reporting`, `apps.installations` et la passation CRM : 4 432 tests, 11 rouges, dont 10 aussi sur `main` ici (ni stockage de fichiers ni migrations) ; le 11e est au Portail (ci-dessous).
- Gardes `backend-lint-fast` et `stage-names` en entier : aucun rouge de ce module (un « flake8 » à moi, corrigé). Pas lancé : e2e `apar`, `asup3`, `aerr4`, `tch2` ; un vrai push sur un vrai téléphone.
## Hors du lot, à transmettre
- **Ventes** : `test_qj1bis_reouvertures…note_et_notifie` rougit, car NT-24 réunit les répétitions en une ligne : compter `Sum('occurrences')`, pas les lignes. `ventes/coherence/notification.py:107` et `reporting` (`controle_integrite.py:86`, `kpi_alertes.py:633`) envoient encore sous le type « récapitulatif ».
- **GED** : `useRecherche.js:30` (paramètre illisible), `LierDialog.jsx:117` (page 1 seule), deux blocs copiés ; 11 lignes à retirer de `palier_seul_dette.txt` (dette périmée) ; dix écrans hors du menu ; deux alertes de sécurité sans lien. **Autres** : `Toaster.test.jsx`, `tachesApi.js:268`, `SettingsAuditFeed.jsx:42`, z-index de `27-parametres-pe.css`.
- **Portail** : `tests_rejeu_lot4b…test_la_creation_passe_par_le_service_du_portail` attend l'appel sans `adresse=` ; `invitation_verifier.json` se dit complet alors que la réponse de la vue n'est pas lisible par `check_api_shapes`. **Serveur** : sans `PUBLIC_BASE_URL`, l'e-mail part sans bouton ni lien de réglage.
## Questions au fondateur
1. D-PP-39 dit « le code de signature seul » ne peut pas se couper. Vaut-elle aussi pour la cloche, où sécurité, mentions et approbations restent toujours envoyées ? (recommandé : non, elle vise les messages aux clients)
2. Le lundi, le Directeur reçoit le récapitulatif du jour et celui de la semaine, avec les mêmes chiffres : n'en garder qu'un ? (recommandé : celui de la semaine)
