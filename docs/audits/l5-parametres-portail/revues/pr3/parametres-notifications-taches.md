# PR 3 : critique Paramètres, Notifications, Tâches

Dépôt lu : `C:\dev\taqinor-os\.claude\worktrees\l5pp-pr3`, `git diff origin/main...HEAD`. La tête est passée de `2bfd14ea80` à `f519252756` pendant la revue (un commit, défauts en base sur des colonnes neuves, sans effet sur les constats). Aucun fichier du produit modifié.

## Bloque le merge

### 1. Une ligne reportée par le Directeur ne revient jamais (NT-20 contre D-PP-7)

- Où : `backend/django_core/apps/notifications/gestes.py::reporter` (l.74-90), `services.py:846`, `resume_directeur.py::en_attente` (l.61-65).
- Cause : `reporter` pose `programmee_pour` mais laisse `au_resume=True`. `livrer_notifications_differees` ne prend que `au_resume=False`, et le résumé de 7 h 30 reprend la ligne comme si elle n'avait jamais été montrée.
- Scénario : le Directeur touche « Reporter » sur une ligne issue du résumé (stock bas, etc.).
  - Reportée à lundi 8 h 30 : `livrer` rejoué à +30 jours rend `delivered= 0 still hidden= True`.
  - Si un résumé passe ensuite : `after next digest: programmee_pour= None read= True`. La ligne est marquée lue, elle ne sonne jamais.
- Preuve : tests jetables hors dépôt (`scratchpad\critpar\crit_resume.py`, SQLite), sorties `reporter 200 {'retour': 2027-01-04 08:30}` puis les deux lignes ci-dessus.
- Correctif : dans `reporter`, `notif.au_resume = False` et ajouter `'au_resume'` à `update_fields`. Test : Directeur, ligne `au_resume`, reporter, balayage après l'heure, la ligne est visible et non lue.

## À corriger vite

### 2. Deux écrans « appareils » dans le même menu, avec deux listes différentes (TP-01 et D-PP-18)

- « Mon compte » : `pages/parametres/MonCompte.jsx:43` (`SessionsActives sobre`), `GET /auth/sessions/`, toutes les séances non révoquées, expirées comprises, nom lu par `lireAppareil.js`, date de dernière activité.
- « Mes appareils » : `features/auth/MesAppareilsPage.jsx:19`, `GET /auth/mes-appareils/` (`authentication/appareils.py:49`), seulement les séances encore ouvertes, nom lu par `appareils.py::nom_appareil`, date de connexion et adresse IP.
- Concret : la même personne voit un nombre d'appareils et des noms différents d'un écran à l'autre, depuis le même menu d'avatar. La révocation est la même route.
- Garder « Mes appareils » (décision D-PP-18, l'alerte « nouvel appareil » y mène, le filtre est le bon).
- Correctif le plus petit : dans `MonCompte.jsx`, remplacer `SessionsActives` par un lien vers `/mes-appareils`. Ensuite la variante `sobre` n'a plus d'usage. L'onglet Paramètres « Sécurité du compte » (`SecuriteCompteSection.jsx:498`) reste une troisième vue de la même liste.

## Peut attendre

3. D-PP-16 partiel : `apps/notifications/destinataires.py::destinataires_par_defaut` (l.89-92) n'ajoute le magasinier que s'il existe un Directeur. Sans compte Directeur, « stock bas » va aux responsables et le magasinier ne reçoit rien. Correctif : ajouter le magasinier dans les deux branches. Le repérage par nom de rôle « Magasinier » casse aussi si le rôle est renommé.
4. TP-08 partiel (« chaque page à bouton ») : `ReliabilitySettingsPage.jsx`, `UxParametresPage.jsx` et `ReglesAttributionEditor.jsx` ont un bouton Enregistrer et aucune garde de saisie (`grep -cE "useNavigationGuard|useDirtyGuard|useBrouillonGarde|beforeunload"` : 0, et 0 aussi dans `useFormulaireReglages.js` et `EtatsSection.jsx`). Correctif : `useBrouillonGarde` comme dans Achats et Gammes.
5. TP-39 partiel : `ParametresEntreprise.jsx::saveNiveaux` rappelle `loadNiveaux()` même quand un niveau est refusé, ce qui efface la saisie refusée. Présent sur `main` (l.588). Correctif : ne relire que si tout a réussi.

## Verdicts

- ok : NT-01 (test relancé), NT-07, NT-13, NT-19, NT-21, NT-22, D-PP-7 (routage), D-PP-17, D-PP-18, TP-01 (voir constat 2), TP-07, TP-14, TP-19, TP-28, TP-42, TP-44, TP-45, TP-46. Soit 18, par lecture sauf mention.
- partiel : NT-20, D-PP-16, TP-08, TP-39. Soit 4.
- Tâches : aucune règle qui verrouille une tâche, chemins Celery bornés à la société, pas de défaut trouvé à la lecture du diff (ATCH4, 8, 11, 12, 14, 69, balayage, liens, rappels). Les 1 914 tests annoncés n'ont pas été relancés.
- Tests retirés : seuls les quatre onglets de la cloche (réécriture demandée par NT-19) et quelques assertions changées par la spec ; aucun affaiblissement vu.
- Tests relancés : `apps.notifications.tests_traitees` et `tests_signals.TicketConfieTests`, 6 sur 6.

## Non couvert

- Aucun test front relancé (pas de `node_modules` dans ce dépôt), aucun écran réel, pas de Docker ni de PostgreSQL.
- Non vérifiés ligne à ligne : TP-02 à 06, 09 à 12, 15 à 18, 21 à 24, 35, 36, 43 ; NT-03 à 05, 08 à 12, 14 à 18, 23 ; lignes TT de Tâches et ATCH restants ; D-PP-4 ; la migration `records/0015`.
- Sécurité : laissée à l'autre critique, rien rencontré à signaler.

## OPTIONNEL

- Une approbation en attente paraît deux fois dans « À faire » (ligne et carte) et compte pour deux ; le double compte existe sur `main`.
- Un rappel produit (`INCIDENT_CRITICAL`, `stock/services_wms.py:1670`) attend 7 h 30 chez le Directeur : conforme à la lettre de D-PP-7, à confirmer.
- « Péremption proche » ne va plus qu'au résumé du Directeur ; D-PP-16 ne parle que du stock bas.
- Résumé coupé dans la cloche après masquage : les lignes masquées restent cachées.
- Ramadan : relance et bilan du soir tombent tous deux à 14 h 45, le bilan est perdu (`moteur/sollicitations.py::heure_effective`).
