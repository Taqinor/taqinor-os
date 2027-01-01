# L5 étape 0 — Tâches et agenda : constats à l'écran

Instrument `http://127.0.0.1:5261`, données de démonstration, date de l'instrument : ven. 1 janvier 2027, vers 17 h (samedi et dimanche non travaillés). Captures dans `captures/`, scripts dans `scripts/`, coût des tâches dans `cout.md`.

Bilan : 24 constats prouvés (4 graves, 11 moyens, 9 mineurs), plus une information d'activation (E0-01).

## Ce que voit chaque rôle (téléphone 390×844 et ordinateur 1440×900)

| Rôle | Tuile « Tâches » sur /apps | Les 13 routes `/taches…` (téléphone) | À la place |
|---|---|---|---|
| rev_directeur | oui | les 13 s'ouvrent (`/projets/1` : « Ce projet n'existe plus. », normal, aucun projet) | — |
| rev_responsable | non | les 13 → « Accès refusé (403) » | CRM > Mes activités, Calendrier |
| rev_commercial | non | les 13 → « Accès refusé (403) » | idem |
| rev_technicien | non | les 13 → « Accès refusé (403) » | idem |

Captures : `tel-<role>-recon-01…14.png`, `desk-<role>-burx-02.png` (ordinateur : `/taches` refusé, avec « Retour à l'accueil »).

Menus du directeur, au téléphone : les 13 routes sont joignables par la barre du bas (Aujourd'hui, À trier, Projets, Agenda), la loupe (Recherche) et le « ⋯ » de chaque onglet (Revue, Rythme, Supprimées, Réglages ; Archive et Modèles depuis Projets seulement). Captures `tel-directeur-deplacer-07…09.png`, `filtres-03.png`.

### TCH-E0-01 [information, pas un défaut] — Trois rôles sur quatre n'ont pas le module
- Gestes : se connecter en rev_commercial / rev_technicien / rev_responsable, regarder /apps, ouvrir /taches et les 12 autres routes.
- Captures : `tel-commercial-recon-01.png`, `-02.png` ; idem `technicien`, `responsable`.
- Constaté : pas de tuile, « Accès refusé (403) … Contactez un administrateur ».
- Nuance : c'est le réglage d'activation choisi (TCH168 : Directeur et Administrateur seuls ; les autres par l'éditeur de rôles). Pas un bug, mais aucune des tâches d'un commercial ou d'un technicien n'est faisable dans le module tant que ce geste n'est pas fait.

## Graves

### TCH-E0-02 [grave] — « Reporter » ne mène pas au même jour selon l'endroit : la fiche reporte à un samedi
- Gestes (directeur, téléphone, ven. 1) : appui long sur une tâche du jour → « Reporter à lun. 4 » ; fermer ; ouvrir la fiche de la même tâche → bouton « Reporter à sam. 2 ». Toucher ce bouton.
- Captures : `tel-directeur-report2-01.png` (menu : lun. 4), `-02.png` (fiche : sam. 2), `-03.png` (après : toast « Reportée à sam. 2 », texte « Demain n'est pas un jour travaillé. », le bouton devient « Reporter à dim. 3 »). Balayage : « Reporter lun. 4 » (`tel-directeur-geste-05.png`).
- Constaté : deux réponses différentes au même mot le même jour ; la fiche envoie sur un jour que l'application dit elle-même non travaillé ; un second toucher pousse au dimanche. Après « Annuler » (`-04.png`), la tâche revient à aujourd'hui mais la phrase « Demain n'est pas un jour travaillé. » reste affichée.
- Attendu : le même jour partout (le prochain jour travaillé, lun. 4).
- Ordinateur, même chose : « Reporter à sam. 2 » sur la fiche, puis « Demain n'est pas un jour travaillé. » et « Reporter à dim. 3 » (`desk-directeur-mes-05.png`, `-06.png`, `desk-directeur-bur-08.png`).

### TCH-E0-06 [grave] — Technicien : « Tout est à jour » juste sous sept lignes « En retard »
- Gestes : se connecter en rev_technicien, ouvrir Mes activités, descendre en bas.
- Captures : `tel-technicien-tech-01.png` (File de travail : 8 lignes), `-02.png`, `-03.png` (bas de page).
- Constaté : « File de travail » liste 8 éléments, 7 « En retard » (échéances du 28 au 31/12) et 1 du jour ; juste en dessous, « Mes activités — Aucune activité planifiée — Tout est à jour — belle journée pour poser des panneaux. »
- Attendu : ne pas annoncer « tout est à jour » tant que des éléments en retard sont à l'écran.
- Ordinateur, même constat : « Tout est à jour » sous 8 lignes dont 7 « En retard » (`desk-technicien-burx-01.png`, bas de page).

### TCH-E0-07 [grave] — Au téléphone, « Ouvrir », « Reporter » et « Fait » sont hors de l'écran
- Gestes (commercial, 390 px) : Mes activités ; regarder la ligne d'une activité ; il faut faire glisser le tableau vers la droite.
- Captures : `tel-commercial-act-01.png` (aucun bouton visible sur la ligne), `tel-commercial-fait-01.png` (les boutons après glissement ; les colonnes Type et Résumé sont alors sorties de l'écran), `tel-technicien-tech-01.png` (File de travail : pastille et « Ouvrir » coupées).
- Constaté : tableaux de 541 px et 642 px dans 390 px ; on ne voit jamais à la fois de quoi il s'agit et le bouton. « Reporter » ouvre un champ date coupé (« 01/01/202… », « Annu… », `-act-02.png`), prérempli à aujourd'hui, sans raccourci « demain » ni « lundi ».
- Attendu : une ligne par activité avec ses actions visibles, et un report en un toucher.

### TCH-E0-03 [grave] — Depuis la fiche d'un lead ouverte normalement, impossible de créer ou voir une tâche liée
- Gestes (directeur, téléphone puis bureau) : CRM → Leads → toucher la carte « Idrissi Mehdi » ; chercher le bouton ✓+ « Tâches liées à cette fiche ». Puis ouvrir `/crm/leads?lead=2398` (adresse utilisée par la cloche).
- Captures : `tel-directeur-lead-tache-01.png`, `-02.png`, `desk-directeur-lead-tache-01.png`, `-02.png`, `tel-directeur-lead-autres-02.png` (menu « ⋯ » de la fiche).
- Constaté : depuis le pipeline le bouton n'existe pas ; avec `?lead=` il est dans l'en-tête mais recouvert par la fiche (mesuré : un toucher à son centre atteint la fiche). Le « ⋯ » de la fiche n'a pas d'entrée tâche. Le bouton n'est utilisable que sur `/crm/leads/2398` (`tel-directeur-lead-autres-01.png`), adresse où le pipeline ne mène pas.
- Attendu : « Nouvelle tâche liée » dans la fiche du lead telle qu'on l'ouvre.

## Moyens

### TCH-E0-08 [moyen] — « Fait » efface la ligne sans « Annuler » ni liste des faites
- Gestes (commercial) : créer une tâche personnelle dans « Ma file », toucher « Fait ».
- Captures : `tel-commercial-fait-01.png` (avant), `-02.png` (350 ms après), `-03.png` (2 s après).
- Constaté : la ligne disparaît tout de suite ; ni message, ni « Annuler », ni section « Terminées » sur l'écran. Un toucher de travers ne se rattrape pas d'ici. Le module Tâches, lui, propose « Faite · Annuler ».
- Attendu : « Annuler » quelques secondes, et un endroit où revoir ce qui a été fait.

### TCH-E0-17 [moyen] — Le collègue à qui on confie une activité n'est pas prévenu
- Gestes : directeur → lead 2398 → Activités → Planifier une activité → Assigné à rev_commercial → « essai-l5-etape0-assign » → Créer (6 clics, 5,1 s de script) ; se connecter en rev_commercial, ouvrir la cloche.
- Captures : `desk-directeur-assign-01…03.png`, `tel-commercial-recu-01.png` (aucune pastille), `-02.png` (cloche : deux « Nouveau lead assigné » anciens, rien sur l'activité), `-03.png`, `-04.png`.
- Constaté : l'activité est bien dans Mes activités et au Calendrier (« essa… »), mais sans notification ; un lead assigné, lui, en a une. Dans « File de travail » elle apparaît sans le nom du lead (le nom est dans la colonne hors écran du second tableau).
- Attendu : une notification « X vous a confié : … » et le nom du lead sur la ligne.

### TCH-E0-22 [moyen] — une tâche déjà posée sur l'agenda ne se déplace pas à la souris
- Gestes : Agenda > Semaine, glisser le bloc « …-date » (sam. 2 10:00) sur mer. 30 à 14:00 ; glisser le bloc de 19:00 vers 17:00 ; en vue Jour, glisser le bloc de 19:00 vers 15:00.
- Capture : `captures/desk-directeur-agw-02.png`, `desk-directeur-agx-03.png`, `desk-directeur-agy-02.png` (le bloc n'a pas bougé, aucun appel d'enregistrement).
- Contrôle : avec le même geste, une tâche de la colonne « À placer » se pose bien sur 19:00 (`desk-directeur-agd-01.png`).
- Ce qui arrive : rien ne bouge. Pour changer l'heure il faut ouvrir la tâche et passer par sa puce de date, ou connaître « Maj+↓ » (+15 min), visible seulement dans l'aide « ? » (`desk-directeur-agy-04.png`).
- Attendu : on glisse le bloc, comme on l'a glissé pour le poser (l'écran dit lui-même « Glisse une tâche sur un créneau »).

### TCH-E0-21 [moyen] — l'agenda arrive déjà défilé ; le titre, « Jour / Semaine / Mois » et « Ajouter une tâche » sont hors de l'écran
- Gestes : Tâches > Aujourd'hui, puis « Agenda » dans le menu de gauche.
- Capture : `captures/desk-directeur-agb-01.png` (à l'arrivée), `desk-directeur-agb-02.png` (après avoir remonté à la molette), `desk-directeur-agb-03.png` (vue Semaine, même chose).
- Ce qui arrive : la page s'ouvre sur 13:00, défilée de 758 px sur une hauteur visible de 848 px. On ne voit ni « Agenda », ni la date, ni le choix Jour/Semaine/Mois/À venir, ni « Mes agendas ». En Semaine, elle se redéfile à 10:00 et les boutons disparaissent à nouveau.
- Attendu : le défilement vers l'heure courante se fait dans la grille ; les commandes restent visibles.

### TCH-E0-18 [moyen] — Hors ligne, deux messages qui se contredisent, et cocher n'est pas gardé
- Gestes : couper les écritures, + → « essai-l5-etape0-panne » → Ajouter, puis cocher une tâche.
- Captures : `tel-directeur-panne-08.png`, `-09.png`, `-10.png`.
- Constaté : « Hors ligne : gardée, elle partira dès le retour du réseau » et, en même temps, « Connexion perdue. Vérifiez le réseau, puis réessayez. » (on risque de la retaper et de la créer en double). La coche, elle, n'est pas gardée : la tâche reste ouverte avec « … réessayez ».
- Attendu : un seul message ; la coche mise en file comme l'ajout.

### TCH-E0-20 [moyen] — Un rappel peut être posé dans le passé sans un mot
- Gestes (directeur, téléphone, vers 17 h 20) : fiche d'une tâche du jour → « Plus » → Rappel « Le jour même », heure proposée 09:00 → « Poser le rappel ».
- Captures : `tel-directeur-rappel-01.png`, `-02.png`, `-03.png`.
- Constaté : « Rappel posé aujourd'hui à 09:00 », la fiche affiche « aujourd'hui 09:00 » comme un rappel à venir. Il ne sonnera jamais. L'heure proposée est déjà passée.
- Attendu : proposer une heure future, ou refuser en disant « 09:00 est passée ».

### TCH-E0-12 [moyen] — La tâche qu'on vient de reporter revient aussitôt « Proposé pour aujourd'hui »
- Gestes : ouvrir la tâche en retard (échéance 28/12), « Reporter à sam. 2 », fermer.
- Capture : `tel-directeur-apres-report-01.png`.
- Constaté : message « Reportée à sam. 2 » et, au même écran, la même tâche sous « Proposé pour aujourd'hui » avec la pastille « Aujourd'hui » ; bandeau « 1 tâche proposée pour atteindre 5 — Garder celle-ci » (5 quoi ? rien ne l'explique). On croit que le report n'a pas pris.
- Attendu : une tâche reportée à la main ne revient pas le jour même ; au minimum une phrase qui dit pourquoi.

### TCH-E0-04 [moyen] — La fiche d'une tâche liée ne montre pas à qui elle est liée
- Gestes (directeur, téléphone) : créer « essai-l5-etape0-lead rappeler demain » depuis `/crm/leads/2398`, la retrouver par la loupe, l'ouvrir.
- Captures : `tel-directeur-lien-01.png` (fiche : aucun lien), `-02.png` (« Plus » déplié), `-03.png` (la ligne de résultat, elle, montre « Mehdi Idrissi — Casablanca »).
- Constaté : « Lié à : Mehdi Idrissi » est rangé dans « Plus », sous Rappel, Répéter, Étiquettes, Durée, En attente de, Jalon ; le libellé de « Plus » ne l'annonce pas.
- Attendu : le lead visible en haut de la fiche, à toucher pour y revenir.
- La même fiche propose « Reporter à dim. 3 » (voir TCH-E0-02).
- Ordinateur : même fiche sans le lead, alors que la ligne de résultat à côté le montre (`desk-directeur-bur-08.png`).

### TCH-E0-16 [moyen] — « Planifier » à côté de « Sans prochaine action » ne planifie pas
- Gestes (directeur, bureau) : ouvrir le lead 2398 ; dans la colonne de gauche, « Prochaine action : Sans prochaine action · Planifier ».
- Captures : `desk-directeur-assigner-01.png` (fenêtre ouverte), `-02.png` (onglet Activités), `desk-directeur-planif-01.png` (le vrai formulaire).
- Constaté : « Appliquer un plan d'activité — Aucun plan d'activité actif. Créez en un dans Paramètres. » avec le seul bouton « Annuler ». La création d'une action est ailleurs : onglet « Activités » → « + Planifier une activité ». (Données de démonstration : aucun plan configuré.)
- Attendu : « Planifier » ouvre le formulaire d'activité.

### TCH-E0-23 [moyen] — le Calendrier des trois rôles sans module n'a que le mois
- Gestes : commercial, responsable, technicien > CRM > Calendrier.
- Capture : `captures/desk-commercial-cal-01.png`, `desk-responsable-burx-04.png`, `desk-technicien-burx-04.png`.
- Ce qui arrive : aucune vue Jour ni Semaine, aucune heure ; les titres sont coupés (« Pose — CHT-202612-00… », « Proposer le contrat d'ent… ») et le reste est replié en « +2 », « +6 ».
- Attendu : voir sa journée et sa semaine (le technicien : ses poses d'aujourd'hui avec leur titre entier).
- Téléphone : les titres tombent à 3 ou 4 lettres, « Rela… », « essa… », « Pose » (`tel-commercial-chem-05.png`, `tel-technicien-chem-05.png`).

### TCH-E0-13 [moyen] — Aucun filtre « En retard »
- Gestes : loupe → « Plus de filtres ».
- Captures : `tel-directeur-filtres-01.png`, `-02.png`.
- Constaté : Aujourd'hui, À revoir, 7 prochains jours, Sans date, En attente, Avec échéance, Plus tard ; rien pour « en retard ». De même, « Faites cette semaine » existe mais pas « la semaine dernière ».
- Attendu : « En retard » parmi les puces de premier niveau.

## Mineurs

### TCH-E0-11 [mineur] — Après un ajout daté d'un autre jour, « Ajoutée » ne dit pas où
- Gestes : + → « essai-l5-etape0-date demain 10h » → Ajouter.
- Captures : `tel-directeur-date-02.png`, `-06.png`.
- Constaté : message « Ajoutée · Annuler » ; la tâche n'est nulle part à l'écran (elle est à samedi). Un ajout du jour dit « Ajoutée à Aujourd'hui ».
- Attendu : « Ajoutée à sam. 2, 10:00 ».
- Ordinateur, même message « Ajoutée » (`desk-directeur-bur-05.png`).
- Atténuation : la puce montre le jour avant l'ajout (`tel-directeur-puce-01.png`) ; c'est après qu'on ne sait plus où est la tâche.

### TCH-E0-09 [mineur] — Une « tâche personnelle » sans date est classée « À venir »
- Gestes (commercial) : « Ma file », taper le titre, Ajouter (2 touchers, 1,7 s).
- Captures : `tel-commercial-afaire-02.png`, `-03.png`.
- Constaté : la tâche qu'on vient de noter apparaît en dernier, « À venir », échéance « — », type « — » ; rien ne la distingue d'une chose prévue plus tard.
- Attendu : « Sans date », ou aujourd'hui par défaut (ce que fait le module Tâches).

### TCH-E0-15 [mineur] — Pas de report « semaine prochaine » : au moins cinq gestes
- Gestes : appui long → « Choisir un jour » → « Calendrier… » → champ date natif → valider/fermer. Demain ou lundi : deux gestes.
- Captures : `tel-directeur-report-01.png`, `-02.png` (feuille « Quand ? » : Aujourd'hui, Demain, Ce soir, Reporter à lun. 4, Calendrier…, Plus tard, Sans jour).
- Constaté : pas de raccourci « Semaine prochaine ». Un vendredi, « lun. 4 » la couvre ; les autres jours, non.

### TCH-E0-25 [mineur] — annuler une activité d'une fiche lead : la croix est hors de la colonne, et l'activité supprimée reste affichée à gauche
- Gestes (ordinateur 1440) : `/crm/leads/2398` > onglet Activités > croix « ✕ » de la ligne > « Supprimer ».
- Capture : `captures/desk-directeur-netd-01.png` (pas de croix visible), `desk-directeur-netd-02.png` (visible seulement après avoir fait glisser la colonne sur le côté), `desk-directeur-netd-04.png` (« 0 activité ouverte » à droite, mais « Prochaine action : essai-l5-etape0-assign » à gauche).
- Après rechargement, la gauche dit bien « Sans prochaine action » (`desk-directeur-nete-01.png`).
- Attendu : la croix visible avec Fait et Reporter ; la gauche mise à jour en même temps.

### TCH-E0-14 [mineur] — En vue Semaine, toucher une tâche ouvre le jour, pas la tâche
- Gestes : Agenda → Semaine → toucher (ou appui long) le nom d'une tâche.
- Captures : `tel-directeur-semaine-geste-02.png`, `tel-directeur-deplacer-06.png`.
- Constaté : on passe en vue Jour ; il faut retoucher. L'appui long ne marche qu'une fois en vue Jour.

### TCH-E0-24 [mineur] — cliquer une activité du calendrier ouvre la liste générale, pas l'activité
- Gestes : commercial > Calendrier > cliquer « essai-l5-etape0-assign » le 1er janvier.
- Capture : `captures/desk-commercial-cal-03.png` (on arrive sur `/activites`, rien n'est surligné).
- Attendu : l'activité cliquée, ou la fiche du lead concerné.

### TCH-E0-19 [mineur] — Erreur serveur : « Réessayer » sur Aujourd'hui et Agenda, mais pas sur À trier, Projets, Recherche
- Gestes : faire répondre 500 à l'API, ouvrir chaque écran (Recherche : taper « essai »).
- Captures : `tel-directeur-panne-03.png`, `-05.png` (bandeau « Pas à jour · Réessayer », bien) ; `tel-directeur-panne2-01.png`, `-02.png`, `-03.png` (texte rouge seul, collé au bord gauche sur À trier et Recherche, répété deux fois sur À trier ; aucun bouton).
- Attendu : le même bandeau avec « Réessayer » partout.

### TCH-E0-05 [mineur] — Au téléphone, le bouton ✓+ écrase le titre de l'en-tête
- Gestes : ouvrir `/crm/leads/2398` en 390 px.
- Capture : `tel-directeur-lead-creer-05.png`.
- Constaté : « CRM / Leads » est réduit à « C » et « L. ».
- Attendu : titre lisible.

### TCH-E0-10 [mineur] — Dates écrites « 2027-01-01 » et titre d'en-tête coupé
- Captures : `tel-commercial-alt-02.png`, `tel-technicien-alt-02.png`, `tel-technicien-tech-01.png`.
- Constaté : échéances en format informatique (le reste de l'ERP écrit « ven. 1 » ou « 01/01/2027 ») ; l'en-tête affiche « Mes a… » et « Calen… ».
- Même format sur la fiche du lead : « échéance 2027-01-01 » (`desk-directeur-assign-03.png`).

## Ce qui est bon et à ne pas casser

- Noter en trois touchers (tuile, +, Ajouter), curseur déjà dans le champ, « Ajoutée à Aujourd'hui · Annuler » ; à l'ordinateur « n », titre, Entrée.
- Dates en langage courant reconnues et montrées en puces avant d'ajouter : « demain 10h » → « sam. 2 janv. · 10:00 », « lundi prochain » → « lun. 4 janv. » (`tel-directeur-puce-01…03.png`, `desk-directeur-puce-01…03.png`, vérifié sans rien enregistrer) ; une date passée est signalée « Date passée. ».
- Cocher : cible de 44 px, « Faite · Annuler » ; sur une récurrente, « Faite · prochaine ven. 8 ».
- Appui long et balayage au téléphone, avec le jour écrit sur le bouton.
- Ajout hors ligne mis en attente puis bien envoyé au retour du réseau.
- Serveur en erreur : Aujourd'hui et Agenda gardent la liste en mémoire avec « Pas à jour · Réessayer ».
- Les lignes de recherche montrent le lead lié.
- « Planifier ma semaine » : toucher une tâche puis un jour, « Placée mer. 6 · Annuler ».
- Ordinateur : glisser depuis « À placer » (« Placée à 19:00 · Annuler »), fiche en panneau latéral qui laisse la liste visible.
- Supprimer demande confirmation ; « Supprimées » garde 30 jours avec « Restaurer ».
- Calendrier de l'ERP : glisser une activité ouvre « Déplacer … du 01/01 au 04/01 ? » avant d'agir (`desk-commercial-cal-02.png` ; j'ai annulé).
- Écrans vides clairs, avec l'action suivante proposée (« Colle ou dicte tes listes », « Rien à trier · Voir mes projets », « Aucun projet · Nouveau projet », « Rien ce jour-là », « Rien de supprimé »).

## À vérifier (vu, pas prouvé comme défaut)

- La liste « Assigné à » d'une activité propose `demo_portail` (`desk-directeur-assign-01.png`). Si c'est un compte client du portail, il n'a rien à y faire.
- La cloche du commercial affichait « 2 » avant et plus rien à la fin : les comptes sont partagés avec d'autres relecteurs, je n'en conclus rien.

## Pas essayé, et pourquoi

- « Mon iPhone » et les notifications poussées (plan du matin, revue du soir) : pas d'appareil réel.
- Copilote et dictée ; « Coller mes listes » (D-TCH-4) : non joués.
- Abonnement à un agenda externe : aucun agenda à brancher.
- Le module Tâches avec un autre rôle que directeur : 403, et changer un rôle était interdit.
- Partage de tâche entre personnes dans le module : il n'existe pas (D-TCH-1).
- Récurrence dans les « À faire » de l'ERP : non essayée.
- Les parcours au téléphone des « Mes activités » ont été joués avec le commercial et le technicien ; le responsable n'a été vu qu'à l'accès (téléphone) et sur ordinateur.
- Vitesse réelle : les secondes de `cout.md` sont des temps de script.

## Nettoyage

- 12 tâches d'essai du module supprimées par l'interface (recherche « essai-l5 » : « Rien pour »). Elles restent 30 jours dans « Supprimées » avec « Restaurer » ; l'historique « Derniers gestes » reste.
- Activité `essai-l5-etape0-assign` (lead Idrissi, n° 2398) supprimée ; la fiche dit « Sans prochaine action ».
- Restent : deux activités personnelles « faites » du commercial (`essai-l5-etape0-afaire-commercial` et `-2`), sans écran pour les retrouver ni les supprimer.
- Les éléments « essai-notif-… » vus à l'écran appartiennent à un autre relecteur : non touchés.
