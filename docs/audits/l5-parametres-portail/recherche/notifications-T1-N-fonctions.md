# Notifications — tour 1 — lane N-fonctions (01/01/2027)
Sous-question : comment les meilleurs outils de travail décident-ils quoi notifier, à qui, par quel canal et quand
(boîte de réception, regroupement, résumé, silence, rappel, préférences par personne et par type) ?

Recherches web faites : 23 · Pages lues : 35 · Pages vues en résumé seulement : non comptées (résultats de recherche,
aucune ne fonde un point ci-dessous)

Réserve de méthode : l'outil de lecture rend chaque page via un petit modèle. Les citations sont les passages qu'il a
rendus entre guillemets ; elles n'ont pas été recomparées au HTML brut. À revérifier avant de citer au fondateur.

Choix des 4 produits étudiés en profondeur :
- GitHub : gros volume d'événements, notion de « raison » de chaque notification.
- Linear : boîte de réception conçue comme surface de travail, onglet prioritaire récent.
- Slack : routage bureau/mobile et silence ; refonte des préférences documentée par l'éditeur.
- Basecamp : parti pris de calme (heures de travail, rattrapage, « remonter plus tard »).
Survolés : Teams, Notion, Asana (forum seulement), HubSpot, Pipedrive, Odoo, ServiceTitan, Jobber, Zoho (un fil).

## Sources ouvertes
- https://linear.app/docs/notifications — Notifications — non datée — en
- https://linear.app/docs/inbox — Inbox — non datée — en
- https://linear.app/changelog — Changelog (entrées jusqu'au 05/11/2026) — en
- https://linear.app/changelog/2026-09-03-priority-inbox — Priority inbox — 03/09/2026 — en
- https://linear.app/mobile.md — Mobile — non datée — en
- https://docs.github.com/en/subscriptions-and-notifications/concepts/about-notifications — non datée — en
- https://docs.github.com/en/subscriptions-and-notifications/reference/inbox-filters — non datée — en
- https://docs.github.com/en/subscriptions-and-notifications/how-tos/viewing-and-triaging-notifications/managing-notifications-from-your-inbox — non datée — en
- https://docs.github.com/en/subscriptions-and-notifications/get-started/configuring-notifications — non datée — en
- https://docs.github.com/en/subscriptions-and-notifications/reference/email-notification-headers — non datée — en
- https://blog.github.com/changelog/2021-04-01-new-push-notification-types-schedules-on-github-mobile/ — 01/04/2021 — en
- https://slack.com/help/articles/201355156-Configure-your-Slack-notifications — non datée — en
- https://slack.com/help/articles/360025446073-Guide-to-Slack-notifications — non datée — en
- https://slack.com/help/articles/214908388-Pause-notifications-with-Do-Not-Disturb — non datée — en
- https://slack.engineering/how-slack-rebuilt-notifications/ — 19/03/2026 (maj 16/04/2026) — en
- https://www.courier.com/blog/slack-notifications-flowchart-strategy — 02/02/2021 — en (secondaire, vendeur)
- https://signalvnoise.com/svn3/basecamp-3-work-can-wait — 08/09/2015 — en
- https://5.basecamp-help.com/article/1177-notifications — non datée — en
- https://5.basecamp-help.com/article/1150-sidebar — non datée — en
- https://5.basecamp-help.com/article/1109-bubble-up — non datée — en
- https://5.basecamp-help.com/article/1179-where-did-that-go-in-basecamp-5 — non datée — en
- https://basecamp.com/5 — non datée — en
- https://basecamp.com/updates — entrées 2026 — en
- https://support.microsoft.com/en-us/teams/notifications-settings/manage-notifications-in-microsoft-teams — non datée — en
- https://support.microsoft.com/en-au/teams/notifications-settings/change-how-often-you-receive-missed-activity-emails-in-microsoft-teams — non datée — en
- https://www.notion.com/help/notification-settings — non datée — en
- https://forum.asana.com/t/new-daily-summary-inbox-notification/102655.md — 09/12/2020 — en
- https://knowledge.hubspot.com/account-management/create-notification-profiles — maj 21/09/2026 — en
- https://support.pipedrive.com/en/article/notifications — non datée — en
- https://www.odoo.com/documentation/19.0/applications/general/email_communication.html — non datée (v19) — en
- https://help.servicetitan.com/release-hub/docs/choose-which-notifications-you-get-and-where-with-notification-settings — 31/07/2026 — en
- https://help.servicetitan.com/docs/use-alerts — déc. 2026 (dates affichées incohérentes : 18/12 publié, 16/12 maj) — en
- https://help.getjobber.com/en/articles/push-notifications-from-the-jobber-app/ — maj 09/12/2026 — en
- https://help.zoho.com/portal/en/community/topic/too-many-notifications-on-my-mobile-app — non datée — en
- https://communities.springernature.com/posts/batching-notifications-can-improve-attention-well-being-and-productivity — 01/08/2019 — en

## Sources refusées ou illisibles (non contournées)
- https://slack.engineering/reducing-slacks-notification-noise/ — HTTP 404
- https://docs.github.com/en/subscriptions-and-notifications/reference/notification-reasons — HTTP 404
- https://docs.github.com/en/subscriptions-and-notifications/concepts/notification-reasons — HTTP 404
- https://help.asana.com/s/article/notification-settings — corps de l'article absent de la page rendue
- https://help.asana.com/s/article/inbox — corps de l'article absent de la page rendue
- PDF de l'étude Fitz et al. 2019 (static1.squarespace.com) — flux compressé illisible par l'outil

## Points de donnée
Toutes les lignes : « page lue ». Rôle = auteur de la page (éditeur sauf mention).

### GitHub (en profondeur)
| n° | axe | produit | ce qui est dit | rôle | URL | date | lue |
|---|---|---|---|---|---|---|---|
| T1-F-01 | F,S | GitHub | Chaque notification affiche sa raison (mention, revue demandée…). Quand plusieurs : « selected using a consistent priority order, not the most recent activity » | éditeur | .../concepts/about-notifications | non datée | page lue |
| T1-F-02 | F | GitHub | Ordre des raisons : « assignment takes priority over a direct mention or a team mention » (sur les tickets) | éditeur | idem | non datée | page lue |
| T1-F-03 | F | GitHub | La raison sert de filtre : `reason:assign`, `reason:mention`, `reason:review-requested`, `reason:state-change`, `reason:ci-activity`… | éditeur | .../reference/inbox-filters | non datée | page lue |
| T1-F-04 | F | GitHub | Destinataire = abonnement. Désabonnement d'un fil « until you are @mentioned » | éditeur | .../managing-notifications-from-your-inbox | non datée | page lue |
| T1-F-05 | F,S | GitHub | Tri en boîte : Done, Save, Unsubscribe, Read/Unread. Done : « removes the notification from your inbox » | éditeur | idem | non datée | page lue |
| T1-F-06 | F | GitHub | Filtres par défaut (assigné, participant, revue, @mention) ; « add up to 15 of your own custom filters » | éditeur | idem | non datée | page lue |
| T1-F-07 | F | GitHub | Rétention : « Notifications that are not marked as Saved are kept for 3 months. » | éditeur | .../concepts/about-notifications | non datée | page lue |
| T1-F-08 | F | GitHub | Canaux au choix séparément pour « participating » et « watching » : « on GitHub or by email » ; par défaut « conversations you participate in » | éditeur | .../configuring-notifications | non datée | page lue |
| T1-F-09 | F | GitHub | L'e-mail porte la raison en en-tête Cc (assign, mention, review_requested…), filtrable hors de l'outil | éditeur | .../email-notification-headers | non datée | page lue |
| T1-F-10 | F | GitHub Mobile | Push limité à des événements où on attend la personne (revue demandée, assignation, déploiement à approuver), avec horaires de push | éditeur | blog.github.com changelog 2021-04-01 | 01/04/2021 | page lue |

À garder
- Raison visible sur chaque ligne, une seule, par ordre d'importance. Problème : « pourquoi je reçois ça ? ».
- Désabonnement d'UN fil avec retour sur @mention. Problème : un objet bruyant oblige sinon à couper tout un type.
- « Done » distinct de « lu ». Problème : « lu » ne dit pas si c'est traité.
À éviter
- Deux réglages croisés pour avoir la boîte : la page dit « you must enable notifications for both Email and On GitHub »
  (configuring-notifications). Problème créé : on coupe l'e-mail et on perd la boîte.
- Filtres en syntaxe de requête (`reason:`, `is:`) : puissant pour des développeurs, pas pour une petite équipe.

### Linear (en profondeur)
| n° | axe | produit | ce qui est dit | rôle | URL | date | lue |
|---|---|---|---|---|---|---|---|
| T1-F-11 | F,S,B | Linear | « The Priority tab separates notifications that need your attention from other updates. » | éditeur | linear.app/docs/inbox | non datée | page lue |
| T1-F-12 | F,S | Linear | Priorité remplie par défaut, ajustable : « Linear selects what appears in Priority by default. » But : qu'une revue bloquante « never gets buried » | éditeur | changelog priority inbox | 03/09/2026 | page lue |
| T1-F-13 | F | Linear | On ne choisit pas ce qui entre dans la boîte : « You cannot choose which notifications go to your Inbox. » Les préférences règlent les canaux externes | éditeur | docs/inbox | non datée | page lue |
| T1-F-14 | F | Linear | Jamais notifié de ses propres gestes : « We do not send notifications for actions you have taken yourself. » | éditeur | docs/notifications | non datée | page lue |
| T1-F-15 | F,S | Linear | Préférences par canal et par catégorie groupée : « You cannot select only status changes. » | éditeur | docs/notifications | non datée | page lue |
| T1-F-16 | F | Linear | Bureau, mobile, Slack en temps réel ; e-mail en résumé, délai selon l'urgence, « only sent if you haven't already read » | éditeur | docs/notifications | non datée | page lue |
| T1-F-17 | F | Linear | « Notification delivery may be routed to an active desktop app or browser session. » | éditeur | docs/notifications | non datée | page lue |
| T1-F-18 | F,S | Linear | Rappel : « Snoozing hides a notification from your Inbox until the selected time. » ; dates tapées en texte libre ; rappels posables sur un ticket ou un projet | éditeur | docs/inbox | non datée | page lue |
| T1-F-19 | F | Linear | Horaire mobile : « only stay in touch with your work during certain time periods » | éditeur | linear.app/mobile.md | non datée | page lue |
| T1-F-20 | F | Linear | Abonnement automatique en créant, étant assigné ou mentionné ; abonnement aussi à une vue (« view subscription ») | éditeur | docs/inbox, docs/notifications | non datée | page lue |
| T1-F-21 | F | Linear | Retrait de bruit à la source : « Stopped sending notifications for Codex reviews without inline code comments » | éditeur | linear.app/changelog | 08/10/2026 | page lue |
| T1-F-22 | S,B | Linear | Boîte au clavier (J/K, U, Retour arrière) ; 2 000 notifications ouvertes au plus | éditeur | docs/inbox | non datée | page lue |

À garder
- Deux étages (Prioritaire / reste) sans rien supprimer. Problème : l'urgent noyé dans le volume.
- Résumé e-mail annulé si déjà lu dans l'outil. Problème : la même chose vue deux fois.
- Jamais d'auto-notification ; rappel daté. Problèmes : bruit pur ; « pas maintenant » qui finit en oubli.
À éviter
- Catégories indivisibles. Problème créé : vouloir un seul événement du lot oblige à tout prendre.
- Boîte non configurable (atténué par Priority, ajouté seulement en 09/2026).

### Slack (en profondeur)
| n° | axe | produit | ce qui est dit | rôle | URL | date | lue |
|---|---|---|---|---|---|---|---|
| T1-F-23 | F,S | Slack | Avant refonte : « Users couldn't predict what would happen when they changed a setting. » | ingénierie | slack.engineering | 19/03/2026 | page lue |
| T1-F-24 | F,S | Slack | Trois choix par canal : « All new posts, Mentions, or Mute. » ; enregistrement immédiat | ingénierie | idem | 19/03/2026 | page lue |
| T1-F-25 | F,S | Slack | « We decoupled 'what' from 'how,' giving users independent control over activity and push. » | ingénierie | idem | 19/03/2026 | page lue |
| T1-F-26 | F | Slack | Résultat déclaré : « Settings engagement increased 5x and sustained for weeks » (chiffre de l'éditeur, base non donnée) | ingénierie | idem | 19/03/2026 | page lue |
| T1-F-27 | F | Slack | Défauts : DM, réponses aux fils suivis, mentions et mots-clés ; même base bureau et mobile | éditeur | help 360025446073 | non datée | page lue |
| T1-F-28 | F | Slack | Mobile : immédiat, à l'inactivité sur le bureau, ou après un délai | éditeur | help 360025446073 | non datée | page lue |
| T1-F-29 | F | Slack | E-mail si pas de push mobile : mentions, DM, réponses, groupés « every 15 minutes or hourly » | éditeur | help 360025446073 | non datée | page lue |
| T1-F-30 | F | Slack | Horaire : « you'll only receive notifications on days you choose during certain hours. » ; défaut d'admin surchargeable par chacun | éditeur | help 214908388 | non datée | page lue |
| T1-F-31 | F | Slack | Pendant le silence, l'expéditeur voit l'état et peut « override this setting to notify you about an urgent message once per day » | éditeur | help 214908388 | non datée | page lue |
| T1-F-32 | F | Slack | « Less than 5% of Slack's users customize their notification settings. » (propos rapporté, source secondaire) | blog d'un vendeur de notifications | courier.com | 02/02/2021 | page lue |
| T1-F-33 | F | Slack | Mots-clés personnels déclenchant une alerte, correspondance exacte seulement | éditeur | help 201355156 | non datée | page lue |

À garder
- Les défauts font le travail. Problème : presque personne ne règle (T1-F-32, secondaire).
- Séparer « quoi » et « comment ». Problème : réglages imprévisibles.
- Silence avec percée d'urgence rare et explicite. Problème : le silence total fait peur.
- Push seulement si la personne n'est pas devant l'ordinateur. Problème : double sonnerie.
À éviter
- Des préférences dont l'effet est imprévisible (T1-F-23) : il a fallu une refonte.

### Basecamp (en profondeur)
| n° | axe | produit | ce qui est dit | rôle | URL | date | lue |
|---|---|---|---|---|---|---|---|
| T1-F-34 | F,S | Basecamp | « Work Can Wait! Only during my work hours » : hors horaires, les notifications sont retenues | éditeur | help 1177 | non datée | page lue |
| T1-F-35 | F | Basecamp | Origine : horaire par défaut 8 h-18 h à l'heure de chacun ; « 9pm on Friday night is not work time. » | cofondateur | signalvnoise | 08/09/2015 | page lue |
| T1-F-36 | F | Basecamp | Rattrapage optionnel : « a summary email or push notification covering everything that happened while you were away » | éditeur | help 1177 | non datée | page lue |
| T1-F-37 | F | Basecamp | Pings rapprochés groupés « to prevent inbox overload » ; pas d'e-mail « if you're actively in Basecamp » | éditeur | help 1177 | non datée | page lue |
| T1-F-38 | F | Basecamp | Qui sera notifié est affiché au bas de l'objet ; « Click Add/remove people to change who gets notified » | éditeur | help 1177 | non datée | page lue |
| T1-F-39 | F | Basecamp | Réglage par projet : tout, ou seulement fils auxquels on participe et @mentions ; les admins peuvent le régler pour autrui | éditeur | help 1177 | non datée | page lue |
| T1-F-40 | F,S,B | Basecamp | Une colonne « New for you » puis « Previous notifications » ; message « à jour » quand rien ; « Shhh... » coupe les alertes | éditeur | help 1150 | non datée | page lue |
| T1-F-41 | F,S | Basecamp | « Bubble up » : revient en haut plus tard (aujourd'hui, demain, week-end, semaine prochaine, date) | éditeur | help 1109 | non datée | page lue |
| T1-F-42 | S | Basecamp | Les rappels remontés gênaient : « you'll see only the two most recent at the top » | éditeur | basecamp.com/updates | 10/06/2026 | page lue |
| T1-F-43 | S | Basecamp | Pour couper tous les e-mails : « you'll need to check three places » | éditeur | help 1177 | non datée | page lue |

À garder
- Heures de travail par personne, avec rattrapage. Problème : le soir et le week-end, sans rien perdre.
- Liste visible et modifiable des notifiés sur l'objet. Problème : « est-ce que l'autre a été prévenu ? ».
- « Remonter plus tard » avec choix tout faits. Problème : notification vue au mauvais moment.
À éviter
- E-mails réglés à trois endroits. Problème : « j'ai coupé mais j'en reçois encore ».
- Rappels échus sans plafond en tête de liste. Problème : ils écrasent le nouveau (T1-F-42).

### Survolés
| n° | axe | produit | ce qui est dit | rôle | URL | date | lue |
|---|---|---|---|---|---|---|---|
| T1-F-44 | F | Jobber | Push par défaut selon le rôle : chacun reçoit son programme, « sent at 6AM on days team member's have work assigned » | éditeur | help.getjobber | 09/12/2026 | page lue |
| T1-F-45 | F | Jobber | Devis consulté, admins seuls, première fois : « when the client has opened a quote in client hub for the first time » | éditeur | idem | 09/12/2026 | page lue |
| T1-F-46 | F | Jobber | Changement de programme du jour : « sent one minute after the last update » (les retouches successives sont fondues) | éditeur | idem | 09/12/2026 | page lue |
| T1-F-47 | F | Jobber | Nouvelle demande, réservation, devis approuvé : admins ; message client : admins ou droit « Client communications » | éditeur | idem | 09/12/2026 | page lue |
| T1-F-48 | F | ServiceTitan | Alertes créées par l'admin : destinataires nommés, « optionally include job related technicians » ; « once for each assignment change » | éditeur | docs/use-alerts | 12/2026 | page lue |
| T1-F-49 | F,S | ServiceTitan | Nouvel écran par personne (type et canal) car les notifications non réglables « adds noise and makes the important ones harder to spot » | éditeur | release-hub | 31/07/2026 | page lue |
| T1-F-50 | F,S | HubSpot | Profils posés par l'admin : « standardize how users receive notifications » ; le choix personnel « will override the default » | éditeur | knowledge.hubspot | 21/09/2026 | page lue |
| T1-F-51 | F | Pipedrive | Cartes dans l'app, e-mails temps réel au choix et résumé quotidien à heure choisie ; « not all will appear to you » | éditeur | support.pipedrive | non datée | page lue |
| T1-F-52 | F | Pipedrive | Mises à jour sur deals et contacts « kept for 14 days » | éditeur | idem | non datée | page lue |
| T1-F-53 | F | Odoo | Destinataires = abonnés de la fiche, canal « depending on their notification preferences » | éditeur | odoo.com doc 19 | non datée | page lue |
| T1-F-54 | F | Notion | E-mail seulement si l'app n'est pas ouverte ; ou si push coupé et notification non vue « within five minutes » | éditeur | notion.com/help | non datée | page lue |
| T1-F-55 | F,S | Notion | « Filtering changes what your inbox shows, it doesn't stop the notifications from being sent. » | éditeur | idem | non datée | page lue |
| T1-F-56 | F | Teams | E-mail d'activité manquée, par défaut « once every hour », réglable | éditeur | support.microsoft | non datée | page lue |
| T1-F-57 | F,S | Asana | Alertes « à faire aujourd'hui » fondues : « into a single daily summary notification » | éditeur (forum) | forum.asana | 09/12/2020 | page lue |
| T1-F-58 | F | Zoho Desk | Volume incontrôlé : « one person got over 10,000+ in a day » ; « Our settings all look the same. » (1 auteur : anecdote) | utilisateur mobile | help.zoho | non datée | page lue |
| T1-F-59 | F | recherche | Trois lots par jour : « felt happier, more productive and less stressed » ; un lot par heure : « had few benefits » | chercheur, co-auteur | springernature | 01/08/2019 | page lue |
| T1-F-60 | F | recherche | Sans aucune notification : « no more or less happy, productive, stressed or attentive than control participants » | idem | idem | 01/08/2019 | page lue |

## Ce qui revient le plus (produits distincts, pas auteurs d'avis ; tout en anglais)
1. Destinataire = lien avec l'objet (assigné, mentionné, participant, abonné), pas diffusion à un rôle :
   GitHub, Linear, Slack, Basecamp, Odoo (5). Contre-exemples par rôle : Jobber, ServiceTitan.
2. Silence programmé par personne : Slack, Basecamp, Linear, GitHub Mobile (4).
3. Ne pas envoyer ailleurs ce qui est déjà vu / personne active : Linear, Slack, Notion, Basecamp (4).
4. Reporter ou mettre de côté : Linear (snooze), Basecamp (bubble up), GitHub (save) (3).
5. E-mail en différé groupé : Linear, Slack, Teams, Pipedrive, Asana (5).
6. Séparer l'important du reste : Linear (Priority), GitHub (raisons hiérarchisées), Basecamp (pings en tête),
   Slack (VIP, percée d'urgence) (4).
7. Réglages incompréhensibles ou absents comme problème reconnu par l'éditeur : Slack, ServiceTitan (2),
   plus un fil Zoho (1 auteur, anecdote).

Rapprochements avec le brief (inférence de ma part, pas un fait de source) : « devis ouvert » (3 067 envois) chez
Jobber va aux admins seuls et à la première ouverture ; aucune page lue n'envoie chaque réouverture.

## Contre-argument
- Contre « plus de silence et de coupure = mieux » : l'essai de terrain rapporté par un co-auteur ne trouve aucun gain
  à zéro notification (T1-F-60) ; c'est le regroupement trois fois par jour qui aide (T1-F-59). Échantillon : « over 200
  people residing in India », notifications de téléphone personnel, pas un ERP.
- Contre « donner des réglages fins » : moins de 5 % les touchent (T1-F-32, secondaire, 2021), alors que ServiceTitan
  ajoute des réglages par personne contre le bruit (T1-F-49) et que Slack déclare un usage des réglages multiplié par 5
  après simplification (T1-F-26). Les deux lectures coexistent ; les défauts comptent dans les deux.
- Le report peut encombrer à son tour (T1-F-42).

## Zones minces
- Aucun produit lu ne publie de seuil « à partir de combien c'est trop » (par personne et par jour).
- Aucune règle d'éditeur lue sur la répétition d'un même événement (ex. réouvertures d'un devis, stock bas répété),
  hors « première ouverture » (Jobber) et « une minute après la dernière modification » (Jobber).
- Beauté (B) : presque rien d'établi par le texte ; aucun écran vu. Un tour suivant devrait regarder des captures.
- Escalade si non traité, annonces à lecture obligatoire, jours fériés : non cherchés ou non trouvés.
- WhatsApp comme canal de notification interne : non couvert. Français / Maroc : aucune source.
- Asana (aide officielle illisible) ; Salesforce (une recherche, résumé seulement, aucun point retenu).
- Voix des utilisateurs : un seul fil, une anecdote.
