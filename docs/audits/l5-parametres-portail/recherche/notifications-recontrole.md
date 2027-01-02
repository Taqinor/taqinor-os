# Notifications — recontrôle des affirmations (01/01/2027)

Six agents neufs (modèle sonnet), qui n'avaient pas fait la recherche, ont ROUVERT les pages et comparé chaque ligne à ce
que la page dit. Liste « écran » : les 371 points cités par une exigence de `notifications-SYNTHESE.md`. Liste
« échantillon » : un point sur cinq des 570 autres points lus (114), pris à intervalle fixe.

**Total : 485 points recontrôlés · TENUE 465 · TENUE-SENS 5 (le sens tient, la citation n'est pas mot pour mot) ·
NON TENUE 14 · ILLISIBLE 1 (page refusée à la réouverture, non contournée).**

Limite de ce contrôle, dite par les six agents : les pages HTML sont relues à travers le même outil de lecture (un petit
modèle restitue la page) ; seuls les PDF et les images ont été ouverts directement. « TENUE » veut donc dire « retrouvé une
seconde fois par une lecture indépendante », pas « comparé au code source de la page ». Les 14 écrans vus (T7-S-01 à 13) ont
été recontrôlés sur les images, sans rouvrir les pages qui les portent.

Aucune lane n'a été renvoyée : aucun échantillon n'a échoué (au plus 5 lignes non tenues sur 87 dans une partie), et les
lignes non tenues portent sur un détail (un nombre, une attribution, une portée) plus que sur le fond.

## Ce qui n'a pas tenu, et ce que cela change

| point | exigence touchée | ce qui ne tient pas | suite donnée |
|---|---|---|---|
| T1-F-10 | N-13 | la page n'écrit pas que le push est « limité » à ces événements | retiré de la preuve de N-13, qui garde quatre points |
| T2-S-07 | N-61 | « une seule taille » de pastille n'est pas dans la page ; la règle sur la couleur y est | gardé pour la couleur seulement |
| T2-S-02 | aucune | la page va jusqu'à la figure 20, pas 19 | sans effet |
| T4-F-13 | N-15 | le report après la plage ne vaut que pour la période de l'hôte, pas pour celle d'une personne | retiré de la preuve de N-15 |
| T3-F-16 | N-18 | la phrase porte sur un changement d'approbateur, pas sur une délégation temporaire | retiré ; la partie « sort de ce qui attend déjà » de N-18 devient une proposition sans preuve |
| T3-F-31 | N-15 | 11 personnes dans le fil, pas 10 | gardé, nombre corrigé ici |
| T4-F-21 | N-03 | l'expéditeur n'est pas exclu en général : relire son propre e-mail depuis sa messagerie PEUT compter comme une ouverture | gardé : cela renforce N-03 (nos propres ouvertures sont à écarter nous-mêmes) |
| T4-V-16 | N-21 | rien ne montre que l'auteur de la réponse parle pour l'éditeur | gardé comme voix d'utilisateur, plus comme réponse d'éditeur |
| T4-V-03 | N-19 | page refusée à la réouverture (trop de requêtes) | retiré de la preuve de N-19, qui garde treize points |
| T5-V-09 | aucune | « quatre autres auteurs » : deux seulement confirment le manque | le compte du thème « alerte qui n'arrive pas » baisse de deux auteurs, sans effet sur son rang |
| T6-F-39 | N-30 (rejetée) | le repli sur la langue par défaut n'est pas décrit ainsi | sans effet, exigence déjà rejetée |
| T7-F-09 | N-26 | le message de retour à la normale vaut pour les valeurs surveillées, pas pour l'absence de données | retiré de la preuve de N-26, qui garde deux points |
| T7-F-27 | N-04 | la page suggère bien un délai de relance | retiré ; N-04 ne repose plus que sur T7-F-26 (un éditeur) |
| T7-S-05 | N-64 | la liste dense montre 11 rangées, pas 13 ; le fond bleu marque les lignes cochées, pas le non-lu | gardé pour « deux densités » seulement |
| T7-S-09 | N-47 | les rangées de message font cinq lignes, pas trois ou quatre | gardé pour les boutons dans la rangée |
| T2-F-36, T1-F-29, T4-S-21, T6-S-32, T5-V-17 | diverses | citation traduite ou approchée ; pour T5-V-17 la cause est seulement supposée dans le fil | gardés pour le sens ; ne pas les citer mot pour mot |

Réserves notées sur des lignes TENUES : T1-F-05 (la citation est sur une autre page du même guide) ; T2-S-34 et T4-F-35
(pages datées, les lignes disaient « non datée ») ; T4-S-45 (porte sur des e-mails commerciaux, pas sur des alertes) ;
T6-F-52 (pas d'adresse notée dans la lane).

## Toutes les lignes

| point | liste | verdict | ce que dit la page rouverte, ou l'erreur |
|---|---|---|---|
| T1-F-01 | écran | TENUE | « the label is selected using a consistent priority order, not the most recent activity » |
| T1-F-05 | écran | TENUE | « removes the notification from your inbox » (Done) ; la phrase est sur la page managing-notifications-from-your-inbox, pas sur about-notifications citée par « idem » (URL à corriger) |
| T1-F-10 | écran | NON TENUE | La page annonce de NOUVEAUX types de push (revue demandée, assignations, déploiements) et des horaires ; rien ne dit que le push est « limité » à ces événements |
| T1-F-12 | écran | TENUE | « Linear selects what appears in Priority by default, » ; « never gets buried » ; 03/09/2026 |
| T1-F-16 | écran | TENUE | « sent in real-time » ; « time delays based on urgency » ; « only sent if you haven't already read » (l'envoi immédiat est aussi proposé) |
| T1-F-18 | écran | TENUE | « Snoozing hides a notification from your Inbox until the selected time. » ; saisie libre ; rappels sur issue, document, projet |
| T1-F-20 | écran | TENUE | Abonnement en créant, assigné, mentionné ; « view subscription » présent |
| T1-F-22 | écran | TENUE | J/K, U, Backspace ; « up to 2,000 open notifications » |
| T1-F-25 | écran | TENUE | « We decoupled “what” from “how,” giving users independent control over activity and push. » ; 19/03/2026 |
| T1-F-32 | écran | TENUE | « Less than 5% of Slack's users customize their notification settings. » (propos attribué à une ancienne responsable produit ; 02/02/2021) |
| T1-F-35 | écran | TENUE | 8 h-18 h à l'heure de chacun ; « 9pm on Friday night is not work time. » ; 08/09/2015 |
| T1-F-37 | écran | TENUE | « to prevent inbox overload » ; « if you're actively in Basecamp » |
| T1-F-41 | écran | TENUE | « later today, tomorrow, this weekend, next week, or pick a specific date » |
| T1-F-46 | écran | TENUE | « are sent one minute after the last update » ; maj 09/12/2026 |
| T1-F-52 | écran | TENUE | « are kept for 14 days » |
| T1-F-54 | écran | TENUE | « if you don't have Notion open » ; « haven't seen a notification within five minutes » |
| T1-S-01 | écran | TENUE | n = 237, Inde ; lots à 9am, 3pm, 9pm ; « felt more attentive, productive, in a better mood, and in greater control » ; « not in hourly batches » |
| T1-S-14 | écran | TENUE | N = 205, préenregistré, 1 sem. ; « did not affect smartphone behavior (i.e., checking frequency and screen time) » ; peur de rater accrue ; publié 2025 |
| T1-S-17 | écran | TENUE | « Avoid sending multiple notifications for the same thing, even if someone hasn’t responded. » |
| T1-S-20 | écran | TENUE | « up to four buttons » ; « Avoid providing an action that merely opens your app. » ; pas de donnée privée (« visible to others » ; « écran verrouillé » est une glose) |
| T1-S-23 | écran | TENUE | HIGH son + écran, DEFAULT son, LOW sans son, MIN ni son ni visuel ; un anodin déguisé en urgent « can produce unnecessary alarm » |
| T1-S-25 | écran | TENUE | « Android offers notification grouping to avoid overwhelming users. » ; enfants compréhensibles seuls |
| T1-S-28 | écran | TENUE | « List notifications in chronological order. » ; « grouped by source or urgency » ; « Opened and closed by user » |
| T1-S-33 | écran | TENUE | « Do not default to totally empty states. » ; pas de « aucun élément » avant la fin du chargement ; erreurs |
| T1-S-35 | écran | TENUE | « does not require any user action » ; passive « should be less intrusive » ; 2024 |
| T1-S-37 | écran | TENUE | « has questionable usability in many of its implementations » ; « most users won't discover these actions » |
| T1-S-39 | écran | TENUE | Échec listé : « aria-live="assertive" on content which is not important and time-sensitive » |
| T1-S-41 | écran | TENUE | « separates what needs your attention from what can wait » ; l'onglet « Other » n'apparaît que dans le texte alternatif d'image de docs/inbox, pas dans le changelog |
| T1-S-43 | écran | TENUE | Point vert/gris par canal ; « You cannot select only status changes » ; résumé ou immédiat ; e-mail sauté si déjà lu |
| T1-S-47 | écran | TENUE | Fil : « Unread », « More filters », 30 jours ; « in Activity and banner, or only in Activity » (ce réglage est sur la page manage-notifications, d2089e76) |
| T1-S-50 | écran | TENUE | « There were way too many options » ; « 25% the length » ; « 95% higher rate » ; 27,3 % contre 25,1 % ; 20/08/2020 |
| T1-V-18 | écran | TENUE | « My reps are currently getting double notifications out of Salesforce and HubSpot. » ; équipe marketing d'une personne ; 01/04/2020 |
| T1-V-33 | écran | TENUE | « I just want to not get notifications during off hours » ; 18/08/2017 |
| T2-F-01 | écran | TENUE | « a case-sensitive string that identifies an alert » ; même clé, même incident ; répétition ajoutée au journal |
| T2-F-04 | écran | TENUE | « Automatically pause notifications for transient alerts » ; 2, 3, 5, 10 ou 15 min ; offres payantes |
| T2-F-11 | écran | TENUE | « are dropped and do not pass to the next node » |
| T2-F-13 | écran | TENUE | « Events are grouped per subscriber (and optional grouping key). » ; « the workflow continues once » |
| T2-F-15 | écran | TENUE | Urgences haute et basse ; « will not automatically move to higher escalation levels » |
| T2-F-18 | écran | TENUE | « Alert is not acknowledged » / « not closed » ; « at most 20 times » ; répétition réservée aux offres payantes |
| T2-F-22 | écran | TENUE | « employees will no longer be able to view any other pages » « until they’ve confirmed they have read the content » ; 09/04/2018 |
| T2-F-24 | écran | TENUE | « the first time your buyer views » ; chaque fois ou nombre choisi ; créateur seul, par e-mail ; « Accept process stalled » après une heure |
| T2-F-27 | écran | TENUE | « The first time the document is opened » / « Every time it‘s opened » / « Never » |
| T2-F-36 | écran | TENUE-SENS | « 153 alerts per day » ramenées à « 8 alerts per day », équipe de 5, 11/03/2026 ; la règle des 30 jours est traduite, le texte anglais dit : zéro action humaine en 30 jours, alors relever le seuil ou retirer |
| T2-F-39 | écran | TENUE | « you may only send a message using an approved template » ; 24 h après le dernier message reçu |
| T2-F-43 | écran | TENUE | Undelivered : « we will not retry delivery », renvoi manuel ; bounced ; nouvel essai ; journaux |
| T2-F-47 | écran | TENUE | « until the next open window » ; fuseau du destinataire ; rien sur les jours fériés |
| T2-S-04 | écran | TENUE | « a leading icon or avatar, a title, a short body, a timestamp, an unread indicator » ; 23/07/2026 |
| T2-S-06 | écran | TENUE | Non lu en gras, tiroir à droite, accordéon ; « more than 3-4 categories is not recommended » |
| T2-S-08 | écran | TENUE | « Totally empty states cause confusion about how and whether the system is working. » |
| T2-S-12 | écran | TENUE | « On a narrow screen the dropdown becomes a full-screen sheet. » ; « tap targets grow to at least 44px » |
| T2-S-16 | écran | TENUE | « Reserve badges for critical information so you don’t dilute their impact and meaning. » ; 08/06/2026 |
| T2-S-19 | écran | TENUE | « cap it (`9+`, not `247`) » ; « worth acting on » |
| T2-S-21 | écran | TENUE | « Opening the panel typically clears the unread BADGE » ; vu et lu distincts ; 27/07/2026 |
| T2-S-23 | écran | TENUE | « keep Notification Center tidy by clearing out old notifications » ; contenu vu ailleurs retiré ; 21/04/2026 |
| T2-S-28 | écran | TENUE | « You are receiving this email because you have been assigned an item on <hostname> » |
| T2-S-31 | écran | TENUE | « Beyond 20+ categories, the matrix becomes a wall of toggles » ; 5 à 20 ; sections de 3 à 6 ; aucune donnée |
| T2-S-34 | écran | TENUE | « The final prototype was 25% the length of the original page! » ; tri de cartes (la page est datée du 20/08/2020, la ligne dit « non datée ») |
| T2-S-36 | écran | TENUE | Table 1 du PDF : <1 acceptable, 1 à 2 gérable, 2 à 5 (catégorie ajoutée par ASM), 5 à 10 trop exigeant, >10 inacceptable ; par 10 min |
| T2-S-51 | écran | TENUE | « un badge rouge apparaît sur l’icône des notifications en forme de cloche » ; motifs observateur, mentionné, assigné |
| T2-V-08 | écran | TENUE | « I could not find how to disable the mails to be sent » ; deux utilisateurs ; prévenu de ce qu'il crée ; v16 |
| T2-V-29 | écran | TENUE | « des fois je loupe des infos importantes » ; 09/07/2026 ; ordre des messages incohérent (authenticité toujours incertaine) |
| T1-S-04 | échantillon | TENUE | « not all notifications are equally important » ; 2 semaines, questionnaires quotidiens |
| T1-S-19 | échantillon | TENUE | « incrementing a badge or subtly inserting new data into the current view » |
| T1-S-53 | échantillon | TENUE | « HubSpot notifies me about everything » ; réponse « designed broadly » qui recommande un produit ; 09/2025 |
| T1-F-15 | échantillon | TENUE | « You cannot select only status changes. » |
| T1-F-42 | échantillon | TENUE | « you’ll see only the two most recent at the top of your sidebar » ; 10/06/2026 |
| T1-F-59 | échantillon | TENUE | « felt happier, more productive and less stressed » ; « had few benefits » ; 01/08/2019, co-auteur |
| T1-V-09 | échantillon | TENUE | « Now all alerts are rendered useless due to having too much noise. » ; 28/07/2020 |
| T1-V-21 | échantillon | TENUE | « some reps are still not receiving notifications » ; 07/10/2026 (le rôle est déduit, non écrit) |
| T1-V-31 | échantillon | TENUE | « I have it set to only notify me on direct messages or mentions for all channels. » ; 18/08/2017 |
| T1-V-42 | échantillon | TENUE | « I rage disabled all notifications. » ; « I knew they were still there. » ; vérifie plus souvent ; 10/01/2020 |
| T2-S-15 | échantillon | TENUE | « on hover on desktop, on swipe on touch » |
| T2-S-41 | échantillon | TENUE | « 187/bed/day » ; « 88.8% of the 12,671 annotated arrhythmia alarms were false positives. » ; 2014 |
| T2-F-05 | échantillon | TENUE | « Default: 30 seconds » / « Default: 5 minutes » / « Default: 4 hours » |
| T2-F-29 | échantillon | TENUE | « send email notifications to the selected users » (option) |
| T2-F-46 | échantillon | TENUE | « Send a test SMS message to a technician » ; « Ask the technician to view the message » |
| T2-V-11 | échantillon | TENUE | « here an additional step has to be done manually » ; abonnés à ajouter |
| T2-V-23 | échantillon | TENUE | « mon téléphone vibre je vois que c'est pour le boulot alors que j'y pense pas » ; 17/12/2023 |
| T2-V-34 | échantillon | TENUE | « أخطر حاجة في الجروبات إن الطلب بينزل تحت 60 رسالة في ساعة وبيتنسي » ; 09/12/2026 ; exemples « افتراضية » |
| T1-F-04 | écran | TENUE | "unsubscribes you from the conversation until you are @mentioned" |
| T1-F-07 | écran | TENUE | "Notifications that are not marked as Saved are kept for 3 months." |
| T1-F-11 | écran | TENUE | "The Priority tab separates notifications that need your attention from other updates." |
| T1-F-14 | écran | TENUE | "We do not send notifications for actions you have taken yourself." |
| T1-F-17 | écran | TENUE | "Notification delivery may be routed to an active desktop app or browser session." |
| T1-F-19 | écran | TENUE | "only stay in touch with your work during certain time periods" |
| T1-F-21 | écran | TENUE | entrée du 08/10/2026 : "Stopped sending notifications for Codex reviews without inline code comments" |
| T1-F-24 | écran | TENUE | "All new posts, Mentions, or Mute." ; auto-save immédiat ; 19/03/2026 |
| T1-F-30 | écran | TENUE | "on days you choose during certain hours" ; le réglage personnel "will override any workspace or org-level settings" |
| T1-F-34 | écran | TENUE | "Work Can Wait! Only during my work hours" ; "Basecamp holds notifications" |
| T1-F-36 | écran | TENUE | "a summary email or push notification covering everything that happened while you were away" |
| T1-F-40 | écran | TENUE | "New for you", "Previous notifications", "all caught up", "Shhh... to stop new notification alerts" |
| T1-F-45 | écran | TENUE | "when the client has opened a quote in client hub for the first time" ; admins seuls ; 09/12/2026 |
| T1-F-50 | écran | TENUE | "standardize how users receive notifications" ; "will override the default notifications" ; 21/09/2026 |
| T1-F-53 | écran | TENUE | "followers of a document (depending on their notification preferences)" |
| T1-F-57 | écran | TENUE | "into a single daily summary notification" ; 09/12/2020 (qualité d'employé de l'auteur non affichée) |
| T1-S-11 | écran | TENUE | "dropped by 30% for each additional reminder received per encounter" ; 112 cliniciens, 1 266 325 rappels, 2017 |
| T1-S-16 | écran | TENUE | "systematically captures more clicks" ; n=1009, 15 apps toutes en hausse, Teams 18,5 % contre 0,6 % |
| T1-S-18 | écran | TENUE | "Use a badge only to show people how many unread notifications they have." ; mise à jour et pas seul porteur : confirmés |
| T1-S-21 | écran | TENUE | quatre niveaux ; "as realistic as possible when assigning an interruption level" ; Time Sensitive = dans l'heure |
| T1-S-24 | écran | TENUE | "Doesn't exceed 30 characters" ; "Avoids exceeding the 40-character limit" ; ne pas répéter le titre |
| T1-S-26 | écran | TENUE | "no longer relevant, dismiss it so the user doesn't see it." |
| T1-S-30 | écran | TENUE | "should only appear for only a few seconds" ; chargement initial ; inline pour un seul composant |
| T1-S-34 | écran | TENUE | sous "When not to use" : "An error has occurred" |
| T1-S-36 | écran | TENUE | phrase mot pour mot ; 18/11/2018 |
| T1-S-38 | écran | TENUE | "at least 24 by 24 CSS pixels, except when:" |
| T1-S-40 | écran | TENUE | "Normally, only aria-live="polite" is used." ; région vide établie avant ; modifiée le 11/09/2026 |
| T1-S-42 | écran | TENUE | "Snoozing hides a notification from your Inbox until the selected time." ; U, H, "Show unread first" |
| T1-S-44 | écran | TENUE | "removes the notification from your inbox" ; Saved gardé ; filtres "assigned, participating" ; tri en masse ; groupement |
| T1-S-49 | écran | TENUE | "Users couldn't predict what would happen..." ; auto-save ; "increased 5x" ; méthode non décrite |
| T1-S-52 | écran | TENUE | "One "10 new comments" beats 10 separate notifications..." ; la synchro n'y figure qu'en défaut à éviter ("No cross-device sync") |
| T1-V-19 | écran | TENUE | "we have not received any notifications or reminders for any them, and several tasks have gone past due." ; 22/06/2021 ; "we are trying out Hubspot CRM" |
| T1-V-45 | écran | TENUE | "apparemment les notifications sont envoyés à tous les utilisateurs" ; 07/01/2022 ; rôle non indiqué sur la page |
| T2-F-02 | écran | TENUE | "will be increased by one instead of creating another alert" ; comptage arrêté après 100 |
| T2-F-08 | écran | TENUE | "batched events are further grouped by that key" ; fenêtre fixe ou glissante ; plafond 2 à 1000 |
| T2-F-12 | écran | TENUE | "They are never retried." ; fenêtre glissante ; dérogation ; statuts Capped et Overridden |
| T2-F-14 | écran | TENUE | 3 min, 10 min, "approximately 30%", "are always sent immediately" ; 25/09/2025 |
| T2-F-17 | écran | TENUE | "an acknowledged incident will re-trigger after a specified amount of time" ; éteint par défaut |
| T2-F-19 | écran | TENUE | "A level notifies its responders once, then moves on..." ; attente des heures de travail possible |
| T2-F-23 | écran | TENUE | à l'ouverture ; "Remind Me Later" ; confirmés et non confirmés, relance ; 03/11/2026 |
| T2-F-25 | écran | TENUE | "opened for the first time", "Each time a recipient opens your document", "Document delivery failed" |
| T2-F-33 | écran | TENUE | PDF lu : n=237, Inde (MTurk), 2 semaines d'essai ; bénéfices à 3 lots/jour ; "hourly batching condition did not differ from the control" (à une mesure près) |
| T2-F-38 | écran | TENUE | "you have received opt-in permission from the recipient" ; aucune exception salariés ; mise à jour 01/01/2026 |
| T2-F-42 | écran | TENUE | sent, delivered, failed, read ; read = "displayed in an open chat thread" |
| T2-F-44 | écran | TENUE | jusqu'à 3 nouvelles tentatives à environ 1 min ; "If all retries fail, moves to next notification step." ; chronologie |
| T2-S-01 | écran | TENUE | "Large icons must be circular when showing a person, but square in all other cases." |
| T2-S-05 | écran | TENUE | "any notification less than an hour old have a relative time stamp" ; ensuite heure absolue |
| T2-S-07 | écran | NON TENUE | la citation couleur y est, mais pas "Une seule taille" : la page dit seulement "Avoid mixing badge sizes in the same context." |
| T2-S-09 | écran | TENUE | "a calm, affirming message rather than a blank void" ; premier usage ; 27/07/2026 |
| T2-S-14 | écran | TENUE | "Limit contextual swipe to destructive actions." ; annulation ; cohérence ; 12/02/2017 |
| T2-S-17 | écran | TENUE | "If there are 0 things, do not show the badge." ; "99+" ; nuance : navigation "Unless there is a strong user need" (pas "seulement" absolu) |
| T2-S-20 | écran | TENUE | "how many new, unseen alerts you've received" ; pastille vidée à l'ouverture, point bleu ; 10/07/2023 |
| T2-S-22 | écran | TENUE | "The count clears when the chat is opened or marked as read." ; tout marquer lu "resets the badge count" |
| T2-S-27 | écran | TENUE | Global, Watch, Participate, On mention, Disabled, Custom ; par projet et groupe |
| T2-S-29 | écran | TENUE | boutons Subscribe et Watch ; "selected using a consistent priority order, not the most recent activity" |
| T2-S-33 | écran | TENUE | "Users who thought they'd turned off all notifications were actually still getting in-app badges" ; ×5 |
| T2-S-35 | écran | TENUE | PDF lu : 20 utilisateurs ; "17/18 respondents" ; "set a "watch" on an email thread" |
| T2-S-40 | écran | TENUE | "the maximum number of incidents per day is 2 per 12-hour on-call shift" ; 6 h par incident |
| T2-V-06 | écran | TENUE | "Is there any way to disable this particular notification?" ; "hundreds of notification" à l'import |
| T2-V-22 | écran | TENUE | "je l'ai mis en sourdine et je participe que quand on m'identifie" ; 17/12/2023 |
| T1-S-09 | échantillon | TENUE | PDF lu : 30 volontaires, 24 h ; "participants felt less distracted and more productive. But, they also felt no longer able to be as responsive" |
| T1-S-32 | échantillon | TENUE | Atlassian "Don't use badges without context..." et lozenge pour le statut ; iX : plus de 2 chiffres, "label shows "99+"" |
| T1-F-03 | échantillon | TENUE | reason:assign, mention, review-requested, state-change, ci-activity listés |
| T1-F-29 | échantillon | TENUE-SENS | texte réel : "bundled and sent once every 15 minutes or once an hour, depending on your preferences" |
| T1-F-49 | échantillon | TENUE | "adds noise and makes the important ones harder to spot" ; type et canal par personne ; 31/07/2026 |
| T1-V-04 | échantillon | TENUE | "I don't care about completed tasks of others in my “inbox”." ; 26/01/2023 |
| T1-V-14 | échantillon | TENUE | "I am creating 40-60 task a day." (13/02/2019) ; le fil dit "the default email reminder is set to on" |
| T1-V-26 | échantillon | TENUE | "important updates get buried alongside routine ones, and people start ignoring them altogether." |
| T1-V-37 | échantillon | TENUE | "the anxiety of waiting like 4 hours, opening it, and seeing a bunch of critical messages" ; 16/12/2022 |
| T2-S-02 | échantillon | NON TENUE | "Figures 1 à 19" : la page (en et ?hl=fr) va jusqu'à "Figure 20" ; la hiérarchie et "an avatar stands out from the rest of the content" tiennent |
| T2-S-30 | échantillon | TENUE | "Desktop, Mobile, Email, and Slack" ; types groupés, "You cannot select only status changes." |
| T2-S-46 | échantillon | TENUE | PDF lu : 27 personnes ; 3,74/h ; 40,8 % en moins de 15 s ; 9 min 33 s |
| T2-F-16 | échantillon | TENUE | "all open incidents on the service will become high-urgency when your support hours begin" |
| T2-F-35 | échantillon | TENUE | PDF lu : "63.5 notifications on average per day" ; 15 personnes, 1 semaine ; 65,3 dans le corps ; corrélation e-mails et stress |
| T2-V-04 | échantillon | TENUE | "assigned sales person is receiving 2 emails per SO & INV." ; v17 |
| T2-V-17 | échantillon | TENUE | citation présente, 07/01/2022 ; le rôle "admin" n'est pas indiqué sur la page |
| T2-V-28 | échantillon | TENUE | "Quand je sors du travail, ou que je suis en jour de repos, en vacances, je ne réponds pas à mon tel pro." ; 24/04/2025 |
| T3-F-01 | écran | TENUE | « replenishment dashboard when the forecasted quantity falls below a specified minimum » ; modes auto et manuel |
| T3-F-08 | écran | TENUE | « disable the Send if No Results option » ; « messages include only the results with values that match the recipient ». Réserve : la page ne dit pas que c'est une case |
| T3-F-10 | écran | TENUE | « in that order of priority » ; page du 02/03/2026 |
| T3-F-13 | écran | TENUE | « Final action: Reject » ; délai par niveau ; 01/09/2026 |
| T3-F-15 | écran | TENUE | « automatically delegate new work items » ; portée All / Module / Workflow, début et fin ; 01/09/2026 |
| T3-F-18 | écran | TENUE | « Automatic assignments are paused, but other teammates can still manually assign conversations to them. » |
| T3-F-25 | écran | TENUE | mentions et conversations suivies « will always show in the notification station » ; 30 jours ; 05/12/2026 |
| T3-F-27 | écran | TENUE | « users receiving hundreds of individual assignment notifications » ; 2 votes ; 27/11/2026 |
| T3-F-33 | écran | TENUE | « added to the Home Screen » ; « in response to direct user interaction » ; 16/02/2023 |
| T3-F-38 | écran | TENUE | « ...doesn't show the user visible notification for any reason we revoke its push subscription. » |
| T3-F-40 | écran | TENUE | « We receive 3 or 4 notifications and then they suddenly stop arriving. » (09/2023, 16 participants, aucune réponse Apple vue ; des « Load more » restent) |
| T3-F-46 | écran | TENUE | « Users are not notified when an admin changes or enforces their notification settings. » ; 02/04/2026 ; effet immédiat |
| T3-F-48 | écran | TENUE | échecs seuls par défaut, « Show all emails » ; Sent / Warning / Error ; adresses rejetées et copie ; Sent = au moins un destinataire |
| T3-S-02 | écran | TENUE | « Avoids repeating what's in the content title » ; « Excludes the app's name » |
| T3-S-04 | écran | TENUE | « stale, that is, no longer relevant, dismiss it so the user doesn't see it » |
| T3-S-10 | écran | TENUE | « They can be seen by anyone » ; éviter la nuit et tôt le matin, sauf « urgent update » |
| T3-S-12 | écran | TENUE | « include the object count, but not the names of the objects » |
| T3-S-16 | écran | TENUE | « the email app removes the 10 notifications from the Notification Center » ; 21/04/2026 |
| T3-S-19 | écran | TENUE | « First show a dialog that your website controls, explaining the value for your site's use case. » |
| T3-S-23 | écran | TENUE | « A web app that has been added to the Home Screen can request permission... » ; geste requis |
| T3-S-28 | écran | TENUE | « snoozing was mainly used to defer notifications related to people and events » (résumé du PDF ; 295 utilisateurs actifs, étude d'un an) |
| T3-S-32 | écran | TENUE | « despite widespread claims, we found no evidence that batching email leads to lower stress » (seule la majuscule diffère) |
| T3-S-41 | écran | TENUE | « only when a member hasn't visited the forum for a minimum period » ; ordre et fréquence au choix confirmés ; 11/06/2025 |
| T3-S-51 | écran | TENUE | « Once an announcement is made, it disappears forever. » ; le centre de notifications y est cité comme moyen de relire |
| T3-S-53 | écran | TENUE | « Genearlly [sic], a toast component should not contain interactive controls. » ; historique conseillé ; 01/05/2025 |
| T3-F-02 | échantillon | TENUE | « The scheduler is set to run once a day, by default. » ; page lue en entier : aucune alerte répétée |
| T3-F-22 | échantillon | TENUE | « existing conversations are also automatically reassigned when a customer replies » |
| T3-F-42 | échantillon | TENUE | « Less than 1% of all notifications receive any interaction from users. » ; « actually seeing an increase in clicks » ; 10/10/2025 |
| T3-S-07 | échantillon | TENUE | « clearly state the benefit first, followed by the action required » (dans le résumé de chapitre de la page, pas dans la transcription) |
| T3-S-26 | échantillon | TENUE | « experiencing more stress, higher frustration, time pressure and effort » (résumé du PDF, page 1) |
| T3-S-43 | échantillon | TENUE | essais « on a small number of learners », seuls les meilleurs gardés ; « ~200 million practice reminders » ; aucun % ; 03/09/2020 |
| T3-V-01 | écran | TENUE | « email security scanners often open tracked proposal links before the buyer does » ; 20/07/2026 |
| T3-V-03 | écran | TENUE | « we’re always suspicious it was some sort of scanner » |
| T3-V-07 | écran | TENUE | « this is too many notifications too early. » ; 18/07/2025 ; 7 « même question » |
| T3-V-13 | écran | TENUE | « ...(eg. a Chat buzz from senior) is missed as the total number never changes. » ; 03/11/2016 |
| T3-V-15 | écran | TENUE | « the alarm email doesn't include any values. » ; 05/11/2026 |
| T3-V-19 | écran | TENUE | « It's not intuitive at all and it depends on all users to manage their own notifications. » ; 01/10/2020 |
| T3-V-22 | écran | TENUE | « it seems at the moment there is nothing you can do to set it for the users. » ; 07/10/2024 |
| T3-V-17 | échantillon | TENUE | « sales people start not really caring about some alerts with a certain volume of emails. » ; 27/11/2013 |
| T3-V-31 | échantillon | TENUE | « But I miss them anyways when they are intertwined with 100s of unimportant alerts. » ; 02/04/2026 |
| T4-F-07 | écran | TENUE | « Allow for slack in alerting to accommodate small blips. » |
| T4-F-09 | écran | TENUE | « Recovery expression is useful for trigger hysteresis. » |
| T4-F-11 | écran | TENUE | « recoveries are only sent out if a notification was sent out for the original problem » |
| T4-F-13 | écran | NON TENUE | Le report ne vaut que pour la période de l'hôte/service (« Nagios Core will reschedule the next notification », si état non OK). Hors période d'un CONTACT : « the contact will not be notified », sans report |
| T4-F-19 | écran | TENUE | « URLs are scanned prior to message delivery » ; 05/12/2026 |
| T4-F-22 | écran | TENUE | « Tools that scan emails for security or compliance might load images » |
| T4-F-27 | écran | TENUE | « don't send you a notification » ; session « promoted » au premier geste réel (après 3 s) |
| T4-F-30 | écran | TENUE | « passes the record to the next eligible user with a fresh timer » ; défaut / responsable ; « Default is 3. » |
| T4-F-32 | écran | TENUE | « they get a reminder, then the lead moves to the next rep. » ; exemple à 15 min |
| T4-F-39 | écran | TENUE | « Users can see the number of daily notifications that your app sends » (page notification-permission) |
| T4-F-44 | écran | TENUE | « at least two reminder messages (e.g., 24 hours and 30 minutes) » ; rappel aussi aux hôtes |
| T4-F-50 | écran | TENUE | « box-notifications: off » ; « All actions will still appear in users' updates feed and the audit-logs. » |
| T4-F-52 | écran | TENUE | « 50-100 emails » pour un import CSV ; aucune option montrée ; 24/05/2019 |
| T4-F-14 | échantillon | TENUE | « renotification (optional) to remind your team that a problem is not solved. » |
| T4-F-34 | échantillon | TENUE | « Close won't automatically reassign the Lead for you. » (dans la section affectation manuelle, cas d'un rendez-vous pris) |
| T4-S-01 | écran | TENUE | « never use color alone to convey information » ; cercle, triangle Warning, losange Critical |
| T4-S-04 | écran | TENUE | « must be limited and must not adversely affect flightcrew alerting » ; amendement du 02/11/2010 |
| T4-S-14 | écran | TENUE | « On a narrow screen the dropdown becomes a full-screen sheet » ; 44px au moins |
| T4-S-18 | écran | TENUE | « until you archive or snooze it » ; « Later » : non résolu mis de côté ou en attente |
| T4-S-24 | écran | TENUE | « directly from Outlook, Slack, or Microsoft Teams » ; Approve, Reject ; « maximum of 10 task fields » |
| T4-S-29 | écran | TENUE | « less is more. Too much vibration can be annoying » ; force selon importance et fréquence |
| T4-S-45 | écran | TENUE | désabonnement des seuls e-mails marketing, sans lien vers toutes les préférences ; 1 auteur (+ réponse éditeur) ; 10/07/2026. Porte sur le marketing, pas sur les alertes |
| T4-S-06 | échantillon | TENUE | « smart features that present themselves when needed and fade away when not » ; 21/11/2013 ; aucun résultat d'étude |
| T4-S-21 | échantillon | TENUE-SENS | texte réel : « We could also include frequency options in our onboarding design. » (la citation omet « also ») |
| T4-S-42 | échantillon | TENUE | « كل إشعار جديد يخلق شعورًا ملحًا بضرورة التحقق منه فوراً » ; maj 03/05/2025 |
| T4-V-04 | écran | TENUE | « a notification every few mintues for the past 14 hours » ; 04/08/2020 |
| T4-V-08 | écran | TENUE | « receive notifications only when the client opens the email » ; 08/07/2025 |
| T4-V-12 | écran | TENUE | « Email notifications are enabled, but the VRM test email is still not coming. » ; 10/08/2026 |
| T4-V-15 | écran | TENUE | « your notifications were muted (as indicated by the alarm bell) » ; 29/10/2025 ; rôle éditeur apparent, sans titre affiché |
| T4-V-18 | écran | TENUE | « the email message just shows ‘low battery’ » ; 06/11/2026 |
| T4-V-22 | écran | TENUE | « The order notification sound is too low for my cafe, so I am missing out » ; 30/09/2021 |
| T4-V-25 | écran | TENUE | « the system only makes one beep can we have it where it beeps until you accept » ; 03/05/2022 |
| T4-V-30 | écran | TENUE | « Seems like I should be able to set a debounce period for the automation » ; 16/04/2025 |
| T4-V-37 | écran | TENUE | « an email alert at 5 products left and then also at 4,3,2,1 and 0 » ; 30/08/2019 |
| T4-V-39 | écran | TENUE | « I only want it to notify me ONCE When I get a new order. » ; Pushover |
| T4-V-01 | échantillon | TENUE | « We haven’t received any New Order Alerts since yesterday. » ; 29/11/2021 (un 429, puis page rendue) |
| T4-V-24 | échantillon | TENUE | appli tierce qui envoie un e-mail par commande, alarme sur enceinte Bluetooth ; 16/04/2021 |
| T4-V-42 | échantillon | TENUE | « if I turn off group notification, then no one will be notified » ; 21/01/2014 |
| T3-F-03 | écran | TENUE | « select the days and times… » ; « uncheck the boxes so that none of the days are selected » ; « reorder point versus your current anticipated quantity » |
| T3-F-09 | écran | TENUE | « also sent to their approver and all the requesters » ; action « Send Overdue Approval Notifications » |
| T3-F-12 | écran | TENUE | « choosing Change Notification Settings on any notification » |
| T3-F-14 | écran | TENUE | Hours/Days : « calendar that your organization uses… work week » |
| T3-F-16 | écran | NON TENUE | La phrase « existing pending requests will still require approval from the original approver » porte sur un CHANGEMENT d'approbateur (« When an employee’s approver changes »), pas sur la délégation temporaire ; la section délégation ne dit rien des demandes en attente. |
| T3-F-24 | écran | TENUE | « you will automatically be watching that card » ; mention et affectation (élément de checklist) notifient même sans suivre |
| T3-F-26 | écran | TENUE | « option to disable sending notifications for people watching those tasks », 22/02/2020 |
| T3-F-31 | écran | NON TENUE | 55 votes et citation exacts, mais le nombre de contributeurs diffère : 11 personnes ayant écrit une demande ou un commentaire (9 demandes dont l'originale + 2 commentaires), 12 avec le fusionneur ; pas 10. |
| T3-F-35 | écran | TENUE | « your web app can't ask for permission again » ; dialogue propre au site avant la demande |
| T3-F-39 | écran | TENUE | « sometimes being revoked outside of user interaction » ; NEW, 22/04/2024 |
| T3-F-45 | écran | TENUE | « To prevent users from turning off or deleting a subscription to a notification, make the notification mandatory. » |
| T3-F-47 | écran | TENUE | « users' previous preferences are not restored » ; 02/04/2026 |
| T3-F-49 | écran | TENUE | « The icon turns red when delivery has failed for at least one recipient. » ; détails, renvoi, ignorer |
| T3-S-03 | écran | TENUE | « public, private, or secret » ; « 2 new messages » |
| T3-S-05 | écran | TENUE | « Actor action object / details / [Timestamp] [Secondary action] » ; la phrase « …make sense even if truncated » y vise l'aperçu d'e-mail, pas l'élément de flux |
| T3-S-11 | écran | TENUE | passé, nom de l'objet ; « Don't include the word "successfully." It's implied. » |
| T3-S-15 | écran | TENUE | les trois citations présentes ; 23/07/2026 |
| T3-S-18 | écran | TENUE | « …as soon as they land on your site. » |
| T3-S-21 | écran | TENUE | 99 % non acceptées, 48 % refusées, 24 % / 56 % avec geste |
| T3-S-27 | écran | TENUE | résumé du PDF : « 33% decrease in cognitive load compared to randomly-timed notifications », 30 pers., 16 j ; le corps précise « for the users who showed higher sensitivity » (réserve absente de la ligne) |
| T3-S-29 | écran | TENUE | « a deferral of more than two days was an exception » ; même jour ou lendemain matin (PDF lu) |
| T3-S-38 | écran | TENUE | citation mot pour mot ; 29/10/2026 |
| T3-S-45 | écran | TENUE | « if it entirely obscures a component receiving focus » ; « closing on loss of focus » ; 15/06/2026 |
| T3-S-52 | écran | TENUE | « Do not use toasts, at least not the animated timed version. » ; 21/08/2026 |
| T3-S-54 | écran | TENUE | « Toasts pose significant accessibility concerns and are not recommended for use. » |
| T3-V-02 | écran | TENUE | les trois fragments présents ; 20/07/2026 |
| T3-V-05 | écran | TENUE | « people learn to ignore ClickUp notifications altogether. » ; 10/06/2026 |
| T3-V-12 | écran | TENUE | « right now I ignore it because it's constantly got things in it » ; « 20+ » ; 02/11/2016 |
| T3-V-14 | écran | TENUE | « I honestly don't even notice the "99+"… anymore. » ; 19/08/2026 |
| T3-V-16 | écran | TENUE | « I was mislead by the alarm in thinking it was about SOC values » ; 04/11/2026 |
| T3-V-20 | écran | TENUE | « these are user settings which cant be controlled by the admin. » ; 26/08/2021 |
| T3-V-25 | écran | TENUE | « I don't want my whole team getting notified when a request comes in » ; 28/03/2018 |
| T3-S-17 | échantillon | TENUE | « placed directly into the Notification Center without an alert » ; 21/04/2026 |
| T3-S-35 | échantillon | TENUE | « every two minutes… 275 times a day » ; 17/06/2025 |
| T3-S-49 | échantillon | TENUE | role feed, aria-posinset/setsize, Page Up/Down ; contenu chargé au défilement |
| T3-F-11 | échantillon | TENUE | « according to the notification settings for the receiver, not the sender » |
| T3-F-32 | échantillon | TENUE | « we've started treating every update as equally important » ; un auteur, « 6 months ago » |
| T3-V-06 | échantillon | TENUE | « critical notifications (…) get buried in the noise. » ; 10/06/2026 |
| T3-V-26 | échantillon | TENUE | « we go to the new queue and self assign the work » ; 05/04/2018 |
| T3-V-36 | échantillon | TENUE | « I turned off all email notifications. » ; près de 100 personnes ; 2020/2022 |
| T4-F-08 | écran | TENUE | « a single event is generated… first time » / « upon every 'Problem' evaluation » |
| T4-F-10 | écran | TENUE | « sent to those who received at least one problem message » |
| T4-F-12 | écran | TENUE | « last 21 checks » ; alerte de début d'oscillation, « Suppress other notifications » |
| T4-F-16 | écran | TENUE | « how long we wait after observing a failure before we start a new incident » |
| T4-F-21 | écran | NON TENUE | Citation présente, mais l'expéditeur n'est PAS exclu en général : « If the sender opens the email from their Outlook/Gmail Sent folder, (…) can register an Open » ; seul l'affichage dans Outreach n'en crée pas. |
| T4-F-26 | écran | TENUE | « flag visits initiated by data centers as atypical source visits » ; marque [?] ; aucune alerte décrite |
| T4-F-29 | écran | TENUE | « An SLA sets a first response deadline on every record the rule assigns. » |
| T4-F-31 | écran | TENUE | activité, tâche terminée, changement d'étape ou de champ (« pas la lecture » est déduit de la liste, la page ne l'écrit pas) |
| T4-F-35 | écran | TENUE | « “Everyone gets the email” is an incomplete answer » ; personne nommée ou file surveillée ; la page porte la date du 16/10/2026 (la ligne dit « non datée ») |
| T4-F-42 | écran | TENUE | « these defaults apply to all events within that calendar » ; remplaçable par événement |
| T4-F-46 | écran | TENUE | « unsubscribed, reached their message limit, or was deleted » ; hors horaires d'envoi (cas des SMS) |
| T4-F-51 | écran | TENUE | « we can only suppress Email notifications » ; « we still receive a notification on apps, such as MS Teams » |
| T4-F-53 | écran | TENUE | case d'envoi à l'import ; « 'mail_notification' => '0' » ; ticket clos (Fixed) |
| T4-S-03 | écran | TENUE | « Red for warning alert indications. » ; ambre/jaune = attention ; consultatif : ni rouge ni vert |
| T4-S-13 | écran | TENUE | « cap it (`9+`, not `247`) » ; « One small dot and a slightly heavier title. » |
| T4-S-16 | écran | TENUE | « Items clear when they stop being relevant. » ; « not a team-wide feed » |
| T4-S-23 | écran | TENUE | NEW FOR YOU puis PREVIOUS NOTIFICATIONS ; un élément lu « drops down » |
| T4-S-25 | écran | TENUE | « Approvers can approve or reject the request directly in the chat. » |
| T4-S-30 | écran | TENUE | « the right notification sound is personal, not universal » ; Urgent, Everyday, Gentle (et Playful) |
| T4-V-03 | écran | ILLISIBLE | HTTP 429 Too Many Requests, deux essais ; non contourné |
| T4-V-05 | écran | TENUE | « I now have 95 notifications from an email I accidentally tracked. » ; 13/02/2022 |
| T4-V-11 | écran | TENUE | « I accidentally unsubscribed from VRM alarm emails through Gmail. » ; 10/08/2026 (le mot « solaire » n'est pas sur la page) |
| T4-V-14 | écran | TENUE | « It says that it has sent but I do not receive them either » ; 23/10/2025 |
| T4-V-16 | écran | NON TENUE | Citation et date exactes (« The ability to unmute yourself is now on VRM. », 28/02/2026), mais ni la page ni le profil ne montrent que l'auteur représente l'éditeur : attribution « représentant éditeur / correctif éditeur » non établie. |
| T4-V-21 | écran | TENUE | « We missed several orders and only know that when customers show up. » ; 06/10/2020 |
| T4-V-23 | écran | TENUE | « Basically inaudible in a kitchen environment. » ; 06/10/2021 |
| T4-V-29 | écran | TENUE | « I want it to send only when the team member typing leaves the field » ; 14/02/2023 |
| T4-V-31 | écran | TENUE | « Please give us an option to switch this off. I cannot cope… » ; envoi déployé à tous les approbateurs/administrateurs, retiré le 21/07/2025 puis réglable (10/03/2026) |
| T4-V-38 | écran | TENUE | « this behaviour is designed to let you know that the stock is still below the threshold » ; membre du support |
| T4-V-41 | écran | TENUE | « all members of the Group get an assignment notification » ; 31/08/2021 |
| T4-S-12 | échantillon | TENUE | « Nothing (this is the default) », « Number of tasks due today », « Number of incomplete tasks » |
| T4-S-37 | échantillon | TENUE | « a single push can mix alignment across lines » |
| T4-F-02 | échantillon | TENUE | « How long to wait before repeating the last notification. » ; défaut 4h |
| T4-F-23 | échantillon | TENUE | « without removing it from your account » ; « enabled by default » |
| T4-F-43 | échantillon | TENUE | « All-day event notifications » (page d'aide) ; Agenda « sent at the start of the day », par e-mail (API) |
| T4-V-10 | échantillon | TENUE | « I would recommend creating a custom notification workflow » ; vers un canal Teams/Slack ; 16/09/2026 |
| T4-V-33 | échantillon | TENUE | « Email notifications are excessive. » ; approbateur ; 18/07/2025 |
| T5-F-01 | écran | TENUE | Chrome ne révoque que « when there is very low user engagement and a high volume of notifications » |
| T5-F-05 | écran | TENUE | « The content of the notification has expired. » (01/03/2018) |
| T5-F-11 | écran | TENUE | « Off is the default setting. » (résumés IA) ; « there are mixed languages or only emoji » |
| T5-F-27 | écran | TENUE | « a reminder notification an hour before the job starts » (MAJ 21/01/2026) |
| T5-F-31 | écran | TENUE | « Alerts should not be removed automatically but presented to a committee for review » ; 4 établissements |
| T5-S-03 | écran | TENUE | PDF : « highest when the sender is not a person or is a subordinate at work » ; 20 pers., 10372, 474 |
| T5-S-08 | écran | TENUE | PDF : « without notifications, participants felt less distracted and more productive » ; 30 ; 12 ont vérifié plus |
| T5-S-12 | écran | TENUE | PDF : 687,840 util., 21 j, délai moyen 4 min, « significantly reduced (49.7%) » |
| T5-S-23 | écran | TENUE | « Use a consistent alignment for all text items in a list. » (autre écriture comprise) |
| T5-S-27 | écran | TENUE | « wrap the location with a bdi element » ; dir=auto ; U+2068 hors balisage |
| T5-S-33 | écran | TENUE | « Under “Recently Sent,” tap an app. » ; historique : « Some devices may not have notification history » |
| T5-V-07 | écran | TENUE | « you will never get a notification for it » (10/04/2021 ; auteur étiqueté « Member ») |
| T5-V-12 | écran | TENUE | « over 1 million notifications stored in the table » ; « from 30 days (default) to 14 days » (11/02/2026) |
| T5-V-18 | écran | TENUE | « users get empty notifications with constants only, because no user visible changes were done » |
| T6-F-16 | écran | TENUE | « for messages sent when you were not active » ; « No email is sent if you return to Zulip and read the message before the email would go out. » |
| T6-F-20 | écran | TENUE | « as soon as you're away from Mattermost for 5 minutes. » |
| T6-F-22 | écran | TENUE | 50 % assigné + « Supported by » de l'équipement ; 75 % et dépassement : assigné + son responsable |
| T6-F-27 | écran | TENUE | « will always show in the notification station, regardless of your notification settings. » |
| T6-F-30 | écran | TENUE | « I get a thread update notification “from” the user… » (06/10/2023) ; « this is still happening » (22/08/2024) ; le titre « modérateur » n'est pas affiché par la page |
| T6-F-36 | écran | TENUE | « I get notified about my own actions, which I think is silly. » (21/02/2026) |
| T6-F-39 | écran | NON TENUE | la page ne dit pas « repli quand la préférence ou la traduction manque » : l'écart survient si la langue préférée diffère de la langue par défaut du projet et que ses traductions ne sont pas à jour ; seul le retrait des langues fait envoyer « in the project's default language » |
| T6-F-41 | écran | TENUE | « receive the notification regardless of their order or location permissions » (Store order summary) |
| T6-F-47 | écran | TENUE | « the old message is discarded and then new message takes its place » |
| T6-F-53 | écran | TENUE | « you cannot turn off notifications for these service messages » |
| T6-F-56 | écran | TENUE | « It also surfaces important notifications, like unresolved disputes or identity verifications. » |
| T6-S-02 | écran | TENUE | « Option/Alt U to mark all notifications as read » ; J/K ; H ; « delete all read notifications with Shift Backspace » |
| T6-S-06 | écran | TENUE | « Never use a warning when you mean undo. » ; argument d'habitude, aucune étude |
| T6-S-08 | écran | TENUE | « so many mark as read mistakes » ; annulation, délai de grâce, confirmation ; 2014-2018 |
| T6-S-10 | écran | TENUE | « another notification comes in and pushes the notification you wanted to interact with out of the way » ; 3 auteurs, le 1er explicite, un 2e dit qu'elles descendent quand d'autres arrivent |
| T6-S-12 | écran | TENUE | « every notification has been marked as READ ... even if they did not open them » ; support : comportement attendu |
| T6-S-15 | écran | TENUE | « loading only 15 to 30 products on mobile devices before showing the “Load more” button » ; retour à la même position |
| T6-S-25 | écran | TENUE | « Fifty characters or fewer is a good guideline » ; « you always want to include a plain text version » |
| T6-S-29 | écran | TENUE | « a message which is encoded in UCS-2 has a maximum of 70 characters » ; 67 par segment |
| T6-S-33 | écran | TENUE | « Users are roughly 37% faster at finding items within a list » (couleur+icône contre texte) ; 96 pers. ; pas la couleur seule |
| T6-S-36 | écran | TENUE | « how many are disabling preferences », vues, clics, volume quotidien ; page « obsolete », tableaux décrits comme prévus |
| T6-S-41 | écran | TENUE | « supporting the use of Back for dismissing the bottom sheet » ; bouton Close ; « should not be used for displaying complex content » |
| T6-V-04 | écran | TENUE | « one of the 4 people … only works 50% » ; « we want to avoid that people are being disturbed when not working » ; « Same question (20+) » |
| T6-V-12 | écran | TENUE | « discovered I'd missed important email » ; « Same question (5) » |
| T6-V-26 | écran | TENUE | « All members should be notified only if the Agent field is empty » ; 1 vote ; 31/08/2021 |
| T6-V-29 | écran | TENUE | « Now you don’t get any information except “6 new comments” » ; 0 réponse |
| T7-F-09 | écran | NON TENUE | « Notify after » sur l'alarme d'absence de données : oui ; mais le retour à la normale (« A recovery notification will be sent if the parameter returns to its normal value ») est en 6.2, pour les paramètres surveillés, pas pour l'absence de données (6.1) |
| T7-F-12 | écran | TENUE | « remains below the reference value to be configured for more than one day » |
| T7-F-16 | écran | TENUE | « Meta charges on a per-message basis » ; le Maroc sort de « Rest of Africa » au 01/10/2026 |
| T7-F-19 | écran | TENUE | « Numeric Sender ID is not supported by the Maroc Telecom and Wana Telecom networks. » ; préenregistrement 3 semaines ; Orange absent |
| T7-F-27 | écran | NON TENUE | « additional viewers can be prompted to enter their email » : oui ; mais la page suggère bien un délai : suivre « before lunch » après une vue à 9 h (« follow up while attention is high ») ; MAJ 22/12/2026 |
| T7-F-31 | écran | TENUE | « file hasn't been viewed by your client » ; « hasn't been booked (signed or paid) » ; cadence « For some notification types » |
| T7-F-40 | écran | TENUE | « Stateful alerts fire when the rule conditions are met, and will not fire again or trigger any more actions until the conditions are resolved. » (08/07/2026) |
| T7-S-01 | écran | TENUE | image I-1 rouverte : 4 rangées à 2 lignes, avatar + badge de type, état au-dessus de l'âge, point bleu, pastilles « Priority 4 / Other 12 », ni filet ni date |
| T7-S-03 | écran | TENUE | image I-3 : « 2 selected · Done · Unsubscribe » (+ « … »), point bleu, case cochée, icône, filet |
| T7-S-05 | écran | NON TENUE | image I-5 : 5 cartes, mais la liste dense montre 11 rangées entières + 1 coupée (pas 13) ; le fond bleu pâle marque les rangées COCHÉES (« 6 items selected »), pas le non-lu |
| T7-S-07 | écran | TENUE | image I-7 : « NEW FOR YOU » / « PREVIOUS NOTIFICATIONS », 5 rangées nouvelles, point orange à droite, bulles |
| T7-S-11 | écran | TENUE | images I-11/I-12 : 4 rangées à icône, « Enabled for assignments, status changes, 9 others » / « Disabled », point, chevron |
| T7-S-13 | écran | TENUE | image I-15 : « How to notify you / Customizations / Overrides », un interrupteur + phrase par ligne, plus de « Save Changes » |
| T7-S-17 | écran | TENUE | « a warmer gray that still feels crisp, but less saturated » (12/03/2026) |
| T7-S-20 | écran | TENUE | « more centered around the notification type and emphasized the faces of your teammates » ; Inter Display (28/03/2024) |
| T7-S-22 | écran | TENUE | « create an atmosphere of calm » ; « a softer feel to Slack's surfaces » ; date non affichée (2023 déduit) |
| T7-S-29 | écran | TENUE | « Most common text style of all » (14) ; 13 « secondary line », chiffres tabulaires ; 12 « tertiary level text in busy views » |
| T7-S-31 | écran | TENUE | « at least 4.5:1 » ; polices fines « may be rendered … with a much fainter color » |
| T7-V-01 | écran | TENUE | « I accidentally unsubscribed from VRM alarm emails through Gmail. » puis « There is no 'Unmute' button » (10/08/2026) |
| T7-V-10 | écran | TENUE | « HS is capturing my test click on the link in the draft email » (08/11/2021) |
| T7-V-13 | écran | TENUE | « so that we can guage the interest of the client » ; courriel à l'ouverture demandé (06/01/2024) |
| T7-V-16 | écran | TENUE | « I miss 75% of inbound messages to my agency right now » (05/08/2021) |
| T7-V-18 | écran | TENUE | « One notification should clear the second it's viewed across the account, conversations and mobile app. » (24/09/2024) |
| T5-S-01 | échantillon | TENUE | PDF : « notifications were typically viewed within minutes » ; 63.5 au résumé, 65.3 dans le corps ; 15 pers. |
| T5-S-16 | échantillon | TENUE | résumé (page /full, après deux HTTP 503 sur la page courte) : 8 cadres, coordination rapide, surcharge, frontière travail / vie brouillée |
| T5-S-31 | échantillon | TENUE | page Android settings : « explain the dependency and direct users to the appropriate device setting » |
| T5-F-08 | échantillon | TENUE | « If the predicted click probability is too low, the notification will be dropped [in the middle of its sending flow] » |
| T5-F-21 | échantillon | TENUE | PDF p.2 : « Receive daily notifications of new alerts by email » ; p.3 case « Immediately notify users » par règle |
| T5-F-35 | échantillon | TENUE | PDF p.8 : « utilise the “delay send” options » ; urgences « the exception, not the norm » ; revue annuelle |
| T5-V-09 | échantillon | NON TENUE | la citation y est ; mais pas « 4 autres auteurs : mêmes manques » : Kot-o-pes et benedikt-wegmann signalent le manque (kiwi-oss un cas voisin), Gummikavalier suggère un doublon ; ticket clos comme corrigé le 20/10/2026 |
| T5-V-23 | échantillon | TENUE | « On est alerté d'un nouveau message pour des messages qui ne nous intéresse pas » (06/2018) |
| T5-V-34 | échantillon | TENUE | « sometimes there's hidden in [the messages] an important vital sign change… » (prescripteur) |
| T5-V-44 | échantillon | TENUE | « وكشفت مشتكية أنها تتلقى أحياناً رسائل على «الواتس أب» في أوقات متأخرة » ; aucune citation directe d'employée (une plaignante, et des plaintes d'appels selon une avocate) |
| T6-S-23 | échantillon | TENUE | « Place the main point at the very top of the page » ; « Avoid text that moves or changes » |
| T6-S-42 | échantillon | TENUE | large : liste et détail ; moyen/compact : l'un ou l'autre ; « preserving app state » |
| T6-F-09 | échantillon | TENUE | « You can choose 8 hours, 1 week, or Always. » |
| T6-F-25 | échantillon | TENUE | « before, on, or after the resolution time » ; réponse 2 niveaux, résolution 4 ; réaffectation |
| T6-F-45 | échantillon | TENUE | Chargebee « every day at 1 AM in your site's time zone » ; Mighty « at 5pm in their local time zone » (docs.onmighty.com) |
| T6-V-06 | échantillon | TENUE | « There is no "Incoming Calls" selection under Calls in Settings » ; 20+ ; 22/11/2023 |
| T6-V-18 | échantillon | TENUE | « my clients are not getting a single confirmation or notification » (03/09/2026) |
| T6-V-32 | échantillon | TENUE | « filling up my iPhone notification screen, buzzing each time it does » (08/05/2018) |
| T7-S-25 | échantillon | TENUE | « cleaner, faster, and more focused » ; « the colors add emphasis where it's needed » (le témoin cité est un salarié de Front) |
| T7-F-01 | échantillon | TENUE | PDF p.2 : « can be applied to sites with similar characteristics » |
| T7-F-20 | échantillon | TENUE | « 9:00 AM to 8:00 PM Morocco local time » ; éviter la prière du vendredi ; 70 caractères en arabe |
| T7-F-35 | échantillon | TENUE | alertes sur segments vers Slack ; page visitée, nombre de pages, temps passé ; rapports planifiés à part |
| T7-V-06 | échantillon | TENUE | « they obscure genuine performance risks and create alert fatigue » (alertes de communication, capteurs, réseau ; 27/02/2026) |
| T7-V-25 | échantillon | TENUE | « tu dis simplement que t'as une adresse pro que tu consultes pendant les heures de travail » (17/12/2023) |
| T5-F-02 | écran | TENUE | « You can also choose to turn off the auto-revocation feature entirely. » ; « significant reduction in notification overload […] only a minimal change in total notification clicks » |
| T5-F-10 | écran | TENUE | « disabling notification summaries entirely for all news and entertainment apps » ; BBC, italiques, écran verrouillé, avertissement d'erreurs présents |
| T5-F-13 | écran | TENUE | « sorted by the most frequent senders » + nombre d'e-mails ; « unsubscribe in one click » ; 08/07/2025 |
| T5-F-30 | écran | TENUE | « the task returns to the Pending Dispatch state. » |
| T5-F-32 | écran | TENUE | « regularly scheduled reviews of all alerts that breach the organization's established thresholds » ; à Geisinger « Requestors must first obtain managerial approval » |
| T5-S-07 | écran | TENUE | PDF p.1-6 : 221 participants, 2 semaines croisées, 2,38 contre 2,27 ; « no significant main effects » (productivité et bien-être) |
| T5-S-10 | écran | TENUE | PDF : « these cues create social pressure, but that they are also weak predictors of attentiveness » ; sondage 84, mesure 24 |
| T5-S-20 | écran | TENUE | PDF p.14 : « ne s'avère généralement pas concluante » ; autres logiciels, mails en rafale le lundi matin |
| T5-S-26 | écran | TENUE | « Five is written ۵ in Iran and 5 in Morocco. » |
| T5-S-30 | écran | TENUE | « For 15 or more settings, group related settings under a subscreen. » ; « add search functionality » |
| T5-V-06 | écran | TENUE | compte robot à heure de rappel vide : « no user of the instance gets overdue reminders » ; visible seulement dans le journal serveur (22/09/2026 ; corrigé le 15/10/2026) |
| T5-V-11 | écran | TENUE | « all of my users simply ignore them » ; « they have too much detail in them » (23/01/2026) |
| T5-V-14 | écran | TENUE | commerciaux qui regardent « all of their colleagues' activities » ; un autre intervenant cache la cloche par CSS (« hide in .css file bell icon ») |
| T5-V-32 | écran | TENUE | « I really want a system that could separate the important/critical calls from those that could wait. » (médecin assistant) |
| T5-S-09 | échantillon | TENUE | PDF : « 13 of those 22 participants (59.1%) followed through » |
| T5-S-22 | échantillon | TENUE | PDF : 29 819 personnes, année 2025, conseil & audit 72 %, 169 reçus/semaine, soirées 9 %, tchat 51 % |
| T5-S-37 | échantillon | TENUE | « Technology should require the smallest possible amount of attention. » |
| T5-F-16 | échantillon | TENUE | « Click More details to review a recap's sources » ; aucune mise en garde d'exactitude |
| T5-F-26 | échantillon | TENUE | « you will receive an automatic Notification » ; SMS « without a program link » |
| T5-V-02 | échantillon | TENUE | « Most of our Inbox is field updates, like target date, cycle and estimate changes on tickets we only follow. » (07/11/2026) |
| T5-V-17 | échantillon | TENUE-SENS | deux mails à la création : oui ; la cause est seulement PRÉSUMÉE par un intervenant (« je présume que glpi considère l'attribution […] comme un changement »), et un test sans assignation automatique donne encore deux mails au demandeur |
| T5-V-28 | échantillon | TENUE | sons coupés, alertes bureau sur mots-clés et quelques canaux, urgences par astreinte ou appel |
| T5-V-39 | échantillon | TENUE | tableau 6 : « Cannot see if a colleague is already answering the message in the app » |
| T6-F-17 | écran | TENUE | « blocks message topics, channel names, and user names from being sent through your email » |
| T6-F-21 | écran | TENUE | message du robot « confirming that notifications are working » |
| T6-F-23 | écran | TENUE | « sent to the agent assigned to the ticket » ; « from 5 minutes to 4 hours » |
| T6-F-28 | écran | TENUE | réglage par boîte (« per Inbox ») ; les administrateurs modifient un utilisateur |
| T6-F-33 | écran | TENUE | « excludes notifications for your own actions only » (12/05/2025) |
| T6-F-37 | écran | TENUE | « The preferred language set is honoured when the property is set to true. » |
| T6-F-40 | écran | TENUE | « Dispute updates go to staff members only » ; permission « Disputes > Manage » |
| T6-F-43 | écran | TENUE | « move to Dismissed after 30 days, read or unread » ; 90 jours pour demandes d'action et mentions non lues |
| T6-F-51 | écran | TENUE | alerte « Technician Next Job » par SMS, réglage « Trigger Before (minutes) » |
| T6-F-54 | écran | TENUE | « Reservations », « Account activity », « Legal updates », « Security and privacy notices », « Customer service requests » |
| T6-S-01 | écran | TENUE | e, z, Maj+i, Maj+u, j/k, *+u, b (b absent de Gmail classique) |
| T6-S-03 | écran | TENUE | E « Mark as done », Maj+U, Maj+I, Maj+M « Unsubscribe » |
| T6-S-07 | écran | TENUE | « It is too easy to slip back a line and accidently mark the entire folder as read » ; annulation en 12/2008 (bug 65775) |
| T6-S-11 | écran | TENUE | « adjusts scroll position to minimize content shifts » ; activé par défaut ; « Baseline 2026 » |
| T6-S-13 | écran | TENUE | « anti-feature of marking alerts read automatically when opening the popup » ; Resolved (2016) |
| T6-S-16 | écran | TENUE | « it is hard to remember the location of any specific item and return to it » |
| T6-S-26 | écran | TENUE | « Say only one important thing in each message. » ; e-mail et SMS pas en même temps « unless there's a very good reason » |
| T6-S-32 | écran | TENUE-SENS | le tableau dit « 3 weeks » (provisionnement), pas « about 3 weeks » ; pas de SMS à double sens ; « daytime hours unless it is urgent » |
| T6-S-34 | écran | TENUE | « Use Empty States to Communicate System Status » ; « Learning Cues » ; « Direct Pathways for Key Tasks » |
| T6-S-37 | écran | TENUE | « send 40 percent less email and reduce email complaints by half » ; plaintes, désabonnements, sessions |
| T6-V-02 | écran | TENUE | « there isn't any option to manage notifications to all users from your team » (05/04/2022 ; adresse complète avec le titre nécessaire) |
| T6-V-11 | écran | TENUE | « Teams sometimes incorrectly detects activity on your desktop and suppresses notifications on your phone » (Microsoft External Staff, 26/08/2025, Same question 2) |
| T6-V-19 | écran | TENUE | « we don't catch it until it becomes overdue and realize it never went out in the first place » ; contrôle manuel de la page des factures |
| T6-V-27 | écran | TENUE | notifications de l'application pour tous ; employé éditeur : couper la règle et travailler depuis la vue « unassigned » (17-24/02/2021) |
| T6-S-18 | échantillon | TENUE | 4.8.7 : « Reminders must be set only at the user's request and the user must be able to personalize… » |
| T6-S-31 | échantillon | TENUE | « avoid URL shortening services as patients do not trust them » ; nom d'expéditeur reconnaissable |
| T6-F-04 | échantillon | TENUE | deux onglets « Focused and Other » ; « Always move to Other inbox » |
| T6-F-14 | échantillon | TENUE | « Mentions will not cause you to automatically follow topics you have explicitly muted. » |
| T6-F-34 | échantillon | TENUE | « When an admin is in make changes/improvements/testing no notifications should go out. » |
| T6-F-52 | échantillon | TENUE | la ligne n'a PAS d'adresse ; page trouvée par recherche (community.sendbird.com/t/fcm-tokens-are-not-clearing/1129) : « logout from a pirticular user and login with another user, I keep receiving notifications for the old one also » |
| T6-V-13 | échantillon | TENUE | « notifications just stop for hours until the app is opened » ; « 30 or more emails flood in » (25/05/2026) |
| T6-V-24 | échantillon | TENUE | « shows the overdue tasks on all the projects across the company » |
| T6-S-09 | écran | TENUE | « has been very frustrating for some of our users » ; le clic « cannot be undone » (18/09/2019) |
| T7-F-07 | écran | TENUE | « prevent the nuisance clearing and re-triggering of an alarm state » ; délai contre les pics |
| T7-F-11 | écran | TENUE | « Sending will be repeated every 24 hours as long as the event is present. » (AS 5033, IEC 62109-2) |
| T7-F-15 | écran | TENUE | gratuit dès le 01/07/2025, facturé dès le 01/10/2026 ; « changed from free_customer_service to regular » |
| T7-F-18 | écran | TENUE | « non-promotional » ; propre à l'utilisateur ou essentiel ; contenu mêlé = marketing |
| T7-F-26 | écran | TENUE | « including visits from unintended visitors forwarded to your link » ; rien sur les robots |
| T7-F-28 | écran | TENUE | « Receive an email each time a workspace is viewed. » ; Hot/Cooling sans texte ; commentaires et dépôts non désactivables (03/11/2026) |
| T7-F-38 | écran | TENUE | « only receive another one when its inventory first goes back above the threshold » ; envoi instantané ou « scheduled » (résumé) |
| T7-F-42 | écran | TENUE | une seule alarme active par couple origine/type ; gravité mise à jour ; acquittée distincte de levée ; assignable |
| T7-S-02 | écran | TENUE | GIF affiché : filtres à gauche, All/Unread, rangée à 2 lignes, point bleu + fond pâle, puce « subscribed », avatar, 3 actions |
| T7-S-04 | écran | TENUE | image affichée : cartes, « & 3 others », âge, badge, barre sur non-lus, lu sur gris, « Mark complete », « Incomplete » |
| T7-S-06 | écran | TENUE | image affichée : ~7 rangées, point violet + gras, âge à droite, étiquettes urgent/vip, sélection en carte |
| T7-S-09 | écran | NON TENUE | image affichée : tout le reste tient, mais les rangées de message font 5 lignes (nom, action · objet, extrait de 3 lignes) et non « 3-4 lignes » ; ~2,5 à 3 rangées visibles |
| T7-S-12 | écran | TENUE | image affichée : 3 radios (« All new posts », « Just mentions », « Mute channel ») avec icône et effet, « Customizations », « Advanced overrides » en rangée à chevron |
| T7-S-16 | écran | TENUE | « not every element of the interface should carry equal visual weight » |
| T7-S-18 | écran | TENUE | « Structure should be felt not seen » ; filets adoucis ; moins d'icônes, plus petites, sans fonds colorés |
| T7-S-21 | écran | TENUE | « not force everyone into a single workflow » |
| T7-S-28 | écran | TENUE | « One small dot and a slightly heavier title is enough » ; corps limité « to one or two lines » |
| T7-S-30 | écran | TENUE | « tall x-height to aid in readability of mixed-case and lower-case text » ; « tabular numbers » |
| T7-S-38 | écran | TENUE | PDF p.1 : 119 captures, 50/500/1000 ms puis 17/33/50 ms ; faible complexité et forte prototypicalité |
| T7-V-08 | écran | TENUE | « Would it be possible to just have one notification instead of tone of pop ups? » (27/02/2018) |
| T7-V-12 | écran | TENUE | « a near real-time email notification when a Prospect opens or clicks on your HubSpot Quote » ; pour relancer aussitôt (11/02/2025) |
| T7-V-14 | écran | TENUE | « our sales have too many and repetitive notifications about customer quotation views » ; « no simple setting » |
| T7-V-17 | écran | TENUE | « everyone is getting bombarded with messages » ; « only leads assigned to me » (23/05/2022) |
| T7-V-23 | écran | TENUE | « mon manager nous contacte le soir et le week-end » ; ajoutée au groupe sans l'avoir demandé (17/12/2023) |
| T7-S-14 | échantillon | TENUE | pages Notion, Todoist et Attio (saasframe) rouvertes : aucune capture de boîte |
| T7-S-34 | échantillon | TENUE | les deux citations présentes (« see of grey ») ; le fil rouvert compte 3 auteurs distincts, les 2 cités en font partie |
| T7-F-06 | échantillon | TENUE | PDF p.3 : chaque règle a « Description » et « Troubleshooting: Troubleshooting guidelines » |
| T7-F-25 | échantillon | TENUE | « triggers immediately once a visitor accesses » ; résumé quotidien ; alerte sur lien désactivé |
| T7-F-44 | échantillon | TENUE | « isn't triggered immediately when a product starts to have low stock » ; retiré le 31/08/2026 |
| T7-V-19 | échantillon | TENUE | « Every time someone opens your document », désactivable ; signature non désactivable |
| T7-V-30 | échantillon | TENUE | « تتلقى أحياناً رسائل على «الواتس أب» في أوقات متأخرة » (secteur privé, 25/06/2025) |
