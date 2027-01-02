# Notifications, lots 1 à 7 — rapport (01/01/2027)

Branche `l5-pp/notifications-lot1`. Aucune pull request, rien sur un serveur. `origin/l5-pp/pr3-lots` fusionnée (81ea303e691).

| Lot | Fait : tâche, SHA, preuve |
|---|---|
| 1 | NT-01 50622b38dad `TicketConfieTests` · NT-03 c8c2de52922 `CitationNoteLeadTests` · NT-04 7e659f5c475 `SonPropreGesteTests` · NT-05 b2f82b3a36d `DevisAccepteTests` · NT-06 et D-PP-7 1865842e381, c1a3bf639db `ResumeDuDirecteurTests` |
| 2 | NT-07 0414cffd492 `DroitDeVoirTests` · NT-08 6c1062efdda `LiensVersUnEcranTests` · NT-09 fbee8a9909b `LienServiTests` · NT-10 0e166e4d1c6 (l'onglet, pas la ligne) `test_aud525…` |
| 3 | NT-11 05df4eeda94 · NT-12 7b09a96d7a5 · NT-13 65fe2758ce2 · NT-14 61c05684a12 · NT-15 fe8ad20c064 (`tests_signals`, `tests`, `NotificationBell.test.jsx`) |
| 4 | NT-19 32695d35f8d · NT-20 da668f261ad `GestesTests` · NT-21 a6750f50c38 (en partie) · NT-22 4385984f250 `TraiteesTests` (en partie) · NT-23 28a4cff81af |
| 5 | NT-24 ed12943692b, 8f58f1348a6, ee21e15aadf `RegroupementTests` · NT-25 16f5310090d · NT-26, NT-27 d6ae2a46fe5 · NT-28 2f655661ed4, f67dfc95473 `RetouchesTests` |
| 6 | NT-33 123864d92c1 · NT-29 à NT-32 9f625bf544e, c9fb5db175b `test_couper_une_famille_puis_annuler`, `test_etat_des_canaux…`, `NotificationsPreferences.whatsapp.test.jsx` |
| 7 | NT-34, NT-35, NT-36 f3f14fa7c5f `test_la_liste_complete_cherche_et_continue`, `NotificationBell.test.jsx` · NT-37, NT-38 1ffa726070a |
| Décisions | D-PP-16 14be5e871d5, 3dcd30706f7 · D-PP-17 599151a4807 · D-PP-18 68bac54d6bf, a368e5a6ea8, b132ff8faa1 · report d'une ligne du résumé 0b12b77b583 |

**Pas fait.** NT-02 (à Tâches, TT-66). NT-16 à NT-18 (classe A), NT-57 à NT-63 (H), NT-64 et NT-65 (I). NT-21 : « Je la prends » et « Noter la relance », aucune route n'existe dans ce module. NT-22 : chantiers, interventions, contrats et factures annulées se terminent à la main, comme les lignes d'avant la mise en ligne.
**Choix à connaître.**
- « Devis accepté » est « À faire ». Les échéances calculées (garanties, factures…) n'ont ni Terminé ni Reporter : elles partent quand le dossier est traité.
- Trois informations sonnent encore : le résumé du jour et les deux rendez-vous que chacun règle dans Tâches. Sans magasinier, le stock bas va au Directeur seul.
- Sécurité, mentions et approbations ne se coupent pas, même si la personne les avait coupées avant (maquette des réglages). Leur e-mail reste au choix.
- La pastille de la cloche passe du rouge au bleu (NT-38 : le rouge aux seules alertes).
- Le nom d'un appareil a une seule fonction côté serveur (`authentication/appareils.py`) ; `lireAppareil.js` (Paramètres) en est une seconde à retirer.
- Écarts avec la maquette : « Reçu ces 7 derniers jours » est NT-47, « Changer mes heures » est NT-40 ; toutes les familles sont visibles d'emblée.
**Base.** Migrations additives 0080 à 0087 ; l'index du dossier est posé sans blocage (0087).
## Contrôles
- Écran réel (base d'essai), 1440 et 390 px, clair et sombre : cloche, liste et réglages sans défilement horizontal, 0 erreur axe. Dix touches J K E H U Z jouées ; une arrivée ne déplace rien (0 px).
- Derniers rejeux : `tests` et `tests_sol14` 99 OK, `tests_signals` et coutures CRM 59 OK, vitest cloche, réglages et push 316 OK. Forme du code, locataires, `get_or_create` : OK.
- Rouges dus à ce poste, pas au code : `test_makemigrations_notifications_sans_changement`, `test_ntdmo22…`, `tests_cad101_piece_recue` (ni migrations ni stockage de fichiers ici).
## Pas lancé
Les parcours e2e `apar`, `asup3`, `aerr4`, `tch2` (relus et passés à eslint seulement) ; un vrai push sur un vrai téléphone.
## Hors du lot, à transmettre
- Gardes rouges d'autres modules : `Toaster.test.jsx` (DT-18), `tachesApi.js:268`, `SettingsAuditFeed.jsx:42`, dix écrans GED hors du menu (D-PP-13), `compta/portail_docs` (PT-06), `invitation_verifier.json` (Portail), fichiers de test de Paramètres.
- Deux alertes de sécurité GED partent sans lien. La page Approbations montre toujours tout.
## Question au fondateur
À la mise en ligne, toutes les vieilles lignes non lues rempliront « À faire ». Les classer toutes d'un coup, juste avant ? (recommandé)
