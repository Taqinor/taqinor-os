# R2 — Logiciels de tickets et de support client (axe FONCTIONS)

Lane de recherche, 01/01/2027. Mode : WebSearch « standard ».

**Avertissement de preuve.** Aucune page n'a été ouverte. Tous les points sont **(résumé)** : lus dans le texte de synthèse
d'un résultat de recherche. La synthèse ne dit pas toujours quel lien porte quel fait : le rattachement d'un point à une
source est donc **probable**, déduit du titre. Aucun point ne doit fonder seul une décision sans relecture de l'URL.

## Question

Dans les logiciels de tickets / support client — Zendesk, Freshdesk, Jira Service Management, Zoho Desk, Front, Help Scout,
Intercom —, d'après leur DOCUMENTATION OFFICIELLE, comment sont conçus : la file de tickets et ses vues, le tri (priorité,
catégories, affectation automatique ou manuelle), les délais de service (SLA : première réponse, résolution, pauses, heures
ouvrées, escalade, ce que l'agent voit), les réponses types / macros, la fusion des doublons, le lien ticket / problème de
fond, les notes internes et les mentions, la page de suivi côté client, l'enquête de satisfaction ? Étudier 3 produits en
profondeur, survoler les autres. Noter les limites documentées.

En profondeur : Zendesk, Freshdesk, Jira Service Management (JSM). Survol : Zoho Desk, Front, Help Scout, Intercom.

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

Total : **22 appels WebSearch** (plafond 22). 1 appel WebFetch, refusé.

## Sources

Langue : anglais partout. Date de page inconnue sauf mention. Toutes **(résumé)**.

| n° | site | URL exacte | type |
|---|---|---|---|
| S1 | Zendesk | https://support.zendesk.com/hc/en-us/articles/5600997516058-About-SLA-policies-and-how-they-work | doc officielle |
| S2 | Zendesk | https://support.zendesk.com/hc/en-us/articles/4408829459866-Defining-SLA-policies | doc officielle |
| S3 | Zendesk | https://support.zendesk.com/hc/en-us/articles/11006936409882-Troubleshooting-common-SLA-issues | doc officielle |
| S4 | Zendesk | https://support.zendesk.com/hc/en-us/articles/4408832852122-Viewing-and-understanding-SLA-targets | doc officielle |
| S5 | Zendesk | https://support.zendesk.com/hc/en-us/articles/4408885654298-Automation-conditions-and-actions-reference | doc officielle |
| S6 | Zendesk | https://support.zendesk.com/hc/en-us/articles/4408829483930-Accessing-your-views-of-tickets | doc officielle |
| S7 | Zendesk | https://support.zendesk.com/hc/en-us/articles/4408888828570-Creating-views-to-build-customized-lists-of-tickets | doc officielle |
| S8 | Zendesk | https://support.zendesk.com/hc/en-us/articles/4408886890906-Managing-tickets-in-bulk | doc officielle |
| S9 | Zendesk | https://support.zendesk.com/hc/en-us/articles/4408882445594-Merging-tickets | doc officielle |
| S10 | Zendesk | https://support.zendesk.com/hc/en-us/articles/4409149119514-About-omnichannel-routing | doc officielle |
| S11 | Zendesk | https://support.zendesk.com/hc/en-us/articles/4776409839770-Creating-capacity-rules-to-balance-agent-workloads | doc officielle |
| S12 | Zendesk | https://support.zendesk.com/hc/en-us/articles/4408828489370-Adding-comments-to-tickets | doc officielle |
| S13 | Zendesk | https://support.zendesk.com/hc/en-us/articles/4928739064986-Using-mentions | doc officielle |
| S14 | Zendesk | https://support.zendesk.com/hc/en-us/articles/4408832783642-Building-macro-action-statements | doc officielle |
| S15 | Zendesk | https://support.zendesk.com/hc/en-us/community/posts/9575808842650-Allow-Macros-to-Add-Both-Public-and-Internal-Comments-in-One-Update | forum |
| S16 | Zendesk | https://support.zendesk.com/hc/en-us/articles/4408886194202-Customizing-when-your-customer-satisfaction-CSAT-survey-is-sent | doc officielle |
| S17 | Zendesk | https://support.zendesk.com/hc/en-us/articles/4408886173338-About-the-CSAT-Customer-Satisfaction-user-experience-for-email-and-messaging | doc officielle |
| S18 | Zendesk | https://support.zendesk.com/hc/en-us/articles/4408835103898-Working-with-problem-and-incident-tickets | doc officielle |
| S19 | Zendesk | https://support.zendesk.com/hc/en-us/community/posts/4409515301530-SLA-time-did-not-pause-in-pending-and-on-hold-status | forum |
| S20 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/37626-understanding-sla-policies | doc officielle |
| S21 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/37627-what-are-business-hours-and-calendar-hours- | doc officielle |
| S22 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/50000004245-how-can-i-measure-resolution-time-for-a-ticket-excluding-the-time-spent-on-waiting-for-the-customer- | doc officielle |
| S23 | Freshdesk | https://support.freshdesk.com/en/support/solutions/articles/80180-merging-two-or-more-tickets-together | doc officielle (ancienne) |
| S24 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/235775-how-to-undo-ticket-merging- | doc officielle |
| S25 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/237407-i-am-not-able-to-merge-a-ticket-to-a-child-ticket | doc officielle |
| S26 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/50000006009-how-to-merge-tickets-using-the-auto-ticket-merger-app- | doc officielle |
| S27 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/221904-setting-up-round-robin-ticket-assignment | doc officielle |
| S28 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/221919-setting-up-load-balanced-ticket-assignment | doc officielle |
| S29 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/50000011682-freshdesk-upcoming-changes-december-2025-june-2026- | annonce éditeur (environ 10 mois) |
| S30 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/37577-creating-common-reply-templates-with-canned-responses | doc officielle |
| S31 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/50000001138-replying-to-and-modifying-properties-of-tickets | doc officielle |
| S32 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/225358-is-a-private-note-counted-as-a-response-under-sla-policies- | doc officielle |
| S33 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/218076-how-to-prevent-reply-clashes | doc officielle |
| S34 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/50000007448-setting-up-customer-satisfaction-surveys | doc officielle |
| S35 | Freshdesk | https://support.freshdesk.com/support/solutions/articles/50000009790-the-new-csat-module-how-to-set-up-send-out-and-collect-responses | doc officielle |
| S36 | Atlassian | https://support.atlassian.com/jira-service-management-cloud/docs/set-up-sla-conditions/ | doc officielle |
| S37 | Atlassian | https://confluence.atlassian.com/servicedeskcloud/slas-732528967.html | doc officielle (ancienne) |
| S38 | Atlassian | https://confluence.atlassian.com/servicemanagementserver100/using-jql-queries-specific-to-slas-1442908335.html | doc officielle (version serveur) |
| S39 | Atlassian | https://support.atlassian.com/jira-service-management-cloud/docs/create-a-canned-response/ | doc officielle |
| S40 | Atlassian | https://support.atlassian.com/jira-service-management-cloud/docs/assign-an-issue-to-an-agent/ | doc officielle |
| S41 | Atlassian | https://support.atlassian.com/jira-service-management-cloud/docs/what-is-the-itil-problem-management-process/ | doc officielle |
| S42 | Atlassian | https://support.atlassian.com/jira-service-management-cloud/docs/link-incident-records-to-a-task-in-another-project/ | doc officielle |
| S43 | Atlassian | https://community.atlassian.com/forums/Jira-Service-Management/How-to-implement-problem-management/qaq-p/1525941 | forum |
| S44 | Atlassian | https://support.atlassian.com/jira-service-management-cloud/docs/talk-to-the-customer-or-team-members-from-the-new-issue-view/ | doc officielle |
| S45 | Atlassian | https://support.atlassian.com/jira/kb/resolve-issues-with-csat-surveys-in-jira-service-management-cloud/ | doc officielle |
| S46 | Zoho | https://help.zoho.com/portal/en/kb/desk/automation/escalate-sla/articles/understanding-and-working-with-slas | doc officielle |
| S47 | Zoho | https://help.zoho.com/portal/en/kb/desk/faqs/automation/articles/faqs-sla-service-level-agreement | doc officielle |
| S48 | Zoho | https://help.zoho.com/portal/en/kb/desk/faqs/automation/articles/blueprint-zoho-desk | doc officielle |
| S49 | Front | https://help.front.com/en/articles/2492 (« At risk time goals ») | doc officielle |
| S50 | Front | https://help.front.com/en/articles/2402 (« Overdue time goals ») | doc officielle |
| S51 | Front | https://help.front.com/en/articles/2278 (« Manually merge conversations ») | doc officielle |
| S52 | Front | https://help.front.com/en/articles/2026 | doc officielle |
| S53 | Help Scout | https://docs.helpscout.com/article/99-prevent-duplicate-replies-with-collision-detection | doc officielle |
| S54 | Help Scout | https://docs.helpscout.com/article/31-merging-conversations | doc officielle |
| S55 | Help Scout | https://docs.helpscout.com/article/1583-collaborate-with-your-team-in-the-inbox | doc officielle |
| S56 | Intercom | https://www.intercom.com/help/en/articles/6546152-set-slas-for-conversations-and-tickets | doc officielle |
| S57 | Intercom | https://www.intercom.com/help/en/articles/9263617-slas-and-office-hours | doc officielle |
| S58 | Intercom | https://www.intercom.com/help/en/articles/9730130-how-ticket-states-work | doc officielle |
| S59 | Rework | https://resources.rework.com/guides/choosing-software/help-desk-vs-shared-inbox | blog (guide de choix) |
| S60 | Missive | https://missiveapp.com/blog/ticketing-system-vs-shared-inbox | blog éditeur |

## Points de donnée

Axe F partout, sauf mention S (facilité). Tous **(résumé)**. Aucun point de beauté.

| n° | axe | produit / sujet | ce qui est dit | qui parle | source |
|---|---|---|---|---|---|
| 1 | F | Zendesk SLA | Métriques : première réponse, réponse suivante, mise à jour périodique, attente du demandeur, travail agent, résolution totale | éditeur | S1 |
| 2 | F | Zendesk SLA | Chaque objectif court en heures ouvrées ou en heures calendaires | éditeur | S1 |
| 3 | F | Zendesk SLA | Une politique SLA ne s'applique que si le champ Priorité système est rempli (un champ maison ne compte pas) | éditeur | S2 |
| 4 | F | Zendesk SLA | Première réponse, réponse suivante, mise à jour périodique et résolution totale ne se mettent PAS en pause au statut « En attente » | éditeur | S3 |
| 5 | F | Zendesk SLA | L'attente du demandeur s'arrête en « Pending » ; le travail agent s'arrête en « Pending » et « On-hold » | éditeur | S3 |
| 6 | F | Zendesk SLA | Seule une réponse PUBLIQUE d'un agent satisfait un délai de réponse | éditeur | S3 |
| 7 | F | Zendesk SLA | « Réponse suivante » part du plus ancien message client resté sans réponse | éditeur | S3 |
| 8 | S | Zendesk SLA | L'agent voit une colonne SLA dans les vues : temps restant avant le prochain dépassement | éditeur | S4 |
| 9 | F | Zendesk escalade | Les automatisations ont des conditions « heures depuis le dépassement » et « heures avant le prochain dépassement » | éditeur | S5 |
| 10 | F | Zendesk SLA, limite | Des utilisateurs signalent que « On-hold » ne met pas en pause certaines métriques et contournent | utilisateur A1 (métier inconnu) | S19 |
| 11 | S | Zendesk vues | La liste montre 100 vues partagées et 10 personnelles ; le reste via « Manage views » | éditeur | S6 |
| 12 | S | Zendesk vues | Un admin Enterprise peut ramener à 12 partagées et 8 personnelles | éditeur | S6 |
| 13 | S | Zendesk file | Mode « Play » : l'agent avance dans une vue et reçoit le ticket disponible suivant ; peut être imposé | éditeur | S7 |
| 14 | F | Zendesk, limite | Mise à jour en masse : 100 tickets au plus à la fois | éditeur | S8 |
| 15 | F | Zendesk fusion | Fusion irréversible ; le ticket absorbé passe « clos » et n'est plus modifiable | éditeur | S9 |
| 16 | F | Zendesk fusion | Récupération conseillée d'une erreur : créer un ticket de suite à partir du ticket absorbé | éditeur | S9 |
| 17 | F | Zendesk fusion | Priorité, type, tags, statut et champs du ticket absorbé ne sont pas repris | éditeur | S9 |
| 18 | F | Zendesk fusion | Refusée pour un ticket clos ou partagé ; sans copies activées, seulement pour un même demandeur | éditeur | S9 |
| 19 | F | Zendesk tri | Routage par SLA dès l'offre Growth ; par priorité et compétences à partir de Professional | éditeur | S10 |
| 20 | F | Zendesk tri | Ordre de la file au choix : priorité puis ancienneté, ou dépassement SLA le plus proche | éditeur | S10 |
| 21 | F | Zendesk tri | Une file personnalisée passe avant la file standard, quelle que soit la priorité | éditeur | S10 |
| 22 | F | Zendesk affectation | Règles de capacité : plafond de tickets ouverts par agent et par canal ; l'auto-affectation manuelle le dépasse | éditeur | S11 |
| 23 | F | Zendesk tri | Des déclencheurs ajoutent tag, groupe, priorité et compétences aux tickets e-mail entrants | éditeur | S10 |
| 24 | F | Zendesk notes | Les notes internes sont visibles des seuls agents, jamais du demandeur ni des personnes en copie | éditeur | S12 |
| 25 | F | Zendesk notes | Un commentaire public peut devenir note interne après coup ; irréversible | éditeur | S12 |
| 26 | S | Zendesk mentions | « @ + nom » ajoute l'agent au ticket (copie ou suiveur selon réglage) ; la notification dans l'appli disparaît après une minute | éditeur | S13 |
| 27 | F | Zendesk macros | Une macro peut poser un commentaire public ou privé et ajouter un agent suiveur | éditeur | S14 |
| 28 | F | Zendesk macros, limite | Un utilisateur demande qu'une macro puisse poser à la fois un commentaire public ET une note | utilisateur A2 | S15 |
| 29 | F | Zendesk satisfaction | E-mail : envoi par défaut 24 h après « résolu », délai modifiable ; 28 jours pour répondre | éditeur | S16 |
| 30 | F | Zendesk satisfaction | Messagerie : l'enquête s'affiche tout de suite après « résolu » ; l'agent ne peut pas la lancer à la main | éditeur | S17 |
| 31 | F | Zendesk satisfaction | Une enquête par ticket résolu ; ticket rouvert puis re-résolu = nouvelle enquête | éditeur | S17 |
| 32 | F | Zendesk suivi client | Une fois résolu, le client ouvre sa demande dans la page « Requests » et note ; demande une modification du thème | éditeur | S17 |
| 33 | F | Zendesk problème | Des tickets « incident » se rattachent à un ticket « problème » ; résoudre le problème résout tous les incidents | éditeur | S18 |
| 34 | F | Zendesk problème | Le commentaire de résolution n'est ajouté qu'aux incidents non résolus | éditeur | S18 |
| 35 | F | Zendesk problème | Rouvrir le problème ne rouvre pas les incidents ; il est déconseillé de résoudre un incident seul | éditeur | S18 |
| 36 | F | Freshdesk SLA | Objectifs en heures ouvrées ou calendaires ; calendaire conseillé pour urgent et haute priorité | éditeur | S21 |
| 37 | F | Freshdesk SLA | Passer en « Pending » arrête les minuteries SLA | éditeur | S20 |
| 38 | F | Freshdesk SLA | Pour les statuts personnalisés (ex. « Attente client »), l'admin choisit lesquels mettent en pause | éditeur | S20 |
| 39 | F | Freshdesk escalade | L'escalade s'active dans la politique SLA ; e-mails de rappel et de dépassement réglables | éditeur | S20 |
| 40 | F | Freshdesk mesure | Le temps de résolution en heures ouvrées peut être analysé en excluant l'attente client | éditeur | S22 |
| 41 | F | Freshdesk notes / SLA | Une note privée ne compte pas comme première réponse | éditeur | S32 |
| 42 | F | Freshdesk fusion | Un ticket fusionné ne peut pas être séparé | éditeur | S24 |
| 43 | F | Freshdesk fusion, limite | Fusion indisponible pour les tickets Web chat, WhatsApp, Facebook, Instagram (à relire) | éditeur | S23 |
| 44 | F | Freshdesk fusion | Les tickets secondaires sont clos ; une automatisation « e-mail à la clôture » peut alors écrire au client par erreur | éditeur | S23 |
| 45 | F | Freshdesk fusion | Les tickets secondaires sortent des statistiques : écart entre la liste et les rapports | éditeur | S23 |
| 46 | F | Freshdesk liens | Liens parent / enfant / lié ; un ticket déjà associé ne peut plus être fusionné ni rattaché à un « tracker » | éditeur | S25 |
| 47 | F | Freshdesk fusion auto | L'application de fusion automatique compare l'e-mail : inopérante pour téléphone et Facebook | éditeur | S26 |
| 48 | F | Freshdesk affectation | Round-robin : saute les agents pleins ou hors ligne ; compte les tickets à SLA actif | éditeur | S27 |
| 49 | F | Freshdesk affectation | Répartition par charge : plafond de 1 à 100 tickets par agent ; l'affectation manuelle peut le dépasser | éditeur | S28 |
| 50 | F | Freshdesk affectation | Quand tous les agents sont pleins, les nouveaux tickets attendent dans « non affectés » | éditeur | S28 |
| 51 | F | Freshdesk affectation, limite | Le round-robin actuel ignore priorité et urgence SLA ; migration annoncée | éditeur | S29 |
| 52 | F | Freshdesk réponses types | Modèles partagés ou personnels, variables (nom du demandeur, n° de ticket), raccourci ; visibilité moi / tous / groupes | éditeur | S30 |
| 53 | F | Freshdesk réponses types | Une page d'aide conditionne les réponses types à un supplément « Copilot » (à vérifier) | éditeur | S30 |
| 54 | F | Freshdesk notes | Dans une note, « @ » désigne un agent, qui reçoit un e-mail ; un agent restreint ne peut pas ouvrir le ticket | éditeur | S31 |
| 55 | S | Freshdesk collision | Icône œil = quelqu'un regarde ; icône stylo = quelqu'un répond | éditeur | S33 |
| 56 | S | Freshdesk collision | Une réponse envoyée sans avoir vu les nouveaux messages est bloquée | éditeur | S33 |
| 57 | F | Freshdesk satisfaction | Moment au choix : clôture, résolution, avec une réponse, ou envoi manuel | éditeur | S34 |
| 58 | F | Freshdesk satisfaction | À la clôture / résolution, l'e-mail de notification doit être actif, sinon rien ne part | éditeur | S34 |
| 59 | F | Freshdesk satisfaction | Une seule enquête active à la fois (10 créables) ; jamais envoyée si le demandeur est un agent | éditeur | S34 |
| 60 | F | Freshdesk satisfaction | Fréquence maximale par contact : réservée à l'offre Enterprise | éditeur | S35 |
| 61 | F | Freshdesk suivi client | Le client peut noter un ticket clos depuis le portail | éditeur | S34 |
| 62 | F | JSM SLA | Chaque SLA a des conditions de départ, de pause (facultatives, ex. attente client) et d'arrêt | éditeur | S36 |
| 63 | F | JSM SLA | Les horloges courent 24 h/24 par défaut ; les horaires, pauses et jours fériés passent par un calendrier | éditeur | S37 |
| 64 | F | JSM SLA | Objectifs ordonnés, filtrés par requête ; le premier qui correspond est suivi | éditeur | S37 |
| 65 | F | JSM file | Les files se filtrent par état du SLA : en pause, en cours, terminé, temps écoulé ou restant | éditeur | S38 |
| 66 | F | JSM affectation | Les files peuvent affecter automatiquement ; l'affectation manuelle reste possible | éditeur | S40 |
| 67 | F | JSM réponses types | 100 réponses personnelles par personne et 250 partagées par espace, avec variables | éditeur | S39 |
| 68 | F | JSM réponses types | Supprimer une réponse partagée la retire à tous les agents | éditeur | S39 |
| 69 | F | JSM problème | Le problème est enregistré et tous les incidents liés ; fréquence et impact des incidents guident sa priorité | éditeur | S41 |
| 70 | F | JSM problème | Le lien utilisé est « is caused by » dans les éléments liés | éditeur | S42 |
| 71 | F | JSM problème, limite | Lier des tickets ne déclenche aucune automatisation d'origine | utilisateur A3 | S43 |
| 72 | F | JSM notes | Deux gestes distincts : note interne (invisible au portail) ou réponse au client (e-mail + portail) | éditeur | S44 |
| 73 | F | JSM suivi client | Le client lit les réponses publiques dans sa demande sur le portail | éditeur | S44 |
| 74 | F | JSM satisfaction | Enquête courte envoyée à la résolution, avec commentaire facultatif | éditeur | S45 |
| 75 | F | JSM satisfaction, limite | Ne part pas si la notification « demande résolue » est coupée, ou si le demandeur est aussi observateur ou affecté | éditeur | S45 |
| 76 | F | Zoho SLA | SLA par service (département), sur les tickets seulement | éditeur | S46 |
| 77 | F | Zoho escalade | Au plus 2 escalades de réponse et 4 de résolution ; elles peuvent réaffecter et changer la priorité | éditeur | S46 |
| 78 | F | Zoho calendrier | Les listes de jours fériés liées aux heures ouvrées arrêtent SLA et escalades | éditeur | S47 |
| 79 | F | Zoho automatisation | Ordre fixe : affectation directe, règles, SLA, round-robin, Blueprint (processus guidé), notifications | éditeur | S48 |
| 80 | F | Front SLA | Deux étiquettes distinctes : « à risque » avant le dépassement, puis « dépassé » | éditeur | S49, S50 |
| 81 | F | Front SLA | Alertes et dépassements seulement sur les conversations ouvertes | éditeur | S50 |
| 82 | F | Front fusion | Fusion irréversible ; bloquée au-delà de 100 messages ou entre canaux différents | éditeur | S51 |
| 83 | F | Front boîtes, limite | En copies séparées, statut et affectation ne sont pas synchronisés entre boîtes | éditeur | S52 |
| 84 | F | Help Scout collision | Automatique sur toutes les offres : la réponse est mise de côté si un collègue ou le client a écrit entre-temps | éditeur | S53 |
| 85 | F | Help Scout fusion | Fusion définitive, seulement entre conversations d'une même fiche client | éditeur | S54 |
| 86 | F | Help Scout notes | Notes internes invisibles du client ; « @ » prévient le collègue | éditeur | S55 |
| 87 | F | Intercom SLA | Pause réglable sur « en sommeil » et « attente client » | éditeur | S56 |
| 88 | F | Intercom SLA | Le temps hors heures de bureau n'est pas compté ; un dépassement réveille une conversation en sommeil | éditeur | S57 |
| 89 | F | Intercom états client | Quatre familles d'états : Soumis, En cours, Attente client, Résolu ; le client les voit sur un ticket partagé | éditeur | S58 |
| 90 | S | Contre-argument | Une petite équipe à faible volume peut se contenter d'une boîte partagée ; beaucoup achètent trop | blog | S59, S60 |

Auteurs distincts parmi les utilisateurs : au plus 3 (A1, A2, A3), un message de forum chacun.

## Ce qui revient

| thème | points | produits distincts | auteurs utilisateurs |
|---|---|---|---|
| Fusion définitive et bridée | 15-18, 42-45, 47, 82, 85 | 4 (Zendesk, Freshdesk, Front, Help Scout) | 0 |
| Pause du délai sur « attente client » | 4, 5, 10, 37, 38, 62, 87 | 4 (Zendesk partiel, Freshdesk, JSM, Intercom) | 1 |
| Heures ouvrées / calendrier / jours fériés | 2, 36, 63, 78, 88 | 5 | 0 |
| Notes internes distinctes, mention « @ » | 24, 26, 54, 72, 86 | 4 | 0 |
| Alerte ou escalade autour du dépassement | 8, 9, 39, 77, 80 | 4 | 0 |
| Enquête à la résolution | 29-31, 57-60, 74, 75 | 3 | 0 |
| Anti-collision entre agents | 55, 56, 84 | 2 | 0 |
| Plafond de charge, dépassable à la main | 22, 49, 50 | 2 | 0 |
| Lien ticket / problème de fond | 33-35, 46, 69-71 | 3 (liens seulement chez Freshdesk) | 1 |
| Réponses types avec variables | 27, 52, 67 | 3 | 1 |

Langue : anglais uniquement. Sources utilisateurs quasi absentes.

## À garder / à éviter (petit installateur solaire)

À garder :
- **Deux délais seulement (première réponse, résolution)**, en heures ouvrées avec jours fériés. Problème résolu : un appel du
  vendredi soir n'est pas « en retard » le samedi (2, 36, 63, 78).
- **Statut « attente » qui arrête l'horloge**, avec la liste des statuts concernés écrite noir sur blanc. Problème : le retard
  dû au client ou à la pièce fabricant n'est pas imputé à l'équipe (37, 38, 62, 87). Dire clairement quel délai s'arrête ou non (4, 5, 10).
- **Temps restant visible dans la liste, et un état « à risque » avant « dépassé »**. Problème : agir avant la faute (8, 20, 80).
- **Urgent obligatoirement rempli ou défaut posé**. Problème : un ticket sans priorité échappe au délai (3).
- **Note interne et réponse au client : deux gestes visuellement distincts** ; une note ne vaut pas réponse. Problème : fuite
  vers le client et délai faussement tenu (6, 24, 41, 72).
- **Lien « problème de fond » qui porte plusieurs tickets** (série d'onduleurs défaillante) ; résolution groupée avec un
  message commun. Problème : répéter le même travail (33, 34, 69). Prévoir le cas de la réouverture (35).
- **Doublons : avertir à la création, et fusion qui n'envoie rien au client**. Problème : deux techniciens pour la même panne ;
  message parasite (44).
- **Signal « quelqu'un d'autre est sur ce ticket »**, ou au minimum refus d'écraser un changement non vu (55, 56, 84).
- **Réponses types courtes avec variables (nom, n° de ticket)**. Problème : retaper les mêmes messages (52, 67).
- **Suivi client à peu d'états en mots simples, dont « nous attendons votre réponse »** (73, 89).
- **Satisfaction : une question à la résolution, envoi contrôlable, fréquence limitée**. Problème : savoir si la panne est
  vraiment réglée sans harceler (31, 57, 60, 74). Afficher pourquoi elle n'est pas partie (58, 75).

À éviter :
- Fusion irréversible sans aperçu : les produits étudiés ne savent pas défaire (15, 42, 82, 85). Problème : perte d'informations (17).
- Répartition automatique, plafonds de charge, compétences, files multiples : utiles pour de grandes équipes ; pour quelques
  techniciens, l'affectation à la main suffit probablement (jugement de la lane ; 19-22, 48-51).
- Enchaînement opaque de règles automatiques (79) et réglages conditionnés qui font échouer en silence (58, 75).
- Notification de mention qui disparaît au bout d'une minute (26).

## Contre-argument

- Contre le thème « il faut SLA, files et automatisations » : des guides disent qu'une petite équipe à faible volume peut se
  contenter d'une boîte partagée et qu'on achète souvent trop ; les SLA restent la principale raison de passer à un outil de
  tickets (90). Ces sources sont des blogs intéressés ; un chiffre d'économie cité par la synthèse n'est pas repris ici
  (source non identifiable).
- Contre le thème « la pause sur attente est la règle » : chez Zendesk, plusieurs délais ne se mettent jamais en pause (4).
- Contre-argument propre aux installateurs solaires : aucun trouvé (non cherché, hors question).

## Non couvert

- Page de suivi côté client : très partiel (32, 61, 73, 89). Rien sur le détail de ce que le client voit chez Freshdesk (recherche 12), ni
  sur une page publique sans compte, ni QR code.
- Catégories et champs de tri : rien de substantiel. Matrice impact / urgence de JSM : non trouvée (recherche 14).
- Ce que l'agent voit d'un SLA dépassé (couleur, icône) : non trouvé chez Freshdesk (8) ni JSM (13).
- Fonctionnement des « tracker tickets » Freshdesk et Intercom : non trouvé.
- Fusion de doublons chez JSM : non confirmé dans un sens ni dans l'autre (15).
- Zoho Desk : vues, fusion, portail, satisfaction non couverts. Help Scout et Front : satisfaction non couverte.
- Prix et offres : relevés seulement quand la recherche les mentionnait ; à vérifier.
- Avis d'utilisateurs, sites d'avis, autres langues : hors mission.

## Sources refusées

- `support.zendesk.com` : WebFetch de
  https://support.zendesk.com/hc/en-us/articles/5600997516058-About-SLA-policies-and-how-they-work — échec
  `getaddrinfo ENOTFOUND` (domaine hors réseau autorisé de la session). Aucun autre essai de page, sur aucun site.
