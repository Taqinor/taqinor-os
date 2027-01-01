# Notifications — tour 4 — lane N-fonctions (01/01/2027)

Sous-question : comment les outils décident-ils quoi notifier, à qui, par quel canal et quand ? Tour 4 : supervision
d'infrastructure, fiabilité du « document ouvert », routage des prospects, réglages du système d'exploitation, rappels
d'agenda, politiques d'admin et journal d'envoi, actions humaines contre imports.
Recherches web faites : 32 · Pages lues avec contenu : environ 44 · Pages ouvertes vides ou tronquées : 7 ·
Pages vues en résumé seulement : utilisées uniquement là où c'est marqué « (résumé) ».

Réserve de méthode : WebFetch rend la page à travers un petit modèle. Les citations sont les chaînes que l'outil a
données comme mot pour mot ; seules les pages Android et Safe Links sont revenues en texte intégral. À revérifier avant
toute citation publique.

## Sources ouvertes
Toutes en anglais, « non datée » sauf mention.
- https://prometheus.io/docs/alerting/latest/configuration/ — Alertmanager, configuration (lue jusqu'au caractère 100000)
- https://prometheus.io/docs/alerting/latest/alertmanager/ — Alertmanager, concepts
- https://prometheus.io/docs/practices/alerting/ — Prometheus, bonnes pratiques d'alerte
- https://www.zabbix.com/documentation/current/en/manual/config/triggers — Zabbix, déclencheurs
- https://www.zabbix.com/documentation/current/en/manual/config/triggers/trigger — Zabbix, configurer un déclencheur
- https://www.zabbix.com/documentation/current/en/manual/config/notifications/action/escalations — Zabbix, escalades
- https://assets.nagios.com/downloads/nagioscore/docs/nagioscore/4/en/flapping.html — Nagios, flapping
- https://assets.nagios.com/downloads/nagioscore/docs/nagioscore/4/en/notifications.html — Nagios, notifications
- https://docs.datadoghq.com/monitors/notify/ et /monitors/configuration/ et /monitors/downtimes/ — Datadog
- https://betterstack.com/docs/uptime/confirmation-and-recovery-period — Better Stack
- https://betterstack.com/docs/uptime/escalation-policies/ — Better Stack
- https://success.mixmax.com/en/articles/10395598-what-causes-open-tracking-false-positives-for-emails — Mixmax
- https://support.outreach.io/support/solutions/articles/159000425757 — Outreach
- https://help.dropbox.com/security/dropbox-docsend-atypical-source-visits — DocSend
- https://mailchimp.com/help/about-bot-activity/ — Mailchimp
- https://www.twilio.com/docs/sendgrid/for-developers/tracking-events/understanding-apple-mail-privacy-protection-and-open-events
- https://postmarkapp.com/support/article/1257-open-tracking-and-apple-mail — Postmark
- https://postmarkapp.com/support/article/how-long-are-inbound-and-outbound-messages-stored-in-activity — Postmark
- https://experienceleague.adobe.com/en/docs/marketo/using/product-docs/administration/email-setup/filtering-email-bot-activity
- https://hummingdeck.com/en/blog/why-your-deck-analytics-are-wrong — blog d'un vendeur (intérêt commercial)
- https://learn.microsoft.com/en-us/defender-office-365/safe-links-about — Microsoft Safe Links — 05/12/2026
- https://help.leadsquared.com/distribution-engine/ — LeadSquared
- https://www.leandata.com/round-robin-assignments/ — LeanData (page commerciale)
- https://www.chilipiper.com/salesforce-lead-routing — Chili Piper (page commerciale)
- https://help.close.com/docs/lead-assignment — Close
- https://www.destinationcrm.com/Articles/ReadArticle.aspx?ArticleID=177065 — article de presse spécialisée
- https://developer.android.com/develop/ui/views/notifications/channels — Android, canaux
- https://developer.android.com/develop/ui/views/notifications/notification-permission — Android, permission
- https://support.apple.com/en-ie/108781 — iPhone, notifications
- https://support.apple.com/guide/mac-help/use-focus-mchl999b7c1a/mac — macOS Focus (mince)
- https://support.microsoft.com/en-us/windows/notifications-and-do-not-disturb-in-windows-feeca47f-0baf-5680-16f0-8801db1a8466
- https://support.google.com/calendar/answer/37242?hl=en et developers.google.com/workspace/calendar/api/concepts/reminders
- https://support.microsoft.com/en-us/office/set-or-remove-reminders-7a992377-ca93-4ddd-a711-851ef3597925 — Outlook
- https://calendly.com/blog/guide-calendly-reminders — Calendly
- https://www.servicenow.com/docs/r/platform-administration/c_SubscriptionBasedNotifications.html — ServiceNow
- https://docs.customer.io/journeys/message-statuses/ — Customer.io
- https://www.twilio.com/docs/messaging/guides/debugging-tools — Twilio
- https://developer.box.com/guides/api-calls/suppress-notifications — Box
- https://jira.atlassian.com/browse/JRACLOUD-85228 — demande publique Jira
- https://forum.asana.com/t/snooze-email-notifications-while-importing-tasks-via-csv/50659 — forum Asana
- https://www.redmine.org/issues/22771 — demande Redmine

## Sources refusées
- https://knowledge.apollo.io/hc/en-us/articles/34263074322701-Email-Tracking-Overview — HTTP 403
- https://developer.salesforce.com/docs/atlas.en-us.api.meta/api/sforce_api_objects_agentwork.htm — HTTP 403
- https://help.followupboss.com/hc/en-us/articles/360014656193 — HTTP 403
- https://support.zendesk.com/hc/en-us/articles/4408828984346-About-the-standard-ticket-triggers — HTTP 403
- https://postmarkapp.com/support/article/how-long-is-message-data-retained — HTTP 404 (adresse devinée)
- https://docs.customer.io/journeys/deliveries-and-drafts/ — HTTP 404
- https://www.twilio.com/docs/messaging/guides/outbound-message-logs — HTTP 404
- Vides ou sans le passage utile : Apple HIG « managing notifications », UNNotificationInterruptionLevel, deux guides
  iPhone Focus (tronqués), Salesforce « email logs », wiki Uptime Kuma.

## Points de donnée
Rôle de l'auteur : « éditeur » = documentation ou page du produit lui-même.

| n° | axe | produit ou source | ce qui est dit (citation courte) | rôle | URL | date | lu |
|---|---|---|---|---|---|---|---|
| T4-F-01 | F | Alertmanager | Premier envoi retardé pour regrouper : « How long to wait before sending the first notification for a new group » (30s) | éditeur | prometheus…/configuration/ | non datée | page lue |
| T4-F-02 | F | Alertmanager | Rappel tant que ça dure : « How long to wait before repeating the last notification. » (défaut 4h) | éditeur | idem | non datée | page lue |
| T4-F-03 | F | Alertmanager | « Résolu » réglé par canal : « Whether to notify about resolved alerts. » (défaut non pour e-mail et Slack) | éditeur | idem | non datée | page lue |
| T4-F-04 | F | Alertmanager | Inhibition : « suppressing notifications for certain alerts if certain other alerts are already firing » | éditeur | …/alertmanager/ | non datée | page lue |
| T4-F-05 | F | Alertmanager | Silence daté : « simply mute alerts for a given time » | éditeur | idem | non datée | page lue |
| T4-F-06 | F | Prometheus | N'alerter que si l'on peut agir : « avoid having pages where there is nothing to do. » | éditeur | …/practices/alerting/ | non datée | page lue |
| T4-F-07 | F | Prometheus | « Allow for slack in alerting to accommodate small blips. » | éditeur | idem | non datée | page lue |
| T4-F-08 | F | Zabbix | Un événement à l'entrée en problème (Single) ou à chaque évaluation (Multiple), au choix | éditeur | …/triggers/trigger | non datée | page lue |
| T4-F-09 | F | Zabbix | Condition de retour distincte, « useful for trigger hysteresis » | éditeur | idem | non datée | page lue |
| T4-F-10 | F | Zabbix | Le « résolu » va aux seuls alertés : « sent to those who received at least one problem message » | éditeur | …/escalations | non datée | page lue |
| T4-F-11 | F | Nagios | « recoveries are only sent out if a notification was sent out for the original problem » | éditeur | …/notifications.html | non datée | page lue |
| T4-F-12 | F | Nagios | Oscillation détectée sur les 21 derniers contrôles : un message « flapping start », les autres sont tus | éditeur | …/flapping.html | non datée | page lue |
| T4-F-13 | F | Nagios | Hors période de contact, l'envoi est reporté à la prochaine période valide | éditeur | …/notifications.html | non datée | page lue |
| T4-F-14 | F | Datadog | Renotification optionnelle : « remind your team that a problem is not solved » | éditeur | …/monitors/notify/ | non datée | page lue |
| T4-F-15 | F | Datadog | Mise en pause : « silence all monitors' alerts and notifications, but do not prevent monitor states transitions » | éditeur | …/downtimes/ | non datée | page lue |
| T4-F-16 | F | Better Stack | « how long we wait after observing a failure before we start a new incident » | éditeur | …/confirmation-and-recovery-period | non datée | page lue |
| T4-F-17 | F | Better Stack | Rétablissement confirmé : « how long a monitor has to be up before » il est marqué rétabli | éditeur | idem | non datée | page lue |
| T4-F-18 | F | Better Stack | Escalade « continuing until the incident is acknowledged » ; répétitions bornées puis politique de repli | éditeur | …/escalation-policies/ | non datée | page lue |
| T4-F-19 | F | Safe Links | Le courrier entrant est analysé avant lecture : « URLs are scanned prior to message delivery » | éditeur | learn.microsoft.com/…/safe-links-about | 05/12/2026 | page lue |
| T4-F-20 | F | Outreach | L'ouverture sert « to determine trends at scale », pas à juger un message ; causes multiples listées | éditeur | support.outreach.io/…/159000425757 | non datée | page lue |
| T4-F-21 | F | Outreach | L'expéditeur est exclu : « opening messaging within Outreach will never generate an open notification » | éditeur | idem | non datée | page lue |
| T4-F-22 | F | Mixmax | Faux positifs reconnus : « Tools that scan emails for security or compliance might load images. » | éditeur | success.mixmax.com/…/10395598 | non datée | page lue |
| T4-F-23 | F | Mailchimp | Filtre actif par défaut qui masque sans effacer : « without removing it from your account » | éditeur | mailchimp.com/help/about-bot-activity/ | non datée | page lue |
| T4-F-24 | F | SendGrid | Chaque ouverture porte un drapeau : « believes the open has been triggered by Apple MPP activity » | éditeur | twilio.com/docs/sendgrid/… | non datée | page lue |
| T4-F-25 | F | Marketo | Choix par méthode : « log bot activity or filter bot activity » ; robot si deux actions en moins d'une seconde | éditeur | experienceleague.adobe.com/… | non datée | page lue |
| T4-F-26 | F | DocSend | Visite depuis un centre de données marquée d'un [?] : « atypical visits » ; rien de dit sur l'alerte | éditeur | help.dropbox.com/security/… | non datée | page lue |
| T4-F-27 | F | HummingDeck | Visite suspecte enregistrée sans alerte : « don't send you a notification », promue au premier geste humain | éditeur (vendeur) | hummingdeck.com/en/blog/… | non datée | page lue |
| T4-F-28 | F | Postmark | Apple Mail : « causes Postmark to detect false-positive opens » | éditeur | postmarkapp.com/…/1257 | non datée | page lue |
| T4-F-29 | F | LeadSquared | « An SLA sets a first response deadline on every record the rule assigns. » | éditeur | help.leadsquared.com/distribution-engine/ | non datée | page lue |
| T4-F-30 | F | LeadSquared | Dépassement : suivant, défaut ou responsable ; « passes the record to the next eligible user with a fresh timer » ; 3 essais par défaut | éditeur | idem | non datée | page lue |
| T4-F-31 | F | LeadSquared | La réponse attendue est un acte (activité, tâche, étape, champ), pas la lecture de l'alerte | éditeur | idem | non datée | page lue |
| T4-F-32 | F | Chili Piper | « they get a reminder, then the lead moves to the next rep » ; exemple à 15 min | éditeur (commercial) | chilipiper.com/salesforce-lead-routing | non datée | page lue |
| T4-F-33 | F | LeanData | Absence, horaires, plafond du jour sautés ; personne de libre : « can hold the record, escalate it, or send an alert » | éditeur (commercial) | leandata.com/round-robin-assignments/ | non datée | page lue |
| T4-F-34 | F | Close | Pas de réattribution seule : « Close won't automatically reassign the Lead for you. » | éditeur | help.close.com/docs/lead-assignment | non datée | page lue |
| T4-F-35 | F | DestinationCRM | « Everyone gets the email » « is an incomplete answer » : un responsable nommé ou une file tenue | presse | destinationcrm.com/…177065 | non datée | page lue |
| T4-F-36 | F | Follow Up Boss | Premier qui prend, par push seul, 30 min au plus puis repli | éditeur | help.followupboss.com/…/360014656193 | non datée | résumé |
| T4-F-37 | S | Android | « After you create a notification channel, you can't change the notification behaviors. » | éditeur | developer.android.com/…/channels | non datée | page lue |
| T4-F-38 | F | Android 13+ | Installation neuve : « notifications are off by default » | éditeur | …/notification-permission | non datée | page lue |
| T4-F-39 | S | Android | « Users can see the number of daily notifications that your app sends » | éditeur | idem | non datée | page lue |
| T4-F-40 | F | Windows | Ne pas déranger : seuls alarmes, rappels et applis choisies s'affichent, le reste va au centre | éditeur | support.microsoft.com/…feeca47f | non datée | page lue |
| T4-F-41 | F | iPhone | Les alertes critiques passent : « even if your iPhone is muted or you've set up a Focus » | éditeur | support.apple.com/en-ie/108781 | non datée | page lue |
| T4-F-42 | F | Google Agenda | Défaut par agenda : « these defaults apply to all events within that calendar », remplaçable par événement | éditeur | developers.google.com/…/reminders | non datée | page lue |
| T4-F-43 | S | Google Agenda | Réglage séparé des journées entières : « All-day event notifications » ; agenda du jour au matin | éditeur | support.google.com/…37242 + API | non datée | page lue |
| T4-F-44 | F | Calendly | « at least two reminder messages (e.g., 24 hours and 30 minutes) » ; rappel aussi à l'hôte | éditeur (blog) | calendly.com/blog/guide-calendly-reminders | non datée | page lue |
| T4-F-45 | F | ServiceNow | « make subscription-based notifications mandatory so users cannot unsubscribe to them » | éditeur | servicenow.com/docs/… | non datée | page lue |
| T4-F-46 | F | Customer.io | Non envoyé avec motif : « unsubscribed, reached their message limit, or was deleted » ; hors horaires aussi | éditeur | docs.customer.io/journeys/message-statuses/ | non datée | page lue |
| T4-F-47 | F | Customer.io | Adresse en échec définitif ou plainte : statut « Suppressed », plus d'envoi | éditeur | idem | non datée | page lue |
| T4-F-48 | F | Postmark | Journal borné : « events (e.g. delivery, click, open), and metadata for all messages for 45 days » | éditeur | postmarkapp.com/…/how-long-are… | non datée | page lue |
| T4-F-49 | F | Twilio | Journal d'erreurs : « the error code, the impacted Twilio product, and the timestamp » | éditeur | twilio.com/docs/…/debugging-tools | non datée | page lue |
| T4-F-50 | F | Box | Appel d'API en masse muet (« box-notifications: off ») ; les actions restent au flux et à l'audit | éditeur | developer.box.com/… | non datée | page lue |
| T4-F-51 | F | Jira | Bulk : « we can only suppress Email notifications », les alertes d'appli partent quand même | utilisateur (demande) | jira.atlassian.com/browse/JRACLOUD-85228 | non datée | page lue |
| T4-F-52 | F | Asana | Import CSV de tâches déjà assignées : l'équipe recevrait 50 à 100 e-mails ; pas d'option | utilisateur (forum) | forum.asana.com/t/…/50659 | non datée | page lue |
| T4-F-53 | F | Redmine | Case « notifier » à l'import ; le correctif proposé la met à non : « 'mail_notification' => '0' » | développeur | redmine.org/issues/22771 | non datée | page lue |
| T4-F-54 | F | Zendesk | Le déclencheur standard exclut l'auteur : « Assignee Is not (current user) » | éditeur | support.zendesk.com (recherche) | non datée | résumé |

## À garder / à éviter (produits regardés de près)
Supervision (Alertmanager, Zabbix, Nagios, Datadog, Better Stack)
- À garder : attendre que la condition tienne avant d'alerter. Problème résolu : le sursaut qui se corrige seul.
- À garder : « résolu » aux seuls alertés. Problème résolu : ne pas savoir si l'on doit encore agir, sans bruit pour
  les autres.
- À garder : une cause racine fait taire ses conséquences. Problème résolu : dix alertes pour une seule panne.
- À garder : la pause tait l'envoi sans masquer l'état. Problème résolu : couper le bruit sans perdre le suivi.
- À éviter : un événement à chaque évaluation (mode « Multiple » de Zabbix) pour un état qui dure. Problème : le même
  fait répété (cas du stock bas).
Document ouvert (Mailchimp, SendGrid, Marketo, DocSend, Outreach)
- À garder : marquer l'ouverture douteuse, la conserver, ne pas alerter dessus. Problème résolu : fausse joie et appel
  au mauvais moment, sans perdre la trace.
- À garder : exclure les ouvertures de l'équipe elle-même. Problème résolu : s'alerter de son propre clic.
- À éviter : traiter une ouverture comme un fait (aucun des éditeurs lus ne la dit fiable). Problème : décisions
  commerciales sur un robot.
Routage des prospects (LeadSquared, Chili Piper, LeanData)
- À garder : un propriétaire nommé, un délai, un rappel au propriétaire, puis réattribution ; le délai s'arrête sur un
  acte. Problème résolu : prospect « notifié » mais jamais appelé.
- À garder : sauter les absents et prévoir le cas « personne de libre ». Problème résolu : prospect envoyé dans le vide.
- À éviter : « tout le monde reçoit » sans responsable ni file tenue. Problème : personne ne s'en charge.
Système d'exploitation (Android, iOS, Windows)
- À garder : supposer que le téléphone peut retenir ou couper l'alerte ; la cloche reste la trace. Problème résolu :
  croire prévenu quelqu'un qui n'a rien vu.
- À éviter : compter sur un niveau « critique » pour l'urgent d'un ERP (chez Apple, réservé aux applis prises en charge).
Rappels d'agenda (Google, Calendly)
- À garder : un délai par défaut, modifiable par événement ; réglage à part pour la journée entière. Problème résolu :
  rappel trop tôt, trop tard ou à minuit.
- À éviter : deux mécanismes de rappel sur le même rendez-vous (Calendly, réglage du type et « Workflows », double
  e-mail : vu en résumé seulement).
Journal et politiques (Customer.io, Postmark, Twilio, ServiceNow)
- À garder : chaque envoi non fait a un motif lisible. Problème résolu : « pourquoi je n'ai rien reçu ? ».
- À éviter : un journal purgé sans que l'admin le sache (45 jours chez Postmark, durée annoncée et réglable).
Imports et actions en masse (Box, Redmine, Jira, Asana)
- À garder : import silencieux par défaut, trace conservée dans l'historique. Problème résolu : 50 à 100 courriels d'un
  coup.
- À éviter : couper l'e-mail mais laisser partir cloche et push (Jira). Problème : le bruit change de canal.

## Ce qui revient le plus
- Attendre ou regrouper avant d'envoyer (anti-rebond) : Alertmanager, Nagios, Better Stack, Prometheus, Zabbix —
  5 éditeurs, anglais.
- L'ouverture d'un e-mail ou d'un document n'est pas fiable : Outreach, Mixmax, Mailchimp, SendGrid, Marketo, DocSend,
  Postmark, HummingDeck — 8 sources.
- Délai de première réponse puis réattribution : LeadSquared, Chili Piper, LeanData, Follow Up Boss (résumé).
- Taire les actions en masse : Box, Redmine, Jira, Asana — 2 demandes d'utilisateurs (anecdote) et 2 fonctions.
- Le « résolu » suit l'alerte : Nagios, Zabbix, Datadog, Alertmanager — 4 éditeurs.

## Contre-argument
- Sur le « résolu » : Alertmanager le laisse éteint par défaut pour l'e-mail et Slack (T4-F-03). Un message de fin
  n'est donc pas toujours jugé utile ; le canal décide.
- Sur la réattribution automatique : Close ne réattribue pas seul (T4-F-34). La page lue ne dit pas pourquoi.
- Sur le filtrage des robots : Marketo prévient que le filtre fait baisser les ouvertures et propose de marquer sans
  retirer (T4-F-25) ; masquer n'est pas la seule voie.

## Zones minces
- Apple (niveaux d'interruption, résumé programmé, Focus) : pages développeur vides pour l'outil ; rien de solide sur
  « time sensitive » pour iOS actuel.
- Aucun délai de rappel PAR DÉFAUT chiffré lu pour Google, Outlook ou Doctolib (aide Doctolib pro non trouvée).
- Journal e-mail Salesforce (30 jours, vu en résumé), Notification Builder, Freshdesk, Asana admin : résumés seulement.
- Alerte de prospect Facebook Lead Ads et étude « 5 minutes » : source première non lue, ne rien en tirer.
- Uptime Kuma (essais avant alerte, renvoi toutes les X fois) : résumé seulement.
- Aucune voix d'utilisateur sur le « résolu » ni sur l'anti-rebond dans une petite équipe.

## Thèmes neufs par rapport au registre
- N1 (F) Ne prévenir que si la condition tient : durée de confirmation à l'entrée et à la sortie, oscillation détectée
  et résumée en un seul message (T4-F-07, 12, 16, 17). Pour l'ERP : stock qui passe et repasse le seuil.
- N2 (F) Message « résolu » envoyé aux seuls destinataires de l'alerte, activable par canal (T4-F-03, 10, 11).
- N3 (F) Une cause racine fait taire les alertes qui en découlent (T4-F-04).
- N4 (F) Journal des décisions d'envoi : ce qui n'a PAS été envoyé porte un motif (désabonné, plafond, hors horaires,
  adresse morte), avec une durée de conservation (T4-F-46 à 49).
- N5 (F) Rappels avant un événement daté : délai par défaut modifiable par événement, journée entière à part, souvent
  deux rappels, l'hôte aussi (T4-F-42 à 44).

### Précisions de thèmes connus
- V10 : marquer au lieu d'effacer, pas d'alerte sur visite suspecte, promotion au premier geste humain, exclusion de
  l'expéditeur, deux actions en moins d'une seconde (T4-F-19 à 28).
- F9, F17 : rappel au propriétaire puis réattribution, essais bornés, repli ; arrêt sur un acte (T4-F-18, 29 à 32).
- F18 : sauter absents, hors horaires et plafonnés ; cas « personne de libre » (T4-F-33).
- F1, V12 : propriétaire nommé ou file tenue ; premier qui prend (T4-F-35, 36).
- F19, V16 : import muet par défaut, drapeau d'API, couvrir tous les canaux (T4-F-50 à 53).
- F14, F16 : rappel périodique réglable tant que l'état dure (T4-F-02, 14).
- F5, F2 : silence daté ; report à la prochaine période valide (T4-F-05, 13, 15).
- F20, S4, S14 : canaux Android figés après création, permission coupée à l'installation, Ne pas déranger (T4-F-37 à 41).
  Les canaux Android ne concernent qu'une application native.
- F21 : notification obligatoire imposée par l'admin (T4-F-45).
- F7 : un événement à l'entrée contre un à chaque évaluation (T4-F-08).
- S2, S9 : n'alerter que si une action existe (T4-F-06).
- F11 : adresse en échec définitif retirée des envois (T4-F-47).

Comptage : 5 thèmes neufs · 20 thèmes connus retrouvés
