# Notifications — tour 3 — lane N-fonctions (01/01/2027)
Sous-question : comment les outils décident-ils quoi notifier, à qui, par quel canal et quand ? (lieux neufs : stock,
approbations ERP, boîtes partagées et outils de tâches, web push sur téléphone, journal d'envoi et réglages imposés,
outils français).
Recherches web faites : 35 · Pages lues : 42 · Affirmations marquées « (résumé) » ci-dessous : 2 (T3-F-43, T3-F-44)

Limite de méthode : WebFetch rend chaque page à travers un petit modèle ; les citations sont celles que ce rendu donne
entre guillemets. À revérifier à l'œil avant de les afficher à un client.

## Sources ouvertes
(URL — titre — date — langue ; toutes « page lue »)
- https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/ — Web Push for Web Apps on iOS — 16/02/2023 — EN
- https://webkit.org/blog/16535/meet-declarative-web-push/ — Meet Declarative Web Push — 27/03/2025 — EN
- https://web.dev/articles/push-notifications-permissions-ux — Permission UX — non datée — EN
- https://developer.mozilla.org/en-US/docs/Web/API/Badging_API — MDN Badging API — 25/07/2024 — EN
- https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/showNotification — MDN — non datée — EN
- https://developer.chrome.com/blog/web-push-rate-limits — Web Push rate limits — 06/01/2026 — EN
- https://blog.google/chromium/automatic-notification-permission/?hl=en — retrait automatique de permission — 10/10/2025 — EN
- https://bugs.webkit.org/show_bug.cgi?id=273063 — bug abonnement iOS — 22/04/2024, modifié 30/07/2024 — EN
- https://developer.apple.com/forums/thread/728796 — fil « PWA push issues iOS 16.4+ » — 04/2023 à 02/2025 — EN
- https://help.sortly.com/hc/en-us/articles/38491563529499 — alertes Sortly — non datée — EN
- https://www.zoho.com/inventory/kb/items/item-reorder-notification.html — Zoho Inventory — non datée — EN
- https://help.zoho.com/portal/en/community/topic/function-32-schedule-low-stock-notifications-on-a-timely-basis-to-specific-users-of-the-organization — billet support Zoho — non datée — EN
- https://inflowinventory.com/support/cloud/can-inflow-notify-me-when-im-low-on-stock — inFlow — 10/08/2026 — EN
- https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/inventory/warehouses_storage/replenishment/reordering_rules.html — Odoo 18 — non datée — EN
- https://www.odoo.com/documentation/19.0/applications/general/email_communication/faq.html — Odoo 19 e-mails — non datée — EN
- https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N680983.html — NetSuite Saved Search Email — non datée
- https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N681274.html — NetSuite envoi planifié — non datée
- https://learn.microsoft.com/en-us/dynamics365/business-central/across-how-to-specify-when-and-how-to-receive-notifications — 31/10/2025 — EN
- https://learn.microsoft.com/en-us/dynamics365/business-central/across-how-use-approval-workflows — 02/03/2026 — EN
- https://learn.microsoft.com/en-us/dynamics365/fin-ops-core/fin-ops/organization-administration/configure-approval-step-workflow — 01/09/2026 — EN
- https://learn.microsoft.com/en-us/dynamics365/fin-ops-core/fin-ops/organization-administration/tasks/delegate-work-items-workflow — 01/09/2026 — EN
- https://userapps.support.sap.com/sap/support/knowledge/en/3756929 — SAP KBA (aperçu seul, suite derrière connexion) — non datée
- http://helpcenter.spendesk.com/en/articles/12356013-manage-and-change-approvers — Spendesk — 30/10/2026 — EN
- https://help.front.com/en/articles/2197 — Front absence — non datée — EN
- https://help.front.com/en/articles/2198 — Front abonnement — non datée — EN
- https://community.front.com/product-updates/keep-assignments-when-teammate-is-out-of-office-or-busy-3082 — 09/2025 à 10/2026
- https://www.intercom.com/help/en/articles/6522874-manage-teammate-inbox-status — Intercom — non datée — EN
- https://docs.helpscout.com/article/696-notifications — Help Scout — 05/12/2026 — EN
- https://support.atlassian.com/trello/docs/watching-cards-lists-and-boards/ — Trello — non datée — EN
- https://feedback.clickup.com/changelog/multitask-toolbar-disable-bulk-notifications — 22/02/2020 — EN
- https://feedback.clickup.com/feature-requests/p/add-an-api-option-to-suppress-task-assignment-notifications — 27/11/2026
- https://feedback.clickup.com/feature-requests/p/notification-schedule-ie-setting-notification-working-hours-slack-style — 2020-2026
- https://community.monday.com/ask-the-com/post/are-too-many-notifications-making-monday-com-less-helpful-OkBBE1eer9KK3Eo — « il y a 6 mois »
- https://support.microsoft.com/en-us/teams/notifications-settings/manage-notifications-in-microsoft-teams — non datée — EN
- https://support.microsoft.com/en-au/teams/notifications-settings/change-how-often-you-receive-missed-activity-emails-in-microsoft-teams — non datée
- https://support.microsoft.com/en-us/planner/stay-updated-with-notifications-in-planner — non datée — EN
- https://www.servicenow.com/docs/r/platform-administration/t_MakingANotificationMandatory.html — 10/09/2026 — EN
- https://help.mitti.com/006303 — ex-SafetyCulture, réglages imposés (redirection du serveur) — 02/04/2026 — EN
- https://www.intacct.com/ia/docs/en_AU/help_action/Administration/Admin_reports/email-delivery-log.htm — non datée — EN
- https://www.praxedo.com/product-tour/know-what-your-field-techs-are-up-to-in-real-time/ — Praxedo (page commerciale) — non datée
- https://www.obat.fr/devis-factures/ — Obat (page commerciale, lue en partie) — non datée — FR
- https://wiki.dolibarr.org/index.php/Module_Notification — 13/08/2024 — EN

## Sources refusées
(aucun contournement tenté)
- https://help.sortly.com/hc/en-us/articles/360009155191 — HTTP 404
- https://community.oracle.com/netsuite/english/discussion/4230151/4000-emails-this-morning — HTTP 503
- https://support.zendesk.com/hc/en-us/articles/4408823820954 — HTTP 403
- https://community.pennylane.com/tag/Circuit%20de%20validation — HTTP 403
- https://help.salesforce.com/apex/HTViewHelpDoc?id=email_logs.htm — page rendue sans l'article (menus seulement)
- https://support.google.com/a/answer/2623280 — redirection non suivie (non utilisée)

## Points de donnée

### Stock et réapprovisionnement
| n° | axe | produit | ce qui est dit | rôle | URL | date | lecture |
|---|---|---|---|---|---|---|---|
| T3-F-01 | F | Odoo 18 | Deux modes : auto (commande créée) ou manuel, visible sur un tableau : « replenishment dashboard when the forecasted quantity falls below a specified minimum » | éditeur | odoo.com reordering_rules (18.0) | non datée | page lue |
| T3-F-02 | F | Odoo 18 | « The scheduler is set to run once a day, by default. » La page ne décrit aucune alerte répétée de stock bas. | éditeur | idem | non datée | page lue |
| T3-F-03 | F,S | inFlow | Courriel de stock bas aux jours et heures choisis dans les réglages PERSONNELS ; tout décocher arrête. Seuil : « reorder point versus your current anticipated quantity » (commandes en cours comptées) | éditeur | inflowinventory.com support | 10/08/2026 | page lue |
| T3-F-04 | F | Zoho Inventory | « Whenever the item is low stock, you will receive an email notification. » Fréquence, répétition et arrêt non dits. | éditeur | zoho.com kb | non datée | page lue |
| T3-F-05 | F | Sortly | Seuil, péremption, objet créé ou déplacé ; destinataires choisis ; aucun réglage de répétition décrit | éditeur | help.sortly.com 38491563529499 | non datée | page lue |
| T3-F-06 | S | Sortly | Pas d'arrêt dans l'outil : « Email alerts can't be stopped from Sortly directly. » (renvoi aux filtres de la messagerie) | éditeur | idem | non datée | page lue |
| T3-F-07 | F | NetSuite | Envoi planifié ou à chaque changement ; les destinataires sont partagés : « if you enable both of them, recipients get both emails » | éditeur | section_N680983 | non datée | page lue |
| T3-F-08 | F | NetSuite | Anti-courriel vide, par case à DÉCOCHER : « disable the Send if No Results option » ; une correspondance par champ envoie à chacun ses seules lignes | éditeur | section_N681274 | non datée | page lue |

### Approbations : relance, escalade, délégation, absence
| n° | axe | produit | ce qui est dit | rôle | URL | date | lecture |
|---|---|---|---|---|---|---|---|
| T3-F-09 | F | Business Central | Relance des retards : une liste par approbateur, par une action à lancer ; « also sent to their approver and all the requesters » | éditeur | approval-workflows | 02/03/2026 | page lue |
| T3-F-10 | F | Business Central | Délégation à un remplaçant, puis supérieur direct, puis administrateur d'approbation, « in that order of priority » | éditeur | idem | 02/03/2026 | page lue |
| T3-F-11 | F,S | Business Central | Rythme du DESTINATAIRE, pas de l'émetteur (immédiat, quotidien, hebdo, mensuel) : « according to the notification settings for the receiver, not the sender » | éditeur | receive-notifications | 31/10/2025 | page lue |
| T3-F-12 | S | Business Central | Depuis toute notification reçue : « Change Notification Settings » | éditeur | idem | 31/10/2025 | page lue |
| T3-F-13 | F | Dynamics F&O | Chemin d'escalade ordonné avec délai par niveau et action finale (exemple : « Final action: Reject ») | éditeur | configure-approval-step | 01/09/2026 | page lue |
| T3-F-14 | F | Dynamics F&O | Délai compté sur le calendrier et la semaine de travail de l'organisation (heures ou jours) | éditeur | idem | 01/09/2026 | page lue |
| T3-F-15 | F | Dynamics F&O | Absence prévue : règle de délégation avec portée (tout, module, workflow), début, fin ; « automatically delegate new work items » | éditeur | delegate-work-items | 01/09/2026 | page lue |
| T3-F-16 | F | Spendesk | Délégation temporaire pour un congé, mais « existing pending requests will still require approval from the original approver » | éditeur | helpcenter.spendesk.com 12356013 | 30/10/2026 | page lue |
| T3-F-17 | F | SAP Flexible Workflow | Défaut signalé : « the flexible workflow deadline email is not triggered in a recurring manner » | support éditeur | SAP KBA 3756929 | non datée | page lue (aperçu) |

### Boîtes partagées, tâches : affectation, suivi, masse, absence
| n° | axe | produit | ce qui est dit | rôle | URL | date | lecture |
|---|---|---|---|---|---|---|---|
| T3-F-18 | F | Front | Absent : « Automatic assignments are paused, but other teammates can still manually assign conversations » | éditeur | help.front.com 2197 | non datée | page lue |
| T3-F-19 | F | Front | Ce qui est déjà affecté reste ; à réaffecter avant de partir | éditeur | idem | non datée | page lue |
| T3-F-20 | F | Front | Réglage qui garde l'affectation malgré l'absence ; un utilisateur : « my team gets unassigned 2–3 times a day » | utilisateur | community.front.com 3082 | 26/09/2025 | page lue |
| T3-F-21 | F | Front | Second utilisateur : le réglage devrait être « configured by teammate, rather than for the entire inbox » | utilisateur | idem | 24/10/2026 | page lue |
| T3-F-22 | F | Intercom | Absent avec « Reassign replies » : la conversation n'est réaffectée qu'à la réponse du client, « automatically reassigned » | éditeur | intercom.com 6522874 | non datée | page lue |
| T3-F-23 | F | Front | Suivre = tout voir ; désabonné, plus rien sauf mention, qui ramène « but not subscribe you » | éditeur | help.front.com 2198 | non datée | page lue |
| T3-F-24 | F,S | Trello | Être membre d'une carte abonne : « you will automatically be watching that card » ; mention et affectation notifient sans suivre | éditeur | support.atlassian.com trello | non datée | page lue |
| T3-F-25 | F | Help Scout | Deux choses ne se coupent pas dans la cloche : « @mentions and updates to conversations you're following » ; gardées 30 jours | éditeur | docs.helpscout.com 696 | 05/12/2026 | page lue |
| T3-F-26 | F | ClickUp | Problème : les modifications en masse inondaient les suiveurs ; réponse : « option to disable sending notifications for people watching those tasks » | éditeur | changelog | 22/02/2020 | page lue |
| T3-F-27 | F | ClickUp | Même problème par l'API : « users receiving hundreds of individual assignment notifications » (2 votes : anecdote) | intégrateur | feature-requests | 27/11/2026 | page lue |
| T3-F-28 | S | Teams | On suit un fil de fait en y répondant : « You'll automatically follow a thread if you replied in the thread. » | éditeur | support.microsoft.com teams | non datée | page lue |
| T3-F-29 | F | Teams | Courriel de rattrapage des activités manquées : « once every hour » par défaut, réglable ou coupable | éditeur | missed activity emails | non datée | page lue |
| T3-F-30 | F | Planner | L'affectation notifie l'affecté ; option séparée pour « late, due today, or due in the next 7 days » | éditeur | support.microsoft.com planner | non datée | page lue |
| T3-F-31 | S | ClickUp (voix) | Problème : recevoir hors travail. Demande d'horaires de notification, 55 votes, 10 contributeurs distincts : « mute/snooze notifications on the mobile app during after-work hours and weekends » | utilisateurs | feature-requests schedule | 2020-2026 | page lue |
| T3-F-32 | F,S | monday (voix) | « we've started treating every update as equally important » (un seul auteur lisible : anecdote) | utilisateur | community.monday.com | vers mi-2026 | page lue |

### Web push sur téléphone (application installée sur l'écran d'accueil)
| n° | axe | source | ce qui est dit | rôle | URL | date | lecture |
|---|---|---|---|---|---|---|---|
| T3-F-33 | F | WebKit | iOS : seulement après ajout à l'écran d'accueil, et sur un geste : « in response to direct user interaction » | éditeur | webkit 13878 | 16/02/2023 | page lue |
| T3-F-34 | F,S | WebKit | Les modes Concentration d'iOS s'appliquent ; réglage par application web dans les réglages Notifications ; badge d'icône possible | éditeur | idem | 16/02/2023 | page lue |
| T3-F-35 | S | web.dev | Écran d'explication à soi avant la demande du navigateur ; une fois bloqué : « your web app can't ask for permission again » | éditeur | web.dev | non datée | page lue |
| T3-F-36 | B,F | MDN | Badge : signaler un changement « without displaying a more distracting notification » ; pas partout (non Baseline) | référence | MDN Badging | 25/07/2024 | page lue |
| T3-F-37 | F | MDN | `tag` remplace une notification ; `renotify` faux par défaut ; `actions` = boutons (support par navigateur non établi) | référence | MDN showNotification | non datée | page lue |
| T3-F-38 | F | WebKit | Web push classique : push sans notification visible = « we revoke its push subscription » | éditeur | webkit 16535 | 27/03/2025 | page lue |
| T3-F-39 | F | WebKit bugzilla | Abonnement perdu sans action : « sometimes being revoked outside of user interaction » ; statut NEW | développeur | bug 273063 | 22/04/2024 | page lue |
| T3-F-40 | F | Forum Apple | Fil à 16 participants, aucune réponse d'Apple vue : « We receive 3 or 4 notifications and then they suddenly stop arriving. » | développeurs | thread 728796 | 09/2023 | page lue |
| T3-F-41 | F | Chrome | Retrait automatique de permission si peu d'engagement ET gros volume ; exception : « does not revoke notifications for any installed web apps » | éditeur | blog.google | 10/10/2025 | page lue |
| T3-F-42 | F | Chrome | « Less than 1% of all notifications receive any interaction from users. » ; les sites qui envoient moins « are actually seeing an increase in clicks » (source première : éditeur, méthode non détaillée) | éditeur | idem | 10/10/2025 | page lue |
| T3-F-43 | F | Soldo | Relecteur absent avec délégué : les deux reçoivent la relance | éditeur | support.soldo.com 24948261027474 | non datée | (résumé) |
| T3-F-44 | F | Odoo (modules tiers) | Un vendeur affirme que le cœur n'escalade pas les demandes ; intérêt commercial | vendeur | apps.odoo.com | non datée | (résumé) |

### Administrateur : ce qui est imposé, ce qui a été envoyé
| n° | axe | produit | ce qui est dit | rôle | URL | date | lecture |
|---|---|---|---|---|---|---|---|
| T3-F-45 | F | ServiceNow | Notification obligatoire : « prevent users from turning off or deleting a subscription to a notification » | éditeur | servicenow docs | 10/09/2026 | page lue |
| T3-F-46 | F,S | Mitti (SafetyCulture) | Réglages imposés par l'admin, immédiats ; « Users are not notified when an admin changes or enforces their notification settings. » | éditeur | help.mitti.com 006303 | 02/04/2026 | page lue |
| T3-F-47 | F | Mitti | Lever l'obligation ne rend pas les choix d'avant : « users' previous preferences are not restored » | éditeur | idem | 02/04/2026 | page lue |
| T3-F-48 | F,B | Sage Intacct | Journal d'envoi admin : échecs seuls par défaut, « Show all emails » ; statuts Sent, Warning, Error ; adresses rejetées et copie du message. « Sent » = au moins un destinataire atteint. | éditeur | email-delivery-log | non datée | page lue |
| T3-F-49 | F,S,B | Odoo 19 | L'état se lit SUR le document : « The icon turns red when delivery has failed for at least one recipient. » ; détail, renvoi ciblé, ignorer | éditeur | odoo email faq | non datée | page lue |

### Outils français
| n° | axe | produit | ce qui est dit | rôle | URL | date | lecture |
|---|---|---|---|---|---|---|---|
| T3-F-50 | F | Obat | « Nous vous avertissons des factures dues en retard et permettons de relancer vos clients très simplement. » | éditeur (page commerciale) | obat.fr/devis-factures | non datée | page lue |
| T3-F-51 | F | Praxedo | Intervention urgente affectée : « They are notified immediately, and their job schedule is automatically updated. » | éditeur (page commerciale) | praxedo.com | non datée | page lue |
| T3-F-52 | F | Dolibarr | « used to send notifications (by emails) when some Dolibarr events occurs » ; le wiki lu ne dit ni événements, ni destinataires, ni historique | wiki | wiki.dolibarr.org | 13/08/2024 | page lue |

## À garder / à éviter (produits regardés de près)
| produit | à garder (problème résolu) | à éviter (problème causé) |
|---|---|---|
| Odoo | Tableau de réapprovisionnement : l'état durable se consulte, sans message à chaque passage. Enveloppe rouge sur le document : l'échec se voit là où l'on travaille. | Détail d'erreur disponible seulement si le rebond a pu être traité. |
| inFlow | Jours et heures du courriel de stock choisis par la personne : le niveau qui reste bas arrive au moment où l'on commande. Quantité en commande comptée : pas d'alerte pour ce qui arrive. | Ce que contient un second envoi pour le même article n'est pas dit. |
| Sortly | Destinataires choisis alerte par alerte. | Aucun arrêt des courriels dans l'outil (T3-F-06). |
| NetSuite | Envoi personnalisé : chacun ne reçoit que ses lignes. | Deux déclencheurs cumulables sur les mêmes destinataires ; « pas de courriel vide » n'est pas le réglage visé d'évidence (case à décocher). |
| Business Central | Rythme choisi par le destinataire ; retard signalé aussi au demandeur ; remplaçant ordonné ; lien de réglage dans la notification. | La relance de retard est une action à lancer : sans elle (ou sans tâche planifiée, non décrite sur la page), rien ne part. |
| Dynamics F&O | Délais en temps de travail ; escalade avec fin définie ; absence datée et limitée à une portée. | Action finale automatique (rejet) : une décision prise par le silence. |
| Spendesk | Délégation que la personne retire elle-même au retour. | Les demandes déjà en attente restent chez l'absent (T3-F-16). |
| Front | Absent = plus d'affectation automatique, l'affectation manuelle reste ; mention sans abonnement. | Statut d'absence tiré des horaires qui désaffecte plusieurs fois par jour (T3-F-20). |
| ClickUp | Choix de ne pas notifier les suiveurs lors d'une action en masse. | Pas d'horaires de notification demandés depuis des années (T3-F-31). |
| Web push | Demande après un geste et une explication ; badge discret ; remplacement par `tag`. | Supposer que l'abonnement iPhone dure : prévoir contrôle et réabonnement, et un second canal. |
| Réglages imposés | Liste courte d'avis qu'on ne peut pas couper, bornée et visible. | Imposer en silence et perdre les choix d'avant (T3-F-46, 47). |

## Ce qui revient le plus
(comptes limités à ce qui a été lu)
1. L'absence est traitée par des mécanismes séparés des notifications (affectation, délégation) : Front, Intercom,
   Business Central, Dynamics F&O, Spendesk — 5 éditeurs, et 2 utilisateurs distincts (1 fil, EN).
2. Les push sur iPhone installé cessent d'arriver : 1 fil à 16 participants + 1 rapport de bug, EN.
3. Problème « je suis sollicité hors de mes heures » : 1 fil ClickUp, 10 contributeurs distincts, 2020-2026, EN.
4. Problème « une action en masse produit une rafale » : ClickUp (changelog 2020, demande 2026) — moins de 3 auteurs
   identifiables : anecdote confirmée par l'éditeur.
5. Le stock bas est surtout décrit comme un seuil ; aucune des 5 documentations lues (Odoo, inFlow, Zoho, Sortly,
   NetSuite) ne dit « une fois par franchissement, puis silence jusqu'au réapprovisionnement ».
6. Abonnement implicite (membre, réponse, mention) : Trello, Teams, Help Scout, Front — 4 éditeurs.

## Contre-argument
- Contre l'idée que le problème est l'excès : sur le web push iPhone, les développeurs se plaignent de l'inverse, des
  notifications qui cessent sans signe (T3-F-39, T3-F-40). Moins envoyer ne suffit pas, il faut savoir si cela arrive.
- Contre l'automatisme d'absence : la désaffectation automatique liée aux horaires gêne une équipe (T3-F-20).
- Contre un silence imposé : un contributeur ClickUp écrit « Notification overload is a real thing - though
  notifications are also really important. » (07/04/2020, reprise le 02/05/2026, T3-F-31, page lue).

## Zones minces
- Stock : comportement exact de répétition tant que le niveau reste bas — non établi (Katana, Cin7, Dolibarr « stock
  désiré », Odoo activités). Seul un essai sur compte réel le trancherait.
- Approbations : Odoo Approvals, SAP (substitution), Pennylane (403) non établis.
- Outils français : Sellsy, Axonaut, Pennylane, Batappli : aucune page d'aide lue ; Obat et Praxedo : pages
  commerciales seulement.
- Affectation en masse : aucune documentation lue ne dit qu'un outil regroupe N affectations en un seul message.
- Web push : boutons d'action sur iOS et Android, fiabilité Android (économie de batterie) — non vérifiés en page lue.
- Journal « qui a reçu quoi » pour la cloche et le push (pas l'e-mail) : rien lu ; Zendesk refusé (403).
- Jours fériés appliqués aux notifications (et non aux délais) : rien lu.
- Passation d'absence des notifications elles-mêmes (les avis de l'absent envoyés au remplaçant) : rien lu en page.

## Thèmes neufs par rapport aux tours 1 et 2
1. Un état qui dure (stock bas) se montre comme une liste à consulter ou un envoi au rythme du lecteur, pas comme un
   événement à chaque passage (T3-F-01, 03, 08).
2. Pas de courriel quand il n'y a rien, et chacun ne reçoit que ses lignes (T3-F-08).
3. Le rythme suit le destinataire, jamais l'émetteur, et se règle depuis la notification reçue (T3-F-11, 12).
4. La relance de retard informe aussi le demandeur et le niveau au-dessus (T3-F-09).
5. Escalade avec action finale définie et délais en temps de travail (T3-F-13, 14).
6. Absence = délégation datée et à portée choisie ; décider explicitement du sort de ce qui attend déjà (T3-F-15, 16).
7. L'absence coupe l'affectation automatique, pas l'affectation manuelle ; réaffecter à la réponse du client
   (T3-F-18, 22).
8. Action en masse : l'auteur peut choisir de ne pas notifier (T3-F-26).
9. Abonnement implicite par rôle ou geste ; la mention atteint sans abonner (T3-F-23, 24, 28).
10. Le push web n'est pas un canal sûr : permission sur geste, refus définitif, abonnement iPhone qui se perd,
    révocation si push invisible (T3-F-33, 35, 38 à 40).
11. Le navigateur lui-même sanctionne le volume sans lecture (retrait de permission, plafond) ; applications installées
    épargnées par le retrait (T3-F-41, 42).
12. Réglages imposés par l'admin : le dire à l'utilisateur et conserver ses choix d'avant (défauts relevés : T3-F-45
    à 47).
