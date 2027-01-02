# R1 — Logiciels généralistes d'interventions / SAV terrain (axe FONCTIONS) — 01/01/2027

**Tour 1 bis (01/01/2027).** 52 pages ouvertes, 4 sites refusés. Points (102, dont 7 nouveaux 96-102) : 46 (page lue), 35 nuancés, 6 non étayés, 15 (extrait seul).

Lecture par `WebFetch` (un petit modèle résume la page). Les citations sont celles que l'outil a rendues mot pour mot.
« n.d. » = la page ne donne pas de date. Aucune voix d'utilisateur ici (sauf un fil de forum Odoo, point 7, non daté).

## Question
Dans les logiciels généralistes de gestion d'interventions / SAV terrain (ServiceTitan, Jobber, Housecall Pro, Salesforce
Field Service, Odoo Field Service + Helpdesk, Praxedo, Synchroteam), d'après leur documentation officielle, comment
fonctionne de bout en bout : prise de la demande, tri/qualification, affectation et planification, écran mobile du
technicien, clôture (compte rendu, pièces, photos, signature), information du client à chaque étape, relance après
intervention ? 3 produits en profondeur (ici Odoo, Jobber, ServiceTitan), les autres survolés. Limites et prérequis.

## Recherches faites au tour 0 (mode standard, pour mémoire)
22 recherches (Odoo : 1, 6, 7, 10, 11, 21, 22 ; Jobber : 2-5, 12 ; Praxedo : 8, 15 ; Synchroteam : 9, 16 ;
ServiceTitan : 13, 18, 19 ; Salesforce : 14, 20 ; Housecall Pro : 17). Aucune page ouverte au tour 0.

## Sources
| n° | site | URL | type | date de la page | état |
|---|---|---|---|---|---|
| 1 | Odoo | https://www.odoo.com/documentation/20.0/applications/services/planning/field_service.html | doc officielle | n.d. (v20.0) | (page lue) |
| 2 | Odoo | https://www.odoo.com/documentation/19.0/applications/services/field_service/creating_tasks.html | doc officielle | n.d. (v19.0) | (page lue) |
| 3 | Odoo | https://www.odoo.com/documentation/19.0/applications/services/field_service/product_management.html | doc officielle | n.d. (v19.0) | (page lue) |
| 4 | Odoo | https://www.odoo.com/documentation/19.0/applications/services/field_service/worksheets.html | doc officielle | n.d. (v19.0) | (page lue) |
| 5 | Odoo | https://www.odoo.com/documentation/19.0/applications/services/helpdesk/overview/receiving_tickets.html | doc officielle | n.d. (v19.0) | (page lue) |
| 6 | Odoo | https://www.odoo.com/documentation/19.0/applications/services/helpdesk/advanced/after_sales.html | doc officielle | n.d. (v19.0) | (page lue) |
| 7 | Odoo | https://www.odoo.com/documentation/20.0/applications/inventory_and_mrp/repairs/repair_orders.html | doc officielle | n.d. (v20.0) | (page lue) |
| 8 | Odoo | https://www.odoo.com/documentation/15.0/applications/services/helpdesk/overview/ratings.html | doc officielle, ancienne | n.d. (v15.0) | (page lue) |
| 9 | Odoo | https://www.odoo.com/documentation/19.0/applications/services/helpdesk/overview/sla.html | doc officielle | n.d. (v19.0) | (page lue) |
| 10 | Odoo | https://www.odoo.com/slides/slide/helpdesk-overview-1020 | quiz officiel (n'explique rien) | n.d. | (page lue) |
| 10b | Odoo | https://www.odoo.com/documentation/19.0/applications/services/helpdesk.html | doc officielle (nouvelle) | n.d. (v19.0) | (page lue) |
| 10c | Odoo | https://www.odoo.com/documentation/19.0/applications/essentials/stages.html | doc officielle (nouvelle) | n.d. (v19.0) | (page lue) |
| 11 | Odoo forum | https://www.odoo.com/forum/help-1/how-to-send-automated-emails-when-a-ticket-moves-to-another-stage-odoo-17-257961 | forum | n.d. | (page lue) |
| 12 | Odoo Apps | https://apps.odoo.com/apps/modules/19.0/tus_fsm_multi_worksheet | éditeur tiers | — | (refusée : 403) |
| 12b | Hibou | https://hibou.io/docs/field-service-69/sign-reports-worksheets-1364 | guide tiers v15 | — | (refusée : 403) |
| 13 | Jobber | https://help.getjobber.com/hc/en-us/articles/13808363916951-Online-Booking | doc officielle | 02/12/2026 | (page lue) |
| 14 | Jobber | https://help.getjobber.com/hc/en-us/articles/115009737048-Request-Basics | doc officielle | 08/12/2026 | (page lue) |
| 15 | Jobber | https://help.getjobber.com/hc/en-us/articles/360005363854-Using-Assessments-to-Schedule-and-Convert-Work-Requests | doc officielle | 08/12/2026 | (page lue) |
| 16 | Jobber | https://help.getjobber.com/en/articles/converting-a-request-to-a-quote-or-job/ | doc officielle | 01/12/2026 | (page lue) |
| 17 | Jobber | https://help.getjobber.com/hc/en-us/articles/36628696269975-Schedule-Overview-New-Schedule | doc officielle | 15/12/2026 | (page lue) |
| 18 | Jobber | https://help.getjobber.com/hc/en-us/articles/115009234307-Calendar-Map-View | doc officielle (ancien agenda) | 10/12/2026 | (page lue) |
| 19 | Jobber | https://help.getjobber.com/hc/en-us/articles/115009740048-Checklists | doc officielle | 10/12/2026 | (page lue) |
| 20 | Jobber | https://help.getjobber.com/en/articles/use-the-jobber-app-offline/ | doc officielle | 02/12/2026 | (page lue) |
| 21 | Jobber | https://help.getjobber.com/hc/en-us/articles/8185260991127-Jobs-in-the-Jobber-App | doc officielle | 18/12/2026 | (page lue) |
| 21b | Jobber | https://help.getjobber.com/hc/en-us/articles/7448087796631-On-My-Way-Text-Messages-in-the-Jobber-App | doc officielle (nouvelle) | 02/12/2026 | (page lue) |
| 22 | Jobber | https://help.getjobber.com/hc/en-us/articles/360033608974-Assessment-and-Visit-Reminders | doc officielle | 21/12/2026 | (page lue) |
| 23 | Jobber | https://help.getjobber.com/hc/en-us/articles/115009739988-Job-Follow-ups | doc officielle | 21/12/2026 | (page lue) |
| 24 | Jobber | https://help.getjobber.com/en/articles/reviews-marketing-tools/ | doc officielle | 21/12/2026 | (page lue) |
| 25 | ServiceTitan | https://help.servicetitan.com/docs/dispatch-track-your-technicians | doc officielle | 15/10/2026 (marquée « stale ») | (page lue) |
| 26 | ServiceTitan | https://help.servicetitan.com/how-to/dispatch-and-arrive-at-a-job-in-the-servicetitan-field-mobile-app | doc officielle | 29/10/2026 (« stale ») | (page lue) |
| 27 | ServiceTitan | https://help.servicetitan.com/docs/trigger-technician-forms | doc officielle | 15/10/2026 (« stale ») | (page lue) |
| 28 | ServiceTitan | https://help.servicetitan.com/docs/set-up-and-use-job-types | doc officielle | 29/10/2026 (« stale ») | (page lue) |
| 28b | ServiceTitan | https://help.servicetitan.com/how-to/book-recall-warranty | doc officielle (nouvelle) | 22/12/2026 | (page lue) |
| 29 | ServiceTitan | https://help.servicetitan.com/docs/book-a-job-using-the-guided-booking-flow-in-contact-center-pro.md | doc officielle | 18/12/2026 | (page lue) |
| 30 | ServiceTitan | https://help.servicetitan.com/v1/docs/complete-a-job-in-fma | doc officielle | 18/12/2026 | (page lue) |
| 31 | ServiceTitan | https://help.servicetitan.com/docs/complete-the-work-in-the-field-3 | doc officielle | 15/10/2026 (« stale ») | (page lue) |
| 31b | ServiceTitan | https://help.servicetitan.com/docs/complete-the-work-in-the-field | doc officielle (nouvelle) | 15/10/2026 (« stale ») | (page lue) |
| 31c | ServiceTitan | https://help.servicetitan.com/docs/set-up-required-arrival-forms-in-fma | doc officielle (nouvelle) | 28/10/2026 | (page lue) |
| 32 | ServiceTitan | https://help.servicetitan.com/v1/docs/add-estimates-notes-and-more-to-completed-jobs-in-fma | doc officielle | 28/10/2026 | (page lue) |
| 33 | Salesforce | https://help.salesforce.com/s/articleView?language=en_US&id=service.pfs_scheduling_appointments.htm&type=5 | doc officielle | — | (refusée : page vide, erreur de chargement) |
| 34, 36-38 | Salesforce | autres adresses help.salesforce.com (fs_key_concepts, mfs_service_report, mfs_limits, 000383013) | doc officielle | — | non essayées (même site) : (extrait seul) |
| 35 | Salesforce | https://trailhead.salesforce.com/content/learn/modules/field-service-dispatcher-console-for-dispatchers/manage-service-appointments | formation officielle | n.d. | (page lue) |
| 35b | Salesforce | https://trailhead.salesforce.com/content/learn/modules/field-service-mobile/access-your-office-on-your-phone | formation (nouvelle) | n.d. | (page lue) |
| 35c | Salesforce | https://trailhead.salesforce.com/content/learn/modules/field-service-mobile/work-from-anywhere | formation (nouvelle) | n.d. | (page lue) |
| 39 | Praxedo | https://info.praxedo.fr/hubfs/Product%20Marketing/Guide%20Premiers%20pas%20Technicien.pdf?hsLang=fr | guide officiel « Mobile 2026 » | version 2026 | (page lue) |
| 40 | Clubic | https://www.clubic.com/telecharger-fiche632962-praxedo.html | fiche tierce | 30/12/2026 | (page lue) |
| 41 | Praxedo | https://www.praxedo.fr/sav/logiciel-sav/ | marketing | n.d. | (page lue) |
| 42 | Praxedo | https://www.praxedo.com/product-tour/appointment-portal/ | marketing | n.d. | (page lue) |
| 43 | Praxedo | https://www.praxedo.fr/notre-blog-specialise/logiciel-de-gestion-des-interventions-les-fonctionnalites-essentielles-4/ | blog éditeur | 27/05/2025 | (page lue) |
| 44 | Synchroteam | https://support.synchroteam.com/hc/en-us/articles/360018908071-Email-and-Text-Message-notifications | doc officielle | — | (refusée : 403) |
| 45 | Synchroteam | https://support.synchroteam.com/hc/en-us/sections/360002077492-Job-report | doc officielle | — | non essayée (même site) : (extrait seul) |
| 46 | Synchroteam | https://apps.apple.com/us/app/synchroteam/id479559422 | fiche App Store (éditeur) | version du 14/12/2026 | (page lue) |
| 47 | Housecall Pro | https://help.housecallpro.com/en/articles/11473210-getting-started-with-online-booking | doc officielle | 14/07/2026 | (page lue) |
| 48 | Housecall Pro | https://help.housecallpro.com/en/articles/357613-customer-notifications-overview | doc officielle | 17/11/2026 | (page lue) |
| 49 | Housecall Pro | https://help.housecallpro.com/en/articles/3971521-how-do-field-techs-use-checklists-on-mobile | doc officielle | 04/11/2026 | (page lue) |
| 50 | Housecall Pro | https://help.housecallpro.com/en/articles/14171435-customer-notifications-in-settings | doc officielle | 03/09/2026 | (page lue) |
| 51 | AHCJ | https://healthjournalism.org/blog/2024/05/patients-increasingly-bombarded-by-text-and-email-appointment-reminders/ | article (santé) | 02/05/2024 | (page lue) |
| 52 | CleverTap | https://clevertap.com/blog/sms-notifications-survey/ | sondage d'un éditeur | 27/04/2021, maj 30/01/2025 | (page lue) |

Aucune source n'est un site d'avis à classement payé.

## Points de donnée (axe F, sauf mention ; qui parle = éditeur sauf mention)
Légende : L = (page lue), N = (page lue : nuancé), X = (page lue : non étayé), S = (extrait seul).

| n° | produit | marque | ce que dit la page | citation (≤ 20 mots) | src, date |
|---|---|---|---|---|---|
| 1 | Odoo | L | Trois canaux d'entrée par équipe : alias courriel, chat en direct, formulaire web. | « Enable one or more channels by checking the respective boxes. » | 5, n.d. |
| 2 | Odoo | N | Doc 19.0 (pas 17.0) : l'objet devient le titre, le corps va dans la description et le fil. | « the subject line becomes the title of a new Helpdesk ticket. » | 5, n.d. |
| 3 | Odoo | L | Base auto-hébergée : serveur de courrier externe requis. | « For On-premise databases, external servers are required for email aliases. » | 5, n.d. |
| 4 | Odoo | N | En chat, l'agent crée un ticket par la commande « /ticket ». La jonction de la conversation n'est pas confirmée. | « /ticket » | 5, n.d. |
| 5 | Odoo | N | Les champs et libellés du formulaire web se modifient dans l'éditeur ; « généré automatiquement » non confirmé. | « Label: give the form field a label » | 5, n.d. |
| 6 | Odoo | N | Affectation automatique : trois méthodes (nombre égal de tickets, nombre égal de tickets OUVERTS, par étiquettes d'expertise). | « Each user has an equal number of open tickets » | 10b, n.d. |
| 7 | Odoo | N | Une étape peut porter un modèle de courriel ET un modèle SMS (SMS : crédits payants). Confirmé aussi par un fil de forum. | « a preconfigured email is automatically sent to the customer when a ticket reaches that specific stage » | 10c, 11, n.d. |
| 8 | Odoo | N | Chaque politique SLA vaut pour une équipe ; filtres priorité (étoiles), étiquettes, clients, services. « 1 à 3 » étoiles non confirmé. | « The SLA is only applied after the priority level has been updated. » | 9, n.d. |
| 9 | Odoo | L | Cible = atteindre une étape dans un délai ; des étapes peuvent être exclues du décompte. | « Any stage assigned to a team may be selected for the Reach Stage field. » | 9, n.d. |
| 10 | Odoo | L | Échéance depuis la création, en heures ouvrées ; étiquette rouge qui reste après échec ; l'échéance la plus proche est affichée. | « The deadline is based on the creation date of the ticket, as well as the targeted working hours. » | 9, n.d. |
| 11 | Odoo | L | Rapport de suivi des SLA, avec la performance par agent. | « tracks how quickly an SLA is fulfilled » | 9, n.d. |
| 12 | Odoo | L | Depuis le ticket : remboursement, coupon, retour, réparation, intervention ; activation par équipe, qui peut installer des modules. | « process returns, and schedule repairs or field service interventions directly from a ticket » | 6, n.d. |
| 13 | Odoo | L | « Plan Intervention » ouvre la fenêtre de création de la tâche terrain ; projet pris des réglages d'équipe. | « Click Plan Intervention to open the Create a Field Service task pop-up window. » | 6, n.d. |
| 14 | Odoo | N | En v20, les interventions se planifient dans Planning ; pour démarrer, le créneau doit être publié et avoir un client. | « Field Service allows on-site interventions to be scheduled directly in the Planning app. » | 1, n.d. |
| 15 | Odoo | L | Prérequis : activer Field Service dans les réglages de Planning. | « go to Planning ‣ Configuration ‣ Settings, enable Field Service » | 1, n.d. |
| 16 | Odoo | N | Réparation ouverte par le bouton « Repair » du ticket ; les pièces sous garantie ne sont pas facturées (« lignes à zéro » non dit). | « The Customer is not charged for RO parts covered under warranty. » | 6, 7, n.d. |
| 17 | Odoo | L | Retour = transfert inverse, réparation, puis nouvelle livraison ; bouton Retour seulement si une livraison existe. | « The Return button only appears on a ticket if the customer has a recorded delivery » | 6, 7, n.d. |
| 18 | Odoo | L | Ajouter des produits à la tâche exige la facturation temps et matériel. | « enable the Time and Material Invoicing feature » | 3, n.d. |
| 19 | Odoo | N | À la clôture, le stock de l'entrepôt PAR DÉFAUT de l'utilisateur est mis à jour ; rien sur un stock de camionnette. | « the stock of the default warehouse is automatically updated » | 3, n.d. |
| 20 | Odoo | L | Feuilles de travail à activer, construites avec Studio (installé en plus, peut changer le prix de l'abonnement). | « Worksheet templates are designed using Studio » | 4, n.d. |
| 21 | Odoo | L | Le premier modèle de la liste s'applique par défaut (v20 ; en v19 un « Default Worksheet » est présélectionné). | « By default, the first template in the list is applied » | 1, 4, n.d. |
| 22 | Odoo | N | Le rapport client est généré à la clôture du créneau (« Complete »), le cas échéant. Lien avec l'activation des feuilles non dit. | « a customer report is generated automatically upon shift completion » | 1, n.d. |
| 23 | Odoo | N | « Sign Report » recueille la signature du client et envoie le rapport. L'aperçu préalable n'est pas confirmé. | « Sign Report » | 1, n.d. |
| 24 | Odoo | N | Option pour masquer les prix sur le rapport client (vu en doc 20.0, pas 19). | « Hide prices on customer report » | 1, n.d. |
| 25 | Odoo | S | Signature du rapport dans le portail (guide tiers). Refusé (403). | — | 12b |
| 26 | Odoo | S | « Une seule feuille par tâche » (éditeur tiers). Refusé (403). | — | 12 |
| 27 | Odoo | L | v15 (ancienne) : courriel de notation à l'étape de clôture ; affichage au portail en réglage séparé. | « an email is sent to the customer » | 8, n.d. |
| 28 | Jobber | L | Formulaire de demande : arrive en « Request » ; l'entreprise revoit puis planifie. | « Use request forms when you want to review requests before scheduling an appointment. » | 13, 02/12/2026 |
| 29 | Jobber | L | Formulaire de réservation d'intervention : posée directement au calendrier (aucune approbation décrite). | « Allow customers to book services directly into your schedule. » | 13, 02/12/2026 |
| 30 | Jobber | N | Formulaire d'évaluation : crée la demande et planifie ; approbation possible (réglage). Un formulaire ne mélange pas intervention et évaluation. | « either a job booking or assessment booking, but not both » | 13, 02/12/2026 |
| 31 | Jobber | L | Évaluation terminée : convertir en devis ou intervention, laisser « Action Required », ou archiver. | « convert the request to a quote or job, leave as 'Action Required', or Archive it » | 15, 08/12/2026 |
| 32 | Jobber | N | À la conversion, les informations de la demande ne passent pas dans les lignes. « Restent visibles à côté » non dit. | « does not transfer into the line items or any part of the quote directly » | 16, 01/12/2026 |
| 33 | Jobber | L | « Converted » est un statut final. | « This is a final status for a request. » | 14, 08/12/2026 |
| 34 | Jobber | N | Tiroir des visites non planifiées (tri par date, client, ordre) ; on glisse les visites sur l'agenda et on peut les renvoyer en « non planifiées ». Le glisser DEPUIS le tiroir n'est pas explicite. | « have not yet been assigned a specific date or time » | 17, 15/12/2026 |
| 35 | Jobber | L | « +Assign » montre les trous selon la disponibilité ; replanification et réaffectation en masse. | « open spots will appear on the schedule in white » | 17, 15/12/2026 |
| 36 | Jobber | N | Nouvel agenda : carte à côté de jour/semaine/mois. Le « repère rouge barré » n'est pas confirmé (ancienne vue : repère rouge = adresse introuvable). | « open a drawer with a supplemental map to display your appointments » | 17, 18 (10/12/2026) |
| 37 | Jobber | N | Mobile : on change l'équipe au niveau de l'intervention ou de la visite. « Technicien plus proche » et droits non dits. | « will update only this visit, not the job » | 21, 18/12/2026 |
| 38 | Jobber | L | Listes : texte court/long, menu, case, nombre, image, date, signature. | « Add a field for your team members to collect a signature. » | 19, 10/12/2026 |
| 39 | Jobber | N | 10 fichiers par formulaire, moins de 50 Mo chacun, rafale de 10. « Annotables » non dit. | « you can take up to 10 photos, one after the other » | 19, 10/12/2026 |
| 40 | Jobber | X | Aucune note automatique décrite ; les photos sont enregistrées sur la visite et figurent dans le PDF. | — | 19, 10/12/2026 |
| 41 | Jobber | L | La signature est enregistrée en note PDF sur l'intervention (« au doigt » non dit). | « Collected signatures are saved as a PDF note on the job. » | 21, 18/12/2026 |
| 42 | Jobber | L | Hors ligne : listes et photos gardées sur l'appareil puis synchronisées ; échecs listés dans un onglet « Failed ». | « The app stores your entries on your device and syncs them when you reconnect. » | 20, 02/12/2026 |
| 43 | Jobber | X | Aucun avertissement sur la perte à la suppression ou à la mise à jour de l'appli. | — | 20, 02/12/2026 |
| 44 | Jobber | L | Liste remplie envoyée au client en PDF joint. | « The sent form will always be the last saved version of your form. » | 19, 10/12/2026 |
| 45 | Jobber | N | « En route » : 5, 10, 15, 20, 25, 30, 45 ou 60 minutes. Forfaits Connect/Grow/Plus et États-Unis, Canada, Royaume-Uni seulement. | « 5, 10, 15, 20, 25, 30, 45, or 60 minutes » | 21b, 02/12/2026 |
| 46 | Jobber | L | Il faut un numéro principal acceptant les SMS. | « a primary phone number that can receive text messages » | 21b, 02/12/2026 |
| 47 | Jobber | L | Rappels courriel ou SMS ; une visite sans heure n'envoie pas de SMS sans heure de rappel choisie. SMS : US/CA/UK seulement. | « Text message reminders for anytime visits will only send if you specify a reminder time. » | 22, 21/12/2026 |
| 48 | Jobber | L | Courriel de suivi à chaque clôture, sondage 0-10 ; courriel seulement. | « Job follow-ups are sent by email only. » | 23, 21/12/2026 |
| 49 | Jobber | N | Demande d'avis par courriel et/ou SMS, à la clôture, après visite ou au paiement complet. « Google » non dit sur la page. | « When a job closes » | 24, 21/12/2026 |
| 50 | Jobber | L | Deux relances à 3 puis 5 jours si pas de clic. | « 3 days later at 1:30 PM » | 24, 21/12/2026 |
| 51 | Jobber | N | Une seule demande d'avis par client tous les 6 mois. « Réglage par client » non dit. | « only sends one review request to a given client every 6 months » | 24, 21/12/2026 |
| 52 | Jobber | L | Couper le suivi de clôture pour ne pas demander deux fois. | « set the toggle for Job follow-up to OFF » | 24, 21/12/2026 |
| 53 | ServiceTitan | N | Affectation par menu dans la colonne « Assign Technicians » ; le glisser n'est décrit que pour replanifier. | « click Select Technician dropdown and select the technician » | 25, 15/10/2026 |
| 54 | ServiceTitan | L | Le technicien reçoit détails et adresse sur son mobile. | « notification on their mobile device with the job details and address » | 25, 15/10/2026 |
| 55 | ServiceTitan | L | « Dispatch » puis « Arrive » ; le bureau doit d'abord « Check In » le technicien (différent du pointage). | « You must be Checked-In on the Dispatch Board by the office » | 26, 29/10/2026 |
| 56 | ServiceTitan | L | SMS : numéro sortant configuré ; lien de suivi : GPS natif activé. | « Native GPS must be enabled on technician devices » | 25, 15/10/2026 |
| 57 | ServiceTitan | N | Formulaires affichés à l'arrivée ; marqués « Required », ils ne font ici que rappeler (voir 62). | « it does not affect the job workflow » | 27, 15/10/2026 |
| 58 | ServiceTitan | N | Priorité par défaut liée au type ; conseil de réserver « Urgent ». « Non obligatoire » et préremplissage à l'appel non dits. | « Use urgent only for job types that should always be prioritized first. » | 28, 29/10/2026 |
| 59 | ServiceTitan | N | Le type préremplit le résumé (facultatif) ; pas de « script d'appel » ; le filtre va de l'unité métier vers le type. | « Preloaded text added to the summary for all jobs with this job type » | 28, 29/10/2026 |
| 60 | ServiceTitan | L | « Recall » = retour pour un problème qui devait être réglé ; « Warranty » = équipement vendu sous garantie en panne ; les deux non facturés, liés à l'intervention d'origine terminée. | « recall and warranty jobs are automatically linked to the original job » | 28b, 22/12/2026 |
| 61 | ServiceTitan | X | Aucune classification obligatoire garantie/rappel/piste ; la page ne parle pas d'aperçu privé. | « This feature is on for every CSR » | 29, 18/12/2026 |
| 62 | ServiceTitan | N | La clôture est bloquée tant que formulaires obligatoires, signatures et détails d'équipement manquent ; l'appli alerte. La page 27 dit le contraire pour certains formulaires déclenchés : cela dépend du réglage. | « There are a few things that block a job from being completed » | 30 (18/12/2026), 31b (15/10/2026) |
| 63 | ServiceTitan | N | Signature à distance sur l'appareil du client, avec la permission Visit Assistant. « Autorisation avant / reconnaissance après » non dit. | « sign required job signatures from their own device » | 30, 18/12/2026 |
| 64 | ServiceTitan | X | Résumé de travaux rendu obligatoire : non dit sur les pages 30, 31, 31b. | — | 31, 15/10/2026 |
| 65 | ServiceTitan | X | Rapport généré et envoyé depuis le mobile : non traité. | — | 31, 31b, 15/10/2026 |
| 66 | ServiceTitan | N | Après clôture on ajoute devis, notes, médias, bons d'achat, formulaires. Signature manquante : rien. | « estimates, notes, media, purchase orders, and forms to completed jobs » | 32, 28/10/2026 |
| 67 | Salesforce | S | Planification automatique selon une politique, Gantt. Page illisible. | — | 33 |
| 68 | Salesforce | N | L'envoi (dispatch) notifie le technicien et est distinct de la planification ; masquer avant envoi est une OPTION. | « marking appointments as private until they're dispatched » | 35, n.d. |
| 69 | Salesforce | N | Notifications personnalisables des rendez-vous à venir et des changements d'agenda (statut, commentaire : non dits). | « Alert mobile workers of upcoming appointments and changes to their schedules » | 35b, n.d. |
| 70 | Salesforce | S | « Appointment assistance » : le client choisit son créneau. | — | 34 |
| 71 | Salesforce | S | Console classique remplacée en Summer '26. | — | 33 |
| 72 | Salesforce | S | Rapport de service depuis le rendez-vous, signature selon le modèle. | — | 36 |
| 73 | Salesforce | S | Hors ligne : aperçu seulement, PDF final en ligne. | — | 37 |
| 74 | Salesforce | S | Limites : 255 caractères, 50 pages, signature absente hors ligne. | — | 37 |
| 75 | Salesforce | S | Se déconnecter efface les envois en attente. | — | 38 |
| 76 | Praxedo | L | Mobile : vue liste ou carte ; déclarer « En trajet » puis « Intervention » ; compte rendu, signature, clôturer puis confirmer. Après clôture le compte rendu n'est plus modifiable (écran). | « Appuyez sur la bouton clôturer puis confirmer pour solder l'intervention. » | 39, v2026 |
| 77 | Praxedo | L | Formulaire personnalisé ; astérisque = obligatoire. | « Les champs dotés d'une astérisque * sont obligatoires. » | 39, v2026 |
| 78 | Praxedo | L | Compte rendu PDF envoyé automatiquement selon réglages (fiche tierce). | « générer en PDF et transmettre automatiquement » | 40, 30/12/2026 |
| 79 | Praxedo | L | Intervention créée depuis EBP ou générée par un contrat de maintenance (fiche tierce). | « Les contrats de maintenance peuvent générer automatiquement des interventions récurrentes » | 40, 30/12/2026 |
| 80 | Praxedo | N | Glisser-déposer pour déplacer ou réattribuer ; urgence au plus proche (blog) ; compétences et position (page SAV). « Disponibilités » non dit. Marketing. | « Par un simple glisser-déposer, le planificateur déplace une intervention » | 43 (27/05/2025), 41 |
| 81 | Praxedo | N | Portail : choisir ou modifier le créneau, suivre en temps réel. Téléchargement des rapports par le client non dit. Marketing. | « independently select or modify their appointment slots, even at the last minute » | 42, n.d. |
| 82 | Praxedo | N | SMS ou courriel à chaque étape, dont arrivée et clôture ; « la veille » et « au départ » non dits. Marketing. | « l'envoi d'alertes par SMS ou e-mail aux différentes étapes de l'intervention » | 43, 41 |
| 83 | Synchroteam | S | Notifications par événement. Refusé. | — | 44 |
| 84 | Synchroteam | S | Destinataires, SMS ou courriel. Refusé. | — | 44 |
| 85 | Synchroteam | S | Courriel de fin avec lien PDF. Refusé. | — | 44 |
| 86 | Synchroteam | S | SMS = crédits achetés. Refusé. | — | 44 |
| 87 | Synchroteam | S | Champs obligatoires bloquants. Refusé. | — | 45 |
| 88 | Synchroteam | S | Photo/signature conditionnelles, annotation. Refusé. | — | 45 |
| 89 | Synchroteam | L | Compte rendu mobile : signatures, photos, code-barres, pièces et services. | « Capture signatures, photos, barcodes and parts/services usage. » | 46, 14/12/2026 |
| 90 | Housecall Pro | L | Réservation en ligne manuelle (agenda du point de contact) ou automatique selon disponibilité. | « Manual: Bookings will be scheduled on your Point of Contact calendar. » | 47, 14/07/2026 |
| 91 | Housecall Pro | X | La page ne dit pas ce qui se passe quand aucun créneau n'est libre. | — | 47, 14/07/2026 |
| 92 | Housecall Pro | N | Boutons « On My Way / Start / Finish » ; horodatage non dit. | « below the action buttons of On My Way, Start, and Finish » | 49, 04/11/2026 |
| 93 | Housecall Pro | N | Listes sous ces boutons, « Checklist Incomplete » tant que non finies ; éléments à cocher. Texte, conforme/signalé, photo et blocage : non dits. | « Checklist Incomplete » | 49, 04/11/2026 |
| 94 | Housecall Pro | L | « En route » par SMS seulement, nommant celui qui clique ; décochable par intervention. | « This notification will not be sent via email. » | 48, 17/11/2026 |
| 95 | Housecall Pro | L | Demande d'avis après clôture (courriel et SMS) si l'appli Reviews est active. | « This notification will only be sent out if you have activated your Reviews app. » | 48 (17/11/2026), 50 (03/09/2026) |
| 96 | Housecall Pro | L | NOUVEAU. Planification d'un RDV : SMS + courriel ; fin d'intervention : SMS seul ; rien sans « Send notifications » sur la fiche client. | « A text and email will be sent to the customer whenever you schedule a job/estimate. » | 48, 17/11/2026 |
| 97 | Jobber | L | NOUVEAU (contre 62). On peut terminer une visite avec des champs obligatoires vides : rappel, pas blocage. | « complete the visit and leave the checklist unfinished » | 19, 10/12/2026 |
| 98 | Salesforce | L | NOUVEAU. L'appli mobile précharge les données du jour et continue sans réseau, puis synchronise (formation). | « offline priming » | 35b, n.d. |
| 99 | Salesforce | L | NOUVEAU. Signature du client recueillie sur mobile après les travaux. | « record the customer's signature » | 35b, n.d. |
| 100 | Praxedo | L | NOUVEAU. Déclarer « En trajet » compte le temps de trajet. | « comptabiliser votre temps de trajet vers l'intervention » | 39, v2026 |
| 101 | (consommateurs US) | L | NOUVEAU (contre-argument). Sondage éditeur, 1 000 adultes US (mars 2021) : 25 % trouvent qu'un SMS ou plus par jour, c'est trop ; mais la majorité veut des messages logistiques. Pas des clients de SAV. | « the majority of consumers are just looking for logistical messages » | 52, maj 30/01/2025 |
| 102 | (santé US) | L | NOUVEAU (contre-argument). Trop de rappels peut faire ignorer les messages utiles (un fournisseur cité). Secteur santé. | « Patients may feel bombarded with information » | 51, 02/05/2024 |

## Ce qui revient (seuls les points L et N ; 0 auteur utilisateur compté)
| thème | points | produits distincts | langues |
|---|---|---|---|
| Information du client par événement ou étape (SMS/courriel) | 7, 45-48, 56, 82, 94, 96 | 5 : Odoo, Jobber, ServiceTitan, Praxedo, Housecall | EN, FR |
| Compte rendu avec photos / signature, envoyé au client | 22-23, 38, 39, 41, 44, 63, 76-78, 89, 99 | 5 : Odoo, Jobber, Praxedo, Synchroteam, Salesforce (signature) ; ServiceTitan pour la signature seule | EN, FR |
| Champs obligatoires avant clôture | 57, 62, 77, 93, 97 | 4, mais 2 seulement avec blocage ou obligation lue (ServiceTitan selon réglage, Praxedo) ; Jobber et Housecall : pas de blocage établi | EN, FR |
| Planification visuelle / non planifiées / carte | 34-36, 53, 80 | 3 : Jobber, ServiceTitan, Praxedo | EN, FR |
| Demande client en libre-service, convertible | 1, 28-30, 81, 90 | 4 : Odoo, Jobber, Praxedo, Housecall | EN |
| Relance après intervention (avis, sondage) | 27, 48-52, 95 | 3 : Odoo (v15), Jobber, Housecall | EN |
| Qualification par type / priorité / garantie | 8, 16, 58-60 | 2 : Odoo, ServiceTitan | EN |

## À garder / à éviter (petit installateur solaire) — jugement de la lane, fondé sur les points cités
À garder :
- Une demande avec un statut clair, convertible en intervention en un geste (13, 31, 33). Problème : demandes WhatsApp/téléphone perdues ou recopiées.
- Reporter description et photos à la conversion : Jobber ne les reporte pas dans les lignes (32).
- Pile « à planifier » visible et affectation courte (34, 35, 53). Problème : tickets qui dorment sans date.
- Distinguer garantie et reprise, liées à l'intervention d'origine, non facturées (60, 16). Problème : garantie oubliée, client facturé à tort, reprises non mesurées.
- Peu de champs obligatoires, et dire ce qui manque avant de clôturer (62, 77 ; à peser contre 97).
- Signature et PDF au client depuis le terrain (23, 44, 78) ; option sans prix (24).
- Brouillon gardé sur l'appareil avec échecs visibles (42, 98). Problème : toitures et sites sans réseau.
- Message « en route » à un toucher (45, 94). Attention : le SMS de Jobber n'existe pas au Maroc (45 : US/CA/UK), un équivalent WhatsApp reste à concevoir.
- Échéance visible qui rougit, simple (10). Problème : retards non vus.

À éviter :
- SLA à critères multiples (8, 9) : complexité sans besoin démontré à petite équipe (jugement, aucun chiffre).
- Demandes d'avis répétées et doublons (51, 52).
- Fonctions qui dépendent d'un module, forfait, pays ou crédits sans le dire (7, 20, 45, 47, 95).

## Contre-argument
- Bloquer la clôture n'est pas la norme : Jobber laisse terminer avec une liste incomplète (97), et un formulaire ServiceTitan « Required » peut ne faire que rappeler (57).
- L'automatisation des messages dépend de numéro, forfait, pays, appli ou fiche client (45, 46, 56, 95, 96) et se coupe par intervention (94).
- La réservation automatique n'est pas obligatoire : revue manuelle ou approbation possibles (28, 30, 90).
- Trop de messages lasse (101, 102), mais preuves faibles pour nous : sondage d'un éditeur et secteur santé ; aucun texte trouvé sur le SAV terrain ni sur le Maroc.
- Aucune étude trouvée sur le coût en temps des formulaires obligatoires (recherche n° 6).

## Non couvert
- Voix d'utilisateurs (forums, avis) : hors de la question.
- Salesforce : doc d'aide illisible (planification auto, choix de créneau, rapport et ses limites hors ligne).
- Synchroteam : notifications et champs obligatoires (support refusé).
- Odoo : mobile technicien (carte, chronomètre) non cherché ; « tâche depuis le ticket » (v19) et « créneaux dans Planning » (v20) coexistent, passage entre versions non tranché.
- ServiceTitan : prise de réclamation et enquête de satisfaction non trouvées.
- Relance d'entretien récurrent après intervention : seulement 79.
- Aucune affirmation de droit ou de fiscalité marocaine dans ce fichier.

## Sources refusées
- apps.odoo.com : 403.
- hibou.io : 403.
- support.synchroteam.com : 403 (refus déjà connu, confirmé par un essai).
- help.salesforce.com : page sans contenu (« Sorry to interrupt / CSS Error ») ; un seul essai, les autres adresses non tentées.
(Le refus de www.odoo.com noté au tour 0 ne se reproduit pas : les pages Odoo ont été lues.)

## Recherches du tour 1 bis (mode standard, plafond 10)
| n° | requête | résultat |
|---|---|---|
| 1 | Jobber "On my way" text message minutes (help.getjobber.com) | page 21b trouvée et lue |
| 2 | Odoo 19 helpdesk automatic assignment equal number of open tickets | page 10b trouvée et lue |
| 3 | ServiceTitan recall job versus warranty job | page 28b trouvée et lue |
| 4 | customers annoyed by too many automated text messages (survey) | pages 51, 52 lues ; rien de propre au SAV terrain |
| 5 | Salesforce Field Service mobile report signature offline (trailhead, developer) | pages 35b, 35c lues |
| 6 | technicians complain mandatory forms slow job completion study | aucune étude ; doc ServiceTitan seulement (31b, 31c lues) |
| 7 | Odoo 19 Email Template stage helpdesk | page 10c trouvée et lue |

Total : **7 WebSearch sur 10**.

## Texte adressé aux agents
Aucun.

## Zones minces après lecture
- Aucun effet mesuré (temps gagné, appels évités) pour aucune de ces fonctions : tout est description d'éditeur.
- Salesforce et Synchroteam restent presque sans preuve lue.
- Praxedo côté bureau repose sur des pages marketing sans date (sauf le blog de 2025).
- Rien sur WhatsApp comme canal d'entrée ou d'information, ni sur le marché marocain.
- Les SMS de Jobber excluent le Maroc ; la disponibilité au Maroc des SMS des autres produits n'a pas été vérifiée.
- Plusieurs pages ServiceTitan sont marquées « stale » par leur propre site ; à revérifier avant de fonder un détail d'écran.
