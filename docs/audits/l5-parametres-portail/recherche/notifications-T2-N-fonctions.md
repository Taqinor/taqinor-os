# Notifications — tour 2 — lane N-fonctions (01/01/2027)
Sous-question : « Comment les outils décident-ils quoi notifier, à qui, par quel canal et quand ? » (zoom : répétitions,
gravité et escalade, CRM/devis consultés, seuils et horaires, WhatsApp/SMS et échec d'envoi).
Recherches web faites : 30 · Pages lues : 47 · Pages vues en résumé seulement : environ 10 (marquées « résumé »)

Réserve de preuve : les citations « page lue » sont celles que WebFetch a rendues de la page (extraction par un petit
modèle), sauf les deux PDF d'étude, relus en image. Les revérifier à la source avant de les afficher dans le produit.

## Sources ouvertes
Toutes en anglais. « nd » = non datée.
- Grafana, grouping — https://grafana.com/docs/grafana/latest/alerting/fundamentals/notifications/group-alert-notifications/ — nd
- Grafana, mute timings — https://grafana.com/docs/grafana/latest/alerting/configure-notifications/mute-timings/ — nd
- Knock, batch — https://docs.knock.app/designing-workflows/batch-function — nd
- Knock, throttle — https://docs.knock.app/designing-workflows/throttle-function — nd
- Knock, send windows — https://docs.knock.app/designing-workflows/send-windows — nd
- Knock, message statuses — https://docs.knock.app/send-notifications/message-statuses — nd
- Novu, digest — https://docs.novu.co/platform/workflow/digest — nd
- Courier, digest — https://www.courier.com/docs/platform/automations/digest — nd
- Courier, throttle — https://www.courier.com/docs/platform/automations/throttle — nd
- OneSignal, frequency capping — https://documentation.onesignal.com/docs/en/frequency-capping — nd
- PagerDuty, event management — https://docs.pagerduty.com/incident-management/incidents/event-management — nd
- PagerDuty, notification rules — https://docs.pagerduty.com/account-admin/user-profile/notification-rules — nd
- PagerDuty, service settings — https://docs.pagerduty.com/incident-management/services/configurable-service-settings — nd
- PagerDuty, SMS troubleshooting — https://docs.pagerduty.com/incident-management/notifications/notification-troubleshooting/sms-notification-troubleshooting — nd
- PagerDuty, unified alert grouping — https://docs.pagerduty.com/ai-automation/aiops/noise-reduction/alert-grouping/unified-alert-grouping — nd
- Opsgenie, de-duplication — https://support.atlassian.com/opsgenie/docs/what-is-alert-de-duplication/ — nd
- Opsgenie, escalations — https://support.atlassian.com/opsgenie/docs/how-do-escalations-work-in-opsgenie/ — nd
- Sentry, alert config — https://docs.sentry.io/product/alerts/create-alerts/issue-alert-config/ — nd
- Sentry, escalating issues — https://docs.sentry.io/product/issues/states-triage/escalating-issues/ — nd
- incident.io, escalation paths — https://docs.incident.io/on-call/escalation-paths — nd
- Harness, notification fallback — https://developer.harness.io/docs/ai-sre/oncall/notification-fallback — nd
- Jira, batching — https://support.atlassian.com/jira/kb/batching-notifications-in-jira-cloud/ — 25/09/2025
- Google SRE, being on-call — https://sre.google/sre-book/being-on-call/ — nd
- Google SRE, monitoring — https://sre.google/sre-book/monitoring-distributed-systems/ — nd
- Blog hébergeur, fatigue d'alerte — https://blog.canadianwebhosting.com/fix-alert-fatigue-monitoring-tuning-small-teams/ — 11/03/2026
- Fitz et al., Computers in Human Behavior 101 — https://static1.squarespace.com/static/57a40c19414fb54f51f8095f/t/614a55faa7b89e25f4e48ad1/1632261627146/2019+Fitz+Batching.pdf — 2019
- Pielot et al., MobileHCI — https://ic.unicamp.br/~oliveira/doc/MHCI2014_An-in-situ-study-of-mobile-phone-notifications.pdf — 2014
- YouGov — https://yougov.com/en-us/articles/36287-how-consumers-feel-about-push-notifications-2021 — 04/06/2021
- Qwilr, notifications — https://help.qwilr.com/article/155-notifications — nd
- PandaDoc, notifications — https://support.pandadoc.com/en/articles/9715015-notifications — nd
- Better Proposals, notifications — https://help.betterproposals.io/en/articles/1822571-notifications-from-better-proposals — 06/10/2026
- Pipedrive, Smart Docs — https://support.pipedrive.com/en/article/smart-docs — nd
- Pipedrive, notifications — https://support.pipedrive.com/en/article/notifications — nd
- Zoho CRM, assign owner — https://help.zoho.com/portal/en/kb/crm/automate-business-processes/actions/articles/assigning-record-owner — nd
- Odoo 18, activities — https://www.odoo.com/documentation/18.0/applications/essentials/activities.html — nd
- Forum Odoo — https://www.odoo.com/forum/help-1/how-can-i-disable-some-automatic-activity-notifications-in-odoo-17-258435 — nd
- Forum Asana — https://forum.asana.com/t/batch-notifications-summary-during-high-activity/213304 — 07/10/2022
- Unily, mandatory read — https://www.unily.com/insights/blogs/compliance-made-easy-with-unilys-new-mandatory-content-read-feature — 09/04/2018
- Connecteam, pop-up updates (aide) — https://help.connecteam.com/en/articles/6510543-pop-up-updates — 03/11/2026
- Connecteam, pop-up updates (page produit) — https://connecteam.com/pop-up-updates/ — nd
- ServiceTitan, dispatch non reçu — https://help.servicetitan.com/docs/dispatch-messages-not-received-on-technicians-device.md — nd
- WhatsApp Business, politique — https://whatsappbusiness.com/policy/ — 01/01/2026
- Meta, opt-in — https://developers.facebook.com/documentation/business-messaging/whatsapp/getting-opt-in — nd
- Meta, catégories de modèles — https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-categorization.md — nd
- Meta, plafond marketing — https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/marketing-templates/per-user-limits.md — nd
- Meta, statuts — https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/status — nd
- Twilio, WhatsApp key concepts — https://www.twilio.com/docs/whatsapp/key-concepts — nd

## Sources refusées (aucune contournée)
- https://docs.magicbell.com/ — ENOTFOUND (hors des domaines autorisés de la session, ou hôte inexistant)
- https://docs.opsgenie.com/docs/alert-api — HTTP 429
- https://support.proposify.com/hc/en-us/articles/37746992528283-Conditional-notifications — HTTP 403
- https://support.workvivo.com/hc/en-gb/articles/4917998046877 — HTTP 403
- https://www.marketingprofs.com/charts/2018/33486/how-many-mobile-push-notifications-are-too-many — HTTP 403
- https://pmc.ncbi.nlm.nih.gov/articles/PMC13919076 — vérification de navigateur (reCAPTCHA)
- https://help.salesforce.com/s/articleView?id=sf.leads_assignment_rules.htm — écran de chargement sans contenu
- https://help.asana.com/s/article/email-notifications — corps de l'article non rendu
- HTTP 404 : docs.novu.co/…/configure-digest-step ; docs.knock.app/…/setting-send-windows ;
  docs.pagerduty.com/incident-management/incidents/alert-grouping et …/escalation-policies

## Points de donnée
| n° | axe | produit ou source | ce qui est dit (citation mot pour mot) | rôle de l'auteur | URL | date | preuve |
|---|---|---|---|---|---|---|---|
| T2-F-01 | F | PagerDuty | Même clé = même incident, sinon incident neuf. « a case-sensitive string that identifies an alert » ; l'événement répété est ajouté au journal | éditeur | docs.pagerduty.com/…/event-management | nd | page lue |
| T2-F-02 | F | Opsgenie | Doublon = compteur, pas de nouvelle alerte : « will be increased by one instead of creating another alert » ; comptage arrêté à 100 | éditeur | support.atlassian.com/opsgenie/…/de-duplication | nd | page lue |
| T2-F-03 | F | PagerDuty | Fenêtre de groupement réglée par service ; valeur conseillée d'après l'historique (« average time between alerts ») ; option payante | éditeur | …/unified-alert-grouping | nd | page lue |
| T2-F-04 | F | PagerDuty | Retenue des alertes passagères : « Automatically pause notifications for transient alerts » (2 à 15 min, offre payante) | éditeur | …/configurable-service-settings | nd | page lue |
| T2-F-05 | F | Grafana | Trois délais : premier envoi « Default: 30 seconds », suite du groupe « Default: 5 minutes », rappel « Default: 4 hours » | éditeur | grafana.com/…/group-alert-notifications | nd | page lue |
| T2-F-06 | F | Sentry | Limite par objet : « controls how often the Alert can run its actions for a given issue » ; jusqu'à 30 jours ; défaut = à chaque déclenchement | éditeur | docs.sentry.io/…/issue-alert-config | nd | page lue |
| T2-F-07 | F | Sentry | Un problème archivé revient seulement si son volume monte : « archived issues will transition to unresolved when the event count escalates » | éditeur | docs.sentry.io/…/escalating-issues | nd | page lue |
| T2-F-08 | F | Knock (batch) | Lot par destinataire, groupable par objet : « batched events are further grouped by that key » ; fenêtre fixe ou glissante, plafond d'éléments | fournisseur d'infra | docs.knock.app/…/batch-function | nd | page lue |
| T2-F-09 | F | Knock (throttle) | Porte : « If the threshold has not been met, then the workflow will proceed » ; seuil 1 par défaut, fenêtre 31 jours au plus | fournisseur d'infra | docs.knock.app/…/throttle-function | nd | page lue |
| T2-F-10 | F | Courier | Résumé planifié : garde les 10 premiers, 10 derniers ou un top 10, plus le total ; « Scheduled digests batch events until the next scheduled release time » | fournisseur d'infra | courier.com/…/digest | nd | page lue |
| T2-F-11 | F | Courier (throttle) | Au-delà du plafond, les événements « are dropped and do not pass to the next node » | fournisseur d'infra | courier.com/…/throttle | nd | page lue |
| T2-F-12 | F | OneSignal | Plafond push par personne sur fenêtre glissante ; l'excédent est perdu (« They are never retried. ») ; dérogation par message ; envois plafonnés comptés | fournisseur | documentation.onesignal.com/…/frequency-capping | nd | page lue |
| T2-F-13 | F | Novu | Un seul envoi à la fin de la fenêtre : « Events are grouped per subscriber (and optional grouping key). » | fournisseur d'infra | docs.novu.co/platform/workflow/digest | nd | page lue |
| T2-F-14 | F,S | Jira Cloud | 3 min d'inactivité, 10 min au plus, environ 30 % d'e-mails en moins ; mention et assignation « are always sent immediately » | éditeur | support.atlassian.com/jira/kb/batching-… | 25/09/2025 | page lue |
| T2-F-15 | F | PagerDuty | Deux urgences, chacune ses règles ; basse urgence : « will not automatically move to higher escalation levels » | éditeur | …/configurable-service-settings | nd | page lue |
| T2-F-16 | F | PagerDuty | Heures d'ouverture : « all open incidents on the service will become high-urgency when your support hours begin » | éditeur | idem | nd | page lue |
| T2-F-17 | F | PagerDuty | Accusé oublié (option éteinte par défaut) : « an acknowledged incident will re-trigger after a specified amount of time » | éditeur | idem | nd | page lue |
| T2-F-18 | F | Opsgenie | Escalade conditionnelle « Alert is not acknowledged » ou « not closed » ; répétition 20 fois au plus ; offres payantes | éditeur | …/how-do-escalations-work | nd | page lue |
| T2-F-19 | F | incident.io | « A level notifies its responders once, then moves on to the next level if nobody acknowledges in time. » ; peut attendre les heures de travail | éditeur | docs.incident.io/on-call/escalation-paths | nd | page lue |
| T2-F-20 | F,S | Google SRE | « Every page should be actionable. » ; au plus « 2 per 12-hour on-call shift » incidents (astreinte, pas ERP) | ingénieurs SRE | sre.google/sre-book/… | nd | page lue |
| T2-F-21 | F,S | Google SRE | « Email alerts are of very limited value and tend to easily become overrun with noise. » ; préférer un tableau de bord | ingénieurs SRE | …/monitoring-distributed-systems | nd | page lue |
| T2-F-22 | F | Unily | Lecture obligatoire avec échéance ; après elle « employees will no longer be able to view any other pages until they've confirmed » | éditeur | unily.com/…/mandatory-content-read | 09/04/2018 | page lue |
| T2-F-23 | F,S | Connecteam | Fenêtre à l'ouverture ; « Remind Me Later » la fait revenir ; liste des confirmés et non confirmés avec relance | éditeur | help.connecteam.com/…/pop-up-updates | 03/11/2026 | page lue |
| T2-F-24 | F | Qwilr | Devis vu : défaut « the first time your buyer views » ; ou chaque fois, ou nombre choisi ; seul le propriétaire, par e-mail ; alerte « acceptation bloquée » après 1 h | éditeur | help.qwilr.com/article/155 | nd | page lue |
| T2-F-25 | F | PandaDoc | Deux options distinctes, « opened for the first time » ou « Each time a recipient opens your document » ; échec d'e-mail notifié (« Document delivery failed ») | éditeur | support.pandadoc.com/…/9715015 | nd | page lue |
| T2-F-26 | F | Better Proposals | « Every time someone opens your document » (dans l'appli et par e-mail) ; tout se coupe sauf « signé » | éditeur | help.betterproposals.io/…/1822571 | 06/10/2026 | page lue |
| T2-F-27 | F | Pipedrive | Ouverture : « The first time the document is opened », « Every time it‘s opened » ou « Never » | éditeur | support.pipedrive.com/…/smart-docs | nd | page lue |
| T2-F-28 | F | Pipedrive | Appli, navigateur, e-mail en temps réel pour certaines activités et résumé quotidien ; gardées 14 jours ; aucun type « lead assigné » décrit sur la page | éditeur | support.pipedrive.com/…/notifications | nd | page lue |
| T2-F-29 | F | Zoho CRM | Assignation par règle : e-mail en option (« send email notifications to the selected users ») | éditeur | help.zoho.com/…/assigning-record-owner | nd | page lue |
| T2-F-30 | F,B | Odoo 18 | Les activités dues se voient par compteur et couleur (vert, orange, rouge) ; la page ne décrit ni e-mail ni push | éditeur | odoo.com/documentation/18.0/…/activities | nd | page lue |
| T2-F-31 | S | Forum Odoo | Avis automatiques à l'assignation jugés « quite annoying and unnecessary » ; non résolu faute de trouver le réglage | utilisateur Odoo 17 | odoo.com/forum/…258435 | nd | page lue |
| T2-F-32 | S | Forum Asana | « I get so many emails from Asana, I can’t digest them. » ; demande de résumé en période chargée | utilisateur | forum.asana.com/t/…213304 | 07/10/2022 | page lue |
| T2-F-33 | F,S | Fitz et al. | Essai randomisé, 237 personnes (Inde, recrutées en ligne), 2 semaines : 3 lots par jour = moins de stress, plus de contrôle ; le lot horaire non | chercheurs | PDF Fitz 2019 | 2019 | page lue |
| T2-F-34 | F,S | Fitz et al. | Aucune notification : plus d'anxiété et de peur de manquer ; « people want to receive about half the number » qu'ils pensent recevoir (graphique : environ 15 voulues, 30 crues, 65 réelles) | chercheurs | idem, p. 91-92 | 2019 | page lue |
| T2-F-35 | S | Pielot et al. | 15 personnes, 1 semaine, tout le téléphone : « 63.5 notifications on average per day » (résumé ; le corps dit 65,3) ; plus d'e-mails = plus de stress auto-déclaré (corrélation) | chercheurs | PDF Pielot 2014 | 2014 | page lue |
| T2-F-36 | S | Blog hébergeur | Équipe de 5 : « 153 alerts per day » ramenées à 8 ; règle « non suivie d'action en 30 jours » = relever le seuil ou retirer | blog commercial (cas non vérifiable) | blog.canadianwebhosting.com/… | 11/03/2026 | page lue |
| T2-F-37 | S | YouGov | 1 167 adultes américains : 47 % disent en recevoir trop (grand public, pas au travail) | institut de sondage | yougov.com/…/36287 | 04/06/2021 | page lue |
| T2-F-38 | F | WhatsApp, politique | Contact seulement avec numéro donné ET « received opt-in permission from the recipient » ; aucune exception lue pour les salariés | Meta | whatsappbusiness.com/policy | 01/01/2026 | page lue |
| T2-F-39 | F | Twilio | Hors fenêtre de 24 h après le dernier message reçu : « you may only send a message using an approved template » | fournisseur | twilio.com/docs/whatsapp/key-concepts | nd | page lue |
| T2-F-40 | F | Meta, catégories | Modèle « utility » : non promotionnel, et « specific to or requested by the user » ou « essential or critical to the user » ; alertes internes non traitées | Meta | …/template-categorization | nd | page lue |
| T2-F-41 | F | Meta, plafond | Seuls les modèles marketing sont visés par la page : échec « error code set to 131049 » ; attendre 24 h | Meta | …/per-user-limits | nd | page lue |
| T2-F-42 | F | Meta, statuts | « sent », « delivered », « read », « failed » ; lecture = affiché dans la conversation ouverte | Meta | …/webhooks/…/status | nd | page lue |
| T2-F-43 | F | Knock, statuts | Distingue « non parti » (pas de nouvel essai, renvoi manuel), « bounced » (mauvais destinataire) et nouvel essai ; visible dans le journal | fournisseur d'infra | …/message-statuses | nd | page lue |
| T2-F-44 | F | Harness | SMS : 3 essais à 60 s, puis canal suivant (« If all retries fail, moves to next notification step. ») ; état visible sur la chronologie | éditeur | developer.harness.io/…/notification-fallback | nd | page lue |
| T2-F-45 | F | PagerDuty SMS | Sans accusé opérateur, renvoi (« PagerDuty resends the notification ») ; doublon possible ; page muette sur la manière de montrer l'échec | éditeur | …/sms-notification-troubleshooting | nd | page lue |
| T2-F-46 | F | ServiceTitan | Non-réception de dispatch par SMS : diagnostic manuel (SMS d'essai, demander confirmation au technicien) | éditeur | help.servicetitan.com/docs/dispatch-… | nd | page lue |
| T2-F-47 | F,S | Knock, send windows | Hors plage, « will be queued until the next open window », fuseau du destinataire ; rien sur les jours fériés | fournisseur d'infra | …/send-windows | nd | page lue |
| T2-F-48 | F | Grafana, silences | « suppresses notifications but does not interrupt alert evaluation » ; l'alerte reste visible à l'écran | éditeur | grafana.com/…/mute-timings | nd | page lue |
| T2-F-49 | F | Opsgenie (fériés) | Pas de réglage « jour férié » intégré ; contournement par politique de maintenance | Atlassian KB | confluence.atlassian.com/jirakb/…1295682358 | nd | résumé |

## À garder / à éviter (produits étudiés en profondeur)
| Produit | À garder (problème résolu) | À éviter (problème créé ou laissé) |
|---|---|---|
| PagerDuty | Clé par objet (répétitions) ; deux urgences à règles séparées ; bascule à l'ouverture des heures (rien de perdu la nuit) ; rappel d'un accusé oublié | Réglages utiles réservés aux offres payantes et dispersés : lourd pour moins de 10 personnes |
| Opsgenie | Compteur sur l'alerte ouverte (volume sans bruit) ; escalade « si pas accusé » | Pas de jour férié natif ; répétitions jusqu'à 20 fois (relance qui devient bruit, inférence) |
| Grafana | Trois horloges distinctes (premier envoi, ajouts, rappel) ; le silence n'efface pas l'alerte | Vocabulaire d'administrateur, pas d'utilisateur final (inférence) |
| Knock / Courier / OneSignal | Lot par destinataire et par objet ; statuts d'échec distincts ; envoi mis en file hors plage | Limiteurs qui JETTENT le surplus (Courier, OneSignal) : perte silencieuse pour le destinataire |
| Jira | Lot court glissant, mais assignation et mention immédiates (bruit réduit sans retarder l'urgent) | 3 à 10 minutes de retard sur le reste ; regroupement des e-mails seulement |
| Qwilr / PandaDoc / Pipedrive / Better Proposals | Choix « première ouverture » ou « chaque ouverture » ; propriétaire seul (Qwilr) ; « acceptation bloquée » (signal plus actionnable qu'une vue) | « Chaque ouverture » sans regroupement documenté (non trouvé sur les pages lues) |
| Connecteam / Unily | Qui a confirmé, qui non, relance ciblée (preuve de lecture) | Fenêtre ou blocage de l'outil : interrompt le travail ; à réserver au rare (inférence) |
| Google SRE | Règle « actionnable ou rien » ; le reste va sur un tableau de bord | Seuils pensés pour l'astreinte d'infrastructure, non transposables tels quels |
| WhatsApp (canal) | Accusés « delivered / read / failed » par message | Accord préalable et modèles approuvés hors 24 h : pas un simple tuyau pour le personnel |

## Ce qui revient le plus
Comptage par éditeurs ou auteurs distincts ; la documentation d'éditeur n'est pas une « voix d'utilisateur ».
1. La répétition d'un même objet se traite par une clé plus une fenêtre (compter, grouper, ou taire) : 8 produits
   (PagerDuty, Opsgenie, Grafana, Sentry, Knock, Novu, Courier, Jira), anglais (T2-F-01 à 14).
2. « Devis ouvert » est un réglage de fréquence, pas un événement unique : 4 outils ; le défaut documenté chez Qwilr est
   la première vue seulement (seul défaut établi parmi les quatre) (T2-F-24 à 27).
3. L'urgence décide de l'escalade et de l'horaire ; l'accusé de réception arrête l'escalade : PagerDuty, Opsgenie,
   incident.io (T2-F-15 à 19). Les urgences directes (assigné, mention) sortent du lot (Jira).
4. Moins mais actionnable : Google SRE, un blog, Fitz et al. (T2-F-20, 21, 33, 36). Aucun seuil universel par personne.
5. L'échec d'envoi est un état nommé, suivi d'un nouvel essai ou d'un autre canal : Knock, Harness, PagerDuty, PandaDoc,
   Meta (T2-F-25, 41 à 45).
Voix d'utilisateurs lues : 2 fils (Asana, Odoo), moins de 3 auteurs plaignants par thème = anecdotes.

## Contre-argument
- « Toujours moins » est contredit par Fitz et al. : zéro notification augmente l'anxiété, et le lot horaire apporte
  peu ; le gain vient de 3 lots prévisibles, pas de la suppression (T2-F-33, 34). Limites dites par les auteurs :
  2 semaines, échantillon indien, lot aveugle qui ignore l'importance.
- « Une seule alerte à la première ouverture » n'est pas la norme : PandaDoc, Pipedrive et Better Proposals proposent
  aussi « chaque ouverture » (T2-F-25 à 27).
- Un plafond dur peut perdre un message urgent (OneSignal, Courier : surplus jeté, T2-F-11, 12).

## Zones minces
- Aucun seuil « trop, par personne et par jour » établi en contexte de travail de bureau. Les chiffres lus portent sur
  l'astreinte, le téléphone privé ou le grand public. Des chiffres « 5 à 10 par poste, au-delà de 20 » vus en résumé de
  recherche sans étude nommée : à ne pas utiliser.
- Salesforce (lead assigné) : page illisible ; assignation en masse = un ou plusieurs e-mails, non établi (CRM lus).
- Proposify : page refusée ; seuls des résumés disent « première vue, chaque vue unique, chaque vue ».
- Stock bas qui reste bas : aucune documentation d'ERP ou de stock lue ; seule l'analogie des outils d'alerte.
- WhatsApp interne : aucun cas d'usage salarié documenté trouvé ; catégorie « utility » pour le personnel non tranchée ;
  tarifs non cherchés.
- Jours fériés : presque rien (Opsgenie en résumé ; Knock et Grafana n'en disent rien sur les pages lues) ; fêtes
  mobiles marocaines non traitées.
- MagicBell non lu (docs.magicbell.com à autoriser dans le réseau de la session si on le veut).
- Beauté (B) : la lane n'a presque rien vu d'interface ; seul point : les couleurs d'échéance d'Odoo.
