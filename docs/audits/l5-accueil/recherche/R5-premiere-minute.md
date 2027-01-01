# R5 — La première minute de la journée, et les demandes qui attendent (comportement observé)

**Tour 1 bis, pages lues le 01/01/2027.**

Sous-question : que font réellement les gens dans les premières minutes de leur journée dans un outil de travail, et que
font les responsables quand des demandes attendent leur décision (combien de temps, pourquoi, sur quel appareil) ?

**À lire avant tout.**
- **Aucune source lue ne porte sur un ERP de petite entreprise solaire, le Maroc, des installateurs ou des
  techniciens solaires.** Toute transposition est une hypothèse.
- R5-01 à R5-24 (sources Microsoft) viennent du tour 1 : gardés tels quels, **non rouverts au tour 1 bis**.
- Sur les approbations, il existe maintenant quelques mesures lues, mais **aucune ne mesure le délai d'un responsable
  de petite structure, ni ses raisons mesurées, ni la part décidée sur téléphone**. Les mesures trouvées viennent d'un
  autre contexte (un journal d'achats ERP, la relecture de code) ou d'éditeurs (type P, à pondérer bas).
- « Journaux » = comportement observé ; questionnaire ou entretien = comportement **déclaré**.

## Points

### A. Début de journée, tri, reprise (pages lues)

| id | type | Affirmation (mesure · échantillon · année · payeur) | Citation (mot pour mot) | Adresse | Date | Lecture |
|---|---|---|---|---|---|---|
| R5-01 | T | Déclaré : en arrivant, la première chose faite est de regarder la boîte de réception (médiane 5/5, moy. 4,8) · 406 réponses sur env. 1 500 envois, employés de Microsoft · 2001 · Microsoft. | « When I get to work in the morning, the first thing I do is check my inbox » (intitulé du questionnaire) | https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/tr-2001-88.pdf | déc. 2001 | page lue |
| R5-02 | T | Déclaré : au retour d'une réunion, même réflexe (médiane 5, moy. 4,7) · même enquête. | « When I get back from a meeting, the first thing I do is check my inbox » | idem | déc. 2001 | page lue |
| R5-03 | T | Journaux : la première heure du jour contient plus de courriel que la dernière (333 s contre 251 s, p=.03) et plus de temps avec boîte/agenda au premier plan (871 s contre 609 s, p=.0001) · 32 personnes, 5 jours, une grande entreprise américaine · 2012 · auteurs Univ. de Californie + Microsoft Research. | « significantly more time is invested in managing corporate email in the first, compared to the last, hour » | https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/Focus20Camera-Ready20Final.pdf | CHI 2014 | page lue |
| R5-04 | T | Même étude : les applications de production sont moins utilisées la première heure que la dernière (253 s contre 411 s, p=.02). | « significantly more time is spent in the last, compared to the first hour of the day » (au sujet des « Productivity App ») | idem | CHI 2014 | page lue |
| R5-05 | T | Auto-évaluation répétée : les signalements d'ennui sont les plus nombreux au début de la journée (9 h) · même échantillon. | « The majority of participants report being most Bored at the beginning of the day (9 a.m.) » | idem | CHI 2014 | page lue |
| R5-06 | E | Télémétrie : 40 % des personnes connectées à 6 h trient leur courriel pour les priorités du jour (40 % des connectés à 6 h, pas 40 % des employés) · signaux Microsoft 365 agrégés jusqu'au 15/02/2025, hors clients UE et éducation · Microsoft. | « 40% of people who are online at 6 am are reviewing email for the day's priorities. » | https://www.microsoft.com/en-us/worklab/work-trend-index/breaking-down-infinite-workday | 17/06/2025 | page lue |
| R5-07 | E | Télémétrie : une interruption (réunion, courriel, notification) toutes les 2 minutes en moyenne · même base · Microsoft. | « employees using Microsoft 365 are interrupted every 2 minutes by a meeting, email, or notification. » | idem | 17/06/2025 | page lue |
| R5-08 | T | Entretien : un participant décrit son arrivée comme un premier coup d'œil, le non-urgent étant repoussé de quelques heures · 15 entretiens + 91 réponses, une entreprise technologique américaine · 2019 · Microsoft. | « when I first get into work there's the initial what's in my inbox? and then some things I'll just leave for a couple of hours » | https://www.microsoft.com/en-us/research/wp-content/uploads/2019/02/Email_Triage_CHIIR19.pdf | CHIIR 2019 | page lue |
| R5-09 | T | Déclaré : 48 % trient dans l'ordre, 41 % par priorité · même enquête (91 réponses, taux de réponse 9,1 %). | « more users tend to triage emails sequentially than by priority (48% vs 41%) » | idem | CHIIR 2019 | page lue |
| R5-10 | T | Déclaré, enquête de 2001 : devant beaucoup de courrier, on saute aux messages importants (médiane 5, moy. 4,2) ; en entretien, 7 sur 10 priorisent. Contredit en partie R5-09. | « When I have a lot of mail to read through, I skip around to find important messages » | tr-2001-88.pdf (ci-dessus) | déc. 2001 | page lue |
| R5-11 | T | Déclaré : les cas faciles sont traités d'abord au premier passage (46 % des réponses : « facile à supprimer ou archiver ») ; un peu plus de la moitié font plusieurs passages. | « users tend to handle emails that are easy to delete or archive first (corresponding to 46% of all responses) » | Email_Triage_CHIIR19.pdf | CHIIR 2019 | page lue |
| R5-12 | T | Déclaré : ce qui fait traiter tout de suite : je connais la réponse (87,7 %), urgence (86 %), puis rang de l'expéditeur (52,6 %) et « plus court que de programmer un rappel » (51 %). | « email is asking a question that I immediately know the answer to » (87.7%) | idem | CHIIR 2019 | page lue |
| R5-13 | T | Journaux : 16 % des utilisateurs actifs reportent au moins un message par jour ouvré ; 12 % des sessions de tri contiennent un report ; 3 % des messages · 40 000 utilisateurs d'entreprise d'Outlook web, 2 semaines de mai 2018 · Microsoft. | « 16% of active users defer at least one message per day (excluding weekends), 3% of all messages get deferred » | https://www.microsoft.com/en-us/research/wp-content/uploads/2018/11/Characterizing_and_Predicting_Email_Deferral_Behavior.pdf | WSDM 2019 | page lue |
| R5-14 | T | Entretiens : le temps ou l'effort requis est la première cause de report (15 personnes). | « The amount of time or effort needed for handling an email was identified as the primary factor » | idem | WSDM 2019 | page lue |
| R5-15 | T | Journaux : la probabilité de reporter monte avec le nombre de messages non traités (d'env. 1,5 % à zéro à env. 11 % au-delà de 20, lu sur la figure 1). | « users are more likely to defer a message when dealing with higher workload. » | idem | WSDM 2019 | page lue |
| R5-16 | T | Journaux : marquer « non lu » ou d'un drapeau ne garantit pas le retour : seuls env. 14 % des messages ainsi marqués reçoivent ensuite une réponse ou un transfert (10 551 messages). Ne mesure pas les autres façons de « traiter ». | « suggesting that users often do not go back to messages they explicitly mark. » | idem | WSDM 2019 | page lue |
| R5-17 | T | Déclaré : ce qui reste à faire est surtout gardé dans la boîte même, bien plus que dans une liste de tâches (médiane 2 = « pas d'accord » pour la liste Outlook). | « by far the most popular strategy is keeping everything in the inbox. » | tr-2001-88.pdf | déc. 2001 | page lue |
| R5-18 | T | Journaux : temps avant de revenir à une application suspendue après une alerte courriel : 9 min 33 s en moyenne (écart-type 13 min) · 27 personnes d'une organisation (Microsoft Research), 2 semaines, 2 267 h · 2007. | « the average time to return to any suspended application (time spent on the diversion) was 9 minutes and 33 seconds » | https://www.microsoft.com/en-us/research/wp-content/uploads/2016/11/CHI_2007_Iqbal_Horvitz-1.pdf | CHI 2007 | page lue |
| R5-19 | T | Même étude : 27 % des suspensions dépassent 2 h avant reprise. | « 27% of task suspensions resulted in more than two hours of time until resumption. » | idem | CHI 2007 | page lue |
| R5-20 | T | Même étude : une fenêtre restée visible (> 75 %) est reprise plus vite qu'une fenêtre masquée (< 25 % visible). | « visibility of windows may serve as a reminder to users to break out of the diversion chain » | idem | CHI 2007 | page lue |
| R5-21 | T | Entretiens (14 personnes) : échéance et importance de la tâche laissée aident à y revenir. | « deadlines and importance of ongoing tasks often enhance memories about their tasks » | idem | CHI 2007 | page lue |
| R5-22 | T | Essai en situation : un court dialogue en début de journée (quoi faire, premier pas) donne plus de productivité **ressentie** la première heure · 34 employés, 14 jours, une grande entreprise technologique · été 2017 · auteurs Waterloo, Michigan, Irvine, Microsoft Research. Semaine de base puis semaine avec robot, sans groupe témoin. | « participants felt more productive (…), more engaged (…), and less relaxed » | https://www.microsoft.com/en-us/research/uploads/prod/2018/02/pn1578-williams1-5a7cc40dda32a.pdf | CHI 2018 | page lue |
| R5-23 | T | Même essai, journaux : aucune différence significative de la courbe d'usage des applications de production sur la journée. Le gain « première heure » mesuré ne concerne que le dialogue centré sur la tâche, et ne tient pas ensuite. | « no statistically significant differences between weeks in average productive application usage » | idem | CHI 2018 | page lue |
| R5-24 | T | Même essai, déclaré : les rituels de reprise existants consistaient en général à faire une liste ; un participant demande un suivi pour reprendre le matin. | « keep a todo list or track things I was working on to help me pick back up in the morning. » (P6) | idem | CHI 2018 | page lue |

### B. Approbations, commerciaux, techniciens — pistes du tour 1, pages ouvertes au tour 1 bis

| id | type | Ce que la page dit (mesure · échantillon · année · payeur) | Citation (mot pour mot) | Adresse | Date | Lecture |
|---|---|---|---|---|---|---|
| R5-26 | P | Délai médian demande → bon de commande : 55 h (rapport 2026 de Procurify, données de ses clients ; nombre d'entreprises non donné). Auteur de la page : Michele Kerr. | « the median requisition-to-PO cycle time is 55 hours » | https://www.procurify.com/blog/improve-purchase-order-cycle-time/ | mise à jour 29/04/2026 | page lue |
| R5-26b | P | Même page : le retard viendrait d'une information manquante plus que de la lenteur de l'approbateur (affirmation d'éditeur, sans mesure montrée). | « The approval itself isn’t slow — the missing information is. » | idem | 29/04/2026 | page lue |
| R5-27 | P | Causes de retard citées : notifications, accès mobile, petites factures envoyées trop haut, approbateur absent sans délégué. **Piste précisée** : aucune donnée ni étude, ce sont des repères d'éditeur. | « an absent approver with no delegate, or coding disputes disguised as approval delay. » | https://www.stampli.com/resources/approval-bottlenecks-cycle-time/ | non datée | page lue |
| R5-28 | T | Déclaré : environ un tiers des 1 000 managers et 214 dirigeants américains interrogés citent les niveaux de hiérarchie ou d'approbation comme frein à la décision ; les dirigeants citent d'abord la technique (39 %) et les compétences (38 %). Cabinet West Monroe, article de David McCann (CFO.com, repris par Yahoo). | « 1,000 managers and 214 C-suite executives » (échantillon ; le « tiers » est une paraphrase) | https://finance.yahoo.com/news/slow-decision-making-lop-off-094607576.html | 05/02/2026 | page lue |
| R5-29 | T | 26 501 demandes de restructuration de crédit, 30 chargés de crédit d'une banque, un mois : moins d'accords vers midi. Mesure le sens de la décision, pas son délai. Royal Society Open Science. | « by midday they showed decision fatigue and were less likely to agree to a loan restructuring request » | https://www.cam.ac.uk/research/news/loan-applications-processed-around-midday-more-likely-to-be-rejected | 05/05/2021 | page lue |
| R5-30 | P | Salesforce, enquête de 4 050 professionnels de la vente, 22 pays, août-septembre 2025 : 40 % du temps à vendre. Rien sur le début de journée. | « While the average seller spends 40% of their time selling » | https://www.salesforce.com/news/stories/state-of-sales-report-announcement-2026/ | 03/02/2026 | page lue |
| R5-31 | P | Salesforce, 280 commerciaux et responsables : consulter le courriel est déclaré comme première chose faite (au réveil ou le matin). La page ne parle pas du CRM ; année non donnée. | « Our survey says checking email is #1. » | https://www.salesforce.com/resources/articles/day-in-the-life-of-a-salesperson/ | non datée | page lue |
| R5-32 | T | Le « 23 min 15 s » est rapporté par Gloria Mark dans un article de Gallup (presse de cabinet). La page ne dit pas de quelle mesure publiée il vient ; non vérifié contre l'article de recherche. | « it was resumed, on average, in 23 minutes and 15 seconds. » | https://news.gallup.com/businessjournal/23146/too-many-interruptions-work.aspx | 08/06/2006 | page lue |
| R5-33 | P | Zoho (gestion d'interventions) : le technicien ouvre l'application et voit ses interventions du jour. Discours d'éditeur, aucune observation. | « Technicians open the app and see a list of jobs for the day » | https://blog.zoho.com/fsm/zoho-fsm-mobile-app-blog.html | 14/08/2025 | page lue |

### C. Élargissement hors Microsoft (pages lues au tour 1 bis)

| id | type | Affirmation (mesure · échantillon · année) | Citation (mot pour mot) | Adresse | Date | Lecture |
|---|---|---|---|---|---|---|
| R5-34 | T | Journal d'un jour, 20 universitaires au Royaume-Uni (échantillon de convenance, prépublication UCL) : plan fait le matin, puis le courriel déborde (12 personnes : 51 min prévues, 68 min passées). | « Twelve participants planned to spend 51 min but later reported spending 68 min on average on email and communication » | https://discovery.ucl.ac.uk/id/eprint/10126354/7/Brumby_CSCW_UCL_OA_1.pdf | 21/04/2021 | page lue |
| R5-35 | T | Entretiens, même étude : quatre façons de planifier (minimale, par jour, par semaine, à plusieurs niveaux). Certains font la liste du jour le matin ; d'autres ne planifient presque pas et s'en disent satisfaits. | « I make a to-do list at the beginning of the day, sometimes at the end of the day » (P2) | idem | 21/04/2021 | page lue |
| R5-36 | T | Même étude : parmi les causes de retard, le besoin d'information en plus, jusqu'à repousser une tâche avant de décider (code cité par 4 personnes). Tâches de recherche, pas des approbations. | « postponed a task while gathering enough evidence to make a decision » | idem | 21/04/2021 | page lue |
| R5-37 | T | Entretiens (8 employés d'une grande entreprise technologique) : les heures au bord de la journée sont jugées mauvaises pour les réunions. Auteurs : Univ. de Californie, Toronto, Microsoft. Pages 1-8 lues. | « people find very early or late hours to be sub-optimal for holding meetings » | https://arxiv.org/pdf/2309.08104 | 15/09/2023 | page lue |
| R5-38 | T | Journaux d'un ERP (Oracle Financials), demandes d'achat, 7 023 dossiers après nettoyage (43 101 au départ) : moyenne de 7,9 jours entre confirmation du budget et approbation (33,6 h et 59,8 h pour les deux étapes d'avant). Moyennes, pas médianes ; causes non étudiées ; lignes d'exemple datées de 2004 ; organisation non identifiée dans les pages lues (8-17). | « more time consumption between the activities ‘requisite budget confirmation’ and ‘purchase requisite approved I’, causing the delay » | https://repositorio.unib.org/id/eprint/6774/1/applsci-13-04145-v2.pdf | 2023 (Applied Sciences) | page lue |
| R5-39 | T | Relecture de code (accord d'un pair, analogie seulement) : 350 043 relectures après filtrage ; première réponse médiane 4 h (Gerrit) et 5 h (Phabricator). | « Time-to-response (median) for both Gerrit and Phabricator is less than a day » | https://ar5iv.arxiv.org/html/2203.05048 | 09/03/2022 | page lue |
| R5-40 | T | Même étude, examen à la main de relectures en retard : la raison du retard n'est presque jamais écrite ; quand elle l'est, « occupé ». | « only in 2% of the cases the reviewer expressed a statement related to why their response was delayed » | idem | 09/03/2022 | page lue |
| R5-41 | T | Essai **enregistré, sans résultat** : environ 7 300 managers de la fonction publique de l'Ontario, rappels pour approuver les absences à temps ; point de départ 65 % d'approbations à temps. | « increase the rate of timely attendance approvals from its current baseline of 65% » | https://oecd-opsi.org/?p=44738 | 24/04/2025 | page lue |
| R5-42 | P | Enquête TEKsystems (plus de 300 informaticiens) : 28 % regardent leur appareil mobile avant toute chose le matin (au réveil, pas dans un outil de travail). | « 28% of respondents check their mobile device first thing in the morning » | https://www.computerworld.com/article/1385267/is-byod-burning-out-your-workforce-3.html | 24/09/2014 | page lue |
| R5-43 | P | Rapport Intermedia (éditeur) : un peu plus de la moitié des actifs américains interrogés commencent la journée par leurs messages de travail ; échantillon non donné. | « begin their workday by checking their work emails, calls and other messages » | https://www.hrdive.com/news/study-millennials-contractors-are-changing-the-definition-of-workplace/530851/ | 28/08/2018 | page lue |
| R5-44 | T | Achats de **consommateurs** (Journal of Marketing, résumé par l'université) : sur téléphone, qualité de décision comparable mais moins d'assurance. Pas des approbations. | « Smartphone users expected their decisions to be worse, but they performed just as well. » | https://news.miami.edu/mbs/stories/2026/11/why-shopping-on-your-phone-can-make-you-second-guess-a-purchase.html | 20/11/2026 | page lue |

### Pistes non lues (ne fondent rien)

| id | type | Ce qu'un résumé de recherche rapporte (non vérifié) | Adresse | Lecture |
|---|---|---|---|---|
| R5-25 | P | Coupa : délai moyen demande → approbation (27,5 h sous 250 M$, 6,2 h chez les meilleurs). | https://www.coupa.com/blog/coupa-benchmark-requisition-to-approval-workflow-times | extrait seul (403) |
| R5-45 | P | Relecture de code chez Google : délai médian d'accord sous 4 h (billet de vendeur ; le résumé officiel lu ne donne aucun délai). | https://graphite.com/blog/how-google-does-code-review | extrait seul |
| R5-46 | T | Forrester 2016 : sur mobile, des responsables approuveraient vite sans regarder le détail (opinion). | https://www.forrester.com/blogs/16-05-24-is_mobile_approval_an_oxymoron | extrait seul (404) |
| R5-47 | P | Ardent Partners 2025 : 41 % des responsables comptes fournisseurs citent des circuits d'approbation longs. Page d'origine du chiffre non identifiée. | https://www.medius.com/media/q3cnt2ny/ardent-partners-ap-metrics-that-matter-report-medius.pdf | extrait seul (fichier trop gros) |
| R5-48 | T | Étude « Understanding and Supporting Daily Planning in Knowledge Work ». | https://dl.eusset.eu/items/5af5c8ef-b5aa-441a-bec9-302374165cb5 | extrait seul (refus) |

## 1. Ce que disent les sources

1. Au bureau, l'arrivée commence par ce qui est arrivé (boîte, messages) : déclaré en 2001 (R5-01), vu en journaux en
   2012 (R5-03), en télémétrie en 2025 (R5-06), raconté en 2019 (R5-08) ; des enquêtes de vendeurs, faibles, vont dans
   le même sens (R5-31, R5-42, R5-43).
2. La première heure sert plus à prendre connaissance qu'à produire (R5-03, R5-04).
3. Le tri du matin est un premier passage : le facile part tout de suite, le reste est repoussé (R5-08, R5-11, R5-12).
4. On repousse surtout ce qui demande du temps ou de l'information, davantage quand la pile est haute (R5-13, R5-14,
   R5-15, R5-36).
5. « Traiter tout de suite » dépend d'abord de savoir répondre immédiatement, puis de l'urgence (R5-12). Pour une
   approbation, « tout est là pour décider » reste une **hypothèse** ; un éditeur l'affirme sans mesure (R5-26b).
6. Un marquage « à revoir » est souvent sans suite (R5-16) ; ce qui reste sous les yeux sert de rappel (R5-17, R5-20).
7. Reprendre après interruption prend des minutes, parfois des heures (R5-18, R5-19).
8. Beaucoup font une liste pour démarrer, pas tous (R5-24, R5-35) ; un plan du matin est vite dépassé par le courriel
   (R5-34).
9. Les délais d'approbation lus vont d'ordres de grandeur en jours dans les achats (médiane 55 h jusqu'au bon de
   commande chez un éditeur, R5-26 ; moyenne de 7,9 jours pour une étape dans un journal ERP ancien, R5-38) à des
   heures pour une relecture entre pairs (R5-39). **Ces chiffres ne sont pas comparables entre eux et aucun n'est une
   cible pour ce logiciel.**
10. La raison d'un retard n'est en général pas écrite dans les données (R5-40) ; les causes citées ailleurs sont
    déclarées (R5-28) ou avancées par des éditeurs (R5-26b, R5-27).
11. L'ordre de traitement n'a pas de règle unique (R5-09, R5-10).

## 2. Produits étudiés en profondeur

Aucun : la mission porte sur des comportements. Pas de liste « à garder / à éviter ».

Problèmes derrière les comportements (sans dessin) : savoir en arrivant ce qui a changé et ce qui m'attend (R5-01,
R5-03, R5-06) ; ne pas perdre ce que j'ai repoussé (R5-16, R5-17) ; retrouver où j'en étais (R5-18 à R5-21, R5-24) ;
ne pas attendre une information pour décider (R5-14, R5-36 ; R5-26b, éditeur) ; ne pas bloquer quand l'approbateur est
absent (R5-27, éditeur).

## 3. Contre-arguments

- Contre « on traite d'abord le prioritaire » : tri plus souvent séquentiel en 2019 (R5-09), l'inverse en 2001 (R5-10).
- Contre « aider à planifier le matin rend plus productif » : les journaux ne le montrent pas sur la journée (R5-23) ;
  des personnes planifient peu et s'en trouvent bien (R5-35).
- Contre « le début de journée est le moment de concentration » : ennui le plus signalé à 9 h (R5-05).
- Contre « l'approbateur est le goulot parce qu'il est lent » : selon un éditeur, c'est l'information manquante
  (R5-26b) ; dans le journal ERP, l'étape d'approbation est pourtant la plus longue (R5-38), sans que la cause soit connue.
- Contre « décider sur téléphone, c'est décider moins bien » : chez des consommateurs, qualité comparable (R5-44) ;
  rien de mesuré sur des approbations.
- Contre « la boîte d'abord vaut pour tout métier » : ni contre-exemple ni confirmation pour un technicien de terrain
  solaire ou un commercial qui commence par des appels.

## 4. Zones minces ou contradictoires

| Non établi | Ce qui l'établirait |
|---|---|
| Durée d'attente des demandes dans une petite entreprise | Les horodatages de l'outil (demande créée, décidée), en lecture seule |
| Pourquoi un responsable tarde (mesuré) | Motif demandé aux responsables, ou observation ; rien de mesuré trouvé |
| Part des décisions prises sur téléphone | Journaux de l'outil (type d'appareil à la décision) ; aucune étude lue |
| Début de journée d'un technicien de terrain | Observation de l'équipe ; une étude sur des techniciens télécom vue en résumé de recherche, adresse non identifiée |
| Début de journée dans un CRM ou un ERP | Journaux de navigation de l'outil (premier écran après connexion) |
| Études en français ou sur le Maroc | Une enquête FLASHS pour Hostinger (août 2024, https://www.hostinger.com/fr/tutoriels/mails-professionnels-iceberg/) ouverte : rien sur le matin ; rien trouvé sur le Maroc ; arabe non cherché |

## 5. Sources qui ont refusé ou sont restées illisibles (tour 1 bis)

- https://www.coupa.com/blog/coupa-benchmark-requisition-to-approval-workflow-times : HTTP 403.
- https://www.apqc.org/resources/blog/how-hidden-payment-delays-disrupt-cash-cycle : HTTP 403.
- https://www.apqc.org/resource-library/resource/hidden-delays-slow-payments-and-strain-cash-flow : HTTP 403.
- https://dl.eusset.eu/items/5af5c8ef-b5aa-441a-bec9-302374165cb5 : page de défi « Anubis », « Access Denied ».
- https://core.ac.uk/download/228196395.pdf : HTTP 403.
- https://ojs.ruc.dk/index.php/pdc/article/view/75/67 : HTTP 503.
- https://www.forrester.com/blogs/16-05-24-is_mobile_approval_an_oxymoron : HTTP 404.
- https://www.medius.com/media/q3cnt2ny/ardent-partners-ap-metrics-that-matter-report-medius.pdf : taille maximale dépassée.
- https://sback.it/publications/icse2018seip.pdf : contenu vide.
- https://plg.uwaterloo.ca/~migod/846/current/summaries/10-Youssef-GoogleCodeReview-slides.pdf : PDF non rendu en texte, non exploité.

Les trois hôtes injoignables au tour 1 : arxiv.org et stampli.com se lisent ici ; coupa.com refuse (403).

Les PDF de R5-34 à R5-36 et R5-38 n'étaient pas rendus en texte par WebFetch : ils ont été lus page par page avec
l'outil Read sur le fichier que WebFetch avait enregistré.

### 5 bis. Textes adressés aux agents

Aucun relevé dans les pages lues.

## 6. Compte

- Recherches : tour 1, 25 / 25 ; tour 1 bis, 15 / 15.
- Documents : 8 au tour 1 ; 19 ouverts et lisibles au tour 1 bis (dont 3 sans point : page Google, Hostinger, une
  ethnographie d'un centre d'ambulances hors sujet).
- Points sur page lue : 44 (24 du tour 1, 20 du tour 1 bis). Par type : E 2, U 0, T 34, P 8. (R5-26 et R5-26b comptés
  comme deux points.)
- Pistes non lues : 5 (R5-25, R5-45 à R5-48).
- Langues : anglais pour toutes les sources retenues ; une recherche en français par tour ; arabe non cherché.
