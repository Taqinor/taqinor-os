# Tâches et agenda : tri des travaux

Classes (`.claude/skills/go-deep/L5.md` § 3) : A déjà prouvé par un test nommé ; B à voir à l’écran ; C test serveur à écrire ; D défaut réel ; E texte périmé ; F donnée manquante ; G tâche chapeau ; H attend une décision du fondateur ; I vraie personne, vrai téléphone ou production ; J service externe en panne. Seules B, C, D vont aux agents.

Ici, D veut dire : comportement demandé absent ou faux, vu à l’écran à l’étape 0 ou lu dans le code (parfois par la synthèse, dit sur la ligne). Aucun test n’a été lancé pour ce tri ; les A sont des propositions à confirmer par un `verificateur-leger`.

Les 43 lignes ATCH ouvertes de `docs/plans/PLAN_TACHES.md` ont été lues contre le code : tests nommés et titres de tests absents, aucune trouvée déjà faite (ATCH71, test instable, ne se vérifie pas par lecture). Leur « fait quand » est recopié du titre de la tâche ; le détail reste dans le plan.

Chemins : `F/` = `frontend/src/features/taches/` ; `P/` = `frontend/src/pages/taches/` ; `B/` = `backend/django_core/apps/taches/`.

Compte : 120 lignes. A = 3 ; B = 19 ; C = 0 ; D = 87 ; E = 1 ; F = 0 ; G = 3 ; H = 4 ; I = 3 ; J = 0.

| id | Travail (phrase observable) | Source | Fait quand | Fichiers probables | Taille | Classe | Lot |
|---|---|---|---|---|---|---|---|
| TT-01 | Montrer dans la coquille chaque geste hors ligne refusé par le serveur, avec son motif et « Abandonner » | ATCH1 (P1) ; code : `CoquilleTaches` ne lit jamais `refusees` | un ajout hors ligne refusé (403) laisse « Non envoyée : <motif> · Abandonner » à l'écran jusqu'à l'abandon, au lieu d'un compteur retombé à 0 | F/coquille/CoquilleTaches.jsx | S | D | 1 |
| TT-02 | Rendre `taches/{id}/planifier/` idempotent par `Idempotency-Key` et faire porter au rejeu hors ligne d'un report la clé de son op | ATCH2 (P1) ; code : `TachePlanifierVue` sans idempotence, `planifierTache` sans clé | un report appliqué dont la réponse s'est perdue, rejoué avec la même clé, rend la réponse gardée (200) au lieu d'un 409 `conflit_version` | B/views/taches.py, F/api | M | D | 1 |
| TT-03 | Rejouer la file hors ligne de Tâches une op à la fois, en enchaînant les passes ; fini quand, dans une file [report t11, report t12] où t12 répond 503 trois fois, t11 part une seule fois et sort de la file, et que seule t12 finit marquée « Serveur indisponible » | ATCH3 (P1) ; code : `creerFile` sans `maxBatch` (200 par défaut) | voir la tâche | F/horsligne/captureQueue.js | S | D | 1 |
| TT-04 | Fondre en un seul geste deux reports hors ligne de la même tâche | ATCH4 (P1) ; code : `enfilerReport` ne jette pas le report précédent | deux « Reporter » hors ligne de t11 (au 07/12 puis au 09/12, lock_version 5 du cache) laissent une seule op en file et que le rejeu pose le 09/12 sans conflit | F/horsligne/captureQueue.js | S | D | 1 |
| TT-05 | Vider aussi, après un « Tout effacer » réussi, ce que l'appareil garde de Tâches (file hors ligne, conflits, journée et projets en cache, brouillons) et le dire dans le dialogue | ATCH5 (P2) ; code : aucun `viderAppareil` | un ajout encore en file n'est plus recréé au rejeu suivant et que la journée en cache n'est plus lisible | F/horsligne, page Réglages | M | D | 1 |
| TT-06 | Ne jamais rejouer sous la société active un geste hors ligne fait dans une autre société | ATCH6 (P2) ; code : `rejouerUne` compare le seul compte | une op faite en société 1 n'appelle aucune route pendant que la société 2 est active, reste en file marquée « Faite dans une autre société : elle partira quand tu y reviendras. » et part une fois revenu en société 1 | F/horsligne/captureQueue.js | M | D | 1 |
| TT-07 | Ranger par société les caches hors ligne de Tâches (journée, projets) | ATCH7 (P2) ; code : clés de cache sans société | la journée gardée en société 1 n'est jamais relue sous la société 2 du même compte et que « dernière synchro » est celle de la société active | F/horsligne/cacheJournee.js, cacheProjets.js | S | D | 1 |
| TT-08 | Dire au montage de la coquille, comme au retour du réseau, qu'une action d'un autre compte a été retirée de la file | ATCH8 (P2) ; code : le rejeu au montage ignore `jetees` | une op du compte 7 rejouée au montage sous le compte 8 montre une fois « Une action d'un autre compte a été retirée de la file. » | F/coquille/CoquilleTaches.jsx | S | D | 1 |
| TT-09 | Garder un conflit de version d'une op hors ligne au-delà d'un rechargement ; fini quand, après rechargement, l'op en `conflit_version` revient au bandeau « Garder la mienne · Prendre l'autre » avec l'heure de l'autre appareil, même si une autre op attend | ATCH9 (P2) ; code : conflits gardés en mémoire seulement | voir la tâche | F/horsligne/captureQueue.js | M | D | 1 |
| TT-10 | Prendre « aujourd'hui » au jour de Casablanca dans tout le module Tâches | ATCH12 (P2) ; code : `aujourdhuiIso` prend l’heure du téléphone | `aujourdhuiIso()` rend 2026-12-06 à l'instant 2026-12-05T23:30Z quel que soit le fuseau de l'appareil | F/lib/textes.js | M | D | 1 |
| TT-11 | Effacer aussi, à « Tout effacer », l'index et le texte en cache des agendas externes du compte | ATCH16 (P2) ; code : `tout_effacer` n’appelle ni `oublier` ni `oublier_index` | la journée relue juste après un « Tout effacer » ne montre plus aucun rendez-vous d'un agenda effacé et que `agendas_actifs` ne rend plus son adresse | B/services/donnees.py, B/agenda_externe.py | S | D | 1 |
| TT-12 | Reposer à la restauration d'une tâche ou d'un projet les rappels encore à venir que sa suppression avait annulés | ATCH17 (P2) ; code : restaurer ne repose pas les rappels | une tâche (ou un projet) supprimée puis restaurée depuis « Supprimées récemment » retrouve son rappel de demain 09:00 `en_attente`, et qu'un rappel déjà passé reste `annule` | B/services | M | D | 1 |
| TT-13 | Refuser un rappel posé à un moment déjà passé | ATCH18 (P2) ; code : aucun refus d’un rappel passé | `POST taches/{id}/rappels/` (ou « Répéter » à un jour et une heure) pour un moment antérieur à maintenant rend 400 `{"jour": ["Ce moment est passé."]}` sans rien créer, et qu'un moment à venir reste accepté | B/services/rappels.py | S | D | 1 |
| TT-14 | Faire gagner la date complète sur le jour de semaine qui la précède (« mardi 15 décembre », « le mardi 15/12 », « Monday, Dec 14 ») | ATCH30 (P1) ; code : jour de semaine suivi d’une date non lu | ces phrases rendent leur date, sans alerte, la date hors du titre, par la saisie rapide comme par Siri | B/moteur (grammaire) | S | D | 2 |
| TT-15 | Lire le quantième écrit AVANT « de chaque mois » (« le 1er de chaque mois », « le 10 de chaque mois », « on the 1st of every month ») | ATCH31 (P1) ; code : seul « chaque mois le J » est lu | ces phrases donnent une série mensuelle au 1 / au 10 et un titre sans « le 1er de » | B/moteur (grammaire) | S | D | 2 |
| TT-16 | Appliquer N à « tous les N jours ouvrés » en mode calendrier | ATCH32 (P2) ; code : `_jours_ouvres` ignore l’intervalle | la série fait un jour ouvré sur N, comme son libellé « tous les N jours travaillés » l'annonce, et que regles.md §2 le dit | B/moteur/recurrence.py | S | D | 2 |
| TT-17 | Retirer l'horodatage et l'auteur d'une ligne d'export WhatsApp collée (« [05/12/2026, 09:14] Reda: … », « 05/12/2026 09:16 - Reda: … ») avant de la lire | ATCH33 (P2) ; code : `_retirer_prefixes` retire les puces seulement | chaque ligne garde seulement son message, lu comme une saisie tapée | B/moteur/collage.py | S | D | 2 |
| TT-18 | Lire « du soir / du matin » juste après une heure (« à 8h du soir », « 9h du soir ») | ATCH34 (P2) ; code : `_moment_nu_lu` refuse après « du » | ces phrases donnent 20:00 / 21:00 le bon jour, « du soir » hors du titre, et que « Réunion du matin » reste non lu | B/moteur (grammaire) | S | D | 2 |
| TT-19 | Faire de la date dite avec une récurrence le départ de la série (« chaque année le 15 mars », « chaque lundi à partir du 4 janvier ») | ATCH35 (P2) ; code : `_ecarter_jours_si_recurrence` jette la date | la 1re occurrence tombe à cette date, la date hors du titre, sans `deux_jour`, et que regles.md §1.6 le dit | B/moteur (grammaire) | M | D | 2 |
| TT-20 | Lire une heure de nuit après « soir » comme la nuit qui suit (« ce soir à 1h », « ce soir à 0h30 ») | ATCH36 (P2) ; code : +12 h appliqué à 1 h du soir | elles donnent 01:00 / 00:30 le lendemain, sans +12 h ni `heure_passee` | B/moteur (grammaire) | S | D | 2 |
| TT-21 | Annuler les rappels de l'occurrence suivante que « Rouvrir » ou l'annulation de « Terminer » supprime, et ne jamais envoyer le rappel d'une tâche supprimée ; fini quand, après l'un ou l'autre geste, ce rappel est `annule` et le balayage de son heure n'envoie rien | ATCH61 (P1) ; code : `soft_delete` sans `annuler_rappels`, `_rappels_dus` sans filtre | voir la tâche | B/services/taches.py, gestes.py, B/balayage.py | M | D | 1 |
| TT-22 | Vider aussi, à l'effacement 09-08 d'un lead ou d'un client, le libellé des tâches liées à SES devis ; fini quand, après `effacer_cibles(A, leads=[40], clients=[30])`, aucune tâche de la société (ouverte, faite, en corbeille) liée à un de ces devis ne garde de libellé et toutes sont `efface` | ATCH62 (P1) ; code : `effacer_cibles` ne connaît que lead et client ; attend ATCH60 (Ventes) | voir la tâche | B/services | M | D | 1 |
| TT-23 | Ramener dans la fenêtre des messages, pendant la période de Ramadan saisie, l'heure des sollicitations qui en sort ; fini quand, le lundi 15/02/2027 (fenêtre 09:00-15:00), le plan du matin part à 09:00 et la relance à 14:45 au lieu de 0 envoi, le même jour hors période restant inchangé | ATCH63 (P1) ; code : `Fenetre` sans rappel dans la fenêtre | voir la tâche | B/moteur/sollicitations.py | M | D | 1 |
| TT-24 | Refuser tout jeton Tâches (flux, tuile, capture) émis avant le dernier changement de mot de passe du compte ; fini quand, après une réinitialisation par un gérant, l'ancien jeton de flux répond 401 et est relu révoqué, et qu'un jeton émis après est admis | ATCH64 (P1) ; code : `_jeton` ne lit jamais `password_changed_at` (sécurité) | voir la tâche | B/auth_jeton.py | S | D | 1 |
| TT-25 | Faire dire le même verdict à la fiche et à la nuit pour un lien ERP, la portée lue avant l'archivage | ATCH65 (P2) ; code : `_verdict` lit l’archivage avant la portée | un lead archivé visible se dit « archivé » à la fiche comme la nuit, et qu'un lead hors portée, archivé ou non, ou en corbeille, se dit « introuvable » aux deux | B/services/erp.py | S | D | 1 |
| TT-26 | Écrire le verdict de la nuit sans jamais écraser un lien passé `efface` depuis sa lecture | ATCH66 (P2) ; code : `bulk_update` sans condition | un effacement 09-08 posé pendant le passage de `reverifier_liens` laisse la tâche `efface` au libellé vide | B/services/erp.py | S | D | 1 |
| TT-27 | Garder `efface` quand l'annulation d'un geste repose le lien d'un lead effacé | ATCH67 (P2) ; code : `_poser_lien` repose « ok » | retirer le lien d'une tâche `efface` puis annuler ce retrait la laisse liée, `efface`, libellé vide, et que sa fiche ne la ressuscite pas | B/services/gestes.py, taches.py | S | D | 1 |
| TT-28 | Revérifier la nuit le lien ERP de toutes les tâches liées, faites et abandonnées comprises | ATCH68 (P2) ; code : `reverifier_liens` filtre les tâches ouvertes | le lien d'une tâche FAITE vers un lead que son compte ne voit plus est relu `introuvable`, sans libellé ni url, après la nuit | B/services/erp.py | S | D | 1 |
| TT-29 | Compter dans les faites de celui qui la clôt une activité ERP réassignée dont la tâche est chez un collègue, sans que le 409 de « Lier » ne révèle ce collègue | ATCH69 (P2) ; code : `activites_closes_du_jour` écarte l’activité pour toute la société | Y voit +1 « faite » le jour où il clôt l'activité liée par X, et que « Lier » par Y répond le corps `deja_lie` du contrat, mot pour mot | B/selectors/journee.py | M | D | 1 |
| TT-30 | Tenir pour envoyée une phrase hors ligne dont toutes les lignes lues sont déjà des tâches ouvertes | ATCH10 (P3) ; code : phrase déjà envoyée refusée « Aucune ligne lisible. » | le 2ᵉ rejeu d'une phrase créée au 1ᵉʳ (réponse perdue) retire l'op sans la marquer « Aucune ligne lisible. » | F/horsligne, B/services | S | D | 1 |
| TT-31 | Oublier à la déconnexion les nombres de la pastille Tâches, le propriétaire attendu et le compte de la file ; fini quand, après `taqinor:auth-logout` sans rechargement, la pastille est vide (icône effacée) et qu'un `terminerTache` hors coquille n'envoie plus l'ancien `proprietaire_attendu` | ATCH11 (P3) ; code : aucun écouteur de déconnexion | voir la tâche | F/useBadgeTaches.js, F/lib/gestes.js | S | D | 1 |
| TT-32 | Faire suivre minuit et le retour au premier plan au jour courant des écrans Projets | ATCH13 (P3) ; code : jour courant figé | un écran Projets ouvert le 05/12 à 23:59 et resté ouvert compte le 06/12 comme « aujourd'hui » après minuit, sans rechargement | F/projets, pages Projets | S | D | 5 |
| TT-33 | Empêcher qu'une relecture d'Aujourd'hui partie avant un geste écrase ce geste à l'écran | ATCH14 (P3) ; code : `charger` sans rang de séquence | une lecture lancée au retour au premier plan puis rendue après un « Faite » laisse la case cochée | P/Aujourdhui.jsx | S | D | 1 |
| TT-34 | Ne lancer qu'une création de jeton à la fois dans « Mon iPhone » | ATCH15 (P3) ; code : `useJetons.creer` sans garde | deux touchers rapides sur « Créer le jeton » (ou « Régénérer ») n'envoient qu'un `POST jetons/` et que le jeton affiché est celui de la dernière émission | F/iphone/MonIphone.jsx | S | D | 5 |
| TT-35 | Annuler et dire le rappel ancré que le déplacement de son ancre pousse dans le passé | ATCH19 (P3) ; code : `_suivre_l_ancre` sans contrôle du passé | `planifier/` qui ramène le jour prévu de J+2 à aujourd'hui, avec un rappel « la veille du jour prévu » à 09:00, annule ce rappel et rend l'avertissement `rappel_passe` | B/services | S | D | 2 |
| TT-36 | Lire un texte collé en Unicode décomposé (NFD, copié de macOS ou d'un PDF) comme le même texte composé | ATCH37 (P3) ; code : aucune normalisation NFC | « après-demain », les mois, les récurrences et les doublons NFD se lisent comme en NFC | B/moteur (grammaire) | S | D | 2 |
| TT-37 | Appliquer le plafond « 10 nouveaux projets par envoi » de regles.md §1.7 | ATCH38 (P3) ; code : `MAX_NOUVEAUX_PROJETS` jamais utilisé à la création | un envoi qui ferait naître un 11e projet répond 400 `{"texte":["10 nouveaux projets au plus par envoi."]}` sans rien écrire | B/services/creation.py | S | D | 2 |
| TT-38 | Juger un doublon de collage sur le titre ET le projet quand la ligne a un projet | ATCH39 (P3) ; code : doublon jugé sur le titre seul | une même tâche dans deux projets reste cochée, et qu'une ligne sans projet garde le contrôle par titre (« Déjà dans « Courses » ») | B/moteur/collage.py | S | D | 2 |
| TT-39 | Dans « Planifier le projet » (mode plan), faire d'un tiret sous une tâche à tiret une tâche sœur, pas une sous-tâche | ATCH40 (P3) ; code : « - » placé sous la dernière tâche | « Achats: / - Panneaux / - Onduleur » donne 2 tâches, comme le mode Étapes | B/moteur/plan.py | S | D | 2 |
| TT-40 | Lire « à minuit / at midnight » comme l'heure 00:00 (même règle que « à 0h ») | ATCH41 (P3) ; code : « minuit » non lu | « Envoyer à minuit » rend 00:00 le lendemain et quitte le titre, et que « la messe de minuit » reste du texte | B/moteur (grammaire) | S | D | 2 |
| TT-41 | Rectifier vers le jour ouvré PRÉCÉDENT une date décalée en arrière qui tombe un jour non travaillé | ATCH42 (P3) ; code : `_decale` avance toujours | un décalage négatif garde l'ordre des tâches et que spec-4 §B le dit | B/moteur/decalage.py | S | D | 2 |
| TT-42 | Lire la société et le rôle de la LIGNE (tâche, rappel, réglages) dans la nuit et le balayage, jamais la société d'attache du compte ; fini quand, pour un compte rattaché à A qui travaille dans B, le lien d'une tâche de B est revérifié dans B et son rappel notifié avec `company=B` | ATCH70 (P3) ; code : balayage lancé sous la société d’attache du compte | voir la tâche | B/balayage.py | M | D | 1 |
| TT-43 | Reproduire puis stabiliser des tests signalés instables par la CI du lot 1 L5 Chantiers | ATCH71 (sans priorité) ; code : test instable ; non vérifiable par lecture, preuve = 20 passages | `frontend/e2e/taches-journee.spec.js` (test « Cocher : « Fait : … » est annoncé, la progression avance, Annuler défait, le serveur suit ») passe(nt) 20 fois de suite en local et sur deux CI consécutives | frontend/e2e/taches-journee.spec.js | S | D | 6 |
| TT-44 | « Reporter » mène au même jour travaillé depuis la fiche, l’appui long et le balayage | E0-02 ; code : Fiche.jsx prend le jour suivant du calendrier | Un vendredi, les trois voies disent lundi ; la phrase « Demain n’est pas un jour travaillé » ne reste pas après « Annuler » | F/fiche/Fiche.jsx, F/ui/SelecteurQuand.jsx | S | D | 1 |
| TT-45 | « Nouvelle tâche liée » est dans la fiche du lead telle qu’on l’ouvre | E0-03, E0-16, TA-F07 ; code : bouton dans l’en-tête seul | Depuis le pipeline au téléphone, la tâche liée se crée en 3 gestes ; « Planifier » ouvre le formulaire | F/presence, fiche lead CRM | M | D | 4 |
| TT-46 | Le titre d’en-tête reste lisible quand le bouton « tâches liées » est là | E0-05 | À 390 px, « CRM / Leads » se lit en entier | frontend/src/components/layout/Header.jsx | S | D | 4 |
| TT-47 | La fiche d’une tâche montre en haut l’objet auquel elle est liée | E0-04 | Le lead se voit et s’ouvre sans toucher « Plus », au téléphone et à l’ordinateur | F/fiche/Fiche.jsx, FichePlus.jsx | S | D | 4 |
| TT-48 | « Tout est à jour » ne s’affiche jamais avec des éléments en retard à l’écran | E0-06 | Technicien avec 7 retards : aucune phrase « Tout est à jour » | frontend/src/pages/activities/MesActivitesPage.jsx | S | D | 3 |
| TT-49 | Au téléphone, « Mes activités » montre Ouvrir, Reporter et Fait sans défiler de côté | E0-07, TA-S17 ; code : tableau partagé à colonnes | À 390 px, sujet et trois actions visibles ; report sans champ date | frontend/src/pages/activities/MesActivitesPage.jsx | M | D | 3 |
| TT-50 | « Fait » dans « Mes activités » s’annule et les faites se retrouvent | E0-08, TA-B07 | « Faite · Annuler » puis « Faites cette semaine » | frontend/src/pages/activities/MesActivitesPage.jsx, backend/django_core/apps/records/views.py | M | D | 3 |
| TT-51 | Une tâche personnelle sans date est dite « Sans date », pas « À venir » | E0-09 | Noter sans date : elle apparaît sous « Sans date » | frontend/src/pages/activities/MesActivitesPage.jsx | S | D | 3 |
| TT-52 | Les dates de « Mes activités » et de la fiche lead sont écrites en clair et le titre entier | E0-10 ; code : `a.due_date` affiché brut | Aucune date « 2027-01-01 » ; « Mes activités » et « Calendrier » non coupés | frontend/src/pages/activities/MesActivitesPage.jsx | S | D | 3 |
| TT-53 | Après un ajout daté d’un autre jour, le message dit où est la tâche | E0-11 | « Ajoutée à mardi 5, 10:00 » | F/saisie/FeuilleSaisie.jsx | S | D | 2 |
| TT-54 | Une tâche reportée à la main ne revient pas « Proposée » le jour même | E0-12 | Après report, elle n’est plus sous « Proposé pour aujourd’hui » ; la phrase « atteindre N » dit N de quoi | B/moteur (propose), P/Aujourdhui.jsx | M | D | 1 |
| TT-55 | Les retards se filtrent en un toucher et la semaine passée se relit | E0-13 | Puce « En retard » au premier niveau ; filtre « Semaine dernière » | P/Recherche.jsx, B/selectors | S | D | 3 |
| TT-56 | En vue Semaine, toucher une tâche ouvre la tâche | E0-14 | Un toucher ouvre la fiche | F/ui/GrilleAgenda.jsx, P/Agenda.jsx | S | D | 5 |
| TT-57 | « La semaine prochaine » reporte en deux gestes | E0-15, TA-S05 | Appui long puis « La semaine prochaine » : lundi suivant | F/ui/SelecteurQuand.jsx, ActionsLigne.jsx | S | D | 1 |
| TT-58 | Un seul message hors ligne, et la coche est gardée comme l’ajout | E0-18 | Écritures coupées : un seul message ; la coche part au retour | F/horsligne, F/lib/gestes.js | M | D | 1 |
| TT-59 | À trier, Projets et Recherche offrent « Réessayer » sur erreur serveur | E0-19 | API en 500 : le même bandeau partout, une seule fois | P/ATrier.jsx, Projets.jsx, Recherche.jsx | S | D | 1 |
| TT-60 | L’écran de rappel propose une heure à venir | E0-20 ; le refus serveur est ATCH18 | À 17 h, aucune heure passée proposée | F/fiche/FichePlus.jsx | S | D | 2 |
| TT-61 | L’agenda sur ordinateur arrive avec titre et commandes visibles | E0-21 | À l’ouverture, « Jour / Semaine / Mois » est à l’écran | P/Agenda.jsx, F/ui/GrilleAgenda.jsx | S | D | 5 |
| TT-62 | Une tâche posée sur l’agenda se déplace à la souris | E0-22 | Glisser un bloc change son heure, avec « Annuler » | F/ui/GrilleAgenda.jsx | M | D | 5 |
| TT-63 | Les rôles sans le module ont leur jour et leur semaine au Calendrier | E0-23, TA-S18 | Vue Jour avec heures et titres entiers au téléphone | frontend/src/pages (Calendrier) | L | D | 3 |
| TT-64 | Toucher une activité du Calendrier ouvre cette activité | E0-24 | L’activité ou sa fiche s’ouvre | frontend/src/pages (Calendrier), frontend/src/pages/activities/MesActivitesPage.jsx | S | D | 3 |
| TT-65 | La croix d’annulation d’une activité est visible et la colonne de gauche se met à jour | E0-25 | Croix visible à 1440 ; « Prochaine action » à jour sans recharger | fiche lead CRM, onglet Activités | S | D | 4 |
| TT-66 | Le collègue à qui on confie une activité est prévenu, avec le nom du lead | E0-17 ; code : seul le changement d’assigné notifie, pas la création | Test serveur : créer pour un collègue envoie une notification ; le nom du lead est sur sa ligne | backend/django_core/apps/records/views.py, frontend/src/pages/activities/MesActivitesPage.jsx | M | D | 3 |
| TT-67 | La liste « Assigné à » ne propose aucun compte du portail client | constats, « à vérifier » | Avec un compte portail en démonstration, il n’est pas proposé | backend/django_core/apps/records/views.py, fiche lead | S | B | 6 |
| TT-68 | Le module Tâches s’ouvre à d’autres rôles (à qui, quand) | E0-01, question 1 | Réponse du fondateur | backend/django_core/apps/roles/permissions_registre.py | S | H | 6 |
| TT-69 | Une tâche posée à une heure prévient à cette heure sans « rappelle-moi » | TA-F01 ; question 2 ; code lu par la synthèse | Notification à 10 h ; réglable par tâche et pour tout | B/services/creation.py, B/balayage.py | M | H | 2 |
| TT-70 | La notification d’une tâche offre « Fait » et « Reporter » | TA-F02 ; code : `balayage.py` n’envoie aucune action | Deux touchers depuis l’écran verrouillé (à essayer sur iPhone) | B/balayage.py, frontend/src/sw.js | M | D | 2 |
| TT-71 | Une tâche « insistante » relance toutes les 10 min, 3 fois au plus | TA-F03 ; code : rien | Test serveur du balayage | B/balayage.py, B/models | M | D | 7 |
| TT-72 | Le message du matin dit le nombre, la première heure et ouvre Aujourd’hui | TA-F04 ; fait selon la synthèse | Un toucher mène à la journée | B/moteur/sollicitations.py | S | B | 6 |
| TT-73 | Un lead avec relance due n’apparaît qu’une fois | TA-F05 ; défaut connu, à régler avant ouverture | Test : activité automatique et « Suivi des relances » ne doublent pas | B/selectors, frontend/src/pages/activities/MesActivitesPage.jsx | M | D | 1 |
| TT-74 | Une tâche née de l’ERP se ferme ou se recale quand sa fiche avance, avec « Annuler » | TA-F06 ; code : seul le libellé est revu | Devis refusé : la tâche passe « Close par l’ERP » ; une tâche écrite à la main ne bouge pas | B/services/erp.py | L | D | 1 |
| TT-75 | Les tâches liées se voient et se créent depuis un chantier | TA-F07 ; code : aucune cible chantier | Le bouton marche sur un chantier | F/presence, fiche chantier | M | D | 4 |
| TT-76 | Depuis la tâche : Appeler, WhatsApp, Itinéraire selon la fiche et les droits | TA-F08 ; code : aucun lien d’appel | Un toucher ; après l’appel, une note proposée | F/fiche/Fiche.jsx, selectors CRM | M | D | 4 |
| TT-77 | Imprimer sa journée sur une page | TA-F09 ; question 4 ; code : aucun bouton | Page A4 lisible en noir et blanc, sans menu | P/Aujourdhui.jsx, styles | M | H | 7 |
| TT-78 | « En attente de… » demande qui et quand le rappeler | TA-F10 ; code : texte libre seul | Une attente sans date est impossible ; liste par personne | B/models/taches.py, F/fiche | M | D | 7 |
| TT-79 | Une tâche non faite ne disparaît jamais et n’est jamais déplacée sans le dire | TA-F11 ; fait selon la synthèse ; test voisin `test_a_revoir_en_fin_avec_son_motif`, non relu | Le lendemain : « Prévue hier » avec Aujourd’hui, Plus tard, Abandonner | B/moteur/classement.py | S | B | 6 |
| TT-80 | « À revoir » se trie en lot, annulable | TA-F12 ; code : sélection sur Aujourd’hui seul | 30 vieilles tâches rangées en moins d’une minute | P/Recherche.jsx, B/views (lot) | M | D | 7 |
| TT-81 | Cocher une tâche qui revient montre la prochaine date | TA-F13 ; « message à ajouter » est périmé : Fiche.jsx l’affiche, vu à l’étape 0 | « Faite. Prochaine : lundi 11 » | F/fiche/Fiche.jsx | S | E | 6 |
| TT-82 | Créer une tâche par le partage du téléphone ou un e-mail transféré | TA-F14 ; code : rien ; faisabilité iPhone à vérifier | Dans « À trier » en moins d’une minute | B/services, manifeste web | L | D | 7 |
| TT-83 | Les jours passés se relisent, sur 4 semaines | TA-F15 ; fait en partie : cette semaine seule | « Faites » remonte 4 semaines | P/Recherche.jsx, B/selectors | S | D | 7 |
| TT-84 | Hors ligne, rien n’est perdu ni en double et le refus dit pourquoi | TA-F16 ; chapeau | Fermée quand ATCH1 à ATCH11 sont closes | F/horsligne | L | G | 1 |
| TT-85 | L’heure affichée est celle de Casablanca, calendrier abonné compris | TA-F17 ; chapeau | Fermée avec ATCH12 ; téléphone en UTC+1 montre 10:00 | F/lib/textes.js, B/moteur (ics) | S | G | 1 |
| TT-86 | Les jours fériés marocains se voient dans l’agenda | TA-F18 ; table à vérifier en production | Un férié nommé en Jour, Semaine, Mois | donnée de production | S | I | 6 |
| TT-87 | « Plus tard » ne compte jamais comme retard | TA-F19 ; fait selon la synthèse | Une tâche « Plus tard » absente des retards | B/moteur/classement.py | S | B | 6 |
| TT-88 | L’IA propose un plan en aperçu, rien ne bouge avant « Garder » | TA-F20 ; test `plan_propose : « Garder ces 2 »…`, à confirmer | Test « Garder ces 2 » | F/cartes/CartesTaches.test.jsx | S | A | 6 |
| TT-89 | Noter = une ligne et une validation | TA-S01 ; fait selon la synthèse | 2 gestes et la frappe depuis Aujourd’hui | F/saisie | S | B | 6 |
| TT-90 | Une date ambiguë se montre en entier avant d’ajouter | TA-S02 ; chapeau | Fermée avec ATCH30 à 36 et 41 | B/moteur (grammaire) | M | G | 2 |
| TT-91 | Le dernier geste s’annule depuis le menu pendant 7 jours | TA-S03 ; test `Derniers gestes : Annuler défait le geste` ; durée et accès à voir | Depuis ⋯ > Supprimées > Derniers gestes, à J+7 | P/Supprimees.jsx | S | B | 6 |
| TT-92 | Fermer la saisie ne perd pas le texte | TA-S04 ; test « brouillon rouvert identique », à confirmer | Brouillon rouvert identique | F/saisie/FeuilleSaisie.test.jsx | S | A | 6 |
| TT-93 | « Reporter » a un bouton visible sur la ligne au téléphone | TA-S05 ; code : balayage, appui long ou focus seulement | Un nouveau venu reporte en moins de 10 s | F/ui/LigneTache.jsx | S | D | 1 |
| TT-94 | Cocher répond en moins de 0,1 s | TA-S06 ; vrai téléphone | Mesuré sur téléphone, réseau lent | F/lib/gestes.js | S | I | 6 |
| TT-95 | Les raccourcis à une lettre se coupent | TA-S07 ; code : aucun réglage | Réglage « Raccourcis clavier » ; AZERTY | P/Reglages.jsx | S | D | 5 |
| TT-96 | Tableau de bord, tuile et pastille montrent le même nombre qu’Aujourd’hui | TA-S08 ; fait selon la synthèse | Les quatre nombres comparés | F/presence, F/useBadgeTaches.js | S | B | 6 |
| TT-97 | Trois messages groupés par jour au plus | TA-S09 ; test `test_trois_envois_atteignent_le_plafond`, à confirmer | Test du plafond | B/tests/test_sollicitations_pures.py | S | A | 6 |
| TT-98 | La pastille compte une seule chose, dite dans les réglages, réductible à un point | TA-S10 ; code : aucune phrase ni option | Phrase visible et option point | P/Reglages.jsx, F/useBadgeTaches.js | S | D | 5 |
| TT-99 | La première ouverture propose de coller ou noter | TA-S11 ; écrans vides vus à l’étape 0, non chronométré | Première tâche en moins de 30 s | P/Aujourdhui.jsx | S | B | 6 |
| TT-100 | Un seul tutoiement ou vouvoiement dans l’ERP | TA-S12 ; question 3 | Aucun écran ne mélange | F/, textes | M | H | 5 |
| TT-101 | « demain » proche, la date quand le jour compte ; 24 h | TA-S13 ; fait en partie selon la synthèse | Une seule écriture des heures par endroit | F/lib/textes.js | S | B | 6 |
| TT-102 | Un titre en arabe se lit de droite à gauche | TA-S14 ; code : aucun `dir="auto"` | Titre arabe avec numéro affiché juste | F/ui/LigneTache.jsx, F/fiche | S | D | 5 |
| TT-103 | Choisir plusieurs tâches aussi dans À trier et Projets | TA-S15 ; code : Aujourd’hui seul | 10 tâches déplacées en 4 touchers | P/ATrier.jsx, Projet.jsx | M | D | 7 |
| TT-104 | Les onglets ne changent ni d’ordre ni de nom | TA-S16 ; fait selon la synthèse | Comparaison sur les 13 routes | F/coquille | S | B | 6 |
| TT-105 | Tout geste du bureau se fait au téléphone, sauf exception écrite | TA-S17 ; à relever à l’écran | Liste des gestes cochée sur les deux | liste à écrire | M | B | 6 |
| TT-106 | Une tâche avant 7 h ou après 21 h se voit à sa vraie heure | TA-S18 ; code lu par la synthèse : grille 7 h à 21 h | Une visite à 6 h 30 n’est pas tassée à 7 h | F/ui/GrilleAgenda.jsx | M | D | 5 |
| TT-107 | L’aperçu du collage propose de laisser les vieilles lignes | TA-S19 ; code : case par ligne seulement | 30 lignes collées, 10 gardées sans effort | F/ui/ApercuListe.jsx | S | D | 7 |
| TT-108 | Une ligne = un titre et une seule petite ligne grise | TA-B01 ; fait selon la synthèse | Aucune ligne de trois niveaux au téléphone | F/ui/LigneTache.jsx | S | B | 6 |
| TT-109 | Un grand titre d’écran domine | TA-B02 ; à juger sur capture | Rien d’autre d’aussi gros | styles/taches | S | B | 5 |
| TT-110 | Trois tailles de texte au plus par écran | TA-B03 ; 10 à 12 tailles dans le module, non comptées par écran | Compté écran par écran | styles/taches | M | B | 5 |
| TT-111 | Aucun filet entre les lignes d’Aujourd’hui | TA-B04 ; fait selon la synthèse | 0 filet | styles/taches | S | B | 6 |
| TT-112 | Le retard est dit en mots, sans mur rouge | TA-B05 ; synthèse : échéance passée en rouge gras | 10 retards : une section et un compte | F/ui/LigneTache.jsx | S | D | 5 |
| TT-113 | Tâche et rendez-vous se distinguent par la forme | TA-B06 ; à vérifier à l’écran | Lisible en noir et blanc | F/ui | S | B | 6 |
| TT-114 | Une tâche cochée s’atténue et reste un instant | TA-B07 ; comportement non vérifié | On voit ce qu’on vient de faire | F/ui/LigneTache.jsx | S | B | 6 |
| TT-115 | Cocher donne un retour bref, coupé si « réduire les animations » | TA-B08 ; vrai iPhone | Vérifié avec le réglage iOS | styles/taches | S | I | 6 |
| TT-116 | Tâches et rendez-vous du jour sur un seul écran | TA-B09 ; fait selon la synthèse | Aujourd’hui montre les deux | P/Aujourdhui.jsx | S | B | 6 |
| TT-117 | Au moins 7 tâches visibles sans défiler à 390 x 844 | TA-B10 ; à compter | Compté sur capture | styles/taches | S | B | 5 |
| TT-118 | Renommer et supprimer étiquettes et vues depuis l’écran | inventaire | Les deux gestes existent dans l’interface | F/fiche/Etiquettes.jsx, P/Recherche.jsx | M | D | 7 |
| TT-119 | Le message de revue de la semaine part sous son propre type | inventaire ; code : `balayage.py` réutilise `TACHES_BILAN_SOIR` | Couper le bilan du soir ne coupe pas la revue ; test serveur | B/balayage.py, notifications | S | D | 2 |
| TT-120 | La CI joue aussi les specs Agenda, Bureau et Accessibilité de Tâches | inventaire ; `ci.yml` ne cite que journée, saisie et projets | Les trois specs tournent en CI | .github/workflows/ci.yml, frontend/e2e | S | D | 1 |

## Lots, dans l’ordre

1. **Lot 1** (37 lignes). Confiance : hors ligne, heure juste, rappels, liens ERP, sécurité du jeton, doublon de relance, report unique. ATCH64 d’abord. À finir avant d’ouvrir le module.
2. **Lot 2** (20 lignes). Rappel et saisie : sonner à l’heure, notification à deux choix, lecture des dates et des listes collées.
3. **Lot 3** (9 lignes). « Mes activités » et Calendrier au téléphone pour les rôles sans le module.
4. **Lot 4** (6 lignes). La tâche et la fiche : créer depuis le lead et le chantier, appeler depuis la tâche.
5. **Lot 5** (14 lignes). Lisibilité et agenda.
6. **Lot 6** (25 lignes). Vérifications (A, B, E, I), une décision (H) et le test instable ATCH71 : pas de code produit avant le résultat.
7. **Lot 7** (9 lignes). Fonctions avancées, repliées, après usage réel.

Ordre entre ATCH (dépendances du plan) : 9 avant 1 et 5 ; 1 et 3 avant 6 ; 12 avant 13 ; 60 avant 62 ; 65 avant 66 avant 67 ; 66 et 62 avant 68 ; 68 avant 70.

## Rejeté, et pourquoi (synthèse § 7)

| id | Idée | Pourquoi non |
|---|---|---|
| TA-X01 | Série de jours | résultats dans les deux sens ; l’objectif quotidien suffit |
| TA-X02 | Replanifier sans demander | personne ne veut que l’outil change une tâche tout seul |
| TA-X03 | Rendez-vous et réservation dans Tâches | la visite est la seule source (D-VIS-2) |
| TA-X04 | Carte et itinéraire du jour | relève des Visites ; « Itinéraire » par rendez-vous suffit |
| TA-X05 | Déléguer, projet partagé | D-TCH-1 |
| TA-X06 | Chronomètre, dépendances, champs libres, vues en plus | alourdit la saisie |
| TA-X07 | Photo ou signature pour fermer | utile au chantier, pas à une liste personnelle |
| TA-X08 | Robot WhatsApp | aucune voix ne le demande |
| TA-X09 | Écran en arabe | l’équipe travaille en français ; seul le titre arabe compte |
| TA-X10 | Compter sur « 59 à 66 jours » d’habitude | page non rouvrable |
| TA-X11 | Compact ou aéré au choix | un bon réglage unique d’abord |

## Décisions à demander au fondateur

Aucune des décisions D-TCH-1 à 5 n’est rouverte.

| n | Question | Options | Recommandé et pourquoi | Maquette |
|---|---|---|---|---|
| 1 | À qui ouvrir Tâches, et quand ? | tous maintenant ; un commercial deux semaines ; personne | Un commercial deux semaines, après TA-F01, F05, F06, F16 et F17 : on mesure sans exposer tout le monde aux défauts connus | Taches-TelMesActivites (ce que voit ce rôle aujourd’hui, amélioré) |
| 2 | Une tâche à 10 h sonne-t-elle à 10 h d’office ? | oui avec réglage ; seulement avec « rappelle-moi » | Oui avec réglage : le rappel daté est ce qui bat le papier | Taches-TelAujourdhui (cloche sur la ligne) |
| 3 | « tu » ou « vous » ? | « vous » partout ; « tu » dans Tâches | « vous » partout : le reste de l’ERP l’emploie | les six maquettes |
| 4 | Imprimer sa journée sur une page ? | oui ; non | Oui : c’est le seul pont vers le papier | pas de maquette de la page ; seulement le nom du bouton ⋯ de Taches-TelAujourdhui |
| 5 | Les rendez-vous restent-ils créés dans Visites seulement ? | oui, l’Agenda les montre ; créer aussi depuis l’Agenda | Oui : une seule source, pas de doublon | Taches-TelAgenda |
| 6 | Garde-t-on l’espace privé ? | oui ; regard du chef | Oui ; reposer la question avec des chiffres après l’essai | Taches-TelRecu (confier passe par l’activité de l’ERP) |

## À transmettre, sans tâche ici

- **Ventes** : ATCH60 (sélecteur `devis_ids_des_sujets`, `docs/plans/PLAN_AUDIT_DEVIS.md`) bloque ATCH62.
- **Accueil** : voir sa journée dès l’arrivée pour les rôles sans le module (3 gestes et 3 écrans aujourd’hui).
