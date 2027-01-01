# R3 — Comment fonctionnent les boîtes d'approbation (axe : fonctions)

Tour 1 bis, pages lues le 01/01/2027. Lane R3, campagne L5 « accueil + approbations ».

Lecture des citations : la plupart viennent de `WebFetch`, qui fait passer la page par un petit modèle ; elles sont
reprises telles qu'il les a rendues entre guillemets. Les pages Microsoft Learn (hors forums) et les deux PDF (SAP,
Salesforce) ont été vus directement. « paraphrase » = pas de phrase exacte reçue.
Types : E = documentation officielle ; U = voix d'utilisateur ; T = tiers ; P = page commerciale d'un vendeur
(poids bas). Toutes les lignes des tableaux « Points lus » sont « page lue ».

## Points lus — éditeurs (E) et pages commerciales (P)

### SAP Fiori My Inbox

| id | type | affirmation | citation | adresse | date |
|---|---|---|---|---|---|
| R3-02 | E | Les tâches suspendues se retrouvent dans la tuile Outbox. Le retour à une date choisie n'est pas écrit sur la page (piste corrigée). | "View the completed tasks and suspended tasks from Outbox tile." | https://help.sap.com/doc/898a926b052548beb49841a2732700bb/1610%20002/en-US/f510145761df5e38e10000000a44147b.html | non datée (version 1610) |
| R3-52 | E | Gestes standards sans réglage côté serveur : prendre, libérer, transmettre ; aussi commentaires et pièces jointes. | "Perform the standard actions (for example, claim, release, or forward a request)." / "View and add comments." | même adresse | non datée |
| R3-05 | E | Actions de masse sur des tâches de même type. « Activées par défaut » n'est pas confirmé. | "Perform mass actions, that is, process several tasks of the same type at the same time." | même adresse | non datée |
| R3-04 | E | Remplaçants pour absences prévues ou imprévues, avec groupe de tâches et période (début, fin). | "In My Inbox, substitution rules can be created for planned or unplanned absences." | https://help.sap.com/doc/fioritech/1.0/en-US/attachments/3362178363/Managing_Substitutions_in_My_Inbox_2.0.pdf | 02/02/2017 |
| R3-53 | E | Captures : la tuile porte un compteur ; chaque ligne montre titre, demandeur, priorité ; le détail montre date de création, notes, pièces jointes, historique ; en bas Approve, Reject, Claim, Forward, Suspend, Open Task. | paraphrase de captures (figures 1 et 2) | même PDF, pages 6 et 7 | 02/02/2017 |
| R3-54 | E | Le remplaçant voit toutes les tâches ; ce qu'il peut exécuter dépend de ses droits à lui. | "The nominated substitute will see all tasks of the users workflow inbox." | https://userapps.support.sap.com/sap/support/knowledge/en/2490102 | non datée |
| R3-55 | E | Le bouton de masse peut manquer selon la configuration (`massAction=false`, « Quick approve »). | titre : "Mass action and approval not available in My Inbox" | https://userapps.support.sap.com/sap/support/knowledge/en/3130484 (lecture partielle, article complet réservé) | non datée |

### Odoo (Approvals, Studio, Dépenses)

| id | type | affirmation | citation | adresse | date |
|---|---|---|---|---|---|
| R3-08 | E | Studio : une activité est créée pour chaque approbateur désigné quand son accord est demandé. | "An activity is created for all users set as Approvers when their approval is requested." | https://www.odoo.com/documentation/19.0/applications/studio/approval_rules.html | non datée (v19) |
| R3-09 | E | Délégation par les seuls approbateurs nommés, pour tous les enregistrements, avec date de fin et personnes à prévenir. | "Until when they will have approval rights (forever if left empty)." | même page | v19 |
| R3-10 | E | Approuver ou refuser depuis l'avatar près du bouton ; révoquer sa décision ; trace dans le chatter. Aucun motif de refus n'est mentionné. | "Approvals are tracked in the record's chatter." | même page | v19 |
| R3-59 | E | « Exclusive Approval » : qui approuve une étape ne peut pas approuver une autre étape du même enregistrement. | "a user who approves a step cannot approve another step for the same record" | même page | v19 |
| R3-11 | E | Approvals 20 : l'approbateur retire sa décision avec « Withdraw » ; elle redevient en attente. | "An approver who already approved or refused a request can click the Withdraw button to cancel their decision." | https://www.odoo.com/documentation/20.0/applications/hr/approvals.html | v20 |
| R3-58 | E | Chaque approbateur reçoit une activité et peut agir depuis le chatter ; un seul refus suffit à refuser la demande. | "each approver receives an activity to approve the request." | même page | v20 |
| R3-57 | E | La liste « Approvals to Review » ne montre que les demandes soumises où l'on est approbateur, par ordre alphabétique. La page ne dit rien d'un motif. | "Only submitted requests that the user is assigned as an approver for appear in the Approvals to Review dashboard" | https://www.odoo.com/documentation/19.0/applications/hr/approvals.html | v19 |
| R3-12 | E | Dépenses : sans motif, impossible de refuser. | "A reason must be entered in the Reason field, or the expense cannot be refused." | https://www.odoo.com/documentation/19.0/applications/finance/expenses/approve_expenses.html | v19 |
| R3-56 | E | Dépenses : approbation en lot par cases à cocher, mais refus un par un et pas depuis le tableau « à traiter ». | "Expenses can only be refused individually, and not from the Expenses to Process dashboard." | même page | v19 |

### Salesforce

| id | type | affirmation | citation | adresse | date |
|---|---|---|---|---|---|
| R3-13 | E | L'accueil a « Items to Approve » ; chaque demande porte Approve, Reject, Reassign. | "Salima can view all her pending approval requests in the Items to Approve section." | https://trailhead.salesforce.com/content/learn/modules/approval-process-for-public-sector-solutions/manage-approval-requests | non datée |
| R3-14 | E | Si l'administrateur l'active : on décide en répondant à l'e-mail (1re ligne approve/approved/yes/reject/rejected/no, 2e ligne commentaire). Fonction ancienne. | "you can approve or reject approval requests by responding to the email notification." | https://resources.docs.salesforce.com/196/latest/en-us/sfdc/pdf/salesforce_email_approval_faq.pdf | 01/07/2015 |
| R3-61 | E | Une demande par e-mail ne se traite qu'une fois ; le second qui répond reçoit une erreur. Le droit « API Enabled » est exigé. | "An email approval request can only be processed once." | même PDF | 01/07/2015 |
| R3-16 | E | Le délégué ne voit pas les demandes dans « Items to Approve » ; contournements : e-mails aux délégués ou vue de liste. | "only users directly assigned as approvers can see records in the Items to Approve list" | https://help.salesforce.com/s/articleView?id=000385979&language=en_US&type=1 | non datée |
| R3-17 | E | Mobile : notification push, ouvrir, Approve ou Reject, commentaire facultatif ; il faut parfois rafraîchir pour voir le statut. « Pas de réaffectation » n'est pas écrit (piste corrigée). | "Viewing an approval gives you the option to Approve or Reject the request, and add optional comments." | https://help.salesforce.com/s/articleView?id=000387352&language=en_US&type=1 | non datée |
| R3-60 | E | Mobile : pas de notification d'approbation aux files ni aux délégués ; on ne répond pas depuis Chatter. | "In the Salesforce mobile app, you can’t respond to approval requests from Chatter." | https://help.salesforce.com/s/articleView?id=limits_mobile_sf1_approvals.htm&language=en_US&type=5 | non datée |

### Microsoft Teams / Power Automate, Business Central

| id | type | affirmation | citation | adresse | date (mise à jour) |
|---|---|---|---|---|---|
| R3-19 | E | Décision depuis la carte de la conversation ou l'application Approvals : « View details », puis approuver ou rejeter avec commentaire ; la carte se met à jour. | "You can also include comments with your decision." | https://learn.microsoft.com/en-us/power-automate/teams/respond-to-approvals-in-teams | 29/10/2026 |
| R3-20 | E | L'approbateur peut réaffecter ; le demandeur ne peut pas réaffecter mais peut annuler ; l'auteur du flux peut annuler tant que personne n'a répondu. « Reste Pending » n'est pas écrit. | "if you are the requester, you cannot reassign the approval request. However, you can **Cancel** the approval request" | https://learn.microsoft.com/en-us/power-automate/approvals-howto (servie aussi quand on demande la page « setup-out-of-office-and-delegation ») | 29/10/2026 |
| R3-63 | E | Après une réponse par e-mail Outlook, le corps du message change pour empêcher une seconde décision. | "It updates to ensure that you don't approve or reject multiple times." | https://learn.microsoft.com/en-us/training/modules/approvals-power-automate/3-respond | 27/10/2026 |
| R3-62 | E | Limite : répondre par e-mail ou par le centre d'actions ne met pas à jour la carte Teams envoyée par un flux. | "If the approver responds through the email notification or through the approval action center, the card in Microsoft Teams doesn't auto-update." | https://learn.microsoft.com/en-us/power-automate/approvals-known-issues | 29/10/2026 |
| R3-64 | E | Un flux attend 28 jours puis échoue ; la demande reste, orpheline, à supprimer à la main. | "An approval flow can wait for 28 days." | même page | 29/10/2026 |
| R3-65 | E | Autre page officielle : les étapes en attente expirent après 30 jours (contradiction avec R3-64). | "After 30 days, any pending steps will time out." | https://learn.microsoft.com/en-us/training/modules/approvals-power-automate/5-issues-limits | 27/10/2026 |
| R3-66 | E | Relance manuelle par le demandeur (« follow up ») vers ceux qui n'ont pas répondu. | "Notifications are sent to any recipients who have yet to respond." | https://support.microsoft.com/en-US/Teams/free/follow-up-on-your-approval-requests-in-microsoft-teams | non datée |
| R3-22 | E | Business Central : délégation automatique au suppléant 1, 2 ou 5 jours après la demande ; une échéance en jours se règle aussi. | "You can select to automatically delegate one, two, or five days after the date when the approval was requested." | https://learn.microsoft.com/en-us/dynamics365/business-central/across-how-to-create-workflows | 26/10/2026 |

### Ramp

| id | type | affirmation | citation | adresse | date |
|---|---|---|---|---|---|
| R3-23 | E | Rappels automatiques à l'approbateur en message privé Slack, listés à 2 jours et à 3 jours après l'attribution (l'enchaînement n'est pas décrit). | "A reminder 3 days after you were assigned an approval step: DM" | https://support.ramp.com/setting-up-spend-request-approvals/ | non datée |
| R3-24 | E | Approbateur délégué (offre Plus) ; le titulaire garde ses droits et notifications ; la délégation ne se limite pas à un type. | "Delegation can't be limited to certain approval types." | https://support.ramp.com/hc/en-us/articles/16777041497363-Delegate-approvers | non datée |
| R3-25 | E | Cartes : approbation en lot par cases à cocher ou par groupe ; après un rejet, on peut demander des changements, ce qui ouvre un échange par e-mail. | "Ramp also allows you to make bulk approvals by selecting the empty checkboxes or checkboxes for an entire group." | https://support.ramp.com/hc/en-us/articles/4417421399699-Reviewing-transactions-from-Ramp-cards | non datée |
| R3-67 | E | Relance manuelle des responsables, une fois par jour et par approbateur. | "You can send a reminder to each approver once per day." | https://support.ramp.com/hc/en-us/articles/360059886634-Reviewing-reimbursements | non datée |
| R3-68 | E | Remboursements : approbation en lot (qui lance le paiement) ; au refus, la note est facultative. | "You can reject the reimbursement request with an optional note that's sent to the employee." | même page | non datée |

### Spendesk

| id | type | affirmation | citation | adresse | date |
|---|---|---|---|---|---|
| R3-26 | E | Mobile : demandes groupées par demandeur ; « Approve all » en un geste ; glisser pour approuver sans ouvrir ; motif demandé au refus. | "Tap Approve all to approve every request in the group with a single tap." | https://helpcenter.spendesk.com/en/articles/4179663-approve-a-request-on-the-mobile-app | 06/11/2026 |
| R3-27 | E | Note de frais : motif obligatoire au refus ; l'approbateur peut corriger le montant. « Refus d'achat définitif » n'apparaît pas sur la page achats (piste corrigée). | "Enter a reason when denying a request. This field is mandatory." | https://helpcenter.spendesk.com/en/articles/4119415-approve-or-reject-an-expense-claim | 29/10/2026 |
| R3-69 | E | Une note approuvée par erreur (« dans un lot ») ne peut pas revenir à l'étape précédente. | paraphrase de la page | même page | 29/10/2026 |
| R3-70 | E | L'approbateur reçoit aussi un e-mail hebdomadaire des notes en attente. | "Approvers also receive a weekly email listing pending expense claims." | même page | 29/10/2026 |
| R3-28 | P | Approuver ou refuser dans Slack, décision enregistrée dans l'outil. « Motif choisi au refus » n'est pas confirmé. | "Spendesk allows managers to approve or deny purchase requests directly in Slack" | https://www.spendesk.com/integrations/slack/ | non datée |

### Expensify

| id | type | affirmation | citation | adresse | date |
|---|---|---|---|---|---|
| R3-29 | E | « Reject » renvoie le rapport entier au déposant ou à l'approbateur précédent, motif obligatoire. Le refus en lot n'est pas mentionné (piste corrigée). | "Returns the entire report to the submitter or a previous approver with a required reason." | https://help.expensify.com/articles/new-expensify/reports-and-expenses/Expense-and-Report-Actions | non datée |
| R3-30 | E | « Hold » met une seule dépense en attente tant qu'il manque une information. | "Temporarily delay approval of the individual expense if more information is needed." | https://help.expensify.com/articles/new-expensify/expenses-&-payments/Approve-expenses.html | non datée |
| R3-74 | E | « Unapprove » annule une approbation tant que le rapport n'est ni réapprouvé ni payé. | "Reverts the approval if the report hasn’t been re-approved or paid." | page « Expense-and-Report-Actions » ci-dessus | non datée |
| R3-31 | E | Délégué de vacances : les rapports sont redirigés ; date de retrait automatique facultative ; actions tracées. Le sort des rapports déjà en attente n'est pas dit. | "any reports sent to you for approval will be automatically redirected to your delegate." | https://help.expensify.com/articles/new-expensify/settings/Delegate-when-out-of-office | non datée |

### Payhawk, Qonto

| id | type | affirmation | citation | adresse | date |
|---|---|---|---|---|---|
| R3-34 | E | Mode absence : les demandes en attente à la date de début sont renvoyées aux délégués. | "Requests that are pending approval by the out-of-office start date will be resent" | https://payhawk.com/help/enabling-and-disabling-the-out-of-office-mode | 30/12/2026 |
| R3-35 | P | Remplaçant désigné pour une période ; au retour, le non traité revient au responsable. | « Une fois la période d’absence terminée, les demandes non traitées reviendront au responsable habituel. » | https://payhawk.com/fr/blog/approuver-depenses-en-cas-absence | 12/05/2023, modifié 10/12/2026 |
| R3-36 | E | Boîte « Requests to me > Pending » (web et mobile) ; le motif est consigné dans le journal d'activité. La page ne parle pas de lot (piste corrigée). | "The reason for your action is logged in the Activity section of the expense." | https://payhawk.com/help/approving-and-declining-expense-requests-from-the-payhawk-inbox | 30/12/2026 |
| R3-71 | E | Retour : push et e-mail au demandeur ; rejet : e-mail seulement ; le motif figure dans l'avis. | "If you return an expense, the requester will receive a push notification on their phone and an email." | même page | 30/12/2026 |
| R3-72 | E | La demande affiche le budget lié et des alertes de dépassement, ou un écart entre bon de commande et facture. | paraphrase de la page | même page | 30/12/2026 |
| R3-73 | E | Application Dépenses (web) : approbation en lot et retour en lot, avec le même motif pour toute la sélection. | "The same reason is used for all selected expenses." | https://payhawk.com/help/approving-and-declining-expenses-from-the-expenses-app | 30/12/2026 |
| R3-37 | E | Approbateur parti : retiré de l'étape ; s'il était seul, la demande revient au déposant ; sans approbateur identifiable ni repli, elle va aux administrateurs. | "Fallbacks act as backup approvers when the defined approver is not available." | https://payhawk.com/help/workflow-fallbacks | 30/12/2026 |
| R3-39 | P | Virement préparé = en attente de validation par le titulaire ou un administrateur, qui valide ou rejette, motif « si besoin » ; l'initiateur peut annuler. Auto-validation interdite et seuil : absents de la page (piste corrigée). | « Chaque demande créée est soumise à la validation du titulaire ou d’un administrateur du compte Qonto. » | https://qonto.com/fr/blog/tpe-pme/guides-outils/travail-equipe-virements-qonto | 03/02/2026 |

## Points lus — voix d'utilisateurs (U)

Toutes en anglais.

| id | pseudonyme | date | problème derrière la demande | citation ou paraphrase | fil |
|---|---|---|---|---|---|
| R3-48 | apochuski | 05/01/2022 | La demande dort parce que l'approbateur oublie. | "Sometimes people forget to approve or deny and the open request just kind of sits there." | https://www.jotform.com/answers/3642006-workflow-approvals |
| R3-75 | Mohamad Saiful Bin Saadon | 23/07/2026 | La nouvelle demande se noie dans la cloche. | "assign approver might not notice the new approval request if the notification at 'Activity' to many." | https://learn.microsoft.com/en-us/answers/questions/5954819/ |
| R3-76 | swignall | 05/05/2021 | Rien ne relance un approbateur qui n'a pas agi. | "I want it to also send reminder emails if the 'Assigned to' person has not actioned their email." | https://techcommunity.microsoft.com/discussions/powerappflow/set-reminder-emails-until-approval-email-has-been-actioned/2326049 |
| R3-46 | Timo Sivula | non datée | Être prévenu de ce qui attend sa validation (notes de frais, congés). | paraphrase de la page | https://www.odoo.com/forum/help-1/how-to-get-chat-or-email-notification-for-stuff-waiting-for-my-approval-in-odoo-11-154548 |
| R3-45 | Punit Shetty | non datée | Ne sait pas si le responsable est prévenu d'une commande à valider. | paraphrase de la page (une réponse propose un module tiers) | https://www.odoo.com/forum/purchases-10/purchase-order-approval-process-168265 |
| R3-44 | « Test » | non datée | La deuxième étape ne parvient à personne : ni réaffectation ni e-mail. | paraphrase de la page | https://odoo.com/forum/help-1/re-assign-the-leave-request-to-the-leave-manager-and-notify-him-by-email-286480 |
| R3-77 | Ashley Cave | 03/12/2025 | Pas de lot natif pour reprendre un très grand nombre de fichiers déjà approuvés (reprise de données, pas un décideur). | paraphrase de la page | https://learn.microsoft.com/en-us/answers/questions/5645049/ |

Comptes par thème :
- « La demande passe inaperçue ou personne n'est prévenu ni relancé » : R3-48, 75, 76, 46, 45, 44 — **6 auteurs, 6 fils,
  3 familles de sites** (Microsoft, Odoo, Jotform), 2021-2026 pour les datés. Ce sont des questions de réglage autant
  que des plaintes. Anglais seulement.
- « Manque de lot » : R3-77 seul — anecdote.
- « Validation en lot sans lire » (R3-49) : fil non lu, plus aucun appui.
- Aucune voix en français ni en arabe ; aucune raison de départ trouvée.

## Points lus — tiers (T)

| id | affirmation | citation | adresse | date |
|---|---|---|---|---|
| R3-50 | Ancker et al. (BMC Med Inform Decis Mak 2017;17:36), 112 soignants : acceptation d'un rappel clinique en baisse d'environ 30 % par rappel supplémentaire dans la même consultation. Rappels cliniques, PAS des approbations. | "dropped by 30% for each additional reminder received per encounter." | https://pmc.ncbi.nlm.nih.gov/articles/PMC5387195/ | 10/04/2017 |
| R3-78 | Réponse d'un conseiller indépendant (forum Microsoft, pas une doc officielle) : l'application Approvals n'a pas de rappel automatique récurrent ; il faut Power Automate. | "the standard Approvals app in Microsoft Teams does not provide automatic recurring pop-up reminders for pending approval requests." | https://learn.microsoft.com/en-us/answers/questions/5954819/ | 24/07/2026 |

## Pistes non lues (« extrait seul », ne fondent rien)

| id | piste | adresse | pourquoi |
|---|---|---|---|
| R3-01 | SAP : « claim » retire la tâche aux autres destinataires. | https://help.sap.com/docs/SAP_S4HANA_ON-PREMISE/3b2c091e13434f9ab2fb53d147ba5e9f/c452a58982194252a17903ec3957458d.html | page vide (script) |
| R3-03 | SAP : liste configurable des destinataires d'un transfert. | https://help.sap.com/docs/SAP_S4HANA_CLOUD/0e602d466b99490187fcbb30d1dc897c/10e7e36908184328aab7d5007d9ecb13.html | non ouverte (même type de page vide) |
| R3-06 | SAP : détail incomplet en validation de masse. | KBA 3130484 | absent de la partie lisible |
| R3-07 | SAP : masse limitée à 100 écritures. | article exact jamais établi | non cherché |
| R3-15 | Salesforce : le délégué ne peut pas réaffecter. | https://help.salesforce.com/s/articleView?id=approvals_users.htm&language=en_US&type=5 | corps absent |
| R3-18 | Salesforce : le demandeur peut rappeler sa demande. | https://help.salesforce.com/s/articleView?id=platform.approvals_users_recall.htm&language=en_US&type=5 | seul le titre est lu (« Withdraw a Approval Request That Uses a Classic Approval Process ») |
| R3-21 | Microsoft : absence et suppléant de secours via le kit Approvals. | https://learn.microsoft.com/en-us/power-automate/guidance/business-approvals-templates/setup-out-of-office-and-delegation | l'adresse a rendu une autre page (R3-20) |
| R3-32 | BILL : glisser pour approuver ou refuser. | https://help.bill.com/direct/s/article/115005898363 | page vide |
| R3-33 | BILL : lot en approbation, pas en refus ; motif au refus. | .../115005898203 ; .../6142390 | pages vides |
| R3-38 | Pleo : seules les dépenses conformes s'approuvent en lot. | https://help.pleo.io/en/support/solutions/articles/103000370241-ai-expense-review | 403 |
| R3-40 | JSM : boutons dans l'e-mail. | https://community.atlassian.com/forums/Jira-Service-Management-articles/Announcing-approval-by-email-in-Jira-Service-Management/ba-p/1678334 | titre seul |
| R3-41 | JSM : message Slack avec boutons. | https://support.atlassian.com/jira-service-management-cloud/docs/work-on-issues-in-slack/ | menus seuls dans la partie lue |
| R3-42 | Slack : retirer les boutons après décision. | https://api.slack.com/best-practices/blueprints/approval-workflows | redirection vers une page d'exemples, non suivie |
| R3-43 | ServiceNow : demandes groupées en un e-mail. | https://www.servicenow.com/docs/r/order-management/sales-and-order-management/setting-up-approval-notifications.html | 404 |
| R3-47 | Oracle : e-mail perdu et cloche vidée, demande introuvable. | https://community.oracle.com/CustomerConnect/discussion/843600/ | 503 |
| R3-49 | SAP : lot utilisé pour « Blind approval ». | https://archive.sap.com/discussions/thread/3799629 | redirige vers answers.sap.com, 403 |
| R3-51 | Infor Anael : délégation et recalcul des échéances. | https://docs.infor.com/anaelfws/4.6/fr-fr/useradminlist/Workflow%20des%20BAP_D_l%C3%A9gation_V4R6_1.0_72461.pdf | aucun texte rendu |

## 1. Ce que disent les sources

1. Décider près de l'endroit où l'on est avertit est courant : accueil (R3-13), carte de conversation (R3-19, R3-28),
   e-mail (R3-14, R3-63), activité du chatter (R3-58).
2. Ce que voit le décideur varie : titre, demandeur, priorité, puis détail avec pièces et historique (SAP, R3-53) ;
   alertes de budget ou d'écart de facture (Payhawk, R3-72). Les gestes sont sur le détail chez SAP.
3. Le lot en approbation est fréquent (R3-05, 25, 26, 56, 68, 73). Le lot en refus est traité à part : interdit chez
   Odoo Dépenses (R3-56), motif unique chez Payhawk pour le retour (R3-73).
4. Le lot est cadré : même type (R3-05), groupé par demandeur (R3-26), activable par configuration (R3-55).
5. Le motif de refus est obligatoire chez Odoo Dépenses, Spendesk et Expensify (R3-12, 27, 29), facultatif chez Ramp
   remboursements et Salesforce mobile (R3-68, 17), « si besoin » chez Qonto (R3-39).
6. Entre oui et non il existe une attente ou un renvoi : Hold (R3-30), retour au déposant (R3-29, 71), demande de
   changements (R3-25), suspension (R3-02).
7. Le retrait d'une décision diffère : possible chez Odoo (R3-10, 11) et Expensify avant paiement (R3-74) ; une note
   approuvée ne revient pas en arrière chez Spendesk (R3-69).
8. L'absence se règle par un remplaçant, souvent daté (R3-04, 09, 31, 34, 35) ; le repli automatique existe aussi
   (R3-22, R3-37).
9. La suppléance a des pièges : le délégué Salesforce ne voit pas la liste et n'est pas notifié sur mobile
   (R3-16, 60) ; chez SAP il voit tout mais ses droits limitent ce qu'il fait (R3-54) ; Ramp ne limite pas par type
   (R3-24).
10. Relances : automatiques chez Ramp à 2 et 3 jours (R3-23), hebdomadaire chez Spendesk (R3-70) ; manuelles chez
    Ramp et Teams (R3-66, 67). Six auteurs disent que la demande passe inaperçue ou n'est pas relancée (R3-44, 45,
    46, 48, 75, 76).
11. Une décision prise par un canal doit fermer les autres : e-mail Salesforce traité une seule fois (R3-61), e-mail
    Outlook réécrit (R3-63), mais carte Teams non mise à jour dans certains cas (R3-62).
12. Une demande peut devenir orpheline : flux expiré et demande restée au centre d'actions (R3-64), approbateur parti
    (R3-37).
13. La trace est attachée à l'objet : chatter (R3-10), journal d'activité (R3-36), historique du délégué (R3-31).

## 2. Produits étudiés en profondeur

### SAP My Inbox (aide 1610, guide 2017, deux notes de support)
- À garder : remplaçant prévu ou imprévu avec période (absence) ; prendre / libérer une tâche (savoir qui la traite) ;
  détail avec notes, pièces et historique à côté de la liste (décider sans changer d'écran).
- À éviter : fonctions qui disparaissent selon la configuration (R3-55) ; remplacement qui demande un long
  paramétrage préalable (classes et profils de tâches, PDF chapitres 2 à 4).

### Odoo (Approvals, Studio, Dépenses)
- À garder : une activité par approbateur (savoir que c'est à moi) ; retrait de décision (erreur de clic) ;
  délégation avec date de fin ; motif obligatoire et refus un par un (le déposant sait quoi corriger) ;
  interdiction d'approuver deux étapes (contrôle croisé).
- À éviter : trois mécanismes avec des règles différentes (motif exigé dans Dépenses, non mentionné dans Approvals
  et Studio) ; délégation « pour toujours » si la date est vide (R3-09) ; liste rangée par ordre alphabétique plutôt
  que par urgence (R3-57, jugement de cette lane).

### Salesforce
- À garder : la file à traiter sur l'accueil avec les trois gestes (R3-13) ; une demande ne se traite qu'une fois
  (double décision).
- À éviter : délégué qui ne voit rien dans sa liste ni notification mobile (R3-16, 60) ; statut à rafraîchir à la
  main après décision (R3-17).

### Spendesk (avec Payhawk en regard)
- À garder : groupement par demandeur et « tout approuver » sur téléphone (peu de gestes) ; motif obligatoire au
  refus ; repli défini quand l'approbateur part (Payhawk, R3-37).
- À éviter : glisser ou lot qui approuve sans ouvrir (R3-26) alors qu'une note approuvée ne revient pas en arrière
  (R3-69) — risque déduit du rapprochement des deux pages, non prouvé par une voix.

## 3. Contre-arguments

- « Décider en un geste est un progrès » : contredit en partie par R3-56 (refus interdit en lot) et R3-69 (pas de
  retour après approbation).
- « Le refus en lot n'existe pas » (piste du tour précédent) : contredit par R3-73 (retour en lot chez Payhawk, motif
  unique). Ce retour n'est pas un rejet définitif.
- « Il faut relancer » : R3-50 suggère que les rappels répétés sont moins suivis, mais dans un autre domaine.
- « La validation en lot pousse à signer sans lire » : aucune preuve lue. Essayé : fil SAP 3799629 (403) et KBA
  3130484 (rien sur ce point).

## 4. Zones minces ou contradictoires

- Durée d'attente Power Automate : 28 jours (R3-64) contre 30 jours (R3-65). Les deux pages sont officielles.
- Colonnes exactes d'une ligne (montant, ancienneté) : seul SAP montre une ligne (capture de 2017). Sources qui
  l'établiraient : captures des centres d'aide Ramp, Spendesk, Payhawk.
- Décision directement dans la notification système, sans ouvrir l'application : établie nulle part.
- Validation hors ligne : non cherchée.
- Escalade après délai : seulement Business Central (R3-22).
- Annulation juste après coup (bouton « annuler » temporaire) : non trouvée.
- Gain chiffré d'une boîte d'approbation : aucune preuve.
- Qonto sur téléphone, lot, seuils : l'aide `help.qonto.com` doit être autorisée dans les réglages réseau.
- Voix en français et en arabe : aucune.

## 5. Sources qui ont refusé

| adresse | message |
|---|---|
| help.pleo.io (article « ai-expense-review ») | HTTP 403 |
| https://help.qonto.com/en/articles/4359560 | getaddrinfo ENOTFOUND (hôte hors des domaines autorisés ou inexistant) |
| https://answers.sap.com/questions/11957999/... | HTTP 403 |
| https://community.oracle.com/CustomerConnect/discussion/843600/ | HTTP 503 |
| help.sap.com/docs/... (S/4HANA on-premise) | page vide rendue par script (les PDF et pages `/doc/` se lisent) |
| help.bill.com : 115005898363, 6142390, 115005898203 | page vide (« CSS Error »). Trois adresses essayées, une de plus que la règle des deux |
| help.salesforce.com : approvals_users.htm, approvals_users_recall.htm | corps d'article absent (d'autres pages du même hôte se lisent) |
| community.atlassian.com : 1678334, 2222240 | titre seul |
| docs.infor.com (PDF délégation) | aucun texte rendu |
| www.servicenow.com (notifications d'approbation) ; payhawk.com/help/approving-and-declining-expenses-from-the-payhawk-inbox | HTTP 404 (la seconde adresse était une variante supposée par la lane, sans usage) |

### 5 bis. Textes adressés aux agents

Aucun relevé dans les pages lues.

## 6. Compte

- Recherches : 2 / 8.
- Pages lues avec contenu utilisable : 46 (dont 3 en partie : KBA 3130484, aide SAP 1610 rendue par le petit modèle,
  page achats Spendesk sans rapport avec la piste).
- Points LUS : 61 (E 49, U 7, T 2, P 3).
- Pistes restées non lues : 17 (total des ids : 78).
- Langues des points lus : anglais ; français pour 2 points (R3-35, R3-39) ; arabe aucun.
