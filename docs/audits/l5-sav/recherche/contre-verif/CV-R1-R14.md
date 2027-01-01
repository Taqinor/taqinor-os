# Contre-vérification de R1-field-service.md et R14-petites-equipes-tour2.md (01/01/2027)

Points contrôlés : 59 (chiffres 17, principaux 36, échantillon 6). Verdicts : CONFIRME 49 · PARTIEL 10 · FAUX 0 · ILLISIBLE 0 · SANS-SOURCE 0.

| Fichier | Points | Chiffres | Principaux | Échantillon | CONFIRME | PARTIEL |
|---|---|---|---|---|---|---|
| R1 | 43 | 10 | 28 | 5 | 37 | 6 |
| R14 | 16 | 7 | 8 | 1 | 12 | 4 |

Méthode : pages rouvertes par `WebFetch` (réponses résumées par un petit modèle ; citations redemandées mot pour mot quand il le fallait).
Le guide Praxedo (PDF illisible pour le résumé) a été lu dans le fichier enregistré par `WebFetch` lui-même.

**Laissés de côté (R1, dépassement des 45)** : principaux cités seulement dans « Ce qui revient » et non contrôlés :
22, 28, 29, 30, 36, 38, 41, 46, 49, 56, 58, 59, 63, 80, 81, 82, 89, 90, 93, 96, 99. Les comptes de produits de ce tableau ne sont donc pas vérifiés.
Gardés : tous les chiffres, tous les points des lignes « à garder », les points « à éviter » (7, 9, 20, 47, 52, 95), plus 57 et 76.
Échantillon R1 : 2, 12, 19, 66, 100. Échantillon R14 : 32.

| Fichier | Point | Règle | URL rouverte | Verdict | Ce que dit la page (citation, date) | Correction à porter |
|---|---|---|---|---|---|---|
| R1 | 1 | chiffre | https://www.odoo.com/documentation/19.0/applications/services/helpdesk/overview/receiving_tickets.html | CONFIRME | Trois canaux : Email Alias, Live Chat, Website Form ; v19.0 | — |
| R1 | 2 | échantillon | même | CONFIRME | « the subject line becomes the title of a new » ticket ; corps en description et fil | — |
| R1 | 6 | chiffre | https://www.odoo.com/documentation/19.0/applications/services/helpdesk.html | CONFIRME | « Each user has an equal number of open tickets » ; aussi par étiquettes | — |
| R1 | 7 | principal | https://www.odoo.com/documentation/19.0/applications/essentials/stages.html + fil forum (11) | CONFIRME | « a preconfigured email is automatically sent to the customer » ; SMS à crédits | — |
| R1 | 8 | chiffre | https://www.odoo.com/documentation/19.0/applications/services/helpdesk/overview/sla.html | PARTIEL | Priorité en étoiles, une à trois ; « only applied after the priority level has been updated » | « 1 à 3 étoiles » EST confirmé : retirer « non confirmé ». |
| R1 | 9 | principal | même | CONFIRME | « Any stage assigned to a team may be selected for the Reach Stage field. » ; étapes exclues | — |
| R1 | 10 | principal | même (suite de page) | CONFIRME | « the creation date of the ticket, as well as the targeted working hours » ; étiquette rouge conservée | — |
| R1 | 12 | échantillon | https://www.odoo.com/documentation/19.0/applications/services/helpdesk/advanced/after_sales.html | CONFIRME | « may result in the installation of additional modules or applications » | — |
| R1 | 13 | principal | même | CONFIRME | « click Plan Intervention to open the Create a Field Service task pop-up window » | — |
| R1 | 16 | principal | même + https://www.odoo.com/documentation/20.0/applications/inventory_and_mrp/repairs/repair_orders.html | PARTIEL | « if this box is checked, the sale price for all products from the repair order are set to zero » | La page après-vente dit bien les prix mis à zéro : retirer « lignes à zéro non dit ». |
| R1 | 19 | échantillon | https://www.odoo.com/documentation/19.0/applications/services/field_service/product_management.html | PARTIEL | « useful for field technicians who keep a supply on the go in their van » | La page parle bien de la camionnette (entrepôt par défaut de l'utilisateur) : corriger « rien sur un stock de camionnette ». |
| R1 | 20 | principal | https://www.odoo.com/documentation/19.0/applications/services/field_service/worksheets.html | CONFIRME | « automatically installs the Studio app, which may impact your price plan » | — |
| R1 | 23 | principal | https://www.odoo.com/documentation/20.0/applications/services/planning/field_service.html | PARTIEL | « Click the Customer Preview smart button on the shift form to access the report, » puis « Sign Report » | L'aperçu avant signature EST décrit : retirer « non confirmé ». |
| R1 | 24 | principal | même | CONFIRME | « enable Hide prices on customer report » | « pas en 19 » non contrôlé. |
| R1 | 27 | chiffre | https://www.odoo.com/documentation/15.0/applications/services/helpdesk/overview/ratings.html | CONFIRME | Courriel à l'étape de clôture ; affichage portail réglé à part (v15) | — |
| R1 | 31 | principal | https://help.getjobber.com/hc/en-us/articles/360005363854-Using-Assessments-to-Schedule-and-Convert-Work-Requests | CONFIRME | « convert the request to a quote or job, leave as ‘Action Required’, or Archive it » ; 08/12/2026 | — |
| R1 | 32 | principal | https://help.getjobber.com/en/articles/converting-a-request-to-a-quote-or-job/ | PARTIEL | « does not transfer into the line items or any part of the quote directly » ; 01/12/2026 | La page dit que la demande reste visible dans un tiroir à côté du devis ou de l'intervention : retirer « non dit ». La ligne « à garder » qui s'y appuie doit le préciser. |
| R1 | 33 | principal | https://help.getjobber.com/hc/en-us/articles/115009737048-Request-Basics | CONFIRME | « This is a final status for a request. » ; 08/12/2026 | — |
| R1 | 34 | principal | https://help.getjobber.com/hc/en-us/articles/36628696269975-Schedule-Overview-New-Schedule | CONFIRME | « have not yet been assigned a specific date or time » ; tiroir et tri ; 15/12/2026 | Le glisser depuis le tiroir reste non explicite, comme écrit. |
| R1 | 35 | principal | même | CONFIRME | « open spots will appear on the schedule in white » ; réaffectation en masse | — |
| R1 | 39 | chiffre | https://help.getjobber.com/hc/en-us/articles/115009740048-Checklists | PARTIEL | « Images can be marked up with drawings, shapes, and text directly from the app. » ; 10/12/2026 | Chiffres exacts (10 fichiers, 50 Mo, rafale de 10). Les photos SONT annotables : retirer « Annotables non dit ». |
| R1 | 42 | principal | https://help.getjobber.com/en/articles/use-the-jobber-app-offline/ | CONFIRME | « The app stores your entries on your device and syncs them when you reconnect. » ; onglet Failed | — |
| R1 | 44 | principal | Checklists (ci-dessus) | CONFIRME | « The sent form will always be the last saved version of your form. » | — |
| R1 | 45 | chiffre | https://help.getjobber.com/hc/en-us/articles/7448087796631-On-My-Way-Text-Messages-in-the-Jobber-App | CONFIRME | 5 à 60 min (liste exacte) ; Connect, Grow, Plus ; US, CA, UK ; 02/12/2026 | — |
| R1 | 47 | principal | https://help.getjobber.com/hc/en-us/articles/360033608974-Assessment-and-Visit-Reminders | CONFIRME | « will only send if you specify a reminder time » ; US, CA, UK ; 21/12/2026 | — |
| R1 | 48 | chiffre | https://help.getjobber.com/hc/en-us/articles/115009739988-Job-Follow-ups | CONFIRME | « Job follow-ups are sent by email only. » ; 0 à 10 ; 21/12/2026 | Préciser : « à chaque clôture » seulement si l'envoi automatique est activé. |
| R1 | 50 | chiffre | https://help.getjobber.com/en/articles/reviews-marketing-tools/ | CONFIRME | « 3 days later at 1:30 PM », puis 5 jours ; si pas de clic ; 21/12/2026 | — |
| R1 | 51 | chiffre | même | CONFIRME | Une demande par client tous les 6 mois | — |
| R1 | 52 | principal | même | CONFIRME | Mettre « Job follow-up » sur OFF pour éviter le doublon | — |
| R1 | 53 | principal | https://help.servicetitan.com/docs/dispatch-track-your-technicians | CONFIRME | Menu « Select Technician » ; glisser « by dragging the appointment to its new time » ; 15/10/2026 | — |
| R1 | 57 | principal | https://help.servicetitan.com/docs/trigger-technician-forms | CONFIRME | « it does not affect the job workflow » ; 15/10/2026, « stale » | — |
| R1 | 60 | principal | https://help.servicetitan.com/how-to/book-recall-warranty | CONFIRME | « recall and warranty jobs are automatically linked to the original job » ; non facturés ; 22/12/2026 | — |
| R1 | 62 | principal | https://help.servicetitan.com/v1/docs/complete-a-job-in-fma + /docs/complete-the-work-in-the-field | CONFIRME | « There are a few things that block a job from being completed » ; 18/12/2026 | La page 31b ne confirme le blocage que pour les formulaires obligatoires. |
| R1 | 66 | échantillon | https://help.servicetitan.com/v1/docs/add-estimates-notes-and-more-to-completed-jobs-in-fma | CONFIRME | Devis, notes, médias, bons d'achat, formulaires ; 28/10/2026 | — |
| R1 | 76 | principal | https://info.praxedo.fr/hubfs/Product%20Marketing/Guide%20Premiers%20pas%20Technicien.pdf?hsLang=fr | CONFIRME | « Après cette étape, vous ne pourrez plus modifier le compte rendu. » (capture) ; version 2026 | — |
| R1 | 77 | principal | même | CONFIRME | « Les champs dotés d’une astérisque * sont obligatoires. » | — |
| R1 | 78 | principal | https://www.clubic.com/telecharger-fiche632962-praxedo.html | CONFIRME | « générer en PDF et transmettre automatiquement » selon les paramètres ; 30/12/2026 | — |
| R1 | 94 | principal | https://help.housecallpro.com/en/articles/357613-customer-notifications-overview | CONFIRME | « This notification will not be sent via email. » ; décochable ; 17/11/2026 | — |
| R1 | 95 | principal | même + https://help.housecallpro.com/en/articles/14171435-customer-notifications-in-settings | CONFIRME | Courriel et SMS après clôture si appli Reviews ; « after job completion and/or payment » ; 03/09/2026 | — |
| R1 | 97 | principal | Checklists (ci-dessus) | CONFIRME | « complete the visit and leave the checklist unfinished » | Dit pour l'application mobile. |
| R1 | 98 | principal | https://trailhead.salesforce.com/content/learn/modules/field-service-mobile/access-your-office-on-your-phone | CONFIRME | « offline priming » ; synchronisation au retour du réseau ; page de formation | — |
| R1 | 100 | échantillon | guide Praxedo (ci-dessus) | CONFIRME | « comptabiliser votre temps de trajet vers l’intervention » | — |
| R1 | 101 | chiffre | https://clevertap.com/blog/sms-notifications-survey/ | CONFIRME | 1 000 adultes US, 26/03/2021, 25 % ; « just looking for logistical messages » ; maj 30/01/2025 | — |
| R14 | 12 | principal | https://support.servicem8.com/help-center/desktop/basics/using-action-required-to-keep-on-top-of-jobs-and-scheduling | PARTIEL | « from both the Online Dashboard and the ServiceM8 mobile app » | La liste EXISTE sur mobile : remplacer « non vérifiée ». Elle comprend aussi les messages clients sans réponse. |
| R14 | 13 | chiffre | https://support.servicem8.com/hc/en-us/articles/4415122014479-Queues-overview | CONFIRME | « All jobs in queues have expiry dates. » ; exemple 2 jours / 3 jours ; non datée | — |
| R14 | 14 | principal | page Action Required (ci-dessus) | CONFIRME | « Your goal should be to keep the Action Required list empty. » ; point rouge absent | — |
| R14 | 15 | principal | https://help.getjobber.com/en/articles/jobs-list-page-and-key-metrics/ | CONFIRME | « still active, but they have no more upcoming visits » ; 02/12/2026 | — |
| R14 | 16 | principal | https://help.housecallpro.com/en/articles/2981393-open-work-section | PARTIEL | « Owner/admins will not see their employee's open work, only their own. » ; 21/01/2026 | Le bandeau « Needs Attention » montre à CHACUN (dirigeant compris) ses travaux assignés, sur mobile. Ne pas écrire « pas sur celle du dirigeant » : il n'y voit pas ceux des autres. La phrase citée sur le dirigeant porte sur « Open Work ». Corriger aussi la 3e ligne « à garder ». |
| R14 | 23 | principal | https://www.zoho.com/fsm/whatsapp.html | CONFIRME | « Use the WhatsApp web interface to respond to customer queries instantly. » ; rappels, fin de travail ; aucun groupe | — |
| R14 | 27 | chiffre | https://www.prometheusgroup.com/learning-center/why-field-technicians-resist-mobile-maintenance-apps-prometheus-group | CONFIRME | « consistently lose to paper » ; 15 champs ; « three taps or fewer » ; non datée | — |
| R14 | 28 | chiffre | https://xoi.io/blog/avoid-tech-failures-choose-solutions-your-technicians-will-actually-use | CONFIRME | « the service tech is rarely involved in choosing it » ; pilote, 30 jours ; 04/04/2018 | La phrase citée est d'une analyste (Frost & Sullivan) reprise par XOi. |
| R14 | 29 | chiffre | https://www.salesforce.com/news/?p=86059 | PARTIEL | Plus de 7 h par semaine ; 81 % heures sup. administratives au moins mensuelles ; titre : autre 81 % (agents IA) ; 09/04/2025 | Ajouter la portée : estimation déclarée de 350 techniciens et artisans des ÉTATS-UNIS, enquête d'éditeur. Le « à revérifier » est levé. |
| R14 | 31 | principal | https://news.ycombinator.com/item?id=13483984 | CONFIRME | « via email, phone call, text message, whatsapp, what the so many different ways! » ; 25/01/2017 | — |
| R14 | 32 | échantillon | https://support.servicem8.com/hc/en-us/articles/200272544-How-do-I-see-my-ServiceM8-schedule-in-Google-Calendar | CONFIRME | « You are not able to make changes to your ServiceM8 schedule in Google Calendar » ; pas en temps réel | — |
| R14 | 33 | chiffre | https://researchonline.lse.ac.uk/id/eprint/128847 | CONFIRME | « assimilative, adaptive, or resistive actions » ; étude de trois ans ; 2025 ; taille non dite | — |
| R14 | 34 | principal | https://fnh.ma/articles/digisav | CONFIRME | « de manière manuelle ou via des outils non intégrés » ; PDG d'IS Tech ; 27/10/2025 | — |
| R14 | 35 | principal | https://www.mangoapps.com/articles/why-technicians-work-around-field-service-software | CONFIRME | « Field technician adoption isn't a training problem. » ; bureau, identifiant, réseau, e-mail ; 29/09/2026 | — |
| R14 | 36 | chiffre | https://forum.heatinghelp.com/discussion/139521/my-wife-is-either-going-to-cry | PARTIEL | « has lots of glitches » ; 01/2012. A10 : directeur d'une agence d'une entreprise de 74 employés, répartition par le siège | Faits exacts, mais A10 n'est PAS une équipe de 2 à 10 techniciens : le dire (aussi dans « Ce qui revient »). |
| R14 | 37 | chiffre | https://www.electricaltimes.co.uk/uk-tradespeople-losing-ten-working-weeks-a-year-to-admin-they-could-automate-survey-finds/ | CONFIRME | « surveyed 167 UK small business owner-operators online in March 2026 » ; 13 % artisans, 77 % le soir ; 23/03/2026 | — |

## Échantillon
- R1 : 5 points (2, 12, 19, 66, 100), 0 FAUX (4 CONFIRME, 1 PARTIEL).
- R14 : 1 point (32), 0 FAUX ; les 15 autres points lus relevaient des règles « chiffre » ou « principal ».
- Aucun lot à reprendre.
- Motif à signaler dans R1 : les PARTIEL 8, 16, 19, 23, 32, 39 viennent tous d'un « non dit / non confirmé » alors que la page le dit.
  Les autres mentions « non dit » de R1 méritent la même prudence avant de fonder une décision.

## Texte adressé aux agents
Aucun observé dans les réponses obtenues.
