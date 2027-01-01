# taches-T7-fonctions — T-fonctions, tour 7 : zoom sur les zones minces (espaces personnels dans les suites, tâches créées par le système, contradictions, agir depuis la tâche, ressources partagées)

Consulté le 01/01/2027. « Page lue » = texte ouvert et lu dans ce tour (parfois par sections ciblées). Presque tout est de
la documentation d'éditeur : ce sont des comportements annoncés, pas des avis d'utilisateurs, et aucun n'a été essayé.

## Sources ouvertes
- https://www.odoo.com/documentation/17.0/applications/productivity/to_do.html — non datée — page lue
- https://www.odoo.com/documentation/18.0/applications/productivity/to_do.html — non datée — page lue
- https://www.odoo.com/odoo-17-release-notes — non datée — page lue (rubrique To-do)
- https://www.odoo.com/odoo-18-release-notes — non datée — page lue (recherche ciblée : activités)
- https://www.odoo.com/documentation/19.0/applications/services/planning.html — non datée — page lue
- https://www.odoo.com/es_ES/forum/ayuda-1/leads-scheduled-activities-should-be-deleted-on-conversion-to-opportunity-270754 — non datée — page lue
- https://www.odoo.com/forum/project-and-timesheets-8/task-created-by-users-unable-to-see-to-administrators-by-default-177681 — non datée — page lue (extraits)
- https://docs.frappe.io/erpnext/user/manual/en/assignment-rule — « il y a 10 mois » — page lue
- https://learn.microsoft.com/en-us/dynamics365/business-central/across-user-tasks — 21/10/2025 — page lue
- https://helpdesk.bitrix24.com/open/18891600/ — 05/10/2026 — page lue
- https://helpdesk.bitrix24.com/open/23035622/ — 05/10/2026 — page lue
- https://helpdesk.bitrix24.com/open/17636362/ — 03/12/2026 — page lue
- https://help.sellsy.com/fr/collections/16175273-sellsy-automatisations — non datée — page lue
- https://help.sellsy.com/fr/articles/15175218-assurer-un-suivi-continu-de-vos-documents — 15/09/2026 — page lue
- https://help.sellsy.com/fr/articles/12800274-assurer-un-suivi-continu-de-vos-opportunites — non relevée — page lue (extraits)
- https://help.sellsy.com/fr/articles/12636991-configurer-et-activer-une-automatisation-dans-sellsy — 15/09/2026 — page lue
- https://help.close.com/docs/inbox.md — non datée — page lue
- https://help.close.com/docs/tasks.md — non datée — page lue
- https://help.onepagecrm.com/article/839-calls-texts-mobile-crm — 29/04/2026 — page lue
- https://help.onepagecrm.com/article/848-whatsapp-crm-integration — 28/10/2026 — page lue
- https://help.onepagecrm.com/article/840-tasks-mobile-crm — 30/04/2026 — page lue
- https://help.servicetitan.com/docs/call-customers-from-servicetitan-mobile.md — 16/10/2026 (la page se dit « stale ») — page lue
- https://help.housecallpro.com/en/articles/2822808-directions-to-jobs-estimates — 21/01/2026 — page lue
- https://weekplan.net/features/rolling-over-uncompleted-tasks/ — 02/01/2026 — page lue
- https://support.any.do/my-day/ — non datée — page lue
- https://macaron.im/de/blog/daily-planner-application — non datée — page lue (extraits ; blog promotionnel, poids faible)
- https://morgen.so/guides/due-date-vs-do-date — 02/03/2026 — page lue
- https://www.nirvanahq.com/help/how-to/logbook — non datée — page lue
- https://www.todoist.com/help/todoist/features/view-completed-tasks-in-todoist-J19h2s — 21/12/2026 — page lue (en français)
- https://docs.oracle.com/cd/E80480_01/help/en/user/216141.htm — 16/11/2026 — page lue
- https://support.google.com/a/answer/1686462?hl=en — 17/12/2026 — page lue
- https://help.connecteam.com/en/articles/6081010-cross-schedule-conflicts — 03/11/2026 — page lue
- https://hn.algolia.com/api/v1/items/41925644 — 23/10/2024 — fil lu (commentaires filtrés par mots)

## Sources refusées
- https://www.zoho.com/mail/help/tasks/ — HTTP 403 ; aucune autre adresse zoho ouverte ensuite.
- HTTP 404 (adresse inexistante, pas un refus) : learn.microsoft.com/…/ui-how-use-user-tasks ; docs.frappe.io/…/to-do ;
  help.onepagecrm.com/article/492-… ; close.com/blog/inbox-2-0 ; sunsama.com/blog/end-of-day-completed-tasks.
- Texte vide (page rendue par JavaScript), non comptées : zoho.com/crm/resources/tips/auto-close-tasks-based-on-deal-stages.html
  (ouverte avant le 403) ; cybrosys.com/…/to-do/access-rights/ ; trailhead.salesforce.com (fil 0D54S00000ChIhzSAF).
- Écart à signaler : culturedcode.com/things/support/articles/4001304/ a été rouverte alors qu'elle figurait au tour 1 ;
  son texte n'a pas été lu ni utilisé.

## Points de donnée

| n° | axe | produit | ce qui est dit (citation courte) | rôle | URL | date | statut |
|---|---|---|---|---|---|---|---|
| T7F-01 | F | Odoo 17 To-do | Ajouter des personnes partage la note : « Adding Assignees shares the to-do with the users selected. » | éditeur | odoo.com/documentation/17.0/…/to_do.html | non datée | page lue |
| T7F-02 | F | Odoo 17 | Conversion en tâche de projet avec choix du projet, des responsables, des étiquettes : « you can convert to-dos into project tasks ». | éditeur | idem | non datée | page lue |
| T7F-03 | S | Odoo 17 | Deux objets au nom presque identique : « The To Do activity is not a to-do task. » | éditeur | idem | non datée | page lue |
| T7F-04 | F | Odoo 17 | Les to-dos apparaissent aussi dans Projet comme tâches privées (« my tasks »), marquées d'un cadenas ; colonnes personnelles (« + Personal Stage »). | éditeur | idem | non datée | page lue |
| T7F-05 | F | Odoo 18 | Le texte de la page To-do 18 est identique à celui de la 17 (comparaison des deux fichiers texte, navigation exclue). Les notes de version 18 lues ne montrent pas de rubrique To-do (liste et actions de masse pour les activités, délais dans les plans d'activités). | constat de la lane ; éditeur | …/18.0/…/to_do.html ; odoo-18-release-notes | non datées | page lue |
| T7F-06 | F | Odoo 17 | Changement de 17 : « The Notes app is now To-do, leveraging the task model » (l'app Notes devient To-do). | éditeur | odoo.com/odoo-17-release-notes | non datée | page lue |
| T7F-07 | F | Business Central | Tâche assignable à un groupe, chacun pioche : « anyone in the team can pick up tasks ». | éditeur | learn.microsoft.com/…/across-user-tasks | 21/10/2025 | page lue |
| T7F-08 | F S | Business Central | La tâche pointe vers un écran, pas vers un enregistrement : « you can't link to individual entries ». Tuile des tâches en attente sur la page d'accueil du rôle. | éditeur | idem | 21/10/2025 | page lue |
| T7F-09 | F | Bitrix24 Planner | Colonnes personnelles posées sur les tâches ; « Moving a task between stages does not change its deadline. » Les autres ne sont pas avertis d'un changement de colonne. | éditeur | helpdesk.bitrix24.com/open/18891600/ | 05/10/2026 | page lue |
| T7F-10 | F | Bitrix24 CRM | Clôture d'office quand l'affaire se termine : « all incomplete tasks automatically change to Completed ». | éditeur | …/open/17636362/ | 03/12/2026 | page lue |
| T7F-11 | F | Bitrix24 CRM | Réglage pour l'empêcher (« Keep tasks open at final stage ») ; les appels, réunions et e-mails restent clos d'office ; les tâches laissées ouvertes sur une affaire close ne comptent plus dans les compteurs du CRM. | éditeur | idem | 03/12/2026 | page lue |
| T7F-12 | F | Bitrix24 automatisation | Tâche créée à l'arrivée à une étape ; règle distincte de clôture : « automatically completes tasks created by other automation rules ». Un déclencheur fait aussi avancer l'affaire selon le statut de la tâche. | éditeur | …/open/23035622/ | 05/10/2026 | page lue |
| T7F-13 | F | ERPNext / Frappe | Règles d'attribution avec condition d'attribution, de clôture et de retrait (« Assign Rule, Close Rule and Unassign Rule »). | éditeur | docs.frappe.io/…/assignment-rule | ~10 mois | page lue |
| T7F-14 | F | ERPNext / Frappe | L'échéance suit le document : « will be updated whenever the "Due Date Based On" field value is updated ». | éditeur | idem | ~10 mois | page lue |
| T7F-15 | F | Sellsy | Tâche créée quand un devis ou une facture passe à un statut choisi : « dès qu'un document passe au statut de votre choix » ; responsable, collaborateurs, priorité et rappel sont réglés dans le modèle. | éditeur (FR) | help.sellsy.com/fr/articles/15175218 | 15/09/2026 | page lue |
| T7F-16 | F | Sellsy | Même chose à une étape du pipeline, avec condition facultative ; exemple donné : « Relancer le client dans 3 jours » à l'étape « Devis envoyé ». | éditeur (FR) | …/12800274 | non relevée | page lue |
| T7F-17 | F S | Sellsy | Les automatisations sont réservées par défaut aux « administrateurs du compte Sellsy », accès extensible par privilèges. Une automatisation supprimée « ne pourra pas être restaurée ». | éditeur (FR) | …/12636991 | 15/09/2026 | page lue |
| T7F-18 | F | Sellsy | Être averti d'une tâche créée dépend d'un réglage personnel : « les miens + ceux partagés avec moi », case « création ». | éditeur (FR) | …/15175218 | 15/09/2026 | page lue |
| T7F-19 | F S | Oracle Primavera Cloud | Préférences d'avis par personne et par projet : immédiat, résumé quotidien ou hebdomadaire, seulement mes tâches ; « Notifications are disabled by default for all users. » | éditeur | docs.oracle.com/cd/E80480_01/…/216141.htm | 16/11/2026 | page lue |
| T7F-20 | F | Close | Tâche d'appel close par l'événement : « Close will automatically mark Call Tasks as completed when there is a matching call activity. » Cochée à la main, elle crée une activité d'appel. | éditeur | help.close.com/docs/tasks.md | non datée | page lue |
| T7F-21 | F | Close | Répondre par SMS ou appeler le contact fait passer l'avis de SMS reçu dans « Done ». | éditeur | help.close.com/docs/inbox.md | non datée | page lue |
| T7F-22 | F | Close | Côté « une seule liste » : la boîte réunit e-mails, appels manqués, SMS, tâches dues et affaires à échéance ; « should be considered a to-do list ». | éditeur | idem | non datée | page lue |
| T7F-23 | F S | Close | Limites dites du même choix : pas d'avis poussé pour les nouveaux éléments ; il faut venir consulter la boîte. | éditeur | idem | non datée | page lue |
| T7F-24 | F | Close | Pour le suivi de routine, l'éditeur renvoie aux vues filtrées plutôt qu'aux tâches : « Save Tasks for accomplishing unique actions. » | éditeur | help.close.com/docs/tasks.md | non datée | page lue |
| T7F-25 | S | Close | Côté « une seule date » : penser la date d'une tâche « as a "notification date" […] as opposed to a "due date" ». | éditeur | idem | non datée | page lue |
| T7F-26 | F | Morgen | Côté « deux dates » : l'échéance dit l'urgence, la date prévue dit quand on travaille ; « Some tasks can be done last minute, others need buffer time ». Les tâches récurrentes n'ont pas d'échéance. | éditeur | morgen.so/guides/due-date-vs-do-date | 02/03/2026 | page lue |
| T7F-27 | S | (fil HN) | Problème dit : ne pas voir ce qui n'est pas encore à faire ; « hide all tasks whose start date hasn't been reached yet ». Un autre commentaire juge l'app présentée trop dense. | commentateurs, anecdote | hn.algolia.com/api/v1/items/41925644 | 23/10/2024 | fil lu |
| T7F-28 | F | Week Plan | Côté « report » : « nothing stays behind on a day that has passed » ; les tâches à heure fixe ne bougent pas par défaut (ce sont de vrais rendez-vous), les récurrentes non plus ; liste des tâches sans cesse déplacées (offre payante). | éditeur | weekplan.net/features/rolling-over-uncompleted-tasks/ | 02/01/2026 | page lue |
| T7F-29 | F S | Any.do My Day | Côté « remise à zéro » : « My Day is an intentional space. » Rien n'y entre sans choix ; épingler pour reporter ; heure de remise à zéro réglable ; la tâche reste dans sa liste. Raison dite : ne pas être submergé. | éditeur | support.any.do/my-day/ | non datée | page lue |
| T7F-30 | S | (blog) | Les deux côtés ont un coût : le report automatique « turns your today list into a guilt monument », la ressaisie prend du temps chaque matin. | blog promotionnel, poids faible | macaron.im/de/blog/daily-planner-application | non datée | page lue (extraits) |
| T7F-31 | S B | Todoist | Côté « montrer les terminées » : « pour réfléchir aux progrès que vous réalisez et célébrer les objectifs ». Masquées par défaut des projets, affichables. | éditeur (FR) | todoist.com/help/…J19h2s | 21/12/2026 | page lue |
| T7F-32 | S | Nirvana | Compromis réglable : « Today's stay visible until tomorrow. » (immédiat, quotidien par défaut, ou manuel ; les terminées d'un projet y restent). | éditeur | nirvanahq.com/help/how-to/logbook | non datée | page lue |
| T7F-33 | F S | OnePageCRM mobile | Appel et SMS par les applis du téléphone depuis la fiche ; au retour, « you will be prompted to leave a call note ». Les SMS ne sont pas tracés. | éditeur | help.onepagecrm.com/article/839 | 29/04/2026 | page lue |
| T7F-34 | F | OnePageCRM | WhatsApp ouvert en cliquant le numéro (gestionnaire d'appel ou de message réglable). | éditeur | …/article/848 | 28/10/2026 | page lue |
| T7F-35 | F | OnePageCRM | Actions mises en file derrière la « prochaine action » ; à la clôture du cycle de vente, « Any uncompleted actions will be deleted » après confirmation ; le cycle peut être rouvert. | éditeur | …/article/840 | 30/04/2026 | page lue |
| T7F-36 | F | ServiceTitan Mobile | Appeler depuis l'écran du chantier, pas depuis le téléphone, sinon pas de trace : « Direct calls from your phone are not recorded ». | éditeur | help.servicetitan.com/…call-customers… | 16/10/2026 | page lue |
| T7F-37 | F S | Housecall Pro | Un toucher sur l'adresse : carte seule, ou « open map and set status to 'on my way' » ; appli de navigation au choix (iPhone). | éditeur | help.housecallpro.com/…2822808 | 21/01/2026 | page lue |
| T7F-38 | F | Google Agenda (Workspace) | Ressources réservables créées par un administrateur, dont « company fleet cars » ; ajoutées à un événement comme un invité ; avis et planning du jour de la ressource. | éditeur | support.google.com/a/answer/1686462 | 17/12/2026 | page lue |
| T7F-39 | F | Odoo Planning | Le matériel est une ressource planifiable sans être un employé ; l'auto-planification tient compte des conflits, des congés, des jours fériés et des horaires. | éditeur | odoo.com/documentation/19.0/…/planning.html | non datée | page lue |
| T7F-40 | F | Odoo Planning | Un employé peut demander à échanger un créneau ou, si activé, se déclarer indisponible (« I am unavailable ») : le créneau redevient libre. | éditeur | idem | non datée | page lue |
| T7F-41 | F S | Connecteam | Conflits et absences signalés par un drapeau, sans blocage : « we won't prevent you from doing this ». Les congés n'apparaissent que si la pointeuse est synchronisée (offre payante pour les conflits entre plannings). | éditeur | help.connecteam.com/…6081010 | 03/11/2026 | page lue |
| T7F-42 | F | Odoo (forum) | Demande restée sans réponse visible : supprimer les activités restantes d'une piste convertie en opportunité. Problème : des rappels d'une phase finie restent ouverts. | utilisateur, anecdote | odoo.com/es_ES/forum/…270754 | non datée | page lue |

## Ce qui revient le plus

Comptage par éditeur distinct ayant une page lue dans ce tour. « Anecdote » = moins de trois.

1. **La tâche automatique suit la vie de l'objet métier** (close d'office, close par l'événement, supprimée à la fin du cycle, échéance recalée) : 4 — Bitrix24, Close, Frappe, OnePageCRM (10-14, 20-21, 35). Anglais.
2. **Agir depuis la fiche ou la tâche, avec trace** (appeler, écrire, WhatsApp, partir) : 4 — OnePageCRM, ServiceTitan, Housecall Pro, Close (21, 33, 34, 36, 37). Le plus souvent depuis la fiche contact ou chantier, pas depuis la ligne de tâche.
3. **Tâches automatiques réglées par un modèle central ; chacun ne règle que ses avis** : Sellsy, Bitrix24, Frappe (création), Sellsy et Oracle (avis) (12, 13, 15-19). Aucune page lue ne permet à une personne de refuser tel type de tâche automatique.
4. **Espace personnel dans une suite, ouvert à l'autre par assignation ou conversion** : Odoo, Bitrix24, Business Central (01-09).
5. **Non faites : report automatique contre remise à zéro** : Week Plan contre Any.do (28-30) : un éditeur de chaque côté.
6. **Terminées : montrer contre cacher** : Todoist, Nirvana, Close (dossier « Done ») (31, 32).
7. **Date de travail distincte de l'échéance, contre date unique** : Morgen contre Close (25-27).
8. **Liste unique contre boîte séparée** : ce tour n'apporte que le côté « une liste » (Close, 22-23) : anecdote dans ce tour.
9. **Ressources partagées, congés et conflits dans le planning** : 3 — Google, Odoo, Connecteam (38, 39, 41).
10. **Échange ou désistement d'un créneau par l'intéressé** : Odoo seul (40) : anecdote.
11. **File de groupe où chacun pioche** : Business Central (07) : anecdote dans ce tour.

### Détail sur quatre fonctions

**A. Espace personnel puis passage à un collègue (Odoo To-do).** Problème : une note à soi devient le travail d'un autre.
À garder : partager en ajoutant une personne ; convertir en tâche de projet en choisissant projet et responsables ; cadenas
visible sur ce qui est privé ; colonnes personnelles (comme chez Bitrix24, sans toucher à l'échéance ni avertir les
autres). À éviter : deux choses appelées « To Do » (activité et tâche) ; un partage qui se fait par le seul champ
« responsables » (jugement de cette lane : l'écran devrait dire que la note devient visible). Non établi : ce que devient la
colonne personnelle Bitrix24 quand on délègue ; ce que voit un administrateur d'un To-do privé dans Odoo.

**B. Tâche née du système et clôture de l'objet (Bitrix24, Frappe, Close).** Problème : des relances restent ouvertes après
la signature, la perte ou l'appel déjà fait. À garder : clôture liée à un fait vérifiable (l'appel a eu lieu, l'étape est
finale), échéance qui suit la date du document, choix dit de garder ouvert. À éviter : clore d'office des tâches saisies à
la main comme si elles étaient faites (10-11 : « Completed » sans que personne ait agi) ; supprimer sans trace (35) ;
des tâches restées ouvertes qui sortent des compteurs (11).

**C. Agir depuis la tâche (OnePageCRM, Housecall Pro).** Problème : recopier un numéro ou une adresse, puis oublier de
noter. À garder : un toucher pour appeler, WhatsApp ou itinéraire ; au retour, proposer la note d'appel ; « partir » et
prévenir dans le même geste, avec l'option « carte seule ». À éviter : compter un toucher comme un contact fait ; un
message envoyé hors de l'appli n'est pas tracé (33).

**D. Petite équipe : véhicule, outil, absent (Google, Odoo, Connecteam).** Problème : deux personnes comptent sur le même
véhicule, ou on planifie quelqu'un en congé. À garder : la ressource ajoutée au rendez-vous comme un participant ; congés
et fériés pris en compte ; alerte non bloquante avec une liste des problèmes. À éviter : des congés visibles seulement si
un autre module est synchronisé (41).

## Contre-argument
- La clôture automatique n'est pas unanimement voulue : Bitrix24 fournit un réglage pour l'éviter (11), donc le défaut
  gêne une partie des équipes (inférence de cette lane).
- Close déconseille de tout transformer en tâches et dit qu'une boîte trop pleine désorganise (24 et page « tasks ») ; une
  liste unique alimentée par le système peut noyer le personnel.
- Doublons entre tâche automatique et relance déjà prévue : **aucune documentation d'éditeur trouvée**. Seuls des résumés
  de recherche de forums communautaires (non ouverts) parlent d'un contrôle « tâche ouverte déjà existante ». Requêtes
  essayées : « workflow create task skip if open task already exists » ; « will not create a new task if open task already
  exists » ; « CRM automatically complete or delete open tasks when deal is closed » ; recherche française sur les tâches
  automatiques (Axonaut, Sellsy, EBP, Sage).
- Date unique revendiquée par un éditeur de gestionnaire de tâches généraliste : aucune page trouvée hors Close (requêtes
  « only one date field design decision », « intentionally only one date », API Hacker News « do date due date »).
- Zones restées minces : Zoho (403), Sage, EBP, Axonaut (aucune page de tâches ouverte) ; Microsoft Dynamics hors
  Business Central.

## Thèmes neufs par rapport aux tours 1 à 6

Neufs, non anecdotes (2) :
1. La tâche automatique suit la vie de l'objet métier (close, supprimée, échéance recalée) — 4. Touche au tour 4
   (« relance annulée par la réponse »), qui n'en était qu'un cas.
2. Agir depuis la fiche ou la tâche (appel, message, WhatsApp) avec trace — 4. La carte et l'itinéraire, eux, étaient déjà
   au tour 6.

Neufs, anecdote (1) : échange ou désistement d'un créneau par l'intéressé — 1 (Odoo).

Non comptés comme neufs : espace privé et colonnes personnelles (tours 1 et 3) ; tâches créées par automatisme et avis
réglables (tours 2 et 3) ; non faites (tour 2) ; deux dates (tour 1) ; boîte contre liste (tour 3) ; ressources et absences
(tour 5 : l'anecdote « réserver une ressource » passe à trois éditeurs) ; file de groupe (tour 1) ; terminées visibles ou
cachées (absent des listes de thèmes, mais contradiction déjà rencontrée avant ce tour).

Réserves : un lecteur strict qui tiendrait les deux neufs pour des précisions en compterait 0 ; un lecteur large qui
compterait « terminées visibles ou cachées » en compterait 3.

**Deux nombres : thèmes dans « Ce qui revient le plus » : 11. Neufs et non anecdotes : 2.**

## Compte du tour
Recherches WebSearch faites : 24 sur 40 (plus 3 requêtes à l'API Hacker News). Pages réellement lues : 33. Refus : 1
(HTTP 403, zoho.com) ; en plus, 5 adresses en 404 et 3 pages au texte vide, non comptées.
