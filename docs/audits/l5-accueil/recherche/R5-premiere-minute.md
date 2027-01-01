# R5 — La première minute de la journée, et les demandes qui attendent (comportement observé)

Sous-question : que font réellement les gens dans les premières minutes de leur journée dans un outil de travail, et que
font les responsables quand des demandes attendent leur décision ? Lecture : 01/01/2027. Types T et E seulement.

**À lire avant tout.**
- Toutes les sources ouvertes viennent de Microsoft (chercheurs de Microsoft, ou personnel de Microsoft observé), et
  leurs populations sont des travailleurs de bureau de grandes entreprises technologiques ou des utilisateurs de
  Microsoft 365. **Aucune ne porte sur un ERP, une petite entreprise, le Maroc, des installateurs ou des techniciens.**
  Leur transposition est une hypothèse, pas un fait.
- **Sur les approbations, rien de solide** : aucune page ouverte ne mesure combien de temps une demande attend, pourquoi
  un responsable tarde, ni la part décidée sur téléphone. Les chiffres du § B sont tous des « extraits seuls » et ne
  fondent rien.
- Mesures « journaux » = comportement observé ; questionnaires et entretiens = comportement **déclaré**. La colonne
  « Affirmation » dit lequel.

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

### B. Approbations, commerciaux, techniciens — **extraits seuls, ne fondent rien**

Aucune citation mot pour mot : le moteur de recherche ne rend qu'un résumé. Chiffres à ne pas réutiliser sans ouvrir la page.

| id | type | Ce que le résumé de recherche rapporte (non vérifié) | Adresse | Lecture |
|---|---|---|---|---|
| R5-25 | E | Coupa (éditeur, son propre référentiel) : 27,5 h écoulées en moyenne pour les entreprises de moins de 250 M$ ; 6,2 h chez les meilleurs, de la demande à l'approbation. Année et échantillon non établis. | https://www.coupa.com/blog/coupa-benchmark-requisition-to-approval-workflow-times | extrait seul (site injoignable) |
| R5-26 | E | Procurify (éditeur) : médiane demande → bon de commande 55 h (rapport 2026) ; l'écart viendrait moins de la vitesse de clic de l'approbateur que de demandes sans contexte, d'un circuit flou, d'un fournisseur non créé. Échantillon non établi. | https://www.procurify.com/blog/improve-purchase-order-cycle-time/ | extrait seul |
| R5-27 | E | Stampli (éditeur) : causes de retard citées : notifications ou mobile insuffisants, trop de petites factures envoyées haut, approbateur absent sans délégué, litiges d'imputation. Liste non mesurée. | https://www.stampli.com/resources/approval-bottlenecks-cycle-time/ | extrait seul (site injoignable) |
| R5-28 | T | West Monroe (cabinet) : 1 000 responsables et 214 dirigeants américains ; environ un tiers citent les niveaux hiérarchiques ou d'approbation comme premier frein à la décision. | https://finance.yahoo.com/news/slow-decision-making-lop-off-094607576.html | extrait seul |
| R5-29 | T | Baer et Schnall, 26 501 décisions de 30 chargés de crédit d'une banque : moins d'accords en milieu de journée (fatigue de décision). Autre métier, effet sur le sens de la décision, pas sur le délai. | https://www.cam.ac.uk/research/news/loan-applications-processed-around-midday-more-likely-to-be-rejected | extrait seul |
| R5-30 | E | Salesforce, State of Sales 2026 : 4 050 vendeurs, août-septembre 2025 ; 40 % du temps passé à vendre. Rien sur le début de journée. | https://www.salesforce.com/news/stories/state-of-sales-report-announcement-2026/ | extrait seul |
| R5-31 | E | Salesforce, enquête « une journée de vendeur » (280 personnes, année non établie) : consulter le courriel est la première activité du matin ; le CRM ne figure pas parmi les premières habitudes. | https://www.salesforce.com/resources/articles/day-in-the-life-of-a-salesperson/ | extrait seul |
| R5-32 | T | Le chiffre courant « 23 min 15 s pour reprendre » (Gloria Mark) vient d'un entretien de presse (Gallup), pas du résumé de l'article CHI 2005. À ne pas citer comme résultat publié. | https://news.gallup.com/businessjournal/23146/too-many-interruptions-work.aspx | extrait seul |
| R5-33 | E | Éditeurs de gestion d'interventions (Zoho, Arrivy) : le technicien est censé commencer par la liste de ses interventions du jour. Discours d'éditeur, aucune observation. | https://blog.zoho.com/fsm/zoho-fsm-mobile-app-blog.html | extrait seul |

## 1. Ce que disent les sources

1. Au travail de bureau, l'arrivée commence par la boîte de ce qui est arrivé : déclaré en 2001 (R5-01), observé en
   journaux en 2012 (R5-03), en télémétrie en 2025 (R5-06), raconté en 2019 (R5-08). La boîte, pas un tableau de bord :
   aucune source ouverte ne montre des gens qui commencent par lire des indicateurs (aucune ne le teste non plus).
2. La première heure sert plus à prendre connaissance qu'à produire (R5-03, R5-04).
3. Le tri du matin est un premier passage : le facile part tout de suite, le reste est repoussé (R5-08, R5-11, R5-12).
4. On reporte surtout ce qui demande du temps, de la lecture ou une information manquante (R5-13, R5-14), et davantage
   quand la pile est haute (R5-15).
5. « Traiter tout de suite » dépend d'abord de savoir répondre immédiatement, puis de l'urgence (R5-12). Transposition
   à une demande d'approbation (tout ce qu'il faut pour décider est là ou non) : **hypothèse**, cohérente avec R5-26
   (extrait seul).
6. Un marquage manuel « à revoir » est souvent sans suite (R5-16) ; ce qui reste sous les yeux sert de rappel
   (R5-17, R5-20).
7. Reprendre après interruption prend des minutes, parfois des heures (R5-18, R5-19) ; la visibilité, l'échéance et
   l'importance aident à revenir (R5-20, R5-21).
8. Les interruptions sont très fréquentes dans l'univers Microsoft 365 (R5-07) ; ce niveau n'est pas transposable tel
   quel à une équipe de moins de dix personnes.
9. Beaucoup ont un rituel de reprise, en général une liste (R5-24) ; une aide à planifier change le ressenti plus que
   l'activité mesurée (R5-22, R5-23).
10. Ordre de traitement : pas de règle unique, dans l'ordre d'arrivée pour les uns, par priorité pour les autres
    (R5-09, R5-10).
11. Sur les délais d'approbation, le disponible est du discours d'éditeur non vérifié (R5-25 à R5-27).

## 2. Produits étudiés en profondeur

Aucun. La mission porte sur des comportements, pas sur des produits ; pas de liste « à garder / à éviter ».

Problèmes derrière les comportements (pour la synthèse, sans dessin) : savoir en arrivant ce qui a changé et ce qui
m'attend (R5-01, R5-03, R5-06) ; ne pas perdre ce que j'ai repoussé (R5-16, R5-17) ; retrouver où j'en étais
(R5-18 à R5-21, R5-24).

## 3. Contre-arguments

- Contre « on traite d'abord le prioritaire » : l'enquête de 2019 trouve plus de tri séquentiel que par priorité
  (R5-09), à l'inverse de celle de 2001 (R5-10). Deux échantillons Microsoft, questions différentes.
- Contre « aider à planifier le matin rend plus productif » : les journaux d'applications ne le montrent pas sur la
  journée (R5-23) ; le gain est surtout ressenti (R5-22).
- Contre « le début de journée est le moment de concentration » : ennui le plus signalé à 9 h (R5-05), focalisation
  maximale en milieu d'après-midi (même article).
- Contre « la boîte d'abord vaut pour tout métier » : aucun contre-exemple **ni confirmation** pour un technicien de
  terrain, un commercial qui commence par des appels, ou un utilisateur d'ERP. Requête essayée : « field service
  technicians daily routine mobile app check today's jobs start of day survey » (éditeurs seulement).

## 4. Zones minces

| Non établi | Ce qui l'établirait |
|---|---|
| Durée d'attente des demandes dans une PME, et pourquoi | Les horodatages de l'outil lui-même (demande créée → décidée), en lecture seule ; à défaut Coupa, Procurify, APQC ouverts |
| Part des décisions prises sur téléphone | Journaux de l'outil (type d'appareil à la décision). Requêtes « mobile approval percentage » (3 essais) : rien |
| Pourquoi les approbateurs tardent (mesuré) | Étude de journaux d'ERP ou de fouille de processus (jeux BPI 2020, 4TU : https://data.4tu.nl/collections/_/5065541/1, non ouvert) |
| Première minute d'un technicien ou d'un commercial d'une petite structure | Observation directe de l'équipe, ou journaux de navigation de l'outil (premier écran après l'arrivée) |
| Début de journée dans un CRM ou un ERP | Requêtes « salespeople daily routine CRM first thing » : vendeurs d'outils seulement |
| Études en français ou sur le Maroc | Requête « enquête délais de validation demandes d'achat » : rien de pertinent (un baromètre factures Yooz 2021, non ouvert) |
| Données récentes Asana, HubSpot, Slack sur le matin | Non ouvertes ; les résumés ne montrent rien sur le matin |

## 5. Sources injoignables ou refusées

Depuis cette session, `WebFetch` a répondu « getaddrinfo ENOTFOUND » (hôte hors des domaines réseau autorisés de la
session, d'après le message de l'outil) pour :
- `arxiv.org` (https://arxiv.org/pdf/1901.04375 ; contourné sans miroir : même article publié sur microsoft.com, source officielle des auteurs)
- `www.coupa.com` (https://www.coupa.com/blog/coupa-benchmark-requisition-to-approval-workflow-times)
- `www.stampli.com` (https://www.stampli.com/resources/approval-bottlenecks-cycle-time/)

Après ces trois échecs identiques, aucune autre lecture n'a été tentée hors de `www.microsoft.com` (consigne du
message d'erreur). Pour ouvrir les sources du § B, ces domaines devraient être autorisés dans les réglages réseau.

## 6. Compte

- Recherches : 25 / 25.
- Documents lus : 8 (1 page WorkLab, 1 fiche d'article sans point propre, 6 articles ou rapports PDF). Iqbal et Horvitz
  lu en entier, Venolia pages 1-10 sur 11, Williams, Sarrafzadeh (x2) en entier, « Bored Mondays » pages 1-8.
- Points : 33 (24 sur page lue, 9 extraits seuls). Par type : E 8, U 0, T 25, P 0.
- Langues : anglais pour toutes les sources retenues ; une recherche en français sans résultat utile ; arabe non cherché.
