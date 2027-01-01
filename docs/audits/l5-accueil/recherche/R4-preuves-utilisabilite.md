# R4 — Preuves d'utilisabilité chiffrées (axe : facilité d'usage)

Tour 1 bis, pages lues le 01/01/2027.

## Avertissement sur la solidité

- « page lue » = l'adresse a été ouverte avec WebFetch dans cette session. WebFetch rend la page à travers un petit modèle : une citation n'est donnée que si l'outil l'a rendue entre guillemets, sinon la colonne dit « paraphrase de la page ». Les trois PDF de Wiradhany et de Pielot ont été relus directement (images des pages) : leurs chiffres sont vérifiés sur le document.
- Les pistes non lues sont dans un tableau à part et ne fondent rien.
- Presque aucune preuve ne porte sur un ERP ou sur l'approbation en entreprise : ce sont des étudiants, des consommateurs ou des usagers de téléphone en général. Le transfert à notre cas est une inférence.
- Aucune voix d'utilisateur (U) : hors de cette sous-question. Anglais uniquement.

## Points lus

### Cibles tactiles et prise en main

| id | type | affirmation (mesure, échantillon, année) | citation | adresse | date de la page | lecture |
|---|---|---|---|---|---|---|
| R4-01 | T | Pouce, une main : 9,2 mm conseillés pour un appui isolé, 9,6 mm pour des appuis en série (Parhi, Karlson, Bederson, MobileHCI 2006). | "target size of 9.2 mm for discrete tasks and targets of 9.6 mm for serial tasks" | https://www.microsoft.com/en-us/research/?p=155150 | 2006 | page lue |
| R4-25 | T | Même étude : 20 participants, tous droitiers ; pas d'écart d'erreur significatif à partir de 9,6 mm (appui isolé) ni de 7,7 mm (appuis en série) ; les cibles plus grandes sont touchées plus vite. | paraphrase de la page | https://www.cs.umd.edu/hcil/trs/2006-11/2006-11.htm | 2006 | page lue |
| R4-03 | E | WCAG 2.2, 2.5.8 (AA) : au moins 24 × 24 px CSS, sauf cinq exceptions (espacement, équivalent, texte en ligne, réglage du navigateur, essentiel). | "The size of the target for pointer inputs is at least 24 by 24 CSS pixels, except when:" | https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html | mis à jour 16/11/2026 | page lue |
| R4-04 | E | WCAG 2.5.5 (AAA) : 44 × 44 px CSS, avec exceptions. | "The size of the target for pointer inputs is at least 44 by 44 CSS pixels except when:" | https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html | mis à jour 09/11/2026 | page lue |
| R4-05 | E | Android : au moins 48 × 48 dp (environ 9 mm), séparées d'au moins 8 dp. | "A touch target of 48x48dp results in a physical size of about 9mm, regardless of screen size." | https://support.google.com/accessibility/android/answer/7101858 | non datée | page lue |
| R4-26 | E | Material 1 (version qui n'est plus maintenue) : mêmes 48 dp et 8 dp, fourchette conseillée 7 à 10 mm. | "The recommended target size for touchscreen objects is 7-10mm." | https://m1.material.io/layout/metrics-keylines.html | non datée | page lue |
| R4-27 | T | NN/g : au moins 1 cm × 1 cm en taille physique affichée ; l'espacement vient après la taille. | "targets must first be big enough, and then also spaced well enough." | https://www.nngroup.com/articles/touch-target-size/ | 05/05/2019 (A. Harley) | page lue |
| R4-07 | T | **Piste corrigée** : 1 333 observations en lieux publics (2 mois jusqu'au 08/01/2013), dont 780 personnes touchaient l'écran ; sur ces 780 : une main 49 %, en berceau 36 %, deux mains 15 %. Pas de données démographiques ; l'auteur demande en 2017 d'ignorer ses dessins de zones atteignables. | "For two months, ending on January 8, 2013, I—and a few other researchers—made 1,333 observations" | http://www.uxmatters.com/mt/archives/2013/02/how-do-users-really-hold-mobile-devices.php | 18/02/2013 (S. Hoober) | page lue |

### Pastilles, notifications, attention

| id | type | affirmation (mesure, échantillon, année) | citation | adresse | date de la page | lecture |
|---|---|---|---|---|---|---|
| R4-08 | T | Badge sur une icône : 1 095 recrutés, 1 009 analysés, test du premier clic à distance sur un écran de 15 icônes. Clics avec badge / sans : WhatsApp 79,7 / 38,2 %, Gmail 21,5 / 6,8 %, Agenda 17,7 / 0,8 % ; tous les écarts p < 0,001. Android et participants italiens seulement. **La valeur du nombre n'a pas été testée.** | "the percentage of clicks on the apps was employed as the only dependent variable." | https://pmc.ncbi.nlm.nih.gov/articles/PMC9246170/ (Bartoli, Benedetto, PLoS ONE) | 30/06/2022 | page lue |
| R4-28 | T | Logo avec ou sans badge pendant une tâche de mémoire visuelle, 3 expériences (étudiants). Exp. 1 (88) : justesse 0,86 sans, 0,84 avec, effet dit « très petit ». Exp. 2 (206) et Exp. 3 (68) : aucun effet du logo ni du badge. Conclusion des auteurs : pas de preuve que ces signes gênent la performance, dans une tâche courte où on ne peut pas les ouvrir. | "social media-related information does not disrupt visual working memory performance." | https://pure.uva.nl/ws/files/228271217/Are_social_media_notifications_distracting.pdf | 2024 (Experimental Psychology 71(4)) | page lue |
| R4-09 | T | Expérience de terrain, 237 participants : notifications groupées 3 fois par jour = sentiment d'être plus attentif, plus productif, meilleure humeur, moins de stress ; sans aucune notification = peu de ces gains, plus d'anxiété et de peur de manquer. Auto-déclaré. | paraphrase de la page | https://scholars.duke.edu/publication/1402953 (Fitz et al., Computers in Human Behavior 101) | 2019 | page lue |
| R4-29 | T | 30 personnes sans alertes pendant 24 h (12 en emploi de bureau), comparées à leur journée normale, notes sur 5 : « distrait » 1,9 contre 2,6 ; « productif » 3,9 contre 3,4 ; « inquiet de manquer » 2,9 contre 1,8 ; stress : aucun écart (2,0 / 2,0). 73,3 % voulaient ensuite couper certaines notifications. | "without notifications, participants felt less distracted and more productive." | https://a.storyblok.com/f/329013/6bac382cdb/pielotrello2017-mhci-donotdisturb.pdf (Pielot, Rello, MobileHCI 2017) | 2017 (étude de 2015) | page lue |
| R4-30 | T | 15 usagers, une semaine : environ 63,5 notifications par jour selon le résumé (le corps du texte écrit 65,3 : la source se contredit) ; moitié vues en quelques minutes ; plus d'e-mails reçus allait avec plus de stress (corrélation 0,356). Corrélation, petit échantillon. | "our participants had to deal with 63.5 notifications on average per day, mostly from messengers and email." | https://ic.unicamp.br/~oliveira/doc/MHCI2014_An-in-situ-study-of-mobile-phone-notifications.pdf | 2014 (données de 2013) | page lue |
| R4-10 | T | Avertissements de sécurité répétés : l'attention baisse sur une semaine de travail, l'adhésion baisse nettement sur 3 semaines ; moins quand l'apparence change. Effectifs et chiffres non donnés sur la page. | paraphrase de la page | https://scholarsarchive.byu.edu/facpub/6495 (Vance et al., MIS Quarterly 43(2)) | 2018 | page lue |
| R4-31 | T | NN/g : une pastille est un indicateur passif, facile à manquer ; ne pas y mettre seul une information indispensable. Une notification qui exige une action doit être plus intrusive. | "often urgent and should be intrusive" | https://www.nngroup.com/articles/indicators-validations-notifications/ | 17/01/2024 (K. Flaherty) | page lue |
| R4-17 | T | Eye-tracking sur census.gov : 86 % n'ont pas trouvé la population affichée en grands chiffres rouges ; environ 1/3 ne l'a jamais vue. Nombre total de participants non indiqué. | "86% of users failed to find the country's current population when it was presented in large red numbers." | https://www.nngroup.com/articles/fancy-formatting-looks-like-an-ad/ | 03/09/2007 (J. Nielsen) | page lue |

### Confirmation, annulation, erreurs

| id | type | affirmation | citation | adresse | date de la page | lecture |
|---|---|---|---|---|---|---|
| R4-11 | E | WCAG 3.3.4 (AA) : pour les engagements légaux ou financiers, la modification ou suppression de données et les réponses à un test, au moins un des trois : réversible, vérifié avec correction, ou relu et confirmé. Pas de confirmation à chaque enregistrement. | "It is not the intent to require a confirmation for each save command" | https://www.w3.org/WAI/WCAG21/Understanding/error-prevention-legal-financial-data.html | 16/09/2025 | page lue |
| R4-12 | T | NN/g : confirmer avant une action aux conséquences graves, jamais les actions courantes ; texte précis et boutons qui disent le résultat ; offrir aussi l'annulation quand c'est possible. Avis d'expert, sans taux d'erreur. | "Do not use confirmation dialogs for routine actions." ; "if you warn people too much, they stop paying attention." | https://www.nngroup.com/articles/confirmation-dialog/ | 18/02/2018, revu 07/08/2026 (J. Nielsen) | page lue |
| R4-32 | T | NN/g : l'annulation sert de filet ; les confirmations interrompent et ralentissent. | "Providing the ability to undo the most recent action can help users to feel more secure" | https://www.nngroup.com/articles/user-mistakes/ | 07/09/2015 (P. Laubheimer) | page lue |
| R4-33 | T | Article d'opinion : l'annulation ne convient pas aux actions aux conséquences sérieuses (supprimer un compte, envoyer un document juridique). Aucune étude citée. | "not suitable for actions that have serious consequences" | https://www.smashingmagazine.com/2024/09/how-manage-dangerous-actions-user-interfaces/ | 27/09/2024 (V. Ponamariov) | page lue |
| R4-13 | T | **Piste corrigée** (Baymard) : trois réponses aux appuis accidentels : tolérer (action non critique, annulation trop coûteuse) ; exiger une intention (dialogue, deux boutons, balayage, appui long), qui ralentit tout le monde, donc pour les actions rares ; rendre réversible, présentée comme l'idéal. Aucun chiffre. | paraphrase de la page | https://baymard.com/blog/handling-accidental-taps-on-touch-devices | 28/03/2017 (J. Holst) | page lue |

### Décider sur téléphone

| id | type | affirmation (mesure, échantillon, année) | citation | adresse | date de la page | lecture |
|---|---|---|---|---|---|---|
| R4-15 | T | Deux expériences en laboratoire : c'est l'affichage réduit (moins d'information sur la page principale), pas le petit écran, qui fait baisser le traitement de l'information et la justesse du choix ; effet moindre si l'information gardée est de meilleure qualité. Consommateurs ; effectif non donné. | paraphrase de la page | https://aisel.aisnet.org/icis2019/behavior_is/behavior_is/16 (Papismedov, Fink, ICIS 2019) | 2019 | page lue |
| R4-16 | T | Sur smartphone, on a le sentiment d'avoir moins réfléchi et on s'attend à moins bien décider, **mais la performance réelle est la même qu'à l'ordinateur** ; cela peut faire reporter la décision. Pilote, 9 expériences, ventes réelles, étude de terrain ; contexte d'achat. | "Smartphone users expected their decisions to be worse, but they performed just as well." | https://news.miami.edu/mbs/stories/2026/11/why-shopping-on-your-phone-can-make-you-second-guess-a-purchase.html (Journal of Marketing) | 20/11/2026 | page lue |
| R4-34 | T | 276 participants, lecture d'articles : pas d'écart de compréhension qui compte en pratique entre téléphone et ordinateur (réserve pour les textes très difficiles). | "We found no practical differences in the comprehension scores of the participants" | https://www.nngroup.com/articles/mobile-content/ | 11/12/2016 (K. Moran) | page lue |

### Attente et états de l'écran

| id | type | affirmation | citation | adresse | date de la page | lecture |
|---|---|---|---|---|---|---|
| R4-22 | T | Repères : 0,1 s paraît instantané ; 1 s le fil de pensée tient ; 10 s limite de l'attention, au-delà montrer l'avancement en pourcentage. Repères d'expert, pas une mesure sur cette page. | "10 seconds is about the limit for keeping the user's attention focused on the dialogue." | https://www.nngroup.com/articles/response-times-3-important-limits/ | 1993, note 2014 (J. Nielsen) | page lue |
| R4-35 | T | 196 étudiants, délais fixes de 0 à 12 s : la baisse de performance et d'intention s'aplatit à partir de 4 s, celle des attitudes à partir de 8 s ; variance expliquée faible (environ 2 à 7 %). | paraphrase de la page | https://aisel.aisnet.org/jais/vol5/iss1/1 (Galletta et al., JAIS 5(1)) | 2004 | page lue |
| R4-36 | T | NN/g : sous 1 s, ni squelette ni roue ; roue pour un module (2 à 10 s) ; squelette pour une page entière (moins de 10 s) ; au-delà, barre de progression. Conseils de l'auteur, non attribués à une étude. | "If a page takes less than 1 second to load, skeleton screens or spinners aren't necessary." | https://www.nngroup.com/articles/skeleton-screens/ | 04/06/2023, revu 02/09/2026 (S. Tankala) | page lue |
| R4-24 | T | Mémoire de master, enquête auprès de 134 personnes, 7 combinaisons : animation en boucle + squelette raccourcit le plus l'attente perçue ; le pourcentage est plus clair. | "Looped Animation + Skeleton Screen" | https://researchdiscovery.drexel.edu/esploro/outputs/graduate/991021889414404721 (Q. T. Khuc) | 06/2024 | page lue |
| R4-37 | T | NN/g, états vides : jamais un blanc total ; dire ce qui apparaîtra et comment le remplir ; donner un lien vers l'action ; dire clairement qu'il n'y a rien après un chargement. | "Do not default to totally empty states." | https://www.nngroup.com/articles/empty-state-interface-design/ | 19/09/2021 (K. Kaplan) | page lue |
| R4-38 | E | WCAG 4.1.3 (AA) : un message d'état doit être annoncé aux lecteurs d'écran sans prendre le focus, sans interrompre inutilement. | "to make users aware of important changes in content that are not given focus," | https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html | mis à jour 04/10/2026 | page lue |

### Personnalisation et usage réel

| id | type | affirmation (mesure, échantillon, année) | citation | adresse | date de la page | lecture |
|---|---|---|---|---|---|---|
| R4-19 | T | Résumé d'un rapport NN/g payant : on apprécie les pages d'accueil personnalisables, mais on peine à ajouter et déplacer des éléments ; l'importance des bons réglages par défaut est annoncée au sommaire. Aucun chiffre. | "Users have trouble adding content and moving page elements on custom homepages" | https://www.nngroup.com/reports/customization-features/ | non datée | page lue |
| R4-20 | P | Éditeur (Pendo), 615 abonnements de ses clients : 80 % des fonctions rarement ou jamais utilisées ; 12 % font 80 % de l'usage quotidien. | "80% of features are rarely or never used." | https://www.pendo.io/resources/the-2019-feature-adoption-report/ | 2019 (titre) | page lue |
| R4-21 | T | BARC, plus de 750 répondants : part médiane des employés qui utilisent un logiciel d'analyse 17 % ; 36 % sous 150 employés ; 11 % au-delà de 6 000. | "the median share of employees using analytics software is 17 percent." | https://barc.com/?p=161641 | 16/11/2026 | page lue |
| R4-39 | T | BARC, enquête précédente, plus de 1 000 répondants : 25 % en moyenne, 44 % dans les petites entreprises, 16 % dans les grandes. | "On average, only 25% of employees use BI software in their daily work." | https://barc.com/?p=138926 | 05/11/2025 | page lue |

## Pistes non lues (ne fondent rien)

| id | piste | adresse | pourquoi |
|---|---|---|---|
| R4-02 | Erreurs presque stables au-dessus de 7,7 mm, moyenne sous 3,33 % (le seuil de 7,7 mm pour les appuis en série est, lui, dans R4-25) | https://issuu.com/denytodorova5/docs/target_size_study-anna_sergeeva-den | 404 |
| R4-06 | Apple : zone tactile d'au moins 44 × 44 pt | https://developer.apple.com/design/human-interface-guidelines/accessibility ; /design/tips/ | page vide (rendue par script) ; piste Medium non essayée |
| R4-07 bis | Reprise des chiffres de Hoober | https://www.smartinsights.com/?p=127188 | 403 (sans effet : original lu) |
| R4-14 | Thèse TUM : gestes plus lents, plus d'erreurs, mieux notés | https://mediatum.ub.tum.de/doc/1449625/document.pdf | page de défi anti-robot (Anubis) |
| R4-18 | Mackay 1991 : 51 utilisateurs, 4 mois, frein principal le manque de temps (les extraits de recherche concordent) | https://www.lri.fr/~mackay/pdffiles/CHI91.Triggers.pdf | 503 (et 503 sur Thesis_abstract.pdf) |
| R4-23 | Viget 2017, 136 participants : squelette perçu plus lent que la roue et l'écran vide | https://viget.com/articles/a-bone-to-pick-with-skeleton-screens | 429 |
| R4-40 | Mejtoft et al. 2018 : squelette mieux noté que la roue en vitesse perçue | https://doi.org/10.1145/3232078.3232086 | notice Crossref lue, sans résumé ; résultat vu en extrait seul |
| R4-41 | Nah 2004 : attente tolérable d'environ 2 s pour chercher une information | https://ink.library.smu.edu.sg/sis_research/9983 | page vide ; extrait seul |

## 1. Ce que disent les sources

1. **Cibles** : les repères de confort se regroupent autour de 9 à 10 mm (48 dp sur Android, 1 cm chez NN/g) ; 24 px n'est que le plancher AA, 44 px le niveau AAA (R4-01, 25, 03, 04, 05, 27).
2. **La mesure de base est petite** : l'étude des 9,2 mm porte sur 20 droitiers en 2006 (R4-25).
3. **Une main** : environ la moitié des personnes observées touchant leur écran, dans des lieux publics en 2013, pas au bureau (R4-07).
4. **Un badge attire fortement le clic** (R4-08). Aucune page lue ne mesure l'effet de la valeur du nombre.
5. **Gêne d'un badge visible** : non démontrée en laboratoire (R4-28).
6. **Notifications** : les grouper a mieux réussi que le flux habituel ; les couper réduit la distraction mais augmente l'inquiétude de manquer (R4-09, 29).
7. **Avertissements répétés** : ils s'usent (R4-10, 12). Le transfert aux dialogues de confirmation est un avis d'expert (R4-12), la mesure porte sur des avertissements de sécurité.
8. **Confirmer ou annuler** : confirmation pour le grave, pas pour le courant ; annulation en filet quand c'est possible ; la norme d'accessibilité accepte réversibilité, vérification ou confirmation (R4-11, 12, 32, 33, 13).
9. **Téléphone** : le risque mesuré vient de l'information retirée, pas de la taille de l'écran (R4-15, 16, 34) ; la confiance peut baisser sans que la performance baisse (R4-16).
10. **Attente** : repères 1 s et 10 s ; squelette ou roue selon la portée, mais l'avantage du squelette n'est pas solidement établi (R4-22, 36, 24).
11. **États** : pas de blanc, dire « rien à afficher », proposer l'action, annoncer les messages d'état (R4-37, 38).
12. **Personnalisation** : appréciée mais mal réussie ; ne pas compter dessus (R4-19, aucun taux).
13. **Logiciels d'analyse peu utilisés** en moyenne, davantage dans les petites structures (R4-21, 39) ; enquête sur la BI, pas sur l'accueil d'un ERP.

## 2. Produits étudiés en profondeur

Aucun : la sous-question porte sur les preuves publiées, pas sur des produits.

## 3. Contre-arguments

- **« Les badges nuisent à l'attention »** : contredit en laboratoire (R4-28), avec la limite que le participant ne peut pas ouvrir la notification.
- **« Moins de notifications, c'est toujours mieux »** : contredit, la suppression augmente l'inquiétude (R4-09, 29).
- **« On décide moins bien au téléphone »** : contredit à information égale (R4-15, 16, 34).
- **« Les squelettes sont plus rapides »** : disputé. La thèse Drexel les favorise (R4-24) ; le test Viget dirait l'inverse mais n'a pas pu être lu (R4-23).
- **« Une confirmation protège »** : l'accoutumance la fragilise (R4-10, 12).

## 4. Zones minces (non établi)

- **Annulation contre confirmation** : aucune expérience chiffrée trouvée (requête « experiment undo versus confirmation dialog… » : avis seulement). La trancherait : un essai contrôlé (ACM CHI) ou notre propre mesure.
- **Nombre dans la pastille** (exact, « 99+ », point) : rien (requête « badge notification count number… »). L'étude Bartoli le laisse en travail futur.
- **Approbation sur téléphone, validation machinale, actions par lot** : aucune étude trouvée (requête « approvals on mobile phone decision quality… »).
- **Balayage contre boutons** pour accepter ou refuser : aucun taux d'erreur lu ; la thèse TUM est illisible.
- **Grille de modules contre liste de tâches** et **ce qu'on regarde sur un accueil de travail** : non recherchés dans ce tour, rien dans les pages lues.
- **Taux de personnalisation** récent : rien. Mackay 1991 non lu.
- **Zones atteignables du pouce** avec erreurs : article Karlson trop gros pour l'outil (adresses Microsoft et UMD).
- **États vides et erreurs** : conseils seulement, aucune mesure avant/après.

## 5. Sources qui ont refusé ou échoué

| adresse | message |
|---|---|
| https://www.smartinsights.com/?p=127188 | HTTP 403 |
| https://viget.com/articles/a-bone-to-pick-with-skeleton-screens | HTTP 429 |
| https://cris.bgu.ac.il/en/publications/do-consumers-make-less-accurate-decisions-when-they-use-mobiles-2/ | HTTP 403 (l'article a été lu chez l'éditeur des actes, AISeL) |
| https://www.lri.fr/~mackay/pdffiles/CHI91.Triggers.pdf et /Thesis_abstract.pdf | HTTP 503 |
| https://mediatum.ub.tum.de/doc/1449625/document.pdf | page de défi Anubis « Oh noes! » |
| https://developer.apple.com/design/human-interface-guidelines/accessibility et /design/tips/ | page vide (titre seul) |
| https://issuu.com/denytodorova5/docs/target_size_study-anna_sergeeva-den | HTTP 404 |
| https://ink.library.smu.edu.sg/sis_research/9983 | page vide |
| https://www.cs.umd.edu/~bederson/images/pubs_pdfs/p1399-karlson.pdf | fichier trop gros pour l'outil (pas un refus) |

### 5 bis. Textes adressés aux agents

Aucun.

## 6. Compte

- Recherches : 7 / 8.
- Points lus : 34 — E : 6 (R4-03, 04, 05, 11, 26, 38) ; T : 27 ; P : 1 (R4-20) ; U : 0.
- Pistes non lues : 8 lignes du tableau.
- Langue des sources : anglais.
