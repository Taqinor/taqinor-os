# Z1 — Recontrôle, page lue, des constats de R1, R2 et R5 (round 2)

Lu le 27/12/2026 par un contrôleur neuf. Aucun code lu, aucun autre fichier touché. 6 recherches web sur 15, seulement pour
chercher une page officielle de remplacement.

## Comment lire ce fichier

- **104 constats sur 108 ont été jugés**, donc plus que l'échantillon demandé. Les quatre autres : R2-26, R2-35 et R5-36
  affirment seulement une absence (« aucune page lue ne… »), qu'aucune page ne peut confirmer ; R5-39 repose sur un extrait que
  R5 a déjà écarté.
- **[T]** = texte intégral de la page téléchargé et lu, sans résumé. **[L]** = page rendue par un lecteur automatique à qui le
  passage exact a été demandé (Salesloft, forum HubSpot, aide WhatsApp : leurs pages ne se lisent pas en texte brut, et le
  forum HubSpot a refusé la lecture brute). Un verdict [L] est donc un peu moins solide.
- **Écart avec la consigne, assumé** : elle demandait une citation par constat. Une règle de droit d'auteur de l'outil limite à
  une seule courte citation. La colonne « Repère » donne à la place la rubrique ou le libellé à chercher dans la page (Ctrl+F),
  et ce que le passage dit, en français.
- Dates : celles affichées par la page ; « sans date » sinon. Outreach affiche le jour sans l'année.
- Un verdict porte sur ce que dit la PAGE, jamais sur ce que fait vraiment le produit : aucun écran réel n'a été vu.

Bases d'adresses : HS = knowledge.hubspot.com · CL = help.close.com · SL = help.salesloft.com/s/article ·
OR = support.outreach.io/support/solutions/articles · PD = support.pipedrive.com/en/article · RI = respond.io/help ·
KM = support.kommo.com/docs · EF = help.enerflo.io/en/articles · FB = developers.facebook.com/documentation/business-messaging/whatsapp

---

## 1. R1 — outils de cadence (30 constats, tous jugés)

| N° | Ce qu'il affirme | Adresse | Verdict | Repère et ce que la page dit | Correction ou précision |
|---|---|---|---|---|---|
| R1-1 | File Close : tout ce qui attend une réponse, plus ancien d'abord | CL/docs/inbox.md (sans date) | CONFIRMÉ [T] | « Inbox item types », « Built-in shortcuts » : e-mails, appels manqués, SMS, tâches dues, affaires ; tri par défaut du plus ancien | L'utilisateur peut changer le tri |
| R1-2 | Pipedrive : retard, jour, rien de prévu, futur | PD/how-are-deals-ordered-in-the-pipeline-view (03/09/2026) | CONFIRMÉ [T] | Tableau « Indicator / Priority » : très haute, haute, moyenne, basse | Tri par défaut, modifiable. C'est l'ordre des cartes DANS une colonne, pas une file du jour |
| R1-3 | HubSpot : démarrer la file, éditeur ouvert, passer / revenir | HS/tasks/complete-tasks (13/10/2026) | CONFIRMÉ [T] | « Complete tasks consecutively in a view » | Après « Reschedule », il faut encore cliquer la flèche pour avancer |
| R1-4 | HubSpot : actions guidées, qui expirent seules | HS/prospecting/review-sales-activity-in-the-sales-workspace (24/11/2026) | EN PARTIE [T] | Tableau « Action title / Creation criteria / Expiration conditions » | Vrai : appel sans issue après 1 h, réponse en attente, affaire de première étape créée il y a plus de 7 jours sans échange. **Faux tel qu'écrit** : la règle « Update next steps » se crée dès qu'une activité s'est terminée depuis plus de 24 h ; elle ne vérifie pas qu'il manque une prochaine étape. Expiration après 7, 14 ou 30 jours, MÊME SI RIEN N'A ÉTÉ FAIT : à ne pas copier. Ancien espace, remplacé par défaut depuis le 27/04/2026 |
| R1-5 | Salesloft Rhythm classe par IA, signal et motif visibles | SL/Rhythm-Focus-Zone (06/10/2026) | CONFIRMÉ [L] | « Conductor AI », « Buyer Priority Icon » | La page dit le but (probabilité de succès), pas la règle |
| R1-6 | Ailleurs, le tri est au choix | OR/159000425783 ; HS mobile ; Attio | CONFIRMÉ [T] | Outreach « Sort Options » | — |
| R1-7 | L'appel clôt la tâche | CL/docs/call-tasks | CONFIRMÉ [T] | « Managing and completing Call Tasks » | Il faut un appel au statut « Completed », fait APRÈS la création de la tâche |
| R1-8 | Trois gestes en fin d'appel | SL/Log-a-Call (02/11/2026) | CONFIRMÉ [L] | « Log and Complete », « Log Only », « Complete Only » | « Skip » n'est pas dans cette page, mais dans SL/Skip-a-Cadence-Step |
| R1-9 | Power Dialer enchaîne, absent du mobile | CL/docs/power-predictive-dialing ; CL/docs/close-mobile-app | CONFIRMÉ [T] | « Power Dialer » ; liste des limites mobiles | Page de ton commercial |
| R1-10 | Raccourcis : surtout Close | CL/docs/keyboard-shortcuts.md ; OR/159000425949 ; Attio | CONFIRMÉ [T] | « On Inbox » ; « Open Taskflow pane » | Chez Close, une lettre seule (y ou e) range l'élément : ce que notre règle interdit |
| R1-11 | Options de report | OR/159000426292 ; CL inbox ; PD/focus-view-in-the-mobile-app ; Attio | CONFIRMÉ [T] | Outreach « Re-Prioritize Snoozed Tasks » ; Close « Next Lead » ; Attio « Creating a task » | Chez Close, reporter une affaire change aussi sa date de signature prévue. Les choix d'Attio sont ceux de la date d'échéance |
| R1-12 | Les tâches suivent le nouveau responsable | SL/Manage-Cadence-and-Tasks-Settings ; CL call-tasks ; OR/159000425903 | EN PARTIE [L/T] | Salesloft « Automatic Tasks Reassignment » ; Outreach « Long Absence » | **Jamais automatique d'office** : interrupteur chez Salesloft, réglage « Propagate Prospect Ownership » chez Outreach, geste en masse chez Close |
| R1-13 | HubSpot : la séquence attend la tâche | HS/sequences/enroll-contacts-in-a-sequence (07/12/2026) ; create-and-edit-sequences (02/12/2026) | CONFIRMÉ [T] | « Continue without completing task » ; « Execute steps on business days only » | La page de création présente la pause comme une case à cocher, la page d'inscription comme le défaut |
| R1-14 | Outreach et Apollo sautent une tâche trop vieille ; le report ne repousse pas le saut | OR/159000426204 ; OR/159000425233 ; docs.apollo.io/reference/create-sequence | CONFIRMÉ [T] | « Skip task when overdue by » ; paramètre `auto_skip_in_x_days` | Option à activer, vendue à part chez Outreach (« Auto Skip Task SKU ») |
| R1-15 | Aucun traitement d'une tâche reportée plusieurs fois | (absence) | EN PARTIE [T] | salesbond.app, « The weekly check » | Absence vraie dans les aides lues. Mais le blog que R1 cite lui-même donne une règle : reporter deux fois la même tâche veut dire qu'il faut parler de l'affaire |
| R1-16 | Les retards s'entassent, on fait le ménage | OR/159000425591 ; community.hubspot.com …/135291/2 ; salesbond.app | CONFIRMÉ [T/L/T] | Outreach « Step 1 » et « Step 4 » | « Plus de 30 jours » est un exemple. Chez salesbond, « faire » veut dire clore ce qui était déjà fait mais pas coché |
| R1-17 | La réponse arrête la séquence, PARTOUT | HS create-and-edit-sequences ; CL/docs/workflows ; Attio ; Apollo ; OR/159000425864 ; SL/Create-a-Cadence (06/10/2026) | EN PARTIE [T/L] | HubSpot « Automatic unenrollment triggers » ; Close « Workflow Goals » ; Attio « Exit criteria » | **« Partout » est trop fort.** HubSpot, Attio, Apollo et Salesloft : réponse à un E-MAIL (ou réunion, chez HubSpot). Seul Close compte aussi SMS et appel entrant. Outreach : selon un réglage de la séquence. Salesloft : case à cocher (page désormais lue). Aucun ne parle de WhatsApp |
| R1-18 | « Toujours une prochaine action » : trois mécanismes | help.nocrm.io …/65-sales-activities (26/12/2026) ; nocrm.io/academy/to-dos ; PD/how-can-i-disable-the-follow-up-activity-pop-up ; Odoo 18 activities | CONFIRMÉ [T] | noCRM « Standby » ; Odoo « Chaining Type » | noCRM ajoute un seuil d'alarme : au-delà de 100 éléments à faire, on perd la main |
| R1-19 | « Rotting » ignore la prochaine activité | PD/the-rotting-feature.md | CONFIRMÉ [T] | « What counts towards the inactive days? » | Modifier un champ suffit aussi à effacer l'alerte |
| R1-20 | Absences et jours non travaillés | SL/Pause-Cadences ; docs.apollo.io/reference/tasks ; OR/159000425903 ; OR/159000425491 | CONFIRMÉ [L/T] | Apollo « Due date and adherence » | Apollo : le passage au lundi vaut pour les étapes à délai en jours et les tâches venues du CRM ; une tâche datée à l'heure garde son heure |
| R1-21 | Listes d'issues standard | HS/records/manually-log-activities-on-records (16/11/2026) ; SL/Manage-Dispositions-and-Sentiments ; CL/docs/outcomes | CONFIRMÉ [T/L/T] | HubSpot « Call outcome » | — |
| R1-22 | Ce que l'issue déclenche | OR/159000425864 ; OR/159000425783 ; SL/Log-a-Call ; CL outcomes ; forum Zoho ; HS/object-settings/set-up-lead-pipeline-automation (24/11/2026) | CONFIRMÉ [T/L] | Outreach « Before you begin » ; HubSpot « Move lead to connected » | Point HubSpot relevé : page lue. C'est une automatisation à activer |
| R1-23 | La vue « retards par personne » est rarement toute faite | HS/tasks/filter-tasks-and-manage-task-views (19/10/2026) ; HS …/manage-sales-activities-in-the-updated-sales-workspace (14/12/2026) ; CL | EN PARTIE [T] | HubSpot « Assignee: Me » | Vrai pour HubSpot et Close. **Pas vrai ailleurs** : Outreach a les filtres tout prêts « Your reports » et « Your team » ; Kommo compte les tâches « Expired » par personne et par type (R5-12). Un utilisateur Close à visibilité restreinte ne voit pas les autres boîtes |
| R1-24 | Salesloft mesure l'exécution ; ne compte pas les retards ouverts | SL/Cadence-Analytics ; SL/Salesloft-Metrics-Glossary | CONFIRMÉ [L] | Glossaire « Overdue Steps », « % Skipped Steps » | Le point fort du rapport. Le panneau donne « On-time steps % » ; la formule des étapes sautées est dans le glossaire |
| R1-25 | Exceptions montrées au commercial ; rien pour le chef | (synthèse) | EN PARTIE [T] | Kommo, set-up-kommo-for-a-sales-team, « Step 13 » | Kommo documente une vue du chef (non attribués, sans réponse, en retard, bloqués) et conseille une alerte sur les retards prioritaires |
| R1-26 | Résumé du matin court et conditionnel | HS/tasks/task-reminders-and-daily-digest (13/08/2026) ; Attio notifications ; PD (03/09 et 17/12/2026) | CONFIRMÉ [T] | HubSpot « Receive task daily digest emails » | Le résumé HubSpot ne compte que « dû aujourd'hui », PAS les retards. Attio, lui, les inclut |
| R1-27 | Close ne notifie pas ; Outreach seulement l'urgent | CL inbox ; CL/feature-guide/tasks ; OR/159000426292 | EN PARTIE [T] | Outreach « Re-Prioritize Snoozed Tasks » | Outreach alerte aussi, dans l'application, pour une tâche REPORTÉE si on coche la case. Close envoie un push pour un SMS reçu (page mobile) |
| R1-28 | Le mobile montre moins | PD focus-view ; HS/mobile/use-tasks-in-the-hubspot-mobile-app (30/10/2026) ; SL/Log-a-Call-from-Salesloft-Mobile ; CL mobile | CONFIRMÉ [T/L] | Pipedrive « Overdue activities widget » | L'interrupteur « tâche de suite » de HubSpot est maintenant lu dans sa page (« Follow up task ») |
| R1-29 | Après l'appel, la consignation s'ouvre seule | PD/web-to-mobile-calling (03/09/2026) | EN PARTIE [T] | « Accessing the web-to-mobile feature » et « Call log » | **La fenêtre s'ouvre sur l'ORDINATEUR**, pas sur le téléphone. Cette page ne prouve pas qu'une application rouvre la fiche au retour du téléphone |
| R1-30 | Aucune page lue ne décrit l'écran « tout est fait » | CL/feature-guide/tasks | FAUX [T] | « View All Tasks for All Leads », dernière image : écran vide avec un message centré de félicitation | Close le montre, dans une page que R1 cite. Reste vrai pour le chargement et l'erreur |

**Compte R1 : 21 CONFIRMÉ · 8 EN PARTIE · 1 FAUX.**

---

## 2. R2 — outils solaires (38 constats, 36 jugés)

| N° | Ce qu'il affirme | Adresse | Verdict | Repère et ce que la page dit | Correction ou précision |
|---|---|---|---|---|---|
| R2-1 | Aurora signale chaque vue, première vue marquée, vues regroupées | docs.aurorasolar.com/reference/events | CONFIRMÉ [T] | `web_proposal_viewed`, `IS_FIRST_VIEW` | — |
| R2-2 | Lien expirant à 30 jours, régénérable | docs.aurorasolar.com/docs/retrieve-web-proposal-url | CONFIRMÉ [T] | « Considerations » | C'est la durée PAR DÉFAUT qu'on fait augmenter par l'éditeur |
| R2-3 | Bouton « rappelez-moi » dans la proposition | help.aurorasolar.com …/14883209518995 | ILLISIBLE | Refus 403 constaté | Un extrait de recherche va dans le même sens. La page produit lisible (aurorasolar.com/sales-mode) n'en parle pas. Ne fonde rien |
| R2-4 | OpenSolar : alerte à part quand un devis PÉRIMÉ est rouvert ; bouton masqué | support.opensolar.com …/8770452046223 (403) ; remplaçante : developers.opensolar.com/api/events | EN PARTIE [T] | Liste des événements : n° 105, « Customer Viewed Expired Online Proposal », distinct de la vue ordinaire | **L'alerte à part est maintenant prouvée** par la doc développeur. Le bouton masqué reste non prouvé (extrait seulement) |
| R2-5 | OpenSolar promet alerte et détail de lecture, avec réserves | opensolar.com/proposals ; /sales-machine-proposal | CONFIRMÉ [T] | Liste de fonctions | Promesse |
| R2-6 | Pylon : trois alertes par personne | getpylon.com/blog/september-2026-update-uk ; /july-2026-update | CONFIRMÉ [T] | « Proposal View Notifications » | Éteintes d'office. C'est la version britannique |
| R2-7 | Reonic suit l'ouverture ; Solo liste les vues client ET commercial | reonic.com …/360h/sales ; help.gosolo.io/customer-page-walkthrough (02/10/2026) | CONFIRMÉ [T] | Solo « Insights Tab » | La page ne dit pas si les deux sortes de vues sont séparées |
| R2-8 | Solargraf : prévenir les assignés à chaque ouverture | solargrafsupport.enphase.com …/tailor-your-account | ILLISIBLE [L] | Page vide à la lecture | L'article du même nom sur solargraf.com (10/12/2021) se lit et ne contient PAS l'option. Ne pas citer |
| R2-9 | Aucune doc ne montre « ouvert → tâche créée » | (absence) | EN PARTIE [T] | Outreach, OR/159000425783, « Task Origin » ; OR/159000425591, « Step 4 » | Tient pour les pages SOLAIRES lues. **Faux en général** : Outreach crée des tâches depuis l'ouverture d'un e-mail, et prévient que cela peut fabriquer trop de tâches d'appel |
| R2-10 | Relance au temps passé dans un statut | support.jobnimbus.com/how-do-i-create-a-time-based-automation ; acculynx.com/5-sample-… (31/10/2024) | CONFIRMÉ [T] | « Specify when to run the Automation » | Pour un devis, on peut aussi partir de sa création ou de sa mise à jour |
| R2-11 | Spotio : intervalles comptés depuis l'inscription | support.spotio.com …/1500002902722 (21/05/2026) | EN PARTIE [T] | « Set the Timing for the Autoplay Steps » | L'inscription ne sert de départ qu'à l'étape 1 ; ensuite l'intervalle est entre deux étapes. Le reste tient, y compris le silence sur l'arrêt à la réponse |
| R2-12 | WhatsApp prérempli, envoyé par la personne | opensolar.com/product-updates/release-3-10 | CONFIRMÉ [T] | Rubrique Inde | Le réglage du message est à l'échelle de l'organisation |
| R2-13 | Solteo : page client | les-energies-renouvelables.eu/solteo-… | CONFIRMÉ [T] | « mini-site » du client | Promesse, article tiers |
| R2-14 | Enerflo : rappels de rendez-vous | EF/12694120 et 12694151 (16/11/2026) | CONFIRMÉ [T] | « Communication », « Select Sender (reply-to) » | Le choix de qui reçoit la réponse n'est décrit que pour l'E-MAIL, pas pour le SMS |
| R2-15 | Enerflo DEMANDE de qualifier chaque rendez-vous | EF/12694120 | EN PARTIE [T] | « Status » : « Sat », « Rescheduled », « Cancelled » | L'utilisateur PEUT qualifier ; rien ne dit que c'est obligatoire. Notre « issue de visite obligatoire » est un choix maison, pas un usage constaté |
| R2-16 | Absence au rendez-vous : seulement des promesses | opensolar.com/post/how-ai-agents-… (10/11/2026) ; sunbasedata.com/blog/… (06/10/2025) ; salesrabbit.com/insights/… | CONFIRMÉ [T] | Sunbase « Stage 3 » ; SalesRabbit « The "Not Home" Void » | Le taux de 25 à 40 % est bien sans source |
| R2-17 | Aurora : visite technique en événements | docs.aurorasolar.com/reference/events | CONFIRMÉ [T] | `site_survey_status_changed` | — |
| R2-18 | Spotio : écran du jour, flux et séquences bloquées | support.spotio.com …/1500002902722 | CONFIRMÉ [T] | « Home Screen & the Notifications Feed » | — |
| R2-19 | Boîtes « mes tâches » | EF/12717402 ; opensolar.com/project-management-crm | CONFIRMÉ [T] | OpenSolar « Activity Center » | — |
| R2-20 | Reonic : une prochaine action recommandée | reonic.com/en-gb/ai-sales | CONFIRMÉ [T] | « One recommended next action » | R2 a manqué une promesse de la même page : noter et classer les demandes, en disant pourquoi celle-ci passe d'abord |
| R2-21 | Mise en attente avec motif et note | EF/12718261 (27/03/2026) | CONFIRMÉ [T] | « On Hold » | Motif « si exigé ». Aucune date de retour : c'est à nous de l'ajouter |
| R2-22 | Alerte de retard : promesses | Solteo ; sunbasedata.com/solar/solar-crm-software | CONFIRMÉ [T] | Sunbase : actions en retard, affaires inactives | Promesse |
| R2-23 | Solargraf : quatre compteurs et délais | solargraf.com/blog/your-solar-business-… (30/06/2026) | CONFIRMÉ [T] | « four KPI cards » | Promesse |
| R2-24 | Reonic : tableau commercial | reonic.com/en-gb/product/360h/sales | EN PARTIE [T] | Rien à cette adresse | Le tableau existe, mais sur **reonic.com/en-gb/product/360h/crm/**. Corriger l'adresse. Vues enregistrées réservées aux administrateurs |
| R2-25 | Enerflo : classement et historique | EF/15810196 (02/07/2026) ; EF/12718466 | CONFIRMÉ [T] | « History » | — |
| R2-27 | Aucun repère solaire mesuré | surgepv.com/blog/… (04/11/2026) ; quickestimate.co/blog/… (31/10/2026) | CONFIRMÉ [T] | SurgePV, introduction | Attention : la même page SurgePV affirme ensuite, sans source, qu'il faut cinq contacts ou plus. Ne pas reprendre |
| R2-28 | Cadences proposées | mêmes adresses | CONFIRMÉ [T] | QuickEstimate « Before the cadence starts » | Oublié : SurgePV finit par un message d'adieu vers J14. L'adresse QuickEstimate redirige vers /solar-lead-followup-cadence |
| R2-29 | Études sur le premier contact | aurorasolar.com/boost-your-solar-sales-… | CONFIRMÉ [T] | Paragraphes « 2015 », « 2007 », « 3.5 million leads » | Études rapportées, non lues à la source |
| R2-30 | Persévérer au-delà de trois mois | aurorasolar.com/?p=715 | CONFIRMÉ [T] | « Not Giving Up On Leads Too Soon » | « La plupart » vaut pour les trois mois ; pour l'absence de rappel, le chercheur dit « parfois » |
| R2-31 | 50 % citent conclusion et relance | aurorasolar.com/why-solar-deals-stall-… | CONFIRMÉ [T] | « 2026 Aurora Solar Snapshot » | La question mélange conclure et relancer : ce n'est pas le poids de la relance seule |
| R2-32 | Motif attaché au statut | EF/12785728 (16/11/2026) | CONFIRMÉ [T] | « Deal Dispositions » | La page ne dit pas que le motif est obligatoire |
| R2-33 | Liste « dernière chance » | aurorasolar.com/blog/3-spring-cleaning-tips-… | CONFIRMÉ [T] | Conseil n° 1 | Conseil, pas une fonction |
| R2-34 | Réveil long | aurorasolar.com/?p=715 | CONFIRMÉ [T] | même rubrique que R2-30 | — |
| R2-36 | OpenSolar 3.12 au téléphone | opensolar.com/product-updates/release-3-12 | CONFIRMÉ [T] | « Mobile Experience », Inde | — |
| R2-37 | Spotio sur mobile | support.spotio.com …/1500002902722 | CONFIRMÉ [T] | « Enroll Contacts (Web & Mobile) » | — |
| R2-38 | Enerflo n'alerte que si non connecté | EF/12773588 (16/11/2026) | CONFIRMÉ [T] | « Note » finale | Seulement pour les MENTIONS dans une note d'affaire, et à activer |

**Compte R2 : 29 CONFIRMÉ · 5 EN PARTIE · 2 ILLISIBLE · 2 non jugés (R2-26, R2-35 : absences).**

---

## 3. R5 — WhatsApp, téléphone, Maroc (40 constats, 38 jugés)

| N° | Ce qu'il affirme | Adresse | Verdict | Repère et ce que la page dit | Correction ou précision |
|---|---|---|---|---|---|
| R5-1 | « Sans réponse » est un état calculé | RI/inbox/filtering-and-sorting-conversations-in-inbox (18/11/2026) | CONFIRMÉ [T] | « Unreplied » : “Automated messages count as replies.” | **Précision décisive, absente de R5** : un accusé de réception automatique fait SORTIR le client de la liste. Chez nous, seul un geste humain doit l'en sortir |
| R5-2 | Le report retire puis ramène, avec notification | RI/inbox/managing-contacts-in-inbox (18/11/2026) | CONFIRMÉ [T] | « Snoozing a Contact » | La page ne dit PAS que la fiche revient en tête ni avec sa raison : c'est notre ajout |
| R5-3 | Catégorie de clôture figée | RI/inbox/assigning-and-closing-a-conversation (24/12/2026) | CONFIRMÉ [T] | Dernière question de la FAQ | — |
| R5-4 | Journal d'appels à trois issues | RI/dashboard-reporting/reports-calls (09/12/2026) | CONFIRMÉ [T] | « Call Status » | « Missed » = entrant manqué ; « No Answer » = sortant sans réponse |
| R5-5 | Tableau réservé au responsable, du plus long au plus court | RI/dashboard-reporting/dashboard (09/12/2026) | CONFIRMÉ [T] | « Dashboard Widgets », cinq blocs | — |
| R5-6 | Le chef commente dans la fiche | RI/reporting-and-analytics/supervising-sales-agents (17/11/2026) | CONFIRMÉ [T] | « Assign follow-up tasks to agents » | — |
| R5-7 | Coexistence : des pertes réelles | RI/whatsapp/whatsapp-coexistence (23/12/2026) | EN PARTIE [T] | « Known limitations », « Feature changes after connecting » | **Historique, appels et groupes ne sont pas perdus par la commerciale** : l'historique reste dans l'application ; c'est respond.io qui ne les reçoit pas. Ce qui se perd dans l'application : créer des listes de diffusion, corriger ou effacer un message envoyé, vue unique, position en direct |
| R5-8 | Un responsable et une prochaine action par prospect actif | KM/set-up-kommo-for-a-sales-team (22/12/2026) | CONFIRMÉ [T] | Points clés du début ; « Step 14 », fin de journée | Conseil de méthode, pas un blocage du logiciel (R5 le disait) |
| R5-9 | Routine du responsable, matin et soir | même page | CONFIRMÉ [T] | « Step 14 », colonne « Manager routine » ; « Step 9 » | La page donne aussi une liste « prospects sans prochaine tâche » pour le vendeur |
| R5-10 | Vues enregistrées | KM/manage-client-messages-in-kommo (19/11/2026) | CONFIRMÉ [T] | « saved working views » | Vues à créer soi-même |
| R5-11 | Engagement écrit → tâche proposée | même page | CONFIRMÉ [T] | « Task Suggestions » | IA |
| R5-12 | Rapport par type : New, Expired, Closed | KM/team-performance (07/08/2026) | CONFIRMÉ [T] | « User details », « Tasks » | Compté PAR PERSONNE. Les gabarits « 3 jours », « 5 minutes », « 23 h » ne sont pas dans le texte de la page des gabarits : à retirer |
| R5-13 | Odoo : discussion de groupe, pas de responsable unique | odoo.com …/19.0/fr/…/whatsapp.html | EN PARTIE [T] | Début de page et « Notifications » | Vrai à l'arrivée d'un message du client. Ensuite, seuls les participants de la conversation sont prévenus ; tous le sont de nouveau après 15 jours sans réponse |
| R5-14 | Robot d'une petite activité, règles d'arrêt | github.com/khadmatona1/khadmatona/pull/45 (13/12/2026) | CONFIRMÉ [T] | « Le bot se retire si… », « Relances » | Agence immobilière. Nouveaux clients seulement. C'est une intention de code éteinte d'office, pas un résultat d'usage |
| R5-15 | Fenêtre de 24 h | FB/pricing ; FB/messages/send-messages | CONFIRMÉ [T] | « customer service window » | Un appel du client l'ouvre aussi |
| R5-16 | Prix changé le 01/10/2026 | FB/pricing | CONFIRMÉ [T] | « Free tier of monthly service messages » ; « Free entry point window » | — |
| R5-17 | Accord préalable et refus à respecter | whatsappbusiness.com/policy | CONFIRMÉ [T] | Règles de contact ; « Best Practices for Opt-In » | L'accord vise aussi les APPELS, avec un accord séparé conseillé. La politique vise tout usage professionnel, pas seulement l'API |
| R5-18 | Application simple : listes et rappels non vérifiés | faq.whatsapp.com/1492919362154215 ; ajout : faq.whatsapp.com/2861038884085362 | EN PARTIE [L] | « Outils », « Listes » | **Réponse trouvée** : l'aide officielle décrit des listes, 20 au plus. Aucune fonction de date ou de rappel sur les pages lues |
| R5-19 | Appels par l'API : pays et limites | FB/calling ; FB/calling/user-call-permissions | CONFIRMÉ [T] | « Business-initiated calling » ; « Limits » | Le Maroc reste une déduction |
| R5-20 | Fiche CNDP | cndp.ma …/fiche_CNDP_Prospection_RT_fr.pdf | CONFIRMÉ [T, PDF] | Questions 01, 02 et 04 | Peine : trois mois à un an ET amende, OU l'une des deux. La fiche vise les messages ; elle ne parle pas d'appel humain |
| R5-21 | Guide d'avocats | avocatlib.ma/en/legal-guides/… | CONFIRMÉ [T] | Article 27 de la loi 31-08, cité par la page | Pas un texte officiel |
| R5-22 | Enregistrement d'appels critiqué | ar.lesiteinfo.com/… | CONFIRMÉ [T] | Communiqué de l'observatoire | La page va plus loin que R5 : elle invoque l'article 447-1 du code pénal (enregistrer sans accord). À soumettre à un juriste |
| R5-23 | Raccourcis respond.io | RI/inbox/using-the-command-palette (09/12/2026) | CONFIRMÉ [T] | Ctrl+K, M, U, Q, L, / | — |
| R5-24 | Durées de report non documentées | managing-contacts-in-inbox | CONFIRMÉ [T] | « Choose a snooze duration » | — |
| R5-25 | Gestes comptés d'après la doc | assigning-and-closing-a-conversation | CONFIRMÉ [T] | « Adding a Closing Note » | Reste une déduction : aucun écran vu |
| R5-26 | L'écho ne déclenche rien | whatsapp-coexistence | CONFIRMÉ [T] | « Behavior of echo messages » | Les messages envoyés depuis WhatsApp pour Windows n'arrivent pas du tout |
| R5-27 | 7 auteurs, compte restreint ou banni | apps.apple.com, avis EG, MA, SA | CONFIRMÉ [T] | Avis « banned / restricted » | Trois avis égyptiens au texte identique : bien comptés pour un. Un cas suit un piratage, un autre un conflit personnel : cinq cas parlent d'usage normal |
| R5-28 | Outils de l'application en panne | apps.apple.com, avis DZ | CONFIRMÉ [T] | Boutons d'étiquette, réponses rapides | Trois auteurs, petit échantillon |
| R5-29 | Trois consommateurs, Émirats | emaratalyoum.com (28/09/2024) | CONFIRMÉ [T] | Témoignages nommés de l'article | — |
| R5-30 | Horaires et fréquence aux Émirats | uaelegislation.gov.ae | ILLISIBLE | Refus 403 constaté | Aucun chiffre utilisable |
| R5-31 | Vocaux : 80 % au Brésil | blog.opinionbox.com (05/10/2026) ; alwatan.com.sa | CONFIRMÉ [T] | Paragraphe sur l'édition 2026 | Déjà 80 % l'année d'avant : c'est le message écrit qui a chuté |
| R5-32 | Canaux au Maroc | anrt.ma, enquête TIC (PDF) | CONFIRMÉ [T, PDF] | Pages 25 et 36 du document | 85 % = au moins un appel VoIP par jour, sur toutes les applications de ce type |
| R5-33 | Aucune étude marocaine sur les heures | wivoagency.com ; maqsam.com | CONFIRMÉ [T] | — | Vaut pour les pages citées |
| R5-34 | Délais de réponse sans source | anima.ma ; wivoagency.com ; kryptex.ae ; azhal.io | CONFIRMÉ [T] | — | — |
| R5-35 | Ce qui est dit insistant | anima.ma ; azhal.io ; clickyourfuture.com ; Opinion Box | EN PARTIE [T] | AZHAL, passage sur la relance | AZHAL conseille UN SEUL message, un jour après ; deux, c'est déjà beaucoup. R5 écrit « deux au plus » dans ses contradictions : faux |
| R5-37 | Résumé d'appel au survol | reports-calls | CONFIRMÉ [T] | « Call summary » | — |
| R5-38 | Vocabulaire fermé d'états | reports-calls | CONFIRMÉ [T] | « Call Event », « Call Status » | — |
| R5-40 | Ton : court, du neuf ; darija jamais traitée | clickyourfuture.com ; azhal.io ; etisalna.sa | EN PARTIE [T] | ClickYourFuture, section sur les relances | Le ton est confirmé. Mais le robot de R5-14 a des textes en darija, réunis dans un fichier du dépôt public (`LeadBotScript`, non ouvert) : une piste que R5 n'a pas vue |

**Compte R5 : 32 CONFIRMÉ · 5 EN PARTIE · 1 ILLISIBLE · 2 non jugés (R5-36 absence, R5-39 extrait).**

---

## 4. Comptes

| Verdict | R1 | R2 | R5 | Total |
|---|---|---|---|---|
| CONFIRMÉ | 21 | 29 | 32 | **82** |
| EN PARTIE | 8 | 5 | 5 | **18** |
| NON TROUVÉ | 0 | 0 | 0 | **0** |
| FAUX | 1 | 0 | 0 | **1** |
| ILLISIBLE | 0 | 2 | 1 | **3** |
| Non jugé | 0 | 2 | 2 | 4 |
| Total | 30 | 38 | 40 | 108 |

Aucun constat entier n'est « non trouvé », mais deux morceaux le sont : le tableau Reonic à l'adresse donnée (R2-24) et les
gabarits Kommo « 3 jours / 5 minutes / 23 h » (R5-12). Les trois lanes ont donc lu juste dans l'ensemble. Leurs erreurs vont
presque toujours dans le même sens : une OPTION présentée comme un comportement d'office, ou « aucun » écrit trop large.

## 5. À retirer ou à réécrire avant d'en faire une exigence

**À retirer**
1. R1-30, première moitié : « aucune page ne décrit l'écran tout est fait ». Close le montre.
2. R2-8 : option Solargraf, introuvable sur une page lisible.
3. R2-3 : bouton « rappelez-moi » d'Aurora comme preuve. L'idée peut rester, présentée comme la nôtre.
4. R5-30 : horaires et fréquences des Émirats.
5. R5-12, seconde phrase : gabarits de robot Kommo.

**À réécrire** (version juste)
1. **R1-17** : la réponse arrête la séquence surtout quand c'est un e-mail ; un seul outil lu compte l'appel entrant et le SMS ;
   WhatsApp n'est couvert par aucun. Le geste « il m'a répondu » n'est donc pas une copie, c'est un manque à combler.
2. **R1-29** : la fenêtre d'après-appel s'ouvre sur l'ordinateur. « Rouvrir au retour du téléphone » reste à prouver sur un vrai téléphone.
3. **R1-4** : les suggestions HubSpot disparaissent après 7 à 30 jours même sans rien faire. Un oubli détecté chez nous ne doit
   jamais expirer seul.
4. **R1-12** : la suite des relances vers le nouveau responsable est une option à activer partout, pas l'usage d'office.
5. **R1-23 et R1-25** : des vues du chef toutes faites existent (filtres Outreach, tâches expirées par personne chez Kommo).
6. **R1-27** : Outreach peut aussi alerter pour une tâche reportée.
7. **R1-15** : ajouter la règle du second report (en parler), trouvée dans un blog, sans mesure.
8. **R2-4** : la réouverture d'un devis périmé est bien un événement à part chez OpenSolar ; le bouton masqué reste à prouver.
9. **R2-9** : « aucun éditeur SOLAIRE lu » ; Outreach le fait pour les e-mails et avertit du trop-plein.
10. **R2-11** : intervalle entre étapes, sauf la première.
11. **R2-15** : qualification possible, pas exigée.
12. **R2-24** : bonne adresse, page « crm ».
13. **R5-1** : ajouter que les messages automatiques comptent comme réponses chez respond.io.
14. **R5-7** : distinguer ce que l'application perd de ce que l'outil ne reçoit pas.
15. **R5-13** : la diffusion à tous ne vaut qu'au premier message.
16. **R5-18** : listes confirmées (20 au plus) ; aucun rappel daté sur les pages lues.
17. **R5-35** : AZHAL dit un seul message.
18. **R5-40** : une source en darija existe.

## 6. Éditeurs et sites qui ont refusé la lecture (aucun contournement)

| Site | Ce qui s'est passé le 27/12 | Effet |
|---|---|---|
| help.aurorasolar.com | 403 | R2-3 illisible |
| support.opensolar.com | 403 | R2-4 rattrapé en partie par developers.opensolar.com |
| uaelegislation.gov.ae | 403 | R5-30 illisible |
| solargrafsupport.enphase.com | page vide (écran de chargement) | R2-8 illisible |
| community.hubspot.com | lecture brute refusée (403), lue par l'outil de lecture habituel | R1-16, un seul avis |
| help.salesloft.com, faq.whatsapp.com | texte brut vide, contenu rendu seulement par l'outil de lecture | verdicts [L] |

Non rouverts, parce qu'aucun constat jugé n'en dépend : knowledge.apollo.io, hbr.org et les autres « non lus » des trois rapports.
Pages citées en complément et non recontrôlées une à une : statuts et étapes Salesloft hors tableau, étape « Skip » dans
Rhythm, digitgrow (parcourue, cohérente avec R5), chat et dates d'expiration de Solo.

## 7. Cinq points où les rapports se contredisent ou sont trop beaux pour être vrais

1. **« Le devis ouvert crée une tâche : nous serions en avance » (R2-9, idée n° 1 de R2).** Une page que R1 a lue montre
   qu'Outreach le fait pour les e-mails, et la range parmi les CAUSES de retards qui s'entassent. L'idée reste bonne, avec un
   garde-fou écrit : une seule ligne par devis, vues regroupées, vues internes exclues.
2. **La file « le client attend » et l'accusé de réception automatique (R5, idées n° 1 et n° 8) s'annulent** si on copie
   respond.io : le message automatique vide la liste. À trancher dans l'exigence : seul un humain fait sortir le client de la file.
3. **« La réponse arrête tout, partout » (R1-17) contre Spotio qui n'en dit rien (R2-11) et la coexistence qui ne déclenche rien
   sur l'écho (R5-26).** L'arrêt automatique vit dans l'e-mail. Au téléphone et sur WhatsApp, il dépend d'un geste humain, donc
   d'un oubli possible.
4. **« Le chef n'a presque jamais de vue toute faite » (R1-23, R1-25) contre R5-5, R5-9 et R5-12**, qui en décrivent trois. À
   l'inverse, l'aide Salesloft dit que ses étapes en retard ne comptent que ce qui a fini par être fait : un tableau peut
   afficher zéro retard alors que rien n'avance. C'est la mise en garde la plus solide pour notre « Contrôle du suivi ».
5. **Les nombres de relances.** SurgePV écrit qu'aucun repère solaire n'existe, puis affirme sans source qu'il faut cinq
   contacts ; AZHAL en veut un, ANIMA un, ClickYourFuture trois, QuickEstimate quatre. Aucun n'est mesuré. Le nombre de relances
   de TAQINOR doit venir de ses propres données.

Deux trop-beaux de moindre portée : le « +60 % d'appels » du Power Dialer (témoignage de client sur la page de Close, non repris
par R1, à ne pas reprendre) et le taux d'absence de 25 à 40 % de Sunbase (sans source).

## 8. Limites de ce contrôle

- Contrôle de TEXTES : aucun produit n'a été ouvert ni essayé. Une page d'aide peut être en retard sur le logiciel.
- Les 11 verdicts R1 et R5 qui passent par Salesloft, le forum HubSpot ou l'aide WhatsApp reposent, pour cette part, sur un
  lecteur automatique interrogé mot à mot.
- Les pages en arabe ont été lues sur leurs passages utiles, sans relecture par une personne arabophone.
- Rien ici ne vaut avis juridique (R5-17, R5-20 à R5-22).
