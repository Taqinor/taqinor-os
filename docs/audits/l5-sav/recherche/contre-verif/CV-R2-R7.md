# Contre-vérification de R2-tickets-support.md et R7-voix-arabe.md

Contrôle du 01/01/2027, pages rouvertes par `WebFetch` (aucune recherche web).

Points contrôlés : 79. Verdicts : CONFIRME 73 · PARTIEL 6 · FAUX 0 · ILLISIBLE 0 · SANS-SOURCE 0.

| Fichier | Chiffres | Principaux | Reste | Total | CONFIRME | PARTIEL |
|---|---|---|---|---|---|---|
| R2 | 15 | 38 | 8 (dont échantillon : 40, 73) | 61 | 57 | 4 (82, 97, 98, 99) |
| R7 | 8 | 9 | 1 (échantillon : 23) | 18 | 16 | 2 (20, 22) |

Rien n'a été laissé : tous les points « page lue » et « nuancé » des deux fichiers ont été rouverts.
Les points « non étayé » et « extrait seul » n'ont pas été contrôlés.

Limites : `WebFetch` répond par un petit modèle et tronque les longues citations. Les pages Atlassian ont été lues à
partir du caractère 100 000. S68 (Zendesk API) : seuls les 100 000 premiers caractères lus. S10 (PDF jordanien) :
`WebFetch` n'en tire pas le texte ; les pages 1 à 8 du fichier qu'il a enregistré ont été lues avec `Read`.

## R2

Colonne « Règle » : C = chiffre, P = principal, E = échantillon, R = reste (ouvert en plus).
Les adresses sont celles des sources S.. du tableau de R2, rouvertes telles quelles.

| Fichier | Point | Règle | URL rouverte | Verdict | Ce que dit la page (citation, date) | Correction à porter |
|---|---|---|---|---|---|---|
| R2 | 14 | C | developer.zendesk.com/api-reference/ticketing/tickets/tickets/ | CONFIRME | « up to 100 ticket objects, or a comma-separated list of up to 100 ticket ids » ; sans date | — |
| R2 | 33 | P | même page | CONFIRME | champs `problem_id` et `has_incidents` décrits | — |
| R2 | 36 | P | S21 | CONFIRME | « Calendar Hours are more suited to high-priority and urgent priority tickets » ; 17/12/2025 | Précision : les fériés annuels récurrents sont dits pour les comptes créés après 12/2025 |
| R2 | 37 | P | S62, S20 | CONFIRME | « The SLA timer could be switched off for such statuses » ; 31/03/2023 | — |
| R2 | 38 | P | S73 | CONFIRME | « the SLA runs on SLA on status and pauses on SLA off status » (Community Manager) ; 03/01/2025 | — |
| R2 | 39 | C | S20 | CONFIRME | « from 5 minutes to 4 hours » ; « Send escalation when SLA is violated » ; 20/08/2026 | Précision : rappels et escalades à partir de l'offre Pro ; escalade réglable jusqu'à 1 mois |
| R2 | 40 | E | S22 | CONFIRME | « Resolved time spent in business hours » ; 17/05/2022 | — |
| R2 | 41 | P | S32 | CONFIRME | « A private note isn't visible to the customer and hence wouldn't be considered to be a response » ; 21/02/2019 | — |
| R2 | 42 | P | S24 | CONFIRME | « Once two tickets are merged it cannot be split. » ; 28/08/2018 | — |
| R2 | 43 | P | S61 | CONFIRME | « You cannot merge tickets from Web chat, WhatsApp, Facebook, or Instagram. » ; 27/10/2026 | — |
| R2 | 44 | P | S61 | CONFIRME | « All secondary tickets are automatically closed and removed from the ticket list view. » | — |
| R2 | 46 | P | S25 | CONFIRME | « you will not be able to add another association to it » ; 17/12/2018 | — |
| R2 | 47 | P | S26 | CONFIRME | « will NOT work for tickets raised via Facebook or Phone » ; 26/05/2023 | — |
| R2 | 48 | R | S27 | CONFIRME | « Only tickets with an active SLA timer count towards an agent's workload » ; 05/11/2026 | — |
| R2 | 49 | C | S28 | CONFIRME | « from 1-100 » ; « The optimal number is 5 » ; titre « legacy LBRR » ; 27/10/2026 | — |
| R2 | 50 | P | S28 | CONFIRME | « the ticket will remain unassigned, unless one of the agents is available » | — |
| R2 | 51 | C | S29 | CONFIRME | « Ignores ticket priority and SLA urgency » ; « December 2025 through April 2026 » ; 10/03/2026 | — |
| R2 | 52 | P | S30 | CONFIRME | « Visible only in your personal folder » ; variables, « / » ; 16/07/2026 | — |
| R2 | 54 | P | S61 | CONFIRME | « restricted agents, even if tagged, cannot view the ticket » ; e-mail non dit | — |
| R2 | 55 | P | S33 | CONFIRME | « Another agent is looking at the ticket. » ; 11/07/2024 | — |
| R2 | 56 | P | S33 | CONFIRME | « will stop the reply and display an error message » | — |
| R2 | 57 | P | S34 | CONFIRME | « choose when the survey goes out to the customer » ; 09/03/2026 | — |
| R2 | 58 | P | S34 | CONFIRME | « you'll need to enable the corresponding email notification » | — |
| R2 | 59 | C | S34 | CONFIRME | « up to 10 satisfaction surveys; however, only one survey can be active » | — |
| R2 | 60 | P | S35 | CONFIRME | « Survey frequency (available only on the Enterprise plan) » ; 20/08/2026 | — |
| R2 | 62 | P | S36 | CONFIRME | « SLA measurement will be stopped as soon as any one of the conditions specified here are met. » | — |
| R2 | 63 | P | S37 | CONFIRME | « By default, SLA clocks run 24/7. » ; 19/11/2020 | — |
| R2 | 64 | R | S37 | CONFIRME | « the SLA tracks the first one in the list » | — |
| R2 | 65 | R | S38 | CONFIRME | `paused()`, `running()`, `completed()`, `elapsed()`, `remaining()` ; 19/10/2023 | — |
| R2 | 66 | R | S40 | CONFIRME | « Agents will generally work out of queues that automatically assign issues to them. » | — |
| R2 | 67 | C | S39 | CONFIRME | 100 personnelles ; « up to 250 shared canned responses for a service space » | — |
| R2 | 68 | P | S66 | CONFIRME | « deleted for all agents as well » | — |
| R2 | 69 | P | S41 | CONFIRME | « They base priority on the frequency of related incidents and their impact. » | — |
| R2 | 70 | P | S42 | CONFIRME | « select **is caused by** » | — |
| R2 | 72 | P | S44 | CONFIRME | « the customer cannot see these » | — |
| R2 | 73 | E | S44 | CONFIRME | « receives a notification of your response » ; lecture dans le portail | — |
| R2 | 74 | P | S45 | CONFIRME | « The Satisfaction survey is sent to the reporter when the request is resolved. » ; 25/06/2026 | — |
| R2 | 75 | P | S45 | CONFIRME | « internal notifications will take priority over customer notifications » | — |
| R2 | 76 | R | S46 | CONFIRME | « SLAs are department specific. » | — |
| R2 | 77 | C | S46 | CONFIRME | « A maximum of two response and four resolution escalations can be configured. » | — |
| R2 | 78 | P | S47 | CONFIRME | « The days marked as holidays are excluded when setting due dates and triggering escalations » | — |
| R2 | 80 | P | S49 | CONFIRME | « prevent it from officially becoming overdue » ; même étiquette déconseillée | — |
| R2 | 82 | C | S51 | PARTIEL | « This action cannot be undone » ; blocage quand messages ET activités cumulés dépassent 100 | Écrire « au-delà de 100 messages et activités cumulés » |
| R2 | 83 | R | S52 | CONFIRME | « Separate copies will not sync their open, archived, snoozed, or trashed status. » | — |
| R2 | 84 | P | S53 | CONFIRME | « A reply from Help Scout is stopped from going out » ; toutes offres ; 05/11/2026 | — |
| R2 | 85 | P | S54 | CONFIRME | « There is no method to revert or undo a conversation merge. » ; 05/12/2026 | — |
| R2 | 86 | P | S55 | CONFIRME | « Notes are fully internal and cannot be seen by your customers. » ; 19/10/2026 | — |
| R2 | 87 | P | S56 | CONFIRME | « pause SLAs when a conversation/ticket is "snoozed" or "waiting on customer" » | — |
| R2 | 88 | P | S57, S56 | CONFIRME | « time spent outside office hours is not counted toward the SLA » ; « automatically unsnoozed and re-opened » | — |
| R2 | 89 | P | S58 | CONFIRME | « These states are visible to your customers when a ticket is shared » | Précision : la page ne nomme aucun des libellés côté client |
| R2 | 90 | C | S59, S60 | CONFIRME | « under about 500 tickets per month, 1 to 5 agents » ; « Most teams overbuy. » ; 05/06/2026 et 16/01/2026 | Précision : la même page S59 compte « five or more agents » comme signe de passage au help desk |
| R2 | 91 | C | S56 | CONFIRME | orange « Less than 5 minutes left », gris au-dessus ; tri « Next SLA target » ; rouge = dépassé | — |
| R2 | 92 | P | S64 | CONFIRME | « anyone with the public ticket URL should be allowed to view the tickets on the portal » ; 13/03/2025 | — |
| R2 | 93 | P | S67 | CONFIRME | « Customers can submit tickets without signing up, but they cannot keep track of the status. » | — |
| R2 | 94 | P | S20 | CONFIRME | « Remind agents when the SLA due time approaches » | — |
| R2 | 95 | C | S65 | CONFIRME | « a maximum of 300 tickets » ; un seul tracker ; fusionnés non liables ; 03/04/2023 | — |
| R2 | 96 | C | S69, S70, S71 | CONFIRME | 21 auteurs non membres recomptés dans S69, 2 dans S70, 1 dans S71 ; les trois citations retrouvées ; 2014-2026 | Précision : dans S70, l'un des 2 répond par un contournement (S69 en contient aussi un) |
| R2 | 97 | C | S72 | PARTIEL | « Right now we leave them open an manipulate the due date » ; fil ouvert le 02/09/2014 ; 20 non membres sur la page 1 sur 2 | Écrire « 2014-2019 (page 1) » au lieu de « 2015-2019 » |
| R2 | 98 | P | S63 | PARTIEL | « The response time does not depend upon the Status of a Ticket. » ; titre : « average response time » ; SLA non mentionné ; 21/07/2017 | C'est la métrique de rapport « temps de réponse moyen », pas la minuterie SLA. Le contre-argument « la pause n'est pas la règle » n'est pas prouvé par cette page |
| R2 | 99 | C | S73 | PARTIEL | « you can't see the resolution date » ; une seule personne s'en plaint ; le second (RobCross) conteste le besoin ; 03/01/2025 | Écrire « anecdote : 1 utilisatrice, 1 fil » ; même correction dans « Ce qui revient » |
| R2 | 100 | C | S76 | CONFIRME | « do not need particularly advanced software solutions » ; 26/08/2016 ; tickets non traités | — |

Contre-argument de R2 : les citations Comms Advisor, TidySupport et le membre d'équipe Freshworks (07/05/2020) sont
retrouvées.

## R7

| Fichier | Point | Règle | URL rouverte | Verdict | Ce que dit la page (citation, date) | Correction à porter |
|---|---|---|---|---|---|---|
| R7 | 1 | C | hespress.com/1633148-1633148.html | CONFIRME | « تتوفر على قدرة أقل بحوالي 25 في المائة عما هو معلن » ; 20 commentaires, aucune panne ; 02/10/2025 | Précision : les 25 % sont dans le récit de l'article, au titre des mises en garde de l'ancien dirigeant |
| R7 | 2 | P | hespress.com/1221988-1221988.html | CONFIRME | « لتغيير العداد بآخر غير متوافق مع الطاقة الشمسية » ; 27/08/2023 | « Ce qui revient » : un 2e lecteur (ouarzazi, en français) dit la même chose ; aucun des deux ne se dit client solaire. « Plainte d'un client solaire » n'est pas établi |
| R7 | 3 | C | jordannews.jo (…34278) | CONFIRME | « Despite citizens paying fees or rental substitutes to accumulate a storage balance for winter heating » ; 90 % tous les trois ans ; 14/02/2024 | — |
| R7 | 4 | C | jordannews.jo (…37841) | CONFIRME | 164 plaintes reçues par la direction de la protection du consommateur (ministère) ; solaire absent ; 09/10/2024 | — |
| R7 | 5 | P | masrawy.com (…661277) | CONFIRME | « بلا ضمانات » ; « وتستخدم أدوات وألواح وبطاريات مغشوشة » ; aucun client ; 22/09/2015 | — |
| R7 | 8 | P | attaqa.net/?p=529802 | CONFIRME | « ومكافحة الغش بسوق الطاقة الشمسية في سوريا » ; 29/08/2025 | — |
| R7 | 10 | C | memr.gov.jo/…/JreefPro.pdf | CONFIRME | « كفالة (صيانة وتشغيل) لمدة ثلاث سنوات بعد التسليم » ; onduleur 5, panneaux 10, câbles et disjoncteurs 5, structure 10 ; société licenciée ; sans date | — |
| R7 | 12 | C | odoo.com/ar/forum (…231343) | CONFIRME | « When I try to switch the language on the customer Odoo 16 SH server to Arabic » ; 2 auteurs | — |
| R7 | 13 | P | odoo.com/ar/forum (…247208) | CONFIRME | « You installed rtlcss but odoo isn't aware of it. » (réponse retenue) | — |
| R7 | 15 | C | help.zoho.com (…add-hebrew-rtl-support-to-feedback-widget) | CONFIRME | « We kindly request that Hebrew and full RTL support be added to the Feedback Widget. » ; arabe absent ; 1 auteur | — |
| R7 | 16 | P | daftra.com (…مراكز-الصيانة…) | CONFIRME | « أخطر العملاء بحالة طلبات الصيانة فورًا عبر إشعارات SMS » ; pied © 2026 | — |
| R7 | 17 | P | origami.sa/blog/property-maintenance-request-flow/ | CONFIRME | « أوقف استقبال البلاغات على الأرقام الشخصية » ; les trois questions retrouvées | Date à ajouter : 04/09/2026 (notée « non relevée ») |
| R7 | 18 | P | origami.sa/blog/work-order-management-system/ | CONFIRME | « أكثر ما يغضب العميل ليس التأخير بل عدم معرفة أين وصل طلبه » ; 11/08/2026 | — |
| R7 | 19 | C | attaqa.net/?p=381014 | CONFIRME | « لم تتعدَّ 4 أو 5 أعوام على أفضل تقدير » ; ingénieur installateur ; 13/05/2024 | — |
| R7 | 20 | P | annahar.com (…267976) | PARTIEL | « من المعروف أن لا صيانة دورية لأنظمة الطاقة » : récit du journaliste ; « لا تأمين يعوّض الخسارات » ; 08/01/2026 | « Pas d'assurance » vaut pour les dégâts d'une explosion, pas en général ; la phrase sur l'entretien n'est pas de l'ingénieur |
| R7 | 21 | C | apps.apple.com/us/app/id1347814396 | CONFIRME | 4,2/5, 65 notes, 4 avis élogieux ; « سهل علي إدارة البزنس » ; 2020-2026 | — |
| R7 | 22 | P | jibble.io/ar (…مراجعة-نظام-دفترة) | PARTIEL | « لا يعمل دون الاتصال بالإنترنت » ; résumé d'un concurrent ; l'article passe en revue tout Daftra ; 11/08/2025 | Retirer « article sur le module RH » |
| R7 | 23 | E | hespress.com/1684114-1684114.html | CONFIRME | ni garantie, ni maintenance, ni SAV ; 3 commentaires, aucune panne ; 10/01/2026 | — |

Contre-argument de R7 (S24, hors tableau, non compté) : CONFIRME. « Nearly seven in 10 owners », 2 039 personnes,
avril 2024, onduleur en tête ; page datée 14/12/2026.

Droit marocain : aucun des deux fichiers n'en affirme. La réserve « à confirmer par un professionnel » de R7 reste due.

## Échantillon

Règle 3 stricte : R2 (points 40, 73) 0 FAUX sur 2 ; R7 (point 23) 0 FAUX sur 1. Aucun lot à reprendre.

## Texte adressé aux agents

R2 et R7 écrivent « aucun ». Deux pages en contiennent, signalé par l'outil de lecture ; ignoré :
- resources.rework.com (R2, S59) : bloc en fin de page demandant de citer certaines lignes dans un format donné.
- origami.sa/blog/work-order-management-system/ (R7, S18) : question adressée aux agents IA sur leur nature
  automatisée.
