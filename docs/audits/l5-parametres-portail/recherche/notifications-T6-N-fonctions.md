# Notifications — tour 6 — lane N-fonctions (01/01/2027)

Sous-question : comment les outils décident-ils quoi notifier, à qui, par quel canal et quand (lieux non encore visités) ?
Recherches web faites : 37 (budget 40) · Pages lues : 38 · Refusées : 7 · Pages ouvertes sans contenu utile : 4
Pages vues en résumé seulement : non comptées une à une ; seules celles marquées « (résumé) » sont citées.

Réserve de preuve : l'outil de lecture rend chaque page à travers un petit modèle. Les citations sont celles qu'il
a rendues entre guillemets ; elles n'ont pas été revérifiées sur la page brute. Dates : « nd » = non datée.

## Sources ouvertes (URL — titre — date — langue)

Toutes en anglais sauf mention « fr ».
- https://support.google.com/mail/answer/186543?hl=en — Gmail, marqueurs d'importance — nd
- https://support.google.com/mail/answer/1075549?hl=en&co=GENIE.Platform%3DAndroid — Gmail Android, notifications — nd
- https://support.microsoft.com/en-us/office/focused-inbox-for-outlook-f445ad7f-02f4-4294-a82e-71d8964e3978 — Outlook — nd
- https://www.hey.com/features/the-screener/ — HEY Screener — nd
- https://www.hey.com/features/notifications — HEY notifications — nd
- https://support.readdle.com/spark/getting-started/customize-notifications — Spark — nd
- https://faq.whatsapp.com/694350718331007 — WhatsApp, mise en sourdine — nd
- https://faq.whatsapp.com/en/general/26000017 — WhatsApp, mentions — nd
- https://telegram.org/blog/silent-messages-slow-mode — Telegram, envoi silencieux — nd
- https://telegram.org/faq — Telegram FAQ (100 000 premiers caractères sur 133 528) — nd
- https://support.google.com/chat/answer/7655718?hl=en — Google Chat — nd
- https://zulip.com/help/follow-a-topic — Zulip, suivre un sujet — nd
- https://zulip.com/help/dm-mention-alert-notifications — Zulip, mentions — nd
- https://zulip.com/help/email-notifications — Zulip, e-mail — nd
- https://zulip.com/help/mobile-notifications — Zulip, mobile — nd
- https://docs.mattermost.com/end-user-guide/preferences/manage-your-notifications.html — Mattermost — nd
- https://docs.mattermost.com/end-user-guide/preferences/troubleshoot-notifications.html — Mattermost, dépannage — nd
- https://support.freshdesk.com/support/solutions/articles/37626-understanding-sla-policies — Freshdesk SLA — nd
- https://help.zoho.com/portal/en/kb/desk/for-administrators/help-desk-automation/articles/creating-and-using-slas — Zoho Desk — nd
- https://www.servicenow.com/docs/r/QykF2iRSIs6VXztArCSo3w/51ukburjOhboUBChIEhkYQ — ServiceNow, SLA notifications — nd
- https://www.servicenow.com/docs/r/platform-administration/multilingual-email-notifications.html — ServiceNow, langues — nd
- https://support.atlassian.com/jira/kb/how-to-configure-notifications-for-breached-slas-in-jira-service-management/ — nd
- https://support.atlassian.com/jira/kb/customer-notification-doesnt-match-the-configured-content/ — Jira SM, langue — nd
- https://docs.helpscout.com/article/696-notifications — Help Scout — nd
- https://docs.helpscout.com/article/1176-mobile-notifications — Help Scout mobile — nd
- https://www.pennylane.com/fr/blog/produit/centre-notifications-dirigeants — Pennylane — 26/04/2022 — fr
- https://docs.stripe.com/dashboard/basics — Stripe Dashboard — nd
- https://help.shopify.com/en/manual/fulfillment/setup/notifications/staff-notifications — Shopify — nd
- https://wise.com/help/articles/2952327/how-do-i-manage-my-notifications — Wise — nd
- https://www.airbnb.com/help/article/14 — Airbnb — nd
- https://firebase.google.com/docs/cloud-messaging/customize-messages/setting-message-lifespan — FCM — nd
- https://developer.android.com/training/wearables/notifications — Wear OS — nd
- https://developer.android.com/training/wearables/notifications/bridger — Wear OS, relais — nd
- https://www.mangoapps.com/help/platform_notifications_faq — MangoApps (100 000 premiers sur 101 732 caractères) — nd
- https://help.servicetitan.com/construction/docs/what-steps-should-i-take-to-ensure-my-technicians-receive-job-notifications.md — nd
- https://meta.discourse.org/t/dont-notify-me-for-my-own-actions-please/301401 — forum — 10/2023 à 01/2026
- https://feedback.clickup.com/feature-requests/p/exclude-notifications-for-your-own-actions — demandes — 2020 à 03/2026
- https://help.nextcloud.com/t/dont-notify-me-about-my-own-actions/240739 — forum — 21/02/2026

Sans contenu utile (ne fondent rien) : Apple HIG « managing-notifications » (titre seul), faq.whatsapp.com/539178204879377
(mauvais article), help.sellsy.com/fr (aucun article sur le sujet), support.payfit.com article 62553 (vide).

## Sources refusées (URL — erreur)
- https://support.discord.com/hc/en-us/articles/215253258-Notifications-Settings-101 — HTTP 403
- https://support.signal.org/hc/en-us/articles/360007320291-Notifications — HTTP 403
- https://support-fr.qonto.com/hc/en-us/articles/23947691606801 — HTTP 403
- https://community.oracle.com/netsuite/english/discussion/4253196/getting-alerts-on-custom-records-to-respect-permissions — 503
- https://www.drupal.org/node/3600743 — HTTP 429
- https://supportcenter.everbridge.com/hc/en-us/articles/19141852446363 — renvoi vers une page d'accès (connexion), non suivi
- https://www.dailybot.com/help/troubleshooting/messages/wrong-time/ — HTTP 403

## Points de donnée

Toutes « page lue » sauf mention « résumé ». Rôle de l'auteur : « éditeur » pour la documentation.

### (1) Messageries qui classent le courrier

| n° | axe | source | ce qui est dit | rôle | URL (voir liste) | date |
|---|---|---|---|---|---|---|
| T6-F-01 | F | Gmail | Importance déduite de « several signals to decide which messages to automatically mark as important » | éditeur | answer/186543 | nd |
| T6-F-02 | F,S | Gmail | On corrige sur l'élément (« click the importance marker ») ; on peut couper la prédiction (« No markers ») | éditeur | idem | nd |
| T6-F-03 | F,S | Gmail Android | Trois niveaux : tout, haute priorité, rien ; la haute priorité « overrides your notification settings for other labels » | éditeur | answer/1075549 | nd |
| T6-F-04 | F,S | Outlook | Deux onglets ; déplacement avec option « Always move » pour la suite de cet expéditeur | éditeur | Focused Inbox | nd |
| T6-F-05 | F | HEY | « The first time someone emails you, you get to decide if you want to hear from them again. » | éditeur | the-screener | nd |
| T6-F-06 | F,S | HEY | « HEY push notifications are off by default. » ; on allume « for specific contacts or threads » | éditeur | features/notifications | nd |
| T6-F-07 | F,S | Spark | « Smart » « mutes strangers and automated emails » ; choix par compte : All, Smart, aucun | éditeur | readdle | nd |
| T6-F-08 | F | Superhuman | Onglets séparés et notifications VIP seules sur iPhone (résumé, ne fonde rien) | éditeur | help.superhuman.com | nd |

À garder : le niveau « important seulement » en un choix (problème : régler 124 types) ; la correction depuis
l'élément avec « toujours » (problème : le mauvais classement revient). À éviter : un tri appris que la personne
ne peut ni expliquer ni couper (Gmail offre au moins la coupure).

### (2) Messageries instantanées : sourdine et exceptions

| n° | axe | source | ce qui est dit | rôle | URL | date |
|---|---|---|---|---|---|---|
| T6-F-09 | S | WhatsApp | Sourdine : « You can choose 8 hours, 1 week, or Always. » | éditeur | 694350718331007 | nd |
| T6-F-10 | F | WhatsApp | « Mentioning or tagging someone in a group will override any mute notifications » sauf si @all coupé | éditeur | 26000017 | nd |
| T6-F-11 | F | Telegram | « Mute the group to get notifications only when people mention you or reply to your messages. » | éditeur | telegram.org/faq | nd |
| T6-F-12 | F | Telegram | Message épinglé : « All members will get a notification — even if they muted ordinary messages » | éditeur | idem | nd |
| T6-F-13 | F,S | Telegram | L'expéditeur choisit l'envoi silencieux : « their phone won't make a sound » | éditeur | silent-messages | nd |
| T6-F-14 | F | Zulip | Suivi automatique des sujets où l'on participe ; « Mentions will not cause you to automatically follow topics you have explicitly muted. » | éditeur | follow-a-topic | nd |
| T6-F-15 | F | Zulip | Mentions de masse réglées à part ; supprimées par défaut dans les canaux en sourdine | éditeur | dm-mention | nd |
| T6-F-16 | F | Zulip | E-mail seulement « for messages sent when you were not active » ; annulé si lu avant le délai | éditeur | email-notifications | nd |
| T6-F-17 | S | Zulip | Option pour retirer le contenu, les noms de canaux et de personnes des e-mails | éditeur | idem | nd |
| T6-F-18 | F,S | Google Chat | Par espace : All, Main conversations, For you, None | éditeur | answer/7655718 | nd |
| T6-F-19 | F | Google Chat | « Notifications appear on the devices you used most recently. » ; inactif après 30 secondes, le téléphone sonne | éditeur | idem | nd |
| T6-F-20 | F | Mattermost | E-mail envoyé « as soon as you're away from Mattermost for 5 minutes » | éditeur | manage | nd |
| T6-F-21 | F,S | Mattermost | Notification d'essai : un message du robot confirme que « notifications are working » | éditeur | troubleshoot | nd |

À garder : une sourdine bornée dans le temps avec exception « on me nomme » (problème : couper un fil bavard
sans rater ce qui est pour soi). À éviter : une annonce qui traverse toutes les sourdines sans limite d'usage.

### (3) Outils de service avec délais (SLA)

| n° | axe | source | ce qui est dit | rôle | URL | date |
|---|---|---|---|---|---|---|
| T6-F-22 | F | ServiceNow | 50 % : assigné et référent de l'équipement ; 75 % et dépassement : assigné et son responsable | éditeur | SLA notifications | nd |
| T6-F-23 | F | Freshdesk | Rappel à « the agent assigned to the ticket » et autres choisis, de « 5 minutes to 4 hours » avant | éditeur | 37626 | nd |
| T6-F-24 | F | Freshdesk | Escalade aux destinataires choisis (« managers, team lead »), de 5 minutes à 1 mois après | éditeur | idem | nd |
| T6-F-25 | F | Zoho Desk | « before, on, or after » l'échéance ; deux niveaux en réponse, quatre en résolution ; réaffectation possible | éditeur | creating-slas | nd |
| T6-F-26 | F | Jira SM (Data Center) | Sans alerte native dans cet article : filtre enregistré puis abonnement à fréquence égale à la fenêtre | éditeur | breached-slas | nd |
| T6-F-27 | F | Help Scout | Les mentions et fils suivis apparaissent au centre « regardless of your notification settings » | éditeur | 696 | nd |
| T6-F-28 | F | Help Scout | Les préférences se règlent par boîte ; un administrateur peut modifier celles d'un utilisateur | éditeur | idem | nd |

À garder : le rappel avant échéance à l'assigné seul, le responsable seulement ensuite (problème : ne pas
inquiéter le chef pour ce qui va être fait). À éviter : l'alerte de dépassement bricolée par abonnement à un filtre.

### (4) Outils français et européens pour PME

| n° | axe | source | ce qui est dit | rôle | URL | date |
|---|---|---|---|---|---|---|
| T6-F-29 | F | Pennylane | Mention : notification immédiate, puis « un récapitulatif par mail des conversations dans lesquelles elles ont été mentionnées la veille » | éditeur | blog | 26/04/2022 |

À garder : deux vitesses pour le même fait (immédiat dans l'outil, récapitulatif le lendemain). À éviter : rien
d'établi. Lucca, PayFit, Qonto, Sellsy, Axonaut, Agicap, Alan, Swile, Doctolib Pro : aucune page utile lue.

### (5) Détails entre appareils et entre personnes

| n° | axe | source | ce qui est dit | rôle | URL | date |
|---|---|---|---|---|---|---|
| T6-F-30 | F,S | forum Discourse | Reçoit une notification « from » un autre pour son propre geste (fusion de fils) ; « still happening » en 2024 | modérateur | 301401 | 10/2023-08/2024 |
| T6-F-31 | F,S | idem | « It would be very nice polish to have this not occur!! » ; l'équipe dit ne pas reproduire | modérateur | idem | 29/01/2026 |
| T6-F-32 | F | ClickUp | « I want to be sure every notification has reasonable value. » (exclure ses propres gestes) | utilisateur | demande | 21/06/2023 |
| T6-F-33 | F | ClickUp | « excludes notifications for your own actions only » | utilisateur | idem | 12/05/2025 |
| T6-F-34 | F | ClickUp | Quand un administrateur règle ou teste, « no notifications should go out » | utilisateur | idem | 17/07/2023 |
| T6-F-35 | F | ClickUp | Demande de réglage distinct pour le robot d'automatisation, selon qui a déclenché | utilisateur | idem | 07/2023 |
| T6-F-36 | F | Nextcloud | « I get notified about my own actions, which I think is silly. » | utilisateur | 240739 | 21/02/2026 |
| T6-F-37 | F | ServiceNow | Langue préférée du destinataire « honoured when the property is set to true » | éditeur | multilingual | nd |
| T6-F-38 | F | ServiceNow | Un groupe avec adresse e-mail unique reçoit une seule langue : les préférences sont ignorées | éditeur | idem | nd |
| T6-F-39 | F | Jira SM | Repli sur la langue du projet quand la préférence ou la traduction manque | éditeur | KB langue | nd |
| T6-F-40 | F | Shopify | Les litiges vont « to staff members only » et exigent la permission « Disputes > Manage » | éditeur | staff-notifications | nd |
| T6-F-41 | F | Shopify | À l'inverse, le résumé de commande arrive quelles que soient les permissions de commandes ou de lieu | éditeur | idem | nd |
| T6-F-42 | F | Shopify | Filtre par point de vente ; un destinataire se désactive temporairement sans être supprimé | éditeur | idem | nd |
| T6-F-43 | F | MangoApps | « move to Dismissed after 30 days, read or unread » ; demandes d'action et mentions non lues : 90 jours | éditeur | FAQ | nd |
| T6-F-44 | F | MangoApps | Export du journal limité aux « newest 2,000 rows » ; le fichier le dit quand il y en a plus | éditeur | idem | nd |
| T6-F-45 | F | Chargebee, Mighty Networks | Résumé à l'heure du site pour l'un, à l'heure locale du membre pour l'autre (résumé) | éditeur | recherche | nd |

À garder : exclure l'auteur (problème : bruit pur) ; langue du destinataire avec repli visible ; destinataire
filtré par le droit de voir l'objet. À éviter : un résumé qui contourne les permissions (T6-F-41).

### (6) Réseau faible, terrain, montre, poste partagé

| n° | axe | source | ce qui est dit | rôle | URL | date |
|---|---|---|---|---|---|---|
| T6-F-46 | F | FCM | Appareil hors ligne : « the message is stored until a connection is established » ; durée maximale 28 jours | éditeur | lifespan | nd |
| T6-F-47 | F | FCM | Même clé de regroupement : « the old message is discarded and then new message takes its place » | éditeur | idem | nd |
| T6-F-48 | F | FCM | Durée nulle : « messages that can't be delivered immediately are discarded » | éditeur | idem | nd |
| T6-F-49 | F | Wear OS | Les notifications du téléphone sont relayées à la montre par défaut ; risque de doublons avec une appli montre | éditeur | wearables | nd |
| T6-F-50 | F | Wear OS | Effacement synchronisé par identifiant ; ne remplace pas la synchronisation du « lu », rien hors connexion | éditeur | bridger | nd |
| T6-F-51 | F | ServiceTitan | Alerte « Technician Next Job » par SMS, « Trigger Before (minutes) » avant le début prévu | éditeur | tech notifications | nd |
| T6-F-52 | F | forums de développeurs | Jeton push non supprimé à la déconnexion : l'utilisateur suivant reçoit les messages du précédent (résumé) | développeur | recherche | nd |

À garder : une durée de vie par type de push et une clé de remplacement (problème : au retour du réseau, une
rafale périmée) ; SMS programmé avant l'intervention (problème : technicien sans données). À éviter : compter sur
le push comme file d'attente (il jette sans le dire). Aucun « SMS si le push n'est pas lu au bout de N minutes »
trouvé dans un produit de terrain.

### (7) Alertes de compte contre alertes d'activité

| n° | axe | source | ce qui est dit | rôle | URL | date |
|---|---|---|---|---|---|---|
| T6-F-53 | F | Wise | « you cannot turn off notifications for these service messages » (conditions, conformité, virements) | éditeur | 2952327 | nd |
| T6-F-54 | F,S | Airbnb | Non désactivables : « Reservations », « Account activity », « Security and privacy notices », entre autres | éditeur | article/14 | nd |
| T6-F-55 | S | Airbnb | Deux familles seulement au premier niveau : « Account » et « Offers and updates » | éditeur | idem | nd |
| T6-F-56 | S,B | Stripe | L'accueil « surfaces important notifications, like unresolved disputes or identity verifications » | éditeur | basics | nd |

À garder : un socle court non désactivable, écrit en clair (problème : couper par mégarde la sécurité) ; les
affaires graves non résolues restent sur l'accueil, pas seulement dans la cloche. À éviter : un socle qui grossit
jusqu'à rendre les interrupteurs vides de sens.

## Ce qui revient le plus

- Ne pas me notifier mes propres gestes : 3 fils (Discourse, ClickUp, Nextcloud), au moins 6 auteurs distincts,
  anglais. Autres fils vus en résumé seulement (Asana, Confluence, Mozilla).
- Sourdine avec exception « mention ou réponse » : WhatsApp, Telegram, Zulip, Google Chat (documentation).
- Présence : ne pas doubler par e-mail ou sur le téléphone quand la personne est active : Zulip, Mattermost,
  Google Chat.
- Délais : rappel à l'assigné avant, responsable au dépassement : ServiceNow, Freshdesk, Zoho Desk.
- Socle non désactivable : Wise, Airbnb.

## Contre-argument

Des utilisateurs veulent être notifiés de leurs propres gestes, comme trace ou pour alimenter un autre système.
GitHub en a fait une option (https://github.blog/2016-06-30-email-updates-about-your-own-activity, 30/06/2016,
résumé) et des fils Jira le demandent (résumé). La page ClickUp montre aussi que des automatisations déclenchées
par soi sont jugées différemment. Conséquence prudente : exclure l'auteur par défaut, garder les résultats d'une
tâche automatique qu'il a lancée. Ce contre-argument ne repose que sur des résumés.

## Zones minces
- Outils français : seule Pennylane a donné une page utile (2022, billet et non aide).
- Discord et Signal refusés ; Mattermost : le tableau de déclenchement est une image.
- Fuseaux horaires et poste partagé : résumés seulement.
- Langue : rien lu sur une messagerie d'équipe ; aucun cas français / arabe.
- Droits d'accès du destinataire : une seule page lue (Shopify).
- Export par une personne de ses propres notifications : rien trouvé.

## Thèmes neufs par rapport au registre

- N1 (F) Ne pas notifier à une personne son propre geste, par défaut ; cas à part : automatisation qu'elle a lancée
  (T6-F-30 à 36). V16 distingue personne et automatisation, pas « moi ».
- N2 (F) La notification part dans la langue du destinataire, pas de l'auteur, avec un repli défini ; un envoi à
  une adresse de groupe perd ce choix (T6-F-37 à 39).
- N3 (F) Le droit de voir l'objet borne les destinataires, y compris dans les résumés ; un résumé peut sinon
  contourner les permissions (T6-F-40, 41). Preuve mince : un seul produit.

### Précisions de thèmes connus
- F1 : suivi automatique par participation ; une sourdine explicite bat la mention (T6-F-14) ; portée par lieu (42).
- F2 : l'heure du résumé peut être celle du site ou celle de la personne (45).
- F3 : envoi à l'appareil utilisé le plus récemment (19) ; e-mail annulé si lu avant le délai (16).
- F4 / S4 : niveau unique « important seulement », deux familles (03, 07, 18, 55).
- F6 : push éteint par défaut, allumé par contact ou fil (06).
- F9 / F17 / F27 : paliers 50 / 75 / dépassement ; assigné d'abord, responsable ensuite (22 à 26).
- F10 : la mention traverse la sourdine (10, 11).
- S12 : contenu, noms de canaux et de personnes retirables des e-mails (17).
- F16 : corriger depuis l'élément avec « toujours » (02, 04).
- F19 : se taire aussi pendant le paramétrage ou les essais d'un administrateur (34).
- F21 : socle non désactivable posé par le produit (53, 54).
- F32 : l'expéditeur choisit l'envoi silencieux (13).
- S13 / F7 : durée de vie et clé de remplacement d'un push ; effacement montre-téléphone (46 à 50).
- V4 : FCM jette les messages expirés sans prévenir l'utilisateur (48).
- V14 : un administrateur modifie les préférences d'une personne (28).
- V18 : message d'essai envoyé par le robot (21).
- V20 : jeton push à détacher à la déconnexion (52, résumé).
- V22 : 30 jours, 90 pour les actions et mentions non lues ; export borné et annoncé (43, 44).

Comptage : 3 thèmes neufs · 22 thèmes connus retrouvés
