# R2 — L'écran « accueil / aujourd'hui » des outils de travail quotidiens (axe : fonctions)

Lecture du 01/01/2027.

## Limite principale, à lire avant tout

**Aucune page n'a été lue. Tous les points sont « extrait seul » ; selon le brief, ils ne fondent donc rien tant que la page n'a pas été ouverte.**
Les 3 `WebFetch` tentés (`linear.app/docs/inbox`, `linear.app/docs/my-issues`, `help.asana.com/s/article/home`) ont échoué (`getaddrinfo ENOTFOUND`, hôte hors des domaines réseau autorisés de la session). Le message de l'outil demandait de ne plus essayer d'autres sites : la lane a continué avec la recherche seule.

Conséquence sur la colonne « citation » : ce sont des formulations **rapportées par le moteur de recherche**, dans la langue d'origine, **non vérifiées mot pour mot** sur la page. Les rattachements à une adresse viennent aussi du moteur. Tout point qui doit peser sur un écran est à revérifier page ouverte.

## Points

Colonnes : id · type (E éditeur, U utilisateur, T tiers) · affirmation · formulation rapportée · adresse · date · lecture.

| id | type | affirmation | formulation rapportée | adresse | date | lecture |
|---|---|---|---|---|---|---|
| R2-01 | E | Linear « My Issues » groupe par défaut en « Focus » : ordre de ce qu'on voudrait traiter en premier. | « Focus that attempts to organize issues assigned to you in order of what you'd want to work on first » | https://linear.app/docs/my-issues | non datée | extrait seul |
| R2-02 | E | Ordre Focus : urgentes, SLA, celles qui bloquent les autres, cycle courant, cycles futurs, autre travail actif, triage, backlog. | « Urgent issues / Issues with SLAs / Assigned issues that block others » | https://linear.app/docs/my-issues | non datée | extrait seul |
| R2-03 | E | L'ancienne vue My Issues, à algorithme fixe, est devenue un groupement par défaut que l'on peut changer (statut, priorité, projet, cycle). | « ranked issues based on our custom grouping algorithm » | https://linear.app/changelog/page/13 | non établie | extrait seul |
| R2-04 | E | Linear Inbox : H reporte une notification jusqu'à une date saisie ; une activité nouvelle annule le report et la fait revenir. | résumé du moteur, sans citation | https://linear.app/docs/snooze | non datée | extrait seul |
| R2-05 | E | Linear Inbox : G puis I y mène ; Retour arrière supprime la notification, Maj+Retour arrière supprime les lues. | résumé du moteur, sans citation | https://linear.app/docs/inbox | non datée | extrait seul |
| R2-06 | E | Linear a ajouté un onglet « Priority » parce que la boîte traitait toutes les notifications pareil. | « The new Priority tab separates what needs your attention from what can wait » | https://linear.app/changelog/2026-09-03-priority-inbox | 03/09/2026 (date de l'adresse ; le moteur signale aussi le 10/09) | extrait seul |
| R2-07 | E | Asana Home est une page d'arrivée personnalisable : ajouter, déplacer, redimensionner des widgets, ne garder que l'utile. | « Home is your customizable landing page » | https://help.asana.com/s/article/how-to-customize-your-home-page | non datée | extrait seul |
| R2-08 | E | Widgets d'Asana Home : tâches à venir, projets récents, statistiques d'achèvement, points d'état, bloc-notes privé, raccourcis du jour ; aussi commentaires non envoyés. | « upcoming tasks, recent projects, task completion stats, status updates, private notes » | https://asana.com/features/project-management/home | non datée | extrait seul |
| R2-09 | E | Le widget « Tasks I assigned to others » montre ce qu'on a délégué et qui reste ouvert ; on peut y terminer, réassigner ou ouvrir. | « complete, reassign or open each task » | https://forum.asana.com/t/new-tasks-i-assigned-to-others-home-widget/157035 | 2022 (selon le moteur) | extrait seul |
| R2-10 | E | Asana Inbox : on archive au survol, on répond, on crée une tâche de suivi, sans quitter la boîte. | résumé du moteur, sans citation | https://asana.com/features/project-management/inbox | non datée | extrait seul |
| R2-11 | E | Asana My Tasks : le neuf arrive dans « Recently assigned », à trier chaque jour. La promotion automatique vers « Today/Upcoming » par échéance a été retirée (règles à la place). | résumé du moteur, sans citation | https://asana.com/resources/asana-tips-my-tasks ; https://asana.com/sv/inside-asana/customize-my-tasks | 2021 (selon le moteur) | extrait seul |
| R2-12 | E | La « Homepage » Asana de 2018 visait à retrouver vite projets favoris et récents ; tâches et activité annoncées pour plus tard. | « quickly get to the work that matters to you » | https://asana.com/inside-asana/new-asana-homepage-team-pages | 23/10/2018 (selon le moteur) | extrait seul |
| R2-13 | E | Todoist « Today » montre les tâches datées du jour, tous projets ; une tâche sans date n'y apparaît pas. | « every task scheduled for today across all your projects » | https://www.todoist.com/help/articles/plan-your-day-with-the-today-view-UVUXaiSs | non datée | extrait seul |
| R2-14 | E | Todoist : le retard a sa section, repliable, avec « Reschedule » qui replanifie tout d'un coup. | « click Reschedule to the right of the Overdue section » | https://www.todoist.com/help/articles/plan-your-day-with-the-today-view-UVUXaiSs | non datée | extrait seul |
| R2-15 | E | Tri par défaut de Today : date et heure, priorité, échéance ferme, ordre manuel, date de création. | « Smart sorted by date and time first, then priority » | https://www.todoist.com/help/articles/default-sorting-order-in-todoist-mqmgerY7 | non datée (règles variables selon les versions) | extrait seul |
| R2-16 | E | Basecamp a refait Home pour le centrer sur la personne plutôt que sur les équipes et projets. | « make it more about you and stuff that's relevant to you » | https://updates.37signals.com/post/preview-the-all-new-home-screen | année non établie | extrait seul |
| R2-17 | E | Le nouveau Home Basecamp montre, sous les cartes de projets, l'agenda à venir et les tâches assignées, côte à côte. | résumé du moteur, sans citation | https://updates.37signals.com/post/new-new-home-screen-the-lineup-doors-and-more | année non établie | extrait seul |
| R2-18 | E | Notion Home : 20 pages récentes (bloc non masquable), événements à venir (Notion Calendar), « My tasks » depuis les bases de tâches. | « View your 20 most recently visited pages » | https://www.notion.com/help/home-and-my-tasks | non datée | extrait seul |
| R2-19 | E | monday.com « My Work » range par date : passées, aujourd'hui, cette semaine, semaine prochaine, plus tard, sans date ; « Mark as done » depuis la liste. | résumé du moteur, sans citation | https://support.monday.com/hc/en-us/articles/9516773224466-My-work-new-layout | non datée | extrait seul |
| R2-20 | E | ClickUp Inbox a quatre onglets (Primary, Other, Later, Cleared) ; les éléments vidés sont supprimés après 30 jours. | résumé du moteur, sans citation | https://help.clickup.com/hc/en-us/articles/12724229385623-Intro-to-Inbox | non datée | extrait seul |
| R2-21 | E | Trello Home : « Up Next » montre les cartes à échéance proche ou dépassée, qu'on peut écarter de la vue ; « Highlights » est un fil d'activité. | « dismiss the card which will simply remove it from this view » | https://support.atlassian.com/trello/docs/the-home-page | non datée | extrait seul |
| R2-22 | T | Au lancement (2018), Trello a justifié Home par l'accumulation de tableaux et de notifications, pour que l'outil ne devienne pas écrasant. | « overwhelming » | https://siliconangle.com/2018/04/24/trello-gets-major-update-help-users-prioritize-tasks-eliminate-distractions/ | 24/04/2018 | extrait seul |
| R2-23 | E | Slack a reconçu « Activity » en boîte de tri et non en fil. | « notifications had always been treated as a feed when they should be treated as an inbox » | https://slack.com/blog/news/slack-activity-triage-for-notifications | non datée | extrait seul |
| R2-24 | E | Slack a limité le nombre d'onglets : chacun doit offrir un lieu de concentration sur une tâche (DMs, Activity, Later). | résumé du moteur, sans citation | https://slack.design/articles/a-more-focused-productive-slack/ | non datée | extrait seul |
| R2-25 | E | Teams : fil d'activité filtrable (non lus, réponses…), conservé 30 jours ; la réponse depuis le fil n'est pas documentée dans les extraits. | résumé du moteur, sans citation | https://support.microsoft.com/article/91c635a1-644a-4c60-9c98-233db3e13a56 | non datée | extrait seul |
| R2-26 | E | Superhuman « Remind Me » fait revenir un message à la date choisie ; les retours sans réponse vont dans un volet séparé. | résumé du moteur, sans citation | https://help.superhuman.com/hc/en-us/articles/43822934607251-Remind-Me | non datée | extrait seul |
| R2-27 | E | Superhuman découpe la boîte en volets définis par l'utilisateur, traités un flux à la fois. | « tackling your email one stream at a time, you can reduce context switching » | https://blog.superhuman.com/how-to-split-your-inbox-in-superhuman/ | non datée | extrait seul |

### Voix d'utilisateurs (anglais seulement ; pseudonymes et dates non restitués par le moteur)

| id | type | problème derrière le message | formulation rapportée | fil | lecture |
|---|---|---|---|---|---|
| R2-U1 | U | L'accueil ajoute un clic avant d'atteindre ses tâches. | « the homepage is redundant and requires an extra click » | https://forum.asana.com/t/homepage-ui-improvements/31385 | extrait seul |
| R2-U2 | U | L'accueil montre la dernière visite d'un projet, pas le détail utile. | résumé du moteur, sans citation | https://forum.asana.com/t/new-homepage/31781?page=3 (rattachement incertain) | extrait seul |
| R2-U3 | U | Des tâches manquées après une refonte, sans retour arrière possible. | résumé du moteur, sans citation | fil Asana « new navigation » : https://forum.asana.com/t/asanas-new-navigation-experience/1104749 (rattachement incertain) | extrait seul |
| R2-U4 | U | Le retard replié automatiquement a fait manquer des tâches à une équipe. | résumé du moteur, sans citation | https://community.monday.com/t/overdue-tasks-automatically-collapsed-in-my-work/82269 | extrait seul |
| R2-U5 | U | Des notifications importantes classées dans « autres », sans badge. | résumé du moteur, sans citation | fil ClickUp « New Inbox is HORRIBLE » : https://feedback.clickup.com/feature-requests/p/new-inbox-is-horrible-2 (rattachement incertain) | extrait seul |
| R2-U6 | U | Nouvelle navigation ClickUp encombrée, choses plus difficiles à trouver. | résumé du moteur, sans citation | https://feedback.clickup.com/feature-requests/p/change-sidebar-navigation-back (rattachement incertain) | extrait seul |

Thèmes : « ce qui compte est caché ou mal classé » (U3, U4, U5) et « la refonte éloigne du travail » (U1, U2, U6). Le nombre d'auteurs distincts **n'est pas établi** : à traiter comme **anecdotes**.

## Ce que disent les sources (toutes en « extrait seul »)

1. Les écrans d'accueil mélangent trois choses : mes tâches datées, l'agenda, et de quoi reprendre (projets ou pages récents) — R2-08, R2-17, R2-18.
2. L'ordre dominant des listes « aujourd'hui » est le temps : retard à part, puis aujourd'hui, puis plus tard — R2-14, R2-19, R2-21.
3. Linear ordonne par conséquence plutôt que par date seule : urgence, engagement de délai, ce qui bloque un collègue — R2-01, R2-02.
4. Deux éditeurs disent avoir reconçu les notifications pour séparer ce qui demande une action du reste — R2-06, R2-23.
5. Les actions offertes sur place sont : terminer, reporter, écarter, répondre, réassigner — R2-04, R2-09, R2-10, R2-14, R2-19, R2-21, R2-26.
6. Le report jusqu'à une date, avec retour automatique, est un geste central des boîtes de tri ; chez Linear une activité nouvelle réveille l'élément — R2-04, R2-26.
7. Ce qu'on a délégué a sa propre vue chez Asana — R2-09.
8. La personnalisation par widgets existe (Asana) ; Linear propose un défaut orienté que l'on peut changer — R2-07, R2-03.
9. Le recentrage « sur la personne, pas sur la structure » est le motif déclaré de Basecamp — R2-16.
10. Les motifs publics cités sont la surcharge et la dispersion — R2-06, R2-22, R2-23, R2-24.

## Les trois produits étudiés le plus (documentation non ouverte)

**Linear (Inbox + My Issues)**
- À garder : ordre « Focus » par défaut (résout : savoir quoi faire en premier, dont ce qui bloque autrui) ; report avec réveil (résout : pas maintenant, sans oublier) ; onglet Priority (résout : l'urgent noyé).
- À éviter / prudence : dix catégories de tri supposent cycles, SLA et dépendances, absents d'un petit ERP sans doute ; les raccourcis clavier ne servent pas au téléphone. Ce sont des inférences de la lane, pas des constats de source.

**Asana (Home, My Tasks, Inbox)**
- À garder : « ce que j'ai confié aux autres » avec actions sur place (résout : relancer sans chercher) ; archiver et répondre depuis la liste.
- À éviter : un accueil qui n'est qu'une étape avant « Mes tâches » (R2-U1) ; des tuiles de projets récents sans information (R2-U2).

**Todoist (Today)**
- À garder : retard séparé avec replanification groupée (résout : la pile de retard paralysante) ; ordre stable et explicable.
- À éviter : ce qui n'a pas de date est invisible dans « Today » (R2-13) : un élément en attente de décision sans échéance disparaîtrait.

## Contre-argument

- Contre « l'accueil personnalisé est un progrès » : R2-U1 (un clic de plus) et R2-U2. Selon le moteur, un chef de produit Asana a au contraire répondu que les tests montraient moins d'utilisateurs perdus (fil « new navigation », non ouvert, navigation et non accueil).
- Contre « trier par priorité calculée » : R2-U5 (classement automatique qui cache l'important).
- Aucune étude chiffrée indépendante comparant ces accueils n'a été trouvée ; la lane n'en a pas cherché spécifiquement.

## Zones minces

- Aucune page lue : ouvrir en priorité les adresses de R2-01/02, 06, 07, 14, 16, 23, après autorisation de `linear.app`, `help.asana.com`, `asana.com`, `todoist.com`, `updates.37signals.com`, `slack.com` dans les réglages réseau.
- Motif publié de la refonte récente d'Asana Home : non trouvé. Idem pour Todoist « Today », Notion Home, refonte de l'Inbox ClickUp.
- Ce qui se fait sur place dans Linear « My Issues », Notion Home, Basecamp Home : non établi.
- Comportement au téléphone : presque rien d'établi. Requête utile : « <produit> mobile Home swipe actions help ».
- Voix en français et en arabe : aucune recherche faite (hors du budget restant) ; auteurs et dates des fils anglais non établis.
- Slack/Teams « répondre depuis le fil d'activité » : non établi.

## Sources qui ont refusé

Aucun refus d'un site lui-même. Échecs dus au réseau de la session :
- https://linear.app/docs/inbox — `getaddrinfo ENOTFOUND linear.app`
- https://linear.app/docs/my-issues — `getaddrinfo ENOTFOUND linear.app`
- https://help.asana.com/s/article/home — `getaddrinfo ENOTFOUND help.asana.com`

## Compte

Recherches : 25 / 25. Pages lues : 0 (3 tentatives). Points : E 26, U 6, T 1, P 0 (33). Langue des sources : anglais uniquement.
