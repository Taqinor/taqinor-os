# R3 — Comment fonctionnent les boîtes d'approbation (axe : fonctions)

Date de lecture : 01/01/2027. Lane R3, campagne L5 « accueil + approbations ».

## AVERTISSEMENT — aucune page n'a pu être lue

Les quatre essais `WebFetch` ont échoué (hôtes non résolus : `help.sap.com`, `www.odoo.com`,
`learn.microsoft.com` deux fois). L'outil a demandé de ne pas essayer d'autres sites : aucune autre page n'a été
tentée et rien n'a été contourné.

**Tous les points ci-dessous sont donc « extrait seul ». Selon le brief, ils ne fondent rien tant que la page n'est
pas ouverte.** Les « citations » viennent des synthèses rendues par `WebSearch` : leur fidélité mot pour mot n'est
pas vérifiée, et le rattachement d'une citation à une adresse est déduit du titre du lien quand la synthèse ne le
précisait pas. Pour reprendre : autoriser ces domaines dans les réglages réseau de la session, puis relire.

## Points

Toutes les lignes : « extrait seul », page « non datée » sauf mention.

### Éditeurs (E)

| id | type | affirmation | citation (synthèse de recherche) | adresse |
|---|---|---|---|---|
| R3-01 | E | SAP My Inbox : « claim » réserve la tâche, les autres destinataires ne la voient plus. | "makes you its processor while other recipients no longer see it" | https://help.sap.com/docs/SAP_S4HANA_ON-PREMISE/3b2c091e13434f9ab2fb53d147ba5e9f/c452a58982194252a17903ec3957458d.html |
| R3-02 | E | SAP : « suspend » reporte une tâche, qui revient à la date choisie. | "suspended tasks are accessible from the My Outbox tile" | même page (rattachement déduit) |
| R3-03 | E | SAP : « forward » envoie à un autre approbateur ; la liste des destinataires possibles est configurable. | "custom conditions and a list of possible recipients when forwarding tasks can be defined" | https://help.sap.com/docs/SAP_S4HANA_CLOUD/0e602d466b99490187fcbb30d1dc897c/10e7e36908184328aab7d5007d9ecb13.html |
| R3-04 | E | SAP : règles de remplacement pour absences prévues ou imprévues. | "substitution rules can be created for planned or unplanned absences" | https://help.sap.com/doc/fioritech/1.0/en-US/attachments/3362178363/Managing_Substitutions_in_My_Inbox_2.0.pdf (guide de 2016) |
| R3-05 | E | SAP : actions de masse sur des tâches de même type, activées par défaut (paramètre de tuile `massAction`). | "process several tasks of the same type at the same time" | https://help.sap.com/docs/SAP_FIORI/d2c296c4f32d4f2a9e3752f58d5ef222/ae7b53864fe34b558de3fc1b98f00eec.html |
| R3-06 | E | SAP : en validation de masse, le détail complet de certaines pièces d'achat peut manquer. | "complete data for purchase orders, purchase requisition and contracts do not appear" | https://userapps.support.sap.com/sap/support/knowledge/en/3130484 (rattachement déduit) |
| R3-07 | E | SAP : la validation de masse des écritures de groupe est limitée à 100. | "mass approval is limited to 100 entries" | base de connaissances SAP, article exact non établi |
| R3-08 | E | Odoo Studio 19 : l'étape désigne des approbateurs et/ou un groupe ; une activité est créée pour chacun. | "Approvers to specify one or several users; Approver Group to specify one user group" | https://www.odoo.com/documentation/19.0/applications/studio/approval_rules.html |
| R3-09 | E | Odoo Studio 19 : délégation des droits à d'autres utilisateurs, avec date de fin et notification facultatives. | "Delegate their approval rights to one or several users for all records" | même page |
| R3-10 | E | Odoo Studio 19 : on approuve ou refuse depuis l'avatar près du bouton, on peut révoquer, tout est tracé au chatter. | "An approval entry is also created every time a Studio approval-related action is performed" (rattachement déduit) | même page |
| R3-11 | E | Odoo Approvals 20 : un approbateur peut retirer sa décision ; le statut redevient « To Approve ». | paraphrase seulement | https://www.odoo.com/documentation/20.0/applications/hr/approvals.html |
| R3-12 | E | Odoo Dépenses 19 : refuser ouvre une fenêtre où le motif est obligatoire. | paraphrase seulement | https://www.odoo.com/documentation/19.0/applications/finance/expenses/approve_expenses.html |
| R3-13 | E | Salesforce : la section « Items to Approve » de l'accueil porte Approve, Reject, Reassign sur chaque demande. | "She has buttons for each pending request: Approve, Reject, and Reassign" | https://trailhead.salesforce.com/content/learn/modules/approval-process-for-public-sector-solutions/manage-approval-requests |
| R3-14 | E | Salesforce : on décide en répondant à l'e-mail (1re ligne = décision, 2e = commentaire), si l'administrateur l'active. | paraphrase ; mots acceptés « approve, yes, reject, no » | https://resources.docs.salesforce.com/196/latest/en-us/sfdc/pdf/salesforce_email_approval_faq.pdf (ancien, version 196) |
| R3-15 | E | Salesforce : le délégué peut approuver ou refuser, pas réaffecter. | "Delegates can only approve or reject, not reassign" | https://help.salesforce.com/s/articleView?id=approvals_users.htm&language=en_US&type=5 (rattachement déduit) |
| R3-16 | E | Salesforce : le délégué peut ne pas voir les demandes dans sa liste d'accueil. | "delegated approvers can't view pending approval records in the Items to Approve list" | https://help.salesforce.com/s/articleView?id=000385979&language=en_US&type=1 |
| R3-17 | E | Salesforce mobile : notification push, ouvrir, approuver ou refuser avec commentaire facultatif ; pas de réaffectation. | paraphrase seulement | https://help.salesforce.com/s/articleView?id=000387352&language=en_US&type=1 ; https://help.salesforce.com/s/articleView?id=limits_mobile_sf1_approvals.htm&language=en_US&type=5 |
| R3-18 | E | Salesforce : le demandeur peut rappeler une demande en cours, selon la configuration. | paraphrase seulement | https://help.salesforce.com/s/articleView?language=en_US&id=platform.approvals_users_recall.htm&type=5 |
| R3-19 | E | Teams : on répond depuis la carte du fil ou l'application Approvals ; une notification arrive. | paraphrase seulement | https://learn.microsoft.com/power-automate/teams/respond-to-approvals-in-teams |
| R3-20 | E | Power Automate : l'approbateur peut réaffecter ; la demande reste « Pending » ; l'auteur du flux peut annuler tant que personne n'a répondu. | paraphrase seulement | https://learn.microsoft.com/en-us/training/modules/approvals-power-automate/3-respond (rattachement déduit) |
| R3-21 | E | Microsoft : l'absence avec suppléant, et suppléant de secours, passe par le kit Approvals (composant à installer). | paraphrase seulement | https://learn.microsoft.com/en-us/power-automate/guidance/business-approvals-templates/setup-out-of-office-and-delegation |
| R3-22 | E | Business Central : délégation automatique au suppléant 1, 2 ou 5 jours après l'envoi (« Delegate After »). | "Delegate After" | https://learn.microsoft.com/en-nz/dynamics365/business-central/across-how-to-create-workflows (rattachement déduit) |
| R3-23 | E | Ramp : rappel en message privé Slack 2 jours après l'attribution, puis 3 jours après ; bouton « Remind » pour relancer. | paraphrase seulement | https://support.ramp.com/setting-up-spend-request-approvals/ ; https://support.ramp.com/hc/en-us/articles/360059886634-Reviewing-reimbursements |
| R3-24 | E | Ramp : approbateur délégué (offre Plus) ; le titulaire garde ses droits et ses notifications. | paraphrase seulement | https://support.ramp.com/hc/en-us/articles/16777041497363-Delegate-approvers |
| R3-25 | E | Ramp : validation en lot par cases à cocher (web) ; sur carte, « Request changes » pour demander des précisions. | paraphrase seulement | https://support.ramp.com/hc/en-us/articles/4417421399699-Reviewing-transactions-from-Ramp-cards |
| R3-26 | E | Spendesk mobile : demandes groupées par demandeur, groupe approuvable en un geste. | "Pending requests are grouped by requester." | https://helpcenter.spendesk.com/en/articles/4179663-approve-a-request-on-the-mobile-app |
| R3-27 | E | Spendesk : motif obligatoire pour refuser une note de frais ; le refus d'un achat est définitif. | paraphrase seulement | http://helpcenter.spendesk.com/en/articles/4119415-approve-or-reject-an-expense-claim-ao-approver-only ; https://helpcenter.spendesk.com/en/articles/9730306-procurement-approvals |
| R3-28 | E | Spendesk : décision dans Slack, motif choisi au refus, décision enregistrée dans l'outil (page marketing). | paraphrase seulement | https://www.spendesk.com/integrations/slack/ |
| R3-29 | E | Expensify : refus de plusieurs rapports avec un motif unique ; les rapports repassent en brouillon. | paraphrase seulement | https://help.expensify.com/articles/new-expensify/reports-and-expenses/Expense-and-Report-Actions (rattachement déduit) |
| R3-30 | E | Expensify : « Hold » met une dépense en attente avec motif pendant qu'on cherche l'information ; le reste peut être approuvé. | "Hold temporarily delays approval of an individual expense while more information is needed" | https://help.expensify.com/articles/new-expensify/expenses-&-payments/Approve-expenses.html (rattachement déduit) |
| R3-31 | E | Expensify : « Vacation delegate » avec date de fin facultative ; les rapports sont redirigés. | paraphrase seulement | https://help.expensify.com/articles/new-expensify/settings/Delegate-when-out-of-office |
| R3-32 | E | BILL : sur mobile, glisser à droite pour approuver, à gauche pour refuser (factures). | paraphrase seulement | https://help.bill.com/direct/s/article/115005898363 ; .../115005898203 |
| R3-33 | E | BILL : approbation en lot des factures, mais aucun refus en lot ; motif demandé au refus. | paraphrase seulement | mêmes pages |
| R3-34 | E | Payhawk : mode absence qui renvoie les demandes en attente aux délégués. | "Requests pending approval by the out-of-office start date will be resent" | https://help.payhawk.com/en/articles/6848021-enabling-and-disabling-the-out-of-office-mode |
| R3-35 | E | Payhawk : au retour, les demandes non traitées reviennent au responsable habituel. | « les demandes non traitées reviendront au responsable habituel » | https://payhawk.com/fr/blog/approuver-depenses-en-cas-absence |
| R3-36 | E | Payhawk : approbation en lot sur le web ; motif consigné en commentaire et dans l'historique ; demandeur prévenu par push et e-mail. | "logged as a comment under Activity > Comments and recorded under Activity > Workflow" | https://help.payhawk.com/en/articles/5190290-approving-and-declining-expense-requests-from-the-payhawk-inbox (rattachement déduit) ; .../9060738 |
| R3-37 | E | Payhawk : approbateur introuvable ou parti = repli, au pire vers les administrateurs. | paraphrase seulement | https://help.payhawk.com/en/articles/9262930-workflow-fallbacks |
| R3-38 | E | Pleo : seules les dépenses jugées conformes par l'IA s'approuvent en lot. | paraphrase seulement | https://help.pleo.io/en/support/solutions/articles/103000370241-ai-expense-review |
| R3-39 | E | Qonto : au-delà d'un seuil, second approbateur ; on ne valide pas son propre paiement. | « La personne qui prépare le paiement est automatiquement empêchée de valider sa propre demande » | https://qonto.com/fr/blog/tpe-pme/guides-outils/travail-equipe-virements-qonto (rattachement déduit) |
| R3-40 | E | JSM : boutons Approve/Decline facultatifs dans l'e-mail, avec niveau de sécurité réglable. | paraphrase seulement | https://community.atlassian.com/forums/Jira-Service-Management-articles/Announcing-approval-by-email-in-Jira-Service-Management/ba-p/1678334 |
| R3-41 | E | JSM : message privé Slack avec boutons ; le message garde la trace de la décision. | "anyone who needs to approve a request receives a direct message from Assist" | https://support.atlassian.com/jira-service-management-cloud/docs/work-on-issues-in-slack/ |
| R3-42 | E | Slack (développeurs) : retirer les boutons après décision et prévenir le demandeur. | "prevents further interactions with the buttons after one of them were clicked" | https://api.slack.com/best-practices/blueprints/approval-workflows |
| R3-43 | E | ServiceNow : plusieurs demandes regroupées dans un seul e-mail, décision par réponse. | "Multiple requests for the same approver can be combined into one email if enabled" | https://www.servicenow.com/docs/r/order-management/sales-and-order-management/setting-up-approval-notifications.html |

### Voix d'utilisateurs (U) — auteurs non identifiés (fils non ouverts)

| id | problème derrière la demande | extrait | fil | langue |
|---|---|---|---|---|
| R3-44 | L'étape 2 ne parvient à personne : ni réaffectation ni e-mail. | "the leave request not assigned to the leave manager and email not sent" | Odoo forum, https://odoo.com/forum/help-1/re-assign-the-leave-request-to-the-leave-manager-and-notify-him-by-email-286480 (rattachement déduit) | en |
| R3-45 | L'utilisateur ne sait pas si le responsable est prévenu d'une commande à valider. | "Does the manager get an automatic approval notification Email to approve?" | https://www.odoo.com/forum/purchases-10/purchase-order-approval-process-168265 | en |
| R3-46 | On veut voir sans chercher ce qui attend sa validation. | titre du fil : « how to get chat or email notification for stuff waiting for my approval » | https://www.odoo.com/forum/help-1/how-to-get-chat-or-email-notification-for-stuff-waiting-for-my-approval-in-odoo-11-154548 | en |
| R3-47 | L'e-mail perdu et la cloche vidée : la demande devient introuvable. | "managers often lose the approval email in their inbox and are unable to see it in their bell icon" | Oracle, https://community.oracle.com/CustomerConnect/discussion/843600/ (rattachement déduit) | en |
| R3-48 | La demande reste ouverte, oubliée. | paraphrase : « people forget and the request just sits there » | https://www.jotform.com/answers/3642006-workflow-approvals | en |
| R3-49 | La validation de masse sert à valider sans lire. | "Most of users use \"Mass approval\" for \"Blind approval\"" | https://archive.sap.com/discussions/thread/3799629 (rattachement déduit ; fil de 2015) | en |

Comptes : « demande sans notification ou introuvable » = R3-44, 45, 46, 47 (4 fils, au plus 4 auteurs, identités non
vérifiées) ; « oubli, demande qui dort » = R3-48 (anecdote) ; « validation aveugle en lot » = R3-49 (anecdote).
Aucune voix en français ni en arabe. Aucune raison de départ trouvée. Concernant le contournement, le seul relevé
est une règle quotidienne de relance (fil Atlassian,
https://community.atlassian.com/t5/Jira-Service-Management/Want-to-know-any-notification-to-be-sent-to-approvers-till-those/qaq-p/2222240, rattachement déduit).

### Tiers (T)

| id | affirmation | réserve |
|---|---|---|
| R3-50 | Ancker et al. 2017, 112 cliniciens de premier recours : chaque rappel supplémentaire dans la même visite, 30 % d'acceptation en moins. | Source de seconde main (https://nationalcioreview.com/?p=81597 ou billet voisin, rattachement non établi). Porte sur des rappels cliniques, PAS sur des approbations. Ne pas citer sans l'article d'origine. |
| R3-51 | Infor Anael (fr) : approbateur déclaré absent remplacé par un délégué, demandes en attente recalculées avec nouvelle échéance. (Documentation éditeur, classée ici faute de lien sûr.) | https://docs.infor.com/anaelfws/4.6/fr-fr/useradminlist/Workflow%20des%20BAP_D_l%C3%A9gation_V4R6_1.0_72461.pdf (adresse reconstituée par la synthèse : à vérifier) |

P : aucun.

## Ce que disent les sources (toutes en « extrait seul »)

1. La décision sur la ligne ou la carte, sans ouvrir, est courante : Approve/Reject (et parfois Reassign) sur
   l'accueil, la carte de conversation ou l'e-mail (R3-13, 19, 40, 41). **Ce qu'affiche exactement une ligne
   (colonnes) n'est établi pour aucun produit.**
2. Approuver en lot existe souvent ; refuser en lot est plus rare ou encadré (R3-05, 25, 32, 33, 29).
3. Le lot est borné par précaution : même type (R3-05), plafond (R3-07), éléments jugés conformes (R3-38),
   groupés par demandeur (R3-26).
4. Le lot cache du détail et invite à valider sans lire (R3-06, R3-49).
5. Le motif de refus est obligatoire chez plusieurs outils de dépense et dans Odoo Dépenses (R3-12, 27, 29, 33) ;
   le commentaire est facultatif sur Salesforce mobile (R3-17).
6. « Demander un complément » n'est pas un simple refus : mise en attente motivée (R3-30), « Request changes »
   (R3-25), retour en brouillon (R3-29), report daté (R3-02).
7. L'absence est traitée par un suppléant désigné, souvent avec dates (R3-04, 09, 24, 31, 34) ; un repli
   automatique existe aussi (R3-22, 37).
8. La suppléance a des pièges : le délégué ne voit pas la liste (R3-16), ne peut pas réaffecter (R3-15), et le
   sort des demandes déjà en attente doit être défini (R3-34, 35, 51).
9. Les relances automatiques ne vont pas de soi : Ramp les fixe à J+2 puis J+3 (R3-23) ; selon des réponses
   communautaires, Teams et JSM demandent une automatisation à construire (pages
   https://learn.microsoft.com/en-us/answers/questions/5954819/ et fil Atlassian cité plus haut).
10. Les notifications actionnables (e-mail, chat, push) sont répandues, mais souvent à activer par
    l'administrateur (R3-14, 40, 41, 43), et des utilisateurs signalent des notifications absentes (R3-44, 47).
11. La trace est attachée à l'objet : chatter, historique d'approbation, commentaires, message Slack mis à jour
    (R3-10, 18, 36, 41, 42).
12. Garde-fous : pas d'auto-approbation, second approbateur au-delà d'un seuil (R3-39 ; Pleo interdit aussi de
    relire ses propres dépenses, page exacte non établie).
13. Gestes tactiles : glisser chez BILL (R3-32), appui long pour sélectionner dans BILL Spend & Expense
    (https://help.bill.com/direct/s/article/6142390).

## Produits étudiés en profondeur (« profondeur » limitée aux extraits)

| Produit | À garder (problème résolu) | À éviter |
|---|---|---|
| SAP My Inbox | Claim (deux personnes traitent la même demande) ; report daté (pas encore décidable) ; remplacement prévu ou imprévu (absence). | Lot sans le détail des pièces (R3-06) ; fonctions dépendant de la configuration (bouton de lot absent, KBA 3342282 ou 2424121, non lus). |
| Odoo (Approvals + Studio) | Activité créée par approbateur (savoir que c'est à moi) ; délégation datée ; révocation et retrait (erreur de clic) ; motif obligatoire au refus (Dépenses). | Deux mécanismes distincts avec des comportements différents ; e-mail non garanti selon les voix (R3-44, 45). |
| Salesforce | Décision depuis l'accueil, l'e-mail, le mobile (rapidité) ; rappel par le demandeur. | Délégué aveugle sur la liste (R3-16) ; mobile sans réaffectation (R3-17). |
| Microsoft Teams / Power Automate | Décision dans la conversation ; réaffectation ; annulation par le demandeur tant que sans réponse. | Absence, relances et lot non natifs : kit ou flux à construire (R3-21 ; https://learn.microsoft.com/en-us/answers/questions/5645049/). |

## Contre-arguments

- « Le lot est un progrès » : contredit par R3-49 (validation aveugle) et R3-06 (détail manquant).
- « Un motif unique suffit pour un refus en lot » (Expensify, R3-29) : Payhawk refuserait le retour en lot parce que
  chaque retour exige son propre motif (synthèse de la recherche Pleo, page
  https://payhawk.com/help/approving-and-declining-expenses-from-the-expenses-app, non lue).
- Contre « il faut relancer beaucoup » : R3-50 (fatigue des rappels), domaine différent, seconde main.

## Zones minces

- Contenu exact d'une ligne (colonnes, montant, ancienneté) : aucun produit. À établir : pages R3-01, R3-13,
  et captures des centres d'aide.
- Escalade après délai : seulement Business Central, Concur (via la recherche française) et un article tiers.
- Push avec décision directement depuis la notification système (sans ouvrir) : non établi pour aucun produit.
- Qonto : refus, motif, lot, mobile non trouvés (`help.qonto.com/en/articles/4359560` à lire).
- Pleo : refus, commentaire, délégation, Slack non établis.
- Validation hors ligne : non cherchée.
- Gain chiffré d'une boîte d'approbation (temps, délai) : aucune preuve trouvée.
- Voix d'utilisateurs : faibles, anglais seulement ; recherches française et arabe sans voix d'utilisateur.

## Sources qui ont refusé (échec d'accès depuis la session, pas un refus du site)

| adresse | message |
|---|---|
| https://help.sap.com/doc/898a926b052548beb49841a2732700bb/1610%20002/en-US/f510145761df5e38e10000000a44147b.html | getaddrinfo ENOTFOUND help.sap.com |
| https://www.odoo.com/documentation/19.0/applications/hr/approvals.html | getaddrinfo ENOTFOUND www.odoo.com |
| https://learn.microsoft.com/en-us/power-automate/teams/respond-to-approvals-in-teams | getaddrinfo ENOTFOUND learn.microsoft.com |
| https://learn.microsoft.com/en-us/power-automate/approvals-howto | getaddrinfo ENOTFOUND learn.microsoft.com |

Domaines à autoriser pour relire : help.sap.com, www.odoo.com, learn.microsoft.com, help.salesforce.com,
support.ramp.com, helpcenter.spendesk.com, help.expensify.com, help.bill.com, help.payhawk.com,
support.atlassian.com.

## Compte

- Recherches : 25 / 25.
- Pages lues : 0 (4 essais échoués).
- Points : E 43, U 6, T 2, P 0 (51 au total).
- Langues des recherches : anglais, français (2), arabe (1). Points issus de sources : anglais, quelques-uns en
  français ; aucun en arabe retenu.
