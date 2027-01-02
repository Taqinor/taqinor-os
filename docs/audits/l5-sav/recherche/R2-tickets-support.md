# R2 — Logiciels de tickets et de support client (axe FONCTIONS)

**Tour 1 bis (01/01/2027).** 55 pages ouvertes, 6 adresses refusées ou illisibles. 100 points (90 d'origine, 10 ajoutés) :
50 (page lue), 11 nuancés, 4 non étayés, 35 (extrait seul).

Les pages sont lues par `WebFetch`, qui répond par un petit modèle : les citations entre guillemets sont celles rendues par
l'outil. Les articles Atlassian longs ont été lus en deux morceaux. **Aucun point Zendesk de la doc d'aide n'est prouvé**
(site refusé, 403).

## Question

Dans les logiciels de tickets / support client — Zendesk, Freshdesk, Jira Service Management, Zoho Desk, Front, Help Scout,
Intercom —, d'après leur DOCUMENTATION OFFICIELLE, comment sont conçus : la file de tickets et ses vues, le tri (priorité,
catégories, affectation automatique ou manuelle), les délais de service (SLA : première réponse, résolution, pauses, heures
ouvrées, escalade, ce que l'agent voit), les réponses types / macros, la fusion des doublons, le lien ticket / problème de
fond, les notes internes et les mentions, la page de suivi côté client, l'enquête de satisfaction ? Étudier 3 produits en
profondeur, survoler les autres. Noter les limites documentées.

En profondeur : Zendesk, Freshdesk, Jira Service Management (JSM). Survol : Zoho Desk, Front, Help Scout, Intercom.
Après lecture, l'étude en profondeur porte en fait sur Freshdesk et JSM seulement.

## Recherches faites

| n° | requête exacte | ce qui en est sorti |
|---|---|---|
| 1 | Zendesk SLA policies first reply time resolution time business hours pending on hold pauses agent sees badge documentation | métriques SLA, heures ouvrées, colonnes SLA |
| 2 | Zendesk views ticket queue limitations shared views maximum tickets play mode | limites des vues, mode « Play », actions en masse |
| 3 | Zendesk merge tickets cannot be undone limitations; problem and incident tickets solving problem solves incidents | limites de la fusion |
| 4 | Zendesk omnichannel routing triage priority auto assignment capacity triggers macros limitations | routage, capacité |
| 5 | Zendesk understanding SLA targets Pending On-hold status pauses next reply time breach escalation automation "hours since SLA breach" | pauses par métrique, conditions d'escalade |
| 6 | Zendesk creating macros; private comment internal note @mention agent notification documentation | notes internes, mentions, macros |
| 7 | Zendesk CSAT survey when sent after solved; end users track requests in help center view ticket status limitations | enquête de satisfaction |
| 8 | Freshdesk SLA policy first response resolution business hours pause on "waiting on customer" escalation rules agent "overdue" label | heures ouvrées, pause, escalade |
| 9 | Freshdesk merge duplicate tickets limitations; tracker ticket linked tickets; parent child ticketing | limites de la fusion |
| 10 | Freshdesk ticket views filters priority automation rules round robin ticket assignment limit | affectation automatique |
| 11 | Freshdesk canned responses, private notes mention agents, agent collision detection | réponses types, notes, collision |
| 12 | Freshdesk satisfaction survey settings when sent; customer portal ticket tracking status view by requester | enquête ; rien sur le portail |
| 13 | Jira Service Management SLA set up calendars start pause stop conditions JQL queues order by time remaining breached icon | conditions et calendriers SLA |
| 14 | Jira Service Management queues limitations; triage priority matrix; auto-assignment; canned responses | réponses types |
| 15 | Jira Service Management problem management link incidents to problem; merge duplicate requests not supported; link "duplicates" | lien incident / problème |
| 16 | Jira Service Management customer portal view request status internal note vs reply to customer CSAT satisfaction survey when resolved | portail, notes, enquête |
| 17 | Zendesk problem and incident tickets solving the problem ticket solves all linked incidents | problème et incidents |
| 18 | Zoho Desk help SLA escalation, blueprint, ticket views, merge tickets, customer portal, happiness rating documentation | SLA et escalade |
| 19 | Front help center SLA rules breach warning, merge conversations, private comments mentions, snooze shared inbox assignment | alertes à risque, fusion |
| 20 | Help Scout docs collision detection saved replies merge conversations notes mentions satisfaction ratings response time limitations | collision, fusion, notes |
| 21 | Intercom help tickets SLA office hours pause snoozed, tracker tickets linked customer tickets, ticket states customer sees | pauses, états visibles du client |
| 22 | small support team ticketing system overkill: do you really need SLAs and ticket numbers, shared inbox instead of help desk | contre-argument (blogs d'éditeurs) |

Tour 0 : **22 appels WebSearch** (plafond 22), 1 appel WebFetch refusé.

## Recherches du tour 1 bis

| n° | requête | résultat |
|---|---|---|
| 1 | Freshdesk SLA timer pause "Pending" "Waiting on Customer" custom ticket status | article 229718 |
| 2 | Freshdesk merge tickets together secondary tickets closed cannot be undone | article 231527 |
| 3 | Freshdesk private note mention agent email notification restricted agent | confirme 231527 |
| 4 | solar installer service ticketing software ... after-sales tickets too complex | article Solar Power World 2016 |
| 5 | forum small business help desk SLA timers overkill ... shared inbox | blogs d'éditeurs, aucun forum |
| 6 | community forum SLA ticket merge cannot be undone ... unmerge request | 3 fils Freshworks |
| 7 | Freshworks community SLA timer keeps running while waiting on customer third party | fils « pending » |
| 8 | customer portal track ticket status without login public ticket link | lien public Freshdesk, FAQ Zoho |

Total : **8 appels WebSearch** (plafond 10).

## Sources

Anglais partout. « — » : la page ne donne pas de date.

| n° | site | URL exacte | type | date | état |
|---|---|---|---|---|---|
| S1 | Zendesk | https://support.zendesk.com/hc/en-us/articles/5600997516058-About-SLA-policies-and-how-they-work | doc officielle | — | refusée : 403 |
| S2-S19 | Zendesk | support.zendesk.com, articles 4408829459866, 11006936409882, 4408832852122, 4408885654298, 4408829483930, 4408888828570, 4408886890906, 4408882445594, 4409149119514, 4776409839770, 4408828489370, 4928739064986, 4408832783642, 4408886194202, 4408886173338, 4408835103898 ; forums 9575808842650 (S15), 4409515301530 (S19) | doc et forum | — | non ouvertes (site refusé) |
| S20 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/37626-understanding-sla-policies | doc officielle | modif. 20/08/2026 | page lue |
| S21 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/37627-what-are-business-hours-and-calendar-hours- | doc officielle | 17/12/2025 | page lue |
| S22 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/50000004245-how-can-i-measure-resolution-time-for-a-ticket-excluding-the-time-spent-on-waiting-for-the-customer- | doc officielle | 17/05/2022 | page lue |
| S23 | Freshdesk | https://support.freshdesk.com/en/support/solutions/articles/80180-merging-two-or-more-tickets-together | doc officielle | — | refusée : mur de connexion |
| S24 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/235775-how-to-undo-ticket-merging- | doc officielle | 28/08/2018 | page lue |
| S25 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/237407-i-am-not-able-to-merge-a-ticket-to-a-child-ticket | doc officielle | 17/12/2018 | page lue |
| S26 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/50000006009-how-to-merge-tickets-using-the-auto-ticket-merger-app- | doc officielle | 26/05/2023 | page lue |
| S27 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/221904-setting-up-round-robin-ticket-assignment | doc officielle | 05/11/2026 | page lue |
| S28 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/221919-setting-up-load-balanced-ticket-assignment | doc officielle | 27/10/2026 | page lue |
| S29 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/50000011682-freshdesk-upcoming-changes-december-2025-june-2026- | annonce éditeur | 10/03/2026 | page lue |
| S30 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/37577-creating-common-reply-templates-with-canned-responses | doc officielle | 16/07/2026 | page lue |
| S31 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/50000001138-replying-to-and-modifying-properties-of-tickets | doc officielle | 21/01/2020 | page lue |
| S32 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/225358-is-a-private-note-counted-as-a-response-under-sla-policies- | doc officielle | 21/02/2019 | page lue |
| S33 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/218076-how-to-prevent-reply-clashes | doc officielle | 11/07/2024 | page lue |
| S34 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/50000007448-setting-up-customer-satisfaction-surveys | doc officielle | 09/03/2026 | page lue |
| S35 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/50000009790-the-new-csat-module-how-to-set-up-send-out-and-collect-responses | doc officielle | 20/08/2026 | page lue |
| S36 | Atlassian | https://support.atlassian.com/jira-service-management-cloud/docs/set-up-sla-conditions/ | doc officielle | — | page lue |
| S37 | Atlassian | https://confluence.atlassian.com/servicedeskcloud/slas-732528967.html | doc officielle (ancienne) | 19/11/2020 | page lue |
| S38 | Atlassian | https://confluence.atlassian.com/servicemanagementserver100/using-jql-queries-specific-to-slas-1442908335.html | doc serveur | 19/10/2023 | page lue |
| S39 | Atlassian | https://support.atlassian.com/jira-service-management-cloud/docs/create-a-canned-response/ | doc officielle | — | page lue |
| S40 | Atlassian | https://support.atlassian.com/jira-service-management-cloud/docs/assign-an-issue-to-an-agent/ | doc officielle | 09/11/2020 | page lue |
| S41 | Atlassian | https://support.atlassian.com/jira-service-management-cloud/docs/what-is-the-itil-problem-management-process/ | doc officielle | — | page lue |
| S42 | Atlassian | https://support.atlassian.com/jira-service-management-cloud/docs/link-incident-records-to-a-task-in-another-project/ | doc officielle | — | page lue |
| S43 | Atlassian | https://community.atlassian.com/forums/Jira-Service-Management/How-to-implement-problem-management/qaq-p/1525941 | forum | — | illisible : page vide (titre seul) |
| S44 | Atlassian | https://support.atlassian.com/jira-service-management-cloud/docs/talk-to-the-customer-or-team-members-from-the-new-issue-view/ | doc officielle | — | page lue |
| S45 | Atlassian | https://support.atlassian.com/jira/kb/resolve-issues-with-csat-surveys-in-jira-service-management-cloud/ | doc officielle | 25/06/2026 | page lue |
| S46 | Zoho | https://help.zoho.com/portal/en/kb/desk/automation/escalate-sla/articles/understanding-and-working-with-slas | doc officielle | — | page lue |
| S47 | Zoho | https://help.zoho.com/portal/en/kb/desk/faqs/automation/articles/faqs-sla-service-level-agreement | doc officielle | — | page lue |
| S48 | Zoho | https://help.zoho.com/portal/en/kb/desk/faqs/automation/articles/blueprint-zoho-desk | doc officielle | — | page lue |
| S49 | Front | https://help.front.com/en/articles/2492 | doc officielle | — | page lue |
| S50 | Front | https://help.front.com/en/articles/2402 | doc officielle | — | page lue |
| S51 | Front | https://help.front.com/en/articles/2278 | doc officielle | — | page lue |
| S52 | Front | https://help.front.com/en/articles/2026 | doc officielle | — | page lue |
| S53 | Help Scout | https://docs.helpscout.com/article/99-prevent-duplicate-replies-with-collision-detection | doc officielle | 05/11/2026 | page lue |
| S54 | Help Scout | https://docs.helpscout.com/article/31-merging-conversations | doc officielle | 05/12/2026 | page lue |
| S55 | Help Scout | https://docs.helpscout.com/article/1583-collaborate-with-your-team-in-the-inbox | doc officielle | 19/10/2026 | page lue |
| S56 | Intercom | https://www.intercom.com/help/en/articles/6546152-set-slas-for-conversations-and-tickets | doc officielle | — | page lue |
| S57 | Intercom | https://www.intercom.com/help/en/articles/9263617-slas-and-office-hours | doc officielle | — | page lue |
| S58 | Intercom | https://www.intercom.com/help/en/articles/9730130-how-ticket-states-work | doc officielle | — | page lue |
| S59 | Rework | https://resources.rework.com/guides/choosing-software/help-desk-vs-shared-inbox | guide d'éditeur | maj 05/06/2026 | page lue |
| S60 | Missive | https://missiveapp.com/blog/ticketing-system-vs-shared-inbox | blog éditeur (vend une boîte partagée) | 16/01/2026 | page lue |
| S61 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/231527-perform-ticket-actions | doc officielle | 27/10/2026 | page lue |
| S62 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/229718-when-a-ticket-is-created-does-the-timer-start-right-away-how-can-i-stop-the-timer-when-i-respond-to | doc officielle | 31/03/2023 | page lue |
| S63 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/226866-do-waiting-on-customer-and-waiting-on-third-party-statuses-affect-the-average-response-time- | doc officielle | 21/07/2017 | page lue |
| S64 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/52265-providing-public-ticket-links-for-easy-access | doc officielle | 13/03/2025 | page lue |
| S65 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/224697-creating-and-linking-a-tracker | doc officielle | 03/04/2023 | page lue |
| S66 | Atlassian | https://support.atlassian.com/jira-service-management-cloud/docs/edit-or-delete-a-canned-response/ | doc officielle | — | page lue |
| S67 | Zoho | https://help.zoho.com/portal/en/kb/desk/faqs/help-center/articles/faqs-tickets-dashboard-in-help-center | doc officielle | — | page lue |
| S68 | Zendesk | https://developer.zendesk.com/api-reference/ticketing/tickets/tickets/ (début de page seulement) | doc API | — | page lue |
| S69 | Freshworks | https://community.freshworks.com/ideas/undoing-a-merged-ticket-11842 | forum | 12/2014 – 07/2026 | page lue |
| S70 | Freshworks | https://community.freshworks.com/ideas/undo-ticket-merge-30237 | forum | 04/2023 | page lue |
| S71 | Freshworks | https://community.freshworks.com/ideas/unmerge-feature-33773 | forum | 11/2023 | page lue |
| S72 | Freshworks | https://community.freshworks.com/ideas/ability-to-schedule-pending-tickets-11606 (page 1 sur 2) | forum | 2015 – 2019 et après | page lue |
| S73 | Freshworks | https://community.freshworks.com/automations-and-workflows-11361/chane-resolution-date-when-status-is-on-pending-41117 | forum | 01/2025 | page lue |
| S74 | Comms Advisor | https://commsadvisor.com/shared-inbox-vs-help-desk/ | guide avec liens affiliés | maj 29/06/2026 | page lue |
| S75 | TidySupport | https://tidysupport.com/blog/shared-inbox-vs-help-desk | blog éditeur (vend une boîte partagée) | 11/04/2026 | page lue |
| S76 | Solar Power World | https://www.solarpowerworldonline.com/2016/08/kind-software-solar-contractors-need/ | tribune d'un consultant | 26/08/2016 | page lue |

## Points de donnée

Axe F partout, sauf mention S (facilité). Aucun point de beauté.

### Zendesk (1-35)

Points 1 à 13, 15 à 32, 34 et 35 : **(extrait seul)**, `support.zendesk.com` refusé (403). Ils ne fondent rien. Leur
contenu est gardé ci-dessous en une ligne chacun, comme pistes.

| n° | piste non prouvée (extrait seul) | source |
|---|---|---|
| 1-2 | Métriques SLA multiples ; heures ouvrées ou calendaires | S1 |
| 3 | SLA appliqué seulement si la Priorité système est remplie | S2 |
| 4-7 | Pause selon la métrique ; seule une réponse publique satisfait le délai | S3 |
| 8 (S) | Colonne « temps restant » dans les vues | S4 |
| 9 | Escalade « heures avant / depuis le dépassement » | S5 |
| 10 | Un utilisateur : « On-hold » ne met pas certaines métriques en pause | S19 |
| 11-13 (S) | Limites de vues ; mode « Play » | S6, S7 |
| 15-18 | Fusion irréversible et bridée | S9 |
| 19-23 | Routage, capacité, déclencheurs | S10, S11 |
| 24-27 | Notes internes, mentions, macros | S12-S14 |
| 28 | Un utilisateur veut commentaire public et note dans une macro | S15 |
| 29-32 | Enquête de satisfaction, page « Requests » | S16, S17 |
| 34-35 | Résolution du problème : commentaire et réouverture | S18 |

| n° | axe | produit / sujet | marque | ce que dit la page | citation, date | source |
|---|---|---|---|---|---|---|
| 14 | F | Zendesk, limite | page lue : nuancé | La mise à jour **par l'API** accepte 100 tickets au plus par requête ; rien lu sur l'écran | « up to 100 ticket objects, or a comma-separated list of up to 100 ticket ids » ; — | S68 |
| 33 | F | Zendesk problème | page lue : nuancé | Un incident peut être lié à un ticket problème (champs `problem_id`, `has_incidents`). La résolution groupée n'est pas dite sur cette page | champs `problem_id` et `has_incidents` ; — | S68 |

### Freshdesk (36-61)

| n° | axe | sujet | marque | ce que dit la page | citation, date | source |
|---|---|---|---|---|---|---|
| 36 | F | SLA | page lue : nuancé | Heures ouvrées ou calendaires ; le calendaire est dit mieux adapté à urgent et haute priorité. Jours fériés réglés dans les heures ouvrées, récurrents chaque année | « Calendar Hours are more suited to high-priority and urgent priority tickets. » ; 17/12/2025 | S21 |
| 37 | F | pause | page lue | « Pending » et « attente d'un tiers » : minuterie coupable à l'arrêt (réglage). L'article SLA principal (S20) n'en parle pas | « The SLA timer could be switched off for such statuses. » ; 31/03/2023 | S62 |
| 38 | F | pause par statut | page lue : nuancé | La doc lue ne dit pas que les statuts personnalisés sont réglables ; un membre de l'équipe l'écrit sur le forum : l'horloge suit le réglage « SLA on/off » du statut | « the SLA runs on SLA on status and pauses on SLA off status » ; 03/01/2025 | S62, S73 |
| 39 | F | escalade | page lue | Rappels avant échéance (5 minutes à 4 heures) et escalades au dépassement vers l'agent ou des responsables, par e-mail | « Send escalation when SLA is violated » ; 20/08/2026 | S20 |
| 40 | F | mesure | page lue | Rapport du temps de résolution en heures ouvrées, par statut, en filtrant l'attente client | « Resolved time spent in business hours » ; 17/05/2022 | S22 |
| 41 | F | notes / SLA | page lue | Une note privée ne compte pas comme première réponse | « A private note isn't visible to the customer and hence wouldn't be considered to be a response » ; 21/02/2019 | S32 |
| 42 | F | fusion | page lue | Pas de séparation après fusion | « Once two tickets are merged it cannot be split. » ; 28/08/2018 | S24 |
| 43 | F | fusion, limite | page lue | Fusion impossible pour Web chat, WhatsApp, Facebook, Instagram | « You cannot merge tickets from Web chat, WhatsApp, Facebook, or Instagram. » ; 27/10/2026 | S61 |
| 44 | F | fusion | page lue : nuancé | Les secondaires sont clos et retirés de la liste ; le client reçoit un e-mail possible **si la note est rendue publique**. Le risque via une automatisation « à la clôture » reste non prouvé | « All secondary tickets are automatically closed and removed from the ticket list view. » ; 27/10/2026 | S61 |
| 45 | F | fusion | extrait seul | Secondaires hors statistiques (page S23 non lue) | — | S23 |
| 46 | F | liens | page lue | Un ticket déjà parent / enfant n'accepte pas d'autre association (ni tracker ni fusion) | « you will not be able to add another association to it » ; 17/12/2018 | S25 |
| 47 | F | fusion auto | page lue | Rapprochement par contact (e-mail) dans une fenêtre de temps ; rien pour téléphone et Facebook | « will NOT work for tickets raised via Facebook or Phone » ; 26/05/2023 | S26 |
| 48 | F | affectation | page lue | Round-robin : saute les agents pleins ; seuls les tickets à SLA actif comptent | « Only tickets with an active SLA timer count towards an agent's workload. » ; 05/11/2026 | S27 |
| 49 | F | affectation | page lue : nuancé | Ancienne répartition par charge : plafond de 1 à 100 (5 conseillé). Des tickets affectés à la main peuvent le dépasser et bloquent l'automatique | « Manually added tickets count as excess and will block automatic assignment » ; 27/10/2026 | S28 |
| 50 | F | affectation | page lue | Tous pleins : le ticket reste non affecté | « the ticket will remain unassigned, unless one of the agents is available » ; 27/10/2026 | S28 |
| 51 | F | affectation, limite | page lue | L'ancien round-robin ignore priorité et urgence SLA ; bascule annoncée de décembre 2025 à avril 2026 | « Ignores ticket priority and SLA urgency » ; 10/03/2026 | S29 |
| 52 | F | réponses types | page lue | Visibilité moi / tous / groupes, variables, raccourci « / » | « Visible only in your personal folder » ; 16/07/2026 | S30 |
| 53 | F | réponses types | page lue : non étayé | Aucun supplément « Copilot » exigé : présentes dès l'offre Free | listées sur Free, Growth, Pro, Enterprise ; 16/07/2026 | S30 |
| 54 | F | notes | page lue : nuancé | « @ » dans une note désigne un agent ; un agent restreint ne peut pas ouvrir le ticket. La page ne dit pas qu'il reçoit un e-mail | « restricted agents, even if tagged, cannot view the ticket » ; 27/10/2026 | S61 |
| 55 | S | collision | page lue | Icône œil : un autre regarde ; icône stylo : un autre répond | « Another agent is looking at the ticket. » ; 11/07/2024 | S33 |
| 56 | S | collision | page lue | Envoi bloqué si des réponses nouvelles n'ont pas été vues | « will stop the reply and display an error message » ; 11/07/2024 | S33 |
| 57 | F | satisfaction | page lue | Envoi à la clôture, à la résolution, avec une réponse, ou à la main | « choose when the survey goes out to the customer » ; 09/03/2026 | S34 |
| 58 | F | satisfaction | page lue | Pour clôture / résolution, la notification e-mail correspondante doit être active | « you'll need to enable the corresponding email notification » ; 09/03/2026 | S34 |
| 59 | F | satisfaction | page lue | Une seule enquête active (10 créables) ; rien si le demandeur est un agent | « only one survey can be active at any given point » ; 09/03/2026 | S34 |
| 60 | F | satisfaction | page lue | Fréquence maximale par contact : offre Enterprise seulement | « Survey frequency (available only on the Enterprise plan) » ; 20/08/2026 | S35 |
| 61 | F | suivi client | page lue : non étayé | La page ne dit rien d'une note donnée depuis le portail | absent de la page ; 09/03/2026 | S34 |

### Jira Service Management (62-75)

| n° | axe | sujet | marque | ce que dit la page | citation, date | source |
|---|---|---|---|---|---|---|
| 62 | F | SLA | page lue | Conditions de départ, de pause (facultatives, ex. attente client) et d'arrêt | « SLA measurement will be stopped as soon as any one of the conditions specified here are met. » ; — | S36 |
| 63 | F | SLA | page lue | 24 h/24 par défaut ; un calendrier exclut week-ends, déjeuners, jours fériés | « By default, SLA clocks run 24/7. » ; 19/11/2020 (ancien) | S37 |
| 64 | F | SLA | page lue | Objectifs ordonnés, définis par requête ; le premier qui correspond est suivi | « the SLA tracks the first one in the list » ; 19/11/2020 | S37 |
| 65 | F | filtres SLA | page lue : nuancé | Filtres de recherche `paused()`, `running()`, `completed()`, plus temps écoulé / restant (version serveur) | fonctions `elapsed()` et `remaining()` ; 19/10/2023 | S38 |
| 66 | F | affectation | page lue | Des files affectent automatiquement ; l'affectation à la main reste possible | « Agents will generally work out of queues that automatically assign issues to them. » ; 09/11/2020 | S40 |
| 67 | F | réponses types | page lue | 100 personnelles par personne, 250 partagées par espace, avec variables | « admins can also create up to 250 shared canned responses for a service space » ; — | S39 |
| 68 | F | réponses types | page lue | Supprimer une réponse partagée la retire à tous | « will be deleted for all agents as well » ; — | S66 |
| 69 | F | problème | page lue | Le problème relie tous les incidents ; leur fréquence et leur impact fixent sa priorité | « They base priority on the frequency of related incidents and their impact. » ; — | S41 |
| 70 | F | problème | page lue | Lien à choisir : « is caused by » | « is caused by » ; — | S42 |
| 71 | F | problème, limite | extrait seul | Lier des tickets ne déclencherait aucune automatisation (forum vide à la lecture) | — | S43 |
| 72 | F | notes | page lue | Réponse au client (portail + e-mail) et note interne sont distinctes | « the customer cannot see these » ; — | S44 |
| 73 | F | suivi client | page lue | Le client est prévenu et lit la réponse dans le portail | « the customer receives a notification of your response » ; — | S44 |
| 74 | F | satisfaction | page lue : nuancé | Envoyée au demandeur à la résolution. Le « commentaire facultatif » n'est pas dit | « the Satisfaction survey is sent to the reporter when the request is resolved » ; 25/06/2026 | S45 |
| 75 | F | satisfaction, limite | page lue | Rien si la notification est coupée, ou si le demandeur est observateur / affecté | « internal notifications will take priority over customer notifications » ; 25/06/2026 | S45 |

### Survol (76-89) et contre-argument (90)

| n° | axe | sujet | marque | ce que dit la page | citation, date | source |
|---|---|---|---|---|---|---|
| 76 | F | Zoho SLA | page lue | Par service (département), tickets seulement | « SLAs are department specific. » ; — | S46 |
| 77 | F | Zoho escalade | page lue | 2 escalades de réponse et 4 de résolution au plus ; réaffectation, priorité, notifications | « A maximum of two response and four resolution escalations can be configured. » ; — | S46 |
| 78 | F | Zoho calendrier | page lue | Les jours fériés sont exclus des échéances et des escalades | « The days marked as holidays are excluded when setting due dates and triggering escalations » ; — | S47 |
| 79 | F | Zoho automatisation | page lue : non étayé | La page ne donne aucun ordre fixe entre affectation, règles, SLA, Blueprint | absent de la page ; — | S48 |
| 80 | F | Front SLA | page lue | Étiquette « à risque » avant, « dépassé » après ; ne pas utiliser la même | « officially becoming overdue » ; — | S49 |
| 81 | F | Front SLA | page lue : non étayé | Ni S50 ni S49 ne disent « conversations ouvertes seulement » | absent de la page ; — | S49, S50 |
| 82 | F | Front fusion | page lue | Irréversible ; bloquée au-delà de 100 messages ou entre types différents | « This action cannot be undone and there is no way to unmerge the conversations. » ; — | S51 |
| 83 | F | Front boîtes, limite | page lue | Copies séparées : ni statut ni affectation synchronisés | « Separate copies will not sync their open, archived, snoozed, or trashed status. » ; — | S52 |
| 84 | F | Help Scout collision | page lue | Réponse retenue (dossier à revoir) si un collègue ou le client a écrit entre-temps ; toutes offres | « A reply from Help Scout is stopped from going out » ; 05/11/2026 | S53 |
| 85 | F | Help Scout fusion | page lue | Définitive ; même fiche client seulement | « There is no method to revert or undo a conversation merge. » ; 05/12/2026 | S54 |
| 86 | F | Help Scout notes | page lue | Invisibles du client ; mention d'un collègue | « fully internal and cannot be seen by your customers » ; 19/10/2026 | S55 |
| 87 | F | Intercom SLA | page lue | Pause réglable sur « en sommeil » et « attente client » | « pause SLAs when a conversation/ticket is "snoozed" or "waiting on customer" » ; — | S56 |
| 88 | F | Intercom SLA | page lue | Hors heures de bureau non compté ; un dépassement réveille une conversation en sommeil | « time spent outside office hours is not counted toward the SLA » (S57) ; « the conversation will be automatically unsnoozed and re-opened » (S56) ; — | S57, S56 |
| 89 | F | Intercom états client | page lue : nuancé | Quatre familles : Soumis, En cours, Attente client, Résolu, avec libellés côté client ; la visibilité n'est pas dite explicitement pour « Attente client » | « These states are visible to your customers when a ticket is shared. » ; — | S58 |
| 90 | S | contre-argument | page lue : nuancé | Petite équipe à faible volume : boîte partagée suffisante ; seuil cité « moins de 500 tickets par mois, 1 à 5 agents » ; les SLA promis aux clients justifient le changement. Missive (vendeur) dit seulement que la boîte partagée peut suffire aux très petites équipes et casse en grandissant | « Most teams overbuy. » (S59, 05/06/2026) ; « A basic shared inbox can work for very small teams with low message volume » (S60, 16/01/2026) | S59, S60 |

### Ajouts du tour 1 bis (91-100)

| n° | axe | sujet | marque | ce que dit la page | citation, date | source |
|---|---|---|---|---|---|---|
| 91 | S | Intercom, ce que voit l'agent | page lue | Pastille du prochain délai sur la carte (orange sous 5 minutes, grise au-dessus) ; tri par « Next SLA target » ; pas d'état « à risque » | « Next SLA target » ; — | S56 |
| 92 | F | Freshdesk, suivi sans compte | page lue | Lien public de ticket, activable, inséré dans les e-mails ; l'accès dépend du secret du lien (déduction) | « anyone with the public ticket URL should be allowed to view the tickets on the portal » ; 13/03/2025 | S64 |
| 93 | F | Zoho, suivi sans compte | page lue | Sans inscription, on dépose un ticket mais on ne le suit pas | « Customers can submit tickets without signing up, but they cannot keep track of the status. » ; — | S67 |
| 94 | F | Freshdesk, rappel avant échéance | page lue | Rappel réglable avant le dépassement | « Remind agents when the SLA due time approaches » ; 20/08/2026 | S20 |
| 95 | F | Freshdesk « tracker » | page lue | Ticket interne de suivi ; jusqu'à 300 tickets liés, un seul tracker par ticket ; fusionnés non liables. L'effet de sa résolution n'est pas dit | « a tracker is intended for internal tracking processes » ; 03/04/2023 | S65 |
| 96 | F | Voix : fusion faite par erreur | page lue | Problème : on fusionne le mauvais ticket et on ne sait pas revenir en arrière. M : au moins 21 auteurs non membres de l'éditeur (comptés par l'outil) dans S69, plus 2 (S70) et 1 (S71), 3 fils, 2014-2026 | « We often have analysts that mistakenly merge under the wrong ticket. » (M11, 06/09/2018) ; « there's no way to unmerge tickets after five years » (M17, 31/01/2020) ; « Option to split or undo a ticket that was merged accidently. » (03/04/2023) | S69-S71 |
| 97 | F | Voix : ticket « en attente » oublié | page lue | Problème : un ticket en attente n'a pas de date de retour ; on l'oublie ou on triche sur l'échéance. 1 fil, 20 auteurs comptés par l'outil sur la page 1 (4 citations vues), 2015-2019 | « Right now we leave them open an manipulate the due date » (P2, 23/07/2015) ; « there's not a way to just add a date » (P4, 21/06/2019) | S72 |
| 98 | F | Freshdesk, pause et réponse | page lue | Le temps de réponse compte aussi les statuts d'attente : la pause ne vaut pas pour toutes les mesures | « The response time does not depend upon the Status of a Ticket. » ; 21/07/2017 (ancien) | S63 |
| 99 | F | Voix : échéance invisible en pause | page lue | Anecdote (2 utilisateurs, 1 fil) : la date de résolution ne se voit plus quand la minuterie est coupée | « you can't see the resolution date » ; 03/01/2025 | S73 |
| 100 | F | Installateurs solaires | page lue | Un consultant : la plupart des petits installateurs n'ont pas besoin d'outils très avancés (texte de 2016 ; ne parle pas des tickets) | « Most small contractors working in this industry, given less complex operations, do not need particularly advanced software solutions. » ; 26/08/2016 | S76 |

## Ce qui revient

Comptes sur les seuls points « page lue » et « nuancé ».

| thème | points | produits | utilisateurs lus |
|---|---|---|---|
| Fusion définitive et bridée | 42-44, 46, 47, 82, 85, 96 | 3 (Freshdesk, Front, Help Scout) | au moins 21 auteurs, 3 fils, anglais, 2014-2026 |
| Pause du délai sur « attente » | 37, 38, 62, 87, 98 | 3 (Freshdesk, JSM, Intercom) | 2, anecdote (99) |
| Ticket en attente qu'on oublie | 97 | 1 (Freshdesk) | 20 auteurs (compte de l'outil), 1 fil |
| Heures ouvrées / jours fériés | 36, 63, 78, 88 | 4 | 0 |
| Notes internes distinctes, mention | 41, 54, 72, 86 | 3 | 0 |
| Alerte ou escalade avant / au dépassement | 39, 77, 80, 88, 91, 94 | 4 (Freshdesk, Zoho, Front, Intercom) | 0 |
| Enquête à la résolution | 57-60, 74, 75 | 2 (Freshdesk, JSM) | 0 |
| Anti-collision | 55, 56, 84 | 2 | 0 |
| Lien ticket / problème de fond | 33, 46, 69, 70, 95 | 3 (Zendesk partiel) | 0 |
| Réponses types avec variables | 52, 67, 68 | 2 | 0 |
| Suivi client sans compte | 92, 93 | 2, opposés | 0 |

Langue : anglais seulement. Rien en français ni en arabe, rien du Maroc.

## À garder / à éviter (petit installateur solaire)

Propositions de la lane, appuyées sur les points cités.

À garder :
- **Deux délais (première réponse, résolution)**, en heures ouvrées avec jours fériés (36, 63, 78, 88). Le choix « deux
  seulement » est un jugement, pas un fait lu.
- **Statut d'attente qui arrête l'horloge**, avec la liste des statuts écrite (37, 38, 62, 87), **et une date de relance
  obligatoire ou proposée** (97). Garder l'échéance visible pendant la pause (99, anecdote).
- **Un état « à risque » avant « dépassé » et le tri par prochain délai** (80, 91, 94).
- **Note interne et réponse au client : deux gestes distincts** ; une note ne vaut pas réponse (41, 72, 86).
- **Lien « problème de fond »** portant plusieurs tickets, dont la priorité suit le nombre et l'impact (69, 70, 95). La
  résolution groupée n'est prouvée par aucune page lue.
- **Doublons : avertir à la création ; fusion avec aperçu et confirmation, sans message au client par défaut** (44, 96).
- **Refuser un envoi qui écrase un message non vu** (56, 84).
- **Réponses types courtes avec variables** (52, 67).
- **Lien de suivi public sans compte, au secret du lien** (92), avec peu d'états en mots simples (89). L'absence de suivi
  sans compte est une limite documentée (93).
- **Satisfaction : une question à la résolution, envoi contrôlable** ; dire pourquoi elle n'est pas partie (57, 75).

À éviter :
- Fusion sans retour ni aperçu (42, 82, 85, 96).
- Répartition automatique et plafonds pour quelques techniciens : jugement de la lane ; les limites lues (49-51) montrent
  la complication, pas l'inutilité.
- Réglages qui font échouer en silence (58, 75).

## Contre-argument

- Contre « il faut SLA, files et automatisations » : Comms Advisor (liens affiliés) écrit qu'une équipe de trois avec une
  vingtaine d'e-mails par jour n'a pas besoin de « SLAs, automations, and ticket routing » ; TidySupport (vend une boîte
  partagée) avertit qu'on peut « spend weeks configuring triggers, views, and SLA policies » ; Rework et Missive vont
  dans le même sens (90) ; un consultant solaire aussi, en 2016 (100). Sources intéressées ou anciennes : poids faible.
- Contre « ajouter une défusion » : un membre de l'équipe Freshworks écrit le 07/05/2020 que « reversing this merging would
  simply make the reporting, unstable as well » (S69).
- Contre « la pause sur attente est la règle » : chez Freshdesk le temps de réponse ne dépend pas du statut (98).

## Non couvert

- Zendesk presque entier (file, vues, fusion, SLA, notes, macros, enquête) : refusé.
- Catégories et champs de tri : rien. Matrice impact / urgence de JSM : citée dans un menu, non lue.
- Ce que l'agent voit d'un SLA dépassé : seul Intercom est documenté ici (91).
- Page publique de suivi : ce qu'elle affiche exactement (92 ne le dit pas) ; rien sur un QR de signalement.
- Fusion de doublons chez JSM : non établi.
- Zoho : vues, fusion, enquête. Help Scout et Front : enquête. Prix et offres : à vérifier.
- Sites d'avis, autres langues : hors mission.

## Sources refusées

- `support.zendesk.com` : 403 (un seul essai ; S1 à S19 non lues).
- `support.freshdesk.com`, articles 80180, 37581 et 37587 : redirection vers la page de connexion (mur de connexion) ;
  non suivie. Le reste du site se lit.
- `community.atlassian.com`, fil 1525941 : page vide (titre seul).
- `community.freshworks.com`, fil 10448 « On Hold does not display Waiting on Third Party » : 403. Les autres fils cités
  ont répondu dans la même série ; plus aucun essai sur ce site ensuite.

## Texte adressé aux agents

Aucun repéré (les pages sont vues à travers le résumé de l'outil de lecture ; la question a été posée pour S69, réponse : aucun).

## Zones minces après lecture

- Zendesk : rien d'établi sur son écran ; l'étude « en profondeur » ne vaut que pour Freshdesk et JSM.
- Facilité (S) : très peu de preuves (55, 56, 91) ; aucune mesure de temps ou de clics.
- Petit installateur : aucune voix d'installateur solaire sur les tickets ; la seule page métier date de 2016.
- Résolution groupée d'un problème de fond et réouverture : non prouvées.
- Page de suivi publique : principe établi (92), contenu affiché non établi.
- Voix (96, 97) : comptes d'auteurs faits par l'outil de lecture, à recompter par la contre-vérification.
