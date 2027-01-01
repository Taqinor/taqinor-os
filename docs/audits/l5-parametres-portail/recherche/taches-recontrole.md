# Tâches et agenda — recontrôle des affirmations (01/01/2027)

Des sous-agents NEUFS (`sonnet`), qui n'avaient pas fait la recherche, ont **rouvert les pages** et relu chaque affirmation
qui change l'écran (66 : F1 à F32, S1 à S24, B1 à B10), plus **un échantillon fixe de
20 %** du reste (tous les points dont le numéro est un multiple de 5, donc choisis avant de lire).

Quatre verdicts :
- **confirmée** : la page dit bien cela ;
- **nuancée** : la page ne dit qu'une partie, ou autre chose de proche ; la synthèse n'utilise que la formule corrigée ;
- **non trouvée** : la page ne le dit pas ; l'affirmation est retirée ;
- **invérifiable** : la page a refusé l'ouverture ; l'affirmation ne fonde rien.

Dans les tableaux détaillés des annexes, « tenue » = confirmée, « tenue en partie » = nuancée, « non tenue » = non trouvée,
« non rouvrable » = invérifiable.

## 1. Résultat d'ensemble

| Lot | contrôlées | confirmées | nuancées | non trouvées | invérifiables |
|---|---|---|---|---|---|
| Affirmations FONCTIONS (F1-F32) | 32 | 12 | 20 | 0 | 0 |
| Affirmations FACILITÉ (S1-S24) | 24 | 17 | 6 | 0 | 1 |
| Affirmations BEAUTÉ (B1-B10) | 10 | 4 | 5 | 1 | 0 |
| **Total des affirmations qui changent l'écran** | **66** | **33** | **31** | **1** | **1** |
| Échantillon, lanes « fonctions » (T1-T7) | 65 | 62 | 2 | 0 | 1 |
| Échantillon, lanes « facilité et beauté » (T1-T7) | 65 | 61 | 4 | 0 | 0 |
| Échantillon, lanes « voix » T1-T4 | 56 | 45 | 11 | 0 | 0 |
| Échantillon, lanes « voix » T5-T7 | 55 | 41 | 13 | 1 | 0 |
| **Total de l'échantillon** | **241** | **209** | **30** | **1** | **1** |

**Ce qu'il faut en retenir.**
1. **Aucune citation inventée** : les citations contrôlées ont toutes été retrouvées sur leur page. Un point (T7V-80)
   avait cousu ensemble deux avis de deux auteurs : corrigé.
2. Les points de donnée sont solides ; ce sont **les phrases de regroupement** (« 5 éditeurs », « premier motif d'abandon »,
   « en gras ») qui allaient trop loin : la moitié des affirmations a été resserrée.
3. Les lanes « voix » ont raté l'échantillon aux tours 1, 5 et 7 (40 %, 24 %, 41 % d'écarts : rôle de l'auteur, première
   personne, rangement dans un thème). Selon la règle du brief, elles ont été **renvoyées** : voir § 4.

## 2. Affirmations corrigées : la seule formule à citer

| n° | avant | après recontrôle |
|---|---|---|
| F3 | des personnes n'ouvrent pas l'outil sans message | deux voix de responsables le disent **des autres** ; « une liste sous les yeux fait revenir » est confirmé |
| F19 | le téléphone fait moins : 10 auteurs | **7** (T6V-47, 48, 58, 63, 88, 91, 109), après la reprise des voix |
| F4 | widget : 92 % contre 73 % | 92 % **avec** widget, 73 % sans ; **journal de sommeil**, 22 personnes, Android, 2015 |
| F6 | 5 éditeurs montrent la tâche des deux côtés | **4** (Odoo, HubSpot, Pipedrive, Housecall Pro) ; Dolibarr retiré |
| F7 | appeler, WhatsApp, itinéraire depuis la tâche | depuis **la fiche ou le chantier** ; WhatsApp et SMS ne sont pas enregistrés d'office |
| F11 | 6 auteurs : l'outil change une tâche sans demande | **3 nets** (T2V-37, 60, 62) et 3 voisins |
| F12 | 12 voix : on n'ose plus ouvrir la liste | **3 à 4** le disent (T1V-28, 29, 30, T7V-12) ; les autres parlent de tas, d'encombrement, de lassitude |
| F13 | 8 sources : liste par personne et relance annulée | 8 parlent de l'attente ; relance annulée à la réponse : **3** ; liste par personne : **1** (Nirvana) |
| F14 | Todoist, Things, TickTick | Todoist et Things **seulement** |
| F16 | rappels coupés : 5 voix | aucune ne vise des rappels de tâches : 3 voix (T7V-34 à 36) coupent les notifications **en général** |
| F17 | 7 voix : la messagerie est le canal des tâches | **courriel** : 4 voix vécues (T1V-42, 54, 55, 74) ; **aucune** voix vécue pour WhatsApp (T1V-03, 12, 57 sont un regard extérieur, une opinion, une demande) |
| F18 | synchronisation = premier motif d'abandon | « la confiance tombe » = thème le plus fréquent **du tour 6** (22 auteurs, avis de magasins) |
| F20 | tenu / absent chez 3 éditeurs | « absent » : **Cal.com seul** ; Zoho n'a pas de statut de rendez-vous |
| F21 | carte et itinéraire chez 5 | carte : 5 ; **itinéraire du jour : 2** (Odoo, Zuper) ; trajet ou marge : 4 |
| F23 | 6 voix veulent revoir le fait | **4 voix, un seul fil** (Microsoft To Do) ; « voir le fait motive » : 2 nettes |
| F24 | 4 éditeurs : rituel et report à la main | les 4 documentent un **rituel** ; Sunsama reporte d'office |
| F25 | un responsable fait tenir la liste (8) | **4 nettes** (T3V-04, 15, 16, 18) ; les 4 autres parlent de tickets informatiques. « L'outil d'entreprise est vécu comme une saisie pour les autres » (16 voix annoncées) : **une seule voix vécue** (T1V-01), donc anecdote |
| F26 | aperçu à approuver chez 5 | **3** (Morgen, Structured, Planner) |
| F27 | effets chiffrés dans les deux sens | chiffré du **côté positif** seulement (Duolingo, interne) |
| F28 | ordre personnel privé chez 6 | 6 ont **une part à soi** ; l'ordre manuel privé : Basecamp seul, page refusée |
| F30 | on lâche à cause du coût de saisie | « saisir ou régler **coûte trop** » ; toutes ces voix ne disent pas qu'elles partent |
| S1 | 4 éditeurs ; calendrier meilleur que texte | 2 nets (Todoist, Fantastical) ; l'étude compare un calendrier à un champ **à format fixe**, pas au langage naturel |
| S17 | Primer, Cloudscape, Microsoft | Primer et Cloudscape ; l'OQLF admet « 14:30 » sur un téléphone |
| S18 | arabe mal géré = avis négatifs (12) | arabe **absent ou partiel, langue imposée** ; pas un reproche sur la mise en page |
| S19 | bruit, marche, eau, froid, forte lumière | sans « forte lumière » (aucune preuve) |
| S21 | heures vides repliées | BusyCal masque les heures **hors journée réglée** |
| S22 | NN/g, Carbon, Atlassian | NN/g ; Carbon pour les indicateurs d'état seulement |
| B1 | 7 produits | **6** nets, Notion Calendar limite |
| B2 | titre de tâche **en gras** + ligne grise | **non trouvée** : titre foncé en graisse **normale** + une petite ligne grise, 4 produits (Things, Rappels, To Do, Sunsama) |
| B4 | terminé atténué chez 5 | tâches faites atténuées : **3** (To Do, Sunsama, sous-liste de Things) ; le reste confirmé |
| B5 | couleur réservée au sens | les sources nommées disent : décor qui recule, peu de tailles, jamais la couleur seule |
| B8 | densité de Linear contre blanc de Things | la densité de Linear concerne la **navigation** |
| B9 | 4 produits | Things et Sunsama |
| S24 | une habitude prend 59 à 66 jours (médiane) | **invérifiable** (contrôle anti-robot) : ne fonde rien |

Confirmées telles quelles : F1, F2, F5, F8, F9, F10, F15, F22, F29, F31, F32 ; S2 à S16, S20, S23 ; B3, B6, B7, B10.
Leurs réserves (taille d'échantillon, auteur de l'étude) sont dans les annexes.

## 3. Points de donnée à lire avec leur correction

Lignes des fichiers « fonctions » et « facilité-beauté » non réécrites ; la correction est ici.

| point | correction |
|---|---|
| T1F-15 | Todoist ne crée pas d'événement récurrent mais un événement simple par occurrence ; la limite « horaire » n'est citée que pour Outlook |
| T3F-20 | « Private » chez Notion range des pages, pas des tâches |
| T3F-10 | page refusée (429) : ne fonde rien |
| T1S-10 | « technicien sur chantier » n'est pas sur la page (exemples : conduite, marche, magasin) |
| T2S-30 | page datée du 24/01/2012 : fait ancien |
| T3S-15 | Apple parle des fonctions **essentielles** |
| T5B-15 | l'éloge allemand porte sur Things seul |

## 4. Lanes renvoyées : les fichiers « voix » repris un par un

Les lanes des tours 1, 5 et 7 ont été relues **en entier** ; celles des tours 2, 3 et 6 sur les points fautifs et sur toutes les
voix des thèmes touchés ; le tour 4 n'avait aucun écart. Chaque fichier se termine par « Reprise après recontrôle » (avant / après /
raison). **Les comptes ci-dessous remplacent tous les comptes antérieurs.**

| Tour | ce qui a été relu | voix comptées | principaux changements de comptes (auteurs) |
|---|---|---|---|
| T1 | 75 points (3 invérifiables : T1V-09, 11, 13) | 75 → 59 | saisie trop coûteuse 12 → 8 ; liste qu'on n'ouvre plus 12 → 7 ; rituel 12 → 10 ; papier 18 → 16 ; outil tenu pour les autres ou mal relié 16 → 3 |
| T2 | 3 points + 8 voix | 76 (inchangé) | saisie trop coûteuse 7 → 4 |
| T3 | 2 points + 13 voix | 60 → 57 | liste trop longue 9 → 6 ; « série interrompue » et « la messagerie rappelle d'ouvrir l'outil » retirés |
| T4 | échantillon seul (13 sur 13) | 68 (inchangé) | aucun |
| T5 | 88 points | points gardés, 10 hors compte | papier 14 → 13 ; rituel 11 → 10 ; travail qui revient 6 → 2 (anecdote) |
| T6 | 3 points + les voix de 4 thèmes | points inchangés | saisir ou régler coûte 15 → 10 ; fidélité 18 → 14 ; téléphone fait moins 10 → 7 |
| T7 | 86 points, sur les pages déjà enregistrées | 86 → 80 points | « tient tant qu'il est neuf » 12 → 5 ; retard sous les yeux 6 → 8 ; notifications coupées 5 → 3 |

Motifs de retrait : auteur qui vend un outil, avis général au lieu d'un vécu, voix rangée dans un thème qu'elle ne dit pas, rôle non
écrit sur la page. **Limites** : après reprise, ces fichiers n'ont pas eu un second échantillon neuf ; le rangement d'une voix dans un
thème reste un jugement.

## 5. Discipline de lecture

Écarts au brief déclarés par les lanes elles-mêmes : quelques pages ouvertes en parallèle ou en boucle au lieu d'une par une ; une
seconde adresse essayée sur quelques sites qui avaient refusé (Workiz, Buildertrend, core.ac.uk, woodworker.de, AccountingWEB,
37signals). Aucun refus n'a été contourné, aucun navigateur automatisé n'a servi.

# Annexes — relevés bruts des agents de recontrôle

Recopiés tels quels : ils sont antérieurs à la reprise des voix (§ 4), qui prime sur leurs comptes.

## Annexe A — Affirmations F1 à F16

Aucun refus rencontré sur les pages rouvertes. Les points non cités dans la colonne 3 n'ont pas été rouverts.

| n° | ce qui est affirmé (court) | point(s) de donnée rouvert(s) | URL | verdict | remarque |
|---|---|---|---|---|---|
| F1 | Maroc UTC+0 permanent depuis le 20/09/2026 (IANA 2026c) ; données plus anciennes = heures fausses | T4F-01 / T3S-21 ; T4F-02 ; T4F-03 ; fichier de données « africa » (en plus) | https://data.iana.org/time-zones/tzdb/NEWS ; https://data.iana.org/time-zones/tzdb/africa ; https://fr.le360.ma/societe/retour-definitif-a-lheure-gmt-dimanche-20-septembre-2026_ZI5T7JUP7VG7ZLP7KJVY3CGA3E/ ; https://www.bladi.net/maroc-change-heure-microsoft-ibm-broadcom-travail,123874.html | tenue | NEWS, « Release 2026c - 2026-07-08 » : « Morocco moves to permanent +00 on 2026-09-20. » puis « Morocco plans to move back to permanent UTC, without daylight saving time transitions, on 2026-09-20 at 02:00. This also affects Western Sahara. » Zone Africa/Casablanca : « 1:00 Morocco %z 2026 Sep 20 2:00 » puis « 0:00 - %z ». Le360 (18/09, annonce, décret 2.26.530) et Bladi (20/09, fait accompli) concordent. IANA ne dit pas « heures fausses » : cela vient de Bladi (risque sur les systèmes à définition dépassée) et des règles de zone (+01 si données anciennes). 2026d à 2026f : aucune mention du Maroc. |
| F2 | Récapitulatif du matin (notification ou e-mail), souvent à activer | T2F-43 ; T2F-38 ; T1F-47 ; T3F-14 ; T2F-35 ; fil Asana du thème T3-6 | https://knowledge.hubspot.com/fr/tasks/task-reminders-and-daily-digest ; https://streak.com/post/introducing-streak-upcoming ; https://help.housecallpro.com/en/articles/15351133-tasks-on-jobs-and-estimates ; https://basecamp.com/updates ; https://help.folk.app/en/articles/15869200-tasks ; https://forum.asana.com/t/new-daily-summary-inbox-notification/102655.md | tenue | À activer : HubSpot (et au moins 3 tâches terminées dans les 17 derniers jours), Asana (e-mail, réglage du profil), Basecamp (mais résumé de l'ACTIVITÉ des projets, pas de la journée). D'office : Streak, Housecall Pro (5 h). folk = notification par tâche échue à 8 h, pas un récapitulatif. |
| F3 | Sans message à l'échéance on n'ouvre pas l'outil ; une liste sous les yeux fait revenir | T5V-40 ; T5V-33 ; T1V-39, 42, 44 | https://forum.cloudron.io/post/102790 ; https://help.nextcloud.com/t/how-to-use-deck-with-other-users/73253.md ; https://hn.algolia.com/api/v1/items/44864134 ; https://linuxfr.org/sondages/vous-utilisez-des-agendas-sous-quelle-forme | tenue en partie | Citations exactes. Les deux voix « n'ouvrent pas » parlent des AUTRES (un responsable de ses membres, une personne des utilisateurs de son service) : ce ne sont pas des personnes disant « je n'ouvre pas ». La seconde moitié tient. |
| F4 | Widget : peu d'informations, un seul usage ; saisie 92 % contre 73 % | T2S-17 ; T2B-06 ; T2B-07 ; T2B-08 | https://depts.washington.edu/chilllab/?p=151 ; https://developer.apple.com/videos/play/wwdc2020/10103/ ; https://developer.android.com/design/ui/mobile/guides/widgets | tenue en partie | Chiffres exacts : 92 % AVEC widgets, 73 % SANS (la phrase du brouillon se lit à l'envers). C'est un journal de SOMMEIL, 22 personnes, Android, 2015 : pas une liste de tâches. À écrire. |
| F5 | On imprime la liste du jour (au moins 8 utilisateurs, 3 fils Asana ; artisans) | T3F-36, 37, 38 (fils complets, pages 1 et 2 du premier) ; T2V-20 ; T2V-18 | https://forum.asana.com/t/printing-my-tasks/1236.md?page=1 et ?page=2 ; https://forum.asana.com/t/printout-of-only-my-tasks-today-prioritized-to-work-on-today/10753.md ; https://forum.asana.com/t/printing-daily-tasks/812359.md ; https://www.lawnsite.com/threads/how-do-you-organize.24836/ | tenue | Environ 15 auteurs dans les trois fils expriment le besoin d'imprimer (toutes listes, pas seulement « du jour ») : « au moins 8 » tient. Artisans : deux points lawnsite relus ; T2V-12, 32, 33 non relus. |
| F6 | Tâche liée à la fiche, visible des deux côtés chez 5 éditeurs | T1F-29, 40, 49, 46, 61 (les 5) | https://www.odoo.com/documentation/19.0/applications/essentials/activities.html ; https://knowledge.hubspot.com/tasks/use-tasks ; https://support.pipedrive.com/en/article/activities ; https://help.housecallpro.com/en/articles/15351133-tasks-on-jobs-and-estimates ; https://wiki.dolibarr.org/index.php?title=Module_Agenda | tenue en partie | 4 et non 5 (Odoo, HubSpot, Pipedrive, Housecall Pro). Dolibarr : la page dit seulement qu'on peut lier un projet, un tiers, un contact à un ÉVÉNEMENT d'agenda ; rien sur l'affichage depuis la fiche (doc 4.0.2, ancienne). |
| F7 | Agir depuis la tâche : appeler, WhatsApp, itinéraire, avec trace | T7F-33, 34, 35, 36, 37, 20 | https://help.onepagecrm.com/article/839-calls-texts-mobile-crm ; /848-whatsapp-crm-integration ; /840-tasks-mobile-crm ; https://help.servicetitan.com/docs/call-customers-from-servicetitan-mobile.md ; https://help.housecallpro.com/en/articles/2822808-directions-to-jobs-estimates ; https://help.close.com/docs/tasks.md | tenue en partie | Les trois actions existent, mais depuis la FICHE contact ou le CHANTIER, pas depuis la tâche (la lane le dit elle-même). Trace : ServiceTitan enregistre l'appel, OnePageCRM propose une note ; WhatsApp et SMS ne sont PAS enregistrés (OnePageCRM). Close ne documente que la clôture de la tâche d'appel par un appel. Reformuler : « depuis la fiche ; la trace n'est pas automatique pour WhatsApp ». |
| F8 | Tâches des fiches et automatismes dans UNE liste personnelle | T2F-39, 45, 02, 33, 38 ; T3F-06 ; (T2F-01) | https://trailhead.salesforce.com/content/learn/modules/to-do-list-for-task-management/discover-the-to-do-list ; https://docs.frappe.io/framework/assignments-and-todos ; https://support.servicem8.com/help-center/desktop/faq/how-to-create-and-use-checklists.md ; https://help.folk.app/en/articles/15869200-tasks ; https://streak.com/post/introducing-streak-upcoming ; https://linear.app/docs/my-issues | tenue | L'origine « automatisme » n'est explicite que chez Salesforce et Frappe (règles d'attribution) ; les autres disent surtout « ce qui m'est attribué ». Asana, Basecamp non rouverts. |
| F9 | La tâche automatique suit l'objet métier | T7F-10, 11, 14, 20, 35 | https://helpdesk.bitrix24.com/open/17636362/ ; https://docs.frappe.io/erpnext/user/manual/en/assignment-rule ; https://help.close.com/docs/tasks.md ; https://help.onepagecrm.com/article/840-tasks-mobile-crm | tenue | Clôture d'office (désactivable en partie), échéance recalée, suppression après confirmation : conformes. |
| F10 | Politique explicite des non faites chez 7 éditeurs | T2F-24, 26, 29, 30 | https://help.sunsama.com/docs/getting-started/basics/task-rollover-and-recurring-tasks-the-basics ; https://help.amazingmarvin.com/en/articles/3670563-rollover-scheduled-tasks ; https://help.reclaim.ai/en/articles/6937489 ; https://apps.apple.com/app/id6762262959 | tenue | Les 4 relus conformes ; Motion, Google, Outlook 12 non rouverts (comptage supérieur à 5). |
| F11 | Reproche : l'outil modifie, efface ou cache une tâche sans demande (6 auteurs) | T2V-37, 42, 47, 60, 62, 65 (les 6) | https://www.dolibarr.fr/forum/t/17702.json ; https://discuss.frappe.io/t/2363.json ; https://help.zoho.com/portal/en/community/topic/outbound-call-lists ; fiches Google Play (hl=ar, gl=SA) com.microsoft.todos, com.todoist, com.google.android.apps.tasks | tenue en partie | Nets : 37 (échu passé en « réalisé », appels ratés), 60 (récurrente manquée absente de la liste du jour), 62 (terminée masquée d'office après la coche). Faibles : 42 = clic sur X « par erreur » (geste de la personne, sans retour possible) ; 47 = demande de fonction (dates d'échéance d'appel pour que les retards ne disparaissent pas) ; 65 = veut voir la prochaine occurrence. Écrire « 3 nets, 3 voisins ». |
| F12 | Liste qui grossit : on n'ose plus l'ouvrir (12 voix) ; le reproche vise le tas, pas le rouge | T1V-09, 20, 28, 29, 30, 31, 32, 33, 34, 70, 73, 75 (les 12) ; T7V-07, 12, 17, 21, 22, 23, 24, 25 ; T3V-45 | HN 44864134, 29948616, 18891069, 41234038 ; xda-developers.com/no-to-do-list-experiment/ ; odoo.com/forum 225446 ; tech.amwaly.com 230770 ; apps.apple.com/sa (id1212616790) ; billet personnel de T1V-34 (URL dans la lane) ; linuxfr.org journal « comment vivre sans todo list » ; billet de T3V-45 (URL dans la lane) ; techcommunity 265600 ; talk.macpowerusers 28325, 37051 ; help.zoho.com (redatage) ; Play com.zoho.crm ; 2 recherches hn.algolia | tenue en partie | Les 12 citations y sont, mais « on n'ose plus l'ouvrir » n'est dit que par environ 3 (28, 29, 30, plus T7V-12). Les autres : solder en masse (09), coût de saisie (20), encombrement (32, 33, 34), lassitude ou usage épisodique (70, 73), charge trop forte (75). « Pas le rouge » est un constat du tour 7 seulement (« aucune voix de ce tour ») ; T3V-45 (un vendeur d'outil) cite « Red indicators » parmi ce qui l'accablait. Limiter la phrase. |
| F13 | « En attente de » : liste par personne, relance annulée si réponse (8 sources) | T4F-34 à 42 (GTD, Nirvana, Things, Asana, Outlook, Help Scout, Front, Tensoria) | https://en.wikipedia.org/wiki/Getting_Things_Done ; dev-helpdesk.nirvanahq.com/gtd/organize/add-contacts-to-tasks ; culturedcode.com/things/support/articles/2237050/ ; forum.asana.com 872723 ; support.microsoft.com (follow-up reminder) ; docs.helpscout.com/article/1572-snooze ; help.front.com/en/articles/2088 ; tensoria.fr/blog/relance-devis-ia-contexte-dossier | tenue en partie | 8 sources parlent de l'attente, pas des deux mécanismes. Annulation à la réponse : 3 (Help Scout par défaut, Front, Tensoria en conseil). Liste par personne : Nirvana (Things = une étiquette + une date). Outlook : aucune condition « sans réponse ». |
| F14 | Date « quand je m'y mets » distincte de l'échéance (Todoist, Things, TickTick) | T1F-04, 20, 54 (les 3) | https://www.todoist.com/help/articles/introduction-to-deadlines-uMqbSLM6U ; https://culturedcode.com/things/support/articles/2803579/ ; https://help.ticktick.com/articles/7055782408586526720 | tenue en partie | Todoist (échéance payante, « Business ») et Things : oui. TickTick : la page propose une date d'échéance OU une durée (heure de début et de fin) dans le même sélecteur, pas deux dates distinctes. Retirer TickTick. |
| F15 | Récurrence à deux logiques ; manquées qui s'empilent ; le récurrent doit revenir seul | T1F-06, 07, 24 ; T6F-25 ; T5V-31, 36, 37, 54, 55, 64 | todoist.com (recurring dates) ; culturedcode 2803564 ; help.amazingmarvin.com/en/articles/1951493-recurring-tasks ; help.nextcloud.com 156340 ; community.vikunja.io 2296 ; lobste.rs/s/dcckvi/ ; lobste.rs/s/1nhqml | tenue | Nuance : « revenir seul » est porté surtout par 31, 54, 64 ; 36 parle de suivi d'équipe et 55 d'habitudes. |
| F16 | Rappel perçu (alarme insistante, Fait/Reporter) ; voix plus insistants 6, coupés 5 | T1F-10, 55 ; T5F-09, 12 ; T7V-26 à 36 (les 11) | todoist.com (reminders) ; help.ticktick.com 7055782395743567872 ; vikunja.io/changelog/vikunja-2.9.0-was-released/ ; tasks.org/docs/notifications ; 2 sujets help.zoho.com ; forum.asana.com 801765 ; talk.macpowerusers 27823, 38722 et recherche ; Play com.ticktick.task ; dolibarr.fr 20802 ; hn.algolia 49313346 | tenue en partie | Éditeurs et 11 citations conformes. Des 5 « coupés », seul T7V-32 vise des rappels de tâches ; 34 à 36 visent les notifications en général (35 garde d'ailleurs ses tâches dans TickTick), 33 un suivi de santé. La lane le dit ; le brouillon doit le dire. |

### Bilan

- Contrôlés : 16. Tenues : 7 (F1, F2, F5, F8, F9, F10, F15). Tenues en partie : 9 (F3, F4, F6, F7, F11, F12, F13, F14, F16). Non tenues : 0. Non rouvrables : 0.
- À corriger dans la synthèse :
  1. F6 : « 4 éditeurs » (retirer Dolibarr).
  2. F7 : « depuis la fiche ou le chantier », et WhatsApp/SMS sans trace automatique.
  3. F12 : « environ 3 à 4 voix disent ne plus oser ouvrir » (12 = thème large) ; « pas le rouge » limité au tour 7.
  4. F14 : retirer TickTick.
  5. F13 : annulation à la réponse = 3 sources, liste par personne = 1.
  6. F11 : 3 reproches nets sur 6.
  7. F4 : préciser « journal de sommeil, 22 personnes », 92 % avec contre 73 % sans.
  8. F3 : voix de responsables parlant des autres. F16 : nature des 5 « coupés ».

## Annexe B — Affirmations F17 à F32

Pages rouvertes le 01/01/2027 avec `lire_page.sh`. « vu » = citation ou fait retrouvé dans la page rouverte. Les points non listés n'ont pas été rouverts.

| n° | ce qui est affirmé (court) | point(s) de donnée rouvert(s) | URL | verdict | remarque |
|---|---|---|---|---|---|
| F17 | Tâche née hors de l'outil : e-mail 4 éditeurs, messagerie 3, partage ; messagerie canal des tâches (7 voix) | T3F-32 (vu) ; T3F-22/23 (vu) ; T3F-25 (vu) ; T3F-17 (vu) ; T3F-26 (vu) ; T3F-29 (vu) ; T3F-34 (vu) ; Linear my-issues (tickets créés via Slack, vu) ; T1V-03, 12, 57, 42, 54, 55 (vu) | linear.app/docs/creating-issues ; linear.app/docs/my-issues ; support.awork.com/en/articles/5361756-creating-tasks-from-emails ; support.atlassian.com/trello/docs/trello-inbox/ ; …/save-slack-messages-to-inbox/ ; atlassian.com/blog/trello/send-tasks-to-trello-board ; support.microsoft.com/en-us/planner/training/manage-your-tasks-with-my-tasks-and-my-day ; any.do/blog/manage-tasks-directly-in-whatsapp-with-any-do/ ; hn 36791434, 29948616 ; alfarhan.ws/posts/whatsappinbiz/ ; apps.apple.com/sa (Trello, avis) | tenue en partie | Les comptes 4 et 3 tiennent (Linear-Slack : une phrase, sans détail ; le partage n'est vu que chez Trello). Les « 7 voix » sont « WhatsApp OU courriel » : 3 seulement citent WhatsApp (03, 12, 57), les autres parlent de courriel. Linear : adresse e-mail d'équipe, pas liste personnelle. |
| F18 | Hors ligne : niveaux très différents ; aucun éditeur n'explique les conflits ; synchro/bogues = premier motif d'abandon (22 auteurs) | T2F-44 (vu) ; T2F-05 (vu) ; T2F-09 (vu) ; T6V-33, 65, 74, 63 (vu) | odoo.com/documentation/20.0/fr/…/offline_mode.html ; support.servicem8.com (offline) ; help.connecteam.com 9414361 ; Play : TickTick es-CO, Planner es-ES, To Do fr-MA | tenue en partie | Niveaux et absence d'explication des conflits : vus sur les 3 pages rouvertes (Organilog et Google Agenda non rouverts). « Premier motif d'abandon » ne tient pas : le thème de la lane est « synchro, gel, bogue ou mise à jour : la confiance tombe », thème le plus fréquent du tour 6 seulement ; plusieurs de ces voix ne disent pas qu'elles abandonnent. |
| F19 | Le téléphone fait moins que l'ordinateur (10 auteurs FR/ES/AR) | T6V-109, 108, 58, 48, 63, 60 (vu) | Play : Fieldwire fr-FR, Bitrix24 fr-MA, Odoo ar-MA, Planner es-ES et fr-FR | tenue | 10 auteurs (FR 5, ES 3, AR 2). La lane écrit « moins (ou autre chose) » : plusieurs sont des pannes (photo, synchro) ; T6V-60 compare iPhone et Android, pas téléphone et ordinateur. |
| F20 | Issue explicite (tenu, absent) chez 3 éditeurs ; clôture d'office Zoho ; déplacer avec choix de prévenir ; annuler distinct de supprimer ; trois portées | T4F-24/25 (vu) ; T4F-22/23/26 (vu) ; page HighLevel (T4F-09) ; T4F-30/31 (vu) ; T4F-28 et 21 (vu) | zoho.com/crm/help/check-in.html ; cal.com/help/bookings/manage-a-booking.md ; help.gohighlevel.com 155000009382 ; support.google.com/calendar/answer/37113 ; support.microsoft.com change-an-appointment | tenue en partie | « Tenu / absent chez 3 » ne tient pas : seul Cal.com documente « absent » ; Zoho dit au contraire « There is no status update for meetings » (il n'a qu'un pointage de visite) ; la page HighLevel (bêta privée) montre une liste « Status » sans ses valeurs. Le reste est vu. |
| F21 | Carte et itinéraire du jour chez 5 éditeurs ; trajet et marge chez 4 | T6F-13 à 17 (vu) ; T4F-08, 11, 12 (vu), HighLevel T4F-09 (vu) | odoo.com/fr_FR/app/field-service-features ; help.fergus.com 425841 ; fieldpulse.com/features/dispatching-app ; zuper.co/… ; support.omnigroup.com (perspectives) ; flexibits.com/fantastical/help/travel-time ; google 10729749 ; help.calendly.com 223195428 | tenue en partie | 5 montrent une carte ; un itinéraire n'est écrit que chez Odoo (« daily itineraries ») et Zuper (« route plans »). Trajet/marge 4 : vu (trajet : Fantastical, HighLevel ; marge : Google, Calendly). |
| F22 | Jours fériés et absences visibles dans l'agenda (4 éditeurs) | T5F-20, 29, 32, 43 (vu) | docs.nextcloud.com (calendar) ; helpdesk.bitrix24.com/open/18068292 ; holded.com/es/…/ausencias ; google 13748345 | tenue | Aucun ne fait forcément les deux : fériés chez Google et Nextcloud ; absences chez Bitrix24 (tableau des absences) et Holded (calendrier d'équipe). |
| F23 | Terminées : 6 voix les veulent consultables, 2 disparues ; « voir le fait motive » (4) | T7V-02, 03, 04, 05, 15, 53, 11, 18 (vu) ; T2V-06, 10, 56, 62 (vu) | techcommunity.microsoft.com 1241046 et 265600 ; hn 41234038 ; contractortalk.com 14543 ; talk.macpowerusers.com 28325 ; finehomebuilding (how-ro-remember) ; Play Todoist ar ; blog personnel du point T2V-56 | tenue en partie | « Consultables » : 4 et non 6, toutes dans un seul fil Microsoft To Do (02-05). T7V-15 et 53 disent le plaisir de cocher ou de barrer, pas de retrouver. « Disparaître » : T7V-18 ne vise que le calendrier (récurrentes), T7V-11 masque. « Voir le fait » : 06 et 10 parlent de barrer ou finir la liste (10 jette l'ancienne feuille) ; seuls 56 et 62 parlent de voir le fait. |
| F24 | Rituel court, report à la main : ce qui fait revenir (12/8/11 voix) ; 4 éditeurs | T1V-37, 39, 41 ; T5V-02 ; T2V-06 (vu) ; T1F-51, 53, Todoist, My Day (vu) | hn 29948616, 44864134, 31378283 ; finehomebuilding (getting-staying-organized) ; help.sunsama.com/docs/daily-shutdown ; akiflow.featurebase.app (rituals) ; todoist.com (today view) ; support.microsoft.com (My Day) | tenue en partie | Comptes 12/8/11 conformes aux tableaux des lanes ; voix vues. Les 4 éditeurs documentent un rituel, pas le report à la main : Sunsama reporte d'office (« They roll over to the next day »), My Day se vide la nuit. |
| F25 | Un responsable qui vérifie ou impose fait tenir la liste (8) ; outil d'entreprise = saisie pour les autres (16) | T3V-04, 15, 16, 18, 26, 29, 31, 34 (vu) ; T1V-01, 02, 08, 10, 11 (vu), 04 (relu en contexte) | community.squareup.com …636031 ; plumbingzone.com 27991 ; community.spiceworks.com/t/1011251 ; hn (recherche CRM) ; appvizer ; odoo.com/forum (162695 et 90727) ; hn 36791434 | tenue en partie | 8 : la vérification d'un responsable est nette en 15, 16, 18, 04 (4 voix). 26, 29, 31, 34 portent sur des tickets d'informatique saisis par des usagers (26 : le technicien saisit à leur place), pas sur une liste tenue. 16 : le thème de la lane est « saisie pour les autres OU mal relié au travail réel » (10 et 11 : agenda vide, action obligatoire souhaitée). T1V-04 est un prétexte de vendeurs cité par un concepteur, pas un vécu. |
| F26 | Planification/IA : proposition en aperçu à approuver (Morgen, SkedPal, Tiimo ; Structured, Planner) | T6F-01, 04, 05, 07, 08 | morgen.so/guides/plan-your-day-using-the-ai-planner ; skedpal.com ; tiimoapp.com ; help.structured.app/en/articles/5370562 ; support.microsoft.com/en-us/planner/whats-new-in-microsoft-planner | tenue en partie | Aperçu ou relecture vus chez Morgen, Structured (sous-tâches) et Planner seulement. Les pages SkedPal et Tiimo ne parlent ni d'aperçu ni d'approbation : les retirer de cette affirmation. |
| F27 | Séries et compteurs : effets chiffrés dans les deux sens | T2S-47, 48, 49 (vu) | blog.duolingo.com/improving-the-streak ; arxiv.org/abs/2006.02371 ; lerner.udel.edu (streaks) | tenue en partie | Effets dans les deux sens : oui. Chiffrés : seulement le côté positif de Duolingo (+3,3 % à 14 j, plus de 40 % de séries de 7 j ; chiffres internes). Objectifs quotidiens moins atteints, séries brisées, retrait sur GitHub : sans chiffre dans les pages lues (résumé arXiv seulement). |
| F28 | Ordre personnel, manuel, privé (« Up Next » ; 6 éditeurs) | T3F-09 : NON ROUVRABLE (HTTP 429) ; T3F-21, 25, 17, Asana (T3F-02), Notion (vu) | updates.37signals.com (429, site abandonné) ; support.awork.com 5343969 ; support.atlassian.com trello-inbox ; support.microsoft.com my-tasks ; asana.com/features/…/my-tasks ; notion.com/help/home-and-my-tasks | tenue en partie | Les 6 éditeurs comptent « une part à soi » (tâches privées, boîte personnelle, ordre invisible), pas un ordre manuel privé : celui-ci n'est établi que par Basecamp, page refusée ce jour (ni confirmée ni infirmée ; une copie locale antérieure est apparue dans une recherche, elle n'est pas comptée). Asana : sections personnelles réorganisables ; Notion : la page vue parle de « Private pages », pas de tâches. |
| F29 | Papier : premier contournement (18/22/14/14) ; perd sur rappel daté, mobilité, partage | T1V-20, 14, 74, 49, 47, 41, 45 ; T2V-06 ; T3V-15 ; T5V-01, 02, 04 (vu) | tech.amwaly.com ; hn 33582264, 31378283 ; blogdumoderateur.com ; finehomebuilding ; community.squareup.com | tenue | Comptes conformes aux tableaux des lanes ; voix rouvertes conformes. Au tour 6 le papier ne compte que 8 voix (non cité par l'exigence). |
| F30 | Coût de saisie ou d'entretien : on lâche (12/7/15) | T1V-20, 22 ; T2V-01 ; T6V-14 (vu) | tech.amwaly.com ; hn 29948616 ; finehomebuilding (how-do-you-stay-organized) ; forum.heatinghelp.com 205499 | tenue en partie | Comptes conformes aux tableaux. « On lâche » ne vaut pas pour toutes : T6V-14 est une question d'un proche (ne pas ajouter une chose à gérer), T1V-22 continue avec une méthode plus simple ; le thème du tour 6 est « saisir, régler ou comprendre coûte trop ». |
| F31 | IJHCS 2016 : 75/164 outil dédié, 89/164 aucun ; les 5 combinaisons les plus fréquentes incluaient du papier | PDF de l'étude, chaque chiffre relu | cs.ubc.ca/labs/edapt/papers/haraty2016_2.pdf | tenue | Vu : 178 répondants, 164 analysés, 75 (46 %), 89 (54 %, « aucun outil dédié », pas « aucun outil » : 35 sans liste), « The five most frequent tool combinations … include paper », 8/6/3, 40/75. Échantillon universitaire (49 %), 75 % de femmes. |
| F32 | Structured : 24 265 tâches, 49,5 % faites, 32 % abandonnées ; 61,8 % contre 31,5 % | PDF de l'étude, chaque chiffre relu | arxiv.org/pdf/2609.15904 | tenue | Vu, avec 957 utilisateurs, six semaines. Réserves à dire : prépublication cosignée par des employés de Structured ; « toute la journée » = 416 tâches seulement contre 23 848 à heure ; « abandonnée » = ni cochée ni autrement close (le fait non coché est possible). |

### Bilan

16 exigences contrôlées (F17 à F32). **Tenues : 5** (F19, F22, F29, F31, F32). **Tenues en partie : 11** (F17, F18, F20, F21, F23, F24, F25, F26, F27, F28, F30). **Non tenues : 0** (en tant qu'exigence entière). **Non rouvrables : 0 exigence ; 1 page** (Basecamp « Up Next », HTTP 429, site non réessayé).

À corriger dans la synthèse :
- F17 : « 7 voix : WhatsApp ou courriel ».
- F18 : supprimer « premier motif d'abandon » ; écrire « thème le plus fréquent du tour 6 : la confiance tombe (22 auteurs) ».
- F20 : « absent » documenté chez Cal.com seul ; Zoho n'a aucun statut de rendez-vous.
- F21 : « carte chez 5 ; itinéraire du jour chez 2 (Odoo, Zuper) ».
- F23 : « consultables : 4 voix, un seul fil » ; nuancer « voir le fait motive ».
- F24 : retirer « report à la main » de l'appui des éditeurs (Sunsama reporte d'office).
- F25 : « 4 voix sur la vérification par un responsable (plus 4 sur des tickets informatiques) » ; « 16 voix : saisie pour les autres ou mal reliée au travail ».
- F26 : aperçu à approuver : Morgen, Structured, Planner seulement.
- F27 : « chiffré seulement côté positif (Duolingo, chiffres internes) ».
- F28 : « 6 éditeurs ont une part à soi ; l'ordre manuel privé : Basecamp (page non rouvrable ce jour) ».
- F30 : « saisir ou régler coûte trop » plutôt que « on lâche » pour toutes les voix.

## Annexe C — Affirmations S1 à S24

Pages rouvertes dans cette session avec lire_page.sh. Les points non listés ci-dessous n'ont pas été rouverts.

| n° | ce qui est affirmé (court) | point(s) de donnée rouvert(s) | URL | verdict | remarque |
|---|---|---|---|---|---|
| S1 | Saisie en une ligne, date en langage naturel (4 éditeurs + NN/g) ; calendrier > saisie texte (1000 participants) | T1S-07, T1S-06, T1S-24, T1S-32, T1S-30, T2S-26, T1S-40/41 | https://www.census.gov/library/working-papers/2026/adrm/rsm2026-08.html ; https://www2.census.gov/library/working-papers/2026/adrm/cbsm/rsm2026-08.pdf ; https://www.nngroup.com/articles/date-input/ ; https://www.todoist.com/help/articles/use-task-quick-add-in-todoist-va4Lhpzz ; https://flexibits.com/fantastical/help/adding-events-and-tasks ; https://culturedcode.com/things/features/ ; https://culturedcode.com/things/support/articles/9780167/ ; https://www.sunsama.com/blog/the-official-daily-planning-guide ; https://help.sunsama.com/docs/usage-guides/daily-planning | tenue en partie | (a) Todoist et Fantastical : oui. Things lit le langage naturel dans la fenêtre « When » / échéance, pas dans une ligne de saisie de la tâche. Sunsama : seulement « draft the memo at 11 » (une heure), dit à un agent de planification. (b) NN/g recommande de pouvoir taper la date, sans parler de langage naturel. (c) L'étude (1000 participants, dates proches) est confirmée (efficacité contre le texte, rapidité contre texte et liste sur la plupart des tâches), mais sa « saisie texte » est un champ de date à format fixe, PAS le langage naturel : elle ne contredit pas la saisie en une phrase. |
| S2 | Dates françaises ambiguës ; bogues et limites chez Todoist | T2S-31, 32, 27, 28 | https://www.frenchtoday.com/?p=49305 ; https://www.todoist.com/help/articles/2026-changelog ; https://www.todoist.com/fr/help/articles/introduction-to-recurring-dates-YUYVJJAV | tenue | Le bogue « le 22 à 10h » est annoncé corrigé. |
| S3 | Annuler plutôt que confirmer | T1S-20, 21 | https://www.nngroup.com/articles/confirmation-dialog/ ; https://alistapart.com/article/neveruseawarning/ | tenue | NN/g garde la confirmation pour les actions graves ou irréversibles. |
| S4 | Un message fugace ne doit pas être seul porteur d'« Annuler » ; Fluent 7 s sans action | T7S-26, T6S-12, T6S-13, T7S-25, T7S-30 | https://fluent2.microsoft.design/components/web/react/core/toast/usage ; https://design.gitlab.com/patterns/saving-and-feedback ; https://primer.style/accessibility/toasts ; https://carbondesignsystem.com/components/notification/usage/ ; https://www.w3.org/WAI/WCAG22/Understanding/timing-adjustable.html | tenue | 7 s confirmé (message sans action). WCAG 2.2.1 = niveau A (désactiver, régler ou prolonger ; exempté si une autre voie sans minuterie existe). |
| S5 | Ne jamais perdre la saisie : brouillon ou confirmation | T6S-09, 10, 11 | https://developer.apple.com/design/human-interface-guidelines/sheets.md ; https://design-system.agriculture.gov.au/patterns/warn-before-leaving ; https://design.gitlab.com/patterns/saving-and-feedback | tenue | GitLab et l'administration australienne visent des saisies longues ou des formulaires, pas une saisie rapide. |
| S6 | 0,1 s / 1 s, 200 ms ; affichage optimiste ; ni squelette ni roue sous 1 s | T3S-01 à 04 | https://www.nngroup.com/articles/response-times-3-important-limits/ ; https://www.nngroup.com/articles/skeleton-screens/ ; https://web.dev/articles/inp ; https://react.dev/reference/react/useOptimistic | tenue | « Pas nécessaires » sous 1 s : NN/g seul. 200 ms = seuil INP « correct ». |
| S7 | Cibles ~1 cm ; 24 px mini AA (2.5.8) ; alternative à tout glisser (2.5.7) | T1S-10, 11, 18 | https://www.nngroup.com/articles/touch-target-size/ ; https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html ; https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html ; https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html | tenue | 2.5.8 AA, 24 × 24 px CSS ou espacement équivalent ; 2.5.7 AA, alternative au simple pointeur sauf glisser essentiel ; 44 × 44 = AAA (2.5.5). |
| S8 | Balayages iOS connus à 64-80 % ; une animation d'indice ne suffit pas | T6S-01, 04 | https://inria.hal.science/hal-02293836/document ; https://pepite-depot.univ-lille.fr/LIBRE/EDMADIS/2023/2023ULILB045.pdf | tenue | 64,1 % (laboratoire, 28 p.) et 80,2 % (enquête, 144 réponses, une médiane, déclaratif) ; utilisateurs d'iPhone, balayages révélant des boutons. La thèse constate que les indices transitoires n'ont pas amélioré la découverte ; l'explication citée est une hypothèse. |
| S9 | Raccourcis à un caractère désactivables ou réassignables (2.1.4) ; pièges AZERTY ; Todoist prévient | T2S-35, 38, T1S-28 | https://www.w3.org/WAI/WCAG22/Understanding/character-key-shortcuts.html ; https://www.todoist.com/help/articles/use-keyboard-shortcuts-in-todoist-Wyovn2 ; https://forum.obsidian.md/t/cmd-keybinding-results-in-cmd-on-french-keyboard/67576 | tenue | 2.1.4 = niveau A, trois voies : désactiver, réassigner, ou actif seulement au focus. Le cas Obsidian porte sur Cmd+:, pas sur un caractère seul. |
| S10 | Asana : tâche sur 3 lignes, plaintes de 7 utilisateurs, mode compact ; Salesforce compact | T5S-01 à 03, T5B-01 | https://forum.asana.com/t/introducing-a-newly-redesigned-my-tasks-on-mobile/593396.md ; https://developer.salesforce.com/blogs/2018/08/new-density-settings-for-the-lightning-experience-ui-in-winter-19 | tenue | 7 plaintes sur la densité comptées (page 1), 1 avis favorable ; fil 2023-2024. Salesforce (2018) concerne les fiches. |
| S11 | Sélection multiple et action groupée | T5S-05, 06, 07 | https://learn.microsoft.com/windows/apps/design/controls/selection-modes ; https://playbook.ebay.com/design-system/patterns/bulk-editing ; https://help.taskade.com/en/articles/8958578-bulk-actions-mobile | tenue | Aucune mesure. |
| S12 | Retard : report auto, archivage, section repliable, pas de rouge (opinions) | T2S-43 à 46 | https://help.sunsama.com/docs/getting-started/basics/task-rollover-and-recurring-tasks-the-basics ; https://www.todoist.com/help/articles/2026-changelog ; https://hn.algolia.com/api/v1/items/49894784 | tenue | « Pas de rouge » ne vient que d'un seul auteur qui présente sa propre appli. |
| S13 | Groupage 3 fois par jour meilleur ; tout couper n'aide pas ; Apple réserve l'urgent | T2S-11, 15 | https://static1.squarespace.com/static/57a40c19414fb54f51f8095f/t/614a55faa7b89e25f4e48ad1/1632261627146/2019+Fitz+Batching.pdf ; https://developer.apple.com/design/human-interface-guidelines/managing-notifications.md | tenue | n = 237, 2 semaines, notifications du téléphone en général (pas des rappels de tâches) ; comparaison au réglage habituel ; une fois par heure presque sans effet. Le « lower productivity » du résumé est contredit par les résultats (plus productifs). Apple : en cours ou dans l'heure. |
| S14 | La pastille chiffrée attire fort les clics : la réserver | T4S-22, 23, 24 | https://pmc.ncbi.nlm.nih.gov/articles/PMC9246170/ ; https://www.carbondesignsystem.com/patterns/status-indicator-pattern ; https://linear.app/docs/inbox | tenue | Premier clic sur une capture avec une seule pastille (1 095 recrutés). « La réserver » vient surtout de Carbon ; Linear dit seulement que le compte est réglable. |
| S15 | Aide au moment utile, pas de tutoriel au lancement ; état vide utile | T4S-08, 12, T2S-40, T2B-10 | https://www.nngroup.com/articles/onboarding-tutorials/ ; https://cloudscape.design/patterns/general/onboarding/ ; https://www.nngroup.com/articles/mobile-tutorials/ ; https://carbondesignsystem.com/patterns/empty-states-pattern/ | tenue | Atlassian et Fluent non rouverts. |
| S16 | « vous » par défaut (guide Microsoft) ; une seule forme verbale | T4S-14, 17 | https://download.microsoft.com/download/c/7/9/c7921dbd-4531-4a4e-8490-e4656d739f3d/fra-fra-StyleGuide.pdf ; https://vitrinelinguistique.oqlf.gouv.qc.ca/24208/la-grammaire/le-verbe/modes/imperatif/distinction-entre-limperatif-et-linfinitif | tenue | — |
| S17 | Dates relatives si proches, absolues quand le jour compte (Primer, Cloudscape, Microsoft) ; « 14 h 30 » (OQLF) ; lundi, 24 h (CLDR) | T4S-18, 19, 20, T3S-19, 22, 23 | https://primer.style/product/components/relative-time/guidelines ; https://cloudscape.design/patterns/general/timestamps/ ; https://learn.microsoft.com/en-us/style-guide/a-z-word-list-term-collections/term-collections/date-time-terms ; les deux pages OQLF 21242 et 21516 ; https://raw.githubusercontent.com/unicode-org/cldr/main/common/supplemental/supplementalData.xml | tenue en partie | La page Microsoft parle d'abréviations, rien sur relatif/absolu : le retirer de cette parenthèse. Primer : absolu au-delà d'un mois. OQLF : « h » dans les textes, mais « 14:30 » admis sur téléphone et dans les horaires. CLDR confirmé (lundi, samedi-dimanche, H pour MA). |
| S18 | Miroir de la disposition, pas des chiffres ni de la coche ; direction par contenu ; arabe mal géré = avis négatifs (12 auteurs) | T3B-08, 09, T3S-17, T6V-55, 56, 101, 102, 103 | https://developer.apple.com/design/human-interface-guidelines/right-to-left.md ; https://www.w3.org/International/questions/qa-html-dir ; https://play.google.com/store/apps/details?id=com.trello&hl=ar&gl=MA ; https://play.google.com/store/apps/details?id=com.bitrix24.android&hl=ar&gl=MA | tenue en partie | Partie design tenue (dans les contrôles de progression, l'ORDRE des chiffres s'inverse). Les « 12 auteurs » NE portent PAS sur un arabe mal géré : thème « arabe absent ou partiel, langue imposée », dont au moins un avis positif (T6V-56), des cas FR et ES (d'après le fichier de lane), aucun sur la mise en page droite à gauche. Reformuler : « l'arabe absent ou la langue imposée reviennent dans les avis ». |
| S19 | Bruit, marche, mains chargées, eau, froid, forte lumière dégradent la saisie | T3S-24, 25, 26, T4S-29, 30, 31 | https://par.nsf.gov/servlets/purl/10356431 ; https://www.dcs.gla.ac.uk/~rod/publications/MusMur16.pdf ; https://arxiv.org/pdf/2512.16472 ; https://faculty.washington.edu/wobbrock/pubs/icmi-18.02.pdf ; https://zenodo.org/record/1109625/files/article.pdf ; https://pmc.ncbi.nlm.nih.gov/articles/PMC5213401 (reCAPTCHA) | tenue en partie | Bruit (mots de commande vocaux), marche, mains chargées (effet faible, 100 à 98,1 %), eau, froid : confirmés en études contrôlées. « Forte lumière » n'est fondée par aucun point : T4S-31 (non rouvrable) est décrit par la lane comme une étude de polarité en laboratoire « pas au soleil », et la lane T3 dit n'avoir aucune mesure en plein soleil. Retirer « forte lumière ». |
| S20 | Retrouver par petits pas dans des emplacements connus (3 équipes) | T6S-05, 07, 08 | https://hci.rwth-aachen.de/materials/conferences/CHI2004/1p415.pdf ; https://epub.uni-regensburg.de/22696/1/sigir2011_email_logs.pdf ; https://is.biu.ac.il/files/is/The%20use%20of%20attention%20resources%20in%20navigation%20versus%20search.pdf | tenue | Fichiers et courriels, 2004-2012 ; pas des tâches. T6S-06 non rouvert. |
| S21 | « Toute la journée » à part ; trois jours glissants sur iPhone ; heures vides repliées (BusyCal) | T2S-22, 23, T5B-03 | https://www.todoist.com/help/todoist/get-started/time-blocking-in-todoist-d6Pf1uTpc ; https://www.busymac.com/docs/faqs/day-week-view-missing-hours | tenue en partie | Todoist confirmé. BusyCal ne replie pas les heures « vides » : il masque les heures HORS de la journée réglée (option activable, bouton pour revoir). Écrire « heures hors journée repliées ». |
| S22 | Une icône porte un libellé visible (NN/g, Carbon, Atlassian) | T4S-21, page Carbon de T4B-01, T4B-03/06 | https://www.nngroup.com/articles/icon-usability/ ; https://www.carbondesignsystem.com/patterns/status-indicator-pattern ; https://atlassian.design/components/lozenge/usage ; https://atlassian.design/foundations/typography | tenue en partie | NN/g (2014) : oui. Carbon : libellé exigé pour les indicateurs d'état, pas pour toute icône. Atlassian : aucune des deux pages ne le demande et aucun point de la lane ne le dit (pastille : « Icon (optional) »). |
| S23 | Saisir sans ouvrir l'application | T4S-27, 25 | https://9to5mac.com/2025/10/28/ios-26-gives-apples-reminders-app-a-new-faster-way-to-add-tasks/ ; https://how-to-use-guide.akiflow.com/overview-the-command-bar | tenue | Things (T4S-28) non rouvert. |
| S24 | Une habitude prend des mois (médiane 59 à 66 jours) | T4S-01 (non rouvert) | https://pmc.ncbi.nlm.nih.gov/articles/PMC11641623/ | non rouvrable | Le site a opposé un reCAPTCHA plus tôt dans cette session (PMC5213401) : aucune autre adresse tentée, aucun contournement. Ni confirmée ni infirmée ; la lane précise : comportements de santé, risque de biais élevé. |

### Bilan

24 affirmations contrôlées : **17 tenues** (S2-S16, S20, S23) ; **6 tenues en partie** (S1, S17, S18, S19, S21, S22) ; **0 non tenue** ; **1 non rouvrable** (S24).

À corriger dans la synthèse :
- S1 : « 4 éditeurs » devient 2 nets (Todoist, Fantastical ; Things dans le champ date, Sunsama via un agent) ; l'étude calendrier/texte ne teste pas le langage naturel.
- S17 : retirer Microsoft de « relatif/absolu » ; noter que « 14:30 » est admis sur téléphone (OQLF).
- S18 : remplacer « arabe mal géré = motif d'avis négatifs (12 auteurs) » par « arabe absent ou partiel, langue imposée (12 auteurs, pas tous négatifs ni tous sur l'arabe) ».
- S19 : retirer « forte lumière ».
- S21 : « heures hors journée », pas « heures vides ».
- S22 : retirer Atlassian ; limiter Carbon aux indicateurs d'état.
- S24 : à garder seulement avec la mention « non recontrôlé ».

## Annexe D — Affirmations B1 à B10

18 captures retéléchargées et regardées une à une, les 12 produits de la lane couverts (numéros T7 : 01, 02, 03, 04, 08, 10, 11, 13, 14, 15, 16, 17, 19, 20, 21, 22, 23, 24). Ce sont des visuels de vente.

### A. Ce que je vois, image par image
T = grand titre qui domine ; G = titre de tâche + une ligne grise ; F = peu ou pas de filets ; Fait = terminé gardé atténué ; J = en-têtes jour ou moment ; M = signe tâche/événement ; + = « + » rond en bas à droite. « - » = non vu ou sans objet.

| image | T | G | F | Fait | J | M | + | remarque |
|---|---|---|---|---|---|---|---|---|
| 01 Things, menu | - | - | oui (2 filets) | - | - | - | oui | |
| 02 Things, Today | oui | oui, titre NON gras | oui (1) | - | oui (This Evening) | oui (case / heure colorée) | oui | |
| 03 Things, Upcoming | oui | oui, NON gras | oui (filet d'en-tête de jour) | - | oui | oui | oui | |
| 04 Things, saisie | - | - | filets entre sous-éléments | oui, un sous-élément coché grisé | - | - | - | pas une liste de tâches |
| 11 Rappels, Today | oui | oui, NON gras (lignes 2 parfois colorées) | oui (2) | - | oui | - | oui | |
| 13 TickTick, mois et jour | non (petit titre centré) | non | oui (vue jour) | - | non | non | - | |
| 14 TickTick, Inbox | oui | non (une ligne) | oui | - | oui | - | - | |
| 15 To Do | oui | oui, NON gras | oui (cartes) | oui (barré, grisé) | - | - | - | |
| 16 Google Agenda | non (« January » moyen) | non (blocs colorés) | oui | non (tâches cochées non atténuées) | colonne de dates (variante) | oui (rond coché) | oui | |
| 21 Sunsama | oui (« Monday ») | oui, NON gras | oui | oui (2 grisés) | - (un seul jour) | - | - | |
| 20 Fantastical | oui (« September 2025 ») | non (heure AU-DESSUS) | oui (1 entre jours) | événement PASSÉ atténué, pas une tâche faite | oui | oui (point / case) | - | |
| 17 Linear, boîte de réception | titre présent, modeste | gras seulement pour le non lu ; 1 à 2 lignes grises | oui | « lu » atténué, pas terminé | non | - | non (bouton rond sans « + ») | ce sont des notifications |
| 19 Linear, ordinateur | non | non (une ligne) | oui | - | par état | - | - | |
| 08 Todoist, 3 jours | non | - | quadrillage | - | colonnes | oui (rond / barre) | - | |
| 10 Todoist, ordinateur | - (liste masquée) | non : ligne 2 verte et rouge, projet à droite | non (filets entre lignes) | - | - | - | - | |
| 22 Structured | non | non | oui | - | bande de semaine | non (rond partout) | oui | |
| 23 Notion Calendar | titre gras « January 2024 », la grille colorée domine | - | grille | événements passés ou barrés, pas des tâches | jours | non vu | - | |
| 24 Akiflow | - | - | - | - | un jour | oui (case / pictogramme) | - | illustration |

### B. Verdicts

| n° | ce qui est affirmé (court) | point(s) rouvert(s) | URL | verdict | remarque |
|---|---|---|---|---|---|
| B1 | grand titre dominant, 7 produits | images 02, 03, 11, 14, 15, 21, 20, 23 | lane T7, tableau A | tenue en partie | Mon compte : 6 nets (Things, Rappels, TickTick liste, To Do, Sunsama, Fantastical). Notion Calendar est le 7e, limite : titre gras mais pas l'élément dominant. La vue calendrier de TickTick n'a pas de grand titre ; Google, Linear, Todoist, Structured non. |
| B2 | titre de tâche EN GRAS + une ligne grise, 6 produits | 02, 03, 11, 15, 21, 17, 10 | idem | non tenue | Aucun gras sur Things, Rappels, To Do, Sunsama (graisse normale, presque noir). La lane dit « presque noir », pas « en gras ». Mon compte de « titre foncé + ligne grise » : 4 nets ; Linear 5e limite (notifications, gras = non lu) ; Todoist non sur l'image 10 (ligne colorée). À réécrire : « titre foncé en graisse normale + une petite ligne grise (4 produits) ». |
| B3 | peu ou pas de filets, 6 produits | 01, 02, 03, 11, 14, 16, 17, 21 | idem | tenue | Les 6 confirmés ; To Do et Fantastical aussi (8). Contre : Todoist ordinateur (filets fins). |
| B4 | terminé atténué (5) ; en-têtes (5) ; rond/case tâche contre événement (5) ; « + » (4) | 04, 15, 21, 20, 23 ; 02, 11, 14, 16, 20 ; 02, 20, 16, 08, 24 ; 02, 11, 16, 22 | idem | tenue en partie | Terminé : le 5 ne tient pas. Tâches FAITES atténuées : 3 (To Do, Sunsama, Things en sous-liste). Fantastical et Notion Calendar montrent des événements passés. La lane écrivait « terminé ou passé ». En-têtes : 5 tient (Google = colonne de dates). Signe tâche/événement : 5 tient (Akiflow = illustration). « + » : 4 tient (Things, Rappels, Google, Structured). |
| B5 | calme, couleur réservée au sens, peu de tailles ; jamais la couleur seule | Linear 2026 (« a few notches dimmer », « Structure should be felt not seen », gris moins saturé) ; NN/g (« Use no more than 3 sizes ») ; Atlassian (« Don't use color alone ») ; Carbon (« at least three of these elements ») | linear.app/now/behind-the-latest-design-refresh ; nngroup.com/articles/visual-hierarchy-ux-definition/ ; atlassian.design/components/lozenge/usage ; carbondesignsystem.com/patterns/status-indicator-pattern | tenue en partie | « Décor qui recule », « peu de tailles », « jamais la couleur seule » : tenus. « Couleur réservée au sens » n'est dit par aucune des pages rouvertes parmi les quatre nommées (NN/g dit 2 couleurs principales + 2 secondaires) ; dans la lane, ce point vient d'un analyste tiers sur Todoist (T1B-09, non rouvert). Google Research ne parle que de simplicité et familiarité. |
| B6 | simplicité visuelle pèse plus que la couleur | T5B-13 (« not nearly as important as the overall visual complexity ») ; T1B-24 | kgajos.seas.harvard.edu/papers/reinecke13aesthetics.pdf ; research.google/blog/users-love-simple-and-familiar-designs-… | tenue | Étude sur des SITES WEB vus 500 ms, pas des applications ; ses auteurs disent que l'effet varie selon âge, genre, études. La page Google appuie la simplicité, sans la comparer à la couleur. |
| B7 | retour sobre et débrayable ; coche vers 100 ms | T3B-01 (« avoid adding motion to UI interactions that occur frequently », « Make motion optional ») ; T1B-27 (« roughly 100 ms ») | developer.apple.com (…/motion.md) ; nngroup.com/articles/animation-duration/ | tenue | Le 100 ms vient de NN/g (à citer). Android et W3C non rouverts. Le « 6 auteurs » de la lane inclut des éditeurs qui font l'inverse de sobre ((Not Boring), Asana). |
| B8 | Things loué pour son blanc ; Linear revendique la densité | T1B-01 (« dominated by white space ») ; T1B-15 (« hierarchy and density of navigation elements ») | macstories.net/reviews/things-3-… ; linear.app/now/how-we-redesigned-the-linear-ui | tenue en partie | La densité revendiquée par Linear est celle des ÉLÉMENTS DE NAVIGATION, pas des listes de tâches : ne pas l'opposer au blanc de Things comme densité de liste. |
| B9 | agenda et tâches du jour sur un même écran (4 produits) | T1B-04 (« events are neatly grouped at the top of your Today list ») ; T1B-18 ; guide Sunsama ; avis Amie ; images 02, 22 | culturedcode.com/things/features/ ; developer.apple.com/design/awards/ ; sunsama.com/blog/the-official-daily-planning-guide ; ellieplanner.com/comparisons/amie-calendar-review | tenue en partie | Things : net. Sunsama : « drag your tasks into the empty spaces on your calendar ». Amie : « in one place » (avis d'un concurrent, mobile) ; la citation retenue par la lane (palette, typographie) ne le dit pas. Structured : la phrase du jury ne dit pas « même écran » (l'image 22 montre une frise unique, sans distinction tâche/événement). |
| B10 | journée sur papier : une page, signes d'état courts | T3B-18 (« One day per page ») ; T3B-19 (« Tasks are represented by a simple dot ») | 1101.com/store/techo/en/2027/all_about/planner/ ; bulletjournal.com/blogs/faq/what-is-rapid-logging-… | tenue | « Une page » vient de Hobonichi, « signes d'état » du Bullet Journal : deux sources, pas un même objet. |

### Bilan
10 exigences contrôlées : 4 tenues (B3, B6, B7, B10) ; 5 tenues en partie (B1, B4, B5, B8, B9) ; 1 non tenue (B2) ; 0 non rouvrable. Une adresse devinée par moi pour l'étude de B6 a répondu 404 ; l'adresse de la lane (PDF) s'ouvre.
Non rouvert : Android et W3C (B7), Xataka et t3n (B6), l'analyse tierce de Todoist (B5), le reste des 24 images.
À corriger dans la synthèse :
- B1 : « 6 produits (7 avec Notion Calendar, limite) ».
- B2 : retirer « en gras » ; « titre foncé non gras + ligne grise, 4 produits (5 avec la boîte de réception Linear) ».
- B4 : « terminé gardé atténué : 3 produits » (ou « terminé ou passé : 5 ») ; les trois autres chiffres tiennent.
- B5 : retirer « couleur réservée au sens » des quatre sources nommées, ou la rattacher à l'analyse Todoist.
- B8 : préciser « densité de la navigation ».
- B9 : Things et Sunsama comme appuis ; Amie et Structured plus faibles.

## Annexe E — Échantillon, lanes « fonctions »

Points dont le numéro est un multiple de 5. Pages rouvertes le 01/01/2027. Aucun point de l'échantillon n'est marqué « (résumé) ». Les comptages annoncés dans les thèmes n'entraient pas dans ce lot et n'ont pas été contrôlés.

Écarts de méthode : (1) plusieurs lectures ont été lancées dans un même message d'outil au lieu d'une seule (une adresse par commande respectée) ; (2) de ce fait, une seconde adresse de updates.37signals.com a été lue après son refus 429 (T3F-15) ; (3) un petit script de lecture a été écrit dans le dossier temporaire `rc_ech/`, en plus de ce fichier.

| n° | ce qui est affirmé (court) | point(s) rouvert(s) | URL | verdict | remarque |
|---|---|---|---|---|---|
| T1F-05 | Todoist : échéance réservée aux offres Pro/Business | T1F-05 | todoist.com/help/articles/introduction-to-deadlines-uMqbSLM6U | tenue | daté 07/12/2026 |
| T1F-10 | Todoist : rappel urgent plein écran, offre payante | T1F-10 | todoist.com/help/articles/introduction-to-reminders-9PezfU | tenue | « payants » est dit au raccourci du rappel urgent ; 22/12/2026 |
| T1F-15 | Todoist : récurrences « date d'achèvement » et horaires non prises en charge à la synchro | T1F-15 | todoist.com/help/articles/use-the-calendar-integration-rCqwLCt3G | tenue en partie | ces récurrences ne deviennent pas des événements récurrents, mais la synchro a un repli : événement simple par occurrence, puis un nouveau ; « horaire » n'est listé que pour Outlook. Le report d'une occurrence non répercuté est exact |
| T1F-20 | Things : date de début distincte de l'échéance | T1F-20 | culturedcode.com/things/support/articles/2803579/ | tenue |  |
| T1F-25 | Things : modification faite sur la copie, pas le modèle | T1F-25 | culturedcode.com/things/support/articles/2803564/ | tenue |  |
| T1F-30 | Odoo : vert / orange / rouge, tous types | T1F-30 | odoo.com/documentation/19.0/applications/essentials/activities.html | tenue |  |
| T1F-35 | Odoo : activité To Do différente d'une tâche to-do | T1F-35 | odoo.com/documentation/19.0/applications/productivity/to_do.html | tenue |  |
| T1F-40 | HubSpot : champs de tâche, sans fiche possible, valeurs par défaut | T1F-40 | knowledge.hubspot.com/tasks/use-tasks | tenue | 21/09/2026 |
| T1F-45 | HubSpot : tâches enchaînées, siège payant | T1F-45 | knowledge.hubspot.com/tasks/complete-tasks | tenue | siège Sales Hub ou Service Hub ; 13/10/2026 |
| T1F-50 | Pipedrive : échéance et heure de réalisation séparées | T1F-50 | support.pipedrive.com/en/article/activity-marked-as-done-logic | tenue | 04/09/2026 |
| T1F-55 | TickTick : rappel insistant, alarme iOS 26, report | T1F-55 | help.ticktick.com/articles/7374017550633402368 | tenue |  |
| T1F-60 | Google : plus de rappels liés au lieu après la fusion Keep vers Tasks (2025) | T1F-60 | support.google.com/tasks/answer/12572073?hl=en-GB | tenue |  |
| T1F-65 | Avis : le calendrier à la place de la liste n'a pas marché | T1F-65 | hn.algolia.com/api/v1/items/29949553 | tenue | 15/01/2022 |
| T2F-05 | ServiceM8 : hors ligne puis synchronisation | T2F-05 | support.servicem8.com/questions/mobile/does-servicem8-work-offline-without-mobile-coverage-or-internet.md | tenue |  |
| T2F-10 | ServiceTitan : relance créée seule si devis non vendus | T2F-10 | help.servicetitan.com/commercial/docs/set-follow-up-reminders-for-opportunities-in-the-servicetitan-field-mobile-app | tenue | mis à jour le 02/11/2026 |
| T2F-15 | Samsung : rappel à l'heure ou au lieu, « Keep ringing » | T2F-15 | samsung.com/uk/support/mobile-devices/how-do-i-use-the-samsung-reminder-app | tenue | 12/11/2026 |
| T2F-20 | Outlook.com : abonnement parfois retardé, import figé | T2F-20 | support.microsoft.com/en-us/office/...cff1429c-5af6-41ec-a5b4-74f2c278e98c | tenue |  |
| T2F-25 | Sunsama : instance récurrente reportée non modifiée retirée | T2F-25 | help.sunsama.com/docs/getting-started/basics/task-rollover-and-recurring-tasks-the-basics | tenue |  |
| T2F-30 | Dawny : remise à zéro à 3 h, pas de retard, archive | T2F-30 | apps.apple.com/app/id6762262959 | tenue | version du 30/09/2026 |
| T2F-35 | folk : fuseau d'espace pour le retard, notification à 8 h | T2F-35 | help.folk.app/en/articles/15869200-tasks | tenue | 8 h = heure locale de la personne ; 31/08/2026 |
| T2F-40 | Teamleader : double sens toutes les 2 h, « External event », envoi des tâches et appels | T2F-40 | support.focus.teamleader.eu (articles 25690957593745 et 25690925270033) | tenue | « every 2 hours » et l'envoi des tâches sont sur l'article Google ; 11/11/2026 |
| T2F-45 | Frappe : « Assign To » crée un ToDo, compteur, pas de rappel automatique, seul l'assigné clôt | T2F-45 | docs.frappe.io/framework/assignments-and-todos | tenue | tout est sur cette page ; la seconde page n'a pas été rouverte |
| T3F-05 | Asana : boîte de réception, tâche de suivi, pause par heures et jours | T3F-05 | asana.com/features/project-management/inbox | tenue |  |
| T3F-10 | Basecamp : décalage groupé d'échéances | T3F-10 | updates.37signals.com/post/new-in-basecamp-up-next-and-bulk-change-due-dates | non rouvrable | HTTP 429 ; non contourné |
| T3F-15 | Basecamp : widget Android, 7 jours, un par compte | T3F-15 | updates.37signals.com/post/new-in-basecamp-android-widget | tenue | 11/01/2023. Réserve : ouvert sur le même site après le 429 (les deux appels étaient partis ensemble) |
| T3F-20 | Notion : voir les tâches de l'équipe ; section Private à part | T3F-20 | notion.com/help/guides/give-your-to-dos-a-home-with-task-databases ; notion.com/help/home-and-my-tasks | tenue en partie | la vue équipe est exacte (réglage du filtre) ; « Private pages » est une section de la barre latérale pour les pages, sans lien avec les tâches |
| T3F-25 | Trello : boîte personnelle, Siri, ajout rapide, e-mail | T3F-25 | support.atlassian.com/trello/docs/trello-inbox/ | tenue |  |
| T3F-30 | Trello Planner : créneau réservé sans changer l'échéance | T3F-30 | support.atlassian.com/trello/docs/trello-planner/ | tenue |  |
| T3F-35 | iOS 26 : rappel depuis un appel manqué | T3F-35 | macrumors.com/how-to/ios-callback-reminder-for-missed-call/ | tenue | article d'avant la sortie (bêta), 06/08/2025 |
| T3F-40 | Avis : tâches réelles trop brèves pour une IA | T3F-40 | hn.algolia.com/api/v1/items/42269544 | tenue | 28/11/2024 |
| T4F-05 | Notion Calendar : fuseaux non répercutés vers Google | T4F-05 | notion.com/help/time-zones | tenue |  |
| T4F-10 | Notion Calendar : temps de trajet non pris en charge | T4F-10 | notion.com/help/manage-your-calendars-and-events | tenue |  |
| T4F-15 | Cal.com : séries vérifiées sur les trois premiers mois | T4F-15 | cal.com/help/event-types/recurring-events | tenue |  |
| T4F-20 | Notion Calendar : réponse avec note, envoi sans e-mail | T4F-20 | notion.com/help/manage-your-calendars-and-events | tenue |  |
| T4F-25 | Zoho CRM : pointage mobile lié à une réunion, lieu, note | T4F-25 | zoho.com/crm/help/check-in.html | tenue |  |
| T4F-30 | Google Agenda : « les suivants » supprimés sans corbeille | T4F-30 | support.google.com/calendar/answer/37113?hl=en | tenue |  |
| T4F-35 | Nirvana : « Waiting » demande un contact, filtre | T4F-35 | dev-helpdesk.nirvanahq.com/gtd/organize/add-contacts-to-tasks | tenue |  |
| T4F-40 | Help Scout : report annulé par une réponse, option « Regardless » | T4F-40 | docs.helpscout.com/article/1572-snooze | tenue | 05/12/2026 |
| T4F-45 | Sunsama : annulation immédiate puis corbeille | T4F-45 | help.sunsama.com/docs/faq | tenue |  |
| T4F-50 | iOS 26.2 : rappel urgent malgré Concentration ou silencieux | T4F-50 | macrumors.com/how-to/set-alarm-style-iphone-reminders-in-ios-26-2/ | tenue | modifié le 27/01/2026 |
| T5F-05 | Vikunja 2.7 : courriel des retards en deux sections | T5F-05 | vikunja.io/changelog/vikunja-2.7.0-was-released/ | tenue | 02/10/2026 |
| T5F-10 | Vikunja 2.9 : édition en lot, pas encore au tactile | T5F-10 | vikunja.io/changelog/vikunja-2.9.0-was-released/ | tenue | 18/12/2026 |
| T5F-15 | Org mode : « prévu le » distinct, report d'office, préavis | T5F-15 | orgmode.org/manual/Deadlines-and-Scheduling.html | tenue |  |
| T5F-20 | Nextcloud : jours fériés par pays, absences ponctuelles | T5F-20 | docs.nextcloud.com/server/latest/user_manual/en/groupware/calendar.html | tenue |  |
| T5F-25 | Bitrix24 : discussion dans la tâche, « Task status summaries » | T5F-25 | helpdesk.bitrix24.com/open/25844487/ | tenue | 21/12/2026 |
| T5F-30 | Bitrix24 : charge par personne, tâches avec début et fin | T5F-30 | helpdesk.bitrix24.com/open/9729955 | tenue | 06/10/2026 |
| T5F-35 | Odoo Projet : états distincts des colonnes | T5F-35 | odoo.com/documentation/19.0/applications/services/project/tasks/task_stages_statuses.html | tenue |  |
| T5F-40 | Akiflow : minuteur 25/5, tâche courante | T5F-40 | product.akiflow.com/articles/0258393-focus-timer | tenue |  |
| T5F-45 | Outlook : délégué, éléments privés sur case cochée | T5F-45 | support.microsoft.com/en-us/outlook/sharing/share-and-access-a-calendar-with-edit-or-delegate-permissions-in-outlook | tenue |  |
| T6F-05 | Tiimo : « dites ce que vous devez faire » | T6F-05 | tiimoapp.com | tenue |  |
| T6F-10 | Tana : tâches et décisions extraites d'une réunion, payant | T6F-10 | tana.inc/docs/meeting-agent | tenue | modifiée 29/03/2026 |
| T6F-15 | FieldPulse : interventions en liste ou carte | T6F-15 | fieldpulse.com/features/dispatching-app | tenue |  |
| T6F-20 | Habitica : couleurs et compteurs de série | T6F-20 | apps.apple.com/us/app/habitica-gamified-taskmanager/id994882113 | tenue |  |
| T6F-25 | Marvin : trois politiques, « Keep just one » par défaut | T6F-25 | help.amazingmarvin.com/en/articles/1951493-recurring-tasks | tenue | défaut pour les NOUVELLES récurrences ; les anciennes gardent tout ; modifiée 08/10/2026 |
| T6F-30 | STEL Order : événements liés aux équipements du client | T6F-30 | stelorder.com/erp/tareas-automaticas/ | tenue | 14/07/2025 |
| T6F-35 | Marvin : durées, journée surchargée, estimé contre réel | T6F-35 | amazingmarvin.com/features/time-estimates | tenue |  |
| T6F-40 | Planner : 10 champs par plan, historique | T6F-40 | support.microsoft.com/en-us/planner/whats-new-in-microsoft-planner | tenue | entrée de décembre 2026 |
| T7F-05 | Odoo 18 : To-do identique à la 17 ; pas de rubrique To-do dans les notes 18 | T7F-05 | odoo.com/documentation/17.0 et 18.0/.../to_do.html ; odoo.com/odoo-18-release-notes | tenue | comparaison refaite : seuls version et menus diffèrent |
| T7F-10 | Bitrix24 : tâches closes d'office à la fin de l'affaire | T7F-10 | helpdesk.bitrix24.com/open/17636362/ | tenue | réglage modifiable ; 03/12/2026 |
| T7F-15 | Sellsy : tâche créée au changement de statut | T7F-15 | help.sellsy.com/fr/articles/15175218-assurer-un-suivi-continu-de-vos-documents | tenue | 15/09/2026 |
| T7F-20 | Close : tâche d'appel close par l'appel | T7F-20 | help.close.com/docs/tasks.md | tenue |  |
| T7F-25 | Close : date vue comme « notification date » | T7F-25 | help.close.com/docs/tasks.md | tenue |  |
| T7F-30 | Blog : report automatique et ressaisie ont chacun un coût | T7F-30 | macaron.im/de/blog/daily-planner-application | tenue |  |
| T7F-35 | OnePageCRM : file d'actions, suppression à la clôture, réouverture | T7F-35 | help.onepagecrm.com/article/840-tasks-mobile-crm | tenue | 30/04/2026 |
| T7F-40 | Odoo Planning : échange de créneau ou indisponibilité | T7F-40 | odoo.com/documentation/19.0/applications/services/planning.html | tenue |  |

### Bilan

| fichier de tour | contrôlés | tenues | tenues en partie | non tenues | non rouvrables | taux d'échec (en partie + non tenue, sur les rouverts) |
|---|---|---|---|---|---|---|
| taches-T1-fonctions.md | 13 | 12 | 1 | 0 | 0 | 1/13 = 7,7 % |
| taches-T2-fonctions.md | 9 | 9 | 0 | 0 | 0 | 0/9 = 0,0 % |
| taches-T3-fonctions.md | 8 | 6 | 1 | 0 | 1 | 1/7 = 14,3 % |
| taches-T4-fonctions.md | 10 | 10 | 0 | 0 | 0 | 0/10 = 0,0 % |
| taches-T5-fonctions.md | 9 | 9 | 0 | 0 | 0 | 0/9 = 0,0 % |
| taches-T6-fonctions.md | 8 | 8 | 0 | 0 | 0 | 0/8 = 0,0 % |
| taches-T7-fonctions.md | 8 | 8 | 0 | 0 | 0 | 0/8 = 0,0 % |
| **Total** | 65 | 62 | 2 | 0 | 1 | 2/64 = 3,1 % |

À corriger dans la synthèse :
- T1F-15 : écrire que ces récurrences ne sont pas synchronisées comme événements récurrents (Todoist crée un événement simple par occurrence) ; les récurrences horaires ne sont citées que pour Outlook.
- T3F-20 : retirer « section Private à part » (section de pages de la barre latérale, pas une fonction des tâches).
- T3F-10 : ni confirmé ni infirmé (429) ; ne pas le faire reposer sur ce recontrôle.

## Annexe F — Échantillon, lanes « facilité et beauté »

Échantillon fixé d’avance : dans les tableaux « Points de donnée » de chaque fichier, les numéros multiples de 5. Aucun point « (résumé) » n’y tombe.

| n° du point | ce qui est affirmé (court) | point rouvert | URL | verdict | remarque |
|---|---|---|---|---|---|
| T1S-05 | 12 personnes ; noter un numéro évite de le chercher | T1S-05 | https://www.cs.ubc.ca/~joanna/papers/GI2012_Haraty.pdf | tenue | citation et sens retrouvés |
| T1S-10 | cibles 1 cm ; plus grandes en mouvement (technicien) | T1S-10 | https://www.nngroup.com/articles/touch-target-size/ | tenue en partie | 1 cm et « plus grand si l’on bouge » : oui. Le « technicien sur chantier » n’est pas sur la page (exemples : conduite, marche, magasin). |
| T1S-15 | feuille basse : bouton Fermer, retour, ne pas empiler | T1S-15 | https://www.nngroup.com/articles/bottom-sheet/ | tenue | citation et sens retrouvés |
| T1S-20 | pas de confirmation pour le courant ; annulation | T1S-20 | https://www.nngroup.com/articles/confirmation-dialog/ | tenue | « Delete file », 2018, revu 2026 |
| T1S-25 | Todoist : « demain » surligné à tort, réversible | T1S-25 | https://www.todoist.com/help/articles/use-task-quick-add-in-todoist-va4Lhpzz | tenue | citation et sens retrouvés |
| T1S-30 | Things : Tom(orrow), Type Travel sur Mac | T1S-30 | https://culturedcode.com/things/features/ | tenue | citation et sens retrouvés |
| T1S-35 | Superhuman : Cmd+K, apprend le raccourci, tolère les fautes | T1S-35 | https://blog.superhuman.com/how-to-build-a-remarkable-command-palette/ | tenue | citation et sens retrouvés |
| T1S-40 | Sunsama : compteur de charge, 5 à 6 h sur 8 | T1S-40 | https://www.sunsama.com/blog/the-official-daily-planning-guide | tenue | citation et sens retrouvés |
| T1B-05 | Things : événements passés grisés | T1B-05 | https://www.macstories.net/reviews/things-3-beauty-and-delight-in-a-task-manager/ | tenue | citation et sens retrouvés |
| T1B-10 | Todoist : un ton à 100/66/49/18/7 %, #FEFDFB | T1B-10 | https://blakecrosley.com/guides/design/todoist | tenue | citation et sens retrouvés |
| T1B-15 | Linear 2024 : moins de bruit ; 3 variables | T1B-15 | https://linear.app/now/how-we-redesigned-the-linear-ui | tenue | citation et sens retrouvés |
| T1B-20 | Amie loué, par un concurrent | T1B-20 | https://ellieplanner.com/comparisons/amie-calendar-review | tenue | citation et sens retrouvés |
| T1B-25 | beau rachète petit défaut, pas gros | T1B-25 | https://www.nngroup.com/articles/aesthetic-usability-effect/ | tenue | citation et sens retrouvés |
| T1B-30 | 1.4.11 : case, coche, état, focus à 3:1 | T1B-30 | https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html | tenue | citation et sens retrouvés |
| T2S-05 | 77,6 % en retard, médiane 1 h, 17 h lundi / midi | T2S-05 | https://arxiv.org/pdf/2609.15904 | tenue | l’article dit « midday (1:00 PM) », le mercredi |
| T2S-10 | 57 adultes, liste 5 min, plus précis = plus vite | T2S-10 | https://pmc.ncbi.nlm.nih.gov/articles/PMC5758411 | tenue | citation et sens retrouvés |
| T2S-15 | Time Sensitive : maintenant ou dans l’heure | T2S-15 | https://developer.apple.com/design/human-interface-guidelines/managing-notifications.md | tenue | citation et sens retrouvés |
| T2S-20 | liste plus rapide pour les dates ; 20 / 21 | T2S-20 | https://discovery.ucl.ac.uk/id/eprint/1408077/1/Revised%20Aug%202013.pdf | tenue | citation et sens retrouvés |
| T2S-25 | Todoist : liste sans heure rétrécit (17/12/2026) | T2S-25 | https://www.todoist.com/help/articles/2026-changelog | tenue | citation et sens retrouvés |
| T2S-30 | Fantastical : saisie IT, DE, ES, FR | T2S-30 | https://www.macstories.net/news/fantastical-1-2-adds-international-languages-to-event-parsing-engine/ | tenue en partie | Citation exacte, test en anglais et italien. La page est datée du 24/01/2012 ; le point dit « non datée ». Fait ancien. |
| T2S-35 | 2.1.4 : désactiver, remapper ou focus | T2S-35 | https://www.w3.org/WAI/WCAG22/Understanding/character-key-shortcuts.html | tenue | citation et sens retrouvés |
| T2S-40 | tutoriels : 70 pers., 91/94 %, 4,92/5,49 | T2S-40 | https://www.nngroup.com/articles/mobile-tutorials/ | tenue | citation et sens retrouvés |
| T2S-45 | Todoist : report après aujourd’hui ; « En retard » se replie | T2S-45 | https://www.todoist.com/help/articles/2026-changelog | tenue | 24/12 et 17/12/2026 vérifiés |
| T2S-50 | Duolingo : deux gels +0,38 % ; série perdue démotive | T2S-50 | https://blog.duolingo.com/how-duolingo-streak-builds-habit | tenue | citation et sens retrouvés |
| T2B-05 | Google voiture : « journée entière » repliés | T2B-05 | https://developers.google.com/cars/design/automotive-os/apps/calendar/anatomy | tenue | citation et sens retrouvés |
| T2B-10 | Carbon : titre positif, une action principale | T2B-10 | https://carbondesignsystem.com/patterns/empty-states-pattern/ | tenue | citation et sens retrouvés |
| T3S-05 | ne pas bloquer, file d’attente puis synchro | T3S-05 | https://web.dev/articles/offline-ux-design-guidelines | tenue | citation et sens retrouvés |
| T3S-10 | Monter/Descendre + Alt+flèches, focus suit | T3S-10 | https://www.w3.org/WAI/ARIA/apg/patterns/listbox/examples/listbox-rearrangeable/ | tenue | citation et sens retrouvés |
| T3S-15 | « toute action par geste doit avoir un bouton » (iPhone) | T3S-15 | https://developer.apple.com/design/human-interface-guidelines/accessibility.md | tenue en partie | Citation exacte. La page vise les fonctions essentielles (« core functionality »), toutes plateformes Apple ; « toute action… doit » force un peu. |
| T3S-20 | ar_MA : mois marocains, HH:mm, chiffres 0-9 | T3S-20 | https://raw.githubusercontent.com/unicode-org/cldr/main/common/main/ar_MA.xml | tenue | 0-9 lus dans le jeu de caractères ; le système de numération par défaut est hérité (parent non ouvert) |
| T3S-25 | marche : tout se dégrade ; index mieux que pouce | T3S-25 | https://www.dcs.gla.ac.uk/~rod/publications/MusMur16.pdf | tenue | citation et sens retrouvés |
| T3S-30 | My Day remis à zéro, non-fait en suggestion | T3S-30 | https://support.microsoft.com/en-us/office/my-day-and-suggestions-fc09a1b9-0854-4906-b166-f480ee97a139 | tenue | citation et sens retrouvés |
| T3B-05 | Craft : sons refaits, désactivables | T3B-05 | https://www.craft.do/blog/designing-sound-in-craft | tenue | citation et sens retrouvés |
| T3B-10 | RTL : calendrier, case à droite, horloges | T3B-10 | https://m1.material.io/usability/bidirectionality.html | tenue | citation et sens retrouvés |
| T3B-15 | Amie : #FAFAFA, ombres, 15 échelles, 4 px, 60 px | T3B-15 | https://blakecrosley.com/guides/design/amie | tenue | citation et sens retrouvés |
| T3B-20 | impression : sans menus, noir sur blanc, 12 pt | T3B-20 | https://alistapart.com/article/goingtoprint/ | tenue | citation et sens retrouvés |
| T4S-05 | plan « quand, où, comment », trente ans | T4S-05 | https://kops.uni-konstanz.de/server/api/core/bitstreams/199a897e-9725-40af-8082-316f02722757/content | tenue | « almost 30 years » |
| T4S-10 | Atlassian : une bulle, 3 étapes, 75 caractères | T4S-10 | https://atlassian.design/components/spotlight/usage | tenue | citation et sens retrouvés |
| T4S-15 | Sailfish : tutoyer si naturel, verbes, impératif | T4S-15 | https://docs.sailfishos.org/Develop/L10n/Style_Guides/French/ | tenue | citation et sens retrouvés |
| T4S-20 | pas d’abréviation sauf place très limitée | T4S-20 | https://learn.microsoft.com/en-us/style-guide/a-z-word-list-term-collections/term-collections/date-time-terms | tenue | citation et sens retrouvés |
| T4S-25 | Akiflow : Cmd+E / Ctrl+E, bureau | T4S-25 | https://how-to-use-guide.akiflow.com/overview-the-command-bar | tenue | citation et sens retrouvés |
| T4S-30 | froid, 24 pers. ; une main ; contradiction interne | T4S-30 | https://zenodo.org/record/1109625/files/article.pdf | tenue | contradiction résumé / « highlights » confirmée |
| T4B-05 | palettes mal perçues, 10 % des hommes | T4B-05 | https://journal.r-project.org/articles/RJ-2023-071/ | tenue | citation et sens retrouvés |
| T4B-10 | Things 3.22 : courbures, espacement, verre | T4B-10 | https://culturedcode.com/things/blog/2025/09/things-for-os-26/ | tenue | citation et sens retrouvés |
| T5S-05 | mode sélection Windows | T5S-05 | https://learn.microsoft.com/windows/apps/design/controls/selection-modes | tenue | citation et sens retrouvés |
| T5S-10 | Asana : raccourcis x4 via infobulles | T5S-10 | https://asana.com/inside-asana/task-pane-redesign.md | tenue | citation et sens retrouvés |
| T5S-15 | Todoist : date/projet en avant, bouton déposable | T5S-15 | https://www.macstories.net/reviews/todoist-foundations-key-refinements-for-the-popular-task-manager/ | tenue | citation et sens retrouvés |
| T5S-20 | Trello : 3 états de synchro | T5S-20 | https://www.atlassian.com/blog/how-we-build/sync-indicators | tenue | citation et sens retrouvés |
| T5B-05 | Linear mobile : barre en bas, Create Issue, verre dépoli | T5B-05 | https://linear.app/changelog/2025-10-16-mobile-app-redesign | tenue | citation et sens retrouvés |
| T5B-10 | Basecamp : titre avant métadonnées, gris à droite | T5B-10 | https://signalvnoise.com/posts/2019-design-explorations-basecamp-to-dos-with-due-dates | tenue | le gris et la droite sont décrits dans un commentaire, la hiérarchie dans la réponse du designer |
| T5B-15 | « Things / doit.im » : design sobre qui fait plaisir | T5B-15 | https://t3n.de/news/to-do-tools-test-451433/ | tenue en partie | La phrase citée ne porte que sur Things. De doit.im la page dit : design épuré rappelant Things, fonctions pas toujours cohérentes. |
| T6S-05 | 62 pers. ; 17,75 / 50,11 s ; 1,6 / 11 % | T6S-05 | https://is.biu.ac.il/files/is/The%20use%20of%20attention%20resources%20in%20navigation%20versus%20search.pdf | tenue | citation et sens retrouvés |
| T6S-10 | Australie : prévenir avant de perdre la saisie | T6S-10 | https://design-system.agriculture.gov.au/patterns/warn-before-leaving | tenue | citation et sens retrouvés |
| T6S-15 | Raycast : menu caché, barre d’action | T6S-15 | https://www.raycast.com/blog/a-fresh-look-and-feel | tenue | citation et sens retrouvés |
| T6S-20 | Amie : Entrée, D, H, glisser | T6S-20 | https://amie.so/documentation/features/tasks | tenue | citation et sens retrouvés |
| T6S-25 | roue iOS 3,3 cm / 30 % | T6S-25 | https://almeida.informatik.rwth-aachen.de/publications/corsten2018a.pdf | tenue | citation et sens retrouvés |
| T6B-05 | Raycast 2022 : recherche, icônes, mode compact | T6B-05 | https://www.raycast.com/blog/a-fresh-look-and-feel | tenue | citation et sens retrouvés |
| T6B-10 | Figma : panneaux flottants abandonnés | T6B-10 | https://www.figma.com/blog/our-approach-to-designing-ui3/ | tenue | citation et sens retrouvés |
| T6B-15 | presque noir/blanc, 7 % / 12 %, ~100 sites | T6B-15 | https://anthonyhobday.com/sideprojects/saferules/ | tenue | citation et sens retrouvés |
| T7B-05 | Things Mac (capture examinée) | T7B-05 | https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/03/38/04/03380433-bcf4-06f3-f4dc-65e9975cb9a8/Mac_-_2.png/1286x804bb-60.jpg | tenue | image vue : conforme |
| T7S-10 | Todoist Mac : pastilles « × » (capture) | T7S-10 | https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/e0/0e/42/e00e42d2-2acf-b4e1-dfae-f0cb39d2c1f6/2.png/1286x804bb-60.jpg | tenue | image vue : conforme |
| T7B-15 | Microsoft To Do, Ma journée (capture) | T7B-15 | https://is1-ssl.mzstatic.com/image/thumb/Purple126/v4/bc/66/10/bc661030-fa64-bf63-0e80-7420106f658f/pr_source.png/600x1300bb-60.jpg | tenue | image vue : conforme |
| T7B-20 | Fantastical, liste du jour (capture) | T7B-20 | https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/05/07/51/05075153-cf1e-ce88-5c94-db1ebe69a9b5/Screen_1.png/600x1300bb-60.jpg | tenue | image vue : conforme |
| T7S-25 | Carbon : message à action persiste | T7S-25 | https://carbondesignsystem.com/components/notification/usage/ | tenue | citation exacte ; la page porte « Last updated Sep 30, 2026 » (point : « non datée ») |
| T7S-30 | 2.2.1 niveau A, 20 s au moins | T7S-30 | https://www.w3.org/WAI/WCAG22/Understanding/timing-adjustable.html | tenue | citation et sens retrouvés |

### Bilan

| fichier de tour | contrôlés | tenues | en partie | non tenues | non rouvrables | taux d’échec (tout ce qui n’est pas « tenue ») |
|---|---|---|---|---|---|---|
| taches-T1-facilite-beaute.md | 14 | 13 | 1 | 0 | 0 | 1/14 = 7 % (strict « non tenue » : 0 %) |
| taches-T2-facilite-beaute.md | 12 | 11 | 1 | 0 | 0 | 1/12 = 8 % (strict « non tenue » : 0 %) |
| taches-T3-facilite-beaute.md | 10 | 9 | 1 | 0 | 0 | 1/10 = 10 % (strict « non tenue » : 0 %) |
| taches-T4-facilite-beaute.md | 8 | 8 | 0 | 0 | 0 | 0/8 = 0 % (strict « non tenue » : 0 %) |
| taches-T5-facilite-beaute.md | 7 | 6 | 1 | 0 | 0 | 1/7 = 14 % (strict « non tenue » : 0 %) |
| taches-T6-facilite-beaute.md | 8 | 8 | 0 | 0 | 0 | 0/8 = 0 % (strict « non tenue » : 0 %) |
| taches-T7-facilite-beaute.md | 6 | 6 | 0 | 0 | 0 | 0/6 = 0 % (strict « non tenue » : 0 %) |
| **total** | 65 | 61 | 4 | 0 | 0 | 4/65 = 6 % |

À corriger dans la synthèse :

1. T2S-30 : dater la page (24/01/2012) ; ne pas la présenter comme un état actuel de Fantastical.
2. T5B-15 : attribuer la citation allemande à Things seul, pas à doit.im.
3. T1S-10 : retirer « technicien sur chantier » ou le marquer comme déduction.
4. T3S-15 : écrire « les fonctions essentielles doivent avoir une voie sans geste (toutes plateformes Apple) ».

Limites : seuls les points de l’échantillon sont contrôlés ; les comptages de « Ce qui revient le plus » (nombre d’auteurs) ne sont pas recontrôlés, faute d’avoir rouvert tous les points qu’ils citent.

## Annexe G — Échantillon, voix T1 à T4 (avant reprise)

Échantillon fixé d'avance : les points dont le numéro est multiple de 5. Pages rouvertes le 01/01/2027 avec lire_page.sh. Aucun nom d'auteur ; les adresses qui en portent un sont remplacées par un renvoi à la ligne du fichier.

| n° | ce qui est affirmé (court) | point rouvert | URL | verdict | remarque |
|---|---|---|---|---|---|
| 1 | les commerciaux détestent saisir ; envoyer un texte suffirait | T1V-05 | https://hn.algolia.com/api/v1/items/36791434 | tenue en partie | Citation mot pour mot. Mais ce n'est pas un utilisateur qui parle de son usage : la personne a travaillé sur un outil vendu autour d'un CRM et décrit les commerciaux à la troisième personne. |
| 2 | activités Odoo absentes du calendrier ; auteur responsable d'équipe ; thèmes H I | T1V-10 | https://www.odoo.com/forum/help-1/show-reminders-in-calendar-162695 | tenue en partie | Citation présente. La page dit « our sales staff » sans dire que l'auteur en est le responsable ; le cas du vendeur est à la troisième personne. Thème I tient ; H (le daté part ailleurs) est faible : la page demande justement que tout soit au calendrier. |
| 3 | le papier ne se partage pas à deux ou plus ; K | T1V-15 | https://hn.algolia.com/api/v1/items/33582264 | tenue en partie | Citation mot pour mot, thème K juste. C'est une opinion générale en réponse à un autre commentaire, pas un usage vécu à la première personne. |
| 4 | chaque étape entre idée et note décourage ; carnet + une appli ; A B E H J | T1V-20 | https://tech.amwaly.com/blog/230770/ (adresse complète dans le fichier) | tenue | Les cinq thèmes sont appuyés par le billet. |
| 5 | impression de se battre contre l'appli ; A F | T1V-25 | https://hn.algolia.com/api/v1/items/44864134 | tenue |  |
| 6 | retards chaque matin, saisie libre puis tri ; B A C | T1V-30 | https://www.xda-developers.com/no-to-do-list-experiment/ | tenue | Détail : l'étiquette est « maybe », et les dates ne sont pas « par défaut » mais mises parce que plus simple que de laisser vide. Autrice d'article spécialisée, récit à la première personne. |
| 7 | relire la liste le matin ; C J | T1V-35 | https://hn.algolia.com/api/v1/items/44864134 | tenue |  |
| 8 | recopier chaque jour force à trier ; C J | T1V-40 | https://hn.algolia.com/api/v1/items/44864134 | tenue |  |
| 9 | tableau mural par étape ; entrepreneur du bâtiment ; D E | T1V-45 | https://finehomebuilding.com/forum/getting-staying-organized | tenue | Date du 07/11/2004 confirmée. |
| 10 | bloc sur le bureau qui montre la file ; informaticien ; E D | T1V-50 | https://linuxfr.org/ (adresse de la ligne ; elle porte un nom) | tenue en partie | Citation et thèmes tiennent. Le commentaire n'établit pas le métier « informaticien » ; il dit « celui qui vient t'ajouter une tâche », pas « le collègue ». |
| 11 | courriel marqué entre dans To Do ; salarié ; N G | T1V-55 | https://hn.algolia.com/api/v1/items/29948616 | tenue |  |
| 12 | notification n'est pas une alarme ; utilisatrice ; L | T1V-60 | https://apps.apple.com/sa/app/microsoft-to-do/id1212616790?see-all=reviews | tenue | Le féminin n'est pas établi par le texte de l'avis. |
| 13 | parti puis revenu après plus de dix ans ; R | T1V-65 | https://apps.apple.com/sa/app/ticktick-to-do-list-calendar/id626144601?see-all=reviews&l=ar | tenue | Avis très élogieux (avis de boutique). |
| 14 | kanban perso qui cesse d'aider ; développeur ; B | T1V-70 | https://hn.algolia.com/api/v1/items/18891069 | tenue en partie | Citation et rôle tiennent (la personne présente aussi son propre outil). Le thème B (liste qui grossit, retards, on n'ose plus l'ouvrir) ne convient pas : le problème dit est que seuls un ou deux projets avançaient et que le système se complique. |
| 15 | aucun outil ne règle une surcharge ; B | T1V-75 | https://linuxfr.org/ (adresse de la ligne ; elle porte un nom) | tenue en partie | Citation mot pour mot. C'est un conseil adressé à l'auteur du journal, pas un usage vécu ; du thème B, seule la liste qui grossit est là. |
| 16 | porte-bloc, reports sur la feuille neuve ; artisan ; Papier, Rituel | T2V-05 | https://finehomebuilding.com/forum/how-do-you-stay-organized | tenue |  |
| 17 | feuille neuve chaque jour ; artisan ; Papier, Rituel | T2V-10 | https://finehomebuilding.com/forum/how-ro-remember-business-stuff | tenue | La citation est formulée en conseil (le même message dit aussi « I write myself a note »). Métier non écrit dans le message. |
| 18 | case à cocher par ligne ; artisan ; Papier | T2V-15 | https://finehomebuilding.com/forum/how-ro-remember-business-stuff | tenue | « artisan » vient du contexte du forum, le message ne dit pas le métier. |
| 19 | feuilles de tournée imprimées le matin ; paysagiste | T2V-20 | https://www.lawnsite.com/threads/how-do-you-organize.24836/ | tenue |  |
| 20 | un mois pour prendre l'habitude, 12 équipes ; gérant | T2V-25 | https://www.lawnsite.com/threads/best-way-to-keep-up-with-scheduling.469458/ | tenue en partie | La page dit « about a month for everyone to get into the habit to track their time » : l'habitude est le pointage des heures, pas la tenue des tâches. Ne pas s'en servir comme preuve d'un mois pour adopter une liste de tâches (point 2 de la lecture de la lane). |
| 21 | famille de trois : papier, Facebook, SMS ; indépendant | T2V-30 | https://www.lawnsite.com/threads/solo-operators-how-do-you-organize-your-clients-and-route.494042/ | tenue | Le tableau blanc cité sur la même page appuie les thèmes Papier et Tableau d'équipe. |
| 22 | deux saisies et deux listes = abandon ; Saisir coûte | T2V-35 | https://www.logosw.net/forum/read.php?3,18671 | tenue en partie | Citation mot pour mot ; la page demande une saisie unique et un seul gestionnaire de tâches, elle ne parle d'AUCUN abandon. « = abandon » est ajouté par la lane. |
| 23 | agenda Dolibarr seulement pour le reporting ; commercial / administrateur | T2V-40 | https://www.dolibarr.fr/forum/t/38558.json | tenue | La personne se dit commercial et administrateur ; reporting vers la hiérarchie confirmé par ses autres messages. |
| 24 | la liste ToDo ne montre pas le prospect ; responsable d'équipe commerciale | T2V-45 | https://discuss.frappe.io/t/162484.json | tenue en partie | Citation et thème tiennent. La page dit « our sales team » sans donner la fonction de l'auteur (responsable non établi) et décrit les utilisateurs à la troisième personne. |
| 25 | l'appli se fige devant le client ; artisan ; Synchro/gel | T2V-50 | https://play.google.com/store/apps/details?id=com.getjobber.jobber&hl=en&gl=US | tenue | Concerne la saisie d'un devis ou d'une facture, pas une tâche ; métier non dit. |
| 26 | créneaux d'agenda puis trois priorités sur papier ; indépendante ; Papier | T2V-55 | (adresse de la ligne dans le fichier ; elle porte un nom) | tenue |  |
| 27 | récurrente manquée absente de la liste du jour ; L'outil cache l'état | T2V-60 | https://play.google.com/store/apps/details?id=com.microsoft.todos&hl=ar&gl=SA | tenue |  |
| 28 | prochaine occurrence invisible après coche ; L'outil cache l'état | T2V-65 | https://play.google.com/store/apps/details?id=com.google.android.apps.tasks&hl=ar&gl=EG | tenue | La ligne ne porte pas de citation ; le sens de l'avis du 21/12/2026 est bien rendu. |
| 29 | manque la langue arabe ; Arabe absent | T2V-70 | https://play.google.com/store/apps/details?id=com.trello&hl=ar&gl=SA | tenue |  |
| 30 | plus de rappel le matin, appli inutile ; Rappel | T2V-75 | https://play.google.com/store/apps/details?id=com.todoist&hl=fr&gl=MA | tenue | Avis de 2018. |
| 31 | rendez-vous et paperasse dans les listes | T2V-80 | https://play.google.com/store/apps/details?id=com.microsoft.todos&hl=fr&gl=MA | tenue |  |
| 32 | fiche de suivi jamais mise en service ; plombier | T3V-05 | https://www.plumbingzone.com/threads/how-mayn-folks-keep-good-records-of-work-completed.27991/ | tenue |  |
| 33 | carnet daté dans le véhicule, sans bureau qui classe ; Papier | T3V-10 | https://www.plumbingzone.com/threads/small-time-record-keeping.87750/ | tenue | Phrase au conditionnel (le carnet n'est pas tenu), condition rappelée par la ligne ; le thème Papier tient par les doubles carbone du même message. Ne pas compter comme « carnet utilisé ». |
| 34 | numérique abandonné pour planche plastifiée ; gérant ; Papier, responsable | T3V-15 | https://community.squareup.com/t5/Food-and-Beverage/What-is-everyone-using-for-managing-team-tasks/m-p/636031 | tenue |  |
| 35 | liste courte ; préparer le lendemain ; liste trop longue, rituel | T3V-20 | https://community.squareup.com/t5/Community-Corner/How-do-you-decide-what-to-work-on-each-day/m-p/749089/highlight/true | tenue | Formulé en conseil à une autre commerçante, à partir de sa propre pratique. |
| 36 | demandes par téléphone, courriel, couloir ; demande orale, messagerie | T3V-25 | https://community.spiceworks.com/t/1011251.json | tenue | C'est un guide écrit à la deuxième personne, dont l'auteur dit avoir appliqué la méthode dans deux entreprises ; support informatique, pas une PME de terrain. Thème messagerie faible. |
| 37 | les chefs appellent au lieu de saisir | T3V-30 | https://community.spiceworks.com/t/1011251.json | tenue |  |
| 38 | rappel sur WhatsApp de consulter Slack ; tâches dans Redmine | T3V-35 | https://dev.to/ (adresse de la ligne dans le fichier ; elle porte un nom) | tenue en partie | Citations justes. Mais le thème « la messagerie rappelle d'ouvrir l'outil » ne tient pas pour un outil de tâches : l'outil rappelé est Slack, une autre messagerie, remplacée ensuite par WhatsApp. L'outil de tâches (Redmine) n'est pas visé. |
| 39 | lecteur : méthode déjà essayée avec succès ; Papier | T3V-40 | (adresse de la ligne dans le fichier ; elle porte un nom) | tenue | La méthode du billet est bien papier et stylo. |
| 40 | notifications de série rompue, voyants rouges ; vendeur d'outil | T3V-45 | (adresse de la ligne dans le fichier ; elle porte un nom) | tenue en partie | Citation et série rompue tiennent ; l'auteur vend un outil (dit par la ligne), donc pas une voix d'utilisateur pure ; le thème « liste trop longue jamais vidée » n'est pas ce qu'il décrit. |
| 41 | chaque tâche ouverte est un caillou d'inquiétude ; près de 1000 ; développeur | T3V-50 | (adresse de la ligne dans le fichier ; elle porte un nom) | tenue | La page ajoute que cette liste est aussi un très bon outil de priorisation. |
| 42 | en numérique je ne perds pas mon planning ; participant d'étude | T3V-55 | https://discovery.ucl.ac.uk/10209355/1/chiwork25-11.pdf | tenue |  |
| 43 | barrer donne un sentiment d'accomplissement ; Papier, voir le fait | T3V-60 | https://discovery.ucl.ac.uk/10209355/1/chiwork25-11.pdf | tenue | La page dit « confidence » à finir le lendemain, pas « envie ». |
| 44 | noté sur un montant puis recouvert ; artisan | T4V-05 | https://www.contractortalk.com/threads/organization-how-do-you-keep-everything-organized.126060/ | tenue | Tournure de question humoristique. |
| 45 | mal à noter, sa femme le relance ; artisan | T4V-10 | https://www.contractortalk.com/threads/organization-how-do-you-keep-everything-organized.126060/ | tenue |  |
| 46 | tableur maison revu chaque semaine ; tableur, rituel | T4V-15 | https://www.contractortalk.com/threads/bid-tracking-dates-of-potential-jobs-contract-prices-etc.423583/ | tenue | Récit au passé. |
| 47 | voir l'état sans demander ; entrepreneur en rénovation ; outil maison | T4V-20 | https://www.contractortalk.com/threads/job-tracking-scheduling.80756/ | tenue | La page ne dit pas « rénovation » pour l'auteur (entreprise de projets à deux personnes). |
| 48 | plus aucun rappel de devis ; Relance | T4V-25 | https://www.contractortalk.com/threads/how-to-follow-up-on-estimates.113018/ | tenue |  |
| 49 | pluie : tout est repoussé ; plan qui glisse | T4V-30 | https://www.contractortalk.com/threads/scheduling.60343/ | tenue |  |
| 50 | agendas séparés : pas de vue d'ensemble ; agenda, plan qui glisse | T4V-35 | https://www.contractortalk.com/threads/scheduling.60343/ | tenue | Le glissement vient de la suite du même message (extras, modifications). |
| 51 | va chez celui qui a le plus appelé ; artisan | T4V-40 | https://www.contractortalk.com/threads/scheduling.60343/ | tenue |  |
| 52 | Runrun.it : plus de temps à régler qu'à aider ; Saisir coûte | T4V-45 | https://tecnoblog.net/comunidade/t/produtividade-quais-apps-servicos-metodos-voces-usam/47161.md | tenue |  |
| 53 | un après-midi à organiser Notion puis abandon ; Saisir coûte | T4V-50 | https://tecnoblog.net/comunidade/t/produtividade-quais-apps-servicos-metodos-voces-usam/47161.md | tenue |  |
| 54 | WhatsApp loin du carnet ; Papier | T4V-55 | https://www.tabnews.com.br/ (adresse de la ligne dans le fichier ; elle porte un nom) | tenue |  |
| 55 | Sunsama aide les plans du jour et de la semaine ; TDAH ; planification auto | T4V-60 | https://hn.algolia.com/api/v1/search?query=sunsama&tags=comment&hitsPerPage=50 | tenue | La personne dit avoir « juste commencé ». |
| 56 | Sunsama seule source avec Trello d'entreprise ; salarié ; deux systèmes | T4V-65 | https://hn.algolia.com/api/v1/search?query=sunsama&tags=comment&hitsPerPage=50 | tenue | « salarié » est déduit de « Trello (company-level) ». |

### Bilan

| fichier de ronde | contrôlés | tenues | tenues en partie | non tenues | non rouvrables | taux d'échec (tout ce qui n'est pas « tenue ») | taux de « non tenue » |
|---|---|---|---|---|---|---|---|
| taches-T1-voix | 15 | 9 | 6 | 0 | 0 | 6/15 = 40 % | 0 % |
| taches-T2-voix | 16 | 13 | 3 | 0 | 0 | 3/16 = 19 % | 0 % |
| taches-T3-voix | 12 | 10 | 2 | 0 | 0 | 2/12 = 17 % | 0 % |
| taches-T4-voix | 13 | 13 | 0 | 0 | 0 | 0/13 = 0 % | 0 % |
| **total** | 56 | 45 | 11 | 0 | 0 | 11/56 = 20 % | 0 % |

Toutes les pages se sont ouvertes. Toutes les citations courtes présentes dans les lignes contrôlées ont été retrouvées (à la ponctuation près, parfois tronquées). Les écarts portent sur le rôle, la première personne, le sens ajouté ou le thème.

#### À corriger dans la synthèse
- T2V-25 : « un mois » porte sur le pointage des heures, pas sur la tenue des tâches.
- T2V-35 : retirer « = abandon ».
- T3V-35 : retirer du thème « la messagerie rappelle d'ouvrir l'outil » (outil = Slack). Ce thème neuf perd alors sa seule voix ; il ne reste que l'étude citée.
- T1V-70 : retirer du thème B (12 voix deviennent 11 si rien d'autre ne change).
- T1V-75, T1V-15, T1V-05 : conseil, opinion ou regard d'un concepteur, pas un usage vécu ; ne pas les compter comme voix d'utilisateur à la première personne.
- T1V-10, T1V-50, T2V-45 : retirer la fonction non établie (responsable, informaticien, responsable commercial).
- T3V-45 : voix de vendeur ; la sortir du compte « liste trop longue ».

#### Limites de ce contrôle
- Les comptes de thèmes n'ont pas été recalculés en entier : seul le rattachement des voix de l'échantillon a été jugé.
- Écart à la règle du brief : plusieurs commandes de lecture (une adresse chacune) ont été envoyées dans un même message d'outil au lieu d'une par message. Aucun refus de site n'a été rencontré.

## Annexe H — Échantillon, voix T5 à T7 (avant reprise)

Pages rouvertes le 01/01/2027, une adresse par commande. Chaque citation a été recherchée par script dans le texte enregistré de sa page.

| n° du point | ce qui est affirmé (court) | point(s) de donnée rouvert(s) | URL | verdict | remarque |
|---|---|---|---|---|---|
| T5V-05 | Widget non rafraîchi : inutile : « It doesn't update unless I tap it, which makes it pretty useless. » | T5V-05 | https://hn.algolia.com/api/v1/items/31378283 | tenue |  |
| T5V-10 | Un outil s’entretient régulièrement : « All productivity tools require some "farming" or "gardening" » | T5V-10 | https://hn.algolia.com/api/v1/items/31378283 | tenue | La suite du message (« Every morning… ») justifie le classement en rituel. |
| T5V-15 | Ordinateur et téléphone détournent l’attention : « Computers and phones are just too distracting, and too dynamic. » | T5V-15 | https://hn.algolia.com/api/v1/items/47747770 | tenue | La phrase répond à un billet sur la lecture et l’écriture ; le lien avec les listes est dans la phrase suivante du même message. |
| T5V-20 | Tout est modifiable : on peaufine au lieu de faire : « anything can be edited/improved at any time. I can expend considerable mental resources in a… | T5V-20 | https://hn.algolia.com/api/v1/items/37623086 | tenue |  |
| T5V-25 | On y verse des milliers de tâches et on se noie : « It’s too easy to dump thousands of to-dos into a digital tool and get drowned. » | T5V-25 | https://forum.obsidian.md/t/how-to-setup-a-workflow-for-a-middle-manager/28711.md | tenue |  |
| T5V-30 | Pas d’export : on n’y laisse rien de précieux : « This makes me unable to trust the app entirely and I never leave valuable information in it alone. » | T5V-30 | https://help.nextcloud.com/t/my-daily-experience-with-nextcloud-organization-and-planning/156340.md | tenue |  |
| T5V-35 | Tâches d’équipe cochées sans savoir par qui : « it is hard to keep accountability without seeing who is doing what. » | T5V-35 | https://community.vikunja.io/t/accountability-and-user-tracking/2296.json | tenue | Le rôle (équipe servant des clients) est dit dans un message suivant. |
| T5V-40 | Les membres n’ouvrent pas l’outil : il faut un courriel à l’échéance : « most of our people don't regularly open their project management tool. » | T5V-40 | https://forum.cloudron.io/post/102790 | tenue |  |
| T5V-45 | Décaler facilement les dates quand ça dérape : « it was so easy to shift dates when something went sideways. » | T5V-45 | https://discourse.omnigroup.com/t/is-this-the-right-tool-for-me/69685 | tenue |  |
| T5V-50 | Le téléphone et ses distractions restent dans la poche : « my phone and all its countless distractions can stay in my pocket. » | T5V-50 | https://lobste.rs/s/dcckvi/ | tenue en partie | Citation et thème tiennent. Le rôle « développeur » n’est écrit nulle part dans le message : déduit du site (Lobsters). Mettre « inconnu ». |
| T5V-55 | Des tâches quotidiennes récurrentes pour tenir des habitudes : « I use todoist to reinforce habits. » | T5V-55 | https://lobste.rs/s/dcckvi/ | tenue en partie | Citation exacte (tâches récurrentes pour des habitudes). Rôle « développeur » non écrit. La voix ne dit ni qu’il faut ressaisir ni que cela use ou fait partir : elle n’appuie que la moitié du thème « le travail qui revient ». |
| T5V-60 | Pas de vue d’ensemble : la charge reste cachée : « the tools were hiding how much they already had in them » | T5V-60 | https://lobste.rs/s/b3wpzv/ | tenue en partie | Citation et thème tiennent. Rôle « développeur » non écrit dans le message : mettre « inconnu ». |
| T5V-65 | Écrire la liste au début ou à la fin de la journée : « now I write at the beginning of the day or at the end of the day » | T5V-65 | https://lobste.rs/s/1nhqml/what_tools_methods_do_you_use_focus_your | tenue |  |
| T5V-70 | Avant chaque réunion, la liste des points à voir avec cette personne : « when it’s meeting time, I’ve got a current, complete list of topics we nee… | T5V-70 | https://discuss.logseq.com/t/32450.json | tenue | Rôle appuyé : le message parle des membres de son équipe. |
| T5V-75 | Le daté va au calendrier, avec rappels : « Kalender ist absolut fundamental, alles terminliche trage ich da ein » | T5V-75 | https://www.computerbase.de/forum/threads/im-beruf-wie-organisiert-ihr-euch.2166310/ | tenue en partie | Citation exacte. « Selbstständig organisiert » veut dire « organisé de façon autonome », pas « indépendant » : le rôle « ancien indépendant en partie » est un contresens. « Outlook » n’est pas dans ce message (seul ToDoist et un calendrier). |
| T5V-80 | Le menu fretin pourrit dans le backlog : « kommt halt ins Jira (und kann da im Backlog verrotten » | T5V-80 | https://www.computerbase.de/forum/threads/im-beruf-wie-organisiert-ihr-euch.2166310/ | tenue |  |
| T5V-85 | Le papier reste pour les listes, même chez un développeur : « je me sert énormément de papier. Pour faire de l'architecture, pour gérer mes todo li… | T5V-85 | https://linuxfr.org/users/tilk/journaux/experience-s-de-teletravail | tenue |  |
| T6V-05 | consulter au début et à la fin du jour ; une liste pas à jour perd la confiance — « Si no la mantienes al día vas a dejar de confiar en ella » | T6V-05 | https://elmetodoslow.substack.com/p/donde-esta-mi-lista-de-tareas | tenue en partie | Citation exacte (liste à jour = confiance ; rituel du soir et du matin). Elle ne dit rien d’un coût de saisie ou de réglage : le classement sous « saisir, régler ou comprendre l’outil coûte trop » ne tient pas. |
| T6V-10 | l’agenda papier se consulte sans rien allumer — « J’ai acces à tout ce que j’ai écrit dans l’année en moins de 10 secondes » | T6V-10 | https://www.presse-citron.net/10-raisons-de-preferer-les-post-it-papier-aux-services-de-bloc-notes-en-ligne/ | tenue | « Sans rien allumer » vient d’une réponse sous le commentaire, pas de la voix citée. |
| T6V-15 | sur chantier, le répondeur prend l’appel et sert de file d’attente — « I don’t answer the phone on the customers dime. » | T6V-15 | https://forum.heatinghelp.com/discussion/205499/starting-a-small-hvac-business-how-would-you-handle-the-phones | tenue |  |
| T6V-20 | les listes côte à côte à faire défiler : on ne voit pas tout — « este sólo lo uso xq se integra » | T6V-20 | https://play.google.com/store/apps/details?id=com.google.android.apps.tasks&hl=es&gl=MX | tenue | La fin de l’avis dit bien que les listes en rang horizontal ne se voient pas sur un écran. |
| T6V-25 | ne peut pas partager ses listes ; couleurs non reprises dans l’agenda — « je regrette de ne pas pouvoir collaborer sur des listes » | T6V-25 | https://play.google.com/store/apps/details?id=com.google.android.apps.tasks&hl=fr&gl=MA | tenue |  |
| T6V-30 | veut un widget plus beau, coloré, et l’arabe — « المزيد من الشكل الجمالي والالوان » | T6V-30 | https://play.google.com/store/apps/details?id=com.todoist&hl=ar&gl=SA | tenue |  |
| T6V-35 | la trouve belle et s’en sert pour listes et recettes — « es hermosa y super funcional » | T6V-35 | https://play.google.com/store/apps/details?id=com.ticktick.task&hl=es&gl=CO | tenue en partie | Citation exacte. L’avis ne dit ni durée d’usage ni que l’outil décharge la mémoire ou le suivi : le classement sous « fidélité durable » ne tient pas (« apparence » tient). |
| T6V-40 | fidèle, mais se demande où vont ses données — « que deviennent mes données personnelles » | T6V-40 | https://play.google.com/store/apps/details?id=com.ticktick.task&hl=fr&gl=MA | tenue | La réponse de l’éditeur sous l’avis est datée de 2020 : le texte est sans doute plus ancien que la date affichée (23/11/2026). |
| T6V-45 | peu pratique au quotidien, vente poussée avant essai — « nada intuitivo y nada práctico para el día a día » | T6V-45 | https://play.google.com/store/apps/details?id=com.odoo.mobile&hl=es&gl=MX | tenue |  |
| T6V-50 | prélevé sans le savoir, support absent — « وقام بالاشتراك الشهري دون علمي » | T6V-50 | https://play.google.com/store/apps/details?id=com.odoo.mobile&hl=ar&gl=MA | tenue |  |
| T6V-55 | tout n’est pas en arabe — « نحتاج دعم لكل تفاصيل التطبيق باللغة العربية » | T6V-55 | https://play.google.com/store/apps/details?id=com.bitrix24.android&hl=ar&gl=MA | tenue |  |
| T6V-60 | widget qui montre tout, absent sur iPhone, différences entre téléphones — « le widget affiche toutes les tâches sans possibilité de le rendre compa… | T6V-60 | https://play.google.com/store/apps/details?id=com.microsoft.planner&hl=fr&gl=FR | tenue en partie | Citation et « liste sous les yeux » tiennent. L’avis ne compare pas avec l’ordinateur (il compare Android à iPhone et juge l’appli limitée) : le classement sous « la version téléphone fait moins que l’ordinateur » n’est pas écrit. |
| T6V-65 | la tâche créée n’est pas toujours enregistrée — « a veces no guarda las tareas creadas » | T6V-65 | https://play.google.com/store/apps/details?id=com.microsoft.planner&hl=es&gl=ES | tenue |  |
| T6V-70 | synchro arrêtée : des tâches manquent — « توقفت المزامنة تماما » | T6V-70 | https://play.google.com/store/apps/details?id=com.microsoft.todos&hl=ar&gl=MA | tenue |  |
| T6V-75 | widget qui bogue, langue étrangère sur ordinateur — « le widget qui bug » | T6V-75 | https://play.google.com/store/apps/details?id=com.microsoft.todos&hl=fr&gl=MA | tenue |  |
| T6V-80 | l’utilise depuis des années — « من سنين استخدمه » | T6V-80 | https://play.google.com/store/apps/details?id=com.anydo&hl=ar&gl=SA | tenue |  |
| T6V-85 | après l’appel la fiche du client s’ouvre pour noter — « haces una llamada y al terminar te abre la ficha del cliente » | T6V-85 | https://play.google.com/store/apps/details?id=com.pipedrive&hl=es&gl=ES | tenue |  |
| T6V-90 | consigner un SMS à un prospect bloque l’écran — « pour sortir de consigner un sms » | T6V-90 | https://play.google.com/store/apps/details?id=com.hubspot.android&hl=fr&gl=MA | tenue |  |
| T6V-95 | noter à la voix n’est pas pratique — « لكن تسجيل الصوت ليس عملي » | T6V-95 | https://play.google.com/store/apps/details?id=com.google.android.keep&hl=ar&gl=SA | tenue |  |
| T6V-100 | accès perdu, support muet — « no hay respuesta de Trello » | T6V-100 | https://play.google.com/store/apps/details?id=com.trello&hl=es&gl=PE | tenue |  |
| T6V-105 | la liaison avec la messagerie tombe : rien ne part ni n’arrive — « no recibir ni enviar los mensajes » | T6V-105 | https://play.google.com/store/apps/details?id=com.amocrm.amocrmv2&hl=es&gl=MX | tenue |  |
| T7V-05 | Compter fait / pas fait par jour pour régler sa charge — « how many tasks a day did we complete and how many did we leave incomplete » | T7V-05 | https://techcommunity.microsoft.com/discussions/to-do/to-do---my-day---view-previous-days-list/1241046 | tenue |  |
| T7V-10 | Bricole une automatisation qui ramène chaque jour les tâches — « Runs every day and move all the task from different folders to My Day » | T7V-10 | https://techcommunity.microsoft.com/discussions/microsoft-365/to-do-overdue-tasks/265600 | tenue |  |
| T7V-15 | Cocher et revenir voir le coché donne de l’élan — « very rewarding to come back and check all kinds of things off » | T7V-15 | https://hn.algolia.com/api/v1/items/41234038 | tenue |  |
| T7V-20 | Redater facilement évite la montagne — « With Todoist I don’t have an ever-growing mountain of tasks » | T7V-20 | https://hn.algolia.com/api/v1/search?query=overdue%20tasks%20app&tags=comment&hitsPerPage=60 | tenue en partie | Citation exacte, mais elle porte sur les habitudes récurrentes (« just my daily habits ») et leur report dans Todoist, pas sur tout l’arriéré : préciser. |
| T7V-25 | La liste s’accumule, on la déclare en faillite et on repart — « you declare TODO bankruptcy, delete everything, and start over » | T7V-25 | https://hn.algolia.com/api/v1/search?query=todo%20bankruptcy%20delete%20everything%20start%20over&tags=comment&hitsPerPage=50 | non tenue | La phrase est exacte mais impersonnelle (« you declare… »), dans un commentaire dont l’auteur annonce construire son propre produit de notes et tâches et en donne l’adresse : c’est un éditeur, pas une voix d’utilisateur. À retirer des voix et du thème « retard entassé » (reste 12, 23, 24). |
| T7V-30 | Les rappels insistants évitent l’oubli, plus que le calendrier — « Because of the persistent reminders I will not forget things as easily » | T7V-30 | https://talk.macpowerusers.com/t/for-people-with-add-adhd-how-do-you-make-task-management-software-work-for-you/27823.json | tenue |  |
| T7V-35 | Notifications coupées ; les tâches se lisent dans l’outil — « turning off notifications in iPhone and using TickTick for managing tasks is helping » | T7V-35 | https://talk.macpowerusers.com/t/38722.json | tenue |  |
| T7V-40 | Le non-fait du jour se repousse d’un geste ; le responsable veut le savoir — « a person can simply change the due date to a new date a couple weeks… | T7V-40 | https://forum.asana.com/t/tracking-how-often-a-due-date-has-changed-on-a-task/29513.json | tenue | Rôle « responsable » déduit du message (il veut suivre les dates changées par autrui), non écrit. |
| T7V-45 | Petite entreprise : le carnet laisse oublier les vieux travaux — « We lose some work when it gets old because it gets forgotten about » | T7V-45 | https://www.electriciantalk.com/threads/scheduling-software-service.270226/ | tenue en partie | Citation et rôle tiennent, mais le classement sous « le carnet ou le tableau gagne sur le logiciel » est à l’envers : le message se plaint que le carnet fait oublier des travaux et demande un logiciel. Retirer 45 de ce thème. |
| T7V-50 | Tenu deux semaines, puis trop lent ; le matin la feuille part avec les clés — « Awesome for about 2 weeks only » | T7V-50 | https://www.contractortalk.com/threads/what-helps-you-stay-organized.14543/ | tenue |  |
| T7V-55 | Ce qui marche aujourd’hui ne marche plus dans six semaines — « What works today won't work in six weeks » | T7V-55 | https://hn.algolia.com/api/v1/items/44256499 | tenue |  |
| T7V-60 | Lune de miel intense, puis on passe à l’appli suivante — « there's an intense honeymoon period where it seems like you've found the magical product… | T7V-60 | https://hn.algolia.com/api/v1/search?query=todo%20app%20honeymoon%20period&tags=comment&hitsPerPage=60 | tenue en partie | Citation exacte, mais avis général (« you’ve found… ») sur tout ce qui touche à la productivité, pas un récit à la première personne sur une appli de tâches. |
| T7V-65 | Retour en arrière après quelques semaines : fonctions là, plaisir absent — « it was perfectly functional and reliable, but I just didn’t enjoy usin… | T7V-65 | https://thesweetsetup.com/i-tried-to-migrate-to-todoist-it-didnt-go-well/ | tenue en partie | Citation exacte (majuscule initiale près), retour à l’ancien outil après quelques semaines. La cause dite est le toucher et la densité de l’écran, pas l’usure de la nouveauté : classement sous « tient tant qu’il est neuf » discutable. |
| T7V-70 | Veille de l’arrivée de l’équipe : ne trouve pas comment créer et suivre un rappel — « avant l’arrivée des collaborateurs » | T7V-70 | https://www.dolibarr.fr/forum/t/41857.json | tenue en partie | Citation et rôle tiennent. Le message demande comment créer un rappel avant l’arrivée de l’équipe : ni abandon, ni outil imposé, ni petits pas. Le thème où il est compté ne tient pas. |
| T7V-75 | Patron cherche de quoi organiser visites, relances et rappels de son commercial — « organiser ses visites clientèles, les relances, rappels corresp… | T7V-75 | https://www.dolibarr.fr/forum/t/27287.json | tenue | Rôle « gérant » déduit de « pour notre commercial ». |
| T7V-80 | Accès aux tâches en écran vide ; imprime avant de partir — « I can't even access my tasks, which I use frequently » | T7V-80 | https://play.google.com/store/apps/details?id=com.salesforce.chatter&hl=en&gl=US | tenue en partie | L’écran vide et la citation sont dans l’avis du 22/07/2020. « Imprime avant de partir » vient d’un AUTRE avis (10/10/2018, autre auteur) : à retirer. |
| T7V-85 | Après tableau blanc et autres, revient à un fichier texte neuf chaque semaine — « I start a new file every week » | T7V-85 | https://hn.algolia.com/api/v1/items/41234038 | tenue |  |

### Bilan

| fichier | contrôlés | tenues | tenues en partie | non tenues | non rouvrables | taux d’échec (tout ce qui n’est pas « tenue ») |
|---|---|---|---|---|---|---|
| taches-T5-voix | 17 | 13 | 4 | 0 | 0 | 4/17 = 24 % |
| taches-T6-voix | 21 | 18 | 3 | 0 | 0 | 3/21 = 14 % |
| taches-T7-voix | 17 | 10 | 6 | 1 | 0 | 7/17 = 41 % |
| total | 55 | 41 | 13 | 1 | 0 | 14/55 = 25 % |

Nature des 14 écarts :
- Citation introuvable ou inventée : 0 sur 55 (T7V-65 ne diffère que par la majuscule initiale).
- Fond ou attribution faux (3) : T7V-25 (éditeur, pas un utilisateur), T7V-80 (deux avis cousus en une voix), T5V-75 (contresens sur le rôle, produit ajouté).
- Classement dans un thème (6) : T6V-05, T6V-35, T6V-60, T7V-45 (à l’envers), T7V-65, T7V-70. T5V-55 cumule rôle et thème (1).
- Rôle seul non écrit sur la page (2) : T5V-50, T5V-60.
- Portée ou première personne (2) : T7V-20, T7V-60.
Sans les deux écarts de rôle seul, T5 tombe à 2/17 = 12 %.

### À corriger dans la synthèse
1. Retirer T7V-25 des voix d’utilisateurs ; le thème « retard entassé » passe de 4 à 3 auteurs.
2. T7V-80 : supprimer « imprime avant de partir ».
3. T7V-45 : retirer du thème « le carnet gagne » (elle dit le contraire).
4. T5V-75 : rôle « salarié » seulement ; produit « Todoist, calendrier ».
5. Rôles « développeur » tirés de Lobsters (T5V-50, 55, 60, et à vérifier sur les autres points Lobsters non échantillonnés) : « inconnu » ou « déduit du site ».
6. Recompter sans les classements faibles : T6 « saisir coûte » sans 05, « fidélité » sans 35, « téléphone fait moins » sans 60 ; T7 « neuf puis lâche » sans 65, « équipe lâche ou subit » sans 70 (plus aucune voix FR dans ce thème) ; T5 « travail qui revient » : 55 faible.

### Limites
- Seuls les numéros multiples de 5 ont été rouverts ; les comptages d’auteurs des tableaux de thèmes n’ont pas été refaits en entier.
- Les avis de magasin tournent : tous les avis échantillonnés étaient encore affichés à cette lecture.
- techcommunity.microsoft.com : le fichier T7 note un refus 403 sur une AUTRE adresse de ce site pendant la recherche ; les deux adresses citées ont été ouvertes ici (HTTP 200, sans contournement).
