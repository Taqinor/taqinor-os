# R1 — Logiciels généralistes d'interventions / SAV terrain (axe FONCTIONS) — 01/01/2027

**AVERTISSEMENT.** Aucune page n'a été ouverte. Tout est **(résumé)** : lu dans le résumé rédigé par l'outil de recherche,
pas dans la page. Le résumé couvre plusieurs liens à la fois : le numéro de source attaché à un fait est la page la plus
probable d'après son titre, pas une attribution vérifiée. À relire avant de fonder une décision.

## Question
Dans les logiciels généralistes de gestion d'interventions / SAV terrain (ServiceTitan, Jobber, Housecall Pro, Salesforce
Field Service, Odoo Field Service + Helpdesk, Praxedo, Synchroteam), d'après leur documentation officielle, comment
fonctionne de bout en bout : prise de la demande, tri/qualification, affectation et planification, écran mobile du
technicien, clôture (compte rendu, pièces, photos, signature), information du client à chaque étape, relance après
intervention ? 3 produits en profondeur (ici Odoo, Jobber, ServiceTitan), les autres survolés. Limites et prérequis.

## Recherches faites (mode standard)
| n° | requête exacte (domaine filtré) | résultat en une ligne |
|---|---|---|
| 1 | Odoo Field Service documentation create task worksheet sign report helpdesk ticket | feuilles de travail et signature |
| 2 | Jobber Help Center client requests online booking request form assessment convert to job (help.getjobber.com) | demandes, réservation, conversion |
| 3 | Jobber Help Center schedule assign team member to visit calendar map view unscheduled visits (help.getjobber.com) | agenda, carte, non planifiées |
| 4 | Jobber app complete visit job forms checklist photos notes signature collect offline (help.getjobber.com) | listes, photos, signature, hors ligne |
| 5 | Jobber Help visit reminders "on my way" text message job follow-up email automatic review request (help.getjobber.com) | « en route », rappels |
| 6 | Odoo documentation Helpdesk ticket intake email alias website form live chat team stages priority SLA (odoo.com) | trois canaux d'entrée |
| 7 | Odoo documentation Helpdesk after-sales plan field service intervention from ticket repair return customer portal rating (odoo.com) | après-vente, réparation, avis |
| 8 | Praxedo aide intervention compte rendu mobile technicien planning demande d'intervention documentation utilisateur | guide mobile technicien |
| 9 | Synchroteam help center mobile app job report photos signature dispatch job status customer notification | compte rendu, champs obligatoires |
| 10 | Odoo 19 documentation field service from helpdesk ticket plan intervention assign technician planning shift mobile map timer products on task (odoo.com) | ticket vers intervention, produits |
| 11 | Odoo documentation Helpdesk stages SLA policies auto assignment email template stage ticket confirmation customer follow-up (odoo.com) | courriel par étape, affectation auto |
| 12 | Jobber help job follow-up email after job closed request review automation Reviews setup (help.getjobber.com) | suivi et demande d'avis |
| 13 | ServiceTitan help center dispatch board assign technician mobile app arrive complete job forms signature customer notifications (help.servicetitan.com) | tableau de répartition |
| 14 | Salesforce Help Field Service work order service appointment dispatcher console scheduling policy mobile app service report signature appointment assistant notifications (help.salesforce.com, trailhead) | console, planification auto |
| 15 | Praxedo guide planning affectation technicien demande client SMS notification avant intervention rapport envoyé au client portail (praxedo.com, .fr) | pages marketing : portail, SMS |
| 16 | Synchroteam support article dispatch jobs schedule technician customer email SMS notification job completed (support.synchroteam.com) | notifications par événement |
| 17 | Housecall Pro help article online booking schedule dispatch tech app checklist signature on my way review request follow up (help.housecallpro.com) | chaîne complète résumée |
| 18 | ServiceTitan help call booking screen book job job type priority capture customer complaint follow up recall warranty (help.servicetitan.com) | types, priorité, rappel/garantie |
| 19 | ServiceTitan help complete job in Field Mobile app collect signature job summary photos follow-up survey (help.servicetitan.com) | clôture bloquante, signatures |
| 20 | Salesforce Help Field Service mobile app create service report capture customer signature email report offline limitations (help.salesforce.com, trailhead) | rapport et limites hors ligne |
| 21 | Odoo 19.0 documentation helpdesk SLA policies ticket stages priority Helpdesk "SLA" overview (odoo.com) | SLA |
| 22 | Odoo 19 documentation field service worksheets sign report send report to customer mobile (odoo.com) | signature et envoi |

Total : **22 WebSearch sur 22**. WebFetch : 1 essai, refusé.

## Sources (toutes (résumé) ; date de page inconnue sauf mention)
| n° | site | URL exacte | type | langue |
|---|---|---|---|---|
| 1 | Odoo | https://www.odoo.com/documentation/20.0/applications/services/planning/field_service.html | doc officielle | EN |
| 2 | Odoo | https://www.odoo.com/documentation/19.0/applications/services/field_service/creating_tasks.html | doc officielle | EN |
| 3 | Odoo | https://www.odoo.com/documentation/19.0/applications/services/field_service/product_management.html | doc officielle | EN |
| 4 | Odoo | https://www.odoo.com/documentation/19.0/applications/services/field_service/worksheets.html | doc officielle | EN |
| 5 | Odoo | https://www.odoo.com/documentation/19.0/applications/services/helpdesk/overview/receiving_tickets.html | doc officielle | EN |
| 6 | Odoo | https://www.odoo.com/documentation/19.0/applications/services/helpdesk/advanced/after_sales.html | doc officielle | EN |
| 7 | Odoo | https://www.odoo.com/documentation/20.0/applications/inventory_and_mrp/repairs/repair_orders.html | doc officielle | EN |
| 8 | Odoo | https://www.odoo.com/documentation/15.0/applications/services/helpdesk/overview/ratings.html | doc officielle (v15) | EN |
| 9 | Odoo | https://www.odoo.com/documentation/19.0/applications/services/helpdesk/overview/sla.html | doc officielle | EN |
| 10 | Odoo | https://www.odoo.com/slides/slide/helpdesk-overview-1020 | vidéo officielle | EN |
| 11 | Odoo forum | https://www.odoo.com/forum/help-1/how-to-send-automated-emails-when-a-ticket-moves-to-another-stage-odoo-17-257961 | forum | EN |
| 12 | Odoo Apps | https://apps.odoo.com/apps/modules/19.0/tus_fsm_multi_worksheet | fiche d'éditeur tiers | EN |
| 13 | Jobber | https://help.getjobber.com/hc/en-us/articles/13808363916951-Online-Booking | doc officielle | EN |
| 14 | Jobber | https://help.getjobber.com/hc/en-us/articles/115009737048-Request-Basics | doc officielle | EN |
| 15 | Jobber | https://help.getjobber.com/hc/en-us/articles/360005363854-Using-Assessments-to-Schedule-and-Convert-Work-Requests | doc officielle | EN |
| 16 | Jobber | https://help.getjobber.com/en/articles/converting-a-request-to-a-quote-or-job/ | doc officielle | EN |
| 17 | Jobber | https://help.getjobber.com/hc/en-us/articles/36628696269975-Schedule-Overview-New-Schedule | doc officielle | EN |
| 18 | Jobber | https://help.getjobber.com/hc/en-us/articles/115009234307-Calendar-Map-View | doc officielle (ancien agenda) | EN |
| 19 | Jobber | https://help.getjobber.com/hc/en-us/articles/115009740048-Checklists | doc officielle | EN |
| 20 | Jobber | https://help.getjobber.com/en/articles/use-the-jobber-app-offline/ | doc officielle | EN |
| 21 | Jobber | https://help.getjobber.com/hc/en-us/articles/8185260991127-Jobs-in-the-Jobber-App | doc officielle | EN |
| 22 | Jobber | https://help.getjobber.com/hc/en-us/articles/360033608974-Assessment-and-Visit-Reminders | doc officielle | EN |
| 23 | Jobber | https://help.getjobber.com/hc/en-us/articles/115009739988-Job-Follow-ups | doc officielle (environ 597 j) | EN |
| 24 | Jobber | https://help.getjobber.com/en/articles/reviews-marketing-tools/ | doc officielle | EN |
| 25 | ServiceTitan | https://help.servicetitan.com/docs/dispatch-track-your-technicians | doc officielle | EN |
| 26 | ServiceTitan | https://help.servicetitan.com/how-to/dispatch-and-arrive-at-a-job-in-the-servicetitan-field-mobile-app | doc officielle | EN |
| 27 | ServiceTitan | https://help.servicetitan.com/docs/trigger-technician-forms | doc officielle | EN |
| 28 | ServiceTitan | https://help.servicetitan.com/docs/set-up-and-use-job-types | doc officielle | EN |
| 29 | ServiceTitan | https://help.servicetitan.com/docs/book-a-job-using-the-guided-booking-flow-in-contact-center-pro.md | doc officielle | EN |
| 30 | ServiceTitan | https://help.servicetitan.com/v1/docs/complete-a-job-in-fma | doc officielle | EN |
| 31 | ServiceTitan | https://help.servicetitan.com/docs/complete-the-work-in-the-field-3 | doc officielle | EN |
| 32 | ServiceTitan | https://help.servicetitan.com/v1/docs/add-estimates-notes-and-more-to-completed-jobs-in-fma | doc officielle | EN |
| 33 | Salesforce | https://help.salesforce.com/s/articleView?language=en_US&id=service.pfs_scheduling_appointments.htm&type=5 | doc officielle | EN |
| 34 | Salesforce | https://help.salesforce.com/s/articleView?id=service.fs_key_concepts.htm&language=en_US&type=5 | doc officielle | EN |
| 35 | Salesforce | https://trailhead.salesforce.com/content/learn/modules/field-service-dispatcher-console-for-dispatchers/manage-service-appointments | formation officielle | EN |
| 36 | Salesforce | https://help.salesforce.com/s/articleView?id=service.mfs_service_report.htm&language=en_US&type=5 | doc officielle (environ 2 mois) | EN |
| 37 | Salesforce | https://help.salesforce.com/s/articleView?language=en_US&id=service.mfs_limits.htm&type=5 | doc officielle | EN |
| 38 | Salesforce | https://help.salesforce.com/s/articleView?id=000383013&language=en_US&type=1 | FAQ officielle | EN |
| 39 | Praxedo | https://info.praxedo.fr/hubfs/Product%20Marketing/Guide%20Premiers%20pas%20Technicien.pdf?hsLang=fr | guide officiel 2025 | FR |
| 40 | Clubic | https://www.clubic.com/telecharger-fiche632962-praxedo.html | fiche tierce | FR |
| 41 | Praxedo | https://www.praxedo.fr/sav/logiciel-sav/ | page marketing | FR |
| 42 | Praxedo | https://www.praxedo.com/product-tour/appointment-portal/ | page marketing | EN |
| 43 | Praxedo | https://www.praxedo.fr/notre-blog-specialise/logiciel-de-gestion-des-interventions-les-fonctionnalites-essentielles-4/ | blog éditeur | FR |
| 44 | Synchroteam | https://support.synchroteam.com/hc/en-us/articles/360018908071-Email-and-Text-Message-notifications | doc officielle | EN |
| 45 | Synchroteam | https://support.synchroteam.com/hc/en-us/sections/360002077492-Job-report | doc officielle | EN |
| 46 | Synchroteam | https://apps.apple.com/us/app/synchroteam/id479559422 | fiche App Store (éditeur) | EN |
| 47 | Housecall Pro | https://help.housecallpro.com/en/articles/11473210-getting-started-with-online-booking | doc officielle | EN |
| 48 | Housecall Pro | https://help.housecallpro.com/en/articles/357613-customer-notifications-overview | doc officielle | EN |
| 49 | Housecall Pro | https://help.housecallpro.com/en/articles/3971521-how-do-field-techs-use-checklists-on-mobile | doc officielle | EN |
| 50 | Housecall Pro | https://help.housecallpro.com/en/articles/14171435-customer-notifications-in-settings | doc officielle | EN |

Aucune source n'est un site d'avis à classement payé.

## Points de donnée (axe F, sauf mention ; qui parle = éditeur sauf mention ; tous (résumé))
| n° | axe | produit | ce qui est dit | src |
|---|---|---|---|---|
| 1 | F | Odoo | Trois canaux d'entrée par équipe : courriel (alias), chat en direct, formulaire web. | 5 |
| 2 | F | Odoo | Courriel : l'objet devient le titre du ticket, le corps la description et le fil (doc 17.0 citée). | 5 |
| 3 | F | Odoo | Prérequis : une base auto-hébergée exige un serveur de courrier externe. | 5 |
| 4 | F | Odoo | En chat, l'opérateur crée un ticket par commande, la conversation est jointe. | 5 |
| 5 | F/S | Odoo | Formulaire web généré automatiquement, champs et libellés personnalisables. | 5 |
| 6 | F | Odoo | Affectation automatique possible : chaque utilisateur reçoit un nombre égal de tickets ouverts. | 10 |
| 7 | F | Odoo | Un modèle de courriel peut être attaché à une étape et part quand le ticket y arrive. | 10, 11 |
| 8 | F | Odoo | SLA par équipe, filtré par priorité (1 à 3 étoiles), étiquettes, clients. | 9 |
| 9 | F | Odoo | Cible SLA = atteindre une étape dans un délai ; des étapes peuvent être exclues du décompte. | 9 |
| 10 | F/S | Odoo | Échéance calculée depuis la création, en heures ouvrées ; étiquette rouge si dépassée ; la plus proche affichée. | 9 |
| 11 | F | Odoo | Rapport d'analyse du respect des SLA. | 9 |
| 12 | F | Odoo | Après-vente activable par équipe : remboursement, coupon, retour, réparation, intervention, depuis le ticket. | 6 |
| 13 | F | Odoo | « Plan Intervention » sur le ticket ouvre une fenêtre qui crée la tâche terrain, projet prérempli. | 2, 6 |
| 14 | F | Odoo | Docs plus récentes : interventions planifiées comme créneaux (Planning), avec client, commande et feuille facultatives. | 1 |
| 15 | F | Odoo | Prérequis : activer Field Service dans les réglages de Planning. | 1 |
| 16 | F | Odoo | Réparation ouverte depuis le ticket, liée au retour ; case « sous garantie » met les lignes à zéro. | 7 |
| 17 | F | Odoo | Retour = transfert inverse ; ordre de réparation ; puis réexpédition au client. | 7 |
| 18 | F | Odoo | Produits ajoutés sur la tâche depuis le catalogue (prérequis : facturation au temps et matériel). | 3 |
| 19 | F | Odoo | Le stock du dépôt du technicien peut être décrémenté quand la tâche passe « faite ». | 3 |
| 20 | F | Odoo | Feuilles de travail à activer ; construites avec Studio. | 4 |
| 21 | F/S | Odoo | Modèles de feuilles : le premier de la liste s'applique par défaut. | 1 |
| 22 | F | Odoo | Activer les feuilles active aussi le rapport client ; « Complete » le génère. | 1 |
| 23 | F | Odoo | Signature et envoi : aperçu client puis « Sign Report ». | 1 |
| 24 | F | Odoo | Version 19 : option pour masquer les prix sur le rapport envoyé au client. | 1 |
| 25 | F | Odoo | Le client peut signer le rapport dans le portail (guide tiers Hibou, v15, https://hibou.io/docs/field-service-69/sign-reports-worksheets-1364). | 1 |
| 26 | F | Odoo | Limite alléguée par un éditeur tiers : une seule feuille par tâche en standard (non vérifié). | 12 |
| 27 | F | Odoo | Avis client activable par équipe : courriel de notation à l'étape de clôture ; affichage possible au portail. | 8 |
| 28 | F | Jobber | Formulaire de demande simple : arrive en « Request », l'entreprise la revoit avant de planifier. | 14 |
| 29 | F/S | Jobber | Formulaire de réservation d'intervention : la demande est convertie et posée au calendrier automatiquement. | 13 |
| 30 | F | Jobber | Formulaire de visite d'évaluation : crée la demande et planifie l'évaluation. Un formulaire = un seul type. | 13 |
| 31 | F/S | Jobber | Évaluation terminée : invite à convertir en devis ou intervention, garder « à traiter », ou archiver. | 15 |
| 32 | F | Jobber | Conversion manuelle : les détails restent visibles à côté mais ne passent pas dans les lignes. | 16 |
| 33 | F | Jobber | « Converted » est un statut final de la demande. | 16 |
| 34 | F/S | Jobber | Panneau « non planifiées » : glisser une visite sur le calendrier, ou l'en retirer. | 17 |
| 35 | F | Jobber | « +Assign » affecte selon la disponibilité ; créneaux libres affichés en blanc ; réaffectation en masse. | 17 |
| 36 | F/B | Jobber | Carte à côté de jour/semaine/mois ; visite non affectée = repère rouge barré. | 17 |
| 37 | F | Jobber | Mobile : réaffecter à un technicien plus proche (droit de planification ; réglage pour voir les non planifiées). | 21 |
| 38 | F | Jobber | Listes sur site : cases, menus, texte court/long, images, signature. | 19 |
| 39 | F | Jobber | 10 photos au plus par formulaire, 50 Mo chacune, prises en rafale, annotables. | 19 |
| 40 | F | Jobber | Note créée automatiquement sur la visite avec toutes les photos et vidéos. | 19, 21 |
| 41 | F | Jobber | Signature au doigt, enregistrée en note PDF sur l'intervention. | 21 |
| 42 | F | Jobber | Hors ligne : listes et photos gardées sur l'appareil, synchronisées au retour du réseau. | 20 |
| 43 | F | Jobber | Limite : note hors ligne perdue si l'appli est supprimée ou mise à jour avant synchronisation. | 20 |
| 44 | F | Jobber | Liste remplie : copie envoyée au client par courriel ou exportée en PDF. | 19 |
| 45 | F/S | Jobber | « En route » : bouton par visite, choix 5 à 60 minutes, SMS au client. | 21 |
| 46 | F | Jobber | Le bouton n'apparaît que si le client a un numéro acceptant les SMS. | 21 |
| 47 | F | Jobber | Rappels d'évaluation et de visite par courriel ou SMS ; pas de SMS pour visite sans heure précisée. | 22 |
| 48 | F | Jobber | Courriel de suivi à chaque clôture, avec sondage 0-10 facultatif ; courriel seulement. | 23 |
| 49 | F | Jobber | Demande d'avis Google par SMS et courriel après visite, clôture ou paiement (au choix). | 24 |
| 50 | F | Jobber | Relances d'avis à 3 puis 5 jours si pas de clic. | 24 |
| 51 | F | Jobber | Au plus une demande d'avis par client tous les 6 mois ; réglage par client. | 24 |
| 52 | F | Jobber | Désactiver le suivi de clôture quand les avis sont actifs, pour éviter le doublon. | 24 |
| 53 | F/S | ServiceTitan | Répartition : colonne « Assign Technicians » ou glisser depuis le bac des non affectées. | 25 |
| 54 | F | ServiceTitan | Envoi : le technicien reçoit détails et adresse sur son mobile. | 25 |
| 55 | F | ServiceTitan | Technicien : « Dispatch » puis « Arrive » ; il doit être pointé présent par le bureau pour s'auto-envoyer. | 26 |
| 56 | F | ServiceTitan | Prérequis notifications SMS : numéro sortant configuré ; lien de suivi : GPS natif activé. | 25 |
| 57 | F | ServiceTitan | Formulaires (dont obligatoires) déclenchables à l'arrivée. | 27 |
| 58 | F/S | ServiceTitan | Priorité non obligatoire à la prise d'appel, préremplie par le type ; « Urgent » réservé. | 28 |
| 59 | F/S | ServiceTitan | Type d'intervention préremplit le résumé (script d'appel) et filtre l'unité métier. | 28 |
| 60 | F | ServiceTitan | « Recall » = retour pour erreur possible ; « Warranty » = retour sur équipement couvert ; créés depuis l'intervention d'origine. | 28 |
| 61 | F | ServiceTitan | Aperçu privé : l'appel d'un client connu doit être classé garantie, rappel ou piste avant réservation. | 29 |
| 62 | F/S | ServiceTitan | Clôture bloquée tant que formulaires, signatures et détails équipement requis manquent ; l'écran dit quoi. | 30 |
| 63 | F | ServiceTitan | Signatures : autorisation avant travaux, reconnaissance après ; sur l'appareil ou lien à distance (permission). | 30, 31 |
| 64 | F | ServiceTitan | Le bureau peut rendre le résumé de travaux obligatoire avant clôture. | 31 |
| 65 | F | ServiceTitan | Rapport généré (lignes, résumé, formulaires) et envoyé par courriel depuis le mobile. | 31 |
| 66 | F | ServiceTitan | Après clôture on ajoute notes, médias, devis ; une signature manquante exige un administrateur. | 32 |
| 67 | F | Salesforce | Planification auto du meilleur créneau selon une « politique », ou glisser sur Gantt ; violations signalées. | 33 |
| 68 | F | Salesforce | L'envoi au technicien est distinct de la planification ; rendez-vous masqués jusque-là. | 35 |
| 69 | F | Salesforce | Notifications poussées : changement de statut, rendez-vous proche, replanification, commentaire. | 34 |
| 70 | F | Salesforce | « Appointment assistance » : le client choisit son créneau d'arrivée. | 34 |
| 71 | F | Salesforce | Console classique remplacée par la Scheduling Console à partir de Summer '26. | 33 |
| 72 | F | Salesforce | Rapport depuis le rendez-vous ou l'ordre de travail ; signature si le modèle a la section ; liée à la version. | 36 |
| 73 | F | Salesforce | Hors ligne : aperçu seulement ; le PDF final exige le réseau ; données d'aperçu possiblement périmées. | 37 |
| 74 | F | Salesforce | Limites : texte tronqué à 255 caractères, PDF de 50 pages au plus, signature absente sur plusieurs rapports hors ligne. | 37 |
| 75 | F | Salesforce | Se déconnecter de l'appli efface les envois en attente. | 38 |
| 76 | F/S | Praxedo | Mobile : vue liste ou carte, déclarer l'arrivée, remplir le compte rendu, signature client, « clôturer » puis confirmer. | 39 |
| 77 | F | Praxedo | Formulaire personnalisé ; champs marqués d'un astérisque obligatoires. | 39 |
| 78 | F | Praxedo | Compte rendu PDF, envoi automatique selon réglages (fiche tierce). | 40 |
| 79 | F | Praxedo | Intervention créée depuis un autre logiciel ou générée par un contrat de maintenance (fiche tierce). | 40 |
| 80 | F | Praxedo | Glisser-déposer, urgence confiée au plus proche, disponibilités et compétences (marketing). | 41, 43 |
| 81 | F | Praxedo | Portail : le client choisit ou modifie son créneau, suit sa demande, télécharge les rapports (marketing). | 42 |
| 82 | F | Praxedo | SMS la veille, heure d'arrivée au départ, notification de clôture (marketing). | 43, 41 |
| 83 | F | Synchroteam | Notifications par événement (créée, planifiée, démarrée, suspendue, terminée, validée, annulée...). | 44 |
| 84 | F | Synchroteam | Destinataires au choix, par SMS, courriel ou les deux. | 44 |
| 85 | F | Synchroteam | Fin d'intervention : courriel au client avec lien vers le PDF ; envoi différé ; « une seule fois ». | 44 |
| 86 | F | Synchroteam | Prérequis : les SMS exigent l'achat de crédits. | 44 |
| 87 | F/S | Synchroteam | Champs obligatoires : impossible de terminer sans eux. | 45 |
| 88 | F | Synchroteam | Champs photo/signature pouvant conditionner l'affichage d'autres champs ; photos annotables ; PDF depuis le mobile. | 45 |
| 89 | F | Synchroteam | Compte rendu mobile : signature, photos, code-barres, pièces et services utilisés. | 46 |
| 90 | F | Housecall Pro | Réservation en ligne : manuelle (au calendrier du point de contact) ou auto selon disponibilité. | 47 |
| 91 | F | Housecall Pro | Aucun créneau libre : la tentative devient une piste dans la boîte des travaux. | 47 |
| 92 | F/S | Housecall Pro | Trois boutons « On My Way / Start / Finish », horodatage automatique. | 49 |
| 93 | F/S | Housecall Pro | Listes sous ces boutons, « incomplet » affiché tant que non finies ; coche, texte, conforme/signalé/échec, photo. | 49 |
| 94 | F | Housecall Pro | « En route » envoie un SMS (pas de courriel) nommant le technicien ; décochable par intervention. | 48 |
| 95 | F | Housecall Pro | Demande d'avis par courriel et SMS après « terminé » ou paiement ; exige l'appli Reviews. | 48, 50 |

## Ce qui revient (comptage sur résumés ; 0 auteur utilisateur)
| thème | points | produits distincts | langues |
|---|---|---|---|
| Information automatique du client par événement/étape (SMS/courriel) | 7, 45-49, 56, 70, 82-85, 94 | 6 (Odoo, Jobber, ServiceTitan, Praxedo, Synchroteam, Housecall) ; Salesforce : notifications au technicien surtout | EN, FR |
| Compte rendu structuré avec photos + signature, PDF envoyé | 22-23, 38-44, 63-65, 72, 76-78, 85, 88-89 | 6 (pas trouvé pour Housecall hors signature) | EN, FR |
| Champs/formulaires obligatoires qui bloquent la clôture | 57, 62, 64, 77, 87, 93 | 4 à 5 | EN, FR |
| Planification visuelle : glisser-déposer, non affectées, carte | 34-36, 53, 67, 80 | 4 | EN, FR |
| Demande client en libre-service, convertible en intervention | 1, 28-30, 70, 81, 90-91 | 5 | EN, FR |
| Relance après intervention (avis, sondage) | 27, 48-52, 95 | 3 | EN |
| Qualification par type/priorité/garantie | 8, 16, 58-61 | 2 | EN |

## À garder / à éviter (petit installateur solaire)
À garder :
- Une demande = un objet avec un statut clair, convertible en intervention en un geste, sans ressaisie (13, 31, 33). Problème : demandes WhatsApp/téléphone perdues ou recopiées.
- Ne PAS reproduire la perte d'information à la conversion (32) : reporter description et photos.
- Pile « à planifier » visible et affectation en un geste (34, 35, 53). Problème : tickets qui dorment sans date.
- Type de demande qui préremplit priorité et texte, et distinction garantie / reprise liée à l'intervention d'origine (59, 60, 16). Problème : garantie oubliée, client facturé à tort, reprises non mesurées.
- Clôture bloquée avec liste de ce qui manque (62, 87) ; peu de champs obligatoires. Problème : comptes rendus incomplets.
- Signature, photos, PDF au client sans repasser au bureau (65, 72, 85) ; option sans prix (24).
- Brouillon hors ligne sûr (42) ; éviter la perte silencieuse (43, 73-75). Problème : toitures et sites sans réseau.
- Message « en route » à un toucher (45, 94) et message de clôture avec le compte rendu (85). Problème : appels « vous arrivez quand ? ».
- Échéance visible qui rougit, simple (10). Problème : retards non vus.
À éviter :
- SLA à critères multiples et politiques de planification automatique (8, 9, 67) : complexité sans besoin à petite équipe (jugement de la lane, aucun chiffre).
- Demandes d'avis répétées et doublons de messages (51, 52).
- Fonctions qui dépendent d'un module payant ou de crédits sans le dire (86, 95).

## Contre-argument
- L'automatisation des messages n'est pas universellement active : elle dépend de numéro SMS, crédits, applis ou réglages (46, 56, 86, 95), et peut être coupée par intervention (94).
- La réservation automatique n'est pas la règle : Jobber et Housecall gardent un mode avec revue manuelle (28, 90).
- Aucune recherche n'a été faite exprès contre le thème dominant (budget épuisé) : pas de source disant que ces messages nuisent ou ne servent pas.

## Non couvert
- Aucune page lue : rien n'est vérifié.
- Voix d'utilisateurs (forums, avis) : hors de la question, non cherchées.
- Odoo : doc officielle du mobile technicien (carte, chronomètre) non trouvée ; contradiction de version non tranchée entre « tâche depuis le ticket » (19.0, pt 13) et « créneaux dans Planning » (20.0/master, pt 14).
- ServiceTitan : prise de réclamation et enquête de satisfaction après intervention non trouvées.
- Salesforce : envoi du rapport par courriel et relance après intervention non trouvés.
- Praxedo côté bureau : surtout marketing ; Synchroteam : prise de demande client non trouvée.
- Relance commerciale d'entretien récurrent après intervention : non cherchée.

## Sources refusées
- www.odoo.com : ouverture de la page [1] par WebFetch refusée (hôte hors du réseau autorisé de la session). Aucun autre essai, sur aucun site.
